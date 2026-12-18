(function () {
  const { UI, L, box } = APP;
  const C = UI.C;

  const house = () => {
    const m = Mesh.merge(Mesh.box(0, 0, 0.5, 0.5, 0.5, 0.5), {
      v: [[-0.62, -0.62, 1], [0.62, -0.62, 1], [0.62, 0.62, 1], [-0.62, 0.62, 1], [0, 0, 1.65]],
      f: [[0, 3, 2, 1], [0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4]],
    });
    m.name = 'House';
    return m;
  };

  // ------------------------------------------------------------------ widget: Location / Rotation / Scale → 4×4 matrix
  function trs(el) {
    const w = UI.frame(el, { aspect: 1.15, hint: { en: 'drag to orbit', mn: 'чирж эргүүлнэ', ja: 'ドラッグで回転' } });
    const view = new View3D(w.canvas, { g: w.g, dist: 8, yaw: -0.9, pitch: 0.45, target: [0.8, 0.6, 0.6] });
    const mesh = house();
    const loc = [1.5, 1, 0], rot = 30 * DEG, scl = [1, 1, 1];
    let rz = rot;
    const grp = (t) => w.controls.append(UI.h('div', { class: 'ro-h' }, L(t)));
    grp({ en: 'Location', mn: 'Байрлал (Location)', ja: '位置 (Location)' });
    [0, 1, 2].forEach((k) => UI.slider(w.controls, { label: `<b class="${'xyz'[k]}">${'XYZ'[k]}</b>`, min: -3, max: 3, step: 0.1, value: loc[k], digits: 1, unit: ' m', color: [C.x, C.y, C.z][k], onInput: (v) => (loc[k] = v) }));
    grp({ en: 'Rotation', mn: 'Эргэлт (Rotation)', ja: '回転 (Rotation)' });
    UI.slider(w.controls, { label: '<b class="z">Z</b>', min: -180, max: 180, step: 1, value: 30, digits: 0, unit: '°', color: C.z, onInput: (v) => (rz = v * DEG) });
    grp({ en: 'Scale', mn: 'Масштаб (Scale)', ja: 'スケール (Scale)' });
    [0, 1, 2].forEach((k) => UI.slider(w.controls, { label: `<b class="${'xyz'[k]}">${'XYZ'[k]}</b>`, min: -1.5, max: 2.5, step: 0.05, value: 1, digits: 2, color: [C.x, C.y, C.z][k], onInput: (v) => (scl[k] = v) }));

    APP.anim(el, (t, dt) => {
      view.update(dt);
      view.begin();
      view.grid(4);
      const M = M4.chain(M4.translate(...loc), M4.rotZ(rz), M4.scale(...scl));
      view.wire(mesh, { color: 'rgba(255,255,255,0.22)', width: 1, dash: [3, 4] });
      view.zmesh([{ mesh, M, cull: false, color: (i) => (i < 6 ? '#d8c6a2' : '#c4544f') }]);
      const o = [M[3], M[7], M[11]];
      [0, 1, 2].forEach((k) => {
        const tip = V3.add(o, [M[k], M[4 + k], M[8 + k]]);
        view.arrow(o, tip, [C.x, C.y, C.z][k], 3);
      });
      view.line([0, 0, 0], o, 'rgba(255,166,77,.6)', 1.5, [5, 4]);
      view.dot(o, 5, C.accent, '#000');
      const tipL = [0, 0, 1.65], tipW = M4.point(M, tipL);
      view.dot(tipW, 5, C.yellow, '#000');
      view.label(tipW, L({ en: 'roof tip', mn: 'дээврийн орой', ja: '屋根の先' }), C.yellow);

      const cell = (r, c) => (r === 3 ? 'dim' : c === 3 ? 'ct' : 'c' + 'xyz'[c]);
      const res = M4.mulVec(M, [...tipL, 1]);
      const det = scl[0] * scl[1] * scl[2];
      w.readout.innerHTML = `<div class="ro-h">${L({ en: 'Model matrix', mn: 'Загварын матриц', ja: 'モデル行列' })} M = T · R · S</div>
      ${UI.mat(M4.rows(M), { cell })}
      <div class="ro-h">${L({ en: 'Transform the roof tip (w = 1)', mn: 'Дээврийн оройг хувиргах (w = 1)', ja: '屋根の先を変換（w = 1）' })}</div>
      <div style="display:flex;align-items:center;flex-wrap:wrap">M × ${UI.vec([0, 0, 1.65, 1], { cell: (r) => (r === 3 ? 'ct' : '') })} = ${UI.vec(res, { cell: (r) => (r === 3 ? 'ct' : '') })}</div>
      <div class="calc">x' = ${UI.f(M[0])}·0 + ${UI.f(M[1])}·0 + ${UI.f(M[2])}·1.65 + <span class="acc">${UI.f(M[3])}·1</span> = <b>${UI.f(res[0])}</b></div>
      ${det < 0 ? `<p style="color:#ff9090;font-size:12.5px;margin:6px 0 0">${L({ en: 'Negative scale: the object is mirrored and its faces are now inside out (darker shading).', mn: 'Сөрөг масштаб: объект толин тусгал болж, талсууд нь дотогшоо эргэсэн (бараан сүүдэр).', ja: 'マイナスのスケール：物体が鏡像になり、面が裏返っています（暗い陰影）。' })}</p>` : ''}`;
    });
  }

  // ------------------------------------------------------------------ widget: order matters (2D)
  function orderDemo(el) {
    const w = UI.frame(el, { aspect: 2.1, side: false });
    const g = w.g;
    let p = 0, play = true;
    const ps = UI.slider(w.controls, { label: { en: 'Progress (step 1 → step 2)', mn: 'Явц (1-р алхам → 2-р алхам)', ja: '進み具合（ステップ1 → ステップ2）' }, min: 0, max: 2, step: 0.01, value: 0, onInput: (v) => ((p = v), (play = false), (pt.checked = false)) });
    const pt = UI.toggle(w.controls, { label: { en: 'Play', mn: 'Тоглуулах', ja: '再生' }, value: true, onChange: (v) => (play = v) }).el.querySelector('input');
    const F = [[0, 0], [0.3, 0], [0.3, 0.6], [0.7, 0.6], [0.7, 0.85], [0.3, 0.85], [0.3, 1.15], [0.9, 1.15], [0.9, 1.4], [0, 1.4]];
    const TH = Math.PI / 2, TX = 2.4;
    const R2 = (a) => [Math.cos(a), -Math.sin(a), Math.sin(a), Math.cos(a)];
    const ap = (m, t, q) => [m[0] * q[0] + m[1] * q[1] + t[0], m[2] * q[0] + m[3] * q[1] + t[1]];
    // returns {rot matrix, translation} for each order at progress p
    const TR = (pp) => {
      if (pp <= 1) return { m: R2(TH * pp), t: [0, 0] }; // rotate first
      return { m: R2(TH), t: [TX * (pp - 1), 0] }; // then move
    };
    const RT = (pp) => {
      if (pp <= 1) return { m: R2(0), t: [TX * pp, 0] }; // move first
      const a = TH * (pp - 1);
      const m = R2(a);
      return { m, t: [m[0] * TX, m[2] * TX] }; // then rotate around the ORIGIN (moves the translation too)
    };
    let tt = 0;
    APP.anim(el, (time, dt) => {
      if (play) {
        tt = (tt + dt * 0.45) % 2.8;
        p = Math.min(2, tt);
        ps.set(p);
      }
      g.begin(C.bg);
      const ctx = g.ctx;
      const half = g.w / 2;
      [[0, TR, { en: '① Rotate 90° → ② Move 2.4', mn: '① 90° эргүүлэх → ② 2.4 зөөх', ja: '① 90°回転 → ② 2.4移動' }, 'M = T · R'], [half, RT, { en: '① Move 2.4 → ② Rotate 90°', mn: '① 2.4 зөөх → ② 90° эргүүлэх', ja: '① 2.4移動 → ② 90°回転' }, 'M = R · T']].forEach(([x0, fn, title, formula], k) => {
        const s = Math.min(half / 5.2, g.h / 4.6), ox = x0 + half * 0.3, oy = g.h * 0.78;
        const P = (q) => [ox + q[0] * s, oy - q[1] * s];
        ctx.save();
        ctx.beginPath();
        ctx.rect(x0, 0, half, g.h);
        ctx.clip();
        for (let i = -6; i <= 8; i++) {
          UI.draw.line(ctx, ox + i * s, 0, ox + i * s, g.h, C.grid);
          UI.draw.line(ctx, x0, oy - i * s, x0 + half, oy - i * s, C.grid);
        }
        UI.draw.line(ctx, x0, oy, x0 + half, oy, 'rgba(255,79,106,.5)');
        UI.draw.line(ctx, ox, 0, ox, g.h, 'rgba(139,220,42,.5)');
        UI.draw.dot(ctx, ox, oy, 4, '#fff');
        UI.draw.text(ctx, L({ en: 'origin (0,0)', mn: 'эх цэг (0,0)', ja: '原点 (0,0)' }), ox - 6, oy + 13, C.dim, { size: 11, align: 'right' });
        const poly = (tr, fill, stroke) => {
          ctx.beginPath();
          F.forEach((q, i) => {
            const r = P(ap(tr.m, tr.t, q));
            i ? ctx.lineTo(...r) : ctx.moveTo(...r);
          });
          ctx.closePath();
          if (fill) {
            ctx.fillStyle = fill;
            ctx.fill();
          }
          ctx.strokeStyle = stroke;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        };
        poly({ m: R2(0), t: [0, 0] }, null, 'rgba(255,255,255,.3)');
        // trail of the shape's own origin
        ctx.strokeStyle = 'rgba(255,224,102,.7)';
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        for (let i = 0; i <= 60; i++) {
          const tr = fn((i / 60) * p);
          const r = P(tr.t);
          i ? ctx.lineTo(...r) : ctx.moveTo(...r);
        }
        ctx.stroke();
        ctx.setLineDash([]);
        const cur = fn(p);
        poly(cur, k ? 'rgba(79,227,227,.35)' : 'rgba(255,122,217,.35)', k ? C.cyan : C.pink);
        const oo = P(cur.t);
        UI.draw.dot(ctx, oo[0], oo[1], 5, C.accent, '#000');
        ctx.restore();
        UI.draw.text(ctx, L(title), x0 + 12, 16, k ? C.cyan : C.pink, { size: 13, weight: 700 });
        UI.draw.text(ctx, formula, x0 + 12, 36, C.dim, { size: 12, font: 'mono' });
      });
      UI.draw.line(ctx, half, 0, half, g.h, '#3a3f48', 2);
    });
  }

  // ------------------------------------------------------------------ widget: parenting chain
  function parenting(el) {
    const w = UI.frame(el, { aspect: 1.25 });
    const g = w.g;
    let a = 20 * DEG, b = 60 * DEG, play = false;
    const sa = UI.slider(w.controls, { label: { en: '☀ Sun rotation (parent)', mn: '☀ Нарны эргэлт (эцэг)', ja: '☀ 太陽の回転（親）' }, min: -180, max: 180, step: 1, value: 20, digits: 0, unit: '°', color: C.yellow, onInput: (v) => (a = v * DEG) });
    const sb = UI.slider(w.controls, { label: { en: '🌍 Earth rotation (child of Sun)', mn: '🌍 Дэлхийн эргэлт (Нарны хүүхэд)', ja: '🌍 地球の回転（太陽の子）' }, min: -180, max: 180, step: 1, value: 60, digits: 0, unit: '°', color: C.z, onInput: (v) => (b = v * DEG) });
    UI.toggle(w.controls, { label: { en: 'Play', mn: 'Тоглуулах', ja: '再生' }, onChange: (v) => (play = v) });
    const wrap = (x) => ((((x + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
    APP.anim(el, (t, dt) => {
      if (play) {
        a = wrap(a + dt * 0.4);
        b = wrap(b + dt * 1.6);
        sa.set(Math.round((a * 180) / Math.PI));
        sb.set(Math.round((b * 180) / Math.PI));
      }
      g.begin(C.bg);
      const ctx = g.ctx, s = Math.min(g.w, g.h) / 10, ox = g.w / 2, oy = g.h / 2;
      const P = (q) => [ox + q[0] * s, oy - q[1] * s];
      const Sun = M4.rotZ(a);
      const EarthLocal = M4.mul(M4.translate(3, 0, 0), M4.rotZ(b));
      const MoonLocal = M4.translate(1.1, 0, 0);
      const Earth = M4.mul(Sun, EarthLocal);
      const Moon = M4.mul(Earth, MoonLocal);
      const pos = (M) => [M[3], M[7]];
      const axes = (M, len) => {
        const o = P(pos(M));
        const xa = P([M[3] + M[0] * len, M[7] + M[4] * len]);
        const ya = P([M[3] + M[1] * len, M[7] + M[5] * len]);
        UI.draw.arrow(ctx, o[0], o[1], xa[0], xa[1], C.x, 2, 7);
        UI.draw.arrow(ctx, o[0], o[1], ya[0], ya[1], C.y, 2, 7);
      };
      ctx.strokeStyle = 'rgba(255,255,255,.12)';
      ctx.beginPath();
      ctx.arc(ox, oy, 3 * s, 0, Math.PI * 2);
      ctx.stroke();
      const e = P(pos(Earth));
      ctx.beginPath();
      ctx.arc(e[0], e[1], 1.1 * s, 0, Math.PI * 2);
      ctx.stroke();
      UI.draw.line(ctx, ox, oy, e[0], e[1], 'rgba(255,224,102,.35)', 1, [4, 4]);
      const m = P(pos(Moon));
      UI.draw.line(ctx, e[0], e[1], m[0], m[1], 'rgba(61,155,255,.45)', 1, [4, 4]);
      UI.draw.dot(ctx, ox, oy, s * 0.55, '#ffcf4d');
      axes(Sun, 1.3);
      UI.draw.dot(ctx, e[0], e[1], s * 0.3, '#3d9bff');
      axes(Earth, 0.75);
      UI.draw.dot(ctx, m[0], m[1], s * 0.15, '#cfd6df');
      UI.draw.text(ctx, L({ en: 'Sun', mn: 'Нар', ja: '太陽' }), ox + s * 0.6, oy + s * 0.6, C.yellow, { size: 12 });
      UI.draw.text(ctx, L({ en: 'Earth', mn: 'Дэлхий', ja: '地球' }), e[0] + s * 0.35, e[1] + s * 0.35, C.z, { size: 12 });
      UI.draw.text(ctx, L({ en: 'Moon', mn: 'Сар', ja: '月' }), m[0] + 8, m[1] - 10, '#cfd6df', { size: 12 });
      const m3 = (M) => [[M[0], M[1], M[3]], [M[4], M[5], M[7]], [0, 0, 1]];
      const cell = (r, c) => (r === 2 ? 'dim' : c === 2 ? 'ct' : '');
      w.readout.innerHTML = `<div class="ro-h">${L({ en: 'Moon world matrix (2D, so 3×3)', mn: 'Сарны ертөнцийн матриц (2D тул 3×3)', ja: '月のワールド行列（2Dなので3×3）' })}</div>
      <div class="calc">M<sub>moon</sub> = M<sub>sun</sub> · M<sub>earth</sub> · M<sub>moon local</sub></div>
      <div style="display:flex;flex-wrap:wrap;align-items:center;font-size:13px">${UI.mat(m3(Sun), { cell, digits: 2 })}·${UI.mat(m3(EarthLocal), { cell, digits: 2 })}·${UI.mat(m3(MoonLocal), { cell, digits: 1 })}</div>
      <div style="display:flex;align-items:center">= ${UI.mat(m3(Moon), { cell })}</div>
      <div class="calc">${L({ en: 'Moon position', mn: 'Сарны байрлал', ja: '月の位置' })} = (<b>${UI.f(Moon[3])}</b>, <b>${UI.f(Moon[7])}</b>)</div>
      <p style="font-size:12.5px;color:var(--dim);margin:6px 0 0">${L({ en: 'The moon never changes its own (local) matrix. It moves only because its parents move.', mn: 'Сар өөрийн (локал) матрицаа хэзээ ч өөрчилдөггүй. Эцэг эх нь хөдлөх учраас л хөдөлдөг.', ja: '月は自分の（ローカル）行列を一度も変えていません。親が動くから動くのです。' })}</p>`;
    });
  }

  // ------------------------------------------------------------------ text
  const tEq = `<div class="eq">${UI.mat([['1', '0', '0', '<span class="acc">t<sub>x</sub></span>'], ['0', '1', '0', '<span class="acc">t<sub>y</sub></span>'], ['0', '0', '1', '<span class="acc">t<sub>z</sub></span>'], ['0', '0', '0', '1']])} ${UI.vec(['x', 'y', 'z', '<span class="acc">1</span>'])} = ${UI.vec(['x + t<sub>x</sub>', 'y + t<sub>y</sub>', 'z + t<sub>z</sub>', '1'])}</div>`;
  const colEq = `<div class="eq">${UI.mat([['X<sub>x</sub>', 'Y<sub>x</sub>', 'Z<sub>x</sub>', 'T<sub>x</sub>'], ['X<sub>y</sub>', 'Y<sub>y</sub>', 'Z<sub>y</sub>', 'T<sub>y</sub>'], ['X<sub>z</sub>', 'Y<sub>z</sub>', 'Z<sub>z</sub>', 'T<sub>z</sub>'], ['0', '0', '0', '1']], { cell: (r, c) => (r === 3 ? 'dim' : c === 3 ? 'ct' : 'c' + 'xyz'[c]) })}</div>`;

  const body = {
    en: `
<h2>Three kinds of change</h2>
<p>Every object in Blender has three groups of numbers in the sidebar: <b>Location</b>, <b>Rotation</b> and <b>Scale</b>. Together they're called the object's <strong>transform</strong>. Each one is a simple operation done to every vertex:</p>
<ul><li><b>Scale</b>: multiply each coordinate, <span class="m">(x·s<sub>x</sub>, y·s<sub>y</sub>, z·s<sub>z</sub>)</span></li>
<li><b>Rotate</b>: the sine/cosine formula from chapter 4</li>
<li><b>Translate</b> (move): add a vector, <span class="m">(x + t<sub>x</sub>, y + t<sub>y</sub>, z + t<sub>z</sub>)</span></li></ul>
<p>Scale and rotation can both be written as matrices. If moving could be a matrix too, we could squeeze all three into <em>one</em> matrix and apply it to millions of vertices in one go. But there's a problem…</p>

<h2>The trick: a fourth number</h2>
<p>A 3×3 matrix can never move anything: multiply it by the origin (0, 0, 0) and you always get (0, 0, 0). The trick every 3D program uses is to give each point a fourth number, <span class="m">w = 1</span>, and use 4×4 matrices. The extra column holds the movement, and because it is multiplied by w = 1, it simply gets added:</p>
${tEq}
<p>These are called <strong>homogeneous coordinates</strong>. Here is the elegant part: a <em>direction</em> gets <span class="m">w = 0</span>, so the movement column is multiplied by zero and ignored. A face's normal turns with the object but never gets “moved”. That is exactly the difference between points and vectors from chapter 1.</p>
<div data-w="trs"></div>
${box('try', 'en', `<ul><li>Move the <b>Location</b> sliders: only the last column (orange) of the matrix changes.</li>
<li>Rotation and Scale change only the upper-left 3×3 block. The coloured arrows on the house are the first three columns: the house's own axes, stretched by the scale.</li>
<li>Set Scale X to a negative number. The house is mirrored, and the shading turns darker because its faces are now inside out.</li></ul>`)}

<h2>Reading a 4×4 matrix</h2>
<p>Just like in chapter 4, the columns tell the whole story:</p>
${colEq}
<ul><li><b class="x">Column 1</b>: where the object's own X axis points, and how long it is (= Scale X)</li>
<li><b class="y">Column 2</b>: the object's Y axis. <b class="z">Column 3</b>: its Z axis</li>
<li><b class="acc">Column 4</b>: where the object's origin is (= Location)</li>
<li>Bottom row: 0 0 0 1 (the camera projection in chapter 6 is the only matrix that uses this row)</li></ul>
<p>Blender builds this <strong>model matrix</strong> (also called the <em>world matrix</em>) from your Location, Rotation and Scale as <span class="m">M = T · R · S</span>. Read it from right to left: first scale, then rotate, then move.</p>

<h2>Order matters</h2>
<div data-w="orderDemo"></div>
<p>Multiplying matrices is <em>not</em> like multiplying ordinary numbers: <span class="m">A·B</span> is usually different from <span class="m">B·A</span>. A rotation always turns around the <strong>origin</strong> (0, 0). If the object has already been moved away from the origin, rotating swings it around in a big arc, like a hammer thrower. That is why Blender uses scale → rotate → move, so that every object spins in place around its own origin.</p>
${box('try', 'en', `<p>Watch both animations. Same two steps, opposite order, completely different result. Left: the F turns in place, then slides. Right: the F slides away, then orbits around the origin.</p>`)}

<h2>Parenting: matrices in a chain</h2>
<p>When you make object B a child of object A, B's transform is measured in A's space. B's final (world) matrix is just a product:</p>
<div class="eq"><i>M</i><sub>world</sub>(B) = <i>M</i><sub>world</sub>(A) · <i>M</i><sub>local</sub>(B)</div>
<p>A moon belongs to a planet, which belongs to a sun. A hand belongs to a forearm, which belongs to an upper arm, which belongs to a body. Every frame, the computer multiplies down the chain. Animation skeletons (chapter {{#animation}}) work exactly like this.</p>
<div data-w="parenting"></div>
${box('blender', 'en', `<ul>
<li><kbd>G</kbd>, <kbd>R</kbd>, <kbd>S</kbd>: move (grab), rotate, scale. Add an axis letter and a number: <kbd>S</kbd> <kbd>Z</kbd> <kbd>2</kbd> <kbd>Enter</kbd> doubles the height.</li>
<li>The small orange dot is the object's <b>origin</b>, column 4 of its matrix. Rotating and scaling happen around it. Move it with <b>Object ▸ Set Origin</b>. The <b>Transform Pivot Point</b> menu in the viewport header lets you rotate around the 3D cursor or other centers instead.</li>
<li><kbd>Ctrl</kbd>+<kbd>A</kbd> ▸ <b>Scale</b> “applies” the scale: Blender multiplies it into the vertex coordinates and resets Scale to 1. Do this before using Bevel, Solidify, physics and similar tools, or they will behave stretched.</li>
<li><kbd>Ctrl</kbd>+<kbd>P</kbd> parents the selected objects to the active (last selected) one. <kbd>Alt</kbd>+<kbd>P</kbd> clears the parent.</li>
<li>Negative scale mirrors an object but also turns its faces inside out. Afterwards, apply the scale and recalculate normals (<kbd>Shift</kbd>+<kbd>N</kbd> in Edit Mode).</li>
<li>The <b>Transform Orientation</b> menu (Global, Local, Normal…) decides whether <kbd>G</kbd> <kbd>X</kbd> moves along the world X axis or the object's own X axis, which is the red column of its matrix. Pressing <kbd>X</kbd> twice switches to the local axis.</li></ul>`)}
${box('key', 'en', `<p>One 4×4 matrix holds scale + rotation + location. Its columns are the object's axes and origin. Combining transforms means multiplying matrices (read right to left), and the order matters.</p>`)}`,

    mn: `
<h2>Гурван төрлийн өөрчлөлт</h2>
<p>Blender-ийн объект бүр хажуугийн самбартаа гурван бүлэг тоотой: <b>Location</b> (байрлал), <b>Rotation</b> (эргэлт), <b>Scale</b> (масштаб). Тэднийг хамтад нь объектын <strong>хувиргалт</strong> (transform) гэнэ. Тус бүр нь орой бүр дээр хийгддэг энгийн үйлдэл:</p>
<ul><li><b>Масштаб</b>: координат бүрийг үржүүлнэ, <span class="m">(x·s<sub>x</sub>, y·s<sub>y</sub>, z·s<sub>z</sub>)</span></li>
<li><b>Эргүүлэх</b>: 4-р бүлгийн синус/косинусын томьёо</li>
<li><b>Шилжүүлэх</b> (translate): вектор нэмнэ, <span class="m">(x + t<sub>x</sub>, y + t<sub>y</sub>, z + t<sub>z</sub>)</span></li></ul>
<p>Масштаб, эргэлт хоёулаа матрицаар бичигдэнэ. Хэрэв шилжүүлэлт ч бас матриц байж чадвал гурвыг нь <em>нэг</em> матрицад багтааж, сая сая оройд нэг дор хэрэглэж болох байлаа. Гэхдээ нэг асуудал бий…</p>

<h2>Заль мэх: дөрөв дэх тоо</h2>
<p>3×3 матриц юуг ч шилжүүлж чадахгүй: эх цэг (0, 0, 0)-оор үржүүлбэл үргэлж (0, 0, 0) гарна. Бүх 3D программ ашигладаг заль бол цэг бүрт дөрөв дэх тоо <span class="m">w = 1</span> өгч, 4×4 матриц хэрэглэх явдал. Нэмэлт багана шилжилтийг агуулах ба w = 1-ээр үржигддэг тул зүгээр л нэмэгдэнэ:</p>
${tEq}
<p>Үүнийг <strong>нэгэн төрлийн координат</strong> (homogeneous coordinates) гэнэ. Хамгийн гоё нь: <em>чиглэл</em> <span class="m">w = 0</span> авдаг тул шилжилтийн багана тэгээр үржигдэж, үл тоомсорлогдоно. Талсын нормаль объекттой хамт эргэдэг ч хэзээ ч «шилждэггүй». Энэ бол 1-р бүлгийн цэг ба векторын ялгаа яг мөн.</p>
<div data-w="trs"></div>
${box('try', 'mn', `<ul><li><b>Location</b> гулсагчуудыг хөдөлгө: матрицын зөвхөн сүүлийн (улбар шар) багана өөрчлөгдөнө.</li>
<li>Rotation, Scale нь зөвхөн зүүн дээд 3×3 хэсгийг өөрчилнө. Байшин дээрх өнгөт сумнууд нь эхний гурван багана: масштабаар сунасан байшингийн өөрийн тэнхлэгүүд.</li>
<li>Scale X-ийг сөрөг тоо болго. Байшин толин тусгал болж, талсууд нь дотогшоо эргэсэн тул сүүдэр бараан болно.</li></ul>`)}

<h2>4×4 матрицыг унших нь</h2>
<p>4-р бүлгийнх шиг баганууд бүх зүйлийг хэлж өгнө:</p>
${colEq}
<ul><li><b class="x">1-р багана</b>: объектын өөрийн X тэнхлэг хаашаа чиглэсэн, хэр урт (= Scale X)</li>
<li><b class="y">2-р багана</b>: объектын Y тэнхлэг. <b class="z">3-р багана</b>: Z тэнхлэг</li>
<li><b class="acc">4-р багана</b>: объектын эх цэг хаана байгаа (= Location)</li>
<li>Доод мөр: 0 0 0 1 (6-р бүлгийн камерын проекц л энэ мөрийг ашигладаг цорын ганц матриц)</li></ul>
<p>Blender энэ <strong>загварын матрицыг</strong> (model matrix, <em>world matrix</em> ч гэдэг) таны Location, Rotation, Scale-аас <span class="m">M = T · R · S</span> гэж бүтээдэг. Баруунаас зүүн тийш унш: эхлээд масштаблаад, дараа нь эргүүлээд, дараа нь шилжүүлнэ.</p>

<h2>Дараалал чухал</h2>
<div data-w="orderDemo"></div>
<p>Матриц үржих нь энгийн тоо үржихтэй адилгүй: <span class="m">A·B</span> ихэвчлэн <span class="m">B·A</span>-аас ялгаатай. Эргүүлэлт үргэлж <strong>эх цэгийг</strong> (0, 0) тойрдог. Хэрэв объект аль хэдийн эх цэгээс холдсон бол эргүүлэхэд алх шидэгч шиг том нумаар эргэлдэнэ. Тиймээс Blender масштаб → эргүүлэх → шилжүүлэх дарааллыг ашигладаг. Ингэснээр объект бүр өөрийн эх цэгийг тойрон байрандаа эргэнэ.</p>
${box('try', 'mn', `<p>Хоёр анимацийг ажигла. Ижил хоёр алхам, эсрэг дараалал, огт өөр үр дүн. Зүүн: F байрандаа эргээд, дараа нь гулсана. Баруун: F холдон гулсаад, дараа нь эх цэгийг тойрон эргэлдэнэ.</p>`)}

<h2>Эцэг-хүүхэд холбоо (parenting): матрицын гинж</h2>
<p>B объектыг A объектын хүүхэд болгоход B-ийн хувиргалт A-ийн орон зайд хэмжигдэнэ. B-ийн эцсийн (ертөнцийн) матриц нь зүгээр л үржвэр:</p>
<div class="eq"><i>M</i><sub>world</sub>(B) = <i>M</i><sub>world</sub>(A) · <i>M</i><sub>local</sub>(B)</div>
<p>Сар гаригт харьяалагдана, гариг наранд харьяалагдана. Гар нь шуунд, шуу нь бугалганд, бугалга нь биед харьяалагдана. Кадр бүрт компьютер гинжийг даган үржүүлнэ. Анимацийн араг яс ({{#animation}}-р бүлэг) яг ингэж ажилладаг.</p>
<div data-w="parenting"></div>
${box('blender', 'mn', `<ul>
<li><kbd>G</kbd>, <kbd>R</kbd>, <kbd>S</kbd>: зөөх (grab), эргүүлэх, масштаблах. Тэнхлэгийн үсэг, тоо нэмж болно: <kbd>S</kbd> <kbd>Z</kbd> <kbd>2</kbd> <kbd>Enter</kbd> өндрийг хоёр дахин нэмэгдүүлнэ.</li>
<li>Жижиг улбар шар цэг бол объектын <b>эх цэг</b> (origin), матрицын 4-р багана. Эргүүлэх, масштаблах нь түүнийг тойрон хийгдэнэ. <b>Object ▸ Set Origin</b>-оор зөөнө. Viewport-ийн толгой дахь <b>Transform Pivot Point</b> цэсээр 3D курсор болон бусад төвийг тойрон эргүүлж болно.</li>
<li><kbd>Ctrl</kbd>+<kbd>A</kbd> ▸ <b>Scale</b> нь масштабыг «хэрэгжүүлнэ»: Blender үүнийг оройн координатад үржүүлж оруулаад Scale-ийг 1 болгоно. Bevel, Solidify, физик гэх мэт хэрэгслийг ашиглахаас өмнө үүнийг хий, эс бөгөөс тэд сунасан мэт ажиллана.</li>
<li><kbd>Ctrl</kbd>+<kbd>P</kbd> сонгосон объектуудыг идэвхтэй (хамгийн сүүлд сонгосон) объектын хүүхэд болгоно. <kbd>Alt</kbd>+<kbd>P</kbd> эцгийг арилгана.</li>
<li>Сөрөг масштаб объектыг толин тусгал болгохоос гадна талсуудыг дотогшоо эргүүлдэг. Дараа нь масштабыг хэрэгжүүлж, нормалийг дахин тооцоол (Edit Mode-д <kbd>Shift</kbd>+<kbd>N</kbd>).</li>
<li><b>Transform Orientation</b> цэс (Global, Local, Normal…) нь <kbd>G</kbd> <kbd>X</kbd> ертөнцийн X тэнхлэгийн дагуу хөдлөх үү, эсвэл объектын өөрийн X тэнхлэг буюу матрицын улаан баганын дагуу хөдлөх үү гэдгийг шийднэ. <kbd>X</kbd>-г хоёр дарвал локал тэнхлэг рүү шилжинэ.</li></ul>`)}
${box('key', 'mn', `<p>Нэг 4×4 матриц масштаб + эргэлт + байрлалыг агуулна. Түүний баганууд бол объектын тэнхлэгүүд ба эх цэг. Хувиргалтуудыг нийлүүлэх нь матриц үржих (баруунаас зүүн тийш унших) бөгөөд дараалал чухал.</p>`)}`,

    ja: `
<h2>3種類の変化</h2>
<p>Blenderのオブジェクトには、サイドバーに3つの数値グループがあります：<b>Location</b>（位置）、<b>Rotation</b>（回転）、<b>Scale</b>（スケール）。まとめてオブジェクトの<strong>トランスフォーム</strong>と呼びます。どれも、すべての頂点に対して行う簡単な操作です：</p>
<ul><li><b>拡大縮小</b>：各座標にかける。<span class="m">(x·s<sub>x</sub>, y·s<sub>y</sub>, z·s<sub>z</sub>)</span></li>
<li><b>回転</b>：第4章のサイン・コサインの公式</li>
<li><b>平行移動</b>：ベクトルを足す。<span class="m">(x + t<sub>x</sub>, y + t<sub>y</sub>, z + t<sub>z</sub>)</span></li></ul>
<p>拡大縮小と回転は、どちらも行列で書けます。もし移動も行列にできれば、3つを<em>1つ</em>の行列にまとめて、何百万もの頂点に一度に適用できます。ところが問題があります…</p>

<h2>仕掛け：4つ目の数</h2>
<p>3×3行列では何も移動できません。原点 (0, 0, 0) にかけると、いつも (0, 0, 0) になってしまうからです。すべての3Dソフトが使う仕掛けは、各点に4つ目の数 <span class="m">w = 1</span> を加えて、4×4行列を使うことです。追加した列に移動量を入れておけば、w = 1 がかけられるので、そのまま足し算になります：</p>
${tEq}
<p>これを<strong>同次座標</strong>といいます。うまいのはここからです。<em>向き</em>には <span class="m">w = 0</span> を使うので、移動の列はゼロ倍されて無視されます。面の法線はオブジェクトといっしょに回転しますが、「移動」はしません。第1章の「点とベクトルの違い」そのものです。</p>
<div data-w="trs"></div>
${box('try', 'ja', `<ul><li><b>Location</b> のスライダーを動かすと、行列の最後の列（オレンジ）だけが変わります。</li>
<li>Rotation と Scale は左上の3×3部分だけを変えます。家の色つき矢印は最初の3列。スケールで伸び縮みした、家自身の軸です。</li>
<li>Scale X をマイナスにしてみよう。家が鏡像になり、面が裏返るので陰影が暗くなります。</li></ul>`)}

<h2>4×4行列の読み方</h2>
<p>第4章と同じく、列を見ればすべてがわかります：</p>
${colEq}
<ul><li><b class="x">1列目</b>：オブジェクト自身のX軸の向きと長さ（＝Scale X）</li>
<li><b class="y">2列目</b>：Y軸。<b class="z">3列目</b>：Z軸</li>
<li><b class="acc">4列目</b>：オブジェクトの原点の位置（＝Location）</li>
<li>一番下の行：0 0 0 1（この行を使うのは、第6章のカメラの投影行列だけです）</li></ul>
<p>Blenderは Location・Rotation・Scale からこの<strong>モデル行列</strong>（<em>ワールド行列</em>とも）を <span class="m">M = T · R · S</span> として作ります。右から左へ読みます：まず拡大縮小、次に回転、最後に移動です。</p>

<h2>順番が大事</h2>
<div data-w="orderDemo"></div>
<p>行列のかけ算は、ふつうの数のかけ算とは違い、<span class="m">A·B</span> と <span class="m">B·A</span> はたいてい別物です。回転はいつも<strong>原点</strong> (0, 0) を中心に回ります。すでに原点から離れたオブジェクトを回転すると、ハンマー投げのように大きな弧を描いて振り回されます。だからBlenderは「拡大縮小 → 回転 → 移動」の順を使い、どのオブジェクトも自分の原点を中心にその場で回るようにしているのです。</p>
${box('try', 'ja', `<p>2つのアニメーションを見比べよう。同じ2つのステップを逆の順番で行うだけで、結果はまったく違います。左：Fはその場で回ってから滑っていく。右：Fは滑って離れてから、原点のまわりを公転します。</p>`)}

<h2>ペアレント（親子関係）：行列の鎖</h2>
<p>オブジェクトBをAの子にすると、Bのトランスフォームは「Aから見た空間」で測られます。Bの最終的な（ワールド）行列は、単なる積です：</p>
<div class="eq"><i>M</i><sub>world</sub>(B) = <i>M</i><sub>world</sub>(A) · <i>M</i><sub>local</sub>(B)</div>
<p>月は惑星に属し、惑星は太陽に属します。手は前腕に、前腕は上腕に、上腕は体に属します。毎フレーム、コンピュータはこの鎖をたどってかけ算をします。アニメーションの骨格（第{{#animation}}章）は、まさにこのしくみです。</p>
<div data-w="parenting"></div>
${box('blender', 'ja', `<ul>
<li><kbd>G</kbd>・<kbd>R</kbd>・<kbd>S</kbd>：移動（グラブ）・回転・拡大縮小。軸の文字と数値を続けて押せます：<kbd>S</kbd> <kbd>Z</kbd> <kbd>2</kbd> <kbd>Enter</kbd> で高さが2倍に。</li>
<li>小さなオレンジの点がオブジェクトの<b>原点</b>（行列の4列目）です。回転と拡大縮小はこの点を中心に行われます。<b>Object ▸ Set Origin</b> で動かせます。ビューポートのヘッダーにある <b>Transform Pivot Point</b> メニューで、3Dカーソルなど別の中心のまわりに回すこともできます。</li>
<li><kbd>Ctrl</kbd>+<kbd>A</kbd> ▸ <b>Scale</b> はスケールを「適用」します。スケールを頂点の座標にかけ込んで、Scaleを1に戻す操作です。ベベル、ソリッド化、物理演算などを使う前にやっておかないと、伸びたような結果になります。</li>
<li><kbd>Ctrl</kbd>+<kbd>P</kbd> で、選択したオブジェクトをアクティブ（最後に選んだ）オブジェクトの子にします。<kbd>Alt</kbd>+<kbd>P</kbd> で解除。</li>
<li>マイナスのスケールはオブジェクトを鏡像にしますが、面も裏返します。そのあとスケールを適用し、法線を再計算しましょう（編集モードで <kbd>Shift</kbd>+<kbd>N</kbd>）。</li>
<li><b>Transform Orientation</b> メニュー（Global・Local・Normal…）は、<kbd>G</kbd> <kbd>X</kbd> がワールドのX軸に沿って動くか、オブジェクト自身のX軸（行列の赤い列）に沿って動くかを決めます。<kbd>X</kbd> を2回押すとローカル軸に切り替わります。</li></ul>`)}
${box('key', 'ja', `<p>1つの4×4行列に、拡大縮小＋回転＋位置が入っています。列はオブジェクトの軸と原点。トランスフォームの組み合わせは行列のかけ算（右から左へ読む）で、順番が重要です。</p>`)}`,
  };

  APP.chapter({
    id: 'transforms',
    num: 5,
    part: 1,
    title: { en: 'Matrices & transforms', mn: 'Матриц ба хувиргалт', ja: '行列とトランスフォーム' },
    lead: {
      en: 'Location, rotation and scale packed into one 4×4 grid of numbers.',
      mn: 'Байрлал, эргэлт, масштабыг нэг 4×4 тооны торонд багтаах нь.',
      ja: '位置・回転・スケールを、1つの4×4の数の表にまとめる。',
    },
    blurb: { en: '4×4 matrices, w = 1, order of operations, parenting.', mn: '4×4 матриц, w = 1, үйлдлийн дараалал, parenting.', ja: '4×4行列・w = 1・演算の順番・ペアレント。' },
    body,
    widgets: { trs, orderDemo, parenting },
  });
})();
