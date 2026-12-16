import * as THREE from 'three';
import { Engine } from './engine';
import { concreteWall, caveRock } from './textures';
import { Snd } from './audio';
import { elapsedMs, fmt, freezeTimer, clearTimer } from './timer';
import { Passage, takeArrival, continueRide, isDebug } from './passage';
import { Journal } from './journal';
import { Q } from './story';

/* ===========================================================================
 * THE LIGHTHOUSE PROTOCOL — Record 4: The Final Message  ·  "Beneath the Lighthouse"
 * Rebuilt after the reference: a huge cement-and-stone undercroft — arched
 * alcoves down both walls, bracket lanterns, a checkerboard floor strewn with
 * rubble — and in the centre, on a stone pedestal under a single god-ray from
 * the oculus, the great Fresnel lamp.
 * The keeper's log is TORN: three pages scattered through the alcoves. Find
 * them to deduce the five-breaker cold-start order, wake the lamp, crack the
 * cipher-word, open the chamber — and then the reunion, the choice, and a
 * fully played-out in-world ending: light-storm, furnace fire, or the long
 * blackout.
 * ===========================================================================*/

const $ = (id: string) => document.getElementById(id)!;
const ri = (n: number) => (Math.random() * n) | 0;
const rf = (a: number, b: number) => a + Math.random() * (b - a);
const shuffleB = <T,>(a: T[]): T[] => { for (let i = a.length - 1; i > 0; i--) { const k = ri(i + 1); const t = a[i]!; a[i] = a[k]!; a[k] = t; } return a; };

const WW = 26, D = 46, H = 9;      // the undercroft: wide, long, tall
const eng = new Engine({
  background: 0x0d0b09,
  fogColor: 0x14100c, fogDensity: 0.0045,   // was 0.014 — the hall now reads crisp end to end
  spawn: [0, D / 2 - 3],
  exposure: 1.7,
  bloom: [0.16, 0.22, 0.92],                // tight, faint glow only on true hot-spots
  hemi: [0xffd39a, 0x221c14, 0.95],
  ambient: [0x6a5436, 0.85],
});
const { scene } = eng;
let recGlow: THREE.PointLight | undefined;

/* ---------- materials ---------- */
const stoneTex = concreteWall('#6b6459'); stoneTex.repeat.set(5, 3); stoneTex.anisotropy = 8;
const stoneMat = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.96 });
const stoneDark = new THREE.MeshStandardMaterial({ map: concreteWall('#4b463e'), roughness: 0.98 });
const alcoveMat = new THREE.MeshStandardMaterial({ color: 0x17130e, roughness: 1 });
const rubbleMat = new THREE.MeshStandardMaterial({ map: caveRock('#57524a'), roughness: 1 });
const steel = new THREE.MeshStandardMaterial({ color: 0x8a909a, roughness: 0.45, metalness: 0.7 });
const darkSteel = new THREE.MeshStandardMaterial({ color: 0x3a3f48, roughness: 0.55, metalness: 0.6 });
const darkIron = new THREE.MeshStandardMaterial({ color: 0x24201c, roughness: 0.5, metalness: 0.6 });
const greenIron = new THREE.MeshStandardMaterial({ color: 0x1f5a3a, roughness: 0.35, metalness: 0.65 });
const brass = new THREE.MeshStandardMaterial({ color: 0xd0a24a, roughness: 0.3, metalness: 0.9 });
const rustyIron = new THREE.MeshStandardMaterial({ color: 0x6a4528, roughness: 0.82, metalness: 0.35 });
const wood = new THREE.MeshStandardMaterial({ color: 0x5a4330, roughness: 0.8 });
const cloth = new THREE.MeshStandardMaterial({ color: 0x6a5a3a, roughness: 1 });

/* ---------- checkerboard floor (the reference's signature) ---------- */
function checkerTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d')!;
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
    x.fillStyle = (i + j) % 2 ? '#26231f' : '#867e6f';
    x.fillRect(i * 32, j * 32, 32, 32);
  }
  for (let k = 0; k < 1100; k++) { x.fillStyle = `rgba(16,13,10,${Math.random() * 0.3})`; x.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 10); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

/* ---------- shell: floor, walls, ceiling ---------- */
{
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(WW, D), new THREE.MeshStandardMaterial({ map: checkerTex(), roughness: 0.62, metalness: 0.08 }));
  floor.rotation.x = -Math.PI / 2; scene.add(floor);
  const ceilM = new THREE.Mesh(new THREE.PlaneGeometry(WW, D), new THREE.MeshStandardMaterial({ color: 0x0b0906, roughness: 1 }));
  ceilM.rotation.x = Math.PI / 2; ceilM.position.y = H; scene.add(ceilM);
  for (const side of [-1, 1] as const) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(1.2, H, D), stoneMat);
    wall.position.set(side * (WW / 2), H / 2, 0); scene.add(wall);
  }
  const north = new THREE.Mesh(new THREE.BoxGeometry(WW, H, 1.2), stoneMat);
  north.position.set(0, H / 2, -D / 2); scene.add(north);
  // south end wall: an arched opening (x ±1.2) where the undercroft passage comes in
  for (const [x0, x1, y0, y1] of [[-WW / 2, -1.2, 0, H], [1.2, WW / 2, 0, H], [-1.2, 1.2, 3.2, H]] as const) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, 1.2), stoneMat);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, D / 2); scene.add(m);
  }
  eng.addCollider({ minX: -WW / 2 - 0.6, maxX: -1.2, minZ: D / 2 - 0.8, maxZ: D / 2 + 0.6 });
  eng.addCollider({ minX: 1.2, maxX: WW / 2 + 0.6, minZ: D / 2 - 0.8, maxZ: D / 2 + 0.6 });
  eng.addCollider({ minX: -1e3, maxX: 1e3, minZ: -1e3, maxZ: -D / 2 + 0.8 });
  eng.addCollider({ minX: -1e3, maxX: -WW / 2 + 0.8, minZ: -1e3, maxZ: 1e3 });
  eng.addCollider({ minX: WW / 2 - 0.8, maxX: 1e3, minZ: -1e3, maxZ: 1e3 });
}

/* ---------- arched alcoves down both walls (reference photo) ---------- */
const ALCOVE_Z = [-18, -12, -6, 0, 6, 12, 18];
function alcove(side: -1 | 1, z: number) {
  const x = side * (WW / 2 - 0.62);
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = -side * Math.PI / 2;
  const recess = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 3.8), alcoveMat); recess.position.set(0, 1.9, -0.02); g.add(recess);
  for (const dx of [-1.7, 1.7]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.6, 4.6, 0.6), stoneDark); col.position.set(dx, 2.3, 0.28); g.add(col);
    const capCol = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.28, 0.8), stoneMat); capCol.position.set(dx, 4.7, 0.28); g.add(capCol);
  }
  const arch = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.34, 8, 20, Math.PI), stoneDark);
  arch.position.set(0, 4.6, 0.28); g.add(arch);
  scene.add(g);
}
for (const side of [-1, 1] as const) for (const z of ALCOVE_Z) alcove(side, z);

/* ---------- bracket lanterns between the arches ---------- */
interface Lantern { light: THREE.PointLight; glass: THREE.MeshStandardMaterial; z: number }
const lanterns: Lantern[] = [];
function lantern(x: number, z: number, ry: number) {
  const g = new THREE.Group(); g.position.set(x, 3.3, z); g.rotation.y = ry;
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.4), darkIron)).position.z = 0.2;
  const cage = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.55, 0.3), brass); cage.position.z = 0.42; g.add(cage);
  const glassMat = new THREE.MeshStandardMaterial({ color: 0xffe0a0, emissive: 0xffb050, emissiveIntensity: 2.2 });
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.4, 0.2), glassMat); glass.position.z = 0.42; g.add(glass);
  const l = new THREE.PointLight(0xffb460, 1.15, 11, 1.6); l.position.set(0, 0, 0.7); g.add(l);
  scene.add(g);
  lanterns.push({ light: l, glass: glassMat, z });
}
for (const z of [-15, -9, -3, 3, 9, 15]) { lantern(-WW / 2 + 0.7, z, Math.PI / 2); lantern(WW / 2 - 0.7, z, -Math.PI / 2); }

/* ---------- rubble, fallen blocks, chains, barrels, crates ---------- */
const chunkGeo = new THREE.IcosahedronGeometry(1, 0);
for (let k = 0; k < 44; k++) {
  const side = Math.random() < 0.5 ? -1 : 1;
  const x = side * rf(WW / 2 - 4.2, WW / 2 - 1.4), z = rf(-D / 2 + 2, D / 2 - 3);
  if (Math.abs(z - 20) < 3 && x > 3) continue;                 // keep the exit clear
  const s = rf(0.12, 0.45);
  const r = new THREE.Mesh(chunkGeo, rubbleMat);
  r.scale.set(s, s * rf(0.5, 0.9), s); r.position.set(x, s * 0.3, z);
  r.rotation.set(rf(0, 6), rf(0, 6), rf(0, 6)); scene.add(r);
}
for (const [bx, bz, s, ry] of [[-8.5, 15, 1.1, 0.5], [9, -2, 0.9, 2.2], [-9.5, -15.5, 1.0, 1.1]] as const) {
  const b = new THREE.Mesh(new THREE.BoxGeometry(s * 1.6, s, s * 1.1), stoneDark);
  b.position.set(bx, s / 2 - 0.08, bz); b.rotation.set(rf(-0.08, 0.08), ry, rf(-0.06, 0.06)); scene.add(b);
  eng.addCollider({ minX: bx - s, maxX: bx + s, minZ: bz - s * 0.8, maxZ: bz + s * 0.8 });
}
for (const [cx, cz] of [[-7, 8], [6.5, -11], [10.5, 16]] as const) {
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, rf(2.2, 3.4), 6), darkIron);
  chain.position.set(cx, H - chain.geometry.parameters.height / 2, cz); scene.add(chain);
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.035, 6, 10), darkIron);
  hook.position.set(cx, H - chain.geometry.parameters.height, cz); scene.add(hook);
}
{ // barrels in one alcove, crates in another
  for (const dz of [-0.5, 0.55]) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.48, 1.15, 14), wood);
    barrel.position.set(WW / 2 - 1.7, 0.58, 12 + dz); scene.add(barrel);
    for (const by of [0.25, 0.85]) { const band = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.03, 6, 18), darkIron); band.rotation.x = Math.PI / 2; band.position.set(WW / 2 - 1.7, by, 12 + dz); scene.add(band); }
  }
  eng.addCollider({ minX: WW / 2 - 2.4, maxX: WW / 2 - 1.0, minZ: 10.9, maxZ: 13.2 });
  for (const [dy, dr] of [[0.45, 0], [1.25, 0.3]] as const) {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), wood);
    crate.position.set(-WW / 2 + 1.8, dy, -11.8); crate.rotation.y = dr; scene.add(crate);
  }
  eng.addCollider({ minX: -WW / 2 + 1.2, maxX: -WW / 2 + 2.5, minZ: -12.4, maxZ: -11.2 });
}

