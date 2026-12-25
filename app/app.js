'use strict';
/* Satu tampilan untuk dua rumah: di Android datanya dari window.Native (SQLite di
   ponsel), di iPhone dari IndexedDB hasil impor berkas JSON. */
const $ = s => document.querySelector(s), N = window.Native, android = !!N;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const I = d => '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>';
const ICON = {
  back: I('<path d="M15 5l-7 7 7 7"/>'), go: I('<path d="m9 6 6 6-6 6"/>'),
  star: I('<path d="M7 4h10v16l-5-4-5 4z"/>'),
  surat: I('<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="m4 7.5 8 6 8-6"/>'),
  dispo: I('<path d="M5 4v7a3 3 0 0 0 3 3h11"/><path d="m15 10 4 4-4 4"/>'),
  menu: I('<path d="M4 7h16M4 12h16M4 17h16"/>'),
  sync: I('<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3L20 9.3"/><path d="M20 4.5v4.8h-4.8"/>'),
  share: I('<path d="M12 15V4m-4 4 4-4 4 4"/><path d="M6 12H5v8h14v-8h-1"/>'),
  save: I('<path d="M12 4v11m-4-4 4 4 4-4"/><path d="M5 19.5h14"/>'),
  site: I('<path d="M13 5h6v6m0-6-9 9"/><path d="M10 6H5v13h13v-5"/>'),
  bell: I('<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z"/><path d="M10.5 20.5h3"/>'),
  clock: I('<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>'),
  look: I('<circle cx="12" cy="12" r="8"/><path d="M12 4v16a8 8 0 0 0 0-16z" fill="currentColor"/>'),
  data: I('<ellipse cx="12" cy="6.5" rx="7" ry="2.5"/><path d="M5 6.5v11c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-11M5 12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5"/>'),
  log: I('<path d="M6 4h12v16H6zM9 9h6m-6 3.5h6M9 16h3"/>'),
  info: I('<circle cx="12" cy="12" r="8"/><path d="M12 11v5m0-8v.1"/>'),
  out: I('<path d="M10 5H5v14h5m4-10 3 3-3 3m3-3H9"/>')
};
let rows = [], info = {}, tab = 'surat', filter = 'all', shown = 80, open = null, page = '', pdfErr = {}, busyPdf = {};

/* ---------- tema: terang kecuali diminta lain ---------- */
const sysDark = matchMedia('(prefers-color-scheme: dark)');
const WARNA = [['brin', 'BRIN', 'Merah dan abu dari logo BRIN'], ['hutan', 'Hutan', 'Hijau tua dan kuning oker, Wada 278'], ['laut', 'Laut', 'Biru tua dan kuning keemasan, Wada 179'], ['kancil', 'Kancil', 'Cokelat kemerahan dan hijau muda, Wada 173']];
function theme(t, w) {
  const d = t === 'gelap' || (t === 'ikuti' && sysDark.matches), e = document.documentElement;
  e.dataset.theme = d ? 'dark' : 'light'; e.dataset.warna = WARNA.some(x => x[0] === w) ? w : 'hutan';
  bars();
}
/* Bilah sistem ponsel mengikuti palet, kecuali selama layar pembuka tampil. */
function bars() {
  const c = getComputedStyle(document.documentElement), v = n => c.getPropertyValue(n).trim(), sp = $('#splash');
  const up = sp && !sp.hidden && !sp.classList.contains('off');
  $('meta[name=theme-color]').content = up ? '#17402F' : v('--bg');
  if (android && !up) N.bars(v('--bg'), v('--card'), document.documentElement.dataset.theme === 'light');
}
{ const q = new URLSearchParams(location.search); if (q.get('splash')) $('#splash').hidden = false; theme(q.get('tema'), q.get('warna')); }
sysDark.addEventListener('change', () => theme(info.tema, info.warna));

/* ---------- sumber data ---------- */
const db = () => new Promise((ok, no) => { const r = indexedDB.open('surat-tnde', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const kv = async (mode, f) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction('kv', mode), q = f(t.objectStore('kv')); t.oncomplete = () => ok(q.result); t.onerror = () => no(t.error); }); };
const web = {
  async load() { rows = await kv('readonly', s => s.get('rows')) || []; info = await kv('readonly', s => s.get('info')) || {}; theme(info.tema, info.warna); },
  save() { return kv('readwrite', s => { s.put(info, 'info'); return s.put(rows, 'rows'); }); }
};
async function load() {
  if (android) { rows = JSON.parse(N.list()); info = JSON.parse(N.info()); theme(info.tema, info.warna); } else await web.load();
}
async function mark(s, field, v) {
  s[field] = v;
  if (android) N.mark(s.key, field, v); else await web.save();
}

