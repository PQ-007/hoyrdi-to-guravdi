// math.js — a tiny linear-algebra library, written to be READ.
// Vectors are plain arrays [x, y, z]. Matrices are 4×4, stored as 16 numbers
// in ROW-MAJOR order (m[row*4 + col]) so the code looks like the math on paper:
//
//      | m0  m1  m2  m3  |     | x |
//      | m4  m5  m6  m7  |  ×  | y |   = transformed point
//      | m8  m9  m10 m11 |     | z |
//      | m12 m13 m14 m15 |     | 1 |
//
// (WebGL wants column-major, so we transpose before sending matrices to the GPU.)

const DEG = Math.PI / 180;

const V3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  scale: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (a) => {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  },
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
  dist: (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
};

const M4 = {
  identity: () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],

  // C = A × B  (apply B first, then A)
  mul(a, b) {
    const c = new Array(16);
    for (let r = 0; r < 4; r++)
      for (let k = 0; k < 4; k++) {
        let s = 0;
        for (let i = 0; i < 4; i++) s += a[r * 4 + i] * b[i * 4 + k];
        c[r * 4 + k] = s;
      }
    return c;
  },
  // multiply many: M4.chain(A, B, C) = A × B × C
  chain(...ms) {
    return ms.reduce((acc, m) => M4.mul(acc, m));
  },

  // M × [x, y, z, w]  → [x', y', z', w']
  mulVec(m, v) {
    const [x, y, z, w] = v;
    return [
      m[0] * x + m[1] * y + m[2] * z + m[3] * w,
      m[4] * x + m[5] * y + m[6] * z + m[7] * w,
      m[8] * x + m[9] * y + m[10] * z + m[11] * w,
      m[12] * x + m[13] * y + m[14] * z + m[15] * w,
    ];
  },
  // transform a point (w = 1) and return just [x, y, z]
  point(m, p) {
    const r = M4.mulVec(m, [p[0], p[1], p[2], 1]);
    return [r[0], r[1], r[2]];
  },
  // transform a direction (w = 0 → translation is ignored)
  dir(m, d) {
    const r = M4.mulVec(m, [d[0], d[1], d[2], 0]);
    return [r[0], r[1], r[2]];
  },

  translate: (x, y, z) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z, 0, 0, 0, 1],
  scale: (x, y, z) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1],
  rotX(a) {
    const c = Math.cos(a), s = Math.sin(a);
    return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0, 0, 0, 0, 1];
  },
  rotY(a) {
    const c = Math.cos(a), s = Math.sin(a);
    return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, 0, 0, 0, 1];
  },
  rotZ(a) {
    const c = Math.cos(a), s = Math.sin(a);
    return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  },
  // Euler angles (radians). order 'XYZ' = rotate around X first, then Y, then Z
  // (this is what Blender calls "XYZ Euler"): matrix = Rz × Ry × Rx
  euler(rx, ry, rz, order = 'XYZ') {
    const R = { X: M4.rotX(rx), Y: M4.rotY(ry), Z: M4.rotZ(rz) };
    // first letter applied first → it goes on the RIGHT of the product
    return M4.chain(R[order[2]], R[order[1]], R[order[0]]);
  },
  // Model matrix like Blender's Location / Rotation / Scale fields
  trs(loc, rot, scl, order = 'XYZ') {
    return M4.chain(M4.translate(...loc), M4.euler(rot[0], rot[1], rot[2], order), M4.scale(...scl));
  },

  // Camera "view" matrix: moves the world so the camera sits at the origin looking down −Z
  lookAt(eye, target, up = [0, 0, 1]) {
    const f = V3.norm(V3.sub(target, eye));
    let s = V3.cross(f, up);
    if (V3.len(s) < 1e-6) s = V3.cross(f, [0, 1, 0]);
    s = V3.norm(s);
    const u = V3.cross(s, f);
    return [
      s[0], s[1], s[2], -V3.dot(s, eye),
      u[0], u[1], u[2], -V3.dot(u, eye),
      -f[0], -f[1], -f[2], V3.dot(f, eye),
      0, 0, 0, 1,
    ];
  },
  // Perspective projection (OpenGL style). fovY in radians.
  perspective(fovY, aspect, near, far) {
    const f = 1 / Math.tan(fovY / 2);
    return [
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) / (near - far), (2 * far * near) / (near - far),
      0, 0, -1, 0,
    ];
  },
  ortho(l, r, b, t, n, f) {
    return [
      2 / (r - l), 0, 0, -(r + l) / (r - l),
      0, 2 / (t - b), 0, -(t + b) / (t - b),
      0, 0, -2 / (f - n), -(f + n) / (f - n),
      0, 0, 0, 1,
    ];
  },
  transpose(m) {
    const t = new Array(16);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) t[c * 4 + r] = m[r * 4 + c];
    return t;
  },
  // general 4×4 inverse (Gauss-Jordan)
  invert(m) {
    const a = m.slice(), inv = M4.identity();
    for (let c = 0; c < 4; c++) {
      let p = c;
      for (let r = c + 1; r < 4; r++) if (Math.abs(a[r * 4 + c]) > Math.abs(a[p * 4 + c])) p = r;
      if (Math.abs(a[p * 4 + c]) < 1e-12) return M4.identity();
      for (let k = 0; k < 4; k++) {
        [a[c * 4 + k], a[p * 4 + k]] = [a[p * 4 + k], a[c * 4 + k]];
        [inv[c * 4 + k], inv[p * 4 + k]] = [inv[p * 4 + k], inv[c * 4 + k]];
      }
      const d = a[c * 4 + c];
      for (let k = 0; k < 4; k++) { a[c * 4 + k] /= d; inv[c * 4 + k] /= d; }
      for (let r = 0; r < 4; r++) {
        if (r === c) continue;
        const f = a[r * 4 + c];
        for (let k = 0; k < 4; k++) { a[r * 4 + k] -= f * a[c * 4 + k]; inv[r * 4 + k] -= f * inv[c * 4 + k]; }
      }
    }
    return inv;
  },
  // 4×4 → array of 4 rows (for display)
  rows: (m) => [m.slice(0, 4), m.slice(4, 8), m.slice(8, 12), m.slice(12, 16)],
  rows3: (m) => [m.slice(0, 3), m.slice(4, 7), m.slice(8, 11)],
};

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (t) => t * t * (3 - 2 * t);

