// figures.js — small line drawings (one per chapter, plus the home page's hero).
// Thin lines on the page background, one accent colour, slowly turning;
// drag to look around. Still under prefers-reduced-motion.
(function () {
  const { UI } = APP;
  const C = UI.C;
  const HI = '#d9dde2', MID = '#6b717b', LO = '#2a2e35', ACC = '#ffa64d', ACCF = 'rgba(255,166,77,0.10)';
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const rotZ = (p, a) => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a), p[2]];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const lerp3 = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
  const edges = (m, verts, v, color, width = 1) => Mesh.edges(m).forEach(([a, b]) => v.line(verts[a], verts[b], color, width));
  const ring = (v, center, r, u, w, color, width = 1, n = 64) => {
    let prev = null;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const p = add(center, add(u.map((x) => x * Math.cos(a) * r), w.map((x) => x * Math.sin(a) * r)));
      if (prev) v.line(prev, p, color, width);
      prev = p;
    }
  };
  function bone(v, head, tail, color, width = 1.1) {
    const d = V3.sub(tail, head), L = V3.len(d), n = V3.norm(d);
    const side = V3.norm(V3.cross(n, [0, 0, 1])), up = V3.cross(side, n);
    const mid = add(head, V3.scale(n, L * 0.15));
    const pts = [add(mid, V3.scale(side, L * 0.12)), add(mid, V3.scale(up, L * 0.12)), add(mid, V3.scale(side, -L * 0.12)), add(mid, V3.scale(up, -L * 0.12))];
    pts.forEach((p, i) => {
      v.line(head, p, color, width);
      v.line(p, tail, color, width);
      v.line(p, pts[(i + 1) % 4], color, width);
    });
  }

  const cube = Mesh.cube(1), sphere = Mesh.uvSphere(14, 8, 1), cage = Mesh.cube(0.9);
  const subd = Mesh.catmullClark(Mesh.catmullClark(cage));

  const FIG = {
    // a cube, the rays to the eye, and its picture on the image plane
    hero: {
      cam: { dist: 10, yaw: -1.0, pitch: 0.3, target: [0.3, -1.1, 0.35] },
      draw(v, t) {
        const E = [0, -4.4, 0.35], PY = -2.2, c = [0, 0.7, 0.35];
        const verts = cube.v.map((p) => add(rotZ(V3.scale(p, 0.75), t * 0.35), c));
        const onPlane = (p) => lerp3(E, p, (PY - E[1]) / (p[1] - E[1]));
        const pr = verts.map(onPlane);
        const plane = [[-1.25, PY, -0.6], [1.25, PY, -0.6], [1.25, PY, 1.3], [-1.25, PY, 1.3]];
        for (let i = -3; i <= 3; i++) v.line([i, -4.6, -0.9], [i, 2, -0.9], LO);
        for (let j = -4; j <= 2; j++) v.line([-3, j, -0.9], [3, j, -0.9], LO);
        v.poly(plane, ACCF, MID, 1);
        verts.forEach((p, i) => v.line(p, E, i === 6 ? 'rgba(255,166,77,.55)' : 'rgba(154,161,171,.28)', 1, i === 6 ? null : [3, 4]));
        edges(cube, verts, v, HI, 1.3);
        edges(cube, pr, v, ACC, 1.5);
        v.dot(verts[6], 3, ACC);
        v.dot(pr[6], 3, ACC);
        v.dot(E, 4, HI);
      },
    },
    intro: { alias: 'hero' },
    coordinates: {
      cam: { dist: 6.2, yaw: -0.75, pitch: 0.42, target: [0.5, 0.5, 0.5] },
      draw(v) {
        for (let i = 0; i <= 2; i++) {
          v.line([i, 0, 0], [i, 2, 0], LO);
          v.line([0, i, 0], [2, i, 0], LO);
        }
        v.arrow([0, 0, 0], [2.2, 0, 0], C.x, 1.4, 7);
        v.arrow([0, 0, 0], [0, 2.2, 0], C.y, 1.4, 7);
        v.arrow([0, 0, 0], [0, 0, 1.9], C.z, 1.4, 7);
        const P = [1.4, 1.1, 1.3];
        v.line(P, [P[0], P[1], 0], MID, 1, [3, 3]);
        v.line([P[0], P[1], 0], [P[0], 0, 0], MID, 1, [3, 3]);
        v.line([P[0], P[1], 0], [0, P[1], 0], MID, 1, [3, 3]);
        v.line([0, 0, 0], P, HI, 1.2);
        v.dot(P, 4, ACC);
      },
    },
    meshes: {
      cam: { dist: 4.6, pitch: 0.35 },
      draw(v) {
        edges(sphere, sphere.v, v, MID, 1);
        v.poly(sphere.f[20].map((i) => sphere.v[i]), 'rgba(255,166,77,.35)', ACC, 1.3);
        sphere.v.forEach((p) => v.dot(p, 1.6, HI));
      },
    },
    projection: {
      cam: { dist: 7.5, yaw: -0.4, pitch: 0.35, target: [0, 1.6, 0] },
      draw(v, t) {
        const E = [0, -0.6, 0], far = 3.6, near = 0.9;
        const rect = (y, s) => [[-s * 1.3, y, -s], [s * 1.3, y, -s], [s * 1.3, y, s], [-s * 1.3, y, s]];
        const F = rect(far, 1.4), N = rect(near, 0.45);
        F.forEach((p, i) => {
          v.line(E, p, MID, 1);
          v.line(p, F[(i + 1) % 4], MID, 1);
        });
        v.poly(N, ACCF, ACC, 1.3);
        const verts = cube.v.map((p) => add(rotZ(V3.scale(p, 0.42), t * 0.4), [0, 2.4, 0]));
        edges(cube, verts, v, HI, 1.2);
        v.dot(E, 3.5, HI);
      },
    },
    rotation: {
      cam: { dist: 5.4, pitch: 0.3 },
      draw(v, t) {
        const a = Math.sin(t * 0.5) * 0.6, b = Math.sin(t * 0.37) * 0.5;
        const Rz = (p) => rotZ(p, a), Ry = (p) => [p[0] * Math.cos(b) + p[2] * Math.sin(b), p[1], -p[0] * Math.sin(b) + p[2] * Math.cos(b)];
        ring(v, [0, 0, 0], 1.45, [1, 0, 0], [0, 1, 0], C.z, 1.2);
        ring(v, [0, 0, 0], 1.25, Rz([1, 0, 0]), [0, 0, 1], C.y, 1.2);
        ring(v, [0, 0, 0], 1.05, Rz(Ry([0, 1, 0])), Rz(Ry([0, 0, 1])), C.x, 1.2);
        const nose = Rz(Ry([0.75, 0, 0]));
        v.line(V3.scale(nose, -1), nose, HI, 1.4);
        v.dot(nose, 3.5, ACC);
      },
    },
    transforms: {
      cam: { dist: 7, pitch: 0.4, target: [0.6, 0, 0.2] },
      draw(v, t) {
        const parent = cube.v.map((p) => V3.scale(p, 0.55));
        edges(cube, parent, v, MID, 1);
        const a = t * 0.5, c = rotZ([2, 0, 0.3], a);
        const child = cube.v.map((p) => add(rotZ(V3.scale(p, 0.32), a * 2), c));
        v.line([0, 0, 0], c, MID, 1, [3, 3]);
        edges(cube, child, v, HI, 1.2);
        const ax = (d, col) => v.arrow(c, add(c, rotZ(d, a * 2)), col, 1.3, 6);
        ax([0.65, 0, 0], C.x);
        ax([0, 0.65, 0], C.y);
        ax([0, 0, 0.65], C.z);
        v.dot(c, 3, ACC);
      },
    },
    pipeline: {
      cam: { dist: 8.5, yaw: -0.5, pitch: 0.38, target: [0.9, 1.4, 0] },
      draw(v) {
        const E = [-0.8, -0.6, 0], F = [[0.2, 2.4, -0.9], [1.8, 2.4, -0.9], [1.8, 2.4, 0.9], [0.2, 2.4, 0.9]];
        F.forEach((p, i) => {
          v.line(E, p, MID, 1);
          v.line(p, F[(i + 1) % 4], MID, 1);
        });
        v.dot(E, 3.5, HI);
        const box = cube.v.map((p) => add(V3.scale(p, 0.6), [3.2, 2.2, 0]));
        edges(cube, box, v, ACC, 1.3);
        v.arrow([2, 1.6, 0], [2.6, 1.9, 0], HI, 1.2, 7);
      },
    },
    light: {
      cam: { dist: 5, pitch: 0.35 },
      draw(v, t) {
        edges(sphere, sphere.v, v, LO, 1);
        const Ld = V3.norm(rotZ([1, -0.6, 1.1], t * 0.4));
        sphere.v.forEach((p) => {
          if (p[2] < -0.2) return;
          const k = Math.max(0, V3.dot(p, Ld));
          v.line(p, V3.scale(p, 1.28), k > 0.6 ? ACC : k > 0.2 ? HI : MID, 1);
        });
        v.arrow(V3.scale(Ld, 2.6), V3.scale(Ld, 1.45), ACC, 1.5, 8);
      },
    },
    shaders: {
      cam: { dist: 6.4, yaw: -1.57, pitch: 1.05, target: [0, 0, 0] },
      spin: 0,
      draw(v) {
        const W = 12, H = 8, s = 0.3, x0 = -W * s / 2, y0 = -H * s / 2;
        const T = [[-1.4, -0.9], [1.6, -0.5], [-0.2, 1.1]];
        const inside = (x, y) => {
          let sgn = 0;
          for (let i = 0; i < 3; i++) {
            const [ax, ay] = T[i], [bx, by] = T[(i + 1) % 3];
            const e = (bx - ax) * (y - ay) - (by - ay) * (x - ax);
            if (e !== 0) {
              if (sgn && Math.sign(e) !== sgn) return false;
              sgn = Math.sign(e);
            }
          }
          return true;
        };
        for (let i = 0; i < W; i++)
          for (let j = 0; j < H; j++) {
            const x = x0 + i * s, y = y0 + j * s;
            const sq = [[x, y, 0], [x + s, y, 0], [x + s, y + s, 0], [x, y + s, 0]];
            v.poly(sq, inside(x + s / 2, y + s / 2) ? 'rgba(255,166,77,.45)' : null, LO, 1);
          }
        T.forEach((p, i) => v.line([...p, 0], [...T[(i + 1) % 3], 0], HI, 1.4));
      },
    },
    render: {
      cam: { dist: 7.5, yaw: -0.9, pitch: 0.35, target: [0, 0, 0.8] },
      draw(v) {
        for (let i = -3; i <= 3; i++) {
          v.line([i, -3, 0], [i, 3, 0], LO);
          v.line([-3, i, 0], [3, i, 0], LO);
        }
        const S = sphere.v.map((p) => add(V3.scale(p, 0.9), [0, 0, 0.9]));
        edges(sphere, S, v, MID, 1);
        const path = [[-3, -2.8, 1.6], [-0.55, -0.55, 1.25], [1.3, -1.9, 0], [2.2, 0.6, 2.4]];
        path.forEach((p, i) => i && v.line(path[i - 1], p, ACC, 1.4));
        path.slice(1, 3).forEach((p) => v.dot(p, 2.5, ACC));
        v.dot(path[0], 3.5, HI);
        v.dot(path[3], 6, '#ffe680');
      },
    },
    materials: {
      cam: { dist: 6.6, pitch: 0.3, target: [0.8, 0, 0] },
      draw(v) {
        edges(sphere, sphere.v, v, MID, 1);
        for (let k = 0; k < 8; k++) v.line(sphere.v[k * 14] || [0, 0, 1], sphere.v[(k + 1) * 14] || [0, 0, -1], C.x, 1.4);
        const o = [1.8, 0, -1];
        for (let i = 0; i <= 6; i++) {
          v.line(add(o, [0, -1, i / 3]), add(o, [0, 1, i / 3]), i % 6 ? LO : HI, 1);
          v.line(add(o, [0, -1 + i / 3, 0]), add(o, [0, -1 + i / 3, 2]), i % 6 ? LO : HI, 1);
        }
        v.poly([add(o, [0, 0, 1]), add(o, [0, 1 / 3, 1]), add(o, [0, 1 / 3, 4 / 3]), add(o, [0, 0, 4 / 3])], 'rgba(255,166,77,.5)', ACC, 1);
      },
    },
    animation: {
      cam: { dist: 6.5, yaw: -1.2, pitch: 0.25, target: [1.4, 0, 0.6] },
      draw(v, t) {
        const a0 = 0.4 + Math.sin(t * 0.9) * 0.25, a1 = 0.7 + Math.sin(t * 0.9 + 1) * 0.45, a2 = Math.sin(t * 0.9 + 2) * 0.4;
        const L = [1.4, 1.2, 0.6];
        const j0 = [0, 0, 0], j1 = add(j0, [L[0] * Math.cos(a0), 0, L[0] * Math.sin(a0)]);
        const j2 = add(j1, [L[1] * Math.cos(a0 - a1), 0, L[1] * Math.sin(a0 - a1)]);
        const j3 = add(j2, [L[2] * Math.cos(a0 - a1 + a2), 0, L[2] * Math.sin(a0 - a1 + a2)]);
        bone(v, j0, j1, HI);
        bone(v, j1, j2, HI);
        bone(v, j2, j3, HI);
        [j0, j1, j2].forEach((p) => v.dot(p, 3, ACC));
        for (let k = 0; k < 5; k++) {
          const c = [k * 0.75 - 0.4, 0, -0.9], s = 0.1;
          v.poly([add(c, [0, 0, s]), add(c, [s, 0, 0]), add(c, [0, 0, -s]), add(c, [-s, 0, 0])], k === 2 ? ACC : MID, null);
        }
        v.line([-0.6, 0, -0.9], [3, 0, -0.9], LO, 1);
      },
    },
    modeling: {
      cam: { dist: 4.6, pitch: 0.42 },
      draw(v) {
        edges(subd, subd.v, v, HI, 0.8);
        edges(cage, cage.v, v, ACC, 1.2);
        cage.v.forEach((p) => v.dot(p, 2.5, ACC));
      },
    },
    // three node cards wired into a sphere
    nodes: {
      cam: { dist: 7.4, yaw: -1.35, pitch: 0.35, target: [0, 0, 0.3] },
      spin: 0.08,
      draw(v) {
        const card = (c, w, h2) => [add(c, [-w, 0, -h2]), add(c, [w, 0, -h2]), add(c, [w, 0, h2]), add(c, [-w, 0, h2])];
        const cards = [[-2.4, 0, 1.0], [-2.4, 0, -0.4], [-0.6, 0, 0.35]];
        cards.forEach((c, i) => {
          v.poly(card(c, 0.62, 0.42), '#14161a', i === 2 ? ACC : HI, 1.1);
          v.line(add(c, [-0.62, 0, 0.26]), add(c, [0.62, 0, 0.26]), i === 2 ? ACC : MID, 1);
        });
        const link = (a, b, col) => {
          let prev = a;
          for (let i = 1; i <= 16; i++) {
            const t = i / 16, s = t * t * (3 - 2 * t);
            const p = [a[0] + (b[0] - a[0]) * t, 0, a[2] + (b[2] - a[2]) * s];
            v.line(prev, p, col, 1.3);
            prev = p;
          }
        };
        link([-1.78, 0, 1.0], [-1.22, 0, 0.45], MID);
        link([-1.78, 0, -0.4], [-1.22, 0, 0.25], MID);
        link([0.02, 0, 0.35], [1.0, 0, 0.35], ACC);
        const S = sphere.v.map((p) => add(V3.scale(p, 0.75), [1.85, 0, 0.35]));
        edges(sphere, S, v, HI, 1);
      },
    },
    // a lamp, its rays and the shadow of a box
    lighting: {
      cam: { dist: 9.4, yaw: -0.85, pitch: 0.42, target: [0.1, 0.1, 1.05] },
      spin: 0.07,
      draw(v) {
        for (let i = -3; i <= 3; i++) {
          v.line([i, -3, 0], [i, 3, 0], LO);
          v.line([-3, i, 0], [3, i, 0], LO);
        }
        const Lp = [-1.3, -1.1, 2.8];
        const B = cube.v.map((p) => add(V3.scale(p, 0.5), [0.2, 0.2, 0.5]));
        const onFloor = (p) => lerp3(Lp, p, Lp[2] / (Lp[2] - p[2]));
        const pts = B.map((p) => (p[2] < 0.01 ? p : onFloor(p)));
        // 2D convex hull of the shadow points (gift wrapping)
        const hull = [];
        let a = pts.reduce((m, p) => (p[0] < m[0] ? p : m), pts[0]);
        for (let k = 0; k < 12; k++) {
          hull.push(a);
          let b = pts[0];
          for (const p of pts) {
            const cr = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
            if (b === a || cr < 0) b = p;
          }
          a = b;
          if (a === hull[0]) break;
        }
        v.poly(hull.map((p) => [p[0], p[1], 0.001]), 'rgba(255,166,77,.16)', ACC, 1);
        [4, 5, 6, 7].forEach((k) => v.line(Lp, onFloor(B[k]), 'rgba(255,207,138,.35)', 1, [3, 4]));
        edges(cube, B, v, HI, 1.3);
        v.dot(Lp, 5, '#ffe680');
        ring(v, Lp, 0.28, [1, 0, 0], [0, 1, 0], 'rgba(255,230,128,.5)', 1, 24);
      },
    },
    // a cloth draped over a ball
    simulation: {
      cam: { dist: 7.4, yaw: -0.8, pitch: 0.42, target: [0, 0, 0.75] },
      spin: 0.09,
      draw(v, t) {
        for (let i = -3; i <= 3; i++) {
          v.line([i, -3, 0], [i, 3, 0], LO);
          v.line([-3, i, 0], [3, i, 0], LO);
        }
        const S = sphere.v.map((p) => add(V3.scale(p, 0.9), [0, 0, 0.9]));
        edges(sphere, S, v, LO, 1);
        // a square cloth: wraps the top of the ball, leaves it on a tangent, hangs in folds, spreads on the floor
        const n = 14, R = 1.9, Rs = 0.9, th0 = 1.0, s0 = Rs * th0, rr = Rs * Math.sin(th0), zr = 0.9 + Rs * Math.cos(th0);
        const P = (i, j) => {
          const x = -R + (2 * R * i) / n, y = -R + (2 * R * j) / n, sl = Math.hypot(x, y), ph = Math.atan2(y, x);
          let d, z;
          if (sl < s0) {
            const th = sl / Rs;
            d = (Rs + 0.03) * Math.sin(th);
            z = 0.9 + (Rs + 0.03) * Math.cos(th);
          } else {
            const u = sl - s0;
            d = rr + 0.32 * (1 - Math.exp(-u * 2.5));
            z = zr - u * 0.95;
            if (z < 0) (d -= z), (z = 0.01);
            d += 0.13 * Math.sin(6 * ph + 0.4 * Math.sin(t * 0.9)) * Math.min(1, u * 1.6);
          }
          return [d * Math.cos(ph), d * Math.sin(ph), z];
        };
        for (let i = 0; i <= n; i++)
          for (let j = 0; j <= n; j++) {
            if (i < n) v.line(P(i, j), P(i + 1, j), j === 0 || j === n ? ACC : HI, 0.9);
            if (j < n) v.line(P(i, j), P(i, j + 1), i === 0 || i === n ? ACC : HI, 0.9);
          }
      },
    },
    // points on a hilly ground, some of them turned into little trees
    geonodes: {
      cam: { dist: 8, yaw: -0.9, pitch: 0.55, target: [0, 0, 0.2] },
      spin: 0.08,
      draw(v) {
        const hgt = (x, y) => 0.55 * Noise.fbm(x * 0.4 + 2, y * 0.4 + 1, 0.3, 3);
        const n = 12, S = 2.6;
        for (let i = 0; i <= n; i++)
          for (let j = 0; j < n; j++) {
            const x = -S + (2 * S * i) / n, y0 = -S + (2 * S * j) / n, y1 = -S + (2 * S * (j + 1)) / n;
            v.line([x, y0, hgt(x, y0)], [x, y1, hgt(x, y1)], LO);
            v.line([y0, x, hgt(y0, x)], [y1, x, hgt(y1, x)], LO);
          }
        for (let k = 0; k < 26; k++) {
          const x = (Noise.hash3(k, 1, 2) * 2 - 1) * S * 0.9, y = (Noise.hash3(k, 5, 7) * 2 - 1) * S * 0.9, z = hgt(x, y), s = 0.25 + 0.3 * Noise.hash3(k, 9, 9);
          if (k % 3) {
            const top = [x, y, z + s * 1.6];
            for (let i = 0; i < 5; i++) {
              const a = (i / 5) * 6.283, b = ((i + 1) / 5) * 6.283;
              const p = [x + Math.cos(a) * s * 0.5, y + Math.sin(a) * s * 0.5, z + 0.1], q = [x + Math.cos(b) * s * 0.5, y + Math.sin(b) * s * 0.5, z + 0.1];
              v.line(p, q, HI, 0.9);
              v.line(p, top, HI, 0.9);
            }
          } else v.dot([x, y, z], 3, ACC);
        }
      },
    },
    // a Bézier curve with its handles, and the profile rings swept along it
    curves: {
      cam: { dist: 5.4, yaw: -0.7, pitch: 0.42, target: [0, 0, 0.8] },
      spin: 0.08,
      draw(v) {
        const P = [[-2.2, -0.6, 0.2], [-1.2, 1.6, 0.4], [0.9, -1.8, 1.6], [2.1, 0.8, 1.2]];
        const bz = (t) => P[0].map((_, k) => (1 - t) ** 3 * P[0][k] + 3 * (1 - t) ** 2 * t * P[1][k] + 3 * (1 - t) * t * t * P[2][k] + t ** 3 * P[3][k]);
        v.line(P[0], P[1], MID, 1, [3, 3]);
        v.line(P[2], P[3], MID, 1, [3, 3]);
        let prev = bz(0), pn = [0, 0, 1];
        for (let i = 1; i <= 48; i++) {
          const p = bz(i / 48);
          v.line(prev, p, ACC, 2);
          if (i % 4 === 0) {
            const T = V3.norm(V3.sub(p, prev));
            const n = V3.norm(V3.sub(pn, V3.scale(T, V3.dot(pn, T))));
            pn = n;
            ring(v, p, 0.28, n, V3.cross(T, n), HI, 0.9, 20);
          }
          prev = p;
        }
        P.forEach((p, i) => v.dot(p, i % 3 ? 3 : 4, i % 3 ? MID : HI));
      },
    },
    // a box of fog with a beam that fades as it crosses
    volumes: {
      cam: { dist: 7.4, yaw: -0.6, pitch: 0.38, target: [0, 0, 0] },
      spin: 0.07,
      draw(v) {
        const b = cube.v.map((p) => V3.scale(p, 1.1));
        edges(cube, b, v, MID, 1);
        for (let i = 0; i < 260; i++) {
          const p = [Noise.hash3(i, 1, 0) * 2.2 - 1.1, Noise.hash3(i, 2, 0) * 2.2 - 1.1, Noise.hash3(i, 3, 0) * 2.2 - 1.1];
          if (Noise.fbm(p[0] * 1.2, p[1] * 1.2, p[2] * 1.2, 2) > 0.05) v.dot(p, 1.2, 'rgba(217,221,226,.55)');
        }
        const A = [-2.6, 0, 0.2], B = [2.6, 0, 0.2];
        for (let i = 0; i < 26; i++) {
          const t0 = i / 26, t1 = (i + 1) / 26, x = -2.6 + 5.2 * t0;
          const T = x < -1.1 ? 1 : Math.exp(-1.1 * (Math.min(x, 1.1) + 1.1));
          v.line(lerp3(A, B, t0), lerp3(A, B, t1), `rgba(255,166,77,${0.15 + 0.85 * T})`, 2.4);
        }
      },
    },
    // render passes as stacked layers, the top one a picture
    compositing: {
      cam: { dist: 7.6, yaw: -0.95, pitch: 0.3, target: [0, 0, 0.1] },
      spin: 0.07,
      draw(v) {
        const card = (y, z) => [[-1.5, y, z - 1], [1.5, y, z - 1], [1.5, y, z + 1], [-1.5, y, z + 1]];
        [[1.4, -0.3, MID], [0.7, -0.15, MID], [0, 0, MID], [-0.7, 0.15, ACC]].forEach(([y, z, col], i) => {
          v.poly(card(y, z), '#14161a', col, i === 3 ? 1.4 : 1);
          if (i === 3) ring(v, [0, y, z], 0.55, [1, 0, 0], [0, 0, 1], HI, 1.2, 40);
          else v.line([-1.2, y, z - 0.7 + i * 0.35], [1.2, y, z - 0.7 + i * 0.35], LO, 1);
        });
        v.line([1.5, 1.4, 0.7], [1.5, -0.7, 1.15], MID, 1, [3, 3]);
        v.line([-1.5, 1.4, -1.3], [-1.5, -0.7, -0.85], MID, 1, [3, 3]);
      },
    },
    // a long IK chain curling to a target, with a pole
    rigdeep: {
      cam: { dist: 4.3, yaw: -0.5, pitch: 0.3, target: [-0.1, 0, 1.25] },
      spin: 0.08,
      draw(v, t) {
        const B = [-1.3, 0, 0.1], T = [0.9, 0.5 * Math.sin(t * 0.6), 1.5 + 0.25 * Math.sin(t * 0.8)], Pole = [-0.6, 0, 2.2], n = 4, L = 0.72;
        // FABRIK, a few rounds, from an arc bent towards the pole
        let pts = [];
        for (let i = 0; i <= n; i++) pts.push([B[0] + 0.5 * i, 0, B[2] + Math.sin((i / n) * Math.PI) * 1.0 + 0.3 * i]);
        for (let it = 0; it < 10; it++) {
          pts[n] = T;
          for (let i = n - 1; i >= 0; i--) pts[i] = add(pts[i + 1], V3.scale(V3.norm(V3.sub(pts[i], pts[i + 1])), L));
          pts[0] = B;
          for (let i = 0; i < n; i++) pts[i + 1] = add(pts[i], V3.scale(V3.norm(V3.sub(pts[i + 1], pts[i])), L));
        }
        ring(v, B, 0.3, [1, 0, 0], [0, 1, 0], LO, 1, 24);
        for (let i = 0; i < n; i++) bone(v, pts[i], pts[i + 1], i === n - 1 ? ACC : HI);
        ring(v, T, 0.16, [1, 0, 0], [0, 0, 1], ACC, 1.2, 24);
        v.dot(Pole, 4, MID);
        v.line(Pole, pts[2], LO, 1, [3, 3]);
      },
    },
    // origin, 3D cursor and transform gizmo on a cube
    blender: {
      cam: { dist: 7.4, yaw: -0.8, pitch: 0.42, target: [0.5, -0.4, 0.5] },
      draw(v) {
        for (let i = -3; i <= 3; i++) {
          v.line([i, -3, 0], [i, 3, 0], LO);
          v.line([-3, i, 0], [3, i, 0], LO);
        }
        const c = [0, 0, 0.8], verts = cube.v.map((p) => add(V3.scale(p, 0.8), c));
        edges(cube, verts, v, HI, 1.2);
        v.arrow(c, add(c, [1.6, 0, 0]), C.x, 1.6, 7);
        v.arrow(c, add(c, [0, 1.6, 0]), C.y, 1.6, 7);
        v.arrow(c, add(c, [0, 0, 1.6]), C.z, 1.6, 7);
        v.dot(c, 3.5, ACC);
        const cur = [1.5, -1.3, 0];
        for (let k = 0; k < 12; k++) {
          const a0 = (k / 12) * Math.PI * 2, a1 = ((k + 1) / 12) * Math.PI * 2;
          v.line(add(cur, [0.35 * Math.cos(a0), 0.35 * Math.sin(a0), 0]), add(cur, [0.35 * Math.cos(a1), 0.35 * Math.sin(a1), 0]), k % 2 ? HI : C.x, 1.6);
        }
        v.line(add(cur, [-0.6, 0, 0]), add(cur, [0.6, 0, 0]), MID);
        v.line(add(cur, [0, -0.6, 0]), add(cur, [0, 0.6, 0]), MID);
      },
    },
    // a box whose top face is extruded
    editmode: {
      cam: { dist: 6.2, yaw: -0.75, pitch: 0.45, target: [0, 0, 0.7] },
      draw(v) {
        const base = Mesh.box(0, 0, 0.4, 1, 1, 0.4), top = Mesh.box(0, 0, 1.25, 0.6, 0.6, 0.45);
        edges(base, base.v, v, MID, 1);
        edges(top, top.v, v, ACC, 1.3);
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([x, y]) => v.line([x, y, 0.8], [x * 0.6, y * 0.6, 0.8], ACC, 1));
        v.poly([[-0.6, -0.6, 1.7], [0.6, -0.6, 1.7], [0.6, 0.6, 1.7], [-0.6, 0.6, 1.7]], ACCF, null);
        base.v.forEach((p) => v.dot(p, 2, HI));
        top.v.forEach((p) => v.dot(p, 2.6, ACC));
      },
    },
    // a light ray scattered by a rough surface into a lobe
    surfaces: {
      cam: { dist: 6.4, yaw: -1.2, pitch: 0.3, target: [0, 0, 0.7] },
      spin: 0.08,
      draw(v) {
        for (let i = -3; i <= 3; i++) {
          v.line([i * 0.6, -1.8, 0], [i * 0.6, 1.8, 0], LO);
          v.line([-1.8, i * 0.6, 0], [1.8, i * 0.6, 0], LO);
        }
        const O = [0, 0, 0], L = [-1.6, 0, 1.6];
        v.arrow(L, O, '#ffe680', 1.6, 8);
        v.arrow(O, [0, 0, 1.3], C.z, 1.3, 7);
        for (let k = -4; k <= 4; k++) for (let j = -2; j <= 2; j++) {
          const a = Math.PI / 4 + k * 0.09, b = j * 0.12, len = 1.9 * Math.exp(-(k * k + j * j) / 9);
          v.line(O, [Math.sin(a) * Math.cos(b) * len, Math.sin(b) * len, Math.cos(a) * len], k === 0 && j === 0 ? ACC : 'rgba(255,166,77,.45)', k === 0 && j === 0 ? 1.6 : 1);
        }
        for (let k = 0; k < 9; k++) {
          const x = -1.6 + k * 0.4;
          v.line([x, 0, 0], [x + 0.2, 0, 0.08 * ((k % 3) - 1)], MID, 1);
          v.line([x + 0.2, 0, 0.08 * ((k % 3) - 1)], [x + 0.4, 0, 0], MID, 1);
        }
      },
    },
    // a checker floor and its mip pyramid
    textures: {
      cam: { dist: 9.6, yaw: -0.6, pitch: 0.45, target: [-0.7, 1.1, 0.3] },
      draw(v) {
        for (let j = 0; j < 8; j++) for (let i = 0; i < 6; i++) if ((i + j) % 2 === 0) {
          const x = -2.5 + i * 0.6, y = -2 + j * 0.6;
          v.poly([[x, y, 0], [x + 0.6, y, 0], [x + 0.6, y + 0.6, 0], [x, y + 0.6, 0]], 'rgba(217,221,226,.16)', null);
        }
        v.poly([[-2.5, -2, 0], [1.1, -2, 0], [1.1, 2.8, 0], [-2.5, 2.8, 0]], null, MID, 1);
        let z = 0.05, s = 1.1;
        for (let l = 0; l < 5; l++) {
          const c = [-0.7, 4.1, z];
          v.poly([add(c, [-s / 2, -s / 2, 0]), add(c, [s / 2, -s / 2, 0]), add(c, [s / 2, s / 2, 0]), add(c, [-s / 2, s / 2, 0])], l === 2 ? ACCF : null, l === 2 ? ACC : HI, 1.2);
          z += 0.45;
          s /= 2;
        }
      },
    },
    // a sculpted sphere with a pulled-out bump and the brush circle
    sculpt: {
      cam: { dist: 5.2, yaw: -0.9, pitch: 0.3, target: [0, 0, 0] },
      draw(v) {
        const dir = V3.norm([0.25, 0, 1]);
        const disp = (p) => {
          const n = V3.norm(p), k = Math.max(0, V3.dot(n, dir));
          return V3.scale(n, 1 + 0.4 * Math.pow(k, 12));
        };
        const S = Mesh.uvSphere(28, 14, 1), verts = S.v.map(disp);
        edges(S, verts, v, MID, 0.8);
        const c = V3.scale(dir, 1.22), [u, w] = (() => { const a = V3.norm(V3.cross(dir, [0, 0, 1])); return [a, V3.cross(dir, a)]; })();
        ring(v, c, 0.45, u, w, ACC, 1.5);
        v.arrow(V3.scale(dir, 1.05), V3.scale(dir, 1.9), ACC, 1.4, 7);
      },
    },
    // a bouncing ball: same timing, eased spacing
    timing: {
      cam: { dist: 8.6, yaw: -1.5, pitch: 0.12, target: [0, 0, 1.1] },
      spin: 0.05,
      draw(v) {
        v.line([-3.4, 0, 0], [3.4, 0, 0], MID, 1);
        const N = 13;
        for (let i = 0; i <= N; i++) {
          const t = i / N, x = -3 + t * 6, h = 2.2 * Math.abs(Math.sin(t * Math.PI * 2));
          const p = [x, 0, h + 0.28];
          ring(v, p, 0.28, [1, 0, 0], [0, 0, 1], i === 4 ? ACC : i % 2 ? LO : HI, i === 4 ? 1.6 : 1, 24);
        }
        for (let i = 0; i <= 4; i++) {
          const c = [-3 + i * 1.5, 0, -0.35], s = 0.1;
          v.poly([add(c, [0, 0, s]), add(c, [s, 0, 0]), add(c, [0, 0, -s]), add(c, [-s, 0, 0])], i % 2 ? ACC : MID, null);
        }
      },
    },
    // a sun, a box and the shadow a shadow map gives it
    realtime: {
      cam: { dist: 7.6, yaw: -0.7, pitch: 0.4, target: [-0.6, -0.3, 1.1] },
      draw(v) {
        for (let i = -3; i <= 3; i++) {
          v.line([i, -3, 0], [i, 3, 0], LO);
          v.line([-3, i, 0], [3, i, 0], LO);
        }
        const L = V3.norm([-0.6, -0.4, 1]), b = Mesh.box(0, 0, 0.6, 0.5, 0.5, 0.6);
        const proj = (p) => V3.sub(p, V3.scale(L, p[2] / L[2]));
        v.poly([[-0.5, -0.5, 0], [0.5, -0.5, 0], proj([0.5, -0.5, 1.2]), proj([0.5, 0.5, 1.2]), proj([-0.5, 0.5, 1.2]), [-0.5, 0.5, 0]], 'rgba(0,0,0,.45)', null);
        edges(b, b.v, v, HI, 1.2);
        const S = V3.scale(L, 3.1);
        v.dot(S, 6, '#ffe680');
        // the shadow map: a small grid facing the scene from the sun
        const a = V3.norm(V3.cross(L, [0, 0, 1])), w = V3.cross(a, L), m = V3.scale(L, 2.5);
        for (let i = -2; i <= 2; i++) {
          v.line(add(m, add(V3.scale(a, i * 0.25), V3.scale(w, -0.5))), add(m, add(V3.scale(a, i * 0.25), V3.scale(w, 0.5))), ACC, 1);
          v.line(add(m, add(V3.scale(w, i * 0.25), V3.scale(a, -0.5))), add(m, add(V3.scale(w, i * 0.25), V3.scale(a, 0.5))), ACC, 1);
        }
        [[0.5, -0.5, 1.2], [-0.5, 0.5, 1.2], [0.5, 0.5, 1.2]].forEach((p) => v.line(add(p, V3.scale(L, 1.3)), proj(p), 'rgba(255,230,128,.35)', 1, [3, 4]));
      },
    },
    // Blender's Z-up axes turned into an engine's Y-up axes
    export: {
      cam: { dist: 8.4, yaw: -1.3, pitch: 0.28, target: [0.2, 0, 0.9] },
      spin: 0.06,
      draw(v) {
        const A = [-1.8, 0, 0.3], B = [1.8, 0, 0.3];
        v.arrow(A, add(A, [1.3, 0, 0]), C.x, 1.5, 7);
        v.arrow(A, add(A, [0, 1.3, 0]), C.y, 1.5, 7);
        v.arrow(A, add(A, [0, 0, 1.3]), C.z, 1.5, 7);
        v.arrow(B, add(B, [1.3, 0, 0]), C.x, 1.5, 7);
        v.arrow(B, add(B, [0, 0, 1.3]), C.y, 1.5, 7);
        v.arrow(B, add(B, [0, -1.3, 0]), C.z, 1.5, 7);
        const verts = cube.v.map((p) => add(V3.scale(p, 0.35), [0, 0, 1.6]));
        edges(cube, verts, v, HI, 1);
        v.arrow([-0.7, 0, 0.9], [0.7, 0, 0.9], ACC, 1.6, 8);
      },
    },
    glossary: {
      cam: { dist: 6, yaw: -1.2, pitch: 0.75 },
      draw(v) {
        for (let k = 2; k >= 0; k--) {
          const z = k * 0.22, dx = k * 0.18, dy = -k * 0.12;
          const card = [[-1.2 + dx, -0.8 + dy, z], [1.2 + dx, -0.8 + dy, z], [1.2 + dx, 0.8 + dy, z], [-1.2 + dx, 0.8 + dy, z]];
          v.poly(card, '#14161a', k ? MID : HI, 1.1);
          if (!k) for (let r = 0; r < 4; r++) v.line([-0.9, 0.45 - r * 0.3, 0], [r === 0 ? -0.1 : 0.9 - r * 0.2, 0.45 - r * 0.3, 0], r === 0 ? ACC : MID, r === 0 ? 2 : 1);
        }
      },
    },
  };

  // Put figure `id` into `el` (a block element). aspect = width / height.
  APP.figure = (el, id, aspect = 1.25) => {
    let def = FIG[id];
    if (def && def.alias) def = FIG[def.alias];
    if (!def) return;
    el.classList.add('fig');
    const canvas = UI.h('canvas', { 'aria-hidden': 'true' });
    el.append(canvas);
    const view = new View3D(canvas, { aspect, fov: 32, zoom: false, yaw: -0.7, pitch: 0.4, dist: 6, ...def.cam, autoSpin: still ? 0 : def.spin ?? 0.12 });
    view.minDist = view.maxDist = view.dist;
    let tt = 0;
    APP.anim(el, (t, dt) => {
      if (!still) tt += dt;
      view.update(dt);
      view.begin(null);
      def.draw(view, tt);
    });
  };
})();
