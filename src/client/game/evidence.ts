import * as THREE from 'three';
import { Engine, Progress } from './engine';
import { concreteWall, concreteFloor } from './textures';
import { Snd } from './audio';
import { timerStart } from './timer';

/* ===========================================================================
 * THE LIGHTHOUSE PROTOCOL — Record 3: The Evidence  ·  "The Operations Wing"
 *
 * A secure underground operations room (matches the ops-wing reference): an
 * open concrete hall under fluorescent panels — a central briefing table,
 * the PROJECT NIGHTFALL link-board (photos + red string), a world map, a wall
 * of surveillance monitors, humming server racks and the OPERATIONS WING lift.
 *
 * Internal puzzle (your original, restored): examine the NIGHTFALL board and
 *   cross-reference the four surveillance prints — put the right name to every
 *   face. Get all four right and the file opens: the surveillance still of your
 *   father, alive, surfaces.
 *
 * The OUTSIDE puzzle (maze.ts / puzzle.ts, Room 1 only) is untouched, and the
 * completion contract is preserved verbatim: Progress.set('record3',2),
 * #revealimg + #win, and #next → final.html.
 * ==========================================================================*/

const $ = (id: string) => document.getElementById(id)!;
const W = 11, D = 13, H = 4.1;
const eng = new Engine({
  background: 0x0d0f13,
  fogColor: 0x0d0f13, fogDensity: 0.010,     // light + CLEAR — readable, not murky
  spawn: [0, D - 2],
  exposure: 1.08,
  bloom: [0.34, 0.55, 0.84],                 // glow on screens/lamps only
  hemi: [0x93a4b8, 0x24282f, 0.62],
  ambient: [0x5f6b7a, 0.55],
});
const { scene } = eng;

/* ---------- materials ---------- */
const floorTex = concreteFloor('#2a2e34'); floorTex.repeat.set(4, 5); floorTex.anisotropy = 8;
const wallTex = concreteWall('#33383f'); wallTex.repeat.set(4, 2); wallTex.anisotropy = 8;
const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.42, metalness: 0.22 });
const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.85, metalness: 0.15 });
const steel = new THREE.MeshStandardMaterial({ color: 0x5b626b, roughness: 0.45, metalness: 0.72 });
const darkMetal = new THREE.MeshStandardMaterial({ color: 0x23272e, roughness: 0.5, metalness: 0.65 });
const brass = new THREE.MeshStandardMaterial({ color: 0xb8863b, roughness: 0.35, metalness: 0.85 });

const screens: THREE.MeshStandardMaterial[] = [];
const leds: THREE.MeshStandardMaterial[] = [];
const reds: THREE.PointLight[] = [];

/* ---------- shell ---------- */
const floor = new THREE.Mesh(new THREE.PlaneGeometry(W * 2, D * 2), floorMat);
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W * 2, D * 2), new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 1 }));
ceil.rotation.x = Math.PI / 2; ceil.position.y = H; scene.add(ceil);
const mkWall = (w: number, x: number, z: number, ry: number) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, H), wallMat);
  m.position.set(x, H / 2, z); m.rotation.y = ry; m.receiveShadow = true; scene.add(m);
};
mkWall(W * 2, 0, D, Math.PI); mkWall(W * 2, 0, -D, 0); mkWall(D * 2, -W, 0, Math.PI / 2); mkWall(D * 2, W, 0, -Math.PI / 2);
eng.addCollider({ minX: -1e3, maxX: 1e3, minZ: D - 0.3, maxZ: 1e3 });
eng.addCollider({ minX: -1e3, maxX: 1e3, minZ: -1e3, maxZ: -D + 0.3 });
eng.addCollider({ minX: -1e3, maxX: -W + 0.3, minZ: -1e3, maxZ: 1e3 });
eng.addCollider({ minX: W - 0.3, maxX: 1e3, minZ: -1e3, maxZ: 1e3 });

/* ---------- exposed ceiling structure + fluorescent panels (clear light) ---------- */
for (let i = -2; i <= 2; i++) {
  const beam = new THREE.Mesh(new THREE.BoxGeometry(W * 2, 0.16, 0.16), darkMetal);
  beam.position.set(0, H - 0.12, i * 4.5); scene.add(beam);
}
const panel = (x: number, z: number) => {
  const l = new THREE.PointLight(0xdfeaff, 1.9, 18, 1.4); l.position.set(x, H - 0.25, z); scene.add(l);
  const tube = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.09, 0.7), new THREE.MeshStandardMaterial({ color: 0xf2f7ff, emissive: 0xd8e8ff, emissiveIntensity: 1.7 }));
  tube.position.set(x, H - 0.16, z); scene.add(tube);
};
panel(-3.5, 5); panel(3.5, 5); panel(0, -2); panel(-3.5, -8); panel(3.5, -8);

