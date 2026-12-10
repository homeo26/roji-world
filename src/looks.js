// Character looks, shared by the 3D characters, the wardrobe and the 2D avatars.
//
// A look is a plain object. The first wardrobe's fields are still the main ones, and code all over the
// game reads them: gender, skin, hair, hairstyle, outfit (the silhouette: dress, skirt, overalls,
// tee-shorts, tee-pants, hoodie, thobe), top, bottom, shoes, accent (bows and hair ties).
// Every newer field is optional; a look without them is drawn exactly as before (every person in town is
// such a look):
//   style        a detailed outfit on top of the silhouette (DESIGNS), only when its bases list the outfit
//   trim         the outfit's second colour (collar, ruffle, belt, vest, stripes, embroidery)
//   pattern      a print on the outfit's main fabric (PATTERNS), print: its colour
//   face eyes eyeColor lashes brows nose mouth lips blush freckles glasses glassesColor  (FACE_OPTIONS)
//   acc          { id: '#hex' } the accessories that are on (ACCESSORIES), each with its colour
// Roji is a girl and Homama is a boy: fit() keeps each in their own wardrobe.

export const HAIRSTYLES = {
  girl: ['pigtails', 'ponytail', 'bob', 'long', 'buns', 'braid', 'wavy', 'puffs', 'highbun', 'sidepony', 'twinbraids', 'pixie', 'halfup', 'hijab'],
  boy: ['short', 'curly', 'spiky', 'sidepart', 'buzz', 'quiff', 'messy', 'fringe', 'undercut', 'slickback', 'bowl', 'topknot', 'afro'],
};
export const ALL_HAIRSTYLES = [...HAIRSTYLES.girl, ...HAIRSTYLES.boy];
export const HAIRSTYLE_NAMES = {
  pigtails: 'Pigtails',
  ponytail: 'Ponytail',
  bob: 'Bob',
  long: 'Long',
  buns: 'Space buns',
  braid: 'Braid',
  wavy: 'Long waves',
  puffs: 'Curly puffs',
  highbun: 'Top bun',
  sidepony: 'Side ponytail',
  twinbraids: 'Two braids',
  pixie: 'Pixie cut',
  halfup: 'Half up',
  hijab: 'Headscarf',
  short: 'Short',
  curly: 'Curly',
  spiky: 'Spiky',
  sidepart: 'Side part',
  buzz: 'Buzz cut',
  quiff: 'Quiff',
  messy: 'Messy',
  fringe: 'Fringe',
  undercut: 'Undercut',
  slickback: 'Slicked back',
  bowl: 'Bowl cut',
  topknot: 'Top knot',
  afro: 'Afro',
};
// Hairstyles that tie with the accent colour (ribbons, bobbles); the headscarf is drawn in it
export const TIED = new Set(['pigtails', 'ponytail', 'buns', 'braid', 'puffs', 'highbun', 'sidepony', 'twinbraids', 'halfup', 'hijab']);

// Silhouettes. Each kid only sees their own (OUTFITS_BY); people in town may wear any.
export const OUTFITS = ['dress', 'tee-shorts', 'tee-pants', 'overalls', 'hoodie', 'skirt', 'thobe'];
export const OUTFITS_BY = { girl: ['dress', 'skirt', 'overalls'], boy: ['tee-shorts', 'tee-pants', 'hoodie', 'thobe'] };
export const OUTFIT_NAMES = {
  dress: 'Dress',
  'tee-shorts': 'T-shirt and shorts',
  'tee-pants': 'T-shirt and trousers',
  overalls: 'Overalls',
  hoodie: 'Hoodie',
  skirt: 'Top and skirt',
  thobe: 'Thobe',
};

