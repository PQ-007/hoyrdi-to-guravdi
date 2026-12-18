// glossfigs.js — one small, still line drawing per glossary term.
// Inline SVG in a 160 × 100 box, same thin-line look and colours as the chapter figures.
// 3D shapes go through a tiny fixed camera (Z-up, seen from the front-right like
// Blender's default view) and are drawn hidden-line or lit, face by face.
(function () {
  // ------------------------------------------------------------------ 2D helpers
  const r1 = (n) => Math.round(n * 10) / 10;
  const pt = (p) => r1(p[0]) + ' ' + r1(p[1]);
  const attrs = (o) => Object.keys(o).filter((k) => o[k] != null && o[k] !== '').map((k) => ` ${k}="${o[k]}"`).join('');
  const pl = (pts, cls = 'h', close = false, extra = {}) => `<path d="M${pts.map(pt).join('L')}${close ? 'Z' : ''}"${attrs({ class: cls, ...extra })}/>`;
  const pd = (d, cls = 'h') => `<path d="${d}" class="${cls}"/>`;
  const circ = (c, r, cls = 'h') => `<circle cx="${r1(c[0])}" cy="${r1(c[1])}" r="${r1(r)}" class="${cls}"/>`;
  const dot = (c, r = 2.5, cls = 'fA') => circ(c, r, cls);
  const ell = (c, rx, ry, cls = 'h') => `<ellipse cx="${r1(c[0])}" cy="${r1(c[1])}" rx="${r1(rx)}" ry="${r1(ry)}" class="${cls}"/>`;
  const rect = (x, y, w, h, cls = 'h', rx = 0, extra = {}) => `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}"${attrs({ rx: rx || null, class: cls, ...extra })}/>`;
  const tx = (p, s, cls = 'tm', anchor = 'middle') => `<text x="${r1(p[0])}" y="${r1(p[1])}" class="${cls}" text-anchor="${anchor}">${s}</text>`;
  const add2 = (a, b) => [a[0] + b[0], a[1] + b[1]];
  const lerp2 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const polar = (c, r, a) => [c[0] + r * Math.cos(a), c[1] - r * Math.sin(a)];
  function chevron(e, dir, cls, size = 5) {
    const L = Math.hypot(dir[0], dir[1]) || 1, ux = dir[0] / L, uy = dir[1] / L;
    return pl([[e[0] - ux * size - uy * size * 0.55, e[1] - uy * size + ux * size * 0.55], e, [e[0] - ux * size + uy * size * 0.55, e[1] - uy * size - ux * size * 0.55]], cls);
  }
  const arrow = (a, b, cls = 'a', head = 5) => pl([a, b], cls) + chevron(b, [b[0] - a[0], b[1] - a[1]], cls, head);
  function arcPts(c, r, a0, a1, n = 24) {
    const out = [];
    for (let i = 0; i <= n; i++) out.push(polar(c, r, a0 + ((a1 - a0) * i) / n));
    return out;
  }
  const arc = (c, r, a0, a1, cls = 'm') => pl(arcPts(c, r, a0, a1), cls);
  function arcArrow(c, r, a0, a1, cls = 'a', head = 4.5) {
    const sg = Math.sign(a1 - a0);
    return arc(c, r, a0, a1, cls) + chevron(polar(c, r, a1), [-Math.sin(a1) * sg, -Math.cos(a1) * sg], cls, head);
  }
  const diamond = (c, r, cls = 'fh') => pl([[c[0], c[1] - r], [c[0] + r, c[1]], [c[0], c[1] + r], [c[0] - r, c[1]]], cls, true);
  function grid2(x0, y0, x1, y1, step, cls = 'l w0') {
    let s = '';
    for (let x = x0; x <= x1 + 0.01; x += step) s += pl([[x, y0], [x, y1]], cls);
    for (let y = y0; y <= y1 + 0.01; y += step) s += pl([[x0, y], [x1, y]], cls);
    return s;
  }
  // grid of little filled squares; fn(u, v, i, j) → css colour or null
  function cells(x0, y0, cols, rows, cw, chh, gap, fn) {
    let s = '';
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const c = fn((i + 0.5) / cols, (j + 0.5) / rows, i, j);
        if (c) s += rect(x0 + i * cw, y0 + j * chh, cw - gap, chh - gap, '', 0, { fill: c });
      }
    return s;
  }
  function rng(seed) {
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // a Blender-style octahedral bone seen from the side
  function bone2(a, b, cls = 'h', wf = 0.13) {
    const d = [b[0] - a[0], b[1] - a[1]], L = Math.hypot(d[0], d[1]), n = [-d[1] / L, d[0] / L];
    const m = lerp2(a, b, 0.18), w = L * wf;
    return pl([a, add2(m, [n[0] * w, n[1] * w]), b, add2(m, [-n[0] * w, -n[1] * w])], cls, true) + circ(a, Math.max(1.6, w * 0.45), cls) + circ(b, Math.max(1.2, w * 0.32), cls);
  }
  function camIcon(x, y, cls = 'h') {
    // body + lens, pointing +x, centred on (x, y)
    return rect(x - 9, y - 6, 12, 12, cls, 1.5) + pl([[x + 3, y - 2.5], [x + 10, y - 6], [x + 10, y + 6], [x + 3, y + 2.5]], cls, true);
  }

  // ------------------------------------------------------------------ colour
  const BG = [23, 26, 31], ORA = [255, 166, 77], GRY = [200, 205, 212], WHT = [255, 246, 234], VIO = [185, 162, 255];
  const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
  const rgb = (c) => `rgb(${c.map((x) => Math.round(Math.max(0, Math.min(255, x)))).join(',')})`;
  const LIGHT = V3.norm([-0.5, -0.45, 0.75]);
  function lit(P, col, o = {}) {
    const amb = o.amb ?? 0.14, spec = o.spec ?? 0, sh = o.sh ?? 40;
    const H = V3.norm(V3.sub(LIGHT, P.fwd));
    return (n) => {
      const d = Math.max(0, V3.dot(n, LIGHT));
      let c = mix(BG, col, amb + (1 - amb) * d);
      if (spec) c = mix(c, WHT, Math.min(1, spec * Math.pow(Math.max(0, V3.dot(n, H)), sh)));
      return rgb(c);
    };
  }
  const ramp = (w) => {
    // Blender's weight colours: blue → cyan → green → yellow → red
    const stops = [[40, 70, 230], [40, 200, 230], [70, 210, 90], [235, 220, 60], [235, 60, 50]];
    const x = Math.max(0, Math.min(0.9999, w)) * 4, i = Math.floor(x);
    return rgb(mix(BG, mix(stops[i], stops[i + 1], x - i), 0.85));
  };
  // a bumpy height field as a normal-map colour (the classic lavender-blue)
  const nmap = (u, v) => {
    const k = 2 * Math.PI * 2;
    const dx = Math.cos(k * u) * Math.sin(k * v), dy = Math.sin(k * u) * Math.cos(k * v);
    const n = V3.norm([-dx * 0.7, dy * 0.7, 1]);
    return rgb(n.map((c) => (c * 0.5 + 0.5) * 255).map((c, i) => c * (i === 2 ? 0.95 : 0.9)));
  };

  // ------------------------------------------------------------------ 3D helpers
  function cam(o = {}) {
    const yaw = o.yaw ?? -0.6, pitch = o.pitch ?? 0.45, s = o.s ?? 22, cx = o.cx ?? 80, cy = o.cy ?? 55, D = o.persp || 0;
    const cY = Math.cos(yaw), sY = Math.sin(yaw), cP = Math.cos(pitch), sP = Math.sin(pitch);
    const P = (p) => {
      const x = p[0] * cY - p[1] * sY, y = p[0] * sY + p[1] * cY, z = p[2];
      const up = y * sP + z * cP, depth = y * cP - z * sP;
      const k = D ? D / (D + depth) : 1;
      return [cx + x * s * k, cy - up * s * k, depth];
    };
    P.fwd = [cP * sY, cP * cY, -sP];
    P.l3 = (pts, cls, close) => pl(pts.map(P), cls, close);
    return P;
  }
  const rotZ = (p, a) => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a), p[2]];
  const A3 = V3.add, S3 = V3.scale;
  function basis(ax) {
    const u = V3.norm(V3.cross(ax, Math.abs(ax[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
    return [u, V3.cross(ax, u)];
  }
  function ring3(P, c, r, u, w, cls, a0 = 0, a1 = 2 * Math.PI, n = 48) {
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const a = a0 + ((a1 - a0) * i) / n;
      pts.push(P(A3(c, A3(S3(u, r * Math.cos(a)), S3(w, r * Math.sin(a))))));
    }
    return pl(pts, cls);
  }
  const wire = (P, m, cls, xf) => {
    const ps = (xf ? m.v.map(xf) : m.v).map(P);
    return Mesh.edges(m).map(([a, b]) => pl([ps[a], ps[b]], cls)).join('');
  };
  // faces sorted back to front; hidden-line (cls) or lit (fill)
  function solid(P, m, o = {}) {
    const vs = o.xf ? m.v.map(o.xf) : m.v;
    const ps = vs.map(P);
    let out = o.back ? Mesh.edges(m).map(([a, b]) => pl([ps[a], ps[b]], o.back)).join('') : '';
    const fs = [];
    m.f.forEach((f, i) => {
      const q = f.map((k) => ps[k]);
      let area = 0;
      for (let j = 0; j < q.length; j++) {
        const a = q[j], b = q[(j + 1) % q.length];
        area += a[0] * b[1] - b[0] * a[1];
      }
      if (area >= 0 && o.cull !== false) return;
      let n = [0, 0, 0];
      for (let j = 0; j < f.length; j++) {
        const a = vs[f[j]], b = vs[f[(j + 1) % f.length]];
        n[0] += (a[1] - b[1]) * (a[2] + b[2]);
        n[1] += (a[2] - b[2]) * (a[0] + b[0]);
        n[2] += (a[0] - b[0]) * (a[1] + b[1]);
      }
      fs.push({ q, n: V3.norm(n), i, d: q.reduce((s, p) => s + p[2], 0) / q.length });
    });
    fs.sort((A, B) => B.d - A.d);
    for (const F of fs) {
      if (o.fill) {
        const c = o.fill(F.n, F.i);
        out += pl(F.q, '', true, { fill: c, stroke: o.stroke || c, 'stroke-width': o.sw ?? 0.5 });
      } else out += pl(F.q, o.cls || 'fb h', true);
    }
    if (o.dots) {
      const seen = new Set();
      for (const F of fs) for (const k of m.f[F.i]) if (!seen.has(k)) { seen.add(k); out += dot(ps[k], o.dotR || 1.6, o.dots); }
    }
    return out;
  }

  const CUBE = Mesh.cube(1);
  const SPH = (a, b) => Mesh.uvSphere(a, b, 1);
  const sph12 = SPH(12, 7), sph20 = SPH(20, 10), sph36 = SPH(36, 18);
  const D2R = Math.PI / 180;

  // ------------------------------------------------------------------ the figures
  const F = {};

  // ---- coordinates
  F['Coordinates / axes'] = () => {
    const P = cam({ s: 26, cx: 52, cy: 72 });
    const O = [0, 0, 0], p = [1.25, 1.2, 1.15], f = [p[0], p[1], 0];
    let s = '';
    for (let i = 0; i <= 2; i++) s += P.l3([[i, 0, 0], [i, 2, 0]], 'l w0') + P.l3([[0, i, 0], [2, i, 0]], 'l w0');
    s += P.l3([p, f], 'm ds') + P.l3([[p[0], 0, 0], f, [0, p[1], 0]], 'm ds');
    s += arrow(P(O), P([2.2, 0, 0]), 'x w2') + arrow(P(O), P([0, 2.2, 0]), 'y w2') + arrow(P(O), P([0, 0, 1.9]), 'z w2');
    s += tx(add2(P([2.45, 0, 0]), [0, 3]), 'x', 'tx') + tx(add2(P([0, 2.45, 0]), [2, 2]), 'y', 'ty') + tx(add2(P([0, 0, 2.05]), [0, -2]), 'z', 'tz');
    s += dot(P(p), 3) + tx(add2(P(p), [6, -4]), '(x, y, z)', 'ta', 'start');
    return s;
  };
  F['Vector'] = () => {
    const a = [30, 80], b = [112, 30];
    return grid2(10, 10, 150, 90, 20) + pl([a, [b[0], a[1]]], 'x ds') + pl([[b[0], a[1]], b], 'y ds') +
      arrow(a, b, 'a w2', 7) + dot(a, 2.5, 'fh') + tx([64, 48], 'v', 'ta') + tx([72, 92], 'x', 'tx') + tx([120, 58], 'y', 'ty', 'start');
  };
  F['Unit vector / normalize'] = () => {
    const c = [50, 62], a = 0.6;
    return circ(c, 30, 'l') + pl([[c[0] - 36, c[1]], [c[0] + 36, c[1]]], 'l w0') + pl([[c[0], c[1] + 34], [c[0], c[1] - 36]], 'l w0') +
      arrow(c, polar(c, 82, a), 'm', 6) + arrow(c, polar(c, 30, a), 'a w2', 6) + dot(polar(c, 30, a), 2.4) +
      tx(add2(polar(c, 82, a), [4, 4]), 'v', 'tm', 'start') + tx(add2(polar(c, 15, a), [-5, -6]), '1', 'ta') + tx([154, 94], 'v / |v|', 'ta', 'end');
  };
  F['Dot product'] = () => {
    const O = [26, 80], aA = 0.12, aB = 0.95, la = 116, lb = 70;
    const A = polar(O, la, aA), B = polar(O, lb, aB), proj = polar(O, lb * Math.cos(aB - aA), aA);
    return arrow(O, A, 'h', 6) + pl([B, proj], 'm ds') + pl([O, proj], 'a w2') + arrow(O, B, 'h', 6) + arc(O, 17, aA, aB, 'm') +
      tx(add2(A, [-4, -6]), 'a', 'th') + tx(add2(B, [6, 2]), 'b', 'th', 'start') + tx(polar(O, 25, (aA + aB) / 2), 'θ', 'tm') +
      tx(add2(lerp2(O, proj, 0.5), [2, 12]), '|b| cos θ', 'ta') + tx([154, 20], 'a·b', 'ta', 'end');
  };

  // ---- meshes
  const cubeView = () => cam({ s: 24, cx: 80, cy: 52 });
  F['Vertex'] = () => {
    const P = cubeView();
    return solid(P, CUBE, { back: 'l ds', dots: 'fh', dotR: 2 }) + circ(P(CUBE.v[5]), 6.5, 'a') + dot(P(CUBE.v[5]), 3.2);
  };
  F['Edge'] = () => {
    const P = cubeView();
    return solid(P, CUBE, { back: 'l ds' }) + pl([P(CUBE.v[1]), P(CUBE.v[5])], 'a w2') + dot(P(CUBE.v[1]), 2.4) + dot(P(CUBE.v[5]), 2.4);
  };
  F['Face / polygon'] = () => {
    const shape = (c, n, r, rot) => Array.from({ length: n }, (_, i) => polar(c, r, rot + (i * 2 * Math.PI) / n));
    const tri = shape([28, 48], 3, 21, Math.PI / 2), quad = shape([80, 48], 4, 23, Math.PI / 4), ngon = shape([132, 48], 6, 21, Math.PI / 2);
    let s = pl(tri, 'h', true) + pl(quad, 'fa a', true) + pl(ngon, 'h', true);
    for (const p of [...tri, ...quad, ...ngon]) s += dot(p, 1.8, 'fh');
    return s + tx([28, 90], '3', 'tm') + tx([80, 90], '4', 'ta') + tx([132, 90], '5+', 'tm');
  };
  F['Mesh'] = () => {
    const P = cam({ s: 38, cx: 80, cy: 50 });
    return solid(P, sph12, { cls: 'fb h w0', dots: 'fh', dotR: 1.3 });
  };
  F['Triangulation'] = () => {
    const q = [[16, 30], [62, 20], [70, 76], [20, 72]];
    const hx = Array.from({ length: 6 }, (_, i) => polar([116, 50], 28, Math.PI / 2 + (i * Math.PI) / 3));
    let s = pl([q[0], q[2]], 'a') + pl(q, 'h', true);
    for (const k of [2, 3, 4]) s += pl([hx[0], hx[k]], 'a');
    s += pl(hx, 'h', true);
    for (const p of [...q, ...hx]) s += dot(p, 1.8, 'fh');
    return s;
  };

  // ---- projection
  F['Perspective projection'] = () => {
    const E = [14, 50], X = 48, G = 82;
    const pj = (p) => [X, E[1] + ((p[1] - E[1]) * (X - E[0])) / (p[0] - E[0])];
    let s = pl([[4, G], [156, G]], 'l') + pl([[X, 14], [X, 88]], 'm');
    [[140, 'l'], [88, 'm']].forEach(([x, c]) => (s += pl([E, [x, 40]], c + ' ds') + pl([E, [x, G]], c + ' ds')));
    s += rect(85, 40, 6, G - 40, 'fb h') + rect(137, 40, 6, G - 40, 'fb h');
    const n0 = pj([88, 40]), n1 = pj([88, G]), f0 = pj([140, 40]), f1 = pj([140, G]);
    s += pl([add2(n0, [-2.5, 0]), add2(n1, [-2.5, 0])], 'a w2') + pl([add2(f0, [2.5, 0]), add2(f1, [2.5, 0])], 'a w2');
    return s + dot(E, 3, 'fh') + tx([X, 96], 'x/z, y/z', 'ta');
  };
  F['Orthographic'] = () => {
    const X = 30, G = 82;
    let s = pl([[4, G], [156, G]], 'l') + pl([[X, 14], [X, 88]], 'm');
    s += pl([[X, 40], [140, 40]], 'm ds') + pl([[X, G - 0.5], [140, G - 0.5]], 'm ds');
    s += rect(85, 40, 6, G - 40, 'fb h') + rect(137, 40, 6, G - 40, 'fb h');
    s += chevron([X + 1, 40], [-1, 0], 'm', 4) + pl([[X, 40], [X, G]], 'a w2');
    return s;
  };
  F['Focal length / field of view'] = () => {
    const A = [28, 50], aw = Math.atan(42 / 124), an = Math.atan(14 / 124);
    return pl([[150, 8], A, [150, 92]], 'm ds') + pl([[150, 36], A, [150, 64]], 'fa a', false) + arc(A, 30, -aw, aw, 'm') + arc(A, 48, -an, an, 'a') +
      camIcon(16, 50, 'h') + tx([118, 24], '18 mm', 'tm') + tx([128, 53], '85 mm', 'ta');
  };

  // ---- rotation
  F['Rotation matrix'] = () => {
    const c = [36, 64], a = 0.5;
    let s = pl([c, [76, 64]], 'l') + pl([c, [36, 24]], 'l');
    s += arrow(c, polar(c, 38, a), 'x w2', 6) + arrow(c, polar(c, 38, a + Math.PI / 2), 'y w2', 6) + arc(c, 17, 0, a, 'a') + tx(polar(c, 24, a / 2), 'θ', 'ta');
    s += pd('M92 32h-3v40h3', 'm') + pd('M155 32h3v40h-3', 'm');
    s += tx([106, 48], 'cos θ', 'tx') + tx([106, 64], 'sin θ', 'tx') + tx([139, 48], '−sin θ', 'ty') + tx([139, 64], 'cos θ', 'ty');
    return s;
  };
  F['Euler angles'] = () => {
    const P = cam({ s: 30, cx: 80, cy: 52 }), O = [0, 0, 0];
    return ring3(P, O, 1.5, [1, 0, 0], [0, 1, 0], 'z w2') + ring3(P, O, 1.22, [1, 0, 0], [0, 0, 1], 'y w2') + ring3(P, O, 0.95, [0, 1, 0], [0, 0, 1], 'x w2') +
      dot(P(O), 2.5, 'fh') + tx([8, 94], 'X → Y → Z', 'tm', 'start');
  };
  F['Gimbal lock'] = () => {
    const P = cam({ s: 30, cx: 80, cy: 52 }), O = [0, 0, 0];
    return P.l3([[0, 0, -1.55], [0, 0, 1.55]], 'a ds') + ring3(P, O, 1.5, [1, 0, 0], [0, 1, 0], 'z w2') + ring3(P, O, 1.22, [1, 0, 0], [0, 0, 1], 'y w2') +
      ring3(P, O, 1.08, [1, 0, 0], [0, 1, 0], 'x w2') + dot(P(O), 2.5, 'fh') + tx([152, 94], 'Y = 90°', 'ta', 'end');
  };
  F['Quaternion'] = () => {
    const P = cam({ s: 30, cx: 76, cy: 52 }), O = [0, 0, 0], ax = V3.norm([0.55, 0.25, 1]);
    const [u, w] = basis(ax), c = S3(ax, 0.95);
    const a1 = 1.65 * Math.PI, end = P(A3(c, A3(S3(u, 0.55 * Math.cos(a1)), S3(w, 0.55 * Math.sin(a1)))));
    const pre = P(A3(c, A3(S3(u, 0.55 * Math.cos(a1 - 0.2)), S3(w, 0.55 * Math.sin(a1 - 0.2)))));
    return circ(P(O), 39, 'l') + ring3(P, O, 1.3, [1, 0, 0], [0, 1, 0], 'l ds') + arrow(P(S3(ax, -1.5)), P(S3(ax, 1.65)), 'a w2', 6) +
      ring3(P, c, 0.55, u, w, 'a', 0, a1) + chevron(end, [end[0] - pre[0], end[1] - pre[1]], 'a', 4.5) + tx([156, 94], '(w, x, y, z)', 'ta', 'end');
  };

  // ---- transforms
  F['Transform'] = () => {
    const P = cam({ s: 13, cx: 80, cy: 58 });
    const ghost = (p) => A3(S3(p, 0.8), [-3, 0.8, 0]);
    const moved = (p) => A3(rotZ([p[0] * 1.5, p[1] * 0.8, p[2] * 0.8], -0.45), [2.4, -0.6, 0.8]);
    return wire(P, CUBE, 'm ds', ghost) + arrow(P([-1.6, 0.4, 0.4]), P([0.9, -0.3, 0.7]), 'm', 5) + solid(P, CUBE, { cls: 'fb a', xf: moved }) + tx([80, 94], 'M = T · R · S', 'ta');
  };
  F['Homogeneous coordinates'] = () => {
    const x0 = 14, y0 = 20, c = 15;
    let s = rect(x0, y0, 3 * c, 3 * c, 'fl') + rect(x0 + 3 * c, y0, c, 3 * c, 'fa');
    for (let i = 0; i <= 4; i++) s += pl([[x0 + i * c, y0], [x0 + i * c, y0 + 4 * c]], 'l w0') + pl([[x0, y0 + i * c], [x0 + 4 * c, y0 + i * c]], 'l w0');
    s += tx([x0 + 1.5 * c, y0 + 1.5 * c + 3], 'R · S', 'th');
    ['t', 't', 't'].forEach((t, i) => (s += tx([x0 + 3.5 * c, y0 + i * c + 10.5], t, 'ta')));
    ['0', '0', '0', '1'].forEach((t, i) => (s += tx([x0 + i * c + 7.5, y0 + 3 * c + 10.5], t, 'tm')));
    s += tx([86, 54], '×', 'tm');
    const v = (x, labels, cl) => {
      let o = rect(x, y0 + 3 * c, c, c, 'fa') + rect(x, y0, c, 4 * c, 'l');
      labels.forEach((t, i) => (o += tx([x + 7.5, y0 + i * c + 10.5], t, i === 3 ? 'ta' : cl[i])));
      return o;
    };
    s += v(96, ['x', 'y', 'z', '1'], ['tx', 'ty', 'tz']) + tx([124, 54], '=', 'tm') + v(134, ['x′', 'y′', 'z′', '1'], ['th', 'th', 'th']);
    return s;
  };
  F['Parent / child'] = () => {
    const P = cam({ s: 15, cx: 72, cy: 60 });
    const C = [2.7 * Math.cos(-0.5), 2.7 * Math.sin(-0.5), 0.9];
    return ring3(P, [0, 0, 0.9], 2.7, [1, 0, 0], [0, 1, 0], 'l ds', 0, 2 * Math.PI, 64) + solid(P, CUBE, { cls: 'fb h', xf: (p) => rotZ(S3(p, 0.85), 0.3) }) +
      pl([P(C), P([0, 0, 0])], 'm ds') + solid(P, CUBE, { cls: 'fb a', xf: (p) => A3(rotZ(S3(p, 0.35), 0.3), C) }) + dot(P([0, 0, 0]), 2, 'fh');
  };
  F['Origin / pivot point'] = () => {
    const pv = [54, 78];
    const sq = (a) => [[0, 0], [42, 0], [42, 42], [0, 42]].map(([x, y]) => [pv[0] + x * Math.cos(a) - y * Math.sin(a), pv[1] - (x * Math.sin(a) + y * Math.cos(a))]);
    return pl(sq(0), 'l ds', true) + pl(sq(0.35), 'l ds', true) + pl(sq(0.7), 'fb h', true) + arcArrow(pv, 66, 0.55, 1.4, 'a') + circ(pv, 5, 'h') + dot(pv, 3.2);
  };

  // ---- pipeline
  F['Local / world / view space'] = () => {
    const o = [86, 58], a = 0.5;
    let s = arrow([16, 88], [58, 88], 'x', 4) + arrow([16, 88], [16, 48], 'y', 4) + tx([22, 82], 'W', 'tm', 'start');
    const sq = [[-13, -13], [13, -13], [13, 13], [-13, 13]].map(([x, y]) => [o[0] + x * Math.cos(a) - y * Math.sin(a), o[1] - (x * Math.sin(a) + y * Math.cos(a))]);
    s += pl(sq, 'fb h', true) + arrow(o, polar(o, 24, a), 'x w2', 4) + arrow(o, polar(o, 24, a + Math.PI / 2), 'y w2', 4) + tx(add2(o, [-4, 26]), 'L', 'tm');
    s += `<g transform="translate(140 22) rotate(152)">${camIcon(0, 0, 'h')}</g>` + pl([[132, 27], [o[0] + 10, o[1] - 8]], 'a ds') + tx([148, 46], 'V', 'tm');
    return s;
  };
  F['View matrix / camera'] = () => {
    const P = cam({ s: 14, cx: 54, cy: 62 });
    const C = [3.4, 1.6, 2.0], f = V3.norm(S3(C, -1)), r = V3.norm(V3.cross(f, [0, 0, 1])), u = V3.cross(r, f);
    const b = A3(C, S3(f, 1.1)), cn = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([i, j]) => A3(b, A3(S3(r, 0.6 * i), S3(u, 0.42 * j))));
    let s = solid(P, CUBE, { cls: 'fb h', xf: (p) => S3(p, 0.9) }) + pl([P(C), P([0, 0, 0])], 'a ds');
    s += P.l3(cn, 'fb a', true);
    cn.forEach((p) => (s += P.l3([C, p], 'a')));
    s += P.l3([A3(b, A3(S3(r, 0.3), S3(u, 0.5))), A3(b, S3(u, 0.85)), A3(b, A3(S3(r, -0.3), S3(u, 0.5)))], 'fa a', true);
    return s + tx([156, 94], 'V = C⁻¹', 'ta', 'end');
  };
  F['Clipping (near / far)'] = () => {
    const E = [12, 50], hy = (x) => (40 * (x - E[0])) / 142;
    const N = 40, Fr = 132;
    let s = pl([[N, 50 - hy(N)], [Fr, 50 - hy(Fr)], [Fr, 50 + hy(Fr)], [N, 50 + hy(N)]], 'fa', true);
    s += pl([[154, 10], E, [154, 90]], 'm');
    s += circ([26, 50], 5, 'l ds') + circ([86, 52], 10, 'fb h') + circ([146, 46], 6, 'l ds');
    s += pl([[N, 50 - hy(N)], [N, 50 + hy(N)]], 'a w2') + pl([[Fr, 50 - hy(Fr)], [Fr, 50 + hy(Fr)]], 'a w2') + dot(E, 3, 'fh');
    return s + tx([N, 74], 'near', 'ta') + tx([Fr - 3, 96], 'far', 'ta');
  };
  F['NDC'] = () => {
    const P1 = cam({ s: 13, cx: 32, cy: 52, yaw: 0.5 }), P2 = cam({ s: 17, cx: 122, cy: 52 });
    const n = 0.4, fz = 1.25, xn = -1.4, xf = 1.2;
    const nr = [[xn, -n, -n], [xn, n, -n], [xn, n, n], [xn, -n, n]], fr = [[xf, -fz, -fz], [xf, fz, -fz], [xf, fz, fz], [xf, -fz, fz]];
    let s = P1.l3(fr, 'm', true);
    for (let i = 0; i < 4; i++) s += P1.l3([nr[i], fr[i]], 'm');
    s += P1.l3(nr, 'h', true);
    s += arrow([64, 52], [90, 52], 'a', 5) + tx([77, 44], '÷ w', 'ta');
    s += solid(P2, CUBE, { cls: 'fb a', back: 'l ds' }) + tx(add2(P2([-1, -1, -1]), [-4, 9]), '−1', 'tm') + tx(add2(P2([1, 1, 1]), [4, -4]), '+1', 'tm', 'start');
    return s;
  };

  // ---- light
  F['Normal'] = () => {
    const y = (x) => 64 + 10 * Math.sin(x / 22);
    const top = [];
    for (let x = 6; x <= 154; x += 4) top.push([x, y(x)]);
    let s = pl([...top, [154, 96], [6, 96]], 'fl', true) + pl(top, 'h');
    for (const x of [26, 60, 94, 128]) {
      const dy = (10 / 22) * Math.cos(x / 22), L = Math.hypot(dy, 1), n = [dy / L, -1 / L];
      s += arrow([x, y(x)], [x + n[0] * 30, y(x) + n[1] * 30], 'a', 5) + dot([x, y(x)], 2, 'fh');
    }
    return s + tx([8, 16], 'N', 'ta', 'start');
  };
  F['Backface culling'] = () => {
    const t1 = [[14, 76], [62, 76], [38, 26]], t2 = [[98, 76], [122, 26], [146, 76]];
    let s = pl(t1, 'fa a', true) + arcArrow([38, 60], 10, -0.4, 4.2, 'a', 4);
    s += pl(t2, 'l ds', true) + arcArrow([122, 60], 10, 4.2, -0.4, 'm', 4);
    [t1, t2].forEach((t) => t.forEach((p, i) => (s += tx(add2(p, [i === 2 ? 0 : i === 0 ? -6 : 6, i === 2 ? -4 : 8]), String(i), 'tm'))));
    return s + pl([[142, 10], [152, 20]], 'x') + pl([[152, 10], [142, 20]], 'x');
  };
  F['Flat / smooth shading'] = () => {
    const P1 = cam({ s: 32, cx: 42, cy: 50 }), P2 = cam({ s: 32, cx: 118, cy: 50 });
    return solid(P1, SPH(10, 6), { fill: lit(P1, GRY, { amb: 0.12 }) }) + solid(P2, sph36, { fill: lit(P2, GRY, { amb: 0.12 }) });
  };
  F['Z-buffer / depth buffer'] = () =>
    cells(10, 6, 20, 11, 7, 7, 0.8, (u, v) => {
      const px = u * 1.667, py = v;
      let d = 0.95 - 0.45 * v;
      const r = Math.hypot(px - 0.58, py - 0.5);
      if (r < 0.33) d = Math.min(d, 0.48 - 0.32 * Math.sqrt(1 - (r * r) / 0.1089));
      if (px > 1.08 && px < 1.45 && py > 0.22 && py < 0.8) d = Math.min(d, 0.36);
      return rgb(mix(BG, GRY, Math.pow(1 - d, 1.4)));
    }) + tx([150, 96], 'near = bright', 'tm sm', 'end');
  F['Rasterization'] = () => {
    const T = [[20, 88], [74, 12], [148, 68]];
    const edge = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    const inside = (p) => {
      const e = [edge(T[0], T[1], p), edge(T[1], T[2], p), edge(T[2], T[0], p)];
      return e.every((x) => x >= 0) || e.every((x) => x <= 0);
    };
    let s = '';
    for (let j = 0; j < 10; j++)
      for (let i = 0; i < 16; i++) {
        const x = 8 + i * 9, y = 5 + j * 9;
        s += rect(x, y, 9, 9, inside([x + 4.5, y + 4.5]) ? 'fa l' : 'l w0');
      }
    s += pl(T, 'a w2', true);
    T.forEach((p) => (s += dot(p, 2.6)));
    return s;
  };
  F['Shader'] = () => {
    const g = [[14, 80], [38, 30], [64, 74]], m = [[20, 74], [46, 22], [68, 64]];
    let s = pl(g, 'l ds', true) + pl(m, 'fa h', true);
    g.forEach((p, i) => (s += arrow(p, lerp2(p, m[i], 0.9), 'a', 3)));
    m.forEach((p) => (s += dot(p, 2.4)));
    s += arrow([76, 50], [88, 50], 'm', 4);
    s += cells(94, 18, 6, 6, 10, 10, 1, (u, v) => rgb(mix(mix(ORA, VIO, u), BG, v * 0.55)));
    return s + tx([40, 96], 'vertex', 'tm') + tx([124, 96], 'fragment', 'tm');
  };
  F['GPU'] = () => {
    let s = '';
    for (let i = 0; i < 8; i++) {
      const x = 44 + i * 10.5, y = 18 + i * 9;
      s += pl([[x, 6], [x, 14]], 'm') + pl([[x, 86], [x, 94]], 'm');
      if (i < 8) s += pl([[24, y - 2], [32, y - 2]], 'm') + pl([[128, y - 2], [136, y - 2]], 'm');
    }
    s += rect(32, 14, 96, 72, 'fb h', 4);
    for (let j = 0; j < 6; j++) for (let i = 0; i < 9; i++) s += rect(38 + i * 9.6, 20 + j * 10.2, 7.2, 7.6, 'fa a w0', 1);
    return s;
  };

  // ---- render
  F['Viewport'] = () => {
    const P = cam({ s: 15, cx: 80, cy: 64, persp: 9, pitch: 0.42 });
    let sc = '';
    for (let i = -6; i <= 6; i++) sc += P.l3([[i, -5, 0], [i, 6, 0]], 'l w0') + P.l3([[-6, i, 0], [6, i, 0]], 'l w0');
    sc += P.l3([[-6, 0, 0], [6, 0, 0]], 'x w0') + P.l3([[0, -5, 0], [0, 6, 0]], 'y w0');
    sc += solid(P, CUBE, { cls: 'fb a', xf: (p) => A3(S3(p, 0.9), [0, 0, 0.9]) });
    const g = [136, 36];
    sc += pl([g, add2(g, [9, 4])], 'x') + pl([g, add2(g, [5, -6])], 'y') + pl([g, add2(g, [0, -11])], 'z') + dot(add2(g, [9, 4]), 2.2, 'fx') + dot(add2(g, [5, -6]), 2.2, 'fy') + dot(add2(g, [0, -11]), 2.2, 'fz');
    return rect(8, 8, 144, 84, 'm', 4) + pl([[8, 19], [152, 19]], 'l') + dot([15, 13.5], 1.6, 'fm') + dot([21, 13.5], 1.6, 'fm') + dot([27, 13.5], 1.6, 'fm') +
      `<svg x="8.6" y="19.6" width="142.8" height="71.8" viewBox="8.6 19.6 142.8 71.8">${sc}</svg>`;
  };
  F['Render'] = () => {
    const P = cam({ s: 22, cx: 104, cy: 46 });
    return camIcon(20, 50, 'h') + arrow([34, 50], [48, 50], 'm', 4) + rect(54, 12, 100, 76, 'fl', 2) + rect(54, 12, 100, 76, 'h', 2) +
      ell([110, 72], 26, 5, 'fb') + solid(P, sph36, { fill: lit(P, ORA, { spec: 0.7, sh: 50 }) });
  };
  F['Viewport shading modes'] = () => {
    const xs = [22, 61, 100, 139];
    let s = '';
    const Ps = xs.map((x) => cam({ s: 15, cx: x, cy: 46 }));
    s += wire(Ps[0], sph12, 'm w0');
    s += solid(Ps[1], sph20, { fill: lit(Ps[1], GRY, { amb: 0.3 }) });
    s += solid(Ps[2], sph20, { fill: lit(Ps[2], ORA, { amb: 0.3, spec: 0.35, sh: 20 }) });
    s += ell([142, 66], 14, 3, 'fl') + solid(Ps[3], sph20, { fill: lit(Ps[3], ORA, { amb: 0.08, spec: 0.8, sh: 60 }) });
    xs.forEach((x, i) => (s += rect(x - 8, 80, 16, 10, i === 3 ? 'fa a' : 'l', 2)));
    s += circ([22, 85], 3, 'm w0') + dot([61, 85], 3, 'fm') + dot([100, 85], 3, 'fA') + dot([139, 85], 3, 'fh');
    return s;
  };
  F['Cycles / EEVEE'] = () => {
    let s = pl([[80, 6], [80, 94]], 'l') + pl([[4, 76], [76, 76]], 'l') + circ([56, 56], 10, 'h');
    const sun = [28, 12];
    s += pl([[8, 36], [22, 76]], 'a') + pl([[22, 76], [46, 56]], 'a') + pl([[46, 56], sun], 'a');
    s += pl([[8, 36], [60, 76]], 'l ds') + pl([[60, 76], [72, 44]], 'l ds');
    s += dot([8, 36], 2.6, 'fh') + dot([22, 76], 1.8, 'fh') + dot([46, 56], 1.8, 'fh') + dot(sun, 3.4);
    for (let i = 0; i < 8; i++) s += pl([polar(sun, 5.5, (i * Math.PI) / 4), polar(sun, 8.5, (i * Math.PI) / 4)], 'a w0');
    const T = [[92, 72], [116, 16], [150, 60]];
    const edge = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    for (let j = 0; j < 8; j++)
      for (let i = 0; i < 8; i++) {
        const x = 88 + i * 8, y = 12 + j * 8, p = [x + 4, y + 4];
        const e = [edge(T[0], T[1], p), edge(T[1], T[2], p), edge(T[2], T[0], p)];
        s += rect(x, y, 8, 8, e.every((v) => v >= 0) || e.every((v) => v <= 0) ? 'fa l' : 'l w0');
      }
    return s + pl(T, 'a', true) + tx([40, 94], 'Cycles', 'tm') + tx([120, 94], 'EEVEE', 'tm');
  };
  F['Ray tracing / path tracing'] = () => {
    const E = [12, 40], X = 34, fl = [70, 88], hit = [97.9, 55.1], sun = [44, 12];
    let s = pl([[4, 88], [156, 88]], 'l') + circ([112, 50], 15, 'fb h');
    for (let y = 22; y <= 70; y += 6) s += pl([[X - 2, y], [X + 2, y]], 'l w0');
    s += pl([[X, 22], [X, 70]], 'm') + rect(X - 2.5, 52, 5, 6, 'fA');
    s += pl([E, fl], 'a') + pl([fl, hit], 'a') + pl([hit, sun], 'a ds');
    s += dot(E, 3, 'fh') + dot(fl, 2, 'fh') + dot(hit, 2, 'fh') + dot(sun, 4);
    for (let i = 0; i < 8; i++) s += pl([polar(sun, 6, (i * Math.PI) / 4), polar(sun, 9, (i * Math.PI) / 4)], 'a w0');
    return s;
  };
  F['Samples / noise / denoising'] = () => {
    const panel = (x0, amp, seed) => {
      const R = rng(seed);
      return cells(x0, 18, 8, 8, 5.6, 5.6, 0.6, (u, v) => {
        const dx = u - 0.5, dy = v - 0.5, r = Math.hypot(dx, dy);
        let val = 0.1;
        if (r < 0.38) {
          const nz = Math.sqrt(1 - (r * r) / 0.1444);
          val = 0.12 + 0.88 * Math.max(0, V3.dot(V3.norm([dx / 0.38, -dy / 0.38, nz]), V3.norm([-0.5, 0.6, 0.6])));
        }
        val = Math.max(0, Math.min(1, val + (R() - 0.5) * amp * (R() < 0.5 ? 1 : 0.4)));
        return rgb(mix(BG, ORA, val));
      });
    };
    return panel(6, 1.4, 3) + panel(58, 0.45, 7) + panel(110, 0, 1) + tx([28, 76], '4 spp', 'tm') + tx([80, 76], '256 spp', 'tm') + tx([132, 76], '4 spp', 'ta') +
      tx([132, 88], '+ denoise', 'ta');
  };
  F['HDRI / World'] = () => {
    const P = cam({ s: 26, cx: 80, cy: 78, pitch: 0.32 }), R = 2.25;
    let s = '';
    for (const el of [0, 30, 60]) s += ring3(P, [0, 0, R * Math.sin(el * D2R)], R * Math.cos(el * D2R), [1, 0, 0], [0, 1, 0], el ? 'l' : 'm', 0, 2 * Math.PI, 64);
    for (let az = 0; az < 360; az += 30) {
      const pts = [];
      for (let el = 0; el <= 90; el += 10) pts.push([R * Math.cos(el * D2R) * Math.cos(az * D2R), R * Math.cos(el * D2R) * Math.sin(az * D2R), R * Math.sin(el * D2R)]);
      s += P.l3(pts, 'l');
    }
    const sun = [R * Math.cos(45 * D2R) * Math.cos(-150 * D2R), R * Math.cos(45 * D2R) * Math.sin(-150 * D2R), R * Math.sin(45 * D2R)];
    s += pl([P(sun), P([0, 0, 0.35])], 'a ds') + solid(P, CUBE, { cls: 'fb h', xf: (p) => A3(S3(p, 0.35), [0, 0, 0.35]) }) + dot(P(sun), 4);
    for (let i = 0; i < 8; i++) s += pl([polar(P(sun), 6.5, (i * Math.PI) / 4), polar(P(sun), 9.5, (i * Math.PI) / 4)], 'a w0');
    return s;
  };

  // ---- materials
  F['Material'] = () => {
    const P = cam({ s: 34, cx: 60, cy: 50 });
    let s = solid(P, sph36, { fill: lit(P, ORA, { spec: 0.6, sh: 40 }) });
    const sw = [[132, 24, rgb(ORA)], [132, 50, rgb(mix(BG, GRY, 0.55))], [132, 76, rgb(mix(BG, GRY, 0.18))]];
    sw.forEach(([x, y, c]) => (s += pd(`M${x - 10} ${y}C${x - 24} ${y} 108 50 96 50`, 'l') + rect(x - 8, y - 8, 16, 16, 'h', 3, { fill: c })));
    return s;
  };
  F['Principled BSDF / PBR'] = () => {
    let s = rect(4, 30, 24, 22, 'fl', 3) + rect(4, 30, 24, 22, 'm', 3) + cells(8, 36, 3, 3, 4, 4, 0.6, (u, v, i, j) => ((i + j) % 2 ? rgb(ORA) : rgb(mix(BG, GRY, 0.3))));
    s += pd('M28 41C36 41 34 36 44 36', 'v');
    s += rect(44, 8, 72, 86, 'fl', 4) + rect(44, 8, 72, 14, 'fa', 4) + rect(44, 8, 72, 86, 'h', 4) + tx([52, 18], 'BSDF', 'th', 'start');
    const rows = [[36, 'fA', 1], [48, 'fm', 0.3], [60, 'fm', 0.5], [72, 'fm', 0], [84, 'fm', 0.8]];
    rows.forEach(([y, c, t]) => (s += dot([44, y], 2.6, c === 'fA' ? 'fy' : 'fm') + rect(52, y - 4, 56, 8, 'l', 2) + (t ? rect(52, y - 4, 56 * t, 8, c === 'fA' ? 'fa' : 'fl', 2) : '')));
    s += dot([116, 28], 2.8, 'fy') + pd('M116 28C130 28 128 46 138 46', 'y') + rect(138, 38, 18, 18, 'fb h', 3) + dot([138, 46], 2.4, 'fy');
    return s;
  };
  F['Roughness'] = () => {
    let s = '';
    [[28, 180, 1.2], [80, 28, 0.75], [132, 5, 0.32]].forEach(([x, sh, sp], i) => {
      const P = cam({ s: 20, cx: x, cy: 46 });
      s += solid(P, sph36, { fill: lit(P, mix(BG, GRY, 0.38), { amb: 0.12, spec: sp, sh }) }) + tx([x, 88], ['0', '0.5', '1'][i], i ? 'tm' : 'ta');
    });
    return s;
  };
  F['Fresnel'] = () => {
    const P = cam({ s: 34, cx: 50, cy: 50 });
    let s = solid(P, sph36, { fill: (n) => rgb(mix(mix(BG, ORA, 0.08), WHT, 0.02 + 0.95 * Math.pow(1 - Math.abs(V3.dot(n, P.fwd)), 1.8))) });
    s += pl([[96, 78], [156, 78]], 'h') + pl([[96, 78], [156, 78], [156, 96], [96, 96]], 'fl', true);
    s += pl([[110, 30], [120, 78]], 'm') + arrow([120, 78], [124, 60], 'm', 3.5);
    s += pl([[98, 66], [140, 78]], 'a') + arrow([140, 78], [158, 72.9], 'a w2', 4.5);
    return s;
  };
  F['Texture'] = () => {
    let s = cells(12, 30, 4, 4, 10, 10, 0, (u, v, i, j) => ((i + j) % 2 ? rgb(ORA) : rgb(mix(BG, GRY, 0.18)))) + rect(12, 30, 40, 40, 'h');
    s += arrow([60, 50], [80, 50], 'm', 4);
    const P = cam({ s: 21, cx: 118, cy: 50 }), V = CUBE.v;
    for (const f of [[4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5]]) {
      const c = f.map((k) => V[k]), n = 4;
      const at = (u, v) => V3.lerp(V3.lerp(c[0], c[1], u), V3.lerp(c[3], c[2], u), v);
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++)
          s += P.l3([at(i / n, j / n), at((i + 1) / n, j / n), at((i + 1) / n, (j + 1) / n), at(i / n, (j + 1) / n)], (i + j) % 2 ? 'fA' : 'fl', true);
      s += P.l3(c, 'h', true);
    }
    return s;
  };
  F['Procedural texture'] = () =>
    cells(8, 5, 24, 15, 6, 6, 0.5, (u, v) => {
      const x = u * 1.6, y = v;
      const r = Math.hypot(x - 0.5, y - 0.7) * 11 + 1.2 * Math.sin(5 * x + 3 * y) + 0.6 * Math.sin(13 * y);
      const t = 0.5 + 0.5 * Math.sin(r * 2.2);
      return rgb(mix(mix(BG, ORA, 0.18), ORA, t * t));
    }) + rect(100, 78, 54, 16, 'fb', 3) + tx([127, 89.5], 'f(x, y)', 'ta');
  F['UV map / unwrap'] = () => {
    const P = cam({ s: 15, cx: 34, cy: 52 });
    let s = solid(P, CUBE, { cls: 'fb h', back: 'l ds' }) + arrow([60, 52], [76, 52], 'm', 4);
    s += rect(82, 12, 72, 72, 'l') + tx([84, 10], '↑ V', 'tm', 'start') + tx([154, 94], 'U →', 'tm', 'end');
    const u = 16, x0 = 86, y0 = 24, net = [[1, 0], [0, 1], [1, 1], [2, 1], [3, 1], [1, 2]];
    net.forEach(([i, j], k) => (s += rect(x0 + i * u, y0 + j * u, u, u, k === 2 ? 'fA' : 'fa a')));
    return s;
  };
  F['Seam'] = () => {
    const P = cubeView(), V = CUBE.v.map(P);
    return solid(P, CUBE, { back: 'l ds' }) + pl([V[3], V[7]], 'x ds') + pl([V[4], V[7]], 'x w2') + pl([V[7], V[6]], 'x w2') + pl([V[2], V[6]], 'x w2') + pl([V[0], V[4]], 'x w2');
  };
  F['Normal map'] = () => {
    let s = cells(12, 20, 12, 12, 5, 5, 0, nmap) + rect(12, 20, 60, 60, 'h');
    s += pl([[90, 70], [154, 70], [154, 92], [90, 92]], 'fl', true) + pl([[90, 70], [154, 70]], 'h');
    for (let x = 96; x <= 150; x += 9) {
      const a = Math.PI / 2 + 0.32 * Math.cos((x - 92) / 5);
      s += arrow([x, 70], polar([x, 70], 22, a), 'v', 3.5);
    }
    return s;
  };

  // ---- animation
  F['Frame / fps'] = () => {
    let s = rect(4, 22, 152, 56, 'fl') + rect(4, 22, 152, 56, 'm');
    for (let x = 8; x < 154; x += 8) s += rect(x, 25, 4, 4, 'fb') + rect(x, 71, 4, 4, 'fb');
    for (let i = 0; i < 5; i++) {
      const x = 8 + i * 29.6;
      s += rect(x, 32, 26.4, 36, 'fb l');
      const t = i / 4, bx = x + 4 + t * 18, by = 62 - Math.sin(t * Math.PI) * 22;
      if (i) s += dot([bx - 4.5, 62 - Math.sin(((i - 1) / 4) * Math.PI) * 22], 2, 'fl');
      s += dot([bx, by], 3.4) + tx([x + 13.2, 16], String(i + 1), 'tm');
    }
    return s + tx([80, 94], '24 fps', 'ta');
  };
  F['Keyframe'] = () => {
    let s = '';
    for (let x = 10; x <= 150; x += 10) s += pl([[x, 12], [x, x % 40 === 10 ? 6 : 9]], 'm w0');
    [[10, '1'], [50, '5'], [90, '9'], [130, '13']].forEach(([x, t]) => (s += tx([x + 2, 8], t, 'tm sm', 'start')));
    const rows = [[34, [20, 70, 130]], [52, [20, 100]], [70, [44, 70, 130]]];
    rows.forEach(([y]) => (s += pl([[8, y], [152, y]], 'l')));
    s += pl([[92, 14], [92, 90]], 'z') + rect(85, 12, 14, 8, 'fz', 2);
    rows.forEach(([y, xs]) => xs.forEach((x) => (s += diamond([x, y], 4.5, x === 70 ? 'fA' : 'fh'))));
    return s;
  };
  F['Interpolation / F-curve'] = () => {
    const K = [[20, 78], [70, 22], [128, 62]];
    let s = grid2(10, 12, 150, 92, 20) + pd('M8 92H154', 'm') + pd('M10 94V8', 'm');
    s += pd(`M${K[0]}C38 78 52 22 ${K[1]}C92 22 106 62 ${K[2]}L152 62`, 'a w2');
    const hs = [[[4, 78], [38, 78]], [[52, 22], [92, 22]], [[106, 62], [150, 62]]];
    hs.forEach(([a, b]) => (s += pl([a, b], 'm') + dot(a, 1.7, 'fm') + dot(b, 1.7, 'fm')));
    K.forEach((k) => (s += dot(k, 3, 'fh')));
    return s;
  };
  F['Easing'] = () => {
    const ease = (t) => t * t * (3 - 2 * t);
    let s = rect(14, 12, 84, 76, 'l') + pl([[14, 88], [98, 12]], 'm ds') + pd('M14 88C56 88 56 12 98 12', 'a w2');
    for (let i = 0; i <= 8; i++) s += dot([124, 88 - 76 * ease(i / 8)], 2.6) + dot([146, 88 - 76 * (i / 8)], 2.2, 'fm');
    return s + pl([[124, 6], [124, 94]], 'l w0') + pl([[146, 6], [146, 94]], 'l w0');
  };
  F['Armature / bone'] = () => bone2([16, 80], [62, 50], 'h') + bone2([62, 50], [108, 42], 'h') + bone2([108, 42], [148, 16], 'a');
  const figure = (pose, cls, w = 'w2') => {
    const { hip, chest, head, arms, legs } = pose;
    let s = pl([hip, chest], cls + ' ' + w) + circ(head, 7, cls);
    [...arms, ...legs].forEach((ch) => (s += pl(ch, cls + ' ' + w)));
    return s;
  };
  F['Rigging'] = () => {
    const hip = [80, 60], ch = [80, 36];
    let s = circ([80, 22], 7, 'm') + bone2(hip, ch, 'h', 0.12);
    [[[80, 37], [60, 48], [46, 62]], [[80, 37], [100, 48], [114, 62]], [hip, [70, 76], [66, 92]], [hip, [90, 76], [94, 92]]].forEach(([a, b, c]) => (s += bone2(a, b, 'h', 0.12) + bone2(b, c, 'h', 0.12)));
    s += circ([46, 62], 7, 'a') + circ([114, 62], 7, 'a') + rect(58, 88, 16, 7, 'a', 2) + rect(86, 88, 16, 7, 'a', 2) + ell(hip, 26, 7, 'a ds');
    return s;
  };
  F['Skinning / weight painting'] = () => {
    const N = 28, pts = [], dirs = [];
    let p = [10, 72], a = 0;
    for (let i = 0; i <= N; i++) {
      const t = i / N, sm = (x) => Math.max(0, Math.min(1, x)), k = sm((t - 0.42) / 0.16);
      a = k * k * (3 - 2 * k) * 0.8;
      pts.push(p.slice());
      dirs.push(a);
      p = [p[0] + Math.cos(a) * 4.7, p[1] - Math.sin(a) * 4.7];
    }
    let s = '';
    const off = (i, sgn) => [pts[i][0] - Math.sin(dirs[i]) * 13 * sgn, pts[i][1] - Math.cos(dirs[i]) * 13 * sgn];
    for (let i = 0; i < N; i++) {
      const t = (i + 0.5) / N, k = Math.max(0, Math.min(1, (t - 0.3) / 0.4));
      const c = ramp(k * k * (3 - 2 * k));
      s += pl([off(i, 1), off(i + 1, 1), off(i + 1, -1), off(i, -1)], '', true, { fill: c, stroke: c, 'stroke-width': 0.6 });
    }
    const J = pts[Math.round(N * 0.5)];
    s += bone2(add2(pts[0], [4, 0]), J, 'h', 0.1) + bone2(J, pts[N - 1], 'h', 0.1);
    return s;
  };
  F['FK / IK'] = () => {
    let s = pl([[80, 6], [80, 94]], 'l');
    const f = [[14, 82], [36, 48], [66, 40]];
    s += pl(f, 'h w2') + arcArrow(f[0], 13, 0.6, 1.5, 'a', 3.5) + arcArrow(f[1], 11, -0.3, 0.7, 'a', 3.5);
    f.forEach((p) => (s += dot(p, 2.6, 'fh')));
    const k = [[96, 82], [112, 44], [140, 62]];
    s += pl([k[0], k[2]], 'a ds') + pl(k, 'h w2');
    k.forEach((p) => (s += dot(p, 2.6, 'fh')));
    s += circ(k[2], 7, 'a') + pl([[k[2][0] - 11, k[2][1]], [k[2][0] + 11, k[2][1]]], 'a') + pl([[k[2][0], k[2][1] - 11], [k[2][0], k[2][1] + 11]], 'a');
    return s + tx([40, 96], 'FK', 'tm') + tx([120, 96], 'IK', 'ta');
  };
  F['Pose mode / rest pose'] = () => {
    const rest = { hip: [80, 60], chest: [80, 34], head: [80, 22], arms: [[[80, 36], [56, 36], [32, 36]], [[80, 36], [104, 36], [128, 36]]], legs: [[[80, 60], [74, 78], [72, 94]], [[80, 60], [86, 78], [88, 94]]] };
    const pose = { hip: [80, 60], chest: [82, 34], head: [84, 22], arms: [[[81, 36], [62, 48], [54, 64]], [[83, 36], [104, 28], [112, 10]]], legs: [[[80, 60], [70, 76], [72, 94]], [[80, 60], [96, 70], [92, 90]]] };
    return figure(rest, 'm ds', 'w0') + figure(pose, 'a');
  };
  F['Shape key'] = () => {
    const c = [48, 50];
    let s = circ(c, 32, 'h') + dot([37, 40], 3, 'fh') + dot([59, 40], 3, 'fh');
    s += pd('M32 62H64', 'm ds') + pd('M32 60Q48 76 64 60', 'a w2');
    s += pl([[96, 54], [150, 54]], 'l w2') + pl([[96, 54], [133.8, 54]], 'a w2') + circ([133.8, 54], 5, 'fb a') + tx([133.8, 42], '0.7', 'ta');
    return s + tx([96, 68], '0', 'tm') + tx([150, 68], '1', 'tm');
  };
  F['Constraint / driver'] = () => {
    const T = [42, 18];
    let s = pl([[80, 6], [80, 94]], 'l');
    for (const o of [[18, 78], [64, 74]]) {
      const d = [T[0] - o[0], T[1] - o[1]], L = Math.hypot(d[0], d[1]), u = [d[0] / L, d[1] / L], n = [-u[1], u[0]];
      s += pl([o, T], 'a ds') + pl([add2(o, [u[0] * 12, u[1] * 12]), add2(o, [n[0] * 5, n[1] * 5]), add2(o, [-n[0] * 5, -n[1] * 5])], 'fb h', true);
    }
    s += circ(T, 5, 'a') + dot(T, 2);
    s += circ([100, 54], 12, 'h') + pl([[100, 54], polar([100, 54], 11, 2.2)], 'a w2') + dot([100, 54], 1.8, 'fh');
    s += pd('M112 54C120 54 120 54 128 54', 'a ds') + tx([120, 46], 'f(x)', 'ta');
    s += pl([[136, 54], polar([136, 54], 22, 0.6)], 'h w2') + arc([136, 54], 12, 0, 0.6, 'a') + dot([136, 54], 2, 'fh');
    return s;
  };

  // ---- modeling
  F['Object Mode / Edit Mode'] = () => {
    const P1 = cam({ s: 16, cx: 38, cy: 52 }), P2 = cam({ s: 16, cx: 120, cy: 52 }), V = CUBE.v;
    let s = solid(P1, CUBE, { cls: 'fb a' }) + dot(P1([0, 0, 0]), 2.2) + pl([[80, 8], [80, 92]], 'l');
    s += solid(P2, CUBE, { cls: 'fb m', dots: 'fh', dotR: 1.8 }) + P2.l3([4, 5, 6, 7].map((k) => V[k]), 'fa a', true);
    [4, 5, 6, 7].forEach((k) => (s += dot(P2(V[k]), 2.2)));
    return s;
  };
  F['Apply scale'] = () => {
    const P1 = cam({ s: 12, cx: 38, cy: 46 }), P2 = cam({ s: 12, cx: 122, cy: 46 });
    const xf = (p) => [p[0] * 1.7, p[1] * 0.9, p[2] * 0.9];
    return solid(P1, CUBE, { cls: 'fb h', xf }) + arrow([70, 46], [88, 46], 'm', 4) + solid(P2, CUBE, { cls: 'fb a', xf }) + tx([38, 88], 'S 2, 1, 1', 'tm') + tx([122, 88], 'S 1, 1, 1', 'ta');
  };
  F['Topology / edge loop'] = () => {
    const c = [80, 50], n = 20;
    const P = (k, i) => {
      const a = (i / n) * 2 * Math.PI;
      return [c[0] + (16 + 13 * k) * Math.cos(a), c[1] - (8 + 9.5 * k) * Math.sin(a)];
    };
    let s = '';
    for (let i = 0; i < n; i++) s += pl([P(0, i), P(3, i)], 'l');
    for (let k = 0; k <= 3; k++) s += pl(Array.from({ length: n }, (_, i) => P(k, i)), k === 2 ? 'a w2' : 'm', true);
    return s + ell(c, 9, 4.5, 'fl');
  };
  F['Pole'] = () => {
    const pole = (c, n, R) => {
      let s = '';
      const r1s = [], ms = [];
      for (let i = 0; i < n; i++) {
        const a = Math.PI / 2 + (i * 2 * Math.PI) / n;
        r1s.push(polar(c, R * 0.55, a));
        ms.push(polar(c, R, a + Math.PI / n));
      }
      for (let i = 0; i < n; i++) {
        s += pl([r1s[i], ms[i], r1s[(i + 1) % n]], 'h') + pl([ms[i], polar(c, R + 9, Math.PI / 2 + (i * 2 * Math.PI) / n + Math.PI / n)], 'l');
        s += pl([r1s[i], polar(c, R + 4, Math.PI / 2 + (i * 2 * Math.PI) / n)], 'l');
      }
      for (let i = 0; i < n; i++) s += pl([c, r1s[i]], 'a w2');
      return s + dot(c, 3.6);
    };
    return pole([40, 48], 3, 26) + pole([120, 48], 5, 26) + tx([40, 96], '3', 'tm') + tx([120, 96], '5', 'tm');
  };
  const cage = Mesh.cube(0.9), subd = Mesh.catmullClark(Mesh.catmullClark(cage));
  F['Subdivision surface'] = () => {
    const P = cam({ s: 32, cx: 80, cy: 50 });
    return solid(P, subd, { fill: lit(P, ORA, { amb: 0.12, spec: 0.3, sh: 25 }) }) + wire(P, cage, 'h ds w0') + cage.v.map((p) => dot(P(p), 1.8, 'fh')).join('');
  };
  F['Modifier'] = () => {
    let s = '';
    ['Mirror', 'Array', 'Bevel'].forEach((t, i) => {
      const y = 12 + i * 26;
      s += rect(8, y, 60, 20, i ? 'fl' : 'fa', 3) + rect(8, y, 60, 20, i ? 'm' : 'a', 3) + rect(13, y + 6, 8, 8, i ? 'fm' : 'fA', 1.5) + tx([26, y + 13.5], t, i ? 'tm' : 'ta', 'start');
      if (i < 2) s += chevron([38, y + 25], [0, 1], 'm', 3);
    });
    s += arrow([74, 50], [88, 50], 'm', 4);
    const P = cam({ s: 8.5, cx: 124, cy: 52 });
    for (const x of [2.6, 0, -2.6].reverse()) s += solid(P, CUBE, { cls: 'fb h', xf: (p) => A3(p, [x, 0, 0]) });
    return s;
  };
  F['Boolean'] = () => {
    let s = '';
    const r = 16, d = 8, h = Math.sqrt(r * r - d * d);
    [[28, 'union'], [80, 'diff'], [132, 'inter']].forEach(([cx, op]) => {
      const cy = 44, T = `${cx} ${r1(cy - h)}`, B = `${cx} ${r1(cy + h)}`;
      const d0 =
        op === 'union' ? `M${T}A${r} ${r} 0 1 0 ${B}A${r} ${r} 0 1 0 ${T}Z`
        : op === 'diff' ? `M${T}A${r} ${r} 0 1 0 ${B}A${r} ${r} 0 0 1 ${T}Z`
        : `M${T}A${r} ${r} 0 0 1 ${B}A${r} ${r} 0 0 1 ${T}Z`;
      s += circ([cx - d, cy], r, 'l ds') + circ([cx + d, cy], r, 'l ds') + pd(d0, 'fa a w2');
    });
    return s + tx([28, 84], 'A ∪ B', 'tm') + tx([80, 84], 'A − B', 'ta') + tx([132, 84], 'A ∩ B', 'tm');
  };
  F['Geometry Nodes / procedural'] = () => {
    let s = '';
    const node = (x, y, w, hgt, cls) => rect(x, y, w, hgt, 'fl', 3) + rect(x, y, w, 6, cls, 3) + rect(x, y, w, hgt, 'm', 3);
    s += node(4, 14, 30, 22, 'fa') + node(4, 60, 30, 22, 'fa') + node(46, 34, 32, 30, 'fA');
    s += pd('M34 26C42 26 38 42 46 42', 'l') + pd('M34 70C42 70 38 54 46 54', 'l') + dot([34, 26], 2, 'fm') + dot([34, 70], 2, 'fm') + dot([46, 42], 2, 'fm') + dot([46, 54], 2, 'fm');
    s += pd('M78 49C84 49 84 49 90 49', 'a ds');
    const P = cam({ s: 13, cx: 124, cy: 56 }), R = rng(11);
    s += P.l3([[-2.2, -2.2, 0], [2.2, -2.2, 0], [2.2, 2.2, 0], [-2.2, 2.2, 0]], 'l', true);
    const ps = Array.from({ length: 14 }, () => [(R() - 0.5) * 4, (R() - 0.5) * 4, 0, 0.12 + R() * 0.14]);
    ps.sort((a, b) => P(b)[2] - P(a)[2]);
    for (const [x, y, , k] of ps) s += solid(P, CUBE, { cls: 'fb a w0', xf: (p) => [x + p[0] * k, y + p[1] * k, k + p[2] * k] });
    return s;
  };
  F['Sculpting'] = () => {
    const c = [74, 54], pts = [];
    const rr = (a) => 30 + 3 * Math.sin(5 * a) + 2 * Math.sin(9 * a + 1) + 9 * Math.exp(-(((a - 0.9) / 0.28) ** 2));
    for (let i = 0; i <= 90; i++) {
      const a = (i / 90) * 2 * Math.PI;
      pts.push(polar(c, rr(a), a));
    }
    let s = pl(pts, 'fl h', true);
    for (const k of [0.7, 0.45]) s += pl(pts.map((p) => lerp2(c, p, k)), 'l w0', true);
    const b = polar(c, rr(0.9) + 2, 0.9);
    return s + circ(b, 14, 'a') + circ(b, 8, 'a ds w0') + dot(b, 2);
  };
  F['Low-poly / high-poly'] = () => {
    const P1 = cam({ s: 30, cx: 42, cy: 48 }), P2 = cam({ s: 30, cx: 118, cy: 48 });
    return solid(P1, SPH(8, 5), { fill: lit(P1, GRY, { amb: 0.15 }), stroke: rgb(mix(BG, GRY, 0.7)), sw: 0.6 }) + solid(P2, sph36, { fill: lit(P2, GRY, { amb: 0.15 }) }) +
      tx([42, 94], '40', 'tm') + tx([118, 94], '648', 'tm');
  };
  const bumpy = (p) => S3(p, 1 + 0.07 * Math.sin(7 * p[0] + 1) * Math.sin(6 * p[1]) + 0.05 * Math.sin(9 * p[2] + 2));
  F['Retopology'] = () => {
    const P = cam({ s: 38, cx: 80, cy: 50 });
    return solid(P, sph36, { cls: 'fb l w0', xf: bumpy }) + solid(P, SPH(10, 6), { cls: 'a', xf: (p) => S3(p, 1.07) });
  };
  F['Baking'] = () => {
    const P = cam({ s: 30, cx: 40, cy: 50 });
    return solid(P, sph36, { fill: lit(P, GRY, { amb: 0.12 }), xf: bumpy }) + arrow([76, 50], [92, 50], 'a', 5) + cells(98, 22, 10, 10, 5.6, 5.6, 0, nmap) + rect(98, 22, 56, 56, 'h');
  };
  F['Compositing'] = () => {
    let s = '';
    for (let i = 2; i >= 0; i--) {
      const o = [i * 9, i * 8];
      s += pl([[10, 22], [48, 12], [48, 58], [10, 68]].map((p) => add2(p, o)), i ? 'fb m' : 'fb h', true);
    }
    s += dot([30, 40], 6, 'fh') + circ([48, 54], 7, 'a') + pd('M30 82h30', 'l');
    s += arrow([74, 50], [90, 50], 'm', 4) + rect(96, 16, 58, 68, 'fb h', 2);
    for (const [r, o] of [[22, 0.12], [15, 0.22], [10, 0.4]]) s += `<circle cx="125" cy="50" r="${r}" fill="rgba(255,166,77,${o})"/>`;
    return s + dot([125, 50], 6, 'fh');
  };
  F['Workspace'] = () => {
    let s = rect(6, 6, 148, 88, 'fb m', 3);
    for (let i = 0; i < 6; i++) s += rect(10 + i * 20, 9, 17, 6, i === 1 ? 'fA' : 'fl', 1.5);
    s += rect(9, 18, 98, 54, 'l', 2) + rect(110, 18, 41, 24, 'l', 2) + rect(110, 45, 41, 46, 'l', 2) + rect(9, 75, 98, 16, 'l', 2);
    const P = cam({ s: 9, cx: 58, cy: 50 });
    for (let i = -3; i <= 3; i++) s += P.l3([[i, -3, -0.9], [i, 3, -0.9]], 'l w0') + P.l3([[-3, i, -0.9], [3, i, -0.9]], 'l w0');
    s += solid(P, CUBE, { cls: 'fb a', xf: (p) => S3(p, 0.9) });
    for (let i = 0; i < 4; i++) s += pl([[114 + (i ? 4 : 0), 24 + i * 5], [146 - i * 6, 24 + i * 5]], 'm w0');
    for (let i = 0; i < 6; i++) s += rect(114, 50 + i * 7, 33, 4, i === 0 ? 'fa' : 'fl', 1);
    s += pl([[12, 83], [104, 83]], 'l w0');
    [24, 50, 78].forEach((x) => (s += diamond([x, 83], 2.6, 'fh')));
    return s + pl([[62, 77], [62, 89]], 'z');
  };

  // ---- Part III: shader nodes
  const SK = { f: '#a1a1a1', v: '#6363c7', c: '#c7c729', s: '#4dcc6b', g: '#00d6a3' };
  const sock = (c, col, r = 2.6) => `<circle cx="${r1(c[0])}" cy="${r1(c[1])}" r="${r}" fill="${col}" stroke="var(--gf-bg)" stroke-width="0.8"/>`;
  const sockD = (c, col, r = 3.2) => pl([[c[0], c[1] - r], [c[0] + r, c[1]], [c[0], c[1] + r], [c[0] - r, c[1]]], '', true, { fill: col, stroke: 'var(--gf-bg)', 'stroke-width': 0.8 });
  const link = (a, b, col, dash) => {
    const k = Math.max(8, (b[0] - a[0]) * 0.5);
    return `<path d="M${pt(a)}C${pt([a[0] + k, a[1]])} ${pt([b[0] - k, b[1]])} ${pt(b)}" stroke="${col}" stroke-width="1.4"${dash ? ' stroke-dasharray="3 2.5"' : ''}/>`;
  };
  const nodeBox = (x, y, w, h, title, hdr) =>
    rect(x, y, w, h, 'fl', 3) + rect(x, y, w, 11, '', 3, { fill: hdr }) + rect(x, y + 6, w, 5, '', 0, { fill: hdr }) + rect(x, y, w, h, 'm', 3) + tx([x + 4, y + 8.2], title, 'th sm', 'start');
  const HDR = { tex: 'rgba(255,166,77,0.35)', conv: 'rgba(110,150,220,0.35)', shd: 'rgba(77,204,107,0.32)', geo: 'rgba(0,214,163,0.3)' };

  F['Node / socket'] = () => {
    let s = nodeBox(6, 16, 54, 62, 'Noise', HDR.tex) + nodeBox(98, 22, 56, 52, 'BSDF', HDR.shd);
    s += link([60, 38], [98, 62], SK.f) + link([60, 50], [98, 50], SK.c);
    s += tx([56, 40.5], 'Fac', 'sm', 'end') + tx([56, 52.5], 'Color', 'sm', 'end') + tx([10, 68.5], 'Vector', 'sm', 'start');
    s += tx([150, 41.5], 'BSDF', 'sm', 'end') + tx([102, 52.5], 'Color', 'sm', 'start') + tx([102, 64.5], 'Rough', 'sm', 'start');
    s += sock([60, 38], SK.f) + sock([60, 50], SK.c) + sock([6, 66], SK.v) + sock([154, 39], SK.s) + sock([98, 50], SK.c) + sock([98, 62], SK.f);
    return s + tx([80, 94], 'out → in', 'tm');
  };
  F['Texture Coordinate / Mapping'] = () => {
    const chk = (n) => (u, v, i, j) => ((i + j) % 2 ? rgb(ORA) : rgb(mix(BG, GRY, 0.18)));
    let s = cells(8, 26, 4, 4, 10, 10, 0, chk()) + rect(8, 26, 40, 40, 'h') + tx([28, 80], 'UV', 'tm');
    s += arrow([50, 46], [58, 46], 'm', 3.5) + nodeBox(60, 30, 40, 32, 'Mapping', HDR.conv) + tx([80, 54], '×2 ⟳20°', 'sm') + arrow([102, 46], [110, 46], 'm', 3.5);
    let inner = '';
    for (let j = -4; j < 12; j++) for (let i = -4; i < 12; i++) inner += rect(i * 5, j * 5, 5, 5, '', 0, { fill: (i + j) % 2 ? rgb(ORA) : rgb(mix(BG, GRY, 0.18)) });
    s += `<svg x="112" y="26" width="40" height="40" viewBox="0 0 40 40" overflow="hidden"><g transform="rotate(20 20 20)">${inner}</g></svg>` + rect(112, 26, 40, 40, 'h');
    return s + tx([132, 80], 'mapped', 'ta');
  };
  F['Noise texture / octaves'] = () => {
    let s = '';
    const X0 = 22, X1 = 154, n = 90;
    const curve = (y, fn, cls) => pl(Array.from({ length: n + 1 }, (_, i) => [X0 + ((X1 - X0) * i) / n, y - fn(i / n)]), cls);
    const oct = (k) => (t) => Math.pow(0.5, k) * Noise.perlin3(t * 3 * Math.pow(2, k) + 0.3, 0.37, 0.71);
    [[16, 0, 'tm'], [34, 1, 'tm'], [48, 2, 'tm']].forEach(([y, k]) => (s += curve(y, (t) => oct(k)(t) * 22, 'm') + tx([14, y + 3], 'f' + (k ? '×' + (1 << k) : ''), 'sm', 'end')));
    s += pl([[X0, 60], [X1, 60]], 'l w0');
    s += curve(80, (t) => (oct(0)(t) + oct(1)(t) + oct(2)(t)) * 22, 'a w2') + tx([14, 83], 'Σ', 'ta', 'end');
    return s;
  };
  F['Voronoi texture'] = () => {
    const R = rng(5), B = [[6, 6], [154, 6], [154, 94], [6, 94]];
    const ps = Array.from({ length: 13 }, () => [10 + R() * 140, 10 + R() * 80]);
    const clip = (poly, p, q) => {
      const m = lerp2(p, q, 0.5), d = [q[0] - p[0], q[1] - p[1]], side = (x) => (x[0] - m[0]) * d[0] + (x[1] - m[1]) * d[1];
      const out = [];
      poly.forEach((a, i) => {
        const b = poly[(i + 1) % poly.length], sa = side(a), sb = side(b);
        if (sa <= 0) out.push(a);
        if (sa * sb < 0) out.push(lerp2(a, b, sa / (sa - sb)));
      });
      return out;
    };
    let s = '';
    ps.forEach((p, i) => {
      let poly = B;
      ps.forEach((q, j) => j !== i && (poly = clip(poly, p, q)));
      const t = R();
      s += pl(poly, '', true, { fill: rgb(mix(mix(BG, GRY, 0.1), ORA, t * 0.75)), stroke: 'var(--gf-bg)', 'stroke-width': 1.4 });
    });
    return s + ps.map((p) => dot(p, 1.6, 'fh')).join('');
  };
  F['ColorRamp / Map Range'] = () => {
    const X0 = 26, W = 126, N = 42, a = 0.38, b = 0.62, ss = (u) => smoothstep(clamp((u - a) / (b - a), 0, 1));
    const strip = (y, h, f) => cells(X0, y, N, 1, W / N, h, 0, (u) => f(u));
    let s = strip(12, 12, (u) => rgb(mix(BG, GRY, u * 0.9))) + rect(X0, 12, W, 12, 'm') + tx([X0 - 3, 21], 'in', 'sm', 'end');
    s += strip(44, 12, (u) => rgb(mix(mix(BG, GRY, 0.08), ORA, ss(u)))) + rect(X0, 44, W, 12, 'm');
    for (const [t, c] of [[a, rgb(mix(BG, GRY, 0.08))], [b, rgb(ORA)]]) {
      const x = X0 + W * t;
      s += pl([[x, 24], [x, 44]], 'l ds') + pl([[x, 57], [x - 4, 64], [x + 4, 64]], '', true, { fill: c, stroke: '#d9dde2', 'stroke-width': 0.8 });
    }
    s += strip(76, 12, (u) => rgb(mix(BG, GRY, 0.9 * ss(u)))) + rect(X0, 76, W, 12, 'm') + tx([X0 - 3, 85], 'out', 'sm', 'end');
    return s + arrow([X0 + W / 2, 64], [X0 + W / 2, 73], 'a', 3) + tx([X0 - 3, 53], 'ramp', 'sm', 'end');
  };

  // ---- Part III: light
  const rays = (c, r0, r1_, n = 8, cls = 'a w0', a0 = 0) => Array.from({ length: n }, (_, i) => pl([polar(c, r0, a0 + (i * 2 * Math.PI) / n), polar(c, r1_, a0 + (i * 2 * Math.PI) / n)], cls)).join('');
  F['Light types'] = () => {
    let s = '';
    s += dot([22, 40], 4.5) + rays([22, 40], 8, 14);
    s += pl([[52, 22], [68, 22]], 'l') + dot([60, 24], 3.5) + pl([[60, 24], [46, 60]], 'a') + pl([[60, 24], [74, 60]], 'a') + ell([60, 60], 14, 3.5, 'a');
    s += pl([[88, 24], [116, 24], [110, 34], [82, 34]], 'fa a', true);
    for (const x of [88, 99, 110]) s += arrow([x - 1, 38], [x - 1, 58], 'a w0', 3);
    s += dot([138, 26], 5) + rays([138, 26], 8, 12, 8);
    for (const x of [128, 138, 148]) s += arrow([x + 4, 38], [x - 4, 60], 'a ds', 3);
    ['Point', 'Spot', 'Area', 'Sun'].forEach((t, i) => (s += tx([[22, 60, 99, 138][i], 80], t, 'tm')));
    return s;
  };
  F['Inverse-square law'] = () => {
    const P = cam({ yaw: -0.45, pitch: 0.22, s: 30, cx: 16, cy: 50 }), S = [0, 0, 0];
    const sq = (d, h) => [[d, -h, -h], [d, h, -h], [d, h, h], [d, -h, h]];
    const A = sq(1.6, 0.3), B = sq(3.2, 0.6);
    let s = '';
    for (let k = 0; k < 4; k++) s += P.l3([S, B[k]], 'l ds');
    s += P.l3(A, 'fa a', true) + P.l3(B, 'fb h', true);
    s += P.l3([[3.2, 0, -0.6], [3.2, 0, 0.6]], 'm') + P.l3([[3.2, -0.6, 0], [3.2, 0.6, 0]], 'm');
    for (let k = 0; k < 4; k++) s += P.l3([S, A[k]], 'a w0');
    s += dot(P(S), 4) + rays(P(S), 6, 9, 8);
    s += tx(add2(P([1.6, 0, -0.3]), [0, 12]), 'd', 'ta') + tx(add2(P([3.2, 0, -0.6]), [0, 12]), '2d', 'tm');
    return s + tx([156, 94], 'E ÷ 4', 'ta', 'end');
  };
  F['Soft shadow / penumbra'] = () => {
    const x1 = 64, x2 = 96, ly = 12, o1 = 52, o2 = 108, oy = 54, fy = 80, k = (fy - ly) / (oy - ly);
    const vis = (x) => {
      const c = 1 - 1 / k, lo = Math.max(x1, (o1 - x / k) / c), hi = Math.min(x2, (o2 - x / k) / c);
      return 1 - Math.max(0, hi - lo) / (x2 - x1);
    };
    let s = cells(4, fy, 76, 1, 2, 8, 0, (u) => rgb(mix(mix(BG, BG, 0), ORA, 0.06 + 0.6 * vis(4 + u * 152))));
    const at = (l, o) => [l + (o - l) * k, fy];
    s += pl([[x1, ly], at(x1, o2)], 'l ds') + pl([[x2, ly], at(x2, o1)], 'l ds') + pl([[x1, ly], at(x1, o1)], 'm ds') + pl([[x2, ly], at(x2, o2)], 'm ds');
    s += rect(o1, oy - 3, o2 - o1, 6, 'fl') + rect(o1, oy - 3, o2 - o1, 6, 'h');
    s += pl([[x1, ly], [x2, ly]], 'a w2') + pl([[x1 - 2, ly - 4], [x2 + 2, ly - 4]], 'a w0');
    s += tx([80, 97], 'umbra', 'tm') + tx([(at(x2, o1)[0] + at(x1, o1)[0]) / 2, 97], 'penumbra', 'sm');
    return s;
  };
  F['Exposure / stops'] = () => {
    let s = '';
    [-2, -1, 0, 1, 2].forEach((st, i) => {
      const x = 8 + i * 30, lin = 0.18 * Math.pow(2, st), v = Math.min(1, Math.pow(lin, 1 / 2.2));
      s += rect(x, 24, 24, 30, '', 3, { fill: rgb(mix(BG, WHT, v)) }) + rect(x, 24, 24, 30, i === 2 ? 'a' : 'm', 3);
      s += tx([x + 12, 70], (st > 0 ? '+' : st < 0 ? '−' : '') + Math.abs(st), i === 2 ? 'ta' : 'th') + tx([x + 12, 84], ['×¼', '×½', '×1', '×2', '×4'][i], 'sm');
    });
    return s;
  };
  const axes = (x0, y0, x1, y1) => pl([[x0, y0], [x0, y1], [x1, y1]], 'm');
  F['View transform (AgX / Filmic)'] = () => {
    const X0 = 18, X1 = 152, Y0 = 10, Y1 = 82, mx = (st) => X0 + ((st + 6) / 12) * (X1 - X0), my = (v) => Y1 - v * (Y1 - Y0);
    const n = 80, std = [], agx = [];
    for (let i = 0; i <= n; i++) {
      const st = -6 + (12 * i) / n;
      std.push([mx(st), my(Math.min(1, Math.pow(0.18 * Math.pow(2, st), 1 / 2.2)))]);
      agx.push([mx(st), my(1 / (1 + Math.exp(-0.62 * (st + 0.25))) * 1.0)]);
    }
    let s = pl([[X0, my(1)], [X1, my(1)]], 'l ds') + axes(X0, Y0, X1, Y1);
    s += pl(std, 'm w2') + pl(agx, 'a w2');
    const clipSt = Math.log2(1 / 0.18);
    s += dot([mx(clipSt), my(1)], 2.4, 'fh') + tx([mx(clipSt) - 3, my(1) - 3], 'clip', 'sm', 'end');
    s += tx([mx(3.6), my(0.78)], 'AgX', 'ta', 'start') + tx([mx(-1.2), my(0.52)], 'Standard', 'sm', 'end');
    return s + tx([X1, 94], 'scene light (stops)', 'sm', 'end') + tx([X0 - 3, my(1) + 3], '1', 'sm', 'end');
  };
  F['Color space (sRGB / linear / Non-Color)'] = () => {
    const X0 = 22, X1 = 100, Y0 = 10, Y1 = 86, mx = (v) => X0 + v * (X1 - X0), my = (v) => Y1 - v * (Y1 - Y0);
    const srgb = Array.from({ length: 61 }, (_, i) => [mx(i / 60), my(Math.pow(i / 60, 1 / 2.2))]);
    let s = axes(X0, Y0, X1, Y1) + pl([[mx(0), my(0)], [mx(1), my(1)]], 'm ds') + pl(srgb, 'a w2');
    const g = Math.pow(0.18, 1 / 2.2);
    s += pl([[mx(0.18), my(0)], [mx(0.18), my(g)], [mx(0), my(g)]], 'l ds') + dot([mx(0.18), my(g)], 2.2);
    s += tx([mx(0.18), 95], '0.18', 'sm') + tx([X0 - 2, my(g) + 3], '.46', 'sm', 'end');
    s += tx([mx(0.5), my(0.82)], 'sRGB', 'ta', 'end') + tx([mx(0.56), my(0.3)], 'linear', 'sm', 'start');
    const sw = (y, lab, f) => cells(112, y, 12, 1, 3.6, 9, 0, (u) => rgb(mix(BG, WHT, f(u)))) + tx([112, y - 3], lab, 'sm', 'start');
    return s + sw(22, 'linear', (u) => u) + sw(48, 'sRGB', (u) => Math.pow(u, 1 / 2.2)) + rect(112, 66, 43, 18, 'fl', 2) + tx([133.5, 78], 'Non-Color', 'sm');
  };
  F['Depth of field / f-stop'] = () => {
    let s = camIcon(16, 36) + pl([[28, 52], [156, 52]], 'l w0');
    const obj = [[52, 9], [96, 0], [140, 6]];
    obj.forEach(([x], i) => (s += rect(x - 4, 30, 8, 22, i === 1 ? 'fa a' : 'fb h', 2)));
    s += pl([[96, 14], [96, 60]], 'a ds') + tx([96, 11], 'focus', 'ta');
    obj.forEach(([x, r]) => {
      if (r) for (const [rr, o] of [[r, 0.14], [r * 0.6, 0.18], [r * 0.3, 0.3]]) s += `<circle cx="${x}" cy="78" r="${rr}" fill="rgba(255,166,77,${o})"/>`;
      s += dot([x, 78], r ? 1 : 2.2, r ? 'fm' : 'fA');
    });
    return s + tx([16, 82], 'f/1.4', 'sm');
  };
  F['Three-point lighting'] = () => {
    const S = [80, 56];
    let s = circ(S, 11, 'fb h') + arc(S, 11, 0.9 * Math.PI, 1.55 * Math.PI, 'a w2');
    s += `<g transform="rotate(-90 80 88)">${camIcon(80, 88)}</g>`;
    const lamp = (p, r, cls, lab, la) => {
      const d = [S[0] - p[0], S[1] - p[1]], L = Math.hypot(d[0], d[1]), e = [S[0] - (d[0] / L) * 15, S[1] - (d[1] / L) * 15];
      return arrow(add2(p, [(d[0] / L) * (r + 4), (d[1] / L) * (r + 4)]), e, cls === 'fA' ? 'a' : 'm', 4) + dot(p, r, cls) + rays(p, r + 2, r + 5, 8, cls === 'fA' ? 'a w0' : 'm w0') + tx(add2(p, la), lab, cls === 'fA' ? 'ta' : 'tm');
    };
    s += lamp([30, 30], 5, 'fA', 'Key', [0, -11]) + lamp([132, 48], 3.5, 'fm', 'Fill', [0, -9]) + lamp([108, 10], 3, 'fA', 'Rim', [19, 3]);
    return s;
  };

  // ---- Part III: simulation
  F['Time step / substeps'] = () => {
    const X0 = 14, fw = 34, y = 72;
    let s = pl([[X0, y], [X0 + fw * 4, y]], 'm');
    const ball = (x) => [x, 60 - 44 * Math.sin(Math.PI * ((x - X0) / (fw * 4)))];
    s += pl(Array.from({ length: 41 }, (_, i) => ball(X0 + (fw * 4 * i) / 40)), 'l ds');
    for (let f = 0; f <= 4; f++) {
      const x = X0 + f * fw;
      s += pl([[x, y - 5], [x, y + 5]], 'h') + tx([x, y + 15], String(f + 1), 'tm') + dot(ball(x), 3, 'fh');
    }
    for (let k = 1; k < 4; k++) {
      const x = X0 + fw + (k * fw) / 4;
      s += pl([[x, y - 3], [x, y + 3]], 'a') + dot(ball(x), 1.8, 'fA');
    }
    s += pd(`M${X0 + fw} ${y - 9}v-3h${fw}v3`, 'a w0') + tx([X0 + fw * 1.5, y - 14], 'Δt / 4', 'ta');
    return s + tx([156, 96], 'frames', 'sm', 'end');
  };
  F['Integrator (Euler / Verlet)'] = () => {
    const C = [54, 50], r0 = 20, h = 0.3;
    let s = pl([[C[0] - 46, C[1]], [C[0] + 46, C[1]]], 'l w0') + pl([[C[0], C[1] + 46], [C[0], C[1] - 46]], 'l w0');
    s += tx([C[0] + 46, C[1] + 9], 'x', 'sm', 'end') + tx([C[0] + 4, 8], 'v', 'sm', 'start');
    s += circ(C, r0, 'h w2');
    let x = 1, v = 0;
    const pts = [];
    for (let i = 0; i < 18; i++) {
      pts.push([C[0] + x * r0, C[1] - v * r0]);
      [x, v] = [x + h * v, v - h * x];
    }
    s += pl(pts, 'a') + pts.map((p) => dot(p, 1.5)).join('');
    s += pl([[104, 30], [116, 30]], 'a') + tx([120, 33], 'Euler', 'ta', 'start') + tx([104, 44], 'spirals out', 'sm', 'start');
    return s + pl([[104, 64], [116, 64]], 'h w2') + tx([120, 67], 'Verlet', 'th', 'start') + tx([104, 78], 'stays round', 'sm', 'start');
  };
  F['Cloth (mass–spring)'] = () => {
    const X0 = 14, Y0 = 16, d = 20, at = (i, j) => [X0 + i * d, Y0 + j * d + (j ? 2 * Math.sin(i * 0.9 + j) : 0)];
    let s = '';
    for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) {
      if (i < 4) s += pl([at(i, j), at(i + 1, j)], 'h w0');
      if (j < 3) s += pl([at(i, j), at(i, j + 1)], 'h w0');
    }
    s += pl([at(1, 1), at(2, 2)], 'a') + pl([at(2, 1), at(1, 2)], 'a');
    s += pd(`M${pt(at(0, 3))}Q${pt(add2(at(1, 3), [0, 9]))} ${pt(at(2, 3))}`, 'v') + pd(`M${pt(at(2, 3))}Q${pt(add2(at(3, 3), [0, 9]))} ${pt(at(4, 3))}`, 'v');
    for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) s += dot(at(i, j), 1.8, 'fh');
    s += rect(at(0, 0)[0] - 3, at(0, 0)[1] - 3, 6, 6, 'fA') + rect(at(4, 0)[0] - 3, at(4, 0)[1] - 3, 6, 6, 'fA');
    s += pl([[106, 30], [120, 30]], 'h') + tx([124, 33], 'stretch', 'sm', 'start') + pl([[106, 50], [120, 50]], 'a') + tx([124, 53], 'shear', 'sm', 'start');
    return s + pl([[106, 70], [120, 70]], 'v') + tx([124, 73], 'bend', 'sm', 'start');
  };
  const sq2 = (c, h, a, cls) => pl([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [c[0] + h * (u * Math.cos(a) - v * Math.sin(a)), c[1] + h * (u * Math.sin(a) + v * Math.cos(a))]), cls, true);
  F['Rigid body'] = () => {
    let s = pl([[4, 86], [156, 86]], 'h') + pl([[4, 86], [156, 86], [156, 96], [4, 96]], 'fl', true);
    s += pd('M22 18Q70 6 86 70', 'a ds');
    s += sq2([22, 22], 8, 0.2, 'l') + sq2([52, 22], 9, 0.75, 'm') + sq2([76, 44], 9.5, 1.3, 'fb h') + sq2([92, 76], 10, 0, 'fb a');
    s += sq2([130, 76], 10, 0, 'fb h') + sq2([130, 56], 10, 0, 'fb h');
    return s + tx([140, 94.5], 'Passive', 'sm') + tx([78, 84], 'Active', 'ta', 'end');
  };
  F['Tunnelling'] = () => {
    let s = rect(80, 12, 7, 80, 'fl') + rect(80, 12, 7, 80, 'h');
    s += tx([6, 22], '1 step', 'sm', 'start') + pl([[18, 36], [110, 36]], 'l ds');
    s += circ([20, 36], 5, 'm') + circ([58, 36], 5, 'm') + circ([108, 36], 5, 'fa a') + arrow([64, 30], [100, 30], 'a w0', 3);
    s += tx([6, 60], 'substeps', 'sm', 'start') + pl([[18, 74], [74, 74]], 'l ds');
    for (const x of [20, 37, 54]) s += circ([x, 74], 5, 'l');
    s += circ([74, 74], 5, 'fb h') + rays([80, 74], 2, 5, 5, 'a w0', 0.6);
    return s + tx([122, 40], 'missed', 'ta', 'start') + tx([96, 78], 'hit', 'th', 'start');
  };
  F['Simulation cache'] = () => {
    const X0 = 10, w = 11.5, y = 38;
    let s = '';
    for (let i = 0; i < 12; i++) {
      s += rect(X0 + i * w, y, w - 2, 18, i < 8 ? 'fa a' : 'l', 1.5);
      if (i < 11) s += pd(`M${X0 + i * w + 5} ${y + 22}q${w / 2} 6 ${w} 0`, i < 7 ? 'a w0' : 'l w0');
    }
    const ph = X0 + 5 * w + 4.75;
    s += pl([[ph, 24], [ph, 64]], 'h') + pl([[ph - 3.5, 24], [ph + 3.5, 24], [ph, 29]], 'fh', true);
    s += tx([X0, y - 6], 'baked', 'ta', 'start') + tx([X0 + 12 * w - 2, y - 6], 'not yet', 'sm', 'end');
    return s + tx([80, 84], 'frame n needs frame n−1', 'sm');
  };

  // ---- Part III: geometry nodes
  F['Attribute'] = () => {
    const P = cam({ s: 15, cx: 30, cy: 56 }), pts = [];
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) pts.push([i * 0.9, j * 0.9, 0.25 * Math.sin(i + j * 2)]);
    let s = '';
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
      if (i < 2) s += P.l3([pts[j * 3 + i], pts[j * 3 + i + 1]], 'm w0');
      if (j < 2) s += P.l3([pts[j * 3 + i], pts[j * 3 + i + 3]], 'm w0');
    }
    pts.forEach((p, k) => (s += dot(P(p), k === 4 ? 2.8 : 1.6, k === 4 ? 'fA' : 'fh')));
    const X = 62, rows = [[0, '-0.9 -0.9 0.6', 0.2], [3, '-0.9 0.0 0.7', 0.5], [4, ' 0.0 0.0 0.0', 0.9], [5, ' 0.9 0.0 0.4', 0.4], [8, ' 0.9 0.9 0.7', 0.7]];
    s += rect(X, 14, 94, 76, 'fl', 2) + tx([X + 4, 23], '#', 'th sm', 'start') + tx([X + 16, 23], 'position', 'th sm', 'start') + tx([X + 90, 23], 'w', 'th sm', 'end');
    rows.forEach(([i, p, w], k) => {
      const y = 38 + k * 12;
      if (i === 4) s += rect(X + 1, y - 8.5, 92, 11, 'fa');
      s += tx([X + 4, y], String(i), 'sm', 'start') + tx([X + 16, y], p, i === 4 ? 'ta sm' : 'sm', 'start') + rect(X + 80, y - 5, 10 * w, 4, i === 4 ? 'fA' : 'fm', 1);
    });
    return s + pl([[X, 27], [X + 94, 27]], 'm w0');
  };
  F['Field'] = () => {
    let s = nodeBox(6, 30, 40, 36, 'Noise', HDR.tex) + tx([42, 54.5], 'Fac', 'sm', 'end') + link([46, 52], [70, 52], SK.f, true) + sockD([46, 52], SK.f);
    s += sockD([70, 52], SK.f) + tx([70, 44], 'Scale', 'sm');
    for (let j = 0; j < 5; j++) for (let i = 0; i < 6; i++) {
      const x = 84 + i * 13, y = 22 + j * 14, f = 0.5 + 0.9 * Noise.perlin3(i * 0.45, j * 0.45, 0.3);
      s += dot([x, y], 0.8 + 4.2 * clamp(f, 0.05, 1), 'fA');
    }
    return s + tx([116, 96], 'value per point', 'sm');
  };
  F['Instance'] = () => {
    const P = cam({ s: 10, cx: 26, cy: 54 });
    let s = rect(8, 32, 36, 40, 'fl', 3) + solid(P, CUBE, { cls: 'fb a', xf: (p) => S3(p, 0.9) }) + tx([26, 84], '1 mesh', 'ta');
    const R = rng(3), cps = [[86, 24], [120, 18], [148, 34], [96, 58], [132, 62], [108, 86], [148, 82]];
    for (const [x, y] of cps) s += pl([[44, 52], [x, y]], 'l w0 ds');
    for (const [x, y] of cps) {
      const k = 0.45 + R() * 0.5, a = R() * 1.6, Q = cam({ s: 10 * k, cx: x, cy: y, yaw: -0.6 + a });
      s += solid(Q, CUBE, { cls: 'fb h' });
    }
    return s + tx([26, 24], '4×4 each', 'sm');
  };
  F['Distribute points / Poisson disk'] = () => {
    const panel = (x0, poisson, seed) => {
      const R = rng(seed), pts = [], dmin = 9.5;
      for (let t = 0; t < (poisson ? 900 : 34); t++) {
        const p = [x0 + 4 + R() * 62, 12 + R() * 62];
        if (poisson && pts.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < dmin)) continue;
        pts.push(p);
      }
      let s = rect(x0, 8, 70, 70, 'fl', 3);
      if (poisson) s += pts.slice(0, 5).map((p) => circ(p, dmin / 2, 'a w0 ds')).join('');
      return s + pts.map((p) => dot(p, 1.8, poisson ? 'fA' : 'fh')).join('');
    };
    return panel(6, false, 4) + panel(84, true, 9) + tx([41, 92], 'Random', 'tm') + tx([119, 92], 'Poisson Disk', 'ta');
  };

  // ---- Part IV: curves
  const cub = (P, t) => [0, 1].map((k) => (1 - t) ** 3 * P[0][k] + 3 * (1 - t) ** 2 * t * P[1][k] + 3 * (1 - t) * t * t * P[2][k] + t ** 3 * P[3][k]);
  const cubPts = (P, n = 40) => Array.from({ length: n + 1 }, (_, i) => cub(P, i / n));
  F['Bézier curve / handles'] = () => {
    const K0 = [12, 74], H0 = [22, 26], H1l = [52, 20], K1 = [80, 44], H1r = [108, 68], H2 = [140, 84], K2 = [150, 36];
    let s = pl([K0, H0], 'm') + pl([H1l, K1, H1r], 'm') + pl([H2, K2], 'm');
    s += pl(cubPts([K0, H0, H1l, K1]), 'a w2') + pl(cubPts([K1, H1r, H2, K2]), 'a w2');
    for (const p of [H0, H1l, H1r, H2]) s += circ(p, 2.6, 'fb h');
    for (const p of [K0, K1, K2]) s += dot(p, 3.4, 'fh');
    return s + tx([80, 94], 'Aligned · 180°', 'sm');
  };
  F['de Casteljau algorithm'] = () => {
    const P = [[12, 84], [34, 14], [118, 12], [150, 80]], t = 0.4;
    const A = [0, 1, 2].map((i) => lerp2(P[i], P[i + 1], t)), B = [0, 1].map((i) => lerp2(A[i], A[i + 1], t)), Q = lerp2(B[0], B[1], t);
    let s = pl(P, 'l ds') + pl(cubPts(P), 'a w2') + pl(A, 'v') + pl(B, 'z w2');
    s += A.map((p) => dot(p, 2.4, 'fm')).join('') + B.map((p) => dot(p, 2.4, 'fz')).join('') + P.map((p) => circ(p, 2.8, 'fb h')).join('') + dot(Q, 3.8, 'fA');
    return s + tx([80, 96], 't = 0.4', 'sm');
  };
  F['Continuity (G0 / G1 / G2)'] = () => {
    let s = '';
    const y = 62;
    // G0: a corner
    s += pl([[8, y], [30, y], [50, y - 30]], 'h') + dot([30, y], 2.6, 'fA');
    // G1: straight line into a tight arc (same tangent, curvature jumps)
    s += pl([[56, y], [78, y]], 'h') + pd(`M78 ${y}A20 20 0 0 0 98 ${y - 20}`, 'h') + circ([78, y - 20], 20, 'l ds') + dot([78, y], 2.6, 'fA');
    // G2: a smooth S with an even comb
    const P = [[108, y], [128, y], [134, y - 30], [154, y - 30]];
    s += pl(cubPts(P), 'h') + dot([131, y - 15], 2.6, 'fA');
    return s + tx([29, 88], 'G0', 'tm') + tx([80, 88], 'G1', 'tm') + tx([131, 88], 'G2', 'ta');
  };
  F['NURBS'] = () => {
    const P = [[10, 74], [30, 22], [62, 70], [96, 18], [128, 70], [150, 30]], Wt = [1, 1, 1, 4, 1, 1], k = 4, n = P.length;
    const U = [];
    for (let i = 0; i < n + k; i++) U.push(clamp(i - k + 1, 0, n - k + 1));
    const N = (i, kk, u) => {
      if (kk === 1) return (U[i] <= u && u < U[i + 1]) || (u >= U[U.length - 1] && U[i] < U[i + 1] && U[i + 1] === U[U.length - 1]) ? 1 : 0;
      const d1 = U[i + kk - 1] - U[i], d2 = U[i + kk] - U[i + 1];
      return (d1 ? ((u - U[i]) / d1) * N(i, kk - 1, u) : 0) + (d2 ? ((U[i + kk] - u) / d2) * N(i + 1, kk - 1, u) : 0);
    };
    const pts = [];
    for (let s2 = 0; s2 <= 60; s2++) {
      const u = (s2 / 60) * (n - k + 1);
      let x = 0, y = 0, d = 0;
      for (let i = 0; i < n; i++) {
        const b = N(i, k, u) * Wt[i];
        x += b * P[i][0];
        y += b * P[i][1];
        d += b;
      }
      if (d) pts.push([x / d, y / d]);
    }
    let s = pl(P, 'l ds') + pl(pts, 'a w2');
    P.forEach((p, i) => (s += i === 3 ? dot(p, 4.5, 'fA') + tx([p[0] + 8, p[1] + 3], 'w = 4', 'ta sm', 'start') : circ(p, 2.6, 'fb h')));
    return s;
  };
  F['Bevel / twist method'] = () => {
    // a flat ribbon swept along the curve: Tilt turns it 180° over its length
    const P = cam({ s: 25, cx: 80, cy: 48, yaw: -0.25, pitch: 0.5 }), N = 40;
    const path = (t) => [-2.8 + 5.6 * t, 0.8 * Math.sin(2 * Math.PI * t), 0];
    const pts = [], fr = [];
    for (let i = 0; i <= N; i++) pts.push(path(i / N));
    for (let i = 0; i <= N; i++) {
      const T = V3.norm(V3.sub(pts[Math.min(N, i + 1)], pts[Math.max(0, i - 1)]));
      const n = [0, 0, 1], b = V3.cross(T, n), tw = (i / N) * Math.PI;
      fr.push(A3(S3(n, Math.cos(tw) * 0.45), S3(b, Math.sin(tw) * 0.45)));
    }
    let s = '';
    for (let i = 0; i < N; i++) {
      const q = [A3(pts[i], fr[i]), A3(pts[i + 1], fr[i + 1]), A3(pts[i + 1], S3(fr[i + 1], -1)), A3(pts[i], S3(fr[i], -1))];
      s += P.l3(q, (i >> 2) % 2 ? 'fb l' : 'fm l', true);
    }
    for (const i of [0, N / 2, N]) s += P.l3([A3(pts[i], fr[i]), A3(pts[i], S3(fr[i], -1))], 'a w2');
    return s + P.l3(pts, 'a ds') + tx([8, 94], '0°', 'ta sm') + tx([152, 94], 'tilt 180°', 'ta sm', 'end');
  };

  // ---- Part IV: volumes
  F['Volume / participating medium'] = () => {
    const P = cam({ s: 22, cx: 80, cy: 54 }), R = rng(21);
    let s = solid(P, CUBE, { cls: 'l', back: 'l ds' });
    for (let i = 0; i < 140; i++) {
      const p = [R() * 2 - 1, R() * 2 - 1, R() * 2 - 1];
      if (Noise.fbm(p[0] * 1.4 + 3, p[1] * 1.4, p[2] * 1.4, 2) > -0.02) s += dot(P(p), 0.9 + R() * 0.8, R() < 0.25 ? 'fA' : 'fh');
    }
    return s + arrow([4, 30], [40, 42], 'a', 4);
  };
  F['Beer–Lambert law'] = () => {
    let s = cells(24, 18, 28, 1, 4, 14, 0, (u) => rgb(mix(BG, ORA, 0.12 + 0.88 * Math.exp(-2.6 * u))));
    s += rect(24, 18, 112, 14, 'm') + pl([[6, 25], [24, 25]], 'a w2') + pl([[136, 25], [154, 25]], 'a w0');
    const pts = Array.from({ length: 41 }, (_, i) => [24 + (112 * i) / 40, 86 - 42 * Math.exp(-2.6 * (i / 40))]);
    s += axes(24, 42, 140, 86) + pl(pts, 'a w2') + pl([[24 + 112 * (Math.LN2 / 2.6), 86], [24 + 112 * (Math.LN2 / 2.6), 65]], 'l ds');
    return s + tx([140, 60], 'e^−σd', 'ta', 'end') + tx([24 + 112 * (Math.LN2 / 2.6), 96], '½', 'sm');
  };
  F['Ray marching'] = () => {
    let s = '';
    for (const [r, o] of [[30, 0.08], [22, 0.1], [14, 0.14], [7, 0.2]]) s += `<ellipse cx="88" cy="52" rx="${r * 1.6}" ry="${r}" fill="rgba(200,215,235,${o})"/>`;
    s += arrow([8, 52], [154, 52], 'a', 5);
    for (let i = 0; i < 9; i++) {
      const x = 22 + i * 15;
      s += dot([x, 52], 2.4, 'fh') + pl([[x, 46], [x, 58]], 'l w0');
    }
    return s + pd('M22 66v4h15v-4', 'm w0') + tx([29.5, 80], 'Δs', 'tm');
  };
  F['Phase function / anisotropy'] = () => {
    const c = [64, 52], g = 0.6, hgf = (ct) => (1 - g * g) / Math.pow(1 + g * g - 2 * g * ct, 1.5), mx = hgf(1);
    const lobe = Array.from({ length: 73 }, (_, i) => {
      const a = (i / 72) * 2 * Math.PI;
      return polar(c, (hgf(Math.cos(a)) / mx) * 70, a);
    });
    return circ(c, 16, 'l ds') + pl(lobe, 'fa a', true) + arrow([4, 52], [c[0] - 4, 52], 'h w2', 5) + dot(c, 2.6, 'fh') + tx([150, 92], 'g = 0.6', 'ta', 'end') + tx([c[0] - 18, 30], 'g = 0', 'sm', 'end');
  };
  F['Subsurface scattering (SSS)'] = () => {
    let s = rect(4, 26, 152, 70, 'fl') + pl([[4, 26], [156, 26]], 'h') + arrow([80, 2], [80, 24], 'a w2', 5);
    const run = (seed, sc) => {
      const R = rng(seed), pts = [[80, 26]];
      let p = [80, 26 + sc];
      for (let i = 0; i < 40; i++) {
        pts.push(p.slice());
        const a = R() * 2 * Math.PI;
        p = [p[0] + Math.cos(a) * sc, Math.min(92, p[1] + Math.sin(a) * sc)];
        if (p[1] < 26) return { pts: pts.concat([[p[0], 26]]), x: p[0] };
      }
      return null;
    };
    const walk = (sc, want, cls) => {
      // pick the seed whose exit lands near the wanted distance: a typical walk, drawn legibly
      let best = null, bd = 1e9;
      for (let seed = 1; seed < 3000; seed++) {
        const w = run(seed, sc);
        if (!w || w.pts.length < 6 || w.x < 8 || w.x > 152) continue;
        const deep = Math.max(...w.pts.map((q) => q[1])) - 26;
        const d = Math.abs(Math.abs(w.x - 80) - want) + 2 * Math.abs(deep - want * 0.7) + (Math.sign(w.x - 80) === (want > 20 ? 1 : -1) ? 0 : 50);
        if (d < bd) (bd = d), (best = w);
      }
      return pl(best.pts, cls) + dot([best.x, 26], 2.6, cls === 'x' ? 'fx' : cls === 'y' ? 'fy' : 'fz');
    };
    return s + walk(9, 55, 'x') + walk(6, 26, 'y') + walk(4, 12, 'z');
  };

  // ---- Part IV: compositing
  F['Render pass / AOV'] = () => {
    const ball = (x, y, f) => `<circle cx="${x}" cy="${y}" r="8" fill="${f}"/>`;
    let s = '';
    const items = [[6, 'rgb(200,120,60)', 'Diff'], [44, 'rgb(90,90,90)', 'Gloss'], [82, 'rgb(40,40,40)', 'Emit']];
    items.forEach(([x, f, lab], i) => {
      s += rect(x, 30, 30, 30, 'fl', 2) + rect(x, 30, 30, 30, 'm', 2) + ball(x + 15, 45, f) + tx([x + 15, 72], lab, 'sm');
      s += tx([x + 34.5, 49], i < 2 ? '+' : '=', 'th');
    });
    s += rect(122, 26, 34, 38, 'fl', 2) + rect(122, 26, 34, 38, 'a', 2) + `<circle cx="139" cy="45" r="10" fill="rgb(255,170,90)"/>` + `<circle cx="135" cy="41" r="2.5" fill="#fff"/>`;
    return s + tx([139, 76], 'Combined', 'ta sm');
  };
  F['Compositor'] = () => {
    let s = nodeBox(4, 24, 44, 52, 'Render', 'rgba(220,90,90,0.35)') + nodeBox(60, 30, 42, 40, 'Glare', HDR.conv) + nodeBox(114, 30, 42, 30, 'Comp.', 'rgba(220,90,90,0.35)');
    s += link([48, 44], [60, 48], SK.c) + link([48, 56], [60, 60], SK.f) + link([102, 48], [114, 48], SK.c);
    s += sock([48, 44], SK.c) + sock([48, 56], SK.f) + sock([48, 68], SK.f) + sock([60, 48], SK.c) + sock([60, 60], SK.f) + sock([102, 48], SK.c) + sock([114, 48], SK.c);
    return s + tx([44, 46.5], 'Img', 'sm', 'end') + tx([44, 58.5], 'α', 'sm', 'end') + tx([44, 70.5], 'Z', 'sm', 'end');
  };
  F['Alpha / premultiplied'] = () => {
    let s = cells(6, 10, 10, 8, 8, 8, 0, (u, v, i, j) => ((i + j) % 2 ? rgb(mix(BG, GRY, 0.28)) : rgb(mix(BG, GRY, 0.12))));
    for (const [r, o] of [[28, 0.12], [24, 0.28], [20, 0.6], [17, 1]]) s += `<circle cx="46" cy="42" r="${r}" fill="rgba(255,166,77,${o})"/>`;
    s += rect(98, 14, 58, 16, 'fl', 2) + tx([127, 25], 'C + (1−α)·B', 'ta sm');
    s += cells(98, 40, 18, 1, 3.2, 10, 0, (u) => rgb(mix(BG, WHT, smoothstep(clamp((u - 0.2) / 0.6, 0, 1)))));
    return s + rect(98, 40, 57.6, 10, 'm') + tx([98, 62], 'α 0', 'sm', 'start') + tx([156, 62], '1', 'sm', 'end');
  };
  F['Mist / Z pass'] = () => {
    let s = cells(6, 12, 30, 1, 4.9, 60, 0, (u) => rgb(mix(BG, WHT, 0.08 + 0.85 * u)));
    [[20, 50], [56, 34], [92, 24], [128, 16]].forEach(([x, h], i) => (s += rect(x, 72 - h, h * 0.35, h, i === 0 ? 'fb a' : 'fb h', 1)));
    return s + pl([[6, 72], [153, 72]], 'm') + arrow([10, 88], [150, 88], 'm', 4) + tx([80, 98], 'Z →', 'sm');
  };
  F['Glare / bloom'] = () => {
    let s = rect(4, 6, 152, 88, 'fb', 3);
    for (const [x, y, r] of [[40, 40, 1], [104, 58, 0.8], [130, 24, 0.6]]) {
      for (const [rr, o] of [[22, 0.06], [14, 0.12], [8, 0.25]]) s += `<circle cx="${x}" cy="${y}" r="${rr * r}" fill="rgba(255,200,130,${o})"/>`;
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 4 + 0.3;
        s += pl([polar([x, y], 30 * r, a), polar([x, y], -30 * r, a)], 'a w0');
      }
      s += `<circle cx="${x}" cy="${y}" r="${3 * r}" fill="#fff"/>`;
    }
    return s;
  };
  F['Cryptomatte'] = () => {
    const P = cam({ s: 18, cx: 80, cy: 56 });
    let s = solid(P, CUBE, { fill: () => 'rgb(120,70,160)', xf: (p) => A3(S3(p, 0.7), [-1.4, 0.6, 0]), sw: 0.3 });
    s += solid(P, sph20, { fill: () => 'rgb(60,150,110)', xf: (p) => A3(S3(p, 0.8), [0.2, -0.4, 0]), stroke: 'var(--accent)', sw: 0.4 });
    s += solid(P, CUBE, { fill: () => 'rgb(170,120,50)', xf: (p) => A3([p[0] * 0.5, p[1] * 0.5, p[2] * 1.1], [1.6, 0.8, 0.2]), sw: 0.3 });
    return s + pl([[100, 66], [100, 80], [104, 76], [108, 84], [110, 83], [106, 75], [111, 75]], 'fh h', true);
  };

  // ---- Part IV: rigging
  F['IK chain (FABRIK / CCD)'] = () => {
    const T = [140, 30], n = 5, Lb = 26;
    let pts = Array.from({ length: n + 1 }, (_, i) => [16 + i * 20, 82 - Math.sin((i / n) * Math.PI) * 18]);
    let s = pl(pts, 'z w0 ds');
    for (let it = 0; it < 6; it++) {
      pts[n] = T;
      for (let i = n - 1; i >= 0; i--) {
        const d = [pts[i][0] - pts[i + 1][0], pts[i][1] - pts[i + 1][1]], l = Math.hypot(...d);
        pts[i] = [pts[i + 1][0] + (d[0] / l) * Lb, pts[i + 1][1] + (d[1] / l) * Lb];
      }
      pts[0] = [16, 82];
      for (let i = 0; i < n; i++) {
        const d = [pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]], l = Math.hypot(...d);
        pts[i + 1] = [pts[i][0] + (d[0] / l) * Lb, pts[i][1] + (d[1] / l) * Lb];
      }
      if (it === 0) s += pl(pts, 'z w0');
    }
    for (let i = 0; i < n; i++) s += bone2(pts[i], pts[i + 1], i === n - 1 ? 'a' : 'h');
    return s + circ(T, 6, 'a') + dot(T, 2, 'fA');
  };
  F['Pole target'] = () => {
    const hip = [40, 12], foot = [52, 90], knee = [70, 50], knee2 = [22, 52];
    let s = pl([hip, knee2, foot], 'l ds');
    s += bone2(hip, knee, 'h') + bone2(knee, foot, 'h');
    s += pl([knee, [132, 46]], 'v ds') + dot([132, 46], 5, 'fh') + circ([132, 46], 5, 'v') + tx([132, 64], 'pole', 'sm');
    return s + circ(foot, 5, 'a');
  };
  F['Constraint stack / influence'] = () => {
    let s = '';
    ['Damped Track', 'Limit Rotation', 'Copy Location'].forEach((name, i) => {
      const y = 12 + i * 28;
      s += rect(8, y, 112, 22, 'fl', 3) + rect(8, y, 112, 22, i === 0 ? 'a' : 'm', 3) + tx([14, y + 9], name, 'th sm', 'start');
      const inf = [1, 0.6, 0.3][i];
      s += rect(14, y + 13, 100, 4, 'fb', 1) + rect(14, y + 13, 100 * inf, 4, i === 0 ? 'fA' : 'fm', 1);
    });
    return s + arrow([138, 14], [138, 86], 'm', 5) + tx([148, 52], '1→3', 'sm');
  };
  F['Driver'] = () => {
    let s = bone2([6, 80], [40, 80], 'h') + bone2([40, 80], [60, 42], 'a') + arc([40, 80], 12, 0, 1.08, 'y w2');
    s += arrow([64, 58], [74, 58], 'm', 3.5) + axes(80, 18, 124, 82);
    s += pl([[80, 82], [92, 82], [114, 28], [124, 28]], 'z w2') + dot([102, 57], 3.2, 'fy');
    s += arrow([128, 58], [136, 58], 'm', 3.5) + rect(140, 18, 14, 64, 'fl', 2) + rect(140, 44, 14, 38, 'fA', 2);
    return s + tx([102, 94], 'f(var)', 'sm') + tx([20, 94], 'var', 'ty sm');
  };
  F['Corrective shape key'] = () => {
    // the same arm as chapter 20's widget: linear blend skinning, with and without the sculpted fix
    const xs = Array.from({ length: 31 }, (_, i) => -2.2 + (4.4 * i) / 30);
    const th = (x) => 0.42 + 0.06 * Math.exp(-(((x + 1.1) / 0.6) ** 2)) - 0.1 * clamp((x - 0.4) / 1.8, 0, 1);
    const wgt = (x) => { const t = clamp((x + 0.45) / 0.9, 0, 1); return t * t * (3 - 2 * t); };
    const dl = (p, top) => (top ? [-0.11 * Math.exp(-(((p[0] - 0.25) / 0.35) ** 2)), 0.17 * Math.exp(-(((p[0] - 0.05) / 0.45) ** 2)) + 0.1 * Math.exp(-(((p[0] + 1.0) / 0.45) ** 2))] : [0.03 * Math.exp(-((p[0] / 0.4) ** 2)), -0.06 * Math.exp(-((p[0] / 0.35) ** 2))]);
    const a = 125 * D2R, sk = (p) => { const w2 = wgt(p[0]), q = [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a)]; return [p[0] + (q[0] - p[0]) * w2, p[1] + (q[1] - p[1]) * w2]; };
    const out = (k) => xs.map((x) => [x, th(x)]).map((p) => sk([p[0] + dl(p, true)[0] * k * 1.6, p[1] + dl(p, true)[1] * k * 1.6])).concat(xs.map((x) => [x, -th(x) * 0.95]).reverse().map((p) => sk([p[0] + dl(p, false)[0] * k, p[1] + dl(p, false)[1] * k])));
    const S = (p) => [112 + p[0] * 30, 80 - p[1] * 30];
    let s = pl(out(1).map(S), 'fa a', true) + pl(out(0).map(S), 'x ds', true);
    s += bone2(S([-2.1, 0]), S([0, 0]), 'h') + bone2(S([0, 0]), S([2.1 * Math.cos(a), 2.1 * Math.sin(a)]), 'h');
    return s + tx([156, 84], '+ fix', 'ta', 'end') + tx([156, 96], 'skin only', 'tx sm', 'end');
  };

  // ---- rotation (added)
  F['Slerp'] = () => {
    const c = [80, 96], r = 78, a0 = 0.32 * Math.PI, a1 = 0.68 * Math.PI, p0 = polar(c, r, a1), p1 = polar(c, r, a0);
    let s = arc(c, r, a0 - 0.08, a1 + 0.08, 'l') + pl([p0, p1], 'm ds');
    for (let i = 0; i <= 6; i++) {
      const t = i / 6, q = lerp2(p0, p1, t), d = Math.hypot(q[0] - c[0], q[1] - c[1]);
      const n = [c[0] + ((q[0] - c[0]) / d) * r, c[1] + ((q[1] - c[1]) / d) * r];
      s += dot(q, 1.5, 'fm') + dot(polar(c, r, a1 + (a0 - a1) * t), 2.6) + (i % 3 === 0 ? '' : pl([q, n], 'm w0'));
    }
    s += pl([c, p0], 'l w0') + pl([c, p1], 'l w0') + arc(c, 16, a0, a1, 'm');
    return s + tx(add2(p0, [-4, -7]), 'q₀', 'th', 'end') + tx(add2(p1, [4, -7]), 'q₁', 'th', 'start') + tx([80, 74], 'Ω', 'tm') + tx([80, 12], 'equal angles', 'ta sm');
  };

  // ---- blender
  F['Editor / area'] = () => {
    let s = rect(4, 6, 152, 88, 'fb', 3) + rect(4, 6, 152, 88, 'l', 3);
    const area = (x, y, w, h, hot) => rect(x, y, w, h, 'fl', 2) + rect(x, y, w, 6, 'fm', 1.5) + (hot ? rect(x, y, w, h, 'a', 2) : '');
    s += area(7, 9, 104, 62, true) + area(114, 9, 39, 30) + area(114, 42, 39, 49) + area(7, 74, 104, 17);
    s += grid2(14, 30, 104, 66, 9, 'l w0');
    const P = cam({ s: 9, cx: 58, cy: 46 });
    s += solid(P, CUBE, { cls: 'fb h' });
    for (let i = 0; i < 4; i++) s += rect(118, 19 + i * 5, 24 - i * 3, 2, 'fm');
    for (let i = 0; i < 6; i++) s += rect(118, 53 + i * 6, 31, 3, 'fm');
    for (let i = 0; i < 9; i++) s += pl([[16 + i * 11, 83], [16 + i * 11, 88]], 'm w0');
    s += rect(9, 10, 8, 4, 'fA', 1) + pl([[46, 82], [46, 90]], 'a');
    return s;
  };
  F['Data-block / users'] = () => {
    const chip = (x, y, w, label, cls) => rect(x, y, w, 15, 'fl', 3) + rect(x, y, w, 15, cls, 3) + tx([x + w / 2, y + 10.5], label, 'th sm');
    let s = chip(6, 14, 40, 'Cube', 'h') + chip(6, 64, 40, 'Cube.001', 'h') + chip(64, 39, 40, 'Mesh', 'a') + chip(118, 39, 36, 'Mat', 'v');
    s += arrow([46, 22], [64, 42], 'm', 4) + arrow([46, 71], [64, 51], 'm', 4) + arrow([104, 46.5], [118, 46.5], 'm', 4);
    return s + tx([84, 32], '2 users', 'ta sm') + tx([136, 33], '1', 'sm');
  };
  F['Linked duplicate (Alt+D)'] = () => {
    const pulled = (p) => (p[0] > 0.5 && p[1] < -0.5 && p[2] > 0.5 ? [p[0] + 0.6, p[1] - 0.4, p[2] + 0.7] : p);
    const P1 = cam({ s: 15, cx: 38, cy: 52 }), P2 = cam({ s: 15, cx: 112, cy: 52 });
    let s = solid(P1, CUBE, { xf: pulled, cls: 'fb h' }) + solid(P2, CUBE, { xf: pulled, cls: 'fb h' });
    const v = pulled([1, -1, 1]);
    s += dot(P1(v), 2.6) + dot(P2(v), 2.6);
    s += rect(62, 84, 36, 12, 'fl', 3) + rect(62, 84, 36, 12, 'a', 3) + tx([80, 92.5], 'Mesh', 'th sm');
    s += pl([[40, 72], [66, 84]], 'a ds') + pl([[110, 72], [94, 84]], 'a ds');
    return s;
  };
  F['Fake user / orphan data'] = () => {
    const row = (y, name, n, cls) => rect(6, y, 148, 18, 'fl', 3) + rect(13, y + 5, 8, 8, cls === 'a' ? 'fA' : 'fm', 4) + tx([28, y + 12.5], name, 'th sm', 'start') + tx([118, y + 12.5], n, cls === 'a' ? 'ta sm' : 'sm', 'end');
    let s = row(12, 'Mat_Wood', 'F 1', 'a') + row(40, 'Mat_Old', '0', 'm') + row(68, 'Mesh.004', '0', 'm');
    // shield = fake user
    s += pl([[132, 15], [142, 15], [142, 22], [137, 27], [132, 22]], 'a', true);
    // bin on the orphans
    [44, 72].forEach((y) => (s += rect(133, y + 1, 9, 11, 'x', 1) + pl([[131, y + 1], [144, y + 1]], 'x')));
    return s;
  };
  F['3D cursor'] = () => {
    let s = grid2(10, 10, 150, 90, 14, 'l w0');
    const c = [70, 52];
    for (let i = 0; i < 12; i++) s += arc(c, 11, (i * Math.PI) / 6, ((i + 1) * Math.PI) / 6, i % 2 ? 'h w2' : 'x w2');
    s += pl([[c[0] - 18, c[1]], [c[0] - 6, c[1]]], 'h') + pl([[c[0] + 6, c[1]], [c[0] + 18, c[1]]], 'h') + pl([[c[0], c[1] - 18], [c[0], c[1] - 6]], 'h') + pl([[c[0], c[1] + 6], [c[0], c[1] + 18]], 'h');
    const P = cam({ s: 9, cx: 122, cy: 40 });
    s += solid(P, CUBE, { cls: 'fa a' }) + pl([[c[0] + 14, c[1] - 6], [108, 46]], 'm ds');
    return s + tx([120, 76], 'Shift+A adds here', 'ta sm');
  };
  F['Transform orientation'] = () => {
    const P = cam({ s: 17, cx: 84, cy: 54 }), R = (p) => rotZ([p[0], p[1] * Math.cos(0.5) - p[2] * Math.sin(0.5), p[1] * Math.sin(0.5) + p[2] * Math.cos(0.5)], 0.7);
    let s = solid(P, CUBE, { xf: R, cls: 'fb m' });
    const O = [0, 0, 0];
    s += arrow(P(O), P(R([2.1, 0, 0])), 'x w2', 5) + arrow(P(O), P(R([0, 2.1, 0])), 'y w2', 5) + arrow(P(O), P(R([0, 0, 2.1])), 'z w2', 5);
    const Q = cam({ s: 12, cx: 24, cy: 80 });
    s += arrow(Q(O), Q([1.6, 0, 0]), 'x', 4) + arrow(Q(O), Q([0, 1.6, 0]), 'y', 4) + arrow(Q(O), Q([0, 0, 1.6]), 'z', 4);
    return s + tx([24, 96], 'Global', 'sm') + tx([148, 16], 'Local', 'ta', 'end');
  };
  F['Collection'] = () => {
    let s = '';
    const item = (lvl, y, name, coll, eye = true) => {
      const x = 10 + lvl * 14;
      let o = coll ? rect(x, y - 6, 9, 8, 'fh', 1.5) : dot([x + 4.5, y - 2], 3, 'fm');
      o += tx([x + 14, y + 0.5], name, coll ? 'th sm' : 'sm', 'start');
      if (eye) o += ell([146, y - 2], 4.5, 2.6, eye === 'off' ? 'm' : 'h') + (eye === 'off' ? pl([[141, y + 1], [151, y - 5]], 'm') : dot([146, y - 2], 1.2, 'fh'));
      return o;
    };
    s += item(0, 14, 'Scene Collection', true, false);
    s += item(1, 30, 'Props', true) + item(2, 44, 'Chair', false) + item(2, 58, 'Table', false);
    s += item(1, 74, 'Lights', true, 'off') + item(2, 88, 'Key', false, 'off');
    s += pl([[14, 18], [14, 74]], 'l w0') + pl([[28, 34], [28, 58]], 'l w0') + pl([[28, 78], [28, 88]], 'l w0');
    return s + rect(20, 22, 90, 42, 'a', 3);
  };

  // ---- editmode
  F['Extrude / Inset'] = () => {
    const P = cam({ s: 14, cx: 40, cy: 62 });
    let s = solid(P, Mesh.box(0, 0, 0, 1, 1, 0.4), { cls: 'fb m' }) + solid(P, Mesh.box(0, 0, 1.05, 1, 1, 0.65), { cls: 'fa a' });
    s += arrow(P([0, 0, 0.5]), P([0, 0, 2.1]), 'a', 4);
    const Q = cam({ s: 14, cx: 118, cy: 62 });
    s += solid(Q, Mesh.box(0, 0, 0, 1, 1, 0.4), { cls: 'fb h' });
    const top = [[-1, -1], [1, -1], [1, 1], [-1, 1]], inn = top.map((p) => [p[0] * 0.55, p[1] * 0.55]);
    s += Q.l3(inn.map((p) => [...p, 0.4]), 'a', true) + top.map((p, i) => Q.l3([[...p, 0.4], [...inn[i], 0.4]], 'a w0')).join('');
    return s + tx([40, 96], 'E', 'ta') + tx([118, 96], 'I', 'ta');
  };
  F['Proportional editing / falloff'] = () => {
    const xs = Array.from({ length: 15 }, (_, i) => 12 + i * 10), c = 82, R = 44;
    const y = (x) => { const d = Math.abs(x - c) / R; return 74 - (d < 1 ? 36 * (1 - d * d) ** 2 : 0); };
    let s = pl([[10, 74], [150, 74]], 'l ds') + ell([c, 74], R, 9, 'a ds');
    s += pl(xs.map((x) => [x, y(x)]), 'h');
    xs.forEach((x) => (s += dot([x, y(x)], x === c ? 3 : 1.8, x === c ? 'fA' : Math.abs(x - c) < R ? 'fh' : 'fm')));
    s += arrow([c, 66], [c, 42], 'a', 4);
    return s + tx([c + R + 2, 92], 'radius', 'ta sm', 'end') + tx([150, 16], 'O', 'ta', 'end');
  };
  F['Face orientation'] = () => {
    const P = cam({ s: 22, cx: 78, cy: 54 });
    const blue = 'rgba(70,110,230,0.75)', red = 'rgba(220,60,60,0.8)';
    let s = solid(P, CUBE, { fill: (n, i) => (V3.dot(n, [1, 0, 0]) > 0.9 ? red : blue), stroke: '#0c0d10', sw: 0.8 });
    s += arrow(P([0, -1, 0]), P([0, -2.1, 0]), 'h', 4) + arrow(P([1, 0, 0]), P([0.15, 0, 0]), 'h ds', 4);
    return s + tx([150, 92], 'flipped', 'tx sm', 'end') + tx([12, 92], 'outside', 'sm', 'start');
  };
  F['Smooth by angle / split normals'] = () => {
    // profile: a rounded quarter on the left joined to a flat top with a sharp corner on the right
    const pts = [];
    for (let i = 0; i <= 5; i++) { const a = Math.PI - (i / 5) * (Math.PI / 2); pts.push([60 + 40 * Math.cos(a), 84 - 40 * Math.sin(a)]); }
    pts.push([130, 44], [130, 88]);
    let s = pl(pts, 'h') + pts.map((p) => dot(p, 1.8, 'fh')).join('');
    for (let i = 0; i <= 5; i++) { const a = Math.PI - (i / 5) * (Math.PI / 2); s += arrow(pts[i], polar(pts[i], 16, a), 'z', 3); }
    const k = pts[6];
    s += arrow(k, [k[0], k[1] - 17], 'a', 3.5) + arrow(k, [k[0] + 17, k[1]], 'a', 3.5);
    return s + tx([96, 30], 'smooth', 'sm') + tx([124, 62], 'split', 'ta sm', 'end') + tx([150, 14], '> 30°', 'ta sm', 'end');
  };
  F['Manifold / non-manifold'] = () => {
    const P = cam({ s: 15, cx: 38, cy: 52 }), Q = cam({ s: 15, cx: 116, cy: 54 });
    let s = solid(P, CUBE, { cls: 'fb h' });
    // open box with a fin: boundary edges and an edge used by three faces
    s += solid(Q, { v: CUBE.v, f: CUBE.f.filter((f) => !f.every((k) => CUBE.v[k][2] > 0.5)) }, { cls: 'fb h', cull: false });
    s += Q.l3([[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], 'x w2', true);
    s += Q.l3([[1, -1, 1], [1, -1, -1], [2, -1.6, -1], [2, -1.6, 1]], 'v', true);
    return s + tx([38, 96], 'manifold', 'sm') + tx([118, 96], 'holes · fins', 'tx sm');
  };
  F['Merge by distance (doubles)'] = () => {
    let s = '';
    const L = [[14, 20], [14, 50], [14, 80]], M = [[44, 20], [44, 50], [44, 80]], R = [[74, 20], [74, 50], [74, 80]];
    s += pl(L, 'h') + pl(M, 'h') + [0, 1, 2].map((i) => pl([L[i], M[i]], 'h')).join('');
    const M2 = M.map((p) => [p[0] + 4, p[1] + 2]);
    s += pl(M2, 'm') + pl(R, 'h') + [0, 1, 2].map((i) => pl([M2[i], R[i]], 'h')).join('');
    M.forEach((p, i) => (s += circ(p, 7, 'a ds') + dot(p, 2) + dot(M2[i], 2, 'fh')));
    s += arrow([88, 50], [104, 50], 'm', 4);
    const X = [[110, 20], [110, 50], [110, 80]], Y = [[130, 20], [130, 50], [130, 80]], Z = [[150, 20], [150, 50], [150, 80]];
    s += pl(X, 'h') + pl(Y, 'h') + pl(Z, 'h') + [0, 1, 2].map((i) => pl([X[i], Y[i]], 'h') + pl([Y[i], Z[i]], 'h')).join('');
    return s + Y.map((p) => dot(p, 2.4)).join('') + tx([44, 97], '6 verts', 'sm') + tx([130, 97], '3', 'ta sm');
  };

  // ---- surfaces
  const lobe = (c, dir, len, width, n = 40) => {
    // a polar lobe around direction dir (radians, screen), like a BRDF plot
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const a = -Math.PI / 2 + (Math.PI * i) / n, r = len * Math.max(0, Math.cos(a)) ** width;
      pts.push(polar(c, r, dir + a));
    }
    return pts;
  };
  F['BSDF / BRDF'] = () => {
    const c = [80, 56];
    let s = rect(10, 56, 140, 40, 'fl') + pl([[10, 56], [150, 56]], 'h');
    s += pl(lobe(c, Math.PI / 2, 22, 1), 'm', true) + pl(lobe(c, Math.PI / 4, 40, 14), 'fa a', true);
    s += pl(lobe(c, -Math.PI / 2 - 0.35, 26, 10), 'v ds', true);
    s += arrow(polar(c, 52, (3 * Math.PI) / 4), polar(c, 6, (3 * Math.PI) / 4), 'y w2', 5);
    return s + tx(polar(c, 50, (3 * Math.PI) / 4 + 0.2), 'ωᵢ', 'ty') + tx(add2(polar(c, 44, Math.PI / 4), [6, 0]), 'ωₒ', 'ta', 'start') + tx([150, 92], 'BTDF', 'sm', 'end') + tx([14, 92], 'f(ωᵢ, ωₒ)', 'th sm', 'start');
  };
  F['Microfacet / GGX'] = () => {
    const r = rng(7), pts = [];
    let x = 8, y = 66;
    while (x < 152) { pts.push([x, y]); x += 7 + r() * 6; y = 66 + (r() - 0.5) * 14; }
    let s = pl([[8, 66], [152, 66]], 'm ds') + pl(pts, 'h');
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], m = lerp2(a, b, 0.5), d = [b[0] - a[0], b[1] - a[1]], L = Math.hypot(...d);
      if (i % 2 === 0) s += arrow(m, [m[0] + (d[1] / L) * 12, m[1] - (d[0] / L) * 12], 'z', 2.5);
    }
    s += arrow([80, 82], [80, 30], 'a w2', 5);
    return s + tx([86, 28], 'n', 'ta', 'start') + tx([152, 94], 'roughness = spread of m', 'sm', 'end') + tx([12, 24], 'm', 'tz', 'start');
  };
  F['IOR / F₀'] = () => {
    const X = (a) => 20 + (a / 90) * 128, Y = (f) => 86 - f * 72;
    const F0 = 0.04, fr = (a) => F0 + (1 - F0) * (1 - Math.cos(a * D2R)) ** 5;
    let s = axes(20, 12, 150, 86);
    s += pl(Array.from({ length: 46 }, (_, i) => [X(i * 2), Y(fr(i * 2))]), 'a w2');
    const fm = (a) => 0.9 + 0.1 * (1 - Math.cos(a * D2R)) ** 5;
    s += pl(Array.from({ length: 46 }, (_, i) => [X(i * 2), Y(fm(i * 2))]), 'v');
    s += dot([X(0), Y(F0)], 2.5) + dot([X(0), Y(0.9)], 2.5, 'fh');
    return s + tx([26, Y(F0) - 5], 'F₀ = 0.04 (IOR 1.5)', 'ta sm', 'start') + tx([26, Y(0.9) + 11], 'metal', 'sm', 'start') + tx([150, 96], 'angle → 90°', 'sm', 'end');
  };
  F['Dielectric / metal'] = () => {
    const P1 = cam({ s: 27, cx: 42, cy: 50 }), P2 = cam({ s: 27, cx: 118, cy: 50 });
    const diel = lit(P1, [80, 130, 230], { spec: 1, sh: 60, amb: 0.2 });
    const metal = (n) => {
      const H = V3.norm(V3.sub(LIGHT, P2.fwd)), d = Math.max(0, V3.dot(n, LIGHT));
      const k = Math.pow(Math.max(0, V3.dot(n, H)), 8);
      return rgb(mix(mix(BG, [120, 80, 30], 0.3 + 0.2 * d), [255, 190, 90], Math.min(1, k * 1.3)));
    };
    return solid(P1, sph36, { fill: diel }) + solid(P2, sph36, { fill: metal }) + tx([42, 96], 'dielectric', 'sm') + tx([118, 96], 'metal', 'ta sm');
  };
  F['Energy conservation'] = () => {
    let s = rect(14, 40, 132, 16, 'fl', 2);
    const parts = [[0.04, 'fh', 'spec'], [0.7, 'fA', 'diffuse'], [0.26, 'fm', 'absorbed']];
    let x = 14;
    parts.forEach(([f, cls, name], i) => {
      s += rect(x, 40, 132 * f, 16, cls, 0) + tx([x + (132 * f) / 2 + (i === 0 ? -4 : 0), i === 0 ? 34 : 68], name, i === 1 ? 'ta sm' : 'sm', i === 0 ? 'start' : 'middle');
      x += 132 * f;
    });
    s += rect(14, 40, 132, 16, 'h', 2) + arrow([14, 18], [146, 18], 'y', 4);
    return s + tx([80, 14], '100% in', 'ty sm') + tx([80, 90], 'out ≤ in', 'th');
  };
  F['Coat / sheen / anisotropy'] = () => {
    let s = '';
    const c1 = [28, 50], c2 = [80, 50], c3 = [132, 50];
    s += circ(c1, 19, 'fl') + circ(c1, 19, 'h') + circ(c1, 23, 'z') + ell([c1[0] - 8, c1[1] - 11], 4, 2.2, 'fh');
    s += circ(c2, 20, 'fl');
    for (let i = 0; i < 28; i++) { const a = (i / 28) * 2 * Math.PI; s += pl([polar(c2, 20, a), polar(c2, 24, a + 0.1)], 'v w0'); }
    s += circ(c2, 20, 'v');
    s += circ(c3, 20, 'fl') + circ(c3, 20, 'h') + ell([c3[0] - 2, c3[1] - 4], 15, 2.6, 'fh');
    return s + tx([28, 90], 'coat', 'sm') + tx([80, 90], 'sheen', 'sm') + tx([132, 90], 'anisotropic', 'sm');
  };

  // ---- textures
  F['Texel'] = () => {
    const pal = [[200, 120, 60], [230, 170, 90], [90, 120, 170], [60, 80, 120], [170, 190, 120]];
    const r = rng(3);
    let s = cells(10, 8, 9, 5, 15, 14, 1.2, () => rgb(mix(BG, pal[Math.floor(r() * 5)], 0.85)));
    s += rect(10 + 5 * 15 - 1, 8 + 2 * 14 - 1, 16, 16, 'a w2');
    return s + tx([152, 96], '1 texel = 1 stored colour', 'ta sm', 'end');
  };
  F['Closest / Linear / Cubic'] = () => {
    const v = [0.2, 0.8, 0.5, 0.9, 0.3, 0.6], X = (i) => 18 + i * 25, Y = (t) => 84 - t * 64;
    let s = '';
    const step = [];
    v.forEach((t, i) => step.push([X(i) - 12.5, Y(t)], [X(i) + 12.5, Y(t)]));
    s += pl(step, 'm');
    s += pl(v.map((t, i) => [X(i), Y(t)]), 'h');
    const cr = [];
    for (let i = 0; i < v.length - 1; i++) for (let k = 0; k < 10; k++) {
      const t = k / 10, p0 = v[Math.max(0, i - 1)], p1 = v[i], p2 = v[i + 1], p3 = v[Math.min(v.length - 1, i + 2)];
      const y = 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3);
      cr.push([X(i) + t * 25, Y(y)]);
    }
    cr.push([X(v.length - 1), Y(v[v.length - 1])]);
    s += pl(cr, 'a w2') + v.map((t, i) => dot([X(i), Y(t)], 2.4, 'fh')).join('');
    return s + tx([6, 96], 'closest', 'sm', 'start') + tx([72, 96], 'linear', 'th sm') + tx([154, 96], 'cubic', 'ta sm', 'end');
  };
  F['Extension (Repeat / Extend / Clip / Mirror)'] = () => {
    let s = '';
    const rows = [['Repeat', (u) => u - Math.floor(u)], ['Extend', (u) => clamp(u, 0, 1)], ['Clip', (u) => (u < 0 || u > 1 ? null : u)], ['Mirror', (u) => { const f = u - 2 * Math.floor(u / 2); return f > 1 ? 2 - f : f; }]];
    const X = (u) => 86 + u * 26;
    rows.forEach(([name, fn], i) => {
      const y0 = 8 + i * 22, Y = (t) => y0 + 16 - t * 14, pts = [];
      let seg = '';
      for (let k = 0; k <= 60; k++) {
        const u = -1.4 + (k / 60) * 3.4, t = fn(u);
        if (t == null) { if (pts.length) seg += pl(pts.splice(0), 'a'); continue; }
        if (pts.length && Math.abs(t - fn(-1.4 + ((k - 1) / 60) * 3.4)) > 0.5) seg += pl(pts.splice(0), 'a');
        pts.push([X(u), Y(t)]);
      }
      if (pts.length) seg += pl(pts, 'a');
      s += rect(X(0), y0, 26, 18, 'fl') + seg + tx([4, y0 + 12], name, 'sm', 'start');
    });
    return s + pl([[X(0), 4], [X(0), 96]], 'm ds') + pl([[X(1), 4], [X(1), 96]], 'm ds');
  };
  F['Mipmap / LOD'] = () => {
    let s = '', x = 6;
    [64, 32, 16, 8, 4, 2].forEach((w, l) => {
      const n = Math.max(1, 8 >> l), cw = w / n;
      s += cells(x, 90 - w, n, n, cw, cw, 0, (u, v, i, j) => ((i + j) % 2 ? '#3a3f48' : l === 0 ? '#d9dde2' : rgb(mix([217, 221, 226], [100, 106, 116], l / 4))));
      if (n === 1) s += rect(x, 90 - w, w, w, '', 0, { fill: '#8a9099' });
      s += rect(x, 90 - w, w, w, l === 2 ? 'a' : 'm');
      x += w + 4;
    });
    return s + tx([80, 14], 'each level ½ size', 'sm', 'start') + tx([128, 62], 'LOD 2', 'ta sm');
  };
  F['Moiré / texture aliasing'] = () => {
    let s = '';
    for (let r = 3; r < 120; r += 3.2) s += circ([58, 50], r, 'h w0') + circ([102, 50], r, 'a w0');
    return s;
  };
  F['Anisotropic filtering'] = () => {
    const P = (u, v) => { const z = 1 + v * 2.5; return [80 + (u * 70) / z, 96 - 80 * (1 - 1 / z) * 1.2]; };
    let s = '';
    for (let i = -6; i <= 6; i++) s += pl(Array.from({ length: 11 }, (_, k) => P(i * 0.25, k * 0.4)), 'l w0');
    for (let k = 0; k <= 10; k++) s += pl([P(-1.5, k * 0.4), P(1.5, k * 0.4)], 'l w0');
    const c = P(0.2, 1.4);
    s += ell(c, 4.5, 15, 'a') + [-2, -1, 0, 1, 2].map((k) => dot([c[0], c[1] + k * 6], 1.6)).join('');
    s += circ(c, 15, 'm ds');
    return s + tx([110, 22], 'footprint', 'ta sm', 'start') + tx([110, 32], 'N samples', 'sm', 'start');
  };
  F['Texel density'] = () => {
    const sq = (x, n, cls) => cells(x, 18, n, n, 56 / n, 56 / n, 0, (u, v, i, j) => ((i + j) % 2 ? '#3a3f48' : '#c9ced6')) + rect(x, 18, 56, 56, cls);
    return sq(12, 8, 'a') + sq(92, 3, 'm') + tx([40, 90], '1024 px/m', 'ta sm') + tx([120, 90], '256 px/m', 'sm');
  };

  // ---- sculpt
  const clay = (x) => 70 - 10 * Math.exp(-(((x - 60) / 22) ** 2)) - 6 * Math.sin(x / 13);
  F['Sculpt brush (Draw / Clay Strips / Smooth / Grab)'] = () => {
    const c = 86, R = 26, f = (x) => { const d = Math.abs(x - c) / R; return d < 1 ? 14 * (1 - d * d) ** 2 : 0; };
    const xs = Array.from({ length: 71 }, (_, i) => 10 + i * 2);
    let s = rect(10, 70, 140, 26, 'fl') + pl(xs.map((x) => [x, clay(x)]), 'm ds') + pl(xs.map((x) => [x, clay(x) - f(x)]), 'h w2');
    s += ell([c, clay(c) - f(c)], R, 6, 'a') + arrow([c, clay(c)], [c, clay(c) - f(c) - 10], 'a', 4);
    // falloff curve inset
    s += axes(14, 12, 54, 40) + pl(Array.from({ length: 21 }, (_, i) => { const t = i / 20; return [14 + t * 40, 40 - 26 * (1 - t * t) ** 2]; }), 'a');
    return s + tx([34, 50], 'falloff', 'sm') + tx([150, 16], 'radius · strength', 'ta sm', 'end');
  };
  F['Multiresolution (Multires)'] = () => {
    const base = [[10, 74], [50, 46], [100, 52], [150, 30]];
    const sub = (pts) => { const o = [pts[0]]; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; o.push(lerp2(a, b, 0.25), lerp2(a, b, 0.75)); } o.push(pts[pts.length - 1]); return o; };
    const l1 = sub(base), l2 = sub(l1), l3 = sub(l2);
    const det = l3.map((p, i) => [p[0], p[1] + Math.sin(i * 1.7) * 2.2 + 20]);
    let s = pl(base.map((p) => [p[0], p[1] - 6]), 'm') + base.map((p) => dot([p[0], p[1] - 6], 2, 'fm')).join('');
    s += pl(det, 'a') + det.map((p) => dot(p, 1, 'fA')).join('');
    s += arrow([138, 48], [138, 60], 'm', 3);
    return s + tx([12, 30], 'level 0: base cage', 'sm', 'start') + tx([150, 96], 'level 3: sculpted detail', 'ta sm', 'end');
  };
  F['Voxel remesh'] = () => {
    const inside = (x, y) => ((x - 64) / 44) ** 2 + ((y - 52) / 30) ** 2 < 1 || ((x - 116) / 20) ** 2 + ((y - 40) / 18) ** 2 < 1;
    let s = '';
    const g = 8;
    for (let y = 8; y < 96; y += g) for (let x = 8; x < 152; x += g) if (inside(x + g / 2, y + g / 2)) s += rect(x, y, g, g, 'fa');
    s += grid2(8, 8, 152, 96, g, 'l w0');
    const blob = [];
    for (let i = 0; i <= 60; i++) { const a = (i / 60) * 2 * Math.PI; blob.push([64 + 44 * Math.cos(a), 52 + 30 * Math.sin(a)]); }
    s += pl(blob, 'h') + ell([116, 40], 20, 18, 'h');
    return s + tx([150, 92], 'voxel size', 'ta sm', 'end');
  };
  F['Dynamic topology (Dyntopo)'] = () => {
    let s = '';
    const c = [96, 50], R = 30;
    const tri = (a, b, d, depth) => {
      const m = lerp2(lerp2(a, b, 0.5), d, 1 / 3), near = Math.hypot(m[0] - c[0], m[1] - c[1]) < R;
      if (depth > 0 && near) {
        const ab = lerp2(a, b, 0.5), bd = lerp2(b, d, 0.5), da = lerp2(d, a, 0.5);
        return tri(a, ab, da, depth - 1) + tri(ab, b, bd, depth - 1) + tri(da, bd, d, depth - 1) + tri(ab, bd, da, depth - 1);
      }
      return pl([a, b, d], near ? 'a w0' : 'h w0', true);
    };
    for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) {
      const x = 8 + i * 25, y = 10 + j * 28;
      s += tri([x, y], [x + 25, y], [x, y + 28], 2) + tri([x + 25, y], [x + 25, y + 28], [x, y + 28], 2);
    }
    return s + circ(c, R, 'a ds');
  };
  F['Cage / extrusion (baking)'] = () => {
    const xs = Array.from({ length: 71 }, (_, i) => 10 + i * 2);
    const hi = (x) => 60 - 22 * Math.exp(-(((x - 80) / 40) ** 2)) - 4 * Math.sin(x / 4) * Math.exp(-(((x - 70) / 25) ** 2)) + (Math.abs(x - 110) < 6 ? 5 : 0);
    const low = [[10, 60], [50, 46], [80, 38], [110, 46], [150, 60]];
    const cageOff = 12;
    let s = pl(xs.map((x) => [x, hi(x)]), 'h') + pl(low, 'z w2');
    s += pl(low.map((p) => [p[0], p[1] - cageOff]), 'a ds');
    [30, 62, 96, 128].forEach((x) => {
      const i = low.findIndex((p) => p[0] > x), a = low[i - 1], b = low[i], t = (x - a[0]) / (b[0] - a[0]), y = a[1] + (b[1] - a[1]) * t;
      s += arrow([x, y - cageOff], [x, hi(x)], 'a w0', 3);
    });
    return s + tx([12, 22], 'cage', 'ta sm', 'start') + tx([150, 92], 'high-poly', 'sm', 'end') + tx([12, 92], 'low-poly', 'tz sm', 'start');
  };
  F['Tangent space (TBN)'] = () => {
    const P = cam({ s: 20, cx: 74, cy: 60, pitch: 0.55 });
    const surf = (u, v) => [u, v, 0.35 * Math.sin(u * 1.4) * Math.cos(v * 1.1)];
    let s = '';
    for (let i = -2; i <= 2; i++) {
      s += P.l3(Array.from({ length: 21 }, (_, k) => surf(-2 + k * 0.2, i)), 'l w0');
      s += P.l3(Array.from({ length: 21 }, (_, k) => surf(i, -2 + k * 0.2)), 'l w0');
    }
    const u = 0.4, v = -0.2, p = surf(u, v), e = 0.01;
    const T = V3.norm(V3.sub(surf(u + e, v), p)), B = V3.norm(V3.sub(surf(u, v + e), p)), N = V3.norm(V3.cross(T, B));
    s += arrow(P(p), P(A3(p, S3(T, 1.6))), 'x w2', 4) + arrow(P(p), P(A3(p, S3(B, 1.6))), 'y w2', 4) + arrow(P(p), P(A3(p, S3(N, 1.6))), 'z w2', 4);
    return s + dot(P(p), 2.4, 'fh') + tx(add2(P(A3(p, S3(T, 1.9))), [3, 3]), 'T', 'tx', 'start') + tx(add2(P(A3(p, S3(B, 1.9))), [3, -2]), 'B', 'ty', 'start') + tx(add2(P(A3(p, S3(N, 1.9))), [0, -3]), 'N', 'tz');
  };
  F['OpenGL / DirectX normal map'] = () => {
    const bump = (u, v, flip) => {
      const x = (u - 0.5) * 2.4, y = (v - 0.5) * 2.4, g = Math.exp(-(x * x + y * y));
      const n = V3.norm([2 * x * g * 1.2, (flip ? -1 : 1) * -2 * y * g * 1.2, 1]);
      return rgb(n.map((c) => (c * 0.5 + 0.5) * 255));
    };
    let s = cells(14, 12, 20, 20, 2.7, 2.7, 0, (u, v) => bump(u, v, false)) + cells(92, 12, 20, 20, 2.7, 2.7, 0, (u, v) => bump(u, v, true));
    s += arrow([10, 66], [10, 14], 'y', 3.5) + arrow([150, 14], [150, 66], 'y', 3.5);
    return s + tx([41, 80], 'OpenGL (Y+)', 'th sm') + tx([119, 80], 'DirectX (Y−)', 'sm') + tx([80, 94], 'flip G to convert', 'ta sm');
  };

  // ---- timing
  F['Handle type (Auto Clamped / Auto / Vector / Aligned / Free)'] = () => {
    let s = '';
    const key = (c, h1, h2, cls) => pl([h1, c], 'm') + pl([c, h2], 'm') + dot(h1, 1.8, 'fh') + dot(h2, 1.8, 'fh') + diamond(c, 3.5, cls);
    // Auto Clamped: flat at the peak
    const bez = (p0, p1, p2, p3) => Array.from({ length: 21 }, (_, i) => { const t = i / 20, u = 1 - t; return [u ** 3 * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t ** 3 * p3[0], u ** 3 * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t ** 3 * p3[1]]; });
    s += pl(bez([6, 80], [16, 80], [18, 30], [30, 30]).concat(bez([30, 30], [42, 30], [44, 80], [54, 80])), 'a') + key([30, 30], [20, 30], [40, 30], 'fA');
    s += pl([[58, 80], [82, 30], [104, 80]], 'a') + key([82, 30], [74, 46.7], [89.3, 45], 'fA');
    s += pl(bez([108, 80], [118, 70], [118, 30], [132, 30]).concat(bez([132, 30], [146, 30], [140, 56], [154, 80])), 'a') + key([132, 30], [120, 36], [146, 20], 'fA');
    return s + tx([30, 94], 'Auto Clamped', 'sm') + tx([82, 94], 'Vector', 'sm') + tx([132, 94], 'Free', 'sm');
  };
  F['Overshoot'] = () => {
    const X = (t) => 12 + t * 136, Y = (v) => 88 - v * 58;
    const f = (t) => (t < 0.5 ? 0.5 - 0.5 * Math.cos(t * 2 * Math.PI) : 1 + (t < 0.85 ? 0.25 * Math.sin(((t - 0.5) / 0.35) * Math.PI) : 0));
    const pts = Array.from({ length: 61 }, (_, i) => [X(i / 60), Y(f(i / 60))]);
    let s = pl([[X(0), Y(1)], [X(1), Y(1)]], 'm ds');
    const over = pts.filter((p) => p[1] < Y(1) - 0.1);
    if (over.length) s += pl([[over[0][0], Y(1)], ...over, [over[over.length - 1][0], Y(1)]], 'fa', true);
    s += pl(pts, 'h w2') + diamond([X(0), Y(0)], 3.5, 'fh') + diamond([X(0.5), Y(1)], 3.5, 'fh') + diamond([X(0.85), Y(1)], 3.5, 'fh');
    return s + tx([X(0.67), Y(1.25) - 5], 'overshoot', 'ta sm') + tx([X(0.67), Y(1) + 13], 'equal keys', 'sm');
  };
  F['Timing / spacing'] = () => {
    let s = '';
    const row = (y, xs, cls, label) => {
      let o = pl([[10, y], [150, y]], 'l w0');
      xs.forEach((x, i) => (o += circ([x, y], 4, i === 0 || i === xs.length - 1 ? 'h' : cls) + pl([[x, y + 7], [x, y + 10]], 'm w0')));
      return o + tx([10, y - 9], label, 'sm', 'start');
    };
    const even = Array.from({ length: 9 }, (_, i) => 14 + i * 16.5);
    const ease = Array.from({ length: 9 }, (_, i) => { const t = i / 8; return 14 + (0.5 - 0.5 * Math.cos(t * Math.PI)) * 132; });
    s += row(30, even, 'm', 'even spacing') + row(74, ease, 'a', 'eased spacing (same timing)');
    return s;
  };
  F['Slow in / slow out'] = () => {
    const X = (t) => 16 + t * 128, Y = (v) => 86 - v * 70;
    const f = (t) => 0.5 - 0.5 * Math.cos(t * Math.PI);
    let s = axes(16, 12, 148, 86) + pl(Array.from({ length: 41 }, (_, i) => [X(i / 40), Y(f(i / 40))]), 'h');
    for (let i = 0; i <= 10; i++) { const t = i / 10; s += dot([X(t), Y(f(t))], 2.3) + pl([[16, Y(f(t))], [20, Y(f(t))]], 'a w0'); }
    return s + tx([24, 22], 'position', 'sm', 'start') + tx([148, 96], 'time →', 'sm', 'end') + tx([24, 97], 'slow out', 'ta sm', 'start') + tx([100, 18], 'slow in', 'ta sm', 'end');
  };
  F['F-curve modifier (Cycles / Noise / Stepped)'] = () => {
    const X = (t) => 10 + t * 140, Y = (v) => 48 - v * 30;
    const base = (t) => Math.sin(((t % 0.33) / 0.33) * Math.PI);
    let s = pl([[X(0.33), 10], [X(0.33), 92]], 'l ds');
    s += pl(Array.from({ length: 34 }, (_, i) => [X(i / 100), Y(base(i / 100))]), 'h w2');
    s += pl(Array.from({ length: 68 }, (_, i) => { const t = 0.33 + i / 100; return [X(t), Y(base(t))]; }), 'a ds');
    const st = [];
    for (let i = 0; i < 20; i++) { const t0 = i * 0.05, v = Math.sin(t0 * 7) * 0.4; st.push([X(t0), Y(v) + 30], [X(t0 + 0.05), Y(v) + 30]); }
    s += pl(st, 'v');
    return s + tx([X(0.16), 12], 'keys', 'sm') + tx([X(0.66), 12], 'Cycles', 'ta sm') + tx([150, 96], 'Stepped', 'sm', 'end');
  };
  F['Action'] = () => {
    let s = rect(6, 8, 148, 84, 'fl', 4) + rect(6, 8, 148, 16, 'fm', 4) + tx([12, 19], 'Action: Walk', 'th sm', 'start');
    const rows = [['Loc X', 'x'], ['Loc Y', 'y'], ['Rot Z', 'z'], ['Scale', 'A']];
    rows.forEach(([n, c], i) => {
      const y = 36 + i * 15;
      s += tx([12, y + 3], n, 'sm', 'start') + pl([[48, y], [150, y]], 'l w0');
      [0, 1, 2, 3, 4].forEach((k) => { if ((k + i) % 2 === 0 || k === 0 || k === 4) s += diamond([56 + k * 22, y], 3.2, 'f' + c); });
    });
    return s;
  };
  F['NLA strip / blending'] = () => {
    let s = '';
    s += rect(8, 60, 144, 24, 'fl', 2) + rect(10, 64, 136, 16, 'fm', 2) + tx([16, 75], 'Walk', 'th sm', 'start');
    s += rect(8, 22, 144, 30, 'fl', 2) + rect(56, 26, 80, 22, 'fa', 2) + rect(56, 26, 80, 22, 'a', 2) + tx([96, 40], 'Wave', 'ta sm');
    s += pl([[56, 46], [72, 30], [120, 30], [136, 46]], 'h');
    return s + tx([8, 15], 'replace / combine', 'sm', 'start') + tx([150, 96], 'influence ramps', 'sm', 'end');
  };

  // ---- realtime
  const sunIcon = (c, r = 6) => circ(c, r, 'y') + Array.from({ length: 8 }, (_, i) => pl([polar(c, r + 2.5, (i * Math.PI) / 4), polar(c, r + 6, (i * Math.PI) / 4)], 'y')).join('');
  F['Shadow map'] = () => {
    let s = rect(8, 78, 144, 18, 'fl') + pl([[8, 78], [152, 78]], 'h');
    s += sunIcon([22, 16]);
    // the depth texture, seen as a strip of cells facing the scene
    s += cells(36, 8, 8, 1, 6, 6, 0.8, (u) => (u > 0.35 && u < 0.62 ? '#ffa64d' : '#5a606b'));
    s += rect(78, 52, 20, 26, 'fb') + rect(78, 52, 20, 26, 'h');
    s += pl([[98, 78], [140, 78]], 'a', false, { 'stroke-width': 4 });
    const dir = [1, 0.95];
    [[60, 22], [74, 22], [86, 22]].forEach((p) => (s += pl([p, [p[0] + dir[0] * 46, p[1] + dir[1] * 46]], 'y w0 ds')));
    return s + tx([150, 14], 'depth map', 'sm', 'end') + tx([150, 72], 'shadow', 'ta sm', 'end');
  };
  F['Shadow acne / bias'] = () => {
    const surf = (x) => 70 - (x - 10) * 0.3;
    let s = pl([[10, surf(10)], [150, surf(150)]], 'h w2');
    const st = [];
    for (let x = 10; x < 150; x += 14) st.push([x, surf(x + 7)], [x + 14, surf(x + 7)]);
    s += pl(st, 'z');
    for (let x = 10; x < 150; x += 14) s += pl([[x + 7, surf(x + 7)], [x + 14, surf(x + 14)]], 'x w2');
    s += pl(st.map((p) => [p[0], p[1] + 12]), 'a ds');
    return s + tx([12, 24], 'stored depth (stairs)', 'tz sm', 'start') + tx([150, 34], 'with bias ↓', 'ta sm', 'end') + tx([12, 92], 'acne: surface shadows itself', 'tx sm', 'start');
  };
  F['Peter Panning'] = () => {
    let s = rect(8, 80, 144, 16, 'fl') + pl([[8, 80], [152, 80]], 'h') + sunIcon([20, 16]);
    s += rect(56, 46, 22, 34, 'fb') + rect(56, 46, 22, 34, 'h');
    s += rect(92, 80, 44, 6, 'fm');
    s += pl([[78, 83], [92, 83]], 'x w2') + tx([85, 94], 'gap', 'tx sm');
    return s + tx([150, 40], 'too much bias:', 'sm', 'end') + tx([150, 52], 'shadow detaches', 'ta sm', 'end');
  };
  F['Ambient occlusion (AO / SSAO)'] = () => {
    let s = '';
    // corner: floor + wall, darkening towards the corner
    for (let i = 0; i < 14; i++) s += rect(30 + i * 9, 76, 9, 18, '', 0, { fill: rgb(mix(BG, GRY, 0.18 + 0.5 * Math.min(1, i / 9))) });
    for (let i = 0; i < 8; i++) s += rect(8, 76 - (i + 1) * 9, 22, 9, '', 0, { fill: rgb(mix(BG, GRY, 0.14 + 0.45 * Math.min(1, i / 6))) });
    s += pl([[30, 6], [30, 76], [152, 76]], 'h');
    const p = [52, 76];
    s += arc(p, 22, 0, Math.PI, 'm ds');
    [0.3, 0.8, 1.3, 1.9, 2.5, 2.85].forEach((a) => {
      const blocked = a > 2.2;
      const end = blocked ? [30, p[1] - Math.tan(Math.PI - a) * 22] : polar(p, 22, a);
      s += pl([p, end], blocked ? 'x' : 'a') + dot(end, 1.6, blocked ? 'fx' : 'fA');
    });
    return s + tx([150, 20], '4 of 6 rays free', 'sm', 'end') + tx([150, 32], '→ 67% lit', 'ta sm', 'end');
  };
  F['Screen-space reflections (SSR)'] = () => {
    let s = rect(14, 8, 100, 84, 'l', 2) + pl([[14, 62], [114, 62]], 'h');
    s += rect(70, 30, 14, 32, 'fl') + rect(70, 30, 14, 32, 'h');
    s += rect(126, 22, 22, 40, 'fl') + rect(126, 22, 22, 40, 'm ds');
    const p = [40, 62];
    s += arrow([22, 30], p, 'y', 3.5);
    for (let i = 1; i <= 6; i++) s += dot([p[0] + i * 6.5, p[1] - i * 4.5], 1.5);
    s += pl([p, [80, 34]], 'a w0') + pl([[44, 62], [124, 6]], 'x ds');
    return s + tx([64, 100 - 2], 'screen', 'sm') + tx([137, 74], 'off', 'tx sm') + tx([137, 84], 'screen', 'tx sm');
  };
  F['Reflection probe / cube map'] = () => {
    const c = 15, x0 = 8, y0 = 28, cellsAt = [[1, 0], [0, 1], [1, 1], [2, 1], [3, 1], [1, 2]];
    const fill = ['#6fa8ff', '#5a606b', '#8a9099', '#5a606b', '#6b7280', '#3a3f48'];
    let s = '';
    cellsAt.forEach(([i, j], k) => (s += rect(x0 + i * c, y0 + j * c - 14, c, c, '', 0, { fill: fill[k] }) + rect(x0 + i * c, y0 + j * c - 14, c, c, 'h w0')));
    const P = cam({ s: 22, cx: 118, cy: 52 });
    s += solid(P, sph20, { fill: (n) => rgb(n[2] > 0.3 ? mix([111, 168, 255], WHT, n[2] - 0.3) : n[2] > -0.1 ? [130, 135, 145] : [60, 64, 72]) });
    s += arrow([72, 44], [90, 48], 'm', 4);
    return s + tx([38, 84], '6 views', 'sm') + tx([118, 94], 'probe', 'ta sm');
  };
  F['Irradiance volume'] = () => {
    const P = cam({ s: 15, cx: 82, cy: 58 });
    let s = P.l3([[-2, -2, 0], [2, -2, 0], [2, 2, 0], [-2, 2, 0]], 'l', true) + P.l3([[-2, 2, 0], [-2, 2, 2.4], [2, 2, 2.4], [2, 2, 0]], 'l');
    s += P.l3([[-2, 2, 0], [-2, -2, 0], [-2, -2, 2.4], [-2, 2, 2.4]], 'x', true);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 2; k++) {
      const p = [-1.3 + i * 1.3, -1.3 + j * 1.3, 0.6 + k * 1.2];
      const red = Math.max(0, 1 - (p[0] + 2) / 2.6);
      s += circ(P(p), 3, '') .replace('class=""', `fill="${rgb(mix([200, 205, 212], [235, 80, 70], red * 0.8))}"`);
    }
    return s + tx([150, 94], 'baked probes', 'sm', 'end') + tx([12, 94], 'red wall bleeds', 'tx sm', 'start');
  };

  // ---- export
  F['Up axis / handedness'] = () => {
    const tri = (c, X, Y, Z, lx, ly, lz) => arrow(c, add2(c, X), 'x w2', 4) + arrow(c, add2(c, Y), 'y w2', 4) + arrow(c, add2(c, Z), 'z w2', 4) + tx(add2(c, [X[0] * 1.25, X[1] * 1.25 + 3]), lx, 'tx sm') + tx(add2(c, [Y[0] * 1.25 + 2, Y[1] * 1.25 + 3]), ly, 'ty sm') + tx(add2(c, [Z[0] * 1.25, Z[1] * 1.25]), lz, 'tz sm');
    let s = tri([34, 64], [26, 8], [16, -12], [0, -36], 'X', 'Y', 'Z ↑');
    s += tri([116, 64], [26, 8], [0, -36], [-18, 12], 'X', 'Y ↑', 'Z');
    return s + tx([34, 94], 'Blender Z-up', 'sm') + tx([118, 94], 'glTF Y-up', 'ta sm');
  };
  F['glTF / FBX / USD'] = () => {
    const file = (x, ext, cls) => pl([[x, 16], [x + 26, 16], [x + 36, 26], [x + 36, 72], [x, 72]], 'fl', true) + pl([[x, 16], [x + 26, 16], [x + 36, 26], [x + 36, 72], [x, 72]], cls, true) + pl([[x + 26, 16], [x + 26, 26], [x + 36, 26]], cls) + tx([x + 18, 54], ext, cls === 'a' ? 'ta' : 'th');
    return file(10, '.glb', 'a') + file(62, '.fbx', 'h') + file(114, '.usd', 'h') + tx([28, 90], 'web', 'sm') + tx([80, 90], 'engines', 'sm') + tx([132, 90], 'pipelines', 'sm');
  };
  F['LOD (level of detail)'] = () => {
    const P1 = cam({ s: 20, cx: 28, cy: 46 }), P2 = cam({ s: 15, cx: 82, cy: 50 }), P3 = cam({ s: 10, cx: 130, cy: 54 });
    let s = wire(P1, sph20, 'h w0') + wire(P2, SPH(10, 6), 'h w0') + wire(P3, SPH(6, 3), 'a');
    return s + tx([28, 86], '760 tris', 'sm') + tx([82, 86], '100', 'sm') + tx([130, 86], '30', 'ta sm') + arrow([10, 96], [150, 96], 'm', 3);
  };
  F['Draw call'] = () => {
    let s = rect(8, 26, 36, 46, 'fl', 3) + rect(8, 26, 36, 46, 'h', 3) + tx([26, 53], 'CPU', 'th');
    s += rect(116, 26, 36, 46, 'fl', 3) + rect(116, 26, 36, 46, 'a', 3) + tx([134, 53], 'GPU', 'ta');
    for (let i = 0; i < 5; i++) s += arrow([48, 32 + i * 9], [112, 32 + i * 9], 'm', 3.5);
    return s + tx([80, 18], 'one call per mesh × material', 'sm') + tx([80, 90], 'many small calls = slow', 'tx sm');
  };
  F['Texture atlas'] = () => {
    const R = [[10, 10, 46, 46, '#c07a45'], [58, 10, 30, 22, '#6fa8ff'], [58, 34, 30, 22, '#7fbf6a'], [90, 10, 60, 30, '#b9a2ff'], [10, 58, 34, 32, '#e3c56a'], [46, 58, 42, 32, '#8a9099'], [90, 42, 28, 48, '#d96b5f'], [120, 42, 30, 22, '#5fc0b8'], [120, 66, 30, 24, '#c9ced6']];
    let s = '';
    R.forEach(([x, y, w, h, c]) => (s += rect(x, y, w, h, '', 1.5, { fill: rgb(mix(BG, c.match(/\w\w/g).map((v) => parseInt(v, 16)), 0.8)) })));
    return s + rect(8, 8, 144, 84, 'a', 2);
  };
  F['GPU instancing'] = () => {
    const tree = (x, y, k, cls) => pl([[x, y], [x - 6 * k, y + 14 * k], [x + 6 * k, y + 14 * k]], cls, true) + pl([[x, y + 14 * k], [x, y + 18 * k]], cls);
    let s = tree(20, 30, 1.6, 'a') + tx([20, 74], '1 mesh', 'ta sm');
    for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) s += tree(60 + i * 16 + (j % 2) * 6, 12 + j * 20, 0.75, 'h w0');
    return s + arrow([34, 50], [52, 50], 'm', 4) + tx([150, 98], '1 draw call', 'sm', 'end');
  };

  // ---- lighting / render (World and light paths)
  F['Equirectangular map'] = () => {
    let s = circ([28, 50], 22, 'h') + ell([28, 50], 22, 6, 'm') + ell([28, 50], 8, 22, 'm') + ell([28, 39], 18.5, 4, 'm w0') + ell([28, 61], 18.5, 4, 'm w0');
    s += arrow([54, 50], [66, 50], 'm', 4);
    s += rect(70, 22, 84, 42, 'fl') + grid2(70, 22, 154, 64, 10.5, 'l w0') + rect(70, 22, 84, 42, 'h') + pl([[70, 43], [154, 43]], 'a w0');
    [[86, 43, 5, 5], [86, 30, 7.5, 5], [86, 24.5, 15, 3]].forEach(([x, y, rx, ry]) => (s += ell([x, y], rx, ry, 'y')));
    return s + tx([112, 76], '360° × 180°', 'sm') + tx([112, 88], 'u: compass  v: height', 'ta sm');
  };
  F['Light path / bounce types'] = () => {
    let s = rect(8, 78, 144, 18, 'fl') + pl([[8, 78], [152, 78]], 'h') + camIcon(16, 22) + sunIcon([140, 16], 5);
    s += circ([112, 58], 14, 'h');
    const p1 = [60, 78], p2 = [100, 52], p3 = [136, 24];
    s += arrow([26, 26], p1, 'a', 4) + arrow(p1, p2, 'a', 4) + arrow(p2, p3, 'a', 4);
    return s + tx([60, 92], 'diffuse', 'sm') + tx([96, 40], 'glossy', 'sm', 'end') + tx([150, 40], 'lamp', 'ty sm', 'end');
  };
  F['Caustics'] = () => {
    let s = rect(8, 82, 144, 14, 'fl') + pl([[8, 82], [152, 82]], 'h');
    const c = [80, 40], r = 16;
    s += circ(c, r, 'fb') + circ(c, r, 'z');
    for (let i = -3; i <= 3; i++) {
      const x = c[0] + i * 4.5, y0 = c[1] - Math.sqrt(r * r - (i * 4.5) ** 2), y1 = c[1] + Math.sqrt(r * r - (i * 4.5) ** 2);
      s += pl([[x, 4], [x, y0]], 'y w0') + pl([[x, y1], [c[0] + i * 0.6, 82]], 'y w0');
    }
    s += ell([80, 82], 5, 2, 'fA');
    return s + tx([150, 74], 'focused light', 'ta sm', 'end');
  };
  F['Firefly'] = () => {
    const r = rng(11);
    let s = cells(10, 8, 14, 9, 10, 9.4, 0.8, (u, v, i, j) => ((i === 4 && j === 3) || (i === 10 && j === 6) ? '#fff6ea' : rgb(mix(BG, [140, 130, 115], 0.35 + r() * 0.25))));
    return s + circ([10 + 4 * 10 + 4.6, 8 + 3 * 9.4 + 4.3], 9, 'a') + circ([10 + 10 * 10 + 4.6, 8 + 6 * 9.4 + 4.3], 9, 'a');
  };
  F['Clamping / Filter Glossy'] = () => {
    const r = rng(5), vals = Array.from({ length: 22 }, (_, i) => (i === 7 ? 80 : i === 16 ? 66 : 6 + r() * 10));
    let s = axes(10, 8, 152, 90);
    const cl = 30;
    vals.forEach((v, i) => {
      const x = 14 + i * 6.3;
      if (v > cl) s += rect(x, 90 - v, 4.4, v - cl, '', 0, { fill: 'none', stroke: '#ff5c5c', 'stroke-dasharray': '2 2', 'stroke-width': 0.7 });
      s += rect(x, 90 - Math.min(v, cl), 4.4, Math.min(v, cl), v > cl ? 'fA' : 'fm');
    });
    s += pl([[10, 90 - cl], [152, 90 - cl]], 'x');
    return s + tx([150, 90 - cl - 4], 'clamp', 'tx sm', 'end') + tx([150, 14], 'lost light', 'sm', 'end');
  };
  // ------------------------------------------------------------------ public
  const cache = {};
  APP.glossFig = (key) => {
    if (!(key in cache)) {
      const f = F[key];
      let body = '';
      try {
        body = f ? f() : '';
      } catch (e) {
        console.error('glossFig', key, e);
      }
      cache[key] = body ? `<svg class="gf" viewBox="0 0 160 100" aria-hidden="true" focusable="false">${body}</svg>` : '';
    }
    return cache[key];
  };
  APP.glossFigKeys = () => Object.keys(F);
})();
