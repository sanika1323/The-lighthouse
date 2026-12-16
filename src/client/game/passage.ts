/* ===========================================================================
 * Connecting routes — the corridors, stairs, tunnels, doors and lifts that
 * stitch the four records into ONE walkable lighthouse + research complex.
 *
 * Every room page keeps its own scene, puzzles and logic. This kit only ADDS
 * geometry around the room and two things the rooms did not have before:
 *   • Ground — floor height per (x,z) so stairs and moving lift cars carry
 *     the player (and the third-person character) up and down for real.
 *   • Door / Lift — physical, interactive transitions with real colliders.
 *
 * Between pages the player rides the SAME lift car (or tidal lock) out of one
 * page and arrives in its twin in the next: the car keeps moving while the
 * view fades through black, so there is no menu, no title card, no cut to a
 * new spawn — the route simply continues.
 * ==========================================================================*/
import * as THREE from 'three';
import { Snd } from './audio';
import { timerStart } from './timer';
import { Journal, playTape } from './journal';

export type Box = { minX: number; maxX: number; minZ: number; maxZ: number };
export type Interact = {
  x: number; z: number; r: number;
  label: () => string | null;
  onE: () => void;
  enabled?: () => boolean;
};
export type Hooks = {
  scene: THREE.Scene;
  COL: Box[];
  player: THREE.PerspectiveCamera;
  /** player eye height above the floor */
  eye: number;
  /** Engine pages pass eng.addInteract; others let the kit run proximity itself */
  addInteract?: (i: Interact) => void;
  /** multiplies every route light (pages differ a lot in exposure) */
  lightScale?: number;
  /** which record this page belongs to (0 = the pier) — tags journal entries */
  record?: number;
};

const rf = (a: number, b: number) => a + Math.random() * (b - a);
const ease = (k: number) => k * k * (3 - 2 * k);

/* ------------------------------------------------------------- ground --- */
type Area = { b: Box; y: (x: number, z: number) => number };
export class Ground {
  private areas: Area[] = [];
  constructor(private base = 0) {}
  flat(b: Box, y: number) { this.areas.push({ b, y: () => y }); }
  /** linear slope along an axis: y0 at coordinate `from`, y1 at `to` */
  ramp(b: Box, axis: 'x' | 'z', from: number, to: number, y0: number, y1: number) {
    this.areas.push({ b, y: (x, z) => {
      const k = THREE.MathUtils.clamp(((axis === 'x' ? x : z) - from) / (to - from), 0, 1);
      return y0 + (y1 - y0) * k;
    } });
  }
  dynamic(b: Box, y: () => number) { this.areas.push({ b, y }); }
  at(x: number, z: number): number {
    for (let i = this.areas.length - 1; i >= 0; i--) {
      const a = this.areas[i]!;
      if (x >= a.b.minX && x <= a.b.maxX && z >= a.b.minZ && z <= a.b.maxZ) return a.y(x, z);
    }
    return this.base;
  }
}

/** ?debug on any page (remembered for the tab) exposes window.__lp for tests */
export function isDebug(): boolean {
  try {
    if (new URLSearchParams(location.search).has('debug')) { sessionStorage.setItem('lp_debug', '1'); return true; }
    return sessionStorage.getItem('lp_debug') === '1';
  } catch { return false; }
}

/* --------------------------------------------------------- materials --- */
export type Theme = {
  wall: THREE.MeshStandardMaterial;
  floor: THREE.MeshStandardMaterial;
  ceil: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  trim: THREE.MeshStandardMaterial;
};
const tileCache = new Map<string, THREE.MeshStandardMaterial>();
/** clone a textured material so its texture tiles ~every `unit` metres */
function tiled(m: THREE.MeshStandardMaterial, u: number, v: number, unit = 2.6): THREE.MeshStandardMaterial {
  if (!m.map) return m;
  const ru = Math.max(1, Math.round(u / unit)), rv = Math.max(1, Math.round(v / unit));
  const key = `${m.uuid}:${ru}:${rv}`;
  let out = tileCache.get(key);
  if (!out) {
    out = m.clone();
    const t = m.map.clone();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(ru, rv); t.needsUpdate = true;
    out.map = t;
    tileCache.set(key, out);
  }
  return out;
}

/* -------------------------------------------------------- UI helpers --- */
function el(id: string, css: string): HTMLElement {
  let e = document.getElementById(id);
  if (!e) { e = document.createElement('div'); e.id = id; e.setAttribute('style', css); document.body.appendChild(e); }
  return e;
}
let sayTimer: number | undefined;
/** short diegetic caption (notes, signs, door states) */
export function say(text: string, ms = 3600) {
  const e = el('lp-say', 'position:fixed;left:50%;top:21%;transform:translateX(-50%);z-index:9;max-width:min(560px,90vw);text-align:center;' +
    'white-space:pre-line;background:rgba(12,10,8,.9);border:1px solid #6a5a3a;color:#f0e2c2;padding:13px 20px;border-radius:10px;' +
    "font:16px/1.55 'EB Garamond',Georgia,serif;display:none;pointer-events:none");
  e.textContent = text; e.style.display = 'block';
  clearTimeout(sayTimer); sayTimer = window.setTimeout(() => (e.style.display = 'none'), ms);
}
/** a chapter line that fades in/out during a ride, never blocking play */
export function chapter(kick: string, title: string, ms = 3200) {
  const e = el('lp-chapter', 'position:fixed;left:50%;bottom:19%;transform:translateX(-50%);z-index:9;text-align:center;pointer-events:none;' +
    'opacity:0;transition:opacity .9s ease;color:#f4ead0;text-shadow:0 2px 18px rgba(0,0,0,.9)');
  e.innerHTML = `<div style="font:600 12px 'Cinzel',Georgia,serif;letter-spacing:4px;color:#e6c15a">${kick}</div>` +
    `<div style="font:600 26px 'Cinzel',Georgia,serif;letter-spacing:2px;margin-top:6px">${title}</div>`;
  requestAnimationFrame(() => (e.style.opacity = '1'));
  window.setTimeout(() => (e.style.opacity = '0'), ms);
}
function fader(): HTMLElement {
  return el('lp-fade', 'position:fixed;inset:0;background:#000;z-index:45;pointer-events:none;opacity:0;transition:opacity .9s ease');
}

