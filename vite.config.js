import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// El menú y la carta se escriben en src/data/carta.json y se convierten en HTML al compilar,
// así el contenido queda en la página (Google lo lee) y se edita sin tocar el diseño.
const esc = (s = '') => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-');

function cartaPlugin() {
  const file = resolve(__dirname, 'src/data/carta.json');
  return {
    name: 'margen-carta',
    configureServer(server) {
      server.watcher.add(file);
      server.watcher.on('change', (f) => { if (f === file) server.ws.send({ type: 'full-reload' }); });
    },
    transformIndexHtml(html) {
      const d = JSON.parse(readFileSync(file, 'utf8'));
      const L = d.local;
      const price = (p) => (p ? `<span class="dish__price">${esc(p)}</span>` : '');

      const menu = d.menu.pasos.map((p, i) => `
        <li class="course reveal" style="--i:${i}">
          <span class="course__step">0${i + 1} — ${esc(p.paso)}</span>
          <h3 class="course__dish">${esc(p.plato)}</h3>
          ${p.detalle ? `<p class="course__detail">${esc(p.detalle)}</p>` : ''}
        </li>`).join('');

      const tabs = d.carta.map((s) => `<a class="carta__tab" href="#c-${slug(s.seccion)}">${esc(s.seccion)}</a>`).join('');
      const carta = d.carta.map((s) => `
        <section class="carta__group reveal" id="c-${slug(s.seccion)}" aria-labelledby="h-${slug(s.seccion)}">
          <h3 class="carta__group-title" id="h-${slug(s.seccion)}">${esc(s.seccion)}</h3>
          <ul class="carta__list">
            ${s.platos.map((p) => `
            <li class="dish">
              <div class="dish__row"><span class="dish__name">${esc(p.nombre)}</span><span class="dish__dots" aria-hidden="true"></span>${price(p.precio)}</div>
              ${p.detalle ? `<p class="dish__detail">${esc(p.detalle)}</p>` : ''}
            </li>`).join('')}
          </ul>
        </section>`).join('');

      const horarios = L.horarios.map(([d1, h]) => `<li><span>${esc(d1)}</span><span>${esc(h)}</span></li>`).join('');
      const reservas = L.reservas
        ? `<a class="btn btn--solid" href="${esc(L.reservas)}" target="_blank" rel="noopener">Reservar</a>`
        : '';

      return html
        .replaceAll('{{direccion}}', esc(L.direccion))
        .replaceAll('{{mapa}}', esc(L.mapa))
        .replaceAll('{{instagram}}', esc(L.instagram))
        .replace('{{menu_titulo}}', esc(d.menu.titulo))
        .replace('{{menu_descripcion}}', esc(d.menu.descripcion))
        .replace('{{menu_precio}}', d.menu.precio ? `<p class="menu__price">${esc(d.menu.precio)}</p>` : '')
        .replace('{{menu_pasos}}', menu)
        .replace('{{carta_tabs}}', tabs)
        .replace('{{carta}}', carta)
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
