import { useEffect, useRef, useState } from 'react';
import { gsap, useGSAP, SplitText, ScrollTrigger } from '../../lib/gsap';
import { useFontsReady } from '../../lib/useFontsReady';
import { isLite } from '../../lib/perf';
import Sprig from '../ornaments/Sprig';
import { RoseCorner, RoseVine } from '../ornaments/Roses';
import GoldDust from '../ornaments/GoldDust';
import SectionSeam from '../ornaments/SectionSeam';
import RibbonSeal from './RibbonSeal';
import { VERSE } from '../../data/wedding';
import './verse.css';

// jarak gulungan atas → bawah saat kertas bertinggi 0: tinggi .roll (30) − 2 × margin .scroll-paper (12)
const ROLL_GAP = 6;

function Roll({ className = '', stripes = false }) {
  return (
    <div className={`roll ${className}`}>
      <span className="roll-rod" />
      <span className="roll-paper">{stripes && <span className="roll-stripes" />}</span>
    </div>
  );
}

/**
 * Gulungan ayat QS. Ar-Rum 21 (lab demo 03): section di-pin, pita jatuh, kertas memanjang
 * mengikuti scroll, baris ayat muncul dari blur. Section ini opak dan berada SEBELUM benang merah,
 * jadi pin tidak bertabrakan dengan benang (opsi a di §7 #4).
 *
 * Performa (2026-12, diuji di lab #/gulungan): SEMUA gerakan kini transform saja.
 *  - Dulu kertas dibuka dengan menganimasikan `height` → layout ulang + gambar ulang kertas ber-grain
 *    tiap frame. Kini kertas selalu setinggi isinya; "jendela" (.scroll-sheet, overflow hidden)
 *    digeser turun dan isinya (.scroll-face) digeser balik sejauh yang sama → isi diam, tepi bawah
 *    jendela turun. Gulungan bawah ikut turun dengan translateY.
 *  - Garis gulungan bawah dulu `backgroundPositionY` (paint) → kini lapisan garis yang digeser.
 *  - Mode ringan (lib/perf): baris ayat muncul tanpa blur (filter blur = paint mahal).
 */
