/* ===========================================================================
 * Drag-look fallback — for environments that DENY pointer lock (embedded
 * webviews such as Reddit posts, sandboxed iframes, some kiosk browsers).
 *
 * Arm it once per page. The moment any pointer-lock request errors, the page
 * flips into drag-look mode: the start overlay works exactly as before, but
 * the player HOLDS the left mouse button and drags to look around, with the
 * cursor staying visible. Movement stays on WASD/arrows. Esc steps back out.
 * ==========================================================================*/
import * as THREE from 'three';

export interface FallbackHooks {
  camera: THREE.PerspectiveCamera;
  dom: HTMLElement;              // the renderer canvas
  onEnter: () => void;           // mimic the 'lock' UI (hide start, show crosshair)
  onExit: () => void;            // mimic the 'unlock' UI
}
export interface FallbackCtl {
  state: { active: boolean; playing: boolean };
  /** begin playing in drag-look mode (call from the start-overlay click) */
  enter: () => boolean;
  exit: () => void;
}

let toastShown = false;
function toast(msg: string): void {
  if (toastShown) return;
  toastShown = true;
  const el = document.createElement('div');
  Object.assign(el.style, {
    position: 'fixed', left: '50%', bottom: '7%', transform: 'translateX(-50%)',
    zIndex: '57', maxWidth: '92vw', textAlign: 'center',
    background: 'rgba(10,12,16,.92)', border: '1px solid #6a5a3a', color: '#ffe9c0',
    padding: '10px 18px', borderRadius: '10px',
    font: '600 14px ui-sans-serif,system-ui,sans-serif', letterSpacing: '.4px',
  } as CSSStyleDeclaration);
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 5200);
}

export function armFallback(h: FallbackHooks): FallbackCtl {
  const state = { active: false, playing: false };
  let dragging = false;
  const eul = new THREE.Euler(0, 0, 0, 'YXZ');
  let yaw = 0, pitch = 0;

  const syncFromCamera = () => {
    eul.setFromQuaternion(h.camera.quaternion);
    yaw = eul.y; pitch = eul.x;
  };
  const apply = () => {
    eul.set(pitch, yaw, 0, 'YXZ');
    h.camera.quaternion.setFromEuler(eul);
  };

  document.addEventListener('pointerlockerror', () => {
    if (!state.active) {
      state.active = true;
      console.warn('[look] pointer lock unavailable here — drag-look fallback armed');
    }
  });

  h.dom.addEventListener('mousedown', (e) => {
    if (!state.active || !state.playing) return;
    dragging = true;
    e.preventDefault();
  });
  addEventListener('mouseup', () => { dragging = false; });
  addEventListener('blur', () => { dragging = false; });
  addEventListener('mousemove', (e) => {
    if (!state.active || !state.playing || !dragging) return;
    yaw -= e.movementX * 0.0028;
    pitch -= e.movementY * 0.0028;
    pitch = Math.max(-1.45, Math.min(1.45, pitch));
    apply();
  });
  addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && state.active && state.playing) {
      state.playing = false;
      dragging = false;
      h.onExit();
    }
  });

  return {
    state,
    enter() {
      if (!state.active) return false;
      state.playing = true;
      syncFromCamera();
      h.onEnter();
      toast('Embedded mode — HOLD the left mouse button and drag to look around. WASD to move, E to interact.');
      return true;
    },
    exit() {
      state.playing = false;
      dragging = false;
      h.onExit();
    },
  };
}
