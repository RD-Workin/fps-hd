# Citadelle de Port-Cassis, photoreal rebuild: turns the gameplay grid (layout.js -> scripts/maps/dumpgrid.mjs JSON)
# into real architecture with the street kit: paved floors per zone, stone retaining walls between levels, real
# stairs, house façades (windows, shutters, balconies, shops, doors) on every building mass, arcades over covered
# passages, rampart walls around the citadel, corrugated warehouses and a wet concrete quay on the port.
# Gameplay is untouched: collisions stay the grid's. Coordinates: game (x, y up, z) -> Blender (x, -z, y).
# usage: python map.py grid.json out.blend [preview.png samples pct]   (env CAM=x,y,z TGT=x,y,z LENS=mm, game coords)
import bpy, sys, os, json, math, random
from mathutils import Vector, Matrix
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
from kit import Builder, frame_of, facade, window, balcony, door, shopfront, downpipe, stairs, scan, plain
a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
GRID, OUT = a[0], a[1]; PREV = a[2] if len(a) > 2 else None
SAMPLES = int(a[3]) if len(a) > 3 else 32; PCT = int(a[4]) if len(a) > 4 else 50
bpy.ops.wm.read_factory_settings(use_empty=True)
kit.library()
scan('asphalt', 'asphalt_02', 3.0, grime=0.0)
scan('concrete', 'concrete_floor_worn_001', 3.0, grime=0.0)
scan('corr', 'worn_corrugated_iron', 2.4, grime=0.3, streaks=0.4, metal=0.4)
scan('quay', 'concrete_wall_008', 3.0, grime=0.3, streaks=0.3)
plain('water', (0.02, 0.05, 0.06), rough=0.05)
# Moorish fountains: zellige (tiles from the CC-BY 'Moroccan fountain with zellige tiles' model) and the pool water
plain('zellige_band', (0.2, 0.35, 0.6), rough=0.25, tile=0.6); plain('zellige_green', (0.3, 0.55, 0.4), rough=0.25, tile=1.2)
plain('pool', (0.03, 0.12, 0.13), rough=0.04, tile=2.0)

D = json.load(open(GRID)); C = D['cell']; X0, Z0, W, H = D['x0'], D['z0'], D['w'], D['h']; ROWS = D['rows']; LEVEL = D['level']
COV = D['covered']; CEIL = 3.2
STAIR = '^v<>'
def ch(i, j): return ROWS[j][i] if 0 <= i < W and 0 <= j < H else '#'
def walk(c): return c in LEVEL or c in STAIR
def lev(i, j):
    c = ch(i, j)
    return LEVEL.get(c)
def P(x, z, y): return Vector((x, -z, y))                     # game -> Blender
def cx(i): return X0 + i * C
def cz(j): return Z0 + j * C
R = random.Random(11)
B = Builder('map')
def polyN(mat, pts, n):
    # quad facing n (Blender coords): lone faces keep their winding (kit.Builder), so set it from the intended side
    a, b, c = pts[0], pts[1], pts[2]
    if (b - a).cross(c - b).dot(Vector(n)) < 0: pts = list(reversed(pts))
    B.poly(mat, pts)

# ---------------------------------------------------------------- zones (floor material + building style)
def zone(x, z, y):
    if z >= 40: return 'port'
    if y >= 6: return 'citadel'
    if x > 28 and z > -24 and y < 2: return 'yard'                # Chantier naval / Entrepôt (site B side)
    return 'town'
FLOOR = {'port': 'concrete', 'yard': 'asphalt', 'citadel': 'stone_trim', 'town': 'cobble'}

# ---------------------------------------------------------------- stairs: group rectangles of the same char
def stair_levels(c, i, j):
    # '^' rises toward -z (j-1), 'v' toward +z, '>' toward +x, '<' toward -x
    d = {'^': (0, -1), 'v': (0, 1), '>': (1, 0), '<': (-1, 0)}[c]
    a, b = (i, j), (i, j)
    while ch(*a) == c: a = (a[0] - d[0], a[1] - d[1])
    while ch(*b) == c: b = (b[0] + d[0], b[1] + d[1])
    lo, hi = lev(*a), lev(*b)
    return (0.0 if lo is None else lo), (lo + 1.5 if hi is None and lo is not None else (hi if hi is not None else 1.5)), d
