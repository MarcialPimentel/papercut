# Fighter model v7, "open sleeves" (Marz, 2026-12-30: "i think D2 looks the coolest"). Side-on, bare wrists, and the big
# sleeves hang loose from the shoulders. Starts from v6 (its rig, head and sword) and writes art/fighters/samurai.blend
# and public/models/samurai.glb.
#   blender -b art/fighters/versions/samurai-v6.blend --python art/fighters/build_v7.py
# Shapes are [(x, z)...] in model units (4 tall), x toward the rival. Arms are drawn along the arm instead: u from the
# shoulder toward the hand, v toward the underside. The game turns them to the hands (src/render/fighter.ts).
import bpy, os
D = bpy.data
HERE = os.path.dirname(os.path.abspath(__file__))
STEP = 0.04  # between two sheets of the stack; layer 0 is at the back
COLL = D.objects['hand_L_paper'].users_collection
RIG = [o for o in D.objects if o.type == 'EMPTY']
WORLD = {o.name: o.matrix_world.translation.copy() for o in RIG}

def make(name, parent, faces, layer, along=False):
    """One sheet of paper: faces[0] is the paper, the rest are printed on it."""
    if name in D.objects: D.objects.remove(D.objects[name])
    me, mats, verts, polys = D.meshes.new(name), [], [], []
    p = WORLD[parent]
    for i, (mat, pts) in enumerate(faces):
        if mat not in mats: mats.append(mat)
        if along: pts = [(p.x + u, p.z - v) for u, v in pts]
        if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(pts, pts[1:] + pts[:1])) > 0: pts = pts[::-1]
        polys.append(list(range(len(verts), len(verts) + len(pts))))
        verts += [(x, -layer * STEP - (0.004 + 0.0005 * i if i else 0), z) for x, z in pts]
    me.from_pydata(verts, [], polys)
    for m in mats: me.materials.append(D.materials['pc_' + m])
    for q, (m, _) in zip(me.polygons, faces): q.material_index = mats.index(m)
    o = D.objects.new(name, me)
    for c in COLL: c.objects.link(o)
    o.parent = D.objects[parent]
    o.matrix_parent_inverse = D.objects[parent].matrix_world.inverted()

def relayer(name, layer):
    """Move a v6 piece to its place in the stack."""
    o = D.objects[name]
    back = max((o.matrix_world @ v.co).y for v in o.data.vertices)
    inv = o.matrix_world.inverted()
    for v in o.data.vertices:
        w = o.matrix_world @ v.co
        w.y += -layer * STEP - back
        v.co = inv @ w

def drop(*starts):
    for o in [o for o in D.objects if o.type == 'MESH' and o.name.startswith(starts)]: D.objects.remove(o)

def move(name, x, z):
    """Move a rig pivot (its papers are redrawn afterwards)."""
    o = D.objects[name]; o.location.x += x - WORLD[name].x; o.location.z += z - WORLD[name].z
    bpy.context.view_layer.update()
    for e in RIG: WORLD[e.name] = e.matrix_world.translation.copy()

# Sumi's flower crest: every print on the v6 sleeve but the cord, centred, about 0.17 in radius.
o = D.objects['sumi_sleeve_L']; me = o.data
f = [(me.materials[p.material_index].name[3:], [((o.matrix_world @ me.vertices[i].co).x, (o.matrix_world @ me.vertices[i].co).z) for i in p.vertices]) for p in me.polygons]
f = [q for q in f[1:] if q[0] != 'cord']
cx, cz = (sum(q[k] for q in f[0][1]) / len(f[0][1]) for k in (0, 1))
FLOWER = [(m, [(x - cx, z - cz) for x, z in pts]) for m, pts in f]
crest = lambda x, z, r: [(m, [(x + a * r / .17, z + b * r / .17) for a, b in pts]) for m, pts in FLOWER]
rect = lambda x0, z0, x1, z1: [(x0, z0), (x1, z0), (x1, z1), (x0, z1)]

