import * as THREE from 'three';
import { PointerLockControls } from 'three/examples/jsm/controls/PointerLockControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { VignetteShader } from 'three/examples/jsm/shaders/VignetteShader.js';
import { mountTimer } from './timer';
import { mountQuit } from './quit';
import { armFallback, type FallbackCtl } from './fallback';
import { Perspective } from './perspective';

/* ===========================================================================
 * Shared first-person engine for Rooms 2–4 of The Lighthouse Protocol.
 * Handles renderer/camera/post-processing, WASD+arrow movement with AABB
 * collision, pointer-lock wiring against the page's #start/#crosshair/#prompt
 * /#banner elements, proximity interactables (press E), and a paused state for
 * overlays. Room 1 (surface.ts / main.ts) is intentionally left untouched.
 * ==========================================================================*/

export interface Box { minX: number; maxX: number; minZ: number; maxZ: number }
export interface Interactable {
  x: number; z: number; r: number;
  label: () => string | null;   // return null to hide the prompt
  onE: () => void;
  enabled?: () => boolean;
}
export interface EngineOpts {
  background: number;
  fogDensity?: number;
  fogColor?: number;
  spawn: [number, number];
  eye?: number;
  exposure?: number;
  bloom?: [number, number, number]; // strength, radius, threshold
  hemi?: [number, number, number];   // sky, ground, intensity
  ambient?: [number, number];        // color, intensity
}

const $ = (id: string) => document.getElementById(id)!;

export class Engine {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly composer: EffectComposer;
  readonly controls: PointerLockControls;
  /** first-/third-person view switch (render-only; gameplay always uses `camera`) */
  readonly view: Perspective;
  private readonly renderPass: RenderPass;
  private fb!: FallbackCtl;
  readonly clock = new THREE.Clock();
  readonly COL: Box[] = [];
  readonly PR = 0.4;
  readonly eye: number;
  paused = false;
  /** floor height under the player (stairs, ramps, lift cars) — default flat */
  groundAt: (x: number, z: number) => number = () => 0;

  private keys: Record<string, boolean> = {};
  private interacts: Interactable[] = [];
  private near: Interactable | null = null;
  private fwd = new THREE.Vector3();
  private rt = new THREE.Vector3();
  private readonly UP = new THREE.Vector3(0, 1, 0);
  private bannerTimer: number | undefined;
  private lockPending = false;
  private update: (dt: number, t: number) => void = () => {};

