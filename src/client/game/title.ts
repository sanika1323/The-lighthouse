import Phaser from 'phaser';
import { Snd } from './audio';

/**
 * Phaser 2D cinematic prologue (CANVAS renderer so it never contends with the
 * Three.js WebGL world). Before the player touches a single puzzle it lays out
 * the whole point of the game — who you are, what happened to your father,
 * what the four records are, and why you are solving anything at all — then
 * hands off to the Three.js surface scene. Fully skippable.
 */

const PAGES: { kick: string; title: string; body: string[] }[] = [
  {
    kick: 'A COLD CASE, TWENTY YEARS DEEP',
    title: 'The Disappearance',
    body: [
      'Twenty years ago your father — Captain Daniel Hayes,',
      'Coast Guard — sailed into a storm and never came home.',
      'They found his boat. They never found him.',
      '',
      'Last night, a message reached you. Five words:',
      '"I failed. Finish what I started."',
      'And coordinates — to a lighthouse everyone forgot.',
    ],
  },
  {
    kick: 'WHY YOU ARE HERE',
    title: 'The Four Records',
    body: [
      'Before he vanished, your father uncovered a trafficking',
      'empire protected by senators, judges and port officials.',
      'He hid the proof in four records, sealed beneath the light:',
      '',
      'RECORD 1 · THE NAMES — who runs the network',
      'RECORD 2 · THE ROUTES — how they move their victims',
      'RECORD 3 · THE EVIDENCE — the photographs that prove it',
      'RECORD 4 · THE FINAL MESSAGE — what really happened to him',
    ],
  },
  {
    kick: 'YOUR MISSION',
    title: 'Finish What He Started',
    body: [
      'Every locked door, every flooded gate, every silent signal',
      'between you and a record was rigged by your father —',
      'puzzles only his child would push through.',
      '',
      'Recover all four records. Learn the truth about the storm.',
      'Then make the one choice he never could:',
      'what is the truth actually worth?',
    ],
  },
];

class TitleScene extends Phaser.Scene {
  private page = -1; // -1 = title card
  private items: Phaser.GameObjects.GameObject[] = [];
  private typing?: Phaser.Time.TimerEvent;
  private audioOn = false;   // WebAudio needs a user gesture — armed on first click
  private barsIn = false;    // letterbox slide-in plays only once
  private gone = false;      // set when the prologue hands off to the 3D surface

  constructor() { super('title'); }

  create() {
    this.drawBackdrop();
    this.showTitleCard();
    this.scale.on('resize', () => { this.children.removeAll(); this.drawBackdrop(); this.page === -1 ? this.showTitleCard() : this.showPage(this.page); });
    // cinematic score: the first click anywhere wakes the sea + a trailer braam
    this.input.on('pointerdown', () => this.ensureAudio());
    // slow settle-in zoom, like a camera drifting toward the coast
    this.cameras.main.setZoom(1.06);
    this.tweens.add({ targets: this.cameras.main, zoom: 1, duration: 9000, ease: 'Sine.out' });
    // a storm on the horizon — lightning + thunder, forever off in the dark
    this.scheduleLightning(2600 + Math.random() * 2600);
    // once the display serif arrives, redraw so the title card wears it
    document.fonts?.ready.then(() => {
      if (this.gone) return;
      this.children.removeAll(); this.drawBackdrop();
      this.page === -1 ? this.showTitleCard() : this.showPage(this.page);
    });
  }

  private ensureAudio() {
    if (this.audioOn || this.gone) return;
    Snd.init();
    if (!Snd.ready) return;
    this.audioOn = true;
    Snd.theme('title');
    Snd.braam();
  }

  private scheduleLightning(delay = 7000 + Math.random() * 14000) {
    this.time.delayedCall(delay, () => {
      if (this.gone) return;
      this.strike();
      this.scheduleLightning();
    });
  }
  private strike() {
    const { width: w, height: h } = this.scale;
    const flash = this.add.rectangle(w / 2, h / 2, w * 1.2, h * 1.2, 0xdfeaff).setDepth(45).setAlpha(0);
    const seq: [number, number][] = [[0, 0.32], [70, 0.06], [140, 0.24], [230, 0.1], [320, 0]];
    for (const [at, a] of seq) this.time.delayedCall(at, () => { if (flash.active) flash.setAlpha(a); });
    this.time.delayedCall(380, () => flash.destroy());
    this.cameras.main.shake(240, 0.0018);
    if (this.audioOn) this.time.delayedCall(300 + Math.random() * 500, () => { if (!this.gone) Snd.thunder(); });
  }

