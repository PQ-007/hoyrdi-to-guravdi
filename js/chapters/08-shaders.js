(function () {
  const { UI, L, box } = APP;
  const C = UI.C;
  const h = UI.h;

  // ------------------------------------------------------------------ widget: rasterization on a zoomed-in pixel grid
  function raster(el) {
    const w = UI.frame(el, { aspect: 1.45, hint: { en: 'drag the corners · hover a pixel', mn: 'булангуудыг чир · пиксел дээр хулганаа аваач', ja: '角をドラッグ・ピクセルにマウスを重ねる' } });
    const g = w.g;
    const COLS = 26;
    let V = [[3.2, 2.6], [22.5, 5.3], [9.4, 15.2]], drag = -1, hover = null, interp = true, aa = false, edges = true;
    const VC = [[255, 70, 90], [120, 230, 60], [60, 150, 255]];
    UI.toggle(w.controls, { label: { en: 'Blend corner colours (barycentric interpolation)', mn: 'Булангийн өнгийг холих (барицентрик интерполяц)', ja: '角の色を混ぜる（重心座標で補間）' }, value: true, onChange: (v) => (interp = v) });
    UI.toggle(w.controls, { label: { en: 'Anti-aliasing (4 samples per pixel)', mn: 'Anti-aliasing (пиксел бүрт 4 дээж)', ja: 'アンチエイリアス（1ピクセルに4サンプル）' }, onChange: (v) => (aa = v) });
    UI.toggle(w.controls, { label: { en: 'Show the true triangle edges', mn: 'Гурвалжны жинхэнэ ирмэгийг харуулах', ja: '本当の三角形の辺を表示' }, value: true, onChange: (v) => (edges = v) });
    const cs = () => g.w / COLS;
    const ROWS = () => Math.floor(g.h / cs());
    UI.pointer(w.canvas, {
      down(x, y) {
        const s = cs();
        drag = V.findIndex((p) => Math.hypot(p[0] * s - x, p[1] * s - y) < 18);
      },
      drag(x, y) {
        if (drag >= 0) V[drag] = [clamp(x / cs(), 0, COLS), clamp(y / cs(), 0, ROWS())];
      },
      up: () => (drag = -1),
      hover(x, y) {
        hover = [Math.floor(x / cs()), Math.floor(y / cs())];
      },
      leave: () => (hover = null),
    });
    const E = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    const SAMPLES = [[0.375, 0.125], [0.875, 0.375], [0.125, 0.625], [0.625, 0.875]];
    APP.anim(el, () => {
      g.begin(C.bg);
      const ctx = g.ctx, s = cs(), rows = ROWS();
      const [A, B, Cc] = V;
      const area = E(A, B, Cc);
      const bary = (p) => {
        const l0 = E(B, Cc, p) / area, l1 = E(Cc, A, p) / area;
        return [l0, l1, 1 - l0 - l1];
      };
      const colorAt = (l) => (interp ? [0, 1, 2].map((k) => l[0] * VC[0][k] + l[1] * VC[1][k] + l[2] * VC[2][k]) : [255, 166, 77]);
      let covered = 0;
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < COLS; i++) {
          let cov = 0, col = null;
          if (aa) {
            for (const sp of SAMPLES) {
              const l = bary([i + sp[0], j + sp[1]]);
              if (l[0] >= 0 && l[1] >= 0 && l[2] >= 0) cov++;
            }
            cov /= 4;
            if (cov > 0) col = colorAt(bary([i + 0.5, j + 0.5]).map((x) => clamp(x, 0, 1)));
          } else {
            const l = bary([i + 0.5, j + 0.5]);
            if (l[0] >= 0 && l[1] >= 0 && l[2] >= 0) (cov = 1), (col = colorAt(l));
          }
          if (cov > 0) {
            covered++;
            const bg = [30, 33, 38];
            const c = col.map((x, k) => Math.round(bg[k] + (x - bg[k]) * cov));
            ctx.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`;
            ctx.fillRect(i * s, j * s, s, s);
          }
        }
      for (let i = 0; i <= COLS; i++) UI.draw.line(ctx, i * s, 0, i * s, rows * s, 'rgba(255,255,255,.08)');
      for (let j = 0; j <= rows; j++) UI.draw.line(ctx, 0, j * s, g.w, j * s, 'rgba(255,255,255,.08)');
      // pixel centres
      for (let j = 0; j < rows; j++) for (let i = 0; i < COLS; i++) UI.draw.dot(ctx, (i + 0.5) * s, (j + 0.5) * s, 1.2, 'rgba(255,255,255,.25)');
      if (edges) {
        ctx.strokeStyle = 'rgba(255,255,255,.9)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        V.forEach((p, k) => (k ? ctx.lineTo(p[0] * s, p[1] * s) : ctx.moveTo(p[0] * s, p[1] * s)));
        ctx.closePath();
        ctx.stroke();
      }
      V.forEach((p, k) => {
        UI.draw.dot(ctx, p[0] * s, p[1] * s, 8, `rgb(${VC[k].join(',')})`, '#fff');
        UI.draw.text(ctx, 'v' + k, p[0] * s + 11, p[1] * s - 10, '#fff', { weight: 700, size: 12, bg: 'rgba(15,17,20,.7)' });
      });
      let html = `<div class="calc">${L({ en: 'pixels covered', mn: 'бүрхэгдсэн пиксел', ja: '塗られたピクセル' })}: <b>${covered}</b></div>`;
      if (hover && hover[0] < COLS && hover[1] < rows) {
        const [i, j] = hover;
        ctx.strokeStyle = C.yellow;
        ctx.lineWidth = 2;
        ctx.strokeRect(i * s, j * s, s, s);
        if (aa) SAMPLES.forEach((sp) => UI.draw.dot(ctx, (i + sp[0]) * s, (j + sp[1]) * s, 2.5, C.yellow));
        const P = [i + 0.5, j + 0.5];
        const e0 = E(B, Cc, P), e1 = E(Cc, A, P), e2 = E(A, B, P);
        const l = bary(P);
        const inside = l.every((x) => x >= 0);
        const col = colorAt(l.map((x) => clamp(x, 0, 1)));
        const sg = (x) => `<b style="color:${x * Math.sign(area) >= 0 ? '#7fdc8c' : '#ff8080'}">${UI.f(x, 1)}</b>`;
        html += `<div class="ro-h">${L({ en: 'Pixel', mn: 'Пиксел', ja: 'ピクセル' })} (${i}, ${j}) · ${L({ en: 'centre', mn: 'төв', ja: '中心' })} (${UI.f(P[0], 1)}, ${UI.f(P[1], 1)})</div>
        <div class="calc">${L({ en: 'edge functions', mn: 'ирмэгийн функц', ja: 'エッジ関数' })}:<br>E(v1→v2) = ${sg(e0)} · E(v2→v0) = ${sg(e1)} · E(v0→v1) = ${sg(e2)}<br>
        ${L({ en: 'triangle area ×2', mn: 'гурвалжны талбай ×2', ja: '三角形の面積 ×2' })} = ${UI.f(area, 1)}</div>
        <div class="ro-h">${L({ en: 'Barycentric weights', mn: 'Барицентрик жин', ja: '重心座標（重み）' })} λ = E / area</div>
        <div class="calc">λ0 = ${sg(l[0])} · λ1 = ${sg(l[1])} · λ2 = ${sg(l[2])}<br>λ0 + λ1 + λ2 = <b>1.00</b><br>
        → <b style="color:${inside ? '#7fdc8c' : '#ff8080'}">${inside ? L({ en: 'inside: draw it', mn: 'дотор: зурна', ja: '内側：描く' }) : L({ en: 'outside: skip', mn: 'гадна: алгасна', ja: '外側：描かない' })}</b></div>
        ${inside && interp ? `<div class="ro-h">${L({ en: 'Interpolated colour', mn: 'Интерполяц хийсэн өнгө', ja: '補間した色' })}</div><div class="calc">λ0·<span style="color:rgb(255,70,90)">red</span> + λ1·<span style="color:rgb(120,230,60)">green</span> + λ2·<span style="color:rgb(60,150,255)">blue</span><br>= rgb(${col.map((x) => Math.round(x)).join(', ')}) <span style="display:inline-block;width:14px;height:14px;vertical-align:middle;border-radius:3px;background:rgb(${col.map(Math.round).join(',')})"></span></div>` : ''}`;
      }
      w.readout.innerHTML = html;
    });
  }

  // ------------------------------------------------------------------ widget: live WebGL shader editor
  const VS_BASE = `attribute vec3 aPos;      // per-vertex data from the mesh
attribute vec3 aNormal;
attribute vec2 aUV;
uniform mat4 uModel, uView, uProj;   // same for every vertex
uniform float uTime;
varying vec3 vNormal;     // outputs: blended by the rasterizer
varying vec3 vWorldPos;
varying vec2 vUV;

void main() {
  vec4 world = uModel * vec4(aPos, 1.0);      // object -> world (w = 1)
  vNormal = (uModel * vec4(aNormal, 0.0)).xyz; // a direction: w = 0
  vWorldPos = world.xyz;
  vUV = aUV;
  gl_Position = uProj * uView * world;        // world -> view -> clip
}`;
  const VS_WOBBLE = VS_BASE.replace(
    '  vec4 world = uModel * vec4(aPos, 1.0);      // object -> world (w = 1)',
    `  // push every vertex along its normal by a moving sine wave
  float wave = sin(aPos.z * 6.0 + uTime * 4.0);
  vec3 p = aPos + aNormal * 0.12 * wave;
  vec4 world = uModel * vec4(p, 1.0);`
  );
  const FS_HEAD = `precision mediump float;
varying vec3 vNormal;
varying vec3 vWorldPos;
varying vec2 vUV;
uniform float uTime;
uniform vec3 uLight;    // direction towards the light
uniform vec3 uCamPos;
`;
  const PRESETS = {
    normals: {
      name: { en: 'Normals as colours', mn: 'Нормалийг өнгөөр', ja: '法線を色で表示' },
      vs: VS_BASE,
      fs: FS_HEAD + `
void main() {
  vec3 n = normalize(vNormal);
  // map -1..1 to 0..1:  x -> red, y -> green, z -> blue
  gl_FragColor = vec4(n * 0.5 + 0.5, 1.0);
}`,
    },
    lambert: {
      name: { en: 'Lambert + specular', mn: 'Ламберт + гялбаа', ja: 'ランバート＋スペキュラー' },
      vs: VS_BASE,
      fs: FS_HEAD + `
void main() {
  vec3 N = normalize(vNormal);
  vec3 L = normalize(uLight);
  float diffuse = max(dot(N, L), 0.0);          // Lambert (chapter 7)

  vec3 V = normalize(uCamPos - vWorldPos);       // towards the eye
  vec3 H = normalize(L + V);                     // half vector
  float spec = pow(max(dot(N, H), 0.0), 40.0) * step(0.0, dot(N, L));

  vec3 base = vec3(0.95, 0.55, 0.25);
  vec3 color = base * (0.12 + 0.88 * diffuse) + vec3(spec);
  gl_FragColor = vec4(color, 1.0);
}`,
    },
    toon: {
      name: { en: 'Toon / cel shading', mn: 'Хүүхэлдэйн (toon)', ja: 'トゥーン（セル）' },
      vs: VS_BASE,
      fs: FS_HEAD + `
void main() {
  vec3 N = normalize(vNormal);
  vec3 L = normalize(uLight);
  vec3 V = normalize(uCamPos - vWorldPos);
  float d = max(dot(N, L), 0.0);
  float bands = floor(d * 3.0 + 0.5) / 3.0;     // only 4 brightness steps
  vec3 color = vec3(0.35, 0.7, 1.0) * (0.25 + 0.75 * bands);
  float rim = 1.0 - max(dot(N, V), 0.0);        // 1 where the surface turns away
  if (rim > 0.72) color = vec3(0.04);            // dark outline
  gl_FragColor = vec4(color, 1.0);
}`,
    },
    stripes: {
      name: { en: 'Procedural stripes', mn: 'Процедур судал', ja: 'プロシージャルな縞' },
      vs: VS_BASE,
      fs: FS_HEAD + `
void main() {
  // a "texture" made only from math, no image needed
  float s = sin(vWorldPos.z * 18.0 + uTime * 3.0);
  vec3 a = vec3(1.0, 0.82, 0.3), b = vec3(0.18, 0.22, 0.55);
  vec3 color = mix(b, a, step(0.0, s));
  float light = max(dot(normalize(vNormal), normalize(uLight)), 0.0);
  gl_FragColor = vec4(color * (0.3 + 0.7 * light), 1.0);
}`,
    },
    checker: {
      name: { en: 'UV checker', mn: 'UV шатар', ja: 'UVチェッカー' },
      vs: VS_BASE,
      fs: FS_HEAD + `
void main() {
  vec2 cell = floor(vUV * vec2(16.0, 8.0));    // which square are we in?
  float checker = mod(cell.x + cell.y, 2.0);   // 0 or 1, alternating
  vec3 color = mix(vec3(0.12), vec3(0.95), checker);
  float light = max(dot(normalize(vNormal), normalize(uLight)), 0.0);
  gl_FragColor = vec4(color * (0.3 + 0.7 * light), 1.0);
}`,
    },
    wobble: {
      name: { en: 'Wobble (vertex animation)', mn: 'Долгион (оройн анимац)', ja: 'ぐにゃぐにゃ（頂点アニメ）' },
      vs: VS_WOBBLE,
      fs: null, // uses the lambert fragment shader
    },
  };
  PRESETS.wobble.fs = PRESETS.lambert.fs;

  function buildGeometry(kind) {
    let mesh, uvOf, flat = false;
    if (kind === 'cube') {
      mesh = Mesh.cube(0.9);
      flat = true;
    } else if (kind === 'sphere') mesh = Mesh.uvSphere(48, 24, 1.15);
    else mesh = Mesh.torus(64, 28, 1.0, 0.42);
    const vn = Mesh.vertexNormals(mesh);
    if (mesh.uv) uvOf = (i) => mesh.uv[i];
    else if (kind === 'torus') uvOf = (i) => [Math.floor(i / 28) / 64, (i % 28) / 28];
    else uvOf = () => [0, 0];
    const data = [];
    mesh.f.forEach((f, fi) => {
      const fnrm = Mesh.faceNormal(mesh, f);
      const cubeUV = [[0, 0], [1, 0], [1, 1], [0, 1]];
      for (let i = 1; i < f.length - 1; i++)
        for (const k of [0, i, i + 1]) {
          const vi = f[k], p = mesh.v[vi], n = flat ? fnrm : vn[vi], uv = flat ? cubeUV[k] : uvOf(vi);
          data.push(p[0], p[1], p[2], n[0], n[1], n[2], uv[0], uv[1]);
        }
    });
    return new Float32Array(data);
  }

  function shaderLab(el) {
    const w = UI.frame(el, { aspect: 1.25, hint: { en: 'drag to orbit · running on your GPU', mn: 'чирж эргүүл · таны GPU дээр ажиллаж байна', ja: 'ドラッグで回転・あなたのGPUで実行中' } });
    // replace the 2D canvas with a fresh one for WebGL
    const canvas = h('canvas');
    w.canvas.replaceWith(canvas);
    canvas.style.width = '100%';
    canvas.classList.add('orbit');
    const gl = canvas.getContext('webgl', { antialias: true });
    if (!gl) {
      w.stage.innerHTML = `<div class="err">${L({ en: 'WebGL is not available in this browser.', mn: 'Энэ хөтөч WebGL дэмждэггүй.', ja: 'このブラウザではWebGLが使えません。' })}</div>`;
      return;
    }
    let preset = 'lambert', kind = 'torus', spin = true;
    UI.seg(w.controls, { label: { en: 'Preset', mn: 'Бэлэн жишээ', ja: 'プリセット' }, options: Object.entries(PRESETS).map(([k, p]) => [k, p.name]), value: preset, onChange: (v) => load(v) });
    UI.seg(w.controls, { label: { en: 'Mesh', mn: 'Меш', ja: 'メッシュ' }, options: [['torus', 'Torus'], ['sphere', 'UV Sphere'], ['cube', 'Cube']], value: kind, onChange: (v) => ((kind = v), upload()) });
    UI.toggle(w.controls, { label: { en: 'Spin', mn: 'Эргүүлэх', ja: '回転' }, value: true, onChange: (v) => (spin = v) });
    w.readout.innerHTML = `<p style="font-size:13px;margin:0;color:var(--dim)">${L({
      en: 'Edit the code below. It recompiles as you type. Uniforms you can use: <code>uTime</code>, <code>uLight</code>, <code>uCamPos</code>, <code>uModel</code>, <code>uView</code>, <code>uProj</code>.',
      mn: 'Доорх кодыг засаарай. Бичих тусам дахин хөрвүүлэгдэнэ. Ашиглаж болох uniform-ууд: <code>uTime</code>, <code>uLight</code>, <code>uCamPos</code>, <code>uModel</code>, <code>uView</code>, <code>uProj</code>.',
      ja: '下のコードを編集してみよう。入力するたびに再コンパイルされます。使えるuniform：<code>uTime</code>、<code>uLight</code>、<code>uCamPos</code>、<code>uModel</code>、<code>uView</code>、<code>uProj</code>。',
    })}</p>`;
    const eds = h('div', { class: 'shader-eds' });
    const mk = (title) => {
      const wrap = h('div');
      wrap.append(h('div', { class: 'ro-h' }, title));
      const ta = h('textarea', { class: 'code-ed', spellcheck: 'false' });
      ta.addEventListener('keydown', (e) => {
        if (e.key === 'Tab') {
          e.preventDefault();
          const s = ta.selectionStart;
          ta.value = ta.value.slice(0, s) + '  ' + ta.value.slice(ta.selectionEnd);
          ta.selectionStart = ta.selectionEnd = s + 2;
          schedule();
        }
      });
      ta.addEventListener('input', () => schedule());
      wrap.append(ta);
      eds.append(wrap);
      return ta;
    };
    const vsEd = mk(L({ en: 'Vertex shader (runs once per vertex)', mn: 'Vertex shader (орой бүрт нэг удаа)', ja: '頂点シェーダー（頂点ごとに1回）' }));
    const fsEd = mk(L({ en: 'Fragment shader (runs once per pixel)', mn: 'Fragment shader (пиксел бүрт нэг удаа)', ja: 'フラグメントシェーダー（ピクセルごとに1回）' }));
    const errBox = h('div', { class: 'code-err' });
    eds.append(errBox);
    el.append(eds);

    // size handling
    const fit = () => {
      const cw = w.stage.clientWidth, ch = Math.round(cw / 1.25), dpr = Math.min(2, devicePixelRatio || 1);
      canvas.style.height = ch + 'px';
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);
    };
    const ro = new ResizeObserver(fit);
    ro.observe(w.stage);
    fit();

    // orbit
    let yaw = -0.8, pitch = 0.45, dragging = false, lx = 0, ly = 0;
    canvas.addEventListener('pointerdown', (e) => ((dragging = true), (lx = e.clientX), (ly = e.clientY), canvas.setPointerCapture(e.pointerId)));
    canvas.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      yaw -= (e.clientX - lx) * 0.008;
      pitch = clamp(pitch + (e.clientY - ly) * 0.008, -1.4, 1.4);
      lx = e.clientX;
      ly = e.clientY;
    });
    canvas.addEventListener('pointerup', () => (dragging = false));
    canvas.style.touchAction = 'none';

    const compile = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(s);
        gl.deleteShader(s);
        throw new Error((type === gl.VERTEX_SHADER ? 'Vertex: ' : 'Fragment: ') + log);
      }
      return s;
    };
    let prog = null, loc = {};
    function rebuild() {
      try {
        const p = gl.createProgram();
        gl.attachShader(p, compile(gl.VERTEX_SHADER, vsEd.value));
        gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fsEd.value));
        gl.bindAttribLocation(p, 0, 'aPos');
        gl.bindAttribLocation(p, 1, 'aNormal');
        gl.bindAttribLocation(p, 2, 'aUV');
        gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('Link: ' + gl.getProgramInfoLog(p));
        if (prog) gl.deleteProgram(prog);
        prog = p;
        loc = {};
        ['uModel', 'uView', 'uProj', 'uTime', 'uLight', 'uCamPos'].forEach((n) => (loc[n] = gl.getUniformLocation(p, n)));
        errBox.textContent = '';
        errBox.style.color = '#7fdc8c';
        errBox.textContent = '✓ ' + L({ en: 'compiled', mn: 'амжилттай хөрвүүлсэн', ja: 'コンパイル成功' });
      } catch (e) {
        errBox.style.color = '';
        errBox.textContent = e.message;
      }
    }
    let timer = 0;
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(rebuild, 250);
    };
    function load(name) {
      preset = name;
      vsEd.value = PRESETS[name].vs;
      fsEd.value = PRESETS[name].fs;
      rebuild();
    }
    const buf = gl.createBuffer();
    let count = 0;
    function upload() {
      const data = buildGeometry(kind);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      count = data.length / 8;
    }
    upload();
    load(preset);

    let angle = 0;
    APP.anim(el, (t, dt) => {
      if (spin) angle += dt * 0.5;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0.086, 0.094, 0.11, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      if (!prog) return;
      gl.enable(gl.DEPTH_TEST);
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      const stride = 32;
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 2, gl.FLOAT, false, stride, 24);
      const dist = 4.6;
      const eye = [dist * Math.cos(pitch) * Math.cos(yaw), dist * Math.cos(pitch) * Math.sin(yaw), dist * Math.sin(pitch)];
      const model = M4.chain(M4.rotZ(angle), M4.rotX(0.5));
      const view = M4.lookAt(eye, [0, 0, 0]);
      const proj = M4.perspective(38 * DEG, canvas.width / canvas.height, 0.1, 50);
      // our matrices are row-major; WebGL wants column-major → transpose
      gl.uniformMatrix4fv(loc.uModel, false, M4.transpose(model));
      gl.uniformMatrix4fv(loc.uView, false, M4.transpose(view));
      gl.uniformMatrix4fv(loc.uProj, false, M4.transpose(proj));
      gl.uniform1f(loc.uTime, t);
      gl.uniform3f(loc.uLight, 0.5, -0.4, 0.8);
      gl.uniform3f(loc.uCamPos, ...eye);
      gl.drawArrays(gl.TRIANGLES, 0, count);
    });
    return () => {
      ro.disconnect();
      const ext = gl.getExtension('WEBGL_lose_context');
      ext && ext.loseContext();
    };
  }

  // ------------------------------------------------------------------ text
  const edgeEq = `<div class="eq"><i>E</i><sub>AB</sub>(<i>P</i>) = (B<sub>x</sub> − A<sub>x</sub>)(P<sub>y</sub> − A<sub>y</sub>) − (B<sub>y</sub> − A<sub>y</sub>)(P<sub>x</sub> − A<sub>x</sub>)</div>`;
  const baryEq = `<div class="eq">value(<i>P</i>) = λ<sub>0</sub>·value<sub>0</sub> + λ<sub>1</sub>·value<sub>1</sub> + λ<sub>2</sub>·value<sub>2</sub> &nbsp;&nbsp; (λ<sub>0</sub> + λ<sub>1</sub> + λ<sub>2</sub> = 1)</div>`;

  const body = {
    en: `
<h2>From triangles to pixels: rasterization</h2>
<p>After the pipeline (chapter 6), each triangle's three corners have positions in pixels. Now the GPU must decide which pixels the triangle covers. This is called <strong>rasterization</strong> (a “raster” is a grid of pixels).</p>
<p>The test is surprisingly simple. For each edge of the triangle, an <strong>edge function</strong> tells you which side of that edge a point is on. It is really a 2D cross product! A pixel's center is inside the triangle when it is on the inner side of all three edges.</p>
${edgeEq}
<p>Even better: the three edge values, divided by the triangle's area, give the <strong>barycentric coordinates</strong> λ<sub>0</sub>, λ<sub>1</sub>, λ<sub>2</sub>. They are three weights that say how close the pixel is to each corner. Inside the triangle they are all positive and they always add up to 1. With them, any value stored at the corners (colour, normal, UV coordinate, depth) can be blended smoothly across the triangle:</p>
${baryEq}
<div data-w="raster"></div>
${box('try', 'en', `<p>Drag the corners. Hover over a pixel: inside the triangle all three λ are positive; move outside and one of them turns negative. Turn on <b>anti-aliasing</b>: pixels on the edges become partly covered, so the staircase softens.</p>`)}

<h2>Aliasing and anti-aliasing</h2>
<p>Because a pixel is either in or out, slanted edges turn into staircases. This is called <strong>aliasing</strong> (“jaggies”). The fix is to test several sample points per pixel and use the fraction that is covered: <strong>anti-aliasing</strong>. Blender's renderers do the same thing by taking many samples per pixel and filtering them (<b>Render Properties ▸ Film ▸ Filter Size</b>).</p>

<h2>Shaders: tiny programs for every vertex and every pixel</h2>
<p>A GPU has thousands of small processors that run the same short program in parallel. These programs are called <strong>shaders</strong>, and there are two main kinds:</p>
<ul>
<li><b>Vertex shader</b>: runs once per vertex. Its main job is exactly chapters 5 and 6: multiply the position by the model, view and projection matrices and output the clip-space position. It can also pass other values along, such as the normal or UV.</li>
<li><b>Fragment shader</b> (pixel shader): runs once for every pixel a triangle covers. It receives the values blended by the rasterizer (with the λ weights above!) and decides the final colour, for example with the Lambert lighting from chapter 7.</li></ul>
<p>Three kinds of data flow through them:</p>
<ul><li><b>attributes</b>: per-vertex data from the mesh (position, normal, UV)</li>
<li><b>uniforms</b>: values that are the same for all vertices and pixels in one draw (matrices, time, light direction, colours)</li>
<li><b>varyings</b>: values the vertex shader outputs and the rasterizer interpolates for the fragment shader</li></ul>
<p>Shaders are written in special languages such as GLSL (OpenGL/WebGL), HLSL (DirectX) or WGSL (WebGPU). Below is a real WebGL shader, running on your graphics card right now. Edit it!</p>
<div data-w="shaderLab"></div>
${box('try', 'en', `<ul><li>Load the presets one by one and read the code. In <b>Lambert</b>, find the dot product from chapter 7.</li>
<li>In <b>Toon</b>, see how <code>floor()</code> chops the brightness into bands, and how the rim test draws an outline.</li>
<li>In <b>Wobble</b>, the <em>vertex</em> shader moves the vertices with <code>sin(uTime)</code>. That is vertex animation, done on the GPU.</li>
<li>Change a number, for example the <code>base</code> colour or the <code>40.0</code> shininess. Make a typo on purpose and read the compiler error.</li></ul>`)}

<h2>Why the GPU is so fast</h2>
<p>A CPU has a few powerful cores; a GPU has thousands of simple ones. Every vertex and every pixel can be computed independently, all at the same time. That's why graphics math is written as “one small function applied to everything”: it is perfectly parallel. A 4K frame has 8.3 million pixels. At 60 frames per second, that is about half a billion fragment shader runs every second.</p>
${box('blender', 'en', `<ul>
<li>The <b>Shader Editor</b> (in the <b>Shading</b> workspace) is a visual way to write a fragment shader: each node is a function, each wire is a variable. When EEVEE shows “Compiling shaders”, it is turning your node tree into GLSL code like the code above.</li>
<li>The viewport, <b>EEVEE</b> and <b>Workbench</b> are rasterizers: they use exactly the pipeline in this chapter. <b>Cycles</b> works differently, by tracing rays (chapter {{#render}}), but it reads the same node tree.</li>
<li>Nodes you can now understand: <b>Texture Coordinate</b> and <b>Geometry</b> (they give attributes such as Normal, Position, UV), <b>Vector Math ▸ Dot Product / Cross Product</b>, <b>Math</b>, <b>Color Ramp</b> (like the toon bands), <b>Shader to RGB</b> (EEVEE only, used for toon looks).</li>
<li><b>Displacement</b> and <b>Geometry Nodes</b> change positions, similar in spirit to a vertex shader.</li></ul>`)}
${box('key', 'en', `<p>Rasterization = find the pixels inside a triangle (edge functions) and blend the corner values (barycentric weights). Vertex shader = per-vertex math (matrices). Fragment shader = per-pixel colour (lighting). The GPU runs millions of them in parallel.</p>`)}`,

    mn: `
<h2>Гурвалжнаас пиксел хүртэл: растержуулалт</h2>
<p>Дамжлагын (6-р бүлэг) дараа гурвалжин бүрийн гурван булан пикселээр илэрхийлэгдсэн байрлалтай болно. Одоо GPU гурвалжин аль пикселүүдийг бүрхэж байгааг шийдэх ёстой. Үүнийг <strong>растержуулалт</strong> (rasterization) гэнэ («растер» гэдэг нь пикселийн тор).</p>
<p>Шалгалт нь гайхмаар энгийн. Гурвалжны ирмэг бүрийн хувьд <strong>ирмэгийн функц</strong> цэг тэр ирмэгийн аль талд байгааг хэлнэ. Энэ нь үнэндээ 2D вектор үржвэр! Пикселийн төв гурван ирмэгийн бүгдийнх нь дотор талд байвал гурвалжны дотор байна.</p>
${edgeEq}
<p>Бүр илүү нь: гурван ирмэгийн утгыг гурвалжны талбайд хуваахад <strong>барицентрик координат</strong> λ<sub>0</sub>, λ<sub>1</sub>, λ<sub>2</sub> гарна. Эдгээр нь пиксел булан бүрт хэр ойр байгааг илэрхийлэх гурван жин. Гурвалжны дотор бүгд эерэг бөгөөд нийлбэр нь үргэлж 1. Тэдгээрийн тусламжтайгаар булангуудад хадгалсан дурын утгыг (өнгө, нормаль, UV координат, гүн) гурвалжин даяар жигд холино:</p>
${baryEq}
<div data-w="raster"></div>
${box('try', 'mn', `<p>Булангуудыг чир. Пиксел дээр хулганаа аваач: гурвалжны дотор гурван λ бүгд эерэг. Гадагш гарвал нэг нь сөрөг болно. <b>Anti-aliasing</b>-ийг асаа: ирмэг дээрх пикселүүд хэсэгчлэн бүрхэгдэж, шатан хэлбэр зөөлөрнө.</p>`)}

<h2>Aliasing ба anti-aliasing</h2>
<p>Пиксел дотор эсвэл гадна л байдаг тул налуу ирмэгүүд шат шиг болдог. Үүнийг <strong>aliasing</strong> («шүдлэрэл») гэнэ. Засахын тулд пиксел бүрт хэд хэдэн дээжийн цэг шалгаж, бүрхэгдсэн хувийг ашиглана: <strong>anti-aliasing</strong>. Blender-ийн рендерерүүд пиксел бүрт олон дээж авч шүүх замаар ижил зүйлийг хийдэг (<b>Render Properties ▸ Film ▸ Filter Size</b>).</p>

<h2>Шэйдер: орой бүр, пиксел бүрт зориулсан жижиг программ</h2>
<p>GPU ижил богино программыг зэрэгцээ ажиллуулдаг олон мянган жижиг процессортой. Эдгээр программыг <strong>шэйдер</strong> (shader) гэх ба гол хоёр төрөл бий:</p>
<ul>
<li><b>Vertex shader</b> (оройн шэйдер): орой бүрт нэг удаа ажиллана. Гол үүрэг нь яг 5, 6-р бүлэг: байрлалыг загвар, харагдац, проекцын матрицуудаар үржүүлж clip орон зайн байрлалыг гаргах. Мөн нормаль, UV гэх мэт бусад утгыг дамжуулж болно.</li>
<li><b>Fragment shader</b> (пикселийн шэйдер): гурвалжны бүрхсэн пиксел бүрт нэг удаа ажиллана. Растержуулагчийн (дээрх λ жингээр!) холисон утгуудыг хүлээн авч, жишээ нь 7-р бүлгийн Ламбертын гэрэлтүүлгээр эцсийн өнгийг шийднэ.</li></ul>
<p>Тэдгээрээр гурван төрлийн өгөгдөл урсана:</p>
<ul><li><b>attribute</b>: мешээс ирэх орой бүрийн өгөгдөл (байрлал, нормаль, UV)</li>
<li><b>uniform</b>: нэг зурах үйлдлийн бүх орой, пикселд ижил утга (матриц, хугацаа, гэрлийн чиглэл, өнгө)</li>
<li><b>varying</b>: vertex shader гаргаж, растержуулагч fragment shader-т зориулж интерполяц хийсэн утга</li></ul>
<p>Шэйдерийг GLSL (OpenGL/WebGL), HLSL (DirectX), WGSL (WebGPU) зэрэг тусгай хэлээр бичдэг. Доор яг одоо таны график карт дээр ажиллаж буй жинхэнэ WebGL шэйдер байна. Засаад үзээрэй!</p>
<div data-w="shaderLab"></div>
${box('try', 'mn', `<ul><li>Бэлэн жишээнүүдийг нэг нэгээр нь ачаалж кодыг унш. <b>Lambert</b> дотроос 7-р бүлгийн скаляр үржвэрийг ол.</li>
<li><b>Toon</b>-д <code>floor()</code> гэрэлтэлтийг хэрхэн туузууд болгон хуваах, ирмэгийн шалгалт хүрээг хэрхэн зурахыг хар.</li>
<li><b>Wobble</b>-д <em>vertex</em> shader оройнуудыг <code>sin(uTime)</code>-ээр хөдөлгөнө. Энэ бол GPU дээр хийгдэж буй оройн анимац.</li>
<li>Нэг тоо, жишээ нь <code>base</code> өнгө эсвэл <code>40.0</code> гялгар байдлыг өөрчил. Зориуд алдаа гаргаад хөрвүүлэгчийн алдааны мэдэгдлийг унш.</li></ul>`)}

<h2>GPU яагаад ийм хурдан бэ</h2>
<p>CPU цөөн хүчирхэг цөмтэй, GPU олон мянган энгийн цөмтэй. Орой бүр, пиксел бүрийг бие даан, бүгдийг нь зэрэг тооцоолж болно. Тиймээс графикийн математикийг «бүх зүйлд хэрэглэх нэг жижиг функц» хэлбэрээр бичдэг: энэ нь төгс зэрэгцээ. 4K кадр 8.3 сая пикселтэй. Секундэд 60 кадр бол секунд тутамд fragment shader ойролцоогоор хагас тэрбум удаа ажиллана.</p>
${box('blender', 'mn', `<ul>
<li><b>Shader Editor</b> (<b>Shading</b> ажлын орчинд) бол fragment shader бичих дүрслэлийн арга: зангилаа (node) бүр функц, утас бүр хувьсагч. EEVEE «Compiling shaders» гэж харуулахад таны зангилааны модыг дээрхтэй адил GLSL код болгон хувиргаж байна.</li>
<li>Viewport, <b>EEVEE</b>, <b>Workbench</b> нь растержуулагч: яг энэ бүлгийн дамжлагыг ашигладаг. <b>Cycles</b> өөрөөр, цацраг мөшгөж ажилладаг ({{#render}}-р бүлэг), гэхдээ ижил зангилааны модыг уншдаг.</li>
<li>Одоо ойлгож чадах зангилаанууд: <b>Texture Coordinate</b> ба <b>Geometry</b> (Normal, Position, UV зэрэг attribute өгнө), <b>Vector Math ▸ Dot Product / Cross Product</b>, <b>Math</b>, <b>Color Ramp</b> (toon туузтай адил), <b>Shader to RGB</b> (зөвхөн EEVEE, toon харагдацад).</li>
<li><b>Displacement</b> ба <b>Geometry Nodes</b> байрлалыг өөрчилдөг тул санаагаараа vertex shader-тэй төстэй.</li></ul>`)}
${box('key', 'mn', `<p>Растержуулалт = гурвалжны доторх пикселүүдийг олох (ирмэгийн функц), булангийн утгуудыг холих (барицентрик жин). Vertex shader = орой бүрийн тооцоо (матриц). Fragment shader = пиксел бүрийн өнгө (гэрэлтүүлэг). GPU тэднийг сая саяар нь зэрэг ажиллуулна.</p>`)}`,

    ja: `
<h2>三角形からピクセルへ：ラスタライズ</h2>
<p>パイプライン（第6章）のあと、各三角形の3つの角はピクセル単位の位置を持っています。次にGPUは、三角形がどのピクセルを覆うかを決めなければなりません。これを<strong>ラスタライズ</strong>といいます（「ラスター」はピクセルの格子のこと）。</p>
<p>判定は驚くほど簡単です。三角形の各辺について、<strong>エッジ関数</strong>が「点がその辺のどちら側にあるか」を教えてくれます。実はこれ、2Dの外積です！ピクセルの中心が3つの辺すべての内側にあれば、三角形の中にあります。</p>
${edgeEq}
<p>さらに便利なことに、3つのエッジ関数の値を三角形の面積で割ると、<strong>重心座標</strong>（バリセントリック座標）λ<sub>0</sub>、λ<sub>1</sub>、λ<sub>2</sub> になります。ピクセルが各角にどれだけ近いかを表す3つの重みです。三角形の内側ではすべて正で、合計はいつも1です。これを使えば、角に保存した値（色、法線、UV座標、深度）を三角形全体になめらかに混ぜられます：</p>
${baryEq}
<div data-w="raster"></div>
${box('try', 'ja', `<p>角をドラッグしてみよう。ピクセルにマウスを重ねると、三角形の内側では3つのλがすべて正。外に出ると、どれか1つが負になります。<b>アンチエイリアス</b>をオンにすると、辺の上のピクセルが部分的に塗られ、階段状のギザギザがやわらぎます。</p>`)}

<h2>エイリアシングとアンチエイリアス</h2>
<p>ピクセルは「中」か「外」かのどちらかなので、斜めの辺は階段のようになります。これを<strong>エイリアシング</strong>（ジャギー）といいます。対策は、1ピクセルの中で複数のサンプル点を調べ、覆われた割合を使うこと。これが<strong>アンチエイリアス</strong>です。Blenderのレンダラーも、1ピクセルにたくさんのサンプルをとってフィルターをかけることで同じことをしています（<b>Render Properties ▸ Film ▸ Filter Size</b>）。</p>

<h2>シェーダー：頂点ごと・ピクセルごとの小さなプログラム</h2>
<p>GPUには、同じ短いプログラムを並列に実行する何千もの小さなプロセッサがあります。このプログラムを<strong>シェーダー</strong>といい、主に2種類あります：</p>
<ul>
<li><b>頂点シェーダー</b>：頂点ごとに1回実行されます。主な仕事は第5〜6章そのもの。位置にモデル・ビュー・投影行列をかけて、クリップ空間の位置を出力します。法線やUVなど、ほかの値を次に渡すこともできます。</li>
<li><b>フラグメントシェーダー</b>（ピクセルシェーダー）：三角形が覆うピクセルごとに1回実行されます。ラスタライザーが（上のλの重みで！）混ぜた値を受け取り、たとえば第7章のランバート照明で最終的な色を決めます。</li></ul>
<p>この2つのあいだを、3種類のデータが流れます：</p>
<ul><li><b>attribute</b>：メッシュから来る頂点ごとのデータ（位置・法線・UV）</li>
<li><b>uniform</b>：1回の描画ですべての頂点・ピクセルに共通の値（行列・時間・光の向き・色）</li>
<li><b>varying</b>：頂点シェーダーが出力し、ラスタライザーが補間してフラグメントシェーダーに渡す値</li></ul>
<p>シェーダーは GLSL（OpenGL/WebGL）、HLSL（DirectX）、WGSL（WebGPU）などの専用言語で書きます。下にあるのは、いまあなたのグラフィックスカードで動いている本物のWebGLシェーダーです。編集してみましょう！</p>
<div data-w="shaderLab"></div>
${box('try', 'ja', `<ul><li>プリセットを1つずつ読み込んで、コードを読んでみよう。<b>Lambert</b> では、第7章の内積を探してください。</li>
<li><b>Toon</b> では、<code>floor()</code> が明るさを段階に切り分けるしくみと、リム判定で輪郭線を描くしくみを見てみよう。</li>
<li><b>Wobble</b> では、<em>頂点</em>シェーダーが <code>sin(uTime)</code> で頂点を動かしています。GPUで行う頂点アニメーションです。</li>
<li>数値を変えてみよう。たとえば <code>base</code> の色や、光沢の <code>40.0</code>。わざと打ち間違えて、コンパイラのエラーを読んでみるのもおすすめ。</li></ul>`)}

<h2>GPUはなぜこんなに速いのか</h2>
<p>CPUには強力なコアが少しだけ、GPUには単純なコアが何千もあります。頂点もピクセルも、それぞれ独立に、すべて同時に計算できます。だからグラフィックスの数学は「すべてに同じ小さな関数を適用する」形で書かれます。完全に並列化できるのです。4Kの1フレームは830万ピクセル。60フレーム/秒なら、フラグメントシェーダーは毎秒およそ5億回実行されます。</p>
${box('blender', 'ja', `<ul>
<li><b>Shading</b> ワークスペースの <b>Shader Editor</b> は、フラグメントシェーダーを目で見て書く方法です。ノード1つが関数、線1本が変数。EEVEEが「Compiling shaders」と表示するとき、ノードツリーを上のようなGLSLコードに変換しています。</li>
<li>ビューポート、<b>EEVEE</b>、<b>Workbench</b> はラスタライザーで、この章のパイプラインをそのまま使っています。<b>Cycles</b> は光線を追跡する別の方式（第{{#render}}章）ですが、同じノードツリーを読みます。</li>
<li>いまなら理解できるノード：<b>Texture Coordinate</b> と <b>Geometry</b>（Normal・Position・UVなどのattributeを出す）、<b>Vector Math ▸ Dot Product / Cross Product</b>、<b>Math</b>、<b>Color Ramp</b>（トゥーンの段階と同じ）、<b>Shader to RGB</b>（EEVEE専用、トゥーン表現用）。</li>
<li><b>Displacement</b> や <b>Geometry Nodes</b> は位置を変えるので、考え方としては頂点シェーダーに近いものです。</li></ul>`)}
${box('key', 'ja', `<p>ラスタライズ＝三角形の内側のピクセルを見つけ（エッジ関数）、角の値を混ぜる（重心座標）。頂点シェーダー＝頂点ごとの計算（行列）。フラグメントシェーダー＝ピクセルごとの色（ライティング）。GPUはそれを何百万も並列に実行します。</p>`)}`,
  };

  APP.chapter({
    id: 'shaders',
    num: 8,
    part: 1,
    title: { en: 'Rasterization & shaders', mn: 'Растержуулалт ба шэйдер', ja: 'ラスタライズとシェーダー' },
    lead: {
      en: 'How the graphics card fills triangles with pixels, and the small programs that colour them.',
      mn: 'График карт гурвалжнуудыг пикселээр хэрхэн дүүргэдэг, тэднийг буддаг жижиг программууд.',
      ja: 'グラフィックスカードが三角形をピクセルで埋めるしくみと、それに色を塗る小さなプログラム。',
    },
    blurb: { en: 'Edge functions, barycentric weights, GLSL shaders.', mn: 'Ирмэгийн функц, барицентрик жин, GLSL шэйдер.', ja: 'エッジ関数・重心座標・GLSLシェーダー。' },
    body,
    widgets: { raster, shaderLab },
  });
})();
