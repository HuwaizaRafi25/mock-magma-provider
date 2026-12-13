require('dotenv').config();
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const {
  STATUS_LABELS,
  fmtWib,
  getBaseVolcanoes,
  buildVarList,
  buildVenList,
  buildVonaList,
  buildGroundMovements,
  buildEarthquakes,
  buildPressReleases,
  buildMyLocation,
  createScenarioEventPayload,
  buildCapFeedXml,
  buildCapVenXml,
} = require('./data');
const simulasi = require('./simulasi');

const app = express();
app.use(express.urlencoded({ extended: false }));
app.use(express.json());

const PORT = Number(process.env.PORT || 3001);
const BASE_URL = (process.env.BASE_PUBLIC_URL || 'https://mock-magma.huwaiza.tech').replace(/\/$/, '');
const MOCK_APP_ID = process.env.MOCK_APP_ID || '';
const MOCK_SECRET_KEY = process.env.MOCK_SECRET_KEY || '';
const ADMIN_USER = process.env.ADMIN_USER || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const STATE_FILE = path.join(__dirname, 'state.json');

// 1x1 transparent PNG untuk mock WMS GetMap / GetLegendGraphic
const TRANSPARENT_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64'
);

const SCENARIO_META = {
  normal: { label: '1. Reset Normal', desc: 'Kondisi standar nasional (Lv. I-IV stabil, tanpa injeksi krisis/error).' },
  eruption_merapi: {
    label: '2. Erupsi Merapi 5.000m + VONA Orange Angin Barat Daya',
    desc: 'Menambah VEN Merapi 5000m, VONA Orange (dengan quirk vch_summit negatif), & poligon CAP baru.',
  },
  quake_tsunami: {
    label: '3. Gempa M 6.4 Berpotensi Tsunami',
    desc: 'Menambah gempa dangkal M 6.4 Selatan Yogyakarta dengan berpotensi_tsunami=true.',
  },
  hoax_clarification: {
    label: '4. Klarifikasi Video Hoaks Baru',
    desc: 'Menambah Press Release baru bertag Hoaks & Klarifikasi di Ruang Cek Fakta.',
  },
  error_500: {
    label: '5. Simulasi Server PVMBG Error 500',
    desc: 'Semua API mengembalikan HTTP 500 untuk menguji Serve-Stale-on-Failure & spanduk stale.',
  },
  rate_limit_429: {
    label: '6. Simulasi Rate-Limit HTTP 429 (Retry-After: 60)',
    desc: 'API /v2 mengembalikan HTTP 429 + Retry-After: 60 untuk menguji cooldown proxy.',
  },
};

function loadState() {
  try {
    if (fs.existsSync(STATE_FILE)) {
      return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    }
  } catch (_) {}
  return {
    scenario: 'normal',
    updatedAt: new Date().toISOString(),
    scenarioEvents: {},
    activeToken: null,
    tokenExpiredAt: null,
    lastLoginSuccessAt: 0,
    loginFailures: [],
  };
}

let state = loadState();
function saveState() {
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), { mode: 0o600 });
}

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a || ''));
  const bufB = Buffer.from(String(b || ''));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

// HTTP Basic Auth khusus Panel Kontrol
function requireAdminAuth(req, res, next) {
  // Tanpa password di .env panel harus terkunci, bukan terbuka dengan password kosong.
  if (!ADMIN_PASSWORD) {
    return res.status(503).send('Panel terkunci: ADMIN_PASSWORD belum diisi di .env.');
  }
  const header = req.headers.authorization || '';
  if (!header.startsWith('Basic ')) {
    res.setHeader('WWW-Authenticate', 'Basic realm="MAGMA Mock Control Panel"');
    return res.status(401).send('Authentication required.');
  }
  const decoded = Buffer.from(header.slice(6), 'base64').toString('utf8');
  const idx = decoded.indexOf(':');
  const user = idx >= 0 ? decoded.slice(0, idx) : '';
  const pass = idx >= 0 ? decoded.slice(idx + 1) : '';
  if (!safeEqual(user, ADMIN_USER) || !safeEqual(pass, ADMIN_PASSWORD)) {
    res.setHeader('WWW-Authenticate', 'Basic realm="MAGMA Mock Control Panel"');
    return res.status(401).send('Invalid credentials.');
  }
  return next();
}

