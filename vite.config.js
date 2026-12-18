import { defineConfig } from 'vite';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

// El menú y la carta se escriben en src/data/carta.json y se convierten en HTML al compilar,
// así el contenido queda en la página (Google lo lee) y se edita sin tocar el diseño.
const esc = (s = '') => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-');

function cartaPlugin() {
  const file = resolve(__dirname, 'src/data/carta.json');
  const watched = [file, resolve(__dirname, 'src/brand/margen-logo.svg')];
  return {
    name: 'margen-carta',
    configureServer(server) {
      server.watcher.add(watched);
      server.watcher.on('change', (f) => { if (watched.includes(f)) server.ws.send({ type: 'full-reload' }); });
    },
    transformIndexHtml(html) {
      const d = JSON.parse(readFileSync(file, 'utf8'));
      const L = d.local;
      const logo = readFileSync(resolve(__dirname, 'src/brand/margen-logo.svg'), 'utf8')
        .replace('<svg ', '<svg class="logo-svg" role="img" aria-label="Margen" ');
      const price = (p) => (p ? `<span class="dish__price">${esc(p)}</span>` : '');

      // una lista de secciones con pestañas (sirve para el menú y para los vinos)
      // fold = true: cada tipo es un desplegable (los vinos, que si no ocupan varias pantallas en el celular)
      const block = (key, groups, fold = false) => {
        const body = groups.map((s) => (fold ? `
        <details class="carta__group carta__fold reveal" id="${key}-${slug(s.seccion)}">
          <summary class="carta__group-title">${esc(s.seccion)} <small>${s.platos.length}</small></summary>` : `
        <section class="carta__group reveal" id="${key}-${slug(s.seccion)}" aria-labelledby="h-${key}-${slug(s.seccion)}">
          <h3 class="carta__group-title" id="h-${key}-${slug(s.seccion)}">${esc(s.seccion)}</h3>`) + `
          <ul class="carta__list">
            ${s.platos.map((p) => `
            <li class="dish">
              <div class="dish__row"><span class="dish__name">${esc(p.nombre)}</span><span class="dish__dots" aria-hidden="true"></span>${price(p.precio)}</div>
              ${p.detalle ? `<p class="dish__detail">${esc(p.detalle)}</p>` : ''}
            </li>`).join('')}
          </ul>
        ${fold ? '</details>' : '</section>'}`).join('');
        return { body };
      };
      const menu = block('m', d.menu);
      const vinos = block('v', d.vinos, true);

      const S = d.sitio || {};
      // texto con links: [texto](https://...) o [texto](tel:...)
      const md = (t) => esc(t).replace(/\[([^\]]+)\]\(((?:https?:|tel:|mailto:)[^)\s]+)\)/g, (_, txt, url) =>
        `<a href="${url}"${url.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}>${txt}</a>`);

      const galDir = resolve(__dirname, 'public/galeria');
      const fotos = existsSync(galDir) ? readdirSync(galDir).filter((f) => /\.(jpe?g|png|webp|avif)$/i.test(f)).sort() : [];
      const altDe = (f) => f.replace(/\.[a-z]+$/i, '').replace(/^\d+[-_ ]*/, '').replace(/[-_]+/g, ' ');

      // secciones del sitio: botones debajo del logo y barra fija al scrollear (Galería solo si hay fotos)
      const SECCIONES = [['menu', 'Menú'], ['nosotros', 'Nosotros'], fotos.length && ['galeria', 'Galería'], ['contacto', 'Contacto'], ['faq', 'FAQ'], ['reservas', 'Reservas']].filter(Boolean);
      const nav = SECCIONES.map(([id, t]) => `<a class="chip" href="#${id}">${t}</a>`).join('');
      // categorías de la carta (segunda fila de la barra, solo dentro del menú)
      const chips = (key, groups) => groups.map((s) => `<a class="chip" href="#${key}-${slug(s.seccion)}">${esc(s.seccion)}</a>`).join('');
      const barra = `${chips('m', d.menu)}<span class="catbar__sep" aria-hidden="true"></span><a class="catbar__label" href="#vinos">Vinos</a>${chips('v', d.vinos)}`;

      const nosotros = (S.nosotros || []).map((t) => `<p>${md(t)}</p>`).join('');
      const faq = (S.faq || []).map(([q, a]) => `<details class="faq__item"><summary>${esc(q)}</summary><p>${md(a)}</p></details>`).join('');

      const galeria = fotos.length ? `
  <section class="panel" id="galeria" aria-labelledby="galeria-title">
    <header class="panel__head reveal"><p class="panel__num">03</p><h2 class="panel__title" id="galeria-title">Galería</h2></header>
    <div class="gallery reveal">${fotos.map((f) => `<img src="/galeria/${encodeURI(f)}" alt="${esc(altDe(f))}" loading="lazy">`).join('')}</div>
  </section>` : '';

      const tel = L.telefono_intl ? `tel:${L.telefono_intl}` : '';
      const reservarBtns = [
        L.reservas && `<a class="chip chip--solid chip--big" href="${esc(L.reservas)}" target="_blank" rel="noopener" data-track="reservar">Reservar mesa</a>`,
        `<a class="chip" href="${esc(L.instagram)}" target="_blank" rel="noopener" data-track="instagram">Instagram</a>`,
        tel && `<a class="chip" href="${esc(tel)}" data-track="telefono">Llamar ${esc(L.telefono)}</a>`,
      ].filter(Boolean).join('');
      const contactoExtra = [
        L.telefono && `<div><h3 class="visit__label">Teléfono</h3><p class="visit__text"><a href="${esc(tel)}" data-track="telefono">${esc(L.telefono)}</a></p></div>`,
        L.email && `<div><h3 class="visit__label">Email</h3><p class="visit__text"><a href="mailto:${esc(L.email)}">${esc(L.email)}</a></p></div>`,
      ].filter(Boolean).join('');
      const horarios = L.horarios.length
        ? `<div><h3 class="visit__label">Horarios</h3><ul class="visit__hours">${L.horarios.map(([d1, h]) => `<li><span>${esc(d1)}</span><span>${esc(h)}</span></li>`).join('')}</ul></div>`
        : '';
      const mapEmbed = `https://www.google.com/maps?q=${L.lat},${L.lng}&z=16&output=embed`;

      return html
        .replaceAll('{{logo}}', logo)
        .replaceAll('{{direccion}}', esc(L.direccion))
        .replaceAll('{{mapa}}', esc(L.mapa))
        .replaceAll('{{mapa_embed}}', esc(mapEmbed))
        .replaceAll('{{instagram}}', esc(L.instagram))
        .replaceAll('{{instagram_usuario}}', esc(L.instagram_usuario))
        .replaceAll('{{nav}}', nav)
        .replace('{{barra}}', barra)
        .replace('{{nosotros}}', nosotros)
        .replace('{{faq}}', faq)
        .replace('{{galeria}}', galeria)
        .replace('{{reservar}}', reservarBtns)
        .replace('{{contacto_extra}}', contactoExtra)
        .replace('{{menu}}', menu.body)
        .replace('{{vinos}}', vinos.body)
        .replaceAll('{{horarios}}', horarios)
        .replaceAll('{{reservas_url}}', esc(L.reservas || '#reservas'))
        .replaceAll('{{direccion_corta}}', esc(L.direccion_corta || L.direccion))
        .replaceAll('{{horario_corto}}', esc(L.horario_corto || ''))
        .replaceAll('{{telefono}}', esc(L.telefono || ''))
        .replaceAll('{{tel}}', esc(tel));
    },
  };
}

export default defineConfig({
  plugins: [cartaPlugin()],
  build: { target: 'es2020' },
  server: { port: 5180 },
  preview: { port: 5180 },
});
