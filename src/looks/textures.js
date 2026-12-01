import * as THREE from 'three';

// Small canvas textures for the characters: hair strands and their shine, fabric prints, embroidery,
// denim, knit and straw. Each is made once per colour and kept (userData.keepCanvas), so the wardrobe's
// own preview renderer can upload it too after the town has let go of its other canvases.

const cache = new Map();

function make(key, w, h, draw, { repeat = true } = {}) {
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  t.userData.keepCanvas = true;
  cache.set(key, t);
  return t;
}

function seeded(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

// Draw something at x and again one width either side, so it tiles across.
const wrapX = (w, x, fn) => {
  fn(x);
  if (x < w * 0.25) fn(x + w);
  if (x > w * 0.75) fn(x - w);
};

// Hair: locks of strands (lighter in the middle of each lock, darker between them) and fine single
// hairs, tiling round. Used as a multiplier of the hair colour, so its values stay light.
export function hairStrands() {
  return make('hair-strands', 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#f0f0f0';
    ctx.fillRect(0, 0, w, h);
    const r = seeded(11);
    // Locks: soft vertical bands with dark gaps
    for (let i = 0; i < 18; i++) {
      const x = (i / 18) * w + (r() - 0.5) * 6;
      const lw = 12 + r() * 10;
      wrapX(w, x, (xx) => {
        const g = ctx.createLinearGradient(xx - lw / 2, 0, xx + lw / 2, 0);
        g.addColorStop(0, 'rgba(0,0,0,0.22)');
        g.addColorStop(0.3, 'rgba(255,255,255,0.10)');
        g.addColorStop(0.55, 'rgba(255,255,255,0.32)');
        g.addColorStop(1, 'rgba(0,0,0,0.20)');
        ctx.fillStyle = g;
        ctx.beginPath();
        const sway = (r() - 0.5) * 10;
        ctx.moveTo(xx - lw / 2, 0);
        ctx.bezierCurveTo(xx - lw / 2 + sway, h * 0.4, xx - lw / 2 - sway, h * 0.7, xx - lw / 2 + sway * 0.5, h);
        ctx.lineTo(xx + lw / 2 + sway * 0.5, h);
        ctx.bezierCurveTo(xx + lw / 2 - sway, h * 0.7, xx + lw / 2 + sway, h * 0.4, xx + lw / 2, 0);
        ctx.closePath();
        ctx.fill();
      });
    }
    // Single hairs
    for (let i = 0; i < 220; i++) {
      const x = r() * w;
      const dark = r() < 0.5;
      const a = dark ? 0.08 + r() * 0.14 : 0.1 + r() * 0.18;
      const lw = 0.7 + r() * 1.6;
      const sw = (r() - 0.5) * 12;
      wrapX(w, x, (xx) => {
        ctx.strokeStyle = dark ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a})`;
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.moveTo(xx, 0);
        ctx.bezierCurveTo(xx + sw, h * 0.33, xx - sw, h * 0.66, xx + sw * 0.4, h);
        ctx.stroke();
      });
    }
  });
}

// The soft shine: a wavy band of light strands a little below the top (the crown of each piece).
export function hairShine() {
  return make('hair-shine', 256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    const r = seeded(5);
    ctx.filter = 'blur(1.2px)';
    for (let i = 0; i < 90; i++) {
      const x = r() * w;
      const mid = h * (0.27 + Math.sin((x / w) * Math.PI * 6) * 0.035);
      const len = h * (0.08 + r() * 0.12);
      const a = 0.25 + r() * 0.55;
      const lw = 1.5 + r() * 3;
      wrapX(w, x, (xx) => {
        const g = ctx.createLinearGradient(0, mid - len, 0, mid + len);
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop(0.5, `rgba(255,255,255,${a})`);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.strokeStyle = g;
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.moveTo(xx, mid - len);
        ctx.lineTo(xx + (r() - 0.5) * 3, mid + len);
        ctx.stroke();
      });
    }
    ctx.filter = 'none';
  });
}

const PATTERNS = {
  // Polka dots, two offset rows
  dots(ctx, w, h, fg) {
    ctx.fillStyle = fg;
    for (const [x, y] of [[0.25, 0.25], [0.75, 0.75]]) {
      ctx.beginPath();
      ctx.arc(x * w, y * h, w * 0.1, 0, Math.PI * 2);
      ctx.fill();
    }
  },
  flowers(ctx, w, h, fg, bg) {
    const flower = (x, y, s, petal, mid) => {
      ctx.fillStyle = petal;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(x + Math.sin(a) * s * 0.55, y - Math.cos(a) * s * 0.55, s * 0.42, s * 0.3, a + Math.PI / 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = mid;
      ctx.beginPath();
      ctx.arc(x, y, s * 0.26, 0, Math.PI * 2);
      ctx.fill();
    };
    const mid = lum(fg) > 0.7 ? '#ffc94d' : '#fff3c4';
    flower(w * 0.27, h * 0.3, w * 0.17, fg, mid);
    flower(w * 0.77, h * 0.78, w * 0.15, fg, mid);
    // tiny leaves
    ctx.fillStyle = mixHex(bg, '#5fbf7f', 0.55);
    for (const [x, y, a] of [[0.5, 0.5, 0.6], [0.05, 0.9, -0.5]]) {
      ctx.beginPath();
      ctx.ellipse(x * w, y * h, w * 0.06, w * 0.028, a, 0, Math.PI * 2);
      ctx.fill();
    }
  },
  stripes(ctx, w, h, fg) {
    ctx.fillStyle = fg;
    ctx.fillRect(0, 0, w, h * 0.36);
    ctx.fillRect(0, h * 0.5, w, h * 0.36);
  },
  gingham(ctx, w, h, fg) {
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = fg;
    ctx.fillRect(0, 0, w * 0.5, h);
    ctx.fillRect(0, 0, w, h * 0.5);
    ctx.globalAlpha = 1;
    ctx.fillRect(0, 0, w * 0.5, h * 0.5);
  },
  hearts(ctx, w, h, fg) {
    ctx.fillStyle = fg;
    const heart = (x, y, s) => {
      ctx.beginPath();
      ctx.moveTo(x, y + s * 0.35);
      ctx.bezierCurveTo(x - s * 0.9, y - s * 0.25, x - s * 0.35, y - s * 0.85, x, y - s * 0.3);
      ctx.bezierCurveTo(x + s * 0.35, y - s * 0.85, x + s * 0.9, y - s * 0.25, x, y + s * 0.35);
      ctx.fill();
    };
    heart(w * 0.27, h * 0.32, w * 0.24);
    heart(w * 0.77, h * 0.8, w * 0.2);
  },
  stars(ctx, w, h, fg) {
    ctx.fillStyle = fg;
    const star = (x, y, s) => {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        const rr = i % 2 ? s * 0.42 : s;
        ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
    };
    star(w * 0.26, h * 0.28, w * 0.15);
    star(w * 0.76, h * 0.76, w * 0.12);
  },
};


function lum(hex) {
  const c = new THREE.Color(hex);
  return 0.3 * c.r + 0.59 * c.g + 0.11 * c.b;
}
function mixHex(a, b, k) {
  return '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();
}

// A repeating print: one tile is about 9 cm on the clothes (uv in tiles, see geo.revolve)
export function print(kind, bg, fg) {
  if (!PATTERNS[kind]) return null;
  return make(`print|${kind}|${bg}|${fg}`, 128, 128, (ctx, w, h) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    PATTERNS[kind](ctx, w, h, fg, bg);
    weave(ctx, w, h, 0.05);
  });
}

// A faint cloth weave over everything, so plain fabric does not look like plastic up close
function weave(ctx, w, h, a) {
  ctx.globalAlpha = a;
  ctx.fillStyle = '#000';
  for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
  ctx.fillStyle = '#fff';
  for (let x = 0; x < w; x += 4) ctx.fillRect(x, 0, 1, h);
  ctx.globalAlpha = 1;
}

// Embroidery for trims (the abaya): a band of small diamonds, dots and leaves in thread colour on the
// fabric colour. Repeats along u; the band runs across v.
export function embroidery(bg, fg) {
  return make(`emb|${bg}|${fg}`, 128, 64, (ctx, w, h) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = fg;
    ctx.fillStyle = fg;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.12);
    ctx.lineTo(w, h * 0.12);
    ctx.moveTo(0, h * 0.88);
    ctx.lineTo(w, h * 0.88);
    ctx.stroke();
    for (const cx of [w * 0.25, w * 0.75]) {
      ctx.beginPath();
      ctx.moveTo(cx, h * 0.24);
      ctx.lineTo(cx + h * 0.24, h * 0.5);
      ctx.lineTo(cx, h * 0.76);
      ctx.lineTo(cx - h * 0.24, h * 0.5);
      ctx.closePath();
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, h * 0.5, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const cx of [0, w * 0.5, w]) {
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(cx + s * 7, h * 0.5, 6, 2.6, s * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}

// Denim: a diagonal twill with a little fading, tinted by the colour
export function denim(color) {
  return make(`denim|${color}`, 128, 128, (ctx, w, h) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, h);
    const r = seeded(3);
    ctx.lineWidth = 1.4;
    for (let i = -h; i < w; i += 4) {
      ctx.strokeStyle = `rgba(255,255,255,${0.07 + r() * 0.06})`;
      ctx.beginPath();
      ctx.moveTo(i, h);
      ctx.lineTo(i + h, 0);
      ctx.stroke();
    }
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = `rgba(255,255,255,${r() * 0.06})`;
      ctx.fillRect(r() * w, r() * h, 2 + r() * 10, 1);
    }
  });
}

// Knit: soft vertical ribs
export function knit(color) {
  return make(`knit|${color}`, 64, 64, (ctx, w, h) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 8) {
      const g = ctx.createLinearGradient(x, 0, x + 8, 0);
      g.addColorStop(0, 'rgba(0,0,0,0.12)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.10)');
      g.addColorStop(1, 'rgba(0,0,0,0.12)');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, 8, h);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.06)';
    for (let y = 0; y < h; y += 6) ctx.fillRect(0, y, w, 1);
  });
}

// Woven straw for a sun hat
export function straw(color) {
  return make(`straw|${color}`, 64, 64, (ctx, w, h) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 8) {
      for (let x = 0; x < w; x += 8) {
        const odd = ((x + y) / 8) % 2;
        ctx.fillStyle = odd ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.14)';
        ctx.fillRect(x, y, 8, 8);
        ctx.fillStyle = 'rgba(0,0,0,0.12)';
        ctx.fillRect(x, y + (odd ? 7 : 0), 8, 1);
      }
    }
  });
}

// Two-colour knit stripes for a scarf (across its length)
export function scarfStripes(color) {
  return make(`scarf|${color}`, 64, 64, (ctx, w, h) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillRect(0, h * 0.42, w, h * 0.16);
    for (let x = 0; x < w; x += 6) {
      ctx.fillStyle = 'rgba(0,0,0,0.07)';
      ctx.fillRect(x, 0, 2, h);
    }
  });
}
