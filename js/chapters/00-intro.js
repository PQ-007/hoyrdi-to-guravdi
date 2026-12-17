(function () {
  const { UI, L, box } = APP;
  const C = UI.C;

  // ------------------------------------------------------------------ widgets
  function hero(el) {
    const w = UI.frame(el, {
      aspect: 1.35,
      hint: { en: 'drag to orbit the camera', mn: 'чирж камерыг тойруулна', ja: 'ドラッグで視点を回転' },
    });
    const view = new View3D(w.canvas, { g: w.g, dist: 6.5, yaw: -0.6, pitch: 0.45 });
    const cube = Mesh.cube(1);
    let spin = false, angle = 0, hover = -1, showNums = true;

    UI.toggle(w.controls, {
      label: { en: 'Spin the cube (the <b>object</b> moves)', mn: 'Кубыг эргүүлэх (<b>объект</b> хөдөлнө)', ja: '立方体を回転（<b>物体</b>が動く）' },
      onChange: (v) => (spin = v),
    });
    UI.toggle(w.controls, {
      label: { en: 'Show screen position of the selected corner', mn: 'Сонгосон оройн дэлгэц дээрх байрлалыг харуулах', ja: '選んだ角の画面上の位置を表示' },
      value: true,
      onChange: (v) => (showNums = v),
    });

    // vertex table (built once, numbers updated every frame)
    const head = {
      en: ['#', '3D position (x, y, z)', '→ screen (px)'],
      mn: ['#', '3D байрлал (x, y, z)', '→ дэлгэц (px)'],
      ja: ['#', '3D座標 (x, y, z)', '→ 画面 (px)'],
    };
    const hh = L(head);
    w.readout.innerHTML = `<div class="ro-h">${L({ en: '8 corners = the whole cube', mn: '8 орой = бүтэн куб', ja: '8つの角＝立方体のすべて' })}</div>
      <table class="vtable"><thead><tr><th>${hh[0]}</th><th>${hh[1]}</th><th>${hh[2]}</th></tr></thead><tbody></tbody></table>
      <p style="font-size:12.5px;color:var(--dim);margin:8px 0 0">${L({
        en: 'Hover a row or a corner. The screen origin (0, 0) is the top-left corner of the picture.',
        mn: 'Мөр эсвэл орой дээр хулганаа аваач. Дэлгэцийн эх (0, 0) нь зургийн зүүн дээд булан.',
        ja: '行や角にマウスを重ねてみよう。画面の原点 (0, 0) は画像の左上です。',
      })}</p>`;
    const tbody = w.readout.querySelector('tbody');
    const rows = cube.v.map((_, i) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td>${i}</td><td class="p3"></td><td class="p2"></td>`;
      tr.addEventListener('mouseenter', () => (hover = i));
      tr.addEventListener('mouseleave', () => (hover = -1));
      tbody.append(tr);
      return { tr, p3: tr.children[1], p2: tr.children[2] };
    });

    let screen = [];
    w.canvas.addEventListener('pointermove', (e) => {
      if (view.dragging) return;
      const r = w.canvas.getBoundingClientRect();
      const mx = e.clientX - r.left, my = e.clientY - r.top;
      let best = -1, bd = 18;
      screen.forEach((s, i) => {
        if (!s) return;
        const d = Math.hypot(s.x - mx, s.y - my);
        if (d < bd) (bd = d), (best = i);
      });
      hover = best;
    });

    APP.anim(el, (t, dt) => {
      if (spin) angle += dt * 0.7;
      view.update(dt);
      const ctx = view.begin();
      view.grid(4);
      const M = M4.rotZ(angle);
      const r = view.mesh(cube, { M, color: '#7d8a99', alpha: 0.55, wireColor: '#e6e9ee', wireWidth: 1.4, cull: false });
      view.axes(1.8);
      screen = r.sv;
      const sel = hover >= 0 ? hover : 6;
      r.wv.forEach((p, i) => {
        const s = r.sv[i];
        if (!s) return;
        UI.draw.dot(ctx, s.x, s.y, i === sel ? 7 : 4.5, i === sel ? C.sel : '#fff', '#000');
        UI.draw.text(ctx, String(i), s.x + 9, s.y - 9, i === sel ? C.sel : '#cfd6df', { size: 12, weight: 700 });
        const row = rows[i];
        row.p3.textContent = `(${UI.f(p[0], 2)}, ${UI.f(p[1], 2)}, ${UI.f(p[2], 2)})`;
        row.p2.textContent = `(${Math.round(s.x)}, ${Math.round(s.y)})`;
        row.tr.classList.toggle('on', i === sel);
      });
      if (showNums && r.sv[sel]) {
        const s = r.sv[sel];
        UI.draw.line(ctx, 0, s.y, s.x, s.y, C.sel, 1, [4, 4]);
        UI.draw.line(ctx, s.x, 0, s.x, s.y, C.sel, 1, [4, 4]);
        UI.draw.text(ctx, `x = ${Math.round(s.x)} px`, s.x + 4, 12, C.sel, { size: 12, bg: 'rgba(15,17,20,.8)' });
        UI.draw.text(ctx, `y = ${Math.round(s.y)} px`, 6, s.y - 12, C.sel, { size: 12, bg: 'rgba(15,17,20,.8)' });
      }
    });
  }

  function roadmap(el) {
    el.classList.add('cards');
    el.style.background = 'none';
    el.style.border = '0';
    APP.chapters.forEach((ch) => {
      if (ch.id === 'intro') return;
      const a = UI.h('a', { class: 'card', href: '#' + ch.id });
      a.innerHTML = `<b>${ch.num != null ? ch.num + '. ' : ''}${L(ch.title)}</b><small>${L(ch.blurb || '')}</small>`;
      el.append(a);
    });
  }

  // ------------------------------------------------------------------ text
  const body = {
    en: `
<p>Your screen is a flat grid of tiny coloured squares called <strong>pixels</strong>. It has no depth at all. Yet Blender, games and animated films show convincing 3D worlds on it. How?</p>
${box('key', 'en', `<p>A 3D object is stored as a list of <strong>points</strong>, each with three numbers <span class="m">(x, y, z)</span>. For every point the computer calculates: <em>“If a camera looked at this point, where on the flat screen would it appear?”</em> Then it connects the points and colours the pixels between them. Do that 60 times per second and you get a 3D world you can move around in.</p>`, 'The whole trick in one sentence')}
<p>That calculation is only multiplication, addition and a little trigonometry. This guide explains every step with demos you can touch. Start here:</p>
<div data-w="hero"></div>
${box('try', 'en', `<p>Drag the picture to orbit around the cube and watch the table. The 3D numbers <b>don't change at all</b>; only the 2D screen numbers do. The cube didn't move. <em>You</em> (the camera) did.</p><p>Now turn on <b>Spin the cube</b>. This time the 3D numbers change too, because the object itself is moving. This difference between moving the <strong>object</strong> and moving the <strong>camera</strong> comes back in chapters 5 and 6.</p>`)}
<h2>The journey: from numbers to an image</h2>
<p>Every 3D program, from Blender to a video game, follows the same chain of steps. We'll go through it one step at a time:</p>
<div class="eq" style="font-family:var(--sans);font-size:1.02em">points (x, y, z) → move · rotate · scale → camera → projection → pixels → colour &amp; light → image</div>
<div data-w="roadmap"></div>
<h2>How to read this guide</h2>
<ul>
<li><b>Theory first, then touch it.</b> Every idea has a live demo. The green <b>Try it</b> boxes tell you what to look for.</li>
<li><b>Real numbers, not only formulas.</b> Next to each demo, the actual calculation updates live as you drag.</li>
<li><b>Orange “In Blender” boxes</b> connect the math to Blender's buttons, panels and shortcuts. Interface labels are kept in English, as in Blender's default UI.</li>
<li><b>Math you need:</b> only + − × ÷. Square roots, sine and cosine are explained when they first appear.</li>
</ul>
<p>In most demos you can drag the 3D view to orbit. After you click a view once, the mouse wheel zooms, just like Blender's viewport.</p>`,

    mn: `
<p>Таны дэлгэц бол <strong>пиксел</strong> гэж нэрлэгддэг жижигхэн өнгөт дөрвөлжингүүдээс бүрдсэн хавтгай тор. Түүнд гүн гэж огт байхгүй. Гэсэн хэдий ч Blender, тоглоом, хүүхэлдэйн кинонууд дээр нь жинхэнэ мэт 3D ертөнц харагддаг. Яаж?</p>
${box('key', 'mn', `<p>3D объект нь тус бүр гурван тоотой <span class="m">(x, y, z)</span> <strong>цэгүүдийн</strong> жагсаалт хэлбэрээр хадгалагддаг. Компьютер цэг бүрийн хувьд <em>«Камер энэ цэг рүү харвал хавтгай дэлгэцийн хаана харагдах вэ?»</em> гэдгийг тооцоолно. Дараа нь цэгүүдийг холбож, хоорондох пикселүүдийг будна. Үүнийг секундэд 60 удаа давтвал дотор нь чөлөөтэй хөдөлж болох 3D ертөнц бий болно.</p>`, 'Бүх нууц нэг өгүүлбэрт')}
<p>Энэ тооцоолол нь зөвхөн үржих, нэмэх, бага зэрэг тригонометр юм. Энэ гарын авлага алхам бүрийг гараараа оролдож болох жишээгээр тайлбарлана. Эндээс эхэлье:</p>
<div data-w="hero"></div>
${box('try', 'mn', `<p>Зургийг чирж кубыг тойрон эргээд хүснэгтийг ажигла. 3D тоонууд <b>огт өөрчлөгдөхгүй</b>, зөвхөн 2D дэлгэцийн тоонууд өөрчлөгдөнө. Куб хөдлөөгүй, <em>та</em> (камер) хөдөлсөн.</p><p>Одоо <b>Кубыг эргүүлэх</b>-ийг асаа. Энэ удаа 3D тоонууд ч өөрчлөгдөнө, учир нь объект өөрөө хөдөлж байна. <strong>Объектыг</strong> хөдөлгөх, <strong>камерыг</strong> хөдөлгөх хоёрын ялгаа 5, 6-р бүлэгт дахин гарч ирнэ.</p>`)}
<h2>Аялал: тооноос зураг хүртэл</h2>
<p>Blender-ээс эхлээд видео тоглоом хүртэл бүх 3D программ ижил дарааллын алхмуудыг дагадаг. Бид нэг нэгээр нь үзнэ:</p>
<div class="eq" style="font-family:var(--sans);font-size:1.02em">цэгүүд (x, y, z) → шилжүүлэх · эргүүлэх · масштаблах → камер → проекц → пиксел → өнгө ба гэрэл → зураг</div>
<div data-w="roadmap"></div>
<h2>Энэ гарын авлагыг хэрхэн унших вэ</h2>
<ul>
<li><b>Эхлээд онол, дараа нь оролдоод үз.</b> Санаа бүрт амьд жишээ бий. Ногоон <b>Оролдоод үз</b> хайрцаг юуг ажиглахыг хэлж өгнө.</li>
<li><b>Зөвхөн томьёо биш, бодит тоо.</b> Жишээ бүрийн хажууд жинхэнэ тооцоолол таныг чирэх тусам шууд шинэчлэгдэнэ.</li>
<li><b>Улбар шар «Blender дээр» хайрцаг</b> математикийг Blender-ийн товч, самбар, товчлолтой холбоно. Интерфейсийн нэрсийг Blender-ийн үндсэн интерфейс шиг англиар нь үлдээсэн.</li>
<li><b>Шаардлагатай математик:</b> зөвхөн + − × ÷. Квадрат язгуур, синус, косинусыг анх гарч ирэхэд нь тайлбарлана.</li>
</ul>
<p>Ихэнх жишээн дээр 3D харагдацыг чирж эргүүлж болно. Харагдац дээр нэг товшсоны дараа хулганы дугуйгаар томруулж, жижигрүүлнэ. Яг Blender-ийн viewport шиг.</p>`,

    ja: `
<p>あなたの画面は、<strong>ピクセル</strong>と呼ばれる小さな色の四角が並んだ、平らな格子です。奥行きはまったくありません。それなのにBlenderやゲーム、アニメ映画は、そこに本物らしい3Dの世界を映し出します。どうやって？</p>
${box('key', 'ja', `<p>3Dの物体は、それぞれ3つの数 <span class="m">(x, y, z)</span> を持つ<strong>点</strong>のリストとして保存されています。コンピュータは点ごとに<em>「カメラからこの点を見たら、平らな画面のどこに映るか？」</em>を計算します。そして点どうしをつなぎ、そのあいだのピクセルに色を塗ります。これを1秒間に60回くり返せば、自由に動き回れる3Dの世界のできあがりです。</p>`, '仕掛けを一文で言うと')}
<p>この計算に使うのは、かけ算と足し算、それに少しの三角関数だけです。このガイドでは、すべてのステップを実際にさわれるデモで説明します。まずはここから：</p>
<div data-w="hero"></div>
${box('try', 'ja', `<p>画像をドラッグして立方体のまわりを回り、表を見てください。3Dの数値は<b>まったく変わらず</b>、変わるのは2Dの画面座標だけです。立方体は動いていません。動いたのは<em>あなた</em>（カメラ）です。</p><p>次に<b>立方体を回転</b>をオンにしてみましょう。今度は3Dの数値も変わります。物体そのものが動いているからです。<strong>物体</strong>を動かすことと<strong>カメラ</strong>を動かすことの違いは、第5章と第6章でまた出てきます。</p>`)}
<h2>旅の全体像：数値から画像へ</h2>
<p>Blenderからテレビゲームまで、どんな3Dソフトも同じ流れで画像を作ります。ひとつずつ見ていきましょう：</p>
<div class="eq" style="font-family:var(--sans);font-size:1.02em">点 (x, y, z) → 移動・回転・拡大縮小 → カメラ → 投影 → ピクセル → 色と光 → 画像</div>
<div data-w="roadmap"></div>
<h2>このガイドの読み方</h2>
<ul>
<li><b>まず理論、それからさわる。</b>どのアイデアにもライブデモがあります。緑の<b>やってみよう</b>ボックスが、どこに注目すればよいかを教えてくれます。</li>
<li><b>式だけでなく、実際の数値。</b>デモの横では、ドラッグに合わせて本物の計算がリアルタイムで更新されます。</li>
<li><b>オレンジの「Blenderでは」ボックス</b>は、数学をBlenderのボタン・パネル・ショートカットと結びつけます。UIの名前は、Blenderの標準UIと同じ英語表記にしています。</li>
<li><b>必要な数学：</b>四則演算だけ。平方根やサイン・コサインは、初めて出てきたときに説明します。</li>
</ul>
<p>ほとんどのデモでは、3Dビューをドラッグして視点を回せます。ビューを一度クリックすると、Blenderのビューポートと同じようにマウスホイールでズームできます。</p>`,
  };

  APP.chapter({
    id: 'intro',
    num: 0,
    part: 1,
    title: { en: 'How can a flat screen show 3D?', mn: 'Хавтгай дэлгэц 3D-г яаж харуулдаг вэ?', ja: '平らな画面はどうやって3Dを映すのか' },
    lead: {
      en: 'From a list of numbers to a picture: the idea behind every 3D program.',
      mn: 'Тооны жагсаалтаас зураг хүртэл: бүх 3D программын цаад санаа.',
      ja: '数値のリストから一枚の絵へ。あらゆる3Dソフトの根っこにある考え方。',
    },
    body,
    widgets: { hero, roadmap },
  });
})();