// Password panel diingat browser, jadi kiriman dari situs lain harus ditolak.
function requireSameOrigin(req, res, next) {
  const site = req.headers['sec-fetch-site'];
  const origin = req.headers.origin;
  const own = [new URL(BASE_URL).host, req.headers.host];
  const foreign = site ? site !== 'same-origin' : origin && !own.includes(origin.replace(/^https?:\/\//, ''));
  if (foreign) return res.status(403).send('Permintaan dari situs lain ditolak.');
  return next();
}

// Helper Pagination Standar MAGMA (data, links, meta)
function paginate(items, req, perPageDefault = 15) {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const perPage = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || perPageDefault));
  const total = items.length;
  const lastPage = Math.max(1, Math.ceil(total / perPage));
  const start = (page - 1) * perPage;
  const slice = items.slice(start, start + perPage);
  const pathUrl = `${BASE_URL}${req.path}`;
  return {
    data: slice,
    links: {
      first: `${pathUrl}?page=1`,
      last: `${pathUrl}?page=${lastPage}`,
      prev: page > 1 ? `${pathUrl}?page=${page - 1}` : null,
      next: page < lastPage ? `${pathUrl}?page=${page + 1}` : null,
    },
    meta: {
      current_page: page,
      from: slice.length ? start + 1 : null,
      last_page: lastPage,
      path: pathUrl,
      per_page: perPage,
      to: slice.length ? start + slice.length : null,
      total,
    },
  };
}

// Middleware Fault Injection & Bearer Auth untuk /data/api/v2/*
function checkV2AuthAndFaults(req, res, next) {
  if (state.scenario === 'error_500') {
    return res.status(500).json({ message: 'Simulated PVMBG Upstream Internal Server Error (Mock Scenario #5)' });
  }
  if (state.scenario === 'rate_limit_429') {
    res.setHeader('Retry-After', '60');
    res.setHeader('X-RateLimit-Limit', '60');
    return res.status(429).json({ message: 'Too Many Requests (Simulated Mock Scenario #6)' });
  }
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Unauthenticated. Missing Bearer token.' });
  }
  const token = auth.slice(7).trim();
  if (!state.activeToken || !safeEqual(token, state.activeToken)) {
    return res.status(401).json({ message: 'Invalid or expired Bearer token.' });
  }
  return next();
}

function checkPublicFaults(req, res, next) {
  if (state.scenario === 'error_500') {
    return res.status(500).json({ message: 'Simulated PVMBG Public Upstream Error 500 (Mock Scenario #5)' });
  }
  return next();
}

// ==================== PANEL KONTROL WEB (BERPASSWORD) ====================
const DRILL_MESSAGES = {
  mulai: 'Simulasi dimulai. Tunggu 1 sampai 2 menit.',
  lokasi: 'Lokasi tidak terbaca atau di luar Indonesia. Tulis seperti -7.25, 112.75.',
  jenis: 'Pilih salah satu bencana.',
  penuh: 'Terlalu banyak simulasi berjalan. Hentikan dulu yang lama.',
  berhenti: 'Semua simulasi dihentikan.',
};

app.get('/', requireAdminAuth, (req, res) => {
  const buttons = Object.entries(SCENARIO_META)
    .map(([key, meta]) => {
      const active = state.scenario === key;
      return `
        <form method="POST" action="/admin/scenario" style="margin:0;">
          <input type="hidden" name="scenario" value="${key}" />
          <button type="submit" class="card ${active ? 'active' : ''}">
            <div class="card-title">${meta.label} ${active ? '<span class="badge">AKTIF</span>' : ''}</div>
            <div class="card-desc">${meta.desc}</div>
          </button>
        </form>`;
    })
    .join('\n');

  const cooldownLeft = Math.max(0, Math.ceil((3600_000 - (Date.now() - state.lastLoginSuccessAt)) / 1000));

  res.type('html').send(`<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>MAGMA Mock Provider — Panel Kontrol Skenario</title>
  <style>${simulasi.PANEL_CSS}
    body{font-family:system-ui,-apple-system,sans-serif;background:#0f172a;color:#e2e8f0;margin:0;padding:24px;}
    .wrap{max-width:860px;margin:0 auto;}
    h1{margin:0 0 6px;font-size:22px;color:#f8fafc;}
    .sub{color:#94a3b8;font-size:14px;margin-bottom:20px;}
    .banner{background:#1e293b;border:1px solid #334155;border-radius:10px;padding:14px 16px;margin-bottom:20px;font-size:13px;line-height:1.6;}
    code{background:#020617;padding:2px 6px;border-radius:4px;color:#38bdf8;font-family:ui-monospace,monospace;}
    .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px;}
    button.card{width:100%;text-align:left;background:#1e293b;border:2px solid #334155;color:#f1f5f9;border-radius:10px;padding:14px;cursor:pointer;transition:.15s;}
    button.card:hover{border-color:#38bdf8;background:#1e3a5f;}
    button.card.active{border-color:#e69f00;background:#2b2312;}
    .card-title{font-weight:700;font-size:14px;margin-bottom:6px;display:flex;justify-content:space-between;align-items:center;gap:8px;}
    .card-desc{font-size:12px;color:#cbd5e1;line-height:1.45;}
    .badge{background:#e69f00;color:#0f172a;font-size:11px;padding:2px 7px;border-radius:999px;font-weight:800;}
    .tools{margin-top:20px;display:flex;gap:12px;flex-wrap:wrap;align-items:center;}
    .btn-sec{background:#334155;color:#f8fafc;border:1px solid #475569;border-radius:8px;padding:9px 14px;cursor:pointer;font-size:13px;font-weight:600;}
    .btn-sec:hover{background:#475569;}
  </style>
</head>
<body>
  <div class="wrap">
    <h1>MAGMA Mock Provider — Panel Skenario Terpisah</h1>
    <div class="sub">Server simulasi eksternal untuk QA & demo RAKSA (terpisah total dari raksa-core).</div>
    <div class="banner">
      <div><strong>Skenario Aktif:</strong> <code>${state.scenario}</code> (${SCENARIO_META[state.scenario]?.label || '-'})</div>
      <div><strong>Terakhir Diubah:</strong> <code>${state.updatedAt}</code></div>
      <div><strong>Base URL untuk .env raksa-core:</strong> <code>${BASE_URL}/data</code></div>
      <div><strong>Status Token Mock:</strong> <code>${state.activeToken ? 'AKTIF' : 'BELUM LOGIN'}</code> | <strong>Sisa Cooldown Login 1x/jam:</strong> <code>${cooldownLeft} detik</code></div>
    </div>
    ${simulasi.panelHtml(state.drills, DRILL_MESSAGES[req.query.pesan])}
    <h2 style="font-size:18px;margin:0 0 10px;">Skenario data MAGMA</h2>
    <div class="grid">${buttons}</div>
    <div class="tools">
      <form method="POST" action="/admin/reset-login-limit" style="margin:0;">
        <button type="submit" class="btn-sec">Reset Cooldown Login (1x/jam) untuk Testing QA</button>
      </form>
    </div>
  </div>
</body>
</html>`);
});

