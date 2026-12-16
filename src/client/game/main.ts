import * as THREE from 'three';
import { PointerLockControls } from 'three/examples/jsm/controls/PointerLockControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { VignetteShader } from 'three/examples/jsm/shaders/VignetteShader.js';
import { plaster, mapSheet, rug, cardboard, signTex, concreteWall, concreteFloor, proceduralRoughConcrete } from './textures';
import { genMaze, pickFar } from './maze';
import { genPuzzle } from './puzzle';
import { mountTimer } from './timer';
import { mountQuit } from './quit';
import { armFallback } from './fallback';
import { Snd } from './audio';
import { Perspective } from './perspective';
import { isDebug } from './passage';
import { Journal, playTape } from './journal';
import { Q, TAPES, NETWORK, INSIDER, MARK_LABEL, ledgerMarks, ledgerText } from './story';

/* the case journal: Record 1 deals the ledger marks the tide room reads back */
Journal.mount();
const MARKS = ledgerMarks(); Journal.setFact('marks', MARKS);
Journal.ask('who', Q.who);
Journal.objective('Find the one evidence cupboard in the archive that still answers. Recover RECORD 1 — The Names.', true);

/* ===========================================================================
 * THE LIGHTHOUSE PROTOCOL — Record 1: The Names  ·  "The Archive"
 * An underground research complex: a randomized maze of concrete walls filled
 * with filing cabinets, dead security terminals, surveillance cameras and red
 * emergency light. Four sealed evidence cupboards hide in far dead ends — all
 * four scanners burn the SAME red. Only one (random) still answers, and its
 * logic puzzle is newly generated on every playthrough.
 * ===========================================================================*/

const $ = (id: string) => document.getElementById(id)!;
const COL: { minX: number; maxX: number; minZ: number; maxZ: number }[] = [];
const PR = 0.4;
const ri = (n: number) => (Math.random() * n) | 0;
const rf = (a: number, b: number) => a + Math.random() * (b - a);

/* ---------- maze layout ---------- */
const GRID = 6, CELL = 3.8, HALF = (GRID * CELL) / 2, H = 3.8; // compact archive: 22.8 x 22.8 units
const SPAWN: [number, number] = [2, 5];
const maze = genMaze(GRID, SPAWN);
const cxOf = (i: number) => -HALF + (i + 0.5) * CELL;
const czOf = (j: number) => -HALF + (j + 0.5) * CELL;
type Dir = 0 | 1 | 2 | 3; // W E N S
const dirClosed = (i: number, j: number, d: Dir) =>
  d === 0 ? maze.v[i]![j]! : d === 1 ? maze.v[i + 1]![j]! : d === 2 ? maze.h[i]![j]! : maze.h[i]![j + 1]!;
const opposite = (d: Dir): Dir => (d === 0 ? 1 : d === 1 ? 0 : d === 2 ? 3 : 2);
/** A spot hugging wall `d` of cell (i,j), inset `t`, yaw facing into the cell. */
const wallSpot = (i: number, j: number, d: Dir, t: number) => {
  const X = cxOf(i), Z = czOf(j), o = CELL / 2 - t;
  if (d === 0) return { x: X - o, z: Z, ry: Math.PI / 2 };
  if (d === 1) return { x: X + o, z: Z, ry: -Math.PI / 2 };
  if (d === 2) return { x: X, z: Z - o, ry: 0 };
  return { x: X, z: Z + o, ry: Math.PI };
};
const collideAt = (x: number, z: number, d: Dir, along: number, depth: number) =>
  COL.push(
    d < 2
      ? { minX: x - depth, maxX: x + depth, minZ: z - along, maxZ: z + along }
      : { minX: x - along, maxX: x + along, minZ: z - depth, maxZ: z + depth }
  );

/* ---------- renderer / camera / post ---------- */
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.5;
renderer.debug.checkShaderErrors = false;
$('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x373632); 
scene.fog = new THREE.FogExp2(0x373632, 0.012); 
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 200);
camera.position.set(cxOf(SPAWN[0]), 1.65, czOf(SPAWN[1]));
const controls = new PointerLockControls(camera, renderer.domElement);
const view = new Perspective({ scene, player: camera, eye: 1.65 });
// drag-look fallback for hosts that deny pointer lock (e.g. sandboxed iframes)
const fb = armFallback({
  camera,
  dom: renderer.domElement,
  onEnter: () => { $('start').style.display = 'none'; $('crosshair').style.display = 'block'; },
  onExit: () => { if (!paused) $('start').style.display = 'flex'; $('crosshair').style.display = 'none'; $('prompt').style.display = 'none'; },
});

const composer = new EffectComposer(renderer);
composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
composer.setSize(innerWidth, innerHeight);
const renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);
composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.12, 0.1, 0.92));
const vig = new ShaderPass(VignetteShader);
vig.uniforms['offset']!.value = 0.95;
vig.uniforms['darkness']!.value = 0.62;
composer.addPass(vig);
composer.addPass(new OutputPass());

/* ---------- lighting: medium-bright, cool industrial + red accents ---------- */
scene.add(new THREE.HemisphereLight(0xd8d5cb, 0x383630, 1.05));
scene.add(new THREE.AmbientLight(0x8c8980, 0.48));
const anim: {
  reds: THREE.PointLight[];
  redMats: THREE.MeshStandardMaterial[];
  cams: { p: THREE.Object3D; b: number; d: THREE.MeshStandardMaterial }[];
  panels: THREE.MeshStandardMaterial[];
  terms: THREE.MeshStandardMaterial[];
  scanners: THREE.MeshStandardMaterial[];
} = { reds: [], redMats: [], cams: [], panels: [], terms: [], scanners: [] };

/* ---------- materials & shared geometry ---------- */

const concrete = new THREE.MeshStandardMaterial({
  map: proceduralRoughConcrete('#969187', 512, 2, 2),
  roughness: 0.98
});