/* ---------- tanggal ---------- */
const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const isoOf = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const ago = n => { const d = new Date(); d.setDate(d.getDate() - n); return isoOf(d); };
const tgl = s => { if (!s.iso) return s.tanggal; const [y, m, d] = s.iso.split('-'); return +d + ' ' + BLN[m - 1] + (+y === new Date().getFullYear() ? '' : ' ' + y); };
const tglPanjang = s => { if (!s.iso) return s.tanggal || '-'; const [y, m, d] = s.iso.split('-'); return +d + ' ' + BULAN[m - 1] + ' ' + y; };
function group(s) {
  if (!s.iso) return 'Tanpa tanggal';
  if (s.iso === ago(0)) return 'Hari ini';
  if (s.iso === ago(1)) return 'Kemarin';
  if (s.iso > ago(7) && s.iso < ago(0)) return '7 hari terakhir';
  const [y, m] = s.iso.split('-'); return BULAN[m - 1] + ' ' + y;
}
function when(ms) {
  if (!ms) return '';
  const d = new Date(ms), t = String(d.getHours()).padStart(2, '0') + '.' + String(d.getMinutes()).padStart(2, '0');
  return isoOf(d) === ago(0) ? 'pukul ' + t : d.getDate() + ' ' + BLN[d.getMonth()] + ' pukul ' + t;
}

/* ---------- kotak masuk ---------- */
const isNew = s => s.unread && !s.read;
/* Jenis dibaca dari perihal; hanya untuk menyaring, tidak mengubah data. */
const FILTERS = [['all', 'Semua', () => true], ['unread', 'Belum dibaca', isNew], ['undangan', 'Undangan', s => /undangan/i.test(s.perihal)],
  ['tugas', 'Surat tugas', s => /surat (perintah )?tugas|penugasan/i.test(s.perihal)], ['cc', 'Tembusan', s => s.tembusan]];
