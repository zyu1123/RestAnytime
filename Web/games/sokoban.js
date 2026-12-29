// 推箱子界面：小猫把鱼箱推到红点上。关卡和规则在 sokoban-gen.js。
;(()=>{
"use strict"
const SK=SokobanData,COUNT=SK.LEVELS.length,T=16

// ---------- 像素图块（16×16，每个字符一个像素） ----------
const PAL={'#':'var(--ink)',w:'var(--panel)',s:'var(--soft)',m:'var(--line)',d:'var(--mid)',r:'var(--red)',g:'var(--green)',y:'var(--yellow)',o:'var(--on-accent)'}
const rects=rows=>{
 let out=''
 rows.forEach((row,y)=>{
  for(let x=0;x<row.length;){
   const ch=row[x]
   let n=1
   while(row[x+n]===ch)n++
   if(PAL[ch])out+='<rect x="'+x+'" y="'+y+'" width="'+n+'" height="1" fill="'+PAL[ch]+'"/>'
   x+=n
  }
 })
 return out
}
const swap=(rows,from,to)=>rows.map(r=>r.split(from).join(to))
const CRATE=[
 '................',
 '.##############.',
 '.#yyyyyyyyyyyy#.',
 '.#y#yyyyyyyy#y#.',
 '.#yyyyyyyyyyyy#.',
 '.#yyy####yyy#y#.',
 '.#yy######y##y#.',
 '.#y##y#######y#.',
 '.#y##########y#.',
 '.#yy######y##y#.',
 '.#yyy####yyy#y#.',
 '.#yyyyyyyyyyyy#.',
 '.#y#yyyyyyyy#y#.',
 '.#yyyyyyyyyyyy#.',
 '.##############.',
 '................']
// 小猫：眼睛的位置随朝向挪一格
const CAT=[
 '................',
 '..#..........#..',
 '..##........##..',
 '..###......###..',
 '..############..',
 '.##############.',
 '.##############.',
 '.##############.',
 '.##############.',
 '.##############.',
 '.######rr######.',
 '..############..',
 '...##########...',
 '...###....###...',
 '................',
 '................']
const cat=(dx,dy)=>CAT.map((row,y)=>{
 if(y!==7+dy&&y!==8+dy)return row
 const r=[...row]
 for(const x of [4,5,10,11])r[x+dx]='w'
 return r.join('')
})
// 归位的箱子：绿底，鱼换成浅色
const DONE=swap(CRATE,'y','g').map((r,y)=>y<5||y>10?r:r.slice(0,3)+r.slice(3,13).split('#').join('o')+r.slice(13))
const ART={
 floor:[...Array(15).fill('wwwwwwwwwwwwwwws'),'ssssssssssssssss'],
 wall:[
  'dddddddddddddddd','mmmmmmmdmmmmmmmd','mmmmmmmdmmmmmmmd','mmmmmmmdmmmmmmmd',
  'mmmmmmmdmmmmmmmd','mmmmmmmdmmmmmmmd','mmmmmmmdmmmmmmmd','mmmmmmmdmmmmmmmd',
  'dddddddddddddddd','mmmdmmmmmmmdmmmm','mmmdmmmmmmmdmmmm','mmmdmmmmmmmdmmmm',
  'mmmdmmmmmmmdmmmm','mmmdmmmmmmmdmmmm','mmmdmmmmmmmdmmmm','mmmdmmmmmmmdmmmm'],
 goal:[
  '................','................','................','................','................',
  '.......rr.......','......rrrr......','.....rrrrrr.....','.....rrrrrr.....','......rrrr......','.......rr.......',
  '................','................','................','................','................'],
 box:CRATE,
 done:DONE,
 catd:cat(0,0),catu:cat(0,-1),catl:cat(-1,0),catr:cat(1,0)
}
const DEFS=Object.keys(ART).map(k=>'<g id="sk-'+k+'">'+rects(ART[k])+'</g>').join('')
const ARROW=['............','.......#....','......##....','.....###....','....####....','...#####....','...#####....','....####....','.....###....','......##....','.......#....','............']
const turn=rows=>rows.map((_,y)=>[...rows].map(r=>r[y]).join(''))
const ARROWS={l:ARROW,r:ARROW.map(r=>[...r].reverse().join('')),u:turn(ARROW),d:turn(ARROW).reverse()}
const KEYS={ArrowUp:'u',ArrowDown:'d',ArrowLeft:'l',ArrowRight:'r',w:'u',s:'d',a:'l',d:'r',W:'u',S:'d',A:'l',D:'r'}
const DIRNAME={u:'向上',d:'向下',l:'向左',r:'向右'},STEP={u:-1,d:1,l:-1,r:1}
const t=(s,v)=>RestAnytime.t(s,v,'sokoban')

// ---------- 存档：当前关、每关走到哪了（走法串）、每关最少步数 ----------
function load(){
 const raw=RestAnytime.store.get('sokoban',null),d=raw&&typeof raw==='object'?raw:{}
 const out={cur:0,hist:{},best:{}}
 if(Number.isInteger(d.cur)&&d.cur>=0&&d.cur<COUNT)out.cur=d.cur
 for(let n=0;n<COUNT;n++){
  if(d.hist&&typeof d.hist==='object'&&typeof d.hist[n]==='string'&&d.hist[n])out.hist[n]=d.hist[n]
  if(d.best&&typeof d.best==='object'&&Number.isInteger(d.best[n])&&d.best[n]>0)out.best[n]=d.best[n]
 }
 return out
}

function mount(root,api){
 const t=api.t
 const data=load()
 let s=null,won=false,wasWon=false,newBest=false,scale=2
 const stash={} // 「重来」之前的走法，紧接着按撤销可以找回

 const el=document.createElement('div')
 el.className='game sk'
 const dirBtn=d=>'<button class="btn" data-d="'+d+'" aria-label="'+t(DIRNAME[d])+'">'+api.icon(ARROWS[d],24)+'</button>'
 el.innerHTML=
  '<svg class="sk-defs" width="0" height="0" aria-hidden="true"><defs>'+DEFS+'</defs></svg>'+
  '<div class="g-top sk-top">'+
   '<div class="sk-nav"><button class="btn icon-btn" data-act="prev" aria-label="'+t('上一关')+'" title="'+t('上一关')+'">'+api.icon(ARROWS.l,24)+'</button>'+
    '<span class="g-num sk-name"></span>'+
    '<button class="btn icon-btn" data-act="next" aria-label="'+t('下一关')+'" title="'+t('下一关')+'">'+api.icon(ARROWS.r,24)+'</button></div>'+
   '<div class="sk-stat"><span class="g-label sk-best"></span><span class="g-label">'+t('步数')+'</span><span class="g-num sk-moves">0</span></div>'+
  '</div>'+
  '<div class="sk-stage"><svg class="px sk-board" xmlns="http://www.w3.org/2000/svg" role="img"><g></g><g></g></svg>'+
   '<div class="g-over" hidden><div><strong></strong><b></b><p></p><button class="btn primary" data-act="go"></button></div></div></div>'+
  '<div class="sk-side">'+
   '<div class="sk-ctl"><div class="sk-tools">'+
    '<button class="btn big" data-act="undo" title="'+t('撤销（Z）')+'">'+t('撤销')+'</button>'+
    '<button class="btn big" data-act="restart" title="'+t('重来（R）')+'">'+t('重来')+'</button></div>'+
    '<div class="sk-dpad">'+['u','l','d','r'].map(dirBtn).join('')+'</div></div>'+
   '<div class="sk-levels" role="group" aria-label="'+t('选关')+'">'+SK.LEVELS.map((_,n)=>'<button class="sk-lv" data-n="'+n+'">'+(n+1)+'</button>').join('')+'</div>'+
   '<p class="sk-help">'+t('方向键或 WASD 移动')+'<br>'+t('Z 撤销 · R 重来')+'</p>'+
  '</div>'
 root.append(el)
 const q=x=>el.querySelector(x)
 const stage=q('.sk-stage'),board=q('.sk-board'),over=q('.g-over')
 const [fixed,moving]=board.querySelectorAll('g')
 const lvBtns=[...el.querySelectorAll('.sk-lv')]
 const use=(id,i)=>'<use href="#sk-'+id+'" x="'+(i%s.w)*T+'" y="'+(i/s.w|0)*T+'"/>'

 function save(){
  data.cur=s.n
  if(s.hist&&!won)data.hist[s.n]=s.hist;else delete data.hist[s.n]
  api.store.set('sokoban',data)
 }
 function open(n){
  s=SK.replay(n,data.hist[n]||'')
  if(!s||SK.solved(s))s=SK.open(n)
  won=false;newBest=false
  // 不动的部分只画一次：地板、目标、墙（墙和别的东西相邻的边描一条线）
  const {w,h,wall,floor,goal}=s
  let out=''
  for(let i=0;i<w*h;i++){
   if(floor[i])out+=use('floor',i)+(goal[i]?use('goal',i):'')
   if(!wall[i])continue
   out+=use('wall',i)
   const x=i%w*T,y=(i/w|0)*T,edge=(c,dx,dy)=>c&&wall[i+dx+dy*w]?'':1
   const line=(a,b,c,d)=>'<rect x="'+a+'" y="'+b+'" width="'+c+'" height="'+d+'" fill="var(--ink)"/>'
   if(edge(i>=w,0,-1))out+=line(x,y,T,1)
   if(edge(i<w*h-w,0,1))out+=line(x,y+T-1,T,1)
   if(edge(i%w>0,-1,0))out+=line(x,y,1,T)
   if(edge(i%w<w-1,1,0))out+=line(x+T-1,y,1,T)
  }
  fixed.innerHTML=out
  board.setAttribute('viewBox','0 0 '+w*T+' '+h*T)
  board.setAttribute('aria-label',t('第 {n} 关',{n:n+1}))
  save();place();paint()
 }

 // ----- 操作 -----
 function move(d){
  if(won)return
  const before=s.hist.length,r=SK.step(s,d)
  if(r===2){
   if(SK.solved(s)){
    won=true
    const n=s.hist.length
    if(!data.best[s.n]||n<data.best[s.n]){newBest=!!data.best[s.n];data.best[s.n]=n}
    api.sfx('win')
   }else api.sfx(s.goal[s.player+STEP[d]*(d==='u'||d==='d'?s.w:1)]?'note':'tap') // 箱子刚好落在目标上时换个音
  }
  if(s.hist.length!==before)delete stash[s.n]
  save();paint()
 }
 function undo(){
  if(!s.hist&&stash[s.n]){
   const back=SK.replay(s.n,stash[s.n])
   delete stash[s.n]
   if(back){s=back;api.sfx('erase');save();paint()}
   return
  }
  if(!SK.undo(s))return
  won=false;newBest=false
  api.sfx('erase');save();paint()
 }
 function restart(){
  if(!s.hist)return
  if(!won)stash[s.n]=s.hist
  s=SK.open(s.n);won=false;newBest=false
  api.sfx('erase');save();paint()
 }
 function go(n){
  if(n<0||n>=COUNT||n===s.n)return
  open(n);api.sfx('open')
 }
 const nextOpen=()=>{
  for(let k=1;k<=COUNT;k++){const n=(s.n+k)%COUNT;if(!data.best[n])return n}
  return -1
 }

 // ----- 绘制 -----
 function paint(){
  let out=''
  for(let i=0;i<s.box.length;i++)if(s.box[i])out+=use(s.goal[i]?'done':'box',i)
  moving.innerHTML=out+use('cat'+s.face,s.player)
  q('.sk-name').textContent=t('第 {n} 关',{n:s.n+1})
  q('.sk-moves').textContent=s.hist.length
  q('.sk-best').textContent=data.best[s.n]?t('最佳 {t}',{t:data.best[s.n]}):''
  q('[data-act=prev]').disabled=s.n===0
  q('[data-act=next]').disabled=s.n===COUNT-1
  q('[data-act=undo]').disabled=!s.hist&&!stash[s.n]
  q('[data-act=restart]').disabled=!s.hist
  lvBtns.forEach((b,n)=>{
   b.className='sk-lv'+(data.best[n]?' done':'')+(n===s.n?' cur':'')
   b.setAttribute('aria-label',data.best[n]?t('第 {n} 关，已过关',{n:n+1}):t('第 {n} 关',{n:n+1}))
   if(n===s.n)b.setAttribute('aria-current','true');else b.removeAttribute('aria-current')
  })
  over.hidden=!won
  if(won){
   const left=nextOpen(),all=left<0
   const moves=n=>n===1?t('1 步'):t('{n} 步',{n})
   over.querySelector('strong').textContent=all?t('全部通关！'):t('过关！')
   over.querySelector('b').textContent=moves(s.hist.length)
   over.querySelector('p').textContent=newBest?t('新的最佳成绩！'):data.best[s.n]<s.hist.length?t('最佳 {t}',{t:moves(data.best[s.n])}):''
   over.querySelector('button').textContent=all?t('再玩这关'):s.n<COUNT-1?t('下一关'):t('去第 {n} 关',{n:left+1})
  }
  // 刚过关时把焦点放到面板按钮上，回车就能去下一关
  if(won&&!wasWon)over.querySelector('button').focus({preventScroll:true})
  wasWon=won
 }
 // 棋盘按整数倍放大，摆在舞台正中（舞台大小固定，换关时旁边的按钮不会跳）
 let stageW=0,stageH=0
 function place(){
  if(!s||!stageW)return
  scale=Math.max(1,Math.min(4,Math.floor(stageW/(s.w*T)),Math.floor(stageH/(s.h*T))))
  const w=s.w*T*scale,h=s.h*T*scale
  board.setAttribute('width',w);board.setAttribute('height',h)
  board.style.left=Math.floor((stageW-w)/2)+'px'
  board.style.top=Math.floor((stageH-h)/2)+'px'
 }
 function fit(){
  const W=root.clientWidth,H=root.clientHeight
  if(!W||!H)return
  const wide=W>=680&&H>=400
  const availW=wide?W-24-28-212:W-24,availH=wide?H-44-48:H-44-48-112-84
  const S=Math.max(1,Math.min(3,Math.floor(availW/(SK.MAXW*T)),Math.floor(availH/((SK.MAXH+1)*T))))
  stageW=wide?SK.MAXW*T*S:Math.max(SK.MAXW*T,availW-availW%2)
  stageH=(SK.MAXH+1)*T*S
  el.style.setProperty('--w',stageW+'px')
  el.style.setProperty('--h',stageH+'px')
  el.style.setProperty('--lv',Math.floor((stageW-36)/10)+'px')
  el.classList.toggle('wide',wide)
  place()
 }

 // ----- 事件 -----
 el.addEventListener('click',e=>{
  const lv=e.target.closest('.sk-lv')
  if(lv){go(+lv.dataset.n);return}
  const b=e.target.closest('[data-act]')
  if(b){
   const act=b.dataset.act
   if(act==='undo')undo()
   else if(act==='restart')restart()
   else if(act==='prev')go(s.n-1)
   else if(act==='next')go(s.n+1)
   else if(act==='go')advance()
   return
  }
  // 方向键用键盘（回车/空格）触发时没有指针事件，在这里走一步
  const d=e.target.closest('[data-d]')
  if(d&&!e.detail)move(d.dataset.d)
 })
 function advance(){
  const left=nextOpen()
  if(left<0)restart()
  else go(s.n<COUNT-1?s.n+1:left)
 }
 // 屏幕方向键：按下立刻走，按住连续走
 let hold=0
 const release=()=>{clearTimeout(hold);hold=0}
 q('.sk-dpad').addEventListener('pointerdown',e=>{
  const b=e.target.closest('[data-d]')
  if(!b)return
  e.preventDefault();release()
  const d=b.dataset.d,again=()=>{move(d);hold=setTimeout(again,130)}
  move(d);hold=setTimeout(again,360)
 })
 for(const t of ['pointerup','pointercancel','pointerleave'])q('.sk-dpad').addEventListener(t,release)
 // 在棋盘上滑动：每滑过一小段走一步
 let drag=null
 stage.addEventListener('pointerdown',e=>{
  if(e.target.closest('button'))return
  drag={id:e.pointerId,x:e.clientX,y:e.clientY}
 })
 stage.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.id)return
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y,need=Math.max(24,T*scale*.75)
  if(Math.max(Math.abs(dx),Math.abs(dy))<need)return
  move(Math.abs(dx)>Math.abs(dy)?(dx>0?'r':'l'):(dy>0?'d':'u'))
  drag.x=e.clientX;drag.y=e.clientY
 })
 const drop=()=>{drag=null}
 stage.addEventListener('pointerup',drop)
 stage.addEventListener('pointercancel',drop)
 stage.addEventListener('pointerleave',drop)
 function onKey(e){
  const k=e.key
  if(e.metaKey||e.ctrlKey){
   if(k==='z'||k==='Z'){e.preventDefault();undo()}
   return
  }
  if(e.altKey)return
  if(KEYS[k]){
   if(k.startsWith('Arrow'))e.preventDefault()
   move(KEYS[k])
  }
  else if(k==='z'||k==='Z'||k==='Backspace'){e.preventDefault();undo()}
  else if((k==='r'||k==='R')&&!e.repeat)restart()
  else if(k==='Enter'&&won&&!e.repeat&&(!(e.target instanceof HTMLButtonElement)||over.contains(e.target))){e.preventDefault();advance()}
 }
 document.addEventListener('keydown',onKey)
 window.addEventListener('resize',fit)

 fit();open(data.cur)
 return{
  pause(){release();drop()},
  resume(){},
  unmount(){
   release()
   document.removeEventListener('keydown',onKey)
   window.removeEventListener('resize',fit)
  }
 }
}

