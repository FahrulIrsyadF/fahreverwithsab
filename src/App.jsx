import { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { gsap, useGSAP, ScrollTrigger } from './lib/gsap';
import { guestFromUrl } from './data/guests';
import { WEDDING } from './data/wedding';
import GateScreen from './components/GateScreen';
import CoverScreen from './components/CoverScreen';
import Hero from './components/cover/Hero';
import NavbarTop from './components/NavbarTop';
import NavbarBottom from './components/NavbarBottom';
import VerseScroll from './components/verse/VerseScroll';
import CoupleSection from './components/CoupleSection';
import LoveStory from './components/LoveStory';
import EventDetails from './components/EventDetails';
import MusicPlayer from './components/MusicPlayer';
import WeddingGift from './components/WeddingGift';
import RSVPSection from './components/RSVPSection';
import Footer from './components/Footer';
import ThreadLayer from './components/thread/ThreadLayer';
import { isLite } from './lib/perf';
import { initPrewarm } from './lib/prewarm';

// Section di bawah Hero, dipasang BERTAHAP (lihat `mounted` di App).
const SECTION_COUNT = 8;
// tunggu amplop selesai jatuh (±1,35 dtk) sebelum mulai memasang section
const MOUNT_DELAY = 1600;
const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 400 }) : setTimeout(fn, 60));
const cancelIdle = (id) => (window.cancelIdleCallback ? cancelIdleCallback(id) : clearTimeout(id));

// arah masuk untuk elemen ber-atribut data-reveal ("up" | "left" | "right")
const REVEAL_FROM = { up: { y: 28 }, left: { x: -32, y: 10 }, right: { x: 32, y: 10 } };

