(function () {
  const { UI, L, box } = APP;
  const C = UI.C;
  const f2 = (v) => UI.f(v, 2);

  // ------------------------------------------------------------------ widget: axes, handedness and units on the way to an engine
  // m: Blender (x, y, z) → engine coordinates, as a 3×3 matrix (rows). d: engine → our Z-up right-handed display.
  const TARGET = {
    gltf: { name: 'glTF / Godot', up: 'Y', fwd: '+Z', hand: { en: 'right-handed', mn: 'баруун гарын', ja: '右手系' }, unit: 'm', scale: 1, m: [[1, 0, 0], [0, 0, 1], [0, -1, 0]], d: [[1, 0, 0], [0, 0, -1], [0, 1, 0]] },
    unity: { name: 'Unity (FBX)', up: 'Y', fwd: '+Z', hand: { en: 'left-handed', mn: 'зүүн гарын', ja: '左手系' }, unit: 'm', scale: 1, m: [[-1, 0, 0], [0, 0, 1], [0, -1, 0]], d: [[1, 0, 0], [0, 0, 1], [0, 1, 0]] },
    unreal: { name: 'Unreal (FBX)', up: 'Z', fwd: '+X', hand: { en: 'left-handed', mn: 'зүүн гарын', ja: '左手系' }, unit: 'cm', scale: 100, m: [[1, 0, 0], [0, -1, 0], [0, 0, 1]], d: [[1, 0, 0], [0, -1, 0], [0, 0, 1]] },
  };
  const mul3 = (a, b) => a.map((r) => [0, 1, 2].map((j) => r[0] * b[0][j] + r[1] * b[1][j] + r[2] * b[2][j]));
  const app3 = (m, v) => m.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
  const det3 = (m) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const to4 = (m) => [m[0][0], m[0][1], m[0][2], 0, m[1][0], m[1][1], m[1][2], 0, m[2][0], m[2][1], m[2][2], 0, 0, 0, 0, 1];
  const ID = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  // a little figure: front is −Y (Blender’s front view), its right hand at −X
  const FIG = Mesh.merge(
    // Mesh.box takes half-sizes
    Mesh.box(0.12, 0, 0.4, 0.08, 0.1, 0.4),
    Mesh.box(-0.12, 0, 0.4, 0.08, 0.1, 0.4),
    Mesh.box(0, 0, 1.15, 0.27, 0.15, 0.35),
    Mesh.box(-0.36, 0, 1.15, 0.07, 0.08, 0.33),
    Mesh.box(0.36, 0, 1.15, 0.07, 0.08, 0.33),
    Mesh.box(0, 0, 1.65, 0.15, 0.15, 0.15),
    Mesh.box(0, -0.2, 1.65, 0.04, 0.06, 0.04)
  );
  // a mirroring matrix turns faces inside out; exporters reverse the winding, and so do we
  const FIGR = { v: FIG.v, f: FIG.f.map((f) => f.slice().reverse()) };
  const FIGCOL = ['#7b8594', '#7b8594', '#5fa8ff', '#ff7a7a', '#c9d1db', '#f0c9a0', '#ffa64d'];
  function axes(el) {
    const w = UI.frame(el, { aspect: 0.8, hint: { en: 'drag to orbit · the red sleeve is the right hand', mn: 'чирж эргүүл · улаан ханцуй баруун гар', ja: 'ドラッグで回転・赤い袖が右手' } });
    const v = new View3D(w.canvas, { g: w.g, dist: 7.5, yaw: -0.55, pitch: 0.3, target: [0, 0, 0.9] });
    const st = { t: 'gltf', conv: false, unit: false };
    UI.seg(w.controls, { label: { en: 'Export to', mn: 'Экспортлох газар', ja: '書き出し先' }, options: Object.entries(TARGET).map(([k, t]) => [k, t.name]), value: st.t, onChange: (x) => (st.t = x) });
    UI.toggle(w.controls, { label: { en: 'Convert axes (Forward / Up in the exporter)', mn: 'Тэнхлэг хөрвүүлэх (экспортлогчийн Forward / Up)', ja: '軸を変換（エクスポーターの前方／上）' }, value: st.conv, onChange: (x) => (st.conv = x) });
    UI.toggle(w.controls, { label: { en: 'Apply unit scale', mn: 'Нэгжийн масштаб хэрэглэх', ja: '単位スケールを適用' }, value: st.unit, onChange: (x) => (st.unit = x) });
    let lastKey = '';
    APP.anim(el, (t, dt) => {
      v.update(dt);
      const ctx = v.begin();
      const T = TARGET[st.t], M = st.conv ? T.m : ID, s = st.unit ? T.scale : 1;
      // engine units are drawn so that one metre looks like one metre: divide by the engine’s units per metre
      const show = mul3(T.d, M).map((r) => r.map((c) => (c * s) / T.scale));
      v.grid(3);
      v.zmesh([{ mesh: det3(show) < 0 ? FIGR : FIG, M: to4(show), color: (i) => FIGCOL[Math.floor(i / 6)] }]);
      // the engine’s own axes, drawn in the engine’s orientation
      ['X', 'Y', 'Z'].forEach((a, k) => {
        const e = [0, 0, 0];
        e[k] = 2.4;
        const p = app3(T.d, e);
        v.arrow([0, 0, 0], p, [C.x, C.y, C.z][k], 2.5);
        v.label(p, a, [C.x, C.y, C.z][k], { size: 13, weight: 700, bg: null });
      });
      const key = JSON.stringify(st) + L({ en: 'x', mn: 'x', ja: 'x' });
      if (key !== lastKey) {
        lastKey = key;
        const full = M.map((r) => r.map((c) => c * s)), p = app3(full, [0.3, -0.2, 1.8]);
        const upright = st.conv;
        const mat = UI.mat(full.map((r) => r.map((c) => (Math.abs(c) < 1e-9 ? '0' : String(c)))), {});
        w.readout.innerHTML =
          `<div class="calc wrap">${T.name}: ${L({ en: 'up', mn: 'дээш', ja: '上' })} <b>${T.up}</b> · ${L({ en: 'model front faces', mn: 'загварын нүүр', ja: 'モデルの正面' })} ${T.fwd} · ${L(T.hand)} · 1 ${L({ en: 'unit', mn: 'нэгж', ja: '単位' })} = 1 ${T.unit}<br>Blender: ${L({ en: 'up', mn: 'дээш', ja: '上' })} <b>Z</b> · ${L({ en: 'front', mn: 'нүүр', ja: '正面' })} −Y · ${L({ en: 'right-handed', mn: 'баруун гарын', ja: '右手系' })} · 1 m</div>` +
          `<div class="calc wrap" style="display:flex;align-items:center;gap:8px">p<sub>${L({ en: 'engine', mn: 'хөдөлгүүр', ja: 'エンジン' })}</sub> = ${mat} p<sub>Blender</sub></div>` +
          `<div class="calc wrap">${L({ en: 'top of the head', mn: 'толгойн орой', ja: '頭のてっぺん' })} (0.3, −0.2, 1.8) m → (${p.map((c) => UI.f(c, 1)).join(', ')}) ${T.unit}</div>` +
          `<div class="calc wrap">det = ${det3(M) > 0 ? '+1' : '−1'}${det3(M) < 0 ? L({ en: ' (a mirror: the handedness changes)', mn: ' (толин тусгал: гарын чиглэл солигдоно)', ja: '（鏡映：手系が変わる）' }) : ''}</div>` +
          `<div class="calc wrap muted">${L(
            !upright
              ? { en: 'The numbers were copied as they are, but this engine reads a different axis as up: the figure lies on its back. The exporter’s Forward / Up settings rotate it on the way out.', mn: 'Тоог байгаагаар нь хуулсан ч энэ хөдөлгүүр өөр тэнхлэгийг дээш гэж уншдаг: дүрс нуруугаараа хэвтэнэ. Экспортлогчийн Forward / Up тохиргоо гарах замд нь эргүүлнэ.', ja: '数値はそのままコピーされたが、このエンジンは別の軸を上として読む。人形があお向けに寝てしまう。エクスポーターの前方／上の設定が、出ていくときに回転させる。' }
              : T.scale !== 1 && !st.unit
                ? { en: 'Upright, but Unreal counts in centimetres: 1.8 Blender metres arrive as 1.8 cm, a tiny figure. Apply the unit scale (×100), or set Blender’s Unit Scale to 0.01.', mn: 'Босоо болсон ч Unreal сантиметрээр тоолно: Blender-ийн 1.8 метр 1.8 см болж очно, жижигхэн дүрс. Нэгжийн масштаб (×100) хэрэглэ, эсвэл Blender-ийн Unit Scale-ийг 0.01 болго.', ja: '立ったが、Unrealはセンチメートルで数える。Blenderの1.8メートルが1.8 cmで届き、小さな人形に。単位スケール（×100）を適用するか、BlenderのUnit Scaleを0.01に。' }
                : det3(M) < 0
                  ? { en: 'Correct. The matrix has determinant −1, because a right-handed scene has to be mirrored into a left-handed engine. The exporter flips one axis so that the model itself is not mirrored: the red sleeve is still the right hand.', mn: 'Зөв. Баруун гарын үзэгдлийг зүүн гарын хөдөлгүүр рүү толин тусгах ёстой тул матрицын детерминант −1. Загвар өөрөө толин тусгагдахгүйн тулд экспортлогч нэг тэнхлэгийг урвуулна: улаан ханцуй баруун гар хэвээр.', ja: '正しい。右手系のシーンを左手系のエンジンへ移すには鏡映が必要なので、行列の行列式は −1。モデル自体が鏡像にならないようエクスポーターが1軸を反転する。赤い袖は右手のまま。' }
                  : { en: 'Correct: a plain −90° turn around X. Z-up becomes Y-up and Blender’s front (−Y) becomes +Z, the front glTF expects.', mn: 'Зөв: X-ийг тойрсон энгийн −90° эргэлт. Z-дээш нь Y-дээш болж, Blender-ийн нүүр (−Y) glTF-ийн хүлээдэг +Z нүүр болно.', ja: '正しい：Xまわりの単純な −90° 回転。Z上がY上になり、Blenderの正面（−Y）が glTF の期待する +Z になる。' }
          )}</div>`;
      }
    });
  }

  // ------------------------------------------------------------------ widget: LODs, triangles and draw calls
  const TRIS = [3000, 800, 200, 2];
  const LODCOL = ['#ffffff', '#8bdc2a', '#ffe066', '#ff4f6a'];
  const TREES = (() => {
    const out = [];
    for (let i = 0; i < 70; i++) {
      const h = Noise.hash3(i, 3, 7), h2 = Noise.hash3(i, 11, 2);
      out.push({ x: (h - 0.5) * 60, z: 6 + Math.pow(h2, 1.6) * 140, s: 0.8 + 0.4 * Noise.hash3(i, 5, 5) });
    }
    return out;
  })();
  function lod(el) {
    const w = UI.frame(el, { aspect: 0.85 });
    const st = { on: true, bias: 1, atlas: false, inst: false, tint: true, cam: 0 };
    UI.toggle(w.controls, { label: { en: 'Use LODs', mn: 'LOD ашиглах', ja: 'LODを使う' }, value: st.on, onChange: (v) => (st.on = v) });
    UI.slider(w.controls, { label: { en: 'LOD distance factor', mn: 'LOD-ийн зайн коэффициент', ja: 'LODの距離係数' }, min: 0.3, max: 3, step: 0.05, value: st.bias, onInput: (v) => (st.bias = v) });
    UI.slider(w.controls, { label: { en: 'Walk the camera forward', mn: 'Камерыг урагш алхуулах', ja: 'カメラを前へ進める' }, min: 0, max: 60, step: 0.5, unit: ' m', value: st.cam, onInput: (v) => (st.cam = v) });
    UI.toggle(w.controls, { label: { en: 'Texture atlas: bark, leaves and flowers in one material', mn: 'Texture atlas: холтос, навч, цэцэг нэг материалд', ja: 'テクスチャアトラス：樹皮・葉・花を1つのマテリアルに' }, value: st.atlas, onChange: (v) => (st.atlas = v) });
    UI.toggle(w.controls, { label: { en: 'GPU instancing (one call per mesh)', mn: 'GPU instancing (меш тутамд нэг дуудлага)', ja: 'GPUインスタンシング（メッシュごとに1回の呼び出し）' }, value: st.inst, onChange: (v) => (st.inst = v) });
    UI.toggle(w.controls, { label: { en: 'Colour by LOD', mn: 'LOD-оор өнгөлөх', ja: 'LODで色分け' }, value: st.tint, onChange: (v) => (st.tint = v) });
    let lastKey = '';
    APP.anim(el, () => {
      const key = JSON.stringify(st) + w.g.w;
      if (key === lastKey) return;
      lastKey = key;
      const g = w.g, ctx = g.ctx, W = g.w, H = g.h, F = W * 0.9, hor = H * 0.4, camH = 1.7;
      g.begin(C.bg);
      const sky = ctx.createLinearGradient(0, 0, 0, hor);
      sky.addColorStop(0, '#1a2233');
      sky.addColorStop(1, '#2c3a4e');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, hor);
      ctx.fillStyle = '#1d2a1f';
      ctx.fillRect(0, hor, W, H - hor);
      const vis = TREES.map((t) => ({ ...t, d: t.z - st.cam })).filter((t) => t.d > 0.8).sort((a, b) => b.d - a.d);
      let tris = 0, full = 0;
      const used = new Set(), counts = [0, 0, 0, 0];
      vis.forEach((t) => {
        const sx = W / 2 + (t.x / t.d) * F, base = hor + (camH / t.d) * F, hpx = ((4 * t.s) / t.d) * F;
        if (sx < -60 || sx > W + 60) return;
        const frac = hpx / H;
        const lv = !st.on ? 0 : frac * st.bias > 0.3 ? 0 : frac * st.bias > 0.12 ? 1 : frac * st.bias > 0.04 ? 2 : 3;
        counts[lv]++;
        tris += TRIS[lv];
        full += TRIS[0];
        used.add(lv);
        // the tree: a trunk and a crown whose outline has as many corners as the LOD allows
        const seg = [24, 10, 6, 0][lv], col = st.tint ? LODCOL[lv] : '#7fbf6a';
        ctx.fillStyle = st.tint ? 'rgba(160,120,90,.9)' : '#7a5a44';
        ctx.fillRect(sx - hpx * 0.05, base - hpx * 0.35, hpx * 0.1, hpx * 0.35);
        ctx.beginPath();
        if (seg) {
          for (let k = 0; k < seg; k++) {
            const a = (k / seg) * 2 * Math.PI, r = hpx * 0.32 * (1 + 0.08 * Math.sin(a * 5 + t.x));
            const px = sx + Math.cos(a) * r, py = base - hpx * 0.62 + Math.sin(a) * r * 1.05;
            k ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
          }
        } else ctx.rect(sx - hpx * 0.32, base - hpx * 0.95, hpx * 0.64, hpx * 0.66);
        ctx.closePath();
        ctx.fillStyle = st.tint ? col + '55' : col;
        ctx.fill();
        ctx.strokeStyle = col;
        ctx.lineWidth = 1;
        ctx.stroke();
      });
      const objs = counts.reduce((a, b) => a + b, 0), mats = st.atlas ? 1 : 3;
      const calls = st.inst ? used.size * mats : objs * mats;
      if (st.tint)
        ['LOD0', 'LOD1', 'LOD2', 'LOD3'].forEach((n, k) => {
          UI.draw.dot(ctx, 16 + k * 64, H - 14, 5, LODCOL[k]);
          UI.draw.text(ctx, `${n} ${counts[k]}`, 26 + k * 64, H - 14, C.text, { size: 10 });
        });
      w.readout.innerHTML =
        `<div class="calc wrap">${L({ en: 'screen height of a tree', mn: 'модны дэлгэц дээрх өндөр', ja: '木の画面上の高さ' })} ≈ f · h / d</div>` +
        `<div class="calc wrap">LOD0 &gt; 30% · LOD1 &gt; 12% · LOD2 &gt; 4% · ${L({ en: 'else', mn: 'бусад', ja: 'それ以外' })} LOD3 (${L({ en: 'times the factor', mn: 'коэффициентоор үржүүлсэн', ja: '係数を掛けて' })})</div>` +
        `<div class="calc wrap">${L({ en: 'triangles', mn: 'гурвалжин', ja: '三角形' })} ${L({ en: 'per tree', mn: 'мод бүрт', ja: '1本あたり' })}: 3000 / 800 / 200 / 2</div>` +
        `<div class="calc wrap">${L({ en: 'triangles drawn', mn: 'зурсан гурвалжин', ja: '描いた三角形' })}: <b>${tris.toLocaleString()}</b> (${L({ en: 'without LODs', mn: 'LOD-гүй', ja: 'LODなし' })} ${full.toLocaleString()})</div>` +
        `<div class="calc wrap">${L({ en: 'draw calls', mn: 'draw call', ja: 'ドローコール' })} = ${st.inst ? `${L({ en: 'meshes', mn: 'меш', ja: 'メッシュ' })} ${used.size}` : `${L({ en: 'objects', mn: 'объект', ja: 'オブジェクト' })} ${objs}`} × ${L({ en: 'materials', mn: 'материал', ja: 'マテリアル' })} ${mats} = <b>${calls}</b></div>` +
        `<div class="calc wrap muted">${L(
          !st.on
            ? { en: 'Every tree is drawn with all 3000 triangles, even the ones a few pixels tall. Most of that work is invisible.', mn: 'Хэдхэн пиксел өндөртэйг нь ч оруулаад мод бүрийг 3000 гурвалжингаар зурна. Тэр ажлын ихэнх нь харагдахгүй.', ja: '数ピクセルの高さしかない木まで、全部3000三角形で描いている。その仕事のほとんどは目に見えない。' }
            : !st.atlas && !st.inst
              ? { en: 'LODs cut the triangles, but each tree still costs three draw calls, one per material. Each call is a separate instruction from the CPU to the GPU; thousands per frame become the bottleneck. Try the atlas and instancing.', mn: 'LOD гурвалжинг багасгах ч мод бүр материал тус бүрт нэг, гурван draw call зарцуулсаар. Дуудлага бүр CPU-ээс GPU руу тусдаа заавар; кадр тутамд мянгаараа болбол саад болно. Atlas ба instancing-ийг турш.', ja: 'LODで三角形は減ったが、木1本ごとにマテリアルの数だけ、3回のドローコールがかかる。1回ごとにCPUからGPUへの別々の命令で、1フレームに何千もあるとそこがボトルネックになる。アトラスとインスタンシングを試そう。' }
              : { en: 'An atlas puts all textures of the tree into one image, so one material covers it. Instancing sends one mesh once with a list of positions, so every tree using the same LOD costs a single call.', mn: 'Atlas модны бүх текстурыг нэг зурагт оруулах тул нэг материал хамарна. Instancing нэг мешийг байрлалын жагсаалттай нэг удаа илгээх тул ижил LOD ашиглах бүх мод ганц дуудлага болно.', ja: 'アトラスは木のテクスチャを全部1枚の画像に入れるので、1つのマテリアルですむ。インスタンシングは1つのメッシュを位置のリストといっしょに1回だけ送るので、同じLODの木は全部で1回の呼び出しになる。' }
        )}</div>`;
    });
  }

  // ------------------------------------------------------------------ text
  const FORMATS = {
    en: [['glTF / GLB', 'The open standard for real-time: meshes, PBR materials (Principled BSDF + image textures), skins, animation. Web, Godot, many engines. GLB is the single-file binary form.'], ['FBX', 'The long-time standard for Unity and Unreal. Meshes, skeletons and animation; materials only partly. Closed format.'], ['USD', 'Pixar’s scene format for film and big pipelines: whole scenes, layers and variants that several programs edit together.'], ['OBJ', 'A simple old text format: static meshes, UVs and normals only. No animation.'], ['Alembic', 'Baked geometry per frame (simulations, deforming meshes) moved between programs without rigs.'], ['STL', 'Triangles only, no UVs or colour: for 3D printing.']],
    mn: [['glTF / GLB', 'Бодит цагийн нээлттэй стандарт: меш, PBR материал (Principled BSDF + зургийн текстур), skin, анимейшн. Веб, Godot, олон хөдөлгүүр. GLB нь нэг файлтай хоёртын хэлбэр.'], ['FBX', 'Unity, Unreal-ийн удаан хугацааны стандарт. Меш, араг яс, анимейшн; материал хэсэгчлэн. Хаалттай формат.'], ['USD', 'Кино ба том дамжлагад зориулсан Pixar-ын үзэгдлийн формат: хэд хэдэн программ хамт засварладаг бүтэн үзэгдэл, давхарга, хувилбар.'], ['OBJ', 'Энгийн хуучин текст формат: зөвхөн хөдөлгөөнгүй меш, UV, нормаль. Анимейшнгүй.'], ['Alembic', 'Кадр бүрийн bake хийсэн геометр (симуляц, хэв гажих меш) rig-гүйгээр программ хооронд зөөх.'], ['STL', 'Зөвхөн гурвалжин, UV ба өнгөгүй: 3D хэвлэлд.']],
    ja: [['glTF / GLB', 'リアルタイム用のオープンな標準：メッシュ、PBRマテリアル（プリンシプルBSDF＋画像テクスチャ）、スキン、アニメーション。Web、Godot、多くのエンジン。GLBは1ファイルのバイナリ版。'], ['FBX', 'UnityとUnrealで長く使われてきた標準。メッシュ、スケルトン、アニメーション。マテリアルは一部だけ。非公開の形式。'], ['USD', '映画や大きなパイプライン向けのPixarのシーン形式：複数のソフトでいっしょに編集する、シーン全体・レイヤー・バリアント。'], ['OBJ', '古くて単純なテキスト形式：静的なメッシュ、UV、法線だけ。アニメーションなし。'], ['Alembic', 'フレームごとにベイクした形（シミュレーション、変形するメッシュ）を、リグなしでソフト間に運ぶ。'], ['STL', '三角形だけでUVも色もない：3Dプリント用。']],
  };
  const ftable = (lang) => `<table class="t">${FORMATS[lang].map(([a, b]) => `<tr><td><b>${a}</b></td><td>${b}</td></tr>`).join('')}</table>`;
  const body = {
    en: `
<h2>Leaving Blender</h2>
<p>A model made in Blender usually ends up somewhere else: a game engine, a web page, another program in a film pipeline. An export file is a snapshot of data-blocks (chapter {{#blender}}): vertex positions, faces, UVs, normals, material settings, bones and keyframes, written in a format the other side can read. Three kinds of thing do <em>not</em> survive the trip on their own:</p>
<ul><li><strong>Modifiers</strong> only exist in Blender. The exporter writes their evaluated result (Apply Modifiers), so a Subdivision modifier becomes real, heavy geometry.</li>
<li><strong>Procedural shader nodes</strong> (chapter {{#nodes}}) are Blender programs. Engines understand a standard PBR material: base colour, metallic, roughness, normal map, emission, each from an image texture. Anything else must be <strong>baked</strong> into those images first (chapter {{#sculpt}}).</li>
<li><strong>Conventions</strong>: which axis is up, which way is front, how long one unit is, and whether the coordinate system is right- or left-handed. Get any of these wrong and the model arrives on its back, mirrored, or 100 times too small.</li></ul>

<h2>Axes, handedness and units</h2>
<p>Blender is <strong>Z-up</strong> and right-handed, and a character faces −Y (towards the Front view). glTF, Godot and Unity are <strong>Y-up</strong>; Unreal is Z-up but counts in <strong>centimetres</strong>. Unity and Unreal are also <strong>left-handed</strong>: their third axis points the other way, so going from Blender to them is a mirror (a matrix with determinant −1). Exporters handle this with a fixed matrix, chosen with their <em>Forward</em> and <em>Up</em> settings:</p>
<p class="eq">p<sub>engine</sub> = S · M · p<sub>Blender</sub></p>
<p>where M swaps and flips axes and S is the unit scale. For glTF, M is simply a −90° rotation around X: (x, y, z) → (x, z, −y).</p>
<div data-w="axes"></div>
${box('try', 'en', `<ul><li>With <b>Convert axes</b> off, every target shows the figure lying down: the numbers are right, but they are read along different axes.</li>
<li>Turn it on for <b>Unity</b> and look at the determinant: −1. The red sleeve, the right hand, is still on the figure’s right, because the exporter mirrors the axes, not the model.</li>
<li>Choose <b>Unreal</b>: upright, but tiny until you apply the unit scale (×100).</li></ul>`)}

<h2>Formats</h2>
${ftable('en')}

<h2>Preparing a game asset</h2>
<ul><li><strong>Apply transforms</strong> (<kbd>Ctrl</kbd>+<kbd>A</kbd>): rotation 0 and scale 1, so the engine does not inherit a strange object transform (chapter {{#blender}}). Put the origin where the object should stand, for example at the feet.</li>
<li><strong>Triangulate</strong> in the same way everywhere. Engines only draw triangles, and a quad can be split along either diagonal. If the mesh used for baking and the exported mesh split differently, the normal map shows seams. Bake and export from the same triangulated mesh, or with the same settings.</li>
<li><strong>Normals and tangents</strong>: export custom normals and tangents (Blender uses the MikkTSpace standard, as most engines do), and check the normal map’s green channel convention: OpenGL for Unity, Godot and glTF, DirectX for Unreal (chapter {{#sculpt}}).</li>
<li><strong>Textures</strong>: power-of-two sizes (1024, 2048) so mipmaps work (chapter {{#textures}}), colour maps in sRGB, data maps linear. Grey maps are packed into the channels of one image, for example ORM: R occlusion, G roughness, B metallic (glTF’s layout).</li>
<li><strong>Names</strong>: clean object, material and bone names. The engine uses them, and some conventions such as <code>_LOD0</code>, <code>_LOD1</code> or <code>UCX_</code> collision meshes are recognised automatically.</li></ul>

<h2>Performance budgets: triangles, draw calls, LODs</h2>
<p>A game must finish each frame in about 16 ms (60 fps), or 11 ms in VR. Two costs dominate. The first is <strong>triangles</strong>: every one must be transformed and rasterized (chapter 8). A <strong>level of detail</strong> (LOD) system keeps several versions of each mesh and picks a lighter one when the object is small on screen. Its size on screen is about f·h/d: height divided by distance. The second is <strong>draw calls</strong>: each object × each material is one separate command from the CPU to the GPU, with its own setup work. Thousands of small calls stall the frame even if the triangles are cheap. They are reduced by <strong>texture atlases</strong> (several materials’ textures in one image, so one material), by <strong>merging</strong> static objects, and by <strong>instancing</strong> (one mesh drawn many times with a list of transforms, the same idea as Geometry Nodes instances, chapter {{#geonodes}}).</p>
<div data-w="lod"></div>
${box('try', 'en', `<ul><li>Turn <b>Use LODs</b> off and on: the triangle count drops by about 90% and the picture barely changes. Most distant trees are only a few pixels tall.</li>
<li>Lower the <b>distance factor</b> until the switch from LOD1 to LOD2 happens close to the camera, and watch the outlines get blocky: that is “LOD popping”. The factor trades quality against speed.</li>
<li>Count the draw calls, then turn on the <b>atlas</b> (÷3) and <b>instancing</b> (one call per LOD mesh).</li></ul>`)}
${box('blender', 'en', `<ul><li><b>File ▸ Export ▸ glTF 2.0</b>: Format (GLB or separate files), Include ▸ Limit to Selected Objects, Transform ▸ <b>+Y Up</b> (on by default), Data ▸ Mesh ▸ Apply Modifiers, UVs, Normals, Tangents; Animation ▸ actions as glTF animations.</li>
<li><b>File ▸ Export ▸ FBX</b>: Forward <b>−Z</b>, Up <b>Y</b> for Unity; Apply Scalings: <i>FBX All</i>; Apply Unit; Armature ▸ untick <i>Add Leaf Bones</i>; Bake Animation. For Unreal, a Unit Scale of 0.01 in Scene Properties ▸ Units makes 1 Blender unit = 1 cm.</li>
<li><b>Triangulate</b> modifier (keep it last), or <i>Face ▸ Triangulate Faces</i> (<kbd>Ctrl</kbd>+<kbd>T</kbd>) in Edit Mode. <b>Decimate</b> modifier for quick LODs; check the face count in the status bar (right-click it ▸ Scene Statistics).</li>
<li>Before exporting: Object ▸ Apply ▸ All Transforms, Mesh ▸ Clean Up ▸ Merge by Distance, Normals ▸ Recalculate Outside (chapter {{#editmode}}), and File ▸ External Data ▸ Pack Resources if textures should travel inside the .blend.</li></ul>`)}
${box('key', 'en', `<p>Exporting writes evaluated geometry, standard PBR materials and animation in a format another program can read; modifiers are applied and procedural shading must be baked. Engines differ in up axis (Blender Z-up, glTF and Unity Y-up), handedness (Unity and Unreal left-handed, so the conversion has determinant −1) and units (Unreal: cm), all handled by p<sub>engine</sub> = S·M·p. Prepare assets by applying transforms, triangulating consistently, matching tangents and normal-map conventions, and packing textures. In real time, triangles are cut with LODs (size on screen ≈ f·h/d) and draw calls with atlases, merging and instancing.</p>`)}`,

    mn: `
<h2>Blender-ээс гарах нь</h2>
<p>Blender-т хийсэн загвар ихэвчлэн өөр газар очдог: тоглоомын хөдөлгүүр, веб хуудас, кино дамжлагын өөр программ. Экспорт файл бол data-block-уудын ({{#blender}}-р бүлэг) агшин зураг: оройн байрлал, талс, UV, нормаль, материалын тохиргоо, яс, түлхүүр кадрууд, нөгөө тал уншиж чадах форматаар бичсэн. Гурван төрлийн зүйл аяллыг өөрөө <em>даван</em> гарахгүй:</p>
<ul><li><strong>Модификатор</strong> зөвхөн Blender-т байдаг. Экспортлогч тэдний тооцоолсон үр дүнг бичих тул (Apply Modifiers) Subdivision модификатор жинхэнэ, хүнд геометр болно.</li>
<li><strong>Процедур шэйдер зангилаа</strong> ({{#nodes}}-р бүлэг) бол Blender-ийн программ. Хөдөлгүүрүүд стандарт PBR материалыг ойлгоно: base color, metallic, roughness, normal map, emission, тус бүр зургийн текстураас. Бусад бүхнийг эхлээд тэр зургууд руу <strong>bake</strong> хийх ёстой ({{#sculpt}}-р бүлэг).</li>
<li><strong>Журам</strong>: аль тэнхлэг дээш, аль тал нүүр, нэг нэгж хэр урт, координатын систем баруун эсвэл зүүн гарын эсэх. Аль нэгийг нь буруу хийвэл загвар нуруугаараа хэвтэж, толин тусгагдаж, эсвэл 100 дахин жижиг очно.</li></ul>

<h2>Тэнхлэг, гарын чиглэл ба нэгж</h2>
<p>Blender <strong>Z-дээш</strong>, баруун гарын бөгөөд дүр −Y руу (Front харагдац руу) харна. glTF, Godot, Unity <strong>Y-дээш</strong>; Unreal Z-дээш ч <strong>сантиметрээр</strong> тоолно. Unity ба Unreal мөн <strong>зүүн гарын</strong>: гурав дахь тэнхлэг нь эсрэг тийш чиглэх тул Blender-ээс тэд рүү шилжих нь толин тусгал (детерминант −1-тэй матриц). Экспортлогч үүнийг <em>Forward</em>, <em>Up</em> тохиргоогоор сонгосон тогтмол матрицаар зохицуулна:</p>
<p class="eq">p<sub>хөдөлгүүр</sub> = S · M · p<sub>Blender</sub></p>
<p>энд M тэнхлэгийг солиж урвуулах ба S нэгжийн масштаб. glTF-ийн хувьд M нь X-ийг тойрсон энгийн −90° эргэлт: (x, y, z) → (x, z, −y).</p>
<div data-w="axes"></div>
${box('try', 'mn', `<ul><li><b>Тэнхлэг хөрвүүлэх</b> унтраастай үед бүх зорилтод дүрс хэвтэж харагдана: тоо зөв ч өөр тэнхлэгийн дагуу уншигдана.</li>
<li><b>Unity</b>-д асааж детерминантыг хар: −1. Улаан ханцуй буюу баруун гар дүрсийн баруун талд хэвээр, учир нь экспортлогч загварыг биш тэнхлэгийг толин тусгана.</li>
<li><b>Unreal</b>-ыг сонго: босоо ч нэгжийн масштаб (×100) хэрэглэх хүртэл жижигхэн.</li></ul>`)}

<h2>Формат</h2>
${ftable('mn')}

<h2>Тоглоомын хөрөнгө бэлтгэх</h2>
<ul><li><strong>Transform хэрэглэх</strong> (<kbd>Ctrl</kbd>+<kbd>A</kbd>): эргэлт 0, масштаб 1, ингэснээр хөдөлгүүр хачин объектын transform өвлөхгүй ({{#blender}}-р бүлэг). Origin-ийг объект зогсох ёстой газар, жишээ нь хөлд нь тавь.</li>
<li>Хаа сайгүй ижил аргаар <strong>гурвалжинжуул</strong>. Хөдөлгүүр зөвхөн гурвалжин зурах ба дөрвөлжинг аль ч диагоналаар хувааж болно. Bake-д ашигласан меш ба экспортолсон меш өөрөөр хуваагдвал normal map залгаастай харагдана. Bake ба экспортыг нэг гурвалжинжуулсан мешээс, эсвэл ижил тохиргоогоор хий.</li>
<li><strong>Нормаль ба tangent</strong>: custom normal ба tangent-ийг экспортло (Blender ихэнх хөдөлгүүрийн адил MikkTSpace стандарт ашиглана), normal map-ын ногоон сувгийн журмыг шалга: Unity, Godot, glTF-д OpenGL, Unreal-д DirectX ({{#sculpt}}-р бүлэг).</li>
<li><strong>Текстур</strong>: mipmap ажиллахын тулд хоёрын зэрэгт хэмжээ (1024, 2048) ({{#textures}}-р бүлэг), өнгөт зураг sRGB, өгөгдлийн зураг шугаман. Саарал зургуудыг нэг зургийн сувгуудад багцална, жишээ нь ORM: R occlusion, G roughness, B metallic (glTF-ийн зохион байгуулалт).</li>
<li><strong>Нэр</strong>: цэвэр объект, материал, ясны нэр. Хөдөлгүүр тэднийг ашиглах ба <code>_LOD0</code>, <code>_LOD1</code> эсвэл <code>UCX_</code> мөргөлдөөний меш зэрэг журмыг автоматаар таньдаг.</li></ul>

<h2>Гүйцэтгэлийн төсөв: гурвалжин, draw call, LOD</h2>
<p>Тоглоом кадр бүрийг ойролцоогоор 16 мс-д (60 fps), VR-д 11 мс-д дуусгах ёстой. Хоёр зардал давамгайлна. Нэгдүгээрт <strong>гурвалжин</strong>: бүрийг хувиргаж, растержуулах ёстой (8-р бүлэг). <strong>Level of detail</strong> (LOD) систем меш бүрийн хэд хэдэн хувилбар хадгалж, объект дэлгэцэнд жижиг үед хөнгөнийг сонгоно. Дэлгэц дээрх хэмжээ нь ойролцоогоор f·h/d: өндрийг зайд хуваасан. Хоёрдугаарт <strong>draw call</strong>: объект × материал бүр CPU-ээс GPU руу илгээх тусдаа тушаал бөгөөд өөрийн бэлтгэл ажилтай. Гурвалжин хямд байсан ч мянга мянган жижиг дуудлага кадрыг гацаана. Тэднийг <strong>texture atlas</strong> (хэд хэдэн материалын текстур нэг зурагт, тиймээс нэг материал), хөдөлгөөнгүй объектуудыг <strong>нэгтгэх</strong>, <strong>instancing</strong> (нэг мешийг transform-ын жагсаалттай олон удаа зурах, Geometry Nodes-ийн instance-тэй ижил санаа, {{#geonodes}}-р бүлэг)-ээр багасгана.</p>
<div data-w="lod"></div>
${box('try', 'mn', `<ul><li><b>LOD ашиглах</b>-ыг унтрааж асаа: гурвалжны тоо 90% орчим буурах ч зураг бараг өөрчлөгдөхгүй. Холын модны ихэнх нь хэдхэн пиксел өндөр.</li>
<li>LOD1-ээс LOD2 руу шилжилт камерт ойрхон болтол <b>зайн коэффициент</b>-ийг бууруулж, хүрээ шатлаг болохыг хар: энэ бол «LOD popping». Коэффициент чанар ба хурдыг солилцоно.</li>
<li>Draw call-ыг тоолоод <b>atlas</b> (÷3) ба <b>instancing</b> (LOD меш тутамд нэг дуудлага)-ийг асаа.</li></ul>`)}
${box('blender', 'mn', `<ul><li><b>File ▸ Export ▸ glTF 2.0</b>: Format (GLB эсвэл тусдаа файл), Include ▸ Limit to Selected Objects, Transform ▸ <b>+Y Up</b> (анхдагчаар асаалттай), Data ▸ Mesh ▸ Apply Modifiers, UVs, Normals, Tangents; Animation ▸ action-уудыг glTF анимейшн болгон.</li>
<li><b>File ▸ Export ▸ FBX</b>: Unity-д Forward <b>−Z</b>, Up <b>Y</b>; Apply Scalings: <i>FBX All</i>; Apply Unit; Armature ▸ <i>Add Leaf Bones</i>-ийн чагтыг ав; Bake Animation. Unreal-д Scene Properties ▸ Units-ийн Unit Scale-ийг 0.01 болгоход Blender-ийн 1 нэгж = 1 см.</li>
<li><b>Triangulate</b> модификатор (сүүлд нь байлга), эсвэл Edit Mode-д <i>Face ▸ Triangulate Faces</i> (<kbd>Ctrl</kbd>+<kbd>T</kbd>). Хурдан LOD-д <b>Decimate</b> модификатор; талсын тоог статус мөрөнд шалга (баруун товчоор ▸ Scene Statistics).</li>
<li>Экспортлохоос өмнө: Object ▸ Apply ▸ All Transforms, Mesh ▸ Clean Up ▸ Merge by Distance, Normals ▸ Recalculate Outside ({{#editmode}}-р бүлэг), текстур .blend дотор явах ёстой бол File ▸ External Data ▸ Pack Resources.</li></ul>`)}
${box('key', 'mn', `<p>Экспорт тооцоолсон геометр, стандарт PBR материал, анимейшнийг өөр программ уншиж чадах форматаар бичнэ; модификатор хэрэглэгдэж, процедур шэйдинг bake хийгдэх ёстой. Хөдөлгүүрүүд дээш тэнхлэгээр (Blender Z-дээш, glTF ба Unity Y-дээш), гарын чиглэлээр (Unity, Unreal зүүн гарын тул хөрвүүлэлтийн детерминант −1) ба нэгжээр (Unreal: см) ялгаатай бөгөөд бүгдийг p<sub>хөдөлгүүр</sub> = S·M·p зохицуулна. Хөрөнгийг transform хэрэглэж, тогтвортой гурвалжинжуулж, tangent ба normal map-ын журмыг тааруулж, текстурыг багцалж бэлтгэнэ. Бодит цагт гурвалжинг LOD-оор (дэлгэц дээрх хэмжээ ≈ f·h/d), draw call-ыг atlas, нэгтгэл, instancing-ээр багасгана.</p>`)}`,

    ja: `
<h2>Blenderの外へ</h2>
<p>Blenderで作ったモデルは、たいていほかの場所へ行きます。ゲームエンジン、Webページ、映画のパイプラインの別のソフト。書き出したファイルはデータブロック（第{{#blender}}章）のスナップショットです。頂点の位置、面、UV、法線、マテリアルの設定、ボーン、キーフレームを、相手が読める形式で書いたもの。次の3種類は、そのままでは旅を<em>生き残りません</em>：</p>
<ul><li><strong>モディファイアー</strong>はBlenderの中にしかない。エクスポーターは評価した結果を書く（モディファイアーを適用）ので、細分化モディファイアーは本物の重い形になる。</li>
<li><strong>プロシージャルなシェーダーノード</strong>（第{{#nodes}}章）はBlenderのプログラム。エンジンがわかるのは標準のPBRマテリアル：ベースカラー、メタリック、ラフネス、ノーマルマップ、放射を、それぞれ画像テクスチャから。それ以外は先にその画像へ<strong>ベイク</strong>する必要がある（第{{#sculpt}}章）。</li>
<li><strong>約束ごと</strong>：どの軸が上か、どちらが正面か、1単位の長さ、座標系が右手系か左手系か。どれかをまちがえると、モデルはあお向けに寝たり、鏡像になったり、100倍小さく届いたりする。</li></ul>

<h2>軸、手系、単位</h2>
<p>Blenderは<strong>Z上</strong>の右手系で、キャラクターは −Y（フロントビューの方）を向きます。glTF、Godot、Unityは<strong>Y上</strong>。UnrealはZ上ですが<strong>センチメートル</strong>で数えます。UnityとUnrealはさらに<strong>左手系</strong>で、3本目の軸が逆を向くので、Blenderからの移動は鏡映（行列式 −1 の行列）になります。エクスポーターはこれを、<em>前方</em>と<em>上</em>の設定で選ぶ決まった行列で処理します：</p>
<p class="eq">p<sub>エンジン</sub> = S · M · p<sub>Blender</sub></p>
<p>M は軸を入れかえたり反転したりし、S は単位のスケールです。glTFでは M は単にXまわりの −90° 回転：(x, y, z) → (x, z, −y)。</p>
<div data-w="axes"></div>
${box('try', 'ja', `<ul><li><b>軸を変換</b>がオフだと、どの書き出し先でも人形が寝ています。数値は正しいのに、別の軸に沿って読まれているのです。</li>
<li><b>Unity</b>でオンにして行列式を見ると −1。それでも赤い袖（右手）は人形の右側のまま。エクスポーターはモデルではなく軸を鏡映するからです。</li>
<li><b>Unreal</b>を選ぶと、立ってはいるけれど、単位スケール（×100）を適用するまで小さいまま。</li></ul>`)}

<h2>形式</h2>
${ftable('ja')}

<h2>ゲーム用アセットの準備</h2>
<ul><li><strong>トランスフォームを適用</strong>（<kbd>Ctrl</kbd>+<kbd>A</kbd>）：回転0、スケール1にして、エンジンが変なオブジェクトのトランスフォームを引き継がないように（第{{#blender}}章）。原点は物が立つべき所、たとえば足元に。</li>
<li>どこでも同じやり方で<strong>三角形化</strong>する。エンジンは三角形しか描かず、四角形はどちらの対角線でも分けられる。ベイクに使ったメッシュと書き出したメッシュで分け方がちがうと、ノーマルマップに継ぎ目が出る。ベイクと書き出しは、同じ三角形化したメッシュか同じ設定で。</li>
<li><strong>法線とタンジェント</strong>：カスタム法線とタンジェントを書き出し（Blenderは多くのエンジンと同じMikkTSpace標準を使う）、ノーマルマップの緑チャンネルの方式を確かめる：Unity・Godot・glTFはOpenGL、UnrealはDirectX（第{{#sculpt}}章）。</li>
<li><strong>テクスチャ</strong>：ミップマップが効くよう2のべき乗の大きさ（1024、2048）に（第{{#textures}}章）、色のマップはsRGB、データのマップはリニア。グレーのマップは1枚の画像のチャンネルにまとめる。たとえばORM：R オクルージョン、G ラフネス、B メタリック（glTFの並び）。</li>
<li><strong>名前</strong>：オブジェクト、マテリアル、ボーンの名前をきれいに。エンジンはそれを使い、<code>_LOD0</code>、<code>_LOD1</code> や <code>UCX_</code> のコリジョン用メッシュのような約束は自動で認識される。</li></ul>

<h2>性能の予算：三角形、ドローコール、LOD</h2>
<p>ゲームは1フレームを約16ミリ秒（60 fps）、VRなら11ミリ秒で終えなければなりません。大きなコストは2つ。1つは<strong>三角形</strong>：1つずつ変換してラスタライズする必要があります（第8章）。<strong>LOD</strong>（詳細度）のしくみは、各メッシュのいくつかの版を持ち、物が画面上で小さいときは軽い版を選びます。画面上の大きさはおよそ f·h/d、高さを距離で割ったものです。もう1つは<strong>ドローコール</strong>：オブジェクト × マテリアルごとに、CPUからGPUへの別々の命令が1つずつ出て、それぞれに準備の手間がかかります。三角形が安くても、小さな呼び出しが何千もあるとフレームが詰まります。減らす方法は、<strong>テクスチャアトラス</strong>（いくつかのマテリアルのテクスチャを1枚の画像にまとめ、マテリアルを1つに）、静的なオブジェクトの<strong>結合</strong>、そして<strong>インスタンシング</strong>（1つのメッシュをトランスフォームのリストで何度も描く。ジオメトリノードのインスタンスと同じ考え、第{{#geonodes}}章）です。</p>
<div data-w="lod"></div>
${box('try', 'ja', `<ul><li><b>LODを使う</b>をオフ・オンしてみましょう。三角形の数は約90%減るのに、絵はほとんど変わりません。遠くの木のほとんどは数ピクセルの高さしかありません。</li>
<li>LOD1からLOD2への切りかえがカメラの近くで起きるまで<b>距離係数</b>を下げると、輪郭がかくかくになります。これが「LODポッピング」。係数は品質と速さの取り引きです。</li>
<li>ドローコールを数え、<b>アトラス</b>（÷3）と<b>インスタンシング</b>（LODメッシュごとに1回）をオンに。</li></ul>`)}
${box('blender', 'ja', `<ul><li><b>ファイル ▸ エクスポート ▸ glTF 2.0</b>：形式（GLBか別ファイル）、含める ▸ 選択したオブジェクトのみ、トランスフォーム ▸ <b>+Y上</b>（既定でオン）、データ ▸ メッシュ ▸ モディファイアーを適用・UV・法線・タンジェント、アニメーション ▸ アクションをglTFアニメーションとして。</li>
<li><b>ファイル ▸ エクスポート ▸ FBX</b>：Unity向けには前方 <b>−Z</b>、上 <b>Y</b>。スケールを適用：<i>FBX All</i>、単位を適用、アーマチュア ▸ <i>リーフボーンを追加</i>のチェックを外す、アニメーションをベイク。Unreal向けには、シーンプロパティ ▸ 単位で単位スケールを0.01にすると、Blenderの1単位 = 1 cm。</li>
<li><b>三角面化</b>モディファイアー（最後に置く）、または編集モードで<i>面 ▸ 面を三角化</i>（<kbd>Ctrl</kbd>+<kbd>T</kbd>）。手早いLODには<b>デシメート</b>モディファイアー。面の数はステータスバーで確認（右クリック ▸ シーン統計）。</li>
<li>書き出す前に：オブジェクト ▸ 適用 ▸ 全トランスフォーム、メッシュ ▸ クリーンアップ ▸ 距離でマージ、法線 ▸ 外側に再計算（第{{#editmode}}章）、テクスチャを.blendの中に入れて運ぶならファイル ▸ 外部データ ▸ リソースをパック。</li></ul>`)}
${box('key', 'ja', `<p>書き出しは、評価済みの形、標準のPBRマテリアル、アニメーションを、ほかのソフトが読める形式で書く。モディファイアーは適用され、プロシージャルなシェーディングはベイクが必要。エンジンは上の軸（BlenderはZ上、glTFとUnityはY上）、手系（UnityとUnrealは左手系なので変換の行列式は −1）、単位（Unreal：cm）がちがい、すべて p<sub>エンジン</sub> = S·M·p で処理する。アセットは、トランスフォームの適用、一貫した三角形化、タンジェントとノーマルマップの方式合わせ、テクスチャのまとめで準備する。リアルタイムでは、三角形をLOD（画面上の大きさ ≈ f·h/d）で、ドローコールをアトラス・結合・インスタンシングで減らす。</p>`)}`,
  };

  APP.chapter({
    id: 'export',
    num: 28,
    part: 4,
    title: { en: 'Export & the game pipeline', mn: 'Экспорт ба тоглоомын дамжлага', ja: '書き出しとゲームのパイプライン' },
    lead: {
      en: 'What survives the trip out of Blender: Z-up vs Y-up, left- and right-handed axes, units, file formats, preparing assets, and the triangle and draw-call budgets of real-time engines.',
      mn: 'Blender-ээс гарах замд юу үлддэг вэ: Z-дээш ба Y-дээш, зүүн ба баруун гарын тэнхлэг, нэгж, файлын формат, хөрөнгө бэлтгэх, бодит цагийн хөдөлгүүрийн гурвалжин ба draw call-ын төсөв.',
      ja: 'Blenderの外への旅で何が残るか：Z上とY上、左手系と右手系、単位、ファイル形式、アセットの準備、リアルタイムエンジンの三角形とドローコールの予算。',
    },
    blurb: { en: 'Axis conversion & handedness, units, glTF/FBX/USD, triangulation & tangents, LODs, draw calls, atlases.', mn: 'Тэнхлэг хөрвүүлэлт ба гарын чиглэл, нэгж, glTF/FBX/USD, гурвалжинжуулалт ба tangent, LOD, draw call, atlas.', ja: '軸の変換と手系・単位・glTF/FBX/USD・三角形化とタンジェント・LOD・ドローコール・アトラス。' },
    body,
    widgets: { axes, lod },
  });
})();