done = set()
for j in range(H):
    for i in range(W):
        c = ch(i, j)
        if c not in STAIR or (i, j) in done: continue
        i1 = i
        while ch(i1 + 1, j) == c: i1 += 1
        j1 = j
        while all(ch(k, j1 + 1) == c for k in range(i, i1 + 1)): j1 += 1
        for jj in range(j, j1 + 1):
            for ii in range(i, i1 + 1): done.add((ii, jj))
        lo, hi, d = stair_levels(c, i, j)
        x0, x1, z0, z1 = cx(i), cx(i1 + 1), cz(j), cz(j1 + 1)
        # kit.stairs rises along +y (Blender) = -z (game) when axis 'y'; for x stairs swap via a rotated frame
        if d == (0, -1): stairs(B, x0, x1, -z1, -z0, lo, hi, axis='y', cheeks=None)
        elif d == (0, 1): stairs(B, x0, x1, -z0, -z1, lo, hi, axis='y', cheeks=None)
        else:
            n = max(2, int(round((hi - lo) / 0.17))); rise = (hi - lo) / n
            for k in range(n):
                xa = x0 + (x1 - x0) * k / n if d[0] > 0 else x1 - (x1 - x0) * (k + 1) / n
                B.box('stone_trim', (xa + (x1 - x0) / n / 2, -(z0 + z1) / 2, lo + rise * (k + 1) / 2), ((x1 - x0) / n + 0.03, z1 - z0, rise * (k + 1)))

CEIL = 3.6
# ---------------------------------------------------------------- floors (one quad per walkable cell)
for j in range(H):
    for i in range(W):
        c = ch(i, j); y = LEVEL.get(c)
        if y is None: continue
        x, z = cx(i), cz(j); m = FLOOR[zone(x + 1, z + 1, y)]
        B.poly(m, [P(x, z + C, y), P(x + C, z + C, y), P(x + C, z, y), P(x, z, y)])
        if c in COV:  # ceiling of covered passages / rooms
            B.poly('plaster_white', [P(x, z, y + CEIL), P(x + C, z, y + CEIL), P(x + C, z + C, y + CEIL), P(x, z + C, y + CEIL)])

# ---------------------------------------------------------------- retaining walls between walkable levels + quay
for j in range(H):
    for i in range(W):
        y = lev(i, j); st_ = ch(i, j) in STAIR
        if st_: y = stair_levels(ch(i, j), i, j)[0]   # a flight's steps are solid from its foot: wall below that only
        if y is None: continue
        for di, dj in ((1, 0), (0, 1), (-1, 0), (0, -1)):
            n = ch(i + di, j + dj); yn = LEVEL.get(n)
            if n in STAIR: yn = stair_levels(n, i + di, j + dj)[0]   # beside a flight: the side wall down to its foot
            if n == 'w' and y == 0 and not st_:   # quay face down to the water + coping stones
                z = cz(j) + C
                polyN('quay', [P(cx(i), z, 0), P(cx(i) + C, z, 0), P(cx(i) + C, z, -2.5), P(cx(i), z, -2.5)], (0, -1, 0))
                B.box('stone_trim', ((cx(i) + C / 2), -(z - 0.25), 0.09), (C, 0.5, 0.18))
                continue
            if yn is None or yn >= y: continue
            # this cell is higher: vertical stone face from yn to y on the shared edge, coping on top
            if di: xe = cx(i) + (C if di > 0 else 0); a0, a1 = P(xe, cz(j), y), P(xe, cz(j) + C, y)
            else: ze = cz(j) + (C if dj > 0 else 0); a0, a1 = P(cx(i), ze, y), P(cx(i) + C, ze, y)
            polyN('stone', [a0, a1, a1 - Vector((0, 0, y - yn)), a0 - Vector((0, 0, y - yn))], (di, -dj, 0))
            mid = (a0 + a1) / 2; nrm = Vector((di, -dj, 0))
            if st_ or n in STAIR: continue   # no coping on / against a flight
            B.box('stone_trim', mid - nrm * 0.15 + Vector((0, 0, 0.06)), (abs(a1.x - a0.x) + 0.3 * abs(dj) + 0.02, abs(a1.y - a0.y) + 0.3 * abs(di) + 0.02, 0.12))

