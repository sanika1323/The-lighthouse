import * as THREE from 'three';
import { PointerLockControls } from 'three/examples/jsm/controls/PointerLockControls.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { Water } from 'three/examples/jsm/objects/Water.js';
import { startTimer, mountTimer } from './timer';
import { mountQuit } from './quit';
import { armFallback } from './fallback';
import { Snd } from './audio';
import { Perspective } from './perspective';
import { Passage, handoff, chapter, isDebug } from './passage';
import { plaster, woodPlank } from './textures';
import { Journal } from './journal';
import { Q, TAPES } from './story';

/* ===========================================================================
 * THE LIGHTHOUSE PROTOCOL — Surface
 * You arrive on the pier at dusk. Moving ocean, sunset sky, ambient waves + wind.
 * Walk to the lighthouse and find the hidden elevator down to the complex.
 *          Surface (here) ── hidden elevator ──> Underground (Record 1)
 * ===========================================================================*/

const $ = (id: string) => document.getElementById(id)!;
const COL: { minX: number; maxX: number; minZ: number; maxZ: number }[] = [];
const PR = 0.45;
const PIER_Y = 1.2;
const EYE = PIER_Y + 1.65;

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.62;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.debug.checkShaderErrors = false;
$('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 12000);
camera.position.set(0, EYE, 44); // spawn clear of the pier-end collider at z>=45.6 (was 46 — stuck inside it)
const controls = new PointerLockControls(camera, renderer.domElement);
const view = new Perspective({ scene, player: camera, eye: EYE - PIER_Y });
// drag-look fallback for hosts that deny pointer lock (e.g. sandboxed iframes)
const fb = armFallback({
  camera,
  dom: renderer.domElement,
  onEnter: () => { $('start').style.display = 'none'; $('crosshair').style.display = 'block'; },
  onExit: () => { $('start').style.display = 'flex'; $('crosshair').style.display = 'none'; $('prompt').style.display = 'none'; },
});

/* ---------- sun / sky (sunset like the reference photo) ---------- */
const sun = new THREE.Vector3();
const sky = new Sky();
sky.scale.setScalar(10000);
scene.add(sky);
const su = sky.material.uniforms;
su['turbidity']!.value = 12;
su['rayleigh']!.value = 3.2;
su['mieCoefficient']!.value = 0.007;
su['mieDirectionalG']!.value = 0.85;
const elevation = 3.5, azimuth = 175; // low sun = golden dusk
const phi = THREE.MathUtils.degToRad(90 - elevation);
const theta = THREE.MathUtils.degToRad(azimuth);
sun.setFromSphericalCoords(1, phi, theta);
su['sunPosition']!.value.copy(sun);
scene.fog = new THREE.FogExp2(0x9a6b4a, 0.006);

/* ---------- moving ocean (procedural normal map — no downloaded assets) ---------- */
const normalCanvas = document.createElement('canvas');
normalCanvas.width = normalCanvas.height = 256;
{
  const ctx = normalCanvas.getContext('2d')!;
  const img = ctx.createImageData(256, 256);
  const h = (x: number, y: number) => {
    let v = 0, f = 0.05, a = 1;
    for (let o = 0; o < 4; o++) { v += a * Math.sin(x * f + Math.cos(y * f * 1.3)) * Math.cos(y * f * 0.9); f *= 2.1; a *= 0.5; }
    return v;
  };
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const dx = h(x + 1, y) - h(x - 1, y);
    const dy = h(x, y + 1) - h(x, y - 1);
    const n = new THREE.Vector3(-dx, -dy, 1.6).normalize();
    const i = (y * 256 + x) * 4;
    img.data[i] = (n.x * 0.5 + 0.5) * 255;
    img.data[i + 1] = (n.y * 0.5 + 0.5) * 255;
    img.data[i + 2] = (n.z * 0.5 + 0.5) * 255;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}
const waterNormals = new THREE.CanvasTexture(normalCanvas);
waterNormals.wrapS = waterNormals.wrapT = THREE.RepeatWrapping;
const water = new Water(new THREE.PlaneGeometry(12000, 12000), {
  textureWidth: 512,
  textureHeight: 512,
  waterNormals,
  sunDirection: sun.clone().normalize(),
  sunColor: 0xffdca0,
  waterColor: 0x1b3a4a,
  distortionScale: 3.4,
  fog: true,
});
water.rotation.x = -Math.PI / 2;
water.position.y = 0;
scene.add(water);

/* ---------- lighting to match the dusk ---------- */
scene.add(new THREE.HemisphereLight(0xffd9a8, 0x2a3138, 0.65));
const sunLight = new THREE.DirectionalLight(0xffc07a, 2.6);
sunLight.position.copy(sun).multiplyScalar(60);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 1;
sunLight.shadow.camera.far = 200;
(sunLight.shadow.camera as THREE.OrthographicCamera).left = -40;
(sunLight.shadow.camera as THREE.OrthographicCamera).right = 40;
(sunLight.shadow.camera as THREE.OrthographicCamera).top = 60;
(sunLight.shadow.camera as THREE.OrthographicCamera).bottom = -40;
scene.add(sunLight);

/* ---------- procedural stone textures ---------- */
const stoneTex = (bands: boolean): THREE.CanvasTexture => {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512;
  const x = c.getContext('2d')!;
  x.fillStyle = '#b3a288'; x.fillRect(0, 0, 256, 512);
  const courseH = 24;
  for (let y = 0; y < 512; y += courseH) {
    const reddish = bands && (Math.floor(y / courseH) % 3 === 0);
    for (let bx = ((y / courseH) % 2) * 24; bx < 256; bx += 48) {
      const t = 0.82 + Math.random() * 0.3;
      const base = reddish ? [150, 92, 74] : [176, 158, 128];
      x.fillStyle = `rgb(${(base[0]! * t) | 0},${(base[1]! * t) | 0},${(base[2]! * t) | 0})`;
      x.fillRect(bx + 1, y + 1, 46, courseH - 2);
    }
    x.strokeStyle = 'rgba(40,32,24,0.5)'; x.lineWidth = 1.5;
    x.beginPath(); x.moveTo(0, y); x.lineTo(256, y); x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
const towerMat = new THREE.MeshStandardMaterial({ map: stoneTex(true), roughness: 0.92 });
const pierMat = new THREE.MeshStandardMaterial({ map: (() => { const t = stoneTex(false); t.repeat.set(3, 6); return t; })(), roughness: 0.95 });
const iron = new THREE.MeshStandardMaterial({ color: 0x24262b, roughness: 0.6, metalness: 0.6 });
const concrete = new THREE.MeshStandardMaterial({ color: 0x9a938a, roughness: 0.95 });

/* ---------- the pier / breakwater the player walks along ---------- */
const pierLen = 44, pierW = 6;
const deck = new THREE.Mesh(new THREE.BoxGeometry(pierW, PIER_Y, pierLen), pierMat);
deck.position.set(0, PIER_Y / 2, 24);
deck.receiveShadow = true;
scene.add(deck);
// railings (posts + top rail) both sides
for (const sgn of [-1, 1]) {
  for (let z = 4; z <= 44; z += 2) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.0), iron);
    post.position.set(sgn * (pierW / 2 - 0.15), PIER_Y + 0.5, z);
    scene.add(post);
  }
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, pierLen), iron);
  rail.position.set(sgn * (pierW / 2 - 0.15), PIER_Y + 1.0, 24);
  scene.add(rail);
  COL.push({ minX: sgn * (pierW / 2 - 0.15) - 0.2, maxX: sgn * (pierW / 2 - 0.15) + 0.2, minZ: 2, maxZ: 46 });
}
COL.push({ minX: -20, maxX: 20, minZ: 45.6, maxZ: 60 }); // don't walk off the near end

