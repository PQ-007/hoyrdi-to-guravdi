(function () {
  const { UI, L, box } = APP;
  const C = UI.C;
  const h = UI.h;
  const f2 = (v) => UI.f(v, 2);
  const SOCK = { geo: '#00d6a3', float: '#a1a1a1', vec: '#6363c7', int: '#598c5c' };
  const node = (title, sub, sock, val) =>
    `<div class="nd"><div class="nd-h">${title}${sub ? ` <span>· ${sub}</span>` : ''}</div><div class="nd-v"><i class="sk" style="background:${SOCK[sock]}"></i>${val}</div></div>`;

  // a hilly 6 × 6 m terrain
  const height = (x, y) => 0.9 * Noise.fbm(x * 0.32 + 3.1, y * 0.32 + 1.7, 0.3, 3) + 0.35 * Math.exp(-((x - 0.8) ** 2 + (y + 0.6) ** 2) / 1.6);
  const terrain = (() => {
    const n = 22, S = 3, v = [], f = [];
    for (let j = 0; j <= n; j++)
      for (let i = 0; i <= n; i++) {
        const x = -S + (2 * S * i) / n, y = -S + (2 * S * j) / n;
        v.push([x, y, height(x, y)]);
      }
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const a = j * (n + 1) + i;
        f.push([a, a + 1, a + n + 2], [a, a + n + 2, a + n + 1]);
      }
    return { v, f };
  })();
  const cone = (() => {
    const v = [[0, 0, 1]], f = [], n = 6;
    for (let i = 0; i < n; i++) v.push([0.35 * Math.cos((i * 2 * Math.PI) / n), 0.35 * Math.sin((i * 2 * Math.PI) / n), 0.12]);
    for (let i = 0; i < n; i++) f.push([0, 1 + i, 1 + ((i + 1) % n)]);
    f.push(Array.from({ length: n }, (_, i) => n - i));
    const trunk = Mesh.box(0, 0, 0.06, 0.06, 0.06, 0.06);
    return Mesh.merge({ v, f }, trunk);
  })();
  const rock = Mesh.uvSphere(6, 4, 0.35);

  // ------------------------------------------------------------------ widget: scatter + instance on points
  function scatter(el) {
    const w = UI.frame(el, { aspect: 0.82, hint: { en: 'drag to orbit', mn: 'чирж эргүүлнэ', ja: 'ドラッグで回転' } });
    const view = new View3D(w.canvas, { g: w.g, dist: 13, yaw: -0.9, pitch: 0.62, target: [0, 0, 0.2] });
    const st = { density: 3, seed: 0, mode: 'random', dist: 0.5, inst: 'tree', scale: 'random', align: false, spin: true };
    let pts = null, dirty = true;
    const set = (k) => (v) => ((st[k] = v), (pts = null));
    UI.slider(w.controls, { label: { en: 'Distribute · Density (points per m²)', mn: 'Distribute · Density (м² тутмын цэг)', ja: 'Distribute・Density（1 m²あたりの点）' }, min: 0.2, max: 8, step: 0.1, digits: 1, value: st.density, onInput: set('density') });
    UI.slider(w.controls, { label: 'Seed', min: 0, max: 20, step: 1, digits: 0, value: 0, onInput: set('seed') });
    UI.seg(w.controls, { label: 'Distribute Method', options: [['random', 'Random'], ['poisson', 'Poisson Disk']], value: st.mode, onChange: set('mode') });
    UI.slider(w.controls, { label: 'Distance Min', min: 0.1, max: 1.2, step: 0.05, unit: ' m', value: st.dist, onInput: set('dist') });
    UI.seg(w.controls, { label: 'Instance', options: [['points', { en: 'points only', mn: 'зөвхөн цэг', ja: '点のみ' }], ['tree', { en: 'tree', mn: 'мод', ja: '木' }], ['rock', { en: 'rock', mn: 'чулуу', ja: '岩' }]], value: st.inst, onChange: (v) => ((st.inst = v), (dirty = true)) });
    UI.seg(w.controls, {
      label: { en: 'Scale field', mn: 'Scale field', ja: 'スケールのフィールド' },
      options: [['one', { en: 'constant', mn: 'тогтмол', ja: '一定' }], ['random', 'Random Value'], ['height', { en: 'by height', mn: 'өндрөөр', ja: '高さで' }], ['slope', { en: 'by slope', mn: 'налуугаар', ja: '傾斜で' }]],
      value: st.scale,
      onChange: set('scale'),
    });
    UI.toggle(w.controls, { label: { en: 'Align Rotation to Normal', mn: 'Align Rotation to Normal (нормальд тэгшлэх)', ja: 'Align Rotation to Normal（法線に揃える）' }, onChange: (v) => ((st.align = v), (dirty = true)) });
    view.onchange = () => (dirty = true);
    w.g.onresize = () => (dirty = true);

    function faceNormal(a, b, c) {
      return V3.norm(V3.cross(V3.sub(b, a), V3.sub(c, a)));
    }
    function build() {
      const R = (() => {
        let s = 12345 + st.seed * 7919;
        return () => ((s = (Math.imul(s, 1103515245) + 12345) | 0), ((s >>> 8) & 0xffff) / 65536);
      })();
      let out = [];
      // Distribute Points on Faces: each triangle gets density × area points on average
      const dens = st.mode === 'poisson' ? Math.max(st.density, 8) : st.density;
      terrain.f.forEach(([a, b, c]) => {
        const A = terrain.v[a], B = terrain.v[b], Cc = terrain.v[c];
        const area = V3.len(V3.cross(V3.sub(B, A), V3.sub(Cc, A))) / 2, n = faceNormal(A, B, Cc);
        let k = dens * area;
        while (k > 0) {
          if (R() < Math.min(1, k)) {
            let u = R(), v = R();
            if (u + v > 1) (u = 1 - u), (v = 1 - v);
            out.push({ p: V3.add(A, V3.add(V3.scale(V3.sub(B, A), u), V3.scale(V3.sub(Cc, A), v))), n, r: R() });
          }
          k -= 1;
        }
      });
      if (st.mode === 'poisson') {
        // dart throwing: keep a point only if no kept point is closer than Distance Min
        const kept = [];
        for (const q of out) if (kept.every((k2) => Math.hypot(k2.p[0] - q.p[0], k2.p[1] - q.p[1]) >= st.dist)) kept.push(q);
        out = kept.filter((q, i) => i < st.density * 36 * 1.2);
      }
      out.forEach((q, i) => {
        q.i = i;
        const slope = 1 - q.n[2];
        q.s = st.scale === 'one' ? 1 : st.scale === 'random' ? 0.5 + q.r : st.scale === 'height' ? clamp(0.3 + 1.3 * (q.p[2] + 0.4), 0.2, 1.8) : clamp(1.4 - slope * 6, 0.15, 1.4);
        q.slope = slope;
      });
      return out;
    }
    function matrix(q) {
      const k = q.s * (st.inst === 'rock' ? 0.55 : 0.6);
      let M = M4.mul(M4.translate(...q.p), M4.rotZ(q.r * 6.283));
      if (st.align) {
        // rotate +Z onto the normal
        const n = q.n, ax = V3.cross([0, 0, 1], n), s = V3.len(ax), c = n[2];
        if (s > 1e-6) {
          const u = V3.scale(ax, 1 / s), t = 1 - c, [x, y, z] = u;
          const R = [t * x * x + c, t * x * y - s * z, t * x * z + s * y, 0, t * x * y + s * z, t * y * y + c, t * y * z - s * x, 0, t * x * z - s * y, t * y * z + s * x, t * z * z + c, 0, 0, 0, 0, 1];
          M = M4.mul(M4.translate(...q.p), M4.mul(R, M4.rotZ(q.r * 6.283)));
        }
      }
      return M4.mul(M, M4.scale(k, k, k));
    }
    let lastKey = '';
    APP.anim(el, (t, dt) => {
      if (!pts) (pts = build()), (dirty = true);
      if (!dirty && !view.dragging) return;
      dirty = false;
      view.update(dt);
      view.begin();
      const items = [{ mesh: terrain, color: (i) => '#5d6b4a' }];
      if (st.inst !== 'points') for (const q of pts) items.push({ mesh: st.inst === 'tree' ? cone : rock, M: matrix(q), color: st.inst === 'tree' ? '#e08a3a' : '#a9adb3' });
      view.zmesh(items, { light: V3.norm([0.4, -0.6, 0.9]) });
      if (st.inst === 'points') for (const q of pts) view.dot(V3.add(q.p, [0, 0, 0.02]), 2.2, C.accent);
      const key = JSON.stringify(st) + pts.length;
      if (key !== lastKey) {
        lastKey = key;
        const rows = pts.slice(0, 6).map((q) => `<tr><td>${q.i}</td><td>${f2(q.p[0])}</td><td>${f2(q.p[1])}</td><td>${f2(q.p[2])}</td><td>${f2(q.n[2])}</td><td>${f2(q.s)}</td></tr>`).join('');
        const scaleNode = { one: '1.0', random: 'Random Value (0.5 … 1.5)', height: 'Map Range (Position.z)', slope: 'Map Range (1 − Normal.z)' }[st.scale];
        w.readout.innerHTML = `<div class="nchain">
          ${node('Group Input', 'Geometry', 'geo', L({ en: 'terrain: ', mn: 'газар: ', ja: '地形：' }) + terrain.f.length + ' tris')}
          ${node('Distribute Points on Faces', st.mode === 'poisson' ? 'Poisson Disk' : 'Random', 'geo', `<b>${pts.length}</b> ${L({ en: 'points', mn: 'цэг', ja: '点' })}`)}
          ${st.inst === 'points' ? '' : node('Instance on Points', `Scale ◆ ${scaleNode}${st.align ? ' · Rotation ◆ Align to Normal' : ''}`, 'geo', `${pts.length} ${L({ en: 'instances of one', mn: 'ширхэг нэг', ja: '個のインスタンス（元は1つの' })} ${st.inst === 'tree' ? L({ en: 'tree', mn: 'модны хуулбар', ja: '木）' }) : L({ en: 'rock', mn: 'чулууны хуулбар', ja: '岩）' })}`)}
          ${node('Group Output', '', 'geo', '')}</div>
          <table class="sheet"><tr><th>#</th><th>pos x</th><th>pos y</th><th>pos z</th><th>normal z</th><th>scale</th></tr>${rows}</table>`;
      }
    });
  }

  // ------------------------------------------------------------------ widget: one field, evaluated for every point
  const FIELDS = {
    index: { name: 'Index', f: (p) => p.i / (p.N - 1) },
    x: { name: 'Position X', f: (p) => p.u },
    dist: { name: { en: 'distance to centre', mn: 'төв хүртэлх зай', ja: '中心までの距離' }, f: (p) => clamp(Math.hypot(p.u - 0.5, (p.v - 0.5) * 0.6) * 1.9, 0, 1) },
    random: { name: 'Random Value', f: (p) => Noise.hash3(p.i, 7, 3) },
    noise: { name: 'Noise Texture', f: (p) => clamp(0.5 + 0.85 * Noise.fbm(p.u * 3, p.v * 2, 0.7, 3), 0, 1) },
  };
  function fieldDemo(el) {
    const w = UI.frame(el, { aspect: 1.45, hint: { en: 'hover a point', mn: 'цэг дээр хулганаа аваач', ja: '点にホバー' } });
    let fid = 'dist', lo = 0.15, hi = 1, invert = false, hover = -1;
    UI.seg(w.controls, { label: { en: 'Field plugged into Radius', mn: 'Radius-д залгасан field', ja: 'Radiusにつなぐフィールド' }, options: Object.keys(FIELDS).map((k) => [k, FIELDS[k].name]), value: fid, onChange: (v) => (fid = v) });
    UI.slider(w.controls, { label: 'Map Range · To Min', min: 0, max: 1, value: lo, onInput: (v) => (lo = v) });
    UI.slider(w.controls, { label: 'Map Range · To Max', min: 0, max: 1, value: hi, onInput: (v) => (hi = v) });
    UI.toggle(w.controls, { label: { en: 'Invert (1 − value)', mn: 'Урвуулах (1 − утга)', ja: '反転（1 − 値）' }, onChange: (v) => (invert = v) });
    const COLS = 14, ROWS = 8, N = COLS * ROWS;
    const P = [];
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) P.push({ i: j * COLS + i, N, u: (i + 0.5) / COLS, v: (j + 0.5) / ROWS });
    const val = (p) => {
      const x = FIELDS[fid].f(p);
      return invert ? 1 - x : x;
    };
    const lay = () => {
      const W = w.g.w, H = w.g.h, cw = (W - 20) / COLS, ch = (H - 20) / ROWS;
      return { cw, ch, X: (p) => 10 + p.u * COLS * cw, Y: (p) => 10 + p.v * ROWS * ch };
    };
    UI.pointer(w.canvas, {
      hover: (x, y) => {
        const Lo = lay();
        const i = Math.floor((x - 10) / Lo.cw), j = Math.floor((y - 10) / Lo.ch);
        hover = i >= 0 && j >= 0 && i < COLS && j < ROWS ? j * COLS + i : -1;
      },
      leave: () => (hover = -1),
    });
    let lastKey = '';
    APP.anim(el, () => {
      const g = w.g, ctx = g.ctx, Lo = lay();
      g.begin(C.bg);
      const R = Math.min(Lo.cw, Lo.ch) * 0.46;
      for (const p of P) {
        const x = val(p), r = (lo + (hi - lo) * x) * R;
        UI.draw.dot(ctx, Lo.X(p), Lo.Y(p), 1.2, 'rgba(255,255,255,.25)');
        UI.draw.dot(ctx, Lo.X(p), Lo.Y(p), Math.max(0.5, r), `rgb(${Math.round(60 + 195 * x)},${Math.round(70 + 96 * x)},${Math.round(90 - 13 * x)})`);
        if (p.i === hover) UI.draw.dot(ctx, Lo.X(p), Lo.Y(p), R + 3, null, '#fff');
      }
      const key = fid + lo + hi + invert + hover;
      if (key !== lastKey) {
        lastKey = key;
        const show = hover >= 0 ? [P[hover]] : [P[0], P[1], P[COLS + 3], P[N - 1]];
        const fname = L(FIELDS[fid].name);
        w.readout.innerHTML = `<div class="calc wrap">${L({ en: 'One graph, evaluated once for each of the', mn: 'Нэг граф, дараах цэг бүрт нэг удаа тооцоологдоно:', ja: '1つのグラフを、各点ごとに1回ずつ評価：' })} ${N} ${L({ en: 'points:', mn: 'цэг', ja: '点' })}</div>
          <table class="sheet"><tr><th>index</th><th>position</th><th>field</th><th>radius</th></tr>${show
            .map((p) => {
              const x = val(p);
              return `<tr${p.i === hover ? ' class="on"' : ''}><td>${p.i}</td><td>(${f2(p.u * 2 - 1)}, ${f2(1 - p.v * 2)})</td><td>${f2(x)}</td><td>${f2(lo + (hi - lo) * x)}</td></tr>`;
            })
            .join('')}</table>
          <div class="calc wrap muted">radius = To Min + (To Max − To Min) · ${fname}</div>`;
      }
    });
  }

  // ------------------------------------------------------------------ text
  const body = {
    en: `
<h2>A modifier you build yourself</h2>
<p>Chapter {{#modeling}}’s modifiers are fixed functions from a mesh to a mesh. <strong>Geometry Nodes</strong> is a modifier whose inside you build out of nodes, like the shader nodes of chapter {{#nodes}}, but working on whole geometry instead of one pixel’s colour. The tree always runs from <b>Group Input</b> (the original mesh) to <b>Group Output</b> (what you see). Everything in between is procedural: change the input mesh or a number, and the whole result is rebuilt. Nothing is destructive until you apply it.</p>
<p>The new kind of wire is <span class="sock" style="--c:#00d6a3"></span><b>Geometry</b> (teal): a mesh, curves, points, a volume or instances, travelling as one package. Nodes like <em>Transform Geometry</em>, <em>Subdivide Mesh</em>, <em>Extrude Mesh</em>, <em>Join Geometry</em> or <em>Mesh Boolean</em> take a geometry and return a changed one.</p>

<h2>Attributes: data stored on every element</h2>
<p>A mesh is lists (chapter 2). Geometry Nodes makes this visible: every vertex, edge, face and face corner can carry named values called <strong>attributes</strong>. <code>position</code> is just an attribute on every vertex, and so are UV maps, vertex colours, vertex-group weights and anything you invent (“wetness”, “age”). The <b>Spreadsheet</b> editor shows these lists as a table: one row per element, one column per attribute.</p>

<h2>Fields: one recipe, a value per element</h2>
<p>How do you say “make each tree a different size”? Not with one number, but with a <strong>field</strong>: a recipe that is evaluated <em>separately for each element</em>. Sockets that accept a field are drawn as <strong>diamonds</strong> ◆ instead of circles. Input nodes like <b>Position</b>, <b>Normal</b>, <b>Index</b> and <b>Random Value</b> return a different value for every point, and Math or Map Range nodes in between are evaluated point by point, exactly like a shader is evaluated pixel by pixel.</p>
<div data-w="fieldDemo"></div>
${box('try', 'en', `<ul><li>Switch the field between <b>Index</b>, <b>Position X</b>, <b>distance to centre</b>, <b>Random Value</b> and <b>Noise Texture</b>. The graph is the same each time; only the input changes, and each point gets its own answer.</li>
<li>Hover a point: the table shows its row, as Blender’s Spreadsheet would.</li>
<li>Set <b>To Min</b> above <b>To Max</b>: Map Range happily flips the mapping. <b>Invert</b> does the same with a Math ▸ Subtract node.</li></ul>`)}

<h2>Scattering: points, then instances</h2>
<p>The most famous geometry-nodes setup scatters things over a surface:</p>
<ol><li><b>Distribute Points on Faces</b> puts random points on the mesh. <em>Density</em> is points per square metre; each triangle gets density × area points on average, so big faces get more. <em>Random</em> mode can clump; <em>Poisson Disk</em> throws away any point closer than <em>Distance Min</em> to another, giving the even spacing of real trees. The <em>Seed</em> picks a different random layout.</li>
<li><b>Instance on Points</b> places a copy of another object on every point. Its <em>Rotation</em> and <em>Scale</em> are diamond sockets, so you can feed them fields: random scale, scale by height, or rotation aligned to the surface normal.</li></ol>
<p><strong>Instances</strong> are not real copies: each one is just a pointer to the same mesh plus a 4×4 matrix (chapter 5). A forest of 100 000 trees costs the memory of one tree and 100 000 matrices. That is why scattering is fast. <b>Realize Instances</b> turns them into real geometry when you need to edit each one.</p>
<div data-w="scatter"></div>
${box('try', 'en', `<ul><li>Raise <b>Density</b> and watch the point count in the panel. The first rows of the spreadsheet show each point’s position and normal.</li>
<li>Switch to <b>Poisson Disk</b> and raise <b>Distance Min</b>: no more clumps. Change the <b>Seed</b> to get a new forest with the same rules.</li>
<li>Try the scale field <b>by slope</b>: trees shrink and vanish on steep slopes, using 1 − normal.z. <b>by height</b> makes trees bigger on hilltops.</li>
<li>Choose <b>rock</b> and turn on <b>Align Rotation to Normal</b>: rocks now sit flat on the slope instead of standing straight up.</li></ul>`)}
${box('blender', 'en', `<ul>
<li>The <b>Geometry Nodes</b> workspace has the node editor, a viewport and the <b>Spreadsheet</b>. <b>New</b> adds a Geometry Nodes modifier with Group Input → Group Output.</li>
<li>To put a real object on the points: drag it from the Outliner into the editor (an <em>Object Info</em> node), or use a <em>Collection Info</em> node with <em>Separate Children</em> + <em>Pick Instance</em> for a mix of several trees.</li>
<li><kbd>Ctrl</kbd>+<kbd>Shift</kbd>+click a node (with Node Wrangler) or use a <b>Viewer</b> node to see that step in the viewport and its attributes in the Spreadsheet.</li>
<li>Expose any input to the modifier panel by linking it to the Group Input’s empty socket, so you can tweak it without opening the tree, and reuse the tree on other objects.</li>
<li>Store results with <b>Store Named Attribute</b>, then read them in a material with an <b>Attribute</b> node: for example a “height” value that colours the grass.</li></ul>`)}
${box('key', 'en', `<p>Geometry Nodes is a procedural modifier built from nodes. Geometry flows along teal wires; attributes are per-element lists like position; fields (diamond sockets) are recipes evaluated once per element. Distribute Points on Faces + Instance on Points scatters cheap instances, each just a matrix pointing at one shared mesh.</p>`)}`,

    mn: `
<h2>Өөрөө бүтээдэг модификатор</h2>
<p>12-р бүлгийн модификаторууд бол мешээс меш рүү хийдэг тогтмол функцууд. <strong>Geometry Nodes</strong> бол дотор талыг нь та 13-р бүлгийн шэйдер зангилаа шиг зангилаануудаас бүтээдэг модификатор, гэхдээ нэг пикселийн өнгө биш бүхэл геометр дээр ажиллана. Мод үргэлж <b>Group Input</b>-ээс (анхны меш) <b>Group Output</b> (таны харах зүйл) хүртэл ажиллана. Хоорондох бүх зүйл процедур: оролтын меш эсвэл тоог өөрчилбөл бүх үр дүн дахин бүтээгдэнэ. Хэрэгжүүлэх хүртэл юу ч устдаггүй.</p>
<p>Шинэ төрлийн утас бол <span class="sock" style="--c:#00d6a3"></span><b>Geometry</b> (оюу ногоон): меш, муруй, цэг, эзлэхүүн эсвэл instance нэг багц болж явна. <em>Transform Geometry</em>, <em>Subdivide Mesh</em>, <em>Extrude Mesh</em>, <em>Join Geometry</em>, <em>Mesh Boolean</em> зэрэг зангилаа геометр аваад өөрчилсөн геометр буцаана.</p>

<h2>Attribute: элемент бүр дээр хадгалагдсан өгөгдөл</h2>
<p>Меш бол жагсаалтууд (2-р бүлэг). Geometry Nodes үүнийг харагдуулдаг: орой, ирмэг, талс, талсын булан бүр <strong>attribute</strong> гэдэг нэртэй утгуудтай байж болно. <code>position</code> бол орой бүр дээрх зүгээр л нэг attribute, UV map, оройн өнгө, vertex group-ийн жин, таны зохиосон юу ч («чийглэг», «нас») мөн адил. <b>Spreadsheet</b> засварлагч эдгээр жагсаалтыг хүснэгтээр харуулна: элемент бүрт нэг мөр, attribute бүрт нэг багана.</p>

<h2>Field: нэг жор, элемент бүрт өөр утга</h2>
<p>«Мод бүрийг өөр хэмжээтэй болго» гэж яаж хэлэх вэ? Нэг тоогоор биш, <strong>field</strong>-ээр: <em>элемент бүрт тусад нь</em> тооцоологддог жор. Field хүлээн авдаг socket-ууд дугуйн оронд <strong>ромб</strong> ◆ хэлбэрээр зурагдана. <b>Position</b>, <b>Normal</b>, <b>Index</b>, <b>Random Value</b> зэрэг оролтын зангилаа цэг бүрт өөр утга буцааж, хоорондох Math, Map Range зангилаа шэйдер пиксел пикселээр тооцоологддог шиг цэг цэгээр тооцоологдоно.</p>
<div data-w="fieldDemo"></div>
${box('try', 'mn', `<ul><li>Field-ийг <b>Index</b>, <b>Position X</b>, <b>төв хүртэлх зай</b>, <b>Random Value</b>, <b>Noise Texture</b>-ийн хооронд солиорой. Граф үргэлж ижил; зөвхөн оролт өөрчлөгдөж, цэг бүр өөрийн хариуг авна.</li>
<li>Цэг дээр хулганаа аваач: хүснэгт Blender-ийн Spreadsheet шиг түүний мөрийг харуулна.</li>
<li><b>To Min</b>-ийг <b>To Max</b>-аас дээш болго: Map Range буулгалтыг дуртайяа урвуулна. <b>Урвуулах</b> нь Math ▸ Subtract зангилаагаар ижил зүйлийг хийнэ.</li></ul>`)}

<h2>Тараах: эхлээд цэг, дараа нь instance</h2>
<p>Хамгийн алдартай geometry nodes тохиргоо гадаргуу дээр юм тараадаг:</p>
<ol><li><b>Distribute Points on Faces</b> меш дээр санамсаргүй цэг тавина. <em>Density</em> бол квадрат метр тутмын цэг; гурвалжин бүр дунджаар density × талбай цэг авах тул том талсууд илүү ихийг авна. <em>Random</em> горим бөөгнөрч болно; <em>Poisson Disk</em> өөр цэгт <em>Distance Min</em>-ээс ойр байгаа цэгийг хаяж, жинхэнэ модод шиг жигд зай өгнө. <em>Seed</em> өөр санамсаргүй байршлыг сонгоно.</li>
<li><b>Instance on Points</b> цэг бүр дээр өөр объектын хуулбар тавина. Түүний <em>Rotation</em>, <em>Scale</em> ромб socket тул field өгч болно: санамсаргүй хэмжээ, өндрөөр хэмжээ, эсвэл гадаргуугийн нормальд тэгшилсэн эргэлт.</li></ol>
<p><strong>Instance</strong> бол жинхэнэ хуулбар биш: тус бүр нь ижил меш рүү заасан заагч ба 4×4 матриц (5-р бүлэг) л юм. 100 000 модтой ой нэг модны санах ой ба 100 000 матрицын зардалтай. Тиймээс тараах нь хурдан. Тус бүрийг засах шаардлагатай үед <b>Realize Instances</b> тэдгээрийг жинхэнэ геометр болгоно.</p>
<div data-w="scatter"></div>
${box('try', 'mn', `<ul><li><b>Density</b>-г өсгөж самбар дахь цэгийн тоог хар. Spreadsheet-ийн эхний мөрүүд цэг бүрийн байрлал, нормалийг харуулна.</li>
<li><b>Poisson Disk</b> руу шилжиж <b>Distance Min</b>-ийг өсгө: бөөгнөрөл алга болно. <b>Seed</b>-ийг өөрчилж ижил дүрэмтэй шинэ ой ав.</li>
<li><b>налуугаар</b> scale field-ийг туршаарай: 1 − normal.z ашиглан эгц налуу дээр мод жижгэрч алга болно. <b>өндрөөр</b> толгод дээр модыг томруулна.</li>
<li><b>чулуу</b>-г сонгоод <b>Align Rotation to Normal</b>-ийг асаа: чулуу босоо зогсохын оронд налуу дээр хавтгай сууна.</li></ul>`)}
${box('blender', 'mn', `<ul>
<li><b>Geometry Nodes</b> ажлын орчинд зангилааны засварлагч, viewport, <b>Spreadsheet</b> бий. <b>New</b> нь Group Input → Group Output-тай Geometry Nodes модификатор нэмнэ.</li>
<li>Цэгүүд дээр жинхэнэ объект тавих: Outliner-ээс засварлагч руу чир (<em>Object Info</em> зангилаа), эсвэл хэд хэдэн модыг холихын тулд <em>Separate Children</em> + <em>Pick Instance</em>-тэй <em>Collection Info</em> зангилаа ашигла.</li>
<li>Зангилаа дээр <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+товших (Node Wrangler-тэй) эсвэл <b>Viewer</b> зангилаа ашиглаж тэр алхмыг viewport-д, attribute-уудыг нь Spreadsheet-д хар.</li>
<li>Дурын оролтыг Group Input-ийн хоосон socket-д холбож модификаторын самбарт гаргавал модыг нээхгүйгээр тохируулж, бусад объект дээр дахин ашиглаж болно.</li>
<li>Үр дүнг <b>Store Named Attribute</b>-ээр хадгалаад материалд <b>Attribute</b> зангилаагаар унш: жишээ нь өвсийг будах «өндөр» утга.</li></ul>`)}
${box('key', 'mn', `<p>Geometry Nodes бол зангилаагаар бүтээсэн процедур модификатор. Геометр оюу ногоон утсаар урсана; attribute бол position шиг элемент бүрийн жагсаалт; field (ромб socket) элемент бүрт нэг удаа тооцоологдох жор. Distribute Points on Faces + Instance on Points хямд instance-уудыг тараах ба тус бүр нь нэг дундын меш рүү заасан матриц л юм.</p>`)}`,

    ja: `
<h2>自分で組み立てるモディファイアー</h2>
<p>第{{#modeling}}章のモディファイアーは、メッシュからメッシュへの決まった関数でした。<strong>ジオメトリノード</strong>は、中身を自分でノードから組み立てるモディファイアーです。第{{#nodes}}章のシェーダーノードに似ていますが、1ピクセルの色ではなくジオメトリ全体を扱います。ツリーは必ず <b>Group Input</b>（元のメッシュ）から <b>Group Output</b>（画面に見えるもの）へ流れます。そのあいだはすべてプロシージャル。入力メッシュや数値を変えれば、結果全体が作り直されます。適用するまでは何も壊れません。</p>
<p>新しい種類のワイヤーが <span class="sock" style="--c:#00d6a3"></span><b>Geometry</b>（青緑）です。メッシュ、カーブ、点、ボリューム、インスタンスをひとまとめにして運びます。<em>Transform Geometry</em>、<em>Subdivide Mesh</em>、<em>Extrude Mesh</em>、<em>Join Geometry</em>、<em>Mesh Boolean</em> などのノードは、ジオメトリを受け取って変えたものを返します。</p>

<h2>属性：要素ごとに保存されたデータ</h2>
<p>メッシュはリストの集まりです（第2章）。ジオメトリノードはそれを目に見える形にします。頂点・辺・面・面の角（コーナー）はどれも、<strong>属性</strong>（アトリビュート）と呼ばれる名前つきの値を持てます。<code>position</code> も全頂点に付いた属性の1つにすぎず、UVマップ、頂点カラー、頂点グループのウェイト、自分で作ったもの（「濡れ具合」「年齢」）も同じです。<b>スプレッドシート</b>エディターはこれらのリストを表で見せます。要素ごとに1行、属性ごとに1列です。</p>

<h2>フィールド：1つのレシピ、要素ごとの値</h2>
<p>「木を1本ずつ違う大きさにして」はどう伝えればいいでしょう？ 数1つではなく、<strong>フィールド</strong>で伝えます。<em>要素ごとに別々に</em>評価されるレシピです。フィールドを受け取れるソケットは、丸ではなく<strong>ひし形</strong> ◆ で描かれます。<b>Position</b>、<b>Normal</b>、<b>Index</b>、<b>Random Value</b> などの入力ノードは点ごとに違う値を返し、途中のMathやMap Rangeノードも点ごとに評価されます。シェーダーがピクセルごとに評価されるのとまったく同じです。</p>
<div data-w="fieldDemo"></div>
${box('try', 'ja', `<ul><li>フィールドを <b>Index</b>・<b>Position X</b>・<b>中心までの距離</b>・<b>Random Value</b>・<b>Noise Texture</b> で切り替えてみましょう。グラフは毎回同じで、入力が変わるだけ。それぞれの点が自分の答えを受け取ります。</li>
<li>点にホバーすると、Blenderのスプレッドシートのように、その点の行が表に出ます。</li>
<li><b>To Min</b> を <b>To Max</b> より大きくすると、Map Rangeはためらわず対応を反転させます。<b>反転</b>はMath ▸ Subtractノードで同じことをしています。</li></ul>`)}

<h2>散布：まず点、それからインスタンス</h2>
<p>いちばん有名なジオメトリノードの使い方は、面の上に物をばらまくことです：</p>
<ol><li><b>Distribute Points on Faces</b> がメッシュの上にランダムな点を置きます。<em>Density</em> は1平方メートルあたりの点の数。各三角形には平均して density × 面積 の点が置かれるので、大きな面ほど多くなります。<em>Random</em> モードは点が固まることがあり、<em>Poisson Disk</em> はほかの点から <em>Distance Min</em> より近い点を捨てて、本物の木のような均一な間隔にします。<em>Seed</em> を変えると別のランダム配置になります。</li>
<li><b>Instance on Points</b> が、各点にほかのオブジェクトのコピーを置きます。<em>Rotation</em> と <em>Scale</em> はひし形のソケットなので、フィールドを渡せます。ランダムな大きさ、高さに応じた大きさ、面の法線に揃えた回転など。</li></ol>
<p><strong>インスタンス</strong>は本当のコピーではありません。1つ1つは、同じメッシュを指すポインターと4×4行列（第5章）にすぎません。10万本の木の森でも、メモリは木1本分と行列10万個分だけ。だから散布は速いのです。1つずつ編集したいときは、<b>Realize Instances</b> で本物のジオメトリに変えます。</p>
<div data-w="scatter"></div>
${box('try', 'ja', `<ul><li><b>Density</b> を上げて、パネルの点の数を見ましょう。スプレッドシートの最初の数行に、各点の位置と法線が出ます。</li>
<li><b>Poisson Disk</b> に切り替えて <b>Distance Min</b> を上げると、固まりがなくなります。<b>Seed</b> を変えれば、同じルールで別の森ができます。</li>
<li>スケールのフィールドを<b>傾斜で</b>にすると、1 − normal.z を使って、急な斜面の木が小さくなり消えていきます。<b>高さで</b>なら丘の上の木が大きくなります。</li>
<li><b>岩</b>を選んで <b>Align Rotation to Normal</b> をオンにすると、岩がまっすぐ立つのではなく、斜面にぴったり座ります。</li></ul>`)}
${box('blender', 'ja', `<ul>
<li><b>Geometry Nodes</b> ワークスペースには、ノードエディター、ビューポート、<b>スプレッドシート</b>があります。<b>New</b> で Group Input → Group Output 入りのジオメトリノードモディファイアーが追加されます。</li>
<li>本物のオブジェクトを点に置くには、アウトライナーからエディターへドラッグ（<em>Object Info</em> ノード）するか、何種類かの木を混ぜるなら <em>Collection Info</em> ノードと <em>Separate Children</em>＋<em>Pick Instance</em> を使います。</li>
<li>ノードを <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+クリック（Node Wrangler使用時）するか <b>Viewer</b> ノードを使うと、そのステップがビューポートに、属性がスプレッドシートに表示されます。</li>
<li>入力をGroup Inputの空きソケットにつなぐと、モディファイアーパネルに出てきます。ツリーを開かずに調整でき、ほかのオブジェクトでも使い回せます。</li>
<li>結果は <b>Store Named Attribute</b> で保存し、マテリアルの <b>Attribute</b> ノードで読み出せます。たとえば草の色を変える「高さ」の値など。</li></ul>`)}
${box('key', 'ja', `<p>ジオメトリノードは、ノードで組み立てるプロシージャルなモディファイアー。ジオメトリは青緑のワイヤーを流れ、属性はpositionのような要素ごとのリスト、フィールド（ひし形のソケット）は要素ごとに1回評価されるレシピ。Distribute Points on Faces＋Instance on Points で軽いインスタンスを散布する。インスタンスは、共有された1つのメッシュを指す行列にすぎない。</p>`)}`,
  };

  APP.chapter({
    id: 'geonodes',
    num: 23,
    part: 3,
    title: { en: 'Geometry Nodes: procedural modeling', mn: 'Geometry Nodes: процедур загварчлал', ja: 'ジオメトリノード：プロシージャルモデリング' },
    lead: {
      en: 'Attributes, fields and instances: how a few nodes scatter a whole forest.',
      mn: 'Attribute, field ба instance: хэдхэн зангилаа бүхэл ойг хэрхэн тараадаг вэ.',
      ja: '属性・フィールド・インスタンス：数個のノードで森全体を散布するしくみ。',
    },
    blurb: { en: 'Attributes, fields (diamond sockets), Distribute Points, instancing.', mn: 'Attribute, field (ромб socket), Distribute Points, instance.', ja: '属性・フィールド（ひし形ソケット）・点の分布・インスタンス。' },
    body,
    widgets: { fieldDemo, scatter },
  });
})();
