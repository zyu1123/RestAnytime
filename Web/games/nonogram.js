// 数织界面。出题逻辑在 nonogram-gen.js。
;(()=>{
"use strict"
const SIZES=[5,10,15]
const CAP={5:64,10:40,15:32} // 每种尺寸一格最大多少像素
const X=['#...#','.#.#.','..#..','.#.#.','#...#']
// 画笔按钮上的小图标（7×7，按 2 倍画）
const SQ7=['.......','.#####.','.#####.','.#####.','.#####.','.#####.','.......']
const X7=['.......','.#...#.','..#.#..','...#...','..#.#..','.#...#.','.......']
const CUR={'#':'currentColor'}
const fmt=ms=>{
 const s=Math.floor(ms/1000)
 return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')
}
const label=n=>n+'×'+n
const t=(s,v)=>RestAnytime.t(s,v,'nonogram')
const load=()=>{
 const d=RestAnytime.store.get('nonogram',null)
 return d&&typeof d==='object'?d:{}
}
const valid=(g,n)=>!!g&&typeof g==='object'
 &&typeof g.sol==='string'&&g.sol.length===n*n&&/^[01]+$/.test(g.sol)
 &&typeof g.cells==='string'&&g.cells.length===n*n&&/^[012]+$/.test(g.cells)
const same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i])