def front(F, length, Hh, st, rr, ground):
    """House front on a run: bays of windows, some balconies, ground floor shops / doors (kit.building's logic)."""
    gh, fh = 4.0, 3.2; floors = max(1, 1 + int((Hh - gh) / fh + 0.25)); bays = max(1, int(length / 2.9)); bw = length / bays
    ops = []
    for k in range(bays):
        uc = (k + 0.5) * bw
        if ground and bw > 2.6 and rr.random() < 0.5: ops.append(dict(u=uc - 1.1, v=0, w=2.2, h=2.8, k='shop'))
        elif ground and rr.random() < 0.4: ops.append(dict(u=uc - 0.6, v=0.12, w=1.2, h=2.4, k='door'))
        elif bw > 1.6: ops.append(dict(u=uc - 0.5, v=1.0, w=1.0, h=1.5, k='win'))
    for f in range(1, floors):
        v = gh + (f - 1) * fh
        if v + 2.4 > Hh: break
        for k in range(bays):
            uc = (k + 0.5) * bw
            if bw < 1.6: continue
            if rr.random() < 0.3 and f <= 2: ops.append(dict(u=uc - 0.55, v=v + 0.15, w=1.1, h=2.25, k='bal'))
            else: ops.append(dict(u=uc - 0.5, v=v + 0.8, w=1.0, h=1.5, k='win'))
    facade(B, F, length, Hh, st['wall'], ops)
    for o in ops:
        if o['k'] == 'shop': shopfront(B, F, o, roll=rr.choice(['rollshutter', 'rollshutter2']), awning=rr.choice(['awning_red', 'awning_green', 'awning_blue', None]), open_frac=rr.uniform(0.0, 0.3))
        elif o['k'] == 'door': door(B, F, o)
        elif o['k'] == 'bal': window(B, F, o, shutter=st['shut'], state=rr.choice(['open', 'closed', 'half']), sill=False); balcony(B, F, o['u'], o['w'], o['v'])
        else: window(B, F, o, shutter=st['shut'] if rr.random() < 0.8 else None, state=rr.choice(['open', 'closed', 'closed', 'half']))
    bx = lambda m, cu, cv, cw, su, sv, sw: B.box(m, (cu, cv, cw), (su, sv, sw), None, F)
    bx('stone', length / 2, 0.45, 0.03, length, 0.9, 0.06)
    for f in range(1, floors):
        v = gh + (f - 1) * fh - 0.06
        if v < Hh - 1: bx('stone_trim', length / 2, v, 0.05, length, 0.14, 0.1)
    for k, (hh, out) in enumerate(((0.1, 0.1), (0.12, 0.2), (0.08, 0.3))): bx('stone_trim', length / 2, Hh - 0.35 + k * 0.1, out / 2, length, hh, out)
    if rr.random() < 0.4: downpipe(B, F @ Vector((0.25, 0.05, 0.12)), F @ Vector((0.25, Hh - 0.3, 0.12)))
    return ops

def shed_front(F, length, Hh, rr):
    facade(B, F, length, Hh, 'corr', [])
    B.box('concrete', (length / 2, 0.6, 0.06), (length, 1.2, 0.12), None, F)          # concrete plinth
    B.box('iron', (length / 2, Hh - 0.15, 0.12), (length, 0.3, 0.24), None, F)         # eaves beam
    if length > 6 and rr.random() < 0.6:                                                # roller door
        u = rr.uniform(1, length - 5); B.box('rollshutter', (u + 2, 2.1, 0.05), (4, 4.2, 0.1), None, F)

def rampart_front(F, length, Hh, ledge=False):
    # vertical face on the block line (= its collider) with a sloping talus at the foot (1.4 m high, 0.3 m out):
    # a battered face leaning a metre out of the collider let players walk into the wall's foot
    P0 = lambda u, v, w: F @ Vector((u, v, w)); R3 = F.to_3x3(); th, to = min(1.4, Hh * 0.5), 0.3
    B.poly('rampart', [P0(0, th, 0), P0(length, th, 0), P0(length, Hh, 0), P0(0, Hh, 0)])
    B.poly('rampart', [P0(0, 0, to), P0(length, 0, to), P0(length, th, 0), P0(0, th, 0)])
    polyN('rampart', [P0(0, 0, 0), P0(0, 0, to), P0(0, th, 0)], R3 @ Vector((-1, 0, 0)))
    polyN('rampart', [P0(length, 0, 0), P0(length, 0, to), P0(length, th, 0)], R3 @ Vector((1, 0, 0)))
    B.box('stone', (length / 2, Hh * 0.4, 0.1), (length, 0.35, 0.3), None, F)
    n = max(1, int(length / 1.6))
    for k in range(n): B.box('rampart', ((k + 0.5) * length / n, Hh + 0.7, -0.4), (0.95, 1.4, 0.8), None, F)

# ---------------------------------------------------------------- buildings: the game's own collider blocks
# (dumpgrid.mjs 'solids'): every wall block gets real façades on the sides that face a street / square, its roof
# terrace at the collider top; thin colliders (parapets, map-edge wall, lintels, terrace walls) are built as stone.
SOL = D.get('solids', [])
CEIL = 3.6                                                         # buildings.js CEIL (clear height under a mass)
WL = [(w['ax'], w['p'], min(w['a'], w['b']), max(w['a'], w['b'])) for w in D['walls']]
def on_wall_line(b):
    for ax, p, a0, a1 in WL:
        if ax == 'x' and abs((b[2] + b[5]) / 2 - p) < 0.35 and b[0] >= a0 - 0.3 and b[3] <= a1 + 0.3: return True
        if ax == 'z' and abs((b[0] + b[3]) / 2 - p) < 0.35 and b[2] >= a0 - 0.3 and b[5] <= a1 + 0.3: return True
    return False
