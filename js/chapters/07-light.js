(function () {
  const { UI, L, box } = APP;
  const C = UI.C;
  const fv = (a, d = 2) => '(' + a.map((x) => UI.f(x, d)).join(', ') + ')';

  // ------------------------------------------------------------------ widget: normals, cross product, flipped faces
  function normals(el) {
    const w = UI.frame(el, { aspect: 1.2, hint: { en: 'click a face · drag to orbit', mn: 'талс дээр товш · чирж эргүүл', ja: '面をクリック・ドラッグで回転' } });
    const view = new View3D(w.canvas, { g: w.g, dist: 7.5, yaw: -0.7, pitch: 0.45 });
    let kind = 'cube', mesh, orient = true, showN = true, cull = false, sel = 2, res = null;
    const build = () => {
      const b = kind === 'cube' ? Mesh.cube(1) : kind === 'cyl' ? Mesh.cylinder(10, 1, 2) : Mesh.uvSphere(10, 6, 1.3);
      mesh = { v: b.v, f: b.f.map((f) => f.slice()) };
      sel = Math.min(sel, mesh.f.length - 1);
    };
    build();
    UI.seg(w.controls, { label: { en: 'Mesh', mn: 'Меш', ja: 'メッシュ' }, options: [['cube', 'Cube'], ['cyl', 'Cylinder'], ['sph', 'UV Sphere']], value: kind, onChange: (v) => ((kind = v), build()) });
    UI.toggle(w.controls, { label: { en: 'Face Orientation colours (blue = front, red = back)', mn: 'Face Orientation өнгө (цэнхэр = нүүр, улаан = ар)', ja: 'Face Orientation の色（青＝表、赤＝裏）' }, value: true, onChange: (v) => (orient = v) });
    UI.toggle(w.controls, { label: { en: 'Show normals', mn: 'Нормалийг харуулах', ja: '法線を表示' }, value: true, onChange: (v) => (showN = v) });
    UI.toggle(w.controls, { label: { en: 'Back-face culling', mn: 'Ар талсыг алгасах (culling)', ja: '裏面カリング' }, onChange: (v) => (cull = v) });
    const row = UI.row(w.controls);
    UI.button(row, { en: 'Flip a random face', mn: 'Санамсаргүй талс эргүүлэх', ja: 'ランダムな面を裏返す' }, () => {
      const i = Math.floor(Math.random() * mesh.f.length);
      mesh.f[i].reverse();
      sel = i;
    });
    UI.button(row, { en: 'Recalculate Outside (Shift+N)', mn: 'Recalculate Outside (Shift+N)', ja: 'Recalculate Outside（Shift+N）' }, () => {
      const cen = V3.scale(mesh.v.reduce((a, p) => V3.add(a, p), [0, 0, 0]), 1 / mesh.v.length);
      mesh.f.forEach((f) => {
        const fc = V3.scale(f.reduce((a, i) => V3.add(a, mesh.v[i]), [0, 0, 0]), 1 / f.length);
        if (V3.dot(Mesh.faceNormal(mesh, f), V3.sub(fc, cen)) < 0) f.reverse();
      });
    });
    let downAt = null;
    w.canvas.addEventListener('pointerdown', (e) => (downAt = [e.clientX, e.clientY]));
    w.canvas.addEventListener('pointerup', (e) => {
      if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 4 || !res) return;
      const r = w.canvas.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
      for (const F of res.faces) if (APP.geom2d.inPoly(mx, my, F.f.map((i) => res.sv[i]))) sel = F.i;
    });

    APP.anim(el, (t, dt) => {
      view.update(dt);
      view.begin();
      view.grid(4);
      res = view.mesh(mesh, {
        cull,
        oneSidedLight: true,
        faceColor: (i, F) => (orient ? (F.front ? '#3f6fd8' : '#d83f45') : '#a9b1bb'),
        highlight: orient ? null : new Set([sel]),
        wireColor: 'rgba(0,0,0,.6)',
      });
      // outline the selected face
      const sf = res.faces.find((F) => F.i === sel);
      if (sf) {
        const ctx = view.g.ctx;
        ctx.beginPath();
        sf.f.forEach((k, j) => (j ? ctx.lineTo(res.sv[k].x, res.sv[k].y) : ctx.moveTo(res.sv[k].x, res.sv[k].y)));
        ctx.closePath();
        ctx.strokeStyle = C.yellow;
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      if (showN)
        mesh.f.forEach((f, i) => {
          const c = V3.scale(f.reduce((a, k) => V3.add(a, mesh.v[k]), [0, 0, 0]), 1 / f.length);
          const n = Mesh.faceNormal(mesh, f);
          const toEye = V3.sub(view.eyePos, c);
          const vis = V3.dot(n, toEye) > 0;
          if (cull && !vis) return;
          view.arrow(c, V3.add(c, V3.scale(n, 0.55)), i === sel ? C.yellow : vis ? 'rgba(255,224,102,.85)' : 'rgba(255,224,102,.25)', i === sel ? 2.5 : 1.6, 7);
        });
      // cross product of the selected face
      const f = mesh.f[sel];
      const [v0, v1, v2] = [mesh.v[f[0]], mesh.v[f[1]], mesh.v[f[2]]];
      if (sel >= 0) {
        view.arrow(v0, v1, C.pink, 3, 9);
        view.arrow(v0, v2, C.cyan, 3, 9);
        view.label(v1, 'a', C.pink, { bg: null, weight: 700 });
        view.label(v2, 'b', C.cyan, { bg: null, weight: 700 });
      }
      const a = V3.sub(v1, v0), b = V3.sub(v2, v0), cr = V3.cross(a, b), n = V3.norm(cr);
      const fc = V3.scale(f.reduce((acc, k) => V3.add(acc, mesh.v[k]), [0, 0, 0]), 1 / f.length);
      const toEye = V3.norm(V3.sub(view.eyePos, fc)), d = V3.dot(n, toEye);
      w.readout.innerHTML = `<div class="ro-h">${L({ en: 'Selected face', mn: 'Сонгосон талс', ja: '選択した面' })} ${sel}: [${f.join(', ')}]</div>
      <div class="calc"><span style="color:${C.pink}">a</span> = v${f[1]} − v${f[0]} = ${fv(a, 1)}<br><span style="color:${C.cyan}">b</span> = v${f[2]} − v${f[0]} = ${fv(b, 1)}</div>
      <div class="ro-h">${L({ en: 'Cross product a × b', mn: 'Вектор үржвэр a × b', ja: '外積 a × b' })}</div>
      <div class="calc">x = a<sub>y</sub>b<sub>z</sub> − a<sub>z</sub>b<sub>y</sub> = ${UI.f(a[1], 1)}·${UI.f(b[2], 1)} − ${UI.f(a[2], 1)}·${UI.f(b[1], 1)} = <b>${UI.f(cr[0])}</b><br>
      y = a<sub>z</sub>b<sub>x</sub> − a<sub>x</sub>b<sub>z</sub> = ${UI.f(a[2], 1)}·${UI.f(b[0], 1)} − ${UI.f(a[0], 1)}·${UI.f(b[2], 1)} = <b>${UI.f(cr[1])}</b><br>
      z = a<sub>x</sub>b<sub>y</sub> − a<sub>y</sub>b<sub>x</sub> = ${UI.f(a[0], 1)}·${UI.f(b[1], 1)} − ${UI.f(a[1], 1)}·${UI.f(b[0], 1)} = <b>${UI.f(cr[2])}</b><br>
      ${L({ en: 'normalized', mn: 'нормчилсон', ja: '正規化' })} n = <b style="color:${C.yellow}">${fv(n)}</b></div>
      <div class="ro-h">${L({ en: 'Facing the camera?', mn: 'Камер руу харж байна уу?', ja: 'カメラのほうを向いている？' })}</div>
      <div class="calc">n · ${L({ en: 'toCamera', mn: 'камер_руу', ja: 'カメラ方向' })} = <b>${UI.f(d)}</b> → ${d > 0 ? `<span style="color:#7fa8ff">${L({ en: 'front', mn: 'нүүр', ja: '表' })}</span>` : `<span style="color:#ff7f7f">${L({ en: 'back (culled if culling is on)', mn: 'ар (culling асаалттай бол алгасна)', ja: '裏（カリングがオンなら描かない）' })}</span>`}</div>`;
    });
  }

  // ------------------------------------------------------------------ widget: Lambert's cosine law in 2D
  function lambert(el) {
    const w = UI.frame(el, { aspect: 1.45, hint: { en: 'drag the sun', mn: 'нарыг чир', ja: '太陽をドラッグ' } });
    const g = w.g;
    let tilt = 0, sunA = 60 * DEG, drag = false;
    UI.slider(w.controls, { label: { en: 'Tilt the surface', mn: 'Гадаргууг хазайлгах', ja: '面を傾ける' }, min: -60, max: 60, step: 1, value: 0, digits: 0, unit: '°', onInput: (v) => (tilt = v * DEG) });
    const geo = () => ({ cx: g.w * 0.45, cy: g.h * 0.72, R: Math.min(g.w * 0.4, g.h * 0.62), half: Math.min(g.w, g.h) * 0.22 });
    UI.pointer(w.canvas, {
      down(x, y) {
        const { cx, cy, R } = geo();
        drag = Math.hypot(x - (cx + Math.cos(sunA) * R), y - (cy - Math.sin(sunA) * R)) < 30;
      },
      drag(x, y) {
        if (!drag) return;
        const { cx, cy } = geo();
        sunA = clamp(Math.atan2(cy - y, x - cx), -0.2, Math.PI + 0.2);
      },
      up: () => (drag = false),
    });
    APP.anim(el, () => {
      g.begin(C.bg);
      const ctx = g.ctx, { cx, cy, R, half } = geo();
      const T = [Math.cos(tilt), Math.sin(tilt)]; // along the surface (math coords, y up)
      const N = [-Math.sin(tilt), Math.cos(tilt)];
      const Ld = [Math.cos(sunA), Math.sin(sunA)];
      const dot = N[0] * Ld[0] + N[1] * Ld[1];
      const bright = Math.max(0, dot);
      const S = (p) => [cx + p[0], cy - p[1]];
      // rays: a beam of fixed width perpendicular to the light direction
      const perp = [-Ld[1], Ld[0]];
      const nr = 11, spacing = (half * 2.2) / nr;
      let hits = 0;
      for (let i = 0; i < nr; i++) {
        const off = (i - (nr - 1) / 2) * spacing;
        const start = [Ld[0] * R * 1.1 + perp[0] * off, Ld[1] * R * 1.1 + perp[1] * off];
        // intersect ray start - t*Ld with the surface line s*T
        const den = -Ld[0] * T[1] + Ld[1] * T[0];
        let hit = null;
        if (Math.abs(den) > 1e-6) {
          const t = (-start[0] * T[1] + start[1] * T[0]) / den;
          const s = start[0] * T[0] + start[1] * T[1] - t * (Ld[0] * T[0] + Ld[1] * T[1]);
          if (t > 0 && Math.abs(s) <= half && dot > 0) hit = [T[0] * s, T[1] * s];
        }
        const a = S(start);
        if (hit) {
          hits++;
          const b = S(hit);
          UI.draw.line(ctx, a[0], a[1], b[0], b[1], 'rgba(255,224,102,.75)', 1.6);
          UI.draw.dot(ctx, b[0], b[1], 3, C.yellow);
        } else {
          const b = S([start[0] - Ld[0] * R * 1.6, start[1] - Ld[1] * R * 1.6]);
          UI.draw.line(ctx, a[0], a[1], b[0], b[1], 'rgba(255,224,102,.15)', 1, [3, 5]);
        }
      }
      // the surface, coloured by its brightness
      const p0 = S([-T[0] * half, -T[1] * half]), p1 = S([T[0] * half, T[1] * half]);
      const k = 40 + 215 * bright;
      UI.draw.line(ctx, p0[0], p0[1], p1[0], p1[1], `rgb(${k},${k * 0.75},${k * 0.45})`, 12);
      const nTip = S([N[0] * half * 0.9, N[1] * half * 0.9]);
      UI.draw.arrow(ctx, cx, cy, nTip[0], nTip[1], C.cyan, 3, 10);
      UI.draw.text(ctx, 'N', nTip[0] + 8, nTip[1], C.cyan, { weight: 700, size: 14 });
      const lTip = S([Ld[0] * half * 0.9, Ld[1] * half * 0.9]);
      UI.draw.arrow(ctx, cx, cy, lTip[0], lTip[1], C.yellow, 3, 10);
      UI.draw.text(ctx, 'L', lTip[0] + 8, lTip[1], C.yellow, { weight: 700, size: 14 });
      // angle arc
      const aN = Math.atan2(N[1], N[0]), aL = sunA;
      ctx.strokeStyle = 'rgba(255,255,255,.6)';
      ctx.beginPath();
      ctx.arc(cx, cy, 34, -Math.max(aN, aL), -Math.min(aN, aL));
      ctx.stroke();
      UI.draw.text(ctx, 'θ', cx + 44 * Math.cos((aN + aL) / 2), cy - 44 * Math.sin((aN + aL) / 2), '#fff', { align: 'center', size: 13 });
      // the sun
      const sp = S([Ld[0] * R, Ld[1] * R]);
      ctx.fillStyle = '#ffd54d';
      ctx.shadowColor = '#ffd54d';
      ctx.shadowBlur = 20;
      UI.draw.dot(ctx, sp[0], sp[1], 14, '#ffd54d');
      ctx.shadowBlur = 0;
      // brightness bar
      const bx = g.w - 40, by = 20, bh = g.h - 60;
      ctx.fillStyle = '#2a2e35';
      ctx.fillRect(bx, by, 18, bh);
      ctx.fillStyle = `rgb(${k},${k * 0.75},${k * 0.45})`;
      ctx.fillRect(bx, by + bh * (1 - bright), 18, bh * bright);
      UI.draw.text(ctx, UI.f(bright, 2), bx + 9, by + bh + 14, '#fff', { align: 'center', size: 12 });
      const th = Math.acos(clamp(dot, -1, 1));
      w.readout.innerHTML = `<div class="calc"><span style="color:${C.cyan}">N</span> = ${fv(N)}<br><span style="color:${C.yellow}">L</span> = ${fv(Ld)}</div>
      <div class="ro-h">${L({ en: 'Dot product', mn: 'Скаляр үржвэр', ja: '内積' })}</div>
      <div class="calc">N · L = N<sub>x</sub>L<sub>x</sub> + N<sub>y</sub>L<sub>y</sub><br>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;= ${UI.f(N[0])}·${UI.f(Ld[0])} + ${UI.f(N[1])}·${UI.f(Ld[1])} = <b>${UI.f(dot, 3)}</b><br>
      θ = ${Math.round((th * 180) / Math.PI)}° → cos θ = ${UI.f(Math.cos(th), 3)}</div>
      <div class="ro-h">${L({ en: 'Brightness', mn: 'Гэрэлтэлт', ja: '明るさ' })}</div>
      <div class="calc">max(0, N·L) = <b>${UI.f(bright, 3)}</b><br><span class="lbl">${L({ en: 'rays hitting the surface', mn: 'гадаргууг тусах цацраг', ja: '面に当たる光線' })}:</span> <b>${hits}</b> / 11</div>`;
    });
  }

  // ------------------------------------------------------------------ widget: flat vs smooth, specular (software rasterizer)
  function shading(el) {
    const w = UI.frame(el, { aspect: 1.15, hint: { en: 'drag to orbit', mn: 'чирж эргүүлнэ', ja: 'ドラッグで回転' } });
    const view = new View3D(w.canvas, { g: w.g, dist: 6.2, yaw: -0.6, pitch: 0.35, target: [0, 0, 0] });
    let shape = 'sph', seg = 12, smooth = false, spec = true, wire = false, az = 40 * DEG, el2 = 40 * DEG, shin = 30, mesh, vn, fn;
    const build = () => {
      mesh = shape === 'sph' ? Mesh.uvSphere(seg, Math.max(3, Math.round(seg / 2)), 1.3) : Mesh.torus(seg * 2, Math.max(4, seg), 1.05, 0.45);
      vn = Mesh.vertexNormals(mesh);
      fn = mesh.f.map((f) => Mesh.faceNormal(mesh, f));
      mesh._edges = null;
    };
    build();
    UI.seg(w.controls, { label: { en: 'Shape', mn: 'Хэлбэр', ja: '形' }, options: [['sph', 'UV Sphere'], ['tor', 'Torus']], value: shape, onChange: (v) => ((shape = v), build()) });
    UI.slider(w.controls, { label: 'Segments', min: 4, max: 40, step: 1, value: seg, digits: 0, onInput: (v) => ((seg = v), build()) });
    UI.seg(w.controls, { label: { en: 'Shading', mn: 'Сүүдэрлэлт', ja: 'シェーディング' }, options: [[false, 'Flat'], [true, 'Smooth']], value: false, onChange: (v) => (smooth = v) });
    const tg = UI.row(w.controls);
    tg.style.gap = '4px 14px';
    UI.toggle(tg, { label: { en: 'Specular highlight', mn: 'Тусгалын гялбаа', ja: 'スペキュラー（ハイライト）' }, value: true, onChange: (v) => (spec = v) });
    UI.toggle(tg, { label: { en: 'Wireframe', mn: 'Утсан хүрээ', ja: 'ワイヤーフレーム' }, onChange: (v) => (wire = v) });
    UI.slider(w.controls, { label: { en: 'Light direction (around)', mn: 'Гэрлийн чиглэл (тойрон)', ja: '光の向き（水平）' }, min: -180, max: 180, step: 1, value: 40, digits: 0, unit: '°', color: C.yellow, onInput: (v) => (az = v * DEG) });
    UI.slider(w.controls, { label: { en: 'Light height', mn: 'Гэрлийн өндөр', ja: '光の高さ' }, min: -30, max: 90, step: 1, value: 40, digits: 0, unit: '°', color: C.yellow, onInput: (v) => (el2 = v * DEG) });
    UI.slider(w.controls, { label: { en: 'Shininess (low = rough)', mn: 'Гялгар байдал (бага = барзгар)', ja: '光沢（低い＝ラフ）' }, min: 2, max: 200, step: 1, value: shin, digits: 0, onInput: (v) => (shin = v) });
    const base = [235, 140, 60];
    APP.anim(el, (t, dt) => {
      view.update(dt);
      view.begin();
      view.grid(3);
      const Ld = [Math.cos(el2) * Math.cos(az), Math.cos(el2) * Math.sin(az), Math.sin(el2)];
      const eye = view.eyePos;
      const r = view._r || (view._r = new Raster(10, 10));
      r.resize(view.g.w * 0.8, view.g.h * 0.8);
      r.clear(0, 0, 0, 0);
      const out = [0, 0, 0];
      Raster.drawMesh(
        r,
        mesh,
        view.vp,
        (vi, fi) => {
          const n = smooth ? vn[vi] : fn[fi];
          const p = mesh.v[vi];
          return [n[0], n[1], n[2], p[0], p[1], p[2]];
        },
        (a) => {
          const n = V3.norm([a[0], a[1], a[2]]);
          const diff = Math.max(0, V3.dot(n, Ld));
          let s = 0;
          if (spec && diff > 0) {
            const Vd = V3.norm([eye[0] - a[3], eye[1] - a[4], eye[2] - a[5]]);
            const H = V3.norm(V3.add(Ld, Vd));
            s = Math.pow(Math.max(0, V3.dot(n, H)), shin) * 0.8;
          }
          const k = 0.1 + 0.9 * diff;
          out[0] = Math.min(255, base[0] * k + 255 * s);
          out[1] = Math.min(255, base[1] * k + 255 * s);
          out[2] = Math.min(255, base[2] * k + 255 * s);
          return out;
        },
        { cull: true }
      );
      r.present(view.g.ctx, 0, 0, view.g.w, view.g.h);
      if (wire) view.wire(mesh, { color: 'rgba(0,0,0,.35)', width: 1 });
      const sun = V3.scale(Ld, 2.3);
      view.line([0, 0, 0], sun, 'rgba(255,224,102,.5)', 1, [4, 4]);
      view.dot(sun, 9, '#ffd54d');
      const tris = Mesh.triangles(mesh).length;
      w.readout.innerHTML = `<div class="calc">${L({ en: 'triangles', mn: 'гурвалжин', ja: '三角形' })}: <b>${tris}</b><br>
      ${L({ en: 'pixel colour', mn: 'пикселийн өнгө', ja: 'ピクセルの色' })} = base × (0.1 + 0.9·max(0, N·L))${spec ? ` + (N·H)<sup>${shin}</sup>` : ''}</div>
      <p style="font-size:12.5px;color:var(--dim);margin:6px 0 0">${smooth ? L({ en: 'Smooth: normals come from the vertices and are blended across each triangle, pixel by pixel.', mn: 'Smooth: нормаль оройнуудаас ирж, гурвалжин бүрийн дотор пиксел бүрээр холилдоно.', ja: 'Smooth：法線は頂点から取り、三角形の中でピクセルごとに混ぜ合わせます。' }) : L({ en: 'Flat: one normal per face, so the whole face has one brightness.', mn: 'Flat: талс бүрт нэг нормаль, тиймээс бүх талс нэг гэрэлтэлттэй.', ja: 'Flat：面ごとに法線が1つなので、面全体が同じ明るさになります。' })}</p>`;
    });
  }

  // ------------------------------------------------------------------ widget: painter's algorithm vs depth buffer
  function depth(el) {
    const w = UI.frame(el, { aspect: 1.25, hint: { en: 'drag to orbit · hover to read depth', mn: 'чирж эргүүл · гүнийг уншихаар хулганаа аваач', ja: 'ドラッグで回転・マウスを重ねて深度を読む' } });
    const view = new View3D(w.canvas, { g: w.g, dist: 7, yaw: -0.4, pitch: 0.35, target: [0, 0, 0.9], near: 2, far: 14 });
    let mode = 'z', mx = -1, my = -1;
    UI.seg(w.controls, {
      label: { en: 'Who is in front?', mn: 'Хэн нь урд байна?', ja: 'どちらが手前？' },
      options: [['painter', { en: "Painter's algorithm", mn: 'Зураачийн алгоритм', ja: '画家のアルゴリズム' }], ['z', { en: 'Depth buffer', mn: 'Гүний буфер', ja: '深度バッファ' }], ['show', { en: 'Show the depth buffer', mn: 'Гүний буферийг харах', ja: '深度バッファを見る' }]],
      value: mode,
      onChange: (v) => (mode = v),
    });
    w.canvas.addEventListener('pointermove', (e) => {
      const r = w.canvas.getBoundingClientRect();
      mx = e.clientX - r.left;
      my = e.clientY - r.top;
    });
    w.canvas.addEventListener('pointerleave', () => (mx = -1));
    const quad = (ang, col) => {
      const c = Math.cos(ang), s = Math.sin(ang);
      return { v: [[-1.6 * c, -1.6 * s, 0], [1.6 * c, 1.6 * s, 0], [1.6 * c, 1.6 * s, 1.8], [-1.6 * c, -1.6 * s, 1.8]], f: [[0, 1, 2, 3]], col };
    };
    const items = [quad(0.55, [220, 80, 90]), quad(-0.55, [70, 140, 230]), { ...Mesh.uvSphere(14, 8, 0.5), col: [120, 210, 110], off: [0.6, 0, 1.1] }];
    items[2].v = items[2].v.map((p) => V3.add(p, items[2].off));
    APP.anim(el, (t, dt) => {
      view.update(dt);
      view.begin();
      view.grid(3);
      const r = view._r || (view._r = new Raster(10, 10));
      r.resize(view.g.w * 0.8, view.g.h * 0.8);
      r.clear(0, 0, 0, 0);
      const light = V3.norm([0.4, -0.6, 0.8]);
      // collect triangles with their colour
      const tris = [];
      for (const it of items)
        for (const tr of Mesh.triangles(it)) {
          const p = tr.i.map((k) => it.v[k]);
          const n = V3.norm(V3.cross(V3.sub(p[1], p[0]), V3.sub(p[2], p[0])));
          const k = 0.45 + 0.55 * Math.abs(V3.dot(n, light));
          const c = it.v.length > 4 ? V3.scale(V3.scale(p.reduce((a, q) => V3.add(a, q), [0, 0, 0]), 1 / 3), 1) : V3.scale(it.v.reduce((a, q) => V3.add(a, q), [0, 0, 0]), 1 / 4);
          tris.push({ p, col: it.col.map((x) => x * k), d: V3.dist(view.eyePos, c) });
        }
      if (mode === 'painter') tris.sort((a, b) => b.d - a.d);
      for (const T of tris) {
        const sc = T.p.map((q) => {
          const c = M4.mulVec(view.vp, [q[0], q[1], q[2], 1]);
          return { x: ((c[0] / c[3] + 1) / 2) * r.w, y: ((1 - c[1] / c[3]) / 2) * r.h, z: c[2] / c[3], v: [] };
        });
        r.tri(sc[0], sc[1], sc[2], () => T.col, { depthTest: mode !== 'painter' });
      }
      // linear depth in metres from the NDC depth
      const n = view.near, f = view.far;
      const lin = (z) => (2 * n * f) / (f + n - z * (f - n));
      if (mode === 'show') {
        const d = r.data;
        for (let i = 0; i < r.depth.length; i++) {
          const z = r.depth[i];
          if (!isFinite(z)) continue;
          const v = clamp((lin(z) - 4) / 6, 0, 1) * 255;
          d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v;
        }
      }
      r.present(view.g.ctx, 0, 0, view.g.w, view.g.h);
      let info = '';
      if (mx >= 0) {
        const px = Math.floor((mx / view.g.w) * r.w), py = Math.floor((my / view.g.h) * r.h);
        const z = r.depth[py * r.w + px];
        UI.draw.dot(view.g.ctx, mx, my, 4, null, '#fff');
        info = isFinite(z) && mode !== 'painter' ? `${L({ en: 'depth under the mouse', mn: 'хулганы доорх гүн', ja: 'マウス位置の深度' })}: NDC z = <b>${UI.f(z, 4)}</b> → <b>${UI.f(lin(z), 2)} m</b>` : `${L({ en: 'depth under the mouse', mn: 'хулганы доорх гүн', ja: 'マウス位置の深度' })}: —`;
      }
      w.readout.innerHTML = `<p style="margin:0;font-size:13.5px">${
        mode === 'painter'
          ? L({ en: 'Each triangle is drawn whole, from far to near (sorted by its centre). The two planes share one centre, so one of them simply paints over the other. Wrong at the crossing!', mn: 'Гурвалжин бүрийг бүхлээр нь, холоос ойр руу (төвөөр нь эрэмбэлж) зурна. Хоёр хавтгай ижил төвтэй тул нэг нь нөгөөгөө зүгээр л будаж далдална. Огтлолцол дээр буруу!', ja: '三角形を丸ごと、遠い順に（中心で並べて）描きます。2枚の板は中心が同じなので、片方がもう片方をそのまま塗りつぶしてしまいます。交差部分が間違い！' })
          : mode === 'z'
          ? L({ en: 'Every pixel remembers its depth. A new pixel is only written if it is nearer than what is already there. Correct everywhere, in any drawing order.', mn: 'Пиксел бүр өөрийн гүнийг санана. Шинэ пиксел нь тэнд байгаагаас ойр бол л бичигдэнэ. Зурах дараалал ямар ч байсан хаа сайгүй зөв.', ja: 'ピクセルごとに深度を覚えておき、すでにあるものより手前のときだけ書き込みます。描く順番に関係なく、どこでも正しくなります。' })
          : L({ en: 'This is the depth buffer itself: dark = near, light = far. Blender can save this image as the Z (Depth) render pass.', mn: 'Энэ бол гүний буфер өөрөө: бараан = ойр, цайвар = хол. Blender үүнийг Z (Depth) рендер давхарга болгон хадгалж чадна.', ja: 'これが深度バッファそのものです。暗い＝近い、明るい＝遠い。BlenderはこれをZ（Depth）レンダーパスとして保存できます。' })
      }</p><div class="calc" style="margin-top:8px">${info}</div>`;
    });
  }

  // ------------------------------------------------------------------ text
  const crossEq = `<div class="eq"><i>n</i> = normalize( (v<sub>1</sub> − v<sub>0</sub>) × (v<sub>2</sub> − v<sub>0</sub>) )<br><span style="font-size:.8em"><i>a</i> × <i>b</i> = ( a<sub>y</sub>b<sub>z</sub> − a<sub>z</sub>b<sub>y</sub> ,&nbsp; a<sub>z</sub>b<sub>x</sub> − a<sub>x</sub>b<sub>z</sub> ,&nbsp; a<sub>x</sub>b<sub>y</sub> − a<sub>y</sub>b<sub>x</sub> )</span></div>`;
  const dotEq = `<div class="eq"><i>a</i> · <i>b</i> = a<sub>x</sub>b<sub>x</sub> + a<sub>y</sub>b<sub>y</sub> + a<sub>z</sub>b<sub>z</sub> = |<i>a</i>| |<i>b</i>| cos θ</div>`;
  const lambertEq = `<div class="eq">brightness = max(0, <i>N</i> · <i>L</i>) × light colour × surface colour</div>`;

  const body = {
    en: `
<h2>Which way does a face point? The normal</h2>
<p>To light a surface we need to know which way it faces. That direction is called the <strong>normal</strong>: a unit vector sticking straight out of the face, at 90° to it. We compute it from the face's own vertices with the <strong>cross product</strong>.</p>
<p>The cross product <span class="m">a × b</span> of two vectors is a new vector perpendicular to both of them. For a face with corners v<sub>0</sub>, v<sub>1</sub>, v<sub>2</sub>, take two edges (remember “from A to B = B − A”), cross them, and normalize:</p>
${crossEq}
<p>The direction depends on the order of the vertices: swap two of them and the normal points the other way. That is why the counter-clockwise order from chapter 2 defines the outside.</p>
<div data-w="normals"></div>
${box('try', 'en', `<ul><li>Click any face to see its cross product worked out.</li>
<li>Press <b>Flip a random face</b>: a red patch appears. That face's vertex order is reversed, so its normal points inwards.</li>
<li>Turn on <b>Back-face culling</b>: the flipped face disappears, because the renderer thinks it is facing away. <b>Recalculate Outside</b> fixes it, just like <kbd>Shift</kbd>+<kbd>N</kbd>.</li></ul>`)}

<h2>Back-face culling</h2>
<p>On a closed object, the faces pointing away from the camera are always hidden behind faces pointing toward it. So renderers simply skip them: about half of all faces, for free. The test is a single dot product (next section): if the normal points away from the camera, skip the face.</p>

<h2>The dot product: how much do two directions agree?</h2>
<p>The <strong>dot product</strong> multiplies matching components and adds them up. For unit vectors, the result is exactly the <em>cosine of the angle</em> between them: 1 when they point the same way, 0 at a right angle, −1 when they point in opposite directions.</p>
${dotEq}

<h2>Light: Lambert's cosine law</h2>
<p>Why is a surface facing the sun bright, while a slanted one is darker? A beam of light of a certain width carries a certain amount of energy. When it hits a surface at an angle, the same energy spreads over a longer stretch, so every spot gets less: exactly <span class="m">cos θ</span> times as much. And <span class="m">cos θ</span> is just the dot product of the normal and the light direction:</p>
${lambertEq}
<p>The <span class="m">max(0, …)</span> makes surfaces that face away from the light black instead of “negative”. This is called <strong>diffuse</strong> or <strong>Lambert</strong> shading, and it is the base of nearly all lighting.</p>
<div data-w="lambert"></div>
${box('try', 'en', `<p>Drag the sun around. Count the rays that hit the surface: the more slanted the light, the fewer rays land on it, because the beam spreads over more surface. The brightness bar follows <span class="m">cos θ</span> exactly.</p>`)}

<h2>Flat vs. smooth shading, and highlights</h2>
<div data-w="shading"></div>
<ul><li><b>Flat</b>: one normal per face, so every face gets one uniform colour and you see facets.</li>
<li><b>Smooth</b>: one normal per vertex (the average of the faces around it). Across each triangle, the normal is blended from its three corners, pixel by pixel. The surface looks round even with few polygons, but the outline stays jagged.</li>
<li><b>Specular highlight</b>: shiny surfaces also reflect the light source, like a blurry mirror. The highlight is brightest where the “half vector” <span class="m">H</span> between the light and the eye lines up with the normal: <span class="m">(N · H)<sup>shininess</sup></span>. High shininess gives a small, sharp highlight, which is what low <b>Roughness</b> means in Blender.</li></ul>
${box('try', 'en', `<p>Set Segments to 8 and compare <b>Flat</b> and <b>Smooth</b>. Look at the outline: smooth shading only fakes roundness inside the shape, and the silhouette is still angular. Then move the light and change the shininess.</p>`)}

<h2>Who is in front? The depth buffer</h2>
<p>When two objects overlap on screen, the nearer one must win. The old way, the <strong>painter's algorithm</strong>, sorts faces from far to near and paints them in that order, like a painter who paints the background first. It fails when surfaces cross each other or overlap in a circle, because then no correct order exists.</p>
<p>Modern GPUs use a <strong>depth buffer</strong> (z-buffer). Next to the colour of each pixel they store its depth (the NDC z from chapter 6). Before writing a pixel they compare: only if the new one is nearer does it replace the old one. That is correct for every pixel, in any drawing order.</p>
<div data-w="depth"></div>
${box('try', 'en', `<p>Choose <b>Painter's algorithm</b>: one plane completely covers the other, which is wrong at the crossing. Switch to <b>Depth buffer</b> and the intersection is perfect. Then look at the depth buffer itself and hover over it to read the depth values.</p>`)}
${box('blender', 'en', `<ul>
<li><b>Viewport Overlays ▸ Face Orientation</b>: blue = front, red = back. Red on the outside of a model means flipped normals.</li>
<li>In Edit Mode, select all (<kbd>A</kbd>) and press <kbd>Shift</kbd>+<kbd>N</kbd> (<b>Mesh ▸ Normals ▸ Recalculate Outside</b>) to fix most flipped faces. <b>Flip</b> reverses the selected ones.</li>
<li>Overlays ▸ <b>Normals</b> (in Edit Mode) draws normals as short lines, like the demo.</li>
<li>Right-click ▸ <b>Shade Flat / Shade Smooth</b>. <b>Shade Auto Smooth</b> smooths only edges below an angle, so sharp corners stay sharp.</li>
<li>Material ▸ <b>Settings ▸ Backface Culling</b> hides back faces.</li>
<li><b>View Layer Properties ▸ Passes</b> can save the depth buffer (<b>Z</b>) and the <b>Normal</b> pass as images for compositing.</li></ul>`)}
${box('key', 'en', `<p>Normal = cross product of two edges. Light = dot product of the normal and the light direction. Depth buffer = keep the nearest pixel. These three small ideas create most of what we see as “3D”.</p>`)}`,

    mn: `
<h2>Талс аль зүг рүү харж байна? Нормаль</h2>
<p>Гадаргууг гэрэлтүүлэхийн тулд аль зүг рүү харж байгааг мэдэх хэрэгтэй. Тэр чиглэлийг <strong>нормаль</strong> гэнэ: талсаас 90° өнцгөөр шууд гарсан нэгж вектор. Бид үүнийг талсын өөрийн оройнуудаас <strong>вектор үржвэрээр</strong> (cross product) тооцоолно.</p>
<p>Хоёр векторын вектор үржвэр <span class="m">a × b</span> нь хоёуланд нь перпендикуляр шинэ вектор. v<sub>0</sub>, v<sub>1</sub>, v<sub>2</sub> оройтой талсын хувьд хоёр ирмэгийг авч («A-аас B хүртэл = B − A» гэдгийг сана), вектор үржвэрийг нь олоод нормчилно:</p>
${crossEq}
<p>Чиглэл нь оройнуудын дарааллаас хамаарна: хоёрыг нь сольвол нормаль эсрэг тийш заана. Тиймээс 2-р бүлгийн цагийн зүүний эсрэг дараалал гадна талыг тодорхойлдог.</p>
<div data-w="normals"></div>
${box('try', 'mn', `<ul><li>Аль нэг талс дээр товшиж түүний вектор үржвэрийн тооцоог хар.</li>
<li><b>Санамсаргүй талс эргүүлэх</b>-ийг дар: улаан толбо гарч ирнэ. Тэр талсын оройн дараалал урвуу болсон тул нормаль нь дотогшоо заана.</li>
<li><b>Ар талсыг алгасах</b>-ыг асаа: эргэсэн талс алга болно, учир нь рендерер түүнийг эсрэг харж байна гэж боддог. <b>Recalculate Outside</b> нь <kbd>Shift</kbd>+<kbd>N</kbd>-тэй адил засна.</li></ul>`)}

<h2>Ар талсыг алгасах (back-face culling)</h2>
<p>Битүү объект дээр камераас эсрэг харсан талсууд үргэлж камер руу харсан талсуудын ард нуугддаг. Тиймээс рендерер тэднийг зүгээр л алгасна: нийт талсын бараг тал хувийг үнэгүй. Шалгалт нь ганц скаляр үржвэр (дараагийн хэсэг): нормаль камераас эсрэг заавал талсыг алгасна.</p>

<h2>Скаляр үржвэр: хоёр чиглэл хэр нийцэж байна вэ?</h2>
<p><strong>Скаляр үржвэр</strong> (dot product) нь харгалзах бүрэлдэхүүнүүдийг үржүүлээд нэмнэ. Нэгж векторуудын хувьд үр дүн нь тэдгээрийн хоорондох <em>өнцгийн косинус</em> яг мөн: ижил зүг рүү заавал 1, тэгш өнцөгт 0, эсрэг зүг рүү заавал −1.</p>
${dotEq}

<h2>Гэрэл: Ламбертын косинусын хууль</h2>
<p>Нар руу харсан гадаргуу яагаад гэрэлтэй, хазгай нь бараан байдаг вэ? Тодорхой өргөнтэй гэрлийн цацраг тодорхой хэмжээний энерги зөөдөг. Тэр нь гадаргууд хазгай тусахад ижил энерги илүү урт хэсэгт тархаж, цэг бүрт бага ногдоно: яг <span class="m">cos θ</span> дахин. Харин <span class="m">cos θ</span> бол нормаль ба гэрлийн чиглэлийн скаляр үржвэр:</p>
${lambertEq}
<p><span class="m">max(0, …)</span> нь гэрлээс эсрэг харсан гадаргууг «сөрөг» биш хар болгоно. Үүнийг <strong>diffuse</strong> буюу <strong>Ламбертын</strong> сүүдэрлэлт гэх ба бараг бүх гэрэлтүүлгийн суурь юм.</p>
<div data-w="lambert"></div>
${box('try', 'mn', `<p>Нарыг чирж хөдөлгө. Гадаргууг тусах цацрагуудыг тоол: гэрэл хазгай байх тусам цацраг цөөн тусна, учир нь цацрагийн туяа илүү их гадаргуу дээр тархана. Гэрэлтэлтийн багана яг <span class="m">cos θ</span>-г дагана.</p>`)}

<h2>Flat ба Smooth сүүдэрлэлт, гялбаа</h2>
<div data-w="shading"></div>
<ul><li><b>Flat</b>: талс бүрт нэг нормаль, тиймээс талс бүр нэг жигд өнгөтэй болж, ирмэгүүд харагдана.</li>
<li><b>Smooth</b>: орой бүрт нэг нормаль (эргэн тойрны талсуудын дундаж). Гурвалжин бүрийн дотор нормалийг гурван булангаас нь пиксел бүрээр холино. Цөөн полигонтой байсан ч гадаргуу бөөрөнхий харагдана, гэхдээ гадна хүрээ нь шовх хэвээр.</li>
<li><b>Тусгалын гялбаа</b> (specular): гялгар гадаргуу гэрлийн эх үүсвэрийг бүдэг толь шиг тусгадаг. Гэрэл ба нүдний хоорондох «хагас вектор» <span class="m">H</span> нормальтай давхцах газар гялбаа хамгийн тод: <span class="m">(N · H)<sup>shininess</sup></span>. Shininess өндөр бол жижиг, хурц гялбаа гарна. Blender-т бага <b>Roughness</b> гэдэг нь энэ.</li></ul>
${box('try', 'mn', `<p>Segments-ийг 8 болгоод <b>Flat</b>, <b>Smooth</b>-ийг харьцуул. Гадна хүрээг хар: smooth сүүдэрлэлт зөвхөн хэлбэрийн дотор талд бөөрөнхий мэт харагдуулдаг, хүрээ нь шовх хэвээр. Дараа нь гэрлийг хөдөлгөж, гялгар байдлыг өөрчил.</p>`)}

<h2>Хэн нь урд байна? Гүний буфер</h2>
<p>Хоёр объект дэлгэц дээр давхцахад ойрынх нь ялах ёстой. Хуучин арга болох <strong>зураачийн алгоритм</strong> (painter's algorithm) нь талсуудыг холоос ойр руу эрэмбэлж, ар дэвсгэрийг эхэлж зурдаг зураач шиг тэр дарааллаар зурна. Гадаргуунууд огтлолцох эсвэл тойрог хэлбэрээр давхцах үед бүтэлгүйтдэг, учир нь тэгэхэд зөв дараалал гэж байхгүй.</p>
<p>Орчин үеийн GPU <strong>гүний буфер</strong> (depth buffer, z-buffer) ашигладаг. Пиксел бүрийн өнгөний хажууд гүнийг нь (6-р бүлгийн NDC z) хадгална. Пиксел бичихийн өмнө харьцуулна: шинэ нь ойр байвал л хуучныг солино. Зурах дараалал ямар ч байсан пиксел бүрт зөв.</p>
<div data-w="depth"></div>
${box('try', 'mn', `<p><b>Зураачийн алгоритм</b>-ыг сонго: нэг хавтгай нөгөөгөө бүрэн далдлах нь огтлолцол дээр буруу. <b>Гүний буфер</b> руу шилжвэл огтлолцол төгс болно. Дараа нь гүний буферийг өөрийг нь хараад, хулганаа аваачиж гүний утгыг унш.</p>`)}
${box('blender', 'mn', `<ul>
<li><b>Viewport Overlays ▸ Face Orientation</b>: цэнхэр = нүүр, улаан = ар. Загварын гадна талд улаан харагдвал нормаль эргэсэн гэсэн үг.</li>
<li>Edit Mode-д бүгдийг сонгоод (<kbd>A</kbd>) <kbd>Shift</kbd>+<kbd>N</kbd> (<b>Mesh ▸ Normals ▸ Recalculate Outside</b>) дарвал ихэнх эргэсэн талс засагдана. <b>Flip</b> сонгосныг эргүүлнэ.</li>
<li>Overlays ▸ <b>Normals</b> (Edit Mode-д) нормалийг жишээн дээрх шиг богино шугамаар зурна.</li>
<li>Баруун товш ▸ <b>Shade Flat / Shade Smooth</b>. <b>Shade Auto Smooth</b> нь тодорхой өнцгөөс бага ирмэгийг л зөөллөх тул хурц булан хурц хэвээр үлдэнэ.</li>
<li>Material ▸ <b>Settings ▸ Backface Culling</b> ар талсуудыг нууна.</li>
<li><b>View Layer Properties ▸ Passes</b> нь гүний буфер (<b>Z</b>) болон <b>Normal</b> давхаргыг композитинг хийхэд зориулж зураг болгон хадгалж чадна.</li></ul>`)}
${box('key', 'mn', `<p>Нормаль = хоёр ирмэгийн вектор үржвэр. Гэрэл = нормаль ба гэрлийн чиглэлийн скаляр үржвэр. Гүний буфер = хамгийн ойрын пикселийг хадгалах. Эдгээр гурван жижиг санаа бидний «3D» гэж хардаг зүйлийн ихэнхийг бүтээдэг.</p>`)}`,

    ja: `
<h2>面はどちらを向いている？ 法線</h2>
<p>面を照らすには、その面がどちらを向いているかを知る必要があります。その向きを<strong>法線</strong>（ノーマル）といいます。面から90°にまっすぐ突き出した単位ベクトルです。面の頂点から<strong>外積</strong>（クロス積）を使って計算します。</p>
<p>2つのベクトルの外積 <span class="m">a × b</span> は、その両方に垂直な新しいベクトルです。角が v<sub>0</sub>, v<sub>1</sub>, v<sub>2</sub> の面なら、2本の辺をとり（「AからBへ＝B − A」を思い出して）、外積をとって正規化します：</p>
${crossEq}
<p>向きは頂点の順番で決まります。2つを入れ替えると、法線は反対を向きます。だから第2章の反時計回りの順番が「外側」を決めているのです。</p>
<div data-w="normals"></div>
${box('try', 'ja', `<ul><li>好きな面をクリックすると、外積の計算過程が表示されます。</li>
<li><b>ランダムな面を裏返す</b>を押すと、赤い部分が現れます。その面の頂点の順番が逆になり、法線が内側を向いたのです。</li>
<li><b>裏面カリング</b>をオンにすると、裏返った面が消えます。レンダラーが「向こうを向いている」と判断するからです。<b>Recalculate Outside</b> で直ります。<kbd>Shift</kbd>+<kbd>N</kbd> と同じです。</li></ul>`)}

<h2>裏面カリング</h2>
<p>閉じた物体では、カメラと反対を向いた面は、いつもカメラを向いた面のうしろに隠れています。そこでレンダラーはそれらを丸ごと省きます。全体のおよそ半分の面をタダで省けるのです。判定は内積1回だけ（次の節）：法線がカメラと反対を向いていれば、その面は描きません。</p>

<h2>内積：2つの向きはどれくらい一致している？</h2>
<p><strong>内積</strong>（ドット積）は、対応する成分をかけて足し合わせたものです。単位ベクトルどうしなら、結果はちょうど2つのあいだの<em>角度のコサイン</em>になります。同じ向きなら1、直角なら0、正反対なら−1。</p>
${dotEq}

<h2>光：ランバートの余弦則</h2>
<p>太陽を向いた面が明るく、傾いた面が暗いのはなぜでしょう？ある幅の光の束は、ある量のエネルギーを運んでいます。それが斜めに当たると、同じエネルギーがより長い範囲に広がり、1点あたりの量が減ります。ちょうど <span class="m">cos θ</span> 倍です。そして <span class="m">cos θ</span> は、法線と光の向きの内積そのものです：</p>
${lambertEq}
<p><span class="m">max(0, …)</span> は、光と反対を向いた面を「マイナス」ではなく黒にするためのものです。これを<strong>拡散反射</strong>（ディフューズ、<strong>ランバート</strong>）シェーディングといい、ほとんどすべてのライティングの土台です。</p>
<div data-w="lambert"></div>
${box('try', 'ja', `<p>太陽をドラッグして動かしてみよう。面に当たる光線の本数を数えてください。光が斜めになるほど、光の束がより広い面積に広がるので、当たる本数が減ります。明るさのバーは <span class="m">cos θ</span> にぴったり従います。</p>`)}

<h2>フラットとスムーズ、そしてハイライト</h2>
<div data-w="shading"></div>
<ul><li><b>Flat</b>：面ごとに法線が1つ。どの面も一色になり、多面体のように見えます。</li>
<li><b>Smooth</b>：頂点ごとに法線が1つ（まわりの面の平均）。三角形の中では、3つの角の法線をピクセルごとに混ぜ合わせます。少ないポリゴンでも丸く見えますが、輪郭はカクカクのままです。</li>
<li><b>スペキュラー（鏡面反射）のハイライト</b>：つやのある面は、光源をぼやけた鏡のように映します。光と目のあいだの「ハーフベクトル」<span class="m">H</span> が法線と一致する場所でハイライトが最も明るくなります：<span class="m">(N · H)<sup>shininess</sup></span>。shininess が高いと小さく鋭いハイライトになります。Blenderでいう <b>Roughness</b>（粗さ）が低い状態です。</li></ul>
${box('try', 'ja', `<p>Segments を8にして <b>Flat</b> と <b>Smooth</b> を比べてみよう。輪郭に注目。スムーズシェーディングは形の内側を丸く見せているだけで、シルエットはカクカクのままです。次に光を動かし、光沢を変えてみましょう。</p>`)}

<h2>どちらが手前？ 深度バッファ</h2>
<p>2つの物体が画面上で重なったら、近いほうが勝たなければなりません。昔の方法である<strong>画家のアルゴリズム</strong>は、面を遠い順に並べて、その順に塗ります。背景から先に描く画家のように。ところが面どうしが交差していたり、ぐるりと循環して重なっていたりすると失敗します。正しい順番が存在しないからです。</p>
<p>現代のGPUは<strong>深度バッファ</strong>（Zバッファ）を使います。ピクセルごとに、色と並べてその深度（第6章のNDCのz）を保存します。ピクセルを書く前に比べて、新しいほうが手前のときだけ古いものを置き換えます。描く順番に関係なく、すべてのピクセルで正しくなります。</p>
<div data-w="depth"></div>
${box('try', 'ja', `<p><b>画家のアルゴリズム</b>を選ぶと、片方の板がもう片方を完全に覆ってしまい、交差部分が間違っています。<b>深度バッファ</b>に切り替えると、交差は完璧になります。次に深度バッファそのものを表示して、マウスを重ねて深度の値を読んでみよう。</p>`)}
${box('blender', 'ja', `<ul>
<li><b>Viewport Overlays ▸ Face Orientation</b>：青＝表、赤＝裏。モデルの外側が赤ければ、法線が裏返っています。</li>
<li>編集モードで全選択（<kbd>A</kbd>）して <kbd>Shift</kbd>+<kbd>N</kbd>（<b>Mesh ▸ Normals ▸ Recalculate Outside</b>）を押せば、たいていの裏返りは直ります。<b>Flip</b> は選択した面を反転します。</li>
<li>Overlays ▸ <b>Normals</b>（編集モード）で、デモのように法線を短い線で表示できます。</li>
<li>右クリック ▸ <b>Shade Flat / Shade Smooth</b>。<b>Shade Auto Smooth</b> は一定の角度より小さい辺だけをスムーズにするので、鋭い角は鋭いまま残ります。</li>
<li>マテリアル ▸ <b>Settings ▸ Backface Culling</b> で裏面を非表示にします。</li>
<li><b>View Layer Properties ▸ Passes</b> で、深度バッファ（<b>Z</b>）や <b>Normal</b> パスを、コンポジット用の画像として保存できます。</li></ul>`)}
${box('key', 'ja', `<p>法線＝2本の辺の外積。光＝法線と光の向きの内積。深度バッファ＝いちばん近いピクセルを残す。この3つの小さなアイデアが、私たちが「3D」と感じるものの大部分を作っています。</p>`)}`,
  };

  APP.chapter({
    id: 'light',
    num: 7,
    part: 1,
    title: { en: 'Normals, light & depth', mn: 'Нормаль, гэрэл ба гүн', ja: '法線・光・深度' },
    lead: {
      en: 'Cross product, dot product and the depth buffer: the three ideas that make things look solid.',
      mn: 'Вектор үржвэр, скаляр үржвэр, гүний буфер: юмсыг цул харагдуулдаг гурван санаа.',
      ja: '外積・内積・深度バッファ。物を立体的に見せる3つのアイデア。',
    },
    blurb: { en: 'Normals, culling, Lambert light, smooth shading, z-buffer.', mn: 'Нормаль, culling, Ламбертын гэрэл, smooth сүүдэр, z-буфер.', ja: '法線・カリング・ランバート・スムーズシェーディング・Zバッファ。' },
    body,
    widgets: { normals, lambert, shading, depth },
  });
})();
