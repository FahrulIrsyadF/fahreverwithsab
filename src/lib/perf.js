/**
 * Tingkat animasi: 'full' (semua efek) atau 'lite' (gerakan yang terikat scroll dikurangi).
 *
 * Urutan penentuan:
 *  1. pilihan manual lewat URL (`?perf=lite|full|auto`) → disimpan di localStorage (untuk menguji);
 *  2. pengguna minta animasi dikurangi (prefers-reduced-motion) → lite;
 *  3. hasil ukur kunjungan sebelumnya (watchdog di bawah pernah melihat scroll patah-patah) → lite;
 *  4. spesifikasi: RAM ≤ 4 GB, atau ≤ 4 core di browser yang juga memberi tahu RAM (Chrome/Android).
 *     Safari iPhone tidak memberi RAM dan jumlah core-nya tidak bisa dipercaya → diandalkan ke watchdog.
 *
 * Watchdog: saat pengguna menggulir, frame time diukur. Kalau ≥ 25% frame selama ±2 detik gulir
 * lebih lambat dari 30 fps, perangkat dicatat "lambat": kelas `perf-lite` langsung dipasang di <html>
 * (efek CSS dimatikan seketika) dan kunjungan berikutnya memakai mode lite penuh.
 */
const KEY_CHOICE = 'inv-perf';        // 'lite' | 'full' | (kosong = otomatis)
const KEY_SLOW = 'inv-perf-slow';     // '1' = watchdog pernah melihat perangkat ini kewalahan

const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* mode privat */ } };

function fromHardware() {
  const mem = navigator.deviceMemory;
  const cores = navigator.hardwareConcurrency || 8;
  if (mem == null) return false;
  return mem <= 4 || cores <= 4;
}

/** { tier, reason } untuk ditampilkan di badge */
function decide() {
  const choice = read(KEY_CHOICE);
  if (choice === 'lite' || choice === 'full') return { tier: choice, reason: 'manual' };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return { tier: 'lite', reason: 'reduced-motion' };
  if (read(KEY_SLOW) === '1') return { tier: 'lite', reason: 'terukur lambat' };
  if (fromHardware()) return { tier: 'lite', reason: `${navigator.deviceMemory ?? '?'}GB · ${navigator.hardwareConcurrency ?? '?'} core` };
  return { tier: 'full', reason: 'otomatis' };
}

let state = { tier: 'full', reason: 'otomatis' };
const listeners = new Set();

export const perf = () => state;
export const isLite = () => state.tier === 'lite' || document.documentElement.classList.contains('perf-lite');

function apply(next) {
  state = next;
  document.documentElement.classList.toggle('perf-lite', state.tier === 'lite');
  document.documentElement.dataset.perf = state.tier;
  listeners.forEach((fn) => fn(state));
}

export function onPerfChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

/** pilih mode manual: 'lite' | 'full' | 'auto' */
export function setPerfChoice(choice) {
  write(KEY_CHOICE, choice === 'auto' ? null : choice);
  if (choice === 'auto') write(KEY_SLOW, null); // ukur ulang dari awal
  apply(decide());
}

function watchdog() {
  let frames = [], last = 0, raf = 0, scrolling = 0, done = false;
  const loop = (t) => {
    if (last) frames.push(t - last);
    last = t;
    if (performance.now() - scrolling < 150) raf = requestAnimationFrame(loop);
    else { raf = 0; last = 0; }
    if (frames.length >= 120) {
      const slow = frames.filter((d) => d > 34).length / frames.length;
      frames = [];
      if (slow >= 0.25 && !done && state.tier === 'full' && read(KEY_CHOICE) !== 'full') {
        done = true;
        write(KEY_SLOW, '1');
        apply({ tier: 'lite', reason: 'terukur lambat' });
      }
    }
  };
  addEventListener('scroll', () => {
    scrolling = performance.now();
    if (!raf && !done) raf = requestAnimationFrame(loop);
  }, { passive: true });
}

export function initPerf() {
  const q = new URLSearchParams(location.search).get('perf');
  if (q === 'lite' || q === 'full' || q === 'auto') write(KEY_CHOICE, q === 'auto' ? null : q);
  if (q === 'auto') write(KEY_SLOW, null);
  apply(decide());
  watchdog();
}
