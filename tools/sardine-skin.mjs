// Arma la piel de las sardinas a partir del grabado de dominio público "Sardinops sagax" (Wikimedia Commons):
// estira el cuerpo del dibujo al perfil 3D del pez (u: cola→cabeza, v: vientre→lomo) y lo colorea.
import sharp from 'sharp';
const SRC = '3d-src/wikimedia/sardinops_sagax.jpg';
const { data, info } = await sharp(SRC).greyscale().raw().toBuffer({ resolveWithObject: true });
const W = info.width, H = info.height;
const px = (x, y) => data[Math.min(H - 1, Math.max(0, Math.round(y))) * W + Math.min(W - 1, Math.max(0, Math.round(x)))];
// contorno del cuerpo en el grabado (x, arriba, abajo)
const ENV = [[60, 203, 214], [100, 170, 240], [150, 150, 262], [250, 136, 282], [380, 126, 292], [500, 132, 288], [650, 158, 252], [760, 178, 228], [795, 186, 220]];
const env = (x) => {
  for (let i = 1; i < ENV.length; i++) if (x <= ENV[i][0]) {
    const [x0, t0, b0] = ENV[i - 1], [x1, t1, b1] = ENV[i], k = (x - x0) / (x1 - x0);
    return [t0 + (t1 - t0) * k, b0 + (b1 - b0) * k];
  }
  return [ENV.at(-1)[1], ENV.at(-1)[2]];
};
const OW = 1024, OH = 256;
const out = Buffer.alloc(OW * OH * 3);
const back = [24, 50, 62], silver = [208, 216, 218], blue = [30, 64, 82];
for (let r = 0; r < OH; r++) for (let c = 0; c < OW; c++) {
  const t = c / (OW - 1), v = 1 - r / (OH - 1);
  const f = Math.pow(t, 0.8) * Math.pow(1 - t, 0.62) / 0.377;
  const prof = (0.1 + 0.9 * f) / 2;
  const ext = Math.max(-1, Math.min(1, (v - 0.5) / Math.max(prof, 0.02)));
  const x = 795 - t * 735;
  const [top, bot] = env(x);
  const y = (top + bot) / 2 - ext * (bot - top) / 2 * 0.96;
  const L = Math.pow(px(x, y) / 255, 0.95);
  const o = (r * OW + c) * 3;
  // lomo azul oscuro → flancos plateados → vientre blanco
  const up = Math.min(1, Math.max(0, (ext - 0.05) / 0.75));
  const upS = up * up * (3 - 2 * up);
  for (let k = 0; k < 3; k++) {
    let col = back[k] + (silver[k] - back[k]) * L;
    col = col + (blue[k] * (0.35 + L * 0.5) - col) * upS * 0.92;
    if (ext < -0.3) col = col + (236 - col) * Math.min(1, (-ext - 0.3) * 0.8) * L;
    out[o + k] = Math.max(0, Math.min(255, col));
  }
}
await sharp(out, { raw: { width: OW, height: OH, channels: 3 } }).webp({ quality: 86 }).toFile('public/textures/sardine_skin.webp');
console.log('ok');
