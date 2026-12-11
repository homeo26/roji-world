// The chapters of Side by Side, in order. A new chapter is one line here plus one level module; nothing
// else in the game has to change. The modules are loaded when the chapter is picked, so the adventure
// costs the start-up nothing.

export const CHAPTERS = [
  { id: 'prologue', title: 'Prologue: The Wish', sub: 'The fountain, and getting very small', load: () => import('./levels/prologue.js') },
  { id: 'garden', title: 'Chapter 1: The Garden', sub: 'A watering can and a paper fan', load: () => import('./levels/garden.js') },
  { id: 'kitchen', title: 'Chapter 2: The Kitchen and the Fridge', sub: 'A cold spray and an appliance remote', load: () => import('./levels/kitchen.js') },
];

export const chapterById = (id) => CHAPTERS.find((c) => c.id === id) || null;

// The first chapter not finished yet (the adventure's own "continue")
export const nextChapter = (done) => CHAPTERS.find((c) => !done.has(c.id)) || null;

// The chapters of the whole story that are not built yet. The chapter screen shows them locked, so the
// two can see how far the story goes. A chapter leaves this list by itself the day it is in CHAPTERS.
export const PLANNED = [
  { id: 'kitchen', title: 'Chapter 2: The Kitchen and the Fridge' },
  { id: 'study', title: 'Chapter 3: The Study' },
  { id: 'bedroom', title: 'Chapter 4: The Bedroom and the Wardrobe' },
  { id: 'home', title: 'Chapter 5: The Long Way Home' },
];
