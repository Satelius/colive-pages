import {read} from './source.js'
import * as T from './three/three.module.js'

const $=id=>document.getElementById(id)
let rigPromise

async function loadRig(){
 const response=await read('/humanoid')
 if(!response.ok)throw Error('未找到 G1 模型')
 const data=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
 const length=new DataView(data).getUint32(0,true)
 const spec=JSON.parse(new TextDecoder().decode(new Uint8Array(data,4,length)))
 const unpack=(type,[offset,count])=>new type(data,4+length+offset,count)
 const groups=spec.names.map(()=>new T.Group())
 const decor=new T.Group()
 const surface=new Map()
 function material(part){
   const key=part.color+part.kind
   if(!surface.has(key)){
     const reflective=part.kind==='visor'||part.kind==='metal'
     surface.set(key,new T.MeshStandardMaterial({color:'#'+part.color,roughness:reflective?.38:.77,metalness:reflective?.25:0,side:T.DoubleSide}))
   }
   return surface.get(key)
 }
 for(const part of spec.parts){
   const g=new T.BufferGeometry()
   g.setAttribute('position',new T.BufferAttribute(unpack(Float32Array,part.vertices),3))
   g.setIndex(new T.BufferAttribute(unpack(Uint32Array,part.faces),1))
   g.computeVertexNormals()
   const mesh=new T.Mesh(g,material(part))
   mesh.castShadow=true;mesh.receiveShadow=true
   ;(groups[part.body]||decor).add(mesh)
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.BufferAttribute(new Float32Array(spec.vertices*3),3))
 g.setIndex(new T.BufferAttribute(unpack(Uint32Array,spec.faces),1))
 const distance=unpack(Float32Array,spec.band)
 const tints=new Float32Array(spec.vertices*3)
 for(let i=0;i<spec.vertices;i++){
  const c=new T.Color(distance[i]<.018?0x77e6ca:0x1a98a9)
  c.toArray(tints,3*i)
 }
 g.setAttribute('color',new T.BufferAttribute(tints,3))
 const cloth=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.81}))
 cloth.frustumCulled=false;cloth.castShadow=true;cloth.receiveShadow=true
 return {groups,decor,cloth,spec}
}