  constructor(o: EngineOpts) {
    this.eye = o.eye ?? 1.65;
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(innerWidth, innerHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = o.exposure ?? 1.4;
    renderer.debug.checkShaderErrors = false;
    $('app').appendChild(renderer.domElement);
    this.renderer = renderer;

    this.scene.background = new THREE.Color(o.background);
    if (o.fogDensity) this.scene.fog = new THREE.FogExp2(o.fogColor ?? o.background, o.fogDensity);

    this.camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 400);
    this.camera.position.set(o.spawn[0], this.eye, o.spawn[1]);
    this.controls = new PointerLockControls(this.camera, renderer.domElement);
    this.view = new Perspective({ scene: this.scene, player: this.camera, eye: this.eye });
    // drag-look fallback for hosts that deny pointer lock (e.g. sandboxed iframes)
    this.fb = armFallback({
      camera: this.camera,
      dom: renderer.domElement,
      onEnter: () => { $('start').style.display = 'none'; $('crosshair').style.display = 'block'; },
      onExit: () => {
        if (!this.paused) $('start').style.display = 'flex';
        $('crosshair').style.display = 'none';
        $('prompt').style.display = 'none';
      },
    });

    const composer = new EffectComposer(renderer);
    composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    composer.setSize(innerWidth, innerHeight);
    this.renderPass = new RenderPass(this.scene, this.camera);
    composer.addPass(this.renderPass);
    const b = o.bloom ?? [0.3, 0.4, 0.85];
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), b[0], b[1], b[2]));
    const vig = new ShaderPass(VignetteShader);
    vig.uniforms['offset']!.value = 0.95;
    vig.uniforms['darkness']!.value = 0.62;
    composer.addPass(vig);
    composer.addPass(new OutputPass());
    this.composer = composer;

    const h = o.hemi ?? [0xdfe6f2, 0x40454d, 1.1];
    this.scene.add(new THREE.HemisphereLight(h[0], h[1], h[2]));
    const a = o.ambient ?? [0x9098a6, 0.7];
    this.scene.add(new THREE.AmbientLight(a[0], a[1]));

    this.wireInput();
    this.wireLock();
    mountTimer();
    mountQuit();
    addEventListener('resize', () => {
      renderer.setSize(innerWidth, innerHeight);
      composer.setSize(innerWidth, innerHeight);
      this.camera.aspect = innerWidth / innerHeight;
      this.camera.updateProjectionMatrix();
    });
  }

  /* ---- world helpers ---- */
  addCollider(b: Box) { this.COL.push(b); }
  hit(x: number, z: number) {
    const r = this.PR;
    return this.COL.some((c) => x + r > c.minX && x - r < c.maxX && z + r > c.minZ && z - r < c.maxZ);
  }
  addInteract(i: Interactable) { this.interacts.push(i); }

  setPaused(p: boolean) {
    this.paused = p;
    if (p) { this.controls.unlock(); }
    if (!p && !this.controls.isLocked) this.controls.lock();
  }

  banner(text: string, ms = 2600) {
    const b = $('banner');
    b.textContent = text;
    b.style.display = 'block';
    clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => (b.style.display = 'none'), ms);
  }

  /* ---- input + pointer lock ---- */
  private wireInput() {
    const MOVE = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
    addEventListener('keydown', (e) => {
      // Don't hijack keys while the player is typing in an overlay field
      // (e.g. the Wordle guess box) — otherwise W/A/S/D/E get swallowed.
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      this.keys[e.code] = true;
      if (MOVE.has(e.code)) e.preventDefault();
      if (e.code === 'KeyE' && !this.paused && this.near && (this.near.enabled?.() ?? true)) this.near.onE();
    });
    addEventListener('keyup', (e) => { this.keys[e.code] = false; });
    addEventListener('blur', () => { for (const k of Object.keys(this.keys)) this.keys[k] = false; });
  }

  private requestLock = () => {
    if (this.fb.state.active) { this.fb.enter(); return; }   // pointer lock is denied here
    if (this.lockPending || this.controls.isLocked) return;
    this.lockPending = true;
    try { this.controls.lock(); } catch { this.lockPending = false; }
  };

  private wireLock() {
    $('start').addEventListener('click', this.requestLock);
    this.controls.addEventListener('lock', () => {
      this.lockPending = false;
      $('start').style.display = 'none';
      $('crosshair').style.display = 'block';
    });
    this.controls.addEventListener('unlock', () => {
      this.lockPending = false;
      if (!this.paused) $('start').style.display = 'flex';
      $('crosshair').style.display = 'none';
      $('prompt').style.display = 'none';
    });
    document.addEventListener('pointerlockerror', () => {
      this.lockPending = false;
      console.error('[pointer lock] request DENIED by the browser — switching to drag-look mode.');
      // the click that failed is still a valid gesture: enter fallback right away
      if (this.fb.state.active && !this.paused) this.fb.enter();
    });
  }

  private proximity() {
    const p = this.camera.position;
    let best: Interactable | null = null;
    let bd = Infinity;
    for (const it of this.interacts) {
      if (it.enabled && !it.enabled()) continue;
      const d = Math.hypot(p.x - it.x, p.z - it.z);
      if (d < it.r && d < bd) { bd = d; best = it; }
    }
    this.near = best;
    const el = $('prompt');
    const text = best && !this.paused ? best.label() : null;
    if (text) { el.style.display = 'block'; el.textContent = text; }
    else el.style.display = 'none';
  }

  /* ---- main loop ---- */
  run(update: (dt: number, t: number) => void) {
    this.update = update;
    const step = () => {
      const dt = Math.min(0.05, this.clock.getDelta());
      const t = this.clock.getElapsedTime();
      if ((this.controls.isLocked || this.fb.state.playing) && !this.paused) {
        const f = (this.keys['KeyW'] || this.keys['ArrowUp'] ? 1 : 0) - (this.keys['KeyS'] || this.keys['ArrowDown'] ? 1 : 0);
        const s = (this.keys['KeyD'] || this.keys['ArrowRight'] ? 1 : 0) - (this.keys['KeyA'] || this.keys['ArrowLeft'] ? 1 : 0);
        if (f || s) {
          this.camera.getWorldDirection(this.fwd); this.fwd.y = 0; this.fwd.normalize();
          this.rt.crossVectors(this.fwd, this.UP).normalize();
          const mx = this.fwd.x * f + this.rt.x * s, mz = this.fwd.z * f + this.rt.z * s;
          const l = Math.hypot(mx, mz) || 1, sp = 4.0 * dt;
          const nx = this.camera.position.x + (mx / l) * sp, nz = this.camera.position.z + (mz / l) * sp;
          if (!this.hit(nx, this.camera.position.z)) this.camera.position.x = nx;
          if (!this.hit(this.camera.position.x, nz)) this.camera.position.z = nz;
        }
        this.camera.position.y = this.eye + this.groundAt(this.camera.position.x, this.camera.position.z);
      }
      this.proximity();
      this.update(dt, t);
      this.renderPass.camera = this.view.update(dt);
      this.composer.render(dt);
      requestAnimationFrame(step);
    };
    step();
  }
}

/* ---- tiny shared progress store (carries fragments between room pages) ---- */
export const Progress = {
  key: 'lp_progress',
  get(): Record<string, number> {
    try { return JSON.parse(sessionStorage.getItem(this.key) || '{}'); } catch { return {}; }
  },
  set(k: string, v: number) {
    const p = this.get(); p[k] = v;
    try { sessionStorage.setItem(this.key, JSON.stringify(p)); } catch { /* private mode */ }
  },
};
