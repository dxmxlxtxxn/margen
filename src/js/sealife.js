// Vida y objetos del fondo: botella con mensaje, ancla con cadena, estrellas de mar,
// corales de profundidad (ramificados, abanicos, cerebro, esponjas), rocas y peces.
// Todo procedural, sin modelos externos. Paleta apagada (a esa profundidad el agua se come el color)
// y una capa de sedimento sobre las caras que miran hacia arriba.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/* ---------- utilidades ---------- */

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

/** Une geometrías dejando solo posición + normal. */
function merge(geos) {
  const clean = geos.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal') n.deleteAttribute(k);
    return n;
  });
  const m = mergeGeometries(clean, false);
  m.computeBoundingSphere();
  return m;
}

function hash3(x, y, z) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
}
function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const l = (a, b, t) => a + (b - a) * t;
  const c = (i, j, k) => hash3(xi + i, yi + j, zi + k);
  return l(
    l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v),
    l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v),
    w,
  );
}
function fbm3(x, y, z, oct = 4) {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { s += noise3(x * f, y * f, z * f) * a; f *= 2.1; a *= 0.5; }
  return s;
}

const SILT = new THREE.Color('#a9a58f');

/** Sedimento: las caras que miran hacia arriba se cubren de un polvo arena. */
/** Tiempo compartido para la luz cáustica (lo avanza la escena). */
export const CAUSTIC_T = { value: 0 };

const CAUSTIC_GLSL = `
  float causticAt(vec2 p, float t) {
    p = mod(p, 6.28318) - 250.0;
    vec2 i = p; float c = 1.0; float inten = 0.005;
    for (int n = 0; n < 4; n++) {
      float tt = t * (1.0 - (3.5 / float(n + 1)));
      i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
      c += 1.0 / length(vec2(p.x / (sin(i.x + tt) / inten), p.y / (cos(i.y + tt) / inten)));
    }
    c /= 4.0;
    c = 1.17 - pow(c, 1.4);
    return pow(abs(c), 8.0);
  }`;