# Marz's front view of 2026-12-30 (reference/marz-front-2026-12-30.webp), read off in its own pixels: 373 to a model unit.
px = lambda pts: [((x - 512) / 373, (1505 - y) / 373) for x, y in pts]
SLEEVE = [(600, 512), (684, 512), (690, 540), (951, 912), (694, 1002)]
CUFF = [(668, 814), (742, 841), (790, 856), (918, 881), (940, 908), (697, 988)]
CURLS = [[(829, 765), (806, 732), (780, 718), (752, 713), (722, 719), (700, 735), (690, 762), (698, 784), (716, 794), (734, 792), (746, 779), (740, 768), (744, 758), (765, 750), (795, 753)],
         [(742, 842), (756, 812), (780, 792), (812, 786), (845, 795), (870, 818), (884, 840), (850, 825), (825, 826), (803, 837), (790, 857)]]
def curls(x, z, k, turn, role):
    """The drawing's two wave curls, centred on (x, z)."""
    return [(role, [(x + turn * (a - 787) / 373 * k, z + (785 - b) / 373 * k) for a, b in c]) for c in CURLS]

drop('upper_', 'kami_sleeve', 'sumi_sleeve', 'kimono', 'obi', 'apron', 'robe', 'neck', 'hakama', 'feet')
move('head', -.09, 2.86); move('arm_L', .10, 2.56); move('arm_R', -.06, 2.56)

# ---------- legs and body, back to front ----------
make('feet_R', 'skirt_R', [('ink', [(-.90, 0), (-.12, 0), (-.14, .10), (-.46, .28), (-.84, .28)])], 0)
make('hakama_R', 'skirt_R', [('hakamaDark', [(-.32, 1.90), (.14, 1.90), (.12, 1.0), (-.02, .22), (-1.0, .22), (-.62, 1.10)])], 1)
make('feet_L', 'skirt_L', [('ink', [(.14, 0), (.90, 0), (.88, .10), (.56, .28), (.18, .28)])], 3)
make('hakama_L', 'skirt_L', [('hakama', [(-.20, 1.90), (.30, 1.90), (.56, 1.10), (.92, .22), (-.12, .22), (-.06, 1.0)])] + [('hakamaDark', p) for p in ([(.08, 1.70), (.10, 1.70), (.22, .24), (.18, .24)], [(.20, 1.70), (.22, 1.70), (.56, .24), (.52, .24)])], 4)
make('neck', 'torso', [('ink', [(-.16, 2.92), (.16, 2.92), (.14, 2.6), (-.16, 2.6)])], 4)
make('kimono', 'torso', [('kimono', [(-.18, 2.90), (.12, 2.90), (.32, 2.50), (.34, 1.84), (-.30, 1.84), (-.36, 2.4)]), ('ink', [(.10, 2.86), (.13, 2.86), (-.14, 2.06), (-.17, 2.06)])], 5)
make('saya', 'torso', [('ink', [(-.10, 1.98), (-.14, 1.86), (-1.00, 1.36), (-1.04, 1.46)]), ('accent', [(-.86, 1.555), (-.90, 1.43), (-.94, 1.405), (-.91, 1.53)])], 5)
# robe_R is the coat's skirt (the wave row above its hem is only worn with the Waves outfit), robe_L its chest.
make('robe_R', 'torso', [('robe', [(-.40, 1.92), (.20, 1.92), (.30, .92), (-.14, .84), (-.92, .72), (-.56, 1.4)]), ('kimono', [(-.90, .765), (-.14, .885), (.295, .965), (.29, 1.05), (-.15, .97), (-.86, .855)])]
     + curls(-.42, 1.05, .82, -1, 'kimono'), 6)
make('robe_L', 'torso', [('robe', [(-.24, 2.90), (-.02, 2.92), (.20, 2.40), (.16, 1.86), (-.36, 1.86), (-.44, 2.4)])], 7)
make('obi', 'torso', [('kimono', [(-.42, 2.04), (.33, 2.04), (.36, 1.80), (-.42, 1.78)])], 8)
# The knot and its two tails, from Marz's model guide (reference/marz-model-guide.webp).
make('obi_R', 'torso', [('kimono', [(.05, 1.86), (.15, 1.86), (.10, 1.16), (-.08, 1.20)])], 8.15)
make('obi_L', 'torso', [('kimono', [(.09, 1.86), (.19, 1.86), (.36, 1.30), (.18, 1.22)])], 8.3)
make('obi_knot', 'torso', [('kimono', [(.02, 2.07), (.20, 2.07), (.21, 1.77), (.03, 1.76)])], 8.45)

