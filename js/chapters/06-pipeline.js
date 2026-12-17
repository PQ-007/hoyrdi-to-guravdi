(function () {
  const { UI, L, box } = APP;
  const C = UI.C;
  const h = UI.h;

  const STAGES = [
    { en: '1 · Object (local)', mn: '1 · Объект (локал)', ja: '1・オブジェクト（ローカル）' },
    { en: '2 · World', mn: '2 · Ертөнц', ja: '2・ワールド' },
    { en: '3 · View (camera)', mn: '3 · Харагдац (камер)', ja: '3・ビュー（カメラ）' },
    { en: '4 · NDC (after ÷w)', mn: '4 · NDC (÷w-ийн дараа)', ja: '4・NDC（÷w のあと）' },
    { en: '5 · Screen', mn: '5 · Дэлгэц', ja: '5・スクリーン' },
  ];

  // ------------------------------------------------------------------ widget: the whole pipeline
  function pipeline(el) {
    el.classList.add('wf', 'wf-stack');
    const views = h('div', { class: 'pl-views' });
    const left = h('div'), right = h('div');
    const c1 = h('canvas'), c2 = h('canvas');
    left.append(c1, h('div', { class: 'pl-tag', id: 'pl-tag-l' }));
    right.append(c2, h('div', { class: 'pl-tag' }, L({ en: 'What the camera sees (1920 × 1080)', mn: 'Камерын харж буй зүйл (1920 × 1080)', ja: 'カメラに映る画（1920 × 1080）' })));
    views.append(left, right);
    const panel = h('div', { class: 'wf-panel' });
    const controls = h('div', { class: 'wf-controls' }), readout = h('div', { class: 'wf-readout' });
    panel.append(controls, readout);
    el.append(h('div', { class: 'wf-body' }, views, panel));
    el.querySelector('.wf-body').style.gridTemplateColumns = '1fr';
    const tagL = left.querySelector('.pl-tag');

    const god = new View3D(c1, { aspect: 1.15, dist: 17, yaw: -1.25, pitch: 0.55, target: [0, 0, 0.5], far: 400 });
    const cam = new View3D(c2, { aspect: 16 / 9, interactive: false });
    cam.g.aspect = 16 / 9;

    let stage = 1, cur = 1;
    let cyaw = -100 * DEG, cheight = 2.6, cdist = 7.5, mm = 35, near = 0.5, far = 14;
    UI.seg(controls, { label: { en: 'Coordinate space (click through them)', mn: 'Координатын орон зай (дараалан дар)', ja: '座標空間（順番にクリック）' }, options: STAGES.map((s, i) => [i, s]), value: 1, onChange: (v) => (stage = v) });
    const grid = h('div', { style: 'display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:8px 18px' });
    controls.append(grid);
    UI.slider(grid, { label: { en: 'Camera orbit', mn: 'Камерын тойрог', ja: 'カメラの周回' }, min: -180, max: 180, step: 1, value: -100, digits: 0, unit: '°', onInput: (v) => (cyaw = v * DEG) });
    UI.slider(grid, { label: { en: 'Camera height', mn: 'Камерын өндөр', ja: 'カメラの高さ' }, min: 0.3, max: 7, step: 0.1, value: cheight, digits: 1, unit: ' m', onInput: (v) => (cheight = v) });
    UI.slider(grid, { label: { en: 'Camera distance', mn: 'Камерын зай', ja: 'カメラの距離' }, min: 3, max: 12, step: 0.1, value: cdist, digits: 1, unit: ' m', onInput: (v) => (cdist = v) });
    UI.slider(grid, { label: { en: 'Focal length', mn: 'Фокусын зай', ja: '焦点距離' }, min: 14, max: 120, step: 1, value: mm, digits: 0, unit: ' mm', onInput: (v) => (mm = v) });
    UI.slider(grid, { label: 'Clip Start (near)', min: 0.1, max: 8, step: 0.1, value: near, digits: 1, unit: ' m', color: C.cyan, onInput: (v) => (near = v) });
    UI.slider(grid, { label: 'Clip End (far)', min: 3, max: 25, step: 0.1, value: far, digits: 1, unit: ' m', color: C.cyan, onInput: (v) => (far = Math.max(v, near + 0.5)) });

    const houseMesh = Mesh.merge(Mesh.box(0, 0, 0.5, 0.5, 0.5, 0.5), { v: [[-0.62, -0.62, 1], [0.62, -0.62, 1], [0.62, 0.62, 1], [-0.62, 0.62, 1], [0, 0, 1.65]], f: [[0, 3, 2, 1], [0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4]] });
    const objs = [
      { mesh: houseMesh, M: M4.rotZ(0.4), color: (i) => (i < 6 ? '#d8c6a2' : '#c4544f') },
      { mesh: Mesh.cube(0.5), M: M4.chain(M4.translate(2.4, 1.6, 0.5), M4.rotZ(0.6)), color: '#5fa8ff' },
      { mesh: Mesh.uvSphere(14, 8, 0.7), M: M4.translate(-2.2, 1.4, 0.7), color: '#7fd17f' },
      { mesh: Mesh.cylinder(10, 0.4, 3), M: M4.translate(0.8, 6.5, 1.5), color: '#c08fff' },
    ];
    const TIP = [0, 0, 1.65]; // the vertex we follow (roof tip of the house)
    const ASPECT = 16 / 9;

    // where to draw a point in the left view, for stage k
    function disp(k, local, M, V, P) {
      if (k === 0) return local;
      const wp = M ? M4.point(M, local) : local;
      if (k === 1) return wp;
      if (k === 2) {
        const v = M4.point(V, wp);
        return [v[0], -v[2], v[1]];
      }
      const c = M4.mulVec(M4.mul(P, V), [wp[0], wp[1], wp[2], 1]);
      const ww = Math.max(c[3], 0.02);
      const n = [c[0] / ww, c[1] / ww, c[2] / ww].map((x) => clamp(x, -6, 6));
      if (k === 3) return [n[0] * 2, (n[2] + 1) * 2 + 1, n[1] * 2];
      return [n[0] * 2 * ASPECT, 1, n[1] * 2];
    }
    const mix = (a, b, t) => V3.lerp(a, b, t);
    const CENTERS = [[0, 0, 0.6], [0, 0.5, 0.6], [0, 4, 0], [0, 3, 0], [0, 1, 0]];
    const DISTS = [9, 17, 16, 13, 11];

    APP.anim(el, (t, dt) => {
      cur += clamp(stage - cur, -dt * 1.6, dt * 1.6);
      const k0 = Math.floor(cur + 1e-6), k1 = Math.min(4, k0 + 1), tt = smoothstep(clamp(cur - k0, 0, 1));
      const D = (local, M) => {
        const a = disp(k0, local, M, V, P);
        return tt > 0 && k1 !== k0 ? mix(a, disp(k1, local, M, V, P), tt) : a;
      };
      // camera matrices
      const camPos = [cdist * Math.cos(cyaw), cdist * Math.sin(cyaw), cheight];
      const V = M4.lookAt(camPos, [0, 0.6, 0.7]);
      const fovX = 2 * Math.atan(18 / mm), fovY = 2 * Math.atan(Math.tan(fovX / 2) / ASPECT);
      const P = M4.perspective(fovY, ASPECT, near, far);
      const VP = M4.mul(P, V), invVP = M4.invert(VP);

      // ----- left: god view
      god.target = mix(CENTERS[k0], CENTERS[k1], tt);
      if (!god.dragging && god._autoDist !== false) god.dist = lerp(DISTS[k0], DISTS[k1], tt);
      god.update(dt);
      god.begin();
      if (cur < 1.5) god.grid(5);
      else {
        // in camera-based spaces draw small axes at the new origin
        god.axes(0.8, true, [0, 0, 0], 2);
      }
      god.zmesh(objs.map((o) => ({ mesh: { v: o.mesh.v.map((p) => D(p, o.M)), f: o.mesh.f }, cull: false, color: o.color })));
      // frustum (only meaningful from world space onwards)
      if (cur > 0.6) {
        const alpha = clamp((cur - 0.6) * 2.5, 0, 1);
        const corners = [];
        for (const z of [-1, 1]) for (const y of [-1, 1]) for (const x of [-1, 1]) {
          const c = M4.mulVec(invVP, [x, y, z, 1]);
          corners.push([c[0] / c[3], c[1] / c[3], c[2] / c[3]]);
        }
        const dc = corners.map((p) => D(p, null));
        const E = [[0, 1], [2, 3], [0, 2], [1, 3], [4, 5], [6, 7], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
        E.forEach(([a, b], i) => god.line(dc[a], dc[b], `rgba(79,227,227,${(i < 4 ? 0.95 : 0.6) * alpha})`, i < 4 ? 2 : 1.2));
        if (cur < 2.95) {
          const cp = D(camPos, null);
          [0, 1, 2, 3].forEach((i) => god.line(cp, dc[i], `rgba(255,224,102,${0.5 * alpha})`, 1, [3, 3]));
          god.dot(cp, 6, C.yellow, '#000');
          god.label(cp, L({ en: 'camera', mn: 'камер', ja: 'カメラ' }), C.yellow);
        }
        if (cur > 0.9 && cur < 3.2) god.label(dc[0], 'near', C.cyan, { dx: -30, dy: 12 });
        if (cur > 0.9 && cur < 3.2) god.label(dc[4], 'far', C.cyan, { dx: -24, dy: 12 });
      }
      const tipD = D(TIP, objs[0].M);
      god.dot(tipD, 5, C.yellow, '#000');
      tagL.textContent = L(STAGES[Math.round(cur)]);

      // ----- right: camera view (real projection, with near/far clipping)
      cam.update(0);
      cam.view = V;
      cam.proj = P;
      cam.vp = VP;
      cam.eyePos = camPos;
      cam.near = near;
      const ctx2 = cam.begin('#1b1e23');
      cam.grid(6);
      cam.zmesh(objs.map((o) => ({ mesh: o.mesh, M: o.M, color: o.color })), { clipZ: true });
      const wTip = M4.point(objs[0].M, TIP);
      const clip = M4.mulVec(VP, [...wTip, 1]);
      const ndc = clip.slice(0, 3).map((x) => x / clip[3]);
      const sp = cam.project(wTip);
      if (sp) {
        UI.draw.dot(ctx2, sp.x, sp.y, 5, C.yellow, '#000');
        UI.draw.text(ctx2, `(${Math.round(((ndc[0] + 1) / 2) * 1920)}, ${Math.round(((1 - ndc[1]) / 2) * 1080)}) px`, sp.x + 9, sp.y - 10, C.yellow, { size: 11, bg: 'rgba(15,17,20,.8)' });
      }

      // ----- readout: follow one vertex through every space
      const wv = M4.mulVec(objs[0].M, [...TIP, 1]);
      const vv = M4.mulVec(V, wv);
      const f = (a) => '(' + a.map((x) => UI.f(x, 2)).join(', ') + ')';
      const rows = [
        [STAGES[0], f([...TIP, 1]), ''],
        [STAGES[1], f(wv), 'M ×'],
        [STAGES[2], f(vv), 'V ×'],
        [{ en: '   clip', mn: '   clip', ja: '   クリップ' }, f(clip), 'P ×'],
        [STAGES[3], f(ndc), '÷ w'],
        [STAGES[4], `(${Math.round(((ndc[0] + 1) / 2) * 1920)}, ${Math.round(((1 - ndc[1]) / 2) * 1080)}) px, depth ${UI.f(ndc[2], 3)}`, '→ px'],
      ];
      const on = Math.round(cur);
      const onRow = [0, 1, 2, 4, 5][on];
      readout.innerHTML = `<div class="ro-h">${L({ en: 'Following the yellow vertex (the roof tip) through every space', mn: 'Шар оройг (дээврийн оройг) бүх орон зайгаар дагах нь', ja: '黄色の頂点（屋根の先）をすべての空間で追いかける' })}</div>
      <table class="pl-table">${rows.map((r, i) => `<tr class="${i === onRow || (on === 3 && i === 3) ? 'on' : ''}"><td>${L(r[0])}</td><td style="color:var(--accent)">${r[2]}</td><td>${r[1]}</td></tr>`).join('')}</table>
      <div style="display:flex;flex-wrap:wrap;gap:10px 22px;margin-top:10px;align-items:center">
        <div><div class="ro-h">${L({ en: 'View matrix V = camera⁻¹', mn: 'Харагдацын матриц V = камер⁻¹', ja: 'ビュー行列 V = カメラ⁻¹' })}</div>${UI.mat(M4.rows(V), { cell: (r, c) => (r === 3 ? 'dim' : c === 3 ? 'ct' : '') })}</div>
        <div><div class="ro-h">${L({ en: 'Projection matrix P', mn: 'Проекцын матриц P', ja: '投影行列 P' })}</div>${UI.mat(M4.rows(P), { cell: (r, c) => (r === 3 && c === 2 ? 'hl' : r === 3 ? 'dim' : '') })}</div>
      </div>
      <p style="font-size:12.5px;color:var(--dim);margin:8px 0 0">${L({ en: 'The highlighted −1 in P copies the depth into w. Dividing by w afterwards is the perspective divide from chapter 3.', mn: 'P доторх тодруулсан −1 нь гүнийг w руу хуулна. Дараа нь w-д хуваах нь 3-р бүлгийн перспектив хуваалт.', ja: 'Pの強調した −1 が奥行きをwにコピーします。そのあとwで割るのが、第3章の「奥行きで割る」処理です。' })}</p>`;
    });
  }

  // ------------------------------------------------------------------ text
  const pEq = `<div class="eq">P = ${UI.mat([['s / aspect', '0', '0', '0'], ['0', 's', '0', '0'], ['0', '0', '(f+n) / (n−f)', '2fn / (n−f)'], ['0', '0', '<span class="acc">−1</span>', '0']])}<small>s = 1 / tan(FOV / 2) · n = near (Clip Start) · f = far (Clip End)</small></div>`;
  const chainEq = `<div class="eq" style="font-size:1.1em">pixel ⟵ <span class="acc">viewport</span> ⟵ NDC ⟵ <span class="acc">÷ w</span> ⟵ <i>P</i> · <i>V</i> · <i>M</i> · vertex</div>`;

  const body = {
    en: `
<h2>The camera is an object too</h2>
<p>So far our camera sat at the origin looking straight ahead. In Blender the camera is an object like any other: you move and rotate it, so it has its own matrix. How do we get a picture from a camera that is somewhere else, pointing in some direction?</p>
<p>The trick: instead of moving the camera, <strong>move the whole world the opposite way</strong>, until the camera ends up at the origin looking straight down its axis. If the camera is 5 m to the right, shift everything 5 m to the left. If the camera is turned 30°, turn the world −30°. That “opposite” of the camera's matrix is its <strong>inverse</strong>, and it is called the <strong>view matrix</strong>:</p>
<div class="eq"><i>V</i> = (<i>M</i><sub>camera</sub>)<sup>−1</sup><small>the inverse undoes a matrix: M⁻¹ · M = I, the “do nothing” identity matrix</small></div>
<p>Remember the first demo in this guide: when you orbited, only the screen numbers changed. The camera's matrix changed; the cube's didn't.</p>

<h2>The graphics pipeline: five coordinate spaces</h2>
<p>Every vertex of every object goes through the same chain of matrix multiplications. Each step moves it into a new <strong>space</strong>, meaning a new coordinate system:</p>
<ol>
<li><b>Object (local) space</b>: the coordinates stored in the mesh, measured from the object's own origin. Every object thinks it is at the center of the world.</li>
<li><b>World space</b>: after the model matrix <span class="m">M</span> (chapter 5). All objects share one coordinate system.</li>
<li><b>View (camera) space</b>: after the view matrix <span class="m">V</span>. The camera is at (0, 0, 0), looking along its −Z axis, with Y pointing up.</li>
<li><b>Clip space → NDC</b>: after the projection matrix <span class="m">P</span> and then the <strong>perspective divide</strong> by <span class="m">w</span>. Everything the camera can see is squeezed into a cube from −1 to +1 on every axis. These are the <strong>normalized device coordinates</strong>.</li>
<li><b>Screen space</b>: NDC is stretched to the pixel size of the window or the render, for example 1920 × 1080.</li>
</ol>
${chainEq}
<div data-w="pipeline"></div>
${box('try', 'en', `<ul><li>Click through the five spaces and watch the scene morph. In <b>Object</b> space, all objects sit on top of each other at the origin.</li>
<li>In <b>View</b> space, the camera is the center of everything and the world has moved around it.</li>
<li>In <b>NDC</b>, the pyramid-shaped field of view (the cyan <em>frustum</em>) is squashed into a perfect cube, and the objects get distorted: near things are blown up and far things squeezed. That squashing <em>is</em> perspective.</li>
<li>Move <b>Clip Start</b> and <b>Clip End</b> until parts of the objects disappear in the camera view on the right.</li></ul>`)}

<h2>What the projection matrix really does</h2>
<p>In chapter 3, perspective meant “divide by depth”. But a matrix can only multiply and add; it can't divide! So the projection matrix uses another trick. It copies the depth into the fourth coordinate, <span class="m">w</span>: that is what the −1 in its bottom row does. Then the graphics card divides x, y and z by w as a separate fixed step, the <strong>perspective divide</strong>. It is the division from chapter 3, done in hardware.</p>
${pEq}
<p>The third row maps depth so that the near plane lands on −1 and the far plane on +1. That value ends up in the <strong>depth buffer</strong> (chapter 7). Notice that depth is not spread evenly: most of the precision is used up close to the near plane.</p>

<h2>Clipping and the frustum</h2>
<p>The region a perspective camera can see is a pyramid with its tip cut off, called the <strong>view frustum</strong>. Its sides are the edges of the picture. Its front is the <strong>near clipping plane</strong> (Clip Start) and its back is the <strong>far clipping plane</strong> (Clip End). Triangles outside it are thrown away, or <em>clipped</em>, before any pixel is drawn. That saves work and avoids dividing by zero for things behind the camera.</p>
${box('blender', 'en', `<ul>
<li>Camera properties ▸ <b>Lens</b> ▸ <b>Clip Start / Clip End</b> set the near and far planes of the render camera.</li>
<li>The viewport has its own pair: <kbd>N</kbd> ▸ <b>View</b> ▸ <b>Clip Start / End</b>. If parts of your model vanish when you zoom in close, or a huge scene flickers, these values are the cause. A very small Clip Start wastes depth precision and causes <b>z-fighting</b>: flickering where two surfaces overlap.</li>
<li><kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>Numpad 0</kbd> moves the active camera to your current view. <b>View ▸ Navigation ▸ Fly / Walk</b> lets you steer it like a game.</li>
<li><b>Output Properties ▸ Format ▸ Resolution</b> is the size of screen space (stage 5), for example 1920 × 1080 px.</li>
<li>A camera with a <b>Track To</b> or <b>Damped Track</b> constraint always aims at a target object: Blender builds the rotation part of the camera matrix for you. That is the same “look at” function this guide's code uses.</li></ul>`)}
${box('key', 'en', `<p>Every vertex: local → <b>M</b> → world → <b>V</b> (= camera⁻¹) → view → <b>P</b> → clip → <b>÷w</b> → NDC → <b>viewport</b> → pixels. The GPU does this for millions of vertices, 60 or more times per second.</p>`)}`,

    mn: `
<h2>Камер ч бас объект</h2>
<p>Одоог хүртэл манай камер эх цэг дээр сууж, шууд урагшаа харж байсан. Blender-т камер бусад объекттой адил: та түүнийг зөөж, эргүүлдэг тул өөрийн матрицтай. Өөр газар байрлаж, өөр зүг рүү харсан камераас зургийг яаж гаргах вэ?</p>
<p>Заль нь: камерыг хөдөлгөхийн оронд <strong>бүх ертөнцийг эсрэг тийш нь хөдөлгөнө</strong>. Камер эх цэг дээр очиж, тэнхлэгийнхээ дагуу шууд харах хүртэл. Хэрэв камер баруун тийш 5 м байвал бүх зүйлийг зүүн тийш 5 м шилжүүлнэ. Камер 30° эргэсэн бол ертөнцийг −30° эргүүлнэ. Камерын матрицын тэр «эсрэг» нь түүний <strong>урвуу</strong> (inverse) матриц бөгөөд <strong>харагдацын матриц</strong> (view matrix) гэж нэрлэгдэнэ:</p>
<div class="eq"><i>V</i> = (<i>M</i><sub>camera</sub>)<sup>−1</sup><small>урвуу матриц нь матрицыг буцаана: M⁻¹ · M = I, «юу ч хийхгүй» нэгж матриц</small></div>
<p>Энэ гарын авлагын эхний жишээг сана: тойрон эргэхэд зөвхөн дэлгэцийн тоонууд өөрчлөгдсөн. Камерын матриц өөрчлөгдсөн, кубынх өөрчлөгдөөгүй.</p>

<h2>Графикийн дамжлага (pipeline): таван координатын орон зай</h2>
<p>Объект бүрийн орой бүр матриц үржих ижил гинжийг дамждаг. Алхам бүр түүнийг шинэ <strong>орон зай</strong> буюу шинэ координатын систем рүү шилжүүлнэ:</p>
<ol>
<li><b>Объектын (локал) орон зай</b>: мешид хадгалагдсан, объектын өөрийн эх цэгээс хэмжсэн координат. Объект бүр өөрийгөө ертөнцийн төвд байна гэж боддог.</li>
<li><b>Ертөнцийн орон зай</b>: загварын матриц <span class="m">M</span>-ийн (5-р бүлэг) дараа. Бүх объект нэг координатын системийг хуваалцана.</li>
<li><b>Харагдацын (камерын) орон зай</b>: харагдацын матриц <span class="m">V</span>-ийн дараа. Камер (0, 0, 0)-д байрлаж, өөрийн −Z тэнхлэгийн дагуу харна, Y дээшээ заана.</li>
<li><b>Clip орон зай → NDC</b>: проекцын матриц <span class="m">P</span>, дараа нь <span class="m">w</span>-д хуваах <strong>перспектив хуваалтын</strong> дараа. Камерын харж чадах бүх зүйл тэнхлэг бүр дээр −1-ээс +1 хүртэлх кубэд шахагдана. Үүнийг <strong>нормчилсон төхөөрөмжийн координат</strong> (NDC) гэнэ.</li>
<li><b>Дэлгэцийн орон зай</b>: NDC-г цонх эсвэл рендерийн пикселийн хэмжээ рүү, жишээ нь 1920 × 1080 болгон сунгана.</li>
</ol>
${chainEq}
<div data-w="pipeline"></div>
${box('try', 'mn', `<ul><li>Таван орон зайг дараалан дарж, үзэгдэл хэрхэн хувирахыг хар. <b>Объект</b> орон зайд бүх объект эх цэг дээр бие бие дээрээ давхцан сууна.</li>
<li><b>Харагдац</b> орон зайд камер бүх зүйлийн төв болж, ертөнц түүнийг тойрон хөдөлсөн байна.</li>
<li><b>NDC</b>-д пирамид хэлбэрийн харах талбай (цэнхэр <em>frustum</em>) төгс куб болж шахагдах ба объектууд гажина: ойрын зүйлс томорч, холын зүйлс шахагдана. Тэр шахалт <em>бол</em> перспектив юм.</li>
<li><b>Clip Start</b>, <b>Clip End</b>-ийг хөдөлгөж баруун талын камерын харагдацад объектын хэсгүүд алга болохыг хар.</li></ul>`)}

<h2>Проекцын матриц үнэндээ юу хийдэг вэ</h2>
<p>3-р бүлэгт перспектив гэдэг нь «гүнд хуваах» байсан. Гэвч матриц зөвхөн үржиж, нэмж чадна, хувааж чадахгүй! Тиймээс проекцын матриц өөр заль хэрэглэдэг. Гүнийг дөрөв дэх координат <span class="m">w</span> руу хуулна: доод мөрний −1 үүнийг хийдэг. Дараа нь график карт x, y, z-г w-д хуваах тусдаа тогтмол алхмыг хийнэ. Энэ бол <strong>перспектив хуваалт</strong>: 3-р бүлгийн хуваалтыг техник хангамж гүйцэтгэж буй нь.</p>
${pEq}
<p>Гурав дахь мөр нь гүнийг ойрын хавтгай −1, холын хавтгай +1 дээр буухаар хувиргана. Тэр утга <strong>гүний буферт</strong> (depth buffer, 7-р бүлэг) хадгалагдана. Гүн жигд тархдаггүйг анхаар: нарийвчлалын ихэнх нь ойрын хавтгайн ойролцоо зарцуулагддаг.</p>

<h2>Тайрах (clipping) ба frustum</h2>
<p>Перспектив камерын харж чадах муж бол орой нь тайрагдсан пирамид бөгөөд <strong>харах frustum</strong> гэж нэрлэгдэнэ. Хажуу талууд нь зургийн ирмэгүүд. Урд тал нь <strong>ойрын тайрах хавтгай</strong> (Clip Start), ар тал нь <strong>холын тайрах хавтгай</strong> (Clip End). Түүнээс гадуурх гурвалжнууд пиксел зурагдахаас өмнө хаягдана, өөрөөр хэлбэл <em>тайрагдана</em>. Ингэснээр ажил хэмнэгдэж, камерын ард байгаа зүйлсийг тэгд хуваах асуудлаас зайлсхийнэ.</p>
${box('blender', 'mn', `<ul>
<li>Камерын тохиргоо ▸ <b>Lens</b> ▸ <b>Clip Start / Clip End</b> нь рендерийн камерын ойрын, холын хавтгайг тогтооно.</li>
<li>Viewport өөрийн хостой: <kbd>N</kbd> ▸ <b>View</b> ▸ <b>Clip Start / End</b>. Ойртон томруулахад загварын хэсэг алга болох, эсвэл том үзэгдэл анивчих бол эдгээр утга л шалтгаан. Хэт бага Clip Start гүний нарийвчлалыг үрж, <b>z-fighting</b> үүсгэнэ: хоёр гадаргуу давхцсан газарт анивчина.</li>
<li><kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>Numpad 0</kbd> идэвхтэй камерыг таны одоогийн харагдац руу зөөнө. <b>View ▸ Navigation ▸ Fly / Walk</b> нь тоглоом шиг удирдах боломж олгоно.</li>
<li><b>Output Properties ▸ Format ▸ Resolution</b> бол дэлгэцийн орон зайн (5-р үе шат) хэмжээ, жишээ нь 1920 × 1080 px.</li>
<li><b>Track To</b> эсвэл <b>Damped Track</b> хязгаарлалттай (constraint) камер үргэлж зорилтот объект руу чиглэнэ: Blender камерын матрицын эргэлтийн хэсгийг автоматаар бүтээнэ. Энэ гарын авлагын код ашигладаг «look at» функцтэй яг ижил.</li></ul>`)}
${box('key', 'mn', `<p>Орой бүр: локал → <b>M</b> → ертөнц → <b>V</b> (= камер⁻¹) → харагдац → <b>P</b> → clip → <b>÷w</b> → NDC → <b>viewport</b> → пиксел. GPU үүнийг сая сая оройд секундэд 60 ба түүнээс олон удаа хийдэг.</p>`)}`,

    ja: `
<h2>カメラもオブジェクトのひとつ</h2>
<p>ここまでのカメラは原点にいて、まっすぐ前を見ていました。Blenderのカメラはほかのオブジェクトと同じで、動かしたり回したりできるので、自分の行列を持っています。どこか別の場所から、別の方向を向いたカメラの画を、どうやって作るのでしょう？</p>
<p>仕掛けはこうです。カメラを動かす代わりに、<strong>世界全体を逆向きに動かす</strong>のです。カメラが原点に来て、自分の軸に沿ってまっすぐ見る状態になるまで。カメラが右に5 mあるなら、すべてを左に5 mずらす。カメラが30°回っているなら、世界を−30°回す。カメラ行列のこの「逆」が<strong>逆行列</strong>で、<strong>ビュー行列</strong>と呼ばれます：</p>
<div class="eq"><i>V</i> = (<i>M</i><sub>camera</sub>)<sup>−1</sup><small>逆行列は行列を打ち消す：M⁻¹ · M = I（「何もしない」単位行列）</small></div>
<p>このガイドの最初のデモを思い出してください。視点を回したとき、変わったのは画面の数値だけでした。変わったのはカメラの行列で、立方体の行列ではなかったのです。</p>

<h2>グラフィックスパイプライン：5つの座標空間</h2>
<p>すべてのオブジェクトのすべての頂点は、同じ行列のかけ算の鎖を通ります。各ステップで、頂点は新しい<strong>空間</strong>（新しい座標系）に移ります：</p>
<ol>
<li><b>オブジェクト（ローカル）空間</b>：メッシュに保存されている、オブジェクト自身の原点から測った座標。どのオブジェクトも自分が世界の中心にいると思っています。</li>
<li><b>ワールド空間</b>：モデル行列 <span class="m">M</span>（第5章）をかけたあと。すべてのオブジェクトが1つの座標系を共有します。</li>
<li><b>ビュー（カメラ）空間</b>：ビュー行列 <span class="m">V</span> をかけたあと。カメラは (0, 0, 0) にあり、自分の−Z軸の方向を見て、Yが上です。</li>
<li><b>クリップ空間 → NDC</b>：投影行列 <span class="m">P</span> をかけ、そのあと <span class="m">w</span> で割る<strong>透視除算</strong>をしたあと。カメラに見えるものすべてが、各軸−1〜+1の立方体に押し込まれます。これを<strong>正規化デバイス座標</strong>（NDC）といいます。</li>
<li><b>スクリーン空間</b>：NDCを、ウィンドウやレンダリング画像のピクセルサイズ（例：1920 × 1080）に引き伸ばしたもの。</li>
</ol>
${chainEq}
<div data-w="pipeline"></div>
${box('try', 'ja', `<ul><li>5つの空間を順にクリックして、シーンが変形するのを見てみよう。<b>オブジェクト</b>空間では、すべてのオブジェクトが原点で重なっています。</li>
<li><b>ビュー</b>空間では、カメラがすべての中心になり、世界のほうがそのまわりに動いています。</li>
<li><b>NDC</b>では、ピラミッド形の視野（水色の<em>視錐台</em>）が完全な立方体に押しつぶされ、オブジェクトがゆがみます。近いものは大きく、遠いものは押し縮められます。このつぶれ方<em>こそ</em>が遠近法です。</li>
<li><b>Clip Start</b> と <b>Clip End</b> を動かして、右のカメラビューでオブジェクトの一部が消えるのを確かめよう。</li></ul>`)}

<h2>投影行列が本当にしていること</h2>
<p>第3章では、遠近法とは「奥行きで割る」ことでした。でも行列はかけ算と足し算しかできず、割り算はできません！そこで投影行列は別の仕掛けを使います。奥行きを4つ目の座標 <span class="m">w</span> にコピーするのです。一番下の行の−1がそれをしています。そのあとグラフィックスカードが、決まった別のステップとして x・y・z を w で割ります。これが<strong>透視除算</strong>、つまり第3章の割り算をハードウェアでやっているのです。</p>
${pEq}
<p>3行目は、ニア面が−1、ファー面が+1になるように奥行きを変換します。この値が<strong>深度バッファ</strong>（第7章）に入ります。奥行きは均等に分布しないことに注意。精度のほとんどはニア面の近くで使われます。</p>

<h2>クリッピングと視錐台</h2>
<p>透視投影カメラが見える範囲は、先端を切り落としたピラミッドの形をしていて、<strong>視錐台</strong>（ビューフラスタム）と呼ばれます。側面は画像の端、前面は<strong>ニアクリップ面</strong>（Clip Start）、背面は<strong>ファークリップ面</strong>（Clip End）です。この外にある三角形は、ピクセルを描く前に捨てられます（<em>クリッピング</em>）。処理を省けるうえ、カメラのうしろにあるものでゼロ除算が起きるのも防げます。</p>
${box('blender', 'ja', `<ul>
<li>カメラのプロパティ ▸ <b>Lens</b> ▸ <b>Clip Start / Clip End</b> で、レンダリング用カメラのニア面とファー面を設定します。</li>
<li>ビューポートにも専用の設定があります：<kbd>N</kbd> ▸ <b>View</b> ▸ <b>Clip Start / End</b>。近づいてズームするとモデルの一部が消える、巨大なシーンがちらつく、といったときの原因はこれです。Clip Start が小さすぎると深度の精度が無駄になり、<b>Zファイティング</b>（2つの面が重なる部分のちらつき）が起きます。</li>
<li><kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>テンキー0</kbd> で、アクティブカメラを今の視点に移動します。<b>View ▸ Navigation ▸ Fly / Walk</b> でゲームのように操縦できます。</li>
<li><b>Output Properties ▸ Format ▸ Resolution</b> がスクリーン空間（ステージ5）の大きさです。例：1920 × 1080 px。</li>
<li><b>Track To</b> や <b>Damped Track</b> コンストレイントをつけたカメラは、いつもターゲットのオブジェクトを向きます。Blenderがカメラ行列の回転部分を自動で作ってくれるのです。このガイドのコードで使っている「look at」関数と同じものです。</li></ul>`)}
${box('key', 'ja', `<p>すべての頂点は：ローカル → <b>M</b> → ワールド → <b>V</b>（＝カメラ⁻¹）→ ビュー → <b>P</b> → クリップ → <b>÷w</b> → NDC → <b>ビューポート変換</b> → ピクセル。GPUはこれを何百万もの頂点に対して、1秒に60回以上行っています。</p>`)}`,
  };

  APP.chapter({
    id: 'pipeline',
    num: 6,
    part: 1,
    title: { en: 'Camera & the graphics pipeline', mn: 'Камер ба графикийн дамжлага', ja: 'カメラとグラフィックスパイプライン' },
    lead: {
      en: 'Follow one vertex from the mesh file all the way to a pixel.',
      mn: 'Нэг оройг меш файлаас пиксел хүртэл дагаж үзье.',
      ja: '1つの頂点を、メッシュのデータから1つのピクセルになるまで追いかける。',
    },
    blurb: { en: 'View matrix, projection matrix, NDC, clipping.', mn: 'Харагдацын матриц, проекцын матриц, NDC, тайралт.', ja: 'ビュー行列・投影行列・NDC・クリッピング。' },
    body,
    widgets: { pipeline },
  });
})();
