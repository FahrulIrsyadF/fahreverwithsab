// Google Apps Script untuk RSVP (tempel ke Code.gs).
// Satu kiriman = satu baris di sheet RSVP, tidak ditimpa.
// Sheet Rekap menghitung kiriman TERAKHIR tiap undangan.
const SHEET_NAME = 'RSVP';
const REKAP_NAME = 'Rekap';
const HEADER = [
  'Waktu', 'Nama', 'Kehadiran', 'Jumlah', 'Pesan', 'Undangan'
];

function getSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) throw new Error('Sheet RSVP tidak ditemukan');
  return sheet;
}

function reply(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

// Tanda ' di depan: isian tidak dijalankan sebagai rumus
function asText(value, max) {
  const raw = String(value == null ? '' : value);
  const text = raw.trim().slice(0, max);
  return text ? "'" + text : '';
}

// Lengkapi header dan buat sheet Rekap bila belum ada
function siapkan(sheet) {
  if (sheet.getLastRow() === 0) sheet.appendRow(HEADER);
  const f1 = sheet.getRange(1, 6);
  if (!f1.getValue()) f1.setValue(HEADER[5]);

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (ss.getSheetByName(REKAP_NAME)) return;
  const rekap = ss.insertSheet(REKAP_NAME);
  rekap.getRange(1, 1)
    .setFormula("=REKAP('" + SHEET_NAME + "'!A:F)");
  hiasRsvp(sheet);
  hiasRekap(rekap);
}

// ---------- tampilan ----------
const WARNA = {
  tua: '#014224', emas: '#f3e4c0', biru: '#edf6f9', putih: '#ffffff',
  garis: '#c5a86c', tinta: '#012e19',
  hijau: '#d5eadc', hijauTua: '#0a5533',
  merah: '#f8dcdc', merahTua: '#8f1d2c',
  kuning: '#ffe9a8', kuningTua: '#6b4e00'
};

// Menu "Undangan" di atas spreadsheet
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Undangan')
    .addItem('Rapikan tampilan', 'rapikan')
    .addToUi();
}

// Jalankan sekali dari editor, atau dari menu Undangan.
// Hanya mengubah tampilan, isi data tidak disentuh.
function rapikan() {
  const sheet = getSheet();
  siapkan(sheet);
  hiasRsvp(sheet);
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  hiasRekap(ss.getSheetByName(REKAP_NAME));
}

function hiasHeader(range) {
  range.setBackground(WARNA.tua)
    .setFontColor(WARNA.emas)
    .setFontWeight('bold')
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle');
}

// Warna selang-seling, garis bantu bawaan disembunyikan
function hiasIsi(sheet, mulai, kolom) {
  sheet.getBandings().forEach((b) => b.remove());
  const n = Math.max(sheet.getMaxRows() - mulai + 1, 1);
  const isi = sheet.getRange(mulai, 1, n, kolom);
  isi.setFontColor(WARNA.tinta).setVerticalAlignment('middle');
  const tema = SpreadsheetApp.BandingTheme.LIGHT_GREY;
  isi.applyRowBanding(tema, false, false)
    .setFirstRowColor(WARNA.putih)
    .setSecondRowColor(WARNA.biru);
  sheet.setHiddenGridlines(true);
  return n;
}

function aturan(rule, latar, teks, range) {
  return rule.setBackground(latar).setFontColor(teks)
    .setBold(true).setRanges([range]).build();
}

function aturanHadir(range) {
  const baru = () => SpreadsheetApp.newConditionalFormatRule();
  return [
    aturan(baru().whenTextEqualTo('Hadir'),
      WARNA.hijau, WARNA.hijauTua, range),
    aturan(baru().whenTextEqualTo('Tidak Hadir'),
      WARNA.merah, WARNA.merahTua, range)
  ];
}

function lebarKolom(sheet, lebar) {
  lebar.forEach((w, i) => sheet.setColumnWidth(i + 1, w));
}

function hiasRsvp(sheet) {
  const n = hiasIsi(sheet, 2, 6);
  hiasHeader(sheet.getRange(1, 1, 1, 6));
  sheet.setRowHeight(1, 36);
  sheet.setFrozenRows(1);
  sheet.setTabColor(WARNA.garis);
  lebarKolom(sheet, [140, 190, 120, 80, 380, 200]);
  sheet.getRange(2, 1, n, 1)
    .setNumberFormat('dd/MM/yyyy HH:mm')
    .setHorizontalAlignment('center');
  sheet.getRange(2, 3, n, 2).setHorizontalAlignment('center');
  sheet.getRange(2, 5, n, 1).setWrap(true);
  sheet.setConditionalFormatRules(
    aturanHadir(sheet.getRange(2, 3, n, 1)));
}

