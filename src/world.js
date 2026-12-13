import * as THREE from 'three';
import { mat, umat, mesh, rng, canvasTexture, roundRect, FONT } from './util.js';
import { decorateGround } from './engine/ground.js';
import { PLACES, padOf } from './engine/manifest.js';
import { WIND, windy, windyDepth, updateWind } from './world/wind.js';
import { buildSea } from './world/sea.js';
import { paintGround, paintUnderPlants, buildGroundCover } from './world/turf.js';
import { buildAmbient, AMBIENT_TIME } from './world/ambient.js';
import { shadowOnly, shadowProxy, shadowProxyStats, shadowSwitch } from './world/shadowproxy.js';
import { cullables } from './world/cull.js';

// Flat strips on the ground (path, roads, the golden trail) overlap at crossings. Instead of tiny height
// differences, which flicker, they skip the depth write and are drawn in a fixed order on top of the grass.
const LAYER = { border: 1, curb: 2, path: 3, road: 4, trail: 5 };
function groundLayer(m) {
  m.depthWrite = false;
  m.polygonOffset = true;
  m.polygonOffsetFactor = -2;
  m.polygonOffsetUnits = -2;
  return m;
}
function layered(m, order) {
  m.renderOrder = order;
  return m;
}

// World frame: y up, ground at y = 0, the camera looks toward -Z.
// Roji's home stands in the middle of the island, with the weekend journey as a loop round it: the path
// leaves the home's pad south, runs west past Weekend 1, up the west side, east along the north row
// (Weekends 2 to 5), down the east side and back west past Weekend 6 and the Coming soon stop. A town path
// crosses the loop through the home's pad (YumYum to the west, the Play Park to the east) and carries on
// as the west and east streets. The city sits all round: the first street to the north (the ski hill at
// the north end), the seaside promenade on the south shore, and streets and lanes in between.

const ORIGIN = new THREE.Vector3();
export const ISLAND = { cx: 4, cz: -2.7, hx: 104, hz: 74.25, r: 18 };

// Widths in metres: city road asphalt and asphalt plus curbs, the sand path and its darker border.
export const ROAD = { asphalt: 5, curb: 6.2 };
export const PATH = { sand: 3, border: 3.6 };

// City streets, as straight polylines [x, z]. Places from src/engine/manifest.js sit along them, each with
// its front at least 2 m back from the curb.
export const CITY_ROADS = [
  [[-96, -38.2], [104, -38.2]], // first street, behind the north row of the journey
  [[5.65, -21.6], [5.65, -38.2]], // the quiet street up to the snow
  [[-34.8, 2], [-96, 2]], // west street: the town path carried on to Odeh's hill
  [[46.8, 2], [104, 2]], // east street, out to the football pitch and Tech Hub
  [[-67.6, -38.2], [-67.6, 2]], // west avenue
  [[0, 21.6], [0, 66.75]], // south road: from the end of the journey down to the sea
  [[-54.8, 2], [-54.8, 66.75]], // west avenue, south part
  [[67.6, 2], [67.6, 66.75]], // east avenue, south part
  [[67.6, 32], [100, 32]], // east lane to the school
  [[-86, 66.75], [100, 66.75]], // seaside promenade, past the park and the harbour
];

// The snowy north end: the ski hill (src/engine/manifest.js) and a margin round it, out to the north shore.
const SKI = PLACES.find((p) => p.id === 'ski');
export const SNOW = { x0: SKI.slot[0] - SKI.size[0] / 2 - 4, x1: SKI.slot[0] + SKI.size[0] / 2 + 4, z0: ISLAND.cz - ISLAND.hz - 12, z1: SKI.slot[1] + SKI.size[1] / 2 + 1.5 };
export const SNOW_LINE = SNOW.z1; // the snow field's front edge (toward +Z)
// Is (x, z) in the snow? margin grows the field (a margin of 4 keeps flowers 4 m away).
export const snowAt = (x, z, margin = 0) => x > SNOW.x0 - margin && x < SNOW.x1 + margin && z < SNOW.z1 + margin;

export const PADS = {
  home: [0, 2],
  cinema: [-12, 20],
  horse: [-24, -20],
  fencing: [-3, -20],
  boardgames: [15.3, -20],
  clay: [37.3, -20],
  drawing: [22, 20],
  next: [7, 20],
  yumyum: [-21, 2],
  plaza: [23.5, 2],
};
// Only used when the home place has no garage of its own
export const CAR_SPOT = [-6.5, 4.8];
// The loop's corners between the pads (the journey path is a Catmull-Rom curve through all of them)
const SPUR = [[0, 10], [-3, 18.8]]; // from the home's pad down to the south side
const WEST = [[-26, 20.6], [-33, 14], [-33.4, 2], [-32.6, -13], [-27, -19.6]];
const EAST = [[42.5, -18.8], [45.6, -11], [45, 6], [43.6, 15], [37, 20.4]];
const LOOP_END = [1.2, 20.2]; // back where the spur came down
export const FUTURE = [
  [15, 34.5],
  [29, 35],
];
const FUTURE_END = [38, 32];
export const DIORAMA_OFFSET = -6.2; // dioramas sit behind their pad (toward -Z)

// Distance from (x, z) to the nearest city road's centre line.
export function roadLineDistance(x, z) {
  let best = Infinity;
  for (const line of CITY_ROADS) {
    for (let i = 0; i < line.length - 1; i++) {
      const [ax, az] = line[i];
      const [bx, bz] = line[i + 1];
      const dx = bx - ax;
      const dz = bz - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
    }
  }
  return best;
}

export function islandSdf(x, z) {
  const { cx, cz, hx, hz, r } = ISLAND;
  const qx = Math.abs(x - cx) - (hx - r);
  const qz = Math.abs(z - cz) - (hz - r);
  const ox = Math.max(qx, 0);
  const oz = Math.max(qz, 0);
  return Math.hypot(ox, oz) + Math.min(Math.max(qx, qz), 0) - r;
}

// How far the shore bulges out of the rounded box toward (x, z), 0 .. 1 m: the same wobble the outline is
// drawn with, so the walkable edge (main.js islandBounds) can follow the bank that is seen.
export function shoreWobble(x, z) {
  const a = Math.atan2(z - ISLAND.cz, x - ISLAND.cx);
  return 0.5 + (Math.sin(a * 7) * 0.45 + Math.sin(a * 13 + 1.3) * 0.25 + Math.sin(a * 3 + 0.5) * 0.3) * 0.5;
}

function islandOutline(n = 220, wobble = true) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    let lo = 0;
    let hi = 140;
    for (let k = 0; k < 30; k++) {
      const mid = (lo + hi) / 2;
      if (islandSdf(ISLAND.cx + dx * mid, ISLAND.cz + dz * mid) < 0) lo = mid;
      else hi = mid;
    }
    // The shore only ever bulges out of the rounded box (0 .. 1 m), so roads near it never hang over the sea
    const w = wobble ? 0.5 + (Math.sin(a * 7) * 0.45 + Math.sin(a * 13 + 1.3) * 0.25 + Math.sin(a * 3 + 0.5) * 0.3) * 0.5 : 0;
    const rr = lo + w;
    pts.push(new THREE.Vector2(ISLAND.cx + dx * rr, ISLAND.cz + dz * rr));
  }
  return pts;
}

// Shape points are (x, -z) so that a -90 degree X rotation lays them on the ground.
function shapeFrom(points, scaleOut = 0) {
  const s = new THREE.Shape();
  points.forEach((p, i) => {
    const dx = p.x - ISLAND.cx;
    const dz = p.y - ISLAND.cz;
    const len = Math.hypot(dx, dz) || 1;
    const x = p.x + (dx / len) * scaleOut;
    const z = p.y + (dz / len) * scaleOut;
    if (i === 0) s.moveTo(x, -z);
    else s.lineTo(x, -z);
  });
  s.closePath();
  return s;
}

