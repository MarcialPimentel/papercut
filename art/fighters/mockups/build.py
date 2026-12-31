# Mock-up fighters A to D (exploration only, 2026-12-30: "Arms look folded onto themselves"). Makes one .glb per option
# from the v6 model: the head, chest and sword are v6's; the arms, coat and trousers follow Marz's drawing of the same day
# (A to C), and D turns the body side-on. Nothing here ships.
#   blender -b art/fighters/versions/samurai-v6.blend --python art/fighters/mockups/build.py
# Shapes are [(x, z)...] in model units (4 tall), x toward the rival. Arms are drawn along the arm instead: u from the
# shoulder toward the hand, v toward the underside. mock.js poses them. y is the sheet's place in the stack.
import bpy, os
from mathutils import Vector
D = bpy.data
HERE = os.path.dirname(os.path.abspath(__file__))
COLL = D.objects['hand_L_paper'].users_collection
STEP = 0.04  # between two sheets of the stack; layer 0 is at the back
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

rect = lambda x0, z0, x1, z1: [(x0, z0), (x1, z0), (x1, z1), (x0, z1)]
FLOWER = []
def read_flower():
    """The v6 flower crest: every print on Sumi's sleeve but the cord, centred, about 0.17 in radius."""
    o = D.objects['sumi_sleeve_L']; me = o.data
    f = [(me.materials[p.material_index].name[3:], [((o.matrix_world @ me.vertices[i].co).x, (o.matrix_world @ me.vertices[i].co).z) for i in p.vertices]) for p in me.polygons]
    f = [q for q in f[1:] if q[0] != 'cord']
    cx, cz = (sum(q[k] for q in f[0][1]) / len(f[0][1]) for k in (0, 1))
    FLOWER[:] = [(m, [(x - cx, z - cz) for x, z in pts]) for m, pts in f]
crest = lambda x, z, r=0.17: [(m, [(x + a * r / .17, z + b * r / .17) for a, b in pts]) for m, pts in FLOWER]

def head_sword_fists(head, sword):
    relayer('kami_hair', head); relayer('face', head + 1); relayer('sumi_hair', head + 2); relayer('sword_paper', sword)
    for s in 'LR':  # a fist: the v6 mitten with three finger lines
        p = WORLD['hand_' + s]
        at = lambda pts: [(p.x + x, p.z + z) for x, z in pts]
        make(f'hand_{s}_paper', 'hand_' + s, [('skin', at([(-.09, -.01), (.09, -.01), (.125, -.10), (.105, -.24), (-.105, -.24), (-.125, -.10)]))]
             + [('ink', at(rect(-.05 + k * .05 - .007, -.235, -.05 + k * .05 + .007, -.15))) for k in range(3)], sword + 1)

def forearm(s, layer, sleeve='kimono', wraps='robe'):
    """The straight under-arm that slides out of the sleeve. Drawn 1 long; the game sets its length."""
    make('forearm_' + s, 'fore_' + s, [(sleeve, [(0, -.085), (1, -.07), (1, .07), (0, .085)])] + [(wraps, rect(k, -.069, k + .035, .069)) for k in (.80, .88)], layer, True)

def export(name):
    bpy.ops.object.select_all(action='DESELECT')
    def sel(o):
        o.select_set(True)
        for c in o.children: sel(c)
    sel(D.objects['root'])
    bpy.ops.export_scene.gltf(filepath=os.path.join(HERE, name + '.glb'), export_format='GLB', use_selection=True, export_yup=True, export_animations=False)
    print('BUILT', name)

