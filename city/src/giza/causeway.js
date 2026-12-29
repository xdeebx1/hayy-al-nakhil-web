// Raised stone causeways running east off the plateau.
export function addCauseway(B, heightAt, from, to, width = 3.1) {
  const dx = to[0] - from[0], dz = to[1] - from[1];
  const len = Math.hypot(dx, dz);
  const n = Math.max(2, Math.round(len / 12));
  const nx = -dz / len, nz = dx / len;
  const col = [0.80, 0.77, 0.71];
  const at = (t) => {
    const x = from[0] + (to[0] - from[0]) * t, z = from[1] + (to[1] - from[1]) * t;
    return { x, z, y: heightAt(x, z) + 1.1 };
  };
  for (let i = 0; i < n; i++) {
    const a = at(i / n), b = at((i + 1) / n);
    const hw = width / 2;
    const aL = [a.x + nx * hw, a.y, a.z + nz * hw], aR = [a.x - nx * hw, a.y, a.z - nz * hw];
    const bL = [b.x + nx * hw, b.y, b.z + nz * hw], bR = [b.x - nx * hw, b.y, b.z - nz * hw];
    B.quad(aL, aR, bR, bL, null, [col[0] * 1.06, col[1] * 1.06, col[2] * 1.04], [0, 1, 0]);
    const aLb = [aL[0], a.y - 2.6, aL[2]], aRb = [aR[0], a.y - 2.6, aR[2]];
    const bLb = [bL[0], b.y - 2.6, bL[2]], bRb = [bR[0], b.y - 2.6, bR[2]];
    B.quad(aL, bL, bLb, aLb, null, [col[0] * 0.55, col[1] * 0.55, col[2] * 0.55], [nx, 0, nz]);
    B.quad(aR, aRb, bRb, bR, null, [col[0] * 0.55, col[1] * 0.55, col[2] * 0.55], [-nx, 0, -nz]);
  }
}
