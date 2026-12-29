// 扫雷。第一下一定安全：雷在第一次翻开之后才布置，并且避开那一格和它周围一圈。
;(()=>{
"use strict"
// 存档里高级固定按 30×16 记录；窄屏时只是把棋盘转个方向显示（16 宽 × 30 高）
const LEVELS=[['easy','初级',9,9,10,44],['mid','中级',16,16,40,36],['hard','高级',30,16,99,32]]
const CFG={}
const t=(s,v)=>RestAnytime.t(s,v,'mines')
for(const [k,name,w,h,m,cap] of LEVELS)CFG[k]={name,w,h,m,cap}
const FLAG=['..#rrrr','..#rrrr','..#rrrr','..#....','..#....','..#....','.###...']
const MINE=['......r','.....#.','..###..','.#####.','.#w###.','.#####.','..###..']
const WRONG=['r.....r','.r...r.','..r.r..','...r...','..r.r..','.r...r.','r.....r']
const fmt=ms=>{
 const s=Math.floor(ms/1000)
 return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')
}
const load=()=>{
 const d=RestAnytime.store.get('mines',null)
 return d&&typeof d==='object'?d:{}
}
function valid(g,cfg){
 if(!g||typeof g!=='object')return false
 const len=cfg.w*cfg.h
 if(typeof g.st!=='string'||g.st.length!==len||!/^[012]+$/.test(g.st))return false
 if(!['ready','play','won','lost'].includes(g.state))return false
 if(g.state==='ready')return g.mines===''&&!g.st.includes('1')
 if(typeof g.mines!=='string'||g.mines.length!==len||!/^[01]+$/.test(g.mines))return false
 let mines=0
 for(let i=0;i<len;i++){
  if(g.mines[i]==='1'){
   mines++
   if(g.st[i]==='1')return false // 翻开的格子里不会有雷
  }
 }
 return mines===cfg.m
}

function mount(root,api){
 const t=api.t
 const data=load()
 data.games=data.games&&typeof data.games==='object'?data.games:{}
 data.best=data.best&&typeof data.best==='object'?data.best:{}
 let level=CFG[data.level]?data.level:'easy'
 let cfg,game,w=0,h=0,len=0,nb=[]
 let st=new Uint8Array(0),mines=new Uint8Array(0),cnt=new Uint8Array(0),opened=0
 let cells=[],shown=[],flip=false
 let flagMode=false,cur=-1,kb=false,showOver=false,overTimer=0,newBest=false
 let press=null,suppress=false,lastType='mouse'
 let paused=document.hidden,lastTick=performance.now()
 let confirming=false,confirmTimer=0
 const svg={f:api.icon(FLAG,14),m:api.icon(MINE,14),b:api.icon(MINE,14),w:api.icon(WRONG,14)}

 const el=document.createElement('div')
 el.className='mn'
 el.innerHTML=
  '<div class="mn-top"><div class="seg mn-levels" role="tablist" aria-label="'+t('难度')+'">'+
   LEVELS.map(([k,name])=>'<button role="tab" data-level="'+k+'">'+t(name)+'</button>').join('')+
  '</div><div class="mn-stats"><span class="mn-left" aria-label="'+t('剩余地雷')+'" title="'+t('剩余地雷')+'">'+api.icon(FLAG,14)+'<b>0</b></span>'+
   '<span class="mn-clock" aria-label="'+t('用时')+'">00:00</span></div></div>'+
  '<div class="mn-boardwrap"><div class="mn-board" role="grid" aria-label="'+t('扫雷棋盘')+'"></div>'+
   '<div class="g-over mn-over" hidden><div><strong></strong><b class="mn-overtime"></b><p class="mn-overnote"></p>'+
    '<div class="mn-overbtns"><button class="btn primary mn-again">'+t('再来一局')+'</button><button class="btn mn-peek">'+t('看盘面')+'</button></div></div></div>'+
  '</div>'+
  '<div class="mn-side">'+
   '<div class="mn-tools">'+
    '<button class="btn mn-flag" aria-pressed="false" title="'+t('插旗模式：点一下插旗（F）')+'">'+api.icon(FLAG,14)+t('插旗')+'</button>'+
    '<button class="btn mn-new">'+t('新的一局')+'</button>'+
   '</div>'+
   '<p class="mn-best"></p>'+
   '<p class="mn-help">'+t('右键或长按插旗 · 点数字翻开四周')+'<br>'+t('方向键移动 · 空格翻开 · F 插旗')+'</p>'+
  '</div>'
 root.append(el)
 const q=s=>el.querySelector(s)
 const board=q('.mn-board'),clock=q('.mn-clock'),newBtn=q('.mn-new'),flagBtn=q('.mn-flag'),overEl=q('.mn-over')

 const over=()=>game.state==='won'||game.state==='lost'
 function fresh(){
  return{st:'0'.repeat(len),mines:'',elapsed:0,state:'ready',boom:-1}
 }
 function save(){
  data.level=level
  game.st=Array.from(st).join('')
  api.store.set('mines',data)
 }
 function count(){
  cnt=new Uint8Array(len)
  for(let i=0;i<len;i++)if(mines[i])for(const t of nb[i])cnt[t]++
 }
 function open(k){
  tick()
  clearTimeout(overTimer);cancelPress()
  level=k;cfg=CFG[k];w=cfg.w;h=cfg.h;len=w*h
  nb=[]
  for(let i=0;i<len;i++){
   const r=i/w|0,c=i%w,list=[]
   for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++){
    const rr=r+dr,cc=c+dc
    if((dr||dc)&&rr>=0&&rr<h&&cc>=0&&cc<w)list.push(rr*w+cc)
   }
   nb.push(list)
  }
  if(!valid(data.games[k],cfg))data.games[k]=fresh()
  game=data.games[k]
  game.elapsed=+game.elapsed||0
  game.boom=Number.isInteger(game.boom)&&game.boom>=0&&game.boom<len?game.boom:-1
  st=Uint8Array.from(game.st,Number)
  mines=game.mines?Uint8Array.from(game.mines,Number):new Uint8Array(len)
  count()
  opened=0
  for(let i=0;i<len;i++)if(st[i]===1)opened++
  if(game.state==='play'&&opened===len-cfg.m)game.state='won' // 存档里已经全翻开了
  cur=-1;kb=false;newBest=false;showOver=over()
  cells=[]
  cancelConfirm();fit()
  if(!cells.length)build()
  save();paint()
 }
 function build(){
  const cols=flip?h:w,rows=flip?w:h
  board.replaceChildren()
  board.style.gridTemplateColumns='repeat('+cols+',var(--c))'
  cells=new Array(len);shown=new Array(len).fill('')
  for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
   const i=flip?c*w+r:r*w+c,d=document.createElement('div')
   d.className='mn-cell';d.dataset.i=i
   board.append(d);cells[i]=d
  }
 }

 // ----- 操作 -----
 function placeMines(first){
  const ban=new Set([first,...nb[first]]),pool=[]
  for(let i=0;i<len;i++)if(!ban.has(i))pool.push(i)
  mines=new Uint8Array(len)
  for(let k=0;k<cfg.m;k++){
   const j=k+Math.floor(Math.random()*(pool.length-k))
   const t=pool[k];pool[k]=pool[j];pool[j]=t
   mines[pool[k]]=1
  }
  game.mines=Array.from(mines).join('')
  count()
 }
 function flood(i){
  const stack=[i]
  while(stack.length){
   const k=stack.pop()
   if(st[k]!==0||mines[k])continue
   st[k]=1;opened++
   if(!cnt[k])for(const t of nb[k])if(st[t]===0)stack.push(t)
  }
 }
 function lose(i){
  tick();game.state='lost';game.boom=i
  api.sfx('bad')
  // 先让人看清踩到了哪颗，再弹出结果
  showOver=false
  clearTimeout(overTimer);overTimer=setTimeout(()=>{showOver=true;paint()},700)
 }
 function checkWin(){
  if(opened!==len-cfg.m)return false
  tick();game.state='won'
  for(let i=0;i<len;i++)if(mines[i])st[i]=2
  if(!data.best[level]||game.elapsed<data.best[level]){data.best[level]=game.elapsed;newBest=true}
  showOver=true
  api.sfx('win')
  return true
 }
 function reveal(i){
  if(st[i]!==0)return
  if(game.state==='ready'){
   placeMines(i)
   game.state='play';lastTick=performance.now()
  }
  if(mines[i])lose(i)
  else{flood(i);if(!checkWin())api.sfx('tap')}
  save();paint()
 }
 function toggleFlag(i){
  if(st[i]===1)return
  st[i]=st[i]===2?0:2
  api.sfx(st[i]?'note':'erase')
  save();paint()
 }
 // 点已翻开的数字：周围的旗数够了，就把其余的都翻开
 function chord(i){
  if(game.state!=='play'||!cnt[i])return
  let flags=0
  const todo=[]
  for(const t of nb[i]){
   if(st[t]===2)flags++
   else if(st[t]===0)todo.push(t)
  }
  if(flags!==cnt[i]||!todo.length)return
  const hit=todo.find(t=>mines[t])
  if(hit!==undefined)lose(hit)
  else{
   for(const t of todo)flood(t)
   if(!checkWin())api.sfx('tap')
  }
  save();paint()
 }
 // alt=false 是普通的一下，alt=true 是右键 / 长按；插旗模式下两者互换
 function tap(i,alt){
  if(i<0||over())return
  if(st[i]===1)chord(i)
  else if(flagMode!==alt)toggleFlag(i)
  else reveal(i)
 }
 function newGame(){
  data.games[level]=null
  open(level);api.sfx('open')
 }
 function cancelConfirm(){
  clearTimeout(confirmTimer);confirming=false
  newBtn.textContent=t('新的一局');newBtn.classList.remove('warn')
 }
 function setFlagMode(on){
  flagMode=on;api.sfx('note');paint()
 }

 // ----- 绘制：只改动有变化的格子 -----
 const CLS={c:'',f:' flag',o:' open',m:' mine',b:' boom',w:' wrong'}
 function paint(){
  const lost=game.state==='lost'
  let flags=0
  for(let i=0;i<len;i++){
   const s=st[i]
   if(s===2)flags++
   let key=s===1?'o':lost&&i===game.boom?'b':lost&&mines[i]&&s!==2?'m':lost&&s===2&&!mines[i]?'w':s===2?'f':'c'
   const n=key==='o'?cnt[i]:0
   key+=n+(kb&&i===cur?'*':'')
   if(shown[i]===key)continue
   shown[i]=key
   const c=cells[i],kind=key[0]
   c.className='mn-cell'+CLS[kind]+(n?' n'+n:'')+(kb&&i===cur?' cur':'')
   if(kind==='o')c.textContent=n||''
   else if(kind==='c')c.textContent=''
   else c.innerHTML=svg[kind]
  }
  board.classList.toggle('over',over())
  q('.mn-left b').textContent=cfg.m-flags
  for(const b of el.querySelectorAll('.mn-levels button'))b.setAttribute('aria-selected',String(b.dataset.level===level))
  flagBtn.classList.toggle('on',flagMode);flagBtn.setAttribute('aria-pressed',String(flagMode))
  const best=data.best[level]
  overEl.hidden=!(over()&&showOver)
  if(over()){
   const won=game.state==='won'
   q('.mn-over strong').textContent=won?t('扫清了！'):t('踩雷了')
   q('.mn-overtime').textContent=fmt(game.elapsed)
   q('.mn-overnote').textContent=t(cfg.name)+(won&&newBest?' · '+t('新的最佳成绩！'):best?' · '+t('最佳 {t}',{t:fmt(best)}):'')
  }
  q('.mn-best').textContent=best?t('最佳 {t}',{t:fmt(best)}):''
  clock.textContent=fmt(game.elapsed)
 }
 // 一格的边长按窗口算成整数像素。高级的长方形棋盘横放竖放都试一下，取格子更大的那种。
 function fit(){
  const W=root.clientWidth,H=root.clientHeight
  if(!W||!H)return
  const wide=W>=680&&H>=400
  // 可用空间：去掉留白、顶栏、旁边或下面的工具，再去掉棋盘的边框和投影
  const aw=(wide?W-24-28-212:W-24)-8,ah=(wide?H-44-48:H-44-48-60)-8
  // 竖向放不下时宁可让页面上下滚动，也不把格子缩到点不准
  const floor=wide?20:22
  const size=(cols,rows)=>Math.max(14,Math.min(cfg.cap,Math.floor((aw-cols+1)/cols),Math.max(floor,Math.floor((ah-rows+1)/rows))))
  let c=size(w,h),f=false
  if(w!==h){
   const c2=size(h,w)
   if(c2>c){c=c2;f=true}
  }
  if(f!==flip||!cells.length){flip=f;build();if(game)paint()}
  el.style.setProperty('--c',c+'px')
  el.style.setProperty('--s',Math.max(1,Math.floor((c-6)/7))*7+'px')
  el.classList.toggle('wide',wide)
  el.classList.toggle('small',c<20)
  el.classList.toggle('big',c>=38)
 }

 // ----- 计时：第一次翻开才开始，暂停时不走 -----
 function tick(){
  const now=performance.now()
  if(game&&!paused&&game.state==='play'){
   game.elapsed+=now-lastTick
   const t=fmt(game.elapsed)
   if(clock.textContent!==t)clock.textContent=t
  }
  lastTick=now
 }
 let beats=0
 const timer=setInterval(()=>{tick();if(++beats%20===0&&!paused&&game.state==='play')save()},250)

 // ----- 事件 -----
 const cellOf=t=>{
  const c=t&&t.closest?t.closest('.mn-cell'):null
  return c?+c.dataset.i:-1
 }
 function cancelPress(){
  if(press){clearTimeout(press.timer);press=null}
 }
 board.addEventListener('pointerdown',e=>{
  lastType=e.pointerType;suppress=false
  if(kb){kb=false;paint()}
  cancelPress()
  const i=cellOf(e.target)
  // 触屏长按 = 右键
  if(i<0||e.pointerType==='mouse'||over())return
  press={x:e.clientX,y:e.clientY,timer:setTimeout(()=>{press=null;suppress=true;tap(i,true)},400)}
 })
 board.addEventListener('pointermove',e=>{
  if(press&&Math.abs(e.clientX-press.x)+Math.abs(e.clientY-press.y)>10)cancelPress()
 })
 board.addEventListener('pointerup',cancelPress)
 board.addEventListener('pointercancel',cancelPress)
 board.addEventListener('pointerleave',cancelPress)
 board.addEventListener('click',e=>{
  if(suppress){suppress=false;return}
  tap(cellOf(e.target),false)
 })
 board.addEventListener('contextmenu',e=>{
  e.preventDefault()
  if(lastType==='mouse')tap(cellOf(e.target),true)
 })
 q('.mn-levels').addEventListener('click',e=>{
  const b=e.target.closest('[data-level]')
  if(b&&b.dataset.level!==level){open(b.dataset.level);api.sfx('tap')}
 })
 flagBtn.onclick=()=>setFlagMode(!flagMode)
 newBtn.onclick=()=>{
  if(game.state!=='play'||confirming){newGame();return}
  confirming=true;newBtn.textContent=t('放弃这局？');newBtn.classList.add('warn')
  confirmTimer=setTimeout(cancelConfirm,3000)
 }
 q('.mn-again').onclick=newGame
 q('.mn-peek').onclick=()=>{showOver=false;paint()}
 function onKey(e){
  if(e.metaKey||e.ctrlKey||e.altKey)return
  const k=e.key
  const onButton=!!(e.target&&e.target.closest&&e.target.closest('button:not(:disabled)'))
  const wake=()=>{
   if(kb&&cur>=0)return false
   kb=true
   if(cur<0)cur=(h>>1)*w+(w>>1)
   return true
  }
  if(k.startsWith('Arrow')){
   e.preventDefault()
   // 焦点留在按钮上的话，空格会去按那个按钮
   if(onButton&&el.contains(e.target))e.target.blur()
   if(!wake()){
    // 棋盘可能转了方向显示：按屏幕上的方向走
    let r=cur/w|0,c=cur%w
    const dr=k==='ArrowUp'?-1:k==='ArrowDown'?1:0,dc=k==='ArrowLeft'?-1:k==='ArrowRight'?1:0
    r=Math.max(0,Math.min(h-1,r+(flip?dc:dr)));c=Math.max(0,Math.min(w-1,c+(flip?dr:dc)))
    cur=r*w+c
   }
   paint()
  }
  else if(k===' '||k==='Enter'){
   if(onButton)return
   e.preventDefault()
   if(wake())paint();else tap(cur,flagMode)
  }
  else if(k==='f'||k==='F'){
   if(kb&&cur>=0)tap(cur,!flagMode)
   else setFlagMode(!flagMode)
  }
 }
 document.addEventListener('keydown',onKey)
 window.addEventListener('resize',fit)

 open(level)
 return{
  pause(){tick();paused=true;cancelPress();save()},
  resume(){lastTick=performance.now();paused=false},
  unmount(){
   tick();save()
   clearInterval(timer);clearTimeout(confirmTimer);clearTimeout(overTimer);cancelPress()
   document.removeEventListener('keydown',onKey)
   window.removeEventListener('resize',fit)
  }
 }
}