const floorMat = new THREE.MeshStandardMaterial({
  map: proceduralRoughConcrete('#969187', 512, 4, 4),
  roughness: 0.96,
  metalness: 0.02
});

const ceilMat = new THREE.MeshStandardMaterial({ map: plaster('#625f58'), roughness: 1 });
const steel = new THREE.MeshStandardMaterial({ color: 0x6b7178, roughness: 0.5, metalness: 0.7 });
const darkSteel = new THREE.MeshStandardMaterial({ color: 0x32363d, roughness: 0.55, metalness: 0.6 });
const cabinetMat = new THREE.MeshStandardMaterial({ color: 0x4c5048, roughness: 0.62, metalness: 0.55 });
const drawerMat = new THREE.MeshStandardMaterial({ color: 0x62665b, roughness: 0.62, metalness: 0.58 });
const handleMat = new THREE.MeshStandardMaterial({ color: 0x22252a, roughness: 0.4, metalness: 0.8 });
const crateMat = new THREE.MeshStandardMaterial({ color: 0x716850, roughness: 0.95 });
const paperMat = new THREE.MeshStandardMaterial({ color: 0xe8e0c8, roughness: 1 });
const woodMat = new THREE.MeshStandardMaterial({ color: 0x5a3b22, roughness: 0.7 });
const brass = new THREE.MeshStandardMaterial({ color: 0xb8863b, roughness: 0.35, metalness: 0.85 });

const vWallGeo = new THREE.BoxGeometry(0.55, H, CELL + 0.55);
const hWallGeo = new THREE.BoxGeometry(CELL + 0.55, H, 0.55);
const cabBodyGeo = new THREE.BoxGeometry(0.55, 1.35, 0.6);
const cabDrawGeo = new THREE.BoxGeometry(0.47, 0.27, 0.04);
const cabHandGeo = new THREE.BoxGeometry(0.18, 0.035, 0.05);
const crateGeo = new THREE.BoxGeometry(0.75, 0.75, 0.75);
const panelGeo = new THREE.BoxGeometry(1.9, 0.07, 0.65);

/* ---------- room shell ---------- */
const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), floorMat);
floor.rotation.x = -Math.PI / 2;
scene.add(floor);
const ceil = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), ceilMat);
ceil.rotation.x = Math.PI / 2;
ceil.position.y = H;
scene.add(ceil);
for (const [x, z, w, dep] of [
  [0, -(HALF + 0.3), HALF * 2 + 1.2, 0.6], [0, HALF + 0.3, HALF * 2 + 1.2, 0.6],
  [-(HALF + 0.3), 0, 0.6, HALF * 2 + 1.2], [HALF + 0.3, 0, 0.6, HALF * 2 + 1.2],
] as const) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, H, dep), concrete);
  m.position.set(x, H / 2, z);
  scene.add(m);
}
COL.push({ minX: -1e3, maxX: 1e3, minZ: HALF - 0.05, maxZ: 1e3 });
COL.push({ minX: -1e3, maxX: 1e3, minZ: -1e3, maxZ: -HALF + 0.05 });
COL.push({ minX: -1e3, maxX: -HALF + 0.05, minZ: -1e3, maxZ: 1e3 });
COL.push({ minX: HALF - 0.05, maxX: 1e3, minZ: -1e3, maxZ: 1e3 });

/* ---------- open archive floor plan ---------- */
// Deliberately omit randomized interior maze walls. The reference is one connected
// records room with a central aisle, pillars and storage rows, not a maze of partitions.
// The procedural maze is retained only to distribute dressing and puzzle cupboards.

/* ---------- structural concrete pillars ---------- */
const pillarMat = new THREE.MeshStandardMaterial({ map: concreteWall('#77736b'), color: 0xaaa59a, roughness: 0.98 });
for (const [x,z] of [[-5.7,-4.2],[-5.7,3.8],[0.2,-4.2],[0.2,3.8],[5.6,-4.2],[5.6,3.8]] as const) {
  
const pillars = [
  { x: -5.7, z: -4.2, width: 5.65, depth: 0.82 },
  { x: -5.7, z:  3.8, width: 1.05, depth: 0.72 },
  { x:  0.2, z: -4.2, width: 0.78, depth: 0.65 },
  { x:  0.2, z:  3.8, width: 1.15, depth: 0.90 },
  { x:  5.6, z: -4.2, width: 0.72, depth: 1.05 },
  { x:  5.6, z:  3.8, width: 0.92, depth: 0.68 },
];

for (const p of pillars) {
  const pillar = new THREE.Mesh(
    new THREE.BoxGeometry(p.width, H, p.depth),
    pillarMat
  );

  pillar.position.set(p.x, H / 2, p.z);
  scene.add(pillar);

  // Register collision bounds for each pillar.
  COL.push({
    minX: p.x - p.width / 2,
    maxX: p.x + p.width / 2,
    minZ: p.z - p.depth / 2,
    maxZ: p.z + p.depth / 2,
  });
}

  COL.push({minX:x-0.48,maxX:x+0.48,minZ:z-0.48,maxZ:z+0.48});
}