# Marz's front view of 2026-12-30 (reference/marz-front-2026-12-30.webp), read off in its own pixels: 373 to a model unit.
px = lambda pts: [((x - 512) / 373, (1505 - y) / 373) for x, y in pts]
flip = lambda pts: [(-x, z) for x, z in pts]
SLEEVE = [(600, 512), (684, 512), (690, 540), (951, 912), (694, 1002)]
CUFF = [(668, 814), (742, 841), (790, 856), (918, 881), (940, 908), (697, 988)]
CURLS = [[(829, 765), (806, 732), (780, 718), (752, 713), (722, 719), (700, 735), (690, 762), (698, 784), (716, 794), (734, 792), (746, 779), (740, 768), (744, 758), (765, 750), (795, 753)],
         [(742, 842), (756, 812), (780, 792), (812, 786), (845, 795), (870, 818), (884, 840), (850, 825), (825, 826), (803, 837), (790, 857)]]

def body():
    """The drawing's body: v6's chest, sash and apron (traced from the same design) with its plain coat and three trouser panels."""
    drop('hakama', 'robe')
    for n, l in dict(feet_L=0, feet_R=0, neck=3, apron=4, kimono=4, kimono_2=5, kimono_3=5, kimono_4=5, obi_L=5, obi_R=5, obi=6).items(): relayer(n, l)
    make('hakama_back', 'torso', [('hakamaDark', px([(430, 823), (600, 823), (800, 1405), (225, 1405)]))], 1)
    make('hakama_mid', 'torso', [('hakama', px([(480, 823), (552, 823), (592, 1418), (438, 1418)]))], 2)
    make('hakama_L', 'skirt_L', [('hakama', px([(548, 823), (612, 823), (770, 1200), (840, 1416), (590, 1420)]))], 3)
    make('hakama_R', 'skirt_R', [('hakama', px([(480, 823), (418, 823), (258, 1200), (184, 1416), (440, 1420)]))], 3)
    make('robe_R', 'torso', [('kimono', px([(388, 430), (480, 446), (480, 505), (455, 700), (430, 860), (369, 1270), (108, 1242), (230, 980), (335, 640), (395, 505)]))], 7)
    make('robe_L', 'torso', [('kimono', px([(548, 448), (620, 448), (625, 505), (690, 640), (795, 980), (916, 1242), (662, 1270), (598, 860), (572, 700), (552, 505)]))], 7)

def along_cuff(top, bottom):
    """Moves the drawing's cuff and curls onto a cuff that runs from `top` to `bottom` (in arm u, v)."""
    T, I = Vector((940, 908)), Vector((697, 988)); e = (I - T).normalized(); n = Vector((e.y, -e.x)); n = n if n.y < 0 else -n
    t, b = Vector(top), Vector(bottom); f = (b - t).normalized(); m = Vector((f.y, -f.x)); m = m if m.x < 0 else -m
    k = (b - t).length / (I - T).length
    return lambda pts: [tuple(t + f * ((Vector(q) - T).dot(e) * k) + m * ((Vector(q) - T).dot(n) * k * .8)) for q in pts]

SRC = D.filepath
def fresh():
    global D, COLL, RIG, WORLD
    bpy.ops.wm.open_mainfile(filepath=SRC)
    D = bpy.data; COLL = D.objects['hand_L_paper'].users_collection
    RIG = [o for o in D.objects if o.type == 'EMPTY']; WORLD = {o.name: o.matrix_world.translation.copy() for o in RIG}
    read_flower(); drop('upper_', 'kami_sleeve', 'sumi_sleeve')
    move('head', -.09, 2.86)  # a little back, so the fists clear the face in a high strike

# ---------- A: Marz's drawing; each arm is one triangle sheet from shoulder to wrist ----------
fresh(); body()
move('arm_L', .20, 2.56); move('arm_R', -.30, 2.56)
# mock.js slides the middle of the sheet, so the shoulder and the wave cuff keep their shape at any length.
BIG = [(-.15, -.08), (.00, -.18), (.90, -.13), (1.02, .60), (.00, .24), (-.15, .12)]
SLIM = [(-.15, -.07), (.00, -.17), (.90, -.12), (.97, .40), (.00, .22), (-.15, .11)]
for s, l in (('R', 8), ('L', 9)):
    m = along_cuff((.893, -.12), (1.008, .585))
    make('kami_sleeve_' + s, 'arm_' + s, [('robe', BIG), ('kimono', m(CUFF))] + [('kimono', m(c)) for c in CURLS], l, True)
    make('sumi_sleeve_' + s, 'arm_' + s, [('robe', SLIM), ('cord', [(.77, -.125), (.83, -.122), (.89, .365), (.82, .34)])] + crest(.62, .12, .14), l, True)
