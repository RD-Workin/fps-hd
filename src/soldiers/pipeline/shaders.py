# Procedural high-detail shaders (baked to the atlas). Object-space coords so the pattern is seamless across UV islands.
import bpy
def lin(c): return tuple((x ** 2.2) for x in c) + (1,)
class NB:
    def __init__(s, mat):
        s.m = mat; s.nt = mat.node_tree; s.N = s.nt.nodes; s.L = s.nt.links
        s.bsdf = s.N['Principled BSDF']; s.coord = s.n('ShaderNodeTexCoord')
    def n(s, t, **kw):
        x = s.N.new(t)
        for k, v in kw.items():
            if k.startswith('i_'): x.inputs[k[2:].replace('_', ' ')].default_value = v
            else: setattr(x, k, v)
        return x
    def link(s, a, b): s.L.new(a, b)
    def noise(s, scale, detail=4, rough=0.5, dist=0.0, vec=None, w=None):
        t = s.n('ShaderNodeTexNoise', i_Scale=scale, i_Detail=detail, i_Roughness=rough, i_Distortion=dist)
        if w is not None: t.noise_dimensions = '4D'; t.inputs['W'].default_value = w
        s.link(vec or s.coord.outputs['Object'], t.inputs['Vector']); return t.outputs['Fac']
    def ramp(s, fac, stops, constant=False):
        r = s.n('ShaderNodeValToRGB'); cr = r.color_ramp
        if constant: cr.interpolation = 'CONSTANT'
        while len(cr.elements) < len(stops): cr.elements.new(0.5)
        for e, (p, c) in zip(cr.elements, stops): e.position = p; e.color = c if len(c) == 4 else (c, c, c, 1) if isinstance(c, float) else c
        s.link(fac, r.inputs['Fac']); return r.outputs['Color']
    def mix(s, a, b, fac, mode='MIX'):
        m = s.n('ShaderNodeMix', data_type='RGBA', blend_type=mode)
        s.link(fac, m.inputs['Factor']) if not isinstance(fac, float) else setattr(m.inputs['Factor'], 'default_value', fac)
        for sock, v in ((m.inputs[6], a), (m.inputs[7], b)):
            if isinstance(v, tuple): sock.default_value = v
            else: s.link(v, sock)
        return m.outputs[2]
    def math(s, op, a, b=0.0):
        m = s.n('ShaderNodeMath', operation=op)
        for sock, v in ((m.inputs[0], a), (m.inputs[1], b)):
            if isinstance(v, (int, float)): sock.default_value = v
            else: s.link(v, sock)
        return m.outputs[0]
    def wave(s, scale, axis='Z', kind='BANDS', dist=0.0, detail=0.0, prof='SIN'):
        t = s.n('ShaderNodeTexWave', wave_type=kind, bands_direction=axis, wave_profile=prof, i_Scale=scale, i_Distortion=dist, i_Detail=detail)
        s.link(s.coord.outputs['Object'], t.inputs['Vector']); return t.outputs['Fac']
    def bump(s, h, strength, dist=0.002):
        b = s.n('ShaderNodeBump', i_Strength=strength, i_Distance=dist); s.link(h, b.inputs['Height'])
        s.link(b.outputs['Normal'], s.bsdf.inputs['Normal'])
    def out(s, color=None, rough=0.8, metal=0.0):
        if color is not None:
            if isinstance(color, tuple): s.bsdf.inputs['Base Color'].default_value = color
            else: s.link(color, s.bsdf.inputs['Base Color'])
        if isinstance(rough, float): s.bsdf.inputs['Roughness'].default_value = rough
        else: s.link(rough, s.bsdf.inputs['Roughness'])
        s.bsdf.inputs['Metallic'].default_value = metal
        s.m['metal'] = metal

def fabric_h(b, scale=900, wrinkle=0.6):
    weave = b.math('MULTIPLY', b.wave(scale, 'X'), b.wave(scale, 'Z'))
    wr = b.noise(7, 3, 0.55, dist=1.5)
    return b.math('ADD', b.math('MULTIPLY', weave, 0.02), b.math('MULTIPLY', wr, wrinkle))