/* ---------- ceiling: fluorescent panels + point lights + pipes ---------- */
for (let i = 0; i < GRID; i++) {
  for (let j = 0; j < GRID; j++) {
    if ((i + j) % 2 !== 0) continue;
    const pm = new THREE.MeshStandardMaterial({ color: 0xcfd8e4, emissive: 0xdfe9f4, emissiveIntensity: 1.8 });
    const p = new THREE.Mesh(panelGeo, pm);
    p.position.set(cxOf(i), H - 0.09, czOf(j));
    p.rotation.y = (i * 7 + j) % 3 === 0 ? Math.PI / 2 : 0;
    scene.add(p);
    anim.panels.push(pm);
    if (i % 3 === 1 && j % 3 === 1) {
      const l = new THREE.PointLight(0xdde2e6, 1.15, 10, 1.6);
      l.position.set(cxOf(i), H - 0.6, czOf(j));
      scene.add(l);
    }
  }
}
const pipeMatA = new THREE.MeshStandardMaterial({ color: 0x5a3f34, roughness: 0.6, metalness: 0.5 });
const pipeMatB = new THREE.MeshStandardMaterial({ color: 0x46505a, roughness: 0.5, metalness: 0.6 });
for (const [z, mat] of [[-7.2, pipeMatA], [0, pipeMatB], [7.2, pipeMatA]] as const) {
  const p = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, HALF * 2), mat);
  p.rotation.z = Math.PI / 2;
  p.position.set(0, H - 0.24, z);
  scene.add(p);
}
for (const x of [-6.5, 6.5]) {
  const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, HALF * 2), pipeMatB);
  p.rotation.x = Math.PI / 2;
  p.position.set(x, H - 0.38, 0);
  scene.add(p);
}

/* ---------- the four evidence cupboards (all scanners the SAME red) ---------- */
const NAMES = ['DELACROIX', 'HALE', 'VOROS', 'OKONKWO'];
const cabCells = pickFar(maze, 4);
const activeIdx = ri(4);
const cupboards: { x: number; z: number; name: string; active: boolean }[] = [];
const hazardMat = new THREE.MeshStandardMaterial({ color: 0x9a8326, roughness: 1 });
cabCells.forEach(([i, j], idx) => {
  const open = ([0, 1, 2, 3] as Dir[]).filter((d) => !dirClosed(i, j, d));
  const wall = opposite(open[0] ?? 3);
  const s = wallSpot(i, j, wall, 0.62);
  const g = new THREE.Group();
  g.position.set(s.x, 0, s.z);
  g.rotation.y = s.ry;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.35, 0.55), darkSteel);
  frame.position.y = 1.175;
  g.add(frame);
  for (const sgn of [-1, 1]) {
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.64, 2.05, 0.07), new THREE.MeshStandardMaterial({ color: 0x4a505a, roughness: 0.5, metalness: 0.6 }));
    leaf.position.set(sgn * 0.35, 1.12, 0.29);
    g.add(leaf);
    for (let vslat = 0; vslat < 3; vslat++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.03), handleMat);
      slat.position.set(sgn * 0.35, 0.5 + vslat * 0.16, 0.33);
      g.add(slat);
    }
    const hnd = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.26), steel);
    hnd.position.set(sgn * 0.08, 1.25, 0.34);
    g.add(hnd);
  }
  const plate = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.2, 0.05), steel);
  plate.position.set(0, 2.5, 0.24);
  g.add(plate);
  // Neutral scanner: no red glow or visual indication of the active puzzle.
const scanMat = new THREE.MeshStandardMaterial({
  color: 0x55564f,
  roughness: 0.85,
  metalness: 0.2,
  emissive: 0x000000,
  emissiveIntensity: 0
});

const scan = new THREE.Mesh(
  new THREE.PlaneGeometry(0.18, 0.24),
  scanMat
);

scan.position.set(0.55, 1.55, 0.33);
g.add(scan);
anim.scanners.push(scanMat);
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.04), darkSteel);
  pad.position.set(0.55, 1.53, 0.3);
  g.add(pad);
  scene.add(g);
  // worn hazard patch on the floor in front
  const hz = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.55), hazardMat);
  hz.rotation.x = -Math.PI / 2;
  hz.rotation.z = -s.ry;
  hz.position.set(s.x + Math.sin(s.ry) * 0.85, 0.012, s.z + Math.cos(s.ry) * 0.85);
  scene.add(hz);
  collideAt(s.x, s.z, wall, 0.8, 0.34);
  cupboards.push({ x: s.x, z: s.z, name: NAMES[idx]!, active: idx === activeIdx });
});
const isCabCell = (i: number, j: number) => cabCells.some(([a, b]) => a === i && b === j);
const isSpawnCell = (i: number, j: number) => i === SPAWN[0] && j === SPAWN[1];

