import * as THREE from 'three';
import { PointerLockControls } from 'three/examples/jsm/controls/PointerLockControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

/* ===========================================================================
 * RECORD 3 — THE EVIDENCE  ·  "Operations Wing"
 * A secure underground operations room: the PROJECT NIGHTFALL link-board, a
 * world map, a wall of surveillance monitors, server racks and a briefing table.
 * Examine the board to play the photo-deduction game and unmask the mastermind —
 * then find the photograph that should not exist. (Clear, readable lighting.)
 * ===========================================================================*/

const $ = (id: string) => document.getElementById(id)!;
const COL: { minX: number; maxX: number; minZ: number; maxZ: number }[] = [];
const PR = 0.4;

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.debug.checkShaderErrors = false;
$('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0d0f12);
scene.fog = new THREE.FogExp2(0x0d0f12, 0.012); // light — keep it CLEAR, not murky
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 200);
camera.position.set(0, 1.7, 11);
const controls = new PointerLockControls(camera, renderer.domElement);

/* subtle bloom: only bright screens/lights glow, scene stays sharp */
const composer = new EffectComposer(renderer);
composer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
composer.setSize(innerWidth, innerHeight);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.32, 0.55, 0.86));
composer.addPass(new OutputPass());

const anim: { screens: THREE.MeshStandardMaterial[]; leds: THREE.MeshStandardMaterial[]; reds: THREE.PointLight[] } = { screens: [], leds: [], reds: [] };

/* ---------- lighting: clear fluorescent + warm lamps + cool monitor glow ---------- */
scene.add(new THREE.HemisphereLight(0x8fa0b4, 0x20242a, 0.55));
scene.add(new THREE.AmbientLight(0x5b6675, 0.5));
const panel = (x: number, z: number) => {
  const l = new THREE.PointLight(0xdfeaff, 1.8, 16, 1.5);
  l.position.set(x, 3.7, z);
  scene.add(l);
  const tube = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 0.7), new THREE.MeshStandardMaterial({ color: 0xf0f6ff, emissive: 0xd8e8ff, emissiveIntensity: 1.6 }));
  tube.position.set(x, 3.9, z);
  scene.add(tube);
};
panel(-3, 4); panel(3, 4); panel(0, -3);

/* ---------- materials ---------- */
const concrete = new THREE.MeshStandardMaterial({ color: 0x3f444b, roughness: 0.9, metalness: 0.1 });
const floorMat = new THREE.MeshStandardMaterial({ color: 0x30343a, roughness: 0.4, metalness: 0.25 });
const steel = new THREE.MeshStandardMaterial({ color: 0x565c64, roughness: 0.45, metalness: 0.7 });
const darkMetal = new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.5, metalness: 0.6 });
const brass = new THREE.MeshStandardMaterial({ color: 0xb8863b, roughness: 0.35, metalness: 0.85 });

/* ---------- shell ---------- */
const W = 11, D = 13, H = 4;
const floor = new THREE.Mesh(new THREE.PlaneGeometry(W * 2, D * 2), floorMat);
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W * 2, D * 2), new THREE.MeshStandardMaterial({ color: 0x191c20, roughness: 1 }));
ceil.rotation.x = Math.PI / 2; ceil.position.y = H; scene.add(ceil);
const wallOf = (w: number, x: number, z: number, ry: number) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, H), concrete);
  m.position.set(x, H / 2, z); m.rotation.y = ry; m.receiveShadow = true; scene.add(m);
};
wallOf(W * 2, 0, D, Math.PI); wallOf(W * 2, 0, -D, 0); wallOf(D * 2, -W, 0, Math.PI / 2); wallOf(D * 2, W, 0, -Math.PI / 2);
COL.push({ minX: -100, maxX: 100, minZ: D - 0.3, maxZ: D + 100 }, { minX: -100, maxX: 100, minZ: -D - 100, maxZ: -D + 0.3 },
  { minX: -W - 100, maxX: -W + 0.3, minZ: -100, maxZ: 100 }, { minX: W - 0.3, maxX: W + 100, minZ: -100, maxZ: 100 });
const collide = (x: number, z: number, hx: number, hz: number) => COL.push({ minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz });

