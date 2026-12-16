# World assets — licenses
- `venice_sunset_1k.hdr` — "Venice Sunset" HDRI by Greg Zaal, Poly Haven (https://polyhaven.com/a/venice_sunset), **CC0 1.0**.
  Copied from the three.js repository (examples/textures/equirectangular, tag r170).
- Everything else in the map (textures, geometry, decals) is generated procedurally in `src/world/` (original, MIT with the project).
- `scans/*.webp` — photoscanned PBR textures from **Poly Haven** (https://polyhaven.com), **CC0 1.0**: `damaged_plaster`,
  `sandstone_blocks_08`, `concrete_wall_008`, `cobblestone_floor_08`, `dry_ground_01`, `corrugated_iron_02`, `clay_roof_tiles_02`,
  `green_metal_rust` (2K JPG maps taken from the zuujis-cc0 GitHub mirrors), resized / normalised by `scripts/gfx/scans.py`.
- `map/citadelle.glb` + `map/*.webp` — HD Citadelle built by `scripts/gfx/street/map.py` (geometry original); PBR materials from
  **Poly Haven** / **ambientCG** scans (CC0 1.0).
- `map/*_{col,nor,arm}.webp` (scripts/gfx/street/mapscans.py) — Poly Haven scans, CC0 1.0; port ground: `concrete_floor_damaged_01` + `cracked_concrete`, plaster: `plastered_stone_wall` among others.
- `props/props.glb` — 38 models from **Poly Haven** (https://polyhaven.com/models, **CC0 1.0**; copies from the zuujis-cc0 GitHub
  mirrors), decimated / re-packed by `scripts/gfx/props_hd/build.py`: Barrel_01/02, barrel_03, cardboard_box_01, cement_bag,
  compost_bags, concrete_road_barrier(_02), covered_car, exterior_aircon_unit, fire_hydrant, hand_truck,
  industrial_pastic_container, industrial_storage_cart, metal_jerrycan(_green), metal_tool_chest, metal_trash_can, ocean_buoy,
  old_military_crate, old_tyre, planter_box_01/02, plastic_crate_01/03, plastic_monobloc_chair_01, portable_generator,
  power_box_01, propane_tank, rusted_wheel_rim_01, security_camera_01, street_lamp_01/02, utility_box_01/02, wooden_ladder,
  wooden_military_crate, and others listed in `build.py`.
- `props/props.glb`, city detail pass — Poly Haven models (CC0 1.0): planter_pot_clay, ceramic_vase_01..04,
  antique_ceramic_vase_01, brass_vase_01, painted_wooden_bench, outdoor_table_chair_set_01, wooden_stool_01,
  folding_wooden_stool, worn_metal_rack, ammo_box, can_rusted, wooden_crate_01/02, plastic_bottle_gallon, oil_tin,
  plastic_jerrycan, wicker_basket_01, wooden_bucket_01, small_lpg_tank, plastic_crate_02, dry_branches_medium_01,
  WetFloorSign_01, overhead_crane, security_light, industrial_wall_lamp, hanging_industrial_lamp, rollershutter_door.
- `props/props.glb`, Sketchfab models under **CC Attribution 4.0** (https://creativecommons.org/licenses/by/4.0/),
  rescaled / decimated / recompressed by `scripts/gfx/props_hd/build.py`:
  - "Date Palm" by evolveduk — https://sketchfab.com/3d-models/date-palm-11acf710e6c149daa8d6fb8cdc5d087f
  - "Arabic Palmtree" by rodrigogelmi — https://sketchfab.com/3d-models/arabic-palmtree-d76f0654b92d4cf994b528555525219b
  - "Assorted Old Pots" by Kigha — https://sketchfab.com/3d-models/assorted-old-pots-7795c6a5fa144bfcb1c33041c71eab00
  - "Burned-out Cars" by kryik1023 — https://sketchfab.com/3d-models/burned-out-cars-701066df6b914fd08318524c7ccd96a7
  - "Classic Shipping Container (Free/Gameready)" by Sebastian.Hamish.Webster — https://sketchfab.com/3d-models/classic-shipping-container-freegameready-772f4be391a245f699c54e6cf157c58d
  - "Shipping Container" by BeaVex — https://sketchfab.com/3d-models/shipping-container-429e58a328374df4921b8a12bc142b28
  - "Columns with Arches (Tileable)" by alsoliman905 — https://sketchfab.com/3d-models/columns-with-arches-tileable-e805111196044b3c8ec5900e09306bcb
  - "Palace Arch with decorative columns" by oneironauticus — https://sketchfab.com/3d-models/palace-arch-with-decorative-columns-ce1a2d2f7df94c9baf72b7cc1a1c1eea
  - "Gantry crane" by Randonavt — https://sketchfab.com/3d-models/gantry-crane-de8c4164d41742b395f78c20231d18b8
  - "HMMWV M998A1 (soft top)" by 42manako — https://sketchfab.com/3d-models/hmmwv-m998a1-soft-top-ffbc4b053628413fb84acf5b89595d96
  - "U.S. Army HMMWV (Iraq)" by 42manako — https://sketchfab.com/3d-models/us-army-hmmwv-iraq-6801c8b642424558a7d4a6ff9931e110
  - "TOYOTA DO AFEGANISTÃO (low poly)" by lm9241221 — https://sketchfab.com/3d-models/toyota-do-afeganistao-low-poly-9dccb441c7064a11bf87446ab4f4e09b
  - "Moroccan Fountain with Zellige Tiles" by zeroual.elmehdi — https://sketchfab.com/3d-models/moroccan-fountain-with-zellige-tiles-197f11ee39e64209ac546c2c371e4f8a
    (also its zellige tile textures, re-used on the fountains built by map.py: map/zellige_band_*, map/zellige_green_*)
  - "Rubble Pile - Photoscan (Optimized)" by GameDevNick — https://sketchfab.com/3d-models/rubble-pile-photoscan-optimized-5986d1487d9443b883d67b121c2c903c
  - "Sandbag Wall 02" by PieterSnauwaert — https://sketchfab.com/3d-models/sandbag-wall-02-6ab8f2c7db3d46f49b5b58ae0b686e2e