/* ---------- the oculus: one god-ray onto the pedestal ---------- */
let shaftSpot: THREE.SpotLight;
let shaftCone: THREE.Mesh;
{
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.22, 10, 28), stoneDark);
  ring.rotation.x = Math.PI / 2; ring.position.set(0, H - 0.08, 0); scene.add(ring);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.35, 24), new THREE.MeshBasicMaterial({ color: 0xdfeaf4 }));
  disc.rotation.x = Math.PI / 2; disc.position.set(0, H - 0.06, 0); scene.add(disc);
  shaftSpot = new THREE.SpotLight(0xe8f2fa, 5.2, 40, Math.PI / 8, 0.5, 1.0);
  shaftSpot.position.set(0, H + 1.5, 0);
  shaftSpot.target.position.set(0, 1.4, 0);
  scene.add(shaftSpot); scene.add(shaftSpot.target);
  shaftCone = new THREE.Mesh(
    new THREE.ConeGeometry(2.9, H - 0.4, 26, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xdfeaf4, transparent: true, opacity: 0.085, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  shaftCone.position.set(0, (H - 0.4) / 2 + 0.2, 0); scene.add(shaftCone);
}
// dust motes drifting in the shaft
let dustPts: THREE.Points;
{
  const n = 90;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = rf(0, Math.PI * 2), r = rf(0, 2.4);
    pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = rf(0.5, H - 0.5); pos[i * 3 + 2] = Math.sin(a) * r;
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  dustPts = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xfff4dc, size: 0.05, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(dustPts);
}

/* ---------- daylit exit door near spawn ---------- */
{
  const frame = new THREE.Mesh(new THREE.BoxGeometry(2.0, 3.0, 0.3), darkIron); frame.position.set(5.5, 1.5, D / 2 - 0.7); scene.add(frame);
  const day = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.6), new THREE.MeshBasicMaterial({ color: 0xdfeafc }));
  day.position.set(5.5, 1.5, D / 2 - 0.86); day.rotation.y = Math.PI; scene.add(day);
  const sun = new THREE.PointLight(0xdfeafc, 1.4, 16, 1.3); sun.position.set(5.5, 2.0, D / 2 - 2.4); scene.add(sun);
}
/* ---------- spiral stair stub (entry) ---------- */
{
  const g = new THREE.Group(); g.position.set(-4.6, 0, D / 2 - 1.6);
  for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.2, 0.55), darkIron); s.position.set(0, 0.1 + i * 0.22, 0.5 + i * 0.45); g.add(s); }
  scene.add(g);
}

/* ===========================================================================
 * CONNECTING ROUTE — IN: the Operations Wing lift sets down at B5, the oldest
 * level: a lantern-lit stone passage, a stair down three metres, and an arch
 * into the undercroft. The turn at the landing keeps the hall out of sight
 * until the last flight.
 * ==========================================================================*/
const kit = new Passage({ scene, COL: eng.COL, player: eng.camera, eye: eng.eye, addInteract: (i) => eng.addInteract(i), lightScale: 1.0, record: 4 });
Journal.mount();
Journal.ask('storm', Q.storm); Journal.ask('alive', Q.alive);
Journal.objective('Beneath the lighthouse: find the keeper\'s three torn log pages, power the lamp, and open what he hid.', true);
eng.groundAt = (x, z) => kit.ground.at(x, z);
let b5Lift: ReturnType<typeof kit.lift>;
{
  const zA = D / 2 - 0.6, zB = 27, zC = 33, zD = 35.6, TOP = 3.0, LX = 7.0;
  kit.floor(-1.3, zA, 1.3, zB, 0, stoneDark);
  kit.stairs(-1.3, zB, 1.3, zC, 'z', zB, zC, 0, TOP, stoneMat, darkIron);
  kit.floor(-1.3, zC, 1.3, zD, TOP, stoneDark);
  kit.floor(1.3, zC, LX, zD, TOP, stoneDark);
  kit.ceiling(-1.6, zA, 1.6, zB, 3.4, stoneDark);
  for (let z = zB; z < zC; z += 1.5) kit.ceiling(-1.6, z, 1.6, z + 1.55, 3.4 + TOP * ((z - zB) / (zC - zB)), stoneDark);
  kit.ceiling(-1.6, zC, LX, zD + 0.3, TOP + 3.2, stoneDark);
  kit.wall(-1.6, zA, -1.3, zD + 0.3, -0.3, TOP + 3.6, stoneMat);
  kit.wall(1.3, zA, 1.6, zC, -0.3, TOP + 3.6, stoneMat);
  kit.wall(1.3, zC - 0.3, LX, zC, TOP - 0.3, TOP + 3.6, stoneMat);
  kit.wall(-1.3, zD, LX, zD + 0.3, TOP - 0.3, TOP + 3.6, stoneMat);
  // the arch on the hall side
  const arch = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.22, 8, 18, Math.PI), stoneDark);
  arch.position.set(0, 3.2, D / 2 - 0.62); kit.add(arch);
  // bracket lanterns + a guttering candle shelf, chains, rubble, the leak
  kit.lamp(-1.15, 2.4, zA + 2.2, { kind: 'lantern', color: 0xffb460, intensity: 1.2, dist: 8, flicker: 0.12 });
  kit.lamp(1.15, TOP + 2.2, zC + 1.3, { kind: 'lantern', color: 0xffb460, intensity: 1.3, dist: 8, flicker: 0.2 });
  kit.lamp(LX - 2.5, TOP + 2.4, zC + 0.2, { kind: 'lantern', color: 0xffa850, intensity: 1.0, dist: 7, flicker: 0.35, light: false });
  for (let i = 0; i < 4; i++) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.1 + i * 0.04, 8), cloth); c.position.set(-1.2, TOP + 1.1 + (0.05 + i * 0.02), zC + 0.6 + i * 0.12); kit.add(c);
  }
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.8), wood); shelf.position.set(-1.2, TOP + 1.08, zC + 0.8); kit.add(shelf);
  for (const z of [zB + 1, zC + 1.8]) {
    const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.6, 6), darkIron);
    ch.position.set(0.9, (z < zC ? 2.6 : TOP + 2.4), z); kit.add(ch);
  }
  kit.drip(-0.4, 3.3, zA + 3.4, 0);
  kit.drip(LX - 1.6, TOP + 3.1, zC + 1.2, TOP);
  kit.debris(0.8, zA + 1.6, 0, 10, 0.35, rubbleMat);
  kit.debris(-0.7, zC + 2.0, TOP, 8, 0.3, rubbleMat);
  kit.fog(0, 0.2, zA + 2, 2.6, 4, 0x8a7a60, 0.14);
  kit.sign(0, 2.75, zB - 0.02 + 0.01, Math.PI, 1.6, 0.42, ['TRINITY LIGHT · BOARD OF KEEPERS'], 'info');
  kit.sign(1.28, TOP + 1.7, zC + 1.6, -Math.PI / 2, 1.3, 0.6, ['I am still here', '— keep the light'], 'chalk');
  kit.sign(-1.28, 1.8, zA + 3.5, Math.PI / 2, 1.1, 0.5, ['NO ADMITTANCE', 'LAMP MACHINERY'], 'danger');
  const lect = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.0, 0.4), wood); lect.position.set(LX - 1.0, TOP + 0.5, zC + 0.4); kit.add(lect);
  eng.addCollider({ minX: LX - 1.3, maxX: LX - 0.7, minZ: zC, maxZ: zC + 0.65 });
  kit.note(LX - 1.0, TOP + 1.0, zC + 0.4, "Keepers' visitors' ledger",
    'Four signatures, the same night, in four different inks:\nDELACROIX · HALE · VOROS · OKONKWO\n\nUnder them, one more line — scored out so hard the nib tore the page. Five letters survive the tear, the first an R.', 'clue');
  kit.atmosphere({ minX: -1.3, maxX: LX + 2.4, minZ: zA + 1.0, maxZ: zD + 0.3 }, 0x0c0907, 0.035);
  b5Lift = kit.lift({ x: LX + 1.1, z: (zC + zD) / 2, y: TOP, open: '-x', below: 1, above: 10, style: 'steel', name: 'Operations Wing lift' });
}
{
  const arr = takeArrival('final');
  eng.camera.position.set(b5Lift.o.x, b5Lift.o.y + eng.eye, b5Lift.o.z);
  eng.camera.rotation.set(0, arr ? b5Lift.yaw + arr.yaw : b5Lift.lookOut, 0, 'YXZ');
  if (arr) {
    b5Lift.setGateInstant(false); b5Lift.offset(7);
    const cr = continueRide();
    b5Lift.ride(-7, 3.6, () => { b5Lift.setGate(true); cr.settle(); });
  }
}
if (isDebug()) (window as unknown as { __lp: unknown }).__lp = { camera: eng.camera, COL: eng.COL, kit, hit: (x: number, z: number) => eng.hit(x, z), eng, pagesFound: () => pagesFound, powerUp: () => powerUp(), openConsole: () => openConsole(), TARGET: () => TARGET };

/* ---------- THE HERO: the Fresnel lamp on a stone pedestal, in the god-ray ---------- */
const PED_TOP = 1.45;
{
  const step = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.5, 0.35, 10), stoneDark); step.position.y = 0.17; scene.add(step);
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.6, 0.75, 10), stoneMat); plinth.position.y = 0.72; scene.add(plinth);
  const slab = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.3, 2.8), stoneDark); slab.position.y = 1.28; scene.add(slab);
  eng.addCollider({ minX: -2.7, maxX: 2.7, minZ: -2.7, maxZ: 2.7 });
}
const lens = new THREE.Group(); lens.position.set(0, PED_TOP, 0);
const lampMat = new THREE.MeshStandardMaterial({ color: 0x3a352a, emissive: 0xfff0c0, emissiveIntensity: 0.15 });
{
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.35, 1.5), wood); base.position.y = 0.18; lens.add(base);
  const iron = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.5, 1.15), greenIron); iron.position.y = 1.1; lens.add(iron);
  const glassBox = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.8, 0.02), new THREE.MeshStandardMaterial({ color: 0x8fd0e0, transparent: true, opacity: 0.25, roughness: 0.1, metalness: 0.2 }));
  glassBox.position.set(0, 1.0, 0.59); lens.add(glassBox);
  for (const gx of [-0.25, 0.2]) { const gear = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 14), brass); gear.rotation.x = Math.PI / 2; gear.position.set(gx, 1.0, 0.5); lens.add(gear); }
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.7, 0.3, 20), brass); collar.position.y = 1.95; lens.add(collar);
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 14), lampMat); core.position.y = 2.55; lens.add(core);
  for (let i = 0; i < 7; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62 + Math.sin(i / 6 * Math.PI) * 0.14, 0.055, 8, 40),
      new THREE.MeshStandardMaterial({ color: 0xe8f4f8, transparent: true, opacity: 0.4, roughness: 0.08, metalness: 0.3 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 2.2 + i * 0.12; lens.add(ring);
  }
  const cap2 = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.5, 0.3, 20), brass); cap2.position.y = 3.15; lens.add(cap2);
  const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.6, 12), brass); vent.position.y = 3.5; lens.add(vent);
}
const lampLight = new THREE.PointLight(0xfff0c0, 0.3, 34, 1.4); lampLight.position.set(0, 2.55, 0); lens.add(lampLight);
scene.add(lens);

/* ---------- rotating beam (activates on solve) ---------- */
const beam = new THREE.Mesh(
  new THREE.ConeGeometry(0.9, D * 0.85, 24, 1, true),
  new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
);
beam.rotation.z = Math.PI / 2; beam.position.x = D * 0.4;
const beamPivot = new THREE.Object3D(); beamPivot.position.set(0, PED_TOP + 2.55, 0); beamPivot.add(beam); scene.add(beamPivot);

