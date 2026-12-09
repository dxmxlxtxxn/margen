import '@fontsource/anton';
import '@fontsource/questrial';
import './styles.css';
import Lenis from 'lenis';
import { tilt, initTilt } from './js/tilt.js';

const html = document.documentElement;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const isTouch = matchMedia('(hover: none) and (pointer: coarse)').matches;

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

/* ---------- scroll suave con inercia ---------- */
const lenis = reducedMotion ? null : new Lenis({ lerp: 0.08, wheelMultiplier: 0.9, touchMultiplier: 1.3 });
const headerH = () => document.querySelector('.site-header').offsetHeight;
const goTo = (target) => {
  const el = typeof target === 'string' ? document.querySelector(target) : target;
  if (!el) return;
  if (lenis) lenis.scrollTo(el, { offset: el.id === 'inicio' ? 0 : -headerH() + 1, duration: 1.6 });
  else el.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' });
};
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a || a.getAttribute('href').length < 2) return;
  e.preventDefault();
  closeOverlay();
  goTo(a.getAttribute('href'));
  history.replaceState(null, '', a.getAttribute('href'));
});

/* ---------- telón de entrada ---------- */
// El logo y el pescado del telón se ubican exactamente sobre los de la portada; al terminar
// solo se desvanece el fondo oscuro, así se funden con el inicio sin saltos.
if (html.classList.contains('curtain-intro')) {
  try { sessionStorage.setItem('margen-intro', '1'); } catch {}
  lenis?.stop();
  const curtain = document.querySelector('.curtain');
  const pairs = [
    [curtain.querySelector('.curtain__word'), document.querySelector('.hero__title')],
    [curtain.querySelector('.curtain__fish'), document.querySelector('.hero__fish')],
  ];
  // los de la portada quedan en su posición final, sin animación de entrada
  pairs.forEach(([, target]) => target.classList.add('is-in', 'no-reveal'));
  const place = () => {
    pairs.forEach(([el, target]) => {
      const r = target.getBoundingClientRect();
      Object.assign(el.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px` });
    });
    curtain.classList.add('is-placed');
  };
  place();
  addEventListener('resize', place);
  document.fonts?.ready.then(place);
  const hide = () => {
    place();
    html.classList.add('curtain-out');
    lenis?.start();
    setTimeout(() => {
      html.classList.remove('curtain-intro', 'curtain-out');
      removeEventListener('resize', place);
    }, 1150);
  };
  const timer = setTimeout(hide, 2700);
  curtain.addEventListener('click', () => { clearTimeout(timer); hide(); }, { once: true });
}

/* ---------- menú a pantalla completa (celular) ---------- */
const menuBtn = document.querySelector('.site-header__menu');
const overlay = document.getElementById('overlay');
const overlayLinks = [...overlay.querySelectorAll('a')];
function setOverlay(open) {
  html.classList.toggle('overlay-open', open);
  menuBtn.setAttribute('aria-expanded', String(open));
  menuBtn.setAttribute('aria-label', open ? 'Cerrar menú' : 'Abrir menú');
  overlay.setAttribute('aria-hidden', String(!open));
  overlayLinks.forEach((a) => (a.tabIndex = open ? 0 : -1));
  open ? lenis?.stop() : lenis?.start();
}
function closeOverlay() { if (html.classList.contains('overlay-open')) setOverlay(false); }
menuBtn.addEventListener('click', () => setOverlay(!html.classList.contains('overlay-open')));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeOverlay(); });

/* ---------- aparición de los bloques al entrar en pantalla ---------- */
const io = new IntersectionObserver((entries) => {
  entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); } });
}, { rootMargin: '0px 0px -8% 0px' });
document.querySelectorAll('.reveal').forEach((el) => io.observe(el));

/* ---------- pestañas de la carta: marcar la sección visible ---------- */
const tabs = [...document.querySelectorAll('.carta__tab')];
const tabIO = new IntersectionObserver((entries) => {
  entries.forEach((en) => {
    if (!en.isIntersecting) return;
    tabs.forEach((t) => t.classList.toggle('is-active', t.getAttribute('href') === `#${en.target.id}`));
  });
}, { rootMargin: '-45% 0px -50% 0px' });
document.querySelectorAll('.carta__group').forEach((g) => tabIO.observe(g));

// el header se oscurece al salir del inicio
const hero = document.querySelector('.hero');
new IntersectionObserver(([en]) => html.classList.toggle('scrolled', !en.isIntersecting), { rootMargin: '-80px 0px 0px 0px' }).observe(hero);

/* ---------- fondo 3D ---------- */
let sea = null;
let maxScroll = 1;
const measure = () => { maxScroll = Math.max(1, document.documentElement.scrollHeight - innerHeight); };

if (hasWebGL() && !reducedMotion) {
  import('./js/deepsea.js')
    .then(({ createDeepSea }) => {
      sea = createDeepSea({ lowPower: isTouch || (navigator.deviceMemory || 8) <= 4 });
      html.classList.add('has-gl');
      if (isTouch) initTilt();
    })
    .catch((err) => console.error('[margen] 3D no disponible, se usa el fondo fijo', err));
}

let resizeTimer;
addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { measure(); sea?.resize(innerWidth, innerHeight); lenis?.resize(); }, 150);
});
document.fonts?.ready.then(measure);
addEventListener('load', measure);
measure();

const t0 = performance.now();
let n = 0;
let progress = 0;
function frame(now) {
  n++;
  lenis?.raf(now);
  if (sea && !document.hidden) {
    const target = (lenis ? lenis.scroll : scrollY) / maxScroll;
    progress += (target - progress) * 0.06; // el ROV acompaña el scroll con algo de inercia
    if (tilt.active) sea.setPointer(tilt.x, tilt.y);
    sea.update((now - t0) / 1000, progress);
    // en celulares alcanza con ~30 fps para el fondo
    if (!isTouch || n % 2 === 0) sea.render();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