/* ---------- PROJECT NIGHTFALL link-board (back wall) ---------- */
const boardTex = (): THREE.CanvasTexture => {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 620; const x = c.getContext('2d')!;
  x.fillStyle = '#141821'; x.fillRect(0, 0, 1024, 620);
  x.fillStyle = '#d7dee7'; x.font = 'bold 34px Georgia, serif'; x.textAlign = 'center'; x.fillText('PROJECT  NIGHTFALL', 512, 54);
  x.font = '600 15px sans-serif'; x.fillStyle = '#8fd0e0';
  x.fillText('GOVERNMENT OFFICIALS', 200, 130); x.fillText('CORPORATE ENTITIES', 210, 470); x.fillText('CRIMINAL NETWORKS', 830, 300);
  const cards: [number, number][] = [[120, 150], [250, 150], [120, 280], [250, 280], [140, 490], [290, 470], [560, 250], [780, 190], [840, 350], [780, 420]];
  for (const [cx, cy] of cards) {
    x.fillStyle = '#39404a'; x.fillRect(cx, cy, 76, 94);
    const g = x.createLinearGradient(cx, cy, cx, cy + 94); g.addColorStop(0, '#818a95'); g.addColorStop(1, '#2b3038'); x.fillStyle = g; x.fillRect(cx + 5, cy + 5, 66, 66);
    x.fillStyle = '#20252b'; x.beginPath(); x.arc(cx + 38, cy + 44, 19, Math.PI, 0); x.fill(); x.beginPath(); x.arc(cx + 38, cy + 30, 12, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#c9a24a'; x.fillRect(cx + 8, cy + 78, 60, 4);
  }
  x.fillStyle = '#1a2028'; x.strokeStyle = '#c0392b'; x.lineWidth = 3; x.beginPath(); x.arc(500, 320, 42, 0, Math.PI * 2); x.fill(); x.stroke();
  x.fillStyle = '#e0e6ec'; x.font = 'bold 44px sans-serif'; x.fillText('?', 500, 336);
  x.strokeStyle = 'rgba(200,50,40,0.8)'; x.lineWidth = 2;
  for (const [cx, cy] of cards) { x.beginPath(); x.moveTo(500, 320); x.lineTo(cx + 38, cy + 47); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
};
const board = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 3.9), new THREE.MeshStandardMaterial({ map: boardTex(), roughness: 0.8, emissive: 0x141821, emissiveIntensity: 0.3 }));
board.position.set(-3.6, 2.1, -12.9); scene.add(board);
const boardLamp = new THREE.SpotLight(0xfff0d8, 7, 12, 0.7, 0.5, 1.2); boardLamp.position.set(-3.6, 3.7, -9.5); boardLamp.target.position.set(-3.6, 2.1, -12.9); scene.add(boardLamp, boardLamp.target);

/* ---------- world map (back-right) ---------- */
const mapTex = (): THREE.CanvasTexture => {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d')!;
  x.fillStyle = '#0e141b'; x.fillRect(0, 0, 1024, 512);
  x.strokeStyle = 'rgba(90,120,150,0.22)'; x.lineWidth = 1;
  for (let i = 0; i < 1024; i += 48) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 512); x.stroke(); }
  for (let i = 0; i < 512; i += 48) { x.beginPath(); x.moveTo(0, i); x.lineTo(1024, i); x.stroke(); }
  x.fillStyle = 'rgba(70,110,140,0.5)'; for (let i = 0; i < 240; i++) x.fillRect(Math.random() * 1024, Math.random() * 512, 3, 3);
  x.fillStyle = '#e0392b'; for (let i = 0; i < 13; i++) { x.beginPath(); x.arc(Math.random() * 1024, Math.random() * 512, 4, 0, Math.PI * 2); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
};
const worldMap = new THREE.Mesh(new THREE.PlaneGeometry(6.0, 3.0), new THREE.MeshStandardMaterial({ map: mapTex(), emissive: 0x223040, emissiveIntensity: 0.55, roughness: 0.7 }));
worldMap.position.set(5.4, 2.3, -12.9); scene.add(worldMap);
// wall safe (dossier station) beside the board
const safe = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.1, 0.5), darkMetal); safe.position.set(-8.6, 1.2, -12.6); scene.add(safe);
const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 16), steel); dial.rotation.x = Math.PI / 2; dial.position.set(-8.6, 1.2, -12.33); scene.add(dial);
eng.addCollider({ minX: -9.2, maxX: -8.0, minZ: -12.9, maxZ: -12.3 });

