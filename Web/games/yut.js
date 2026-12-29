// 掷柶（韩国的传统棋戏）界面：和电脑下，或者两人同屏。规则和电脑的走法在 yut-gen.js，木棍怎么翻滚、怎么画在 yut-toss.js，
// 把翻滚播到棋盘上的是 lib/toss.js（和飞行棋的骰子共用）。
;(()=>{
"use strict"
const Y=YutRules,Toss=YutToss,RES=Y.RES,FIN=Y.FIN
const tr=(s,v)=>RestAnytime.t(s,v,'yut')
const MODES=[['ai','对电脑'],['pvp','双人']]
const COL=['var(--red)','var(--blue)']
const SIDE=['红方','蓝方']
const HOLD=700 // 木棍落稳后在棋盘上停多久再收走（毫秒）
const FIELD=9 // 掷木棍的场地（整个棋盘）宽几个单位；一根木棍长 2.2 个单位
// 每种说法一整句，方便翻译。第一层：和电脑下 / 双人；第二层：红方 / 蓝方（和电脑下时玩家是红方）
const TURN={throw:[['轮到你掷','电脑掷…'],['红方掷','蓝方掷']],move:[['轮到你走','电脑走…'],['红方走','蓝方走']]}
const WON=[['你赢了','电脑赢了'],['红方胜','蓝方胜']],WON2=[['你赢了！','电脑赢了'],['红方胜！','蓝方胜！']]
const GOING=[['进行中 · 轮到你','进行中 · 轮到电脑'],['进行中 · 轮到红方','进行中 · 轮到蓝方']]
const RULES=[
 '轮流掷四根木棍：平面（没有花纹的一面）朝上几根走几步，四根全是圆面走 5 步。掷出牛（4 步）或马（5 步）再掷一次。',
 '棋子从右下角出发，逆时针前进，走过出发点就到家。四枚棋子先全部到家的一方获胜。',
 '正好停在角上或中心的大圈时，下一步可以走对角线抄近路。',
 '停在对方的棋子上，把它送回起点，自己再掷一次；停在自己的棋子上就叠起来，以后一起走。']

// ---------- 像素图 ----------
function sprite(rows,fills,px){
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
 return '<svg xmlns="http://www.w3.org/2000/svg" class="px" width="'+w*px+'" height="'+h*px+'" viewBox="0 0 '+w+' '+h+'" aria-hidden="true">'+out+'</svg>'
}
// 棋子：d 个像素的圆片，右下一圈暗边，左上一道高光
const chips={}
function chip(side,d,px){
 const key=side+'.'+d+'.'+px
 if(chips[key])return chips[key]
 const r=d/2,inside=(x,y)=>x>=0&&y>=0&&x<d&&y<d&&(x+.5-r)**2+(y+.5-r)**2<=r*r
 const edge=(x,y)=>inside(x,y)&&!(inside(x-1,y)&&inside(x+1,y)&&inside(x,y-1)&&inside(x,y+1))
 const gx=Math.round(d*.32),gy=Math.round(d*.2),rows=[]
 for(let y=0;y<d;y++){
  let row=''
  for(let x=0;x<d;x++){
   if(!inside(x,y))row+='.'
   else if(edge(x,y))row+='#'
   else if(x+y===gx+gy&&x>=gy&&x<=gx)row+='w'
   else if(edge(x+1,y+1)||edge(x+1,y)&&edge(x,y+1))row+='d'
   else row+='c'
  }
  rows.push(row)
 }
 return chips[key]=sprite(rows,{'#':'var(--ink)',c:COL[side],d:'var(--yt-dk'+side+')',w:'var(--yt-glint)'},px)
}
// 木棍 7×19：平面是浅色的切面，两边露一线树皮；圆面是木头色，左边一道高光、右边一道暗边，上面烙着三个叉
const BACK='#yhyyd#',CROSS=['#yxyxd#','#yhxyd#','#yxyxd#']
const FLAT=['.#####.',...Array(17).fill('#ywwwy#'),'.#####.']
const ROUND=['.#####.','#yyyyd#',BACK,...CROSS,BACK,BACK,...CROSS,BACK,BACK,...CROSS,BACK,'#yyyyd#','.#####.']
const WOOD={'#':'var(--ink)',w:'var(--yt-flat)',y:'var(--yt-wood)',h:'var(--yt-wood-hi)',d:'var(--yt-wood-dk)',x:'var(--yt-mark)'}
const stick=(flat,px)=>sprite(flat?FLAT:ROUND,WOOD,px)
// 棋盘上的小箭头（朝上）、对角线上的箭头尖（朝左下）、出发点的小旗
const rotRows=(rows,n)=>{for(let i=0;i<n;i++)rows=rows[0].split('').map((_,x)=>rows.map(r=>r[x]).reverse().join(''));return rows}
const ARROW=['..#..','.###.','#####'],BEND=['#...','#...','#...','####']
const POLE=['#....','#....','#....','#....','#....'],CLOTH=['.###.','.####','.###.','.....','.....']
const FLAGS=sprite(['#rrr.','#rrrr','#rrr.','#....','#....'],{'#':'var(--ink)',r:'var(--red)'},2)

// ---------- 存档 ----------
const cnt=v=>Number.isInteger(v)&&v>0?v:0
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{}
function load(){
 const d=obj(RestAnytime.store.get('yut',null)),t=obj(d.tally),ta=obj(t.ai),tp=obj(t.pvp)
 // next：下一局谁先掷（上一局输的一方）
 const game=x=>{
  x=obj(x)
  const g=Y.validate(x.g)
  return{g,counted:!!(g&&g.phase==='over'&&x.counted),next:x.next===1?1:0}
 }
 return{mode:d.mode==='pvp'?'pvp':'ai',seen:d.seen===true,ai:game(d.ai),pvp:game(d.pvp),tally:{ai:{w:cnt(ta.w),l:cnt(ta.l)},pvp:{a:cnt(tp.a),b:cnt(tp.b)}}}
}
const fresh=g=>!g.pend.length&&g.pcs.every(P=>P.every(p=>p===RES))
// 四个角和中心是大圈
const big=s=>s===Y.CENTER||s<20&&s%5===0

function mount(root,api){
 const data=load()
 let G=null,g=null // G 是当前模式的存档，g 是其中的对局
 let k=10,u=2,m=26,hit=36 // 棋盘一份 k 像素，像素画的一格 u 像素，四周留白 m，棋子的点击范围 hit
 let paused=document.hidden,busy=false,timer=0,seq=null,skipping=false
 let tossing=false // 木棍正在棋盘上（翻滚，或者刚落稳还没收走）
 let disp=null,frozen=null,faces=[true,true,true,false],msg='',undoSnap=null
 let pickR=0,focus=null,hover=null,kbd=false,kb=0
 let panel=true,confirming=false,confirmTimer=0

 const seg=(cls,label,items,attr)=>'<div class="seg '+cls+'" role="tablist" aria-label="'+tr(label)+'">'+items.map(([v,n])=>'<button role="tab" data-'+attr+'="'+v+'">'+tr(n)+'</button>').join('')+'</div>'
 const el=document.createElement('div')
 el.className='game yt'
 el.innerHTML=
  '<div class="yt-head">'+seg('yt-mode','模式',MODES,'mode')+'<div class="yt-seats"></div></div>'+
  '<div class="yt-stage"><div class="yt-board"><svg class="px yt-svg" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="'+tr('掷柶棋盘')+'"></svg><div class="yt-pcs"></div><div class="yt-marks"></div><canvas class="yt-toss" aria-hidden="true" hidden></canvas><div class="yt-call" hidden><span><b></b><small></small></span></div></div>'+
   '<div class="g-over yt-over" hidden><div><strong></strong><b></b><p></p><div class="yt-overbtns"><button class="btn primary" data-act="again">'+tr('再来一局')+'</button><button class="btn" data-act="peek">'+tr('看看棋盘')+'</button></div></div></div>'+
  '</div>'+
  '<div class="yt-side">'+
   '<span class="g-num yt-turn"></span>'+
   '<div class="yt-play"><button class="yt-sticks" data-act="throw" aria-label="'+tr('掷木棍')+'"><span></span><span></span><span></span><span></span></button><div class="yt-pend"></div></div>'+
   '<p class="g-label yt-msg"></p>'+
   '<div class="yt-tools"><button class="btn big" data-act="undo" title="'+tr('收回刚才这步（Z）')+'">'+tr('悔棋')+'</button><button class="btn big yt-new" data-act="new">'+tr('新的一局')+'</button></div>'+
   '<p class="yt-tally"></p>'+
   '<p class="yt-help">'+tr('空格掷木棍 · 回车走棋 · Z 悔棋')+'<br>'+tr('← → 选棋子 · ↑ ↓ 换步数')+'</p>'+
  '</div>'
 root.append(el)
 const q=s=>el.querySelector(s)
 const svg=q('.yt-svg'),pcsEl=q('.yt-pcs'),marksEl=q('.yt-marks'),seatsEl=q('.yt-seats')
 const sticksEl=q('.yt-sticks'),stickEls=[...sticksEl.children],overEl=q('.yt-over'),newBtn=q('.yt-new')
 const cv=q('.yt-toss'),callEl=q('.yt-call'),reduce=matchMedia('(prefers-reduced-motion: reduce)')

 const ai=()=>data.mode==='ai'
 const cpuTurn=()=>g.phase!=='over'&&ai()&&g.turn===1
 const humanTurn=()=>g.phase!=='over'&&!cpuTurn()
 // 现在玩家可以选棋子走：所有的走法，和用当前选中的步数的走法
 const myMove=()=>!busy&&g.phase==='move'&&humanTurn()
 const opts=()=>myMove()?Y.options(g):[]
 const list=()=>opts().filter(o=>o.r===pickR)
 function save(){G.g=g;api.store.set('yut',data)}

 // ----- 定时：暂停时不走；动画可以一下子跳到结尾 -----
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
  if(paused||busy||g.phase==='over')return
  if(g.phase==='throw'){if(cpuTurn())later(doThrow,500)}
  else if(cpuTurn())later(()=>doMove(Y.cpuPick(g)),550)
  else{
   const o=Y.options(g)
   if(o.length===1)later(()=>doMove(o[0]),420)
  }
 }
 // 选中的步数用完了就换下一个；用键盘的话接着选中第一种走法
 function resetPick(){
  if(!g.pend.includes(pickR))pickR=g.pend[0]||0
  focus=null;hover=null;kb=0
  if(kbd){
   const L=list()
   if(L.length)focus=L[0].from
  }
 }

 // ----- 木棍在棋盘上翻滚 -----
 // 木棍的颜色和 yut.css 里的 --yt-* 是一个配方：平面是素的，圆面是木头色（四个色阶：亮面、侧面、暗面、棱线），叉是烙上去的深色
 function tones(){
  const t=RestAnytimeToss.theme(el),{hex,mix,pack,dark}=t,ink=hex('--ink'),bg=hex('--bg'),yellow=hex('--yellow')
  return{
   flat:t.plain,ink:t.ink,shade:t.shade,
   wood:(dark?[mix(yellow,ink,.55),yellow,mix(yellow,bg,.6),mix(yellow,bg,.4)]:[hex('--hi'),yellow,mix(yellow,ink,.6),mix(yellow,ink,.45)]).map(pack),
   mark:pack(dark?mix(yellow,bg,.25):ink)
  }
 }
 // 描边和棋盘上的像素画一样粗；磕得重了响一声；播到头接着往下
 const stage=RestAnytimeToss.stage({canvas:cv,field:FIELD,room:Toss.room,draw:Toss.draw,rim:Toss.rim,colors:tones,line:()=>u,hit:()=>api.sfx('tap'),end:()=>next()})
 // 抛出去
 function takeOff(plan){
  if(skipping)return
  tossing=true;cv.hidden=false
  stage.play(plan)
 }
 // 落稳了：换成精细的画面，在棋盘上报结果
 function land(plan,r){
  if(skipping)return
  tossing=true;cv.hidden=false
  stage.land(plan)
  callEl.querySelector('b').textContent=tr('{k}：走 {n} 步',{k:tr(Y.NAMES[r]),n:r})
  callEl.querySelector('small').textContent=r>=4?tr('再掷一次'):''
  callEl.hidden=false
  api.sfx(r>=4?'open':'note')
 }
 function putAway(){
  tossing=false
  stage.clear()
  cv.hidden=true;callEl.hidden=true
 }

 // ----- 掷木棍：结果立刻记下存档，界面再播放翻滚 -----
 function doThrow(){
  if(busy||g.phase!=='throw')return
  undoSnap=null;cancelConfirm()
  frozen={turn:g.turn,phase:'throw',pend:g.pend.slice()}
  const t=Y.toss()
  Y.throwResult(g,t.r)
  save();api.sfx('tap')
  sticksEl.blur()
  // 找一次落下来正好是这个结果的抛法：红方从左边抛，蓝方从右边抛
  const plan=Toss.plan(t.flat,frozen.turn,FIELD)
  const frames=[{ms:HOLD,fn:()=>land(plan,t.r)},{ms:0,fn:()=>{putAway();faces=plan.up}}]
  // 多等的这一点是留给画面的：平时画完最后一帧就接着往下播，不会等到这个时间
  if(!reduce.matches)frames.unshift({ms:plan.time*1000+400,fn:()=>takeOff(plan)})
  msg=''
  run(frames,()=>{
   frozen=null
   msg=tr(t.r>=4?'{k}：走 {n} 步，再掷一次':'{k}：走 {n} 步',{k:tr(Y.NAMES[t.r]),n:t.r})
   resetPick();paint();wake()
  })
  paint()
 }
 // ----- 走一步：状态立刻算好存档，界面再一站一站播放 -----
 function doMove(want){
  if(busy||g.phase!=='move'||!want)return
  const all=Y.options(g),mv=all.find(o=>o.r===want.r&&o.from===want.from&&o.to===want.to)
  if(!mv)return
  cancelConfirm()
  undoSnap=humanTurn()&&all.length>1?Y.clone(g):null
  const side=g.turn,before=g.pcs.map(P=>P.slice())
  frozen={turn:side,phase:'move',pend:g.pend.filter((_,i)=>i!==mv.i)}
  const r=Y.move(g,mv)
  if(g.phase==='over')count()
  save()
  disp=before
  const last=r.path.length-1
  const frames=r.path.map((s,i)=>({ms:i===last?220:110,fn:()=>{
   for(const j of r.moved)disp[side][j]=s
   if(i===last){
    for(const j of r.caps)disp[1-side][j]=RES
    api.sfx(r.caps.length?'bad':s===FIN?'open':'tap')
   }
   paintSeats();paintPieces()
  }}))
  focus=null;hover=null;msg=''
  run(frames,()=>{
   disp=null;frozen=null
   const parts=[]
   if(r.caps.length)parts.push(tr(r.caps.length===1?'吃掉 1 枚，再掷一次':'吃掉 {n} 枚，再掷一次',{n:r.caps.length}))
   else if(r.joined)parts.push(tr('叠在一起，以后一起走'))
   if(r.to===FIN&&g.phase!=='over')parts.push(tr(r.moved.length===1?'1 枚到家':'{n} 枚到家',{n:r.moved.length}))
   msg=parts.join(tr('，'))
   if(g.phase==='over')panel=true
   resetPick();paint();wake()
  })
  paint()
 }
 function count(){
  if(g.phase!=='over'||G.counted)return
  if(ai())data.tally.ai[g.winner?'l':'w']++
  else data.tally.pvp[g.winner?'b':'a']++
  G.counted=true;G.next=1-g.winner
  api.sfx(ai()&&g.winner?'bad':'win')
  panel=false
 }
 function undo(){
  if(busy||!undoSnap||g.phase==='over')return
  clearTimeout(timer);timer=0
  g=undoSnap;undoSnap=null;msg='';pickR=0
  resetPick();api.sfx('erase');save();paint();wake()
 }
 function newGame(){
  skip();clearTimeout(timer);timer=0
  g=Y.create(G.next);G.counted=false
  undoSnap=null;msg='';panel=true;pickR=0
  resetPick();cancelConfirm();save();paint();wake()
 }
 // 进入当前模式的那一局（两种模式各存各的）
 function open(){
  skip();clearTimeout(timer);timer=0
  G=data[data.mode]
  g=G.g||Y.create(G.next)
  if(!G.g)G.counted=false
  undoSnap=null;msg='';disp=null;frozen=null;panel=true;pickR=0;kbd=false
  if(g.phase==='over'&&!G.counted)count()
  resetPick();cancelConfirm();save();fit();wake()
 }
 function cancelConfirm(){
  clearTimeout(confirmTimer);confirming=false
  newBtn.textContent=tr('新的一局');newBtn.classList.remove('warn')
 }

 // ----- 绘制 -----
 const R=(x,y,w,h,f)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+f+'"/>'
 const P=s=>[m+Y.XY[s][0]*k,m+Y.XY[s][1]*k]
 // 像素图（rows）以 u 为一个像素，中心放在 (cx, cy)
 function blit(rows,cx,cy,f){
  const w=rows[0].length,h=rows.length,x0=Math.round(cx)-Math.floor(w*u/2),y0=Math.round(cy)-Math.floor(h*u/2)
  let out=''
  rows.forEach((row,y)=>{for(let x=0;x<w;x++)if(row[x]==='#')out+=R(x0+x*u,y0+y*u,u,u,f)})
  return out
 }
 // 像素圆：直径 n 个 u
 function disc(cx,cy,n,f){
  let out=''
  const r=n/2,x0=cx-n*u/2,y0=cy-n*u/2
  for(let j=0;j<n;j++){
   const dy=j+.5-r,a=Math.round(r-Math.sqrt(Math.max(0,r*r-dy*dy))),w=n-2*a
   if(w>0)out+=R(x0+a*u,y0+j*u,w*u,u,f)
  }
  return out
 }
 function drawBoard(){
  const S=30*k,T=S+2*m,o=u>>1,ink='var(--ink)',line='var(--mid)'
  // 外圈四条边；对角线画成一格一格的台阶
  let out=R(m-o,m-o,S+u,u,line)+R(m-o,m+S-o,S+u,u,line)+R(m-o,m-o,u,S+u,line)+R(m+S-o,m-o,u,S+u,line)
  let d=''
  for(let t=0;t<=S;t+=u)d+='M'+(m+t-o)+' '+(m+t-o)+'h'+u+'v'+u+'h-'+u+'zM'+(m+S-t-o)+' '+(m+t-o)+'h'+u+'v'+u+'h-'+u+'z'
  out+='<path d="'+d+'" fill="'+line+'"/>'
  // 箭头：外圈逆时针，对角线朝着回家的方向
  const DL=BEND,DR=rotRows(BEND,3)
  for(const [a,b,rows] of [[2,3,ARROW],[7,8,rotRows(ARROW,3)],[12,13,rotRows(ARROW,2)],[17,18,rotRows(ARROW,1)],[20,21,DL],[23,24,DL],[25,26,DR],[27,28,DR]]){
   const A=P(a),B=P(b)
   out+=blit(rows,(A[0]+B[0])/2,(A[1]+B[1])/2,line)
  }
  // 站：四个角和中心是大圈，能抄近路的三个涂黄
  for(let s=0;s<29;s++){
   const [x,y]=P(s)
   if(big(s))out+=disc(x,y,16,ink)+disc(x,y,14,'var(--yt-board)')+disc(x,y,10,ink)+disc(x,y,8,s===15?'var(--panel)':s?'var(--hi)':'var(--bad)')
   else out+=disc(x,y,10,ink)+disc(x,y,8,'var(--panel)')
  }
  // 出发点插一面小旗：从这里出发，绕回来走过它就到家
  const [hx,hy]=P(0)
  out+=blit(POLE,hx,hy,ink)+blit(CLOTH,hx,hy,'var(--red)')
  svg.setAttribute('width',T);svg.setAttribute('height',T);svg.setAttribute('viewBox','0 0 '+T+' '+T)
  svg.innerHTML=out
 }
 // 一叠 n 枚棋子：一枚比一枚高两格
 function pile(side,n){
  const off=(hit-10*u)/2
  let out=''
  for(let j=0;j<n;j++)out+='<i style="left:'+off+'px;top:'+(off-j*2*u)+'px">'+chip(side,10,u)+'</i>'
  return out+(n>1?'<b>'+n+'</b>':'')
 }
 function paintPieces(){
  const S=disp||g.pcs,can=new Set(list().map(o=>o.from)),all=[]
  for(let side=0;side<2;side++){
   const at=new Map()
   for(const p of S[side])if(p>=0&&p<FIN)at.set(p,(at.get(p)||0)+1)
   for(const [s,n] of at)all.push({side,s,n})
  }
  // 靠下的后画，叠高的棋子不会被上面一站的挡住
  all.sort((a,b)=>Y.XY[a.s][1]-Y.XY[b.s][1])
  pcsEl.innerHTML=all.map(x=>{
   const [cx,cy]=P(x.s),mv=x.side===g.turn&&can.has(x.s)
   return '<button class="yt-pc'+(mv?' mv':'')+(mv&&focus===x.s?' sel':'')+'" style="left:'+(cx-hit/2)+'px;top:'+(cy-hit/2)+'px" data-from="'+x.s+'"'+(mv?'':' tabindex="-1" disabled')+
    ' aria-label="'+tr(SIDE[x.side])+(x.n>1?' ×'+x.n:'')+'">'+pile(x.side,x.n)+'</button>'
  }).join('')
 }
 // 两边的名字、还没上场的棋子（轮到自己时可以点它上场）、到家几枚
 function paintSeats(){
  const S=disp||g.pcs,can=list().some(o=>o.from===RES),over=g.phase==='over'&&!busy
  seatsEl.innerHTML=[0,1].map(side=>{
   const res=S[side].filter(p=>p===RES).length,fin=S[side].filter(p=>p===FIN).length
   const on=!over&&(frozen?frozen.turn:g.turn)===side,mv=can&&side===g.turn
   return '<div class="yt-seat'+(on?' on':'')+(over&&g.winner===side?' win':'')+'"><span class="yt-who">'+chip(side,8,2)+'<b>'+tr(SIDE[side])+(ai()?' · '+tr(side?'电脑':'你'):'')+'</b></span>'+
    '<span class="yt-bank">'+(res?'<button class="yt-res'+(mv?' mv':'')+(mv&&focus===RES?' sel':'')+'" data-from="'+RES+'"'+(mv?'':' tabindex="-1" disabled')+' aria-label="'+tr('没上场的棋子')+' ×'+res+'">'+chip(side,8,2).repeat(res)+'</button>':'<span></span>')+
    '<small>'+tr('到家 {n}/4',{n:fin})+'</small></span></div>'
  }).join('')
 }
 // 落点：鼠标指着的棋子只是预览；选中的棋子（有两条路可选时）才能点
 function paintMarks(){
  const from=focus!=null?focus:hover
  let out=''
  if(from!=null)list().forEach((o,i)=>{
   if(o.from!==from)return
   const fin=o.to===FIN,at=fin?0:o.to,[cx,cy]=P(at),cap=!fin&&g.pcs[1-g.turn].includes(o.to),go=focus===from
   const d=big(at)?16*u+8:hit // 四个角和中心的圈大，框也大一圈
   out+='<button class="yt-to'+(cap?' cap':'')+(fin?' fin':'')+(go?' can':'')+(kbd&&i===kb?' sel':'')+'" style="left:'+(cx-d/2)+'px;top:'+(cy-d/2)+'px;width:'+d+'px;height:'+d+'px" data-o="'+i+'"'+(go?'':' tabindex="-1"')+
    ' aria-label="'+tr(fin?'到家':cap?'吃子':o.short?'抄近路':'走到这里')+'">'+(fin?FLAGS:'')+'</button>'
  })
  marksEl.innerHTML=out
 }
 function paintSticks(){
  stickEls.forEach((x,i)=>{
   const key=faces[i]?'f':'r'
   if(x.dataset.k!==key){x.dataset.k=key;x.innerHTML=stick(faces[i],2)}
  })
 }
 function paint(){
  const over=g.phase==='over'&&!busy,A=ai()?0:1
  // 木棍抛出去的时候，手边的框里是空的
  sticksEl.classList.toggle('out',!!frozen&&frozen.phase==='throw')
  const turn=frozen?frozen.turn:g.turn,phase=frozen?frozen.phase:g.phase,pend=frozen?frozen.pend:g.pend
  for(const x of el.querySelectorAll('[data-mode]'))x.setAttribute('aria-selected',String(x.dataset.mode===data.mode))
  paintSeats();paintPieces();paintMarks()
  if(!busy)paintSticks()
  const canThrow=!busy&&g.phase==='throw'&&humanTurn()
  sticksEl.disabled=!canThrow
  sticksEl.classList.toggle('ready',canThrow)
  const tc=COL[over?g.winner:turn],turnEl=q('.yt-turn')
  sticksEl.style.setProperty('--tc',tc);turnEl.style.setProperty('--tc',tc)
  turnEl.textContent=tr(over?WON[A][g.winner]:TURN[phase==='throw'?'throw':'move'][A][turn])
  // 掷出来还没走的步数：有两种以上时可以点着换
  const mine=myMove(),multi=new Set(pend).size>1
  q('.yt-pend').innerHTML=pend.map(r=>'<button class="yt-chip'+(mine&&r===pickR?' on':'')+'" data-r="'+r+'"'+(mine&&multi?'':' tabindex="-1" disabled')+'><i>'+tr(Y.NAMES[r])+'</i>'+r+'</button>').join('')
  let hint=msg
  if(!hint&&!busy&&!over&&humanTurn()){
   if(g.phase==='throw')hint=tr('点木棍')
   else if(focus!=null&&list().filter(o=>o.from===focus).length>1)hint=tr('选落点：抄近路，还是接着走外圈')
   else if(opts().length>1)hint=tr('选一枚棋子')
  }
  q('.yt-msg').textContent=hint
  q('[data-act=undo]').disabled=busy||!undoSnap||g.phase==='over'
  const tally=ai()?tr('战绩：{w} 胜 {l} 负',data.tally.ai):tr('双人：红 {a} 胜 · 蓝 {b} 胜',data.tally.pvp)
  q('.yt-tally').textContent=tally
  overEl.hidden=!(over&&panel)
  if(over){
   overEl.querySelector('strong').textContent=tr(WON2[A][g.winner])
   overEl.querySelector('b').textContent=tr('四枚棋子全部到家')
   overEl.querySelector('p').textContent=tally
  }
 }
 // 棋盘 = 30 份 + 四周留白（放得下角上的大圈，和最上面一排叠起来的四枚棋子）。一份 k 像素；大一点的棋盘用 3 像素一格的像素画
 function fit(){
  const W=root.clientWidth,H=root.clientHeight
  if(!W||!H)return
  const wide=W>=720&&H>=440
  const room=wide?Math.min(W-24-28-212-4,H-44-4):W-24-4
  k=Math.floor((room-68)/30)
  if(k>=15){u=3;k=Math.min(16,k)}
  else{u=2;k=Math.max(8,Math.min(14,Math.floor((room-52)/30)))}
  m=8*u+10;hit=u===3?44:36
  el.style.setProperty('--w',(30*k+2*m+4)+'px')
  el.style.setProperty('--hit',hit+'px')
  el.classList.toggle('wide',wide)
  stage.resize(30*k+2*m)
  drawBoard();paint()
 }

 // ----- 事件 -----
 el.addEventListener('click',e=>{
  // 木棍还在翻滚或者刚落稳：点一下棋盘就接着往下
  if(e.target===cv){next();return}
  const md=e.target.closest('[data-mode]')
  if(md){
   if(md.dataset.mode!==data.mode){data.mode=md.dataset.mode;api.sfx('tap');open()}
   return
  }
  const a=e.target.closest('[data-act]')
  if(a){
   const act=a.dataset.act
   if(a.disabled)return
   if(act==='throw'){if(humanTurn())doThrow()}
   else if(act==='undo')undo()
   else if(act==='again'){api.sfx('open');newGame()}
   else if(act==='peek'){panel=false;paint()}
   else if(act==='new'){
    if(g.phase==='over'||fresh(g)||confirming){api.sfx('open');newGame();return}
    confirming=true;newBtn.textContent=tr('放弃这局？');newBtn.classList.add('warn')
    confirmTimer=setTimeout(cancelConfirm,3000)
   }
   return
  }
  if(!myMove())return
  const c=e.target.closest('[data-r]')
  if(c){pickR=+c.dataset.r;focus=null;kbd=false;kb=0;api.sfx('tap');paint();return}
  const to=e.target.closest('.yt-to.can')
  if(to){doMove(list()[+to.dataset.o]);return}
  const pc=e.target.closest('[data-from]')
  if(pc){
   const from=+pc.dataset.from,L=list().filter(o=>o.from===from)
   if(!L.length)return
   kbd=false
   if(L.length===1){doMove(L[0]);return}
   focus=focus===from?null:from
   api.sfx('tap');paint();return
  }
  if(focus!=null){focus=null;kbd=false;paint()}
 })
 const unitAt=t=>{
  const x=t&&t.closest?t.closest('[data-from]'):null
  return x&&!x.disabled?+x.dataset.from:null
 }
 el.addEventListener('pointermove',e=>{
  if(e.pointerType!=='mouse')return
  const h=myMove()?unitAt(e.target):null
  if(kbd){kbd=false;focus=null;hover=h;paint()}
  else if(h!==hover){hover=h;paintMarks()}
 })
 el.addEventListener('pointerleave',()=>{if(hover!=null){hover=null;paintMarks()}})
 function onKey(e){
  const key=e.key
  if(e.metaKey||e.ctrlKey){
   if(key==='z'||key==='Z'){e.preventDefault();undo()}
   return
  }
  if(e.altKey)return
  if(key.startsWith('Arrow')){
   if(!myMove())return
   e.preventDefault()
   if(document.activeElement instanceof HTMLButtonElement)document.activeElement.blur()
   if(key==='ArrowUp'||key==='ArrowDown'){
    const vals=[...new Set(g.pend)]
    pickR=vals[(vals.indexOf(pickR)+(key==='ArrowUp'?vals.length-1:1))%vals.length]
    kb=0
   }else{
    const n=list().length
    kb=kbd?(kb+(key==='ArrowLeft'?n-1:1))%n:0
   }
   kbd=true;focus=list()[kb].from
   paint()
  }
  else if((key===' '||key==='Enter')&&!(e.target instanceof HTMLButtonElement)){
   e.preventDefault()
   if(e.repeat)return
   if(tossing){next();return}
   if(busy||!humanTurn())return
   if(g.phase==='throw')doThrow()
   else if(myMove()){
    const L=list()
    if(kbd&&L[kb])doMove(L[kb])
    else{kbd=true;kb=0;focus=L[0].from;paint()}
   }
  }
  else if(key==='z'||key==='Z')undo()
 }
 document.addEventListener('keydown',onKey)
 window.addEventListener('resize',fit)

 open()
 // 这个游戏多数人没玩过：第一次进来先把规则摆出来
 if(!data.seen){data.seen=true;save();api.rules()}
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
 id:'yut',cat:'duo',name:'掷柶',desc:'韩国传统棋戏，掷四根木棍走棋',
 rules:RULES,
 // 图例：五种结果各长什么样
 rulesMore:()=>'<div class="yt-legend">'+[1,2,3,4,5].map(r=>'<span><i>'+[0,1,2,3].map(i=>stick(r<5&&i<r,1)).join('')+'</i><small>'+tr(Y.NAMES[r])+' '+r+'</small></span>').join('')+'</div>',
 icon:[
  '................',
  '.###.....###....',
  '.#y#.....#y#....',
  '.#r#.###.#r#.###',
  '.#y#.#y#.#y#.#w#',
  '.#y#.#r#.#y#.#w#',
  '.#r#.#y#.#r#.#w#',
  '.#y#.#y#.#y#.#w#',
  '.#y#.#r#.#y#.#w#',
  '.#r#.#y#.#r#.#w#',
  '.#y#.#y#.#y#.#w#',
  '.#y#.#r#.#y#.#w#',
  '.###.#y#.###.#w#',
  '.....#y#.....#w#',
  '.....###.....###',
  '................'],
 status(){
  const d=load(),G=d[d.mode],g=G.g
  if(g&&g.phase!=='over'&&!fresh(g))return tr(GOING[d.mode==='ai'?0:1][g.turn])
  const t=d.tally.ai
  return t.w+t.l?tr('{w} 胜 {l} 负',t):''
 },
 mount
})

