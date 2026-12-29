// 飞行棋：2～4 家在同一台设备上玩，每家可以是玩家或电脑。规则和电脑的走法在 ludo-gen.js，骰子怎么翻滚、怎么画在 ludo-toss.js，
// 把翻滚播到棋盘上的是 lib/toss.js（和掷柶的木棍共用）。
;(()=>{
"use strict"
const L=LudoRules,Toss=LudoToss
const tr=(s,v)=>RestAnytime.t(s,v,'ludo')
const NAME=k=>tr(L.NAMES[k]) // L.NAMES 是中文原文（红方、黄方…），显示时翻译
const COL=['var(--red)','var(--yellow)','var(--blue)','var(--green)']
const SHORT=['红','黄','蓝','绿']
const ROLE={human:'玩家',cpu:'电脑',off:'空'}
const ROLES=['human','cpu','off']
const HOLD=450 // 骰子落稳后在棋盘上停多久再收走（毫秒）
const FIELD=8 // 掷骰子的场地（整个棋盘）宽几个单位；骰子的棱长 1.24 个单位
const tint=(k,n)=>'color-mix(in srgb,'+COL[k]+' '+n+'%,var(--panel))'

// ---------- 像素图：小飞机（机头朝上，按前进方向转 90° 的整数倍）和骰子 ----------
const PLANE=[
 '....##....',
 '...#cc#...',
 '...#ww#...',
 '.###cc###.',
 '#cccccccc#',
 '#cccccccc#',
 '.###cc###.',
 '...#cc#...',
 '..#cccc#..',
 '..######..']
function sprite(rows,fills,px,cls){
 let out=''
 rows.forEach((row,y)=>{
  for(let x=0;x<row.length;){
   const ch=row[x]
   let n=1
   while(row[x+n]===ch)n++
   if(fills[ch])out+='<rect x="'+x+'" y="'+y+'" width="'+n+'" height="1" fill="'+fills[ch]+'"/>'
   x+=n
  }
 })
 const w=rows[0].length,h=rows.length
 return '<svg xmlns="http://www.w3.org/2000/svg" class="px'+(cls?' '+cls:'')+'" width="'+w*px+'" height="'+h*px+'" viewBox="0 0 '+w+' '+h+'" aria-hidden="true">'+out+'</svg>'
}
const plane=(k,px,cls)=>sprite(PLANE,{'#':'var(--ink)',c:COL[k],w:'var(--panel)'},px,cls)
// 骰子 12×12：一点和四点用红色
const PIPS={1:[[4,4,4]],2:[[2,2],[8,8]],3:[[2,2],[5,5],[8,8]],4:[[2,2],[8,2],[2,8],[8,8]],5:[[2,2],[8,2],[5,5],[2,8],[8,8]],6:[[2,2],[8,2],[2,5],[8,5],[2,8],[8,8]]}
function dieRows(n){
 const g=[]
 for(let y=0;y<12;y++){
  const r=[]
  for(let x=0;x<12;x++)r.push((x===0||x===11)&&(y===0||y===11)?'.':x===0||x===11||y===0||y===11?'#':'w')
  g.push(r)
 }
 for(const [x,y,s=2] of PIPS[n]||[])for(let dy=0;dy<s;dy++)for(let dx=0;dx<s;dx++)g[y+dy][x+dx]=n===1||n===4?'r':'#'
 return g.map(r=>r.join(''))
}
const die=(n,px)=>sprite(dieRows(n),{'#':'var(--ink)',w:'var(--panel)',r:'var(--red)'},px)
const rotRows=(rows,n)=>{for(let i=0;i<n;i++)rows=rows[0].split('').map((_,x)=>rows.map(r=>r[x]).reverse().join(''));return rows}
const ARROW=['..#..','.###.','#####','..#..','..#..']

// ---------- 存档 ----------
function load(){
 const raw=RestAnytime.store.get('ludo',null),d=raw&&typeof raw==='object'?raw:{}
 let seats=Array.isArray(d.seats)&&d.seats.length===4&&d.seats.every(x=>ROLES.includes(x))?d.seats.slice():null
 if(!seats||seats.filter(x=>x!=='off').length<2)seats=['human','cpu','cpu','cpu']
 const tally=[0,1,2,3].map(k=>Array.isArray(d.tally)&&Number.isInteger(d.tally[k])&&d.tally[k]>0?d.tally[k]:0)
 const game=L.validate(d.game)
 return{seats,game,counted:!!(game&&game.phase==='over'&&d.counted),tally}
}

function mount(root,api){
 const data=load()
 let g=data.game,c=24,u=2,ps=2
 let paused=document.hidden,busy=false,timer=0,seq=null,skipping=false
 let tossing=false,roller=-1 // 骰子正在棋盘上（翻滚，或者刚落稳还没收走）；这一把是谁掷的（收走之前界面上还算他的回合）
 let disp=null,face=6,msg='',undoSnap=null,sel=0,panel=true,setup=!g
 let confirming=false,confirmTimer=0

 const el=document.createElement('div')
 el.className='game ld'
 el.innerHTML=
  '<div class="ld-seats"></div>'+
  '<div class="ld-stage"><div class="ld-board" role="img" aria-label="'+tr('飞行棋棋盘')+'"><svg class="px ld-svg" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"></svg>'+
   '<div class="ld-turnbox" aria-hidden="true"></div><div class="ld-planes"></div><canvas class="ld-toss" aria-hidden="true" hidden></canvas></div>'+
   '<div class="g-over ld-setup" hidden><div><b>'+tr('选座位')+'</b><div class="ld-rows">'+
    [0,1,2,3].map(k=>'<div class="ld-row"><span class="ld-sname">'+plane(k,2)+NAME(k)+'</span><div class="seg" role="tablist" aria-label="'+NAME(k)+'">'+
     ROLES.map(r=>'<button role="tab" data-seat="'+k+'" data-role="'+r+'">'+tr(ROLE[r])+'</button>').join('')+'</div></div>').join('')+
   '</div><p class="ld-note"></p><button class="btn primary" data-act="start">'+tr('开始')+'</button></div></div>'+
   '<div class="g-over ld-over" hidden><div><strong></strong><b></b><p></p><div class="ld-overbtns"><button class="btn primary" data-act="again">'+tr('再来一局')+'</button><button class="btn" data-act="peek">'+tr('看看棋盘')+'</button></div></div></div>'+
  '</div>'+
  '<div class="ld-side">'+
   '<div class="ld-play"><button class="ld-die" data-act="roll" aria-label="'+tr('掷骰子')+'"><span></span></button><div class="ld-status"><span class="g-num ld-turn"></span><span class="g-label ld-msg"></span></div></div>'+
   '<div class="ld-tools"><button class="btn big" data-act="undo" title="'+tr('收回刚才这步（Z）')+'">'+tr('悔棋')+'</button><button class="btn big ld-new" data-act="new">'+tr('新的一局')+'</button></div>'+
   '<p class="ld-tally"></p>'+
   '<p class="ld-help">'+tr('6 起飞 · 6 再掷 · 同色格往前跳 · 虚线直飞 · 撞回家 · 终点要正好')+'<br>'+tr('空格掷骰 · 方向键选飞机 · 回车走')+'</p>'+
  '</div>'
 root.append(el)
 const q=s=>el.querySelector(s)
 const svg=q('.ld-svg'),layer=q('.ld-planes'),turnbox=q('.ld-turnbox'),dieBtn=q('.ld-die'),dieFace=dieBtn.firstChild,newBtn=q('.ld-new')
 const setupEl=q('.ld-setup'),overEl=q('.ld-over'),cv=q('.ld-toss'),reduce=matchMedia('(prefers-reduced-motion: reduce)')

 function save(){
  data.game=g;api.store.set('ludo',data)
 }
 const cpuTurn=()=>g&&g.phase!=='over'&&g.seats[g.turn]==='cpu'
 const humanTurn=()=>g&&g.phase!=='over'&&g.seats[g.turn]==='human'

 // ----- 定时：暂停时不走；动画序列可以一下子跳到结尾 -----
 function later(fn,ms){clearTimeout(timer);timer=setTimeout(()=>{timer=0;if(!paused)fn()},ms)}
 function run(frames,done){
  busy=true
  seq={frames,i:0,done,t:0}
  next()
 }
 // 播下一段；不等时间到就调用它，等于催一下
 function next(){
  if(!seq)return
  clearTimeout(seq.t)
  if(seq.i>=seq.frames.length){const d=seq.done;seq=null;busy=false;d();return}
  const f=seq.frames[seq.i++]
  f.fn()
  if(seq)seq.t=setTimeout(next,f.ms)
 }
 function skip(){
  if(!seq)return
  clearTimeout(seq.t)
  const s=seq;seq=null
  skipping=true
  while(s.i<s.frames.length)s.frames[s.i++].fn()
  skipping=false
  busy=false;s.done()
 }
 // 轮到电脑就掷、就走；玩家只有一种走法时自动走
 function wake(){
  clearTimeout(timer);timer=0
  if(paused||busy||!g||setup||g.phase==='over')return
  if(g.phase==='roll'){if(cpuTurn())later(doRoll,450)}
  else{
   const ch=L.choices(g)
   if(cpuTurn())later(()=>doMove(L.cpuPick(g)),550)
   else if(ch.length===1)later(()=>doMove(ch[0]),420)
  }
 }

 // ----- 骰子在棋盘上翻滚 -----
 // 骰子是素色的，一点和四点是红的；描边和棋盘上的像素画一样粗；磕得重了响一声；播到头接着往下
 function tones(){
  const t=RestAnytimeToss.theme(el)
  return{face:t.plain,ink:t.ink,red:t.pack(t.hex('--red')),shade:t.shade}
 }
 const stage=RestAnytimeToss.stage({canvas:cv,field:FIELD,room:Toss.room,draw:Toss.draw,rim:Toss.rim,colors:tones,line:()=>u,hit:()=>api.sfx('tap'),end:()=>next()})
 // 抛出去
 function takeOff(plan){
  if(skipping)return
  tossing=true;cv.hidden=false
  stage.play(plan)
 }
 // 落稳了：换成精细的画面
 function land(plan){
  if(skipping)return
  tossing=true;cv.hidden=false
  stage.land(plan)
 }
 function putAway(){
  tossing=false
  stage.clear()
  cv.hidden=true
 }

 // ----- 掷骰子：结果立刻记下存档，界面再播放翻滚 -----
 function doRoll(){
  if(busy||!g||g.phase!=='roll')return
  undoSnap=null;cancelConfirm()
  const s=g.turn,d=1+Math.floor(Math.random()*6)
  const r=L.roll(g,d)
  save();api.sfx('tap')
  dieBtn.blur()
  roller=s
  // 从掷的那家的角上抛进来；六个面一样，落稳后把掷出的点数转到朝上的面上
  const plan=Toss.plan(d,s,FIELD)
  const frames=[{ms:HOLD,fn:()=>land(plan)},{ms:0,fn:()=>{putAway();face=d}}]
  // 多等的这一点是留给画面的：平时画完最后一帧就接着往下播，不会等到这个时间
  if(!reduce.matches)frames.unshift({ms:plan.time*1000+400,fn:()=>takeOff(plan)})
  msg=''
  run(frames,()=>{
   roller=-1
   if(r.kind==='penalty'){msg=tr(r.plane>=0?'{p}连掷三个 6，刚走的飞机回机库':'{p}连掷三个 6，这轮作废',{p:NAME(s)});api.sfx('bad')}
   else if(r.kind==='none')msg=tr('{p}掷到 {d}，没有能走的飞机',{p:NAME(s),d})
   else if(g.seats[s]==='human')msg=L.choices(g).length>1?tr('选一架飞机'):''
   sel=0;paint();wake()
  })
  paint()
 }
 // ----- 走一步：状态立刻算好存档，界面再一格一格播放 -----
 function doMove(k){
  if(busy||!g||g.phase!=='move'||!L.movable(g).includes(k))return
  cancelConfirm()
  const human=g.seats[g.turn]==='human'
  undoSnap=human&&L.choices(g).length>1?L.clone(g):null
  const before=g.planes.map(P=>P.slice())
  const r=L.move(g,k),s=r.seat
  if(g.phase==='over')count()
  save()
  disp=before
  const capAt=p=>{
   for(const x of r.caps)if(x.at===p)disp[x.seat][x.plane]=-1
   if(r.caps.some(x=>x.at===p))api.sfx('bad')
  }
  const frames=r.steps.map((p,i)=>({ms:i===r.steps.length-1?220:110,fn:()=>{
   disp[s][k]=p;if(i===r.steps.length-1){capAt(p);if(!r.caps.some(x=>x.at===p))api.sfx('tap')}
   paintPlanes()
  }}))
  for(const h of r.hops)frames.push({ms:260,fn:()=>{disp[s][k]=h.p;capAt(h.p);api.sfx('note');paintPlanes()}})
  msg=''
  run(frames,()=>{
   disp=null
   const parts=[]
   if(r.hops.length)parts.push(tr(r.hops.some(h=>h.kind==='fly')?'飞过虚线':'跳到下一个同色格'))
   if(r.caps.length){
    const who=[...new Set(r.caps.map(x=>tr(SHORT[x.seat])))].join(tr('、'))
    parts.push(tr(r.caps.length===1?'撞回{who}方 1 架':'撞回{who}方 {n} 架',{who,n:r.caps.length}))
   }
   if(r.to===L.FIN&&g.phase!=='over'){parts.push(tr('一架到达终点'));api.sfx('open')}
   if(r.again)parts.push(tr('掷到 6，再掷一次'))
   msg=parts.join(tr('，'))
   if(g.phase==='over')panel=true
   sel=0;paint();wake()
  })
 }
 function count(){
  if(!g||g.phase!=='over'||data.counted)return
  data.tally[g.winner]++;data.counted=true
  api.sfx(g.seats[g.winner]==='human'?'win':'note')
  panel=false
 }
 function undo(){
  if(busy||!undoSnap||!g||g.phase==='over')return
  clearTimeout(timer);timer=0
  g=undoSnap;undoSnap=null;msg=tr('选一架飞机');sel=0
  api.sfx('erase');save();paint();wake()
 }
 function start(){
  clearTimeout(timer);skip()
  g=L.create(data.seats);data.counted=false
  setup=false;panel=true;undoSnap=null;msg='';face=6;disp=null
  api.sfx('open');save();paint();wake()
 }
 function toSetup(){
  clearTimeout(timer);skip()
  g=null;setup=true;undoSnap=null;msg='';disp=null
  cancelConfirm();save();paint()
 }
 function cancelConfirm(){
  clearTimeout(confirmTimer);confirming=false
  newBtn.textContent=tr('新的一局');newBtn.classList.remove('warn')
 }

 // ----- 绘制 -----
 const R=(x,y,w,h,f)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+f+'"/>'
 // 像素图（rows）以 u 为一个像素，中心放在 (cx, cy)
 function blit(rows,cx,cy,f){
  const w=rows[0].length,h=rows.length,x0=cx-Math.floor(w*u/2),y0=cy-Math.floor(h*u/2)
  let out=''
  rows.forEach((row,y)=>{for(let x=0;x<w;x++)if(row[x]==='#')out+=R(x0+x*u,y0+y*u,u,u,f)})
  return out
 }
 // 像素圆：n 个 u 的直径
 function disc(cx,cy,n,f){
  let out=''
  const r=n/2,x0=cx-n*u/2,y0=cy-n*u/2
  for(let j=0;j<n;j++){
   const dy=j+.5-r,a=Math.round(r-Math.sqrt(Math.max(0,r*r-dy*dy))),w=n-2*a
   if(w>0)out+=R(x0+a*u,y0+j*u,w*u,u,f)
  }
  return out
 }
 const dirTo=(a,b)=>{let dx=b[0]-a[0],dy=b[1]-a[1];if(dx&&dy)dx=0;return dy<0?0:dx>0?1:dy>0?2:3}
 function drawBoard(){
  const S=15*c,back=[],ink=[],fill=[],top=[]
  for(let k=0;k<4;k++){
   const [hx,hy]=L.HANGAR[k]
   back.push(R(hx*c,hy*c,6*c,6*c,tint(k,30)))
   const n=Math.floor(c*1.5/u/2)*2
   for(const [sx,sy] of L.SLOTS[k])back.push(disc(sx*c,sy*c,n,'var(--ink)'),disc(sx*c,sy*c,n-2,tint(k,12)))
  }
  const cell=(x,y,f)=>{ink.push(R(x*c-1,y*c-1,c+2,c+2,'var(--ink)'));fill.push(R(x*c+1,y*c+1,c-2,c-2,f))}
  L.RING.forEach(([x,y],i)=>cell(x,y,tint(L.ringColor(i),62)))
  for(let k=0;k<4;k++){
   L.HOME[k].forEach(([x,y])=>cell(x,y,tint(k,85)))
   const [tx,ty]=L.TAKEOFF[k]
   cell(tx,ty,COL[k])
   top.push(blit(rotRows(ARROW,dirTo(L.TAKEOFF[k],L.RING[L.ENTRY[k]])),tx*c+c/2,ty*c+c/2,'var(--ink)'))
   // 虚线：从第 20 步的格子直飞到第 32 步，中间横穿对家的终点通道
   const a=L.RING[L.ringOf(k,L.FLY_FROM)],b=L.RING[L.ringOf(k,L.FLY_TO)],dir=dirTo(a,b)
   const ax=a[0]*c+c/2,ay=a[1]*c+c/2,len=2*c,vx=Math.sign(b[0]-a[0]),vy=Math.sign(b[1]-a[1])
   const t0=Math.floor(u/2)
   for(let t=0;t<len-3*u;t+=3*u){
    const l=Math.min(2*u,len-3*u-t)
    top.push(vx?R(ax+vx*t-(vx<0?l:0),ay-t0,l,u,'var(--ink)'):R(ax-t0,ay+vy*t-(vy<0?l:0),u,l,'var(--ink)'))
   }
   top.push(blit(rotRows(['..#..','.###.','#####'],dir),ax+vx*(len-2*u),ay+vy*(len-2*u),'var(--ink)'))
   top.push(blit(['##','##'],ax,ay,'var(--ink)'))
  }
  // 终点：中间 3×3 分成四个三角，各对着自己的通道
  ink.push(R(6*c-1,6*c-1,3*c+2,3*c+2,'var(--ink)'))
  const T=3*c-2,rows=Math.ceil(T/u)
  for(let k=0;k<4;k++){
   for(let j=0;j<rows;j++){
    const yc=j*u+u/2,w=Math.floor(Math.min(yc,T-yc)/u)*u-u
    if(w<=0)continue
    let x=0,y=j*u,ww=w,hh=Math.min(u,T-y)
    for(let i=0;i<k;i++)[x,y,ww,hh]=[T-y-hh,x,hh,ww]
    fill.push(R(6*c+x+1,6*c+y+1,ww,hh,COL[k]))
   }
  }
  svg.setAttribute('width',S);svg.setAttribute('height',S);svg.setAttribute('viewBox','0 0 '+S+' '+S)
  svg.innerHTML=back.join('')+ink.join('')+fill.join('')+top.join('')
 }
 function spot(s,p,k){
  const v=L.cellOf(s,p,k)
  return p<0||p===L.FIN?[Math.round(v[0]*c-c/2),Math.round(v[1]*c-c/2)]:[v[0]*c,v[1]*c]
 }
 function dirOf(s,p){
  if(p>=L.FIN-1)return dirTo(L.cellOf(s,56),L.cellOf(s,57))
  const a=Math.max(p,0)
  return dirTo(L.cellOf(s,a),L.cellOf(s,a+1))
 }
 function paintPlanes(){
  const P=disp||(g?g.planes:null)
  if(!P||setup){layer.innerHTML='';return}
  const mv=!busy&&g.phase==='move'&&humanTurn()?new Set(L.movable(g)):null
  const ch=mv?L.choices(g):[],cur=ch.length?ch[sel%ch.length]:-1
  const groups=new Map()
  for(let s=0;s<4;s++){
   if(!L.active(g,s))continue
   for(let k=0;k<4;k++){
    const p=P[s][k],key=s+':'+(p<0?'h'+k:p)
    if(!groups.has(key))groups.set(key,{s,k,p,n:0})
    groups.get(key).n++
   }
  }
  let out=''
  // 当前这家的飞机画在最上面
  const list=[...groups.values()].sort((a,b)=>(a.s===g.turn)-(b.s===g.turn))
  for(const x of list){
   const [l,t]=spot(x.s,x.p,x.k),can=mv&&x.s===g.turn&&mv.has(x.k)
   out+='<button class="ld-pl r'+dirOf(x.s,x.p)+(can?' mv':'')+(can&&x.k===cur?' sel':'')+'" style="left:'+l+'px;top:'+t+'px" data-s="'+x.s+'" data-k="'+x.k+'"'+
    (can?'':' tabindex="-1"')+' aria-label="'+tr('{p}飞机',{p:NAME(x.s)})+(x.n>1?' ×'+x.n:'')+'">'+plane(x.s,ps)+(x.n>1?'<i>'+x.n+'</i>':'')+'</button>'
  }
  layer.innerHTML=out
 }
 function paint(){
  setupEl.hidden=!setup
  // 座位条：谁是玩家、谁是电脑，各到了几架；当前这家高亮
  const rolling=roller>=0,cur=g?rolling?roller:g.turn:0
  q('.ld-seats').innerHTML=[0,1,2,3].map(k=>{
   const role=setup?data.seats[k]:g.seats[k],on=!setup&&cur===k&&g.phase!=='over',done=g?g.planes[k].filter(v=>v===L.FIN).length:0
   return '<div class="ld-seat'+(on?' on':'')+(role==='off'?' off':'')+(g&&g.phase==='over'&&g.winner===k?' win':'')+'">'+plane(k,2)+
    '<span><b><i>'+NAME(k)+' · </i>'+tr(ROLE[role])+'</b><small>'+(role==='off'?'':'<i>'+tr('到达')+' </i>'+done+'/4')+'</small></span></div>'
  }).join('')
  if(setup){
   for(const b of el.querySelectorAll('[data-seat]'))b.setAttribute('aria-selected',String(data.seats[+b.dataset.seat]===b.dataset.role))
   const n=data.seats.filter(x=>x!=='off').length
   q('.ld-note').textContent=n<2?tr('至少要两家'):data.seats.includes('human')?'':tr('全是电脑：看它们自己下')
   q('[data-act=start]').disabled=n<2
  }
  paintPlanes()
  const show=g&&!setup
  turnbox.hidden=!show||g.phase==='over'
  if(show){
   const [hx,hy]=L.HANGAR[cur]
   turnbox.style.left=hx*c+'px';turnbox.style.top=hy*c+'px'
  }
  // 骰子：当前这家的颜色；玩家掷骰时可以点；抛到棋盘上去的时候手边是空的
  if(!busy)dieFace.innerHTML=die(face,4)
  if(!busy||rolling)dieBtn.style.setProperty('--die',show?COL[g.phase==='over'?g.winner:cur]:'var(--soft)')
  dieBtn.classList.toggle('out',rolling)
  const canRoll=show&&!busy&&g.phase==='roll'&&humanTurn()
  dieBtn.disabled=!canRoll
  dieBtn.classList.toggle('ready',canRoll)
  const turn=q('.ld-turn'),m=q('.ld-msg')
  if(!show){turn.textContent=tr('选座位');m.textContent=tr('选好之后点开始')}
  else if(g.phase==='over'){turn.textContent=tr('{p}胜',{p:NAME(g.winner)});m.textContent=msg}
  else{
   const cpu=g.seats[cur]==='cpu'
   turn.textContent=tr(cpu?'{p}（电脑）':rolling||g.phase==='roll'?'{p}掷骰':'{p}走',{p:NAME(cur)})
   m.textContent=msg||(cpu||rolling?'':g.phase==='roll'?tr('点骰子'):busy||L.choices(g).length<2?'':tr('选一架飞机'))
  }
  turn.style.setProperty('--tc',show?COL[g.phase==='over'?g.winner:cur]:'var(--line)')
  q('[data-act=undo]').disabled=busy||!undoSnap||!show||g.phase==='over'
  q('.ld-tally').textContent=tr('战绩：{list}',{list:[0,1,2,3].map(k=>tr(SHORT[k])+' '+data.tally[k]).join(' · ')})
  overEl.hidden=!(show&&g.phase==='over'&&panel&&!busy)
  if(show&&g.phase==='over'){
   overEl.querySelector('strong').textContent=tr('{p}胜！',{p:NAME(g.winner)})
   overEl.querySelector('b').textContent=tr(g.seats[g.winner]==='human'?'玩家四架全部到达':'电脑四架全部到达')
   overEl.querySelector('p').textContent=tr('战绩 {list}',{list:[0,1,2,3].filter(k=>L.active(g,k)).map(k=>tr(SHORT[k])+' '+data.tally[k]).join(' · ')})
  }
 }
 // 一格 c 像素（偶数），整块棋盘 15 格；飞机 10×10 像素按 2～3 倍放大
 function fit(){
  const W=root.clientWidth,H=root.clientHeight
  if(!W||!H)return
  const wide=W>=720&&H>=440
  let v=wide?Math.min((W-24-28-212-4)/15,(H-44-4)/15):(W-24-4)/15
  c=Math.max(18,Math.min(36,Math.floor(v/2)*2))
  u=Math.max(2,Math.floor(c/12));ps=c>=32?3:2
  el.style.setProperty('--c',c+'px')
  el.style.setProperty('--w',(c*15+4)+'px')
  el.classList.toggle('wide',wide)
  stage.resize(15*c)
  drawBoard();paint()
 }

 // ----- 事件 -----
 layer.addEventListener('click',e=>{
  const b=e.target.closest('.ld-pl')
  if(!b||!b.classList.contains('mv'))return
  doMove(+b.dataset.k)
 })
 el.addEventListener('click',e=>{
  // 骰子还在翻滚或者刚落稳：点一下棋盘就接着往下
  if(e.target===cv){next();return}
  const st=e.target.closest('[data-seat]')
  if(st){
   const k=+st.dataset.seat
   if(data.seats[k]!==st.dataset.role){data.seats[k]=st.dataset.role;api.sfx('tap');save();paint()}
   return
  }
  const a=e.target.closest('[data-act]')
  if(!a||a.disabled)return
  const act=a.dataset.act
  if(act==='roll'){if(humanTurn())doRoll()}
  else if(act==='undo')undo()
  else if(act==='start')start()
  else if(act==='again')start()
  else if(act==='peek'){panel=false;paint()}
  else if(act==='new'){
   if(setup)return
   if(g.phase==='over'||confirming){toSetup();api.sfx('open');return}
   confirming=true;newBtn.textContent=tr('放弃这局？');newBtn.classList.add('warn')
   confirmTimer=setTimeout(cancelConfirm,3000)
  }
 })
 function onKey(e){
  const k=e.key
  if(e.metaKey||e.ctrlKey){
   if(k==='z'||k==='Z'){e.preventDefault();undo()}
   return
  }
  if(e.altKey||!g||setup)return
  if(k.startsWith('Arrow')){
   if(g.phase!=='move'||!humanTurn()||busy)return
   e.preventDefault()
   if(document.activeElement instanceof HTMLButtonElement)document.activeElement.blur()
   const n=L.choices(g).length
   sel=(sel+(k==='ArrowLeft'||k==='ArrowUp'?n-1:1))%n
   paintPlanes()
  }
  else if((k===' '||k==='Enter')&&!(e.target instanceof HTMLButtonElement)){
   e.preventDefault()
   if(e.repeat)return
   if(tossing){next();return}
   if(busy||!humanTurn())return
   if(g.phase==='roll')doRoll()
   else{const ch=L.choices(g);doMove(ch[sel%ch.length])}
  }
  else if(k==='z'||k==='Z')undo()
 }
 document.addEventListener('keydown',onKey)
 window.addEventListener('resize',fit)

 if(g&&g.phase==='over'&&!data.counted){count();save()}
 fit();wake()
 return{
  pause(){paused=true;clearTimeout(timer);timer=0;skip()},
  resume(){paused=false;wake()},
  unmount(){
   paused=true;clearTimeout(timer);clearTimeout(confirmTimer)
   if(seq){clearTimeout(seq.t);seq=null}
   stage.clear()
   document.removeEventListener('keydown',onKey)
   window.removeEventListener('resize',fit)
  }
 }
}

RestAnytime.register({
 id:'ludo',cat:'duo',name:'飞行棋',desc:'2～4 家，玩家电脑随便配',
 // 怎么玩：每条依次是中文、英文、日文
 rules:[
  ['2 到 4 家，每家四架飞机，可以是玩家，也可以是电脑。大家轮流掷骰子，先把四架飞机全部飞到终点的一家获胜。','Two to four sides, each with four planes, played by people or the computer. Take turns rolling the die; the first side to bring all four planes to the finish wins.','2〜4 チームで、それぞれ飛行機が 4 機。人でも CPU でも遊べます。順番にサイコロを振り、4 機すべてを先にゴールさせたチームの勝ちです。'],
  ['掷到 6 才能让一架飞机从机库起飞，这一把只是把它放到起飞点上。掷到 6，走完还能再掷一次；连掷三个 6，第三个作废，用第二个 6 走的那架飞机回机库。','A plane can only leave the hangar on a 6, and that roll just puts it on the take-off square. A 6 also earns another roll after you move. On a third 6 in a row that roll is lost, and the plane you moved with the second 6 goes back to the hangar.','格納庫から出られるのは 6 が出たときだけで、その回は出発マスに置くだけです。6 が出ると、動かしたあとにもう一度振れます。6 が 3 回続くと 3 回目は無効になり、2 回目の 6 で動かした飛行機は格納庫に戻ります。'],
  ['飞机顺时针绕外圈一圈，再拐进自己颜色的通道飞向终点。进终点要点数正好，多出来的步数要退回来。','Planes fly clockwise once around the outer ring, then turn into the lane of their own colour to the finish. You need the exact number to finish; extra steps are walked back.','飛行機は外周を時計回りに 1 周し、自分の色の通路に入ってゴールへ向かいます。ゴールにはちょうどの目が必要で、余った分は戻ります。'],
  ['正好停在自己颜色的格子上，就往前跳到下一个同色格；停在画着虚线的那一格，就沿着虚线直接飞过去。','Stopping exactly on a square of your own colour jumps you ahead to the next one. Stopping on the square with the dashed line flies you straight across it.','自分の色のマスにちょうど止まると、次の同じ色のマスまでジャンプします。点線のあるマスに止まると、点線に沿って一気に飛びます。'],
  ['停在有别家飞机的格子上，把它们全部撞回机库（跳过去、飞过去落下的那一格也算）。自己的飞机可以叠在同一格里。',"Stopping on a square with other sides' planes sends all of them back to their hangars — this also applies where a jump or a flight lands. Your own planes can share a square.",'ほかのチームの飛行機がいるマスに止まると、それらをすべて格納庫に戻します（ジャンプや点線で着いたマスも同じ）。自分の飛行機どうしは同じマスに重なれます。'],
  ['操作：点骰子掷，点发亮的飞机走；空格掷骰，方向键选飞机，回车走，Z 悔棋（只能悔有得选的那一步）。','Controls: click the die to roll and click a highlighted plane to move. Space rolls, arrow keys choose a plane, Enter moves, Z takes back a move (only one where you had a choice).','操作：サイコロをクリックして振り、光っている飛行機をクリックして動かす。スペースで振る、矢印キーで飛行機を選ぶ、Enter で動かす、Z で待った（選択肢があった手だけ）。']
 ],
 icon:[
  'rrrrrr.##.yyyyyy',
  'rwwwwr.#y.ywwwwy',
  'rw..wr.#y.yw..wy',
  'rwwwwr.#y.ywwwwy',
  'rrrrrr.#y.yyyyyy',
  '.......#y.......',
  '##########..####',
  '#rrrrrr.....bbb#',
  '####..##########',
  '.......g#.......',
  'gggggg.g#.bbbbbb',
  'gwwwwg.g#.bwwwwb',
  'gw..wg.g#.bw..wb',
  'gwwwwg.g#.bwwwwb',
  'gggggg.##.bbbbbb',
  '................'],
 status(){
  const d=load()
  if(d.game&&d.game.phase!=='over')return tr('进行中 · 轮到{p}',{p:NAME(d.game.turn)})
  const t=d.tally
  return t.some(Boolean)?tr('胜场 {list}',{list:[0,1,2,3].map(k=>tr(SHORT[k])+' '+t[k]).join(' ')}):''
 },
 mount
})

RestAnytime.strings('ludo',{
 en:{
  '飞行棋':'Aeroplane Chess','2～4 家，玩家电脑随便配':'2–4 players · mix people and CPU freely','飞行棋棋盘':'Aeroplane Chess board',
  '红方':'Red','黄方':'Yellow','蓝方':'Blue','绿方':'Green','红':'Red','黄':'Yellow','蓝':'Blue','绿':'Green','、':', ','，':'. ',
  '玩家':'Player','电脑':'CPU','空':'Off','到达':'Finished',
  '选座位':'Choose seats','选好之后点开始':'Then press Start','至少要两家':'At least two seats are needed','全是电脑：看它们自己下':'All CPU: sit back and watch',
  '掷骰子':'Roll the die','收回刚才这步（Z）':'Take back that move (Z)','看看棋盘':'View board',
  '6 起飞 · 6 再掷 · 同色格往前跳 · 虚线直飞 · 撞回家 · 终点要正好':'6 to take off · 6 rolls again · same color jumps ahead · dashed line flies across · landing on a plane sends it back · exact roll to finish',
  '空格掷骰 · 方向键选飞机 · 回车走':'Space to roll · arrow keys choose a plane · Enter to move',
  '{p}连掷三个 6，刚走的飞机回机库':'{p} rolled three 6s: the plane just moved goes back to the hangar','{p}连掷三个 6，这轮作废':'{p} rolled three 6s: turn lost',
  '{p}掷到 {d}，没有能走的飞机':'{p} rolled {d}: no plane can move','选一架飞机':'Choose a plane','点骰子':'Tap the die',
  '飞过虚线':'Flew across the dashed line','跳到下一个同色格':'Jumped to the next square of its color',
  '撞回{who}方 1 架':'Sent a {who} plane back to the hangar','撞回{who}方 {n} 架':'Sent {n} {who} planes back to the hangar',
  '一架到达终点':'A plane reached the finish','掷到 6，再掷一次':'Rolled a 6: roll again',
  '{p}飞机':'{p} plane','{p}胜':'{p} wins','{p}胜！':'{p} wins!','{p}（电脑）':'{p} (CPU)','{p}掷骰':'{p} to roll','{p}走':'{p} to move',
  '玩家四架全部到达':'A player got all four planes in','电脑四架全部到达':'The CPU got all four planes in',
  '战绩：{list}':'Record: {list}','战绩 {list}':'Record: {list}','进行中 · 轮到{p}':"In progress · {p}'s turn",'胜场 {list}':'Wins: {list}'
 },
 ja:{
  '飞行棋':'飛行機すごろく','2～4 家，玩家电脑随便配':'2〜4人。プレイヤーとCPUを自由に組み合わせ','飞行棋棋盘':'飛行機すごろくの盤',
  '红方':'赤','黄方':'黄','蓝方':'青','绿方':'緑','红':'赤','黄':'黄','蓝':'青','绿':'緑','、':'・','，':'。',
  '玩家':'人間','电脑':'CPU','空':'なし','到达':'ゴール',
  '选座位':'席を選ぶ','选好之后点开始':'選んだらスタートを押してください','至少要两家':'2人以上必要です','全是电脑：看它们自己下':'全員CPU：観戦できます',
  '掷骰子':'サイコロを振る','收回刚才这步（Z）':'今の一手を戻す（Z）','看看棋盘':'盤面を見る',
  '6 起飞 · 6 再掷 · 同色格往前跳 · 虚线直飞 · 撞回家 · 终点要正好':'6で出発 · 6ならもう一度 · 同じ色のマスは先へジャンプ · 点線は一気に飛ぶ · 止まった相手は格納庫へ · ゴールはぴったりで',
  '空格掷骰 · 方向键选飞机 · 回车走':'スペースで振る · 矢印キーで機体を選ぶ · Enter で進む',
  '{p}连掷三个 6，刚走的飞机回机库':'{p}は6が3回続いたので、今動かした機体は格納庫へ','{p}连掷三个 6，这轮作废':'{p}は6が3回続いたので、この番は無効',
  '{p}掷到 {d}，没有能走的飞机':'{p}は{d}：動かせる機体がありません','选一架飞机':'機体を選んでください','点骰子':'サイコロをタップ',
  '飞过虚线':'点線を飛び越えました','跳到下一个同色格':'次の同じ色のマスへジャンプしました',
  '撞回{who}方 1 架':'{who}の機体を1機、格納庫へ戻しました','撞回{who}方 {n} 架':'{who}の機体を{n}機、格納庫へ戻しました',
  '一架到达终点':'1機がゴールしました','掷到 6，再掷一次':'6が出たので、もう一度振れます',
  '{p}飞机':'{p}の機体','{p}胜':'{p}の勝ち','{p}胜！':'{p}の勝ち！','{p}（电脑）':'{p} (CPU)','{p}掷骰':'{p}が振る番','{p}走':'{p}が動かす番',
  '玩家四架全部到达':'4機すべてゴール（人間）','电脑四架全部到达':'4機すべてゴール（CPU）',
  '战绩：{list}':'戦績：{list}','战绩 {list}':'戦績 {list}','进行中 · 轮到{p}':'プレイ中 · {p}の番','胜场 {list}':'勝利数 {list}'
 }
})
})()
