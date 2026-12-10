import { PROP } from '../looks/proportions.js';
// 2D chibi portrait of a character, as an SVG string. Used by minigames and menus.
// avatar(look, size): the look from looks.js with everything the wardrobe sets (resolveLook): face shape,
// eyes, brows, nose, mouth, blush, freckles, glasses, every hairstyle, the outfit's neckline and print,
// and the accessories that show in a head-and-shoulders picture.
import { resolveLook, MOOD_MOUTH } from '../looks.js';

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const f = (c) => Math.max(0, Math.min(255, Math.round(c * k)));
  const r = f(n >> 16);
  const g = f((n >> 8) & 255);
  const b = f(n & 255);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

// a toward b by k (both #rrggbb)
function mixHex(a, b, k) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (sh) => Math.round(((pa >> sh) & 255) * (1 - k) + ((pb >> sh) & 255) * k);
  return '#' + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1);
}

let uid = 0;

// ---------------------------------------------------------------- hair
// hat: a hat or a cap is on, and what sits on top of the head (buns, a knot, the top of an afro) is under it
function hairBack(style, c, hat = false) {
  if (hat && ['buns', 'puffs', 'highbun', 'topknot'].includes(style)) return '';
  if (hat && style === 'afro') return `<ellipse cx="50" cy="58" rx="36" ry="24" fill="${c}"/>`;
  if (hat && style === 'halfup') return hairBack('long', c);
  switch (style) {
    case 'pigtails':
      return `<circle cx="14" cy="64" r="11" fill="${c}"/><circle cx="86" cy="64" r="11" fill="${c}"/><circle cx="10" cy="80" r="8" fill="${c}"/><circle cx="90" cy="80" r="8" fill="${c}"/>`;
    case 'ponytail':
      return `<ellipse cx="80" cy="34" rx="14" ry="11" fill="${c}"/><ellipse cx="88" cy="52" rx="9" ry="16" fill="${c}"/>`;
    case 'bob':
      return `<path d="M17 50 C17 22 83 22 83 50 L85 80 C78 86 70 84 66 80 L34 80 C30 84 22 86 15 80 Z" fill="${c}"/>`;
    case 'long':
      return `<path d="M16 50 C16 20 84 20 84 50 L88 96 L12 96 Z" fill="${c}"/>`;
    case 'wavy':
      return `<path d="M16 50 C16 20 84 20 84 50 C89 60 82 66 88 74 C93 82 84 88 89 97 L11 97 C16 88 7 82 12 74 C18 66 11 60 16 50 Z" fill="${c}"/>`;
    case 'buns':
      return `<circle cx="26" cy="24" r="12" fill="${c}"/><circle cx="74" cy="24" r="12" fill="${c}"/>`;
    case 'puffs': {
      let s = '';
      for (const [cx, cy] of [[24, 24], [76, 24]]) {
        s += `<circle cx="${cx}" cy="${cy}" r="13" fill="${c}"/>`;
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          s += `<circle cx="${(cx + Math.cos(a) * 11).toFixed(1)}" cy="${(cy + Math.sin(a) * 11).toFixed(1)}" r="4.6" fill="${c}"/>`;
        }
      }
      return s;
    }
    case 'braid': {
      // The braid comes over her right shoulder
      let s = '';
      for (let k = 0; k < 5; k++) s += `<ellipse cx="${k % 2 ? 80 : 78}" cy="${64 + k * 7.5}" rx="${6.4 - k * 0.35}" ry="5" transform="rotate(${k % 2 ? 22 : -22} ${k % 2 ? 80 : 78} ${64 + k * 7.5})" fill="${c}" stroke="${shade(c, 0.78)}" stroke-width="1"/>`;
      return s;
    }
    case 'highbun':
      return `<circle cx="50" cy="15" r="12.5" fill="${c}"/><path d="M41 14 C45 8 55 8 59 14" fill="none" stroke="${shade(c, 0.75)}" stroke-width="1.6" stroke-linecap="round"/>`;
    case 'sidepony':
      return `<ellipse cx="85" cy="62" rx="9" ry="18" transform="rotate(-14 85 62)" fill="${c}"/><ellipse cx="88" cy="80" rx="6" ry="8" fill="${c}"/>`;
    case 'twinbraids': {
      let s = '';
      for (const [x0, d] of [[21, -1], [79, 1]]) {
        for (let k = 0; k < 5; k++) {
          const x = x0 + d * (k % 2 ? 1.5 : -0.5);
          s += `<ellipse cx="${x}" cy="${66 + k * 7}" rx="${6 - k * 0.35}" ry="4.8" transform="rotate(${k % 2 ? 22 : -22} ${x} ${66 + k * 7})" fill="${c}" stroke="${shade(c, 0.78)}" stroke-width="1"/>`;
        }
      }
      return s;
    }
    case 'halfup':
      return `<path d="M16 50 C16 20 84 20 84 50 L87 93 L13 93 Z" fill="${c}"/><circle cx="50" cy="19" r="7" fill="${c}"/>`;
    case 'topknot':
      return `<ellipse cx="50" cy="15" rx="9.5" ry="8" fill="${c}"/>`;
    case 'afro': {
      let s = `<circle cx="50" cy="43" r="38" fill="${c}"/>`;
      // Bumps round the top of the cloud, from his right ear over to his left
      for (let k = 0; k <= 12; k++) {
        const a = Math.PI * (0.92 + (k / 12) * 1.16);
        s += `<circle cx="${(50 + Math.cos(a) * 38).toFixed(1)}" cy="${(43 + Math.sin(a) * 38).toFixed(1)}" r="7" fill="${c}"/>`;
      }
      return s;
    }
    default:
      return '';
  }
}

// Cuts that are close at the sides: the ears show, as on the 3D head
const CROPPED = new Set(['short', 'buzz', 'undercut', 'topknot']);

// Hair volume behind the face, slightly larger than the head, so the crown is never bare.
function hairBase(girl, c, style) {
  // A close crop ends above the ears
  if (CROPPED.has(style)) return `<path d="M18 58 C13 9 87 9 82 58 Z" fill="${c}"/>`;
  return girl ? `<ellipse cx="50" cy="50" rx="34" ry="32" fill="${c}"/>` : `<ellipse cx="50" cy="51" rx="32.5" ry="30.5" fill="${c}"/>`;
}