head_sword_fists(11, 14)
export('A')

# ---------- B: Marz's drawing; the sleeves keep hanging, straight arms slide out from under them ----------
fresh(); body()
move('arm_L', .32, 2.56); move('arm_R', -.32, 2.56)
for s, l, f in (('R', 8, flip), ('L', 10, lambda q: q)):
    forearm(s, l)
    make('kami_sleeve_' + s, 'arm_' + s, [('robe', f(px(SLEEVE))), ('kimono', f(px(CUFF)))] + [('kimono', f(px(c))) for c in CURLS], l + 1)
    slim = [(600, 512), (684, 512), (690, 540), (880, 880), (694, 950)]
    make('sumi_sleeve_' + s, 'arm_' + s, [('robe', f(px(slim))), ('cord', f(px([(688, 885), (846, 826), (858, 848), (690, 910)])))] + [(m, f(q)) for m, q in crest(.60, 2.02, .14)], l + 1)
head_sword_fists(13, 16)
export('B')

# ---------- C: Marz's drawing under a travel cape; both arms are one sheet ----------
fresh(); body()
# Drawn with the hands at (0.58, 2.18), as in the high guard. Corners near the hands follow them (mock.js).
make('kami_sleeve_L', 'torso', [('robe', [(-.24, 2.86), (-.56, 2.58), (-.86, 1.66), (-.30, 1.50), (.16, 1.62), (.52, 1.88), (.66, 2.06), (.56, 2.42), (.36, 2.68), (.24, 2.86)]),
     ('kimono', [(-.86, 1.66), (-.30, 1.50), (.16, 1.62), (.52, 1.88), (.47, 2.02), (.12, 1.79), (-.30, 1.68), (-.81, 1.82)])]
     + [('kimono', [(x * 1.15 - 1.30 + d, z * 1.15 - .42 + e) for x, z in px(CURLS[0])]) for d, e in ((0, .03), (.36, -.03))], 9)
make('sumi_sleeve_L', 'torso', [('robe', [(-.24, 2.86), (-.52, 2.60), (-.80, 1.84), (-.64, 1.62), (-.50, 1.78), (-.32, 1.52), (-.16, 1.72), (.06, 1.56), (.22, 1.78), (.50, 1.88), (.66, 2.06), (.56, 2.42), (.36, 2.68), (.24, 2.86)])] + crest(-.34, 2.16, .15), 9)
make('collar_R', 'torso', [('kimono', px([(388, 430), (480, 446), (500, 560), (380, 520)]))], 10)
make('collar_L', 'torso', [('kimono', px([(548, 448), (624, 448), (640, 520), (500, 575)]))], 10)
head_sword_fists(12, 15)
export('C')

