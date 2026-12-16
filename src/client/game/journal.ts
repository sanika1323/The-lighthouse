/* ===========================================================================
 * THE CASE JOURNAL — Captain Daniel Hayes, missing twenty years.
 *
 * One investigation that survives every page change (sessionStorage): the
 * current objective, every piece of evidence and document recovered, the
 * audio logs heard, and the questions the case still has to answer. It is
 * also the bridge between records — Room 2 reads the ledger marks that Room 1
 * wrote here, Room 4 expects the name Room 3 exposed.
 *   J (or the journal button) opens it. It never pauses a puzzle by itself.
 * ==========================================================================*/
import { Snd } from './audio';

export type EntryKind = 'evidence' | 'document' | 'audio' | 'clue';
export type Entry = { id: string; kind: EntryKind; record: number; title: string; text: string };
export type Question = { id: string; q: string; a?: string };
type State = {
  v: 1;
  objective: string;
  records: boolean[];               // records 1..4 secured
  entries: Entry[];
  questions: Question[];
  facts: Record<string, unknown>;
};

const KEY = 'lp_journal';
const blank = (): State => ({ v: 1, objective: '', records: [false, false, false, false], entries: [], questions: [], facts: {} });

function load(): State {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (raw) { const s = JSON.parse(raw) as State; if (s && s.v === 1) return s; }
  } catch { /* storage blocked */ }
  return blank();
}
let S = load();
function save() { try { sessionStorage.setItem(KEY, JSON.stringify(S)); } catch { /* private mode */ } render(); }

