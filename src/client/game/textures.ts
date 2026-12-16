import * as THREE from 'three';

/** Small helper: paint a canvas and wrap it as a repeating texture. */
const tex = (
  w: number,
  h: number,
  paint: (c: CanvasRenderingContext2D, w: number, h: number) => void,
  repeat: [number, number] = [1, 1]
): THREE.CanvasTexture => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  paint(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 4;
  return t;
};
const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** Warm herringbone-ish parquet wood floor. */
export const woodFloor = (): THREE.CanvasTexture =>
  tex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#5a3d24';
    ctx.fillRect(0, 0, w, h);
    const bw = 64, bh = 22;
    for (let y = 0; y < h; y += bh) {
      const off = ((y / bh) % 2) * (bw / 2);
      for (let x = -bw; x < w; x += bw) {
        const t = 0.8 + Math.random() * 0.35;
        ctx.fillStyle = `rgb(${Math.floor(120 * t)},${Math.floor(80 * t)},${Math.floor(46 * t)})`;
        ctx.fillRect(x + off + 1, y + 1, bw - 2, bh - 2);
        ctx.strokeStyle = 'rgba(30,18,8,0.5)';
        ctx.lineWidth = 1;
        for (let g = 0; g < 3; g++) {
          const gy = y + rand(3, bh - 3);
          ctx.beginPath();
          ctx.moveTo(x + off, gy);
          ctx.lineTo(x + off + bw, gy + rand(-2, 2));
          ctx.stroke();
        }
      }
    }
  }, [5, 5]);

/** Warm wood-panelled wainscot wall. */
export const wallPanel = (): THREE.CanvasTexture =>
  tex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#6d5334';
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 64) {
      ctx.fillStyle = `rgb(${90 + Math.floor(rand(0, 25))},${68},${42})`;
      ctx.fillRect(x + 4, 4, 56, h - 8);
      ctx.strokeStyle = 'rgba(30,20,10,0.6)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 4, 4, 56, h - 8);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.fillRect(0, h - 10, w, 10);
  }, [6, 2]);

/** Old concrete/plaster ceiling. */
export const plaster = (tint = '#3a3730'): THREE.CanvasTexture =>
  tex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 400; i++) {
      ctx.fillStyle = `rgba(0,0,0,${rand(0.02, 0.07)})`;
      ctx.fillRect(rand(0, w), rand(0, h), rand(1, 3), rand(1, 3));
    }
  }, [4, 4]);

/** A worn patterned rug. */
export const rug = (): THREE.CanvasTexture =>
  tex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#5c1f22';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#c9a24a';
    ctx.lineWidth = 8;
    ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.strokeStyle = '#7c2b2e';
    ctx.lineWidth = 4;
    ctx.strokeRect(30, 30, w - 60, h - 60);
    ctx.fillStyle = '#c9a24a';
    for (let i = 0; i < 8; i++) {
      ctx.save();
      ctx.translate(rand(50, w - 50), rand(50, h - 50));
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-8, -8, 16, 16);
      ctx.restore();
    }
  });

/** A map / dossier pinboard sheet. */
export const mapSheet = (): THREE.CanvasTexture =>
  tex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#d9cba2';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(70,90,120,0.5)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 30; i++) {
      ctx.beginPath();
      ctx.moveTo(rand(0, w), rand(0, h));
      ctx.lineTo(rand(0, w), rand(0, h));
      ctx.stroke();
    }
    ctx.strokeStyle = '#b3372f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(w * 0.6, h * 0.4, 30, 0, Math.PI * 2);
    ctx.stroke();
  });

/** Light poured-concrete wall: form-board seams, tie-holes, stains (matches the archive photo). */
export const concreteWall = (tint = '#9a978f'): THREE.CanvasTexture =>
  tex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = `rgba(0,0,0,${rand(0.02, 0.06)})`;
      ctx.beginPath();
      ctx.arc(rand(0, w), rand(0, h), rand(6, 26), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.12)';
    ctx.lineWidth = 1.5;
    for (let x = 0; x <= w; x += 64) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 32; y < h; y += 64) for (let x = 32; x < w; x += 64) {
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath(); ctx.arc(x, y, 2.4, 0, Math.PI * 2); ctx.fill();
    }
    for (let i = 0; i < 18; i++) {
      ctx.strokeStyle = `rgba(30,28,24,${rand(0.03, 0.08)})`;
      ctx.lineWidth = rand(1, 3);
      const x = rand(0, w);
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + rand(-6, 6), h); ctx.stroke();
    }
  }, [2, 2]);