const inTab = s => tab === 'star' ? s.star : s.kind === (tab === 'dispo' ? 1 : 0);
function match() {
  const w = $('#q').value.toLowerCase().split(/\s+/).filter(Boolean), f = FILTERS.find(x => x[0] === filter)[2];
  return rows.filter(s => inTab(s) && f(s) && w.every(x => (s.pengirim + ' ' + s.perihal + ' ' + s.nomor).toLowerCase().includes(x)));
}
/* Lambang pengirim: singkatan unit kerja, seperti PRZT atau ORHL. */
function mono(n) {
  n = String(n || ''); const m = n.match(/\(([A-Z]{2,5})/); let t = m && m[1];
  if (!t) { const w = n.split(/[,(\/]/)[0].split(/\s+/).filter(x => /^[a-z]/i.test(x) && !/^(dan|untuk|di|ke|dari|atas|serta|the|of)$/i.test(x)); t = w.length > 1 ? w.slice(0, 4).map(x => x[0]).join('') : (w[0] || '?').slice(0, 2); }
  t = t.toUpperCase();
  return '<span class="mono' + (t.length > 3 ? ' s' : '') + '" aria-hidden="true">' + esc(t) + '</span>';
}
function drawStatus() {
  const b = $('#sync'); $('#refresh').classList.toggle('run', !!info.running); $('#refresh').hidden = !android;
  b.textContent = info.running ? (info.text || 'Menyegarkan…')
    : android ? (info.lastOk ? 'Diperbarui ' + when(info.lastOk) : 'Belum pernah diambil')
    : (info.lastOk ? 'Data diambil ' + when(info.lastOk) : 'Belum ada data');
  let h = '';
  if (info.demo) h = '<div class="banner"><span>Ini data contoh, bukan surat Anda.</span><button data-a="import">Impor data</button></div>';
  else if (!info.running && info.needLogin && rows.length) h = '<div class="banner"><span>Sesi BRIN berakhir. Surat yang tersimpan tetap bisa dibaca.</span><button data-a="login">Masuk</button></div>';
  else if (!info.running && info.error && rows.length) h = '<div class="banner"><span>' + esc(info.error) + '</span><button data-a="sync">Coba lagi</button></div>';
  $('#banner').innerHTML = h;
}
function rowHtml(s) {
  return '<button class="row' + (isNew(s) ? ' new' : '') + '" data-key="' + esc(s.key) + '">' + mono(s.pengirim) + '<span class="tx"><span class="l1"><span class="from">' + esc(s.pengirim || 'Pengirim tidak tercantum') + '</span><time>' + esc(tgl(s)) + '</time></span><span class="hal">'
    + esc(s.perihal || '(tanpa perihal)') + '</span><span class="l3"><span class="no">' + esc(s.nomor) + '</span>' + (s.tembusan ? '<span class="tag">Tembusan</span>' : '') + (tab === 'star' && s.kind ? '<span class="tag">Disposisi</span>' : '') + (s.star ? ICON.star : '') + '</span></span></button>';
}
const TABS = [['surat', 'Surat', 'Surat TNDE'], ['dispo', 'Disposisi', 'Disposisi TNDE'], ['star', 'Ditandai', 'Surat ditandai'], ['menu', 'Menu', 'Menu']];
function drawTabs() {
  $('#tabs').innerHTML = TABS.map(t => {
    const n = t[0] === 'surat' || t[0] === 'dispo' ? rows.filter(s => s.kind === (t[0] === 'dispo' ? 1 : 0) && isNew(s)).length : 0;
    return '<button data-tab="' + t[0] + '"' + (tab === t[0] ? ' aria-current="page"' : '') + '><i>' + ICON[t[0]] + (n ? '<b>' + (n > 99 ? '99+' : n) + '</b>' : '') + '</i>' + t[1] + '</button>';
  }).join('');
}
function draw() {
  drawStatus(); drawTabs();
  $('#title').textContent = TABS.find(t => t[0] === tab)[2];
  const base = rows.filter(inTab), chips = $('#chips');
  chips.hidden = tab === 'star' || !base.length;
  chips.innerHTML = FILTERS.filter(f => f[0] === 'all' || f[0] === filter || base.some(f[2])).map(f => '<button data-f="' + f[0] + '" aria-pressed="' + (f[0] === filter) + '">' + f[1] + '</button>').join('');
  const m = match(), box = $('#list');
  if (!rows.length) { box.innerHTML = first(); return; }
  if (!m.length) {
    const cari = $('#q').value.trim();
    box.innerHTML = '<div class="empty"><h2>' + (cari ? 'Tidak ada yang cocok' : tab === 'star' ? 'Belum ada yang ditandai' : 'Tidak ada surat di sini') + '</h2><p>' + (cari ? 'Pencarian hanya mencakup surat yang sudah tersimpan di ponsel ini.' : tab === 'star' ? 'Buka surat lalu ketuk Tandai supaya mudah ditemukan lagi.' : filter === 'all' ? 'Belum ada ' + (tab === 'dispo' ? 'disposisi' : 'surat dinas') + ' yang terambil.' : 'Coba pilih Semua.') + '</p></div>';
    return;
  }
  let h = '', g = null;
  m.slice(0, shown).forEach(s => { const x = group(s); if (x !== g) { h += (g === null ? '' : '</div>') + '<h2 class="day">' + x + '</h2><div class="group">'; g = x; } h += rowHtml(s); });
  box.innerHTML = h + '</div>' + (m.length > shown ? '<div id="more" style="height:60px"></div>' : '');
  const more = $('#more');
  if (more) new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { o.disconnect(); shown += 120; draw(); } }, { rootMargin: '900px' }).observe(more);
}
function first() {
  /* Di iPhone, aplikasi di Layar Utama punya penyimpanan sendiri, terpisah dari Safari: pasang dulu, baru impor. */
  if (!android && /iPhone|iPad|iPod/.test(navigator.userAgent) && !navigator.standalone) return '<div class="empty"><h2>Pasang dulu di Layar Utama</h2><p>Di Safari, ketuk Bagikan, lalu Tambah ke Layar Utama. Setelah itu buka Surat TNDE dari ikonnya dan impor surat di sana. Surat yang diimpor di Safari tidak ikut pindah.</p><button class="btn" data-a="demo">Lihat data contoh</button><p style="margin-top:14px"><button class="btn sec" data-a="import">Tetap impor di sini</button></p></div>';
  if (!android) return '<div class="empty"><h2>Belum ada surat</h2><p>Di aplikasi Android buka Menu, Data dan ekspor, lalu kirim berkasnya ke iPhone ini dan impor di sini.</p><button class="btn" data-a="import">Impor data</button><p style="margin-top:14px"><button class="btn sec" data-a="demo">Lihat data contoh</button></p></div>';
  if (info.running) return '<div class="empty"><h2>Mengambil surat</h2><p>' + esc(info.text || 'Tunggu sebentar.') + '</p></div>';
  return '<div class="empty"><h2>' + (info.error && !info.needLogin ? 'Surat belum terambil' : 'Masuk untuk mengambil surat') + '</h2><p>' + (info.error && !info.needLogin ? esc(info.error) + '.' : 'Anda masuk di halaman resmi BRIN. Setelah itu surat diambil otomatis dan disimpan di ponsel ini saja.') + '</p><button class="btn" data-a="login">Masuk ke TNDE</button>' + (info.error ? '<p style="margin-top:14px"><button class="btn sec" data-a="log">Lihat log</button></p>' : '') + '</div>';
}

