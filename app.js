import {read} from './source.js'
import {loadCloth,prepareG1,displayG1,diagramG1,label,stamps} from './humanoid.js'
import {setup} from './scene.js'
const $=id=>document.getElementById(id)
import {prepare,display,architectureV1} from './telemetry.js'
const cases={pause:'主动暂停',spread:'手指张开',dip:'中途放手',jerk:'突然抽动',scratch:'左手挠痒',tremor:'持续微抖'}
const policies={assist:'协作',brush_stop:'遇布即停',ignore:'忽略暂停',physx_ik:'PhysX IK',physx_hold:'实测锁定',panda_ik:'Panda IK',guard:'条件暂停',track:'持续跟随',axial:'轴向推进',wait:'原地等待'}
const batches={panda:'Panda v1',main:'主实验',finer:'步长复测',live:'新采集'}
const batchName=r=>r.batch==='g1'?label(r):r.engine==='isaac'?'Isaac · '+(r.support?'上缘支撑':'仅袖口'):batches[r.batch]
const truth=x=>x===true||x==='True'
const fixed=(x,n=2)=>Number(x).toFixed(n)
const pad=x=>String(x).padStart(3,'0')
function options(id,data,head){
 $(id).innerHTML=(head?'<option value="">'+head+'</option>':'')+Object.entries(data).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')
}
options('case',cases,'全部情景');options('policy',policies,'全部策略')
let aux=null
const panda=()=>current?.batch==='panda'
const g1=()=>current?.batch==='g1'
const duration=()=>g1()?current.duration:panda()?4:5
let rows=[],channels=[],current,trace=[],frame=0,running=false,playing=false,tab='inspect',scene,peakIndex=0,token=0
try{ scene=setup($('viewport'));$('resetcam').onclick=scene.reset }catch(e){$('viewport').textContent='WebGL 不可用，试试开启硬件加速。'}
function notice(text=''){$('notice').hidden=!text;$('notice').textContent=text}
async function refresh(){
 const r=await (await read('/index')).json()
 rows=r.episodes.reverse();channels=r.columns
 $('total').textContent=rows.length+' 条'
 list()
}
function list(){
 const find=$('query').value.trim().toLowerCase(),flag=$('flag').value
 const items=rows.filter(r=>($('batch').value!=='isaac'||r.engine==='isaac')&&['batch','policy','case'].every(k=>!$(k).value||(k==='batch'&&$('batch').value==='isaac')||(k==='batch'&&r.setup===$(k).value)||r[k]===$(k).value)
 &&(!find||r.id.includes(find)||String(r.seed)===find)
 &&(!flag||({yes:truth(r.success),invalid:r.invalid,no:!r.invalid&&!truth(r.success),touch:r.peak_N>0,left:truth(r.left_contact),false:truth(r.false_low),declared:truth(r.false_declaration)})[flag]))
 $('n').textContent=items.length+' 个回合'
 $('library').innerHTML=items.map(r=>`<button class="item ${current?.id===r.id?'current':''}" data-id="${r.id}" ${running?'disabled':''} title="${r.id}">
 <span><b>${cases[r.case]} · ${policies[r.policy]}</b><em class="${!truth(r.success)||truth(r.left_contact)?'flag':''}">${r.invalid?'异常':!truth(r.success)?['panda','g1'].includes(r.batch)?'失败':'超时':truth(r.left_contact)?'触左手':'完成'}</em></span>
 <span><small>${batchName(r)} · #${pad(r.seed)}</small><small>${fixed(r.peak_N,1)} N</small></span></button>`).join('')||'<p class="muted">无匹配回合，请调整筛选条件。</p>'
}
function clearFilters(){for(const k of ['batch','query','case','policy','flag'])$(k).value='';list()}
$('clear').onclick=clearFilters
for(const k of ['batch','query','case','policy','flag'])$(k).oninput=list
$('library').onclick=e=>{const id=e.target.closest('button')?.dataset.id;if(id&&!running)select(id)}
function pairButton(id,pair,label){
 const button=$(id)
 button.hidden=!pair
 if(!pair)return
 button.textContent=label
 button.title='切换到同情景和种子的对照回合，保留仿真时刻'
 button.onclick=()=>select(pair.id,true,frame)
}
function title(){
 const r=current
 const matched=!running&&r.engine==='isaac'?rows.filter(other=>other.engine==='isaac'&&other.case===r.case&&other.seed===r.seed&&other.script_sha===r.script_sha):[]
 if(r.batch==='g1'){
   const partners=rows.filter(o=>o.id!==r.id&&o.batch==='g1'&&o.case===r.case&&o.seed===r.seed&&o.setup===r.setup)
   const compare=partners.find(o=>o.policy===r.policy&&(o.setup==='side'?o.id.includes('original'):o.grasp!==r.grasp))
   const alternate=partners.find(o=>o.grasp===r.grasp&&o.policy!==r.policy)
   pairButton('pairSwitch',compare,compare?.setup==='side'?'同帧看原尺寸':compare?.grasp==='bundle'?'多收袖料':'少收袖料')
   pairButton('policySwitch',alternate,'同帧看'+policies[alternate?.policy])
   $('episode').textContent=label(r)+' · '+cases[r.case]+'  #'+pad(r.seed)
   $('sub').textContent='G1 双臂  /  MuJoCo + XPBD  /  '+(r.invalid?'仿真异常':r.success?'通过 '+fixed(r.completion_s,2)+' s':r.geometry_ok?'穿入完成，响应失败':'未通过')
   return
 }
 const fixture=matched.find(other=>other.policy===r.policy&&other.support!==r.support)
 const policy=matched.find(other=>other.policy!==r.policy&&other.support===r.support)
 pairButton('pairSwitch',fixture,fixture?.support?'同帧看上缘支撑':'同帧看仅袖口')
 pairButton('policySwitch',policy,policy?.policy==='physx_hold'?'同帧看实测锁定':'同帧看原目标')
 $('episode').textContent=cases[r.case]+' · '+policies[r.policy]+'  #'+pad(r.seed)
 $('sub').textContent=running?'远端采集 · 10 Hz 摘要 · 完整轨迹 500 Hz':batchName(r)+'  /  '+(r.batch==='finer'?'1 ms':'2 ms')+'  /  '+(truth(r.success)?'穿入并放手 '+fixed(r.completion_s,3)+' s':r.invalid?'物理异常 · 不计分':r.reason?.split('，')[0]||'未完成 · 5 s 超时')+'  /  刚性冲量 '+fixed(r.impulse_Ns,3)+' N·s'

}
async function select(id,focus=true,atFrame){
 try{await loadEpisode(id,focus,atFrame)}
 catch(error){notice('无法加载回合 '+id+' · '+error.message)}
}
async function loadEpisode(id,focus,atFrame){
 const seq=++token;pause()
 const r=rows.find(x=>x.id===id)
 if(!r)return
 notice('正在加载回放…')
 const [data,packet]=await Promise.all([
   read('/trace/'+id),
   ['panda','g1'].includes(r.batch)?read('/data/'+id+'/channels.json').then(res=>res.json()):null
 ])
 if(!data.ok){notice('找不到这条轨迹，无法播放。');return}
 const array=new Float32Array(await data.arrayBuffer())
 if(r.batch==='g1')await loadCloth(id,packet)
 if(r.engine==='isaac'){
   const fabric=await read('/data/'+id+'/sleeve.bin')
   if(!fabric.ok)throw Error('缺少布料轨迹')
   packet.vertices=new Float32Array(await fabric.arrayBuffer())
   if(packet.vertices.length!==packet.steps.length*454*3)throw Error('布料顶点数量不匹配')
 }
 if(seq!==token||running)return
 aux=packet;current=r;notice();title();list()
 const stride=r.batch==='live'?34:28
 trace=Array.from({length:array.length/stride},(_,i)=>array.subarray(i*stride,(i+1)*stride))
 document.body.classList.toggle('g1',g1())
 $('gvision').hidden=!g1()
 if(g1())prepareG1(r,aux,trace,move)
 else prepare(r,aux,trace,move,moduleReadouts)
 $('seek').max=trace.length-1;bookmarks()
 frame=focus&&r.peak_N>0?peakIndex:Math.floor(trace.length*(r.engine==='isaac'?.79:.32))
 if(g1())frame=Math.floor(trace.length*.78)
 if(!focus)frame=0
 if(atFrame!=null)frame=Math.min(atFrame,trace.length-1)
 $('modules').scrollTop=0
 show(tab);location.hash=id
 document.querySelector('.item.current')?.scrollIntoView({block:'nearest',inline:'nearest'})
}
function bookmarks(){
 peakIndex=trace.reduce((best,a,i)=>a[10]+a[11]>trace[best][10]+trace[best][11]?i:best,0)
 const points=g1()?stamps(current):panda()?current.events.filter(e=>e[1]==='public'||['finished','JERK','CONTACT_RETRACT','REPORT'].includes(e[2])).map(([t,_,v])=>[({JERK:'抽动',REPORT:'机器人报完',finished:'人判定穿好',complete:'完成',incomplete:'未完成',PAUSE:'暂停',RESUME:'恢复',CONTACT_RETRACT:'撤回'})[v],Math.round(t/current.dt)]):[['扰动',25],['首次放手',22],['人判定穿好',26],['机器人报完',23]].map(([k,i])=>[k,trace.findIndex(a=>a[i]>0)])
 if(panda()&&current.success)points.push(['完成',Math.min(trace.length-1,Math.round(current.completion_s/current.dt))])
 if(peakIndex>0)points.push(['峰值',peakIndex])
 $('marks').innerHTML=points.filter(p=>p[1]>=0).sort((a,b)=>a[1]-b[1]).map(([k,i])=>`<button data-i="${i}">${k} ${fixed(trace[i][0],panda()?3:2)}s</button>`).join('')||'<small>没有动作事件</small>'
 $('peak').textContent=g1()?'刚性峰值 '+fixed(current.peak_N,1)+' N':'峰值 '+fixed(current.peak_N,2)+' N'
}
$('marks').onclick=e=>{if(e.target.dataset.i)move(+e.target.dataset.i)}
function show(name){
 if(!current)return
 pause();tab=name
 for(const n of ['inspect','arch'])$(n).classList.toggle('active',name===n)
 $('diagram').hidden=name!=='arch';$('stage').hidden=name!=='inspect'
 if(name==='arch')architecture()
 if(name==='inspect')render()
}
for(const n of ['inspect','arch'])$(n).onclick=()=>show(n)
function plot(){
 const canvas=$('chart'),w=canvas.clientWidth,h=canvas.clientHeight
 if(!w||!h||!trace.length)return
 const ctx=canvas.getContext('2d'),dpr=devicePixelRatio
 canvas.width=w*dpr;canvas.height=h*dpr;ctx.scale(dpr,dpr)
 const x=t=>30+t/duration()*(w-43), max=Math.max(1,Math.ceil(+current.peak_N||0))
 const y=v=>h-20-(h-31)*v/max
 ctx.font='11px Segoe UI';ctx.fillStyle='#647888';ctx.textAlign='right'
 for(const val of [0,max/2,max]){
   ctx.fillText(g1()?val*100+'%':val,g1()?32:25,y(val)+3);ctx.fillStyle='#e4ebef';ctx.fillRect(30,y(val),w-43,1);ctx.fillStyle='#647888'
 }
 ctx.textAlign='center'
 for(let t=0;t<=duration();t++)ctx.fillText(t+'s',x(t),h-4)
 ctx.fillStyle='#deebf7'
 for(const a of trace)if(a[25])ctx.fillRect(x(a[0]),2,1,4)
 if(g1()){
   for(const [k,color] of [['progress','#16887e'],['p_pause','#c57735']]){
     ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=1.9
     aux[k].forEach((v,i)=>ctx.lineTo(x(aux.steps[i]*current.dt),y(v)))
     ctx.stroke()
   }
 }else for(const [k,color] of panda()?[[10,'#ce6d2b']]:[[10,'#ce6d2b'],[11,'#c64465']]){
   ctx.beginPath();ctx.lineWidth=1.6;ctx.strokeStyle=color
   for(const a of trace)ctx.lineTo(x(a[0]),y(a[k]))
   ctx.stroke()
 }
 ctx.fillStyle='#147e77';ctx.fillRect(x(trace[frame][0]),0,1.5,h-16)
}
$('chart').onclick=e=>{if(!running)move(Math.round((e.offsetX-30)/($('chart').clientWidth-43)*(trace.length-1)))}
new ResizeObserver(plot).observe($('chart'))
function render(){
 const a=trace[frame];if(!a)return
 $('seek').value=frame;$('time').textContent=fixed(a[0],3)+' / '+fixed(duration(),3)+' s'
 $('frame').textContent=running?'采样 '+(frame+1):'帧 '+(frame+1)+' / '+trace.length
 if(g1()){displayG1(current,aux,trace,frame);plot();return}
 if(!panda()){scene?.update(a);readouts(a)}
 display(current,aux,trace,frame)
 plot()
}
function pause(){playing=false;$('play').textContent='▶'}
function move(i){pause();frame=Math.max(0,Math.min(trace.length-1,i));render()}
$('prev').onclick=()=>move(frame-1);$('next').onclick=()=>move(frame+1)
$('seek').oninput=e=>move(+e.target.value)
let last,position,job
$('play').onclick=()=>{
 if(playing)return pause()
 if(frame===trace.length-1)move(0)
 playing=true;$('play').textContent='Ⅱ';last=performance.now();position=frame
 function tick(now){
  if(!playing)return
  position+=(now-last)*parseFloat($('rate').value)*trace.length/(1000*duration());last=now
  frame=Math.min(trace.length-1,Math.floor(position));render()
  if(frame===trace.length-1)pause()
  else job=requestAnimationFrame(tick)
 }
 cancelAnimationFrame(job);job=requestAnimationFrame(tick)
}
document.addEventListener('keydown',e=>{
 if(running||tab!=='inspect'||/INPUT|SELECT|BUTTON/.test(e.target.tagName))return
 const id={Space:'play',ArrowLeft:'prev',ArrowRight:'next'}[e.code]
 if(id){e.preventDefault();$(id).click()}
})

