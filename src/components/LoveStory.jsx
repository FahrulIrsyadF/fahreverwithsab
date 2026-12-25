import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { gsap, useGSAP, ScrollTrigger, reduceMotion } from '../lib/gsap';
import { useFontsReady } from '../lib/useFontsReady';
import BrandMonogram from './BrandMonogram';
import SectionSeam from './ornaments/SectionSeam';
import GoldDust from './ornaments/GoldDust';
import { RoseVine } from './ornaments/Roses';
import { THREAD_END, THREAD_BACK } from './thread/ThreadLayer';
import { STORY } from '../data/wedding';
import './story/story.css';

// garis "pemicu" sama dengan ujung benang merah (62% tinggi layar), jadi spine
// baru berjalan tepat setelah benang tiba di badge 01
const LINE = '62%';

const NAV_TOP = 56; // tinggi navbar atas
// sticky butuh leluhur tanpa scroll container: tanpa `overflow: clip` (iOS < 16) halaman memakai
// `overflow-x: hidden`, sehingga sticky tidak menempel → pakai versi vertikal
const canStick = () => !!window.CSS?.supports?.('overflow-x', 'clip');

/**
 * Kertas "ditempel": kartu mendarat, lalu selotip direntangkan & ditekan.
 * `peek`: kartu sudah terlihat (mengintip di tepi layar), jadi hanya sedikit terangkat, tidak memudar.
 */
function pasteCard(ch, i, { peek = false, ...vars } = {}) {
  const card = ch.querySelector('.story-card');
  const tape = ch.querySelector('.story-tape');
  const tilt = i % 2 ? -1 : 1;
  const from = peek
    ? { y: -12, rotation: 2.5 * tilt, duration: 0.5, ease: 'power3.out' }
    : { y: -46, x: 18 * tilt, rotation: 7 * tilt, scale: 1.06, opacity: 0, duration: 0.75, ease: 'power3.out', clearProps: 'opacity' };
  return gsap.timeline(vars)
    .from(card, from)
    .from(tape, { scaleX: 0, opacity: 0, duration: 0.38, ease: 'power2.out' }, '-=0.12')
    .fromTo(tape, { scaleY: 1.35 }, { scaleY: 1, duration: 0.22, ease: 'power2.out' }, '>-0.05')
    // kertas sedikit tertekan saat selotip ditekan
    .to(card, { y: 2, duration: 0.1, ease: 'power1.out' }, '<')
    .to(card, { y: 0, duration: 0.5, ease: 'elastic.out(1, 0.5)' });
}

/**
 * Kisah Cinta — setelah Acara. Benang merah (dari Mempelai, lewat Acara) berakhir di badge "01"
 * (badge menyala + berdenyut saat benang tiba), lalu spine timeline melanjutkan 01 → 02 → 03.
 * Spine digerakkan GSAP (transform, scrub) — tanpa setState per frame.
 *
 * Dua tata letak (story.css):
 *  - menyamping (`.is-h`): layar ditahan (sticky), tamu tetap menggulir ke bawah dan kartu bergeser
 *    01 → 02 → 03. Ruas terakhir benang ikut bergeser bersama kartu (`data-thread-host`).
 *  - vertikal: dipakai bila kartu tidak muat setinggi layar (HP miring, layar sangat pendek, huruf
 *    diperbesar), browser tanpa `overflow: clip`, atau tamu meminta animasi dikurangi.
 */
