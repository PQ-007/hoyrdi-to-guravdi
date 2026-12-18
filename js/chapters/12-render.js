(function () {
  const { UI, L, box } = APP;
  const C = UI.C;

  // ================================================================== a tiny path tracer (like Cycles, very simplified)
  const SCENE = {
    spheres: [
      { c: [-1.15, 0.2, 0.65], r: 0.65, albedo: [0.85, 0.18, 0.15], metal: 0, name: 'red' },
      { c: [0.45, 0.75, 0.55], r: 0.55, albedo: [0.92, 0.92, 0.95], metal: 1, rough: 0.04, name: 'mirror' },
      { c: [1.35, -0.55, 0.42], r: 0.42, albedo: [0.2, 0.45, 0.9], metal: 0, name: 'blue' },
      { c: [0.05, -0.95, 0.3], r: 0.3, albedo: [0.9, 0.75, 0.2], metal: 1, rough: 0.35, name: 'gold' },
    ],
    lamp: { c: [-1.8, -2.2, 3.4], r: 0.55, power: 34 },
    sky: (d) => {
      const t = clamp(d[2] * 0.5 + 0.5, 0, 1);
      return [0.3 + 0.1 * (1 - t), 0.36 + 0.12 * (1 - t), 0.5 + 0.12 * t].map((x) => x * 0.55);
    },
    floor: (p) => ((Math.floor(p[0] * 1.2) + Math.floor(p[1] * 1.2)) & 1 ? [0.7, 0.7, 0.68] : [0.45, 0.45, 0.44]),
  };

  function hitSphere(o, d, c, r) {
    const ox = o[0] - c[0], oy = o[1] - c[1], oz = o[2] - c[2];
    const b = ox * d[0] + oy * d[1] + oz * d[2];
    const cc = ox * ox + oy * oy + oz * oz - r * r;
    const disc = b * b - cc;
    if (disc < 0) return Infinity;
    const s = Math.sqrt(disc);
    let t = -b - s;
    if (t > 1e-4) return t;
    t = -b + s;
    return t > 1e-4 ? t : Infinity;
  }
  // nearest hit: returns {t, p, n, albedo, metal, rough, lamp}
  function intersect(o, d, withLamp = true) {
    let best = Infinity, hit = null;
    for (const s of SCENE.spheres) {
      const t = hitSphere(o, d, s.c, s.r);
      if (t < best) (best = t), (hit = s);
    }
    let floor = false;
    if (d[2] < -1e-6) {
      const t = -o[2] / d[2];
      if (t > 1e-4 && t < best && Math.abs(o[0] + d[0] * t) < 8 && Math.abs(o[1] + d[1] * t) < 8) (best = t), (floor = true);
    }
    let lamp = false;
    if (withLamp) {
      const t = hitSphere(o, d, SCENE.lamp.c, SCENE.lamp.r);
      if (t < best) (best = t), (lamp = true);
    }
    if (best === Infinity) return null;
    const p = [o[0] + d[0] * best, o[1] + d[1] * best, o[2] + d[2] * best];
    if (lamp) return { t: best, p, lamp: true, n: V3.norm(V3.sub(p, SCENE.lamp.c)) };
    if (floor) return { t: best, p, n: [0, 0, 1], albedo: SCENE.floor(p), metal: 0 };
    return { t: best, p, n: V3.scale(V3.sub(p, hit.c), 1 / hit.r), albedo: hit.albedo, metal: hit.metal, rough: hit.rough };
  }
  const randUnit = () => {
    const z = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - z * z);
    return [r * Math.cos(a), r * Math.sin(a), z];
  };
  const cosineDir = (n) => V3.norm(V3.add(n, randUnit())); // cosine-weighted hemisphere sample

  // follows one random light path; returns colour [r,g,b]
  function trace(o, d, depth, maxB, first) {
    const h = intersect(o, d, true);
    if (first) first.hit = h;
    if (!h) return SCENE.sky(d);
    if (h.lamp) return depth === 0 || trace.lastSpec ? [8, 7.5, 6.5] : [0, 0, 0];
    const p = V3.add(h.p, V3.scale(h.n, 1e-3));
    if (h.metal) {
      let r = V3.sub(d, V3.scale(h.n, 2 * V3.dot(d, h.n)));
      if (h.rough) r = V3.norm(V3.add(r, V3.scale(randUnit(), h.rough)));
      if (depth >= maxB + 1 || V3.dot(r, h.n) <= 0) return [0, 0, 0];
      trace.lastSpec = true;
      const c = trace(p, r, depth + 1, maxB);
      return [c[0] * h.albedo[0], c[1] * h.albedo[1], c[2] * h.albedo[2]];
    }
    // direct light: aim a shadow ray at a random point on the lamp
    const lp = V3.add(SCENE.lamp.c, V3.scale(randUnit(), SCENE.lamp.r));
    const Lv = V3.sub(lp, p), dist2 = V3.dot(Lv, Lv), Ld = V3.scale(Lv, 1 / Math.sqrt(dist2));
    const cos = V3.dot(h.n, Ld);
    let direct = 0;
    if (cos > 0) {
      const sh = intersect(p, Ld, false);
      if (!sh || sh.t * sh.t > dist2) direct = (SCENE.lamp.power * cos) / dist2;
    }
    let col = [h.albedo[0] * direct, h.albedo[1] * direct, h.albedo[2] * direct];
    // indirect light: bounce in a random direction
    if (depth < maxB) {
      trace.lastSpec = false;
      const ind = trace(p, cosineDir(h.n), depth + 1, maxB);
      col = [col[0] + h.albedo[0] * ind[0], col[1] + h.albedo[1] * ind[1], col[2] + h.albedo[2] * ind[2]];
    }
    return col;
  }

  class Tracer {
    constructor() {
      this.w = 0;
      this.count = 0;
      this.key = '';
    }
    resize(w, h) {
      w = Math.max(8, Math.round(w));
      h = Math.max(8, Math.round(h));
      if (w === this.w && h === this.h) return;
      this.w = w;
      this.h = h;
      this.acc = new Float32Array(w * h * 3);
      this.alb = new Float32Array(w * h * 3);
      this.nrm = new Float32Array(w * h * 3);
      this.dep = new Float32Array(w * h);
      this.cv = document.createElement('canvas');
      this.cv.width = w;
      this.cv.height = h;
      this.cx = this.cv.getContext('2d');
      this.img = this.cx.createImageData(w, h);
      this.count = 0;
    }
    camera(eye, target, fovY, bounces) {
      const key = [...eye, ...target, fovY, bounces].map((x) => x.toFixed(4)).join();
      if (key !== this.key) {
        this.key = key;
        this.count = 0;
        this.acc && this.acc.fill(0);
      }
      this.eye = eye;
      const f = V3.norm(V3.sub(target, eye));
      this.r = V3.norm(V3.cross(f, [0, 0, 1]));
      this.u = V3.cross(this.r, f);
      this.f = f;
      this.th = Math.tan(fovY / 2);
      this.bounces = bounces;
    }
    // add one sample to every pixel (or stop at maxSamples)
    step(maxSamples = Infinity) {
      if (this.count >= maxSamples) return;
      const { w, h, acc, eye, r, u, f, th } = this;
      const aspect = w / h;
      const first = this.count === 0;
      const info = {};
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const px = ((x + Math.random()) / w) * 2 - 1, py = 1 - ((y + Math.random()) / h) * 2;
          const d = V3.norm([f[0] + px * th * aspect * r[0] + py * th * u[0], f[1] + px * th * aspect * r[1] + py * th * u[1], f[2] + px * th * aspect * r[2] + py * th * u[2]]);
          trace.lastSpec = false;
          const c = trace(eye, d, 0, this.bounces, first ? info : null);
          const i = (y * w + x) * 3;
          acc[i] += Math.min(c[0], 12);
          acc[i + 1] += Math.min(c[1], 12);
          acc[i + 2] += Math.min(c[2], 12);
          if (first) {
            const hh = info.hit;
            const a = !hh ? SCENE.sky(d) : hh.lamp ? [1, 1, 1] : hh.albedo;
            const n = hh ? hh.n : [0, 0, 0];
            this.alb.set(a, i);
            this.nrm.set(n, i);
            this.dep[y * w + x] = hh ? hh.t : 1e9;
          }
        }
      this.count++;
    }
    // draw to a 2D context. pass: combined | albedo | normal | depth
    present(ctx, dx, dy, dw, dh, { pass = 'combined', denoise = false } = {}) {
      const { w, h, acc, img } = this;
      const d = img.data, n = Math.max(1, this.count);
      let src = acc;
      if (pass === 'combined' && denoise && this.count > 0) src = this.denoised();
      const tm = (v) => Math.pow(1 - Math.exp(-v * 0.8), 1 / 2.2) * 255; // simple filmic-like tone map + gamma
      for (let i = 0, p = 0; i < w * h; i++, p += 4) {
        if (pass === 'combined') {
          const k = denoise ? 1 : 1 / n;
          d[p] = tm(src[i * 3] * k);
          d[p + 1] = tm(src[i * 3 + 1] * k);
          d[p + 2] = tm(src[i * 3 + 2] * k);
        } else if (pass === 'albedo') {
          d[p] = this.alb[i * 3] * 255;
          d[p + 1] = this.alb[i * 3 + 1] * 255;
          d[p + 2] = this.alb[i * 3 + 2] * 255;
        } else if (pass === 'normal') {
          d[p] = (this.nrm[i * 3] * 0.5 + 0.5) * 255;
          d[p + 1] = (this.nrm[i * 3 + 1] * 0.5 + 0.5) * 255;
          d[p + 2] = (this.nrm[i * 3 + 2] * 0.5 + 0.5) * 255;
        } else {
          const v = 255 * clamp(1 - (this.dep[i] - 3) / 9, 0, 1);
          d[p] = d[p + 1] = d[p + 2] = v;
        }
        d[p + 3] = 255;
      }
      this.cx.putImageData(img, 0, 0);
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(this.cv, dx, dy, dw, dh);
      ctx.restore();
    }
    // edge-aware blur guided by the albedo and normal passes (the idea behind real denoisers)
    denoised() {
      const { w, h, acc, alb, nrm } = this;
      const out = this._dn && this._dn.length === acc.length ? this._dn : (this._dn = new Float32Array(acc.length));
      const n = this.count, R = 3;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const i = y * w + x;
          let s0 = 0, s1 = 0, s2 = 0, ws = 0;
          for (let dy = -R; dy <= R; dy++) {
            const yy = y + dy;
            if (yy < 0 || yy >= h) continue;
            for (let dx = -R; dx <= R; dx++) {
              const xx = x + dx;
              if (xx < 0 || xx >= w) continue;
              const j = yy * w + xx;
              const dn = nrm[i * 3] * nrm[j * 3] + nrm[i * 3 + 1] * nrm[j * 3 + 1] + nrm[i * 3 + 2] * nrm[j * 3 + 2];
              const da = Math.abs(alb[i * 3] - alb[j * 3]) + Math.abs(alb[i * 3 + 1] - alb[j * 3 + 1]) + Math.abs(alb[i * 3 + 2] - alb[j * 3 + 2]);
              const wt = Math.exp(-(dx * dx + dy * dy) / 8) * Math.pow(Math.max(0, dn), 16) * Math.exp(-da * 12);
              s0 += acc[j * 3] * wt;
              s1 += acc[j * 3 + 1] * wt;
              s2 += acc[j * 3 + 2] * wt;
              ws += wt;
            }
          }
          const k = 1 / (Math.max(ws, 1e-6) * n);
          out[i * 3] = s0 * k;
          out[i * 3 + 1] = s1 * k;
          out[i * 3 + 2] = s2 * k;
        }
      return out;
    }
  }

  // meshes for the rasterized viewport modes
  const sphereMesh = Mesh.uvSphere(24, 12, 1);
  const rasterItems = () => [
    ...SCENE.spheres.map((s) => ({ mesh: sphereMesh, M: M4.chain(M4.translate(...s.c), M4.scale(s.r, s.r, s.r)), s })),
    { mesh: { v: [[-6, -6, 0], [6, -6, 0], [6, 6, 0], [-6, 6, 0]], f: [[0, 1, 2, 3]] }, M: M4.identity(), floor: true },
  ];

  // ------------------------------------------------------------------ widget: viewport shading modes + overlays
  function viewportModes(el) {
    const w = UI.frame(el, { aspect: 1.35, hint: { en: 'drag to orbit · then hold still', mn: 'чирж эргүүл · дараа нь хөдөлгөөнгүй байлга', ja: 'ドラッグで回転・そのあと止めてみよう' } });
    const view = new View3D(w.canvas, { g: w.g, dist: 7.2, yaw: -1.25, pitch: 0.38, target: [0.1, 0, 0.5], fov: 40 });
    let mode = 'solid', overlays = true, sel = 0;
    UI.seg(w.controls, {
      label: { en: 'Viewport shading (Blender: Z)', mn: 'Viewport сүүдэрлэлт (Blender: Z)', ja: 'ビューポートシェーディング（Blender：Z）' },
      options: [['wire', 'Wireframe'], ['solid', 'Solid'], ['material', 'Material Preview'], ['rendered', 'Rendered']],
      value: mode,
      onChange: (v) => (mode = v),
    });
    UI.toggle(w.controls, { label: { en: 'Overlays (grid, axes, origins, outline, light icon)', mn: 'Overlays (тор, тэнхлэг, эх цэг, хүрээ, гэрлийн дүрс)', ja: 'オーバーレイ（グリッド・軸・原点・輪郭・ライトのアイコン）' }, value: true, onChange: (v) => (overlays = v) });
    const tracer = new Tracer();
    const items = rasterItems();
    const DESC = {
      wire: { en: 'Only the edges. No lighting, no hiding. Very fast; shows topology.', mn: 'Зөвхөн ирмэгүүд. Гэрэлтүүлэггүй, далдлахгүй. Маш хурдан, топологийг харуулна.', ja: '辺だけ。ライティングも隠面処理もなし。とても速く、トポロジーがよく見える。' },
      solid: { en: 'Rasterized with a fixed "studio" light that follows the view. Ignores materials and scene lights. The best mode for modeling.', mn: 'Харагдацыг дагадаг тогтмол «студи» гэрэлтэй растержуулна. Материал, үзэгдлийн гэрлийг үл тооно. Загварчлалд хамгийн тохиромжтой.', ja: '視点についてくる固定の「スタジオ」ライトでラスタライズ。マテリアルやシーンのライトは無視。モデリングに最適。' },
      material: { en: 'Rasterized with the real material colours, a fake sky reflection and highlights. Fast, but shadows and bounced light are missing.', mn: 'Жинхэнэ материалын өнгө, хуурамч тэнгэрийн тусгал, гялбаатайгаар растержуулна. Хурдан, гэхдээ сүүдэр болон ойсон гэрэл алга.', ja: '本物のマテリアルの色、空のニセ反射、ハイライトでラスタライズ。速いが、影や反射光（バウンス）はない。' },
      rendered: { en: 'Path traced (like Cycles): rays from the camera bounce around the scene. Real shadows, reflections and bounced light. Noisy at first, cleans up while you hold still.', mn: 'Path tracing (Cycles шиг): камераас гарсан цацраг үзэгдэл дотор ойно. Жинхэнэ сүүдэр, тусгал, ойсон гэрэл. Эхэндээ шуугиантай, хөдөлгөөнгүй байхад цэвэрширнэ.', ja: 'パストレーシング（Cyclesと同じ考え方）：カメラからの光線がシーンの中で跳ね返る。本物の影・反射・バウンス光。最初はノイズだらけで、止めておくときれいになる。' },
    };
    APP.anim(el, (t, dt) => {
      view.update(dt);
      const ctx = view.begin(mode === 'rendered' ? '#000' : '#1d2025');
      const g = view.g;
      if (mode === 'wire') {
        for (const it of items) view.wire(it.mesh, { M: it.M, color: it.floor ? 'rgba(200,210,220,.5)' : '#d6dde6', width: 1 });
      } else if (mode === 'solid' || mode === 'material') {
        const r = view._r || (view._r = new Raster(8, 8));
        r.resize(g.w * 0.75, g.h * 0.75);
        r.clear(0, 0, 0, 0);
        const eye = view.eyePos;
        const camL = V3.norm(V3.add(V3.sub(eye, view.target), [0, 0, 2]));
        for (const it of items) {
          const s = it.s;
          Raster.drawMesh(
            r,
            it.mesh,
            M4.mul(view.vp, it.M),
            (vi) => {
              const p = M4.point(it.M, it.mesh.v[vi]);
              const n = it.floor ? [0, 0, 1] : it.mesh.v[vi];
              return [n[0], n[1], n[2], p[0], p[1], p[2]];
            },
            (a) => {
              const n = V3.norm([a[0], a[1], a[2]]);
              if (mode === 'solid') {
                const k = 0.25 + 0.75 * Math.max(0, V3.dot(n, camL));
                const v = (it.floor ? 150 : 205) * k;
                return [v, v, v * 1.02];
              }
              const p = [a[3], a[4], a[5]];
              const alb = it.floor ? SCENE.floor(p) : s.albedo;
              const V = V3.norm(V3.sub(eye, p));
              const Ld = V3.norm(V3.sub(SCENE.lamp.c, p));
              const diff = Math.max(0, V3.dot(n, Ld));
              const H = V3.norm(V3.add(Ld, V));
              const spec = Math.pow(Math.max(0, V3.dot(n, H)), s && s.metal ? 60 : 25) * (s && s.metal ? 1 : 0.25);
              let c;
              if (s && s.metal) {
                const rf = V3.sub(V3.scale(n, 2 * V3.dot(n, V)), V);
                const sky = SCENE.sky(rf).map((x) => x * 2.2);
                c = alb.map((x, k) => x * (sky[k] + 0.1));
              } else c = alb.map((x) => x * (0.18 + 0.85 * diff));
              return c.map((x) => Math.min(255, Math.pow(Math.min(1, x + spec), 1 / 1.6) * 255));
            },
            { cull: true }
          );
        }
        r.present(ctx, 0, 0, g.w, g.h);
      } else {
        tracer.resize(g.w / 3.2, g.h / 3.2);
        tracer.camera(view.eyePos, view.target, view.fov, 3);
        tracer.step(view.dragging ? 1 : 2000);
        if (!view.dragging) tracer.step(2000);
        tracer.present(ctx, 0, 0, g.w, g.h, { denoise: tracer.count > 2 && tracer.count < 40 });
      }
      if (overlays) {
        if (mode !== 'wire') view.grid(5);
        view.axes(0.6, false, [0, 0, 0.002], 1.5);
        // selection outline + origins
        const s = SCENE.spheres[sel];
        const sc = view.project(s.c);
        if (sc) {
          const edge = view.project(V3.add(s.c, V3.scale(view.u || [0, 0, 1], s.r)));
          const rad = edge ? Math.hypot(edge.x - sc.x, edge.y - sc.y) : 20;
          ctx.strokeStyle = '#ffa64d';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(sc.x, sc.y, rad + 1, 0, Math.PI * 2);
          ctx.stroke();
        }
        SCENE.spheres.forEach((sp) => view.dot(sp.c, 3, '#ffa64d', '#000'));
        // light icon
        const lc = view.project(SCENE.lamp.c);
        if (lc) {
          ctx.strokeStyle = '#000';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(lc.x, lc.y, 7, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = '#ffe680';
          ctx.lineWidth = 1.5;
          ctx.stroke();
          view.line(SCENE.lamp.c, [SCENE.lamp.c[0], SCENE.lamp.c[1], 0], 'rgba(255,230,128,.4)', 1, [3, 3]);
        }
      }
      w.readout.innerHTML = `<p style="margin:0;font-size:13.5px">${L(DESC[mode])}</p>
      ${mode === 'rendered' ? `<div class="calc" style="margin-top:8px">${L({ en: 'samples per pixel', mn: 'пиксел бүрийн дээж', ja: '1ピクセルあたりのサンプル' })}: <b>${tracer.count}</b></div>` : ''}
      ${overlays ? '' : `<p style="margin:8px 0 0;font-size:12.5px;color:var(--dim)">${L({ en: 'Overlays off: this is closer to what a render shows.', mn: 'Overlays унтраалттай: рендерт харагдах зүйлд илүү ойр.', ja: 'オーバーレイなし：レンダリング結果に近い見た目。' })}</p>`}`;
    });
  }

  // ------------------------------------------------------------------ widget: 2D diagram of path tracing
  function rayDiagram(el) {
    const w = UI.frame(el, { aspect: 1.55 });
    const g = w.g;
    let spp = 1, bounces = 2, paths = [], pix = [], seed = 0, auto = true, timer = 0;
    const NP = 10;
    UI.slider(w.controls, { label: { en: 'Samples per pixel', mn: 'Пиксел бүрийн дээж', ja: '1ピクセルあたりのサンプル数' }, min: 0, max: 7, step: 1, value: 0, format: (v) => String(2 ** v), onInput: (v) => ((spp = 2 ** v), shoot()) });
    UI.slider(w.controls, { label: { en: 'Max bounces', mn: 'Хамгийн их ойлт', ja: '最大バウンス数' }, min: 0, max: 4, step: 1, value: bounces, digits: 0, onInput: (v) => ((bounces = v), shoot()) });
    const row = UI.row(w.controls);
    UI.button(row, { en: 'Shoot again', mn: 'Дахин харвах', ja: 'もう一度撃つ' }, () => shoot(), 'primary');
    UI.toggle(row, { label: { en: 'auto', mn: 'автомат', ja: '自動' }, value: true, onChange: (v) => (auto = v) });

    // 2D scene in units: x 0..16, y 0..10 (y up)
    const circles = [{ c: [9, 1.4], r: 1.4, alb: 0.75, col: [220, 70, 60] }, { c: [12.6, 1.2], r: 1.2, mirror: true, col: [210, 210, 220] }];
    const lamp = { c: [13.5, 8.6], r: 0.7 };
    const camP = [0.6, 4.2], planeX = 2.2, ph = 4.6; // image plane spans y in [4.2 - 2.3, 4.2 + 2.3]
    const rnd = () => Math.random();
    function hit2(o, d) {
      let best = Infinity, obj = null, n = null;
      for (const c of circles) {
        const ox = o[0] - c.c[0], oy = o[1] - c.c[1], b = ox * d[0] + oy * d[1], cc = ox * ox + oy * oy - c.r * c.r, disc = b * b - cc;
        if (disc < 0) continue;
        const t = -b - Math.sqrt(disc);
        if (t > 1e-3 && t < best) (best = t), (obj = c);
      }
      if (d[1] < 0) {
        const t = -o[1] / d[1];
        if (t > 1e-3 && t < best) (best = t), (obj = 'floor');
      }
      {
        const ox = o[0] - lamp.c[0], oy = o[1] - lamp.c[1], b = ox * d[0] + oy * d[1], cc = ox * ox + oy * oy - lamp.r * lamp.r, disc = b * b - cc;
        if (disc >= 0) {
          const t = -b - Math.sqrt(disc);
          if (t > 1e-3 && t < best) (best = t), (obj = 'lamp');
        }
      }
      if (!obj) return null;
      const p = [o[0] + d[0] * best, o[1] + d[1] * best];
      if (obj === 'floor') n = [0, 1];
      else if (obj === 'lamp') n = null;
      else n = [(p[0] - obj.c[0]) / obj.r, (p[1] - obj.c[1]) / obj.r];
      return { p, obj, n };
    }
    function path(o, d) {
      const pts = [o];
      let thr = 1;
      for (let b = 0; b <= bounces + 1; b++) {
        const h = hit2(o, d);
        if (!h) {
          const far = [o[0] + d[0] * 30, o[1] + d[1] * 30];
          pts.push(far);
          return { pts, val: b === 0 ? 0.25 : thr * 0.35, end: 'sky' };
        }
        pts.push(h.p);
        if (h.obj === 'lamp') return { pts, val: thr * 1, end: 'lamp' };
        if (b === bounces + 1) return { pts, val: 0, end: 'none' };
        if (h.obj === 'floor') thr *= 0.6;
        else if (h.obj.mirror) thr *= 0.9;
        else thr *= h.obj.alb;
        o = [h.p[0] + h.n[0] * 1e-3, h.p[1] + h.n[1] * 1e-3];
        if (h.obj !== 'floor' && h.obj.mirror) {
          const dn = d[0] * h.n[0] + d[1] * h.n[1];
          d = [d[0] - 2 * dn * h.n[0], d[1] - 2 * dn * h.n[1]];
        } else {
          // random direction in the hemisphere around the normal (2D, cosine-ish)
          const a = Math.asin(rnd() * 2 - 1);
          const ca = Math.cos(a), sa = Math.sin(a);
          d = [h.n[0] * ca - h.n[1] * sa, h.n[0] * sa + h.n[1] * ca];
        }
      }
      return { pts, val: 0, end: 'none' };
    }
    function shoot() {
      paths = [];
      pix = [];
      for (let i = 0; i < NP; i++) {
        let sum = 0;
        for (let s = 0; s < spp; s++) {
          const y = camP[1] + ph / 2 - ((i + rnd()) / NP) * ph;
          let d = [planeX - camP[0], y - camP[1]];
          const l = Math.hypot(...d);
          d = [d[0] / l, d[1] / l];
          const pth = path(camP, d);
          sum += pth.val;
          if (s < 3) paths.push({ ...pth, pixel: i });
        }
        pix.push(sum / spp);
      }
      seed++;
    }
    shoot();
    APP.anim(el, (t, dt) => {
      if (auto) {
        timer += dt;
        if (timer > 1.4) (timer = 0), shoot();
      }
      g.begin('#14161a');
      const ctx = g.ctx, s = Math.min(g.w / 16, g.h / 10.8);
      const P = (q) => [q[0] * s, g.h - (q[1] + 0.7) * s];
      // sky
      const fy = P([0, 0])[1];
      const grd = ctx.createLinearGradient(0, 0, 0, fy);
      grd.addColorStop(0, 'rgba(70,110,170,.38)');
      grd.addColorStop(1, 'rgba(70,110,170,.06)');
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, g.w, fy);
      UI.draw.text(ctx, L({ en: 'sky', mn: 'тэнгэр', ja: '空' }), g.w - 40, 14, '#8fb3e6', { size: 12 });
      // floor
      const f0 = P([0, 0]);
      ctx.fillStyle = '#3a3d44';
      ctx.fillRect(0, f0[1], g.w, g.h - f0[1]);
      // objects
      for (const c of circles) {
        const q = P(c.c);
        UI.draw.dot(ctx, q[0], q[1], c.r * s, `rgb(${c.col.join(',')})`);
        UI.draw.text(ctx, c.mirror ? L({ en: 'mirror', mn: 'толь', ja: '鏡' }) : L({ en: 'red ball', mn: 'улаан бөмбөг', ja: '赤い球' }), q[0], q[1], '#111', { align: 'center', size: 11, weight: 700 });
      }
      const lq = P(lamp.c);
      ctx.shadowColor = '#ffe680';
      ctx.shadowBlur = 25;
      UI.draw.dot(ctx, lq[0], lq[1], lamp.r * s, '#ffe680');
      ctx.shadowBlur = 0;
      UI.draw.text(ctx, L({ en: 'lamp', mn: 'чийдэн', ja: 'ライト' }), lq[0], lq[1] + lamp.r * s + 12, '#ffe680', { align: 'center', size: 12 });
      // rays
      for (const pth of paths) {
        const col = pth.end === 'lamp' ? 'rgba(255,224,102,.85)' : pth.end === 'sky' ? 'rgba(120,170,255,.6)' : 'rgba(150,150,150,.35)';
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        pth.pts.forEach((q, i) => {
          const r = P(q);
          i ? ctx.lineTo(...r) : ctx.moveTo(...r);
        });
        ctx.stroke();
        pth.pts.slice(1, -1).forEach((q) => {
          const r = P(q);
          UI.draw.dot(ctx, r[0], r[1], 2, col);
        });
      }
      // camera and image plane pixels
      const cq = P(camP);
      ctx.fillStyle = '#ddd';
      ctx.fillRect(cq[0] - 12, cq[1] - 9, 16, 18);
      UI.draw.text(ctx, L({ en: 'camera', mn: 'камер', ja: 'カメラ' }), 2, cq[1] + 22, '#ddd', { align: 'left', size: 11 });
      for (let i = 0; i < NP; i++) {
        const y0 = camP[1] + ph / 2 - (i / NP) * ph, y1 = y0 - ph / NP;
        const a = P([planeX, y0]), b = P([planeX, y1]);
        const v = Math.round(Math.pow(clamp(pix[i] || 0, 0, 1), 1 / 2.2) * 255);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(a[0] - 7, a[1], 14, b[1] - a[1]);
        ctx.strokeStyle = '#555';
        ctx.strokeRect(a[0] - 7, a[1], 14, b[1] - a[1]);
      }
      const tl = P([planeX, camP[1] + ph / 2]);
      UI.draw.text(ctx, L({ en: 'pixels', mn: 'пиксел', ja: 'ピクセル' }), tl[0], tl[1] - 10, '#ddd', { align: 'center', size: 11 });
      w.readout.innerHTML = `<div class="calc"><span style="color:#ffe066">━</span> ${L({ en: 'path reached the lamp → light', mn: 'зам чийдэнд хүрсэн → гэрэл', ja: '経路がライトに到達 → 明るい' })}<br><span style="color:#78aaff">━</span> ${L({ en: 'escaped to the sky → dim blue light', mn: 'тэнгэр рүү гарсан → бүдэг цэнхэр гэрэл', ja: '空へ抜けた → 弱い青い光' })}<br><span style="color:#999">━</span> ${L({ en: 'ran out of bounces → black', mn: 'ойлт дууссан → хар', ja: 'バウンス回数切れ → 黒' })}</div>
      <p style="font-size:12.5px;color:var(--dim);margin:8px 0 0">${L({ en: `Each pixel = average of ${spp} random path${spp > 1 ? 's' : ''}. Up to 3 paths per pixel are drawn.`, mn: `Пиксел бүр = ${spp} санамсаргүй замын дундаж. Пиксел бүрт 3 хүртэл замыг зурсан.`, ja: `各ピクセル＝${spp}本のランダムな経路の平均。描いているのは1ピクセルにつき最大3本。` })}</p>`;
    });
  }

  // ------------------------------------------------------------------ widget: path tracer with samples / bounces / denoise / passes
  function pathTracer(el) {
    const w = UI.frame(el, { aspect: 1.4, hint: { en: 'drag to move the camera (restarts sampling)', mn: 'чирж камерыг хөдөлгө (дээжлэлт дахин эхэлнэ)', ja: 'ドラッグでカメラを動かす（サンプリングがやり直しになる）' } });
    const view = new View3D(w.canvas, { g: w.g, dist: 6.8, yaw: -1.15, pitch: 0.3, target: [0.1, 0, 0.5], fov: 42 });
    let maxS = 64, bounces = 3, denoise = false, pass = 'combined', res = 3;
    UI.seg(w.controls, { label: { en: 'Max samples', mn: 'Хамгийн их дээж', ja: '最大サンプル数' }, options: [1, 4, 16, 64, 256, 1024].map((v) => [v, String(v)]), value: maxS, onChange: (v) => ((maxS = v), tracer.count > v && (tracer.key = '')) });
    UI.slider(w.controls, { label: 'Light Paths ▸ Max Bounces', min: 0, max: 5, step: 1, value: bounces, digits: 0, onInput: (v) => (bounces = v) });
    UI.toggle(w.controls, { label: { en: 'Denoise (guided by albedo + normal)', mn: 'Denoise (albedo + normal-аар чиглүүлсэн)', ja: 'デノイズ（アルベド＋法線をガイドに）' }, onChange: (v) => (denoise = v) });
    UI.seg(w.controls, { label: { en: 'Render pass', mn: 'Рендер давхарга (pass)', ja: 'レンダーパス' }, options: [['combined', 'Combined'], ['albedo', 'Albedo'], ['normal', 'Normal'], ['depth', 'Depth']], value: pass, onChange: (v) => (pass = v) });
    UI.seg(w.controls, { label: { en: 'Resolution %', mn: 'Нягтрал %', ja: '解像度 %' }, options: [[4, '25%'], [3, '33%'], [2, '50%']], value: res, onChange: (v) => (res = v) });
    const tracer = new Tracer();
    let t0 = performance.now(), lastCount = -1, elapsed = 0;
    APP.anim(el, (t, dt) => {
      view.update(dt);
      const ctx = view.begin('#000');
      tracer.resize(view.g.w / res, view.g.h / res);
      tracer.camera(view.eyePos, view.target, view.fov, bounces);
      if (tracer.count === 0) t0 = performance.now();
      const s0 = performance.now();
      // spend ~20 ms per frame sampling
      while (tracer.count < maxS && performance.now() - s0 < 20) tracer.step(maxS);
      if (tracer.count !== lastCount) elapsed = (performance.now() - t0) / 1000;
      lastCount = tracer.count;
      tracer.present(ctx, 0, 0, view.g.w, view.g.h, { pass, denoise });
      const noise = tracer.count ? 1 / Math.sqrt(tracer.count) : 1;
      w.readout.innerHTML = `<div class="calc">${L({ en: 'samples', mn: 'дээж', ja: 'サンプル' })}: <b>${tracer.count}</b> / ${maxS} · ${tracer.w}×${tracer.h} px · ${UI.f(elapsed, 1)} s<br>
      ${L({ en: 'rays so far', mn: 'нийт цацраг', ja: 'これまでの光線' })} ≈ <b>${(tracer.count * tracer.w * tracer.h * (2 + bounces * 2)).toLocaleString()}</b><br>
      ${L({ en: 'relative noise', mn: 'харьцангуй шуугиан', ja: '相対ノイズ' })} ∝ 1/√${tracer.count || 1} = <b>${UI.f(noise, 3)}</b></div>
      <div style="height:8px;background:#2a2e35;border-radius:4px;margin-top:6px"><div style="height:8px;border-radius:4px;background:var(--accent);width:${Math.min(100, (tracer.count / maxS) * 100)}%"></div></div>`;
    });
  }


  // ------------------------------------------------------------------ widget: fireflies from a caustic path, Clamp Indirect, Filter Glossy
  function fireflies(el) {
    const w = UI.frame(el, { aspect: 0.74, hint: { en: 'hover a pixel to see its samples', mn: 'пиксел дээр хулганаа аваачиж дээжийг нь хар', ja: 'ピクセルにホバーしてサンプルを見る' } });
    const IW = 112, IH = 72, N = IW * IH;
    const st = { spp: 64, r: 0.06, clampI: 0, filter: 0, caustics: true, view: 'render' };
    const restart = () => (dirty = true);
    let dirty = true;
    UI.seg(w.controls, { label: { en: 'Samples', mn: 'Дээж', ja: 'サンプル数' }, options: [4, 16, 64, 256, 1024].map((v) => [v, String(v)]), value: st.spp, onChange: (v) => ((st.spp = v), restart()) });
    UI.slider(w.controls, { label: { en: 'Lamp radius', mn: 'Чийдэнгийн радиус', ja: 'ライトの半径' }, min: 0.02, max: 0.5, step: 0.01, digits: 2, unit: ' m', value: st.r, onInput: (v) => ((st.r = v), restart()) });
    UI.slider(w.controls, { label: { en: 'Clamp Indirect (0 = off)', mn: 'Clamp Indirect (0 = унтраах)', ja: 'Clamp Indirect（0 = オフ）' }, min: 0, max: 20, step: 0.5, digits: 1, value: st.clampI, onInput: (v) => ((st.clampI = v), restart()) });
    UI.slider(w.controls, { label: 'Filter Glossy', min: 0, max: 1, step: 0.05, digits: 2, value: st.filter, onInput: (v) => ((st.filter = v), restart()) });
    UI.toggle(w.controls, { label: { en: 'Refractive Caustics', mn: 'Refractive Caustics', ja: 'Refractive Caustics（屈折コースティクス）' }, value: st.caustics, onChange: (v) => ((st.caustics = v), restart()) });
    UI.seg(w.controls, { label: { en: 'Show', mn: 'Харуулах', ja: '表示' }, options: [['render', L({ en: 'Render', mn: 'Рендер', ja: 'レンダー' })], ['ref', L({ en: 'Reference (∞ samples)', mn: 'Жишиг (∞ дээж)', ja: '正解（∞サンプル）' })]], value: st.view, onChange: (v) => (st.view = v) });

    // the scene, as per-pixel quantities: a glass ball on a floor, a small lamp up and to the right
    const BX = 60, BY = 30, BR = 13, SX = 46, SY = 50, SRX = 18, SRY = 9;
    const D = new Float32Array(N), Kb = new Float32Array(N), onBall = new Uint8Array(N);
    let K = new Float32Array(N), p = 0.01, sigma = 3;
    function geometry() {
      const soft = 1 + st.r * 14;
      for (let j = 0; j < IH; j++) for (let i = 0; i < IW; i++) {
        const k = j * IW + i, bx = (i - BX) / BR, by = (j - BY) / BR, br = Math.hypot(bx, by);
        if (br < 1) {
          onBall[k] = 1;
          const hl = 2.2 * Math.exp(-((i - (BX + 5)) ** 2 + (j - (BY - 6)) ** 2) / (2 * (0.8 + st.r * 4) ** 2));
          D[k] = 0.12 + 0.55 * br ** 4 + 0.22 * Math.max(0, by) + hl; // glass: dark middle, bright rim, the lamp's highlight
          continue;
        }
        onBall[k] = 0;
        const chk = ((i >> 3) + (j >> 3)) & 1 ? 0.5 : 0.42, light = 1 - 0.0035 * Math.hypot(i - 100, j - 0);
        const se = Math.hypot((i - SX) / SRX, (j - SY) / SRY);
        const inShadow = smooth(clamp((1.05 - se) * soft * 3, 0, 1));
        D[k] = chk * (0.15 + 0.85 * light * (1 - 0.88 * inShadow));
      }
    }
    const smooth = (t) => t * t * (3 - 2 * t);
    function caustic() {
      // the glass ball focuses the lamp into a small bright spot inside its shadow. Total energy stays the same, so a wider spot is dimmer.
      const s0 = 3 + st.r * 12, fg = st.filter * 9;
      sigma = Math.hypot(s0, fg);
      p = clamp(0.55 * (st.r / 0.5) ** 2, 0.0006, 0.55) * (1 + st.filter * 5) ** 2;
      p = Math.min(p, 0.8);
      const A = 75; // energy of the caustic, in "pixel × brightness"
      for (let j = 0; j < IH; j++) for (let i = 0; i < IW; i++) {
        const k = j * IW + i, d2 = (i - (SX + 2)) ** 2 + ((j - (SY - 1)) * 1.6) ** 2;
        const v = onBall[k] ? 0 : (A / (2 * Math.PI * sigma * sigma)) * Math.exp(-d2 / (2 * sigma * sigma));
        K[k] = st.caustics ? v : 0;
        Kb[k] = (A / (2 * Math.PI * s0 * s0)) * Math.exp(-d2 / (2 * s0 * s0)) * (onBall[k] ? 0 : 1); // unbiased, unfiltered
      }
    }
    const G = 0.07; // ordinary diffuse bounce light: noisy but well behaved
    const sum = new Float64Array(N);
    let n = 0, probe = (SY - 1) * IW + SX + 2;
    const probeSamples = [], probeHits = [];
    function reset() {
      geometry();
      caustic();
      sum.fill(0);
      n = 0;
      probeSamples.length = probeHits.length = 0;
    }
    function sampleOnce() {
      const c = st.clampI > 0 ? st.clampI : Infinity;
      for (let k = 0; k < N; k++) {
        const direct = D[k] * (0.7 + 0.6 * Math.random());
        let ind = onBall[k] ? 0 : 2 * G * Math.random();
        const hit = K[k] > 0 && Math.random() < p;
        if (hit) ind += K[k] / p; // a path that found the lamp through the glass: rare and huge
        const v = direct + Math.min(ind, c);
        sum[k] += v;
        if (k === probe && probeSamples.length < 160) probeSamples.push(v), probeHits.push(hit);
      }
      n++;
    }
    // expected values (what infinitely many samples converge to)
    const c = () => (st.clampI > 0 ? st.clampI : Infinity);
    function expected(k, clamped = true) {
      let e = D[k] + (onBall[k] ? 0 : G);
      if (!K[k]) return e;
      if (!clamped || !isFinite(c())) return e + K[k];
      // E[min(G' + K/p·hit, c)] ≈ p·min(K/p, c) + (1−p)·G'  (G' is small, so ignore its overlap)
      return D[k] + p * Math.min(K[k] / p + G, c()) + (1 - p) * G;
    }
    const truth = (k) => D[k] + (onBall[k] ? 0 : G) + Kb[k];

    const off = document.createElement('canvas');
    off.width = IW; off.height = IH;
    const ox = off.getContext('2d'), img = ox.createImageData(IW, IH);
    const disp = (x) => Math.round(255 * Math.min(1, Math.max(0, x)) ** (1 / 2.2));
    let lay = null, hover = null;
    UI.pointer(w.canvas, {
      hover: (x, y) => pick(x, y),
      down: (x, y) => pick(x, y),
      drag: (x, y) => pick(x, y),
    });
    function pick(x, y) {
      if (!lay) return;
      const i = Math.floor((x - lay.x) / lay.s), j = Math.floor((y - lay.y) / lay.s);
      if (i < 0 || j < 0 || i >= IW || j >= IH) return;
      const k = j * IW + i;
      if (k !== probe) { probe = k; probeSamples.length = probeHits.length = 0; hover = [i, j]; }
    }

    APP.anim(el, () => {
      if (dirty) { reset(); dirty = false; }
      const t0 = performance.now();
      while (n < st.spp && performance.now() - t0 < 14) sampleOnce();
      if (probeSamples.length < 160 && n >= st.spp) {
        // keep collecting samples for the hovered pixel even after the render is done
        const k = probe, cc = c();
        for (let q = 0; q < 8 && probeSamples.length < 160; q++) {
          let ind = onBall[k] ? 0 : 2 * G * Math.random();
          const hit = K[k] > 0 && Math.random() < p;
          if (hit) ind += K[k] / p;
          probeSamples.push(D[k] * (0.7 + 0.6 * Math.random()) + Math.min(ind, cc));
          probeHits.push(hit);
        }
      }
      // image
      let ff = 0;
      for (let k = 0; k < N; k++) {
        const v = st.view === 'ref' ? expected(k) : n ? sum[k] / n : 0;
        if (st.view !== 'ref' && n && v > truth(k) + 0.6) ff++;
        img.data[k * 4] = disp(v * 1.0); img.data[k * 4 + 1] = disp(v * 0.97); img.data[k * 4 + 2] = disp(v * 0.9); img.data[k * 4 + 3] = 255;
      }
      ox.putImageData(img, 0, 0);
      const g = w.g, ctx = g.ctx, W = g.w, H = g.h;
      g.begin(C.bg);
      const s = (W - 24) / IW, x0 = 12, y0 = 12;
      lay = { x: x0, y: y0, s };
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(off, x0, y0, IW * s, IH * s);
      ctx.imageSmoothingEnabled = true;
      const pi = probe % IW, pj = Math.floor(probe / IW);
      ctx.strokeStyle = C.accent; ctx.lineWidth = 2;
      ctx.strokeRect(x0 + pi * s - 1, y0 + pj * s - 1, s + 2, s + 2);

      // the probe pixel's samples, on a log scale
      const gy0 = y0 + IH * s + 34, gh = H - gy0 - 48, gx0 = 46, gw = W - gx0 - 14;
      const LOG = (v) => Math.log10(Math.max(0.01, v));
      const vMax = 3, vMin = -2;
      const Y = (v) => gy0 + gh - ((LOG(v) - vMin) / (vMax - vMin)) * gh;
      ctx.strokeStyle = C.grid2; ctx.lineWidth = 1; ctx.strokeRect(gx0, gy0, gw, gh);
      [0.01, 0.1, 1, 10, 100, 1000].forEach((v) => {
        UI.draw.line(ctx, gx0, Y(v), gx0 + gw, Y(v), C.grid, 1);
        UI.draw.text(ctx, v >= 1 ? String(v) : String(v), gx0 - 6, Y(v), C.dim, { size: 10, align: 'right' });
      });
      UI.draw.text(ctx, L({ en: 'value of each sample of the outlined pixel (log scale)', mn: 'хүрээлсэн пикселийн дээж бүрийн утга (лог масштаб)', ja: '枠で囲んだピクセルの各サンプルの値（対数目盛り）' }), gx0, gy0 - 10, C.text, { size: 11 });
      const bw = gw / 160;
      probeSamples.forEach((v, q) => {
        const big = probeHits[q];
        ctx.fillStyle = big ? C.yellow : '#7f8a99';
        ctx.fillRect(gx0 + q * bw, Y(v), Math.max(1, bw - 0.6), gy0 + gh - Y(v));
      });
      const ex = expected(probe), tr = truth(probe);
      UI.draw.line(ctx, gx0, Y(tr), gx0 + gw, Y(tr), C.cyan, 1.5, [5, 3]);
      UI.draw.text(ctx, L({ en: 'true pixel value', mn: 'пикселийн жинхэнэ утга', ja: 'ピクセルの本当の値' }) + ' ' + UI.f(tr, 2), gx0 + gw - 4, Y(tr) - 8, C.cyan, { size: 10, align: 'right', bg: C.bg });
      if (st.clampI > 0) {
        const cv = st.clampI + D[probe] * 1.3;
        UI.draw.line(ctx, gx0, Y(cv), gx0 + gw, Y(cv), C.x, 1.5);
        UI.draw.text(ctx, 'clamp', gx0 + 4, Y(cv) - 8, C.x, { size: 10, bg: C.bg });
      }

      // readout
      const hits = probeHits.filter(Boolean).length;
      const lostAll = (() => { let a = 0, b = 0; for (let k = 0; k < N; k++) if (Kb[k]) { a += Kb[k]; b += expected(k) - D[k] - (onBall[k] ? 0 : G); } return { a, b }; })();
      const kept = lostAll.a ? (100 * lostAll.b) / lostAll.a : 100;
      const est = n ? sum[probe] / n : 0;
      w.readout.innerHTML = `<div class="calc wrap">${L({ en: 'samples', mn: 'дээж', ja: 'サンプル' })}: <b>${n}</b> / ${st.spp} &nbsp; ${L({ en: 'chance a path finds the lamp through the glass', mn: 'зам шилээр дамжин чийдэнг олох магадлал', ja: '経路がガラス越しにライトを見つける確率' })}: p ≈ <b>${UI.f(100 * p, p < 0.01 ? 2 : 1)}%</b><br>
      ${L({ en: 'one such hit is worth', mn: 'ийм нэг тусалт', ja: 'その1回のヒットの値は' })} K/p ≈ <b>${UI.f(K[probe] / Math.max(p, 1e-9), 0)}</b>${L({ en: ' at this pixel', mn: ' (энэ пикселд)', ja: '（このピクセル）' })}</div>
      <div class="calc wrap">${L({ en: 'outlined pixel', mn: 'хүрээлсэн пиксел', ja: '枠のピクセル' })}: ${L({ en: 'estimate', mn: 'тооцоо', ja: '推定' })} <b>${UI.f(est, 2)}</b> · ${L({ en: 'converges to', mn: 'нийлэх утга', ja: '収束先' })} <b>${UI.f(ex, 2)}</b> · ${L({ en: 'truth', mn: 'жинхэнэ', ja: '本当' })} <b>${UI.f(tr, 2)}</b><br>
      ${L({ en: 'lamp hits in its last', mn: 'сүүлийн', ja: '直近' })} ${probeSamples.length} ${L({ en: 'samples', mn: 'дээжид чийдэн олсон', ja: 'サンプル中のヒット' })}: <b>${hits}</b></div>
      <div class="calc wrap ${ff > 0 || kept < 97 || st.filter > 0 ? '' : 'muted'}">${st.view === 'ref' ? '' : `${L({ en: 'fireflies (pixels far too bright)', mn: 'галт хорхой (хэт тод пиксел)', ja: 'ファイアフライ（明るすぎるピクセル）' })}: <b>${ff}</b><br>`}
      ${L({ en: 'caustic light kept (vs. the truth)', mn: 'үлдсэн caustic гэрэл (жинхэнэтэй харьцуулахад)', ja: '残ったコースティクスの光（本当の値と比べて）' })}: <b>${UI.f(kept, 0)}%</b>${!st.caustics ? ' — ' + L({ en: 'caustics are off: no noise, but the bright spot is gone', mn: 'caustics унтраалттай: шуугиангүй, гэхдээ тод толбо алга', ja: 'コースティクスがオフ：ノイズはないが、明るい点も消えた' }) : kept < 97 || st.filter > 0 ? ' — ' + L({ en: 'clean, but darker or blurrier than reality (biased)', mn: 'цэвэр, гэхдээ бодит байдлаас бараан эсвэл бүдэг (хазайлттай)', ja: 'きれいだが、現実より暗いかぼやけている（バイアスあり）' }) : ''}</div>`;
    });
  }

  // ------------------------------------------------------------------ text
  const settingsTable = {
    en: [['Render Engine', 'EEVEE (rasterized, fast), Cycles (path traced, physically accurate), Workbench (viewport look).'], ['Samples', 'Light paths per pixel. Separate values for the viewport and for the final render.'], ['Noise Threshold', 'Adaptive sampling: stop working on pixels that are already clean.'], ['Denoise', 'Clean the remaining noise with OpenImageDenoise or OptiX.'], ['Light Paths ▸ Max Bounces', 'How many times light may bounce (total, diffuse, glossy, transmission…). More = more realistic and slower.'], ['Resolution', 'Output Properties ▸ Format: pixel size and percentage.'], ['Device', 'CPU or GPU. Enable your graphics card in Preferences ▸ System.']],
    mn: [['Render Engine', 'EEVEE (растержуулсан, хурдан), Cycles (path tracing, физикийн хувьд нарийвчлалтай), Workbench (viewport-ийн харагдац).'], ['Samples', 'Пиксел бүрийн гэрлийн замын тоо. Viewport ба эцсийн рендерт тусдаа утгатай.'], ['Noise Threshold', 'Дасан зохицох дээжлэлт: аль хэдийн цэвэр болсон пикселүүдийг зогсооно.'], ['Denoise', 'Үлдсэн шуугианыг OpenImageDenoise эсвэл OptiX-ээр цэвэрлэнэ.'], ['Light Paths ▸ Max Bounces', 'Гэрэл хэдэн удаа ойж болох (нийт, diffuse, glossy, transmission…). Их байх тусам бодит, удаан.'], ['Resolution', 'Output Properties ▸ Format: пикселийн хэмжээ ба хувь.'], ['Device', 'CPU эсвэл GPU. График картаа Preferences ▸ System-д идэвхжүүл.']],
    ja: [['Render Engine', 'EEVEE（ラスタライズ、速い）、Cycles（パストレーシング、物理的に正確）、Workbench（ビューポートの見た目）。'], ['Samples', '1ピクセルあたりの光の経路の数。ビューポート用と最終レンダー用で別の値。'], ['Noise Threshold', '適応サンプリング：すでにきれいなピクセルの計算を打ち切る。'], ['Denoise', '残ったノイズを OpenImageDenoise や OptiX で消す。'], ['Light Paths ▸ Max Bounces', '光が何回まで跳ね返れるか（合計・Diffuse・Glossy・Transmission…）。多いほどリアルで遅い。'], ['Resolution', 'Output Properties ▸ Format：ピクセル数とパーセンテージ。'], ['Device', 'CPUかGPU。Preferences ▸ System でグラフィックスカードを有効にする。']],
  };
  const tbl = (lang) => `<table class="t"><tr><th>${{ en: 'Setting', mn: 'Тохиргоо', ja: '設定' }[lang]}</th><th>${{ en: 'What it means', mn: 'Утга', ja: '意味' }[lang]}</th></tr>${settingsTable[lang].map(([a, b]) => `<tr><td><b>${a}</b></td><td>${b}</td></tr>`).join('')}</table>`;

  const body = {
    en: `
<h2>Two different jobs</h2>
<p>Blender draws your scene in two very different ways:</p>
<ul><li>The <strong>viewport</strong> is the interactive window you work in. It has to redraw instantly, 30–60+ times per second, every time you move something. So it uses fast tricks: rasterization (chapters 6–8), simplified lighting, and extra helper drawings.</li>
<li>A <strong>render</strong> is the final image (or the frames of an animation), made from the <em>active camera</em>, at the resolution you choose, with the highest quality settings. One frame can take seconds or hours. In Blender you start it with <kbd>F12</kbd>.</li></ul>
<div data-w="viewportModes"></div>
${box('try', 'en', `<p>Switch between the four shading modes. In <b>Rendered</b>, keep the view still and watch the image clean up; drag, and it starts over, noisy. Then turn off <b>Overlays</b>: the grid, axis lines, origin dots, orange outline and lamp icon all disappear. None of them ever appear in a render.</p>`)}
<h3>The four viewport shading modes</h3>
<ul>
<li><b>Wireframe</b>: only edges. Fast, see-through, shows the topology.</li>
<li><b>Solid</b>: simple studio lighting or a MatCap. Ignores materials and scene lights. The usual mode for modeling.</li>
<li><b>Material Preview</b>: EEVEE with a built-in HDRI environment. Shows your materials and textures, but by default not your own lights.</li>
<li><b>Rendered</b>: uses the scene's real render engine (EEVEE or Cycles), lights and world. Most accurate, slowest.</li></ul>
<p><strong>Overlays</strong> (grid, 3D cursor, origins, outlines, bones, light and camera icons) and <strong>gizmos</strong> (move/rotate handles, the navigation ball) are drawn on top of the viewport to help you work. They are not part of the scene and are never rendered.</p>

<h2>Two ways to make an image</h2>
<h3>Rasterization (EEVEE, Workbench, games)</h3>
<p>Start from the triangles and project them onto the screen (chapters 6–8). Very fast. But each pixel only knows about its own triangle and the light sources; it doesn't know what the rest of the scene looks like. Shadows, reflections and light bouncing off walls have to be faked with extra techniques: shadow maps, screen-space reflections, light probes, ambient occlusion. EEVEE is very good at these tricks, and newer versions also use some ray tracing.</p>
<h3>Ray tracing and path tracing (Cycles, film)</h3>
<p>Go the other way. Start at the camera and, for each pixel, shoot a ray into the scene (chapter 3's lines, in reverse). Where it hits a surface, ask: how much light arrives here? To answer, shoot more rays: toward the lights (is something blocking them? → shadows) and in random directions (what's around? → light bouncing from walls, the sky, coloured objects). Following these random paths of light is called <strong>path tracing</strong>. Because it imitates how real light behaves, soft shadows, reflections, refraction, colour bleeding and caustics all appear naturally.</p>
<div data-w="rayDiagram"></div>
${box('try', 'en', `<p>Start with <b>1 sample per pixel</b>. Each pixel gets one random path, which either finds the lamp (bright) or doesn't (dark). That random speckle is <strong>noise</strong>. Raise the samples and the averages settle down. Set <b>Max bounces</b> to 0: only paths that see the lamp directly count, so shadows go pitch black. With more bounces, light reflects off the floor into the shadows.</p>`)}

<h2>Samples, noise and denoising</h2>
<p>Each pixel's colour is the <em>average</em> of many random light paths, called <strong>samples</strong>. The noise shrinks slowly: <b>4× more samples gives only half the noise</b>, because the error falls like <span class="m">1/√samples</span>. That is why clean renders take so long. Two tools help:</p>
<ul><li><b>Adaptive sampling</b> (Noise Threshold): stop sampling pixels that are already clean.</li>
<li><b>Denoising</b>: a filter (in Blender, the AI-based OpenImageDenoise or OptiX) that guesses the clean image from the noisy one. It is guided by extra images called <strong>passes</strong>, such as albedo (pure surface colour) and normals, so it keeps the edges sharp.</li></ul>
<div data-w="pathTracer"></div>
${box('try', 'en', `<ul><li>Watch the sample counter climb and the noise fall. Compare 16 samples with and without <b>Denoise</b>.</li>
<li>Look at the <b>Albedo</b> and <b>Normal</b> passes: they are noise-free, and they are the hints the denoiser uses. <b>Depth</b> is the z-buffer from chapter 7.</li>
<li>Change <b>Max Bounces</b> from 0 to 4: the shadows fill with bounced light, the floor near the red ball turns a little red (colour bleeding), and the mirror ball starts showing the other balls.</li></ul>`)}

<h2>Light paths, bounces and fireflies</h2>
<p>Every sample is a <strong>light path</strong>: camera → surface → surface → … → light. Renderers name each bounce by the kind of scattering that happened there, because each kind behaves differently:</p>
<ul><li><b>Diffuse</b>: a matte surface sent the ray off in a random direction. Gives soft bounce light and colour bleeding.</li>
<li><b>Glossy</b>: a mirror-like reflection, sharp or blurred by roughness.</li>
<li><b>Transmission</b>: the ray went through glass or water and was bent (refraction).</li>
<li><b>Volume</b> and <b>Transparent</b>: scattering inside smoke, and passing through alpha-transparent parts such as leaf cards.</li></ul>
<p>Cycles lets you limit each kind separately under <b>Light Paths ▸ Max Bounces</b> (defaults: Total 12, Diffuse 4, Glossy 4, Transmission 12, Volume 0, Transparent 8). A path that runs out of bounces just stops and adds nothing, so a limit that is too low shows up as a specific mistake: black glass (Transmission too low, the ray never gets out of a thick bottle), dark mirror-in-mirror, or black leaves (Transparent too low). Each extra diffuse bounce usually adds less than the last, which is why 4 is enough for most rooms.</p>
<h3>Why some pixels explode</h3>
<p>A path tracer is fair on average, but not every path is equally easy to find. Light that goes <em>lamp → glass → floor → camera</em> (a <strong>caustic</strong>, the bright spot under a glass) can only be found by luck: from the floor the ray bounces in a random direction and must happen to go through the glass and hit the lamp. If that happens with a small probability p, the renderer must count each lucky hit as worth K / p, where K is the true light, so that the average still comes out right:</p>
<div class="eq">estimate = (1/n) · Σ samples &nbsp;&nbsp; mean = K &nbsp;&nbsp; relative noise = √((1 − p) / (p · n))</div>
<p>With p = 0.8% and 64 samples, most pixels find the lamp zero times (too dark) and a few find it once and get K / (p·n), many times too bright. Those lonely white dots are <strong>fireflies</strong>. They fade like 1/√n, so to get the noise down to 10% you would need about 100 / p ≈ 12,000 samples. The denoiser does not help much either: a single white dot looks like detail, not noise.</p>
<p>The cures all make the rare path less rare or less extreme, and most of them trade a little truth for a lot less noise. An image that is clean but systematically wrong is called <strong>biased</strong>:</p>
<ul><li><b>Bigger lights</b>: a bigger target raises p. Free and physically right, often the best fix.</li>
<li><b>Clamp Indirect</b>: no single bounced sample may be brighter than c. Fireflies vanish, but the light they carried is lost, so caustics and bright bounce light get darker.</li>
<li><b>Filter Glossy</b>: after a diffuse bounce, treat sharp glossy surfaces as slightly rough. The target gets bigger (p rises) and the caustic gets blurrier, but its total light is kept.</li>
<li><b>Caustics off</b>: skip these paths entirely. No noise, and no bright spot at all.</li></ul>
<div data-w="fireflies"></div>
${box('try', 'en', `<ul><li>At 64 samples, look at the shadow of the glass ball: a sprinkle of white dots. The graph shows the outlined pixel’s samples: most are tiny, and once in a while a yellow one is a hundred times taller.</li>
<li>Switch to <b>Reference</b> to see what the answer should be: a soft bright spot. Back in <b>Render</b>, step the samples up to 1024: the spot appears, still grainy.</li>
<li>Set <b>Clamp Indirect</b> to 2: clean, but the readout says most of the caustic light is gone. At 10 (Blender’s default) the image keeps more light and is noisier.</li>
<li>Instead, raise <b>Filter Glossy</b> to 0.5, or make the lamp bigger: the noise drops and all the light stays, spread over a softer spot.</li></ul>`)}

<h2>Render settings you'll meet</h2>
${tbl('en')}
<h3>Colour management</h3>
<p>Real light has no upper limit: a lamp can be 1000× brighter than a wall. A screen can only show values from 0 to 255. The <strong>view transform</strong> (AgX by default in recent Blender, previously Filmic) squeezes that huge range into what a display can show, the way camera film does, so bright lights fade softly into white instead of clipping harshly. “Standard” simply cuts everything above 1. The demo above uses a simple curve of the same kind.</p>
${box('blender', 'en', `<ul>
<li><kbd>Z</kbd> opens the shading pie menu (Wireframe / Solid / Material Preview / Rendered). <kbd>Shift</kbd>+<kbd>Z</kbd> toggles wireframe.</li>
<li>In the viewport header, the <b>Overlays</b> and <b>Gizmos</b> dropdowns control the helper drawings. Solid mode's look is set in the <b>Shading</b> dropdown (Lighting: Studio / MatCap / Flat; Color: Material / Object / Random…).</li>
<li><kbd>F12</kbd> renders the current frame from the active camera; <kbd>Ctrl</kbd>+<kbd>F12</kbd> renders the animation. Save a still from the render window with <b>Image ▸ Save As</b>.</li>
<li><b>Render Properties</b> (camera-back icon): engine, samples, denoising, light paths. <b>Output Properties</b> (printer icon): resolution, frame range, file format.</li>
<li>For animations, render to an image sequence (PNG or EXR) rather than straight to a video file: a crash then won't throw away the whole render.</li>
<li><kbd>Ctrl</kbd>+<kbd>B</kbd> in camera view sets a <b>render region</b> so you can test just part of the image.</li>
<li>Fireflies: Render Properties ▸ Light Paths ▸ <b>Clamping</b> (Direct 0 = off, Indirect 10 by default) and <b>Caustics</b> (Filter Glossy 1.0, Reflective, Refractive). Try a bigger light or Filter Glossy first; clamp last, and watch what gets darker.</li></ul>`)}
${box('key', 'en', `<p>Viewport = fast interactive preview plus helper overlays. Render = final image from the camera. Rasterizers (EEVEE) project triangles onto pixels; path tracers (Cycles) trace light from the pixels back into the scene and average many noisy samples. Each kind of bounce (diffuse, glossy, transmission…) has its own limit; rare but bright paths such as caustics make fireflies, which clamping, Filter Glossy or bigger lights remove at the cost of a little bias.</p>`)}`,

    mn: `
<h2>Хоёр өөр ажил</h2>
<p>Blender таны үзэгдлийг огт өөр хоёр аргаар зурдаг:</p>
<ul><li><strong>Viewport</strong> бол таны ажилладаг интерактив цонх. Та юм хөдөлгөх бүрт секундэд 30–60+ удаа тэр даруй дахин зурагдах ёстой. Тиймээс хурдан заль ашигладаг: растержуулалт (6–8-р бүлэг), хялбаршуулсан гэрэлтүүлэг, туслах нэмэлт зураглал.</li>
<li><strong>Рендер</strong> (render) бол <em>идэвхтэй камераас</em>, таны сонгосон нягтралаар, хамгийн өндөр чанарын тохиргоотой гаргасан эцсийн зураг (эсвэл анимацийн кадрууд). Нэг кадр хэдэн секундээс хэдэн цаг хүртэл үргэлжилж болно. Blender-т <kbd>F12</kbd>-оор эхлүүлнэ.</li></ul>
<div data-w="viewportModes"></div>
${box('try', 'mn', `<p>Дөрвөн сүүдэрлэлтийн горимын хооронд шилж. <b>Rendered</b> горимд харагдацыг хөдөлгөлгүй байлгаад зураг цэвэршихийг хар. Чирвэл шуугиантайгаар дахин эхэлнэ. Дараа нь <b>Overlays</b>-ийг унтраа: тор, тэнхлэгийн шугам, эх цэгүүд, улбар шар хүрээ, гэрлийн дүрс бүгд алга болно. Тэдгээрийн аль нь ч рендерт хэзээ ч гарахгүй.</p>`)}
<h3>Viewport-ийн дөрвөн сүүдэрлэлтийн горим</h3>
<ul>
<li><b>Wireframe</b>: зөвхөн ирмэгүүд. Хурдан, нэвт харагдана, топологийг харуулна.</li>
<li><b>Solid</b>: энгийн студи гэрэлтүүлэг эсвэл MatCap. Материал болон үзэгдлийн гэрлийг үл тооно. Загварчлалын ердийн горим.</li>
<li><b>Material Preview</b>: суулгасан HDRI орчинтой EEVEE. Материал, текстурыг харуулна, гэхдээ анхдагчаар таны өөрийн гэрлийг биш.</li>
<li><b>Rendered</b>: үзэгдлийн жинхэнэ рендер хөдөлгүүр (EEVEE эсвэл Cycles), гэрэл, world-ийг ашиглана. Хамгийн нарийвчлалтай, хамгийн удаан.</li></ul>
<p><strong>Overlays</strong> (тор, 3D курсор, эх цэг, хүрээ, яс, гэрэл болон камерын дүрс) ба <strong>gizmos</strong> (зөөх/эргүүлэх бариул, навигацийн бөмбөлөг) нь ажиллахад туслах зорилгоор viewport-ийн дээр зурагддаг. Тэд үзэгдлийн хэсэг биш тул хэзээ ч рендерлэгддэггүй.</p>

<h2>Зураг гаргах хоёр арга</h2>
<h3>Растержуулалт (EEVEE, Workbench, тоглоом)</h3>
<p>Гурвалжнуудаас эхэлж, тэднийг дэлгэц рүү проекцлоно (6–8-р бүлэг). Маш хурдан. Гэвч пиксел бүр зөвхөн өөрийн гурвалжин ба гэрлийн эх үүсвэрүүдийг л мэднэ. Үзэгдлийн бусад хэсэг ямар харагдахыг мэдэхгүй. Сүүдэр, тусгал, хананаас ойсон гэрлийг нэмэлт аргуудаар дуурайх хэрэгтэй: shadow map, screen-space reflection, light probe, ambient occlusion. EEVEE эдгээр заль мэхэнд маш сайн бөгөөд шинэ хувилбарууд нь бас зарим ray tracing ашигладаг.</p>
<h3>Ray tracing ба path tracing (Cycles, кино)</h3>
<p>Эсрэг замаар явна. Камераас эхлээд пиксел бүрт үзэгдэл рүү цацраг харвана (3-р бүлгийн шугамуудыг урвуугаар). Гадаргууг тусах газарт «энд хэр их гэрэл ирж байна вэ?» гэж асууна. Хариулахын тулд дахиад цацраг харвана: гэрэл рүү (ямар нэг зүйл хаагдаж байна уу? → сүүдэр) болон санамсаргүй чиглэлд (эргэн тойронд юу байна? → хана, тэнгэр, өнгөт объектоос ойсон гэрэл). Гэрлийн эдгээр санамсаргүй замыг дагахыг <strong>path tracing</strong> гэнэ. Жинхэнэ гэрлийн үйлдлийг дуурайдаг тул зөөлөн сүүдэр, тусгал, хугарал, өнгө шилжилт (color bleeding), каустик бүгд байгалиасаа гарч ирнэ.</p>
<div data-w="rayDiagram"></div>
${box('try', 'mn', `<p><b>Пиксел бүрт 1 дээж</b>-ээс эхэл. Пиксел бүр нэг санамсаргүй зам авах ба тэр нь чийдэнг олох (гэрэлтэй) эсвэл олохгүй (харанхуй). Тэр санамсаргүй толбо бол <strong>шуугиан</strong> (noise). Дээжийг өсгөвөл дундаж тогтворжино. <b>Хамгийн их ойлт</b>-ыг 0 болго: зөвхөн чийдэнг шууд харсан зам тоологдох тул сүүдэр тас хар болно. Ойлт нэмбэл гэрэл шалнаас ойж сүүдэр рүү орно.</p>`)}

<h2>Дээж, шуугиан ба шуугиан арилгах</h2>
<p>Пиксел бүрийн өнгө бол <strong>дээж</strong> (sample) гэж нэрлэгдэх олон санамсаргүй гэрлийн замын <em>дундаж</em>. Шуугиан удаан буурна: <b>4 дахин олон дээж зөвхөн 2 дахин бага шуугиан өгнө</b>, учир нь алдаа <span class="m">1/√дээж</span> шиг буурдаг. Тиймээс цэвэр рендер удаан болдог. Хоёр хэрэгсэл тусална:</p>
<ul><li><b>Дасан зохицох дээжлэлт</b> (Noise Threshold): аль хэдийн цэвэр болсон пикселүүдийг дээжлэхээ зогсооно.</li>
<li><b>Denoising</b> (шуугиан арилгах): шуугиантай зургаас цэвэр зургийг таамагладаг шүүлтүүр (Blender-т AI дээр суурилсан OpenImageDenoise эсвэл OptiX). Albedo (гадаргуугийн цэвэр өнгө), normal гэх мэт <strong>давхарга</strong> (pass) гэж нэрлэгдэх нэмэлт зургуудаар чиглүүлэгддэг тул ирмэгүүд хурц хэвээр үлдэнэ.</li></ul>
<div data-w="pathTracer"></div>
${box('try', 'mn', `<ul><li>Дээжийн тоолуур өсөж, шуугиан буурахыг хар. 16 дээжийг <b>Denoise</b>-тэй, үгүйгээр харьцуул.</li>
<li><b>Albedo</b>, <b>Normal</b> давхаргуудыг хар: шуугиангүй бөгөөд denoiser ашигладаг сэжүүрүүд нь эд юм. <b>Depth</b> бол 7-р бүлгийн z-буфер.</li>
<li><b>Max Bounces</b>-ийг 0-оос 4 болго: сүүдэр ойсон гэрлээр дүүрч, улаан бөмбөгний ойрх шал бага зэрэг улайж (color bleeding), толин бөмбөг бусад бөмбөгийг тусгаж эхэлнэ.</li></ul>`)}

<h2>Гэрлийн зам, ойлт ба галт хорхой</h2>
<p>Дээж бүр нэг <strong>гэрлийн зам</strong>: камер → гадаргуу → гадаргуу → … → гэрэл. Рендерлэгч ойлт бүрийг тэнд ямар төрлийн сарнилт болсноор нэрлэдэг, учир нь төрөл бүр өөрөөр ажилладаг:</p>
<ul><li><b>Diffuse</b>: бүдэг гадаргуу цацрагийг санамсаргүй чиглэлд илгээсэн. Зөөлөн ойсон гэрэл ба өнгө нэвчилт өгнө.</li>
<li><b>Glossy</b>: толь шиг ойлт, хурц эсвэл барзгар байдлаас болж бүдэг.</li>
<li><b>Transmission</b>: цацраг шил, усаар нэвтэрч хугарсан (refraction).</li>
<li><b>Volume</b> ба <b>Transparent</b>: утаан доторх сарнилт, навчны карт шиг alpha-тай тунгалаг хэсгээр нэвтрэх.</li></ul>
<p>Cycles төрөл бүрийг <b>Light Paths ▸ Max Bounces</b>-д тусад нь хязгаарлах боломж өгнө (анхдагч: Total 12, Diffuse 4, Glossy 4, Transmission 12, Volume 0, Transparent 8). Ойлт нь дууссан зам зүгээр л зогсож, юу ч нэмэхгүй, тиймээс хэт бага хязгаар тодорхой алдаа болж харагдана: хар шил (Transmission бага, цацраг зузаан савнаас гарч чадахгүй), толин дотор харанхуй толь, эсвэл хар навч (Transparent бага). Нэмэлт diffuse ойлт бүр өмнөхөөсөө бага нэмдэг тул ихэнх өрөөнд 4 хангалттай.</p>
<h3>Зарим пиксел яагаад «тэсэрдэг» вэ</h3>
<p>Path tracer дунджаараа шударга, гэхдээ бүх замыг адилхан амархан олдоггүй. <em>Гэрэл → шил → шал → камер</em> гэж явдаг гэрэл (<strong>caustic</strong>, шилэн савны доорх тод толбо) зөвхөн азаар олдоно: шалнаас цацраг санамсаргүй чиглэлд ойгоод шилээр дамжин чийдэнг онох ёстой. Энэ нь бага p магадлалтай бол дундаж зөв гарахын тулд азтай тусалт бүрийг K / p гэж тоолох ёстой (K бол жинхэнэ гэрэл):</p>
<div class="eq">тооцоо = (1/n) · Σ дээж &nbsp;&nbsp; дундаж = K &nbsp;&nbsp; харьцангуй шуугиан = √((1 − p) / (p · n))</div>
<p>p = 0.8%, 64 дээжтэй үед ихэнх пиксел чийдэнг нэг ч удаа олохгүй (хэт бараан), цөөхөн нь нэг удаа олж K / (p·n) буюу хэд дахин хэт тод болно. Тэр ганц нэг цагаан цэгүүд бол <strong>галт хорхой</strong> (firefly). Тэд 1/√n-ээр л бүдгэрнэ, шуугианыг 10% болгоход ойролцоогоор 100 / p ≈ 12,000 дээж хэрэгтэй. Denoiser ч төдийлөн тусалдаггүй: ганц цагаан цэг шуугиан биш, нарийн ширийн мэт харагдана.</p>
<p>Бүх эмчилгээ ховор замыг бага ховор эсвэл бага туйлширсан болгоно, ихэнх нь бага зэрэг үнэнийг их хэмжээний шуугианаар солино. Цэвэр боловч системтэйгээр буруу зургийг <strong>хазайлттай</strong> (biased) гэнэ:</p>
<ul><li><b>Том гэрэл</b>: том бай p-г өсгөнө. Үнэгүй, физикийн хувьд зөв, ихэвчлэн хамгийн сайн шийдэл.</li>
<li><b>Clamp Indirect</b>: ойсон нэг ч дээж c-ээс тод байж болохгүй. Галт хорхой алга болох ч тэдний авч явсан гэрэл алдагдаж, caustic ба тод ойсон гэрэл бараан болно.</li>
<li><b>Filter Glossy</b>: diffuse ойлтын дараа хурц glossy гадаргууг бага зэрэг барзгар гэж үзнэ. Бай томорч (p өснө), caustic бүдэг болох ч нийт гэрэл хадгалагдана.</li>
<li><b>Caustics унтраах</b>: эдгээр замыг бүр алгасна. Шуугиангүй, гэхдээ тод толбо ч үгүй.</li></ul>
<div data-w="fireflies"></div>
${box('try', 'mn', `<ul><li>64 дээжтэй үед шилэн бөмбөлгийн сүүдрийг хар: цагаан цэгүүд цацагдсан. График хүрээлсэн пикселийн дээжийг харуулна: ихэнх нь жижиг, хааяа нэг шар нь зуу дахин өндөр.</li>
<li><b>Жишиг</b> руу шилжиж хариу ямар байх ёстойг хар: зөөлөн тод толбо. <b>Рендер</b> руу буцаж дээжийг 1024 болго: толбо гарч ирэх ч мөхлөгтэй хэвээр.</li>
<li><b>Clamp Indirect</b>-ыг 2 болго: цэвэр, гэхдээ caustic гэрлийн ихэнх нь алга болсныг readout хэлнэ. 10 (Blender-ийн анхдагч) үед илүү их гэрэл үлдэж, илүү шуугиантай.</li>
<li>Оронд нь <b>Filter Glossy</b>-г 0.5 болгох, эсвэл чийдэнг томруул: шуугиан буурч, бүх гэрэл хадгалагдан, илүү зөөлөн толбонд тархана.</li></ul>`)}

<h2>Тааралдах рендерийн тохиргоонууд</h2>
${tbl('mn')}
<h3>Өнгөний менежмент</h3>
<p>Жинхэнэ гэрэлд дээд хязгаар байхгүй: чийдэн ханаас 1000 дахин гэрэлтэй байж болно. Дэлгэц зөвхөн 0-ээс 255 хүртэл утга харуулна. <strong>View transform</strong> (сүүлийн үеийн Blender-т анхдагчаар AgX, өмнө нь Filmic) тэр асар том мужийг дэлгэцийн харуулж чадах хэмжээнд камерын хальс шиг шахдаг тул хурц гэрэл огцом тасрахын оронд зөөлөн цайрна. «Standard» нь 1-ээс дээш бүхнийг зүгээр л тасална. Дээрх жишээ ижил төрлийн энгийн муруй ашигладаг.</p>
${box('blender', 'mn', `<ul>
<li><kbd>Z</kbd> нь сүүдэрлэлтийн pie цэсийг нээнэ (Wireframe / Solid / Material Preview / Rendered). <kbd>Shift</kbd>+<kbd>Z</kbd> нь wireframe-ийг асааж унтраана.</li>
<li>Viewport-ийн толгой дахь <b>Overlays</b>, <b>Gizmos</b> цэс туслах зураглалыг удирдана. Solid горимын харагдацыг <b>Shading</b> цэсэнд тохируулна (Lighting: Studio / MatCap / Flat; Color: Material / Object / Random…).</li>
<li><kbd>F12</kbd> нь идэвхтэй камераас одоогийн кадрыг рендерлэнэ. <kbd>Ctrl</kbd>+<kbd>F12</kbd> анимацийг рендерлэнэ. Рендерийн цонхноос <b>Image ▸ Save As</b>-аар хадгална.</li>
<li><b>Render Properties</b> (камерын арын дүрс): хөдөлгүүр, дээж, denoising, light paths. <b>Output Properties</b> (принтерийн дүрс): нягтрал, кадрын муж, файлын формат.</li>
<li>Анимацийг видео файл руу шууд бус, зургийн дараалал (PNG эсвэл EXR) болгон рендерлэ: тэгвэл программ гацсан ч бүх рендер үрэгдэхгүй.</li>
<li>Камерын харагдацад <kbd>Ctrl</kbd>+<kbd>B</kbd> нь <b>render region</b> тогтоож, зургийн зөвхөн хэсгийг туршиж болно.</li>
<li>Галт хорхой: Render Properties ▸ Light Paths ▸ <b>Clamping</b> (Direct 0 = унтраалттай, Indirect анхдагчаар 10) ба <b>Caustics</b> (Filter Glossy 1.0, Reflective, Refractive). Эхлээд том гэрэл эсвэл Filter Glossy туршаад, clamp-ыг хамгийн сүүлд хэрэглэж, юу бараан болж байгааг ажигла.</li></ul>`)}
${box('key', 'mn', `<p>Viewport = туслах overlay-тэй хурдан интерактив урьдчилсан харагдац. Рендер = камераас гаргасан эцсийн зураг. Растержуулагч (EEVEE) гурвалжнуудыг пиксел рүү проекцлоно. Path tracer (Cycles) пикселээс үзэгдэл рүү гэрлийг мөшгөж, олон шуугиантай дээжийг дундажлана. Ойлтын төрөл бүр (diffuse, glossy, transmission…) өөрийн хязгаартай; caustic шиг ховор боловч тод зам галт хорхой үүсгэдэг бөгөөд clamp, Filter Glossy эсвэл том гэрэл бага зэрэг хазайлтын үнээр тэднийг арилгана.</p>`)}`,

    ja: `
<h2>2つの別々の仕事</h2>
<p>Blenderは、シーンをまったく違う2つの方法で描きます：</p>
<ul><li><strong>ビューポート</strong>は、作業するためのインタラクティブな画面です。何かを動かすたびに、1秒に30〜60回以上、すぐに描き直さなければなりません。だから速い工夫を使います。ラスタライズ（第6〜8章）、簡略化したライティング、作業用の補助表示などです。</li>
<li><strong>レンダリング</strong>は、<em>アクティブカメラ</em>から、選んだ解像度と最高品質の設定で作る最終的な画像（またはアニメーションのフレーム）です。1フレームに数秒〜数時間かかることもあります。Blenderでは <kbd>F12</kbd> で開始します。</li></ul>
<div data-w="viewportModes"></div>
${box('try', 'ja', `<p>4つのシェーディングモードを切り替えてみよう。<b>Rendered</b> では視点を止めたままにすると、画像がだんだんきれいになります。ドラッグするとノイズだらけからやり直しです。次に<b>オーバーレイ</b>をオフにすると、グリッド、軸の線、原点の点、オレンジの輪郭、ライトのアイコンが消えます。これらはレンダリング結果には決して写りません。</p>`)}
<h3>ビューポートの4つのシェーディングモード</h3>
<ul>
<li><b>Wireframe</b>：辺だけ。速く、透けて見え、トポロジーがわかる。</li>
<li><b>Solid</b>：シンプルなスタジオライトかMatCap。マテリアルやシーンのライトは無視。モデリングの基本モード。</li>
<li><b>Material Preview</b>：組み込みのHDRI環境を使ったEEVEE。マテリアルやテクスチャが見えるが、初期設定では自分で置いたライトは使わない。</li>
<li><b>Rendered</b>：シーン本来のレンダーエンジン（EEVEEかCycles）、ライト、ワールドを使う。いちばん正確で、いちばん重い。</li></ul>
<p><strong>オーバーレイ</strong>（グリッド、3Dカーソル、原点、輪郭、ボーン、ライトやカメラのアイコン）と<strong>ギズモ</strong>（移動・回転のハンドル、ナビゲーションの玉）は、作業を助けるためにビューポートの上に描かれるものです。シーンの一部ではないので、レンダリングされることはありません。</p>

<h2>画像を作る2つの方法</h2>
<h3>ラスタライズ（EEVEE、Workbench、ゲーム）</h3>
<p>三角形から出発して、それを画面に投影します（第6〜8章）。とても速い。でも各ピクセルが知っているのは自分の三角形と光源だけで、シーンのほかの部分がどうなっているかは知りません。影、映り込み、壁で跳ね返る光は、別の技術でごまかす必要があります。シャドウマップ、スクリーンスペース反射、ライトプローブ、アンビエントオクルージョンなど。EEVEEはこうした工夫がとても上手で、新しいバージョンでは一部にレイトレーシングも使っています。</p>
<h3>レイトレーシングとパストレーシング（Cycles、映画）</h3>
<p>逆向きに進みます。カメラから出発して、ピクセルごとにシーンへ光線（レイ）を飛ばします（第3章の線を逆にたどる）。面に当たったら「ここにどれだけ光が届いているか？」を調べます。そのためにさらに光線を飛ばします。ライトに向けて（何かがさえぎっている？ → 影）、そしてランダムな方向へ（まわりに何がある？ → 壁、空、色のついた物から跳ね返る光）。この光のランダムな経路をたどることを<strong>パストレーシング</strong>といいます。本物の光のふるまいをまねているので、やわらかい影、映り込み、屈折、色かぶり（カラーブリーディング）、コースティクスが自然に生まれます。</p>
<div data-w="rayDiagram"></div>
${box('try', 'ja', `<p><b>1ピクセル1サンプル</b>から始めましょう。各ピクセルはランダムな経路を1本だけもらい、それがライトを見つければ明るく、見つけなければ暗くなります。このランダムなざらつきが<strong>ノイズ</strong>です。サンプル数を増やすと平均が落ち着いてきます。<b>最大バウンス数</b>を0にすると、ライトを直接見た経路だけが数えられるので、影が真っ黒になります。バウンスを増やすと、床で跳ね返った光が影の中に入ってきます。</p>`)}

<h2>サンプル数、ノイズ、デノイズ</h2>
<p>各ピクセルの色は、たくさんのランダムな光の経路（<strong>サンプル</strong>）の<em>平均</em>です。ノイズはゆっくりとしか減りません。誤差は <span class="m">1/√サンプル数</span> のように減るので、<b>サンプルを4倍にしてもノイズは半分にしかなりません</b>。きれいなレンダリングに時間がかかるのはこのためです。助けになる道具が2つあります：</p>
<ul><li><b>適応サンプリング</b>（Noise Threshold）：すでにきれいになったピクセルはサンプリングをやめる。</li>
<li><b>デノイズ</b>：ノイズのある画像から、きれいな画像を推測するフィルター（BlenderではAIベースの OpenImageDenoise や OptiX）。アルベド（面そのものの色）や法線といった<strong>パス</strong>と呼ばれる追加の画像をヒントにするので、輪郭はシャープなまま残ります。</li></ul>
<div data-w="pathTracer"></div>
${box('try', 'ja', `<ul><li>サンプル数が増え、ノイズが減っていく様子を見てみよう。16サンプルで<b>デノイズ</b>のあり・なしを比べてみよう。</li>
<li><b>Albedo</b> と <b>Normal</b> のパスを見てください。ノイズがなく、デノイザーが使うヒントになっています。<b>Depth</b> は第7章のZバッファです。</li>
<li><b>Max Bounces</b> を0から4にしてみよう。影の中がバウンス光で明るくなり、赤い球の近くの床が少し赤くなり（カラーブリーディング）、鏡の球にほかの球が映るようになります。</li></ul>`)}

<h2>光の経路、バウンス、ファイアフライ</h2>
<p>1つのサンプルは1本の<strong>光の経路（ライトパス）</strong>です：カメラ → 面 → 面 → … → ライト。レンダラーは各バウンスを、そこで起きた散乱の種類で呼び分けます。種類ごとに振る舞いが違うからです：</p>
<ul><li><b>Diffuse（拡散）</b>：マットな面が光線をランダムな方向へ送った。やわらかな照り返しと色かぶりを生む。</li>
<li><b>Glossy（光沢）</b>：鏡のような反射。シャープか、ラフネスでぼける。</li>
<li><b>Transmission（透過）</b>：光線がガラスや水を通り抜けて曲がった（屈折）。</li>
<li><b>Volume</b> と <b>Transparent</b>：煙の中での散乱と、葉っぱのカードのようなアルファで透明な部分の通過。</li></ul>
<p>Cyclesでは <b>Light Paths ▸ Max Bounces</b> で種類ごとに上限を決められます（初期値：Total 12、Diffuse 4、Glossy 4、Transmission 12、Volume 0、Transparent 8）。バウンスを使い切った経路はそこで止まり、何も足しません。だから上限が低すぎると決まった症状が出ます。黒いガラス（Transmissionが低く、厚い瓶から光線が出られない）、鏡の中の鏡が暗い、黒い葉っぱ（Transparentが低い）などです。拡散バウンスは1回増やすごとに効果が小さくなるので、たいていの部屋は4で足ります。</p>
<h3>一部のピクセルが「爆発」する理由</h3>
<p>パストレーサーは平均すれば正しいのですが、すべての経路が同じように見つかるわけではありません。<em>ライト → ガラス → 床 → カメラ</em>と進む光（<strong>コースティクス</strong>、グラスの下の明るい点）は運でしか見つかりません。床から光線がランダムな方向に跳ね、たまたまガラスを通ってライトに当たる必要があるからです。それが小さな確率pでしか起きないなら、平均が正しくなるように、当たり1回をK / p（Kは本当の光）として数えなければなりません：</p>
<div class="eq">推定値 = (1/n) · Σ サンプル &nbsp;&nbsp; 平均 = K &nbsp;&nbsp; 相対ノイズ = √((1 − p) / (p · n))</div>
<p>p = 0.8%、64サンプルなら、ほとんどのピクセルは一度もライトを見つけず（暗すぎ）、少数が1回だけ見つけてK / (p·n)、つまり何倍も明るくなります。このぽつんとした白い点が<strong>ファイアフライ</strong>（ホタル）です。1/√nでしか減らないので、ノイズを10%まで下げるには約100 / p ≈ 12,000サンプルが必要です。デノイザーもあまり助けになりません。ぽつんとした白い点はノイズではなく、細部のように見えるからです。</p>
<p>対策はどれも、まれな経路を「まれでなくする」か「極端でなくする」もので、多くは少しの正しさと引き換えにノイズを大きく減らします。きれいだが系統的にずれている画像を<strong>バイアスがある</strong>と言います：</p>
<ul><li><b>ライトを大きくする</b>：的が大きいとpが上がる。タダで物理的にも正しく、多くの場合いちばんの対策。</li>
<li><b>Clamp Indirect</b>：跳ね返った光のサンプルは、どれもcより明るくできない。ファイアフライは消えるが、それが運んでいた光も失われ、コースティクスや明るい照り返しが暗くなる。</li>
<li><b>Filter Glossy</b>：拡散バウンスの後では、シャープな光沢面を少しラフとして扱う。的が大きくなり（pが上がり）、コースティクスはぼけるが、光の総量は保たれる。</li>
<li><b>コースティクスをオフ</b>：これらの経路を丸ごと省く。ノイズはなく、明るい点もなくなる。</li></ul>
<div data-w="fireflies"></div>
${box('try', 'ja', `<ul><li>64サンプルでガラス球の影を見よう：白い点が散らばっている。グラフは枠で囲んだピクセルのサンプル。ほとんどは小さく、ときどき黄色い1本が100倍も高い。</li>
<li><b>正解</b>に切り替えると、本来の答え（やわらかい明るい点）が見える。<b>レンダー</b>に戻ってサンプルを1024にすると、点は現れるがまだザラザラ。</li>
<li><b>Clamp Indirect</b>を2に：きれいになるが、コースティクスの光のほとんどが消えたと表示される。10（Blenderの初期値）なら光は多く残るが、ノイズも多い。</li>
<li>代わりに<b>Filter Glossy</b>を0.5にするか、ライトを大きくしよう。ノイズが減り、光はすべて残って、やわらかい点に広がる。</li></ul>`)}

<h2>よく見るレンダー設定</h2>
${tbl('ja')}
<h3>カラーマネジメント</h3>
<p>本物の光には上限がありません。ライトは壁の1000倍明るいこともあります。ところが画面は0〜255の値しか表示できません。<strong>ビュー変換</strong>（最近のBlenderの初期値は AgX、以前は Filmic）は、その巨大な範囲をカメラのフィルムのように画面で表示できる範囲に押し込み、明るい光が急に切れずに、やわらかく白へ飛んでいくようにします。「Standard」は1を超える部分を単純に切り捨てます。上のデモも、同じ種類の簡単なカーブを使っています。</p>
${box('blender', 'ja', `<ul>
<li><kbd>Z</kbd> でシェーディングのパイメニュー（Wireframe / Solid / Material Preview / Rendered）。<kbd>Shift</kbd>+<kbd>Z</kbd> でワイヤーフレームを切り替え。</li>
<li>ビューポートのヘッダーにある <b>Overlays</b> と <b>Gizmos</b> のメニューで補助表示を調整します。Solidモードの見た目は <b>Shading</b> メニューで設定します（Lighting：Studio / MatCap / Flat、Color：Material / Object / Random…）。</li>
<li><kbd>F12</kbd> でアクティブカメラから現在のフレームをレンダリング、<kbd>Ctrl</kbd>+<kbd>F12</kbd> でアニメーションをレンダリング。静止画はレンダーウィンドウの <b>Image ▸ Save As</b> で保存します。</li>
<li><b>Render Properties</b>（カメラの背面アイコン）：エンジン、サンプル数、デノイズ、ライトパス。<b>Output Properties</b>（プリンターのアイコン）：解像度、フレーム範囲、ファイル形式。</li>
<li>アニメーションは動画ファイルに直接ではなく、連番画像（PNGやEXR）で書き出しましょう。途中で落ちても、それまでのレンダリングが無駄になりません。</li>
<li>カメラビューで <kbd>Ctrl</kbd>+<kbd>B</kbd> を押すと<b>レンダー領域</b>を指定でき、画像の一部だけを試しにレンダリングできます。</li>
<li>ファイアフライ対策：Render Properties ▸ Light Paths ▸ <b>Clamping</b>（Directは0 = オフ、Indirectは初期値10）と <b>Caustics</b>（Filter Glossy 1.0、Reflective、Refractive）。まずライトを大きくするかFilter Glossyを試し、クランプは最後に。何が暗くなるかを確認しよう。</li></ul>`)}
${box('key', 'ja', `<p>ビューポート＝補助表示つきの速いインタラクティブなプレビュー。レンダリング＝カメラから作る最終画像。ラスタライザー（EEVEE）は三角形をピクセルに投影し、パストレーサー（Cycles）はピクセルからシーンへ光をさかのぼって、ノイズのある多数のサンプルを平均します。バウンスの種類（拡散・光沢・透過…）ごとに上限があり、コースティクスのようにまれだが明るい経路はファイアフライを生む。クランプ、Filter Glossy、大きなライトで、少しのバイアスと引き換えに消せる。</p>`)}`,
  };

  APP.chapter({
    id: 'render',
    num: 12,
    part: 2,
    title: { en: 'Viewport vs. render', mn: 'Viewport ба рендер', ja: 'ビューポートとレンダリング' },
    lead: {
      en: 'Why Blender has a fast preview and a slow final image, and how Cycles turns noise into a photo.',
      mn: 'Blender яагаад хурдан урьдчилсан харагдац, удаан эцсийн зурагтай вэ, Cycles шуугианыг хэрхэн гэрэл зураг болгодог вэ.',
      ja: 'Blenderに速いプレビューと遅い最終画像がある理由と、Cyclesがノイズを写真に変えるしくみ。',
    },
    blurb: { en: 'Shading modes, overlays, EEVEE vs Cycles, samples, denoise, light paths, fireflies, clamping.', mn: 'Сүүдэрлэлтийн горим, overlay, EEVEE ба Cycles, дээж, denoise, гэрлийн зам, галт хорхой, clamp.', ja: 'シェーディングモード・オーバーレイ・EEVEEとCycles・サンプル・デノイズ・ライトパス・ファイアフライ・クランプ。' },
    body,
    widgets: { viewportModes, rayDiagram, pathTracer, fireflies },
  });
})();
