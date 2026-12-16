import * as THREE from 'three';
import { Engine, Progress } from './engine';
import { caveRock, woodPlank, gravel, fernTex } from './textures';
import { Snd } from './audio';
import { Passage, handoff, chapter, takeArrival, continueRide, say, isDebug } from './passage';
import { concreteWall, concreteFloor } from './textures';
import { Journal } from './journal';
import { Q, TAPES, NETWORK, type Mark } from './story';

/* ===========================================================================
 * THE LIGHTHOUSE PROTOCOL — Record 2: The Routes  ·  "The Sea Caves"
 * A flooded smugglers' boat cave beneath the complex: rock cavern, timber
 * dock, a moored longship and rowboat, a pier scaffold hung with net-floats,
 * crates and ferns, misty teal water. Read the tide-marks on the four sluice
 * wheels and open them from the HIGHEST mark down to the LOWEST (the ebb) to
 * drain the harbour and open the chart chest. Wrong order = the sea surges back.
 * ===========================================================================*/

const $ = (id: string) => document.getElementById(id)!;
const ri = (n: number) => (Math.random() * n) | 0;
const rf = (a: number, b: number) => a + Math.random() * (b - a);

const W = 36, D = 32, H = 9;           // cavern extent (tall + wide)
const eng = new Engine({
  background: 0x0e2a30,
  fogColor: 0x184048, fogDensity: 0.011,
  spawn: [0, D / 2 - 4],
  exposure: 1.5,
  bloom: [0.32, 0.5, 0.82],
  hemi: [0x8fd6d8, 0x16343a, 1.15],
  ambient: [0x35606a, 0.7],
});
const { scene } = eng;

/* ---------- gate placement — decided FIRST so nothing can spawn on a gate.
 * Four of six wall-hollows are used each run (so the hunt is fresh), every
 * random boulder / spike / fern keeps a clearance radius from all six, and a
 * deliberate screen-rock in front of each gate hides it from the open water:
 * the gates are hard to FIND, but nothing collides or coincides with them. */
const shuffleArr = <T,>(a: T[]): T[] => { for (let i = a.length - 1; i > 0; i--) { const k = ri(i + 1); const t = a[i]!; a[i] = a[k]!; a[k] = t; } return a; };
const GATE_CANDIDATES: [number, number, number][] = [
  [-14.2, 5.0, Math.PI / 2],       // left wall, mid
  [14.2, -5.5, -Math.PI / 2],      // right wall, deep
  [-13.0, -11.8, 0.7],             // back-left corner
  [12.6, 9.8, Math.PI + 0.55],     // front-right
  [5.8, -13.6, 0.15],              // back wall, beside the vault glow
  [-15.0, 11.6, Math.PI * 0.78],   // front-left corner
];
const GATE_SPOTS = shuffleArr([...GATE_CANDIDATES]).slice(0, 4);
const nearGate = (x: number, z: number, r = 2.7) => GATE_CANDIDATES.some(([gx, gz]) => Math.hypot(x - gx, z - gz) < r);

/* ---------- materials ---------- */
const rock = new THREE.MeshStandardMaterial({ map: caveRock('#42544c'), roughness: 1 });
const rockDark = new THREE.MeshStandardMaterial({ map: caveRock('#2c3a36'), roughness: 1 });
const gravelMat = new THREE.MeshStandardMaterial({ map: gravel('#4c524a'), roughness: 0.95 });
const plankMat = new THREE.MeshStandardMaterial({ map: woodPlank('#6f6a5c'), roughness: 0.85 });
const plankDark = new THREE.MeshStandardMaterial({ map: woodPlank('#544e42'), roughness: 0.9 });
const beamMat = new THREE.MeshStandardMaterial({ color: 0x6a6152, roughness: 0.85 });
const hullMat = new THREE.MeshStandardMaterial({ map: woodPlank('#7c6a48'), roughness: 0.8 });
const steel = new THREE.MeshStandardMaterial({ color: 0x6b7178, roughness: 0.45, metalness: 0.75 });
const rust = new THREE.MeshStandardMaterial({ color: 0x7a4a2e, roughness: 0.85, metalness: 0.3 });
const brass = new THREE.MeshStandardMaterial({ color: 0xb8863b, roughness: 0.35, metalness: 0.85 });
const floatMat = new THREE.MeshStandardMaterial({ color: 0xdfe6df, roughness: 0.7 });
const ropeMat = new THREE.MeshStandardMaterial({ color: 0x8a7c5a, roughness: 1 });
for (const mm of [rock, rockDark, gravelMat]) { if (mm.map) mm.map.anisotropy = 8; }

/* ---------- shell: gravel bed, rocky walls, low rock ceiling ---------- */
const bed = new THREE.Mesh(new THREE.PlaneGeometry(W, D), gravelMat);
bed.rotation.x = -Math.PI / 2; scene.add(bed);
const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), rockDark);
ceil.rotation.x = Math.PI / 2; ceil.position.y = H; scene.add(ceil);
/* connecting routes cut through the rock: IN from the tidal lock (south wall,
 * x≈3.5, down a stone stair) and OUT through the pump-room door (north, x≈-9) */
const IN_X = 3.5, OUT_X = -9, GAPW = 1.2, ARCH = 3.0;
const rockSlab = (x1: number, z1: number, x2: number, z2: number, y0 = 0, y1 = H) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(x2 - x1, y1 - y0, z2 - z1), rock);
  m.position.set((x1 + x2) / 2, (y0 + y1) / 2, (z1 + z2) / 2); scene.add(m);
};
rockSlab(-W / 2 - 0.6, D / 2 - 0.6, IN_X - GAPW, D / 2 + 0.6); rockSlab(IN_X + GAPW, D / 2 - 0.6, W / 2 + 0.6, D / 2 + 0.6);
rockSlab(IN_X - GAPW, D / 2 - 0.6, IN_X + GAPW, D / 2 + 0.6, ARCH, H);
rockSlab(-W / 2 - 0.6, -D / 2 - 0.6, OUT_X - GAPW, -D / 2 + 0.6); rockSlab(OUT_X + GAPW, -D / 2 - 0.6, W / 2 + 0.6, -D / 2 + 0.6);
rockSlab(OUT_X - GAPW, -D / 2 - 0.6, OUT_X + GAPW, -D / 2 + 0.6, ARCH, H);
for (const [x, z, w, d] of [[-W / 2, 0, 1.2, D], [W / 2, 0, 1.2, D]] as const) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, H, d), rock);
  m.position.set(x, H / 2, z); scene.add(m);
}
const OW = W / 2 + 0.6, OD = D / 2 + 0.6;
eng.addCollider({ minX: -OW, maxX: IN_X - GAPW, minZ: D / 2 - 0.7, maxZ: OD }); eng.addCollider({ minX: IN_X + GAPW, maxX: OW, minZ: D / 2 - 0.7, maxZ: OD });
eng.addCollider({ minX: -OW, maxX: OUT_X - GAPW, minZ: -OD, maxZ: -D / 2 + 0.7 }); eng.addCollider({ minX: OUT_X + GAPW, maxX: OW, minZ: -OD, maxZ: -D / 2 + 0.7 });
eng.addCollider({ minX: -OW, maxX: -W / 2 + 0.7, minZ: -OD, maxZ: OD });
eng.addCollider({ minX: W / 2 - 0.7, maxX: OW, minZ: -OD, maxZ: OD });