export default function LoveStory() {
  const root = useRef(null);
  const fontsReady = useFontsReady();
  const [layout, setLayout] = useState(null); // 'h' | 'v'

  // pilih tata letak: coba versi menyamping, ukur, kembalikan ke vertikal bila tidak muat
  useLayoutEffect(() => {
    const el = root.current;
    const allowed = canStick() && !reduceMotion();
    const measure = () => {
      let h = allowed;
      if (h) {
        el.classList.add('is-h');
        h = el.querySelector('.story-timeline').offsetHeight + NAV_TOP + 24 <= el.querySelector('.story-stage').offsetHeight;
      }
      el.classList.toggle('is-h', h);
      setLayout(h ? 'h' : 'v');
    };
    let t = 0;
    const onResize = () => { clearTimeout(t); t = setTimeout(measure, 120); };
    measure();
    window.addEventListener('resize', onResize);
    return () => { window.removeEventListener('resize', onResize); clearTimeout(t); };
  }, [fontsReady]);

  // badge 01 dinyalakan oleh benang merah
  useEffect(() => {
    const first = () => root.current?.querySelector('.story-ch');
    const onEnd = () => {
      const el = first();
      if (!el) return;
      el.classList.add('is-active', 'is-pulse');
    };
    const onBack = () => first()?.classList.remove('is-active', 'is-pulse');
    window.addEventListener(THREAD_END, onEnd);
    window.addEventListener(THREAD_BACK, onBack);
    return () => {
      window.removeEventListener(THREAD_END, onEnd);
      window.removeEventListener(THREAD_BACK, onBack);
    };
  }, []);

  useGSAP(() => {
    if (!layout) return;
    gsap.from('.sec-head > *, .story-quote', {
      y: 24, opacity: 0, stagger: 0.1, duration: 0.9, ease: 'power3.out',
      scrollTrigger: { trigger: '.sec-head', start: 'top 80%' },
    });

    gsap.from('.story-close', {
      opacity: 0, y: 16, duration: 0.8,
      scrollTrigger: { trigger: '.story-close', start: 'top 92%' },
    });

    const chapters = gsap.utils.toArray('.story-ch');

    if (layout === 'h') {
      const run = root.current.querySelector('.story-run');
      const stage = run.querySelector('.story-stage');
      const track = run.querySelector('.story-timeline');
      const stops = chapters.length - 1;
      const step = () => chapters[1].offsetLeft - chapters[0].offsetLeft;

      // kartu 01 ditempel, lalu kartu berikutnya baru mengintip dari tepi layar
      pasteCard(chapters[0], 0, { scrollTrigger: { trigger: chapters[0], start: 'top 75%' } })
        .from(chapters.slice(1), { opacity: 0, duration: 0.6, ease: 'power1.out', clearProps: 'opacity' }, 0.45);
      const pastes = chapters.map((ch, i) => (i ? pasteCard(ch, i, { peek: true, paused: true }) : null));

      // jeda di tiap kartu supaya sempat dibaca, lalu geser ke kartu berikutnya. Ujung spine selalu
      // di tengah layar, jadi tiba di badge tepat saat kartunya sampai di tengah.
      const arrive = []; // waktu timeline saat badge ke-i menyala
      const sync = (now) => {
        for (let i = 1; i <= stops; i++) {
          const on = now >= arrive[i];
          if (on === chapters[i].classList.contains('is-active')) continue;
          chapters[i].classList.toggle('is-active', on);
          if (on) pastes[i].play();
        }
      };
      const tl = gsap.timeline({
        defaults: { duration: 1, ease: 'sine.inOut' },
        scrollTrigger: {
          trigger: run, start: 'top top', end: () => `+=${run.offsetHeight - stage.offsetHeight}`,
          scrub: 0.5, invalidateOnRefresh: true,
          // refresh memutar timeline ke 0 lalu mengembalikannya tanpa memicu onUpdate
          onRefresh: (self) => { if (arrive.length) sync(self.progress * self.animation.duration()); },
        },
        onUpdate: () => sync(tl.time()),
      });
      let at = 0.15;
      for (let i = 1; i <= stops; i++) {
        tl.fromTo(track, { x: () => -step() * (i - 1) }, { x: () => -step() * i, immediateRender: false }, at)
          .fromTo('.story-spine-fill', { scaleX: (i - 1) / stops }, { scaleX: i / stops, immediateRender: i === 1 }, at);
        arrive[i] = at + 0.88;
        at += 1.3;
      }
      tl.set({}, {}, at - 0.05); // jeda di kartu terakhir sebelum layar dilepas
      return;
    }

    // spine: mulai dari badge 01 (pusatnya 32px dari atas timeline), berakhir di badge 03
    // fromTo: titik awal eksplisit 0 (Safari bisa membaca scaleY(0) dari CSS sebagai 1 → garis tidak mundur)
    gsap.fromTo('.story-spine-fill', { scaleY: 0 }, {
      scaleY: 1, ease: 'none',
      scrollTrigger: { trigger: '.story-timeline', start: `top+=32 ${LINE}`, end: `bottom+=26 ${LINE}`, scrub: 0.6 },
    });

    chapters.forEach((ch, i) => {
      pasteCard(ch, i, { scrollTrigger: { trigger: ch, start: 'top 85%' } });
      // badge 02 & 03 aktif saat spine mencapainya (badge 01 oleh benang merah)
      if (i > 0) {
        ScrollTrigger.create({
          trigger: ch.querySelector('.story-badge'), start: `center ${LINE}`,
          onEnter: () => ch.classList.add('is-active'),
          onLeaveBack: () => ch.classList.remove('is-active'),
        });
      }
    });
  }, { scope: root, dependencies: [layout], revertOnUpdate: true });

  return (
    <section className="sec sec-dark story-sec" id="kisah" ref={root}>
      <SectionSeam into="dark" side="right" seed={23} anchor="0.3,0.5" plain />
      <GoldDust count={16} />

      <header className="sec-head" data-anchor="0.97,0.6">
        <p className="eyebrow">Our Journey</p>
        <h2>Kisah Cinta</h2>
        <RoseVine className="sec-rule" w={220} h={40} seed={31} />
      </header>

      <p className="story-quote" data-anchor="1.08,0.85">{STORY.quote}</p>

      <div className="story-run">
        <div className="story-stage" data-thread-stick>
          <div className="story-timeline" data-thread-host>
            <span className="story-lead" data-anchor="0,0" aria-hidden="true" />
            <div className="story-spine" aria-hidden="true"><div className="story-spine-fill" /></div>

            {STORY.chapters.map((ch, i) => (
              <div key={ch.act} className="story-ch">
                {/* badge 01 = ujung benang merah */}
                <div className="story-badge" {...(i === 0 ? { 'data-anchor': '0.5,0.5' } : {})}>{ch.iconText}</div>
                {/* selembar kertas: tempat/waktu, judul, paragraf serif */}
                <div className="story-card">
                  <span className="story-tape" aria-hidden="true" />
                  <p className="story-meta">{ch.location}</p>
                  <h3>{ch.title}</h3>
                  <p className="story-text">{ch.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="story-close">
        <i />
        <BrandMonogram height={34} color="var(--metal)" decorative />
        <i />
      </div>
    </section>
  );
}
