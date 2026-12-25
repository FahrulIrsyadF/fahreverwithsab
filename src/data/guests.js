export const GUEST_LIST = [
  "Budi Santoso",
  "Siti Aminah",
  "Ahmad Fauzi",
  "Rina Kartika",
  "Fahrul & Partner",
  "Fahrul and Partner",
  "Fahrul",
  "Dimas Pratama",
  "Anisa Rahmawati",
  "Bapak Hendra & Keluarga"
];

/**
 * Bentuk baku nama untuk dibandingkan: beda huruf besar, spasi, dan tanda baca diabaikan;
 * "&", "and", dan "dan" dianggap sama. "Bapak Hendra & Keluarga" = "bapak  hendra dan keluarga."
 */
const nameKey = (name) =>
  name
    .normalize('NFKC')
    .toLowerCase()
    .replace(/&/g, ' dan ')
    // per kata, TANPA lookbehind `(?<!…)`: Safari iOS < 16.4 tidak mengenalnya → seluruh halaman kosong
    .replace(/[\p{L}\p{N}]+/gu, (word) => (word === 'and' ? 'dan' : word))
    .replace(/[^\p{L}\p{N}]/gu, '');

/** Nama resmi di GUEST_LIST yang cocok dengan `name`, atau null. */
export function validateGuest(name) {
  const key = nameKey(name || '');
  return (key && GUEST_LIST.find((g) => nameKey(g) === key)) || null;
}

/**
 * Nama tamu dari URL (`?to=`). Link yang diketik manual sering memuat "&" mentah
 * (`?to=Bapak+Hendra+&+Keluarga`), yang oleh browser dipotong jadi "Bapak Hendra". Potongan tanpa "="
 * tepat setelah `to` adalah sambungan namanya → digabungkan lagi.
 */
export function guestFromUrl(search) {
  const parts = search.replace(/^\?/, '').split('&');
  const i = parts.findIndex((p) => p.startsWith('to='));
  if (i < 0) return null;
  let raw = parts[i];
  for (let j = i + 1; j < parts.length && parts[j] && !parts[j].includes('='); j++) raw += `%26${parts[j]}`;
  return validateGuest(new URLSearchParams(raw).get('to'));
}
