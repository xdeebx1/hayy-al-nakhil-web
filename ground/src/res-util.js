// Seeded RNG and shuffle bags, shared by the residential modules.
export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A shuffle bag draws without replacement, so no two neighbouring houses can share a wall, a roof
// material or a garden scheme until the rest of the list has been used.
export function bag(items, rnd) {
  let pool = [];
  let last = null;
  return function () {
    if (!pool.length) {
      pool = items.slice();
      for (let i = pool.length - 1; i > 0; i--) {
        const j = (rnd() * (i + 1)) | 0;
        const t = pool[i]; pool[i] = pool[j]; pool[j] = t;
      }
      if (pool.length > 1 && pool[pool.length - 1] === last) {
        const t = pool[pool.length - 1]; pool[pool.length - 1] = pool[0]; pool[0] = t;
      }
    }
    last = pool.pop();
    return last;
  };
}