// craggy rock SHELL — dense overlapping boulders cover every wall so no flat
// plane is ever visible (this is what makes it read as a cave, not a room).
const chunkGeo = new THREE.IcosahedronGeometry(1, 1);
const wallLine = (fixed: 'x' | 'z', sign: number) => {
  const span = fixed === 'x' ? D : W;
  for (let d = -span / 2 + 1; d < span / 2; d += rf(1.3, 2.2)) {
    for (let up = 0; up < 3; up++) {
      const s = rf(1.8, 3.4);
      const along = d + rf(-0.6, 0.6);
      const x = fixed === 'x' ? sign * (W / 2 - rf(0, 0.7)) : along;
      const z = fixed === 'x' ? along : sign * (D / 2 - rf(0, 0.7));
      if (fixed === 'z' && sign > 0 && Math.abs(x) < 7) continue; // keep the dock wall open
      if (fixed === 'z' && sign < 0 && Math.abs(x - OUT_X) < 2.4 + s * 0.8) continue; // the pump-room door
      // never bury a gate: clearance accounts for THIS rock's actual reach
      // (scale = its radius), on every row — big top-row boulders used to
      // stretch down and clip straight through the sluice wheels.
      if (nearGate(x, z, 2.6 + s * 1.15)) continue;
      const b = new THREE.Mesh(chunkGeo, up % 2 ? rock : rockDark);
      b.scale.set(s, s * rf(1.3, 2.3), s);
      b.position.set(x, up * (H / 3) + rf(-0.4, 0.7), z);
      b.rotation.set(rf(0, 6), rf(0, 6), rf(0, 6));
      scene.add(b);
    }
  }
};
wallLine('x', -1); wallLine('x', 1); wallLine('z', -1); wallLine('z', 1);
// scattered floor boulders
for (let k = 0; k < 16; k++) {
  const x = rf(-W / 2 + 2, W / 2 - 2), z = rf(-D / 2 + 2, D / 2 - 2);
  if (Math.abs(x) < 12 && z > -13 && z < 11) continue;   // keep the central harbour + chest clear
  if (Math.hypot(x - OUT_X, z + D / 2) < 6) continue;      // and the path to the pump-room door
  const s = rf(0.9, 2.0);
  if (nearGate(x, z, 2.4 + s)) continue;                 // radius-aware: no boulder can touch a gate
  const b = new THREE.Mesh(chunkGeo, k % 2 ? rock : rockDark);
  b.scale.set(s, s * rf(0.7, 1.3), s); b.position.set(x, s * 0.3, z);
  b.rotation.set(rf(0, 6), rf(0, 6), rf(0, 6)); scene.add(b);
}
// ceiling rock clumps so the roof isn't a flat slab
for (let k = 0; k < 26; k++) {
  const x = rf(-W / 2 + 1, W / 2 - 1), z = rf(-D / 2 + 1, D / 2 - 1);
  const s = rf(1.4, 2.8);
  const b = new THREE.Mesh(chunkGeo, rockDark);
  b.scale.set(s, s * rf(0.5, 0.9), s); b.position.set(x, H - rf(0.2, 1.1), z);
  b.rotation.set(rf(0, 6), rf(0, 6), rf(0, 6)); scene.add(b);
}
// stalactites from the ceiling + stalagmites
const spikeGeo = new THREE.ConeGeometry(0.4, 2.4, 8);
for (let k = 0; k < 40; k++) {
  const x = rf(-W / 2 + 1, W / 2 - 1), z = rf(-D / 2 + 1, D / 2 - 1);
  if (Math.hypot(x, z - (D / 2 - 4)) < 3) continue;
  if (Math.hypot(x - OUT_X, z + D / 2) < 4 || Math.hypot(x - IN_X, z - D / 2) < 3) continue;
  const up = Math.random() < 0.45;
  const s = rf(0.5, 1.5);
  if (nearGate(x, z, (up ? 3.0 : 2.7) + s * 0.5)) continue;   // no spikes through the gates
  const m = new THREE.Mesh(spikeGeo, rockDark); m.scale.setScalar(s);
  if (up) m.position.set(x, 1.2 * s, z);
  else { m.position.set(x, H - 1.2 * s, z); m.rotation.z = Math.PI; }
  scene.add(m);
}
// distant arch: a brighter teal mist plane at the far end (the cave mouth)
const mouth = new THREE.Mesh(new THREE.PlaneGeometry(7, 5),
  new THREE.MeshBasicMaterial({ color: 0x8fe0e4, transparent: true, opacity: 0.3 }));
mouth.position.set(0, 3.0, -D / 2 + 1.4); scene.add(mouth);
const mouthGlow = new THREE.PointLight(0x8fe6ea, 1.6, 26, 1.6); mouthGlow.position.set(0, 3.2, -D / 2 + 3.5); scene.add(mouthGlow);
// dramatic shaft of light from a crack in the roof (crisp key + rim)
const key = new THREE.SpotLight(0xcff0f0, 3.4, 42, Math.PI / 5, 0.5, 1.2);
key.position.set(-4, H + 2, 1); key.target.position.set(-8, 0, -2);
scene.add(key); scene.add(key.target);
const rim = new THREE.DirectionalLight(0xbfe4e6, 0.55);
rim.position.set(4, 9, 7);
scene.add(rim);

/* ---------- misty water (drains on solve) ---------- */
const WATER_HI = 0.92, WATER_LO = -1.4;
const waterMat = new THREE.MeshStandardMaterial({
  color: 0x1f6c74, transparent: true, opacity: 0.88, roughness: 0.08, metalness: 0.6,
  emissive: 0x0a2e33, emissiveIntensity: 0.26,
});
const water = new THREE.Mesh(new THREE.PlaneGeometry(W - 1.4, D - 1.4, 28, 28), waterMat);
water.rotation.x = -Math.PI / 2; water.position.y = WATER_HI; scene.add(water);
const basePos = (water.geometry.attributes['position'] as THREE.BufferAttribute).clone();
const glowA = new THREE.PointLight(0x2fe0d0, 1.8, 22, 1.6); glowA.position.set(-7, 0.3, -4); scene.add(glowA);
const glowB = new THREE.PointLight(0x3fb0ff, 1.5, 20, 1.6); glowB.position.set(8, 0.3, 2); scene.add(glowB);
// warm lantern accents for contrast
const lantA = new THREE.PointLight(0xffb060, 1.6, 12, 1.6); lantA.position.set(12.5, 3.4, 2); scene.add(lantA);
const lantB = new THREE.PointLight(0xffc070, 1.0, 8, 1.6); lantB.position.set(-1.6, 2.0, D / 2 - 4.2); scene.add(lantB);

/* ---------- timber dock (walkway the player stands on) ---------- */
function plankFloor(cx: number, cz: number, w: number, d: number, ry = 0) {
  const g = new THREE.Group(); g.position.set(cx, 0.05, cz); g.rotation.y = ry;
  const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, d), plankMat); g.add(top);
  scene.add(g);
}
plankFloor(0, D / 2 - 4.5, 12, 7);          // main dock at spawn
plankFloor(0, D / 2 - 9.5, 4.2, 6);         // jetty reaching toward the water
// dock edge posts + rail (like the reference)
for (let x = -6; x <= 6; x += 2) {
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.1, 8), plankDark);
  post.position.set(x, 0.45, D / 2 - 8); scene.add(post);
}
{
  const rail = new THREE.Mesh(new THREE.BoxGeometry(12, 0.12, 0.12), plankDark);
  rail.position.set(0, 0.95, D / 2 - 8); scene.add(rail);
  eng.addCollider({ minX: -6.2, maxX: 6.2, minZ: D / 2 - 8.25, maxZ: D / 2 - 7.75 });
}