RestAnytime.register({
 id:'sokoban',name:'推箱子',desc:'二十关，帮小猫把鱼箱归位',
 // 怎么玩：每条依次是中文、英文、日文
 rules:[
  ['帮小猫把所有的鱼箱都推到红点上就过关。','Help the cat push every fish crate onto a red dot to clear the level.','ネコを動かして、魚の箱をすべて赤い点の上に押せばクリアです。'],
  ['小猫一次走一格，朝箱子走就会把它往前推。只能推不能拉，一次只能推一个；箱子后面是墙或另一个箱子时推不动。',"The cat moves one square at a time and pushes a crate by walking into it. It can only push, never pull, and only one crate at a time; a crate with a wall or another crate behind it won't move.",'ネコは 1 マスずつ動き、箱に向かって進むと箱を押します。押すだけで引けず、一度に押せるのは 1 つ。箱の向こうが壁や別の箱だと動きません。'],
  ['箱子推进死角就再也推不出来了，这时用撤销或重来。步数越少成绩越好。',"A crate stuck in a corner can't be moved again — use Undo or Restart. Fewer steps is a better score.",'角にはまった箱はもう動かせません。そのときは元に戻すかやり直しを。歩数が少ないほど好成績です。'],
  ['一共二十关，可以随便选关。','There are twenty levels and you can play them in any order.','ステージは 20 個で、好きな順に遊べます。'],
  ['操作：方向键或 WASD 移动，Z 撤销，R 重来；触屏可以滑动，或者点屏幕上的方向键。','Controls: arrow keys or WASD to move, Z to undo, R to restart. On touch screens, swipe or use the on-screen arrows.','操作：矢印キーか WASD で移動、Z で元に戻す、R でやり直し。タッチではスワイプか画面の矢印ボタン。']
 ],
 icon:CRATE,
 status(){
  const d=load(),done=Object.keys(d.best).length
  if(d.hist[d.cur])return t('进行中')+' · '+t('第 {n} 关',{n:d.cur+1})
  return done?t('已过 {d} / {c} 关',{d:done,c:COUNT}):''
 },
 mount
})

