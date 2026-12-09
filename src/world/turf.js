import * as THREE from 'three';
import { rng } from '../util.js';
import { windy } from './wind.js';

// The grass itself: what is painted on the island's ground texture (soft colour fields, worn fringes along
// the paths and roads, shade under the plants, fallen petals) and the small plants that stand on it (grass
// clumps, leafy plants, mushrooms), which are merged into one mesh: one draw call for all of them.
// Painting costs nothing per frame. `ctx` is set up to draw in world metres (x right, z down).

const line = (ctx, pts) => {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.z) : ctx.moveTo(p.x, p.z)));
};

// Before the plants are placed. paths and roads: lists of point lists ({ x, z }); widths in metres.
export function paintGround(ctx, box, { paths, trails = [], roads, pathWidth, roadWidth }) {
  const r = rng(31);
  const { x0, z0, w, h } = box;
  // Wide soft fields: warmer meadow here, deeper green there, so the lawn is not one flat colour
  const fields = ['190,214,104', '96,170,92', '150,214,120', '214,224,120', '104,178,110'];
  for (let i = 0; i < 46; i++) {
    const x = x0 + r() * w;
    const z = z0 + r() * h;
    const rad = 8 + r() * 15;
    const g = ctx.createRadialGradient(x, z, 0, x, z, rad);
    const c = fields[i % fields.length];
    g.addColorStop(0, `rgba(${c},0.3)`);
    g.addColorStop(1, `rgba(${c},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, z - rad, rad * 2, rad * 2);
  }
  // Short blade strokes for a grassy grain up close
  ctx.lineWidth = 0.09;
  for (let i = 0; i < 9000; i++) {
    const x = x0 + r() * w;
    const z = z0 + r() * h;
    const a = -1.2 + r() * 0.9;
    const len = 0.25 + r() * 0.4;
    ctx.strokeStyle = r() < 0.5 ? 'rgba(84,150,70,0.3)' : 'rgba(214,238,150,0.3)';
    ctx.beginPath();
    ctx.moveTo(x, z);
    ctx.lineTo(x + Math.cos(a) * len, z + Math.sin(a) * len);
    ctx.stroke();
  }
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // A richer, slightly darker verge where the lawn meets a road's curb
  // (many faint strokes, each a little narrower, make a smooth fade instead of bands)
  for (let i = 0; i < 6; i++) {
    ctx.strokeStyle = 'rgba(88,156,74,0.05)';
    ctx.lineWidth = roadWidth + 2.8 - i * 0.45;
    for (const pts of roads) {
      line(ctx, pts);
      ctx.stroke();
    }
  }
  // Worn, drier grass fading out from the sand paths, so their edge is not a hard line
  for (let i = 0; i < 8; i++) {
    ctx.strokeStyle = i < 4 ? 'rgba(196,200,116,0.07)' : 'rgba(222,204,148,0.1)';
    ctx.lineWidth = pathWidth + 3.0 - i * 0.34;
    for (const pts of paths) {
      line(ctx, pts);
      ctx.stroke();
    }
  }
  // a faint trodden trail along the stepping stones
  ctx.strokeStyle = 'rgba(204,198,124,0.26)';
  ctx.lineWidth = 1.7;
  for (const pts of trails) {
    line(ctx, pts);
    ctx.stroke();
  }
  // and sand spilling over the edge here and there
  ctx.fillStyle = 'rgba(232,214,168,0.55)';
  for (const pts of paths) {
    for (let i = 1; i < pts.length - 1; i++) {
      if (r() < 0.45) continue;
      const p = pts[i];
      const q = pts[i + 1];
      const tl = Math.hypot(q.x - p.x, q.z - p.z) || 1;
      const side = r() < 0.5 ? 1 : -1;
      const off = (pathWidth / 2 + r() * 0.3) * side;
      ctx.beginPath();
      ctx.ellipse(p.x + (-(q.z - p.z) / tl) * off, p.z + ((q.x - p.x) / tl) * off, 0.16 + r() * 0.3, 0.12 + r() * 0.2, r() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// After the plants are placed: soft shade that grounds each tree, bush and rock, a little bare earth at each
// trunk, and fallen petals under the blossom trees.
export function paintUnderPlants(ctx, { trees, bushes, rocks, snowAt }) {
  const r = rng(32);
  const shade = (x, z, rad, alpha) => {
    const g = ctx.createRadialGradient(x, z, rad * 0.15, x, z, rad);
    g.addColorStop(0, `rgba(34,82,48,${alpha})`);
    g.addColorStop(1, 'rgba(34,82,48,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, z - rad, rad * 2, rad * 2);
  };
  for (const t of trees) {
    if (snowAt(t.x, t.z, 3)) continue;
    shade(t.x, t.z, (t.shape === 'cypress' ? 1.0 : t.kind === 'pine' ? 1.5 : 1.9) * t.s, 0.42);
    ctx.fillStyle = 'rgba(126,100,62,0.4)';
    ctx.beginPath();
    ctx.arc(t.x, t.z, 0.3 * t.s, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const b of bushes) shade(b.x + b.s * 0.3, b.z, b.s * 2.3, 0.36);
  for (const k of rocks) if (!snowAt(k.x, k.z, 3)) shade(k.x, k.z, k.s * 1.1, 0.34);
  for (const t of trees) {
    if (t.kind !== 'blossom') continue;
    ctx.fillStyle = t.col;
    ctx.globalAlpha = 0.8;
    for (let i = 0; i < 34; i++) {
      const a = r() * 6.283;
      const d = Math.sqrt(r()) * 2.3 * t.s;
      ctx.beginPath();
      ctx.ellipse(t.x + Math.cos(a) * d, t.z + Math.sin(a) * d, 0.07 + r() * 0.05, 0.05 + r() * 0.03, r() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

// One mesh of small plants. clumps: [{ x, z, s }] grass clumps; leafy: [{ x, z, s }]; mushrooms: [{ x, z, s }].
export function buildGroundCover({ clumps, leafy, mushrooms }) {
  const r = rng(33);
  const nv = clumps.length * 9 + leafy.length * 30 + mushrooms.length * 27;
  const pos = new Float32Array(nv * 3);
  const col = new Uint8Array(nv * 3);
  let n = 0;
  const c = new THREE.Color();
  const put = (x, y, z, rgb, k = 1) => {
    pos[n * 3] = x;
    pos[n * 3 + 1] = y;
    pos[n * 3 + 2] = z;
    col[n * 3] = Math.min(255, rgb[0] * k);
    col[n * 3 + 1] = Math.min(255, rgb[1] * k);
    col[n * 3 + 2] = Math.min(255, rgb[2] * k);
    n++;
  };
  // Vertex colours are stored as sRGB bytes; three.js wants linear numbers, so convert each hue once
  const lin = (hex, mul = 1) => {
    c.set(hex);
    return [c.r * 255 * mul, c.g * 255 * mul, c.b * 255 * mul];
  };
  const grassBase = ['#5e9f47', '#55964a', '#6aa74c'].map((h) => lin(h));
  const grassTip = ['#a4d672', '#93cc68', '#b6dc78', '#c7de7c'].map((h) => lin(h));
  for (const g of clumps) {
    const base = grassBase[Math.floor(r() * grassBase.length)];
    const tip = grassTip[Math.floor(r() * grassTip.length)];
    for (let k = 0; k < 3; k++) {
      const a = r() * 6.283;
      const d = r() * 0.1 * g.s;
      const bx = g.x + Math.cos(a) * d;
      const bz = g.z + Math.sin(a) * d;
      const hgt = (0.2 + r() * 0.2) * g.s;
      const wa = r() * 6.283;
      const wx = Math.cos(wa) * 0.042 * g.s;
      const wz = Math.sin(wa) * 0.042 * g.s;
      const lean = 0.05 + r() * 0.1;
      put(bx - wx, 0.01, bz - wz, base);
      put(bx + wx, 0.01, bz + wz, base);
      put(bx + Math.cos(a) * lean, hgt, bz + Math.sin(a) * lean, tip);
    }
  }
  const leafDeep = ['#4f9a48', '#5aa24c', '#4a9450'].map((h) => lin(h));
  const leafLight = ['#7fc45c', '#93cc62', '#b9dd7a'].map((h) => lin(h));
  for (const g of leafy) {
    const deep = leafDeep[Math.floor(r() * leafDeep.length)];
    const light = leafLight[Math.floor(r() * leafLight.length)];
    const a0 = r() * 6.283;
    for (let k = 0; k < 5; k++) {
      const a = a0 + (k / 5) * 6.283 + (r() - 0.5) * 0.5;
      const len = (0.2 + r() * 0.14) * g.s;
      const dx = Math.cos(a);
      const dz = Math.sin(a);
      const wd = len * 0.3;
      const B = [g.x, 0.02, g.z];
      const L = [g.x + dx * len * 0.55 - dz * wd, 0.1 * g.s, g.z + dz * len * 0.55 + dx * wd];
      const R = [g.x + dx * len * 0.55 + dz * wd, 0.1 * g.s, g.z + dz * len * 0.55 - dx * wd];
      const T = [g.x + dx * len, 0.06 * g.s, g.z + dz * len];
      put(...B, deep);
      put(...R, deep, 1.15);
      put(...L, deep, 1.15);
      put(...L, light);
      put(...R, light);
      put(...T, light, 1.1);
    }
  }
  const caps = ['#e5484d', '#d9a066', '#f2e2c4', '#e5484d'].map((h) => lin(h));
  const stemCol = lin('#f4ead6');
  for (const g of mushrooms) {
    const cap = caps[Math.floor(r() * caps.length)];
    const hgt = 0.09 * g.s;
    const sr = 0.022 * g.s;
    const cr = 0.075 * g.s;
    for (let k = 0; k < 6; k++) {
      const a0 = (k / 6) * 6.283;
      const a1 = ((k + 1) / 6) * 6.283;
      const x0 = Math.cos(a0);
      const z0 = Math.sin(a0);
      const x1 = Math.cos(a1);
      const z1 = Math.sin(a1);
      // the stem (three of the six sides are enough to read from above) and the cap
      if (k % 2 === 0) {
        put(g.x + x0 * sr, 0, g.z + z0 * sr, stemCol);
        put(g.x + x1 * sr, hgt, g.z + z1 * sr, stemCol);
        put(g.x + x1 * sr, 0, g.z + z1 * sr, stemCol, 0.85);
      }
      put(g.x + x0 * cr, hgt, g.z + z0 * cr, cap, 0.8);
      put(g.x, hgt + 0.06 * g.s, g.z, cap, 1.15);
      put(g.x + x1 * cr, hgt, g.z + z1 * cr, cap, 0.8);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos.subarray(0, n * 3), 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col.subarray(0, n * 3), 3, true));
  // Lit as if every blade faced up, like the lawn under it, whichever side is seen: the plants sit in the
  // grass instead of flickering dark and light as the camera turns
  const material = windy(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), {
    bend: 0.9,
    more: (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );');
    },
  });
  const m = new THREE.Mesh(geo, material);
  m.castShadow = false;
  m.receiveShadow = true;
  geo.computeBoundingSphere();
  return m;
}
