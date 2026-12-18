# 2D → 3D

An interactive explainer of how 3D graphics work: from a single point in space to the pixels on your screen, and how programs like Blender model, animate and render. It is available in English, Mongolian and Japanese.

## Open it

There is no build step and nothing to install. Open `index.html` in a browser (it works straight from `file://`).
If you want a local server anyway:

```sh
python3 -m http.server 8000   # then open http://localhost:8000
```

## Chapters

| # | Part I: from 3D points to 2D pixels | # | Part II: how 3D software works |
|---|---|---|---|
| 0 | Introduction | 9 | Viewport vs. render (path tracer) |
| 1 | Coordinates & vectors | 10 | Materials, UVs & textures |
| 2 | Meshes | 11 | Animation & rigging |
| 3 | Projection | 12 | Modeling, modifiers & the pipeline |
| 4 | Rotation & trigonometry | | |
| 5 | Matrices & transforms | | **Part III: deeper into Blender** |
| 6 | Camera & the graphics pipeline | 13 | Shader nodes: materials as math |
| 7 | Normals, light & depth | 14 | Lights, camera & colour (exposure, AgX, depth of field) |
| 8 | Rasterization & shaders (live WebGL editor) | 15 | Physics & simulation (integrators, cloth, tunnelling) |
| | **Part IV: Blender, further** | 16 | Geometry Nodes: procedural modeling |
| 17 | Curves: Bézier & NURBS (de Casteljau, handles, bevel & twist) | | |
| 18 | Volumes & subsurface scattering (Beer–Lambert, ray marching) | | |
| 19 | Compositing & render passes (alpha, mist, glare) | | |
| 20 | Rigging deeper: IK chains, constraints & drivers | ★ | Glossary (about 116 terms, each with a drawing) |

## How it is built

- Plain HTML, CSS and classic `<script>` files, with no frameworks.
- `js/core/math.js`: vectors and 4×4 matrices (Z-up, like Blender).
- `js/core/view3d.js`: a small 3D viewer drawn with Canvas 2D.
- `js/core/raster.js`: a software rasterizer with a z-buffer.
- `js/core/app.js`: the router, language switching and UI helpers.
- `js/chapters/NN-*.js`: one file per chapter. Each holds its text in all three languages and its interactive widgets.
