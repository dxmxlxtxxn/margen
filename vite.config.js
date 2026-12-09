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
      const block = (key, groups) => {
                const body = groups.map((s) => `
        <section class="carta__group reveal" id="${key}-${slug(s.seccion)}" aria-labelledby="h-${key}-${slug(s.seccion)}">
          <h3 class="carta__group-title" id="h-${key}-${slug(s.seccion)}">${esc(s.seccion)}</h3>
          <ul class="carta__list">
            ${s.platos.map((p) => `
            <li class="dish">
              <div class="dish__row"><span class="dish__name">${esc(p.nombre)}</span><span class="dish__dots" aria-hidden="true"></span>${price(p.precio)}</div>
              ${p.detalle ? `<p class="dish__detail">${esc(p.detalle)}</p>` : ''}
            </li>`).join('')}
          </ul>
        </section>`).join('');
        return { body };
      };
      const menu = block('m', d.menu);
      const vinos = block('v', d.vinos);

      // secciones del sitio: botones debajo del logo y barra fija al scrollear
      const SECCIONES = [['menu', 'Menú'], ['nosotros', 'Nosotros'], ['galeria', 'Galería'], ['contacto', 'Contacto'], ['faq', 'FAQ'], ['reservas', 'Reservas']];
      const nav = SECCIONES.map(([id, t]) => `<a class="chip" href="#${id}">${t}</a>`).join('');
      // categorías de la carta (segunda fila de la barra, solo dentro del menú)
      const chips = (key, groups) => groups.map((s) => `<a class="chip" href="#${key}-${slug(s.seccion)}">${esc(s.seccion)}</a>`).join('');
      const barra = `${chips('m', d.menu)}<span class="catbar__sep" aria-hidden="true"></span><a class="catbar__label" href="#vinos">Vinos</a>${chips('v', d.vinos)}`;

      const S = d.sitio || {};
      const nosotros = (S.nosotros || []).map((t) => `<p>${esc(t)}</p>`).join('')
        + (S.valores?.length ? `<ul class="values">${S.valores.map(([t, x]) => `<li><h3>${esc(t)}</h3><p>${esc(x)}</p></li>`).join('')}</ul>` : '');
      const faq = (S.faq || []).map(([q, a]) => `<details class="faq__item"><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('');

      const galDir = resolve(__dirname, 'public/galeria');
      const fotos = existsSync(galDir) ? readdirSync(galDir).filter((f) => /\.(jpe?g|png|webp|avif)$/i.test(f)).sort() : [];
      const galeria = (fotos.length
        ? `<div class="gallery">${fotos.map((f) => `<img src="/galeria/${encodeURI(f)}" alt="" loading="lazy">`).join('')}</div>`
        : '')
        + `<p class="gallery__more"><a class="chip" href="${esc(L.instagram)}" target="_blank" rel="noopener">Más fotos en ${esc(L.instagram_usuario)} ↗</a></p>`;

      const wa = L.whatsapp ? `https://wa.me/${L.whatsapp.replace(/\D/g, '')}` : '';
      const reservarBtns = [
        L.reservas && `<a class="chip chip--solid" href="${esc(L.reservas)}" target="_blank" rel="noopener">Reservar online</a>`,
        wa && `<a class="chip" href="${esc(wa)}" target="_blank" rel="noopener">Reservar por WhatsApp</a>`,
        `<a class="chip${L.reservas || wa ? '' : ' chip--solid'}" href="${esc(L.instagram)}" target="_blank" rel="noopener">Escribinos en Instagram</a>`,
      ].filter(Boolean).join('');
      const contactoExtra = [
        L.telefono && `<div><h3 class="visit__label">Teléfono</h3><p class="visit__text"><a href="tel:${esc(L.telefono.replace(/\s/g, ''))}">${esc(L.telefono)}</a></p></div>`,
        L.email && `<div><h3 class="visit__label">Email</h3><p class="visit__text"><a href="mailto:${esc(L.email)}">${esc(L.email)}</a></p></div>`,
      ].filter(Boolean).join('');
      const horarios = L.horarios.length
        ? `<div><h3 class="visit__label">Horarios</h3><ul class="visit__hours">${L.horarios.map(([d1, h]) => `<li><span>${esc(d1)}</span><span>${esc(h)}</span></li>`).join('')}</ul></div>`
        : '';
      const reservas = L.reservas
        ? `<a class="btn btn--ghost" href="${esc(L.reservas)}" target="_blank" rel="noopener">Reservar</a>`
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
        .replaceAll('{{reservas}}', reservas);
    },
  };
}

export default defineConfig({
  plugins: [cartaPlugin()],
  build: { target: 'es2020' },
  server: { port: 5180 },
  preview: { port: 5180 },
});