/* ---------- moored Viking longship (left) ---------- */
function longship(px: number, pz: number, ry: number) {
  const g = new THREE.Group(); g.position.set(px, 0, pz); g.rotation.y = ry;
  const L = 11;
  // hull bottom + clinker strakes
  const bottom = new THREE.Mesh(new THREE.BoxGeometry(L * 0.86, 0.4, 1.1), hullMat); bottom.position.y = 0.35; g.add(bottom);
  for (let p = 0; p < 5; p++) {
    const y = 0.5 + p * 0.17;
    for (const sgn of [-1, 1]) {
      const strake = new THREE.Mesh(new THREE.BoxGeometry(L * (0.88 - p * 0.02), 0.17, 0.08), hullMat);
      strake.position.set(0, y, sgn * (0.5 + p * 0.11)); strake.rotation.x = sgn * 0.14; g.add(strake);
    }
  }
  // raised prow + stern with the spiral scroll
  for (const end of [1, -1] as const) {
    for (let s = 0; s < 4; s++) {
      const seg = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.7 - s * 0.12), hullMat);
      seg.position.set(end * (L * 0.42 + s * 0.28), 0.7 + s * 0.42, 0); seg.rotation.z = end * 0.5; g.add(seg);
    }
    const scroll = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.07, 8, 18), hullMat);
    scroll.position.set(end * (L * 0.42 + 1.15), 2.5, 0); scroll.rotation.y = Math.PI / 2; g.add(scroll);
  }
  // round shields along the near side
  for (let i = 0; i < 5; i++) {
    const sh = new THREE.Group(); sh.position.set(-L * 0.32 + i * (L * 0.16), 1.15, 0.66);
    const disk = new THREE.Mesh(new THREE.CircleGeometry(0.32, 20), new THREE.MeshStandardMaterial({ color: i % 2 ? 0x8a5a34 : 0x6a6152, roughness: 0.8 })); sh.add(disk);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.04, 8, 22), steel); sh.add(rim);
    const boss = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), steel); boss.position.z = 0.03; sh.add(boss);
    g.add(sh);
  }
  // mast with a furled sail on a yard
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 3.4, 8), hullMat); mast.position.set(0, 2.1, 0); g.add(mast);
  const yard = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.2, 8), hullMat); yard.rotation.z = Math.PI / 2; yard.position.set(0, 3.2, 0); g.add(yard);
  const sail = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 2.6, 10), new THREE.MeshStandardMaterial({ color: 0xe8e2d0, roughness: 0.95 })); sail.rotation.z = Math.PI / 2; sail.position.set(0, 3.05, 0); g.add(sail);
  scene.add(g);
  eng.addCollider({ minX: px - 5.2, maxX: px + 5.2, minZ: pz - 1.4, maxZ: pz + 1.4 });
}
longship(-9.5, -1.5, 0.14);

/* ---------- small rowboat (right, by the scaffold) ---------- */
function rowboat(px: number, pz: number, ry: number) {
  const g = new THREE.Group(); g.position.set(px, 0.2, pz); g.rotation.y = ry;
  const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.42, 4.2, 12, 1, false, 0, Math.PI), hullMat);
  hull.rotation.z = Math.PI / 2; hull.rotation.x = Math.PI; g.add(hull);
  for (let i = 0; i < 3; i++) { const bench = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.28), plankMat); bench.position.set(-1.2 + i * 1.2, 0.15, 0); g.add(bench); }
  scene.add(g);
  eng.addCollider({ minX: px - 2.2, maxX: px + 2.2, minZ: pz - 0.9, maxZ: pz + 0.9 });
}
rowboat(9.5, 3.2, -0.2);

/* ---------- pier scaffold (right) with hanging net-floats ---------- */
function scaffold(px: number, pz: number) {
  const g = new THREE.Group(); g.position.set(px, 0, pz);
  for (const [dx, dz] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]] as const) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 6.5, 0.28), beamMat); post.position.set(dx, 3.25, dz); g.add(post);
  }
  for (const y of [1.6, 3.6, 5.4]) {
    for (const dz of [-1.6, 1.6]) { const beam = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.22, 0.22), beamMat); beam.position.set(0, y, dz); g.add(beam); }
    for (const dx of [-1.6, 1.6]) { const beam = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 3.5), beamMat); beam.position.set(dx, y, 0); g.add(beam); }
  }
  // diagonal braces
  for (const dz of [-1.6, 1.6]) { const br = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.16, 0.16), beamMat); br.position.set(0, 2.6, dz); br.rotation.z = 0.9; g.add(br); }
  // deck on top
  const deck = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.14, 3.6), plankMat); deck.position.set(0, 5.6, 0); g.add(deck);
  // hanging white net-floats
  for (let i = 0; i < 6; i++) {
    const fl = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), floatMat);
    fl.position.set(-1.5 + i * 0.6, 4.9 - (i % 2) * 0.3, 1.62); g.add(fl);
  }
  scene.add(g);
  eng.addCollider({ minX: px - 1.9, maxX: px + 1.9, minZ: pz - 1.9, maxZ: pz + 1.9 });
}
scaffold(13, 1);

/* ---------- crates + rope rigging + ferns ---------- */
function crate(x: number, y: number, z: number, s: number) {
  const g = new THREE.Group(); g.position.set(x, y + s / 2, z); g.rotation.y = rf(-0.3, 0.3);
  const body = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), hullMat); g.add(body);
  for (const sgn of [1, -1] as const) {
    const d1 = new THREE.Mesh(new THREE.BoxGeometry(s * 1.3, 0.06, 0.06), plankDark); d1.position.z = sgn * s / 2; d1.rotation.z = 0.78; g.add(d1);
    const d2 = new THREE.Mesh(new THREE.BoxGeometry(s * 1.3, 0.06, 0.06), plankDark); d2.position.z = sgn * s / 2; d2.rotation.z = -0.78; g.add(d2);
  }
  scene.add(g);
  eng.addCollider({ minX: x - s / 2 - 0.1, maxX: x + s / 2 + 0.1, minZ: z - s / 2 - 0.1, maxZ: z + s / 2 + 0.1 });
}
crate(6.5, 0.1, D / 2 - 5, 1.0); crate(7.3, 0.1, D / 2 - 5.4, 0.8); crate(6.9, 1.1, D / 2 - 5.1, 0.7);
crate(11, 0.1, -3, 1.0); crate(-4.5, 0.1, D / 2 - 5.6, 0.9);

// rope rigging lines from scaffold / mast toward the rock (like the reference)
function rope(a: THREE.Vector3, b: THREE.Vector3) {
  const len = a.distanceTo(b);
  const r = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, len, 6), ropeMat);
  r.position.copy(a).lerp(b, 0.5);
  r.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  scene.add(r);
}
rope(new THREE.Vector3(-9.5, 3.6, -1.5), new THREE.Vector3(-15, 6, -6));
rope(new THREE.Vector3(13, 5.6, 1), new THREE.Vector3(17, 7.5, -3));
rope(new THREE.Vector3(13, 5.6, 1), new THREE.Vector3(6, 3.2, D / 2 - 6));

// fern clusters (billboarded reddish fronds)
const fernMat = new THREE.MeshStandardMaterial({ map: fernTex(), transparent: true, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1 });
function fern(x: number, z: number, s: number) {
  const g = new THREE.Group(); g.position.set(x, 0, z);
  for (let b = 0; b < 3; b++) { const p = new THREE.Mesh(new THREE.PlaneGeometry(s, s), fernMat); p.position.y = s / 2; p.rotation.y = b * 1.05; g.add(p); }
  scene.add(g);
}
for (let k = 0; k < 14; k++) {
  const x = rf(-W / 2 + 2, W / 2 - 2), z = rf(-D / 2 + 3, D / 2 - 2);
  if (Math.hypot(x, z - (D / 2 - 4)) < 2) continue;
  if (nearGate(x, z, 2.8)) continue;                     // no ferns hiding inside a gate
  fern(x, z, rf(1.0, 1.8));
}

