import * as T from './three/three.module.js'

const $=id=>document.getElementById(id)
const bench='./viewer.html'
$('back').href=$('home').href=bench
const sources={
 human:'https://github.com/Human-CLAW/HumanCLAW',
 size:'https://smpl-x.is.tue.mpg.de/',
 license:'https://smpl-x.is.tue.mpg.de/modellicense.html',
 care:'https://github.com/rirolab/PhyRC_2027_Challenge',
 gym:'https://arxiv.org/abs/1910.04700',
 shirt:'https://github.com/lehome-official/lehome',
 robot:'https://github.com/real2worlds2real/real2worlds2real/blob/main/real2sim/assets/robots/README.md',
 physics:'https://docs.isaacsim.omniverse.nvidia.com/5.1.0/physics/physics_resources.html'
}
const categories={
 human:{name:'人体',title:'能定位到哪根手指碰到了袖口？',hint:'两套人体的骨架都有 55 个部件。切换「张开 / 收拢」看手宽变化。橙色标出小指。',keys:['split','merged','smpl','dummy'],modes:['右手','全身','线框'],rows:['表示方式','能记录什么','主要限制','接入工作']},
 cloth:{name:'衣物',title:'人放下手，袖片就一定套好了吗？',hint:'两侧取自种子 5 的同一时刻。切换半透明视图，查看前臂与衣料的位置。',keys:['support','rim','shirt'],modes:['袖片','半透明','线框'],rows:['输入资产','支撑方式','判分依据','主要限制']},
 robot:{name:'机器人',title:'要验证穿入动作，还是双手撑衣？',hint:'比较 Real2Worlds2Real 的三套机器人。先看手和底座，再看现有控制器能否复用。',keys:['panda','vega','g1'],modes:['适合窗口','同一比例','线框'],rows:['机构','动作接口','能验证什么','接入工作']}
}
const status=['已跑回合','已读资产','调研候选']
const base='real2worlds2real/real2sim/assets/robots/'
const top='lehome/Assets/objects/Thin-Shells/garment/Tops/Collar_Lsleeve_FrontClose/TCLC_002/TCLC_002_obj.usd'
const options={
 split:{name:'HumanCLAW 分指',short:'分指人体',state:0,tag:'右手 16 个网格',source:'human',path:'HumanCLAW/resources/agent/neutral_beta0_finger_separated/neutral_beta0.urdf',lead:'能把接触定位到小指末节，适合研究卡指。',facts:['55 个部件，55 个碰撞网格','手掌与 15 个指节分开，可记录部位、接触时刻和刚性法向力。','现有运动由脚本指定，手碰到阻力也不会被推开。','已接入 Isaac。当前只为右前臂和手等部位启用碰撞。']},
 merged:{name:'HumanCLAW 合并手',short:'合并手人体',state:1,tag:'右手 1 个网格',source:'human',path:'HumanCLAW/resources/agent/neutral_beta0_handmerged/neutral_beta0_handmerged.urdf',lead:'可以观察伸手和放手，接触只能归到整只手。',facts:['55 个部件，25 个碰撞网格','整手共用一个腕部网格，指间空隙在几何上被填平。','没有独立指节碰撞体，无法直接标注是哪一节手指受阻。','需处理 30 个无独立网格的指节，并按同一姿态重新验证接触。']},
 smpl:{name:'SMPL-X 参数人体',short:'SMPL-X',state:2,tag:'参数示意 · 未载入网格',source:'size',path:'尚未下载模型参数',lead:'适合改变体型和手形，需另建可碰撞的人体。',facts:['参数化身体、手和面部网格','可按形状和姿势生成顶点，做不同体型的尺寸对照。','模型本身不提供受力反应，当前没有对应的 Isaac 轨迹。','核对模型许可、获取参数、映射骨架并验证不同体型的碰撞。']},
 dummy:{name:'PhyRC 人台',short:'PhyRC 人台',state:2,tag:'任务示意 · 未载入网格',source:'care',path:'参考 PhyRC 2027，未导入人台资产',lead:'适合作为固定目标，单独检查机器人能否穿衣。',facts:['双 Stretch 4 穿 T 恤任务中的人台','可参考服装相对目标人体的最终状态。','人台无法复现主动暂停、抽动和因阻力退让。','上游使用 Isaac Sim 6.0.1。迁移至本项目 5.1 前需验证资产与物理接口。']},
 support:{name:'袖口和上缘支撑',short:'袖口和上缘',state:0,tag:'3.460 s · 包围前臂',source:'shirt',path:top,lead:'两个截面都包住前臂。种子 5 在 3.532 s 通过。',facts:['TCLC_002 右袖片，454 点、854 面','夹具固定袖口附近 23 点，额外固定上缘 8 点。','种子 5 有 70 / 200 帧满足双截面包围，末段持续满足。','夹具预先撑开袖口，没有检验机器人能否自己抓衣。']},
 rim:{name:'仅袖口支撑',short:'仅固定袖口',state:0,tag:'3.460 s · 未包围',source:'shirt',path:top,lead:'机器人已报完，袖片却未包住前臂。适合做失败对照。',facts:['与上缘支撑使用相同的右袖片','仅固定袖口附近 23 点，允许后方衣料下垂。','种子 5 的 200 帧均未满足双截面包围。','结果来自这件袖片和当前材料参数，不能推到所有上衣。']},
 shirt:{name:'TCLC_002 整衣',short:'LeHome 整衣',state:1,tag:'闭合前襟 · 28,726 面',source:'shirt',path:top,lead:'保留整件长袖上衣。前襟未贯通，不能左右摊开。',facts:['LeHome 长袖上衣，14,746 点、28,726 面','原始 USD 几何。尚未为整衣设置抓点或约束。','需增加衣身、另一只袖子和躯干之间的判据。','材料、自碰撞、初始摆放和抓取均待验证。当前仅显示原始几何。']},
 panda:{name:'Franka Panda',short:'Panda',state:0,tag:'单臂 · 平行夹爪',source:'robot',path:base+'arms/franka_panda/mjcf_menagerie/panda.xml',lead:'能直接复现暂停、卡指和撤回，袖口由辅助夹具撑开。',facts:['固定单臂，7 个转轴、2 个夹指移动轴','Isaac 使用 50 Hz 位置目标，物理 500 Hz。','适合分离观察腕部跟随、局部穿入和暂停后前移。','已接入。单臂方案不能单独验证双手协同撑衣。']},
 vega:{name:'Vega 1P + Sharpa',short:'Vega 1P',state:1,tag:'双臂 · 轮子已固定',source:'robot',path:base+'assemblies/vega_1p_sharpa/vega_1p_sharpa.usd',lead:'可研究双手分持衣物。当前组合模型的轮子已固定。',facts:['双臂、双 Sharpa 手，USD 组合模型','文件包含 PhysX 驱动，尚未接入本任务控制器。','适合测试双手分工，不能用这个固定轮版本评估导航。','需保留配置层，定义双臂关节映射、指尖抓点和释放动作。']},
 g1:{name:'Unitree G1 带手版',short:'G1 带手版',state:1,tag:'双足 · 带手 URDF',source:'robot',path:base+'humanoids/unitree_g1/g1_29dof_with_hand_rev_1_0.urdf',lead:'适合把平衡与触达一起研究，当前没有双足控制器。',facts:['双足双臂。每手含拇指、食指、中指，共 43 个全身转动关节。','29 个身体关节加 14 个手部关节，需另做驱动映射。','可研究站姿、触达与穿衣动作的耦合。','需先验证平衡和足地接触，再区分摔倒与穿衣失败。']}
}
const goals={
 finger:['先选分指人体，保持袖口撑开。这样可以分清是哪个指节碰到环，还是衣料本身下垂。','split','support','panda','script'],
 wrap:['先用仅袖口支撑制造误报，再换成上缘支撑。固定种子和策略，检查两个截面是否都包住前臂。','split','rim','panda','script'],
 size:['用 SMPL-X 改变体型，并保持服装原始尺寸。若每次都把袖口调成固定半径，尺寸差异会被掩盖。','smpl','shirt','panda','script'],
 dual:['优先看 Vega 组合模型和整衣。先固定人体姿态，检查两手能否稳定撑开入口，再引入人体动作。','split','shirt','vega','script'],
 force:['保留分指人体和现有夹具，先让肘腕能受力退让。只换人体外形无法验证人会不会被推开。','split','support','panda','passive']
}
const tabs=Object.keys(categories)
const version='colive.assetChoice.1'
const selectedG1=new URLSearchParams(location.search).get('plan')==='g1'
const storageKey=selectedG1?version+'.g1':version
const defaults=()=>({goal:'finger',human:'',cloth:'',robot:'',behavior:'script',memo:''})
function readPlan(data){
 const result=defaults()
 if(!data||typeof data!=='object'||typeof data.goal!=='string'||!Object.hasOwn(goals,data.goal)||!['script','passive','learn'].includes(data.behavior))throw Error('方案格式不符')
 for(const key of tabs){
   if(data[key]!==''&&!categories[key].keys.includes(data[key]))throw Error('无法识别选项')
   result[key]=data[key]
 }
 return {...result,goal:data.goal,behavior:data.behavior,memo:String(data.memo||'').slice(0,1800)}
}
let plan=selectedG1?{...defaults(),human:'split',robot:'g1',cloth:'shirt',memo:'衣服选衬衣吧，方便展开'}:defaults()
try{const saved=localStorage.getItem(storageKey);if(saved)plan=readPlan(JSON.parse(saved))}catch{}
if(selectedG1){
 $('g1Plan').href='selection.html'
 $('g1Plan').textContent='返回原选型草稿 ↗'
}
let tab='human',mode=0
const pairs={human:['split','merged'],cloth:['support','rim'],robot:['panda','vega']}
const current=()=>pairs[tab]
const item=key=>options[plan[key]]?.name||'待选择'
const href=(url,name)=>'<a href="'+url+'">'+name+' ↗</a>'
const replay=(key,label)=>href(bench+'#panda_isaac_'+key,label)
function statusText(o){
 return '<small class="status '+['','pending','ref'][o.state]+'">'+status[o.state]+'</small>'
}
function review(){
 const {human,cloth,robot,goal,behavior}=plan
 const missing=tabs.filter(k=>!plan[k]).map(k=>categories[k].name)
 const issues=[]
 if(missing.length)issues.push('还需选择'+missing.join('、')+'。')
 if(human==='merged')issues.push('手部碰撞合并到腕部，不能直接定位小指末节。')
 if(human==='smpl')issues.push('先核对 SMPL-X 许可，并为新体型建立碰撞网格。')
 if(human==='dummy')issues.push('人台不主动响应，不能复用抬手、放低和意图指标。')
 if(robot==='vega')issues.push('双臂与手指需要新控制器，底座当前固定。')
 if(robot==='g1')issues.push('需新建带手版控制器并验证站立平衡。')
 if(cloth==='shirt')issues.push('TCLC_002 前襟没有贯通到下摆。可测试穿袖，不能直接从正面摊开。','整衣需验证抓取、自碰撞和衣身覆盖。')
 if(goal==='finger'&&cloth==='shirt')issues.push('卡指待测。分别记录手指停滞、袖口相对位移和松开后的恢复，避免把主动暂停算成卡住。')
 if(cloth==='rim')issues.push('仅袖口支撑的两组已测对照均出现误报。')
 if(behavior==='passive')issues.push('需给肘腕增加受力响应，当前只支持脚本驱动。')
 if(behavior==='learn')issues.push('尚未接入学习策略，需单独定义人能看到的信号。')
 if(goal==='dual'&&robot==='panda')issues.push('单台 Panda 无法执行双手分持。')
 if(goal==='dual'&&cloth&&cloth!=='shirt')issues.push('预撑袖片跳过了整衣抓取与撑开。')
 if(goal==='size'&&human&&human!=='smpl')issues.push('选中的人体没有已配置的体型变化。')
 if(goal==='force'&&behavior!=='passive')issues.push('当前选择无法检验受力后的被动退让。')
 if(goal==='finger'&&human==='dummy')issues.push('尚未验证人台的独立指节碰撞。')
 const ready=human==='split'&&['support','rim'].includes(cloth)&&robot==='panda'&&behavior==='script'
 const title=missing.length?'方案未选齐':ready?'已有该组合的回放':'组合尚未验证'
 return {title,ready,issues}
}
function updatePlan(save=true){
 $('goal').value=plan.goal
 $('behavior').value=plan.behavior
 $('memo').value=plan.memo
 $('count').textContent=tabs.filter(k=>plan[k]).length+' / 3'
 const [advice,...rec]=goals[plan.goal]
 const fingerG1=plan.goal==='finger'&&plan.human==='split'&&plan.cloth==='shirt'&&plan.robot==='g1'
 $('advice').innerHTML=fingerG1?'先固定 G1 骨盆，保留整衣和双手。对照张手与收拢，检查卡指。站立平衡另测，避免把失稳算成穿衣失败。<br><b>暂定实验设计，尚未运行。</b>':advice+'<br><button id="suggest">采用这组建议</button>'
 if($('suggest'))$('suggest').onclick=()=>fill(rec)
 $('basket').innerHTML=tabs.map(k=>'<div class="slot"><small>'+categories[k].name+'</small><button data-open="'+k+'">'+item(k)+'</button><button data-edit="'+k+'">'+(plan[k]?'更换':'去选')+'</button></div>').join('')
 const {title,ready,issues}=review()
 $('check').innerHTML='<strong class="'+(ready?'ok':'')+'">'+title+'</strong>'+(issues.length?'<ul>'+issues.map(s=>'<li>'+s+'</li>').join('')+'</ul>':'')+(ready?replay(plan.cloth==='rim'?'rim_5':'pause_5','查看对应回放'):'')
 document.querySelectorAll('[data-pick]').forEach(b=>{
  const picked=plan[tab]===b.dataset.pick
  b.setAttribute('aria-pressed',picked)
  b.textContent=picked?'已选 · 移出':'选入方案'
 })
 savePlan(save)
}
function savePlan(save=true){
 $('storage').textContent='仅保存在此浏览器，不更改仿真配置。'
 try{if(save)localStorage.setItem(storageKey,JSON.stringify(plan))}
 catch{$('storage').textContent='缓存不可用。请导出 JSON 保存方案。'}
}
function fill([human,cloth,robot,behavior]){
 Object.assign(plan,{human,cloth,robot,behavior})
 for(const k of tabs)if(plan[k]&&!pairs[k].includes(plan[k]))pairs[k][0]=plan[k]
 renderTab()
 updatePlan()
}
$('baseline').onclick=()=>fill(['split','support','panda','script'])
$('goal').onchange=e=>{plan.goal=e.target.value;updatePlan()}
$('behavior').onchange=e=>{plan.behavior=e.target.value;updatePlan()}
$('memo').oninput=e=>{plan.memo=e.target.value;savePlan()}
$('jump').onclick=()=>$('plan').scrollIntoView({block:'start'})
$('basket').onclick=e=>{
 const k=e.target.dataset.open||e.target.dataset.edit
 if(!k)return
 if(plan[k]&&!pairs[k].includes(plan[k]))pairs[k][0]=plan[k]
 switchTab(k)
}
function summary(){
 const {title,issues}=review()
 const names=tabs.map(k=>'- '+categories[k].name+'　'+item(k)+(plan[k]?'（'+status[options[plan[k]].state]+'）':''))
 const refs=[...new Set(tabs.filter(k=>plan[k]).map(k=>sources[options[plan[k]].source]))]
 if(plan.human==='smpl')refs.push(sources.license)
 const basis=tabs.filter(k=>plan[k]).flatMap(k=>{
   const o=options[plan[k]]
   return ['- '+o.name+'　'+o.lead,'  - '+o.facts.at(-1)]
 })
 const files=tabs.filter(k=>plan[k]).map(k=>options[plan[k]].path)
 return ['# CoLive 单袖穿衣选型','', '目标　'+$('goal').selectedOptions[0].textContent,'',...names,'- 人的响应　'+$('behavior').selectedOptions[0].textContent,'','## '+title,...issues.map(s=>'- '+s),'','## 选择理由',plan.memo||'暂未填写','','## 对比依据',...basis,'','## 资产与来源',...files,...refs,'','仅为选型记录。现有回合只记录刚性接触力，未测衣料接触力。'].join('\n')
}
$('export').onclick=()=>{$('summary').textContent=summary();$('save').showModal()}
$('done').onclick=()=>$('save').close()
function download(ext,text){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([text],{type:ext==='json'?'application/json':'text/markdown;charset=utf-8'}))
 a.download='CoLive-'+plan.goal+'.'+ext
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
$('md').onclick=()=>download('md',summary())
$('json').onclick=()=>download('json',JSON.stringify({schema:version,plan,report:summary()},null,2))
$('import').onclick=()=>$('file').click()
$('file').onchange=async e=>{
 const file=e.target.files[0]
 if(!file)return
 try{
  if(file.size>100000)throw Error()
  const data=JSON.parse(await file.text())
  if(data.schema!==version)throw Error()
  plan=readPlan(data.plan)
  fill([plan.human,plan.cloth,plan.robot,plan.behavior])
  $('storage').textContent='已在本页载入选型记录。'
 }catch{$('storage').textContent='导入失败，请选择本页导出的 JSON 文件。'}
 e.target.value=''
}