app.post('/admin/simulasi', requireAdminAuth, requireSameOrigin, (req, res) => {
  const place = simulasi.parsePlace(req.body.lokasi);
  if (!place) return res.redirect('/?pesan=lokasi#simulasi');
  const active = simulasi.activeDrills(state.drills);
  if (active.length >= simulasi.MAX_ACTIVE) return res.redirect('/?pesan=penuh#simulasi');
  const drill = simulasi.createDrill({ ...place, jenis: req.body.jenis, magnitudo: req.body.magnitudo });
  if (!drill) return res.redirect('/?pesan=jenis#simulasi');
  state.drills = [...active, drill];
  saveState();
  return res.redirect('/?pesan=mulai#simulasi');
});

app.post('/admin/simulasi/hapus', requireAdminAuth, requireSameOrigin, (req, res) => {
  state.drills = [];
  saveState();
  return res.redirect('/?pesan=berhenti#simulasi');
});

// Dibaca RAKSA tiap menit. Bukan bagian dari API MAGMA yang ditiru.
app.get('/data/api/public/simulasi', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ simulasi: true, keterangan: 'Data tiruan RAKSA. Bukan kejadian nyata.', data: simulasi.activeDrills(state.drills) });
});

app.post('/admin/scenario', requireAdminAuth, requireSameOrigin, (req, res) => {
  const nextScenario = String(req.body.scenario || 'normal');
  if (!Object.hasOwn(SCENARIO_META, nextScenario)) return res.status(400).send('Invalid scenario');
  state.scenario = nextScenario;
  state.updatedAt = new Date().toISOString();
  state.scenarioEvents = createScenarioEventPayload(BASE_URL, nextScenario);
  saveState();
  return res.redirect('/');
});

app.post('/admin/reset-login-limit', requireAdminAuth, requireSameOrigin, (req, res) => {
  state.lastLoginSuccessAt = 0;
  state.loginFailures = [];
  saveState();
  return res.redirect('/');
});