/* ---------- the lighthouse (tapered banded stone, gallery, lantern, red dome) ---------- */
const lh = new THREE.Group();
lh.position.set(0, PIER_Y, 2);
scene.add(lh);
// circular stone base plinth
const plinth = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.6, 1.4, 32), concrete);
plinth.position.y = -PIER_Y + 0.7;
plinth.receiveShadow = true;
lh.add(plinth);
// tapered tower
const towerH = 17;
const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 3.1, towerH, 40, 1, false), towerMat);
tower.position.y = towerH / 2;
tower.castShadow = true;
lh.add(tower);
// the tower base is now HOLLOW: a keeper's vestibule (x ±2, z 0..4) reached
// through a doorway channel (x ±0.8) — everything else stays solid
COL.push({ minX: -3.4, maxX: -2.0, minZ: -1.6, maxZ: 5.6 }, { minX: 2.0, maxX: 3.4, minZ: -1.6, maxZ: 5.6 },
  { minX: -2.0, maxX: 2.0, minZ: -1.6, maxZ: 0.0 },
  { minX: -2.0, maxX: -0.8, minZ: 4.0, maxZ: 5.6 }, { minX: 0.8, maxX: 2.0, minZ: 4.0, maxZ: 5.6 });
// lit + dark windows down the shaft
for (let i = 0; i < 4; i++) {
  const y = 4 + i * 3.4;
  const lit = i === 1 || i === 3;
  const wMat = new THREE.MeshStandardMaterial({ color: lit ? 0xffe6a8 : 0x14181f, emissive: lit ? 0xffcf6a : 0x000000, emissiveIntensity: lit ? 1.8 : 0, roughness: 0.4 });
  const r = 3.05 - (i / (towerH)) * 3.1;
  const win = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.0, 0.2), wMat);
  win.position.set(0, y, r - 0.5 + i * 0.28);
  lh.add(win);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.2, 0.16), iron);
  frame.position.set(0, y, r - 0.55 + i * 0.28);
  lh.add(frame);
}
// gallery deck + railing
const gallery = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 2.7, 0.35, 32), concrete);
gallery.position.y = towerH + 0.1;
lh.add(gallery);
const galRail = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.05, 8, 40), iron);
galRail.rotation.x = Math.PI / 2;
galRail.position.y = towerH + 1.1;
lh.add(galRail);
for (let a = 0; a < 24; a++) {
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.0), iron);
  post.position.set(Math.cos(a / 24 * Math.PI * 2) * 2.6, towerH + 0.6, Math.sin(a / 24 * Math.PI * 2) * 2.6);
  lh.add(post);
}
// lantern room (glass cylinder + astragals)
const glass = new THREE.Mesh(
  new THREE.CylinderGeometry(1.6, 1.6, 2.8, 24, 1, true),
  new THREE.MeshStandardMaterial({ color: 0xbfe0ec, transparent: true, opacity: 0.28, roughness: 0.1, metalness: 0.2, side: THREE.DoubleSide })
);
glass.position.y = towerH + 1.7;
lh.add(glass);
for (let a = 0; a < 12; a++) {
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.8), iron);
  bar.position.set(Math.cos(a / 12 * Math.PI * 2) * 1.6, towerH + 1.7, Math.sin(a / 12 * Math.PI * 2) * 1.6);
  lh.add(bar);
}
// the lamp + rotating beam
const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xfff0c0, emissiveIntensity: 3 });
const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), lampMat);
lamp.position.y = towerH + 1.7;
lh.add(lamp);
const beam = new THREE.Mesh(
  new THREE.ConeGeometry(3.2, 34, 24, 1, true),
  new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
);
beam.rotation.z = Math.PI / 2;
const beamPivot = new THREE.Object3D();
beamPivot.position.y = towerH + 1.7;
beam.position.x = 17;
beamPivot.add(beam);
lh.add(beamPivot);
const beacon = new THREE.PointLight(0xfff0c0, 3, 40, 1.5);
beacon.position.y = towerH + 1.7;
lh.add(beacon);
// red dome + finial
const dome = new THREE.Mesh(new THREE.SphereGeometry(1.7, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8a1f1f, roughness: 0.5, metalness: 0.2 }));
dome.position.y = towerH + 3.1;
lh.add(dome);
const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.4), iron);
finial.position.y = towerH + 5.0;
lh.add(finial);

