# Soldier asset pipeline (offline, not shipped) — v2
Requires `pip install bpy==5.3.0 numpy pillow` (Blender as a module) and Node with `@gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 ktx2-encoder sharp meshoptimizer`.
1. Copy `AnimationLibrary_Godot_Standard.gltf/.bin` (CC0, Quaternius; mirror https://github.com/J-Ponzo/gltf-universal-animation-library)
   into `./ual/` and run `python mkual.py` (→ `./ual.blend`).
2. `bash run.sh 2048` (from this folder, ~4 min on 4 cores):
   `build1.py` uniform remesh + gear + rifle → `hp.py` dense copy with sculpted cloth folds, seams, stitching, boot laces,
   face relief (numpy displacement) → `build2.py` LOD0 budget + UV atlas (`uvlimbs.py`: seams per body part + conformal
   unwrap for the uniform, smart project for the gear) → `bake.py` normal from the high-poly (selected to active), AO,
   roughness, metal, and one albedo per team (`shaders.PAL`: ATK woodland green, DEF arid) → `build4.py` ORM, skinning,
   LODs, export → `compress.mjs` (WebP colour/ORM, UASTC normal, meshopt) + `soldier_def_albedo.webp`.
3. Preview: `npx vite`, open `/src/soldiers/pipeline/viewer.html?n=2&cam=2.6&dist=2&cy=1.25&fov=35&env=0.8`
   (`node scripts/gfx/viewer.cjs out.png "<query>"` for a headless capture; `base=/assets/…/` loads another build).

## v3 (cagoule, MakeHuman body) — current asset
`python v3prep.py 2048` (needs `/home/claude/soldier3/soldier.blend` from `scripts/gfx/soldier3/human.py` + `gear.py`, and
`stage3.blend` from the v2 run for the game rig / mannequin / rifle) → `python build4v3.py` → `node compress.mjs soldier_raw_v3.glb soldier_v3.glb`.
The MPFB rig is posed onto the game skeleton's rest pose (joint positions, limb lengths), the visible parts are baked in that
pose, joined, re-skinned from the UAL mannequin like v2; albedo (ATK / DEF), roughness, metal, normal, AO baked into one atlas.