  private drawBackdrop() {
    const { width: w, height: h } = this.scale;
    this.cameras.main.setBackgroundColor('#070a0e');
    const g = this.add.graphics();
    g.fillStyle(0x0b1016, 1).fillRect(0, 0, w, h);
    // night sea horizon
    g.fillStyle(0x0e1a24, 1).fillRect(0, h * 0.72, w, h * 0.28);
    for (let i = 0; i < 26; i++) {
      g.fillStyle(0x1d3242, 0.5).fillRect(Math.random() * w, h * 0.72 + Math.random() * h * 0.26, 24 + Math.random() * 60, 1.5);
    }
    // stars
    for (let i = 0; i < 40; i++) g.fillStyle(0xcfe0ee, Math.random() * 0.7).fillRect(Math.random() * w, Math.random() * h * 0.5, 1.6, 1.6);
    // the lighthouse silhouette + turning beam
    const lx = w * 0.82, base = h * 0.72;
    g.fillStyle(0x05070a, 1);
    g.fillRect(lx - 14, base - 150, 28, 150);
    g.fillRect(lx - 22, base - 168, 44, 20);
    g.fillStyle(0xffe9b0, 1).fillRect(lx - 9, base - 164, 18, 12);
    // sweeping beam, pivoted at the lantern
    const beam = this.add.triangle(lx, base - 158, 0, 0, w * 0.6, -34, w * 0.6, 34, 0xffe9b0, 0.07).setOrigin(0, 0);
    this.tweens.add({ targets: beam, angle: { from: 150, to: 390 }, duration: 9000, repeat: -1 });
    const glow = this.add.circle(lx, base - 158, 26, 0xffe9b0, 0.35);
    this.tweens.add({ targets: glow, alpha: { from: 0.1, to: 0.5 }, scale: { from: 0.7, to: 1.5 }, duration: 1400, yoyo: true, repeat: -1 });
    // cinematic letterbox bars
    const barH = Math.max(36, h * 0.065);
    const top = this.add.rectangle(w / 2, barH / 2, w, barH, 0x000000).setDepth(60);
    const bot = this.add.rectangle(w / 2, h - barH / 2, w, barH, 0x000000).setDepth(60);
    if (!this.barsIn) {
      this.barsIn = true;
      top.setScale(1, 0); bot.setScale(1, 0);
      this.tweens.add({ targets: [top, bot], scaleY: 1, duration: 1100, ease: 'Cubic.out' });
    }
  }

  private clearItems() {
    this.typing?.remove();
    this.items.forEach((o) => o.destroy());
    this.items = [];
  }

  private fadeIn(objs: Phaser.GameObjects.GameObject[], stagger = 90) {
    objs.forEach((o, i) => {
      (o as unknown as { alpha: number }).alpha = 0;
      this.tweens.add({ targets: o, alpha: 1, y: '-=10', duration: 420, delay: i * stagger, ease: 'Cubic.out' });
      if (i > 0) this.time.delayedCall(i * stagger, () => { if (this.audioOn && !this.gone) Snd.tick(); });
    });
  }

