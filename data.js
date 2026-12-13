const crypto = require('crypto');

const STATUS_LABELS = {
  1: 'Level I (Normal)',
  2: 'Level II (Waspada)',
  3: 'Level III (Siaga)',
  4: 'Level IV (Awas)',
};

function fmtWib(date = new Date()) {
  const wib = new Date(date.getTime() + 7 * 3600 * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  const y = wib.getUTCFullYear();
  const m = pad(wib.getUTCMonth() + 1);
  const d = pad(wib.getUTCDate());
  const hh = pad(wib.getUTCHours());
  const mm = pad(wib.getUTCMinutes());
  const ss = pad(wib.getUTCSeconds());
  return {
    date: `${y}-${m}-${d}`,
    dateDmy: `${d}-${m}-${y}`,
    time: `${hh}:${mm}`,
    timeDash: `${hh}-${mm}-${ss}`,
    datetime: `${y}-${m}-${d} ${hh}:${mm}:${ss}`,
    notice: `${y}${m}${d}${hh}00`,
    iso: date.toISOString().replace(/\.\d{3}Z$/, 'Z'),
  };
}

function getBaseVolcanoes(baseUrl, scenario) {
  const merapiHasVona = scenario === 'eruption_merapi';
  return [
    {
      ga_code: 'LWL',
      smithsonian_id: 264180,
      ga_nama_gapi: 'Lewotobi Laki-laki',
      ga_kab_gapi: 'Flores Timur',
      ga_prov_gapi: 'Nusa Tenggara Timur',
      ga_koter_gapi: 'Larantuka',
      ga_elev_gapi: 1584,
      ga_lon_gapi: 122.775,
      ga_lat_gapi: -8.542,
      ga_status: 4,
      has_vona: true,
      url: `${baseUrl}/volcano/LWL`,
      since: { date: '2026-11-04', timezone_type: 8, timezone: 'Asia/Makassar' },
    },
    {
      ga_code: 'MER',
      smithsonian_id: 263250,
      ga_nama_gapi: 'Merapi',
      ga_kab_gapi: 'Sleman, Magelang, Boyolali, Klaten',
      ga_prov_gapi: 'DI Yogyakarta dan Jawa Tengah',
      ga_koter_gapi: 'Yogyakarta',
      ga_elev_gapi: 2968,
      ga_lon_gapi: 110.442,
      ga_lat_gapi: -7.542,
      ga_status: 3,
      has_vona: merapiHasVona,
      url: `${baseUrl}/volcano/MER`,
      since: { date: '2020-11-05', timezone_type: 7, timezone: 'Asia/Jakarta' },
    },
    {
      ga_code: 'SMR',
      smithsonian_id: 263300,
      ga_nama_gapi: 'Semeru',
      ga_kab_gapi: 'Lumajang, Malang',
      ga_prov_gapi: 'Jawa Timur',
      ga_koter_gapi: 'Lumajang',
      ga_elev_gapi: 3676,
      ga_lon_gapi: 112.92,
      ga_lat_gapi: -8.108,
      ga_status: 3,
      has_vona: true,
      url: `${baseUrl}/volcano/SMR`,
      since: { date: '2021-12-16', timezone_type: 7, timezone: 'Asia/Jakarta' },
    },
    {
      ga_code: 'IBU',
      smithsonian_id: 268030,
      ga_nama_gapi: 'Ibu',
      ga_kab_gapi: 'Halmahera Barat',
      ga_prov_gapi: 'Maluku Utara',
      ga_koter_gapi: 'Jailolo',
      ga_elev_gapi: 1325,
      ga_lon_gapi: 127.63,
      ga_lat_gapi: 1.488,
      ga_status: 3,
      has_vona: true,
      url: `${baseUrl}/volcano/IBU`,
      since: { date: '2026-05-08', timezone_type: 9, timezone: 'Asia/Jayapura' },
    },
    {
      ga_code: 'KRA',
      smithsonian_id: 262000,
      ga_nama_gapi: 'Anak Krakatau',
      ga_kab_gapi: 'Lampung Selatan',
      ga_prov_gapi: 'Lampung',
      ga_koter_gapi: 'Kalianda',
      ga_elev_gapi: 157,
      ga_lon_gapi: 105.423,
      ga_lat_gapi: -6.102,
      ga_status: 2,
      has_vona: false,
      url: `${baseUrl}/volcano/KRA`,
      since: { date: '2024-03-25', timezone_type: 7, timezone: 'Asia/Jakarta' },
    },
    {
      ga_code: 'BMR',
      smithsonian_id: 263310,
      ga_nama_gapi: 'Bromo',
      ga_kab_gapi: 'Probolinggo, Pasuruan, Malang, Lumajang',
      ga_prov_gapi: 'Jawa Timur',
      ga_koter_gapi: 'Probolinggo',
      ga_elev_gapi: 2329,
      ga_lon_gapi: 112.95,
      ga_lat_gapi: -7.942,
      ga_status: 1,
      has_vona: false,
      url: `${baseUrl}/volcano/BMR`,
      since: { date: '2023-12-13', timezone_type: 7, timezone: 'Asia/Jakarta' },
    },
  ];
}

function buildVarList(baseUrl, scenario, nowDate) {
  const t = fmtWib(nowDate);
  return getBaseVolcanoes(baseUrl, scenario).map((v) => {
    const isMerapiErupt = v.ga_code === 'MER' && scenario === 'eruption_merapi';
    return {
      gunung_api: {
        code: v.ga_code,
        nama: v.ga_nama_gapi,
        deskripsi: `Gunung api ${v.ga_nama_gapi} berada di ${v.ga_prov_gapi} pada ketinggian ${v.ga_elev_gapi} mdpl.`,
        status: v.ga_status,
        koordinat: { latitude: v.ga_lat_gapi, longitude: v.ga_lon_gapi },
        elevation: v.ga_elev_gapi,
      },
      laporan_terakhir: {
        noticenumber: t.notice,
        tanggal: t.date,
        dibuat_oleh: 'Pengamat Gunung Api PVMBG (Mock)',
        visual: {
          deskripsi: isMerapiErupt
            ? 'Teramati kolom erupsi kelabu tebal setinggi 5000 m di atas puncak condong ke arah barat daya.'
            : `Gunung api ${v.ga_nama_gapi} terlihat jelas hingga tertutup kabut 0-II. Asap kawah putih tipis tinggi 50-100 m.`,
          lainnya: isMerapiErupt ? 'Terdengar suara gemuruh dari Pos Pengamatan Kaliurang.' : 'Nihil.',
          foto: `${baseUrl}/mock-assets/camera.svg?volcano=${v.ga_code}`,
        },
        // Sengaja memakai entitas &deg;C untuk menguji html_entity_decode() di Role 1 (sesuai API.md)
        klimatologi: {
          deskripsi: isMerapiErupt
            ? 'Cuaca mendung, angin kencang ke arah barat daya. Suhu udara 19.5-24.0&deg;C.'
            : 'Cuaca cerah hingga berawan, angin lemah ke arah barat. Suhu udara 21.0-28.5&deg;C.',
        },
        gempa: {
          deskripsi: isMerapiErupt
            ? [
                '4 kali gempa Letusan/Erupsi dengan amplitudo 35-45 mm, durasi 120-180 detik',
                '28 kali gempa Guguran dengan amplitudo 4-18 mm, durasi 40-115 detik',
                '14 kali gempa Hybrid/Fase Banyak dengan amplitudo 3-11 mm',
              ]
            : [
                '12 kali gempa Guguran dengan amplitudo 3-12 mm, durasi 35-90 detik',
                '6 kali gempa Hybrid/Fase Banyak dengan amplitudo 2-8 mm',
                '2 kali gempa Tektonik Jauh dengan amplitudo 4-9 mm',
              ],
          grafik: '',
        },
        rekomendasi:
          v.ga_status >= 3
            ? `1. Potensi bahaya saat ini berupa guguran lava dan awan panas pada sektor selatan-barat daya maksimal 5 km.\n2. Masyarakat agar tidak melakukan kegiatan apapun di daerah potensi bahaya dalam radius 3 km dari puncak.\n3. Masyarakat agar mengantisipasi gangguan akibat abu vulkanik serta mewaspadai bahaya lahar terutama saat terjadi hujan di seputar G. ${v.ga_nama_gapi}.`
            : `Masyarakat dan wisatawan tidak mendekati kawah aktif dalam radius 1.5 km dari puncak G. ${v.ga_nama_gapi}.`,
      },
      url: `${baseUrl}/volcano/var/${v.ga_code}/${t.notice}`,
      share: {
        url: `${baseUrl}/volcano/var/${v.ga_code}/${t.notice}`,
        description: `Laporan Aktivitas G. ${v.ga_nama_gapi} (${STATUS_LABELS[v.ga_status]})`,
        photo: `${baseUrl}/mock-assets/camera.svg?volcano=${v.ga_code}`,
      },
    };
  });
}

function buildVenList(baseUrl, state) {
  const baseTime = new Date(Date.now() - 45 * 60 * 1000);
  const tBase = fmtWib(baseTime);
  const list = [
    {
      id: '11111111-1111-4111-8111-111111111101',
      code_ga: 'SMR',
      nama_gunung_api: 'Semeru',
      latitude: -8.108,
      longitude: 112.92,
      elevation: 3676,
      local_date: tBase.date,
      local_time: tBase.time,
      local_datetime: tBase.datetime,
      time_zone: 'WIB',
      iso_datetime: tBase.iso,
      foto: `${baseUrl}/mock-assets/camera.svg?volcano=SMR`,
      tingkat_aktivitas: 'Level III (Siaga)',
      rekomendasi: 'Tidak melakukan aktivitas apapun di sektor tenggara di sepanjang Besuk Kobokan sejauh 13 km dari puncak.',
      deskripsi: {
        visual: 'Terjadi erupsi G. Semeru dengan tinggi kolom abu teramati ± 800 m di atas puncak (± 4476 m di atas permukaan laut). Kolom abu condong ke arah selatan.',
        instrumental: 'Erupsi ini terekam di seismograf dengan amplitudo maksimum 22.0 mm dan durasi 114.0 detik.',
      },
      pelapor: 'Pos Pengamatan G. Semeru',
      share: {
        url: `${baseUrl}/volcano/ven/11111111-1111-4111-8111-111111111101`,
        description: 'Erupsi G. Semeru 800 m di atas puncak',
        photo: `${baseUrl}/mock-assets/camera.svg?volcano=SMR`,
      },
    },
  ];

  if (state.scenario === 'eruption_merapi' && state.scenarioEvents.merapiVen) {
    list.unshift(state.scenarioEvents.merapiVen);
  }
  return list;
}

function buildVonaList(baseUrl, state) {
  const baseTime = new Date(Date.now() - 40 * 60 * 1000);
  const tBase = fmtWib(baseTime);
  const list = [
    {
      uuid: '22222222-2222-4222-8222-222222222201',
      noticenumber: '2026SMR0901',
      issued: tBase.datetime,
      issued_utc: tBase.iso,
      code_id: 'SMR',
      smithsonian_id: 263300,
      volcano: 'Semeru',
      cu_code: 'ORANGE',
      prev_code: 'ORANGE',
      location: 'S 08 deg 06 min 29 sec E 112 deg 55 min 12 sec',
      vas: 'Continuous ash emission observed.',
      // Quirk asli API MAGMA: vch_asl=800 (di atas puncak), vch_summit=elevation-800
      vch_summit: 2876,
      vch_asl: 800,
      vch_other: 'Ash cloud moving to south.',
      remarks: null,
      type: 'REAL',
      sent: true,
      volcano_information: { code: 'SMR', name: 'Semeru', latitude: -8.108, longitude: 112.92, elevation: 3676 },
      description: 'Volcanic ash cloud observed at 4476 M above sea level or 2625 FT (800 M) above summit. Ash cloud moving to south.',
      share: { url: `${baseUrl}/volcano/vona/22222222-2222-4222-8222-222222222201`, description: 'VONA Semeru ORANGE' },
    },
  ];

  if (state.scenario === 'eruption_merapi' && state.scenarioEvents.merapiVona) {
    list.unshift(state.scenarioEvents.merapiVona);
  }
  return list;
}

function buildGroundMovements(baseUrl) {
  const t = fmtWib(new Date(Date.now() - 3 * 3600 * 1000));
  return [
    {
      id: '33333333-3333-4333-8333-333333333301',
      judul: 'Gerakan Tanah di Kec. Talaga, Kab. Majalengka, Jawa Barat',
      pelapor: 'Tim Tanggap Darurat Gerakan Tanah PVMBG',
      local_datetime: t.datetime,
      updated_at: t.datetime,
      time_zone: 'WIB',
      iso_datetime: t.iso,
      latitude: -7.016,
      longitude: 108.281,
      provinsi: 'JAWA BARAT',
      kabupaten_kota: 'KABUPATEN MAJALENGKA',
      kecamatan: 'TALAGA',
      kelurahan: 'CIKEUSAL',
      deskripsi: 'Terjadi longsoran bahan rombakan pada lereng curam setelah hujan intensitas tinggi selama 4 jam.',
      kerentanan: 'Zona Kerentanan Gerakan Tanah Menengah hingga Tinggi.',
      rekomendasi: 'Warga di sekitar mahkota longsoran diimbau waspada retakan baru saat hujan deras.',
      url: `${baseUrl}/ground-movement/33333333-3333-4333-8333-333333333301`,
      thumbnail: `${baseUrl}/mock-assets/camera.svg?volcano=LANDSLIDE`,
      share: { url: `${baseUrl}/ground-movement/33333333-3333-4333-8333-333333333301`, description: 'Gerakan Tanah Majalengka' },
      _detail: {
        laporan: {
          id: '33333333-3333-4333-8333-333333333301',
          peta: null,
          pelapor: 'Tim Tanggap Darurat Gerakan Tanah PVMBG',
          judul: 'Gerakan Tanah di Kec. Talaga, Kab. Majalengka, Jawa Barat',
          local_date: t.date,
          local_time: t.timeDash,
          local_datetime: t.datetime,
          time_zone: 'WIB',
          iso_datetime: t.iso,
          updated_at: t.datetime,
          tingkat_kerentanan: [],
          // HTML dengan atribut style & script uji XSS sanitizer Role 1!
          deskripsi: '<p class="MsoNormal" style="color:red">Terjadi <strong>gerakan tanah tipe longsoran</strong> di lereng curam Kec. Talaga.</p><script>window.__xss_test=1</script>',
          foto_sosialisasi: null,
          foto_kejadian: [`${baseUrl}/mock-assets/camera.svg?volcano=LANDSLIDE`],
        },
        rekomendasi: [
          '<p>1. Masyarakat agar <strong>menjauhi area retakan lereng</strong> saat hujan lebat.</p>',
          '<p>2. Segera tutup retakan tanah agar air permukaan tidak meresap ke bidang gelincir.</p>',
        ],
        share: { url: `${baseUrl}/ground-movement/33333333-3333-4333-8333-333333333301`, description: 'Gerakan Tanah Majalengka' },
      },
    },
    // Quirk #5 API MAGMA: baris migrasi tanpa koordinat (latitude: null, longitude: null)
    {
      id: '33333333-3333-4333-8333-333333333302',
      judul: 'Laporan Historis Gerakan Tanah Kab. Cianjur (Tanpa Koordinat)',
      pelapor: 'PVMBG',
      local_datetime: t.datetime,
      updated_at: t.datetime,
      time_zone: 'WIB',
      iso_datetime: t.iso,
      latitude: null,
      longitude: null,
      provinsi: 'JAWA BARAT',
      kabupaten_kota: 'KABUPATEN CIANJUR',
      kecamatan: 'CIUGENANG',
      kelurahan: null,
      deskripsi: 'Laporan gerakan tanah migrasi data lama tanpa koordinat titik.',
      kerentanan: 'Tinggi',
      rekomendasi: 'Waspada saat hujan.',
      url: `${baseUrl}/ground-movement/33333333-3333-4333-8333-333333333302`,
      thumbnail: null,
      share: { url: `${baseUrl}/ground-movement/33333333-3333-4333-8333-333333333302`, description: 'Gerakan Tanah Cianjur' },
      _detail: {
        laporan: {
          id: '33333333-3333-4333-8333-333333333302',
          peta: null,
          pelapor: 'PVMBG',
          judul: 'Laporan Historis Gerakan Tanah Kab. Cianjur (Tanpa Koordinat)',
          local_date: t.date,
          local_time: t.timeDash,
          local_datetime: t.datetime,
          time_zone: 'WIB',
          iso_datetime: t.iso,
          updated_at: t.datetime,
          tingkat_kerentanan: [],
          deskripsi: '<p>Data migrasi lama tanpa koordinat GPS.</p>',
          foto_sosialisasi: null,
          foto_kejadian: null,
        },
        rekomendasi: ['<p>Pantau kondisi lereng secara berkala.</p>'],
        share: { url: `${baseUrl}/ground-movement/33333333-3333-4333-8333-333333333302`, description: 'Gerakan Tanah Cianjur' },
      },
    },
  ];
}

function buildEarthquakes(baseUrl, state) {
  const t = fmtWib(new Date(Date.now() - 2 * 3600 * 1000));
  const list = [
    {
      id: '44444444-4444-4444-8444-444444444401',
      judul: 'Kajian Kejadian Gempa Bumi M 5.4 Kepulauan Tanimbar',
      deskripsi: '<p>Gempa bumi tektonik berkekuatan <strong>M 5.4</strong> terjadi pada kedalaman 118 km akibat aktivitas subduksi Laut Banda.</p>',
      rekomendasi: '<p>Masyarakat diimbau tetap tenang dan tidak terpengaruh isu yang tidak dapat dipertanggungjawabkan.</p>',
      date: t.date,
      local_datetime: t.datetime,
      time_zone: 'WIB',
      magnitude: 5.4,
      kedalaman: 118.0,
      latitude: -7.08,
      longitude: 130.07,
      lokasi: 'Kepulauan Tanimbar, Maluku',
      kota_terdekat: 'Saumlaki',
      zone: 'WIB',
      intensitas: 'III MMI',
      berpotensi_tsunami: false,
      url: `${baseUrl}/earthquake/44444444-4444-4444-8444-444444444401`,
      thumbnail: null,
      share: { url: `${baseUrl}/earthquake/44444444-4444-4444-8444-444444444401`, description: 'Gempa M 5.4 Tanimbar' },
    },
  ];

  if (state.scenario === 'quake_tsunami' && state.scenarioEvents.tsunamiQuake) {
    list.unshift(state.scenarioEvents.tsunamiQuake);
  }
  return list;
}

function buildPressReleases(baseUrl, state) {
  const t = fmtWib(new Date(Date.now() - 6 * 3600 * 1000));
  const list = [
    {
      id: '55555555-5555-4555-8555-555555555501',
      title: 'Klarifikasi Hoaks: Isu Letusan Besar Anak Krakatau Tidak Benar',
      route: 'klarifikasi-hoaks-anak-krakatau',
      letter_number: '120.Lap/GL.03/BGV/2026',
      date: t.iso,
      author: 'Humas PVMBG Badan Geologi',
      volcano: { code: 'KRA', name: 'Anak Krakatau' },
      thumbnail: `${baseUrl}/mock-assets/camera.svg?volcano=KRA`,
      detail_url: `${baseUrl}/press-release/klarifikasi-hoaks-anak-krakatau`,
      _detail: {
        content: '<p>Beredar video singkat di media sosial yang mengklaim <strong>Gunung Anak Krakatau</strong> meletus besar malam ini. Berdasarkan rekaman seismograf dan CCTV resmi PVMBG, status tetap <strong>Level II (Waspada)</strong>.</p>',
        status: 1,
        hit: 1420,
        categories: ['Gunung Api', 'Klarifikasi'],
        tags: ['Hoaks', 'Klarifikasi', 'Anak Krakatau'],
        documents: [],
        maps: [],
        images: [`${baseUrl}/mock-assets/camera.svg?volcano=KRA`],
      },
    },
  ];

  if (state.scenario === 'hoax_clarification' && state.scenarioEvents.hoaxPress) {
    list.unshift(state.scenarioEvents.hoaxPress);
  }
  return list;
}

function buildMyLocation(lat, lng) {
  const distKm = (lat1, lon1, lat2, lon2) => {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  };

  const dMerapi = distKm(lat, lng, -7.542, 110.442);
  const dSemeru = distKm(lat, lng, -8.108, 112.92);

  let provinsi = 'DI YOGYAKARTA';
  let kab_kota = 'SLEMAN';
  let volcano = null;
  let volcano_advisory = null;
  let ground_movement = {
    unsur: 'Menengah',
    keterangan: 'Pada zona ini dapat terjadi gerakan tanah jika curah hujan di atas normal, terutama pada daerah yang berbatasan dengan lembah sungai atau tebing jalan.',
    wilayah: 'Jawa Tengah / DI Yogyakarta',
    zona: '003',
  };
  let tsunami = null;

  if (dMerapi <= 20) {
    volcano = {
      id: 254,
      namobj: 'MERAPI',
      remark:
        dMerapi <= 7
          ? 'Kawasan Rawan Bencana III: sering terlanda aliran awan panas, aliran lava, guguran batu, lontaran batu pijar, dan hujan abu lebat.'
          : 'Kawasan Rawan Bencana II: berpotensi terlanda awan panas, aliran lava, guguran batu, dan lahar.',
      indga: dMerapi <= 7 ? 3 : 2,
    };
    // Sengaja aktifkan volcano_advisory (indga: 0) di lereng selatan Merapi untuk uji edge-case #7!
    if (lat < -7.54 && lat > -7.72) {
      volcano_advisory = {
        id: 9001,
        namobj: 'MERAPI',
        remark: 'Pemodelan Lahar / Prakiraan Aliran Rombakan Sungai Kali Gendol & Kali Boyong (Pemodelan Sementara, BUKAN KRB Resmi).',
        indga: 0,
      };
    }
    ground_movement.unsur = dMerapi <= 10 ? 'Tinggi' : 'Menengah';
  } else if (dSemeru <= 20) {
    provinsi = 'JAWA TIMUR';
    kab_kota = 'LUMAJANG';
    volcano = {
      id: 263,
      namobj: 'SEMERU',
      remark: 'Kawasan Rawan Bencana Gunung Api Semeru sektor Besuk Kobokan.',
      indga: dSemeru <= 8 ? 3 : 2,
    };
    ground_movement.unsur = 'Tinggi';
  } else if (lat <= -7.95 && lat >= -8.35 && lng >= 109.5 && lng <= 111.5) {
    provinsi = 'DI YOGYAKARTA';
    kab_kota = 'BANTUL';
    tsunami = {
      krbid: 'TSU-01',
      kelas: 'Kawasan Rawan Bencana Tsunami Tinggi',
      namobj: 'Pesisir Selatan Jawa',
    };
  }

  return {
    provinsi,
    kab_kota,
    volcano,
    volcano_advisory,
    ground_movement,
    earthquake: {
      krbid: '204',
      kelas: 'Kawasan Rawan Bencana Gempabumi Menengah',
      namobj: 'Berpotensi terlanda guncangan gempa bumi skala intensitas VII-VIII MMI',
    },
    tsunami,
  };
}

function createScenarioEventPayload(baseUrl, scenario) {
  const now = new Date();
  const t = fmtWib(now);
  const uid = crypto.randomUUID();

  if (scenario === 'eruption_merapi') {
    const vonaUuid = crypto.randomUUID();
    return {
      merapiVen: {
        id: uid,
        code_ga: 'MER',
        nama_gunung_api: 'Merapi',
        latitude: -7.542,
        longitude: 110.442,
        elevation: 2968,
        local_date: t.date,
        local_time: t.time,
        local_datetime: t.datetime,
        time_zone: 'WIB',
        iso_datetime: t.iso,
        foto: `${baseUrl}/mock-assets/camera.svg?volcano=MER&mode=eruption`,
        tingkat_aktivitas: 'Level III (Siaga)',
        rekomendasi:
          'Masyarakat di lereng selatan-barat daya agar menjauhi radius 7 km dari puncak dan bantaran sungai Kali Boyong, Kali Bedog, Kali Krasak, dan Kali Bebeng.',
        deskripsi: {
          visual:
            'Terjadi erupsi G. Merapi dengan tinggi kolom abu teramati ± 5000 m di atas puncak (± 7968 m di atas permukaan laut). Kolom abu berwarna kelabu dengan intensitas tebal condong ke arah barat daya.',
          instrumental: 'Erupsi ini terekam di seismograf dengan amplitudo maksimum 45.0 mm dan durasi 180.0 detik.',
        },
        pelapor: 'BPPTKG / Pos Pengamatan G. Merapi (Mock Scenario)',
        share: {
          url: `${baseUrl}/volcano/ven/${uid}`,
          description: 'Erupsi G. Merapi ± 5000 m di atas puncak (Skenario Simulasi)',
          photo: `${baseUrl}/mock-assets/camera.svg?volcano=MER&mode=eruption`,
        },
      },
      merapiVona: {
        uuid: vonaUuid,
        noticenumber: `2026MER${Math.floor(1000 + Math.random() * 8999)}`,
        issued: t.datetime,
        issued_utc: t.iso,
        code_id: 'MER',
        smithsonian_id: 263250,
        volcano: 'Merapi',
        cu_code: 'ORANGE',
        prev_code: 'YELLOW',
        location: 'S 07 deg 32 min 31 sec E 110 deg 26 min 31 sec',
        vas: 'Explosive eruption with ash plume up to 5000 m above summit.',
        // Quirk asli VONA: vch_asl berisi tinggi di atas puncak (5000), vch_summit negatif (-2032)!
        vch_summit: -2032,
        vch_asl: 5000,
        vch_other: 'Ash cloud moving to southwest.',
        remarks: 'Mock simulation scenario #2',
        type: 'REAL',
        sent: true,
        volcano_information: { code: 'MER', name: 'Merapi', latitude: -7.542, longitude: 110.442, elevation: 2968 },
        description:
          'Volcanic ash cloud observed at 7968 M above sea level or 16404 FT (5000 M) above summit. Ash cloud moving to southwest.',
        share: { url: `${baseUrl}/volcano/vona/${vonaUuid}`, description: 'VONA Merapi ORANGE 5000m' },
      },
    };
  }

  if (scenario === 'quake_tsunami') {
    return {
      tsunamiQuake: {
        id: uid,
        judul: 'Kajian Gempa Bumi M 6.4 Selatan Yogyakarta — Berpotensi Tsunami',
        deskripsi:
          '<p>Telah terjadi gempa bumi tektonik berkekuatan <strong>M 6.4</strong> pada kedalaman <strong>12 km</strong> di Samudra Hindia Selatan Yogyakarta. <em>Analisis awal menunjukkan potensi tsunami lokal di pesisir selatan Jawa.</em></p>',
        rekomendasi:
          '<p>Masyarakat di pesisir selatan DIY dan Jawa Tengah agar <strong>segera menjauhi pantai menuju dataran tinggi</strong> sambil menunggu arahan resmi BPBD dan BMKG.</p>',
        date: t.date,
        local_datetime: t.datetime,
        time_zone: 'WIB',
        magnitude: 6.4,
        kedalaman: 12.0,
        latitude: -8.65,
        longitude: 110.32,
        lokasi: '88 km Barat Daya Bantul, DI Yogyakarta',
        kota_terdekat: 'Bantul',
        zone: 'WIB',
        intensitas: 'V-VI MMI',
        berpotensi_tsunami: true,
        url: `${baseUrl}/earthquake/${uid}`,
        thumbnail: null,
        share: { url: `${baseUrl}/earthquake/${uid}`, description: 'Gempa M 6.4 Selatan Yogyakarta Berpotensi Tsunami' },
      },
    };
  }

  if (scenario === 'hoax_clarification') {
    const slug = `klarifikasi-hoaks-video-erupsi-${Date.now()}`;
    return {
      hoaxPress: {
        id: uid,
        title: 'KLARIFIKASI HOAKS: Video Viral Awan Panas Menuju Kota Yogyakarta Tidak Benar',
        route: slug,
        letter_number: `999.Klar/GL.03/BGV/2026`,
        date: t.iso,
        author: 'Tim Klarifikasi PVMBG (Mock Scenario)',
        volcano: { code: 'MER', name: 'Merapi' },
        thumbnail: `${baseUrl}/mock-assets/camera.svg?volcano=MER`,
        detail_url: `${baseUrl}/press-release/${slug}`,
        _detail: {
          content:
            '<p>Beredar potongan video di grup pesan singkat yang mengklaim awan panas Merapi telah mencapai pusat kota. <strong>Informasi tersebut HOAKS.</strong> Video tersebut merupakan rekaman lama tahun 2010 yang disunting ulang.</p><p>Masyarakat diminta memverifikasi langsung melalui kanal resmi MAGMA Indonesia dan kamera pemantau pos.</p>',
          status: 1,
          hit: 512,
          categories: ['Klarifikasi', 'Hoaks'],
          tags: ['Hoaks', 'Klarifikasi', 'Merapi'],
          documents: [],
          maps: [],
          images: [`${baseUrl}/mock-assets/camera.svg?volcano=MER`],
        },
      },
    };
  }

  return {};
}

function buildCapFeedXml(baseUrl, venList) {
  const updated = new Date().toISOString();
  const entries = venList
    .map(
      (v) => `  <entry>
    <id>urn:magma:ven:${v.id}</id>
    <title>Erupsi G. ${v.nama_gunung_api} (${v.tingkat_aktivitas})</title>
    <updated>${v.iso_datetime}</updated>
    <link rel="alternate" type="application/cap+xml" href="${baseUrl}/data/api/public/cap/ven/${v.id}"/>
    <summary>${v.deskripsi.visual}</summary>
  </entry>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <id>urn:magma:cap:feed</id>
  <title>MAGMA Indonesia CAP Feed (Mock Provider)</title>
  <updated>${updated}</updated>
${entries}
</feed>`;
}

function buildCapVenXml(ven) {
  // Quirk #3 API MAGMA: format CAP <polygon> menggunakan urutan "lat,lon" (HARUS dibalik ke [lon,lat] oleh Role 1!)
  const poly =
    ven.code_ga === 'MER'
      ? '-7.542,110.442 -7.615,110.390 -7.645,110.420 -7.620,110.465 -7.542,110.442'
      : '-8.108,112.920 -8.175,112.965 -8.195,112.925 -8.165,112.885 -8.108,112.920';
  const ashHeight = ven.code_ga === 'MER' ? 5000 : 800;

  return `<?xml version="1.0" encoding="UTF-8"?>
<alert xmlns="urn:oasis:names:tc:emergency:cap:1.2">
  <identifier>magma-ven-${ven.id}</identifier>
  <sender>magma-mock@huwaiza.tech</sender>
  <sent>${ven.iso_datetime}</sent>
  <status>Actual</status>
  <msgType>Alert</msgType>
  <scope>Public</scope>
  <info>
    <language>id-ID</language>
    <category>Geo</category>
    <event>Volcanic Eruption</event>
    <urgency>Immediate</urgency>
    <severity>Severe</severity>
    <certainty>Observed</certainty>
    <headline>Erupsi G. ${ven.nama_gunung_api} - ${ven.tingkat_aktivitas}</headline>
    <description>${ven.deskripsi.visual}</description>
    <instruction>${ven.rekomendasi}</instruction>
    <parameter><valueName>alert_level</valueName><value>${ven.tingkat_aktivitas}</value></parameter>
    <parameter><valueName>ash_height_m</valueName><value>${ashHeight}</value></parameter>
    <parameter><valueName>amplitude_mm</valueName><value>${ven.code_ga === 'MER' ? '45.0' : '22.0'}</value></parameter>
    <parameter><valueName>duration_s</valueName><value>${ven.code_ga === 'MER' ? '180.0' : '114.0'}</value></parameter>
    <area>
      <areaDesc>Zona Bahaya Erupsi G. ${ven.nama_gunung_api}</areaDesc>
      <polygon>${poly}</polygon>
    </area>
  </info>
</alert>`;
}

module.exports = {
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
};
