import { useState, useEffect, useRef } from 'react';
import { ScrollTrigger } from '../lib/gsap';
import { Check, X, Send, Loader2 } from 'lucide-react';
import SectionSeam from './ornaments/SectionSeam';
import { RoseVine } from './ornaments/Roses';
import { loadWishes, sendWish } from '../lib/rsvp';
import './rsvp/rsvp.css';

// Ucapan ditampilkan bertahap (tanpa area scroll di dalam halaman: di HP area seperti itu
// "menelan" geseran jari sehingga halaman terasa macet).
const PAGE = 4;
const STORAGE_KEY = 'wedding_wishes_fahrul_sabrina';

const DEFAULT_WISHES = [
  {
    name: "Ahmad Fauzi",
    attendance: "Hadir",
    message: "Barakallahu lakum wa baraka alaikum wa jama'a bainakuma fii khoir. Selamat menempuh hidup baru Sabrina & Fahrul!",
    time: "1 hari yang lalu"
  },
  {
    name: "Siti Aminah",
    attendance: "Hadir",
    message: "Selamat atas pernikahannya. Semoga senantiasa menjadi keluarga yang sakinah, mawaddah, warahmah.",
    time: "2 hari yang lalu"
  }
];

// Helper untuk format waktu ke jam & menit
const formatWishTime = (timeStr) => {
  if (!timeStr) return '';
  if (timeStr === 'Baru saja' || timeStr.includes('yang lalu')) return timeStr;

  const date = new Date(timeStr);
  if (!isNaN(date.getTime()) && timeStr.includes('T')) {
    return (
      new Intl.DateTimeFormat('id-ID', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
        .format(date)
        .replace('.', ':') + ' WIB'
    );
  }

  return timeStr;
};

export default function RSVPSection({ guestName }) {
  const [name, setName] = useState(guestName || '');
  const [attendance, setAttendance] = useState('Hadir');
  const [guestCount, setGuestCount] = useState('1');
  const [message, setMessage] = useState('');
  const [wishes, setWishes] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // hasil kiriman terakhir: null | 'wish' (dengan ucapan) | 'rsvp' (kehadiran saja) | 'error'
  const [result, setResult] = useState(null);
  // tamu boleh hanya konfirmasi hadir; yang tanpa ucapan tidak ditampilkan di buku tamu
  const listed = wishes.filter((w) => String(w.message ?? '').trim());
  const [shown, setShown] = useState(PAGE);

  // Tinggi section berubah saat ucapan ditambah → trigger section di bawahnya dihitung ulang
  // (aksi user, bukan saat scroll; aman — lihat aturan performa §8).
  const firstShown = useRef(true);
  useEffect(() => {
    if (firstShown.current) { firstShown.current = false; return; }
    const id = requestAnimationFrame(() => ScrollTrigger.refresh());
    return () => cancelAnimationFrame(id);
  }, [shown]);

  // Sinkronisasi jika nama tamu dari prop URL berubah
  useEffect(() => {
    if (guestName) {
      setName(guestName);
    }
  }, [guestName]);

  // Fetch data terbaru dari Google Sheets
  const fetchWishes = async () => {
    try {
      const data = await loadWishes();
      if (data.length > 0) {
        setWishes(data);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      }
    } catch (err) {
      console.warn('Gagal memuat ucapan dari Google Sheets, menggunakan cache lokal:', err);
    }
  };

  useEffect(() => {
    // 1. Muat dari localStorage jika ada untuk render awal, fallback ke DEFAULT_WISHES
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setWishes(Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_WISHES);
      } catch {
        setWishes(DEFAULT_WISHES);
      }
    } else {
      setWishes(DEFAULT_WISHES);
    }

    // 2. Tarik data riil dari Google Sheets
    fetchWishes();

    // 3. Polling tiap 30 detik agar ucapan tamu lain otomatis masuk
    const interval = setInterval(fetchWishes, 30000);
    return () => clearInterval(interval);
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim() || isSubmitting) return;

    setIsSubmitting(true);
    setResult(null);

    const now = new Date();
    const formattedNow =
      new Intl.DateTimeFormat('id-ID', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
        .format(now)
        .replace('.', ':') + ' WIB';

    const newWish = {
      name: name.trim(),
      attendance: attendance,
      guestCount: attendance === 'Hadir' ? (parseInt(guestCount, 10) || 1) : 0,
      message: message.trim(),
      time: formattedNow
    };

    // Ucapan baru ditampilkan & isian dikosongkan HANYA setelah data pasti tersimpan. Kalau gagal,
    // isian dibiarkan agar tamu tinggal menekan kirim lagi.
    const saved = await sendWish(newWish, wishes);
    setIsSubmitting(false);
    if (!saved) {
      setResult('error');
      return;
    }
    setWishes((prev) => {
      const updated = [newWish, ...prev];
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(updated)); } catch { /* mode privat */ }
      return updated;
    });
    setMessage('');
    setResult(newWish.message ? 'wish' : 'rsvp');
    setTimeout(() => setResult((r) => (r === 'error' ? r : null)), 6000);
  };

  return (
    <section className="sec sec-light rsvp-sec" id="rsvp">
      <SectionSeam into="light" side="left" seed={91} />

      <header className="sec-head" data-reveal>
        <p className="eyebrow">Kehadiran &amp; Doa</p>
        <h2>Konfirmasi Kehadiran</h2>
        <p>Kehadiran dan doa Anda adalah hadiah paling berarti bagi kami.</p>
        <RoseVine className="sec-rule" w={220} h={40} seed={95} />
      </header>

      {/* Formulir langsung di atas kertas: garis tulis, bukan kotak di dalam kartu */}
      <form onSubmit={handleSubmit} className="sec-inner rsvp-form" data-reveal>
        <label className="rsvp-field">
          <span className="rsvp-label">Nama</span>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Tulis nama lengkap Anda"
          />
        </label>

        <fieldset className="rsvp-field">
          <legend className="rsvp-label">Kehadiran</legend>
          <div className="rsvp-choice" role="radiogroup">
            {[['Hadir', 'Insya Allah hadir', Check], ['Tidak Hadir', 'Berhalangan', X]].map(([val, text, Icon]) => (
              <button
                key={val}
                type="button"
                role="radio"
                aria-checked={attendance === val}
                onClick={() => setAttendance(val)}
                className={attendance === val ? 'is-on' : ''}
              >
                <Icon aria-hidden="true" />
                {text}
              </button>
            ))}
          </div>
        </fieldset>

        {attendance === 'Hadir' && (
          <fieldset className="rsvp-field animate-fadeIn">
            <legend className="rsvp-label">Jumlah tamu</legend>
            <div className="rsvp-count" role="radiogroup">
              {['1', '2'].map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={guestCount === n}
                  onClick={() => setGuestCount(n)}
                  className={guestCount === n ? 'is-on' : ''}
                >
                  {n} orang
                </button>
              ))}
            </div>
          </fieldset>
        )}

        <label className="rsvp-field">
          <span className="rsvp-label">Doa &amp; ucapan <i>(opsional)</i></span>
          <textarea
            rows={3}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Tuliskan doa restu untuk kami"
          />
        </label>

        <button type="submit" disabled={isSubmitting} className="btn-gold rsvp-submit">
          {isSubmitting
            ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            : <Send className="w-4 h-4" aria-hidden="true" />}
          {isSubmitting ? 'Mengirimkan…' : result === 'error' ? 'Coba Kirim Lagi' : 'Kirim Konfirmasi'}
        </button>

        {result === 'error' && (
          <p className="rsvp-toast is-error animate-fadeIn" role="alert">
            Maaf, konfirmasi Anda belum terkirim. Isian Anda masih tersimpan di sini. Mohon periksa koneksi
            internet, lalu kirim lagi.
          </p>
        )}
        {result && result !== 'error' && (
          <p className="rsvp-toast animate-fadeIn" role="status">
            {result === 'wish'
              ? 'Terima kasih atas konfirmasi kehadiran dan doa restu Anda.'
              : 'Terima kasih, konfirmasi Anda sudah kami terima.'}
          </p>
        )}
      </form>

      {/* Buku tamu: daftar ucapan dengan garis pemisah, tanpa kartu */}
      <div className="sec-inner rsvp-wishes" data-reveal>
        <div className="rsvp-wishes-head">
          <i /><span>Doa &amp; Ucapan Tamu</span><i />
        </div>
        <ol className="rsvp-list">
          {listed.length === 0 ? (
            <li className="rsvp-empty">Belum ada ucapan. Jadilah yang pertama memberikan doa restu.</li>
          ) : (
            listed.slice(0, shown).map((w, index) => (
              <li key={index}>
                <div className="rsvp-who">
                  <b>{w.name}</b>
                  <span className={w.attendance === 'Hadir' ? 'is-yes' : ''}>
                    {w.attendance === 'Hadir' ? 'Hadir' : 'Berhalangan'}
                  </span>
                </div>
                <p>{w.message}</p>
                <time>{formatWishTime(w.time)}</time>
              </li>
            ))
          )}
        </ol>
        {listed.length > shown && (
          <button type="button" className="btn-ghost rsvp-more" onClick={() => setShown((n) => n + 6)}>
            Lihat ucapan lainnya ({listed.length - shown})
          </button>
        )}
      </div>
    </section>
  );
}