// ==================== 0. AUTHENTICATION (QUERY PARAMS!) ====================
app.post('/data/api/login/stakeholder', (req, res) => {
  const now = Date.now();
  const appId = String(req.query.app_id || '');
  const secretKey = String(req.query.secret_key || '');

  // Bersihkan catatan gagal > 1 jam
  state.loginFailures = (state.loginFailures || []).filter((ts) => now - ts < 3600_000);

  if (state.loginFailures.length >= 10) {
    res.setHeader('Retry-After', '3600');
    return res.status(429).json({ message: 'Too many failed login attempts (limit 10/hour).' });
  }

  // Kredensial yang belum diisi di .env tidak boleh cocok dengan kiriman kosong.
  if (!MOCK_APP_ID || !MOCK_SECRET_KEY || !safeEqual(appId, MOCK_APP_ID) || !safeEqual(secretKey, MOCK_SECRET_KEY)) {
    state.loginFailures.push(now);
    saveState();
    return res.status(401).json({ message: 'Invalid app_id or secret_key.' });
  }

  // Simulasi batas resmi 1 login sukses/jam
  if (state.lastLoginSuccessAt && now - state.lastLoginSuccessAt < 3600_000) {
    const retryAfter = Math.ceil((3600_000 - (now - state.lastLoginSuccessAt)) / 1000);
    res.setHeader('Retry-After', String(retryAfter));
    return res.status(429).json({ message: 'Login rate limit exceeded (max 1 successful login/hour).' });
  }

  const token = `mock_magma_${crypto.randomBytes(32).toString('hex')}`;
  const expDate = new Date(now + 30 * 86400_000);
  const expiredAt = `${expDate.toISOString().slice(0, 10)} 00:00:00`;

  state.activeToken = token;
  state.tokenExpiredAt = expiredAt;
  state.lastLoginSuccessAt = now;
  saveState();

  return res.json({
    token,
    type: 'Bearer',
    days_remaining: 30,
    expired_at: expiredAt,
  });
});

// ==================== 1. STATUS & INFORMASI (BEARER) ====================
app.get('/data/api/v2/volcano/list', checkV2AuthAndFaults, (req, res) => {
  // Plain JSON array sesuai API.md
  res.json(getBaseVolcanoes(BASE_URL, state.scenario));
});

app.get('/data/api/v2/volcano/list/status', checkV2AuthAndFaults, (req, res) => {
  const vols = getBaseVolcanoes(BASE_URL, state.scenario);
  const latest = [4, 3, 2, 1].map((lvl) => {
    const matching = vols.filter((v) => v.ga_status === lvl);
    return {
      level: lvl,
      status: STATUS_LABELS[lvl],
      jumlah: matching.length,
      daftar_gunungapi: matching.map((v) => v.ga_nama_gapi),
    };
  });
  res.json({ url: `${BASE_URL}/volcano`, latest });
});

app.get('/data/api/v2/volcano/list/status-date', checkV2AuthAndFaults, (req, res) => {
  const vols = getBaseVolcanoes(BASE_URL, state.scenario);
  const latest = [4, 3, 2, 1].map((lvl) => {
    const matching = vols.filter((v) => v.ga_status === lvl);
    return {
      level: lvl,
      status: STATUS_LABELS[lvl],
      jumlah: matching.length,
      daftar_gunungapi: matching.map((v) => ({ name: v.ga_nama_gapi, date: v.since.date })),
    };
  });
  res.json({ url: `${BASE_URL}/volcano`, latest });
});

app.get('/data/api/v2/home/esdm', checkV2AuthAndFaults, (req, res) => {
  const vols = getBaseVolcanoes(BASE_URL, state.scenario);
  const gm = buildGroundMovements(BASE_URL)[0];
  const eq = buildEarthquakes(BASE_URL, state)[0];
  const toDmy = (ymd) => ymd.split('-').reverse().join('-');
  res.json({
    gunung_api: {
      exception: null,
      headers: {},
      original: [4, 3, 2, 1].map((lvl) => {
        const matching = vols.filter((v) => v.ga_status === lvl);
        return {
          level: lvl,
          status: STATUS_LABELS[lvl],
          jumlah: matching.length,
          daftar_gunungapi: matching.map((v) => ({ name: v.ga_nama_gapi, date: toDmy(v.since.date) })),
        };
      }),
    },
    gerakan_tanah: gm ? { lokasi: gm.judul, date: gm.local_datetime, url: gm.url, zone: 'WIB' } : null,
    gempa_bumi: eq ? { lokasi: eq.lokasi, date: eq.local_datetime, url: eq.url, zone: 'WIB' } : null,
  });
});

app.get('/data/api/v2/press-release', checkV2AuthAndFaults, (req, res) => {
  let items = buildPressReleases(BASE_URL, state);
  const search = String(req.query.search || '').toLowerCase();
  const volcode = String(req.query.volcode || '').toUpperCase();
  if (search) items = items.filter((i) => i.title.toLowerCase().includes(search));
  if (volcode) items = items.filter((i) => i.volcano && i.volcano.code === volcode);
  const slim = items.map(({ _detail, ...rest }) => rest);
  res.json(paginate(slim, req, 15));
});

app.get('/data/api/v2/press-release/:route', checkV2AuthAndFaults, (req, res) => {
  const item = buildPressReleases(BASE_URL, state).find((i) => i.route === req.params.route);
  if (!item) return res.status(404).json({ success: false, message: 'Press release not found' });
  const { _detail, ...rest } = item;
  return res.json({ success: true, data: { ...rest, ..._detail } });
});

