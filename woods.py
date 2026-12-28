# Run with Blender headless. Bake decimated photoscans to compact buffers.
import bpy,os,math,json
from mathutils import Vector
base=os.path.dirname(os.path.realpath(__file__))
os.chdir(base)
bpy.ops.wm.read_factory_settings(use_empty=True)
out={}
for n,key,polys in [('rock_moss_set_01','rocks',410),('grass_medium_01','hay',165),('shrub_02','leaves',660)]:
 bpy.ops.import_scene.gltf(filepath=os.path.abspath('raw/'+n+'/'+n+'.gltf'))
 objs=[o for o in bpy.context.selected_objects if o.type=='MESH']
 objs=sorted(objs,key=lambda o:o.name)
 print(n,[(o.name,tuple(round(d,2) for d in o.dimensions),len(o.data.polygons)) for o in objs])
 out[key]=[]
 for k,o in enumerate(objs):
  if key=='hay' and len(o.data.polygons)>450:continue
  if key=='leaves' and len(out[key])==2:continue
  if len(out[key])==4:continue
  bpy.context.view_layer.objects.active=o
  if key=='rocks':
   m=o.modifiers.new('LOD','DECIMATE');m.ratio=min(1,polys/len(o.data.polygons))
   bpy.ops.object.modifier_apply(modifier=m.name)
  else:
   if key=='leaves':
    # Keep the branch structure intact but remove some leaf pairs.
    m=o.modifiers.new('LOD','DECIMATE');m.ratio=min(1,1350/len(o.data.polygons))
    bpy.ops.object.modifier_apply(modifier=m.name)
  a=o.data;a.calc_loop_triangles()
  uv=a.uv_layers.active.data
  vs=[o.matrix_world@v.co for v in a.vertices]
  mid=Vector(tuple((max(p[k] for p in vs)+min(p[k] for p in vs))/2 for k in range(3)))
  size=max(o.dimensions) if key=='rocks' else o.dimensions.z
  if key!='rocks':mid.z=min(p.z for p in vs)
  data=[];indices=[];lookup={}
  for tri in a.loop_triangles:
   for i in tri.loops:
    p=(vs[a.loops[i].vertex_index]-mid)/size
    u,v=uv[i].uv
    q=tuple(round(f,5) for f in [p.x,p.z,-p.y,u,v])
    if q not in lookup:lookup[q]=len(data)//5;data+=q
    indices.append(lookup[q])
  out[key].append([data,indices])
json.dump(out,open('assets/wood.json','w'),separators=(',',':'))
print('ready')
