"""High-to-low Cycles normal transfer for the 120 mm recessed panel tile."""
import bpy
from pathlib import Path
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.engine='CYCLES'
scene.cycles.samples=4
scene.render.bake.use_selected_to_active=True
scene.render.bake.cage_extrusion=.05
scene.render.bake.max_ray_distance=.1
bpy.ops.mesh.primitive_plane_add(size=2)
low=bpy.context.object
im=bpy.data.images.new('Tooling',width=512,height=512)
im.colorspace_settings.name='Non-Color'
mat=bpy.data.materials.new('Target')
mat.use_nodes=True
node=mat.node_tree.nodes.new('ShaderNodeTexImage')
node.image=im
mat.node_tree.nodes.active=node
low.data.materials.append(mat)
def panel(x,y,sx,sy,r):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,.008))
    o=bpy.context.object
    o.dimensions=(sx,sy,.016)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    b=o.modifiers.new('Machined chamfer','BEVEL')
    b.width=r
    b.segments=4
panel(0,0,2.1,2.1,.001)
for i in range(32):
    for j in range(5):
        panel(-.8+j*.4,-.967+i*.0625,.382,.052,.007)
for o in bpy.context.scene.objects:
    if o!=low:
        o.location.z+=.012 if o.dimensions.x<1 else 0
    o.select_set(True)
bpy.context.view_layer.objects.active=low
bpy.ops.object.bake(type='NORMAL')
im.filepath_raw=str(Path.cwd()/'public'/'harbor'/'tooling.png')
im.file_format='PNG'
im.save()