export class World {
  constructor(scene) {
    this.scene = scene;
    this.colliders = []; // { type: 'circle', x, z, r } or { type: 'box', x, z, hw, hd }
    this.animated = [];
    this.statics = new THREE.Group(); // static props, merged once everything is placed
    this.snow = SNOW; // the snow field round the ski hill, for the minimap
    scene.add(shadowSwitch(), this.statics); // the switch first: see src/world/shadowproxy.js
    this.shadowStats = shadowProxyStats; // (for tools)
    this.outline = islandOutline();
    this.buildPath();
    this.buildIsland();
    this.buildWater();
    this.buildPathMeshes();
    this.buildCityRoads();
    this.buildLamps();
    this.buildLampHalos();
  }

  addCollider(c) {
    this.colliders.push(c);
  }

  // ---------------------------------------------------------------- path
  buildPath() {
    const P = (p) => new THREE.Vector3(p[0], 0, p[1]);
    const main = [PADS.home, ...SPUR, PADS.cinema, ...WEST, PADS.horse, PADS.fencing, PADS.boardgames, PADS.clay, ...EAST, PADS.drawing, PADS.next, LOOP_END].map(P);
    this.curve = new THREE.CatmullRomCurve3(main, false, 'centripetal');
    this.futureCurve = new THREE.CatmullRomCurve3([P(PADS.next), P([8.5, 28]), P(FUTURE[0]), P(FUTURE[1]), P(FUTURE_END)], false, 'centripetal');
    // Town path across the loop: the west side -> Roji's YumYum -> home -> Play Park -> the east side
    this.townCurve = new THREE.CatmullRomCurve3(
      // it crosses the home's pad a little south of its middle, clear of the mailbox by the gate
      [P(WEST[2]), P([-27, 2.4]), P(PADS.yumyum), P([-11, 2.7]), P([0, 2.6]), P([11, 2.7]), P(PADS.plaza), P([36, 2.4]), P([45.3, 2])],
      false,
      'centripetal',
    );
    this.townSamples = this.townCurve.getSpacedPoints(Math.ceil(this.townCurve.getLength() * 3));
    const len = this.curve.getLength();
    this.samples = this.curve.getSpacedPoints(Math.ceil(len * 3));
    this.futureSamples = this.futureCurve.getSpacedPoints(Math.ceil(this.futureCurve.getLength() * 3));
    // Sample index nearest each pad, for the progress trail
    this.padIndex = {};
    for (const [id, [x, z]] of Object.entries(PADS)) {
      if (id === 'yumyum' || id === 'plaza') continue;
      let best = 0;
      let bd = Infinity;
      this.samples.forEach((s, i) => {
        const d = (s.x - x) ** 2 + (s.z - z) ** 2;
        if (d < bd) {
          bd = d;
          best = i;
        }
      });
      this.padIndex[id] = best;
    }
  }

  // Distance to the nearest centre line of the sand paths (and, with roads, of the city roads too).
  distanceToPath(x, z, includeFuture = true, roads = true) {
    let best = Infinity;
    const all = [this.samples, this.townSamples, ...(includeFuture ? [this.futureSamples] : []), ...(roads ? this.cityRoads || [] : [])];
    for (const list of all) {
      for (let i = 0; i < list.length; i += 2) {
        const s = list[i];
        const d = (s.x - x) ** 2 + (s.z - z) ** 2;
        if (d < best) best = d;
      }
    }
    return Math.sqrt(best);
  }

  // Triangle strip along a list of points, lying on the ground.
  ribbon(points, width, y) {
    const pos = [];
    const uv = [];
    const idx = [];
    let dist = 0;
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const a = points[Math.max(0, i - 1)];
      const b = points[Math.min(points.length - 1, i + 1)];
      const tx = b.x - a.x;
      const tz = b.z - a.z;
      const tl = Math.hypot(tx, tz) || 1;
      const nx = -tz / tl;
      const nz = tx / tl;
      if (i > 0) dist += p.distanceTo(points[i - 1]);
      pos.push(p.x + nx * width * 0.5, y, p.z + nz * width * 0.5, p.x - nx * width * 0.5, y, p.z - nz * width * 0.5);
      uv.push(dist, 0, dist, 1);
      if (i < points.length - 1) {
        const k = i * 2;
        idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  buildPathMeshes() {
    // Soft darker border, then the sand path on top
    const borderMat = groundLayer(mat('#cfb27e', { rough: 1 }));
    const sandMat = groundLayer(mat('#f3dfb4', { rough: 1 }));
    const border = layered(mesh(this.ribbon(this.samples, PATH.border, 0.02), borderMat, { cast: false }), LAYER.border);
    const path = layered(mesh(this.ribbon(this.samples, PATH.sand, 0.035), sandMat, { cast: false }), LAYER.path);
    this.scene.add(border, path);
    const townBorder = layered(mesh(this.ribbon(this.townSamples, PATH.border, 0.02), borderMat, { cast: false }), LAYER.border);
    const townPath = layered(mesh(this.ribbon(this.townSamples, PATH.sand, 0.035), sandMat, { cast: false }), LAYER.path);
    this.scene.add(townBorder, townPath);

    // Golden trail that grows as weekends are stamped
    this.trailMat = new THREE.MeshStandardMaterial({ color: '#ffd166', emissive: '#ffb347', emissiveIntensity: 0.55, roughness: 0.5 });
    groundLayer(this.trailMat);
    this.trail = layered(mesh(this.ribbon(this.samples, 0.7, 0.05), this.trailMat, { cast: false }), LAYER.trail);
    this.trail.geometry.setDrawRange(0, 0);
    this.trailShown = 0;
    this.trailTarget = 0;
    this.scene.add(this.trail);

    // Pebble edging
    const r = rng(7);
    const pebbleGeo = new THREE.SphereGeometry(0.16, 7, 4); // a pebble is a few pixels wide: this reads the same with half the triangles
    const pebbles = [];
    for (let i = 4; i < this.samples.length - 2; i += 3) {
      const p = this.samples[i];
      const q = this.samples[i + 1];
      const tx = q.x - p.x;
      const tz = q.z - p.z;
      const tl = Math.hypot(tx, tz) || 1;
      for (const side of [1, -1]) {
        if (r() < 0.25) continue;
        const x = p.x + (-tz / tl) * (PATH.border / 2) * side;
        const z = p.z + (tx / tl) * (PATH.border / 2) * side;
        // None on a crossing: where the town path, a road or another stretch of the loop meets this one
        if (roadLineDistance(x, z) < ROAD.curb / 2 + 0.3) continue;
        if (this.townSamples.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < 1.7 ** 2)) continue;
        if (this.samples.some((t, j) => Math.abs(j - i) > 12 && (t.x - x) ** 2 + (t.z - z) ** 2 < 1.7 ** 2)) continue;
        pebbles.push([x, z, 0.7 + r() * 0.6]);
      }
    }
    const pim = new THREE.InstancedMesh(pebbleGeo, mat('#e6dccb', { rough: 0.9 }), pebbles.length);
    const m4 = new THREE.Matrix4();
    const q4 = new THREE.Quaternion();
    pebbles.forEach(([x, z, s], i) => {
      m4.compose(new THREE.Vector3(x, 0.03, z), q4, new THREE.Vector3(s, s * 0.45, s));
      pim.setMatrixAt(i, m4);
    });
    pim.receiveShadow = true;
    this.scene.add(pim);

    // The unbuilt road: stepping stones toward future weekends
    const stoneGeo = new THREE.CylinderGeometry(0.42, 0.46, 0.08, 14);
    const stoneMat = mat('#e9dcc3', { rough: 1 });
    const stones = [];
    for (let i = 8; i < this.futureSamples.length; i += 4) stones.push(this.futureSamples[i]);
    const sim = new THREE.InstancedMesh(stoneGeo, stoneMat, stones.length);
    stones.forEach((p, i) => {
      const s = 0.8 + r() * 0.4;
      m4.compose(new THREE.Vector3(p.x + (r() - 0.5) * 0.4, 0.04, p.z + (r() - 0.5) * 0.4), q4, new THREE.Vector3(s, 1, s));
      sim.setMatrixAt(i, m4);
    });
    sim.receiveShadow = true;
    this.scene.add(sim);
  }

  // Grow the golden trail to the given pad (null = none).
  setTrailTo(padId) {
    this.trailTarget = padId ? this.padIndex[padId] : 0;
  }

  // ---------------------------------------------------------------- island
  buildIsland() {
    const shape = shapeFrom(this.outline);

    // Cliff body with a vertical colour fade
    const depth = 3.4;
    const bodyGeo = new THREE.ExtrudeGeometry(shapeFrom(this.outline, -0.2), {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.5,
      bevelSize: 0.7,
      bevelSegments: 4,
      curveSegments: 1,
    });
    bodyGeo.rotateX(-Math.PI / 2);
    bodyGeo.translate(0, -depth - 0.6, 0);
    const colors = [];
    const top = new THREE.Color('#d9a066');
    const bottom = new THREE.Color('#9a6442');
    const c = new THREE.Color();
    const pos = bodyGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const k = THREE.MathUtils.clamp((pos.getY(i) + depth + 1) / (depth + 0.6), 0, 1);
      c.copy(bottom).lerp(top, k);
      const band = Math.sin(pos.getY(i) * 5.5) * 0.03;
      colors.push(c.r + band, c.g + band, c.b + band);
    }
    bodyGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const body = mesh(bodyGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), { cast: false });
    this.scene.add(body);

