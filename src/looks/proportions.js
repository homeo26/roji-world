// The handful of numbers that set how a character is proportioned: how tall it stands on its head, how
// chubby the limbs are, how big the hands, feet and eyes are, where the face sits. They are read when a
// character is built, so changing one here changes everyone made from Kid (src/kid.js). The skeleton
// (where the hips, shoulders, elbows and knees are) does not move with any of them.
//
// The aim is a soft toy figure: a big head on a short round body, big hands and feet, large dark eyes
// set low on the face. Cute has to read at the size the town camera shows a character on a phone (60 to
// 90 px tall), so the hands, the feet and the eyes are bigger than they would be on a real person.
export const PROP = {
  // Leg length added to a child's stubs, in metres. 0 is the game's first stubby legs (about 2.1 heads
  // tall), 0.3 the long legs of the grown-up build (2.6 heads, which read as lanky under the big head).
  legExtra: 0.07,
  // The head's size against the body (hair, hats, glasses and the face all grow with it; it grows from
  // the neck up). 1 is the size every hairstyle and hat was made for.
  headScale: 1.1,
  // How high the head sits over the shoulders, in metres. 0.82 showed a peg of neck; 0.79 rests the
  // head on the collar.
  headY: 0.79,
  // The neck's radius at the head and at the shoulders: short and wide, so no stalk shows under the chin
  neckR: [0.07, 0.085],
  // Arms: thickness of the whole arm, and how much the forearm widens toward the hand (0 keeps the slim
  // wrist, 1 makes the wrist as thick as the upper arm, more flares it)
  armThick: 1.1,
  armFlare: 1.05,
  // Legs: thickness of the whole leg, and how much the shin widens toward the foot (as armFlare)
  legThick: 1.13,
  legFlare: 0.9,
  // The hand, a rounded mitten with a thumb: 1 is about 13 cm long, 11.5 cm wide and 8.5 cm thick
  // (a fifth of the head's width seen from the front, a third seen from the side)
  hand: 1.5,
  // How much further the arms hang from the body (radians), so the bigger hands clear the hips and skirt
  armOut: 0.09,
  // The shoe's size (it grows from the ground up, about the ankle's spot on the floor)
  foot: 1.34,
  // The body: how much the waist pinches in and the shoulders stand out (1 is the grown-up build's shape,
  // 0 a plain round toy body), and a soft tummy low on the torso (a share of the radius)
  waist: 0.45,
  tummy: 0.035,
  // Eyes: size (1 is the grown-up build's eye), how far apart (x from the middle of the face) and how
  // high (y from the middle of the head; lower is cuter)
  eye: 0.98,
  eyeX: 0.108,
  eyeY: -0.045,
  // How narrow the eye is (1 is the shape's own width): under 1 gives the tall ovals the first build had
  eyeNarrow: 0.86,
  // How much of the eye's lower half shows the chosen eye colour (0 none: a plain black bead; 1 a tall
  // crescent). The rest of the eye is dark and glossy.
  eyeColor: 0.3,
  // How far that colour is deepened toward the dark of the eye (0 the plain colour, 1 invisible), and
  // whether a lighter glow sits in its middle (0 none). A bright crescent with a glow read as creepy.
  eyeColorDim: 0.45,
  eyeGlow: 0,
  // The big highlight's size, as a share of the eye's half width
  eyeShine: 0.3,
  // The small second highlight, as a share of the big one (0 none)
  eyeShine2: 0.26,
  // The upper lash line's thickness (1 is the grown-up build's)
  lash: 0.75,
  // How bold the smile's line is (1 is the grown-up build's thin line; the first build's was bolder)
  mouthBold: 1.45,
  // Nose, mouth and cheeks: how far they move down with the eyes (metres, 0 keeps them where the
  // grown-up face had them), and the size of the blush
  faceDrop: 0.044,
  cheek: 1.18,
  // Ears, against the grown-up build's (they stood out bare under a short crop)
  ear: 0.82,
  // A child (a kid a place scales under 0.93) gets this much more head on top of headScale, so it still
  // reads as younger than the two now that their own legs are short
  childHead: 0.1,
};
