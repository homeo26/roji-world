// The chapters of Side by Side, in order. A new chapter is one line here plus one level module; nothing
// else in the game has to change. The modules are loaded when the chapter is picked, so the adventure
// costs the start-up nothing.

export const CHAPTERS = [
  { id: 'prologue', title: 'Prologue: The Wish', sub: 'The fountain, and getting very small', load: () => import('./levels/prologue.js') },
  { id: 'garden', title: 'Chapter 1: The Garden', sub: 'A watering can and a paper fan', load: () => import('./levels/garden.js') },
  { id: 'kitchen', title: 'Chapter 2: The Kitchen and the Fridge', sub: 'A cold spray and an appliance remote', load: () => import('./levels/kitchen.js') },
  { id: 'study', title: 'Chapter 3: The Study', sub: 'A stethoscope and a ghost recorder', load: () => import('./levels/study.js') },
  { id: 'bedroom', title: 'Chapter 4: The Bedroom and the Wardrobe', sub: 'A bandage line and a folding iron', load: () => import('./levels/bedroom.js') },
  { id: 'home', title: 'Chapter 5: The Long Way Home', sub: 'A penlight and a magnet', load: () => import('./levels/homeward.js') },
  { id: 'ending', title: 'The Fountain at Sunrise', sub: 'The end of the story', load: () => import('./levels/ending.js') },
];

// Fetch a chapter. A fetch that failed is remembered by the browser under the same address, so a second
// try asks under a new one (`?again=n`); the first try uses the plain address the start-up list knows.
const fileOf = (c) => (String(c.load).match(/import\(['"]([^'"]+)['"]\)/) || [])[1] || null;
export function loadChapter(c, tries = 0) {
  const file = fileOf(c);
  return tries && file ? import(`${file}?again=${tries}`) : c.load();
}

// Can the chapter's file be fetched right now? When it can and the chapter still does not open, the
// browser is remembering the failure of a file the chapter needs, and only a fresh start of the page
// fetches that one again.
export async function chapterReachable(c) {
  const file = fileOf(c);
  if (!file) return false;
  try {
    const r = await fetch(`${new URL(file, import.meta.url).href}?probe=${Date.now()}`, { cache: 'no-store' });
    return r.ok;
  } catch {
    return false;
  }
}

export const chapterById = (id) => CHAPTERS.find((c) => c.id === id) || null;

// The first chapter not finished yet (the adventure's own "continue")
export const nextChapter = (done) => CHAPTERS.find((c) => !done.has(c.id)) || null;

// The chapters of the whole story that are not built yet. The chapter screen shows them locked, so the
// two can see how far the story goes. A chapter leaves this list by itself the day it is in CHAPTERS
// (under the same id or the same title). An entry of CHAPTERS may say `keeps: n`, how many things there
// are to find in it, for the total on the chapter screen before it has ever been opened (3 if it does not).
export const PLANNED = [
  { id: 'kitchen', title: 'Chapter 2: The Kitchen and the Fridge' },
  { id: 'study', title: 'Chapter 3: The Study' },
  { id: 'bedroom', title: 'Chapter 4: The Bedroom and the Wardrobe' },
];
