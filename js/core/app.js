// app.js — language switching, chapter router, animation loop and small UI helpers.
(function () {
  const APP = (window.APP = {});
  APP.LANGS = [
    ['en', 'English', 'English'],
    ['mn', 'Монгол', 'Монгол хэл'],
    ['ja', '日本', '日本語'],
  ];
  APP.lang = (() => { try { return localStorage.getItem('h3-lang'); } catch (e) { return null; } })() || 'en';
  if (!APP.LANGS.some((l) => l[0] === APP.lang)) APP.lang = 'en';

  // L({en, mn, ja}) → the string for the current language
  // Text in chapters writes cross-references as {{#chapterId}}; it becomes that chapter's number here,
  // so chapters can be inserted or moved without rewriting every "chapter 12" by hand.
  const refs = (s) => (s.includes('{{#') ? s.replace(/\{\{#([a-z0-9]+)\}\}/g, (m, id) => {
    const c = APP.chapters.find((c) => c.id === id);
    return c && c.num != null ? String(c.num) : '?';
  }) : s);
  APP.L = (o) => refs(o == null ? '' : typeof o === 'string' || typeof o === 'number' ? String(o) : o[APP.lang] ?? o.en);
  const L = APP.L;

  APP.PARTS = {
    1: { en: 'Part I · From 3D points to 2D pixels', mn: 'I хэсэг · 3D цэгээс 2D пиксел хүртэл', ja: '第1部・3Dの点から2Dのピクセルへ' },
    2: { en: 'Part II · How 3D software works', mn: 'II хэсэг · 3D программ хэрхэн ажилладаг вэ', ja: '第2部・3Dソフトのしくみ' },
    3: { en: 'Part III · Deeper into Blender', mn: 'III хэсэг · Blender-ийг гүнзгийрүүлэх', ja: '第3部・Blenderをもっと深く' },
    4: { en: 'Part IV · Blender, further', mn: 'IV хэсэг · Blender-ийг цааш нь', ja: '第4部・Blenderをさらに先へ' },
    5: { en: 'Reference', mn: 'Лавлах', ja: 'リファレンス' },
  };

  APP.chapters = [];
  // Chapters are numbered in the order their scripts load (index.html); a chapter with num: null (the glossary) has none.
  APP.chapter = (def) => {
    if (def.num !== null) def.num = APP.chapters.filter((c) => c.num != null).length;
    APP.chapters.push(def);
  };

  // Callout boxes used inside chapter text: box('try', 'ja', '<p>...</p>')
  const BOXT = {
    key: { en: 'Key idea', mn: 'Гол санаа', ja: 'ポイント' },
    try: { en: 'Try it', mn: 'Оролдоод үз', ja: 'やってみよう' },
    blender: { en: 'In Blender', mn: 'Blender дээр', ja: 'Blenderでは' },
    deep: { en: 'Going deeper', mn: 'Гүнзгийрүүлж үзье', ja: 'もっと深く' },
  };
  APP.box = (type, lang, html, title) =>
    `<div class="box ${type}"><div class="box-t">${title || BOXT[type][lang]}</div>${html}</div>`;

  // ---------------------------------------------------------------- animation loop
  // Each widget registers a draw function; it only runs while its element is on screen.
  const anims = new Set();
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) for (const a of anims) if (a.el === e.target) a.visible = e.isIntersecting;
    },
    { rootMargin: '100px' }
  );
  APP.anim = (el, fn) => {
    const a = { el, fn, visible: true };
    anims.add(a);
    io.observe(el);
    return a;
  };
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    for (const a of anims) {
      if (!a.visible) continue;
      try {
        a.fn(now / 1000, dt);
      } catch (err) {
        console.error(err);
        anims.delete(a);
      }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // ---------------------------------------------------------------- UI helpers
  const UI = (APP.UI = {});

  UI.h = (tag, attrs = {}, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === 'class') el.className = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v);
    }
    for (const kid of kids.flat()) if (kid != null) el.append(kid.nodeType ? kid : document.createTextNode(kid));
    return el;
  };
  const h = UI.h;

  // format a number nicely (no "-0.00")
  UI.f = (n, d = 2) => {
    if (!isFinite(n)) return n > 0 ? '∞' : n < 0 ? '−∞' : '—';
    let s = n.toFixed(d);
    if (/^-0\.?0*$/.test(s)) s = s.slice(1);
    return s.replace('-', '−');
  };
  // signed version (+1.00 / −1.00)
  UI.fs = (n, d = 2) => (n >= 0 ? '+' : '') + UI.f(n, d);

  // A canvas that keeps itself sharp on HiDPI screens and resizes with the page.
  // Draw in CSS pixels: g.w, g.h. aspect = width / height.
  UI.canvas = (canvas, aspect = 1.6) => {
    const g = { canvas, ctx: canvas.getContext('2d'), w: 300, h: 200, dpr: 1, aspect };
    const fit = () => {
      if (!canvas.parentElement) return;
      const w = canvas.parentElement.clientWidth || 300;
      const hh = Math.round(w / g.aspect);
      g.dpr = Math.min(window.devicePixelRatio || 1, 2);
      g.w = w;
      g.h = hh;
      canvas.style.width = w + 'px';
      canvas.style.height = hh + 'px';
      canvas.width = Math.round(w * g.dpr);
      canvas.height = Math.round(hh * g.dpr);
      g.ctx.setTransform(g.dpr, 0, 0, g.dpr, 0, 0);
      g.onresize && g.onresize();
    };
    g.fit = fit;
    const ro = new ResizeObserver(() => {
      if (!canvas.parentElement) return ro.disconnect();
      if (Math.abs((canvas.parentElement.clientWidth || 0) - g.w) > 1) fit();
    });
    ro.observe(canvas.parentElement);
    fit();
    // prepare a frame: clear and reset transform
    g.begin = (bg) => {
      g.ctx.setTransform(g.dpr, 0, 0, g.dpr, 0, 0);
      if (bg) {
        g.ctx.fillStyle = bg;
        g.ctx.fillRect(0, 0, g.w, g.h);
      } else g.ctx.clearRect(0, 0, g.w, g.h);
    };
    return g;
  };

  // Standard widget layout: a stage (canvas) + a side panel (controls and live math).
  // opts: { aspect, side: true|false, tall }
  UI.frame = (el, opts = {}) => {
    el.classList.add('wf');
    if (opts.side === false) el.classList.add('wf-stack');
    const stage = h('div', { class: 'wf-stage' });
    const canvas = h('canvas');
    stage.append(canvas);
    const hint = h('div', { class: 'wf-hint' });
    if (opts.hint) {
      hint.textContent = L(opts.hint);
      stage.append(hint);
    }
    const panel = h('div', { class: 'wf-panel' });
    const controls = h('div', { class: 'wf-controls' });
    const readout = h('div', { class: 'wf-readout' });
    panel.append(controls, readout);
    if (opts.title) el.append(h('div', { class: 'wf-title' }, L(opts.title)));
    const body = h('div', { class: 'wf-body' }, stage, panel);
    el.append(body);
    const g = UI.canvas(canvas, opts.aspect || 1.4);
    return { el, stage, canvas, panel, controls, readout, g, hint };
  };

  // Slider with a label and live value
  UI.slider = (parent, o) => {
    const digits = o.digits ?? 2;
    const row = h('label', { class: 'ui-slider' + (o.cls ? ' ' + o.cls : '') });
    const name = h('span', { class: 'ui-name', html: L(o.label) });
    const val = h('span', { class: 'ui-val' });
    const input = h('input', { type: 'range', min: o.min, max: o.max, step: o.step ?? 0.01 });
    input.value = o.value;
    if (o.color) row.style.setProperty('--c', o.color);
    const show = () => (val.textContent = (o.format ? o.format(+input.value) : UI.f(+input.value, digits)) + (o.unit || ''));
    input.addEventListener('input', () => {
      show();
      o.onInput && o.onInput(+input.value);
    });
    show();
    row.append(h('span', { class: 'ui-top' }, name, val), input);
    parent.append(row);
    return {
      el: row,
      input,
      get value() {
        return +input.value;
      },
      set(v, fire = false) {
        input.value = v;
        show();
        if (fire && o.onInput) o.onInput(+input.value);
      },
    };
  };

  // Segmented buttons: options = [[value, label], ...]
  UI.seg = (parent, o) => {
    const wrap = h('div', { class: 'ui-seg-wrap' });
    if (o.label) wrap.append(h('div', { class: 'ui-name', html: L(o.label) }));
    const seg = h('div', { class: 'ui-seg' });
    let value = o.value;
    const btns = o.options.map(([v, lab]) => {
      const b = h('button', { type: 'button', html: L(lab) });
      b.addEventListener('click', () => {
        api.set(v, true);
      });
      seg.append(b);
      return [v, b];
    });
    const api = {
      el: wrap,
      get value() {
        return value;
      },
      set(v, fire = false) {
        value = v;
        btns.forEach(([bv, b]) => b.classList.toggle('on', bv === v));
        if (fire && o.onChange) o.onChange(v);
      },
    };
    api.set(value);
    wrap.append(seg);
    parent.append(wrap);
    return api;
  };

  UI.toggle = (parent, o) => {
    const row = h('label', { class: 'ui-toggle' });
    const input = h('input', { type: 'checkbox' });
    input.checked = !!o.value;
    input.addEventListener('change', () => o.onChange && o.onChange(input.checked));
    row.append(input, h('span', { html: L(o.label) }));
    parent.append(row);
    return {
      el: row,
      get value() {
        return input.checked;
      },
      set(v) {
        input.checked = v;
      },
    };
  };

  UI.button = (parent, label, onClick, cls = '') => {
    const b = h('button', { type: 'button', class: 'ui-btn ' + cls, html: L(label) });
    b.addEventListener('click', onClick);
    parent.append(b);
    return b;
  };

  UI.row = (parent, cls = '') => {
    const r = h('div', { class: 'ui-row ' + cls });
    parent.append(r);
    return r;
  };

  // Matrix / vector as HTML. rows: 2D array. o.cell(r,c) → css class, o.digits
  UI.mat = (rows, o = {}) => {
    const d = o.digits ?? 2;
    let s = `<span class="mat${o.cls ? ' ' + o.cls : ''}"><table>`;
    rows.forEach((row, r) => {
      s += '<tr>';
      row.forEach((v, c) => {
        const cls = o.cell ? o.cell(r, c) || '' : '';
        const txt = typeof v === 'number' ? UI.f(v, d) : v;
        s += `<td class="${cls}">${txt}</td>`;
      });
      s += '</tr>';
    });
    return s + '</table></span>';
  };
  UI.vec = (arr, o = {}) => UI.mat(arr.map((x) => [x]), o);

  // Colours shared by every widget (match Blender's axis colours)
  UI.C = {
    x: '#ff4f6a',
    y: '#8bdc2a',
    z: '#3d9bff',
    accent: '#ffa64d',
    text: '#e8e8e8',
    dim: '#8a8f98',
    grid: 'rgba(255,255,255,0.07)',
    grid2: 'rgba(255,255,255,0.14)',
    bg: '#16181c',
    panel: '#1f2228',
    sel: '#ffb347',
    face: '#9aa3ad',
    pink: '#ff7ad9',
    cyan: '#4fe3e3',
    yellow: '#ffe066',
  };

  // Common 2D drawing helpers
  UI.draw = {
    arrow(ctx, x1, y1, x2, y2, color, width = 2, head = 9) {
      const a = Math.atan2(y2 - y1, x2 - x1);
      const len = Math.hypot(x2 - x1, y2 - y1);
      const hd = Math.min(head, len * 0.5);
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2 - Math.cos(a) * hd * 0.7, y2 - Math.sin(a) * hd * 0.7);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - Math.cos(a - 0.42) * hd, y2 - Math.sin(a - 0.42) * hd);
      ctx.lineTo(x2 - Math.cos(a + 0.42) * hd, y2 - Math.sin(a + 0.42) * hd);
      ctx.closePath();
      ctx.fill();
    },
    line(ctx, x1, y1, x2, y2, color, width = 1, dash) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.setLineDash(dash || []);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.setLineDash([]);
    },
    dot(ctx, x, y, r, fill, stroke) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    },
    text(ctx, s, x, y, color = '#e8e8e8', o = {}) {
      ctx.font = `${o.weight || 500} ${o.size || 12}px Geist, system-ui, "Noto Sans", "Noto Sans JP", sans-serif`;
      ctx.textAlign = o.align || 'left';
      ctx.textBaseline = o.base || 'middle';
      if (o.bg) {
        const m = ctx.measureText(s);
        const pw = 3, ph = (o.size || 12) * 0.62 + 2;
        let bx = x - pw;
        if (ctx.textAlign === 'center') bx = x - m.width / 2 - pw;
        if (ctx.textAlign === 'right') bx = x - m.width - pw;
        ctx.fillStyle = o.bg;
        ctx.fillRect(bx, y - ph, m.width + pw * 2, ph * 2);
      }
      ctx.fillStyle = color;
      ctx.fillText(s, x, y);
    },
  };

  // pointer helper: gives CSS-pixel coordinates relative to the canvas
  UI.pointer = (canvas, handlers) => {
    let down = false;
    const pos = (e) => {
      const r = canvas.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
    canvas.addEventListener('pointerdown', (e) => {
      down = true;
      canvas.setPointerCapture(e.pointerId);
      handlers.down && handlers.down(...pos(e), e);
    });
    canvas.addEventListener('pointermove', (e) => {
      const [x, y] = pos(e);
      if (down) handlers.drag && handlers.drag(x, y, e);
      else handlers.hover && handlers.hover(x, y, e);
    });
    const up = (e) => {
      if (!down) return;
      down = false;
      handlers.up && handlers.up(...pos(e), e);
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('pointerleave', () => handlers.leave && handlers.leave());
    canvas.style.touchAction = 'none';
  };

  // ---------------------------------------------------------------- router + rendering
  let destroyers = [];
  function teardown() {
    destroyers.forEach((d) => {
      try {
        d();
      } catch (e) {}
    });
    destroyers = [];
    for (const a of anims) io.unobserve(a.el);
    anims.clear();
  }
  APP.onDestroy = (fn) => destroyers.push(fn);

  const T = {
    prev: { en: 'Previous', mn: 'Өмнөх', ja: '前へ' },
    next: { en: 'Next', mn: 'Дараах', ja: '次へ' },
    learn: { en: 'Learn', mn: 'Суралцах', ja: '学ぶ' },
    glossary: { en: 'Glossary', mn: 'Нэр томьёо', ja: '用語集' },
    read: { en: 'Read', mn: 'Уншсан', ja: '読了' },
    course: { en: 'Course', mn: 'Сургалт', ja: 'コース' },
    onPage: { en: 'On this page', mn: 'Энэ хуудсанд', ja: 'このページの内容' },
    top: { en: 'Back to top', mn: 'Дээш буцах', ja: 'ページの先頭へ' },
    menu: { en: 'Menu', mn: 'Цэс', ja: 'メニュー' },
    readMark: { en: 'Read', mn: 'Уншсан', ja: '読了' },
    subtitle: {
      en: 'An interactive guide to 3D math & how Blender works',
      mn: '3D математик ба Blender-ийн ажиллагааг харилцан үйлдлээр сурах',
      ja: '3Dの数学とBlenderのしくみを、さわって学ぶガイド',
    },
  };
  APP.T = T;

  const HOME = {
    eyebrow: (n) => ({ en: `A course in ${n} chapters`, mn: `${n} бүлэгтэй сургалт`, ja: `全${n}章のコース` }),
    title: { en: 'From 2D to <em>3D</em>', mn: '2D-ээс <em>3D</em> рүү', ja: '2Dから<em>3D</em>へ' },
    tagline: {
      en: 'How a flat screen shows a 3D world, the math that makes it work, and how Blender puts it all together.',
      mn: 'Хавтгай дэлгэц 3D ертөнцийг хэрхэн харуулдаг, түүний цаадах математик, мөн Blender бүгдийг хэрхэн нэгтгэдэг вэ.',
      ja: '平らな画面が3Dの世界をどう映すのか、それを支える数学、そしてBlenderがそれらをどう組み合わせているのか。',
    },
    start: { en: 'Start reading', mn: 'Уншиж эхлэх', ja: '読みはじめる' },
    cont: { en: 'Continue', mn: 'Үргэлжлүүлэх', ja: '続きから' },
    blender: { en: 'Part II: Blender', mn: 'II хэсэг: Blender', ja: '第2部：Blender' },
    hint: { en: 'A cube, the rays to your eye, and the picture they make. Drag to look around.', mn: 'Куб, нүд рүү чиглэсэн цацрагууд, тэдний үүсгэх зураг. Чирж эргэн тойрноо хар.', ja: '立方体、目へ向かう光線、そしてそれが作る像。ドラッグで見回せます。' },
    steps: [
      [{ en: 'Read', mn: 'Унш', ja: '読む' }, { en: 'Each chapter explains one idea in plain language, with the math written out step by step.', mn: 'Бүлэг бүр нэг санааг энгийн хэлээр, математикийг нь алхам алхмаар бичиж тайлбарлана.', ja: '各章で1つのアイデアを、数式を一歩ずつ書きながらやさしく説明します。' }],
      [{ en: 'Play', mn: 'Тогло', ja: 'さわる' }, { en: 'Drag, slide and click. Every demo shows its numbers live as you change it.', mn: 'Чир, гулсуул, дар. Демо бүр өөрчлөх тусам тоонуудаа шууд харуулна.', ja: 'ドラッグ、スライド、クリック。どのデモも、動かすと数値がその場で変わります。' }],
      [{ en: 'Use it in Blender', mn: 'Blender-т ашигла', ja: 'Blenderで使う' }, { en: 'Each chapter ends with the Blender panels and shortcuts that do the same thing.', mn: 'Бүлэг бүр ижил зүйлийг хийдэг Blender-ийн самбар, товчлолоор төгсөнө.', ja: '各章の終わりに、同じことをするBlenderのパネルとショートカットを紹介します。' }],
    ],
  };

  // ---- reading progress (this browser only)
  const readSet = (() => {
    try {
      return new Set(JSON.parse(localStorage.getItem('h3-read') || '[]'));
    } catch (e) {
      return new Set();
    }
  })();
  const numbered = () => APP.chapters.filter((c) => c.num != null);
  function markRead(id) {
    if (readSet.has(id)) return;
    readSet.add(id);
    try {
      localStorage.setItem('h3-read', JSON.stringify([...readSet]));
    } catch (e) {}
    renderHeader(current);
  }

  function chapterLabel(ch) {
    const n = ch.num;
    if (n == null) return '';
    if (APP.lang === 'ja') return `第${n}章`;
    if (APP.lang === 'mn') return `${n}-р бүлэг`;
    return `Chapter ${n}`;
  }

  // ---- header: nav, reading meter, language switch
  let current = '';
  function renderHeader(id) {
    const nav = document.getElementById('site-nav');
    const isGloss = id === 'glossary';
    nav.innerHTML = '';
    [['', T.learn, !isGloss], ['glossary', T.glossary, isGloss]].forEach(([href, label, on]) => {
      const a = h('a', { href: '#' + href }, L(label));
      if (on) a.setAttribute('aria-current', 'page');
      nav.append(a);
    });
    const all = numbered(), done = all.filter((c) => readSet.has(c.id)).length;
    const hud = document.querySelector('.hud');
    hud.hidden = false;
    hud.innerHTML = `<span class="hud-label">${L(T.read)}</span><span class="hud-count">${done}/${all.length}</span><span class="hud-bar"><span style="width:${(done / all.length) * 100}%"></span></span>`;
    hud.title = `${L(T.read)}: ${done} / ${all.length}`;
    document.querySelectorAll('.lang-switch button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === APP.lang)));
    document.querySelector('.menu-toggle').setAttribute('aria-label', L(T.menu));
    document.documentElement.lang = APP.lang;
  }

  function mountWidgets(root, ch) {
    root.querySelectorAll('[data-w]').forEach((el) => {
      const fn = ch.widgets && ch.widgets[el.dataset.w];
      el.classList.add('widget');
      if (!fn) {
        el.innerHTML = `<div class="err">missing widget: ${el.dataset.w}</div>`;
        return;
      }
      try {
        const d = fn(el);
        if (typeof d === 'function') destroyers.push(d);
      } catch (e) {
        console.error(e);
        el.innerHTML = `<pre class="err">${e.stack}</pre>`;
      }
    });
  }

  // ---- home page
  function renderHome(main) {
    document.body.dataset.page = 'home';
    const all = numbered();
    const firstUnread = all.find((c) => !readSet.has(c.id));
    const resume = readSet.size && firstUnread ? firstUnread : null;
    const card = (ch) => `<li class="chapter${readSet.has(ch.id) ? ' is-read' : ''}">
        <div class="chapter-top"><span class="chapter-number">${ch.num != null ? String(ch.num).padStart(2, '0') : '★'}</span>${readSet.has(ch.id) ? `<span class="read-mark">✓ ${L(T.readMark)}</span>` : ''}</div>
        <h3><a href="#${ch.id}">${L(ch.title)}</a></h3>
        <p>${L(ch.blurb || ch.lead)}</p></li>`;
    const parts = Object.keys(APP.PARTS).map(Number).map((p) => {
      const list = APP.chapters.filter((c) => c.part === p);
      return `<section class="part"><h2>${L(APP.PARTS[p])}</h2><ol class="chapters">${list.map(card).join('')}</ol></section>`;
    });
    main.innerHTML = `
      <section class="hero">
        <div>
          <p class="eyebrow">${L(HOME.eyebrow(all.length))}</p>
          <h1>${L(HOME.title)}</h1>
          <p class="tagline">${L(HOME.tagline)}</p>
          <p class="hero-actions">
            <a class="button primary" href="#${(resume || all[0]).id}">${resume ? `${L(HOME.cont)}: ${L(resume.title)}` : L(HOME.start)} →</a>
            <a class="button" href="#blender">${L(HOME.blender)}</a>
            <a class="button" href="#glossary">${L(T.glossary)}</a>
          </p>
        </div>
        <figure class="hero-figure"><div class="fig-slot"></div><figcaption>${L(HOME.hint)}</figcaption></figure>
      </section>
      <section class="steps">${HOME.steps.map(([t, d], i) => `<div><span class="step-n">${i + 1}</span><h2>${L(t)}</h2><p>${L(d)}</p></div>`).join('')}</section>
      ${parts.join('')}`;
    APP.figure(main.querySelector('.fig-slot'), 'hero', 1.4);
    document.title = '2D → 3D';
  }

  // ---- a chapter page: course list | article | on this page
  const wide = (px) => matchMedia(`(min-width: ${px}px)`).matches;
  function renderChapter(main, ch) {
    const idx = APP.chapters.indexOf(ch);
    const prev = APP.chapters[idx - 1], next = APP.chapters[idx + 1];
    const isGloss = ch.id === 'glossary';
    document.body.dataset.page = isGloss ? 'glossary' : 'chapter';
    const kicker = `${L(APP.PARTS[ch.part])}${ch.num != null ? ' · ' + chapterLabel(ch) : ''}`;
    const head = `<header class="chapter-head with-figure">
        <div><p class="eyebrow">${kicker}</p><h1>${L(ch.title)}</h1>${ch.lead ? `<p class="lead">${L(ch.lead)}</p>` : ''}</div>
        <div class="fig-slot"></div></header>`;
    const pagerLink = (c, cls, label) => (c ? `<a class="pager-link ${cls}" href="#${c.id}"><span class="muted">${label}</span>${c.num != null ? chapterLabel(c) + ': ' : ''}${L(c.title)}</a>` : '<span></span>');
    const pager = `<nav class="pager">${pagerLink(prev, 'prev', '← ' + L(T.prev))}${pagerLink(next, 'next', L(T.next) + ' →')}</nav>`;
    if (isGloss) {
      main.innerHTML = `<article class="page-wide">${head}<div class="prose">${L(ch.body)}</div></article>`;
    } else {
      let part = null;
      const items = APP.chapters
        .map((c) => {
          let s = '';
          if (c.part !== part) {
            part = c.part;
            s += `<li class="part-label">${L(APP.PARTS[part]).split('·')[0].trim()}</li>`;
          }
          return s + `<li><a href="#${c.id}"${c === ch ? ' aria-current="page"' : ''}><span class="num">${c.num != null ? c.num : '★'}</span><span>${L(c.title)}</span>${readSet.has(c.id) ? '<span class="tick" aria-label="read">✓</span>' : ''}</a></li>`;
        })
        .join('');
      main.innerHTML = `<div class="doc-layout">
        <nav class="course-nav"><details${wide(1281) ? ' open' : ''}><summary class="side-title">${L(T.course)}<span class="here"> · ${ch.num != null ? ch.num + ' ' : ''}${L(ch.title)}</span></summary><ol>${items}</ol></details></nav>
        <article class="chapter-page">${head}<div class="prose">${L(ch.body)}</div>${pager}</article>
        <aside class="toc"><details${wide(901) ? ' open' : ''}><summary class="side-title">${L(T.onPage)}</summary><ol></ol><p class="toc-top"><a href="#${ch.id}">↑ ${L(T.top)}</a></p></details></aside>
      </div>`;
      buildToc(main);
      // the side lists only fold on smaller screens
      main.querySelectorAll('.course-nav summary, .toc summary').forEach((s) =>
        s.addEventListener('click', (e) => {
          const lim = s.closest('.toc') ? 901 : 1281;
          if (wide(lim)) e.preventDefault();
        })
      );
      const io2 = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && markRead(ch.id));
      io2.observe(main.querySelector('.pager'));
      destroyers.push(() => io2.disconnect());
    }
    APP.figure(main.querySelector('.fig-slot'), ch.id, 1.3);
    mountWidgets(main, ch);
    document.title = `${L(ch.title)} · 2D → 3D`;
  }

  function buildToc(main) {
    const ol = main.querySelector('.toc ol');
    const hs = [...main.querySelectorAll('.prose h2')];
    hs.forEach((hd, i) => {
      hd.id = 's' + (i + 1);
      const a = h('a', { href: '#' + hd.id }, hd.textContent);
      a.addEventListener('click', (e) => {
        e.preventDefault();
        hd.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        if (!wide(901)) main.querySelector('.toc details').open = false;
      });
      ol.append(h('li', {}, a));
    });
    main.querySelector('.toc-top a').addEventListener('click', (e) => {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    const links = [...ol.querySelectorAll('a')];
    let raf = 0;
    const spy = () => {
      raf = 0;
      const y = 90;
      let k = -1;
      hs.forEach((hd, i) => hd.getBoundingClientRect().top < y + 10 && (k = i));
      links.forEach((a, i) => a.classList.toggle('active', i === k));
    };
    const onScroll = () => raf || (raf = requestAnimationFrame(spy));
    window.addEventListener('scroll', onScroll, { passive: true });
    destroyers.push(() => window.removeEventListener('scroll', onScroll));
    spy();
  }

  function mount(id, keepScroll) {
    teardown();
    const main = document.getElementById('app');
    const ch = APP.chapters.find((c) => c.id === id);
    current = ch ? ch.id : '';
    renderHeader(current);
    document.querySelector('.site-header').removeAttribute('data-menu-open');
    if (!ch) renderHome(main);
    else renderChapter(main, ch);
    if (!keepScroll) window.scrollTo(0, 0);
  }

  APP.setLang = (lang) => {
    if (lang === APP.lang) return;
    const y = window.scrollY / Math.max(1, document.body.scrollHeight);
    APP.lang = lang;
    try {
      localStorage.setItem('h3-lang', lang);
    } catch (e) {}
    mount(current, true);
    window.scrollTo(0, y * document.body.scrollHeight);
  };

  const currentId = () => location.hash.replace(/^#\/?/, '');

  APP.start = () => {
    const sw = document.querySelector('.lang-switch');
    [['en', 'EN', 'English'], ['mn', 'МН', 'Монгол'], ['ja', '日本', '日本語']].forEach(([code, short, full]) => {
      const b = h('button', { type: 'button', title: full, lang: code, 'data-lang': code }, short);
      b.addEventListener('click', () => APP.setLang(code));
      sw.append(b);
    });
    const header = document.querySelector('.site-header');
    const toggle = document.querySelector('.menu-toggle');
    toggle.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = !header.hasAttribute('data-menu-open');
      header.toggleAttribute('data-menu-open', open);
      toggle.setAttribute('aria-expanded', String(open));
    });
    document.addEventListener('click', (e) => !header.contains(e.target) && header.removeAttribute('data-menu-open'));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') header.removeAttribute('data-menu-open');
    });
    window.addEventListener('hashchange', () => mount(currentId()));
    mount(currentId());
  };
})();
