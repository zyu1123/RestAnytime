// 数字合并：4×4 的格子里滑动数字，两个相同的撞在一起合成一个。
;(()=>{
"use strict"
const KEYS={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down',a:'left',d:'right',w:'up',s:'down'}
const isTile=v=>v===0||(Number.isInteger(v)&&v>=2&&v<=131072&&(v&(v-1))===0)
const okGrid=g=>Array.isArray(g)&&g.length===16&&g.every(isTile)&&g.some(Boolean)
const int=v=>Number.isFinite(+v)&&+v>0?Math.floor(+v):0
const t=(s,v)=>RestAnytime.t(s,v,'merge')
const load=()=>{
 const d=RestAnytime.store.get('merge',null)
 return d&&typeof d==='object'&&!Array.isArray(d)?d:{}
}
function canMove(g){
 for(let i=0;i<16;i++){
  if(!g[i])return true
  if(i%4<3&&g[i]===g[i+1])return true
  if(i<12&&g[i]===g[i+4])return true
 }
 return false
}
// 朝 dir 推一步；返回新的格子、得分、发生合并的位置、是否有东西动了
function slide(grid,dir){
 const g=grid.slice(),merged=[]
 let gain=0,moved=false
 for(let a=0;a<4;a++){
  const idx=[0,1,2,3].map(b=>dir==='left'?a*4+b:dir==='right'?a*4+3-b:dir==='up'?b*4+a:(3-b)*4+a)
  const vals=idx.map(i=>g[i]).filter(Boolean),out=[]
  for(let k=0;k<vals.length;k++){
   if(vals[k]===vals[k+1]){
    out.push(vals[k]*2);gain+=vals[k]*2;merged.push(idx[out.length-1]);k++
   }else out.push(vals[k])
  }
  idx.forEach((i,k)=>{
   const v=out[k]||0
   if(g[i]!==v)moved=true
   g[i]=v
  })
 }
 return{g,gain,merged,moved}
}

function mount(root,api){
 const t=api.t
 const data=load()
 let grid,score,won,prev,over,best=int(data.best),cell=84
 let confirming=false,confirmTimer=0

 const el=document.createElement('div')
 el.className='game mg'
 el.innerHTML=
  '<div class="g-top"><span class="mg-stat"><span class="g-label">'+t('分数')+'</span><b class="g-num mg-score">0</b></span>'+
   '<span class="mg-stat"><span class="g-label">'+t('最佳')+'</span><b class="g-num mg-best">0</b></span></div>'+
  '<div class="mg-wrap"><div class="mg-board" role="grid" aria-label="'+t('数字合并棋盘')+'">'+'<div class="mg-cell" role="gridcell"></div>'.repeat(16)+'</div>'+
   '<div class="g-over" hidden><div><strong></strong><b></b><p></p><div class="mg-row"><button class="btn mg-alt"></button><button class="btn primary mg-again"></button></div></div></div></div>'+
  '<div class="mg-tools"><button class="btn big mg-undo" title="'+t('撤销一步（Z）')+'">'+t('撤销')+'</button><button class="btn big mg-new">'+t('新的一局')+'</button></div>'+
  '<p class="mg-help">'+t('方向键 / WASD 移动 · Z 撤销')+'</p>'
 root.append(el)
 const q=s=>el.querySelector(s)
 const wrap=q('.mg-wrap'),panel=q('.g-over'),newBtn=q('.mg-new'),undoBtn=q('.mg-undo'),altBtn=q('.mg-alt'),againBtn=q('.mg-again')
 const cells=[...el.querySelectorAll('.mg-cell')]

 function addTile(g){
  const free=[]
  for(let i=0;i<16;i++)if(!g[i])free.push(i)
  if(!free.length)return -1
  const i=free[Math.random()*free.length|0]
  g[i]=Math.random()<.9?2:4
  return i
 }
 function fresh(){
  grid=new Array(16).fill(0)
  addTile(grid);addTile(grid)
  score=0;won=0;prev=null;over=false
 }
 function restore(){
  if(!okGrid(data.grid)){fresh();return}
  grid=data.grid.slice();score=int(data.score)
  won=data.won===1||data.won===2?data.won:0
  const p=data.prev
  prev=p&&typeof p==='object'&&okGrid(p.grid)?{grid:p.grid.slice(),score:int(p.score),won:p.won===2?2:0}:null
  over=!canMove(grid)
  if(score>best)best=score
 }
 function save(){
  data.grid=grid;data.score=score;data.best=best;data.won=won;data.prev=prev
  api.store.set('merge',data)
 }

 // ----- 操作 -----
 function move(dir){
  if(over||won===1)return
  const r=slide(grid,dir)
  if(!r.moved)return
  cancelConfirm()
  const before=won
  prev={grid,score,won}
  grid=r.g;score+=r.gain
  const born=addTile(grid)
  if(score>best)best=score
  if(won===0&&grid.some(v=>v>=2048))won=1
  over=!canMove(grid)
  api.sfx(won===1&&before===0?'win':over?'bad':r.gain?'note':'tap')
  save();paint(born,r.merged)
 }
 function undo(){
  if(!prev)return
  grid=prev.grid;score=prev.score;won=prev.won
  prev=null;over=false
  cancelConfirm();api.sfx('erase');save();paint()
 }
 function newGame(){
  fresh();cancelConfirm();api.sfx('open');save();paint()
 }
 function cancelConfirm(){
  clearTimeout(confirmTimer);confirming=false
  newBtn.textContent=t('新的一局');newBtn.classList.remove('warn')
 }

 // ----- 绘制 -----
 // 数字越长字越小：一位数字的宽度是字号的一半，挑一个放得下的；只用 12 的整数倍
 function fontFor(len){
  const room=cell-14
  for(const f of [48,36,24])if((f<48||(cell>=84&&len<3))&&len*f/2<=room)return f
  return 12
 }
 function paint(born=-1,merged=[]){
  for(let i=0;i<16;i++){
   const v=grid[i],c=cells[i]
   c.className=v?'mg-cell mg-t mg-t'+Math.min(12,Math.log2(v))+' mg-f'+fontFor(String(v).length):'mg-cell'
   c.textContent=v||''
   c.setAttribute('aria-label',v?String(v):t('空'))
   if(i===born||merged.includes(i)){
    void c.offsetWidth
    c.classList.add(i===born?'mg-pop':'mg-hit')
   }
  }
  q('.mg-score').textContent=score
  q('.mg-best').textContent=best
  undoBtn.disabled=!prev
  const ask=won===1
  panel.hidden=!ask&&!over
  if(ask){
   q('.g-over strong').textContent=t('达成 2048！')
   q('.g-over b').textContent='';q('.g-over p').textContent=''
   altBtn.hidden=false;altBtn.textContent=t('继续');againBtn.textContent=t('新的一局')
  }else if(over){
   q('.g-over strong').textContent=t('结束')
   q('.g-over b').textContent=t('{n} 分',{n:score})
   q('.g-over p').textContent=score&&score>=best?t('新的最佳成绩！'):t('最佳 {t}',{t:best})
   altBtn.hidden=!prev;altBtn.textContent=t('撤销');againBtn.textContent=t('再来一局')
  }
 }
 function fit(){
  const W=root.clientWidth,H=root.clientHeight
  if(!W||!H)return
  const help=matchMedia('(hover:none)').matches?0:30
  const c=Math.max(56,Math.min(96,Math.floor(Math.min((W-24-34)/4,(H-44-24-12-34-12-40-help)/4))))
  el.style.setProperty('--c',c+'px')
  // 窗口宽度是奇数时居中会落在半个像素上，往右让 1px
  el.style.paddingLeft=(W-4*c-34)%2?'13px':''
  if(c!==cell){cell=c;paint()}
 }

 // ----- 事件 -----
 function onKey(e){
  const k=e.key
  if(e.metaKey||e.ctrlKey){
   if(k==='z'||k==='Z'){e.preventDefault();undo()}
   return
  }
  if(e.altKey)return
  const dir=KEYS[k]||KEYS[k.toLowerCase()]
  if(dir){e.preventDefault();move(dir)}
  else if(k==='z'||k==='Z')undo()
 }
 // 滑动：在棋盘上按下，朝一个方向拖出一小段再松开
 let pid=null,sx=0,sy=0
 wrap.addEventListener('pointerdown',e=>{
  if(e.target.closest('button'))return
  pid=e.pointerId;sx=e.clientX;sy=e.clientY
  try{wrap.setPointerCapture(pid)}catch{}
 })
 wrap.addEventListener('pointerup',e=>{
  if(e.pointerId!==pid)return
  pid=null
  const dx=e.clientX-sx,dy=e.clientY-sy
  if(Math.max(Math.abs(dx),Math.abs(dy))<20)return
  move(Math.abs(dx)>Math.abs(dy)?(dx>0?'right':'left'):(dy>0?'down':'up'))
 })
 wrap.addEventListener('pointercancel',()=>{pid=null})
 undoBtn.onclick=undo
 altBtn.onclick=()=>{
  if(won===1){won=2;api.sfx('tap');save();paint()}
  else undo()
 }
 againBtn.onclick=newGame
 newBtn.onclick=()=>{
  if(over||won===1||!score||confirming){newGame();return}
  confirming=true;newBtn.textContent=t('放弃这局？');newBtn.classList.add('warn')
  confirmTimer=setTimeout(cancelConfirm,3000)
 }
 document.addEventListener('keydown',onKey)
 window.addEventListener('resize',fit)

 restore();save();paint();fit()
 return{
  pause(){},
  resume(){},
  unmount(){
   clearTimeout(confirmTimer)
   document.removeEventListener('keydown',onKey)
   window.removeEventListener('resize',fit)
  }
 }
}

RestAnytime.register({
 id:'merge',name:'数字合并',desc:'滑动合并，凑出 2048',
 // 怎么玩：每条依次是中文、英文、日文
 rules:[
  ['往一个方向滑，所有方块一起滑到头；两个一样的数字撞在一起，就合成它们的和。每滑一次，空位上会多出一个 2 或 4。','Slide in a direction and every tile moves as far as it can. Two equal numbers that meet merge into their sum. After each slide a new 2 or 4 appears on an empty cell.','一方向にスライドすると、すべてのタイルが端まで動きます。同じ数字どうしがぶつかると合体して合計になります。スライドするたびに、空いたマスに 2 か 4 が 1 つ現れます。'],
  ['合出 2048 就算达成，之后可以接着玩。棋盘填满、又没有相邻的相同数字时结束。','Making 2048 is the goal; you can keep playing afterwards. The game ends when the board is full and no equal numbers are next to each other.','2048 を作れば達成で、その後も続けて遊べます。盤がいっぱいで、となり合う同じ数字がなくなると終了です。'],
  ['每合成一次，得到合出来的那个数字的分数。','Each merge scores the value of the new tile.','合体するたびに、できた数字の分だけ得点が入ります。'],
  ['操作：方向键或 WASD，也可以在棋盘上滑动；Z 撤销（只能撤一步）。','Controls: arrow keys or WASD, or swipe on the board. Z undoes one move (one only).','操作：矢印キーか WASD、または盤の上をスワイプ。Z で 1 手だけ元に戻せます。']
 ],
 icon:[
  '############....',
  '#wwwwwwwwww#....',
  '#ww######ww#....',
  '#ww######ww#....',
  '#wwwwww##ww#####',
  '#ww######ww#yyy#',
  '#ww######ww#yyy#',
  '#ww##wwwwww#yyy#',
  '#ww######ww#yyy#',
  '#ww######ww#yyy#',
  '#wwwwwwwwww#yyy#',
  '############yyy#',
  '....#yyyyyyyyyy#',
  '....#yyyyyyyyyy#',
  '....#yyyyyyyyyy#',
  '....############'],
 status(){
  const d=load()
  if(okGrid(d.grid)&&int(d.score)&&canMove(d.grid))return t('进行中')+' · '+t('{n} 分',{n:int(d.score)})
  return int(d.best)?t('最佳 {n} 分',{n:int(d.best)}):''
 },
 mount
})

RestAnytime.strings('merge',{
 en:{
  '数字合并':'Number Merge','滑动合并，凑出 2048':'Slide and merge to make 2048',
  '数字合并棋盘':'Number Merge board','撤销一步（Z）':'Undo one move (Z)','方向键 / WASD 移动 · Z 撤销':'Arrow keys / WASD move · Z undo','空':'Empty',
  '达成 2048！':'You made 2048!','继续':'Keep going','结束':'Game over',
  '{n} 分':'{n} points','最佳 {n} 分':'Best {n} points','新的最佳成绩！':'New best!','最佳 {t}':'Best {t}'
 },
 ja:{
  '数字合并':'数字合体','滑动合并，凑出 2048':'スライドで合体、2048 を目指そう',
  '数字合并棋盘':'数字合体の盤面','撤销一步（Z）':'1手戻す（Z）','方向键 / WASD 移动 · Z 撤销':'矢印キー / WASD で移動 · Z 元に戻す','空':'空き',
  '达成 2048！':'2048 達成！','继续':'続ける','结束':'ゲームオーバー',
  '{n} 分':'{n} 点','最佳 {n} 分':'ベスト {n} 点','新的最佳成绩！':'ベスト更新！','最佳 {t}':'ベスト {t}'
 }
})
})()
