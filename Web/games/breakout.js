// 打砖块：挡板接住小球，把砖块全部打掉就过关。场地按「像素」计算，画的时候整数倍放大。
;(()=>{
"use strict"
const FW=161,FH=200              // 场地大小（像素）；砖块 16 宽、8 高，相邻的描边共用一条线
const BW=16,BH=8,COLS=10,ROWS=10,TOP=16
const BS=6                        // 小球边长
const PW=28,PH=6,PY=FH-16         // 挡板
const STEP=1/240,PADDLE_V=170
const START_LIVES=3
// 砖块：r o y g b t p 普通（一下就碎）· 2 要打两下 · # 打不碎
const LEVELS=[
 ['小试身手',[
  '..........',
  'rrrrrrrrrr',
  'oooooooooo',
  'yyyyyyyyyy',
  'gggggggggg',
  'bbbbbbbbbb']],
 ['小鱼',[
  '..........',
  '...gggg..g',
  '.ggggggggg',
  'g2gggggggt',
  'gggggggggt',
  '.ggggggggg',
  '...gggg..g']],
 ['金字塔',[
  '..........',
  '....22....',
  '...yyyy...',
  '..oooooo..',
  '.rrrrrrrr.',
  'pppppppppp',
  'bbbbbbbbbb']],
 ['棋盘',[
  'r.o.y.g.b.',
  '.r.o.y.g.b',
  'r.o.y.g.b.',
  '.r.o.y.g.b',
  'r.o.y.g.b.',
  '.r.o.y.g.b',
  '2.2.2.2.2.']],
 ['小猫',[
  '.o......o.',
  '.oo....oo.',
  '.oooooooo.',
  'oo2oooo2oo',
  'oooooooooo',
  'oooorroooo',
  '.oooooooo.',
  '..oooooo..']],
 ['城墙',[
  '##..##..##',
  'bbbbbbbbbb',
  'bb22bb22bb',
  'bbbbbbbbbb',
  '..........',
  '.#......#.',
  'tttttttttt',
  'tt2tttt2tt']],
 ['下午茶',[
  '...b..b...',
  '..b..b....',
  '..........',
  'yyyyyyy...',
  'yyyyyyy22.',
  'yyyyyyy.2.',
  'yyyyyyy22.',
  '.yyyyy....',
  '#########.']],
 ['菱形',[
  '....bb....',
  '...bggb...',
  '..bgyygb..',
  '.bgyrrygb.',
  'bgyr22rygb',
  '.bgyrrygb.',
  '..bgyygb..',
  '...bggb...',
  '....bb....']],
 ['蘑菇',[
  '...rrrr...',
  '.rryyrrrr.',
  '.ryyyrryr.',
  'rrrrrryyyr',
  'rrrrrrrrrr',
  '..........',
  '...2222...',
  '...2222...',
  '..222222..']],
 ['回字',[
  '#........#',
  '#.yyyyyy.#',
  '#.y####y.#',
  '#.y.gg.y.#',
  '#.y.gg.y.#',
  '#.yyyyyy.#',
  '#........#',
  'pppppppppp']],
 ['爱心',[
  '..........',
  '.rrr..rrr.',
  'rrrrrrrrrr',
  'rrrrrrrrrr',
  'rrrr22rrrr',
  '.rrr22rrr.',
  '..rrrrrr..',
  '...rrrr...',
  '....rr....']],
 ['高楼',[
  '....22....',
  '...2yy2...',
  '..222222..',
  '..b#bb#b..',
  '..bbbbbb..',
  '..b#bb#b..',
  '..bbbbbb..',
  'oobb22bboo',
  'oooooooooo',
  '#.#.#.#.#.']]
]
const COLOR={r:['--red'],o:['--red','--yellow'],y:['--yellow'],g:['--green'],b:['--blue'],t:['--green','--blue'],p:['--red','--blue']}
const speedOf=lv=>Math.min(165,100+6*(lv-1))
const t=(s,v)=>RestAnytime.t(s,v,'breakout')
const pts=n=>n===1?t('1 分'):t('{n} 分',{n})

// ---------- 小图标 ----------
const HEART=[
 '............',
 '............',
 '..##....##..',
 '.#rr#..#rr#.',
 '#rwrr##rrrr#',
 '#rwrrrrrrrr#',
 '#rrrrrrrrrr#',
 '.#rrrrrrrr#.',
 '..#rrrrrr#..',
 '...#rrrr#...',
 '....#rr#....',
 '.....##.....']
const EMPTY=HEART.map(r=>r.replace(/[rw]/g,'.'))

// ---------- 颜色 ----------
function parse(s){
 s=String(s||'').trim()
 let m=s.match(/^#([0-9a-f]{6})$/i)
 if(m)return [0,2,4].map(i=>parseInt(m[1].slice(i,i+2),16))
 m=s.match(/^#([0-9a-f]{3})$/i)
 if(m)return [...m[1]].map(c=>parseInt(c+c,16))
 m=s.match(/rgba?\(([^)]+)\)/)
 if(m)return m[1].split(/[ ,]+/).slice(0,3).map(Number)
 return [128,128,128]
}
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t)
const rgb=a=>'rgb('+a.map(v=>Math.round(v)).join(',')+')'
const lum=a=>a[0]*.3+a[1]*.59+a[2]*.11
function theme(){
 const cs=getComputedStyle(document.body),get=n=>parse(cs.getPropertyValue(n))
 const ink=get('--ink'),panel=get('--panel'),line=get('--line'),mid=get('--mid')
 const light=lum(panel)>lum(ink)?panel:ink
 const T={ink:rgb(ink),panel:rgb(panel),dot:rgb(mix(panel,line,.4)),brick:{}}
 const pair=c=>({c:rgb(c),l:rgb(mix(c,light,.45))})
 for(const k in COLOR){const h=COLOR[k];T.brick[k]=pair(h.length>1?mix(get(h[0]),get(h[1]),.5):get(h[0]))}
 T.brick['2']=pair(mid);T.brick['1']=pair(mix(mid,panel,.25))
 T.steel=pair(line);T.steelDark=rgb(mix(line,ink,.35))
 T.ball=pair(get('--yellow'))
 T.cap=pair(get('--red'));T.body=pair(get('--blue'))
 return T
}

// ---------- 存档 ----------
const int=(v,lo,hi)=>Number.isInteger(v)&&v>=lo&&v<=hi
function validGame(s){
 return !!s&&typeof s==='object'&&int(s.level,1,9999)&&int(s.lives,1,9)&&int(s.score,0,1e9)
  &&typeof s.bricks==='string'&&/^[.roygbtp21#]{100}$/.test(s.bricks)&&/[roygbtp21]/.test(s.bricks)
}
function load(){
 const d=RestAnytime.store.get('breakout',null),o=d&&typeof d==='object'&&!Array.isArray(d)?d:{}
 return{best:int(o.best,0,1e9)?o.best:0,game:validGame(o.game)?o.game:null}
}
const layout=lv=>LEVELS[(lv-1)%LEVELS.length][1].concat(Array(ROWS).fill('..........')).slice(0,ROWS).join('')

function mount(root,api){
 const t=api.t
 const data=load()
 const touch=()=>matchMedia('(hover:none),(pointer:coarse)').matches
 // state：serve 球在挡板上 / play / pause / clear 过关 / over
 let state='serve',resumeTo='serve'
 let g=null,bricks=[]
 let px=(FW-PW)/2,bx=0,by=0,vx=0,vy=0,speed=100
 let keyL=false,keyR=false
 let raf=0,last=0,acc=0,dirty=true,newBest=false,hits=0,played=!!data.game
 let confirming=false,confirmTimer=0
 let T=theme(),k=2,dpr=1,K=2

 const el=document.createElement('div')
 el.className='game bo'
 el.innerHTML=
  '<div class="g-top bo-top"><span class="bo-lv"><b class="g-num bo-level"></b><span class="bo-lives"></span></span>'+
   '<span class="bo-stats"><span class="g-label">'+t('分数')+'</span><b class="g-num bo-score">0</b><span class="g-label bo-wo">'+t('最佳')+'</span><b class="g-num bo-best bo-wo">0</b></span></div>'+
  '<div class="bo-stage"><canvas class="bo-field" aria-label="'+t('打砖块场地')+'"></canvas>'+
   '<p class="bo-tip"><span></span></p>'+
   '<div class="g-over" hidden><div><strong></strong><b></b><p></p><button class="btn primary bo-go"></button><button class="btn bo-new bo-new2">'+t('新的一局')+'</button></div></div></div>'+
  '<div class="bo-side">'+
   '<div class="bo-tools"><button class="btn bo-pause">'+t('暂停')+'</button><button class="btn bo-new">'+t('新的一局')+'</button></div>'+
   '<p class="bo-note"></p>'+
   '<p class="bo-help">'+t('鼠标或 ←→ 移动挡板')+'<br>'+t('空格或点击发球 · P 暂停')+'</p>'+
  '</div>'
 root.append(el)
 const q=s=>el.querySelector(s)
 const field=q('.bo-field'),stage=q('.bo-stage'),over=q('.g-over'),tip=q('.bo-tip'),goBtn=q('.bo-go')
 const pauseBtn=q('.bo-pause'),newBtns=[...el.querySelectorAll('.bo-new')]
 const ctx=field.getContext('2d')
 const heart=api.icon(HEART,24),empty=api.icon(EMPTY,24)

 // ----- 一局、一关 -----
 function startLevel(){
  bricks=[...layout(g.level)]
  g.bricks=bricks.join('')
  serve()
 }
 function serve(){
  state='serve';speed=speedOf(g.level);hits=0
  placeBall();dirty=true
 }
 const placeBall=()=>{bx=px+PW/2-BS/2;by=PY-BS}
 function begin(){
  g={level:1,lives:START_LIVES,score:0,bricks:''}
  newBest=false;played=false;px=(FW-PW)/2
  cancelConfirm()
  startLevel();save();paintAll();startLoop()
  api.sfx('open')
 }
 function launch(){
  if(state!=='serve')return
  const a=(10+Math.random()*20)*(Math.random()<.5?-1:1)*Math.PI/180
  vx=speed*Math.sin(a);vy=-speed*Math.cos(a)
  state='play';played=true;save();paintState();startLoop()
  api.sfx('tap')
 }
 const breakable=c=>c!=='.'&&c!=='#'
 function hitBrick(i){
  const c=bricks[i]
  if(c==='#'){api.sfx('erase');return}
  if(c==='2'){bricks[i]='1';g.score+=5;api.sfx('note')}
  else{bricks[i]='.';g.score+=c==='1'?25:10;api.sfx('tap')}
  g.bricks=bricks.join('')
  paintScore()
  if(!bricks.some(breakable)){
   g.score+=100*g.level
   state='clear';stopLoop()
   api.sfx('win')
   save();paintScore();paintState()
  }else save()
 }
 function loseBall(){
  g.lives--
  if(g.lives<=0){
   state='over';stopLoop()
   newBest=g.score>data.best
   if(newBest)data.best=g.score
   api.sfx('bad')
   save();paintScore();paintState()
   return
  }
  api.sfx('bad')
  serve();save();paintScore();paintState()
 }
 function nextLevel(){
  g.level++
  startLevel();save();paintAll();startLoop()
  api.sfx('open')
 }

 // ----- 物理：先横着走一步再竖着走一步，各自检查碰撞 -----
 function overlaps(x,y){
  const out=[]
  const c0=Math.max(0,Math.floor(x/BW)),c1=Math.min(COLS-1,Math.floor((x+BS-.001)/BW))
  const r0=Math.max(0,Math.floor((y-TOP)/BH)),r1=Math.min(ROWS-1,Math.floor((y+BS-.001-TOP)/BH))
  for(let r=r0;r<=r1;r++)for(let c=c0;c<=c1;c++){
   const i=r*COLS+c
   if(bricks[i]!=='.')out.push(i)
  }
  return out
 }
 function update(dt){
  // 挡板
  const dir=(keyR?1:0)-(keyL?1:0)
  if(dir){px=Math.max(0,Math.min(FW-PW,px+dir*PADDLE_V*dt));dirty=true}
  if(state==='serve'){placeBall();return}
  if(state!=='play')return
  // 横向
  let nx=bx+vx*dt
  if(nx<0){nx=0;vx=Math.abs(vx);api.sfx('note')}
  if(nx>FW-BS){nx=FW-BS;vx=-Math.abs(vx);api.sfx('note')}
  let hit=overlaps(nx,by)
  if(hit.length){vx=-vx;nx=bx;hit.forEach(hitBrick);if(state!=='play')return}
  bx=nx
  // 纵向
  let ny=by+vy*dt
  if(ny<0){ny=0;vy=Math.abs(vy);api.sfx('note')}
  hit=overlaps(bx,ny)
  if(hit.length){vy=-vy;ny=by;hit.forEach(hitBrick);if(state!=='play')return}
  // 挡板：只接从上面落下来的球；落点越靠边，弹出去越斜
  if(vy>0&&by+BS<=PY+1&&ny+BS>=PY&&bx+BS>px&&bx<px+PW){
   const t=Math.max(-1,Math.min(1,((bx+BS/2)-(px+PW/2))/(PW/2+BS/2)))
   let a=t*60
   if(Math.abs(a)<6)a=a<0||(a===0&&Math.random()<.5)?-6:6
   hits++
   speed=Math.min(speedOf(g.level)*1.25,speed*1.012)
   vx=speed*Math.sin(a*Math.PI/180);vy=-speed*Math.cos(a*Math.PI/180)
   ny=PY-BS
   api.sfx('tap')
  }
  by=ny
  dirty=true
  if(by>FH)loseBall()
 }
 function frame(now){
  raf=0
  if(state!=='play'&&state!=='serve')return
  let dt=(now-last)/1000
  last=now
  if(dt>.1)dt=.1
  acc+=dt
  while(acc>=STEP&&(state==='play'||state==='serve')){acc-=STEP;update(STEP)}
  if(dirty)draw()
  if(state==='play'||state==='serve')raf=requestAnimationFrame(frame)
 }
 function startLoop(){
  if(raf)return
  last=performance.now();acc=0
  raf=requestAnimationFrame(frame)
 }
 function stopLoop(){cancelAnimationFrame(raf);raf=0}

 // ----- 暂停 / 存档 -----
 function pause(){
  if(state!=='play'&&state!=='serve')return
  resumeTo=state;state='pause';keyL=keyR=false
  stopLoop();save();paintState()
 }
 function unpause(){
  if(state!=='pause')return
  state=resumeTo;dirty=true
  paintState();startLoop()
 }
 function save(){
  // 还没发过球的新局不存（主页卡片上也就不会显示「进行中」）
  data.game=g&&played&&state!=='over'?{level:g.level,lives:g.lives,score:g.score,bricks:g.bricks}:null
  // 刚过关时存成下一关的开头
  if(g&&state==='clear')data.game={level:g.level+1,lives:g.lives,score:g.score,bricks:layout(g.level+1)}
  api.store.set('breakout',data)
 }

 // ----- 绘制：所有东西都落在整数像素上 -----
 const rect=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x*K,y*K,w*K,h*K)}
 function drawBrick(c,x,y){
  rect(x,y,BW+1,BH+1,T.ink)
  if(c==='#'){
   rect(x+1,y+1,BW-1,BH-1,T.steel.c)
   ctx.fillStyle=T.steelDark
   for(let yy=1;yy<BH;yy++)for(let xx=1;xx<BW;xx++)if((xx+yy)%4===0)ctx.fillRect((x+xx)*K,(y+yy)*K,K,K)
   return
  }
  const p=T.brick[c]
  rect(x+1,y+1,BW-1,BH-1,p.c)
  rect(x+1,y+1,BW-1,1,p.l);rect(x+1,y+2,1,BH-2,p.l)
  if(c==='2'||c==='1'){
   rect(x+3,y+3,1,1,T.ink);rect(x+BW-3,y+3,1,1,T.ink)
   rect(x+3,y+BH-2,1,1,T.ink);rect(x+BW-3,y+BH-2,1,1,T.ink)
  }
  if(c==='1'){ // 裂纹
   for(const [dx,dy] of [[8,1],[7,2],[7,3],[8,4],[9,5],[9,6],[8,7],[6,4],[5,5]])rect(x+dx,y+dy,1,1,T.ink)
  }
 }
 function draw(){
  dirty=false
  ctx.fillStyle=T.panel;ctx.fillRect(0,0,field.width,field.height)
  // 浅色网点，让人看得出场地的格子
  ctx.fillStyle=T.dot
  for(let y=TOP+BH*ROWS+8;y<FH;y+=8)for(let x=8;x<FW-1;x+=16)ctx.fillRect(x*K,y*K,K,K)
  for(let i=0;i<COLS*ROWS;i++){
   const c=bricks[i]
   if(c&&c!=='.')drawBrick(c,(i%COLS)*BW,TOP+(i/COLS|0)*BH)
  }
  // 挡板：两头红色，中间蓝色
  const X=Math.round(px)
  rect(X+1,PY,PW-2,PH,T.ink);rect(X,PY+1,PW,PH-2,T.ink)
  rect(X+1,PY+1,4,PH-2,T.cap.c);rect(X+PW-5,PY+1,4,PH-2,T.cap.c)
  rect(X+6,PY+1,PW-12,PH-2,T.body.c)
  rect(X+1,PY+1,4,1,T.cap.l);rect(X+PW-5,PY+1,4,1,T.cap.l);rect(X+6,PY+1,PW-12,1,T.body.l)
  // 小球
  if(state!=='over'||by<=FH){
   const x=Math.round(bx),y=Math.round(by)
   rect(x+1,y,BS-2,BS,T.ink);rect(x,y+1,BS,BS-2,T.ink)
   rect(x+1,y+1,BS-2,BS-2,T.ball.c)
   rect(x+1,y+1,2,1,T.ball.l);rect(x+1,y+2,1,1,T.ball.l)
  }
 }
 function paintScore(){
  q('.bo-score').textContent=g?g.score:0
  const best=Math.max(data.best,g&&state!=='over'?g.score:0)
  q('.bo-best').textContent=best
  q('.bo-note').textContent=best?t('最佳 {n} 分',{n:best}):''
  q('.bo-level').textContent=t('第 {n} 关',{n:g?g.level:1})
  const lives=g?g.lives:START_LIVES
  let h=''
  for(let i=0;i<START_LIVES;i++)h+=i<lives?heart:empty
  const box=q('.bo-lives')
  if(box.dataset.n!==String(lives)){box.innerHTML=h;box.dataset.n=lives;box.setAttribute('aria-label',lives===1?t('还剩 1 个球'):t('还剩 {n} 个球',{n:lives}))}
 }
 function paintState(){
  const tc=touch()
  tip.hidden=state!=='serve'
  tip.firstChild.textContent=tc?t('点一下发球'):t('空格或点击发球')
  over.hidden=!(state==='pause'||state==='clear'||state==='over')
  const [s,b,p]=over.querySelectorAll('strong,b,p')
  if(state==='pause'){
   s.textContent=t('已暂停');b.textContent=''
   p.textContent=tc?'':t('按 P 或回车继续')
   goBtn.textContent=t('继续')
  }else if(state==='clear'){
   const all=g.level%LEVELS.length===0
   s.textContent=all?t('全部通关！'):t('过关！')
   b.textContent=t('第 {n} 关',{n:g.level})+' · '+t(LEVELS[(g.level-1)%LEVELS.length][0])
   p.textContent=t('奖励 {n} 分',{n:100*g.level})+(all?' · '+t('接下来球更快'):'')
   goBtn.textContent=t('下一关')
  }else if(state==='over'){
   s.textContent=t('结束');b.textContent=pts(g.score)
   p.textContent=t('第 {n} 关',{n:g.level})+' · '+(newBest?t('新的最佳成绩！'):t('最佳 {n} 分',{n:data.best}))
   goBtn.textContent=t('再来一局')
  }
  q('.bo-new2').hidden=state!=='pause'
  pauseBtn.textContent=state==='pause'?t('继续'):t('暂停')
  pauseBtn.disabled=!(state==='play'||state==='serve'||state==='pause')
 }
 function paintAll(){dirty=true;draw();paintScore();paintState()}

 // 场地按整数倍放大；宽屏时按钮放右边
 function fit(){
  const Wd=root.clientWidth,Hd=root.clientHeight
  if(!Wd||!Hd)return
  const wide=Wd>=680&&Hd>=440
  const aw=wide?Wd-24-28-212-8:Wd-24-8,ah=wide?Hd-44-8:Hd-44-48-52-8
  k=Math.max(1,Math.min(4,Math.floor(aw/FW),Math.floor(ah/FH)))
  dpr=window.devicePixelRatio||1
  K=Math.max(1,Math.round(k*dpr))
  field.width=FW*K;field.height=FH*K
  field.style.width=field.width/dpr+'px';field.style.height=field.height/dpr+'px'
  el.style.setProperty('--fw',field.width/dpr+4+'px')
  el.style.setProperty('--tw',Math.min(Wd-24,320)+'px')
  el.classList.toggle('wide',wide)
  el.classList.toggle('tiny',k===1)
  paintAll()
 }

 // ----- 输入 -----
 const toField=clientX=>(clientX-field.getBoundingClientRect().left)/(field.getBoundingClientRect().width/FW)
 const movePaddle=x=>{px=Math.max(0,Math.min(FW-PW,x));if(state==='serve')placeBall();dirty=true;if(!raf&&state==='serve')draw()}
 let drag=null
 el.addEventListener('pointermove',e=>{
  if(e.pointerType==='mouse'){
   if(state==='play'||state==='serve')movePaddle(toField(e.clientX)-PW/2)
   return
  }
  if(!drag||e.pointerId!==drag.id)return
  const x=toField(e.clientX)
  if(Math.abs(e.clientX-drag.sx)>8)drag.moved=true
  if(state==='play'||state==='serve')movePaddle(px+x-drag.x)
  drag.x=x
 })
 stage.addEventListener('pointerdown',e=>{
  if(e.target.closest('button')||over.contains(e.target))return
  if(e.pointerType==='mouse'){if(e.button===0&&state==='serve')launch();return}
  drag={id:e.pointerId,x:toField(e.clientX),sx:e.clientX,t:performance.now(),moved:false}
 })
 const dragEnd=e=>{
  if(!drag||e.pointerId!==drag.id)return
  const d=drag;drag=null
  if(e.type==='pointerup'&&!d.moved&&performance.now()-d.t<400&&state==='serve')launch()
 }
 stage.addEventListener('pointerup',dragEnd)
 stage.addEventListener('pointercancel',dragEnd)
 over.addEventListener('click',e=>{if(state==='pause'&&!e.target.closest('button'))unpause()})
 function goAction(){
  if(state==='pause')unpause()
  else if(state==='clear')nextLevel()
  else if(state==='over')begin()
 }
 goBtn.onclick=()=>{goBtn.blur();goAction()}
 pauseBtn.onclick=()=>{pauseBtn.blur();if(state==='pause')unpause();else pause()}
 function cancelConfirm(){
  clearTimeout(confirmTimer);confirming=false
  for(const b of newBtns){b.textContent=t('新的一局');b.classList.remove('warn')}
 }
 for(const b of newBtns)b.onclick=()=>{
  b.blur()
  if(state==='over'||confirming||(g&&g.level===1&&g.score===0&&g.lives===START_LIVES&&state==='serve')){begin();return}
  pause()
  confirming=true
  for(const n of newBtns){n.textContent=t('放弃这局？');n.classList.add('warn')}
  confirmTimer=setTimeout(cancelConfirm,3000)
 }
 function onKey(e){
  if(e.metaKey||e.ctrlKey||e.altKey)return
  const key=e.key
  const onBtn=e.target instanceof Element&&e.target.closest('button')
  if(key==='ArrowLeft'||key==='a'||key==='A'){if(key==='ArrowLeft')e.preventDefault();keyL=true;return}
  if(key==='ArrowRight'||key==='d'||key==='D'){if(key==='ArrowRight')e.preventDefault();keyR=true;return}
  if(key==='p'||key==='P'){if(!e.repeat){if(state==='pause')unpause();else pause()}return}
  if(key===' '||key==='ArrowUp'||key==='Enter'){
   if(onBtn&&key!=='ArrowUp')return
   e.preventDefault()
   if(e.repeat)return
   if(state==='serve')launch()
   else if(key!=='ArrowUp')goAction()
  }
 }
 function onKeyUp(e){
  const key=e.key
  if(key==='ArrowLeft'||key==='a'||key==='A')keyL=false
  if(key==='ArrowRight'||key==='d'||key==='D')keyR=false
 }
 const onBlurWin=()=>{keyL=keyR=false}
 const onTheme=()=>{T=theme();paintAll()}
 document.addEventListener('keydown',onKey)
 document.addEventListener('keyup',onKeyUp)
 window.addEventListener('blur',onBlurWin)
 window.addEventListener('resize',fit)
 window.addEventListener('restanytime-theme',onTheme)

 // 读档：接着上次的关卡和砖块，球放回挡板上，先暂停
 if(data.game){
  g={...data.game}
  bricks=[...g.bricks]
  serve();resumeTo='serve';state='pause'
 }else{
  g={level:1,lives:START_LIVES,score:0,bricks:''}
  startLevel()
 }
 fit();startLoop()
 return{
  // 窗口失焦 / 老板键：球在飞就停下并显示「已暂停」；球还在挡板上就只停住循环
  pause(){if(state==='serve'){stopLoop();keyL=keyR=false}else pause()},
  resume(){if(state==='serve')startLoop()},
  unmount(){
   pause()
   stopLoop();clearTimeout(confirmTimer)
   document.removeEventListener('keydown',onKey)
   document.removeEventListener('keyup',onKeyUp)
   window.removeEventListener('blur',onBlurWin)
   window.removeEventListener('resize',fit)
   window.removeEventListener('restanytime-theme',onTheme)
  }
 }
}

RestAnytime.register({
 id:'breakout',name:'打砖块',desc:'十二关，挡板接住小球',
 // 怎么玩：每条依次是中文、英文、日文
 rules:[
  ['用挡板把小球接住弹回去，打掉所有能打碎的砖块就过关。小球从底下漏掉就少一个，三个球用完结束。','Bounce the ball back with the paddle and break every breakable brick to clear the level. A ball that falls past the paddle is lost; the game ends when all three are gone.','パドルでボールを打ち返し、壊せるブロックをすべて壊せばステージクリアです。ボールを下に落とすと 1 つ減り、3 つなくなると終了です。'],
  ['砖块有三种：彩色的打一下就碎；带四个角钉的灰砖要打两下；钢砖打不碎，也不用打。',"Three kinds of brick: coloured ones break in one hit, grey ones with corner studs take two, and steel ones never break and don't need to.",'ブロックは 3 種類：色つきは 1 回、四隅に鋲のある灰色は 2 回で壊れます。鋼のブロックは壊れず、壊す必要もありません。'],
  ['球落在挡板上的位置决定弹出去的角度：越靠边越斜。过关有奖励分（关数 × 100），丢掉的球不会补。','Where the ball lands on the paddle sets its angle — the nearer the edge, the flatter. Clearing a level gives a bonus (level × 100); lost balls are not given back.','ボールがパドルのどこに当たるかで跳ね返る角度が変わり、端に近いほど横向きになります。クリアするとボーナス（ステージ数 × 100 点）が入りますが、ボールは増えません。'],
  ['一共十二关，全部打完以后从第一关的砖形接着来。','There are twelve levels; after the last one the layouts start over.','ステージは 12 個で、最後まで終わると最初の配置に戻って続きます。'],
  ['操作：移动鼠标或按住 ← →（A / D）控制挡板，空格或点击发球，P 暂停；触屏拖动挡板，点一下发球。','Controls: move the mouse or hold ← → (A / D) to move the paddle, Space or click to launch, P to pause. On touch screens, drag the paddle and tap to launch.','操作：マウスを動かすか ← →（A / D）を押し続けてパドルを動かす、スペースかクリックで発射、P で一時停止。タッチではパドルをドラッグし、タップで発射。']
 ],
 icon:[
  '################',
  '#rrrr#rrrr#rrrr#',
  '#rrrr#rrrr#rrrr#',
  '################',
  '#yyyy#yyyy#.....',
  '#yyyy#yyyy#.....',
  '###########.....',
  '#gggg#..........',
  '#gggg#....##....',
  '######...#yy#...',
  '.........#yy#...',
  '..........##....',
  '................',
  '...##########...',
  '...#rbbbbbbr#...',
  '...##########...'],
 status(){
  const d=load()
  if(d.game)return t('进行中')+' · '+t('第 {n} 关 {s} 分',{n:d.game.level,s:d.game.score})
  return d.best?t('最佳 {n} 分',{n:d.best}):''
 },
 mount
})

RestAnytime.strings('breakout',{
 en:{
  '打砖块':'Brick Breaker','十二关，挡板接住小球':'12 levels. Keep the ball in play with your paddle',
  '小试身手':'Warm-up','小鱼':'Fish','金字塔':'Pyramid','棋盘':'Checkerboard','小猫':'Kitty','城墙':'Castle wall',
  '下午茶':'Afternoon tea','菱形':'Diamond','蘑菇':'Mushroom','回字':'Box in a box','爱心':'Heart','高楼':'Tower',
  '打砖块场地':'Brick Breaker field','鼠标或 ←→ 移动挡板':'Mouse or ←→ moves the paddle','空格或点击发球 · P 暂停':'Space or click to serve · P pauses',
  '第 {n} 关':'Level {n}','第 {n} 关 {s} 分':'Level {n} · {s} points','还剩 1 个球':'1 ball left','还剩 {n} 个球':'{n} balls left',
  '点一下发球':'Tap to serve','空格或点击发球':'Space or click to serve','按 P 或回车继续':'Press P or Enter to resume',
  '全部通关！':'All clear!','过关！':'Level clear!','奖励 {n} 分':'Bonus {n} points','接下来球更快':'The ball gets faster now','下一关':'Next level',
  '结束':'Game over','1 分':'1 point','{n} 分':'{n} points','最佳 {n} 分':'Best {n} points','新的最佳成绩！':'New best!'
 },
 ja:{
  '打砖块':'ブロック崩し','十二关，挡板接住小球':'全12ステージ。パドルで打ち返そう',
  '小试身手':'小手調べ','小鱼':'さかな','金字塔':'ピラミッド','棋盘':'市松模様','小猫':'ねこ','城墙':'城壁',
  '下午茶':'午後のお茶','菱形':'ひし形','蘑菇':'キノコ','回字':'回の字','爱心':'ハート','高楼':'ビル',
  '打砖块场地':'ブロック崩しのフィールド','鼠标或 ←→ 移动挡板':'マウスか ←→ でパドルを動かす','空格或点击发球 · P 暂停':'スペースかクリックで発射 · P 一時停止',
  '第 {n} 关':'ステージ {n}','第 {n} 关 {s} 分':'ステージ {n} · {s} 点','还剩 1 个球':'残りボール 1','还剩 {n} 个球':'残りボール {n}',
  '点一下发球':'タップで発射','空格或点击发球':'スペースかクリックで発射','按 P 或回车继续':'P か Enter で再開',
  '全部通关！':'オールクリア！','过关！':'クリア！','奖励 {n} 分':'ボーナス {n} 点','接下来球更快':'ここからボールが速くなります','下一关':'次のステージ',
  '结束':'ゲームオーバー','1 分':'1 点','{n} 分':'{n} 点','最佳 {n} 分':'ベスト {n} 点','新的最佳成绩！':'ベスト更新！'
 }
})
})()