PAL = {
    # attackers: woodland green camo, ranger-green gear, black boots / balaclava
    'ATK': dict(camo=[(0.40, 0.41, 0.27), (0.23, 0.29, 0.16), (0.34, 0.25, 0.16), (0.08, 0.08, 0.07), (0.52, 0.50, 0.37)],
                gear=((0.21, 0.23, 0.155), (0.145, 0.155, 0.11)), web=(0.16, 0.17, 0.12), helmet=((0.26, 0.28, 0.20), (0.19, 0.21, 0.15)),
                boot=((0.17, 0.15, 0.13), (0.09, 0.08, 0.07)), bala=((0.25, 0.26, 0.19), (0.19, 0.20, 0.15)), glove=((0.11, 0.11, 0.10), (0.07, 0.07, 0.065)),
                dust=(0.62, 0.55, 0.43)),
    # defenders: arid 5-tone camo, coyote gear, tan boots / balaclava
    'DEF': dict(camo=[(0.58, 0.51, 0.38), (0.40, 0.38, 0.25), (0.45, 0.32, 0.21), (0.20, 0.18, 0.13), (0.70, 0.65, 0.52)],
                gear=((0.44, 0.36, 0.25), (0.33, 0.27, 0.19)), web=(0.37, 0.31, 0.22), helmet=((0.47, 0.41, 0.30), (0.37, 0.32, 0.23)),
                boot=((0.46, 0.37, 0.25), (0.31, 0.25, 0.17)), bala=((0.42, 0.37, 0.28), (0.34, 0.30, 0.22)), glove=((0.17, 0.16, 0.13), (0.10, 0.10, 0.09)),
                dust=(0.66, 0.58, 0.45)),
}

def reset(m):
    nt = m.node_tree; metal = m.get('metal', 0.0)
    for nd in list(nt.nodes): nt.nodes.remove(nd)
    b = nt.nodes.new('ShaderNodeBsdfPrincipled'); b.name = 'Principled BSDF'
    o = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(b.outputs[0], o.inputs[0])

def dusty(b, col, amount, D):
    """dust / mud toward the ground (object z) broken by noise: boots, knees, trouser legs"""
    sep = b.n('ShaderNodeSeparateXYZ'); b.link(b.coord.outputs['Object'], sep.inputs[0])
    low = b.math('POWER', b.math('MAXIMUM', b.math('SUBTRACT', 1.0, b.math('MULTIPLY', sep.outputs['Z'], 1.7)), 0.0), 2.0)
    brk = b.ramp(b.noise(18, 4, 0.6, w=4.0), [(0.35, (0, 0, 0, 1)), (0.7, (1, 1, 1, 1))])
    f = b.math('MINIMUM', b.math('MULTIPLY', b.math('MULTIPLY', low, brk), amount), 0.85)
    return b.mix(col, lin(D), f)