/* ---------- isi surat ---------- */
function drawDetail() {
  const s = open; if (!s) return;
  zoom = 1;
  const pdf = android && s.pdf > 0, b = (a, ic, t, off, x) => '<button data-a="' + a + '"' + (off ? ' disabled' : '') + (x || '') + '>' + ICON[ic] + '<span>' + t + '</span></button>';
  $('#detail').innerHTML = '<div class="nav"><button class="icon" data-a="back" aria-label="Kembali">' + ICON.back + '</button><h2>' + (s.kind ? 'Disposisi' : 'Surat dinas') + '</h2></div>'
    + '<div class="letter"><div class="who">' + mono(s.pengirim) + '<div><strong>' + esc(s.pengirim || 'Pengirim tidak tercantum') + '</strong><span>' + esc(tglPanjang(s)) + (s.tembusan ? ', tembusan' : '') + '</span></div></div><h2>' + esc(s.perihal || '(tanpa perihal)') + '</h2><p class="num">' + esc(s.nomor || 'Tanpa nomor') + '</p></div><div id="pdf"></div>'
    + '<div class="acts">' + (android ? b('share', 'share', 'Bagikan', !pdf) + b('save', 'save', 'Simpan', !pdf) : '') + b('star', 'star', s.star ? 'Ditandai' : 'Tandai', false, ' aria-pressed="' + !!s.star + '"') + b('site', 'site', 'Buka di TNDE') + '</div>';
  drawPdf();
}
function drawPdf() {
  const s = open, box = $('#pdf'); if (!s || !box) return;
  if (!android) { box.innerHTML = '<div class="wait">PDF tidak ikut dalam berkas impor. Buka di TNDE untuk melihatnya.</div>'; return; }
  if (s.pdf > 0) {
    const w = Math.min(1600, Math.round(innerWidth * devicePixelRatio * 1.3)); let h = '';
    for (let n = 0; n < s.pdf; n++) {
      const p = JSON.parse(N.pdfPages(s.key, n));
      if (s.pdf > 1) h += '<h3>Berkas ' + (n + 1) + ' dari ' + s.pdf + '</h3>';
      if (!p.length) h += '<div class="wait"><p>Berkas ini tidak bisa ditampilkan di sini.</p><button class="btn sec" data-a="ext" data-n="' + n + '">Buka dengan aplikasi lain</button></div>';
      p.forEach((z, i) => { h += '<img loading="lazy" alt="Halaman ' + (i + 1) + '" width="' + z[0] + '" height="' + z[1] + '" src="/pdf/' + encodeURIComponent(s.key) + '/' + n + '/' + i + '.jpg?w=' + w + '">'; });
    }
    box.className = 'pdf'; box.innerHTML = h; return;
  }
  box.className = '';
  box.innerHTML = pdfErr[s.key] ? '<div class="wait"><p>' + esc(pdfErr[s.key]) + '.</p><button class="btn" data-a="' + (info.needLogin ? 'login' : 'pdf') + '">' + (info.needLogin ? 'Masuk ke TNDE' : 'Coba lagi') + '</button></div>'
    : '<div class="wait">Mengambil PDF dari TNDE…</div>';
}
function getPdf() { const s = open; if (!android || !s || s.pdf > 0) return; delete pdfErr[s.key]; busyPdf[s.key] = 1; drawPdf(); N.pdf(s.key); }