/* ---------- surveillance monitor bank (right wall) ---------- */
for (let r = 0; r < 2; r++) for (let cN = 0; cN < 3; cN++) {
  const m = new THREE.MeshStandardMaterial({ color: 0x05121a, emissive: 0x1c6f8f, emissiveIntensity: 0.6, roughness: 0.4 });
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.62), m); scr.position.set(10.8, 1.6 + r * 0.8, -6 + cN * 1.25); scr.rotation.y = -Math.PI / 2; scene.add(scr);
  const bez = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, 1.1), darkMetal); bez.position.set(10.86, 1.6 + r * 0.8, -6 + cN * 1.25); scene.add(bez);
  screens.push(m);
}

/* ---------- server racks (right-far) ---------- */
for (let i = 0; i < 3; i++) {
  const rack = new THREE.Mesh(new THREE.BoxGeometry(0.8, 3.2, 1.0), darkMetal); rack.position.set(9.8, 1.6, 8 + i * 1.1); scene.add(rack);
  eng.addCollider({ minX: 9.3, maxX: 10.3, minZ: 7.5 + i * 1.1, maxZ: 8.5 + i * 1.1 });
  for (let u = 0; u < 8; u++) {
    const led = new THREE.MeshStandardMaterial({ color: 0x0a1a10, emissive: Math.random() > 0.4 ? 0x3aff7a : 0xffae2a, emissiveIntensity: 1.2 });
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.05), led); l.position.set(9.42, 0.4 + u * 0.34, 8 + i * 1.1 - 0.3); scene.add(l); leds.push(led);
  }
}

/* ---------- central briefing table + chairs + laptops + banker lamps ---------- */
const table = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.12, 2.4), steel); table.position.set(0, 0.95, 1); table.castShadow = true; scene.add(table);
for (const [lx, lz] of [[-2.1, 0.0], [2.1, 0.0], [-2.1, 2.0], [2.1, 2.0]] as const) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.95, 0.12), darkMetal); leg.position.set(lx, 0.47, lz); scene.add(leg); }
eng.addCollider({ minX: -2.5, maxX: 2.5, minZ: -0.4, maxZ: 2.4 });
const bankerLamp = (x: number, z: number) => {
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.05, 16), brass); base.position.set(x, 1.03, z); scene.add(base);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.12, 18, 1, true), new THREE.MeshStandardMaterial({ color: 0x1c5c3a, emissive: 0x2fd07a, emissiveIntensity: 1.3, roughness: 0.5 }));
  shade.rotation.z = Math.PI / 2; shade.position.set(x, 1.28, z); scene.add(shade);
  const l = new THREE.PointLight(0xffe6a8, 1.0, 6, 1.6); l.position.set(x, 1.3, z); scene.add(l);
};
bankerLamp(-1.4, 1); bankerLamp(1.4, 1);
for (let i = 0; i < 6; i++) {
  const lap = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.03, 0.34), darkMetal); lap.position.set(-1.8 + i * 0.75, 1.03, 0.4 + (i % 2) * 1.1); scene.add(lap);
  const sm = new THREE.MeshStandardMaterial({ color: 0x06202a, emissive: 0x27b3d6, emissiveIntensity: 0.9 });
  const s = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.3), sm); s.position.set(-1.8 + i * 0.75, 1.2, 0.25 + (i % 2) * 1.1); s.rotation.x = -0.35; scene.add(s); screens.push(sm);
}
for (const [cx, cz] of [[-1.4, -0.9], [1.4, -0.9], [-1.4, 2.9], [1.4, 2.9]] as const) {
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.5), darkMetal); seat.position.set(cx, 0.55, cz); scene.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.6, 0.08), darkMetal); back.position.set(cx, 0.85, cz + (cz > 0 ? 0.24 : -0.24)); scene.add(back);
  eng.addCollider({ minX: cx - 0.3, maxX: cx + 0.3, minZ: cz - 0.3, maxZ: cz + 0.3 });
}