/* --------------------------------------------- page-to-page hand-off --- */
const VIA = 'lp_via';
export type Arrival = { yaw: number };
/** fade the moving car to black, then continue the SAME ride on the next page */
export function handoff(page: 'archive' | 'routes' | 'evidence' | 'final', yaw: number) {
  try { sessionStorage.setItem(VIA, JSON.stringify({ to: page, yaw })); } catch { /* storage blocked */ }
  const f = fader(); f.style.opacity = '1';
  window.setTimeout(() => { window.location.href = `${page}.html?t0=${timerStart()}`; }, 950);
}
/** did the player ride in from the previous record? (consumes the token) */
export function takeArrival(page: string): Arrival | null {
  try {
    const raw = sessionStorage.getItem(VIA);
    if (!raw) return null;
    const v = JSON.parse(raw) as { to?: string; yaw?: number };
    if (v.to !== page) return null;
    sessionStorage.removeItem(VIA);
    return { yaw: typeof v.yaw === 'number' ? v.yaw : 0 };
  } catch { return null; }
}
/** Arriving mid-ride: the view fades in from black while the car is still
 * moving. A click resumes control at any time (browsers need a fresh
 * gesture for pointer lock + audio). When the car settles, the record's own
 * briefing card fades in over the live scene — nothing is skipped. */
export function continueRide(): { settle: () => void } {
  const f = fader();
  f.style.transition = 'none'; f.style.opacity = '1';
  requestAnimationFrame(() => requestAnimationFrame(() => { f.style.transition = 'opacity 1.3s ease'; f.style.opacity = '0'; }));
  const start = document.getElementById('start');
  if (start) start.style.display = 'none';
  const hint = el('lp-hint', 'position:fixed;left:50%;bottom:9%;transform:translateX(-50%);z-index:46;pointer-events:none;' +
    "font:600 13px ui-sans-serif,system-ui,sans-serif;letter-spacing:1.5px;color:#e6c15a;background:rgba(8,8,10,.7);" +
    'border:1px solid #5a4a30;padding:8px 16px;border-radius:999px');
  hint.textContent = 'CLICK TO KEEP GOING';
  let resumed = false;
  const go = () => {
    removeEventListener('mousedown', go, true);
    resumed = true; hint.remove();
    start?.click();          // same path as the room's own "click to begin"
  };
  addEventListener('mousedown', go, true);
  return {
    settle: () => {
      if (resumed || !start) return;
      hint.remove();
      start.style.opacity = '0'; start.style.transition = 'opacity .8s ease'; start.style.display = 'flex';
      requestAnimationFrame(() => (start.style.opacity = '1'));
    },
  };
}

