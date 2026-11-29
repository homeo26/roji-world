// The Kart Race tracks and cups. Every position is metres along the centre line from the first control
// point (s); the start line is at `start`. Features snap to the straightest stretch nearby when they load.
// d > 0 is the driver's left, the road is 2 * hw wide.

export const TRACKS = [
  {
    id: 'circuit',
    name: 'Roji World Circuit',
    sub: 'Flowers, flags and a lily pond path',
    theme: 'meadow',
    ctrl: [[-40, 42], [0, 44], [34, 42], [56, 30], [61, 9], [52, -6], [33, -6], [20, -16], [21, -36], [7, -54], [-17, -52], [-27, -32], [-40, -20], [-60, -14], [-68, 10], [-60, 33]],
    start: 26,
    hw: 5,
    pads: [44, 128, 262, 330],
    rows: [88, 148, 300],
    ramps: [{ s: 112 }],
    coins: [{ s: 62, d: -2.4, n: 6 }, { s: 244, d: 2.2, n: 5 }, { s: 314, d: 0, n: 6 }],
    shortcut: { s: 158, len: 80, hw: 1.9, name: 'Lily pond path' },
    sky: '#a6dde2',
    fog: [90, 260],
  },
  {
    id: 'candy',
    name: 'Candy Canyon',
    sub: 'Jumps over the chocolate river',
    theme: 'candy',
    ctrl: [[-50, 40], [0, 42], [40, 38], [62, 20], [64, -5], [50, -22], [30, -20], [18, -5], [2, -2], [-10, -18], [-8, -42], [-28, -55], [-52, -48], [-66, -25], [-70, 5], [-64, 28]],
    start: 22,
    hw: 5,
    pads: [100, 132, 192, 320],
    rows: [84, 200, 296],
    ramps: [{ s: 56, gap: 7 }, { s: 350, gap: 7 }],
    coins: [{ s: 112, d: 0, n: 6 }, { s: 252, d: -2, n: 5 }, { s: 378, d: 2, n: 6 }],
    shortcut: { s: 214, len: 85, hw: 1.8, name: 'Wafer bridge' },
    sky: '#ffd9e4',
    fog: [80, 240],
  },
  {
    id: 'seaside',
    name: 'Sunset Boardwalk',
    sub: 'A tunnel, the pier and the sea',
    theme: 'seaside',
    ctrl: [[-70, 20], [-20, 26], [30, 24], [60, 12], [70, -8], [58, -26], [36, -28], [28, -44], [34, -64], [16, -80], [-8, -78], [-18, -60], [-12, -40], [-24, -26], [-50, -24], [-70, -12], [-80, 4]],
    start: 30,
    hw: 5,
    pads: [60, 150, 250, 352],
    rows: [104, 196, 312],
    ramps: [{ s: 330 }],
    coins: [{ s: 76, d: 2, n: 6 }, { s: 236, d: 0, n: 5 }, { s: 390, d: -2, n: 6 }],
    shortcut: { s: 206, len: 70, hw: 1.7, name: 'Lagoon pier' },
    tunnel: [112, 138],
    boardwalk: [-8, 96],
    sky: '#ffc59a',
    fog: [70, 230],
  },
  {
    id: 'snow',
    name: 'Snowy Lantern Night',
    sub: 'Lanterns, pines and the frozen pond',
    theme: 'snow',
    ctrl: [[-55, 35], [-5, 40], [35, 34], [58, 12], [52, -12], [30, -18], [22, -36], [36, -54], [18, -66], [-12, -60], [-30, -40], [-26, -18], [-44, -6], [-64, 4], [-68, 22]],
    start: 28,
    hw: 5,
    pads: [52, 140, 238, 290],
    rows: [96, 196, 294],
    ramps: [{ s: 72 }],
    coins: [{ s: 118, d: -2, n: 6 }, { s: 214, d: 2, n: 5 }, { s: 364, d: 0, n: 5 }],
    shortcut: { s: 303, len: 80, hw: 1.9, name: 'Frozen pond', ice: true },
    sky: '#22305a',
    fog: [60, 210],
    night: true,
  },
];

export const CUPS = [
  { id: 'heart', name: 'Heart Cup', tracks: ['circuit', 'candy', 'seaside'] },
  { id: 'lantern', name: 'Lantern Cup', tracks: ['candy', 'seaside', 'snow'] },
];

export const POINTS = [10, 7, 5, 3, 2, 1];

export const trackById = (id) => TRACKS.find((t) => t.id === id) || TRACKS[0];
export const cupById = (id) => CUPS.find((c) => c.id === id) || CUPS[0];

// Unlocks from the saved best cup places: { heart: 2, lantern: 0 } (0: not finished)
export function unlocked(best = {}) {
  const heart = best.heart > 0 && best.heart <= 3;
  const lantern = best.lantern > 0 && best.lantern <= 3;
  return {
    tracks: TRACKS.filter((t) => t.id === 'circuit' || t.id === 'candy' || (t.id === 'seaside' && heart) || (t.id === 'snow' && lantern)).map((t) => t.id),
    cups: CUPS.filter((c) => c.id === 'heart' || heart).map((c) => c.id),
  };
}
