"""Build the harbor armory and the articulated divers with Blender 5.
Run from the repository root with blender -b --factory-startup -P art/harbor.py.
Coordinates in this file are in game space, Y up, muzzle towards -Z.
"""
import math
import os
from pathlib import Path
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
out = Path.cwd() / 'public' / 'harbor'
out.mkdir(parents=True, exist_ok=True)
library = Path(os.environ.get('WEAPONS_DIR', Path.cwd().parents[2] / 'Assets' / 'Grafik' / 'Classic Weapons Pack'))
parts = {}
# Albedo, metallic factor and surface flag (0 paint, 1 faction, 2 emitter, 3 skin).
ink = ('151e29', .26, 0)
shell = ('344658', .46, 0)
rubber = ('0e141e', .04, 0)
cloth = ('273747', 0, 0)
steel = ('8495a0', .82, 0)
edge = ('ccd7d2', .67, 0)
ivory = ('e6ddc9', .28, 0)
orange = ('fc621d', .28, 0)
gold = ('e9a43c', .66, 0)
visor = ('14647a', .86, 0)
team = ('f36940', .22, 1)
aqua = ('4cffff', .02, 2)
amber = ('ff6415', .04, 2)
skin = ('ba7256', 0, 3)
sides = (-1, 1)
up = Vector((0, 1, 0))
to_blender = Matrix.Rotation(math.pi / 2, 4, 'X')
preview = bpy.data.materials.new('Harbor enamel')
preview.use_nodes = True
nodes = preview.node_tree.nodes
attr = nodes.new('ShaderNodeVertexColor')
attr.layer_name = 'Color'
attr.location = (-450,300)
preview.node_tree.links.new(attr.outputs[0], nodes.get('Principled BSDF').inputs['Base Color'])

def start():
    global bm, palette
    bm = bmesh.new()
    palette = []

def piece(vs, fs, mat, radius=0, smooth=False):
    verts = [bm.verts.new(p) for p in vs]
    if mat not in palette:
        palette.append(mat)
    index = palette.index(mat)
    for indices in fs:
        f = bm.faces.new([verts[j] for j in indices])
        f.material_index = index
        f.smooth = smooth and len(indices) == 4
    if radius:
        rim = ('85939a',.74,0) if mat in (shell,steel,ink,ivory) else mat
        if rim not in palette:
            palette.append(rim)
        edge_index=palette.index(rim)
        bm.normal_update()
        edges = {e for v in verts for e in v.link_edges}
        res = bmesh.ops.bevel(bm, geom=verts+list(edges), offset=radius, segments=2,
                              affect='EDGES', material=edge_index, clamp_overlap=True)
        for f in res['faces']:
            f.material_index = edge_index if radius<.007 else index

