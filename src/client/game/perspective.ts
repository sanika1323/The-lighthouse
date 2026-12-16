/* ===========================================================================
 * Switchable camera perspective — First-Person / Third-Person.
 *
 * The page's existing PerspectiveCamera stays THE PLAYER: PointerLockControls,
 * the drag-look fallback, WASD movement, AABB collision, proximity prompts and
 * every puzzle keep reading/writing it exactly as before. This module only
 * changes WHICH camera the frame is rendered through:
 *
 *   First-person  → the player camera itself (identical to the original game)
 *   Third-person  → a follow camera behind/above an animated character that is
 *                   driven by the player camera's actual motion each frame.
 *
 * The character lives on render layer 1, which the player camera does not see,
 * so it never appears in first-person and never blocks gameplay raycasts.
 * Toggle with the on-screen button or the V key; the choice persists across
 * records via localStorage.
 * ==========================================================================*/
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type ViewMode = 'first' | 'third';

export type PerspectiveOpts = {
  scene: THREE.Scene;
  player: THREE.PerspectiveCamera;
  /** player eye height above the floor they stand on */
  eye: number;
};

const CHAR_LAYER = 1;
const STORE_KEY = 'lp_view';
const MODEL_URL = 'models/character.glb';
const CHAR_HEIGHT = 1.78;
const CAM_DIST = 3.4;
const CAM_LIFT = 0.6;
const PIVOT_H = 1.55;         // follow pivot above the feet (shoulder line)
const CAM_PAD = 0.28;         // keep this far in front of whatever the camera ray hits
const MIN_DIST = 0.45;
const WALK_REF = 1.6, RUN_REF = 4.0;  // m/s the walk/run clips were authored for (approx.)

/* ---------------------------------------------------------------- rigs --- */
type Rig = {
  root: THREE.Object3D;
  /** speed in m/s on the ground plane */
  animate(dt: number, speed: number): void;
  interact(): void;
};

const lerpAngle = (a: number, b: number, k: number) => {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
};

function onLayer(o: THREE.Object3D) {
  o.traverse((c) => {
    c.layers.set(CHAR_LAYER);
    const m = c as THREE.Mesh;
    if (m.isMesh) { m.castShadow = true; m.frustumCulled = false; }
  });
}

/** Procedural keeper in a dark coat — used while the model loads and as the
 *  graceful fallback if it can't be loaded. Faces +Z. */
function proceduralRig(): Rig {
  const root = new THREE.Group();
  const coat = new THREE.MeshStandardMaterial({ color: 0x232a33, roughness: 0.85 });
  const trouser = new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.9 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xc9a07e, roughness: 0.7 });
  const boot = new THREE.MeshStandardMaterial({ color: 0x2a1c12, roughness: 0.6 });
  const scarf = new THREE.MeshStandardMaterial({ color: 0x7a2a22, roughness: 0.8 });

  const body = new THREE.Group(); root.add(body);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.5, 4, 10), coat);
  torso.position.y = 1.22; body.add(torso);
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.27, 0.32, 12), coat);
  skirt.position.y = 0.86; body.add(skirt);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.1, 10), scarf);
  neck.position.y = 1.56; body.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), skin);
  head.position.y = 1.7; body.add(head);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.14, 0.08, 14), coat);
  cap.position.set(0, 1.79, 0); body.add(cap);
  const brim = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.015, 0.1), coat);
  brim.position.set(0, 1.76, 0.12); body.add(brim);

  const limb = (r: number, len: number, mat: THREE.Material) => {
    const pivot = new THREE.Group();
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 8), mat);
    m.position.y = -(len / 2 + r); pivot.add(m);
    return pivot;
  };
  const legL = limb(0.085, 0.62, trouser), legR = limb(0.085, 0.62, trouser);
  legL.position.set(-0.11, 0.86, 0); legR.position.set(0.11, 0.86, 0);
  for (const l of [legL, legR]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.24), boot);
    b.position.set(0, -0.82, 0.04); l.add(b);
    body.add(l);
  }
  const armL = limb(0.06, 0.5, coat), armR = limb(0.06, 0.5, coat);
  armL.position.set(-0.29, 1.45, 0); armR.position.set(0.29, 1.45, 0);
  for (const a of [armL, armR]) {
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), skin);
    h.position.y = -0.68; a.add(h);
    body.add(a);
  }
  onLayer(root);

  let phase = 0, idleT = 0, useT = -1;
  return {
    root,
    animate(dt, speed) {
      const k = Math.min(1, speed / RUN_REF);
      phase += dt * (2.2 + speed * 2.3) * (speed > 0.15 ? 1 : 0);
      idleT += dt;
      const swing = Math.sin(phase) * (0.25 + 0.55 * k) * (speed > 0.15 ? 1 : 0);
      legL.rotation.x = swing; legR.rotation.x = -swing;
      armL.rotation.x = -swing * 0.8; armR.rotation.x = swing * 0.8;
      body.position.y = speed > 0.15 ? Math.abs(Math.cos(phase)) * 0.05 * (0.5 + k) : Math.sin(idleT * 1.6) * 0.006;
      body.rotation.x = 0.12 * k;                       // lean into a run
      armL.rotation.z = -0.06; armR.rotation.z = 0.06;
      if (useT >= 0) {
        useT += dt;
        const e = Math.sin(Math.min(1, useT / 0.7) * Math.PI);   // reach out and back
        armR.rotation.x = THREE.MathUtils.lerp(armR.rotation.x, -1.35, e);
        if (useT > 0.7) useT = -1;
      }
    },
    interact() { useT = 0; },
  };
}

