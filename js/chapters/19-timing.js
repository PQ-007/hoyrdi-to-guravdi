(function () {
  const { UI, L, box } = APP;
  const C = UI.C;
  const f1 = (v) => UI.f(v, 1);
  const f2 = (v) => UI.f(v, 2);

  // ------------------------------------------------------------------ widget: the Graph Editor, handle types and F-curve modifiers
  const HTYPE = {
    autoc: { en: 'Auto Clamped (the default): the handles follow the neighbouring keys, but lie flat when the key is a peak, a dip or the start of a hold, so the curve never shoots past the key.', mn: 'Auto Clamped (анхдагч): бариул хөрш түлхүүрүүдийг дагах ч түлхүүр оргил, хонхор эсвэл зогсолтын эхлэл бол хэвтээ болох тул муруй түлхүүрээс хэтрэхгүй.', ja: 'Auto Clamped（既定）：ハンドルはとなりのキーに合わせて決まるが、キーが山・谷・静止の始まりのときは水平になるので、カーブがキーを行き過ぎない。' },
    auto: { en: 'Auto: the handles lie along the line from the previous key to the next. Smooth, but at the start of a hold the curve sails past the key and comes back: overshoot.', mn: 'Auto: бариул өмнөх түлхүүрээс дараагийнх руу чиглэсэн шугамын дагуу байна. Гөлгөр ч зогсолтын эхэнд муруй түлхүүрээс хэтэрч буцаж ирнэ: overshoot.', ja: 'Auto：ハンドルは前のキーから次のキーへの線に沿う。なめらかだが、静止の始まりでカーブがキーを越えて戻ってくる：オーバーシュート。' },
    vector: { en: 'Vector: each handle points straight at the neighbouring key. The segments become straight lines with sharp corners at the keys, like Linear interpolation.', mn: 'Vector: бариул бүр хөрш түлхүүр рүү шууд чиглэнэ. Хэсгүүд түлхүүр дээрээ хурц булантай шулуун болж Linear интерполяцтай адил.', ja: 'Vector：各ハンドルがとなりのキーをまっすぐ指す。区間は直線になり、キーで角ができる。リニア補間と同じ。' },
    aligned: { en: 'Aligned: you place the handles yourself, and the two always stay on one line, so the curve stays smooth through the key. Dragging an Auto handle turns the key into Aligned.', mn: 'Aligned: бариулыг өөрөө байрлуулах ба хоёр нь үргэлж нэг шугам дээр үлдэх тул муруй түлхүүрээр гөлгөр дайрна. Auto бариулыг чирвэл түлхүүр Aligned болно.', ja: 'Aligned：ハンドルを自分で置くが、2本はいつも一直線なので、カーブはキーをなめらかに通る。Autoのハンドルをドラッグするとキーは Aligned になる。' },
    free: { en: 'Free: each handle moves on its own. Break them apart for a sudden change of direction, such as a ball hitting the floor.', mn: 'Free: бариул бүр бие даан хөдөлнө. Бөмбөг шалыг мөргөх мэт огцом чиглэл солиход тэднийг салга.', ja: 'Free：各ハンドルが別々に動く。ボールが床に当たるときのような急な向きの変化には、2本を折り曲げる。' },
  };
  const MODTXT = {
    cycles: { en: 'Cycles repeats the keyed part (frames 1–70) forever, without changing a single key. Shift+E ▸ Make Cyclic adds it for you.', mn: 'Cycles түлхүүртэй хэсгийг (1–70-р кадр) нэг ч түлхүүр өөрчлөхгүйгээр үүрд давтана. Shift+E ▸ Make Cyclic үүнийг нэмж өгнө.', ja: 'Cycles はキーのある部分（1〜70フレーム）を、キーを1つも変えずにくり返す。Shift+E ▸ 循環にする で追加できる。' },
    noise: { en: 'Noise adds a random wobble on top of the evaluated curve: camera shake, flickering lights, idle motion, without one extra key.', mn: 'Noise тооцоолсон муруйн дээр санамсаргүй чичиргээ нэмнэ: камерын сэгсрэлт, анивчих гэрэл, сул зогсох хөдөлгөөн, нэмэлт түлхүүргүйгээр.', ja: 'Noise は評価したカーブの上にランダムなゆれを足す。カメラのゆれ、ちらつく照明、待機中の動きを、キーを足さずに作れる。' },
    stepped: { en: 'Stepped holds each value for 4 frames, like drawings “on fours”. Step size 2 gives the “on twos” look of hand-drawn animation.', mn: 'Stepped утга бүрийг 4 кадр барина, «дөрвөөр» зурсан мэт. Алхам 2 нь гараар зурсан анимейшны «хоёроор» харагдацыг өгнө.', ja: 'Stepped は各値を4フレーム保つ。「4コマ打ち」の絵のよう。ステップ2で手描きアニメの「2コマ打ち」の見た目になる。' },
  };
  function fcurve(el) {
    const w = UI.frame(el, { aspect: 1.0, hint: { en: 'drag keys and handles · click empty space to scrub', mn: 'түлхүүр, бариулыг чир · хоосон газар дарж гүйлгэ', ja: 'キーとハンドルをドラッグ・空いた所をクリックでスクラブ' } });
    const END = 120, VMIN = -3, VMAX = 12, FPS = 24, STEP = 4;
    const start = () => [{ f: 1, v: 0 }, { f: 25, v: 8 }, { f: 45, v: 8 }, { f: 70, v: 2 }].map((k) => ({ ...k, type: 'autoc', hl: [-8, 0], hr: [8, 0] }));
    let keys = start(), sel = 1, frame = 1, playing = true, drag = null, mod = 'none', acc = 0;
    const typeSeg = UI.seg(w.controls, {
      label: { en: 'Handle type of the selected key (<kbd>V</kbd>)', mn: 'Сонгосон түлхүүрийн бариулын төрөл (<kbd>V</kbd>)', ja: '選択キーのハンドルタイプ（<kbd>V</kbd>）' },
      options: [['autoc', 'Auto Clamped'], ['auto', 'Auto'], ['vector', 'Vector'], ['aligned', 'Aligned'], ['free', 'Free']],
      value: 'autoc',
      onChange: (v) => setType(v),
    });
    UI.seg(w.controls, { label: { en: 'F-Curve modifier', mn: 'F-Curve модификатор', ja: 'Fカーブモディファイアー' }, options: [['none', { en: 'None', mn: 'Байхгүй', ja: 'なし' }], ['cycles', 'Cycles'], ['noise', 'Noise'], ['stepped', 'Stepped']], value: mod, onChange: (v) => (mod = v) });
    const row = UI.row(w.controls);
    const playBtn = UI.button(row, '', () => {
      playing = !playing;
      lbl();
    });
    const lbl = () => (playBtn.innerHTML = playing ? L({ en: '❚❚ Pause', mn: '❚❚ Зогсоох', ja: '❚❚ 一時停止' }) : L({ en: '▶ Play', mn: '▶ Тоглуулах', ja: '▶ 再生' }));
    lbl();
    UI.button(row, { en: 'Reset', mn: 'Дахин эхлэх', ja: 'リセット' }, () => {
      keys = start();
      sel = 1;
      typeSeg.set('autoc');
    });

    const handles = () =>
      keys.map((k, i) => {
        const p = keys[i - 1], n = keys[i + 1];
        const Lx = p ? (k.f - p.f) / 3 : (n.f - k.f) / 3, Rx = n ? (n.f - k.f) / 3 : Lx;
        let hl, hr;
        if (k.type === 'autoc' || k.type === 'auto') {
          let s = p && n ? (n.v - p.v) / (n.f - p.f) : 0;
          if (k.type === 'autoc' && p && n && ((k.v >= p.v && k.v >= n.v) || (k.v <= p.v && k.v <= n.v))) s = 0;
          hl = [-Lx, -s * Lx];
          hr = [Rx, s * Rx];
        } else if (k.type === 'vector') {
          hl = p ? [(p.f - k.f) / 3, (p.v - k.v) / 3] : [-Lx, 0];
          hr = n ? [(n.f - k.f) / 3, (n.v - k.v) / 3] : [Rx, 0];
        } else {
          hl = k.hl.slice();
          hr = k.hr.slice();
        }
        return { hl, hr };
      });
    function setType(v) {
      const k = keys[sel];
      if (!k) return;
      if ((v === 'aligned' || v === 'free') && k.type !== 'aligned' && k.type !== 'free') {
        const hh = handles()[sel];
        k.hl = hh.hl;
        k.hr = hh.hr;
      }
      k.type = v;
    }
    const bez = (p0, p1, p2, p3, t) => {
      const u = 1 - t;
      return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
    };
    const evalRaw = (F, H) => {
      if (F <= keys[0].f) return keys[0].v;
      const last = keys[keys.length - 1];
      if (F >= last.f) return last.v;
      let i = 0;
      while (keys[i + 1].f <= F) i++;
      const a = keys[i], b = keys[i + 1], d = b.f - a.f;
      // time may not run backwards: shorten handles that reach too far along the frame axis
      let h0 = [Math.max(0, H[i].hr[0]), H[i].hr[1]], h1 = [Math.min(0, H[i + 1].hl[0]), H[i + 1].hl[1]];
      const tot = h0[0] - h1[0];
      if (tot > d) {
        const s = d / tot;
        h0 = [h0[0] * s, h0[1] * s];
        h1 = [h1[0] * s, h1[1] * s];
      }
      let lo = 0, hi = 1;
      for (let it = 0; it < 30; it++) {
        const m = (lo + hi) / 2;
        if (bez(a.f, a.f + h0[0], b.f + h1[0], b.f, m) < F) lo = m;
        else hi = m;
      }
      return bez(a.v, a.v + h0[1], b.v + h1[1], b.v, (lo + hi) / 2);
    };
    const evalAt = (F, H) => {
      let G = F;
      if (mod === 'cycles') {
        const f0 = keys[0].f, P = keys[keys.length - 1].f - f0;
        if (P > 0 && F > f0) G = f0 + ((F - f0) % P);
      }
      if (mod === 'stepped') G = 1 + Math.floor((F - 1) / STEP) * STEP;
      let v = evalRaw(G, H);
      if (mod === 'noise') v += 1.6 * Noise.perlin3(F * 0.17, 0.31, 0.73);
      return v;
    };
    let G = {};
    const X = (f) => G.x0 + ((f - 1) / (END - 1)) * G.w, Y = (v) => G.y0 + G.h - ((v - VMIN) / (VMAX - VMIN)) * G.h;
    const Fof = (x) => 1 + ((x - G.x0) / G.w) * (END - 1), Vof = (y) => VMIN + ((G.y0 + G.h - y) / G.h) * (VMAX - VMIN);
    UI.pointer(w.canvas, {
      down: (x, y) => {
        const H = handles();
        drag = null;
        if (keys[sel]) {
          const k = keys[sel];
          for (const side of ['hl', 'hr']) {
            const h = H[sel][side];
            if (Math.hypot(X(k.f + h[0]) - x, Y(k.v + h[1]) - y) < 10) {
              drag = { kind: side, i: sel };
              return;
            }
          }
        }
        const i = keys.findIndex((k) => Math.hypot(X(k.f) - x, Y(k.v) - y) < 11);
        if (i >= 0) {
          sel = i;
          typeSeg.set(keys[i].type);
          drag = { kind: 'key', i };
          return;
        }
        if (x >= G.x0 && x <= G.x0 + G.w) {
          frame = clamp(Math.round(Fof(x)), 1, END);
          drag = { kind: 'scrub' };
        }
      },
      drag: (x, y) => {
        if (!drag) return;
        if (drag.kind === 'scrub') {
          frame = clamp(Math.round(Fof(x)), 1, END);
          return;
        }
        const k = keys[drag.i], p = keys[drag.i - 1], n = keys[drag.i + 1];
        if (drag.kind === 'key') {
          k.f = clamp(Math.round(Fof(x)), p ? p.f + 1 : 1, n ? n.f - 1 : END);
          k.v = clamp(Math.round(Vof(y) * 10) / 10, VMIN, VMAX);
          return;
        }
        if (k.type !== 'aligned' && k.type !== 'free') {
          setType('aligned');
          typeSeg.set('aligned');
        }
        let h = [Fof(x) - k.f, Vof(y) - k.v];
        h[0] = drag.kind === 'hl' ? Math.min(-0.3, h[0]) : Math.max(0.3, h[0]);
        k[drag.kind] = h;
        if (k.type === 'aligned') {
          const o = drag.kind === 'hl' ? 'hr' : 'hl', sx = G.w / (END - 1), sy = G.h / (VMAX - VMIN);
          const lo = Math.hypot(k[o][0] * sx, k[o][1] * sy), dl = Math.hypot(h[0] * sx, h[1] * sy) || 1;
          k[o] = [(-h[0] * sx * lo) / dl / sx, (-h[1] * sy * lo) / dl / sy];
        }
      },
      up: () => (drag = null),
    });
    let lastKey = '';
    APP.anim(el, (t, dt) => {
      if (playing && !drag) {
        acc += dt * FPS;
        while (acc >= 1) {
          acc -= 1;
          frame = frame >= END ? 1 : frame + 1;
        }
      }
      const g = w.g, ctx = g.ctx, W = g.w, Hh = g.h;
      G = { x0: 34, y0: 22, w: W - 34 - 64, h: Hh - 22 - 30 };
      g.begin(C.bg);
      const H = handles();
      // grid
      for (let f = 10; f <= END; f += 10) {
        UI.draw.line(ctx, X(f), G.y0, X(f), G.y0 + G.h, C.grid);
        UI.draw.text(ctx, String(f), X(f), G.y0 + G.h + 12, C.dim, { size: 9, align: 'center' });
      }
      for (let v = -2; v <= VMAX; v += 2) {
        UI.draw.line(ctx, G.x0, Y(v), G.x0 + G.w, Y(v), v === 0 ? C.grid2 : C.grid);
        UI.draw.text(ctx, String(v), G.x0 - 5, Y(v), C.dim, { size: 9, align: 'right' });
      }
      UI.draw.text(ctx, L({ en: 'Z Location (m) · frame →', mn: 'Z Location (м) · кадр →', ja: 'Z位置（m）・フレーム →' }), G.x0 + 4, G.y0 - 9, C.dim, { size: 10 });
      if (mod === 'cycles') {
        ctx.fillStyle = 'rgba(255,255,255,.035)';
        ctx.fillRect(X(keys[keys.length - 1].f), G.y0, X(END) - X(keys[keys.length - 1].f), G.h);
      }
      // the curve
      ctx.strokeStyle = C.z;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let f = 1; f <= END; f += 0.25) {
        const xx = X(f), yy = Y(evalAt(f, H));
        f === 1 ? ctx.moveTo(xx, yy) : ctx.lineTo(xx, yy);
      }
      ctx.stroke();
      // handles and keys
      keys.forEach((k, i) => {
        const on = i === sel;
        ['hl', 'hr'].forEach((s) => {
          const h = H[i][s], a = [X(k.f), Y(k.v)], b = [X(k.f + h[0]), Y(k.v + h[1])];
          UI.draw.line(ctx, a[0], a[1], b[0], b[1], on ? 'rgba(255,255,255,.85)' : 'rgba(255,255,255,.22)', on ? 1.4 : 1);
          UI.draw.dot(ctx, b[0], b[1], on ? 4 : 2.5, on ? C.accent : 'rgba(255,255,255,.35)');
        });
      });
      keys.forEach((k, i) => {
        const x = X(k.f), y = Y(k.v), r = i === sel ? 6 : 5;
        ctx.fillStyle = i === sel ? '#fff' : '#9aa3ad';
        ctx.beginPath();
        ctx.moveTo(x, y - r);
        ctx.lineTo(x + r, y);
        ctx.lineTo(x, y + r);
        ctx.lineTo(x - r, y);
        ctx.closePath();
        ctx.fill();
      });
      // playhead
      const cur = evalAt(frame, H);
      UI.draw.line(ctx, X(frame), G.y0, X(frame), G.y0 + G.h, C.cyan, 1.5);
      UI.draw.text(ctx, String(frame), X(frame), G.y0 - 9, C.cyan, { size: 10, align: 'center', bg: C.bg });
      UI.draw.dot(ctx, X(frame), Y(cur), 3.5, C.cyan);
      // the object itself, moving up and down
      const lx = G.x0 + G.w + 36;
      UI.draw.line(ctx, lx, Y(VMIN), lx, Y(VMAX), C.grid2);
      if (keys[sel]) UI.draw.line(ctx, X(keys[sel].f), Y(keys[sel].v), lx + 18, Y(keys[sel].v), 'rgba(255,255,255,.3)', 1, [3, 4]);
      UI.draw.dot(ctx, lx, Y(cur), 10, C.accent);
      UI.draw.text(ctx, L({ en: 'object', mn: 'объект', ja: '物体' }), lx, G.y0 + G.h + 12, C.dim, { size: 9, align: 'center' });
      const key = JSON.stringify([keys, sel, mod]) + (frame >> 2);
      if (key !== lastKey) {
        lastKey = key;
        const sp = (evalAt(Math.min(END, frame + 0.5), H) - evalAt(Math.max(1, frame - 0.5), H)) * FPS;
        let over = '';
        if (keys.length >= 3) {
          const a = keys[1], b = keys[2];
          let mx = -1e9, mn = 1e9;
          for (let f = a.f; f <= b.f; f += 0.25) {
            const v = evalRaw(f, H);
            mx = Math.max(mx, v);
            mn = Math.min(mn, v);
          }
          const hiK = Math.max(a.v, b.v), loK = Math.min(a.v, b.v), o = Math.max(mx - hiK, loK - mn);
          over = `<div class="calc wrap">${L({ en: `between keys 2 and 3 the curve goes past the keys by`, mn: `2 ба 3-р түлхүүрийн хооронд муруй түлхүүрээс хэтрэх нь`, ja: `キー2と3の間でカーブがキーを越える量` })}: <b style="color:${o > 0.05 ? C.x : C.text}">${f2(Math.max(0, o))} m</b></div>`;
        }
        w.readout.innerHTML =
          `<div class="calc wrap">${L({ en: 'each segment', mn: 'хэсэг бүр', ja: '各区間' })}: P₀ = ${L({ en: 'key', mn: 'түлхүүр', ja: 'キー' })}, P₁ = ${L({ en: 'its right handle', mn: 'түүний баруун бариул', ja: 'その右ハンドル' })}, P₂ = ${L({ en: 'next left handle', mn: 'дараагийн зүүн бариул', ja: '次の左ハンドル' })}, P₃ = ${L({ en: 'next key', mn: 'дараагийн түлхүүр', ja: '次のキー' })}</div>` +
          `<div class="calc wrap">${L({ en: 'frame', mn: 'кадр', ja: 'フレーム' })} ${frame}: z = ${f2(cur)} m · ${L({ en: 'speed', mn: 'хурд', ja: '速さ' })} ${f1(sp)} m/s</div>` +
          over +
          `<div class="calc wrap muted">${L(HTYPE[keys[sel] ? keys[sel].type : 'autoc'])}${mod !== 'none' ? '<br><br>' + L(MODTXT[mod]) : ''}</div>`;
      }
    });
  }

  // ------------------------------------------------------------------ widget: timing and spacing
  const EASE = {
    even: (t) => t,
    out: (t) => t * t,
    in: (t) => 1 - (1 - t) * (1 - t),
    both: (t) => t * t * (3 - 2 * t),
    back: (t) => {
      const c = 1.7, u = t - 1;
      return 1 + (c + 1) * u * u * u + c * u * u;
    },
  };
  const EASETXT = {
    even: { en: 'Even spacing: the same distance every frame. It looks mechanical: real things rarely start or stop instantly.', mn: 'Жигд зай: кадр бүрт ижил зай. Механик харагдана: бодит зүйл бараг хэзээ ч гэнэт хөдөлж, гэнэт зогсдоггүй.', ja: '均等な間隔：毎フレーム同じ距離。機械的に見える。本物はいきなり動き出したり止まったりしない。' },
    out: { en: 'Slow out: the steps grow, so it accelerates away from the start and then stops dead, as if it hit a wall.', mn: 'Slow out: алхам томорсоор эхлэлээс хурдасч, дараа нь хана мөргөсөн мэт гэнэт зогсоно.', ja: 'スローアウト：間隔がだんだん広がり、出発から加速して、壁に当たったように急に止まる。' },
    in: { en: 'Slow in: big steps first, then smaller and smaller, like a car braking to a stop.', mn: 'Slow in: эхэндээ том алхам, дараа нь улам жижиг, тоормослон зогсох машин шиг.', ja: 'スローイン：はじめは大きく、だんだん小さく。ブレーキをかけて止まる車のよう。' },
    both: { en: 'Slow out and slow in: what Blender’s Bezier keys give by default. The most natural motion, but floaty if every move is like this.', mn: 'Slow out ба slow in: Blender-ийн Bezier түлхүүрийн анхдагч үр дүн. Хамгийн байгалийн хөдөлгөөн, гэхдээ бүх хөдөлгөөн ийм бол хөвөгч мэт.', ja: 'スローアウトとスローイン：Blenderのベジェキーの既定。いちばん自然だが、全部の動きがこれだとふわふわする。' },
    back: { en: 'Overshoot and settle: it goes past the target and comes back. It gives quick moves weight and follow-through.', mn: 'Overshoot ба тогтох: зорилтоосоо хэтэрч буцаж ирнэ. Хурдан хөдөлгөөнд жин ба үргэлжлэл өгнө.', ja: 'オーバーシュートして落ち着く：目標を越えて戻る。速い動きに重さとフォロースルーを与える。' },
  };
  function spacing(el) {
    const w = UI.frame(el, { aspect: 1.2 });
    const st = { dur: 12, ease: 'both' };
    UI.slider(w.controls, { label: { en: 'Timing: frames for the move', mn: 'Timing: хөдөлгөөний кадрын тоо', ja: 'タイミング：動きのフレーム数' }, min: 4, max: 48, step: 1, digits: 0, value: st.dur, onInput: (v) => (st.dur = v) });
    UI.seg(w.controls, { label: { en: 'Spacing', mn: 'Spacing (зай)', ja: 'スペーシング' }, options: [['even', { en: 'Even', mn: 'Жигд', ja: '均等' }], ['out', 'Slow out'], ['in', 'Slow in'], ['both', { en: 'Slow out + in', mn: 'Slow out + in', ja: 'アウト＋イン' }], ['back', 'Overshoot']], value: st.ease, onChange: (v) => (st.ease = v) });
    let clock = 0, lastKey = '';
    APP.anim(el, (t, dt) => {
      clock += dt;
      const g = w.g, ctx = g.ctx, W = g.w, H = g.h, E = EASE[st.ease];
      const cycle = st.dur + 14, fr = Math.floor(clock * 24) % cycle, cur = Math.min(fr, st.dur);
      g.begin(C.bg);
      const x0 = 36, x1 = W - 36, X = (p) => x0 + p * (x1 - x0) * 0.92;
      // stage with ghosts
      const sy = 58;
      UI.draw.line(ctx, x0 - 10, sy + 16, x1 + 10, sy + 16, C.grid2);
      for (let k = 0; k <= st.dur; k++) {
        ctx.globalAlpha = 0.22;
        UI.draw.dot(ctx, X(E(k / st.dur)), sy, 13, C.accent);
        ctx.globalAlpha = 1;
      }
      UI.draw.dot(ctx, X(E(cur / st.dur)), sy, 14, C.accent, '#fff');
      UI.draw.text(ctx, L({ en: 'every frame drawn as a ghost', mn: 'кадр бүрийг сүүдэр болгон зурсан', ja: '各フレームをゴーストで表示' }), x0 - 10, 18, C.dim, { size: 10 });
      // spacing chart
      const cy = sy + 52;
      UI.draw.line(ctx, X(0), cy, X(1), cy, C.text, 1.4);
      for (let k = 0; k <= st.dur; k++) {
        const x = X(E(k / st.dur));
        UI.draw.line(ctx, x, cy - (k === cur ? 10 : 6), x, cy + (k === cur ? 10 : 6), k === cur ? C.yellow : C.text, k === cur ? 2 : 1.2);
      }
      UI.draw.text(ctx, L({ en: 'spacing chart', mn: 'spacing chart', ja: 'スペーシングチャート' }), x0 - 10, cy + 22, C.dim, { size: 10 });
      // position curve
      const gy0 = cy + 46, gy1 = H - 26, gx0 = x0, gx1 = x1, GX = (k) => gx0 + (k / st.dur) * (gx1 - gx0), GY = (p) => gy1 - p * (gy1 - gy0) * 0.85;
      UI.draw.line(ctx, gx0, gy1, gx1, gy1, C.grid2);
      UI.draw.line(ctx, gx0, gy0, gx0, gy1, C.grid2);
      UI.draw.line(ctx, gx0, GY(1), gx1, GY(1), 'rgba(255,255,255,.2)', 1, [3, 4]);
      UI.draw.text(ctx, L({ en: 'position', mn: 'байрлал', ja: '位置' }), gx0 + 4, gy0 - 2, C.dim, { size: 10 });
      UI.draw.text(ctx, L({ en: `frame → (${st.dur} frames = ${f2(st.dur / 24)} s at 24 fps)`, mn: `кадр → (${st.dur} кадр = 24 fps-д ${f2(st.dur / 24)} с)`, ja: `フレーム →（${st.dur}フレーム = 24 fpsで${f2(st.dur / 24)}秒）` }), gx1, gy1 + 14, C.dim, { size: 10, align: 'right' });
      ctx.strokeStyle = C.z;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let k = 0; k <= 80; k++) {
        const t2 = k / 80, xx = gx0 + t2 * (gx1 - gx0), yy = GY(E(t2));
        k ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy);
      }
      ctx.stroke();
      for (let k = 0; k <= st.dur; k++) UI.draw.dot(ctx, GX(k), GY(E(k / st.dur)), k === cur ? 5 : 3, k === cur ? C.yellow : C.z);
      const key = JSON.stringify(st);
      if (key !== lastKey) {
        lastKey = key;
        let big = 0, bigK = 0, small = 1e9, smallK = 0;
        for (let k = 0; k < st.dur; k++) {
          const d = Math.abs(E((k + 1) / st.dur) - E(k / st.dur)) * 4;
          if (d > big) (big = d), (bigK = k);
          if (d < small) (small = d), (smallK = k);
        }
        w.readout.innerHTML =
          `<div class="calc wrap">${L({ en: 'timing', mn: 'timing', ja: 'タイミング' })} = ${st.dur} ${L({ en: 'frames', mn: 'кадр', ja: 'フレーム' })} = ${f2(st.dur / 24)} s</div>` +
          `<div class="calc wrap">${L({ en: 'spacing between frames k and k+1', mn: 'k ба k+1 кадрын хоорондох зай', ja: 'フレーム k と k+1 の間隔' })} = 4 m · (E((k+1)/${st.dur}) − E(k/${st.dur}))</div>` +
          `<div class="calc wrap">${L({ en: 'biggest step', mn: 'хамгийн том алхам', ja: '最大の間隔' })}: ${f2(big)} m (${bigK}→${bigK + 1}) · ${L({ en: 'smallest', mn: 'хамгийн жижиг', ja: '最小' })}: ${f2(small)} m (${smallK}→${smallK + 1})</div>` +
          `<div class="calc wrap muted">${L(EASETXT[st.ease])}</div>`;
      }
    });
  }

  // ------------------------------------------------------------------ widget: actions and the NLA
  function nla(el) {
    const w = UI.frame(el, { aspect: 0.95, hint: { en: 'click the tracks to scrub', mn: 'трек дээр дарж гүйлгэ', ja: 'トラックをクリックでスクラブ' } });
    const END = 120, S0 = 40, S1 = 90, REST = { sh: -90, el: 0 };
    const st = { mode: 'replace', infl: 1, blend: 8, mute: false };
    UI.seg(w.controls, { label: { en: 'Blending of the Wave strip', mn: 'Wave strip-ийн холих горим', ja: 'Wave ストリップのブレンド' }, options: [['replace', 'Replace'], ['combine', 'Combine']], value: st.mode, onChange: (v) => (st.mode = v) });
    UI.slider(w.controls, { label: { en: 'Influence', mn: 'Influence (нөлөө)', ja: '影響' }, min: 0, max: 1, step: 0.01, value: st.infl, onInput: (v) => (st.infl = v) });
    UI.slider(w.controls, { label: { en: 'Blend In / Out', mn: 'Blend In / Out', ja: 'ブレンドイン／アウト' }, min: 0, max: 20, step: 1, digits: 0, unit: ' fr', value: st.blend, onInput: (v) => (st.blend = v) });
    UI.toggle(w.controls, { label: { en: 'Mute the Wave track', mn: 'Wave трекийг дуугүй болгох', ja: 'Wave トラックをミュート' }, value: st.mute, onChange: (v) => (st.mute = v) });
    let frame = 1, acc = 0, scrub = false, M = {};
    const walk = (F) => {
      const p = (2 * Math.PI * (F - 1)) / 24;
      return { sh: -90 + 28 * Math.sin(p), el: 18 + 14 * Math.sin(p + 0.7), leg: 24 * Math.sin(p) };
    };
    const wave = (F) => ({ sh: 70, el: 40 + 32 * Math.sin((2 * Math.PI * (F - S0)) / 14) });
    const weight = (F) => {
      if (st.mute || F < S0 || F > S1) return 0;
      const b = st.blend, r = b > 0 ? Math.min(1, (F - S0) / b, (S1 - F) / b) : 1;
      return st.infl * clamp(r, 0, 1);
    };
    const pose = (F) => {
      const a = walk(F), k = weight(F);
      if (!k) return { ...a, w: 0 };
      const b = wave(F), mix = (ch) => (st.mode === 'replace' ? lerp(a[ch], b[ch], k) : a[ch] + (b[ch] - REST[ch]) * k);
      return { sh: mix('sh'), el: mix('el'), leg: a.leg, w: k };
    };
    const setF = (x) => (frame = clamp(Math.round(1 + ((x - M.x0) / M.w) * (END - 1)), 1, END));
    UI.pointer(w.canvas, {
      down: (x, y) => {
        if (x >= M.x0 && x <= M.x0 + M.w && y > M.gy0) {
          scrub = true;
          setF(x);
        }
      },
      drag: (x) => scrub && setF(x),
      up: () => (scrub = false),
    });
    let lastKey = '';
    APP.anim(el, (t, dt) => {
      if (!scrub) {
        acc += dt * 24;
        while (acc >= 1) {
          acc -= 1;
          frame = frame >= END ? 1 : frame + 1;
        }
      }
      const g = w.g, ctx = g.ctx, W = g.w, H = g.h;
      g.begin(C.bg);
      const P = pose(frame), wp = walk(frame);
      // the figure
      const fx = W * 0.5, ground = H * 0.4, hip = [fx, ground - 66], neck = [fx, ground - 138];
      UI.draw.line(ctx, fx - 90, ground, fx + 90, ground, C.grid2);
      const limb = (o, ang, len) => [o[0] + Math.cos(ang * DEG) * len, o[1] - Math.sin(ang * DEG) * len];
      [[-90 + P.leg, 'rgba(255,255,255,.5)'], [-90 - P.leg, '#ddd']].forEach(([a, col]) => {
        const k = limb(hip, a, 34), ft = limb(k, a - 12, 34);
        UI.draw.line(ctx, hip[0], hip[1], k[0], k[1], col, 4);
        UI.draw.line(ctx, k[0], k[1], ft[0], ft[1], col, 4);
      });
      const far = limb(neck, -90 - (wp.sh + 90), 36), farH = limb(far, -90 - (wp.sh + 90) + 15, 32);
      UI.draw.line(ctx, neck[0], neck[1], far[0], far[1], 'rgba(255,255,255,.4)', 4);
      UI.draw.line(ctx, far[0], far[1], farH[0], farH[1], 'rgba(255,255,255,.4)', 4);
      UI.draw.line(ctx, hip[0], hip[1], neck[0], neck[1], '#ddd', 5);
      ctx.fillStyle = '#ddd';
      ctx.beginPath();
      ctx.arc(neck[0], neck[1] - 20, 15, 0, 2 * Math.PI);
      ctx.fill();
      const el2 = limb(neck, P.sh, 38), hand = limb(el2, P.sh + P.el, 34);
      UI.draw.line(ctx, neck[0], neck[1], el2[0], el2[1], C.accent, 5);
      UI.draw.line(ctx, el2[0], el2[1], hand[0], hand[1], C.accent, 5);
      UI.draw.dot(ctx, el2[0], el2[1], 3.5, '#fff');
      UI.draw.text(ctx, `${L({ en: 'shoulder', mn: 'мөр', ja: '肩' })} ${Math.round(P.sh)}° · ${L({ en: 'elbow', mn: 'тохой', ja: 'ひじ' })} ${Math.round(P.el)}°`, 12, 18, C.accent, { size: 11 });
      // graph of the shoulder channel, sharing the time axis with the NLA below
      M = { x0: 60, w: W - 74, gy0: ground + 16 };
      const X = (f) => M.x0 + ((f - 1) / (END - 1)) * M.w;
      const gy0 = ground + 26, gy1 = gy0 + H * 0.24, GY = (v) => gy1 - ((v + 130) / 280) * (gy1 - gy0);
      UI.draw.text(ctx, L({ en: 'shoulder', mn: 'мөр', ja: '肩' }), M.x0 - 6, (gy0 + gy1) / 2, C.dim, { size: 10, align: 'right' });
      UI.draw.line(ctx, M.x0, GY(-90), M.x0 + M.w, GY(-90), C.grid, 1);
      [['walk', 'rgba(255,255,255,.3)', [4, 4]], ['res', C.accent, null]].forEach(([which, col, dash]) => {
        ctx.strokeStyle = col;
        ctx.lineWidth = which === 'res' ? 2 : 1.2;
        ctx.setLineDash(dash || []);
        ctx.beginPath();
        for (let f = 1; f <= END; f += 0.5) {
          const v = which === 'walk' ? walk(f).sh : pose(f).sh, xx = X(f), yy = GY(v);
          f === 1 ? ctx.moveTo(xx, yy) : ctx.lineTo(xx, yy);
        }
        ctx.stroke();
        ctx.setLineDash([]);
      });
      // NLA tracks
      const ty = gy1 + 20, th = 36;
      const tracks = [
        { name: 'Wave', y: ty, s: S0, e: S1, col: 'rgba(61,155,255,', on: !st.mute },
        { name: 'Walk', y: ty + th + 6, s: 1, e: END, col: 'rgba(255,166,77,', on: true },
      ];
      tracks.forEach((tr) => {
        ctx.fillStyle = 'rgba(255,255,255,.04)';
        ctx.fillRect(M.x0, tr.y, M.w, th);
        UI.draw.text(ctx, tr.name, M.x0 - 6, tr.y + th / 2, tr.on ? C.text : C.dim, { size: 10, align: 'right' });
        ctx.fillStyle = tr.col + (tr.on ? '.35)' : '.1)');
        ctx.fillRect(X(tr.s), tr.y + 2, X(tr.e) - X(tr.s), th - 4);
        ctx.strokeStyle = tr.col + (tr.on ? '.9)' : '.3)');
        ctx.lineWidth = 1.2;
        ctx.strokeRect(X(tr.s), tr.y + 2, X(tr.e) - X(tr.s), th - 4);
        const label = tr.name === 'Walk' ? L({ en: 'Walk (24-frame action, repeated 5×)', mn: 'Walk (24 кадрын action, 5 удаа давтав)', ja: 'Walk（24フレームのアクションを5回くり返し）' }) : `Wave · ${st.mode === 'replace' ? 'Replace' : 'Combine'}${st.mute ? ' · muted' : ''}`;
        UI.draw.text(ctx, label, X(tr.s) + 6, tr.y + 11, tr.on ? '#fff' : C.dim, { size: 10 });
        if (tr.name === 'Walk') for (let r = 1; r < 5; r++) UI.draw.line(ctx, X(1 + r * 24), tr.y + 4, X(1 + r * 24), tr.y + th - 4, 'rgba(255,166,77,.5)', 1, [2, 3]);
      });
      // influence curve drawn inside the Wave strip
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let f = S0; f <= S1; f += 0.5) {
        const xx = X(f), yy = ty + th - 4 - weight(f) * (th - 24);
        f === S0 ? ctx.moveTo(xx, yy) : ctx.lineTo(xx, yy);
      }
      ctx.stroke();
      UI.draw.line(ctx, X(frame), gy0 - 6, X(frame), ty + 2 * th + 8, C.cyan, 1.5);
      UI.draw.text(ctx, String(frame), X(frame), gy0 - 12, C.cyan, { size: 10, align: 'center', bg: C.bg });
      UI.draw.text(ctx, L({ en: 'bottom track first, each track above blends onto the result', mn: 'доод трекээс эхэлж, дээрх трек бүр үр дүн дээр холилдоно', ja: '下のトラックから順に、上のトラックが結果に重なる' }), M.x0, ty + 2 * th + 22, C.dim, { size: 10 });
      const key = JSON.stringify(st) + frame;
      if (key !== lastKey) {
        lastKey = key;
        const k = weight(frame), wv = walk(frame), wa = wave(frame);
        w.readout.innerHTML =
          `<div class="calc wrap">${L({ en: 'frame', mn: 'кадр', ja: 'フレーム' })} ${frame}: ${L({ en: 'Wave weight', mn: 'Wave-ийн жин', ja: 'Wave の重み' })} w = ${L({ en: 'influence × blend ramp', mn: 'influence × blend налуу', ja: '影響 × ブレンドの傾斜' })} = <b>${f2(k)}</b></div>` +
          `<div class="calc wrap">${st.mode === 'replace' ? `Replace: v = lerp(${L({ en: 'below', mn: 'доорх', ja: '下' })}, ${L({ en: 'strip', mn: 'strip', ja: 'ストリップ' })}, w)` : `Combine: v = ${L({ en: 'below', mn: 'доорх', ja: '下' })} + (${L({ en: 'strip', mn: 'strip', ja: 'ストリップ' })} − ${L({ en: 'rest', mn: 'rest', ja: 'レスト' })}) · w`}</div>` +
          `<div class="calc wrap">${L({ en: 'shoulder', mn: 'мөр', ja: '肩' })}: ${k ? (st.mode === 'replace' ? `lerp(${Math.round(wv.sh)}, ${Math.round(wa.sh)}, ${f2(k)})` : `${Math.round(wv.sh)} + (${Math.round(wa.sh)} − (−90)) · ${f2(k)}`) : Math.round(wv.sh)} = <b>${Math.round(P.sh)}°</b></div>` +
          `<div class="calc wrap muted">${L(
            st.mute
              ? { en: 'A muted track is skipped: only Walk plays. Muting is the quickest way to compare with and without a layer.', mn: 'Дуугүй трекийг алгасна: зөвхөн Walk тоглоно. Давхаргатай, давхаргагүйг харьцуулах хамгийн хурдан арга.', ja: 'ミュートしたトラックは飛ばされ、Walk だけが再生される。レイヤーのありなしを比べるいちばん速い方法。' }
              : st.mode === 'replace'
                ? { en: 'Replace takes over the channels the Wave action has (shoulder, elbow). The arm stops swinging while it waves, the legs keep walking because Wave has no leg keys.', mn: 'Replace нь Wave action-д байгаа сувгуудыг (мөр, тохой) булаана. Даллах үед гар савлахаа больж, Wave-д хөлний түлхүүр байхгүй тул хөл алхсаар.', ja: 'Replace は Wave アクションにあるチャンネル（肩、ひじ）を乗っ取る。手をふる間は腕のふりが止まり、Wave に脚のキーがないので脚は歩き続ける。' }
                : { en: 'Combine adds the Wave pose’s difference from the rest pose on top of Walk. The raised arm keeps the walk’s swing: layering, as an animator would add a gesture onto a cycle.', mn: 'Combine нь Wave pose-ын rest pose-оос ялгааг Walk дээр нэмнэ. Өргөсөн гар алхааны савлалтаа хадгална: аниматор цикл дээр дохио нэмдэг шиг давхарлалт.', ja: 'Combine は Wave のポーズのレストポーズとの差を Walk の上に足す。上げた腕に歩きのふりが残る。サイクルの上に身ぶりを重ねる、アニメーターの重ね方。' }
          )}</div>`;
      }
    });
  }

  // ------------------------------------------------------------------ text
  const body = {
    en: `
<h2>The Graph Editor: every channel is a chain of Bézier curves</h2>
<p>Chapter {{#animation}} showed that a keyframe stores one value at one frame, and that interpolation fills the frames between. The <strong>Graph Editor</strong> shows exactly how. Each animated property (one channel, such as Z Location) is an <strong>F-curve</strong>: value up, frame across. Between two keys the curve is a cubic Bézier, the same curve as in chapter {{#curves}}, with four control points:</p>
<p class="eq">P₀ = key, P₁ = its right handle, P₂ = the next key’s left handle, P₃ = the next key</p>
<p>The only twist is that both coordinates are Bézier: frame x(t) and value y(t). To get the value at frame 37, Blender first solves x(t) = 37 for t, then evaluates y(t). That only works if x(t) never goes backwards in time, which is why a handle can never reach past the neighbouring key: Blender shortens it.</p>
<p>The handles set the slope of the curve, and the slope is the <strong>speed</strong>. A flat handle means the object is momentarily at rest. A steep one means it is moving fast. Most of the time Blender places the handles for you, using the key’s <strong>handle type</strong>.</p>
<div data-w="fcurve"></div>
${box('try', 'en', `<ul><li>Keys 2 and 3 are at the same height: a hold. Select key 2 and switch it to <b>Auto</b>. The curve now rises above 8 and drops back, and the readout shows by how much. This is the classic accidental <b>overshoot</b>; <b>Auto Clamped</b> exists to prevent it.</li>
<li>Try <b>Vector</b>: straight lines and sharp corners, and the object moves at constant speed and then stops abruptly.</li>
<li>Drag one handle of a key: it becomes <b>Aligned</b>. Switch to <b>Free</b> and drag the two handles apart to make a sharp bounce.</li>
<li>Try the <b>modifiers</b>: Cycles repeats, Noise shakes, Stepped holds. None of them changes the keys.</li></ul>`)}

<h2>Timing and spacing</h2>
<p>Animators split a movement into two separate decisions:</p>
<ul><li><strong>Timing</strong>: how many frames the action takes. That is where the keys sit along the time axis. Twelve frames at 24 fps is half a second.</li>
<li><strong>Spacing</strong>: how the distance is shared out between those frames. That is the <em>shape</em> of the curve between the keys. Wide spacing is fast, close spacing is slow, and the slope of the F-curve is the spacing.</li></ul>
<p>Most of the life of a movement is in its spacing. Real objects have mass, so they take time to get going (<strong>slow out</strong>) and to come to a stop (<strong>slow in</strong>). Two classic tools build on this: <strong>overshoot</strong>, going past the target and settling back, gives weight, and a <strong>hold</strong> (two keys with the same value) gives the eye time to read a pose. Change the timing and an action looks heavy or light; change the spacing and it looks mechanical or alive.</p>
<div data-w="spacing"></div>
${box('try', 'en', `<ul><li>Keep 12 frames and switch between <b>Even</b> and <b>Slow out + in</b>. Same timing, very different feel. The spacing chart is what animators draw next to their keys.</li>
<li>Now keep <b>Slow out + in</b> and change the timing from 6 to 36 frames: snappy and light at first, slow and heavy at the end.</li>
<li>In the curve, compare the steep part (big steps) with the flat ends (small steps): the slope <em>is</em> the spacing.</li></ul>`)}

<h2>Modifiers and extrapolation</h2>
<p>An F-curve can also have <strong>modifiers</strong>, which change the evaluated curve without touching the keys, much like mesh modifiers. <strong>Cycles</strong> repeats the keyed section, for walk cycles, spinning wheels or a blinking light. <strong>Noise</strong> adds random wobble, for camera shake or idle movement. <strong>Stepped</strong> holds values for a number of frames, for the choppy look of stop-motion or anime “on twos”. <strong>Extrapolation</strong> decides what happens before the first and after the last key: <em>Constant</em> holds the end values (the default), <em>Linear</em> continues at the last slope.</p>

<h2>Actions and the NLA: clips you can layer</h2>
<p>All the F-curves of one object are stored together in an <strong>Action</strong>. An action is a data-block (chapter {{#blender}}), so it can be shared, renamed and reused: <em>Walk</em>, <em>Run</em>, <em>Wave</em>. Like any data-block, an action with no users is deleted when you save, unless it has a fake user. This is the usual reason animations “disappear”.</p>
<p>The <strong>NLA editor</strong> (Non-Linear Animation) treats actions like clips in a video editor. Each action becomes a <strong>strip</strong> on a <strong>track</strong>, and strips can be moved, scaled, repeated and faded. Tracks are evaluated from the bottom up, and each strip blends onto the result of the tracks below it:</p>
<ul><li><strong>Replace</strong>: v = lerp(below, strip, w). It takes over the channels the strip has, and channels it does not have pass through.</li>
<li><strong>Combine</strong>: v = below + (strip − rest)·w. It adds the strip’s difference from the rest pose (for rotations, it combines them as quaternions). This is the mode for layering a gesture on top of a cycle.</li>
<li>w is the strip’s <strong>influence</strong>, times a ramp from its <strong>Blend In / Out</strong> frames, so that strips fade in and out instead of popping.</li></ul>
<div data-w="nla"></div>
${box('try', 'en', `<ul><li>Watch frames 40–90 with <b>Replace</b>: the arm stops swinging and waves, then goes back to walking. The legs never stop, because Wave has no leg keys.</li>
<li>Switch to <b>Combine</b>: the raised arm keeps the walk’s swing on top of the wave.</li>
<li>Set Blend In / Out to 0: the arm snaps into the wave in one frame. Raise it to 20 for a slow, lazy wave. Lower <b>Influence</b> to 0.5 for a half-hearted one.</li></ul>`)}
${box('blender', 'en', `<ul><li><b>Graph Editor</b>: <kbd>Ctrl</kbd>+<kbd>Tab</kbd> from the Dope Sheet. <kbd>V</kbd> handle type, <kbd>T</kbd> interpolation (including easing presets such as Back, Bounce, Elastic), <kbd>Shift</kbd>+<kbd>E</kbd> extrapolation (Constant, Linear, Make Cyclic). <kbd>Home</kbd> frames everything, and the <i>Normalize</i> button scales all curves to −1…1 for comparison.</li>
<li>Sidebar (<kbd>N</kbd>) ▸ <b>Modifiers</b> tab: Add Modifier ▸ Cycles, Noise, Stepped Interpolation, Generator, Envelope, Limits.</li>
<li>Set the default for new keys in Preferences ▸ Animation ▸ F-Curves: interpolation and handle type.</li>
<li><b>Dope Sheet ▸ Action Editor</b>: the action’s name, the shield icon (fake user), and <b>Push Down</b>, which moves the action into the NLA as a strip.</li>
<li><b>NLA editor</b>: <kbd>Shift</kbd>+<kbd>A</kbd> adds an action strip, <kbd>Tab</kbd> enters tweak mode to edit a strip’s keys, and the sidebar (<kbd>N</kbd>) ▸ Strip has Blending, Influence (which can itself be keyed), Blend In/Out, Repeat and Scale.</li>
<li>To see spacing in the viewport: Object Properties ▸ <b>Motion Paths</b> ▸ Calculate draws the path with a dot per frame.</li></ul>`)}
${box('key', 'en', `<p>An F-curve is a chain of cubic Béziers in (frame, value): P₀ and P₃ are keys, P₁ and P₂ handles, solved for t at each frame. Handle types place the handles: Auto Clamped stays flat at peaks and holds (no overshoot), Auto can overshoot, Vector makes corners, Aligned and Free are set by hand. Timing is where keys sit in time; spacing is the curve’s slope between them, and gives weight through slow in/out and overshoot. Modifiers (Cycles, Noise, Stepped) change the result but not the keys. Actions are data-blocks of F-curves; the NLA layers them as strips, blended bottom-up with Replace (lerp) or Combine (add the difference from rest), weighted by influence and blend in/out.</p>`)}`,

    mn: `
<h2>Graph Editor: суваг бүр Безье муруйн гинж</h2>
<p>{{#animation}}-р бүлэгт түлхүүр кадр нэг кадр дээр нэг утга хадгалж, интерполяц хоорондох кадрыг дүүргэдгийг үзсэн. <strong>Graph Editor</strong> яг яаж гэдгийг харуулна. Хөдөлгөөнт шинж бүр (нэг суваг, жишээ нь Z Location) нь <strong>F-curve</strong>: утга дээш, кадр хөндлөн. Хоёр түлхүүрийн хооронд муруй нь {{#curves}}-р бүлгийнхтэй ижил куб Безье бөгөөд дөрвөн хяналтын цэгтэй:</p>
<p class="eq">P₀ = түлхүүр, P₁ = түүний баруун бариул, P₂ = дараагийн түлхүүрийн зүүн бариул, P₃ = дараагийн түлхүүр</p>
<p>Ганц ялгаа нь хоёр координат хоёулаа Безье: кадр x(t) ба утга y(t). 37-р кадрын утгыг авахын тулд Blender эхлээд x(t) = 37-г t-ээр бодоод, дараа нь y(t)-г тооцно. Энэ нь x(t) цаг хугацаанд хэзээ ч ухрахгүй үед л ажиллана. Тиймээс бариул хөрш түлхүүрээс цааш хүрч чадахгүй: Blender түүнийг богиносгоно.</p>
<p>Бариул муруйн налууг тогтоох ба налуу нь <strong>хурд</strong>. Хэвтээ бариул объект түр зуур хөдөлгөөнгүй гэсэн үг. Эгц бол хурдан хөдөлж байна. Ихэнхдээ Blender түлхүүрийн <strong>бариулын төрөл</strong>ийг ашиглан бариулыг таны өмнөөс байрлуулна.</p>
<div data-w="fcurve"></div>
${box('try', 'mn', `<ul><li>2 ба 3-р түлхүүр ижил өндөрт: зогсолт. 2-р түлхүүрийг сонгоод <b>Auto</b> болго. Муруй 8-аас дээш гарч буцаж унах ба хэр их болохыг readout харуулна. Энэ бол санамсаргүй <b>overshoot</b>-ын сонгодог жишээ; <b>Auto Clamped</b> үүнээс сэргийлэхийн тулд бий.</li>
<li><b>Vector</b>-ыг турш: шулуун шугам, хурц булан; объект тогтмол хурдтай хөдлөөд гэнэт зогсоно.</li>
<li>Түлхүүрийн нэг бариулыг чир: <b>Aligned</b> болно. <b>Free</b> руу шилжиж хоёр бариулыг салгаж огцом ойлт хий.</li>
<li><b>Модификатор</b>-уудыг турш: Cycles давтана, Noise сэгсэрнэ, Stepped барина. Аль нь ч түлхүүрийг өөрчлөхгүй.</li></ul>`)}

<h2>Timing ба spacing</h2>
<p>Аниматорууд хөдөлгөөнийг хоёр тусдаа шийдвэрт хуваадаг:</p>
<ul><li><strong>Timing</strong>: үйлдэл хэдэн кадр үргэлжлэх вэ. Энэ нь түлхүүрүүд цагийн тэнхлэгийн хаана байх вэ. 24 fps-д арван хоёр кадр бол хагас секунд.</li>
<li><strong>Spacing</strong>: зай тэр кадруудын хооронд хэрхэн хуваагдах вэ. Энэ нь түлхүүрүүдийн хоорондох муруйн <em>хэлбэр</em>. Өргөн зай хурдан, ойр зай удаан, F-curve-ийн налуу нь spacing.</li></ul>
<p>Хөдөлгөөний амь ихэнхдээ spacing-д байдаг. Бодит объект масстай тул хөдөлж эхлэхэд (<strong>slow out</strong>) ба зогсоход (<strong>slow in</strong>) хугацаа ордог. Үүн дээр хоёр сонгодог хэрэгсэл тулгуурладаг: <strong>overshoot</strong>, зорилтоос хэтрээд буцаж тогтох нь жин өгнө, <strong>hold</strong> (ижил утгатай хоёр түлхүүр) нүдэнд pose-ыг унших хугацаа өгнө. Timing-ийг өөрчилбөл үйлдэл хүнд эсвэл хөнгөн харагдана; spacing-ийг өөрчилбөл механик эсвэл амьд харагдана.</p>
<div data-w="spacing"></div>
${box('try', 'mn', `<ul><li>12 кадрыг хэвээр үлдээгээд <b>Жигд</b> ба <b>Slow out + in</b>-ийн хооронд шилж. Timing ижил ч мэдрэмж тэс өөр. Spacing chart бол аниматорууд түлхүүрийнхээ хажууд зурдаг зүйл.</li>
<li>Одоо <b>Slow out + in</b>-ийг хэвээр үлдээж timing-ийг 6-аас 36 кадр болго: эхэндээ огцом, хөнгөн, эцэст нь удаан, хүнд.</li>
<li>Муруй дээр эгц хэсгийг (том алхам) хавтгай төгсгөлүүдтэй (жижиг алхам) харьцуул: налуу <em>нь</em> spacing.</li></ul>`)}

<h2>Модификатор ба extrapolation</h2>
<p>F-curve мөн <strong>модификатор</strong>той байж болох ба тэд түлхүүрт хүрэлгүйгээр тооцоолсон муруйг өөрчилнө, мешийн модификатор шиг. <strong>Cycles</strong> түлхүүртэй хэсгийг давтана: алхааны цикл, эргэх дугуй, анивчих гэрэл. <strong>Noise</strong> санамсаргүй чичиргээ нэмнэ: камерын сэгсрэлт, сул зогсох хөдөлгөөн. <strong>Stepped</strong> утгыг хэдэн кадраар барина: stop-motion эсвэл аниме «хоёроор»-ын тасалдсан харагдац. <strong>Extrapolation</strong> эхний түлхүүрээс өмнө, сүүлчийнхээс хойш юу болохыг шийднэ: <em>Constant</em> төгсгөлийн утгыг барина (анхдагч), <em>Linear</em> сүүлчийн налуугаар үргэлжлүүлнэ.</p>

<h2>Action ба NLA: давхарлаж болох клип</h2>
<p>Нэг объектын бүх F-curve нэг <strong>Action</strong>-д хамт хадгалагдана. Action бол data-block ({{#blender}}-р бүлэг) тул хуваалцаж, нэрийг нь сольж, дахин ашиглаж болно: <em>Walk</em>, <em>Run</em>, <em>Wave</em>. Бусад data-block шиг хэрэглэгчгүй action хадгалахад устна, fake user байхгүй бол. Анимейшн «алга болдог» ердийн шалтгаан энэ.</p>
<p><strong>NLA засварлагч</strong> (Non-Linear Animation) action-уудыг видео засварлагчийн клип шиг авч үзнэ. Action бүр <strong>трек</strong> дээрх <strong>strip</strong> болох ба strip-ийг зөөж, сунгаж, давтаж, бүдгэрүүлж болно. Трекүүд доороосоо дээш тооцоологдох ба strip бүр доорх трекүүдийн үр дүн дээр холилдоно:</p>
<ul><li><strong>Replace</strong>: v = lerp(доорх, strip, w). Strip-д байгаа сувгуудыг булааж авах ба байхгүй сувгууд нэвтэрч өнгөрнө.</li>
<li><strong>Combine</strong>: v = доорх + (strip − rest)·w. Strip-ийн rest pose-оос ялгааг нэмнэ (эргэлтийн хувьд кватернион болгон нийлүүлнэ). Цикл дээр дохио давхарлах горим.</li>
<li>w нь strip-ийн <strong>influence</strong>-ийг <strong>Blend In / Out</strong> кадраас гарсан налуугаар үржүүлсэн нь; ингэснээр strip гэнэт гарч ирэхгүй, аажмаар орж гарна.</li></ul>
<div data-w="nla"></div>
${box('try', 'mn', `<ul><li><b>Replace</b>-тэй 40–90-р кадрыг ажигла: гар савлахаа больж даллаад, дахин алхалт руу буцна. Wave-д хөлний түлхүүр байхгүй тул хөл хэзээ ч зогсохгүй.</li>
<li><b>Combine</b> руу шилж: өргөсөн гар даллах дээрээ алхааны савлалтаа хадгална.</li>
<li>Blend In / Out-ыг 0 болго: гар нэг кадрт даллах руу үсэрнэ. 20 болговол удаан, залхуу даллана. <b>Influence</b>-ийг 0.5 болговол хагас дутуу даллана.</li></ul>`)}
${box('blender', 'mn', `<ul><li><b>Graph Editor</b>: Dope Sheet-ээс <kbd>Ctrl</kbd>+<kbd>Tab</kbd>. <kbd>V</kbd> бариулын төрөл, <kbd>T</kbd> интерполяц (Back, Bounce, Elastic зэрэг easing бэлдцийг оруулаад), <kbd>Shift</kbd>+<kbd>E</kbd> extrapolation (Constant, Linear, Make Cyclic). <kbd>Home</kbd> бүгдийг харуулж, <i>Normalize</i> товч бүх муруйг харьцуулахад −1…1 болгоно.</li>
<li>Хажуугийн самбар (<kbd>N</kbd>) ▸ <b>Modifiers</b> таб: Add Modifier ▸ Cycles, Noise, Stepped Interpolation, Generator, Envelope, Limits.</li>
<li>Шинэ түлхүүрийн анхдагчийг Preferences ▸ Animation ▸ F-Curves-д тохируул: интерполяц ба бариулын төрөл.</li>
<li><b>Dope Sheet ▸ Action Editor</b>: action-ийн нэр, бамбайн дүрс (fake user), action-ыг NLA руу strip болгон шилжүүлэх <b>Push Down</b>.</li>
<li><b>NLA засварлагч</b>: <kbd>Shift</kbd>+<kbd>A</kbd> action strip нэмнэ, <kbd>Tab</kbd> strip-ийн түлхүүрийг засах tweak mode руу орно, хажуугийн самбар (<kbd>N</kbd>) ▸ Strip-д Blending, Influence (өөрөө түлхүүртэй байж болно), Blend In/Out, Repeat, Scale.</li>
<li>Viewport-д spacing харах: Object Properties ▸ <b>Motion Paths</b> ▸ Calculate кадр бүрт цэгтэй замыг зурна.</li></ul>`)}
${box('key', 'mn', `<p>F-curve бол (кадр, утга) дахь куб Безьегийн гинж: P₀, P₃ түлхүүр, P₁, P₂ бариул, кадр бүрт t-ээр бодогдоно. Бариулын төрөл бариулыг байрлуулна: Auto Clamped оргил ба зогсолтод хэвтээ (overshoot-гүй), Auto overshoot хийж болно, Vector булан үүсгэнэ, Aligned ба Free гараар. Timing бол түлхүүр цагт хаана байх; spacing нь тэдний хоорондох муруйн налуу бөгөөд slow in/out ба overshoot-оор жин өгнө. Модификатор (Cycles, Noise, Stepped) үр дүнг өөрчлөх ч түлхүүрийг өөрчлөхгүй. Action бол F-curve-ийн data-block; NLA тэднийг strip болгон давхарлаж, доороос дээш Replace (lerp) эсвэл Combine (rest-ээс ялгааг нэмэх)-аар influence ба blend in/out-аар жигнэн холино.</p>`)}`,

    ja: `
<h2>グラフエディター：どのチャンネルもベジェ曲線の連なり</h2>
<p>第{{#animation}}章で、キーフレームは1つのフレームに1つの値を保存し、補間がその間のフレームを埋めることを見ました。<strong>グラフエディター</strong>は、それがどう行われるかをそのまま見せます。アニメーションする各プロパティ（1つのチャンネル、たとえば Z位置）は<strong>Fカーブ</strong>で、縦が値、横がフレームです。2つのキーの間のカーブは、第{{#curves}}章と同じ3次ベジェで、4つの制御点を持ちます：</p>
<p class="eq">P₀ = キー、P₁ = その右ハンドル、P₂ = 次のキーの左ハンドル、P₃ = 次のキー</p>
<p>ひとつだけちがうのは、両方の座標がベジェだということ。フレーム x(t) と値 y(t) です。37フレーム目の値を得るには、Blenderはまず x(t) = 37 を t について解き、それから y(t) を計算します。これは x(t) が時間を逆戻りしないときだけうまくいくので、ハンドルはとなりのキーより先には届きません。Blenderが短くします。</p>
<p>ハンドルはカーブの傾きを決め、傾きは<strong>速さ</strong>です。水平なハンドルは、物体が一瞬止まっていることを意味します。急なら速く動いています。たいていはBlenderが、キーの<strong>ハンドルタイプ</strong>を使ってハンドルを置いてくれます。</p>
<div data-w="fcurve"></div>
${box('try', 'ja', `<ul><li>キー2と3は同じ高さ：静止（ホールド）です。キー2を選んで <b>Auto</b> に。カーブが8より上に出てから戻り、どれだけ越えたかが表示されます。これがよくある意図しない<b>オーバーシュート</b>。<b>Auto Clamped</b> はそれを防ぐためにあります。</li>
<li><b>Vector</b> を試すと、直線と角。物体は一定の速さで動き、急に止まります。</li>
<li>キーのハンドルを1本ドラッグすると <b>Aligned</b> になります。<b>Free</b> にして2本を折り曲げると、鋭いバウンドが作れます。</li>
<li><b>モディファイアー</b>も試しましょう。Cycles はくり返し、Noise はゆらし、Stepped は止める。どれもキーは変えません。</li></ul>`)}

<h2>タイミングとスペーシング</h2>
<p>アニメーターは、動きを2つの別々の決定に分けます：</p>
<ul><li><strong>タイミング</strong>：動作に何フレームかけるか。キーが時間軸のどこにあるか、ということ。24 fpsで12フレームなら0.5秒。</li>
<li><strong>スペーシング</strong>：その距離をフレームにどう配分するか。キーの間のカーブの<em>形</em>です。間隔が広いと速く、狭いと遅い。Fカーブの傾きがスペーシングです。</li></ul>
<p>動きの生き生きした感じの大部分はスペーシングにあります。本物の物体には質量があるので、動き出すのに時間がかかり（<strong>スローアウト</strong>）、止まるのにも時間がかかります（<strong>スローイン</strong>）。これをもとにした古典的な道具が2つ。目標を越えて戻る<strong>オーバーシュート</strong>は重さを与え、<strong>ホールド</strong>（同じ値の2つのキー）は目がポーズを読む時間を与えます。タイミングを変えると動作は重くも軽くも見え、スペーシングを変えると機械的にも生き生きとも見えます。</p>
<div data-w="spacing"></div>
${box('try', 'ja', `<ul><li>12フレームのまま、<b>均等</b>と<b>アウト＋イン</b>を切りかえてみましょう。タイミングは同じでも、感じはまったくちがいます。スペーシングチャートは、アニメーターがキーの横に描くものです。</li>
<li>次に<b>アウト＋イン</b>のまま、タイミングを6から36フレームに。はじめはきびきびと軽く、最後はゆっくり重く。</li>
<li>カーブで、急な部分（大きな間隔）と平らな両端（小さな間隔）を比べましょう。傾きこそがスペーシングです。</li></ul>`)}

<h2>モディファイアーと外挿</h2>
<p>Fカーブには<strong>モディファイアー</strong>もつけられます。メッシュのモディファイアーと同じように、キーにふれずに評価結果のカーブを変えます。<strong>Cycles</strong> はキーのある区間をくり返します。歩きのサイクル、回る車輪、点滅する光に。<strong>Noise</strong> はランダムなゆれを足します。カメラのゆれや待機の動きに。<strong>Stepped</strong> は値を何フレームか保ちます。ストップモーションやアニメの「2コマ打ち」のかくかくした見た目に。<strong>外挿</strong>は最初のキーより前と最後のキーより後に何が起きるかを決めます。<em>一定</em>は端の値を保ち（既定）、<em>リニア</em>は最後の傾きのまま続けます。</p>

<h2>アクションとNLA：重ねられるクリップ</h2>
<p>1つのオブジェクトのFカーブはすべて、1つの<strong>アクション</strong>にまとめて保存されます。アクションはデータブロック（第{{#blender}}章）なので、共有し、名前を変え、再利用できます：<em>Walk</em>、<em>Run</em>、<em>Wave</em>。ほかのデータブロックと同じく、ユーザーのいないアクションは、フェイクユーザーがなければ保存のときに消えます。アニメーションが「消える」いちばんよくある理由です。</p>
<p><strong>NLAエディター</strong>（ノンリニアアニメーション）は、アクションを動画編集のクリップのように扱います。各アクションは<strong>トラック</strong>上の<strong>ストリップ</strong>になり、移動、伸縮、くり返し、フェードができます。トラックは下から順に評価され、各ストリップは下のトラックの結果に混ざります：</p>
<ul><li><strong>Replace</strong>：v = lerp(下, ストリップ, w)。ストリップが持つチャンネルを乗っ取り、持たないチャンネルはそのまま通る。</li>
<li><strong>Combine</strong>：v = 下 + (ストリップ − レスト)·w。ストリップのレストポーズとの差を足す（回転はクォータニオンとして合成）。サイクルの上に身ぶりを重ねるためのモード。</li>
<li>w はストリップの<strong>影響</strong>に、<strong>ブレンドイン／アウト</strong>のフレームから作る傾斜を掛けたもの。だからストリップはぱっと切りかわらず、フェードで出入りする。</li></ul>
<div data-w="nla"></div>
${box('try', 'ja', `<ul><li><b>Replace</b> で40〜90フレームを見ましょう。腕はふるのをやめて手をふり、また歩きに戻ります。Wave には脚のキーがないので、脚は止まりません。</li>
<li><b>Combine</b> にすると、上げた腕が手をふりながらも歩きのふりを保ちます。</li>
<li>ブレンドイン／アウトを0にすると、腕は1フレームで手ふりに飛びます。20にするとゆっくりけだるい手ふりに。<b>影響</b>を0.5にすると、気のない手ふりに。</li></ul>`)}
${box('blender', 'ja', `<ul><li><b>グラフエディター</b>：ドープシートから <kbd>Ctrl</kbd>+<kbd>Tab</kbd>。<kbd>V</kbd> ハンドルタイプ、<kbd>T</kbd> 補間（Back、Bounce、Elastic などのイージングのプリセットを含む）、<kbd>Shift</kbd>+<kbd>E</kbd> 外挿（一定、リニア、循環にする）。<kbd>Home</kbd> で全体表示、<i>正規化</i>ボタンで全カーブを −1…1 にそろえて比べられる。</li>
<li>サイドバー（<kbd>N</kbd>）▸ <b>モディファイアー</b>タブ：モディファイアーを追加 ▸ Cycles、Noise、Stepped Interpolation、Generator、Envelope、Limits。</li>
<li>新しいキーの既定はプリファレンス ▸ アニメーション ▸ Fカーブで設定：補間とハンドルタイプ。</li>
<li><b>ドープシート ▸ アクションエディター</b>：アクションの名前、盾のアイコン（フェイクユーザー）、アクションをNLAのストリップに移す<b>プッシュダウン</b>。</li>
<li><b>NLAエディター</b>：<kbd>Shift</kbd>+<kbd>A</kbd> でアクションストリップを追加、<kbd>Tab</kbd> で微調整モードに入りストリップのキーを編集、サイドバー（<kbd>N</kbd>）▸ ストリップに ブレンド、影響（それ自体もキーにできる）、ブレンドイン／アウト、リピート、スケール。</li>
<li>ビューポートでスペーシングを見るには：オブジェクトプロパティ ▸ <b>モーションパス</b> ▸ 計算 で、1フレームごとに点のある軌跡が描かれる。</li></ul>`)}
${box('key', 'ja', `<p>Fカーブは (フレーム, 値) での3次ベジェの連なり。P₀ と P₃ がキー、P₁ と P₂ がハンドルで、各フレームで t について解く。ハンドルタイプがハンドルを置く：Auto Clamped は山とホールドで水平（オーバーシュートなし）、Auto はオーバーシュートしうる、Vector は角を作る、Aligned と Free は手で。タイミングはキーの時間上の位置、スペーシングはその間のカーブの傾きで、スローイン／アウトとオーバーシュートで重さを出す。モディファイアー（Cycles、Noise、Stepped）は結果を変えるがキーは変えない。アクションはFカーブのデータブロックで、NLAはそれをストリップとして重ね、下から順に Replace（lerp）か Combine（レストからの差を足す）で、影響とブレンドイン／アウトの重みで混ぜる。</p>`)}`,
  };

  APP.chapter({
    id: 'timing',
    num: 19,
    part: 2,
    title: { en: 'Animation in practice: Graph Editor, timing & NLA', mn: 'Анимейшн практикт: Graph Editor, timing ба NLA', ja: 'アニメーションの実際：グラフエディター、タイミング、NLA' },
    lead: {
      en: 'What the handles in the Graph Editor really do, why Auto handles overshoot, how timing and spacing make motion feel heavy or alive, and how actions are layered as strips in the NLA.',
      mn: 'Graph Editor дахь бариул яг юу хийдэг, Auto бариул яагаад overshoot хийдэг, timing ба spacing хөдөлгөөнийг хэрхэн хүнд эсвэл амьд мэдрэгдүүлдэг, action-уудыг NLA-д strip болгон хэрхэн давхарладаг вэ.',
      ja: 'グラフエディターのハンドルが本当は何をしているか、Autoハンドルがなぜオーバーシュートするか、タイミングとスペーシングが動きを重くも生き生きともさせる仕組み、アクションをNLAでストリップとして重ねる方法。',
    },
    blurb: { en: 'F-curves as Béziers, handle types & overshoot, timing vs spacing, modifiers, actions & NLA blending.', mn: 'Безье болох F-curve, бариулын төрөл ба overshoot, timing ба spacing, модификатор, action ба NLA холилт.', ja: 'ベジェとしてのFカーブ・ハンドルタイプとオーバーシュート・タイミングとスペーシング・モディファイアー・アクションとNLA。' },
    body,
    widgets: { fcurve, spacing, nla },
  });
})();