// Front hair drawn over the face. Every cap peaks above the top of the head (y = 25).
function hairFront(style, c) {
  const hi = shade(c, 1.35);
  const shine = `<path d="M30 34 C38 27 50 25 60 27" fill="none" stroke="${hi}" stroke-width="3" stroke-linecap="round" opacity=".55"/>`;
  const cap = `<path d="M17 58 C13 11 87 11 83 58 C79 46 71 40 63 41 C59 47 54 48 50 44 C46 48 41 47 37 41 C29 40 21 46 17 58 Z" fill="${c}"/>` + shine;
  const girlBangs = cap + `<path d="M26 46 C30 52 36 52 40 46 C44 52 52 52 56 46 C60 52 68 52 74 46 L74 40 L26 40 Z" fill="${c}"/>`;
  switch (style) {
    case 'short':
      // A textured crop: lifted off the forehead in pointed locks, swept to one side
      return `<path d="M19.5 53 C13 12 87 10 80.5 53 C79.5 47 76 42.5 72 41 L69 44.5 L65 38.5 L60.5 43.5 L56 37.5 L51 42.5 L46 37 L41 42 L36 38 L32 43 L28 41 C23.5 43.5 20.5 47.5 19.5 53 Z" fill="${c}"/><path d="M34 34 C40 26.5 57 24 67 29.5" fill="none" stroke="${hi}" stroke-width="2.6" stroke-linecap="round" opacity=".45"/><path d="M40 36 L44 29 M51 36.5 L55 29 M62 37 L65 30.5" stroke="${hi}" stroke-width="1.6" stroke-linecap="round" opacity=".4"/>`;
    case 'curly': {
      let s = `<path d="M19 56 C14 14 86 14 81 56 C72 44 28 44 19 56 Z" fill="${c}"/>`;
      for (const [x, y, r] of [[24, 40, 9], [34, 30, 10], [48, 26, 10], [62, 28, 10], [74, 36, 9], [80, 48, 7], [20, 50, 7]]) s += `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
      return s;
    }
    case 'spiky':
      return `<path d="M19 56 C15 22 85 22 81 56 C72 44 28 44 19 56 Z" fill="${c}"/><path d="M20 50 L18 34 L28 37 L27 20 L38 29 L44 14 L52 27 L60 14 L64 29 L74 20 L72 37 L82 34 L80 50 Z" fill="${c}"/>`;
    case 'sidepart':
      return `<path d="M18 57 C13 12 87 12 82 57 C80 46 74 40 66 38 C54 36 40 40 30 50 C26 52 22 54 18 57 Z" fill="${c}"/>` + shine;
    case 'buzz':
      // Close to the head: a short cap with a high, even hairline
      return `<path d="M20 54 C16 14 84 14 80 54 C76 42 66 38 50 38 C34 38 24 42 20 54 Z" fill="${c}"/><path d="M32 31 C40 26 52 25 62 27" fill="none" stroke="${hi}" stroke-width="2.4" stroke-linecap="round" opacity=".45"/>`;
    case 'quiff':
      return `<path d="M19 56 C15 22 85 22 81 56 C74 45 66 41 58 41 L30 46 C25 49 21 52 19 56 Z" fill="${c}"/><path d="M30 44 C24 30 34 12 56 12 C72 12 80 24 74 34 C68 26 58 24 50 30 C44 34 38 40 30 44 Z" fill="${c}"/><path d="M38 30 C46 18 62 16 70 24" fill="none" stroke="${hi}" stroke-width="2.6" stroke-linecap="round" opacity=".55"/>`;
    case 'messy': {
      // Tousled: a soft cap with a fringe broken into a few flicks, as on the 3D head (not spikes)
      let s = `<path d="M17 57 C12 12 88 12 83 57 C80 47 74 41 66 40 L61 46 L55 40 L49 47 L43 40 L37 46 L31 41 C24 43 19 49 17 57 Z" fill="${c}"/>` + shine;
      for (const [x, y, a, l] of [[28, 30, -34, 7], [44, 23, -10, 7], [58, 22, 10, 8], [72, 29, 32, 7]]) {
        s += `<path d="M${x - 4} ${y + 5} L${(x + Math.sin((a * Math.PI) / 180) * l).toFixed(1)} ${(y - Math.cos((a * Math.PI) / 180) * l).toFixed(1)} L${x + 4} ${y + 5} Z" fill="${c}"/>`;
      }
      return s;
    }
    case 'fringe':
      // Straight bangs low across the forehead
      return `<path d="M17 60 C12 11 88 11 83 60 C82 54 80 50 77 49 L23 49 C20 50 18 54 17 60 Z" fill="${c}"/>` + shine;
    case 'wavy':
      // Swept to one side from a part on her left
      return `<path d="M17 60 C12 12 88 12 83 60 C80 46 70 38 56 36 C44 36 34 40 26 48 C22 52 19 56 17 60 Z" fill="${c}"/><path d="M56 36 C64 42 72 46 82 50" fill="none" stroke="${shade(c, 0.8)}" stroke-width="2" stroke-linecap="round"/>` + shine;
    case 'highbun':
    case 'topknot':
    case 'slickback':
      // Combed back from a high, even hairline
      return `<path d="M17 56 C13 12 87 12 83 56 C78 44 66 37 50 37 C34 37 22 44 17 56 Z" fill="${c}"/><path d="M34 36 C40 30 46 28 50 28 M50 28 C54 28 60 30 66 36" fill="none" stroke="${shade(c, 0.78)}" stroke-width="1.6" stroke-linecap="round"/>` + shine;
    case 'sidepony':
      // Bangs swept across to her left
      return `<path d="M17 58 C12 12 88 12 83 58 C80 47 74 41 66 40 C56 39 44 44 34 52 C28 55 22 56 17 58 Z" fill="${c}"/>` + shine;
    case 'twinbraids':
      // Parted in the middle
      return `<path d="M17 58 C13 12 87 12 83 58 C80 48 70 41 58 39 L50 30 L42 39 C30 41 20 48 17 58 Z" fill="${c}"/>` + shine;
    case 'pixie': {
      let s = `<path d="M18 54 C13 12 87 12 82 54 C79 45 72 41 64 41 L60 36 L56 42 C46 39 30 42 18 54 Z" fill="${c}"/>`;
      for (const [x, y] of [[30, 44], [42, 41], [54, 40]]) s += `<path d="M${x - 6} ${y - 4} L${x} ${y + 5} L${x + 6} ${y - 4} Z" fill="${c}"/>`;
      return s + shine;
    }
    case 'undercut':
      // Short sides, a longer top swept over to his left
      return `<path d="M21 52 C17 18 83 18 79 52 C76 44 68 40 56 40 C42 40 28 44 21 52 Z" fill="${shade(c, 0.85)}"/><path d="M24 40 C24 18 60 10 78 26 C82 32 80 38 76 40 C68 32 52 30 38 34 C32 36 27 38 24 40 Z" fill="${c}"/>` + shine;
    case 'bowl':
      // A round cut with a blunt fringe straight across
      return `<path d="M15 60 C10 10 90 10 85 60 L83 50 L17 50 Z" fill="${c}"/><path d="M17 50 L83 50" stroke="${shade(c, 0.8)}" stroke-width="1.6"/>` + shine;
    case 'afro': {
      let s = `<path d="M18 54 C14 14 86 14 82 54 C76 44 24 44 18 54 Z" fill="${c}"/>`;
      for (let k = 0; k < 9; k++) s += `<circle cx="${(22 + k * 7).toFixed(1)}" cy="${(44 - Math.sin((k / 8) * Math.PI) * 6).toFixed(1)}" r="5" fill="${c}"/>`;
      return s;
    }
    case 'puffs': {
      let s = `<path d="M18 58 C13 13 87 13 82 58 C74 46 26 46 18 58 Z" fill="${c}"/>`;
      for (let k = 0; k < 9; k++) {
        const x = 24 + k * 6.5;
        s += `<circle cx="${x}" cy="${44 - Math.sin((k / 8) * Math.PI) * 4}" r="4.8" fill="${c}"/>`;
      }
      return s;
    }
    default:
      return girlBangs;
  }
}

// The headscarf: behind the head down over the shoulders, and a frame round the face drawn over it
function scarfBack(c) {
  return `<path d="M50 16 C78 16 90 38 90 62 C90 82 84 98 78 104 L22 104 C16 98 10 82 10 62 C10 38 22 16 50 16 Z" fill="${c}"/>`;
}
function scarfFront(c) {
  const fold = shade(c, 0.82);
  return `<path fill-rule="evenodd" fill="${c}" d="M50 18 C76 18 86 38 86 60 C86 80 74 92 50 92 C26 92 14 80 14 60 C14 38 24 18 50 18 Z M50 34.5 C36 34.5 26.5 45 26.5 60 C26.5 75 37 85.5 50 85.5 C63 85.5 73.5 75 73.5 60 C73.5 45 64 34.5 50 34.5 Z"/>
    <path d="M27 58 C28 44 38 35 50 35 C62 35 72 44 73 58" fill="none" stroke="${fold}" stroke-width="2" opacity=".7"/>
    <path d="M36 89 C44 95 58 95 66 89" fill="none" stroke="${fold}" stroke-width="2" stroke-linecap="round" opacity=".8"/>`;
}

// ---------------------------------------------------------------- clothes
const BODY = 'M22 100 C24 84 36 80 50 80 C64 80 76 84 78 100 Z';

function printPattern(id, kind, col) {
  const c = col;
  const tile = {
    dots: `<circle cx="4" cy="4" r="1.6" fill="${c}"/>`,
    stripes: `<rect width="8" height="3" fill="${c}"/>`,
    gingham: `<rect width="4" height="8" fill="${c}" opacity=".45"/><rect width="8" height="4" fill="${c}" opacity=".45"/>`,
    hearts: `<path d="M4 6.2 C1 4 1.4 1.8 3 1.9 C3.6 1.9 4 2.4 4 2.4 C4 2.4 4.4 1.9 5 1.9 C6.6 1.8 7 4 4 6.2 Z" fill="${c}"/>`,
    stars: `<path d="M4 1 L4.9 3.1 L7.2 3.2 L5.4 4.6 L6 6.8 L4 5.5 L2 6.8 L2.6 4.6 L0.8 3.2 L3.1 3.1 Z" fill="${c}"/>`,
    flowers: `<g fill="${c}"><circle cx="4" cy="2.6" r="1.1"/><circle cx="5.3" cy="3.6" r="1.1"/><circle cx="4.8" cy="5.1" r="1.1"/><circle cx="3.2" cy="5.1" r="1.1"/><circle cx="2.7" cy="3.6" r="1.1"/></g><circle cx="4" cy="4" r=".8" fill="#ffd166"/>`,
  }[kind];
  if (!tile) return '';
  return `<defs><pattern id="${id}" width="8" height="8" patternUnits="userSpaceOnUse">${tile}</pattern></defs>`;
}

// What shows of the outfit at the neck and shoulders, drawn over the body and under the face
function neckline(F, look) {
  const top = look.top || '#ef5b6f';
  const bottom = look.bottom || '#2c3e66';
  const trim = F.trim;
  const dark = shade(top, 0.8);
  const vCollar = `<path d="M40 81 L50 90 L60 81" fill="none" stroke="#fffaf4" stroke-width="4" stroke-linejoin="round"/>`;
  switch (F.design) {
    case 'sundress':
      return `<path d="M33 87 C40 84 60 84 67 87 L72 100 L28 100 Z" fill="none"/><path d="M38 80 L38 88 M62 80 L62 88" stroke="${dark}" stroke-width="3" stroke-linecap="round"/><path d="M30 90 C40 86 60 86 70 90" fill="none" stroke="${trim}" stroke-width="2.5"/>`;
    case 'puff':
      return `<ellipse cx="25" cy="92" rx="8" ry="7" fill="${top}"/><ellipse cx="75" cy="92" rx="8" ry="7" fill="${top}"/><path d="M50 82 C44 81 37 83 38 88 C40 92 47 91 50 85 C53 91 60 92 62 88 C63 83 56 81 50 82 Z" fill="${trim}"/><circle cx="50" cy="93" r="1.5" fill="${trim}"/><circle cx="50" cy="98" r="1.5" fill="${trim}"/>`;
    case 'cardigan':
      return `<path d="M41 81 L50 96 L59 81 Z" fill="${trim}"/><path d="M41 81 L50 96 L59 81" fill="none" stroke="${dark}" stroke-width="2"/><path d="M42 82 L47 86 L50 82 M58 82 L53 86 L50 82" fill="none" stroke="${shade(trim, 0.85)}" stroke-width="1.4"/><circle cx="50" cy="99" r="1.4" fill="${dark}"/>`;
    case 'abaya':
      return `<path d="M38 82 C44 86 56 86 62 82" fill="none" stroke="${trim}" stroke-width="3"/><path d="M50 85 L50 100" stroke="${trim}" stroke-width="2.4" stroke-dasharray="2 2"/>`;
    case 'overalls':
    case 'heart':
      return `${vCollar}<path d="M36 100 L38 90 L62 90 L64 100 Z" fill="${bottom}"/><path d="M36 90 L34 82 M64 90 L66 82" stroke="${bottom}" stroke-width="3.4" stroke-linecap="round"/><circle cx="39" cy="91.5" r="1.5" fill="#ffd166"/><circle cx="61" cy="91.5" r="1.5" fill="#ffd166"/>${F.design === 'heart' ? `<path d="M50 99 C44 95 45 91.5 47.5 91.8 C48.7 91.9 50 93 50 93 C50 93 51.3 91.9 52.5 91.8 C55 91.5 56 95 50 99 Z" fill="${trim}"/>` : ''}`;
    case 'hoodie':
    case 'cosy':
    case 'hoodiedress': {
      const s = F.design === 'hoodie' ? '#fffaf4' : trim;
      return `<path d="M44 84 L43 96 M56 84 L57 96" stroke="${s}" stroke-width="1.8" stroke-linecap="round"/><circle cx="43" cy="97" r="1.6" fill="${s}"/><circle cx="57" cy="97" r="1.6" fill="${s}"/>`;
    }
    case 'polo':
      return `<path d="M50 83 L40 80 L37 87 Z M50 83 L60 80 L63 87 Z" fill="${trim}"/><path d="M50 84 L50 95" stroke="${dark}" stroke-width="1.4"/><circle cx="50" cy="88" r="1.2" fill="${trim}"/><circle cx="50" cy="92" r="1.2" fill="${trim}"/><path d="M60 92 C58 90.5 58.4 89.4 59.2 89.5 C59.6 89.5 60 89.9 60 89.9 C60 89.9 60.4 89.5 60.8 89.5 C61.6 89.4 62 90.5 60 92 Z" fill="${look.accent || '#ff7fa3'}"/>`;
    case 'vest':
      return `<path d="M40 81 L50 90 L60 81" fill="none" stroke="#fffaf4" stroke-width="3" stroke-linejoin="round"/><path d="M30 100 C31 90 36 84 42 82 L50 96 L58 82 C64 84 69 90 70 100 Z" fill="${trim}"/><path d="M44 84 L50 87 L56 84 L56 90 L50 87 L44 90 Z" fill="${look.accent || '#ffd166'}"/>`;
    case 'thobe':
      return `<path d="M42 82 C46 85 54 85 58 82" fill="none" stroke="${shade(top, 0.85)}" stroke-width="2.4"/><path d="M50 85 L50 100" stroke="${shade(top, 0.85)}" stroke-width="1.6"/><circle cx="50" cy="89" r="1.3" fill="${trim}"/><circle cx="50" cy="94" r="1.3" fill="${trim}"/>`;
    case 'doctor':
      // A white coat open over the dress, lapels, and the stethoscope round the neck
      return `<path d="M20 100 C22 90 31 84 41 82 L46.5 100 Z M80 100 C78 90 69 84 59 82 L53.5 100 Z" fill="#fbfaf7"/><path d="M41 82 L44 92 L39 90 Z M59 82 L56 92 L61 90 Z" fill="#e6e2d9"/><path d="M39.5 82 C36 90 39 96 38.5 100 M60.5 82 C64 90 61 95 61.5 100" fill="none" stroke="${trim}" stroke-width="2.2" stroke-linecap="round"/><circle cx="38.5" cy="98.5" r="2.6" fill="#d5dae2" stroke="${trim}" stroke-width="1"/>`;
    case 'engineer':
      // An open hoodie over a T-shirt, a lanyard with the work badge and headphones round the neck
      return `<path d="M42 82 C46 85.5 54 85.5 58 82 L55.5 100 L44.5 100 Z" fill="${trim}"/><path d="M42 82 L44.5 100 M58 82 L55.5 100" stroke="#cfd4dc" stroke-width="1.2"/><path d="M44 83.5 L50 94 L56 83.5" fill="none" stroke="#2c3e66" stroke-width="1.3"/><rect x="46.6" y="93" width="6.8" height="7" rx="1.2" fill="#fffaf4"/><rect x="46.6" y="93" width="6.8" height="2" fill="#3fbf7f"/><path d="M33 86 C36 79 64 79 67 86" fill="none" stroke="#2b2530" stroke-width="2.6"/><rect x="28.5" y="82" width="8.5" height="11" rx="4" fill="${look.accent || '#ffd166'}"/><rect x="63" y="82" width="8.5" height="11" rx="4" fill="${look.accent || '#ffd166'}"/>`;
    case 'jeans':
      return `<path d="M40 81.5 C45 86 55 86 60 81.5" fill="none" stroke="${dark}" stroke-width="2.2" stroke-linecap="round"/>`;
    case 'tracksuit':
      return `<path d="M44 81 L50 84 L56 81" fill="none" stroke="${trim}" stroke-width="2"/><path d="M50 84 L50 100" stroke="${shade(top, 0.7)}" stroke-width="1.6"/><path d="M26 96 C29 89 34 85 38 84 M74 96 C71 89 66 85 62 84" fill="none" stroke="${trim}" stroke-width="2.2"/>`;
    default:
      return vCollar;
  }
}

// A hood lying behind the neck, under the head
function hood(F, look) {
  if (F.design !== 'hoodie' && F.design !== 'cosy' && F.design !== 'hoodiedress' && F.design !== 'engineer') return '';
  return `<path d="M24 92 C22 76 34 70 50 70 C66 70 78 76 76 92 Z" fill="${shade(look.top || '#3f7bf0', 0.85)}"/>`;
}

// ---------------------------------------------------------------- face
// The face follows the 3D one (src/looks/proportions.js): the portrait's head is about 68 units wide
// where the 3D head is 0.6 m across, so a metre there is about 113 units here
const U = 113;
const EYE_X = [50 - PROP.eyeX * U, 50 + PROP.eyeX * U];
// The middle of the eyes, and how far the nose, mouth, cheeks and freckles move down with them
const EYE_Y = 59 - (PROP.eyeY + 0.025) * U;
const DROP = PROP.faceDrop * U;

// Each eye shape as on the 3D face, in portrait units (about a centimetre): half width, half height
// above and below the middle, the iris's share of it, a tilt in degrees
const EYE_SHAPE = { classic: [4.9, 6.2, 6.2, 0.82, 0], sparkle: [5.4, 6.9, 6.9, 0.86, 0], almond: [6, 4.3, 4, 0.92, 11.5], sleepy: [5.2, 2.2, 5.2, 0.86, 0], dot: [2.9, 3.2, 3.2, 0.7, 0] };

// id: unique per portrait (each eye clips its iris to its own outline); wings: lash wings at the outer corners
function eyes(F, girl, id, wings) {
  const colored = F.eyeColor !== '#1d130f';
  // As on the 3D face (src/looks/face.js): the eye's body is its colour deepened toward black, and the
  // colour itself shows as a crescent along the bottom with a softer band above it
  const base = colored ? F.eyeColor : '#5a3524';
  const iris = mixHex(base, '#120b08', PROP.eyeColorDim);
  const deep = mixHex(base, '#120b08', PROP.eyeDeep);
  const mid = mixHex(iris, deep, 0.52);
  const glow = mixHex(base, '#ffd9a8', 0.4);
  const dark = '#2a1911'; // lash lines and closed eyes
  let s = '';
  const mood = F.mood || 'smile';
  const S = ({ small: 0.8, normal: 1, big: 1.2 }[F.eyeSize] || 1) * (mood === 'surprised' ? 1.1 : 1) * PROP.eye;
  const n = (v) => +v.toFixed(2);
  for (const [i, x] of EYE_X.entries()) {
    const side = i ? 1 : -1; // outer corner direction (the eye on the right is the kid's left)
    const y = EYE_Y;
    // Happy closes both eyes into smiling arcs; a wink closes the kid's left eye
    const shape = mood === 'happy' || (mood === 'wink' && side === 1) ? 'happy' : F.eyes;
    const E = EYE_SHAPE[shape] || EYE_SHAPE.classic;
    const a = E[0] * S * PROP.eyeNarrow;
    const bt = E[1] * S;
    const bb = E[2] * S * (shape === 'happy' ? 1 : 1 - PROP.eyeSmile);
    if (shape === 'happy') {
      s += `<path d="M${n(x - a)} ${n(y + 1.2)} Q${x} ${n(y - bt * 0.95)} ${n(x + a)} ${n(y + 1.2)}" fill="none" stroke="${dark}" stroke-width="${F.lashes ? 2.2 : 1.9}" stroke-linecap="round"/>`;
      continue;
    }
    const outline = `M${n(x - a)} ${y} A${n(a)} ${n(bt)} 0 0 1 ${n(x + a)} ${y} A${n(a)} ${n(bb)} 0 0 1 ${n(x - a)} ${y} Z`;
    const hr = (shape === 'dot' ? 0.3 : PROP.eyeShine) * a * (shape === 'sparkle' ? 1.18 : 1);
    s += `<g${E[4] ? ` transform="rotate(${-E[4] * side} ${x} ${y})"` : ''}>`;
    if (shape === 'dot') {
      s += `<path d="${outline}" fill="${deep}"/>${colored ? `<ellipse cx="${x}" cy="${n(y + 0.2)}" rx="${n(a * 0.62)}" ry="${n(bt * 0.62)}" fill="${iris}"/>` : ''}`;
    } else {
      const t = PROP.eyeColor * bb; // how tall the crescent is at its middle
      const clip = `${id}e${i}`;
      let inner = '';
      if (t > 0) {
        const low = y + bb * 0.965;
        const ry = (bt + bb) * 0.75;
        // Everything above h (at the middle of the eye) in one colour; wider than the eye, so no ring
        const cover = (h, col) => `<ellipse cx="${x}" cy="${n(low - h - ry)}" rx="${n(a * 1.25)}" ry="${n(ry)}" fill="${col}"/>`;
        inner = `<path d="${outline}" fill="${iris}" transform="translate(${x} ${y}) scale(0.965) translate(${-x} ${-y})"/>`;
        if (PROP.eyeGlow > 0) inner += `<ellipse cx="${x}" cy="${n(low - t * 0.5)}" rx="${n(a * 0.5)}" ry="${n(t * 0.55)}" fill="${glow}"/>`;
        if (PROP.eyeBand > 0) inner += cover(t, mid);
        inner += cover(PROP.eyeBand > 0 ? t * (1 + PROP.eyeBand) : t, deep);
      }
      s += `<clipPath id="${clip}"><path d="${outline}"/></clipPath><path d="${outline}" fill="${deep}"/><g clip-path="url(#${clip})">${inner}</g>`;
    }
    // Highlights on the same side in both eyes (one light): a big one high in the eye, a small one low
    const hy = shape === 'dot' ? y - bt * 0.3 : y - Math.min(bt * 0.44, bt - hr * 1.05);
    s += `<circle cx="${n(x - a * 0.3)}" cy="${n(hy)}" r="${n(hr)}" fill="#fff"/>`;
    if (shape !== 'dot') {
      const h2 = hr * PROP.eyeShine2;
      if (h2 > 0) s += `<circle cx="${n(x + a * 0.36)}" cy="${n(y + bb * 0.32)}" r="${n(h2)}" fill="#fff"/>`;
      if (shape === 'sparkle' && h2 > 0) s += `<circle cx="${n(x + a * 0.5)}" cy="${n(y - bt * 0.12)}" r="${n(h2 * 0.55)}" fill="#fff"/>`;
    }
    const lid = LIDS[mood] && shape !== 'dot' ? eyeLid(x, y, side, [a, bt], LIDS[mood], skinOf(F), F.lashes) : '';
    s += lid;
    // The upper lash line, thicker with lashes, with wings past the outer corner
    if (!lid && (shape !== 'dot' || F.lashes)) {
      s += `<path d="M${n(x - a * 1.02)} ${n(y - 0.3)} A${n(a * 1.02)} ${n(bt * 1.03)} 0 0 1 ${n(x + a * 1.02)} ${n(y - 0.3)}" fill="none" stroke="${dark}" stroke-width="${n((F.lashes ? 1.25 : 0.75) * PROP.lash)}" stroke-linecap="round"/>`;
      if (F.lashes && wings) {
        const ex = x + a * 0.93 * side;
        const ey = y - bt * 0.37;
        s += `<path d="M${n(ex)} ${n(ey)} L${n(ex + 1.6 * side)} ${n(ey - 1.1)} M${n(ex - a * 0.2 * side)} ${n(ey - bt * 0.22)} L${n(ex + 1.2 * side - a * 0.2 * side)} ${n(ey - bt * 0.22 - 1.7)}" stroke="${dark}" stroke-width=".8" stroke-linecap="round"/>`;
      }
    }
    s += '</g>';
  }
  return s;
}

// The eyelid each mood draws over an open eye: its edge crosses the eye's middle at c (share of the half
// height) and slopes by k (+ rising outward)
const LIDS = { sad: { c: 0.32, k: -0.5, rim: true }, angry: { c: 0.2, k: 0.62, rim: true }, calm: { c: 0.42, k: 0, rim: true }, shy: { c: 0.55, k: -0.15, rim: false } };
const skinOf = (F) => F.skin || '#f8dccb';

function eyeLid(cx, cy, side, [rx0, ry0], lid, skin, lashes) {
  const rx = rx0 + 0.3;
  const ry = ry0 + 0.4;
  const top = [];
  const edge = [];
  for (let k = 0; k <= 12; k++) {
    const x = -rx + (2 * rx * k) / 12;
    const t = ry * Math.sqrt(Math.max(0, 1 - (x / rx) ** 2));
    const e = Math.min(t, Math.max(-t, ry * (lid.c + lid.k * side * (x / rx))));
    top.push([cx + x, cy - t]);
    edge.push([cx + x, cy - e]);
  }
  const f = ([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`;
  let s = `<path d="M${top.map(f).join(' L')} L${edge.slice().reverse().map(f).join(' L')} Z" fill="${skin}"/>`;
  s += `<path d="M${edge.slice(1, -1).map(f).join(' L')}" fill="none" stroke="#2a1911" stroke-width="${lid.rim ? (lashes ? 1.25 : 0.9) : 0.6}" stroke-linecap="round" stroke-linejoin="round"/>`;
  return s;
}

// Eyebrows per mood: extra tilt (+ lowers the inner end, in radians as on the 3D face) and height
const BROWS = { happy: [-0.1, -0.8], sad: [-0.45, -0.6], angry: [0.55, 1.2], surprised: [-0.12, -2.4], shy: [-0.25, -0.4], calm: [0, 0.3] };

// Eyebrow styles as on the 3D face: half length, thickness at the inner end and at the tail, arch, tilt, lift
const BROW_STYLE = { soft: [3, 0.62, 0.3, 0.6, 0.14, 0], arched: [3.5, 0.58, 0.24, 1.5, 0.1, 0.2], straight: [3.4, 0.6, 0.36, 0.15, 0.03, -0.4], thick: [3.4, 0.98, 0.45, 0.6, 0.1, 0.2] };

function brows(F, hair) {
  const mood = F.mood || 'smile';
  const style = F.brows === 'none' && (mood === 'sad' || mood === 'angry' || mood === 'surprised') ? 'soft' : F.brows;
  if (style === 'none') return '';
  const c = shade(hair, 0.85);
  const [len, t0, t1, arch, tilt, dy] = BROW_STYLE[style] || BROW_STYLE.soft;
  const [mt, my] = BROWS[mood] || [0, 0];
  const S = { small: 0.8, normal: 1, big: 1.2 }[F.eyeSize] || 1;
  let s = '';
  for (const [i, x] of EYE_X.entries()) {
    const side = i ? 1 : -1;
    const E = EYE_SHAPE[F.eyes] || EYE_SHAPE.classic;
    const y = EYE_Y - Math.max(E[1], 5) * S * PROP.eye - (2.4 - (0.021 - PROP.browGap) * 100) + my - dy;
    const slope = tilt + mt + PROP.browKind;
    const top = [];
    const bot = [];
    for (let k = 0; k <= 8; k++) {
      const t = -1 + k / 4;
      const px = x + len * t * side;
      const py = y - (arch * (1 - t * t) + slope * len * t);
      const h = (t0 + ((t1 - t0) * (t + 1)) / 2) * (1 - 0.5 * Math.max(0, Math.abs(t) - 0.75) * 4) * 1.25 * PROP.browBold;
      top.push(`${px.toFixed(2)} ${(py - h).toFixed(2)}`);
      bot.push(`${px.toFixed(2)} ${(py + h).toFixed(2)}`);
    }
    s += `<path d="M${top.join(' L')} L${bot.reverse().join(' L')} Z" fill="${c}" stroke="${c}" stroke-width=".5" stroke-linejoin="round"/>`;
  }
  return s;
}

function nose(F, skin) {
  const c = shade(skin, 0.82);
  return `<g transform="translate(0 ${DROP.toFixed(1)})">${noseShape(F, c, skin)}</g>`;
}
function noseShape(F, c, skin) {
  switch (F.nose) {
    case 'round':
      return `<ellipse cx="50" cy="64.5" rx="2.6" ry="2" fill="${c}"/>`;
    case 'tiny':
      return `<circle cx="50" cy="64.5" r=".9" fill="${shade(skin, 0.72)}"/>`;
    case 'pointy':
      return `<path d="M50.5 61.5 L48.6 65.4 L51 65.6" fill="none" stroke="${shade(skin, 0.7)}" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>`;
    default:
      return `<ellipse cx="50" cy="64.6" rx="1.6" ry="1.1" fill="${c}"/>`;
  }
}

function mouth(F) {
  return `<g transform="translate(0 ${DROP.toFixed(1)})">${mouthShape(F)}</g>`;
}
function mouthShape(F) {
  const c = F.lips;
  switch (MOOD_MOUTH[F.mood] || F.mouth) {
    case 'line':
      return `<path d="M45 69.6 Q50 70.6 55 69.6" fill="none" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/>`;
    case 'frown':
      return `<path d="M44 72 Q50 66.6 56 72" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round"/>`;
    case 'grumpy':
      return `<path d="M44.6 70.6 Q50 68.4 55.4 70.6" fill="none" stroke="${c}" stroke-width="3" stroke-linecap="round"/>`;
    case 'o':
      return `<ellipse cx="50" cy="70.6" rx="3.4" ry="4.1" fill="${shade(c, 0.8)}"/><ellipse cx="50" cy="71" rx="1.9" ry="2.3" fill="${shade(c, 0.45)}"/>`;
    case 'shy':
      return `<path d="M46.8 68.6 Q50 71.4 53.2 68.6" fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>`;
    case 'grin':
      return `<path d="M43 68 Q50 70 57 68 Q56.5 76 50 76.5 Q43.5 76 43 68 Z" fill="${shade(c, 0.7)}"/><path d="M44 68.6 Q50 70.2 56 68.6 L55.6 70.4 Q50 71.6 44.4 70.4 Z" fill="#fff"/><ellipse cx="50" cy="74.2" rx="3.2" ry="1.6" fill="#ff8fa0"/>`;
    case 'cat':
      return `<path d="M44 68.5 Q47 72 50 68.5 Q53 72 56 68.5" fill="none" stroke="${c}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`;
    case 'small':
      return `<ellipse cx="50" cy="70" rx="2.4" ry="2.8" fill="${shade(c, 0.85)}"/>`;
    case 'smirk':
      return `<path d="M44.5 70 Q50 72.5 56 67.5" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round"/>`;
    default:
      return `<path d="M45.6 68 C46.4 72.6 53.6 72.6 54.4 68" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round"/>`; // a round arc, as on the 3D face
  }
}

function cheeks(F) {
  return `<g transform="translate(0 ${(DROP * 1.25).toFixed(1)})">${cheekShapes(F)}</g>`;
}
function cheekShapes(F) {
  let s = '';
  const blush = F.mood === 'shy' ? 'shy' : F.blush === 'off' && F.mood === 'happy' ? 'soft' : F.blush;
  const o = { soft: 0.36, rosy: 0.6, shy: 0.82 }[blush];
  const cr = 5 * PROP.cheek;
  if (o) for (const cx of [31, 69]) s += `<ellipse cx="${cx}" cy="67" rx="${cr.toFixed(1)}" ry="${(cr * 0.68).toFixed(1)}" fill="#ff8fa0" opacity="${o}"/>`;
  if (F.freckles !== 'off') {
    const spots = F.freckles === 'lots' ? [[-3.5, -1.5], [0, 0], [3.5, -1.2], [-1.8, 2], [2, 2.2], [5, 1]] : [[-2.5, -0.5], [1, 0.8], [3.5, -1]];
    for (const [x0] of [[31], [69]]) for (const [dx, dy] of spots) s += `<circle cx="${(x0 + dx).toFixed(1)}" cy="${(64.5 + dy).toFixed(1)}" r=".75" fill="#a0643c" opacity=".55"/>`;
  }
  return s;
}

function glasses(F) {
  if (F.glasses === 'none') return '';
  // Over the eyes wherever they sit (the shapes below are drawn round y = 58.5, as the eyes were)
  const shift = (EYE_Y - 59).toFixed(1);
  const c = F.glassesColor;
  const bridge = `<path d="M45.5 58 Q50 55.5 54.5 58" fill="none" stroke="${c}" stroke-width="1.6"/>`;
  const arms = `<path d="M31 57 L23 55.5 M69 57 L77 55.5" stroke="${c}" stroke-width="1.6" stroke-linecap="round"/>`;
  let rims = '';
  for (const x of EYE_X) {
    if (F.glasses === 'square') rims += `<rect x="${x - 7}" y="53" width="14" height="11" rx="2.6" fill="#fff" fill-opacity=".18" stroke="${c}" stroke-width="1.8"/>`;
    else if (F.glasses === 'cateye') {
      const side = x > 50 ? 1 : -1;
      rims += `<path d="M${x - 6.5 * side} 57 Q${x - 6.5 * side} 64.5 ${x} 64.5 Q${x + 6.8 * side} 64.5 ${x + 7.4 * side} 57.5 L${x + 8.4 * side} 52 Q${x + 2 * side} 53.5 ${x - 6.5 * side} 57 Z" fill="#fff" fill-opacity=".18" stroke="${c}" stroke-width="1.8" stroke-linejoin="round"/>`;
    } else if (F.glasses === 'heart') rims += `<path d="M${x} 65 C${x - 9} 59 ${x - 7.5} 52 ${x - 3.6} 52.4 C${x - 1.6} 52.6 ${x} 54.6 ${x} 54.6 C${x} 54.6 ${x + 1.6} 52.6 ${x + 3.6} 52.4 C${x + 7.5} 52 ${x + 9} 59 ${x} 65 Z" fill="${shade(c, 0.6)}" fill-opacity=".55" stroke="${c}" stroke-width="1.8" stroke-linejoin="round"/>`;
    else rims += `<circle cx="${x}" cy="58.5" r="7" fill="#fff" fill-opacity=".18" stroke="${c}" stroke-width="1.8"/>`;
  }
  return `<g transform="translate(0 ${shift})">${arms}${bridge}${rims}</g>`;
}

// ---------------------------------------------------------------- accessories
function headwear(A, accent) {
  let s = '';
  if (A.headband) s += `<path d="M20 46 C22 22 78 22 80 46" fill="none" stroke="${A.headband}" stroke-width="4.5" stroke-linecap="round"/>`;
  if (A.flower) {
    const c = A.flower;
    s += `<g transform="translate(73 37)">${[0, 72, 144, 216, 288].map((a) => `<circle cx="${(Math.cos((a * Math.PI) / 180) * 3.6).toFixed(2)}" cy="${(Math.sin((a * Math.PI) / 180) * 3.6).toFixed(2)}" r="3.1" fill="${c}"/>`).join('')}<circle r="2" fill="#ffd166"/></g>`;
  }
  if (A.sunhat) {
    const c = A.sunhat;
    s += `<ellipse cx="50" cy="33" rx="42" ry="9" fill="${c}"/><path d="M27 33 C27 12 73 12 73 33 Z" fill="${c}"/><path d="M27.5 30 C36 33.5 64 33.5 72.5 30 L72.8 26 C64 29.5 36 29.5 27.2 26 Z" fill="${accent}"/><path d="M14 35 C30 41 70 41 86 35" fill="none" stroke="${shade(c, 0.85)}" stroke-width="1.4"/>`;
  }
  if (A.cap) {
    const c = A.cap;
    s += `<path d="M18 44 C16 16 84 16 82 44 C70 38 30 38 18 44 Z" fill="${c}"/><path d="M18 44 C30 38 54 38 66 42 C58 50 30 52 10 47 C10 45 14 44 18 44 Z" fill="${shade(c, 0.82)}"/><circle cx="50" cy="20.5" r="2" fill="${shade(c, 0.8)}"/>`;
  }
  if (A.headphones) {
    const c = A.headphones;
    s += `<path d="M18 56 C14 18 86 18 82 56" fill="none" stroke="${c}" stroke-width="4" stroke-linecap="round"/><rect x="11" y="50" width="10" height="15" rx="4.5" fill="${c}"/><rect x="79" y="50" width="10" height="15" rx="4.5" fill="${c}"/>`;
  }
  return s;
}

function bow(color) {
  return `<g transform="translate(30 30) rotate(-20)"><ellipse cx="-6" cy="0" rx="7" ry="5" fill="${color}"/><ellipse cx="6" cy="0" rx="7" ry="5" fill="${color}"/><circle r="3" fill="${shade(color, 0.8)}"/></g>`;
}

function chest(A) {
  let s = '';
  if (A.bunnybag || A.backpack) {
    const c = shade(A.bunnybag || A.backpack, 0.82);
    s += `<path d="M31 100 L33 84 M69 100 L67 84" stroke="${c}" stroke-width="3.6" stroke-linecap="round"/>`;
  }
  if (A.scarf) {
    const c = A.scarf;
    s += `<path d="M32 86 C38 80 62 80 68 86 C68 91 32 91 32 86 Z" fill="${c}"/><path d="M58 88 L62 100 L55 100 L53 89 Z" fill="${shade(c, 0.88)}"/>`;
  }
  if (A.necklace) {
    const c = A.necklace;
    s += `<path d="M40 82 Q50 92 60 82" fill="none" stroke="${c}" stroke-width="1.1"/><path d="M50 93 C46.5 90.5 47 88.4 48.6 88.5 C49.3 88.5 50 89.2 50 89.2 C50 89.2 50.7 88.5 51.4 88.5 C53 88.4 53.5 90.5 50 93 Z" fill="${c}"/>`;
  }
  if (A.badge) s += `<path d="M44 82 L56 92" stroke="#3b2b3f" stroke-width="1" opacity=".6"/><rect x="54" y="90" width="9" height="7" rx="1.5" fill="#fffaf4" stroke="${A.badge}" stroke-width="1.6"/><rect x="56" y="92" width="5" height="1.4" fill="${A.badge}"/>`;
  return s;
}

// ---------------------------------------------------------------- portrait
export function avatar(look, size = 64) {
  let F;
  try {
    F = resolveLook(look);
  } catch {
    F = resolveLook({ gender: look.gender || 'girl' });
  }
  const girl = F.girl;
  const hair = look.hair || '#2a1a13';
  const skin = look.skin || '#f8dccb';
  F.skin = skin; // the eyelids are skin coloured
  const top = look.top || '#ef5b6f';
  const accent = look.accent || '#ff7fa3';
  const style = look.hairstyle || (girl ? 'pigtails' : 'short');
  const A = F.acc || {};
  const scarf = style === 'hijab';
  const hatOn = A.sunhat || A.cap;
  const id = `av${++uid}`;
  const print = F.pattern !== 'none' && F.printOn === 'top' ? printPattern(id, F.pattern, F.print) : '';
  const faceShape =
    F.face === 'oval'
      ? `<ellipse cx="50" cy="56" rx="28" ry="31.5" fill="${skin}"/>`
      : F.face === 'heart'
        ? `<path d="M50 88 C40 87 24 78 21 62 C18 44 30 25 50 25 C70 25 82 44 79 62 C76 78 60 87 50 88 Z" fill="${skin}"/>`
        : `<path d="M50 85 C37 85 21 75.5 20.2 56 C19.6 38 32 25 50 25 C68 25 80.4 38 79.8 56 C79 75.5 63 85 50 85 Z" fill="${skin}"/>`;
  // Ears show beside a close crop (and never under a headscarf)
  const ears = !scarf && CROPPED.has(style) ? [19.6, 80.4].map((x) => `<ellipse cx="${x}" cy="59.5" rx="3.3" ry="5.2" fill="${skin}"/><ellipse cx="${x + (x < 50 ? 0.5 : -0.5)}" cy="59.8" rx="1.4" ry="2.9" fill="${shade(skin, 0.86)}"/>`).join('') : '';
  const ties = style === 'pigtails' ? `<circle cx="20" cy="58" r="3.5" fill="${accent}"/><circle cx="80" cy="58" r="3.5" fill="${accent}"/>` : '';
  return `<svg class="avatar" width="${size}" height="${size}" viewBox="0 0 100 100" aria-label="${look.name || ''}" role="img">${print}
    ${scarf ? scarfBack(accent) : hairBack(style, hair, hatOn)}
    ${hood(F, look)}
    ${scarf ? '' : hairBase(girl, hair, style)}
    ${ears}
    <path d="${BODY}" fill="${top}"/>${print ? `<path d="${BODY}" fill="url(#${id})" opacity=".9"/>` : ''}
    ${neckline(F, look)}
    ${chest(A)}
    ${faceShape}
    ${scarf ? scarfFront(accent) : hairFront(style, hair)}
    ${scarf ? '' : ties}
    ${A.bow && !scarf && !hatOn ? bow(A.bow) : ''}
    ${headwear(A, accent)}
    ${brows(F, hair)}
    ${eyes(F, girl, id, F.eyes !== 'classic' || look.lashes === true)}
    ${cheeks(F)}
    ${nose(F, skin)}
    ${mouth(F)}
    ${glasses(F)}
  </svg>`;
}
