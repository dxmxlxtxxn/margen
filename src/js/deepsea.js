// Fondo 3D: lecho marino profundo con objetos perdidos, iluminado por la luz de un ROV.
// Todo es procedural (sin modelos descargados): arena, electrodomésticos oxidados,
// nieve marina, niebla azul y una ondulación leve de la imagen para que "se sienta el agua".
import * as THREE from 'three';

const WATER = new THREE.Color("#0a3140");     // color del agua a lo lejos (niebla)
const DEEP = new THREE.Color('#020b12');      // arriba, donde ya no llega luz

/* ---------- ruido ---------- */

function hash(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, oct = 4) {
  let s = 0, amp = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { s += vnoise(x * f, y * f) * amp; f *= 2.03; amp *= 0.5; }
  return s;
}
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

/* ---------- texturas generadas en canvas ---------- */

function canvasTex(size, draw, { color = true, repeat = 1 } = {}) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 4;
  return t;
}

function sandTextures() {
  const draw = (ctx, n) => {
    const img = ctx.createImageData(n, n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      // granos finos + manchas suaves (repetible: el ruido se envuelve sobre el tamaño)
      const g = hash(x, y) * 0.55 + fbm((x / n) * 8, (y / n) * 8, 3) * 0.45;
      const v = Math.floor(120 + g * 110);
      const i = (y * n + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  };
  return { bump: canvasTex(256, draw, { color: false, repeat: 26 }) };
}

/** Esmalte claro comido por el óxido, con chorreados hacia abajo. */
function rustTexture(base = '#d9d6c8') {
  return canvasTex(512, (ctx, n) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, n, n);
    // suciedad general
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = `rgba(90,80,60,${rnd() * 0.06})`;
      const r = 10 + rnd() * 60;
      ctx.beginPath(); ctx.arc(rnd() * n, rnd() * n, r, 0, 7); ctx.fill();
    }
    // manchas de óxido
    const spots = 8 + Math.floor(rnd() * 12);
    for (let i = 0; i < spots; i++) {
      const x = rnd() * n, y = rnd() * n, r = 6 + rnd() * 34;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(70,32,12,0.95)');
      g.addColorStop(0.5, 'rgba(140,70,25,0.75)');
      g.addColorStop(1, 'rgba(170,100,40,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
      // chorreado
      const len = 30 + rnd() * 180, w = 2 + rnd() * 7;
      const d = ctx.createLinearGradient(0, y, 0, y + len);
      d.addColorStop(0, 'rgba(120,58,20,0.7)');
      d.addColorStop(1, 'rgba(150,80,30,0)');
      ctx.fillStyle = d;
      ctx.fillRect(x - w / 2, y, w, len);
    }
    // bordes más oxidados
    ctx.lineWidth = 26;
    ctx.strokeStyle = 'rgba(110,55,20,0.55)';
    ctx.strokeRect(0, 0, n, n);
  });
}

/* ---------- objetos perdidos ---------- */

function makeMaterials() {
  const enamel = () => new THREE.MeshStandardMaterial({ map: rustTexture(rnd() > 0.5 ? '#dedbd0' : '#cfd3cc'), roughness: 0.7, metalness: 0.05 });
  return {
    enamel,
    dark: new THREE.MeshStandardMaterial({ color: '#15130f', roughness: 1 }),
    metal: new THREE.MeshStandardMaterial({ color: '#7b6a58', roughness: 0.55, metalness: 0.6 }),
    rubber: new THREE.MeshStandardMaterial({ color: '#1b1c1c', roughness: 0.95 }),
    rust: new THREE.MeshStandardMaterial({ map: rustTexture('#6e3a1c'), roughness: 0.9 }),
  };
}

const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);

function fridge(M) {
  const g = new THREE.Group();
  const body = box(0.9, 1.7, 0.8, M.enamel());
  body.position.y = 0.85;
  const inner = box(0.78, 1.55, 0.02, M.dark);
  inner.position.set(0, 0.85, 0.405);
  const door = box(0.88, 1.0, 0.06, M.enamel());
  door.position.set(0.55, 1.05, 0.75);
  door.rotation.y = -1.1;
  g.add(body, inner, door);
  return g;
}