/* ---------- decoy clutter: filing cabinets, dead terminals, crates ---------- */
const filingBank = (i: number, j: number, d: Dir) => {
  const k = 2 + ri(2);
  const s = wallSpot(i, j, d, 0.68);
  const g = new THREE.Group();
  g.position.set(s.x, 0, s.z);
  g.rotation.y = s.ry;
  for (let t = 0; t < k; t++) {
    const lx = (t - (k - 1) / 2) * 0.6;
    const body = new THREE.Mesh(cabBodyGeo, cabinetMat);
    body.position.set(lx, 0.675, 0);
    g.add(body);
    for (let dr = 0; dr < 4; dr++) {
      const f = new THREE.Mesh(cabDrawGeo, drawerMat);
      f.position.set(lx, 0.22 + dr * 0.31, 0.31);
      g.add(f);
      const hn = new THREE.Mesh(cabHandGeo, handleMat);
      hn.position.set(lx, 0.3 + dr * 0.31, 0.33);
      g.add(hn);
    }
    if (ri(3) === 0) { // a pulled-out drawer with spilled files
      const out = new THREE.Mesh(cabDrawGeo, drawerMat);
      out.position.set(lx, 0.22 + ri(4) * 0.31, 0.45);
      g.add(out);
      const pp = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.015, 0.42), paperMat);
      pp.position.set(lx + rf(-0.2, 0.2), 0.01, rf(0.55, 0.8));
      pp.rotation.y = rf(-0.4, 0.4);
      g.add(pp);
    }
  }
  scene.add(g);
  collideAt(s.x, s.z, d, k * 0.3 + 0.08, 0.36);
};
const terminal = (i: number, j: number, d: Dir) => {
  const s = wallSpot(i, j, d, 0.62);
  const g = new THREE.Group();
  g.position.set(s.x, 0, s.z);
  g.rotation.y = s.ry;
  g.rotation.z = ri(3) === 0 ? 0.05 : 0; // some units knocked askew
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.95, 0.5), darkSteel);
  base.position.y = 0.475;
  g.add(base);
  const screenMat = new THREE.MeshStandardMaterial({ color: 0x0c1410, emissive: 0x7dff9e, emissiveIntensity: 0.4, roughness: 0.35 });
  const scr = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 0.07), screenMat);
  scr.position.set(0, 1.24, 0.06);
  scr.rotation.x = -0.3;
  g.add(scr);
  const kb = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.05, 0.3), steel);
  kb.position.set(0, 0.98, 0.32);
  kb.rotation.x = 0.12;
  g.add(kb);
  scene.add(g);
  anim.terms.push(screenMat);
  collideAt(s.x, s.z, d, 0.5, 0.42);
};
const crates = (i: number, j: number, dx: number, dz: number) => {
  const X = cxOf(i) + dx * (CELL / 2 - 0.85), Z = czOf(j) + dz * (CELL / 2 - 0.85);
  const n = 1 + ri(3);
  for (let t = 0; t < n; t++) {
    const c = new THREE.Mesh(crateGeo, crateMat);
    c.position.set(X + (t === 1 ? 0.55 * -dx : 0), 0.375 + (t === 2 ? 0.76 : 0), Z + (t === 1 ? 0.3 * -dz : 0));
    c.rotation.y = rf(-0.2, 0.2);
    scene.add(c);
  }
  COL.push({ minX: X - 0.85, maxX: X + 0.85, minZ: Z - 0.85, maxZ: Z + 0.85 });
};
const beacon = (i: number, j: number, d: Dir) => {
  const s = wallSpot(i, j, d, 0.34);
  const m = new THREE.MeshStandardMaterial({ color: 0x3a0000, emissive: 0xff1e1e, emissiveIntensity: 0.8 });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), m);
  dome.position.set(s.x, H - 0.55, s.z);
  dome.rotation.set(Math.PI / 2, 0, 0);
  dome.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), s.ry);
  scene.add(dome);
  const l = new THREE.PointLight(0xf5f9ff, 4.8, 22, 1.2);
  l.position.set(s.x + Math.sin(s.ry) * 0.25, H - 0.6, s.z + Math.cos(s.ry) * 0.25);
  scene.add(l);
  anim.reds.push(l);
  anim.redMats.push(m);
};
const camUnit = (i: number, j: number, d: Dir) => {
  const s = wallSpot(i, j, d, 0.4);
  const p = new THREE.Object3D();
  p.position.set(s.x, H - 0.6, s.z);
  p.rotation.y = s.ry;
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 0.42), steel);
  body.position.z = 0.3;
  p.add(body);
  const dm = new THREE.MeshStandardMaterial({ color: 0x3a0000, emissive: 0xff2a2a, emissiveIntensity: 1 });
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), dm);
  led.position.set(0.09, 0.06, 0.5);
  p.add(led);
  scene.add(p);
  anim.cams.push({ p, b: s.ry, d: dm });
};

let nBanks = 0, nTerms = 0, nCrates = 0;
for (let i = 0; i < GRID; i++) {
  for (let j = 0; j < GRID; j++) {
    if (isSpawnCell(i, j) || isCabCell(i, j)) continue;
    for (const d of [0, 1, 2, 3] as Dir[]) {
      if (!dirClosed(i, j, d)) continue;
      const r = Math.random();
      if (r < 0.16 && nBanks < 12) { filingBank(i, j, d); nBanks++; }
      else if (r < 0.24 && nTerms < 4) { terminal(i, j, d); nTerms++; }
    }
    for (const [dx, dz, dA, dB] of [[-1, -1, 0, 2], [-1, 1, 0, 3], [1, -1, 1, 2], [1, 1, 1, 3]] as const) {
      if (nCrates < 7 && Math.random() < 0.07 && dirClosed(i, j, dA as Dir) && dirClosed(i, j, dB as Dir)) {
        crates(i, j, dx, dz);
        nCrates++;
      }
    }
  }
}
let nBeacons = 0, nCams = 0;
while (nBeacons < 4) {
  const i = ri(GRID), j = ri(GRID);
  if (isSpawnCell(i, j)) continue;
  const closed = ([0, 1, 2, 3] as Dir[]).filter((d) => dirClosed(i, j, d));
  if (closed.length) { beacon(i, j, closed[ri(closed.length)]!); nBeacons++; }
}
while (nCams < 4) {
  const i = ri(GRID), j = ri(GRID);
  if (isSpawnCell(i, j)) continue;
  const closed = ([0, 1, 2, 3] as Dir[]).filter((d) => dirClosed(i, j, d));
  if (closed.length) { camUnit(i, j, closed[ri(closed.length)]!); nCams++; }
}

