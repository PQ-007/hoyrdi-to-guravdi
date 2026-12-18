(function () {
  const { UI, L, box } = APP;
  const C = UI.C;
  const h = UI.h;
  const f2 = (v) => UI.f(v, 2);

  // smooth- or flat-shaded z-buffered mesh (vertex normals interpolated per pixel)
  function shaded(view, r, mesh, color, smooth) {
    const g = view.g;
    r.resize(Math.round(g.w), Math.round(g.h));
    r.clear(0, 0, 0, 0);
    const base = UI.parseColor(color);
    const vn = Mesh.vertexNormals(mesh);
    const fn = mesh.f.map((f) => Mesh.faceNormal(mesh, f));
    const L1 = V3.norm([0.4, -0.7, 0.8]), L2 = V3.norm([-0.7, 0.3, 0.2]);
    const out = [0, 0, 0];
    Raster.drawMesh(
      r,
      mesh,
      view.vp,
      (vi, fi) => (smooth ? vn[vi] : fn[fi]),
      (n) => {
        const l = Math.hypot(n[0], n[1], n[2]) || 1;
        const nx = n[0] / l, ny = n[1] / l, nz = n[2] / l;
        const k = 0.22 + 0.7 * Math.max(0, nx * L1[0] + ny * L1[1] + nz * L1[2]) + 0.25 * Math.max(0, nx * L2[0] + ny * L2[1] + nz * L2[2]);
        out[0] = Math.min(255, base[0] * k);
        out[1] = Math.min(255, base[1] * k);
        out[2] = Math.min(255, base[2] * k);
        return out;
      },
      { cull: true }
    );
    r.present(g.ctx, 0, 0, g.w, g.h, true);
  }
  const recenter = (m) => {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    m.v.forEach((p) => p.forEach((x, k) => ((lo[k] = Math.min(lo[k], x)), (hi[k] = Math.max(hi[k], x)))));
    const c = lo.map((x, k) => (x + hi[k]) / 2);
    m.v = m.v.map((p) => V3.sub(p, c));
    return m;
  };

  // ------------------------------------------------------------------ widget: Catmull–Clark subdivision
  function subdivision(el) {
    const w = UI.frame(el, { aspect: 1.1, hint: { en: 'drag to orbit', mn: 'чирж эргүүлнэ', ja: 'ドラッグで回転' } });
    const view = new View3D(w.canvas, { g: w.g, dist: 6.4, yaw: -0.8, pitch: 0.5, autoSpin: 0.2 });
    const r = new Raster(8, 8);
    let shape = 'cube', level = 1, gap = 0.18, cage = true, smooth = true, rule = false;
    UI.seg(w.controls, {
      label: { en: 'Cage (the mesh you edit)', mn: 'Тор (таны засварлах меш)', ja: 'ケージ（編集するメッシュ）' },
      options: [['cube', { en: 'Cube', mn: 'Куб', ja: '立方体' }], ['loops', { en: '+ support loops', mn: '+ дэмжих гогцоо', ja: '＋サポートループ' }], ['cyl', { en: 'Cylinder (n-gon caps)', mn: 'Цилиндр (n-gon таг)', ja: '円柱（Nゴンのふた）' }]],
      value: shape,
      onChange: (v) => ((shape = v), (cache = null)),
    });
    UI.seg(w.controls, { label: { en: 'Levels <kbd>Ctrl</kbd>+<kbd>0</kbd>…<kbd>3</kbd>', mn: 'Түвшин <kbd>Ctrl</kbd>+<kbd>0</kbd>…<kbd>3</kbd>', ja: 'レベル <kbd>Ctrl</kbd>+<kbd>0</kbd>…<kbd>3</kbd>' }, options: [[0, '0'], [1, '1'], [2, '2'], [3, '3']], value: level, onChange: (v) => (level = v) });
    UI.slider(w.controls, { label: { en: 'Support loop distance from the edge', mn: 'Дэмжих гогцооны ирмэгээс зай', ja: 'サポートループと角の距離' }, min: 0.03, max: 0.7, step: 0.01, value: gap, onInput: (v) => ((gap = v), shape === 'loops' && (cache = null)) });
    UI.toggle(w.controls, { label: { en: 'Show the cage', mn: 'Торыг харуулах', ja: 'ケージを表示' }, value: true, onChange: (v) => (cage = v) });
    UI.toggle(w.controls, { label: 'Shade Smooth', value: true, onChange: (v) => (smooth = v) });
    UI.toggle(w.controls, { label: { en: 'Show one step of the rule (level 0 → 1)', mn: 'Дүрмийн нэг алхмыг харуулах (0 → 1)', ja: 'ルールの1ステップを表示（0 → 1）' }, onChange: (v) => (rule = v) });

    let cache = null;
    function build() {
      let m;
      if (shape === 'cube') m = Mesh.cube(1);
      else if (shape === 'loops') m = Mesh.gridCube([-1, -1 + gap, 1 - gap, 1]);
      else m = recenter(Mesh.cylinder(8, 1, 2));
      const levels = [m];
      for (let i = 0; i < 3; i++) levels.push(Mesh.catmullClark(levels[i]));
      const cc = levels[1];
      // the numbers for one corner vertex (vertex 0)
      const P = m.v[0];
      const faces = m.f.filter((f) => f.includes(0));
      const edges = Mesh.edges(m).filter(([a, b]) => a === 0 || b === 0);
      const avg = (pts) => V3.scale(pts.reduce((a, p) => V3.add(a, p), [0, 0, 0]), 1 / pts.length);
      const F = avg(faces.map((f) => avg(f.map((i) => m.v[i]))));
      const R = avg(edges.map(([a, b]) => V3.scale(V3.add(m.v[a], m.v[b]), 0.5)));
      cache = { levels, cc, ex: { P, F, R, n: edges.length, out: cc.v[0] } };
    }

    APP.anim(el, (t, dt) => {
      if (!cache) build();
      view.update(dt);
      view.begin();
      view.grid(4);
      const m = cache.levels[level], base = cache.levels[0];
      shaded(view, r, m, '#b4b9c2', smooth);
      if (cage) view.wire(base, { color: 'rgba(255,166,77,.85)', width: 1.3, verts: 2.5, vertColor: '#ffa64d' });
      if (rule) {
        const cc = cache.cc, nV = base.v.length, nF = base.f.length;
        cc.v.forEach((p, i) => {
          if (i < nV) {
            view.line(base.v[i], p, C.accent, 1.5);
            view.dot(p, 4, C.accent);
          } else if (i < nV + nF) view.dot(p, 4, C.z);
          else view.dot(p, 3.5, C.y);
        });
      }
      const counts = cache.levels.map((x) => x.f.length);
      const ex = cache.ex, v3 = (p) => `(${p.map(f2).join(', ')})`;
      w.readout.innerHTML = `<div class="calc">${L({ en: 'faces', mn: 'талс', ja: '面の数' })}: ${counts.map((c, i) => (i === level ? `<b style="color:var(--accent)">${c}</b>` : c)).join(' → ')}</div>
      <div class="calc wrap"><span style="color:var(--z)">●</span> ${L({ en: 'face point = average of the face’s corners', mn: 'талсын цэг = талсын оройнуудын дундаж', ja: '面点＝面の角の平均' })}<br>
      <span style="color:var(--y)">●</span> ${L({ en: 'edge point = average of its 2 ends and 2 face points', mn: 'ирмэгийн цэг = 2 үзүүр ба 2 талсын цэгийн дундаж', ja: '辺点＝両端2点と隣の面点2つの平均' })}<br>
      <span style="color:var(--accent)">●</span> ${L({ en: 'old vertex moves to', mn: 'хуучин орой шилжинэ', ja: '元の頂点の移動先' })} (F + 2R + (n−3)P) / n</div>
      <div class="calc" style="font-size:12.5px">${L({ en: 'vertex #0', mn: 'орой #0', ja: '頂点 #0' })}: P = ${v3(ex.P)}, n = ${ex.n}<br>F = ${v3(ex.F)}<br>R = ${v3(ex.R)}<br>→ <b style="color:var(--accent)">${v3(ex.out)}</b></div>`;
    });
  }

  // ------------------------------------------------------------------ widget: modifier stack
  function modifiers(el) {
    const w = UI.frame(el, { aspect: 1.05, hint: { en: 'drag to orbit', mn: 'чирж эргүүлнэ', ja: 'ドラッグで回転' } });
    const view = new View3D(w.canvas, { g: w.g, dist: 12, yaw: -0.95, pitch: 0.42, target: [0, 1, 1.4] });
    const r = new Raster(8, 8);
    // base mesh: a square column, 8 segments tall, standing to the +X side
    const base = (() => {
      const v = [], f = [], SEG = 8, H = 3, sq = [[0.45, -0.3], [1.05, -0.3], [1.05, 0.3], [0.45, 0.3]];
      for (let k = 0; k <= SEG; k++) sq.forEach(([x, y]) => v.push([x, y, (k / SEG) * H]));
      for (let k = 0; k < SEG; k++) for (let j = 0; j < 4; j++) f.push([k * 4 + j, k * 4 + ((j + 1) % 4), (k + 1) * 4 + ((j + 1) % 4), (k + 1) * 4 + j]);
      f.push([3, 2, 1, 0], [SEG * 4, SEG * 4 + 1, SEG * 4 + 2, SEG * 4 + 3]);
      return { name: 'Column', v, f };
    })();
    const OPS = {
      mirror: (m) => {
        const n = m.v.length;
        return { v: m.v.concat(m.v.map(([x, y, z]) => [-x, y, z])), f: m.f.concat(m.f.map((f) => f.map((i) => i + n).reverse())) };
      },
      array: (m, p) => {
        const out = { v: [], f: [] };
        for (let c = 0; c < p.count; c++) {
          const off = out.v.length;
          out.v.push(...m.v.map(([x, y, z]) => [x, y + c * 1.0, z]));
          out.f.push(...m.f.map((f) => f.map((i) => i + off)));
        }
        return out;
      },
      twist: (m, p) => ({ v: m.v.map(([x, y, z]) => { const a = p.angle * DEG * (z / 3), c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c, z]; }), f: m.f }),
      subsurf: (m, p) => {
        let o = m;
        for (let i = 0; i < p.level; i++) o = Mesh.catmullClark(o);
        return o;
      },
    };
    const mods = [
      { id: 'mirror', name: 'Mirror', icon: '⇋', on: true, p: {} },
      { id: 'array', name: 'Array', icon: '⋮⋮', on: true, p: { count: 3 } },
      { id: 'twist', name: 'Simple Deform', icon: '↻', on: true, p: { angle: 120 } },
      { id: 'subsurf', name: 'Subdivision Surface', icon: '◍', on: false, p: { level: 1 } },
    ];
    let cage = true, dirty = true, result = null, steps = [];
    const list = h('div', { style: 'display:flex;flex-direction:column;gap:6px' });
    w.controls.append(h('div', { class: 'ro-h' }, L({ en: 'Modifier stack (runs top → bottom)', mn: 'Модификаторын овоо (дээрээс доош ажиллана)', ja: 'モディファイアースタック（上から下へ実行）' })), list);
    UI.toggle(w.controls, { label: { en: 'Show the original mesh (cage)', mn: 'Анхны мешийг харуулах', ja: '元のメッシュ（ケージ）を表示' }, value: true, onChange: (v) => (cage = v) });
    function renderList() {
      list.innerHTML = '';
      mods.forEach((m, i) => {
        const card = h('div', { style: `background:#2b2d31;border:1px solid ${m.on ? '#4a4d55' : '#33353a'};border-radius:8px;padding:6px 8px;opacity:${m.on ? 1 : 0.55}` });
        const head = h('div', { style: 'display:flex;align-items:center;gap:6px;font-size:13px' });
        const cb = h('input', { type: 'checkbox' });
        cb.checked = m.on;
        cb.addEventListener('change', () => ((m.on = cb.checked), (dirty = true), renderList()));
        const btn = (txt, dis, fn) => {
          const b = h('button', { type: 'button', class: 'ui-btn', style: 'padding:1px 8px;min-width:0', html: txt });
          b.disabled = dis;
          b.addEventListener('click', fn);
          return b;
        };
        head.append(cb, h('span', { style: 'color:#7fb2ff;width:18px;text-align:center', html: m.icon }), h('b', { style: 'flex:1', html: m.name + (m.id === 'twist' ? ' <span style="color:var(--dim);font-weight:400">(Twist)</span>' : '') }),
          btn('▲', i === 0, () => { mods.splice(i - 1, 0, mods.splice(i, 1)[0]); dirty = true; renderList(); }),
          btn('▼', i === mods.length - 1, () => { mods.splice(i + 1, 0, mods.splice(i, 1)[0]); dirty = true; renderList(); }));
        card.append(head);
        const set = (k) => (v) => ((m.p[k] = v), (dirty = true));
        if (m.id === 'array') UI.slider(card, { label: 'Count', min: 1, max: 5, step: 1, digits: 0, value: m.p.count, onInput: set('count') });
        if (m.id === 'twist') UI.slider(card, { label: 'Angle', min: -360, max: 360, step: 5, digits: 0, unit: '°', value: m.p.angle, onInput: set('angle') });
        if (m.id === 'subsurf') UI.slider(card, { label: 'Levels Viewport', min: 1, max: 2, step: 1, digits: 0, value: m.p.level, onInput: set('level') });
        if (m.id === 'mirror') card.append(h('div', { style: 'font-size:12px;color:var(--dim);margin:2px 0 0 26px' }, 'Axis: X'));
        list.append(card);
      });
    }
    renderList();
    APP.anim(el, (t, dt) => {
      if (dirty) {
        let m = base;
        steps = [['Base', base.f.length, null]];
        for (const md of mods)
          if (md.on) {
            m = OPS[md.id](m, md.p);
            steps.push([md.name, m.f.length, md.id]);
          }
        result = m;
        dirty = false;
        const on = mods.filter((x) => x.on);
        const SHORT = { mirror: 'Mirror', array: 'Array', twist: 'Twist', subsurf: 'Subsurf' };
        const comp = on.reduce((s, x) => `${SHORT[x.id]}(${s})`, 'base');
        w.readout.innerHTML = `<div class="calc wrap">result = ${comp}</div><div class="calc wrap">${steps.map(([n, c]) => `${n}: <b>${c}</b>`).join(' → ')} ${L({ en: 'faces', mn: 'талс', ja: '面' })}</div>`;
      }
      view.update(dt);
      view.begin();
      view.grid(5);
      shaded(view, r, result, '#a9b6c8', mods.some((x) => x.on && x.id === 'subsurf'));
      if (cage) view.wire(base, { color: 'rgba(255,166,77,.9)', width: 1.4 });
      view.axes(1.2);
    });
  }

  // ------------------------------------------------------------------ widget: production pipeline
  const STAGES = [
    { k: 'pre', icon: '✎', name: { en: 'Pre-production', mn: 'Бэлтгэл үе', ja: 'プリプロダクション' }, ws: '2D Animation / Storyboarding', what: { en: 'Story, concept art, storyboards, reference photos, an animatic (a rough timed slideshow of the shots). Decisions here are cheap; changes later are expensive.', mn: 'Түүх, концепт зураг, storyboard, лавлах зураг, аниматик (зураг авалтуудын ойролцоо хугацаатай слайд шоу). Энд гаргах шийдвэр хямд, дараа нь өөрчлөх нь үнэтэй.', ja: 'ストーリー、コンセプトアート、絵コンテ、参考写真、アニマティック（カットの尺を合わせたラフなスライドショー）。ここでの決定は安く、後での変更は高くつきます。' }, tools: 'Grease Pencil', other: 'Photoshop, Krita, Storyboard Pro' },
    { k: 'model', icon: '◆', name: { en: 'Modeling', mn: 'Загварчлал', ja: 'モデリング' }, ws: 'Layout · Modeling', what: { en: 'Building the meshes: characters, props, sets. Mostly Edit Mode tools and modifiers (this chapter).', mn: 'Меш бүтээх: дүр, эд зүйл, орчин. Ихэвчлэн Edit Mode-ийн хэрэгсэл ба модификатор (энэ бүлэг).', ja: 'メッシュを作る：キャラクター、小道具、セット。主に編集モードのツールとモディファイアー（この章）。' }, tools: 'E, I, Ctrl+R, Ctrl+B, K, Ctrl+1…5', other: 'Maya, 3ds Max, Cinema 4D, Modo' },
    { k: 'sculpt', icon: '✋', name: { en: 'Sculpting', mn: 'Баримал', ja: 'スカルプト' }, ws: 'Sculpting', what: { en: 'Shaping millions of polygons like digital clay: muscles, wrinkles, pores.', mn: 'Сая сая полигоныг дижитал шавар шиг хэлбэржүүлэх: булчин, үрчлээ, нүх сүв.', ja: '何百万ものポリゴンをデジタル粘土のように形作る：筋肉、しわ、毛穴。' }, tools: 'Dyntopo, Multires, Remesh (Ctrl+R)', other: 'ZBrush, Mudbox' },
    { k: 'retopo', icon: '▦', name: { en: 'Retopology & UVs', mn: 'Ретопологи ба UV', ja: 'リトポロジーとUV' }, ws: 'UV Editing', what: { en: 'Rebuilding a light, clean, quad mesh over the sculpt so it can animate, then unwrapping it (chapter {{#materials}}).', mn: 'Баримал дээр хөнгөн, цэвэр, дөрвөлжин меш дахин бүтээж хөдөлгөх боломжтой болгоод, дараа нь задлах ({{#materials}}-р бүлэг).', ja: 'スカルプトの上に軽くてきれいな四角形メッシュを作り直してアニメーションできるようにし、それをUV展開する（第{{#materials}}章）。' }, tools: 'Snap to Face, Shrinkwrap, U ▸ Unwrap', other: 'TopoGun, RizomUV, Maya' },
    { k: 'tex', icon: '🎨', name: { en: 'Texturing & shading', mn: 'Текстур ба шэйдинг', ja: 'テクスチャとシェーディング' }, ws: 'Texture Paint · Shading', what: { en: 'Painting colour, roughness and normal maps, baking detail from the sculpt, building materials with nodes.', mn: 'Өнгө, roughness, normal map будах, бариаас нарийн ширхэгийг bake хийх, зангилаагаар материал бүтээх.', ja: '色・ラフネス・ノーマルマップを描き、スカルプトのディテールをベイクし、ノードでマテリアルを組む。' }, tools: 'Principled BSDF, Bake (Cycles)', other: 'Substance 3D Painter, Mari' },
    { k: 'rig', icon: '🦴', name: { en: 'Rigging', mn: 'Rigging', ja: 'リギング' }, ws: 'Pose Mode · Weight Paint', what: { en: 'Building the skeleton, skin weights, IK and easy controls for the animators (chapter {{#animation}}).', mn: 'Араг яс, арьсны жин, IK болон аниматоруудад зориулсан хялбар удирдлагыг бүтээх ({{#animation}}-р бүлэг).', ja: '骨格、スキンウェイト、IK、アニメーター用の扱いやすいコントローラーを作る（第{{#animation}}章）。' }, tools: 'Armature, Ctrl+P, Rigify', other: 'Maya, AccuRig, Mixamo' },
    { k: 'anim', icon: '🏃', name: { en: 'Animation', mn: 'Хөдөлгөөнт дүрс', ja: 'アニメーション' }, ws: 'Animation', what: { en: 'Posing and timing with keyframes; or cleaning up motion-capture data.', mn: 'Түлхүүр кадраар поз ба цаг хугацааг тохируулах, эсвэл motion capture өгөгдлийг цэвэрлэх.', ja: 'キーフレームでポーズとタイミングを作る。またはモーションキャプチャのデータを整える。' }, tools: 'I, Graph Editor, Dope Sheet, NLA', other: 'Maya, MotionBuilder, Cascadeur' },
    { k: 'fx', icon: '💧', name: { en: 'Simulation / FX', mn: 'Симуляц / FX', ja: 'シミュレーション／エフェクト' }, ws: 'Physics properties · Geometry Nodes', what: { en: 'Cloth, hair, smoke, fire, water and destruction computed with physics.', mn: 'Физикээр тооцоолсон даавуу, үс, утаа, гал, ус, нурах.', ja: '物理で計算する布、髪、煙、炎、水、破壊。' }, tools: 'Cloth, Rigid Body, Mantaflow, Simulation Nodes', other: 'Houdini, EmberGen, Marvelous Designer' },
    { k: 'light', icon: '💡', name: { en: 'Lighting & rendering', mn: 'Гэрэлтүүлэг ба рендер', ja: 'ライティングとレンダリング' }, ws: 'Layout · Rendering', what: { en: 'Placing lights and cameras, then turning every frame into an image (chapter {{#render}}). A film frame can take hours on a render farm.', mn: 'Гэрэл ба камер байрлуулаад кадр бүрийг зураг болгох ({{#render}}-р бүлэг). Киноны нэг кадр render farm дээр хэдэн цаг үргэлжилж болно.', ja: 'ライトとカメラを置き、すべてのフレームを画像にする（第{{#render}}章）。映画の1フレームはレンダーファームで何時間もかかることがあります。' }, tools: 'F12, Cycles, EEVEE, View Layers', other: 'Arnold, V-Ray, RenderMan, Redshift, Octane' },
    { k: 'comp', icon: '⧉', name: { en: 'Compositing', mn: 'Композитинг', ja: 'コンポジット' }, ws: 'Compositing', what: { en: 'Combining render passes and live footage, colour grading, glow, depth of field: all on 2D images.', mn: 'Рендерийн давхарга ба бодит бичлэгийг нийлүүлэх, өнгө засах, гэрэлтэлт, гүний бүдгэрэл: бүгд 2D зураг дээр.', ja: 'レンダーパスや実写素材の合成、カラーグレーディング、グロー、被写界深度：すべて2D画像上の作業。' }, tools: 'Compositor nodes, Render Passes', other: 'Nuke, After Effects, DaVinci Resolve (Fusion)' },
    { k: 'out', icon: '🎬', name: { en: 'Editing & output', mn: 'Монтаж ба гаргалт', ja: '編集と書き出し' }, ws: 'Video Editing · Output properties', what: { en: 'Cutting the shots together with sound and exporting the video. For a game, models are exported instead (FBX, glTF) and the game engine renders them in real time.', mn: 'Зураг авалтуудыг дуутай нь холбоод видео экспортлох. Тоглоомын хувьд загваруудыг (FBX, glTF) экспортлох ба тоглоомын хөдөлгүүр тэдгээрийг бодит цагт рендерлэнэ.', ja: 'カットを音と一緒につないで動画を書き出す。ゲームの場合はモデルを（FBX、glTFで）書き出し、ゲームエンジンがリアルタイムでレンダリングします。' }, tools: 'Video Sequencer, File ▸ Export', other: 'Premiere Pro, DaVinci Resolve, Unreal, Unity, Godot' },
  ];
  function workflow(el) {
    el.classList.add('widget');
    let cur = 1;
    const wrap = h('div', { style: 'padding:14px' });
    const strip = h('div', { style: 'display:flex;flex-wrap:wrap;gap:6px;align-items:center' });
    const detail = h('div', { style: 'margin-top:14px;background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:14px 16px;min-height:150px' });
    wrap.append(strip, detail);
    el.append(wrap);
    function render() {
      strip.innerHTML = '';
      STAGES.forEach((s, i) => {
        const b = h('button', { type: 'button', class: 'ui-btn' + (i === cur ? ' on' : ''), style: `padding:6px 10px;${i === cur ? 'border-color:var(--accent);color:var(--accent);background:#3a2c1c' : ''}`, html: `<span style="opacity:.8">${s.icon}</span> ${L(s.name)}` });
        b.addEventListener('click', () => ((cur = i), render()));
        strip.append(b);
        if (i < STAGES.length - 1) strip.append(h('span', { style: 'color:var(--dim)' }, '→'));
      });
      const s = STAGES[cur];
      const row = (k, v) => `<tr><td style="color:var(--dim);padding:3px 12px 3px 0;white-space:nowrap;vertical-align:top">${k}</td><td style="padding:3px 0">${v}</td></tr>`;
      detail.innerHTML = `<div style="font-size:18px;font-weight:700;margin-bottom:6px">${s.icon} ${cur + 1}. ${L(s.name)}</div><p style="margin:0 0 10px">${L(s.what)}</p><table style="font-size:14px;border-collapse:collapse">${row(L({ en: 'Blender workspace', mn: 'Blender ажлын орчин', ja: 'Blenderのワークスペース' }), `<b style="color:var(--accent)">${s.ws}</b>`)}${row(L({ en: 'Key tools', mn: 'Гол хэрэгсэл', ja: '主なツール' }), s.tools)}${row(L({ en: 'Other software', mn: 'Бусад программ', ja: 'ほかのソフト' }), s.other)}</table>`;
    }
    render();
  }

  // ------------------------------------------------------------------ text
  const body = {
    en: `
<h2>Object Mode and Edit Mode</h2>
<p>Everything you've learned comes together in modeling. Blender keeps two things separate:</p>
<ul><li><strong>Object Mode</strong> moves the whole object. You are changing its <em>transform matrix</em> (chapter 5); the vertices inside don't change.</li>
<li><strong>Edit Mode</strong> (<kbd>Tab</kbd>) changes the mesh itself: its vertices, edges and faces (chapter 2).</li></ul>
<p>That's why a classic beginner problem happens: you scale a cube to 0.1 in Object Mode, add a Bevel, and the bevel comes out huge and stretched. The modifier works on the vertices, which still think the cube is full size. <kbd>Ctrl</kbd>+<kbd>A</kbd> ▸ <b>Scale</b> (“apply scale”) multiplies the matrix into the vertices and resets the scale to 1.</p>
${box('blender', 'en', `<p>The Edit Mode tools you will use thousands of times:</p>
<table class="t">
<tr><td><kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd></td><td>vertex / edge / face select</td></tr>
<tr><td><kbd>E</kbd></td><td><b>Extrude</b>: pull new geometry out of the selection</td></tr>
<tr><td><kbd>I</kbd></td><td><b>Inset</b>: a smaller face inside the face</td></tr>
<tr><td><kbd>Ctrl</kbd>+<kbd>R</kbd></td><td><b>Loop Cut</b>: a new edge loop around the form</td></tr>
<tr><td><kbd>Ctrl</kbd>+<kbd>B</kbd></td><td><b>Bevel</b>: round off edges</td></tr>
<tr><td><kbd>K</kbd></td><td><b>Knife</b>: draw new edges by hand</td></tr>
<tr><td><kbd>M</kbd></td><td><b>Merge</b> vertices</td></tr>
<tr><td><kbd>Alt</kbd>+click</td><td>select a whole edge loop</td></tr>
<tr><td><kbd>O</kbd></td><td><b>Proportional editing</b>: neighbours follow with a falloff</td></tr>
<tr><td><kbd>Ctrl</kbd>+<kbd>A</kbd></td><td>(Object Mode) <b>Apply</b> rotation / scale</td></tr></table>`)}

<h2>Topology: how the faces are connected</h2>
<p><strong>Topology</strong> means the way vertices are connected, regardless of where they are. Modelers care a lot about it:</p>
<ul><li><strong>Quads</strong> (4-sided faces) are preferred. They line up into <strong>edge loops</strong>: rows of edges that run around a form, like the lines around an arm. You can select a loop with one click, add one with Loop Cut, and they bend nicely when the model is animated.</li>
<li><strong>Triangles</strong> are fine on flat areas and in finished game models; the GPU splits everything into triangles anyway (chapter 2).</li>
<li><strong>N-gons</strong> (5 or more sides) are fine on flat surfaces but cause pinching when subdivided or deformed.</li>
<li>A <strong>pole</strong> is a vertex with 3, or 5 or more, edges. Poles can't be avoided, but good modelers hide them on flat areas.</li></ul>

<h2>Subdivision surfaces</h2>
<p>Smooth, organic shapes (characters, cars, phones) are usually modelled as a simple, low-poly <strong>cage</strong>. A <strong>subdivision surface</strong> then turns it into a smooth surface. The most common algorithm, <strong>Catmull–Clark</strong> (1978), splits every face into quads and repositions every point by averaging its neighbours. Each level turns every quad into 4 quads, and after a few levels the result approaches a perfectly smooth <em>limit surface</em>. Edwin Catmull later co-founded Pixar, and Blender uses Pixar's open-source OpenSubdiv library for this.</p>
<div data-w="subdivision"></div>
${box('try', 'en', `<ul><li>A plain <b>Cube</b> melts into a blob, because subdivision averages everything. Switch to <b>+ support loops</b> and move the loops close to the edges: the corners get sharp again. These <em>support</em> (or <em>holding</em>) <em>loops</em> are how hard-surface modelers control sharpness.</li>
<li>Choose the <b>Cylinder</b>: its caps are 8-sided n-gons. After subdividing, the centre of each cap becomes a pole with 8 edges and the surface around it wobbles.</li>
<li>Turn on <b>Show one step</b>: <span style="color:var(--z)">blue</span> face points, <span style="color:var(--y)">green</span> edge points, and <span style="color:var(--accent)">orange</span> lines showing how far each old vertex is pulled inwards. The readout calculates the cube's corner: (F + 2R)/3 with n = 3.</li>
<li>Turn off <b>Shade Smooth</b> to see the real facets. Smooth shading only interpolates the normals (chapter 7).</li></ul>`)}

<h2>Modifiers: non-destructive editing</h2>
<p>A <strong>modifier</strong> is a function that takes a mesh and returns a new mesh. Blender runs it every time the scene is drawn, and the original mesh is never changed. Several modifiers form a <strong>stack</strong> that runs from top to bottom, which is just function composition:</p>
<div class="eq">result = m₃( m₂( m₁( base ) ) )</div>
<p>As with matrices in chapter 5, the <strong>order matters</strong>. Because nothing is permanent, you can keep editing the simple base mesh, change a number, or turn a modifier off at any time. When you're happy, <b>Apply</b> makes the result real.</p>
<div data-w="modifiers"></div>
${box('try', 'en', `<ul><li>The orange wire is the only mesh that really exists: one column. Mirror makes it two, Array makes rows, Twist bends them.</li>
<li>Move <b>Simple Deform</b> above <b>Array</b> with ▲: now each column is twisted on its own, and the copies are made afterwards, so they all look the same. Below Array, the whole group spirals around the centre like a DNA helix.</li>
<li>Turn on <b>Subdivision Surface</b> and watch the face count multiply.</li></ul>`)}
<table class="t">
<tr><td><b>Mirror</b></td><td>model half, get the symmetric other half for free</td></tr>
<tr><td><b>Array</b></td><td>repeat along a line or curve (stairs, fences, chains)</td></tr>
<tr><td><b>Bevel</b></td><td>rounded edges that catch the light</td></tr>
<tr><td><b>Solidify</b></td><td>give a thin surface thickness</td></tr>
<tr><td><b>Boolean</b></td><td>cut one object out of another, or join them (union, difference, intersect)</td></tr>
<tr><td><b>Subdivision Surface</b></td><td>smooth it, as above</td></tr>
<tr><td><b>Armature</b></td><td>the skinning of chapter {{#animation}} is a modifier too!</td></tr>
<tr><td><b>Geometry Nodes</b></td><td>build your own modifier from nodes</td></tr></table>
<p><strong>Geometry Nodes</strong> are for geometry what shader nodes are for colours: you build a procedure (“scatter 1,000 rocks on the faces that point up, randomise their size”) instead of placing things by hand. Houdini, used for film effects, works almost entirely this way. This style is called <strong>procedural</strong> modeling.</p>

<h2>Sculpting, retopology and baking</h2>
<p>Very detailed models (a dragon's scales, a face's wrinkles) are often <strong>sculpted</strong> with brushes like digital clay, at millions of polygons. That mesh is far too heavy to animate or to use in a game. So artists build a light, clean quad mesh over it (<strong>retopology</strong>). Then they <strong>bake</strong> the high-poly detail into a normal map (chapter {{#materials}}) that the light mesh uses. That is how a game character with 30,000 triangles can look like it has 10 million.</p>

<h2>The production pipeline</h2>
<p>A film or game asset passes through many stages, often handled by different specialists. Blender has a <strong>workspace</strong> tab for most of them (along the top of the window). Click a stage:</p>
<div data-w="workflow"></div>
<p>Big studios mix programs: modeling in Maya, sculpting in ZBrush, texturing in Substance Painter, FX in Houdini, rendering in RenderMan, compositing in Nuke. Blender is unusual because it covers the whole pipeline in one free program. The underlying ideas are the same everywhere: meshes, transforms, cameras, normals, materials, UVs, keyframes, bones, render engines. What you've learned on this site transfers to every one of them.</p>
${box('key', 'en', `<p>Object Mode changes the matrix, Edit Mode changes the vertices. Good topology = quads in edge loops. Subdivision smooths a light cage by averaging; support loops keep edges sharp. Modifiers are a stack of functions, applied in order, that never destroy the original.</p>`)}`,

    mn: `
<h2>Object Mode ба Edit Mode</h2>
<p>Таны сурсан бүх зүйл загварчлалд нэгдэнэ. Blender хоёр зүйлийг тусад нь хадгалдаг:</p>
<ul><li><strong>Object Mode</strong> бүх объектыг хөдөлгөнө. Та түүний <em>хувиргалтын матрицыг</em> (5-р бүлэг) өөрчилж байгаа бөгөөд доторх оройнууд өөрчлөгдөхгүй.</li>
<li><strong>Edit Mode</strong> (<kbd>Tab</kbd>) мешийг өөрийг нь буюу орой, ирмэг, талсыг өөрчилнө (2-р бүлэг).</li></ul>
<p>Тиймээс эхлэгчдийн сонгодог асуудал гардаг: Object Mode-д кубыг 0.1 болгож жижигрүүлээд Bevel нэмэхэд bevel асар том, сунасан гарна. Модификатор оройнууд дээр ажилладаг бөгөөд тэд куб бүтэн хэмжээтэй гэж бодсон хэвээр байна. <kbd>Ctrl</kbd>+<kbd>A</kbd> ▸ <b>Scale</b> («apply scale») матрицыг оройнуудад үржүүлж, хэмжээг 1 болгож буцаана.</p>
${box('blender', 'mn', `<p>Та мянга мянган удаа ашиглах Edit Mode-ийн хэрэгслүүд:</p>
<table class="t">
<tr><td><kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd></td><td>орой / ирмэг / талс сонгох</td></tr>
<tr><td><kbd>E</kbd></td><td><b>Extrude</b>: сонголтоос шинэ геометр сугалах</td></tr>
<tr><td><kbd>I</kbd></td><td><b>Inset</b>: талсын дотор жижиг талс</td></tr>
<tr><td><kbd>Ctrl</kbd>+<kbd>R</kbd></td><td><b>Loop Cut</b>: хэлбэрийг тойрсон шинэ ирмэгийн гогцоо</td></tr>
<tr><td><kbd>Ctrl</kbd>+<kbd>B</kbd></td><td><b>Bevel</b>: ирмэгийг бөөрөнхийлөх</td></tr>
<tr><td><kbd>K</kbd></td><td><b>Knife</b>: шинэ ирмэгийг гараар зурах</td></tr>
<tr><td><kbd>M</kbd></td><td>оройнуудыг <b>Merge</b> хийх (нэгтгэх)</td></tr>
<tr><td><kbd>Alt</kbd>+товших</td><td>бүхэл ирмэгийн гогцоо сонгох</td></tr>
<tr><td><kbd>O</kbd></td><td><b>Proportional editing</b>: хөршүүд суларч дагана</td></tr>
<tr><td><kbd>Ctrl</kbd>+<kbd>A</kbd></td><td>(Object Mode) эргэлт / хэмжээг <b>Apply</b> хийх</td></tr></table>`)}

<h2>Топологи: талсууд хэрхэн холбогдсон бэ</h2>
<p><strong>Топологи</strong> гэдэг нь оройнууд хаана байгаагаас үл хамааран хэрхэн холбогдсоныг хэлнэ. Загварчлагчид үүнд их анхаардаг:</p>
<ul><li><strong>Дөрвөлжин талс</strong> (quad) илүүд үзэгдэнэ. Тэд <strong>ирмэгийн гогцоо</strong> (edge loop) болж эгнэнэ: гарыг тойрсон шугам шиг хэлбэрийг тойрсон ирмэгийн эгнээ. Гогцоог нэг товшилтоор сонгож, Loop Cut-аар нэмж болох ба загварыг хөдөлгөхөд сайхан нугардаг.</li>
<li><strong>Гурвалжин</strong> хавтгай хэсэгт болон бэлэн тоглоомын загварт зүгээр. GPU ямар ч байсан бүгдийг гурвалжин болгон хуваадаг (2-р бүлэг).</li>
<li><strong>N-gon</strong> (5 ба түүнээс дээш талтай) хавтгай гадаргууд зүгээр ч хуваах эсвэл хэв гажуулахад чимхэгдэнэ.</li>
<li><strong>Туйл</strong> (pole) бол 3, эсвэл 5 ба түүнээс олон ирмэгтэй орой. Туйлаас зайлсхийх боломжгүй ч сайн загварчлагчид тэдгээрийг хавтгай хэсэгт нуудаг.</li></ul>

<h2>Хуваалтын гадаргуу (Subdivision surface)</h2>
<p>Гөлгөр, органик хэлбэрүүдийг (дүр, машин, утас) ихэвчлэн энгийн, цөөн полигонтой <strong>тор</strong> (cage) болгон загварчилдаг. Дараа нь <strong>хуваалтын гадаргуу</strong> түүнийг гөлгөр гадаргуу болгоно. Хамгийн түгээмэл алгоритм болох <strong>Catmull–Clark</strong> (1978) талс бүрийг дөрвөлжингүүдэд хувааж, цэг бүрийг хөршүүдийнх нь дунджаар дахин байрлуулна. Түвшин бүр дөрвөлжин бүрийг 4 дөрвөлжин болгох ба хэдэн түвшний дараа үр дүн төгс гөлгөр <em>хязгаар гадаргуу</em>-д ойртоно. Эдвин Катмулл хожим Pixar-ийг үүсгэн байгуулагчдын нэг болсон бөгөөд Blender үүнд Pixar-ийн нээлттэй эхийн OpenSubdiv санг ашигладаг.</p>
<div data-w="subdivision"></div>
${box('try', 'mn', `<ul><li>Энгийн <b>Куб</b> бөөн болж хайлна, учир нь хуваалт бүгдийг дундажладаг. <b>+ дэмжих гогцоо</b> руу шилжиж гогцоог ирмэгт ойртуул: булангууд дахин хурц болно. Эдгээр <em>дэмжих</em> (<em>holding</em>) <em>гогцоо</em>-гоор хатуу гадаргуугийн загварчлагчид хурцыг удирддаг.</li>
<li><b>Цилиндр</b>-ийг сонго: түүний тагнууд 8 талт n-gon. Хуваасны дараа таг бүрийн төв 8 ирмэгтэй туйл болж, эргэн тойрны гадаргуу долгиолно.</li>
<li><b>Дүрмийн нэг алхмыг харуулах</b>-ыг асаа: <span style="color:var(--z)">цэнхэр</span> талсын цэг, <span style="color:var(--y)">ногоон</span> ирмэгийн цэг, <span style="color:var(--accent)">улбар шар</span> шугамууд хуучин орой бүр дотогш хэр татагдсаныг харуулна. Тайлбар хэсэг кубын булангийн тооцоог харуулна: n = 3 үед (F + 2R)/3.</li>
<li><b>Shade Smooth</b>-ыг унтрааж жинхэнэ талсуудыг хар. Гөлгөр сүүдэрлэлт зөвхөн нормалиудыг интерполяц хийдэг (7-р бүлэг).</li></ul>`)}

<h2>Модификатор: устгалгүй засварлах</h2>
<p><strong>Модификатор</strong> бол меш аваад шинэ меш буцаадаг функц. Blender үүнийг үзэгдлийг зурах бүрт ажиллуулах бөгөөд анхны меш хэзээ ч өөрчлөгдөхгүй. Хэд хэдэн модификатор дээрээс доош ажилладаг <strong>овоо</strong> (stack) үүсгэнэ, энэ нь ердөө функцийн давхцал:</p>
<div class="eq">үр дүн = m₃( m₂( m₁( base ) ) )</div>
<p>5-р бүлгийн матрицууд шиг <strong>дараалал чухал</strong>. Юу ч байнгын биш учраас та энгийн суурь мешийг үргэлжлүүлэн засварлах, тоог өөрчлөх, модификаторыг хэзээ ч унтрааж болно. Сэтгэл хангалуун болмогц <b>Apply</b> үр дүнг жинхэнэ болгоно.</p>
<div data-w="modifiers"></div>
${box('try', 'mn', `<ul><li>Улбар шар утас бол үнэхээр байгаа цорын ганц меш: нэг багана. Mirror үүнийг хоёр болгож, Array эгнээ болгож, Twist нугалж байна.</li>
<li><b>Simple Deform</b>-ыг ▲-ээр <b>Array</b>-аас дээш зөө: одоо багана бүр өөрөө мушгигдаж, хуулбарууд дараа нь үүсэх тул бүгд ижил харагдана. Array-ийн доор байхад бүх бүлэг төвийг тойрон ДНХ-ийн спираль шиг мушгирна.</li>
<li><b>Subdivision Surface</b>-ыг асааж талсын тоо хэрхэн үржихийг хар.</li></ul>`)}
<table class="t">
<tr><td><b>Mirror</b></td><td>хагасыг нь загварчлаад тэгш хэмтэй нөгөө хагасыг үнэгүй авах</td></tr>
<tr><td><b>Array</b></td><td>шугам эсвэл муруйн дагуу давтах (шат, хашаа, гинж)</td></tr>
<tr><td><b>Bevel</b></td><td>гэрэл тусдаг бөөрөнхий ирмэг</td></tr>
<tr><td><b>Solidify</b></td><td>нимгэн гадаргууд зузаан өгөх</td></tr>
<tr><td><b>Boolean</b></td><td>нэг объектоос нөгөөг хасах, эсвэл нийлүүлэх (union, difference, intersect)</td></tr>
<tr><td><b>Subdivision Surface</b></td><td>дээрхтэй адил гөлгөр болгох</td></tr>
<tr><td><b>Armature</b></td><td>11-р бүлгийн арьсжуулалт ч мөн модификатор!</td></tr>
<tr><td><b>Geometry Nodes</b></td><td>зангилаагаар өөрийн модификаторыг бүтээх</td></tr></table>
<p><strong>Geometry Nodes</strong> нь шэйдер зангилаа өнгөнд ямар байдаг шиг геометрт тийм: та юмыг гараар байрлуулахын оронд процедур («дээшээ харсан талсууд дээр 1,000 чулуу цацаж, хэмжээг санамсаргүй болго») бүтээнэ. Киноны эффектэд хэрэглэдэг Houdini бараг бүхэлдээ ийм байдлаар ажилладаг. Энэ хэв маягийг <strong>процедур</strong> загварчлал гэнэ.</p>

<h2>Баримал, ретопологи ба bake</h2>
<p>Маш нарийн загваруудыг (лууны хайрс, нүүрний үрчлээ) ихэвчлэн сая сая полигонтойгоор дижитал шавар шиг бийрээр <strong>баримал</strong> (sculpt) хийдэг. Тэр меш хөдөлгөх эсвэл тоглоомд ашиглахад хэтэрхий хүнд. Тиймээс уран бүтээлчид түүн дээр хөнгөн, цэвэр дөрвөлжин меш бүтээнэ (<strong>ретопологи</strong>). Дараа нь өндөр полигоны нарийн ширхэгийг хөнгөн мешийн ашиглах normal map ({{#materials}}-р бүлэг) руу <strong>bake</strong> хийнэ. Ингэж 30,000 гурвалжинтай тоглоомын дүр 10 сая полигонтой мэт харагдаж чадна.</p>

<h2>Үйлдвэрлэлийн дамжлага</h2>
<p>Кино эсвэл тоглоомын эх хөрөнгө олон үе шатыг дамждаг бөгөөд тэдгээрийг ихэвчлэн өөр өөр мэргэжилтнүүд хариуцдаг. Blender ихэнхэд нь <strong>ажлын орчин</strong> (workspace) табтай (цонхны дээд хэсэгт). Үе шатыг дарж үз:</p>
<div data-w="workflow"></div>
<p>Том студиуд программуудыг хольж хэрэглэдэг: Maya-д загварчлах, ZBrush-д баримал, Substance Painter-т текстур, Houdini-д FX, RenderMan-д рендер, Nuke-д композит. Blender нь бүх дамжлагыг нэг үнэгүй программд багтаадгаараа онцгой. Суурь санаанууд хаа сайгүй ижил: меш, хувиргалт, камер, нормаль, материал, UV, түлхүүр кадр, яс, рендер хөдөлгүүр. Энэ сайтаас сурсан зүйл чинь тэр бүгдэд хэрэг болно.</p>
${box('key', 'mn', `<p>Object Mode матрицыг, Edit Mode оройнуудыг өөрчилнө. Сайн топологи = ирмэгийн гогцоонд эгнэсэн дөрвөлжингүүд. Хуваалт хөнгөн торыг дундажлах замаар гөлгөр болгох ба дэмжих гогцоо ирмэгийг хурц байлгана. Модификатор бол анхны мешийг хэзээ ч устгадаггүй, дарааллаар ажилладаг функцийн овоо.</p>`)}`,

    ja: `
<h2>オブジェクトモードと編集モード</h2>
<p>ここまで学んだことは、すべてモデリングで1つになります。Blenderは2つのものを分けて持っています：</p>
<ul><li><strong>オブジェクトモード</strong>はオブジェクト全体を動かします。変えているのは<em>トランスフォーム行列</em>（第5章）で、中の頂点は変わりません。</li>
<li><strong>編集モード</strong>（<kbd>Tab</kbd>）はメッシュそのもの、つまり頂点・辺・面を変えます（第2章）。</li></ul>
<p>だから初心者によくある問題が起きます。オブジェクトモードで立方体を0.1に縮めてからベベルを付けると、ベベルが巨大で引き伸ばされた形になります。モディファイアーは頂点に対して働きますが、頂点はまだ立方体が元の大きさだと思っているからです。<kbd>Ctrl</kbd>+<kbd>A</kbd> ▸ <b>Scale</b>（「スケールを適用」）で、行列を頂点に掛け込んでスケールを1に戻せます。</p>
${box('blender', 'ja', `<p>何千回も使うことになる編集モードのツール：</p>
<table class="t">
<tr><td><kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd></td><td>頂点／辺／面の選択</td></tr>
<tr><td><kbd>E</kbd></td><td><b>押し出し</b>（Extrude）：選択から新しいジオメトリを引き出す</td></tr>
<tr><td><kbd>I</kbd></td><td><b>差し込み</b>（Inset）：面の内側に小さな面を作る</td></tr>
<tr><td><kbd>Ctrl</kbd>+<kbd>R</kbd></td><td><b>ループカット</b>：形をぐるっと回る新しい辺ループ</td></tr>
<tr><td><kbd>Ctrl</kbd>+<kbd>B</kbd></td><td><b>ベベル</b>：角を丸める</td></tr>
<tr><td><kbd>K</kbd></td><td><b>ナイフ</b>：新しい辺を手で描く</td></tr>
<tr><td><kbd>M</kbd></td><td>頂点の<b>マージ</b>（結合）</td></tr>
<tr><td><kbd>Alt</kbd>+クリック</td><td>辺ループ全体を選択</td></tr>
<tr><td><kbd>O</kbd></td><td><b>プロポーショナル編集</b>：周りもなめらかについてくる</td></tr>
<tr><td><kbd>Ctrl</kbd>+<kbd>A</kbd></td><td>（オブジェクトモード）回転／スケールを<b>適用</b></td></tr></table>`)}

<h2>トポロジー：面のつながり方</h2>
<p><strong>トポロジー</strong>とは、頂点がどこにあるかに関係なく、どうつながっているかのことです。モデラーはこれをとても気にします：</p>
<ul><li><strong>四角形</strong>（クアッド）が好まれます。四角形は<strong>辺ループ</strong>として並びます。腕をぐるっと回る線のように、形を一周する辺の列です。ループはワンクリックで選べ、ループカットで追加でき、アニメーションでもきれいに曲がります。</li>
<li><strong>三角形</strong>は平らな部分や完成したゲームモデルなら問題ありません。どうせGPUがすべてを三角形に分割します（第2章）。</li>
<li><strong>Nゴン</strong>（5辺以上）は平らな面なら問題ありませんが、細分化や変形をするとつまんだようなゆがみが出ます。</li>
<li><strong>ポール</strong>とは、辺が3本、または5本以上集まる頂点です。ポールは避けられませんが、上手なモデラーは平らな場所に隠します。</li></ul>

<h2>サブディビジョンサーフェス</h2>
<p>なめらかで有機的な形（キャラクター、車、スマホ）は、ふつう簡単でローポリな<strong>ケージ</strong>としてモデリングします。それを<strong>サブディビジョンサーフェス</strong>がなめらかな曲面にします。いちばん一般的なアルゴリズム <strong>Catmull–Clark</strong>（1978年）は、すべての面を四角形に分け、各点を周りの点の平均で置き直します。1レベルごとに四角形1枚が4枚になり、数レベルで完全になめらかな<em>極限曲面</em>に近づきます。エドウィン・キャットマルはのちにピクサーの共同創業者になりました。Blenderはこの処理に、ピクサーのオープンソースライブラリ OpenSubdiv を使っています。</p>
<div data-w="subdivision"></div>
${box('try', 'ja', `<ul><li>ただの<b>立方体</b>は、細分化ですべてが平均されるので、とろけたかたまりになります。<b>＋サポートループ</b>に切り替えて、ループを角に近づけてみましょう。角がまたシャープになります。この<em>サポートループ</em>（<em>ホールディングループ</em>）で、ハードサーフェスのモデラーはシャープさをコントロールします。</li>
<li><b>円柱</b>を選んでみましょう。ふたは8角形のNゴンです。細分化すると、ふたの中心が8本の辺の集まるポールになり、周りの面が波打ちます。</li>
<li><b>ルールの1ステップを表示</b>をオンにすると、<span style="color:var(--z)">青</span>の面点、<span style="color:var(--y)">緑</span>の辺点、そして元の頂点がどれだけ内側へ引かれたかを示す<span style="color:var(--accent)">オレンジ</span>の線が見えます。読み取り欄では立方体の角を計算しています：n = 3 なので (F + 2R)/3。</li>
<li><b>Shade Smooth</b> をオフにすると、本当の面の角ばりが見えます。スムーズシェーディングは法線を補間しているだけです（第7章）。</li></ul>`)}

<h2>モディファイアー：非破壊編集</h2>
<p><strong>モディファイアー</strong>は、メッシュを受け取って新しいメッシュを返す関数です。Blenderはシーンを描くたびにそれを実行し、元のメッシュは決して変わりません。複数のモディファイアーは上から下へ実行される<strong>スタック</strong>になります。これはただの関数の合成です：</p>
<div class="eq">結果 = m₃( m₂( m₁( base ) ) )</div>
<p>第5章の行列と同じく、<strong>順番が大事</strong>です。何も確定していないので、シンプルなベースメッシュを編集し続けたり、数値を変えたり、モディファイアーをいつでもオフにしたりできます。納得できたら<b>適用</b>（Apply）で結果を本物にします。</p>
<div data-w="modifiers"></div>
${box('try', 'ja', `<ul><li>オレンジの線が、実際に存在する唯一のメッシュ、1本の柱です。ミラーで2本になり、配列で列になり、ねじりで曲がります。</li>
<li>▲ で <b>Simple Deform</b> を <b>Array</b> の上に移動しましょう。各柱がそれぞれねじられ、そのあとで複製されるので、全部同じ形に見えます。Arrayの下にあるときは、グループ全体がDNAのらせんのように中心の周りでねじれます。</li>
<li><b>Subdivision Surface</b> をオンにして、面の数が掛け算で増えるのを見てみましょう。</li></ul>`)}
<table class="t">
<tr><td><b>Mirror</b></td><td>半分だけモデリングすれば、対称なもう半分がタダで手に入る</td></tr>
<tr><td><b>Array</b></td><td>直線やカーブに沿って繰り返す（階段、フェンス、鎖）</td></tr>
<tr><td><b>Bevel</b></td><td>光をとらえる丸い角</td></tr>
<tr><td><b>Solidify</b></td><td>薄い面に厚みを付ける</td></tr>
<tr><td><b>Boolean</b></td><td>あるオブジェクトで別のオブジェクトをくり抜く、または合体させる（和・差・積）</td></tr>
<tr><td><b>Subdivision Surface</b></td><td>上のようになめらかにする</td></tr>
<tr><td><b>Armature</b></td><td>第{{#animation}}章のスキニングもモディファイアー！</td></tr>
<tr><td><b>Geometry Nodes</b></td><td>ノードで自分だけのモディファイアーを作る</td></tr></table>
<p><strong>ジオメトリノード</strong>は、シェーダーノードが色に対してするのと同じことを形に対して行います。物を手で置く代わりに、手順（「上を向いた面に岩を1,000個ばらまき、大きさをランダムに」）を組み立てます。映画のエフェクトに使われる Houdini は、ほぼすべてこの方式で動きます。このやり方を<strong>プロシージャル</strong>モデリングといいます。</p>

<h2>スカルプト、リトポロジー、ベイク</h2>
<p>とても細かいモデル（ドラゴンのうろこ、顔のしわ）は、何百万ポリゴンでデジタル粘土のようにブラシで<strong>スカルプト</strong>することがよくあります。そのメッシュは、アニメーションやゲームに使うには重すぎます。そこでアーティストはその上に軽くてきれいな四角形メッシュを作り（<strong>リトポロジー</strong>）、ハイポリのディテールを、軽いメッシュ用のノーマルマップ（第{{#materials}}章）に<strong>ベイク</strong>します。こうして3万三角形のゲームキャラクターが、1000万ポリゴンあるかのように見えるのです。</p>

<h2>制作パイプライン</h2>
<p>映画やゲームのアセットは多くの工程を通り、それぞれ別の専門家が担当することもよくあります。Blenderにはそのほとんどに対応する<strong>ワークスペース</strong>のタブ（ウィンドウ上部）があります。工程をクリックしてみましょう：</p>
<div data-w="workflow"></div>
<p>大きなスタジオはソフトを組み合わせて使います。Mayaでモデリング、ZBrushでスカルプト、Substance Painterでテクスチャ、HoudiniでFX、RenderManでレンダリング、Nukeでコンポジット。Blenderは、パイプライン全体を1つの無料ソフトでこなせる点が珍しいのです。根っこにある考え方はどこでも同じです：メッシュ、トランスフォーム、カメラ、法線、マテリアル、UV、キーフレーム、ボーン、レンダーエンジン。このサイトで学んだことは、どのソフトでもそのまま役に立ちます。</p>
${box('key', 'ja', `<p>オブジェクトモードは行列を、編集モードは頂点を変える。よいトポロジー＝辺ループに並んだ四角形。サブディビジョンは軽いケージを平均化でなめらかにし、サポートループが角をシャープに保つ。モディファイアーは順番に実行される関数のスタックで、元のメッシュを壊さない。</p>`)}`,
  };

  APP.chapter({
    id: 'modeling',
    num: 15,
    part: 2,
    title: { en: 'Modeling, modifiers & the pipeline', mn: 'Загварчлал, модификатор ба дамжлага', ja: 'モデリング・モディファイアー・パイプライン' },
    lead: {
      en: 'How artists actually build meshes, why subdivision makes them smooth, and how a whole film or game goes from idea to final frames.',
      mn: 'Уран бүтээлчид меш хэрхэн бүтээдэг, хуваалт яагаад гөлгөр болгодог, бүхэл кино эсвэл тоглоом санаанаас эцсийн кадр хүртэл хэрхэн явдаг вэ.',
      ja: 'アーティストが実際にメッシュをどう作るか、なぜサブディビジョンでなめらかになるのか、そして映画やゲームがアイデアから最終フレームまでどう進むのか。',
    },
    blurb: { en: 'Edit Mode, topology, subdivision, modifiers, workflow.', mn: 'Edit Mode, топологи, хуваалт, модификатор, ажлын дамжлага.', ja: '編集モード・トポロジー・サブディビジョン・モディファイアー・ワークフロー。' },
    body,
    widgets: { subdivision, modifiers, workflow },
  });
})();
