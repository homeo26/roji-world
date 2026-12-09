import { snowAt, roadLineDistance, PATH, ROAD } from '../world.js';

// What is under a walker's feet, for the sound of their steps:
// 'grass' | 'path' (the sand paths) | 'road' | 'wood' (piers, floors, anything stood on) | 'snow' | 'ice'.
// Asked once per footstep, not per frame.
export function groundKind(world, spaces, a) {
  if (a.surface === 'snow' || a.surface === 'ice') return a.surface;
  if (spaces.inside) return 'wood';
  const x = a.pos.x;
  const z = a.pos.z;
  if (a.ground > 0.05 || spaces.onWalkway(x, z)) return 'wood';
  if (snowAt(x, z)) return 'snow';
  if (world.distanceToPath(x, z, true, false) < PATH.border / 2) return 'path';
  if (roadLineDistance(x, z) < ROAD.curb / 2) return 'road';
  return 'grass';
}
