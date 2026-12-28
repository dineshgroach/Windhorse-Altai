# Blender 4.3. Parametric face with orbital recesses, cheek planes, nose and lips.
import bpy, os, json, math
from math import sin,cos,exp,pi
from pathlib import Path
base=Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
profiles=[(-.158,.026,.048,.036),(-.146,.056,.066,.026),(-.131,.074,.078,.017),(-.102,.091,.093,.007),(-.072,.102,.105,.003),(-.037,.11,.111,.0),(-.014,.112,.111,-.001),(.01,.112,.108,-.004),(.042,.113,.112,-.006),(.084,.104,.108,-.009),(.12,.077,.086,-.012),(.141,.042,.068,-.014),(.148,.006,.013,-.015)]
def interp(y):
  for a,b in zip(profiles,profiles[1:]):
    if y<=b[0]:
      u=(y-a[0])/(b[0]-a[0])
      return [p+(q-p)*u for p,q in zip(a[1:],b[1:])]
  return profiles[-1][1:]
result=[]
for k in range(3):
  nv=28
  faces=[];vs=[];shades=[];m=38
  for j in range(nv+1):
    y=-.158+.306*j/nv
    w,d,c=interp(y)
    for i in range(m):
      t=pi*(i/m*2-1)
      u=sin(t*.5)
      a=pi*u*(.49+.51*abs(u))
      x=w*sin(a)*(1+(k-1)*.043)
      z=c+d*cos(a)
      def bulge(px,py,wx,wy):
        return exp(-((abs(x)-px)/wx)**2-((y-py)/wy)**2)*max(0,cos(a))**.5
      socket=bulge(.041,.001,.025,.015)
      brow=bulge(.041,.021,.036,.012)
      nose=bulge(0,-.034,.014,.043)*.026+bulge(0,-.045,.021,.014)*.016
      cheek=bulge(.061,-.027,.033,.021)
      lip=bulge(0,-.086,.037,.009)
      z+=nose+.01*brow-.012*socket+.01*cheek+.009*lip+.006*bulge(.0,-.131,.029,.018)
      vs.append((x,-z,y))
      shades.append(round(.82+.22*cos(a)-.46*socket+.10*cheek-.22*lip-.32*bulge(.012,-.059,.015,.008),4))
      r=j*m+i;b=j*m+(i+1)%m
      if j:faces.append((r-m,b-m,b,r))
  mesh=bpy.data.meshes.new("Face "+str(k)); mesh.from_pydata(vs,[],faces);mesh.update()
  ob=bpy.data.objects.new(mesh.name,mesh);bpy.context.collection.objects.link(ob)
  ob.location.x=k*.32
  mesh.calc_loop_triangles()
  result.append([[round(a,5) for p in vs for a in (p[0],p[2],-p[1])],[v for t in mesh.loop_triangles for v in t.vertices],shades])
(base/'assets'/'faces.json').write_text(json.dumps(result,separators=(',',':')))

