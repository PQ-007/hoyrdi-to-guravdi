(function () {
  const { UI, L, box } = APP;
  const C = UI.C;
  const f2 = (v) => UI.f(v, 2);
  const MATC = ['#ffa64d', '#4fe3e3', '#ff7ad9', '#8bdc2a', '#ffe066', '#3d9bff'];

  // ------------------------------------------------------------------ widget: objects point at data-blocks (users, Shift+D vs Alt+D, orphans)
  // the shapes a mesh goes through when you "edit" it
  const SHAPES = [
    [[-1, -1], [1, -1], [1, 1], [-1, 1]],
    [[-1, -1], [1, -1], [1, 1], [0, 1.7], [-1, 1]],
    [[-1, -1], [1, -1], [1, -0.35], [1.8, 0], [1, 0.35], [1, 1], [0, 1.7], [-1, 1]],
    [[-0.55, -1], [0.55, -1], [1, -0.55], [1, -0.35], [1.8, 0], [1, 0.35], [1, 1], [0, 1.7], [-1, 1], [-1, -0.55]],
  ];
  function datablocks(el) {
    const w = UI.frame(el, { aspect: 0.95, hint: { en: 'click an object or a data-block to select it', mn: 'объект эсвэл data-block дээр дарж сонго', ja: 'オブジェクトやデータブロックをクリックで選択' } });
    let S, msg;
    const nameNext = (list, base) => {
      for (let k = 0; ; k++) {
        const n = k ? `${base}.${String(k).padStart(3, '0')}` : base;
        if (!list.some((x) => x.name === n)) return n;
      }
    };
    function reset() {
      const mat = { name: 'Material', col: MATC[0], fake: false };
      const mesh = { name: 'Cube', shape: 0, mat, fake: false };
      S = { objs: [{ name: 'Cube', mesh, loc: [-3.6, 0], rot: 0 }], meshes: [mesh], mats: [mat], active: 0, sel: null };
      msg = { en: 'One object, “Cube”, points at one mesh, which points at one material. Each data-block has 1 user.', mn: 'Нэг объект «Cube» нэг меш рүү, тэр нь нэг материал руу заана. Data-block бүр 1 хэрэглэгчтэй.', ja: '1つのオブジェクト「Cube」が1つのメッシュを指し、メッシュが1つのマテリアルを指している。どのデータブロックもユーザーは1。' };
    }
    reset();
    const users = (d) => (S.meshes.includes(d) ? S.objs.filter((o) => o.mesh === d).length : S.meshes.filter((m) => m.mat === d).length) + (d.fake ? 1 : 0);
    const act = () => S.objs[S.active];
    const row1 = UI.row(w.controls), row2 = UI.row(w.controls), row3 = UI.row(w.controls);
    const dup = (linked) => {
      const o = act();
      if (!o) return (msg = { en: 'Select an object first.', mn: 'Эхлээд объект сонго.', ja: 'まずオブジェクトを選択。' });
      if (S.objs.length >= 4) return (msg = { en: 'That is enough objects for this demo: delete one first.', mn: 'Энэ демод хангалттай объект байна: эхлээд нэгийг устга.', ja: 'このデモではもう十分。先に1つ削除して。' });
      let mesh = o.mesh;
      if (!linked) {
        mesh = { name: nameNext(S.meshes, o.mesh.name.split('.')[0]), shape: o.mesh.shape, mat: o.mesh.mat, fake: false };
        S.meshes.push(mesh);
      }
      const used = S.objs.map((x) => x.loc[0]);
      const free = [-3.6, -1.2, 1.2, 3.6].find((x) => !used.includes(x));
      S.objs.push({ name: nameNext(S.objs, o.name.split('.')[0]), mesh, loc: [free, 0], rot: o.rot + 0.3 });
      S.active = S.objs.length - 1;
      msg = linked
        ? { en: `Alt+D: a new object that points at the <b>same</b> mesh “${mesh.name}”, which now has ${users(mesh)} users. No vertices were copied.`, mn: `Alt+D: <b>ижил</b> меш «${mesh.name}» рүү заасан шинэ объект; меш одоо ${users(mesh)} хэрэглэгчтэй. Нэг ч орой хуулагдаагүй.`, ja: `Alt+D：<b>同じ</b>メッシュ「${mesh.name}」を指す新しいオブジェクト。メッシュのユーザーは${users(mesh)}に。頂点は1つもコピーされていない。` }
        : { en: `Shift+D: a new object <b>and</b> a copy of the mesh, “${mesh.name}”. The material is not copied: “${mesh.mat.name}” now has ${users(mesh.mat)} users.`, mn: `Shift+D: шинэ объект <b>ба</b> мешийн хуулбар «${mesh.name}». Материал хуулагдаагүй: «${mesh.mat.name}» одоо ${users(mesh.mat)} хэрэглэгчтэй.`, ja: `Shift+D：新しいオブジェクト<b>と</b>メッシュのコピー「${mesh.name}」。マテリアルはコピーされない。「${mesh.mat.name}」のユーザーは${users(mesh.mat)}に。` };
    };
    UI.button(row1, '<kbd>Shift</kbd>+<kbd>D</kbd>', () => dup(false));
    UI.button(row1, '<kbd>Alt</kbd>+<kbd>D</kbd>', () => dup(true));
    UI.button(row1, { en: 'Tab: edit the mesh', mn: 'Tab: мешийг засах', ja: 'Tab：メッシュを編集' }, () => {
      const o = act();
      if (!o) return;
      o.mesh.shape = (o.mesh.shape + 1) % SHAPES.length;
      const n = S.objs.filter((x) => x.mesh === o.mesh).length;
      msg = { en: `Edit Mode changed the vertices of mesh “${o.mesh.name}”. ${n === 2 ? 'Both objects that use it changed.' : n > 2 ? `All ${n} objects that use it changed.` : 'Only this object uses it.'}`, mn: `Edit Mode «${o.mesh.name}» мешийн оройг өөрчиллөө. ${n > 1 ? `Үүнийг ашигладаг ${n} объект бүгд өөрчлөгдлөө.` : 'Үүнийг зөвхөн энэ объект ашигладаг.'}`, ja: `編集モードでメッシュ「${o.mesh.name}」の頂点を変えた。${n > 1 ? `それを使う${n}個のオブジェクトが全部変わった。` : '使っているのはこのオブジェクトだけ。'}` };
    });
    UI.button(row2, { en: 'New material', mn: 'Шинэ материал', ja: '新規マテリアル' }, () => {
      const o = act();
      if (!o) return;
      const m = { name: nameNext(S.mats, 'Material'), col: MATC[S.mats.length % MATC.length], fake: false };
      S.mats.push(m);
      o.mesh.mat = m;
      const n = S.objs.filter((x) => x.mesh === o.mesh).length;
      msg = { en: `The material slot belongs to the mesh (Link: Data), so “${m.name}” went onto mesh “${o.mesh.name}”${n === 2 ? ': both linked objects turned the new colour' : n > 2 ? `: all ${n} linked objects turned the new colour` : ''}.`, mn: `Материалын слот мешид харьяалагддаг (Link: Data) тул «${m.name}» «${o.mesh.name}» меш дээр очлоо${n > 1 ? `: холбоотой ${n} объект бүгд шинэ өнгөтэй боллоо` : ''}.`, ja: `マテリアルスロットはメッシュのもの（Link: Data）なので、「${m.name}」はメッシュ「${o.mesh.name}」に付いた${n > 1 ? `。リンクされた${n}個がすべて新しい色に` : ''}。` };
    });
    UI.button(row2, { en: 'Make single user', mn: 'Ганц хэрэглэгчтэй болгох', ja: 'シングルユーザー化' }, () => {
      const o = act();
      if (!o) return;
      if (users(o.mesh) - (o.mesh.fake ? 1 : 0) < 2) return (msg = { en: 'This mesh already has a single user.', mn: 'Энэ меш аль хэдийн ганц хэрэглэгчтэй.', ja: 'このメッシュはすでにユーザー1つ。' });
      const m = { name: nameNext(S.meshes, o.mesh.name.split('.')[0]), shape: o.mesh.shape, mat: o.mesh.mat, fake: false };
      S.meshes.push(m);
      o.mesh = m;
      msg = { en: `“${o.name}” now has its own copy, “${m.name}”. Edits no longer spread.`, mn: `«${o.name}» одоо өөрийн хуулбар «${m.name}»-тэй. Засвар цаашид тархахгүй.`, ja: `「${o.name}」は自分専用のコピー「${m.name}」を持った。編集はもう広がらない。` };
    });
    UI.button(row2, { en: '<kbd>X</kbd> delete object', mn: '<kbd>X</kbd> объект устгах', ja: '<kbd>X</kbd> オブジェクト削除' }, () => {
      const o = act();
      if (!o) return;
      S.objs.splice(S.active, 1);
      S.active = S.objs.length ? 0 : -1;
      const u = users(o.mesh);
      msg = { en: `Object “${o.name}” is gone. Its mesh “${o.mesh.name}” stays in the file with ${u} user${u === 1 ? '' : 's'}${u ? '.' : ': an orphan, which will not be saved.'}`, mn: `«${o.name}» объект устлаа. Түүний меш «${o.mesh.name}» файлд ${u} хэрэглэгчтэй үлдлээ${u ? '.' : ': өнчин, хадгалагдахгүй.'}`, ja: `オブジェクト「${o.name}」は消えた。メッシュ「${o.mesh.name}」はユーザー${u}でファイルに残る${u ? '。' : '。孤立データなので保存されない。'}` };
    });
    UI.button(row3, { en: 'Fake user (selected data)', mn: 'Fake user (сонгосон data)', ja: 'フェイクユーザー（選択データ）' }, () => {
      const d = S.sel;
      if (!d) return (msg = { en: 'Click a mesh or material block first.', mn: 'Эхлээд меш эсвэл материалын блок дээр дар.', ja: 'まずメッシュかマテリアルのブロックをクリック。' });
      d.fake = !d.fake;
      msg = d.fake ? { en: `“${d.name}” has a fake user: it counts as used forever and is always saved.`, mn: `«${d.name}» fake user-тэй боллоо: үүрд ашиглагдаж буйд тооцогдож үргэлж хадгалагдана.`, ja: `「${d.name}」にフェイクユーザー。ずっと使われている扱いで、必ず保存される。` } : { en: `Fake user removed from “${d.name}”.`, mn: `«${d.name}»-ээс fake user-ийг авлаа.`, ja: `「${d.name}」のフェイクユーザーを外した。` };
    });
    UI.button(row3, { en: 'Save & reopen', mn: 'Хадгалаад дахин нээх', ja: '保存して開き直す' }, () => {
      // only blocks that have 0 users at the moment of saving are left out
      const zero = S.meshes.filter((m) => !users(m)).concat(S.mats.filter((m) => !users(m)));
      S.meshes = S.meshes.filter((m) => !zero.includes(m));
      S.mats = S.mats.filter((m) => !zero.includes(m));
      if (zero.includes(S.sel)) S.sel = null;
      const gone = zero.map((m) => m.name), later = S.mats.some((m) => !users(m));
      msg = gone.length ? { en: `Saved and reopened. Blocks with 0 users were not written: <b>${gone.join(', ')}</b>.${later ? ' A material used only by a dropped mesh now has 0 users itself, and goes at the next save.' : ''}`, mn: `Хадгалж дахин нээлээ. 0 хэрэглэгчтэй блок бичигдсэнгүй: <b>${gone.join(', ')}</b>.${later ? ' Зөвхөн хасагдсан меш ашигладаг байсан материал одоо өөрөө 0 хэрэглэгчтэй болж дараагийн хадгалалтаар алга болно.' : ''}`, ja: `保存して開き直した。ユーザー0のブロックは書き出されなかった：<b>${gone.join('、')}</b>。${later ? '消えたメッシュだけが使っていたマテリアルは、今度はそれ自身がユーザー0になり、次の保存で消える。' : ''}` } : { en: 'Saved and reopened: every block had at least one user, so nothing was lost.', mn: 'Хадгалж дахин нээлээ: блок бүр дор хаяж нэг хэрэглэгчтэй байсан тул юу ч алдагдаагүй.', ja: '保存して開き直した。どのブロックもユーザーが1以上だったので、何も失われなかった。' };
    });
    UI.button(row3, { en: 'Reset', mn: 'Эхлэл', ja: 'リセット' }, () => reset());

    let hits = [];
    UI.pointer(w.canvas, {
      down: (x, y) => {
        const h = hits.find((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
        if (!h) return;
        if (h.kind === 'obj') (S.active = h.i), (S.sel = null);
        else S.sel = h.ref;
      },
    });
    let last = '';
    APP.anim(el, () => {
      const g = w.g, ctx = g.ctx, W = g.w, H = g.h;
      g.begin(C.bg);
      hits = [];
      // ---- top: the viewport
      const vh = H * 0.42, s = Math.min(W / 11.5, vh / 4.6), ox = W / 2, oy = vh * 0.55;
      ctx.fillStyle = '#1b1e23';
      ctx.fillRect(0, 0, W, vh);
      UI.draw.text(ctx, '3D Viewport', 8, 12, C.dim, { size: 10 });
      for (let i = -6; i <= 6; i++) UI.draw.line(ctx, ox + i * s, 0, ox + i * s, vh, C.grid);
      S.objs.forEach((o, i) => {
        const pts = SHAPES[o.mesh.shape].map(([x, y]) => {
          const c = Math.cos(o.rot), si = Math.sin(o.rot);
          return [ox + (o.loc[0] + (x * c - y * si) * 0.8) * s, oy - (o.loc[1] + (x * si + y * c) * 0.8) * s];
        });
        ctx.beginPath();
        pts.forEach((p, k) => (k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
        ctx.closePath();
        ctx.fillStyle = o.mesh.mat.col + '55';
        ctx.fill();
        ctx.strokeStyle = i === S.active ? C.accent : o.mesh.mat.col;
        ctx.lineWidth = i === S.active ? 2.4 : 1.2;
        ctx.stroke();
        const p = [ox + o.loc[0] * s, oy - o.loc[1] * s];
        UI.draw.dot(ctx, p[0], p[1], 3, C.accent);
        UI.draw.text(ctx, o.name, p[0], oy + 1.75 * s, i === S.active ? C.accent : C.dim, { size: 10, align: 'center' });
        hits.push({ kind: 'obj', i, x: p[0] - 1.3 * s, y: oy - 1.6 * s, w: 2.6 * s, h: 3.2 * s });
      });
      // ---- bottom: the data-blocks and their pointers
      const top = vh + 26, cw = Math.min(W * 0.27, 150), ch = 26, gap = 10;
      const cols = [W * 0.04, W * 0.5 - cw / 2, W * 0.96 - cw];
      [{ en: 'Objects', mn: 'Объект', ja: 'オブジェクト' }, { en: 'Meshes', mn: 'Меш', ja: 'メッシュ' }, { en: 'Materials', mn: 'Материал', ja: 'マテリアル' }].forEach((t, k) => UI.draw.text(ctx, L(t), cols[k], top - 12, C.dim, { size: 10 }));
      const posO = new Map(), posM = new Map(), posT = new Map();
      S.objs.forEach((o, i) => posO.set(o, [cols[0], top + i * (ch + gap)]));
      S.meshes.forEach((m, i) => posM.set(m, [cols[1], top + i * (ch + gap)]));
      S.mats.forEach((m, i) => posT.set(m, [cols[2], top + i * (ch + gap)]));
      const link = (a, b, col) => {
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(a[0] + cw, a[1] + ch / 2);
        const mx = (a[0] + cw + b[0]) / 2;
        ctx.bezierCurveTo(mx, a[1] + ch / 2, mx, b[1] + ch / 2, b[0], b[1] + ch / 2);
        ctx.stroke();
        UI.draw.dot(ctx, b[0], b[1] + ch / 2, 2.5, col);
      };
      S.objs.forEach((o) => link(posO.get(o), posM.get(o.mesh), 'rgba(255,255,255,.35)'));
      S.meshes.forEach((m) => link(posM.get(m), posT.get(m.mat), 'rgba(255,255,255,.22)'));
      const card = (p, name, icon, col, on, u, fake, kind, ref, i) => {
        ctx.fillStyle = on ? 'rgba(255,166,77,.14)' : '#20242a';
        ctx.fillRect(p[0], p[1], cw, ch);
        ctx.strokeStyle = on ? (kind === 'obj' ? C.accent : C.cyan) : 'rgba(255,255,255,.16)';
        ctx.lineWidth = on ? 1.8 : 1;
        ctx.strokeRect(p[0] + 0.5, p[1] + 0.5, cw - 1, ch - 1);
        UI.draw.dot(ctx, p[0] + 11, p[1] + ch / 2, 4.5, col);
        UI.draw.text(ctx, icon + ' ' + name, p[0] + 21, p[1] + ch / 2, C.text, { size: 11 });
        if (u != null) {
          const bad = u === 0;
          UI.draw.text(ctx, (fake ? 'F ' : '') + u, p[0] + cw - 7, p[1] + ch / 2, bad ? C.x : fake ? C.cyan : C.dim, { size: 11, align: 'right', weight: 700 });
        }
        hits.push({ kind, ref, i, x: p[0], y: p[1], w: cw, h: ch });
      };
      S.objs.forEach((o, i) => card(posO.get(o), o.name, '▣', '#cfd6df', i === S.active, null, false, 'obj', o, i));
      S.meshes.forEach((m) => card(posM.get(m), m.name, '△', '#9aa3ad', S.sel === m, users(m), m.fake, 'data', m));
      S.mats.forEach((m) => card(posT.get(m), m.name, '●', m.col, S.sel === m, users(m), m.fake, 'data', m));
      const key = JSON.stringify([S.objs.map((o) => [o.name, o.mesh.name, o.mesh.shape, o.mesh.mat.name]), S.meshes.map((m) => [m.name, m.fake, m.mat.name]), S.mats.map((m) => [m.name, m.fake]), S.active, S.sel && S.sel.name, L(msg)]);
      if (key !== last) {
        last = key;
        const o = act();
        w.readout.innerHTML =
          (o ? `<div class="calc wrap">${L({ en: 'active object', mn: 'идэвхтэй объект', ja: 'アクティブ' })}: <b style="color:${C.accent}">${o.name}</b><br>Location ${f2(o.loc[0])}, ${f2(o.loc[1])} · Rotation ${UI.f(o.rot / DEG, 0)}°<br>→ ${L({ en: 'mesh', mn: 'меш', ja: 'メッシュ' })} <b>${o.mesh.name}</b> (${users(o.mesh)} ${L({ en: users(o.mesh) === 1 ? 'user' : 'users', mn: 'хэрэглэгч', ja: 'ユーザー' })}) → <b>${o.mesh.mat.name}</b></div>` : '') +
          `<div class="calc wrap">${L(msg)}</div>` +
          `<div class="calc wrap muted">${L({ en: 'Numbers on the right = users. Red 0 = orphan (not saved). F = fake user.', mn: 'Баруун талын тоо = хэрэглэгч. Улаан 0 = өнчин (хадгалагдахгүй). F = fake user.', ja: '右の数字 = ユーザー数。赤い0 = 孤立（保存されない）。F = フェイクユーザー。' })}</div>`;
      }
    });
  }

  // ------------------------------------------------------------------ widget: pivot point and the 3D cursor
  const OBJS = [
    { name: 'A', o: [-2.2, 1.1], pts: [[-0.6, -0.6], [0.6, -0.6], [0.6, 0.6], [-0.6, 0.6]], col: '#9aa3ad' },
    { name: 'B', o: [1.4, 1.7], pts: [[0, 0.75], [-0.7, -0.45], [0.7, -0.45]], col: '#9aa3ad' },
    // origin at its corner, like a door's hinge
    { name: 'C', o: [0.2, -1.5], pts: [[0, 0], [1.9, 0], [1.9, 0.55], [0, 0.55]], col: '#cfd6df' },
  ];
  const PIVOTS = [
    ['median', 'Median Point'],
    ['bbox', 'Bounding Box Center'],
    ['cursor', '3D Cursor'],
    ['indiv', 'Individual Origins'],
    ['active', 'Active Element'],
  ];
  function pivot(el) {
    const w = UI.frame(el, { aspect: 1.15, hint: { en: 'drag the 3D cursor (red and white ring)', mn: '3D курсорыг (улаан цагаан цагираг) чир', ja: '3Dカーソル（赤白の輪）をドラッグ' } });
    const st = { pv: 'median', ang: 60, scl: 1 };
    let cur = [2.4, -0.6], grab = false;
    UI.seg(w.controls, { label: 'Transform Pivot Point', options: PIVOTS, value: st.pv, onChange: (v) => (st.pv = v) });
    UI.slider(w.controls, { label: { en: 'Rotate (R)', mn: 'Эргүүлэх (R)', ja: '回転（R）' }, min: -180, max: 180, step: 1, digits: 0, unit: '°', value: st.ang, onInput: (v) => (st.ang = v) });
    UI.slider(w.controls, { label: { en: 'Scale (S)', mn: 'Масштаб (S)', ja: '拡大縮小（S）' }, min: 0.3, max: 1.6, step: 0.01, value: st.scl, onInput: (v) => (st.scl = v) });
    let M = null;
    const toS = (p) => [M.ox + p[0] * M.s, M.oy - p[1] * M.s];
    UI.pointer(w.canvas, {
      down: (x, y) => {
        const c = toS(cur);
        grab = Math.hypot(c[0] - x, c[1] - y) < 26;
      },
      drag: (x, y) => grab && (cur = [clamp((x - M.ox) / M.s, -3.6, 3.6), clamp((M.oy - y) / M.s, -3, 3)]),
      up: () => (grab = false),
    });
    let last = '';
    APP.anim(el, () => {
      const g = w.g, ctx = g.ctx, W = g.w, H = g.h;
      g.begin(C.bg);
      M = { s: Math.min(W / 8, H / 7), ox: W / 2, oy: H / 2 };
      for (let i = -4; i <= 4; i++) {
        const a = toS([i, -4]), b = toS([i, 4]), c = toS([-4, i]), d = toS([4, i]);
        UI.draw.line(ctx, a[0], a[1], b[0], b[1], i ? C.grid : 'rgba(139,220,42,.25)');
        UI.draw.line(ctx, c[0], c[1], d[0], d[1], i ? C.grid : 'rgba(255,79,106,.25)');
      }
      const origins = OBJS.map((o) => o.o);
      const med = [origins.reduce((s, p) => s + p[0], 0) / 3, origins.reduce((s, p) => s + p[1], 0) / 3];
      const xs = origins.map((p) => p[0]), ys = origins.map((p) => p[1]);
      const bb = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
      const pv = { median: med, bbox: bb, cursor: cur, active: OBJS[2].o }[st.pv];
      const a = st.ang * DEG, k = st.scl, co = Math.cos(a), si = Math.sin(a);
      const xf = (p, c) => [c[0] + k * ((p[0] - c[0]) * co - (p[1] - c[1]) * si), c[1] + k * ((p[0] - c[0]) * si + (p[1] - c[1]) * co)];
      const poly = (pts, fill, stroke, dash, lw = 1.5) => {
        ctx.beginPath();
        pts.forEach((p, i) => {
          const q = toS(p);
          i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]);
        });
        ctx.closePath();
        if (fill) (ctx.fillStyle = fill), ctx.fill();
        ctx.setLineDash(dash || []);
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lw;
        ctx.stroke();
        ctx.setLineDash([]);
      };
      if (st.pv === 'bbox') {
        const p0 = toS([Math.min(...xs), Math.min(...ys)]), p1 = toS([Math.max(...xs), Math.max(...ys)]);
        ctx.strokeStyle = 'rgba(79,227,227,.35)';
        ctx.setLineDash([3, 4]);
        ctx.strokeRect(p0[0], p1[1], p1[0] - p0[0], p0[1] - p1[1]);
        ctx.setLineDash([]);
      }
      const after = [];
      OBJS.forEach((o, i) => {
        const world = o.pts.map((p) => [o.o[0] + p[0], o.o[1] + p[1]]);
        poly(world, null, 'rgba(255,255,255,.22)', [4, 4], 1);
        const c = st.pv === 'indiv' ? o.o : pv;
        const nw = world.map((p) => xf(p, c)), no = xf(o.o, c);
        after.push(no);
        // the path the origin travels around the pivot
        if (Math.hypot(o.o[0] - c[0], o.o[1] - c[1]) > 0.05 && Math.abs(st.ang) > 1) {
          const r0 = Math.hypot(o.o[0] - c[0], o.o[1] - c[1]), a0 = Math.atan2(o.o[1] - c[1], o.o[0] - c[0]);
          ctx.strokeStyle = 'rgba(255,224,102,.45)';
          ctx.setLineDash([2, 4]);
          ctx.beginPath();
          for (let j = 0; j <= 30; j++) {
            const t = j / 30, r = r0 * (1 + (k - 1) * t), an = a0 + a * t, q = toS([c[0] + r * Math.cos(an), c[1] + r * Math.sin(an)]);
            j ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]);
          }
          ctx.stroke();
          ctx.setLineDash([]);
        }
        poly(nw, i === 2 ? 'rgba(255,166,77,.2)' : 'rgba(154,163,173,.18)', i === 2 ? C.accent : '#cfd6df', null, i === 2 ? 2 : 1.4);
        const s0 = toS(o.o), s1 = toS(no);
        UI.draw.dot(ctx, s0[0], s0[1], 2.5, 'rgba(255,166,77,.45)');
        UI.draw.dot(ctx, s1[0], s1[1], 4, C.accent);
        UI.draw.text(ctx, o.name + (i === 2 ? ' (active)' : ''), s1[0] + 8, s1[1] - 9, i === 2 ? C.accent : C.dim, { size: 11 });
      });
      // 3D cursor
      const c = toS(cur);
      ctx.lineWidth = 2;
      for (let q = 0; q < 8; q++) {
        ctx.strokeStyle = q % 2 ? '#fff' : C.x;
        ctx.beginPath();
        ctx.arc(c[0], c[1], 10, (q / 8) * 2 * Math.PI, ((q + 1) / 8) * 2 * Math.PI);
        ctx.stroke();
      }
      UI.draw.line(ctx, c[0] - 16, c[1], c[0] - 5, c[1], '#fff', 1);
      UI.draw.line(ctx, c[0] + 5, c[1], c[0] + 16, c[1], '#fff', 1);
      UI.draw.line(ctx, c[0], c[1] - 16, c[0], c[1] - 5, '#fff', 1);
      UI.draw.line(ctx, c[0], c[1] + 5, c[0], c[1] + 16, '#fff', 1);
      // pivot marker
      if (st.pv !== 'indiv' && st.pv !== 'cursor') {
        const p = toS(pv);
        UI.draw.dot(ctx, p[0], p[1], 7, null, C.cyan);
        UI.draw.line(ctx, p[0] - 11, p[1], p[0] + 11, p[1], C.cyan, 1.2);
        UI.draw.line(ctx, p[0], p[1] - 11, p[0], p[1] + 11, C.cyan, 1.2);
      }
      const key = JSON.stringify(st) + cur.map((v) => v.toFixed(2));
      if (key !== last) {
        last = key;
        const nm = PIVOTS.find((p) => p[0] === st.pv)[1];
        w.readout.innerHTML =
          `<div class="calc wrap">${nm}: c = ${st.pv === 'indiv' ? L({ en: 'each object’s own origin', mn: 'объект бүрийн өөрийн origin', ja: '各オブジェクトの原点' }) : `(${f2(pv[0])}, ${f2(pv[1])})`}</div>` +
          `<div class="calc wrap">p′ = c + R(${st.ang}°)·${f2(k)}·(p − c)</div>` +
          `<div class="ro-h">${L({ en: 'origins (orange dots)', mn: 'origin-ууд (улбар шар цэг)', ja: '原点（オレンジの点）' })}</div><div class="calc">` +
          OBJS.map((o, i) => `${o.name}: (${f2(o.o[0])}, ${f2(o.o[1])}) → (${f2(after[i][0])}, ${f2(after[i][1])})`).join('<br>') +
          `</div><div class="calc wrap muted">${st.pv === 'indiv' ? L({ en: 'Every object turns about its own origin, so no origin moves. C’s origin sits on its corner, so C swings like a door.', mn: 'Объект бүр өөрийн origin-ийг тойрон эргэх тул нэг ч origin хөдлөхгүй. C-ийн origin булан дээрээ байх тул C хаалга шиг дэлгэгдэнэ.', ja: '各オブジェクトが自分の原点のまわりで回るので、原点は動かない。Cの原点は角にあるので、Cはドアのように開く。' }) : L({ en: 'One centre for all: the origins travel along the yellow arcs around it.', mn: 'Бүгдэд нэг төв: origin-ууд шар нумын дагуу түүнийг тойрон явна.', ja: '全員で1つの中心：原点は黄色の弧に沿ってそのまわりを回る。' })}</div>`;
      }
    });
  }

  // ------------------------------------------------------------------ widget: transform orientations (Global / Local / Normal / View), in Edit Mode
  const WEDGE = {
    v: [[-1, -0.7, 0], [1, -0.7, 0], [1, 0.7, 0], [-1, 0.7, 0], [-1, -0.7, 1.2], [1, -0.7, 0.3], [1, 0.7, 0.3], [-1, 0.7, 1.2]],
    f: [[0, 3, 2, 1], [4, 5, 6, 7], [1, 2, 6, 5], [0, 4, 7, 3], [0, 1, 5, 4], [3, 7, 6, 2]],
  };
  const TOP = 1;
  function orient(el) {
    const w = UI.frame(el, { aspect: 1.1, hint: { en: 'drag to orbit the view', mn: 'чирж харагдацыг эргүүл', ja: 'ドラッグで視点を回す' } });
    const v = new View3D(w.canvas, { g: w.g, dist: 7.5, yaw: -0.9, pitch: 0.38, target: [0, 0, 0.8] });
    const st = { o: 'global', rz: 35, rx: 25, d: 0.8 };
    UI.seg(w.controls, { label: 'Transform Orientation', options: [['global', 'Global'], ['local', 'Local'], ['normal', 'Normal'], ['view', 'View']], value: st.o, onChange: (x) => (st.o = x) });
    UI.slider(w.controls, { label: { en: 'Object rotation Z', mn: 'Объектын эргэлт Z', ja: 'オブジェクトの回転 Z' }, min: -180, max: 180, step: 1, digits: 0, unit: '°', value: st.rz, onInput: (x) => (st.rz = x) });
    UI.slider(w.controls, { label: { en: 'Object rotation X (tilt)', mn: 'Объектын эргэлт X (хазайлт)', ja: 'オブジェクトの回転 X（傾き）' }, min: -60, max: 60, step: 1, digits: 0, unit: '°', value: st.rx, onInput: (x) => (st.rx = x) });
    UI.slider(w.controls, { label: { en: 'G Z: move the top face by', mn: 'G Z: дээд талсыг шилжүүлэх', ja: 'G Z：上の面を動かす量' }, min: -1.2, max: 1.6, step: 0.01, value: st.d, unit: ' m', onInput: (x) => (st.d = x) });
    let last = '';
    APP.anim(el, (t, dt) => {
      v.update(dt);
      v.begin();
      v.grid(4, 1);
      v.axes(0.8, false, [-3.2, -3.2, 0], 1.6);
      const Mo = M4.mul(M4.rotZ(st.rz * DEG), M4.rotX(st.rx * DEG)), Mi = M4.invert(Mo);
      // the chosen axes, in world space
      const col = (k) => V3.norm(M4.dir(Mo, [k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0]));
      const wv = WEDGE.v.map((p) => M4.point(Mo, p));
      const fv = WEDGE.f[TOP].map((i) => wv[i]);
      const nrm = V3.norm(V3.cross(V3.sub(fv[1], fv[0]), V3.sub(fv[3], fv[0])));
      let ax;
      if (st.o === 'global') ax = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
      else if (st.o === 'local') ax = [col(0), col(1), col(2)];
      else if (st.o === 'normal') {
        const y = V3.norm(V3.sub(wv[7], wv[4])), x = V3.norm(V3.cross(y, nrm));
        ax = [x, V3.cross(nrm, x), nrm];
      } else {
        const z = V3.norm(V3.sub(v.eyePos, v.target)), x = V3.norm(V3.cross([0, 0, 1], z));
        ax = [x, V3.cross(z, x), z];
      }
      const dW = V3.scale(ax[2], st.d), dL = M4.dir(Mi, dW);
      const mesh = { v: WEDGE.v.map((p, i) => (i >= 4 ? V3.add(p, dL) : p)), f: WEDGE.f };
      v.wire(WEDGE, { M: Mo, color: 'rgba(255,255,255,.25)', width: 1, dash: [3, 4] });
      v.mesh(mesh, { M: Mo, faceColor: (i) => (i === TOP ? '#ffa64d' : '#7d8794'), wireColor: 'rgba(0,0,0,.6)' });
      const c0 = fv.reduce((a, p) => V3.add(a, V3.scale(p, 0.25)), [0, 0, 0]), c1 = V3.add(c0, dW);
      v.line(c0, c1, C.yellow, 1.4, [4, 4]);
      v.dot(c0, 3, 'rgba(255,224,102,.6)');
      ['#ff4f6a', '#8bdc2a', '#3d9bff'].forEach((cc, k) => {
        v.arrow(c1, V3.add(c1, V3.scale(ax[k], 1.1)), cc, k === 2 ? 3.2 : 2, 9);
        v.label(V3.add(c1, V3.scale(ax[k], 1.3)), 'XYZ'[k], cc, { size: 12 });
      });
      const key = JSON.stringify(st) + (st.o === 'view' ? ax[2].map((x) => x.toFixed(2)) : '');
      if (key !== last) {
        last = key;
        const vec = (a) => `(${a.map((x) => f2(x)).join(', ')})`;
        w.readout.innerHTML =
          `<div class="calc wrap">${st.o} Z ${L({ en: 'in world space', mn: 'ертөнцийн огторгуйд', ja: 'ワールド空間で' })}: <b style="color:${C.z}">${vec(ax[2])}</b></div>` +
          `<div class="calc wrap">${L({ en: 'move in world', mn: 'ертөнц дэх шилжилт', ja: 'ワールドでの移動' })}: d·Z = ${vec(dW)}</div>` +
          `<div class="calc wrap">${L({ en: 'added to the stored (local) vertices', mn: 'хадгалагдсан (локал) оройд нэмэгдэх', ja: '保存されている（ローカルの）頂点に足す量' })}: M⁻¹·(d·Z) = ${vec(dL)}</div>` +
          `<div class="calc wrap muted">${L(
            {
              global: { en: 'Global Z is straight up, whatever the object does: the slanted face slides up off its slope.', mn: 'Global Z объект юу ч хийсэн шууд дээш: налуу тал налуугаасаа дээш гулсана.', ja: 'グローバルZは、オブジェクトがどうでも真上。傾いた面は坂からずれて真上へ動く。' },
              local: { en: 'Local Z is the third column of the object’s matrix: it tilts with the object.', mn: 'Local Z бол объектын матрицын гурав дахь багана: объекттой хамт хазайна.', ja: 'ローカルZはオブジェクト行列の3列目。オブジェクトといっしょに傾く。' },
              normal: { en: 'Normal Z is the face’s own normal: the face moves straight out of itself, which is what Extrude does.', mn: 'Normal Z бол талсын өөрийн нормаль: тал өөрөөсөө шууд гадагш хөдөлнө, Extrude яг үүнийг хийдэг.', ja: 'ノーマルZは面そのものの法線。面がまっすぐ外へ出る。押し出し（Extrude）と同じ。' },
              view: { en: 'View Z points out of the screen at you: orbit the view and it turns, while the object stays.', mn: 'View Z дэлгэцнээс чам руу чиглэнэ: харагдацыг эргүүлэхэд эргэх ч объект хэвээр.', ja: 'ビューZは画面から自分のほうを向く。視点を回すと向きが変わるが、オブジェクトはそのまま。' },
            }[st.o]
          )}</div>`;
      }
    });
  }

  // ------------------------------------------------------------------ widget: Apply Scale and a Bevel modifier
  function applyscale(el) {
    const w = UI.frame(el, { aspect: 1.25 });
    const st = { sx: 2.2, sy: 0.6, bw: 0.3, hx: 1, hy: 1, applied: 0 };
    const sx = UI.slider(w.controls, { label: 'Scale X', min: 0.3, max: 2.6, step: 0.01, value: st.sx, onInput: (v) => (st.sx = v) });
    const sy = UI.slider(w.controls, { label: 'Scale Y', min: 0.3, max: 2.6, step: 0.01, value: st.sy, onInput: (v) => (st.sy = v) });
    UI.slider(w.controls, { label: { en: 'Bevel modifier · Amount', mn: 'Bevel модификатор · Amount', ja: 'ベベルモディファイアー・量' }, min: 0.05, max: 0.6, step: 0.01, value: st.bw, unit: ' m', onInput: (v) => (st.bw = v) });
    const row = UI.row(w.controls);
    UI.button(row, { en: '<kbd>Ctrl</kbd>+<kbd>A</kbd> Apply ▸ Scale', mn: '<kbd>Ctrl</kbd>+<kbd>A</kbd> Apply ▸ Scale', ja: '<kbd>Ctrl</kbd>+<kbd>A</kbd> 適用 ▸ スケール' }, () => {
      st.hx *= st.sx;
      st.hy *= st.sy;
      st.applied++;
      sx.set(1, true);
      sy.set(1, true);
    });
    UI.button(row, { en: 'Reset', mn: 'Эхлэл', ja: 'リセット' }, () => {
      Object.assign(st, { hx: 1, hy: 1, applied: 0 });
      sx.set(2.2, true);
      sy.set(0.6, true);
    });
    // rounded rectangle in LOCAL (mesh) space: the Bevel modifier works here
    const outline = () => {
      const pts = [], r = Math.min(st.bw, st.hx * 0.98, st.hy * 0.98), n = 8;
      [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([a, b], k) => {
        const cx = a * (st.hx - r), cy = b * (st.hy - r), a0 = (k * Math.PI) / 2;
        for (let i = 0; i <= n; i++) {
          const t = a0 + (i / n) * (Math.PI / 2);
          pts.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]);
        }
      });
      return { pts, r };
    };
    let last = '';
    APP.anim(el, () => {
      const g = w.g, ctx = g.ctx, W = g.w, H = g.h;
      g.begin(C.bg);
      const s = Math.min(W / 7, H / 5.6), ox = W / 2, oy = H / 2;
      for (let i = -4; i <= 4; i++) {
        UI.draw.line(ctx, ox + i * s, 0, ox + i * s, H, C.grid);
        UI.draw.line(ctx, 0, oy + i * s, W, oy + i * s, C.grid);
      }
      const { pts, r } = outline();
      const W2 = (p) => [ox + p[0] * st.sx * s, oy - p[1] * st.sy * s];
      // the original mesh corners (vertices)
      ctx.beginPath();
      pts.forEach((p, i) => {
        const q = W2(p);
        i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]);
      });
      ctx.closePath();
      ctx.fillStyle = 'rgba(255,166,77,.16)';
      ctx.fill();
      ctx.strokeStyle = C.accent;
      ctx.lineWidth = 2;
      ctx.stroke();
      const corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => W2([a * st.hx, b * st.hy]));
      ctx.strokeStyle = 'rgba(255,255,255,.3)';
      ctx.setLineDash([3, 4]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      corners.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])));
      ctx.closePath();
      ctx.stroke();
      ctx.setLineDash([]);
      corners.forEach((q) => UI.draw.dot(ctx, q[0], q[1], 3, '#fff'));
      // measure the bevel on the top-right corner
      const tr = W2([st.hx, st.hy]), bx = W2([st.hx - r, st.hy]), by = W2([st.hx, st.hy - r]);
      UI.draw.line(ctx, bx[0], tr[1] - 10, tr[0], tr[1] - 10, C.x, 2);
      UI.draw.text(ctx, f2(r * st.sx) + ' m', (bx[0] + tr[0]) / 2, tr[1] - 20, C.x, { size: 11, align: 'center' });
      UI.draw.line(ctx, tr[0] + 10, tr[1], tr[0] + 10, by[1], C.y, 2);
      UI.draw.text(ctx, f2(r * st.sy) + ' m', tr[0] + 15, (tr[1] + by[1]) / 2, C.y, { size: 11 });
      UI.draw.dot(ctx, ox, oy, 4, C.accent);
      const key = JSON.stringify(st);
      if (key !== last) {
        last = key;
        const even = Math.abs(st.sx - st.sy) < 0.02;
        w.readout.innerHTML =
          `<div class="calc wrap">Object Scale = (${f2(st.sx)}, ${f2(st.sy)}, 1.00)</div>` +
          `<div class="calc wrap">${L({ en: 'stored vertex (top right)', mn: 'хадгалагдсан орой (баруун дээд)', ja: '保存されている頂点（右上）' })}: (${f2(st.hx)}, ${f2(st.hy)})<br>${L({ en: 'on screen', mn: 'дэлгэц дээр', ja: '画面上' })}: S·v = (${f2(st.hx * st.sx)}, ${f2(st.hy * st.sy)})</div>` +
          `<div class="calc wrap">${L({ en: 'Bevel Amount', mn: 'Bevel Amount', ja: 'ベベル量' })} ${f2(r)} m ${L({ en: 'in local space becomes', mn: 'локал огторгуйд байснаа', ja: 'ローカル空間で、実際は' })}<br><span style="color:${C.x}">X: ${f2(r * st.sx)} m</span> · <span style="color:${C.y}">Y: ${f2(r * st.sy)} m</span></div>` +
          `<div class="calc wrap muted">${even ? L({ en: 'Scale is uniform, so the bevel is even. The modifier still works in local space; it is just not distorted.', mn: 'Масштаб жигд тул bevel тэгш. Модификатор локал огторгуйд ажилласаар байгаа ч гажихгүй.', ja: 'スケールが均一なのでベベルは均等。モディファイアーはローカル空間で動いているが、ゆがまない。' }) : L({ en: 'Non-uniform scale lives only in the object matrix. The Bevel modifier works on the stored vertices, so its round corners get stretched into ellipses.', mn: 'Жигд бус масштаб зөвхөн объектын матрицад байна. Bevel модификатор хадгалагдсан орой дээр ажилладаг тул бөөрөнхий булан зууван болж сунана.', ja: '不均一なスケールはオブジェクト行列の中だけにある。ベベルは保存された頂点に働くので、丸い角が楕円に引き伸ばされる。' })}</div>`;
      }
    });
  }

  // ------------------------------------------------------------------ text
  const body = {
    en: `
<h2>The screen is made of editors</h2>
<p>Blender’s window is divided into <strong>areas</strong>, and each area shows one <strong>editor</strong>: the 3D Viewport, the Outliner (the list of everything in the scene), the Properties editor (the tall column of tabs), the Timeline, the Shader Editor, the Image Editor… The editor-type menu in the top-left corner of every area turns it into any other editor. A <strong>workspace</strong> (the tabs along the top: Layout, Modeling, Sculpting, Shading, Animation…) is only a saved arrangement of areas; switching workspace changes nothing in your scene.</p>
<p>Two rules explain most beginner confusion:</p>
<ul><li><strong>The mouse decides who listens.</strong> A shortcut goes to the editor under the pointer. <kbd>A</kbd> selects all objects in the Viewport, all rows in the Outliner, all nodes in the Shader Editor. If a key “does nothing”, the pointer is probably over the wrong area.</li>
<li><strong>The mode decides what you edit.</strong> In Object Mode you move whole objects, that is, their matrices (chapter 5). In Edit Mode you move the vertices inside one object’s mesh (chapter 2). Sculpt, Weight Paint, Pose and Texture Paint are other modes on the same object. The same <kbd>G</kbd> means “move the object” or “move these vertices” depending on the mode.</li></ul>
<p>Everything else is in menus you can search: <kbd>F3</kbd> finds any command by name, and hovering over any button shows what it does.</p>

<h2>Objects and data: what is really in a .blend file</h2>
<p>An <strong>object</strong> is mostly a transform (location, rotation and scale: a 4×4 matrix) plus a pointer to its <strong>data</strong>. The data is a separate thing, a <strong>data-block</strong>: a mesh (the vertex and face lists), a curve, a light, a camera. Materials are data-blocks too, and by default they hang on the mesh, not on the object. A .blend file is one big list of data-blocks that point at each other.</p>
<p>Because these are pointers, one mesh can be used by many objects. The number shown next to a data-block’s name is its <strong>user count</strong>: how many things point at it. That explains three everyday surprises:</p>
<ul><li><kbd>Shift</kbd>+<kbd>D</kbd> (Duplicate) copies the object <em>and</em> its mesh, but the copy still shares the material. <kbd>Alt</kbd>+<kbd>D</kbd> (Linked Duplicate) copies only the object: both point at the same mesh, so editing one edits both. This is how a hundred identical chairs cost the memory of one.</li>
<li>Change the colour of a duplicate’s material and the original changes too, because they share it. Click the user count to give it its own copy.</li>
<li>A data-block with <strong>0 users</strong> is an orphan, and Blender does not save it. A material you made and then unassigned is gone after you reopen the file, unless it has a <strong>fake user</strong> (the shield icon), which counts as one permanent user.</li></ul>
<div data-w="datablocks"></div>
${box('try', 'en', `<ul><li>Press <b>Alt+D</b>, then <b>Tab: edit the mesh</b>: both objects change shape, and the mesh shows 2 users. Reset and do the same after <b>Shift+D</b>: only one changes.</li>
<li>After Shift+D, press <b>New material</b>: only the active object changes colour. After Alt+D, it changes both, because the material slot belongs to the shared mesh.</li>
<li>Delete an object: its mesh drops to a red 0. Press <b>Save &amp; reopen</b>: it is gone. Try again, but first click the mesh block and give it a <b>Fake user</b>.</li></ul>`)}

<h2>Where things turn: origin, 3D cursor and pivot point</h2>
<p>Every object has an <strong>origin</strong>, the orange dot: the translation column of its matrix (chapter 5). The object’s own rotation and scale happen around it. That is why a door whose origin sits in its middle spins like a revolving door instead of swinging on its hinge. <em>Object ▸ Set Origin</em> moves the origin without moving the mesh: it changes the matrix and moves every vertex the opposite way, so nothing seems to move.</p>
<p>The <strong>3D cursor</strong>, the red-and-white ring, is not an object. It is just a point you place (<kbd>Shift</kbd>+right-click) that tools use as a target: new objects appear there, Set Origin can snap to it, and it can be the pivot.</p>
<p>When you rotate or scale <em>several</em> things at once, the <strong>Transform Pivot Point</strong> picks the centre c, and every point moves as p′ = c + R·S·(p − c):</p>
<ul><li><strong>Median Point</strong>: the average of the selected origins (the default).</li>
<li><strong>Bounding Box Center</strong>: the middle of the box around them.</li>
<li><strong>3D Cursor</strong>: wherever you put the cursor, for example on a hinge.</li>
<li><strong>Individual Origins</strong>: each object turns around its own origin.</li>
<li><strong>Active Element</strong>: the origin of the active (last-clicked) object.</li></ul>
<div data-w="pivot"></div>
${box('try', 'en', `<ul><li>Rotate with <b>Median Point</b>, then switch to <b>Individual Origins</b>: now every object spins in place and no orange dot moves.</li>
<li>Choose <b>3D Cursor</b> and drag the cursor around: the whole group orbits it like planets.</li>
<li>Object C’s origin is on its corner, not its centre. With Individual Origins it swings around that corner like a door.</li>
<li>Set Scale to 0.5 and try each pivot: the same “smaller” ends up in different places.</li></ul>`)}

<h2>Which way is Z? Transform orientations</h2>
<p><kbd>G</kbd> <kbd>Z</kbd> moves along Z, but whose Z? The <strong>Transform Orientation</strong> menu decides which three axes the letters X, Y and Z mean, and the gizmo draws them:</p>
<ul><li><strong>Global</strong>: the world axes. Z is always straight up.</li>
<li><strong>Local</strong>: the object’s own axes, the first three columns of its matrix. They turn with the object.</li>
<li><strong>Normal</strong>: in Edit Mode, Z is the normal of the selection (chapter 7). Moving a face along its normal pulls it straight out of the surface, whatever angle the face is at.</li>
<li><strong>View</strong>: the screen: X to the right, Y up, Z towards you.</li></ul>
<p>Pressing the axis key twice (<kbd>G</kbd> <kbd>Z</kbd> <kbd>Z</kbd>) switches from Global to the chosen orientation (or to Local, if Global is chosen). The math is one matrix–vector product. The move in world space is d·a, where a is the chosen Z axis. The vertices are stored in local space, so they move by M⁻¹·(d·a).</p>
<div data-w="orient"></div>
${box('try', 'en', `<ul><li>Stay on <b>Global</b> and tilt the object: the orange face still moves straight up, sliding off its own slope.</li>
<li>Switch to <b>Normal</b>: the face moves straight out of itself. This is what Extrude does by default.</li>
<li><b>Local</b> follows the object’s rotation; <b>View</b> follows the camera. Orbit the view and only the View axes turn.</li>
<li>Look at the last readout line: the same world move needs different local numbers once the object is rotated.</li></ul>`)}

<h2>Apply transforms: why scale should be 1</h2>
<p>Scaling an object in Object Mode does not touch its vertices: it only changes the matrix. The mesh still has its original size and shape. Many tools work in the mesh’s own local space, so they get fooled: the Bevel modifier’s width, Solidify’s thickness, Array offsets, cloth and rigid-body physics, texture and UV scaling, even bone lengths. With a non-uniform scale such as (2, 0.5, 1), a 0.2 m bevel becomes 0.4 m along X and 0.1 m along Y.</p>
<p><strong>Apply ▸ Scale</strong> (<kbd>Ctrl</kbd>+<kbd>A</kbd>) bakes the scale into the vertices, v ← S·v, and resets Scale to (1, 1, 1). The object looks exactly the same, but now its local space tells the truth. Apply ▸ Rotation does the same with R. Do it after scaling in Object Mode and before adding modifiers or physics.</p>
<div data-w="applyscale"></div>
${box('try', 'en', `<ul><li>Look at the starting scale (2.2, 0.6): the round corners are stretched into flat ellipses, and the bevel measures differently along X (red) and Y (green).</li>
<li>Press <b>Apply ▸ Scale</b>: the object keeps its size, the stored vertex now holds it, and the corners turn round and even.</li>
<li>Now scale again: the problem comes back. Applying is not a setting; it is a one-time operation.</li></ul>`)}

<h2>Real size, units and collections</h2>
<p>One Blender unit is one metre, and a lot of the math assumes real sizes. Light falls off with the square of the distance in metres (chapter {{#lighting}}), gravity is 9.81 m/s², subsurface radius and volume density are measured per metre, and depth of field depends on real distances. A coffee cup modelled 30 m tall will light, blur and simulate like a 30 m object. Model at real size from the start; the default cube is 2 m wide.</p>
<p><strong>Collections</strong> are the folders of the Outliner. An object can be in several collections at once. A collection can be hidden, left out of the render, or placed somewhere else as a single object (<em>Add ▸ Collection Instance</em>), which is how asset libraries and repeated set pieces are built.</p>
${box('blender', 'en', `<ul><li><kbd>Tab</kbd> toggles Object and Edit Mode; <kbd>Ctrl</kbd>+<kbd>Tab</kbd> opens the mode pie. <kbd>F3</kbd> searches every command. <kbd>N</kbd> opens the sidebar with Location, Rotation and Scale; <kbd>T</kbd> the toolbar.</li>
<li><kbd>Shift</kbd>+<kbd>D</kbd> duplicates, <kbd>Alt</kbd>+<kbd>D</kbd> makes a linked duplicate. <em>Object ▸ Relations ▸ Make Single User</em> splits shared data. <em>Preferences ▸ Editing ▸ Duplicate Data</em> chooses what Shift+D copies.</li>
<li>Outliner ▸ Display Mode ▸ <b>Blender File</b> lists every data-block with its users; <b>Orphan Data</b> lists the 0-user ones. <em>File ▸ Clean Up ▸ Purge Unused Data</em> removes them right away.</li>
<li><kbd>Shift</kbd>+right-click places the 3D cursor; <kbd>Shift</kbd>+<kbd>S</kbd> is the snap pie (Cursor to Selected, Selection to Cursor). <em>Object ▸ Set Origin ▸ Origin to Geometry / Origin to 3D Cursor</em>.</li>
<li><kbd>.</kbd> (period) opens the Pivot Point pie and <kbd>,</kbd> (comma) the Transform Orientation pie.</li>
<li><kbd>Ctrl</kbd>+<kbd>A</kbd> ▸ Scale / Rotation / All Transforms. <em>Scene Properties ▸ Units</em> sets metric or imperial and the Unit Scale.</li>
<li><kbd>M</kbd> moves the selection to a collection, <kbd>Shift</kbd>+<kbd>M</kbd> links it into another one too. <kbd>Ctrl</kbd>+<kbd>S</kbd> saves, and Blender keeps the previous save as <code>file.blend1</code>.</li></ul>`)}
${box('key', 'en', `<p>Blender is a set of editors that listen to the mouse, and modes that decide what an edit touches. An object is a matrix plus a pointer to data-blocks; user counts and fake users decide what is shared and what gets saved. The pivot point chooses c in p′ = c + R·S·(p − c), and the transform orientation chooses what X, Y and Z mean. Scale lives in the matrix until you apply it, and every tool that works in local space sees the mesh unscaled. Work in metres.</p>`)}`,

    mn: `
<h2>Дэлгэц засварлагчуудаас бүрдэнэ</h2>
<p>Blender-ийн цонх <strong>хэсгүүдэд</strong> (area) хуваагдах ба хэсэг бүр нэг <strong>засварлагч</strong> (editor) харуулна: 3D Viewport, Outliner (үзэгдэл дэх бүх зүйлийн жагсаалт), Properties (өндөр баганатай табууд), Timeline, Shader Editor, Image Editor… Хэсэг бүрийн зүүн дээд булан дахь засварлагчийн төрлийн цэс түүнийг өөр ямар ч засварлагч болгоно. <strong>Workspace</strong> (дээд талын табууд: Layout, Modeling, Sculpting, Shading, Animation…) бол зөвхөн хадгалсан хэсгүүдийн зохион байгуулалт; workspace солих нь үзэгдэлд юу ч өөрчлөхгүй.</p>
<p>Эхлэгчдийн ихэнх төөрөгдлийг хоёр дүрэм тайлбарлана:</p>
<ul><li><strong>Хулгана хэн сонсохыг шийднэ.</strong> Товчлол заагчийн доорх засварлагч руу очно. <kbd>A</kbd> Viewport-д бүх объектыг, Outliner-т бүх мөрийг, Shader Editor-т бүх зангилааг сонгоно. Товч «юу ч хийхгүй» бол заагч буруу хэсэг дээр байгаа байх.</li>
<li><strong>Горим юуг засахыг шийднэ.</strong> Object Mode-д бүтэн объектыг, өөрөөр хэлбэл матрицыг нь хөдөлгөнө (5-р бүлэг). Edit Mode-д нэг объектын меш доторх оройг хөдөлгөнө (2-р бүлэг). Sculpt, Weight Paint, Pose, Texture Paint нь мөн адил объект дээрх өөр горимууд. Нэг <kbd>G</kbd> горимоос хамаарч «объектыг хөдөлгө» эсвэл «эдгээр оройг хөдөлгө» гэсэн утгатай.</li></ul>
<p>Бусад бүх зүйл хайж болох цэсэнд бий: <kbd>F3</kbd> ямар ч командыг нэрээр нь олно, товч дээр заагчийг барихад юу хийдгийг харуулна.</p>

<h2>Объект ба өгөгдөл: .blend файлд үнэндээ юу байдаг вэ</h2>
<p><strong>Объект</strong> гол төлөв хувиргалт (байрлал, эргэлт, масштаб: 4×4 матриц) ба өөрийн <strong>өгөгдөл</strong> рүү заасан заагч юм. Өгөгдөл бол тусдаа зүйл, <strong>data-block</strong>: меш (оройн ба талсын жагсаалт), муруй, гэрэл, камер. Материал ч data-block бөгөөд анхдагчаар объект дээр биш меш дээр өлгөгдөнө. .blend файл бол бие бие рүүгээ заасан data-block-уудын нэг том жагсаалт.</p>
<p>Эдгээр нь заагч учраас нэг мешийг олон объект ашиглаж болно. Data-block-ийн нэрийн хажуугийн тоо бол <strong>хэрэглэгчийн тоо</strong>: хэдэн зүйл түүн рүү зааж байгаа. Энэ нь өдөр тутмын гурван гэнэтийн зүйлийг тайлбарлана:</p>
<ul><li><kbd>Shift</kbd>+<kbd>D</kbd> (Duplicate) объект <em>болон</em> мешийг хуулах ч хуулбар материалаа хуваалцсаар байна. <kbd>Alt</kbd>+<kbd>D</kbd> (Linked Duplicate) зөвхөн объектыг хуулна: хоёулаа нэг меш рүү заах тул нэгийг засахад хоёулаа засагдана. Ижил зуун сандал нэг сандлын санах ой эзэлдэг нь ийм учиртай.</li>
<li>Хуулбарын материалын өнгийг солиход эх нь ч өөрчлөгдөнө, учир нь тэд хуваалцдаг. Хэрэглэгчийн тоон дээр дарвал өөрийн хуулбартай болно.</li>
<li><strong>0 хэрэглэгчтэй</strong> data-block бол өнчин бөгөөд Blender түүнийг хадгалдаггүй. Үүсгээд дараа нь салгасан материал файлыг дахин нээхэд алга болно, хэрэв <strong>fake user</strong> (бамбай тэмдэг) байхгүй бол; энэ нь нэг байнгын хэрэглэгчид тооцогдоно.</li></ul>
<div data-w="datablocks"></div>
${box('try', 'mn', `<ul><li><b>Alt+D</b>, дараа нь <b>Tab: мешийг засах</b> дар: хоёр объект хоёулаа хэлбэрээ өөрчилж, меш 2 хэрэглэгчтэй болно. Эхлэл дарж <b>Shift+D</b>-ийн дараа ижлийг хий: зөвхөн нэг нь өөрчлөгдөнө.</li>
<li>Shift+D-ийн дараа <b>Шинэ материал</b> дар: зөвхөн идэвхтэй объект өнгөө солино. Alt+D-ийн дараа хоёулаа солигдоно, учир нь материалын слот хуваалцсан мешид харьяалагддаг.</li>
<li>Объект устга: мешийн тоо нь улаан 0 болно. <b>Хадгалаад дахин нээх</b> дар: алга болно. Дахин оролд, гэхдээ эхлээд меш блок дээр дарж <b>Fake user</b> өг.</li></ul>`)}

<h2>Юу эргэх төв вэ: origin, 3D курсор, pivot point</h2>
<p>Объект бүр <strong>origin</strong>-той, улбар шар цэг: матрицынх нь шилжилтийн багана (5-р бүлэг). Объектын өөрийн эргэлт, масштаб түүнийг тойрон явагдана. Тийм ч учраас origin нь голдоо байгаа хаалга нугас дээрээ дэлгэгдэхийн оронд эргэдэг хаалга шиг эргэнэ. <em>Object ▸ Set Origin</em> мешийг хөдөлгөлгүйгээр origin-ийг зөөнө: матрицыг өөрчилж орой бүрийг эсрэг зүг рүү хөдөлгөх тул юу ч хөдлөөгүй мэт харагдана.</p>
<p><strong>3D курсор</strong>, улаан цагаан цагираг, объект биш. Энэ бол багажууд зорилт болгон ашигладаг, таны тавьдаг цэг (<kbd>Shift</kbd>+баруун товч): шинэ объект тэнд гарч ирнэ, Set Origin түүн рүү наалдаж болно, мөн pivot байж болно.</p>
<p><em>Хэд хэдэн</em> зүйлийг зэрэг эргүүлэх, масштаблахад <strong>Transform Pivot Point</strong> төв c-г сонгох ба цэг бүр p′ = c + R·S·(p − c) болж хөдөлнө:</p>
<ul><li><strong>Median Point</strong>: сонгосон origin-уудын дундаж (анхдагч).</li>
<li><strong>Bounding Box Center</strong>: тэднийг хүрээлсэн хайрцгийн гол.</li>
<li><strong>3D Cursor</strong>: курсорыг тавьсан газар, жишээ нь нугас дээр.</li>
<li><strong>Individual Origins</strong>: объект бүр өөрийн origin-ийг тойрон эргэнэ.</li>
<li><strong>Active Element</strong>: идэвхтэй (сүүлд дарсан) объектын origin.</li></ul>
<div data-w="pivot"></div>
${box('try', 'mn', `<ul><li><b>Median Point</b>-оор эргүүлээд <b>Individual Origins</b> руу шилж: одоо объект бүр байрандаа эргэж, нэг ч улбар шар цэг хөдлөхгүй.</li>
<li><b>3D Cursor</b>-ыг сонгоод курсорыг чир: бүх бүлэг гариг шиг түүнийг тойрно.</li>
<li>C объектын origin төвдөө биш, булан дээрээ байна. Individual Origins-тэй үед хаалга шиг тэр булангаа тойрон дэлгэгдэнэ.</li>
<li>Масштабыг 0.5 болгоод pivot бүрийг туршаарай: ижил «жижгэрэлт» өөр өөр газар очно.</li></ul>`)}

<h2>Z аль тийш вэ? Transform orientation</h2>
<p><kbd>G</kbd> <kbd>Z</kbd> Z-ийн дагуу хөдөлгөнө, гэхдээ хэний Z? <strong>Transform Orientation</strong> цэс X, Y, Z үсэг аль гурван тэнхлэгийг хэлэхийг шийдэх ба gizmo тэдгээрийг зурна:</p>
<ul><li><strong>Global</strong>: ертөнцийн тэнхлэг. Z үргэлж шууд дээшээ.</li>
<li><strong>Local</strong>: объектын өөрийн тэнхлэг, матрицын эхний гурван багана. Объекттой хамт эргэнэ.</li>
<li><strong>Normal</strong>: Edit Mode-д Z бол сонголтын нормаль (7-р бүлэг). Талсыг нормалийн дагуу хөдөлгөхөд тал ямар ч өнцөгт байсан гадаргуугаас шууд гадагш татагдана.</li>
<li><strong>View</strong>: дэлгэц: X баруун, Y дээш, Z чам руу.</li></ul>
<p>Тэнхлэгийн товчийг хоёр дарах (<kbd>G</kbd> <kbd>Z</kbd> <kbd>Z</kbd>) Global-аас сонгосон orientation руу (Global сонгосон бол Local руу) шилжинэ. Математик нь нэг матриц–векторын үржвэр. Ертөнцийн огторгуй дахь шилжилт d·a, энд a бол сонгосон Z тэнхлэг. Оройнууд локал огторгуйд хадгалагддаг тул M⁻¹·(d·a)-ээр шилжинэ.</p>
<div data-w="orient"></div>
${box('try', 'mn', `<ul><li><b>Global</b> дээр үлдээд объектыг хазайлга: улбар шар тал шууд дээш хөдөлсөөр, өөрийн налуугаасаа гулсаж гарна.</li>
<li><b>Normal</b> руу шилж: тал өөрөөсөө шууд гадагш хөдөлнө. Extrude анхдагчаар яг үүнийг хийдэг.</li>
<li><b>Local</b> объектын эргэлтийг, <b>View</b> камерыг дагана. Харагдацыг эргүүлэхэд зөвхөн View тэнхлэгүүд эргэнэ.</li>
<li>Уншилтын сүүлийн мөрийг хар: объект эргэсэн үед ертөнцийн ижил шилжилтэд өөр локал тоо хэрэгтэй.</li></ul>`)}

<h2>Хувиргалтыг хэрэгжүүлэх: масштаб яагаад 1 байх ёстой вэ</h2>
<p>Object Mode-д объектыг масштаблах нь оройд нь хүрдэггүй: зөвхөн матрицыг өөрчилнө. Меш анхны хэмжээ, хэлбэрээ хадгалсаар байна. Олон багаж мешийн өөрийн локал огторгуйд ажилладаг тул хууртагдана: Bevel модификаторын өргөн, Solidify-ийн зузаан, Array-ийн зай, даавуу ба хатуу биеийн физик, бүтэц ба UV-ийн масштаб, тэр ч байтугай ясны урт. (2, 0.5, 1) гэх мэт жигд бус масштабтай үед 0.2 м bevel X-ийн дагуу 0.4 м, Y-ийн дагуу 0.1 м болно.</p>
<p><strong>Apply ▸ Scale</strong> (<kbd>Ctrl</kbd>+<kbd>A</kbd>) масштабыг оройд шингээж, v ← S·v, Scale-ийг (1, 1, 1) болгоно. Объект яг адилхан харагдах ч локал огторгуй нь одоо үнэнийг хэлнэ. Apply ▸ Rotation R-тэй ижил зүйлийг хийнэ. Object Mode-д масштаблсаны дараа, модификатор эсвэл физик нэмэхээс өмнө хий.</p>
<div data-w="applyscale"></div>
${box('try', 'mn', `<ul><li>Эхний масштаб (2.2, 0.6)-ыг хар: бөөрөнхий булангууд хавтгай зууван болж сунасан, bevel X (улаан) ба Y (ногоон)-ийн дагуу өөр хэмжээтэй.</li>
<li><b>Apply ▸ Scale</b> дар: объект хэмжээгээ хадгалах ба хадгалагдсан орой одоо түүнийг агуулна; булангууд бөөрөнхий, тэгш болно.</li>
<li>Дахин масштабла: асуудал буцаж ирнэ. Хэрэгжүүлэх нь тохиргоо биш, нэг удаагийн үйлдэл.</li></ul>`)}

<h2>Бодит хэмжээ, нэгж, коллекц</h2>
<p>Blender-ийн нэг нэгж нэг метр бөгөөд математикийн их хэсэг бодит хэмжээг таамагладаг. Гэрэл метрээр хэмжсэн зайн квадратаар суларна ({{#lighting}}-р бүлэг), таталцал 9.81 м/с², гадаргын доорх радиус ба эзэлхүүний нягт метр тутамд хэмжигдэнэ, талбайн гүн бодит зайнаас хамаарна. 30 м өндөр хийсэн кофены аяга 30 м-ийн объект шиг гэрэлтэж, бүдгэрч, симуляц хийгдэнэ. Эхнээсээ бодит хэмжээгээр загварчил; анхдагч куб 2 м өргөн.</p>
<p><strong>Коллекц</strong> (collection) бол Outliner-ийн хавтас. Нэг объект нэг зэрэг хэд хэдэн коллекцид байж болно. Коллекцийг нууж, рендерээс хасаж, эсвэл өөр газар нэг объект болгон тавьж болно (<em>Add ▸ Collection Instance</em>); хөрөнгийн сан, давтагддаг тайзны хэсгийг ингэж бүтээдэг.</p>
${box('blender', 'mn', `<ul><li><kbd>Tab</kbd> Object ба Edit Mode-ийг сэлгэнэ; <kbd>Ctrl</kbd>+<kbd>Tab</kbd> горимын pie нээнэ. <kbd>F3</kbd> бүх командыг хайна. <kbd>N</kbd> Location, Rotation, Scale бүхий хажуугийн самбар, <kbd>T</kbd> багажны мөр нээнэ.</li>
<li><kbd>Shift</kbd>+<kbd>D</kbd> хуулна, <kbd>Alt</kbd>+<kbd>D</kbd> холбоост хуулбар хийнэ. <em>Object ▸ Relations ▸ Make Single User</em> хуваалцсан өгөгдлийг салгана. <em>Preferences ▸ Editing ▸ Duplicate Data</em> Shift+D юуг хуулахыг сонгоно.</li>
<li>Outliner ▸ Display Mode ▸ <b>Blender File</b> бүх data-block-ийг хэрэглэгчтэй нь жагсаана; <b>Orphan Data</b> 0 хэрэглэгчтэйг жагсаана. <em>File ▸ Clean Up ▸ Purge Unused Data</em> тэдгээрийг шууд устгана.</li>
<li><kbd>Shift</kbd>+баруун товч 3D курсорыг тавина; <kbd>Shift</kbd>+<kbd>S</kbd> бол наалдуулах pie (Cursor to Selected, Selection to Cursor). <em>Object ▸ Set Origin ▸ Origin to Geometry / Origin to 3D Cursor</em>.</li>
<li><kbd>.</kbd> (цэг) Pivot Point pie, <kbd>,</kbd> (таслал) Transform Orientation pie нээнэ.</li>
<li><kbd>Ctrl</kbd>+<kbd>A</kbd> ▸ Scale / Rotation / All Transforms. <em>Scene Properties ▸ Units</em> метр эсвэл англи нэгж ба Unit Scale-ийг тохируулна.</li>
<li><kbd>M</kbd> сонголтыг коллекц руу зөөнө, <kbd>Shift</kbd>+<kbd>M</kbd> өөр коллекцид бас холбоно. <kbd>Ctrl</kbd>+<kbd>S</kbd> хадгална, Blender өмнөх хадгалалтыг <code>file.blend1</code> болгон үлдээнэ.</li></ul>`)}
${box('key', 'mn', `<p>Blender бол хулганыг сонсдог засварлагчид, засвар юунд хүрэхийг шийддэг горимуудын цогц. Объект бол матриц ба data-block руу заасан заагч; хэрэглэгчийн тоо ба fake user юу хуваалцагдах, юу хадгалагдахыг шийднэ. Pivot point нь p′ = c + R·S·(p − c) дахь c-г, transform orientation нь X, Y, Z юу гэсэн үг болохыг сонгоно. Масштабыг хэрэгжүүлэх хүртэл матрицад байх ба локал огторгуйд ажилладаг багаж бүр мешийг масштаблаагүйгээр харна. Метрээр ажилла.</p>`)}`,

    ja: `
<h2>画面はエディターでできている</h2>
<p>Blenderのウィンドウは<strong>エリア</strong>に分かれていて、各エリアに1つの<strong>エディター</strong>が表示されます。3Dビューポート、アウトライナー（シーンにあるものすべての一覧）、プロパティエディター（縦に並んだタブ）、タイムライン、シェーダーエディター、画像エディター…。どのエリアも左上のエディタータイプのメニューで、ほかのどのエディターにも変えられます。<strong>ワークスペース</strong>（上に並ぶタブ：Layout、Modeling、Sculpting、Shading、Animation…）は、エリアの並べ方を保存したものにすぎません。ワークスペースを切り替えても、シーンは何も変わりません。</p>
<p>初心者の混乱の大半は、2つのルールで説明できます：</p>
<ul><li><strong>マウスの位置で、だれが聞くかが決まる。</strong>ショートカットはポインターの下にあるエディターに届きます。<kbd>A</kbd> はビューポートではすべてのオブジェクト、アウトライナーではすべての行、シェーダーエディターではすべてのノードを選びます。キーが「効かない」ときは、たぶんポインターが別のエリアの上にあります。</li>
<li><strong>モードで、何を編集するかが決まる。</strong>オブジェクトモードではオブジェクト全体、つまりその行列を動かします（第5章）。編集モードでは1つのオブジェクトのメッシュの中の頂点を動かします（第2章）。スカルプト、ウェイトペイント、ポーズ、テクスチャペイントも、同じオブジェクトに対する別のモードです。同じ <kbd>G</kbd> が、モードによって「オブジェクトを動かす」にも「これらの頂点を動かす」にもなります。</li></ul>
<p>ほかのことはすべて、検索できるメニューの中にあります。<kbd>F3</kbd> でどんなコマンドも名前で探せますし、ボタンにポインターを重ねれば何をするかが表示されます。</p>

<h2>オブジェクトとデータ：.blendファイルの中身</h2>
<p><strong>オブジェクト</strong>は、ほとんどがトランスフォーム（位置・回転・スケール、つまり4×4行列）と、その<strong>データ</strong>へのポインターです。データは別のもので、<strong>データブロック</strong>と呼ばれます。メッシュ（頂点と面のリスト）、カーブ、ライト、カメラなどです。マテリアルもデータブロックで、既定ではオブジェクトではなくメッシュにぶら下がっています。.blendファイルは、たがいを指し合うデータブロックの大きなリストです。</p>
<p>ポインターなので、1つのメッシュを多くのオブジェクトが使えます。データブロック名の横の数字が<strong>ユーザー数</strong>、つまり何個のものがそれを指しているかです。これで、よくある3つの驚きが説明できます：</p>
<ul><li><kbd>Shift</kbd>+<kbd>D</kbd>（複製）はオブジェクト<em>と</em>メッシュをコピーしますが、コピーはマテリアルを共有したままです。<kbd>Alt</kbd>+<kbd>D</kbd>（リンク複製）はオブジェクトだけをコピーします。両方が同じメッシュを指すので、片方を編集すると両方が変わります。同じ椅子100脚が1脚分のメモリですむのは、このしくみです。</li>
<li>複製のマテリアルの色を変えると、元のほうも変わります。共有しているからです。ユーザー数をクリックすれば、専用のコピーになります。</li>
<li><strong>ユーザー0</strong>のデータブロックは孤立データで、Blenderは保存しません。作ってから外したマテリアルは、ファイルを開き直すと消えています。ただし<strong>フェイクユーザー</strong>（盾のアイコン）があれば、ずっと使われている1ユーザーとして数えられます。</li></ul>
<div data-w="datablocks"></div>
${box('try', 'ja', `<ul><li><b>Alt+D</b> のあと <b>Tab：メッシュを編集</b>：2つのオブジェクトがどちらも形を変え、メッシュのユーザーは2。リセットして <b>Shift+D</b> のあとで同じことをすると、変わるのは1つだけ。</li>
<li>Shift+D のあと <b>新規マテリアル</b>：色が変わるのはアクティブなオブジェクトだけ。Alt+D のあとだと両方変わります。マテリアルスロットは共有されたメッシュのものだからです。</li>
<li>オブジェクトを削除すると、そのメッシュは赤い0になります。<b>保存して開き直す</b>と消えます。もう一度、今度は先にメッシュのブロックをクリックして<b>フェイクユーザー</b>を付けてから。</li></ul>`)}

<h2>どこを中心に回る？原点、3Dカーソル、ピボットポイント</h2>
<p>どのオブジェクトにも<strong>原点</strong>（オレンジの点）があります。行列の平行移動の列です（第5章）。オブジェクト自身の回転とスケールは、そのまわりで起こります。だから原点がまん中にあるドアは、ちょうつがいで開かずに回転ドアのように回ります。<em>オブジェクト ▸ 原点を設定</em>は、メッシュを動かさずに原点だけを動かします。行列を変えて、すべての頂点を逆向きに動かすので、見た目は何も動きません。</p>
<p><strong>3Dカーソル</strong>（赤と白の輪）はオブジェクトではありません。自分で置く（<kbd>Shift</kbd>+右クリック）ただの点で、ツールがそれを目標に使います。新しいオブジェクトはそこに出現し、原点の設定でそこへ合わせられ、ピボットにもなります。</p>
<p><em>複数</em>のものを同時に回したり拡大縮小したりするとき、<strong>トランスフォームのピボットポイント</strong>が中心 c を決め、各点は p′ = c + R·S·(p − c) と動きます：</p>
<ul><li><strong>中点（Median Point）</strong>：選んだ原点の平均（既定）。</li>
<li><strong>バウンディングボックスの中心</strong>：それらを囲む箱のまん中。</li>
<li><strong>3Dカーソル</strong>：カーソルを置いた場所。たとえばちょうつがいの上。</li>
<li><strong>それぞれの原点</strong>：各オブジェクトが自分の原点のまわりで回る。</li>
<li><strong>アクティブ要素</strong>：アクティブな（最後にクリックした）オブジェクトの原点。</li></ul>
<div data-w="pivot"></div>
${box('try', 'ja', `<ul><li><b>Median Point</b> で回してから <b>Individual Origins</b> に切り替えると、どのオブジェクトもその場で回り、オレンジの点は動きません。</li>
<li><b>3D Cursor</b> を選んでカーソルをドラッグすると、グループ全体が惑星のようにそのまわりを回ります。</li>
<li>オブジェクトCの原点は中心ではなく角にあります。Individual Origins では、その角を軸にドアのように開きます。</li>
<li>スケールを0.5にして各ピボットを試すと、同じ「小さくする」でも行き先がちがいます。</li></ul>`)}

<h2>Zはどっち？トランスフォーム座標系</h2>
<p><kbd>G</kbd> <kbd>Z</kbd> はZ方向に動かしますが、だれのZでしょう？<strong>トランスフォーム座標系</strong>のメニューが、X・Y・Zの文字がどの3本の軸を指すかを決め、ギズモがそれを描きます：</p>
<ul><li><strong>グローバル</strong>：ワールドの軸。Zはいつも真上。</li>
<li><strong>ローカル</strong>：オブジェクト自身の軸、行列の最初の3列。オブジェクトといっしょに回ります。</li>
<li><strong>ノーマル</strong>：編集モードでは、Zが選択部分の法線（第7章）。面を法線方向に動かすと、面がどんな角度でも表面からまっすぐ外へ出ます。</li>
<li><strong>ビュー</strong>：画面そのもの。Xが右、Yが上、Zが自分のほう。</li></ul>
<p>軸のキーを2回押す（<kbd>G</kbd> <kbd>Z</kbd> <kbd>Z</kbd>）と、グローバルから選んだ座標系に切り替わります（グローバルを選んでいればローカルに）。数学は行列とベクトルのかけ算1回です。ワールド空間での移動は d·a（a は選んだZ軸）。頂点はローカル空間で保存されているので、M⁻¹·(d·a) だけ動きます。</p>
<div data-w="orient"></div>
${box('try', 'ja', `<ul><li><b>Global</b> のままオブジェクトを傾けると、オレンジの面はやはり真上へ動き、自分の坂からずれていきます。</li>
<li><b>Normal</b> にすると、面は自分自身からまっすぐ外へ動きます。押し出し（Extrude）が既定でしていることです。</li>
<li><b>Local</b> はオブジェクトの回転に、<b>View</b> はカメラについてきます。視点を回すと、向きが変わるのはViewの軸だけです。</li>
<li>読み取り欄の最後の行を見ましょう。オブジェクトが回っていると、ワールドで同じ移動でもローカルの数値は変わります。</li></ul>`)}

<h2>トランスフォームの適用：スケールが1であるべき理由</h2>
<p>オブジェクトモードでの拡大縮小は頂点にさわらず、行列だけを変えます。メッシュは元の大きさと形のままです。多くのツールはメッシュ自身のローカル空間で動くので、だまされます。ベベルモディファイアーの幅、ソリッド化の厚み、配列の間隔、クロスやリジッドボディの物理、テクスチャやUVのスケール、ボーンの長さまで。(2, 0.5, 1) のような不均一なスケールだと、0.2 mのベベルがX方向では0.4 m、Y方向では0.1 mになります。</p>
<p><strong>適用 ▸ スケール</strong>（<kbd>Ctrl</kbd>+<kbd>A</kbd>）は、スケールを頂点に焼き込み（v ← S·v）、スケールを (1, 1, 1) に戻します。見た目はまったく同じですが、ローカル空間が正直になります。適用 ▸ 回転はRで同じことをします。オブジェクトモードで拡大縮小したあと、モディファイアーや物理を追加する前に行いましょう。</p>
<div data-w="applyscale"></div>
${box('try', 'ja', `<ul><li>最初のスケール (2.2, 0.6) を見ると、丸い角が平たい楕円に引き伸ばされ、ベベルの幅がX（赤）とY（緑）でちがいます。</li>
<li><b>適用 ▸ スケール</b>を押すと、大きさはそのままで、それを保存された頂点が持つようになり、角は均等な丸に戻ります。</li>
<li>もう一度拡大縮小すると、問題が戻ってきます。適用は設定ではなく、1回きりの操作です。</li></ul>`)}

<h2>実際の大きさ、単位、コレクション</h2>
<p>Blenderの1単位は1メートルで、多くの数学が実際の大きさを前提にしています。光はメートルで測った距離の2乗で弱まり（第{{#lighting}}章）、重力は9.81 m/s²、サブサーフェスの半径やボリュームの密度は1メートルあたりで決まり、被写界深度は実際の距離しだいです。高さ30 mで作ったコーヒーカップは、30 mの物体として照らされ、ぼけ、シミュレーションされます。最初から実寸で作りましょう。既定の立方体は幅2 mです。</p>
<p><strong>コレクション</strong>はアウトライナーのフォルダーです。1つのオブジェクトが同時に複数のコレクションに入れます。コレクションは隠したり、レンダーから外したり、別の場所に1つのオブジェクトとして置いたり（<em>追加 ▸ コレクションインスタンス</em>）できます。アセットライブラリーやくり返し使うセットはこうして作ります。</p>
${box('blender', 'ja', `<ul><li><kbd>Tab</kbd> でオブジェクトモードと編集モードを切り替え、<kbd>Ctrl</kbd>+<kbd>Tab</kbd> でモードのパイメニュー。<kbd>F3</kbd> ですべてのコマンドを検索。<kbd>N</kbd> で位置・回転・スケールのあるサイドバー、<kbd>T</kbd> でツールバー。</li>
<li><kbd>Shift</kbd>+<kbd>D</kbd> で複製、<kbd>Alt</kbd>+<kbd>D</kbd> でリンク複製。<em>オブジェクト ▸ 関係 ▸ シングルユーザー化</em>で共有データを分ける。<em>プリファレンス ▸ 編集 ▸ データの複製</em>で Shift+D が何をコピーするかを選べる。</li>
<li>アウトライナー ▸ 表示モード ▸ <b>Blenderファイル</b>で、すべてのデータブロックとユーザー数が見える。<b>孤立データ</b>にはユーザー0のものが並ぶ。<em>ファイル ▸ クリーンアップ ▸ 未使用データをパージ</em>ですぐ消せる。</li>
<li><kbd>Shift</kbd>+右クリックで3Dカーソルを置く。<kbd>Shift</kbd>+<kbd>S</kbd> はスナップのパイ（カーソル→選択物、選択物→カーソル）。<em>オブジェクト ▸ 原点を設定 ▸ 原点をジオメトリへ／原点を3Dカーソルへ</em>。</li>
<li><kbd>.</kbd>（ピリオド）でピボットポイントのパイ、<kbd>,</kbd>（カンマ）でトランスフォーム座標系のパイ。</li>
<li><kbd>Ctrl</kbd>+<kbd>A</kbd> ▸ スケール／回転／全トランスフォーム。<em>シーンプロパティ ▸ 単位</em>でメートル法かヤード・ポンド法、単位のスケールを設定。</li>
<li><kbd>M</kbd> で選択物をコレクションへ移動、<kbd>Shift</kbd>+<kbd>M</kbd> で別のコレクションにもリンク。<kbd>Ctrl</kbd>+<kbd>S</kbd> で保存すると、1つ前の保存が <code>file.blend1</code> として残る。</li></ul>`)}
${box('key', 'ja', `<p>Blenderは、マウスの位置で反応するエディターと、編集が何に効くかを決めるモードの組み合わせ。オブジェクトは行列とデータブロックへのポインター。ユーザー数とフェイクユーザーが、何が共有され何が保存されるかを決める。ピボットポイントは p′ = c + R·S·(p − c) の c を、トランスフォーム座標系はX・Y・Zの意味を選ぶ。スケールは適用するまで行列の中にあり、ローカル空間で動くツールにはメッシュがスケール前の姿に見える。単位はメートルで。</p>`)}`,
  };

  APP.chapter({
    id: 'blender',
    num: 11,
    part: 2,
    title: { en: 'How Blender thinks: objects, data & transforms', mn: 'Blender хэрхэн сэтгэдэг вэ: объект, өгөгдөл, хувиргалт', ja: 'Blenderの考え方：オブジェクト、データ、トランスフォーム' },
    lead: {
      en: 'Editors and modes, objects that point at shared data-blocks, the pivot point and 3D cursor, transform orientations, and why you apply scale.',
      mn: 'Засварлагч ба горим, хуваалцсан data-block руу заадаг объект, pivot point ба 3D курсор, transform orientation, масштабыг яагаад хэрэгжүүлдэг вэ.',
      ja: 'エディターとモード、共有データブロックを指すオブジェクト、ピボットポイントと3Dカーソル、トランスフォーム座標系、そしてスケールを適用する理由。',
    },
    blurb: { en: 'Data-blocks & users, Shift+D vs Alt+D, pivot point, orientations, Apply Scale.', mn: 'Data-block ба хэрэглэгч, Shift+D ба Alt+D, pivot point, orientation, Apply Scale.', ja: 'データブロックとユーザー・Shift+DとAlt+D・ピボット・座標系・スケール適用。' },
    body,
    widgets: { datablocks, pivot, orient, applyscale },
  });
})();