function mount(root,api){
 const t=api.t
 const data=load()
 data.games=data.games&&typeof data.games==='object'?data.games:{}
 data.best=data.best&&typeof data.best==='object'?data.best:{}
 let n=SIZES.includes(data.size)?data.size:10
 let game,st=new Uint8Array(0),rowClue=[],colClue=[]
 let cells=[],rcs=[],ccs=[]
 let mode=1 // 1 填色，2 打叉
 let stroke=null,cur=-1,kb=false,hover=-1,hotR=-1,hotC=-1
 let paused=document.hidden,lastTick=performance.now()
 let confirming=false,confirmTimer=0,newBest=false
 const xSvg=api.icon(X,10,CUR)

 const el=document.createElement('div')
 el.className='ng'
 el.innerHTML=
  '<div class="ng-top"><div class="seg ng-sizes" role="tablist" aria-label="'+t('尺寸')+'">'+
   SIZES.map(s=>'<button role="tab" data-size="'+s+'">'+label(s)+'</button>').join('')+
  '</div><span class="ng-clock" aria-label="'+t('用时')+'">00:00</span></div>'+
  '<div class="ng-area">'+
   '<div class="ng-cols" aria-hidden="true"></div><div class="ng-rows" aria-hidden="true"></div>'+
   '<div class="ng-boardbox"><div class="ng-board" role="grid" aria-label="'+t('数织棋盘')+'"></div>'+
    '<div class="g-over ng-win" hidden><div><strong>'+t('完成！')+'</strong><b class="ng-wintime"></b><p class="ng-winnote"></p><button class="btn primary ng-again">'+t('再来一局')+'</button></div></div>'+
   '</div>'+
  '</div>'+
  '<div class="ng-side">'+
   '<div class="seg ng-mode" role="tablist" aria-label="'+t('画笔')+'">'+
    '<button role="tab" data-m="1" title="'+t('填色')+'">'+api.icon(SQ7,14,CUR)+t('填色')+'</button>'+
    '<button role="tab" data-m="2" title="'+t('打叉：标记肯定是空的格子')+'">'+api.icon(X7,14,CUR)+t('打叉')+'</button>'+
   '</div>'+
   '<div class="ng-tools">'+
    '<button class="btn" data-act="undo" title="'+t('撤销（Z）')+'">'+t('撤销')+'</button>'+
    '<button class="btn ng-new">'+t('新的一局')+'</button>'+
   '</div>'+
   '<p class="ng-best"></p>'+
   '<p class="ng-help">'+t('拖动连涂 · 右键或长按打叉')+'<br>'+t('方向键移动 · 空格填色')+'<br>'+t('X 打叉 · Z 撤销')+'</p>'+
  '</div>'
 root.append(el)
 const q=s=>el.querySelector(s)
 const board=q('.ng-board'),rowsEl=q('.ng-rows'),colsEl=q('.ng-cols'),clock=q('.ng-clock'),newBtn=q('.ng-new')

 const started=()=>game.cells.includes('1')||game.cells.includes('2')
 function fresh(){
  const p=NonogramGen.generate(n)
  return{sol:p.solution.join(''),cells:'0'.repeat(n*n),elapsed:0,done:false,undo:[]}
 }
 function save(){
  data.size=n
  api.store.set('nonogram',data)
 }
 // 棋盘按 5×5 分块（块之间是粗线），提示数字条用同样的分组，这样才能逐像素对齐
 function build(){
  const G=n/5,boxes=[]
  board.replaceChildren();rowsEl.replaceChildren();colsEl.replaceChildren()
  board.style.gridTemplateColumns='repeat('+G+',auto)'
  for(let b=0;b<G*G;b++){
   const d=document.createElement('div')
   d.className='ng-box';board.append(d);boxes.push(d)
  }
  cells=[];rcs=[];ccs=[]
  for(let i=0;i<n*n;i++){
   const c=document.createElement('div')
   c.className='ng-cell';c.dataset.i=i
   boxes[((i/n|0)/5|0)*G+((i%n)/5|0)].append(c)
   cells.push(c)
  }
  const nums=cl=>(cl.length?cl:[0]).map(v=>'<i>'+v+'</i>').join('')
  for(let g=0;g<G;g++){
   const rg=document.createElement('div'),cg=document.createElement('div')
   rg.className='ng-rg';cg.className='ng-cg'
   for(let k=0;k<5;k++){
    const rc=document.createElement('div'),cc=document.createElement('div')
    rc.className='ng-rc';rc.innerHTML=nums(rowClue[g*5+k])
    cc.className='ng-cc';cc.innerHTML=nums(colClue[g*5+k])
    rg.append(rc);cg.append(cc);rcs.push(rc);ccs.push(cc)
   }
   rowsEl.append(rg);colsEl.append(cg)
  }
  hotR=hotC=-1
 }
 function open(size){
  tick()
  stroke=null
  n=size
  if(!valid(data.games[n],n))data.games[n]=fresh()
  game=data.games[n]
  game.undo=Array.isArray(game.undo)?game.undo.filter(s=>typeof s==='string'&&s.length===n*n&&/^[012]+$/.test(s)):[]
  game.elapsed=+game.elapsed||0
  st=Uint8Array.from(game.cells,Number)
  const cl=NonogramGen.clues(game.sol,n)
  rowClue=cl.rows;colClue=cl.cols
  cur=-1;kb=false;hover=-1;newBest=false
  build()
  game.done=!!game.done&&paintClues()
  cancelConfirm();save();fit();paint()
 }

 // ----- 判定 -----
 function lineRuns(isRow,idx){
  const out=[]
  let run=0
  for(let k=0;k<n;k++){
   if(st[isRow?idx*n+k:k*n+idx]===1)run++
   else if(run){out.push(run);run=0}
  }
  if(run)out.push(run)
  return out
 }
 // 某行/列涂得和提示一致时，把它的数字调暗。返回是否全部一致（即完成）。
 function paintClues(){
  let all=true
  const hr=kb?(cur<0?-1:cur/n|0):(hover<0?-1:hover/n|0),hc=kb?(cur<0?-1:cur%n):(hover<0?-1:hover%n)
  for(let i=0;i<n;i++){
   const r=same(lineRuns(true,i),rowClue[i]),c=same(lineRuns(false,i),colClue[i])
   rcs[i].className='ng-rc'+(r?' ok':'')+(i===hr?' hot':'')
   ccs[i].className='ng-cc'+(c?' ok':'')+(i===hc?' hot':'')
   if(!r||!c)all=false
  }
  hotR=hr;hotC=hc
  return all
 }
 function paintHot(){
  const hr=kb?(cur<0?-1:cur/n|0):(hover<0?-1:hover/n|0),hc=kb?(cur<0?-1:cur%n):(hover<0?-1:hover%n)
  if(hr!==hotR){
   if(rcs[hotR])rcs[hotR].classList.remove('hot')
   if(rcs[hr])rcs[hr].classList.add('hot')
   hotR=hr
  }
  if(hc!==hotC){
   if(ccs[hotC])ccs[hotC].classList.remove('hot')
   if(ccs[hc])ccs[hc].classList.add('hot')
   hotC=hc
  }
 }

 // ----- 操作 -----
 function pushUndo(before){
  game.undo.push(before)
  if(game.undo.length>100)game.undo.shift()
 }
 function commit(){
  game.cells=Array.from(st).join('')
  if(paintClues()){
   tick();game.done=true;game.undo=[]
   if(!data.best[n]||game.elapsed<data.best[n]){data.best[n]=game.elapsed;newBest=true}
   api.sfx('win')
  }
  save();paint()
 }
 // 一笔：从按下到松开。按下的那格决定这一笔做什么，拖过的同类格子做同样的事。
 function begin(i,target,id){
  const from=st[i]
  stroke={id,start:i,last:i,from,to:from===target?0:target,axis:0,moved:false,changed:false,timer:0,before:game.cells}
  apply(i);paintClues()
  api.sfx(stroke.to===1?'tap':stroke.to===2?'note':'erase')
 }
 function apply(i){
  if(st[i]!==stroke.from)return
  st[i]=stroke.to;stroke.changed=true;paintCell(i)
 }
 function drag(i){
  const s=stroke
  if(i===s.last)return
  s.last=i;s.moved=true;clearTimeout(s.timer)
  const r0=s.start/n|0,c0=s.start%n
  let r=i/n|0,c=i%n
  // 第一次离开起点时锁定方向，之后只沿这一行或这一列涂
  if(!s.axis&&i!==s.start)s.axis=r===r0?1:c===c0?2:Math.abs(c-c0)>=Math.abs(r-r0)?1:2
  if(!s.axis)return
  const a=s.axis===1?c0:r0,b=s.axis===1?c:r
  for(let k=Math.min(a,b);k<=Math.max(a,b);k++)apply(s.axis===1?r0*n+k:k*n+c0)
  paintClues()
 }
 function end(){
  if(!stroke)return
  const s=stroke
  stroke=null;clearTimeout(s.timer)
  if(!s.changed)return
  pushUndo(s.before);commit()
 }
 // 长按：把刚才那一下改成打叉
 function longPress(){
  const s=stroke
  if(!s||s.moved)return
  st[s.start]=s.from
  s.to=s.from===2?0:2;s.changed=false
  apply(s.start);paintClues()
  api.sfx(s.to===2?'note':'erase')
 }
 function keyAct(target){
  if(game.done||cur<0)return
  const before=game.cells,from=st[cur]
  st[cur]=from===target?0:target
  api.sfx(st[cur]===1?'tap':st[cur]===2?'note':'erase')
  pushUndo(before);commit()
 }
 function undo(){
  if(game.done||stroke||!game.undo.length)return
  st=Uint8Array.from(game.undo.pop(),Number)
  api.sfx('erase');commit()
 }
 function newGame(){
  data.games[n]=null
  open(n);api.sfx('open')
 }
 function cancelConfirm(){
  clearTimeout(confirmTimer);confirming=false
  newBtn.textContent=t('新的一局');newBtn.classList.remove('warn')
 }
 function setMode(m){
  mode=m;paint()
 }

 // ----- 绘制 -----
 function paintCell(i){
  const c=cells[i],v=st[i]
  c.className='ng-cell'+(v===1?' on':v===2?' x':'')+(kb&&i===cur?' cur':'')
  if(v===2){if(!c.firstChild)c.innerHTML=xSvg}
  else if(c.firstChild)c.textContent=''
 }
 function paint(){
  for(let i=0;i<n*n;i++)paintCell(i)
  paintClues()
  board.classList.toggle('done',!!game.done)
  for(const b of el.querySelectorAll('.ng-sizes button'))b.setAttribute('aria-selected',String(+b.dataset.size===n))
  for(const b of el.querySelectorAll('.ng-mode button'))b.setAttribute('aria-selected',String(+b.dataset.m===mode))
  q('[data-act=undo]').disabled=game.done||!game.undo.length
  q('.ng-win').hidden=!game.done
  const best=data.best[n]
  if(game.done){
   q('.ng-wintime').textContent=fmt(game.elapsed)
   q('.ng-winnote').textContent=label(n)+(newBest?' · '+t('新的最佳成绩！'):best?' · '+t('最佳 {t}',{t:fmt(best)}):'')
  }
  q('.ng-best').textContent=best?t('最佳 {t}',{t:fmt(best)}):''
  clock.textContent=fmt(game.elapsed)
 }
 // 一格的边长按窗口算成整数像素。数字先试大号（24px），格子太小就换小号（12px）。
 function fit(){
  const W=root.clientWidth,H=root.clientHeight
  if(!W||!H||!cells.length)return
  const wide=W>=680&&H>=400
  el.classList.toggle('wide',wide)
  const G=n/5,extra=4+G*4+(G-1)*2+4 // 边框 + 细线 + 粗线 + 投影
  const availW=wide?W-24-28-212:W-24,availH=wide?H-44-48:H-44-48-104
  let c=0
  for(const fs of [24,12]){
   el.classList.toggle('small',fs===12)
   c=Math.floor(Math.min((availW-rowsEl.offsetWidth-extra)/n,(availH-colsEl.offsetHeight-extra)/n))
   if(c>=26)break
  }
  c=Math.max(12,Math.min(CAP[n],c))
  el.style.setProperty('--c',c+'px')
  el.style.setProperty('--x',Math.max(1,Math.round(c*.55/5))*5+'px')
  el.style.setProperty('--ch',colsEl.offsetHeight+'px')
 }

 // ----- 计时：暂停时不走 -----
 function tick(){
  const now=performance.now()
  if(game&&!paused&&!game.done){
   game.elapsed+=now-lastTick
   const t=fmt(game.elapsed)
   if(clock.textContent!==t)clock.textContent=t
  }
  lastTick=now
 }
 let beats=0
 const timer=setInterval(()=>{tick();if(++beats%20===0&&!paused&&!game.done)save()},250)

 // ----- 事件 -----
 const cellAt=(x,y)=>{
  const t=document.elementFromPoint(x,y),c=t&&t.closest?t.closest('.ng-cell'):null
  return c&&board.contains(c)?+c.dataset.i:-1
 }
 board.addEventListener('pointerdown',e=>{
  if(game.done||stroke||(e.button!==0&&e.button!==2))return
  const c=e.target.closest('.ng-cell')
  if(!c)return
  e.preventDefault()
  if(kb){kb=false;if(cur>=0)paintCell(cur)}
  try{board.setPointerCapture(e.pointerId)}catch{}
  const cross=e.button===2||e.ctrlKey
  begin(+c.dataset.i,cross?2:mode,e.pointerId)
  // 触屏长按 = 右键（已经在打叉模式时不需要）
  if(e.pointerType!=='mouse'&&!cross&&mode!==2)stroke.timer=setTimeout(longPress,450)
 })
 board.addEventListener('pointermove',e=>{
  if(stroke){
   if(e.pointerId!==stroke.id)return
   const i=cellAt(e.clientX,e.clientY)
   if(i>=0)drag(i)
  }else if(e.pointerType==='mouse'&&!kb){
   const c=e.target.closest('.ng-cell')
   hover=c?+c.dataset.i:-1;paintHot()
  }
 })
 const onUp=e=>{if(stroke&&e.pointerId===stroke.id)end()}
 board.addEventListener('pointerup',onUp)
 board.addEventListener('pointercancel',onUp)
 board.addEventListener('lostpointercapture',onUp)
 board.addEventListener('pointerleave',()=>{if(hover>=0){hover=-1;paintHot()}})
 board.addEventListener('contextmenu',e=>e.preventDefault())
 q('.ng-sizes').addEventListener('click',e=>{
  const b=e.target.closest('[data-size]')
  if(b&&+b.dataset.size!==n){open(+b.dataset.size);api.sfx('tap')}
 })
 q('.ng-mode').addEventListener('click',e=>{
  const b=e.target.closest('[data-m]')
  if(b){setMode(+b.dataset.m);api.sfx('note')}
 })
 q('[data-act=undo]').onclick=undo
 newBtn.onclick=()=>{
  if(game.done||!started()||confirming){newGame();return}
  confirming=true;newBtn.textContent=t('放弃这局？');newBtn.classList.add('warn')
  confirmTimer=setTimeout(cancelConfirm,3000)
 }
 q('.ng-again').onclick=newGame
 function onKey(e){
  const k=e.key
  if(e.metaKey||e.ctrlKey){
   if(k==='z'||k==='Z'){e.preventDefault();undo()}
   return
  }
  if(e.altKey)return
  const onButton=!!(e.target&&e.target.closest&&e.target.closest('button:not(:disabled)'))
  if(k.startsWith('Arrow')){
   e.preventDefault()
   // 焦点留在按钮上的话，空格会去按那个按钮
   if(onButton&&el.contains(e.target))e.target.blur()
   const was=cur
   if(!kb||cur<0){kb=true;if(cur<0)cur=0}
   else{
    let r=cur/n|0,c=cur%n
    if(k==='ArrowUp')r=Math.max(0,r-1)
    if(k==='ArrowDown')r=Math.min(n-1,r+1)
    if(k==='ArrowLeft')c=Math.max(0,c-1)
    if(k==='ArrowRight')c=Math.min(n-1,c+1)
    cur=r*n+c
   }
   if(was>=0)paintCell(was)
   paintCell(cur);paintHot()
  }
  else if(k===' '||k==='Enter'||k==='x'||k==='X'){
   if(onButton&&(k===' '||k==='Enter'))return
   e.preventDefault()
   if(!kb||cur<0){kb=true;if(cur<0)cur=0;paintCell(cur);paintHot()}
   else keyAct(k===' '||k==='Enter'?1:2)
  }
  else if(k==='z'||k==='Z')undo()
 }
 document.addEventListener('keydown',onKey)
 window.addEventListener('resize',fit)

 open(n)
 return{
  pause(){tick();paused=true;end();save()},
  resume(){lastTick=performance.now();paused=false},
  unmount(){
   tick();end();save()
   clearInterval(timer);clearTimeout(confirmTimer)
   document.removeEventListener('keydown',onKey)
   window.removeEventListener('resize',fit)
  }
 }
}

