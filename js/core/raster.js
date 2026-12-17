// raster.js — a small SOFTWARE rasterizer: the same job a GPU does, written in plain JS.
// For every triangle it finds the pixels inside it, interpolates values from the corners
// (colour, normal, uv...), tests the depth buffer, and calls a "fragment shader" function.
(function () {
  class Raster {
    constructor(w, h) {
      this.resize(w, h);
    }
    resize(w, h) {
      w = Math.max(1, Math.round(w));
      h = Math.max(1, Math.round(h));
      if (w === this.w && h === this.h) return;
      this.w = w;
      this.h = h;
      this.img = new ImageData(w, h);
      this.data = this.img.data;
      this.depth = new Float32Array(w * h);
      this.cv = document.createElement('canvas');
      this.cv.width = w;
      this.cv.height = h;
      this.cx = this.cv.getContext('2d');
    }
    clear(r = 22, g = 24, b = 28, a = 255) {
      const d = this.data;
      for (let i = 0; i < d.length; i += 4) {
        d[i] = r;
        d[i + 1] = g;
        d[i + 2] = b;
        d[i + 3] = a;
      }
      this.depth.fill(Infinity);
    }
    // Draw one triangle. a, b, c = { x, y (pixels), z (depth 0..1), iw (1/w), v: [attributes] }
    // frag(attrs, px, py, depth) → [r, g, b] (0..255) or null to discard
    tri(a, b, c, frag, o = {}) {
      const area = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
      if (area === 0) return 0;
      if (o.cull && area > 0) return 0; // screen y points down, so front faces have area < 0
      const W = this.w, H = this.h;
      const minX = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x)));
      const maxX = Math.min(W - 1, Math.ceil(Math.max(a.x, b.x, c.x)));
      const minY = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y)));
      const maxY = Math.min(H - 1, Math.ceil(Math.max(a.y, b.y, c.y)));
      const n = a.v ? a.v.length : 0;
      const out = this._out && this._out.length === n ? this._out : (this._out = new Array(n));
      const persp = o.perspective !== false;
      const depthTest = o.depthTest !== false;
      const inv = 1 / area;
      let count = 0;
      const d = this.data, depth = this.depth;
      for (let y = minY; y <= maxY; y++) {
        const py = y + 0.5;
        for (let x = minX; x <= maxX; x++) {
          const px = x + 0.5;
          // edge functions → barycentric weights
          let l0 = ((c.x - b.x) * (py - b.y) - (c.y - b.y) * (px - b.x)) * inv;
          let l1 = ((a.x - c.x) * (py - c.y) - (a.y - c.y) * (px - c.x)) * inv;
          let l2 = 1 - l0 - l1;
          if (l0 < 0 || l1 < 0 || l2 < 0) continue;
          const z = l0 * a.z + l1 * b.z + l2 * c.z;
          if (o.clipZ && (z < -1 || z > 1)) continue; // outside near/far planes
          const idx = y * W + x;
          if (depthTest && z >= depth[idx]) continue;
          if (persp && a.iw) {
            // perspective-correct interpolation
            const iw = l0 * a.iw + l1 * b.iw + l2 * c.iw;
            l0 = (l0 * a.iw) / iw;
            l1 = (l1 * b.iw) / iw;
            l2 = 1 - l0 - l1;
          }
          for (let k = 0; k < n; k++) out[k] = l0 * a.v[k] + l1 * b.v[k] + l2 * c.v[k];
          const col = frag(out, x, y, z);
          if (!col) continue;
          if (o.depthWrite !== false) depth[idx] = z;
          const p = idx * 4;
          d[p] = col[0];
          d[p + 1] = col[1];
          d[p + 2] = col[2];
          d[p + 3] = 255;
          count++;
        }
      }
      return count;
    }
    // copy the image to a 2D canvas context, scaled to (dx, dy, dw, dh)
    present(ctx, dx, dy, dw, dh, smooth = true) {
      this.cx.putImageData(this.img, 0, 0);
      ctx.save();
      ctx.imageSmoothingEnabled = smooth;
      ctx.drawImage(this.cv, dx, dy, dw, dh);
      ctx.restore();
    }
  }

  // Transform + rasterize a mesh.
  //   mvpOf: model-view-projection matrix
  //   vert(vertexIndex, faceIndex, corner) → attribute array for that corner
  //   frag(attrs, x, y, z) → colour
  Raster.drawMesh = (r, mesh, mvp, vert, frag, o = {}) => {
    const clip = mesh.v.map((p) => M4.mulVec(mvp, [p[0], p[1], p[2], 1]));
    const scr = clip.map((c) => (c[3] <= 1e-4 ? null : { x: ((c[0] / c[3] + 1) / 2) * r.w, y: ((1 - c[1] / c[3]) / 2) * r.h, z: c[2] / c[3], iw: 1 / c[3] }));
    for (const t of Mesh.triangles(mesh)) {
      const [i0, i1, i2] = t.i;
      if (!scr[i0] || !scr[i1] || !scr[i2]) continue;
      const mk = (i, k) => ({ ...scr[i], v: vert(i, t.face, k) });
      r.tri(mk(i0, 0), mk(i1, 1), mk(i2, 2), frag, o);
    }
  };

  window.Raster = Raster;
})();