/** Sedimento sobre las caras que miran hacia arriba + luz cáustica que baila (la superficie del mar). */
export function silted(material, amount = 0.55, caustic = 1) {
  material.onBeforeCompile = (s) => {
    s.uniforms.uSilt = { value: SILT };
    s.uniforms.uSiltAmt = { value: amount };
    s.uniforms.uCausT = CAUSTIC_T;
    s.uniforms.uCaus = { value: caustic };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCausW;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 cWp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          cWp = instanceMatrix * cWp;
        #endif
        vCausW = (modelMatrix * cWp).xyz;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uSilt; uniform float uSiltAmt; uniform float uCausT; uniform float uCaus; varying vec3 vCausW;' + CAUSTIC_GLSL)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
        float upF = dot(normal, upV);
        float silt = smoothstep(0.35, 0.95, upF) * uSiltAmt;
        diffuseColor.rgb = mix(diffuseColor.rgb, uSilt, silt);
        float cz = causticAt(vCausW.xz * 0.9, uCausT) * 0.6 + causticAt(vCausW.xz * 1.7 + 3.0, uCausT * 1.3) * 0.4;
        diffuseColor.rgb *= 1.0 + min(cz, 1.6) * uCaus * smoothstep(-0.1, 0.8, upF) * 0.85;`);
  };
  material.customProgramCacheKey = () => 'silted-caustic';
  return material;
}

/* ---------- botella con mensaje ---------- */

/** Mugre del vidrio: esmerilado, manchas de óxido/algas y costras (canvas). */
function grimeTexture() {
  const W = 512, H = 256;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#b9c7b6'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 2600; i++) {
    const v = 150 + Math.random() * 90;
    g.fillStyle = `rgba(${v},${v + 8},${v - 6},${0.05 + Math.random() * 0.12})`;
    g.fillRect(Math.random() * W, Math.random() * H, 1 + Math.random() * 3, 1 + Math.random() * 3);
  }
  // película de algas y sedimento (más en la parte de abajo de la botella acostada)
  for (let i = 0; i < 260; i++) {
    const x = Math.random() * W, y = Math.random() * H;
    const r = 3 + Math.random() * 22;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    const col = Math.random() > 0.45 ? '86,92,48' : Math.random() > 0.5 ? '120,96,60' : '60,66,52';
    gr.addColorStop(0, `rgba(${col},${0.25 + Math.random() * 0.35})`); gr.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 6.28); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

const BARNACLE_MESHES = [];
/** Reemplaza los conitos provisorios por el percebe escaneado (Smithsonian), con su textura real. */
export function useBarnacleModel(model) {
  let src = null;
  model.traverse((o) => { if (o.isMesh && !src) src = o; });
  if (!src) return;
  // a Float32 (el escaneo viene cuantizado en Int16)
  const geo = src.geometry.clone();
  for (const k of Object.keys(geo.attributes)) {
    const a = geo.attributes[k];
    const f = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent(i, c);
    geo.setAttribute(k, new THREE.BufferAttribute(f, a.itemSize));
  }
  src.updateWorldMatrix(true, false);
  geo.applyMatrix4(src.matrixWorld);
  // apoyado por la base y con el lado mayor = 1 (el escaneo ya viene normalizado)
  geo.computeBoundingBox();
  geo.translate(0, -geo.boundingBox.min.y, 0);
  const mat = silted(src.material.clone(), 0.25, 0.6);
  mat.color.set('#cfc6b4');
  for (const mesh of BARNACLE_MESHES) {
    mesh.geometry.dispose();
    mesh.geometry = geo;
    mesh.material = mat;
    // el escaneo es más bajo que el cono: un poco más grande para que se lea
    const m = new THREE.Matrix4(), s = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Quaternion();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m); m.decompose(p, q, s);
      const k = Math.max(s.x, s.z) * 3.6;
      mesh.setMatrixAt(i, m.compose(p, q, s.set(k, k, k)));
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Percebes / costras: conitos instanciados sobre una superficie. */
function barnacles(points, size = 0.02, color = '#bdb7a6') {
  const geo = new THREE.ConeGeometry(1, 1.1, 9, 1, true);
  geo.translate(0, 0.45, 0);
  const mat = silted(new THREE.MeshStandardMaterial({ color, roughness: 0.95, side: THREE.DoubleSide }), 0.3, 0.6);
  const mesh = new THREE.InstancedMesh(geo, mat, points.length);
  BARNACLE_MESHES.push(mesh);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion();
  points.forEach(({ p, n }, i) => {
    q.setFromUnitVectors(UP, n);
    const k = size * (0.4 + Math.random() * 0.9);
    m.compose(p, q, V(k, k * (0.5 + Math.random() * 0.6), k));
    mesh.setMatrixAt(i, m);
  });
  return mesh;
}

/** Puntos al azar sobre una geometría (con su normal), del lado que mira a `side`. */
function surfacePoints(geo, count, side = null) {
  const pos = geo.attributes.position, nor = geo.attributes.normal, out = [];
  let guard = 0;
  while (out.length < count && guard++ < count * 40) {
    const i = Math.floor(Math.random() * pos.count);
    const n = V(nor.getX(i), nor.getY(i), nor.getZ(i)).normalize();
    if (side && n.dot(side) < 0.1) continue;
    out.push({ p: V(pos.getX(i), pos.getY(i), pos.getZ(i)), n });
  }
  return out;
}

export function messageBottle() {
  const g = new THREE.Group();
  const prof = [[0, 0], [0.075, 0], [0.082, 0.01], [0.082, 0.21], [0.07, 0.25], [0.032, 0.3], [0.026, 0.38], [0.031, 0.385], [0.031, 0.4], [0, 0.4]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  const glassGeo = new THREE.LatheGeometry(prof, 48);
  const grime = grimeTexture();
  // vidrio verde gastado: esmerilado por la arena, con mugre y algas pegadas
  const glass = new THREE.Mesh(glassGeo, new THREE.MeshStandardMaterial({
    color: '#6f9478', map: grime, roughness: 0.42, roughnessMap: grime, metalness: 0.05,
    transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.1,
  }));
  glass.renderOrder = 2;
  // arena que entró y quedó adentro, del lado de abajo
  const sand = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.2, 24, 1, false, Math.PI * 0.62, Math.PI * 0.76),
    new THREE.MeshStandardMaterial({ color: '#8f8a72', roughness: 1 }));
  sand.position.y = 0.11;
  const paper = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.19, 32), new THREE.MeshStandardMaterial({ color: '#c9b48a', roughness: 0.95, emissive: '#1c160c', emissiveIntensity: 0.25 }));
  paper.position.y = 0.13;
  paper.rotation.z = 0.08;
  const edge = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.19, 24, 1, true, 0, 1.2), new THREE.MeshStandardMaterial({ color: '#b39d74', roughness: 0.95, side: THREE.DoubleSide }));
  edge.position.copy(paper.position);
  edge.rotation.copy(paper.rotation);
  const string = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.004, 8, 32), new THREE.MeshStandardMaterial({ color: '#5e2a22', roughness: 0.8 }));
  string.position.y = 0.13;
  string.rotation.x = Math.PI / 2;
  const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.025, 0.05, 24), new THREE.MeshStandardMaterial({ color: '#5f4a36', roughness: 1 }));
  cork.position.y = 0.395;
  // percebes del lado de arriba (la botella está acostada: arriba = +x local)
  const crust = barnacles(surfacePoints(glassGeo, 26, V(1, 0, 0)).filter(({ p }) => p.y < 0.28), 0.011);
  g.add(sand, paper, edge, string, cork, crust, glass);
  const holder = new THREE.Group();
  g.rotation.z = Math.PI / 2;
  g.position.set(0.2, 0.06, 0);
  holder.add(g);
  holder.scale.setScalar(2.2);
  return holder;
}

/* ---------- ancla con cadena ---------- */

/** Tubo con radio que se afina a lo largo de la curva. */
function taperTube(curve, r0, r1, tubular = 40, radial = 14) {
  const geo = new THREE.TubeGeometry(curve, tubular, 1, radial, false);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const seg = Math.floor(i / (radial + 1));
    const t = seg / tubular;
    const c = curve.getPointAt(Math.min(1, t));
    const r = r0 + (r1 - r0) * t;
    p.setXYZ(i, c.x + (p.getX(i) - c.x) * r, c.y + (p.getY(i) - c.y) * r, c.z + (p.getZ(i) - c.z) * r);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Ancla almirantazgo grande de hierro forjado, oxidada y con percebes, con su cadena. */
export function anchorWithChain(iron) {
  const parts = [];
  // caña: hierro forjado que se afina hacia arriba
  const shank = new THREE.CylinderGeometry(0.075, 0.115, 2.25, 14, 6);
  shank.translate(0, 1.12, 0);
  parts.push(shank);
  // cruz (corona)
  const crown = new THREE.SphereGeometry(0.15, 20, 14);
  crown.scale(1.25, 1, 0.9);
  parts.push(crown);
  for (const sx of [-1, 1]) {
    // brazo curvo, grueso en la cruz y fino hacia la uña
    const arm = new THREE.CatmullRomCurve3([V(0, 0.02, 0), V(sx * 0.38, 0.03, 0), V(sx * 0.72, 0.22, 0), V(sx * 0.9, 0.55, 0), V(sx * 0.95, 0.82, 0)]);
    parts.push(taperTube(arm, 0.11, 0.05));
    // uña (pala): placa con forma de punta de lanza, perpendicular al plano de los brazos
    const sh = new THREE.Shape();
    sh.moveTo(0, -0.22); sh.quadraticCurveTo(0.2, -0.12, 0.17, 0.12); sh.lineTo(0, 0.34); sh.lineTo(-0.17, 0.12); sh.quadraticCurveTo(-0.2, -0.12, 0, -0.22);
    const palm = new THREE.ExtrudeGeometry(sh, { depth: 0.035, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2, curveSegments: 10 });
    palm.translate(0, 0, -0.0175);
    // la pala mira hacia adentro (hacia la caña), plana contra el brazo
    const tan = arm.getTangentAt(0.86).normalize();
    const inward = V(-sx, 0, 0).sub(tan.clone().multiplyScalar(-sx * tan.x)).normalize();
    const zAx = V(0, 0, 1);
    const xAx = zAx.clone().cross(tan).normalize();
    const basis = new THREE.Matrix4().makeBasis(zAx, tan, xAx);
    palm.applyMatrix4(basis);
    const at = arm.getPointAt(0.8).add(inward.multiplyScalar(0.05));
    palm.translate(at.x, at.y, at.z);
    parts.push(palm);
    // pico de la uña
    const bill = new THREE.ConeGeometry(0.05, 0.16, 12);
    const tip = arm.getPointAt(1), tTip = arm.getTangentAt(1);
    bill.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, tTip));
    bill.translate(tip.x + tTip.x * 0.06, tip.y + tTip.y * 0.06, tip.z);
    parts.push(bill);
  }
  // cepo: barra de hierro perpendicular a los brazos, con bochas en las puntas
  const stock = new THREE.CylinderGeometry(0.05, 0.05, 2.1, 14);
  stock.rotateX(Math.PI / 2);
  stock.translate(0, 2.0, 0);
  parts.push(stock);
  for (const sz of [-1, 1]) {
    const ball = new THREE.SphereGeometry(0.085, 16, 12);
    ball.translate(0, 2.0, sz * 1.05);
    parts.push(ball);
  }
  const collar = new THREE.CylinderGeometry(0.11, 0.11, 0.12, 14);
  collar.translate(0, 2.0, 0);
  parts.push(collar);
  // arganeo (argolla)
  const ring = new THREE.TorusGeometry(0.2, 0.04, 14, 40);
  ring.translate(0, 2.42, 0);
  parts.push(ring);

  const geo = merge(parts);
  const anchor = new THREE.Mesh(geo, iron);
  // acostada: un brazo clavado en la arena, el otro apuntando arriba, cepo apoyado
  anchor.rotation.set(-Math.PI / 2 + 0.1, 0, 0.95);
  anchor.position.y = 0.18;
  const crust = barnacles(surfacePoints(geo, 110), 0.05, '#7f7b6e');
  crust.rotation.copy(anchor.rotation);
  crust.position.copy(anchor.position);

  const g = new THREE.Group();
  g.add(anchor, crust);
  const linkGeo = new THREE.TorusGeometry(0.13, 0.032, 10, 24);
  linkGeo.scale(1.5, 1, 1);
  const links = 30;
  const chain = new THREE.InstancedMesh(linkGeo, iron, links);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  // la cadena sale del arganeo y se aleja serpenteando por la arena
  anchor.updateMatrix();
  const ringP = V(0, 2.42, 0).applyMatrix4(anchor.matrix);
  const crownP = V(0, 0, 0).applyMatrix4(anchor.matrix);
  let x = ringP.x, z = ringP.z, a = Math.atan2(ringP.z - crownP.z, ringP.x - crownP.x);
  for (let i = 0; i < links; i++) {
    a += Math.sin(i * 0.45) * 0.16;
    if (i > 0) { x += Math.cos(a) * 0.29; z += Math.sin(a) * 0.29; }
    q.setFromEuler(e.set(i % 2 ? Math.PI / 2 : 0.1, -a, 0, 'YXZ'));
    m.compose(V(x, Math.max(0.03, ringP.y - i * 0.06), z), q, V(1, 1, 1));
    chain.setMatrixAt(i, m);
  }
  g.add(chain);
  return g;
}

/* ---------- estrellas de mar ---------- */

export function starfishField(count, place, bump) {
  // brazos redondeados con curvas (nada de puntas rectas)
  const shape = new THREE.Shape();
  const arms = 5, R = 1, r = 0.3;
  for (let i = 0; i < arms; i++) {
    const a = (i / arms) * Math.PI * 2 + Math.PI / 2;
    const aPrev = a - Math.PI / arms, aNext = a + Math.PI / arms;
    const inner = (ang) => [Math.cos(ang) * r, Math.sin(ang) * r];
    if (i === 0) shape.moveTo(...inner(aPrev));
    const tip = [Math.cos(a) * R, Math.sin(a) * R];
    const side = 0.13;
    shape.quadraticCurveTo(Math.cos(a - 0.12) * R * 0.55, Math.sin(a - 0.12) * R * 0.55, tip[0] + Math.cos(a - Math.PI / 2) * side * 0.5, tip[1] + Math.sin(a - Math.PI / 2) * side * 0.5);
    shape.quadraticCurveTo(tip[0] + Math.cos(a) * 0.08, tip[1] + Math.sin(a) * 0.08, tip[0] + Math.cos(a + Math.PI / 2) * side * 0.5, tip[1] + Math.sin(a + Math.PI / 2) * side * 0.5);
    shape.quadraticCurveTo(Math.cos(a + 0.12) * R * 0.55, Math.sin(a + 0.12) * R * 0.55, ...inner(aNext));
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.04, curveSegments: 16, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.1, bevelSegments: 6 });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  const mat = silted(new THREE.MeshStandardMaterial({ roughness: 0.85, bumpMap: bump, bumpScale: 4 }), 0.35);
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const colors = ['#a65a3a', '#8f4236', '#b88350', '#9a6a5a'].map((c) => new THREE.Color(c));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < count; i++) {
    const { x, y, z, r: rr } = place(i);
    const s = 0.09 + rr() * 0.08;
    q.setFromEuler(e.set((rr() - 0.5) * 0.2, rr() * 6.28, (rr() - 0.5) * 0.2));
    mesh.setMatrixAt(i, m.compose(V(x, y + s * 0.02, z), q, V(s, s, s)));
    mesh.setColorAt(i, colors[Math.floor(rr() * colors.length)]);
  }
  return mesh;
}

/* ---------- corales de profundidad ---------- */

/** Ramas suaves (tubos curvos). flat = abanico (gorgonia). */
function branchingGeo(r, { flat = false, depth = 4, len = 0.45, rad = 0.045 } = {}) {
  const parts = [];
  const grow = (base, dir, l, w, d) => {
    // una rama levemente curvada
    const bend = V((r() - 0.5) * 0.25, 0, flat ? 0 : (r() - 0.5) * 0.25);
    const mid = base.clone().addScaledVector(dir, l * 0.5).addScaledVector(bend, l);
    const tip = base.clone().addScaledVector(dir, l).addScaledVector(bend, l * 0.6);
    const curve = new THREE.CatmullRomCurve3([base, mid, tip]);
    parts.push(new THREE.TubeGeometry(curve, 8, w, 12, false));
    const cap = new THREE.SphereGeometry(w, 12, 8);
    cap.translate(tip.x, tip.y, tip.z);
    parts.push(cap);
    if (d === 0) return;
    const ndir = tip.clone().sub(mid).normalize();
    const kids = 2 + (r() > 0.65 ? 1 : 0);
    for (let k = 0; k < kids; k++) {
      const spread = 0.35 + r() * 0.45;
      const az = flat ? (k % 2 ? 0 : Math.PI) + (r() - 0.5) * 0.3 : r() * Math.PI * 2;
      const nd = ndir.clone().add(V(Math.cos(az) * spread, 0.2, flat ? 0 : Math.sin(az) * spread)).normalize();
      if (nd.y < 0.3) { nd.y = 0.3; nd.normalize(); }
      grow(tip, nd, l * (0.7 + r() * 0.15), w * 0.74, d - 1);
    }
  };
  grow(V(0, -0.05, 0), UP.clone(), len, rad, depth);
  return merge(parts);
}

/** Coral cerebro: cúpula con surcos sinuosos. */
function brainGeo(r) {
  const g = new THREE.SphereGeometry(0.4, 96, 48, 0, Math.PI * 2, 0, Math.PI / 2);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  const f = 16 + r() * 6, k = r() * 10;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = v.clone().normalize();
    const warp = fbm3(v.x * 4 + k, v.y * 4, v.z * 4, 3) * 4;
    const ridge = Math.pow(Math.abs(Math.sin(v.x * f + warp)), 0.6);
    v.addScaledVector(n, ridge * 0.022 + (fbm3(v.x * 3, v.y * 3 + k, v.z * 3, 2) - 0.5) * 0.08);
    v.y *= 0.72;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

/** Esponja de vaso: copa abierta y lisa. */
function vaseGeo(r) {
  const h = 0.35 + r() * 0.45, w = 0.12 + r() * 0.1;
  const pts = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    pts.push(new THREE.Vector2(w * (0.35 + 0.75 * Math.pow(t, 0.8)) * (1 + Math.sin(t * 9) * 0.03), t * h));
  }
  const g = new THREE.LatheGeometry(pts, 40);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  const k = r() * 10;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const d = 1 + (fbm3(v.x * 6 + k, v.y * 6, v.z * 6, 2) - 0.5) * 0.25;
    p.setXYZ(i, v.x * d, v.y, v.z * d);
  }
  g.computeVertexNormals();
  return g;
}

/** Roca orgánica: icosfera con ruido en varias escalas. */
function rockGeo(r, detail) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  const k = r() * 50;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const d = 0.78 + fbm3(v.x * 1.3 + k, v.y * 1.3, v.z * 1.3, 5) * 0.55;
    v.multiplyScalar(d);
    v.y *= 0.55;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

// corales y esponjas de aguas profundas: marfil, salmón apagado, ocre, malva grisáceo
const CORAL_COLORS = ['#e2d8c4', '#cf9e86', '#b98f86', '#c4a46e', '#a8999e', '#d8c3a4'];

export function coralCluster(r, bump, lowPower = false, rockOnly = false) {
  const g = new THREE.Group();
  const mat = (c, extra = {}) => silted(new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, bumpMap: bump, bumpScale: 2.5, ...extra }));
  const pick = () => CORAL_COLORS[Math.floor(r() * CORAL_COLORS.length)];

  const rs = 0.45 + r() * 0.7;
  const rock = new THREE.Mesh(rockGeo(r, lowPower ? 4 : 5), silted(new THREE.MeshStandardMaterial({ color: '#4f5953', roughness: 1, bumpMap: bump, bumpScale: 4 }), 0.7));
  rock.scale.setScalar(rs);
  g.add(rock);
  const top = rs * 0.42;

  g.userData.top = top;
  g.userData.radius = rs;
  const n = rockOnly ? 0 : 1 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const kind = r();
    let mesh;
    if (kind < 0.35) mesh = new THREE.Mesh(branchingGeo(r, { depth: lowPower ? 3 : 4 }), mat(pick()));
    else if (kind < 0.55) mesh = new THREE.Mesh(branchingGeo(r, { flat: true, depth: 4, len: 0.32, rad: 0.018 }), mat(pick(), { side: THREE.DoubleSide }));
    else if (kind < 0.75) mesh = new THREE.Mesh(brainGeo(r), mat(r() > 0.5 ? '#b4a27c' : '#a3a07e'));
    else mesh = new THREE.Mesh(vaseGeo(r), mat(r() > 0.5 ? '#c9b58a' : '#d6cdb8', { side: THREE.DoubleSide }));
    const a = r() * Math.PI * 2, d = r() * rs * 0.5;
    mesh.position.set(Math.cos(a) * d, top * (0.7 + r() * 0.3), Math.sin(a) * d);
    mesh.rotation.set((r() - 0.5) * 0.2, r() * 6.28, (r() - 0.5) * 0.2);
    mesh.scale.setScalar(0.8 + r() * 0.8);
    g.add(mesh);
  }
  return g;
}

/* ---------- peces ---------- */

const FISH_LEN = 1; // cuerpo de z = -0.5 (cola) a +0.5 (cabeza)

/** Cuerpo fusiforme (sección elíptica) con UV proyectada de costado, para pintar la piel. */
function fishBody({ height = 0.24, width = 0.36, rings = 44, seg = 28 } = {}) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= rings; i++) {
    const t = i / rings; // 0 cola → 1 cabeza
    const z = -0.5 + t * FISH_LEN;
    // perfil: pedúnculo fino, lomo más alto a ~1/3 de la cabeza, hocico que cierra redondeado
    const f = Math.pow(t, 0.8) * Math.pow(1 - t, 0.62) / 0.377;
    const hh = height * (0.1 + 0.9 * f);
    const ww = hh * width;
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2;
      const y = Math.sin(a) * hh - (1 - t) * 0.01;
      const x = Math.cos(a) * ww;
      pos.push(x, y, z);
      uv.push(t, 0.5 + y / (height * 2));
    }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) {
    const a = i * (seg + 1) + j, b = a + seg + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Aletas (caudal bifurcada + dorsal + anal) como planos finos con UV para las espinas. */
function fishFins(height) {
  const sh = (pts) => {
    const s = new THREE.Shape();
    s.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i += 2) s.quadraticCurveTo(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
    const g = new THREE.ShapeGeometry(s, 12);
    g.rotateY(-Math.PI / 2); // x de la forma → z del pez
    return g;
  };
  const h = height;
  const caudal = sh([[0.03, 0], [-0.1, h * 0.55], [-0.3, h * 1.7], [-0.2, h * 0.45], [-0.17, 0], [-0.2, -h * 0.45], [-0.3, -h * 1.7], [-0.1, -h * 0.55], [0.03, 0]]);
  caudal.translate(0, 0, -0.47);
  const dorsal = sh([[0.08, 0], [0.02, h * 0.9], [-0.12, h * 0.75], [-0.15, h * 0.2], [-0.2, 0]]);
  dorsal.translate(0, h * 0.82, 0.02);
  const anal = sh([[-0.1, 0], [-0.15, -h * 0.5], [-0.26, -h * 0.4], [-0.24, -h * 0.1], [-0.27, 0]]);
  anal.translate(0, -h * 0.72, 0.02);
  const pect = sh([[0, 0], [-0.04, -h * 0.4], [-0.14, -h * 0.45], [-0.08, -h * 0.1], [0, 0]]);
  pect.rotateZ(0.35);
  const pectL = pect.clone(); pectL.translate(h * 0.26, -h * 0.3, 0.26);
  const pectR = pect.clone(); pectR.rotateZ(-0.7); pectR.translate(-h * 0.26, -h * 0.3, 0.26);
  const all = [caudal, dorsal, anal, pectL, pectR].map((g) => { g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; });
  const m = mergeGeometries(all, false);
  // UV de aleta: u a lo largo del pez (para las espinas), v en altura
  const p = m.attributes.position, uv = [];
  for (let i = 0; i < p.count; i++) uv.push(p.getZ(i) * 4, p.getY(i) * 4);
  m.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  m.computeVertexNormals();
  return m;
}

/** Piel pintada: contrasombreado, escamas, línea lateral, opérculo, ojo, manchas según especie. */
function skinTexture(sp) {
  const W = 1024, H = 384;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  // contrasombreado: lomo oscuro → flanco plateado → vientre claro
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, sp.back); g.addColorStop(0.36, sp.back);
  g.addColorStop(0.52, sp.flank); g.addColorStop(0.7, sp.flank);
  g.addColorStop(1, sp.belly);
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  // reflejo iridiscente suave en el flanco
  const ir = x.createLinearGradient(0, H * 0.42, 0, H * 0.6);
  ir.addColorStop(0, 'rgba(160,200,210,0)'); ir.addColorStop(0.5, sp.sheen); ir.addColorStop(1, 'rgba(160,200,210,0)');
  x.fillStyle = ir; x.fillRect(0, H * 0.4, W, H * 0.22);
  // manchas / marmolado
  let s = sp.seed;
  const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < sp.spots; i++) {
    const px = W * (0.1 + R() * 0.75), py = H * (sp.spotBand[0] + R() * (sp.spotBand[1] - sp.spotBand[0])), rr = sp.spotSize * (0.5 + R());
    const rg = x.createRadialGradient(px, py, 0, px, py, rr);
    rg.addColorStop(0, sp.spot); rg.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = rg; x.beginPath(); x.arc(px, py, rr, 0, 7); x.fill();
  }
  // escamas: arcos en tresbolillo
  const sc = sp.scale;
  x.lineWidth = 1.2;
  for (let row = 0, yy = 0; yy < H + sc; row++, yy += sc * 0.55) {
    for (let xx = (row % 2) * sc * 0.5; xx < W * 0.82; xx += sc) {
      x.strokeStyle = `rgba(20,30,35,${0.18 + R() * 0.12})`;
      x.beginPath(); x.arc(xx, yy, sc * 0.55, -Math.PI * 0.35 + Math.PI / 2, Math.PI * 0.35 + Math.PI / 2, true); x.stroke();
      x.strokeStyle = 'rgba(255,255,255,0.14)';
      x.beginPath(); x.arc(xx + 1, yy - 1, sc * 0.5, -Math.PI * 0.3 + Math.PI / 2, Math.PI * 0.3 + Math.PI / 2, true); x.stroke();
    }
  }
  // línea lateral
  x.strokeStyle = 'rgba(30,35,40,0.35)'; x.lineWidth = 2;
  x.beginPath(); x.moveTo(W * 0.05, H * 0.5);
  x.bezierCurveTo(W * 0.4, H * 0.5, W * 0.6, H * 0.36, W * 0.8, H * 0.38); x.stroke();
  // cabeza: un poco más oscura + borde del opérculo
  const hd = x.createLinearGradient(W * 0.78, 0, W, 0);
  hd.addColorStop(0, 'rgba(0,0,0,0)'); hd.addColorStop(1, 'rgba(10,15,20,0.25)');
  x.fillStyle = hd; x.fillRect(W * 0.78, 0, W * 0.22, H);
  x.strokeStyle = 'rgba(15,20,25,0.45)'; x.lineWidth = 4;
  x.beginPath(); x.ellipse(W * 0.79, H * 0.5, W * 0.035, H * 0.3, 0, -Math.PI / 2, Math.PI / 2); x.stroke();
  // ojo
  const ex = W * 0.905, ey = H * 0.42, er = H * 0.065;
  x.fillStyle = sp.iris; x.beginPath(); x.arc(ex, ey, er, 0, 7); x.fill();
  x.fillStyle = '#05080a'; x.beginPath(); x.arc(ex, ey, er * 0.62, 0, 7); x.fill();
  x.fillStyle = 'rgba(255,255,255,0.75)'; x.beginPath(); x.arc(ex - er * 0.25, ey - er * 0.3, er * 0.18, 0, 7); x.fill();
  // boca
  x.strokeStyle = 'rgba(20,20,20,0.5)'; x.lineWidth = 3;
  x.beginPath(); x.moveTo(W * 0.995, H * 0.52); x.quadraticCurveTo(W * 0.96, H * 0.56, W * 0.94, H * 0.54); x.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function finTexture(color) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = color; x.fillRect(0, 0, 128, 128);
  // espinas de las aletas
  x.strokeStyle = 'rgba(255,255,255,0.35)'; x.lineWidth = 1.5;
  for (let i = 0; i < 128; i += 6) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 128); x.stroke(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Ondulación del cuerpo (más fuerte hacia la cola), con fase por pez. */
function swim(material, uniforms, amp = 0.09) {
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aPhase; uniform float uTime; uniform float uSpeed;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float k = clamp(-position.z + 0.25, 0.0, 1.3);
        transformed.x += sin(uTime * uSpeed + aPhase * 6.2831 - position.z * 4.5) * ${amp.toFixed(3)} * k * k;`);
  };
  material.customProgramCacheKey = () => `swim${amp}`;
  return material;
}

