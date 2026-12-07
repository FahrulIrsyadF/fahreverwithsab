import { ScrollTrigger } from './gsap';

/**
 * "Pemanasan" animasi sebelum tamu menggulir (diuji di lab, 2026-12).
 *
 * Masalah: scroll PERTAMA ke bawah patah-patah, scroll berikutnya lancar (Redmi Note 10 Pro, mode
 * penuh & ringan sama). Penyebab terbesar: GSAP menyiapkan tween secara malas, yaitu saat tween itu
 * pertama kali dimainkan. Persiapan itu membaca getComputedStyle & mengurai transform tiap elemen
 * dan terjadi tepat ketika ScrollTrigger memicunya, di tengah scroll. Foto `loading="lazy"` juga
 * baru diunduh & di-decode saat hampir terlihat.
 *
 * Solusi: tiap kali ScrollTrigger selesai menghitung ulang (refresh), semua animasi yang belum
 * disiapkan diputar ke ujung lalu dikembalikan ke posisinya (tanpa memicu callback, tanpa sempat
 * tergambar), sedikit demi sedikit saat browser menganggur. Animasi ber-`invalidateOnRefresh`
 * disiapkan ulang setelah tiap refresh (refresh membuang hasil persiapannya). Di undangan, ini
 * berjalan saat amplop masih tertutup (section dipasang bertahap di balik cover).
 */
const idle = window.requestIdleCallback
  ? (fn) => requestIdleCallback(fn, { timeout: 800 })
  : (fn) => setTimeout(() => fn({ timeRemaining: () => 8 }), 40);

const warmed = new WeakSet();
let queue = [];
let scheduled = false;
let imagesDone = false;

function step(deadline) {
  scheduled = false;
  while (queue.length && deadline.timeRemaining() > 4) {
    const a = queue.shift();
    // sudah disiapkan, atau sedang berjalan (persiapannya sudah terjadi) → lewati
    if (warmed.has(a) || a.isActive()) continue;
    const p = a.progress();
    a.progress(1, true).progress(p, true);
    warmed.add(a);
  }
  if (queue.length) { scheduled = true; idle(step); return; }
  if (!imagesDone) {
    imagesDone = true;
    // foto: unduh sekarang (bukan saat hampir terlihat) lalu decode di luar main thread
    document.querySelectorAll('img[loading="lazy"]').forEach((img) => {
      img.loading = 'eager';
      img.decode?.().catch(() => {});
    });
  }
}

/** Jadwalkan pemanasan semua animasi ScrollTrigger yang belum disiapkan. */
export function schedulePrewarm() {
  const seen = new Set(queue);
  for (const st of ScrollTrigger.getAll()) {
    const a = st.animation;
    if (!a || seen.has(a)) continue;
    // refresh membuang hasil persiapan animasi invalidateOnRefresh → siapkan lagi
    if (st.vars.invalidateOnRefresh) warmed.delete(a);
    if (!warmed.has(a)) { queue.push(a); seen.add(a); }
  }
  if (queue.length && !scheduled) { scheduled = true; idle(step); }
}

let installed = false;
/** Pasang sekali: pemanasan berjalan setelah tiap refresh ScrollTrigger. */
export function initPrewarm() {
  if (installed) return;
  installed = true;
  ScrollTrigger.addEventListener('refresh', schedulePrewarm);
  schedulePrewarm();
}
