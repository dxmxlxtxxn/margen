// Vida y objetos del fondo: botella con mensaje, ancla con cadena, estrellas de mar,
// corales (ramificados, cerebro, abanico, esponjas tubo), rocas y peces nadando.
// Todo procedural, sin modelos externos.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/* ---------- utilidades ---------- */

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

/** Une geometrías dejando solo posición + normal (evita incompatibilidades de atributos). */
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

/* ---------- botella con mensaje ---------- */

export function messageBottle() {
  const g = new THREE.Group();
  // perfil de una botella de vino (radio, altura)
  const prof = [[0, 0], [0.075, 0], [0.082, 0.01], [0.082, 0.21], [0.07, 0.25], [0.032, 0.3], [0.026, 0.38], [0.03, 0.39], [0.03, 0.4], [0, 0.4]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  const glass = new THREE.Mesh(
    new THREE.LatheGeometry(prof, 28),
    new THREE.MeshStandardMaterial({
      color: '#7fb39a', roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.38,
      side: THREE.DoubleSide, depthWrite: false, emissive: '#0d2a22', emissiveIntensity: 0.4,
    }),
  );
  glass.renderOrder = 2;
  // el mensaje: papel enrollado, atado con un hilo rojo
  const paper = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.19, 18), new THREE.MeshStandardMaterial({ color: '#efe2c0', roughness: 0.9, emissive: '#3a2f1c', emissiveIntensity: 0.25 }));
  paper.position.y = 0.13;
  paper.rotation.z = 0.08;
  const edge = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.19, 18, 1, true, 0, 1.2), new THREE.MeshStandardMaterial({ color: '#d8c49a', roughness: 0.9, side: THREE.DoubleSide }));
  edge.position.copy(paper.position);
  edge.rotation.copy(paper.rotation);
  const string = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.004, 6, 20), new THREE.MeshStandardMaterial({ color: '#9b2a22', roughness: 0.7 }));
  string.position.y = 0.13;
  string.rotation.x = Math.PI / 2;
  const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.024, 0.05, 14), new THREE.MeshStandardMaterial({ color: '#9a7046', roughness: 1 }));
  cork.position.y = 0.395;
  g.add(paper, edge, string, cork, glass);
  // acostada sobre la arena
  const holder = new THREE.Group();
  g.rotation.z = Math.PI / 2;
  g.position.set(0.2, 0.08, 0);
  holder.add(g);
  holder.scale.setScalar(2.2);
  return holder;
}

/* ---------- ancla con cadena ---------- */

export function anchorWithChain(rustMap) {
  const iron = new THREE.MeshStandardMaterial({ map: rustMap, color: '#b98a6a', roughness: 0.85, metalness: 0.35 });
  const parts = [];
  // caña
  const shank = new THREE.CylinderGeometry(0.06, 0.07, 1.6, 10);
  shank.translate(0, 0.8, 0);
  parts.push(shank);
  // cepo (barra cruzada arriba)
  const stock = new THREE.CylinderGeometry(0.045, 0.045, 1.1, 8);
  stock.rotateX(Math.PI / 2);
  stock.translate(0, 1.38, 0);
  parts.push(stock);
  // arganeo
  const ring = new THREE.TorusGeometry(0.13, 0.03, 8, 20);
  ring.translate(0, 1.72, 0);
  parts.push(ring);
  // brazos curvos + uñas
  const arms = new THREE.TorusGeometry(0.62, 0.06, 8, 24, Math.PI);
  arms.rotateZ(Math.PI);
  arms.translate(0, 0.62, 0);
  parts.push(arms);
  for (const sx of [-1, 1]) {
    const fluke = new THREE.ConeGeometry(0.15, 0.36, 4);
    fluke.scale(1, 1, 0.35);
    fluke.translate(sx * 0.62, 0.8, 0);
    parts.push(fluke);
  }
  const crown = new THREE.SphereGeometry(0.1, 10, 8);
  parts.push(crown);
  const anchor = new THREE.Mesh(merge(parts), iron);
  // acostada, un brazo clavado en la arena
  anchor.rotation.set(-Math.PI / 2 + 0.12, 0, 0.35);
  anchor.position.y = 0.06;

  const g = new THREE.Group();
  g.add(anchor);
  // cadena serpenteando por la arena desde el arganeo
  const linkGeo = new THREE.TorusGeometry(0.09, 0.022, 6, 14);
  linkGeo.scale(1.5, 1, 1);
  const links = 26;
  const chain = new THREE.InstancedMesh(linkGeo, iron, links);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  let x = 0.55, z = -1.65, a = -2.2;
  for (let i = 0; i < links; i++) {
    a += Math.sin(i * 0.5) * 0.18;
    x += Math.cos(a) * 0.2;
    z += Math.sin(a) * 0.2;
    q.setFromEuler(e.set(i % 2 ? Math.PI / 2 : 0.1, -a, 0, 'YXZ'));
    // la cadena primero se levanta del arganeo y después se apoya
    m.compose(V(x, 0.05 + Math.max(0, 6 - i) * 0.02, z), q, V(1, 1, 1));
    chain.setMatrixAt(i, m);
  }
  g.add(chain);
  g.scale.setScalar(1.3);
  return g;
}

