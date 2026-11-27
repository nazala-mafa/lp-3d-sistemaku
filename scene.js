/* ==========================================================================
   scene.js — Scene Three.js (satu canvas fixed di belakang halaman)
   Partikel (THREE.Points) berubah bentuk mengikuti scroll lewat uniform
   uProgress (0..4), di-interpolasi di vertex shader antar 5 target posisi:
     0 lattice kristal  → 1 chaos  → 2 layer/grid  → 3 network  → 4 core
   ========================================================================== */
import {
  Scene,
  PerspectiveCamera,
  WebGLRenderer,
  BufferGeometry,
  BufferAttribute,
  Points,
  LineSegments,
  ShaderMaterial,
  Group,
  AdditiveBlending,
  Color,
} from 'three';

/* ---------- Util ---------- */

// RNG deterministik supaya bentuk selalu sama di tiap load
function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Aproksimasi gaussian (jumlah 3 uniform) untuk cluster di sekitar node
const gauss = (rnd) => (rnd() + rnd() + rnd() - 1.5) * 0.8;

const smooth01 = (x) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

/* ---------- Target posisi partikel ---------- */

function buildShapes(N) {
  const rnd = mulberry32(20240607);
  const p = [0, 1, 2, 3, 4].map(() => new Float32Array(N * 3));
  const layer = new Float32Array(N);
  const set = (arr, i, x, y, z) => {
    arr[i * 3] = x;
    arr[i * 3 + 1] = y;
    arr[i * 3 + 2] = z;
  };

  /* 0 — LATTICE: sisi-sisi kubus grid 5×5×5 + cluster di titik sudut */
  {
    const G = 5;
    const cell = 1.9;
    const half = ((G - 1) * cell) / 2;
    const idx = (x, y, z) => x + G * (y + G * z);
    const verts = [];
    const edges = [];
    for (let z = 0; z < G; z++)
      for (let y = 0; y < G; y++)
        for (let x = 0; x < G; x++) {
          verts.push([x * cell - half, y * cell - half, z * cell - half]);
          if (x < G - 1) edges.push([idx(x, y, z), idx(x + 1, y, z)]);
          if (y < G - 1) edges.push([idx(x, y, z), idx(x, y + 1, z)]);
          if (z < G - 1) edges.push([idx(x, y, z), idx(x, y, z + 1)]);
        }
    for (let i = 0; i < N; i++) {
      if (rnd() < 0.16) {
        const v = verts[Math.floor(rnd() * verts.length)];
        set(p[0], i, v[0] + gauss(rnd) * 0.14, v[1] + gauss(rnd) * 0.14, v[2] + gauss(rnd) * 0.14);
      } else {
        const [a, b] = edges[Math.floor(rnd() * edges.length)];
        const t = rnd();
        const va = verts[a];
        const vb = verts[b];
        set(
          p[0],
          i,
          va[0] + (vb[0] - va[0]) * t + gauss(rnd) * 0.03,
          va[1] + (vb[1] - va[1]) * t + gauss(rnd) * 0.03,
          va[2] + (vb[2] - va[2]) * t + gauss(rnd) * 0.03
        );
      }
    }
  }

  /* 1 — CHAOS: tersebar acak di volume besar */
  for (let i = 0; i < N; i++) {
    const u = rnd() * 2 - 1;
    const th = rnd() * Math.PI * 2;
    const r = 3 + Math.pow(rnd(), 0.7) * 8;
    const s = Math.sqrt(1 - u * u);
    set(p[1], i, r * s * Math.cos(th) * 1.4, r * u * 0.9, r * s * Math.sin(th));
  }

  /* 2 — LAYERS: 5 bidang bertingkat berpola grid (1 layer = 1 langkah proses) */
  {
    const L = 5;
    const size = 4.4;
    const lines = 9;
    for (let i = 0; i < N; i++) {
      const l = i % L;
      layer[i] = l;
      const lineVal = (Math.floor(rnd() * lines) / (lines - 1) - 0.5) * 2 * size;
      const free = (rnd() * 2 - 1) * size;
      const alongX = rnd() < 0.5;
      const x = (alongX ? free : lineVal) + (l - 2) * 0.45;
      const z = alongX ? lineVal : free;
      set(p[2], i, x, (l - 2) * 1.55 + gauss(rnd) * 0.03, z);
    }
  }

  /* 3 — NETWORK: node tersebar di bola + edge ke tetangga terdekat */
  const nodes = [];
  const edgeList = [];
  {
    const M = N > 4000 ? 72 : 44;
    const R = 5;
    let guard = 0;
    while (nodes.length < M && guard++ < 6000) {
      const q = [(rnd() * 2 - 1) * R, (rnd() * 2 - 1) * R * 0.85, (rnd() * 2 - 1) * R];
      if (q[0] * q[0] + q[1] * q[1] / 0.72 + q[2] * q[2] > R * R) continue;
      if (nodes.every((n) => Math.hypot(n[0] - q[0], n[1] - q[1], n[2] - q[2]) > 1.4)) nodes.push(q);
    }
    const seen = new Set();
    nodes.forEach((n, i) => {
      nodes
        .map((m, j) => [j, Math.hypot(n[0] - m[0], n[1] - m[1], n[2] - m[2])])
        .filter(([j]) => j !== i)
        .sort((a, b) => a[1] - b[1])
        .slice(0, 3)
        .forEach(([j]) => {
          const key = i < j ? `${i}-${j}` : `${j}-${i}`;
          if (!seen.has(key)) {
            seen.add(key);
            edgeList.push([i, j]);
          }
        });
    });
    for (let i = 0; i < N; i++) {
      if (rnd() < 0.3) {
        const n = nodes[Math.floor(rnd() * nodes.length)];
        set(p[3], i, n[0] + gauss(rnd) * 0.16, n[1] + gauss(rnd) * 0.16, n[2] + gauss(rnd) * 0.16);
      } else {
        const [a, b] = edgeList[Math.floor(rnd() * edgeList.length)];
        const t = rnd();
        const na = nodes[a];
        const nb = nodes[b];
        set(
          p[3],
          i,
          na[0] + (nb[0] - na[0]) * t + gauss(rnd) * 0.025,
          na[1] + (nb[1] - na[1]) * t + gauss(rnd) * 0.025,
          na[2] + (nb[2] - na[2]) * t + gauss(rnd) * 0.025
        );
      }
    }
  }

  /* 4 — CORE: bola padat bercahaya, lebih rapat di tengah */
  for (let i = 0; i < N; i++) {
    const u = rnd() * 2 - 1;
    const th = rnd() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    const r = rnd() < 0.2 ? 2.5 : 2.5 * Math.pow(rnd(), 1.5);
    set(p[4], i, r * s * Math.cos(th), r * u, r * s * Math.sin(th));
  }

  return { p, layer, nodes, edgeList };
}

