// 贪吃蛇：20×20 的格子，撞墙或咬到自己就结束。
;(()=>{
"use strict"
const COLS=20,ROWS=20
const SPEEDS=[['slow','慢',170],['mid','中',115],['fast','快',75]]
const MS=Object.fromEntries(SPEEDS.map(s=>[s[0],s[2]]))
// 「慢速」这样的全称（结果面板和主页卡片上用）
const FULL={slow:'慢速',mid:'中速',fast:'快速'}
const VEC={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]}
const OPP={up:'down',down:'up',left:'right',right:'left'}
const KEYS={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',w:'up',s:'down',a:'left',d:'right'}
const UP=[
 '............','............','............','............',
 '.....##.....',
 '....####....',
 '...######...',
 '..########..',
 '............','............','............','............']
const turn=rows=>rows.map((_,x)=>rows.map(r=>r[x]).join(''))
const ARROW={up:UP,down:UP.slice().reverse(),left:turn(UP),right:turn(UP.slice().reverse())}
const LABEL={up:'上',down:'下',left:'左',right:'右'}
const int=v=>Number.isFinite(+v)&&+v>0?Math.floor(+v):0
const t=(s,v)=>RestAnytime.t(s,v,'snake')
const pts=n=>n===1?t('1 分'):t('{n} 分',{n})
const load=()=>{
 const d=RestAnytime.store.get('snake',null)
 return d&&typeof d==='object'&&!Array.isArray(d)?d:{}
}

function mount(root,api){
 const t=api.t
 const data=load()
 data.best=data.best&&typeof data.best==='object'?data.best:{}
 let speed=MS[data.speed]?data.speed:'mid'
 // state：ready 等第一次按键 / run / pause / over
 let snake=[],dir='right',queue=[],food=-1,score=0,state='ready',timer=0,newBest=false,full=false
 const touch=()=>matchMedia('(hover:none)').matches

 const el=document.createElement('div')
 el.className='game sn'
 el.innerHTML=
  '<div class="g-top"><div class="seg" role="tablist" aria-label="'+t('速度')+'">'+
   SPEEDS.map(([k,n])=>'<button role="tab" data-speed="'+k+'">'+t(n)+'</button>').join('')+
  '</div><span class="sn-stats"><span class="g-label">'+t('分数')+'</span><b class="g-num sn-score">0</b><span class="g-label">'+t('最佳')+'</span><b class="g-num sn-best">0</b></span></div>'+
  '<div class="sn-wrap"><div class="sn-board" data-dir="right" aria-label="'+t('贪吃蛇场地')+'"></div>'+
   '<p class="sn-tip"><span></span></p>'+
   '<div class="g-over" hidden><div><strong></strong><b></b><p></p><button class="btn primary sn-again">'+t('再来一局')+'</button></div></div></div>'+
  '<div class="sn-pad">'+['up','left','down','right'].map(d=>'<button class="btn" data-dir="'+d+'" aria-label="'+t(LABEL[d])+'">'+api.icon(ARROW[d],36)+'</button>').join('')+'</div>'+
  '<p class="sn-help">'+t('方向键 / WASD 转向 · 空格暂停')+'</p>'
 root.append(el)
 const q=s=>el.querySelector(s)
 const wrap=q('.sn-wrap'),board=q('.sn-board'),panel=q('.g-over'),tip=q('.sn-tip'),againBtn=q('.sn-again')
 const cells=[],base=[]
 for(let i=0;i<COLS*ROWS;i++){
  const c=document.createElement('i')
  base[i]='sn-c'+(((i%COLS)+(i/COLS|0))%2?' sn-o':'')
  c.className=base[i]
  board.append(c);cells.push(c)
 }
 const set=(i,k)=>{cells[i].className=k?base[i]+' '+k:base[i]}

 function save(){
  data.speed=speed
  api.store.set('snake',data)
 }
 function placeFood(){
  const taken=new Set(snake),free=[]
  for(let i=0;i<COLS*ROWS;i++)if(!taken.has(i))free.push(i)
  food=free.length?free[Math.random()*free.length|0]:-1
 }
 function reset(){
  clearTimeout(timer)
  const mid=(ROWS>>1)*COLS+(COLS>>1)
  snake=[mid,mid-1,mid-2]
  dir='right';queue=[];score=0;state='ready';newBest=false;full=false
  placeFood();paintAll()
 }
 const schedule=()=>{clearTimeout(timer);timer=setTimeout(step,MS[speed])}

 // ----- 操作 -----
 function push(d){
  const last=queue.length?queue[queue.length-1]:dir
  if(d===last||d===OPP[last]||queue.length>=2)return
  queue.push(d)
 }
 function input(d){
  if(state==='over')return
  if(state==='ready'){
   // 起步时朝反方向按：整条蛇掉个头
   if(d===OPP[dir])snake.reverse()
   dir=d;queue=[];state='run'
   api.sfx('tap');paintAll();schedule()
  }else if(state==='pause'){
   push(d);unpause()
  }else push(d)
 }
 function pause(){
  if(state!=='run')return
  clearTimeout(timer);state='pause';paintState()
 }
 function unpause(){
  if(state!=='pause')return
  state='run';paintState();schedule()
 }
 function step(){
  if(state!=='run')return
  if(queue.length)dir=queue.shift()
  board.dataset.dir=dir
  const head=snake[0],x=head%COLS+VEC[dir][0],y=(head/COLS|0)+VEC[dir][1]
  if(x<0||x>=COLS||y<0||y>=ROWS)return end(false)
  const n=y*COLS+x,eat=n===food
  // 尾巴这一步会挪走，所以踩到尾巴原来的位置不算咬到自己
  if(snake.indexOf(n)>=0&&n!==snake[snake.length-1])return end(false)
  if(!eat)set(snake.pop(),'')
  set(head,'sn-b')
  snake.unshift(n);set(n,'sn-h')
  if(eat){
   score++;api.sfx('note')
   placeFood()
   if(food<0)return end(true)
   set(food,'sn-f')
   paintScore()
  }
  schedule()
 }
 function end(win){
  clearTimeout(timer)
  state='over';full=win
  const old=int(data.best[speed])
  if(score>old){data.best[speed]=score;newBest=true;save()}
  if(!win)set(snake[0],'sn-h sn-x')
  api.sfx(win?'win':'bad')
  paintScore();paintState()
 }

 // ----- 绘制 -----
 function paintScore(){
  q('.sn-score').textContent=score
  q('.sn-best').textContent=Math.max(score,int(data.best[speed]))
 }
 function paintState(){
  const tc=touch()
  tip.hidden=state!=='ready'
  tip.firstChild.textContent=tc?t('滑动或点方向键开始'):t('按方向键或 WASD 开始')
  panel.hidden=state!=='pause'&&state!=='over'
  panel.classList.toggle('sn-paused',state==='pause')
  againBtn.hidden=state!=='over'
  if(state==='pause'){
   q('.g-over strong').textContent=t('已暂停')
   q('.g-over b').textContent=''
   q('.g-over p').textContent=tc?t('滑动或点方向键继续'):t('按方向键或空格继续')
  }else if(state==='over'){
   q('.g-over strong').textContent=full?t('通关！'):t('结束')
   q('.g-over b').textContent=pts(score)
   const best=int(data.best[speed])
   q('.g-over p').textContent=t(FULL[speed])+' · '+(newBest?t('新的最佳成绩！'):t('最佳 {t}',{t:best}))
  }
 }
 function paintAll(){
  for(let i=0;i<cells.length;i++)cells[i].className=base[i]
  snake.forEach((i,k)=>set(i,k?'sn-b':'sn-h'))
  if(food>=0)set(food,'sn-f')
  board.dataset.dir=dir
  for(const b of el.querySelectorAll('.seg button'))b.setAttribute('aria-selected',String(b.dataset.speed===speed))
  paintScore();paintState()
 }
 function fit(){
  const W=root.clientWidth,H=root.clientHeight
  if(!W||!H)return
  const below=touch()?12+102:30
  const c=Math.max(12,Math.min(30,Math.floor(Math.min((W-24-4)/COLS,(H-44-36-12-4-below)/ROWS))))
  el.style.setProperty('--c',c+'px')
  // 窗口宽度是奇数时居中会落在半个像素上，往右让 1px
  el.style.paddingLeft=(W-COLS*c-4)%2?'13px':''
  // 眼睛和食物的留边也取整数像素
  el.style.setProperty('--e',Math.max(2,Math.round(c/6))+'px')
  el.style.setProperty('--o',Math.max(2,Math.round(c/5))+'px')
  paintState()
 }

 // ----- 事件 -----
 function onKey(e){
  if(e.metaKey||e.ctrlKey||e.altKey)return
  const k=e.key,d=KEYS[k]||KEYS[k.toLowerCase()]
  if(d){
   e.preventDefault()
   if(!e.repeat)input(d)
  }else if(k===' '||k==='Enter'){
   // 焦点在按钮上时让按钮自己响应，免得触发两次
   if(e.target instanceof Element&&e.target.closest('button'))return
   e.preventDefault()
   if(e.repeat)return
   if(state==='run'&&k===' ')pause()
   else if(state==='pause')unpause()
   else if(state==='over'){reset();api.sfx('open')}
  }
 }
 // 滑动：手指每划出一小段就算一次转向，不用抬手
 let pid=null,sx=0,sy=0
 wrap.addEventListener('pointerdown',e=>{
  if(e.target.closest('button'))return
  pid=e.pointerId;sx=e.clientX;sy=e.clientY
 })
 wrap.addEventListener('pointermove',e=>{
  if(e.pointerId!==pid)return
  const dx=e.clientX-sx,dy=e.clientY-sy
  if(Math.max(Math.abs(dx),Math.abs(dy))<18)return
  sx=e.clientX;sy=e.clientY
  input(Math.abs(dx)>Math.abs(dy)?(dx>0?'right':'left'):(dy>0?'down':'up'))
 })
 const lift=e=>{if(e.pointerId===pid)pid=null}
 wrap.addEventListener('pointerup',lift)
 wrap.addEventListener('pointercancel',lift)
 panel.addEventListener('click',e=>{
  if(state==='pause'&&!e.target.closest('button'))unpause()
 })
 q('.sn-pad').addEventListener('pointerdown',e=>{
  const b=e.target.closest('[data-dir]')
  if(!b)return
  e.preventDefault();input(b.dataset.dir)
 })
 q('.seg').addEventListener('click',e=>{
  const b=e.target.closest('[data-speed]')
  if(!b)return
  b.blur()
  if(b.dataset.speed===speed)return
  speed=b.dataset.speed
  save();reset();api.sfx('tap')
 })
 againBtn.onclick=()=>{reset();api.sfx('open')}
 document.addEventListener('keydown',onKey)
 window.addEventListener('resize',fit)

 save();reset();fit()
 return{
  pause,
  resume(){},
  unmount(){
   clearTimeout(timer)
   document.removeEventListener('keydown',onKey)
   window.removeEventListener('resize',fit)
  }
 }
}

RestAnytime.register({
 id:'snake',name:'贪吃蛇',desc:'三档速度，别撞墙',
 // 怎么玩：每条依次是中文、英文、日文
 rules:[
  ['控制小蛇去吃食物：每吃一个得 1 分，身体也长一节。','Steer the snake to the food. Each piece scores 1 point and makes the snake one segment longer.','ヘビを動かしてエサを食べます。1 つ食べるごとに 1 点入り、体が 1 つ伸びます。'],
  ['撞到墙或者自己的身体就结束。不能直接掉头。','Hitting a wall or your own body ends the game. You cannot reverse straight back.','壁か自分の体にぶつかると終了です。真後ろには向きを変えられません。'],
  ['速度有慢、中、快三档，一局之内不变；每一档各记最高分。','Three speeds — Slow, Medium, Fast — fixed for the whole game, each with its own best score.','速さは 低速・中速・高速 の 3 段階で、ゲーム中は変わりません。ベストスコアは速さごとに記録されます。'],
  ['操作：方向键或 WASD 转向（按下第一个方向才开始走），空格暂停；触屏可以滑动，或者点屏幕上的方向键。','Controls: arrow keys or WASD to turn (the snake starts moving on your first key), Space to pause. On touch screens, swipe or use the on-screen arrows.','操作：矢印キーか WASD で向きを変える（最初のキーで動き出します）、スペースで一時停止。タッチではスワイプか画面の矢印ボタン。']
 ],
 icon:[
  '................',
  '.###########....',
  '.#gggggg#gg#.##.',
  '.#ggggggggg##rr#',
  '.#gg########.##.',
  '.#gg#...........',
  '.#gg##########..',
  '.#ggggggggggg#..',
  '.#ggggggggggg#..',
  '.##########gg#..',
  '..........#gg#..',
  '.##########gg#..',
  '.#ggggggggggg#..',
  '.#ggggggggggg#..',
  '.#############..',
  '................'],
 status(){
  const d=load(),k=MS[d.speed]?d.speed:'mid',best=d.best&&typeof d.best==='object'?int(d.best[k]):0
  return best?t('最佳')+' · '+t(FULL[k])+' '+pts(best):''
 },
 mount
})

RestAnytime.strings('snake',{
 en:{
  '贪吃蛇':'Snake','三档速度，别撞墙':'Three speeds. Don\'t hit the wall',
  '慢':'Slow','中':'Medium','快':'Fast','慢速':'Slow','中速':'Medium','快速':'Fast',
  '速度':'Speed','贪吃蛇场地':'Snake field','上':'Up','下':'Down','左':'Left','右':'Right',
  '方向键 / WASD 转向 · 空格暂停':'Arrow keys / WASD turn · Space pauses',
  '滑动或点方向键开始':'Swipe or tap an arrow to start','按方向键或 WASD 开始':'Press an arrow key or WASD to start',
  '滑动或点方向键继续':'Swipe or tap an arrow to resume','按方向键或空格继续':'Press an arrow key or Space to resume',
  '通关！':'Perfect!','结束':'Game over',
  '1 分':'1 point','{n} 分':'{n} points','新的最佳成绩！':'New best!','最佳 {t}':'Best {t}'
 },
 ja:{
  '贪吃蛇':'スネーク','三档速度，别撞墙':'速さは3段階。壁に注意',
  '慢':'低速','中':'中速','快':'高速','慢速':'低速','中速':'中速','快速':'高速',
  '速度':'スピード','贪吃蛇场地':'スネークのフィールド','上':'上','下':'下','左':'左','右':'右',
  '方向键 / WASD 转向 · 空格暂停':'矢印キー / WASD で方向転換 · スペースで一時停止',
  '滑动或点方向键开始':'スワイプか矢印ボタンでスタート','按方向键或 WASD 开始':'矢印キーか WASD でスタート',
  '滑动或点方向键继续':'スワイプか矢印ボタンで再開','按方向键或空格继续':'矢印キーかスペースで再開',
  '通关！':'パーフェクト！','结束':'ゲームオーバー',
  '1 分':'1 点','{n} 分':'{n} 点','新的最佳成绩！':'ベスト更新！','最佳 {t}':'ベスト {t}'
 }
})
})()