RestAnytime.register({
 id:'nonogram',name:'数织',desc:'按数字涂格子，不用猜',
 // 怎么玩：每条依次是中文、英文、日文
 rules:[
  ['按每行左边、每列上边的数字涂格子：一个数字表示一段连着的涂色格有多长；同一行或列有几个数字，就有几段，先后顺序和数字一致，两段之间至少空一格。','Fill cells to match the numbers beside each row and above each column. Each number is the length of one unbroken run of filled cells; runs in the same line appear in the order given, with at least one empty cell between them.','行の左と列の上にある数字に合わせてマスを塗ります。数字は「続けて塗るマスの数」で、同じ行や列に数字がいくつもあるときは、その順番どおりに、間を 1 マス以上あけて並びます。'],
  ['所有行和列都和数字对上就完成。每道题只有一个答案，可以推出来，不用猜。','The puzzle is done when every row and column matches. Each puzzle has one solution and needs no guessing.','すべての行と列が数字どおりになれば完成です。答えは 1 通りで、当てずっぽうなしで解けます。'],
  ['确定是空的格子可以打叉做记号，叉不影响结果。某一行或列涂得和数字对上时，那里的数字会变淡。',"Mark cells you know are empty with a cross; crosses don't affect the result. A line's numbers fade when its runs match them.",'塗らないと分かったマスにはバツを付けておけます（バツは結果に関係しません）。数字どおりになった行や列は、数字が薄くなります。'],
  ['棋盘有 5×5、10×10、15×15 三种大小。','Three sizes: 5×5, 10×10 and 15×15.','大きさは 5×5・10×10・15×15 の 3 種類。'],
  ['操作：点一下或拖动连涂；右键（触屏长按）打叉，也可以把「画笔」换成打叉。方向键移动，空格填色，X 打叉，Z 撤销。','Controls: click or drag to fill. Right-click (long-press on touch) to cross, or switch the Brush to Cross. Arrow keys move, Space fills, X crosses, Z undoes.','操作：クリックやドラッグで塗る。右クリック（タッチは長押し）でバツ、または「ペン」をバツに切り替え。矢印キーで移動、スペースで塗る、X でバツ、Z で元に戻す。']
 ],
 icon:[
  '.....r...r...r..',
  '.....r...r...r..',
  '................',
  '...#############',
  '...#wwwm###mwww#',
  'rr.#wwwm###mwww#',
  '...#wwwm###mwww#',
  '...#mmmmmmmmmmm#',
  '...####m###m####',
  'rr.####m###m####',
  '...####m###m####',
  '...#mmmmmmmmmmm#',
  '...#wwwm###mwww#',
  'rr.#wwwm###mwww#',
  '...#wwwm###mwww#',
  '...#############'],
 status(){
  const d=load(),g=d.games&&d.games[d.size]
  if(SIZES.includes(d.size)&&valid(g,d.size)&&!g.done&&/[12]/.test(g.cells))return t('进行中')+' · '+label(d.size)+' '+fmt(+g.elapsed||0)
  // 卡片上只放得下一行：优先显示上次玩的尺寸
  const s=[d.size,...SIZES].find(k=>SIZES.includes(k)&&d.best&&d.best[k]>0)
  return s?t('最佳')+' · '+label(s)+' '+fmt(d.best[s]):''
 },
 mount
})