# ---------- the big sleeves, hanging loose from the shoulders like a jacket worn open ----------
back, front = (lambda q: [(-x * 1.08 + .14, z) for x, z in px(q)]), (lambda q: [(x * .86 + .02, z) for x, z in px(q)])
narrow, band = [(600, 512), (684, 512), (690, 540), (880, 880), (694, 950)], [(688, 885), (846, 826), (858, 848), (690, 910)]
for s, g, l in (('R', back, 9), ('L', front, 1)):
    make('kami_sleeve_' + s, 'torso', [('robe', g(SLEEVE)), ('kimono', g(CUFF))] + [('kimono', g(c)) for c in CURLS] + (crest(-.41, 2.31, .12) if s == 'R' else []), l)
    make('sumi_sleeve_' + s, 'torso', [('robe', g(narrow)), ('cord', g(band))] + crest(-.56 if s == 'R' else .50, 2.02, .14), l)
make('kami_wing', 'torso', [('robe', [(-.576, 2.76), (.02, 2.95), (.30, 2.72), (.16, 2.50), (-.272, 2.44)]), ('kimono', [(-.576, 2.76), (-.48, 2.79), (-.216, 2.45), (-.272, 2.44)])], 12)
make('sumi_wing', 'torso', [('robe', [(-.368, 2.72), (-.04, 2.94), (.26, 2.74), (.18, 2.46), (-.10, 2.34), (-.32, 2.44)])] + crest(-.12, 2.62, .12), 12)

make('collar', 'torso', [('kimono', [(-.30, 2.98), (-.08, 3.00), (.14, 2.74), (.24, 2.40), (.10, 2.34), (-.02, 2.60), (-.18, 2.72), (-.38, 2.74)])], 12.4)  # the tall collar

# ---------- arms: a short sleeve and a bare under-arm, drawn 1 long; the game slides its wrist end to the fist ----------
for s, l in (('L', 2), ('R', 10)):
    make('forearm_' + s, 'fore_' + s, [('skin', [(0, -.095), (.70, -.085), (1.04, -.055), (1.04, .055), (.70, .085), (0, .095)]), ('robe', [(.50, -.088), (.76, -.079), (.76, .079), (.50, .088)])], l, True)
make('short_L', 'arm_L', [('robe', [(-.10, -.12), (.10, -.18), (.32, -.17), (.36, .20), (.08, .20), (-.10, .10)])], 3, True)
for v, hang in (('kami', .32), ('sumi', .22)):
    a, b = (.27, -.19), (.33, hang)
    make(v + '_short_R', 'arm_R', [('robe', [(-.12, -.14), (.10, -.21), a, b, (.06, hang * .8), (-.12, .14)]), ('kimono' if v == 'kami' else 'cord', [(a[0] - .07, a[1] - .002), a, b, (b[0] - .08, b[1] - .01)])], 11, True)

# ---------- head, sword, fists ----------
relayer('kami_hair', 13); relayer('face', 14); relayer('sumi_hair', 15); relayer('sword_paper', 16)
for s in 'LR':  # a fist: the v6 mitten with three finger lines
    p = WORLD['hand_' + s]
    at = lambda pts: [(p.x + x, p.z + z) for x, z in pts]
    make(f'hand_{s}_paper', 'hand_' + s, [('skin', at([(-.09, -.01), (.09, -.01), (.125, -.10), (.105, -.24), (-.105, -.24), (-.125, -.10)]))]
         + [('ink', at(rect(-.05 + k * .05 - .007, -.235, -.05 + k * .05 + .007, -.15))) for k in range(3)], 17)

bpy.ops.object.select_all(action='DESELECT')
def sel(o):
    o.select_set(True)
    for c in o.children: sel(c)
sel(D.objects['root'])
bpy.context.preferences.filepaths.save_version = 0  # no .blend1 next to it
bpy.ops.export_scene.gltf(filepath=os.path.join(HERE, '../../public/models/samurai.glb'), export_format='GLB', use_selection=True, export_yup=True, export_animations=False)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'samurai.blend'))
print('BUILT v7')
