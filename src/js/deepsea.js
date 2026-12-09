// Fondo 3D: lecho marino profundo, iluminado por la luz de un ROV.
// Todo es procedural (sin modelos descargados): arena, botella con mensaje, ancla, estrellas, corales, peces,
// nieve marina, niebla azul y una ondulación leve de la imagen para que "se sienta el agua".
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { messageBottle, anchorWithChain, coralCluster, fishSchools, seaweedField, silted, CAUSTIC_T, useBarnacleModel } from './sealife.js';

// ?fondo=v1 → la versión anterior, 100 % procedural (para comparar).
const REAL = new URLSearchParams(location.search).get('fondo') !== 'v1';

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
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.className = 'gl-canvas';
  renderer.domElement.setAttribute('aria-hidden', 'true');
  document.body.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = WATER;
  scene.fog = new THREE.FogExp2(WATER, 0.06);
  const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.05, 80);
  scene.add(camera);

  // Reflejos: un entorno suave (claridad arriba, oscuro abajo) para el brillo de peces y vidrio.
  {
    const envScene = new THREE.Scene();
    envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec3 vP; void main(){ float h = normalize(vP).y; gl_FragColor = vec4(mix(vec3(0.01,0.04,0.05), vec3(0.35,0.6,0.65), smoothstep(-0.2, 0.9, h)), 1.0); }',
    })));
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(envScene, 0.04).texture;
    scene.environmentIntensity = 0.6;
    pmrem.dispose();
  }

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
  rov.intensity = 15; rov2.intensity = 7;
  // luz que baja de la superficie, adelante de la cámara: proyecta las sombras de todo sobre la arena
  const sun = new THREE.SpotLight('#cfe6f0', 20, 34, 0.62, 0.55, 1.0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(lowPower ? 1024 : 2048, lowPower ? 1024 : 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 4;
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 30;
  scene.add(sun, sun.target);

  /* lecho de arena */
  const SIZE = 90;
  const segs = lowPower ? 140 : 220;
  const floorGeo = new THREE.PlaneGeometry(SIZE, SIZE, segs, segs);
  floorGeo.rotateX(-Math.PI / 2);

  // protagonistas sobre el camino de la cámara + corales a los costados, hacia el fondo
  // en la portada: botella y ancla bien cerca, abajo del pescado del logo (al pie de la pantalla)
  // en celular (pantalla vertical) se juntan hacia el centro para que entren los dos
  const PORTRAIT = window.innerHeight > window.innerWidth;
  const BOTTLE = PORTRAIT ? [0.5, 0.6] : [0.75, 1.05];
  const ANCHOR = PORTRAIT ? [-0.35, -0.6] : [-0.95, -0.15];
  const layout = [BOTTLE, ANCHOR];
  // en la portada: corales a los costados de la botella y el ancla
  const corals = [[-2.5, 1.45], [1.95, 1.75], [2.5, -0.2], [-3.3, -0.9], [1.6, -2.3], [-2.0, -2.7]];
  for (let z = 1; z > -38; z -= 1.6 + rnd() * 1.6) {
    const side = rnd() > 0.5 ? 1 : -1;
    corals.push([side * (2 + rnd() * 3.5), z]);
    if (rnd() > 0.55) corals.push([-side * (2.2 + rnd() * 4), z - rnd()]);
  }

  const heightAt = (x, z) => {
    let h = (fbm(x * 0.06 + 10, z * 0.06, 4) - 0.5) * 1.0 + (fbm(x * 0.5, z * 0.5, 2) - 0.5) * 0.12;
    // montículos de arena alrededor de los objetos (están medio enterrados)
    for (const [ox, oz] of layout) {
      const d2 = (x - ox) ** 2 + (z - oz) ** 2;
      h += Math.exp(-d2 / 1.1) * 0.28;
    }
    return h;
  };
  const pos = floorGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)));
  floorGeo.computeVertexNormals();

  const { bump } = sandTextures();
  // texturas fotográficas (Poly Haven, CC0): arena de costa y roca oscura
  const texLoader = new THREE.TextureLoader();
  const pbr = (name, repeat) => {
    const t = (m, srgb) => {
      const x = texLoader.load(`/textures/${name}_${m}.webp`);
      x.wrapS = x.wrapT = THREE.RepeatWrapping;
      x.repeat.set(repeat, repeat);
      x.anisotropy = 8;
      if (srgb) x.colorSpace = THREE.SRGBColorSpace;
      return x;
    };
    return { map: t('Diffuse', true), normalMap: t('nor_gl'), roughnessMap: t('arm'), aoMap: t('arm') };
  };
  const floorMat = REAL
    ? new THREE.MeshStandardMaterial({ ...pbr('coast_sand_01', 26), color: '#e4eee6', roughness: 1, normalScale: new THREE.Vector2(1.4, 1.4) })
    : new THREE.MeshStandardMaterial({ color: '#9fb3a5', roughness: 1, bumpMap: bump, bumpScale: 1.2 });
  const rockMat = REAL ? silted(new THREE.MeshStandardMaterial({ ...pbr('dark_rock', 1.5), color: '#9aa49c', roughness: 1, normalScale: new THREE.Vector2(1.6, 1.6) }), 0.6) : null;
  silted(floorMat, 0, 1.0); // solo luz cáustica
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.receiveShadow = true;
  floor.position.z = -SIZE / 2 + 12;
  scene.add(floor);
  const floorZ = floor.position.z;
  const groundY = (x, z) => heightAt(x, z - floorZ);

  // todo lo sólido proyecta y recibe sombra (menos la nieve marina)
  const shade = (root) => root.traverse((o) => {
    if ((o.isMesh || o.isInstancedMesh) && o !== floor) { o.castShadow = true; o.receiveShadow = true; }
  });

  /* botella con mensaje y ancla */
  const bottle = messageBottle();
  bottle.position.set(BOTTLE[0], groundY(...BOTTLE) + 0.02, BOTTLE[1]);
  bottle.rotation.set(0, 0.35, 0.06);
  bottle.scale.setScalar(1.6);
  scene.add(bottle);
  const iron = REAL
    ? silted(new THREE.MeshStandardMaterial({ ...pbr('rust_coarse_01', 4), color: '#ffffff', metalness: 0.15, roughness: 1, normalScale: new THREE.Vector2(2.4, 2.4) }), 0.4)
    : silted(new THREE.MeshStandardMaterial({ map: rustTexture('#7a3f1f'), color: '#9c8270', roughness: 0.9, metalness: 0.3 }), 0.45);
  const anchor = anchorWithChain(iron);
  anchor.position.set(ANCHOR[0], groundY(...ANCHOR) - 0.1, ANCHOR[1]);
  anchor.rotation.y = 1.85;
  anchor.scale.setScalar(0.62);
  scene.add(anchor);

  /* corales sobre rocas */
  const clusters = [];
  for (const [x, z] of corals) {
    const c = coralCluster(rnd, bump, lowPower, REAL);
    c.position.set(x, groundY(x, z) - 0.12, z);
    c.rotation.y = rnd() * 6.28;
    if (rockMat) c.children[0].material = rockMat;
    scene.add(c);
    clusters.push(c);
  }

  /* algas: matas junto a las rocas y algunas sueltas */
  const weedSpots = [];
  if (REAL) {
    for (const [x, z] of corals) if (rnd() > 0.35) {
      const a = rnd() * 6.28, d = 0.5 + rnd() * 0.6;
      weedSpots.push({ x: x + Math.cos(a) * d, z: z + Math.sin(a) * d });
    }
    for (let i = 0; i < 10; i++) {
      const x = (rnd() > 0.5 ? 1 : -1) * (1.6 + rnd() * 4), z = 1.5 - rnd() * 36;
      weedSpots.push({ x, z });
    }
    // matas en la portada, junto a la botella, el ancla y los corales
    weedSpots.push({ x: -2.0, z: 1.1 }, { x: 1.9, z: 1.5 }, { x: 1.3, z: 0.3 }, { x: -1.6, z: -0.6 }, { x: 2.4, z: 0.1 }, { x: -2.8, z: 0.9 }, { x: 0.9, z: -1.0 }, { x: -0.7, z: -1.6 }, { x: 3.0, z: 1.4 });
    weedSpots.forEach((w) => (w.y = groundY(w.x, w.z)));
  }
  const weeds = REAL ? seaweedField(weedSpots, rnd, lowPower) : null;
  if (weeds) scene.add(weeds.mesh);

  const swimmers = [];
  /* modelos reales (CC0): corales del Smithsonian, caracol, brújula y roca de arrecife de Poly Haven */
  if (REAL) {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const load = (n) => loader.loadAsync(`/models/${n}.glb`).then((g) => {
      g.scene.traverse((o) => {
        if (!o.isMesh) return;
        o.material = silted(o.material, 0.35);
        o.material.envMapIntensity = 0.5;
      });
      return g.scene;
    });
    const r2 = () => rnd();
    Promise.all(['coral-madrepora', 'coral-pocillopora', 'coral-turbinaria', 'coral-madracis', 'rock-reef', 'shell-lambis', 'compass', 'wreck', 'fish-porcupine', 'fish-trunkfish', 'barnacle'].map(load))
      .then(([madrepora, pocillopora, turbinaria, madracis, reef, shell, compass, wreck, porcupine, trunkfish, barnacle]) => {
        useBarnacleModel(barnacle);
        // naufragio: casco de un barco viejo, escorado y medio enterrado, a lo lejos
        wreck.traverse((o) => { if (o.isMesh) { o.material.color.set('#7f8c86'); o.material.envMapIntensity = 0.25; } });
        wreck.position.set(-4.2, groundY(-4.2, -19) - 0.9, -19);
        wreck.rotation.set(0.06, -0.5, 0.3);
        wreck.scale.setScalar(12);
        scene.add(wreck);
        // peces escaneados (Smithsonian): nadan solos, lento, cerca del fondo
        const hold = (model, ry) => { const g = new THREE.Group(); model.rotation.y = ry; g.add(model); return g; };
        swimmers.push(
          { o: hold(porcupine, -Math.PI / 2), s: 0.55, z: -6, y: 0.8, speed: 0.2, dir: 1, t0: 5 },
          { o: hold(trunkfish, 0), s: 0.45, z: -13, y: 0.7, speed: 0.17, dir: -1, t0: 20 },
          { o: hold(porcupine.clone(), -Math.PI / 2), s: 0.5, z: -21, y: 0.9, speed: 0.15, dir: -1, t0: 45 },
          { o: hold(trunkfish.clone(), 0), s: 0.4, z: -27, y: 0.75, speed: 0.19, dir: 1, t0: 10 },
          { o: hold(trunkfish.clone(), 0), s: 0.38, z: -9, y: 1.1, speed: 0.16, dir: -1, t0: 60 },
          { o: hold(porcupine.clone(), -Math.PI / 2), s: 0.42, z: -16, y: 1.2, speed: 0.21, dir: 1, t0: 33 },
        );
        swimmers.forEach((w) => { w.o.scale.setScalar(w.s); scene.add(w.o); });
        shade(scene);
        const coralsReal = [madrepora, pocillopora, turbinaria, madracis];
        // sobre cada roca: 1 a 3 corales reales
        clusters.forEach((c, i) => {
          // la roca procedural se reemplaza por la roca escaneada
          const rk = reef.clone();
          rk.scale.setScalar(c.userData.radius * 2.6);
          rk.rotation.y = r2() * 6.28;
          rk.position.y = -0.15;
          c.children[0].visible = false;
          c.add(rk);
          const n = 1 + Math.floor(r2() * 3);
          for (let k = 0; k < n; k++) {
            const m = coralsReal[(i + k) % coralsReal.length].clone();
            const a = r2() * 6.28, d = r2() * c.userData.radius * 0.45;
            m.position.set(Math.cos(a) * d, c.userData.top * 0.85, Math.sin(a) * d);
            m.rotation.set((r2() - 0.5) * 0.3, r2() * 6.28, (r2() - 0.5) * 0.3);
            m.scale.setScalar(0.6 + r2() * 0.55);
            c.add(m);
          }
        });
        // formaciones de roca de arrecife grandes, al costado del recorrido
        for (let i = 0; i < 7; i++) {
          const x = (i % 2 ? 1 : -1) * (4.5 + r2() * 3), z = -2 - i * 5 - r2() * 3;
          const rk = reef.clone();
          rk.position.set(x, groundY(x, z) - 0.2, z);
          rk.rotation.y = r2() * 6.28;
          rk.scale.setScalar(2 + r2() * 2);
          scene.add(rk);
        }
        // objetos perdidos junto a la botella y el ancla, en la portada
        const sh = shell;
        sh.position.set(0.9, groundY(0.9, 0.85) - 0.02, 0.85);
        sh.rotation.set(0, 2.2, 0.1);
        sh.scale.setScalar(0.24);
        scene.add(sh);
        const cp = compass;
        cp.position.set(0.72, groundY(0.72, 1.95) - 0.01, 1.95);
        cp.rotation.set(0.05, 0.6, -0.08);
        cp.scale.setScalar(0.15);
        scene.add(cp);
      })
      .catch((err) => console.warn('[margen] modelos reales no disponibles', err));
  }

  /* estrellas de mar desparramadas (más cerca del camino) */
  // (sin estrellas de mar)

  /* peces */
  let sardineSkin = null;
  if (REAL) {
    sardineSkin = new THREE.TextureLoader().load('/textures/sardine_skin.webp');
    sardineSkin.colorSpace = THREE.SRGBColorSpace;
    sardineSkin.anisotropy = 4;
  }
  const fish = fishSchools({ lowPower, r: rnd, groundY, noBig: REAL, sardineSkin });
  scene.add(fish.group);

  // sedimento fino y piedras chicas desparramadas
  const pebbleGeo = new THREE.IcosahedronGeometry(1, 2);
  const pebbles = new THREE.InstancedMesh(pebbleGeo, rockMat || new THREE.MeshStandardMaterial({ color: '#6d7a72', roughness: 1 }), lowPower ? 220 : 500);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
  for (let i = 0; i < pebbles.count; i++) {
    const x = (rnd() - 0.5) * 30, z = 0.8 - rnd() * 40;
    const r = 0.02 + rnd() ** 3 * 0.12;
    p.set(x, groundY(x, z) + r * 0.2, z);
    q.setFromEuler(e.set(rnd() * 3, rnd() * 3, rnd() * 3));
    s.set(r, r * 0.6, r * (0.7 + rnd() * 0.6));
    pebbles.setMatrixAt(i, m4.compose(p, q, s));
  }
  scene.add(pebbles);

  /* nieve marina: partículas en suspensión, más brillantes cerca de la luz */
  shade(scene);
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
          // el agua absorbe el rojo: desaturar y llevar todo hacia el verde azulado
          float lum = dot(c, vec3(0.299, 0.587, 0.114));
          c = mix(c, lum * vec3(0.78, 1.0, 1.04), 0.42);
          c.r *= 0.9;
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
      const y = 1.15 + Math.sin(t * 0.37) * 0.07 + Math.sin(t * 0.13) * 0.05;
      camera.position.set(x, groundY(x, z - 2) + y, z);
      const gz = groundY(x, z - 6);
      sun.position.set(x + 1.4, gz + 8, z - 8.5);
      sun.target.position.set(x, gz, z - 3.2);
      camera.rotation.set(
        -0.13 - look.y * 0.08 + Math.sin(t * 0.29) * 0.012,
        -look.x * 0.18 + Math.sin(t * 0.07) * 0.05,
        Math.sin(t * 0.21) * 0.012,
        'YXZ',
      );
      // la luz titila un poco, como una lámpara real bajo el agua
      rov.intensity = 22 * (0.94 + Math.sin(t * 13.0) * 0.02 + Math.sin(t * 2.1) * 0.04);
      fish.update(t);
      CAUSTIC_T.value = t * 0.55;
      weeds?.update(t);
      swimmers.forEach((w, i) => {
        const span = 24, u = (((t + w.t0) * w.speed) % span) - span / 2, x = u * w.dir;
        const z = w.z + Math.sin(u * 0.2) * 0.9;
        w.o.position.set(x, Math.max(groundY(x, z) + 0.4, w.y + Math.sin(t * 0.3 + i) * 0.12), z);
        w.o.lookAt(x + w.dir, w.o.position.y, z + Math.cos(u * 0.2) * 0.18 * w.dir);
        w.o.rotateY(Math.sin(t * 3 + i) * 0.06);
        w.o.rotateZ(Math.sin(t * 1.3 + i) * 0.05);
      });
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