# ---------- D: turned side-on, both arms reach forward ----------
fresh()
move('arm_L', .10, 2.56); move('arm_R', -.06, 2.56)
drop('kimono', 'obi', 'apron', 'robe', 'neck', 'hakama', 'feet')
forearm('L', 1)
make('sleeve_L', 'arm_L', [('robe', [(-.10, -.12), (.10, -.18), (.46, -.17), (.50, .24), (.08, .22), (-.10, .10)])], 2, True)
make('feet_R', 'skirt_R', [('ink', [(-.86, 0), (-.12, 0), (-.14, .10), (-.46, .28), (-.80, .28)])], 0)
make('feet_L', 'skirt_L', [('ink', [(.14, 0), (.86, 0), (.84, .10), (.52, .28), (.18, .28)])], 3)
make('hakama_R', 'skirt_R', [('hakamaDark', [(-.32, 1.90), (.14, 1.90), (.10, 1.0), (-.06, .22), (-.90, .22), (-.58, 1.10)])], 1)
make('hakama_L', 'skirt_L', [('hakama', [(-.20, 1.90), (.30, 1.90), (.50, 1.10), (.76, .22), (-.10, .22), (-.06, 1.0)])] + [('hakamaDark', p) for p in ([(.08, 1.70), (.10, 1.70), (.20, .24), (.16, .24)], [(.20, 1.70), (.22, 1.70), (.48, .24), (.44, .24)])], 4)
make('neck', 'torso', [('ink', [(-.16, 2.92), (.16, 2.92), (.14, 2.6), (-.16, 2.6)])], 4)
make('saya', 'torso', [('ink', [(-.10, 1.98), (-.14, 1.86), (-.84, 1.46), (-.88, 1.56)]), ('accent', [(-.70, 1.64), (-.74, 1.52), (-.78, 1.495), (-.75, 1.62)])], 5)
make('kimono', 'torso', [('kimono', [(-.18, 2.90), (.12, 2.90), (.32, 2.50), (.34, 1.84), (-.30, 1.84), (-.36, 2.4)])], 5)
make('robe_R', 'torso', [('robe', [(-.40, 1.92), (.20, 1.92), (.28, 1.06), (-.14, 1.00), (-.76, .84), (-.52, 1.4)]), ('kimono', [(-.735, .89), (-.14, 1.05), (.275, 1.11), (.27, 1.18), (-.15, 1.12), (-.70, .97)])], 6)
make('robe_L', 'torso', [('robe', [(-.24, 2.90), (-.02, 2.92), (.20, 2.40), (.16, 1.86), (-.36, 1.86), (-.44, 2.4)])], 7)
make('obi', 'torso', [('kimono', [(-.42, 2.04), (.33, 2.04), (.36, 1.80), (-.42, 1.78)])], 8)
forearm('R', 10)
for v, pts in (('kami', [(-.12, -.14), (.10, -.21), (.46, -.19), (.54, .38), (.10, .32), (-.12, .14)]), ('sumi', [(-.12, -.14), (.10, -.19), (.40, -.15), (.43, .20), (.08, .23), (-.12, .13)])):
    a, b = pts[2], pts[3]
    make(v + '_sleeve_R', 'arm_R', [('robe', pts), ('kimono' if v == 'kami' else 'cord', [(a[0] - .08, a[1] - .003), a, b, (b[0] - .09, b[1] - .008)])] + crest(.17, .05, .12), 11, True)
make('kami_wing', 'torso', [('robe', [(-.72, 2.76), (.02, 2.95), (.30, 2.72), (.16, 2.50), (-.34, 2.44)]), ('kimono', [(-.72, 2.76), (-.60, 2.79), (-.27, 2.45), (-.34, 2.44)])], 12)
make('sumi_wing', 'torso', [('robe', [(-.40, 2.74), (-.04, 2.94), (.26, 2.74), (.18, 2.46), (-.10, 2.34), (-.36, 2.48)])], 12)
head_sword_fists(13, 16)
export('D')

# ---------- Round 2 (Marz picked D, "but im worried my players might react to missing the longer/flowy siloutte") ----------
# D's side-on stance with shorter sleeves, a bare wrist behind each fist, and the width put back somewhere that can't fold.
def bare_arm(s, layer):
    """Bare under-arm with a cloth wrap, narrow at the wrist. Drawn 1 long, like forearm()."""
    make('forearm_' + s, 'fore_' + s, [('skin', [(0, -.095), (.70, -.085), (1.04, -.055), (1.04, .055), (.70, .085), (0, .095)]), ('robe', [(.50, -.088), (.76, -.079), (.76, .079), (.50, .088)])], layer, True)

def curls(x, z, k, turn=1, role='robe'):
    """The drawing's two wave curls, centred on (x, z)."""
    return [(role, [(x + turn * (a - 787) / 373 * k, z + (785 - b) / 373 * k) for a, b in c]) for c in CURLS]

