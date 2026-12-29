# Facade palette

`palette.json` is the data the building geometry can consume. It is deliberately not geometry: it
describes the wall materials, the tint ranges and the window types, and it says what it needs from the
buildings so the two of us are not inventing different facades.

## What the buildings need to provide

- One vertical wall plane per building face at `|x| = 7.00` (`kit.lines.walkOuterX`), plinth top at
  `y = 0.18`. Same axes and units as the ground kit.
- Each wall as a box at least 0.2 m thick, so a wall material has a side face to sit on.
- Every opening as a rectangle in world space: `z0, z1, sill_y, head_y`. The palette builds the window
  or the door inside that rectangle and never moves it.
- One material slot per building face, so a tint can be set per building without cloning the texture.
- Nothing above `head_y = 3.1` from this palette except upper-floor windows. The shopfront sign band
  is at `y 3.22-4.13` and it is already fitted.
- Flat-shaded faces. Textures are world-scaled by the palette, so the building geometry does not need
  to author UVs.

## What comes back

For each opening the palette returns a group: the glass or shutter or door, the sill and head trim,
and for glazed fronts the interior room behind it. The interior is not decoration. A glass pane with
nothing behind it is a black hole at night, and a doorway with no room behind it is the one thing that
makes a street read as a set.

## Tint

Each wall material has a tint range. Pick per building from that range; do not tint a whole row with
one value. The grime band at the base is not optional and it is never black: `grime_256.png`, 0.9 m
tall, opaque at the base and gone by 0.9 m, also under every sill and bracket.

## Status

`shop_glass`, `shop_grille`, `shop_shutter`, `shop_closed` and `shop_door` are built and shipping in
`src/shopfront.js` today, on the ground floor. `upper_sash` is specified here and not built: it belongs
to the upper floors, which are the lead's geometry. When the lead wants it, it is a small addition to
the same file and it will follow the same opening rectangle contract.