/* ------------------------------------------------------------- doors --- */
export type DoorStyle = 'steel' | 'blast' | 'wood' | 'rust' | 'lift';
export type DoorOpts = {
  x: number; z: number;
  /** the axis the door PLANE runs along (the leaf slides along it) */
  along: 'x' | 'z';
  width: number; height: number; y?: number;
  style: DoorStyle;
  locked?: boolean;
  name: string;                 // used in prompts
  lockedText?: string;
  /** open automatically when unlocked (lift landing doors) */
  noPrompt?: boolean;
};
export class Door {
  locked: boolean;
  isOpen = false;
  k = 0;                        // 0 closed → 1 open
  readonly group = new THREE.Group();
  private leaf: THREE.Object3D;
  private lamp: THREE.MeshStandardMaterial;
  private lampL: THREE.PointLight;
  private box: Box;
  private inCol = false;
  constructor(private kit: Passage, readonly o: DoorOpts) {
    this.locked = !!o.locked;
    const y = o.y ?? kit.ground.at(o.x, o.z);
    this.group.position.set(o.x, y, o.z);
    if (o.along === 'z') this.group.rotation.y = Math.PI / 2;
    const w = o.width, h = o.height;
    const leafMat = o.style === 'wood' ? kit.mats.wood : o.style === 'rust' ? kit.mats.rust : o.style === 'blast' ? kit.mats.hazard : kit.mats.steelDoor;
    // frame
    for (const sx of [-1, 1]) {
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.18, h + 0.1, 0.42), kit.mats.frame);
      jamb.position.set(sx * (w / 2 + 0.09), (h + 0.1) / 2, 0); this.group.add(jamb);
    }
    const head = new THREE.Mesh(new THREE.BoxGeometry(w + 0.36, 0.2, 0.42), kit.mats.frame);
    head.position.set(0, h + 0.1, 0); this.group.add(head);
    // leaf
    const leaf = new THREE.Group();
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w, h, o.style === 'wood' ? 0.09 : 0.14), leafMat);
    if (o.style === 'wood') { slab.position.set(w / 2, h / 2, 0); leaf.position.set(-w / 2, 0, 0); }
    else slab.position.set(0, h / 2, 0);
    leaf.add(slab);
    if (o.style === 'blast' || o.style === 'steel' || o.style === 'rust') {
      for (const yy of [0.35, h - 0.35]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, 0.12, 0.2), kit.mats.frame);
        rib.position.set(0, yy, 0); leaf.add(rib);
      }
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 8, 18), kit.mats.frame);
      wheel.position.set(0, h * 0.52, 0.11); leaf.add(wheel);
      const wheel2 = wheel.clone(); wheel2.position.z = -0.11; leaf.add(wheel2);
    }
    if (o.style === 'blast') {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, 0.22, 0.16), kit.mats.hazard2);
      stripe.position.set(0, h * 0.25, 0); leaf.add(stripe);
    }
    if (o.style === 'wood') {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.015, 6, 12), kit.mats.brass);
      ring.position.set(w - 0.18, 1.05, 0.07); leaf.add(ring);
      const ring2 = ring.clone(); ring2.position.z = -0.07; leaf.add(ring2);
    }
    this.leaf = leaf; this.group.add(leaf);
    // status lamp above the door (both faces)
    this.lamp = new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff2a1a, emissiveIntensity: 1.6 });
    for (const sz of [-1, 1]) {
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), this.lamp);
      bulb.position.set(w / 2 - 0.1, h + 0.32, sz * 0.24); this.group.add(bulb);
    }
    this.lampL = new THREE.PointLight(0xff2a1a, 0.6, 4.5, 2);
    this.lampL.position.set(w / 2 - 0.1, h + 0.3, 0); this.group.add(this.lampL);
    kit.add(this.group);

    const t = 0.32;
    this.box = o.along === 'x'
      ? { minX: o.x - w / 2, maxX: o.x + w / 2, minZ: o.z - t, maxZ: o.z + t }
      : { minX: o.x - t, maxX: o.x + t, minZ: o.z - w / 2, maxZ: o.z + w / 2 };
    this.setCol(true);
    this.paintLamp();
    if (!o.noPrompt) {
      kit.interact({
        x: o.x, z: o.z, r: 2.6,
        label: () => this.isOpen ? null : this.locked ? `[E]  ${o.name} — sealed` : `[E]  Open the ${o.name}`,
        onE: () => {
          if (this.isOpen) return;
          if (this.locked) { Snd.locked(); say(o.lockedText ?? 'It will not budge.'); return; }
          this.open();
        },
      });
    }
  }
  private setCol(on: boolean) {
    const COL = this.kit.hooks.COL;
    if (on && !this.inCol) { COL.push(this.box); this.inCol = true; }
    if (!on && this.inCol) { const i = COL.indexOf(this.box); if (i >= 0) COL.splice(i, 1); this.inCol = false; }
  }
  private paintLamp() {
    const c = this.isOpen || (!this.locked && this.o.style !== 'wood') ? 0x2aff6a : this.locked ? 0xff2a1a : 0xffb23a;
    this.lamp.emissive.setHex(c); this.lampL.color.setHex(c);
  }
  unlock() { this.locked = false; this.paintLamp(); }
  open() {
    if (this.isOpen) return;
    this.locked = false; this.isOpen = true; this.paintLamp();
    if (this.o.style === 'wood') Snd.doorCreak(); else Snd.doorSlide();
  }
  close() {
    if (!this.isOpen) return;
    this.isOpen = false; this.paintLamp(); this.setCol(true);
    if (this.o.style === 'wood') Snd.doorCreak(); else Snd.doorSlide();
  }
  update(dt: number) {
    const target = this.isOpen ? 1 : 0;
    if (this.k === target) return;
    this.k = target > this.k ? Math.min(1, this.k + dt / 1.1) : Math.max(0, this.k - dt / 0.9);
    const e = ease(this.k);
    if (this.o.style === 'wood') this.leaf.rotation.y = e * 1.75;
    else this.leaf.position.x = e * (this.o.width + 0.05);   // slides into the wall pocket
    if (this.k > 0.7) this.setCol(false);
  }
}