RestAnytime.strings('nonogram',{
 en:{
  '数织':'Nonogram','按数字涂格子，不用猜':'Fill cells by the numbers, no guessing',
  '尺寸':'Size','数织棋盘':'Nonogram board','画笔':'Brush','填色':'Fill','打叉':'Cross','打叉：标记肯定是空的格子':'Cross: mark cells that must stay empty',
  '撤销（Z）':'Undo (Z)',
  '拖动连涂 · 右键或长按打叉':'Drag to fill a line · Right-click or long-press to cross','方向键移动 · 空格填色':'Arrow keys move · Space fills','X 打叉 · Z 撤销':'X crosses · Z undo',
  '新的最佳成绩！':'New best!','最佳 {t}':'Best {t}'
 },
 ja:{
  '数织':'ノノグラム','按数字涂格子，不用猜':'数字どおりに塗る。勘に頼らず解ける',
  '尺寸':'サイズ','数织棋盘':'ノノグラムの盤面','画笔':'ペン','填色':'塗る','打叉':'バツ','打叉：标记肯定是空的格子':'バツ：空白と分かったマスに印をつけます',
  '撤销（Z）':'元に戻す（Z）',
  '拖动连涂 · 右键或长按打叉':'ドラッグで続けて塗る · 右クリックか長押しでバツ','方向键移动 · 空格填色':'矢印キーで移動 · スペースで塗る','X 打叉 · Z 撤销':'X バツ · Z 元に戻す',
  '新的最佳成绩！':'ベスト更新！','最佳 {t}':'ベスト {t}'
 }
})
})()