/* ---------- estrellas de mar ---------- */

export function starfishField(count, place, bump) {
  const shape = new THREE.Shape();
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 ? 0.36 : 1;
    i === 0 ? shape.moveTo(Math.cos(a) * r, Math.sin(a) * r) : shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.14, bevelSegments: 3 });
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.75, bumpMap: bump, bumpScale: 3 }), count);
  const colors = ['#e0612b', '#c93a2c', '#e89a4a', '#8e3b6c', '#f0b04f'].map((c) => new THREE.Color(c));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < count; i++) {
    const { x, y, z, r } = place(i);
    const s = 0.1 + r() * 0.12;
    q.setFromEuler(e.set((r() - 0.5) * 0.25, r() * 6.28, (r() - 0.5) * 0.25));
    mesh.setMatrixAt(i, m.compose(V(x, y + s * 0.08, z), q, V(s, s, s)));
    mesh.setColorAt(i, colors[Math.floor(r() * colors.length)]);
  }
  return mesh;
}

/* ---------- corales ---------- */

/** Coral ramificado (tipo cuerno de ciervo / abanico si flat = true). */
function branchingGeo(r, { flat = false, depth = 4, len = 0.45, rad = 0.05 } = {}) {
  const parts = [];
  const grow = (base, dir, l, w, d) => {
    const c = new THREE.CylinderGeometry(w * 0.7, w, l, 6, 1);
    c.translate(0, l / 2, 0);
    c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir));
    c.translate(base.x, base.y, base.z);
    parts.push(c);
    const tip = base.clone().addScaledVector(dir, l);
    if (d === 0) {
      const s = new THREE.SphereGeometry(w * 0.75, 6, 4);
      s.translate(tip.x, tip.y, tip.z);
      parts.push(s);
      return;
    }
    const kids = 2 + (r() > 0.6 ? 1 : 0);
    for (let k = 0; k < kids; k++) {
      const spread = 0.45 + r() * 0.4;
      const az = flat ? (k % 2 ? 0 : Math.PI) : r() * Math.PI * 2;
      const nd = dir.clone().add(V(Math.cos(az) * spread, 0.15, flat ? 0 : Math.sin(az) * spread)).normalize();
      if (nd.y < 0.25) nd.y = 0.25;
      grow(tip, nd.normalize(), l * (0.68 + r() * 0.15), w * 0.72, d - 1);
    }
  };
  grow(V(0, 0, 0), UP.clone(), len, rad, depth);
  return merge(parts);
}