RestAnytime.strings('yut',{
 en:{
  '掷柶':'Yut Nori','韩国传统棋戏，掷四根木棍走棋':'A traditional Korean race game played with four sticks','掷柶棋盘':'Yut Nori board','模式':'Mode',
  '猪':'Pig','狗':'Dog','羊':'Sheep','牛':'Cow','马':'Horse','再掷一次':'Throw again',
  '红方':'Red','蓝方':'Blue','你':'You','电脑':'CPU','到家 {n}/4':'Home {n}/4','没上场的棋子':'Pieces waiting to enter','掷木棍':'Throw the sticks',
  '轮到你掷':'Your throw','电脑掷…':'CPU throws…','红方掷':'Red to throw','蓝方掷':'Blue to throw',
  '轮到你走':'Your move','电脑走…':'CPU moves…','红方走':'Red to move','蓝方走':'Blue to move',
  '你赢了':'You win','电脑赢了':'CPU wins','红方胜':'Red wins','蓝方胜':'Blue wins','你赢了！':'You win!','红方胜！':'Red wins!','蓝方胜！':'Blue wins!',
  '四枚棋子全部到家':'All four pieces are home',
  '点木棍':'Tap the sticks','选一枚棋子':'Choose a piece','选落点：抄近路，还是接着走外圈':'Choose where to go: the shortcut or the outer path',
  '{k}：走 {n} 步':'{k}: move {n}','{k}：走 {n} 步，再掷一次':'{k}: move {n} and throw again',
  '吃掉 1 枚，再掷一次':'Captured a piece: throw again','吃掉 {n} 枚，再掷一次':'Captured {n} pieces: throw again',
  '叠在一起，以后一起走':'Stacked: they move together from now on','1 枚到家':'A piece is home','{n} 枚到家':'{n} pieces are home','，':'. ',
  '收回刚才这步（Z）':'Take back that move (Z)','看看棋盘':'View board',
  '战绩：{w} 胜 {l} 负':'Record: {w} W · {l} L','双人：红 {a} 胜 · 蓝 {b} 胜':'2 players: Red {a} · Blue {b}','{w} 胜 {l} 负':'{w} W · {l} L',
  '空格掷木棍 · 回车走棋 · Z 悔棋':'Space to throw · Enter to move · Z to take back','← → 选棋子 · ↑ ↓ 换步数':'← → choose a piece · ↑ ↓ switch result',
  '到家':'Home','吃子':'Capture','抄近路':'Shortcut','走到这里':'Move here',
  '进行中 · 轮到你':'In progress · your turn','进行中 · 轮到电脑':"In progress · CPU's turn",'进行中 · 轮到红方':"In progress · Red's turn",'进行中 · 轮到蓝方':"In progress · Blue's turn",
  '轮流掷四根木棍：平面（没有花纹的一面）朝上几根走几步，四根全是圆面走 5 步。掷出牛（4 步）或马（5 步）再掷一次。':'Take turns throwing four sticks. Move one step for each stick that lands flat (plain) side up; four round sides up moves 5. Cow (4) and Horse (5) earn another throw.',
  '棋子从右下角出发，逆时针前进，走过出发点就到家。四枚棋子先全部到家的一方获胜。':'Pieces start at the bottom-right corner and travel counter-clockwise. A piece is home once it passes the start. The first side to bring all four home wins.',
  '正好停在角上或中心的大圈时，下一步可以走对角线抄近路。':'A piece that stops exactly on a big circle (a corner or the centre) may take the diagonal shortcut on its next move.',
  '停在对方的棋子上，把它送回起点，自己再掷一次；停在自己的棋子上就叠起来，以后一起走。':"Land on an opponent's piece to send it back to the start and throw again. Land on your own piece to stack them: they move together from then on."
 },
 ja:{
  '掷柶':'ユンノリ','韩国传统棋戏，掷四根木棍走棋':'韓国の伝統すごろく。4本の棒を投げて進む','掷柶棋盘':'ユンノリの盤','模式':'モード',
  '猪':'豚','狗':'犬','羊':'羊','牛':'牛','马':'馬','再掷一次':'もう一度',
  '红方':'赤','蓝方':'青','你':'あなた','电脑':'CPU','到家 {n}/4':'ゴール {n}/4','没上场的棋子':'出番待ちの駒','掷木棍':'棒を投げる',
  '轮到你掷':'あなたが投げる','电脑掷…':'CPUが投げる…','红方掷':'赤が投げる番','蓝方掷':'青が投げる番',
  '轮到你走':'あなたが動かす','电脑走…':'CPUが動かす…','红方走':'赤が動かす番','蓝方走':'青が動かす番',
  '你赢了':'あなたの勝ち','电脑赢了':'CPUの勝ち','红方胜':'赤の勝ち','蓝方胜':'青の勝ち','你赢了！':'あなたの勝ち！','红方胜！':'赤の勝ち！','蓝方胜！':'青の勝ち！',
  '四枚棋子全部到家':'4つの駒がすべてゴール',
  '点木棍':'棒をタップ','选一枚棋子':'駒を選んでください','选落点：抄近路，还是接着走外圈':'行き先を選ぶ：近道か、外回りか',
  '{k}：走 {n} 步':'{k}：{n}マス進む','{k}：走 {n} 步，再掷一次':'{k}：{n}マス進んで、もう一度',
  '吃掉 1 枚，再掷一次':'駒を1つ取りました。もう一度投げられます','吃掉 {n} 枚，再掷一次':'駒を{n}つ取りました。もう一度投げられます',
  '叠在一起，以后一起走':'重なりました。以後は一緒に進みます','1 枚到家':'1つゴール','{n} 枚到家':'{n}つゴール','，':'。',
  '收回刚才这步（Z）':'今の一手を戻す（Z）','看看棋盘':'盤面を見る',
  '战绩：{w} 胜 {l} 负':'戦績：{w} 勝 {l} 敗','双人：红 {a} 胜 · 蓝 {b} 胜':'ふたりで：赤 {a} 勝 · 青 {b} 勝','{w} 胜 {l} 负':'{w} 勝 {l} 敗',
  '空格掷木棍 · 回车走棋 · Z 悔棋':'スペースで投げる · Enter で進む · Z で待った','← → 选棋子 · ↑ ↓ 换步数':'← → 駒を選ぶ · ↑ ↓ 目を切り替え',
  '到家':'ゴール','吃子':'取る','抄近路':'近道','走到这里':'ここへ進む',
  '进行中 · 轮到你':'プレイ中 · あなたの番','进行中 · 轮到电脑':'プレイ中 · CPUの番','进行中 · 轮到红方':'プレイ中 · 赤の番','进行中 · 轮到蓝方':'プレイ中 · 青の番',
  '轮流掷四根木棍：平面（没有花纹的一面）朝上几根走几步，四根全是圆面走 5 步。掷出牛（4 步）或马（5 步）再掷一次。':'4本の棒を交互に投げます。平らな面（模様のない面）が上になった本数だけ進み、4本とも丸い面なら5マス進みます。牛（4）と馬（5）が出たらもう一度投げられます。',
  '棋子从右下角出发，逆时针前进，走过出发点就到家。四枚棋子先全部到家的一方获胜。':'駒は右下の角から出発し、反時計回りに進みます。出発点を通り過ぎるとゴールです。4つの駒を先に全部ゴールさせた方の勝ちです。',
  '正好停在角上或中心的大圈时，下一步可以走对角线抄近路。':'角や中央の大きな丸にぴったり止まると、次の手で斜めの近道を通れます。',
  '停在对方的棋子上，把它送回起点，自己再掷一次；停在自己的棋子上就叠起来，以后一起走。':'相手の駒のマスに止まると、その駒をスタートに戻してもう一度投げられます。自分の駒のマスに止まると重なり、以後は一緒に進みます。'
 }
})
})()
