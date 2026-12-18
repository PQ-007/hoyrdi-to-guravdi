(function () {
  const { UI, L, box } = APP;
  const C = UI.C;
  const f2 = (v) => UI.f(v, 2);
  const pct = (v) => UI.f(v * 100, 1) + '%';

  // ------------------------------------------------------------------ widget: Beer–Lambert and ray marching through a slab of fog
  function beer(el) {
    const w = UI.frame(el, { aspect: 1.15, hint: { en: 'hover the graph', mn: 'график дээр хулганаа аваач', ja: 'グラフにマウスを乗せる' } });
    const st = { dens: 1.2, thick: 2, albedo: 0.8, noise: true, steps: 8 };
    const set = (k) => (v) => (st[k] = v);
    UI.slider(w.controls, { label: { en: 'Density σ (per metre)', mn: 'Нягт σ (метр тутамд)', ja: '密度 σ（1 mあたり）' }, min: 0.05, max: 4, step: 0.05, value: st.dens, onInput: set('dens') });
    UI.slider(w.controls, { label: { en: 'Thickness d', mn: 'Зузаан d', ja: '厚さ d' }, min: 0.2, max: 4, step: 0.1, unit: ' m', value: st.thick, onInput: set('thick') });
    UI.slider(w.controls, { label: { en: 'Scattering share (albedo)', mn: 'Сарнилын хувь (albedo)', ja: '散乱の割合（アルベド）' }, min: 0, max: 1, step: 0.01, value: st.albedo, onInput: set('albedo') });
    UI.toggle(w.controls, { label: { en: 'Uneven density (noise)', mn: 'Жигд бус нягт (шуугиан)', ja: '密度にむらをつける（ノイズ）' }, value: st.noise, onChange: set('noise') });
    UI.slider(w.controls, { label: { en: 'Ray-march steps', mn: 'Ray march алхам', ja: 'レイマーチのステップ数' }, min: 1, max: 64, step: 1, digits: 0, value: st.steps, onInput: set('steps') });
    let hx = null;
    UI.pointer(w.canvas, { hover: (x) => (hx = x), leave: () => (hx = null) });
    // density along the slab at depth s (metres from the entry)
    const sigma = (s) => st.dens * (st.noise ? clamp(0.25 + 1.5 * (0.5 + 0.9 * Noise.fbm(s * 1.3 + 0.4, 0.3, 0.7, 3, 0.5)), 0.05, 3) : 1);
    function opticalDepth(s, n = 400) {
      let tau = 0;
      for (let i = 0; i < n; i++) tau += sigma(((i + 0.5) / n) * s) * (s / n);
      return tau;
    }
    let last = '';
    APP.anim(el, () => {
      const g = w.g, ctx = g.ctx, W = g.w, H = g.h;
      g.begin(C.bg);
      const d = st.thick, x0 = 50, x1 = W - 30, sx0 = x0 + 30, sx1 = x1 - 34;
      const X = (s) => sx0 + (s / d) * (sx1 - sx0);
      const by = H * 0.22;
      // the slab, speckled in proportion to density
      ctx.fillStyle = 'rgba(160,180,210,.06)';
      ctx.fillRect(sx0, 18, sx1 - sx0, H * 0.4);
      const R = (() => {
        let s = 7;
        return () => ((s = (Math.imul(s, 1103515245) + 12345) | 0), ((s >>> 8) & 0xffff) / 65536);
      })();
      for (let i = 0; i < 900; i++) {
        const u = R(), v = R(), sg = sigma(u * d);
        if (R() * 4 < sg * 0.9) UI.draw.dot(ctx, sx0 + u * (sx1 - sx0), 20 + v * (H * 0.4 - 4), 0.9, 'rgba(200,215,235,.45)');
      }
      UI.draw.line(ctx, sx0, 18, sx0, 18 + H * 0.4, C.grid2);
      UI.draw.line(ctx, sx1, 18, sx1, 18 + H * 0.4, C.grid2);
      // the beam: brightness = transmittance; scattered glow above and below
      const N = Math.max(40, Math.round(sx1 - sx0));
      let tau = 0;
      const Ts = [];
      for (let i = 0; i < N; i++) {
        const s = ((i + 0.5) / N) * d, sg = sigma(s);
        const T = Math.exp(-tau);
        Ts.push(T);
        const x = sx0 + (i / N) * (sx1 - sx0), wpx = (sx1 - sx0) / N + 0.6;
        const glow = Math.min(1, st.albedo * sg * T * 0.55);
        const grd = ctx.createLinearGradient(0, by - 46, 0, by + 46);
        grd.addColorStop(0, 'rgba(255,224,150,0)');
        grd.addColorStop(0.5, `rgba(255,224,150,${glow})`);
        grd.addColorStop(1, 'rgba(255,224,150,0)');
        ctx.fillStyle = grd;
        ctx.fillRect(x, by - 46, wpx, 92);
        ctx.fillStyle = `rgba(255,${Math.round(190 + 50 * T)},${Math.round(110 + 90 * T)},${0.15 + 0.85 * T})`;
        ctx.fillRect(x, by - 5, wpx, 10);
        tau += sg * (d / N);
      }
      const Tend = Math.exp(-tau);
      ctx.fillStyle = 'rgba(255,240,200,1)';
      ctx.fillRect(x0 - 30, by - 5, sx0 - x0 + 30, 10);
      ctx.fillStyle = `rgba(255,240,200,${Tend})`;
      ctx.fillRect(sx1, by - 5, x1 - sx1 + 26, 10);
      UI.draw.text(ctx, '1.00', x0 - 26, by - 16, C.text, { size: 11 });
      UI.draw.text(ctx, f2(Tend), x1 + 22, by - 16, C.accent, { size: 11, align: 'right' });
      UI.draw.text(ctx, 'd = ' + UI.f(d, 1) + ' m', (sx0 + sx1) / 2, 18 + H * 0.4 + 12, C.dim, { size: 11, align: 'center' });
      // bottom: T(s), exact and ray-marched
      const gy0 = H * 0.53, gy1 = H - 26;
      const Y = (v) => gy1 - v * (gy1 - gy0);
      UI.draw.line(ctx, sx0, gy1, sx1, gy1, C.grid2);
      UI.draw.line(ctx, sx0, gy0, sx0, gy1, C.grid2);
      UI.draw.text(ctx, 'T = 1', sx0 - 6, Y(1), C.dim, { size: 10, align: 'right' });
      UI.draw.text(ctx, '0', sx0 - 6, Y(0), C.dim, { size: 10, align: 'right' });
      ctx.strokeStyle = C.text;
      ctx.lineWidth = 2;
      ctx.beginPath();
      Ts.forEach((T, i) => (i ? ctx.lineTo(sx0 + (i / N) * (sx1 - sx0), Y(T)) : ctx.moveTo(sx0, Y(T))));
      ctx.stroke();
      // ray marching: sample σ once per step (in the middle), assume it is constant over the step
      const n = st.steps, ds = d / n;
      let Tm = 1;
      ctx.strokeStyle = C.accent;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(X(0), Y(1));
      for (let i = 0; i < n; i++) {
        const sm = (i + 0.5) * ds, sg = sigma(sm);
        const Tn = Tm * Math.exp(-sg * ds);
        ctx.lineTo(X(i * ds), Y(Tm));
        ctx.lineTo(X((i + 1) * ds), Y(Tm));
        ctx.lineTo(X((i + 1) * ds), Y(Tn));
        Tm = Tn;
      }
      ctx.stroke();
      ctx.beginPath();
      ctx.strokeStyle = C.accent;
      for (let i = 0; i < n; i++) {
        const sm = (i + 0.5) * ds;
        ctx.moveTo(X(sm), by + 8);
        ctx.lineTo(X(sm), gy0 - 4);
      }
      ctx.globalAlpha = 0.15;
      ctx.stroke();
      ctx.globalAlpha = 1;
      for (let i = 0; i < n; i++) UI.draw.dot(ctx, X((i + 0.5) * ds), by, 2.6, '#16181c', C.accent);
      UI.draw.text(ctx, L({ en: 'exact', mn: 'яг', ja: '厳密' }), sx1 - 4, Y(Tend) - 12, C.text, { size: 11, align: 'right' });
      UI.draw.text(ctx, L({ en: 'ray march', mn: 'ray march', ja: 'レイマーチ' }), sx1 - 4, Y(Tm) + 14, C.accent, { size: 11, align: 'right' });
      let hov = '';
      if (hx != null && hx >= sx0 && hx <= sx1) {
        const s = ((hx - sx0) / (sx1 - sx0)) * d, T = Math.exp(-opticalDepth(s, 200));
        UI.draw.line(ctx, hx, gy0, hx, gy1, 'rgba(255,255,255,.45)');
        UI.draw.dot(ctx, hx, Y(T), 3.5, C.yellow);
        hov = `<div class="calc wrap">s = ${f2(s)} m · σ(s) = ${f2(sigma(s))} · T(s) = <b>${f2(T)}</b></div>`;
      }
      const key = JSON.stringify(st) + hov;
      if (key !== last) {
        last = key;
        const T = Tend, sc = st.albedo * (1 - T), ab = (1 - st.albedo) * (1 - T), err = Math.abs(Tm - T);
        w.readout.innerHTML =
          `<div class="calc wrap">T = e<sup>−∫σ ds</sup>${st.noise ? '' : ` = e<sup>−σ·d</sup> = e<sup>−${f2(st.dens)}·${UI.f(d, 1)}</sup>`} = <b>${f2(T)}</b></div>` +
          `<div class="calc wrap">${L({ en: 'passes straight through', mn: 'шууд нэвтэрнэ', ja: 'まっすぐ通り抜ける' })}: <b>${pct(T)}</b><br>${L({ en: 'scattered (fog glows)', mn: 'сарнина (манан гэрэлтэнэ)', ja: '散乱（霧が光る）' })}: <b>${pct(sc)}</b><br>${L({ en: 'absorbed (turns dark)', mn: 'шингэнэ (харанхуйлна)', ja: '吸収（暗くなる）' })}: <b>${pct(ab)}</b></div>` +
          (st.noise ? '' : `<div class="calc">${L({ en: 'half the light is gone after', mn: 'гэрлийн хагас нь алга болох зай', ja: '光が半分になる距離' })} ln 2 / σ = <b>${f2(Math.LN2 / st.dens)} m</b></div>`) +
          `<div class="calc wrap">${L({ en: 'ray march', mn: 'ray march', ja: 'レイマーチ' })} (${n} ${L({ en: 'steps', mn: 'алхам', ja: 'ステップ' })}): ${f2(Tm)} · ${L({ en: 'error', mn: 'алдаа', ja: '誤差' })} <b style="color:${err > 0.02 ? C.x : C.accent}">${f2(err)}</b></div>` +
          hov;
      }
    });
  }

  // ------------------------------------------------------------------ widget: phase function (anisotropy)
  const hg = (g, c) => (1 - g * g) / (4 * Math.PI * Math.pow(1 + g * g - 2 * g * c, 1.5));
  function phase(el) {
    const w = UI.frame(el, { aspect: 1.5 });
    let g = 0.6;
    UI.slider(w.controls, { label: { en: 'Anisotropy g', mn: 'Anisotropy g', ja: '異方性 g（Anisotropy）' }, min: -0.95, max: 0.95, step: 0.01, value: g, onInput: (v) => (g = v) });
    const img = document.createElement('canvas');
    const IS = 120;
    img.width = img.height = IS;
    const ictx = img.getContext('2d'), id = ictx.createImageData(IS, IS);
    let lastG = null, last = '';
    APP.anim(el, () => {
      const G = w.g, ctx = G.ctx, W = G.w, H = G.h;
      G.begin(C.bg);
      // left: polar plot of p(θ); light comes from the left and travels right
      const cx = W * 0.3, cy = H * 0.52, R = Math.min(W * 0.25, H * 0.4);
      const pmax = Math.max(hg(g, 1), hg(g, -1));
      for (const r of [0.5, 1]) {
        ctx.strokeStyle = C.grid;
        ctx.beginPath();
        ctx.arc(cx, cy, R * r, 0, 2 * Math.PI);
        ctx.stroke();
      }
      UI.draw.line(ctx, cx - R * 1.15, cy, cx + R * 1.15, cy, C.grid2);
      ctx.beginPath();
      for (let i = 0; i <= 180; i++) {
        const th = (i / 180) * 2 * Math.PI, r = (hg(g, Math.cos(th)) / pmax) * R;
        const x = cx + r * Math.cos(th), y = cy - r * Math.sin(th);
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(255,166,77,.16)';
      ctx.fill();
      ctx.strokeStyle = C.accent;
      ctx.lineWidth = 2;
      ctx.stroke();
      UI.draw.arrow(ctx, cx - R * 1.2, cy, cx - 10, cy, C.yellow, 2.4, 10);
      UI.draw.dot(ctx, cx, cy, 4, '#fff');
      UI.draw.text(ctx, L({ en: 'light in', mn: 'орох гэрэл', ja: '入射光' }), cx - R * 1.2, cy - 14, C.yellow, { size: 11 });
      UI.draw.text(ctx, L({ en: 'forward (θ = 0°)', mn: 'урагш (θ = 0°)', ja: '前方（θ = 0°）' }), cx + R * 1.12, cy + R * 0.75, C.dim, { size: 11, align: 'right' });
      UI.draw.text(ctx, L({ en: 'back (180°)', mn: 'ухрах (180°)', ja: '後方（180°）' }), cx - R * 1.12, cy + R * 0.75, C.dim, { size: 11 });
      // right: what a camera sees looking at the sun through fog; brightness = p(angle from the sun)
      if (g !== lastG) {
        lastG = g;
        const fov = 140 * DEG;
        for (let j = 0; j < IS; j++)
          for (let i = 0; i < IS; i++) {
            const u = ((i + 0.5) / IS - 0.5) * 2, v = ((j + 0.5) / IS - 0.5) * 2;
            const dir = V3.norm([u * Math.tan(fov / 2), v * Math.tan(fov / 2), 1]);
            const c = dir[2]; // cos of the angle to the sun, which sits straight ahead
            let L0 = hg(g, c) * 1.6;
            const k = 1 - Math.exp(-L0 * 1.2);
            const o = (j * IS + i) * 4;
            id.data[o] = 255 * Math.min(1, k * 1.05 + 0.05);
            id.data[o + 1] = 255 * Math.min(1, k * 0.92 + 0.06);
            id.data[o + 2] = 255 * Math.min(1, k * 0.72 + 0.09);
            id.data[o + 3] = 255;
            if (c > 0.9995) id.data[o] = id.data[o + 1] = id.data[o + 2] = 255;
          }
        ictx.putImageData(id, 0, 0);
      }
      const S = Math.min(W * 0.36, H * 0.74), ix = W * 0.6, iy = (H - S) / 2;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(img, ix, iy, S, S);
      ctx.strokeStyle = C.grid2;
      ctx.strokeRect(ix, iy, S, S);
      UI.draw.text(ctx, L({ en: 'camera looking at the sun through fog', mn: 'манангаар нар руу харсан камер', ja: '霧ごしに太陽を見るカメラ' }), ix + S / 2, iy + S + 13, C.dim, { size: 11, align: 'center' });
      const key = g.toFixed(2);
      if (key !== last) {
        last = key;
        const f = hg(g, 1), b = hg(g, -1), s90 = hg(g, 0);
        w.readout.innerHTML =
          `<div class="calc wrap">p(θ) = (1 − g²) / (4π (1 + g² − 2g cos θ)<sup>3/2</sup>)</div>` +
          `<div class="calc wrap">p(0°) = <b>${UI.f(f, 3)}</b> · p(90°) = ${UI.f(s90, 3)} · p(180°) = <b>${UI.f(b, 3)}</b><br>${L({ en: 'forward : back', mn: 'урагш : ухрах', ja: '前方 : 後方' })} = <b>${f >= b ? UI.f(f / b, 1) + ' : 1' : '1 : ' + UI.f(b / f, 1)}</b></div>` +
          `<div class="calc wrap muted">${g > 0.2 ? L({ en: 'Forward scattering: a bright halo around the sun, and a dull fog when the sun is behind you. Clouds, haze and smoke are g ≈ 0.5 to 0.9.', mn: 'Урагш сарнил: нарны эргэн тойронд тод хүрээ, нар ард байхад бүдэг манан. Үүл, утаа, мананцар g ≈ 0.5–0.9.', ja: '前方散乱：太陽のまわりに明るい光輪ができ、太陽を背にすると霧はくすむ。雲・もや・煙は g ≈ 0.5〜0.9。' }) : g < -0.2 ? L({ en: 'Back scattering: light bounces back towards the source. Rare in nature (some dust, the Moon’s surface).', mn: 'Ухрах сарнил: гэрэл эх үүсвэр рүүгээ ойно. Байгальд ховор (зарим тоос, сарны гадарга).', ja: '後方散乱：光は光源の方へ跳ね返る。自然界ではまれ（ある種のちり、月面）。' }) : L({ en: 'Isotropic: every direction equally likely. The fog looks the same wherever you look.', mn: 'Изотроп: бүх чиглэл адил магадлалтай. Манан хаашаа ч харсан адилхан.', ja: '等方的：どの方向も同じ確率。どこを見ても霧は同じに見える。' })}</div>`;
      }
    });
  }

  // ------------------------------------------------------------------ widget: subsurface scattering as random walks, one per colour channel
  const PRESETS = {
    skin: { r: [1.0, 0.2, 0.1], base: [0.9, 0.62, 0.5] },
    marble: { r: [1, 1, 1], base: [0.92, 0.9, 0.86] },
    wax: { r: [0.9, 0.6, 0.25], base: [0.95, 0.8, 0.55] },
    jade: { r: [0.3, 1, 0.5], base: [0.45, 0.85, 0.55] },
  };
  function sss(el) {
    const w = UI.frame(el, { aspect: 1.2 });
    const st = { preset: 'skin', scale: 0.25, paths: true };
    let acc = null, total = 0, live = [];
    const reset = () => ((acc = [new Float32Array(160), new Float32Array(160), new Float32Array(160)]), (total = 0), (sum = [0, 0, 0]), (cnt = [0, 0, 0]), (exits = [0, 0, 0]));
    let sum, cnt, exits;
    reset();
    UI.seg(w.controls, { label: { en: 'Subsurface Radius (R, G, B)', mn: 'Subsurface Radius (R, G, B)', ja: 'Subsurface Radius（R, G, B）' }, options: [['skin', { en: 'skin 1 · 0.2 · 0.1', mn: 'арьс 1 · 0.2 · 0.1', ja: '肌 1・0.2・0.1' }], ['marble', { en: 'marble', mn: 'гантиг', ja: '大理石' }], ['wax', { en: 'wax', mn: 'лав', ja: 'ろう' }], ['jade', { en: 'jade', mn: 'хаш', ja: 'ひすい' }]], value: st.preset, onChange: (v) => ((st.preset = v), reset()) });
    UI.slider(w.controls, { label: 'Subsurface Scale', min: 0.03, max: 0.6, step: 0.01, value: st.scale, onInput: (v) => ((st.scale = v), reset()) });
    UI.toggle(w.controls, { label: { en: 'Show some random walks', mn: 'Зарим санамсаргүй алхалтыг харуулах', ja: 'ランダムウォークをいくつか表示' }, value: st.paths, onChange: (v) => (st.paths = v) });
    UI.button(w.controls, { en: 'Restart', mn: 'Дахин эхлэх', ja: 'やり直す' }, reset);
    const CH = ['#ff4f6a', '#8bdc2a', '#3d9bff'];
    // one walk in 3D, seen from the side (x, depth); light enters at x = 0 going straight down
    function walk(c, keep) {
      const mfp = PRESETS[st.preset].r[c] * st.scale * 0.35;
      let p = [0, 0, 0], d = [0, -1, 0];
      const pts = keep ? [[0, 0]] : null;
      for (let k = 0; k < 120; k++) {
        const s = -Math.log(1 - Math.random()) * mfp;
        p = V3.add(p, V3.scale(d, s));
        if (p[1] > 0) {
          // left through the top surface: where?
          const back = p[1] / Math.max(1e-6, d[1]);
          const ex = p[0] - d[0] * back;
          if (pts) pts.push([ex, 0]);
          return { ex, pts };
        }
        if (pts) pts.push([p[0], p[1]]);
        if (Math.random() > 0.97) return { ex: null, pts }; // absorbed
        const z = 2 * Math.random() - 1, a = 2 * Math.PI * Math.random(), r = Math.sqrt(1 - z * z);
        d = [r * Math.cos(a), z, r * Math.sin(a)];
      }
      return { ex: null, pts };
    }
    let last = '';
    APP.anim(el, () => {
      const g = w.g, ctx = g.ctx, W = g.w, H = g.h;
      // simulate a batch every frame (progressive, like a path tracer)
      if (total < 30000) {
        for (let k = 0; k < 300; k++) {
          const c = k % 3, r = walk(c, false);
          cnt[c]++;
          if (r.ex != null) {
            const b = Math.floor((r.ex / 1 + 1) * 80);
            if (b >= 0 && b < 160) acc[c][b] += 1;
            sum[c] += Math.abs(r.ex);
            exits[c]++;
          }
        }
        total += 300;
      }
      if (st.paths && Math.random() < 0.25) {
        live.push({ c: live.length % 3, ...walk(live.length % 3, true), age: 0 });
        if (live.length > 24) live.shift();
      }
      g.begin(C.bg);
      const sy = H * 0.42, x0 = 20, x1 = W - 20, Z = (x1 - x0) / 2 / 0.6, X = (x) => (x0 + x1) / 2 + x * Z, Y = (y) => sy - y * Z;
      // material below the surface
      const grd = ctx.createLinearGradient(0, sy, 0, H);
      const base = PRESETS[st.preset].base;
      grd.addColorStop(0, `rgba(${base.map((v) => Math.round(v * 90)).join(',')},1)`);
      grd.addColorStop(1, '#16181c');
      ctx.fillStyle = grd;
      ctx.fillRect(0, sy, W, H - sy);
      // what the surface looks like: exit light per channel, mixed into a colour strip
      // smooth the histograms a little, and compare channels per walk sent in
      const sm = acc.map((a, c) => {
        const o = new Float32Array(160), k = [1, 2, 3, 2, 1];
        for (let b = 0; b < 160; b++) {
          let v = 0;
          for (let j = -2; j <= 2; j++) v += (a[clamp(b + j, 0, 159)] * k[j + 2]) / 9;
          o[b] = v / Math.max(1, cnt[c]);
        }
        return o;
      });
      const peak = Math.max(1e-9, ...sm.map((a) => Math.max(...a)));
      for (let b = 0; b < 160; b++) {
        const col = sm.map((a, c) => Math.min(1, Math.pow(a[b] / peak, 0.5) * base[c] * 1.25));
        ctx.fillStyle = `rgb(${col.map((v) => Math.round(v * 255)).join(',')})`;
        ctx.fillRect(X(b / 80 - 1), sy - 8, Z / 80 + 0.6, 8);
      }
      // exit profiles above the surface
      sm.forEach((a, c) => {
        ctx.strokeStyle = CH[c];
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let b = 32; b < 128; b++) {
          const v = Math.pow(a[b] / peak, 0.5);
          const x = X(b / 80 - 1 + 1 / 160), y = sy - 14 - v * (sy - 40);
          b > 32 ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.stroke();
      });
      // random walks
      if (st.paths)
        live.forEach((p) => {
          if (!p.pts) return;
          ctx.strokeStyle = CH[p.c];
          ctx.globalAlpha = 0.55;
          ctx.lineWidth = 1;
          ctx.beginPath();
          p.pts.forEach((q, i) => (i ? ctx.lineTo(X(q[0]), Y(q[1])) : ctx.moveTo(X(q[0]), Y(q[1]))));
          ctx.stroke();
          ctx.globalAlpha = 1;
          if (p.ex != null) UI.draw.dot(ctx, X(p.ex), sy, 2.2, CH[p.c]);
        });
      UI.draw.arrow(ctx, X(0), 14, X(0), sy - 10, C.yellow, 2.2, 9);
      UI.draw.text(ctx, L({ en: 'light enters here', mn: 'гэрэл энд орно', ja: 'ここから光が入る' }), X(0) + 8, 20, C.yellow, { size: 11 });
      UI.draw.text(ctx, L({ en: 'light leaving the surface (per channel)', mn: 'гадаргаас гарах гэрэл (суваг тус бүр)', ja: '表面から出てくる光（チャンネルごと）' }), x0, sy - 22 - (sy - 40), C.dim, { size: 11 });
      const key = total + st.preset + st.scale;
      if (key !== last && total % 3000 === 0) {
        last = key;
        const r = PRESETS[st.preset].r;
        w.readout.innerHTML =
          `<div class="calc">${L({ en: 'walks', mn: 'алхалт', ja: 'ウォーク数' })}: ${total}</div>` +
          `<div class="calc wrap">${['R', 'G', 'B'].map((n, c) => `<span style="color:${CH[c]}">■</span> ${n}: r = ${f2(r[c] * st.scale)} m · ${L({ en: 'mean exit', mn: 'дундаж гарах', ja: '平均の出口' })} <b>${UI.f(sum[c] / Math.max(1, exits[c]) / 0.35, 3)} m</b> · ${L({ en: 'comes out', mn: 'гарсан', ja: '出てきた割合' })} ${UI.f((100 * exits[c]) / Math.max(1, cnt[c]), 0)}%`).join('<br>')}</div>` +
          `<div class="calc wrap muted">${L({ en: 'Each channel has its own radius: how far that colour wanders under the surface before it comes out. Skin lets red travel farthest, so shadows and edges glow red.', mn: 'Суваг бүр өөрийн радиустай: тэр өнгө гадаргаас гарахаас өмнө доогуур хэр хол тэнүүчлэхийг хэлнэ. Арьсанд улаан хамгийн хол явдаг тул сүүдэр, ирмэг улаан гэрэлтэнэ.', ja: 'チャンネルごとに半径がある：その色が表面の下をどこまでさまよってから出てくるか。肌では赤がいちばん遠くまで進むので、影や輪郭が赤く光る。' })}</div>`;
      }
    });
  }

  // ------------------------------------------------------------------ text
  const body = {
    en: `
<h2>Light inside things</h2>
<p>So far every material has been a <em>surface</em>: light hits it and bounces off (chapter {{#materials}}). Smoke, fog, clouds, fire, murky water, milk, skin and marble do not work like that. Light goes <em>into</em> them and travels some distance before something happens. Inside, tiny particles do one of two things to a ray: <strong>absorb</strong> it (the energy becomes heat and the medium looks dark, like soot) or <strong>scatter</strong> it into a new direction (the medium glows, like fog in headlights). Together these are the <strong>extinction</strong>, and its strength per metre is the <strong>density</strong> σ.</p>

<h2>Beer–Lambert: light fades exponentially</h2>
<p>In each short distance ds, a fixed fraction σ·ds of the light that is still left gets removed. A fixed fraction of what remains, again and again, is exactly what an exponential does, so the share of light that makes it through a thickness d, the <strong>transmittance</strong>, is</p>
<div class="eq">T = e<sup>−σ · d</sup> &nbsp;&nbsp; or, when the density varies, &nbsp;&nbsp; T = e<sup>−∫σ(s) ds</sup><small>double the density or the thickness and you square the transmittance: 0.5 becomes 0.25</small></div>
<p>When the density varies (smoke, clouds, a noise texture plugged into Density), the integral has no formula. The renderer <strong>ray marches</strong>: it walks along the ray in steps, looks up the density once per step and treats it as constant until the next. Few steps are fast but miss detail and get the brightness wrong; Blender calls this <b>Step Rate</b> in Cycles and <b>Volumes ▸ Steps</b> in EEVEE.</p>
<div data-w="beer"></div>
${box('try', 'en', `<ul><li>Turn off <b>Uneven density</b>. Double the thickness: the light that gets through is squared, not halved. The readout shows the half-value distance ln 2 / σ.</li>
<li>Slide <b>Scattering share</b> to 0: the beam fades but nothing glows. That is pure absorption, Blender’s <b>Volume Absorption</b> node, used for tinted glass and dark liquids. At 1 the same light is lost from the beam but turns into glowing fog: <b>Volume Scatter</b>.</li>
<li>Turn the noise back on and set <b>Ray-march steps</b> to 2: the orange staircase misses the dense patches and the answer is badly off. At 32 it hugs the white curve.</li></ul>`)}

<h2>Which way does scattered light go? The phase function</h2>
<p>When a particle scatters light, the new direction is not always random. The <strong>phase function</strong> p(θ) gives the probability of each angle θ away from the original direction. Blender uses the Henyey–Greenstein formula, controlled by one number, the <b>Anisotropy</b> g:</p>
<div class="eq">p(θ) = (1 − g²) / (4π · (1 + g² − 2g cos θ)<sup>3/2</sup>)</div>
<p>g = 0 scatters equally in every direction. g &gt; 0 sends most light onwards, roughly in the direction it was already going (forward scattering): this is why fog and clouds are brilliant around the sun and dull when the sun is behind you, and why “god rays” are best seen looking towards the light. g &lt; 0 bounces it back.</p>
<div data-w="phase"></div>
${box('try', 'en', `<ul><li>Start at g = 0: a circle, and the camera view is evenly grey.</li>
<li>Raise g to 0.8: the lobe stretches forward, and the sun gets a tight bright halo with darker sky around it. Real fog and cloud droplets are around 0.7 to 0.9.</li>
<li>Go negative: the lobe points back towards the light, and the camera now sees the brightest fog <em>away</em> from the sun.</li></ul>`)}

<h2>Subsurface scattering: light that walks under the skin</h2>
<p>Skin, wax, marble, milk, leaves and jade are solid, but light still gets in. A ray enters, scatters many times in the first millimetres, and comes out somewhere else, often with a different colour. That is <strong>subsurface scattering</strong> (SSS). Without it, skin looks like painted plastic; with it, shadow edges and thin parts such as ears and fingers glow warm.</p>
<p>Cycles computes it the honest way, as a <strong>random walk</strong>. Inside the material, the ray goes straight for a random distance (with the same exponential as Beer–Lambert), picks a new random direction, and repeats until it leaves through the surface or is absorbed. The average step length is the <b>radius</b>, and it is set <em>per colour channel</em>: in skin, red light travels several times farther than green or blue, because blood absorbs blue and green. <b>Subsurface Scale</b> multiplies all three, and should match the size of the object in metres.</p>
<div data-w="sss"></div>
${box('try', 'en', `<ul><li>With the <b>skin</b> preset, watch the curves build up: the red one is much wider. Look at the colour strip: white-ish where the light went in, then a red fringe where only red still comes out.</li>
<li>Switch to <b>marble</b>: all three radii are equal, so the glow spreads without changing colour.</li>
<li>Raise <b>Subsurface Scale</b>: the same material looks like a much smaller object (light reaches deeper relative to its size), so it becomes more translucent, like wax or soap.</li></ul>`)}
${box('blender', 'en', `<ul><li>A volume is a material on the <b>Volume</b> output of the Material Output node, used inside a closed mesh (or on the World for fog that fills the scene). <b>Principled Volume</b> has Density, Color (scattering), Absorption Color, Anisotropy, and Emission / Blackbody for fire.</li>
<li>Smoke and fire simulations, and VDB files from other programs, become <b>Volume</b> objects whose density is a 3D grid; the material reads it with an Attribute node (density, flame, temperature).</li>
<li>Render settings ▸ Volumes: <b>Step Rate</b> (Cycles) or <b>Steps</b> / Tile Size (EEVEE). Turn on <b>Volumetric Shadows</b> in EEVEE for god rays.</li>
<li>SSS lives in the Principled BSDF ▸ <b>Subsurface</b>: Weight, <b>Radius</b> (R, G, B), <b>Scale</b>, and the method (Random Walk is the accurate one). Base Color sets the overall tint.</li></ul>`)}
${box('key', 'en', `<p>Inside a medium, light is absorbed or scattered with a strength σ per metre, and what is left after a distance d is e<sup>−σd</sup> (Beer–Lambert). Uneven media are ray marched in steps. The phase function, set by the anisotropy g, says where scattered light goes: forward scattering makes halos around lights. Subsurface scattering is the same physics in a dense solid: a random walk whose length is set per colour by the radius.</p>`)}`,

    mn: `
<h2>Юмны доторх гэрэл</h2>
<p>Одоог хүртэл бүх материал <em>гадарга</em> байлаа: гэрэл тусаад ойно ({{#materials}}-р бүлэг). Утаа, манан, үүл, гал, булингартай ус, сүү, арьс, гантиг ингэж ажилладаггүй. Гэрэл тэдний <em>дотор</em> орж, ямар нэг зүйл тохиолдохоос өмнө тодорхой зай туулна. Дотор нь жижиг бөөмс цацрагт хоёрын нэгийг хийнэ: <strong>шингээнэ</strong> (энерги дулаан болж, орчин хар тортог шиг харанхуй харагдана) эсвэл шинэ чиглэлд <strong>сарниулна</strong> (машины гэрэлд манан шиг орчин гэрэлтэнэ). Хамтдаа эдгээрийг <strong>унтралт</strong> (extinction) гэх бөгөөд метр тутмын хүчийг <strong>нягт</strong> σ гэнэ.</p>

<h2>Бээр–Ламберт: гэрэл экспоненциалаар сулардаг</h2>
<p>Богино зай ds бүрт үлдсэн гэрлийн тогтмол хувь σ·ds хасагдана. Үлдсэний тогтмол хувийг дахин дахин хасах нь яг экспоненциал тул d зузаанаар нэвтэрсэн гэрлийн хувь буюу <strong>нэвтрэлт</strong> (transmittance):</p>
<div class="eq">T = e<sup>−σ · d</sup> &nbsp;&nbsp; эсвэл нягт өөрчлөгдвөл &nbsp;&nbsp; T = e<sup>−∫σ(s) ds</sup><small>нягт эсвэл зузааныг хоёр дахин нэмбэл нэвтрэлт квадрат болно: 0.5 нь 0.25 болно</small></div>
<p>Нягт өөрчлөгдөх үед (утаа, үүл, Density-д холбосон шуугиан текстур) интегралд томьёо байхгүй. Рендерлэгч <strong>ray march</strong> хийнэ: цацрагийн дагуу алхмаар явж, алхам бүрт нягтыг нэг удаа харж, дараагийнх хүртэл тогтмол гэж үзнэ. Цөөн алхам хурдан ч нарийн хэсгийг алдаж, гэрэлтэлтийг буруу гаргана; Blender үүнийг Cycles-д <b>Step Rate</b>, EEVEE-д <b>Volumes ▸ Steps</b> гэдэг.</p>
<div data-w="beer"></div>
${box('try', 'mn', `<ul><li><b>Жигд бус нягт</b>-ыг унтраа. Зузааныг хоёр дахин нэм: нэвтэрсэн гэрэл хагас биш, квадрат болно. Уншилт хагасын зай ln 2 / σ-г харуулна.</li>
<li><b>Сарнилын хувь</b>-ыг 0 болго: туяа сулрах ч юу ч гэрэлтэхгүй. Энэ бол цэвэр шингээлт, Blender-ийн <b>Volume Absorption</b> зангилаа, өнгөт шил, бараан шингэнд ашиглана. 1 үед туяанаас адил гэрэл алдагдах ч гэрэлтэх манан болно: <b>Volume Scatter</b>.</li>
<li>Шуугианыг буцааж асаагаад <b>Ray-march алхам</b>-ыг 2 болго: улбар шар шат нягт хэсгийг алдаж хариу их зөрнө. 32 үед цагаан муруйг дагана.</li></ul>`)}

<h2>Сарнисан гэрэл хаашаа явах вэ? Фазын функц</h2>
<p>Бөөм гэрлийг сарниулахад шинэ чиглэл үргэлж санамсаргүй байдаггүй. <strong>Фазын функц</strong> p(θ) анхны чиглэлээс θ өнцгөөр хазайх магадлалыг өгнө. Blender нэг тоо, <b>Anisotropy</b> g-ээр удирддаг Хеньи–Гринстейний томьёог ашигладаг:</p>
<div class="eq">p(θ) = (1 − g²) / (4π · (1 + g² − 2g cos θ)<sup>3/2</sup>)</div>
<p>g = 0 бүх чиглэлд адил сарниулна. g &gt; 0 ихэнх гэрлийг урагш, явж байсан чиглэлд нь ойролцоо илгээнэ (урагш сарнил): тиймээс манан, үүл нарны орчимд гялалзаж, нар ард байхад бүдэг харагдана, «бурхны туяа» гэрэл рүү харахад хамгийн сайн харагдана. g &lt; 0 буцааж ойлгоно.</p>
<div data-w="phase"></div>
${box('try', 'mn', `<ul><li>g = 0-оос эхэл: тойрог, камерын харагдац жигд саарал.</li>
<li>g-г 0.8 болго: дэлбээ урагш сунаж, нар нарийн тод хүрээтэй, эргэн тойрон тэнгэр бараан болно. Жинхэнэ манан, үүлний дусал 0.7–0.9 орчим.</li>
<li>Сөрөг рүү шилж: дэлбээ гэрэл рүү буцаж чиглэх ба камер хамгийн тод мананг нарнаас <em>холдсон</em> зүгт харна.</li></ul>`)}

<h2>Гадаргын доорх сарнил: арьсан доогуур алхах гэрэл</h2>
<p>Арьс, лав, гантиг, сүү, навч, хаш хатуу ч гэрэл орж чаддаг. Цацраг орж, эхний хэдэн миллиметрт олон удаа сарниад өөр газраас, ихэвчлэн өөр өнгөтэй гарна. Энэ бол <strong>гадаргын доорх сарнил</strong> (SSS). Үүнгүйгээр арьс будсан хуванцар шиг; үүнтэй бол сүүдрийн ирмэг, чих, хуруу зэрэг нимгэн хэсэг дулаан гэрэлтэнэ.</p>
<p>Cycles үүнийг шударгаар, <strong>санамсаргүй алхалтаар</strong> тооцоолно. Материал дотор цацраг санамсаргүй зай (Бээр–Ламбертийн адил экспоненциалаар) шулуун явж, шинэ санамсаргүй чиглэл сонгож, гадаргаар гарах эсвэл шингэтэл давтана. Дундаж алхмын урт бол <b>радиус</b> бөгөөд <em>өнгөний суваг тус бүрээр</em> тохируулна: арьсанд цус цэнхэр, ногоон гэрлийг шингээдэг тул улаан гэрэл ногоон, цэнхэрээс хэд дахин хол явна. <b>Subsurface Scale</b> гурвууланг нь үржүүлэх бөгөөд объектын хэмжээтэй метрээр тохирох ёстой.</p>
<div data-w="sss"></div>
${box('try', 'mn', `<ul><li><b>арьс</b> бэлдцээр муруйнууд хуримтлагдахыг ажигла: улаан нь хамаагүй өргөн. Өнгөт туузыг хар: гэрэл орсон газар цагаавтар, дараа нь зөвхөн улаан гарч ирэх улаан хүрээ.</li>
<li><b>гантиг</b> руу шилж: гурван радиус тэнцүү тул туяа өнгө өөрчлөхгүйгээр тархана.</li>
<li><b>Subsurface Scale</b>-ийг өсгө: ижил материал хамаагүй жижиг объект шиг харагдана (хэмжээтэйгээ харьцуулахад гэрэл гүн орно), тиймээс лав, саван шиг тунгалаг болно.</li></ul>`)}
${box('blender', 'mn', `<ul><li>Эзлэхүүн бол Material Output зангилааны <b>Volume</b> гаралт дээрх материал, хаалттай меш дотор ашиглана (эсвэл үзэгдлийг дүүргэх мананд World дээр). <b>Principled Volume</b>-д Density, Color (сарнил), Absorption Color, Anisotropy, галд Emission / Blackbody бий.</li>
<li>Утаа, галын симуляц болон бусад программын VDB файл нягт нь 3D тор болох <b>Volume</b> объект болно; материал үүнийг Attribute зангилаагаар уншина (density, flame, temperature).</li>
<li>Render тохиргоо ▸ Volumes: <b>Step Rate</b> (Cycles) эсвэл <b>Steps</b> / Tile Size (EEVEE). Бурхны туяанд EEVEE-д <b>Volumetric Shadows</b>-ыг асаа.</li>
<li>SSS нь Principled BSDF ▸ <b>Subsurface</b>-д байна: Weight, <b>Radius</b> (R, G, B), <b>Scale</b>, арга (Random Walk нь нарийвчлалтай). Base Color ерөнхий өнгийг өгнө.</li></ul>`)}
${box('key', 'mn', `<p>Орчин дотор гэрэл метр тутамд σ хүчээр шингэх эсвэл сарних ба d зайн дараа үлдэх нь e<sup>−σd</sup> (Бээр–Ламберт). Жигд бус орчныг алхмаар ray march хийнэ. Anisotropy g-ээр тохируулдаг фазын функц сарнисан гэрэл хаашаа явахыг хэлнэ: урагш сарнил гэрлийн эргэн тойронд хүрээ үүсгэнэ. Гадаргын доорх сарнил бол нягт хатуу биет дэх ижил физик: урт нь өнгө тус бүрээр радиусаар тогтоогдох санамсаргүй алхалт.</p>`)}`,

    ja: `
<h2>ものの中を進む光</h2>
<p>ここまでの材質はすべて<em>表面</em>でした。光が当たって跳ね返ります（第{{#materials}}章）。煙、霧、雲、炎、濁った水、牛乳、肌、大理石はそうではありません。光はそれらの<em>中へ</em>入り、何かが起きるまでしばらく進みます。中では小さな粒子が光線に2つのうちどちらかをします。<strong>吸収</strong>（エネルギーが熱になり、すすのように暗く見える）か、新しい方向へ<strong>散乱</strong>（ヘッドライトの中の霧のように光って見える）。この2つを合わせて<strong>消散</strong>（extinction）と呼び、1 mあたりの強さが<strong>密度</strong> σ です。</p>

<h2>ベール＝ランベルト：光は指数関数的に弱まる</h2>
<p>短い距離 ds ごとに、まだ残っている光の一定の割合 σ·ds が取り除かれます。残りの一定割合をくり返し取り除くのはまさに指数関数なので、厚さ d を通り抜ける光の割合、<strong>透過率</strong>は</p>
<div class="eq">T = e<sup>−σ · d</sup> &nbsp;&nbsp; 密度が変わるなら &nbsp;&nbsp; T = e<sup>−∫σ(s) ds</sup><small>密度か厚さを2倍にすると透過率は2乗になる：0.5 は 0.25 に</small></div>
<p>密度がむらのあるとき（煙、雲、Densityにつないだノイズテクスチャ）、この積分には式がありません。レンダラーは<strong>レイマーチ</strong>をします。光線に沿ってステップごとに進み、各ステップで密度を1回調べ、次のステップまで一定とみなします。ステップが少ないと速いけれど細部を見逃し、明るさを間違えます。BlenderではCyclesの<b>Step Rate</b>、EEVEEの<b>Volumes ▸ Steps</b>です。</p>
<div data-w="beer"></div>
${box('try', 'ja', `<ul><li><b>密度にむら</b>をオフにして厚さを2倍に：通り抜ける光は半分ではなく2乗になります。読み取り欄に半減距離 ln 2 / σ が出ます。</li>
<li><b>散乱の割合</b>を0に：光線は弱まりますが、何も光りません。純粋な吸収、Blenderの <b>Volume Absorption</b> ノードで、色つきガラスや暗い液体に使います。1にすると、光線から同じだけ光が失われますが、光る霧になります：<b>Volume Scatter</b>。</li>
<li>ノイズを戻して<b>レイマーチのステップ数</b>を2に：オレンジの階段が濃い部分を見逃し、答えが大きくずれます。32なら白い曲線にぴったり沿います。</li></ul>`)}

<h2>散乱した光はどちらへ行く？ 位相関数</h2>
<p>粒子が光を散乱するとき、新しい向きはいつもでたらめとは限りません。<strong>位相関数</strong> p(θ) は、元の向きから角度 θ だけ曲がる確率を表します。Blenderはヘニエイ＝グリーンスタインの式を使い、1つの数 <b>Anisotropy</b>（異方性）g で調整します：</p>
<div class="eq">p(θ) = (1 − g²) / (4π · (1 + g² − 2g cos θ)<sup>3/2</sup>)</div>
<p>g = 0 ならすべての方向に同じだけ散乱。g &gt; 0 なら光の大半はそのまま前へ進みます（前方散乱）。霧や雲が太陽のまわりでまぶしく、太陽を背にするとくすんで見えるのも、「天使のはしご」が光の方を向いたときにいちばんよく見えるのもこのためです。g &lt; 0 なら後ろへ跳ね返ります。</p>
<div data-w="phase"></div>
${box('try', 'ja', `<ul><li>g = 0 から：円になり、カメラの像は一様な灰色です。</li>
<li>g を0.8に：山が前へ伸び、太陽のまわりに小さく明るい光輪ができ、周囲の空は暗くなります。本物の霧や雲の水滴は0.7〜0.9くらい。</li>
<li>マイナスにすると、山は光源の方を向き、カメラはいちばん明るい霧を太陽と<em>反対側</em>に見ます。</li></ul>`)}

<h2>表面下散乱：肌の下を歩く光</h2>
<p>肌、ろう、大理石、牛乳、葉、ひすいは固体ですが、それでも光は入ります。光線は入ってすぐの数ミリで何度も散乱し、別の場所から、しばしば別の色になって出てきます。これが<strong>表面下散乱</strong>（SSS）です。これがないと肌は塗装したプラスチックのよう。あると、影の境目や耳・指のような薄い部分が暖かく光ります。</p>
<p>Cyclesはこれを正直に、<strong>ランダムウォーク</strong>として計算します。材質の中で光線はランダムな距離（ベール＝ランベルトと同じ指数分布）だけまっすぐ進み、新しいランダムな向きを選び、表面から出るか吸収されるまでくり返します。平均の一歩の長さが<b>半径</b>（Radius）で、<em>色チャンネルごと</em>に設定します。肌では血が青と緑を吸収するので、赤い光は緑や青の何倍も遠くまで進みます。<b>Subsurface Scale</b> は3つすべてに掛かり、オブジェクトの大きさ（メートル）に合わせるべきものです。</p>
<div data-w="sss"></div>
${box('try', 'ja', `<ul><li><b>肌</b>のプリセットで曲線がたまっていくのを見ましょう。赤がずっと広いです。色の帯を見ると、光が入ったところは白っぽく、その外側には赤だけが出てくる赤いふちがあります。</li>
<li><b>大理石</b>に切り替えると、3つの半径が同じなので、光は色を変えずに広がります。</li>
<li><b>Subsurface Scale</b> を上げると、同じ材質がずっと小さな物体のように見えます（大きさに対して光が深く届く）。ろうや石けんのように透き通ってきます。</li></ul>`)}
${box('blender', 'ja', `<ul><li>ボリュームは、マテリアル出力ノードの <b>Volume</b> 出力につないだマテリアルで、閉じたメッシュの中で使います（シーン全体を満たす霧ならワールドに）。<b>Principled Volume</b> には Density、Color（散乱）、Absorption Color、Anisotropy、炎用の Emission / Blackbody があります。</li>
<li>煙や炎のシミュレーション、ほかのソフトのVDBファイルは、密度が3Dグリッドの <b>Volume</b> オブジェクトになります。マテリアルは Attribute ノード（density、flame、temperature）でそれを読みます。</li>
<li>レンダー設定 ▸ ボリューム：<b>Step Rate</b>（Cycles）、<b>Steps</b> / Tile Size（EEVEE）。天使のはしごには EEVEE で <b>Volumetric Shadows</b> をオンに。</li>
<li>SSSはプリンシプルBSDF ▸ <b>Subsurface</b>：Weight、<b>Radius</b>（R, G, B）、<b>Scale</b>、方式（Random Walk が正確）。全体の色味は Base Color で決まります。</li></ul>`)}
${box('key', 'ja', `<p>媒質の中で光は1 mあたり σ の強さで吸収・散乱され、距離 d 進んだ後に残るのは e<sup>−σd</sup>（ベール＝ランベルト）。むらのある媒質はステップごとにレイマーチする。異方性 g で決まる位相関数が散乱光の行き先を決め、前方散乱は光源のまわりに光輪をつくる。表面下散乱は、密な固体の中での同じ物理で、一歩の長さを色ごとに半径で決めたランダムウォークである。</p>`)}`,
  };

  APP.chapter({
    id: 'volumes',
    num: 25,
    part: 4,
    title: { en: 'Volumes & subsurface scattering', mn: 'Эзлэхүүн ба гадаргын доорх сарнил', ja: 'ボリュームと表面下散乱' },
    lead: {
      en: 'Fog, smoke, skin and marble: light that travels inside things, fades by Beer–Lambert, scatters with a phase function and walks under the surface.',
      mn: 'Манан, утаа, арьс, гантиг: юмны дотор аялж, Бээр–Ламбертаар сулрах, фазын функцээр сарних, гадаргын доогуур алхах гэрэл.',
      ja: '霧、煙、肌、大理石：ものの中を進み、ベール＝ランベルトで弱まり、位相関数で散乱し、表面の下を歩く光。',
    },
    blurb: { en: 'Beer–Lambert, ray marching, anisotropy, random-walk SSS.', mn: 'Бээр–Ламберт, ray marching, anisotropy, санамсаргүй алхалтын SSS.', ja: 'ベール＝ランベルト・レイマーチ・異方性・ランダムウォークSSS。' },
    body,
    widgets: { beer, phase, sss },
  });
})();