/* ---------- spawn cell: the investigator's corner (cork board + desk) ---------- */
{
  const bx = cxOf(SPAWN[0]);
  const board = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.9, 0.08), new THREE.MeshStandardMaterial({ color: 0x8a6a3a, roughness: 1 }));
  board.position.set(bx, 2.35, HALF - 0.36);
  scene.add(board);
  const pins: THREE.Vector3[] = [];
  for (let i = 0; i < 7; i++) {
    const px = bx - 1.2 + (i % 4) * 0.8, py = 2.8 - Math.floor(i / 4) * 0.85;
    const card = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.58), i % 2 ? paperMat : new THREE.MeshStandardMaterial({ map: mapSheet(), roughness: 1 }));
    card.position.set(px, py, HALF - 0.41);
    card.rotation.set(0, Math.PI, rf(-0.1, 0.1));
    scene.add(card);
    pins.push(new THREE.Vector3(px, py, HALF - 0.43));
  }
  const stringMat = new THREE.LineBasicMaterial({ color: 0xd23b3b });
  for (let i = 0; i < pins.length - 1; i++) {
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([pins[i]!, pins[(i + 3) % pins.length]!]), stringMat));
  }
  // desk with the green banker's lamp
  const g = new THREE.Group();
  g.position.set(bx - 1.6, 0, czOf(SPAWN[1]) + 1.1);
  g.rotation.y = 0.3;
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 0.8), woodMat);
  top.position.y = 0.78;
  g.add(top);
  for (const [lx, lz] of [[-0.7, -0.32], [0.7, -0.32], [-0.7, 0.32], [0.7, 0.32]] as const) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.78, 0.08), handleMat);
    leg.position.set(lx, 0.39, lz);
    g.add(leg);
  }
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.3), brass);
  stem.position.set(0.5, 0.98, 0);
  g.add(stem);
  const shadeMat = new THREE.MeshStandardMaterial({ color: 0x1c5c3a, emissive: 0x2fd07a, emissiveIntensity: 1.3, roughness: 0.5 });
  const lampShade = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 20, 1, true), shadeMat);
  lampShade.rotation.z = Math.PI / 2;
  lampShade.position.set(0.5, 1.13, 0);
  g.add(lampShade);
  for (let i = 0; i < 3; i++) {
    const pp = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.01, 0.4), paperMat);
    pp.position.set(-0.4 + rf(0, 0.3), 0.83 + i * 0.012, rf(-0.1, 0.1));
    pp.rotation.y = rf(-0.2, 0.2);
    g.add(pp);
  }
  scene.add(g);
  COL.push({ minX: g.position.x - 0.95, maxX: g.position.x + 0.95, minZ: g.position.z - 0.75, maxZ: g.position.z + 0.75 });
  const warm = new THREE.PointLight(0xffd9a0, 1.3, 8, 1.6);
  warm.position.set(bx - 1.2, 2.4, czOf(SPAWN[1]) + 0.8);
  scene.add(warm);
}

/* ---------- IMAGE DRESSING: fill the archive to match the reference photo ---------- */
{
  const cardMat = new THREE.MeshStandardMaterial({ map: cardboard(), roughness: 0.95 });
  const oliveMat = new THREE.MeshStandardMaterial({ color: 0x5c6047, roughness: 0.5, metalness: 0.5 });
  const rugMat = new THREE.MeshStandardMaterial({ map: rug(), roughness: 1 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xb02020, roughness: 0.4, metalness: 0.3 });
  const conduitMat = new THREE.MeshStandardMaterial({ color: 0x8a8f96, roughness: 0.5, metalness: 0.6 });

  const addBox = (x: number, y: number, z: number, sz: number, ry: number): number => {
    const hgt = sz * rf(0.7, 0.95);
    const m = new THREE.Mesh(new THREE.BoxGeometry(sz, hgt, sz * rf(0.85, 1.0)), cardMat);
    m.position.set(x, y + hgt / 2, z); m.rotation.y = ry + rf(-0.2, 0.2);
    scene.add(m); return hgt;
  };
  const boxStack = (x: number, z: number, ry: number) => {
    let y = 0; const n = 1 + ri(3);
    for (let k = 0; k < n; k++) { const sz = rf(0.5, 0.72); y += addBox(x, y, z, sz, ry); }
    COL.push({ minX: x - 0.45, maxX: x + 0.45, minZ: z - 0.45, maxZ: z + 0.45 });
  };
  const cart = (x: number, z: number, ry: number) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.06, 0.66), steel); top.position.y = 0.72; g.add(top);
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.06, 0.66), steel); shelf.position.y = 0.36; g.add(shelf);
    for (const [sx, sz] of [[-0.5, -0.28], [0.5, -0.28], [-0.5, 0.28], [0.5, 0.28]] as const) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.72), handleMat); leg.position.set(sx, 0.36, sz); g.add(leg);
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 10), handleMat); wheel.rotation.x = Math.PI / 2; wheel.position.set(sx, 0.06, sz); g.add(wheel);
    }
    const n = 1 + ri(2);
    for (let k = 0; k < n; k++) { const sz = rf(0.4, 0.55); const m = new THREE.Mesh(new THREE.BoxGeometry(sz, sz * 0.8, sz), cardMat); m.position.set(rf(-0.3, 0.3), 0.72 + sz * 0.4, rf(-0.15, 0.15)); m.rotation.y = rf(-0.3, 0.3); g.add(m); }
    scene.add(g);
    COL.push({ minX: x - 0.62, maxX: x + 0.62, minZ: z - 0.42, maxZ: z + 0.42 });
  };
  
