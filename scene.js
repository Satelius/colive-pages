import * as T from "./three/three.module.js"
export function setup(parent){
 const renderer=new T.WebGLRenderer({antialias:true,alpha:true})
 renderer.setPixelRatio(Math.min(2,devicePixelRatio))
 parent.append(renderer.domElement)
 const scene=new T.Scene(), cam=new T.PerspectiveCamera(32,1,.005,10)
 cam.up.set(0,0,1)
 const target=new T.Vector3(-.008,0,.167)
 let yaw,pitch,radius
 function draw(){
   cam.position.set(radius*Math.cos(pitch)*Math.sin(yaw),-radius*Math.cos(pitch)*Math.cos(yaw),radius*Math.sin(pitch)).add(target)
   cam.lookAt(target)
   renderer.render(scene,cam)
 }
 function reset(){yaw=.57;pitch=.34;radius=Math.max(1.11,1.32/cam.aspect);draw()}
 const sun=new T.DirectionalLight(0xfff4e7,2.35)
 sun.position.set(1,-1,3)
 const bounce=new T.DirectionalLight(0x8cedff,1.8)
 bounce.position.set(-1,2,1)
 scene.add(new T.HemisphereLight(0xe3f6ff,0x7b95b3,1.75),sun,bounce)
 const grid=new T.GridHelper(2,40,0x7896a9,0x55718c)
 grid.rotation.x=Math.PI/2;grid.position.z=-.09;grid.material.transparent=true;grid.material.opacity=.32
 scene.add(grid)
 function mesh(g,c,metal=.08){
    const m=new T.Mesh(g,new T.MeshStandardMaterial({color:c,roughness:.45,metalness:metal}))
    scene.add(m);return m
 }
 const arm=mesh(new T.CapsuleGeometry(.030,.30,14,36),0xf39758)
 const hand=mesh(new T.CapsuleGeometry(.032,.115,14,36),0xffb77a)
 arm.rotation.z=hand.rotation.z=Math.PI/2
 const wrist=mesh(new T.TorusGeometry(.031,.0025,10,48),0x6d4544)
 const ring=mesh(new T.TorusGeometry(.062,.007,18,100),0x22d9bc,.28)
 const left=mesh(new T.SphereGeometry(.023,32,24),0xf06a92)
 const command=new T.LineLoop(new T.BufferGeometry().setFromPoints(Array.from({length:80},(_,i)=>new T.Vector3(0,.074*Math.cos(i*Math.PI/40),.074*Math.sin(i*Math.PI/40)))),new T.LineDashedMaterial({color:0xe0fafa,dashSize:.01,gapSize:.007,transparent:true,opacity:.68}))
 command.computeLineDistances();scene.add(command)
 wrist.rotation.y=ring.rotation.y=Math.PI/2
 function update(a){
    arm.position.set(a[1]-.15,a[2],a[3])
    hand.position.set(a[1]+.0575,a[2],a[3])
    wrist.position.fromArray(a,1)
    left.position.fromArray(a,4)
    ring.position.fromArray(a,7)
    command.position.fromArray(a,19)
    ring.material.emissive.setHex(a[10]+a[11]>.001?0x9b291c:0x004440)
    draw()
 }
 new ResizeObserver(()=>{
    let w=parent.clientWidth,h=parent.clientHeight
    if(!w||!h)return
    renderer.setSize(w,h,false)
    cam.aspect=w/h;cam.updateProjectionMatrix()
    if(!radius)reset()
    draw()
 }).observe(parent)
 let drag=null
 parent.onpointerdown=e=>{drag=[e.clientX,e.clientY];parent.setPointerCapture(e.pointerId)}
 parent.onpointermove=e=>{
    if(!drag)return
    yaw-=(e.clientX-drag[0])*.007
    pitch=T.MathUtils.clamp(pitch+(e.clientY-drag[1])*.007,-1.45,1.45)
    drag=[e.clientX,e.clientY];draw()
 }
 parent.onlostpointercapture=()=>drag=null
 parent.onwheel=e=>{e.preventDefault();radius=T.MathUtils.clamp(radius*Math.exp(.001*e.deltaY),.35,3);draw()}
 reset()
 return {update,reset}
}