// exposed ceiling pipes/beams for the industrial look
for (let i = -2; i <= 2; i++) {
  const beam = new THREE.Mesh(new THREE.BoxGeometry(W * 2, 0.18, 0.18), darkMetal);
  beam.position.set(0, H - 0.15, i * 4); scene.add(beam);
}
for (const px of [-1.5, 5.5]) {
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, D * 2), steel);
  pipe.rotation.x = Math.PI / 2; pipe.position.set(px, H - 0.35, 0); scene.add(pipe);
}

/* ---------- the PROJECT NIGHTFALL evidence board (back-left wall) ---------- */
const boardTex = (): THREE.CanvasTexture => {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 640;
  const x = c.getContext('2d')!;
  x.fillStyle = '#14181e'; x.fillRect(0, 0, 1024, 640);
  x.fillStyle = '#cfd6de'; x.font = 'bold 34px Georgia, serif'; x.textAlign = 'center';
  x.fillText('PROJECT  NIGHTFALL', 512, 60);
  const cats = [['GOVERNMENT OFFICIALS', 180, 150], ['CORPORATE ENTITIES', 200, 470], ['CRIMINAL NETWORKS', 840, 300]] as const;
  x.font = '600 15px sans-serif'; x.fillStyle = '#8fd0e0';
  for (const [t, cx, cy] of cats) x.fillText(t as string, cx as number, cy as number);
  // photo cards
  const cards: [number, number][] = [[120, 170], [250, 170], [120, 300], [250, 300], [130, 490], [280, 470], [560, 260], [770, 200], [830, 360], [770, 430]];
  for (const [cx, cy] of cards) {
    x.fillStyle = '#3a4048'; x.fillRect(cx, cy, 78, 96);
    const g = x.createLinearGradient(cx, cy, cx, cy + 96); g.addColorStop(0, '#7a828c'); g.addColorStop(1, '#2c3138');
    x.fillStyle = g; x.fillRect(cx + 5, cy + 5, 68, 68);
    x.fillStyle = '#20252b'; x.beginPath(); x.arc(cx + 39, cy + 44, 20, Math.PI, 0); x.fill(); // head silhouette
    x.beginPath(); x.arc(cx + 39, cy + 30, 12, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#c9a24a'; x.fillRect(cx + 8, cy + 78, 62, 4);
    x.fillStyle = '#aeb6bf'; x.fillRect(cx + 8, cy + 84, 44, 4);
  }
  // central "?" node
  x.fillStyle = '#1a2028'; x.strokeStyle = '#c0392b'; x.lineWidth = 3;
  x.beginPath(); x.arc(500, 320, 44, 0, Math.PI * 2); x.fill(); x.stroke();
  x.fillStyle = '#e0e6ec'; x.font = 'bold 46px sans-serif'; x.fillText('?', 500, 336);
  // red string
  x.strokeStyle = 'rgba(200,50,40,0.85)'; x.lineWidth = 2;
  for (const [cx, cy] of cards) { x.beginPath(); x.moveTo(500, 320); x.lineTo(cx + 39, cy + 48); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
};
const board = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 3.9), new THREE.MeshStandardMaterial({ map: boardTex(), roughness: 0.85, emissive: 0x1a2028, emissiveIntensity: 0.25 }));
board.position.set(-3.4, 2.1, -12.9); scene.add(board);
const boardLight = new THREE.SpotLight(0xfff0d8, 6, 12, 0.7, 0.5, 1.2);
boardLight.position.set(-3.4, 3.7, -9.5); boardLight.target.position.set(-3.4, 2.1, -12.9);
scene.add(boardLight); scene.add(boardLight.target);
const boardPos = new THREE.Vector3(-3.4, 1.7, -10.6);

