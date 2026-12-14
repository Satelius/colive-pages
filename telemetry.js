import {imagePath} from './source.js'
import {prepareView,updateView} from './panda.js'
const $=id=>document.getElementById(id)
const fmt=(n,p=3)=>Number(n).toFixed(p)
const xyz=pos=>Array.from(pos,v=>fmt(v*1000,1)).join(' / ')
const flag=v=>v===true||v==='True'
const eventLabel={private:'私有',public:'公开',judge:'裁判',controller:'控制',motion:'动作'}
const names={JERK:'开始抽动',SETTLED:'抽动结束',HOLD:'暂停推进',ADVANCE:'解除暂停',REPORT:'机器人报完',pause:'暂停',continue:'继续',finished:'穿好',PAUSE:'暂停信号',RESUME:'恢复信号',complete:'完成',incomplete:'未完成',CONTACT_RETRACT:'接触撤回'}
const panels=['裁判结果','机器人状态与动作','人体姿态与接触','意图与事件','模型与策略']
const oldPolicies={axial:'轴向推进',guard:'条件暂停',wait:'原地等待',track:'持续跟随'}
let contacts,previous,redraw,updatePause
function block(i,body){
 return '<details open><summary>'+panels[i]+'</summary>'+body+'</details>'
}
function pairs(data){
 return '<dl>'+Object.entries(data).map(([k,v])=>'<dt>'+k+'</dt><dd>'+v+'</dd>').join('')+'</dl>'
}
function eventsOf(r,trace){
 if(r.events)return r.events
 return [[25,'扰动'],[22,'放手'],[26,'人判定穿好'],[23,'机器人报完']].flatMap(([i,label])=>{
  const hit=trace.find(a=>a[i])
  return hit?[[hit[0],i===26?'private':'motion',label]]:[]
 }).sort((a,b)=>a[0]-b[0])
}
function reason(r){
 if(r.success==null)return '等待结算'
 if(r.invalid)return r.reason
 if(flag(r.success))return '通过 · 穿入后放手并保持在位，'+fmt(r.completion_s)+' s'
 return '未通过 · '+(r.reason||(flag(r.reached)?'到达后未满足放手及稳定条件':'超时前未达到稳定穿入条件'))
}
function showPause(r,trace,seek){
 const start=r.events.find(e=>e[2]==='PAUSE')[0]
 const resume=r.events.find(e=>e[2]==='RESUME')[0]
 const first=Math.round(start/r.dt),last=Math.round(resume/r.dt)-1
 const x0=trace[first][7]
 const mm=(row,k)=>(row[k]-x0)*1000
 const window=trace.slice(first,last+1)
 const bound=Math.max(25,...window.map(row=>Math.max(mm(row,7),mm(row,19))))
 const screenX=i=>260*i/(last-first)
 const path=k=>window.map((row,i)=>fmt(screenX(i),1)+','+fmt(37-32*mm(row,k)/bound,2)).join(' ')
 const chart=$('pausePlot')
 chart.innerHTML='<path d="M0 37H260" stroke="#b7ced0"/><polyline points="'+path(19)+'" stroke="#b45b21" stroke-dasharray="4 3"/><polyline points="'+path(7)+'" stroke="#127873"/><path id="pauseCursor" stroke="#304c60" d="M0 1V44"/>'
 chart.onclick=e=>seek(first+Math.round((last-first)*(e.clientX-chart.getBoundingClientRect().left)/chart.clientWidth))
 $('pauseStart').onclick=()=>seek(first)
 $('pauseEnd').onclick=()=>seek(last)
 $('pauseStart').textContent=fmt(start)+' s'
 $('pauseEnd').textContent=fmt(trace[last][0])+' s'
 return frame=>{
   const i=Math.max(first,Math.min(last,frame))
   $('pauseCursor').setAttribute('transform','translate('+screenX(i-first)+' 0)')
   const measured=fmt(mm(trace[i],7),1),target=fmt(mm(trace[i],19),1)
   $('pauseReadout').textContent=fmt(trace[i][0])+' s · 实测 '+measured+' / 目标 '+target+' mm'
 }
}
function drawAction(r,aux,trace){
 const rows=aux?aux.actions:trace.map(a=>a.slice(19,22))
 const col=+$('axis').value, vals=rows.map(a=>a[col]), low=Math.min(...vals),high=Math.max(...vals)
 const path=vals.map((v,i)=>fmt(260*i/(vals.length-1),2)+','+fmt(39-34*(v-low)/(high-low||1),2)).join(' ')
 $('trend').innerHTML='<polyline fill="none" stroke="#138777" stroke-width="1.6" points="'+path+'"/><path id="cursor" stroke="#ca6129" d="M0 0V44"/>'
 $('range').textContent=fmt(low)+' 至 '+fmt(high)+' · '+(aux?(col>=7?(r.engine==='isaac'?'m':'指令值'):'rad'):'m')
}
function bindActions(r,aux,trace,seek){
 const axes=aux?r.engine==='isaac'?r.joints:[...r.joints.slice(0,7),'gripper']:['X','Y','Z']
 $('axis').innerHTML=axes.map((k,i)=>'<option value="'+i+'">'+k+'</option>').join('')
 $('axis').selectedIndex=aux?1:0
 $('axis').onchange=()=>{drawAction(r,aux,trace);redraw?.()}
 drawAction(r,aux,trace)
 $('trend').onclick=e=>seek(Math.round((e.clientX-$('trend').getBoundingClientRect().left)/$('trend').clientWidth*(trace.length-1)))
}
export function prepare(r,aux,trace,seek,moduleReadouts){
 const v=r.batch==='panda', live=r.id==='incoming'
 previous=-1
 $('vision').hidden=!v
 if(v)prepareView(live)
 $('space').hidden=v
 document.querySelector('.scope .left').textContent='左手'
 document.querySelector('.scope .left').hidden=v
 document.querySelector('.scope b').textContent=v?'右臂刚性接触力':'袖口接触力'
 document.querySelector('.scope .wrist').textContent=v?'法向力总和':'右臂'


 $('camFoot').textContent=live?'实时预览 · 归档后可看完整 RGB-D 与三维轨迹':r.engine==='isaac'?'PhysX 位姿与袖片 50 Hz  ·  EGL 固定相机 5 Hz  ·  拖动旋转，滚轮缩放':'MuJoCo 位姿 50 Hz  ·  EGL 固定相机 5 Hz  ·  刚性袖口'
 contacts=new Map()
 for(const hit of aux?.contacts||[]){
  if(!contacts.has(hit[0]))contacts.set(hit[0],[])
  contacts.get(hit[0]).push(hit)
 }
 const native=r.engine==='isaac'
 const report=r.events?.find(e=>e[2]==='REPORT')
 const mistake=native&&flag(r.false_declaration)&&report?'<button id="falseReport" class="fail">机器人在 '+fmt(report[0])+' s 误报完成 ↗</button>':''
 const note=native?'<p>仅统计右臂刚性接触，未测布料接触力。</p>':''
 const pause=r.pause_drift_mm==null?'':'<div id="pauseTest"><strong>暂停后最大前移　'+fmt(r.pause_drift_mm,1)+' mm</strong><small id="pauseReadout"></small><svg id="pausePlot" viewBox="0 0 260 46" preserveAspectRatio="none" aria-label="暂停期间袖口前移与目标位移"></svg><div><button id="pauseStart"></button><span>实测　<i>目标</i></span><button id="pauseEnd"></button></div></div>'
 const result=block(0,'<p class="'+(flag(r.success)?'pass':'fail')+'">'+reason(r)+'</p>'+mistake+'<div id="contactSummary"></div>'+pause+note)
 const events=eventsOf(r,trace)
 const links=events.map(([t,kind,val])=>'<button data-t="'+t+'">'+fmt(t)+' s　'+eventLabel[kind]+' · '+(names[val]||val)+'</button>').join('')
 const timeline=block(3,'<p id="intent"></p><div id="events">'+links+'</div>')
 const config=v&&live?['HumanCLAW · 脚本',native?'Panda IK · PhysX':'Panda IK · MuJoCo','模型详情归档后显示']:v?['人类 · '+r.human,r.harness.human,'机器人 · '+r.model,r.harness.robot,r.case==='pause'?(r.policy==='physx_hold'?'暂停时锁定袖口实测 X':'暂停时保持原目标 X'):'',r.sim,r.harness.cloth,native?(r.support?'夹具固定袖口和上缘':'夹具仅固定袖口'):'固定袖片',r.harness.camera,'无学习权重','脚本 SHA-256 · '+r.script_sha.slice(0,12)]:['MuJoCo v0 · 简化手臂','人类脚本 · '+r.case,'袖口位置控制 · '+oldPolicies[r.policy],'无学习权重','旧档未记录代码哈希']
 const models=block(4,'<p>'+config.filter(Boolean).join('<br>')+'</p>')
 const action=block(1,'<div id="robot"></div>'+(live?'':'<label>动作序列 <select id="axis"></select></label><svg id="trend" viewBox="0 0 260 44" preserveAspectRatio="none"></svg><small id="range"></small>'))
 const first=aux?.contacts[0]
 const seekHit=first?'<button data-contact="'+first[0]+'">首个刚性接触 · '+fmt(first[0]*r.dt)+' s</button>':''
 const human=block(2,(aux?'<select id="bone" aria-label="人体部位"></select>':'')+'<div id="pose"></div><div id="contact"></div>'+seekHit)
 const jumps=['裁判','动作','人体','意图','策略'].map((name,i)=>'<button data-panel="'+i+'">'+name+'</button>').join('')
 $('modules').innerHTML='<div id="jump">'+jumps+'</div><section id="signals">'+result+action+human+timeline+models+'</section>'+(v?'':moduleReadouts)
 $('jump').onclick=e=>{
  const panel=$('signals').querySelectorAll('details')[e.target.dataset.panel]
  if(!panel)return
  panel.open=true
  panel.scrollIntoView({behavior:'smooth',block:'start'})
 }
 if(first)document.querySelector('[data-contact]').onclick=()=>seek(first[0])
 if(mistake)$('falseReport').onclick=()=>seek(Math.round(report[0]/r.dt))
 updatePause=pause?showPause(r,trace,seek):null
 if(!live)bindActions(r,aux,trace,seek)
 $('events').onclick=e=>{if(e.target.dataset.t)seek(Math.round(+e.target.dataset.t/trace[1][0]))}
 if(!aux)return
 $('bone').innerHTML=r.body_names.map((name,i)=>name.startsWith('human_')?'<option value="'+i+'">'+name.slice(6)+'</option>':'').join('')
 $('bone').value=r.body_names.indexOf('human_right_wrist')
 $('bone').onchange=()=>redraw()
}
function jointTable(state,act){
 const rows=state.slice(0,9).map((q,i)=>[i<7?'J'+(i+1):i===7?'L':'R',fmt(q),fmt(state[i+9]),state.length>18?fmt(state[i+18],2):'—',(i<7||act.length===9)?fmt(act[i]):'—'])
 const note=act.length===9?'位置指令 · 臂 rad，夹指 m。未采集驱动力。':'臂 rad、rad/s、N·m　指 m、m/s、N<br>夹爪指令 '+fmt(act[7],0)+' / 255'
 return '<table><tr><th>轴</th><th>位置</th><th>速度</th><th>驱动力</th><th>动作</th></tr>'+rows.map(row=>'<tr><td>'+row.join('</td><td>')+'</td></tr>').join('')+'</table><p>'+note+'</p>'
}
function renderSamples(r,aux,f){
 const sample=Math.floor(f/r.period),camera=Math.floor(f/100)
 if(camera!==previous){
  for(const k of ['rgb','depth'])$(k).src=imagePath(r.id,k+camera+'.png')
  previous=camera
 }
 $('cameraTime').textContent='姿态 '+fmt(aux.steps[sample]*r.dt)+' s　相机 '+fmt(aux.image_steps[camera]*r.dt)+' s'
 const bone=+$('bone').value
 const size=454*3
 updateView({positions:aux.pose[sample],quats:aux.quaternion[sample],
    vertices:aux.vertices?.subarray(sample*size,(sample+1)*size),contacts:contacts.get(f)||[],
    cuff:aux.pose[sample][r.body_names.indexOf('human_right_wrist')]})
 $('pose').innerHTML=pairs({'XYZ / mm':xyz(aux.pose[sample][bone]),'四元数 wxyz':aux.quaternion[sample][bone].map(n=>fmt(n,2)).join(' ')})
 $('robot').innerHTML='<p>状态与指令　'+fmt(aux.steps[sample]*r.dt)+' s · 50 Hz</p>'+jointTable(aux.state[sample],aux.actions[sample])
}
export function display(r,aux,trace,f){
 const a=trace[f],v=r.batch==='panda'
 redraw=()=>display(r,aux,trace,f)
 if(aux)renderSamples(r,aux,f)
 else if(v&&r.preview?.image){
   const p=r.preview
   $('waiting').hidden=true;$('livePhoto').hidden=false
   $('livePhoto').src='data:image/jpeg;base64,'+p.image
   $('cameraTime').textContent='相机 '+fmt(p.image_step*.002)+' s'
   $('robot').innerHTML='<p>状态与指令　'+fmt(p.step*.002)+' s</p>'+jointTable(p.state,p.action)
   $('pose').innerHTML=pairs({'右腕 / mm':xyz(a.slice(1,4)),'左腕 / mm':xyz(a.slice(4,7))})
 }else{
  $('robot').innerHTML=pairs({'袖口 / mm':xyz(a.slice(7,10)),'目标 / mm':xyz(a.slice(19,22))})+'<p>'+(v?'关节状态归档后显示':'未采集 RGB-D 和关节状态')+'</p>'
  $('pose').innerHTML=pairs({'右腕 / mm':xyz(a.slice(1,4)),[v?'左腕 / mm':'左手 / mm']:xyz(a.slice(4,7))})
 }
 if($('cursor'))$('cursor').setAttribute('transform','translate('+260*f/(trace.length-1)+' 0)')
 updatePause?.(f)
 const sensor=pairs({'观测右腕 / mm':xyz(a.slice(13,16)),'袖口实测 / mm':xyz(a.slice(7,10)),'目标 / mm':xyz(a.slice(19,22)),'控制':a[24]?'暂停或撤回':'执行中'})
 if(aux||r.preview?.image)$('robot').insertAdjacentHTML('beforeend',sensor)
 const contact=(contacts.get(f)||[]).map(([,k,body,force,...p])=>'<p>'+k+' · '+body+'　'+fmt(force)+' N<br>'+xyz(p)+' mm</p>').join('')
 $('contact').innerHTML=pairs({'穿入 / mm':fmt(1000*(a[7]-a[1])*(v?1:-1),1),'接触力 / N':fmt(a[10]+a[11]),'数值穿透 / mm':fmt(1000*a[12])})+contact
 $('contactSummary').innerHTML=pairs({'总接触时长':r.contact_s!=null?fmt(r.contact_s)+' s':'—','当前手臂':a[22]?'已放低':'未放低'})
 if(r.engine==='isaac'){
   const covered=aux?aux.covered[Math.floor(f/r.period)]:r.preview?.covered
   const summary={'当前袖片包围前臂':covered==null?'—':covered?'是':'否','截至当前已报完':a[23]?'是':'否'}
   $('contactSummary').insertAdjacentHTML('beforeend',pairs(summary))
 }
 const label=r.preview?.intent||r.events?.findLast(e=>e[1]==='private'&&e[0]<=a[0]+.00001)?.[2]
 $('intent').textContent=v?(label?'私有意图 · '+names[label]+'，策略不可见':'私有标签归档后显示'):'旧档未采集连续意图，仅列已记录的事件。'
}
export function architectureV1(r){
 const native=r.engine==='isaac'
 const map=$('diagram').querySelector('svg').outerHTML.replace('MuJoCo 仿真',native?'Isaac Sim':'MuJoCo 仿真').replace('两手目标','人体姿态').replace('袖口目标','关节指令')
 const rows=[['HumanCLAW','腕部、袖口位置，脚本时钟','55 个部件位姿、公开暂停与恢复','私有意图只用于复盘。人体不受反作用力驱动。'],['Panda IK','带噪右腕、公开暂停、时间、接触力和袖口位置','7 轴位置指令和夹爪，50 Hz','使用仿真测量。RGB-D 不输入策略。'+(r.case==='pause'?(r.policy==='physx_hold'?'暂停时锁定袖口实测 X。':'暂停时保持上次的目标 X。'):'')],[native?'PhysX GPU':'MuJoCo','人体姿态、关节指令','500 Hz 物理量、50 Hz 位姿和状态、5 Hz RGB-D',native?'LeHome 袖片在重力下变形，夹具跟随末端。只测刚性夹具或机器人与右臂的接触。':'刚性环与人体碰撞。截取 LeHome 袖子做外观。'],['裁判',native?'腕部位移、抬放手、撤回和两个截面的袖片覆盖':'相对位移、偏移、放手和撤回记录','结果、原因、峰值和冲量','穿透超过 5 mm 单列异常，阈值仅供数值排错。']]
 $('diagram').innerHTML='<h2>Panda v1 · 单袖穿入</h2><p>'+r.sim+'　/　'+r.id+'　/　世界坐标 Z 向上，长度为米，时间为秒。</p>'+map+'<table><tr><th>模块</th><th>输入</th><th>输出</th><th>边界</th></tr>'+rows.map(row=>'<tr><td>'+row.join('</td><td>')+'</td></tr>').join('')+'</table><h3>原始 NPZ</h3><p>trace 存放位置、接触与控制信号。steps 索引 state、actions、pose、quaternion 和 human_sensor，image_steps 索引 rgb 和 depth。contacts_json 保存逐接触点数据，metadata 保存相机外参、模型和事件。相机深度单位为米。</p><p>'+(native?'sleeve、sleeve_faces 记录每帧布料顶点和三角拓扑，covered 记录包围判据。Isaac Sim 5.1 负责物理，MuJoCo EGL 按同一姿态和顶点生成图像。三维场景以采样位姿重建。':'USD 使用同一回合的位姿回放。力和动作来自 MuJoCo。')+'</p>'
}
