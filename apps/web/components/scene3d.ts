/**
 * The hero object: the logo's k, built from its nine real cells as soft, bevelled blocks.
 *
 * Loaded on demand (see HeroScene.tsx), never in the first JavaScript the page downloads. The story is one beat:
 * the stem cells arrive from the left and the arm cells from the right, two sides coming together into one letter.
 * After that the cells breathe very slightly and the whole letter leans toward the pointer. Click or tap replays it.
 *
 * Geometry comes from components/brand-cells.ts, which the logo build writes from the same grid as the logo files,
 * so this can never drift from the real mark. Colours are read from the site's own tokens.
 */
import {
  CanvasTexture, Color, DirectionalLight, ExtrudeGeometry, Group, Mesh, MeshPhysicalMaterial, PerspectiveCamera,
  PlaneGeometry, MeshBasicMaterial, PMREMGenerator, Scene, Shape, WebGLRenderer, HemisphereLight, MathUtils,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { K_CELLS, K_CHAMFER, K_SIZE } from './brand-cells';

const U = 0.01;                                   // logo units to scene units
const DEPTH = 52;                                 // how thick each block is, in logo units
const BEVEL = 7;
const INTRO = 1.5;                                // seconds one cell takes to arrive
const STAGGER = 0.075;
const SETTLED_AT = 0.2 + (K_CELLS.length - 1) * STAGGER + INTRO;

type Options = { onReady: () => void };
export type SceneHandle = { dispose: () => void };

const rand = (i: number, k: number) => {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const easeOutExpo = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
const smooth = (t: number) => { const c = MathUtils.clamp(t, 0, 1); return c * c * (3 - 2 * c); };

/** One cell of the k: a rectangle with all four corners cut at 45 degrees, exactly as in the logo. */
function cellShape(w: number, h: number, c: number) {
  const x = w / 2, y = h / 2;
  const s = new Shape();
  s.moveTo(-x + c, -y); s.lineTo(x - c, -y); s.lineTo(x, -y + c); s.lineTo(x, y - c);
  s.lineTo(x - c, y); s.lineTo(-x + c, y); s.lineTo(-x, y - c); s.lineTo(-x, -y + c);
  s.closePath();
  return s;
}

function token(name: string, fallback: string) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

/** A soft round shadow on the floor under the letter: the cheapest cue that it is a thing in a room. */
function shadowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(23,21,28,0.34)');
  r.addColorStop(0.55, 'rgba(23,21,28,0.1)');
  r.addColorStop(1, 'rgba(23,21,28,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return new CanvasTexture(c);
}

export function mountKScene(host: HTMLElement, { onReady }: Options): SceneHandle | null {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  } catch {
    return null;                                  // no WebGL: the flat poster stays
  }
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.innerWidth < 640 ? 1.5 : 2));
  const canvas = renderer.domElement;
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:pan-y';
  host.appendChild(canvas);

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env;
  scene.environmentIntensity = 0.38;

  scene.add(new HemisphereLight(0xffffff, 0xf0d8cc, 0.12));
  const key = new DirectionalLight(0xffffff, 1.05);
  key.position.set(-3.5, 5, 6);
  scene.add(key);

  const camera = new PerspectiveCamera(26, 1, 0.1, 60);

  // Materials: one per person.
  const materials = [
    new MeshPhysicalMaterial({ color: new Color(token('--rose-fill', '#F4B8C5')), roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.45 }),
    new MeshPhysicalMaterial({ color: new Color(token('--terracotta-fill', '#E9A77E')), roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.45 }),
  ];

  const letter = new Group();
  scene.add(letter);

  const geometry = new ExtrudeGeometry(cellShape(K_CELLS[0].w, K_CELLS[0].h, K_CHAMFER), {
    depth: DEPTH, bevelEnabled: true, bevelThickness: BEVEL, bevelSize: BEVEL, bevelOffset: -BEVEL, bevelSegments: 5,
  });
  geometry.translate(0, 0, -DEPTH / 2);
  geometry.scale(U, U, U);

  type Piece = { mesh: Mesh; home: [number, number]; from: [number, number, number]; spin: [number, number, number]; delay: number; phase: number };
  const pieces: Piece[] = K_CELLS.map((cell, i) => {
    const mesh = new Mesh(geometry, materials[cell.group]);
    const hx = (cell.x + cell.w / 2 - K_SIZE.width / 2) * U;
    const hy = -(cell.y + cell.h / 2 - K_SIZE.height / 2) * U;
    const side = cell.group === 0 ? -1 : 1;       // the stem comes from the left, the arms from the right
    letter.add(mesh);
    return {
      mesh,
      home: [hx, hy],
      from: [hx + side * (3.2 + rand(i, 1) * 2.4), hy + (rand(i, 2) - 0.5) * 4.2, -2.5 - rand(i, 3) * 4.5],
      spin: [(rand(i, 4) - 0.5) * 5.2, (rand(i, 5) - 0.5) * 5.2, (rand(i, 6) - 0.5) * 3.2],
      delay: 0.2 + [0, 4, 1, 5, 2, 6, 8, 3, 7][i % 9] * STAGGER,
      phase: rand(i, 7) * Math.PI * 2,
    };
  });

  const shadow = new Mesh(
    new PlaneGeometry(4.4, 1.5),
    new MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false, opacity: 0 }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -(K_SIZE.height * U) / 2 - 0.55;
  scene.add(shadow);

  // Sizing: fit the whole letter, with room to lean, whatever the shape of the box.
  const fit = () => {
    const w = Math.max(host.clientWidth, 1), h = Math.max(host.clientHeight, 1);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const halfH = (K_SIZE.height * U) / 2 + 0.7, halfW = (K_SIZE.width * U) / 2 + 0.9;
    const tan = Math.tan(MathUtils.degToRad(camera.fov / 2));
    const dist = Math.max(halfH / tan, halfW / (tan * camera.aspect));
    camera.position.set(0, dist * 0.1, dist);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(fit);
  ro.observe(host);
  fit();

  // Pointer: a mouse leans the letter; touch leaves it to its own gentle sway.
  const aim = { x: 0, y: 0 }, lean = { x: 0, y: 0 };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    aim.x = (e.clientX / window.innerWidth) * 2 - 1;
    aim.y = (e.clientY / window.innerHeight) * 2 - 1;
  };
  window.addEventListener('pointermove', onMove, { passive: true });

  let t0 = performance.now();
  const replay = () => { t0 = performance.now(); };
  host.addEventListener('click', replay);

  // Only draw while it can be seen.
  let visible = true, tabVisible = !document.hidden, raf = 0, announced = false, last = performance.now();
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; kick(); }, { threshold: 0.01 });
  io.observe(host);
  const onVis = () => { tabVisible = !document.hidden; kick(); };
  document.addEventListener('visibilitychange', onVis);

  const frame = (now: number) => {
    raf = 0;
    const t = (now - t0) / 1000, dt = Math.min((now - last) / 1000, 0.05);
    last = now;

    for (const p of pieces) {
      const k = MathUtils.clamp((t - p.delay) / INTRO, 0, 1);
      const pos = easeOutCubic(k), rot = easeOutExpo(k);
      const idle = smooth((t - SETTLED_AT) / 0.8);
      const bob = Math.sin(t * 0.9 + p.phase) * 0.045 * idle;
      p.mesh.position.set(
        MathUtils.lerp(p.from[0], p.home[0], pos),
        MathUtils.lerp(p.from[1], p.home[1], pos),
        MathUtils.lerp(p.from[2], 0, pos) + bob,
      );
      p.mesh.rotation.set(p.spin[0] * (1 - rot), p.spin[1] * (1 - rot), p.spin[2] * (1 - rot));
    }

    const idle = smooth((t - SETTLED_AT + 0.6) / 1.2);
    const sway = Math.sin(t * 0.45) * 0.16 * idle;
    const ease = 1 - Math.pow(0.001, dt);
    lean.x += (aim.x - lean.x) * ease;
    lean.y += (aim.y - lean.y) * ease;
    letter.rotation.y = sway + lean.x * 0.42;
    letter.rotation.x = lean.y * 0.22;
    (shadow.material as MeshBasicMaterial).opacity = smooth((t - 0.8) / 1.4) * 0.9;
    shadow.scale.setScalar(1 - Math.abs(Math.sin(t * 0.9)) * 0.03 * idle);

    renderer.render(scene, camera);
    if (!announced) { announced = true; onReady(); }
    kick();
  };
  function kick() {
    if (raf || !visible || !tabVisible) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }
  kick();

  // Follow the site's colour tokens when the theme changes.
  const recolour = () => {
    (materials[0].color as Color).set(token('--rose-fill', '#F4B8C5'));
    (materials[1].color as Color).set(token('--terracotta-fill', '#E9A77E'));
  };
  const mo = new MutationObserver(recolour);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  return {
    dispose() {
      cancelAnimationFrame(raf); raf = 0; visible = false;
      ro.disconnect(); io.disconnect(); mo.disconnect();
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('visibilitychange', onVis);
      host.removeEventListener('click', replay);
      geometry.dispose(); materials.forEach((m) => m.dispose());
      shadow.geometry.dispose(); (shadow.material as MeshBasicMaterial).map?.dispose(); (shadow.material as MeshBasicMaterial).dispose();
      env.dispose(); pmrem.dispose();
      renderer.dispose(); renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