    // Grass lip with a rounded edge
    const lipGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.25,
      bevelEnabled: true,
      bevelThickness: 0.22,
      bevelSize: 0.35,
      bevelSegments: 4,
      curveSegments: 1,
    });
    lipGeo.rotateX(-Math.PI / 2);
    lipGeo.translate(0, -0.5, 0);
    const lipMat = umat('#86c35c', { rough: 0.95 });
    const lip = mesh(lipGeo, lipMat, { cast: false });
    this.scene.add(lip);

    // Painted top surface: mottled grass
    const X0 = ISLAND.cx - ISLAND.hx - 4;
    const Z0 = ISLAND.cz - ISLAND.hz - 4;
    const W = ISLAND.hx * 2 + 8;
    const H = ISLAND.hz * 2 + 8;
    const r = rng(3);
    let paint = null;
    const tex = canvasTexture(2048, 2048, (ctx, w, h) => {
      ctx.fillStyle = '#9ad06a';
      ctx.fillRect(0, 0, w, h);
      const blobs = [
        ['rgba(126,190,88,0.35)', 420, 40, 140],
        ['rgba(176,222,120,0.35)', 360, 28, 110],
        ['rgba(110,176,84,0.25)', 240, 14, 60],
        ['rgba(206,232,140,0.25)', 500, 8, 28],
      ];
      for (const [col, n, rmin, rr] of blobs) {
        ctx.fillStyle = col;
        for (let i = 0; i < n; i++) {
          ctx.beginPath();
          ctx.ellipse(r() * w, r() * h, rmin + r() * rr, (rmin + r() * rr) * (0.5 + r() * 0.5), r() * 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // Speckles
      for (let i = 0; i < 16000; i++) {
        ctx.fillStyle = r() < 0.5 ? 'rgba(90,150,70,0.22)' : 'rgba(230,245,170,0.25)';
        ctx.fillRect(r() * w, r() * h, 2 + r() * 3, 2 + r() * 3);
      }
      // The rest is drawn in world metres: colour fields, and worn fringes along the paths and roads
      // (by the canvas's size now, not the size it was made with: a phone makes it smaller once it is uploaded)
      const cw = () => ctx.canvas.width;
      const ch = () => ctx.canvas.height;
      paint = { ctx, set: () => ctx.setTransform(cw() / W, 0, 0, ch() / H, (-X0 * cw()) / W, (-Z0 * ch()) / H) };
      ctx.save();
      paint.set();
      paintGround(ctx, { x0: X0, z0: Z0, w: W, h: H }, {
        paths: [this.samples, this.townSamples],
        trails: [this.futureSamples],
        roads: CITY_ROADS.map((l) => l.map(([x, z]) => ({ x, z }))),
        pathWidth: PATH.border,
        roadWidth: ROAD.curb,
      });
      ctx.restore();
    });
    // Kept until the plants are placed: their shade is painted on the same picture (scatterNature)
    this.groundPaint = { ...paint, tex };
    const topGeo = new THREE.ShapeGeometry(shape, 1);
    const uv = topGeo.attributes.uv;
    const tp = topGeo.attributes.position;
    for (let i = 0; i < tp.count; i++) {
      const x = tp.getX(i);
      const z = -tp.getY(i);
      uv.setXY(i, (x - X0) / W, 1 - (z - Z0) / H);
    }
    topGeo.rotateX(-Math.PI / 2);
    tex.anisotropy = 4;
    const topMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 });
    // The grass is pushed back a little in depth: the paths and roads lie only a few centimetres above it,
    // and on some phone GPUs that is too close to tell apart far from the camera (the road breaks up).
    // Place floors laid flat on the ground win over it too.
    // The grass lip and the cliff lie just under this surface (3 cm and 10 cm). They are pushed back by the
    // same amount: pushed back alone, the painted ground fell behind the plain lip from the middle of the
    // screen outward (the push grows with distance), and the far lawn showed the lip's flat colour.
    for (const m of [topMat, lipMat, body.material]) {
      m.polygonOffset = true;
      m.polygonOffsetFactor = 2;
      m.polygonOffsetUnits = 4;
    }
    const topMesh = mesh(topGeo, topMat, { cast: false });
    this.scene.add(topMesh);
    this.ground = topMesh;
    // Places can cut holes (a sunken pool) and paint the ground (snow, a pitch)
    this.groundFx = decorateGround([topMat, lipMat, body.material]);
    this.groundFx.addTint((SNOW.x0 + SNOW.x1) / 2, (SNOW.z0 + SNOW.z1) / 2, (SNOW.x1 - SNOW.x0) / 2, (SNOW.z1 - SNOW.z0) / 2, '#f2f6fb', 3);
  }

  buildWater() {
    // One plane; its shader paints the shallows, the foam at the shore, the swell and the glints (src/world/sea.js)
    this.sea = buildSea(ISLAND, AMBIENT_TIME);
    this.water = this.sea.water;
    this.scene.add(this.water);
  }

  // Soft halos around every street lamp, shown from dusk to dawn (one draw call).
  buildLampHalos() {
    const n = this.lampHeads.length;
    const pos = new Float32Array(n * 3);
    this.lampHeads.forEach((p, i) => pos.set([p.x, p.y, p.z], i * 3));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const tex = canvasTexture(128, 128, (ctx) => {
      const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, 'rgba(255,236,180,1)');
      g.addColorStop(0.25, 'rgba(255,214,140,0.55)');
      g.addColorStop(1, 'rgba(255,200,120,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
    });
    this.haloMat = new THREE.PointsMaterial({ size: 3.2, map: tex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false });
    this.halos = new THREE.Points(geo, this.haloMat);
    this.halos.visible = false;
    this.halos.frustumCulled = false;
    this.scene.add(this.halos);
  }

  // Night look for the island. k: 0 day .. 1 full night (lamps on).
  setGlow(k, water, cloud, cloudI) {
    this.nightGlow = k;
    this.lampGlowMat.emissiveIntensity = 1.4 + k * 1.6;
    if (this.haloMat) {
      this.haloMat.opacity = k * 0.9;
      this.halos.visible = k > 0.02;
    }
    this.water.material.color.copy(water);
    this.cloudMat.emissive.copy(cloud);
    this.cloudMat.emissiveIntensity = cloudI;
  }

  buildCityRoads() {
    const roadTex = canvasTexture(256, 64, (ctx, w, h) => {
      ctx.fillStyle = '#c9c2d4';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 260; i++) {
        ctx.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(80,70,100,0.06)';
        ctx.fillRect(Math.random() * w, Math.random() * h, 3, 3);
      }
      // A dashed centre line about 0.3 m wide whatever the road's width
      const line = Math.max(2, Math.round((h * 0.3) / ROAD.asphalt));
      ctx.fillStyle = '#fffaf0';
      ctx.fillRect(0, h / 2 - line / 2, w * 0.45, line);
    });
    roadTex.wrapS = THREE.RepeatWrapping;
    roadTex.repeat.set(0.25 * (3.1 / ROAD.asphalt), 1); // dashes and speckles grow with the road
    roadTex.anisotropy = 8; // the centre line and speckles stay steady when seen at a shallow angle
    const roadMat = groundLayer(new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.9 }));
    const curbMat = groundLayer(mat('#efe6da', { rough: 0.9 }));
    this.cityRoads = [];
    CITY_ROADS.forEach((line, i) => {
      const pts = [];
      for (let k = 0; k < line.length - 1; k++) {
        const a = new THREE.Vector3(line[k][0], 0, line[k][1]);
        const b = new THREE.Vector3(line[k + 1][0], 0, line[k + 1][1]);
        const n = Math.max(1, Math.ceil(a.distanceTo(b) * 3));
        for (let j = k === 0 ? 0 : 1; j <= n; j++) pts.push(a.clone().lerp(b, j / n));
      }
      this.cityRoads.push(pts);
      // All curbs go down first and all asphalt on top, so crossings join cleanly
      this.scene.add(layered(mesh(this.ribbon(pts, ROAD.curb, 0.03), curbMat, { cast: false }), LAYER.curb));
      this.scene.add(layered(mesh(this.ribbon(pts, ROAD.asphalt, 0.032), roadMat, { cast: false }), LAYER.road));
    });
  }

  buildLamps() {
    const postMat = mat('#40594d', { rough: 0.5, metal: 0.3 });
    const glow = mat('#fff1c7', { emissive: '#ffd27a', ei: 1.4, rough: 0.3 });
    this.lampGlowMat = glow;
    this.lampHeads = [];
    const postGeo = new THREE.CylinderGeometry(0.06, 0.09, 2.2, 8);
    const headGeo = new THREE.SphereGeometry(0.2, 14, 10);
    const capGeo = new THREE.ConeGeometry(0.24, 0.22, 10);
    let side = 1;
    const step = 27; // samples between lamps (about 9 units)
    for (let i = 14; i < this.samples.length - 6; i += step) {
      const p = this.samples[i];
      const nearPad = Object.values(PADS).some(([x, z]) => Math.hypot(p.x - x, p.z - z) < 5); // the pad, its sign and the stop's front
      if (nearPad) continue;
      const q = this.samples[i + 1];
      const tx = q.x - p.x;
      const tz = q.z - p.z;
      const tl = Math.hypot(tx, tz) || 1;
      const x = p.x + (-tz / tl) * (PATH.border / 2 + 0.45) * side;
      const z = p.z + (tx / tl) * (PATH.border / 2 + 0.45) * side;
      side *= -1;
      // Not on a road, the town path or another stretch of the loop
      if (roadLineDistance(x, z) < ROAD.curb / 2 + 0.4) continue;
      if (this.townSamples.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < 2.1 ** 2)) continue;
      if (this.samples.some((t, j) => Math.abs(j - i) > 12 && (t.x - x) ** 2 + (t.z - z) ** 2 < 2.1 ** 2)) continue;
      const g = new THREE.Group();
      const post = mesh(postGeo, postMat);
      post.position.y = 1.1;
      const head = mesh(headGeo, glow, { cast: false });
      head.position.y = 2.32;
      const cap = mesh(capGeo, postMat);
      cap.position.y = 2.55;
      const base = mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.18, 10), postMat);
      base.position.y = 0.09;
      g.add(post, head, cap, base);
      g.position.set(x, 0, z);
      this.statics.add(g);
      this.lampHeads.push(new THREE.Vector3(x, 2.32, z));
      this.addCollider({ type: 'circle', x, z, r: 0.2 });
    }
    // Street lamps along the city streets
    for (const pts of this.cityRoads) {
      for (let i = 20; i < pts.length - 10; i += 48) {
        const p = pts[i];
        const q = pts[i + 1];
        const tl = Math.hypot(q.x - p.x, q.z - p.z) || 1;
        const x = p.x + (-(q.z - p.z) / tl) * (ROAD.curb / 2 + 0.5) * side;
        const z = p.z + ((q.x - p.x) / tl) * (ROAD.curb / 2 + 0.5) * side;
        side *= -1;
        if (this.distanceToPath(x, z, false, false) < PATH.border / 2 + 0.5) continue;
        if (roadLineDistance(x, z) < ROAD.curb / 2 + 0.4) continue; // on a crossing road
        if (PLACES.some((pl) => !pl.dev && Math.abs(x - pl.slot[0]) < pl.size[0] / 2 + 0.8 && Math.abs(z - pl.slot[1]) < pl.size[1] / 2 + 0.8)) continue;
        if (PLACES.some((pl) => !pl.dev && Math.hypot(x - padOf(pl)[0], z - padOf(pl)[1]) < 3.2)) continue;
        const g = new THREE.Group();
        const post = mesh(postGeo, postMat);
        post.position.y = 1.1;
        const head = mesh(headGeo, glow, { cast: false });
        head.position.y = 2.32;
        const cap = mesh(capGeo, postMat);
        cap.position.y = 2.55;
        g.add(post, head, cap);
        g.position.set(x, 0, z);
        this.statics.add(g);
        this.lampHeads.push(new THREE.Vector3(x, 2.32, z));
        this.addCollider({ type: 'circle', x, z, r: 0.2 });
      }
    }
  }

  // ---------------------------------------------------------------- nature
  // keepOut: list of { x, z, r } areas reserved for buildings and stations.
  // rects: list of { x, z, hw, hd } footprints of places, kept clear too.
  scatterNature(keepOut, rects = []) {
    const r = rng(11);
    // gap: open ground kept between the plant and the edge of a sand path or a road's curb
    const free = (x, z, gap, edge = 1.6) => {
      if (islandSdf(x, z) > -edge) return false;
      for (const k of keepOut) if (Math.hypot(x - k.x, z - k.z) < k.r) return false;
      for (const k of rects) if (Math.abs(x - k.x) < k.hw && Math.abs(z - k.z) < k.hd) return false;
      if (roadLineDistance(x, z) < ROAD.curb / 2 + gap + 0.3) return false;
      if (this.distanceToPath(x, z, true, false) < PATH.sand / 2 + gap) return false;
      return true;
    };
    const snowy = (x, z) => snowAt(x, z);
    // Instanced meshes split into 32 m map tiles, so tiles off screen (and out of the shadow box) are skipped.
    const tiles = new Map();
    const tileBox = new THREE.Box3();
    const tileSize = new THREE.Vector3();
    const chunked = (geo, material, list, write, { cast = true, receive = true, cell = 32, depth = null, origin = 0, shadowGeo = null } = {}) => {
      const cells = new Map();
      for (const it of list) {
        const key = Math.floor((it.x + origin) / cell) + ',' + Math.floor((it.z + origin) / cell);
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(it);
      }
      const out = [];
      for (const [key, items] of cells) {
        // every kind of plant of one tile under one group: a tile out of sight is skipped as one object
        const tileKey = cell + ':' + key;
        let tile = tiles.get(tileKey);
        if (!tile) {
          tile = { group: new THREE.Group(), bounds: new THREE.Box3() };
          tile.group.matrixAutoUpdate = false;
          tiles.set(tileKey, tile);
          this.scene.add(tile.group);
          cullables.push(tile);
        }
        const im = new THREE.InstancedMesh(geo, material, items.length);
        items.forEach((it, i) => write(im, i, it));
        im.castShadow = cast;
        im.receiveShadow = receive;
        if (depth) im.customDepthMaterial = depth; // the shadow sways with the plant
        im.computeBoundingSphere();
        tile.group.add(im);
        tile.bounds.union(tileBox.setFromCenterAndSize(im.boundingSphere.center, tileSize.setScalar(im.boundingSphere.radius * 2 + 3))); // (3 m: the sway)
        out.push(im);
        // shadowGeo: a lighter shape for the shadow map, on the same instances (their matrices are shared)
        if (shadowGeo && cast) {
          const sh = new THREE.InstancedMesh(shadowGeo, material, items.length);
          sh.instanceMatrix = im.instanceMatrix;
          if (depth) sh.customDepthMaterial = depth;
          sh.boundingSphere = im.boundingSphere;
          sh.matrixAutoUpdate = false;
          im.castShadow = false;
          tile.group.add(shadowOnly(sh));
        }
        im.matrixAutoUpdate = false; // (it stands at the origin for good)
      }
      return out;
    };
    // Flower heads, stems and grass blades are 8 to 20 triangles each and cast nothing: in 64 m tiles a view
    // draws about four of each instead of ten, for a few thousand more triangles off screen
    const SMALL_CELL = 64;
    const B = ISLAND;
    const randPoint = () => [B.cx + (r() * 2 - 1) * B.hx, B.cz + (r() * 2 - 1) * B.hz];
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const v = new THREE.Vector3();
    const s = new THREE.Vector3();
    const e = new THREE.Euler();
    // Variety (shapes, extra parts, small plants) rolls its own dice, so the places the main dice give
    // every tree, bush, flower and rock, and with them the colliders, stay exactly as they were
    const rv = rng(4711);
    const col3 = new THREE.Color();
    // How much each kind of plant leans in the wind (src/world/wind.js); these materials are the plants' own
    const SWAY = { trunk: { bend: 0.02 }, leaf: { bend: 0.02, flutter: 0.02 }, pine: { bend: 0.017, flutter: 0.008 }, bush: { bend: 0.07, flutter: 0.012 }, small: { bend: 0.9 } };
    WIND.uStill.value.set(SNOW.x0, SNOW.x1, SNOW.z1, 0.25);

    // Trees
    const trees = [];
    for (let tries = 0; tries < 16000 && trees.length < 330; tries++) {
      const [x, z] = randPoint();
      if (!free(x, z, 1.9, 2.2)) continue;
      if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < 2.3)) continue;
      const roll = r();
      trees.push({ x, z, s: 0.8 + r() * 0.5, kind: snowy(x, z) ? 'pine' : roll < 0.55 ? 'round' : roll < 0.85 ? 'pine' : 'blossom', rot: r() * 6.28, snow: snowy(x, z) });
    }
    const trunkGeo = new THREE.CylinderGeometry(0.12, 0.18, 1.3, 7);
    trunkGeo.translate(0, 0.65, 0);
    const ballGeo = new THREE.IcosahedronGeometry(1, 2);
    // In the shadow map (4.5 cm a texel) a canopy of 80 triangles has the outline of the 180-triangle one
    const ballShadowGeo = new THREE.IcosahedronGeometry(1, 1);
    const coneGeo = new THREE.ConeGeometry(1, 1.4, 8);
    const balls = [];
    const moreBalls = []; // parts the variety adds: turned by its own dice
    const cones = [];
    const greens = ['#6dbb58', '#5aa84f', '#84c95f', '#77c05a', '#93c85a', '#62b062', '#a3cf62', '#4f9c56'];
    const pinks = ['#f6a5c0', '#f9bfd2', '#f28db0', '#fbd3e0', '#f7b3a8', '#e9a6d6'];
    const pineGreens = [['#3f8a55', '#4d9a5f'], ['#3a8060', '#4a9270'], ['#4a8f52', '#5ba05c']];
    const cypressGreens = ['#3f7f52', '#47875a', '#3a7450'];
    const barks = ['#8b5e3c', '#8b5e3c', '#946844', '#7d5538', '#9a7150'];
    // More silhouettes on the same trunks. Each keeps its kind's low branches (or is slimmer), so the
    // collider worked out below for the kind still fits.
    for (const t of trees) {
      const roll = rv();
      if (t.kind === 'pine') t.shape = t.snow ? (roll < 0.7 ? 'pine' : 'spire') : roll < 0.5 ? 'pine' : roll < 0.76 ? 'spire' : 'cypress';
      else if (t.kind === 'round') t.shape = roll < 0.5 ? 'round' : roll < 0.8 ? 'egg' : 'full';
      else t.shape = roll < 0.72 ? 'blossom' : 'full';
      t.bark = barks[Math.floor(rv() * barks.length)];
    }
    chunked(trunkGeo, windy(umat('#ffffff', { rough: 0.9 }), SWAY.trunk), trees, (im, i, t) => {
      m4.compose(v.set(t.x, 0, t.z), q.setFromEuler(e.set(0, t.rot, 0)), s.set(t.s, t.s * (t.kind === 'pine' ? 0.9 : 1), t.s));
      im.setMatrixAt(i, m4);
      im.setColorAt(i, col3.set(t.bark));
    }, { depth: windyDepth(SWAY.trunk) });
    trees.forEach((t) => {
      if (t.shape === 'cypress') {
        // a tall slim column, like the cypresses round Amman
        const col = cypressGreens[Math.floor(rv() * cypressGreens.length)];
        moreBalls.push({ x: t.x, y: 1.9 * t.s, z: t.z, sc: [0.5 * t.s, 1.55 * t.s, 0.5 * t.s], col, rot: [0, rv() * 6.28, 0] });
      } else if (t.kind === 'pine') {
        const tiers = t.shape === 'spire' ? 4 : 3;
        const [low, high] = pineGreens[Math.floor(rv() * pineGreens.length)];
        for (let k = 0; k < tiers; k++) {
          const top = k === tiers - 1;
          const col = t.snow ? (top ? '#f7fbff' : k === tiers - 2 ? '#dfeef3' : '#5d9a78') : top ? high : low;
          if (tiers === 3) cones.push({ x: t.x, y: (1.3 + k * 0.62) * t.s, z: t.z, sc: (0.95 - k * 0.22) * t.s, col });
          else cones.push({ x: t.x, y: (1.3 + k * 0.6) * t.s, z: t.z, sc: (0.95 - k * 0.19) * t.s, col });
        }
      } else {
        const palette = t.kind === 'blossom' ? pinks : greens;
        const col = palette[Math.floor(r() * palette.length)];
        t.col = col;
        const sm = 0.92 * t.s;
        if (t.shape === 'egg') balls.push({ x: t.x, y: 2.15 * t.s, z: t.z, sc: [0.74 * t.s, 1.1 * t.s, 0.74 * t.s], col });
        else balls.push({ x: t.x, y: 1.85 * t.s, z: t.z, sc: [sm, sm * 0.92, sm], col });
        balls.push({ x: t.x + 0.5 * t.s, y: 1.55 * t.s, z: t.z + 0.25 * t.s, sc: [0.6 * t.s, 0.6 * t.s * 0.92, 0.6 * t.s], col });
        balls.push({ x: t.x - 0.45 * t.s, y: 1.6 * t.s, z: t.z - 0.2 * t.s, sc: [0.62 * t.s, 0.62 * t.s * 0.92, 0.62 * t.s], col });
        if (t.shape === 'full') {
          // a fuller, lumpier crown: one more lobe high up, a shade lighter
          const hi = '#' + col3.set(col).lerp(col3.clone().set(t.kind === 'blossom' ? '#ffe3ea' : '#c6e86e'), 0.22).getHexString();
          moreBalls.push({ x: t.x - 0.12 * t.s, y: 2.45 * t.s, z: t.z + 0.3 * t.s, sc: [0.6 * t.s, 0.55 * t.s, 0.6 * t.s], col: hi, rot: [rv(), rv(), rv()] });
        }
      }
      // The trunk, grown to the low branches a kid's head and shoulders would pass through (one circle)
      let reach = 0;
      if (t.kind === 'pine') {
        const low = Math.max(0.5, 0.635 * t.s); // bottom cone, widest at its base
        reach = (0.95 * (1.965 * t.s - low)) / 1.33;
      } else {
        const head = 1.35; // top of a kid's head
        const spread = (cy, rad, hh) => {
          const dy = Math.max(0, cy - head);
          return dy < hh ? rad * Math.sqrt(1 - (dy / hh) ** 2) : 0;
        };
        const main = spread(1.85 * t.s, 0.92 * t.s, 0.846 * t.s);
        const s1 = spread(1.55 * t.s, 0.6 * t.s, 0.552 * t.s);
        const s2 = spread(1.6 * t.s, 0.62 * t.s, 0.57 * t.s);
        reach = Math.max(main, s1 ? 0.56 * t.s + s1 : 0, s2 ? 0.49 * t.s + s2 : 0);
      }
      this.addCollider({ type: 'circle', x: t.x, z: t.z, r: Math.max(0.35 * t.s, reach - 0.2) });
    });
    for (const b of balls) b.rot = [r(), r(), r()];
    chunked(ballGeo, windy(umat('#ffffff', { rough: 0.85, flat: true }), SWAY.leaf), [...balls, ...moreBalls], (im, i, b) => {
      m4.compose(v.set(b.x, b.y, b.z), q.setFromEuler(e.set(...b.rot)), s.set(...b.sc));
      im.setMatrixAt(i, m4);
      im.setColorAt(i, col3.set(b.col));
    }, { depth: windyDepth(SWAY.leaf), shadowGeo: ballShadowGeo });
    chunked(coneGeo, windy(umat('#ffffff', { rough: 0.85, flat: true }), SWAY.pine), cones, (im, i, c) => {
      m4.compose(v.set(c.x, c.y, c.z), q.identity(), s.set(c.sc, c.sc, c.sc));
      im.setMatrixAt(i, m4);
      im.setColorAt(i, col3.set(c.col));
    }, { depth: windyDepth(SWAY.pine) });

    // Bushes
    const bushes = [];
    for (let tries = 0; tries < 12000 && bushes.length < 230; tries++) {
      const [x, z] = randPoint();
      if (!free(x, z, 0.9, 1.4) || snowy(x, z)) continue;
      bushes.push({ x, z, s: 0.35 + r() * 0.3 });
    }
    const bushParts = [];
    const blooms = []; // flower heads on the flowering bushes: drawn with the meadow's flower heads
    const flowerCols = ['#ff8fb1', '#ffffff', '#ffd75e', '#c7a6ff', '#ff6b6b', '#ffb36b'];
    bushes.forEach((b, i) => {
      const col = greens[i % greens.length];
      bushParts.push({ x: b.x, z: b.z, y: b.s * 0.55, sc: [b.s, b.s * 0.8, b.s], col });
      bushParts.push({ x: b.x + b.s * 0.7, z: b.z + b.s * 0.2, y: b.s * 0.4, sc: [b.s * 0.7, b.s * 0.6, b.s * 0.7], col });
      this.addCollider({ type: 'circle', x: b.x + b.s * 0.3, z: b.z, r: b.s * 0.9, h: b.s * 1.1 });
      // Two more kinds on the same footprint: a taller mound, and a bush in flower
      const roll = rv();
      if (roll < 0.22) bushParts.push({ x: b.x + b.s * 0.25, z: b.z - b.s * 0.1, y: b.s * 1.0, sc: [b.s * 0.6, b.s * 0.55, b.s * 0.6], col });
      else if (roll < 0.52) {
        const fc = flowerCols[Math.floor(rv() * flowerCols.length)];
        for (let k = 0; k < 6; k++) {
          const th = rv() * 6.283;
          const ph = 0.25 + rv() * 1.05;
          blooms.push({ x: b.x + Math.sin(ph) * Math.cos(th) * b.s, y: b.s * 0.55 + Math.cos(ph) * b.s * 0.8, z: b.z + Math.sin(ph) * Math.sin(th) * b.s, col: fc });
        }
      }
    });
    chunked(ballGeo, windy(umat('#ffffff', { rough: 0.9, flat: true }), SWAY.bush), bushParts, (im, i, b) => {
      m4.compose(v.set(b.x, b.y, b.z), q.identity(), s.set(...b.sc));
      im.setMatrixAt(i, m4);
      im.setColorAt(i, col3.set(b.col));
    }, { depth: windyDepth(SWAY.bush), shadowGeo: ballShadowGeo });

    // Flowers
    const flowers = [];
    for (let tries = 0; tries < 36000 && flowers.length < 2200; tries++) {
      const [x, z] = randPoint();
      if (!free(x, z, 0.6, 0.9) || snowAt(x, z, 4)) continue;
      // Cluster around a few patches
      const cluster = Math.sin(x * 0.35) * Math.cos(z * 0.4) + Math.sin(x * 0.11 + z * 0.17);
      if (cluster < 0.2 && r() > 0.25) continue;
      flowers.push({ x, z, col: flowerCols[Math.floor(r() * flowerCols.length)], h: 0.16 + r() * 0.14 });
    }
    const headGeo = new THREE.IcosahedronGeometry(0.085, 0);
    const stemGeo = new THREE.CylinderGeometry(0.012, 0.015, 1, 4);
    stemGeo.translate(0, 0.5, 0);
    // Flower heads follow the bend of whatever they stand on: a bush's blooms (y given) lean like the bush
    chunked(headGeo, windy(umat('#ffffff', { rough: 0.6, flat: true }), SWAY.small), flowers, (im, i, f) => {
      m4.compose(v.set(f.x, f.h, f.z), q.identity(), s.set(1, 0.75, 1));
      im.setMatrixAt(i, m4);
      im.setColorAt(i, col3.set(f.col));
    }, { cast: false, cell: SMALL_CELL });
    chunked(new THREE.OctahedronGeometry(0.1, 0), windy(umat('#ffffff', { rough: 0.6, flat: true }), SWAY.bush), blooms, (im, i, f) => {
      m4.compose(v.set(f.x, f.y, f.z), q.identity(), s.set(1, 0.8, 1));
      im.setMatrixAt(i, m4);
      im.setColorAt(i, col3.set(f.col));
    }, { cast: false, cell: 1e6, origin: 5e5 }); // one mesh for the whole island
    chunked(stemGeo, windy(umat('#ffffff'), SWAY.small), flowers, (im, i, f) => {
      m4.compose(v.set(f.x, 0, f.z), q.identity(), s.set(1, f.h, 1));
      im.setMatrixAt(i, m4);
      im.setColorAt(i, col3.set('#4f9a45'));
    }, { cast: false, cell: SMALL_CELL });
    this.flowerSpots = flowers;

    // Grass tufts
    const tuftGeo = new THREE.ConeGeometry(0.05, 0.36, 4);
    tuftGeo.translate(0, 0.18, 0);
    const tufts = [];
    for (let tries = 0; tries < 20000 && tufts.length < 2600; tries++) {
      const [x, z] = randPoint();
      if (!free(x, z, 0.3, 0.7) || snowAt(x, z, 2)) continue;
      tufts.push([x, z]);
    }
    const blades = [];
    for (const [x, z] of tufts) {
      for (let k = 0; k < 3; k++) blades.push({ x: x + (r() - 0.5) * 0.18, z: z + (r() - 0.5) * 0.18, rx: (r() - 0.5) * 0.5, rz: (r() - 0.5) * 0.5, sc: 0.7 + r() * 0.6, col: r() < 0.5 ? '#6fb04f' : '#88c560' });
    }
    chunked(tuftGeo, windy(umat('#ffffff', { rough: 1 }), SWAY.small), blades, (im, i, b) => {
      m4.compose(v.set(b.x, 0, b.z), q.setFromEuler(e.set(b.rx, 0, b.rz)), s.setScalar(b.sc));
      im.setMatrixAt(i, m4);
      im.setColorAt(i, col3.set(b.col));
    }, { cast: false, cell: SMALL_CELL });

    // Rocks
    const rockGeo = new THREE.DodecahedronGeometry(0.5, 0);
    const rocks = [];
    for (let tries = 0; tries < 8000 && rocks.length < 110; tries++) {
      const [x, z] = randPoint();
      if (!free(x, z, 1.0, 1.0)) continue;
      rocks.push({ x, z, s: 0.35 + r() * 0.7 });
    }
    for (const k of rocks) {
      k.rot = [r(), r(), r()];
      k.col = snowy(k.x, k.z) ? '#eef4f8' : r() < 0.5 ? '#c9c2b3' : '#b5ae9f';
      // Small rocks are stepped onto, big ones are jumped onto
      this.addCollider({ type: 'circle', x: k.x, z: k.z, r: k.s * 0.45, h: k.s * 0.55 });
    }
    chunked(rockGeo, mat('#ffffff', { rough: 0.9, flat: true }), rocks, (im, i, k) => {
      m4.compose(v.set(k.x, k.s * 0.22, k.z), q.setFromEuler(e.set(...k.rot)), s.set(k.s, k.s * 0.65, k.s));
      im.setMatrixAt(i, m4);
      im.setColorAt(i, col3.set(k.col));
    });

    this.trees = trees; // kept for the map and layout checks
    this.rocks = rocks;
    this.bushes = bushes;

    // Small plants on the lawn, all in one mesh: grass clumps along the path and road edges (they break the
    // hard line), round the foot of trees, bushes and rocks and in the meadow patches; leafy plants and
    // mushrooms under the trees. Never on a path, a road, a pad, a place or the snow, and none has a collider.
    const clumps = [];
    const leafy = [];
    const mushrooms = [];
    const lawn = (x, z, gap) => free(x, z, gap, 1.0) && !snowAt(x, z, 2);
    const along = (pts, half, spread, chance, gap) => {
      for (let i = 1; i < pts.length - 1; i++) {
        const p = pts[i];
        const n = pts[i + 1];
        const tl = Math.hypot(n.x - p.x, n.z - p.z) || 1;
        for (const side of [1, -1]) {
          if (rv() > chance) continue;
          const off = (half + rv() * rv() * spread) * side;
          const x = p.x + (-(n.z - p.z) / tl) * off + (rv() - 0.5) * 0.3;
          const z = p.z + ((n.x - p.x) / tl) * off + (rv() - 0.5) * 0.3;
          if (lawn(x, z, gap)) clumps.push({ x, z, s: 0.75 + rv() * 0.5 });
        }
      }
    };
    for (const pts of [this.samples, this.townSamples]) along(pts, PATH.border / 2 + 0.06, 0.7, 0.5, 0.33);
    for (const pts of this.cityRoads) along(pts, ROAD.curb / 2 + 0.42, 0.8, 0.22, 0.05);
    const ring = (list, x, z, rmin, rmax, n, gap, smin = 0.8, smax = 0.5) => {
      for (let k = 0; k < n; k++) {
        const a = rv() * 6.283;
        const d = rmin + rv() * (rmax - rmin);
        const px = x + Math.cos(a) * d;
        const pz = z + Math.sin(a) * d;
        if (lawn(px, pz, gap)) list.push({ x: px, z: pz, s: smin + rv() * smax });
      }
    };
    for (const t of trees) {
      if (t.snow) continue;
      ring(clumps, t.x, t.z, 0.22, 0.8 * t.s, 5, 0.33);
      if (rv() < 0.55) ring(leafy, t.x, t.z, 0.5, 1.3 * t.s, 1 + Math.floor(rv() * 2), 0.5, 0.85, 0.5);
      if (t.kind !== 'blossom' && rv() < 0.3) ring(mushrooms, t.x, t.z, 0.28, 0.6 * t.s, 2 + Math.floor(rv() * 2), 0.5, 0.8, 0.7);
    }
    for (const k of rocks) if (!snowy(k.x, k.z)) ring(clumps, k.x, k.z, k.s * 0.45, k.s * 0.45 + 0.3, 3, 0.33);
    for (const b of bushes) {
      ring(clumps, b.x + b.s * 0.3, b.z, b.s * 0.95, b.s * 0.95 + 0.3, 2, 0.33);
      if (rv() < 0.3) ring(leafy, b.x, b.z, b.s * 1.1, b.s * 1.6, 1, 0.5, 0.85, 0.5);
    }
    for (let tries = 0; tries < 9000 && clumps.length < 4600; tries++) {
      const x = B.cx + (rv() * 2 - 1) * B.hx;
      const z = B.cz + (rv() * 2 - 1) * B.hz;
      if (Math.sin(x * 0.21 + 1.7) * Math.cos(z * 0.26) + Math.sin(x * 0.07 - z * 0.13) < 0.35) continue;
      if (!lawn(x, z, 0.4)) continue;
      clumps.push({ x, z, s: 0.8 + rv() * 0.6 });
      if (rv() < 0.12) leafy.push({ x: x + 0.3, z: z + 0.2, s: 0.8 + rv() * 0.5 });
    }
    this.cover = buildGroundCover({ clumps, leafy, mushrooms });
    this.scene.add(this.cover);

    // Shade under every plant and petals under the blossom trees, painted on the ground picture
    const gp = this.groundPaint;
    gp.ctx.save();
    gp.set();
    paintUnderPlants(gp.ctx, { trees, bushes, rocks, snowAt });
    gp.ctx.restore();
    gp.tex.needsUpdate = true;
    // On phones a canvas is let go once its picture is on the GPU (src/engine/texmem.js), and this one may
    // already be there from the start screen. Hold it until the repainted picture has been sent too, or the
    // ground could be sent a blank canvas and turn black.
    this.groundPaint = { canvas: gp.ctx.canvas };
    gp.tex.onUpdate = () => {
      this.groundPaint = null;
      gp.tex.onUpdate = null;
    };

    // Where a bird may sit: lamp posts, rocks, and the grass beside the paths
    const perches = [];
    for (const p of this.lampHeads) perches.push({ x: p.x, y: 2.72, z: p.z, ground: false });
    for (const k of rocks) if (k.s > 0.55 && !snowy(k.x, k.z)) perches.push({ x: k.x, y: k.s * 0.4 + 0.05, z: k.z, ground: false });
    for (const pts of [this.samples, this.townSamples]) {
      for (let i = 3; i < pts.length - 2; i += 7) {
        const p = pts[i];
        const n = pts[i + 1];
        const tl = Math.hypot(n.x - p.x, n.z - p.z) || 1;
        const off = (PATH.border / 2 + 0.7 + rv() * 2) * (rv() < 0.5 ? 1 : -1);
        const x = p.x + (-(n.z - p.z) / tl) * off;
        const z = p.z + ((n.x - p.x) / tl) * off;
        if (lawn(x, z, 0.6) && !this.colliders.some((c) => c.type === 'circle' && (c.x - x) ** 2 + (c.z - z) ** 2 < (c.r + 0.4) ** 2)) perches.push({ x, y: 0.07, z, ground: true });
      }
    }
    this.ambient = buildAmbient(this.scene, {
      outline: this.outline,
      centre: { x: ISLAND.cx, z: ISLAND.cz },
      inLand: (rr) => {
        let x;
        let z;
        do {
          x = ISLAND.cx + (rr() * 2 - 1) * ISLAND.hx;
          z = ISLAND.cz + (rr() * 2 - 1) * ISLAND.hz;
        } while (islandSdf(x, z) > -1);
        return [x, z];
      },
      flowerSpots: flowers,
      blossoms: trees.filter((t) => t.kind === 'blossom'),
      perches,
      // The point 9 m out to sea from the shore nearest (x, z)
      shore: (x, z) => {
        const sd = islandSdf(x, z);
        const gx = islandSdf(x + 0.5, z) - islandSdf(x - 0.5, z);
        const gz = islandSdf(x, z + 0.5) - islandSdf(x, z - 0.5);
        const gl = Math.hypot(gx, gz) || 1;
        return [x + (gx / gl) * (9 - sd), z + (gz / gl) * (9 - sd)];
      },
    });
    this.cloudMat = this.ambient.cloudMat;
    this.sparkleMat = this.ambient.sparkleMat;
    this.sparkleTex = this.ambient.sparkleTex;
  }

  // A wooden sign board with painted text, facing +Z.
  sign(lines, opts) {
    return makeSign(lines, opts);
  }

  // env: { W: the weather now, inside: in a building, a, b: where the two characters are }
  update(dt, t, env = {}) {
    // The lamps and signs were merged after the town was built (src/main.js): their shadows become one draw call
    if (!this.proxied) this.proxied = shadowProxy(this.statics) + 1;
    for (const fn of this.animated) fn(dt, t);
    // Wind, sea and the small life: nothing of it runs while the player is inside a building
    if (env.inside) this.ambient?.update(dt, t, env);
    else {
      const W = env.W;
      const strength = updateWind(dt, W);
      this.sea.uniforms.uCalm.value = W ? 1 - 0.7 * W.rain : 1;
      const a = env.a || ORIGIN;
      const sd = islandSdf(a.x, a.z);
      // nearSea, nearShore: the leaping fish and the gulls are left out when the player is too far inland to see them
      this.ambient?.update(dt, t, { inside: false, night: this.nightGlow || 0, W, a, b: env.b || a, strength, nearSea: sd > -50, nearShore: sd > -62 });
    }
    // Ease the golden trail toward its target
    if (this.trailShown !== this.trailTarget) {
      const dir = Math.sign(this.trailTarget - this.trailShown);
      this.trailShown += dir * Math.max(1, Math.abs(this.trailTarget - this.trailShown) * dt * 2.5);
      if ((dir > 0 && this.trailShown > this.trailTarget) || (dir < 0 && this.trailShown < this.trailTarget)) this.trailShown = this.trailTarget;
      this.trail.geometry.setDrawRange(0, Math.max(0, Math.floor(this.trailShown)) * 6);
    }
    this.trailMat.emissiveIntensity = 0.45 + Math.sin(t * 2.4) * 0.15;
  }
}