// Outfits in the wardrobe. A plain one has the id of its silhouette and needs no look.style.
// parts: the colours it uses and what they are called; print: which colour the pattern goes on;
// trim: the default second colour.
export const DESIGNS = {
  dress: { name: 'Dress', gender: 'girl', bases: ['dress'], parts: { top: 'Dress' }, print: 'top' },
  skirt: { name: 'Top and skirt', gender: 'girl', bases: ['skirt'], parts: { top: 'Top', bottom: 'Skirt' }, print: 'bottom' },
  overalls: { name: 'Overalls', gender: 'girl', bases: ['overalls'], parts: { top: 'T-shirt', bottom: 'Overalls' }, print: 'top' },
  sundress: { name: 'Sundress', gender: 'girl', bases: ['dress'], parts: { top: 'Dress', trim: 'Ruffle and bow' }, print: 'top', trim: '#fffaf4' },
  puff: { name: 'Puff sleeves', gender: 'girl', bases: ['dress'], parts: { top: 'Dress', trim: 'Collar and cuffs' }, print: 'top', trim: '#fffaf4' },
  cardigan: { name: 'Cardigan and pleats', gender: 'girl', bases: ['skirt'], parts: { top: 'Cardigan', bottom: 'Pleated skirt', trim: 'Blouse' }, print: 'bottom', trim: '#fffaf4' },
  abaya: { name: 'Abaya', gender: 'girl', bases: ['dress'], parts: { top: 'Abaya', trim: 'Embroidery' }, print: 'top', trim: '#e7b54a' },
  heart: { name: 'Heart overalls', gender: 'girl', bases: ['overalls'], parts: { top: 'T-shirt', bottom: 'Overalls', trim: 'Heart pocket' }, print: 'top', trim: '#ff7fa3' },
  hoodiedress: { name: 'Hoodie dress', gender: 'girl', bases: ['dress'], parts: { top: 'Hoodie dress', trim: 'Cuffs and strings' }, print: 'top', trim: '#fffaf4' },
  'tee-shorts': { name: 'T-shirt and shorts', gender: 'boy', bases: ['tee-shorts'], parts: { top: 'T-shirt', bottom: 'Shorts' }, print: 'top' },
  'tee-pants': { name: 'T-shirt and trousers', gender: 'boy', bases: ['tee-pants'], parts: { top: 'T-shirt', bottom: 'Trousers' }, print: 'top' },
  hoodie: { name: 'Hoodie', gender: 'boy', bases: ['hoodie'], parts: { top: 'Hoodie', bottom: 'Trousers' }, print: 'top' },
  polo: { name: 'Polo shirt', gender: 'boy', bases: ['tee-shorts', 'tee-pants'], parts: { top: 'Polo', bottom: 'Shorts', trim: 'Collar and buttons' }, print: 'top', trim: '#fffaf4' },
  cosy: { name: 'Cosy hoodie', gender: 'boy', bases: ['hoodie'], parts: { top: 'Hoodie', bottom: 'Trousers', trim: 'Cuffs and strings' }, print: 'top', trim: '#fffaf4' },
  vest: { name: 'Shirt and vest', gender: 'boy', bases: ['tee-pants', 'tee-shorts'], parts: { top: 'Shirt', trim: 'Vest', accent: 'Bow tie', bottom: 'Trousers' }, print: 'top', trim: '#2c3e66' },
  thobe: { name: 'Thobe', gender: 'boy', bases: ['thobe'], parts: { top: 'Thobe', trim: 'Buttons' }, print: null, trim: '#e7b54a' },
  jeans: { name: 'Jeans and belt', gender: 'boy', bases: ['tee-pants'], parts: { top: 'T-shirt', bottom: 'Jeans', trim: 'Belt' }, print: 'top', trim: '#7a4a26' },
  tracksuit: { name: 'Tracksuit', gender: 'boy', bases: ['tee-pants'], parts: { top: 'Jacket', bottom: 'Track trousers', trim: 'Stripes' }, print: null, trim: '#fffaf4' },
  // Who they are: Roji is a doctor, Homama is a software engineer. (New outfits go at the end: a look
  // sent to another device names its outfit by its place in this list.)
  doctor: { name: "Doctor's coat", gender: 'girl', bases: ['dress'], parts: { top: 'Dress', trim: 'Stethoscope' }, print: 'top', trim: '#2f6f73' },
  engineer: { name: 'Engineer hoodie', gender: 'boy', bases: ['hoodie'], parts: { top: 'Hoodie', trim: 'T-shirt', bottom: 'Jeans', accent: 'Headphones' }, print: null, trim: '#fffaf4' },
};
export const DESIGN_IDS = Object.keys(DESIGNS);
export const DESIGNS_BY = {
  girl: DESIGN_IDS.filter((k) => DESIGNS[k].gender === 'girl'),
  boy: DESIGN_IDS.filter((k) => DESIGNS[k].gender === 'boy'),
};