/* ------------------------------------------------------------ toasts --- */
let toastBox: HTMLElement | null = null;
const queue: [string, string][] = [];
let pumping = false;
/** toasts are queued and shown one after another (max 3 on screen) */
function toast(kick: string, text: string) {
  queue.push([kick, text]);
  if (!pumping) pump();
}
function pump() {
  const next = queue.shift();
  if (!next) { pumping = false; return; }
  pumping = true;
  if (toastBox && toastBox.children.length >= 3) toastBox.firstElementChild?.remove();
  showToast(next[0], next[1]);
  window.setTimeout(pump, 900);
}
function showToast(kick: string, text: string) {
  if (!toastBox) {
    toastBox = document.createElement('div');
    toastBox.setAttribute('style', 'position:fixed;right:14px;top:58px;z-index:57;display:flex;flex-direction:column;gap:6px;align-items:flex-end;pointer-events:none;max-width:min(380px,80vw)');
    document.body.appendChild(toastBox);
  }
  const t = document.createElement('div');
  t.setAttribute('style', "background:rgba(14,11,7,.92);border:1px solid #6a5a3a;border-left:3px solid #e6c15a;color:#f0e2c2;padding:8px 12px;border-radius:8px;" +
    "font:14px/1.4 'EB Garamond',Georgia,serif;opacity:0;transform:translateX(12px);transition:opacity .35s,transform .35s");
  t.innerHTML = `<div style="font:600 10.5px ui-sans-serif,system-ui,sans-serif;letter-spacing:2px;color:#e6c15a">${kick}</div>${esc(text)}`;
  toastBox.appendChild(t);
  requestAnimationFrame(() => { t.style.opacity = '1'; t.style.transform = 'none'; });
  window.setTimeout(() => { t.style.opacity = '0'; window.setTimeout(() => t.remove(), 400); }, 4200);
}
const esc = (s: string) => s.replace(/[&<>]/g, (c) => (c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;'));

/* --------------------------------------------------------------- API --- */
const KIND_LABEL: Record<EntryKind, string> = { evidence: 'EVIDENCE', document: 'DOCUMENT', audio: 'AUDIO LOG', clue: 'CLUE' };
export const Journal = {
  /** add (or update) an entry; returns true if it was new */
  add(kind: EntryKind, id: string, record: number, title: string, text: string, quiet = false): boolean {
    const old = S.entries.find((e) => e.id === id);
    if (old) { old.text = text; old.title = title; save(); return false; }
    S.entries.push({ id, kind, record, title, text }); save();
    if (!quiet) { toast(`JOURNAL · ${KIND_LABEL[kind]}`, title); bump(); }
    return true;
  },
  has(id: string) { return S.entries.some((e) => e.id === id); },
  ask(id: string, q: string) {
    if (S.questions.some((x) => x.id === id)) return;
    S.questions.push({ id, q }); save();
    toast('JOURNAL · NEW QUESTION', q); bump();
  },
  answer(id: string, a: string) {
    const x = S.questions.find((y) => y.id === id);
    if (!x) { S.questions.push({ id, q: '', a }); save(); return; }
    if (x.a === a) return;
    x.a = a; save();
    toast('JOURNAL · QUESTION ANSWERED', x.q); bump();
  },
  objective(text: string, quiet = false) {
    if (S.objective === text) return;
    S.objective = text; save();
    if (!quiet) toast('OBJECTIVE', text);
  },
  secure(record: number) { if (!S.records[record - 1]) { S.records[record - 1] = true; save(); } },
  fact<T>(k: string): T | undefined { return S.facts[k] as T | undefined; },
  setFact(k: string, v: unknown) { S.facts[k] = v; save(); },
  reset() { S = blank(); save(); },
  /** create the J-button + overlay on this page */
  mount,
  open: () => openJ(),
};

/* ------------------------------------------------------- audio logs --- */
let tapeTimer: number | undefined;
/** play a recorded log as timed subtitles (and file it in the journal) */
export function playTape(id: string, record: number, title: string, lines: string[]) {
  const box = document.getElementById('lp-tape') ?? (() => {
    const b = document.createElement('div'); b.id = 'lp-tape';
    b.setAttribute('style', 'position:fixed;left:50%;bottom:24%;transform:translateX(-50%);z-index:9;width:min(620px,90vw);text-align:center;pointer-events:none;' +
      "background:rgba(6,8,10,.84);border:1px solid #3a4a52;border-radius:10px;padding:10px 18px;color:#dfe9ee;font:italic 17px/1.5 'EB Garamond',Georgia,serif;display:none");
    document.body.appendChild(b); return b;
  })();
  clearTimeout(tapeTimer);
  Snd.tapeStart();
  let i = 0;
  const next = () => {
    if (i >= lines.length) { box.style.display = 'none'; Snd.tapeStop(); return; }
    box.innerHTML = `<div style="font:600 10.5px ui-sans-serif,system-ui,sans-serif;letter-spacing:2px;color:#8fd0e0;font-style:normal;margin-bottom:4px">▶ ${esc(title)} · ${i + 1}/${lines.length}</div>${esc(lines[i]!)}`;
    box.style.display = 'block';
    const ms = Math.max(2600, lines[i]!.length * 55);
    i++;
    tapeTimer = window.setTimeout(next, ms);
  };
  next();
  Journal.add('audio', id, record, title, lines.join('\n'));
}

/* ---------------------------------------------------------- overlay --- */
let root: HTMLElement | null = null;
let btn: HTMLButtonElement | null = null;
const RECORD_NAMES = ['The Names', 'The Routes', 'The Evidence', 'The Final Message'];
function bump() { if (btn) { btn.style.borderColor = '#e6c15a'; window.setTimeout(() => { if (btn) btn.style.borderColor = ''; }, 1600); } }

function mount() {
  if (root) return;
  const st = document.createElement('style');
  st.textContent = `#jbtn{position:fixed;left:12px;bottom:52px;z-index:31;cursor:pointer;border:1px solid #5a4a30;background:rgba(10,8,6,.78);color:#e8d9b4;
      font:600 12.5px ui-sans-serif,system-ui,sans-serif;letter-spacing:.6px;padding:7px 12px;border-radius:999px;transition:border-color .4s}
    #jbtn kbd{font:inherit;opacity:.6;border:1px solid #5a4a30;border-radius:4px;padding:0 5px;margin-left:6px}
    #jwrap{position:fixed;inset:0;z-index:56;display:none;align-items:center;justify-content:center;background:rgba(4,4,6,.72);backdrop-filter:blur(2px)}
    #jpanel{width:min(820px,94vw);max-height:88vh;overflow:auto;background:#17120c;border:1px solid #4a3c26;border-radius:14px;padding:22px 26px;color:#e8dcc0;
      box-shadow:0 30px 80px rgba(0,0,0,.6);font:16px/1.55 'EB Garamond',Georgia,serif}
    #jpanel h2{font:600 22px 'Cinzel',Georgia,serif;letter-spacing:2px;margin:0 0 2px;color:#f4ead0}
    #jpanel .jk{font:600 11px ui-sans-serif,system-ui,sans-serif;letter-spacing:3px;color:#e6c15a;margin:16px 0 6px}
    #jpanel .jobj{background:#221a10;border:1px solid #5a4a30;border-radius:8px;padding:9px 12px;color:#ffe9c0}
    #jpanel .jrec{display:flex;gap:8px;flex-wrap:wrap}
    #jpanel .jrec span{flex:1;min-width:150px;border:1px solid #3a2f1e;border-radius:8px;padding:6px 10px;font-size:14px;color:#9a8c72}
    #jpanel .jrec span.ok{border-color:#6a8a4a;color:#cfe8b0}
    #jpanel .je{border-left:2px solid #4a3c26;padding:4px 0 6px 12px;margin:8px 0;white-space:pre-line}
    #jpanel .je b{color:#f4ead0} #jpanel .je i{display:block;font:600 10px ui-sans-serif,system-ui,sans-serif;letter-spacing:2px;color:#8a7c62;font-style:normal}
    #jpanel .jq{margin:6px 0} #jpanel .jq.done{color:#9a8c72} #jpanel .jq .a{display:block;color:#cfe8b0;margin-left:16px;font-style:italic}
    #jpanel .jclose{float:right;cursor:pointer;border:1px solid #5a4a30;background:#221a10;color:#e8d9b4;padding:6px 12px;border-radius:8px;font:600 12px ui-sans-serif,system-ui,sans-serif}
    #jpanel .empty{color:#7a6c52;font-style:italic}`;
  document.head.appendChild(st);
  btn = document.createElement('button'); btn.id = 'jbtn'; btn.type = 'button';
  btn.innerHTML = '\u{1F4D3} Case journal<kbd>J</kbd>';
  btn.addEventListener('mousedown', (e) => e.stopPropagation());
  btn.addEventListener('click', (e) => { e.stopPropagation(); openJ(); btn?.blur(); });
  document.body.appendChild(btn);
  root = document.createElement('div'); root.id = 'jwrap';
  root.innerHTML = '<div id="jpanel"></div>';
  root.addEventListener('mousedown', (e) => e.stopPropagation());
  root.addEventListener('click', (e) => { if (e.target === root) closeJ(); });
  document.body.appendChild(root);
  addEventListener('keydown', (e) => {
    const el = e.target as HTMLElement | null;
    if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
    if (e.code === 'KeyJ') { if (isOpen()) closeJ(); else openJ(); }
    else if (e.code === 'Escape' && isOpen()) closeJ();
  });
  render();
}
const isOpen = () => !!root && root.style.display === 'flex';
function openJ() {
  if (!root) return;
  try { document.exitPointerLock(); } catch { /* not locked */ }
  render(); root.style.display = 'flex'; Snd.paper();
}
function closeJ() {
  if (!root) return;
  root.style.display = 'none';
  // resume straight into play if nothing else (a puzzle card) is open
  const others = Array.from(document.querySelectorAll<HTMLElement>('.overlay')).filter((o) => o.id !== 'start' && getComputedStyle(o).display !== 'none');
  const start = document.getElementById('start');
  if (!others.length && start && getComputedStyle(start).display !== 'none') start.click();
}
function render() {
  if (!root) return;
  const p = root.querySelector('#jpanel');
  if (!p) return;
  const sec = (kinds: EntryKind[]) => {
    const list = S.entries.filter((e) => kinds.includes(e.kind));
    if (!list.length) return '<div class="empty">Nothing yet.</div>';
    return list.slice().reverse().map((e) => `<div class="je"><i>${KIND_LABEL[e.kind]} · RECORD ${e.record || '—'}${e.record ? ' · ' + RECORD_NAMES[e.record - 1] : ' · the pier'}</i><b>${esc(e.title)}</b>\n${esc(e.text)}</div>`).join('');
  };
  const open = S.questions.filter((q) => q.q && !q.a), done = S.questions.filter((q) => q.q && q.a);
  p.innerHTML = `<button class="jclose" type="button">Close · J</button>
    <h2>CASE FILE · DANIEL HAYES</h2>
    <div style="color:#9a8c72;font-size:14px">Captain, U.S. Coast Guard. Missing twenty years, presumed lost at sea.</div>
    <div class="jk">CURRENT OBJECTIVE</div><div class="jobj">${esc(S.objective || 'Follow the coordinates to the lighthouse.')}</div>
    <div class="jk">THE FOUR RECORDS</div><div class="jrec">${RECORD_NAMES.map((n, i) => `<span class="${S.records[i] ? 'ok' : ''}">${S.records[i] ? '✔' : '○'} Record ${i + 1} · ${n}</span>`).join('')}</div>
    <div class="jk">OPEN QUESTIONS</div>${open.length ? open.map((q) => `<div class="jq">? ${esc(q.q)}</div>`).join('') : '<div class="empty">None open.</div>'}
    <div class="jk">EVIDENCE</div>${sec(['evidence'])}
    <div class="jk">DOCUMENTS &amp; CLUES</div>${sec(['document', 'clue'])}
    <div class="jk">AUDIO LOGS</div>${sec(['audio'])}
    ${done.length ? `<div class="jk">ANSWERED</div>${done.map((q) => `<div class="jq done">✔ ${esc(q.q)}<span class="a">${esc(q.a!)}</span></div>`).join('')}` : ''}`;
  p.querySelector('.jclose')?.addEventListener('click', closeJ);
}
