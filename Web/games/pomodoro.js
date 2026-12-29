// 番茄钟：专注 / 短休 / 长休，外加起身活动、喝水两个休息提醒。
// 计时存的是绝对时间（结束时刻），切到别的游戏、刷新页面都不受影响；到点由 background() 每秒检查后弹提示。
;(()=>{
"use strict"
const ID='pomodoro'
const PHASES=[['focus','专注'],['short','短休'],['long','长休']]
const NAME=Object.fromEntries(PHASES)
// 各项可选的值：加减按钮在这些值之间走
const STEPS={
 focus:[5,10,15,20,25,30,35,40,45,50,55,60,75,90],
 short:[1,2,3,4,5,6,7,8,9,10,15,20,25,30],
 long:[5,10,15,20,25,30,40,45,60],
 every:[2,3,4,5,6,8],
 stand:[15,20,30,40,45,50,60,75,90,120],
 water:[15,20,30,40,45,60,90,120]
}
const DEF={focus:25,short:5,long:15,every:4}
const REMIND={stand:['起身活动','坐久了，起来活动一下吧',45],water:['喝水','该喝口水了',30]}
// 模块里的文字（主页状态、到点提示）在用到的时候才翻译
const t=(s,v)=>RestAnytime.t(s,v,ID)
const pad=n=>String(n).padStart(2,'0')
const dayKey=t=>{const d=new Date(t);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())}
const mmss=ms=>{const s=Math.ceil(ms/1000);return pad(s/60|0)+':'+pad(s%60)}
const hhmm=t=>{const d=new Date(t);return pad(d.getHours())+':'+pad(d.getMinutes())}
const num=(v,lo,hi)=>Number.isFinite(v)&&v>=lo&&v<=hi
const ts=v=>Number.isFinite(v)&&v>0?v:0

function load(){
 const o=RestAnytime.store.get(ID,null)
 const d=o&&typeof o==='object'&&!Array.isArray(o)?o:{}
 const c=d.cfg&&typeof d.cfg==='object'?d.cfg:{}
 const s={
  cfg:{
   focus:num(c.focus,1,180)?Math.round(c.focus):DEF.focus,
   short:num(c.short,1,60)?Math.round(c.short):DEF.short,
   long:num(c.long,1,120)?Math.round(c.long):DEF.long,
   every:num(c.every,2,12)?Math.round(c.every):DEF.every
  },
  phase:NAME[d.phase]?d.phase:'focus',
  end:ts(d.end),           // 运行中：结束的时刻
  left:num(d.left,0,864e5)?d.left:-1, // 暂停时剩下的毫秒；-1 表示整段
  dur:num(d.dur,1,864e5)?d.dur:0,     // 这一段开始时的总长（中途改了时长也按原来的算进度）
  set:num(d.set,0,12)?d.set|0:0,     // 这一轮里已完成的专注数（到 every 个就长休）
  day:typeof d.day==='string'?d.day:'',done:num(d.done,0,999)?d.done|0:0,
  fired:ts(d.fired),
  notify:d.notify===true
 }
 for(const k in REMIND){
  const r=d[k]&&typeof d[k]==='object'?d[k]:{}
  s[k]={on:r.on===true,min:num(r.min,5,240)?Math.round(r.min):REMIND[k][2],next:ts(r.next)}
 }
 if(s.end)s.left=-1
 return s
}
const save=s=>RestAnytime.store.set(ID,s)
const full=(s,p=s.phase)=>s.cfg[p]*60000
const remain=(s,now)=>s.end?Math.max(0,s.end-now):s.left>=0?s.left:full(s)
const span=s=>(s.end||s.left>=0)&&s.dur?s.dur:full(s)
const doneToday=(s,now)=>s.day===dayKey(now)?s.done:0

// 每秒检查一次：到点就切换阶段并提醒。先写存档再提醒，刷新或开多个标签页都不会重复。
function check(api){
 const now=Date.now(),s=load()
 let dirty=false
 const say=[]
 if(s.end&&now>=s.end){
  const ended=s.end
  if(s.phase==='focus'){
   const k=dayKey(ended)
   if(s.day!==k){s.day=k;s.done=0}
   s.done++;s.set++
   if(s.set>=s.cfg.every){s.phase='long';s.set=0}else s.phase='short'
   say.push([s.phase==='long'?'专注结束，好好休息一下':'专注结束，休息一下',1])
  }else{
   s.phase='focus'
   say.push(['休息结束，开始专注吧',1])
  }
  s.end=0;s.left=-1;s.dur=0;s.fired=ended;dirty=true
  // 页面关着的时候到点的，打开时不再补发提示
  if(now-ended>5*60000)say.length=0
 }
 for(const k in REMIND){
  const r=s[k]
  if(!r.on)continue
  if(!r.next){r.next=now+r.min*60000;dirty=true}
  else if(now>=r.next){
   if(now-r.next<2*60000)say.push([REMIND[k][1],0])
   r.next=now+r.min*60000;dirty=true
  }
 }
 if(dirty)save(s)
 // 阶段结束用一段上行的提示音；休息提醒用普通的提示音
 if(api)for(const [key,timer] of say){
  const text=t(key)
  api.toast(text,{go:ID,ms:timer?12000:8000,sound:!timer})
  if(timer)api.sfx('win')
  if(s.notify)api.notice.show(t('番茄钟'),text)
 }
 return s
}

// 像素番茄：身体里的格子从下往上一格格填满
const ART=[
 '................',
 '........##......',
 '.......##.......',
 '...###.##.###...',
 '..#ggg#gg#ggg#..',
 '.##rggggggggr##.',
 '.#rr#g#gg#g#rr#.',
 '.#rwr#r##r#rrr#.',
 '.#rwrrrrrrrrrr#.',
 '.#rrrrrrrrrrrr#.',
 '.#rrrrrrrrrrrr#.',
 '.#rrrrrrrrrrrr#.',
 '..#rrrrrrrrrr#..',
 '...##rrrrrr##...',
 '.....######.....',
 '................']
const SLOTS=[]
for(let y=ART.length-1;y>=0;y--)for(let x=0;x<16;x++)if('rw'.includes(ART[y][x]))SLOTS.push(y*16+x)
const FILLS={'#':'var(--ink)',g:'var(--green)',r:'var(--red)',G:'color-mix(in srgb,var(--green) 70%,var(--panel))',w:'var(--pomo-shine)',e:'var(--soft)'}
function tomato(frac,phase,size){
 const n=Math.round(Math.max(0,Math.min(1,frac))*SLOTS.length)
 const g=ART.map(r=>r.split(''))
 SLOTS.forEach((i,k)=>{
  const y=i>>4,x=i&15,shine=ART[y][x]==='w'
  g[y][x]=k<n?(shine?'w':phase==='focus'?'r':'G'):'e'
 })
 return RestAnytime.icon(g.map(r=>r.join('')),size,FILLS)
}

function mount(root,api){
 const t=api.t
 const el=document.createElement('div')
 el.className='pomo'
 const step=(k,unit)=>'<span class="pomo-step" data-k="'+k+'"><button class="btn icon-btn" data-d="-1" aria-label="'+t('减少')+'">-</button><b></b><button class="btn icon-btn" data-d="1" aria-label="'+t('增加')+'">+</button></span><span class="pomo-unit">'+t(unit)+'</span>'
 el.innerHTML=
  '<section class="pomo-timer">'+
   '<div class="seg pomo-phases" role="tablist" aria-label="'+t('阶段')+'">'+PHASES.map(([k,n])=>'<button role="tab" data-p="'+k+'">'+t(n)+'</button>').join('')+'</div>'+
   '<div class="pomo-tomato"></div>'+
   '<div class="pomo-time" role="timer"></div>'+
   '<div class="pomo-meta"><span class="pomo-dots" title="'+t('这一轮的进度：满了就长休')+'"></span><span class="pomo-today"></span></div>'+
   '<div class="pomo-ctl"><button class="btn primary pomo-go"></button><button class="btn pomo-skip" title="'+t('直接进入下一段')+'">'+t('跳过')+'</button><button class="btn pomo-reset" title="'+t('这一段从头开始')+'">'+t('重置')+'</button></div>'+
   '<p class="pomo-help">'+t('空格 开始 / 暂停')+'</p>'+
  '</section>'+
  '<section class="pomo-side">'+
   '<h3>'+t('时长')+'</h3>'+
   '<div class="pomo-row"><span>'+t('专注')+'</span>'+step('focus','分钟')+'</div>'+
   '<div class="pomo-row"><span>'+t('短休')+'</span>'+step('short','分钟')+'</div>'+
   '<div class="pomo-row"><span>'+t('长休')+'</span>'+step('long','分钟')+'</div>'+
   '<div class="pomo-row"><span>'+t('间隔')+'</span>'+step('every','个专注后长休')+'</div>'+
   '<h3>'+t('休息提醒')+' <small>'+t('页面开着时提醒')+'</small></h3>'+
   Object.keys(REMIND).map(k=>'<div class="pomo-row pomo-rm" data-r="'+k+'"><button class="btn pomo-tg" data-r="'+k+'" aria-pressed="false">'+t(REMIND[k][0])+'</button>'+step(k,'分钟')+'<small class="pomo-next"></small></div>').join('')+
   '<button class="btn pomo-notify"></button>'+
  '</section>'
 root.append(el)
 const q=s=>el.querySelector(s)
 const goBtn=q('.pomo-go'),timeEl=q('.pomo-time'),tomEl=q('.pomo-tomato'),notifyBtn=q('.pomo-notify')
 let timer=0,size=192,shown={}
 const put=(k,node,v,prop='textContent')=>{if(shown[k]!==v){shown[k]=v;node[prop]=v}}

 // ----- 操作：每次都从存档读、改完立刻写回，和后台检查共用同一份数据 -----
 function act(fn){
  const s=load(),now=Date.now()
  fn(s,now)
  save(s);paint()
 }
 function toggle(){
  act((s,now)=>{
   if(s.end){s.left=Math.max(0,s.end-now);s.end=0;api.sfx('erase')}
   else{if(s.left<0||!s.dur)s.dur=full(s);s.end=now+remain(s,now);s.left=-1;api.sfx('tap')}
  })
 }
 function skip(){
  act(s=>{
   s.phase=s.phase==='focus'?(s.set+1>=s.cfg.every?'long':'short'):'focus'
   if(s.phase==='long')s.set=0
   s.end=0;s.left=-1;s.dur=0;api.sfx('note')
  })
 }
 function reset(){act(s=>{s.end=0;s.left=-1;s.dur=0;api.sfx('erase')})}
 function setPhase(p){act(s=>{if(s.phase!==p){s.phase=p;s.end=0;s.left=-1;s.dur=0;api.sfx('tap')}})}
 function stepVal(k,d){
  act((s,now)=>{
   const list=STEPS[k],r=s[k]
   const cur=r?r.min:s.cfg[k]
   // 当前值不在列表里（旧存档）时，走到相邻的那一档
   let i=list.findIndex(v=>v>=cur)
   if(i<0)i=list.length
   const t=list[i]===cur?i+d:d>0?i:i-1
   const v=list[Math.max(0,Math.min(list.length-1,t))]
   if(r){r.min=v;if(r.on)r.next=now+v*60000}
   else s.cfg[k]=v
   api.sfx('tap')
  })
 }
 function remind(k){
  act((s,now)=>{
   const r=s[k]
   r.on=!r.on;r.next=r.on?now+r.min*60000:0
   api.sfx(r.on?'note':'erase')
  })
 }
 function askNotify(){
  if(load().notify&&api.notice.state()==='granted'){act(s=>{s.notify=false});return}
  api.notice.ask().then(p=>{if(p==='granted')act(s=>{s.notify=true});else paint()},()=>paint())
 }

 // ----- 绘制 -----
 function paint(){
  const now=Date.now()
  let s=load()
  if(s.end&&now>=s.end)s=check(api)
  const left=remain(s,now),len=span(s)
  put('time',timeEl,mmss(left))
  const frac=1-left/len
  const tk=Math.round(Math.max(0,Math.min(1,frac))*SLOTS.length)+s.phase+size
  if(shown.tom!==tk){shown.tom=tk;tomEl.innerHTML=tomato(frac,s.phase,size)}
  el.dataset.phase=s.phase
  el.classList.toggle('pomo-run',!!s.end)
  put('go',goBtn,t(s.end?'暂停':s.left>=0?'继续':'开始'))
  q('.pomo-reset').disabled=!s.end&&s.left<0
  for(const b of el.querySelectorAll('.pomo-phases button'))b.setAttribute('aria-selected',String(b.dataset.p===s.phase))
  put('dots',q('.pomo-dots'),'<i class="on"></i>'.repeat(s.set)+'<i></i>'.repeat(Math.max(0,s.cfg.every-s.set)),'innerHTML')
  const n=doneToday(s,now)
  put('today',q('.pomo-today'),n?t('今天完成 {n} 个',{n}):t('今天还没有完成'))
  for(const st of el.querySelectorAll('.pomo-step')){
   const k=st.dataset.k,v=s[k]?s[k].min:s.cfg[k]
   if(st.children[1].textContent!==String(v))st.children[1].textContent=v
   st.firstChild.disabled=v<=STEPS[k][0]
   st.lastChild.disabled=v>=STEPS[k][STEPS[k].length-1]
  }
  for(const k in REMIND){
   const r=s[k],b=q('.pomo-tg[data-r='+k+']')
   b.classList.toggle('on',r.on);b.setAttribute('aria-pressed',String(r.on))
   q('.pomo-rm[data-r='+k+']').classList.toggle('pomo-off',!r.on)
   put('next'+k,q('.pomo-rm[data-r='+k+'] .pomo-next'),r.on&&r.next?t('下次 {time}',{time:hhmm(r.next)}):'')
  }
  const perm=api.notice.state()
  notifyBtn.hidden=perm==='none'
  if(perm!=='none'){
   const on=s.notify&&perm==='granted'
   notifyBtn.disabled=perm==='denied'
   notifyBtn.classList.toggle('on',on)
   put('nb',notifyBtn,t(perm==='denied'?'系统通知已被拦截':on?'系统通知：开':'系统通知：关'))
  }
 }
 function fit(){
  const W=root.clientWidth,H=root.clientHeight
  if(!W||!H)return
  const wide=W>=760
  el.classList.toggle('pomo-wide',wide)
  // 番茄 16 格，按整数倍放大
  const k=wide?Math.max(8,Math.min(13,Math.floor((H-300)/16))):Math.max(7,Math.min(11,Math.floor((Math.min(W,H)-220)/16)))
  size=k*16
  let w=Math.min(wide?360:420,W-24)
  w-=(W-w)%2
  el.style.setProperty('--w',w+'px')
  shown.tom=null;paint()
 }
 function start(){clearInterval(timer);timer=setInterval(paint,250);paint()}

 // ----- 事件 -----
 goBtn.onclick=toggle
 q('.pomo-skip').onclick=skip
 q('.pomo-reset').onclick=reset
 q('.pomo-phases').addEventListener('click',e=>{const b=e.target.closest('[data-p]');if(b)setPhase(b.dataset.p)})
 q('.pomo-side').addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(!b)return
  if(b.dataset.d)stepVal(b.closest('.pomo-step').dataset.k,+b.dataset.d)
  else if(b.dataset.r)remind(b.dataset.r)
 })
 notifyBtn.onclick=askNotify
 function onKey(e){
  if(e.metaKey||e.ctrlKey||e.altKey||e.key!==' ')return
  const t=e.target instanceof Element?e.target:null
  if(t&&t.closest('input,select,textarea'))return
  // 空格总是开始 / 暂停（焦点停在别的按钮上也一样，回车仍然按那个按钮）
  const btn=t&&t.closest('button')
  if(btn&&!el.contains(btn))return
  if(btn)btn.blur()
  e.preventDefault()
  if(!e.repeat)toggle()
 }
 document.addEventListener('keydown',onKey)
 window.addEventListener('resize',fit)
 fit();start()
 return{
  // 计时本身不停（存的是结束时刻）；只是老板键、标签页隐藏时不再刷新画面
  pause(why){if(why!=='blur'){clearInterval(timer);timer=0}else if(!timer)start()},
  resume(){if(!timer)start()},
  unmount(){
   clearInterval(timer)
   document.removeEventListener('keydown',onKey)
   window.removeEventListener('resize',fit)
  }
 }
}