const lockerBank = (
  x: number,
  z: number,
  rotationY: number,
  columns = 8
) => {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotationY;

  const width = 0.68;
  const height = 2.35;
  const depth = 0.62;
  const rows = 4;

  
const bodyMat = new THREE.MeshStandardMaterial({
  color: 0x41443b,
  roughness: 0.38,
  metalness: 0.85
});

const doorMat = new THREE.MeshStandardMaterial({
  color: 0x505248,
  roughness: 0.3,
  metalness: 0.9
});

const edgeMat = new THREE.MeshStandardMaterial({
  color: 0x292c26,
  roughness: 0.42,
  metalness: 0.8
});

  const labelMat = new THREE.MeshStandardMaterial({
    color: 0x777366,
    roughness: 0.7,
    metalness: 0.35
  });

  const handleMatLocal = new THREE.MeshStandardMaterial({
  color: 0x99998d,
  roughness: 0.22,
  metalness: 0.95
});

  const totalWidth = columns * width;

  // Continuous cabinet backing and top/bottom rails.
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(totalWidth, height, depth),
    bodyMat
  );
  body.position.set(0, height / 2, 0);
  g.add(body);

  for (let c = 0; c < columns; c++) {
    const doorX = -totalWidth / 2 + width * (c + 0.5);

    for (let r = 0; r < rows; r++) {
      const doorH = height / rows - 0.035;
      const doorY = 0.025 + r * (height / rows) + doorH / 2;


      // Raised door panel.
      const door = new THREE.Mesh(
        new THREE.BoxGeometry(width - 0.045, doorH, 0.035),
        doorMat
      );

      // Add this immediately after the door is created.
const highlight = new THREE.Mesh(
  new THREE.BoxGeometry(0.012, doorH * 0.82, 0.008),
  new THREE.MeshStandardMaterial({
    color: 0x858578,
    roughness: 0.28,
    metalness: 0.85
  })
);

highlight.position.set(
  doorX - width * 0.36,
  doorY,
  depth / 2 + 0.065
);

g.add(highlight);
      door.position.set(doorX, doorY, depth / 2 + 0.018);
      g.add(door);

      // Narrow inset border around each door.
      const borderZ = depth / 2 + 0.04;
      const doorW = width - 0.075;

      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(
          new THREE.BoxGeometry(0.018, doorH - 0.035, 0.012),
          edgeMat
        );
        rail.position.set(
          doorX + side * (doorW / 2),
          doorY,
          borderZ
        );
        g.add(rail);
      }

      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(
          new THREE.BoxGeometry(doorW, 0.018, 0.012),
          edgeMat
        );
        rail.position.set(
          doorX,
          doorY + side * (doorH / 2 - 0.018),
          borderZ
        );
        g.add(rail);
      }

      // Small metal label holder near the top of each door.
      const label = new THREE.Mesh(
        new THREE.BoxGeometry(0.17, 0.075, 0.018),
        labelMat
      );
      label.position.set(
        doorX - 0.055,
        doorY + doorH * 0.25,
        depth / 2 + 0.055
      );
      g.add(label);

      // Vertical pull handle and latch.
      const handle = new THREE.Mesh(
        new THREE.BoxGeometry(0.035, 0.13, 0.035),
        handleMatLocal
      );
      handle.position.set(
        doorX + width * 0.25,
        doorY,
        depth / 2 + 0.075
      );
      g.add(handle);

      const latch = new THREE.Mesh(
        new THREE.BoxGeometry(0.075, 0.035, 0.025),
        edgeMat
      );
      latch.position.set(
        doorX + width * 0.25,
        doorY - 0.09,
        depth / 2 + 0.065
      );
      g.add(latch);

      // Two small hinges on the left edge.
      for (const hingeY of [doorY - doorH * 0.32, doorY + doorH * 0.32]) {
        const hinge = new THREE.Mesh(
          new THREE.BoxGeometry(0.035, 0.075, 0.025),
          handleMatLocal
        );
        hinge.position.set(
          doorX - width * 0.43,
          hingeY,
          depth / 2 + 0.055
        );
        g.add(hinge);
      }
    }
  }

  // Vertical dividers between locker columns.
  for (let c = 0; c <= columns; c++) {
    const divider = new THREE.Mesh(
      new THREE.BoxGeometry(0.035, height + 0.04, depth + 0.035),
      edgeMat
    );
    divider.position.set(
      -totalWidth / 2 + c * width,
      height / 2,
      0
    );
    g.add(divider);
  }

  scene.add(g);

  // Conservative collision bounds for the entire bank.
  const halfW = totalWidth / 2;
  const halfD = depth / 2 + 0.12;
  const cos = Math.abs(Math.cos(rotationY));
  const sin = Math.abs(Math.sin(rotationY));
  const extentX = halfW * cos + halfD * sin;
  const extentZ = halfW * sin + halfD * cos;

  COL.push({
    minX: x - extentX,
    maxX: x + extentX,
    minZ: z - extentZ,
    maxZ: z + extentZ
  });
};

  const extinguisher = (i: number, j: number, d: Dir) => {
    const s = wallSpot(i, j, d, 0.28); const g = new THREE.Group(); g.position.set(s.x, 0.95, s.z); g.rotation.y = s.ry;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.5, 14), redMat); g.add(body);
    const nk = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.12), handleMat); nk.position.y = 0.3; g.add(nk);
    scene.add(g);
  };

  let boxes = 0, carts = 0, exts = 0, rugs = 0;
  for (let i = 0; i < GRID; i++) for (let j = 0; j < GRID; j++) {
    if (isSpawnCell(i, j) || isCabCell(i, j)) continue;
    const closed = ([0, 1, 2, 3] as Dir[]).filter((d) => dirClosed(i, j, d));
    const openN = 4 - closed.length;
    const r = Math.random();
    if (boxes < 14 && closed.length && r < 0.30) { const s = wallSpot(i, j, closed[ri(closed.length)]!, 0.55); boxStack(s.x, s.z, s.ry); boxes++; }
    else if (exts < 3 && closed.length && r < 0.36) { extinguisher(i, j, closed[ri(closed.length)]!); exts++; }
    if (carts < 3 && openN >= 2 && Math.random() < 0.09) { cart(cxOf(i) + rf(-0.6, 0.6), czOf(j) + rf(-0.6, 0.6), rf(0, 6)); carts++; }
    if (rugs < 2 && openN >= 2 && Math.random() < 0.06) { const rm = new THREE.Mesh(new THREE.PlaneGeometry(rf(2, 3), rf(1.4, 2)), rugMat); rm.rotation.x = -Math.PI / 2; rm.rotation.z = rf(0, 6); rm.position.set(cxOf(i), 0.011, czOf(j)); scene.add(rm); rugs++; }
  }

  // Fixed industrial archive locker banks.
// The room boundary is at +/- HALF (11.4 units).
// Front faces point toward the center of the room.

const lockerWall = HALF - 0.45;

// North wall: two banks with a central gap.
lockerBank(-5.5, -lockerWall, 0, 8);
lockerBank( 5.5, -lockerWall, 0, 8);

