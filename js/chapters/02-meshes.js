(function () {
  const { UI, L, box } = APP;
  const C = UI.C;

  // ------------------------------------------------------------------ widget: mesh explorer ("edit mode")
  function meshExplorer(el) {
    const w = UI.frame(el, { aspect: 1.25, hint: { en: 'click to select · drag to orbit', mn: 'товшиж сонгоно · чирж эргүүлнэ', ja: 'クリックで選択・ドラッグで回転' } });
    const view = new View3D(w.canvas, { g: w.g, dist: 8.5, yaw: -0.8, pitch: 0.5 });
    let kind = 'cube', seg = 12, rings = 6, mesh, mode = 'v', sel = -1, xray = false, tri = false, idx = true, res = null, dirty = true;

    const build = () => {
      const base = kind === 'cube' ? Mesh.cube(1) : kind === 'pyr' ? Mesh.pyramid(1, 1.6) : kind === 'cyl' ? Mesh.cylinder(seg, 1, 2) : Mesh.uvSphere(seg, rings, 1.3);
      if (kind === 'pyr') base.v = base.v.map(([x, y, z]) => [x, y, z - 0.6]);
      mesh = { name: base.name, v: base.v.map((p) => p.slice()), f: base.f };
      sel = -1;
      dirty = true;
      showVertSliders();
    };

    UI.seg(w.controls, {
      label: { en: 'Mesh', mn: 'Меш', ja: 'メッシュ' },
      options: [['cube', 'Cube'], ['pyr', 'Pyramid'], ['cyl', 'Cylinder'], ['sph', 'UV Sphere']],
      value: kind,
      onChange: (v) => {
        kind = v;
        segS.el.style.display = v === 'sph' || v === 'cyl' ? '' : 'none';
        ringS.el.style.display = v === 'sph' ? '' : 'none';
        build();
      },
    });
    const segS = UI.slider(w.controls, { label: 'Segments', min: 3, max: 32, step: 1, value: seg, digits: 0, onInput: (v) => ((seg = v), build()) });
    const ringS = UI.slider(w.controls, { label: 'Rings', min: 2, max: 16, step: 1, value: rings, digits: 0, onInput: (v) => ((rings = v), build()) });
    segS.el.style.display = ringS.el.style.display = 'none';
    UI.seg(w.controls, {
      label: { en: 'Select mode (Blender keys 1 · 2 · 3)', mn: 'Сонгох горим (Blender-т 1 · 2 · 3)', ja: '選択モード（Blenderの 1・2・3 キー）' },
      options: [['v', { en: 'Vertex', mn: 'Орой', ja: '頂点' }], ['e', { en: 'Edge', mn: 'Ирмэг', ja: '辺' }], ['f', { en: 'Face', mn: 'Талс', ja: '面' }]],
      value: mode,
      onChange: (v) => ((mode = v), (sel = -1), (dirty = true), showVertSliders()),
    });
    const tg = UI.row(w.controls);
    tg.style.gap = '4px 14px';
    UI.toggle(tg, { label: 'X-ray', onChange: (v) => ((xray = v), (dirty = true)) });
    UI.toggle(tg, { label: { en: 'Triangulate', mn: 'Гурвалжлах', ja: '三角形化' }, onChange: (v) => (tri = v) });
    UI.toggle(tg, { label: { en: 'Indices', mn: 'Дугаар', ja: '番号' }, value: true, onChange: (v) => (idx = v) });

    // sliders to move the selected vertex (like pressing G in edit mode)
    const vbox = UI.h('div', { class: 'wf-controls' });
    vbox.style.cssText = 'padding:10px;border:1px solid #3a3f48;border-radius:10px';
    w.controls.append(vbox);
    const vtitle = UI.h('div', { class: 'ro-h' });
    vbox.append(vtitle);
    const vs = [0, 1, 2].map((k) =>
      UI.slider(vbox, { label: '<b class="' + 'xyz'[k] + '">' + 'xyz'[k] + '</b>', min: -2.5, max: 2.5, step: 0.05, value: 0, color: [C.x, C.y, C.z][k], onInput: (v) => {
        if (sel >= 0) mesh.v[sel][k] = v;
        dirty = true;
      } })
    );
    function showVertSliders() {
      vbox.style.display = mode === 'v' && sel >= 0 ? '' : 'none';
      if (mode === 'v' && sel >= 0) {
        vtitle.textContent = L({ en: `Move vertex ${sel}`, mn: `${sel}-р оройг зөөх`, ja: `頂点 ${sel} を動かす` });
        vs.forEach((s, k) => s.set(mesh.v[sel][k]));
      }
    }
    UI.button(w.controls, { en: 'Reset shape', mn: 'Хэлбэрийг сэргээх', ja: '形をリセット' }, build);

    // ---- picking on click (a drag still orbits)
    let downAt = null;
    w.canvas.addEventListener('pointerdown', (e) => (downAt = [e.clientX, e.clientY]));
    w.canvas.addEventListener('pointerup', (e) => {
      if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 4 || !res) return;
      const r = w.canvas.getBoundingClientRect();
      pick(e.clientX - r.left, e.clientY - r.top);
    });
    const visibleVerts = () => {
      const s = new Set();
      if (xray) mesh.v.forEach((_, i) => s.add(i));
      else res.faces.forEach((F) => F.f.forEach((i) => s.add(i)));
      return s;
    };
    function pick(mx, my) {
      const sv = res.sv;
      let best = -1, bd = mode === 'f' ? 0 : mode === 'v' ? 16 : 10;
      if (mode === 'v') {
        for (const i of visibleVerts()) {
          const d = sv[i] && Math.hypot(sv[i].x - mx, sv[i].y - my);
          if (d < bd) (bd = d), (best = i);
        }
      } else if (mode === 'e') {
        const vis = visibleVerts();
        Mesh.edges(mesh).forEach(([a, b], i) => {
          if (!vis.has(a) || !vis.has(b) || !sv[a] || !sv[b]) return;
          const d = segDist(mx, my, sv[a], sv[b]);
          if (d < bd) (bd = d), (best = i);
        });
      } else {
        for (const F of res.faces) if (inPoly(mx, my, F.f.map((i) => sv[i]))) best = F.i; // last = front-most
      }
      sel = best;
      dirty = true;
      showVertSliders();
    }

    build();
    APP.anim(el, (t, dt) => {
      view.update(dt);
      const ctx = view.begin();
      view.grid(4);
      const selFace = mode === 'f' && sel >= 0 ? new Set([sel]) : null;
      res = view.mesh(mesh, { color: '#a8b0ba', alpha: xray ? 0.28 : 1, cull: !xray, wireColor: '#0b0c0e', wireWidth: 1.3, highlight: selFace, highlightColor: '#ff9f3a' });
      const sv = res.sv;
      const vis = visibleVerts();
      if (tri)
        for (const F of res.faces)
          for (let i = 2; i < F.f.length - 1; i++) {
            const a = sv[F.f[0]], b = sv[F.f[i]];
            UI.draw.line(ctx, a.x, a.y, b.x, b.y, 'rgba(20,40,70,0.9)', 1.2, [4, 3]);
          }
      if (mode === 'e' && sel >= 0) {
        const [a, b] = Mesh.edges(mesh)[sel];
        if (sv[a] && sv[b]) UI.draw.line(ctx, sv[a].x, sv[a].y, sv[b].x, sv[b].y, '#ffb347', 4);
      }
      vis.forEach((i) => {
        const s = sv[i];
        if (!s) return;
        const on = mode === 'v' && i === sel;
        UI.draw.dot(ctx, s.x, s.y, on ? 6 : mode === 'v' ? 3.5 : 2.2, on ? '#ffb347' : '#111', on ? '#000' : '#ddd');
        if (idx && mesh.v.length <= 60) UI.draw.text(ctx, String(i), s.x + 6, s.y - 8, on ? '#ffb347' : '#e6e9ee', { size: 11, weight: 700, bg: 'rgba(15,17,20,.55)' });
      });
      view.axes(0.8, false, [-2.6, -2.6, 0], 2);
      if (dirty) readout();
      dirty = false;
    });

    function readout() {
      const V = mesh.v.length, E = Mesh.edges(mesh).length, F = mesh.f.length, T = Mesh.triangles(mesh).length;
      let s = `<div class="ro-h">${L({ en: 'Counts', mn: 'Тоо ширхэг', ja: '数' })}</div>
      <div class="calc">${L({ en: 'Vertices', mn: 'Орой', ja: '頂点' })} V = <b>${V}</b> · ${L({ en: 'Edges', mn: 'Ирмэг', ja: '辺' })} E = <b>${E}</b> · ${L({ en: 'Faces', mn: 'Талс', ja: '面' })} F = <b>${F}</b><br>
      ${L({ en: 'Triangles', mn: 'Гурвалжин', ja: '三角形' })} = <b>${T}</b><br>
      V − E + F = ${V} − ${E} + ${F} = <b>${V - E + F}</b></div>`;
      if (sel >= 0) {
        s += `<div class="ro-h">${L({ en: 'Selected', mn: 'Сонгосон', ja: '選択中' })}</div><div class="calc">`;
        if (mode === 'v') {
          const p = mesh.v[sel];
          const fs = mesh.f.map((f, i) => (f.includes(sel) ? i : -1)).filter((i) => i >= 0);
          s += `${L({ en: 'vertex', mn: 'орой', ja: '頂点' })} ${sel} = (${p.map((x) => UI.f(x, 2)).join(', ')})<br>${L({ en: 'used by faces', mn: 'ашигладаг талсууд', ja: '使っている面' })}: ${fs.join(', ')}`;
        } else if (mode === 'e') {
          const [a, b] = Mesh.edges(mesh)[sel];
          s += `${L({ en: 'edge', mn: 'ирмэг', ja: '辺' })} = ${L({ en: 'vertices', mn: 'орой', ja: '頂点' })} ${a} → ${b}<br>${L({ en: 'length', mn: 'урт', ja: '長さ' })} = |v${b} − v${a}| = <b>${UI.f(V3.dist(mesh.v[a], mesh.v[b]), 3)}</b>`;
        } else {
          const f = mesh.f[sel];
          const n = Mesh.faceNormal(mesh, f);
          s += `${L({ en: 'face', mn: 'талс', ja: '面' })} ${sel} = [${f.join(', ')}] <span class="lbl">(${f.length === 3 ? 'tri' : f.length === 4 ? 'quad' : 'n-gon'})</span><br>${L({ en: 'normal', mn: 'нормаль', ja: '法線' })} ≈ (${n.map((x) => UI.f(x, 2)).join(', ')})`;
        }
        s += '</div>';
      }
      const lines = ['# ' + mesh.name + ' — Wavefront .obj'];
      mesh.v.forEach((p) => lines.push('v ' + p.map((x) => (+x.toFixed(3)).toString()).join(' ')));
      mesh.f.forEach((f) => lines.push('f ' + f.map((i) => i + 1).join(' ')));
      s += `<div class="ro-h">${L({ en: 'What is stored in the file', mn: 'Файлд юу хадгалагддаг вэ', ja: 'ファイルに保存される中身' })}</div>
      <pre style="max-height:190px;overflow:auto;margin:0;font:12px var(--mono);background:#121418;padding:8px 10px;border-radius:8px;color:#cfd4da">${lines.join('\n')}</pre>
      <div style="font-size:12px;color:var(--dim);margin-top:4px">${L({ en: '.obj counts vertices from 1, so “f 1 4 3 2” means vertices 0, 3, 2, 1.', mn: '.obj файл оройг 1-ээс тоолдог тул «f 1 4 3 2» нь 0, 3, 2, 1-р оройнууд.', ja: '.obj は頂点を1から数えるので、「f 1 4 3 2」は頂点 0, 3, 2, 1 のこと。' })}</div>`;
      w.readout.innerHTML = s;
    }
  }

  function segDist(px, py, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const t = clamp(((px - a.x) * dx + (py - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy));
  }
  function inPoly(x, y, pts) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[i], b = pts[j];
      if (!a || !b) return false;
      if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
    }
    return inside;
  }
  APP.geom2d = { segDist, inPoly };

  // ------------------------------------------------------------------ text
  const body = {
    en: `
<h2>A shape is just points plus connections</h2>
<p>In chapter 1 a single point was three numbers. A 3D shape is simply <em>many</em> points, plus information about how they are connected. This structure is called a <strong>mesh</strong>, and it has three kinds of elements:</p>
<ul>
<li><strong>Vertex</strong> (plural: vertices): a corner point, stored as (x, y, z).</li>
<li><strong>Edge</strong>: a straight line between two vertices.</li>
<li><strong>Face</strong> (polygon): a flat surface closed in by edges. A face with 3 corners is a <em>triangle</em> (tri), with 4 a <em>quad</em>, and with more an <em>n-gon</em>.</li></ul>
<p>Here is the important trick: faces don't store positions. They store <strong>vertex numbers (indices)</strong>. The cube's top face is just “vertices 4, 5, 6, 7”. Move vertex 6, and every face that uses it follows automatically.</p>
<div data-w="meshExplorer"></div>
${box('try', 'en', `<ul><li>In <b>Vertex</b> mode, click a corner and move its sliders. This is what Blender's Edit Mode does. All three faces that share that corner bend together, because they only store the number of that vertex.</li>
<li>Switch to <b>UV Sphere</b> and raise Segments and Rings. Watch how fast the counts grow.</li>
<li>Turn on <b>X-ray</b> to see and select the vertices on the back side.</li></ul>`)}
<p>Two words you'll hear a lot: <strong>geometry</strong> means <em>where</em> the vertices are, and <strong>topology</strong> means <em>how they are connected</em>. Moving a vertex changes geometry. Adding or deleting edges and faces changes topology.</p>

<h2>Why the order of the indices matters</h2>
<p>Look at the face list in the file view: the indices always go around the face <strong>counter-clockwise when seen from outside</strong>. That order tells the computer which side of the face is the outside (the front). It decides the direction of the face's <strong>normal</strong>, which is needed for lighting and for skipping faces that point away from the camera (chapter 7). If a face's order is reversed, the face is “flipped”. That is a classic Blender problem that shows up as dark, strange-looking patches.</p>

<h2>Triangles: what the graphics card really draws</h2>
<p>The graphics card (GPU) only draws triangles. Three points always lie on one flat plane, and a triangle can never be bent or concave, so it is simple and fast to fill. Before drawing, every quad is split into 2 triangles and every n-gon into <span class="m">n − 2</span> triangles. Turn on <b>Triangulate</b> to see the hidden diagonals.</p>
<p>So why do 3D artists prefer quads? Quads line up into clean rows called <strong>edge loops</strong> that follow the shape. That makes selecting, subdividing (chapter {{#modeling}}) and bending during animation much nicer. Splitting into triangles happens automatically at the end.</p>

<h2>A neat fact: Euler's formula</h2>
<p>For any closed mesh without holes, <span class="m">V − E + F = 2</span>. A cube: 8 − 12 + 6 = 2. A pyramid: 5 − 8 + 5 = 2. Check the counter on the sphere and the cylinder: still 2! A ring-shaped mesh like a donut gives 0. Mathematicians call this number the <em>Euler characteristic</em>, and it counts holes.</p>
${box('blender', 'en', `<ul>
<li><kbd>Tab</kbd> switches between <b>Object Mode</b> (move whole objects) and <b>Edit Mode</b> (edit vertices, edges and faces).</li>
<li>In Edit Mode, <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> switch between vertex, edge and face select, like the buttons above.</li>
<li><kbd>Alt</kbd>+<kbd>Z</kbd> toggles <b>X-ray</b> so you can select through the mesh.</li>
<li>Turn on <b>Overlays ▸ Statistics</b> to see the vertex, edge, face and triangle counts. Game artists watch the triangle count closely.</li>
<li>After adding a UV Sphere (<kbd>Shift</kbd>+<kbd>A</kbd>), the <b>Adjust Last Operation</b> panel in the bottom-left lets you change Segments and Rings, the same settings as in the demo.</li>
<li><b>File ▸ Export ▸ Wavefront (.obj)</b> writes exactly the <code>v</code> and <code>f</code> lines you see in the demo. <b>Face Orientation</b> (in the Overlays menu) colours fronts blue and backs red, which is great for finding flipped faces.</li>
</ul>`)}
${box('key', 'en', `<p>A mesh = a list of vertex positions + a list of faces that point to vertices by number. Moving vertices changes the shape; the connections stay the same.</p>`)}`,

    mn: `
<h2>Хэлбэр гэдэг нь цэгүүд ба тэдгээрийн холбоос</h2>
<p>1-р бүлэгт нэг цэг гурван тоо байсан. 3D хэлбэр гэдэг нь зүгээр л <em>олон</em> цэг, мөн тэдгээр хэрхэн холбогдсон тухай мэдээлэл юм. Энэ бүтцийг <strong>меш</strong> (mesh, тор) гэх бөгөөд гурван төрлийн элементтэй:</p>
<ul>
<li><strong>Орой</strong> (vertex): (x, y, z) хэлбэрээр хадгалагдах булангийн цэг.</li>
<li><strong>Ирмэг</strong> (edge): хоёр оройг холбосон шулуун шугам.</li>
<li><strong>Талс</strong> (face, полигон): ирмэгүүдээр хүрээлэгдсэн хавтгай гадаргуу. 3 булантай талсыг <em>гурвалжин</em> (tri), 4 булантайг <em>квад</em> (quad), түүнээс олон булантайг <em>n-гон</em> гэнэ.</li></ul>
<p>Энд хамгийн чухал нууц бий: талс байрлал хадгалдаггүй. Харин <strong>оройн дугаар (индекс)</strong> хадгалдаг. Кубын дээд талс бол зүгээр л «4, 5, 6, 7-р оройнууд». 6-р оройг хөдөлгөхөд түүнийг ашигладаг бүх талс автоматаар дагана.</p>
<div data-w="meshExplorer"></div>
${box('try', 'mn', `<ul><li><b>Орой</b> горимд нэг булан дээр товшоод гулсагчуудыг нь хөдөлгө. Blender-ийн Edit Mode яг үүнийг хийдэг. Тухайн буланг хуваалцдаг гурван талс бүгд хамт нугарна, учир нь тэд зөвхөн тэр оройн дугаарыг хадгалдаг.</li>
<li><b>UV Sphere</b> руу шилжээд Segments, Rings-ийг өсгө. Тоонууд хэр хурдан өсөхийг ажигла.</li>
<li><b>X-ray</b>-г асааж ар талын оройнуудыг харж, сонго.</li></ul>`)}
<p>Байнга сонсох хоёр үг: <strong>геометр</strong> гэдэг нь оройнууд <em>хаана</em> байгаа, <strong>топологи</strong> гэдэг нь тэдгээр <em>хэрхэн холбогдсон</em> болохыг хэлнэ. Оройг хөдөлгөх нь геометрийг өөрчилнө. Ирмэг, талс нэмэх эсвэл устгах нь топологийг өөрчилнө.</p>

<h2>Индексийн дараалал яагаад чухал вэ</h2>
<p>Файлын харагдац дахь талсын жагсаалтыг хар: индексүүд талсыг <strong>гаднаас нь харахад цагийн зүүний эсрэг</strong> тойрдог. Энэ дараалал компьютерт талсын аль тал нь гадна (нүүр) болохыг хэлж өгнө. Үүгээр талсын <strong>нормалийн</strong> чиглэл тодорхойлогддог бөгөөд энэ нь гэрэлтүүлэг болон камераас эсрэг харсан талсыг алгасахад хэрэгтэй (7-р бүлэг). Хэрэв талсын дараалал урвуу бол тэр талс «эргэсэн» (flipped) болно. Энэ нь Blender-т бараан, хачин харагдах толбо хэлбэрээр гардаг түгээмэл асуудал.</p>

<h2>Гурвалжин: график карт үнэндээ юу зурдаг вэ</h2>
<p>График карт (GPU) зөвхөн гурвалжин зурдаг. Гурван цэг үргэлж нэг хавтгай дээр оршдог, гурвалжин хэзээ ч нугарч, хонхойж чаддаггүй тул будахад хялбар бөгөөд хурдан. Зурахаас өмнө квад бүр 2 гурвалжин, n-гон бүр <span class="m">n − 2</span> гурвалжинд хуваагдана. Нуугдмал диагоналиудыг харахын тулд <b>Гурвалжлах</b>-ыг асаа.</p>
<p>Тэгвэл 3D уран бүтээлчид яагаад квадыг илүүд үздэг вэ? Квадууд хэлбэрийг даган <strong>ирмэгийн гогцоо</strong> (edge loop) гэж нэрлэгдэх цэвэрхэн эгнээ үүсгэдэг. Энэ нь сонгох, хуваах ({{#modeling}}-р бүлэг), анимацийн үед нугалахад илүү тохиромжтой. Гурвалжинд хуваах ажил эцэст нь автоматаар хийгддэг.</p>

<h2>Сонирхолтой баримт: Эйлерийн томьёо</h2>
<p>Нүхгүй битүү аливаа мешийн хувьд <span class="m">V − E + F = 2</span>. Куб: 8 − 12 + 6 = 2. Пирамид: 5 − 8 + 5 = 2. Бөмбөрцөг, цилиндр дээрх тоолуурыг шалга: мөн л 2! Пончик шиг цагираг хэлбэрийн меш 0 өгнө. Математикчид энэ тоог <em>Эйлерийн характеристик</em> гэх бөгөөд энэ нь нүхний тоог илэрхийлдэг.</p>
${box('blender', 'mn', `<ul>
<li><kbd>Tab</kbd> нь <b>Object Mode</b> (объектыг бүхлээр нь хөдөлгөх) ба <b>Edit Mode</b> (орой, ирмэг, талс засах) хооронд шилжүүлнэ.</li>
<li>Edit Mode-д <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> нь дээрх товчнууд шиг орой, ирмэг, талс сонгох горимыг солино.</li>
<li><kbd>Alt</kbd>+<kbd>Z</kbd> нь <b>X-ray</b>-г асааж унтраана. Ингэснээр мешийг нэвтлэн сонгож болно.</li>
<li><b>Overlays ▸ Statistics</b>-ийг асаавал орой, ирмэг, талс, гурвалжны тоо харагдана. Тоглоомын уран бүтээлчид гурвалжны тоог анхааралтай хянадаг.</li>
<li>UV Sphere нэмсний дараа (<kbd>Shift</kbd>+<kbd>A</kbd>) зүүн доод буланд гарах <b>Adjust Last Operation</b> самбараас Segments, Rings-ийг өөрчилж болно. Жишээн дээрх тохиргоотой яг ижил.</li>
<li><b>File ▸ Export ▸ Wavefront (.obj)</b> нь жишээн дээр харагдаж буй <code>v</code>, <code>f</code> мөрүүдийг яг тэр хэвээр нь бичнэ. Overlays цэсний <b>Face Orientation</b> нь нүүр талыг цэнхэр, ар талыг улаанаар будах тул эргэсэн талсыг олоход маш тохиромжтой.</li>
</ul>`)}
${box('key', 'mn', `<p>Меш = оройн байрлалуудын жагсаалт + оройнуудыг дугаараар нь заадаг талсуудын жагсаалт. Оройг хөдөлгөхөд хэлбэр өөрчлөгдөнө, харин холбоосууд хэвээр үлдэнэ.</p>`)}`,

    ja: `
<h2>形とは「点」と「つながり」のこと</h2>
<p>第1章では、1つの点は3つの数でした。3Dの形とは、<em>たくさんの</em>点と、それらがどうつながっているかという情報のことです。この構造を<strong>メッシュ</strong>と呼び、3種類の要素からできています：</p>
<ul>
<li><strong>頂点</strong>（vertex）：(x, y, z) で保存される角の点。</li>
<li><strong>辺</strong>（edge）：2つの頂点を結ぶまっすぐな線。</li>
<li><strong>面</strong>（face、ポリゴン）：辺で囲まれた平らな面。角が3つなら<em>三角形</em>（tri）、4つなら<em>四角形</em>（quad）、それ以上なら<em>Nゴン</em>（n-gon）。</li></ul>
<p>ここが大事な仕掛けです。面は位置を保存しません。保存するのは<strong>頂点の番号（インデックス）</strong>です。立方体の上の面は「頂点 4, 5, 6, 7」というだけ。頂点6を動かせば、それを使っているすべての面が自動的についてきます。</p>
<div data-w="meshExplorer"></div>
${box('try', 'ja', `<ul><li><b>頂点</b>モードで角をクリックし、スライダーを動かしてみよう。これがBlenderの編集モードでやっていることです。その角を共有する3つの面がいっしょに曲がります。どの面もその頂点の「番号」しか持っていないからです。</li>
<li><b>UV Sphere</b> に切り替えて、Segments と Rings を増やしてみよう。数がどれほど速く増えるかに注目。</li>
<li><b>X-ray</b> をオンにすると、裏側の頂点も見えて選択できます。</li></ul>`)}
<p>よく耳にする2つの言葉：<strong>ジオメトリ</strong>は頂点が<em>どこにあるか</em>、<strong>トポロジー</strong>は頂点が<em>どうつながっているか</em>です。頂点を動かすとジオメトリが変わり、辺や面を追加・削除するとトポロジーが変わります。</p>

<h2>インデックスの順番が大事な理由</h2>
<p>ファイル表示の面のリストを見てください。インデックスはいつも<strong>外側から見て反時計回り</strong>に並んでいます。この順番が、面のどちら側が外側（表）かをコンピュータに伝えます。それによって面の<strong>法線</strong>の向きが決まり、ライティングや、カメラと反対を向いた面を省く処理に使われます（第7章）。順番が逆になった面は「裏返った」面になります。Blenderでよくある、黒っぽく変に見える部分の原因です。</p>

<h2>三角形：グラフィックスカードが本当に描くもの</h2>
<p>グラフィックスカード（GPU）が描けるのは三角形だけです。3つの点は必ず1つの平面上にあり、三角形は曲がったりへこんだりできないので、塗りつぶしが簡単で速いのです。描く前に、四角形は2つの三角形に、Nゴンは <span class="m">n − 2</span> 個の三角形に分割されます。<b>三角形化</b>をオンにすると、隠れた対角線が見えます。</p>
<p>では、なぜ3Dアーティストは四角形を好むのでしょう？四角形は形に沿って<strong>エッジループ</strong>というきれいな列を作ります。選択や細分化（第{{#modeling}}章）、アニメーションで曲げるときにずっと扱いやすくなるのです。三角形への分割は、最後に自動で行われます。</p>

<h2>おもしろい事実：オイラーの公式</h2>
<p>穴のない閉じたメッシュなら、必ず <span class="m">V − E + F = 2</span> です。立方体：8 − 12 + 6 = 2。ピラミッド：5 − 8 + 5 = 2。球や円柱でもカウンターを確かめてみてください。やはり2です！ドーナツのような輪の形だと0になります。数学ではこの数を<em>オイラー標数</em>と呼び、穴の数を表します。</p>
${box('blender', 'ja', `<ul>
<li><kbd>Tab</kbd> で<b>オブジェクトモード</b>（物体ごと動かす）と<b>編集モード</b>（頂点・辺・面を編集）を切り替えます。</li>
<li>編集モードでは <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> で頂点・辺・面の選択モードを切り替えます。上のボタンと同じです。</li>
<li><kbd>Alt</kbd>+<kbd>Z</kbd> で<b>透過表示（X-ray）</b>を切り替え、メッシュの向こう側も選択できます。</li>
<li><b>Overlays ▸ Statistics</b> をオンにすると、頂点・辺・面・三角形の数が表示されます。ゲーム用のアーティストは三角形数をよく気にします。</li>
<li>UV球を追加した直後（<kbd>Shift</kbd>+<kbd>A</kbd>）、左下の<b>Adjust Last Operation</b>パネルで Segments と Rings を変えられます。デモと同じ設定です。</li>
<li><b>File ▸ Export ▸ Wavefront (.obj)</b> は、デモに出ている <code>v</code> と <code>f</code> の行をそのまま書き出します。Overlaysメニューの <b>Face Orientation</b> は表を青、裏を赤で表示するので、裏返った面を探すのに便利です。</li>
</ul>`)}
${box('key', 'ja', `<p>メッシュ＝頂点の位置のリスト＋頂点を番号で指す面のリスト。頂点を動かすと形が変わり、つながりはそのまま残ります。</p>`)}`,
  };

  APP.chapter({
    id: 'meshes',
    num: 2,
    part: 1,
    title: { en: 'Meshes: vertices, edges, faces', mn: 'Меш: орой, ирмэг, талс', ja: 'メッシュ：頂点・辺・面' },
    lead: {
      en: 'Every 3D model, from a cube to a dragon, is a list of points and a list of faces.',
      mn: 'Кубаас эхлээд луу хүртэл аливаа 3D загвар бол цэгүүдийн жагсаалт ба талсуудын жагсаалт.',
      ja: '立方体からドラゴンまで、どんな3Dモデルも「点のリスト」と「面のリスト」でできている。',
    },
    blurb: { en: 'How shapes are stored: indices, topology, triangles.', mn: 'Хэлбэр хэрхэн хадгалагддаг: индекс, топологи, гурвалжин.', ja: '形の保存方法：インデックス・トポロジー・三角形。' },
    body,
    widgets: { meshExplorer },
  });
})();