// ==================== 2. VAR, VEN, VONA, VISUAL, HELICORDER ====================
app.get('/data/api/v2/volcano/var', checkV2AuthAndFaults, (req, res) => {
  // Plain JSON array sesuai API.md
  res.json(buildVarList(BASE_URL, state.scenario, new Date()));
});

app.get('/data/api/v2/volcano/var/filter', checkV2AuthAndFaults, (req, res) => {
  // Flat pagination sesuai API.md!
  const code = String(req.query.code || '').toUpperCase();
  const all = buildVarList(BASE_URL, state.scenario, new Date()).filter(
    (v) => !code || v.gunung_api.code === code
  );
  const pathUrl = `${BASE_URL}${req.path}`;
  res.json({
    data: all,
    current_page: 1,
    from: all.length ? 1 : null,
    to: all.length || null,
    last_page: 1,
    per_page: 15,
    total: all.length,
    path: pathUrl,
    first_page_url: `${pathUrl}?page=1`,
    last_page_url: `${pathUrl}?page=1`,
    prev_page_url: null,
    next_page_url: null,
  });
});

app.get('/data/api/v2/volcano/var/:code', checkV2AuthAndFaults, (req, res) => {
  const code = String(req.params.code || '').toUpperCase();
  const all = buildVarList(BASE_URL, state.scenario, new Date()).filter((v) => v.gunung_api.code === code);
  res.json(paginate(all, req, 15));
});

app.get('/data/api/v2/volcano/var/:code/:noticenumber', checkV2AuthAndFaults, (req, res) => {
  const code = String(req.params.code || '').toUpperCase();
  const item = buildVarList(BASE_URL, state.scenario, new Date()).find((v) => v.gunung_api.code === code);
  if (!item) return res.status(404).json({ message: 'VAR not found' });
  return res.json(item);
});

app.get('/data/api/v2/volcano/ven/latest', checkV2AuthAndFaults, (req, res) => {
  res.json({ success: true, data: buildVenList(BASE_URL, state)[0] || null });
});

app.get('/data/api/v2/volcano/ven/filter', checkV2AuthAndFaults, (req, res) => {
  const code = String(req.query.code || '').toUpperCase();
  const items = buildVenList(BASE_URL, state).filter((v) => !code || v.code_ga === code);
  res.json(paginate(items, req, 15));
});

app.get('/data/api/v2/volcano/ven', checkV2AuthAndFaults, (req, res) => {
  res.json(paginate(buildVenList(BASE_URL, state), req, 15));
});

app.get('/data/api/v2/volcano/ven/:uuid', checkV2AuthAndFaults, (req, res) => {
  const item = buildVenList(BASE_URL, state).find((v) => v.id === req.params.uuid);
  if (!item) return res.status(404).json({ success: false, message: 'VEN not found' });
  return res.json({ success: true, data: item });
});

app.get('/data/api/v2/volcano/vona/latest', checkV2AuthAndFaults, (req, res) => {
  res.json({ success: true, data: buildVonaList(BASE_URL, state)[0] || null });
});

app.get('/data/api/v2/volcano/vona/filter', checkV2AuthAndFaults, (req, res) => {
  const code = String(req.query.code || '').toUpperCase();
  const items = buildVonaList(BASE_URL, state).filter((v) => !code || v.code_id === code);
  res.json(paginate(items, req, 15));
});

app.get('/data/api/v2/volcano/vona', checkV2AuthAndFaults, (req, res) => {
  res.json(paginate(buildVonaList(BASE_URL, state), req, 15));
});

app.get('/data/api/v2/volcano/vona/:uuid', checkV2AuthAndFaults, (req, res) => {
  const item = buildVonaList(BASE_URL, state).find((v) => v.uuid === req.params.uuid);
  if (!item) return res.status(404).json({ success: false, message: 'VONA not found' });
  return res.json({ success: true, data: item });
});

// VISUAL (0-indexed page=0!) + 1 kamera stale untuk uji edge case #8
function buildVisualCameras() {
  const recentIso = new Date(Date.now() - 2 * 60 * 1000).toISOString();
  const staleIso = new Date(Date.now() - 5 * 86400 * 1000).toISOString();
  return [
    {
      id: 'MER:KLG1:CCTV:0',
      volcano_code: 'MER',
      volcano_name: 'Merapi',
      station: 'Pos Kaliurang',
      sensor: 'CCTV',
      hit: 312,
      captured_at: recentIso,
      urls: [`${BASE_URL}/mock-assets/camera.svg?volcano=MER&sensor=CCTV`],
    },
    {
      id: 'MER:BBP2:THERMAL:0',
      volcano_code: 'MER',
      volcano_name: 'Merapi',
      station: 'Pos Babadan',
      sensor: 'THERMAL',
      hit: 198,
      captured_at: staleIso, // Sengaja lama (5 hari lalu) untuk uji edge-case kamera pos gangguan!
      urls: [`${BASE_URL}/mock-assets/camera.svg?volcano=MER&sensor=THERMAL`],
    },
    {
      id: 'SMR:SWR1:CCTV:0',
      volcano_code: 'SMR',
      volcano_name: 'Semeru',
      station: 'Pos Gunung Sawur',
      sensor: 'CCTV',
      hit: 405,
      captured_at: recentIso,
      urls: [`${BASE_URL}/mock-assets/camera.svg?volcano=SMR&sensor=CCTV`],
    },
  ];
}