/** Coral cerebro: media esfera con surcos. */
function brainGeo(r) {
  const g = new THREE.SphereGeometry(0.4, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  const f = 14 + r() * 6;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = v.clone().normalize();
    const ridge = Math.abs(Math.sin(v.x * f + Math.sin(v.z * f * 0.7) * 1.6 + v.y * 6));
    v.addScaledVector(n, ridge * 0.03);
    v.y *= 0.75;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

/** Esponjas tubo: varios cilindros abiertos. */
function tubesGeo(r) {
  const parts = [];
  const n = 3 + Math.floor(r() * 4);
  for (let i = 0; i < n; i++) {
    const h = 0.25 + r() * 0.55, w = 0.05 + r() * 0.05;
    const c = new THREE.CylinderGeometry(w * 1.15, w, h, 12, 1, true);
    c.translate(0, h / 2, 0);
    c.rotateX((r() - 0.5) * 0.4);
    c.rotateZ((r() - 0.5) * 0.4);
    c.translate((r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3);
    parts.push(c);
  }
  return merge(parts);
}

function rockGeo(r) {
  const g = new THREE.DodecahedronGeometry(1, 2);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  const k = r() * 10;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const d = 1 + Math.sin(v.x * 2.3 + k) * 0.12 + Math.sin(v.y * 3.1 + k * 2) * 0.1 + Math.sin(v.z * 2.7) * 0.1;
    v.multiplyScalar(d);
    v.y *= 0.6;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

const CORAL_COLORS = ['#e2735a', '#d4558b', '#f2b45a', '#9a5bc0', '#e8907a', '#c94f4f', '#f0d08a'];

/** Un grupo de coral sobre una roca, a los costados del camino. */
export function coralCluster(r, bump) {
  const g = new THREE.Group();
  const mat = (c, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, bumpMap: bump, bumpScale: 2, ...extra });
  const pick = () => CORAL_COLORS[Math.floor(r() * CORAL_COLORS.length)];

  const rs = 0.4 + r() * 0.6;
  const rock = new THREE.Mesh(rockGeo(r), mat('#5b6a64', { roughness: 1 }));
  rock.scale.setScalar(rs);
  g.add(rock);
  const top = rs * 0.5;

  const n = 2 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const kind = r();
    let mesh;
    if (kind < 0.35) mesh = new THREE.Mesh(branchingGeo(r, { depth: 3 + (r() > 0.5 ? 1 : 0) }), mat(pick()));
    else if (kind < 0.55) mesh = new THREE.Mesh(branchingGeo(r, { flat: true, depth: 4, len: 0.35, rad: 0.025 }), mat(pick(), { side: THREE.DoubleSide }));
    else if (kind < 0.75) mesh = new THREE.Mesh(brainGeo(r), mat(r() > 0.5 ? '#c9a86a' : '#b9c07a'));
    else mesh = new THREE.Mesh(tubesGeo(r), mat(pick(), { side: THREE.DoubleSide }));
    const a = r() * Math.PI * 2, d = r() * rs * 0.6;
    mesh.position.set(Math.cos(a) * d, top * (0.6 + r() * 0.4), Math.sin(a) * d);
    mesh.rotation.y = r() * 6.28;
    mesh.scale.setScalar(0.8 + r() * 0.9);
    g.add(mesh);
  }
  return g;
}

/* ---------- peces ---------- */

function fishGeo() {
  // cuerpo a lo largo de +z (cabeza adelante), cola en -z
  const body = new THREE.SphereGeometry(0.5, 14, 10);
  body.scale(0.2, 0.44, 1);
  const tail = new THREE.BufferGeometry();
  tail.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, -0.42, 0, 0.32, -0.78, 0, -0.32, -0.78,
    0, 0, -0.42, 0, -0.32, -0.78, 0, 0.32, -0.78,
  ], 3));
  tail.computeVertexNormals();
  const fin = new THREE.BufferGeometry();
  fin.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0.28, 0.12, 0, 0.5, -0.12, 0, 0.26, -0.22,
    0, 0.28, 0.12, 0, 0.26, -0.22, 0, 0.5, -0.12,
  ], 3));
  fin.computeVertexNormals();
  return merge([body, tail, fin]);
}

function fishMaterial(color, back) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.4, side: THREE.DoubleSide });
  const uniforms = { uTime: { value: 0 }, uBack: { value: new THREE.Color(back) } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aPhase; uniform float uTime; varying float vBackY;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        // ondulación del cuerpo: crece hacia la cola
        float k = clamp(-position.z + 0.3, 0.0, 1.2);
        transformed.x += sin(uTime * 9.0 + aPhase * 6.28 - position.z * 5.0) * 0.12 * k * k;
        vBackY = position.y;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uBack; varying float vBackY;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, uBack, smoothstep(-0.05, 0.25, vBackY));');
  };
  return { material: m, uniforms };
}

/**
 * Cardúmenes que dan vueltas a lo largo del recorrido + algunos peces grandes sueltos.
 * Devuelve { group, update(t) }.
 */
