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