def side_on(tunic=True):
    fresh()
    move('arm_L', .10, 2.56); move('arm_R', -.06, 2.56)
    drop('kimono', 'obi', 'apron', 'robe', 'neck', 'hakama', 'feet')
    bare_arm('L', 2)
    make('sleeve_L', 'arm_L', [('robe', [(-.10, -.12), (.10, -.18), (.32, -.17), (.36, .20), (.08, .20), (-.10, .10)])], 3, True)
    make('feet_R', 'skirt_R', [('ink', [(-.90, 0), (-.12, 0), (-.14, .10), (-.46, .28), (-.84, .28)])], 0)
    make('feet_L', 'skirt_L', [('ink', [(.14, 0), (.90, 0), (.88, .10), (.56, .28), (.18, .28)])], 3)
    make('hakama_R', 'skirt_R', [('hakamaDark', [(-.32, 1.90), (.14, 1.90), (.12, 1.0), (-.02, .22), (-1.0, .22), (-.62, 1.10)])], 1)
    make('hakama_L', 'skirt_L', [('hakama', [(-.20, 1.90), (.30, 1.90), (.56, 1.10), (.92, .22), (-.12, .22), (-.06, 1.0)])] + [('hakamaDark', p) for p in ([(.08, 1.70), (.10, 1.70), (.22, .24), (.18, .24)], [(.20, 1.70), (.22, 1.70), (.56, .24), (.52, .24)])], 4)
    make('neck', 'torso', [('ink', [(-.16, 2.92), (.16, 2.92), (.14, 2.6), (-.16, 2.6)])], 4)
    make('kimono', 'torso', [('kimono', [(-.18, 2.90), (.12, 2.90), (.32, 2.50), (.34, 1.84), (-.30, 1.84), (-.36, 2.4)]), ('ink', [(.10, 2.86), (.13, 2.86), (-.14, 2.06), (-.17, 2.06)])], 5)
    make('obi', 'torso', [('kimono' if tunic else 'robe', [(-.42, 2.04), (.33, 2.04), (.36, 1.80), (-.42, 1.78)])], 8 if tunic else 6)
    x = 0 if tunic else -.22  # tucked behind the coat, only its end shows
    make('saya', 'torso', [('ink', [(-.10, 1.98), (-.14, 1.86), (x - 1.00, 1.36 + x * .5), (x - 1.04, 1.46 + x * .5)]), ('accent', [(p + x, q + x * .5) for p, q in ((-.86, 1.555), (-.90, 1.43), (-.94, 1.405), (-.91, 1.53))])], 5)
    bare_arm('R', 10)

def short_sleeve(kami, sumi, length=.27):
    """Near sleeve: `kami` and `sumi` are how far each one hangs under the arm at the cuff."""
    for v, hang in (('kami', kami), ('sumi', sumi)):
        a, b = (length, -.19), (length + .06, hang)
        make(v + '_sleeve_R', 'arm_R', [('robe', [(-.12, -.14), (.10, -.21), a, b, (.06, hang * .8), (-.12, .14)]), ('kimono' if v == 'kami' else 'cord', [(a[0] - .07, a[1] - .002), a, b, (b[0] - .08, b[1] - .01)])], 11, True)

def wings(k=1):
    make('kami_wing', 'torso', [('robe', [(-.72 * k, 2.76), (.02, 2.95), (.30, 2.72), (.16, 2.50), (-.34 * k, 2.44)]), ('kimono', [(-.72 * k, 2.76), (-.60 * k, 2.79), (-.27 * k, 2.45), (-.34 * k, 2.44)])], 12)
    make('sumi_wing', 'torso', [('robe', [(-.46 * k, 2.72), (-.04, 2.94), (.26, 2.74), (.18, 2.46), (-.10, 2.34), (-.40 * k, 2.44)])] + crest(-.12, 2.62, .12), 12)

