(function () {
  const { UI, L, box } = APP;
  const C = UI.C;
  const f1 = (n) => UI.f(n, 1), f2 = (n) => UI.f(n, 2);

  // ------------------------------------------------------------------ widget: a point in 3D
  function point3d(el) {
    const w = UI.frame(el, { aspect: 1.3, hint: { en: 'drag to orbit · click + wheel to zoom', mn: 'чирж эргүүлнэ · товшоод дугуйгаар томруулна', ja: 'ドラッグで回転・クリック後ホイールでズーム' } });
    const view = new View3D(w.canvas, { g: w.g, dist: 13, yaw: -1.0, pitch: 0.5, target: [0, 0, 1] });
    const P = [2, 1.5, 2];
    let tri = false;
    UI.slider(w.controls, { label: { en: '<b class="x">x</b> (left ↔ right)', mn: '<b class="x">x</b> (зүүн ↔ баруун)', ja: '<b class="x">x</b>（左 ↔ 右）' }, min: -3, max: 3, step: 0.1, value: P[0], digits: 1, color: C.x, onInput: (v) => (P[0] = v) });
    UI.slider(w.controls, { label: { en: '<b class="y">y</b> (back ↔ forward)', mn: '<b class="y">y</b> (хойш ↔ урагш)', ja: '<b class="y">y</b>（後ろ ↔ 前）' }, min: -3, max: 3, step: 0.1, value: P[1], digits: 1, color: C.y, onInput: (v) => (P[1] = v) });
    UI.slider(w.controls, { label: { en: '<b class="z">z</b> (down ↔ up)', mn: '<b class="z">z</b> (доош ↔ дээш)', ja: '<b class="z">z</b>（下 ↔ 上）' }, min: -3, max: 3, step: 0.1, value: P[2], digits: 1, color: C.z, onInput: (v) => (P[2] = v) });
    UI.toggle(w.controls, { label: { en: 'Show Pythagoras triangles', mn: 'Пифагорын гурвалжнуудыг харуулах', ja: 'ピタゴラスの三角形を表示' }, onChange: (v) => (tri = v) });

    APP.anim(el, (t, dt) => {
      view.update(dt);
      const ctx = view.begin();
      view.grid(4);
      view.axes(3.4, true, [0, 0, 0], 1.6);
      const [x, y, z] = P;
      const A = [x, 0, 0], B = [x, y, 0];
      if (tri) {
        view.poly([[0, 0, 0], A, B], 'rgba(255,224,102,0.18)', 'rgba(255,224,102,0.6)');
        view.poly([[0, 0, 0], B, P], 'rgba(255,122,217,0.16)', 'rgba(255,122,217,0.6)');
        view.line([0, 0, 0], B, C.yellow, 2, [5, 4]);
        view.label(V3.scale(B, 0.5), 'd = ' + f2(Math.hypot(x, y)), C.yellow, { dx: -10, dy: 14 });
      }
      // the three "walks": along X, then Y, then Z
      view.line([0, 0, 0], A, C.x, 3);
      view.line(A, B, C.y, 3);
      view.line(B, P, C.z, 3);
      // faint guide box
      view.line([0, y, 0], B, 'rgba(255,255,255,.25)', 1, [3, 4]);
      view.line([0, 0, z], P, 'rgba(255,255,255,.25)', 1, [3, 4]);
      view.arrow([0, 0, 0], P, C.accent, 3, 12);
      view.dot(P, 6, C.accent, '#000');
      view.label(P, `P (${f1(x)}, ${f1(y)}, ${f1(z)})`, C.accent, { dx: 10, dy: -12 });
      view.dot([0, 0, 0], 4, '#fff');
      view.label([0, 0, 0], L({ en: 'origin', mn: 'эх цэг', ja: '原点' }), '#cfd6df', { dx: -50, dy: 12 });

      const s = x * x + y * y + z * z;
      let html = `<div class="ro-h">${L({ en: 'The point', mn: 'Цэг', ja: '点' })}</div>
        P = ${UI.vec([x, y, z], { digits: 1, cell: (r) => 'c' + 'xyz'[r] })}
        <div class="ro-h">${L({ en: 'Its length (distance from origin)', mn: 'Урт (эх цэгээс хүрэх зай)', ja: '長さ（原点からの距離）' })}</div>
        <div class="calc">|P| = √(<span class="x">x</span>² + <span class="y">y</span>² + <span class="z">z</span>²)<br>
        &nbsp;&nbsp;&nbsp;= √(<span class="x">${f1(x)}</span>² + <span class="y">${f1(y)}</span>² + <span class="z">${f1(z)}</span>²)<br>
        &nbsp;&nbsp;&nbsp;= √(${f2(x * x)} + ${f2(y * y)} + ${f2(z * z)})<br>
        &nbsp;&nbsp;&nbsp;= √${f2(s)} = <b>${f2(Math.sqrt(s))}</b></div>`;
      if (tri)
        html += `<div class="ro-h">${L({ en: 'Step by step', mn: 'Алхам алхмаар', ja: 'ステップごとに' })}</div>
        <div class="calc"><span style="color:${C.yellow}">d</span> = √(x² + y²) = √${f2(x * x + y * y)} = <b>${f2(Math.hypot(x, y))}</b><br>
        <span style="color:${C.pink}">|P|</span> = √(d² + z²) = √(${f2(x * x + y * y)} + ${f2(z * z)}) = <b>${f2(Math.sqrt(s))}</b></div>`;
      w.readout.innerHTML = html;
    });
  }

  // ------------------------------------------------------------------ widget: vector arithmetic in 2D
  function vec2d(el) {
    const w = UI.frame(el, { aspect: 1.35, hint: { en: 'drag the arrow tips', mn: 'сумны үзүүрийг чир', ja: '矢印の先端をドラッグ' } });
    const g = w.g;
    let a = [2, 1], b = [1, 2.5], k = 1.5, mode = 'add', unit = false, drag = null;
    UI.seg(w.controls, {
      label: { en: 'Operation', mn: 'Үйлдэл', ja: '演算' },
      options: [
        ['add', { en: 'Add a + b', mn: 'Нэмэх a + b', ja: '足し算 a + b' }],
        ['sub', { en: 'Subtract b − a', mn: 'Хасах b − a', ja: '引き算 b − a' }],
        ['scale', { en: 'Scale k·a', mn: 'Масштаб k·a', ja: 'スカラー倍 k·a' }],
      ],
      value: mode,
      onChange: (v) => {
        mode = v;
        ks.el.style.display = v === 'scale' ? '' : 'none';
      },
    });
    const ks = UI.slider(w.controls, { label: 'k', min: -2, max: 3, step: 0.1, value: k, digits: 1, onInput: (v) => (k = v) });
    ks.el.style.display = 'none';
    UI.toggle(w.controls, { label: { en: 'Show unit circle &amp; normalized <b>â</b>', mn: 'Нэгж тойрог ба нормчилсон <b>â</b>', ja: '単位円と正規化した <b>â</b> を表示' }, onChange: (v) => (unit = v) });

    const S = () => Math.min(g.w, g.h) / 8.5; // pixels per unit
    const O = () => [g.w * 0.36, g.h * 0.66];
    const toPx = (p) => [O()[0] + p[0] * S(), O()[1] - p[1] * S()];
    const toU = (x, y) => [Math.round(((x - O()[0]) / S()) * 10) / 10, Math.round(((O()[1] - y) / S()) * 10) / 10];
    UI.pointer(w.canvas, {
      down(x, y) {
        const pa = toPx(a), pb = toPx(b);
        const da = Math.hypot(pa[0] - x, pa[1] - y), db = Math.hypot(pb[0] - x, pb[1] - y);
        if (mode !== 'scale' && db < 22 && db <= da) drag = 'b';
        else if (da < 22) drag = 'a';
      },
      drag(x, y) {
        if (drag === 'a') a = toU(x, y);
        if (drag === 'b') b = toU(x, y);
      },
      up() {
        drag = null;
      },
    });
    const PA = C.pink, PB = C.cyan, PR = C.yellow;
    APP.anim(el, () => {
      g.begin(C.bg);
      const ctx = g.ctx, s = S(), [ox, oy] = O();
      for (let i = -12; i <= 12; i++) {
        UI.draw.line(ctx, ox + i * s, 0, ox + i * s, g.h, C.grid);
        UI.draw.line(ctx, 0, oy + i * s, g.w, oy + i * s, C.grid);
      }
      UI.draw.line(ctx, 0, oy, g.w, oy, 'rgba(255,79,106,.6)', 1.3);
      UI.draw.line(ctx, ox, 0, ox, g.h, 'rgba(139,220,42,.6)', 1.3);
      UI.draw.text(ctx, 'x', g.w - 12, oy - 10, C.x, { weight: 700 });
      UI.draw.text(ctx, 'y', ox + 8, 12, C.y, { weight: 700 });
      const arr = (p, q, col, wd = 3, dash) => {
        const P = toPx(p), Q = toPx(q);
        if (dash) UI.draw.line(ctx, P[0], P[1], Q[0], Q[1], col, wd, dash);
        else UI.draw.arrow(ctx, P[0], P[1], Q[0], Q[1], col, wd, 12);
      };
      const lab = (p, t, col) => {
        const P = toPx(p);
        UI.draw.text(ctx, t, P[0] + 8, P[1] - 10, col, { size: 13, weight: 700, bg: 'rgba(15,17,20,.75)' });
      };
      const z = [0, 0];
      const add = [a[0] + b[0], a[1] + b[1]], sub = [b[0] - a[0], b[1] - a[1]], sc = [a[0] * k, a[1] * k];
      if (unit) {
        ctx.strokeStyle = 'rgba(255,255,255,.35)';
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(ox, oy, s, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        const l = Math.hypot(...a) || 1;
        arr(z, [a[0] / l, a[1] / l], '#fff', 3);
        lab([a[0] / l, a[1] / l], 'â', '#fff');
      }
      if (mode === 'add') {
        arr(a, add, 'rgba(79,227,227,.45)', 1.5, [5, 5]);
        arr(b, add, 'rgba(255,122,217,.45)', 1.5, [5, 5]);
        arr(z, a, PA);
        arr(z, b, PB);
        arr(a, add, PB, 2);
        arr(z, add, PR, 3.5);
        lab(a, 'a', PA);
        lab(b, 'b', PB);
        lab(add, 'a + b', PR);
      } else if (mode === 'sub') {
        arr(z, a, PA);
        arr(z, b, PB);
        arr(a, b, PR, 3.5);
        arr(z, sub, 'rgba(255,224,102,.5)', 1.5, [5, 5]);
        lab(a, 'a', PA);
        lab(b, 'b', PB);
        lab([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], 'b − a', PR);
      } else {
        arr(z, sc, PR, 5);
        arr(z, a, PA, 2.5);
        lab(a, 'a', PA);
        lab(sc, `${UI.f(k, 1)}·a`, PR);
      }
      [a, mode === 'scale' ? null : b].forEach((p) => {
        if (!p) return;
        const P = toPx(p);
        UI.draw.dot(ctx, P[0], P[1], 7, 'rgba(255,255,255,.12)', 'rgba(255,255,255,.6)');
      });

      const v2 = (p, d = 1) => `(${UI.f(p[0], d)}, ${UI.f(p[1], d)})`;
      let html = `<div class="calc"><span style="color:${PA}">a</span> = ${v2(a)}${mode !== 'scale' ? `<br><span style="color:${PB}">b</span> = ${v2(b)}` : ''}</div>`;
      if (mode === 'add')
        html += `<div class="ro-h">${L({ en: 'Add component by component', mn: 'Бүрэлдэхүүн тус бүрээр нэмнэ', ja: '成分ごとに足す' })}</div>
        <div class="calc">a + b = (${UI.f(a[0], 1)} + ${UI.f(b[0], 1)}, ${UI.f(a[1], 1)} + ${UI.f(b[1], 1)})<br>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;= <b>${v2(add)}</b></div>`;
      if (mode === 'sub')
        html += `<div class="ro-h">${L({ en: 'From the tip of a to the tip of b', mn: 'a-ийн үзүүрээс b-ийн үзүүр хүртэл', ja: 'aの先端からbの先端へ' })}</div>
        <div class="calc">b − a = (${UI.f(b[0], 1)} − ${UI.f(a[0], 1)}, ${UI.f(b[1], 1)} − ${UI.f(a[1], 1)})<br>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;= <b>${v2(sub)}</b><br><span class="lbl">${L({ en: 'its length = distance between the tips', mn: 'урт нь = үзүүрүүдийн хоорондох зай', ja: 'その長さ＝先端どうしの距離' })}:</span> <b>${UI.f(Math.hypot(...sub), 2)}</b></div>`;
      if (mode === 'scale')
        html += `<div class="ro-h">${L({ en: 'Multiply every component by k', mn: 'Бүрэлдэхүүн бүрийг k-гаар үржүүлнэ', ja: 'すべての成分にkをかける' })}</div>
        <div class="calc">${UI.f(k, 1)}·a = (${UI.f(k, 1)}×${UI.f(a[0], 1)}, ${UI.f(k, 1)}×${UI.f(a[1], 1)})<br>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;= <b>${v2(sc, 2)}</b></div>`;
      const la = Math.hypot(...a);
      html += `<div class="ro-h">${L({ en: 'Length and direction of a', mn: 'a-ийн урт ба чиглэл', ja: 'aの長さと向き' })}</div>
        <div class="calc">|a| = √(${UI.f(a[0], 1)}² + ${UI.f(a[1], 1)}²) = <b>${UI.f(la, 2)}</b><br>â = a / |a| = <b>${la ? v2([a[0] / la, a[1] / la], 2) : '—'}</b> <span class="lbl">(${L({ en: 'length 1', mn: 'урт 1', ja: '長さ1' })})</span></div>`;
      w.readout.innerHTML = html;
    });
  }

  // ------------------------------------------------------------------ text
  const body = {
    en: `
<h2>Three numbers to say “where”</h2>
<p>To tell someone where something is in a room, you could say: “2 steps right, 1 step forward, 3 steps up.” 3D coordinates work exactly like that. We pick a starting point called the <strong>origin</strong> and three directions at right angles to each other, called <strong>axes</strong>:</p>
<ul><li><b class="x">X</b>: left ↔ right</li><li><b class="y">Y</b>: back ↔ forward (depth)</li><li><b class="z">Z</b>: down ↔ up</li></ul>
<p>Any position is then three numbers <span class="m">(x, y, z)</span>: how far to go along each axis, starting from the origin. Negative numbers go the opposite way.</p>
<div data-w="point3d"></div>
${box('try', 'en', `<p>Move the sliders one at a time. Each one moves the point along <b>only one axis</b>. The coloured lines show the three separate walks (red along X, then green along Y, then blue along Z) that together reach the point. Then set x = 3, y = 4, z = 0 and read the length: exactly 5, the classic 3‑4‑5 triangle.</p>`)}
<p>Blender uses a <strong>right-handed</strong> system: point your right thumb along X and your index finger along Y, and your middle finger points along Z.</p>

<h2>How far is it? (Pythagoras, twice)</h2>
<p>The distance from the origin to a point is called its <strong>length</strong> or <strong>magnitude</strong>, written <span class="m">|P|</span>. In 2D, the Pythagorean theorem says the long side of a right triangle is <span class="m">√(a² + b²)</span>. In 3D we just use it twice: first across the floor to get <span class="m">d</span>, then from the floor up to the point:</p>
<div class="eq"><i>d</i> = √(<i class="x">x</i>² + <i class="y">y</i>²) &nbsp;&nbsp;→&nbsp;&nbsp; |<i>P</i>| = √(<i>d</i>² + <i class="z">z</i>²) = √(<i class="x">x</i>² + <i class="y">y</i>² + <i class="z">z</i>²)</div>
<p>Turn on <b>Show Pythagoras triangles</b> above to see both triangles. The square root <span class="m">√</span> asks: “which number multiplied by itself gives this?” √25 = 5, because 5 × 5 = 25.</p>

<h2>Points vs. vectors</h2>
<p>The same three numbers can mean two different things:</p>
<ul><li>A <strong>point</strong> is a <em>place</em>: “the corner of the table is at (2, 1, 0.8)”.</li>
<li>A <strong>vector</strong> is a <em>movement</em> or a <em>direction</em>: “go 2 right, 1 forward, 0.8 up”. We draw it as an arrow. A vector has no fixed place; the same arrow can start anywhere.</li></ul>
<p>This difference matters later. When you move an object, its points must change, but directions such as “which way this face is pointing” must not. Chapter 5 shows how matrix math keeps the two apart with a fourth number.</p>

<h2>Vector arithmetic: three moves you need</h2>
<div data-w="vec2d"></div>
<ul>
<li><b>Add</b> <span class="m">a + b</span>: walk along <span class="m">a</span>, then along <span class="m">b</span>. Add each component separately: <span class="m">(a<sub>x</sub>+b<sub>x</sub>, a<sub>y</sub>+b<sub>y</sub>, a<sub>z</sub>+b<sub>z</sub>)</span>. <em>Moving an object means adding the same vector to every one of its points.</em></li>
<li><b>Subtract</b> <span class="m">b − a</span>: the arrow that goes <em>from</em> the tip of a <em>to</em> the tip of b. Remember: <b>from A to B = B − A</b>. This is how we get the direction of an edge from its two vertices.</li>
<li><b>Scale</b> <span class="m">k·a</span>: multiply every component by k. k = 2 doubles the length, k = 0.5 halves it, k = −1 flips it around.</li>
</ul>
<p>One special case is very important. A vector whose length is exactly 1 is called a <strong>unit vector</strong>. You make one by dividing a vector by its own length: <span class="m">â = a / |a|</span>. This is called <strong>normalizing</strong>, and it keeps only the direction. Light directions and surface normals (chapter 7) are always unit vectors.</p>
${box('try', 'en', `<p>Switch to <b>Subtract</b> and drag both tips: <span class="m">b − a</span> always points from a's tip to b's tip. In <b>Scale</b> mode, move k below zero and watch the arrow flip. Turn on the unit circle: however long you make <span class="m">a</span>, <span class="m">â</span> always ends exactly on the circle.</p>`)}
${box('blender', 'en', `<ul>
<li>The coloured <b>navigation gizmo</b> in the top-right corner of the viewport shows the axes: red X, green Y, blue Z. Click a ball to look straight along that axis.</li>
<li>Blender is <b>Z-up</b>: Z is height. Some other programs and game engines use Y-up; exporters convert between the two.</li>
<li>Press <kbd>N</kbd> to open the sidebar. <b>Item ▸ Location</b> is the object's position (x, y, z). By default one unit is one meter.</li>
<li>Moving is vector addition: <kbd>G</kbd> <kbd>X</kbd> <kbd>2</kbd> <kbd>Enter</kbd> adds (2, 0, 0) to the object's location.</li>
<li>The red-and-white <b>3D cursor</b> is just a point. <kbd>Shift</kbd> + <kbd>Right-click</kbd> places it.</li></ul>`)}
${box('key', 'en', `<p>Everything in 3D graphics (shapes, positions, movements, directions, even colours as (r, g, b)) is stored as small groups of numbers and changed with simple arithmetic.</p>`)}`,

    mn: `
<h2>«Хаана» гэдгийг гурван тоогоор хэлэх</h2>
<p>Өрөөн доторх ямар нэг зүйлийн байрлалыг хэлэхдээ «баруун тийш 2 алхам, урагш 1 алхам, дээшээ 3 алхам» гэж хэлж болно. 3D координат яг ийм зарчмаар ажилладаг. Бид <strong>эх цэг</strong> (origin) гэж нэрлэгдэх эхлэх цэг болон хоорондоо тэгш өнцөг үүсгэсэн гурван чиглэл буюу <strong>тэнхлэгүүдийг</strong> (axes) сонгоно:</p>
<ul><li><b class="x">X</b>: зүүн ↔ баруун</li><li><b class="y">Y</b>: хойш ↔ урагш (гүн)</li><li><b class="z">Z</b>: доош ↔ дээш</li></ul>
<p>Ингэснээр аливаа байрлалыг гурван тоо <span class="m">(x, y, z)</span>-оор илэрхийлнэ: эх цэгээс эхлээд тэнхлэг бүрийн дагуу хэр хол явах вэ. Сөрөг тоо эсрэг чиглэл рүү явна.</p>
<div data-w="point3d"></div>
${box('try', 'mn', `<p>Гулсагчуудыг нэг нэгээр нь хөдөлгө. Тус бүр нь цэгийг <b>зөвхөн нэг тэнхлэгийн</b> дагуу хөдөлгөнө. Өнгөт шугамууд нь нийлээд цэгт хүрдэг гурван тусдаа алхалтыг харуулна: эхлээд X-ийн дагуу (улаан), дараа нь Y (ногоон), дараа нь Z (цэнхэр). Дараа нь x = 3, y = 4, z = 0 болгоод уртыг нь хар: яг 5. Алдарт 3‑4‑5 гурвалжин.</p>`)}
<p>Blender <strong>баруун гарын</strong> координатын системийг ашигладаг: баруун гарынхаа эрхий хурууг X, долоовор хурууг Y тийш чиглүүлбэл дунд хуруу тань Z-ийг заана.</p>

<h2>Хэр хол вэ? (Пифагор, хоёр удаа)</h2>
<p>Эх цэгээс цэг хүртэлх зайг түүний <strong>урт</strong> буюу <strong>модуль</strong> гэх ба <span class="m">|P|</span> гэж тэмдэглэнэ. 2D-д Пифагорын теорем ёсоор тэгш өнцөгт гурвалжны урт тал (гипотенуз) нь <span class="m">√(a² + b²)</span>. 3D-д бид үүнийг хоёр удаа ашиглана: эхлээд шалан дээгүүр <span class="m">d</span>-г олоод, дараа нь шалнаас цэг хүртэл дээшээ:</p>
<div class="eq"><i>d</i> = √(<i class="x">x</i>² + <i class="y">y</i>²) &nbsp;&nbsp;→&nbsp;&nbsp; |<i>P</i>| = √(<i>d</i>² + <i class="z">z</i>²) = √(<i class="x">x</i>² + <i class="y">y</i>² + <i class="z">z</i>²)</div>
<p>Дээрх <b>Пифагорын гурвалжнуудыг харуулах</b>-ыг асааж хоёр гурвалжныг хар. Квадрат язгуур <span class="m">√</span> нь «ямар тоог өөрөөр нь үржүүлбэл энэ тоо гарах вэ?» гэсэн асуулт юм. 5 × 5 = 25 учраас √25 = 5.</p>

<h2>Цэг ба вектор</h2>
<p>Ижил гурван тоо хоёр өөр утгатай байж болно:</p>
<ul><li><strong>Цэг</strong> бол <em>байрлал</em>: «ширээний булан (2, 1, 0.8)-д байна».</li>
<li><strong>Вектор</strong> бол <em>хөдөлгөөн</em> буюу <em>чиглэл</em>: «баруун тийш 2, урагш 1, дээш 0.8 яв». Бид үүнийг сумаар зурна. Вектор тогтсон байрлалгүй, нэг сум хаанаас ч эхэлж болно.</li></ul>
<p>Энэ ялгаа дараа нь чухал болно. Объектыг шилжүүлэхэд түүний цэгүүд өөрчлөгдөх ёстой. Харин «энэ талс аль зүг рүү харж байна» гэх мэт чиглэлүүд өөрчлөгдөх ёсгүй. 5-р бүлэгт матрицын тооцоо дөрөв дэх тоог ашиглан эдгээрийг хэрхэн ялгадгийг үзнэ.</p>

<h2>Векторын арифметик: хэрэгтэй гурван үйлдэл</h2>
<div data-w="vec2d"></div>
<ul>
<li><b>Нэмэх</b> <span class="m">a + b</span>: <span class="m">a</span>-гийн дагуу яваад, дараа нь <span class="m">b</span>-гийн дагуу яв. Бүрэлдэхүүн бүрийг тусад нь нэмнэ: <span class="m">(a<sub>x</sub>+b<sub>x</sub>, a<sub>y</sub>+b<sub>y</sub>, a<sub>z</sub>+b<sub>z</sub>)</span>. <em>Объектыг шилжүүлнэ гэдэг нь түүний цэг бүр дээр ижил векторыг нэмэх явдал.</em></li>
<li><b>Хасах</b> <span class="m">b − a</span>: a-гийн үзүүрээс b-гийн үзүүр <em>хүртэл</em> очих сум. Санаж ав: <b>A-аас B хүртэл = B − A</b>. Ирмэгийн чиглэлийг түүний хоёр оройгоос ингэж олдог.</li>
<li><b>Масштаблах</b> <span class="m">k·a</span>: бүрэлдэхүүн бүрийг k-гаар үржүүлнэ. k = 2 бол урт хоёр дахин, k = 0.5 бол хагас, k = −1 бол эсрэг тийш эргэнэ.</li>
</ul>
<p>Нэг онцгой тохиолдол маш чухал. Урт нь яг 1 байх векторыг <strong>нэгж вектор</strong> гэнэ. Векторыг өөрийнх нь уртад хуваавал нэгж вектор гарна: <span class="m">â = a / |a|</span>. Үүнийг <strong>нормчлох</strong> (normalize) гэдэг бөгөөд зөвхөн чиглэл нь үлдэнэ. Гэрлийн чиглэл, гадаргуугийн нормаль (7-р бүлэг) үргэлж нэгж вектор байдаг.</p>
${box('try', 'mn', `<p><b>Хасах</b> горимд шилжээд хоёр үзүүрийг чир: <span class="m">b − a</span> үргэлж a-гийн үзүүрээс b-гийн үзүүр рүү чиглэнэ. <b>Масштаб</b> горимд k-г тэгээс бага болгоод сум эргэхийг хар. Нэгж тойргийг асаа: <span class="m">a</span>-г хичнээн урт болгосон ч <span class="m">â</span> үргэлж яг тойрог дээр төгсөнө.</p>`)}
${box('blender', 'mn', `<ul>
<li>Viewport-ийн баруун дээд буланд байрлах өнгөлөг <b>навигацийн гизмо</b> тэнхлэгүүдийг харуулна: улаан X, ногоон Y, цэнхэр Z. Бөмбөлөг дээр дарвал тэр тэнхлэгийн дагуу шууд харна.</li>
<li>Blender бол <b>Z-дээш</b> систем: Z нь өндөр. Зарим программ болон тоглоомын хөдөлгүүр Y-дээш ашигладаг тул экспортлох үед хооронд нь хөрвүүлнэ.</li>
<li><kbd>N</kbd> дарж хажуугийн самбарыг нээ. <b>Item ▸ Location</b> нь объектын байрлал (x, y, z). Анхдагчаар нэг нэгж = нэг метр.</li>
<li>Шилжүүлэх нь векторын нэмэх юм: <kbd>G</kbd> <kbd>X</kbd> <kbd>2</kbd> <kbd>Enter</kbd> нь объектын байрлал дээр (2, 0, 0) нэмнэ.</li>
<li>Улаан цагаан <b>3D курсор</b> бол зүгээр л нэг цэг. <kbd>Shift</kbd> + <kbd>баруун товш</kbd>-оор байрлуулна.</li></ul>`)}
${box('key', 'mn', `<p>3D графикийн бүх зүйл (хэлбэр, байрлал, хөдөлгөөн, чиглэл, бүр (r, g, b) өнгө хүртэл) жижиг бүлэг тоонуудаар хадгалагдаж, энгийн арифметикээр өөрчлөгддөг.</p>`)}`,

    ja: `
<h2>「どこ」を3つの数で言う</h2>
<p>部屋の中で物の位置を伝えるとき、「右に2歩、前に1歩、上に3歩」と言えますね。3D座標はまさにそれです。基準になる点＝<strong>原点</strong>と、互いに直角な3つの方向＝<strong>軸</strong>を決めます：</p>
<ul><li><b class="x">X</b>：左 ↔ 右</li><li><b class="y">Y</b>：後ろ ↔ 前（奥行き）</li><li><b class="z">Z</b>：下 ↔ 上</li></ul>
<p>すると、どんな位置も3つの数 <span class="m">(x, y, z)</span> で表せます。原点から各軸に沿ってどれだけ進むか、です。マイナスの数は逆方向に進みます。</p>
<div data-w="point3d"></div>
${box('try', 'ja', `<p>スライダーを1つずつ動かしてみよう。どれも点を<b>1つの軸に沿ってだけ</b>動かします。色つきの線は、合わさって点にたどり着く3つの別々の「歩み」です（赤＝Xに沿って、緑＝Y、青＝Z）。次に x = 3、y = 4、z = 0 にして長さを見てください。ちょうど5、有名な3:4:5の三角形です。</p>`)}
<p>Blenderは<strong>右手系</strong>です。右手の親指をX、人差し指をYに向けると、中指がZを指します。</p>

<h2>どれくらい遠い？（ピタゴラスを2回）</h2>
<p>原点から点までの距離を、その点の<strong>長さ</strong>（<strong>大きさ</strong>）と呼び、<span class="m">|P|</span> と書きます。2Dでは三平方の定理（ピタゴラスの定理）により、直角三角形の斜辺は <span class="m">√(a² + b²)</span> です。3Dではこれを2回使うだけ。まず床の上を斜めに進んで <span class="m">d</span> を求め、次に床から点まで上へ：</p>
<div class="eq"><i>d</i> = √(<i class="x">x</i>² + <i class="y">y</i>²) &nbsp;&nbsp;→&nbsp;&nbsp; |<i>P</i>| = √(<i>d</i>² + <i class="z">z</i>²) = √(<i class="x">x</i>² + <i class="y">y</i>² + <i class="z">z</i>²)</div>
<p>上の<b>ピタゴラスの三角形を表示</b>をオンにすると、2つの三角形が見えます。平方根 <span class="m">√</span> は「何を2回かけるとこの数になる？」という意味です。5 × 5 = 25 なので √25 = 5。</p>

<h2>点とベクトル</h2>
<p>同じ3つの数でも、2つの違う意味を持てます：</p>
<ul><li><strong>点</strong>は<em>場所</em>です。「机の角は (2, 1, 0.8) にある」。</li>
<li><strong>ベクトル</strong>は<em>移動</em>や<em>向き</em>です。「右に2、前に1、上に0.8進め」。矢印で描きます。ベクトルには決まった場所がなく、同じ矢印をどこから始めてもかまいません。</li></ul>
<p>この違いは後で重要になります。物体を移動すると点は変わるべきですが、「この面がどちらを向いているか」のような向きは変わってはいけません。第5章で、行列の計算が4つ目の数を使ってこの2つを区別するしくみを見ます。</p>

<h2>ベクトルの計算：必要なのは3つだけ</h2>
<div data-w="vec2d"></div>
<ul>
<li><b>足し算</b> <span class="m">a + b</span>：<span class="m">a</span> に沿って進み、続けて <span class="m">b</span> に沿って進む。成分ごとに足します：<span class="m">(a<sub>x</sub>+b<sub>x</sub>, a<sub>y</sub>+b<sub>y</sub>, a<sub>z</sub>+b<sub>z</sub>)</span>。<em>物体を移動するとは、そのすべての点に同じベクトルを足すことです。</em></li>
<li><b>引き算</b> <span class="m">b − a</span>：aの先端<em>から</em>bの先端<em>へ</em>向かう矢印。覚え方：<b>AからBへ＝B − A</b>。2つの頂点から辺の向きを求めるときに使います。</li>
<li><b>スカラー倍</b> <span class="m">k·a</span>：すべての成分にkをかける。k = 2で長さ2倍、k = 0.5で半分、k = −1で向きが反転します。</li>
</ul>
<p>特に大事なのが、長さがちょうど1のベクトルで、<strong>単位ベクトル</strong>と呼びます。ベクトルを自分の長さで割れば作れます：<span class="m">â = a / |a|</span>。これを<strong>正規化</strong>（ノーマライズ）といい、向きだけが残ります。光の向きや面の法線（第7章）は、いつも単位ベクトルです。</p>
${box('try', 'ja', `<p><b>引き算</b>に切り替えて、両方の先端をドラッグしてみよう。<span class="m">b − a</span> はいつもaの先端からbの先端を指します。<b>スカラー倍</b>ではkを0より小さくして、矢印が反転するのを見てください。単位円をオンにすると、<span class="m">a</span> をどれだけ長くしても <span class="m">â</span> はぴったり円の上で止まります。</p>`)}
${box('blender', 'ja', `<ul>
<li>ビューポート右上のカラフルな<b>ナビゲーションギズモ</b>が軸を表しています：赤がX、緑がY、青がZ。玉をクリックすると、その軸の方向からまっすぐ見られます。</li>
<li>Blenderは<b>Zアップ</b>（Zが高さ）です。Yアップのソフトやゲームエンジンもあり、エクスポート時に変換されます。</li>
<li><kbd>N</kbd>でサイドバーを開くと、<b>Item ▸ Location</b> がオブジェクトの位置 (x, y, z) です。初期設定では1単位＝1メートル。</li>
<li>移動はベクトルの足し算です：<kbd>G</kbd> <kbd>X</kbd> <kbd>2</kbd> <kbd>Enter</kbd> で位置に (2, 0, 0) が足されます。</li>
<li>赤白の<b>3Dカーソル</b>はただの「点」です。<kbd>Shift</kbd> + <kbd>右クリック</kbd>で置けます。</li></ul>`)}
${box('key', 'ja', `<p>3Dグラフィックスのすべて（形、位置、移動、向き、そして (r, g, b) で表す色まで）は、小さな数の組として保存され、簡単な計算で変えられます。</p>`)}`,
  };

  APP.chapter({
    id: 'coordinates',
    num: 1,
    part: 1,
    title: { en: 'Coordinates & vectors', mn: 'Координат ба вектор', ja: '座標とベクトル' },
    lead: {
      en: 'Three numbers say where something is. Arrows say where to go.',
      mn: 'Гурван тоо юм хаана байгааг хэлнэ. Сум хаашаа явахыг хэлнэ.',
      ja: '3つの数で「どこ」を、矢印で「どちらへ」を表す。',
    },
    blurb: {
      en: 'Axes, points, vectors, length, normalizing.',
      mn: 'Тэнхлэг, цэг, вектор, урт, нормчлол.',
      ja: '軸・点・ベクトル・長さ・正規化。',
    },
    body,
    widgets: { point3d, vec2d },
  });
})();
