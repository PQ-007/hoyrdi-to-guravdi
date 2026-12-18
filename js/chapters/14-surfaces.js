(function () {
  const { UI, L, box } = APP;
  const C = UI.C;
  const f2 = (v) => UI.f(v, 2);
  const rnd = (i, s) => Noise.hash3(i, s, 17);
  // exact Fresnel reflectance of a dielectric (unpolarised), light arriving from air
  function fresnel(cosi, n) {
    cosi = clamp(cosi, 0, 1);
    const sint = Math.sqrt(1 - cosi * cosi) / n;
    if (sint >= 1) return 1;
    const cost = Math.sqrt(1 - sint * sint);
    const rs = (cosi - n * cost) / (cosi + n * cost), rp = (cost - n * cosi) / (cost + n * cosi);
    return (rs * rs + rp * rp) / 2;
  }
  const schlick = (cosi, f0) => f0 + (1 - f0) * Math.pow(1 - clamp(cosi, 0, 1), 5);
  // a #rrggbb colour as linear light (sRGB decoded), which is what shading works with
  const hexRGB = (h) => [1, 3, 5].map((k) => Math.pow(parseInt(h.slice(k, k + 2), 16) / 255, 2.2));
  // the ball's edge: soft alpha over about one pixel
  const edgeA = (r2, n) => clamp((1 - Math.sqrt(r2)) * n * 0.5 + 0.5, 0, 1);
  // a small offscreen image that is scaled up onto the widget canvas
  function offscreen(n) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = n;
    const cx = cv.getContext('2d');
    return { cv, cx, img: cx.createImageData(n, n), n };
  }

  // ------------------------------------------------------------------ widget: roughness = tiny mirror facets
  function microfacet(el) {
    const w = UI.frame(el, { aspect: 0.95 });
    const st = { r: 0.45, ang: 40, seed: 1 };
    UI.slider(w.controls, { label: 'Roughness', min: 0, max: 1, step: 0.01, value: st.r, onInput: (v) => (st.r = v) });
    UI.slider(w.controls, { label: { en: 'Light angle (from the normal)', mn: 'Гэрлийн өнцөг (нормалаас)', ja: '光の角度（法線から）' }, min: 0, max: 85, step: 1, digits: 0, unit: '°', value: st.ang, onInput: (v) => (st.ang = v) });
    UI.button(w.controls, { en: 'New random surface', mn: 'Шинэ санамсаргүй гадаргуу', ja: '別のランダムな表面' }, () => st.seed++);
    // the surface profile: N facets, each tilted by an angle drawn from the GGX distribution
    const N = 70;
    function profile() {
      const a = st.r * st.r, pts = [[0, 0]];
      let y = 0;
      for (let i = 0; i < N; i++) {
        const u = clamp(rnd(i, st.seed), 1e-4, 1 - 1e-4), sgn = rnd(i, st.seed + 50) < 0.5 ? -1 : 1;
        const th = clamp(Math.atan(a * Math.sqrt(u / (1 - u))), 0, 1.3) * sgn;
        y += Math.tan(th) / N;
        pts.push([(i + 1) / N, y]);
      }
      const mean = pts.reduce((s, p) => s + p[1], 0) / pts.length, tilt = y / 1; // remove the overall slope so the surface stays level
      return pts.map((p) => [p[0], p[1] - tilt * p[0] - (mean - tilt * 0.5)]);
    }
    // ray (o + t d) against segment a-b
    const hitSeg = (o, d, a, b) => {
      const e = [b[0] - a[0], b[1] - a[1]], den = d[0] * e[1] - d[1] * e[0];
      if (Math.abs(den) < 1e-12) return null;
      const w0 = [a[0] - o[0], a[1] - o[1]], t = (w0[0] * e[1] - w0[1] * e[0]) / den, s = (w0[0] * d[1] - w0[1] * d[0]) / den;
      return t > 1e-6 && s >= 0 && s <= 1 ? t : null;
    };
    function trace(P, x0, inDir) {
      // start high above the surface (y = 3) on the line that comes down through (x0, 0)
      let best = null;
      const start = [x0 + (3 * inDir[0]) / inDir[1], 3];
      for (let i = 0; i < N; i++) {
        const t = hitSeg(start, inDir, P[i], P[i + 1]);
        if (t != null && (!best || t < best.t)) best = { t, i };
      }
      if (!best) return null;
      const hp = [start[0] + inDir[0] * best.t, start[1] + inDir[1] * best.t];
      const a = P[best.i], b = P[best.i + 1], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty);
      const n = [-ty / l, tx / l];
      const dn = inDir[0] * n[0] + inDir[1] * n[1];
      const out = [inDir[0] - 2 * dn * n[0], inDir[1] - 2 * dn * n[1]];
      // masking: does the reflected ray hit the surface again?
      let blocked = false;
      for (let i = 0; i < N && !blocked; i++) if (i !== best.i && hitSeg(hp, out, P[i], P[i + 1]) != null) blocked = true;
      return { start, hp, out, blocked, n };
    }
    let last = '', cache = null;
    APP.anim(el, () => {
      const g = w.g, ctx = g.ctx, W = g.w, H = g.h;
      const key = JSON.stringify(st) + W;
      if (key === last) return;
      last = key;
      g.begin(C.bg);
      const P = profile(), th = st.ang * DEG, inDir = [Math.sin(th), -Math.cos(th)];
      // ---- top: zoomed-in surface
      const top = H * 0.5, sx = W * 0.9, ox = W * 0.05, oy = top * 0.62, sy = sx;
      const S = (p) => [ox + p[0] * sx, oy - p[1] * sy];
      UI.draw.text(ctx, L({ en: 'zoomed in a million times', mn: 'сая дахин томруулсан', ja: '100万倍に拡大' }), 10, 14, C.dim, { size: 10 });
      ctx.fillStyle = '#2a2e35';
      ctx.beginPath();
      P.forEach((p, i) => {
        const q = S(p);
        i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]);
      });
      ctx.lineTo(ox + sx, top);
      ctx.lineTo(ox, top);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#cfd6df';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      P.forEach((p, i) => {
        const q = S(p);
        i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]);
      });
      ctx.stroke();
      // many rays for the statistics, a few drawn
      const outs = [];
      let blocked = 0, hits = 0;
      const NR = 900;
      for (let k = 0; k < NR; k++) {
        const x0 = 0.03 + (0.94 * (k + 0.5)) / NR, r = trace(P, x0, inDir);
        if (!r) continue;
        hits++;
        if (r.blocked) blocked++;
        else outs.push(Math.atan2(r.out[0], r.out[1]));
        if (k % 30 === 15) {
          const a = S(r.start), b = S(r.hp), len = 0.16, c = S([r.hp[0] + r.out[0] * len, r.hp[1] + r.out[1] * len]);
          const vis = Math.max(0, (oy - 6 - a[1]) / (b[1] - a[1]));
          UI.draw.line(ctx, a[0] + (b[0] - a[0]) * vis, a[1] + (b[1] - a[1]) * vis, b[0], b[1], 'rgba(255,224,102,.55)', 1);
          UI.draw.line(ctx, b[0], b[1], c[0], c[1], r.blocked ? 'rgba(255,79,106,.85)' : C.accent, 1.4);
        }
      }
      // ---- bottom: where the reflected light goes (a polar histogram)
      const cx = W / 2, cy = H - 18, R = Math.min(W * 0.42, H * 0.42);
      ctx.strokeStyle = C.grid2;
      ctx.beginPath();
      ctx.arc(cx, cy, R, Math.PI, 2 * Math.PI);
      ctx.stroke();
      UI.draw.line(ctx, cx - R - 6, cy, cx + R + 6, cy, C.grid2);
      UI.draw.line(ctx, cx, cy, cx, cy - R, 'rgba(61,155,255,.5)', 1, [3, 3]);
      UI.draw.text(ctx, 'n', cx + 5, cy - R + 6, C.z, { size: 11 });
      const BINS = 45, hist = new Array(BINS).fill(0);
      outs.forEach((a) => {
        const b = Math.floor(((a + Math.PI / 2) / Math.PI) * BINS);
        if (b >= 0 && b < BINS) hist[b]++;
      });
      const mx = Math.max(...hist, 1);
      ctx.fillStyle = 'rgba(255,166,77,.75)';
      hist.forEach((hc, b) => {
        const a0 = -Math.PI / 2 + (b / BINS) * Math.PI, a1 = a0 + Math.PI / BINS, rr = (hc / mx) * R;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, rr, -Math.PI / 2 + a0, -Math.PI / 2 + a1);
        ctx.closePath();
        ctx.fill();
      });
      // incoming and mirror directions
      const inA = -th, mir = th;
      UI.draw.arrow(ctx, cx + Math.sin(inA) * R, cy - Math.cos(inA) * R, cx + Math.sin(inA) * R * 0.25, cy - Math.cos(inA) * R * 0.25, C.yellow, 1.6, 8);
      UI.draw.line(ctx, cx, cy, cx + Math.sin(mir) * R, cy - Math.cos(mir) * R, 'rgba(255,255,255,.55)', 1, [4, 4]);
      UI.draw.text(ctx, L({ en: 'mirror direction', mn: 'толины чиглэл', ja: '鏡面反射の向き' }), cx + Math.sin(mir) * R + 4, cy - Math.cos(mir) * R - 8, C.dim, { size: 10 });
      // spread
      const mean = outs.reduce((s, a) => s + a, 0) / (outs.length || 1);
      const sd = Math.sqrt(outs.reduce((s, a) => s + (a - mean) ** 2, 0) / (outs.length || 1));
      cache = { a: st.r * st.r, sd: sd / DEG, lost: hits ? blocked / hits : 0 };
      w.readout.innerHTML =
        `<div class="calc wrap">Roughness r = ${f2(st.r)} → α = r² = <b>${UI.f(cache.a, 3)}</b></div>` +
        `<div class="calc wrap">${L({ en: 'spread of the reflected rays', mn: 'ойсон цацрагийн тархалт', ja: '反射光の広がり' })}: ±<b>${UI.f(cache.sd, 1)}°</b></div>` +
        `<div class="calc wrap">${L({ en: 'rays blocked by a neighbouring bump', mn: 'хөрш товгорт хаагдсан цацраг', ja: '隣の凸に遮られた光線' })}: <b style="color:${C.x}">${UI.f(cache.lost * 100, 1)}%</b></div>` +
        `<div class="calc wrap muted">${L({ en: 'Each facet is a perfect mirror. Roughness only changes how much the facets tilt, so the reflection fans out around the mirror direction. Red rays bounce back into the surface: that loss, the shadowing–masking term G, grows at grazing angles.', mn: 'Тал бүр төгс толь. Roughness зөвхөн талсууд хэр хазайхыг өөрчлөх тул ойлт толины чиглэлийг тойрон сэнс шиг дэлгэгдэнэ. Улаан цацраг гадаргуу руу буцаж ойно: тэр алдагдал, сүүдэрлэлт–далдлалтын G гишүүн, налуу өнцөгт өсдөг.', ja: '各ファセットは完全な鏡。ラフネスはファセットの傾きぐあいを変えるだけなので、反射は鏡面方向のまわりに扇形に広がる。赤い光線は表面にもう一度ぶつかる。この損失（シャドウイング・マスキング項G）は、浅い角度ほど大きい。' })}</div>`;
    });
  }

  // ------------------------------------------------------------------ widget: Fresnel, IOR and metals
  const MATS = {
    water: { ior: 1.33, metal: 0, base: '#1d4f73', name: { en: 'Water', mn: 'Ус', ja: '水' } },
    plastic: { ior: 1.5, metal: 0, base: '#c0392b', name: { en: 'Red plastic', mn: 'Улаан хуванцар', ja: '赤いプラスチック' } },
    diamond: { ior: 2.42, metal: 0, base: '#202428', name: { en: 'Diamond', mn: 'Алмаз', ja: 'ダイヤモンド' } },
    gold: { ior: 1.5, metal: 1, base: '#ffc76b', name: { en: 'Gold', mn: 'Алт', ja: '金' } },
    copper: { ior: 1.5, metal: 1, base: '#f2a283', name: { en: 'Copper', mn: 'Зэс', ja: '銅' } },
    alu: { ior: 1.5, metal: 1, base: '#e8eaec', name: { en: 'Aluminium', mn: 'Хөнгөн цагаан', ja: 'アルミ' } },
  };
  // a simple studio around the ball: dark floor, bright sky, a softbox
  function studio(d) {
    const t = smoothstep(clamp((d[1] + 0.3) / 0.9, 0, 1));
    let c = 0.05 + 0.45 * t + 0.3 * Math.max(0, -d[2]);
    c += Math.exp(-(((d[0] + 0.55) / 0.22) ** 2) - (((d[1] - 0.55) / 0.2) ** 2)) * 4;
    return [c * 0.95, c * 0.98, c * 1.05];
  }
  function fresnelW(el) {
    const w = UI.frame(el, { aspect: 0.92, hint: { en: 'hover the ball to read one point', mn: 'бөмбөг дээр хулгана аваачиж нэг цэгийг унш', ja: '球にマウスを重ねると1点の値' } });
    const st = { mat: 'plastic', ior: 1.5, metal: 0, view: 60 };
    let base = MATS.plastic.base;
    const iorS = UI.slider(w.controls, { label: 'IOR', min: 1, max: 3, step: 0.01, value: st.ior, onInput: (v) => ((st.ior = v), (dirty = true)) });
    const metS = UI.slider(w.controls, { label: 'Metallic', min: 0, max: 1, step: 0.01, value: st.metal, onInput: (v) => ((st.metal = v), (dirty = true)) });
    UI.seg(w.controls, {
      label: { en: 'Preset', mn: 'Бэлэн утга', ja: 'プリセット' },
      options: Object.entries(MATS).map(([k, m]) => [k, m.name]),
      value: st.mat,
      onChange: (k) => {
        st.mat = k;
        base = MATS[k].base;
        iorS.set(MATS[k].ior, true);
        metS.set(MATS[k].metal, true);
        dirty = true;
      },
    });
    UI.slider(w.controls, { label: { en: 'Viewing angle (for the bar)', mn: 'Харах өнцөг (баганад)', ja: '見る角度（バー用）' }, min: 0, max: 89, step: 1, digits: 0, unit: '°', value: st.view, onInput: (v) => (st.view = v) });
    // reflectance per channel for a cosine
    const refl = (c) => {
      const F0 = hexRGB(base), fd = fresnel(c, st.ior);
      return [0, 1, 2].map((k) => lerp(fd, schlick(c, F0[k]), st.metal));
    };
    const img = offscreen(200);
    let dirty = true, hover = null, last = '';
    UI.pointer(w.canvas, { hover: (x, y) => (hover = [x, y]), leave: () => (hover = null) });
    let geo = null;
    APP.anim(el, () => {
      const g = w.g, ctx = g.ctx, W = g.w, H = g.h;
      if (dirty) {
        dirty = false;
        const n = img.n, d = img.img.data, bc = hexRGB(base), Ld = V3.norm([-0.5, 0.7, 0.6]);
        for (let j = 0; j < n; j++)
          for (let i = 0; i < n; i++) {
            const x = (i + 0.5) / n * 2 - 1, y = 1 - ((j + 0.5) / n) * 2, r2 = x * x + y * y, p = (j * n + i) * 4;
            if (r2 > (1 + 2 / n) ** 2) {
              d[p + 3] = 0;
              continue;
            }
            const nz = Math.sqrt(Math.max(0, 1 - r2)), N = [x, y, nz], c = nz, R = [2 * c * x, 2 * c * y, 2 * c * nz - 1];
            const env = studio(R), F = refl(c), dif = 0.1 + 1.1 * Math.max(0, V3.dot(N, Ld));
            for (let k = 0; k < 3; k++) {
              const v = F[k] * env[k] + (1 - F[k]) * (1 - st.metal) * bc[k] * dif;
              d[p + k] = 255 * Math.pow(v / (1 + v * 0.35), 1 / 2.2);
            }
            d[p + 3] = 255 * edgeA(r2, n);
          }
        img.cx.putImageData(img.img, 0, 0);
      }
      g.begin(C.bg);
      const bs = Math.min(W * 0.62, H * 0.5), bx = (W - bs) / 2, by = 10;
      ctx.drawImage(img.cv, bx, by, bs, bs);
      geo = { bx, by, bs };
      // ---- graph: reflectance against angle
      const gx0 = 40, gx1 = W - 16, gy0 = by + bs + 22, gy1 = H - 58, X = (a) => gx0 + (a / 90) * (gx1 - gx0), Y = (v) => gy1 - v * (gy1 - gy0);
      UI.draw.line(ctx, gx0, gy1, gx1, gy1, C.grid2);
      UI.draw.line(ctx, gx0, gy0, gx0, gy1, C.grid2);
      ['0', '0.5', '1'].forEach((t, i) => UI.draw.text(ctx, t, gx0 - 6, Y(i / 2), C.dim, { size: 10, align: 'right' }));
      [0, 30, 60, 90].forEach((a) => UI.draw.text(ctx, a + '°', X(a), gy1 + 10, C.dim, { size: 10, align: 'center' }));
      const cols = st.metal > 0.01 ? [C.x, C.y, C.z] : ['#ffffff'];
      cols.forEach((col, k) => {
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        for (let a = 0; a <= 90; a++) {
          const v = refl(Math.cos(a * DEG))[k];
          a ? ctx.lineTo(X(a), Y(v)) : ctx.moveTo(X(a), Y(v));
        }
        ctx.stroke();
      });
      // Schlick for the dielectric, dashed
      if (st.metal < 0.01) {
        const f0 = ((st.ior - 1) / (st.ior + 1)) ** 2;
        ctx.setLineDash([3, 4]);
        ctx.strokeStyle = 'rgba(79,227,227,.7)';
        ctx.beginPath();
        for (let a = 0; a <= 90; a++) {
          const v = schlick(Math.cos(a * DEG), f0);
          a ? ctx.lineTo(X(a), Y(v)) : ctx.moveTo(X(a), Y(v));
        }
        ctx.stroke();
        ctx.setLineDash([]);
      }
      UI.draw.text(ctx, L({ en: 'reflectance F', mn: 'ойлт F', ja: '反射率 F' }), gx0 + 4, gy0 - 8, C.dim, { size: 10 });
      // hovered or chosen angle
      let va = st.view;
      if (hover) {
        const x = ((hover[0] - bx) / bs) * 2 - 1, y = 1 - ((hover[1] - by) / bs) * 2;
        if (x * x + y * y < 1) va = Math.acos(Math.sqrt(1 - x * x - y * y)) / DEG;
      }
      UI.draw.line(ctx, X(va), gy0, X(va), gy1, 'rgba(255,224,102,.6)', 1, [2, 3]);
      // ---- energy bar at that angle
      const F = refl(Math.cos(va * DEG)), Fm = (F[0] + F[1] + F[2]) / 3, alb = hexRGB(base).reduce((a, b) => a + b, 0) / 3;
      const dif = (1 - Fm) * (1 - st.metal) * alb, abs = 1 - Fm - dif;
      const bx0 = gx0, bx1 = gx1, byy = H - 30, bh = 14;
      let xx = bx0;
      [[Fm, '#e8e8e8'], [dif, base], [abs, '#3a3f47']].forEach(([v, col]) => {
        ctx.fillStyle = col;
        ctx.fillRect(xx, byy, (bx1 - bx0) * v, bh);
        xx += (bx1 - bx0) * v;
      });
      ctx.strokeStyle = C.grid2;
      ctx.strokeRect(bx0, byy, bx1 - bx0, bh);
      UI.draw.text(ctx, L({ en: 'reflected · diffuse · absorbed', mn: 'ойсон · сарнисан · шингэсэн', ja: '反射・拡散・吸収' }), bx0, byy - 8, C.dim, { size: 10 });
      const key = JSON.stringify(st) + base + UI.f(va, 0);
      if (key !== last) {
        last = key;
        const f0 = ((st.ior - 1) / (st.ior + 1)) ** 2;
        w.readout.innerHTML =
          `<div class="calc wrap">F₀ = ((n − 1) / (n + 1))² = ((${f2(st.ior)} − 1) / (${f2(st.ior)} + 1))² = <b>${UI.f(f0 * 100, 1)}%</b></div>` +
          `<div class="calc wrap">Schlick: F(θ) ≈ F₀ + (1 − F₀)(1 − cos θ)⁵</div>` +
          `<div class="calc wrap">θ = ${UI.f(va, 0)}°: F = <b>${UI.f(Fm * 100, 1)}%</b>${st.metal > 0.01 ? ` (R ${UI.f(F[0] * 100, 0)} · G ${UI.f(F[1] * 100, 0)} · B ${UI.f(F[2] * 100, 0)}%)` : ''}<br>${L({ en: 'diffuse back out', mn: 'сарниж буцаж гарах', ja: '拡散で戻る' })} ${UI.f(dif * 100, 1)}% · ${L({ en: 'absorbed', mn: 'шингэх', ja: '吸収' })} ${UI.f(abs * 100, 1)}%</div>` +
          `<div class="calc wrap muted">${st.metal > 0.5 ? L({ en: 'A metal: F₀ is high and coloured (the Base Color), and nothing enters to become diffuse light. All its colour is in the reflection.', mn: 'Метал: F₀ өндөр бөгөөд өнгөтэй (Base Color), сарнисан гэрэл болох юу ч дотогш орохгүй. Бүх өнгө нь ойлтод бий.', ja: '金属：F₀ が高く色がある（ベースカラー）。中に入って拡散光になる光はない。色はすべて反射の中にある。' }) : L({ en: 'A dielectric: the reflection is white and weak head-on, but climbs to 100% at grazing angles. What is not reflected enters, and comes back out tinted by the Base Color.', mn: 'Диэлектрик: ойлт урдаас нь цагаан, сул боловч налуу өнцөгт 100% хүртэл өснө. Ойгоогүй нь дотогш орж, Base Color-оор будагдаж буцаж гарна.', ja: '誘電体：正面からの反射は白くて弱いが、浅い角度では100%まで上がる。反射しなかった光は中に入り、ベースカラーに染まって出てくる。' })}</div>`;
      }
    });
  }

  // ------------------------------------------------------------------ widget: a highlight is a blurred image of the light
  function highlight(el) {
    const w = UI.frame(el, { aspect: 1.25 });
    const st = { r: 0.25, size: 0.12, metal: 0, base: 'black' };
    UI.slider(w.controls, { label: 'Roughness', min: 0, max: 1, step: 0.01, value: st.r, onInput: (v) => ((st.r = v), (dirty = true)) });
    UI.slider(w.controls, { label: { en: 'Light size (angular radius)', mn: 'Гэрлийн хэмжээ (өнцгийн радиус)', ja: 'ライトの大きさ（見かけの半径）' }, min: 0, max: 0.6, step: 0.005, value: st.size, onInput: (v) => ((st.size = v), (dirty = true)) });
    UI.slider(w.controls, { label: 'Metallic', min: 0, max: 1, step: 0.01, value: st.metal, onInput: (v) => ((st.metal = v), (dirty = true)) });
    UI.seg(w.controls, { label: 'Base Color', options: [['black', { en: 'black', mn: 'хар', ja: '黒' }], ['orange', { en: 'orange', mn: 'улбар шар', ja: 'オレンジ' }], ['white', { en: 'white', mn: 'цагаан', ja: '白' }]], value: st.base, onChange: (v) => ((st.base = v), (dirty = true)) });
    const BASE = { black: [0.03, 0.03, 0.035], orange: [0.8, 0.32, 0.06], white: [0.8, 0.8, 0.8] };
    const img = offscreen(170);
    let dirty = true, last = '';
    // GGX with Smith shadowing; a disc light is handled by aiming at its closest point and widening α (a "representative point")
    function shade(N, V, Lc, beta, a, F0, bc, metal) {
      const R = V3.sub(V3.scale(N, 2 * V3.dot(N, V)), V);
      const cr = V3.dot(R, Lc);
      let l = Lc;
      if (beta > 0 && cr < Math.cos(beta)) {
        const perp = V3.norm(V3.sub(R, V3.scale(Lc, cr)));
        l = V3.add(V3.scale(Lc, Math.cos(beta)), V3.scale(perp, Math.sin(beta)));
      } else if (beta > 0) l = R;
      const nl = Math.max(0, V3.dot(N, l)), nv = Math.max(1e-4, V3.dot(N, V)), h = V3.norm(V3.add(l, V)), nh = Math.max(0, V3.dot(N, h)), vh = Math.max(0, V3.dot(V, h));
      const a2b = Math.min(1, a + beta * 0.5), a2 = a2b * a2b;
      const D = a2 / (Math.PI * Math.pow(nh * nh * (a2 - 1) + 1, 2));
      const k = (a2b + 0.02) / 2, G = (nl / (nl * (1 - k) + k)) * (nv / (nv * (1 - k) + k));
      const spec = (D * G) / (4 * nv * Math.max(nl, 1e-4)) * Math.max(0, V3.dot(N, l));
      const ndl = Math.max(0, V3.dot(N, Lc));
      return [0, 1, 2].map((c) => {
        const F = schlick(vh, F0[c]);
        return spec * F * 9 + (1 - F) * (1 - metal) * bc[c] * ndl * 0.9 + 0.02 * bc[c];
      });
    }
    APP.anim(el, () => {
      const g = w.g, ctx = g.ctx, W = g.w, H = g.h;
      if (dirty) {
        dirty = false;
        const n = img.n, d = img.img.data, Lc = V3.norm([-0.45, 0.55, 0.7]), a = Math.max(0.002, st.r * st.r), bc = BASE[st.base];
        const F0 = [0, 1, 2].map((c) => lerp(0.04, bc[c], st.metal));
        for (let j = 0; j < n; j++)
          for (let i = 0; i < n; i++) {
            const x = (i + 0.5) / n * 2 - 1, y = 1 - ((j + 0.5) / n) * 2, r2 = x * x + y * y, p = (j * n + i) * 4;
            if (r2 > (1 + 2 / n) ** 2) {
              d[p + 3] = 0;
              continue;
            }
            const N = [x, y, Math.sqrt(Math.max(0, 1 - r2))], col = shade(N, [0, 0, 1], Lc, st.size, a, F0, bc, st.metal);
            for (let k = 0; k < 3; k++) d[p + k] = 255 * Math.pow(col[k] / (1 + col[k]), 1 / 2.2);
            d[p + 3] = 255 * edgeA(r2, n);
          }
        img.cx.putImageData(img.img, 0, 0);
      }
      g.begin(C.bg);
      const bs = Math.min(W * 0.62, H * 0.9), bx = W * 0.06, by = (H - bs) / 2;
      ctx.drawImage(img.cv, bx, by, bs, bs);
      // the light as seen from the ball
      const lx = W * 0.84, ly = H * 0.3, lr = 10 + st.size * 70;
      ctx.fillStyle = '#fff6e0';
      ctx.beginPath();
      ctx.arc(lx, ly, Math.max(2, lr), 0, 2 * Math.PI);
      ctx.fill();
      UI.draw.text(ctx, L({ en: 'the lamp', mn: 'чийдэн', ja: 'ライト' }), lx, ly + lr + 14, C.dim, { size: 11, align: 'center' });
      const key = JSON.stringify(st);
      if (key !== last) {
        last = key;
        const a = st.r * st.r;
        w.readout.innerHTML =
          `<div class="calc wrap">α = r² = ${UI.f(a, 3)} · ${L({ en: 'light radius', mn: 'гэрлийн радиус', ja: 'ライトの半径' })} β = ${UI.f(st.size / DEG, 1)}°</div>` +
          `<div class="calc wrap">GGX: D(h) = α² / (π ((n·h)²(α² − 1) + 1)²)</div>` +
          `<div class="calc wrap">f = D · F · G / (4 (n·l)(n·v))</div>` +
          `<div class="calc wrap muted">${st.r < 0.08 && st.size > 0.05 ? L({ en: 'Nearly a mirror: the highlight is a sharp picture of the round lamp.', mn: 'Бараг толь: гэрэлтэлт бол дугуй чийдэнгийн тод зураг.', ja: 'ほとんど鏡：ハイライトは丸いライトのくっきりした像。' }) : st.size < 0.01 && st.r < 0.08 ? L({ en: 'A point light on a mirror gives a single bright dot: real lamps always have a size.', mn: 'Толин дээрх цэгэн гэрэл ганц тод цэг өгнө: жинхэнэ чийдэн үргэлж хэмжээтэй.', ja: '鏡に点光源なら明るい点が1つだけ。本物のライトには必ず大きさがある。' }) : L({ en: 'The highlight is the lamp’s reflection, blurred by roughness. Its size comes from both: a big soft lamp on a shiny ball looks like a small lamp on a rough one.', mn: 'Гэрэлтэлт бол roughness-оор бүдгэрсэн чийдэнгийн ойлт. Хэмжээ нь хоёулангаас нь гарна: гялгар бөмбөг дээрх том зөөлөн чийдэн барзгар бөмбөг дээрх жижиг чийдэнтэй адил харагдана.', ja: 'ハイライトはラフネスでぼけたライトの映り込み。大きさは両方で決まる。光沢のある球に大きなライトは、ざらざらの球に小さなライトと似て見える。' })}</div>`;
      }
    });
  }

  // ------------------------------------------------------------------ text
  const body = {
    en: `
<h2>A BSDF answers one question</h2>
<p>Chapter {{#materials}} introduced the Principled BSDF and its sliders. This chapter opens it up. A <strong>BSDF</strong> answers one question: <em>light arrives from direction l; how much of it leaves towards the camera, direction v?</em> The renderer asks it again and again, for every light and every bounce, and adds up the answers (chapter {{#render}}):</p>
<p class="eq">light to the camera = Σ over incoming light: f(l, v) · (light from l) · (n · l)</p>
<p>The (n · l) is Lambert’s cosine from chapter 7. Everything about the material is in f. Real surfaces have two parts. <strong>Specular</strong> light bounces off the very top of the surface; <strong>diffuse</strong> light goes in, scatters around inside, and comes back out in random directions, tinted by the material. The rest of this chapter is about the specular part, because that is where Roughness, IOR and Metallic live.</p>

<h2>Roughness is tiny mirrors</h2>
<p>Under a microscope, even a polished surface is a landscape of tiny flat <strong>microfacets</strong>. Each one is a perfect mirror. A light ray hits one facet and reflects exactly; the only question is how the facets are tilted. This is <strong>microfacet theory</strong>, and every modern renderer, including Cycles and EEVEE, uses it:</p>
<ul><li>A smooth surface has facets that all face almost straight up, so the light leaves in one direction: a sharp reflection.</li>
<li>A rough surface has facets tilted every which way, so the reflections fan out: a blurry, wide highlight.</li></ul>
<p>The tilts follow a <strong>normal distribution function</strong> D. Blender uses <strong>GGX</strong>, with a width α = Roughness², squared so that the slider feels even. Only the facets whose normal is exactly halfway between l and v, h = normalize(l + v), send light to the camera. That gives the <strong>Cook–Torrance</strong> formula:</p>
<p class="eq">f = D(h) · F(v·h) · G(l, v) / (4 (n·l)(n·v))</p>
<p>D counts the facets that face the right way, F (Fresnel, next section) says how much each facet reflects, and G removes light that a neighbouring bump blocks on the way in or out.</p>
<div data-w="microfacet"></div>
${box('try', 'en', `<ul><li>Set Roughness to 0: every facet is flat and all the light leaves along the dashed mirror direction. Raise it slowly and watch the orange fan widen.</li>
<li>Roughness 0.5 gives α = 0.25 only: that is why the first half of the slider changes the look much more than the second half would without the square.</li>
<li>Push the light to 80°: more rays turn red, because at a grazing angle the bumps hide each other. That loss is the G term.</li></ul>`)}

<h2>Fresnel: everything is a mirror at a grazing angle</h2>
<p>How much a single facet reflects depends on the angle and on the material’s <strong>index of refraction</strong> (IOR, n). Looking straight at it, a dielectric (any non-metal) reflects</p>
<p class="eq">F₀ = ((n − 1) / (n + 1))²</p>
<p>which is 4% for glass and plastic (n ≈ 1.5), 2% for water (n = 1.33) and 17% for diamond (n = 2.42). As the angle grows the reflection rises, and at a grazing angle every surface becomes a mirror. That is why a lake reflects the sky far away but shows the bottom at your feet, and why the edges of a plastic ball look shiny. Renderers often use <strong>Schlick’s approximation</strong>, F ≈ F₀ + (1 − F₀)(1 − cos θ)⁵.</p>
<p>What is not reflected goes <em>into</em> the material. In a dielectric it scatters and comes back out as diffuse light coloured by the Base Color, or it passes through (glass). In a <strong>metal</strong>, free electrons absorb it almost at once: metals have no diffuse light at all, and their F₀ is high (50–100%) and coloured. That is what the Metallic slider switches. At 1, the Base Color becomes the colour of the reflection and the diffuse part disappears. A surface can never send out more light than arrives, so reflection and diffuse always share the same 100%: this is <strong>energy conservation</strong>.</p>
<div data-w="fresnelW"></div>
${box('try', 'en', `<ul><li>On <b>Red plastic</b>, hover over the middle of the ball, then its edge: the reflection goes from about 4% to nearly 100%, and the red diffuse colour fades out at the rim.</li>
<li>Pick <b>Diamond</b>: F₀ jumps to 17%. Its sparkle comes from this high IOR, plus refraction inside.</li>
<li>Pick <b>Gold</b> or <b>Copper</b>: the curves split into red, green and blue, the reflection is coloured, and the diffuse part of the bar is empty.</li>
<li>Set Metallic to 0.5 on gold: it looks like dirty, painted metal. Real materials are either 0 or 1; values in between are only for blending masks, such as worn paint on metal.</li></ul>`)}

<h2>A highlight is a picture of the light</h2>
<p>Old shading models drew a “specular highlight” as a white blob whose size was set by hand. In physically based rendering there is no such thing: a highlight is simply the <strong>reflection of a light source</strong>, blurred by roughness. Two things set its size: how rough the surface is, and how big the lamp looks from the surface. A tiny point light on a mirror gives a single bright dot; a large softbox gives a large reflection even on polished chrome.</p>
<div data-w="highlight"></div>
${box('try', 'en', `<ul><li>Set Roughness to 0.02 and the light size to 0.3: the highlight is a crisp disc, the lamp’s mirror image.</li>
<li>Shrink the light to 0: almost nothing is left. A real mirror shows a point light as a point.</li>
<li>Now raise Roughness: the highlight grows and gets dimmer. The total reflected energy stays about the same; it only spreads out.</li>
<li>Switch Base Color between black, orange and white at Metallic 0: the highlight stays white. At Metallic 1 it takes the base colour.</li></ul>`)}

<h2>The other layers: coat, sheen, transmission, subsurface</h2>
<p>The Principled BSDF stacks a few more effects on top of this base, each with its own physics:</p>
<ul><li><strong>Coat</strong>: a thin clear layer on top, with its own roughness and IOR. Car paint, varnished wood, lacquer: a sharp reflection over a blurrier one.</li>
<li><strong>Sheen</strong>: fibres standing up from the surface catch light at grazing angles. Velvet, felt and dusty surfaces glow softly at their edges.</li>
<li><strong>Transmission</strong>: instead of scattering inside, light passes through and bends by Snell’s law, sin θₜ = sin θᵢ / n. That is glass and water. Roughness then blurs what you see through it (frosted glass).</li>
<li><strong>Subsurface</strong>: light wanders inside before it comes out; chapter {{#volumes}} follows those random walks.</li>
<li><strong>Anisotropy</strong>: when the facets are stretched in one direction, as in brushed metal, the highlight stretches across the brushing.</li>
<li><strong>Thin Film</strong>: a film a few hundred nanometres thick reflects some colours more than others, giving the rainbow of soap bubbles and oil.</li></ul>
${box('blender', 'en', `<ul><li>Principled BSDF panels (Blender 4.x): <b>Base Color, Metallic, Roughness, IOR, Alpha</b>, then Subsurface, <b>Specular</b> (IOR Level, Tint, Anisotropic), Transmission, Coat, Sheen, Emission, Thin Film.</li>
<li>Leave <b>IOR Level</b> at 0.5 unless you want to break physics on purpose: it scales F₀ (0.5 = the real value from IOR).</li>
<li>Typical IOR: water 1.33, ice 1.31, glass 1.5, plastic 1.45–1.55, skin 1.4, diamond 2.42. For metals, use Metallic = 1 and put the reflection colour in Base Color (gold ≈ #FFC76B, copper ≈ #F2A283, silver/aluminium ≈ #E8EAEC).</li>
<li>Roughness is where texture maps make a material look real: smudges, fingerprints and wear are mostly roughness variation, not colour.</li>
<li>Glass: Transmission Weight = 1, Roughness 0, IOR 1.5. In EEVEE, also turn on Raytracing for refraction in the Material settings.</li></ul>`)}
${box('key', 'en', `<p>A BSDF f(l, v) says how much light from l leaves towards v. The specular part comes from microfacets: tiny mirrors tilted according to GGX with α = Roughness². Cook–Torrance multiplies the facets facing the halfway vector (D), their Fresnel reflectance (F) and shadowing–masking (G). Fresnel rises from F₀ = ((n − 1)/(n + 1))² head-on (4% for most non-metals) to 100% at grazing angles. Metals reflect strongly in colour and have no diffuse light. A highlight is the blurred reflection of a light, so its size depends on both roughness and the size of the lamp.</p>`)}`,

    mn: `
<h2>BSDF нэг асуултад хариулна</h2>
<p>{{#materials}}-р бүлэг Principled BSDF ба түүний гулсагчуудыг танилцуулсан. Энэ бүлэг түүнийг задлан нээнэ. <strong>BSDF</strong> нэг асуултад хариулдаг: <em>гэрэл l чиглэлээс ирлээ; түүний хэд нь камер руу, v чиглэлд гарах вэ?</em> Рендерлэгч үүнийг гэрэл бүр, ойлт бүрт дахин дахин асууж хариултыг нэмнэ ({{#render}}-р бүлэг):</p>
<p class="eq">камер руу ирэх гэрэл = Σ ирж буй гэрлээр: f(l, v) · (l-ээс ирэх гэрэл) · (n · l)</p>
<p>(n · l) бол 7-р бүлгийн Ламбертын косинус. Материалын тухай бүх зүйл f-д бий. Бодит гадаргуу хоёр хэсэгтэй. <strong>Specular</strong> гэрэл гадаргуугийн яг оройгоос ойно; <strong>diffuse</strong> гэрэл дотогш орж, дотор нь тарж, санамсаргүй чиглэлд материалаар будагдаж буцаж гарна. Энэ бүлгийн үлдсэн хэсэг specular хэсгийн тухай, учир нь Roughness, IOR, Metallic тэнд байдаг.</p>

<h2>Roughness бол өчүүхэн толь</h2>
<p>Микроскопоор харвал өнгөлсөн гадаргуу ч өчүүхэн хавтгай <strong>микро талсуудын</strong> газар нутаг. Тус бүр нь төгс толь. Гэрлийн цацраг нэг талсыг тусаад яг ойно; асуулт зөвхөн талсууд хэрхэн хазайсанд л бий. Энэ бол <strong>микро талсын онол</strong> бөгөөд Cycles, EEVEE зэрэг орчин үеийн бүх рендерлэгч үүнийг ашигладаг:</p>
<ul><li>Гөлгөр гадаргуугийн талсууд бараг бүгд шууд дээшээ харах тул гэрэл нэг чиглэлд гарна: тод ойлт.</li>
<li>Барзгар гадаргуугийн талсууд янз бүрээр хазайх тул ойлт сэнс шиг дэлгэгдэнэ: бүдэг, өргөн гэрэлтэлт.</li></ul>
<p>Хазайлт <strong>нормалийн тархалтын функц</strong> D-г дагана. Blender <strong>GGX</strong>-ийг α = Roughness² өргөнтэй ашиглана; гулсагч жигд мэдрэгдэхийн тулд квадратлана. Зөвхөн нормаль нь l ба v-ийн яг дунд, h = normalize(l + v) байгаа талсууд л камер руу гэрэл илгээнэ. Үүнээс <strong>Cook–Torrance</strong>-ийн томьёо гарна:</p>
<p class="eq">f = D(h) · F(v·h) · G(l, v) / (4 (n·l)(n·v))</p>
<p>D зөв зүг рүү харсан талсыг тоолж, F (Френель, дараагийн хэсэг) талс бүр хэр ойлгохыг хэлж, G орох эсвэл гарах замд хөрш товгорт хаагдсан гэрлийг хасна.</p>
<div data-w="microfacet"></div>
${box('try', 'mn', `<ul><li>Roughness-ийг 0 болго: тал бүр хавтгай бөгөөд бүх гэрэл тасархай толины чиглэлээр гарна. Аажмаар нэмж улбар шар сэнс өргөсөхийг ажигла.</li>
<li>Roughness 0.5 зөвхөн α = 0.25 өгнө: квадратгүй байсан бол гулсагчийн эхний хагас хоёр дахь хагасаас хамаагүй их өөрчлөх байсан.</li>
<li>Гэрлийг 80° хүртэл түлх: илүү олон цацраг улаан болно, учир нь налуу өнцөгт товгорууд бие биеэ далдлана. Тэр алдагдал бол G гишүүн.</li></ul>`)}

<h2>Френель: налуу өнцөгт бүх зүйл толь</h2>
<p>Нэг талс хэр ойлгох нь өнцөг ба материалын <strong>хугарлын илтгэгч</strong>-ээс (IOR, n) хамаарна. Шууд харахад диэлектрик (металл бус бүх зүйл) ойлгох нь</p>
<p class="eq">F₀ = ((n − 1) / (n + 1))²</p>
<p>шил ба хуванцарт (n ≈ 1.5) 4%, усанд (n = 1.33) 2%, алмазад (n = 2.42) 17%. Өнцөг томрох тусам ойлт нэмэгдэж, налуу өнцөгт бүх гадаргуу толь болно. Тийм ч учраас нуур холоос тэнгэрийг ойлгох ч хөлийн доор ёроолоо харуулдаг, хуванцар бөмбөгний ирмэг гялалздаг. Рендерлэгчид ихэвчлэн <strong>Шликийн ойролцоолол</strong> F ≈ F₀ + (1 − F₀)(1 − cos θ)⁵ ашигладаг.</p>
<p>Ойгоогүй нь материал <em>дотор</em> орно. Диэлектрикт тарж Base Color-оор будагдсан diffuse гэрэл болж буцаж гарах, эсвэл нэвтэрч гарна (шил). <strong>Металд</strong> чөлөөт электронууд түүнийг бараг тэр дороо шингээнэ: металл огт diffuse гэрэлгүй, F₀ нь өндөр (50–100%), өнгөтэй. Metallic гулсагч яг үүнийг сэлгэдэг. 1 үед Base Color ойлтын өнгө болж, diffuse хэсэг алга болно. Гадаргуу ирсэнээс их гэрэл хэзээ ч гаргахгүй тул ойлт ба diffuse ижил 100%-ийг хуваалцана: энэ бол <strong>энергийн хадгалалт</strong>.</p>
<div data-w="fresnelW"></div>
${box('try', 'mn', `<ul><li><b>Улаан хуванцар</b> дээр бөмбөгний голд, дараа нь ирмэгт хулгана аваач: ойлт 4% орчмоос бараг 100% хүрч, улаан diffuse өнгө ирмэгт бүдгэрнэ.</li>
<li><b>Алмаз</b>-ыг сонго: F₀ 17% болж үсэрнэ. Түүний гялбаа энэ өндөр IOR ба дотор хугарлаас гардаг.</li>
<li><b>Алт</b> эсвэл <b>Зэс</b>-ийг сонго: муруй улаан, ногоон, цэнхэр болж хуваагдаж, ойлт өнгөтэй, баганын diffuse хэсэг хоосон болно.</li>
<li>Алтан дээр Metallic-ийг 0.5 болго: бохир, будсан металл шиг харагдана. Бодит материал 0 эсвэл 1; завсрын утга зөвхөн холих маск, жишээ нь металл дээрх элэгдсэн будагт хэрэглэнэ.</li></ul>`)}

<h2>Гэрэлтэлт бол гэрлийн зураг</h2>
<p>Хуучин сүүдэрлэлтийн загварууд «specular гэрэлтэлт»-ийг хэмжээг нь гараар тохируулсан цагаан толбо болгон зурдаг байв. Физикт суурилсан рендерт ийм зүйл байхгүй: гэрэлтэлт бол roughness-оор бүдгэрсэн <strong>гэрлийн эх үүсвэрийн ойлт</strong>. Хэмжээг нь хоёр зүйл тогтооно: гадаргуу хэр барзгар, гадаргуугаас чийдэн хэр том харагдах. Толин дээрх өчүүхэн цэгэн гэрэл ганц тод цэг өгнө; том softbox өнгөлсөн хром дээр ч том ойлт өгнө.</p>
<div data-w="highlight"></div>
${box('try', 'mn', `<ul><li>Roughness-ийг 0.02, гэрлийн хэмжээг 0.3 болго: гэрэлтэлт бол тод диск, чийдэнгийн толин дүрс.</li>
<li>Гэрлийг 0 хүртэл жижигрүүл: бараг юу ч үлдэхгүй. Жинхэнэ толь цэгэн гэрлийг цэг болгон харуулна.</li>
<li>Одоо Roughness-ийг нэм: гэрэлтэлт томорч бүдгэрнэ. Нийт ойсон энерги бараг ижил, зөвхөн тархана.</li>
<li>Metallic 0 үед Base Color-ыг хар, улбар шар, цагаан хооронд сэлгэ: гэрэлтэлт цагаан хэвээр. Metallic 1 үед суурь өнгийг авна.</li></ul>`)}

<h2>Бусад давхарга: coat, sheen, transmission, subsurface</h2>
<p>Principled BSDF энэ суурин дээр хэдэн нөлөө давхарлах ба тус бүр өөрийн физиктэй:</p>
<ul><li><strong>Coat</strong>: дээрх өөрийн roughness, IOR-тэй нимгэн тунгалаг давхарга. Машины будаг, лакдсан мод: бүдэг ойлтын дээрх тод ойлт.</li>
<li><strong>Sheen</strong>: гадаргуугаас босож буй утас налуу өнцгөөр гэрэл барина. Хилэн, эсгий, тоостой гадаргуу ирмэгээрээ зөөлөн гэрэлтэнэ.</li>
<li><strong>Transmission</strong>: дотор тархахын оронд гэрэл нэвтэрч Снеллийн хуулиар хугарна, sin θₜ = sin θᵢ / n. Энэ бол шил, ус. Roughness цаадах зүйлийг бүдгэрүүлнэ (царцмаг шил).</li>
<li><strong>Subsurface</strong>: гэрэл гарахаасаа өмнө дотор тэнүүчилнэ; {{#volumes}}-р бүлэг тэр санамсаргүй алхалтыг дагана.</li>
<li><strong>Anisotropy</strong>: талсууд нэг чиглэлд сунасан үед, жишээ нь зүлгэсэн металлд, гэрэлтэлт зүлгэлтийн хөндлөн сунана.</li>
<li><strong>Thin Film</strong>: хэдэн зуун нанометр зузаан хальс зарим өнгийг бусдаас илүү ойлгож, савангийн хөөс ба тосны солонгыг үүсгэнэ.</li></ul>
${box('blender', 'mn', `<ul><li>Principled BSDF-ийн самбар (Blender 4.x): <b>Base Color, Metallic, Roughness, IOR, Alpha</b>, дараа нь Subsurface, <b>Specular</b> (IOR Level, Tint, Anisotropic), Transmission, Coat, Sheen, Emission, Thin Film.</li>
<li>Физикийг санаатайгаар эвдэхгүй бол <b>IOR Level</b>-ийг 0.5 дээр үлдээ: F₀-г масштаблана (0.5 = IOR-оос гарах бодит утга).</li>
<li>Түгээмэл IOR: ус 1.33, мөс 1.31, шил 1.5, хуванцар 1.45–1.55, арьс 1.4, алмаз 2.42. Металлд Metallic = 1 болгож ойлтын өнгийг Base Color-д тавь (алт ≈ #FFC76B, зэс ≈ #F2A283, мөнгө/хөнгөн цагаан ≈ #E8EAEC).</li>
<li>Материалыг бодит харагдуулдаг бүтцийн зураг ихэвчлэн roughness-т бий: толбо, хурууны мөр, элэгдэл бол голдуу өнгө биш roughness-ийн өөрчлөлт.</li>
<li>Шил: Transmission Weight = 1, Roughness 0, IOR 1.5. EEVEE-д Material тохиргоонд хугарлын Raytracing-ийг бас асаа.</li></ul>`)}
${box('key', 'mn', `<p>BSDF f(l, v) l-ээс ирсэн гэрлийн хэд нь v руу гарахыг хэлнэ. Specular хэсэг микро талсаас гарна: α = Roughness²-тэй GGX-ийн дагуу хазайсан өчүүхэн толь. Cook–Torrance хагас векторт харсан талс (D), тэдгээрийн Френелийн ойлт (F), сүүдэрлэлт–далдлалт (G)-ыг үржүүлнэ. Френель шууд харахад F₀ = ((n − 1)/(n + 1))² (ихэнх металл бусад 4%)-оос налуу өнцөгт 100% хүртэл өснө. Металл хүчтэй, өнгөтэй ойлгох ба diffuse гэрэлгүй. Гэрэлтэлт бол гэрлийн бүдгэрсэн ойлт тул хэмжээ нь roughness ба чийдэнгийн хэмжээ хоёулангаас хамаарна.</p>`)}`,

    ja: `
<h2>BSDFは1つの問いに答える</h2>
<p>第{{#materials}}章でプリンシプルBSDFとそのスライダーを紹介しました。この章ではその中身を開きます。<strong>BSDF</strong>が答えるのは1つの問いです：<em>光が向き l から来たとき、そのうちどれだけがカメラの向き v へ出ていくか？</em> レンダラーはこれを、ライトごと、跳ね返りごとに何度も聞き、答えを足し合わせます（第{{#render}}章）：</p>
<p class="eq">カメラに届く光 = 入ってくる光について Σ：f(l, v) ·（l からの光）·(n · l)</p>
<p>(n · l) は第7章のランバートのコサインです。マテリアルのことはすべて f の中にあります。本物の表面には2つの部分があります。<strong>スペキュラー</strong>は表面のいちばん上で跳ね返る光、<strong>ディフューズ</strong>は中に入って散らばり、材質の色に染まってばらばらの向きに出てくる光です。この章の残りはスペキュラーの話です。ラフネス、IOR、メタリックはそこにいるからです。</p>

<h2>ラフネスは小さな鏡</h2>
<p>顕微鏡で見ると、磨いた表面でさえ小さな平らな<strong>マイクロファセット</strong>が並ぶ地形です。1つ1つは完全な鏡です。光線は1つのファセットに当たって正確に反射します。問題はファセットがどう傾いているかだけ。これが<strong>マイクロファセット理論</strong>で、CyclesやEEVEEを含む現代のレンダラーはみなこれを使っています：</p>
<ul><li>なめらかな表面ではファセットがほぼ真上を向いているので、光は1つの方向へ出ていきます。くっきりした映り込みです。</li>
<li>ざらざらの表面ではファセットがあちこちに傾いているので、反射が扇形に広がります。ぼやけた広いハイライトです。</li></ul>
<p>傾きは<strong>法線分布関数</strong> D に従います。Blenderは<strong>GGX</strong>を使い、幅は α = ラフネス²。スライダーの効きが均等に感じられるよう2乗しています。法線がちょうど l と v の中間、h = normalize(l + v) を向いたファセットだけが、光をカメラへ送ります。こうして<strong>クック・トランス</strong>の式になります：</p>
<p class="eq">f = D(h) · F(v·h) · G(l, v) / (4 (n·l)(n·v))</p>
<p>D は正しい向きのファセットの数、F（フレネル、次の節）は各ファセットの反射の強さ、G は行きか帰りに隣の凸に遮られた光を取り除きます。</p>
<div data-w="microfacet"></div>
${box('try', 'ja', `<ul><li>ラフネスを0に：どのファセットも平らで、光はすべて点線の鏡面方向へ出ます。少しずつ上げて、オレンジの扇が広がるのを見ましょう。</li>
<li>ラフネス0.5でも α = 0.25 にすぎません。2乗がなければ、スライダーの前半がずっと大きく見た目を変えてしまいます。</li>
<li>光を80°まで倒すと赤い光線が増えます。浅い角度では凸どうしが隠し合うからです。この損失がG項です。</li></ul>`)}

<h2>フレネル：浅い角度ではすべてが鏡</h2>
<p>1枚のファセットがどれだけ反射するかは、角度と材質の<strong>屈折率</strong>（IOR、n）で決まります。正面から見ると、誘電体（金属以外すべて）の反射は</p>
<p class="eq">F₀ = ((n − 1) / (n + 1))²</p>
<p>ガラスやプラスチック（n ≈ 1.5）で4%、水（n = 1.33）で2%、ダイヤモンド（n = 2.42）で17%です。角度が大きくなるほど反射は強まり、浅い角度ではどんな表面も鏡になります。湖が遠くでは空を映し、足もとでは底を見せるのも、プラスチックの球のふちが光って見えるのもこのためです。レンダラーはよく<strong>シュリックの近似</strong> F ≈ F₀ + (1 − F₀)(1 − cos θ)⁵ を使います。</p>
<p>反射しなかった光は材質の<em>中</em>へ入ります。誘電体では中で散らばってベースカラーに染まったディフューズ光として出てくるか、通り抜けます（ガラス）。<strong>金属</strong>では自由電子がほとんどすぐに吸収します。金属にはディフューズ光がまったくなく、F₀ は高く（50〜100%）色がついています。メタリックのスライダーが切り替えているのはこれです。1にすると、ベースカラーが映り込みの色になり、ディフューズは消えます。表面は届いた以上の光を出せないので、反射とディフューズはいつも同じ100%を分け合います。これが<strong>エネルギー保存</strong>です。</p>
<div data-w="fresnelW"></div>
${box('try', 'ja', `<ul><li><b>赤いプラスチック</b>で、球のまん中にマウスを重ねてから、ふちへ。反射は約4%からほぼ100%になり、ふちでは赤いディフューズの色が消えていきます。</li>
<li><b>ダイヤモンド</b>：F₀ が17%に跳ね上がります。あの輝きは、この高いIORと中での屈折から来ています。</li>
<li><b>金</b>や<b>銅</b>：曲線が赤・緑・青に分かれ、反射に色がつき、バーのディフューズ部分が空になります。</li>
<li>金でメタリックを0.5にすると、汚れた塗装の金属のように見えます。本物の材質は0か1。中間の値は、金属の上のはげた塗装のような、混ぜるためのマスクにだけ使います。</li></ul>`)}

<h2>ハイライトはライトの像</h2>
<p>昔のシェーディングモデルは「スペキュラーハイライト」を、大きさを手で決める白いしみとして描いていました。物理ベースのレンダリングにそんなものはありません。ハイライトは、ラフネスでぼけた<strong>光源の映り込み</strong>にすぎません。大きさを決めるのは2つ：表面のざらつきと、表面から見たライトの大きさです。鏡に小さな点光源なら明るい点が1つ、大きなソフトボックスなら磨いたクロムでも大きな映り込みになります。</p>
<div data-w="highlight"></div>
${box('try', 'ja', `<ul><li>ラフネスを0.02、ライトの大きさを0.3に：ハイライトはくっきりした円、ライトの鏡像です。</li>
<li>ライトを0まで小さくすると、ほとんど何も残りません。本物の鏡は点光源を点として映します。</li>
<li>次にラフネスを上げると、ハイライトは大きく暗くなります。反射するエネルギーの合計はほぼ同じで、広がるだけです。</li>
<li>メタリック0でベースカラーを黒・オレンジ・白と切り替えても、ハイライトは白のまま。メタリック1ではベースカラーになります。</li></ul>`)}

<h2>ほかの層：コート、シーン、トランスミッション、サブサーフェス</h2>
<p>プリンシプルBSDFは、この土台の上にいくつかの効果を重ねます。それぞれに物理があります：</p>
<ul><li><strong>コート</strong>：上にのる薄い透明な層で、独自のラフネスとIORを持ちます。車の塗装、ニスを塗った木、漆：ぼやけた反射の上にくっきりした反射。</li>
<li><strong>シーン</strong>：表面から立つ繊維が浅い角度の光を拾います。ベルベット、フェルト、ほこりっぽい表面は、ふちがやわらかく光ります。</li>
<li><strong>トランスミッション</strong>：中で散らばる代わりに光が通り抜け、スネルの法則 sin θₜ = sin θᵢ / n で曲がります。ガラスや水です。ラフネスは向こう側をぼかします（すりガラス）。</li>
<li><strong>サブサーフェス</strong>：光が出てくる前に中をさまよいます。第{{#volumes}}章でそのランダムウォークを追いました。</li>
<li><strong>異方性</strong>：ヘアライン加工の金属のようにファセットが一方向に伸びていると、ハイライトは削り目と直角に伸びます。</li>
<li><strong>薄膜</strong>：数百ナノメートルの膜は、色によって反射の強さが変わり、シャボン玉や油の虹色を生みます。</li></ul>
${box('blender', 'ja', `<ul><li>プリンシプルBSDFのパネル（Blender 4.x）：<b>ベースカラー、メタリック、ラフネス、IOR、アルファ</b>、そのあとサブサーフェス、<b>スペキュラー</b>（IORレベル、ティント、異方性）、トランスミッション、コート、シーン、放射、薄膜。</li>
<li>わざと物理を崩したいのでなければ <b>IORレベル</b>は0.5のまま。F₀ を拡大縮小します（0.5 = IORから出る本当の値）。</li>
<li>代表的なIOR：水1.33、氷1.31、ガラス1.5、プラスチック1.45〜1.55、肌1.4、ダイヤモンド2.42。金属はメタリック = 1にして、映り込みの色をベースカラーに（金 ≈ #FFC76B、銅 ≈ #F2A283、銀・アルミ ≈ #E8EAEC）。</li>
<li>テクスチャで材質を本物らしくするのは、たいていラフネスです。汚れ、指紋、すり減りはほとんど色ではなくラフネスの変化です。</li>
<li>ガラス：トランスミッションのウェイト = 1、ラフネス0、IOR 1.5。EEVEEでは、マテリアル設定で屈折のレイトレーシングもオンに。</li></ul>`)}
${box('key', 'ja', `<p>BSDF f(l, v) は、l から来た光のうちどれだけが v へ出るかを表す。スペキュラーはマイクロファセットから生まれる。α = ラフネス² のGGXに従って傾いた小さな鏡たち。クック・トランスは、ハーフベクトルを向いたファセット（D）、そのフレネル反射（F）、シャドウイング・マスキング（G）をかけ合わせる。フレネルは正面の F₀ = ((n − 1)/(n + 1))²（ほとんどの非金属で4%）から、浅い角度で100%まで上がる。金属は色つきで強く反射し、ディフューズ光がない。ハイライトはライトのぼけた映り込みなので、大きさはラフネスとライトの大きさの両方で決まる。</p>`)}`,
  };

  APP.chapter({
    id: 'surfaces',
    num: 14,
    part: 2,
    title: { en: 'How surfaces reflect: microfacets, Fresnel & metals', mn: 'Гадаргуу хэрхэн ойлгодог вэ: микро талс, Френель, металл', ja: '表面はどう反射するか：マイクロファセット、フレネル、金属' },
    lead: {
      en: 'What Roughness, IOR and Metallic really mean: tiny mirror facets and the GGX distribution, Fresnel reflectance, why metals are coloured, and why a highlight is a picture of the lamp.',
      mn: 'Roughness, IOR, Metallic үнэндээ юу гэсэн үг вэ: өчүүхэн толин талс ба GGX тархалт, Френелийн ойлт, металл яагаад өнгөтэй, гэрэлтэлт яагаад чийдэнгийн зураг вэ.',
      ja: 'ラフネス、IOR、メタリックの本当の意味：小さな鏡のファセットとGGX分布、フレネル反射、金属に色がある理由、ハイライトがライトの像である理由。',
    },
    blurb: { en: 'Microfacets & GGX, Cook–Torrance, Fresnel & IOR, metals, highlights.', mn: 'Микро талс ба GGX, Cook–Torrance, Френель ба IOR, металл, гэрэлтэлт.', ja: 'マイクロファセットとGGX・クック・トランス・フレネルとIOR・金属・ハイライト。' },
    body,
    widgets: { microfacet, fresnelW, highlight },
  });
})();