/* ---------- menu ---------- */
const sel = (k, opts) => '<select data-s="' + k + '">' + opts.map(o => '<option value="' + o[0] + '"' + (String(info[k]) === String(o[0]) ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select>';
const tog = (k, t, d) => '<label class="item"><span>' + t + (d ? '<small>' + d + '</small>' : '') + '</span><input type="checkbox" data-s="' + k + '"' + (info[k] ? ' checked' : '') + '></label>';
const it = (a, t, d, c, ic) => '<button class="item ' + (c || '') + '" data-a="' + a + '">' + (ic ? ICON[ic] : '') + '<span>' + t + (d ? '<small>' + d + '</small>' : '') + '</span></button>';
const to = (p, ic, t, d) => '<button class="item" data-p="' + p + '">' + ICON[ic] + '<span>' + t + (d ? '<small>' + d + '</small>' : '') + '</span>' + ICON.go + '</button>';
const SELANG = [[15, '15 menit'], [20, '20 menit'], [30, '30 menit'], [60, '1 jam'], [0, 'Mati']], TEMA = [['terang', 'Terang'], ['gelap', 'Gelap'], ['ikuti', 'Ikuti ponsel']];
const nameOf = (l, v) => (l.find(x => String(x[0]) === String(v)) || l[0])[1];
function drawMenu() {
  drawTabs();
  let card = '';
  if (android) {
    const s = JSON.parse(N.sessions())[0], on = info.lastOk && !info.needLogin;
    card = '<div class="card"><div><strong>' + (on ? 'Anda masuk ke TNDE' : info.lastOk ? 'Sesi BRIN berakhir' : 'Belum masuk') + '</strong><span>' + (on ? (s && !s.akhir ? 'Login bertahan ' + span(s.hidup - s.mulai) : 'Diperbarui ' + when(info.lastOk)) : info.lastOk ? 'Masuk lagi untuk mengambil surat baru.' : 'Masuk lewat halaman resmi BRIN.') + '</span></div><button class="btn' + (on ? ' sec' : '') + '" data-a="login">' + (on ? 'Masuk ulang' : 'Masuk') + '</button></div>';
  }
  $('#menu').innerHTML = '<header class="top"><div class="titles"><h1>Menu</h1></div></header>' + card + '<div class="set"><div class="group">'
    + (android ? to('cek', 'bell', 'Pemeriksaan dan notifikasi', info.interval ? 'Cek surat baru tiap ' + nameOf(SELANG, info.interval) : 'Pemeriksaan berkala mati') + to('life', 'clock', 'Lama login', 'Berapa lama bertahan, dan perlukah ping') : '')
    + to('tampilan', 'look', 'Tema', nameOf(WARNA, info.warna) + ', ' + nameOf(TEMA, info.tema).toLowerCase()) + to('data', 'data', android ? 'Data dan ekspor' : 'Data', rows.length + ' surat tersimpan') + '</div><div class="group">'
    + (android ? to('log', 'log', 'Log', 'Riwayat masuk, pengambilan, dan kesalahan') : '') + to('tentang', 'info', 'Tentang TNDE', 'Versi ' + esc(info.version || '2.2.0')) + (android && info.lastOk && !info.needLogin ? it('logout', 'Keluar', '', 'danger', 'out') : '') + '</div></div>';
}
const head = t => '<div class="nav"><button class="icon" data-a="back" aria-label="Kembali">' + ICON.back + '</button><h2>' + t + '</h2></div>';
const PAGES = {
  cek: () => head('Pemeriksaan dan notifikasi') + '<div class="set"><h3>Pemeriksaan berkala</h3><div class="group"><label class="item"><span>Cek surat baru<small>Android bisa menundanya saat ponsel lama diam.</small></span>' + sel('interval', SELANG) + '</label></div>'
    + '<h3>Beri tahu saya tentang</h3><div class="group">' + tog('notifDinas', 'Surat dinas untuk saya') + tog('notifDispo', 'Disposisi') + tog('notifCc', 'Tembusan') + tog('notifLogin', 'Sesi berakhir', 'Satu kali setiap sesi berakhir.') + '</div></div>',
  tampilan: () => head('Tema') + '<div class="set"><h3>Warna</h3><div class="group">' + WARNA.map(w => '<label class="item"><span class="sw w-' + w[0] + '"></span><span>' + w[1] + '<small>' + w[2] + '</small></span><input type="radio" name="warna" data-s="warna" value="' + w[0] + '"' + ((info.warna || 'hutan') === w[0] ? ' checked' : '') + '></label>').join('') + '</div><h3>Terang atau gelap</h3><div class="group">' + TEMA.map(t => '<label class="item"><span>' + t[1] + '</span><input type="radio" name="tema" data-s="tema" value="' + t[0] + '"' + ((info.tema || 'terang') === t[0] ? ' checked' : '') + '></label>').join('') + '</div></div>',
  data: () => {
    const y = new Date().getFullYear();
    return head(android ? 'Data dan ekspor' : 'Data') + '<div class="set"><h3>Tersimpan di perangkat ini</h3><p class="say">' + rows.length + ' surat' + (android ? ', ' + rows.filter(s => s.pdf > 0).length + ' di antaranya dengan PDF' : '') + '.</p><div class="group">'
      + (android ? '<label class="item"><span>Ambil surat tahun lain</span><select data-s="year"><option value="">Pilih</option>' + [1, 2, 3, 4, 5].map(i => '<option>' + (y - i) + '</option>').join('') + '</select></label>' + it('export', 'Ekspor untuk iPhone', 'Daftar surat tanpa PDF, berupa berkas JSON.') : it('import', 'Impor data', 'Berkas JSON dari aplikasi Android.'))
      + '</div><div class="group">' + it('wipe', 'Hapus semua surat', 'Surat di TNDE tidak ikut terhapus.', 'danger') + '</div></div>';
  },
  life: () => drawLife(), log: () => drawLog(),
  tentang: () => head('Tentang TNDE') + '<div class="about"><p class="big">TNDE adalah singkatan dari <strong>Tata Naskah Dinas Elektronik</strong>, sistem surat-menyurat dinas BRIN.</p>'
    + '<h3>Aplikasi ini</h3><p>Surat TNDE hanya membaca surat Anda. Aplikasi ini buatan pribadi, bukan aplikasi resmi BRIN, dan tidak bisa membuat atau mengirim surat.</p>'
    + '<h3>Data Anda</h3><p>' + (android ? 'Anda masuk di halaman resmi BRIN, dan aplikasi tidak menyimpan kata sandinya. Surat dan PDF disimpan di ponsel ini saja.' : 'Surat yang diimpor disimpan di perangkat ini saja.') + '</p><p class="ver">Versi ' + esc(info.version || '2.2.0') + '</p></div>'
};
function drawPage() { $('#page').innerHTML = PAGES[page](); }
function drawLog() {
  const l = JSON.parse(N.logs());
  return head('Log') + '<div class="pair"><button class="btn" data-a="shareLog">Bagikan log</button><button class="btn sec" data-a="clearLog">Bersihkan</button></div><div class="logs">'
    + (l.length ? l.map(x => '<div><time>' + new Date(x.t).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' }) + '</time>' + esc(x.m) + '</div>').join('') : '<p>Log kosong.</p>') + '</div>';
}

/* ---------- lama login ---------- */
function span(ms) {
  const m = Math.round(ms / 6e4);
  if (m < 60) return m + ' menit';
  if (m < 2880) return Math.floor(m / 60) + ' jam' + (m % 60 ? ' ' + m % 60 + ' menit' : '');
  const h = Math.floor(m % 1440 / 60); return Math.floor(m / 1440) + ' hari' + (h ? ' ' + h + ' jam' : '');
}
/* Kesimpulan hanya dari yang benar-benar teramati. Login yang habis padahal baru saja
   dicek berarti ada batas umur; yang habis sesudah jeda panjang berarti batas diam. */
function conclude(all) {
  const PING = 90 * 6e4, dead = all.filter(s => s.sebab === 'habis');
  const hard = dead.filter(s => s.jedaAkhir <= PING), idle = dead.filter(s => s.jedaAkhir > PING);
  const gap = Math.max(0, ...all.map(s => s.jeda)), age = s => s.hidup - s.mulai;
  const safe = gap > 25 * 6e4 ? ' Tanpa ping, login terbukti masih berlaku setelah jeda ' + span(gap) + '.' : '';
  if (hard.length) {
    const a = Math.min(...hard.map(age)), b = Math.max(...hard.map(s => s.akhir - s.mulai));
    return { t: 'Ping tidak mencegah logout', d: 'Login habis pada umur ' + span(a) + ' sampai ' + span(b) + ' padahal terus dicek.' + safe + (hard.length === 1 ? ' Ini baru satu kejadian, jadi belum pasti.' : '') };
  }
  if (idle.length) {
    const e = Math.min(...idle.map(s => s.jedaAkhir)), ok = Math.max(0, ...all.map(s => s.jeda).filter(j => j < e)), best = Math.max(...all.filter(s => s.jeda < e).map(age), 0);
    const mid = 'Login habis saat tidak dicek selama ' + span(e) + (ok ? ', tetapi selamat setelah jeda ' + span(ok) : '') + '.';
    return best > e * 1.5 ? { t: 'Ping perlu', d: mid + ' Dengan pemeriksaan yang lebih rapat, login bertahan sampai ' + span(best) + '.' }
      : { t: 'Belum pasti', d: mid + ' Belum ada login dengan ping yang bertahan jauh lebih lama sebagai pembanding.' };
  }
  return { t: 'Belum ada kesimpulan', d: 'Belum ada login yang habis sejak pencatatan dimulai.' + safe };
}
function drawLife() {
  const l = JSON.parse(N.sessions()), s = l[0], c = conclude(l), on = s && !s.akhir;
  return head('Lama login') + '<div class="set">'
    + '<div class="now">' + (s ? '<b>' + (on ? 'Bertahan ' : 'Habis setelah ') + span((on ? s.hidup : s.akhir) - s.mulai) + '</b><p>Login ' + when(s.mulai) + (s.kira ? ' (perkiraan)' : '') + '. ' + (on ? 'Terakhir terbukti berlaku ' + when(s.hidup) + '.' : 'Terakhir terbukti berlaku pada umur ' + span(s.hidup - s.mulai) + '.') + '</p>' : '<b>Belum ada catatan</b><p>Dimulai saat surat berikutnya berhasil diambil.</p>') + '</div>'
    + '<h3>Apakah perlu ping?</h3><p class="say"><strong>' + c.t + '.</strong> ' + c.d + '</p>'
    + '<div class="group">' + tog('uji', 'Uji tanpa ping', info.uji ? 'Berjalan. Pengecekan berikutnya setelah jeda ' + span(info.ujiJeda) + '.' : 'Jeda pengecekan dipanjangkan bertahap: 30 menit, 1 jam, 2 jam, dan seterusnya sampai login habis.') + '</div>'
    + '<p class="say dim">Selama uji, surat baru dan notifikasinya datang terlambat. Menyegarkan sendiri memulai hitungan jeda dari awal.</p>'
    + (l.length ? '<h3>Riwayat login</h3><div class="group">' + l.map(x => '<div class="item"><span>' + when(x.mulai).replace(/^p/, 'P') + (x.kira ? ' (perkiraan)' : '') + '<small>' + (x.akhir ? { habis: 'Habis pada umur ' + span(x.hidup - x.mulai) + ' sampai ' + span(x.akhir - x.mulai) + ', setelah jeda ' + span(x.jedaAkhir), keluar: 'Anda keluar pada umur ' + span(x.akhir - x.mulai), 'masuk ulang': 'Diganti login baru pada umur ' + span(x.akhir - x.mulai) }[x.sebab] : 'Masih berlaku pada umur ' + span(x.hidup - x.mulai)) + '. ' + x.cek + ' pengecekan, jeda terpanjang ' + span(x.jeda) + (x.intra ? ', sesi TNDE diperbarui ' + x.intra + ' kali' : '') + '.</small></span></div>').join('') + '</div>' : '') + '</div>';
}

/* ---------- navigasi ---------- */
let depth = 0; const pos = {};
const viewNow = () => ['inbox', 'menu', 'detail', 'page'].find(v => !$('#' + v).hidden);
function show(st) {
  const now = viewNow(); if (now === 'inbox') pos[tab] = scrollY;
  depth = st.n || 0;
  if (st.v === 'tab') { if (tab !== st.t) { filter = 'all'; $('#q').value = ''; shown = 80; } tab = st.t; }
  if (st.v === 'page') page = st.p;
  const v = st.v === 'tab' ? (st.t === 'menu' ? 'menu' : 'inbox') : st.v;
  ['inbox', 'menu', 'detail', 'page'].forEach(x => { $('#' + x).hidden = x !== v; });
  $('#tabs').hidden = st.v !== 'tab';
  if (v === 'inbox') { draw(); scrollTo(0, now === 'inbox' ? 0 : pos[tab] || 0); return; }
  scrollTo(0, 0); ({ menu: drawMenu, detail: drawDetail, page: drawPage })[v]();
}
function go(v, p) { const st = { v: v, p: p, key: open && open.key, n: depth + 1 }; history.pushState(st, ''); show(st); }
/* Tab Surat adalah dasar; tombol kembali dari tab lain selalu pulang ke sana. */
function goTab(t) {
  if (depth && t === 'surat') { history.go(-depth); return; }
  if (t === tab && viewNow() !== 'page') { scrollTo({ top: 0, behavior: 'smooth' }); return; }
  const st = { v: 'tab', t: t, n: 1 }; if (depth) history.replaceState(st, ''); else history.pushState(st, ''); show(st);
}
addEventListener('popstate', e => {
  let st = e.state || { v: 'tab', t: 'surat', n: 0 };
  if (st.v === 'detail') { open = rows.find(s => s.key === st.key); if (!open) st = { v: 'tab', t: tab, n: st.n }; }
  show(st);
});
function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2600); }

const act = {
  back: () => history.back(), login: () => N.login(), sync: () => { if (android) N.sync(); }, log: () => go('page', 'log'),
  star: async () => { await mark(open, 'star', !open.star); const b = $('#detail [data-a=star]'); b.setAttribute('aria-pressed', open.star); b.querySelector('span').textContent = open.star ? 'Ditandai' : 'Tandai'; },
  pdf: getPdf, share: () => N.sharePdf(open.key), save: () => N.savePdf(open.key), ext: b => N.openPdf(open.key, +b.dataset.n),
  site: () => { if (android) N.site(open.key); else window.open(open.url || 'https://tnde.brin.go.id/', '_blank', 'noopener'); },
  logout: () => { if (confirm('Keluar dari BRIN di aplikasi ini?')) N.logout(); },
  export: () => N.exportJson(), shareLog: () => N.shareLogs(), clearLog: () => { N.clearLogs(); drawPage(); },
  wipe: async () => { if (!confirm('Hapus semua surat dan PDF yang tersimpan di perangkat ini?')) return; if (android) N.wipe(); else { rows = []; info = { tema: info.tema, warna: info.warna }; await web.save(); } await load(); goTab('surat'); toast('Data dihapus'); },
  import: () => $('#file').click(),
  demo: async () => { rows = demo(); info = { demo: true, tema: info.tema, warna: info.warna }; await web.save(); draw(); }
};
document.addEventListener('click', async e => {
  const a = e.target.closest('[data-a]'); if (a) { act[a.dataset.a](a); return; }
  const pg = e.target.closest('[data-p]'); if (pg) { go('page', pg.dataset.p); return; }
  const tb = e.target.closest('[data-tab]'); if (tb) { goTab(tb.dataset.tab); return; }
  const r = e.target.closest('.row'); if (r) { open = rows.find(s => s.key === r.dataset.key); if (isNew(open)) await mark(open, 'read', true); go('detail'); if (android && !open.pdf) getPdf(); return; }
  if (e.target.closest('.pdf img')) {
    if (e.timeStamp - tapAt < 320) { tapAt = 0; zoomTo(zoom > 1.05 ? 1 : 2.2, e.clientX, e.clientY, grip(e.clientX, e.clientY)); sharpen(); } else tapAt = e.timeStamp;
  }
});

/* ---------- memperbesar PDF: cubit atau ketuk dua kali; layar lain tetap ---------- */
let zoom = 1, tapAt = 0, pinch = null;
/* Titik kertas yang sedang dipegang: halaman mana, dan di bagian mananya. */
function grip(x, y) {
  let img = null;
  document.querySelectorAll('#pdf img').forEach(i => { const b = i.getBoundingClientRect(); if (!img || (y >= b.top)) img = i; });
  if (!img) return null;
  const b = img.getBoundingClientRect(); return { img: img, fx: (x - b.left) / b.width, fy: (y - b.top) / b.height };
}
function zoomTo(z, x, y, g) {
  if (!g) return;
  zoom = Math.max(1, Math.min(5, z)); const p = $('#pdf'); p.style.setProperty('--z', zoom);
  const b = g.img.getBoundingClientRect();
  p.scrollLeft += b.left + g.fx * b.width - x; scrollBy(0, b.top + g.fy * b.height - y);
}
/* Setelah diperbesar, halaman yang terlihat digambar ulang lebih tajam. */
function sharpen() {
  if (zoom < 1.5) return;
  document.querySelectorAll('#pdf img').forEach(i => {
    const b = i.getBoundingClientRect(); if (i.dataset.hi || b.bottom < 0 || b.top > innerHeight) return;
    i.dataset.hi = 1; const n = new Image(); n.onload = () => { i.src = n.src; }; n.src = i.src.replace(/w=\d+/, 'w=2600');
  });
}
const two = t => ({ d: Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY), x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 });
document.addEventListener('touchstart', e => {
  if (e.touches.length !== 2 || !e.target.closest('.pdf')) return;
  e.preventDefault(); const t = two(e.touches); pinch = { d: t.d, z: zoom, g: grip(t.x, t.y) };
}, { passive: false });
document.addEventListener('touchmove', e => {
  if (e.touches.length < 2) return;
  if (e.cancelable) e.preventDefault();
  if (pinch) { const t = two(e.touches); zoomTo(pinch.z * t.d / pinch.d, t.x, t.y, pinch.g); }
}, { passive: false });
document.addEventListener('touchend', () => { if (pinch) { pinch = null; sharpen(); } });
document.addEventListener('gesturestart', e => e.preventDefault());   // Safari
let still = 0; addEventListener('scroll', () => { clearTimeout(still); if (zoom >= 1.5) still = setTimeout(sharpen, 250); }, { passive: true });
document.addEventListener('change', async e => {
  const k = e.target.dataset && e.target.dataset.s; if (!k) return;
  if (k === 'year') { if (e.target.value) { N.year(+e.target.value); toast('Mengambil surat ' + e.target.value); goTab('surat'); } return; }
  const v = e.target.type === 'checkbox' ? e.target.checked : k === 'tema' || k === 'warna' ? e.target.value : +e.target.value; info[k] = v;
  if (k === 'tema' || k === 'warna') theme(info.tema, info.warna);
  if (android) N.set(k, String(v)); else await web.save();
  if (k === 'uji') { info = JSON.parse(N.info()); info.uji = v; drawPage(); }
});
$('#file').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (d.app !== 'surat-tnde' || !Array.isArray(d.surat)) throw 0;
    const old = new Map(info.demo ? [] : rows.map(s => [s.key, s]));
    d.surat.forEach(s => { const o = old.get(s.key); if (o) { s.read = s.read || o.read; s.star = s.star || o.star; } old.set(s.key, s); });
    rows = [...old.values()].sort((a, b) => (b.iso || '').localeCompare(a.iso || '')); info = { lastOk: d.diambil, tema: info.tema, warna: info.warna };
    await web.save(); if (depth) goTab('surat'); else draw(); toast(d.surat.length + ' surat diimpor');
  } catch (x) { toast('Berkas ini bukan ekspor Surat TNDE'); }
});
$('#chips').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { filter = b.dataset.f; shown = 80; draw(); scrollTo(0, 0); } });
$('#q').addEventListener('input', () => { shown = 80; draw(); });
$('#q').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });
$('#refresh').innerHTML = ICON.sync;