/* ---------- small control console beside the pedestal ---------- */
const consoleGrp = new THREE.Group(); consoleGrp.position.set(-4.4, 0, 1.4); consoleGrp.rotation.y = 0.5;
{
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.0, 0.8), greenIron); base.position.y = 0.5; consoleGrp.add(base);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 0.8), darkIron); deck.position.set(0, 1.02, 0); deck.rotation.x = -0.25; consoleGrp.add(deck);
  const scrMat = new THREE.MeshStandardMaterial({ color: 0x14202a, emissive: 0x2fd0e0, emissiveIntensity: 0.1, roughness: 0.3 });
  const scr = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.06), scrMat); scr.position.set(0, 1.3, -0.2); scr.rotation.x = -0.35; consoleGrp.add(scr);
  (consoleGrp as unknown as { userData: { scr: THREE.MeshStandardMaterial } }).userData = { scr: scrMat };
  scene.add(consoleGrp);
  eng.addCollider({ minX: -5.2, maxX: -3.6, minZ: 0.6, maxZ: 2.2 });
}
const consoleScr = (consoleGrp.userData as { scr: THREE.MeshStandardMaterial }).scr;

/* ---------- father's hideout nook (left wall alcove) ---------- */
function noteCanvas(lines: string[], w: number, h: number, title?: string): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d')!;
  x.fillStyle = '#e7dcc0'; x.fillRect(0, 0, w, h);
  x.strokeStyle = '#b7a778'; x.lineWidth = 3; x.strokeRect(5, 5, w - 10, h - 10);
  if (title) { x.fillStyle = '#7a3b2e'; x.font = 'bold 20px Georgia,serif'; x.fillText(title, 16, 30); }
  x.fillStyle = '#2a2418'; x.font = '15px Georgia,serif';
  lines.forEach((l, i) => x.fillText(l, 16, (title ? 58 : 30) + i * 22));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
{
  const NX = -WW / 2 + 1.5, NZ = -6;
  const cot = new THREE.Group(); cot.position.set(NX + 0.3, 0, NZ);
  const matt = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.16, 2.0), cloth); matt.position.y = 0.5; cot.add(matt);
  for (const [lx, lz] of [[-0.45, -0.9], [0.45, -0.9], [-0.45, 0.9], [0.45, 0.9]] as const) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 0.06), darkIron); leg.position.set(lx, 0.25, lz); cot.add(leg); }
  const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 0.4), new THREE.MeshStandardMaterial({ color: 0x9a8c6a, roughness: 1 })); pillow.position.set(0, 0.6, -0.7); cot.add(pillow);
  scene.add(cot);
  eng.addCollider({ minX: NX - 0.3, maxX: NX + 0.9, minZ: NZ - 1.1, maxZ: NZ + 1.1 });
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), wood); crate.position.set(NX + 0.2, 0.45, NZ + 2.0); scene.add(crate);
  const photo = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.4), new THREE.MeshStandardMaterial({ map: childPhoto(), emissive: 0xffffff, emissiveMap: childPhoto(), emissiveIntensity: 0.5, roughness: 0.9 }));
  photo.position.set(NX + 0.05, 1.1, NZ + 2.0); photo.rotation.y = 0.5; scene.add(photo);
  const capBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.1, 16), new THREE.MeshStandardMaterial({ color: 0x1a2740, roughness: 0.8 })); capBase.position.set(NX + 0.4, 0.96, NZ + 2.0); scene.add(capBase);
  const note = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.6),
    new THREE.MeshStandardMaterial({ map: noteCanvas(['I never left. I stayed', 'to keep it from them —', 'and to keep you safe.', 'The lamp still knows', 'our word.'], 220, 170, 'to my child'), emissive: 0xffffff, emissiveMap: noteCanvas(['I never left. I stayed', 'to keep it from them —', 'and to keep you safe.', 'The lamp still knows', 'our word.'], 220, 170, 'to my child'), emissiveIntensity: 0.4, roughness: 1 }));
  note.position.set(NX + 0.05, 1.15, NZ + 2.35); note.rotation.y = 0.3; scene.add(note);
  const warm = new THREE.PointLight(0xffcf8a, 1.0, 7, 1.6); warm.position.set(NX + 0.4, 1.8, NZ + 1); scene.add(warm);
}
function childPhoto(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 128; c.height = 100; const x = c.getContext('2d')!;
  const g = x.createLinearGradient(0, 0, 0, 100); g.addColorStop(0, '#b9a98a'); g.addColorStop(1, '#7a6a52'); x.fillStyle = g; x.fillRect(0, 0, 128, 100);
  x.fillStyle = '#2a2018'; x.beginPath(); x.arc(44, 46, 15, 0, Math.PI * 2); x.fill(); x.fillRect(30, 60, 28, 34);
  x.beginPath(); x.arc(80, 56, 10, 0, Math.PI * 2); x.fill(); x.fillRect(70, 66, 20, 26);
  x.fillStyle = '#fff'; x.font = '10px Georgia,serif'; x.fillText('summer, before', 8, 94);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/* ===========================================================================
 * THE SIGNAL CONSOLE — the breaker board is gone. What wakes the lamp now is
 * the keeper's NIGHT-WATCH HAND: five signal cards played IN ORDER on the old
 * console. Twelve cards live in the drawer (4 colours × 3 symbols, marks 1-6,
 * dealt fresh every run); the RULES of the true hand — colour counts, sums,
 * adjacency bans, watch-order, cards he never played — are what his torn log
 * pages hold. Colour + card + logic + arithmetic, one valid hand among all
 * 95,040 possible plays, guaranteed unique by construction.
 * ==========================================================================*/
type CardColor = 'RED' | 'AMBER' | 'GREEN' | 'BLUE';
type CardSym = 'ANCHOR' | 'WAVE' | 'STAR';
interface SigCard { id: number; c: CardColor; s: CardSym; n: number }
interface Rule { text: string; ok: (h: SigCard[]) => boolean }

const CARD_COLORS: CardColor[] = ['RED', 'AMBER', 'GREEN', 'BLUE'];
const CARD_SYMS: CardSym[] = ['ANCHOR', 'WAVE', 'STAR'];
const SYM_GLYPH: Record<CardSym, string> = { ANCHOR: '⚓', WAVE: '≈', STAR: '★' };
const COLOR_HEX: Record<CardColor, string> = { RED: '#ff6a5a', AMBER: '#ffbf4a', GREEN: '#4dff9b', BLUE: '#5ab0ff' };

const DECK: SigCard[] = (() => {
  const marks = shuffleB([1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6]);
  const cards: SigCard[] = [];
  let id = 0;
  for (const c of CARD_COLORS) for (const s of CARD_SYMS) { cards.push({ id, c, s, n: marks[id]! }); id++; }
  return shuffleB(cards);
})();
const TARGET_HAND: SigCard[] = shuffleB([...DECK]).slice(0, 5);
console.debug('[lighthouse] night-watch hand (dev):', TARGET_HAND.map((k) => `${k.c} ${k.s} ${k.n}`).join(' | '));

const lc = (s: string) => s.toLowerCase();
const NUM_WORD = ['no', 'one', 'two', 'three', 'four', 'five'];
/**
 * The rule generator. Every fact in the pool is TRUE of the target hand, and
 * spans genuinely different kinds of reasoning: arithmetic (sums), censuses
 * (how many of a colour / symbol), adjacency (what may or may not touch),
 * watch-order (which symbol family plays out first), outright bans (cards he
 * never played) and mark logic. A greedy pass keeps a rule only if it strictly
 * narrows the space of all 95,040 ordered five-card plays; direct "slot X is
 * card Y" giveaways are drawn only as a last resort; a prune pass then drops
 * anything redundant — so every surviving rule matters and EXACTLY ONE hand
 * satisfies them all.
 */
function buildHandRules(): Rule[] {
  const T = TARGET_HAND;
  const colorCount = (h: SigCard[], c: CardColor) => h.filter((k) => k.c === c).length;
  const symCount = (h: SigCard[], s: CardSym) => h.filter((k) => k.s === s).length;
  const relational: Rule[] = [];
  const direct: Rule[] = [];

  // arithmetic
  const sum = T.reduce((a, k) => a + k.n, 0);
  relational.push({ text: `The marks of the true hand total exactly ${sum}. He counted them out like harbour lights.`, ok: (h) => h.reduce((a, k) => a + k.n, 0) === sum });
  const endSum = T[0]!.n + T[4]!.n;
  relational.push({ text: `The first and the last mark together make ${endSum}.`, ok: (h) => h[0]!.n + h[4]!.n === endSum });

  // colour census
  for (const c of CARD_COLORS) {
    const k = colorCount(T, c);
    relational.push(k === 0
      ? { text: `No ${lc(c)} card belongs in the hand — "${lc(c)} was their colour, never ours."`, ok: (h) => colorCount(h, c) === 0 }
      : { text: `Exactly ${NUM_WORD[k]} ${lc(c)} card${k > 1 ? 's ride' : ' rides'} the hand.`, ok: (h) => colorCount(h, c) === k });
  }
  // symbol census
  for (const s of CARD_SYMS) {
    const k = symCount(T, s);
    relational.push(k === 0
      ? { text: `He never played a ${lc(s)} on the night watch.`, ok: (h) => symCount(h, s) === 0 }
      : { text: `The hand carries ${NUM_WORD[k]} ${lc(s)}${k > 1 ? 's' : ''}, no more, no fewer.`, ok: (h) => symCount(h, s) === k });
  }
  // colour adjacency truths
  for (const c of CARD_COLORS) {
    if (colorCount(T, c) < 2) continue;
    const adj = T.some((k, i) => i > 0 && k.c === c && T[i - 1]!.c === c);
    relational.push(adj
      ? { text: `Somewhere, two ${lc(c)} cards sit shoulder to shoulder.`, ok: (h) => h.some((k, i) => i > 0 && k.c === c && h[i - 1]!.c === c) }
      : { text: `No ${lc(c)} card will stand beside another ${lc(c)} — they quarrel.`, ok: (h) => !h.some((k, i) => i > 0 && k.c === c && h[i - 1]!.c === c) });
  }
  // watch-order truths between symbol families
  for (const a of CARD_SYMS) for (const b of CARD_SYMS) {
    if (a === b || symCount(T, a) === 0 || symCount(T, b) === 0) continue;
    const lastA = T.reduce((x, k, i) => (k.s === a ? i : x), -1);
    const firstB = T.findIndex((k) => k.s === b);
    if (lastA < firstB) {
      relational.push({
        text: `Every ${lc(a)} shows before any ${lc(b)}. That is the watch order; it does not bend.`,
        ok: (h) => {
          if (!h.some((k) => k.s === a) || !h.some((k) => k.s === b)) return false;
          return h.reduce((x, k, i) => (k.s === a ? i : x), -1) < h.findIndex((k) => k.s === b);
        },
      });
    }
  }
  // mark logic
  if (new Set(T.map((k) => k.n)).size === 5) {
    relational.push({ text: 'No two cards of the hand share a mark.', ok: (h) => new Set(h.map((k) => k.n)).size === 5 });
  }
  const odds = T.filter((k) => k.n % 2 === 1).length;
  if (odds !== T.length - odds) {
    const oddsWin = odds > T.length - odds;
    relational.push({
      text: oddsWin ? 'Odd marks outnumber the even.' : 'Even marks outnumber the odd.',
      ok: (h) => { const o = h.filter((k) => k.n % 2 === 1).length; return oddsWin ? o > h.length - o : o < h.length - o; },
    });
  }
  // outright bans — cards he never played (strong, flavoured eliminators)
  const banned = DECK.filter((k) => !T.some((t) => t.id === k.id));
  for (const k of shuffleB([...banned]).slice(0, 5)) {
    relational.push({ text: `He never once played the ${lc(k.c)} ${lc(k.s)}. Not in twenty years.`, ok: (h) => !h.some((x) => x.id === k.id) });
  }
  // direct positions — last resort only
  direct.push({ text: `The hand opens on the ${lc(T[0]!.c)} ${lc(T[0]!.s)}.`, ok: (h) => h[0]!.id === T[0]!.id });
  direct.push({ text: `The ${lc(T[4]!.c)} ${lc(T[4]!.s)} closes the hand.`, ok: (h) => h[4]!.id === T[4]!.id });
  for (let i = 1; i < 4; i++) {
    const k = T[i]!;
    direct.push({ text: `Card ${i + 1} of the watch is the ${lc(k.c)} ${lc(k.s)}.`, ok: (h) => h[i]!.id === k.id });
  }

  // enumerate every ordered five-card play from the twelve
  const hands: SigCard[][] = [];
  const n = DECK.length;
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
    if (b === a) continue;
    for (let c = 0; c < n; c++) {
      if (c === a || c === b) continue;
      for (let d = 0; d < n; d++) {
        if (d === a || d === b || d === c) continue;
        for (let e = 0; e < n; e++) {
          if (e === a || e === b || e === c || e === d) continue;
          hands.push([DECK[a]!, DECK[b]!, DECK[c]!, DECK[d]!, DECK[e]!]);
        }
      }
    }
  }
  // greedy: keep a rule only if it strictly narrows the field
  let remaining = hands;
  const chosen: Rule[] = [];
  for (const r of [...shuffleB(relational), ...shuffleB(direct)]) {
    if (remaining.length === 1) break;
    const next = remaining.filter((h) => r.ok(h));
    if (next.length < remaining.length) { chosen.push(r); remaining = next; }
  }
  // prune: drop anything the deduction no longer needs
  for (let i = chosen.length - 1; i >= 0; i--) {
    const r = chosen.splice(i, 1)[0]!;
    let cnt = 0;
    for (const h of hands) { if (chosen.every((q) => q.ok(h))) { cnt++; if (cnt > 1) break; } }
    if (cnt !== 1) chosen.splice(i, 0, r);
  }
  return shuffleB(chosen);
}
const HAND_RULES = buildHandRules();

