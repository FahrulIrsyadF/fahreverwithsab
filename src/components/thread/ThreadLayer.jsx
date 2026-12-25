import { useRef } from 'react';
import { gsap, useGSAP, ScrollTrigger } from '../../lib/gsap';
import { useFontsReady } from '../../lib/useFontsReady';
import { isLite } from '../../lib/perf';

/* Catmull-Rom → kurva Bezier halus melewati semua titik */
function smoothSegments(pts) {
  const segs = [`M${pts[0][0]} ${pts[0][1]}`];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    segs.push(`C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`);
  }
  return segs;
}

/** Ujung benang tiba di jangkar terakhir (badge "01" love story) / mundur lagi. */
export const THREAD_END = 'thread:end';
export const THREAD_BACK = 'thread:back';

const NS = 'http://www.w3.org/2000/svg';
// lapisan benang (bawah → atas); mode ringan hanya benang + alur pilinan
const LAYERS_FULL = ['thread-glow', 'thread-shadow', 'thread-line', 'thread-twist', 'thread-sheen'];
const LAYERS_LITE = ['thread-line', 'thread-twist'];
const TW = [0.9, 2.3]; // alur pilinan: garis gelap tipis 0.9 tiap 3.2px (seperti tali dipilin)
const PAD = 8;         // ruang untuk tebal cahaya (6px) & bayangan di tepi kotak potongan
const MAX_H = 420;     // tinggi maksimum satu potongan (px) → area yang digambar ulang tetap kecil
const STEP = 3;        // jarak sampel titik ujung benang (px)

const idle = window.requestIdleCallback
  ? (fn) => requestIdleCallback(fn, { timeout: 1000 })
  : (fn) => setTimeout(() => fn({ timeRemaining: () => 8 }), 40);
const cancelIdle = (id) => (window.cancelIdleCallback ? cancelIdleCallback(id) : clearTimeout(id));

/**
 * Benang merah takdir global (generalisasi dari lab `Couple.jsx`).
 *
 * Konvensi untuk section:
 *  - `data-anchor="ax,ay"` (pecahan lebar/tinggi elemen) pada elemen yang dilewati benang.
 *    Urutan jangkar = urutan DOM. Jangkar terakhir = ujung benang.
 *  - `data-knot` pada elemen jangkar → benang melingkarinya satu kali (simpul "&").
 *  - `data-thread-host` pada elemen berposisi → ruas benang menuju jangkar di dalamnya digambar DI DALAM
 *    elemen itu, jadi ikut bergeser bersamanya (jalur kartu Kisah yang bergerak ke samping).
 *  - `data-thread-stick` pada elemen `position: sticky` → posisinya dibaca dari induknya, karena
 *    offsetTop elemen sticky berubah selama ia menempel di layar.
 *
 * Aturan performa (dari bug nyata di lab — lihat docs/ANIMATION_INTEGRATION.md §8):
 *  - posisi diukur dari LAYOUT (offsetTop/Left), bukan getBoundingClientRect (kena transform parallax);
 *  - benang dibuka dengan stroke-dashoffset (tanpa mask, tanpa filter blur);
 *  - hitung ulang hanya via ResizeObserver halaman + fonts.loadingdone + ScrollTrigger refresh,
 *    TANPA window 'resize' dan TANPA refresh di onLoad gambar.
 *  - (2026-12, lab lib/thread.js) jalur DIPECAH menjadi potongan <svg> kecil (≤ MAX_H px). Dulu satu
 *    <svg> setinggi halaman: tiap frame seluruh lapisan raksasa itu digambar ulang, ditambah
 *    dasharray pilinan berisi ribuan angka. Kini potongan yang sudah lewat digambar penuh & tidak
 *    disentuh lagi, potongan di depan disembunyikan, hanya potongan di ujung yang diperbarui.
 *  - posisi titik ujung dibaca dari tabel titik (dihitung saat browser senggang), bukan
 *    getPointAtLength + gsap.set (tween baru) tiap frame.
 *  - mode ringan (lib/perf): tanpa cahaya/bayangan/kilau.
 *
 * `pageRef` = elemen halaman (position: relative) yang memuat semua section; komponen ini
 * dirender di dalamnya. Mulai bekerja hanya saat `active` (undangan sudah dibuka).
 */