app.get('/data/api/v2/volcano/visual', checkV2AuthAndFaults, (req, res) => {
  const code = String(req.query.volcano_code || '').toUpperCase();
  const page = Math.max(0, parseInt(req.query.page, 10) || 0);
  const size = Math.min(50, Math.max(1, parseInt(req.query.size, 10) || 10));
  const filtered = buildVisualCameras().filter((c) => !code || c.volcano_code === code);
  const offset = page * size;
  res.json({
    success: true,
    data: { total: filtered.length, offset, limit: size, data: filtered.slice(offset, offset + size) },
  });
});

app.get('/data/api/v2/volcano/visual/:id/detail', checkV2AuthAndFaults, (req, res) => {
  const cam = buildVisualCameras().find((c) => c.id === req.params.id);
  if (!cam) return res.status(404).json({ success: false, message: 'Camera not found' });
  return res.json({ success: true, data: cam });
});

// HELICORDER (0-indexed page=0!)
function buildHelicorders() {
  return [
    {
      id: 101,
      volcano_code: 'MER',
      volcano_name: 'Merapi',
      scnl: 'MEPAS_EHZ_VG_00',
      station: 'Pasarbubar',
      channel: 'EHZ',
      network: 'VG',
      location: '00',
      hit: 88,
      preview: {
        token: null,
        original_file_name: 'MEPAS_EHZ_VG_00.png',
        url: `${BASE_URL}/mock-assets/helicorder.svg?scnl=MEPAS_EHZ_VG_00&size=thumb`,
        caption: null,
      },
    },
    {
      id: 102,
      volcano_code: 'SMR',
      volcano_name: 'Semeru',
      scnl: 'SMRW_EHZ_VG_00',
      station: 'Argosuko',
      channel: 'EHZ',
      network: 'VG',
      location: '00',
      hit: 74,
      preview: {
        token: null,
        original_file_name: 'SMRW_EHZ_VG_00.png',
        url: `${BASE_URL}/mock-assets/helicorder.svg?scnl=SMRW_EHZ_VG_00&size=thumb`,
        caption: null,
      },
    },
  ];
}

app.get('/data/api/v2/volcano/helicorder', checkV2AuthAndFaults, (req, res) => {
  const code = String(req.query.volcano_code || '').toUpperCase();
  const page = Math.max(0, parseInt(req.query.page, 10) || 0);
  const size = Math.min(50, Math.max(1, parseInt(req.query.size, 10) || 10));
  const filtered = buildHelicorders().filter((h) => !code || h.volcano_code === code);
  const offset = page * size;
  res.json({
    success: true,
    data: { total: filtered.length, offset, limit: size, data: filtered.slice(offset, offset + size) },
  });
});

app.get('/data/api/v2/volcano/helicorder/:scnl/detail', checkV2AuthAndFaults, (req, res) => {
  const item = buildHelicorders().find((h) => h.scnl === req.params.scnl);
  if (!item) return res.status(404).json({ success: false, message: 'Helicorder not found' });
  return res.json({
    success: true,
    data: { ...item, preview: { ...item.preview, url: item.preview.url.replace('size=thumb', 'size=full') } },
  });
});

// ==================== 3. GERAKAN TANAH, GEMPA, DASHBOARD, AREA ====================
app.get('/data/api/v2/ground-movement/latest', checkV2AuthAndFaults, (req, res) => {
  res.json({ success: true, data: buildGroundMovements(BASE_URL)[0]._detail });
});

app.get('/data/api/v2/ground-movement/filter', checkV2AuthAndFaults, (req, res) => {
  const slim = buildGroundMovements(BASE_URL).map(({ _detail, ...rest }) => rest);
  res.json(paginate(slim, req, 15));
});

app.get('/data/api/v2/ground-movement', checkV2AuthAndFaults, (req, res) => {
  const slim = buildGroundMovements(BASE_URL).map(({ _detail, ...rest }) => rest);
  res.json(paginate(slim, req, 15));
});

app.get('/data/api/v2/ground-movement/:id', checkV2AuthAndFaults, (req, res) => {
  const item = buildGroundMovements(BASE_URL).find((g) => g.id === req.params.id);
  if (!item) return res.status(404).json({ success: false, message: 'Ground movement not found' });
  return res.json({ success: true, data: item._detail });
});