/* ---- the log pages: CLUES dealt across three torn pages, hidden in alcoves ---- */
const PAGE_FLAVOR: string[][] = [
  ['Storm glass falling since Tuesday.', 'Patched the cot again. She would laugh.'],
  ['Gulls in the lamp room. Chased them out.', 'Counted the tins. Enough for one more winter.'],
  ['Heard an engine at the pier. Doused everything.', 'Twenty years. The light still turns.'],
];
const pageClues: Rule[][] = [[], [], []];
HAND_RULES.forEach((c, i) => pageClues[i % 3]!.push(c));
const pagesFound: boolean[] = [false, false, false];
const foundCount = () => pagesFound.filter(Boolean).length;

function pageTex(n: number): THREE.CanvasTexture {
  return noteCanvas(['torn from the', 'KEEPER\'S LOG', '', 'page ' + (n + 1), '(press E to read)'], 150, 200, 'D.H.');
}

/* ===========================================================================
 * THE HUNT FOR THE PAGES — no page is simply lying about any more. Each one
 * sits at the end of a small chain, and each recovered page points (in a
 * pencilled margin note) toward the next:
 *   1 · a LOCKED FOOTLOCKER by the cot   — needs the brass key (by the barrels)
 *   2 · the jammed COAL CHUTE            — needs the crank handle (in the rubble)
 *   3 · a HIGH SHELF (random seaward arch) — needs the boat-hook (by the daylit door)
 * ==========================================================================*/
const items = { key: false, crank: false, hook: false };
const risingPlatforms: THREE.Mesh[] = [];
const PAGE_HINTS = [
  'margin, in pencil — "p.2 went down the coal chute the night they came. crank it back up."',
  'margin, in pencil — "the last page rides with the lamp-oil tin. seaward wall, high shelf — the boat-hook reaches."',
  '',
];
function pageBoard(x: number, y: number, z: number, n: number, ry = 0) {
  const board = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.66),
    new THREE.MeshStandardMaterial({ map: pageTex(n), emissive: 0xffffff, emissiveMap: pageTex(n), emissiveIntensity: 0.32, roughness: 1 }));
  board.position.set(x, y, z); board.rotation.y = ry; scene.add(board);
  return board;
}

/* ---- the brass key: on a nail behind the oil barrels (right wall) ---- */
{
  const KX = WW / 2 - 0.72, KZ = 13.35;
  const nail = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.16, 6), steel);
  nail.rotation.z = Math.PI / 2; nail.position.set(KX, 1.62, KZ); scene.add(nail);
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.018, 8, 14), brass); bow.position.set(KX - 0.07, 1.56, KZ); scene.add(bow);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.16, 6), brass); shaft.position.set(KX - 0.07, 1.44, KZ); scene.add(shaft);
  const glint = new THREE.PointLight(0xffe9a8, 0.5, 3.2, 2.0); glint.position.set(KX - 0.4, 1.6, KZ); scene.add(glint);
  eng.addInteract({
    x: KX - 0.9, z: KZ + 0.4, r: 1.9,
    label: () => (items.key ? null : '[E]  A brass key on a bent nail — behind the barrels'),
    enabled: () => !items.key,
    onE: () => {
      items.key = true; Snd.click();
      bow.visible = shaft.visible = false; glint.intensity = 0;
      eng.banner('A keeper\'s key, worn smooth.\nHe slept in the nook across the hall — and kept his footlocker at the foot of the cot.', 3000);
    },
  });
}

/* ---- page 1: the locked footlocker at the foot of the cot ---- */
{
  const FX = -WW / 2 + 1.85, FZ = -7.9;
  const g = new THREE.Group(); g.position.set(FX, 0, FZ); g.rotation.y = 0.25;
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.42, 0.55), wood); body.position.y = 0.21; g.add(body);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.14, 0.55), wood);
  lid.geometry.translate(0, 0.07, -0.275); lid.position.set(0, 0.42, 0.275); g.add(lid);
  for (const dx of [-0.34, 0.34]) { const band = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.58, 0.6), darkIron); band.position.set(dx, 0.28, 0); g.add(band); }
  const hasp = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.05), brass); hasp.position.set(0, 0.4, 0.3); g.add(hasp);
  scene.add(g);
  eng.addCollider({ minX: FX - 0.6, maxX: FX + 0.6, minZ: FZ - 0.45, maxZ: FZ + 0.45 });
  const glow = new THREE.PointLight(0xffd9a0, 0.4, 4, 2); glow.position.set(FX, 1.1, FZ + 0.6); scene.add(glow);
  eng.addInteract({
    x: FX + 0.4, z: FZ + 1.0, r: 2.0,
    label: () => (pagesFound[0] ? '[E]  Re-read log page 1' : items.key ? '[E]  Unlock the footlocker — stencilled D.H.' : '[E]  A locked footlocker — stencilled D.H.'),
    onE: () => {
      if (pagesFound[0]) { Snd.paper(); openLog(0); return; }
      if (!items.key) { Snd.fail(); eng.banner('Locked tight. The hasp hasn\'t moved in years.\nHis key will be where he kept the stores — try around the barrels.', 3000); return; }
      pagesFound[0] = true; Snd.success();
      lid.rotation.x = -1.15;
      pageBoard(FX + 0.1, 0.55, FZ + 0.15, 0, 0.4);
      openLog(0);
    },
  });
}

/* ---- page 2: the coal chute (crank handle missing) ---- */
{
  const CX2 = -WW / 2 + 0.95, CZ2 = 16;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.6, 1.35), darkIron); frame.position.set(CX2 - 0.12, 1.05, CZ2); scene.add(frame);
  const mouth = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.0), new THREE.MeshStandardMaterial({ color: 0x070604, roughness: 1 }));
  mouth.position.set(CX2 + 0.22, 1.05, CZ2); mouth.rotation.y = Math.PI / 2; scene.add(mouth);
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 8), steel);
  axle.rotation.x = Math.PI / 2; axle.position.set(CX2 + 0.3, 1.62, CZ2 - 0.75); scene.add(axle);
  const crankArm = new THREE.Group(); crankArm.position.set(CX2 + 0.3, 1.62, CZ2 - 0.9); crankArm.visible = false;
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.3, 8), rustyIron); arm.geometry.translate(0, 0.15, 0); crankArm.add(arm);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.14, 8), wood); grip.rotation.x = Math.PI / 2; grip.position.set(0, 0.3, 0.07); crankArm.add(grip);
  scene.add(crankArm);
  const platform = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.9), wood); platform.position.set(CX2 + 0.28, -0.6, CZ2); scene.add(platform);
  const dust = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.0), new THREE.MeshStandardMaterial({ color: 0x171310, roughness: 1 }));
  dust.rotation.x = -Math.PI / 2; dust.position.set(CX2 + 0.9, 0.012, CZ2); scene.add(dust);
  eng.addCollider({ minX: -1e3, maxX: CX2 + 0.45, minZ: CZ2 - 0.8, maxZ: CZ2 + 0.8 });
  let cranked = false;
  eng.addInteract({
    x: CX2 + 1.1, z: CZ2, r: 2.1,
    label: () => (pagesFound[1] ? '[E]  Re-read log page 2'
      : cranked ? '[E]  Take log page 2'
        : items.crank ? '[E]  Fit the handle — crank the coal chute'
          : '[E]  A coal chute — the crank handle is missing'),
    onE: () => {
      if (pagesFound[1]) { Snd.paper(); openLog(1); return; }
      if (!items.crank) { Snd.fail(); eng.banner('The axle is bare — its handle snapped off long ago.\nSomething iron glints in the rubble by the fallen block, east of here.', 3000); return; }
      if (!cranked) {
        cranked = true; crankArm.visible = true; Snd.creak(); Snd.thunk();
        eng.banner('The chute groans — the counterweight gives.\nSomething rides up out of the dark.', 2400);
        (platform as unknown as { userData: { rising?: boolean } }).userData.rising = true;
        pageBoard(CX2 + 0.32, 1.15, CZ2 + 0.01, 1, Math.PI / 2);
        return;
      }
      pagesFound[1] = true; Snd.success();
      openLog(1);
    },
  });
  // the platform rises once cranked (checked each frame below)
  risingPlatforms.push(platform);
}

/* ---- page 3: the high shelf in a random seaward arch (boat-hook needed) ---- */
const SHELF_Z = [-18, -12, -6, 0, 18][ri(5)]!;
{
  const SX = WW / 2 - 1.15;
  const plank = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.07, 1.35), wood); plank.position.set(SX, 3.05, SHELF_Z); scene.add(plank);
  for (const dz of [-0.5, 0.5]) {
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.06), darkIron);
    bracket.position.set(SX + 0.1, 2.82, SHELF_Z + dz); bracket.rotation.z = 0.6; scene.add(bracket);
  }
  const tin = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.44, 12), greenIron); tin.position.set(SX, 3.3, SHELF_Z + 0.25); scene.add(tin);
  const page3 = pageBoard(SX - 0.12, 3.35, SHELF_Z - 0.35, 2, -Math.PI / 2 + 0.12);
  const gl3 = new THREE.PointLight(0xffd9a0, 0.5, 4.5, 1.9); gl3.position.set(SX - 0.7, 3.2, SHELF_Z); scene.add(gl3);
  eng.addInteract({
    x: SX - 1.0, z: SHELF_Z, r: 2.4,
    label: () => (pagesFound[2] ? '[E]  Re-read log page 3'
      : items.hook ? '[E]  Hook the lamp-oil tin down' : '[E]  A high shelf — an oil tin, and paper behind it'),
    onE: () => {
      if (pagesFound[2]) { Snd.paper(); openLog(2); return; }
      if (!items.hook) { Snd.fail(); eng.banner('Too high, even on your toes.\nA long boat-hook leans somewhere by the daylit door.', 2800); return; }
      pagesFound[2] = true; Snd.thunk(); Snd.success();
      tin.position.set(SX - 1.3, 0.22, SHELF_Z + 0.3); tin.rotation.z = Math.PI / 2 - 0.2;
      page3.position.set(SX - 1.1, 0.9, SHELF_Z - 0.4); page3.rotation.y = -Math.PI / 2 + 0.5;
      gl3.position.y = 1.2;
      openLog(2);
    },
  });
}

