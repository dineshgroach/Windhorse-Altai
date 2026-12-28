# Blender 4.3, generate a subdivided steppe horse in local coordinates for runtime articulation
import bpy,math,json,os
from math import cos,sin,pi
from mathutils import Vector
base=os.path.join(os.path.dirname(os.path.abspath(__file__)),'assets')
bpy.ops.wm.read_factory_settings(use_empty=True)
parts={}
def mesh(name,rows,mode='z',rings=16,sub=1):
    verts=[];faces=[]
    for i,(x,y,z,w,d) in enumerate(rows):
        for j in range(rings):
            a=2*pi*j/rings
            p=[x+w*cos(a),y,z]
            p[1 if mode=='z' else 2]+=d*sin(a)
            verts.append((p[0],-p[2],p[1]))
            a=i*rings+j;b=i*rings+(j+1)%rings
            if i:faces.append((a-rings,b-rings,b,a))
    faces+=[tuple(reversed(range(rings))),tuple(range(len(verts)-rings,len(verts)))]
    m=bpy.data.meshes.new(name)
    m.from_pydata(verts,[],faces)
    o=bpy.data.objects.new(name,m)
    bpy.context.collection.objects.link(o)
    bpy.context.view_layer.objects.active=o
    o.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    mod=o.modifiers.new('Sculpt','SUBSURF')
    mod.levels=sub
    bpy.ops.object.modifier_apply(modifier=mod.name)
    # Sculpt the haunches, shoulder and facial planes.
    for v in o.data.vertices:
        x,z,y=v.co;z=-z
        def g(s,h,w,d):return math.exp(-((z-s)/w)**2-((y-h)/d)**2)
        if name=='barrel':
            v.co.x*=1+.12*g(.56,1.18,.19,.28)+.10*g(-.58,1.13,.19,.36)-.07*g(.31,1.10,.13,.17)
        if name=='head':
            v.co.x*=1+.14*g(-1.12,1.73,.16,.12)-.11*g(-1.38,1.64,.075,.13)
    o.data.update(); o.data.calc_loop_triangles()
    def coords(q):return [round(q[0],5),round(q[2],5),round(-q[1],5)]
    parts[name]=[[n for v in o.data.vertices for n in coords(v.co)],[n for t in o.data.loop_triangles for n in t.vertices]]
    for p in o.data.polygons:p.use_smooth=True
    mat=bpy.data.materials.new(name+' coat')
    mat.diffuse_color=(.17,.055,.024,1) if name!='earInner' else (.048,.021,.013,1)
    o.data.materials.append(mat)
    o.select_set(False)
    return o
mesh('barrel',[(0,1.1,-.855,.06,.14),(0,1.133,-.805,.237,.29),(0,1.155,-.64,.309,.357),(0,1.17,-.46,.316,.362),(0,1.145,-.21,.341,.321),(0,1.12,.04,.352,.321),(0,1.126,.34,.308,.333),(0,1.17,.54,.33,.368),(0,1.2,.68,.32,.347),(0,1.197,.817,.277,.283),(0,1.195,.888,.178,.173),(0,1.191,.913,.08,.11)],sub=2)
mesh('neck',[(0,1.126,-.587,.26,.224),(0,1.25,-.612,.298,.262),(0,1.39,-.666,.275,.321),(0,1.54,-.734,.219,.323),(0,1.69,-.858,.168,.279),(0,1.84,-.973,.148,.225),(0,1.937,-1.065,.126,.151),(0,1.963,-1.103,.052,.068)],'y',16,2)
mesh('head',[(0,1.82,-.984,.057,.087),(0,1.81,-1.057,.144,.151),(0,1.814,-1.146,.163,.19),(0,1.813,-1.217,.156,.184),(0,1.765,-1.312,.15,.171),(0,1.712,-1.369,.116,.138),(0,1.599,-1.463,.097,.115),(0,1.509,-1.539,.111,.107),(0,1.458,-1.617,.119,.094),(0,1.46,-1.69,.089,.06),(0,1.46,-1.708,.053,.02)],sub=2)
mesh('ear',[(.085,1.90,-1.132,.028,.047),(.11,1.983,-1.14,.054,.067),(.146,2.069,-1.148,.051,.061),(.169,2.138,-1.164,.039,.044),(.18,2.201,-1.197,.006,.011)],'y',12,2)
mesh('earInner',[(.122,2.01,-1.091,.014,.009),(.143,2.08,-1.092,.033,.009),(.168,2.143,-1.123,.02,.007),(.179,2.188,-1.178,.003,.006)],'y',10)
for rear in [False,True]:
    rows=[(0,.12,0,.096,.13),(0,.015,.02,.136,.182),(0,-.13,-.036,.13,.17),(0,-.226,-.059,.098,.123),(0,-.343,.004,.075,.09),(0,-.486,.118,.056,.072),(0,-.539,.135,.053,.068)] if rear else [(0,.095,.025,.098,.115),(0,-.048,.002,.128,.153),(0,-.19,.015,.115,.146),(0,-.29,.041,.092,.103),(0,-.4,.025,.062,.068),(0,-.526,-.018,.054,.062),(0,-.558,-.02,.047,.053)]
    name='haunch' if rear else 'shoulder'
    o=mesh(name,rows,'y',12,1)
    o.location=(.182,-.565 if rear else .531,1.245)
    dup=o.copy();bpy.context.collection.objects.link(dup);dup.location.x*=-1
o=mesh('cannon',[(0,.055,0,.041,.057),(0,.005,0,.062,.063),(0,-.045,0,.055,.054),(0,-.134,0,.036,.041),(0,-.292,.006,.032,.039),(0,-.385,.01,.04,.048),(0,-.435,.015,.054,.055),(0,-.478,.006,.037,.046),(0,-.537,-.019,.039,.042),(0,-.56,-.033,.047,.052)],'y',10)
o.location=(.18,.55,.708)
for i in [-1,1]:
    for k in [-1,1]:
        pos=(i*.18,.55 if k<0 else -.7,.708)
        if i==1 and k<0:continue
        d=o.copy();bpy.context.collection.objects.link(d);d.location=pos
for i in [-1,1]:
    for k in [-1,1]:
        bpy.ops.mesh.primitive_cone_add(vertices=12,radius1=.088,radius2=.055,depth=.138,location=(i*.18,.61 if k<0 else -.64,.087))
        ob=bpy.context.object
        ob.data.materials.append(bpy.data.materials['earInner coat'])
with open(base+'/horse.json','w') as f:json.dump(parts,f,separators=(',',':'))
bpy.ops.wm.save_as_mainfile(filepath=base+'/SteppeHorse.blend',compress=True)