// A box whose front (+Z) face has its own material: the other five faces as one mesh and the front as a
// plane, two draw calls where a box with six materials is six (and six more in the shadow pass), and both
// parts merge with the rest of their place (bakeStatic skips a mesh with a list of materials).
export function faceBox(w, h, d, body, face, opts) {
  const g = new THREE.Group();
  const box = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  // faces come in the order +X -X +Y -Y +Z -Z, six corners each: the fifth is left out
  for (const name of Object.keys(box.attributes)) {
    const a = box.attributes[name];
    const arr = new Float32Array(a.array.length - 6 * a.itemSize);
    arr.set(a.array.subarray(0, 24 * a.itemSize));
    arr.set(a.array.subarray(30 * a.itemSize), 24 * a.itemSize);
    box.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize));
  }
  box.clearGroups();
  const front = mesh(new THREE.PlaneGeometry(w, h), face, opts);
  front.position.z = d / 2;
  g.add(mesh(box, body, opts), front);
  return g;
}

// A wooden sign board on two posts, facing +Z. The last line is the name and is what the board is for: its
// letters are sized for the town's camera (about 18 m away, looking down), so a lower-case letter is about
// 11 CSS px tall on a phone held sideways and 18 on a laptop, and the board is cut to the words (a name of
// two words or more goes on two lines, so the board stays narrow). `width` and `height` are the least it
// may be. A line before the name is a small tag over a rule; "Welcome to" says nothing and is left out.
// A single mark such as "?" keeps the small board it was given.
export function makeSign(lines, { color = '#7b4f2f', width = 2.4, height = 1.1, accent = '#e5484d', postHeight = 1.25, em = 0.88 } = {}) {
  const g = new THREE.Group();
  const wood = mat('#9b6a43', { rough: 0.85 });
  const name = String(lines[lines.length - 1]);
  const tag = lines.length > 1 && !/^welcome\b/i.test(lines[0]) ? String(lines[0]) : '';
  const mark = name.length <= 2;
  if (mark) em = height * 0.5;
  const probe = document.createElement('canvas').getContext('2d');
  const nameFont = (px) => `700 ${px}px ${FONT}`;
  const tagFont = (px) => `600 ${Math.round(px * 0.5)}px ${FONT}`;
  probe.font = nameFont(100);
  const words = name.split(' ');
  let rows = [name];
  if (!mark && words.length > 1 && probe.measureText(name).width > 420) {
    // the split of the words that leaves the shorter longest line
    let best = 1e9;
    for (let i = 1; i < words.length; i++) {
      const two = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
      const wide = Math.max(probe.measureText(two[0]).width, probe.measureText(two[1]).width);
      if (wide < best) {
        best = wide;
        rows = two;
      }
    }
  }
  let wide = 0;
  for (const r of rows) wide = Math.max(wide, probe.measureText(r).width);
  // the tag is never wider than the name: it is made smaller instead (down to a third of the name's size)
  let tagK = 1;
  if (tag) {
    probe.font = tagFont(100);
    const tw = probe.measureText(tag).width;
    tagK = Math.max(0.68, Math.min(1, wide / tw));
    wide = Math.max(wide, tw * tagK);
  }
  // in ems of the name
  const padX = 0.45;
  const lh = 0.98;
  const tagH = tag ? 0.78 : 0;
  const wEm = wide / 100 + padX * 2;
  const hEm = rows.length * lh + tagH + 0.5;
  const w = mark ? width : Math.max(width, wEm * em);
  const h = mark ? height : Math.max(height, hEm * em);
  const px = Math.min(96, Math.floor(512 / (w / em)), Math.floor(512 / (h / em))); // no side over 512: a phone shows it as drawn
  const tex = canvasTexture(Math.round((w / em) * px), Math.round((h / em) * px), (ctx, cw, ch) => {
    ctx.fillStyle = '#f7ead2';
    roundRect(ctx, 5, 5, cw - 10, ch - 10, px * 0.3);
    ctx.fill();
    ctx.lineWidth = Math.max(6, px * 0.1);
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#3d2a1c';
    const top = (ch - (rows.length * lh + tagH) * px) / 2;
    if (tag) {
      ctx.font = tagFont(px * tagK);
      ctx.fillText(tag, cw / 2, top + px * 0.3);
      ctx.fillStyle = accent;
      ctx.fillRect(cw / 2 - px * 1.6, top + px * 0.6, px * 3.2, Math.max(3, px * 0.07));
      ctx.fillStyle = '#3d2a1c';
    }
    ctx.font = nameFont(mark ? Math.round(ch * 0.6) : px);
    for (const [i, r] of rows.entries()) ctx.fillText(r, cw / 2, top + (tagH + (i + 0.5) * lh) * px + px * 0.03);
  });
  // The posts stay where the place put them (its collider is as wide as the board it asked for); a board
  // that reaches past them hangs above head height, so nobody walks through it
  const low = w > width + 0.3 ? Math.max(postHeight, 1.35) : postHeight;
  for (const sx of [-width * 0.38, width * 0.38]) {
    const post = mesh(new THREE.BoxGeometry(0.14, low + h, 0.14), wood);
    post.position.set(sx, (low + h) / 2, -0.07);
    g.add(post);
  }
  const board = faceBox(w, h, 0.1, wood, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }));
  board.position.y = low + h / 2;
  g.add(board);
  return g;
}
