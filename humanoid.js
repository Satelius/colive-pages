import {read,imagePath} from './source.js'
import {setupHumanoid} from './rig.js'
const $=id=>document.getElementById(id)
const f=(x,n=1)=>x==null?'—':Number(x).toFixed(n)
const mm=p=>p.slice(0,3).map(x=>f(x*1000,0)).join(' / ')
const modes=['展开衣物','推进','跟随调整','暂停','等候','托住','硬接触停机','遇布即停','报完','等待收指']
const names={ELBOW_UP:'屈肘',RAISED:'抬手',ADVANCE:'推进',WANT_PAUSE:'想暂停',PULLBACK:'缩手',HOLD:'保持',PAUSE:'暂停信号',RESUME:'恢复信号',MATCH:'调整',WANT_CONTINUE:'想继续',JERK:'抽动',SPREAD:'张手',HOLD_ARM:'人停住',EXTEND:'继续伸手',WAIT_HAND:'等收指',SUPPORT:'托住',finished:'人判定穿好',LOWER:'放低手臂',REPORTED:'机器人报完',BRUSH_STOP:'擦碰即停',HARD_STOP:'硬接触停机'}
const owners={private:'私有',public:'公开',robot:'机器人',body:'人体'}
const sideLabels={original:'原尺寸',lower:'低位',shorter:'小尺码',high:'高提',pause:'高提暂停'}
export const label=r=>r.setup==='side'?'侧面提衣 · '+sideLabels[r.id.split('_')[2]]:r.grasp==='bundle'?'正面 · 多收袖料':'正面 · 少收袖料'
export const stamps=r=>[...r.events.filter(e=>['JERK','SPREAD','PAUSE','RESUME','LOWER','BRUSH_STOP'].includes(e[2])).map(e=>[names[e[2]],e[0]]),['指端通过',r.crossing_s[0]],['过腕',r.crossing_s[5]],['保持达标',r.geometry_s]].filter(a=>a[1]!=null).map(([k,t])=>[k,Math.round(t/r.dt)])
let current,rig,sample,layout='wide',last=-1,img=-1
export async function loadCloth(id,a){
 const res=await read('/data/'+id+'/sleeve.bin')
 if(!res.ok)throw Error('未找到整衣轨迹')
 const values=new Int16Array(await res.arrayBuffer())
 const stride=a.vertices_per_frame*3
 if(values.length!==stride*a.cloth_steps.length)throw Error('整衣轨迹不完整')
 for(let k=stride;k<values.length;k++)values[k]+=values[k-stride]
 a.vertices=values
}
function view(v){
 layout=v;$('gvision').dataset.layout=v
 for(const item of document.querySelectorAll('[data-gview]'))item.setAttribute('aria-pressed',String(item.dataset.gview===v))
 if(rig&&sample&&v!=='camera')rig.update(sample)
}
for(const btn of document.querySelectorAll('[data-gview]'))btn.onclick=()=>view(btn.dataset.gview)
function cells(obj){return '<dl>'+Object.entries(obj).map(([name,val])=>'<dt>'+name+'</dt><dd>'+val+'</dd>').join('')+'</dl>'}
function section(title,content,open=true){return '<details '+(open?'open':'')+'><summary>'+title+'</summary>'+content+'</details>'}
function jump(t,name){return '<button data-t="'+t+'">'+f(t,3)+' s　'+name+'</button>'}
function evidence(r){
 const pause=r.response
 const result=r.invalid?'仿真异常':r.success?'通过':r.geometry_ok?'响应失败':'穿入未通过'
 const detail={'几何完成':r.geometry_ok?f(r.geometry_s,2)+' s':'未达标','末帧袖口位置':r.past_mm<0?'距腕 '+f(-r.past_mm)+' mm':'过腕 '+f(r.past_mm)+' mm','手部遮挡方向':r.occlusion_end.join(' / ')}
 if(pause)Object.assign(detail,{'暂停后袖口前移':f(pause.cuff_mm,2)+' mm','双手最大前移':f(Math.max(...pause.hand_mm),2)+' mm','恢复延迟':pause.restart_s==null?'未恢复':f(pause.restart_s*1000,0)+' ms'})
 const mark=r.setup==='side'?'提衣':'收袖'
 const boundary=r.invalid?'布料拉伸异常，本回合排除出策略比较。':r.hand_clear?'四个手部截面均符合遮挡条件。':'每圈 16 个方向，超过 4 个被布遮挡就不通过。'
 return section('裁判结果 <span class="'+(r.success?'pass':'fail')+'">'+result+'</span>','<p>'+r.reason+'</p>'+cells(detail)+'<p>'+boundary+'</p>')
}
function policy(r){
 const p=r.prediction
 const events=r.events.filter(e=>names[e[2]]).map(([t,k,v])=>jump(t,owners[k]+' · '+names[v])).join('')
 return section('意图与响应','<div id="gIntent"></div>'+(p?'<p>公开提示前的取样。概率误差越小越好，单次结果不计入通过条件。</p>'+jump(p.time_s,'暂停概率 '+f(p.p_pause*100,1)+'%　真值 '+(p.truth?'暂停':'继续'))+'<p>Brier 分数 '+f(p.brier,4)+'</p>':'<p>缺少可区分的线索，不评分。</p>')+'<div class="gEvents">'+events+'</div>',!!r.response)
}
export function prepareG1(r,a,trace,seek){
 const keep=current?.setup===r.setup
 current=r;sample=null;last=-1;img=-1
 $('vision').hidden=true;$('gvision').hidden=false;$('space').hidden=true
 $('gPinL').lastElementChild.textContent=r.setup==='side'?'左手 · 领口':'左手抓点'
 $('gPinR').lastElementChild.textContent=r.setup==='side'?'右手 · 肩线':'右手抓点'
 $('gLoading').hidden=false
 view(layout)
 setupHumanoid().then(scene=>{
   if(current!==r)return
   rig=scene;rig.setScenario(r,keep)
   if(sample)rig.update(sample)
   $('gLoading').hidden=true
 }).catch(e=>{$('gLoading').textContent=e.message;view('camera');$('gStatus').textContent='三维载入失败'})
 const axis=a.joint_names.map((k,i)=>'<option value="'+i+'">'+k+'</option>').join('')
 const bones=a.body_names.map((k,i)=>k.startsWith('human_')?'<option value="'+i+'">'+k.slice(6)+'</option>':'').join('')
 const body=section('人体姿态与接触','<select id="gBone">'+bones+'</select><div id="gPose"></div>'+cells({'刚性法向力峰值':f(r.peak_N,2)+' N','刚性冲量':f(r.impulse_Ns,3)+' N·s','布料与右臂最大重叠':f(r.cloth_intrusion_mm,2)+' mm','布料接触力':'未测量'})+'<p>刚性力只含 G1 硬件和右臂。重叠量是几何检查，不能换算成人体受力。</p>')
 const actions=section('双臂动作与关节','<select id="gJoint">'+axis+'</select><div id="gQ"></div><svg id="gTrend" viewBox="0 0 260 55"></svg><p>青线为实测角度，橙线为目标。点击曲线跳转。</p>',false)
 const details=section('模型与实验设定','<p>HumanCLAW 55 段人体，脚本控制。G1 固定站姿，双臂 14 轴逆运动学与位置伺服，无训练权重。</p><p>LeHome TCLC_002 整衣，尺寸 ×'+r.scale+'，共 28,726 个三角形。起始已夹持，'+(r.setup==='side'?'人已屈肘，前臂在衣身内。抓领口与肩线，袖口自由。':'手在衣身内，双手预先收拢袖料。')+'</p><p>本机 MuJoCo + XPBD，头部 RGB-D 按记录重建。策略读取加噪关键点，不读图像。</p><p>脚本指纹 '+r.script_sha.slice(0,12)+'</p>',false)
 $('modules').innerHTML=evidence(r)+section('当前帧','<div id="gNow"></div>')+policy(r)+body+actions+details
 $('gJoint').value='15';$('gBone').value=a.body_names.indexOf('human_right_wrist')
 const update=()=>{last=-1;displayG1(r,a,trace,+$('seek').value)}
 $('gBone').onchange=update;$('gJoint').onchange=()=>{trend(a);update()}
 $('gTrend').onclick=e=>seek(Math.round((e.clientX-$('gTrend').getBoundingClientRect().left)/$('gTrend').clientWidth*(trace.length-1)))
 for(const btn of $('modules').querySelectorAll('button[data-t]'))btn.onclick=()=>seek(Math.round(+btn.dataset.t/r.dt))
 trend(a)
 document.querySelector('.scope b').textContent='穿入进度'
 document.querySelector('.scope .wrist').textContent='实际推进'
 document.querySelector('.scope .left').hidden=false
 document.querySelector('.scope .left').textContent='暂停概率'
}
function trend(a){
 const j=+$('gJoint').value
 const values=[a.state.map(s=>s[0][j]),a.actions.map(s=>s[j])]
 const lo=Math.min(...values.flat()),hi=Math.max(...values.flat())
 $('gTrend').innerHTML=values.map((v,k)=>'<polyline stroke="'+(k?'#d27c37':'#198c86')+'" fill="none" points="'+v.map((n,i)=>f(260*i/(v.length-1))+','+f(50-(n-lo)*44/(hi-lo||1))).join(' ')+'"/>').join('')+'<path id="gCursor" stroke="#183645" d="M0 0V55"/>'
}
export function displayG1(r,a,tr,index){
 const k=Math.floor(index/10),j=Math.floor(index/20),photo=Math.floor(index/80)
 if(last===k)return
 last=k
 const stride=a.vertices_per_frame*3
 sample={pose:a.pose[k],grips:a.grips[k],cuff:tr[index].slice(7,10),vertices:a.vertices.subarray(j*stride,(j+1)*stride)}
 if(rig&&layout!=='camera')rig.update(sample)
 if(img!==photo){
   img=photo
   $('gRGB').src=imagePath(r.id,'rgb'+photo+'.png')
   $('gDepth').src=imagePath(r.id,'depth'+photo+'.png')
 }
 $('gClock').textContent='衣料 '+f(a.cloth_steps[j]*r.dt,2)+' s　相机 '+f(a.image_steps[photo]*r.dt,2)+' s'
 $('gStage').textContent=modes[a.mode[k]]
 $('gStatus').textContent='腕部相对位置 '+(a.past_mm[k]>=0?'+':'')+f(a.past_mm[k])+' mm'
 const task={'两手间距':f(Math.hypot(...a.grips[k][0].map((x,l)=>x-a.grips[k][1][l]))*1000)+' mm','袖口及三圈袖料':a.through[k].filter(Boolean).length+' / 4 包围','手部遮挡方向':a.occlusion[j].join(' / '),'边长比第 99 百分位':f(a.edge_p99[k],2)+' ×','指端附近有布':a.brush[k]?'是':'否'}
 $('gNow').innerHTML=cells(task)
 $('gIntent').innerHTML=cells({'人类私有状态':a.human_done[k]?'认为已穿好':a.want_pause[k]?'想暂停':'继续','接收信号':['无','暂停','恢复'][a.cue[k]],'估计暂停概率':f(a.p_pause[k]*100,1)+'%','机器人动作':modes[a.mode[k]]})
 const bone=a.pose[k][+$('gBone').value]
 $('gPose').innerHTML=cells({'位置 mm':mm(bone),'姿态 wxyz':bone.slice(3).map(x=>f(x,2)).join(' / '),'右臂重叠':f(a.overlap_mm[k],2)+' mm'})
 const q=+$('gJoint').value
 $('gQ').innerHTML=cells({'实测 rad':f(a.state[k][0][q],3),'目标 rad':f(a.actions[k][q],3),'速度 rad/s':f(a.state[k][1][q],3),'左手目标 mm':mm(a.targets[k][0]),'右手目标 mm':mm(a.targets[k][1])})
 $('gCursor').setAttribute('transform','translate('+260*k/(a.steps.length-1)+' 0)')
}
export function diagramG1(r){
 $('diagram').innerHTML='<h2>G1 单袖协作</h2><p>人和机器人各自决定动作。仿真更新衣料和关节，裁判只读回合记录。</p><table><tr><th>模块</th><th>输入</th><th>输出</th></tr>'+[
 ['人体脚本','自己的姿态、抓点位置、袖口、等待请求','手腕、躯干、手指和暂停信号。私有意图单独存档。'],
 ['G1 控制器 · 50 Hz','带噪腕部、手宽、袖口、实测抓点、近布及硬接触标志、公开信号','暂停概率、模式、双手目标、14 轴位置指令。不读取人类标签。'],
 ['MuJoCo + XPBD · 500 Hz','人体位姿、双臂控制及衣料约束','关节与刚性接触。以 25 Hz 保存整衣，按 6.25 Hz 重建 RGB-D。'],
 ['裁判','五指及腕部穿越、四圈包围、手部遮挡、放低动作和接触','过腕至少 10 mm，放低至少 20 mm 并保持 0.20 秒。暂停后双手和袖口前移均不超过 5 mm，另测停止和恢复延迟。']
 ].map(v=>'<tr><td>'+v.join('</td><td>')+'</td></tr>').join('')+'</table><p>模拟阈值只用于本实验。布料对人体的真实力未知。意图预测与公开提示后的动作分别记录。当前回合 '+r.id+'</p>'
}