/* ---------- chart table (reads the tide rule) ---------- */
{
  const g = new THREE.Group(); g.position.set(-2.2, 0, D / 2 - 4.4); g.rotation.y = 0.4;
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.09, 0.95), plankMat); top.position.y = 0.92; top.rotation.x = -0.1; g.add(top);
  for (const [lx, lz] of [[-0.75, -0.4], [0.75, -0.4], [-0.75, 0.4], [0.75, 0.4]] as const) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.9, 0.07), rust); leg.position.set(lx, 0.45, lz); g.add(leg); }
  const chart = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.8), new THREE.MeshStandardMaterial({ color: 0xd9cba2, emissive: 0x7a6a3a, emissiveIntensity: 0.3, roughness: 1 }));
  chart.rotation.set(-Math.PI / 2 + 0.1, 0, 0); chart.position.set(0, 1.0, 0); g.add(chart);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.3), brass); stem.position.set(0.6, 1.1, -0.3); g.add(stem);
  const lampSh = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 18, 1, true), new THREE.MeshStandardMaterial({ color: 0x8a5a2a, emissive: 0xffb060, emissiveIntensity: 1.5, roughness: 0.5, side: THREE.DoubleSide }));
  lampSh.rotation.z = Math.PI / 2; lampSh.position.set(0.6, 1.24, -0.3); g.add(lampSh);
  scene.add(g);
  eng.addCollider({ minX: -3.3, maxX: -1.1, minZ: D / 2 - 5.3, maxZ: D / 2 - 3.5 });
  eng.addInteract({ x: -2.2, z: D / 2 - 4.4, r: 2.4, label: () => '[E]  Read your father\'s tide chart', onE: openChart });
}

/* ---------- symbol icons (drawn as vectors so they render everywhere) ---------- */
type Sym = 'ANCHOR' | 'WAVE' | 'SHELL' | 'STAR';
const SYM_LABEL: Record<Sym, string> = { ANCHOR: '⚓ Anchor', WAVE: '≈ Wave', SHELL: '🐚 Shell', STAR: '★ Star' };
function drawSym(x: CanvasRenderingContext2D, sym: Sym, cx: number, cy: number, s: number, col: string) {
  x.strokeStyle = col; x.fillStyle = col; x.lineWidth = Math.max(2, s * 0.09); x.lineCap = 'round'; x.lineJoin = 'round';
  if (sym === 'ANCHOR') {
    x.beginPath(); x.arc(cx, cy - s * 0.55, s * 0.15, 0, Math.PI * 2); x.stroke();
    x.beginPath(); x.moveTo(cx, cy - s * 0.4); x.lineTo(cx, cy + s * 0.5); x.stroke();
    x.beginPath(); x.moveTo(cx - s * 0.3, cy - s * 0.12); x.lineTo(cx + s * 0.3, cy - s * 0.12); x.stroke();
    x.beginPath(); x.arc(cx, cy + s * 0.18, s * 0.42, 0.15 * Math.PI, 0.85 * Math.PI); x.stroke();
  } else if (sym === 'WAVE') {
    for (const off of [-s * 0.2, s * 0.2]) { x.beginPath(); for (let i = 0; i <= 40; i++) { const t = i / 40, px = cx - s * 0.6 + t * s * 1.2, py = cy + off + Math.sin(t * Math.PI * 3) * s * 0.22; i ? x.lineTo(px, py) : x.moveTo(px, py); } x.stroke(); }
  } else if (sym === 'SHELL') {
    for (let r = 0; r < 6; r++) { const a = -Math.PI * 0.5 + (r - 2.5) * 0.32; x.beginPath(); x.moveTo(cx, cy + s * 0.45); x.lineTo(cx + Math.cos(a) * s * 0.62, cy + s * 0.45 + Math.sin(a) * s * 0.92); x.stroke(); }
    x.beginPath(); x.arc(cx, cy + s * 0.45, s * 0.1, 0, Math.PI * 2); x.fill();
  } else {
    x.beginPath(); for (let i = 0; i < 10; i++) { const rr = i % 2 ? s * 0.28 : s * 0.6, a = -Math.PI / 2 + i * Math.PI / 5; const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr; i ? x.lineTo(px, py) : x.moveTo(px, py); } x.closePath(); x.fill();
  }
}
function symCanvas(sym: Sym, size: number, col: string, framed: boolean): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d')!;
  if (framed) { x.fillStyle = '#0c1a20'; x.fillRect(0, 0, size, size); x.strokeStyle = '#2f7a8a'; x.lineWidth = 6; x.strokeRect(8, 8, size - 16, size - 16); }
  drawSym(x, sym, size / 2, size / 2, size * 0.5, col);
  return c;
}
function plate(sym: Sym): THREE.MeshStandardMaterial {
  const t = new THREE.CanvasTexture(symCanvas(sym, 128, '#7fe3ff', true)); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: t, emissive: 0x113844, emissiveIntensity: 0.9, roughness: 0.7 });
}

/* ---------- the four sluice gates: tucked into wall-hollows around the
 * harbour. Each is screened from open water by a deliberate boulder, and its
 * warning lamp is all but dead — a faint red ember you only catch up close.
 * Hard to find; impossible to spawn rocks on (see nearGate clearances). */
interface Valve { x: number; z: number; ry: number; sym: Sym; done: boolean; wheel: THREE.Object3D; ring: THREE.MeshStandardMaterial; lamp: THREE.PointLight }
const shuffle4 = <T,>(a: T[]): T[] => shuffleArr(a);
const gateSyms = shuffle4<Sym>(['ANCHOR', 'WAVE', 'SHELL', 'STAR']);   // symbol on each gate
// The chart lists the gates by NAME — the order a shipment passes through the
// network's hands — and the gates carry the Black Ledger's MARKS. Room 1 dealt
// the marks; without them (page loaded directly) the chart falls back to symbols.
const LEDGER = Journal.fact<Record<string, Mark>>('marks');
const ORDER: Sym[] = LEDGER ? NETWORK.map((c) => LEDGER[c.key]! as Sym) : shuffle4<Sym>(['ANCHOR', 'WAVE', 'SHELL', 'STAR']);
const nameOf = (sym: Sym) => NETWORK.find((c) => LEDGER?.[c.key] === sym);
const valves: Valve[] = [];
gateSyms.forEach((sym, i) => {
  const [x, z, ry] = GATE_SPOTS[i]!;
  const g = new THREE.Group(); g.position.set(x, 1.7, z); g.rotation.y = ry;
  const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 3.3, 8), plankDark); postL.position.set(-0.45, -1.0, -0.2); g.add(postL);
  const postR = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 3.3, 8), plankDark); postR.position.set(0.45, -1.0, -0.2); g.add(postR);
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.5, 0.5), steel); box.position.set(0, 0, -0.25); g.add(box);
  const ringMat = new THREE.MeshStandardMaterial({ color: 0x7a2a2a, emissive: 0xff3b3b, emissiveIntensity: 0.9, roughness: 0.6 });
  const status = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.14), ringMat); status.position.set(0, 0.62, 0.02); g.add(status);
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), plate(sym)); pl.position.set(-0.32, -0.02, 0.02); g.add(pl);
  const wheel = new THREE.Group(); wheel.position.set(0.28, -0.02, 0.16);
  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.05, 10, 24), rust));
  for (let s = 0; s < 4; s++) { const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.56), rust); spoke.rotation.z = (s * Math.PI) / 4; wheel.add(spoke); }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.14), steel); hub.rotation.x = Math.PI / 2; wheel.add(hub);
  g.add(wheel); scene.add(g);
  // the gate itself is solid — you can't walk through it any more
  eng.addCollider({ minX: x - 0.75, maxX: x + 0.75, minZ: z - 0.55, maxZ: z + 0.55 });
  // a deliberate screen-rock on the line of sight from open water: walk around
  // it — pushed a full body-length off the gate face so it can never touch
  // the wheel, the posts or the lamp.
  const fx = Math.sin(ry), fz = Math.cos(ry);              // gate's facing direction
  const sr = new THREE.Mesh(chunkGeo, i % 2 ? rock : rockDark);
  const ss = rf(1.6, 1.85);
  const sx = x + fx * 3.6 + rf(-0.25, 0.25), sz = z + fz * 3.6 + rf(-0.25, 0.25);
  sr.scale.set(ss, ss * rf(1.1, 1.5), ss); sr.position.set(sx, ss * 0.35, sz);
  sr.rotation.set(rf(0, 6), rf(0, 6), rf(0, 6)); scene.add(sr);
  eng.addCollider({ minX: sx - ss * 0.62, maxX: sx + ss * 0.62, minZ: sz - ss * 0.62, maxZ: sz + ss * 0.62 });
  // near-dead warning lamp: a faint ember, only visible once you're close
  const lamp = new THREE.PointLight(0xff5a4a, 0.18, 3.6, 2.0); lamp.position.set(x + fx * 0.5, 1.9, z + fz * 0.5); scene.add(lamp);
  const v: Valve = { x, z, ry, sym, done: false, wheel, ring: ringMat, lamp };
  valves.push(v);
  eng.addInteract({
    x, z, r: 2.4,
    label: () => (drained ? null : v.done ? `Gate ${SYM_LABEL[v.sym]} — open` : `[E]  Open sluice gate — ${SYM_LABEL[v.sym]}`),
    enabled: () => !drained,
    onE: () => turnValve(v),
  });
});

