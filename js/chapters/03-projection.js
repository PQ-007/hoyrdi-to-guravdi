(function () {
  const { UI, L, box } = APP;
  const C = UI.C;

  // ------------------------------------------------------------------ widget 1: rays through the image plane, in 3D
  function projection3d(el) {
    const w = UI.frame(el, { aspect: 1.3, hint: { en: 'drag to orbit — see the rays from the side', mn: 'чирж эргүүл — цацрагуудыг хажуунаас хар', ja: 'ドラッグで回転 — 光線を横から見てみよう' } });
    const view = new View3D(w.canvas, { g: w.g, dist: 8.5, yaw: -0.45, pitch: 0.32, target: [0.3, 3.4, 1] });
    let f = 1.4, d = 5, sx = 0.4, spin = true, ang = 0.5;
    UI.slider(w.controls, { label: { en: 'Depth of the cube <i>d</i>', mn: 'Кубын гүн <i>d</i>', ja: '立方体の奥行き <i>d</i>' }, min: 2.6, max: 9, step: 0.1, value: d, digits: 1, onInput: (v) => (d = v) });
    UI.slider(w.controls, { label: { en: 'Sideways <i>x</i>', mn: 'Хажуу тийш <i>x</i>', ja: '横の位置 <i>x</i>' }, min: -2, max: 2, step: 0.1, value: sx, digits: 1, onInput: (v) => (sx = v) });
    UI.slider(w.controls, { label: { en: 'Screen distance <i>f</i> (focal length)', mn: 'Дэлгэцийн зай <i>f</i> (фокусын зай)', ja: 'スクリーンまでの距離 <i>f</i>（焦点距離）' }, min: 0.6, max: 2.4, step: 0.05, value: f, digits: 2, color: C.z, onInput: (v) => (f = v) });
    UI.toggle(w.controls, { label: { en: 'Spin the cube', mn: 'Кубыг эргүүлэх', ja: '立方体を回転' }, value: spin, onChange: (v) => (spin = v) });
    const cube = Mesh.cube(0.6);
    const E = [0, 0, 1]; // the eye
    const PW = 1.1, PH = 0.75; // image plane half-size

    APP.anim(el, (t, dt) => {
      if (spin) ang += dt * 0.5;
      view.update(dt);
      const ctx = view.begin();
      view.grid(6);
      const M = M4.chain(M4.translate(sx, d, 1), M4.rotZ(ang), M4.rotX(0.35));
      const P = cube.v.map((p) => M4.point(M, p));
      // projection onto the plane y = f (relative to the eye)
      const proj = P.map((p) => {
        const dep = p[1] - E[1];
        const k = f / dep;
        return [E[0] + (p[0] - E[0]) * k, E[1] + f, E[2] + (p[2] - E[2]) * k];
      });
      // the image plane (the "screen")
      const corners = [[-PW, f, -PH], [PW, f, -PH], [PW, f, PH], [-PW, f, PH]].map((c) => V3.add(E, c));
      corners.forEach((c) => view.line(E, c, 'rgba(61,155,255,0.35)', 1));
      view.poly(corners, 'rgba(61,155,255,0.10)', 'rgba(61,155,255,0.8)', 1.5);
      // rays from every vertex to the eye
      P.forEach((p, i) => view.line(p, E, i === 6 ? 'rgba(255,224,102,0.9)' : 'rgba(255,224,102,0.28)', i === 6 ? 1.6 : 1));
      view.mesh(cube, { M, color: '#8b97a6', alpha: 0.75, wireColor: '#e6e9ee', cull: true });
      // projected wireframe on the screen
      for (const [a, b] of Mesh.edges(cube)) view.line(proj[a], proj[b], C.accent, 2.2);
      proj.forEach((p, i) => view.dot(p, i === 6 ? 4.5 : 2.5, i === 6 ? C.yellow : C.accent));
      view.dot(E, 6, '#fff', '#000');
      view.label(E, L({ en: 'eye / camera', mn: 'нүд / камер', ja: '目／カメラ' }), '#fff', { dx: -40, dy: 18 });
      view.label(corners[3], L({ en: 'image plane = screen', mn: 'дүрсний хавтгай = дэлгэц', ja: '像平面＝スクリーン' }), C.z, { dx: -10, dy: -12 });

      // flat inset: what the screen shows
      const iw = Math.min(190, w.g.w * 0.34), ih = iw * (PH / PW), ix = w.g.w - iw - 10, iy = w.g.h - ih - 10;
      ctx.fillStyle = 'rgba(10,12,15,0.92)';
      ctx.fillRect(ix, iy, iw, ih);
      ctx.strokeStyle = C.z;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(ix, iy, iw, ih);
      ctx.save();
      ctx.beginPath();
      ctx.rect(ix, iy, iw, ih);
      ctx.clip();
      const toI = (p) => [ix + ((p[0] - E[0]) / PW + 1) * 0.5 * iw, iy + (1 - ((p[2] - E[2]) / PH + 1) * 0.5) * ih];
      for (const [a, b] of Mesh.edges(cube)) {
        const A = toI(proj[a]), B = toI(proj[b]);
        UI.draw.line(ctx, A[0], A[1], B[0], B[1], C.accent, 2);
      }
      ctx.restore();
      UI.draw.text(ctx, L({ en: 'what the screen shows', mn: 'дэлгэц дээр харагдах нь', ja: 'スクリーンに映る像' }), ix + 6, iy + 11, C.z, { size: 11 });

      const p = P[6], rel = V3.sub(p, E);
      w.readout.innerHTML = `<div class="ro-h">${L({ en: 'The yellow corner, seen from the eye', mn: 'Шар орой, нүднээс харахад', ja: '黄色の角（目から見た位置）' })}</div>
      <div class="calc">${L({ en: 'sideways', mn: 'хажуу', ja: '横' })} x = <b>${UI.f(rel[0])}</b><br>${L({ en: 'height', mn: 'өндөр', ja: '高さ' })} h = <b>${UI.f(rel[2])}</b><br>${L({ en: 'depth', mn: 'гүн', ja: '奥行き' })} d = <b>${UI.f(rel[1])}</b></div>
      <div class="ro-h">${L({ en: 'Where it lands on the screen', mn: 'Дэлгэцийн хаана буух вэ', ja: 'スクリーン上の位置' })}</div>
      <div class="calc">x' = f · x / d<br>&nbsp;&nbsp;&nbsp;= ${UI.f(f)} × ${UI.f(rel[0])} / ${UI.f(rel[1])} = <b>${UI.f((f * rel[0]) / rel[1], 3)}</b><br>
      h' = f · h / d<br>&nbsp;&nbsp;&nbsp;= ${UI.f(f)} × ${UI.f(rel[2])} / ${UI.f(rel[1])} = <b>${UI.f((f * rel[2]) / rel[1], 3)}</b></div>
      <p style="font-size:12.5px;color:var(--dim);margin:6px 0 0">${L({ en: 'One division by depth per point. That is all perspective is.', mn: 'Цэг бүрт гүнд нэг удаа хуваана. Перспектив гэдэг нь ердөө л энэ.', ja: '1点につき、奥行きで1回割るだけ。遠近法の正体はこれだけです。' })}</p>`;
    });
  }

  // ------------------------------------------------------------------ widget 2: similar triangles (side view)
  function pinhole(el) {
    const w = UI.frame(el, { aspect: 1.55, hint: { en: 'drag the top of the tree', mn: 'модны оройг чир', ja: '木のてっぺんをドラッグ' } });
    const g = w.g;
    let f = 1.5, d = 5, h = 2.2, twin = false, drag = false;
    UI.slider(w.controls, { label: { en: 'Focal length <i>f</i>', mn: 'Фокусын зай <i>f</i>', ja: '焦点距離 <i>f</i>' }, min: 0.5, max: 3, step: 0.05, value: f, color: C.z, onInput: (v) => (f = v) });
    UI.toggle(w.controls, { label: { en: 'Add a second tree <b>twice as far</b>', mn: '<b>Хоёр дахин хол</b> хоёр дахь мод нэмэх', ja: '<b>2倍遠く</b>にもう1本の木を置く' }, onChange: (v) => (twin = v) });
    const S = () => (g.w - 70) / 11.5;
    const ex = 34, ey = () => g.h * 0.6;
    const P = (dd, hh) => [ex + dd * S(), ey() - hh * S()];
    UI.pointer(w.canvas, {
      down(x, y) {
        const [tx, ty] = P(d, h);
        drag = Math.hypot(tx - x, ty - y) < 26;
      },
      drag(x, y) {
        if (!drag) return;
        d = clamp((x - ex) / S(), f + 0.3, twin ? 5.6 : 11);
        h = clamp((ey() - y) / S(), -1.5, 3.3);
      },
      up: () => (drag = false),
    });
    const tree = (ctx, dd, hh, alpha = 1) => {
      const [bx, by] = P(dd, 0), [tx, ty] = P(dd, hh);
      ctx.globalAlpha = alpha;
      UI.draw.line(ctx, bx, by, tx, ty, '#a0714a', 5);
      ctx.fillStyle = '#4caf50';
      ctx.beginPath();
      ctx.moveTo(tx, ty - 4);
      ctx.lineTo(tx - 13, ty + 22 * Math.sign(hh || 1));
      ctx.lineTo(tx + 13, ty + 22 * Math.sign(hh || 1));
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
    };
    APP.anim(el, () => {
      g.begin(C.bg);
      const ctx = g.ctx, s = S(), Y = ey();
      if (twin) d = Math.min(d, 5.6);
      for (let i = 0; i <= 11; i++) {
        const x = ex + i * s;
        UI.draw.line(ctx, x, 0, x, g.h, C.grid);
        UI.draw.text(ctx, String(i), x + 3, g.h - 10, C.dim, { size: 10 });
      }
      UI.draw.line(ctx, 0, Y, g.w, Y, 'rgba(255,255,255,.3)', 1, [6, 5]);
      UI.draw.text(ctx, L({ en: 'depth d →', mn: 'гүн d →', ja: '奥行き d →' }), g.w - 70, Y + 14, C.dim, { size: 11 });
      // image plane
      const px = ex + f * s;
      UI.draw.line(ctx, px, 8, px, g.h - 22, C.z, 2.5);
      UI.draw.text(ctx, L({ en: 'screen', mn: 'дэлгэц', ja: 'スクリーン' }), px + 5, 16, C.z, { size: 12, weight: 700 });
      UI.draw.line(ctx, ex, Y + 30, px, Y + 30, C.z, 1);
      UI.draw.text(ctx, 'f', (ex + px) / 2, Y + 42, C.z, { align: 'center', size: 13, weight: 700 });
      const hp = (f * h) / d;
      const [tx, ty] = P(d, h), [bx, by] = P(d, 0), [ix, iy] = P(f, hp);
      // similar triangles
      ctx.fillStyle = 'rgba(255,224,102,0.12)';
      ctx.beginPath();
      ctx.moveTo(ex, Y);
      ctx.lineTo(bx, by);
      ctx.lineTo(tx, ty);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,122,217,0.35)';
      ctx.beginPath();
      ctx.moveTo(ex, Y);
      ctx.lineTo(px, Y);
      ctx.lineTo(ix, iy);
      ctx.closePath();
      ctx.fill();
      if (twin) {
        const d2 = d * 2, [t2x, t2y] = P(d2, h), [i2x, i2y] = P(f, (f * h) / d2);
        tree(ctx, d2, h, 0.85);
        UI.draw.line(ctx, t2x, t2y, ex, Y, 'rgba(79,227,227,.8)', 1.3);
        UI.draw.line(ctx, px, Y, i2x, i2y, C.cyan, 6);
        UI.draw.text(ctx, `h' = ${UI.f((f * h) / d2)}`, px - 8, i2y + (h > 0 ? 6 : -6), C.cyan, { align: 'right', size: 12, weight: 700, bg: 'rgba(15,17,20,.8)' });
      }
      tree(ctx, d, h);
      UI.draw.line(ctx, tx, ty, ex, Y, C.yellow, 1.6);
      UI.draw.line(ctx, px, Y, ix, iy, C.pink, 6);
      UI.draw.dot(ctx, ix, iy, 4, C.pink);
      UI.draw.dot(ctx, tx, ty, 9, 'rgba(255,255,255,.15)', '#fff');
      UI.draw.text(ctx, `h = ${UI.f(h)}`, tx + 14, ty, C.yellow, { size: 12, weight: 700, bg: 'rgba(15,17,20,.8)' });
      UI.draw.text(ctx, `h' = ${UI.f(hp)}`, ix + 8, iy - 12, C.pink, { size: 12, weight: 700, bg: 'rgba(15,17,20,.8)' });
      UI.draw.line(ctx, ex, Y + 54, bx, Y + 54, C.yellow, 1);
      UI.draw.text(ctx, `d = ${UI.f(d)}`, (ex + bx) / 2, Y + 66, C.yellow, { align: 'center', size: 12 });
      // the eye
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.ellipse(ex, Y, 9, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      UI.draw.dot(ctx, ex + 2, Y, 3, '#222');

      w.readout.innerHTML = `<div class="ro-h">${L({ en: 'Same angles → same proportions', mn: 'Ижил өнцөг → ижил харьцаа', ja: '同じ角度 → 同じ比率' })}</div>
      <div class="calc"><span style="color:${C.pink}">h'</span> / f = <span style="color:${C.yellow}">h</span> / d<br>
      h' = f · h / d<br>&nbsp;&nbsp;&nbsp;= ${UI.f(f)} × ${UI.f(h)} / ${UI.f(d)}<br>&nbsp;&nbsp;&nbsp;= <b>${UI.f(hp, 3)}</b></div>
      ${twin ? `<div class="calc" style="margin-top:6px"><span style="color:${C.cyan}">${L({ en: 'twice as far', mn: 'хоёр дахин хол', ja: '2倍遠い' })}:</span> ${UI.f(f)} × ${UI.f(h)} / ${UI.f(2 * d)} = <b>${UI.f((f * h) / (2 * d), 3)}</b><br><span class="lbl">= ${L({ en: 'exactly half', mn: 'яг хагас', ja: 'ちょうど半分' })}</span></div>` : ''}`;
    });
  }

  // ------------------------------------------------------------------ widget 3: lens, FOV, ortho, dolly zoom
  function lens(el) {
    const w = UI.frame(el, { aspect: 1.5 });
    const view = new View3D(w.canvas, { g: w.g, interactive: false, yaw: -Math.PI / 2, pitch: 0.1, target: [0, 4, 0.7], dist: 7, far: 300 });
    let mm = 50, ortho = false, dolly = false;
    const base = 7;
    const mmS = UI.slider(w.controls, { label: { en: 'Focal length', mn: 'Фокусын зай', ja: '焦点距離' }, min: 12, max: 200, step: 1, value: mm, digits: 0, unit: ' mm', onInput: (v) => (mm = v) });
    UI.seg(w.controls, {
      label: { en: 'Projection type', mn: 'Проекцын төрөл', ja: '投影の種類' },
      options: [[false, { en: 'Perspective', mn: 'Перспектив', ja: '透視投影' }], [true, { en: 'Orthographic', mn: 'Ортографик', ja: '平行投影' }]],
      value: false,
      onChange: (v) => (ortho = v),
    });
    UI.toggle(w.controls, { label: { en: 'Dolly zoom (move the camera so the orange cube keeps its size)', mn: 'Dolly zoom (улбар шар куб хэмжээгээ хадгалахаар камерыг зөөнө)', ja: 'ドリーズーム（オレンジの立方体の大きさが変わらないようにカメラを動かす）' }, onChange: (v) => (dolly = v) });
    const quick = UI.row(w.controls);
    [16, 35, 50, 85, 200].forEach((v) => UI.button(quick, v + ' mm', () => ((mm = v), mmS.set(v))));

    const objs = [];
    for (let i = 0; i < 7; i++)
      for (const sx of [-2.4, 2.4]) objs.push({ m: Mesh.box(sx, 6 + i * 4, 1.4, 0.35, 0.35, 1.4), c: i % 2 ? '#7f8ea3' : '#9aa7b8' });
    const subject = { m: Mesh.box(0, 4, 0.6, 0.6, 0.6, 0.6), c: C.accent };
    objs.push(subject);
    objs.push({ m: Mesh.box(0, 36, 2.5, 6, 0.3, 2.5), c: '#4b6584' });

    APP.anim(el, (t, dt) => {
      const fovX = 2 * Math.atan(18 / mm);
      view.ortho = ortho;
      view.dist = dolly && !ortho ? (base * mm) / 50 : base;
      view.update(dt);
      view.fov = 2 * Math.atan(Math.tan(fovX / 2) / view.aspect);
      view.update(0);
      const ctx = view.begin('#1b1e23');
      for (let x = -8; x <= 8; x += 2) view.line([x, -40, 0], [x, 60, 0], 'rgba(255,255,255,0.12)');
      for (let y = -40; y <= 60; y += 2) view.line([-8, y, 0], [8, y, 0], 'rgba(255,255,255,0.08)');
      const eye = view.eyePos;
      objs
        .map((o) => ({ o, d: V3.dist(eye, o.m.v.reduce((a, p) => V3.add(a, V3.scale(p, 1 / 8)), [0, 0, 0])) }))
        .sort((a, b) => b.d - a.d)
        .forEach(({ o }) => view.mesh(o.m, { color: o.c, wireColor: 'rgba(0,0,0,.4)' }));

      // top-down mini map
      const mw = 150, mh = 150, mx = w.g.w - mw - 10, my = 10;
      ctx.fillStyle = 'rgba(10,12,15,0.9)';
      ctx.fillRect(mx, my, mw, mh);
      ctx.strokeStyle = '#3a3f48';
      ctx.strokeRect(mx, my, mw, mh);
      const yMin = 4 - 30, yMax = 40;
      const toM = (x, y) => [mx + mw / 2 + x * (mh / (yMax - yMin)), my + mh - ((y - yMin) / (yMax - yMin)) * mh];
      ctx.save();
      ctx.beginPath();
      ctx.rect(mx, my, mw, mh);
      ctx.clip();
      for (const o of objs) {
        const [cx, cy] = toM(o.m.v[0][0] / 2 + o.m.v[6][0] / 2, o.m.v[0][1] / 2 + o.m.v[6][1] / 2);
        const sz = Math.max(3, (o.m.v[6][0] - o.m.v[0][0]) * (mh / (yMax - yMin)));
        ctx.fillStyle = o.c;
        ctx.fillRect(cx - sz / 2, cy - 2, sz, 4);
      }
      const camY = 4 - view.dist;
      const [cx, cy] = toM(0, camY);
      const far = 70;
      ctx.fillStyle = 'rgba(255,224,102,0.12)';
      ctx.strokeStyle = C.yellow;
      ctx.beginPath();
      if (ortho) {
        const s = view.dist * Math.tan(view.fov / 2) * view.aspect;
        const a = toM(-s, camY), b = toM(-s, camY + far), c = toM(s, camY + far), dd = toM(s, camY);
        ctx.moveTo(...a);
        ctx.lineTo(...b);
        ctx.lineTo(...c);
        ctx.lineTo(...dd);
      } else {
        const hw = Math.tan(fovX / 2) * far;
        ctx.moveTo(cx, cy);
        ctx.lineTo(...toM(-hw, camY + far));
        ctx.lineTo(...toM(hw, camY + far));
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      UI.draw.dot(ctx, cx, cy, 4, C.yellow);
      ctx.restore();
      UI.draw.text(ctx, L({ en: 'top view', mn: 'дээрээс', ja: '上から見た図' }), mx + 6, my + 10, C.dim, { size: 10 });

      const fovDeg = (fovX * 180) / Math.PI;
      w.readout.innerHTML = `<div class="ro-h">${L({ en: 'Field of view (36 mm sensor)', mn: 'Харах өнцөг (36 мм сенсор)', ja: '画角（36 mmセンサー）' })}</div>
      <div class="calc">FOV = 2 · atan(36 / (2 · ${mm}))<br>&nbsp;&nbsp;&nbsp;&nbsp;= <b>${ortho ? '—' : UI.f(fovDeg, 1) + '°'}</b> ${ortho ? `<span class="lbl">(${L({ en: 'ortho has no angle', mn: 'ортод өнцөг байхгүй', ja: '平行投影に画角はない' })})</span>` : `<span class="lbl">${mm < 30 ? L({ en: 'wide angle', mn: 'өргөн өнцөг', ja: '広角' }) : mm > 80 ? L({ en: 'telephoto', mn: 'телефото', ja: '望遠' }) : L({ en: 'normal', mn: 'хэвийн', ja: '標準' })}</span>`}<br>
      ${L({ en: 'camera distance', mn: 'камерын зай', ja: 'カメラの距離' })} = <b>${UI.f(view.dist, 1)} m</b></div>
      <div class="ro-h">${L({ en: 'Formula in use', mn: 'Ашиглаж буй томьёо', ja: '使っている式' })}</div>
      <div class="calc">${ortho ? "x' = x,  h' = h   <span class='lbl'>(" + L({ en: 'no division', mn: 'хуваахгүй', ja: '割り算なし' }) + ')</span>' : "x' = f·x / d,  h' = f·h / d"}</div>`;
    });
  }

  // ------------------------------------------------------------------ text
  const body = {
    en: `
<h2>Drawing a line to your eye</h2>
<p>Light from every point of an object travels in a straight line into your eye (or a camera lens). Where it lands depends only on the <em>direction</em> it comes from. So to find where a 3D point appears on screen, draw a straight line from the point to the eye and see where it crosses an imaginary window in front of the eye. That window is called the <strong>image plane</strong>, and it is your screen.</p>
<div data-w="projection3d"></div>
${box('try', 'en', `<p>Push the cube farther away with <b>Depth</b>: its image on the screen shrinks. Bring it close and it grows, and its back face shrinks faster than its front face. That is perspective. Orbit the view to look at the rays from the side.</p>`)}

<h2>The math: similar triangles</h2>
<p>Now look from the side. The eye is on the left. The screen is at distance <span class="m">f</span> from it (the <strong>focal length</strong>). A point sits at depth <span class="m">d</span> and height <span class="m">h</span>. Its ray to the eye makes two triangles with exactly the same angles, a big one and a small one. Same angles mean same proportions:</p>
<div class="eq"><span class="frac"><span><i>h'</i></span><span><i>f</i></span></span> = <span class="frac"><span><i>h</i></span><span><i>d</i></span></span> &nbsp;&nbsp;⟹&nbsp;&nbsp; <i>h'</i> = <span class="frac"><span><i>f</i> · <i>h</i></span><span><i>d</i></span></span></div>
<p>That single division by depth is the whole secret of perspective: <b>something twice as far away looks half as big</b>. The same formula works sideways: <span class="m">x' = f·x / d</span>.</p>
<div data-w="pinhole"></div>
${box('try', 'en', `<p>Drag the top of the tree. Turn on <b>second tree twice as far</b>: its image is always exactly half as tall. Then change <b>f</b>: a longer focal length makes everything bigger. That is zooming.</p>`)}
${box('deep', 'en', `<p>What about a point <em>behind</em> the eye, where <span class="m">d</span> is zero or negative? Dividing by zero is impossible, and a negative d flips the point upside down. That is why every renderer cuts away everything closer than a small distance in front of the camera, called the <strong>near clipping plane</strong>. You'll meet it in chapter 6.</p>`)}

<h2>Focal length and field of view</h2>
<p>The screen (or camera sensor) has a fixed size. With a small <span class="m">f</span> the screen is close to the eye, so it covers a wide angle: a <strong>wide-angle lens</strong>. With a large <span class="m">f</span> it covers a narrow angle: a <strong>telephoto lens</strong>. That angle is the <strong>field of view (FOV)</strong>:</p>
<div class="eq">FOV = 2 · atan <span class="frac"><span>sensor width</span><span>2 · <i>f</i></span></span><small>atan (arctangent) turns a slope into an angle</small></div>
<p>With Blender's default 36 mm sensor and 50 mm lens: FOV = 2 · atan(36 / 100) ≈ 39.6°.</p>
<div data-w="lens"></div>

<h2>Perspective vs. orthographic</h2>
<p><strong>Orthographic</strong> projection simply skips the division: <span class="m">x' = x</span>, <span class="m">h' = h</span>. Distance no longer changes size, and parallel lines stay parallel forever. It looks unnatural, but it's perfect for precise modeling, technical drawings, isometric game art and side views.</p>
${box('try', 'en', `<ul><li>Switch to <b>Orthographic</b>: all pillars are the same size and the floor lines never meet.</li>
<li>Back in Perspective, try 16 mm and 200 mm. Wide angle exaggerates depth; telephoto flattens it.</li>
<li>Turn on <b>Dolly zoom</b> and move the focal length. The orange cube stays the same size while the background stretches or squashes. This is the famous “Vertigo effect” from films. It shows that the look of perspective really comes from the camera's <em>distance</em>; the focal length only crops.</li></ul>`)}
${box('blender', 'en', `<ul>
<li><kbd>Numpad 5</kbd> switches the viewport between Perspective and Orthographic. <kbd>Numpad 1</kbd>, <kbd>3</kbd> and <kbd>7</kbd> give front, side and top views (they switch to orthographic automatically).</li>
<li>Select the camera, open <b>Object Data Properties</b> (green camera icon) ▸ <b>Lens</b>. There you'll find <b>Type</b> (Perspective / Orthographic / Panoramic), <b>Focal Length</b> in mm (default 50 mm) and, under <b>Camera</b>, the <b>Sensor</b> size (default 36 mm). Orthographic cameras use <b>Orthographic Scale</b> instead of focal length.</li>
<li>The viewport has its own lens as well: <kbd>N</kbd> ▸ <b>View</b> ▸ <b>Focal Length</b>.</li>
<li><kbd>Numpad 0</kbd> looks through the active camera, which is exactly what a render will show.</li></ul>`)}
${box('key', 'en', `<p>Projection = divide by depth. Focal length, field of view, zoom and orthographic are all variations of <span class="m">h' = f·h / d</span>.</p>`)}`,

    mn: `
<h2>Нүд рүү шулуун шугам татах</h2>
<p>Объектын цэг бүрээс гарсан гэрэл шулуун шугамаар таны нүд (эсвэл камерын линз) рүү ирдэг. Хаана буух нь зөвхөн хаанаас ирсэн <em>чиглэлээс</em> хамаарна. Тиймээс 3D цэг дэлгэцийн хаана харагдахыг олохын тулд цэгээс нүд хүртэл шулуун татаж, нүдний өмнөх төсөөллийн цонхыг хаана огтолж байгааг хардаг. Тэр цонхыг <strong>дүрсний хавтгай</strong> (image plane) гэх бөгөөд энэ нь таны дэлгэц юм.</p>
<div data-w="projection3d"></div>
${box('try', 'mn', `<p><b>Гүн</b>-ээр кубыг холдуул: дэлгэц дээрх дүрс нь жижгэрнэ. Ойртуулбал томорно, бас ар талс нь урд талсаасаа хурдан жижгэрнэ. Энэ бол перспектив. Харагдацыг эргүүлж цацрагуудыг хажуунаас нь хар.</p>`)}

<h2>Математик: төсөөтэй гурвалжин</h2>
<p>Одоо хажуунаас харъя. Нүд зүүн талд байна. Дэлгэц түүнээс <span class="m">f</span> зайд (<strong>фокусын зай</strong>) оршино. Цэг <span class="m">d</span> гүн, <span class="m">h</span> өндөрт байна. Түүнээс нүд рүү татсан цацраг яг ижил өнцөгтэй хоёр гурвалжин үүсгэнэ: том ба жижиг. Өнцөг ижил бол харьцаа ч ижил:</p>
<div class="eq"><span class="frac"><span><i>h'</i></span><span><i>f</i></span></span> = <span class="frac"><span><i>h</i></span><span><i>d</i></span></span> &nbsp;&nbsp;⟹&nbsp;&nbsp; <i>h'</i> = <span class="frac"><span><i>f</i> · <i>h</i></span><span><i>d</i></span></span></div>
<p>Гүнд хуваах энэ ганц үйлдэл бол перспективын бүх нууц: <b>хоёр дахин хол байгаа зүйл хоёр дахин жижиг харагдана</b>. Хажуу тийш ч мөн адил томьёо: <span class="m">x' = f·x / d</span>.</p>
<div data-w="pinhole"></div>
${box('try', 'mn', `<p>Модны оройг чир. <b>Хоёр дахин хол хоёр дахь мод</b>-ыг асаа: түүний дүрс үргэлж яг хагас өндөртэй байна. Дараа нь <b>f</b>-г өөрчил: фокусын зай урт байх тусам бүх зүйл томорно. Энэ бол томруулалт (zoom).</p>`)}
${box('deep', 'mn', `<p>Нүдний <em>ард</em>, <span class="m">d</span> нь тэг эсвэл сөрөг байх цэг яах вэ? Тэгд хуваах боломжгүй, сөрөг d цэгийг доош нь харуулж эргүүлнэ. Тиймээс бүх рендерер камерын өмнөх тодорхой жижиг зайнаас ойр байгаа бүхнийг тайрч хаядаг. Үүнийг <strong>ойрын тайрах хавтгай</strong> (near clipping plane) гэнэ. 6-р бүлэгт таарна.</p>`)}

<h2>Фокусын зай ба харах өнцөг</h2>
<p>Дэлгэц (эсвэл камерын сенсор) тогтмол хэмжээтэй. <span class="m">f</span> бага бол дэлгэц нүдэнд ойр тул өргөн өнцгийг хамарна: <strong>өргөн өнцгийн линз</strong>. <span class="m">f</span> их бол нарийн өнцөг хамарна: <strong>телефото линз</strong>. Тэр өнцгийг <strong>харах өнцөг</strong> (field of view, FOV) гэнэ:</p>
<div class="eq">FOV = 2 · atan <span class="frac"><span>сенсорын өргөн</span><span>2 · <i>f</i></span></span><small>atan (арктангенс) нь налууг өнцөг болгон хувиргана</small></div>
<p>Blender-ийн анхдагч 36 мм сенсор, 50 мм линзтэй үед: FOV = 2 · atan(36 / 100) ≈ 39.6°.</p>
<div data-w="lens"></div>

<h2>Перспектив ба ортографик</h2>
<p><strong>Ортографик</strong> проекц хуваах үйлдлийг зүгээр л алгасдаг: <span class="m">x' = x</span>, <span class="m">h' = h</span>. Зай хэмжээг өөрчлөхөө больж, параллель шугамууд үүрд параллель хэвээр үлдэнэ. Байгалийн бус харагдах ч нарийн загварчлал, техникийн зураг, изометрик тоглоомын график, хажуугийн харагдацад төгс тохирно.</p>
${box('try', 'mn', `<ul><li><b>Ортографик</b> руу шилж: бүх багана ижил хэмжээтэй, шалны шугамууд хэзээ ч нийлэхгүй.</li>
<li>Перспектив рүү буцаад 16 мм, 200 мм-ийг туршаад үз. Өргөн өнцөг гүнийг хэтрүүлж, телефото хавтгайруулна.</li>
<li><b>Dolly zoom</b>-ыг асааж фокусын зайг хөдөлгө. Улбар шар куб ижил хэмжээтэй хэвээр байхад арын дэвсгэр сунаж, агшина. Энэ бол кинонд алдартай «Vertigo эффект». Перспективын харагдах байдал үнэндээ камерын <em>зайнаас</em> үүсдэг, фокусын зай зөвхөн тайрдаг гэдгийг харуулна.</li></ul>`)}
${box('blender', 'mn', `<ul>
<li><kbd>Numpad 5</kbd> нь viewport-ийг Perspective ба Orthographic хооронд шилжүүлнэ. <kbd>Numpad 1</kbd>, <kbd>3</kbd>, <kbd>7</kbd> нь урд, хажуу, дээрээс харагдацыг өгнө (автоматаар ортографик болно).</li>
<li>Камерыг сонгоод <b>Object Data Properties</b> (ногоон камерын дүрс) ▸ <b>Lens</b>-ийг нээ. Тэнд <b>Type</b> (Perspective / Orthographic / Panoramic), мм-ээр <b>Focal Length</b> (анхдагч 50 мм), <b>Camera</b> хэсэгт <b>Sensor</b> хэмжээ (анхдагч 36 мм) бий. Ортографик камер фокусын зайн оронд <b>Orthographic Scale</b> ашиглана.</li>
<li>Viewport ч мөн өөрийн линзтэй: <kbd>N</kbd> ▸ <b>View</b> ▸ <b>Focal Length</b>.</li>
<li><kbd>Numpad 0</kbd> идэвхтэй камераар харна. Рендер яг үүнийг харуулна.</li></ul>`)}
${box('key', 'mn', `<p>Проекц = гүнд хуваах. Фокусын зай, харах өнцөг, томруулалт, ортографик бүгд <span class="m">h' = f·h / d</span>-ийн хувилбарууд.</p>`)}`,

    ja: `
<h2>目に向かって線を引く</h2>
<p>物体のあらゆる点から出た光は、まっすぐ目（またはカメラのレンズ）に入ってきます。どこに届くかは、光がやってくる<em>方向</em>だけで決まります。つまり、3Dの点が画面のどこに映るかを知るには、点から目までまっすぐ線を引き、目の前にある想像上の窓とどこで交わるかを見ればよいのです。この窓を<strong>像平面</strong>（イメージプレーン）と呼びます。それがあなたの画面です。</p>
<div data-w="projection3d"></div>
${box('try', 'ja', `<p><b>奥行き</b>で立方体を遠ざけると、スクリーン上の像は小さくなります。近づけると大きくなり、しかも奥の面が手前の面より速く小さくなります。これが遠近法（パース）です。ビューを回転させて、光線を横から見てみましょう。</p>`)}

<h2>数学：相似な三角形</h2>
<p>横から見てみましょう。左に目があり、そこから距離 <span class="m">f</span>（<strong>焦点距離</strong>）のところにスクリーンがあります。点は奥行き <span class="m">d</span>、高さ <span class="m">h</span> の位置にあります。点から目への光線は、角度がまったく同じ大小2つの三角形を作ります。角度が同じなら、比率も同じです：</p>
<div class="eq"><span class="frac"><span><i>h'</i></span><span><i>f</i></span></span> = <span class="frac"><span><i>h</i></span><span><i>d</i></span></span> &nbsp;&nbsp;⟹&nbsp;&nbsp; <i>h'</i> = <span class="frac"><span><i>f</i> · <i>h</i></span><span><i>d</i></span></span></div>
<p>奥行きで1回割る。たったこれだけが遠近法の秘密のすべてです。<b>2倍遠くにあるものは、半分の大きさに見える</b>。横方向も同じ式です：<span class="m">x' = f·x / d</span>。</p>
<div data-w="pinhole"></div>
${box('try', 'ja', `<p>木のてっぺんをドラッグしてみよう。<b>2倍遠くにもう1本の木</b>をオンにすると、その像はいつもちょうど半分の高さです。次に <b>f</b> を変えてみましょう。焦点距離が長いほど、すべてが大きく映ります。これがズームです。</p>`)}
${box('deep', 'ja', `<p>目の<em>うしろ</em>にある点、つまり <span class="m">d</span> がゼロやマイナスの点はどうなるでしょう？ゼロで割ることはできず、マイナスのdで割ると点が上下さかさまになります。そのため、どのレンダラーもカメラのすぐ前の一定距離より近いものを切り捨てます。これを<strong>ニアクリッピング面</strong>と呼びます。第6章で出てきます。</p>`)}

<h2>焦点距離と画角</h2>
<p>スクリーン（またはカメラのセンサー）の大きさは決まっています。<span class="m">f</span> が小さいとスクリーンが目に近いので、広い角度が映ります。これが<strong>広角レンズ</strong>です。<span class="m">f</span> が大きいと狭い角度しか映りません。これが<strong>望遠レンズ</strong>です。この角度を<strong>画角</strong>（FOV、視野角）といいます：</p>
<div class="eq">FOV = 2 · atan <span class="frac"><span>センサー幅</span><span>2 · <i>f</i></span></span><small>atan（アークタンジェント）は傾きを角度に変える関数</small></div>
<p>Blenderの初期設定（36 mmセンサー、50 mmレンズ）なら：FOV = 2 · atan(36 / 100) ≈ 39.6°。</p>
<div data-w="lens"></div>

<h2>透視投影と平行投影</h2>
<p><strong>平行投影</strong>（正投影、オルソグラフィック）は、割り算を省くだけです：<span class="m">x' = x</span>、<span class="m">h' = h</span>。距離によって大きさが変わらず、平行な線はどこまでも平行のまま。不自然に見えますが、正確なモデリング、図面、アイソメトリックなゲームアート、横からの図にぴったりです。</p>
${box('try', 'ja', `<ul><li><b>平行投影</b>に切り替えると、柱はすべて同じ大きさになり、床の線は決して交わりません。</li>
<li>透視投影に戻して、16 mm と 200 mm を試してみよう。広角は奥行きを強調し、望遠は平たくします。</li>
<li><b>ドリーズーム</b>をオンにして焦点距離を動かすと、オレンジの立方体は同じ大きさのまま、背景が伸びたり縮んだりします。映画で有名な「めまい（Vertigo）ショット」です。遠近感の見え方は本当はカメラの<em>距離</em>で決まり、焦点距離は切り取る範囲を変えているだけだとわかります。</li></ul>`)}
${box('blender', 'ja', `<ul>
<li><kbd>テンキー5</kbd>でビューポートの透視投影（Perspective）と平行投影（Orthographic）を切り替えます。<kbd>テンキー1</kbd>・<kbd>3</kbd>・<kbd>7</kbd>で正面・側面・上面ビュー（自動的に平行投影になります）。</li>
<li>カメラを選んで <b>Object Data Properties</b>（緑のカメラアイコン）▸ <b>Lens</b> を開くと、<b>Type</b>（Perspective / Orthographic / Panoramic）、mm単位の <b>Focal Length</b>（初期値50 mm）、<b>Camera</b> の項目に <b>Sensor</b> サイズ（初期値36 mm）があります。平行投影カメラは焦点距離の代わりに <b>Orthographic Scale</b> を使います。</li>
<li>ビューポートにも独自のレンズがあります：<kbd>N</kbd> ▸ <b>View</b> ▸ <b>Focal Length</b>。</li>
<li><kbd>テンキー0</kbd>でアクティブカメラから見た視点になります。レンダリングされるのはまさにこの画です。</li></ul>`)}
${box('key', 'ja', `<p>投影＝奥行きで割ること。焦点距離・画角・ズーム・平行投影は、どれも <span class="m">h' = f·h / d</span> のバリエーションです。</p>`)}`,
  };

  APP.chapter({
    id: 'projection',
    num: 3,
    part: 1,
    title: { en: 'Projection: 3D → 2D', mn: 'Проекц: 3D → 2D', ja: '投影：3D → 2D' },
    lead: {
      en: 'The single division that turns a 3D world into a flat picture.',
      mn: '3D ертөнцийг хавтгай зураг болгодог ганц хуваах үйлдэл.',
      ja: '3Dの世界を平らな絵に変える、たった1回の割り算。',
    },
    blurb: { en: 'Similar triangles, focal length, FOV, ortho.', mn: 'Төсөөтэй гурвалжин, фокусын зай, FOV, орто.', ja: '相似な三角形・焦点距離・画角・平行投影。' },
    body,
    widgets: { projection3d, pinhole, lens },
  });
})();
