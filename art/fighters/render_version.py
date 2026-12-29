# Front pictures of the model for docs/model-versions.md: flat colours, one of Kami and one of Sumi.
#   blender -b art/fighters/samurai.blend --python art/fighters/render_version.py -- art/fighters/versions/samurai-v6
import bpy, sys
out = sys.argv[sys.argv.index('--') + 1]
sc = bpy.context.scene
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
cam.location, cam.rotation_euler = (0, -10, 2.1), (1.5708, 0, 0)
cam.data.type, cam.data.ortho_scale = 'ORTHO', 4.8
sc.render.engine = 'BLENDER_WORKBENCH'
sh = sc.display.shading; sh.light, sh.color_type, sh.show_object_outline = 'FLAT', 'MATERIAL', True
for m in bpy.data.materials:
    if m.use_nodes and 'Principled BSDF' in m.node_tree.nodes: m.diffuse_color = m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value
sc.view_settings.view_transform = 'Standard'
sc.render.resolution_x = sc.render.resolution_y = 450
sc.render.film_transparent = True
for who, other in (('kami', 'sumi'), ('sumi', 'kami')):
    for o in bpy.data.objects: o.hide_render = o.name.startswith(other + '_')
    sc.render.filepath = f'//../../{out}-{who}.png'
    bpy.ops.render.render(write_still=True)