export function fishSchools({ lowPower, r, groundY }) {
  const group = new THREE.Group();
  const geo = fishGeo();
  const kinds = [
    { color: '#9fb3b8', back: '#2a4655', size: 0.2, count: lowPower ? 26 : 44 }, // plateados
    { color: '#f2c14e', back: '#7a5a1c', size: 0.16, count: lowPower ? 16 : 28 }, // amarillos chicos
    { color: '#e07a5f', back: '#6b2e22', size: 0.2, count: lowPower ? 10 : 18 },  // rojizos
  ];
  const schools = [];
  const centersZ = [-5, -13, -21, -29];
  kinds.forEach((k, ki) => {
    const { material, uniforms } = fishMaterial(k.color, k.back);
    const mesh = new THREE.InstancedMesh(geo, material, k.count);
    mesh.frustumCulled = false;
    const phase = new Float32Array(k.count);
    const off = [];
    for (let i = 0; i < k.count; i++) {
      phase[i] = r();
      off.push({ a: (r() - 0.5) * 0.9, h: (r() - 0.5) * 0.7, w: (r() - 0.5) * 0.9, s: k.size * (0.8 + r() * 0.4), sp: 0.9 + r() * 0.2 });
    }
    // cada tipo de pez nada su propio circuito
    const cz = centersZ[ki % centersZ.length] - ki * 2;
    schools.push({ mesh, uniforms, off, cz, rx: 4.5 + ki, rz: 3 + ki * 0.8, y: 1.1 + ki * 0.35, speed: 0.12 + ki * 0.03, dir: ki % 2 ? -1 : 1, phase: ki * 2.1 });
    // la InstancedMesh comparte la geometría; el atributo de fase se clona por tipo
    mesh.geometry = geo.clone();
    mesh.geometry.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
    group.add(mesh);
  });

  // peces grandes que cruzan solos, lento
  const big = [];
  const { material: bigMat, uniforms: bigU } = fishMaterial('#8fa4ab', '#23343c');
  const bigMesh = new THREE.InstancedMesh(geo.clone(), bigMat, 3);
  bigMesh.geometry.setAttribute('aPhase', new THREE.InstancedBufferAttribute(new Float32Array([0.1, 0.5, 0.8]), 1));
  bigMesh.frustumCulled = false;
  for (let i = 0; i < 3; i++) big.push({ z: -6 - i * 9, y: 1.6 + i * 0.4, speed: 0.35 + i * 0.08, dir: i % 2 ? -1 : 1, t0: i * 17 });
  group.add(bigMesh);

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), look = new THREE.Vector3(), sc = new THREE.Vector3();
  const tmp = new THREE.Object3D();

  return {
    group,
    update(t) {
      for (const s of schools) {
        s.uniforms.uTime.value = t;
        s.off.forEach((o, i) => {
          const a = s.dir * t * s.speed * o.sp + s.phase + o.a;
          const x = Math.cos(a) * (s.rx + o.w);
          const z = s.cz + Math.sin(a) * (s.rz + o.w * 0.6);
          const y = Math.max(groundY(x, z) + 0.35, s.y + o.h + Math.sin(t * 0.6 + i) * 0.08);
          pos.set(x, y, z);
          // mirar hacia adelante en el circuito
          const a2 = a + s.dir * 0.05;
          look.set(Math.cos(a2) * (s.rx + o.w), y, s.cz + Math.sin(a2) * (s.rz + o.w * 0.6));
          tmp.position.copy(pos);
          tmp.lookAt(look);
          sc.setScalar(o.s);
          s.mesh.setMatrixAt(i, m.compose(pos, tmp.quaternion, sc));
        });
        s.mesh.instanceMatrix.needsUpdate = true;
      }
      bigU.uTime.value = t * 0.5;
      big.forEach((b, i) => {
        const span = 24;
        const u = (((t + b.t0) * b.speed) % span) - span / 2;
        const x = u * b.dir;
        pos.set(x, b.y + Math.sin(t * 0.3 + i) * 0.15, b.z + Math.sin(u * 0.2) * 0.8);
        look.set(x + b.dir, pos.y, pos.z);
        tmp.position.copy(pos);
        tmp.lookAt(look);
        sc.setScalar(0.75);
        bigMesh.setMatrixAt(i, m.compose(pos, tmp.quaternion, sc));
      });
      bigMesh.instanceMatrix.needsUpdate = true;
    },
  };
}