export default function App() {
  const [isOpened, setIsOpened] = useState(false);
  const [coverDone, setCoverDone] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const audioRef = useRef(null);
  const mainRef = useRef(null);

  // PERFORMA (Android): seluruh halaman (ratusan path SVG, renda, animasi scroll) dulu dipasang
  // sekaligus saat halaman dibuka — tepat ketika amplop sedang jatuh → macet ±2–3 dtk di HP menengah.
  // Kini hanya Hero yang langsung dipasang; section lain menyusul satu per satu saat browser
  // senggang setelah amplop mendarat. Saat segel dibuka, sisanya langsung dipasang semua.
  const [mounted, setMounted] = useState(0);
  const allMounted = mounted >= SECTION_COUNT;
  useEffect(() => {
    if (allMounted) return;
    let id = 0;
    const t = setTimeout(() => { id = idle(() => setMounted((m) => m + 1)); }, mounted === 0 ? MOUNT_DELAY : 0);
    return () => { clearTimeout(t); cancelIdle(id); };
  }, [mounted, allMounted]);
  useEffect(() => { if (isOpened) setMounted(SECTION_COUNT); }, [isOpened]);

  // Ambil dan validasi param ?to=
  const validatedGuest = useMemo(() => guestFromUrl(window.location.search), []);

  // Selalu mulai dari atas (cover menutupi layar; posisi scroll lama membuat trigger salah hitung)
  useEffect(() => {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    window.scrollTo(0, 0);
  }, []);

  // Musik: dipanggil dari gesture user di cover (lihat CoverScreen). Aman dipanggil berulang.
  const startAudio = useCallback(() => {
    const a = audioRef.current;
    if (!a || !a.paused) return;
    a.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
  }, []);

  // true hanya bila tamu sendiri yang mematikan musik lewat tombol (jangan dinyalakan lagi otomatis)
  const userPaused = useRef(false);

  const toggleAudio = () => {
    const a = audioRef.current;
    if (!a) return;
    if (isPlaying) {
      userPaused.current = true;
      a.pause();
      setIsPlaying(false);
    } else {
      userPaused.current = false;
      a.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
    }
  };

  // Musik menyala secara default. Jika browser menolak saat segel dibuka (mis. dibuka dari
  // browser dalam aplikasi), coba lagi pada sentuhan/klik pertama di halaman.
  useEffect(() => {
    if (!isOpened || isPlaying || userPaused.current || !WEDDING.music) return;
    const retry = () => { if (!userPaused.current) startAudio(); };
    const evs = ['pointerup', 'touchend', 'click', 'keydown'];
    evs.forEach((e) => window.addEventListener(e, retry, { passive: true }));
    return () => evs.forEach((e) => window.removeEventListener(e, retry));
  }, [isOpened, isPlaying, startAudio]);

  // Saat "menyelam" ke surat: halaman undangan tampil di bawah cover (scroll instan, bukan smooth)
  const handleOpen = useCallback(() => {
    window.scrollTo(0, 0);
    setIsOpened(true);
  }, []);

  // Kunci scroll selama cover; setelah dilepas, ukuran viewport/scrollbar berubah → refresh sekali
  useEffect(() => {
    document.body.style.overflow = isOpened ? '' : 'hidden';
    let raf = 0;
    if (isOpened) raf = requestAnimationFrame(() => ScrollTrigger.refresh());
    return () => {
      cancelAnimationFrame(raf);
      document.body.style.overflow = '';
    };
  }, [isOpened]);

  // Tinggi halaman berubah setelah trigger dihitung (pin gulungan dibuat setelah font siap, foto dimuat,
  // dst.) → posisi trigger di bawahnya basi (mis. garis Kisah tidak mundur). Hitung ulang saat itu terjadi.
  useEffect(() => {
    const el = mainRef.current;
    if (!el) return;
    let last = el.offsetHeight;
    let t = 0;
    const ro = new ResizeObserver(() => {
      const h = el.offsetHeight;
      if (Math.abs(h - last) < 2) return;
      last = h;
      clearTimeout(t);
      t = setTimeout(() => ScrollTrigger.refresh(), 150);
    });
    ro.observe(el);
    return () => { ro.disconnect(); clearTimeout(t); };
  }, [validatedGuest]);

  // Auto-pause audio saat tab ditinggalkan
  useEffect(() => {
    const onVisibility = () => {
      if (!audioRef.current || !isOpened) return;
      if (document.hidden && isPlaying) audioRef.current.pause();
      else if (!document.hidden && isPlaying) audioRef.current.play().catch(() => {});
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [isOpened, isPlaying]);

  // Animasi bersama lintas section: ranting di sambungan + reveal untuk section tanpa demo lab
  useGSAP(() => {
    if (!mainRef.current || !allMounted) return;

    // Ranting di sambungan: tumbuh mengikuti scroll + parallax (lab demo 02)
    // Tumbuh dari pangkal ke bunga dengan membuka SATU clip-path. Dulu ±95 garis per ranting digambar
    // lewat stroke-dashoffset → ribuan pembaruan SVG selama scroll (beban terbesar di HP lambat).
    gsap.utils.toArray('.seam-sprig').forEach((s) => {
      if (isLite()) return; // mode ringan: cukup memudar masuk (roses.css), tanpa tumbuh & parallax
      gsap.fromTo(s.querySelector('.sprig'), { clipPath: 'inset(100% -30% -10% -30%)' }, {
        clipPath: 'inset(-10% -30% -10% -30%)', ease: 'none',
        scrollTrigger: { trigger: s, start: 'top 95%', end: 'top 58%', scrub: 1 },
      });
      gsap.fromTo(s, { yPercent: 18 }, {
        yPercent: -18, ease: 'none',
        scrollTrigger: { trigger: s, start: 'top bottom', end: 'bottom top', scrub: true },
      });
    });

    // Reveal: elemen [data-reveal] muncul bergiliran saat masuk layar
    const els = gsap.utils.toArray('[data-reveal]');
    els.forEach((el) => gsap.set(el, { opacity: 0, ...(REVEAL_FROM[el.dataset.reveal] || REVEAL_FROM.up) }));
    ScrollTrigger.batch(els, {
      start: 'top 88%',
      once: true,
      onEnter: (batch) => gsap.to(batch, { opacity: 1, x: 0, y: 0, stagger: 0.12, duration: 0.9, ease: 'power3.out', overwrite: true }),
    });

    // Siapkan semua animasi scroll saat browser senggang (amplop masih tertutup), bukan saat tamu
    // pertama kali menggulir; diulang otomatis setelah tiap ScrollTrigger.refresh (lib/prewarm).
    initPrewarm();
  }, { scope: mainRef, dependencies: [validatedGuest, allMounted] });

  // Jika nama tidak ada di whitelist / query param kosong: kunci akses total
  if (!validatedGuest) {
    return <GateScreen />;
  }

  return (
    <div className="w-full min-h-screen bg-base-950 flex justify-center">
      {WEDDING.music && <audio ref={audioRef} loop preload="auto" src={WEDDING.music} />}

      {/* Kontainer mobile-first maks 512px. overflow-x: clip (bukan hidden) agar tidak jadi scroll container. */}
      <div className="w-full max-w-lg min-h-screen bg-paper relative shadow-2xl overflow-x-clip-safe">
        {isOpened && <NavbarTop isPlaying={isPlaying} onToggleMusic={WEDDING.music ? toggleAudio : null} />}

        {!coverDone && (
          <CoverScreen
            guestName={validatedGuest}
            onOpen={handleOpen}
            onDone={() => setCoverDone(true)}
            onStartAudio={startAudio}
          />
        )}

        {/* Halaman undangan. TIDAK boleh ada transform/filter di sini (merusak pin ScrollTrigger). */}
        <main
          ref={mainRef}
          aria-hidden={!isOpened}
          className={`relative z-10 pt-14 transition-opacity duration-700 ${isOpened ? 'opacity-100' : 'opacity-0'}`}
        >
          <ThreadLayer pageRef={mainRef} active={isOpened} />
          <Hero guestName={validatedGuest} play={isOpened} />
          {/* Urutan (usulan calon istri): isi amplop (+ countdown) → pemutar musik → ayat → mempelai →
              acara → kisah → kehadiran & doa → amplop digital → penutup.
              Benang merah: Mempelai → Acara → badge 01 Kisah (musik & ayat ter-pin berada SEBELUM benang). */}
          {[
            <MusicPlayer key="music" isPlaying={isPlaying} onToggle={toggleAudio} />,
            <VerseScroll key="verse" />,
            <CoupleSection key="couple" />,
            <EventDetails key="event" />,
            <LoveStory key="story" />,
            <RSVPSection key="rsvp" guestName={validatedGuest} />,
            <WeddingGift key="gift" />,
            <Footer key="footer" />,
          ].slice(0, mounted)}
        </main>

        {isOpened && <NavbarBottom />}
      </div>
    </div>
  );
}
