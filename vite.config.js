import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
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

      // botones de categorías: debajo del logo y en la barra fija que aparece al scrollear
      const chips = (key, groups) => groups.map((s) => `<a class="chip" href="#${key}-${slug(s.seccion)}">${esc(s.seccion)}</a>`).join('');
      const indice = `
        <div class="hero__row"><a class="hero__label" href="#menu">Menú</a><div class="hero__chips">${chips('m', d.menu)}</div></div>
        <div class="hero__row"><a class="hero__label" href="#vinos">Vinos</a><div class="hero__chips">${chips('v', d.vinos)}</div></div>`;
      const barra = `<a class="catbar__label" href="#menu">Menú</a>${chips('m', d.menu)}<span class="catbar__sep" aria-hidden="true"></span><a class="catbar__label" href="#vinos">Vinos</a>${chips('v', d.vinos)}`;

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
        .replace('{{indice}}', indice)
        .replace('{{barra}}', barra)
        .replace('{{menu}}', menu.body)
        .replace('{{vinos}}', vinos.body)
        .replace('{{horarios}}', horarios)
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