/* -------------------------------------------------------------- lifts --- */
export type LiftOpts = {
  x: number; z: number;            // car centre
  y: number;                       // landing floor height on THIS page
  w?: number; d?: number;
  /** side the gate faces (where the player walks in/out) */
  open: '+x' | '-x' | '+z' | '-z';
  /** how far the shaft extends below/above the landing */
  below: number; above: number;
  style: 'cage' | 'steel' | 'freight' | 'lock';
  name: string;
};
export class Lift {
  readonly car = new THREE.Group();
  gateOpen = true;
  private gateK = 1;
  private gate = new THREE.Group();
  private gateBox: Box;
  private gateIn = false;
  riding = false;
  private ride0 = 0; private ride1 = 0; private rideT = 0; private rideDur = 1;
  private rideDone: (() => void) | null = null;
  private light: THREE.PointLight;
  readonly rect: Box;
  readonly yaw: number;            // car rotation (gate = local +z)
  /** camera yaw that looks OUT through the gate */
  get lookOut() { return this.yaw + Math.PI; }
  constructor(private kit: Passage, readonly o: LiftOpts) {
    const w = o.w ?? 2.2, d = o.d ?? 2.2, H = 2.8;
    const { x, z } = o;
    this.rect = { minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 };
    this.yaw = o.open === '+z' ? 0 : o.open === '-z' ? Math.PI : o.open === '+x' ? Math.PI / 2 : -Math.PI / 2;
    this.car.position.set(x, o.y, z);
    const m = kit.mats;
    const wallM = o.style === 'cage' ? m.frame : o.style === 'lock' ? m.rust : m.steelDoor;
    // floor + roof
    const fl = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, d), o.style === 'freight' ? m.grate : m.frame);
    fl.position.y = -0.06; this.car.add(fl);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), m.frame); roof.position.y = H; this.car.add(roof);
    // three walls; local frame: gate on +z side, rotated below
    const side = (sx: number) => {
      if (o.style === 'cage') {
        for (let i = 0; i <= 6; i++) {
          const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, H, 0.05), m.frame);
          bar.position.set(sx * (w / 2 - 0.03), H / 2, -d / 2 + (i / 6) * d); this.car.add(bar);
        }
        const panel = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.0, d), m.rust); panel.position.set(sx * (w / 2 - 0.03), 0.5, 0); this.car.add(panel);
      } else {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.08, H, d), wallM); p.position.set(sx * (w / 2 - 0.04), H / 2, 0); this.car.add(p);
      }
    };
    side(-1); side(1);
    const back = new THREE.Mesh(new THREE.BoxGeometry(w, H, 0.08), wallM); back.position.set(0, H / 2, -d / 2 + 0.04); this.car.add(back);
    // control panel + lever
    const pnl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.5, 0.08), m.frame); pnl.position.set(w / 2 - 0.25, 1.25, -d / 2 + 0.1); this.car.add(pnl);
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 10), new THREE.MeshStandardMaterial({ color: 0x401010, emissive: 0xff5030, emissiveIntensity: 1.4 }));
    btn.rotation.x = Math.PI / 2; btn.position.set(w / 2 - 0.25, 1.32, -d / 2 + 0.15); this.car.add(btn);
    // caged bulb
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshStandardMaterial({ color: 0xfff0d0, emissive: 0xffe2a8, emissiveIntensity: 2 }));
    bulb.position.y = H - 0.15; this.car.add(bulb);
    this.light = new THREE.PointLight(o.style === 'lock' ? 0xffb050 : 0xffe6c0, 1.6 * (kit.hooks.lightScale ?? 1), 6, 1.6); this.light.position.y = H - 0.3; this.car.add(this.light);
    // gate on the open side
    if (o.style === 'cage' || o.style === 'freight') {
      for (let i = 0; i <= 10; i++) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.04, H - 0.1, 0.04), m.frame);
        bar.position.set(-w / 2 + (i / 10) * w, (H - 0.1) / 2, 0); this.gate.add(bar);
      }
      for (const yy of [0.15, 1.1, H - 0.2]) { const rail = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, 0.05), m.frame); rail.position.y = yy; this.gate.add(rail); }
    } else {
      const leafM = o.style === 'lock' ? m.rust : m.steelDoor;
      for (const sx of [-1, 1]) {
        const lf = new THREE.Mesh(new THREE.BoxGeometry(w / 2, H - 0.1, 0.07), leafM);
        lf.position.set(sx * w / 4, (H - 0.1) / 2, 0); lf.userData['sx'] = sx; this.gate.add(lf);
      }
    }
    this.gate.position.z = d / 2 - 0.05;
    this.car.add(this.gate);
    const rot = this.yaw;          // rotate the car so its +z gate faces `open`
    this.car.rotation.y = rot;
    kit.add(this.car);

    // colliders: three car walls (axis-aligned in world) + gate
    const t = 0.12;
    const r = this.rect;
    const walls: Box[] = [];
    const sides = { '+x': { minX: r.maxX - t, maxX: r.maxX + t, minZ: r.minZ, maxZ: r.maxZ }, '-x': { minX: r.minX - t, maxX: r.minX + t, minZ: r.minZ, maxZ: r.maxZ },
      '+z': { minX: r.minX, maxX: r.maxX, minZ: r.maxZ - t, maxZ: r.maxZ + t }, '-z': { minX: r.minX, maxX: r.maxX, minZ: r.minZ - t, maxZ: r.minZ + t } } as const;
    for (const k of ['+x', '-x', '+z', '-z'] as const) { if (k !== o.open) walls.push(sides[k]); }
    walls.forEach((b) => kit.hooks.COL.push(b));
    this.gateBox = { ...sides[o.open] };

    // the shaft around the car (with light bands so motion reads)
    this.buildShaft(w, d);
    kit.ground.dynamic({ minX: r.minX + 0.05, maxX: r.maxX - 0.05, minZ: r.minZ + 0.05, maxZ: r.maxZ - 0.05 }, () => this.car.position.y);
    kit.lifts.push(this);
    this.setGateInstant(true);       // visual state must match the (open) logical state
  }
  private buildShaft(w: number, d: number) {
    const { x, z, y, below, above, open } = this.o;
    const g = 0.12, T = 0.3;
    const W = w + g * 2, D = d + g * 2, y0 = y - below, y1 = y + above + 3.2;
    const mat = this.kit.mats.shaft;
    const panel = (cx: number, cz: number, sx: number, sz: number, ya: number, yb: number) => {
      if (yb - ya < 0.05) return;
      const mm = new THREE.Mesh(new THREE.BoxGeometry(sx, yb - ya, sz), tiled(mat, Math.max(sx, sz), yb - ya));
      mm.position.set(cx, (ya + yb) / 2, cz); this.kit.add(mm);
    };
    const faces = {
      '+x': [x + W / 2 + T / 2, z, T, D + T * 2], '-x': [x - W / 2 - T / 2, z, T, D + T * 2],
      '+z': [x, z + D / 2 + T / 2, W + T * 2, T], '-z': [x, z - D / 2 - T / 2, W + T * 2, T],
    } as const;
    for (const k of ['+x', '-x', '+z', '-z'] as const) {
      const [cx, cz, sx, sz] = faces[k];
      if (k === open) { panel(cx, cz, sx, sz, y0, y - 0.02); panel(cx, cz, sx, sz, y + 3.0, y1); }
      else panel(cx, cz, sx, sz, y0, y1);
    }
    // pit floor + cap
    panel(x, z, W + T * 2, D + T * 2, y0 - 0.3, y0);
    panel(x, z, W + T * 2, D + T * 2, y1, y1 + 0.3);
    // horizontal guide-light bands every 3 m — they stream past during a ride
    const bandM = new THREE.MeshStandardMaterial({ color: 0x201810, emissive: this.o.style === 'lock' ? 0xff8a3a : 0xffd890, emissiveIntensity: 1.1 });
    for (let yy = y0 + 1.5; yy < y1 - 0.5; yy += 3) {
      if (Math.abs(yy - y - 1.4) < 1.6) continue;              // not across the landing opening
      for (const k of ['+x', '-x', '-z', '+z'] as const) {
        if (k === open) continue;
        const [cx, cz, sx, sz] = faces[k];
        const b = new THREE.Mesh(new THREE.BoxGeometry(sx === T ? 0.04 : sx * 0.7, 0.06, sz === T ? 0.04 : sz * 0.7), bandM);
        const inward = k === '+x' ? -T / 2 : k === '-x' ? T / 2 : 0, inwardZ = k === '+z' ? -T / 2 : k === '-z' ? T / 2 : 0;
        b.position.set(cx + inward, yy, cz + inwardZ); this.kit.add(b);
      }
    }
    // guide rails + counterweight cables
    for (const s of [-1, 1]) {
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, y1 - y0), this.kit.mats.frame);
      const back = this.o.open;
      const off = back === '+z' || back === '-z' ? [s * 0.5, (back === '+z' ? -1 : 1) * (D / 2 - 0.03)] : [(back === '+x' ? -1 : 1) * (W / 2 - 0.03), s * 0.5];
      cable.position.set(x + off[0]!, (y0 + y1) / 2, z + off[1]!); this.kit.add(cable);
    }
  }
  inside(p: THREE.Vector3) {
    const r = this.rect;
    return p.x > r.minX && p.x < r.maxX && p.z > r.minZ && p.z < r.maxZ;
  }
  setGateInstant(open: boolean) {
    this.gateOpen = open; this.gateK = open ? 1 : 0;
    if (this.o.style === 'cage' || this.o.style === 'freight') this.gate.position.y = open ? 2.55 : 0;
    else { const w = this.o.w ?? 2.2; this.gate.children.forEach((c) => { c.position.x = (c.userData['sx'] as number) * (w / 4 + (open ? w / 2 - 0.05 : 0)); }); }
    this.gateCol(!open);
  }
  setGate(open: boolean) {
    if (this.gateOpen === open) return;
    this.gateOpen = open;
    if (this.o.style === 'cage' || this.o.style === 'freight') Snd.gate(); else Snd.doorSlide();
    if (!open) this.gateCol(true);
  }
  private gateCol(on: boolean) {
    const COL = this.kit.hooks.COL;
    if (on && !this.gateIn) { COL.push(this.gateBox); this.gateIn = true; }
    if (!on && this.gateIn) { const i = COL.indexOf(this.gateBox); if (i >= 0) COL.splice(i, 1); this.gateIn = false; }
  }
  /** move the car (and anyone in it) by dy metres over dur seconds */
  ride(dy: number, dur: number, done?: () => void) {
    this.riding = true; this.ride0 = this.car.position.y; this.ride1 = this.ride0 + dy;
    this.rideT = 0; this.rideDur = dur; this.rideDone = done ?? null;
    Snd.motorStart();
  }
  /** place the car `dy` away from its landing (arrival rides start here) */
  offset(dy: number) { this.car.position.y = this.o.y + dy; }
  update(dt: number, t: number) {
    const target = this.gateOpen ? 1 : 0;
    if (this.gateK !== target) {
      this.gateK = target > this.gateK ? Math.min(1, this.gateK + dt / 0.9) : Math.max(0, this.gateK - dt / 0.8);
      const e = ease(this.gateK);
      if (this.o.style === 'cage' || this.o.style === 'freight') this.gate.position.y = e * 2.55;
      else this.gate.children.forEach((c) => { c.position.x = (c.userData['sx'] as number) * ((this.o.w ?? 2.2) / 4 + e * ((this.o.w ?? 2.2) / 2 - 0.05)); });
      if (this.gateK > 0.8) this.gateCol(false);
    }
    if (this.riding) {
      this.rideT += dt;
      const k = Math.min(1, this.rideT / this.rideDur);
      const e = ease(k);
      this.car.position.y = this.ride0 + (this.ride1 - this.ride0) * e;
      this.car.position.x = this.o.x + Math.sin(t * 31) * 0.004;           // a little judder
      this.light.intensity = (1.4 + Math.sin(t * 23) * 0.15) * (this.kit.hooks.lightScale ?? 1);
      if (k >= 1) {
        this.riding = false; this.car.position.x = this.o.x;
        Snd.motorStop();
        const d = this.rideDone; this.rideDone = null; d?.();
      }
    }
  }
}