blocks = [s_ for s_ in SOL if s_['tag'] == 'bld' and min(s_['b'][3] - s_['b'][0], s_['b'][5] - s_['b'][2]) >= 1.9 and s_['b'][4] - s_['b'][1] >= 2.5]
thin = [s_ for s_ in SOL if s_['tag'] in ('bld', 'terrain') and not s_.get('floor') and s_ not in blocks]
WALLMATS = ['plaster_yellow', 'plaster_beige', 'plaster_white', 'plaster_red', 'plaster_peel', 'plaster_worn']
def cell_of(x, z): return int(math.floor((x - X0) / C)), int(math.floor((z - Z0) / C))
nf = 0; BSTYLE = []; NBLIND = [0]
# clutter along the walls for the game's photoreal props (hdprops.js): [model, x, y, z, ry] in game coordinates,
# near the corners of each façade run (doors and shop fronts sit towards the middle), no collider (small, against the wall)
SCAT = []
CLUT = {'house': ['trashbag', 'trashbag', 'cardboard_box_01', 'propane_tank', 'metal_jerrycan', 'plastic_crate_03', 'metal_trash_can', 'plastic_monobloc_chair_01', 'cement_bag', 'utility_box_01', 'fire_hydrant'],
        'shed': ['portable_generator', 'metal_tool_chest', 'hand_truck', 'industrial_storage_cart', 'metal_jerrycan_green', 'compost_bags', 'propane_tank', 'utility_box_02', 'trashbag', 'plastic_crate_01']}
DEPTH = {'industrial_storage_cart': 0.6, 'compost_bags': 0.5, 'portable_generator': 0.35, 'utility_box_02': 0.25, 'utility_box_01': 0.25}
# city detail pass: small clutter clusters along the walls (jars, crates, cans, sacks...), every ~3.5 m with a chance
SMALL = {'house': ['planter_pot_clay', 'ceramic_vase_01', 'ceramic_vase_02', 'ceramic_vase_03', 'ceramic_vase_04', 'antique_ceramic_vase_01',
                   'wicker_basket_01', 'wooden_bucket_01', 'plastic_bottle_gallon', 'can_rusted', 'oil_tin', 'wooden_stool_01',
                   'folding_wooden_stool', 'plastic_jerrycan', 'cement_bag', 'trashbag', 'cardboard_box_01', 'wooden_crate_01'],
         'shed': ['ammo_box', 'can_rusted', 'oil_tin', 'plastic_jerrycan', 'small_lpg_tank', 'wooden_crate_02', 'plastic_crate_02',
                  'metal_jerrycan', 'plastic_bottle_gallon', 'cement_bag', 'WetFloorSign_01', 'wooden_crate_01'],
         'rampart': ['ammo_box', 'wooden_crate_01', 'cement_bag', 'can_rusted', 'plastic_jerrycan', 'wooden_crate_02']}
SDEPTH = {'wooden_crate_01': 0.25, 'wooden_crate_02': 0.3, 'wicker_basket_01': 0.25, 'folding_wooden_stool': 0.3, 'wooden_stool_01': 0.28}
SMALL['military'] = ['ammo_box', 'ammo_box', 'metal_jerrycan_green', 'wooden_military_crate', 'old_military_crate', 'cement_bag', 'plastic_jerrycan', 'can_rusted']
CLUT['military'] = ['sandbag_wall', 'sandbag_wall', 'portable_generator', 'metal_jerrycan_green', 'wooden_military_crate', 'cement_bag', 'utility_box_02', 'old_military_crate', 'trashbag']
DEPTH['sandbag_wall'] = 0.32
SDEPTH.update({'wooden_military_crate': 0.3, 'old_military_crate': 0.3})
# the story: the defenders hold the citadel and both bomb sites (A: Place de l'Église -56,-12; B: Chantier naval 60,-6),
# their supplies are stacked along the walls there; the rest of the town is civilian (jars, crates, sacks, laundry)
def military(x, z): return z < -30 or math.hypot(x + 56, z + 12) < 16 or math.hypot(x - 60, z + 6) < 18
def block_at(x, z, y):
    for b_ in blocks:
        b = b_['b']
        if b[0] - 0.05 <= x <= b[3] + 0.05 and b[2] - 0.05 <= z <= b[5] + 0.05 and b[1] - 0.1 <= y <= b[4]: return b
    return None
