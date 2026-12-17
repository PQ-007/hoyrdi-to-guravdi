// meshes.js — a mesh is just two lists:
//   v: vertex positions  [[x,y,z], ...]
//   f: faces, each a list of vertex INDICES in counter-clockwise order seen from outside
// That is (almost) exactly how Blender and the .obj file format store a mesh.
(function () {
  const Mesh = {};

  Mesh.cube = (s = 1) => ({
    name: 'Cube',
    v: [
      [-s, -s, -s], [s, -s, -s], [s, s, -s], [-s, s, -s],
      [-s, -s, s], [s, -s, s], [s, s, s], [-s, s, s],
    ],
    f: [
      [0, 3, 2, 1], // bottom (−Z)
      [4, 5, 6, 7], // top    (+Z)
      [0, 1, 5, 4], // front  (−Y)
      [2, 3, 7, 6], // back   (+Y)
      [3, 0, 4, 7], // left   (−X)
      [1, 2, 6, 5], // right  (+X)
    ],
  });

  Mesh.box = (cx, cy, cz, sx, sy, sz) => {
    const c = Mesh.cube(1);
    c.v = c.v.map(([x, y, z]) => [cx + x * sx, cy + y * sy, cz + z * sz]);
    return c;
  };

  Mesh.pyramid = (s = 1, hgt = 1.5) => ({
    name: 'Pyramid',
    v: [[-s, -s, 0], [s, -s, 0], [s, s, 0], [-s, s, 0], [0, 0, hgt]],
    f: [[0, 3, 2, 1], [0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4]],
  });

  Mesh.plane = (s = 1) => ({ name: 'Plane', v: [[-s, -s, 0], [s, -s, 0], [s, s, 0], [-s, s, 0]], f: [[0, 1, 2, 3]] });

  // UV sphere, like Blender's  Add ▸ Mesh ▸ UV Sphere (segments × rings)
  Mesh.uvSphere = (seg = 16, rings = 8, r = 1) => {
    const v = [[0, 0, r]], f = [], uv = [[0.5, 1]];
    for (let i = 1; i < rings; i++) {
      const th = (i * Math.PI) / rings;
      for (let j = 0; j < seg; j++) {
        const ph = (j * 2 * Math.PI) / seg;
        v.push([r * Math.sin(th) * Math.cos(ph), r * Math.sin(th) * Math.sin(ph), r * Math.cos(th)]);
        uv.push([j / seg, 1 - i / rings]);
      }
    }
    const bottom = v.length;
    v.push([0, 0, -r]);
    uv.push([0.5, 0]);
    const ring = (i, j) => 1 + (i - 1) * seg + (((j % seg) + seg) % seg);
    for (let j = 0; j < seg; j++) f.push([0, ring(1, j), ring(1, j + 1)]);
    for (let i = 1; i < rings - 1; i++)
      for (let j = 0; j < seg; j++) f.push([ring(i, j), ring(i + 1, j), ring(i + 1, j + 1), ring(i, j + 1)]);
    for (let j = 0; j < seg; j++) f.push([ring(rings - 1, j), bottom, ring(rings - 1, j + 1)]);
    return { name: 'UV Sphere', v, f, uv };
  };

  Mesh.cylinder = (seg = 12, r = 1, hgt = 2) => {
    const v = [], f = [];
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2;
      v.push([r * Math.cos(a), r * Math.sin(a), -hgt / 2]);
      v.push([r * Math.cos(a), r * Math.sin(a), hgt / 2]);
    }
    for (let j = 0; j < seg; j++) {
      const a = 2 * j, b = 2 * ((j + 1) % seg);
      f.push([a, b, b + 1, a + 1]);
    }
    f.push(Array.from({ length: seg }, (_, j) => 2 * (seg - 1 - j)));
    f.push(Array.from({ length: seg }, (_, j) => 2 * j + 1));
    return { name: 'Cylinder', v, f };
  };

  // torus (donut): R = ring radius, r = tube radius
  Mesh.torus = (n = 24, m = 12, R = 1, r = 0.4) => {
    const v = [], f = [];
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        const a = (i / n) * Math.PI * 2, b = (j / m) * Math.PI * 2;
        v.push([(R + r * Math.cos(b)) * Math.cos(a), (R + r * Math.cos(b)) * Math.sin(a), r * Math.sin(b)]);
      }
    const id = (i, j) => ((i + n) % n) * m + ((j + m) % m);
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) f.push([id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)]);
    return { name: 'Torus', v, f };
  };

  // join several meshes into one
  Mesh.merge = (...ms) => {
    const out = { name: 'Merged', v: [], f: [] };
    for (const m of ms) {
      const off = out.v.length;
      out.v.push(...m.v.map((p) => p.slice()));
      out.f.push(...m.f.map((f) => f.map((i) => i + off)));
    }
    return out;
  };

  // a simple toy airplane (nose points +Y, wings along X, up is +Z) – good for seeing rotations
  Mesh.airplane = () => {
    const m = Mesh.merge(
      Mesh.box(0, 0.1, 0, 0.18, 1.1, 0.18), // body
      Mesh.box(0, 0.25, 0.0, 1.45, 0.28, 0.04), // wings
      Mesh.box(0, -0.85, 0.3, 0.03, 0.2, 0.3), // tail fin
      Mesh.box(0, -0.88, 0.05, 0.55, 0.14, 0.03), // tail wings
      { v: [[-0.18, 1.2, -0.18], [0.18, 1.2, -0.18], [0.18, 1.2, 0.18], [-0.18, 1.2, 0.18], [0, 1.6, 0]], f: [[1, 0, 4], [2, 1, 4], [3, 2, 4], [0, 3, 4]] } // nose
    );
    m.name = 'Airplane';
    // part id per face for colouring: body 0, wings 1, fin 2, tail wings 3, nose 4
    m.part = m.f.map((_, i) => (i < 6 ? 0 : i < 12 ? 1 : i < 18 ? 2 : i < 24 ? 3 : 4));
    return m;
  };

  // unique edges as [a, b] pairs
  Mesh.edges = (m) => {
    if (m._edges) return m._edges;
    const seen = new Set(), out = [];
    for (const f of m.f)
      for (let i = 0; i < f.length; i++) {
        const a = f[i], b = f[(i + 1) % f.length];
        const k = a < b ? a + ',' + b : b + ',' + a;
        if (!seen.has(k)) {
          seen.add(k);
          out.push(a < b ? [a, b] : [b, a]);
        }
      }
    Object.defineProperty(m, '_edges', { value: out, enumerable: false, writable: true });
    return out;
  };

  // split every polygon into triangles (a "fan" from its first vertex) — GPUs only draw triangles
  Mesh.triangles = (m) => {
    const t = [];
    m.f.forEach((f, fi) => {
      for (let i = 1; i < f.length - 1; i++) t.push({ i: [f[0], f[i], f[i + 1]], face: fi });
    });
    return t;
  };

  Mesh.faceNormal = (m, f, verts = m.v) => {
    const a = verts[f[0]], b = verts[f[1]], c = verts[f[2]];
    return V3.norm(V3.cross(V3.sub(b, a), V3.sub(c, a)));
  };

  // smooth-shading normals: average of the faces around each vertex
  Mesh.vertexNormals = (m, verts = m.v) => {
    const n = verts.map(() => [0, 0, 0]);
    for (const f of m.f) {
      const fn = V3.cross(V3.sub(verts[f[1]], verts[f[0]]), V3.sub(verts[f[2]], verts[f[0]]));
      for (const i of f) n[i] = V3.add(n[i], fn);
    }
    return n.map(V3.norm);
  };

  // ---- Catmull–Clark subdivision: what Blender's "Subdivision Surface" modifier does ----
  Mesh.catmullClark = (m) => {
    const V = m.v, F = m.f;
    const facePts = F.map((f) => V3.scale(f.reduce((a, i) => V3.add(a, V[i]), [0, 0, 0]), 1 / f.length));
    const edgeMap = new Map();
    const key = (a, b) => (a < b ? a + ',' + b : b + ',' + a);
    F.forEach((f, fi) => {
      for (let i = 0; i < f.length; i++) {
        const a = f[i], b = f[(i + 1) % f.length], k = key(a, b);
        if (!edgeMap.has(k)) edgeMap.set(k, { a, b, faces: [] });
        edgeMap.get(k).faces.push(fi);
      }
    });
    const edgePt = new Map();
    for (const [k, e] of edgeMap) {
      const mid = V3.scale(V3.add(V[e.a], V[e.b]), 0.5);
      if (e.faces.length === 2) {
        const fp = V3.scale(V3.add(facePts[e.faces[0]], facePts[e.faces[1]]), 0.5);
        edgePt.set(k, V3.scale(V3.add(mid, fp), 0.5));
      } else edgePt.set(k, mid);
      e.mid = mid;
    }
    // move original vertices: (F + 2R + (n−3)P) / n
    const vf = V.map(() => []), ve = V.map(() => []);
    F.forEach((f, fi) => f.forEach((i) => vf[i].push(fi)));
    for (const e of edgeMap.values()) {
      ve[e.a].push(e);
      ve[e.b].push(e);
    }
    const newV = V.map((p, i) => {
      const n = vf[i].length;
      const boundary = ve[i].some((e) => e.faces.length < 2);
      if (boundary || n < 3) return p.slice();
      const Fa = V3.scale(vf[i].reduce((a, fi) => V3.add(a, facePts[fi]), [0, 0, 0]), 1 / n);
      const R = V3.scale(ve[i].reduce((a, e) => V3.add(a, e.mid), [0, 0, 0]), 1 / ve[i].length);
      return V3.scale(V3.add(V3.add(Fa, V3.scale(R, 2)), V3.scale(p, n - 3)), 1 / n);
    });
    const out = { name: m.name, v: newV.slice(), f: [] };
    const fIdx = facePts.map((p) => out.v.push(p) - 1);
    const eIdx = new Map();
    for (const [k, p] of edgePt) eIdx.set(k, out.v.push(p) - 1);
    F.forEach((f, fi) => {
      for (let i = 0; i < f.length; i++) {
        const prev = f[(i - 1 + f.length) % f.length], cur = f[i], next = f[(i + 1) % f.length];
        out.f.push([cur, eIdx.get(key(cur, next)), fIdx[fi], eIdx.get(key(prev, cur))]);
      }
    });
    return out;
  };

  // a cube whose faces are a grid with the given coordinates along each axis (e.g. support loops)
  Mesh.gridCube = (ticks) => {
    const v = [], f = [], index = new Map();
    const add = (p) => {
      const k = p.map((x) => x.toFixed(5)).join(',');
      if (!index.has(k)) index.set(k, v.push(p) - 1);
      return index.get(k);
    };
    const n = ticks.length;
    // each face: axis u, axis w, normal axis, sign
    const faces = [
      [0, 1, 2, 1], [1, 0, 2, -1], [1, 2, 0, 1], [2, 1, 0, -1], [2, 0, 1, 1], [0, 2, 1, -1],
    ];
    for (const [ua, wa, na, s] of faces) {
      const grid = [];
      for (let i = 0; i < n; i++) {
        grid.push([]);
        for (let j = 0; j < n; j++) {
          const p = [0, 0, 0];
          p[ua] = ticks[i];
          p[wa] = ticks[j];
          p[na] = s;
          grid[i].push(add(p));
        }
      }
      for (let i = 0; i < n - 1; i++)
        for (let j = 0; j < n - 1; j++) {
          const q = [grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]];
          // make sure it faces outwards
          const nn = V3.cross(V3.sub(v[q[1]], v[q[0]]), V3.sub(v[q[2]], v[q[0]]));
          if (nn[na] * s < 0) q.reverse();
          f.push(q);
        }
    }
    return { name: 'Cube', v, f };
  };

  window.Mesh = Mesh;
})();
