/**
 * Menandai elemen yang sedang / hampir terlihat dengan kelas `is-near`, agar animasi CSS tanpa henti
 * (goyang mawar, putaran piringan) hanya berjalan di sekitar layar. Di luar layar animasi itu tetap
 * menambah lapisan GPU yang ikut dihitung tiap frame scroll.
 */
let io = null;

export function watchNear(el) {
  if (!el) return undefined;
  io ||= new IntersectionObserver((entries) => {
    entries.forEach((e) => e.target.classList.toggle('is-near', e.isIntersecting));
  }, { rootMargin: '80px 0px' });
  io.observe(el);
  return () => io.unobserve(el);
}