/** glTF character with Idle / Walk / Run / Interact clips. */
async function gltfRig(url: string): Promise<Rig> {
  const gltf = await new GLTFLoader().loadAsync(url);
  const model = gltf.scene;
  // normalise to a human height with feet on y=0
  const box = new THREE.Box3().setFromObject(model);
  const h = box.max.y - box.min.y || 1;
  model.scale.setScalar(CHAR_HEIGHT / h);
  box.setFromObject(model);
  model.position.y -= box.min.y;
  const root = new THREE.Group();
  root.add(model);
  onLayer(root);

  const clips = gltf.animations;
  const find = (...res: RegExp[]) => {
    for (const re of res) { const c = clips.find((x) => re.test(x.name)); if (c) return c; }
    return undefined;
  };
  const idleC = find(/^idle$/i, /idle/i, /stand/i);
  const walkC = find(/^walk(ing)?$/i, /walk(?!.*jump)/i);
  const runC = find(/^run(ning)?$/i, /run/i, /jog/i) ?? walkC;
  const useC = find(/interact|use|press|pick/i, /punch/i, /wave/i, /yes/i);
  if (!idleC || !walkC) throw new Error('character model is missing Idle/Walk clips');

  const mixer = new THREE.AnimationMixer(model);
  const idle = mixer.clipAction(idleC), walk = mixer.clipAction(walkC), run = mixer.clipAction(runC!);
  for (const a of [idle, walk, run]) { a.play(); a.setEffectiveWeight(0); }
  idle.setEffectiveWeight(1);
  const use = useC ? mixer.clipAction(useC) : null;
  if (use) { use.setLoop(THREE.LoopOnce, 1); use.clampWhenFinished = false; }

  const w = { idle: 1, walk: 0, run: 0 };
  let useT = -1;
  const useDur = useC ? Math.min(useC.duration, 1.1) : 0;
  return {
    root,
    animate(dt, speed) {
      // target blend weights from the ACTUAL ground speed
      let ti = 0, tw = 0, tr = 0;
      if (speed < 0.2) ti = 1;
      else if (speed < 2.4) { tw = 1; }
      else if (speed < 3.2) { const k = (speed - 2.4) / 0.8; tw = 1 - k; tr = k; }
      else tr = 1;
      const k = 1 - Math.exp(-10 * dt);
      w.idle += (ti - w.idle) * k; w.walk += (tw - w.walk) * k; w.run += (tr - w.run) * k;
      let busy = 0;
      if (use && useT >= 0) {
        useT += dt;
        busy = Math.sin(Math.min(1, useT / useDur) * Math.PI) * 0.9 + 0.1;
        if (useT >= useDur) { useT = -1; busy = 0; use.stop(); }
      }
      use?.setEffectiveWeight(busy);
      const rest = 1 - busy * 0.85;
      idle.setEffectiveWeight(w.idle * rest);
      walk.setEffectiveWeight(w.walk * rest);
      run.setEffectiveWeight(w.run * rest);
      // keep feet planted: scale clip playback to the real speed
      walk.timeScale = THREE.MathUtils.clamp(speed / WALK_REF, 0.6, 1.8);
      run.timeScale = THREE.MathUtils.clamp(speed / RUN_REF, 0.6, 1.5);
      mixer.update(dt);
    },
    interact() {
      if (!use) return;
      useT = 0; use.reset(); use.play();
    },
  };
}