app.get('/data/api/v2/earthquake-tsunami/latest', checkV2AuthAndFaults, (req, res) => {
  res.json({ success: true, data: buildEarthquakes(BASE_URL, state)[0] || null });
});

app.get('/data/api/v2/earthquake-tsunami/filter', checkV2AuthAndFaults, (req, res) => {
  res.json(paginate(buildEarthquakes(BASE_URL, state), req, 15));
});

app.get('/data/api/v2/earthquake-tsunami', checkV2AuthAndFaults, (req, res) => {
  res.json(paginate(buildEarthquakes(BASE_URL, state), req, 15));
});

app.get('/data/api/v2/earthquake-tsunami/:id', checkV2AuthAndFaults, (req, res) => {
  const item = buildEarthquakes(BASE_URL, state).find((e) => e.id === req.params.id);
  if (!item) return res.status(404).json({ success: false, message: 'Earthquake not found' });
  return res.json({ success: true, data: item });
});

app.get('/data/api/v2/geohazard-dashboard/gunung-api', checkV2AuthAndFaults, (req, res) => {
  const vols = getBaseVolcanoes(BASE_URL, state.scenario);
  res.json({
    url: '',
    latest: [4, 3, 2, 1].map((lvl) => {
      const matching = vols.filter((v) => v.ga_status === lvl);
      return {
        level: lvl,
        status: STATUS_LABELS[lvl],
        jumlah: matching.length,
        daftar_gunungapi: matching.map((v) => v.ga_nama_gapi),
      };
    }),
  });
});

app.get('/data/api/v2/geohazard-dashboard/rektek', checkV2AuthAndFaults, (req, res) => {
  const t = fmtWib();
  res.json({
    lapsus: { date: t.date, context: 'Evaluasi Aktivitas Gunung Api Merapi', url: `${BASE_URL}/lapsus/1` },
    'gerakan-tanah': { date: t.date, context: 'Rekomendasi Teknis Gerakan Tanah Majalengka', url: `${BASE_URL}/gt/1` },
    'analisis-geologi': { date: t.date, context: 'Kajian Geologi Gempa Tektonik', url: `${BASE_URL}/eq/1` },
  });
});

app.get('/data/api/v2/geohazard-dashboard/statistics', checkV2AuthAndFaults, (req, res) => {
  res.json({
    var: buildVarList(BASE_URL, state.scenario, new Date()).length,
    ven: buildVenList(BASE_URL, state).length,
    vona: buildVonaList(BASE_URL, state).length,
  });
});

app.get('/data/api/v2/area/provinces', checkV2AuthAndFaults, (req, res) => {
  res.json({
    success: true,
    data: [
      { id: '32', name: 'JAWA BARAT' },
      { id: '33', name: 'JAWA TENGAH' },
      { id: '34', name: 'DI YOGYAKARTA' },
      { id: '35', name: 'JAWA TIMUR' },
    ],
  });
});

app.get('/data/api/v2/area/provinces/:province_id/cities', checkV2AuthAndFaults, (req, res) => {
  res.json({
    success: true,
    data: [
      { id: `${req.params.province_id}01`, name: 'KABUPATEN SLEMAN' },
      { id: `${req.params.province_id}02`, name: 'KABUPATEN MAGELANG' },
    ],
  });
});

app.get('/data/api/v2/area/cities/:city_id/districts', checkV2AuthAndFaults, (req, res) => {
  res.json({
    success: true,
    data: [
      { id: `${req.params.city_id}01`, name: 'CANGKRINGAN' },
      { id: `${req.params.city_id}02`, name: 'PAKEM' },
    ],
  });
});

// ==================== 4. PUBLIC GEOSPATIAL & CAP v1.2 (TANPA TOKEN!) ====================
app.get('/data/api/public/geohazard/my-location', checkPublicFaults, (req, res) => {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -11.5 || lat > 6.5 || lng < 94.5 || lng > 141.5) {
    return res.status(400).json({ success: false, message: 'Coordinates out of Indonesia bounds (lat -11.5..6.5, lng 94.5..141.5).' });
  }
  return res.json({ success: true, data: buildMyLocation(lat, lng) });
});

app.get('/data/api/public/geohazard/map-layer/layers', checkPublicFaults, (req, res) => {
  res.json({
    success: true,
    data: { workspaces: ['pmbgi', 'stakeholder_pvmbg'], layers: ['stakeholder_pvmbg:Jabar_Zonasi'] },
  });
});

app.get('/data/api/public/geohazard/map-layer/wms', checkPublicFaults, (req, res) => {
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(TRANSPARENT_PNG);
});

app.get('/data/api/public/cap/feed', checkPublicFaults, (req, res) => {
  res.setHeader('Content-Type', 'application/atom+xml; charset=utf-8');
  res.send(buildCapFeedXml(BASE_URL, buildVenList(BASE_URL, state)));
});

