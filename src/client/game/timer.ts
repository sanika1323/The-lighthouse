/* ===========================================================================
 * Global game timer — ONE clock from the moment the run starts on the pier to
 * the final choice beneath the light. The start timestamp survives every page
 * change three ways (sessionStorage, a ?t0= URL param carried by room links,
 * and a localStorage mirror), so the HUD never resets between records.
 * ==========================================================================*/
const KEY = 'lp_start';
export const LIMIT_MS = 10 * 60 * 1000;   // overall soft limit: 10 minutes

function readStored(): number {
  try {
    const s = Number(sessionStorage.getItem(KEY) || 0);
    if (s > 0) return s;
  } catch { /* private mode */ }
  const u = new URLSearchParams(window.location.search).get('t0');
  const n = Number(u);
  if (Number.isFinite(n) && n > 0 && n <= Date.now()) return n;
  try {
    const l = Number(localStorage.getItem(KEY) || 0);
    if (l > 0) return l;
  } catch { /* ignore */ }
  return 0;
}
function persist(s: number): void {
  try { sessionStorage.setItem(KEY, String(s)); } catch { /* ignore */ }
  try { localStorage.setItem(KEY, String(s)); } catch { /* ignore */ }
}

/** the run's start timestamp — seeds one (and persists it) if none exists */
export function timerStart(): number {
  let s = readStored();
  if (!s) s = Date.now();
  persist(s);
  return s;
}
/** arm the clock; `fresh` restarts it (a brand-new run from the pier) */
export function startTimer(fresh = false): void {
  if (fresh) persist(Date.now());
  else timerStart();
}
export function clearTimer(): void {
  try { sessionStorage.removeItem(KEY); } catch { /* ignore */ }
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}
export function elapsedMs(): number { return Date.now() - timerStart(); }
export function overLimit(): boolean { return elapsedMs() > LIMIT_MS; }
export function fmt(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

let intervalId = 0;
let frozen = false;
export function mountTimer(): void {
  if (document.getElementById('gametimer')) return;
  const el = document.createElement('div');
  el.id = 'gametimer';
  Object.assign(el.style, {
    position: 'fixed', top: '10px', right: '12px', zIndex: '30',
    font: '600 15px ui-monospace, monospace', letterSpacing: '1px',
    color: '#ffd27a', background: 'rgba(8,10,14,.72)',
    border: '1px solid #6a5a3a', borderRadius: '8px', padding: '6px 12px',
  } as CSSStyleDeclaration);
  document.body.appendChild(el);
  const tick = () => {
    if (frozen) return;
    const e = elapsedMs();
    el.textContent = '⏱ ' + fmt(e);
    el.style.color = e > LIMIT_MS ? '#ff8a8a' : '#ffd27a';
  };
  tick();
  intervalId = window.setInterval(tick, 1000);
}
/** stop the HUD at the final time (called when an ending begins) */
export function freezeTimer(finalMs?: number): void {
  frozen = true;
  if (intervalId) window.clearInterval(intervalId);
  const el = document.getElementById('gametimer');
  if (el) { el.textContent = '⏱ ' + fmt(finalMs ?? elapsedMs()); el.style.color = '#8fe3b0'; }
}