export const PATTERNS = ['none', 'dots', 'flowers', 'stripes', 'gingham', 'hearts', 'stars'];
export const PATTERN_NAMES = { none: 'Plain', dots: 'Polka dots', flowers: 'Flowers', stripes: 'Stripes', gingham: 'Gingham', hearts: 'Hearts', stars: 'Stars' };

export const FACE_OPTIONS = {
  face: { round: 'Round', oval: 'Oval', heart: 'Heart' },
  eyes: { classic: 'Classic', sparkle: 'Sparkly', almond: 'Almond', sleepy: 'Sleepy', dot: 'Little dots', happy: 'Smiley' },
  brows: { none: 'None', soft: 'Soft', arched: 'Arched', straight: 'Straight', thick: 'Bold' },
  nose: { button: 'Button', round: 'Round', tiny: 'Tiny', pointy: 'Pointy' },
  mouth: { smile: 'Smile', grin: 'Big grin', cat: 'Kitty', small: 'Little o', smirk: 'Smirk' },
  blush: { off: 'Off', soft: 'Soft', rosy: 'Rosy' },
  freckles: { off: 'Off', light: 'A few', lots: 'Lots' },
  glasses: { none: 'None', round: 'Round', square: 'Square', cateye: 'Cat-eye', heart: 'Heart sunglasses' },
  // The resting expression: eyebrows, mouth and eyelids together (Smiling keeps the chosen mouth)
  mood: { smile: 'Smiling', happy: 'Happy', calm: 'Calm', sad: 'Sad', angry: 'Angry', surprised: 'Surprised', shy: 'Shy', wink: 'Wink' },
  eyeSize: { small: 'Small', normal: 'Normal', big: 'Big' },
};
// Moods that set the mouth themselves (the others keep the chosen mouth)
export const MOOD_MOUTH = { happy: 'grin', calm: 'line', sad: 'frown', angry: 'grumpy', surprised: 'o', shy: 'shy' };
const FACE_KEYS = Object.fromEntries(Object.entries(FACE_OPTIONS).map(([k, v]) => [k, Object.keys(v)]));
export const EYE_DEFAULT = '#1d130f';
export const LIPS_DEFAULT = '#b23a48';

// Accessories, off by default (Roji's ribbon bow is on unless she turns it off; it takes the accent colour).
// slot: only one per slot at a time. palette: the swatches it offers.
export const ACCESSORIES = {
  bow: { name: 'Ribbon bow', slot: 'bow', palette: 'accent' },
  headband: { name: 'Headband', slot: 'head', palette: 'accent', color: '#ff7fa3' },
  flower: { name: 'Flower clip', palette: 'clothes', color: '#ff9eb5' },
  sunhat: { name: 'Sun hat', slot: 'head', palette: 'hat', color: '#f3d9a0' },
  necklace: { name: 'Heart necklace', palette: 'metal', color: '#e7b54a' },
  bunnybag: { name: 'Bunny backpack', slot: 'back', palette: 'clothes', color: '#ff9eb5' },
  cap: { name: 'Cap', slot: 'head', palette: 'clothes', color: '#ef5b6f' },
  headphones: { name: 'Headphones', slot: 'ears', palette: 'clothes', color: '#3b2b3f' },
  backpack: { name: 'Backpack', slot: 'back', palette: 'clothes', color: '#3f7bf0' },
  badge: { name: 'Work badge', palette: 'clothes', color: '#3fbf7f' },
  scarf: { name: 'Scarf', palette: 'clothes', color: '#ef5b6f' },
  watch: { name: 'Watch', palette: 'clothes', color: '#3b2b3f' },
};
export const ACC_IDS = Object.keys(ACCESSORIES);
export const ACCESSORIES_BY = {
  girl: ['bow', 'headband', 'flower', 'sunhat', 'necklace', 'bunnybag', 'scarf', 'watch'],
  boy: ['cap', 'headphones', 'backpack', 'badge', 'scarf', 'watch'],
};