/* ---------- foreground desk + CLASSIFIED folder ---------- */
const deskR = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 1.0), steel); deskR.position.set(7.6, 0.45, 8.5); scene.add(deskR); eng.addCollider({ minX: 6.4, maxX: 8.8, minZ: 7.9, maxZ: 9.1 });
bankerLamp(8.3, 8.5);
const folderTex = (): THREE.CanvasTexture => { const c = document.createElement('canvas'); c.width = 256; c.height = 180; const x = c.getContext('2d')!; x.fillStyle = '#b7a06a'; x.fillRect(0, 0, 256, 180); x.strokeStyle = '#7a1f1f'; x.lineWidth = 6; x.strokeRect(66, 68, 124, 46); x.fillStyle = '#7a1f1f'; x.font = 'bold 26px sans-serif'; x.textAlign = 'center'; x.fillText('CLASSIFIED', 128, 100); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
const folder = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.03, 0.44), new THREE.MeshStandardMaterial({ map: folderTex(), roughness: 0.95 })); folder.position.set(7.3, 0.92, 8.5); folder.rotation.y = 0.2; scene.add(folder);

/* ---------- elevator door + OPERATIONS WING sign (left wall) ---------- */
const elevator = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.7, 0.2), darkMetal); elevator.position.set(-10.85, 1.35, 4); elevator.rotation.y = Math.PI / 2; scene.add(elevator);
const seam = new THREE.Mesh(new THREE.BoxGeometry(0.03, 2.6, 0.04), steel); seam.position.set(-10.72, 1.35, 4); seam.rotation.y = Math.PI / 2; scene.add(seam);
const signTex = (): THREE.CanvasTexture => { const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d')!; x.fillStyle = '#0a0a0c'; x.fillRect(0, 0, 512, 128); x.fillStyle = '#e8edf2'; x.font = 'bold 38px sans-serif'; x.textAlign = 'center'; x.fillText('OPERATIONS WING', 256, 54); x.fillStyle = '#e0392b'; x.font = 'bold 22px sans-serif'; x.fillText('AUTHORIZED PERSONNEL ONLY', 256, 94); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), new THREE.MeshStandardMaterial({ map: signTex(), emissive: 0x222428, emissiveIntensity: 0.4 })); sign.position.set(-10.83, 3.0, 4); sign.rotation.y = Math.PI / 2; scene.add(sign);

/* ---------- red emergency accents + foreground railing ---------- */
const redAccent = (x: number, y: number, z: number) => {
  const m = new THREE.MeshStandardMaterial({ color: 0x3a0000, emissive: 0xff2a2a, emissiveIntensity: 1.4 });
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), m); b.position.set(x, y, z); scene.add(b);
  const l = new THREE.PointLight(0xff2a12, 0.5, 5, 2); l.position.set(x, y, z); scene.add(l); reds.push(l);
};
redAccent(-10.4, 3.3, 7); redAccent(10.5, 3.4, -8);
for (let i = 0; i < 6; i++) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.0), steel); p.position.set(-6 + i * 0.9, 0.5, 9.6); scene.add(p); }
const topRail = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.06, 0.06), steel); topRail.position.set(-3.7, 1.0, 9.6); scene.add(topRail);
eng.addCollider({ minX: -6.2, maxX: -0.4, minZ: 9.4, maxZ: 9.8 });

/* ===========================================================================
 * PHOTO PUZZLE (original, restored) — cross-reference: name every face
 * ==========================================================================*/
