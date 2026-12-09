// Optimiza los modelos reales descargados (CC0) para la web: menos triángulos, texturas 512 webp,
// origen en la base, tamaño normalizado (lado mayor = 1) y compresión meshopt.
// Uso: node tools/optimize-models.mjs
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, flatten, join, weld, simplify, prune, quantize, reorder, center, textureCompress, getBounds, transformMesh } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';
import draco3d from 'draco3dgltf';
import sharp from 'sharp';
import { statSync } from 'node:fs';

const MODELS = [
  // [entrada, salida, triángulos objetivo]
  ['3d-src/smithsonian/Madrepora_teres.glb', 'coral-madrepora', 14000],
  ['3d-src/smithsonian/Pocillopora_damicornis.glb', 'coral-pocillopora', 14000],
  ['3d-src/smithsonian/Turbinaria_heronensis.glb', 'coral-turbinaria', 12000],
  ['3d-src/smithsonian/Madracis_auretenra.glb', 'coral-madracis', 12000],
  ['3d-src/polyhaven/lambis_shell/lambis_shell.gltf', 'shell-lambis', 6000],
  ['3d-src/polyhaven/seadogs_compass/seadogs_compass.gltf', 'compass', 8000],
  ['3d-src/polyhaven/coast_rocks_05/coast_rocks_05.gltf', 'rock-reef', 16000],
  ['3d-src/smithsonian/Balanus_amphitrite_niveus.glb', 'barnacle', 700],
  ['3d-src/smithsonian/Lactophrys_bicaudalis.glb', 'fish-trunkfish', 5000],
  ['3d-src/smithsonian/Diodon_hystrix.glb', 'fish-porcupine', 5000],
  // naufragio: solo el casco (sin velas ni jarcias)
  ['3d-src/polyhaven/dutch_ship_large_02/dutch_ship_large_02.gltf', 'wreck', 22000, /sail|rigging/i],
];
const ONLY = process.argv[2];

await MeshoptSimplifier.ready;
await MeshoptEncoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    'draco3d.decoder': await draco3d.createDecoderModule(),
    'meshopt.encoder': MeshoptEncoder,
  });

const tris = (root) => root.listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + (p.getIndices() ? p.getIndices().getCount() / 3 : 0), 0), 0);

for (const [src, name, target, drop] of MODELS) {
  if (ONLY && !name.includes(ONLY)) continue;
  const doc = await io.read(src);
  const root = doc.getRoot();
  if (drop) root.listMeshes().forEach((m) => m.listPrimitives().forEach((p) => {
    if (drop.test(p.getMaterial()?.getName() || '')) p.dispose();
  }));
  root.listAnimations().forEach((a) => a.dispose());
  doc.getRoot().listExtensionsUsed().filter((e) => e.extensionName === 'KHR_draco_mesh_compression').forEach((e) => e.dispose());
  const before = tris(root);
  await doc.transform(dedup(), flatten(), join({ keepNamed: false }), weld());
  const ratio = Math.min(1, target / tris(root));
  await doc.transform(
    simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.02 }),
    center({ pivot: 'below' }),
  );
  // tamaño normalizado: el lado mayor mide 1 (la escala real se pone en la escena)
  const scene = root.listScenes()[0];
  const b = getBounds(scene);
  const size = Math.max(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]);
  scene.listChildren().forEach((n) => { n.setScale(n.getScale().map((s) => s / size)); n.setTranslation(n.getTranslation().map((t) => t / size)); });
  await doc.transform(
    flatten(),
    prune(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: name === 'wreck' ? [1024, 1024] : name === 'barnacle' ? [256, 256] : [512, 512], quality: 82 }),
    reorder({ encoder: MeshoptEncoder }),
    quantize(),
  );
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  const out = `public/models/${name}.glb`;
  await io.write(out, doc);
  console.log(name.padEnd(18), before.toLocaleString().padStart(9), '→', tris(root).toLocaleString().padStart(7), 'tris ·', (statSync(out).size / 1024).toFixed(0), 'KB');
}
