// 纸牌接龙（Klondike）。
// 牌用 0..51 表示：花色 = c/13|0（0 黑桃 1 红心 2 梅花 3 方块，单数是红色），点数 = c%13（0 是 A，12 是 K）。
// 牌堆的名字：'s' 牌库，'w' 废牌，'f0'..'f3' 收牌区（按花色固定），'t0'..'t6' 七列牌。
;(()=>{
"use strict"
const MODES=[[1,'翻一张'],[3,'翻三张']]
const NAME={1:'翻一张',3:'翻三张'}
// 牌名、牌桌各处的名字和几句共用的话在 lib/cards.js 的 'cards' 范围里
const C=RestAnytimeCards,ct=C.t
const t=(s,v)=>RestAnytime.t(s,v,'solitaire')
const RANKS=['A','2','3','4','5','6','7','8','9','10','J','Q','K']
const SUITS=['黑桃','红心','梅花','方块']
const ABC='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
const suit=c=>c/13|0,rank=c=>c%13,red=c=>suit(c)&1
const ART=[
 ['....#....','...###...','..#####..','.#######.','#########','#########','.##.#.##.','....#....','...###...'],
 ['.........','.##...##.','####.####','#########','#########','.#######.','..#####..','...###...','....#....'],
 ['...###...','..#####..','...###...','.##.#.##.','#########','#########','.##.#.##.','....#....','...###...'],
 ['....#....','...###...','..#####..','.#######.','#########','.#######.','..#####..','...###...','....#....']
].map((rows,s)=>s&1?rows.map(r=>r.replace(/#/g,'r')):rows)
// 牌库翻完以后空位上的“再来一轮”箭头
const AGAIN=[
 '............',
 '...#####....',
 '..#######...',
 '.###...###..',
 '.##.....##..',
 '.##...######',
 '.##....####.',
 '.##.....##..',
 '.###........',
 '..######....',
 '...#####....',
 '............']
const fmt=ms=>{
 const s=Math.floor(ms/1000)
 return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')
}
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{}
const load=()=>obj(RestAnytime.store.get('solitaire',null))

// ----- 牌局和一行文字互相转换：存档用这一行 -----
// 牌库|废牌|四个收牌区的张数+废牌摊开几张|七列（开头的数字是扣着的张数）
function enc(s){
 const str=a=>a.map(c=>ABC[c]).join('')
 return [str(s.stock),str(s.waste),s.found.map(n=>n.toString(36)).join('')+s.fan,...s.tab.map((t,i)=>s.down[i]+str(t))].join('|')
}
function dec(text){
 if(typeof text!=='string')return null
 const p=text.split('|')
 if(p.length!==10||!/^[A-Za-z]*$/.test(p[0]+p[1])||!/^[0-9a-d]{4}[0-3]$/.test(p[2]))return null
 const seen=new Array(52).fill(false)
 let ok=true
 const arr=t=>[...t].map(ch=>{
  const c=ABC.indexOf(ch)
  if(seen[c])ok=false
  seen[c]=true
  return c
 })
 const s={stock:arr(p[0]),waste:arr(p[1]),found:[...p[2].slice(0,4)].map(ch=>parseInt(ch,36)),fan:+p[2][4],tab:[],down:[]}
 s.found.forEach((n,su)=>{
  for(let k=0;k<n;k++){
   if(seen[su*13+k])ok=false
   seen[su*13+k]=true
  }
 })
 for(let i=0;i<7;i++){
  const m=/^([0-9])([A-Za-z]*)$/.exec(p[3+i])
  if(!m)return null
  const t=arr(m[2]),d=+m[1]
  if(d>Math.max(0,t.length-1))return null
  // 翻开的牌必须是红黑相间、依次小一点的一串
  for(let k=d+1;k<t.length;k++)if(red(t[k])===red(t[k-1])||rank(t[k])!==rank(t[k-1])-1)return null
  s.tab.push(t);s.down.push(d)
 }
 if(!ok||seen.includes(false))return null
 s.fan=Math.max(Math.min(1,s.waste.length),Math.min(s.fan,s.waste.length))
 return s
}
const valid=g=>!!g&&typeof g==='object'&&!!dec(g.s)
// 撤销记录每步只记几个字符，走多少步都存得下：
// 'd'/'r' + 之前摊开的张数（翻牌 / 把废牌翻回牌库）；'m' + 从哪 + 到哪 + 张数 + 有没有顺带翻开一张 + 之前摊开的张数
const UNDO=/^(?:[dr][0-3]|m[wa-d0-6][a-d0-6][1-9a-d][01][0-3])$/
const pileChar=p=>p==='w'?'w':p[0]==='f'?'abcd'[+p[1]]:p[1]
const pileOf=ch=>ch==='w'?'w':ch>='a'?'f'+'abcd'.indexOf(ch):'t'+ch
function deal(){
 const deck=Array.from({length:52},(_,i)=>i)
 for(let i=51;i>0;i--){
  const j=Math.random()*(i+1)|0
  ;[deck[i],deck[j]]=[deck[j],deck[i]]
 }
 const s={stock:[],waste:[],fan:0,found:[0,0,0,0],tab:[],down:[]}
 for(let i=0;i<7;i++){s.tab.push(deck.splice(0,i+1));s.down.push(i)}
 s.stock=deck
 return{s:enc(s),moves:0,elapsed:0,undo:[]}
}

function mount(root,api){
 const t=api.t
 const data=load()
 data.games=obj(data.games);data.won=obj(data.won);data.best=obj(data.best)
 let mode=data.mode===3?3:1
 let game,S,M=null,paused=document.hidden,lastTick=performance.now()
 let confirming=false,confirmTimer=0,newBest=false,auto=false,autoTimer=0,drag=null,marked=null
 let pos=[],at=[],boardH=0

 const el=document.createElement('div')
 el.className='so-app'
 el.innerHTML=
  '<div class="so-top"><div class="seg" role="tablist" aria-label="'+t('翻牌方式')+'">'+
   MODES.map(([k,n])=>'<button role="tab" data-mode="'+k+'">'+t(n)+'</button>').join('')+
  '</div><div class="so-stats">'+
   '<div class="so-stat"><span class="g-label">'+t('步数')+'</span><span class="g-num so-moves">0</span></div>'+
   '<div class="so-stat"><span class="g-label">'+t('用时')+'</span><span class="g-num so-clock">00:00</span></div>'+
  '</div></div>'+
  '<div class="so-wrap"><div class="so-board" aria-label="'+ct('牌桌')+'"></div>'+
   '<div class="g-over so-win" hidden><div><strong>'+t('完成！')+'</strong><b class="so-wintime"></b><p class="so-winnote"></p><button class="btn primary so-again">'+t('再来一局')+'</button></div></div></div>'+
  '<div class="so-side">'+
   '<div class="so-tools">'+
    '<button class="btn big so-undo" title="'+ct('撤销（Z）')+'">'+t('撤销')+'</button>'+
    '<button class="btn big so-new">'+t('新的一局')+'</button>'+
   '</div>'+
   '<p class="so-tally"></p>'+
   '<p class="so-help">'+ct('点一下牌自动走 · 也可以拖')+'<br>'+t('空格翻牌 · Z 撤销')+'</p>'+
  '</div>'+
  // 牌背的花纹：一小块格子，所有牌背共用
  '<svg class="so-defs" width="0" height="0" aria-hidden="true"><defs><pattern id="so-pat" width="4" height="4" patternUnits="userSpaceOnUse">'+
   '<rect x="1" y="1" width="1" height="1"/><rect x="3" y="3" width="1" height="1"/></pattern></defs></svg>'
 root.append(el)
 const q=s=>el.querySelector(s)
 const board=q('.so-board'),clock=q('.so-clock'),newBtn=q('.so-new'),undoBtn=q('.so-undo')
 const slots={},cards=[]
 const slot=(p,inner,label)=>{
  const d=document.createElement('div')
  d.className='so-slot';d.dataset.p=p;d.innerHTML=inner||''
  if(label)d.setAttribute('aria-label',label)
  board.append(d);slots[p]=d
 }
 slot('s',api.icon(AGAIN,24),ct('牌库'));slot('w','',ct('废牌'))
 for(let s=0;s<4;s++)slot('f'+s,api.icon(ART[s],27),ct(SUITS[s]+'收牌区'))
 for(let i=0;i<7;i++)slot('t'+i,'',ct('第 {n} 列',{n:i+1}))
 for(let c=0;c<52;c++){
  const d=document.createElement('div')
  d.className='so-card';d.dataset.c=c
  d.innerHTML='<span class="so-idx"><span>'+RANKS[rank(c)]+'</span>'+api.icon(ART[suit(c)],9)+'</span>'+
   '<span class="so-big">'+api.icon(ART[suit(c)],27)+'</span>'+
   '<svg class="so-back" aria-hidden="true"><rect width="100%" height="100%" fill="url(#so-pat)"/></svg>'
  board.append(d);cards.push(d)
 }

 const busy=()=>auto||won()
 const won=()=>S.found.every(n=>n===13)
 function save(){
  data.mode=mode
  api.store.set('solitaire',data)
 }
 function open(m){
  tick();stopAuto()
  mode=m
  if(!valid(data.games[m]))data.games[m]=deal()
  game=data.games[m]
  S=dec(game.s);game.s=enc(S)
  game.undo=Array.isArray(game.undo)&&game.undo.every(u=>typeof u==='string'&&UNDO.test(u))?game.undo:[]
  game.elapsed=Math.max(0,+game.elapsed||0);game.moves=Math.max(0,Math.floor(+game.moves||0))
  if(won())game.undo=[]
  drag=null;newBest=false
  cancelConfirm();save();paint();checkAuto()
 }

 // ----- 规则 -----
 function legal(run,to){
  const lead=run[0]
  if(to[0]==='f')return run.length===1&&suit(lead)===+to[1]&&rank(lead)===S.found[+to[1]]
  const t=S.tab[+to[1]]
  if(!t.length)return rank(lead)===12
  const top=t[t.length-1]
  return red(top)!==red(lead)&&rank(top)===rank(lead)+1
 }
 function take(from,n){
  if(from==='w'){
   const c=S.waste.pop()
   S.fan=Math.max(Math.min(1,S.waste.length),S.fan-1)
   return [c]
  }
  if(from[0]==='f'){
   const su=+from[1]
   return [su*13+--S.found[su]]
  }
  const i=+from[1],t=S.tab[i],run=t.splice(t.length-n,n)
  if(t.length&&S.down[i]>=t.length)S.down[i]=t.length-1   // 露出来的牌自动翻开
  return run
 }
 function give(to,run){
  if(to[0]==='f')S.found[+to[1]]++
  else S.tab[+to[1]].push(...run)
 }
 // 点一下时去哪：先收牌区，再接到别的列上，最后才是空列
 function bestMove(from,run){
  const f='f'+suit(run[0])
  if(legal(run,f))return f
  const start=from[0]==='t'?+from[1]+1:0
  let empty=null
  for(let k=0;k<7;k++){
   const i=(start+k)%7,to='t'+i
   if(to===from||!legal(run,to))continue
   if(S.tab[i].length)return to
   if(empty===null)empty=to
  }
  // K 已经在自己那列的最底下，再挪去空列没有意义
  if(empty&&from[0]==='t'&&S.tab[+from[1]].length===run.length)return null
  return empty
 }

 // ----- 操作 -----
 function move(from,n,to){
  tick()
  const fan=S.fan,i=from[0]==='t'?+from[1]:-1,d=i<0?0:S.down[i]
  give(to,take(from,n))
  game.undo.push('m'+pileChar(from)+pileChar(to)+n.toString(36)+(i>=0&&S.down[i]<d?1:0)+fan)
  game.moves++
  api.sfx('tap');commit()
 }
 function draw(){
  if(busy()||(!S.stock.length&&!S.waste.length))return
  tick()
  game.undo.push((S.stock.length?'d':'r')+S.fan)
  game.moves++
  if(S.stock.length){
   const n=Math.min(mode,S.stock.length)
   for(let k=0;k<n;k++)S.waste.push(S.stock.pop())
   S.fan=n
  }else{
   S.stock=S.waste.reverse();S.waste=[];S.fan=0
  }
  api.sfx('note');commit()
 }
 function undo(){
  if(busy()||!game.undo.length)return
  const u=game.undo.pop(),s=dec(game.s)
  if(u[0]==='d'){
   for(let k=s.fan;k>0;k--)s.stock.push(s.waste.pop())
  }else if(u[0]==='r'){
   s.waste=s.stock.reverse();s.stock=[]
  }else{
   const from=pileOf(u[1]),to=pileOf(u[2]),n=parseInt(u[3],36)
   const run=to[0]==='f'?[+to[1]*13+--s.found[+to[1]]]:s.tab[+to[1]].splice(-n,n)
   if(from==='w')s.waste.push(...run)
   else if(from[0]==='f')s.found[+from[1]]++
   else{
    if(u[4]==='1')s.down[+from[1]]++
    s.tab[+from[1]].push(...run)
   }
  }
  s.fan=+u[u.length-1]
  // 退回去的牌局再检查一遍；记录要是坏了就整个丢掉，牌局保持不动
  const back=dec(enc(s))
  if(back){
   tick()
   S=back;game.s=enc(S);game.moves=Math.max(0,game.moves-1)
   api.sfx('erase')
  }else game.undo=[]
  save();paint()
 }
 function commit(){
  game.s=enc(S)
  if(won()){
   tick();stopAuto()
   game.undo=[]
   data.won[mode]=(Math.floor(+data.won[mode])||0)+1
   if(!(data.best[mode]>0)||game.elapsed<data.best[mode]){data.best[mode]=game.elapsed;newBest=true}
   api.sfx('win')
  }
  save();paint();checkAuto()
 }
 // 牌全翻开、牌库和废牌都空了：剩下的自动收完
 function checkAuto(){
  if(auto||won()||S.stock.length||S.waste.length||S.down.some(Boolean))return
  auto=true;drag=null
  autoTimer=setInterval(autoStep,90)
  paint()
 }
 function autoStep(){
  if(paused)return
  for(let i=0;i<7;i++){
   const t=S.tab[i],c=t[t.length-1]
   if(t.length&&rank(c)===S.found[suit(c)]){
    tick()
    t.pop();S.found[suit(c)]++;game.moves++
    api.sfx('note');commit()
    return
   }
  }
  stopAuto();paint()
 }
 function stopAuto(){
  clearInterval(autoTimer);auto=false
 }
 function newGame(){
  data.games[mode]=null
  open(mode);api.sfx('open')
 }
 function cancelConfirm(){
  clearTimeout(confirmTimer);confirming=false
  newBtn.textContent=t('新的一局');newBtn.classList.remove('warn')
 }

 // ----- 绘制：每张牌都是绝对定位，坐标在这里算 -----
 const X=i=>i*(M.w+M.gap)
 // 一列牌太长时先压扣着的牌，再压翻开的牌
 function offsets(n,d){
  const u=Math.max(0,n-d-1),room=M.colH-M.h
  let od=M.dn,ou=M.un
  if(d&&d*od+u*ou>room)od=Math.max(M.dMin,Math.min(M.dn,Math.floor((room-u*ou)/d)))
  if(u&&d*od+u*ou>room)ou=Math.max(M.uMin,Math.min(M.un,Math.floor((room-d*od)/u)))
  return [od,ou]
 }
 function paint(){
  if(!M||!S)return
  const y0=M.h+M.rowGap
  const put=(c,p,i,x,y,down,show)=>{
   pos[c]={x,y};at[c]={p,i}
   const e=cards[c]
   e.className='so-card'+(red(c)?' so-red':'')+(down?' so-down':'')+(p==='s'?' so-stock':'')
   e.style.left=x+'px';e.style.top=y+'px';e.style.zIndex=i+1
   e.hidden=!show
   e.setAttribute('aria-label',down?ct('扣着的牌'):C.name(c))
  }
  S.stock.forEach((c,i)=>put(c,'s',i,0,0,true,i===S.stock.length-1))
  const base=S.waste.length-S.fan
  S.waste.forEach((c,i)=>put(c,'w',i,X(1)+Math.max(0,i-base)*M.fan,0,false,i>=base-1))
  S.found.forEach((n,su)=>{
   for(let k=0;k<n;k++)put(su*13+k,'f'+su,k,X(3+su),0,false,k>=n-2)
  })
  boardH=M.boardH
  S.tab.forEach((t,i)=>{
   const [od,ou]=offsets(t.length,S.down[i])
   let y=y0
   t.forEach((c,k)=>{
    put(c,'t'+i,k,X(i),y,k<S.down[i],true)
    if(k<t.length-1)y+=k<S.down[i]?od:ou
   })
   boardH=Math.max(boardH,y+M.h)
  })
  board.style.height=boardH+'px'
  const at0=(p,x,y)=>{slots[p].style.left=x+'px';slots[p].style.top=y+'px'}
  at0('s',0,0);at0('w',X(1),0)
  for(let s=0;s<4;s++)at0('f'+s,X(3+s),0)
  for(let i=0;i<7;i++)at0('t'+i,X(i),y0)
  slots.s.classList.toggle('so-again',!S.stock.length&&S.waste.length>0)
  if(marked)marked.classList.remove('so-tgt')
  marked=null

  for(const b of el.querySelectorAll('.seg button'))b.setAttribute('aria-selected',String(+b.dataset.mode===mode))
  undoBtn.disabled=busy()||!game.undo.length
  q('.so-moves').textContent=game.moves
  clock.textContent=fmt(game.elapsed)
  const n=Math.floor(+data.won[mode])||0,best=+data.best[mode]||0
  q('.so-tally').textContent=n?C.count('已赢 {n} 局',n)+(best?' · '+ct('最佳 {t}',{t:fmt(best)}):''):''
  q('.so-win').hidden=!won()
  if(won()){
   q('.so-wintime').textContent=fmt(game.elapsed)
   q('.so-winnote').textContent=t(NAME[mode])+' · '+C.count('{n} 步',game.moves)+(newBest?' · '+ct('新的最佳成绩！'):best?' · '+ct('最佳 {t}',{t:fmt(best)}):'')
  }
 }
 // 牌的大小按窗口算成整数像素；字只用 12 / 24，花色图标是 9 像素图的整数倍
 function fit(){
  const W=root.clientWidth,H=root.clientHeight
  if(!W||!H)return
  const dims=w=>{
   const big=w>=72
   return{w,h:Math.round(w*1.4),fs:big?24:12,un:big?32:22,uMin:big?26:15,dn:big?12:8,dMin:big?6:4}
  }
  // 两种排法各算一遍牌能多大：窄屏按钮在上下，宽屏按钮在右边
  const plan=wide=>{
   el.classList.toggle('so-wide',wide)
   const availW=wide?W-24-28-212:W-16
   const room=wide?H-44:H-48-q('.so-top').offsetHeight-q('.so-side').offsetHeight
   let gap=wide?16:W>=520?10:6
   let w=Math.min(wide?96:80,Math.floor((availW-6*gap)/7))
   if(wide&&w<72){gap=10;w=Math.min(71,Math.floor((availW-6*gap)/7))}
   const rowGap=gap===16?16:10
   // 窗口太矮就把牌缩小，至少让刚发好的牌整齐放下
   while(w>40){
    const m=dims(w)
    if(2*m.h+rowGap+6*m.dn+7*m.un<=room)break
    w--
   }
   return Object.assign(dims(Math.max(28,w)),{wide,gap,rowGap,room})
  }
  if(W>=760&&H>=420)M=plan(true)
  else{
   M=plan(false)
   if(W>=600&&W>H){
    const m=plan(true)
    if(m.w>=M.w)M=m;else el.classList.remove('so-wide')
   }
  }
  const {wide,gap,rowGap,room}=M
  M.fan=Math.min(Math.floor((M.w+gap)/2),M.fs===24?46:26)
  M.boardH=Math.max(2*M.h+rowGap+4*M.un,Math.min(room,wide?2*M.h+rowGap+6*M.dn+12*M.un:640))
  M.colH=M.boardH-M.h-rowGap
  const k=M.fs/12,bi=9*Math.max(2,Math.round((M.w-4)/17)),strip=M.fs+4
  const set=(n,v)=>el.style.setProperty(n,v+'px')
  const bw=7*M.w+6*gap,tw=Math.max(bw,Math.min(W-16,372))   // 牌缩小以后，上下两排按钮不跟着变窄
  set('--w',M.w);set('--h',M.h);set('--bw',bw);set('--tw',tw);set('--fs',M.fs);set('--si',9*k);set('--bi',bi);set('--ai',12*Math.max(2,Math.round(M.w/24)))
  el.classList.toggle('so-tight',!wide&&tw<350)
  set('--bx',Math.floor((M.w-4-bi)/2));set('--by',strip+Math.floor((M.h-4-strip-bi)/2))
  q('#so-pat').setAttribute('patternTransform','scale('+(k+1)+')')
  drag=null
  paint()
 }

 // ----- 计时：走了第一步才开始，暂停时不走 -----
 function tick(){
  const now=performance.now()
  if(game&&game.moves>0&&!paused&&!won()){
   game.elapsed+=now-lastTick
   const t=fmt(game.elapsed)
   if(clock.textContent!==t)clock.textContent=t
  }
  lastTick=now
 }
 let beats=0
 const timer=setInterval(()=>{tick();if(++beats%20===0&&!paused&&game.moves>0&&!won())save()},250)

 // ----- 点和拖：同一套指针事件 -----
 function onDown(e){
  if(drag||e.button>0||busy())return
  const ce=e.target.closest('.so-card'),se=e.target.closest('.so-slot')
  let d=null
  if(ce){
   const c=+ce.dataset.c,a=at[c]
   if(a.p==='s')d={stock:true}
   else if(a.p==='w'){if(a.i===S.waste.length-1)d={from:'w',run:[c]}}
   else if(a.p[0]==='f'){if(a.i===S.found[+a.p[1]]-1)d={from:a.p,run:[c]}}
   else if(a.i>=S.down[+a.p[1]])d={from:a.p,run:S.tab[+a.p[1]].slice(a.i)}
  }else if(se&&se.dataset.p==='s')d={stock:true}
  if(!d)return
  e.preventDefault()
  drag=Object.assign(d,{id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,dy:0,moving:false})
  try{board.setPointerCapture(e.pointerId)}catch{}
 }
 function onMove(e){
  const d=drag
  if(!d||e.pointerId!==d.id||!d.run)return
  const dx=Math.round(e.clientX-d.x),dy=Math.round(e.clientY-d.y)
  if(!d.moving&&Math.abs(dx)<6&&Math.abs(dy)<6)return
  d.moving=true;d.dx=dx;d.dy=dy
  d.run.forEach((c,k)=>{
   const s=cards[c].style
   s.left=(pos[c].x+dx)+'px';s.top=(pos[c].y+dy)+'px';s.zIndex=100+k
   cards[c].classList.add('so-drag')
  })
  mark(dropAt(d))
 }
 function onUp(e){
  const d=drag
  if(!d||e.pointerId!==d.id)return
  drag=null
  try{board.releasePointerCapture(e.pointerId)}catch{}
  if(d.stock)draw()
  else if(d.moving){
   const to=dropAt(d)
   if(to)move(d.from,d.run.length,to)
   else paint()
  }else if(d.from[0]!=='f'){
   // 收牌区里的牌只能拖回来，点它不动，免得误触
   const to=bestMove(d.from,d.run)
   if(to)move(d.from,d.run.length,to)
   else{api.sfx('bad');shake(d.run)}
  }
 }
 function onCancel(e){
  if(drag&&e.pointerId===drag.id){drag=null;paint()}
 }
 // 松手时落在哪：和拖着的那张牌重叠最多的合法位置
 function dropAt(d){
  const lead=d.run[0],x=pos[lead].x+d.dx,y=pos[lead].y+d.dy,y0=M.h+M.rowGap
  const over=(rx,ry,rw,rh)=>Math.max(0,Math.min(x+M.w,rx+rw)-Math.max(x,rx))*Math.max(0,Math.min(y+M.h,ry+rh)-Math.max(y,ry))
  let best=null,area=0
  const f='f'+suit(lead)
  if(d.from!==f&&legal(d.run,f)){
   // 拖到四个收牌区的任何一个上都算，牌会去自己花色的那一个
   area=over(X(3),0,X(6)+M.w-X(3),M.h)
   if(area)best=f
  }
  for(let i=0;i<7;i++){
   const to='t'+i
   if(to===d.from||!legal(d.run,to))continue
   const a=over(X(i),y0,M.w,boardH-y0)
   if(a>area){area=a;best=to}
  }
  return best
 }
 function mark(to){
  let e=null
  if(to){
   const c=to[0]==='f'?(S.found[+to[1]]?+to[1]*13+S.found[+to[1]]-1:-1):(S.tab[+to[1]].length?S.tab[+to[1]][S.tab[+to[1]].length-1]:-1)
   e=c<0?slots[to]:cards[c]
  }
  if(e===marked)return
  if(marked)marked.classList.remove('so-tgt')
  if(e)e.classList.add('so-tgt')
  marked=e
 }
 function shake(run){
  for(const c of run){
   const e=cards[c]
   e.classList.remove('so-no');void e.offsetWidth;e.classList.add('so-no')
  }
 }
 board.addEventListener('pointerdown',onDown)
 board.addEventListener('pointermove',onMove)
 board.addEventListener('pointerup',onUp)
 board.addEventListener('pointercancel',onCancel)
 board.addEventListener('lostpointercapture',onCancel)

 // 用鼠标点过的按钮不留焦点，空格才不会又按到它
 const blur=e=>{if(e.detail)e.currentTarget.blur()}
 q('.seg').addEventListener('click',e=>{
  const b=e.target.closest('[data-mode]')
  if(b&&+b.dataset.mode!==mode){open(+b.dataset.mode);api.sfx('tap')}
  if(b&&e.detail)b.blur()
 })
 undoBtn.onclick=e=>{blur(e);undo()}
 newBtn.onclick=e=>{
  blur(e)
  if(won()||!game.moves||confirming){newGame();return}
  confirming=true;newBtn.textContent=t('放弃这局？');newBtn.classList.add('warn')
  confirmTimer=setTimeout(cancelConfirm,3000)
 }
 q('.so-again').onclick=newGame
 function onKey(e){
  const k=e.key
  if(e.metaKey||e.ctrlKey){
   if(k==='z'||k==='Z'){e.preventDefault();undo()}
   return
  }
  if(e.altKey)return
  if(k==='z'||k==='Z')undo()
  else if(k===' '&&!(e.target.closest&&e.target.closest('button'))){e.preventDefault();draw()}
 }
 document.addEventListener('keydown',onKey)
 window.addEventListener('resize',fit)

 fit();open(mode)
 return{
  pause(){
   tick();paused=true;save()
   if(drag){drag=null;paint()}
  },
  resume(){lastTick=performance.now();paused=false;fit()},
  unmount(){
   tick();save()
   clearInterval(timer);clearInterval(autoTimer);clearTimeout(confirmTimer)
   document.removeEventListener('keydown',onKey)
   window.removeEventListener('resize',fit)
  }
 }
}

RestAnytime.register({
 id:'solitaire',name:'纸牌接龙',desc:'经典接龙，每局随机发牌',
 // 怎么玩：每条依次是中文、英文、日文
 rules:[
  ['目标是把四种花色的牌，各自按 A 到 K 的顺序收到上面一排右边的四个位置。','The goal is to build all four suits, each from ace up to king, on the four spaces at the right of the top row.','4 つのスートを、それぞれ A から K の順に、上の段の右側にある 4 か所へ積み上げるのが目的です。'],
  ['下面七列里的牌要红黑相间、从大到小往下接；翻开的一串牌可以一起移动。空出来的列只能放 K，或者以 K 开头的一串。','In the seven columns below, cards go in descending order with alternating colours; a face-up run can move together. An empty column takes only a king, or a run that starts with one.','下の 7 列では、赤と黒を交互に、大きい数字から小さい数字へ重ねます。表向きのひと続きはまとめて動かせます。空いた列に置けるのは K、または K から始まる並びだけです。'],
  ['点左上角的牌堆翻牌，翻出来的最上面一张可以用。牌堆翻完后再点一下，可以把翻过的牌重新翻一遍，次数不限。','Click the stock at the top left to turn cards; the top turned card can be played. When the stock runs out, click again to go through it once more, as often as you like.','左上の山札をクリックしてめくり、めくった中のいちばん上の 1 枚を使えます。山札がなくなったらもう一度クリックすると、何回でもめくり直せます。'],
  ['有「翻一张」和「翻三张」两种玩法，各自记成绩。发牌是随机的，不保证每一局都解得开。','Two variants, Draw 1 and Draw 3, each with its own records. Deals are random, so not every game can be won.','「1枚」と「3枚」の 2 通りがあり、成績は別々に記録されます。配り方はランダムなので、解けないこともあります。'],
  ['操作：点一下牌，它会自动走到能去的地方，也可以拖；空格翻牌，Z 撤销（可以一直撤到开局）。','Controls: click a card and it moves to wherever it fits, or drag it. Space turns the stock, Z undoes (all the way back to the deal).','操作：カードをクリックすると置ける場所へ自動で動きます。ドラッグでも動かせます。スペースで山札をめくる、Z で元に戻す（配った直後まで戻せます）。']
 ],
 icon:[
  '................',
  '.#########......',
  '.#bbbbbbb#......',
  '.#bwbwbwb#......',
  '.#bb###########.',
  '.#bw#wwwwwwwww#.',
  '.#bb#wwwwwwwww#.',
  '.#bw#wwrrwrrww#.',
  '.#bb#wrrrrrrrw#.',
  '.#bw#wrrrrrrrw#.',
  '.#bb#wwrrrrrww#.',
  '.####wwwrrrwww#.',
  '....#wwwwrwwww#.',
  '....#wwwwwwwww#.',
  '....###########.',
  '................'],
 status(){
  const d=load(),m=d.mode===3?3:1,g=obj(d.games)[m]
  if(valid(g)&&g.moves>0&&!dec(g.s).found.every(n=>n===13))return t('进行中 · '+NAME[m]+' {time}',{time:fmt(+g.elapsed||0)})
  const won=obj(d.won),n=(Math.floor(+won[1])||0)+(Math.floor(+won[3])||0)
  return n?C.count('已赢 {n} 局',n):''
 },
 mount
})

RestAnytime.strings('solitaire',{
 en:{'纸牌接龙':'Klondike',
  // 公共译文太长，24px 的两列按钮放不下
  '放弃这局？':'Give up?','经典接龙，每局随机发牌':'The classic solitaire, dealt fresh every game',
  '翻一张':'Draw 1','翻三张':'Draw 3','翻牌方式':'Draw mode','空格翻牌 · Z 撤销':'Space to draw · Z to undo',
  '进行中 · 翻一张 {time}':'In progress · Draw 1 · {time}','进行中 · 翻三张 {time}':'In progress · Draw 3 · {time}'},
 ja:{'纸牌接龙':'クロンダイク',
  '放弃这局？':'やめますか？','经典接龙，每局随机发牌':'おなじみのソリティア。毎回ランダムに配ります',
  '翻一张':'1枚','翻三张':'3枚','翻牌方式':'めくる枚数','空格翻牌 · Z 撤销':'スペースでめくる · Z で元に戻す',
  '进行中 · 翻一张 {time}':'プレイ中 · 1枚めくり {time}','进行中 · 翻三张 {time}':'プレイ中 · 3枚めくり {time}'}
})
})()