/* ---------- world map board (back-right) ---------- */
const mapTex = (): THREE.CanvasTexture => {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const x = c.getContext('2d')!;
  x.fillStyle = '#0e141b'; x.fillRect(0, 0, 1024, 512);
  x.strokeStyle = 'rgba(90,120,150,0.25)'; x.lineWidth = 1;
  for (let i = 0; i < 1024; i += 48) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 512); x.stroke(); }
  for (let i = 0; i < 512; i += 48) { x.beginPath(); x.moveTo(0, i); x.lineTo(1024, i); x.stroke(); }
  x.fillStyle = 'rgba(70,110,140,0.5)';
  for (let i = 0; i < 260; i++) x.fillRect(Math.random() * 1024, Math.random() * 512, 3, 3);
  x.fillStyle = '#e0392b';
  for (let i = 0; i < 14; i++) { const px = Math.random() * 1024, py = Math.random() * 512; x.beginPath(); x.arc(px, py, 4, 0, Math.PI * 2); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
};
const worldMap = new THREE.Mesh(new THREE.PlaneGeometry(6.0, 3.0), new THREE.MeshStandardMaterial({ map: mapTex(), emissive: 0x223040, emissiveIntensity: 0.5, roughness: 0.7 }));
worldMap.position.set(5.2, 2.3, -12.9); scene.add(worldMap);

/* ---------- surveillance monitor bank (right wall) ---------- */
for (let r = 0; r < 2; r++) for (let cN = 0; cN < 3; cN++) {
  const m = new THREE.MeshStandardMaterial({ color: 0x05121a, emissive: 0x1c6f8f, emissiveIntensity: 0.7, roughness: 0.4 });
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.62), m);
  scr.position.set(10.8, 1.5 + r * 0.8, -6 + cN * 1.2); scr.rotation.y = -Math.PI / 2; scene.add(scr);
  const bez = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, 1.1), darkMetal);
  bez.position.set(10.85, 1.5 + r * 0.8, -6 + cN * 1.2); scene.add(bez);
  anim.screens.push(m);
}

/* ---------- server racks (far right corner, blinking LEDs) ---------- */
for (let i = 0; i < 3; i++) {
  const rack = new THREE.Mesh(new THREE.BoxGeometry(0.8, 3.2, 1.0), darkMetal);
  rack.position.set(9.8 - i * 0.05, 1.6, 9 + i * 1.1); scene.add(rack);
  collide(9.8, 9 + i * 1.1, 0.5, 0.5);
  for (let u = 0; u < 8; u++) {
    const led = new THREE.MeshStandardMaterial({ color: 0x0a1a10, emissive: Math.random() > 0.4 ? 0x3aff7a : 0xffae2a, emissiveIntensity: 1.2 });
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.05), led);
    l.position.set(9.42, 0.4 + u * 0.34, 9 + i * 1.1 - 0.3); scene.add(l);
    anim.leds.push(led);
  }
}

/* ---------- central briefing table + chairs + laptops + lamps ---------- */
const table = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.12, 2.4), steel);
table.position.set(0, 0.95, 0); table.castShadow = true; scene.add(table);
for (const [lx, lz] of [[-2.1, -1.0], [2.1, -1.0], [-2.1, 1.0], [2.1, 1.0]] as const) {
  const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.95, 0.12), darkMetal); leg.position.set(lx, 0.47, lz); scene.add(leg);
}
collide(0, 0, 2.5, 1.4);
const bankerLamp = (x: number, z: number) => {
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.05, 16), brass); base.position.set(x, 1.03, z); scene.add(base);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.12, 18, 1, true), new THREE.MeshStandardMaterial({ color: 0x1c5c3a, emissive: 0x2fd07a, emissiveIntensity: 1.3, roughness: 0.5 }));
  shade.rotation.z = Math.PI / 2; shade.position.set(x, 1.28, z); scene.add(shade);
  const l = new THREE.PointLight(0xffe6a8, 1.0, 6, 1.6); l.position.set(x, 1.3, z); scene.add(l);
};
bankerLamp(-1.4, 0); bankerLamp(1.4, 0);
for (let i = 0; i < 6; i++) {
  const lap = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.03, 0.34), darkMetal); lap.position.set(-1.8 + i * 0.75, 1.03, -0.6 + (i % 2) * 1.1); scene.add(lap);
  const scr = new THREE.MeshStandardMaterial({ color: 0x06202a, emissive: 0x27b3d6, emissiveIntensity: 0.9 });
  const s = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.3), scr); s.position.set(-1.8 + i * 0.75, 1.2, -0.75 + (i % 2) * 1.1); s.rotation.x = -0.35; scene.add(s);
  anim.screens.push(scr);
  const paper = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.01, 0.4), new THREE.MeshStandardMaterial({ color: 0xe8e0c8, roughness: 1 }));
  paper.position.set(-1.6 + i * 0.7, 1.02, 0.4); paper.rotation.y = Math.random(); scene.add(paper);
}
// chairs
for (const [cx, cz, cr] of [[-1.4, -1.8, 0], [1.4, -1.8, 0], [-1.4, 1.8, Math.PI], [1.4, 1.8, Math.PI]] as const) {
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.5), darkMetal); seat.position.set(cx, 0.55, cz); scene.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.6, 0.08), darkMetal); back.position.set(cx, 0.85, cz + (cr ? -0.24 : 0.24)); scene.add(back);
  collide(cx, cz, 0.35, 0.35);
}