def emit(n, p, ry): SCAT.append([n, round(p.x, 3), round(p.z, 3), round(-p.y, 3), round(ry, 3)])
def dress_front(F, Lr, Hh, ops, mil=False):
    # facade details on upper floors: split AC units next to windows, wall lamps over doors and shops, security
    # cameras in the defenders' zone, then cables / washing lines strung to the facade across the street
    R3 = F.to_3x3(); w = R3 @ Vector((0, 0, 1)); gx, gz = w.x, -w.y; ry = math.atan2(gx, gz)
    o0 = F @ Vector((0, 0, 0)); rr = random.Random(int(o0.x * 131 + o0.y * 71 + o0.z * 3))
    for o in ops:
        if o['k'] in ('win', 'bal') and o['v'] > 3.5 and rr.random() < 0.22:
            u = o['u'] + o['w'] + 0.5 if rr.random() < 0.5 else o['u'] - 0.5
            if 0.5 < u < Lr - 0.5: emit('exterior_aircon_unit', F @ Vector((u, o['v'] + (0.15 if o['k'] == 'win' else 1.0), 0.2)), ry)
        if o['k'] in ('shop', 'door') and rr.random() < 0.5:
            emit('security_camera_01' if mil and rr.random() < 0.4 else 'industrial_wall_lamp', F @ Vector((o['u'] + o['w'] / 2, o['v'] + o['h'] + 0.35, 0.07)), ry)
    # lines across the street (only from facades facing +x / +z, so each line is made once)
    if Hh < 5.5 or not (gx > 0.5 or gz > 0.5): return
    u = 1.5 + rr.random() * 3
    while u < Lr - 1.0:
        v = rr.uniform(3.9, min(Hh - 0.6, 8.5)); a = F @ Vector((u, v, 0.05)); d = 0.5
        while d < 11:
            q = F @ Vector((u, v, d)); b = block_at(q.x, -q.y, q.z)
            if b: break
            d += 0.25
        if 3.0 < d < 11:
            q = F @ Vector((u + rr.uniform(-1.2, 1.2), v + rr.uniform(-0.6, 0.4), d - 0.05))
            kd = '~laundry' if not mil and rr.random() < 0.7 else '~cable'
            SCAT.append([kd, round(a.x, 3), round(a.z, 3), round(-a.y, 3), round(q.x, 3), round(q.z, 3), round(-q.y, 3)])
        u += 2.8 + rr.random() * 3.5
def dress_rampart(F, Lr, Hh):
    # citadel walls: floodlights and cameras watching the approaches
    R3 = F.to_3x3(); w = R3 @ Vector((0, 0, 1)); ry = math.atan2(w.x, -w.y)
    o0 = F @ Vector((0, 0, 0)); rr = random.Random(int(o0.x * 37 + o0.y * 91))
    u = 2 + rr.random() * 4
    while u < Lr - 1:
        emit('security_light' if rr.random() < 0.6 else 'security_camera_01', F @ Vector((u, min(Hh - 0.6, 3.6), 0.25)), ry)
        u += 7 + rr.random() * 6
def scatter_run(F, Lr, base, kind, rr):
    R3 = F.to_3x3(); w = R3 @ Vector((0, 0, 1))
    gx, gz = w.x, -w.y
    for u in (0.9, Lr - 0.9):
        if rr.random() > 0.32 or kind not in CLUT: continue
        n = rr.choice(CLUT[kind]); d = DEPTH.get(n, 0.32)
        p = F @ Vector((u, 0, d))
        SCAT.append([n, round(p.x, 3), round(base, 3), round(-p.y, 3), round(math.atan2(gx, gz) + (rr.random() - 0.5) * 0.5, 3)])
        if rr.random() < 0.3 and kind == 'house':
            SCAT.append(['power_box_01', round((F @ Vector((u + (0.8 if u < 1 else -0.8), 1.2, 0.2))).x, 3), round(base + 1.2, 3), round(-(F @ Vector((u + (0.8 if u < 1 else -0.8), 1.2, 0.2))).y, 3), round(math.atan2(gx, gz), 3)])
        if rr.random() < 0.35 and kind == 'shed':
            q = F @ Vector((u + (1.2 if u < 1 else -1.2), 2.9, 0.2))
            SCAT.append(['exterior_aircon_unit', round(q.x, 3), round(base + 2.9, 3), round(-q.y, 3), round(math.atan2(gx, gz), 3)])
    # clusters of 1-4 small items in between the run ends
    u = 2.2 + rr.random() * 1.5
    while u < Lr - 2.0:
        if rr.random() < 0.5:
            for k in range(1 + int(rr.random() * 3.5)):
                n = rr.choice(SMALL.get(kind, SMALL['house'])); d = SDEPTH.get(n, 0.2) + rr.random() * 0.15
                p = F @ Vector((u + (rr.random() - 0.5) * 0.9, 0, d))
                SCAT.append([n, round(p.x, 3), round(base, 3), round(-p.y, 3), round(math.atan2(gx, gz) + (rr.random() - 0.5) * 2.0, 3)])
        u += 3.0 + rr.random() * 1.5