function studio({groups,decor,cloth,spec}){
 const root=$('gCanvas')
 const renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'})
 renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.65))
 renderer.shadowMap.enabled=true
 renderer.shadowMap.type=T.PCFSoftShadowMap
 root.prepend(renderer.domElement)
 renderer.domElement.setAttribute('aria-label','G1 双臂、穿衣者与真实衣料网格，可拖动旋转')
 const scene=new T.Scene()
 const cam=new T.PerspectiveCamera(31,1,.01,15)
 cam.up.set(0,0,1)
 const fill=new T.HemisphereLight(0xf8fcff,0xd4e3f0,1.46)
 const key=new T.DirectionalLight(0xfff7e7,2.20)
 key.position.set(-1.5,-2.8,4);key.target.position.set(.55,.15,.75)
 key.castShadow=true
 key.shadow.mapSize.set(1024,1024)
 Object.assign(key.shadow.camera,{top:1.4,bottom:-1.4,left:-1.45,right:1.45,near:.1,far:8})
 key.shadow.normalBias=.003;key.shadow.bias=-.00025
 const edge=new T.DirectionalLight(0xb0e3fc,2.15);edge.position.set(.9,1.5,2.7)
 const floor=new T.Mesh(new T.PlaneGeometry(8,8),new T.ShadowMaterial({color:0x162e44,opacity:.37}))
 floor.receiveShadow=true;floor.position.z=-.001
 const grid=new T.GridHelper(4,32,0x688e9c,0x799aaa)
 grid.rotation.x=Math.PI/2;grid.position.set(.68,0,0)
 grid.material.transparent=true;grid.material.opacity=.16
 scene.add(...groups,decor,cloth,fill,key,key.target,edge,floor,grid)
 const pins=[0xffb469,0xeee66c].map(color=>{
   const dot=new T.Mesh(new T.SphereGeometry(.008,18,12),new T.MeshBasicMaterial({color,depthTest:false}))
   dot.renderOrder=20;scene.add(dot);return dot
 })
 const rimGeom=new T.BufferGeometry()
 rimGeom.setAttribute('position',new T.BufferAttribute(new Float32Array(spec.cuff.length*3),3))
 const rim=new T.LineLoop(rimGeom,new T.LineBasicMaterial({color:0x6dffdf,depthTest:false,transparent:true}))
 rim.renderOrder=21;rim.frustumCulled=false;scene.add(rim)
 let frame,view='wide',side=false,labels=true,drag,yaw,tilt,radius,cut=0
 const target=new T.Vector3()
 function draw(){
   if(!frame||!root.clientWidth||!root.clientHeight)return
   const r=radius*Math.max(1,(view==='wide'?.92:1.12)/cam.aspect)
   cam.position.set(Math.sin(yaw)*Math.cos(tilt),-Math.cos(yaw)*Math.cos(tilt),Math.sin(tilt)).multiplyScalar(r).add(target)
   cam.lookAt(target)
   rim.visible=labels
   pins.forEach(p=>p.visible=labels)
   renderer.render(scene,cam)
   const width=root.clientWidth,height=root.clientHeight
   const points=pins.map(p=>p.position.clone().project(cam))
   let a=points[0].x<points[1].x?0:1
   for(const [i,name] of ['gPinL','gPinR'].entries()){
     const el=$(name),p=points[i],left=(p.x+1)*width*.5,top=(1-p.y)*height*.5
     el.hidden=!labels||view==='cuff'||left<0||left>width||top<0||top>height
     const x=T.MathUtils.clamp(left+(a===i?-47:47),40,width-40)
     const y=T.MathUtils.clamp(top-35,16,height-15)
     el.style.left=x+'px';el.style.top=y+'px'
     const wire=el.firstElementChild
     const dx=left-x,dy=top-y
     wire.style.width=Math.hypot(dx,dy)+'px'
     wire.style.transform='rotate('+Math.atan2(dy,dx)+'rad)'
   }
 }
 function update(sample){
   frame=sample
   const {pose,vertices,grips,cuff}=sample
   groups.forEach((group,i)=>{
     const p=pose[i];group.position.fromArray(p)
     group.quaternion.set(p[4],p[5],p[6],p[3]).normalize()
   })
   const pos=cloth.geometry.attributes.position
   for(let i=0;i<vertices.length;i++)pos.array[i]=vertices[i]*.0001
   pos.needsUpdate=true
   cloth.geometry.computeVertexNormals()
   const line=rimGeom.attributes.position
   spec.cuff.forEach((j,i)=>line.setXYZ(i,...pos.array.subarray(j*3,j*3+3)))
   line.needsUpdate=true
   pins.forEach((p,i)=>p.position.fromArray(grips[i]))
   if(view==='cuff')target.fromArray(cuff)
   if(view==='hands')target.fromArray(grips[0]).lerp(pins[1].position,.5)
   draw()
 }
 function focus(name){
   view=name
   if(name==='wide'){
     yaw=side?-1.04:-.43;tilt=side?.15:.19;radius=side?2.60:2.72
     if(side)target.set(.797,.13,.775)
     else target.set(.51,-.056,.74)
   }
   if(name==='cuff'){yaw=side?-1.92:-1.02;tilt=side?-.29:.35;radius=side?.88:.78}
   if(name==='hands'){yaw=side?-.68:-.69;tilt=.42;radius=.92}
   if(name==='top'){
     yaw=side?-1.44:-.16;tilt=1.34;radius=side?2.15:2.5
     if(side)target.set(.812,.195,.874)
     else target.set(.52,-.06,.85)
   }
   for(const node of document.querySelectorAll('[data-gfocus]'))node.setAttribute('aria-pressed',String(node.dataset.gfocus===view))
   if(frame)update(frame)
 }
 function transparent(value){
   cut=value
   Object.assign(cloth.material,{transparent:!!value,opacity:value?.22:1,depthWrite:!value})
   cloth.material.needsUpdate=true
   cloth.castShadow=!value
   $('gGhost').setAttribute('aria-pressed',String(!!value))
   draw()
 }
 for(const node of document.querySelectorAll('[data-gfocus]'))node.onclick=()=>focus(node.dataset.gfocus)
 $('gGhost').onclick=()=>transparent(!cut)
 $('gTags').onclick=()=>{
   labels=!labels;$('gTags').setAttribute('aria-pressed',String(labels));draw()
 }
 function resize(){
   const width=root.clientWidth,height=root.clientHeight
   if(!width||!height)return
   renderer.setSize(width,height,false)
   cam.aspect=width/height;cam.updateProjectionMatrix();draw()
 }
 new ResizeObserver(resize).observe(root)
 root.onpointerdown=e=>{drag=[e.clientX,e.clientY];root.setPointerCapture(e.pointerId)}
 root.onpointermove=e=>{
   if(!drag)return
   yaw-=(e.clientX-drag[0])*.008
   tilt=T.MathUtils.clamp(tilt+(e.clientY-drag[1])*.008,-1.45,1.48)
   drag=[e.clientX,e.clientY];draw()
 }
 root.onlostpointercapture=()=>drag=null
 root.onwheel=e=>{e.preventDefault();radius=T.MathUtils.clamp(radius*Math.exp(e.deltaY*.001),.24,6);draw()}
 function setScenario(record,keep){
   side=record.setup==='side'
   if(!keep){focus('wide');transparent(false)}
   resize()
 }
 resize()
 return {update,setScenario}
}

export function setupHumanoid(){
 if(!rigPromise)rigPromise=loadRig().then(studio).catch(e=>{rigPromise=null;throw e})
 return rigPromise
}
