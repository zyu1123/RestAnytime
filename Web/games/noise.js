// 白噪音：全部用 Web Audio 现场合成，没有音频文件。
// 声音引擎放在模块里，离开这一页也继续播放；只有老板键会让它立刻停下（老板键关掉后自动接着放）。
;(()=>{
"use strict"
// ---------- 像素图标（16×16） ----------
// 三种噪声画成“频谱柱”：白噪平、粉噪往高处慢慢变低、褐噪掉得很快
function bars(h,c){
 const rows=['................','.##############.']
 for(let y=2;y<14;y++){
  let r='.#'
  for(let x=2;x<14;x++){
   const k=x===3||x===4?0:x===7||x===8?1:x===11||x===12?2:-1
   r+=k>=0&&13-y<h[k]?(13-y===h[k]-1?'#':c):'w'
  }
  rows.push(r+'#.')
 }
 rows.push('.##############.','................')
 return rows
}
const ICON={
 white:bars([9,9,9],'m'),
 pink:bars([10,7,5],'r'),
 brown:bars([10,5,2],'y'),
 rain:[
  '................',
  '......####......',
  '.....#wwww#.....',
  '...###wwwww##...',
  '..#wwwwwwwwww#..',
  '.#wwwwwwwwwwww#.',
  '.#wwwwwwwwwwww#.',
  '..############..',
  '................',
  '...b....b....b..',
  '...b....b....b..',
  '.....b....b.....',
  '.....b....b.....',
  '..b....b....b...',
  '..b....b....b...',
  '................'],
 wind:[
  '................',
  '................',
  '.........###....',
  '............#...',
  '.###########.#..',
  '............#...',
  '..........##....',
  '................',
  '..#########.....',
  '...........#..g.',
  '.###......#..ggg',
  '....#######.ggg.',
  '.............g..',
  '................',
  '................',
  '................'],
 wave:[
  '................',
  '................',
  '.......####.....',
  '.....##wwww##...',
  '....#bbbbbbbb#..',
  '...#bbbbb###bb#.',
  '...#bbbb#...#b#.',
  '..#bbbb#....##..',
  '..#bbbb#........',
  '.#bbbbbb#.......',
  '#bbbbbbbbb##..##',
  'bbbbbbbbbbbb##bb',
  'bwwbbbbbwwbbbbbb',
  'bbbbbbbbbbbbbbbb',
  'bbbbbbbbbbbbbbbb',
  '................'],
 fire:[
  '................',
  '.......#........',
  '......#r#.......',
  '.....#rr#..#....',
  '.....#rr##r#....',
  '....#rrryrr#....',
  '...#rryyyyrr#...',
  '...#ryyyyyyr#...',
  '...#ryywwyyr#...',
  '....#ryyyyr#....',
  '..############..',
  '..#mmmmmmmmmm#..',
  '..############..',
  '.#mmmm#..#mmmm#.',
  '.######..######.',
  '................'],
 stream:[
  '................',
  '................',
  '..ggg......ggg..',
  '.gggggg..ggggggg',
  'bbbbbbbbbbbbbbbb',
  'bbwwbbbbbbbbwwbb',
  'bbbbbb###bbbbbbb',
  'bbbbb#mmm#bbbbbb',
  'bbbb#mmmmm#bwwbb',
  'bbwwb#####bbbbbb',
  'bbbbbbbbbbbbbbbb',
  'bbbbbbbbwwbbbbbb',
  'ggggggbbbbbbgggg',
  '.ggggggggggggg..',
  '................',
  '................']
}
const PLAY=['............','...#........','...##.......','...###......','...####.....','...#####....','...#####....','...####.....','...###......','...##.......','...#........','............']
const PAUSE=['............','............','...##..##...','...##..##...','...##..##...','...##..##...','...##..##...','...##..##...','...##..##...','...##..##...','............','............']

// gain：按实测把各声道的响度拉到差不多（白噪听着最刺耳，压低一点；褐噪低频多，抬高一点）
const CH=[
 {id:'white',name:'白噪',gain:1.7},
 {id:'pink',name:'粉噪',gain:2.1},
 {id:'brown',name:'褐噪',gain:2.8},
 {id:'rain',name:'雨声',gain:2.7},
 {id:'wind',name:'风声',gain:7.4},
 {id:'wave',name:'海浪',gain:2.8},
 {id:'fire',name:'篝火',gain:3.8},
 {id:'stream',name:'溪流',gain:2.2}
]
const BY=Object.fromEntries(CH.map(c=>[c.id,c]))
const TIMERS=[[0,'不定时'],[15,'15 分'],[30,'30 分'],[60,'60 分']]
const FADE=60000
// 模块里的文字（主页状态、定时结束的提示）在用到的时候才翻译
const t=(s,v)=>RestAnytime.t(s,v,'noise')

// ---------- 设置（存档） ----------
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{}
const pct=(v,f)=>Number.isInteger(v)&&v>=0&&v<=100?v:f
function loadCfg(){
 const d=obj(RestAnytime.store.get('noise',null)),on=obj(d.on),vol=obj(d.vol)
 const out={on:{},vol:{},master:pct(d.master,70),timer:TIMERS.some(t=>t[0]===d.timer)?d.timer:0}
 for(const c of CH){out.on[c.id]=on[c.id]===true;out.vol[c.id]=pct(vol[c.id],60)}
 return out
}
let cfg=loadCfg()
const saveCfg=()=>RestAnytime.store.set('noise',cfg)

// ---------- 声音引擎 ----------
const A={ctx:null,master:null,ch:{},buf:{},playing:false,bossHeld:false,sleepEnd:0,api:null,subs:new Set(),parkTimer:0}
const notify=()=>{for(const f of A.subs){try{f()}catch(e){console.error(e)}}}
const isBoss=()=>!!(A.api&&A.api.isBoss())

// 生成可以无缝循环的缓冲区：多算一小段，再把结尾交叉淡入到开头
function loopBuf(secs,sr,fill,chans=2){
 const N=Math.floor(secs*sr),F=Math.floor(.3*sr)
 const buf=A.ctx.createBuffer(chans,N,sr)
 for(let c=0;c<chans;c++){
  const tmp=new Float32Array(N+F)
  fill(tmp,c,sr)
  let sum=0,peak=0
  for(let i=0;i<N+F;i++){sum+=tmp[i]*tmp[i];const a=Math.abs(tmp[i]);if(a>peak)peak=a}
  const k=Math.min(.15/Math.sqrt(sum/(N+F)||1),.98/(peak||1))
  const out=buf.getChannelData(c)
  for(let i=0;i<N;i++)out[i]=tmp[i]*k
  for(let i=0;i<F;i++){const a=i/F;out[i]=(tmp[i]*Math.sqrt(a)+tmp[N+i]*Math.sqrt(1-a))*k}
 }
 return buf
}
const rnd=()=>Math.random()*2-1
// 一阶低通的系数
const lpk=(fc,sr)=>Math.exp(-2*Math.PI*fc/sr)
function pinkFill(d){
 let b0=0,b1=0,b2=0,b3=0,b4=0,b5=0,b6=0
 for(let i=0;i<d.length;i++){
  const w=rnd()
  b0=.99886*b0+w*.0555179;b1=.99332*b1+w*.0750759;b2=.969*b2+w*.153852
  b3=.8665*b3+w*.3104856;b4=.55*b4+w*.5329522;b5=-.7616*b5-w*.016898
  d[i]=b0+b1+b2+b3+b4+b5+b6+w*.5362;b6=w*.115926
 }
}
function brownFill(d){
 let b=0
 for(let i=0;i<d.length;i++){b=(b+.02*rnd())/1.02;d[i]=b}
}
// 往 d 里叠一个短促的衰减噪声（噼啪、雨点）
function burst(d,at,amp,tau,sr,bright){
 const n=Math.min(d.length-at,Math.ceil(tau*sr*6))
 let prev=0
 for(let i=0;i<n;i++){
  const w=rnd(),v=bright?w-prev:w
  prev=w
  d[at+i]+=v*amp*Math.exp(-i/(tau*sr))
 }
}
const GEN={
 white:sr=>loopBuf(4,sr,d=>{for(let i=0;i<d.length;i++)d[i]=rnd()}),
 pink:sr=>loopBuf(5,sr,pinkFill),
 brown:sr=>loopBuf(6,sr,brownFill),
 // 雨：沙沙的底噪 + 每秒上百个小雨点，偶尔几声清脆的滴答
 rain:sr=>loopBuf(6,sr,(d)=>{
  const k1=lpk(5500,sr),k2=lpk(700,sr)
  let a=0,b=0
  for(let i=0;i<d.length;i++){const w=rnd();a=a*k1+(1-k1)*w;b=b*k2+(1-k2)*w;d[i]=(a-b)*.9}
  const drops=Math.floor(d.length/sr*140)
  for(let j=0;j<drops;j++){
   const at=Math.floor(Math.random()*d.length),r=Math.random()
   burst(d,at,.04+.5*r*r*r,(.15+Math.random()*.9)/1000,sr,true)
  }
  const plinks=Math.floor(d.length/sr*6)
  for(let j=0;j<plinks;j++){
   const at=Math.floor(Math.random()*d.length),f=1800+Math.random()*2800,tau=.004+Math.random()*.006,amp=.05+Math.random()*.08
   const n=Math.min(d.length-at,Math.ceil(tau*sr*5))
   for(let i=0;i<n;i++)d[at+i]+=Math.sin(2*Math.PI*f*i/sr)*amp*Math.exp(-i/(tau*sr))
  }
 }),
 // 海浪：两道浪一个循环（19 秒），涨上来越来越亮，拍下去之后慢慢退
 wave:()=>loopBuf(19,22050,(d,c,sr)=>{
  const waves=[[0,9],[9,10]],T=19
  const env=t=>{
   t%=T
   let e=.1
   for(const [s,len] of waves){
    for(const off of [0,T]){
     const u=(t+off-s)/len
     if(u<0||u>1.4)continue
     const v=u<.38?(u/.38)**2.2:Math.exp(-(u-.38)*4.2)
     e=Math.max(e,.1+.9*v)
    }
   }
   return e
  }
  let y=0,b=0
  const delay=c?.25:0
  for(let i=0;i<d.length;i++){
   const e=env(i/sr+delay),k=lpk(160+2600*e*e,sr),w=rnd()
   y=y*k+(1-k)*w
   b=(b+.02*w)/1.02
   d[i]=y*e*1.6+b*(.5+.8*e)
  }
 }),
 // 篝火：低低的呼呼声 + 一阵一阵的噼啪
 fire:sr=>loopBuf(8,sr,(d,c)=>{
  let b=0,h=0
  const kh=lpk(2500,sr)
  for(let i=0;i<d.length;i++){const w=rnd();b=(b+.02*w)/1.02;h=h*kh+(1-kh)*w;d[i]=b*1.6+h*.05}
  const events=Math.floor(d.length/sr*7)
  for(let j=0;j<events;j++){
   let at=Math.floor(Math.random()*d.length)
   const pops=Math.random()<.35?2+Math.floor(Math.random()*5):1
   for(let p=0;p<pops&&at<d.length;p++){
    const r=Math.random(),side=c?Math.random():1-Math.random()*.5
    burst(d,at,(.15+.85*r*r)*(.5+.5*side),(.25+Math.random()*2.2)/1000,sr,true)
    at+=Math.floor((.004+Math.random()*.04)*sr)
   }
  }
 }),
 // 溪流：水声底噪 + 很多小水泡（音高往上滑的短音）
 stream:sr=>loopBuf(7,sr,(d,c)=>{
  const k1=lpk(2800,sr),k2=lpk(350,sr)
  let a=0,b=0
  const T=d.length/sr
  for(let i=0;i<d.length;i++){
   const w=rnd();a=a*k1+(1-k1)*w;b=b*k2+(1-k2)*w
   d[i]=(a-b)*(.55+.12*Math.sin(2*Math.PI*i/sr/T*3+c))
  }
  const n=Math.floor(T*38)
  for(let j=0;j<n;j++){
   const at=Math.floor(Math.random()*d.length),r=Math.random()
   const f0=320+r*r*1300,dur=.015+Math.random()*.05,amp=.03+.16*Math.random()**2
   const len=Math.min(d.length-at,Math.floor(dur*sr))
   let ph=0
   for(let i=0;i<len;i++){
    const t=i/sr
    ph+=2*Math.PI*f0*(1+.9*t/dur)/sr
    d[at+i]+=Math.sin(ph)*amp*Math.min(1,t/.002)*Math.exp(-t/(dur*.35))
   }
  }
 })
}
const buf=id=>{
 const key=id==='wind'?'pink':id
 return A.buf[key]||(A.buf[key]=GEN[key](A.ctx.sampleRate))
}

function ensureCtx(){
 if(A.ctx)return true
 const AC=window.AudioContext||window.webkitAudioContext
 if(!AC)return false
 try{
  A.ctx=new AC()
  A.master=A.ctx.createGain();A.master.gain.value=0
  // 末端一个限幅器：几种声音叠在一起开到最大也不会爆音
  const lim=A.ctx.createDynamicsCompressor()
  lim.threshold.value=-3;lim.knee.value=0;lim.ratio.value=20;lim.attack.value=.002;lim.release.value=.2
  A.master.connect(lim);lim.connect(A.ctx.destination)
  return true
 }catch{A.ctx=null;return false}
}
const volGain=id=>(cfg.vol[id]/100)**2*BY[id].gain
function fadeFactor(){
 if(!A.sleepEnd)return 1
 return Math.max(0,Math.min(1,(A.sleepEnd-Date.now())/FADE))
}
function applyMaster(fast){
 if(!A.ctx)return
 const v=A.playing&&!A.bossHeld?(cfg.master/100)**2*fadeFactor():0
 A.master.gain.setTargetAtTime(v,A.ctx.currentTime,fast?.02:.12)
}
function startChannel(id){
 if(A.ch[id]||!A.ctx)return
 const ctx=A.ctx,t=ctx.currentTime,stoppers=[]
 const g=ctx.createGain();g.gain.value=volGain(id);g.connect(A.master)
 const source=()=>{
  const s=ctx.createBufferSource(),b=buf(id)
  s.buffer=b;s.loop=true;s.start(t,Math.random()*b.duration)
  stoppers.push(s)
  return s
 }
 const lfo=(hz,depth,param)=>{
  const o=ctx.createOscillator(),k=ctx.createGain()
  o.frequency.value=hz;k.gain.value=depth
  o.connect(k);k.connect(param);o.start(t)
  stoppers.push(o)
 }
 if(id==='wind'){
  // 风：粉噪过一个带通，中心频率和音量都被几只很慢的正弦波推来推去
  const s=source(),bp=ctx.createBiquadFilter(),amp=ctx.createGain()
  bp.type='bandpass';bp.frequency.value=520;bp.Q.value=1.1
  amp.gain.value=.65
  s.connect(bp);bp.connect(amp);amp.connect(g)
  lfo(.083,260,bp.frequency);lfo(.031,140,bp.frequency)
  lfo(.057,.3,amp.gain);lfo(.127,.12,amp.gain)
 }else if(id==='rain'){
  const s=source(),lp=ctx.createBiquadFilter()
  lp.type='lowpass';lp.frequency.value=7000
  s.connect(lp);lp.connect(g)
 }else source().connect(g)
 A.ch[id]={g,stoppers}
}
function stopChannel(id){
 const c=A.ch[id]
 if(!c)return
 delete A.ch[id]
 const t=A.ctx.currentTime
 c.g.gain.setTargetAtTime(0,t,.03)
 for(const s of c.stoppers){try{s.stop(t+.2)}catch{}}
 setTimeout(()=>{try{c.g.disconnect()}catch{}},400)
}
const anyOn=()=>CH.some(c=>cfg.on[c.id])
function play(){
 if(isBoss()||!ensureCtx())return
 if(!anyOn()){cfg.on.rain=true;saveCfg()}
 clearTimeout(A.parkTimer)
 A.playing=true;A.bossHeld=false
 for(const c of CH)if(cfg.on[c.id])startChannel(c.id)
 A.sleepEnd=cfg.timer?Date.now()+cfg.timer*60000:0
 if(A.ctx.state!=='running')A.ctx.resume().catch(()=>{})
 applyMaster()
 notify()
}
function stop(){
 A.playing=false;A.sleepEnd=0;A.bossHeld=false
 applyMaster(true)
 // 停下来以后把整个音频线程挂起，不占 CPU
 clearTimeout(A.parkTimer)
 A.parkTimer=setTimeout(()=>{if(!A.playing&&A.ctx)A.ctx.suspend().catch(()=>{})},250)
 notify()
}
function toggle(id){
 cfg.on[id]=!cfg.on[id];saveCfg()
 if(cfg.on[id]){
  if(!A.playing){play();return}
  startChannel(id)
 }else{
  if(A.ctx)stopChannel(id)
  if(A.playing&&!anyOn()){stop();return}
 }
 notify()
}
// 老板键：立刻挂起；关掉老板键后如果原来在放就接着放
function bossCheck(){
 if(!A.ctx)return
 const boss=isBoss()
 if(boss&&A.playing&&!A.bossHeld){
  A.bossHeld=true
  A.master.gain.cancelScheduledValues(A.ctx.currentTime)
  A.master.gain.setValueAtTime(0,A.ctx.currentTime)
  A.ctx.suspend().catch(()=>{})
 }else if(!boss&&A.bossHeld){
  A.bossHeld=false
  if(A.playing){A.ctx.resume().catch(()=>{});applyMaster()}
 }
}
// 后台心跳：老板键 + 定时停止（最后一分钟慢慢变小）
function beat(){
 if(!A.ctx)return
 bossCheck()
 if(A.playing&&A.sleepEnd){
  if(Date.now()>=A.sleepEnd){
   stop()
   if(A.api)A.api.toast(t('白噪音定时结束，已停止'),{go:'noise',sound:false,ms:4000})
  }else if(A.sleepEnd-Date.now()<FADE+1000&&!A.bossHeld)applyMaster()
 }
}
const clock=ms=>{
 const s=Math.max(0,Math.ceil(ms/1000))
 return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')
}

// ---------- 界面 ----------
function mount(root,api){
 A.api=api
 const el=document.createElement('div')
 el.className='nz'
 el.innerHTML=
  '<div class="nz-top">'+
   '<button class="btn big primary nz-play"></button>'+
   '<label class="nz-master"><span class="g-label">'+t('总音量')+'</span><input type="range" min="0" max="100" step="1" aria-label="'+t('总音量')+'"></label>'+
  '</div>'+
  '<div class="nz-timer"><span class="g-label">'+t('定时')+'</span><div class="seg" role="tablist" aria-label="'+t('定时停止')+'">'+
   TIMERS.map(([m,n])=>'<button role="tab" data-min="'+m+'">'+t(n)+'</button>').join('')+'</div><span class="nz-left"></span></div>'+
  '<div class="nz-grid">'+CH.map(c=>
   '<div class="nz-ch" data-id="'+c.id+'">'+
    '<button class="nz-tog" aria-pressed="false">'+api.icon(ICON[c.id],48)+'<b>'+t(c.name)+'</b><i class="nz-eq"><s></s><s></s><s></s></i></button>'+
    '<input type="range" min="0" max="100" step="1" aria-label="'+t('{name} 音量',{name:t(c.name)})+'">'+
   '</div>').join('')+'</div>'+
  '<p class="nz-help">'+t('点声音开关 · 可以几种叠着放 · 去别的页面也会接着放')+'</p>'
 root.append(el)
 const q=s=>el.querySelector(s)
 const playBtn=q('.nz-play'),masterIn=q('.nz-master input'),left=q('.nz-left')
 const setFill=inp=>inp.style.setProperty('--p',inp.value+'%')

 function paint(){
  playBtn.innerHTML=api.icon(A.playing?PAUSE:PLAY,24)+'<span>'+t(A.playing?'暂停':'播放')+'</span>'
  playBtn.classList.toggle('primary',!A.playing)
  playBtn.setAttribute('aria-pressed',String(A.playing))
  el.classList.toggle('on',A.playing)
  for(const c of el.querySelectorAll('.nz-ch')){
   const id=c.dataset.id,on=cfg.on[id]
   c.classList.toggle('on',on)
   c.querySelector('.nz-tog').setAttribute('aria-pressed',String(on))
   const r=c.querySelector('input')
   if(document.activeElement!==r)r.value=cfg.vol[id]
   setFill(r)
  }
  if(document.activeElement!==masterIn)masterIn.value=cfg.master
  setFill(masterIn)
  for(const b of el.querySelectorAll('.nz-timer button'))b.setAttribute('aria-selected',String(+b.dataset.min===cfg.timer))
  paintLeft()
 }
 function paintLeft(){
  const s=A.playing&&A.sleepEnd?t('还剩 {t}',{t:clock(A.sleepEnd-Date.now())}):cfg.timer?t('播放后 {n} 分钟停',{n:cfg.timer}):''
  if(left.textContent!==s)left.textContent=s
 }
 el.addEventListener('click',e=>{
  const t=e.target
  if(t.closest('.nz-play')){A.playing?stop():play();return}
  const tog=t.closest('.nz-tog')
  if(tog){toggle(tog.closest('.nz-ch').dataset.id);return}
  const tb=t.closest('.nz-timer [data-min]')
  if(tb){
   cfg.timer=+tb.dataset.min;saveCfg()
   A.sleepEnd=A.playing&&cfg.timer?Date.now()+cfg.timer*60000:0
   applyMaster();paint()
  }
 })
 el.addEventListener('input',e=>{
  const t=e.target
  if(t.type!=='range')return
  setFill(t)
  const v=Math.max(0,Math.min(100,Math.round(+t.value)))
  if(t===masterIn){cfg.master=v;applyMaster()}
  else{
   const id=t.closest('.nz-ch').dataset.id
   cfg.vol[id]=v
   if(A.ch[id])A.ch[id].g.gain.setTargetAtTime(volGain(id),A.ctx.currentTime,.05)
  }
  saveCfg()
 })
 function onKey(e){
  if(e.key!==' '||e.metaKey||e.ctrlKey||e.altKey||e.repeat)return
  if(e.target instanceof Element&&e.target.closest('button,input'))return
  e.preventDefault()
  A.playing?stop():play()
 }
 document.addEventListener('keydown',onKey)
 A.subs.add(paint)
 const timer=setInterval(paintLeft,1000)
 paint()
 return{
  pause(why){if(why==='boss')bossCheck()},
  resume(){bossCheck()},
  unmount(){
   // 不停声音：只拆掉界面
   A.subs.delete(paint)
   clearInterval(timer)
   document.removeEventListener('keydown',onKey)
  }
 }
}

RestAnytime.register({
 id:'noise',cat:'tool',name:'白噪音',desc:'雨声、海浪、篝火，可叠加',
 icon:[
  '................',
  '................',
  '......#.........',
  '.....##.....b...',
  '....###...b..b..',
  '.#####..b..b.b..',
  '.#####...b.b..b.',
  '.#####...b.b..b.',
  '.#####...b.b..b.',
  '.#####..b..b.b..',
  '....###...b..b..',
  '.....##.....b...',
  '......#.........',
  '................',
  '................',
  '................'],
 status(){
  if(!A.playing)return ''
  const names=CH.filter(c=>cfg.on[c.id]).map(c=>t(c.name))
  if(!names.length)return ''
  let s=t('正在播放：{list}',{list:names.length>3?t('{list} 等 {n} 种',{list:names.slice(0,3).join(' + '),n:names.length,more:names.length-3}):names.join(' + ')})
  if(A.sleepEnd)s+=' · '+t('剩 {n} 分',{n:Math.max(1,Math.ceil((A.sleepEnd-Date.now())/60000))})
  return s
 },
 background(api){
  A.api=api
  api.beat(beat,()=>A.playing?A.sleepEnd:0,200)
 },
 mount
})
RestAnytime.strings('noise',{
 en:{
  '白噪音':'Ambient Sound','雨声、海浪、篝火，可叠加':'Rain, waves, campfire and more, mixed as you like',
  '白噪':'White','粉噪':'Pink','褐噪':'Brown','雨声':'Rain','风声':'Wind','海浪':'Waves','篝火':'Campfire','溪流':'Stream',
  '不定时':'No timer','15 分':'15 min','30 分':'30 min','60 分':'60 min',
  '总音量':'Volume','定时':'Timer','定时停止':'Sleep timer','{name} 音量':'{name} volume','播放':'Play',
  '点声音开关 · 可以几种叠着放 · 去别的页面也会接着放':'Click a sound to turn it on or off · Mix several · Keeps playing on other pages',
  '还剩 {t}':'{t} left','播放后 {n} 分钟停':'Stops {n} min after you press play',
  '白噪音定时结束，已停止':'Ambient Sound timer is up. Playback stopped.',
  '正在播放：{list}':'Playing: {list}','{list} 等 {n} 种':'{list} and {more} more','剩 {n} 分':'{n} min left'
 },
 ja:{
  '白噪音':'環境音','雨声、海浪、篝火，可叠加':'雨・波・たき火など、重ねて流せます',
  '白噪':'ホワイト','粉噪':'ピンク','褐噪':'ブラウン','雨声':'雨','风声':'風','海浪':'波','篝火':'たき火','溪流':'小川',
  '不定时':'タイマーなし','15 分':'15 分','30 分':'30 分','60 分':'60 分',
  '总音量':'全体の音量','定时':'タイマー','定时停止':'オフタイマー','{name} 音量':'{name}の音量','播放':'再生',
  '点声音开关 · 可以几种叠着放 · 去别的页面也会接着放':'音をクリックでオン・オフ · いくつでも重ねられます · 他のページに移っても流れ続けます',
  '还剩 {t}':'残り {t}','播放后 {n} 分钟停':'再生から {n} 分で停止',
  '白噪音定时结束，已停止':'環境音のタイマーが終わり、停止しました',
  '正在播放：{list}':'再生中：{list}','{list} 等 {n} 种':'{list} など {n} 種','剩 {n} 分':'残り {n} 分'
 }
})
})()
