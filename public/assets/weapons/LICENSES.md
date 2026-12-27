# Weapon assets — licences
All the models are **CC0 1.0**, published on **OpenGameArt** (copies taken from the zuujis-cc0 GitHub mirrors) or by **Poly Haven**.

`weapons.glb` ('w_<id>' first person, 'w3_<id>' third person) is built by `scripts/gfx/weapons_hd/weapons.py` (normalisation, realistic
steel / polymer / walnut shading) and `scripts/gfx/weapons_hd/export.py` (game export, decimation), then reduced to the three weapons
still in use:

| id (game name) | source model |
| --- | --- |
| `g45` | Pistol — https://opengameart.org/content/pistol-5 |
| `m50` | Desert Eagle — https://opengameart.org/content/desert-eagle-0 |
| `rifle` | M4A1 assault rifle (PBR) — https://opengameart.org/content/m4a1-assault-rifle |

`arsenal.glb` is built by `scripts/gfx/arsenal_hd/prepare.py` (parts, retouches, baked textures) and `pack.mjs` (third-person versions, compression):

| id (game name) | source model |
| --- | --- |
| `p9` | Service Pistol, Poly Haven — https://polyhaven.com/a/service_pistol |
| `frelon` | OpenGameArt entry `sten-smg` (textures baked here) |
| `vega` | OpenGameArt entry `smg` (textures baked here, stock shortened, hood lowered) |
| `brisant` | OpenGameArt entry `lightning-pump-action-rifle` (barrel shortened) |
| `kr7` | OpenGameArt entry `akm` |
| `enclume` | the same AKM with a long barrel and black furniture; drum and bipod modelled here |
| `c2` | OpenGameArt entry `m4a1-assault-rifle` (short barrel, sand furniture; red-dot sight modelled here) |
| `sr3` | OpenGameArt entries `bolt-action-rifle-lee-enfield` (olive stock) and `rifle-scope` |

Walnut texture: `dark_wood` scan by **Poly Haven** (CC0 1.0, https://polyhaven.com). Hands, gloves and sleeves stay procedural.

`sniper.glb` (the SR-8 in use, 'w_sniper' + 'w3_sniper') is built by `scripts/gfx/sniper_hd/build.mjs` from **Bolt Action Rifle 7.62**
by **Poly Haven** (CC0 1.0, https://polyhaven.com/a/bolt_action_rifle_7_62): fore-end shortened, wood darkened, textures reduced.

`bomb.glb` : modèle et textures originaux, créés pour ce jeu (scripts/gfx/bomb/build.py, finish.mjs).

`optics.glb` et `../ui/optics/*.webp` : modèles originaux, créés pour ce jeu (scripts/gfx/optics/build.py, pack.mjs, icons.cjs).
