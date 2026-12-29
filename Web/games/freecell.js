// 空当接龙。发牌和求解在 freecell-gen.js，牌面、尺寸、拖放在 lib/cards.js。
// 牌用 0..51 表示（同纸牌接龙）。牌堆的名字：'c0'..'c3' 空当，'f0'..'f3' 收牌区（按花色固定），'t0'..'t7' 八列牌。
;(()=>{
"use strict"
const C=RestAnytimeCards,G=FreecellGen
const {suit,rank,red,fmt}=C
const ct=C.t,t=(s,v)=>RestAnytime.t(s,v,'freecell')
const ABC='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{}
const load=()=>obj(RestAnytime.store.get('freecell',null))

// ----- 牌局和一行文字互相转换：存档用这一行 -----
// 四个空当（- 是空）|四个收牌区的张数|八列
function enc(s){
 return [s.cells.map(c=>c<0?'-':ABC[c]).join(''),s.found.map(n=>n.toString(36)).join(''),...s.cols.map(t=>t.map(c=>ABC[c]).join(''))].join('|')
}
function dec(text){
 if(typeof text!=='string')return null
 const p=text.split('|')
 if(p.length!==10||!/^[A-Za-z-]{4}$/.test(p[0])||!/^[0-9a-d]{4}$/.test(p[1]))return null
 const seen=new Array(52).fill(false)
 let ok=true
 const mark=c=>{if(seen[c])ok=false;seen[c]=true;return c}
 const s={cells:[...p[0]].map(ch=>ch==='-'?-1:mark(ABC.indexOf(ch))),found:[...p[1]].map(ch=>parseInt(ch,36)),cols:[]}
 s.found.forEach((n,su)=>{for(let k=0;k<n;k++)mark(su*13+k)})
 for(let i=0;i<8;i++){
  if(!/^[A-Za-z]*$/.test(p[2+i]))return null
  s.cols.push([...p[2+i]].map(ch=>mark(ABC.indexOf(ch))))
 }
 if(!ok||seen.includes(false))return null
 return s
}
const valid=g=>!!g&&typeof g==='object'&&!!dec(g.s)
const won=s=>s.found.every(n=>n===13)
// 撤销记录：每次操作一串，每步三个字符：从哪 + 到哪 + 张数。点一下之后自动收的牌也记在同一串里，一起撤销
const UNDO=/^(?:[0-7a-dw-z][0-7a-dw-z][1-9a-d])+$/
const pileChar=p=>p[0]==='t'?p[1]:p[0]==='c'?'abcd'[+p[1]]:'wxyz'[+p[1]]
const pileOf=ch=>ch<='7'?'t'+ch:ch<='d'?'c'+'abcd'.indexOf(ch):'f'+'wxyz'.indexOf(ch)
function fresh(){
 const g=G.generate()
 return{s:enc({cells:[-1,-1,-1,-1],found:[0,0,0,0],cols:g.cols}),moves:0,elapsed:0,undo:[]}
}

function mount(root,api){
 const t=api.t
 const data=load()
 data.won=Math.max(0,Math.floor(+data.won)||0);data.best=Math.max(0,+data.best||0)
 let game,S,M=null,paused=document.hidden,lastTick=performance.now()
 let confirming=false,confirmTimer=0,newBest=false,autoTimer=0
 const at=[]

 const el=document.createElement('div')
 el.className='cd-app fc-app'
 el.innerHTML=
  '<div class="cd-top"><div class="cd-stats">'+
   '<div class="cd-stat"><span class="g-label">'+t('步数')+'</span><span class="g-num fc-moves">0</span></div>'+
   '<div class="cd-stat"><span class="g-label">'+t('用时')+'</span><span class="g-num cd-clock">00:00</span></div>'+
  '</div></div>'+
  '<div class="cd-wrap"><div class="cd-board" aria-label="'+ct('牌桌')+'"></div>'+
   '<div class="g-over fc-win" hidden><div><strong>'+t('完成！')+'</strong><b class="fc-wintime"></b><p class="fc-winnote"></p><button class="btn primary fc-again">'+t('再来一局')+'</button></div></div></div>'+
  '<div class="cd-side">'+
   '<div class="cd-tools">'+
    '<button class="btn big fc-undo" title="'+ct('撤销（Z）')+'">'+t('撤销')+'</button>'+
    '<button class="btn big fc-new">'+t('新的一局')+'</button>'+
   '</div>'+
   '<p class="cd-tally"></p>'+
   '<p class="cd-help">'+ct('点一下牌自动走 · 也可以拖')+'<br>'+t('用不着的牌自动收 · Z 撤销')+'</p>'+
  '</div>'+C.DEFS
 root.append(el)
 const q=s=>el.querySelector(s)
 const board=q('.cd-board'),clock=q('.cd-clock'),newBtn=q('.fc-new'),undoBtn=q('.fc-undo')
 const slots={},cards=[]
 for(let k=0;k<4;k++)slots['c'+k]=C.slot(board,'',ct('空当'))
 for(let s=0;s<4;s++)slots['f'+s]=C.slot(board,api.icon(C.ART[s],27),ct(C.SUITS[s]+'收牌区'))
 for(let i=0;i<8;i++)slots['t'+i]=C.slot(board,'',ct('第 {n} 列',{n:i+1}))
 for(let c=0;c<52;c++){const d=C.card();d.dataset.c=c;board.append(d);cards.push(d)}
 const mark=C.marker()

 const busy=()=>won(S)
 function save(){api.store.set('freecell',data)}
 function open(){
  stopAuto()
  if(!valid(data.game))data.game=fresh()
  game=data.game
  S=dec(game.s);game.s=enc(S)
  game.undo=Array.isArray(game.undo)&&game.undo.every(u=>typeof u==='string'&&UNDO.test(u))?game.undo:[]
  game.elapsed=Math.max(0,+game.elapsed||0);game.moves=Math.max(0,Math.floor(+game.moves||0))
  if(won(S))game.undo=[]
  newBest=false
  cancelConfirm();save();paint();checkAuto()
 }

 // ----- 规则 -----
 function legal(from,run,to){
  if(to===from)return false
  const lead=run[0]
  if(to[0]==='f')return run.length===1&&suit(lead)===+to[1]&&rank(lead)===S.found[+to[1]]
  if(to[0]==='c')return run.length===1&&from[0]!=='c'&&S.cells[+to[1]]<0
  const t=S.cols[+to[1]]
  if(!t.length)return run.length<=G.capacity(S,true)
  return G.fits(lead,t[t.length-1])&&run.length<=G.capacity(S,false)
 }
 // 从某张牌往上一串：必须红黑相间、依次小一点
 function runFrom(i,k){
  const t=S.cols[i],run=t.slice(k)
  for(let j=1;j<run.length;j++)if(!G.fits(run[j],run[j-1]))return null
  return run
 }
 function apply(s,from,to,n){
  let run
  if(from[0]==='c'){run=[s.cells[+from[1]]];s.cells[+from[1]]=-1}
  else if(from[0]==='f'){const su=+from[1];run=[su*13+--s.found[su]]}
  else run=s.cols[+from[1]].splice(-n,n)
  if(to[0]==='c')s.cells[+to[1]]=run[0]
  else if(to[0]==='f')s.found[+to[1]]++
  else s.cols[+to[1]].push(...run)
 }
 // 点一下去哪：先收牌区，再接到别的列上；单张去空当，一串去空列
 function bestMove(from,run){
  const f='f'+suit(run[0])
  if(legal(from,run,f))return f
  const start=from[0]==='t'?+from[1]+1:0
  let empty=null
  for(let k=0;k<8;k++){
   const i=(start+k)%8,to='t'+i
   if(!legal(from,run,to))continue
   if(S.cols[i].length)return to
   if(empty===null)empty=to
  }
  // 整列搬去空列没有意义
  if(empty&&from[0]==='t'&&S.cols[+from[1]].length===run.length)empty=null
  if(from[0]==='t'&&run.length===1){
   const k=S.cells.indexOf(-1)
   if(k>=0)return 'c'+k
  }
  return empty
 }

 // ----- 操作 -----
 function move(from,n,to){
  flushAuto()
  tick()
  apply(S,from,to,n)
  game.undo.push(pileChar(from)+pileChar(to)+n.toString(36))
  game.moves++
  api.sfx('tap');commit()
 }
 function undo(){
  if(busy())return
  flushAuto()
  if(!game.undo.length)return
  const u=game.undo.pop(),s=dec(game.s)
  let ok=!!s
  for(let k=u.length-3;ok&&k>=0;k-=3){
   const from=pileOf(u[k]),to=pileOf(u[k+1]),n=parseInt(u[k+2],36)
   // 反着走一遍：先检查那边真有这几张牌
   if(to[0]==='c'?s.cells[+to[1]]<0:to[0]==='f'?!s.found[+to[1]]:s.cols[+to[1]].length<n){ok=false;break}
   if((from[0]==='c'&&s.cells[+from[1]]>=0)||(from[0]!=='t'&&n!==1)){ok=false;break}
   apply(s,to,from,n)
  }
  const back=ok?dec(enc(s)):null
  if(back){
   tick()
   S=back;game.s=enc(S);game.moves=Math.max(0,game.moves-1)
   api.sfx('erase')
  }else game.undo=[]
  save();paint()
 }
 function commit(){
  game.s=enc(S)
  if(won(S)){
   tick();stopAuto()
   game.undo=[]
   data.won++
   if(!(data.best>0)||game.elapsed<data.best){data.best=game.elapsed;newBest=true}
   api.sfx('win')
  }
  save();paint();checkAuto()
 }
 // 自动收牌：用不着的牌一张张收走；剩下的牌每列都从大到小排好了，就全部收完
 function sorted(){
  return S.cols.every(t=>t.every((c,k)=>!k||rank(c)<rank(t[k-1])))
 }
 function nextAuto(){
  const all=sorted()
  const ok=c=>all?rank(c)===S.found[suit(c)]:G.safe(S.found,c)
  for(let k=0;k<4;k++)if(S.cells[k]>=0&&ok(S.cells[k]))return 'c'+k
  for(let i=0;i<8;i++){const t=S.cols[i];if(t.length&&ok(t[t.length-1]))return 't'+i}
  return null
 }
 function autoStep(){
  const from=nextAuto()
  if(!from)return false
  const c=from[0]==='c'?S.cells[+from[1]]:S.cols[+from[1]][S.cols[+from[1]].length-1],to='f'+suit(c)
  tick()
  apply(S,from,to,1)
  // 记在刚才那一步后面；刚发好牌时自动收的不记（撤销不到发牌之前）
  if(game.undo.length)game.undo[game.undo.length-1]+=pileChar(from)+pileChar(to)+'1'
  return true
 }
 function checkAuto(){
  if(autoTimer||won(S)||!nextAuto())return
  autoTimer=setInterval(()=>{
   if(paused)return
   if(autoStep()){api.sfx('note');commit()}
   if(!nextAuto())stopAuto()
  },90)
 }
 // 玩家动手之前，先把还没收完的牌一下子收完
 function flushAuto(){
  if(!autoTimer)return
  stopAuto()
  let n=0
  while(autoStep())n++
  if(n){game.s=enc(S);if(won(S))commit();else{save();paint()}}
 }
 function stopAuto(){clearInterval(autoTimer);autoTimer=0}
 function newGame(){
  data.game=null
  open();api.sfx('open')
 }
 function cancelConfirm(){
  clearTimeout(confirmTimer);confirming=false
  newBtn.textContent=t('新的一局');newBtn.classList.remove('warn')
 }

 // ----- 绘制 -----
 const y0=()=>M.h+M.rowGap
 function paint(){
  if(!M||!S)return
  const X=M.X
  const put=(c,p,i,x,y,show,cls)=>{at[c]={p,i};C.put(cards[c],c,x,y,i+1,false,show,cls)}
  S.cells.forEach((c,k)=>{if(c>=0)put(c,'c'+k,0,X(k),0,true)})
  S.found.forEach((n,su)=>{for(let k=0;k<n;k++)put(su*13+k,'f'+su,k,X(4+su),0,k>=n-2)})
  const top=y0(),room=M.boardH-top
  S.cols.forEach((t,i)=>{
   const [,ou]=C.offsets(M,t.length,0,room),sm=C.squeeze(M,ou)
   t.forEach((c,k)=>put(c,'t'+i,k,X(i),top+k*ou,true,sm))
  })
  for(let k=0;k<4;k++)C.at(slots['c'+k],X(k),0)
  for(let s=0;s<4;s++)C.at(slots['f'+s],X(4+s),0)
  for(let i=0;i<8;i++)C.at(slots['t'+i],X(i),top)
  mark(null)

  undoBtn.disabled=busy()||!game.undo.length
  q('.fc-moves').textContent=game.moves
  clock.textContent=fmt(game.elapsed)
  q('.cd-tally').textContent=data.won?C.count('已赢 {n} 局',data.won)+(data.best?' · '+ct('最佳 {t}',{t:fmt(data.best)}):''):''
  q('.fc-win').hidden=!won(S)
  if(won(S)){
   q('.fc-wintime').textContent=fmt(game.elapsed)
   q('.fc-winnote').textContent=C.count('{n} 步',game.moves)+(newBest?' · '+ct('新的最佳成绩！'):data.best?' · '+ct('最佳 {t}',{t:fmt(data.best)}):'')
  }
 }
 function fit(){
  // 刚发好的牌（最长 7 张）再留几张的地方
  const m=C.fit(root,el,8,(d,rowGap)=>2*d.h+rowGap+10*d.un)
  if(!m)return
  M=m;pick.cancel();paint()
 }

 // ----- 计时：走了第一步才开始，暂停时不走 -----
 function tick(){
  const now=performance.now()
  if(game&&game.moves>0&&!paused&&!won(S)){
   game.elapsed+=now-lastTick
   const t=fmt(game.elapsed)
   if(clock.textContent!==t)clock.textContent=t
  }
  lastTick=now
 }
 let beats=0
 const timer=setInterval(()=>{tick();if(++beats%20===0&&!paused&&game.moves>0&&!won(S))save()},250)

 // ----- 点和拖 -----
 const pick=C.pointer(board,{
  pick(ce){
   if(!ce||busy())return null
   flushAuto()
   if(busy())return null
   const c=+ce.dataset.c,a=at[c]
   if(!a||a.p[0]==='f')return null   // 收牌区里的牌不再拿回来
   if(a.p[0]==='c')return{from:a.p,run:[c],els:[cards[c]]}
   const run=runFrom(+a.p[1],a.i)
   if(!run)return{from:a.p,bad:[cards[c]]}
   return{from:a.p,run,els:run.map(x=>cards[x])}
  },
  over(d){mark(target(dropAt(d)))},
  drop(d){
   const to=dropAt(d)
   if(to)move(d.from,d.run.length,to);else paint()
  },
  tap(d){
   const to=d.run&&bestMove(d.from,d.run)
   if(to)move(d.from,d.run.length,to)
   else{api.sfx('bad');C.shake(d.els||d.bad)}
  },
  cancel(){paint()}
 })
 // 松手时落在哪：和拖着的那张牌重叠最多的合法位置
 function dropAt(d){
  const lead=d.els[0],x=lead._x+d.dx,y=lead._y+d.dy,X=M.X,top=y0()
  const over=(rx,ry,rw,rh)=>C.overlap(x,y,rx,ry,rw,rh,M.w,M.h)
  let best=null,area=0
  const f='f'+suit(d.run[0])
  if(legal(d.from,d.run,f)){
   // 拖到四个收牌区的任何一个上都算，牌会去自己花色的那一个
   area=over(X(4),0,X(7)+M.w-X(4),M.h)
   if(area)best=f
  }
  for(let k=0;k<4;k++){
   const to='c'+k
   if(!legal(d.from,d.run,to))continue
   const a=over(X(k),0,M.w,M.h)
   if(a>area){area=a;best=to}
  }
  for(let i=0;i<8;i++){
   const to='t'+i
   if(!legal(d.from,d.run,to))continue
   const a=over(X(i),top,M.w,M.boardH-top)
   if(a>area){area=a;best=to}
  }
  return best
 }
 function target(to){
  if(!to)return null
  if(to[0]==='f'){const n=S.found[+to[1]];return n?cards[+to[1]*13+n-1]:slots[to]}
  if(to[0]==='c')return slots[to]
  const t=S.cols[+to[1]]
  return t.length?cards[t[t.length-1]]:slots[to]
 }

 // 用鼠标点过的按钮不留焦点
 const blur=e=>{if(e.detail)e.currentTarget.blur()}
 undoBtn.onclick=e=>{blur(e);undo()}
 newBtn.onclick=e=>{
  blur(e)
  if(won(S)||!game.moves||confirming){newGame();return}
  confirming=true;newBtn.textContent=t('放弃这局？');newBtn.classList.add('warn')
  confirmTimer=setTimeout(cancelConfirm,3000)
 }
 q('.fc-again').onclick=newGame
 function onKey(e){
  const k=e.key
  if(k!=='z'&&k!=='Z')return
  if(e.altKey)return
  if(e.metaKey||e.ctrlKey)e.preventDefault()
  if(!pick.active)undo()
 }
 document.addEventListener('keydown',onKey)
 window.addEventListener('resize',fit)

 fit();open()
 return{
  pause(){
   tick();paused=true;save()
   pick.cancel()
  },
  resume(){lastTick=performance.now();paused=false;fit()},
  unmount(){
   tick();save()
   clearInterval(timer);stopAuto();clearTimeout(confirmTimer)
   document.removeEventListener('keydown',onKey)
   window.removeEventListener('resize',fit)
  }
 }
}

RestAnytime.register({
 id:'freecell',name:'空当接龙',desc:'四个空当，每局都有解',
 // 怎么玩：每条依次是中文、英文、日文
 rules:[
  ['目标是把四种花色的牌，各自按 A 到 K 的顺序收到右上角。所有的牌一开始就是翻开的，每一局都有解。','The goal is to build all four suits, each from ace up to king, at the top right. Every card is face up from the start, and every deal can be solved.','4 つのスートを、それぞれ A から K の順に右上へ積み上げるのが目的です。カードは最初から全部表向きで、どの回も必ず解けます。'],
  ['八列牌要红黑相间、从大到小往下接。左上角有四个空当，每个可以暂时放一张牌；空出来的列可以放任何牌。','In the eight columns, cards go in descending order with alternating colours. The four free cells at the top left each hold one card for a while; an empty column takes any card.','8 つの列では、赤と黒を交互に、大きい数字から小さい数字へ重ねます。左上の 4 つのフリーセルには 1 枚ずつ仮置きでき、空いた列にはどのカードでも置けます。'],
  ['排好顺序的一串牌可以一起移动；空当和空列越多，一次能挪的牌就越多。','A run in order can move together — the more free cells and empty columns you have, the longer the run you can move.','順番に並んだひと続きはまとめて動かせます。フリーセルと空いた列が多いほど、一度に動かせる枚数が増えます。'],
  ['暂时用不着的牌会自动收上去；收上去的牌不能再拿下来。','Cards that are no longer needed go up by themselves; a card that has gone up never comes back.','もう使わないカードは自動で上に送られます。上に送ったカードは戻せません。'],
  ['操作：点一下牌，它会自动走到能去的地方，也可以拖；Z 撤销。','Controls: click a card and it moves to wherever it fits, or drag it. Z undoes.','操作：カードをクリックすると置ける場所へ自動で動きます。ドラッグでも動かせます。Z で元に戻す。']
 ],
 icon:[
  '##########......',
  '#wrrwwwww#......',
  '#wrrwwwww#......',
  '#ww##########...',
  '#ww#wrrwwwww#...',
  '#ww#wrrwwwww#...',
  '#ww#ww##########',
  '#ww#ww#wwwwwwww#',
  '#ww#ww#www##www#',
  '####ww#ww####ww#',
  '...#ww#w######w#',
  '...#ww#w######w#',
  '...####www##www#',
  '......#ww####ww#',
  '......#wwwwwwww#',
  '......##########'],
 status(){
  const d=load(),g=d.game
  if(valid(g)&&g.moves>0&&!won(dec(g.s)))return t('进行中 · {time}',{time:fmt(+g.elapsed||0)})
  const n=Math.floor(+d.won)||0
  return n?C.count('已赢 {n} 局',n)+(+d.best>0?' · '+ct('最佳 {t}',{t:fmt(+d.best)}):''):''
 },
 mount
})

RestAnytime.strings('freecell',{
 en:{'空当接龙':'FreeCell',
  // 公共译文太长，24px 的两列按钮放不下
  '放弃这局？':'Give up?','四个空当，每局都有解':'Four free cells, every deal can be solved',
  '用不着的牌自动收 · Z 撤销':'Auto-plays safe cards · Z to undo','进行中 · {time}':'In progress · {time}'},
 ja:{'空当接龙':'フリーセル',
  '放弃这局？':'やめますか？','四个空当，每局都有解':'4つの空きセル。どの配りも解けます',
  '用不着的牌自动收 · Z 撤销':'不要な札は自動で組札へ · Z で戻す','进行中 · {time}':'プレイ中 · {time}'}
})
})()