function washer(M) {
  const g = new THREE.Group();
  const body = box(0.8, 0.9, 0.75, M.enamel());
  body.position.y = 0.45;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.05, 10, 28), M.metal);
  ring.position.set(0, 0.5, 0.385);
  const glass = new THREE.Mesh(new THREE.CircleGeometry(0.22, 24), M.dark);
  glass.position.set(0, 0.5, 0.38);
  const panel = box(0.8, 0.14, 0.04, M.rust);
  panel.position.set(0, 0.84, 0.36);
  g.add(body, ring, glass, panel);
  return g;
}

function stove(M) {
  const g = new THREE.Group();
  const body = box(0.85, 0.85, 0.7, M.enamel());
  body.position.y = 0.42;
  const oven = box(0.62, 0.42, 0.02, M.dark);
  oven.position.set(0, 0.38, 0.355);
  g.add(body, oven);
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 16), M.rust);
    b.position.set(i % 2 ? 0.2 : -0.2, 0.86, i < 2 ? 0.15 : -0.15);
    g.add(b);
  }
  return g;
}

function cage(M) {
  // estructura sin paneles (como la del medio en la foto): solo el esqueleto oxidado
  const g = new THREE.Group();
  const w = 0.9, h = 1.0, d = 0.8, t = 0.05;
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const p = box(t, h, t, M.rust);
    p.position.set((x * w) / 2, h / 2, (z * d) / 2);
    g.add(p);
  }
  for (const y of [0.02, h]) {
    for (const z of [-1, 1]) { const b = box(w, t, t, M.rust); b.position.set(0, y, (z * d) / 2); g.add(b); }
    for (const x of [-1, 1]) { const b = box(t, t, d, M.rust); b.position.set((x * w) / 2, y, 0); g.add(b); }
  }
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.6, 20, 1, true), M.metal);
  drum.material.side = THREE.DoubleSide;
  drum.rotation.x = Math.PI / 2;
  drum.position.y = 0.5;
  const plate = box(0.5, 0.35, 0.03, M.enamel());
  plate.position.set(0.1, 0.2, 0.42);
  plate.rotation.z = 0.15;
  g.add(drum, plate);
  return g;
}

function tyre(M) {
  const t = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.15, 12, 28), M.rubber);
  t.rotation.x = Math.PI / 2 - 0.25;
  t.position.y = 0.12;
  const g = new THREE.Group();
  g.add(t);
  return g;
}

function barrel(M) {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.95, 22), M.rust);
  b.rotation.z = Math.PI / 2;
  b.position.y = 0.22;
  g.add(b);
  return g;
}

function anchor(M) {
  const g = new THREE.Group();
  const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.4, 8), M.rust);
  shank.rotation.z = Math.PI / 2;
  const arms = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.05, 8, 20, Math.PI), M.rust);
  arms.position.x = -0.7;
  arms.rotation.z = Math.PI / 2;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.03, 8, 16), M.rust);
  ring.position.x = 0.78;
  g.add(shank, arms, ring);
  g.rotation.x = -Math.PI / 2;
  g.position.y = 0.06;
  const w = new THREE.Group();
  w.add(g);
  return w;
}

function bottle(M) {
  const glass = new THREE.MeshStandardMaterial({ color: '#2f5a3e', roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.75 });
  const pts = [[0, 0], [0.07, 0], [0.075, 0.2], [0.03, 0.27], [0.025, 0.34], [0, 0.34]].map(([x, y]) => new THREE.Vector2(x, y));
  const b = new THREE.Mesh(new THREE.LatheGeometry(pts, 14), glass);
  b.rotation.z = Math.PI / 2;
  b.position.y = 0.06;
  const g = new THREE.Group();
  g.add(b);
  return g;
}