/* ---------- puzzle logic: open the gates in the order shown on the chart ---------- */
let step = 0, drained = false, draining = false;
console.debug('[caves] open order (dev):', ORDER.map((sym) => SYM_LABEL[sym]).join(' → '));
function updateSeq() { const el = $('seq'); el.style.display = 'block'; el.textContent = 'ORDER  ' + ORDER.map((sym, i) => (i < step ? SYM_LABEL[sym].split(' ')[0] : '▁')).join('  '); }
function turnValve(v: Valve) {
  if (drained || draining || v.done) return;
  if (v.sym === ORDER[step]) {
    v.done = true; step++; v.ring.emissive.setHex(0x2fd07a); spin(v.wheel, Math.PI * 2.2); updateSeq();
    Snd.creak(); Snd.splash();
    eng.banner(`${SYM_LABEL[v.sym]} gate open — the water drops a little.`, 1500);
    if (step === ORDER.length) drain();
  } else {
    Snd.surge(); Snd.fail();
    eng.banner('THE TIDE SURGES BACK\nWrong gate — follow the order on the chart. All gates reset.', 2600);
    step = 0;
    for (const w of valves) { w.done = false; w.ring.emissive.setHex(0xff3b3b); spin(w.wheel, -Math.PI * 1.4); }
    updateSeq();
  }
}
const spins: { w: THREE.Object3D; left: number; dir: number }[] = [];
function spin(w: THREE.Object3D, amount: number) { spins.push({ w, left: Math.abs(amount), dir: Math.sign(amount) }); }
function drain() { draining = true; Snd.drain(); eng.banner('SLUICE OPEN — the harbour is draining.', 2200); $('seq').textContent = 'SLUICE DRAINED'; }

/* ---------- the chart chest (a sea-chest revealed when the water drains) ---------- */
const chest = new THREE.Group(); chest.position.set(0, 0, -D / 2 + 4.0);
let chestLid: THREE.Mesh;
const BY = 1.5;   // chest sits this high (on a rock plinth) so it clears the water
{
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.2, 1.5, 12), rock); plinth.position.y = 0.75; chest.add(plinth);
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.1, 1.3), hullMat); body.position.y = BY + 0.55; chest.add(body);
  for (const yy of [0.3, 0.8]) { const band = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.1, 1.35), steel); band.position.y = BY + yy; chest.add(band); }
  chestLid = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.4, 1.35), hullMat); chestLid.geometry.translate(0, 0.2, -0.65); chestLid.position.set(0, BY + 1.1, 0.65); chest.add(chestLid);
  const glow = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.7, 0.95), new THREE.MeshStandardMaterial({ color: 0xffcf6a, emissive: 0xffcf6a, emissiveIntensity: 2.4 })); glow.position.set(0, BY + 0.55, 0); chest.add(glow);
  // beacon + soft light column so the goal is obvious from across the cavern
  const beacon = new THREE.PointLight(0xffd27a, 3.0, 46, 1.3); beacon.position.set(0, BY + 2.4, 0); chest.add(beacon);
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1.0, 6.5, 14, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffcf6a, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  column.position.set(0, BY + 3.4, 0); chest.add(column);
  scene.add(chest);
  eng.addCollider({ minX: -1.6, maxX: 1.6, minZ: -D / 2 + 3.0, maxZ: -D / 2 + 5.0 });
  eng.addInteract({
    x: 0, z: -D / 2 + 5.6, r: 3.0,
    label: () => (collected ? null : drained ? '[E]  Open the chest — read the running lights' : '[E]  A padlocked sea-chest — sealed under the water'),
    enabled: () => true,
    onE: () => { if (collected) return; if (drained) openRoute(); else eng.banner('The chest is padlocked and half-submerged.\nDrain the harbour first — open the four sluice gates in the charted order.', 2600); },
  });
}

let collected = false;
function collect() {
  if (!collected && drained) {
    collected = true; Progress.set('record2', 4);
    Snd.record();
    eng.setPaused(true); $('win').style.display = 'flex'; $('seq').style.display = 'none';
    pumpDoor.unlock();
    Journal.add('evidence', 'rec2', 2, 'RECORD 2 · The Sea Charts (the routes)', 'The MARIS NOVA (Vöros) runs dark up the coast on the 2nd of every month and empties her hold into the tide-room caves. Sluices open 02:00–04:00; the pumps lift the cargo into Pump Station 3 and the Operations Wing above.\nMargin, in his hand: "Ask who kept the patrols away."');
    Journal.secure(2);
    Journal.answer('how', 'On the MARIS NOVA, by night on the 2nd, into the sea caves under the lighthouse — then up through Pump Station 3 into the Operations Wing. (Record 2)');
    Journal.objective('Through the pump-room door (north wall) and up to Pump Station 3. Follow the cargo into the Operations Wing — RECORD 3.');
  }
}

/* ---------- Record 2 final lock: THE RUNNING LIGHTS ----------------------
 * Memorize-and-identify. The chest's bearing dial flashes the smugglers'
 * course — six legs, one arrow at a time, each with its own tone — then the
 * player must pick that exact course out of four near-identical candidates.
 * One replay only; a wrong pick re-randomizes the course (no elimination). */
const DIRS = ['N', 'E', 'S', 'W'] as const;
type Dir4 = (typeof DIRS)[number];
const ARROW: Record<Dir4, string> = { N: '↑', E: '→', S: '↓', W: '←' };
const NAME4: Record<Dir4, string> = { N: 'NORTH', E: 'EAST', S: 'SOUTH', W: 'WEST' };
const SEQ_LEN = 6;
let course: Dir4[] = [];
let watched = false, playing = false, replaysLeft = 1, routeSolved = false, misreads = 0;