/** Polished concrete slab floor with expansion joints and a faint sheen. */
export const concreteFloor = (tint = '#8d8a84'): THREE.CanvasTexture =>
  tex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 80; i++) {
      ctx.fillStyle = `rgba(0,0,0,${rand(0.015, 0.05)})`;
      ctx.beginPath(); ctx.arc(rand(0, w), rand(0, h), rand(4, 18), 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.16)';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, w, h);
    ctx.beginPath();
    ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h);
    ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2);
    ctx.stroke();
    for (let i = 0; i < 120; i++) { ctx.fillStyle = `rgba(255,255,255,${rand(0.02, 0.06)})`; ctx.fillRect(rand(0, w), rand(0, h), 1, 1); }
  }, [3, 3]);

/** Kraft cardboard box with a packing-tape strip. */
export const cardboard = (): THREE.CanvasTexture =>
  tex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#b98f5a';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) { ctx.fillStyle = `rgba(90,60,30,${rand(0.05, 0.15)})`; ctx.fillRect(rand(0, w), rand(0, h), rand(2, 10), rand(1, 3)); }
    ctx.fillStyle = 'rgba(205,193,163,0.7)';
    ctx.fillRect(0, h * 0.44, w, h * 0.12);
    ctx.strokeStyle = 'rgba(60,40,20,0.4)';
    ctx.lineWidth = 1;
    ctx.strokeRect(2, 2, w - 4, h - 4);
  });

/** Wall signage panels: 'sector' map, 'protocol' blue notice, 'a2' directional, 'evidence' red. */
export const signTex = (kind: string): THREE.CanvasTexture =>
  tex(256, 192, (ctx, w, h) => {
    if (kind === 'protocol') {
      ctx.fillStyle = '#123a6b'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#dfe6f0'; ctx.lineWidth = 4; ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.fillStyle = '#f0f4fb'; ctx.font = 'bold 22px sans-serif'; ctx.fillText('SECURITY PROTOCOL', 18, 38);
      ctx.font = '13px sans-serif';
      const lines = ['- All doors must remain locked.', '- Report suspicious activity.', '- Security cameras are active.', '- Keep archive organized.', '- Preserve information.', '- Protect the truth.'];
      lines.forEach((l, i) => ctx.fillText(l, 18, 66 + i * 20));
    } else if (kind === 'evidence') {
      ctx.fillStyle = '#7a1414'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ffdede'; ctx.font = 'bold 30px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('EVIDENCE', w / 2, h / 2 - 6); ctx.fillText('STORAGE', w / 2, h / 2 + 30);
    } else if (kind === 'a2') {
      ctx.fillStyle = '#123a6b'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center';
      ctx.font = 'bold 58px sans-serif'; ctx.fillText('A-2', w / 2, 76);
      ctx.font = '16px sans-serif'; ctx.fillText('Archives  →', w / 2, 128);
    } else {
      ctx.fillStyle = '#e8e0c8'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#1a1a1a'; ctx.font = 'bold 18px sans-serif'; ctx.fillText('ARCHIVE SECTOR 7', 12, 28);
      ctx.strokeStyle = '#2a4a8a'; ctx.lineWidth = 2;
      for (let i = 0; i < 11; i++) ctx.strokeRect(20 + rand(0, 170), 44 + rand(0, 110), rand(20, 60), rand(15, 40));
    }
  });