/* ---- the two tools ---- */
{
  // crank handle, half-buried by the fallen block at (-8.5, 15)
  const HX = -7.5, HZ = 14.2;
  const g = new THREE.Group(); g.position.set(HX, 0.1, HZ); g.rotation.set(0, 0.7, 0.1);
  const a1 = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.34, 8), rustyIron); a1.rotation.z = Math.PI / 2; g.add(a1);
  const a2 = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.16, 8), rustyIron); a2.position.set(0.17, 0.07, 0); g.add(a2);
  scene.add(g);
  eng.addInteract({
    x: HX, z: HZ, r: 1.8,
    label: () => (items.crank ? null : '[E]  An iron crank handle, half-buried'),
    enabled: () => !items.crank,
    onE: () => { items.crank = true; g.visible = false; Snd.click(); eng.banner('Heavy, bent — but it will turn an axle.', 1800); },
  });
}
{
  // boat-hook leaning by the daylit exit door
  const BX = 4.15, BZ = D / 2 - 1.7;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 2.7, 8), wood);
  pole.position.set(BX, 1.32, BZ); pole.rotation.z = 0.22; scene.add(pole);
  const hookTip = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.02, 8, 14, Math.PI * 1.3), brass);
  hookTip.position.set(BX - 0.3, 2.62, BZ); hookTip.rotation.z = 0.6; scene.add(hookTip);
  eng.addInteract({
    x: BX, z: BZ - 0.6, r: 2.0,
    label: () => (items.hook ? null : '[E]  Take the long boat-hook'),
    enabled: () => !items.hook,
    onE: () => { items.hook = true; pole.visible = hookTip.visible = false; Snd.click(); eng.banner('Ash shaft, brass hook — made for reaching what the sea won\'t give back.', 2200); },
  });
}

/* the three pages render as three SEPARATE cards, side by side — no more
 * scrolling one long mixed list. A missing page shows where it still hides. */
const PAGE_SPOT = [
  'in a locked footlocker at the foot of his cot',
  'down the coal chute — it needs its crank',
  'on a high shelf, seaward wall — out of reach',
];
function renderPageCards(containerId: string, justRead: number | null): void {
  const wrap = $(containerId); wrap.innerHTML = '';
  const dates = ['MAR 3', 'OCT 22', 'JAN 9', 'JUN 17', 'NOV 30', 'APR 12'];
  let d = 0;
  for (let p = 0; p < 3; p++) {
    const card = document.createElement('div');
    if (!pagesFound[p]) {
      card.className = 'pagecard missing';
      card.innerHTML = `<h3>PAGE ${p + 1}<span class="pgno">MISSING</span></h3><p>Still hidden — ${PAGE_SPOT[p]}.</p>`;
      wrap.appendChild(card);
      continue;
    }
    card.className = 'pagecard' + (p === justRead ? ' just' : '');
    card.innerHTML = `<h3>PAGE ${p + 1}${p === justRead ? '<span class="pgno">JUST RECOVERED</span>' : ''}</h3>`;
    const ul = document.createElement('ul');
    [...pageClues[p]!.map((c) => c.text), PAGE_FLAVOR[p]![p === 2 ? 1 : 0]!].forEach((txt) => {
      const li = document.createElement('li');
      li.innerHTML = `<b>${dates[d++ % dates.length]}</b>${txt}`;
      ul.appendChild(li);
    });
    if (PAGE_HINTS[p]) {
      const note = document.createElement('li');
      note.className = 'marginnote';
      note.textContent = PAGE_HINTS[p]!;
      ul.appendChild(note);
    }
    card.appendChild(ul);
    wrap.appendChild(card);
  }
}
function openLog(justRead: number | null) {
  eng.setPaused(true);
  Snd.paper();
  $('logstatus').textContent = `PAGES RECOVERED: ${foundCount()} / 3` + (foundCount() < 3 ? ' — the rest are still hidden about the hall.' : ' — the whole night-watch doctrine. The console awaits the hand.');
  renderPageCards('logpages', justRead);
  $('log').style.display = 'flex';
  if (justRead !== null) {
    Journal.add('document', 'logpage:' + justRead, 4, `Keeper's log — page ${justRead + 1} (D. Hayes)`,
      pageClues[justRead]!.map((c) => '• ' + c.text).join('\n') + (PAGE_HINTS[justRead] ? '\n' + PAGE_HINTS[justRead] : ''));
    if (foundCount() === 3) Journal.objective('All three log pages recovered. Reason out the night-watch hand at the signal console to power the lamp.');
  }
}
$('logclose').addEventListener('click', () => { $('log').style.display = 'none'; eng.setPaused(false); });

/* ---- the board itself: a free-standing switchgear cabinet, proud of the
        right wall (the old panel sat half-sunk INTO the stone) ---- */
let gaugeNeedle: THREE.Mesh;
const slotFaces: THREE.MeshStandardMaterial[] = [];   // the five card windows — lit with the hand's colours on success
{
  const PZ = 7;
  const DEPTH = 0.6;
  const CX = WW / 2 - 0.95;            // cabinet centre — back panel 12.35, wall face 12.4
  const FACE = CX - DEPTH / 2;         // the face all the gear hangs on (11.75)
  // plinth, body, cap — grounded like real switchgear
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.18, 5.6), stoneDark); plinth.position.set(CX, 0.09, PZ); scene.add(plinth);
  const body = new THREE.Mesh(new THREE.BoxGeometry(DEPTH, 2.5, 5.3), darkIron); body.position.set(CX, 1.43, PZ); scene.add(body);
  const capTop = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.12, 5.45), darkSteel); capTop.position.set(CX, 2.74, PZ); scene.add(capTop);
  // conduit drops tying the cabinet into the ceiling along the wall
  for (const dz of [-2.2, 0, 2.2]) {
    const run = H - 2.8;
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, run, 8), steel);
    pipe.position.set(WW / 2 - 0.68, 2.8 + run / 2, PZ + dz); scene.add(pipe);
    const elbow = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.5, 8), steel);
    elbow.rotation.z = Math.PI / 2; elbow.position.set(CX + 0.1, 2.8, PZ + dz); scene.add(elbow);
  }
  eng.addCollider({ minX: FACE - 0.15, maxX: WW / 2 - 0.45, minZ: PZ - 2.9, maxZ: PZ + 2.9 });

  // five brass-framed card windows across the console face
  for (let i = 0; i < 5; i++) {
    const bz = PZ - 1.5 + i * 0.75;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, 0.54), brass);
    frame.position.set(FACE - 0.02, 1.85, bz); scene.add(frame);
    const winMat = new THREE.MeshStandardMaterial({ color: 0x0c0f14, emissive: 0x1a2740, emissiveIntensity: 0.45, roughness: 0.55 });
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.58), winMat);
    win.position.set(FACE - 0.06, 1.85, bz); win.rotation.y = -Math.PI / 2; scene.add(win);
    slotFaces.push(winMat);
    // slot ordinal under each window
    const oc = document.createElement('canvas'); oc.width = 64; oc.height = 40; const ox = oc.getContext('2d')!;
    ox.fillStyle = '#0d0f13'; ox.fillRect(0, 0, 64, 40); ox.fillStyle = '#ffe08a'; ox.font = 'bold 26px Georgia,serif'; ox.textAlign = 'center'; ox.fillText(String(i + 1), 32, 30);
    const ot = new THREE.CanvasTexture(oc); ot.colorSpace = THREE.SRGBColorSpace;
    const om = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.13), new THREE.MeshStandardMaterial({ map: ot, emissive: 0xffffff, emissiveMap: ot, emissiveIntensity: 0.9, roughness: 0.8 }));
    om.position.set(FACE - 0.05, 1.38, bz); om.rotation.y = -Math.PI / 2; scene.add(om);
  }
  // the card drawer, slightly ajar, and a worn deck on top of it
  const drawer = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.8), darkSteel);
  drawer.position.set(FACE - 0.14, 0.72, PZ + 2.2); scene.add(drawer);
  const deckMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.24), new THREE.MeshStandardMaterial({ color: 0xd8ccae, roughness: 0.95 }));
  deckMesh.position.set(FACE - 0.16, 0.83, PZ + 2.2); deckMesh.rotation.y = 0.2; scene.add(deckMesh);
  // one interact for the whole console
  eng.addInteract({
    x: FACE - 0.8, z: PZ, r: 2.6,
    label: () => (powered ? null : '[E]  The keeper\'s signal console — play the night-watch hand'),
    enabled: () => !powered,
    onE: () => openHand(),
  });

  // BUS LOAD gauge — the needle climbs with every correct throw
  {
    const gc = document.createElement('canvas'); gc.width = gc.height = 160; const gx = gc.getContext('2d')!;
    gx.fillStyle = '#101318'; gx.beginPath(); gx.arc(80, 80, 76, 0, Math.PI * 2); gx.fill();
    gx.strokeStyle = '#3a414c'; gx.lineWidth = 6; gx.stroke();
    gx.strokeStyle = '#dfe6ee'; gx.lineWidth = 3;
    for (let k = 0; k <= 6; k++) {
      const a = Math.PI * 1.25 - k * (Math.PI * 1.5 / 6);
      gx.beginPath(); gx.moveTo(80 + Math.cos(a) * 58, 80 - Math.sin(a) * 58); gx.lineTo(80 + Math.cos(a) * 68, 80 - Math.sin(a) * 68); gx.stroke();
    }
    gx.fillStyle = '#ffd873'; gx.font = 'bold 15px ui-monospace,monospace'; gx.textAlign = 'center'; gx.fillText('BUS LOAD', 80, 116);
    const gt = new THREE.CanvasTexture(gc); gt.colorSpace = THREE.SRGBColorSpace;
    const dial = new THREE.Mesh(new THREE.CircleGeometry(0.26, 24), new THREE.MeshStandardMaterial({ map: gt, emissive: 0xffffff, emissiveMap: gt, emissiveIntensity: 0.55, roughness: 0.6 }));
    dial.position.set(FACE - 0.04, 2.3, PZ + 2.28); dial.rotation.y = -Math.PI / 2; scene.add(dial);
    gaugeNeedle = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.2, 0.018), new THREE.MeshStandardMaterial({ color: 0xff5a3a, emissive: 0xff5a3a, emissiveIntensity: 0.8 }));
    gaugeNeedle.geometry.translate(0, 0.1, 0);
    gaugeNeedle.position.set(FACE - 0.07, 2.3, PZ + 2.28);
    gaugeNeedle.rotation.x = 1.15;                     // resting on the low peg
    scene.add(gaugeNeedle);
  }

  const note = document.createElement('canvas'); note.width = 256; note.height = 132; const nx = note.getContext('2d')!;
  nx.fillStyle = '#141210'; nx.fillRect(0, 0, 256, 132); nx.strokeStyle = '#e6c15a'; nx.lineWidth = 4; nx.strokeRect(6, 6, 244, 120);
  nx.fillStyle = '#ffd873'; nx.font = 'bold 20px ui-monospace,monospace'; nx.fillText('THE NIGHT WATCH', 18, 32);
  nx.fillStyle = '#eaf0ff'; nx.font = 'bold 15px ui-monospace,monospace';
  nx.fillText('5 CARDS, ONE ORDER', 18, 62); nx.fillText('rules per keeper\'s log', 18, 84);
  nx.fillStyle = '#ff9a7a'; nx.fillText('WRONG HAND TRIPS THE BUS', 18, 112);
  const nt = new THREE.CanvasTexture(note); nt.colorSpace = THREE.SRGBColorSpace;
  const nm = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.0), new THREE.MeshStandardMaterial({ map: nt, emissive: 0xffffff, emissiveMap: nt, emissiveIntensity: 0.95, roughness: 0.85 }));
  nm.position.set(WW / 2 - 0.63, 3.45, PZ); nm.rotation.y = -Math.PI / 2; scene.add(nm);
  const pl = new THREE.PointLight(0xfff0d0, 1.3, 8, 1.6); pl.position.set(FACE - 1.1, 2.4, PZ); scene.add(pl);
  eng.addInteract({
    x: FACE - 0.7, z: PZ + 3.4, r: 1.7,
    label: () => (powered ? null : '[E]  Review the recovered log pages'),
    enabled: () => !powered,
    onE: () => openLog(null),
  });
}

