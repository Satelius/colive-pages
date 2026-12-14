import {read} from './source.js'
import * as T from './three/three.module.js'

const $=id=>document.getElementById(id)
const orient=(o,q)=>o.quaternion.set(q[1],q[2],q[3],q[0]).normalize()
let world,loading,lastSample
let layout='overview'

async function loadRig(){
 const res=await read('/geometry')
 if(!res.ok)throw Error('无法读取模型')
 const stream=res.body.pipeThrough(new DecompressionStream('gzip'))
 const data=await new Response(stream).arrayBuffer()
 const length=new DataView(data).getUint32(0,true)
 const info=JSON.parse(new TextDecoder().decode(new Uint8Array(data,4,length)))
 const buffer=(type,[offset,count])=>new type(data,4+length+offset,count)
 function geometry(g){
   if(g.type===6)return new T.BoxGeometry(...g.size.map(x=>2*x))
   if(g.type===3)return new T.CapsuleGeometry(g.size[0],2*g.size[1],6,12).rotateX(Math.PI/2)
   if(g.type!==7)throw Error('几何类型不支持')
   const geom=new T.BufferGeometry()
   geom.setAttribute('position',new T.BufferAttribute(buffer(Float32Array,g.vertices),3))
   geom.setIndex(new T.BufferAttribute(buffer(Uint32Array,g.faces),1))
   geom.computeVertexNormals()
   return geom
 }
 const bodies=info.bodies.map(()=>new T.Group())
 let textile
 for(const g of info.parts){
  if(g.type===0)continue
  const color=new T.Color().setRGB(...g.color.slice(0,3),T.SRGBColorSpace)
  if(g.name==='textile')color.setHex(0x3997cd)
  if(g.name.startsWith('rim'))color.setHex(0x36d0bc)
  const material=new T.MeshStandardMaterial({color,roughness:.58,metalness:g.body<12?.13:.02,side:T.DoubleSide})
  const mesh=new T.Mesh(geometry(g),material)
  mesh.position.fromArray(g.pos)
  orient(mesh,g.q)
  if(g.name==='textile')textile=mesh
  bodies[g.body].add(mesh)
 }
 return {bodies,textile}
}

function makeWorld({bodies,textile}){
 const target=$('physical')
 const gl=new T.WebGLRenderer({antialias:true,alpha:true})
 gl.setPixelRatio(Math.min(1.8,devicePixelRatio))
 target.append(gl.domElement)
 const scene=new T.Scene()
 scene.add(...bodies)
 const cam=new T.PerspectiveCamera(31,1,.005,20)
 cam.up.set(0,0,1)
 const center=new T.Vector3()
 const cloth=new T.Mesh(textile.geometry.clone(),textile.material)
 cloth.frustumCulled=false
 const grid=new T.GridHelper(5,40,0x4f8295,0x467083)
 grid.position.set(.6,0,-.002)
 grid.rotation.x=Math.PI/2
 grid.material.transparent=true
 grid.material.opacity=.23
 const light=new T.DirectionalLight(0xfff7ed,2.25)
 light.position.set(.5,-1.8,3)
 const rim=new T.DirectionalLight(0xb3ddff,2.25)
 rim.position.set(-2,2,1)
 scene.add(cloth,grid,new T.HemisphereLight(0xdff5ff,0x96a7bd,1.55),light,rim)
 const hits=new T.Group()
 const marker=new T.SphereGeometry(.010,18,14)
 const red=new T.MeshBasicMaterial({color:0xff6442,depthTest:false})
 scene.add(hits)
 let yaw=.26,angle=.18,radius=2.45,focused=false,drag
 const draw=()=>{
   const r=radius*Math.max(1,1.12/cam.aspect)
   cam.position.set(Math.sin(yaw)*Math.cos(angle),-Math.cos(yaw)*Math.cos(angle),Math.sin(angle)).multiplyScalar(r).add(center)
   cam.lookAt(center)
   gl.render(scene,cam)
 }
 function focus(near){
   focused=near
   yaw=near?-.64:.24
   angle=near?.26:.17
   radius=near?.89:2.55
   center.set(.67,0,near?1.05:.85)
   $('closeup').textContent=near?'全景':'袖口特写'
   if(lastSample)update(lastSample)
 }
 function update({positions,quats,vertices,contacts,cuff}){
   for(let i=0;i<bodies.length;i++){
    bodies[i].position.fromArray(positions[i])
    orient(bodies[i],quats[i])
   }
   textile.visible=!vertices
   cloth.visible=!!vertices
   if(vertices){
     const position=cloth.geometry.getAttribute('position')
     position.array.set(vertices)
     position.needsUpdate=true
     cloth.geometry.computeVertexNormals()
   }
   if(focused)center.fromArray(cuff)
   while(hits.children.length<contacts.length){
     const dot=new T.Mesh(marker,red)
     dot.renderOrder=5
     hits.add(dot)
   }
   hits.children.forEach((dot,i)=>{
     dot.visible=i<contacts.length
     if(dot.visible)dot.position.fromArray(contacts[i],4)
   })
   draw()
 }
 new ResizeObserver(()=>{
   const w=target.clientWidth,h=target.clientHeight
   if(!w||!h)return
   gl.setSize(w,h,false)
   cam.aspect=w/h;cam.updateProjectionMatrix();draw()
 }).observe(target)
 target.onpointerdown=e=>{drag=[e.clientX,e.clientY];target.setPointerCapture(e.pointerId)}
 target.onpointermove=e=>{
   if(!drag)return
   yaw-=(e.clientX-drag[0])*.007
   angle=T.MathUtils.clamp(angle+(e.clientY-drag[1])*.007,-1.35,1.35)
   drag=[e.clientX,e.clientY];draw()
 }
 target.onlostpointercapture=()=>drag=null
 target.onwheel=e=>{e.preventDefault();radius=T.MathUtils.clamp(radius*Math.exp(e.deltaY*.001),.35,6);draw()}
 $('closeup').onclick=()=>focus(!focused)
 $('rewindView').onclick=()=>focus(false)
 $('ghost').onclick=()=>{
   const material=textile.material
   material.transparent=!material.transparent
   material.opacity=material.transparent?.35:1
   material.depthWrite=!material.transparent
   material.needsUpdate=true
   $('ghost').setAttribute('aria-pressed',String(material.transparent))
   draw()
 }
 focus(false)
 return {update}
}

function switchLayout(next){
 const root=$('vision')
 root.dataset.layout=next
 for(const node of root.querySelectorAll('button[data-layout]')){
   node.setAttribute('aria-pressed',String(node.dataset.layout===next))
 }
 if(world&&lastSample&&next!=='cameras')world.update(lastSample)
}
export function prepareView(live){
 lastSample=null
 $('livePhoto').hidden=true
 $('waiting').hidden=!live
 $('viewSwitch').hidden=live
 $('cameraTime').textContent=''
 switchLayout(live?'live':layout)
 for(const button of $('viewSwitch').querySelectorAll('button')){
  button.onclick=()=>{layout=button.dataset.layout;switchLayout(layout)}
 }
 if(!live&&!loading)loading=loadRig().then(rig=>{
   world=makeWorld(rig)
   if(lastSample)world.update(lastSample)
   $('loading3d').hidden=true
 }).catch(e=>{
   $('loading3d').textContent='三维加载失败 · '+e.message
   switchLayout('cameras')
   $('camFoot').textContent='三维加载失败 · '+e.message+'。仍可查看 RGB-D。'
   loading=null
 })
}
export function updateView(sample){
 lastSample=sample
 if(world&&layout!=='cameras')world.update(sample)
}