/** Weathered grey-brown dock planks with grain, gaps and board seams. */
export const woodPlank = (tint = '#6f6a5c'): THREE.CanvasTexture =>
  tex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = tint; ctx.fillRect(0, 0, w, h);
    const ph = 30;
    for (let y = 0; y < h; y += ph) {
      const t = 0.82 + Math.random() * 0.32;
      ctx.fillStyle = `rgb(${(112 * t) | 0},${(104 * t) | 0},${(86 * t) | 0})`;
      ctx.fillRect(0, y + 1, w, ph - 2);
      ctx.strokeStyle = 'rgba(30,26,18,0.35)'; ctx.lineWidth = 1;
      for (let g = 0; g < 4; g++) { const gy = y + rand(2, ph - 2); ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy + rand(-2, 2)); ctx.stroke(); }
      ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    for (let x = 0; x <= w; x += 64) { ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let i = 0; i < 30; i++) { ctx.fillStyle = 'rgba(40,60,50,0.10)'; ctx.beginPath(); ctx.arc(rand(0, w), rand(0, h), rand(3, 10), 0, Math.PI * 2); ctx.fill(); }
  }, [1, 1]);

/** Mottled damp cave rock, teal-grey with cracks and moss. */
export const caveRock = (tint = '#47564e'): THREE.CanvasTexture =>
  tex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = tint; ctx.fillRect(0, 0, w, h);
    // sedimentary strata bands
    let y = 0;
    while (y < h) {
      const bh = rand(14, 40), sh = rand(-26, 26) | 0;
      ctx.fillStyle = `rgba(${40 + sh},${60 + sh},${54 + sh},0.5)`;
      ctx.fillRect(0, y, w, bh); y += bh;
    }
    for (let i = 0; i < 240; i++) {
      const r = rand(6, 48);
      ctx.fillStyle = `rgba(${rand(16, 66) | 0},${rand(44, 94) | 0},${rand(40, 80) | 0},${rand(0.06, 0.22)})`;
      ctx.beginPath(); ctx.arc(rand(0, w), rand(0, h), r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.lineCap = 'round';
    for (let i = 0; i < 28; i++) {
      ctx.strokeStyle = `rgba(0,0,0,${rand(0.32, 0.62)})`; ctx.lineWidth = rand(1, 3.5);
      let x = rand(0, w), yy = rand(0, h); ctx.beginPath(); ctx.moveTo(x, yy);
      for (let s2 = 0; s2 < 6; s2++) { x += rand(-42, 42); yy += rand(-42, 42); ctx.lineTo(x, yy); }
      ctx.stroke();
    }
    for (let i = 0; i < 90; i++) { ctx.fillStyle = `rgba(160,205,185,${rand(0.03, 0.13)})`; ctx.beginPath(); ctx.arc(rand(0, w), rand(0, h), rand(1, 5), 0, Math.PI * 2); ctx.fill(); }
    for (let i = 0; i < 32; i++) { ctx.fillStyle = `rgba(70,124,84,${rand(0.05, 0.16)})`; ctx.beginPath(); ctx.arc(rand(0, w), rand(0, h), rand(8, 28), 0, Math.PI * 2); ctx.fill(); }
  }, [3, 3]);

export const gravel = (tint = '#565b53'): THREE.CanvasTexture =>
  tex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = tint; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 950; i++) {
      const g = rand(0.5, 0.95);
      ctx.fillStyle = `rgba(${(118 * g) | 0},${(124 * g) | 0},${(112 * g) | 0},${rand(0.3, 0.85)})`;
      const r = rand(1, 4.5);
      ctx.beginPath(); ctx.arc(rand(0, w), rand(0, h), r, 0, Math.PI * 2); ctx.fill();
    }
  }, [5, 5]);

