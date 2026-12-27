"""Cycles diffuse GI and AO. Run node art/layout.js before this script."""
import bpy, json, numpy as np
from pathlib import Path
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
layout=json.loads(Path('node_modules/pier-layout.json').read_text())
scene=bpy.context.scene
scene.render.engine='CYCLES'
scene.cycles.samples=56
scene.cycles.max_bounces=3
scene.cycles.use_denoising=False
scene.render.bake.margin=4
scene.render.bake.use_pass_color=False
scene.render.bake.use_pass_direct=True
scene.render.bake.use_pass_indirect=True
scene.render.bake.margin_type='EXTEND'
scene.world=bpy.data.worlds.new('Dusk')
scene.world.use_nodes=True
scene.world.node_tree.nodes.get('Background').inputs[0].default_value=(.24,.36,.55,1)
scene.world.light_settings.distance=1.5
V,F,uv,colors=[],[],[],[]
for b in layout['boxes']:
    i=len(V)
    V.extend([(x,-z,y) for y in (b['y0'],b['y1']) for z in (b['z0'],b['z1']) for x in (b['x0'],b['x1'])])
    faces=[(6,7,5,4),(0,1,3,2),(3,1,5,7),(0,2,6,4),(2,3,7,6),(1,0,4,5)]
    for j,f in enumerate(faces):
        F.append(tuple(i+k for k in f))
        u,v,w,h=b['uv'][j]
        uv.extend([(u if (V[i+k][0 if j not in (2,3) else 1]==(b['x0'] if j not in (2,3) else -b['z0'])) else w,
                    v if V[i+k][1 if j<2 else 2]==(-b['z0'] if j<2 else b['y0']) else h) for k in f])
        colors.append({'wall':0,'floor':1,'floor2':1,'block':2,'crate':3}.get(b['m'],0))
mesh=bpy.data.meshes.new('Udpost 07')
mesh.from_pydata(V,[],F)
mesh.update()
obj=bpy.data.objects.new('Map',mesh)
bpy.context.collection.objects.link(obj)
bpy.context.view_layer.objects.active=obj
obj.select_set(True)
layer=mesh.uv_layers.new(name='Atlas')
for a,p in zip(layer.data,uv):
    a.uv=p
size=2048
image=bpy.data.images.new('Indirect',width=size,height=size,float_buffer=True,alpha=True)
image.colorspace_settings.name='Non-Color'
for tint in [(.42,.44,.47),(.11,.14,.17),(.19,.27,.32),(.46,.29,.12)]:
    mat=bpy.data.materials.new('Bounce')
    mat.use_nodes=True
    mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(*tint,1)
    target=mat.node_tree.nodes.new('ShaderNodeTexImage')
    target.image=image
    mat.node_tree.nodes.active=target
    mesh.materials.append(mat)
for p,i in zip(mesh.polygons,colors):
    p.material_index=i
for x,y,z,nx,nz,warm in layout['lamps']:
    lamp=bpy.data.lights.new('Task light','AREA')
    lamp.energy=213 if warm else 176
    lamp.shape='RECTANGLE'
    lamp.size=1.6
    lamp.size_y=.32
    lamp.color=(1,.344,.082) if warm else (.052,.87,.96)
    o=bpy.data.objects.new(lamp.name,lamp)
    bpy.context.collection.objects.link(o)
    o.location=(x,-z,y-.09)
    o.rotation_euler=Vector((nx*.17,-nz*.17,-1)).to_track_quat('-Z','Y').to_euler()
try:
    prefs=bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type='OPTIX'
    prefs.refresh_devices()
    for dev in prefs.devices:
        dev.use=dev.type=='OPTIX'
    if any(d.use for d in prefs.devices):
        scene.cycles.device='GPU'
except (TypeError,RuntimeError):
    pass
def bake(kind):
    bpy.ops.object.bake(type=kind)
    data=np.empty(size*size*4,dtype=np.float32)
    image.pixels.foreach_get(data)
    return data.reshape(-1,4)
light=bake('DIFFUSE')
ao=bake('AO')
# sqrt encoding with a range of 4 for the local luminaire falloff.
packed=np.sqrt(np.clip(light*.25,0,1))
packed[:,3]=np.clip(ao[:,0],0,1)
print('BAKE stats',np.percentile(packed,[15,50,80,98,99.9],axis=0))
result=bpy.data.images.new('Udpost',width=size,height=size,alpha=True)
result.colorspace_settings.name='Non-Color'
result.alpha_mode='CHANNEL_PACKED'
result.pixels.foreach_set(packed.ravel())
result.filepath_raw=str(Path.cwd()/'public'/'harbor'/'light.png')
result.file_format='PNG'
result.save()