/* --------------------------------------------------------- perspective --- */
export class Perspective {
  mode: ViewMode = 'first';
  /** set true while a page drives the player camera for a cutscene */
  cinematic = false;
  readonly follow: THREE.PerspectiveCamera;

  private readonly scene: THREE.Scene;
  private readonly player: THREE.PerspectiveCamera;
  private readonly eye: number;
  private readonly holder = new THREE.Group();
  private rig: Rig;
  private btn: HTMLButtonElement;

  private prev = new THREE.Vector3();
  private hasPrev = false;
  private speed = 0;
  private facing = 0;
  private pivot = new THREE.Vector3();
  private dist = CAM_DIST;
  private snap = true;

  private ray = new THREE.Raycaster();
  private blockers: THREE.Object3D[] = [];
  private blockAge = 99;
  private look = new THREE.Vector3();
  private tmp = new THREE.Vector3();

  constructor(o: PerspectiveOpts) {
    this.scene = o.scene;
    this.player = o.player;
    this.eye = o.eye;
    this.follow = new THREE.PerspectiveCamera(o.player.fov, o.player.aspect, 0.05, o.player.far);
    this.follow.layers.enable(CHAR_LAYER);
    this.ray.layers.set(0);              // never collide the camera with the character

    this.rig = proceduralRig();
    this.holder.add(this.rig.root);
    this.holder.visible = false;
    this.scene.add(this.holder);
    gltfRig(MODEL_URL).then((r) => {
      this.holder.remove(this.rig.root);
      this.rig = r;
      this.holder.add(r.root);
    }).catch((e) => console.warn('[view] character model unavailable — using built-in keeper', e));

    try { if (localStorage.getItem(STORE_KEY) === 'third') this.mode = 'third'; } catch { /* storage blocked */ }
    this.btn = this.mountButton();
    this.syncButton();

    addEventListener('keydown', (e) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      if (e.code === 'KeyV' && !e.repeat) this.toggle();
      // play the reach/use animation whenever E actually triggers an interaction
      if (e.code === 'KeyE' && !e.repeat && this.promptShown()) this.rig.interact();
    });
    addEventListener('resize', () => { this.follow.aspect = innerWidth / innerHeight; this.follow.updateProjectionMatrix(); });
  }

  setMode(m: ViewMode) {
    this.mode = m;
    this.snap = true;
    try { localStorage.setItem(STORE_KEY, m); } catch { /* storage blocked */ }
    this.syncButton();
  }
  toggle() { this.setMode(this.mode === 'first' ? 'third' : 'first'); }

  private promptShown() {
    const p = document.getElementById('prompt');
    return !!p && p.style.display === 'block';
  }

  private mountButton() {
    const st = document.createElement('style');
    st.textContent = `#viewbtn{position:fixed;left:12px;bottom:12px;z-index:31;cursor:pointer;border:1px solid #5a4a30;
      background:rgba(10,8,6,.78);color:#e8d9b4;font:600 12.5px ui-sans-serif,system-ui,sans-serif;letter-spacing:.6px;
      padding:7px 12px;border-radius:999px;display:flex;gap:7px;align-items:center;user-select:none}
      #viewbtn:hover{background:rgba(32,24,14,.9)} #viewbtn kbd{font:inherit;opacity:.6;border:1px solid #5a4a30;border-radius:4px;padding:0 5px}`;
    document.head.appendChild(st);
    const b = document.createElement('button');
    b.id = 'viewbtn';
    b.type = 'button';
    b.title = 'Switch camera view (V)';
    b.addEventListener('click', (e) => { e.stopPropagation(); this.toggle(); b.blur(); });
    b.addEventListener('mousedown', (e) => e.stopPropagation());
    document.body.appendChild(b);
    return b;
  }
  private syncButton() {
    this.btn.innerHTML = (this.mode === 'first' ? '◉ First-person' : '♟ Third-person') + ' <kbd>V</kbd>';
  }

  private refreshBlockers() {
    const list: THREE.Object3D[] = [];
    this.scene.traverseVisible((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !o.layers.isEnabled(0) || (o as THREE.Points).isPoints || (o as THREE.Sprite).isSprite) return;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      // light shafts, glows, fog cards, water planes etc. must not shove the camera
      if (mats.some((x) => x.transparent || x.depthWrite === false)) return;
      const g = m.geometry;
      if (!g.boundingSphere) g.computeBoundingSphere();
      if (g.boundingSphere && g.boundingSphere.radius * m.scale.x > 2000) return;   // sky domes
      list.push(o);
    });
    this.blockers = list;
    this.blockAge = 0;
  }

  /** Call once per frame AFTER movement + page logic. Returns the camera to render with. */
  update(dt: number): THREE.Camera {
    const p = this.player.position;
    // ---- measure the player's real motion (drives facing + animation) ----
    if (this.hasPrev) {
      const dx = p.x - this.prev.x, dz = p.z - this.prev.z;
      const d = Math.hypot(dx, dz);
      if (d > 1.5) { this.speed = 0; this.snap = true; }          // teleport / cutscene jump
      else {
        const inst = dt > 0 ? d / dt : 0;
        this.speed += (inst - this.speed) * (1 - Math.exp(-14 * dt));
        if (d > 0.002) this.facing = lerpAngle(this.facing, Math.atan2(dx, dz), 1 - Math.exp(-12 * dt));
      }
    } else {
      this.player.getWorldDirection(this.look);
      this.facing = Math.atan2(this.look.x, this.look.z);
    }
    this.prev.copy(p); this.hasPrev = true;

    const third = this.mode === 'third' && !this.cinematic;
    this.holder.visible = third;
    if (!third) return this.player;

    // ---- character ----
    const feetY = p.y - this.eye;
    this.holder.position.set(p.x, feetY, p.z);
    this.holder.rotation.y = this.facing;
    this.rig.animate(dt, this.speed < 0.05 ? 0 : this.speed);

    // ---- follow camera: behind + above, smoothed, collision-aware ----
    this.player.getWorldDirection(this.look);
    const yaw = Math.atan2(this.look.x, this.look.z);
    const pitch = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(this.look.y, -1, 1)), -0.6, 0.55);
    const target = this.tmp.set(p.x, feetY + PIVOT_H, p.z);
    if (this.snap) { this.pivot.copy(target); this.dist = CAM_DIST; this.snap = false; }
    else this.pivot.lerp(target, 1 - Math.exp(-14 * dt));

    const back = new THREE.Vector3(
      -Math.cos(pitch) * Math.sin(yaw),
      -Math.sin(pitch) + CAM_LIFT / CAM_DIST,
      -Math.cos(pitch) * Math.cos(yaw),
    ).normalize();

    if ((this.blockAge += dt) > 0.5) this.refreshBlockers();
    this.ray.set(this.pivot, back);
    this.ray.far = CAM_DIST + CAM_PAD;
    const hits = this.ray.intersectObjects(this.blockers, false);
    const want = hits.length ? Math.max(MIN_DIST, hits[0]!.distance - CAM_PAD) : CAM_DIST;
    // pull in instantly (never see through walls), ease back out
    this.dist = want < this.dist ? want : this.dist + (want - this.dist) * (1 - Math.exp(-5 * dt));

    this.follow.position.copy(this.pivot).addScaledVector(back, this.dist);
    this.follow.quaternion.copy(this.player.quaternion);           // aim exactly where FP aims
    this.follow.fov = this.player.fov;
    this.follow.updateProjectionMatrix();
    this.holder.visible = this.dist > 0.7;                         // don't fill the lens with the back of a head
    return this.follow;
  }
}