for bi, s_ in enumerate(blocks):
    x0, y0, z0, x1, y1, z1 = s_['b']; xm, zm = (x0 + x1) / 2, (z0 + z1) / 2
    rr = random.Random(bi * 7919 + int(xm * 13 + zm * 7))
    kind = 'shed' if s_['m'] == 'metal' else ('rampart' if zm < -34 or (zm < -26 and xm > 30) else 'house')
    st = dict(kind=kind, wall=rr.choice(WALLMATS), shut=rr.choice(['shutter_green', 'shutter_blue', 'shutter_wood']), seed=bi)
    BSTYLE.append(st)
    # sides: (outward di, dj, line, t-range)
    for di, dj in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        line = x1 if di > 0 else x0 if di < 0 else (z1 if dj > 0 else z0)
        ta, tb = (z0, z1) if di else (x0, x1)
        cells = []
        t = ta
        while t < tb - 0.01:
            t2 = min(tb, math.floor((t - (Z0 if di else X0)) / C + 1) * C + (Z0 if di else X0))
            mx, mz = (line + di * 0.5, (t + t2) / 2) if di else ((t + t2) / 2, line + dj * 0.5)
            i, j = cell_of(mx, mz); c = ch(i, j)
            base = None
            if walk(c):
                yb = LEVEL.get(c)
                if yb is None: yb = max(stair_levels(c, i, j)[:2])
                base = max(y0, yb) if y0 > 0 else yb
                if base >= y1 - 1.0: base = None
            cells.append((t, t2, base)); t = t2
        # sides with no street in front (another building, a covered passage, a step up to the top): a blind wall all
        # the same, so the block is never open / see-through where it rises above its neighbour or the view reaches it
        blind = []
        for t, t2, b_ in cells:
            if b_ is not None: continue
            if blind and abs(blind[-1][1] - t) < 1e-6: blind[-1][1] = t2
            else: blind.append([t, t2])
        for ra, rb in blind:
            yb = y0
            if di: org, ud = (P(line, rb, yb), (0, 1, 0)) if di > 0 else (P(line, ra, yb), (0, -1, 0))
            else: org, ud = (P(ra, line, yb), (1, 0, 0)) if dj > 0 else (P(rb, line, yb), (-1, 0, 0))
            Fb = frame_of(org, ud); Lb = rb - ra
            B.poly({'house': st['wall'], 'shed': 'corr', 'rampart': 'rampart'}[kind], [Fb @ Vector((0, 0, 0)), Fb @ Vector((Lb, 0, 0)), Fb @ Vector((Lb, y1 - yb, 0)), Fb @ Vector((0, y1 - yb, 0))])
            NBLIND[0] += 1
        # merge consecutive cells with the same base
        runs_ = []
        for t, t2, b_ in cells:
            if b_ is None: continue
            if runs_ and abs(runs_[-1][1] - t) < 1e-6 and runs_[-1][2] == b_: runs_[-1][1] = t2
            else: runs_.append([t, t2, b_])
        for ra, rb, base in runs_:
            if di: org, ud = (P(line, rb, base), (0, 1, 0)) if di > 0 else (P(line, ra, base), (0, -1, 0))
            else: org, ud = (P(ra, line, base), (1, 0, 0)) if dj > 0 else (P(rb, line, base), (-1, 0, 0))
            F = frame_of(org, ud); Lr = rb - ra; Hh = y1 - base
            if base > y0 + 0.05:   # street above the block's foot (beside a flight of steps, a raised terrace): close below it
                B.poly({'house': st['wall'], 'shed': 'corr', 'rampart': 'rampart'}[kind], [F @ Vector((0, y0 - base, 0)), F @ Vector((Lr, y0 - base, 0)), F @ Vector((Lr, 0, 0)), F @ Vector((0, 0, 0))])
            if Lr >= 3.0 and kind != 'rampart': scatter_run(F, Lr, base, 'military' if military(xm, zm) and kind == 'house' else kind, random.Random(int(F.translation.x * 31 + F.translation.y * 17 + base * 7)))
            if kind == 'rampart' and Lr >= 4: dress_rampart(F, Lr, Hh)
            if kind == 'house': dress_front(F, Lr, Hh, front(F, Lr, Hh, st, rr, ground=(y0 == 0)), mil=military(xm, zm))
            elif kind == 'shed': shed_front(F, Lr, Hh, rr)
            else: rampart_front(F, Lr, Hh, ledge=base > y0 + 0.05)
            nf += 1
    m = {'house': 'stone_trim', 'shed': 'zinc', 'rampart': 'rampart'}[kind]
    B.poly(m, [P(x0, z0, y1), P(x1, z0, y1), P(x1, z1, y1), P(x0, z1, y1)])
    if y0 > 0: B.poly('plaster_white', [P(x0, z0, y0), P(x0, z1, y0), P(x1, z1, y0), P(x1, z0, y0)])   # passage ceiling