// the door at the base = the hidden elevator entrance
const doorMat = new THREE.MeshStandardMaterial({ color: 0x3a2a1a, roughness: 0.6, metalness: 0.3 });
const door = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.3, 0.2), doorMat);
door.position.set(0, 1.15, 3.02);
lh.add(door);
const doorArch = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.14, 10, 20, Math.PI), concrete);
doorArch.position.set(0, 2.3, 3.02);
lh.add(doorArch);
door.visible = false;   // replaced by the working door below

/* ---------- inside the lighthouse: keeper's vestibule + the hidden service lift ----------
 * Pier ─▶ [oak door] ─▶ vestibule (collapsed stair, keeper's desk) ─▶ cage lift ─▶ B1
 * The lift really descends; the next page (archive) continues the same ride. */
const kit = new Passage({ scene, COL, player: camera, eye: EYE - PIER_Y, lightScale: 2.6, record: 0 }, PIER_Y);
Journal.mount();
const FL = PIER_Y + 0.005, CEIL = PIER_Y + 3.0;
const inWall = new THREE.MeshStandardMaterial({ map: plaster('#7d7466'), roughness: 0.95 });
const inFloor = new THREE.MeshStandardMaterial({ map: woodPlank('#5b4a36'), roughness: 0.85 });
{
  // doorway channel through the tower wall
  kit.box(-1.0, 4.0, -0.8, 5.35, FL, PIER_Y + 2.45, towerMat); kit.box(0.8, 4.0, 1.0, 5.35, FL, PIER_Y + 2.45, towerMat);
  kit.ceiling(-1.0, 4.0, 1.0, 5.35, PIER_Y + 2.45, towerMat);
  kit.floor(-0.8, 4.0, 0.8, 5.4, FL, inFloor);
  // vestibule shell
  kit.box(-2.25, -0.25, 2.25, 0, FL, CEIL, inWall);                       // back
  kit.box(-2.25, 0, -2.0, 4.25, FL, CEIL, inWall); kit.box(2.0, 0, 2.25, 4.25, FL, CEIL, inWall);
  kit.box(-2.0, 4.0, -1.0, 4.25, FL, CEIL, inWall); kit.box(1.0, 4.0, 2.0, 4.25, FL, CEIL, inWall);
  kit.box(-1.0, 4.0, 1.0, 4.25, PIER_Y + 2.45, CEIL, inWall);            // lintel
  kit.ceiling(-2.25, -0.25, 2.25, 4.25, CEIL, inWall);
  kit.floor(-2.0, 2.52, 2.0, 4.0, FL, inFloor);                           // in front of the lift shaft
  kit.floor(-2.0, 0, -1.42, 2.52, FL, inFloor); kit.floor(1.42, 0, 2.0, 2.52, FL, inFloor);
  COL.push({ minX: -2.0, maxX: -1.12, minZ: 0, maxZ: 2.52 }, { minX: 1.12, maxX: 2.0, minZ: 0, maxZ: 2.52 });
  // collapsed spiral stair (left) — rubble blocks the way up
  for (let i = 0; i < 6; i++) {
    const tread = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.08, 0.32), iron);
    tread.position.set(-1.62, FL + 0.25 + i * 0.42, 3.75 - i * 0.2); tread.rotation.y = i * 0.32 - 0.3;
    tread.rotation.z = i > 3 ? 0.35 : 0; kit.add(tread);
  }
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, CEIL - FL), iron); post.position.set(-1.85, (FL + CEIL) / 2, 3.2); kit.add(post);
  kit.debris(-1.55, 3.3, FL, 22, 0.42, concrete);
  COL.push({ minX: -2.0, maxX: -1.15, minZ: 2.6, maxZ: 4.0 });
  kit.sign(-1.99, PIER_Y + 1.55, 3.2, Math.PI / 2, 0.8, 0.5, ['STAIR UNSAFE', 'LANTERN ROOM CLOSED'], 'warn');
  // keeper's desk + the last log entry (right)
  const desk = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.06, 1.0), inFloor); desk.position.set(1.6, FL + 0.78, 3.2); kit.add(desk);
  for (const [dx, dz] of [[-0.32, -0.45], [0.32, -0.45], [-0.32, 0.45], [0.32, 0.45]] as const) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.78, 0.05), iron); leg.position.set(1.6 + dx, FL + 0.39, 3.2 + dz); kit.add(leg);
  }
  COL.push({ minX: 1.15, maxX: 2.0, minZ: 2.65, maxZ: 3.75 });
  kit.recorder(1.7, FL + 0.81, 2.85, TAPES.pier.id, TAPES.pier.title, TAPES.pier.lines,
    () => Journal.objective('Ride the service lift down to the records level. Recover RECORD 1 — The Names.'));
  kit.note(1.55, FL + 0.81, 3.5, "Keeper's log — last entry",
    '"The service lift still runs to the records level. They think nobody remembers it.\nIf I don\'t come back up: find the names first. The rest follows the tide."');
  const coat = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.0, 0.1), new THREE.MeshStandardMaterial({ color: 0x2a3540, roughness: 0.9 }));
  coat.position.set(1.95, FL + 1.35, 1.9); coat.rotation.y = -Math.PI / 2; kit.add(coat);
  kit.lamp(1.7, PIER_Y + 2.45, 3.95, { kind: 'lantern', color: 0xffb460, intensity: 1.6, dist: 8, flicker: 0.15 });
  kit.lamp(0, CEIL - 0.25, 3.2, { kind: 'bulb', color: 0xffd8a0, intensity: 1.4, dist: 8 });
  kit.sign(0, PIER_Y + 2.75, 2.53, 0, 1.3, 0.32, ['SERVICE LIFT — B1 RECORDS'], 'info');
}
kit.atmosphere({ minX: -2.0, maxX: 2.0, minZ: 0, maxZ: 4.6 }, 0x140e0a, 0.035);
const lift = kit.lift({ x: 0, z: 1.1, y: FL, w: 2.0, d: 2.0, open: '+z', below: 16, above: 0, style: 'cage', name: 'service lift' });
const entry = kit.door({ x: 0, z: 5.05, along: 'x', width: 1.5, height: 2.35, y: PIER_Y, style: 'wood', name: 'lighthouse door' });
let toldInside = false;
let departed = false;
kit.interact({
  x: 0, z: 1.1, r: 0.65,
  label: () => (departed ? null : '[E]  Pull the lift lever — descend'),
  onE: () => {
    if (departed) return;
    departed = true; descending = true;
    lift.setGate(false);
    window.setTimeout(() => {
      lift.ride(-15, 7.5);
      chapter('HIDDEN ELEVATOR · DESCENDING', 'Record 1 — The Names', 4200);
      window.setTimeout(() => { water.visible = false; }, 900);          // inside the shaft now
      window.setTimeout(() => {
        const e = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ');
        handoff('archive', e.y - lift.yaw);
      }, 4300);
    }, 1000);
  },
});
if (isDebug()) (window as unknown as { __lp: unknown }).__lp = { camera, COL, kit, hit: (x: number, z: number) => hit(x, z) };

