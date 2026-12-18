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
