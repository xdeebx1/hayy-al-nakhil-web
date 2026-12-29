// Real numbers for a Los Angeles commercial boulevard. Proportions first: a street reads as a toy
// when a window is too big for its floor or a door too short for a person, and no amount of detail
// fixes that. Everything in the LA kit is built from these, not from the Cairo numbers.
export const LA = {
  STOREY: 3.7,          // one upper floor, floor to floor
  RETAIL_H: 4.5,        // ground floor to the signage band
  DOOR_H: 2.1,          // a person-sized door
  DOOR_W: 1.05,
  SIDEWALK: 4.2,        // commercial boulevard sidewalk, 3 to 4.5 m in the code
  PARKING: 2.4,         // parallel parking lane
  LANE: 3.4,            // through lane
  TURN_LANE: 3.4,       // centre two-way left-turn lane
  BOULEVARD: 25.0,      // 6 lanes + 2 parking + centre turn, kerb to kerb
  KERB_H: 0.17,         // kerb face above the gutter
  SLAB: 1.35,           // sidewalk concrete slab, scored joint between
  SIGN_BAND: 0.9,       // the fascia a shop puts its name on
};

// kerb-to-kerb width for a given lane count, so a district can ask for a street by lanes rather than
// by a number nobody can check
export function roadWidth({ through = 4, parking = 2, turn = 1 } = {}) {
  return through * LA.LANE + parking * LA.PARKING + turn * LA.TURN_LANE;
}