/* ---------- score: the pier theme (music + waves/wind/foghorn texture) ---------- */
let audioStarted = false;
function startAudio() {
  if (audioStarted) return;
  Snd.init();
  if (!Snd.ready) return;
  audioStarted = true;
  Snd.theme('surface');
}

/* ---------- controls + movement (arrow keys / WASD) ---------- */
const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
const keys: Record<string, boolean> = {};
addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (MOVE_KEYS.has(e.code)) e.preventDefault(); // stop arrow keys scrolling the page
  if (e.code === 'KeyE' && !descending) kit.use();
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
const fwd = new THREE.Vector3(), rt = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const hit = (x: number, z: number) => COL.some((c) => x + PR > c.minX && x - PR < c.maxX && z + PR > c.minZ && z - PR < c.maxZ);

let lockPending = false;
let timerArmed = false;
function requestLock() {
  startAudio();
  if (!timerArmed) {
    timerArmed = true;
    // a NEW run (no progress yet) starts the clock at zero; resuming keeps it
    let fresh = true;
    try { fresh = !sessionStorage.getItem('lp_progress'); } catch { /* ignore */ }
    startTimer(fresh);
    if (fresh) Journal.reset();
    // the case as you arrive: what you know, what you don't
    Journal.add('clue', 'clue:message', 0, 'The message', 'Five words, sent to you last night: "I failed. Finish what I started."\nAnd coordinates — to this lighthouse.', true);
    Journal.add('clue', 'clue:storm', 0, 'The official story', 'Twenty years ago Captain Daniel Hayes — your father — took the cutter HALCYON into a storm. The boat was found. He never was. Lost at sea, no body recovered.', true);
    Journal.ask('storm', Q.storm); Journal.ask('message', Q.message);
    Journal.objective('Walk the pier to the lighthouse. Find a way inside.');
  }
  mountTimer();
  mountQuit();   // once the run begins, the player can always bail out
  if (fb.state.active) { fb.enter(); return; }   // pointer lock is denied here
  if (lockPending || controls.isLocked) return;
  lockPending = true;
  controls.lock();
}
$('start').addEventListener('click', requestLock);
(window as unknown as { __begin?: () => void }).__begin = requestLock;
controls.addEventListener('lock', () => {
  lockPending = false;
  console.log('[pointer lock] engaged — WASD/arrows should move now');
  $('start').style.display = 'none';
  $('crosshair').style.display = 'block';
});
controls.addEventListener('unlock', () => {
  lockPending = false;
  console.log('[pointer lock] released');
  if (!descending) $('start').style.display = 'flex';
  $('crosshair').style.display = 'none';
  $('prompt').style.display = 'none';
});
document.addEventListener('pointerlockerror', () => {
  lockPending = false;
  console.error('[pointer lock] request DENIED by the browser — switching to drag-look mode.');
  // the click that failed is still a valid user gesture: enter fallback now
  if (fb.state.active) fb.enter();
});
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