/* ---------- foreground desk with CLASSIFIED folder + lamp + mug ---------- */
const deskR = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 1.0), steel); deskR.position.set(7.5, 0.45, 8); scene.add(deskR); collide(7.5, 8, 1.2, 0.6);
bankerLamp(8.2, 8);
const folderTex = (): THREE.CanvasTexture => { const c = document.createElement('canvas'); c.width = 256; c.height = 180; const x = c.getContext('2d')!; x.fillStyle = '#b7a06a'; x.fillRect(0, 0, 256, 180); x.strokeStyle = '#7a1f1f'; x.lineWidth = 6; x.strokeRect(70, 70, 120, 44); x.fillStyle = '#7a1f1f'; x.font = 'bold 28px sans-serif'; x.textAlign = 'center'; x.fillText('CLASSIFIED', 130, 102); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
const folder = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.03, 0.44), new THREE.MeshStandardMaterial({ map: folderTex(), roughness: 0.95 })); folder.position.set(7.2, 0.92, 8); folder.rotation.y = 0.2; scene.add(folder);
const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.12, 12), new THREE.MeshStandardMaterial({ color: 0x2a2a2e, roughness: 0.6 })); mug.position.set(6.9, 0.98, 8.3); scene.add(mug);

/* ---------- elevator door + OPERATIONS WING sign (left wall) ---------- */
const elevator = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.6, 0.2), darkMetal); elevator.position.set(-10.9, 1.3, 4); elevator.rotation.y = Math.PI / 2; scene.add(elevator);
const seam = new THREE.Mesh(new THREE.BoxGeometry(0.03, 2.5, 0.04), steel); seam.position.set(-10.78, 1.3, 4); seam.rotation.y = Math.PI / 2; scene.add(seam);
const signTex = (): THREE.CanvasTexture => { const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d')!; x.fillStyle = '#0a0a0c'; x.fillRect(0, 0, 512, 128); x.fillStyle = '#e8edf2'; x.font = 'bold 40px sans-serif'; x.textAlign = 'center'; x.fillText('OPERATIONS WING', 256, 56); x.fillStyle = '#e0392b'; x.font = 'bold 24px sans-serif'; x.fillText('AUTHORIZED PERSONNEL ONLY', 256, 96); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), new THREE.MeshStandardMaterial({ map: signTex(), emissive: 0x222428, emissiveIntensity: 0.4 })); sign.position.set(-10.87, 3.0, 4); sign.rotation.y = Math.PI / 2; scene.add(sign);

/* ---------- red emergency accents ---------- */
const redAccent = (x: number, y: number, z: number) => {
  const m = new THREE.MeshStandardMaterial({ color: 0x3a0000, emissive: 0xff2a2a, emissiveIntensity: 1.4 });
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), m); b.position.set(x, y, z); scene.add(b);
  const l = new THREE.PointLight(0xff2a12, 0.5, 5, 2); l.position.set(x, y, z); scene.add(l); anim.reds.push(l);
};
redAccent(-10.5, 3.3, 6); redAccent(10.6, 3.4, -8);

/* ---------- foreground railing (like the image) ---------- */
for (let i = 0; i < 6; i++) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.0), steel); p.position.set(-6 + i * 0.9, 0.5, 9.5); scene.add(p); }
const topRail = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.06, 0.06), steel); topRail.position.set(-3.7, 1.0, 9.5); scene.add(topRail);
COL.push({ minX: -6.2, maxX: -0.4, minZ: 9.3, maxZ: 9.7 });