app.get('/data/api/public/cap/ven/:uuid', checkPublicFaults, (req, res) => {
  const ven = buildVenList(BASE_URL, state).find((v) => v.id === req.params.uuid);
  if (!ven) return res.status(404).type('text/plain').send('CAP VEN not found');
  res.setHeader('Content-Type', 'application/cap+xml; charset=utf-8');
  return res.send(buildCapVenXml(ven));
});

app.get('/data/api/public/cap/vona/:noticeNumber', checkPublicFaults, (req, res) => {
  const vona = buildVonaList(BASE_URL, state).find((v) => v.noticenumber === req.params.noticeNumber) || buildVonaList(BASE_URL, state)[0];
  res.setHeader('Content-Type', 'application/cap+xml; charset=utf-8');
  res.send(`<?xml version="1.0" encoding="UTF-8"?>
<alert xmlns="urn:oasis:names:tc:emergency:cap:1.2">
  <identifier>${vona.noticenumber}</identifier>
  <sent>${vona.issued_utc}</sent>
  <info>
    <headline>VONA ${vona.volcano} (${vona.cu_code})</headline>
    <description>${vona.description}</description>
    <area><areaDesc>${vona.volcano}</areaDesc><circle>${vona.volcano_information.latitude},${vona.volcano_information.longitude} 10.0</circle></area>
  </info>
</alert>`);
});

app.get('/data/api/public/cap/vona/latest/:smithsonianId', checkPublicFaults, (req, res) => {
  const vona =
    buildVonaList(BASE_URL, state).find((v) => String(v.smithsonian_id) === String(req.params.smithsonianId)) ||
    buildVonaList(BASE_URL, state)[0];
  res.setHeader('Content-Type', 'application/cap+xml; charset=utf-8');
  res.send(`<?xml version="1.0" encoding="UTF-8"?>
<alert xmlns="urn:oasis:names:tc:emergency:cap:1.2">
  <identifier>${vona.noticenumber}</identifier>
  <sent>${vona.issued_utc}</sent>
  <info>
    <headline>VONA ${vona.volcano} (${vona.cu_code})</headline>
    <description>${vona.description}</description>
    <area><areaDesc>${vona.volcano}</areaDesc><circle>${vona.volcano_information.latitude},${vona.volcano_information.longitude} 10.0</circle></area>
  </info>
</alert>`);
});

// ==================== MOCK VISUAL ASSETS (SVG) ====================
app.get('/mock-assets/camera.svg', (req, res) => {
  const vol = String(req.query.volcano || 'MER').replace(/[^A-Z0-9_-]/gi, '');
  const mode = String(req.query.mode || 'normal').replace(/[^a-z]/gi, '');
  res.setHeader('Content-Type', 'image/svg+xml');
  res.send(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360">
  <rect width="640" height="360" fill="#0f172a"/>
  <polygon points="120,310 320,120 520,310" fill="#334155"/>
  ${mode === 'eruption' ? '<circle cx="320" cy="95" r="55" fill="#d55e00" opacity="0.85"/>' : '<circle cx="320" cy="105" r="22" fill="#94a3b8" opacity="0.45"/>'}
  <text x="20" y="34" fill="#38bdf8" font-family="monospace" font-size="16">MOCK POS PENGAMATAN: ${vol} (${mode.toUpperCase()})</text>
  <text x="20" y="340" fill="#cbd5e1" font-family="monospace" font-size="13">${new Date().toISOString()} — MAGMA MOCK PROVIDER</text>
</svg>`);
});

app.get('/mock-assets/helicorder.svg', (req, res) => {
  const scnl = String(req.query.scnl || 'MEPAS_EHZ_VG_00').replace(/[^A-Z0-9_]/gi, '');
  res.setHeader('Content-Type', 'image/svg+xml');
  res.send(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="220" viewBox="0 0 640 220">
  <rect width="640" height="220" fill="#ffffff"/>
  <path d="M10 60 L120 60 L130 35 L140 85 L150 45 L160 72 L170 60 L630 60" stroke="#0072b2" fill="none" stroke-width="1.5"/>
  <path d="M10 120 L310 120 L320 90 L330 155 L340 100 L350 138 L360 120 L630 120" stroke="#d55e00" fill="none" stroke-width="1.5"/>
  <path d="M10 175 L630 175" stroke="#009e73" fill="none" stroke-width="1.2"/>
  <text x="14" y="24" fill="#0f172a" font-family="monospace" font-size="14">MOCK HELICORDER ${scnl}</text>
</svg>`);
});

app.listen(PORT, '127.0.0.1', () => {
  console.log(`magma-mock-provider listening on http://127.0.0.1:${PORT} (public: ${BASE_URL})`);
});