const SPECIES = {
  // anchoítas / sardinas: plateadas, lomo azul verdoso
  sardine: { back: '#2b4652', flank: '#a9b8bc', belly: '#dfe4e2', sheen: 'rgba(170,215,220,0.35)', spot: 'rgba(25,35,40,0.6)', spots: 6, spotBand: [0.4, 0.45], spotSize: 10, scale: 18, iris: '#c9c3a8', seed: 3, fin: 'rgba(170,190,195,0.45)', height: 0.15, width: 0.55 },
  // besugo / pargo: plateado rosado apagado
  porgy: { back: '#6d5a57', flank: '#b49c94', belly: '#ddd2cb', sheen: 'rgba(210,180,170,0.3)', spot: 'rgba(90,60,55,0.35)', spots: 30, spotBand: [0.15, 0.5], spotSize: 9, scale: 24, iris: '#d8b46a', seed: 11, fin: 'rgba(180,140,130,0.5)', height: 0.3, width: 0.36 },
  // mero: marrón grisáceo con manchas
  grouper: { back: '#3b3630', flank: '#6b6356', belly: '#a39a88', sheen: 'rgba(150,150,130,0.15)', spot: 'rgba(30,26,22,0.55)', spots: 70, spotBand: [0.1, 0.8], spotSize: 26, scale: 30, iris: '#8a7a50', seed: 29, fin: 'rgba(80,72,62,0.7)', height: 0.25, width: 0.55 },
};