RestAnytime.register({
 id:ID,cat:'tool',name:'番茄钟',desc:'专注与休息，到点提醒',
 icon:ART,
 status(){
  const now=Date.now(),s=load(),left=remain(s,now)
  if(s.end)return t(s.phase==='focus'?'专注中 {t}':'休息中 {t}',{t:mmss(left)})
  if(s.left>=0)return t('已暂停 · {phase} {t}',{phase:t(NAME[s.phase]),t:mmss(left)})
  const n=doneToday(s,now)
  return n?t('今天完成 {n} 个',{n}):''
 },
 mount,
 background(api){
  check(api)
  // 下一次要提醒的时刻：这一段结束，或者喝水、起身的提醒
  const due=()=>{const s=load();return Math.min(...[s.end,...Object.keys(REMIND).map(k=>s[k].on?s[k].next:0)].map(x=>x||Infinity))}
  api.beat(()=>check(api),due)
 }
})
RestAnytime.strings(ID,{
 en:{
  '番茄钟':'Focus Timer','专注与休息，到点提醒':'Focus and break timer with alerts',
  '专注':'Focus','短休':'Break','长休':'Long break','阶段':'Phase',
  '起身活动':'Stand up','坐久了，起来活动一下吧':"You've been sitting a while. Get up and move around.",'喝水':'Water','该喝口水了':'Time for a drink of water.',
  '专注结束，好好休息一下':'Focus done. Take a long break.','专注结束，休息一下':'Focus done. Take a short break.','休息结束，开始专注吧':'Break over. Time to focus.',
  '减少':'Decrease','增加':'Increase','这一轮的进度：满了就长休':'Progress in this cycle. When it is full, a long break comes.',
  '直接进入下一段':'Go straight to the next phase','跳过':'Skip','这一段从头开始':'Restart this phase','空格 开始 / 暂停':'Space: start / pause',
  '时长':'Durations','分钟':'min','间隔':'Every','个专注后长休':'sessions','休息提醒':'Break reminders','页面开着时提醒':'only while the app is open',
  '今天完成 {n} 个':'{n} done today','今天还没有完成':'None done yet today','下次 {time}':'Next at {time}',
  '系统通知已被拦截':'Notifications are blocked','系统通知：开':'System notifications: on','系统通知：关':'System notifications: off',
  '专注中 {t}':'Focusing {t}','休息中 {t}':'On a break {t}','已暂停 · {phase} {t}':'Paused · {phase} {t}'
 },
 ja:{
  '番茄钟':'集中タイマー','专注与休息，到点提醒':'集中と休憩を時間でお知らせ',
  '专注':'集中','短休':'小休憩','长休':'長休憩','阶段':'フェーズ',
  '起身活动':'席を立つ','坐久了，起来活动一下吧':'座りっぱなしです。少し体を動かしましょう','喝水':'水分補給','该喝口水了':'水を飲みましょう',
  '专注结束，好好休息一下':'集中おわり。しっかり休みましょう','专注结束，休息一下':'集中おわり。ひと休みしましょう','休息结束，开始专注吧':'休憩おわり。集中しましょう',
  '减少':'減らす','增加':'増やす','这一轮的进度：满了就长休':'このサイクルの進み具合。いっぱいになると長休憩です',
  '直接进入下一段':'次のフェーズへ進みます','跳过':'次へ','这一段从头开始':'このフェーズを最初から','空格 开始 / 暂停':'スペース：スタート / 一時停止',
  '时长':'時間','分钟':'分','间隔':'サイクル','个专注后长休':'回で長休憩','休息提醒':'休憩リマインダー','页面开着时提醒':'アプリを開いている間だけ',
  '今天完成 {n} 个':'今日 {n} 回完了','今天还没有完成':'今日はまだ完了なし','下次 {time}':'次は {time}',
  '系统通知已被拦截':'通知はブロックされています','系统通知：开':'システム通知：オン','系统通知：关':'システム通知：オフ',
  '专注中 {t}':'集中 {t}','休息中 {t}':'休憩中 {t}','已暂停 · {phase} {t}':'一時停止中 · {phase} {t}'
 }
})
if(typeof module!=='undefined'&&module.exports)module.exports={load,check,remain,full,STEPS}
})()