export default function VerseScroll() {
  const root = useRef(null);
  const fontsReady = useFontsReady();
  // Ukuran isi gulungan (dibulatkan). Saat halaman masih tersembunyi di balik amplop, Safari bisa
  // memberi ukuran yang salah; timeline dibangun ulang tiap ukuran berubah agar tidak memakai angka basi.
  const [layoutKey, setLayoutKey] = useState('');

  useEffect(() => {
    const content = root.current.querySelector('.scroll-content');
    let raf = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        if (!content.offsetWidth) return;
        setLayoutKey(`${content.offsetWidth}x${Math.round(content.offsetHeight / 8)}`);
      });
    });
    ro.observe(content);
    return () => { ro.disconnect(); cancelAnimationFrame(raf); };
  }, []);

  useGSAP(() => {
    if (!fontsReady || !layoutKey) return;
    const lite = isLite();
    const content = root.current.querySelector('.scroll-content');
    const paper = root.current.querySelector('.scroll-paper');
    const H = () => paper.offsetHeight;
    const split = SplitText.create(root.current.querySelector('.scroll-translation'), { type: 'lines', linesClass: 'scroll-line' });
    const lines = [...content.querySelectorAll('.reveal-block, .scroll-line')];

    // Pin terpisah dari animasi: gulungan tetap berhenti di atas layar, tapi animasi (pita jatuh,
    // kertas terbuka) sudah mulai saat gulungan baru terlihat ±¼ layar dari bawah.
    // Bila gulungan jauh lebih tinggi dari layar (HP posisi miring) tidak di-pin: isinya digulir biasa.
    const fits = root.current.querySelector('.scroll-pin').offsetHeight <= window.innerHeight * 1.2;
    if (fits) ScrollTrigger.create({
      trigger: '.scroll-pin', start: 'top top', end: '+=100%', pin: true,
      // dibuat paling akhir (menunggu font) tapi letaknya di atas: harus dihitung lebih dulu agar
      // jarak pin-nya ikut diperhitungkan oleh trigger di bawahnya (Kisah, dst.)
      refreshPriority: 2,
    });
    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: {
        trigger: '.scroll-wrap', start: 'top 75%',
        // selesai bersamaan dengan lepasnya pin (dasar section menyentuh dasar layar)
        endTrigger: root.current, end: 'bottom bottom',
        scrub: 1, invalidateOnRefresh: true, refreshPriority: 1,
      },
    });

    // 1) pita & segel kecil jatuh, gulungan berputar lurus
    tl.fromTo('.ribbon', { y: 0, rotation: 0 }, { y: 220, rotation: 24, duration: 0.16, ease: 'power2.in' })
      .fromTo('.ribbon', { opacity: 1 }, { opacity: 0, duration: 0.04 }, '>-0.04')
      .fromTo('.scroll-wrap', { rotation: -4 }, { rotation: 0, duration: 0.14, ease: 'power1.out' }, 0)
      // 2) kertas terbuka (jendela turun, isi diam), gulungan bawah ikut turun & berputar
      .addLabel('unroll', 0.12)
      .fromTo('.scroll-sheet', { y: () => -H() }, { y: 0, duration: 1 }, 'unroll')
      .fromTo('.scroll-face', { y: () => H() }, { y: 0, duration: 1 }, 'unroll')
      // tertutup: gulungan bawah tepat menutupi gulungan atas (ROLL_GAP = selisih letaknya di CSS), jadi
      // terlihat satu gulungan dengan satu pasang kenop. Hanya kertasnya yang menebal/menipis, kenop tetap bulat.
      .fromTo('.roll-bottom', { y: () => -H() - ROLL_GAP }, { y: 0, duration: 1 }, 'unroll')
      .fromTo('.roll-bottom .roll-paper', { scaleY: 1.35 }, { scaleY: 0.9, duration: 1 }, 'unroll')
      // garis kertas di gulungan bawah berputar (pola berulang tiap 8px → cukup geser 0..8px)
      .fromTo('.roll-stripes', { y: 0 }, {
        y: 900, duration: 1, modifiers: { y: gsap.utils.unitize(gsap.utils.wrap(0, 8)) },
      }, 'unroll');

    // 3) tiap baris muncul sesaat setelah kertas melewatinya
    const from = lite ? { opacity: 0, y: 10 } : { opacity: 0, y: 10, filter: 'blur(6px)' };
    const to = lite ? { opacity: 1, y: 0 } : { opacity: 1, y: 0, filter: 'blur(0px)' };
    lines.forEach((el) => {
      const at = 0.12 + el.offsetTop / content.offsetHeight + 0.04;
      tl.fromTo(el, from, { ...to, duration: 0.12, ease: 'power1.out' }, at);
    });

    // 4) mawar pojok memudar masuk (satu properti per ornamen), lalu jeda kecil sebelum lepas pin
    tl.fromTo(content.querySelectorAll('.scroll-corner'), { opacity: 0 }, { opacity: 0.75, duration: 0.25, stagger: 0.1 }, 0.9)
      .to({}, { duration: 0.15 });

    // urutkan ulang (refreshPriority) lalu hitung ulang semua trigger dengan jarak pin yang baru
    ScrollTrigger.sort();
    ScrollTrigger.refresh();

    return () => split.revert();
  }, { scope: root, dependencies: [fontsReady, layoutKey], revertOnUpdate: true });

  return (
    <section className="sec sec-dark verse-sec" id="ayat" ref={root}>
      <SectionSeam into="dark" side="right" seed={3} plain />
      <GoldDust count={45} />

      {/* tanpa judul section: langsung gulungan */}
      <h2 className="sr-only">Firman Allah, QS. Ar-Rum 21</h2>

      <div className="scroll-pin">
        <div className="scroll-wrap">
          <Roll className="roll-top" />
          {/* bingkai diam → jendela yang turun → isi yang digeser balik (lihat catatan di atas) */}
          <div className="scroll-paper">
            <div className="scroll-sheet">
            <div className="scroll-face paper">
            <div className="scroll-content">
              <RoseCorner className="scroll-corner scroll-corner-tl" seed={5} />
              <RoseCorner className="scroll-corner scroll-corner-br" seed={8} />
              <div className="scroll-orn reveal-block"><Sprig length={70} bend={0} leafSize={12} seed={4} /></div>
              <p className="scroll-bismillah reveal-block" lang="ar" dir="rtl">{VERSE.bismillah}</p>
              <p className="scroll-arabic reveal-block" lang="ar" dir="rtl">{VERSE.arabic}</p>
              <RoseVine className="scroll-vine reveal-block" w={220} h={40} seed={3} />
              <p className="scroll-translation">{VERSE.translation}</p>
              <p className="scroll-ref reveal-block">{VERSE.ref}</p>
              <div className="scroll-orn scroll-orn-b reveal-block"><Sprig length={70} bend={0} leafSize={12} seed={8} /></div>
            </div>
            </div>
            <span className="scroll-edge" />
            </div>
          </div>
          <Roll className="roll-bottom" stripes />
          <RibbonSeal />
        </div>
      </div>
    </section>
  );
}