// Side walls: banks face inward, leaving the middle floor open.
lockerBank(-lockerWall, 0, Math.PI / 2, 8);
lockerBank( lockerWall, 0, -Math.PI / 2, 8);

  // wall signage on the boundary walls (inner faces)
  const signMesh = (kind: string, x: number, y: number, z: number, ry: number, wq: number, hq: number) => {
    const fr = new THREE.Mesh(new THREE.BoxGeometry(wq + 0.12, hq + 0.12, 0.05), darkSteel);
    fr.position.set(x - Math.sin(ry) * 0.02, y, z - Math.cos(ry) * 0.02); fr.rotation.y = ry; scene.add(fr);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(wq, hq), new THREE.MeshStandardMaterial({ map: signTex(kind), roughness: 0.8, emissive: 0x111111, emissiveIntensity: 0.18 }));
    m.position.set(x, y, z); m.rotation.y = ry; scene.add(m);
  };
  signMesh('sector', cxOf(2), 2.45, HALF - 0.32, Math.PI, 1.6, 1.2);
  signMesh('protocol', cxOf(2) + 1.9, 1.95, HALF - 0.32, Math.PI, 1.5, 1.1);
  signMesh('evidence', HALF - 0.32, 2.55, czOf(3), -Math.PI / 2, 1.7, 0.7);
  signMesh('a2', -HALF + 0.32, 2.4, czOf(5), Math.PI / 2, 1.0, 0.8);
  signMesh('a2', cxOf(4), 2.4, -HALF + 0.32, 0, 1.0, 0.8);

  // exposed conduit bundles just under the ceiling
  for (const z of [-8, -3, 3, 8]) for (let b = 0; b < 3; b++) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, HALF * 2), conduitMat);
    p.rotation.z = Math.PI / 2; p.position.set(0, H - 0.16 - b * 0.09, z + b * 0.06); scene.add(p);
  }
}

/* ---------- the puzzle: regenerated every playthrough ---------- */
const puzzle = genPuzzle();
const CODE = puzzle.code;
console.debug('[archive] ledger code (dev):', CODE);
{
  const ul = $('clues');
  puzzle.clues.forEach((c, k) => {
    const li = document.createElement('li');
    li.textContent = `${k + 1} — ${c}`;
    ul.appendChild(li);
  });
  $('wincode').textContent = CODE;
}

/* ---------- controls: arrow keys + WASD + mouse ---------- */
const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
const keys: Record<string, boolean> = {};
addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (MOVE_KEYS.has(e.code)) e.preventDefault(); // stop arrow keys scrolling the page
  if (e.code === 'KeyE' && nearCab && !paused) examine(nearCab);
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k of Object.keys(keys)) keys[k] = false; });
const hit = (x: number, z: number) => COL.some((c) => x + PR > c.minX && x - PR < c.maxX && z + PR > c.minZ && z - PR < c.maxZ);
const fwd = new THREE.Vector3(), rt = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

let nearCab: (typeof cupboards)[number] | null = null;
let paused = false;
function updateProx() {
  const p = camera.position;
  let best: (typeof cupboards)[number] | null = null, bd = 2.6;
  for (const c of cupboards) {
    const d = Math.hypot(p.x - c.x, p.z - c.z);
    if (d < bd) { bd = d; best = c; }
  }
  nearCab = best;
  const el = $('prompt');
  if (best && !paused) {
    el.style.display = 'block';
    el.textContent = `[E]  Scan cupboard — ${best.name}`; // no status shown: every scanner looks the same
  } else el.style.display = 'none';
}
let bt: number | undefined;
function banner(t: string) {
  const b = $('banner');
  b.textContent = t;
  b.style.display = 'block';
  clearTimeout(bt);
  bt = window.setTimeout(() => (b.style.display = 'none'), 4600);
}
// Each cabinet is labelled with a name from the network — and its role. The
// purged units still show the dossier line, so the player learns who's who
// here (needed later to match faces to names in the Operations Wing).
const DOSSIER: Record<string, string> = {
  DELACROIX: 'Sen. M. Delacroix — appropriations committee. Signs the money.',
  HALE: 'Judge R. Hale — blocked three extradition requests.',
  VOROS: 'V. Voros — shipping magnate, fourteen shell firms.',
  OKONKWO: 'Dir. A. Okonkwo — port authority. Waved the night shipments through.',
};
function examine(c: (typeof cupboards)[number]) {
  if (c.active) openPuzzle();
  else {
    Snd.paper(); banner(`CABINET ${c.name} — SCANNER PURGED\n${DOSSIER[c.name] ?? 'File stripped.'}\nThe record's gone, but the name — and what they did — stays with you.`);
    Journal.add('clue', 'cab:' + c.name, 1, `Purged cabinet — ${c.name}`, DOSSIER[c.name] ?? 'File stripped.');
  }
}

function openPuzzle() {
  paused = true;
  Snd.click();
  controls.unlock();
  $('puzzle').style.display = 'flex';
  ($('answer') as HTMLInputElement).value = '';
  $('feedback').textContent = '';
  setTimeout(() => ($('answer') as HTMLInputElement).focus(), 50);
}
$('cancel').addEventListener('click', () => { $('puzzle').style.display = 'none'; paused = false; controls.lock(); });
$('submit').addEventListener('click', solve);
$('answer').addEventListener('keydown', (e) => { if ((e as KeyboardEvent).code === 'Enter') solve(); });
function solve() {
  const v = (($('answer') as HTMLInputElement).value || '').trim();
  if (v === CODE) {
    Snd.record(); $('puzzle').style.display = 'none'; $('win').style.display = 'flex'; paused = true;
    // the classified record: every name, every role — and the four marks
    const ul = $('ledgernames'); ul.innerHTML = '';
    for (const c of NETWORK) { const li = document.createElement('li'); li.innerHTML = `${c.name} — ${c.role} <b style="color:#e6c15a">· ${MARK_LABEL[MARKS[c.key]!]}</b>`; ul.appendChild(li); }
    { const li = document.createElement('li'); li.innerHTML = `${INSIDER.name} — ${INSIDER.role} <b style="color:#ff8a8a">· no mark</b>`; ul.appendChild(li); }
    Journal.add('evidence', 'rec1', 1, 'RECORD 1 · The Black Ledger (classified)', ledgerText(MARKS));
    Journal.secure(1);
    Journal.answer('who', 'Delacroix, Hale, Vöros, Okonkwo — and Cmdr. L. Reyes of Dad\'s own Coast Guard. (Black Ledger)');
    Journal.ask('how', Q.how); Journal.ask('inside', Q.inside);
    Journal.objective('Descend to the sea caves — RECORD 2, The Routes. The ledger marks are cut into the sluice gates there.');
  }
  else {
    Snd.fail();
    $('feedback').textContent = 'ACCESS DENIED — the digits do not fit the clues. Re-check.';
    ($('answer') as HTMLInputElement).value = '';
    ($('answer') as HTMLInputElement).focus();
  }
}