/* ===========================================================================
 * PLAYING THE HAND — the card table overlay. Click a card to seat it in the
 * next open slot; click a seated card to return it. On a wrong play the bus
 * trips, and the console tells you HOW MANY recovered rules the hand broke —
 * feedback you can actually reason with.
 * ==========================================================================*/
let powered = false, trips = 0;
let lastObj = ' ';   // objective HUD cache — re-rendered only when the text changes
const setGauge = (k: number) => { gaugeNeedle.rotation.x = 1.15 - k * 2.3; };
const picked: (SigCard | null)[] = [null, null, null, null, null];
const rulesRecovered = (): Rule[] => {
  const out: Rule[] = [];
  for (let p = 0; p < 3; p++) if (pagesFound[p]) out.push(...pageClues[p]!);
  return out;
};
function openHand() {
  eng.setPaused(true);
  Snd.paper();
  $('handfeedback').textContent = '';
  renderHand();
  $('hand').style.display = 'flex';
}
function renderHand() {
  $('handcount').textContent = `KEEPER'S LOG — ${foundCount()}/3 pages of rules recovered` + (foundCount() < 3 ? ' (footlocker · coal chute · high shelf)' : '');
  renderPageCards('handpages', null);
  // the drawer of twelve
  const dk = $('handdeck'); dk.innerHTML = '';
  DECK.forEach((k) => {
    const used = picked.some((p) => p && p.id === k.id);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'scard' + (used ? ' used' : '');
    b.style.setProperty('--cc', COLOR_HEX[k.c]);
    b.innerHTML = `<span class="sg">${SYM_GLYPH[k.s]}</span><span class="sn">${k.n}</span><span class="sc">${k.c}</span>`;
    b.disabled = used;
    b.addEventListener('click', () => {
      const slot = picked.indexOf(null);
      if (slot === -1) { $('handfeedback').textContent = 'The hand is full — return a card first.'; return; }
      picked[slot] = k; Snd.tick(); $('handfeedback').textContent = ''; renderHand();
    });
    dk.appendChild(b);
  });
  // the five seats of the watch
  const sl = $('handslots'); sl.innerHTML = '';
  picked.forEach((k, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sslot' + (k ? ' filled' : '');
    if (k) {
      b.style.setProperty('--cc', COLOR_HEX[k.c]);
      b.innerHTML = `<span class="sg">${SYM_GLYPH[k.s]}</span><span class="sn">${k.n}</span><span class="sc">${k.c}</span>`;
    } else {
      b.innerHTML = `<span class="ord">${i + 1}</span>`;
    }
    b.addEventListener('click', () => { if (picked[i]) { picked[i] = null; Snd.click(); renderHand(); } });
    sl.appendChild(b);
  });
}
$('handclear').addEventListener('click', () => { picked.fill(null); Snd.click(); renderHand(); });
$('handcancel').addEventListener('click', () => { $('hand').style.display = 'none'; eng.setPaused(false); });
$('handplay').addEventListener('click', () => {
  if (picked.some((k) => !k)) { Snd.fail(); $('handfeedback').textContent = 'Five cards make a watch — fill every seat.'; return; }
  const hand = picked.filter((k): k is SigCard => !!k);
  if (hand.every((k, i) => k.id === TARGET_HAND[i]!.id)) {
    Snd.thunk(); Snd.success();
    $('hand').style.display = 'none';
    eng.setPaused(false);
    powerUp();
    return;
  }
  trips++;
  Snd.sparks(); Snd.fail();
  const broken = rulesRecovered().filter((r) => !r.ok(hand)).length;
  $('handfeedback').textContent = broken > 0
    ? `THE BUS TRIPS — that hand breaks ${NUM_WORD[Math.min(broken, 5)]} of the recovered rule${broken > 1 ? 's' : ''}${trips > 1 ? ' (trip ' + trips + ')' : ''}. Work them like a ledger: what MUST be true of every seat?`
    : `The console spits it back. It fits everything recovered so far — but ${3 - foundCount()} page${foundCount() === 2 ? '' : 's'} of rules ${foundCount() === 2 ? 'is' : 'are'} still missing. Only the full doctrine names one hand.`;
});
function powerUp() {
  powered = true;
  Journal.objective('The lamp has power. Find his recorder in the dark — the cipher-word is a NAME you have read twice (Records 1 and 3).');
  setGauge(1);
  // the five windows light up in the colours of the true hand
  slotFaces.forEach((m, i) => {
    m.emissive.setHex(parseInt(COLOR_HEX[TARGET_HAND[i]!.c].slice(1), 16));
    m.emissiveIntensity = 1.3;
  });
  Snd.lampRise();
  consoleScr.emissiveIntensity = 1.1;
  lampMat.emissiveIntensity = 0.5; lampLight.intensity = 1.4;
  eng.banner('THE LAMP ANSWERS THE OLD SIGNAL — power flows.\nThe five windows burn in his colours. Now find your father\'s recorder in the dark.', 3000);
}

/* ---------- father's recorder — far dark corner ---------- */
{
  const RX = -9.5, RZ = -D / 2 + 4;
  const g = new THREE.Group(); g.position.set(RX, 0, RZ); g.rotation.y = 0.6;
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.08, 0.7), wood); top.position.y = 0.82; g.add(top);
  for (const p of [[-0.4, -0.28], [0.4, -0.28], [-0.4, 0.28], [0.4, 0.28]] as const) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.82, 0.06), darkIron); leg.position.set(p[0], 0.41, p[1]); g.add(leg); }
  const rec = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.34), darkSteel); rec.position.set(0, 0.92, 0); g.add(rec);
  const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 16), brass); reel.rotation.x = Math.PI / 2; reel.position.set(-0.12, 1.0, 0); g.add(reel);
  const reel2 = reel.clone(); reel2.position.x = 0.12; g.add(reel2);
  scene.add(g);
  const glow = new THREE.PointLight(0x8fd0ff, 0.0, 6, 2); glow.position.set(RX, 1.4, RZ); scene.add(glow);
  recGlow = glow;
  eng.addCollider({ minX: RX - 0.6, maxX: RX + 0.6, minZ: RZ - 0.5, maxZ: RZ + 0.5 });
  eng.addInteract({
    x: RX, z: RZ + 0.9, r: 2.0,
    label: () => (opened ? null : powered ? '[E]  Play the recorder / crack the cipher-word' : '[E]  Recorder - no power'),
    onE: () => { if (opened) return; if (powered) openConsole(); else eng.banner('The recorder is dead.\nRestore power first.', 2000); },
  });
}

/* ---------- the sealed chamber door + father (far end) ---------- */
const chamber = new THREE.Group(); chamber.position.set(0, 0, -D / 2 + 0.4);
let chamberDoor: THREE.Mesh;
const father = new THREE.Group();
{
  const frame = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.4, 8, 24, Math.PI), darkIron); frame.position.set(0, 2.6, 0.1); chamber.add(frame);
  const jamb = new THREE.Mesh(new THREE.BoxGeometry(3.2, 5.2, 0.5), darkIron); jamb.position.set(0, 2.6, 0); chamber.add(jamb);
  chamberDoor = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.9, 0.3), wood);
  chamberDoor.position.set(0, 1.55, 0.32); chamber.add(chamberDoor);
  const sensor = new THREE.Mesh(new THREE.CircleGeometry(0.16, 16), new THREE.MeshStandardMaterial({ color: 0x220, emissive: 0xffcf6a, emissiveIntensity: 0.6 }));
  sensor.position.set(0, 3.3, 0.5); chamber.add(sensor);
  const inner = new THREE.PointLight(0xffd9a0, 0, 10, 1.6); inner.position.set(0, 1.6, -0.6); chamber.add(inner);
  (chamber as unknown as { userData: { inner: THREE.PointLight } }).userData = { inner };
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 1 })); head.position.y = 1.75; father.add(head);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 1.2, 12), new THREE.MeshStandardMaterial({ color: 0x40301f, roughness: 1 })); body.position.y = 0.95; father.add(body);
  father.position.set(0, 0, -0.9); father.visible = false; chamber.add(father);
  scene.add(chamber);
  eng.addCollider({ minX: -1.6, maxX: 1.6, minZ: -D / 2 + 0.1, maxZ: -D / 2 + 0.9 });
  eng.addInteract({
    x: 0, z: -D / 2 + 1.6, r: 2.8,
    label: () => (chamberOpen && !ended ? '[E]  Approach your father' : null),
    enabled: () => chamberOpen && !ended,
    onE: openChoice,
  });
}
const chamberInner = (chamber.userData as { inner: THREE.PointLight }).inner;

/* ---------- the Wordle-style cipher puzzle ---------- */
interface WordEntry { w: string; c: string }
// The final lock draws on the whole case: the ledger's one unmarked name
// (Record 1) is the voice on the radio log and the signature on the death
// certificate (Record 3). The player has read it twice — and it's in the journal.
const pick: WordEntry = {
  w: 'REYES',
  c: '"The lamp opens for one word: the name of the man who wore my uniform, called the patrols off the night of the storm, and signed my death certificate. You\'ve read it twice already, Lantern."',
};
const TARGET = pick.w;
const MAXROW = 6;
let wrow = 0;
let chamberOpen = false, opened = false, ended = false, flashing = false, flashT = 0;
console.debug('[lighthouse] cipher-word (dev):', TARGET);