function hiasRekap(sheet) {
  const n = hiasIsi(sheet, 7, 7);
  sheet.setTabColor(WARNA.tua);
  lebarKolom(sheet, [220, 120, 80, 200, 150, 130, 230]);

  // ringkasan: baris 1 = angka untuk katering
  sheet.getRange(1, 1, 4, 2)
    .setBackground(WARNA.biru).setFontColor(WARNA.tinta)
    .setFontWeight('bold').setVerticalAlignment('middle');
  sheet.getRange(1, 1, 1, 2)
    .setBackground(WARNA.tua).setFontColor(WARNA.emas)
    .setFontSize(14);
  sheet.getRange(1, 2, 4, 1).setHorizontalAlignment('center');
  sheet.setRowHeight(1, 40);

  hiasHeader(sheet.getRange(6, 1, 1, 7));
  sheet.setRowHeight(6, 36);
  sheet.setFrozenRows(6);
  sheet.getRange(7, 2, n, 2).setHorizontalAlignment('center');
  sheet.getRange(7, 5, n, 2).setHorizontalAlignment('center');

  const baru = () => SpreadsheetApp.newConditionalFormatRule();
  sheet.setConditionalFormatRules(
    aturanHadir(sheet.getRange(7, 2, n, 1)).concat([
      aturan(baru().whenTextContains('Perlu dicek'),
        WARNA.kuning, WARNA.kuningTua, sheet.getRange(7, 7, n, 1)),
      aturan(baru().whenNumberGreaterThan(0),
        WARNA.kuning, WARNA.kuningTua, sheet.getRange(4, 2))
    ]));
}

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents);
    const name = asText(data.name, 100);
    if (!name) throw new Error('Nama kosong');

    const hadir = data.attendance === 'Hadir';
    const minta = parseInt(data.guestCount, 10) || 1;
    const jumlah = hadir ? Math.min(Math.max(minta, 1), 2) : 0;

    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const sheet = getSheet();
      // Rekap gagal dibuat tidak boleh menggagalkan RSVP
      try { siapkan(sheet); } catch (err) { console.error(err); }
      sheet.appendRow([
        new Date(),
        name,
        hadir ? 'Hadir' : 'Tidak Hadir',
        jumlah,
        asText(data.message, 2000),
        asText(data.invite, 100)
      ]);
    } finally {
      lock.releaseLock();
    }
    return reply({ status: 'success' });
  } catch (err) {
    return reply({ status: 'error', message: String(err) });
  }
}

// Daftar ucapan untuk web (tanpa jumlah tamu & undangan)
function doGet() {
  const rows = getSheet().getDataRange().getValues();
  const wishes = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r[1]) continue;
    wishes.push({
      time: r[0] ? formatWaktu(r[0], ', ') + ' WIB' : '',
      name: String(r[1]),
      attendance: r[2],
      message: String(r[4])
    });
  }
  wishes.reverse();
  return reply(wishes);
}

function formatWaktu(value, sep) {
  const pola = 'dd/MM/yyyy' + sep + 'HH:mm';
  return Utilities.formatDate(new Date(value), 'GMT+7', pola);
}

/**
 * Rekap per undangan, dihitung dari kiriman terakhir.
 * Dipakai di sheet Rekap sebagai rumus =REKAP(...).
 * @customfunction
 */
function REKAP(rows) {
  const kunci = (v) => String(v).toLowerCase().replace(/\s+/g, ' ').trim();
  const grup = {};
  rows.slice(1).forEach((r) => {
    if (!r[1]) return;
    // baris lama tanpa undangan: pakai nama di formulir
    const undangan = String(r[5] || r[1]);
    const k = '_' + kunci(undangan);
    const g = grup[k] || (grup[k] = {
      undangan: undangan, kali: 0, nama: {}, waktu: -1, akhir: null
    });
    g.kali++;
    g.nama[kunci(r[1])] = true;
    const waktu = r[0] ? new Date(r[0]).getTime() : 0;
    if (waktu >= g.waktu) { g.waktu = waktu; g.akhir = r; }
  });

  let tamu = 0, hadir = 0, absen = 0, cek = 0;
  const daftar = Object.keys(grup).map((k) => {
    const g = grup[k];
    const ya = g.akhir[2] === 'Hadir';
    const jumlah = ya ? Number(g.akhir[3]) || 1 : 0;
    const beda = Object.keys(g.nama).length;
    tamu += jumlah;
    if (ya) hadir++; else absen++;
    if (beda > 1) cek++;
    return [
      g.undangan,
      ya ? 'Hadir' : 'Tidak Hadir',
      jumlah,
      String(g.akhir[1]),
      g.akhir[0] ? formatWaktu(g.akhir[0], ' ') : '',
      g.kali,
      beda > 1 ? 'Perlu dicek: ' + beda + ' nama berbeda' : ''
    ];
  });
  // yang perlu dicek di atas, lalu urut nama undangan
  daftar.sort((a, b) =>
    (b[6] ? 1 : 0) - (a[6] ? 1 : 0) || a[0].localeCompare(b[0]));

  const baris = (label, n) => [label, n, '', '', '', '', ''];
  return [
    baris('Total tamu hadir', tamu),
    baris('Undangan hadir', hadir),
    baris('Undangan berhalangan', absen),
    baris('Perlu dicek', cek),
    baris('', ''),
    ['Undangan', 'Kehadiran', 'Jumlah', 'Nama di formulir',
      'Kiriman terakhir', 'Berapa kali kirim', 'Catatan']
  ].concat(daftar);
}