export const PALETTE = {
  clothes: ['#ef5b6f', '#ff9eb5', '#ffd166', '#7fd3a7', '#3fbf7f', '#21a99a', '#6fb8ff', '#3f7bf0', '#8b5cf6', '#c7a6ff', '#b9668e', '#f08a5d', '#ffffff', '#f6e7c8', '#3b2b3f', '#2c3e66', '#a0602e'],
  hair: ['#141010', '#2a1a13', '#4a2c1a', '#7a4a26', '#b5773d', '#e3c07a', '#c94f3b', '#8b5cf6', '#ff8fb1'],
  skin: ['#fbe6d8', '#f8dccb', '#f2cdb4', '#e3b08e', '#c98f68', '#9c6a4a', '#6e4630'],
  shoes: ['#7a2e3a', '#ffffff', '#3b2b3f', '#e5484d', '#3f7bf0', '#ffd166', '#ff9eb5', '#a0602e'],
  accent: ['#ff7fa3', '#ffd166', '#7fd3ff', '#b9a6ff', '#ffffff', '#e5484d', '#3fbf7f', '#f6e7c8', '#b9668e', '#2c3e66', '#3b2b3f'],
  trim: ['#fffaf4', '#f6e7c8', '#e7b54a', '#ff7fa3', '#ef5b6f', '#ffd166', '#6fb8ff', '#3fbf7f', '#c7a6ff', '#2c3e66', '#3b2b3f', '#7a4a26'],
  eyes: ['#1d130f', '#4a2c1a', '#7a5230', '#b5773d', '#3f8f5f', '#3f7bd0', '#6b7a8f', '#8b5cf6'],
  lips: ['#b23a48', '#e0607e', '#c9405a', '#8e3a3a', '#d9776a', '#7a4a4a'],
  frames: ['#3b2b3f', '#a0602e', '#e7b54a', '#ef5b6f', '#ff9eb5', '#3f7bf0', '#ffffff', '#8b5cf6'],
  metal: ['#e7b54a', '#d8dde6', '#e8a598', '#ff7fa3', '#7fd3ff'],
  hat: ['#f3d9a0', '#ffffff', '#ff9eb5', '#c7a6ff', '#7fd3a7', '#ffd166'],
};

// What a new player sees first: two grown-ups with their own style. (Their work looks, the doctor's coat
// and the engineer hoodie, are in their wardrobes.) A saved look keeps what it saved: see fit().
export const DEFAULT_LOOKS = {
  roji: {
    id: 'roji',
    name: 'Roji',
    gender: 'girl',
    skin: '#f8dccb',
    hair: '#2a1a13',
    hairstyle: 'pigtails',
    outfit: 'skirt',
    style: 'cardigan',
    top: '#ef5b6f',
    bottom: '#2c3e66',
    trim: '#fffaf4',
    shoes: '#7a2e3a',
    accent: '#ff7fa3',
    eyes: 'sparkle',
    eyeColor: '#7a5230',
    brows: 'soft',
    blush: 'soft',
    acc: { bow: true, necklace: '#e7b54a', watch: '#ff9eb5' },
  },
  homama: {
    id: 'homama',
    name: 'Homama',
    gender: 'boy',
    skin: '#f6d8c6',
    hair: '#141010',
    hairstyle: 'messy',
    outfit: 'tee-pants',
    style: 'jeans',
    top: '#3f7bf0',
    bottom: '#2c3e66',
    trim: '#7a4a26',
    shoes: '#ffffff',
    accent: '#ffd166',
    brows: 'soft',
    acc: { watch: '#3b2b3f' },
  },
};

const KEY = 'roji-weekends-looks-v1';
const HEX = /^#[0-9a-fA-F]{6}$/;
const hex = (v) => (typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : null);
const pick = (v, list, def) => (list.includes(v) ? v : def);
const COLOR_FIELDS = ['skin', 'hair', 'top', 'bottom', 'shoes', 'accent', 'trim', 'print', 'eyeColor', 'lips', 'glassesColor'];

// The design a look wears: its style when that fits its silhouette, else the plain silhouette.
export function designOf(look) {
  const d = DESIGNS[look.style];
  if (d && d.bases.includes(look.outfit) && look.style !== look.outfit) return look.style;
  return look.outfit;
}

// Accessories that are on, as { id: colour } (the bow's colour is the accent). Without look.acc a girl
// wears her ribbon bow, as before (not with space buns or a headscarf).
export function accessoriesOf(look) {
  const out = {};
  const src = look.acc && typeof look.acc === 'object' ? look.acc : look.gender === 'girl' && !['buns', 'highbun', 'hijab'].includes(look.hairstyle) ? { bow: true } : {};
  const slots = new Set();
  for (const id of ACC_IDS) {
    if (!src[id]) continue;
    const a = ACCESSORIES[id];
    if (a.slot && slots.has(a.slot)) continue;
    if (a.slot) slots.add(a.slot);
    out[id] = id === 'bow' ? look.accent || '#ff7fa3' : hex(src[id]) || a.color;
  }
  return out;
}