/* tarik ke bawah untuk menyegarkan */
let y0 = null;
$('#inbox').addEventListener('touchstart', e => { y0 = scrollY <= 0 ? e.touches[0].clientY : null; }, { passive: true });
$('#inbox').addEventListener('touchend', e => { if (y0 !== null && scrollY <= 0 && e.changedTouches[0].clientY - y0 > 90) act.sync(); y0 = null; }, { passive: true });

/* kabar dari Android */
window.App = {
  async on(type, d) {
    if (type === 'state') {
      const was = info.running, v = viewNow(); await load();
      if (v === 'inbox') { if ((was && !info.running) || !rows.length || d.rows) draw(); else drawStatus(); }
      if (v === 'menu') drawMenu();
      if (v === 'page' && page === 'life') drawPage();
    }
    if (type === 'pdf') { delete busyPdf[d.key]; await load(); if (d.error) pdfErr[d.key] = d.error; if (open && open.key === d.key) { open = rows.find(s => s.key === d.key) || open; if (!$('#detail').hidden) drawDetail(); } }
    if (type === 'toast') toast(d.text);
    if (type === 'open') { await load(); open = rows.find(s => s.key === d.key); if (open) { if (isNew(open)) await mark(open, 'read', true); go('detail'); if (!open.pdf) getPdf(); } }
  }
};
function demo() {
  const P = [['Sekretariat Utama', 'Undangan rapat koordinasi evaluasi kinerja triwulan IV'], ['Pusat Riset Contoh', 'Penyampaian jadwal pemeliharaan fasilitas laboratorium'], ['Biro Perencanaan dan Keuangan', 'Permintaan data dukung laporan akhir tahun'], ['Direktorat Contoh', 'Pemberitahuan penyesuaian prosedur pengajuan perjalanan dinas dalam negeri']];
  return Array.from({ length: 14 }, (_, i) => ({ key: (i % 4 === 3 ? 1 : 0) + '-c' + i, kind: i % 4 === 3 ? 1 : 0, nomor: 'B-' + (120 - i) + '/CONTOH/' + (1 + i % 9) + '/2026', iso: ago(i * 2), pengirim: P[i % 4][0], perihal: P[(i + (i >> 2)) % 4][1], unread: i < 4, tembusan: i % 5 === 2, star: i === 5 }));
}
/* Layar pembuka menutup begitu daftar surat siap, paling cepat 450 ms supaya tidak berkedip. */
const splash = $('#splash');
function splashOff() { if (splash.hidden || splash.classList.contains('off')) return; splash.classList.add('off'); bars(); setTimeout(() => { splash.hidden = true; }, 180); }
if (!android || new URLSearchParams(location.search).get('splash')) { splash.hidden = false; splash.addEventListener('click', splashOff); }
history.replaceState({ v: 'tab', t: 'surat', n: 0 }, '');
load().then(() => { draw(); if (android) N.ready(); }).finally(() => setTimeout(splashOff, Math.max(0, 450 - performance.now())));
if (!android && 'serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js');
