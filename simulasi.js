// Simulasi bencana di satu lokasi. Bukan bagian dari API MAGMA; hanya dibaca RAKSA lewat RAKSA_DRILL_URL.
const crypto = require('crypto');

const ACTIVE_MS = 10 * 60 * 1000;
const MAX_ACTIVE = 10;

// `jarak`: letak pusat kejadian dari lokasi yang dipilih (km), supaya angka jarak di alarm masuk akal.
const KINDS = {
  gempa: { label: 'Gempa kuat', tingkat: 'Sirene, layar penuh', jarak: 25, magnitudo: 6.4 },
  tsunami: { label: 'Gempa berpotensi tsunami', tingkat: 'Sirene, layar penuh', jarak: 60, magnitudo: 7.6 },
  erupsi: { label: 'Gunung meletus (Level III)', tingkat: 'Sirene, layar penuh', jarak: 8 },
  awas: { label: 'Status gunung naik ke Awas', tingkat: 'Sirene, layar penuh', jarak: 8 },
  abu: { label: 'Abu letusan tipis (Level II)', tingkat: 'Notifikasi peringatan', jarak: 8 },
  longsor: { label: 'Hujan lebat di lereng (longsor, lahar)', tingkat: 'Notifikasi pemberitahuan', jarak: 0 },
};

const PLACES = {
  Bandung: [-6.91, 107.61],
  Jakarta: [-6.2, 106.82],
  Yogyakarta: [-7.8, 110.37],
  Semarang: [-6.99, 110.42],
  Surabaya: [-7.25, 112.75],
  Malang: [-7.98, 112.63],
  Denpasar: [-8.65, 115.22],
  Padang: [-0.95, 100.35],
  Medan: [3.59, 98.67],
  Makassar: [-5.14, 119.43],
  Palu: [-0.9, 119.87],
  Manado: [1.47, 124.84],
};

/** Menerima "-7.25, 112.75" atau tautan Google Maps. Mengembalikan null bila tidak terbaca atau di luar Indonesia. */
function parsePlace(text) {
  const value = String(text || '').trim().slice(0, 500);
  const number = '(-?\\d{1,3}(?:\\.\\d+)?)';
  const found =
    value.match(new RegExp(`!3d${number}!4d${number}`)) ||
    value.match(new RegExp(`@${number},${number}`)) ||
    value.match(new RegExp(`[?&](?:q|query|ll|lat)=${number}(?:,|%2C|&lon=)\\s*${number}`, 'i')) ||
    value.match(new RegExp(`^${number}\\s*[,; ]\\s*${number}$`));
  if (!found) return null;
  const lat = Number(found[1]);
  const lon = Number(found[2]);
  if (lat < -11.5 || lat > 6.5 || lon < 94.5 || lon > 141.5) return null;
  return { lat, lon };
}

function activeDrills(drills, now = Date.now()) {
  return (Array.isArray(drills) ? drills : []).filter((d) => Date.parse(d.berakhir) > now);
}

function createDrill({ jenis, lat, lon, magnitudo }, now = Date.now()) {
  const kind = Object.hasOwn(KINDS, String(jenis)) ? KINDS[jenis] : null;
  if (!kind) return null;
  const chosen = Number(magnitudo);
  return {
    id: crypto.randomUUID(),
    jenis,
    // Dibulatkan sekitar 1 km karena alamat ini bisa dibaca siapa saja.
    lat: Math.round((lat - kind.jarak / 111.32) * 100) / 100,
    lon: Math.round(lon * 100) / 100,
    magnitudo: kind.magnitudo ? (chosen >= 5 && chosen <= 9.5 ? chosen : kind.magnitudo) : null,
    kedalaman_km: kind.magnitudo ? 10 : null,
    dibuat: new Date(now).toISOString(),
    berakhir: new Date(now + ACTIVE_MS).toISOString(),
  };
}

