(function () {
  const { UI, L, box } = APP;
  const C = UI.C;
  const f2 = (v) => UI.f(v, 2);
  const fall = (t) => t * t * (3 - 2 * t);
  function offscreen(w, h) {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const cx = cv.getContext('2d');
    return { cv, cx, img: cx.createImageData(w, h), w, h };
  }
  const n2 = (a) => {
    const l = Math.hypot(a[0], a[1]) || 1;
    return [a[0] / l, a[1] / l];
  };

  // ------------------------------------------------------------------ widget: a sculpt brush on a 2D slice of clay
  function brush(el) {
    const w = UI.frame(el, { aspect: 0.62, hint: { en: 'drag over the clay to sculpt · hold Ctrl to subtract, Shift to smooth', mn: 'шавар дээгүүр чирж баримал хий · Ctrl хасна, Shift гөлгөршүүлнэ', ja: '粘土の上をドラッグしてスカルプト・Ctrlで引く、Shiftでスムーズ' } });
    const st = { tool: 'draw', dir: 1, r: 0.55, s: 0.5, topo: 'fixed', detail: 0.25, sym: false };
    let pts, grab = null, last = null, hover = null, msg = null, keysHeld = { inv: false, sm: false };
    const reset = () => {
      pts = [];
      const n = Math.round(6.4 / st.detail);
      for (let k = 0; k <= n; k++) pts.push([-3.2 + (6.4 * k) / n, 0]);
      msg = null;
    };
    reset();
    UI.seg(w.controls, { label: 'Brush', options: [['draw', 'Draw'], ['clay', 'Clay Strips'], ['smooth', { en: 'Smooth (Shift)', mn: 'Smooth (Shift)', ja: 'スムーズ（Shift）' }], ['grab', 'Grab']], value: st.tool, onChange: (v) => (st.tool = v) });
    UI.seg(w.controls, { label: { en: 'Direction', mn: 'Чиглэл', ja: '方向' }, options: [[1, { en: 'Add', mn: 'Нэмэх', ja: '加える' }], [-1, { en: 'Subtract (Ctrl)', mn: 'Хасах (Ctrl)', ja: '引く（Ctrl）' }]], value: st.dir, onChange: (v) => (st.dir = +v) });
    UI.slider(w.controls, { label: { en: 'Radius (F)', mn: 'Радиус (F)', ja: '半径（F）' }, min: 0.15, max: 1.5, step: 0.01, unit: ' m', value: st.r, onInput: (v) => (st.r = v) });
    UI.slider(w.controls, { label: { en: 'Strength (Shift+F)', mn: 'Хүч (Shift+F)', ja: '強さ（Shift+F）' }, min: 0.05, max: 1, step: 0.01, value: st.s, onInput: (v) => (st.s = v) });
    UI.seg(w.controls, { label: { en: 'Topology', mn: 'Топологи', ja: 'トポロジー' }, options: [['fixed', { en: 'Fixed vertices (Multires)', mn: 'Тогтмол орой (Multires)', ja: '頂点は固定（マルチレゾ）' }], ['dyntopo', { en: 'Dyntopo (Ctrl+D)', mn: 'Dyntopo (Ctrl+D)', ja: 'ダイナトポ（Ctrl+D）' }]], value: st.topo, onChange: (v) => (st.topo = v) });
    UI.slider(w.controls, { label: { en: 'Detail / voxel size', mn: 'Нарийвчлал / воксел хэмжээ', ja: 'ディテール／ボクセルサイズ' }, min: 0.06, max: 0.5, step: 0.01, unit: ' m', value: st.detail, onInput: (v) => (st.detail = v) });
    UI.toggle(w.controls, { label: { en: 'X symmetry', mn: 'X тэгш хэм', ja: 'X対称' }, value: st.sym, onChange: (v) => (st.sym = v) });
    const row = UI.row(w.controls);
    UI.button(row, { en: '<kbd>Ctrl</kbd>+<kbd>R</kbd> Voxel Remesh', mn: '<kbd>Ctrl</kbd>+<kbd>R</kbd> Voxel Remesh', ja: '<kbd>Ctrl</kbd>+<kbd>R</kbd> ボクセルリメッシュ' }, () => {
      // rebuild with evenly spaced vertices at the voxel size
      const out = [pts[0].slice()];
      let need = st.detail, acc = 0;
      for (let k = 1; k < pts.length; k++) {
        const a = pts[k - 1], b = pts[k], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        let used = 0;
        while (acc + (len - used) >= need) {
          used += need - acc;
          const t = used / len;
          out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]);
          acc = 0;
        }
        acc += len - used;
      }
      if (acc > st.detail * 0.3) out.push(pts[pts.length - 1].slice());
      else out[out.length - 1] = pts[pts.length - 1].slice();
      const n0 = pts.length;
      pts = out;
      msg = { en: `Rebuilt: ${n0} → ${pts.length} vertices, all about ${f2(st.detail)} m apart. Any UVs or Multires levels would be lost.`, mn: `Дахин бүтээв: ${n0} → ${pts.length} орой, бүгд ойролцоогоор ${f2(st.detail)} м зайтай. UV эсвэл Multires түвшин байсан бол алга болно.`, ja: `作り直し：${n0} → ${pts.length} 頂点、どれもおよそ ${f2(st.detail)} m 間隔。UVやマルチレゾのレベルは失われる。` };
    });
    UI.button(row, { en: 'Reset', mn: 'Дахин эхлэх', ja: 'リセット' }, reset);

    let M = { s: 1, x0: 0, y0: 0 };
    const toW = (x, y) => [(x - M.x0) / M.s, (M.y0 - y) / M.s];
    const toS = (p) => [M.x0 + p[0] * M.s, M.y0 - p[1] * M.s];
    const normalAt = (k) => {
      const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)];
      const t = n2([b[0] - a[0], b[1] - a[1]]);
      return [-t[1], t[0]];
    };
    const near = (c) => {
      const out = [];
      pts.forEach((p, k) => {
        if (k === 0 || k === pts.length - 1) return;
        const d = Math.hypot(p[0] - c[0], p[1] - c[1]);
        if (d < st.r) out.push([k, fall(1 - d / st.r)]);
      });
      return out;
    };
    function dab(c) {
      const inR = near(c);
      if (!inR.length) return;
      const S = st.s * st.dir * (keysHeld.inv ? -1 : 1), tool = keysHeld.sm ? 'smooth' : st.tool;
      if (tool === 'draw') {
        const nr = inR.map(([k]) => normalAt(k));
        inR.forEach(([k, f], i) => (pts[k] = [pts[k][0] + nr[i][0] * S * 0.08 * f, pts[k][1] + nr[i][1] * S * 0.08 * f]));
      } else if (tool === 'clay') {
        // a plane through the average point, raised along the average normal; only fills up to it
        let a = [0, 0], m = [0, 0], ws = 0;
        inR.forEach(([k, f]) => {
          const nr = normalAt(k);
          a = [a[0] + pts[k][0] * f, a[1] + pts[k][1] * f];
          m = [m[0] + nr[0] * f, m[1] + nr[1] * f];
          ws += f;
        });
        a = [a[0] / ws, a[1] / ws];
        m = n2(m);
        const q = [a[0] + m[0] * S * 0.12, a[1] + m[1] * S * 0.12];
        inR.forEach(([k, f]) => {
          const p = pts[k], d = (p[0] - q[0]) * m[0] + (p[1] - q[1]) * m[1];
          if ((S > 0 && d < 0) || (S < 0 && d > 0)) pts[k] = [p[0] - m[0] * d * f * 0.35, p[1] - m[1] * d * f * 0.35];
        });
      } else if (tool === 'smooth') {
        const nw = inR.map(([k, f]) => {
          const a = pts[k - 1], b = pts[k + 1], mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], t = f * st.s * 0.6;
          return [lerp(pts[k][0], mid[0], t), lerp(pts[k][1], mid[1], t)];
        });
        inR.forEach(([k], i) => (pts[k] = nw[i]));
      }
    }
    // Dyntopo: split long edges and collapse short ones, only near the brush
    function dyntopo(c) {
      const R = st.r * 1.25, D = st.detail;
      const nearE = (a, b) => Math.hypot((a[0] + b[0]) / 2 - c[0], (a[1] + b[1]) / 2 - c[1]) < R;
      for (let pass = 0; pass < 3; pass++) {
        const out = [pts[0]];
        for (let k = 1; k < pts.length; k++) {
          const a = pts[k - 1], b = pts[k];
          if (nearE(a, b) && Math.hypot(b[0] - a[0], b[1] - a[1]) > D * 1.3 && pts.length + out.length < 2400) out.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
          out.push(b);
        }
        pts = out;
      }
      const out = [pts[0]];
      for (let k = 1; k < pts.length; k++) {
        const a = out[out.length - 1], b = pts[k];
        if (k < pts.length - 1 && out.length > 1 && nearE(a, b) && Math.hypot(b[0] - a[0], b[1] - a[1]) < D * 0.45) continue;
        out.push(b);
      }
      pts = out;
    }
    // like Blender, the brush sits on the surface under the cursor: snap to the closest point of the clay
    const onSurface = (c) => {
      let best = null, bd = Infinity;
      for (let k = 1; k < pts.length; k++) {
        const a = pts[k - 1], b = pts[k], e = [b[0] - a[0], b[1] - a[1]], l2 = e[0] * e[0] + e[1] * e[1] || 1;
        const t = clamp(((c[0] - a[0]) * e[0] + (c[1] - a[1]) * e[1]) / l2, 0, 1), q = [a[0] + e[0] * t, a[1] + e[1] * t], d = Math.hypot(q[0] - c[0], q[1] - c[1]);
        if (d < bd) (bd = d), (best = q);
      }
      return bd < st.r * 1.5 ? best : null;
    };
    const stroke = (c0) => {
      const c = onSurface(c0);
      if (!c) return;
      const cs = st.sym ? [c, [-c[0], c[1]]] : [c];
      cs.forEach((q) => {
        dab(q);
        if (st.topo === 'dyntopo') dyntopo(q);
      });
    };
    UI.pointer(w.canvas, {
      down: (x, y, e) => {
        const c = toW(x, y);
        keysHeld = { inv: !!(e && e.ctrlKey), sm: !!(e && e.shiftKey) };
        msg = null;
        last = c;
        if (st.tool === 'grab' && !keysHeld.sm) {
          const cs = st.sym && Math.abs(c[0]) > 0.02 ? [c, [-c[0], c[1]]] : [c];
          grab = { c, sets: cs.map((q, i) => ({ sx: i ? -1 : 1, list: near(q).map(([k, f]) => [k, f, pts[k].slice()]) })) };
        } else stroke(c);
      },
      drag: (x, y) => {
        const c = toW(x, y);
        hover = c;
        if (grab) {
          const dx = c[0] - grab.c[0], dy = c[1] - grab.c[1];
          grab.sets.forEach(({ sx, list }) => list.forEach(([k, f, p0]) => pts[k] && (pts[k] = [p0[0] + dx * sx * f, p0[1] + dy * f])));
          return;
        }
        if (!last) return;
        const d = Math.hypot(c[0] - last[0], c[1] - last[1]), step = st.r * 0.12, n = Math.floor(d / step);
        for (let i = 1; i <= n; i++) stroke([lerp(last[0], c[0], (i * step) / d), lerp(last[1], c[1], (i * step) / d)]);
        if (n) last = [lerp(last[0], c[0], (n * step) / d), lerp(last[1], c[1], (n * step) / d)];
      },
      up: () => ((grab = null), (last = null)),
      hover: (x, y) => (hover = toW(x, y)),
      leave: () => (hover = null),
    });
    let lastKey = '';
    APP.anim(el, () => {
      const g = w.g, ctx = g.ctx, W = g.w, H = g.h;
      M = { s: W / 6.9, x0: W / 2, y0: H * 0.6 };
      g.begin(C.bg);
      // clay body
      const grd = ctx.createLinearGradient(0, M.y0 - 80, 0, H);
      grd.addColorStop(0, '#b39a86');
      grd.addColorStop(1, '#5d4c40');
      ctx.fillStyle = grd;
      ctx.beginPath();
      pts.forEach((p, k) => {
        const s = toS(p);
        k ? ctx.lineTo(s[0], s[1]) : ctx.moveTo(s[0], s[1]);
      });
      ctx.lineTo(toS(pts[pts.length - 1])[0], H);
      ctx.lineTo(toS(pts[0])[0], H);
      ctx.closePath();
      ctx.fill();
      // edges coloured by how stretched they are
      let stretched = 0, longest = 0;
      for (let k = 1; k < pts.length; k++) {
        const a = toS(pts[k - 1]), b = toS(pts[k]), len = Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]), r = len / st.detail;
        longest = Math.max(longest, len);
        if (r > 2) stretched++;
        UI.draw.line(ctx, a[0], a[1], b[0], b[1], r > 2 ? C.x : r > 1.4 ? C.accent : '#e8ddd2', r > 1.4 ? 2.4 : 1.6);
      }
      if (pts.length < 260) pts.forEach((p) => {
        const s = toS(p);
        UI.draw.dot(ctx, s[0], s[1], 2, '#fff');
      });
      // the brush
      const hc = hover && (st.tool === 'grab' || grab ? hover : onSurface(hover) || hover);
      if (hc) {
        (st.sym ? [hc, [-hc[0], hc[1]]] : [hc]).forEach((c, i) => {
          const s = toS(c);
          ctx.strokeStyle = i ? 'rgba(255,255,255,.35)' : 'rgba(255,255,255,.85)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(s[0], s[1], st.r * M.s, 0, 2 * Math.PI);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(s[0], s[1], st.r * M.s * 0.5, 0, 2 * Math.PI);
          ctx.strokeStyle = 'rgba(255,255,255,.2)';
          ctx.stroke();
          if (!i && st.tool !== 'grab' && st.tool !== 'smooth')
            near(c).forEach(([k, f]) => {
              if (k % Math.max(1, Math.round(pts.length / 70))) return;
              const nr = normalAt(k), a = toS(pts[k]);
              UI.draw.line(ctx, a[0], a[1], a[0] + nr[0] * 26 * f * st.dir, a[1] - nr[1] * 26 * f * st.dir, C.cyan, 1.4);
            });
        });
      }
      UI.draw.text(ctx, L({ en: 'a slice through the clay: each dot is a vertex', mn: 'шаврын зүсэлт: цэг бүр нэг орой', ja: '粘土の断面：点の1つ1つが頂点' }), 12, 16, C.dim, { size: 11 });
      UI.draw.text(ctx, L({ en: 'red edge = stretched to over 2× the detail size', mn: 'улаан ирмэг = нарийвчлалаас 2 дахин их сунасан', ja: '赤い辺 = ディテールの2倍以上に伸びた' }), 12, 32, C.x, { size: 10 });
      const key = JSON.stringify([st, pts.length, stretched, f2(longest), msg && msg.en]);
      if (key !== lastKey) {
        lastKey = key;
        const F = {
          draw: { en: 'p′ = p + n · strength · f(t)', mn: 'p′ = p + n · хүч · f(t)', ja: 'p′ = p + n · 強さ · f(t)' },
          clay: { en: 'push p onto a plane above the average point, never past it', mn: 'p-г дундаж цэгээс дээрх хавтгай руу түлхэх, түүнийг давуулахгүй', ja: 'p を平均点の上の平面まで押す。それ以上は行かない' },
          smooth: { en: 'p′ = lerp(p, ½(p₋ + p₊), f(t) · strength)', mn: 'p′ = lerp(p, ½(p₋ + p₊), f(t) · хүч)', ja: 'p′ = lerp(p, ½(p₋ + p₊), f(t) · 強さ)' },
          grab: { en: 'p′ = p₀ + (mouse − press) · f(t)', mn: 'p′ = p₀ + (хулгана − дарсан цэг) · f(t)', ja: 'p′ = p₀ +（マウス − 押した点）· f(t)' },
        }[st.tool];
        w.readout.innerHTML =
          `<div class="calc wrap">t = 1 − d / ${L({ en: 'radius', mn: 'радиус', ja: '半径' })}, f(t) = 3t² − 2t³</div>` +
          `<div class="calc wrap">${L(F)}</div>` +
          `<div class="calc wrap">${L({ en: 'vertices', mn: 'орой', ja: '頂点' })}: <b>${pts.length}</b> · ${L({ en: 'longest edge', mn: 'хамгийн урт ирмэг', ja: '最長の辺' })}: ${f2(longest)} m · ${L({ en: 'stretched', mn: 'сунасан', ja: '伸びた辺' })}: <b style="color:${stretched ? C.x : C.text}">${stretched}</b></div>` +
          (msg ? `<div class="calc wrap">${L(msg)}</div>` : '') +
          `<div class="calc wrap muted">${L(
            st.topo === 'fixed'
              ? { en: 'With fixed vertices, pulling the clay far only spreads the same few vertices apart: the edges turn red and there is nothing left to hold detail. Remesh, or switch to Dyntopo.', mn: 'Орой тогтмол үед шаврыг хол татах нь цөөн оройг л холдуулна: ирмэг улаан болж нарийн ширхэг барих зүйл үлдэхгүй. Remesh хий, эсвэл Dyntopo руу шилж.', ja: '頂点が固定だと、粘土を大きく引っぱっても同じ少ない頂点が離れるだけ。辺が赤くなり、細部を持つ頂点がなくなる。リメッシュするか、ダイナトポに切りかえよう。' }
              : { en: 'Dyntopo splits edges longer than the detail size and merges ones that are too short, only under the brush. You can pull out a horn and it stays dense, but the mesh becomes messy triangles.', mn: 'Dyntopo бийрийн доор л нарийвчлалаас урт ирмэгийг хувааж, хэт богиныг нийлүүлнэ. Эвэр татаж гаргасан ч нягт хэвээр, гэхдээ меш эмх замбараагүй гурвалжин болно.', ja: 'ダイナトポはブラシの下だけで、ディテールより長い辺を分け、短すぎる辺をまとめる。角を引き出しても密度が保たれるが、メッシュは乱れた三角形になる。' }
          )}</div>`;
      }
    });
  }

  // ------------------------------------------------------------------ widget: baking a normal map by casting rays from the low-poly
  const big = (x) => 1.5 * Math.exp((-x * x) / 2.2);
  const hiF = (x) => big(x) + 0.2 * Math.exp(-((x + 1.15) ** 2) / 0.01) - 0.13 * Math.exp(-((x - 0.65) ** 2) / 0.018) + 0.04 * Math.sin(x * 16) * Math.exp(-((x - 2) ** 2) / 0.25);
  const HI = [];
  for (let k = 0; k <= 600; k++) {
    const x = -3.2 + (6.4 * k) / 600;
    HI.push([x, hiF(x)]);
  }
  const LOX = [-3, -2, -1, 0, 1, 2, 3];
  const LO = LOX.map((x) => [x, big(x)]);
  function bake(el) {
    const w = UI.frame(el, { aspect: 0.85, hint: { en: 'hover to follow one texel’s ray', mn: 'хулгана аваачиж нэг текстелийн цацрагийг дага', ja: 'マウスで1テクセルのレイを追う' } });
    const st = { e: 0.12, m: 0.2, light: -35, rays: true };
    UI.slider(w.controls, { label: { en: 'Extrusion (cage distance)', mn: 'Extrusion (cage-ийн зай)', ja: '押し出し（ケージの距離）' }, min: 0, max: 0.8, step: 0.01, unit: ' m', value: st.e, onInput: (v) => (st.e = v) });
    UI.slider(w.controls, { label: 'Max Ray Distance', min: 0, max: 0.6, step: 0.01, unit: ' m', value: st.m, onInput: (v) => (st.m = v) });
    UI.slider(w.controls, { label: { en: 'Light direction', mn: 'Гэрлийн чиглэл', ja: 'ライトの向き' }, min: -80, max: 80, step: 1, unit: '°', digits: 0, value: st.light, onInput: (v) => (st.light = v) });
    UI.toggle(w.controls, { label: { en: 'Show rays', mn: 'Цацраг харуулах', ja: 'レイを表示' }, value: st.rays, onChange: (v) => (st.rays = v) });
    // the low-poly's smooth vertex normals
    const vn = LO.map((p, i) => {
      const a = LO[Math.max(0, i - 1)], b = LO[Math.min(LO.length - 1, i + 1)], t = n2([b[0] - a[0], b[1] - a[1]]);
      return [-t[1], t[0]];
    });
    const PER = 24, NT = PER * (LO.length - 1);
    const hiNormal = (k) => {
      const a = HI[k], b = HI[k + 1], t = n2([b[0] - a[0], b[1] - a[1]]);
      return [-t[1], t[0]];
    };
    const hiAtX = (x) => {
      const k = clamp(Math.floor(((x + 3.2) / 6.4) * 600), 0, 599);
      return hiNormal(k);
    };
    function cast(o, d, len) {
      let best = null;
      for (let k = 0; k < HI.length - 1; k++) {
        const a = HI[k], b = HI[k + 1], e = [b[0] - a[0], b[1] - a[1]], den = d[0] * e[1] - d[1] * e[0];
        if (Math.abs(den) < 1e-9) continue;
        const ao = [a[0] - o[0], a[1] - o[1]], t = (ao[0] * e[1] - ao[1] * e[0]) / den, s = (ao[0] * d[1] - ao[1] * d[0]) / den;
        if (t >= 0 && t <= len && s >= 0 && s <= 1 && (!best || t < best.t)) best = { t, k, p: [o[0] + d[0] * t, o[1] + d[1] * t] };
      }
      return best;
    }
    let texels = [], dirty = true, hoverT = -1, M = {};
    const run = () => {
      texels = [];
      for (let s = 0; s < LO.length - 1; s++)
        for (let i = 0; i < PER; i++) {
          const u = (i + 0.5) / PER, p = [lerp(LO[s][0], LO[s + 1][0], u), lerp(LO[s][1], LO[s + 1][1], u)];
          const n = n2([lerp(vn[s][0], vn[s + 1][0], u), lerp(vn[s][1], vn[s + 1][1], u)]), t = [n[1], -n[0]];
          const o = [p[0] + n[0] * st.e, p[1] + n[1] * st.e], hit = cast(o, [-n[0], -n[1]], st.e + st.m);
          let enc = null, nh = null;
          if (hit) {
            nh = hiNormal(hit.k);
            enc = [nh[0] * t[0] + nh[1] * t[1], nh[0] * n[0] + nh[1] * n[1]];
          }
          texels.push({ p, n, t, o, hit, nh, enc, far: hit && Math.abs(hit.p[0] - p[0]) > 0.3 });
        }
    };
    UI.pointer(w.canvas, {
      hover: (x, y) => {
        hoverT = -1;
        if (!M.s) return;
        const wx = (x - M.x0) / M.s;
        if (wx < -3 || wx > 3) return;
        hoverT = clamp(Math.floor(((wx + 3) / 6) * NT), 0, NT - 1);
      },
      leave: () => (hoverT = -1),
    });
    let lastKey = '';
    APP.anim(el, () => {
      const key0 = JSON.stringify([st.e, st.m]);
      if (key0 !== dirty) {
        run();
        dirty = key0;
      }
      const g = w.g, ctx = g.ctx, W = g.w, H = g.h;
      M = { s: W / 6.6, x0: W / 2, y0: H * 0.47 };
      const S = (p) => [M.x0 + p[0] * M.s, M.y0 - p[1] * M.s];
      g.begin(C.bg);
      // high poly, filled
      ctx.fillStyle = 'rgba(150,160,175,.28)';
      ctx.beginPath();
      HI.forEach((p, k) => {
        const s = S(p);
        k ? ctx.lineTo(s[0], s[1]) : ctx.moveTo(s[0], s[1]);
      });
      ctx.lineTo(S([3.2, -0.25])[0], S([3.2, -0.25])[1]);
      ctx.lineTo(S([-3.2, -0.25])[0], S([-3.2, -0.25])[1]);
      ctx.fill();
      ctx.strokeStyle = '#c9d0da';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      HI.forEach((p, k) => {
        const s = S(p);
        k ? ctx.lineTo(s[0], s[1]) : ctx.moveTo(s[0], s[1]);
      });
      ctx.stroke();
      // cage
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(79,227,227,.7)';
      ctx.beginPath();
      LO.forEach((p, i) => {
        const s = S([p[0] + vn[i][0] * st.e, p[1] + vn[i][1] * st.e]);
        i ? ctx.lineTo(s[0], s[1]) : ctx.moveTo(s[0], s[1]);
      });
      ctx.stroke();
      ctx.setLineDash([]);
      // rays
      texels.forEach((tx, i) => {
        if (!st.rays && i !== hoverT) return;
        if (i % 2 && i !== hoverT) return;
        const a = S(tx.o), end = tx.hit ? tx.hit.p : [tx.o[0] - tx.n[0] * (st.e + st.m), tx.o[1] - tx.n[1] * (st.e + st.m)], b = S(end);
        const col = i === hoverT ? C.yellow : !tx.hit ? 'rgba(255,79,106,.8)' : tx.far ? 'rgba(255,166,77,.8)' : 'rgba(79,227,227,.45)';
        UI.draw.line(ctx, a[0], a[1], b[0], b[1], col, i === hoverT ? 2.2 : 1);
        if (tx.hit && i === hoverT) {
          UI.draw.dot(ctx, b[0], b[1], 4, C.yellow);
          UI.draw.line(ctx, b[0], b[1], b[0] + tx.nh[0] * 26, b[1] - tx.nh[1] * 26, C.yellow, 1.6);
        }
      });
      // low poly
      ctx.strokeStyle = C.accent;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      LO.forEach((p, i) => {
        const s = S(p);
        i ? ctx.lineTo(s[0], s[1]) : ctx.moveTo(s[0], s[1]);
      });
      ctx.stroke();
      LO.forEach((p) => {
        const s = S(p);
        UI.draw.dot(ctx, s[0], s[1], 3.5, C.accent);
      });
      UI.draw.text(ctx, L({ en: 'high-poly (sculpt)', mn: 'high-poly (баримал)', ja: 'ハイポリ（スカルプト）' }), 12, 16, '#c9d0da', { size: 11 });
      UI.draw.text(ctx, L({ en: 'low-poly (game mesh)', mn: 'low-poly (тоглоомын меш)', ja: 'ローポリ（ゲーム用メッシュ）' }), 12, 32, C.accent, { size: 11 });
      UI.draw.text(ctx, L({ en: 'cage = low-poly pushed out by Extrusion', mn: 'cage = Extrusion-оор гадагш түлхсэн low-poly', ja: 'ケージ = 押し出しで外へ広げたローポリ' }), 12, 48, C.cyan, { size: 11 });
      // strips: the baked map and three shaded rows
      const x0 = S([-3, 0])[0], x1 = S([3, 0])[0], tw = (x1 - x0) / NT;
      let y = H * 0.6;
      const Ld = [Math.sin(st.light * DEG), Math.cos(st.light * DEG)];
      const strip = (label, colFn) => {
        UI.draw.text(ctx, L(label), x0, y - 6, C.dim, { size: 10 });
        texels.forEach((tx, i) => {
          ctx.fillStyle = colFn(tx);
          ctx.fillRect(x0 + i * tw, y, tw + 0.6, 16);
        });
        if (hoverT >= 0) {
          ctx.strokeStyle = C.yellow;
          ctx.lineWidth = 1.5;
          ctx.strokeRect(x0 + hoverT * tw, y - 1, tw, 18);
        }
        y += 34;
      };
      const grey = (v) => {
        const c = Math.round(255 * Math.pow(clamp(0.08 + 0.92 * v, 0, 1), 1 / 2.2));
        return `rgb(${c},${c},${c})`;
      };
      strip({ en: 'baked normal map (tangent space: R = along the surface, B = out of it)', mn: 'bake хийсэн normal map (tangent огторгуй: R = гадаргуугийн дагуу, B = гадагш)', ja: 'ベイクしたノーマルマップ（接空間：R = 表面に沿う、B = 外向き）' }, (tx) =>
        tx.enc ? `rgb(${Math.round((tx.enc[0] * 0.5 + 0.5) * 255)},128,${Math.round((tx.enc[1] * 0.5 + 0.5) * 255)})` : C.x
      );
      strip({ en: 'high-poly, lit (the goal)', mn: 'high-poly, гэрэлтүүлсэн (зорилго)', ja: 'ハイポリにライティング（目標）' }, (tx) => {
        const nh = hiAtX(tx.p[0]);
        return grey(Math.max(0, nh[0] * Ld[0] + nh[1] * Ld[1]));
      });
      strip({ en: 'low-poly, no map', mn: 'low-poly, map-гүй', ja: 'ローポリ、マップなし' }, (tx) => grey(Math.max(0, tx.n[0] * Ld[0] + tx.n[1] * Ld[1])));
      strip({ en: 'low-poly + baked map', mn: 'low-poly + bake хийсэн map', ja: 'ローポリ + ベイクしたマップ' }, (tx) => {
        if (!tx.enc) return C.x;
        const nn = [tx.t[0] * tx.enc[0] + tx.n[0] * tx.enc[1], tx.t[1] * tx.enc[0] + tx.n[1] * tx.enc[1]];
        return grey(Math.max(0, nn[0] * Ld[0] + nn[1] * Ld[1]));
      });
      const miss = texels.filter((t) => !t.hit).length, far = texels.filter((t) => t.far).length;
      const key = JSON.stringify([st, hoverT]);
      if (key !== lastKey) {
        lastKey = key;
        const h = hoverT >= 0 ? texels[hoverT] : null;
        w.readout.innerHTML =
          `<div class="calc wrap">${L({ en: 'for each texel of the low-poly', mn: 'low-poly-ийн текстел бүрт', ja: 'ローポリの各テクセルで' })}:<br>o = p + n · ${f2(st.e)}, ${L({ en: 'ray', mn: 'цацраг', ja: 'レイ' })} o − n·s, 0 ≤ s ≤ ${f2(st.e + st.m)}</div>` +
          `<div class="calc wrap">${L({ en: 'store', mn: 'хадгалах', ja: '保存' })}: (R, B) = ½(n<sub>hi</sub>·t, n<sub>hi</sub>·n) + ½</div>` +
          (h ? `<div class="calc wrap">${L({ en: 'this texel', mn: 'энэ текстел', ja: 'このテクセル' })}: ${h.hit ? `n<sub>hi</sub> = (${f2(h.nh[0])}, ${f2(h.nh[1])}) → RGB (${Math.round((h.enc[0] * 0.5 + 0.5) * 255)}, 128, ${Math.round((h.enc[1] * 0.5 + 0.5) * 255)})` : L({ en: 'the ray hit nothing', mn: 'цацраг юунд ч тусаагүй', ja: 'レイは何にも当たらなかった' })}</div>` : '') +
          `<div class="calc wrap">${L({ en: 'missed', mn: 'алдсан', ja: '外れ' })}: <b style="color:${miss ? C.x : C.text}">${miss}</b> / ${NT} · ${L({ en: 'hit something far away', mn: 'холын юманд тусав', ja: '遠くに当たった' })}: <b style="color:${far ? C.accent : C.text}">${far}</b></div>` +
          `<div class="calc wrap muted">${L(
            miss
              ? { en: 'Red texels: the ray never met the high-poly. Where the sculpt sticks out above the low-poly, the ray has to start outside it: raise Extrusion.', mn: 'Улаан текстел: цацраг high-poly-той огт таараагүй. Баримал low-poly-оос дээш цухуйсан газарт цацраг түүнээс гаднаас эхлэх ёстой: Extrusion-ыг өсгө.', ja: '赤いテクセル：レイがハイポリに出会わなかった。スカルプトがローポリより外に出ている所では、レイはその外から出発する必要がある。押し出しを上げよう。' }
              : far
                ? { en: 'Orange rays start so far out that some land on a neighbouring feature: its detail gets copied to the wrong place. Lower Extrusion until it just covers the sculpt.', mn: 'Улбар шар цацраг хэтэрхий холоос эхэлж, зарим нь хөрш хэсэгт буув: тэр нарийн ширхэг буруу газар хуулагдана. Extrusion-ыг баримлыг дөнгөж хамрах хүртэл бууруул.', ja: 'オレンジのレイは遠くから出発しすぎて、となりの形に当たっている。その細部がまちがった場所に写る。押し出しを、スカルプトをちょうど覆うところまで下げよう。' }
                : { en: 'Every texel found the sculpt. The low-poly row with the map now shades almost like the high-poly, with a fraction of the vertices.', mn: 'Текстел бүр баримлыг олсон. Map-тай low-poly мөр одоо цөөхөн оройтойгоор high-poly-той бараг адил сүүдэрлэнэ.', ja: 'すべてのテクセルがスカルプトを見つけた。マップつきのローポリの列は、ずっと少ない頂点でハイポリとほぼ同じに見える。' }
          )}</div>`;
      }
    });
  }

  // ------------------------------------------------------------------ widget: tangent space and the green channel
  const NM = 96;
  const NMAP = (() => {
    const hgt = (u, v) => {
      const qx = Math.floor(clamp(u, 0, 0.9999) * 2), qy = Math.floor(clamp(v, 0, 0.9999) * 2), lx = (u * 2 - qx) * 2 - 1, ly = (v * 2 - qy) * 2 - 1;
      const dome = (r) => (r < 0.7 ? 0.5 * (Math.cos((r / 0.7) * Math.PI) + 1) : 0);
      if (qy === 1 && qx === 0) return 0.3 * dome(Math.hypot(lx, ly));
      if (qy === 1 && qx === 1) return -0.3 * dome(Math.hypot(lx, ly));
      if (qx === 0) return Math.abs(ly) < 0.45 && Math.abs(lx) < 0.8 ? 0.15 * (Math.cos((ly / 0.45) * Math.PI) + 1) : 0;
      return Math.abs(lx) < 0.45 && Math.abs(ly) < 0.8 ? 0.15 * (Math.cos((lx / 0.45) * Math.PI) + 1) : 0;
    };
    const a = [];
    const e = 0.5 / NM;
    for (let j = 0; j < NM; j++)
      for (let i = 0; i < NM; i++) {
        const u = (i + 0.5) / NM, v = (j + 0.5) / NM;
        const dx = (hgt(u + e, v) - hgt(u - e, v)) / (2 * e), dy = (hgt(u, v + e) - hgt(u, v - e)) / (2 * e);
        a.push(V3.norm([-dx * 0.4, -dy * 0.4, 1]));
      }
    return a;
  })();
  function tangent(el) {
    const w = UI.frame(el, { aspect: 1.25, hint: { en: 'hover the surface to read a pixel', mn: 'гадаргуу дээр хулгана аваачиж пиксел унш', ja: '表面にマウスを重ねてピクセルを読む' } });
    const st = { made: 'gl', fix: 'none', space: 'tangent', rot: 30, light: 135 };
    UI.seg(w.controls, { label: { en: 'The map was baked for', mn: 'Map-ыг юунд зориулж bake хийсэн', ja: 'マップのベイク先' }, options: [['gl', { en: 'OpenGL (Y+)', mn: 'OpenGL (Y+)', ja: 'OpenGL（Y+）' }], ['dx', { en: 'DirectX (Y−)', mn: 'DirectX (Y−)', ja: 'DirectX（Y−）' }]], value: st.made, onChange: (v) => (st.made = v) });
    UI.seg(w.controls, { label: { en: 'In Blender', mn: 'Blender-т', ja: 'Blenderで' }, options: [['none', { en: 'Use as is', mn: 'Байгаагаар нь', ja: 'そのまま' }], ['inv', { en: 'Invert green', mn: 'Ногооныг урвуулах', ja: '緑を反転' }]], value: st.fix, onChange: (v) => (st.fix = v) });
    UI.seg(w.controls, { label: { en: 'Read the map in', mn: 'Map-ыг унших огторгуй', ja: 'マップを読む空間' }, options: [['tangent', { en: 'Tangent space (TBN)', mn: 'Tangent огторгуй (TBN)', ja: '接空間（TBN）' }], ['world', { en: 'World space (ignore TBN)', mn: 'Ертөнцийн огторгуй (TBN-гүй)', ja: 'ワールド空間（TBNを無視）' }]], value: st.space, onChange: (v) => (st.space = v) });
    UI.slider(w.controls, { label: { en: 'Rotate the face (and its UVs)', mn: 'Талсыг эргүүлэх (UV-тэй нь)', ja: '面を回転（UVごと）' }, min: -180, max: 180, step: 1, digits: 0, unit: '°', value: st.rot, onInput: (v) => (st.rot = v) });
    UI.slider(w.controls, { label: { en: 'Light comes from', mn: 'Гэрэл ирэх чиглэл', ja: 'ライトの方向' }, min: 0, max: 360, step: 1, digits: 0, unit: '°', value: st.light, onInput: (v) => (st.light = v) });
    const R = 230, img = offscreen(R, R), map = offscreen(NM, NM);
    let hover = null, M = {}, lastKey = '';
    UI.pointer(w.canvas, { hover: (x, y) => (hover = [x, y]), leave: () => (hover = null) });
    const stored = (k) => {
      const n = NMAP[k];
      return [n[0] * 0.5 + 0.5, (st.made === 'dx' ? -n[1] : n[1]) * 0.5 + 0.5, n[2] * 0.5 + 0.5];
    };
    // returns everything about one point of the face, or null if outside it
    const at = (px, py) => {
      const th = st.rot * DEG, side = R / Math.SQRT2 - 6, cx = px - R / 2, cy = R / 2 - py;
      const lx = Math.cos(th) * cx + Math.sin(th) * cy, ly = -Math.sin(th) * cx + Math.cos(th) * cy;
      const u = lx / side + 0.5, v = ly / side + 0.5;
      if (u < 0 || u >= 1 || v < 0 || v >= 1) return null;
      const k = Math.floor(v * NM) * NM + Math.floor(u * NM), rgb = stored(k);
      const nt = rgb.map((c) => c * 2 - 1);
      if (st.fix === 'inv') nt[1] = -nt[1];
      const T = [Math.cos(th), Math.sin(th), 0], B = [-Math.sin(th), Math.cos(th), 0];
      const nw = st.space === 'tangent' ? V3.norm([T[0] * nt[0] + B[0] * nt[1], T[1] * nt[0] + B[1] * nt[1], nt[2]]) : V3.norm(nt);
      return { u, v, rgb, nt, nw };
    };
    APP.anim(el, () => {
      const g = w.g, ctx = g.ctx, W = g.w, H = g.h;
      const key = JSON.stringify(st);
      const Ld = V3.norm([Math.cos(st.light * DEG) * 0.75, Math.sin(st.light * DEG) * 0.75, 0.66]);
      if (key !== lastKey) {
        const d = img.img.data;
        for (let j = 0; j < R; j++)
          for (let i = 0; i < R; i++) {
            const p = (j * R + i) * 4, a = at(i + 0.5, j + 0.5);
            if (!a) {
              d[p + 3] = 0;
              continue;
            }
            const k = 0.1 + 0.9 * Math.max(0, V3.dot(a.nw, Ld));
            d[p] = 255 * Math.pow(k * 0.78, 1 / 2.2);
            d[p + 1] = 255 * Math.pow(k * 0.74, 1 / 2.2);
            d[p + 2] = 255 * Math.pow(k * 0.7, 1 / 2.2);
            d[p + 3] = 255;
          }
        img.cx.putImageData(img.img, 0, 0);
        const md = map.img.data;
        for (let j = 0; j < NM; j++)
          for (let i = 0; i < NM; i++) {
            const rgb = stored((NM - 1 - j) * NM + i), p = (j * NM + i) * 4;
            md[p] = rgb[0] * 255;
            md[p + 1] = rgb[1] * 255;
            md[p + 2] = rgb[2] * 255;
            md[p + 3] = 255;
          }
        map.cx.putImageData(map.img, 0, 0);
      }
      g.begin(C.bg);
      // the map as stored
      const ms = Math.min(W * 0.3, H * 0.42), mx = 14, my = 30;
      UI.draw.text(ctx, L({ en: 'the file', mn: 'файл', ja: 'ファイル' }), mx, my - 10, C.dim, { size: 11 });
      ctx.drawImage(map.cv, mx, my, ms, ms);
      UI.draw.text(ctx, L({ en: 'U →', mn: 'U →', ja: 'U →' }), mx + ms, my + ms + 12, C.x, { size: 10, align: 'right' });
      UI.draw.text(ctx, 'V ↑', mx - 2, my + ms + 12, C.y, { size: 10 });
      UI.draw.text(ctx, L({ en: 'bump · dent', mn: 'товгор · хотгор', ja: '凸 · 凹' }), mx + ms / 2, my + ms + 28, C.dim, { size: 10, align: 'center' });
      UI.draw.text(ctx, L({ en: 'ridge along U · along V', mn: 'U дагуу · V дагуу нуруу', ja: 'U方向 · V方向の尾根' }), mx + ms / 2, my + ms + 42, C.dim, { size: 10, align: 'center' });
      // the lit face
      const s = Math.min(W - ms - 50, H - 30), fx = mx + ms + 26 + (W - mx - ms - 26 - s) / 2, fy = (H - s) / 2;
      M = { fx, fy, s };
      ctx.drawImage(img.cv, fx, fy, s, s);
      // T and B at the face's UV origin
      const th = st.rot * DEG, sc = s / R, side = (R / Math.SQRT2 - 6) * sc, cxs = fx + s / 2, cys = fy + s / 2;
      const P = (u, v) => {
        const lx = (u - 0.5) * side, ly = (v - 0.5) * side;
        return [cxs + Math.cos(th) * lx - Math.sin(th) * ly, cys - (Math.sin(th) * lx + Math.cos(th) * ly)];
      };
      const o = P(0, 0), tU = P(0.3, 0), tV = P(0, 0.3);
      UI.draw.arrow(ctx, o[0], o[1], tU[0], tU[1], C.x, 2.4);
      UI.draw.arrow(ctx, o[0], o[1], tV[0], tV[1], C.y, 2.4);
      UI.draw.text(ctx, 'T', tU[0] + 8 * Math.cos(th), tU[1] - 8 * Math.sin(th), C.x, { size: 12, weight: 700, align: 'center' });
      UI.draw.text(ctx, 'B', tV[0] - 8 * Math.sin(th), tV[1] - 8 * Math.cos(th), C.y, { size: 12, weight: 700, align: 'center' });
      UI.draw.dot(ctx, o[0], o[1], 4, C.z);
      // light direction
      const lx = cxs + Math.cos(st.light * DEG) * (s / 2 - 4), ly = cys - Math.sin(st.light * DEG) * (s / 2 - 4);
      UI.draw.arrow(ctx, lx, ly, lx - Math.cos(st.light * DEG) * 30, ly + Math.sin(st.light * DEG) * 30, C.yellow, 2);
      UI.draw.dot(ctx, lx, ly, 6, C.yellow);
      let hv = null;
      if (hover) hv = at(((hover[0] - fx) / s) * R, ((hover[1] - fy) / s) * R);
      const key2 = key + (hv ? hv.u.toFixed(2) + hv.v.toFixed(2) : '');
      if (key2 !== lastKey) {
        lastKey = key2;
        const ok = st.space === 'tangent' && (st.made === 'gl') === (st.fix === 'none');
        const why = st.space === 'world'
          ? { en: 'Without TBN the map’s red and green are taken as world X and Y. Rotate the face: the bumps keep their lighting from the old angle and stop matching the light.', mn: 'TBN-гүйгээр map-ын улаан, ногоог ертөнцийн X, Y гэж авна. Талсыг эргүүл: товгорууд хуучин өнцгийн гэрэлтүүлгээ хадгалж, гэрэлтэй таарахаа болино.', ja: 'TBNなしではマップの赤と緑をワールドのXとYとして読む。面を回すと、凸は前の角度のままの陰影で、ライトと合わなくなる。' }
          : ok
            ? { en: 'Correct: the bump is lit on the side facing the light and the dent on the far side, at any rotation, because T and B turn with the face.', mn: 'Зөв: товгор гэрэл рүү харсан талдаа, хотгор эсрэг талдаа гэрэлтэнэ. T, B талстай хамт эргэдэг тул ямар ч өнцөгт ажиллана.', ja: '正しい：凸はライト側が、凹は反対側が明るい。T と B が面といっしょに回るので、どの角度でも成り立つ。' }
            : { en: 'Green is upside down: along V, every slope points the wrong way. The ridge along U and the round shapes look lit from the wrong side, while the ridge along V (red only) still looks right.', mn: 'Ногоон доош харсан: V дагуу налуу бүр буруу тийш харна. U дагуух нуруу ба дугуй хэлбэрүүд буруу талаас гэрэлтсэн мэт, харин V дагуух нуруу (зөвхөн улаан) зөв хэвээр.', ja: '緑が上下逆：V方向の傾きがすべて逆向き。U方向の尾根と丸い形はまちがった側から照らされて見えるが、V方向の尾根（赤だけ）は正しいまま。' };
        w.readout.innerHTML =
          `<div class="calc wrap">n<sub>t</sub> = 2·RGB − 1</div>` +
          `<div class="calc wrap">n<sub>world</sub> = n<sub>t</sub>.x·<span style="color:${C.x}">T</span> + n<sub>t</sub>.y·<span style="color:${C.y}">B</span> + n<sub>t</sub>.z·<span style="color:${C.z}">N</span></div>` +
          (hv ? `<div class="calc wrap">RGB (${hv.rgb.map((c) => Math.round(c * 255)).join(', ')}) → n<sub>t</sub> (${hv.nt.map(f2).join(', ')})<br>→ n<sub>world</sub> (${hv.nw.map(f2).join(', ')})</div>` : '') +
          `<div class="calc wrap"><b style="color:${ok ? C.accent : C.x}">${ok ? L({ en: 'Looks right', mn: 'Зөв харагдана', ja: '正しく見える' }) : L({ en: 'Looks wrong', mn: 'Буруу харагдана', ja: 'おかしく見える' })}</b></div>` +
          `<div class="calc wrap muted">${L(why)}</div>`;
      }
    });
  }

  // ------------------------------------------------------------------ text
  const body = {
    en: `
<h2>A brush is a falloff applied to many vertices</h2>
<p>Edit Mode moves a few vertices you pick. <strong>Sculpt Mode</strong> moves thousands at once, chosen by where the brush touches the surface. Every brush does the same three things on each <em>dab</em> (one stamp along the stroke):</p>
<ul><li>find the vertices within the brush <strong>radius</strong> of the point under the cursor;</li>
<li>give each a weight f(t), where t = 1 − d/radius and f is a falloff curve, the same kind as in proportional editing (chapter {{#editmode}});</li>
<li>move each vertex by its weight times the brush <strong>strength</strong>, in a direction the brush decides.</li></ul>
<p>For the basic <strong>Draw</strong> brush that direction is the vertex normal: p′ = p + n·strength·f(t). <strong>Clay Strips</strong> pushes vertices onto a plane just above the surface, so it builds up flat layers like strips of real clay. <strong>Smooth</strong> moves each vertex towards the average of its neighbours. <strong>Grab</strong> moves everything under the brush with the mouse. Holding <kbd>Ctrl</kbd> reverses the direction, and holding <kbd>Shift</kbd> always gives Smooth.</p>
<div data-w="brush"></div>
${box('try', 'en', `<ul><li>Draw a few strokes with <b>Draw</b>, then with <b>Clay Strips</b>: Draw makes a round swelling, Clay Strips builds a flat-topped ridge.</li>
<li>Pull up a tall spike with <b>Grab</b>. With fixed vertices the few vertices on its sides spread apart and the edges turn red. Try <b>Draw</b> on that spike: there is no vertex left to make a bump with.</li>
<li>Press <b>Voxel Remesh</b>: the spike gets evenly spaced vertices again. Or switch to <b>Dyntopo</b> and pull another spike: new vertices appear under the brush as it goes.</li></ul>`)}

<h2>Detail needs vertices: Multires, Remesh and Dyntopo</h2>
<p>A sculpted wrinkle can only be as fine as the spacing of the vertices under it. A brush cannot add detail between vertices, so the real question in sculpting is how to get enough vertices in the right places. Blender has three answers:</p>
<ul><li><strong>Multiresolution</strong> (a modifier): subdivides the mesh into levels, each four times the faces of the one below. You can sculpt big shapes on a low level and wrinkles on a high one, and the base mesh, its UVs and its topology stay as they were. Best when the base mesh is already good, for example after retopology.</li>
<li><strong>Voxel Remesh</strong> (<kbd>Ctrl</kbd>+<kbd>R</kbd>): turns the mesh into a volume of small cubes (voxels, chapter {{#volumes}}) and builds a new, evenly spaced surface from it. It fixes stretching in one step and fuses pieces that overlap, but it throws away UVs and edge loops. Ideal at the blocking stage.</li>
<li><strong>Dynamic Topology</strong> (Dyntopo): while you sculpt, edges under the brush longer than the <em>detail size</em> are split and very short ones are collapsed. You can pull out horns and add fine detail anywhere, but the result is a dense mesh of triangles.</li></ul>
<p>A sculpt can easily reach several million faces. That is fine for a still render, but too heavy to animate, unwrap or send to a game engine. The usual way out is the next two steps: retopology and baking.</p>

<h2>Retopology: a clean mesh on top of the sculpt</h2>
<p><strong>Retopology</strong> means building a new, light mesh that follows the sculpt’s surface but has clean quads arranged where the model needs them. It is the same goal as in chapter {{#editmode}}, a clean mesh, but here it is drawn over a finished shape:</p>
<ul><li><strong>Edge loops follow how the model moves</strong>: rings around the eyes and mouth, around joints, along muscles, so the mesh bends well when rigged (chapter {{#rigdeep}}).</li>
<li><strong>Density goes where the silhouette or the deformation needs it</strong>; flat areas get few faces.</li>
<li><strong>Poles</strong> (vertices with 3 or 5 edges) are placed where they do no harm, away from bending areas.</li></ul>
<p>In Blender you usually draw it by hand: a new object with snapping to <em>Face Project</em> (Blender 4.x: Snap To ▸ Face Project), plus a <strong>Shrinkwrap</strong> modifier that keeps it stuck to the sculpt. For objects that do not deform, automatic tools are often enough: <strong>QuadriFlow Remesh</strong> makes quads, and <strong>Decimate</strong> removes edges until a target face count is reached.</p>

<h2>Baking: carrying the detail over in a texture</h2>
<p>The low-poly cannot hold the wrinkles as geometry, but it can hold them as a <strong>normal map</strong>: an image that tells the shader which way each pixel of the surface faces (chapter {{#materials}}). Since lighting depends on the normal (chapter 7), a flat face with the right normals looks almost like the real bumps, except at the silhouette.</p>
<p>Making that image is called <strong>baking</strong>. For every texel of the low-poly’s UV map, Blender:</p>
<ul><li>finds the matching point p on the low-poly, with its normal n;</li>
<li>starts a ray a little outside, at o = p + n·<em>extrusion</em>, and casts it back inwards along −n;</li>
<li>takes the first point where the ray hits the high-poly, reads the high-poly’s normal there, and writes it into the texel.</li></ul>
<p>The low-poly pushed out by the extrusion is called the <strong>cage</strong>. The cage must enclose all of the sculpt: anything outside it is never hit. But a cage that is too big catches neighbouring parts of the model and copies their detail to the wrong place. <strong>Max Ray Distance</strong> limits how far a ray may travel.</p>
<div data-w="bake"></div>
${box('try', 'en', `<ul><li>Set <b>Extrusion</b> to 0. Rays start on the low-poly and look inwards, but where the sculpt is above the low-poly they find nothing: red texels.</li>
<li>Raise it until the red disappears, then keep going to 0.6 or more: orange rays start so far out that they land on the ridge next door.</li>
<li>Sweep <b>Light direction</b> and compare the three shaded rows. With a good bake the low-poly row follows the high-poly row closely; without the map it only shows the big shape.</li></ul>`)}

<h2>Tangent space, and why normal maps are blue</h2>
<p>The same normal map must work on every face of the model, however each face is turned. So the map does not store world directions. It stores directions <em>relative to the surface</em>, in <strong>tangent space</strong>. Three vectors are defined at every point:</p>
<ul><li><strong>T</strong> (tangent): the direction in which U increases on the surface;</li>
<li><strong>B</strong> (bitangent): the direction in which V increases;</li>
<li><strong>N</strong>: the surface normal.</li></ul>
<p>A texel stores (x, y, z) in that frame, packed into colour as RGB = ½(x, y, z) + ½. A flat area points straight out, (0, 0, 1), which becomes (128, 128, 255): the typical light blue-violet. The shader unpacks and rotates it into the world, the same idea as the matrix columns of chapter 5:</p>
<p class="eq">n<sub>world</sub> = x·T + y·B + z·N</p>
<p>There is one catch. Programs disagree about which way is “up” in the image. In <strong>OpenGL</strong> convention (Blender, Unity, Godot, glTF) green means +V, up. In <strong>DirectX</strong> convention (Unreal Engine, 3ds Max, many older tools) green means down. Swap one for the other and every slope along V is reversed.</p>
<div data-w="tangent"></div>
${box('try', 'en', `<ul><li>Set <b>The map was baked for</b> to DirectX: the bump and dent are now lit from the wrong side in the up–down direction. The ridge along V uses only red and still looks fine.</li>
<li>Fix it with <b>Invert green</b>. In Blender’s nodes this is a Separate Color node, an Invert on G, and a Combine Color node.</li>
<li>Rotate the face with <b>World space</b> and then with <b>Tangent space</b>: only the tangent-space map keeps its lighting correct as the face turns.</li></ul>`)}
${box('blender', 'en', `<ul><li><b>Sculpt Mode</b>: <kbd>F</kbd> radius, <kbd>Shift</kbd>+<kbd>F</kbd> strength, <kbd>Ctrl</kbd> invert, <kbd>Shift</kbd> smooth, <kbd>X</kbd>/<kbd>Y</kbd>/<kbd>Z</kbd> symmetry in the header. <kbd>M</kbd> mask, <kbd>H</kbd> face sets.</li>
<li><b>Voxel Remesh</b>: <kbd>R</kbd> sets the voxel size in the viewport, <kbd>Ctrl</kbd>+<kbd>R</kbd> remeshes. <b>Dyntopo</b>: <kbd>Ctrl</kbd>+<kbd>D</kbd>, with Detail Size in the header. <b>Multires</b>: add the modifier and press <i>Subdivide</i>.</li>
<li><b>Retopology</b>: Snapping ▸ Face Project, Shrinkwrap modifier, and in the Overlays, Retopology (draws the new mesh on top of the sculpt).</li>
<li><b>Baking</b> (Cycles only): select the high-poly, then <kbd>Shift</kbd>-click the low-poly so it is active. In the low-poly’s material, add an Image Texture node with a new image (Non-Color) and keep it selected. Render Properties ▸ Bake ▸ Bake Type: Normal, tick <b>Selected to Active</b>, set Extrusion and Max Ray Distance, then Bake.</li>
<li>To use the result, connect the image (Non-Color) through a <b>Normal Map</b> node (Tangent Space, the right UV map) into the Normal input of the BSDF.</li></ul>`)}
${box('key', 'en', `<p>A sculpt brush moves every vertex within its radius by strength × falloff, along the normal for Draw. Detail needs vertex density: Multires adds levels while keeping the base mesh, Voxel Remesh rebuilds an even mesh, Dyntopo subdivides under the brush. A heavy sculpt is retopologised into a light, animatable mesh, and its detail is baked: rays from a cage around the low-poly find the high-poly and store its normal, in tangent space (n = x·T + y·B + z·N), as RGB. OpenGL maps (Blender) and DirectX maps differ by the sign of green.</p>`)}`,

    mn: `
<h2>Бийр бол олон оройд хэрэглэсэн falloff</h2>
<p>Edit Mode таны сонгосон цөөн оройг хөдөлгөнө. <strong>Sculpt Mode</strong> бийр гадаргууд хүрсэн газраар сонгогдсон мянга мянган оройг нэг дор хөдөлгөнө. Бийр бүр <em>dab</em> (зураасны дагуух нэг тамга) бүрт ижил гурван зүйл хийнэ:</p>
<ul><li>курсорын доорх цэгээс бийрийн <strong>радиус</strong> дотор байгаа оройг олох;</li>
<li>тус бүрт f(t) жин өгөх; энд t = 1 − d/радиус, f нь proportional editing-ийнхтэй ({{#editmode}}-р бүлэг) ижил төрлийн falloff муруй;</li>
<li>орой бүрийг жингээ бийрийн <strong>хүч</strong>ээр үржүүлсэн хэмжээгээр бийрийн шийдсэн чиглэлд хөдөлгөх.</li></ul>
<p>Энгийн <strong>Draw</strong> бийрийн хувьд тэр чиглэл нь оройн нормаль: p′ = p + n·хүч·f(t). <strong>Clay Strips</strong> оройг гадаргуугаас бага зэрэг дээрх хавтгай руу түлхэх тул жинхэнэ шавар туузан мэт хавтгай давхарга үүсгэнэ. <strong>Smooth</strong> орой бүрийг хөршүүдийнхээ дундаж руу шилжүүлнэ. <strong>Grab</strong> бийрийн доорх бүхнийг хулганатай хамт зөөнө. <kbd>Ctrl</kbd> дарвал чиглэл урвуу болж, <kbd>Shift</kbd> дарвал үргэлж Smooth болно.</p>
<div data-w="brush"></div>
${box('try', 'mn', `<ul><li><b>Draw</b>-оор, дараа нь <b>Clay Strips</b>-ээр хэдэн зураас татаарай: Draw дугуй хөөнгө, Clay Strips орой нь хавтгай нуруу үүсгэнэ.</li>
<li><b>Grab</b>-аар өндөр шовх татаж гарга. Орой тогтмол үед хажуугийн цөөн орой холдож ирмэг улаан болно. Тэр шовх дээр <b>Draw</b>-г турш: товгор хийх орой үлдээгүй.</li>
<li><b>Voxel Remesh</b> дар: шовх дахин жигд зайтай оройтой болно. Эсвэл <b>Dyntopo</b> руу шилжээд өөр шовх тат: бийр явах тусам доор нь шинэ орой гарна.</li></ul>`)}

<h2>Нарийн ширхэгт орой хэрэгтэй: Multires, Remesh, Dyntopo</h2>
<p>Баримлын үрчлээ доорх оройн зайнаас нарийн байж чадахгүй. Бийр оройн хооронд нарийн ширхэг нэмж чадахгүй тул барималд гол асуулт нь зөв газарт хангалттай орой яаж авах вэ. Blender гурван хариутай:</p>
<ul><li><strong>Multiresolution</strong> (модификатор): мешийг түвшин болгон хувааж, түвшин бүр доорхоосоо дөрөв дахин их талстай. Том хэлбэрийг доод түвшинд, үрчлээг дээд түвшинд барималж болох ба суурь меш, түүний UV, топологи хэвээр үлдэнэ. Суурь меш аль хэдийн сайн бол, жишээ нь ретопологийн дараа, хамгийн тохиромжтой.</li>
<li><strong>Voxel Remesh</strong> (<kbd>Ctrl</kbd>+<kbd>R</kbd>): мешийг жижиг шоонуудын (воксел, {{#volumes}}-р бүлэг) эзлэхүүн болгож, түүнээс шинэ, жигд зайтай гадаргуу бүтээнэ. Сунаалтыг нэг алхмаар засаж, давхацсан хэсгийг нийлүүлэх ч UV ба ирмэгийн гогцоог хаяна. Блоклох үе шатанд тохиромжтой.</li>
<li><strong>Dynamic Topology</strong> (Dyntopo): баримал хийх явцад бийрийн доорх <em>detail size</em>-аас урт ирмэгийг хувааж, маш богиныг нийлүүлнэ. Эвэр татаж, хаана ч нарийн ширхэг нэмж болох ч үр дүн нь гурвалжингаас бүрдсэн нягт меш.</li></ul>
<p>Баримал хэдэн сая талстай болох нь амархан. Хөдөлгөөнгүй рендерт зүгээр ч хөдөлгөх, задлах, тоглоомын хөдөлгүүрт явуулахад хэт хүнд. Ердийн гарц нь дараагийн хоёр алхам: ретопологи ба bake.</p>

<h2>Ретопологи: баримал дээр цэвэр меш</h2>
<p><strong>Ретопологи</strong> гэдэг нь баримлын гадаргууг дагасан ч загварт хэрэгтэй газраа цэвэр дөрвөлжин талстай шинэ, хөнгөн меш бүтээх. {{#editmode}}-р бүлгийнхтэй ижил зорилго, цэвэр меш, гэхдээ энд дууссан хэлбэр дээр зурна:</p>
<ul><li><strong>Ирмэгийн гогцоо загварын хөдөлгөөнийг дагана</strong>: нүд, амны эргэн тойрон, үе мөчний эргэн тойрон, булчингийн дагуух цагираг. Тэгвэл rig хийхэд ({{#rigdeep}}-р бүлэг) меш сайн нугарна.</li>
<li><strong>Нягт нь силуэт эсвэл хэв гажилтад хэрэгтэй газарт очно</strong>; хавтгай хэсэгт цөөн талс.</li>
<li><strong>Pole</strong> (3 эсвэл 5 ирмэгтэй орой) нугарах хэсгээс хол, хор хөнөөлгүй газар байрлана.</li></ul>
<p>Blender-т ихэвчлэн гараар зурна: <em>Face Project</em> рүү snap хийх шинэ объект (Blender 4.x: Snap To ▸ Face Project), мөн баримал дээр наалдуулж байлгах <strong>Shrinkwrap</strong> модификатор. Хэв гажилтгүй объектод автомат хэрэгсэл ихэвчлэн хангалттай: <strong>QuadriFlow Remesh</strong> дөрвөлжин үүсгэж, <strong>Decimate</strong> зорилтот талсын тоонд хүртэл ирмэг хасна.</p>

<h2>Bake: нарийн ширхэгийг текстурээр зөөх</h2>
<p>Low-poly үрчлээг геометр байдлаар барьж чадахгүй ч <strong>normal map</strong> байдлаар барьж чадна: гадаргуугийн пиксел бүр аль тийш харж байгааг шэйдерт хэлэх зураг ({{#materials}}-р бүлэг). Гэрэлтүүлэг нормальаас хамаардаг тул (7-р бүлэг) зөв нормальтай хавтгай талс силуэтээс бусад газар жинхэнэ товгортой бараг адил харагдана.</p>
<p>Тэр зургийг гаргахыг <strong>bake</strong> гэнэ. Low-poly-ийн UV map-ын текстел бүрт Blender:</p>
<ul><li>low-poly дээрх харгалзах p цэг ба түүний n нормалийг олно;</li>
<li>бага зэрэг гаднаас, o = p + n·<em>extrusion</em>-оос цацраг эхлүүлж −n дагуу дотогш буцаан шиднэ;</li>
<li>цацраг high-poly-д анх тусах цэгийг авч, тэнд high-poly-ийн нормалийг уншаад текстелд бичнэ.</li></ul>
<p>Extrusion-оор гадагш түлхсэн low-poly-г <strong>cage</strong> гэнэ. Cage баримлыг бүхэлд нь хүрээлэх ёстой: гадна үлдсэн зүйлд цацраг хэзээ ч тусахгүй. Гэхдээ хэт том cage загварын хөрш хэсгийг барьж, тэдний нарийн ширхэгийг буруу газар хуулна. <strong>Max Ray Distance</strong> цацраг хэр хол явж болохыг хязгаарлана.</p>
<div data-w="bake"></div>
${box('try', 'mn', `<ul><li><b>Extrusion</b>-ыг 0 болго. Цацраг low-poly дээрээс эхэлж дотогш харах ч баримал low-poly-оос дээр байгаа газарт юу ч олохгүй: улаан текстел.</li>
<li>Улаан алга болтол өсгөж, цааш нь 0.6 ба түүнээс дээш хүргэ: улбар шар цацраг хэтэрхий холоос эхэлж хажуугийн нуруунд бууна.</li>
<li><b>Гэрлийн чиглэл</b>-ийг гүйлгэж сүүдэрлэсэн гурван мөрийг харьцуул. Сайн bake-тэй үед low-poly мөр high-poly мөрийг ойрхон дагана; map-гүй бол зөвхөн том хэлбэрийг харуулна.</li></ul>`)}

<h2>Tangent огторгуй ба normal map яагаад цэнхэр вэ</h2>
<p>Нэг normal map загварын бүх талс дээр, талс бүр хэрхэн эргэснээс үл хамааран ажиллах ёстой. Тиймээс map ертөнцийн чиглэл хадгалахгүй. Чиглэлийг <em>гадаргуутай харьцангуй</em>, <strong>tangent огторгуйд</strong> хадгална. Цэг бүрт гурван вектор тодорхойлогдоно:</p>
<ul><li><strong>T</strong> (tangent): гадаргуу дээр U өсөх чиглэл;</li>
<li><strong>B</strong> (bitangent): V өсөх чиглэл;</li>
<li><strong>N</strong>: гадаргуугийн нормаль.</li></ul>
<p>Текстел тэр хүрээнд (x, y, z)-г RGB = ½(x, y, z) + ½ гэж өнгөнд багцалж хадгална. Хавтгай хэсэг шууд гадагш, (0, 0, 1) харах ба энэ нь (128, 128, 255) болно: ердийн цайвар хөх-ягаан. Шэйдер үүнийг задалж ертөнц рүү эргүүлнэ; 5-р бүлгийн матрицын баганатай ижил санаа:</p>
<p class="eq">n<sub>world</sub> = x·T + y·B + z·N</p>
<p>Нэг саад бий. Програмууд зурагт «дээш» аль тал вэ гэдэг дээр санал нийлдэггүй. <strong>OpenGL</strong> журамд (Blender, Unity, Godot, glTF) ногоон нь +V, дээш. <strong>DirectX</strong> журамд (Unreal Engine, 3ds Max, олон хуучин хэрэгсэл) ногоон нь доош. Нэгийг нөгөөгөөр солиход V дагуух налуу бүр урвуу болно.</p>
<div data-w="tangent"></div>
${box('try', 'mn', `<ul><li><b>Map-ыг юунд зориулж bake хийсэн</b>-ийг DirectX болго: товгор ба хотгор дээш-доош чиглэлд буруу талаас гэрэлтэнэ. V дагуух нуруу зөвхөн улаан ашигладаг тул зөв хэвээр.</li>
<li><b>Ногооныг урвуулах</b>-аар зас. Blender-ийн зангилаанд энэ нь Separate Color зангилаа, G дээр Invert, Combine Color зангилаа.</li>
<li>Талсыг <b>Ертөнцийн огторгуй</b>-д, дараа нь <b>Tangent огторгуй</b>-д эргүүл: зөвхөн tangent огторгуйн map талс эргэхэд гэрэлтүүлгээ зөв хадгална.</li></ul>`)}
${box('blender', 'mn', `<ul><li><b>Sculpt Mode</b>: <kbd>F</kbd> радиус, <kbd>Shift</kbd>+<kbd>F</kbd> хүч, <kbd>Ctrl</kbd> урвуулах, <kbd>Shift</kbd> smooth, толгой хэсэгт <kbd>X</kbd>/<kbd>Y</kbd>/<kbd>Z</kbd> тэгш хэм. <kbd>M</kbd> маск, <kbd>H</kbd> face set.</li>
<li><b>Voxel Remesh</b>: <kbd>R</kbd> viewport-д воксел хэмжээ тохируулж, <kbd>Ctrl</kbd>+<kbd>R</kbd> remesh хийнэ. <b>Dyntopo</b>: <kbd>Ctrl</kbd>+<kbd>D</kbd>, толгой хэсэгт Detail Size. <b>Multires</b>: модификатор нэмээд <i>Subdivide</i> дар.</li>
<li><b>Ретопологи</b>: Snapping ▸ Face Project, Shrinkwrap модификатор, Overlays-д Retopology (шинэ мешийг баримал дээр зурна).</li>
<li><b>Bake</b> (зөвхөн Cycles): high-poly-г сонгоод <kbd>Shift</kbd> дарж low-poly дээр дарж идэвхтэй болго. Low-poly-ийн материалд шинэ зурагтай (Non-Color) Image Texture зангилаа нэмж сонгосон хэвээр үлдээ. Render Properties ▸ Bake ▸ Bake Type: Normal, <b>Selected to Active</b>-г чагтлаад Extrusion, Max Ray Distance тохируулж Bake дар.</li>
<li>Үр дүнг ашиглахдаа зургийг (Non-Color) <b>Normal Map</b> зангилаагаар (Tangent Space, зөв UV map) BSDF-ийн Normal оролт руу холбо.</li></ul>`)}
${box('key', 'mn', `<p>Баримлын бийр радиус доторх орой бүрийг хүч × falloff-оор, Draw-ийн хувьд нормалийн дагуу хөдөлгөнө. Нарийн ширхэгт оройн нягт хэрэгтэй: Multires суурь мешийг хадгалан түвшин нэмж, Voxel Remesh жигд меш дахин бүтээж, Dyntopo бийрийн доор хуваана. Хүнд баримлыг хөнгөн, хөдөлгөж болох меш болгон ретопологи хийж, нарийн ширхэгийг bake хийнэ: low-poly-г хүрээлсэн cage-ээс гарсан цацраг high-poly-г олж түүний нормалийг tangent огторгуйд (n = x·T + y·B + z·N) RGB болгон хадгална. OpenGL map (Blender) ба DirectX map ногооны тэмдгээр ялгаатай.</p>`)}`,

    ja: `
<h2>ブラシは、たくさんの頂点にかけるフォールオフ</h2>
<p>編集モードは、選んだ少しの頂点を動かします。<strong>スカルプトモード</strong>は、ブラシが表面にふれた場所で選ばれる何千もの頂点を一度に動かします。どのブラシも、<em>ダブ</em>（ストロークに沿った1回のスタンプ）ごとに同じ3つのことをします：</p>
<ul><li>カーソルの下の点から、ブラシの<strong>半径</strong>内にある頂点を見つける。</li>
<li>それぞれに重み f(t) をつける。t = 1 − d/半径、f はプロポーショナル編集（第{{#editmode}}章）と同じ種類のフォールオフ曲線。</li>
<li>各頂点を、重み × ブラシの<strong>強さ</strong>だけ、ブラシが決める方向へ動かす。</li></ul>
<p>基本の <strong>Draw</strong> ブラシでは、その方向は頂点の法線です：p′ = p + n·強さ·f(t)。<strong>Clay Strips</strong> は表面の少し上の平面まで頂点を押すので、本物の粘土の帯のような平らな層を積みます。<strong>Smooth</strong> は各頂点をとなりの平均へ動かします。<strong>Grab</strong> はブラシの下のすべてをマウスといっしょに動かします。<kbd>Ctrl</kbd> を押すと向きが逆に、<kbd>Shift</kbd> を押すといつも Smooth になります。</p>
<div data-w="brush"></div>
${box('try', 'ja', `<ul><li><b>Draw</b> で何本かストロークを引き、次に <b>Clay Strips</b> で。Draw は丸いふくらみ、Clay Strips は上が平らな尾根を作ります。</li>
<li><b>Grab</b> で高いとげを引き出しましょう。頂点が固定だと、側面の少ない頂点が離れて辺が赤くなります。そのとげに <b>Draw</b> を使っても、凸を作る頂点が残っていません。</li>
<li><b>ボクセルリメッシュ</b>を押すと、とげに等間隔の頂点が戻ります。または<b>ダイナトポ</b>にして別のとげを引くと、ブラシが進むにつれて下に新しい頂点が現れます。</li></ul>`)}

<h2>細部には頂点がいる：マルチレゾ、リメッシュ、ダイナトポ</h2>
<p>スカルプトしたしわは、その下の頂点の間隔より細かくはなれません。ブラシは頂点と頂点の間に細部を足せないので、スカルプトの本当の問題は、必要な場所に十分な頂点をどう用意するかです。Blenderには3つの答えがあります：</p>
<ul><li><strong>マルチレゾリューション</strong>（モディファイアー）：メッシュをレベルに分割し、各レベルは下の4倍の面を持ちます。大きな形は低いレベルで、しわは高いレベルでスカルプトでき、元のメッシュとそのUV、トポロジーはそのまま残ります。リトポロジーの後など、元のメッシュがすでに良いときに最適。</li>
<li><strong>ボクセルリメッシュ</strong>（<kbd>Ctrl</kbd>+<kbd>R</kbd>）：メッシュを小さな立方体（ボクセル、第{{#volumes}}章）の体積に変え、そこから等間隔の新しい表面を作ります。伸びを一度で直し、重なった部分をつなげますが、UVとエッジループは捨てられます。ブロッキングの段階に最適。</li>
<li><strong>ダイナミックトポロジー</strong>（ダイナトポ）：スカルプト中、ブラシの下で<em>ディテールサイズ</em>より長い辺を分割し、短すぎる辺をまとめます。角を引き出したり、どこにでも細部を足したりできますが、結果は三角形の密なメッシュです。</li></ul>
<p>スカルプトは数百万面にすぐ達します。静止画のレンダーなら問題ありませんが、アニメーション、UV展開、ゲームエンジンへの書き出しには重すぎます。ふつうの出口は次の2つの工程、リトポロジーとベイクです。</p>

<h2>リトポロジー：スカルプトの上にきれいなメッシュを</h2>
<p><strong>リトポロジー</strong>は、スカルプトの表面に沿いながら、モデルに必要な場所にきれいな四角形が並ぶ、新しい軽いメッシュを作ることです。第{{#editmode}}章と同じ「きれいなメッシュ」が目標ですが、ここでは完成した形の上に描きます：</p>
<ul><li><strong>エッジループはモデルの動きに沿わせる</strong>：目や口のまわり、関節のまわり、筋肉に沿った輪。そうするとリグ（第{{#rigdeep}}章）でよく曲がります。</li>
<li><strong>密度はシルエットや変形に必要な所へ</strong>。平らな所は面を少なく。</li>
<li><strong>ポール</strong>（辺が3本か5本の頂点）は、曲がる場所から離れた害のない所に置く。</li></ul>
<p>Blenderではふつう手で描きます。<em>面に投影</em>へスナップする新しいオブジェクト（Blender 4.x：スナップ先 ▸ 面に投影）と、スカルプトにはりつけておく<strong>シュリンクラップ</strong>モディファイアーを使います。変形しないオブジェクトなら自動の道具で足りることも多いです。<strong>QuadriFlow リメッシュ</strong>は四角形を作り、<strong>デシメート</strong>は目標の面数まで辺を減らします。</p>

<h2>ベイク：細部をテクスチャに乗せて運ぶ</h2>
<p>ローポリはしわを形として持てませんが、<strong>ノーマルマップ</strong>としてなら持てます。表面の各ピクセルがどちらを向いているかをシェーダーに伝える画像です（第{{#materials}}章）。ライティングは法線で決まる（第7章）ので、正しい法線を持つ平らな面は、シルエット以外では本物の凸凹とほぼ同じに見えます。</p>
<p>その画像を作ることを<strong>ベイク</strong>と呼びます。ローポリのUVマップのテクセルごとに、Blenderは：</p>
<ul><li>ローポリの上の対応する点 p と、その法線 n を求める。</li>
<li>少し外側の o = p + n·<em>押し出し</em> からレイを出し、−n に沿って内側へ戻す。</li>
<li>レイが最初にハイポリに当たった点で、ハイポリの法線を読み、テクセルに書く。</li></ul>
<p>押し出しで外へ広げたローポリを<strong>ケージ</strong>と呼びます。ケージはスカルプト全体を包まなければなりません。外に出た部分には決してレイが当たらないからです。しかしケージが大きすぎると、モデルのとなりの部分を拾い、その細部をまちがった場所に写してしまいます。<strong>最大レイ距離</strong>は、レイが進める距離を制限します。</p>
<div data-w="bake"></div>
${box('try', 'ja', `<ul><li><b>押し出し</b>を0に。レイはローポリの上から内側を見ますが、スカルプトがローポリより上にある所では何も見つかりません：赤いテクセル。</li>
<li>赤が消えるまで上げ、さらに0.6以上まで上げると、オレンジのレイが遠くから出発して、となりの尾根に当たります。</li>
<li><b>ライトの向き</b>を動かして、陰影の3つの列を比べましょう。うまくベイクできていれば、ローポリの列はハイポリの列によく似ます。マップがなければ大きな形しか出ません。</li></ul>`)}

<h2>接空間と、ノーマルマップが青い理由</h2>
<p>1枚のノーマルマップが、モデルのどの面にも、その面がどう向いていても使えなければなりません。だからマップはワールドの向きを保存しません。<em>表面に対する</em>向き、つまり<strong>接空間</strong>での向きを保存します。各点で3つのベクトルを決めます：</p>
<ul><li><strong>T</strong>（タンジェント）：表面の上で U が増える向き。</li>
<li><strong>B</strong>（バイタンジェント）：V が増える向き。</li>
<li><strong>N</strong>：表面の法線。</li></ul>
<p>テクセルはその枠での (x, y, z) を RGB = ½(x, y, z) + ½ として色に詰めて保存します。平らな所はまっすぐ外 (0, 0, 1) を向き、(128, 128, 255)、おなじみの明るい青紫になります。シェーダーはそれをほどいてワールドへ回します。第5章の行列の列と同じ考え方です：</p>
<p class="eq">n<sub>world</sub> = x·T + y·B + z·N</p>
<p>ひとつ落とし穴があります。画像のどちらが「上」かで、ソフトの意見が分かれるのです。<strong>OpenGL</strong> 方式（Blender、Unity、Godot、glTF）では緑は +V、上。<strong>DirectX</strong> 方式（Unreal Engine、3ds Max、多くの古い道具）では緑は下。取りちがえると、V方向の傾きがすべて逆になります。</p>
<div data-w="tangent"></div>
${box('try', 'ja', `<ul><li><b>マップのベイク先</b>を DirectX に：凸と凹が、上下の方向でまちがった側から照らされます。V方向の尾根は赤しか使わないので正しいまま。</li>
<li><b>緑を反転</b>で直ります。Blenderのノードでは、カラー分離ノード、G に反転、カラー合成ノード。</li>
<li><b>ワールド空間</b>で面を回し、次に<b>接空間</b>で回してみましょう。面が回っても陰影が正しいのは接空間のマップだけです。</li></ul>`)}
${box('blender', 'ja', `<ul><li><b>スカルプトモード</b>：<kbd>F</kbd> 半径、<kbd>Shift</kbd>+<kbd>F</kbd> 強さ、<kbd>Ctrl</kbd> 反転、<kbd>Shift</kbd> スムーズ、ヘッダーの <kbd>X</kbd>/<kbd>Y</kbd>/<kbd>Z</kbd> で対称。<kbd>M</kbd> マスク、<kbd>H</kbd> 面セット。</li>
<li><b>ボクセルリメッシュ</b>：<kbd>R</kbd> でビューポート上でボクセルサイズを決め、<kbd>Ctrl</kbd>+<kbd>R</kbd> でリメッシュ。<b>ダイナトポ</b>：<kbd>Ctrl</kbd>+<kbd>D</kbd>、ヘッダーにディテールサイズ。<b>マルチレゾ</b>：モディファイアーを追加して<i>細分化</i>。</li>
<li><b>リトポロジー</b>：スナップ ▸ 面に投影、シュリンクラップモディファイアー、オーバーレイの「リトポロジー」（新しいメッシュをスカルプトの手前に描く）。</li>
<li><b>ベイク</b>（Cyclesのみ）：ハイポリを選び、<kbd>Shift</kbd>+クリックでローポリをアクティブに。ローポリのマテリアルに、新しい画像（Non-Color）の画像テクスチャノードを追加し、選んだままにする。レンダープロパティ ▸ ベイク ▸ ベイクタイプ：ノーマル、<b>選択 → アクティブ</b>にチェック、押し出しと最大レイ距離を決めて「ベイク」。</li>
<li>結果を使うには、画像（Non-Color）を<b>ノーマルマップ</b>ノード（接空間、正しいUVマップ）経由で BSDF の法線入力へつなぐ。</li></ul>`)}
${box('key', 'ja', `<p>スカルプトのブラシは、半径内の各頂点を 強さ × フォールオフ だけ動かす（Draw なら法線方向）。細部には頂点の密度が必要：マルチレゾは元のメッシュを保ったままレベルを足し、ボクセルリメッシュは均一なメッシュを作り直し、ダイナトポはブラシの下で分割する。重いスカルプトはリトポロジーで軽く動かせるメッシュにし、細部はベイクする。ローポリを包むケージからのレイがハイポリを見つけ、その法線を接空間（n = x·T + y·B + z·N）でRGBとして保存する。OpenGLのマップ（Blender）とDirectXのマップは緑の符号がちがう。</p>`)}`,
  };

  APP.chapter({
    id: 'sculpt',
    num: 17,
    part: 2,
    title: { en: 'Sculpt, retopology & baking', mn: 'Баримал, ретопологи ба bake', ja: 'スカルプト、リトポロジー、ベイク' },
    lead: {
      en: 'How a sculpt brush moves thousands of vertices, why detail needs Multires, Remesh or Dyntopo, how a light mesh is drawn over a heavy sculpt, and how baking carries the detail over as a normal map.',
      mn: 'Баримлын бийр мянга мянган оройг хэрхэн хөдөлгөдөг, нарийн ширхэгт яагаад Multires, Remesh эсвэл Dyntopo хэрэгтэй, хүнд баримал дээр хөнгөн мешийг хэрхэн зурдаг, bake нарийн ширхэгийг normal map болгон хэрхэн зөөдөг вэ.',
      ja: 'スカルプトのブラシが何千もの頂点をどう動かすか、細部になぜマルチレゾ・リメッシュ・ダイナトポが必要か、重いスカルプトの上に軽いメッシュをどう描くか、ベイクが細部をノーマルマップとしてどう運ぶか。',
    },
    blurb: { en: 'Brush falloff, Multires vs Remesh vs Dyntopo, retopology, cage & rays, tangent space, OpenGL vs DirectX.', mn: 'Бийрийн falloff, Multires/Remesh/Dyntopo, ретопологи, cage ба цацраг, tangent огторгуй, OpenGL ба DirectX.', ja: 'ブラシのフォールオフ・マルチレゾ／リメッシュ／ダイナトポ・リトポロジー・ケージとレイ・接空間・OpenGLとDirectX。' },
    body,
    widgets: { brush, bake, tangent },
  });
})();