// Every detail of a look worked out, with the defaults that draw it as it always was.
export function resolveLook(look) {
  const girl = look.gender === 'girl';
  const design = designOf(look);
  const d = DESIGNS[design];
  const F = FACE_KEYS;
  return {
    girl,
    design,
    style: design !== look.outfit ? design : null,
    trim: hex(look.trim) || d?.trim || '#fffaf4',
    pattern: d?.print ? pick(look.pattern, PATTERNS, 'none') : 'none',
    printOn: d?.print || null,
    print: hex(look.print) || '#ffffff',
    face: pick(look.face, F.face, 'round'),
    eyes: pick(look.eyes, F.eyes, 'classic'),
    eyeColor: hex(look.eyeColor) || EYE_DEFAULT,
    lashes: typeof look.lashes === 'boolean' ? look.lashes : girl,
    brows: pick(look.brows, F.brows, girl ? 'none' : 'soft'),
    nose: pick(look.nose, F.nose, 'button'),
    mouth: pick(look.mouth, F.mouth, 'smile'),
    lips: hex(look.lips) || LIPS_DEFAULT,
    blush: pick(look.blush, F.blush, girl ? 'rosy' : 'soft'),
    freckles: pick(look.freckles, F.freckles, 'off'),
    glasses: pick(look.glasses, F.glasses, 'none'),
    glassesColor: hex(look.glassesColor) || '#3b2b3f',
    mood: pick(look.mood, F.mood, 'smile'),
    eyeSize: pick(look.eyeSize, F.eyeSize, 'normal'),
    acc: accessoriesOf(look),
  };
}

// The fields every look has had since the first wardrobe
const CORE = ['id', 'name', 'gender', 'skin', 'hair', 'hairstyle', 'outfit', 'top', 'bottom', 'shoes', 'accent'];

// Keep a saved look within its own girl or boy wardrobe, and drop anything it cannot use.
// A look that says anything at all (a saved one, one from another device) takes only the first
// wardrobe's fields from the base: the newer ones it leaves out stay off, as when it was saved. So a
// look from before the default looks got a style, a face and accessories still looks as it did.
export function fit(look, base) {
  const own = look && Object.keys(look).length > 0;
  const from = own ? Object.fromEntries(CORE.filter((k) => base[k] !== undefined).map((k) => [k, base[k]])) : base;
  const L = { ...from, ...look, gender: base.gender, id: base.id, name: base.name };
  if (!OUTFITS_BY[L.gender].includes(L.outfit)) L.outfit = base.outfit;
  if (!HAIRSTYLES[L.gender].includes(L.hairstyle)) L.hairstyle = base.hairstyle;
  for (const k of COLOR_FIELDS) {
    if (L[k] === undefined) continue;
    const h = hex(L[k]);
    if (h) L[k] = h;
    else if (base[k]) L[k] = base[k];
    else delete L[k];
  }
  if (L.style !== undefined && (!DESIGNS_BY[L.gender].includes(L.style) || !DESIGNS[L.style].bases.includes(L.outfit) || L.style === L.outfit)) delete L.style;
  if (L.pattern !== undefined && (!PATTERNS.includes(L.pattern) || L.pattern === 'none')) delete L.pattern;
  for (const k of Object.keys(FACE_KEYS)) if (L[k] !== undefined && !FACE_KEYS[k].includes(L[k])) delete L[k];
  if (L.lashes !== undefined && typeof L.lashes !== 'boolean') delete L.lashes;
  if (L.acc !== undefined) {
    if (!L.acc || typeof L.acc !== 'object') delete L.acc;
    else {
      const acc = {};
      const slots = new Set();
      for (const id of ACCESSORIES_BY[L.gender]) {
        const slot = ACCESSORIES[id].slot;
        if (!L.acc[id] || (slot && slots.has(slot))) continue;
        if (slot) slots.add(slot);
        acc[id] = id === 'bow' ? true : hex(L.acc[id]) || ACCESSORIES[id].color;
      }
      L.acc = acc;
    }
  }
  return L;
}
export const fitLook = (look, id) => fit(look || {}, DEFAULT_LOOKS[id]);

