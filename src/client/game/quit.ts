/* ===========================================================================
 * Universal QUIT control — a small ⏻ button (top-left) plus a confirm dialog,
 * self-injected on every page so the player can abandon the run at ANY moment.
 * Also bound to the Q key (press Esc first if the mouse is pointer-locked).
 * Quitting clears the run's progress and the clock, then returns to the pier.
 * ==========================================================================*/
import { clearTimer } from './timer';

export function mountQuit(): void {
  if (document.getElementById('quitbtn')) return;

  const style = document.createElement('style');
  style.textContent = `
    #quitbtn{position:fixed;top:10px;left:12px;z-index:58;cursor:pointer;border:1px solid #5a4a30;background:rgba(10,8,6,.78);
      color:#c9bfa8;padding:7px 14px;border-radius:8px;font:600 13px ui-sans-serif,system-ui,sans-serif;letter-spacing:1px}
    #quitbtn:hover{background:#241c10;color:#f0e2c2;border-color:#8a6a3a}
    #quitwrap{position:fixed;inset:0;z-index:59;display:none;align-items:center;justify-content:center;
      background:rgba(4,5,8,.84);backdrop-filter:blur(3px)}
    #quitwrap .qpanel{max-width:470px;width:90%;background:#14100a;border:1px solid #3a2f1e;border-radius:14px;
      padding:26px 30px;text-align:center;color:#d8d0bd;box-shadow:0 24px 70px rgba(0,0,0,.6);
      font-family:ui-sans-serif,system-ui,sans-serif}
    #quitwrap .qk{color:#e6c15a;font-size:12px;letter-spacing:3px;margin-bottom:8px}
    #quitwrap h3{font-family:Georgia,serif;font-size:25px;color:#f4ead0;margin:0 0 8px}
    #quitwrap p{font-size:15px;line-height:1.6;margin:6px 0 16px;color:#c3b9a2}
    #quitwrap button{cursor:pointer;border-radius:8px;padding:11px 18px;font-size:14px;margin:0 5px;border:1px solid #6a5a3a}
    #quitstay{background:#1b1712;color:#f0e2c2} #quitstay:hover{background:#2a2419}
    #quitgo{background:#2e1710;border-color:#7a3a2a;color:#ffc4a8} #quitgo:hover{background:#3a1c14}`;
  document.head.appendChild(style);

  const btn = document.createElement('button');
  btn.id = 'quitbtn'; btn.type = 'button'; btn.textContent = '⏻ QUIT';
  btn.title = 'Abandon the run (Q — press Esc first to free the mouse)';
  const wrap = document.createElement('div');
  wrap.id = 'quitwrap';
  wrap.innerHTML = `<div class="qpanel"><div class="qk">ABANDON THE DESCENT</div><h3>Leave the lighthouse?</h3>
    <p>Your run ends here — the clock and every recovered record reset.<br>The truth stays buried a little longer.</p>
    <button id="quitgo" type="button">Quit to the title</button><button id="quitstay" type="button">Keep playing</button></div>`;
  document.body.appendChild(btn);
  document.body.appendChild(wrap);

  const open = () => { try { document.exitPointerLock(); } catch { /* not locked */ } wrap.style.display = 'flex'; };
  const close = () => { wrap.style.display = 'none'; };
  btn.addEventListener('click', open);
  wrap.querySelector('#quitstay')!.addEventListener('click', close);
  wrap.querySelector('#quitgo')!.addEventListener('click', () => {
    try { sessionStorage.removeItem('lp_progress'); sessionStorage.removeItem('lp_journal'); } catch { /* ignore */ }
    clearTimer();
    window.location.href = 'index.html';
  });
  addEventListener('keydown', (e) => {
    const el = e.target as HTMLElement | null;
    if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
    if (e.code === 'KeyQ') { wrap.style.display === 'flex' ? close() : open(); }
  });

  // touch devices can't play a keyboard-and-mouse game — say so up front
  try {
    if (window.matchMedia('(pointer: coarse)').matches && !document.getElementById('touchnote')) {
      const note = document.createElement('div');
      note.id = 'touchnote';
      Object.assign(note.style, {
        position: 'fixed', left: '50%', top: '52px', transform: 'translateX(-50%)',
        zIndex: '57', maxWidth: '92vw', textAlign: 'center',
        background: 'rgba(26,8,8,.92)', border: '1px solid #7a3a2a', color: '#ffc4a8',
        padding: '8px 16px', borderRadius: '10px',
        font: '600 13px ui-sans-serif,system-ui,sans-serif',
      } as CSSStyleDeclaration);
      note.textContent = '🖥 Best played on desktop — this game needs a keyboard and mouse.';
      document.body.appendChild(note);
      setTimeout(() => note.remove(), 9000);
    }
  } catch { /* matchMedia unavailable */ }
}