// Perlin gradient noise (Ken Perlin's "improved noise", 2002) plus fractal sums of it.
// This is the same idea as Blender's Noise Texture: smooth random hills, layered in octaves.
const Noise = (() => {
  const p = new Uint8Array(512);
  const perm = Array.from({ length: 256 }, (_, i) => i);
  let s = 1337;
  for (let i = 255; i > 0; i--) {
    s = (s * 16807) % 2147483647;
    const j = s % (i + 1);
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  for (let i = 0; i < 512; i++) p[i] = perm[i & 255];
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const grad = (hh, x, y, z) => {
    const q = hh & 15, u = q < 8 ? x : y, v = q < 4 ? y : q === 12 || q === 14 ? x : z;
    return (q & 1 ? -u : u) + (q & 2 ? -v : v);
  };
  // smooth noise in about −1…1
  function perlin3(x, y, z) {
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255;
    x -= Math.floor(x);
    y -= Math.floor(y);
    z -= Math.floor(z);
    const u = fade(x), v = fade(y), w = fade(z);
    const A = p[X] + Y, AA = p[A] + Z, AB = p[A + 1] + Z, B = p[X + 1] + Y, BA = p[B] + Z, BB = p[B + 1] + Z;
    return lerp(
      lerp(lerp(grad(p[AA], x, y, z), grad(p[BA], x - 1, y, z), u), lerp(grad(p[AB], x, y - 1, z), grad(p[BB], x - 1, y - 1, z), u), v),
      lerp(lerp(grad(p[AA + 1], x, y, z - 1), grad(p[BA + 1], x - 1, y, z - 1), u), lerp(grad(p[AB + 1], x, y - 1, z - 1), grad(p[BB + 1], x - 1, y - 1, z - 1), u), v),
      w
    );
  }
  // fractal Brownian motion: octaves of noise, each twice as fine and `rough` times as strong
  function fbm(x, y, z, octaves = 3, rough = 0.5) {
    let amp = 1, freq = 1, sum = 0, norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += amp * perlin3(x * freq, y * freq, z * freq);
      norm += amp;
      amp *= rough;
      freq *= 2;
    }
    return sum / norm;
  }
  // a repeatable random number in [0, 1) for integer lattice cells
  function hash3(i, j, k = 0, seed = 0) {
    let hh = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1440662683) ^ Math.imul(seed + 1, 2246822519);
    hh = Math.imul(hh ^ (hh >>> 13), 1274126177);
    hh ^= hh >>> 16;
    return (hh >>> 0) / 4294967296;
  }
  return { perlin3, fbm, hash3 };
})();