export function loadLooks() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
    return {
      roji: fit(saved.roji || {}, DEFAULT_LOOKS.roji),
      homama: fit(saved.homama || {}, DEFAULT_LOOKS.homama),
    };
  } catch {
    return structuredClone(DEFAULT_LOOKS);
  }
}

export function saveLooks(looks) {
  localStorage.setItem(KEY, JSON.stringify(looks));
}

// Skirt-like outfits have no visible legs above the knee.
export const hasSkirt = (look) => look.outfit === 'dress' || look.outfit === 'skirt' || look.outfit === 'thobe';

// ------------------------------------------------------------------ over the wire
// The look a device sends to the other player, as one JSON string (the room refuses one over 600
// characters). The first wardrobe's keys stay as they were, so an older device still reads them; the
// rest goes in "x" with short keys, indexes for names and colours without the '#'.
const OLD_KEYS = ['hairstyle', 'outfit', 'skin', 'hair', 'top', 'bottom', 'shoes', 'accent'];
const FACE_ORDER = ['face', 'eyes', 'brows', 'nose', 'mouth', 'blush', 'freckles', 'glasses'];
const X_COLORS = { t: 'trim', c: 'print', e: 'eyeColor', l: 'lips', g: 'glassesColor' };
const b36 = (n) => n.toString(36);

export function packLook(L) {
  const o = {};
  for (const k of OLD_KEYS) if (L[k]) o[k] = L[k];
  const x = {};
  if (L.style && DESIGNS[L.style]) x.s = DESIGN_IDS.indexOf(L.style);
  if (L.pattern && L.pattern !== 'none') x.p = PATTERNS.indexOf(L.pattern);
  for (const [k, f] of Object.entries(X_COLORS)) if (hex(L[f])) x[k] = L[f].slice(1).toLowerCase();
  const face = FACE_ORDER.map((k) => (L[k] && FACE_KEYS[k].includes(L[k]) ? b36(FACE_KEYS[k].indexOf(L[k])) : '-'));
  face.push(L.lashes === true ? '1' : L.lashes === false ? '0' : '-');
  const fs = face.join('').replace(/-+$/, '');
  if (fs) x.f = fs;
  // Mood and eye size: their own field, so a device from before them still reads "f" as it was
  const ms = ['mood', 'eyeSize'].map((k) => (L[k] && FACE_KEYS[k].includes(L[k]) ? b36(FACE_KEYS[k].indexOf(L[k])) : '-')).join('').replace(/-+$/, '');
  if (ms) x.m = ms;
  if (L.acc && typeof L.acc === 'object') {
    let a = '';
    // Seven characters each: the accessory's index and its colour (000000 for the bow, which takes the accent)
    for (const id of ACC_IDS) if (L.acc[id]) a += b36(ACC_IDS.indexOf(id)) + (hex(L.acc[id]) ? L.acc[id].slice(1).toLowerCase() : '000000');
    x.a = a || '-';
  }
  if (Object.keys(x).length) o.x = x;
  return JSON.stringify(o);
}

// The other way: a look for kid `id` from a string another device sent (old or new), or null.
export function unpackLook(str, id) {
  let o;
  try {
    o = JSON.parse(str);
  } catch {
    return null;
  }
  if (!o || typeof o !== 'object' || !DEFAULT_LOOKS[id]) return null;
  const L = {};
  for (const k of OLD_KEYS) if (typeof o[k] === 'string') L[k] = o[k];
  const x = o.x && typeof o.x === 'object' ? o.x : {};
  if (Number.isInteger(x.s) && DESIGN_IDS[x.s]) L.style = DESIGN_IDS[x.s];
  if (Number.isInteger(x.p) && PATTERNS[x.p]) L.pattern = PATTERNS[x.p];
  for (const [k, f] of Object.entries(X_COLORS)) if (typeof x[k] === 'string' && /^[0-9a-f]{6}$/i.test(x[k])) L[f] = '#' + x[k];
  if (typeof x.f === 'string') {
    FACE_ORDER.forEach((k, i) => {
      const n = parseInt(x.f[i], 36);
      if (Number.isInteger(n) && FACE_KEYS[k][n]) L[k] = FACE_KEYS[k][n];
    });
    if (x.f[FACE_ORDER.length] === '1') L.lashes = true;
    if (x.f[FACE_ORDER.length] === '0') L.lashes = false;
  }
  if (typeof x.m === 'string') {
    ['mood', 'eyeSize'].forEach((k, i) => {
      const n = parseInt(x.m[i], 36);
      if (Number.isInteger(n) && FACE_KEYS[k][n]) L[k] = FACE_KEYS[k][n];
    });
  }
  if (typeof x.a === 'string') {
    L.acc = {};
    for (let i = 0; i + 7 <= x.a.length; i += 7) {
      const aid = ACC_IDS[parseInt(x.a[i], 36)];
      const c = x.a.slice(i + 1, i + 7);
      if (aid) L.acc[aid] = aid === 'bow' ? true : /^[0-9a-f]{6}$/i.test(c) ? '#' + c.toLowerCase() : ACCESSORIES[aid].color;
    }
  }
  return fitLook(L, id);
}