  private button(x: number, y: number, label: string, onClick: () => void, ghost = false) {
    const b = this.add.text(x, y, label, {
      fontFamily: 'sans-serif', fontSize: ghost ? '13px' : '18px',
      color: ghost ? '#8a97a6' : '#dfe',
      backgroundColor: ghost ? '#10151b' : '#12241a',
      padding: { x: ghost ? 12 : 22, y: ghost ? 8 : 12 },
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    b.on('pointerover', () => b.setAlpha(0.8));
    b.on('pointerout', () => b.setAlpha(1));
    b.on('pointerdown', onClick);
    return b;
  }

  /* ---- panel -1: the title card ---- */
  private showTitleCard() {
    this.page = -1;
    this.clearItems();
    const { width: w, height: h } = this.scale;
    const t1 = this.add.text(w / 2, h * 0.26, 'THE LIGHTHOUSE PROTOCOL', {
      fontFamily: '"Cinzel", Georgia, serif', fontSize: '42px', color: '#f0e6cf',
    }).setOrigin(0.5).setLetterSpacing(5);
    // the title lands like a trailer card: scale-settle + glow pulse
    t1.setAlpha(0).setScale(1.55);
    this.tweens.add({ targets: t1, alpha: 1, scale: 1, duration: 1500, ease: 'Expo.out', delay: 120 });
    this.tweens.add({ targets: t1, alpha: { from: 1, to: 0.86 }, duration: 2200, yoyo: true, repeat: -1, delay: 1700 });
    const t2 = this.add.text(w / 2, h * 0.36, 'a mystery in four records', {
      fontFamily: 'Georgia, serif', fontSize: '17px', fontStyle: 'italic', color: '#e6c15a',
    }).setOrigin(0.5).setLetterSpacing(2);
    const t3 = this.add.text(w / 2, h * 0.47,
      '"Some secrets are lost at sea.\nOthers are buried beneath the lighthouse."', {
        fontFamily: 'Georgia, serif', fontSize: '15px', fontStyle: 'italic', color: '#9fb0bd', align: 'center', lineSpacing: 6,
      }).setOrigin(0.5);
    const go = this.button(w / 2, h * 0.62, '▶  THE STORY SO FAR', () => this.showPage(0));
    const skip = this.button(w / 2, h * 0.72, 'SKIP INTRO — STRAIGHT TO THE PIER', () => this.begin(), true);
    this.tweens.add({ targets: go, alpha: { from: 1, to: 0.65 }, duration: 900, yoyo: true, repeat: -1 });
    const hint = this.add.text(w / 2, h * 0.82, 'Arrow keys / WASD move   ·   mouse look   ·   E interact', {
      fontFamily: 'sans-serif', fontSize: '13px', color: '#8a97a6',
    }).setOrigin(0.5);
    this.items = [t1, t2, t3, go, skip, hint];
    this.fadeIn([t2, t3, go, skip, hint], 210); // t1 has its own trailer entrance above
  }

  /* ---- panels 0..2: the abstract, one card at a time ---- */
  private showPage(p: number) {
    this.page = p;
    this.clearItems();
    if (this.audioOn) Snd.whoosh();
    const { width: w, height: h } = this.scale;
    const pg = PAGES[p]!;
    const kick = this.add.text(w / 2, h * 0.18, pg.kick, {
      fontFamily: 'sans-serif', fontSize: '13px', color: '#e6c15a',
    }).setOrigin(0.5).setLetterSpacing(4);
    const title = this.add.text(w / 2, h * 0.25, pg.title, {
      fontFamily: '"Cinzel", Georgia, serif', fontSize: '34px', color: '#f0e6cf',
    }).setOrigin(0.5);
    const bodyObjs: Phaser.GameObjects.Text[] = [];
    pg.body.forEach((line, i) => {
      const isRecord = line.startsWith('RECORD');
      const isQuote = line.startsWith('"');
      bodyObjs.push(this.add.text(w / 2, h * 0.34 + i * 26, line, {
        fontFamily: isQuote ? 'Georgia, serif' : 'sans-serif',
        fontSize: isRecord ? '15px' : '15.5px',
        fontStyle: isQuote ? 'italic' : 'normal',
        color: isRecord ? '#7fd7e8' : isQuote ? '#e6c15a' : '#c3ccd6',
        align: 'center',
      }).setOrigin(0.5));
    });
    const dots = this.add.text(w / 2, h * 0.34 + pg.body.length * 26 + 26,
      PAGES.map((_, i) => (i === p ? '●' : '○')).join('  '), {
        fontFamily: 'sans-serif', fontSize: '13px', color: '#8a97a6',
      }).setOrigin(0.5);
    const last = p === PAGES.length - 1;
    const next = this.button(w / 2, h * 0.34 + pg.body.length * 26 + 72,
      last ? '▶  ARRIVE AT THE PIER' : 'NEXT  ▸', () => (last ? this.begin() : this.showPage(p + 1)));
    const skip = this.button(w - 90, 40, 'SKIP INTRO ▸▸', () => this.begin(), true);
    this.items = [kick, title, ...bodyObjs, dots, next, skip];
    this.fadeIn([kick, title, ...bodyObjs, dots, next], 70);
    skip.setAlpha(0.85);
  }

  private begin() {
    this.gone = true;
    Snd.stopTheme();               // hand the soundstage to the surface scene
    this.time.removeAllEvents();
    this.tweens.killAll();
    this.scene.pause();
    const t = document.getElementById('title');
    if (t) t.style.display = 'none';
    const begin = (window as unknown as { __begin?: () => void }).__begin;
    if (!begin) {
      console.error('[title] __begin is not defined yet — surface.ts may not have loaded/run before this click.');
      return;
    }
    begin();
  }
}

new Phaser.Game({
  type: Phaser.CANVAS,
  parent: 'title',
  width: window.innerWidth,
  height: window.innerHeight,
  transparent: false,
  scene: [TitleScene],
  scale: { mode: Phaser.Scale.RESIZE },
});