/* ---------------------------------------------------------------- kit --- */
export class Passage {
  readonly ground: Ground;
  readonly lifts: Lift[] = [];
  readonly doors: Door[] = [];
  private own: Interact[] = [];
  private flick: { l: THREE.PointLight; m: THREE.MeshStandardMaterial; base: number; mb: number; seed: number; amt: number }[] = [];
  private drips: { x: number; y: number; z: number; floor: number; drop: THREE.Mesh; t: number; next: number }[] = [];
  private wisps: { m: THREE.Mesh; base: number; seed: number }[] = [];
  readonly mats: Record<'frame' | 'steelDoor' | 'rust' | 'wood' | 'brass' | 'hazard' | 'hazard2' | 'grate' | 'shaft' | 'pipe' | 'pipe2' | 'paper' | 'water' | 'debris', THREE.MeshStandardMaterial>;
  near: Interact | null = null;
  private zones: { b: Box; color: THREE.Color; density: number }[] = [];
  private fogBase: { color: THREE.Color; density: number; bg: THREE.Color | null } | null = null;

  constructor(readonly hooks: Hooks, groundBase = 0, shaft?: THREE.MeshStandardMaterial) {
    this.ground = new Ground(groundBase);
    const S = (c: number, r: number, mt: number) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: mt });
    this.mats = {
      frame: S(0x2c3036, 0.55, 0.7), steelDoor: S(0x5a6068, 0.45, 0.7), rust: S(0x6b4430, 0.85, 0.35),
      wood: S(0x4a2f1c, 0.75, 0.05), brass: S(0xb8863b, 0.35, 0.85), hazard: S(0x6b6a60, 0.5, 0.6),
      hazard2: S(0xc9a222, 0.6, 0.2), grate: S(0x3d4248, 0.6, 0.75), shaft: shaft ?? S(0x3a3935, 0.95, 0.1),
      pipe: S(0x5a3f34, 0.6, 0.5), pipe2: S(0x46505a, 0.5, 0.6), paper: S(0xe6dcc0, 1, 0),
      water: new THREE.MeshStandardMaterial({ color: 0x1a2a2c, roughness: 0.05, metalness: 0.8 }),
      debris: S(0x55524a, 1, 0),
    };
  }

  add(o: THREE.Object3D) { this.hooks.scene.add(o); }
  col(b: Box) { this.hooks.COL.push(b); }

  /* ---- interactions ---- */
  interact(i: Interact) {
    if (this.hooks.addInteract) this.hooks.addInteract(i);
    else this.own.push(i);
  }
  /** for pages without an Engine: nearest kit interactable (or null) */
  proximity(p: THREE.Vector3): Interact | null {
    let best: Interact | null = null, bd = Infinity;
    for (const it of this.own) {
      if (it.enabled && !it.enabled()) continue;
      const d = Math.hypot(p.x - it.x, p.z - it.z);
      if (d < it.r && d < bd && it.label()) { bd = d; best = it; }
    }
    this.near = best;
    return best;
  }
  use() { this.near?.onE(); }

  /* ---- geometry ---- */
  /** solid box between two corners; collide = add a 2D collider */
  box(x1: number, z1: number, x2: number, z2: number, y0: number, y1: number, mat: THREE.MeshStandardMaterial, collide = false) {
    const sx = Math.abs(x2 - x1), sz = Math.abs(z2 - z1), sy = y1 - y0;
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), tiled(mat, Math.max(sx, sz), sy));
    m.position.set((x1 + x2) / 2, (y0 + y1) / 2, (z1 + z2) / 2);
    m.receiveShadow = true;
    this.add(m);
    if (collide) this.col({ minX: Math.min(x1, x2), maxX: Math.max(x1, x2), minZ: Math.min(z1, z2), maxZ: Math.max(z1, z2) });
    return m;
  }
  wall(x1: number, z1: number, x2: number, z2: number, y0: number, y1: number, mat: THREE.MeshStandardMaterial) {
    return this.box(x1, z1, x2, z2, y0, y1, mat, true);
  }
  /** floor slab whose TOP is at y; also registers walkable ground */
  floor(x1: number, z1: number, x2: number, z2: number, y: number, mat: THREE.MeshStandardMaterial, walk = true) {
    const m = this.box(x1, z1, x2, z2, y - 0.25, y, mat);
    if (walk) this.ground.flat({ minX: Math.min(x1, x2), maxX: Math.max(x1, x2), minZ: Math.min(z1, z2), maxZ: Math.max(z1, z2) }, y);
    return m;
  }
  ceiling(x1: number, z1: number, x2: number, z2: number, y: number, mat: THREE.MeshStandardMaterial) {
    return this.box(x1, z1, x2, z2, y, y + 0.25, mat);
  }
  /** a straight flight of steps from (y0 at `from`) to (y1 at `to`) along axis */
  stairs(x1: number, z1: number, x2: number, z2: number, axis: 'x' | 'z', from: number, to: number, y0: number, y1: number, mat: THREE.MeshStandardMaterial, nosing?: THREE.MeshStandardMaterial) {
    const b = { minX: Math.min(x1, x2), maxX: Math.max(x1, x2), minZ: Math.min(z1, z2), maxZ: Math.max(z1, z2) };
    this.ground.ramp(b, axis, from, to, y0, y1);
    const run = Math.abs(to - from), rise = y1 - y0;
    const n = Math.max(2, Math.round(Math.abs(rise) / 0.19));
    const step = run / n, dir = Math.sign(to - from);
    const lowY = Math.min(y0, y1) - 0.3;
    for (let i = 0; i < n; i++) {
      const a = from + dir * step * i, c = from + dir * step * (i + 1);
      const yy = y0 + rise * ((i + 0.5) / n);            // the ramp crosses each tread mid-way
      if (axis === 'z') this.box(b.minX, a, b.maxX, c, lowY, yy, mat);
      else this.box(a, b.minZ, c, b.maxZ, lowY, yy, mat);
      if (nosing) {
        const e = rise >= 0 ? a : c;
        const nm = axis === 'z'
          ? new THREE.Mesh(new THREE.BoxGeometry(b.maxX - b.minX, 0.03, 0.06), nosing)
          : new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, b.maxZ - b.minZ), nosing);
        if (axis === 'z') nm.position.set((b.minX + b.maxX) / 2, yy + 0.012, e);
        else nm.position.set(e, yy + 0.012, (b.minZ + b.maxZ) / 2);
        this.add(nm);
      }
    }
  }
  /** a sloped grating ramp (catwalk) with handrails */
  catwalk(x1: number, z1: number, x2: number, z2: number, axis: 'x' | 'z', from: number, to: number, y0: number, y1: number) {
    const b = { minX: Math.min(x1, x2), maxX: Math.max(x1, x2), minZ: Math.min(z1, z2), maxZ: Math.max(z1, z2) };
    this.ground.ramp(b, axis, from, to, y0, y1);
    const len = Math.abs(to - from), rise = y1 - y0, ang = Math.atan2(rise, len);
    const L = Math.hypot(len, rise);
    const wdt = axis === 'z' ? b.maxX - b.minX : b.maxZ - b.minZ;
    const g = new THREE.Group();
    const deck = new THREE.Mesh(new THREE.BoxGeometry(wdt, 0.06, L), this.mats.grate); g.add(deck);
    for (let i = -L / 2; i < L / 2; i += 0.3) { const slat = new THREE.Mesh(new THREE.BoxGeometry(wdt, 0.02, 0.03), this.mats.frame); slat.position.set(0, 0.04, i); g.add(slat); }
    for (const s of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, L), this.mats.hazard2); rail.position.set(s * (wdt / 2 - 0.05), 1.0, 0); g.add(rail);
      for (let i = -L / 2; i <= L / 2; i += 1.2) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.0, 0.04), this.mats.frame); post.position.set(s * (wdt / 2 - 0.05), 0.5, i); g.add(post); }
    }
    const dir = Math.sign(to - from);
    g.position.set((b.minX + b.maxX) / 2, (y0 + y1) / 2 - 0.03, (b.minZ + b.maxZ) / 2);
    if (axis === 'z') g.rotation.x = -ang * dir;
    else { g.rotation.y = Math.PI / 2; g.rotation.x = -ang * dir; }
    g.rotation.order = 'YXZ';
    this.add(g);
  }

  /* ---- dressing ---- */
  lamp(x: number, y: number, z: number, o: { color?: number; intensity?: number; dist?: number; flicker?: number; kind?: 'tube' | 'cage' | 'lantern' | 'bulb'; ry?: number; light?: boolean } = {}) {
    const color = o.color ?? 0xdfe9f4, kind = o.kind ?? 'tube';
    const m = new THREE.MeshStandardMaterial({ color: 0xf0f0f0, emissive: color, emissiveIntensity: kind === 'tube' ? 2.2 : 2.4 });
    let fix: THREE.Mesh;
    if (kind === 'tube') { fix = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.07, 0.22), m); fix.rotation.y = o.ry ?? 0; }
    else if (kind === 'lantern') {
      fix = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.3, 0.18), m);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.14, 4), this.mats.frame); cap.position.set(x, y + 0.22, z); cap.rotation.y = Math.PI / 4; this.add(cap);
    } else {
      fix = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), m);
      if (kind === 'cage') { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.22, 6, 1, true), this.mats.frame); c.position.set(x, y, z); this.add(c); }
    }
    fix.position.set(x, y, z); this.add(fix);
    // fixtures with light:false glow but cast nothing (keeps the per-page light count sane)
    const l = new THREE.PointLight(color, o.light === false ? 0 : (o.intensity ?? 1.6) * (this.hooks.lightScale ?? 1), o.dist ?? 9, 1.6);
    l.position.set(x, y - 0.25, z);
    if (o.light !== false) this.add(l);
    this.flick.push({ l, m, base: l.intensity, mb: m.emissiveIntensity, seed: rf(0, 100), amt: o.flicker ?? 0 });
    return l;
  }
  pipe(a: THREE.Vector3, b: THREE.Vector3, r = 0.08, mat = this.mats.pipe) {
    const len = a.distanceTo(b);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10), mat);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    this.add(m);
    // flanges
    for (const p of [a, b]) { const f = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.5, r * 1.5, 0.06, 10), mat); f.position.copy(p); f.quaternion.copy(m.quaternion); this.add(f); }
    return m;
  }
  /** painted / enamel sign. lines[0] is the headline. */
  sign(x: number, y: number, z: number, ry: number, w: number, h: number, lines: string[], style: 'warn' | 'info' | 'danger' | 'chalk' = 'info') {
    const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w);
    const g = c.getContext('2d')!;
    const bg = style === 'warn' ? '#c9a222' : style === 'danger' ? '#7a1610' : style === 'chalk' ? 'rgba(0,0,0,0)' : '#14202a';
    const fg = style === 'warn' ? '#141414' : style === 'chalk' ? 'rgba(235,235,225,0.85)' : '#eef2f4';
    if (style !== 'chalk') { g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(10, 10, c.width - 20, c.height - 20); }
    if (style === 'warn') { g.fillStyle = '#141414'; for (let i = -c.height; i < c.width; i += 56) { g.beginPath(); g.moveTo(i, c.height); g.lineTo(i + 28, c.height); g.lineTo(i + 28 + 22, c.height - 22); g.lineTo(i + 22, c.height - 22); g.fill(); } }
    g.fillStyle = fg; g.textAlign = 'center';
    const n = lines.length;
    lines.forEach((ln, i) => {
      const big = i === 0;
      const size = big ? Math.min(64, c.height / (n + 0.8) * 0.95) : Math.min(34, c.height / (n + 1.2) * 0.6);
      g.font = `${style === 'chalk' ? 'italic ' : ''}bold ${size}px ${style === 'chalk' ? 'Georgia, serif' : 'sans-serif'}`;
      g.fillText(ln, c.width / 2, (c.height / (n + 1)) * (i + 1) + size * 0.35);
    });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, transparent: style === 'chalk', roughness: 0.8, emissive: 0x222222, emissiveIntensity: 0.25 }));
    m.position.set(x, y, z); m.rotation.y = ry; this.add(m);
    return m;
  }
  /** a readable paper clue lying on a surface */
  note(x: number, y: number, z: number, title: string, text: string, kind: 'document' | 'clue' = 'document', onRead?: () => void) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.01, 0.4), new THREE.MeshStandardMaterial({ color: 0xe8dfc4, emissive: 0x3a3424, emissiveIntensity: 0.35, roughness: 1 }));
    m.position.set(x, y + 0.006, z); m.rotation.y = rf(-0.5, 0.5); this.add(m);
    let read = false;
    this.interact({
      x, z, r: 1.7,
      label: () => (read ? `[E]  Re-read: ${title}` : `[E]  Read: ${title}`),
      onE: () => {
        read = true; Snd.paper(); say(`${title.toUpperCase()}\n\n${text}`, 7000);
        Journal.add(kind, 'note:' + title, this.hooks.record ?? 0, title, text);
        onRead?.();
      },
    });
    return m;
  }
  /** a battered field recorder — plays an audio log (subtitled) and files it */
  recorder(x: number, y: number, z: number, id: string, title: string, lines: string[], onPlay?: () => void) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rf(-0.6, 0.6);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.22), this.mats.frame); body.position.y = 0.06; g.add(body);
    for (const sx of [-0.08, 0.08]) {
      const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 14), this.mats.brass); reel.position.set(sx, 0.13, -0.01); g.add(reel);
    }
    const ledM = new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff3a2a, emissiveIntensity: 1.6 });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 5), ledM); led.position.set(0.13, 0.1, 0.11); g.add(led);
    this.add(g);
    let played = false;
    this.interact({
      x, z, r: 1.7,
      label: () => (played ? `[E]  Replay: ${title}` : `[E]  Play the recorder — ${title}`),
      onE: () => { played = true; ledM.emissive.setHex(0x2aff6a); playTape(id, this.hooks.record ?? 0, title, lines); onPlay?.(); },
    });
    return g;
  }
  debris(x: number, z: number, y: number, n: number, spread: number, mat?: THREE.MeshStandardMaterial) {
    const geo = new THREE.IcosahedronGeometry(1, 0);
    for (let i = 0; i < n; i++) {
      const s = rf(0.06, 0.24);
      const r = new THREE.Mesh(geo, mat ?? this.mats.debris);
      r.scale.set(s, s * rf(0.5, 1), s); r.position.set(x + rf(-spread, spread), y + s * 0.4, z + rf(-spread, spread));
      r.rotation.set(rf(0, 6), rf(0, 6), rf(0, 6)); this.add(r);
    }
  }
  puddle(x: number, z: number, y: number, r: number) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 20), this.mats.water);
    m.rotation.x = -Math.PI / 2; m.scale.y = rf(0.5, 0.9); m.position.set(x, y + 0.012, z); this.add(m);
  }
  /** a ceiling leak: drop falls, ticks, repeats (audible when close) */
  drip(x: number, y: number, z: number, floor: number) {
    const drop = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 5), new THREE.MeshStandardMaterial({ color: 0xbfd8e0, roughness: 0.05, metalness: 0.5 }));
    drop.position.set(x, y, z); this.add(drop);
    this.puddle(x, z, floor, rf(0.35, 0.6));
    this.drips.push({ x, y, z, floor, drop, t: 0, next: rf(0.8, 2.6) });
  }
  /** a slow low-lying fog card (transparent → ignored by the 3rd-person camera) */
  fog(x: number, y: number, z: number, w: number, d: number, color = 0x9fb0b4, opacity = 0.16) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); this.add(m);
    this.wisps.push({ m, base: opacity, seed: rf(0, 10) });
  }
  /** an atmosphere zone: inside it the fog (and background) drift to these values */
  atmosphere(b: Box, color: number, density: number) {
    const fog = this.hooks.scene.fog;
    if (!(fog instanceof THREE.FogExp2)) return;
    if (!this.fogBase) {
      const bg = this.hooks.scene.background;
      this.fogBase = { color: fog.color.clone(), density: fog.density, bg: bg instanceof THREE.Color ? bg.clone() : null };
    }
    this.zones.push({ b, color: new THREE.Color(color), density });
  }
  door(o: DoorOpts) { const d = new Door(this, o); this.doors.push(d); return d; }
  lift(o: LiftOpts) { return new Lift(this, o); }

  /* ---- per-frame ---- */
  update(dt: number, t: number) {
    for (const f of this.flick) {
      if (!f.amt) continue;
      const n = Math.sin(t * 7.3 + f.seed) * Math.sin(t * 2.9 + f.seed * 1.7) + Math.sin(t * 31 + f.seed) * 0.3;
      const out = n > 1 - f.amt * 1.6 ? 0.08 : 1;
      f.l.intensity = f.base * out; f.m.emissiveIntensity = f.mb * out;
    }
    const p = this.hooks.player.position;
    for (const d of this.drips) {
      d.t += dt;
      if (d.t < d.next) { d.drop.position.y = d.y; d.drop.visible = d.t > d.next - 0.6; continue; }
      const fall = (d.t - d.next) * (d.t - d.next) * 4.9;
      d.drop.position.y = d.y - fall;
      if (d.drop.position.y <= d.floor) {
        const dist = Math.hypot(p.x - d.x, p.z - d.z, p.y - d.floor);
        if (dist < 9) Snd.drip(1 - dist / 9);
        d.t = 0; d.next = rf(1.2, 3.4); d.drop.position.y = d.y;
      }
    }
    for (const w of this.wisps) {
      (w.m.material as THREE.MeshBasicMaterial).opacity = w.base * (0.7 + 0.3 * Math.sin(t * 0.4 + w.seed));
      w.m.rotation.z += dt * 0.02;
    }
    for (const d of this.doors) d.update(dt);
    const fog = this.hooks.scene.fog;
    if (this.fogBase && fog instanceof THREE.FogExp2) {
      const z = this.zones.find((q) => p.x >= q.b.minX && p.x <= q.b.maxX && p.z >= q.b.minZ && p.z <= q.b.maxZ);
      const k = 1 - Math.exp(-2.2 * dt);
      fog.color.lerp(z ? z.color : this.fogBase.color, k);
      fog.density += ((z ? z.density : this.fogBase.density) - fog.density) * k;
      const bg = this.hooks.scene.background;
      if (bg instanceof THREE.Color && this.fogBase.bg) bg.lerp(z ? z.color : this.fogBase.bg, k);
    }
    for (const l of this.lifts) {
      l.update(dt, t);
      // carry the rider even if the page's own movement is paused
      if (l.inside(p)) p.y = this.hooks.eye + l.car.position.y;
    }
  }
}