/** Transparent fern frond billboard (autumn reddish-brown), for foliage planes. */
export const fernTex = (): THREE.CanvasTexture => {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const x = c.getContext('2d')!;
  x.clearRect(0, 0, 128, 128);
  const frond = (cx: number, cy: number, ang: number, len: number, col: string) => {
    x.strokeStyle = col; x.lineWidth = 2.4; x.lineCap = 'round';
    const ex = cx + Math.cos(ang) * len, ey = cy + Math.sin(ang) * len;
    x.beginPath(); x.moveTo(cx, cy); x.lineTo(ex, ey); x.stroke();
    const n = 9;
    x.lineWidth = 1.6;
    for (let i = 1; i <= n; i++) {
      const t = i / n, px = cx + (ex - cx) * t, py = cy + (ey - cy) * t, ll = len * 0.24 * (1 - t * 0.6);
      for (const sgn of [-1, 1]) { x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(ang + sgn * 0.9) * ll, py + Math.sin(ang + sgn * 0.9) * ll); x.stroke(); }
    }
  };
  for (let f = 0; f < 6; f++) {
    const col = `rgb(${120 + ((Math.random() * 80) | 0)},${58 + ((Math.random() * 44) | 0)},${28 + ((Math.random() * 20) | 0)})`;
    frond(64, 126, -Math.PI / 2 + (f - 2.5) * 0.3, 58 + Math.random() * 44, col);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

/** Old red-brick masonry with mortar joints (lighthouse vault). */
export const brick = (): THREE.CanvasTexture =>
  tex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#33261f'; ctx.fillRect(0, 0, w, h);   // mortar
    const bh = 26, bw = 60, m = 4;
    for (let row = 0, y = 0; y < h; y += bh, row++) {
      const off = (row % 2) * (bw / 2);
      for (let x = -bw; x < w; x += bw) {
        const t = 0.82 + Math.random() * 0.4;
        const v = Math.random() < 0.22 ? 0.68 : 1;    // some darker bricks
        ctx.fillStyle = `rgb(${(126 * t * v) | 0},${(76 * t * v) | 0},${(54 * t * v) | 0})`;
        ctx.fillRect(x + off + m / 2, y + m / 2, bw - m, bh - m);
        for (let s = 0; s < 8; s++) { ctx.fillStyle = `rgba(0,0,0,${rand(0.03, 0.1)})`; ctx.fillRect(x + off + rand(2, bw - 4), y + rand(2, bh - 4), rand(1, 3), rand(1, 2)); }
      }
    }
  }, [3, 3]);


  
export function proceduralRoughConcrete(
  baseColor = '#969187',
  size = 512,
  repeatX = 2,
  repeatY = 2
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;

  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(size, size);

  // Generate cloudy, irregular concrete color variation.
  const coarse = Array.from({ length: 64 }, () =>
    Array.from({ length: 64 }, () => Math.random())
  );

  const fine = Array.from({ length: 16 }, () =>
    Array.from({ length: 16 }, () => Math.random())
  );

  const hex = baseColor.replace('#', '');
  const baseR = parseInt(hex.slice(0, 2), 16);
  const baseG = parseInt(hex.slice(2, 4), 16);
  const baseB = parseInt(hex.slice(4, 6), 16);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;

      const cx = (x / size) * 63;
      const cy = (y / size) * 63;
      const gx = Math.floor(cx);
      const gy = Math.floor(cy);

      const fx = (x / size) * 15;
      const fy = (y / size) * 15;

      const coarseNoise = coarse[gy]![gx]!;
      const fineNoise = fine[Math.floor(fy)]![Math.floor(fx)]!;
      const grain = (Math.random() - 0.5) * 28;

      // Soft mottling plus fine mineral grain.
      const variation =
        (coarseNoise - 0.5) * 34 +
        (fineNoise - 0.5) * 18 +
        grain;

      image.data[i] = Math.max(0, Math.min(255, baseR + variation));
      image.data[i + 1] = Math.max(0, Math.min(255, baseG + variation));
      image.data[i + 2] = Math.max(0, Math.min(255, baseB + variation));
      image.data[i + 3] = 255;
    }
  }

  ctx.putImageData(image, 0, 0);

  // Draw thin, irregular cracks.
  for (let n = 0; n < 24; n++) {
    let x = Math.random() * size;
    let y = Math.random() * size;
    const segments = 5 + Math.floor(Math.random() * 15);

    ctx.beginPath();
    ctx.moveTo(x, y);

    for (let s = 0; s < segments; s++) {
      x += (Math.random() - 0.5) * 30;
      y += Math.random() * 15 + 2;
      ctx.lineTo(x, y);
    }

    ctx.strokeStyle = `rgba(45, 43, 39, ${0.08 + Math.random() * 0.18})`;
    ctx.lineWidth = 0.5 + Math.random() * 1.2;
    ctx.stroke();
  }

  // Add scattered pores and tiny surface imperfections.
  for (let n = 0; n < 3500; n++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const radius = Math.random() * 1.4;

    ctx.fillStyle = Math.random() > 0.5
      ? 'rgba(35, 33, 30, 0.12)'
      : 'rgba(235, 229, 216, 0.10)';

    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;

  return texture;
}