function makeFishMesh(sp, count, uniforms, amp, skin = null) {
  const body = fishBody({ height: sp.height, width: sp.width });
  const fins = fishFins(sp.height);
  const geo = mergeGeometries([body.toNonIndexed(), fins], true); // grupo 0 = cuerpo, grupo 1 = aletas
  const phase = new Float32Array(count);
  for (let i = 0; i < count; i++) phase[i] = Math.random();
  geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
  const bodyMat = swim(new THREE.MeshStandardMaterial({ map: skin || skinTexture(sp), roughness: skin ? 0.32 : 0.42, metalness: skin ? 0.45 : 0.3, envMapIntensity: skin ? 1.6 : 1.2 }), uniforms, amp);
  const finMat = swim(new THREE.MeshStandardMaterial({ map: finTexture(sp.fin), transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 0.6 }), uniforms, amp);
  const mesh = new THREE.InstancedMesh(geo, [bodyMat, finMat], count);
  mesh.frustumCulled = false;
  return mesh;
}

/** Cardúmenes que dan vueltas a lo largo del recorrido + meros grandes que cruzan lento. */
export function fishSchools({ lowPower, r, groundY, noBig = false, sardineSkin = null }) {
  // con modelos reales, los peces medianos y grandes son escaneos: acá quedan solo los cardúmenes de sardinas
  const group = new THREE.Group();
  const schools = [];
  const defs = [
    { sp: SPECIES.sardine, count: lowPower ? 60 : 110, size: 0.17, cz: -5, rx: 4.6, rz: 3, y: 1.35, speed: 0.16, dir: 1, tight: 0.7 },
    { sp: SPECIES.sardine, count: lowPower ? 45 : 80, size: 0.16, cz: -19, rx: 5.5, rz: 3.5, y: 1.6, speed: 0.14, dir: -1, tight: 0.8 },
    { sp: SPECIES.porgy, count: lowPower ? 8 : 14, size: 0.3, cz: -12, rx: 5, rz: 4, y: 0.9, speed: 0.08, dir: -1, tight: 1.6 },
    { sp: SPECIES.porgy, count: lowPower ? 6 : 10, size: 0.32, cz: -27, rx: 4.5, rz: 3.2, y: 1.0, speed: 0.07, dir: 1, tight: 1.6 },
  ];
  for (const d of defs) {
    if (noBig && d.sp !== SPECIES.sardine) continue;
    const uniforms = { uTime: { value: 0 }, uSpeed: { value: d.sp === SPECIES.sardine ? 14 : 8 } };
    const mesh = makeFishMesh(d.sp, d.count, uniforms, d.sp === SPECIES.sardine ? 0.08 : 0.06, d.sp === SPECIES.sardine ? sardineSkin : null);
    const off = [];
    for (let i = 0; i < d.count; i++) off.push({ a: (r() - 0.5) * 0.7 * d.tight, h: (r() - 0.5) * 0.5 * d.tight, w: (r() - 0.5) * 0.7 * d.tight, s: d.size * (0.85 + r() * 0.3), sp: 0.95 + r() * 0.1 });
    schools.push({ ...d, mesh, uniforms, off });
    group.add(mesh);
  }

  // meros: grandes, lentos, cerca del fondo
  const bigU = { uTime: { value: 0 }, uSpeed: { value: 4 } };
  const bigMesh = makeFishMesh(SPECIES.grouper, 2, bigU, 0.05);
  const big = [{ z: -8, y: 0.75, speed: 0.22, dir: 1, t0: 0 }, { z: -22, y: 0.85, speed: 0.18, dir: -1, t0: 40 }];
  if (!noBig) group.add(bigMesh);

  const m = new THREE.Matrix4(), pos = new THREE.Vector3(), look = new THREE.Vector3(), sc = new THREE.Vector3();
  const tmp = new THREE.Object3D();
  return {
    group,
    update(t) {
      for (const s of schools) {
        s.uniforms.uTime.value = t;
        s.off.forEach((o, i) => {
          const a = s.dir * t * s.speed * o.sp + o.a;
          const ex = Math.cos(a) * (s.rx + o.w), ez = s.cz + Math.sin(a) * (s.rz + o.w * 0.6);
          const y = Math.max(groundY(ex, ez) + 0.3, s.y + o.h + Math.sin(t * 0.5 + i) * 0.05);
          pos.set(ex, y, ez);
          const a2 = a + s.dir * 0.04;
          look.set(Math.cos(a2) * (s.rx + o.w), y, s.cz + Math.sin(a2) * (s.rz + o.w * 0.6));
          tmp.position.copy(pos);
          tmp.lookAt(look);
          s.mesh.setMatrixAt(i, m.compose(pos, tmp.quaternion, sc.setScalar(o.s)));
        });
        s.mesh.instanceMatrix.needsUpdate = true;
      }
      bigU.uTime.value = t;
      big.forEach((b, i) => {
        const span = 26;
        const u = (((t + b.t0) * b.speed) % span) - span / 2;
        const x = u * b.dir;
        pos.set(x, Math.max(groundY(x, b.z) + 0.45, b.y + Math.sin(t * 0.25 + i) * 0.1), b.z + Math.sin(u * 0.15) * 0.8);
        look.set(x + b.dir, pos.y, pos.z + Math.cos(u * 0.15) * 0.12 * b.dir);
        tmp.position.copy(pos);
        tmp.lookAt(look);
        bigMesh.setMatrixAt(i, m.compose(pos, tmp.quaternion, sc.setScalar(0.95)));
      });
      bigMesh.instanceMatrix.needsUpdate = true;
    },
  };
}

