/**
 * Kirim & baca data RSVP (Google Apps Script → Google Sheets).
 *
 * `sendWish` hanya mengembalikan true bila data benar-benar tersimpan. Apps Script tidak bisa dipercaya
 * dari status HTTP saja: script yang error tetap membalas 200 (halaman HTML), dan balasan bisa gagal
 * dibaca browser walau datanya sudah masuk. Jadi:
 *  - balasan JSON/teks yang jelas → dipakai langsung;
 *  - selain itu (HTML, status error, jaringan putus, terlalu lama) → daftar dibaca ulang dan dicari datanya.
 */
const SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbyn4MeYgGU1Z4cYzOnsVJKcvHX_HSLzjLiZvow12paTs0ebaPTlR_GFhWqVECn0pa6n/exec';
const SEND_TIMEOUT = 20000;
const READ_TIMEOUT = 12000;

async function request(options, timeout) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(SCRIPT_URL, { ...options, signal: ctrl.signal });
    return { ok: res.ok, text: await res.text() };
  } finally {
    clearTimeout(t);
  }
}

/** Daftar ucapan dari Google Sheets; melempar error bila gagal dimuat. */
export async function loadWishes() {
  const { ok, text } = await request({}, READ_TIMEOUT);
  const data = ok ? JSON.parse(text) : null;
  if (!Array.isArray(data)) throw new Error('Balasan daftar ucapan tidak dikenali');
  return data;
}

/** true = tersimpan, false = ditolak, null = tidak jelas (perlu dicek ke daftar) */
function readReply({ ok, text }) {
  if (!ok) return null;
  const body = text.trim();
  if (!body || body.startsWith('<')) return null;
  let data = body;
  try { data = JSON.parse(body); } catch { /* balasan teks biasa */ }
  if (data && typeof data === 'object') {
    const status = String(data.status ?? data.result ?? '').toLowerCase();
    return !(data.error || data.ok === false || data.success === false || /error|fail|gagal/.test(status));
  }
  return data !== false && !/error|exception|fail|gagal/i.test(String(data));
}

const same = (a, b) => String(a ?? '').trim() === String(b ?? '').trim();
const countOf = (list, wish) =>
  list.filter((w) => same(w.name, wish.name) && same(w.message, wish.message) && same(w.attendance, wish.attendance)).length;

/** Kirim satu konfirmasi. `known` = daftar yang sudah ada (agar kiriman lama yang sama tidak dianggap bukti). */
export async function sendWish(wish, known = []) {
  let saved = null;
  try {
    saved = readReply(await request({
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(wish),
    }, SEND_TIMEOUT));
  } catch { /* jaringan putus / terlalu lama → cek ke daftar */ }
  if (saved !== null) return saved;
  try {
    return countOf(await loadWishes(), wish) > countOf(known, wish);
  } catch {
    return false;
  }
}