function switchTab(next){
 if(!tabs.includes(next))return
 tab=next;mode=0
 history.replaceState(null,'','#'+tab)
 renderTab()
 window.scrollTo({top:0})
}
$('tabs').onclick=e=>switchTab(e.target.dataset.tab)
$('catalog').onclick=()=>{
 $('choices').innerHTML=tabs.map(k=>'<h3>'+categories[k].name+'</h3>'+categories[k].keys.map(key=>{
  const o=options[key]
  return '<button data-option="'+key+'" data-group="'+k+'">'+o.name+statusText(o)+'<em>'+o.lead+'</em></button>'
 }).join('')).join('')
 $('all').showModal()
}
$('close').onclick=()=>$('all').close()
$('choices').onclick=e=>{
 const button=e.target.closest('button')
 if(!button)return
 const {group,option}=button.dataset
 const sides=pairs[group]
 if(sides[0]===option)sides.reverse()
 else sides[1]=option
 $('all').close()
 switchTab(group)
}
$('names').onchange=e=>{
 const side=Number(e.target.dataset.side)
 if(current()[1-side]===e.target.value)current().reverse()
 else current()[side]=e.target.value
 renderTab()
}
$('picks').onclick=e=>{
 const key=e.target.dataset.pick
 if(!key)return
 plan[tab]=plan[tab]===key?'':key
 updatePlan()
}
$('modes').onclick=e=>{
 if(!e.target.matches('button'))return
 mode=Number(e.target.dataset.mode)
 renderStage()
}
let posture='split',playJob
function pause(){
 cancelAnimationFrame(playJob)
 playJob=null
 $('play').textContent='播放'
}
function renderMoment(){
 if(!atlas||tab!=='cloth')return
 const i=Number($('seek').value)
 $('time').textContent=(i*.02).toFixed(3)+' s'
 for(const {scene,key,target} of views){
  if(!atlas.frames[key])continue
  const sample=atlas.frames[key][i]
  const geo=scene.getObjectByName('fabric').geometry
  const coords=decode(sample.points,Int16Array)
  const attribute=geo.getAttribute('position')
  for(let j=0;j<coords.length;j++)attribute.array[j]=coords[j]*.0001
  attribute.needsUpdate=true
  geo.computeVertexNormals()
  geo.computeBoundingSphere()
  const hoop=scene.getObjectByName('hoop')
  hoop.position.fromArray(sample.center)
  const [w,x,y,z]=sample.hand
  hoop.quaternion.set(x,y,z,w).normalize()
  for(const [name,[pos,q]] of Object.entries(sample.arm)){
    const part=scene.getObjectByName(name)
    if(!part)continue
    part.position.fromArray(pos)
    part.quaternion.set(q[1],q[2],q[3],q[0]).normalize()
  }
  target.x=Math.max(.414,(sample.center[0]+.673)/2)
  target.z=sample.center[2]-.017
  $('tag'+key).textContent=(sample.covered?'包围前臂':'未包围')+(sample.reported?' · 机器人已报完':' · 未报完')
 }
 draw()
}
$('seek').oninput=()=>{pause();renderMoment()}
$('report').onclick=()=>{pause();$('seek').value=173;renderMoment()}
$('play').onclick=()=>{
 if(playJob)return pause()
 const previous=+$('seek').value
 const start=performance.now()-(previous>=173?0:previous)*20
 $('play').textContent='暂停'
 function tick(now){
   if(tab!=='cloth')return pause()
   const frame=Math.min(199,Math.floor((now-start)/20))
   $('seek').value=frame
   renderMoment()
   if(frame>=199)return pause()
   playJob=requestAnimationFrame(tick)
 }
 playJob=requestAnimationFrame(tick)
}
$('posture').onclick=e=>{
 if(!e.target.dataset.pose)return
 posture=e.target.dataset.pose
 renderStage(false)
}
const evidence={
 human:()=>'<h2>为什么合并手收不拢？</h2><p>分指版的掌部和 15 个指节各有独立网格，可以按关节旋转。合并版手部只跟随手腕，映射同一套骨架后，手指之间的距离仍然不变。张开和收拢分别取自种子 9 与种子 5 在 1.540 s 的姿态，合并版仅映射同一时刻的骨架。手宽为网格在世界 Y 轴上的最大跨度。刚性环中心线半径为 78 mm，截面半径为 5 mm，名义内径为 146 mm。实际穿入还取决于手的角度、各指通过的先后和偏心距离。</p><h2>回放里的小指接触</h2><p>张手回合中，刚性环在 1.556 s 碰到右小指末节，控制器在 1.560 s 下达撤回指令。若只把碰撞分到整只手，回看时就很难直接区分小指与掌心。这次没有跑合并手对照，不能推断两者会产生相同的力。</p>'+replay('spread_9','查看种子 9 的接触点')+'　'+href(sources.gym,'人体能力与偏好参考')+'<p>两套 HumanCLAW 只提供几何与骨架。当前的人类行为由项目脚本驱动，没有接入 HumanCLAW 的学习策略。</p>',
 cloth:()=>'<h2>同一个放手信号，两个判分结果</h2><p>种子 5 和 17 的两组对照中，机器人均报告完成。只固定袖口时，袖片没有持续包围前臂。加上缘支撑后，两组都通过。判据检查距袖口 30 和 85 mm 的两个截面，末段连续 8 个姿态样本都要包围前臂。</p>'+replay('pause_5','查看上缘支撑')+'　'+replay('rim_5','查看仅袖口')+'<p>柔性袖片从整衣截取约 16.5 cm，开口半径重设为 78 mm。夹具没有自主抓衣。此处没有测得布料接触力。'+href(sources.physics,'PhysX 接触报告限制')+'</p>',
 robot:()=>'<h2>同一台 Panda，停下来的距离也不同</h2><p>种子 23 的暂停对照中，保持上次目标时袖口又前移了 22.18 mm。收到暂停信号时把目标改为实测位置后，最大前移是 0.58 mm，完成时间多了 114 ms。选机器人时要把控制器和物理响应分开验证。</p>'+replay('pause_5','Panda 穿衣回放')+'　'+href(bench+'#panda_20261214_080344_pause_23_hold','暂停对照回放')+'<p>此处展示资产原始装配姿态。实验台另收录了 29 条 G1 回放。</p>'
}
function renderTab(){
 const group=categories[tab]
 const selected=current().map(k=>options[k])
 document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-selected',b.dataset.tab===tab))
 const standard=group.keys.slice(0,2).every(k=>current().includes(k))
 $('question').firstElementChild.textContent=standard?group.title:({human:'这套人体能回答你的研究问题吗？',cloth:'整衣和袖片分别验证哪一步？',robot:group.title})[tab]
 $('question').lastElementChild.textContent=standard?group.hint:({human:'研究候选只展示能力示意。实测记录、已有资产和调研资料分别标记。',cloth:'整衣前襟没有完全打开。下方可以查看 7 个截面，袖片回放来自 Panda。',robot:group.hint})[tab]
 $('names').innerHTML=selected.map((o,i)=>'<div class="name"><span class="letter">'+(i?'B':'A')+'</span><select data-side="'+i+'" aria-label="'+(i?'右侧':'左侧')+'候选">'+group.keys.map(k=>'<option value="'+k+'" '+(options[k]===o?'selected':'')+'>'+options[k].name+'</option>').join('')+'</select></div>').join('')
 $('picks').innerHTML=selected.map((o,i)=>'<div class="action"><p>'+o.lead+'</p><button data-pick="'+current()[i]+'"></button></div>').join('')
 $('facts').innerHTML='<h2>选型依据</h2><table><thead><tr><th>对比项</th>'+selected.map(o=>'<th>'+o.name+'</th>').join('')+'</tr></thead><tbody>'+group.rows.map((row,i)=>'<tr><th>'+row+'</th>'+selected.map(o=>'<td>'+o.facts[i]+'</td>').join('')+'</tr>').join('')+'<tr><th>来源</th>'+selected.map(o=>'<td>'+href(sources[o.source],'项目原文')+(o.source==='size'?'　'+href(sources.license,'模型许可'):'')+'</td>').join('')+'</tr></tbody></table><details><summary>文件路径与预览处理</summary>'+selected.map(o=>'<p>'+o.name+'　<code>'+o.path+'</code></p>').join('')+'<p>路径相对于各项目的资产目录。预览用统一配色，人体和服装坐标精度为 0.1 mm，机器人网格经简化。线框、配色和预览尺寸仅用于检查外形。资产读入不代表物理、控制和许可条件都已验证。</p></details>'
 $('evidence').innerHTML=evidence[tab]()
 renderStage(true)
 updatePlan(false)
}
function diagram(key){
 const param=key==='smpl'
 const svg=param?'<path d="M86 65H234M119 109H201M97 57V73M223 57V73M119 102V116M201 102V116" stroke="#bf652c" stroke-width="3"/><path d="M88 46L81 65L88 88M232 46L239 65L232 88" stroke="#bf652c" stroke-width="2"/>':'<path d="M125 135H195L181 153H139ZM160 153V173M116 176H204" stroke="#5a7180" stroke-width="5"/>'
 return '<svg class="schematic" viewBox="0 0 320 190" fill="none" aria-label="概念示意"><g stroke="#607d8e" stroke-width="2"><circle cx="160" cy="25" r="17" fill="#c6d8df"/><path d="M144 41L132 49L109 54L79 118L89 124L117 79L132 136H188L203 79L231 124L241 118L211 54L188 49L176 41Z" fill="#c6d8df"/>'+svg+'</g></svg>'
}
let renderer,atlas,views=[],yaw=0,pitch=0,zoom=1
let sections
function sliceTorso(points,faces,height){
 const edges=new Map(),segments=[],degree=new Map()
 function cross(i,j){
  const key=Math.min(i,j)*65536+Math.max(i,j)
  if(!edges.has(key)){
   const t=(height-points[i*3+2])/(points[j*3+2]-points[i*3+2])
   const at=k=>(points[i*3+k]+t*(points[j*3+k]-points[i*3+k]))/10
   edges.set(key,[at(0),-at(1)])
  }
  return key
 }
 for(let n=0;n<faces.length;n+=3){
  const hits=[]
  for(let k=0;k<3;k++){
   const a=faces[n+k],b=faces[n+(k+1)%3]
   if((points[a*3+2]<height)!==(points[b*3+2]<height))hits.push(cross(a,b))
  }
  if(hits.length!==2||hits.some(i=>Math.abs(edges.get(i)[0])>220))continue
  for(const i of hits)degree.set(i,(degree.get(i)||0)+1)
  segments.push('M'+edges.get(hits[0]).join(' ')+'L'+edges.get(hits[1]).join(' '))
 }
 return {path:segments.join(''),closed:degree.size>0&&Array.from(degree.values()).every(n=>n===2)}
}
function showSection(){
 const visible=tab==='cloth'&&current().includes('shirt')&&!!atlas
 $('sectionView').hidden=!visible
 if(!visible)return
 if(!sections){
  const [,p,f]=atlas.shirt[0]
  const points=decode(p,Int16Array),faces=decode(f,Uint16Array)
  sections=Array.from({length:7},(_,n)=>sliceTorso(points,faces,10000+n*500))
 }
 const level=+$('level').value,cut=sections[level]
 $('height').textContent=(1+level*.05).toFixed(2)+' m'
 $('sectionResult').textContent=sections.every(s=>s.closed)?'7 个衣身截面都闭合。领口向下有开口，但没有一路开到下摆。若需左右摊开，要另选开襟资产。':'网格边界待核对。'
 $('outline').innerHTML='<path d="'+cut.path+'" stroke="#117670" stroke-width="6" fill="none" stroke-linecap="round"/><text x="0" y="23" text-anchor="middle" fill="#145753" font-size="27">'+(cut.closed?'闭合':'有开口')+'</text><text x="0" y="238" text-anchor="middle" font-size="23" fill="#47616b">前襟方向</text>'
}
$('level').oninput=showSection
function renderStage(reset=true){
 showSection()
 pause()
 const active=current()
 const showHand=tab==='human'&&active.some(k=>['split','merged'].includes(k))
 $('posture').hidden=!showHand
 $('clock').hidden=tab!=='cloth'
 document.querySelectorAll('[data-pose]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.pose===posture))
 const hand=tab==='human'&&mode!==1
 const labels=categories[tab].modes
 $('modes').innerHTML=labels.map((label,i)=>'<button data-mode="'+i+'" aria-pressed="'+(mode===i)+'">'+label+'</button>').join('')
 $('annotations').innerHTML=active.map(k=>{
   const o=options[k]
   const tag=tab==='human'&&mode===1&&o.state!==2?(k==='split'?55:25)+' 个碰撞网格':o.tag
   const width=showHand&&atlas?.moments[posture].width[k]
   return '<div>'+statusText(o)+(o.state===2?diagram(k):'')+'<b id="tag'+k+'">'+tag+(width?'<em>手宽 '+width.toFixed(1)+' mm</em>':'')+'</b></div>'
 }).join('')
 const legend=tab==='human'?(active.some(k=>options[k].state!==2)?(hand?'手宽沿 Y 轴测量。橙色为独立小指，合并手只做姿态映射。':'人体动作取自分指版，合并手仅作姿态映射。'):'示意图只表示研究用途。'):tab==='cloth'?'种子 5 的袖片帧率为 50 Hz，绿环表示夹具。'+(current().includes('shirt')?'整衣为原始静态几何。':''):mode===1?'同一比例，零位姿态与任务姿态不同。':'各自缩放至窗口。可切换同一比例。'
 const drawn=active.some(k=>options[k].state!==2)
 const sizeNote=showHand&&hand&&atlas?active.map(k=>{
   const width=atlas.moments[posture].width[k]
   if(!width)return '<div class="widthNote">未获得手部几何</div>'
   const larger=width>146
   const description=(larger?'宽 ':'窄 ')+Math.abs(width-146).toFixed(1)+' mm'
   return '<div class="widthNote"><div class="meter"><i style="width:'+width/2+'%" class="'+(larger?'wide':'')+'"></i></div><span>比环内径'+description+'</span></div>'
 }).join(''):''
 $('sizing').hidden=!sizeNote
 $('sizing').innerHTML=sizeNote
 $('legend').textContent=(sizeNote?'竖线为刚性环名义内径 146 mm。比较手宽仅供参考，不判定能否穿过。':legend)+(drawn?'　拖动联动旋转，滚轮缩放。':'')
 $('camera').hidden=$('modes').hidden=!drawn
 if(!renderer||!atlas)return
 views.forEach(v=>v.scene.traverse(x=>{x.geometry?.dispose();x.material?.dispose()}))
 views=active.map(k=>buildScene(k,hand))
 if(reset)resetView()
 if(tab==='cloth')renderMoment()
 else draw()
}
function decode(s,C){
 const b=Uint8Array.from(atob(s),c=>c.charCodeAt(0))
 return new C(b.buffer)
}
const fingers={index:0x1a9388,middle:0x246888,ring:0x6399ae,pinky:0xe98641,thumb:0x3e7c7b}
function addPart(group,part,color,body,transparent=false){
 const [name,xyz,index]=part
 const geo=new T.BufferGeometry()
 const pos=Float32Array.from(decode(xyz,Int16Array),v=>v*.0001)
 geo.setAttribute('position',new T.BufferAttribute(pos,3))
 geo.setIndex(new T.BufferAttribute(decode(index,Uint16Array),1))
 geo.computeVertexNormals()
 const mat=new T.MeshStandardMaterial({color,side:T.DoubleSide,roughness:.66,metalness:.03,wireframe:mode===2,transparent,opacity:transparent?.43:1,depthWrite:!transparent})
 const mesh=new T.Mesh(geo,mat)
 mesh.name=name
 if(body){
  const [p,q]=body
  mesh.position.fromArray(p)
  mesh.quaternion.set(q[1],q[2],q[3],q[0]).normalize()
 }
 group.add(mesh)
}
function addHuman(group,key,moment,hand,arm){
 const parts=atlas[key]
 for(const part of parts){
  const name=part[0]
  const finger=name.match(/^right_(index|middle|ring|pinky|thumb)(\d)$/)
  const wrist=name==='right_wrist'
  if(hand&&!finger&&!wrist)continue
  if(arm&&!finger&&!wrist&&name!=='right_elbow')continue
  let color=name.startsWith('right_')?0x8baeb6:0x718b9b
  if(wrist)color=key==='split'?0xa6c6ca:0x7692a8
  if(finger){
   color=new T.Color(fingers[finger[1]])
   color.offsetHSL(0,0,(+finger[2]-2)*.074)
  }
  addPart(group,part,arm?0xa1b1bb:color,moment.body[name])
 }
}
function buildScene(key,hand){
 const group=new T.Group(),scene=new T.Scene()
 scene.add(group)
 const sun=new T.DirectionalLight(0xfff7ee,2.12)
 sun.position.set(-2,-3,5)
 const rim=new T.DirectionalLight(0xd4eeff,1.45)
 rim.position.set(2,3,3)
 const sky=new T.HemisphereLight(0xf6fbff,0xa3b7c5,1.72)
 sky.position.set(0,0,1)
 scene.add(sun,rim,sky)
 const camera=new T.OrthographicCamera(-1,1,1,-1,.01,30)
 camera.up.set(0,0,1)
 let span=.25,angle=0
 const target=new T.Vector3()
 if(key==='split'||key==='merged'){
  addHuman(group,key,atlas.moments[posture],hand,false)
  target.fromArray(hand?[.517,-.006,1.049]:[1.06,-.125,.73])
  span=hand?.24:1.64
 }else if(key==='support'||key==='rim'){
  const moment=atlas.moments[key]
  addHuman(group,'split',moment,false,true)
  addPart(group,atlas[key][0],0x2485c4,null,mode===1)
  const ring=new T.Mesh(new T.TorusGeometry(.078,.005,10,24).rotateX(-Math.PI/2),new T.MeshStandardMaterial({color:0x069986}))
  ring.name='hoop'
  ring.position.fromArray(moment.center)
  group.add(ring)
  target.set(.68,0,1.011)
  span=.435
 }else if(key==='shirt'){
  addPart(group,atlas.shirt[0],0x398ab7)
  target.set(0,0,1.236)
  span=1.31
 }else if(tab==='robot'){
  for(const part of atlas[key]){
   const dark=/dark|wheel|cam|contour|logo|sensor|cover|head_l3/.test(part[0])
   addPart(group,part,dark?0x284454:0xc0d2da)
  }
  angle=key==='panda'?0:Math.PI/2
  if(angle)group.rotation.z=-angle
  const bounds=new T.Box3().setFromObject(group)
  bounds.getCenter(target)
  span=mode===1?1.48:Math.max(...bounds.getSize(new T.Vector3()).toArray())*1.22
 }
 return {camera,scene,target,span,key}
}
function draw(){
 if(!renderer||!views.length)return
 const panel=$('viewport'),w=panel.clientWidth,h=panel.clientHeight
 if(!w||!h)return
 renderer.setSize(w,h,false)
 renderer.setScissorTest(true)
 views.forEach(({camera,scene,target,span,key},i)=>{
   const aspect=w/2/h
   const tall=tab==='robot'||(tab==='human'&&mode===1)
   const fit=tall?Math.max(1.22,.84/aspect):Math.max(.97,1.05/aspect)
   const y=span*fit/(2*zoom)
   Object.assign(camera,{left:-y*aspect,right:y*aspect,top:y,bottom:-y})
   camera.position.set(Math.sin(yaw)*Math.cos(pitch),-Math.cos(yaw)*Math.cos(pitch),Math.sin(pitch)).multiplyScalar(4).add(target)
   camera.lookAt(target)
   camera.updateProjectionMatrix()
   const x=Math.floor(w*i/2),width=i?w-x:Math.floor(w/2)
   renderer.setScissor(x,0,width,h)
   renderer.setViewport(x,0,width,h)
   renderer.render(scene,camera)
 })
}
function resetView(){
 zoom=1
 ;[yaw,pitch]=tab==='human'?(mode===1?[-.59,.19]:[-.43,1.08]):tab==='robot'?[-.61,.19]:current().includes('shirt')?[-.16,.18]:[-.63,.46]
 draw()
}
function scale(factor){
 zoom=T.MathUtils.clamp(zoom*factor,.45,4)
 draw()
}
const panel=$('viewport')
let drag=null
panel.onpointerdown=e=>{panel.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY]}
panel.onpointermove=e=>{
 if(!drag)return
 yaw-=(e.clientX-drag[0])*.009
 pitch=T.MathUtils.clamp(pitch+(e.clientY-drag[1])*.009,-1.54,1.54)
 drag=[e.clientX,e.clientY]
 draw()
}
panel.onlostpointercapture=()=>drag=null
panel.onwheel=e=>{e.preventDefault();scale(Math.exp(-e.deltaY*.001)) }
panel.onkeydown=e=>{
 if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','=','+','-','Home'].includes(e.key))return
 e.preventDefault()
 if(e.key==='Home')return resetView()
 if(e.key==='-'||e.key==='+'||e.key==='=')return scale(e.key==='-'?.85:1.18)
 yaw+=e.key==='ArrowLeft'?-.16:e.key==='ArrowRight'?.16:0
 pitch=T.MathUtils.clamp(pitch+(e.key==='ArrowUp'?.16:e.key==='ArrowDown'?-.16:0),-1.54,1.54)
 draw()
}
$('plus').onclick=()=>scale(1.2)
$('minus').onclick=()=>scale(1/1.2)
$('reset').onclick=resetView
window.addEventListener('hashchange',()=>{
 const next=location.hash.slice(1)||(selectedG1?'cloth':'human')
 if(next!==tab)switchTab(next)
})
const route=location.hash.slice(1)||(selectedG1?'cloth':'human')
if(tabs.includes(route))tab=route
for(const k of tabs)if(plan[k]&&!pairs[k].includes(plan[k]))pairs[k][0]=plan[k]
renderTab()
try{
 const stream=new Blob([decode(window.atlasData,Uint8Array)]).stream().pipeThrough(new DecompressionStream('gzip'))
 atlas=await new Response(stream).json()
 renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true})
 renderer.setPixelRatio(Math.min(devicePixelRatio,2))
 panel.append(renderer.domElement)
 renderStage()
 new ResizeObserver(draw).observe(panel)
 $('notice').hidden=true
}catch(error){
 $('notice').textContent='三维预览未能加载。仍可使用选型表和导出功能。'
 console.error(error)
}