/* ---------- algas ---------- */

/** Matas de algas: cintas finas que se mecen con la corriente (más movimiento en la punta). */
export function seaweedField(spots, r, lowPower = false) {
  const blade = new THREE.PlaneGeometry(1, 1, 1, 14);
  blade.translate(0, 0.5, 0);
  // se afina hacia la punta
  const p = blade.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    p.setX(i, p.getX(i) * (1 - y * 0.75) * (1 + Math.sin(y * 9) * 0.08));
  }
  blade.computeVertexNormals();
  const tex = kelpTexture();
  const perTuft = lowPower ? 7 : 11;
  const count = spots.length * perTuft;
  const uniforms = { uTime: { value: 0 } };
  const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.45, roughness: 0.6, side: THREE.DoubleSide, emissive: '#1c2410', emissiveIntensity: 0.35 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        // fase por instancia a partir de su posición
        vec3 ip = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]);
        float ph = ip.x * 1.7 + ip.z * 0.9;
        float bend = position.y * position.y;
        transformed.x += (sin(uTime * 0.9 + ph + position.y * 2.5) * 0.22 + sin(uTime * 2.1 + ph * 2.0) * 0.05) * bend;
        transformed.z += cos(uTime * 0.7 + ph * 1.3 + position.y * 2.0) * 0.12 * bend;`);
  };
  mat.customProgramCacheKey = () => 'seaweed';
  const mesh = new THREE.InstancedMesh(blade, mat, count);
  const colors = ['#c8c0a0', '#d8cfa6', '#b8b090', '#e0d2a8', '#bfc7a0'].map((c) => new THREE.Color(c));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  let k = 0;
  for (const { x, y, z } of spots) {
    const tall = 0.5 + r() * 1.1;
    for (let i = 0; i < perTuft; i++) {
      const a = r() * 6.28, d = r() * 0.18;
      q.setFromEuler(e.set((r() - 0.5) * 0.35, r() * 6.28, (r() - 0.5) * 0.35));
      const h = tall * (0.5 + r() * 0.6);
      m.compose(new THREE.Vector3(x + Math.cos(a) * d, y - 0.03, z + Math.sin(a) * d), q, new THREE.Vector3(0.14 + r() * 0.12, h, 1));
      mesh.setMatrixAt(k, m);
      mesh.setColorAt(k, colors[Math.floor(r() * colors.length)]);
      k++;
    }
  }
  mesh.frustumCulled = false;
  return { mesh, update(t) { uniforms.uTime.value = t; } };
}

/** Textura de alga (tipo kelp): lámina translúcida con nervadura central, bordes ondulados y manchas. */
function kelpTexture() {
  const W = 128, H = 512;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, H, 0, 0);
  grad.addColorStop(0, '#2f2a14'); grad.addColorStop(0.25, '#5a5222'); grad.addColorStop(0.7, '#7d6f2c'); grad.addColorStop(1, '#8f7f3a');
  // silueta con borde ondulado
  g.beginPath();
  for (let y = H; y >= 0; y -= 4) {
    const t = 1 - y / H;
    const w = (0.5 - t * 0.12) * W * (0.82 + Math.sin(y * 0.09) * 0.07 + Math.sin(y * 0.31) * 0.05);
    g.lineTo(W / 2 - w, y);
  }
  for (let y = 0; y <= H; y += 4) {
    const t = 1 - y / H;
    const w = (0.5 - t * 0.12) * W * (0.82 + Math.sin(y * 0.11 + 1) * 0.07 + Math.sin(y * 0.27) * 0.05);
    g.lineTo(W / 2 + w, y);
  }
  g.closePath(); g.fillStyle = grad; g.fill();
  g.globalCompositeOperation = 'source-atop';
  // arrugas transversales y manchas (epífitos)
  for (let i = 0; i < 140; i++) {
    const y = Math.random() * H;
    g.strokeStyle = `rgba(${Math.random() > 0.5 ? '20,18,6' : '170,150,80'},${0.05 + Math.random() * 0.1})`;
    g.lineWidth = 1 + Math.random() * 2;
    g.beginPath(); g.moveTo(0, y); g.quadraticCurveTo(W / 2, y + (Math.random() - 0.5) * 18, W, y + (Math.random() - 0.5) * 10); g.stroke();
  }
  for (let i = 0; i < 90; i++) {
    g.fillStyle = `rgba(${Math.random() > 0.6 ? '210,205,180' : '30,26,10'},${0.08 + Math.random() * 0.18})`;
    g.beginPath(); g.arc(Math.random() * W, Math.random() * H, 1 + Math.random() * 4, 0, 6.28); g.fill();
  }
  // nervadura central
  const mid = g.createLinearGradient(W / 2 - 6, 0, W / 2 + 6, 0);
  mid.addColorStop(0, 'rgba(40,34,10,0)'); mid.addColorStop(0.5, 'rgba(40,34,10,0.55)'); mid.addColorStop(1, 'rgba(40,34,10,0)');
  g.fillStyle = mid; g.fillRect(W / 2 - 6, 0, 12, H);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