function newCourse() {
  course = Array.from({ length: SEQ_LEN }, () => DIRS[ri(4)]!);
  watched = false; replaysLeft = 1;
  console.debug('[caves] running lights (dev):', course.map((d) => ARROW[d]).join(' '));
}
/** three decoys, each a subtle mutation of the true course */
function decoysFor(c: Dir4[]): Dir4[][] {
  const out: Dir4[][] = [];
  const seen = new Set<string>([c.join('')]);
  const push = (v: Dir4[]) => { const k = v.join(''); if (!seen.has(k)) { seen.add(k); out.push(v); } };
  let guard = 0;
  while (out.length < 3 && guard++ < 80) {
    const v = [...c];
    const mode = ri(3);
    if (mode === 0) { const i = ri(SEQ_LEN - 1); const t = v[i]!; v[i] = v[i + 1]!; v[i + 1] = t; }               // swap neighbours
    else if (mode === 1) { const i = ri(SEQ_LEN); v[i] = DIRS[(DIRS.indexOf(v[i]!) + 1 + ri(3)) % 4]!; }         // bend one leg
    else { const i = ri(SEQ_LEN - 2); const j = i + 2 + ri(SEQ_LEN - i - 2); const t = v[i]!; v[i] = v[j]!; v[j] = t; } // swap far legs
    push(v);
  }
  while (out.length < 3) push(Array.from({ length: SEQ_LEN }, () => DIRS[ri(4)]!));
  return out;
}
function setWatchBtn() {
  const b = $('routewatch') as HTMLButtonElement;
  if (playing) { b.disabled = true; b.textContent = '… THE LIGHTS ARE RUNNING …'; return; }
  if (!watched) { b.disabled = false; b.textContent = '▶ FLASH THE COURSE'; return; }
  b.disabled = replaysLeft <= 0;
  b.textContent = replaysLeft > 0 ? `▶ FLASH IT AGAIN (${replaysLeft} left)` : 'THE LAMP OIL IS SPENT';
}
function openRoute() {
  eng.setPaused(true);
  newCourse(); misreads = 0;
  $('routeopts').innerHTML = '';
  $('flasharrow').textContent = '·';
  $('flashstep').textContent = 'The dial is dark. Flash the course, and hold it in your head.';
  setWatchBtn();
  $('routefeedback').textContent = '';
  $('route').style.display = 'flex';
}
function playCourse() {
  if (playing) return;
  if (watched) { if (replaysLeft <= 0) return; replaysLeft--; }
  playing = true; setWatchBtn();
  $('routeopts').innerHTML = ''; $('routefeedback').textContent = '';
  const STEP = 760, GAP = 240;
  course.forEach((d, i) => {
    setTimeout(() => {
      $('flasharrow').textContent = ARROW[d];
      ($('flasharrow') as HTMLElement).style.color = '#7fe3ff';
      $('flashstep').textContent = `leg ${i + 1} of ${SEQ_LEN} — ${NAME4[d]}`;
      Snd.tone(DIRS.indexOf(d));
      setTimeout(() => { $('flasharrow').textContent = '·'; ($('flasharrow') as HTMLElement).style.color = '#2f6a7a'; }, STEP - GAP);
    }, i * STEP);
  });
  setTimeout(() => {
    playing = false; watched = true;
    $('flasharrow').textContent = '?';
    $('flashstep').textContent = 'Which course did the lights run? Choose one.';
    buildOptions();
    setWatchBtn();
  }, course.length * STEP + 200);
}
function buildOptions() {
  const rows = shuffleArr([course, ...decoysFor(course)]);
  const wrap = $('routeopts'); wrap.innerHTML = '';
  rows.forEach((row) => {
    const b = document.createElement('button');
    b.className = 'courseopt';
    b.textContent = row.map((d) => ARROW[d]).join('  ');
    b.addEventListener('click', () => chooseCourse(row));
    wrap.appendChild(b);
  });
}
function chooseCourse(row: Dir4[]) {
  if (playing || routeSolved || !watched) return;
  if (row.join('') === course.join('')) {
    routeSolved = true; Snd.success();
    ($('routefeedback') as HTMLElement).style.color = '#8fe3b0';
    $('routefeedback').textContent = 'That was the run. The padlock drops into the sand.';
    setTimeout(() => { $('route').style.display = 'none'; collect(); }, 950);
  } else {
    misreads++; Snd.fail();
    ($('routefeedback') as HTMLElement).style.color = '#ff8a8a';
    $('routefeedback').textContent = misreads < 2
      ? 'That course runs aground. The tide turns — a NEW course will flash.'
      : 'Aground again. Watch the arrows AND count the legs — new course.';
    newCourse();
    $('routeopts').innerHTML = '';
    $('flasharrow').textContent = '·';
    $('flashstep').textContent = 'The dial resets. Flash the new course.';
    setWatchBtn();
  }
}
$('routewatch').addEventListener('click', playCourse);
$('routecancel').addEventListener('click', () => { $('route').style.display = 'none'; eng.setPaused(false); });

/* ===========================================================================
 * CONNECTING ROUTES
 *  IN : tidal lock ─▶ smugglers' boardwalk ─▶ cut-stone stair down 3 m ─▶ dock
 *  OUT: rusted pump-room door (dogged shut until the chest is opened) ─▶ rock
 *       fissure ─▶ grated catwalk climbing 4.5 m beside the pump mains ─▶
 *       PUMP STATION 3 (concrete: the facility begins) ─▶ freight lift UP
 * ==========================================================================*/
