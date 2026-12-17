(function () {
  const { UI, L, box } = APP;
  const C = UI.C;
  const h = UI.h;

  // ------------------------------------------------------------------ widget: Principled BSDF sphere
  function material(el) {
    const w = UI.frame(el, { aspect: 0.92 });
    const g = w.g;
    const P = { base: [0.8, 0.06, 0.04], metallic: 0, roughness: 0.35, emission: 0 };
    let dirty = true;
    const SW = [
      ['red', [0.8, 0.06, 0.04]], ['gold', [1.0, 0.76, 0.33]], ['blue', [0.04, 0.2, 0.85]], ['white', [0.9, 0.9, 0.9]], ['green', [0.08, 0.5, 0.12]], ['black', [0.04, 0.04, 0.04]],
    ];
    UI.seg(w.controls, {
      label: 'Base Color',
      options: SW.map(([n, c]) => [n, `<span style="display:inline-block;width:14px;height:14px;border-radius:50%;vertical-align:-2px;background:rgb(${c.map((x) => Math.round(x * 255)).join(',')})"></span>`]),
      value: 'red',
      onChange: (v) => ((P.base = SW.find((s) => s[0] === v)[1]), (dirty = true)),
    });
    UI.slider(w.controls, { label: 'Metallic', min: 0, max: 1, step: 0.01, value: 0, onInput: (v) => ((P.metallic = v), (dirty = true)) });
    UI.slider(w.controls, { label: 'Roughness', min: 0, max: 1, step: 0.01, value: P.roughness, onInput: (v) => ((P.roughness = v), (dirty = true)) });
    UI.slider(w.controls, { label: 'Emission Strength', min: 0, max: 3, step: 0.05, value: 0, onInput: (v) => ((P.emission = v), (dirty = true)) });
    const pre = UI.row(w.controls);
    const presets = [
      [{ en: 'Plastic', mn: 'Хуванцар', ja: 'プラスチック' }, 'red', 0, 0.3],
      [{ en: 'Rubber', mn: 'Резин', ja: 'ゴム' }, 'black', 0, 0.9],
      [{ en: 'Chrome', mn: 'Хром', ja: 'クロム' }, 'white', 1, 0.02],
      [{ en: 'Gold', mn: 'Алт', ja: '金' }, 'gold', 1, 0.25],
      [{ en: 'Brushed', mn: 'Барзгар металл', ja: 'ヘアライン金属' }, 'white', 1, 0.55],
    ];
    presets.forEach(([n, col, m, r]) =>
      UI.button(pre, n, () => {
        el.querySelectorAll('.ui-seg')[0].children[SW.findIndex((s) => s[0] === col)].click();
        el.querySelectorAll('input[type=range]')[0].value = m;
        el.querySelectorAll('input[type=range]')[1].value = r;
        el.querySelectorAll('input[type=range]').forEach((i) => i.dispatchEvent(new Event('input')));
      })
    );
    // environment: studio gradient + a softbox + floor
    const soft = V3.norm([-0.55, -0.45, 0.7]), rim = V3.norm([0.8, 0.7, 0.25]);
    const env = (d) => {
      if (d[2] < -0.02) {
        const t = -1.1 / d[2], x = d[0] * t, y = d[1] * t;
        const c = (Math.floor(x * 1.2) + Math.floor(y * 1.2)) & 1 ? 0.28 : 0.18;
        const fade = Math.min(1, -d[2] * 4);
        return [c * fade + 0.25 * (1 - fade), c * fade + 0.26 * (1 - fade), c * fade + 0.28 * (1 - fade)];
      }
      const t = d[2];
      let c = [0.25 + 0.35 * t, 0.27 + 0.4 * t, 0.3 + 0.5 * t];
      const s = V3.dot(d, soft);
      if (s > 0.9) c = c.map((x) => x + 5 * Math.min(1, (s - 0.9) * 25));
      const r = V3.dot(d, rim);
      if (r > 0.97) c = c.map((x) => x + 2.5);
      return c;
    };
    const JIT = Array.from({ length: 24 }, () => {
      const z = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, rr = Math.sqrt(1 - z * z);
      return [rr * Math.cos(a), rr * Math.sin(a), z];
    });
    const cv = document.createElement('canvas'), cx = cv.getContext('2d');
    function render() {
      const W = Math.round(g.w * 0.7), H = Math.round(g.h * 0.7);
      cv.width = W;
      cv.height = H;
      const img = cx.createImageData(W, H), d = img.data;
      const eye = [0, -4.4, 0.5], th = Math.tan(20 * DEG), asp = W / H;
      const { base, metallic: m, roughness: rg, emission: em } = P;
      const F0 = [0, 1, 2].map((k) => 0.04 * (1 - m) + base[k] * m);
      const K = 1 + Math.round(rg * 23);
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          const px = ((x + 0.5) / W) * 2 - 1, py = 1 - ((y + 0.5) / H) * 2;
          const dir = V3.norm([px * th * asp, 1, py * th + -0.12]);
          // ray vs unit sphere at origin
          const b = V3.dot(eye, dir), cc = V3.dot(eye, eye) - 1, disc = b * b - cc;
          let col;
          if (disc < 0) col = env(dir).map((v) => v * 0.8);
          else {
            const t = -b - Math.sqrt(disc);
            const p = V3.add(eye, V3.scale(dir, t)), N = p;
            const V = V3.scale(dir, -1), NV = Math.max(0, V3.dot(N, V));
            const R = V3.sub(dir, V3.scale(N, 2 * V3.dot(dir, N)));
            let spec = [0, 0, 0];
            for (let k = 0; k < K; k++) {
              const jd = V3.norm(V3.add(R, V3.scale(JIT[k], rg * rg * 1.6 * (k ? 1 : 0))));
              const e = env(V3.dot(jd, N) < 0 ? R : jd);
              spec = V3.add(spec, e);
            }
            spec = V3.scale(spec, 1 / K);
            const fres = Math.pow(1 - NV, 5);
            const irr = V3.add(V3.scale([0.3, 0.32, 0.36], 0.6 + 0.4 * N[2]), V3.scale([1, 1, 1], 0.95 * Math.max(0, V3.dot(N, soft))));
            col = [0, 1, 2].map((k) => {
              const F = F0[k] + (1 - F0[k]) * fres * (1 - rg * 0.7);
              const diffuse = (1 - m) * base[k] * irr[k] * (1 - F);
              return diffuse + F * spec[k] + base[k] * em;
            });
          }
          const i = (y * W + x) * 4;
          for (let k = 0; k < 3; k++) d[i + k] = Math.pow(1 - Math.exp(-col[k] * 1.15), 1 / 2.2) * 255;
          d[i + 3] = 255;
        }
      cx.putImageData(img, 0, 0);
    }
    APP.anim(el, () => {
      if (dirty) {
        render();
        dirty = false;
        const node = (n, v, bar) => `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:2px 0"><span>${n}</span>${bar ? `<span style="flex:1;max-width:110px;height:14px;background:#545454;border-radius:7px;overflow:hidden"><span style="display:block;height:100%;width:${v * 100}%;background:#4772b3"></span></span><span style="font-family:var(--mono);width:34px;text-align:right">${UI.f(v, 2)}</span>` : v}</div>`;
        const sw = `<span style="display:inline-block;width:60px;height:14px;border-radius:4px;background:rgb(${P.base.map((x) => Math.round(x * 255)).join(',')})"></span>`;
        w.readout.innerHTML = `<div style="background:#303030;border-radius:8px;overflow:hidden;font-size:12.5px;color:#ddd;max-width:280px;box-shadow:0 2px 8px rgba(0,0,0,.4)">
          <div style="background:#1d5c42;padding:4px 10px;font-weight:600">Principled BSDF</div>
          <div style="padding:6px 10px">${node('Base Color', sw)}${node('Metallic', P.metallic, true)}${node('Roughness', P.roughness, true)}${node('IOR', '<span style="font-family:var(--mono)">1.50</span>')}${node('Emission Strength', '<span style="font-family:var(--mono)">' + UI.f(P.emission, 2) + '</span>')}</div></div>
          <p style="font-size:12.5px;color:var(--dim);margin:8px 0 0">${L({ en: 'A simplified imitation of the node in Blender’s Shader Editor.', mn: 'Blender-ийн Shader Editor дахь зангилааны хялбаршуулсан дуурайлт.', ja: 'BlenderのShader Editorにあるノードを簡略化して再現したもの。' })}</p>`;
      }
      g.begin('#000');
      g.ctx.imageSmoothingEnabled = true;
      g.ctx.drawImage(cv, 0, 0, g.w, g.h);
    });
  }

  // ------------------------------------------------------------------ widget: UV unwrapping a cube
  function uvUnwrap(el) {
    const w = UI.frame(el, { aspect: 1.15, hint: { en: 'drag to orbit', mn: 'чирж эргүүлнэ', ja: 'ドラッグで回転' } });
    const view = new View3D(w.canvas, { g: w.g, dist: 7.2, yaw: -1.1, pitch: 0.75, target: [0.3, 0.6, 0.5] });
    let unfold = 0, mode = 'unwrap', play = false, pdir = 1;
    const us = UI.slider(w.controls, { label: { en: 'Unfold', mn: 'Задлах', ja: '展開' }, min: 0, max: 1, step: 0.01, value: 0, onInput: (v) => ((unfold = v), (play = false)) });
    UI.button(w.controls, { en: '▶ Play unfold', mn: '▶ Задлалтыг тоглуулах', ja: '▶ 展開を再生' }, () => (play = true));
    UI.seg(w.controls, { label: { en: 'How UVs are made', mn: 'UV хэрхэн үүсэх вэ', ja: 'UVの作り方' }, options: [['unwrap', { en: 'Unwrap along seams', mn: 'Оёдлоор задлах', ja: 'シームで展開' }], ['top', { en: 'Project from top', mn: 'Дээрээс проекцлох', ja: '上から投影' }]], value: mode, onChange: (v) => (mode = v) });
    // the UV editor (a second canvas)
    w.controls.append(h('div', { class: 'ro-h' }, L({ en: 'UV editor: the texture image with the UV layout on top', mn: 'UV засварлагч: текстур зураг дээр UV байршил', ja: 'UVエディター：テクスチャ画像とUV配置' })));
    const uvWrap = h('div', { style: 'position:relative;width:100%;max-width:300px' });
    const uvC = h('canvas');
    uvWrap.append(uvC);
    w.controls.append(uvWrap);
    const ug = UI.canvas(uvC, 1);

    // ---- texture: 256×256, laid out in the same cross shape as the unwrap
    const TS = 256, tex = document.createElement('canvas');
    tex.width = tex.height = TS;
    const tc = tex.getContext('2d');
    tc.fillStyle = '#2a2d33';
    tc.fillRect(0, 0, TS, TS);
    const net = { top: [0, 0], front: [0, -1], back: [0, 1], bottom: [0, 2], left: [-1, 0], right: [1, 0] };
    const faceCol = { top: '#e85d5d', front: '#e8a23d', back: '#4fa3e0', bottom: '#9b6fe0', left: '#58c47a', right: '#e0d24f' };
    const num = { top: '1', front: '2', right: '3', back: '4', left: '5', bottom: '6' };
    const nu = (x) => (x + 1.5) / 4, nv = (y) => (y + 1) / 4;
    Object.entries(net).forEach(([k, [x0, y0]]) => {
      const px = nu(x0) * TS, py = (1 - nv(y0 + 1)) * TS, s = TS / 4;
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 4; j++) {
          tc.fillStyle = (i + j) & 1 ? faceCol[k] : shade(faceCol[k], 0.72);
          tc.fillRect(px + (i * s) / 4, py + (j * s) / 4, s / 4 + 0.5, s / 4 + 0.5);
        }
      tc.fillStyle = '#fff';
      tc.font = 'bold 30px system-ui, sans-serif';
      tc.textAlign = 'center';
      tc.textBaseline = 'middle';
      tc.fillText(num[k], px + s / 2, py + s / 2 + 2);
      tc.font = 'bold 13px system-ui';
      tc.fillText('▲', px + s / 2, py + 11);
    });
    function shade(hex, k) {
      const c = UI.parseColor(hex);
      return `rgb(${c.map((x) => Math.round(x * k)).join(',')})`;
    }
    const texData = tc.getImageData(0, 0, TS, TS).data;

    // ---- hinged unfolding: the top stays, the sides fold out, the bottom rides on the back face
    const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
    const add = V3.add, sc = V3.scale;
    const comb = (a, va, b, vb) => add(sc(va, a), sc(vb, b));
    function pos(face, s, t, a) {
      const ca = Math.cos(a), sa = Math.sin(a);
      const down = (out) => comb(ca, sc(Z, -1), sa, out);
      let p;
      if (face === 'top') p = [s, t, 1];
      else if (face === 'front') p = add([s, 0, 1], sc(down(sc(Y, -1)), t));
      else if (face === 'back') p = add([s, 1, 1], sc(down(Y), t));
      else if (face === 'left') p = add([0, s, 1], sc(down(sc(X, -1)), t));
      else if (face === 'right') p = add([1, s, 1], sc(down(X), t));
      else {
        const dB = down(Y), inB = comb(ca, sc(Y, -1), sa, sc(Z, -1));
        p = add(add([s, 1, 1], dB), sc(comb(ca, inB, sa, dB), t));
      }
      return [p[0] - 0.5, p[1] - 0.5, p[2]];
    }
    // net coordinates of a face parameter (s, t)
    const netPt = (face, s, t) => {
      const [x0, y0] = net[face];
      if (face === 'top') return [s, t];
      if (face === 'front') return [s, -t];
      if (face === 'back') return [s, 1 + t];
      if (face === 'bottom') return [s, 2 + t];
      if (face === 'left') return [-t, s];
      return [1 + t, s];
    };
    const FACES = Object.keys(net);
    const CORNERS = [[0, 0], [1, 0], [1, 1], [0, 1]];
    const SEAMS = [
      [[-0.5, -0.5, 0], [-0.5, -0.5, 1]], [[0.5, -0.5, 0], [0.5, -0.5, 1]], [[0.5, 0.5, 0], [0.5, 0.5, 1]], [[-0.5, 0.5, 0], [-0.5, 0.5, 1]],
      [[-0.5, -0.5, 0], [0.5, -0.5, 0]], [[-0.5, -0.5, 0], [-0.5, 0.5, 0]], [[0.5, -0.5, 0], [0.5, 0.5, 0]],
    ];

    APP.anim(el, (t, dt) => {
      if (play) {
        unfold = clamp(unfold + pdir * dt * 0.45, 0, 1);
        if (unfold >= 1 || unfold <= 0) (play = false), (pdir = -pdir);
        us.set(unfold);
      }
      const a = smoothstep(unfold) * Math.PI / 2;
      view.update(dt);
      const ctx = view.begin();
      view.grid(4);
      // build the mesh for this frame
      const verts = [], uvs = [], faces = [];
      FACES.forEach((f) => {
        const base = verts.length;
        CORNERS.forEach(([s, tt]) => {
          verts.push(pos(f, s, tt, a));
          if (mode === 'unwrap') {
            const [nx, ny] = netPt(f, s, tt);
            uvs.push([nu(nx), nv(ny)]);
          } else {
            const p0 = pos(f, s, tt, 0);
            uvs.push([nu(p0[0] + 0.5), nv(p0[1] + 0.5)]);
          }
        });
        faces.push([base, base + 1, base + 2, base + 3]);
      });
      const mesh = { v: verts, f: faces };
      const fshade = faces.map((f) => {
        const n = Mesh.faceNormal(mesh, f);
        return 0.55 + 0.45 * Math.abs(V3.dot(n, V3.norm([0.3, -0.5, 0.8])));
      });
      const r = view._r || (view._r = new Raster(8, 8));
      r.resize(view.g.w * 0.8, view.g.h * 0.8);
      r.clear(0, 0, 0, 0);
      const out = [0, 0, 0];
      Raster.drawMesh(
        r,
        mesh,
        view.vp,
        (vi, fi) => [uvs[vi][0], uvs[vi][1], fshade[fi]],
        (at) => {
          const x = clamp(Math.floor(at[0] * TS), 0, TS - 1), y = clamp(Math.floor((1 - at[1]) * TS), 0, TS - 1);
          const i = (y * TS + x) * 4;
          out[0] = texData[i] * at[2];
          out[1] = texData[i + 1] * at[2];
          out[2] = texData[i + 2] * at[2];
          return out;
        },
        { cull: false }
      );
      r.present(ctx, 0, 0, view.g.w, view.g.h);
      if (unfold < 0.02) SEAMS.forEach(([p, q]) => view.line(p, q, '#ff4040', 3));

      // UV editor
      ug.begin('#1b1d21');
      const c2 = ug.ctx, S = ug.w;
      c2.globalAlpha = 0.9;
      c2.drawImage(tex, 0, 0, S, S);
      c2.globalAlpha = 1;
      c2.strokeStyle = '#ffa64d';
      c2.lineWidth = 1.5;
      faces.forEach((f) => {
        c2.beginPath();
        f.forEach((vi, k) => {
          const [u, v] = uvs[vi];
          k ? c2.lineTo(u * S, (1 - v) * S) : c2.moveTo(u * S, (1 - v) * S);
        });
        c2.closePath();
        c2.stroke();
        f.forEach((vi) => UI.draw.dot(c2, uvs[vi][0] * S, (1 - uvs[vi][1]) * S, 2.5, '#ffa64d'));
      });
      UI.draw.text(c2, 'U →', S - 30, S - 10, '#ddd', { size: 11 });
      UI.draw.text(c2, '↑ V', 6, 12, '#ddd', { size: 11 });
      w.readout.innerHTML = `<p style="margin:0;font-size:13px">${
        mode === 'unwrap'
          ? L({ en: 'Each face gets its own square of the image. The <b style="color:#ff6060">red edges</b> are the seams: the cuts that let the cube lie flat.', mn: 'Талс бүр зургийн өөрийн дөрвөлжинг авна. <b style="color:#ff6060">Улаан ирмэгүүд</b> бол оёдол (seam): кубыг хавтгай дэлгэх боломж олгосон зүсэлтүүд.', ja: '各面が画像の自分専用の正方形をもらいます。<b style="color:#ff6060">赤い辺</b>がシーム：立方体を平らに広げるための切れ目です。' })
          : L({ en: 'Projected straight down: the 4 side faces collapse into thin lines on the image, so their texture stretches into streaks.', mn: 'Шууд доош проекцлосон: 4 хажуу талс зураг дээр нарийн шугам болж шахагдах тул текстур нь судал болж сунана.', ja: '真上から投影：4つの側面は画像上で細い線につぶれるので、テクスチャが筋のように伸びます。' })
      }</p>`;
    });
  }

  // ------------------------------------------------------------------ widget: normal map vs displacement
  function normalMap(el) {
    const w = UI.frame(el, { aspect: 1.15 });
    const g = w.g;
    let mode = 'normal', az = 30 * DEG, spin = true;
    UI.seg(w.controls, { label: { en: 'Surface detail', mn: 'Гадаргуугийн нарийн ширхэг', ja: '表面のディテール' }, options: [['flat', 'Flat'], ['normal', 'Normal map'], ['disp', 'Displacement']], value: mode, onChange: (v) => (mode = v) });
    const ls = UI.slider(w.controls, { label: { en: 'Light direction', mn: 'Гэрлийн чиглэл', ja: '光の向き' }, min: 0, max: 360, step: 1, value: 30, digits: 0, unit: '°', color: C.yellow, onInput: (v) => ((az = v * DEG), (spin = false), (sp.checked = false)) });
    const sp = UI.toggle(w.controls, { label: { en: 'Rotate the light', mn: 'Гэрлийг эргүүлэх', ja: 'ライトを回す' }, value: true, onChange: (v) => (spin = v) }).el.querySelector('input');
    // brick height field
    const hgt = (x, y) => {
      const row = Math.floor(y * 4);
      const xx = x * 3 + (row & 1 ? 0.5 : 0);
      const fx = xx - Math.floor(xx), fy = y * 4 - row;
      const e = Math.min(fx, 1 - fx) * 3, f = Math.min(fy, 1 - fy) * 4;
      const m = clamp(Math.min(e, f) * 6, 0, 1);
      return smoothstep(m) * 0.06 + 0.004 * Math.sin(x * 40) * Math.sin(y * 37);
    };
    const cv = document.createElement('canvas'), cx = cv.getContext('2d');
    APP.anim(el, (t, dt) => {
      if (spin) {
        az = (az + dt * 0.8) % (Math.PI * 2);
        ls.set(Math.round((az * 180) / Math.PI));
      }
      const Ld = V3.norm([Math.cos(az), Math.sin(az), 0.55]);
      const W = Math.round(g.w * 0.45), H = Math.round(g.h * 0.32);
      if (cv.width !== W) (cv.width = W), (cv.height = H);
      const img = cx.createImageData(W, H), d = img.data, e = 1 / 300;
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          const u = x / W, v = y / H;
          let n = [0, 0, 1];
          if (mode !== 'flat') {
            const dx = (hgt(u + e, v) - hgt(u - e, v)) / (2 * e), dy = (hgt(u, v + e) - hgt(u, v - e)) / (2 * e);
            n = V3.norm([-dx * 0.9, dy * 0.9, 1]);
          }
          const k = 0.15 + 0.85 * Math.max(0, V3.dot(n, Ld));
          const mortar = mode === 'flat' ? 1 : clamp(hgt(u, v) / 0.05, 0.55, 1);
          const i = (y * W + x) * 4;
          d[i] = 190 * k * mortar;
          d[i + 1] = 95 * k * mortar;
          d[i + 2] = 70 * k * mortar;
          d[i + 3] = 255;
        }
      cx.putImageData(img, 0, 0);
      g.begin(C.bg);
      const ctx = g.ctx;
      const pw = g.w - 40, ph = g.h * 0.62;
      ctx.drawImage(cv, 20, 34, pw, ph);
      ctx.strokeStyle = '#555';
      ctx.strokeRect(20, 34, pw, ph);
      UI.draw.text(ctx, L({ en: 'Seen from the front (lit)', mn: 'Урдаас харахад (гэрэлтэй)', ja: '正面から見た図（ライティングあり）' }), 20, 18, C.dim, { size: 12 });
      // light direction indicator
      const lx = 20 + pw - 30, ly = 34 + 30;
      UI.draw.dot(ctx, lx, ly, 22, 'rgba(0,0,0,.5)');
      UI.draw.arrow(ctx, lx, ly, lx + Math.cos(az) * 18, ly - Math.sin(az) * 18, C.yellow, 2.5, 7);
      // side profile
      const sy = 34 + ph + 34, sh = g.h - sy - 10;
      UI.draw.text(ctx, L({ en: 'Seen from the side (the actual geometry)', mn: 'Хажуунаас харахад (жинхэнэ геометр)', ja: '横から見た図（実際のジオメトリ）' }), 20, sy - 14, C.dim, { size: 12 });
      const base = sy + sh * 0.65, amp = sh * 6;
      ctx.fillStyle = '#5a3b30';
      ctx.beginPath();
      ctx.moveTo(20, sy + sh);
      for (let x = 0; x <= pw; x += 2) {
        const yy = mode === 'disp' ? base - hgt(x / pw, 0.13) * amp : base;
        ctx.lineTo(20 + x, yy);
      }
      ctx.lineTo(20 + pw, sy + sh);
      ctx.closePath();
      ctx.fill();
      // normals along the profile
      for (let x = 10; x < pw; x += 18) {
        const u = x / pw, e2 = 1 / 300;
        const dx = (hgt(u + e2, 0.13) - hgt(u - e2, 0.13)) / (2 * e2);
        const n = mode === 'flat' ? [0, 1] : [-dx * 0.9, 1];
        const l = Math.hypot(...n);
        const y0 = mode === 'disp' ? base - hgt(u, 0.13) * amp : base;
        UI.draw.arrow(ctx, 20 + x, y0, 20 + x + (n[0] / l) * 16, y0 - (n[1] / l) * 16, C.cyan, 1.5, 5);
      }
      const tris = { flat: '2', normal: '2', disp: '≈ 50,000' }[mode];
      w.readout.innerHTML = `<div class="calc">${L({ en: 'triangles needed', mn: 'шаардлагатай гурвалжин', ja: '必要な三角形' })}: <b>${tris}</b></div>
      <p style="margin:6px 0 0;font-size:13px">${{
        flat: L({ en: 'One flat plane, one normal. Uniform and boring.', mn: 'Нэг хавтгай, нэг нормаль. Жигд, уйтгартай.', ja: '平らな板1枚、法線1つ。のっぺりして退屈。' }),
        normal: L({ en: 'Still a flat plane! Only the <b style="color:#4fe3e3">normals</b> are tilted by the texture, so the lighting reacts as if there were bricks.', mn: 'Хавтгай хэвээрээ! Зөвхөн <b style="color:#4fe3e3">нормалиуд</b> текстурээр хазайсан тул гэрэлтүүлэг тоосго байгаа мэт хариу үйлдэл үзүүлнэ.', ja: 'まだ平らな板のまま！テクスチャで<b style="color:#4fe3e3">法線</b>だけが傾けられているので、ライティングがレンガがあるかのように反応します。' }),
        disp: L({ en: 'The vertices really move. The silhouette changes too, but you need a very dense mesh.', mn: 'Оройнууд үнэхээр хөдөлнө. Гадна хүрээ ч өөрчлөгдөнө, гэхдээ маш нягт меш хэрэгтэй.', ja: '頂点が本当に動きます。シルエットも変わりますが、とても細かいメッシュが必要です。' }),
      }[mode]}</p>`;
    });
  }

  // ------------------------------------------------------------------ text
  const body = {
    en: `
<h2>What is a material?</h2>
<p>Geometry says <em>where</em> a surface is. A <strong>material</strong> says how that surface behaves with light: which colours it reflects, how shiny it is, whether light passes through it. In chapter 8, a material was a fragment shader. In Blender it is a node tree, usually built around one big node: the <strong>Principled BSDF</strong>.</p>
<p>BSDF stands for “Bidirectional Scattering Distribution Function”: for light arriving from one direction, how much leaves in every other direction. “Principled” means it uses a few intuitive, physically based controls. This approach is called <strong>PBR</strong> (physically based rendering), and nearly every modern 3D program and game engine uses the same set:</p>
<ul><li><b>Base Color</b>: the colour of the diffuse light, or the tint of the reflection for metals.</li>
<li><b>Metallic</b>: 0 = non-metal (plastic, wood, skin, stone), 1 = metal. Metals have no diffuse colour at all; all their colour is in the reflection.</li>
<li><b>Roughness</b>: how bumpy the surface is at a microscopic level. 0 = sharp mirror-like reflections, 1 = completely blurry and matte.</li>
<li><b>IOR / Specular</b>: how strongly non-metals reflect (about 4% when you look straight at them).</li>
<li><b>Emission</b>: the surface gives off its own light.</li>
<li><b>Alpha</b> and <b>Transmission</b>: transparency and glass-like refraction.</li></ul>
<div data-w="material"></div>
${box('try', 'en', `<ul><li>Press <b>Chrome</b>: a perfect mirror that reflects the studio. Raise <b>Roughness</b> and the reflection blurs.</li>
<li>Press <b>Plastic</b>: now the colour comes from diffuse light and the reflection is white and weak, except at the edges of the ball, where it gets stronger. That is the <strong>Fresnel effect</strong>: look straight down into a lake and you see the bottom; look across it and you see the sky reflected.</li></ul>`)}

<h2>Textures: values that change across the surface</h2>
<p>A single Base Color makes everything look like plastic. Real surfaces vary: wood grain, scratches, dirt, worn edges. A <strong>texture</strong> is an image (or a mathematical pattern, a <em>procedural</em> texture like the stripes in chapter 8) that gives a different value at every point of the surface. Textures can drive any input: Base Color, Roughness (shiny and dull spots), Metallic, Normal (fake bumps), and more.</p>
<p>But an image is flat (2D) and the model is 3D. How does each point of the mesh know which pixel of the image it gets? With <strong>UV coordinates</strong>.</p>

<h2>UV mapping: unfolding the mesh</h2>
<p>Imagine cutting a cardboard box along some edges and pressing it flat. Every vertex gets a second pair of coordinates, (U, V), saying where it lies on the flattened sheet, from 0 to 1 in both directions. The letters U and V are used so they don't get mixed up with the 3D X, Y, Z. Flattening the mesh is called <strong>unwrapping</strong>, the cuts are called <strong>seams</strong>, and the flat pieces are <strong>UV islands</strong>.</p>
<p>When a triangle is drawn, the rasterizer blends its three UVs across it (with the barycentric weights from chapter 8!), and every pixel looks up the texture at its own (u, v). That lookup is called <strong>sampling</strong> the texture.</p>
<div data-w="uvUnwrap"></div>
${box('try', 'en', `<p>Press <b>Play unfold</b>: the cube opens along its red seams into a flat cross, the <em>UV layout</em>, which is exactly what the UV editor shows. Each face lands on the part of the image with its number. Then switch to <b>Project from top</b>: the side faces collapse into lines on the image and their texture smears into streaks. That is why we unwrap carefully, and why artists test with a checker texture to spot stretching.</p>`)}

<h2>Faking detail: normal maps and displacement</h2>
<p>Modelling every brick and scratch would need millions of polygons. A <strong>normal map</strong> is a texture that stores a small tilt of the normal for every pixel, using its red, green and blue channels for x, y and z. The lighting math from chapter 7 then believes the surface is bumpy, although the geometry stays perfectly flat. A <strong>bump map</strong> does the same thing using a greyscale height image. <strong>Displacement</strong> really moves the vertices: it needs many polygons, but it also changes the silhouette.</p>
<div data-w="normalMap"></div>
${box('try', 'en', `<p>In <b>Flat</b>, the wall is dull. In <b>Normal map</b>, bricks appear and their shading follows the light, but the side view shows the surface is still flat, with only the cyan normals tilted. In <b>Displacement</b>, the geometry itself moves.</p>`)}
${box('blender', 'en', `<ul>
<li>The <b>Shading</b> workspace is the node editor for materials. A new material starts as <b>Principled BSDF</b> → <b>Material Output</b>.</li>
<li>To use an image: <kbd>Shift</kbd>+<kbd>A</kbd> ▸ Texture ▸ <b>Image Texture</b>, then connect Color → Base Color. Set data images (roughness, metallic, normal maps) to <b>Color Space: Non-Color</b>!</li>
<li>Normal maps need a <b>Normal Map</b> node between the image and the BSDF's Normal input. Height images use a <b>Bump</b> node.</li>
<li><b>UV Editing</b> workspace: in Edit Mode, select edges ▸ <b>Mark Seam</b> (in the <kbd>Ctrl</kbd>+<kbd>E</kbd> edge menu), then <kbd>U</kbd> ▸ <b>Unwrap</b>. The <kbd>U</kbd> menu also has Smart UV Project and Cube / Cylinder / Sphere Projection.</li>
<li>To check stretching: in the Image Editor, <b>New Image</b> ▸ Generated Type: <b>UV Grid</b> or <b>Color Grid</b>.</li>
<li>Free PBR texture sets (base colour + roughness + normal + displacement) are available from sites such as Poly Haven and ambientCG. With the built-in <b>Node Wrangler</b> add-on, <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>T</kbd> loads a whole set and wires it up for you.</li></ul>`)}
${box('key', 'en', `<p>Material = how a surface responds to light (Principled BSDF: base colour, metallic, roughness…). Texture = a value that changes across the surface. UVs = each vertex's address on the flat image, found by unwrapping the mesh along seams.</p>`)}`,

    mn: `
<h2>Материал гэж юу вэ?</h2>
<p>Геометр нь гадаргуу <em>хаана</em> байгааг хэлнэ. <strong>Материал</strong> нь тэр гадаргуу гэрэлтэй хэрхэн харьцахыг хэлнэ: ямар өнгийг ойлгох, хэр гялгар, гэрэл нэвтэрдэг эсэх. 8-р бүлэгт материал бол fragment shader байсан. Blender-т энэ нь ихэвчлэн нэг том зангилаа болох <strong>Principled BSDF</strong>-ийг тойрон бүтээгдсэн зангилааны мод юм.</p>
<p>BSDF гэдэг нь «Bidirectional Scattering Distribution Function» буюу нэг чиглэлээс ирсэн гэрэл бусад чиглэл бүр рүү хэр их гарахыг тодорхойлдог функц. «Principled» гэдэг нь физикт суурилсан, ойлгомжтой цөөн тохиргоо ашигладаг гэсэн үг. Энэ хандлагыг <strong>PBR</strong> (physically based rendering) гэх бөгөөд орчин үеийн бараг бүх 3D программ, тоглоомын хөдөлгүүр ижил багц ашигладаг:</p>
<ul><li><b>Base Color</b>: diffuse гэрлийн өнгө, эсвэл металлын хувьд тусгалын өнгө.</li>
<li><b>Metallic</b>: 0 = металл биш (хуванцар, мод, арьс, чулуу), 1 = металл. Металл огт diffuse өнгөгүй, бүх өнгө нь тусгалд байдаг.</li>
<li><b>Roughness</b>: гадаргуу микроскопын түвшинд хэр барзгар вэ. 0 = толь шиг хурц тусгал, 1 = бүрэн бүдэг, царцсан.</li>
<li><b>IOR / Specular</b>: металл бус зүйлс хэр хүчтэй тусгадаг (шууд харахад ойролцоогоор 4%).</li>
<li><b>Emission</b>: гадаргуу өөрөө гэрэл цацруулна.</li>
<li><b>Alpha</b> ба <b>Transmission</b>: тунгалаг байдал болон шил шиг хугарал.</li></ul>
<div data-w="material"></div>
${box('try', 'mn', `<ul><li><b>Хром</b> дар: студийг тусгах төгс толь. <b>Roughness</b>-ийг өсгөвөл тусгал бүдгэрнэ.</li>
<li><b>Хуванцар</b> дар: одоо өнгө diffuse гэрлээс ирж, тусгал цагаан, сул болно. Харин бөмбөгний ирмэг дээр тусгал хүчтэй болдог. Энэ бол <strong>Френелийн эффект</strong>: нуур руу шууд доош харвал ёроол нь, хөндлөн харвал тусгасан тэнгэр харагдана.</li></ul>`)}

<h2>Текстур: гадаргуу даяар өөрчлөгддөг утга</h2>
<p>Ганц Base Color бүх зүйлийг хуванцар мэт харагдуулна. Жинхэнэ гадаргуу өөр өөр байдаг: модны судал, зураас, шороо, элэгдсэн ирмэг. <strong>Текстур</strong> бол гадаргуугийн цэг бүрт өөр утга өгдөг зураг (эсвэл 8-р бүлгийн судал шиг математик хээ, <em>процедур</em> текстур). Текстур дурын оролтыг удирдаж болно: Base Color, Roughness (гялгар ба бүдэг толбо), Metallic, Normal (хуурамч товгор) гэх мэт.</p>
<p>Гэвч зураг хавтгай (2D), загвар 3D. Мешийн цэг бүр зургийн аль пикселийг авахаа яаж мэдэх вэ? <strong>UV координатаар</strong>.</p>

<h2>UV mapping: мешийг задлах нь</h2>
<p>Картон хайрцгийг зарим ирмэгээр нь зүсээд хавтгай дарсан гэж төсөөл. Орой бүр хавтгайрсан хуудас дээр хаана байгааг хэлэх хоёр дахь хос координат (U, V)-тэй болно. Хоёр чиглэлд 0-ээс 1 хүртэл. 3D-ийн X, Y, Z-тэй андуурахгүйн тулд U, V үсгийг ашигладаг. Мешийг хавтгайруулахыг <strong>задлах</strong> (unwrap), зүсэлтийг <strong>оёдол</strong> (seam), хавтгай хэсгүүдийг <strong>UV арал</strong> (UV island) гэнэ.</p>
<p>Гурвалжин зурагдахад растержуулагч түүний гурван UV-г (8-р бүлгийн барицентрик жингээр!) холих ба пиксел бүр текстурыг өөрийн (u, v) дээр хайна. Энэ хайлтыг текстурыг <strong>дээжлэх</strong> (sampling) гэнэ.</p>
<div data-w="uvUnwrap"></div>
${box('try', 'mn', `<p><b>Задлалтыг тоглуулах</b> дар: куб улаан оёдлынхоо дагуу нээгдэж хавтгай загалмай буюу <em>UV байршил</em> болох ба UV засварлагч яг үүнийг харуулна. Талс бүр өөрийн дугаартай зургийн хэсэг дээр буна. Дараа нь <b>Дээрээс проекцлох</b> руу шилж: хажуу талсууд зураг дээр шугам болж шахагдан текстур нь судал болж түрхэгдэнэ. Тиймээс бид анхааралтай задалдаг бөгөөд уран бүтээлчид сунаж байгааг илрүүлэхийн тулд шатрын текстураар шалгадаг.</p>`)}

<h2>Нарийн ширхэгийг дуурайх: normal map ба displacement</h2>
<p>Тоосго, зураас бүрийг загварчлахад сая сая полигон хэрэгтэй болно. <strong>Normal map</strong> бол пиксел бүрт нормалийн жижиг хазайлтыг улаан, ногоон, цэнхэр сувагтаа (x, y, z) хадгалдаг текстур. 7-р бүлгийн гэрэлтүүлгийн тооцоо гадаргууг товгор гэж итгэх ч геометр төгс хавтгай хэвээр үлдэнэ. <strong>Bump map</strong> саарал өнгийн өндрийн зургаар ижил зүйлийг хийнэ. <strong>Displacement</strong> оройнуудыг үнэхээр хөдөлгөдөг: олон полигон шаардах ч гадна хүрээг (silhouette) ч өөрчилнө.</p>
<div data-w="normalMap"></div>
${box('try', 'mn', `<p><b>Flat</b>-д хана уйтгартай. <b>Normal map</b>-д тоосго гарч ирж, сүүдэр нь гэрлийг дагана. Гэвч хажуугийн харагдац гадаргуу хавтгай хэвээр, зөвхөн цэнхэр нормалиуд хазайсныг харуулна. <b>Displacement</b>-д геометр өөрөө хөдөлнө.</p>`)}
${box('blender', 'mn', `<ul>
<li><b>Shading</b> ажлын орчин бол материалын зангилааны засварлагч. Шинэ материал <b>Principled BSDF</b> → <b>Material Output</b> хэлбэрээр эхэлнэ.</li>
<li>Зураг ашиглах: <kbd>Shift</kbd>+<kbd>A</kbd> ▸ Texture ▸ <b>Image Texture</b>, дараа нь Color → Base Color холбо. Өгөгдлийн зургийг (roughness, metallic, normal map) <b>Color Space: Non-Color</b> болгохоо мартуузай!</li>
<li>Normal map-д зураг ба BSDF-ийн Normal оролтын хооронд <b>Normal Map</b> зангилаа хэрэгтэй. Өндрийн зураг <b>Bump</b> зангилаа ашиглана.</li>
<li><b>UV Editing</b> ажлын орчин: Edit Mode-д ирмэгүүдийг сонгоод ▸ <b>Mark Seam</b> (<kbd>Ctrl</kbd>+<kbd>E</kbd> ирмэгийн цэсэнд), дараа нь <kbd>U</kbd> ▸ <b>Unwrap</b>. <kbd>U</kbd> цэсэнд Smart UV Project болон Cube / Cylinder / Sphere Projection бас бий.</li>
<li>Сунасан эсэхийг шалгах: Image Editor-т <b>New Image</b> ▸ Generated Type: <b>UV Grid</b> эсвэл <b>Color Grid</b>.</li>
<li>Үнэгүй PBR текстурын багцыг (base color + roughness + normal + displacement) Poly Haven, ambientCG зэрэг сайтаас авч болно. Blender-т суулгасан <b>Node Wrangler</b> нэмэлтээр <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>T</kbd> дарвал бүх багцыг ачаалж автоматаар холбоно.</li></ul>`)}
${box('key', 'mn', `<p>Материал = гадаргуу гэрэлд хэрхэн хариу үйлдэл үзүүлэх (Principled BSDF: base color, metallic, roughness…). Текстур = гадаргуу даяар өөрчлөгддөг утга. UV = орой бүрийн хавтгай зураг дээрх хаяг, мешийг оёдлын дагуу задлаж олдог.</p>`)}`,

    ja: `
<h2>マテリアルとは？</h2>
<p>ジオメトリは面が<em>どこにあるか</em>を表します。<strong>マテリアル</strong>は、その面が光に対してどうふるまうかを表します。どんな色を反射するか、どれくらいつやがあるか、光を通すかどうか。第8章ではマテリアルはフラグメントシェーダーでした。Blenderでは、たいてい1つの大きなノード <strong>Principled BSDF</strong> を中心に組んだノードツリーです。</p>
<p>BSDFは「双方向散乱分布関数（Bidirectional Scattering Distribution Function）」の略で、ある方向から来た光が、ほかの各方向へどれだけ出ていくかを表します。「Principled」は、物理に基づいた少数のわかりやすいパラメーターを使うという意味です。この考え方を<strong>PBR</strong>（物理ベースレンダリング）といい、いまのほとんどの3Dソフトやゲームエンジンが同じセットを使っています：</p>
<ul><li><b>Base Color</b>：拡散光の色。金属なら反射の色味。</li>
<li><b>Metallic</b>：0＝非金属（プラスチック、木、肌、石）、1＝金属。金属には拡散色がまったくなく、色はすべて反射に出ます。</li>
<li><b>Roughness</b>：表面が顕微鏡レベルでどれだけデコボコか。0＝鏡のようにくっきりした反射、1＝完全にぼやけたマット。</li>
<li><b>IOR / Specular</b>：非金属がどれだけ強く反射するか（正面から見ると約4％）。</li>
<li><b>Emission</b>：面そのものが光を出す。</li>
<li><b>Alpha</b> と <b>Transmission</b>：透明度とガラスのような屈折。</li></ul>
<div data-w="material"></div>
${box('try', 'ja', `<ul><li><b>クロム</b>を押すと、スタジオを映す完璧な鏡に。<b>Roughness</b> を上げると反射がぼやけます。</li>
<li><b>プラスチック</b>を押すと、色は拡散光から来て、反射は白く弱くなります。ただし球のふちでは反射が強くなります。これが<strong>フレネル効果</strong>です。湖を真上から見ると底が見え、水平に見渡すと空が映って見えるのと同じです。</li></ul>`)}

<h2>テクスチャ：面の上で変化する値</h2>
<p>Base Colorが1色だけだと、何もかもプラスチックのように見えます。本物の表面はさまざまです。木目、傷、汚れ、すり減った角。<strong>テクスチャ</strong>とは、面の各点に別々の値を与える画像（または第8章の縞模様のような数式のパターン＝<em>プロシージャル</em>テクスチャ）です。テクスチャはどの入力にもつなげます：Base Color、Roughness（つやのある所とない所）、Metallic、Normal（ニセの凹凸）など。</p>
<p>でも画像は平ら（2D）で、モデルは3Dです。メッシュの各点は、画像のどのピクセルを使えばいいのか、どうやって知るのでしょう？ <strong>UV座標</strong>を使います。</p>

<h2>UVマッピング：メッシュを展開する</h2>
<p>段ボール箱をいくつかの辺で切り開いて、平らにつぶすところを想像してください。各頂点は、広げたシートのどこにあるかを表す2つ目の座標 (U, V) を持ちます。どちらも0〜1の範囲です。3DのX・Y・Zと混ざらないように、UとVという文字を使います。メッシュを平らにすることを<strong>展開</strong>（アンラップ）、切れ目を<strong>シーム</strong>、平らになったかたまりを<strong>UVアイランド</strong>といいます。</p>
<p>三角形を描くとき、ラスタライザーが3つのUVを（第8章の重心座標で！）三角形全体に混ぜ、各ピクセルは自分の (u, v) の位置でテクスチャを読みます。これをテクスチャの<strong>サンプリング</strong>といいます。</p>
<div data-w="uvUnwrap"></div>
${box('try', 'ja', `<p><b>展開を再生</b>を押すと、立方体が赤いシームに沿って開き、平らな十字形＝<em>UV配置</em>になります。UVエディターに表示されているのがまさにこれです。各面は、自分の番号が描かれた画像の部分に着地します。次に<b>上から投影</b>に切り替えると、側面は画像上で線につぶれ、テクスチャが筋のように引き伸ばされます。だからこそ展開はていねいに行い、アーティストはチェッカーテクスチャで伸びをチェックするのです。</p>`)}

<h2>ディテールをごまかす：ノーマルマップとディスプレイスメント</h2>
<p>レンガや傷を1つ残らずモデリングしたら、何百万ものポリゴンが必要です。<strong>ノーマルマップ</strong>は、ピクセルごとの法線の小さな傾きを、赤・緑・青のチャンネル（x・y・z）に保存したテクスチャです。第7章のライティング計算は表面がデコボコしていると信じ込みますが、ジオメトリは完全に平らなままです。<strong>バンプマップ</strong>は、グレースケールの高さ画像で同じことをします。<strong>ディスプレイスメント</strong>は頂点を本当に動かします。たくさんのポリゴンが必要ですが、シルエットも変わります。</p>
<div data-w="normalMap"></div>
${box('try', 'ja', `<p><b>Flat</b> では壁はのっぺり。<b>Normal map</b> ではレンガが現れ、陰影が光の向きに合わせて変わります。でも横から見た図では表面は平らなままで、傾いているのは水色の法線だけです。<b>Displacement</b> ではジオメトリそのものが動きます。</p>`)}
${box('blender', 'ja', `<ul>
<li><b>Shading</b> ワークスペースがマテリアル用のノードエディターです。新しいマテリアルは <b>Principled BSDF</b> → <b>Material Output</b> の状態から始まります。</li>
<li>画像を使うには：<kbd>Shift</kbd>+<kbd>A</kbd> ▸ Texture ▸ <b>Image Texture</b> を追加し、Color → Base Color につなぎます。データ用の画像（ラフネス、メタリック、ノーマルマップ）は <b>Color Space: Non-Color</b> にしましょう！</li>
<li>ノーマルマップは、画像とBSDFのNormal入力のあいだに <b>Normal Map</b> ノードが必要です。高さ画像は <b>Bump</b> ノードを使います。</li>
<li><b>UV Editing</b> ワークスペース：編集モードで辺を選び ▸ <b>Mark Seam</b>（<kbd>Ctrl</kbd>+<kbd>E</kbd> の辺メニュー）、そして <kbd>U</kbd> ▸ <b>Unwrap</b>。<kbd>U</kbd> メニューには Smart UV Project や Cube / Cylinder / Sphere Projection もあります。</li>
<li>伸びのチェック：Image Editorで <b>New Image</b> ▸ Generated Type：<b>UV Grid</b> か <b>Color Grid</b>。</li>
<li>無料のPBRテクスチャセット（ベースカラー＋ラフネス＋ノーマル＋ディスプレイスメント）は Poly Haven や ambientCG などで手に入ります。標準アドオン <b>Node Wrangler</b> を使えば、<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>T</kbd> でセットをまるごと読み込んで自動接続できます。</li></ul>`)}
${box('key', 'ja', `<p>マテリアル＝面が光にどう反応するか（Principled BSDF：ベースカラー、メタリック、ラフネス…）。テクスチャ＝面の上で変化する値。UV＝平らな画像の上での各頂点の住所。シームに沿ってメッシュを展開して求める。</p>`)}`,
  };

  APP.chapter({
    id: 'materials',
    num: 10,
    part: 2,
    title: { en: 'Materials, UVs & textures', mn: 'Материал, UV ба текстур', ja: 'マテリアル・UV・テクスチャ' },
    lead: {
      en: 'How a surface reacts to light, and how a flat image gets wrapped around a 3D shape.',
      mn: 'Гадаргуу гэрэлд хэрхэн хариу үйлдэл үзүүлдэг, хавтгай зураг 3D хэлбэрийг хэрхэн ороодог вэ.',
      ja: '面が光にどう反応するか。そして平らな画像を3Dの形にどう巻きつけるか。',
    },
    blurb: { en: 'PBR, Principled BSDF, UV unwrapping, normal maps.', mn: 'PBR, Principled BSDF, UV задлах, normal map.', ja: 'PBR・Principled BSDF・UV展開・ノーマルマップ。' },
    body,
    widgets: { material, uvUnwrap, normalMap },
  });
})();
