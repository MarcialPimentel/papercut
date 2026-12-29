# Gives the arms an elbow (model v6). Each arm was one stiff sleeve, so a hand could only be a full arm's length from
# the shoulder: it missed the sword's handle whenever the handle was closer. Now there is a short upper sleeve
# (upper_L/R, under arm_L/R) and a wide hanging sleeve on the forearm (kami_/sumi_sleeve_L/R, under the new fore_L/R).
# Shoulders, wrists and the arm's full length stay where they were, so the poses and the sword's reach do too.
# Run from the papercut folder (it can be run again: it replaces its own pieces):
#   blender -b art/fighters/samurai.blend --python art/fighters/elbows.py -- public/models/samurai.glb
import bpy, sys
from mathutils import Vector

D = bpy.data
MAT = {m.name: m for m in D.materials}
COLL = D.objects['hand_L_paper'].users_collection

def make(name, parent, faces):
    """A paper object from [(material, y, [(x, z)...])] in world units, hanging from a rig empty."""
    if name in D.objects: D.objects.remove(D.objects[name])
    me = D.meshes.new(name)
    mats, verts, polys = [], [], []
    for mat, y, pts in faces:
        if mat not in mats: mats.append(mat)
        if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(pts, pts[1:] + pts[:1])) > 0: pts = pts[::-1]  # all wound one way, like the traced pieces
        polys.append(list(range(len(verts), len(verts) + len(pts))))
        verts += [(x, y, z) for x, z in pts]
    me.from_pydata(verts, [], polys)
    for m in mats: me.materials.append(MAT[m])
    for p, (m, _, _) in zip(me.polygons, faces): p.material_index = mats.index(m)
    me.update()
    o = D.objects.new(name, me)
    for c in COLL: c.objects.link(o)
    o.parent = D.objects[parent]
    o.matrix_parent_inverse = D.objects[parent].matrix_world.inverted()

# Everything below is drawn along the arm: u runs from the joint toward the hand, v toward the arm's underside (the
# side that hangs when the arm points at the rival). Both arms reach the same way, so they share one shape.
UPPER = [(-0.10, -0.05), (-0.02, -0.17), (0.52, -0.18), (0.73, -0.04), (0.71, 0.12), (0.50, 0.25), (0.00, 0.19)]
# Kami: a wide kimono sleeve cut straight, its bag hanging well below the wrist.
KAMI = [(-0.14, -0.04), (0.00, -0.18), (0.50, -0.16), (0.60, 0.55), (0.10, 0.46), (-0.14, 0.12)]
KAMI_CUFF = [(0.385, -0.165), (0.50, -0.16), (0.60, 0.55), (0.485, 0.53)]
# Sumi: a slimmer sleeve, tied at the wrist with a cord.
SUMI = [(-0.13, -0.04), (0.00, -0.17), (0.51, -0.13), (0.55, 0.24), (0.08, 0.33), (-0.13, 0.11)]
SUMI_CORD = [(0.36, -0.14), (0.44, -0.135), (0.48, 0.253), (0.40, 0.268)]
# One wave of the hem print: 0.23 long, 0.15 tall, its foot on 0 (from build_from_trace.py).
WAVE = [(x - 0.30, z - 1.05) for x, z in [(0.30, 1.15), (0.33, 1.13), (0.37, 1.10), (0.41, 1.10), (0.44, 1.13), (0.42, 1.14),
        (0.39, 1.14), (0.37, 1.16), (0.40, 1.19), (0.45, 1.20), (0.49, 1.16), (0.53, 1.10), (0.53, 1.05), (0.30, 1.05)]]
KAMI_CREST, SUMI_CREST = (0.13, 0.12), (0.18, 0.08)

# The flower crest, taken from Sumi's sleeve (every print but the cord), centred on its outer ring.
def crest():
    o = D.objects['sumi_sleeve_L']; mw, me = o.matrix_world, o.data
    f = [(me.materials[p.material_index].name, [((mw @ me.vertices[i].co).x, (mw @ me.vertices[i].co).z) for i in p.vertices]) for p in me.polygons]
    f = [q for q in f[1:] if q[0] != 'pc_cord']
    cx = sum(x for x, _ in f[0][1]) / len(f[0][1]); cz = sum(z for _, z in f[0][1]) / len(f[0][1])
    return [(m, [(x - cx, z - cz) for x, z in pts]) for m, pts in f]
CREST = crest()

for s, front in (('L', 0.040), ('R', 0.020)):  # the back arm's sleeve crosses the body, so it lies in front
    S, W = (D.objects[n + s].matrix_world.translation.copy() for n in ('arm_', 'hand_'))
    d = Vector((W.x - S.x, W.z - S.z)); L = d.length; d /= L
    under, E = Vector((d.y, -d.x)), Vector((S.x, S.z)) + d * L / 2
    at = lambda o: lambda pts: [tuple(o + d * u + under * v) for u, v in pts]
    if 'fore_' + s not in D.objects:
        e = D.objects.new('fore_' + s, None); e.empty_display_size = D.objects['arm_' + s].empty_display_size
        for c in COLL: c.objects.link(e)
        e.parent = D.objects['arm_' + s]; e.location = (E.x - S.x, 0, E.y - S.z)
        bpy.context.view_layer.update()
        h = D.objects['hand_' + s]; h.parent = e; h.matrix_parent_inverse.identity(); h.location = (W.x - E.x, 0, W.z - E.y)
        bpy.context.view_layer.update()
        assert (h.matrix_world.translation - W).length < 1e-5
    make('upper_' + s, 'arm_' + s, [('pc_robe', front + 0.010, at(Vector((S.x, S.z)))(UPPER))])
    fore = at(E)
    def flower(c, y):
        o = Vector(fore([c])[0])
        return [(m, y - 0.0015 * i, [(o.x + x, o.y + z) for x, z in pts]) for i, (m, pts) in enumerate(CREST)]
    # Waves rolling along the cuff's (slanted) edge, toward the elbow.
    waves = [('pc_kimono', front - 0.003, fore([(0.415 + 0.02 * k + w * 0.12 - h * 0.85, -0.12 + 0.22 * k + w * 0.88) for w, h in WAVE])) for k in range(3)]
    make('kami_sleeve_' + s, 'fore_' + s, [('pc_robe', front, fore(KAMI)), ('pc_kimono', front - 0.002, fore(KAMI_CUFF))] + waves + flower(KAMI_CREST, front - 0.0035))
    make('sumi_sleeve_' + s, 'fore_' + s, [('pc_robe', front, fore(SUMI)), ('pc_cord', front - 0.002, fore(SUMI_CORD))] + flower(SUMI_CREST, front - 0.0035))

bpy.ops.wm.save_mainfile()
bpy.ops.object.select_all(action='DESELECT')
def sel(o):
    o.select_set(True)
    for c in o.children: sel(c)
sel(D.objects['root'])
bpy.ops.export_scene.gltf(filepath=sys.argv[sys.argv.index('--') + 1], export_format='GLB', use_selection=True, export_yup=True, export_animations=False)
print('BUILT', sorted(o.name for o in D.objects if o.type == 'MESH'))