function buildGrid() {
  const grid = $('wgrid'); grid.innerHTML = '';
  for (let r = 0; r < MAXROW; r++) {
    const row = document.createElement('div'); row.className = 'wrow'; row.dataset['r'] = String(r);
    for (let c = 0; c < 5; c++) { const tile = document.createElement('div'); tile.className = 'wtile'; row.appendChild(tile); }
    grid.appendChild(row);
  }
}
function score(guess: string): string[] {
  const res = Array<string>(5).fill('absent');
  const t: (string | null)[] = TARGET.split('');
  const g = guess.split('');
  for (let i = 0; i < 5; i++) if (g[i] === t[i]) { res[i] = 'correct'; t[i] = null; }
  for (let i = 0; i < 5; i++) {
    if (res[i] === 'correct') continue;
    const idx = t.indexOf(g[i]!);
    if (idx > -1) { res[i] = 'present'; t[idx] = null; }
  }
  return res;
}
function paintRow(r: number, guess: string, res: string[]) {
  const row = document.querySelector('#wgrid .wrow[data-r="' + r + '"]');
  if (!row) return;
  const tiles = row.querySelectorAll<HTMLDivElement>('.wtile');
  for (let i = 0; i < 5; i++) { tiles[i]!.textContent = guess[i]!; tiles[i]!.classList.add(res[i]!); }
}
function openConsole() {
  eng.setPaused(true);
  Snd.tapeStart();
  $('wclue').textContent = pick.c;
  buildGrid(); wrow = 0;
  ($('wguess') as HTMLInputElement).value = '';
  $('consolefeedback').textContent = '';
  $('console').style.display = 'flex';
  setTimeout(() => ($('wguess') as HTMLInputElement).focus(), 50);
}
function submitGuess() {
  const inp = $('wguess') as HTMLInputElement;
  const guess = (inp.value || '').trim().toUpperCase();
  if (!/^[A-Z]{5}$/.test(guess)) { $('consolefeedback').textContent = 'Five letters, A-Z.'; return; }
  const res = score(guess);
  Snd.click();
  paintRow(wrow, guess, res);
  inp.value = ''; wrow++;
  if (guess === TARGET) {
    opened = true;
    Snd.tapeStop(); Snd.success();
    $('console').style.display = 'none';
    eng.setPaused(false);
    flashing = true; flashT = 0;
    eng.banner('THE LAMP ANSWERS\nThe cipher breaks. The beam swings to the chamber.', 3000);
    Journal.add('clue', 'cipher', 4, 'The lamp\'s word: REYES', 'The name that opened the chamber — the man who called the patrols off and signed the certificate. Dad built his last lock out of the one name he could never forget.');
    Journal.objective('The chamber door is opening at the far end of the hall. Go to it.');
    return;
  }
  if (wrow >= MAXROW) {
    $('consolefeedback').style.color = '#ffb27a';
    $('consolefeedback').textContent = 'The lamp stays dark. Read the clue again - the board resets.';
    setTimeout(() => { buildGrid(); wrow = 0; $('consolefeedback').textContent = ''; inp.focus(); }, 1800);
  } else {
    $('consolefeedback').style.color = '#ffb27a';
    $('consolefeedback').textContent = MAXROW - wrow + ' tries left.';
    inp.focus();
  }
}
$('wsubmit').addEventListener('click', submitGuess);
$('wguess').addEventListener('keydown', (e) => { if ((e as KeyboardEvent).code === 'Enter') submitGuess(); });
$('charcancel').addEventListener('click', () => { Snd.tapeStop(); $('console').style.display = 'none'; eng.setPaused(false); });

/* ===========================================================================
 * THE CLIMAX — reunion, choice, and a fully played-out in-world ending.
 * On choosing, the player's camera is taken on a slow orbit of the pedestal
 * while the hall itself acts the ending out; only then does the epilogue
 * screen fade in over the still-living scene.
 * ==========================================================================*/
const MEETING_LINES = [
  '"You came. Twenty years of signals down a dead channel — and you came."',
  '"02:51. Reyes called the patrols off, and the MARIS NOVA put her bow through the HALCYON. I went into the water with the ledger in an oilskin."',
  '"The old keeper pulled me out. When he died I took his post. A dead man makes a good watchman — nobody looks for him."',
  '"I watched you grow up through a spyglass, kid. Every birthday, from the water."',
  '"I couldn\'t surface. The moment they knew I was alive, you were leverage."',
  '"Reyes found the Lantern frequency last month. They know I\'m alive. So I sent the only message I had left."',
  '"Four records. Every name, every route, every photograph. It\'s your case now."',
  '"Whatever you choose — I\'m done running."',
];
let meetingShown = false;
let endingKind: '' | 'expose' | 'destroy' | 'bury' = '';
let cineT = -1;
let cineA0 = 0, cineR0 = 8, cineY0 = 1.65;

const ENDINGS: Record<string, { kick: string; title: string; body: string; quote: string; cls: string; epi: string[] }> = {
  expose: {
    kick: 'ENDING I — EXPOSE', title: 'The Beam Turns Outward', cls: 'end-expose',
    body: 'You broadcast all four records on Channel 16 and let the lamp blaze. By dawn the names are everywhere — the senator, the judge, the magnate, the port. The empire cannot un-see itself. Your father can never hide again, and neither can they.',
    quote: '"Let the whole coast see it burn."',
    epi: [
      'DAWN +1 — Channel 16 repeats the names every hour. Nobody can stop it.',
      'DAY 4 — The senator resigns mid-hearing. The judge never makes it to one.',
      'DAY 19 — A fishing crew waves at the lighthouse. This time, the lamp waves back.',
    ],
  },
  destroy: {
    kick: 'ENDING II — DESTROY', title: 'Ash and Saltwater', cls: 'end-destroy',
    body: 'You feed the records into the lamp\'s furnace and open the sluice behind you. The network loses its map, its ledger, its proof. Your family walks free into the dark — but the victims stay unnamed, and somewhere the empire simply starts again.',
    quote: '"Some things are safer as ash."',
    epi: [
      'NIGHT — The furnace takes the ledger first. The sea charts curl like kelp.',
      'DAY 2 — Four powerful people sleep easy. Somewhere, new routes are drawn.',
      'DAY 30 — You and he watch the tide. It keeps every secret you feed it.',
    ],
  },
  bury: {
    kick: 'ENDING III — BURY', title: 'The Lamp Goes Dark', cls: 'end-bury',
    body: 'You reseal the chamber and kill the light. The secret stays lost at sea, exactly as your father kept it for twenty years. You have him back — and the weight of everything you chose not to say.',
    quote: '"Home is worth more than the truth. I hope."',
    epi: [
      'NIGHT — The chamber seals. The great lens goes cold for the last time.',
      'DAY 12 — A "storm-damage" crew pours concrete into the stairwell.',
      'YEARS ON — Two keepers, one buried case file, and the tide coming in.',
    ],
  },
};

function openChoice() {
  eng.setPaused(true);
  if (!meetingShown) { meetingShown = true; runMeeting(); return; }
  showChoices();
}
function runMeeting() {
  Journal.answer('storm', 'Reyes called the patrols off; the MARIS NOVA rammed the HALCYON at 02:51. Dad survived, took the dead keeper\'s post, and kept the proof for twenty years. (Record 4)');
  Journal.answer('alive', 'Alive — he has been the lighthouse keeper all along. "Lantern" is you. (Record 4)');
  Journal.add('evidence', 'rec4', 4, 'RECORD 4 · The Final Message', 'Daniel Hayes, in person: the storm was murder by order; the ledger survived with him; Reyes knows he is alive. "Four records. It\'s your case now. Whatever you choose — I\'m done running."');
  Journal.secure(4);
  Journal.objective('Decide what the truth is worth.');
  Snd.heartbeat();
  Snd.reunion();                                 // the warm cue takes over the score
  const wrap = $('mlines'); wrap.innerHTML = '';
  ($('mnext') as HTMLElement).style.visibility = 'hidden';
  $('meeting').style.display = 'flex';
  // each line is TYPED, like the last twenty years finally finding words
  let li = 0;
  const typeLine = () => {
    if (li >= MEETING_LINES.length) {
      setTimeout(() => { ($('mnext') as HTMLElement).style.visibility = 'visible'; }, 700);
      return;
    }
    const line = MEETING_LINES[li]!;
    const p = document.createElement('p'); p.className = 'mline'; wrap.appendChild(p);
    let ci = 0;
    const step = () => {
      ci++;
      p.textContent = line.slice(0, ci);
      if (ci % 3 === 0) Snd.tick();
      if (ci < line.length) window.setTimeout(step, 26);
      else { li++; window.setTimeout(typeLine, 820); }
    };
    step();
  };
  window.setTimeout(typeLine, 600);
}
$('mnext').addEventListener('click', () => { $('meeting').style.display = 'none'; showChoices(); });
function showChoices() {
  const wrap = $('choices'); wrap.innerHTML = '';
  ([['expose', 'c-expose', 'EXPOSE THE CONSPIRACY', 'Broadcast every record. The empire falls in the open — and so does the last of your father\'s cover.'],
    ['destroy', 'c-destroy', 'DESTROY THE EVIDENCE', 'Burn the records, scuttle the caves. Cripple the network; leave the victims unnamed.'],
    ['bury', 'c-bury', 'BURY THE SECRET', 'Reseal the chamber, kill the light. Keep him. Keep the silence.']] as [string, string, string, string][])
    .forEach((row, i) => {
      const b = document.createElement('button');
      b.className = 'echoice ' + row[1];
      b.style.animationDelay = (0.15 + i * 0.22) + 's';
      b.innerHTML = '<div class="t">' + row[2] + '</div><div class="d">' + row[3] + '</div>';
      b.addEventListener('mouseenter', () => Snd.tick());
      b.addEventListener('click', () => choose(row[0] as 'expose' | 'destroy' | 'bury'));
      wrap.appendChild(b);
    });
  $('choice').style.display = 'flex';
}
function spawnEndFx(kind: string) {
  const fx = $('endfx'); fx.innerHTML = '';
  const n = kind === 'bury' ? 12 : 18;
  for (let i = 0; i < n; i++) {
    const s = document.createElement('i');
    s.style.left = (Math.random() * 100).toFixed(1) + '%';
    s.style.animationDelay = (Math.random() * 4).toFixed(2) + 's';
    s.style.animationDuration = (4 + Math.random() * 6).toFixed(2) + 's';
    s.style.setProperty('--drift', ((Math.random() - 0.5) * 120).toFixed(0) + 'px');
    fx.appendChild(s);
  }
}

/* ---- in-world FX rigs (built lazily when an ending begins) ---- */
const lightRings: { m: THREE.Mesh; t: number }[] = [];
let ringTimer = 0;
let firePts: THREE.Points | null = null;
let fireVel: number[] = [];
let smoke: THREE.Mesh[] = [];
let fireLight: THREE.PointLight | null = null;
let dustFall: THREE.Points | null = null;
let snuffIdx = 0, snuffTimer = 0;
let lanternOrder: Lantern[] = [];

function beginWorldEnding(kind: 'expose' | 'destroy' | 'bury') {
  if (kind === 'destroy') {
    const n = 110;
    const pos = new Float32Array(n * 3);
    fireVel = [];
    for (let i = 0; i < n; i++) {
      const a = rf(0, Math.PI * 2), r = rf(0.2, 1.5);
      pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = rf(PED_TOP, PED_TOP + 3.2); pos[i * 3 + 2] = Math.sin(a) * r;
      fireVel.push(rf(0.8, 2.4));
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    firePts = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xff9a4a, size: 0.16, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    scene.add(firePts);
    for (let i = 0; i < 10; i++) {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.2),
        new THREE.MeshBasicMaterial({ color: 0x151210, transparent: true, opacity: 0.28, depthWrite: false }));
      s.position.set(rf(-1, 1), PED_TOP + rf(1, 3), rf(-1, 1));
      scene.add(s); smoke.push(s);
    }
    fireLight = new THREE.PointLight(0xff7a3a, 2.5, 26, 1.4); fireLight.position.set(0, PED_TOP + 2.2, 0); scene.add(fireLight);
  } else if (kind === 'bury') {
    lanternOrder = [...lanterns].sort((a, b) => a.z - b.z);   // back of the hall first
    snuffIdx = 0; snuffTimer = 0;
    const n = 160;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = rf(-WW / 2 + 1, WW / 2 - 1); pos[i * 3 + 1] = rf(1, H); pos[i * 3 + 2] = rf(-D / 2 + 1, D / 2 - 1); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    dustFall = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0x9aa4ae, size: 0.06, transparent: true, opacity: 0.5, depthWrite: false }));
    scene.add(dustFall);
  }
}

/* while the hall acts the ending out, these caption cards NARRATE it —
 * so the player always knows exactly what their choice is doing */
const END_CAPTIONS: Record<string, [number, string][]> = {
  expose: [
    [0.6, 'The lamp roars to full power.'],
    [2.5, 'Channel 16, repeating: every name, every route, every photograph.'],
    [4.5, 'By dawn, the whole coast will know what you know.'],
  ],
  destroy: [
    [0.6, 'The furnace door swings open.'],
    [2.5, 'Twenty years of proof — page by page — into the fire.'],
    [4.5, 'The tide will take the ashes by morning.'],
  ],
  bury: [
    [0.6, 'You close the chamber door together.'],
    [2.5, 'One by one, the lanterns go dark.'],
    [4.6, 'The sea keeps its secret. And you keep him.'],
  ],
};