const parts=[
 ['人类行为',['右腕位置','袖口位置','右腕目标','左手目标','扰动 / 穿好'],'人体目标由脚本给出。旧回合未记录目标，意愿标签不提供给机器人。'],
 ['机器人策略',['观测右腕','观测左手','袖口位置','输出目标','放手 / 报完'],'每 10 ms 更新。手部位置加噪，袖口位置来自模拟末端。'],
 ['MuJoCo 仿真',['右臂接触','左手接触','左手碰右臂','数值穿透','穿入深度'],'力为各接触点的法向力之和，模型没有布料。'],
 ['独立裁判',['首次稳定','首次报完','完成时间','放手会误报','接触时长'],'整回合离线判分。要求指尖从环内穿过、腕部通过并稳定保持、放手后仍在位。']
]
const moduleReadouts='<div><b>模块读数</b><small id="mode"></small></div>'+parts.map(([name,fields,desc],j)=>`<details open><summary>${name}<span id="state${j}"></span></summary><dl>${fields.map((field,i)=>`<dt>${field}</dt><dd id="v${j}${i}"></dd>`).join('')}</dl><p>${desc}</p></details>`).join('')
function readouts(a){
 const xyz=i=>a.length<i+3?'未采集':Array.from(a.slice(i,i+3),v=>fixed(v*1000,0)).join('  /  ')
 const yn=b=>b?'是':'否',sec=v=>v!=null&&v!==''?fixed(v,3)+' s':'—'
 const r=current
 const lines=[
  [a[26]?'已穿好':a[25]?'扰动中':'配合中',xyz(1),xyz(7),xyz(28),xyz(31),yn(a[25])+' / '+yn(a[26])],
  [a[23]?'已报完':r.policy==='wait'?'等待':a[24]?'暂停推进':'控制中',xyz(13),xyz(16),xyz(7),xyz(19),yn(a[22])+' / '+yn(a[23])],
  [a[10]+a[11]>.00001?'袖口接触':'无袖口接触',...[10,11,27].map(i=>fixed(a[i],3)+' N'),fixed(1000*a[12],3)+' mm',fixed(1000*(a[1]-a[7]),1)+' mm'],
  r.success==null?['等待结算','—','—','—','—','—']:[truth(r.success)?'几何完成':'未完成',sec(r.first_ready_s),sec(r.first_report_s),sec(r.completion_s),yn(truth(r.false_low)),sec(r.contact_s)]
 ]
 $('mode').textContent=(running?'远端预览':'历史帧')+' · XYZ / mm'
 lines.forEach(([state,...values],j)=>{
  $('state'+j).textContent=state
  values.forEach((value,i)=>$('v'+j+i).textContent=value)
 })
}
function architecture(){
 if(g1())return diagramG1(current)
 const defs=[
  ['人类行为','100 Hz','看到自己的右腕和环的位置，依据伸手能力与扰动脚本决策。','右腕、左手目标 XYZ。左手用球体简化。','人的目标只在新采集中保存。人是否认为穿好是私有记录。'],
  ['机器人策略','100 Hz','两手加噪位置、环位置、时间及自身状态。','环目标 XYZ，放手判断、完成判断与暂缓推进标志。','不读取人的扰动类别、穿好标志、裁判结果。当前策略未读力。'],
  ['MuJoCo','500 / 1000 Hz','三组平移目标、上一帧位置和速度。','更新物理状态，输出三组位置、三组接触力和穿透量。','仅此模块写物理状态。速度与逐接触点力未存档。'],
  ['独立裁判','回合结束','完整位置、接触记录和机器人报告。','完成状态、时刻、峰值、冲量、误报和证据。','不修改动作或向策略提供标签。未标定人体安全阈值。']
 ]
 const groups=[['时间 / s',0,1],['场景位置 / m',1,10],['接触力 / N 与穿透 / m',10,13],['加噪手部观测 / m',13,19],['末端目标 / m',19,22],['判断与私有事件',22,27],['两手接触 / N',27,28]]
 $('diagram').innerHTML=`<h2>单袖实验的数据流</h2><p>人和机器人各自提出动作，仿真推进世界，裁判在回合结束后读轨迹。网页读取观测和真值，机器人只获得下表声明的输入。</p>
 <svg class="map" viewBox="0 0 820 218" xmlns="http://www.w3.org/2000/svg">
 <defs><marker id="arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto-start-reverse"><path d="M0 0L7 3.5L0 7Z" fill="#85cbcc"/></marker></defs>
 <g stroke="#85cbcc" stroke-width="1.5" fill="none" marker-end="url(#arrow)"><path d="M190 45H365V77"/><path d="M190 175H365V141"/><path d="M406 77V18H100V29"/><path d="M406 141V204H100V191"/><path d="M489 109H640"/></g>
 <g fill="#294967" stroke="#75a6bf"><rect x="18" y="29" width="172" height="52" rx="8"/><rect x="18" y="139" width="172" height="52" rx="8"/><rect x="307" y="77" width="182" height="64" rx="9"/><rect x="640" y="80" width="160" height="58" rx="8"/></g>
 <g fill="white" font-size="17" text-anchor="middle"><text x="104" y="61">人类行为</text><text x="104" y="171">机器人策略</text><text x="398" y="115">MuJoCo 仿真</text><text x="720" y="115">独立裁判</text></g>
 <g font-size="13" fill="#b5e8e4" text-anchor="middle"><text x="250" y="36">自身感知</text><text x="251" y="63">两手目标</text><text x="251" y="165">袖口目标</text><text x="251" y="195">加噪观测</text><text x="565" y="100">物理轨迹</text><text x="565" y="129">控制与事件</text></g></svg>
 <table><thead><tr><th>模块</th><th>输入</th><th>输出</th><th>边界</th></tr></thead><tbody>${defs.map(([m,h,...rest])=>'<tr><td><b>'+m+'</b><br>'+h+'</td>'+rest.map(t=>'<td>'+t+'</td>').join('')+'</tr>').join('')}</tbody></table>
 <h3>当前回合字段 · ${current.id}</h3><table>${groups.map(([name,lo,hi])=>'<tr><td>'+name+'</td><td><code>'+channels.slice(lo,hi).join(', ')+'</code></td></tr>').join('')}<tr><td>人类控制目标 / m</td><td>${current.batch==='live'?'human_command / right_xyz, left_xyz':'本批次未采集。实时采集会额外记录 6 维目标。'}</td></tr></table>
 <p>表中坐标使用仿真世界坐标，X 沿手臂朝指尖，Z 向上。三维画面用几何体重建。没有相机帧、音频、真实衣料或全身关节数据。蓝色时间段表示脚本扰动，曲线仅绘制环与双手的接触。</p>`
 if(panda())architectureV1(current)
}
window.addEventListener('hashchange',()=>{
 const key=location.hash.slice(1)
 if(!running&&current?.id!==key&&rows.some(r=>r.id===key)){
   clearFilters()
   select(key)
 }
})
try{
 await refresh()
 const key=location.hash.slice(1)
 await select(rows.find(r=>r.id===key)?.id||rows.find(r=>r.id==='g1_side_original_17')?.id||rows.find(r=>r.id==='panda_isaac_pause_5')?.id||(rows.find(r=>r.id==='panda_pause_5')?.id||'main_dip_005_track'))
}catch(e){notice('加载失败 · '+e.message)}