def build(M, team='DEF'):
    T = PAL[team]
    for m in M.values(): reset(m)
    # --- camo uniform (original 5-tone pattern, palette per team) + edge wear and dust
    b = NB(M['camo'])
    c0, c1, c2, c3, c4 = [lin(c) for c in T['camo']]
    col = b.mix(c0, c1, b.ramp(b.noise(10, 3, 0.55, w=1.0), [(0, (0, 0, 0, 1)), (0.53, (1, 1, 1, 1))], True))
    col = b.mix(col, c2, b.ramp(b.noise(14, 3, 0.6, w=7.0), [(0, (0, 0, 0, 1)), (0.6, (1, 1, 1, 1))], True))
    col = b.mix(col, c3, b.ramp(b.noise(20, 2, 0.6, w=3.0), [(0, (0, 0, 0, 1)), (0.66, (1, 1, 1, 1))], True))
    col = b.mix(col, c4, b.ramp(b.noise(28, 2, 0.5, w=9.0), [(0, (0, 0, 0, 1)), (0.7, (1, 1, 1, 1))], True))
    # fabric weave visible in the colour (thread-level contrast) + large faded areas
    weave = b.math('MULTIPLY', b.wave(900, 'X'), b.wave(900, 'Z'))
    col = b.mix(col, b.ramp(weave, [(0, (0.95, 0.95, 0.95, 1)), (1, (1.02, 1.02, 1.02, 1))]), 1.0, 'MULTIPLY')
    grime = b.ramp(b.noise(3, 4, 0.6, w=2), [(0.3, (1, 1, 1, 1)), (0.8, (0.78, 0.74, 0.68, 1))])
    col = b.mix(col, grime, 1.0, 'MULTIPLY')
    col = dusty(b, col, 0.9, T['dust'])
    b.out(col, 0.88); b.bump(fabric_h(b), 0.35, 0.01)
    # --- gear (cordura) with MOLLE webbing rows
    b = NB(M['gear'])
    base, dk = lin(T['gear'][0]), lin(T['gear'][1])
    molle = b.ramp(b.wave(40, 'Z', prof='SAW'), [(0, (0, 0, 0, 1)), (0.55, (1, 1, 1, 1))], True)
    col = b.mix(base, dk, b.math('MULTIPLY', b.ramp(b.noise(9, 4, 0.6), [(0.3, (0, 0, 0, 1)), (0.8, (1, 1, 1, 1))]), 0.6))
    col = b.mix(col, dk, b.math('MULTIPLY', molle, 0.35))
    col = dusty(b, col, 0.5, T['dust'])
    h = b.math('ADD', fabric_h(b, 1400, 0.25), b.math('MULTIPLY', molle, 0.35))
    b.out(col, 0.84); b.bump(h, 0.35, 0.006)
    b = NB(M['webbing']); b.out(lin(T['web']), 0.8); b.bump(b.wave(1800, 'X'), 0.2, 0.002)
    # --- gloves (synthetic leather + knuckle), boots (suede + leather), balaclava (knit)
    b = NB(M['glove']); b.out(b.mix(lin(T['glove'][0]), lin(T['glove'][1]), b.noise(30, 3)), 0.62); b.bump(b.noise(220, 3), 0.25)
    b = NB(M['boot']); col = b.mix(lin(T['boot'][0]), lin(T['boot'][1]), b.noise(14, 4, 0.6)); col = dusty(b, col, 1.2, T['dust'])
    b.out(col, 0.86); b.bump(b.noise(300, 4), 0.3)
    b = NB(M['balaclava']); b.out(b.mix(lin(T['bala'][0]), lin(T['bala'][1]), b.noise(25, 3)), 0.95); b.bump(b.noise(150, 3), 0.2)
    # --- helmet (matte painted + grit + chipped edges), rubber/polymer, metal, lens, armband
    b = NB(M['helmet']); col = b.mix(lin(T['helmet'][0]), lin(T['helmet'][1]), b.noise(6, 5, 0.65))
    chips = b.ramp(b.noise(45, 5, 0.7), [(0.79, (0, 0, 0, 1)), (0.81, (1, 1, 1, 1))])
    col = b.mix(col, lin((0.12, 0.12, 0.11)), b.math('MULTIPLY', chips, 0.8))
    b.out(col, b.ramp(b.noise(40, 4), [(0, (0.6, 0.6, 0.6, 1)), (1, (0.85, 0.85, 0.85, 1))])); b.bump(b.noise(120, 6, 0.7), 0.25)
    b = NB(M['rubber']); b.out(lin((0.09, 0.09, 0.085)), 0.75); b.bump(b.noise(160, 3), 0.25)
    b = NB(M['polymer']); b.out(lin((0.08, 0.08, 0.075)), 0.55); b.bump(b.noise(400, 2), 0.12)
    b = NB(M['fde']); b.out(b.mix(lin((0.50, 0.42, 0.30)), lin((0.42, 0.35, 0.25)), b.noise(20, 4)), 0.6); b.bump(b.noise(500, 2), 0.12)
    b = NB(M['metal']); col = b.mix(lin((0.07, 0.07, 0.07)), lin((0.25, 0.24, 0.23)), b.ramp(b.noise(60, 5, 0.7), [(0.62, (0, 0, 0, 1)), (0.75, (1, 1, 1, 1))]))
    b.out(col, b.ramp(b.noise(40, 4), [(0, (0.35, 0.35, 0.35, 1)), (1, (0.55, 0.55, 0.55, 1))]), 1.0); b.bump(b.noise(300, 3), 0.1)
    b = NB(M['lens']); b.out(lin((0.03, 0.035, 0.04)), 0.08, 0.6)
    b = NB(M['armband']); b.out(lin((0.82, 0.82, 0.82)), 0.75); b.bump(b.noise(200, 3), 0.15)