let descending = false;

/* ---------- loop ---------- */
const clock = new THREE.Clock();
function loop() {
  const dt = Math.min(0.05, clock.getDelta());
  const t = clock.getElapsedTime();
  water.material.uniforms['time']!.value += dt * 0.6;
  beamPivot.rotation.y += dt * 0.5;
  lampMat.emissiveIntensity = 2.6 + Math.sin(t * 4) * 0.3;
  beacon.intensity = 2.4 + Math.sin(t * 4) * 0.6;

  if ((controls.isLocked || fb.state.playing) && !descending) {
    const f = (keys['KeyW'] || keys['ArrowUp'] ? 1 : 0) - (keys['KeyS'] || keys['ArrowDown'] ? 1 : 0);
    const s = (keys['KeyD'] || keys['ArrowRight'] ? 1 : 0) - (keys['KeyA'] || keys['ArrowLeft'] ? 1 : 0);
    if (f || s) {
      camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize(); rt.crossVectors(fwd, UP).normalize();
      let mx = fwd.x * f + rt.x * s, mz = fwd.z * f + rt.z * s;
      const l = Math.hypot(mx, mz) || 1; const sp = 4.0 * dt;
      const nx = camera.position.x + (mx / l) * sp, nz = camera.position.z + (mz / l) * sp;
      if (!hit(nx, camera.position.z)) camera.position.x = nx;
      if (!hit(camera.position.x, nz)) camera.position.z = nz;
    }
    camera.position.y = (EYE - PIER_Y) + kit.ground.at(camera.position.x, camera.position.z);
    const near = kit.proximity(camera.position);
    const p = $('prompt');
    const label = near?.label();
    if (label) { p.style.display = 'block'; p.textContent = label; }
    else p.style.display = 'none';
  } else if (descending) $('prompt').style.display = 'none';
  kit.update(dt, t);
  if (!toldInside && entry.isOpen && camera.position.z < 4.2) { toldInside = true; Journal.objective('Search the keeper\'s room. Someone left a recorder on the desk.'); }
  renderer.render(scene, view.update(dt));
  requestAnimationFrame(loop);
}
loop();