const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function panelHtml(drills, message = '', now = Date.now()) {
  const places = Object.entries(PLACES)
    .map(([name, [lat, lon]]) => `<option value="${lat}, ${lon}">${name}</option>`)
    .join('');
  const kinds = Object.entries(KINDS)
    .map(
      ([key, k], i) =>
        `<label class="kind"><input type="radio" name="jenis" value="${key}" ${i ? '' : 'checked'} /><span><b>${k.label}</b><small>${k.tingkat}</small></span></label>`
    )
    .join('');
  const rows = activeDrills(drills, now)
    .map((d) => `<li>${escapeHtml(KINDS[d.jenis]?.label || d.jenis)} di ${d.lat}, ${d.lon}. Berakhir ${Math.ceil((Date.parse(d.berakhir) - now) / 60000)} menit lagi.</li>`)
    .join('');
  return `<section class="drill" id="simulasi">
      <h2>Bunyikan alarm di lokasi teman</h2>
      <p>HP di sekitar lokasi ini berbunyi dalam 1 sampai 2 menit. Syaratnya: di aplikasi Sentinel, buka tab Kesiapan lalu nyalakan <b>Ikut simulasi</b>, dan lokasinya sudah tersimpan. Semua pesan bertulisan SIMULASI.</p>
      ${message ? `<p class="drill-message" role="status">${escapeHtml(message)}</p>` : ''}
      <form method="POST" action="/admin/simulasi">
        <label for="lokasi">Lokasi teman</label>
        <input id="lokasi" name="lokasi" required maxlength="500" autocomplete="off" placeholder="-7.25, 112.75 atau tautan Google Maps" />
        <label for="kota">Atau pilih kota</label>
        <select id="kota" onchange="if(this.value)document.getElementById('lokasi').value=this.value"><option value="">Pilih kota</option>${places}</select>
        <fieldset><legend>Bencana</legend>${kinds}</fieldset>
        <label for="magnitudo">Kekuatan gempa (hanya untuk gempa dan tsunami)</label>
        <input id="magnitudo" name="magnitudo" type="number" min="5" max="9.5" step="0.1" placeholder="6.4" />
        <button type="submit" class="btn-main">Mulai simulasi</button>
      </form>
      ${rows ? `<h3>Sedang berjalan</h3><ul>${rows}</ul><form method="POST" action="/admin/simulasi/hapus"><button type="submit" class="btn-sec">Hentikan semua</button></form>` : ''}
    </section>`;
}

const PANEL_CSS = `
    .drill{background:#1e293b;border:1px solid #334155;border-radius:10px;padding:18px;margin-bottom:24px;line-height:1.5;}
    .drill h2{margin:0 0 6px;font-size:18px;}.drill h3{margin:18px 0 4px;font-size:15px;}.drill p{margin:0 0 12px;font-size:14px;color:#cbd5e1;}
    .drill label[for],.drill legend{display:block;margin:12px 0 5px;font-size:13px;font-weight:700;}
    .drill input:not([type=radio]),.drill select{width:100%;box-sizing:border-box;padding:11px;border-radius:8px;border:1px solid #64748b;background:#0f172a;color:#f8fafc;font:inherit;}
    .drill fieldset{border:0;padding:0;margin:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:8px;}.drill legend{grid-column:1/-1;}
    .kind{display:flex;gap:10px;align-items:flex-start;padding:10px 12px;border:1px solid #475569;border-radius:8px;cursor:pointer;}.kind:has(:checked){border-color:#38bdf8;background:#0c3049;}
    .kind small{display:block;color:#cbd5e1;}.btn-main{width:100%;margin-top:16px;padding:13px;border:0;border-radius:8px;background:#38bdf8;color:#082f49;font:inherit;font-weight:800;cursor:pointer;}
    .drill .drill-message{padding:10px 12px;border-radius:8px;background:#422006;color:#fde68a;}`;

module.exports = { KINDS, MAX_ACTIVE, PANEL_CSS, parsePlace, activeDrills, createDrill, panelHtml };