def box(mat, size, pos, radius=0, rot=(0,0,0)):
    q = Euler(rot).to_matrix()
    w,h,d = (x*.5 for x in size)
    vs = [q @ Vector((x*w,y*h,z*d)) + Vector(pos)
          for z in sides for x,y in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    piece(vs, [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],mat,radius)

def loft(mat, rings, n=12, center=(0,0,0), axis=up, smooth=True):
    q = up.rotation_difference(Vector(axis).normalized())
    vs = []
    for y,rx,rz,*shift in rings:
        dx,dz = shift or (0,0)
        for i in range(n):
            a = (i+.5)*math.tau/n
            vs.append(q @ Vector((rx*math.cos(a)+dx,y,rz*math.sin(a)+dz))+Vector(center))
    fs = [(j*n+i,(j+1)*n+i,(j+1)*n+(i+1)%n,j*n+(i+1)%n)
          for j in range(len(rings)-1) for i in range(n)]
    piece(vs, fs+[list(range(n)), list(reversed(range(len(vs)-n,len(vs))))],mat, smooth=smooth)

def rod(mat, a, b, r, r2=None, n=12):
    l = Vector(b)-Vector(a)
    loft(mat, [(0,r,r),(l.length,r2 or r,r2 or r)], n, a, l)

def oval(mat, size, pos, n=12):
    w,h,d = size
    loft(mat, [(h*math.sin(a),w*math.cos(a),d*math.cos(a))
               for a in [-1.52,-1.05,-.56,0,.56,1.05,1.52]],n,pos)

def save(name, muzzle=None):
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.transform(to_blender)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    colors = mesh.color_attributes.new(name='Color', type='BYTE_COLOR', domain='CORNER')
    mesh.uv_layers.new(name='Surface')
    panel=mesh.uv_layers.new(name='Panel')
    uv=mesh.uv_layers[0]
    mesh.uv_layers.active_index=0
    mesh.uv_layers[0].active_render=True
    for f in mesh.polygons:
        rgb,metal,flag = palette[f.material_index]
        tint = [c/255 for c in bytes.fromhex(rgb)]
        for i in f.loop_indices:
            colors.data[i].color_srgb = (*tint,1)
            uv.data[i].uv = (metal,1-flag/4)
            p=mesh.vertices[mesh.loops[i].vertex_index].co
            # Box projection follows the dominant face, with a consistent 12 cm tile.
            a=max(range(3),key=lambda j:abs(f.normal[j]))
            panel.data[i].uv=(p[1 if a==0 else 0]/.12,p[1 if a==2 else 2]/.12)
        f.material_index = 0
    mesh.materials.append(preview)
    o = bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(o)
    if muzzle is not None:
        o['muzzle'] = muzzle
    parts[name] = o
    if name not in ['raider','warden','bracer','boot','sleeve','thigh']:
        for f in mesh.polygons:
            f.use_smooth=True
        mod=o.modifiers.new('Face weighted highlights','WEIGHTED_NORMAL')
        mod.weight=65

# Segments run down local Y. The game places the endpoints with two-bone IK.
start()
loft(cloth,[(-.33,.16,.12),(-.28,.19,.14),(-.12,.16,.122),(.12,.22,.141),
            (.237,.227,.117),(.29,.12,.099)],16)
loft(ink,[(.19,.137,.126),(.305,.103,.098),(.347,.094,.084)])
loft(team,[(-.175,.18,.13),(-.065,.205,.135),(.182,.24,.155),(.218,.23,.135)],12,smooth=False)
loft(rubber,[(-.258,.194,.146),(-.182,.187,.143)])
for s in sides:
    box(ink,(.062,.45,.255),(s*.138,.042,0),.018,(0,0,-s*.13))
    box(steel,(.057,.05,.025),(s*.146,.12,-.132),.005)
    for i in range(3):
        box(shell,(.067,.088,.062),(s*(.041+.071*i),-.207,-.125+.016*i),.009)
box(gold,(.063,.051,.035),(0,-.214,-.158),.006)
box(ink,(.22,.21,.091),(0,.105,.148),.024)
for y in (.075,.106,.137):
    box(team,(.152,.012,.014),(0,y,.196),.002)
save('jacket')
start()
loft(shell,[(-.148,.166,.144),(-.099,.203,.151),(.133,.222,.17),(.22,.15,.146)],10,smooth=False)
box(ink,(.275,.235,.066),(0,.056,-.151),.03)
box(team,(.226,.104,.019),(0,.1,-.184),.012)
for i in range(4):
    x = (i-1.5)*.084
    box(cloth,(.076,.13,.06),(x,-.074,-.162),.009)
    box(shell,(.079,.05,.067),(x,-.034,-.164),.006)
    box(steel,(.018,.021,.011),(x,-.053,-.2),.002)
save('plate')
for kind in ['raider','warden']:
    start()
    oval(ink,(.119,.14,.121),(0,-.016,0),16)
    oval(skin,(.114,.094,.121),(0,-.01,-.011),16)
    box(rubber,(.226,.089,.092),(0,.004,-.084),.028)
    if kind=='raider':
        box(visor,(.218,.06,.076),(0,.01,-.105),.019)
        box(amber,(.179,.012,.02),(0,.018,-.139),.005)
        loft(team,[(.038,.133,.139),(.097,.109,.123),(.131,.072,.077),(.142,.029,.035)])
    else:
        for s in sides:
            for radius,depth,mat in [(.048,-.135,steel),(.04,-.144,ink),(.033,-.15,visor),(.02,-.154,aqua)]:
                rod(mat,(s*.056,.005,-.102),(s*.056,.005,depth),radius,n=16)
        loft(shell,[(.04,.132,.132),(.11,.104,.103),(.126,.051,.054)])
        box(team,(.062,.018,.178),(0,.12,0),.008)
    box(shell,(.134,.099,.085),(0,-.071,-.1),.027,(-.25,0,0))
    for j in range(4):
        box(rubber,(.07-j*.009,.008,.015),(0,-.044-j*.017,-.142+j*.004),.002)
    for s in sides:
        rod(ink,(s*.066,-.078,-.087),(s*.102,-.086,-.14),.036)
        rod(steel,(s*.095,-.085,-.131),(s*.11,-.088,-.147),.026)
        rod(team,(s*.1,.006,0),(s*.134,.006,0),.046)
    save(kind)
start()
loft(team,[(.033,.143,.158),(.06,.144,.158),(.116,.115,.127),(.151,.049,.066)])
box(shell,(.26,.033,.122),(0,.058,-.088),.014)
box(ink,(.071,.053,.08),(0,.086,-.119),.008)
save('helmet')
start()
loft(cloth,[(-.39,.075,.082),(-.34,.091,.092),(-.315,.083,.086),(-.28,.092,.098),(-.27,.1,.111),(-.13,.098,.104),(-.07,.108,.107),(-.053,.099,.098),(-.015,.104,.12),(.04,.08,.096)])
loft(rubber,[(-.27,.102,.113),(-.22,.104,.115)])
box(shell,(.144,.142,.094),(0,-.369,-.048),.029)
box(steel,(.087,.078,.024),(0,-.36,-.095),.01)
save('thigh')
start()
loft(cloth,[(-.39,.059,.069),(-.31,.076,.084),(-.13,.087,.09),(0,.075,.077)])
loft(ink,[(-.39,.076,.084),(-.2,.085,.092),(-.18,.088,.097)])
box(shell,(.108,.185,.054),(0,-.195,-.074),.016)
box(team,(.086,.026,.014),(0,-.151,-.1),.004)
box(rubber,(.157,.112,.275),(0,-.393,-.042),.028)
box(ink,(.161,.04,.281),(0,-.436,-.042),.011)
save('boot')
start()
loft(team,[(-.318,.067,.068),(-.21,.084,.085),(-.09,.092,.093),(.011,.096,.088),(.063,.057,.063)])
loft(shell,[(-.19,.087,.089),(-.148,.09,.09)])
oval(team,(.105,.091,.102),(0,-.01,0))
oval(ink,(.079,.078,.076),(0,-.313,0))
save('sleeve')
start()
loft(cloth,[(-.31,.046,.048),(-.209,.067,.065),(-.09,.083,.086),(0,.066,.071)])
loft(ink,[(-.276,.06,.062),(-.166,.081,.078)])
loft(steel,[(-.249,.069,.069),(-.228,.073,.073)])
oval(rubber,(.057,.087,.055),(0,-.329,0))
save('bracer')

# The trigger finger pivots at the knuckle independently of the glove.
start()
rod(ink,(0,0,0),(-.016,0,-.045),.014,.012)
oval(shell,(.014,.012,.013),(-.006,0,-.029))
rod(cloth,(-.016,0,-.045),(-.049,-.005,-.05),.011,.009)
oval(rubber,(.012,.01,.011),(-.049,-.005,-.05))
save('finger')
for left in (False,True):
    start()
    s = -1 if left else 1
    rod(cloth,(s*.008,-.081,.018),(s*.128,-.145,.4),.049,.091,16)
    for z,r,l,mat in [(.055,.058,.097,ink),(.059,.059,.01,orange),(.092,.066,.043,shell),(.127,.068,.011,steel),(.16,.073,.023,ink)]:
        rod(mat,(s*z*.31,-.076-z*.18,z),(s*(z+l)*.31,-.076-(z+l)*.18,z+l),r,r+l*.1,16)
    box(ink,(.06,.023,.067),(s*.03,-.031,.109),.009,(.19,s*.26,0))
    box(visor,(.05,.011,.05),(s*.03,-.017,.104),.004,(.19,s*.26,0))
    for i in range(6):
        box(aqua if i<4 else ink,(.003,.002,.009),(s*.03+i*.006-.015,-.01,.102),.0004,(.19,s*.26,0))
    oval(rubber,(.041,.055,.049),(s*.026,-.058,-.001))
    for i in range(0 if left else 1,4):
        y = -.021-i*.021
        z = -.024 if i else -.046
        rod(ink,(s*.047,y,.007),(s*.031,y,z),.014,.012)
        oval(shell,(.014,.012,.013),(s*.045,y,z+.016))
        rod(cloth,(s*.03,y,z),(-s*.012,y,z-.007),.011,.009)
        oval(rubber,(.012,.01,.011),(-s*.012,y,z-.007))
    rod(rubber,(-s*.021,-.077,.026),(-s*.032,-.034,.009),.021,.015)
    rod(cloth,(-s*.032,-.034,.009),(-s*.029,-.024,-.018),.015,.012)
    oval(ink,(.012,.013,.012),(-s*.029,-.024,-.018))
    for j in range(3):
        rod(shell,(-s*.043,-.043+j*.005,.008-j*.005),(-s*.043,-.035+j*.005,.012-j*.005),.002,n=6)
    box(orange,(.014,.004,.015),(-s*.009,-.008,.105),.001,(.18,s*.26,0))
    for j in range(7):
        box(ink,(.028,.002,.003),(s*.031,-.108-j*.003,.17+j*.013),.0003)
    save('supportHand' if left else 'triggerHand')

def grip():
    box(rubber,(.038,.128,.057),(0,-.071,.007),.007,(-.22,0,0))
    for i in range(5):
        box(shell,(.041,.006,.054),(0,-.05-.016*i,.003+.003*i),.002,(-.22,0,0))
    box(ink,(.046,.016,.063),(0,-.133,.021),.004)
    box(steel,(.011,.037,.009),(0,-.033,-.035),.002,(-.27,0,0))
    box(ink,(.02,.009,.071),(0,-.05,-.048),.003)
    box(ink,(.02,.04,.009),(0,-.032,-.079),.003)

def barrel(z, end, r, y=0, mat=steel):
    rod(mat,(0,y,z),(0,y,end),r,n=16)
    rod(rubber,(0,y,end),(0,y,end-.001),r*.76,n=16)

def optic(y,z,scope=False):
    box(ink,(.047,.015,.103),(0,y,z),.004)
    if scope:
        for d,r,h,clr in [(-.17,.029,.28,ink),(-.18,.041,.09,shell),(.072,.037,.068,shell),(.139,.031,.003,visor),(.094,.038,.007,gold)]:
            rod(clr,(0,y+.045,z+d),(0,y+.045,z+d+h),r,n=20)
        rod(ink,(0,y+.07,z),(0,y+.098,z),.019)
        for dz in [-.05,.05]:
            box(steel,(.064,.053,.027),(0,y+.035,z+dz),.009)
    else:
        for s in sides:
            box(ink,(.009,.044,.035),(s*.023,y+.027,z),.003)
            box(aqua,(.005,.006,.003),(s*.023,y+.018,z+.018))
        box(shell,(.052,.008,.033),(0,y+.049,z),.003)
        box(amber,(.003,.003,.003),(0,y+.026,z))

for name,mat,glow,length in [('pistol',ivory,aqua,.207),('bolter',orange,amber,.26),('dart',visor,aqua,.219)]:
    start()
    grip()
    box(ink,(.044,.034,length+.031),(0,-.012,-length*.5+.022),.005)
    save(name+'Frame')
    start()
    box(mat,(.047,.047,length+.033),(0,.018,-length*.5+.022),.008)
    box(shell,(.031,.014,length),(0,.037,-length*.5+.019),.004)
    box(ink,(.038,.037,.03),(0,.017,.031),.003)
    for j in range(4):
        box(steel,(.027,.0015,.002),(0,.007+j*.006,.046))
    box(steel,(.024,.005,.059),(0,.044,-.061),.001)
    box(rubber,(.017,.006,.04),(0,.045,-.061),.001)
    box(gold,(.009,.004,.03),(0,.047,-.067),.001)
    for j in range(5):
        box(ink,(.026,.006,.005),(0,.044,-.122-j*.011),.001)
    for s in sides:
        for j in range(6):
            box(shell,(.004,.032,.005),(s*.023,.016,.017-.009*j),.001,(-.31,0,0))
        box(ink,(.004,.012,.097),(s*.024,.01,-.11),.001)
        box(glow,(.004,.0015,.041),(s*.025,.011,-.1))
        for z in [-.058,-.162]:
            rod(ink,(0,.022,z),(s*.025,.022,z),.004)
            rod(steel,(s*.025,.022,z),(s*.026,.022,z),.002,n=6)
        box(ink,(.012,.012,.026),(s*.014,.049,.021),.002)
        box(aqua,(.005,.006,.004),(s*.014,.05,.035))
    box(amber,(.006,.008,.012),(0,.047,-length+.045))
    # Recessed rear plate, extractor pins and illuminated night sights.
    box(rubber,(.033,.031,.004),(0,.017,.047),.002)
    box(shell,(.027,.023,.003),(0,.019,.05),.001)
    for s in sides:
        rod(ink,(s*.009,.019,.05),(s*.009,.019,.052),.003,n=8)
        box(edge,(.004,.0009,.002),(s*.009,.019,.052))
        box(ink,(.014,.015,.022),(s*.014,.049,.033),.002)
        rod(glow,(s*.014,.051,.041),(s*.014,.051,.046),.0027,n=8)
        box(shell,(.003,.009,.054),(s*.023,-.01,-.046),.001)
        box(orange,(.004,.002,.013),(s*.023,-.01,-.058))
        for i in range(5):
            box(ink,(.004,.004,.001),(s*.023,.025,-.126+i*.003))
    box(ink,(.052,.061,.041),(0,.013,-length+.008),.006)
    barrel(-length,-length-.019,.015,.017)
    if name!='pistol':
        optic(.049,-.038)
        barrel(-.12,-length,.019,-.027,visor)
    save(name,[0.,.017,-length-.019])

for name,mat,glow,r,l in [('arc',('7649ab',.45,0),aqua,.049,.49),('swarm',gold,amber,.065,.445),
    ('sonic',visor,aqua,.072,.54),('plasma',orange,amber,.06,.57),('charge',gold,aqua,.045,.85),
    ('cluster',('806ab4',.43,0),amber,.085,.58),('launcher',shell,amber,.078,.83),
    ('shotgun',orange,amber,.033,.69),('cryo',ivory,aqua,.043,.66),('carbine',ivory,amber,.036,.61)]:
    start()
    grip()
    box(shell,(r*1.78,r*1.95,.32),(0,.02,-.078),.012)
    box(ink,(.045,.074,.204),(0,-.002,.154),.013)
    box(mat,(.058,.132,.061),(0,-.021,.237),.014,(-.14,0,0))
    # Telescoping stock, cheek weld, release latch and rear cap.
    box(ink,(.061,.124,.022),(0,-.021,.268),.006,(-.14,0,0))
    box(shell,(.06,.044,.16),(0,.022,.163),.009)
    box(rubber,(.05,.012,.135),(0,.043,.168),.004)
    for i in range(9):
        box(ink,(.049,.004,.006),(0,.049,.114+i*.013),.001)
    box(ink,(r*1.93,r*1.6,.02),(0,.019,.086),.003)
    box(shell,(r*1.57,r*1.21,.015),(0,.021,.095),.005)
    for s in sides:
        box(steel,(.007,.03,.095),(s*.031,-.017,.157),.002)
        rod(steel,(s*r*.69,.027,.09),(s*r*.69,.027,.107),.006,n=8)
        rod(rubber,(s*r*.69,.027,.106),(s*r*.69,.027,.108),.003,n=6)
        for i in range(3):
            box(ink,(.003,.007,.033),(s*.031,.016+i*.008,.205),.001)
        box(ink,(.016,.031,.045),(s*r,.003,-.032),.002)
        box(edge,(.018,.002,.023),(s*r,.007,-.032))
    barrel(-.074,-l,r*.73,.031,ink)
    barrel(-l+.075,-l-.011,r,.031,shell)
    for i in range(7):
        z=-.21-i*(l-.29)/7
        barrel(z,z-.023,r*1.07,.031,mat)
        barrel(z-.023,z-.029,r*.92,.031,glow)
    box(ink,(r*2.1,.022,.28),(0,r+.032,-.083),.006)
    for i in range(15):
        box(steel,(.05,.009,.008),(0,r+.045,.045-i*.018),.001)
    for s in sides:
        box(mat,(.018,r*1.3,.243),(s*r,.023,-.082),.006)
        for z in [-.193,-.061,.027]:
            rod(ink,(s*r,.019,z),(s*(r+.012),.019,z),.005)
            rod(steel,(s*(r+.012),.019,z),(s*(r+.013),.019,z),.003,n=6)
        for i in range(6):
            box(ink,(.008,r*.74,.012),(s*(r+.009),.029,-.186+i*.02),.002,(-.33,0,0))
        box(glow,(.012,.012,.075),(s*r,.029,.001),.003)
    if name in ['shotgun','carbine','cryo']:
        barrel(-.218,-.413,.031,-.018,shell)
    if name in ['arc','charge','sonic']:
        for s in sides:
            box(mat,(.026,.061,l*.56),(s*r,.033,-l*.76),.008)
            box(aqua,(.015,.03,.017),(s*r,.033,-l*1.04))
    if name in ['cluster','swarm','launcher']:
        for j in range(6):
            x,y=r*.56*math.cos(j*math.pi/3),r*.56*math.sin(j*math.pi/3)
            rod(ink,(x,y+.031,-l),(x,y+.031,-l-.035),r*.246)
            rod(glow,(x,y+.031,-l-.035),(x,y+.031,-l-.036),r*.17)
    if name in ['sonic','arc','plasma','cryo','swarm','cluster']:
        # Capacitor bank on the receiver, unique to each energy family.
        for side in sides:
            for i in range({'sonic':3,'arc':5,'plasma':4,'cryo':2,'swarm':6,'cluster':3}[name]):
                y=r+.04
                z=-.205+i*.021
                rod(ink,(side*r*.65,y,z),(side*r*1.19,y,z),.011,n=8)
                rod(glow,(side*r*1.19,y,z),(side*r*1.21,y,z),.006,n=6)
    if name=='launcher':
        box(gold,(.018,.11,.031),(-.068,.14,-.111),.003)
        box(shell,(.074,.015,.027),(-.041,.19,-.111),.003)
    if name=='shotgun':
        for i in range(4):
            x=-r-.023
            z=-.139+i*.036
            rod(ink,(x,-.011,z),(x,.048,z),.015)
            rod(gold,(x,.048,z),(x,.054,z),.016)
    optic(r+.054,-.097,name=='charge')
    save(name,[0.,.031,-l-.01])

for name in ['knife','baton','hammer','javelin']:
    start()
    z = {'knife':-.11,'baton':-.32,'hammer':-.54,'javelin':-.58}[name]
    rod(ink,(0,0,.086 if name!='javelin' else .28),(0,0,z),.018)
    for i in range(7):
        barrel(.059-i*.018,.051-i*.018,.019,0,shell)
    barrel(z+.03,z,.023,0,orange)
    if name=='hammer':
        box(shell,(.102,.277,.133),(0,0,z),.021)
        for s in sides:
            rod(orange,(0,s*.117,z),(0,s*.154,z),.068,n=8)
            rod(steel,(0,s*.154,z),(0,s*.166,z),.061,n=8)
    elif name!='baton':
        box(steel,(.04,.088,.023),(0,0,z),.005)
        for s in sides:
            rod(edge,(0,s*.013,z),(0,0,z-.2),.019,.001,4)
        rod(amber,(.01,0,z),(.004,0,z-.14),.003)
    else:
        barrel(z,z-.18,.015,0,aqua)
    save(name,[0.,0.,z-.2])
for name,height in [('shortbow',.44),('longbow',.67)]:
    start()
    rod(rubber,(0,-.17,0),(0,.17,0),.02)
    for s in sides:
        rod(orange,(0,s*.11,0),(0,s*height*.8,-.055),.026,.018,8)
        rod(shell,(0,s*height*.8,-.055),(0,s*height,.16),.017,.009)
        rod(aqua,(0,s*height,.16),(0,0,.18),.002)
        rod(steel,(-.024,s*height,.16),(.024,s*height,.16),.035)
    rod(steel,(.022,0,.18),(.022,0,-.47),.006)
    rod(gold,(.022,0,-.43),(.022,0,-.507),.02,.001,4)
    save(name,[.022,0.,-.5])
start()
for s in sides:
    box(orange,(.268,.021,.063),(s*.098,0,.047),.009,(0,-s*.55,0))
    box(ink,(.062,.026,.067),(s*.179,0,.096),.007,(0,-s*.55,0))
save('boomerang')
start()
loft(ink,[(-.095,.035,.035),(-.082,.054,.054),(.035,.054,.054),(.065,.033,.033)])
for i in range(4):
    y=-.074+i*.031
    rod(team,(0,y,0),(0,y+.021,0),.057)
box(steel,(.04,.033,.057),(0,.069,0),.006)
box(shell,(.018,.107,.041),(.05,.037,0),.004,(0,0,.42))
rod(gold,(-.037,.071,0),(.035,.071,0),.008)
for i in range(20):
    def pin(j):
        a=j*math.tau/20
        return (-.045+.018*math.cos(a),.059+.021*math.sin(a),.026)
    rod(edge,pin(i),pin(i+1),.0025,n=6)
    a=i*math.tau/20
    x,z=.055*math.cos(a),.055*math.sin(a)
    box(ink,(.005,.117,.006),(x,-.017,z),.001,(0,-a,0))
for s in sides:
    box(ink,(.036,.022,.003),(0,.028,s*.056),.002)
    for i in range(3):
        box(edge,(.006,.002,.005),(-.009+i*.009,.029,s*.057))
rod(shell,(-.045,.076,.026),(-.029,.073,0),.005)
save('grenade')
start()
box(ink,(.221,.133,.05),(0,0,0),.014)
for x in [-.077,.077]:
    box(steel,(.014,.135,.058),(x,0,0),.004)
for i in range(4):
    box(gold,(.058,.01,.015),(0,-.039+i*.021,.03),.003)
box(orange,(.096,.027,.035),(0,.073,0),.004)
save('kit')
start()
box(ink,(.28,.116,.184),(0,0,0),.016)
for x in [-.09,-.03,.03,.09]:
    rod(orange,(x,.043,-.092),(x,.043,.092),.03)
box(shell,(.145,.037,.106),(0,.078,0),.007)
box(rubber,(.102,.008,.057),(-.008,.097,0),.002)
for i in range(6):
    box(amber,(.008,.004,.03),(-.048+i*.015,.103,0))
for s in sides:
    box(rubber,(.013,.152,.19),(s*.096,0,0),.004)
for i in range(4):
    for j in range(3):
        box(steel if j!=2 else gold,(.012,.004,.012),(.073+i*.014,.067,-.022+j*.017),.001)
for i in range(3):
    for s in sides:
        x=s*(.097+i*.009)
        for j in range(5):
            def cable(t):
                return (x+s*.008*math.sin(math.pi*t),.05+.034*math.sin(math.pi*t),-.065+.13*t)
            rod([orange,ink,gold][i],cable(j/5),cable((j+1)/5),.003,n=6)
save('bomb')

# Convert three local CC0 bases to static, single-material meshes. Bake out FBX
# unit, rig and axis transforms and save the first UV set with the game origin.
for folder,weapon,height,reach,top in [('AK47','rifle',.119,.72,.148),('M700','sniper',.031,.737,.05),('MP5','smg',.119,.416,.188)]:
    file = next((library/folder).glob('*.fbx'))
    old = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=str(file),use_image_search=False)
    imported = set(bpy.data.objects)-old
    source = max((ob for ob in imported if ob.type=='MESH'),key=lambda ob:len(ob.data.vertices))
    mesh = source.data.copy()
    mesh.transform(Matrix.Translation((0,0,-height)) @ Matrix.Rotation(math.pi,4,'Z') @ source.matrix_world)
    while len(mesh.uv_layers)>1:
        mesh.uv_layers.remove(mesh.uv_layers[-1])
    mesh.materials.clear()
    texmat = bpy.data.materials.new(weapon)
    texmat.use_nodes=True
    for channel in ['C','N','RMAO']:
        img = bpy.data.images.load(str(next(file.parent.glob('*_'+channel+'.png'))))
        if channel!='C':
            img.colorspace_settings.name='Non-Color'
        size=1024 if channel=='C' else 512
        img.scale(size,size)
        img.file_format='JPEG'
        img.filepath_raw=str(out/(weapon+'_'+channel+'.jpg'))
        img.save()
        if channel=='C':
            image = texmat.node_tree.nodes.new('ShaderNodeTexImage')
            image.image=img
            image.location=(-590,220)
            texmat.node_tree.links.new(image.outputs[0],texmat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
    mesh.materials.append(texmat)
    for f in mesh.polygons:
        f.material_index=0
    for o in imported:
        bpy.data.objects.remove(o,do_unlink=True)
    obj=bpy.data.objects.new(weapon,mesh)
    bpy.context.collection.objects.link(obj)
    parts[weapon]=obj
    obj['muzzle']=[0.,0.,-reach]
    start()
    box(ink,(.028,.022,.094),(0,top-height-.005,-.121),.002)
    optic(top-height+.005,-.121,weapon=='sniper')
    barrel(-reach+.012,-reach-.064,.024,0,ink)
    barrel(-reach-.022,-reach-.03,.025,0,orange)
    save(weapon+'Mod')

start()
box(ink,(.039,.146,.069),(0,-.088,-.132),.009,(.22,0,0))
box(orange,(.043,.026,.071),(0,-.144,-.146),.004,(.22,0,0))
for s in sides:
    for z in [-.142,-.124,-.106]:
        box(shell,(.004,.11,.008),(s*.02,-.082,z-.008),.001,(.22,0,0))
save('magazine')
start()
box(ink,(.033,.116,.044),(0,-.107,.018),.003,(-.22,0,0))
box(orange,(.043,.013,.053),(0,-.147,.025),.003)
save('smallMag')
start()
box(steel,(.022,.025,.071),(-.029,.025,-.091),.004)
rod(ink,(-.031,.025,-.081),(-.049,.025,-.081),.008)
save('bolt')

start()
rod(steel,(0,-.049,0),(0,.049,0),.074,n=48)
for s in sides:
    for h,r,clr in [(.048,.077,edge),(.05,.075,steel),(.051,.07,gold),(.052,.067,edge),(.053,.06,steel)]:
        rod(clr,(0,s*h,0),(0,s*(h+.002),0),r,n=48)
for i in range(3):
    rod(edge,(0,.055+i*.0008,0),(0,.0558+i*.0008,0),.052-i*.003,n=48)
rod(steel,(0,.057,0),(0,.058,0),.044,n=48)
for i in range(20):
    def eyelet(j):
        a=j*math.tau/20
        return (.011*math.cos(a),.061,.012+.018*math.sin(a))
    rod(gold,eyelet(i),eyelet(i+1),.002,n=8)
rod(gold,(0,.057,-.007),(0,.063,-.007),.004)
save('tin')

# Real separate world and pickup meshes. Collapse tiny bevels at a distance.
for name,ob in list(parts.items()):
    if name.endswith(('Mod','Frame','Hand')) or len(ob.data.polygons)<230:
        continue
    for tag,ratio in [('World',.36),('Far',.14)]:
        low=ob.copy()
        low.name=name+tag
        low.modifiers.clear()
        dec=low.modifiers.new('Distance','DECIMATE')
        dec.ratio=ratio
        bpy.context.collection.objects.link(low)

# Export at the common local origin, then arrange editable meshes on workbenches.
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=str(out/'harbor.glb'), export_format='GLB', export_extras=True,
    export_materials='NONE',export_vertex_color='ACTIVE',export_texcoords=True,
    export_animations=False, export_skins=False, use_selection=True,export_apply=True,
    export_meshopt_compression_enable=True,export_meshopt_extension='EXT_meshopt_compression')
for ob in list(bpy.context.scene.objects):
    if ob.name.endswith(('World','Far')):
        bpy.data.objects.remove(ob,do_unlink=True)
for i,(name,ob) in enumerate(parts.items()):
    ob.location = ((i//7)*1.32,(i%7)*1.62,1.)
    if name.endswith('Mod'):
        ob.location=parts[name[:-3]].location
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            view=area.spaces.active
            view.shading.color_type='VERTEX'
            view.region_3d.view_location=(3.3,4.7,1.)
            view.region_3d.view_distance=9
bpy.ops.outliner.orphans_purge(do_recursive=True)
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(Path.cwd()/'art'/'Harbor.blend'),compress=True)