/* ---------- escena ---------- */

export function createDeepSea({ lowPower = false } = {}) {
  seed = 7;
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: lowPower ? 'low-power' : 'high-performance' });
  const dpr = lowPower ? 1 : Math.min(window.devicePixelRatio, 1.5);
  renderer.setPixelRatio(dpr);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.domElement.className = 'gl-canvas';
  renderer.domElement.setAttribute('aria-hidden', 'true');
  document.body.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = WATER;
  scene.fog = new THREE.FogExp2(WATER, 0.06);
  const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.05, 80);
  scene.add(camera);

  // Luz ambiente mínima (casi no llega el sol) + la luz del ROV, que viaja con la cámara.
  scene.add(new THREE.HemisphereLight('#3d8aa0', '#123029', 1.1));
  const rov = new THREE.SpotLight('#dff2ff', 22, 30, 0.7, 0.9, 1.2);
  rov.position.set(0.25, 0.35, 0);
  rov.target.position.set(0, -1.2, -7);
  camera.add(rov, rov.target);
  const rov2 = new THREE.SpotLight('#cfe9ff', 10, 24, 0.55, 0.9, 1.3);
  rov2.position.set(-0.35, 0.3, 0);
  rov2.target.position.set(-1.2, -1.2, -8);
  camera.add(rov2, rov2.target);

  /* lecho de arena */
  const SIZE = 90;
  const segs = lowPower ? 140 : 220;
  const floorGeo = new THREE.PlaneGeometry(SIZE, SIZE, segs, segs);
  floorGeo.rotateX(-Math.PI / 2);

  // lugares de los objetos: en grupos que se pierden hacia el fondo, como en la foto
  const layout = [
    ['washer', -2.4, -3.2, 0.5, 0.25, -0.12],
    ['cage', 0.6, -4.6, -0.3, 0.2, 0.04],
    ['fridge', 1.9, -4.9, 0.25, 0.35, 0.1],
    ['stove', 1.4, -3.9, -0.6, 0.18, -0.06],
    ['bottle', -0.6, -2.4, 1.0, 0.02, 0],
    ['tyre', -3.8, -7.5, 0, 0.0, 0],
    ['fridge', 4.8, -9.5, -0.5, 0.2, 0.25],
    ['washer', 2.6, -10.5, 0.9, 0.3, 0.1],
    ['barrel', -1.9, -11, 0.6, 0.12, 0],
    ['anchor', 0.3, -7.2, 0.4, 0.03, 0],
    ['stove', -4.8, -14.5, 0.3, 0.3, -0.2],
    ['cage', 3.8, -16, -0.8, 0.25, 0.15],
    ['bottle', 1.2, -12.5, -0.4, 0.02, 0],
    ['fridge', -2.2, -19, 1.2, 0.45, -0.3],
    ['washer', 1.6, -21.5, 0.2, 0.25, 0],
    ['tyre', 4.2, -24, 0, 0, 0],
    ['barrel', -3.5, -26, 1.6, 0.12, 0],
    ['stove', 0.8, -28, -0.2, 0.3, 0.1],
    ['fridge', 3.2, -32, 0.6, 0.3, 0.15],
    ['cage', -1.2, -34, 0.4, 0.3, 0],
  ];

  // la cámara (el ROV) avanza por un pasillo central: los objetos altos quedan a los costados
  const TALL = new Set(['fridge', 'washer', 'stove', 'cage', 'barrel']);
  for (const o of layout) {
    if (TALL.has(o[0]) && Math.abs(o[1]) < 1.7) o[1] = Math.sign(o[1] || 1) * (1.7 + Math.abs(o[1]) * 0.5);
  }

  const heightAt = (x, z) => {
    let h = (fbm(x * 0.06 + 10, z * 0.06, 4) - 0.5) * 1.0 + (fbm(x * 0.5, z * 0.5, 2) - 0.5) * 0.12;
    // montículos de arena alrededor de los objetos (están medio enterrados)
    for (const [, ox, oz] of layout) {
      const d2 = (x - ox) ** 2 + (z - oz) ** 2;
      h += Math.exp(-d2 / 1.1) * 0.28;
    }
    return h;
  };
  const pos = floorGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)));
  floorGeo.computeVertexNormals();

  const { bump } = sandTextures();
  const floorMat = new THREE.MeshStandardMaterial({ color: '#9fb3a5', roughness: 1, bumpMap: bump, bumpScale: 1.2 });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.position.z = -SIZE / 2 + 12;
  scene.add(floor);
  const floorZ = floor.position.z;
  const groundY = (x, z) => heightAt(x, z - floorZ);

  /* objetos */
  const M = makeMaterials();
  const makers = { fridge, washer, stove, cage, tyre, barrel, anchor, bottle };
  for (const [kind, x, z, rotY, sink, tiltZ] of layout) {
    const o = makers[kind](M);
    o.position.set(x, groundY(x, z) - sink, z);
    o.rotation.set((rnd() - 0.5) * 0.12, rotY, tiltZ);
    scene.add(o);
  }

  // sedimento fino y piedras chicas desparramadas
  const pebbleGeo = new THREE.DodecahedronGeometry(1, 0);
  const pebbles = new THREE.InstancedMesh(pebbleGeo, new THREE.MeshStandardMaterial({ color: '#6d7a72', roughness: 1 }), lowPower ? 220 : 500);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
  for (let i = 0; i < pebbles.count; i++) {
    const x = (rnd() - 0.5) * 30, z = 6 - rnd() * 45;
    const r = 0.02 + rnd() ** 3 * 0.12;
    p.set(x, groundY(x, z) + r * 0.2, z);
    q.setFromEuler(e.set(rnd() * 3, rnd() * 3, rnd() * 3));
    s.set(r, r * 0.6, r * (0.7 + rnd() * 0.6));
    pebbles.setMatrixAt(i, m4.compose(p, q, s));
  }
  scene.add(pebbles);

  /* nieve marina: partículas en suspensión, más brillantes cerca de la luz */
  const SNOW = lowPower ? 1400 : 3200;
  const snowGeo = new THREE.BufferGeometry();
  const seeds = new Float32Array(SNOW * 4);
  for (let i = 0; i < SNOW; i++) {
    seeds[i * 4] = rnd(); seeds[i * 4 + 1] = rnd(); seeds[i * 4 + 2] = rnd(); seeds[i * 4 + 3] = rnd();
  }
  snowGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SNOW * 3), 3));
  snowGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
  snowGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
  const snowMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uSize: { value: 30 * dpr }, uBox: { value: new THREE.Vector3(14, 7, 16) } },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      uniform float uTime; uniform vec3 uCam; uniform float uSize; uniform vec3 uBox;
      varying float vA;
      void main() {
        // cada partícula cae despacio y se mece; la caja se "envuelve" alrededor de la cámara
        vec3 p = aSeed.xyz * uBox;
        p.y -= uTime * (0.04 + aSeed.w * 0.08);
        p.x += sin(uTime * 0.3 + aSeed.w * 30.0) * 0.25 + uTime * 0.05;
        p.z += cos(uTime * 0.23 + aSeed.x * 20.0) * 0.2;
        vec3 origin = uCam - uBox * vec3(0.5, 0.6, 0.85);
        p = origin + mod(p - origin, uBox);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float d = -mv.z;
        gl_PointSize = uSize * (0.35 + aSeed.w) / d;
        // cerca y dentro del haz del ROV: brillan; lejos: se pierden en la niebla
        vA = smoothstep(14.0, 1.0, d) * (0.25 + 0.75 * smoothstep(-0.2, 0.9, -mv.y / d + 0.5));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main() {
        float r = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, r);
        gl_FragColor = vec4(vec3(0.75, 0.88, 0.92) * a * vA * 0.55, 1.0);
      }`,
  });
  const snow = new THREE.Points(snowGeo, snowMat);
  snow.frustumCulled = false;
  scene.add(snow);

  /* post: ondulación del agua + oscuro arriba + viñeta + grano */
  const rt = new THREE.WebGLRenderTarget(1, 1, { samples: lowPower ? 0 : 4, type: THREE.HalfFloatType });
  const post = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: { tScene: { value: rt.texture }, uTime: { value: 0 }, uDeep: { value: DEEP.clone() } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform sampler2D tScene; uniform float uTime; uniform vec3 uDeep;
        varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main() {
          vec2 uv = vUv;
          // refracción suave: el agua "respira"
          uv.x += sin(uv.y * 9.0 + uTime * 0.9) * 0.0018 + sin(uv.y * 23.0 - uTime * 1.4) * 0.0007;
          uv.y += cos(uv.x * 7.0 + uTime * 0.7) * 0.0016;
          vec3 c;
          c.r = texture2D(tScene, uv + vec2(0.0012, 0.0)).r;
          c.g = texture2D(tScene, uv).g;
          c.b = texture2D(tScene, uv - vec2(0.0012, 0.0)).b;
          // arriba: sin luz, se pierde en el azul profundo
          c = mix(c, uDeep, smoothstep(0.45, 1.0, vUv.y) * 0.85);
          // viñeta y grano de cámara submarina
          float v = smoothstep(0.95, 0.25, length((vUv - 0.5) * vec2(1.25, 1.0)));
          c *= mix(0.35, 1.0, v);
          c += (h(vUv * 800.0 + fract(uTime)) - 0.5) * 0.035;
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      depthTest: false,
      depthWrite: false,
    }),
  );
  const postScene = new THREE.Scene();
  postScene.add(post);
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const pointer = new THREE.Vector2();
  const look = new THREE.Vector2();
  window.addEventListener('pointermove', (ev) => {
    if (ev.pointerType !== 'mouse') return;
    pointer.set((ev.clientX / window.innerWidth) * 2 - 1, (ev.clientY / window.innerHeight) * 2 - 1);
  }, { passive: true });

  function resize(w, h) {
    renderer.setSize(w, h);
    camera.aspect = w / h;
    // en vertical (celular) abrimos un poco el campo para que entren los objetos
    camera.fov = w / h < 0.8 ? 68 : 52;
    camera.updateProjectionMatrix();
    rt.setSize(Math.floor(w * dpr), Math.floor(h * dpr));
  }
  resize(window.innerWidth, window.innerHeight);

  return {
    resize,
    /** Mismo papel que el mouse, pero desde el giroscopio del celular (-1…1). */
    setPointer(x, y) { pointer.set(x * 1.5, y * 1.5); },
    /** t en segundos, progress 0…1 del scroll: el ROV avanza despacio sobre el lecho. */
    update(t, progress) {
      look.lerp(pointer, 0.03);
      const z = 3.2 - progress * 26; // el avance lo marca el scroll
      const x = Math.sin(t * 0.11) * 0.3 + Math.sin(progress * 4) * 0.35;
      const y = 1.35 + Math.sin(t * 0.37) * 0.07 + Math.sin(t * 0.13) * 0.05;
      camera.position.set(x, groundY(x, z - 2) + y, z);
      camera.rotation.set(
        -0.13 - look.y * 0.08 + Math.sin(t * 0.29) * 0.012,
        -look.x * 0.18 + Math.sin(t * 0.07) * 0.05,
        Math.sin(t * 0.21) * 0.012,
        'YXZ',
      );
      // la luz titila un poco, como una lámpara real bajo el agua
      rov.intensity = 22 * (0.94 + Math.sin(t * 13.0) * 0.02 + Math.sin(t * 2.1) * 0.04);
      snowMat.uniforms.uTime.value = t;
      snowMat.uniforms.uCam.value.copy(camera.position);
      post.material.uniforms.uTime.value = t;
    },
    render() {
      renderer.setRenderTarget(rt);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(postScene, postCam);
    },
  };
}
