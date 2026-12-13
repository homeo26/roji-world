// Groups that are shown and hidden as a whole, the way the places are (Spaces.cull in src/engine/spaces.js):
// the stops' dioramas (src/stations.js) and the tiles of trees, bushes, flowers and grass (src/world.js).
// Each entry is { group, bounds }: a group out of the camera's view and out of the sun's shadow box, or any
// of them while the player is indoors, is one hidden object and nothing under it is walked by the renderer.
export const cullables = [];
