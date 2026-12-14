# Soldier assets — licences
- `soldier.glb` (v3, cagoule) — original work for this project (CC0 1.0). Body from **MakeHuman / MPFB2** system assets (CC0 1.0,
  http://www.makehumancommunity.org), gear and balaclava modelled by `scripts/gfx/soldier3/gear.py`, fabric / leather textures
  from **ambientCG** (CC0 1.0, https://ambientcg.com: Fabric018/021/028/063, Leather011), posed onto the game skeleton and baked
  by `src/soldiers/pipeline/v3prep.py` + `build4v3.py` + `compress.mjs`. Skeleton, mannequin (weights) and animations as below.
- v2 `soldier.glb` (replaced by v3) was built from:
  - Skeleton, base mannequin body and animations (Idle, Walk, Jog, Sprint, Crouch, Death01, Hit_Chest, Pistol_Idle):
    **Universal Animation Library (Standard)** by Quaternius — CC0 1.0. https://quaternius.com — mirror used:
    https://github.com/J-Ponzo/gltf-universal-animation-library
  - Uniform (one camo per side), cloth folds / seams / face relief (high-poly bake), helmet, headset, glasses, plate carrier, pouches, belt, pads, armbands, rifle, camo and PBR textures:
    modelled and baked procedurally by `src/soldiers/pipeline/*.py` (Blender 5.3 as a Python module). No third-party textures.
- `basis/basis_transcoder.{js,wasm}` — Basis Universal transcoder shipped with three.js (Apache-2.0, Binomial LLC).