const kit = new Passage({ scene, COL: eng.COL, player: eng.camera, eye: eng.eye, addInteract: (i) => eng.addInteract(i), lightScale: 1.1, record: 2 });
Journal.mount();
Journal.ask('how', Q.how);
Journal.objective(LEDGER ? 'Drain the harbour: open the four sluice gates in the order on Dad\'s chart — names to ledger marks.' : 'Drain the harbour: open the four sluice gates in the order on Dad\'s chart.', true);
// Dad's third tape, on a crate at the foot of the stair
kit.box(4.95, 13.75, 5.75, 14.55, 0.11, 0.72, hullMat, true);
kit.recorder(5.35, 0.72, 14.15, TAPES.caves.id, TAPES.caves.title, TAPES.caves.lines);
eng.groundAt = (x, z) => kit.ground.at(x, z);
const pumpWall = new THREE.MeshStandardMaterial({ map: concreteWall('#5d625f'), roughness: 0.9 });
const pumpFloor = new THREE.MeshStandardMaterial({ map: concreteFloor('#4a4e4c'), roughness: 0.5, metalness: 0.2 });
let inLock: ReturnType<typeof kit.lift>;
{
  const x0 = IN_X - 1.3, x1 = IN_X + 1.3, zW = D / 2 - 0.6, zS0 = D / 2 + 0.6, zS1 = zS0 + 7, zL = zS1 + 2.6, TOP = 3.0, LX = 11.8;
  kit.floor(x0, zW, x1, zS0, 0, rock);
  kit.stairs(x0, zS0, x1, zS1, 'z', zS0, zS1, 0, TOP, rock, plankDark);
  kit.floor(x0, zS1, LX, zL, TOP, plankMat);                                  // landing + boardwalk
  for (let z = zS0; z < zS1; z += 1.4) kit.ceiling(x0 - 0.3, z, x1 + 0.3, z + 1.45, ARCH + 0.4 + TOP * ((z - zS0) / (zS1 - zS0)), rockDark);
  kit.ceiling(x0 - 0.3, zS1, LX, zL + 0.3, TOP + 3.1, rockDark);
  kit.wall(x0 - 0.3, zW, x0, zL + 0.3, -0.3, TOP + 3.4, rock);
  kit.wall(x1, zW, x1 + 0.3, zS1, -0.3, TOP + 3.4, rock);
  kit.wall(x1, zS1 - 0.3, LX, zS1, TOP - 0.3, TOP + 3.4, rock);
  kit.wall(x0, zL, LX, zL + 0.3, TOP - 0.3, TOP + 3.4, rock);
  // rough rock crowding the passage (decor only — inside the wall line)
  const geo = new THREE.IcosahedronGeometry(1, 1);
  for (let i = 0; i < 14; i++) {
    const s = rf(0.45, 0.8), onStairs = i < 8;
    const b = new THREE.Mesh(geo, i % 2 ? rock : rockDark); b.scale.set(s * 0.55, s, s); b.rotation.set(i, i * 1.3, i * 2.1);
    if (onStairs) b.position.set(i % 4 < 2 ? x0 - 0.1 : x1 + 0.1, rf(0.3, 2.6) + TOP * (i / 8), zS0 + (i / 8) * 7);
    else b.position.set(x1 + rf(0.5, 6.5), TOP + rf(2.4, 2.9), i % 2 ? zS1 - 0.05 : zL + 0.05);
    kit.add(b);
  }
  // rope handrail down the stair
  kit.pipe(new THREE.Vector3(x1 - 0.12, 0.95, zS0), new THREE.Vector3(x1 - 0.12, TOP + 0.95, zS1), 0.025, new THREE.MeshStandardMaterial({ color: 0x8a7350, roughness: 1 }));
  kit.lamp(IN_X, TOP + 2.2, zS1 + 1.3, { kind: 'lantern', color: 0xffb060, intensity: 1.3, dist: 8, flicker: 0.12 });
  kit.lamp(LX - 3, TOP + 2.3, zS1 + 1.3, { kind: 'lantern', color: 0xffb060, intensity: 1.1, dist: 7, flicker: 0.3, light: false });
  kit.lamp(x1 - 0.25, 2.6, zS0 + 1.8, { kind: 'lantern', color: 0xffa850, intensity: 1.0, dist: 7, flicker: 0.2, light: false });
  kit.drip(IN_X - 0.4, ARCH + 1.6, zS0 + 3.5, 1.5);
  kit.drip(LX - 4.5, TOP + 2.9, zS1 + 1.6, TOP);
  kit.fog(IN_X, 0.25, zW + 1.6, 2.6, 4.5, 0x8fc6c8, 0.2);
  kit.box(LX - 6.2, zL - 0.9, LX - 5.4, zL - 0.15, TOP, TOP + 0.75, hullMat, true);                 // smuggler's crate
  kit.sign(x0 + 0.02, TOP + 1.6, zS1 + 1.3, Math.PI / 2, 1.2, 0.55, ['NO NAKED FLAME', 'TIDE ROOM BELOW'], 'warn');
  kit.sign(x1 + 0.32, 1.9, zS0 + 1.2, -Math.PI / 2, 1.4, 0.6, ['the chart', 'is the law'], 'chalk');
  kit.note(LX - 5.8, TOP + 0.75, zL - 0.5, "Smuggler's tally (chalk on the lid)",
    'Four wheels, four marks: ANCHOR · WAVE · SHELL · STAR.\n"Old man\'s chart says which first. Turn \'em out of order and the harbour fills right back up."');
  kit.atmosphere({ minX: x0, maxX: LX + 2.4, minZ: zS0, maxZ: zL + 0.3 }, 0x0a181c, 0.03);
  inLock = kit.lift({ x: LX + 1.1, z: (zS1 + zL) / 2, y: TOP, open: '-x', below: 4, above: 1, style: 'lock', name: 'tidal lock' });
}

let pumpDoor: ReturnType<typeof kit.door>;
{
  const zN = -D / 2 + 0.6, xa = OUT_X - 1.3, xb = OUT_X + 1.3, zF = zN - 3.0, zC = zF - 11, zW0 = zC - 3.0, TOP = 4.5, WX = OUT_X - 6.5;
  pumpDoor = kit.door({ x: OUT_X, z: -D / 2, along: 'x', width: 1.9, height: 2.6, y: 0, style: 'rust', locked: true, name: 'pump-room door',
    lockedText: 'A rusted pump-room door, dogged shut from the far side.\nSomething in this cave must release it.' });
  kit.floor(xa, zN, xb, zF, 0, gravelMat);
  kit.ceiling(xa - 0.3, zF - 0.3, xb + 0.3, zN, ARCH + 0.3, rockDark);
  kit.catwalk(xa + 0.15, zF, xb - 0.15, zC, 'z', zF, zC, 0, TOP);
  for (let z = zF; z > zC; z -= 1.4) kit.ceiling(xa - 0.3, z - 1.45, xb + 0.3, z, ARCH + 0.8 + TOP * ((zF - z) / (zF - zC)), rockDark);
  kit.floor(xa, zW0, xb, zC, TOP, pumpFloor);                                 // pump-room landing
  kit.floor(WX, zW0, xa, zC - 0.4, TOP, pumpFloor);                             // west corridor
  kit.ceiling(WX, zW0 - 0.3, xb + 0.3, zC + 0.3, TOP + 3.0, pumpWall);
  kit.wall(xa - 0.3, zC - 0.4, xa, zN + 0.6, -0.3, TOP + 3.4, rock);          // fissure west
  kit.wall(xb, zW0 - 0.3, xb + 0.3, zN + 0.6, -0.3, TOP + 3.4, rock);         // fissure east
  kit.wall(WX, zW0 - 0.3, xb, zW0, TOP - 0.3, TOP + 3.4, pumpWall);           // north wall (pump room + corridor)
  kit.wall(WX, zC - 0.4, xa, zC - 0.1, TOP - 0.3, TOP + 3.4, pumpWall);       // corridor south wall
  // the pump mains run with you up the climb
  const pipeM = new THREE.MeshStandardMaterial({ color: 0x3e5a5c, roughness: 0.55, metalness: 0.55 });
  kit.pipe(new THREE.Vector3(xb - 0.05, 0.35, zN + 0.4), new THREE.Vector3(xb - 0.05, 0.35, zF), 0.17, pipeM);
  kit.pipe(new THREE.Vector3(xb - 0.05, 0.35, zF), new THREE.Vector3(xb - 0.05, TOP + 0.35, zC), 0.17, pipeM);
  kit.pipe(new THREE.Vector3(xb - 0.05, TOP + 0.35, zC), new THREE.Vector3(xb - 0.05, TOP + 0.35, zW0 + 0.3), 0.17, pipeM);
  kit.pipe(new THREE.Vector3(xa + 0.08, ARCH, zN + 0.4), new THREE.Vector3(xa + 0.08, ARCH, zF), 0.08, kit.mats.pipe);
  kit.pipe(new THREE.Vector3(xa + 0.08, ARCH, zF), new THREE.Vector3(xa + 0.08, ARCH + TOP, zC), 0.08, kit.mats.pipe);
  kit.lamp(OUT_X, ARCH - 0.2, zN - 1.5, { kind: 'cage', color: 0x9fe8ee, intensity: 1.0, dist: 7, flicker: 0.3, light: false });
  kit.lamp(OUT_X, ARCH + 2.6, (zF + zC) / 2, { kind: 'cage', color: 0xdfeee8, intensity: 1.1, dist: 8, flicker: 0.5 });
  kit.lamp(OUT_X, TOP + 2.75, zC - 1.5, { kind: 'tube', color: 0xe6f0f4, intensity: 1.4, dist: 9, flicker: 0.05 });
  kit.lamp(WX + 2.2, TOP + 2.75, zC - 1.5, { kind: 'tube', color: 0xe6f0f4, intensity: 1.0, dist: 8, flicker: 0.6, light: false });
  kit.drip(OUT_X + 0.5, ARCH + 0.2, zN - 2.2, 0);
  kit.drip(OUT_X - 0.4, ARCH + 1.6 + TOP * 0.3, zF - 3.5, TOP * 0.3);
  kit.fog(OUT_X, 0.2, zN - 1.5, 2.6, 3, 0x8fc6c8, 0.2);
  kit.sign(OUT_X, ARCH + 0.35, -D / 2 + 0.62, 0, 1.4, 0.36, ['PUMP ROOM 3'], 'info');
  kit.sign(xa + 0.02, TOP + 1.7, zC - 1.5, Math.PI / 2, 1.5, 0.75, ['PUMP STATION 3', 'FACILITY ACCESS'], 'info');
  kit.sign(OUT_X, TOP + 1.7, zW0 + 0.02, 0, 1.2, 0.7, ['AUTHORISED', 'MAINTENANCE ONLY'], 'danger');
  kit.sign(xb - 0.02, 1.6, zF + 1.0, -Math.PI / 2, 1.0, 0.5, ['CAUTION', 'WET GRATING'], 'warn');
  kit.debris(xa + 0.6, zN - 2.6, 0, 8, 0.35, rockDark);
  kit.note(OUT_X - 0.7, TOP, zC - 2.2, 'Pump log (torn page)',
    '"02:00 — sluices open for the night boats. 04:00 — closed. DO NOT LOG.\n\nUpstairs wants the harbour dry when the ships come in, and nobody asks what\'s in the crates."');
  kit.atmosphere({ minX: xa, maxX: xb, minZ: zC, maxZ: zN - 0.6 }, 0x0c1c20, 0.03);
  kit.atmosphere({ minX: WX - 2.4, maxX: xb, minZ: zW0, maxZ: zC }, 0x1a1e20, 0.02);
  const up = kit.lift({ x: WX - 1.1, z: (zW0 + zC - 0.4) / 2, y: TOP, open: '+x', below: 1, above: 8, style: 'freight', name: 'freight lift' });
  let going = false;
  kit.interact({
    x: up.o.x, z: up.o.z, r: 0.65,
    label: () => (going ? null : '[E]  Send the freight lift up — the Operations Wing'),
    onE: () => {
      if (going) return;
      going = true; up.setGate(false);
      window.setTimeout(() => {
        up.ride(7, 6.5);
        chapter('FREIGHT LIFT · ASCENDING', 'Record 3 — The Evidence', 3600);
        window.setTimeout(() => handoff('evidence', new THREE.Euler().setFromQuaternion(eng.camera.quaternion, 'YXZ').y - up.yaw), 2800);
      }, 1000);
    },
  });
}