RestAnytime.strings('sokoban',{
 en:{
  '推箱子':'Box Pusher','二十关，帮小猫把鱼箱归位':'20 levels. Help the cat push the fish crates into place',
  '向上':'Up','向下':'Down','向左':'Left','向右':'Right','上一关':'Previous level','下一关':'Next level',
  '撤销（Z）':'Undo (Z)','重来（R）':'Restart (R)','选关':'Levels','方向键或 WASD 移动':'Arrow keys or WASD move','Z 撤销 · R 重来':'Z undo · R restart',
  '第 {n} 关':'Level {n}','第 {n} 关，已过关':'Level {n}, cleared','最佳 {t}':'Best {t}',
  '全部通关！':'All clear!','过关！':'Level clear!','1 步':'1 move','{n} 步':'{n} moves','新的最佳成绩！':'New best!',
  '再玩这关':'Replay level','去第 {n} 关':'Go to level {n}','已过 {d} / {c} 关':'{d} / {c} levels cleared'
 },
 ja:{
  '推箱子':'箱押し','二十关，帮小猫把鱼箱归位':'全20ステージ。ねこを手伝って魚の箱を運ぼう',
  '向上':'上へ','向下':'下へ','向左':'左へ','向右':'右へ','上一关':'前のステージ','下一关':'次のステージ',
  '撤销（Z）':'元に戻す（Z）','重来（R）':'やり直し（R）','选关':'ステージ選択','方向键或 WASD 移动':'矢印キーか WASD で移動','Z 撤销 · R 重来':'Z 元に戻す · R やり直し',
  '第 {n} 关':'ステージ {n}','第 {n} 关，已过关':'ステージ {n}、クリア済み','最佳 {t}':'ベスト {t}',
  '全部通关！':'オールクリア！','过关！':'クリア！','1 步':'1 手','{n} 步':'{n} 手','新的最佳成绩！':'ベスト更新！',
  '再玩这关':'もう一度遊ぶ','去第 {n} 关':'ステージ {n} へ','已过 {d} / {c} 关':'{d} / {c} ステージクリア'
 }
})
})()