const shuffle = <T,>(a: T[]): T[] => { for (let i = a.length - 1; i > 0; i--) { const k = (Math.random() * (i + 1)) | 0; const t = a[i]!; a[i] = a[k]!; a[k] = t; } return a; };
const NAMES = ['DELACROIX', 'HALE', 'VOROS', 'OKONKWO'];
const KIND_NAME: Record<number, string> = { 0: 'HALE', 1: 'OKONKWO', 2: 'VOROS', 3: 'DELACROIX' };
const CAPTIONS: Record<number, string> = {
  0: '"Black robes on a hook behind him. Three requests, each stamped DENIED in the same hand."',
  1: '"Hard hat under one arm, cranes past the window. The night manifests signed without being read."',
  2: '"Ship models ring the desk; a registry lies open. Fourteen letterheads — one signature."',
  3: '"A committee seal on the wall, a campaign pin on the lapel. The pen that moves the money."',
};
const cardKinds = shuffle([0, 1, 2, 3]);
let solved = false;
function openMatch(): void {
  eng.setPaused(true);
  const wrap = $('cards'); wrap.innerHTML = '';
  cardKinds.forEach((kind, idx) => {
    const div = document.createElement('div'); div.className = 'card';
    const opts = ['— choose —', ...NAMES].map((n) => `<option value="${n === '— choose —' ? '' : n}">${n}</option>`).join('');
    div.innerHTML = `<div class="cap"><b>Print ${idx + 1}</b><br>${CAPTIONS[kind]}</div><select data-kind="${kind}">${opts}</select>`;
    wrap.appendChild(div);
  });
  $('matchfeedback').textContent = '';
  $('match').style.display = 'flex';
}
$('matchcancel').addEventListener('click', () => { $('match').style.display = 'none'; if (!solved) eng.setPaused(false); });
$('matchsubmit').addEventListener('click', () => {
  const sels = Array.from(document.querySelectorAll<HTMLSelectElement>('#cards select'));
  if (sels.some((s) => !s.value)) { $('matchfeedback').textContent = 'Every print needs a name.'; return; }
  const chosen = sels.map((s) => s.value);
  if (new Set(chosen).size !== 4) { $('matchfeedback').textContent = 'Each name belongs to exactly one face.'; return; }
  const allRight = sels.every((s) => KIND_NAME[Number(s.dataset['kind'])] === s.value);
  if (!allRight) { Snd.fail(); $('matchfeedback').textContent = 'ACCESS DENIED — at least one name is on the wrong face. Re-read the captions.'; return; }
  solved = true;
  Progress.set('record3', 2);
  Snd.record();
  $('match').style.display = 'none';
  ($('revealimg') as HTMLImageElement).src = fatherPhoto();
  $('win').style.display = 'flex';
  $('seq').style.display = 'none';
});
$('next').addEventListener('click', () => { window.location.href = 'final.html?t0=' + timerStart(); });

/* the shocking surveillance still — father, alive (kept from the original) */
function fatherPhoto(): string {
  const c = document.createElement('canvas'); c.width = 360; c.height = 240; const x = c.getContext('2d')!;
  const g = x.createLinearGradient(0, 0, 0, 240); g.addColorStop(0, '#454b52'); g.addColorStop(1, '#0c0e11'); x.fillStyle = g; x.fillRect(0, 0, 360, 240);
  x.fillStyle = '#0a0c0f';
  for (let i = 0; i < 4; i++) { const px = 55 + i * 80; x.beginPath(); x.arc(px, 110, 20, 0, Math.PI * 2); x.fill(); x.fillRect(px - 22, 128, 44, 90); }
  x.strokeStyle = '#ff5a5a'; x.lineWidth = 3; x.beginPath(); x.arc(320, 110, 30, 0, Math.PI * 2); x.stroke();
  x.fillStyle = '#0a0c0f'; x.beginPath(); x.arc(320, 108, 18, 0, Math.PI * 2); x.fill(); x.fillRect(304, 122, 34, 80);
  x.fillStyle = '#ff8a8a'; x.font = '14px ui-monospace,monospace'; x.fillText('D. HAYES — ALIVE', 214, 40);
  x.fillStyle = '#ffd0d0'; x.font = '12px ui-monospace,monospace'; x.fillText('SURVEILLANCE STILL · DATE STAMP 02', 12, 228);
  for (let i = 0; i < 1500; i++) { x.fillStyle = `rgba(255,255,255,${Math.random() * 0.05})`; x.fillRect(Math.random() * 360, Math.random() * 240, 1, 1); }
  return c.toDataURL('image/png');
}

/* ===========================================================================
 * GATE — the board can't just be read. Recover four dossiers scattered across
 * the wing, work out the access code (fragment digits in DESCENDING clearance
 * order), unlock the NIGHTFALL terminal — only THEN does the analysis open.
 * ==========================================================================*/