/* ---------- pointer lock (guarded; diagnostics if the browser denies it) ---------- */
let lockPending = false;
let audioOn = false;
let tapePlayed = false;
function requestLock() {
  Snd.init();
  // Dad's field log is running on the investigator's desk when you walk in
  if (!tapePlayed) {
    tapePlayed = true;
    window.setTimeout(() => playTape(TAPES.archive.id, 1, TAPES.archive.title, TAPES.archive.lines), 1500);
    Journal.add('clue', 'clue:marks', 1, 'Four marks, one exception', 'Dad marked four names in the ledger — anchor, wave, shell, star — the same marks cut into the sluice gates of the tide room. The fifth name has no mark: "He wears the same uniform I do."', true);
  }
  if (!audioOn && Snd.ready) { audioOn = true; Snd.theme('archive'); }
  if (fb.state.active) { fb.enter(); return; }   // pointer lock is denied here
  if (lockPending || controls.isLocked) return;
  lockPending = true;
  try { controls.lock(); } catch { lockPending = false; }
}
$('start').addEventListener('click', requestLock);
$('tonext').addEventListener('click', () => { window.location.href = 'routes.html?t0=' + (sessionStorage.getItem('lp_start') || ''); });
(window as unknown as { __enterArchive?: () => void }).__enterArchive = requestLock;
controls.addEventListener('lock', () => {
  lockPending = false;
  console.log('[pointer lock] engaged — WASD/arrows should move now');
  $('start').style.display = 'none';
  $('crosshair').style.display = 'block';
});
controls.addEventListener('unlock', () => {
  lockPending = false;
  console.log('[pointer lock] released');
  if (!paused) $('start').style.display = 'flex';
  $('crosshair').style.display = 'none';
  $('prompt').style.display = 'none';
});
document.addEventListener('pointerlockerror', () => {
  lockPending = false;
  console.error('[pointer lock] request DENIED by the browser — switching to drag-look mode.');
  // the click that failed is still a valid user gesture: enter fallback now
  if (fb.state.active && !paused) fb.enter();
});
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
});

/* ---------- render loop ---------- */
const clock = new THREE.Clock();
function loop() {
  const dt = Math.min(0.05, clock.getDelta());
  const t = clock.getElapsedTime();
  if ((controls.isLocked || fb.state.playing) && !paused) {
    const f = (keys['KeyW'] || keys['ArrowUp'] ? 1 : 0) - (keys['KeyS'] || keys['ArrowDown'] ? 1 : 0);
    const s = (keys['KeyD'] || keys['ArrowRight'] ? 1 : 0) - (keys['KeyA'] || keys['ArrowLeft'] ? 1 : 0);
    if (f || s) {
      camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize(); rt.crossVectors(fwd, UP).normalize();
      const mx = fwd.x * f + rt.x * s, mz = fwd.z * f + rt.z * s;
      const l = Math.hypot(mx, mz) || 1, sp = 4.0 * dt;
      const nx = camera.position.x + (mx / l) * sp, nz = camera.position.z + (mz / l) * sp;
      if (!hit(nx, camera.position.z)) camera.position.x = nx;
      if (!hit(camera.position.x, nz)) camera.position.z = nz;
    }
    camera.position.y = 1.65;
  }
  updateProx();
  const pulse = 0.5 + 0.5 * Math.sin(t * 2.1);
  anim.reds.forEach((l, i) => (l.intensity = 0.5 + pulse * 1.1 + Math.sin(t * 6 + i) * 0.1));
  anim.redMats.forEach((m) => (m.emissiveIntensity = 0.5 + pulse));
  anim.scanners.forEach((m) => (m.emissiveIntensity = 0.7 + pulse * 0.5)); // all four pulse identically
  anim.cams.forEach((c, i) => {
    c.p.rotation.y = c.b + Math.sin(t * 0.5 + i) * 0.5;
    c.d.emissiveIntensity = Math.sin(t * 3 + i) > 0 ? 1.3 : 0.15;
  });
  anim.panels.forEach((m, i) => {
    let v = 1.45 + Math.sin(t * 13 + i * 2.7) * 0.06;
    if (i % 7 === 3 && Math.sin(t * 23 + i) > 0.86) v = 0.25; // the faulty tubes
    m.emissiveIntensity = v;
  });
  anim.terms.forEach((m, i) => {
    if (i % 3 === 0) { m.emissiveIntensity = 0.05; return; } // dead screens
    const burst = Math.sin(t * 9 + i * 7) > 0.92 ? 1.3 : 0;
    m.emissiveIntensity = 0.12 + Math.abs(Math.sin(t * 2.2 + i)) * 0.35 + burst;
  });
  renderPass.camera = view.update(dt);
  composer.render(dt);
  requestAnimationFrame(loop);
}
loop();
mountTimer();
mountQuit();
if (isDebug()) (window as unknown as { __lp: unknown }).__lp = { camera, COL, hit, cupboards, CODE };