RestAnytime.register({
 id:'mines',name:'扫雷',desc:'第一下一定安全',
 // 怎么玩：每条依次是中文、英文、日文
 rules:[
  ['把所有没有地雷的格子都翻开就赢，翻到地雷就输。第一下一定安全，而且会翻开一片。','Open every cell that has no mine to win; open a mine and you lose. Your first click is always safe and opens an area.','地雷のないマスをすべて開ければ勝ち、地雷を開けると負けです。最初の 1 回は必ず安全で、まとめて開きます。'],
  ['翻开的数字表示它周围八个格子里一共有几颗地雷。周围没有地雷的格子会自动连着翻开。','A number tells how many mines are in the eight cells around it. Cells with no mines nearby open their neighbours automatically.','数字は、まわりの 8 マスにある地雷の数です。まわりに地雷がないマスは、自動でつながって開きます。'],
  ['认定是地雷的格子可以插旗，插了旗的格子点不开。数字周围的旗子数和这个数字一样时，点这个数字会把周围其余的格子一起翻开——旗子插错了就会踩雷。','Flag cells you believe are mines; a flagged cell cannot be opened. When the flags around a number equal that number, clicking the number opens the rest of its neighbours — a wrong flag means a mine goes off.','地雷だと思うマスには旗を立てられます（旗のマスは開きません）。数字のまわりの旗の数がその数字と同じなら、数字をクリックすると残りのマスがまとめて開きます。旗が間違っていると爆発します。'],
  ['三种难度：初级 9×9、10 颗雷；中级 16×16、40 颗；高级 30×16、99 颗。','Three levels: Easy 9×9 with 10 mines, Medium 16×16 with 40, Hard 30×16 with 99.','難しさは 3 段階：初級 9×9・地雷 10、中級 16×16・40、上級 30×16・99。'],
  ['操作：点一下翻开，右键（触屏长按）插旗；打开「插旗」以后，点一下就是插旗。方向键移动，空格翻开，F 插旗。','Controls: click to open, right-click (long-press on touch) to flag. In Flag mode a click flags instead. Arrow keys move, Space opens, F flags.','操作：クリックで開く、右クリック（タッチは長押し）で旗。「旗」モードではクリックが旗になります。矢印キーで移動、スペースで開く、F で旗。']
 ],
 icon:[
  '................',
  '............y...',
  '..........y.r.y.',
  '...........#.y..',
  '..........#.....',
  '.....######.....',
  '....########....',
  '...##########...',
  '..###ww#######..',
  '..##ww########..',
  '..##w#########..',
  '..############..',
  '..############..',
  '...##########...',
  '....########....',
  '.....######.....'],
 status(){
  const d=load(),cfg=CFG[d.level],g=cfg&&d.games&&d.games[d.level]
  if(cfg&&valid(g,cfg)&&g.state==='play')return t('进行中')+' · '+t(cfg.name)+' '+fmt(+g.elapsed||0)
  // 卡片上只放得下一行：优先显示上次玩的难度
  const k=[d.level,...LEVELS.map(l=>l[0])].find(k=>CFG[k]&&d.best&&d.best[k]>0)
  return k?t('最佳')+' · '+t(CFG[k].name)+' '+fmt(d.best[k]):''
 },
 mount
})

