# World assets — licenses
- `venice_sunset_1k.hdr` — "Venice Sunset" HDRI by Greg Zaal, Poly Haven (https://polyhaven.com/a/venice_sunset), **CC0 1.0**.
  Copied from the three.js repository (examples/textures/equirectangular, tag r170).
- Everything else in the map (textures, geometry, decals) is generated procedurally in `src/world/` (original, MIT with the project).
- `scans/*.webp` — photoscanned PBR textures from **Poly Haven** (https://polyhaven.com), **CC0 1.0**: `damaged_plaster`,
  `sandstone_blocks_08`, `concrete_wall_008`, `cobblestone_floor_08`, `dry_ground_01`, `corrugated_iron_02`, `clay_roof_tiles_02`,
  `green_metal_rust` (2K JPG maps taken from the zuujis-cc0 GitHub mirrors), resized / normalised by `scripts/gfx/scans.py`.
- `map/citadelle.glb` + `map/*.webp` — HD Citadelle built by `scripts/gfx/street/map.py` (geometry original); PBR materials from
  **Poly Haven** / **ambientCG** scans (CC0 1.0).
- `props/props.glb` — 38 models from **Poly Haven** (https://polyhaven.com/models, **CC0 1.0**; copies from the zuujis-cc0 GitHub
  mirrors), decimated / re-packed by `scripts/gfx/props_hd/build.py`: Barrel_01/02, barrel_03, cardboard_box_01, cement_bag,
  compost_bags, concrete_road_barrier(_02), covered_car, exterior_aircon_unit, fire_hydrant, hand_truck,
  industrial_pastic_container, industrial_storage_cart, metal_jerrycan(_green), metal_tool_chest, metal_trash_can, ocean_buoy,
  old_military_crate, old_tyre, planter_box_01/02, plastic_crate_01/03, plastic_monobloc_chair_01, portable_generator,
  power_box_01, propane_tank, rusted_wheel_rim_01, security_camera_01, street_lamp_01/02, utility_box_01/02, wooden_ladder,
  wooden_military_crate, and others listed in `build.py`.