# D1: the drawing's long open coat, trailing behind; its waves move to the coat's hem.
side_on(tunic=False)
make('robe_R', 'torso', [('kimono', [(-.18, 2.92), (-.02, 2.90), (-.08, 2.3), (-.16, 1.85), (-.30, .62), (-1.26, .80), (-.90, 1.5), (-.52, 2.3), (-.44, 2.66)]), ('robe', [(-.306, .66), (-.31, .74), (-1.20, .90), (-1.23, .84)])] + curls(-.80, 1.16, 1.15, -1) , 7)
make('robe_L', 'torso', [('kimono', [(.10, 2.90), (.26, 2.86), (.40, 2.5), (.64, 1.7), (1.04, .84), (.42, .66), (.24, 1.85), (.16, 2.3)]), ('robe', [(.418, .70), (.41, .78), (.985, .95), (1.01, .88)])] + curls(.66, 1.14, .85), 7)
short_sleeve(.36, .22); wings(); head_sword_fists(13, 16)
export('D1')

# D2: the drawing's big wave sleeves hang loose from the shoulders like a jacket worn open; the arms come out in front.
side_on()
make('robe_R', 'torso', [('robe', [(-.40, 1.92), (.20, 1.92), (.30, .92), (-.14, .84), (-.92, .72), (-.56, 1.4)]), ('kimono', [(-.90, .765), (-.14, .885), (.295, .965), (.29, 1.05), (-.15, .97), (-.86, .855)])], 6)
make('robe_L', 'torso', [('robe', [(-.24, 2.90), (-.02, 2.92), (.20, 2.40), (.16, 1.86), (-.36, 1.86), (-.44, 2.4)])], 7)
back, front = (lambda q: [(-x * 1.08 + .14, z) for x, z in px(q)]), (lambda q: [(x * .86 + .02, z) for x, z in px(q)])
narrow = [(600, 512), (684, 512), (690, 540), (880, 880), (694, 950)]
band = [(688, 885), (846, 826), (858, 848), (690, 910)]
for name, f, l in (('drape_R', back, 9), ('drape_L', front, 1)):
    make('kami_' + name, 'torso', [('robe', f(SLEEVE)), ('kimono', f(CUFF))] + [('kimono', f(c)) for c in CURLS], l)
    make('sumi_' + name, 'torso', [('robe', f(narrow)), ('cord', f(band))] + (crest(-.56, 2.02, .14) if l == 9 else []), l)
short_sleeve(.32, .22); wings(.8); head_sword_fists(13, 16)
export('D2')

# D3: the first model's big squares: a boxy coat to the shins and short, wide, square sleeves.
side_on(tunic=False)
make('robe_R', 'torso', [('robe', [(-.18, 2.92), (-.02, 2.90), (-.06, 1.85), (-.12, .70), (-1.12, .70), (-.74, 1.9), (-.56, 2.74)]), ('kimono', [(-.12, .70), (-.12, .92), (-1.05, .92), (-1.12, .70)])] + curls(-.72, 1.06, 1.1, -1, 'kimono'), 7)
make('robe_L', 'torso', [('robe', [(.10, 2.90), (.30, 2.84), (.48, 2.6), (.62, 1.9), (.98, .70), (.28, .70), (.16, 1.85)]), ('kimono', [(.28, .70), (.263, .92), (.914, .92), (.98, .70)])] + curls(.62, 1.06, .8, 1, 'kimono'), 7)
for v, q in (('kami', [(-.20, -.20), (.28, -.24), (.32, .74), (-.20, .62)]), ('sumi', [(-.18, -.18), (.27, -.21), (.30, .48), (-.16, .42)])):
    make(v + '_sleeve_R', 'arm_R', [('robe', q), ('kimono' if v == 'kami' else 'cord', [(q[1][0] - .10, q[1][1] + .006), q[1], q[2], (q[2][0] - .10, q[2][1] - .02)])] + crest(.03, .20 if v == 'kami' else .12, .13), 11, True)
head_sword_fists(13, 16)
export('D3')
