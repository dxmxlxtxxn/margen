import '@fontsource/anton';
import '@fontsource/questrial';
import './styles.css';
import Lenis from 'lenis';
import { tilt, initTilt } from './js/tilt.js';

const html = document.documentElement;
html.classList.add('ready'); // apaga el seguro de CSS para conexiones lentas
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
const goTo = (target) => {
  const el = typeof target === 'string' ? document.querySelector(target) : target;
  if (!el) return;
  if (el.tagName === 'DETAILS') el.open = true; // un tipo de vino plegado se abre al ir a él
  // el espacio para la barra fija lo da scroll-margin-top en el CSS (Lenis lo respeta)
  if (lenis) lenis.scrollTo(el, { duration: 1.4 });
  else el.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' });
};
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a || a.getAttribute('href').length < 2) return;
  e.preventDefault();
  goTo(a.getAttribute('href'));
  history.replaceState(null, '', a.getAttribute('href'));
});

// vinos: en la compu se ven abiertos; en el celular quedan plegados por tipo
if (matchMedia('(min-width: 860px)').matches) document.querySelectorAll('.carta__fold').forEach((f) => { f.open = true; });

// medición de toques en Reservar, teléfono e Instagram (se activa cuando se instale Google Analytics)
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-track]');
  if (t && typeof window.gtag === 'function') window.gtag('event', `click_${t.dataset.track}`, { link_url: t.href });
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
  const timer = setTimeout(hide, isTouch ? 1400 : 2200); // el texto ya está en la página; el telón es corto
  curtain.addEventListener('click', () => { clearTimeout(timer); hide(); }, { once: true });
}

/* ---------- aparición de los bloques al entrar en pantalla ---------- */
const io = new IntersectionObserver((entries) => {
  entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); } });
}, { rootMargin: '0px 0px -8% 0px' });
document.querySelectorAll('.reveal').forEach((el) => io.observe(el));

/* ---------- barra de categorías: marcar la sección visible ---------- */
const track = document.querySelector('.catbar__track');
const chips = [...document.querySelectorAll('.catbar .chip')];
const groups = [...document.querySelectorAll('.carta__group')];
const navChips = [...document.querySelectorAll('.sitebar__track .chip')];
const sections = navChips.map((c) => document.querySelector(c.getAttribute('href'))).filter(Boolean);
const carta = [document.getElementById('menu'), document.getElementById('vinos')];
let activeId = '';
let activeSec = '';
// la sección/categoría activa es la última cuyo comienzo ya pasó por debajo de la barra
function spy() {
  const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
  const sec = atEnd ? sections.at(-1).id : sections.reduce((acc, el) => (el.getBoundingClientRect().top <= 200 ? el.id : acc), '');
  const inCarta = carta[0].getBoundingClientRect().top <= 160 && carta[1].getBoundingClientRect().bottom > 160;
  html.classList.toggle('in-carta', inCarta);
  if (sec !== activeSec) {
    activeSec = sec;
    navChips.forEach((c) => c.classList.toggle('is-active', c.getAttribute('href') === `#${sec}` || (sec === 'vinos' && c.getAttribute('href') === '#menu')));
  }
  let id = '';
  for (const g of groups) { if (g.getBoundingClientRect().top <= 140) id = g.id; else break; }
  if (id === activeId) return;
  activeId = id;
  chips.forEach((c) => {
    const on = c.getAttribute('href') === `#${id}`;
    c.classList.toggle('is-active', on);
    // en el celular la barra se desliza sola hasta la categoría activa
    if (on && track.scrollWidth > track.clientWidth) {
      track.scrollTo({ left: c.offsetLeft - track.clientWidth / 2 + c.offsetWidth / 2, behavior: 'smooth' });
    }
  });
}
addEventListener('scroll', spy, { passive: true });
spy();

// la barra de categorías y el botón «Volver arriba» aparecen al salir del inicio
const hero = document.querySelector('.hero');
new IntersectionObserver(([en]) => html.classList.toggle('scrolled', !en.isIntersecting), { rootMargin: '-40% 0px 0px 0px' }).observe(hero);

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