for s_ in thin:
    b = s_['b']
    if s_['tag'] == 'bld' and b[1] < 4.7 and on_wall_line(b): continue      # room walls: built below with openings
    c = ((b[0] + b[3]) / 2, -(b[2] + b[5]) / 2, (b[1] + b[4]) / 2); sz = (b[3] - b[0], b[5] - b[2], b[4] - b[1])
    B.box('stone' if s_['tag'] == 'terrain' else 'stone_trim', c, sz)
    B.box('stone_trim', (c[0], c[1], b[4] + 0.04), (sz[0] + 0.08, sz[1] + 0.08, 0.08))     # coping
# thin walls (rooms / galleries) with their openings
for w in D['walls']:
    y = w['y']; hh = w.get('ceil') or CEIL; m = {'corr': 'corr', 'stone': 'stone'}.get(w.get('m'), 'plaster_beige')
    if w['ax'] == 'x': org, ud = P(w['a'], w['p'], y), (1, 0, 0)
    else: org, ud = P(w['p'], w['a'], y), (0, -1, 0)
    F = frame_of(org, ud); L = w['b'] - w['a']
    ops = []
    for t0, t1, kind in w['open']:
        v0, v1 = {'win': (1.0, 2.3), 'door': (0, 2.4), 'gate': (0, 3.1)}[kind]; ops.append(dict(u=t0 - w['a'], v=v0, w=t1 - t0, h=v1 - v0))
    facade(B, F, L, hh, m, ops, depth=0.2, back=False)
    F2 = frame_of(org + F.to_3x3() @ Vector((L, 0, -0.2)), (-ud[0], -ud[1], 0)); facade(B, F2, L, hh, m, [dict(u=L - o['u'] - o['w'], v=o['v'], w=o['w'], h=o['h']) for o in ops], depth=0.0, back=False)
# sea
B.poly('water', [P(-300, 56, -1.1), P(300, 56, -1.1), P(300, 400, -1.1), P(-300, 400, -1.1)])
if os.environ.get('SCATTER'):
    import json as _j; _j.dump(SCAT, open(os.environ['SCATTER'], 'w')); print('SCATTER', len(SCAT))

