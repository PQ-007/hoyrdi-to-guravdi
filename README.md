# 2D → 3D

An interactive explainer of how 3D graphics work: from a single point in space to the pixels on your screen, and how programs like Blender model, animate and render. It is available in English, Mongolian and Japanese.

## Open it

There is no build step and nothing to install. Open `index.html` in a browser (it works straight from `file://`).
If you want a local server anyway:

```sh
python3 -m http.server 8000   # then open http://localhost:8000
```

## Chapters

**Part I: from 3D points to 2D pixels**

| # | Chapter |
|---|---|
| 0 | Introduction |
| 1 | Coordinates & vectors |
| 2 | Meshes |
| 3 | Projection |
| 4 | Rotation, trigonometry & quaternions (slerp) |
| 5 | Matrices & transforms |
| 6 | Camera & the graphics pipeline |
| 7 | Normals, light & depth |
| 8 | Rasterization & shaders (live WebGL editor) |
| 9 | Texture sampling, mipmaps & colour space |
| 10 | Real-time tricks: shadow maps, SSAO, reflections & probes |

**Part II: how 3D software works**

| # | Chapter |
|---|---|
| 11 | How Blender thinks: data-blocks, origins, pivots & orientations |
| 12 | Viewport vs. render (path tracer, light paths, fireflies & clamping) |
| 13 | Materials, UVs & textures |
| 14 | How surfaces reflect: BSDF, microfacets & Fresnel |
| 15 | Modeling, modifiers & the pipeline |
| 16 | Edit Mode in practice: extrude, proportional editing, normals |
| 17 | Sculpting, retopology & baking |
| 18 | Animation & rigging |
| 19 | Animation in practice: Graph Editor, timing & the NLA |

**Part III: deeper into Blender**

| # | Chapter |
|---|---|
| 20 | Shader nodes: materials as math |
| 21 | Lights, camera & colour (World HDRI, exposure, AgX, depth of field) |
| 22 | Physics & simulation (integrators, cloth, tunnelling) |
| 23 | Geometry Nodes: procedural modeling |

**Part IV: Blender, further**

| # | Chapter |
|---|---|
| 24 | Curves: Bézier & NURBS (de Casteljau, handles, bevel & twist) |
| 25 | Volumes & subsurface scattering (Beer–Lambert, ray marching) |
| 26 | Compositing & render passes (alpha, mist, glare) |
| 27 | Rigging deeper: IK chains, constraints & drivers |
| 28 | Export & the game pipeline: axes, formats, LODs & draw calls |
| ★ | Glossary (175 terms, each with a drawing) |

## How it is built

- Plain HTML, CSS and classic `<script>` files, with no frameworks.
- `js/core/math.js`: vectors and 4×4 matrices (Z-up, like Blender).
- `js/core/view3d.js`: a small 3D viewer drawn with Canvas 2D.
- `js/core/raster.js`: a software rasterizer with a z-buffer.
- `js/core/app.js`: the router, language switching and UI helpers.
- `js/chapters/NN-*.js`: one file per chapter. Each holds its text in all three languages and its interactive widgets. Chapters are numbered by load order, and text refers to later chapters with `{{#id}}` tokens, so files can be renumbered freely.
- `js/core/figures.js` and `js/core/glossfigs.js`: the chapter drawings and the glossary drawings.
