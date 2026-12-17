// view3d.js — a tiny 3D viewer drawn with the ordinary 2D canvas.
// Every 3D point goes through exactly the pipeline explained in the chapters:
//   world point → view matrix (camera) → projection matrix → divide by w → screen pixels
// World is Z-up, like Blender.
(function () {
  const { UI } = APP;
  const C = UI.C;

  class View3D {
    constructor(canvas, o = {}) {
      this.g = o.g || UI.canvas(canvas, o.aspect || 1.4);
      this.canvas = canvas;
      this.yaw = o.yaw ?? -0.75; // around Z (radians)
      this.pitch = o.pitch ?? 0.42; // up/down
      this.dist = o.dist ?? 6;
      this.target = o.target || [0, 0, 0];
      this.fov = (o.fov ?? 38) * DEG; // vertical field of view
      this.ortho = !!o.ortho;
      this.near = o.near ?? 0.1;
      this.far = o.far ?? 200;
      this.minDist = o.minDist ?? 1.5;
      this.maxDist = o.maxDist ?? 40;
      this.light = V3.norm(o.light || [0.4, -0.6, 0.9]);
      this.autoSpin = o.autoSpin || 0;
      this.dragging = false;
      if (o.interactive !== false) this.attachOrbit(o);
      this.update();
    }

    attachOrbit(o) {
      let lx = 0, ly = 0, active = false;
      const c = this.canvas;
      c.classList.add('orbit');
      c.style.touchAction = 'none';
      c.addEventListener('pointerdown', (e) => {
        if (this.pickHandler && this.pickHandler(e)) return;
        this.dragging = true;
        active = true;
        lx = e.clientX;
        ly = e.clientY;
        c.setPointerCapture(e.pointerId);
      });
      c.addEventListener('pointermove', (e) => {
        if (!this.dragging) return;
        this.yaw -= (e.clientX - lx) * 0.008;
        this.pitch = clamp(this.pitch + (e.clientY - ly) * 0.008, -1.5, 1.5);
        lx = e.clientX;
        ly = e.clientY;
        this.onchange && this.onchange();
      });
      const up = () => (this.dragging = false);
      c.addEventListener('pointerup', up);
      c.addEventListener('pointercancel', up);
      c.addEventListener('pointerleave', () => (active = false));
      if (o.zoom !== false)
        c.addEventListener(
          'wheel',
          (e) => {
            if (!active) return; // only zoom after the user clicked the canvas (so page scroll still works)
            e.preventDefault();
            this.dist = clamp(this.dist * Math.exp(e.deltaY * 0.0012), this.minDist, this.maxDist);
            this.onchange && this.onchange();
          },
          { passive: false }
        );
    }

    get eye() {
      const cp = Math.cos(this.pitch);
      return V3.add(this.target, [
        this.dist * cp * Math.cos(this.yaw),
        this.dist * cp * Math.sin(this.yaw),
        this.dist * Math.sin(this.pitch),
      ]);
    }

    // recompute camera matrices; call once per frame before drawing
    update(dt = 0) {
      if (this.autoSpin && !this.dragging) this.yaw += this.autoSpin * dt;
      const { w, h } = this.g;
      this.aspect = w / h;
      this.eyePos = this.eye;
      this.view = M4.lookAt(this.eyePos, this.target, [0, 0, 1]);
      if (this.ortho) {
        const s = this.dist * Math.tan(this.fov / 2);
        this.proj = M4.ortho(-s * this.aspect, s * this.aspect, -s, s, this.near, this.far);
      } else this.proj = M4.perspective(this.fov, this.aspect, this.near, this.far);
      this.vp = M4.mul(this.proj, this.view);
    }

    // world → clip space [x, y, z, w]
    clip(p) {
      return M4.mulVec(this.vp, [p[0], p[1], p[2], 1]);
    }
    // clip → screen pixels
    toScreen(c) {
      const { w, h } = this.g;
      return { x: ((c[0] / c[3] + 1) / 2) * w, y: ((1 - c[1] / c[3]) / 2) * h, z: c[2] / c[3], w: c[3] };
    }
    // world → screen (null if behind the camera)
    project(p) {
      const c = this.clip(p);
      if (c[3] < this.near * 0.5) return null;
      return this.toScreen(c);
    }

    begin(bg = C.bg) {
      this.g.begin(bg);
      return this.g.ctx;
    }

    // a 3D line, clipped against the near plane so it never "wraps around"
    line(a, b, color = '#fff', width = 1, dash) {
      let ca = this.clip(a), cb = this.clip(b);
      const n = this.near * 0.5;
      if (ca[3] < n && cb[3] < n) return;
      if (ca[3] < n || cb[3] < n) {
        const t = (n - ca[3]) / (cb[3] - ca[3]);
        const m = ca.map((v, i) => v + (cb[i] - v) * t);
        if (ca[3] < n) ca = m;
        else cb = m;
      }
      const p = this.toScreen(ca), q = this.toScreen(cb);
      UI.draw.line(this.g.ctx, p.x, p.y, q.x, q.y, color, width, dash);
    }

    arrow(a, b, color, width = 2.5, head = 10) {
      const p = this.project(a), q = this.project(b);
      if (!p || !q) return;
      UI.draw.arrow(this.g.ctx, p.x, p.y, q.x, q.y, color, width, head);
    }

    dot(p, r = 4, fill = '#fff', stroke) {
      const s = this.project(p);
      if (!s) return null;
      UI.draw.dot(this.g.ctx, s.x, s.y, r, fill, stroke);
      return s;
    }

    label(p, text, color = C.text, o = {}) {
      const s = this.project(p);
      if (!s) return;
      UI.draw.text(this.g.ctx, text, s.x + (o.dx ?? 8), s.y + (o.dy ?? -8), color, { size: 12, bg: o.bg ?? 'rgba(15,17,20,0.75)', ...o });
    }

    // filled polygon from 3D points
    poly(pts, fill, stroke, width = 1) {
      const ctx = this.g.ctx;
      const s = pts.map((p) => this.project(p));
      if (s.some((q) => !q)) return;
      ctx.beginPath();
      s.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
      ctx.closePath();
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = width;
        ctx.stroke();
      }
    }

    // Blender-like floor grid on the XY plane, with red X and green Y axis lines
    grid(size = 5, step = 1) {
      for (let i = -size; i <= size; i += step) {
        if (Math.abs(i) < 1e-9) continue;
        const col = i % 5 === 0 ? C.grid2 : C.grid;
        this.line([i, -size, 0], [i, size, 0], col);
        this.line([-size, i, 0], [size, i, 0], col);
      }
      this.line([-size, 0, 0], [size, 0, 0], 'rgba(255,79,106,0.55)', 1.2);
      this.line([0, -size, 0], [0, size, 0], 'rgba(139,220,42,0.55)', 1.2);
    }

    axes(len = 1.5, labels = true, origin = [0, 0, 0], width = 2.5) {
      const ax = [[len, 0, 0], [0, len, 0], [0, 0, len]];
      const cols = [C.x, C.y, C.z];
      ax.forEach((a, i) => {
        const tip = V3.add(origin, a);
        this.arrow(origin, tip, cols[i], width);
        if (labels) this.label(tip, 'XYZ'[i], cols[i], { bg: null, dx: 4, dy: -6, weight: 700, size: 13 });
      });
    }

    // Draw a mesh with flat shading. Faces are sorted back-to-front ("painter's algorithm").
    // o: { M, color, faceColor(i), wire, wireColor, cull, alpha, shade, verts:false, highlight:Set, highlightColor }
    mesh(mesh, o = {}) {
      const ctx = this.g.ctx;
      const M = o.M || M4.identity();
      const wv = mesh.v.map((p) => M4.point(M, p));
      const sv = wv.map((p) => this.project(p));
      const eye = this.eyePos;
      const faces = [];
      mesh.f.forEach((f, i) => {
        const pts = f.map((k) => wv[k]);
        const n = V3.norm(V3.cross(V3.sub(pts[1], pts[0]), V3.sub(pts[2], pts[0])));
        const cen = pts.reduce((a, p) => V3.add(a, V3.scale(p, 1 / pts.length)), [0, 0, 0]);
        const toEye = this.ortho ? V3.sub(eye, this.target) : V3.sub(eye, cen);
        const front = V3.dot(n, toEye) > 0;
        if (o.cull !== false && !front) return;
        if (f.some((k) => !sv[k])) return;
        faces.push({ i, f, n, front, d: V3.dist(eye, cen) });
      });
      faces.sort((a, b) => b.d - a.d);
      const light = o.light || this.light;
      for (const F of faces) {
        let base = o.faceColor ? o.faceColor(F.i, F) : o.color || C.face;
        if (o.highlight && o.highlight.has(F.i)) base = o.highlightColor || C.sel;
        let fill = null;
        if (base) {
          const nn = o.oneSidedLight || F.front ? F.n : V3.scale(F.n, -1);
          const k = o.shade === false ? 1 : 0.38 + 0.62 * Math.max(0, V3.dot(nn, light));
          fill = shadeColor(base, k, o.alpha ?? 1);
        }
        ctx.beginPath();
        F.f.forEach((k, j) => (j ? ctx.lineTo(sv[k].x, sv[k].y) : ctx.moveTo(sv[k].x, sv[k].y)));
        ctx.closePath();
        if (fill) {
          ctx.fillStyle = fill;
          ctx.fill();
        }
        if (o.wire !== false) {
          ctx.strokeStyle = o.wireColor || 'rgba(0,0,0,0.55)';
          ctx.lineWidth = o.wireWidth || 1;
          ctx.lineJoin = 'round';
          ctx.stroke();
        }
      }
      return { wv, sv, faces };
    }

    // Solid meshes drawn with a DEPTH BUFFER (see chapter 7) — correct even when shapes intersect.
    // items: [{ mesh, M, color: '#hex' | (faceIndex) => '#hex' }]
    zmesh(items, o = {}) {
      const g = this.g, sc = o.scale || 1;
      const W = Math.round(g.w * sc), H = Math.round(g.h * sc);
      if (!this._r) this._r = new Raster(W, H);
      else this._r.resize(W, H);
      const r = this._r;
      r.clear(0, 0, 0, 0);
      const light = o.light || this.light;
      for (const it of items) {
        const M = it.M || M4.identity();
        const wv = it.mesh.v.map((p) => M4.point(M, p));
        const cols = it.mesh.f.map((f, i) => {
          const n = Mesh.faceNormal(it.mesh, f, wv);
          const base = parseColor(typeof it.color === 'function' ? it.color(i) : it.color || C.face);
          const k = 0.4 + 0.6 * Math.max(0, V3.dot(n, light));
          return [base[0] * k, base[1] * k, base[2] * k];
        });
        Raster.drawMesh(r, it.mesh, M4.mul(this.vp, M), (vi, fi) => [fi], (a) => cols[Math.round(a[0])], { cull: it.cull !== false, perspective: false, clipZ: o.clipZ });
      }
      r.present(g.ctx, 0, 0, g.w, g.h, true);
      return r;
    }

    // wireframe only (all edges, including hidden ones)
    wire(mesh, o = {}) {
      const M = o.M || M4.identity();
      const wv = mesh.v.map((p) => M4.point(M, p));
      for (const [a, b] of Mesh.edges(mesh)) this.line(wv[a], wv[b], o.color || '#cfd6df', o.width || 1.2, o.dash);
      if (o.verts) wv.forEach((p) => this.dot(p, o.verts, o.vertColor || '#fff'));
      return wv;
    }
  }

  // "#rrggbb" × brightness → "rgba(...)"
  function parseColor(c) {
    if (Array.isArray(c)) return c;
    if (c[0] === '#') {
      const n = parseInt(c.length === 4 ? c[1] + c[1] + c[2] + c[2] + c[3] + c[3] : c.slice(1, 7), 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }
    const m = c.match(/[\d.]+/g);
    return m ? m.slice(0, 3).map(Number) : [200, 200, 200];
  }
  function shadeColor(c, k, a = 1) {
    const [r, g, b] = parseColor(c);
    return `rgba(${Math.round(Math.min(255, r * k))},${Math.round(Math.min(255, g * k))},${Math.round(Math.min(255, b * k))},${a})`;
  }

  window.View3D = View3D;
  UI.parseColor = parseColor;
  UI.shadeColor = shadeColor;
})();