RestAnytime.strings('mines',{
 en:{
  '扫雷':'Mines','第一下一定安全':'Your first click is always safe',
  '初级':'Easy','中级':'Medium','高级':'Hard',
  '难度':'Difficulty','剩余地雷':'Mines left','扫雷棋盘':'Mines board','看盘面':'View board',
  '插旗':'Flag','插旗模式：点一下插旗（F）':'Flag mode: tap a cell to flag it (F)',
  '右键或长按插旗 · 点数字翻开四周':'Right-click or long-press to flag · Click a number to open around it','方向键移动 · 空格翻开 · F 插旗':'Arrow keys move · Space opens · F flags',
  '扫清了！':'All clear!','踩雷了':'Boom!',
  '新的最佳成绩！':'New best!','最佳 {t}':'Best {t}'
 },
 ja:{
  '扫雷':'地雷さがし','第一下一定安全':'最初の一手は必ず安全',
  '初级':'初級','中级':'中級','高级':'上級',
  '难度':'難易度','剩余地雷':'残りの地雷','扫雷棋盘':'地雷さがしの盤面','看盘面':'盤面を見る',
  '插旗':'旗','插旗模式：点一下插旗（F）':'旗モード：タップで旗を立てます（F）',
  '右键或长按插旗 · 点数字翻开四周':'右クリックか長押しで旗 · 数字をクリックで周りを開く','方向键移动 · 空格翻开 · F 插旗':'矢印キーで移動 · スペースで開く · F 旗',
  '扫清了！':'クリア！','踩雷了':'ドカーン！',
  '新的最佳成绩！':'ベスト更新！','最佳 {t}':'ベスト {t}'
 }
})
})()
