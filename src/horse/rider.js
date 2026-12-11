import * as THREE from 'three';

// The rider's body on a horse: the seat (legs round the saddle with the heels down, hands low on the
// reins, following the gait) and the motion of getting on and off. Both are laid over what Kid.update
// left, through kid.poseFn, so the kid's own code needs no pose of its own for them.

const E = new THREE.Euler();
const Q = new THREE.Quaternion();

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (k) => k * k * (3 - 2 * k);
const seg = (k, a, b) => clamp((k - a) / (b - a), 0, 1);

// A thigh that goes out over the saddle, turned about its own length so the shin hangs down the
// horse's side instead of sticking out. side: +1 the left leg, -1 the right.
function thigh(q, side, open, twist, fwd) {
  E.set(fwd, twist * side, open * side, 'XZY');
  return q.setFromEuler(E);
}

// Seated. H: the horse (its riderY and riderLean follow the gait); turn: -1..1, the rider leans into it.
export function sitRider(kid, H, turn = 0, k = 1) {
  const lean = H.riderLean || 0;
  const up = H.riderY || 0;
  // rising to the trot and forward at the gallop, the knees straighten a little and the seat leaves the saddle
  const open = 1.12 - up * 2.2;
  for (let i = 0; i < 2; i++) {
    const side = i ? -1 : 1;
    const leg = kid.legs[i];
    thigh(Q, side, open, 1.25, -0.2 - lean * 0.8);
    if (k >= 1) leg.quaternion.copy(Q);
    else leg.quaternion.slerp(Q, k);
    const kn = kid.knees?.[i];
    if (kn) kn.rotation.x = lerp(kn.rotation.x, 1.3 - up * 3, k);
    const an = kid.ankles?.[i];
    if (an) an.rotation.set(lerp(an.rotation.x, 0.25, k), lerp(an.rotation.y, 1.15 * side, k), 0);
    // hands low and close, on the reins
    const arm = kid.arms[i];
    arm.rotation.set(lerp(arm.rotation.x, -0.5 - lean * 0.5, k), 0, lerp(arm.rotation.z, 0.02 * side, k));
    const el = kid.elbows?.[i];
    if (el) el.rotation.x = lerp(el.rotation.x, -0.95, k);
  }
  if (k >= 1) {
    kid.root.position.set(0, up, 0);
    kid.root.rotation.set(lean, 0, clamp(-turn, -1, 1) * 0.14);
  }
}

// Getting on, k from 0 (standing at the horse's side, facing it) to 1 (in the saddle).
// side: +1 from the horse's left, -1 from its right (mirrored). The caller owns kid.root's parent: the
// horse's seat. Getting off is the same motion run backwards.
const START = new THREE.Vector3();
export function mountRider(kid, H, k, side, from = null) {
  // limbs: reach for the saddle and put the near foot in the stirrup, swing the far leg over, settle
  const a = ease(seg(k, 0, 0.3));
  const b = ease(seg(k, 0.28, 0.78));
  const c = ease(seg(k, 0.7, 1));
  const down = ease(seg(k, 0.45, 0.8));
  const near = side > 0 ? 0 : 1;
  const far = 1 - near;
  const legN = kid.legs[near];
  const legF = kid.legs[far];
  // near leg: thigh up to the stirrup (the kid faces the horse, so that is straight ahead of it)
  legN.rotation.set(-1.25 * a * (1 - b * 0.6), 0, 0);
  if (kid.knees?.[near]) kid.knees[near].rotation.x = 1.5 * a * (1 - b * 0.5);
  // far leg: pushes off, then swings out and over the horse's back
  const swing = Math.sin(b * Math.PI);
  legF.rotation.set(0.25 * a + swing * 0.5, 0, 0);
  legF.rotation.z = (far ? -1 : 1) * swing * 1.25;
  if (kid.knees?.[far]) kid.knees[far].rotation.x = 0.2 * swing;
  for (let i = 0; i < 2; i++) {
    const arm = kid.arms[i];
    // both hands up on the saddle, then down to the reins
    arm.rotation.set(-1.75 * a * (1 - down) - 0.5 * down, 0, (i ? -1 : 1) * 0.1);
    if (kid.elbows?.[i]) kid.elbows[i].rotation.x = -0.5 * a;
    if (kid.ankles?.[i]) kid.ankles[i].rotation.set(0, 0, 0);
  }
  if (c > 0) sitRider(kid, H, 0, c);
  // body: from the ground at the horse's shoulder up an arc into the saddle, turning to face the horse
  // as it takes the saddle and forward again as the leg goes over
  if (from) START.set(from.x, from.y, from.z);
  else START.set(side * MOUNT_SIDE, -(H.seat.position.y + 1.0), 0.04);
  const rise = ease(seg(k, 0.12, 0.8));
  const over = ease(seg(k, 0.3, 0.85));
  // standing, a kid's body is lifted by its longer legs; seated it is not
  const ext = (kid.pose === 'stand' ? kid.leg?.ext || 0 : 0) * rise;
  kid.root.position.set(START.x * (1 - over), START.y * (1 - rise) + Math.sin(over * Math.PI) * 0.16 + a * (1 - rise) * 0.05 - ext, START.z * (1 - over));
  kid.root.rotation.set(0.25 * Math.sin(b * Math.PI), -side * (Math.PI / 2) * a * (1 - over), -side * 0.3 * Math.sin(b * Math.PI) * (1 - over));
  kid.root.scale.set(1, 1, 1);
}

// Where the rider stands to get on or off, from the horse's root (x to the horse's left)
export const MOUNT_SIDE = 0.6;