/* ---------- controls (arrow keys + WASD + mouse) ---------- */
const keys: Record<string, boolean> = {};
addEventListener('keydown', (e) => { keys[e.code] = true; if (e.code === 'KeyE' && atBoard && !paused && !solved) openBoard(); });
addEventListener('keyup', (e) => { keys[e.code] = false; });
const hit = (x: number, z: number) => COL.some((c) => x + PR > c.minX && x - PR < c.maxX && z + PR > c.minZ && z - PR < c.maxZ);
const fwd = new THREE.Vector3(), rt = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

let atBoard = false, paused = false, solved = false;
function updateProx() {
  atBoard = camera.position.distanceTo(boardPos) < 3.2;
  const p = $('prompt');
  if (atBoard && !paused && !solved) { p.style.display = 'block'; p.textContent = '[E]  Examine the PROJECT NIGHTFALL board'; }
  else if (atBoard && solved) { p.style.display = 'block'; p.textContent = 'PROJECT NIGHTFALL — mastermind identified · Record 3 secured'; }
  else p.style.display = 'none';
}
function openBoard() { paused = true; controls.unlock(); $('board').style.display = 'flex'; }
$('closeBoard').addEventListener('click', () => { $('board').style.display = 'none'; paused = false; controls.lock(); });
// photo-deduction: click the suspect matching all three clues (offshore Y, manifest Y, no alibi) => VOROS
document.querySelectorAll<HTMLElement>('.suspect').forEach((card) => {
  card.addEventListener('click', () => {
    if (solved) return;
    if (card.dataset['id'] === 'voros') {
      solved = true;
      document.querySelectorAll('.suspect').forEach((c) => c.classList.remove('picked'));
      card.classList.add('correct');
      $('boardFeedback').textContent = 'MATCH — every thread converges on Viktor Vöros. He is the man behind CYANOS.';
      $('reveal').style.display = 'block';
      $('reveal').scrollIntoView({ behavior: 'smooth' });
    } else {
      document.querySelectorAll('.suspect').forEach((c) => c.classList.remove('picked'));
      card.classList.add('picked');
      $('boardFeedback').textContent = 'The evidence rules this suspect out. Re-read the three threads.';
    }
  });
});

$('start').addEventListener('click', () => controls.lock());
controls.addEventListener('lock', () => { $('start').style.display = 'none'; $('crosshair').style.display = 'block'; });
controls.addEventListener('unlock', () => { if (!paused) $('start').style.display = 'flex'; $('crosshair').style.display = 'none'; $('prompt').style.display = 'none'; });
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

/* ---------- loop ---------- */
const clock = new THREE.Clock();
function loop() {
  const dt = Math.min(0.05, clock.getDelta());
  const t = clock.getElapsedTime();
  if (controls.isLocked && !paused) {
    const f = (keys['KeyW'] || keys['ArrowUp'] ? 1 : 0) - (keys['KeyS'] || keys['ArrowDown'] ? 1 : 0);
    const s = (keys['KeyD'] || keys['ArrowRight'] ? 1 : 0) - (keys['KeyA'] || keys['ArrowLeft'] ? 1 : 0);
    if (f || s) {
      camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize(); rt.crossVectors(fwd, UP).normalize();
      const mx = fwd.x * f + rt.x * s, mz = fwd.z * f + rt.z * s; const l = Math.hypot(mx, mz) || 1; const sp = 3.6 * dt;
      const nx = camera.position.x + (mx / l) * sp, nz = camera.position.z + (mz / l) * sp;
      if (!hit(nx, camera.position.z)) camera.position.x = nx;
      if (!hit(camera.position.x, nz)) camera.position.z = nz;
    }
    camera.position.y = 1.7;
  }
  updateProx();
  anim.screens.forEach((m, i) => (m.emissiveIntensity = 0.6 + Math.abs(Math.sin(t * 3 + i)) * 0.4 + (Math.sin(t * 40 + i) > 0.92 ? 0.5 : 0)));
  anim.leds.forEach((m, i) => (m.emissiveIntensity = Math.sin(t * 6 + i * 2) > 0 ? 1.4 : 0.3));
  anim.reds.forEach((l, i) => (l.intensity = 0.3 + Math.abs(Math.sin(t * 2 + i)) * 0.5));
  composer.render(dt);
  requestAnimationFrame(loop);
}
loop();