// ------------------------------------------------------------------ randomise
// A fresh look for the same kid: their own clothes, hair and face parts, nicely matched colours. The skin
// stays.
export function randomLook(look, r = Math.random) {
  const girl = look.gender === 'girl';
  const g = girl ? 'girl' : 'boy';
  const any = (a) => a[Math.floor(r() * a.length)];
  const design = any(DESIGNS_BY[g]);
  const d = DESIGNS[design];
  const outfit = any(d.bases);
  const clothes = PALETTE.clothes;
  const top = any(clothes);
  const calm = ['#ffffff', '#f6e7c8', '#2c3e66', '#3b2b3f', '#a0602e', '#3f7bf0'];
  const bottom = outfit === 'dress' ? top : r() < 0.6 ? any(calm.filter((c) => c !== top)) : any(clothes.filter((c) => c !== top));
  const L = {
    id: look.id,
    name: look.name,
    gender: look.gender,
    skin: look.skin,
    outfit,
    style: design !== outfit ? design : undefined,
    top,
    bottom,
    trim: r() < 0.5 ? d.trim || '#fffaf4' : any(PALETTE.trim.filter((c) => c !== top)),
    pattern: d.print && r() < 0.45 ? any(PATTERNS.slice(1)) : 'none',
    print: r() < 0.6 ? '#ffffff' : any(clothes.filter((c) => c !== top)),
    shoes: any(PALETTE.shoes),
    accent: any(PALETTE.accent),
    hairstyle: any(HAIRSTYLES[g]),
    hair: r() < 0.82 ? any(PALETTE.hair.slice(0, 6)) : any(PALETTE.hair),
    face: any(FACE_KEYS.face),
    eyes: any(FACE_KEYS.eyes),
    eyeColor: r() < 0.55 ? EYE_DEFAULT : any(PALETTE.eyes),
    lashes: girl ? r() < 0.9 : r() < 0.08,
    brows: girl ? (r() < 0.5 ? 'none' : any(['soft', 'arched', 'straight'])) : any(FACE_KEYS.brows.slice(1)),
    nose: any(FACE_KEYS.nose),
    mouth: any(FACE_KEYS.mouth),
    lips: girl && r() < 0.5 ? any(PALETTE.lips) : LIPS_DEFAULT,
    blush: girl ? any(['soft', 'rosy', 'rosy']) : any(['off', 'soft', 'soft']),
    freckles: r() < 0.22 ? any(['light', 'lots']) : 'off',
    glasses: r() < 0.2 ? any(FACE_KEYS.glasses.slice(1)) : 'none',
    glassesColor: any(PALETTE.frames),
    mood: r() < 0.6 ? 'smile' : any(['happy', 'calm', 'shy', 'wink', 'surprised']),
    eyeSize: r() < 0.5 ? 'normal' : any(['small', 'big']),
  };
  if (L.style === undefined) delete L.style;
  const acc = {};
  const pool = ACCESSORIES_BY[g].filter((id) => id !== 'bow');
  if (girl && r() < 0.55) acc.bow = true;
  const n = Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const id = any(pool);
    const a = ACCESSORIES[id];
    acc[id] = any(PALETTE[a.palette] || clothes);
  }
  L.acc = acc;
  return fit(L, DEFAULT_LOOKS[look.id] || { ...look });
}
