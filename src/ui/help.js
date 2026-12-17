// The How to play panel: four small blocks to scan, with the words for this device: touch gestures (and
// the icon of the on-screen button they mean) on a touch screen, keys on a keyboard.
import { svgIcon } from '../icons.js';

const k = (...keys) => keys.map((x) => `<kbd>${x}</kbd>`).join('');
const ic = (name) => `<i class="hp-ic">${svgIcon(name, 16)}</i>`;

// Each block: its title and rows of [what you press, what it does]. Built when the panel is, because some
// icons are added to the set after this file loads.
const KEYS = () => [
  ['Move', [
    [`${k('W', 'A', 'S', 'D')} or arrows`, 'walk, drive, ride'],
    [k('Shift'), 'run'],
    [k('Space'), 'jump; again in the air to flip'],
    [`${k('Space')} in the car`, 'hold to drift, tap to honk'],
    ['Click the ground', 'walk there'],
  ]],
  ['Do things', [
    [k('E'), 'stamp, go inside, ride, sit'],
    [k('H'), 'hold hands'],
    [k('K'), 'scooters on and off'],
    [`${k('1')} to ${k('0')}`, 'dances'],
  ]],
  ['Together', [
    [`${k('Tab')} or ${k('Q')}`, 'switch Roji and Homama'],
    [k('C'), 'wardrobe'],
    [k('J'), 'journey book'],
    ['Play together', 'two devices, one town'],
  ]],
  ['Screen', [
    [`Wheel or ${k('+', '-')}`, 'zoom'],
    ['Click the small map', 'the whole island'],
    [`${k('F')} ${k('M')}`, 'full screen, sound'],
    [k('Esc'), 'close a panel'],
  ]],
];
const TOUCH = () => [
  ['Move', [
    [`${ic('stick')} Thumbstick`, 'walk; push to the edge to run'],
    [`${ic('up')} Up arrow`, 'jump; again in the air to flip'],
    [`${ic('up')} in the car`, 'hold to drift, tap to honk'],
    [`${ic('tap')} Tap the ground`, 'walk there'],
  ]],
  ['Do things', [
    ['<i class="hp-ic hp-a">A</i> Big button', 'stamp, go inside, ride, sit'],
    [`${ic('hands')} Two kids`, 'hold hands'],
    [`${ic('scooter')} Scooter`, 'ride around faster'],
    [`${ic('music')} Music note`, 'dances'],
  ]],
  ['Together', [
    ['Face, top right', 'switch Roji and Homama'],
    [`${ic('together')} Two phones`, 'play together on two devices'],
    [`${ic('book')} Book`, 'journey book'],
    [`${ic('menu')} Menu`, 'wardrobe, sound, this help'],
  ]],
  ['Screen', [
    [`${ic('zoom')} Pinch`, 'zoom'],
    [`${ic('map')} Small map`, 'the whole island'],
    [`${ic('close')} X, top right`, 'leave any game'],
  ]],
];

export function helpHtml(touch, canFullscreen) {
  const blocks = (touch ? TOUCH() : KEYS())
    .map(([title, rows]) => `<section class="hp-block"><h4>${title}</h4><dl>${rows.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl></section>`)
    .join('');
  return `<div class="modal-card help-card"><div class="hp-head"><h3>How to play</h3><button id="help-close" class="round small" aria-label="Close" title="Close">${svgIcon('close', 16)}</button></div>
    <div class="hp-grid">${blocks}</div>
    <div class="help-row"><button id="btn-tips" class="btn ghost">Show the first steps again</button>${canFullscreen ? '<button id="btn-fullscreen" class="btn ghost">Full screen</button>' : ''}<button id="btn-reset" class="btn ghost">Start the journey over</button></div></div>`;
}
