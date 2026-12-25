import WaxSeal from '../ornaments/WaxSeal';

// ekor pita: melengkung turun dari balik segel, ujungnya bercabang (potongan "V")
const TAIL_L = 'M27 46 C25 60 15 70 11 90 L18.5 86.5 L23.5 94 C27 76 36 66 38 48 Z';
const TAIL_R = 'M34 48 C38 64 46 72 48 97 L54.5 91 L61 94.5 C60 74 48 62 45 46 Z';
// ban pita yang membungkus gulungan; tepi atas & bawah melengkung mengikuti bulatnya kertas
const BAND = 'M24.5 18.5 Q36 14.5 47.5 18.5 L47.5 57.5 Q36 61.5 24.5 57.5 Z';

const stop = (offset, token) => <stop offset={offset} style={{ stopColor: `var(--${token})` }} />;

/** Penutup gulungan ayat: pita satin emas dengan segel lilin bermonogram (segel yang sama dengan amplop). */
export default function RibbonSeal() {
  return (
    <div className="ribbon" aria-hidden="true">
      <svg className="ribbon-satin" viewBox="0 0 72 104">
        <defs>
          {/* gelap di atas & bawah = pita membelok ke balik gulungan */}
          <linearGradient id="ribbon-band" x1="0" y1="0" x2="0" y2="1">
            {stop(0, 'metal-dark')}{stop(0.2, 'metal-mid')}{stop(0.42, 'metal-pale')}{stop(0.62, 'metal-bright')}{stop(1, 'metal-dark')}
          </linearGradient>
          <linearGradient id="ribbon-tail" x1="0" y1="0" x2="0.35" y2="1">
            {stop(0, 'metal-dark')}{stop(0.4, 'metal-mid')}{stop(0.66, 'metal-soft')}{stop(1, 'metal-mid')}
          </linearGradient>
        </defs>
        {/* bayangan tipis tanpa filter */}
        <g transform="translate(1 2.5)" fill="#000" opacity=".2"><path d={TAIL_L} /><path d={TAIL_R} /></g>
        <path d={TAIL_R} fill="url(#ribbon-tail)" />
        <path d={TAIL_L} fill="url(#ribbon-tail)" />
        <path d={BAND} fill="url(#ribbon-band)" />
        {/* jahitan tepi */}
        <g fill="none" strokeWidth=".6" strokeOpacity=".55" style={{ stroke: 'var(--metal-dark)' }}>
          <path d="M27 18.4 V57.6 M45 18.4 V57.6" />
          <path d="M29.5 50 C27 63 18 72 14 87.6" />
          <path d="M42.5 50 C46 63 56 74 57.6 92" />
        </g>
      </svg>
      <WaxSeal className="ribbon-seal" />
    </div>
  );
}
