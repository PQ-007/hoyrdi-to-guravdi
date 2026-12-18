(function () {
  const { UI, L, box } = APP;
  const C = UI.C;
  const h = UI.h;
  const f2 = (v) => UI.f(v, 2);

  // ------------------------------------------------------------------ widget: integrators on a spring
  const INTS = [
    { id: 'exact', col: '#6b717b', name: { en: 'exact answer', mn: 'яг хариу', ja: '厳密解' } },
    { id: 'euler', col: '#ff4f6a', name: { en: 'explicit Euler', mn: 'шууд Эйлер', ja: '陽的オイラー' } },
    { id: 'semi', col: '#ffa64d', name: { en: 'semi-implicit Euler', mn: 'хагас далд Эйлер', ja: '半陰的オイラー' } },
    { id: 'verlet', col: '#3d9bff', name: { en: 'Verlet', mn: 'Верле', ja: 'ベルレ' } },
  ];
  function integrator(el) {
    const w = UI.frame(el, { aspect: 1.2 });
    let k = 20, sps = 24, data = null;
    UI.slider(w.controls, { label: { en: 'Spring stiffness k', mn: 'Пүршний хатуулаг k', ja: 'ばねの硬さ k' }, min: 2, max: 80, step: 1, digits: 0, value: k, onInput: (v) => ((k = v), (data = null)) });
    UI.slider(w.controls, {
      label: { en: 'Steps per second (fps × substeps)', mn: 'Секундэд хийх алхам (fps × substep)', ja: '1秒あたりのステップ数（fps × サブステップ）' },
      min: Math.log10(6), max: Math.log10(240), step: 0.01, value: Math.log10(sps), format: (x) => String(Math.round(10 ** x)),
      onInput: (x) => ((sps = Math.round(10 ** x)), (data = null)),
    });
    const T = 8;
    function run() {
      const dt = 1 / sps, n = Math.ceil(T / dt), om = Math.sqrt(k);
      const out = {};
      const energy = (x, v) => 0.5 * v * v + 0.5 * k * x * x;
      for (const it of INTS) {
        const xs = [];
        let x = 1, v = 0, xE = 1, xp = Math.cos(-om * dt); // Verlet needs the previous position
        for (let i = 0; i <= n; i++) {
          if (it.id === 'exact') {
            x = Math.cos(om * i * dt);
            v = -om * Math.sin(om * i * dt);
          }
          xs.push(x);
          if (it.id === 'euler') {
            const a = -k * x;
            x += v * dt;
            v += a * dt;
          } else if (it.id === 'semi') {
            v += -k * x * dt;
            x += v * dt;
          } else if (it.id === 'verlet') {
            const xn = 2 * x - xp - k * x * dt * dt;
            v = (xn - xp) / (2 * dt); // the velocity at x, from its two neighbours
            xE = x;
            xp = x;
            x = xn;
          }
          if (!isFinite(x) || Math.abs(x) > 1e6) x = Math.sign(x || 1) * 1e6;
        }
        out[it.id] = { xs, E: energy(it.id === 'verlet' ? xE : x, v) / energy(1, 0) };
      }
      return { dt, n, out };
    }
    let t0 = performance.now() / 1000, lastKey = '';
    APP.anim(el, (now) => {
      if (!data) data = run();
      const g = w.g, ctx = g.ctx, W = g.w, H = g.h;
      g.begin(C.bg);
      const t = (now - t0) % (T + 1);
      const tt = Math.min(t, T), idx = Math.min(data.n, Math.floor(tt / data.dt));
      // top: four masses on springs
      const rowH = Math.min(30, (H * 0.42) / 4), cx = W * 0.5, amp = W * 0.2;
      INTS.forEach((it, r) => {
        const y = 14 + rowH * (r + 0.5), x = clamp(data.out[it.id].xs[idx], -2.2, 2.2);
        const px = cx + x * amp;
        UI.draw.line(ctx, 12, y - rowH * 0.35, 12, y + rowH * 0.35, C.dim, 2);
        // zig-zag spring from the wall to the mass
        ctx.strokeStyle = 'rgba(255,255,255,.35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        const segs = 14;
        for (let i = 0; i <= segs; i++) {
          const sx = 12 + ((px - 12 - 9) * i) / segs, sy = y + (i % 2 ? -1 : 1) * (i && i < segs ? rowH * 0.2 : 0);
          i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy);
        }
        ctx.stroke();
        ctx.fillStyle = it.col;
        ctx.fillRect(px - 9, y - rowH * 0.32, 18, rowH * 0.64);
        UI.draw.text(ctx, L(it.name), W - 8, y, it.col, { size: 11, align: 'right' });
      });
      UI.draw.line(ctx, cx, 10, cx, 14 + rowH * 4, C.grid2, 1, [3, 3]);
      // bottom: x(t) for all four
      const gy0 = 22 + rowH * 4 + 14, gy1 = H - 16, gx0 = 30, gx1 = W - 10;
      const X = (s) => gx0 + (s / T) * (gx1 - gx0), Y = (x) => (gy0 + gy1) / 2 - clamp(x, -2.4, 2.4) * ((gy1 - gy0) / 4.8);
      for (const v of [-2, -1, 0, 1, 2]) {
        UI.draw.line(ctx, gx0, Y(v), gx1, Y(v), v ? C.grid : C.grid2, 1);
        UI.draw.text(ctx, String(v), gx0 - 6, Y(v), C.dim, { size: 10, align: 'right' });
      }
      for (const it of INTS) {
        const xs = data.out[it.id].xs;
        ctx.strokeStyle = it.col;
        ctx.lineWidth = it.id === 'exact' ? 3 : 1.6;
        ctx.beginPath();
        xs.forEach((x, i) => (i ? ctx.lineTo(X(i * data.dt), Y(x)) : ctx.moveTo(X(0), Y(x))));
        ctx.stroke();
        if (sps <= 40) xs.forEach((x, i) => i % 1 === 0 && Math.abs(x) < 2.4 && it.id !== 'exact' && UI.draw.dot(ctx, X(i * data.dt), Y(x), 1.6, it.col));
      }
      UI.draw.line(ctx, X(tt), gy0, X(tt), gy1, 'rgba(255,255,255,.4)', 1);
      UI.draw.text(ctx, 'x(t)', gx0 + 4, gy0 + 6, C.dim, { size: 10 });
      UI.draw.text(ctx, `${T} s`, gx1, gy1 + 9, C.dim, { size: 10, align: 'right' });
      const key = k + '|' + sps;
      if (key !== lastKey) {
        lastKey = key;
        const om = Math.sqrt(k), dt = data.dt;
        w.readout.innerHTML = `<div class="calc">Δt = 1/${sps} s, ω·Δt = <b>${f2(om * dt)}</b></div>` +
          INTS.slice(1).map((it) => {
            const E = data.out[it.id].E;
            return `<div class="calc"><span style="color:${it.col}">■</span> ${L({ en: `energy after ${T} s`, mn: `${T} с-ийн дараах энерги`, ja: `${T}秒後のエネルギー` })}: <b>${E > 1e4 ? '≫ 9999' : Math.round(E * 100)}%</b></div>`;
          }).join('') +
          `<div class="calc wrap muted">${L({ en: 'Exact: always 100%. Explicit Euler gains (1 + ω²Δt²) every step.', mn: 'Яг хариу: үргэлж 100%. Шууд Эйлер алхам бүрт (1 + ω²Δt²) дахин өсдөг.', ja: '厳密解は常に100%。陽的オイラーは1ステップごとに (1 + ω²Δt²) 倍に増える。' })}</div>`;
      }
    });
  }

  // ------------------------------------------------------------------ widget: cloth as particles + distance constraints
  function cloth(el) {
    const w = UI.frame(el, { aspect: 1.15, hint: { en: 'drag the cloth', mn: 'даавууг чир', ja: '布をドラッグ' } });
    const COLS = 17, ROWS = 12, REST = 0.055;
    let iters = 5, stiff = 1, pin = 'corners', shear = true, bend = false, wind = false, dirty = true;
    let P = [], S = [], grab = -1, gx = 0, gy = 0;
    const BALL = [0.8, 0.2, 0.17];
    UI.slider(w.controls, { label: { en: 'Quality steps (solver iterations)', mn: 'Quality steps (шийдлийн давталт)', ja: 'Quality Steps（反復回数）' }, min: 1, max: 40, step: 1, digits: 0, value: iters, onInput: (v) => (iters = v) });
    UI.slider(w.controls, { label: { en: 'Stiffness', mn: 'Хатуулаг', ja: '硬さ' }, min: 0.05, max: 1, step: 0.01, value: stiff, onInput: (v) => (stiff = v) });
    UI.seg(w.controls, { label: { en: 'Pin group', mn: 'Pin group (бэхэлгээ)', ja: 'ピン留め' }, options: [['corners', { en: '2 corners', mn: '2 булан', ja: '角2つ' }], ['top', { en: 'top edge', mn: 'дээд ирмэг', ja: '上端' }], ['none', { en: 'none', mn: 'байхгүй', ja: 'なし' }]], value: pin, onChange: (v) => ((pin = v), (dirty = true)) });
    UI.toggle(w.controls, { label: { en: 'Shear springs (diagonals)', mn: 'Shear пүрш (диагональ)', ja: 'せん断ばね（対角線）' }, value: shear, onChange: (v) => ((shear = v), (dirty = true)) });
    UI.toggle(w.controls, { label: { en: 'Bending springs (skip one)', mn: 'Bending пүрш (нэгийг алгасах)', ja: '曲げばね（1つ飛ばし）' }, value: bend, onChange: (v) => ((bend = v), (dirty = true)) });
    UI.toggle(w.controls, { label: { en: 'Wind', mn: 'Салхи', ja: '風' }, onChange: (v) => (wind = v) });
    UI.button(w.controls, { en: 'Reset', mn: 'Эхлүүлэх', ja: 'リセット' }, () => (dirty = true));
    const id = (i, j) => j * COLS + i;
    function reset() {
      P = [];
      S = [];
      const x0 = 0.8 - ((COLS - 1) * REST) / 2;
      for (let j = 0; j < ROWS; j++)
        for (let i = 0; i < COLS; i++) {
          const x = x0 + i * REST, y = 1.0 - j * REST;
          const pinned = (pin === 'corners' && j === 0 && (i === 0 || i === COLS - 1)) || (pin === 'top' && j === 0);
          P.push({ x, y, px: x, py: y, pin: pinned });
        }
      const add = (a, b, type) => S.push({ a, b, r: REST, type });
      for (let j = 0; j < ROWS; j++)
        for (let i = 0; i < COLS; i++) {
          if (i < COLS - 1) add(id(i, j), id(i + 1, j), 0);
          if (j < ROWS - 1) add(id(i, j), id(i, j + 1), 0);
          if (shear && i < COLS - 1 && j < ROWS - 1) add(id(i, j), id(i + 1, j + 1), 1), add(id(i + 1, j), id(i, j + 1), 1);
          if (bend && i < COLS - 2) add(id(i, j), id(i + 2, j), 2);
          if (bend && j < ROWS - 2) add(id(i, j), id(i, j + 2), 2);
        }
      S.forEach((s) => (s.r = s.type === 0 ? REST : s.type === 1 ? REST * Math.SQRT2 : REST * 2));
      dirty = false;
    }
    const lay = () => {
      const W = w.g.w, H = w.g.h, s = Math.min(W / 1.6, H / 1.05);
      return { s, X: (x) => (W - 1.6 * s) / 2 + x * s, Y: (y) => H - 6 - y * s, ix: (px) => (px - (W - 1.6 * s) / 2) / s, iy: (py) => (H - 6 - py) / s };
    };
    UI.pointer(w.canvas, {
      down: (x, y) => {
        const Lo = lay(), wx = Lo.ix(x), wy = Lo.iy(y);
        let best = 1e9;
        P.forEach((p, i) => {
          const d = Math.hypot(p.x - wx, p.y - wy);
          if (d < best) (best = d), (grab = i);
        });
        if (best > 0.08) grab = -1;
        gx = wx;
        gy = wy;
      },
      drag: (x, y) => {
        const Lo = lay();
        gx = Lo.ix(x);
        gy = Lo.iy(y);
      },
      up: () => (grab = -1),
    });
    let maxStrain = 0, lastKey = '';
    APP.anim(el, (now, dtRaw) => {
      if (dirty) reset();
      const dt = 1 / 60, G = -2.2;
      for (const p of P) {
        if (p.pin) continue;
        const vx = (p.x - p.px) * 0.995, vy = (p.y - p.py) * 0.995;
        p.px = p.x;
        p.py = p.y;
        const wx = wind ? 0.9 + 0.7 * Math.sin(now * 1.3 + p.y * 3) : 0;
        p.x += vx + wx * dt * dt;
        p.y += vy + G * dt * dt;
      }
      if (grab >= 0) {
        P[grab].x = gx;
        P[grab].y = gy;
      }
      for (let n = 0; n < iters; n++) {
        for (const s of S) {
          const a = P[s.a], b = P[s.b];
          const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-9;
          const k = (s.type === 2 ? 0.3 : 1) * stiff;
          const diff = ((d - s.r) / d) * 0.5 * k;
          const wa = a.pin || s.a === grab ? 0 : 1, wb = b.pin || s.b === grab ? 0 : 1;
          if (!wa && !wb) continue;
          const sum = wa + wb;
          a.x += (dx * diff * 2 * wa) / sum;
          a.y += (dy * diff * 2 * wa) / sum;
          b.x -= (dx * diff * 2 * wb) / sum;
          b.y -= (dy * diff * 2 * wb) / sum;
        }
        for (const p of P) {
          // collisions: the ball and the floor push points out
          const dx = p.x - BALL[0], dy = p.y - BALL[1], d = Math.hypot(dx, dy);
          if (d < BALL[2] + 0.012) {
            p.x = BALL[0] + (dx / d) * (BALL[2] + 0.012);
            p.y = BALL[1] + (dy / d) * (BALL[2] + 0.012);
          }
          if (p.y < 0.01) p.y = 0.01;
        }
      }
      const g = w.g, ctx = g.ctx, Lo = lay();
      g.begin(C.bg);
      UI.draw.line(ctx, Lo.X(0), Lo.Y(0), Lo.X(1.6), Lo.Y(0), C.dim, 1);
      UI.draw.dot(ctx, Lo.X(BALL[0]), Lo.Y(BALL[1]), BALL[2] * Lo.s, '#262a31', '#6b717b');
      maxStrain = 0;
      for (const s of S) {
        if (s.type === 2) continue;
        const a = P[s.a], b = P[s.b], d = Math.hypot(b.x - a.x, b.y - a.y), strain = (d - s.r) / s.r;
        if (s.type === 0) maxStrain = Math.max(maxStrain, strain);
        const t = clamp(strain / 0.25, 0, 1);
        ctx.strokeStyle = s.type === 1 ? `rgba(154,161,171,${0.12 + 0.3 * t})` : `rgb(${Math.round(180 + 75 * t)},${Math.round(185 - 105 * t)},${Math.round(190 - 120 * t)})`;
        ctx.lineWidth = s.type === 1 ? 0.6 : 1.1;
        ctx.beginPath();
        ctx.moveTo(Lo.X(a.x), Lo.Y(a.y));
        ctx.lineTo(Lo.X(b.x), Lo.Y(b.y));
        ctx.stroke();
      }
      P.forEach((p) => p.pin && UI.draw.dot(ctx, Lo.X(p.x), Lo.Y(p.y), 4, C.accent));
      if (grab >= 0) UI.draw.dot(ctx, Lo.X(P[grab].x), Lo.Y(P[grab].y), 6, null, '#fff');
      const key = iters + '|' + Math.round(maxStrain * 100) + '|' + S.length;
      if (key !== lastKey) {
        lastKey = key;
        w.readout.innerHTML = `<div class="calc">${L({ en: 'particles', mn: 'бөөм', ja: '粒子' })}: ${P.length} · ${L({ en: 'springs', mn: 'пүрш', ja: 'ばね' })}: ${S.length}</div>
          <div class="calc">${L({ en: 'constraint solves per frame', mn: 'кадр бүрийн хязгаарлалтын тооцоо', ja: '1フレームの拘束計算' })}: <b>${S.length * iters}</b></div>
          <div class="calc">${L({ en: 'worst stretch', mn: 'хамгийн их сунал', ja: '最大の伸び' })}: <b style="color:${maxStrain > 0.1 ? 'var(--x)' : 'var(--accent2)'}">${Math.round(maxStrain * 100)}%</b></div>`;
      }
    });
  }

  // ------------------------------------------------------------------ widget: tunnelling through a thin wall
  function tunnel(el) {
    const w = UI.frame(el, { aspect: 1.25 });
    let v = 30, th = 0.1, sub = 1, ccd = false, data = null;
    UI.slider(w.controls, { label: { en: 'Speed', mn: 'Хурд', ja: '速さ' }, min: 2, max: 80, step: 1, digits: 0, unit: ' m/s', value: v, onInput: (x) => ((v = x), (data = null)) });
    UI.slider(w.controls, { label: { en: 'Wall thickness', mn: 'Хананы зузаан', ja: '壁の厚さ' }, min: 0.02, max: 1, step: 0.01, unit: ' m', value: th, onInput: (x) => ((th = x), (data = null)) });
    UI.slider(w.controls, { label: { en: 'Substeps per frame (24 fps)', mn: 'Кадр бүрийн substep (24 fps)', ja: '1フレームのサブステップ（24 fps）' }, min: 1, max: 20, step: 1, digits: 0, value: sub, onInput: (x) => ((sub = x), (data = null)) });
    UI.toggle(w.controls, { label: { en: 'Continuous collision detection (sweep the step)', mn: 'Тасралтгүй мөргөлдөөн илрүүлэх (алхмыг шүүрдэх)', ja: '連続衝突検出（1ステップ分を掃引）' }, onChange: (x) => ((ccd = x), (data = null)) });
    const R = 0.15, WALL = 6, X0 = 0.5;
    function run() {
      const dt = 1 / (24 * sub), pts = [];
      let x = X0, vel = v, hit = false;
      for (let i = 0; i < 2000 && x < 12 && x > -1; i++) {
        pts.push(x);
        let nx = x + vel * dt;
        const lo = WALL - th / 2 - R, hi = WALL + th / 2 + R;
        if (!hit && vel > 0) {
          if (ccd && x <= lo && nx >= lo) {
            const t = (lo - x) / (nx - x);
            nx = lo - (1 - t) * vel * dt * 0.6;
            vel = -vel * 0.6;
            hit = true;
          } else if (nx > lo && nx < hi) {
            nx = lo;
            vel = -vel * 0.6;
            hit = true;
          }
        }
        x = nx;
      }
      return { pts, hit, step: v / (24 * sub), dt };
    }
    let lastKey = '';
    APP.anim(el, (now) => {
      if (!data) data = run();
      const g = w.g, ctx = g.ctx, W = g.w, H = g.h;
      g.begin(C.bg);
      const s = (W - 30) / 11.5, X = (x) => 15 + (x + 0.5) * s, y = H * 0.48;
      UI.draw.line(ctx, X(-0.5), y + R * s + 2, X(11), y + R * s + 2, C.grid2, 1);
      ctx.fillStyle = '#6b717b';
      ctx.fillRect(X(WALL - th / 2), y - H * 0.3, Math.max(1.5, th * s), H * 0.3 + R * s + 2);
      const pts = data.pts, n = pts.length;
      pts.forEach((x, i) => UI.draw.dot(ctx, X(x), y, R * s, null, i ? 'rgba(255,166,77,.35)' : 'rgba(255,255,255,.4)'));
      const k = Math.floor((now * 8) % (n + 6));
      if (k < n) UI.draw.dot(ctx, X(pts[k]), y, R * s, C.accent);
      for (let m = 0; m <= 10; m += 2) UI.draw.text(ctx, m + ' m', X(m), y + R * s + 14, C.dim, { size: 10, align: 'center' });
      UI.draw.text(ctx, data.hit ? L({ en: 'bounced', mn: 'ойсон', ja: '跳ね返った' }) : L({ en: 'went straight through!', mn: 'шууд нэвт гарлаа!', ja: '素通りした！' }), W / 2, 16, data.hit ? '#6fdc8c' : '#ff4f6a', { size: 13, align: 'center', weight: 600 });
      const key = v + '|' + th + '|' + sub + ccd;
      if (key !== lastKey) {
        lastKey = key;
        w.readout.innerHTML = `<div class="calc wrap">${L({ en: 'distance per step', mn: 'алхам бүрийн зай', ja: '1ステップの移動量' })} = v·Δt = ${v} / ${24 * sub} = <b>${f2(data.step)}</b> m</div>
          <div class="calc wrap">${L({ en: 'wall + ball', mn: 'хана + бөмбөг', ja: '壁＋球' })} = ${f2(th)} + 2·${R} = <b>${f2(th + 2 * R)}</b> m</div>
          <div class="calc wrap muted">${L({ en: 'If a single step is longer than that, the ball can jump from one side to the other without ever overlapping the wall.', mn: 'Нэг алхам үүнээс урт бол бөмбөг ханатай огт давхцалгүйгээр нэг талаас нөгөө тал руу үсэрч болно.', ja: '1ステップがこれより長いと、球は壁と一度も重ならずに反対側へ飛び越えてしまう。' })}</div>`;
      }
    });
  }

  // ------------------------------------------------------------------ text
  const body = {
    en: `
<h2>Simulation is stepping through time</h2>
<p>Keyframes (chapter {{#animation}}) say where things are. A <strong>simulation</strong> instead says <em>what rules</em> they follow and lets the computer work out where they end up. The state of every particle is its position and velocity. Each step, the simulator adds up the <strong>forces</strong> (gravity, springs, wind, collisions), turns them into acceleration with Newton’s a = F / m, and moves time forward by a small step Δt:</p>
<div class="eq">v ← v + a · Δt &nbsp;&nbsp;&nbsp; x ← x + v · Δt</div>
<p>That is all a physics engine does, millions of times. Two consequences matter in Blender. First, frame 100 depends on frame 99, which depends on 98… so a simulation must be played from the start, and the results are stored in a <strong>cache</strong>. Second, Δt is a choice: Blender’s timeline runs at 24 frames per second, and each frame can be split into several <strong>substeps</strong>. Smaller steps cost time but give better answers.</p>

<h2>Integrators: how to take a step</h2>
<p>The two lines above can be written in different orders, and the order matters. <strong>Explicit Euler</strong> moves the position with the <em>old</em> velocity. <strong>Semi-implicit Euler</strong> updates the velocity first and moves with the <em>new</em> one. <strong>Verlet</strong> skips velocity entirely: the next position is 2x − x<sub>previous</sub> + a·Δt². On paper the differences are tiny. On a spring they are not.</p>
<div data-w="integrator"></div>
${box('try', 'en', `<ul><li>Start at 24 steps per second. The red explicit Euler mass swings wider every cycle: the method <em>creates</em> energy out of nothing, and it explodes. The orange and blue ones keep the swing steady.</li>
<li>Raise the steps to 240: explicit Euler now stays close for a while, but its energy still creeps up. It needs ever smaller steps to stay usable.</li>
<li>Raise the <b>stiffness</b> with few steps: even the good methods fall apart once ω·Δt goes above 2. Stiff things (tight cloth, heavy stacks) are exactly what needs more substeps.</li></ul>`)}

<h2>Cloth: particles held together by springs</h2>
<p>A cloth simulation turns every vertex of the mesh into a particle, and every edge into a spring that wants to keep its rest length. <strong>Structural</strong> springs along the edges resist stretching, <strong>shear</strong> springs across the diagonals stop the squares from collapsing into diamonds, and <strong>bending</strong> springs that skip a vertex resist folding: stiff for leather, weak for silk.</p>
<p>Instead of forces, modern solvers (including the one below) often work with <strong>constraints</strong>: move the particles freely, then repeatedly nudge each pair back towards its rest distance. Each pass fixes one spring but disturbs its neighbours, so the solver loops several times per step. More loops give a stiffer, more accurate cloth, and in Blender that number is called <b>Quality Steps</b>.</p>
<div data-w="cloth"></div>
${box('try', 'en', `<ul><li>Grab the cloth and pull. The red springs are stretched more than 10–25%.</li>
<li>Lower <b>Quality steps</b> to 1: the cloth sags like rubber. With 1 pass per frame the correction cannot travel from the pins down to the hem in time. At 20 it hangs like fabric.</li>
<li>Turn off <b>Shear springs</b> and pull a corner sideways: the squares shear into diamonds. Turn on <b>Bending</b> and the cloth gets stiffer, like canvas.</li>
<li>Choose <b>Pin group: none</b> and Reset: the cloth drops onto the ball. Collisions are one more constraint: “never be inside this shape”.</li></ul>`)}

<h2>Collisions and tunnelling</h2>
<p>Most collision tests are <em>discrete</em>: after each step, check whether anything overlaps and push it out. If an object moves farther in one step than the thickness of what it should hit, it can skip from one side to the other and never be caught overlapping. This is <strong>tunnelling</strong>, the reason fast objects pass through thin walls in games and simulations.</p>
<div data-w="tunnel"></div>
${box('try', 'en', `<ul><li>At 30 m/s with 1 substep the ball moves 1.25 m per step and goes straight through a 10 cm wall. Add substeps until it bounces.</li>
<li>Or make the wall thicker: “give colliders some thickness” is the most common real fix.</li>
<li>Turn on <b>continuous collision detection</b>: instead of checking points, it checks the whole path of the step, so it never misses, at a higher cost.</li></ul>`)}

<h2>Rigid bodies, fluids and caches</h2>
<p><strong>Rigid bodies</strong> never deform: each one is just a position, a rotation, a velocity and a spin. The hard part is the contacts, when dozens of boxes rest on each other and every contact pushes on the others. Blender uses the Bullet engine for this. <strong>Fluids</strong> and smoke (Mantaflow) divide space into a 3D grid of cells (<em>voxels</em>) and step the flow through it, so the domain’s <em>resolution</em> decides both the detail and the time.</p>
${box('blender', 'en', `<ul>
<li>Properties ▸ <b>Physics</b> tab: Cloth, Collision, Rigid Body, Fluid, Soft Body, Force Field… Simulation runs in real units, so <b>apply scale</b> (<kbd>Ctrl</kbd>+<kbd>A</kbd>) first: a 2-unit cube scaled 100× is a 200 m building to the solver.</li>
<li><b>Cloth</b>: presets (Cotton, Denim, Leather, Silk…) set mass and stiffness. <b>Quality Steps</b> (default 5) is the solver iterations above. <b>Shape ▸ Pin Group</b> takes a vertex group: weight 1 is pinned. Turn on <b>Self Collisions</b> for folds that touch themselves.</li>
<li>A <b>Collision</b> modifier on other objects makes cloth hit them; its <b>Thickness Outer</b> is the “give it some thickness” fix. If cloth passes through, raise the cloth’s collision <b>Quality</b>.</li>
<li><b>Rigid Body</b>: Active objects fall, Passive ones stay still (floors, walls). The Rigid Body World in Scene properties has <b>Substeps Per Frame</b> and <b>Solver Iterations</b>, the two knobs from this chapter. Use <b>Convex Hull</b> shapes when you can; <b>Mesh</b> is exact but slow.</li>
<li>Every simulation has a <b>Cache</b> panel with a frame range and <b>Bake</b>. Baking computes all the frames once and saves them, so scrubbing the timeline is instant and renders match the viewport. Always play from the first frame while tuning.</li></ul>`)}
${box('key', 'en', `<p>A simulation repeats one small step: add up forces, update velocity, update position. The integrator and the step size decide whether it stays stable; stiff materials and fast objects need more substeps or iterations. Cloth is a grid of springs or constraints solved over and over, and results are cached because every frame depends on the one before.</p>`)}`,

    mn: `
<h2>Симуляц бол цаг хугацааг алхам алхмаар туулах</h2>
<p>Түлхүүр кадрууд ({{#animation}}-р бүлэг) юм хаана байгааг хэлдэг. Харин <strong>симуляц</strong> тэд <em>ямар дүрэм</em> дагахыг хэлээд хаана очихыг компьютерээр бодуулна. Бөөм бүрийн төлөв бол байрлал ба хурд. Алхам бүрт симулятор <strong>хүчнүүдийг</strong> (таталцал, пүрш, салхи, мөргөлдөөн) нэмж, Ньютоны a = F / m-ээр хурдатгал болгоод, цагийг жижиг Δt алхмаар урагшлуулна:</p>
<div class="eq">v ← v + a · Δt &nbsp;&nbsp;&nbsp; x ← x + v · Δt</div>
<p>Физикийн хөдөлгүүр сая сая удаа зөвхөн үүнийг л хийдэг. Blender-т хоёр үр дагавар чухал. Нэгд, 100-р кадр 99-өөс, тэр нь 98-аас… хамаардаг тул симуляцыг эхнээс нь тоглуулах ёстой ба үр дүн <strong>кэш</strong>-д хадгалагдана. Хоёрт, Δt бол сонголт: Blender-ийн цагийн шугам секундэд 24 кадраар явах ба кадр бүрийг хэд хэдэн <strong>substep</strong>-д хувааж болно. Жижиг алхам удаан ч илүү сайн хариу өгнө.</p>

<h2>Интегратор: алхмыг хэрхэн хийх вэ</h2>
<p>Дээрх хоёр мөрийг өөр өөр дарааллаар бичиж болох бөгөөд дараалал чухал. <strong>Шууд Эйлер</strong> (explicit Euler) байрлалыг <em>хуучин</em> хурдаар хөдөлгөнө. <strong>Хагас далд Эйлер</strong> (semi-implicit) эхлээд хурдаа шинэчлээд <em>шинэ</em> хурдаар хөдөлнө. <strong>Верле</strong> (Verlet) хурдыг огт ашиглахгүй: дараагийн байрлал 2x − x<sub>өмнөх</sub> + a·Δt². Цаасан дээр ялгаа өчүүхэн. Пүрш дээр бол үгүй.</p>
<div data-w="integrator"></div>
${box('try', 'mn', `<ul><li>Секундэд 24 алхмаас эхэл. Улаан шууд Эйлерийн жин мөчлөг бүрт улам өргөн савлана: арга нь энергийг юу ч үгүйгээс <em>бүтээж</em>, дэлбэрнэ. Улбар шар, цэнхэр нь савлалтыг тогтвортой барина.</li>
<li>Алхмыг 240 болго: шууд Эйлер одоо хэсэг хугацаанд ойрхон байх ч энерги нь аажмаар өсөөр. Ашиглагдахуйц байхын тулд улам жижиг алхам хэрэгтэй.</li>
<li>Цөөн алхамтайгаар <b>хатуулгийг</b> өсгө: ω·Δt 2-оос давмагц сайн аргууд ч задарна. Хатуу зүйлс (чанга даавуу, хүнд овоо) яг илүү олон substep шаарддаг.</li></ul>`)}

<h2>Даавуу: пүршээр холбогдсон бөөмс</h2>
<p>Даавууны симуляц мешийн орой бүрийг бөөм, ирмэг бүрийг тайван уртаа хадгалахыг хүсдэг пүрш болгоно. Ирмэгийн дагуух <strong>бүтцийн</strong> (structural) пүрш суналтыг эсэргүүцэж, диагоналын <strong>shear</strong> пүрш дөрвөлжинг ромб болохоос сэргийлж, нэг оройг алгасах <strong>bending</strong> пүрш нугалахыг эсэргүүцнэ: арьсанд хатуу, торгонд сул.</p>
<p>Орчин үеийн шийдэгчид (доорх ч мөн) хүчний оронд ихэвчлэн <strong>хязгаарлалт</strong> (constraint)-аар ажилладаг: бөөмсийг чөлөөтэй хөдөлгөөд, хос бүрийг тайван зай руу нь давтан түлхэнэ. Давталт бүр нэг пүршийг засах ч хөршүүдийг нь хөдөлгөх тул шийдэгч алхам бүрт хэд хэдэн удаа давтана. Илүү олон давталт илүү хатуу, нарийн даавуу өгөх ба Blender-т энэ тоог <b>Quality Steps</b> гэдэг.</p>
<div data-w="cloth"></div>
${box('try', 'mn', `<ul><li>Даавуунаас бариад тат. Улаан пүршнүүд 10–25%-иас их сунасан.</li>
<li><b>Quality steps</b>-ийг 1 болго: даавуу резин шиг унжина. Кадр бүрт 1 давталттай үед засвар бэхэлгээнээс захад цагтаа хүрч чадахгүй. 20 үед даавуу шиг унжина.</li>
<li><b>Shear пүрш</b>-ийг унтраагаад булангаас хажуу тийш тат: дөрвөлжингүүд ромб болно. <b>Bending</b>-ийг асаавал даавуу брезент шиг хатуурна.</li>
<li><b>Pin group: байхгүй</b>-г сонгоод Эхлүүлэх: даавуу бөмбөг дээр унана. Мөргөлдөөн бол бас нэг хязгаарлалт: «энэ хэлбэрийн дотор хэзээ ч байж болохгүй».</li></ul>`)}

<h2>Мөргөлдөөн ба нэвт гарах (tunnelling)</h2>
<p>Ихэнх мөргөлдөөний шалгалт <em>салангид</em> (discrete): алхам бүрийн дараа юм давхцаж байгаа эсэхийг шалгаад гадагш түлхэнэ. Объект нэг алхамд мөргөх ёстой зүйлийнхээ зузаанаас илүү хол явбал нэг талаас нөгөө тал руу үсэрч, давхцаж байхдаа хэзээ ч баригдахгүй. Үүнийг <strong>нэвт гарах</strong> (tunnelling) гэх бөгөөд тоглоом, симуляцад хурдан объект нимгэн ханаар нэвт гардаг шалтгаан.</p>
<div data-w="tunnel"></div>
${box('try', 'mn', `<ul><li>30 м/с хурдтай, 1 substep-тэй үед бөмбөг алхам бүрт 1.25 м явж 10 см ханаар шууд нэвт гарна. Ойтол substep нэм.</li>
<li>Эсвэл ханыг зузаан болго: «мөргөгчид зузаан өгөх» нь хамгийн түгээмэл бодит засвар.</li>
<li><b>Тасралтгүй мөргөлдөөн илрүүлэх</b>-ийг асаа: цэгүүдийг шалгахын оронд алхмын бүх замыг шалгах тул хэзээ ч алдахгүй, харин илүү үнэтэй.</li></ul>`)}

<h2>Хатуу бие, шингэн ба кэш</h2>
<p><strong>Хатуу бие</strong> (rigid body) хэзээ ч хэв гажихгүй: тус бүр зөвхөн байрлал, эргэлт, хурд, эргэлдэх хурдтай. Хэцүү хэсэг нь хүрэлцэл: олон арван хайрцаг бие биен дээрээ тулж, хүрэлцэл бүр бусдаа түлхэх үе. Blender үүнд Bullet хөдөлгүүрийг ашигладаг. <strong>Шингэн</strong> ба утаа (Mantaflow) огторгуйг 3D нүдний тор (<em>voxel</em>) болгон хувааж урсгалыг түүгээр алхамчилдаг тул домэйны <em>нягтрал</em> нарийн ширхэг ба хугацааг хоёуланг нь шийднэ.</p>
${box('blender', 'mn', `<ul>
<li>Properties ▸ <b>Physics</b> таб: Cloth, Collision, Rigid Body, Fluid, Soft Body, Force Field… Симуляц бодит нэгжээр ажилладаг тул эхлээд <b>хэмжээг хэрэгжүүл</b> (<kbd>Ctrl</kbd>+<kbd>A</kbd>): 100 дахин томруулсан 2 нэгжийн куб шийдэгчийн хувьд 200 м-ийн барилга.</li>
<li><b>Cloth</b>: бэлэн тохиргоо (Cotton, Denim, Leather, Silk…) масс, хатуулгийг тохируулна. <b>Quality Steps</b> (анхдагч 5) бол дээрх шийдлийн давталт. <b>Shape ▸ Pin Group</b> vertex group авна: жин 1 бэхлэгдсэн. Өөртэйгөө хүрэлцэх нугалаас бол <b>Self Collisions</b>-ийг асаа.</li>
<li>Бусад объект дээрх <b>Collision</b> модификатор даавууг тэдэнтэй мөргөлдүүлнэ; түүний <b>Thickness Outer</b> бол «зузаан өгөх» засвар. Даавуу нэвт гарвал даавууны мөргөлдөөний <b>Quality</b>-г өсгө.</li>
<li><b>Rigid Body</b>: Active объект унана, Passive нь хөдлөхгүй (шал, хана). Scene тохиргооны Rigid Body World-д энэ бүлгийн хоёр бариул болох <b>Substeps Per Frame</b>, <b>Solver Iterations</b> бий. Боломжтой үед <b>Convex Hull</b> хэлбэр ашигла; <b>Mesh</b> нарийн ч удаан.</li>
<li>Симуляц бүр кадрын мужтай <b>Cache</b> самбар ба <b>Bake</b>-тэй. Bake бүх кадрыг нэг удаа тооцоолж хадгалах тул цагийн шугамыг гүйлгэх агшин зуурын болж, рендер viewport-той таарна. Тохируулж байхдаа үргэлж эхний кадраас тоглуул.</li></ul>`)}
${box('key', 'mn', `<p>Симуляц нэг жижиг алхмыг давтдаг: хүчийг нэмж, хурдыг шинэчилж, байрлалыг шинэчилнэ. Интегратор ба алхмын хэмжээ тогтвортой эсэхийг шийднэ; хатуу материал, хурдан объект илүү олон substep эсвэл давталт шаардана. Даавуу бол дахин дахин шийддэг пүрш эсвэл хязгаарлалтын тор бөгөөд кадр бүр өмнөхөөсөө хамаардаг тул үр дүнг кэшлэдэг.</p>`)}`,

    ja: `
<h2>シミュレーションは時間を1歩ずつ進めること</h2>
<p>キーフレーム（第{{#animation}}章）は物が<em>どこにあるか</em>を指定します。<strong>シミュレーション</strong>は代わりに、物が<em>どんなルール</em>に従うかを指定し、最終的にどこへ行くかをコンピューターに計算させます。各粒子の状態は位置と速度です。シミュレーターは毎ステップ、<strong>力</strong>（重力、ばね、風、衝突）を足し合わせ、ニュートンの a = F / m で加速度に変え、時間を小さなステップ Δt だけ進めます：</p>
<div class="eq">v ← v + a · Δt &nbsp;&nbsp;&nbsp; x ← x + v · Δt</div>
<p>物理エンジンがやっているのは、これを何百万回もくり返すことだけです。Blenderでは2つのことが大事になります。1つ目、フレーム100はフレーム99に、99は98に…依存するので、シミュレーションは最初から再生しなければならず、結果は<strong>キャッシュ</strong>に保存されます。2つ目、Δtは選べます。Blenderのタイムラインは毎秒24フレームで進み、各フレームをいくつかの<strong>サブステップ</strong>に分けられます。ステップが小さいほど時間はかかりますが、答えは正確になります。</p>

<h2>積分法：1歩の進め方</h2>
<p>上の2行は違う順番でも書けて、その順番が結果を左右します。<strong>陽的オイラー法</strong>は<em>古い</em>速度で位置を動かします。<strong>半陰的オイラー法</strong>は先に速度を更新し、<em>新しい</em>速度で動かします。<strong>ベルレ法</strong>は速度を使わず、次の位置を 2x − x<sub>前</sub> + a·Δt² で求めます。紙の上では違いはごくわずか。でも、ばねの上ではそうではありません。</p>
<div data-w="integrator"></div>
${box('try', 'ja', `<ul><li>毎秒24ステップから始めましょう。赤い陽的オイラーのおもりは、1周ごとに振れ幅が大きくなります。この方法は何もないところからエネルギーを<em>生み出して</em>しまい、発散します。オレンジと青は振れ幅を保ちます。</li>
<li>ステップを240に上げると、陽的オイラーもしばらくは近くにとどまりますが、エネルギーはじわじわ増え続けます。使い物にするには、どんどん小さなステップが必要です。</li>
<li>少ないステップのまま<b>硬さ</b>を上げると、ω·Δt が2を超えたところで良い方法でさえ崩れます。硬いもの（ピンと張った布、重い積み重ね）こそ、サブステップを増やす必要があるのです。</li></ul>`)}

<h2>布：ばねでつながった粒子</h2>
<p>布のシミュレーションは、メッシュの頂点1つ1つを粒子に、辺1本1本を「自然長を保ちたい」ばねにします。辺に沿った<strong>構造</strong>ばねは伸びに抵抗し、対角線の<strong>せん断</strong>ばねは正方形がひし形につぶれるのを防ぎ、頂点を1つ飛ばした<strong>曲げ</strong>ばねは折れ曲がりに抵抗します。革なら硬く、シルクなら弱く。</p>
<p>最近のソルバー（下のデモも）は、力ではなく<strong>拘束</strong>で計算することがよくあります。粒子を自由に動かしてから、各ペアを自然長へ向けて何度も押し戻すのです。1回押し戻すとそのばねは直りますが、隣のばねがずれるので、ソルバーは1ステップの中で何回もくり返します。回数が多いほど布は硬く正確になり、Blenderではこの回数を <b>Quality Steps</b> と呼びます。</p>
<div data-w="cloth"></div>
${box('try', 'ja', `<ul><li>布をつかんで引っぱってみましょう。赤いばねは10〜25%以上伸びています。</li>
<li><b>Quality Steps</b> を1に下げると、布はゴムのように垂れます。1フレームに1回では、補正がピンからすそまで間に合わないのです。20にすると布らしく垂れ下がります。</li>
<li><b>せん断ばね</b>をオフにして角を横に引くと、正方形がひし形にずれます。<b>曲げばね</b>をオンにすると、キャンバス地のように硬くなります。</li>
<li><b>ピン留め：なし</b>を選んでリセットすると、布が球の上に落ちます。衝突も拘束の1つにすぎません：「この形の中には決して入らない」。</li></ul>`)}

<h2>衝突とすり抜け（トンネリング）</h2>
<p>ほとんどの衝突判定は<em>離散的</em>です。各ステップのあとで重なっているものがないか調べ、あれば押し出します。物体が1ステップで、ぶつかるべき相手の厚みより長い距離を動くと、反対側へ飛び越えてしまい、重なっている瞬間が一度もありません。これが<strong>トンネリング</strong>で、ゲームやシミュレーションで速い物体が薄い壁をすり抜ける原因です。</p>
<div data-w="tunnel"></div>
${box('try', 'ja', `<ul><li>30 m/s・サブステップ1では、球は1ステップで1.25 m進み、10 cmの壁を素通りします。跳ね返るまでサブステップを増やしましょう。</li>
<li>または壁を厚くします。「コライダーに厚みを持たせる」のが、現場でいちばんよく使う対策です。</li>
<li><b>連続衝突検出</b>をオンにすると、点ではなく1ステップ分の経路全体を調べるので、見逃しはなくなります。ただし計算は重くなります。</li></ul>`)}

<h2>剛体・流体・キャッシュ</h2>
<p><strong>剛体</strong>は決して変形しません。それぞれが持つのは位置、回転、速度、回転速度だけです。難しいのは接触で、何十個もの箱が重なり合い、それぞれの接触がほかを押すときです。Blenderはこれに Bullet エンジンを使っています。<strong>流体</strong>や煙（Mantaflow）は空間を3Dのセル（<em>ボクセル</em>）の格子に分け、その中で流れを1歩ずつ進めます。だからドメインの<em>解像度</em>が、ディテールと計算時間の両方を決めます。</p>
${box('blender', 'ja', `<ul>
<li>プロパティ ▸ <b>物理演算</b>タブ：Cloth、Collision、Rigid Body、Fluid、Soft Body、Force Field…。シミュレーションは実寸で動くので、まず<b>スケールを適用</b>（<kbd>Ctrl</kbd>+<kbd>A</kbd>）しましょう。100倍に拡大した2単位の立方体は、ソルバーにとっては200 mのビルです。</li>
<li><b>Cloth</b>：プリセット（Cotton、Denim、Leather、Silk…）が質量と硬さを決めます。<b>Quality Steps</b>（既定5）が上の反復回数です。<b>Shape ▸ Pin Group</b> には頂点グループを指定し、ウェイト1がピン留めになります。布が自分自身に触れる折り目には <b>Self Collisions</b> をオンに。</li>
<li>ほかのオブジェクトに <b>Collision</b> モディファイアーを付けると、布がそれに当たるようになります。その <b>Thickness Outer</b> が「厚みを持たせる」対策です。布がすり抜けるなら、布の衝突の <b>Quality</b> を上げましょう。</li>
<li><b>Rigid Body</b>：Activeは落ち、Passiveは動きません（床、壁）。シーンプロパティのRigid Body Worldには、この章の2つのつまみ <b>Substeps Per Frame</b> と <b>Solver Iterations</b> があります。できるだけ <b>Convex Hull</b> 形状を使いましょう。<b>Mesh</b> は正確ですが遅いです。</li>
<li>どのシミュレーションにも、フレーム範囲と <b>Bake</b> のある <b>Cache</b> パネルがあります。ベイクは全フレームを1回計算して保存するので、タイムラインのスクラブが一瞬になり、レンダーもビューポートと一致します。調整中は必ず最初のフレームから再生しましょう。</li></ul>`)}
${box('key', 'ja', `<p>シミュレーションは小さな1歩のくり返し：力を足し、速度を更新し、位置を更新する。積分法とステップの大きさが安定するかどうかを決め、硬い素材や速い物体にはサブステップや反復を増やす必要がある。布は何度も解かれるばね（拘束）の格子で、各フレームが前のフレームに依存するので結果はキャッシュされる。</p>`)}`,
  };

  APP.chapter({
    id: 'simulation',
    num: 22,
    part: 3,
    title: { en: 'Physics & simulation', mn: 'Физик ба симуляц', ja: '物理演算とシミュレーション' },
    lead: {
      en: 'Forces, time steps and why simulations explode: integrators, cloth, collisions and caches.',
      mn: 'Хүч, цагийн алхам ба симуляц яагаад дэлбэрдэг вэ: интегратор, даавуу, мөргөлдөөн, кэш.',
      ja: '力、時間ステップ、そしてシミュレーションが発散する理由：積分法、布、衝突、キャッシュ。',
    },
    blurb: { en: 'Euler vs Verlet, substeps, cloth springs, tunnelling, baking.', mn: 'Эйлер ба Верле, substep, даавууны пүрш, нэвт гарах, bake.', ja: 'オイラーとベルレ・サブステップ・布のばね・すり抜け・ベイク。' },
    body,
    widgets: { integrator, cloth, tunnel },
  });
})();