type Frag = { digit: number; clr: string; caption: string };
// the four fragment digits are dealt fresh every run — four DISTINCT digits,
// so no two playthroughs share an access code and the clearance order still
// yields exactly one answer.
const DIGITS = shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, 4);
const FRAG_META: [string, string][] = [
  ['RED', 'MONITOR STILL — a judge leaving a freight office past midnight.'],
  ['AMBER', 'WIRE RECEIPTS — fourteen shell firms, a single signature.'],
  ['GREEN', 'PORT LOG — night manifests signed without being read.'],
  ['BLUE', 'COMMITTEE MEMO — the pen that moves the money.'],
];
const FRAGS: Frag[] = FRAG_META.map(([clr, caption], i) => ({ digit: DIGITS[i]!, clr, caption }));
const ACCESS = DIGITS.join('');                 // RED ▸ AMBER ▸ GREEN ▸ BLUE
console.debug('[lighthouse] nightfall access code (dev):', ACCESS);
const got = new Set<number>();
let codeOk = false;
const clrHex = (c: string): string => (c === 'RED' ? '#ff5a5a' : c === 'AMBER' ? '#ffbf4a' : c === 'GREEN' ? '#4dff9b' : '#5ab0ff');
function updateSeq(): void { const s = $('seq'); s.textContent = `DOSSIERS ${got.size} / 4`; s.style.display = 'block'; }
function recover(i: number): void {
  if (got.has(i)) { eng.banner('Already logged.'); return; }
  got.add(i);
  const f = FRAGS[i]!;
  eng.setPaused(true);
  $('dosstitle').textContent = `DOSSIER RECOVERED — ${got.size} / 4`;
  $('dosscap').textContent = f.caption;
  $('dossfrag').innerHTML = `ACCESS FRAGMENT · clearance <b style="color:${clrHex(f.clr)}">${f.clr}</b> · digit <b>${f.digit}</b>`;
  $('dossier').style.display = 'flex';
  updateSeq();
}
$('dossclose').addEventListener('click', () => { $('dossier').style.display = 'none'; eng.setPaused(false); });
eng.addInteract({ x: 7.4, z: 7.4, r: 2.3, label: () => (got.has(2) ? null : '[E]  Search the CLASSIFIED folder'), onE: () => recover(2) });
eng.addInteract({ x: 9.0, z: -4.5, r: 2.4, label: () => (got.has(0) ? null : '[E]  Scrub the surveillance footage'), onE: () => recover(0) });
eng.addInteract({ x: 8.6, z: 9.0, r: 2.2, label: () => (got.has(3) ? null : '[E]  Pull the server data-reel'), onE: () => recover(3) });
eng.addInteract({ x: -8.6, z: -11.2, r: 2.2, label: () => (got.has(1) ? null : '[E]  Force the wall safe'), onE: () => recover(1) });

$('codeclose').addEventListener('click', () => { $('code').style.display = 'none'; eng.setPaused(false); });
$('codesubmit').addEventListener('click', () => {
  const v = ($('codeinput') as HTMLInputElement).value.trim();
  if (v === ACCESS) { codeOk = true; $('code').style.display = 'none'; openMatch(); }
  else { Snd.fail(); $('codefeedback').textContent = 'ACCESS DENIED — order the digits by DESCENDING clearance: RED ▸ AMBER ▸ GREEN ▸ BLUE.'; }
});

/* ---------- the NIGHTFALL board — gated behind the dossiers + code ---------- */
eng.addInteract({
  x: -3.6, z: -10.4, r: 3.2,
  label: () =>
    solved ? 'PROJECT NIGHTFALL — every face named'
      : got.size < 4 ? `[E]  NIGHTFALL terminal — LOCKED  (dossiers ${got.size}/4)`
        : !codeOk ? '[E]  Enter the NIGHTFALL access code'
          : '[E]  Cross-reference the board',
  onE: () => {
    if (solved) return;
    if (got.size < 4) { eng.banner(`The terminal is locked.\nRecover all four dossiers first — ${got.size}/4.`); return; }
    if (!codeOk) { eng.setPaused(true); ($('codeinput') as HTMLInputElement).value = ''; $('codefeedback').textContent = ''; $('code').style.display = 'flex'; return; }
    openMatch();
  },
});
updateSeq();

/* ---------- animation loop ---------- */
eng.run((_dt, t) => {
  screens.forEach((m, i) => (m.emissiveIntensity = 0.5 + Math.abs(Math.sin(t * 3 + i)) * 0.4 + (Math.sin(t * 41 + i) > 0.93 ? 0.5 : 0)));
  leds.forEach((m, i) => (m.emissiveIntensity = Math.sin(t * 6 + i * 2) > 0 ? 1.4 : 0.3));
  reds.forEach((l, i) => (l.intensity = 0.3 + Math.abs(Math.sin(t * 2 + i)) * 0.5));
});

/* ---------- audio bootstrap on first click ---------- */
let audioOn = false;
$('start').addEventListener('click', () => { Snd.init(); if (!audioOn && Snd.ready) { audioOn = true; Snd.theme('ops'); } });