function choose(key: 'expose' | 'destroy' | 'bury') {
  ended = true;
  endingKind = key;
  Snd.ending(key);
  $('choice').style.display = 'none';
  // the clock stops the moment the choice is made — this is the run's total
  const total = elapsedMs();
  freezeTimer(total);
  // cinematic camera: orbit the pedestal while the hall plays the ending out
  const cx = eng.camera.position.x, cz = eng.camera.position.z;
  cineA0 = Math.atan2(cx, cz);
  cineR0 = Math.max(5, Math.hypot(cx, cz));
  cineY0 = eng.camera.position.y;
  cineT = 0;
  eng.view.cinematic = true;   // the ending orbit is a cutscene in either view
  beginWorldEnding(key);
  // narration cards over the world-ending
  const cine = $('cine');
  END_CAPTIONS[key]!.forEach(([at, txt]) => {
    window.setTimeout(() => { cine.textContent = txt; cine.classList.add('show'); Snd.tick(); }, at * 1000);
    window.setTimeout(() => { cine.classList.remove('show'); }, (at + 1.7) * 1000);
  });
  // the epilogue screen arrives only after the hall has had its say
  const e = ENDINGS[key]!;
  const endEl = $('ending');
  endEl.className = 'overlay ' + e.cls;
  $('endkick').textContent = e.kick; $('endtitle').textContent = e.title; $('endbody').textContent = e.body; $('endquote').textContent = e.quote;
  $('endtime').textContent = `CASE CLOSED · 4/4 RECORDS · TOTAL TIME ${fmt(total)}`;
  const epi = $('endepi'); epi.innerHTML = '';
  e.epi.forEach((line, i) => {
    const li = document.createElement('li');
    li.textContent = line;
    li.style.animationDelay = (2.2 + i * 1.3) + 's';
    epi.appendChild(li);
  });
  spawnEndFx(key);
  setTimeout(() => { cine.classList.remove('show'); endEl.style.display = 'flex'; }, 6200);
  try { sessionStorage.removeItem('lp_progress'); } catch { /* ignore */ }
  clearTimer();
}
$('restart').addEventListener('click', () => { try { sessionStorage.removeItem('lp_journal'); } catch { /* ignore */ } window.location.href = 'index.html'; });

/* ---------- animation ---------- */
eng.run((dt, t) => {
  kit.update(dt, t);
  if (recGlow) recGlow.intensity = powered && !opened ? 0.8 + Math.sin(t * 3) * 0.5 : 0;
  if (powered && !flashing && !chamberOpen) { lampMat.emissiveIntensity = 0.5 + Math.sin(t * 3) * 0.12; }

  // objective tracker — the next move, always on screen, never ambiguous
  const obj = ended ? ''
    : !powered
      ? (foundCount() < 3
        ? `OBJECTIVE — find the keeper's log pages · ${foundCount()}/3 recovered`
        : 'OBJECTIVE — reason out the night-watch hand at the signal console')
      : !opened
        ? 'OBJECTIVE — find his recorder in the dark · crack the cipher-word'
        : !chamberOpen
          ? 'OBJECTIVE — the lamp answers · watch the chamber door'
          : 'OBJECTIVE — approach your father · decide what the truth is worth';
  if (obj !== lastObj) {
    lastObj = obj;
    const el = $('objective');
    el.textContent = obj;
    el.style.display = obj ? 'block' : 'none';
  }

  // the coal-chute platform rides up once the crank is fitted
  for (const p of risingPlatforms) {
    if (p.userData['rising'] && p.position.y < 1.05) p.position.y = Math.min(1.05, p.position.y + dt * 0.8);
  }

  // ambient dust in the god-ray
  {
    const pos = dustPts.geometry.attributes['position'] as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      let y = pos.getY(i) - dt * 0.14;
      if (y < 0.4) y = H - 0.6;
      pos.setY(i, y);
      pos.setX(i, pos.getX(i) + Math.sin(t * 0.6 + i) * dt * 0.05);
    }
    pos.needsUpdate = true;
  }

  if (flashing) {
    flashT += dt;
    const on = Math.sin(flashT * 9) > 0;
    lampMat.emissiveIntensity = on ? 3.2 : 0.3; lampLight.intensity = on ? 4.2 : 0.6;
    beamPivot.rotation.y += dt * 1.4;
    const bm = beam.material as THREE.MeshBasicMaterial;
    bm.opacity = Math.min(0.17, bm.opacity + dt * 0.1);
    if (flashT > 2.6) {
      beamPivot.rotation.y = -Math.PI / 2;
      if (!chamberOpen) { chamberOpen = true; Snd.rumbleOpen(); eng.banner('THE SEAL BREAKS\nThe chamber door lifts. Someone is inside.', 3000); }
    }
  }
  if (chamberOpen) {
    if (endingKind !== 'bury' && chamberDoor.position.y < 4.8) chamberDoor.position.y += dt * 1.2;
    if (!endingKind) {
      chamberInner.intensity = Math.min(2.6, chamberInner.intensity + dt * 1.2);
      lampMat.emissiveIntensity = 2.6; lampLight.intensity = 3.2;
      beamPivot.rotation.y = -Math.PI / 2;
      // he steps out of the dark, into the lamplight
      father.position.z = Math.min(0.55, father.position.z + dt * 0.11);
    }
    father.visible = true;
  }

  /* ---- cinematic camera orbit while an ending plays ---- */
  if (cineT >= 0) {
    cineT += dt;
    const ease = Math.min(1, cineT / 4.5);
    const k = ease * ease * (3 - 2 * ease);                       // smoothstep
    const ang = cineA0 + cineT * 0.22;
    const rad = cineR0 + (9.5 - cineR0) * k;
    const y = cineY0 + (3.6 - cineY0) * k;
    eng.camera.position.set(Math.sin(ang) * rad, y, Math.cos(ang) * rad);
    eng.camera.lookAt(0, PED_TOP + 2.3, 0);
  }

  /* ---- the chosen ending takes over the whole hall ---- */
  const bm2 = beam.material as THREE.MeshBasicMaterial;
  if (endingKind === 'expose') {
    // LIGHT-STORM: the beam races, and rings of light roll off the lamp
    beamPivot.rotation.y += dt * 3.6;
    bm2.opacity = Math.min(0.34, bm2.opacity + dt * 0.12);
    lampMat.emissive.setHex(0xeaf6ff);
    lampMat.emissiveIntensity = 3.2 + Math.sin(t * 11) * 1.0;
    lampLight.color.setHex(0xeaf6ff); lampLight.intensity = 5.0 + Math.sin(t * 11) * 1.4;
    chamberInner.intensity = 3.2;
    shaftSpot.intensity = 6 + Math.sin(t * 9) * 2;
    ringTimer += dt;
    if (ringTimer > 0.75 && lightRings.length < 9) {
      ringTimer = 0;
      const m = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.07, 8, 48),
        new THREE.MeshBasicMaterial({ color: 0xbfe9ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.rotation.x = Math.PI / 2; m.position.set(0, PED_TOP + 2.55, 0);
      scene.add(m); lightRings.push({ m, t: 0 });
    }
    for (let i = lightRings.length - 1; i >= 0; i--) {
      const r = lightRings[i]!;
      r.t += dt;
      const s = 1 + r.t * 9;
      r.m.scale.set(s, s, s);
      (r.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.55 - r.t * 0.22);
      if (r.t > 2.6) { scene.remove(r.m); lightRings.splice(i, 1); }
    }
  } else if (endingKind === 'destroy') {
    // FURNACE: embers spiral off the pedestal, smoke rolls, the hall gutters orange
    bm2.opacity = Math.max(0, bm2.opacity - dt * 0.08);
    lampMat.emissive.setHex(0xff6a2a);
    lampMat.emissiveIntensity = 1.6 + Math.random() * 1.5;
    lampLight.color.setHex(0xff7a3a); lampLight.intensity = 2.2 + Math.random() * 2.0;
    chamberInner.color.setHex(0xff9a5a);
    shaftSpot.color.setHex(0xffb27a); shaftSpot.intensity = Math.max(1.2, shaftSpot.intensity - dt * 1.5);
    if (fireLight) fireLight.intensity = 2.0 + Math.random() * 2.2;
    if (firePts) {
      const pos = firePts.geometry.attributes['position'] as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) + fireVel[i]! * dt;
        let x = pos.getX(i) + Math.sin(t * 3 + i) * dt * 0.5;
        let z = pos.getZ(i) + Math.cos(t * 2.6 + i) * dt * 0.5;
        if (y > PED_TOP + rf(3.4, 5.2)) { y = PED_TOP + 0.2; const a = rf(0, Math.PI * 2), r = rf(0.2, 1.4); x = Math.cos(a) * r; z = Math.sin(a) * r; }
        pos.setXYZ(i, x, y, z);
      }
      pos.needsUpdate = true;
    }
    smoke.forEach((s, i) => {
      s.position.y += dt * 0.7;
      s.scale.addScalar(dt * 0.45);
      s.lookAt(eng.camera.position);
      const m = s.material as THREE.MeshBasicMaterial;
      m.opacity = Math.max(0, m.opacity - dt * 0.02);
      if (s.position.y > H - 0.5) { s.position.set(rf(-1, 1), PED_TOP + 1, rf(-1, 1)); s.scale.set(1, 1, 1); m.opacity = 0.28; }
      void i;
    });
    lanterns.forEach((ln, i) => { ln.light.intensity = 0.7 + Math.abs(Math.sin(t * 7 + i)) * 0.8; ln.light.color.setHex(0xff8a4a); });
  } else if (endingKind === 'bury') {
    // THE LONG BLACKOUT: lanterns snuffed one by one, dust falls, the door reseals
    bm2.opacity = Math.max(0, bm2.opacity - dt * 0.1);
    lampMat.emissiveIntensity = Math.max(0, lampMat.emissiveIntensity - dt * 0.45);
    lampLight.intensity = Math.max(0, lampLight.intensity - dt * 0.6);
    snuffTimer += dt;
    if (snuffTimer > 0.5 && snuffIdx < lanternOrder.length) {
      snuffTimer = 0;
      const ln = lanternOrder[snuffIdx++]!;
      ln.light.intensity = 0; ln.glass.emissiveIntensity = 0.04;
      Snd.click();
    }
    if (chamberDoor.position.y > 1.55) { chamberDoor.position.y = Math.max(1.55, chamberDoor.position.y - dt * 0.9); }
    chamberInner.intensity = Math.max(0, chamberInner.intensity - dt * 0.8);
    shaftSpot.color.setHex(0x9fc2dc);
    shaftSpot.intensity = Math.max(0.5, shaftSpot.intensity - dt * 0.9);
    (shaftCone.material as THREE.MeshBasicMaterial).opacity = Math.max(0.03, (shaftCone.material as THREE.MeshBasicMaterial).opacity - dt * 0.012);
    if (dustFall) {
      const pos = dustFall.geometry.attributes['position'] as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) - dt * rf(0.25, 0.6);
        if (y < 0.1) y = H - 0.3;
        pos.setY(i, y);
      }
      pos.needsUpdate = true;
    }
    if (scene.background instanceof THREE.Color) scene.background.multiplyScalar(Math.max(0, 1 - dt * 0.2));
  }
});

/* ---------- audio: the cellar theme starts on the first click ---------- */
let audioOn = false;
$('start').addEventListener('click', () => {
  Snd.init();
  if (!audioOn && Snd.ready) { audioOn = true; Snd.theme('cellar'); }
});