/* ---------- Shader ---------- */

const POINTS_VERT = /* glsl */ `
  attribute vec3 aP0; attribute vec3 aP1; attribute vec3 aP2; attribute vec3 aP3; attribute vec3 aP4;
  attribute vec4 aRand;   // x,w: fase acak | y: ukuran | z: warna
  attribute float aLayer; // indeks layer (stage approach)

  uniform float uProgress; uniform float uTime; uniform float uPixelRatio; uniform float uSize;
  uniform float uPulse; uniform float uStep;
  uniform vec3 uC1; uniform vec3 uC2; uniform vec3 uC3;

  varying vec3 vColor; varying float vAlpha;

  vec3 stagePos(float k) {
    if (k < 0.5) return aP0;
    if (k < 1.5) return aP1;
    if (k < 2.5) return aP2;
    if (k < 3.5) return aP3;
    return aP4;
  }

  void main() {
    float s = clamp(uProgress, 0.0, 4.0);
    float k = min(floor(s), 3.0);
    float t = s - k;
    float e = t * t * t * (t * (t * 6.0 - 15.0) + 10.0);       // smootherstep
    vec3 pos = mix(stagePos(k), stagePos(k + 1.0), e);

    // pusaran halus di tengah transisi supaya morph terasa organik
    float mid = sin(3.14159 * e);
    pos += vec3(sin(aRand.x * 20.0 + uTime * 0.6), cos(aRand.y * 20.0 + uTime * 0.5), sin(aRand.w * 20.0 + uTime * 0.7)) * mid * 1.1;

    // CHAOS: jitter noise, kuat di stage 1
    float w = 1.0 - clamp(abs(s - 1.0), 0.0, 1.0);
    vec3 jit = vec3(sin(uTime * 1.7 + aRand.x * 60.0), cos(uTime * 1.3 + aRand.y * 60.0), sin(uTime * 1.5 + aRand.w * 60.0));
    pos += jit * (0.15 + 0.45 * aRand.w) * w;

    // CORE: berdenyut lembut (gelombang radial)
    float core = smoothstep(3.0, 4.0, s);
    pos *= 1.0 + core * uPulse * 0.07 * sin(uTime * 1.8 - length(pos) * 0.9);

    // APPROACH: sorot layer sesuai langkah aktif
    float inLayer = 1.0 - clamp(abs(s - 2.0), 0.0, 1.0);
    float h = inLayer * (1.0 - smoothstep(0.0, 1.0, abs(aLayer - uStep)));

    // warna gradient biru → ungu → cyan, bias berdasar posisi
    float cz = clamp(aRand.z * 0.5 + (pos.x + pos.y) / 20.0 + 0.25, 0.0, 1.0);
    vec3 col = cz < 0.5 ? mix(uC1, uC2, cz * 2.0) : mix(uC2, uC3, (cz - 0.5) * 2.0);
    col *= 1.0 - 0.45 * w;                                       // meredup saat chaos
    col += core * 0.35 * (1.0 - smoothstep(0.0, 3.0, length(pos))) * vec3(0.6, 0.8, 1.0);
    col += h * 0.55;

    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    float size = (0.6 + aRand.y * 1.1) * uSize * (1.0 + h * 1.2 + core * 0.3);
    gl_PointSize = size * uPixelRatio / -mv.z;
    gl_Position = projectionMatrix * mv;

    vColor = col;
    vAlpha = 0.5 + 0.35 * aRand.y - w * 0.15 + h * 0.3;
  }
`;

