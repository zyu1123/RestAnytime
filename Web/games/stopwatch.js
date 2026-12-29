// 秒表计时：计次秒表 + 倒计时。都按绝对时间存，切到别的页面、刷新都接着走；倒计时到点由 background() 提醒。
;(()=>{
"use strict"
const ID='stopwatch',MAXLAPS=99,BLOCKS=20
const PRESETS=[1,3,5,10,25]
const pad=n=>String(n).padStart(2,'0')
// 秒表：分:秒.百分秒，满一小时前面加小时
const swText=ms=>{
 const cs=Math.floor(ms/10),s=Math.floor(cs/100),h=Math.floor(s/3600)
 return (h?h+':':'')+pad(Math.floor(s/60)%60)+':'+pad(s%60)+'.'+pad(cs%100)
}
// 倒计时：向上取整到秒
const cdText=ms=>{
 const s=Math.ceil(ms/1000),h=Math.floor(s/3600)
 return (h?h+':':'')+pad(Math.floor(s/60)%60)+':'+pad(s%60)
}
const num=(v,lo,hi)=>Number.isFinite(v)&&v>=lo&&v<=hi
// 模块里的文字（主页状态、到点提示）在用到的时候才翻译
const t=(s,v)=>RestAnytime.t(s,v,ID)

function load(){
 const o=RestAnytime.store.get(ID,null)
 const d=o&&typeof o==='object'&&!Array.isArray(o)?o:{}
 const w=d.sw&&typeof d.sw==='object'?d.sw:{},c=d.cd&&typeof d.cd==='object'?d.cd:{}
 const sw={start:num(w.start,1,1e15)?w.start:0,acc:num(w.acc,0,1e12)?w.acc:0,laps:[]}
 if(Array.isArray(w.laps)){
  let prev=0
  for(const t of w.laps.slice(0,MAXLAPS)){if(!num(t,prev,1e12))break;sw.laps.push(t);prev=t}
 }
 const cd={
  dur:num(c.dur,1000,600*60000)?Math.round(c.dur/1000)*1000:5*60000,
  end:num(c.end,1,1e15)?c.end:0,
  left:num(c.left,0,600*60000)?c.left:-1,
  ring:num(c.ring,1,1e15)?c.ring:0
 }
 if(cd.end)cd.left=-1
 return{tab:d.tab==='cd'?'cd':'sw',sw,cd}
}
const save=s=>RestAnytime.store.set(ID,s)
const swNow=(sw,now)=>sw.acc+(sw.start?Math.max(0,now-sw.start):0)
const cdLeft=(cd,now)=>cd.end?Math.max(0,cd.end-now):cd.left>=0?cd.left:cd.dur

// 倒计时到点：先写存档再提醒，刷新不会重复
function check(api){
 const s=load(),now=Date.now()
 if(!s.cd.end||now<s.cd.end)return s
 const ended=s.cd.end
 s.cd.end=0;s.cd.left=-1;s.cd.ring=ended
 save(s)
 if(api&&now-ended<5*60000){
  const text=t('倒计时结束（{t}）',{t:cdText(s.cd.dur)})
  api.toast(text,{go:ID,ms:12000,sound:false})
  api.notice.show(t('倒计时'),text)
  api.sfx('win')
 }
 return s
}

function mount(root,api){
 const el=document.createElement('div')
 el.className='stw'
 el.innerHTML=
  '<div class="seg stw-tabs" role="tablist" aria-label="'+t('模式')+'"><button role="tab" data-tab="sw">'+t('秒表')+'</button><button role="tab" data-tab="cd">'+t('倒计时')+'</button></div>'+
  '<section class="stw-pane" data-pane="sw">'+
   '<div class="stw-read" role="timer"><span class="stw-big"></span><small class="stw-sub"></small></div>'+
   '<div class="stw-ctl"><button class="btn stw-left"></button><button class="btn stw-right"></button></div>'+
   '<ol class="stw-laps" aria-label="'+t('计次')+'"></ol>'+
   '<p class="stw-help">'+t('空格 开始 / 停止 · L 计次 · R 重置')+'</p>'+
  '</section>'+
  '<section class="stw-pane" data-pane="cd" hidden>'+
   '<div class="stw-read" role="timer"><span class="stw-big"></span><small class="stw-sub"></small>'+
    '<div class="stw-bar" aria-hidden="true">'+'<i></i>'.repeat(BLOCKS)+'</div></div>'+
   '<div class="stw-presets">'+PRESETS.map(m=>'<button class="btn" data-m="'+m+'" aria-label="'+t(m===1?'1 分钟':'{m} 分钟',{m})+'">'+t('{m}分',{m})+'</button>').join('')+'</div>'+
   '<div class="stw-custom"><span>'+t('自定')+'</span><input class="stw-in" type="number" min="0" max="599" inputmode="numeric" data-u="m" aria-label="'+t('分钟')+'"><span>'+t('分')+'</span>'+
    '<input class="stw-in" type="number" min="0" max="59" inputmode="numeric" data-u="s" aria-label="'+t('秒')+'"><span>'+t('秒')+'</span></div>'+
   '<div class="stw-ctl"><button class="btn stw-left"></button><button class="btn stw-right"></button></div>'+
   '<p class="stw-help">'+t('空格 开始 / 暂停 · R 重置')+'</p>'+
  '</section>'
 root.append(el)
 const q=s=>el.querySelector(s)
 const pane={sw:q('[data-pane=sw]'),cd:q('[data-pane=cd]')}
 const lapsEl=q('.stw-laps'),blocks=[...q('.stw-bar').children]
 const ins={m:q('[data-u=m]'),s:q('[data-u=s]')}
 let raf=0,tmo=0,live=true,shown={}
 const put=(k,node,v,prop='textContent')=>{if(shown[k]!==v){shown[k]=v;node[prop]=v}}

 function act(fn){const s=load(),now=Date.now();fn(s,now);save(s);paint()}
 // ----- 秒表 -----
 function swMain(){act((s,now)=>{
  const w=s.sw
  if(w.start){w.acc=swNow(w,now);w.start=0;api.sfx('erase')}
  else{w.start=now;api.sfx('tap')}
 })}
 function swSide(){act((s,now)=>{
  const w=s.sw
  if(w.start){if(w.laps.length<MAXLAPS){w.laps.push(swNow(w,now));api.sfx('note')}}
  else if(w.acc){w.acc=0;w.laps=[];api.sfx('erase')}
 })}
 // ----- 倒计时 -----
 function cdMain(){act((s,now)=>{
  const c=s.cd
  c.ring=0
  if(c.end){c.left=Math.max(0,c.end-now);c.end=0;api.sfx('erase')}
  else{
   c.end=now+cdLeft(c,now);c.left=-1;api.sfx('tap')
   if(api.native&&api.notice.state()==='default')api.notice.ask() // 应用的窗口常常关着，到点靠系统通知
  }
 })}
 function cdReset(){act(s=>{s.cd.end=0;s.cd.left=-1;s.cd.ring=0;api.sfx('erase')})}
 function setDur(ms){act(s=>{
  s.cd.dur=Math.max(1000,Math.min(599*60000+59000,ms))
  s.cd.end=0;s.cd.left=-1;s.cd.ring=0
 })}

 // ----- 绘制 -----
 function paint(){
  const now=Date.now()
  let s=load()
  if(s.cd.end&&now>=s.cd.end)s=check(api)
  for(const b of el.querySelectorAll('.stw-tabs button'))b.setAttribute('aria-selected',String(b.dataset.tab===s.tab))
  pane.sw.hidden=s.tab!=='sw';pane.cd.hidden=s.tab!=='cd'
  // 秒表
  const w=s.sw,t=swNow(w,now),P=pane.sw
  put('swbig',P.querySelector('.stw-big'),swText(t))
  put('swsub',P.querySelector('.stw-sub'),w.start?api.t('计时中'):t?api.t('已停止'):'')
  const L=P.querySelector('.stw-left'),R=P.querySelector('.stw-right')
  put('swl',L,api.t(w.start?'计次':'重置'))
  L.disabled=w.start?w.laps.length>=MAXLAPS:!t
  put('swr',R,api.t(w.start?'停止':t?'继续':'开始'))
  R.classList.toggle('stw-go',!w.start);R.classList.toggle('stw-stop',!!w.start)
  paintLaps(w,t)
  // 倒计时
  const c=s.cd,left=cdLeft(c,now),C=pane.cd,ring=!c.end&&c.left<0&&c.ring&&now-c.ring<60000
  put('cdbig',C.querySelector('.stw-big'),ring?'00:00':cdText(left))
  put('cdsub',C.querySelector('.stw-sub'),ring?api.t('时间到'):c.end?api.t('计时中'):c.left>=0?api.t('已暂停'):api.t('共 {t}',{t:cdText(c.dur)}))
  C.classList.toggle('stw-ring',!!ring)
  const fill=ring?0:left/c.dur,n=Math.ceil(fill*BLOCKS-1e-9)
  if(shown.bar!==n){shown.bar=n;blocks.forEach((b,i)=>{b.className=i<n?'on':''})}
  const idle=!c.end&&c.left<0
  const CL=C.querySelector('.stw-left'),CR=C.querySelector('.stw-right')
  put('cdl',CL,api.t('重置'));CL.disabled=idle&&!ring
  put('cdr',CR,api.t(c.end?'暂停':c.left>=0?'继续':'开始'))
  CR.classList.toggle('stw-go',!c.end);CR.classList.toggle('stw-stop',!!c.end)
  for(const b of C.querySelectorAll('[data-m]')){
   b.classList.toggle('on',c.dur===+b.dataset.m*60000)
   b.disabled=!!c.end
  }
  ins.m.disabled=ins.s.disabled=!!c.end
  const dm=String(Math.floor(c.dur/60000)),ds=pad(Math.floor(c.dur/1000)%60)
  if(document.activeElement!==ins.m&&ins.m.value!==dm)ins.m.value=dm
  if(document.activeElement!==ins.s&&ins.s.value!==ds)ins.s.value=ds
 }
 function paintLaps(w,t){
  const laps=w.laps
  const key=laps.length+'|'+(laps.length?swText(t-laps[laps.length-1]):'')
  if(shown.laps===key)return
  shown.laps=key
  if(!laps.length){lapsEl.innerHTML='';lapsEl.hidden=true;return}
  lapsEl.hidden=false
  const split=laps.map((v,i)=>v-(i?laps[i-1]:0))
  let fast=-1,slow=-1
  if(split.length>=2){
   fast=0;slow=0
   split.forEach((v,i)=>{if(v<split[fast])fast=i;if(v>split[slow])slow=i})
  }
  const row=(n,lap,total,cls,tag)=>'<li class="'+cls+'"><span>'+api.t('计次 {n}',{n})+'</span><em>'+tag+'</em><b>'+swText(lap)+'</b><small>'+swText(total)+'</small></li>'
  let h=row(laps.length+1,t-laps[laps.length-1],t,'stw-cur','')
  for(let i=laps.length-1;i>=0;i--)h+=row(i+1,split[i],laps[i],i===fast?'stw-fast':i===slow?'stw-slow':'',i===fast?api.t('最快'):i===slow?api.t('最慢'):'')
  lapsEl.innerHTML=h
 }
 function loop(){
  raf=tmo=0
  if(!live)return
  paint()
  const s=load()
  // 秒表在走时按帧刷新（百分秒），其余情况每 200 毫秒一次就够了
  if(s.tab==='sw'&&s.sw.start)raf=requestAnimationFrame(loop)
  else tmo=setTimeout(loop,200)
 }
 function stop(){cancelAnimationFrame(raf);clearTimeout(tmo);raf=tmo=0}
 function go(){stop();live=true;loop()}
 function fit(){
  const W=root.clientWidth,H=root.clientHeight
  if(!W||!H)return
  el.style.setProperty('--lh',Math.max(216,H-360)+'px')
  let w=Math.min(440,W-24)
  w-=(W-w)%2
  el.style.setProperty('--w',w+'px')
  el.style.setProperty('--bw',Math.max(6,Math.floor((w-4-4-4-(BLOCKS-1)*2-40)/BLOCKS))+'px')
 }

 // ----- 事件 -----
 q('.stw-tabs').addEventListener('click',e=>{
  const b=e.target.closest('[data-tab]')
  if(b)act(s=>{if(s.tab!==b.dataset.tab){s.tab=b.dataset.tab;api.sfx('tap')}})
  go()
 })
 pane.sw.querySelector('.stw-right').onclick=swMain
 pane.sw.querySelector('.stw-left').onclick=swSide
 pane.cd.querySelector('.stw-right').onclick=cdMain
 pane.cd.querySelector('.stw-left').onclick=cdReset
 q('.stw-presets').addEventListener('click',e=>{
  const b=e.target.closest('[data-m]')
  if(b){setDur(+b.dataset.m*60000);api.sfx('tap')}
 })
 q('.stw-custom').addEventListener('change',()=>{
  const m=Math.max(0,Math.min(599,Math.floor(+ins.m.value||0))),sec=Math.max(0,Math.min(59,Math.floor(+ins.s.value||0)))
  const ms=(m*60+sec)*1000
  if(ms>=1000)setDur(ms)
  else{ins.m.value='';ins.s.value='';paint()}
 })
 q('.stw-custom').addEventListener('keydown',e=>{if(e.key==='Enter'){e.target.blur()}})
 function onKey(e){
  if(e.metaKey||e.ctrlKey||e.altKey)return
  const t=e.target
  if(t instanceof Element&&t.closest('input,select,textarea'))return
  const k=e.key.toLowerCase(),s=load()
  if(k===' '){
   // 空格总是开始 / 暂停（焦点停在别的按钮上也一样，回车仍然按那个按钮）
   const btn=t instanceof Element&&t.closest('button')
   if(btn&&!el.contains(btn))return
   if(btn)btn.blur()
   e.preventDefault()
   if(!e.repeat)(s.tab==='sw'?swMain:cdMain)()
  }else if(k==='l'&&s.tab==='sw'&&s.sw.start)swSide()
  else if(k==='r'){
   if(s.tab==='sw'&&!s.sw.start)swSide()
   else if(s.tab==='cd')cdReset()
  }
 }
 document.addEventListener('keydown',onKey)
 window.addEventListener('resize',fit)
 fit();go()
 return{
  // 计时不停（存的是时刻）；老板键、标签页隐藏时只是不刷新画面
  pause(why){if(why!=='blur'){live=false;stop()}else if(!live)go()},
  resume(){go()},
  unmount(){
   live=false;stop()
   document.removeEventListener('keydown',onKey)
   window.removeEventListener('resize',fit)
  }
 }
}

RestAnytime.register({
 id:ID,cat:'tool',name:'秒表计时',desc:'计次秒表和倒计时',
 icon:[
  '................',
  '......####......',
  '.......##.......',
  '.......##...##..',
  '....########.##.',
  '..##wwwwwwww##..',
  '.#wwwwwrwwwwww#.',
  '.#wwwwwrwwwwww#.',
  '.#wwwwwrwwwwww#.',
  '.#w#wwwr##ww#w#.',
  '.#wwwwwwwwwwww#.',
  '.#wwwwwwwwwwww#.',
  '..#wwwwwwwwww#..',
  '...##wwwwww##...',
  '.....######.....',
  '................'],
 status(){
  const s=load(),now=Date.now()
  if(s.cd.end)return t('倒计时 {t}',{t:cdText(cdLeft(s.cd,now))})
  if(s.sw.start)return t('秒表 {t}',{t:swText(swNow(s.sw,now)).replace(/\.\d+$/,'')})
  if(s.cd.left>=0)return t('倒计时暂停 {t}',{t:cdText(s.cd.left)})
  return ''
 },
 mount,
 background(api){
  check(api)
  api.beat(()=>check(api),()=>load().cd.end)
 }
})
RestAnytime.strings(ID,{
 en:{
  '秒表计时':'Stopwatch','计次秒表和倒计时':'Stopwatch with laps, plus a countdown timer',
  '模式':'Mode','秒表':'Stopwatch','倒计时':'Timer','计次':'Lap','空格 开始 / 停止 · L 计次 · R 重置':'Space: start / stop · L: lap · R: reset',
  '1 分钟':'1 minute','{m} 分钟':'{m} minutes','{m}分':'{m}m','自定':'Custom','分钟':'Minutes','分':'min','秒':'sec',
  '空格 开始 / 暂停 · R 重置':'Space: start / pause · R: reset','计时中':'Running','已停止':'Stopped','停止':'Stop','时间到':"Time's up",'共 {t}':'Set for {t}',
  '计次 {n}':'Lap {n}','最快':'Fastest','最慢':'Slowest','倒计时结束（{t}）':'Timer done ({t})',
  '倒计时 {t}':'Timer {t}','秒表 {t}':'Stopwatch {t}','倒计时暂停 {t}':'Timer paused {t}'
 },
 ja:{
  '秒表计时':'ストップウォッチ','计次秒表和倒计时':'ラップ付きストップウォッチとタイマー',
  '模式':'モード','秒表':'ストップウォッチ','倒计时':'タイマー','计次':'ラップ','空格 开始 / 停止 · L 计次 · R 重置':'スペース：スタート / ストップ · L：ラップ · R：リセット',
  '1 分钟':'1 分','{m} 分钟':'{m} 分','{m}分':'{m}分','自定':'カスタム','分钟':'分','分':'分','秒':'秒',
  '空格 开始 / 暂停 · R 重置':'スペース：スタート / 一時停止 · R：リセット','计时中':'計測中','已停止':'停止中','停止':'ストップ','时间到':'時間です','共 {t}':'{t} に設定',
  '计次 {n}':'ラップ {n}','最快':'最速','最慢':'最遅','倒计时结束（{t}）':'タイマー終了（{t}）',
  '倒计时 {t}':'タイマー {t}','秒表 {t}':'ストップウォッチ {t}','倒计时暂停 {t}':'タイマー一時停止 {t}'
 }
})
if(typeof module!=='undefined'&&module.exports)module.exports={load,check,swText,cdText,swNow,cdLeft}
})()