# ---------------------------------------------------------------- Moorish fountains (Place Ronde, Médina)
# octagonal basin faced with a zellige frieze under a limestone rim, a zellige-tiled column carrying two stone bowls,
# water in the three of them, and a zellige medallion in the paving around. The kit keeps the 3.2 m basin collider.
FOUNTAINS = [(1.5, 21.5, 0.0), (0.0, -6.6, 3.0)]
def fountain(fx, fz, Y):
    oc = lambda r, k: (fx + r * math.cos(math.pi / 8 + k * math.pi / 4), fz + r * math.sin(math.pi / 8 + k * math.pi / 4))
    up = Vector((0, 0, 1))
    def wall(mat, r0, y0, r1, y1, out=True):   # frustum side faces, r0 at y0 -> r1 at y1
        for k in range(8):
            a0, a1, b0, b1 = oc(r0, k), oc(r0, k + 1), oc(r1, k), oc(r1, k + 1)
            m = ((a0[0] + a1[0]) / 2 - fx, (a0[1] + a1[1]) / 2 - fz); n = Vector((m[0], -m[1], 0)).normalized() * (1 if out else -1)
            polyN(mat, [P(a0[0], a0[1], y0), P(a1[0], a1[1], y0), P(b1[0], b1[1], y1), P(b0[0], b0[1], y1)], n)
    def ring(mat, r0, r1, y, n=up):              # flat octagonal ring (r0 < r1), or a disc when r0 = 0
        for k in range(8):
            if r0 <= 0: polyN(mat, [P(fx, fz, y), P(*oc(r1, k), y), P(*oc(r1, k + 1), y)], n)
            else: polyN(mat, [P(*oc(r0, k), y), P(*oc(r0, k + 1), y), P(*oc(r1, k + 1), y), P(*oc(r1, k), y)], n)
    R0 = 1.72
    ring('zellige_green', R0 + 0.02, R0 + 0.75, Y + 0.012)                 # medallion in the paving
    ring('stone_trim', R0 + 0.75, R0 + 0.95, Y + 0.014)                      # its stone border
    wall('zellige_band', R0, Y, R0, Y + 0.6)                               # basin: zellige frieze
    wall('stone_trim', R0 + 0.05, Y + 0.6, R0 + 0.05, Y + 0.8)             # limestone rim
    ring('stone_trim', R0 - 0.26, R0 + 0.05, Y + 0.8)
    wall('stone_trim', R0 - 0.26, Y + 0.5, R0 - 0.26, Y + 0.8, out=False)
    ring('pool', 0, R0 - 0.26, Y + 0.62)
    wall('zellige_green', 0.3, Y + 0.5, 0.26, Y + 1.45)                    # column
    wall('stone_trim', 0.3, Y + 1.35, 1.0, Y + 1.62)                       # lower bowl
    wall('stone_trim', 1.0, Y + 1.62, 1.0, Y + 1.7); ring('stone_trim', 0.9, 1.0, Y + 1.7)
    wall('stone_trim', 0.9, Y + 1.6, 0.9, Y + 1.7, out=False); ring('pool', 0, 0.9, Y + 1.64)
    ring('stone_trim', 0, 0.3, Y + 1.35, Vector((0, 0, -1)))
    wall('zellige_green', 0.15, Y + 1.64, 0.13, Y + 2.05)                  # upper stem and bowl
    wall('stone_trim', 0.15, Y + 2.0, 0.45, Y + 2.15); ring('stone_trim', 0.38, 0.45, Y + 2.15)
    wall('stone_trim', 0.38, Y + 2.08, 0.38, Y + 2.15, out=False); ring('pool', 0, 0.38, Y + 2.1)
    ring('stone_trim', 0, 0.15, Y + 2.0, Vector((0, 0, -1)))
    wall('stone_trim', 0.1, Y + 2.1, 0.1, Y + 2.3); wall('stone_trim', 0.1, Y + 2.3, 0.0, Y + 2.48)  # finial
for f_ in FOUNTAINS: fountain(*f_)
objs = B.build()
print('MAP faces', sum(len(o.data.polygons) for o in objs), 'blind', NBLIND[0], 'fronts', nf, 'blocks', len(blocks), 'thin', len(thin))
bpy.ops.wm.save_as_mainfile(filepath=OUT)
GLB = os.environ.get('GLB')
if GLB:
    # the game binds its own materials by node name (map_<material>): no material data in the file
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(o.name != 'map_water')
    bpy.ops.export_scene.gltf(filepath=GLB, export_format='GLB', use_selection=True, export_materials='NONE', export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6, export_normals=True, export_texcoords=True, export_apply=True, export_yup=True)
    print('GLB', GLB, os.path.getsize(GLB))

if PREV:
    sc = bpy.context.scene
    ev = lambda k, d: Vector(tuple(float(v) for v in os.environ.get(k, d).split(',')))
    cg, tg = ev('CAM', '0,1.7,50'), ev('TGT', '0,3,20')
    cam = bpy.data.cameras.new('cam'); cam.lens = float(os.environ.get('LENS', 24)); co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co)
    co.location = P(cg.x, cg.z, cg.y); co.rotation_euler = (P(tg.x, tg.z, tg.y) - co.location).to_track_quat('-Z', 'Y').to_euler(); sc.camera = co
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; N = w.node_tree.nodes
    sky = N.new('ShaderNodeTexSky'); sky.sun_elevation = math.radians(40); sky.sun_rotation = math.radians(200)
    try: sky.sun_disc = False
    except Exception: pass
    w.node_tree.links.new(sky.outputs[0], N['Background'].inputs[0]); N['Background'].inputs[1].default_value = 0.35
    sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 4.5; sun.angle = math.radians(1.5); so = bpy.data.objects.new('sun', sun); sc.collection.objects.link(so)
    so.rotation_euler = Vector((-0.45, 0.55, 0.7)).to_track_quat('Z', 'Y').to_euler()
    sc.render.engine = 'CYCLES'; sc.cycles.samples = SAMPLES; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 4
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = 1920, 1080, PCT
    try: sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
    except Exception: pass
    sc.render.filepath = PREV; bpy.ops.render.render(write_still=True); print('RENDERED', PREV)