export default function ThreadLayer({ pageRef, active }) {
  const fontsReady = useFontsReady();
  const hostRef = useRef(null);
  const tipRef = useRef(null);

  useGSAP(() => {
    if (!active || !fontsReady) return;
    const page = pageRef.current;
    const host = hostRef.current;
    const tip = tipRef.current;
    const layers = isLite() ? LAYERS_LITE : LAYERS_FULL;

    // path ukur (tak terlihat, tapi tetap dirender agar getTotalLength/getBBox jalan)
    const meter = document.createElementNS(NS, 'svg');
    meter.setAttribute('class', 'thread-meter');
    const mp = document.createElementNS(NS, 'path');
    meter.appendChild(mp);
    host.appendChild(meter);

    let chunks = [], total = 0, keys = [], arrived = false, lutId = 0;
    // titik ujung per wadah: satu untuk halaman, satu lagi untuk tiap [data-thread-host]
    const makeTip = (el) => ({ el, x: gsap.quickSetter(el, 'x', 'px'), y: gsap.quickSetter(el, 'y', 'px') });
    const tips = new Map([[host, makeTip(tip)]]);
    const prog = { l: 0 };

    const at = (el, ax, ay) => {
      let x = 0, y = 0, n = el;
      while (n && n !== page) {
        if (n.hasAttribute('data-thread-stick')) { n = n.parentElement; continue; }
        x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent;
      }
      return [x + el.offsetWidth * ax, y + el.offsetHeight * ay];
    };
    const pageTop = () => {
      let y = 0, n = page;
      while (n) { y += n.offsetTop; n = n.offsetParent; }
      return y;
    };

    // tabel titik tiap potongan, dihitung bertahap saat browser senggang
    const buildLut = (c) => {
      mp.setAttribute('d', c.d);
      const n = Math.max(1, Math.ceil(c.len / STEP));
      const pts = new Float32Array((n + 1) * 2);
      for (let i = 0; i <= n; i++) {
        const pt = mp.getPointAtLength(Math.min(c.len, i * STEP));
        pts[i * 2] = pt.x; pts[i * 2 + 1] = pt.y;
      }
      c.pts = pts;
    };
    const lutStep = (deadline) => {
      lutId = 0;
      const next = chunks.find((c) => !c.pts);
      if (!next) return;
      while (deadline.timeRemaining() > 3) {
        const c = chunks.find((k) => !k.pts);
        if (!c) return;
        buildLut(c);
      }
      lutId = idle(lutStep);
    };

    const build = () => {
      const pts = [];    // [x, y]
      const inKnot = []; // true = titik di dalam lingkaran simpul
      const homes = [];  // wadah tempat ruas menuju titik ini digambar
      page.querySelectorAll('[data-anchor]').forEach((el) => {
        if (el.offsetParent === null) return; // tersembunyi
        const home = el.closest('[data-thread-host]') || host;
        if (!el.hasAttribute('data-knot')) {
          const [ax, ay] = el.dataset.anchor.split(',').map(Number);
          pts.push(at(el, ax, ay)); inKnot.push(false); homes.push(home);
        } else {
          // simpul: benang melingkari elemen satu kali
          const [cx, cy] = at(el, 0.5, 0.5);
          const r = el.offsetWidth * 0.62;
          const knot = [[cx + r * 0.2, cy - r * 1.3], [cx - r, cy], [cx, cy + r], [cx + r, cy], [cx, cy - r * 0.95], [cx - r * 0.75, cy + r * 0.2], [cx - r * 0.2, cy + r * 1.5]];
          knot.forEach((k, i) => { pts.push(k); inKnot.push(i > 0 && i < knot.length - 1); homes.push(home); });
        }
      });
      chunks.forEach((c) => c.svg.remove());
      chunks = []; total = 0; keys = [];
      if (pts.length < 2) return;

      // tiap kurva antar-jangkar = satu ruas; ruas digabung jadi potongan selama kotaknya ≤ MAX_H
      const segs = smoothSegments(pts);
      const lens = [0];
      const groups = [];
      let cur = null;
      for (let i = 1; i < pts.length; i++) {
        const d = `M${pts[i - 1][0]} ${pts[i - 1][1]} ${segs[i]}`;
        mp.setAttribute('d', d);
        const len = mp.getTotalLength();
        lens.push(lens[i - 1] + len);
        const box = mp.getBBox();
        if (cur && cur.home === homes[i] && Math.max(cur.y2, box.y + box.height) - Math.min(cur.y1, box.y) <= MAX_H) {
          cur.d += ` ${segs[i]}`; cur.len += len;
          cur.x1 = Math.min(cur.x1, box.x); cur.x2 = Math.max(cur.x2, box.x + box.width);
          cur.y1 = Math.min(cur.y1, box.y); cur.y2 = Math.max(cur.y2, box.y + box.height);
        } else {
          cur = { d, len, home: homes[i], start: lens[i - 1], x1: box.x, x2: box.x + box.width, y1: box.y, y2: box.y + box.height };
          groups.push(cur);
        }
      }
      total = lens[lens.length - 1];

      const frags = new Map(); // wadah → { frag, ox, oy }: titik asal wadah di koordinat halaman
      chunks = groups.map((g) => {
        if (!frags.has(g.home)) {
          const [ox, oy] = g.home === host ? [0, 0] : at(g.home, 0, 0);
          frags.set(g.home, { frag: document.createDocumentFragment(), ox, oy });
          if (!tips.has(g.home)) {
            const el = tip.cloneNode(false);
            g.home.appendChild(el);
            tips.set(g.home, makeTip(el));
          }
        }
        const { frag, ox, oy } = frags.get(g.home);
        const x = g.x1 - PAD, y = g.y1 - PAD, w = g.x2 - g.x1 + PAD * 2, h = g.y2 - g.y1 + PAD * 2;
        const svg = document.createElementNS(NS, 'svg');
        svg.setAttribute('class', 'thread');
        svg.setAttribute('viewBox', `${x} ${y} ${w} ${h}`);
        Object.assign(svg.style, { left: `${x - ox}px`, top: `${y - oy}px`, width: `${w}px`, height: `${h}px`, visibility: 'hidden' });
        const paths = {};
        layers.forEach((cls) => {
          const p = document.createElementNS(NS, 'path');
          p.setAttribute('class', cls);
          p.setAttribute('d', g.d);
          if (cls !== 'thread-twist') p.style.strokeDasharray = `${g.len} ${g.len + 10}`;
          svg.appendChild(p);
          paths[cls] = p;
        });
        frag.appendChild(svg);
        return { svg, paths, d: g.d, home: g.home, ox, oy, start: g.start, len: g.len, state: 'empty', lastTwist: -1, pts: null };
      });
      frags.forEach(({ frag }, home) => home.appendChild(frag));
      if (lutId) cancelIdle(lutId);
      lutId = idle(lutStep);

      // Kunci (y halaman → panjang benang), selalu naik. Titik di dalam simpul
      // y-nya dibagi rata menurut panjang, jadi loop tergambar bertahap.
      keys = pts.map(([, y], i) => ({ y, l: lens[i], knot: inKnot[i] }));
      for (let i = 0; i < keys.length; i++) {
        if (!keys[i].knot) continue;
        const a = i - 1;
        let b = i;
        while (keys[b].knot) b++;
        const k0 = keys[a], k1 = keys[b];
        for (let j = i; j < b; j++) keys[j].y = k0.y + ((keys[j].l - k0.l) / (k1.l - k0.l)) * (k1.y - k0.y);
        i = b;
      }
      for (let i = 1; i < keys.length; i++) keys[i].y = Math.max(keys[i].y, keys[i - 1].y + 0.5);
    };

    const lengthAtY = (y) => {
      if (!keys.length || y <= keys[0].y) return 0;
      for (let i = 1; i < keys.length; i++) {
        if (y < keys[i].y) {
          const a = keys[i - 1], b = keys[i];
          return a.l + ((y - a.y) / (b.y - a.y)) * (b.l - a.l);
        }
      }
      return total;
    };

    // panjang l (lokal potongan) → dash semua lapisan; pilinan dipotong tepat di ujung (tiap ~3px)
    const draw = (c, l) => {
      const off = c.len - l;
      for (const cls in c.paths) if (cls !== 'thread-twist') c.paths[cls].style.strokeDashoffset = off;
      if (Math.abs(l - c.lastTwist) < 3) return;
      c.lastTwist = l;
      const period = TW[0] + TW[1];
      const n = Math.floor(l / period);
      const rest = Math.min(TW[0], l - n * period);
      c.paths['thread-twist'].style.strokeDasharray = `${`${TW[0]} ${TW[1]} `.repeat(n)}${rest.toFixed(2)} ${c.len + 10}`;
    };

    const setState = (c, state) => {
      if (c.state === state) return;
      c.state = state;
      c.svg.style.visibility = state === 'empty' ? 'hidden' : 'visible';
      if (state === 'full') {
        for (const cls in c.paths) c.paths[cls].style.strokeDashoffset = 0;
        c.paths['thread-twist'].style.strokeDasharray = `${TW[0]} ${TW[1]}`;
      }
      c.lastTwist = -1;
    };

    const render = () => {
      if (!total) return;
      const L = prog.l;
      let active = null;
      for (const c of chunks) {
        // toleransi: GSAP membulatkan nilai tween (6 desimal), jadi L akhir bisa sedikit di bawah ujung potongan
        if (L >= c.start + c.len - 0.01) setState(c, 'full');
        else if (L <= c.start) setState(c, 'empty');
        else { setState(c, 'drawing'); draw(c, L - c.start); active = c; }
      }
      if (active) {
        const local = L - active.start;
        if (!active.pts) buildLut(active); // belum sempat dihitung saat senggang
        const P = active.pts;
        const u = local / STEP, i = Math.min(Math.floor(u), P.length / 2 - 2), k = u - i;
        const t = tips.get(active.home);
        t.x(P[i * 2] + (P[i * 2 + 2] - P[i * 2]) * k - active.ox);
        t.y(P[i * 2 + 1] + (P[i * 2 + 3] - P[i * 2 + 1]) * k - active.oy);
      }
      // disembunyikan saat tiba di jangkar terakhir agar tidak menutupi angka badge "01"
      const shown = active && L > 4 && L < total - 4 ? active.home : null;
      tips.forEach((t, home) => {
        const show = home === shown ? '1' : '0';
        if (t.el.style.opacity !== show) t.el.style.opacity = show;
      });
      // sinyal ke love story: benang tiba di badge "01" / mundur lagi
      const isEnd = L >= total - 2;
      if (isEnd !== arrived) {
        arrived = isEnd;
        window.dispatchEvent(new CustomEvent(isEnd ? THREAD_END : THREAD_BACK));
      }
    };
    const follow = gsap.quickTo(prog, 'l', { duration: 0.6, ease: 'power3.out', onUpdate: render });
    let top = 0;
    const target = () => lengthAtY(window.scrollY - top + window.innerHeight * 0.62);
    const update = () => follow(target());
    // setelah jalur dihitung ulang, langsung loncat ke posisi benar (tanpa tween dari nilai basi)
    const rebuild = () => { top = pageTop(); build(); prog.l = target(); follow(prog.l, prog.l); render(); };

    ScrollTrigger.create({ trigger: page, start: 'top top', end: 'bottom bottom', onUpdate: update, onRefresh: rebuild });

    // Hitung ulang hanya saat UKURAN HALAMAN berubah (rotasi, font/foto dimuat, tab Kado berganti).
    let raf = 0;
    const schedule = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(rebuild); };
    const ro = new ResizeObserver(schedule);
    ro.observe(page);
    document.fonts?.addEventListener('loadingdone', schedule);
    rebuild();

    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
      if (lutId) cancelIdle(lutId);
      document.fonts?.removeEventListener('loadingdone', schedule);
      chunks.forEach((c) => c.svg.remove());
      tips.forEach((t, home) => { if (home !== host) t.el.remove(); });
      meter.remove();
    };
  }, { dependencies: [active, fontsReady] });

  return (
    <>
      {/* benang merah takdir: Mempelai → Acara → Love Story (potongan <svg> ditambahkan di sini) */}
      <div className="thread-host" ref={hostRef} aria-hidden="true" />
      <span className="thread-tip" ref={tipRef} aria-hidden="true" />
    </>
  );
}