/* arrive in the tidal lock as it finishes cycling (or stand in it, open) */
{
  const arr = takeArrival('routes');
  eng.camera.position.set(inLock.o.x, inLock.o.y + eng.eye, inLock.o.z);
  eng.camera.rotation.set(0, arr ? inLock.yaw + arr.yaw : inLock.lookOut, 0, 'YXZ');
  if (arr) {
    inLock.setGateInstant(false); inLock.offset(1.6);
    Snd.hiss();
    const cr = continueRide();
    inLock.ride(-1.6, 3.2, () => { inLock.setGate(true); cr.settle(); });
  }
}
if (isDebug()) (window as unknown as { __lp: unknown }).__lp = { camera: eng.camera, COL: eng.COL, kit, hit: (x: number, z: number) => eng.hit(x, z), pumpDoor, eng, IN_X, OUT_X, D, valves, ORDER, course: () => course, drained: () => drained };

/* ---------- overlays ---------- */
function openChart() {
  eng.setPaused(true);
  Snd.paper();
  const ul = $('marklist'); ul.innerHTML = '';
  if (LEDGER) {
    $('chartintro').innerHTML = 'He didn\'t draw the marks — he wrote the <b>names</b>, in the order a shipment passes through their hands. ' +
      'Each gate carries a mark from the <b>Black Ledger</b> (your journal, J). Match name to mark and open the gates <b>in this order</b>; one wrong wheel and the sea surges back.';
    ORDER.forEach((sym, idx) => {
      const c = nameOf(sym)!;
      const li = document.createElement('li');
      li.innerHTML = `<b style="font-size:17px;letter-spacing:1px">${idx + 1}. ${c.name.toUpperCase()}</b><span style="display:block;font-size:13px;color:#7d97a2;margin-top:4px">${c.part}</span>`;
      ul.appendChild(li);
    });
    Journal.add('document', 'chart', 2, "Dad's tide chart — the safe channel", 'The sluice gates, by name, in the order a shipment passes through their hands:\n' + ORDER.map((s, i) => `${i + 1}. ${nameOf(s)!.name}`).join('\n') + '\nMatch each name to its ledger mark.');
    $('chart').style.display = 'flex';
    return;
  }
  ORDER.forEach((sym, idx) => {
    const li = document.createElement('li');
    const cv = symCanvas(sym, 72, '#7fe3ff', false); cv.style.width = '56px'; cv.style.height = '56px';
    const cap = document.createElement('b'); cap.textContent = `${idx + 1}. ${SYM_LABEL[sym].split(' ')[1] || SYM_LABEL[sym]}`;
    li.appendChild(cv); li.appendChild(cap); ul.appendChild(li);
  });
  $('chart').style.display = 'flex';
}
$('chartclose').addEventListener('click', () => { $('chart').style.display = 'none'; eng.setPaused(false); });
$('next').textContent = 'Find the pump-room door \u2192';
$('next').addEventListener('click', () => {
  $('win').style.display = 'none'; eng.setPaused(false);
  say('Far across the cave, metal screams — the dogs on the PUMP-ROOM door have swung free.\nNorth wall, past the chest.', 5200);
});

/* ---------- animation ---------- */
let waterY = WATER_HI;
eng.run((dt, t) => {
  kit.update(dt, t);
  const pos = water.geometry.attributes['position'] as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const bx = basePos.getX(i), by = basePos.getY(i);
    pos.setZ(i, Math.sin(bx * 0.5 + t * 1.3) * 0.07 + Math.cos(by * 0.6 + t * 1.0) * 0.07);
  }
  pos.needsUpdate = true;
  glowA.intensity = 1.5 + Math.sin(t * 1.7) * 0.5;
  glowB.intensity = 1.3 + Math.sin(t * 2.3 + 1) * 0.4;
  lantA.intensity = 1.4 + Math.sin(t * 5) * 0.25;
  // near-dead gate embers: a guttering flicker you only notice up close
  valves.forEach((v, i) => { v.lamp.intensity = v.done ? 0.3 : 0.08 + Math.max(0, Math.sin(t * 2.3 + i * 1.7)) * 0.16; });

  if (draining && waterY > WATER_LO) {
    waterY = Math.max(WATER_LO, waterY - dt * 0.9); water.position.y = waterY;
    if (waterY <= WATER_LO + 0.02 && !drained) { drained = true; water.visible = false; }
  }
  if (drained && chestLid.rotation.x > -1.9) chestLid.rotation.x = Math.max(-1.9, chestLid.rotation.x - dt * 1.2);

  for (let i = spins.length - 1; i >= 0; i--) {
    const s = spins[i]!; const d = Math.min(s.left, dt * 9); s.w.rotation.z += s.dir * d; s.left -= d;
    if (s.left <= 0.001) spins.splice(i, 1);
  }
});
eng.controls.addEventListener('lock', () => { if (!collected) updateSeq(); });

/* ---------- audio: the sea-cave theme starts on the first click ---------- */
let audioOn = false;
$('start').addEventListener('click', () => {
  Snd.init();
  if (!audioOn && Snd.ready) { audioOn = true; Snd.theme('caves'); }
});