const POINTS_FRAG = /* glsl */ `
  varying vec3 vColor; varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float a = smoothstep(0.5, 0.0, d);
    gl_FragColor = vec4(vColor, a * a * vAlpha);
  }
`;

// Garis koneksi network: muncul hanya di sekitar stage 3, berdenyut sepanjang garis
const LINE_VERT = /* glsl */ `
  attribute float aT; attribute float aPhase;
  uniform float uProgress;
  varying float vT; varying float vPhase; varying float vVis;
  void main() {
    vT = aT; vPhase = aPhase;
    vVis = smoothstep(2.7, 3.0, uProgress) * (1.0 - smoothstep(3.0, 3.5, uProgress));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const LINE_FRAG = /* glsl */ `
  uniform float uTime; uniform vec3 uC1; uniform vec3 uC3;
  varying float vT; varying float vPhase; varying float vVis;
  void main() {
    if (vVis < 0.003) discard;
    float pulse = pow(max(0.0, sin((vT - uTime * 0.35 + vPhase) * 6.28318)), 8.0);
    vec3 col = mix(uC1, uC3, pulse);
    gl_FragColor = vec4(col, (0.10 + pulse * 0.55) * vVis);
  }
`;

/* ---------- Factory ---------- */

export function createScene(canvas, { reduced = false } = {}) {
  let renderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' });
  } catch (err) {
    return null; // WebGL tidak tersedia → caller menampilkan fallback gradient
  }
  if (!renderer.getContext()) return null;

  const isSmall = () => innerWidth < 768 || matchMedia('(pointer: coarse)').matches;
  const N = isSmall() ? 2200 : 6000;

  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);

  const scene = new Scene();
  const camera = new PerspectiveCamera(50, 1, 0.1, 100);
  camera.position.z = 12;
  const group = new Group();
  scene.add(group);

  /* Geometri partikel */
  const { p, layer, nodes, edgeList } = buildShapes(N);
  const rnd = mulberry32(7);
  const rand = new Float32Array(N * 4);
  for (let i = 0; i < rand.length; i++) rand[i] = rnd();
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(p[0], 3));
  p.forEach((arr, i) => geo.setAttribute(`aP${i}`, new BufferAttribute(arr, 3)));
  geo.setAttribute('aRand', new BufferAttribute(rand, 4));
  geo.setAttribute('aLayer', new BufferAttribute(layer, 1));

  const uniforms = {
    uProgress: { value: 0 },
    uTime: { value: 0 },
    uPixelRatio: { value: Math.min(devicePixelRatio, 2) },
    uSize: { value: isSmall() ? 30 : 36 },
    uPulse: { value: 0.4 },
    uStep: { value: -1 },
    uC1: { value: new Color('#4F7CFF') },
    uC2: { value: new Color('#8B5CF6') },
    uC3: { value: new Color('#22D3EE') },
  };
  const points = new Points(
    geo,
    new ShaderMaterial({
      uniforms,
      vertexShader: POINTS_VERT,
      fragmentShader: POINTS_FRAG,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    })
  );
  points.frustumCulled = false;
  group.add(points);

  /* Garis network */
  const lp = new Float32Array(edgeList.length * 6);
  const lt = new Float32Array(edgeList.length * 2);
  const lph = new Float32Array(edgeList.length * 2);
  edgeList.forEach(([a, b], i) => {
    lp.set(nodes[a], i * 6);
    lp.set(nodes[b], i * 6 + 3);
    lt[i * 2] = 0;
    lt[i * 2 + 1] = 1;
    lph[i * 2] = lph[i * 2 + 1] = rnd();
  });
  const lineGeo = new BufferGeometry();
  lineGeo.setAttribute('position', new BufferAttribute(lp, 3));
  lineGeo.setAttribute('aT', new BufferAttribute(lt, 1));
  lineGeo.setAttribute('aPhase', new BufferAttribute(lph, 1));
  const lines = new LineSegments(
    lineGeo,
    new ShaderMaterial({
      uniforms,
      vertexShader: LINE_VERT,
      fragmentShader: LINE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    })
  );
  lines.frustumCulled = false;
  group.add(lines);

  /* State */
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  let target = 0;
  let current = 0;
  let desktop = true;
  let running = false;
  let last = performance.now();
  let time = 0;

  // Offset horizontal grup per stage (desktop): hero digeser ke kanan agar tidak menabrak teks
  const OFFSETS = [2.6, 0, 0, 0, 0];

  function resize() {
    const w = innerWidth;
    const h = innerHeight;
    renderer.setSize(w, h, false);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    uniforms.uPixelRatio.value = Math.min(devicePixelRatio, 2);
    camera.aspect = w / h;
    desktop = w >= 900;
    camera.position.z = camera.aspect < 1 ? 16 : 12;
    camera.updateProjectionMatrix();
    if (!running) draw();
  }

  function draw() {
    uniforms.uTime.value = time;
    uniforms.uProgress.value = current;

    const s = Math.min(Math.max(current, 0), 4);
    const k = Math.min(Math.floor(s), 3);
    const off = desktop ? OFFSETS[k] + (OFFSETS[k + 1] - OFFSETS[k]) * smooth01(s - k) : 0;
    group.position.x += (off - group.position.x) * 0.1;
    group.position.y = camera.aspect < 1 ? 1.2 : 0;

    mouse.x += (mouse.tx - mouse.x) * 0.05;
    mouse.y += (mouse.ty - mouse.y) * 0.05;
    group.rotation.y = reduced ? 0.6 : time * 0.09 + mouse.x * 0.35 + current * 0.15;
    group.rotation.x = reduced ? 0.25 : mouse.y * 0.2 + 0.12;
    camera.position.x = mouse.x * 0.6;
    camera.position.y = mouse.y * 0.4;
    camera.lookAt(0, 0, 0);

    renderer.render(scene, camera);
  }

  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    time += dt;
    current += (target - current) * (1 - Math.exp(-dt * 6)); // damping halus
    draw();
  }

  function start() {
    if (running || reduced) return;
    running = true;
    last = performance.now();
    renderer.setAnimationLoop(frame);
  }
  function stop() {
    running = false;
    renderer.setAnimationLoop(null);
  }

  addEventListener('resize', resize);
  // Hentikan render loop saat tab tidak aktif
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  if (!reduced && matchMedia('(pointer: fine)').matches) {
    addEventListener('pointermove', (e) => {
      mouse.tx = (e.clientX / innerWidth) * 2 - 1;
      mouse.ty = -((e.clientY / innerHeight) * 2 - 1);
    });
  }

  resize();
  if (reduced) draw();
  else start();

  return {
    /** Target progres morph (0..4), dikontrol ScrollTrigger */
    setProgress(v) {
      target = v;
    },
    /** Layer aktif (0..4) pada stage approach; -1 = tidak ada */
    setStep(k) {
      uniforms.uStep.value = k;
    },
    /** Intensitas denyut core (CTA) */
    setPulse(v) {
      uniforms.uPulse.value = v;
    },
  };
}
