// 连连看：点两张一样的牌，能用不超过两个弯的线连起来（可以绕到外面）就消掉。规则和发牌在 link-gen.js。
;(()=>{
"use strict"
const LG=LinkGen
// [存档用的 id, 名字, 列, 行, 图案种数]
const SIZES=[['easy','简单',8,6,12],['mid','普通',10,8,20],['hard','困难',12,8,24]]
const CFG={}
for(const [k,name,w,h,kinds] of SIZES)CFG[k]={name,w,h,kinds}
const HINTS=3,SHUFFLES=2

// ---------- 牌面：24 个 12×12 的小像素画 ----------
// # 墨色 w 纸色 r 红 g 绿 b 蓝 y 黄 m 茶 d 褐 o 橙 p 粉 q 深粉 v 紫 l 黄绿 k 天蓝
const ICONS=[
 [ // 西瓜
  '............',
  '............',
  '############',
  '#rrrrrrrrrr#',
  '#rr#rrrr#rr#',
  '#wrrrr#rrrw#',
  '#gwrrrrrrwg#',
  '.#gwr#rrwg#.',
  '.#ggwwwwgg#.',
  '..##gggg##..',
  '....####....',
  '............'],
 [ // 草莓
  '............',
  '...#.##.#...',
  '..#g#gg#g#..',
  '.#rrggggrr#.',
  '#rrrrrrrrrr#',
  '#ryrrrryrrr#',
  '#rrrryrrrrr#',
  '.#ryrrrryr#.',
  '.#rrrryrrr#.',
  '..#rrrrrr#..',
  '...#ryrr#...',
  '....####....'],
 [ // 香蕉
  '..........#.',
  '.........#d#',
  '.........#y#',
  '........#yy#',
  '.......#yyy#',
  '......#yyyy#',
  '....##yywy#.',
  '..##yyywyy#.',
  '##yyyyyyy#..',
  '#dyyyyy##...',
  '.#######....',
  '............'],
 [ // 茄子
  '.........#..',
  '........#g#.',
  '......##ggg#',
  '.....#vggg#.',
  '....#vvvgv#.',
  '...#vwvvvv#.',
  '..#vwvvvvv#.',
  '.#vwvvvvv#..',
  '.#vvvvvvv#..',
  '.#vvvvvv#...',
  '..#vvvv#....',
  '...####.....'],
 [ // 梨
  '......#.....',
  '......#.##..',
  '....###gg#..',
  '....#ll##...',
  '...#llll#...',
  '...#wlll#...',
  '..#wllllll#.',
  '.#wllllllll#',
  '.#lllllllll#',
  '.#lllllllll#',
  '..#lllllll#.',
  '...#######..'],
 [ // 橙子
  '.....#.##...',
  '.....##gg#..',
  '...######...',
  '..#oooooo#..',
  '.#owoooooo#.',
  '#owoooooooo#',
  '#oooooooooo#',
  '#oooooooooo#',
  '#oooooooooo#',
  '.#oooooooo#.',
  '..#oooooo#..',
  '...######...'],
 [ // 冰淇淋
  '...######...',
  '..#pppppp#..',
  '.#pwpppppp#.',
  '.#pwppppqp#.',
  '############',
  '.#mmdmmdmm#.',
  '..#mdmmdm#..',
  '..#dmmdmm#..',
  '...#mmdm#...',
  '...#mdmm#...',
  '....#mm#....',
  '.....##.....'],
 [ // 甜甜圈
  '............',
  '............',
  '...######...',
  '.##pppypp##.',
  '#ppbppppgpp#',
  '#pppp##pppp#',
  '#pgp#..#pbp#',
  '#ddp#..#pdd#',
  '#dddd##dddd#',
  '.##dddddd##.',
  '...######...',
  '............'],
 [ // 小猫
  '............',
  '.##......##.',
  '.#o#....#o#.',
  '.#oo####oo#.',
  '.#oo#oo#oo#.',
  '.#oooooooo#.',
  '.#o#oooo#o#.',
  '.#oooqqooo#.',
  '.#oowwwwoo#.',
  '..#oooooo#..',
  '...######...',
  '............'],
 [ // 小狗
  '............',
  '..########..',
  '.##mmmmmm##.',
  '#d#mmmmmm#d#',
  '#d#m#mm#m#d#',
  '#d#mmmmmm#d#',
  '#d#mm##mm#d#',
  '.##mmrrmm##.',
  '...#mmmm#...',
  '....####....',
  '............',
  '............'],
 [ // 兔子
  '..##....##..',
  '.#pw#..#pw#.',
  '.#pw#..#pw#.',
  '.#pw#..#pw#.',
  '.#ww####ww#.',
  '#wwwwwwwwww#',
  '#ww#wwww#ww#',
  '#wwwwqqwwww#',
  '#wpwwwwwwpw#',
  '.#wwwwwwww#.',
  '..########..',
  '............'],
 [ // 小鸡
  '............',
  '.....#.#....',
  '...######...',
  '..#yyyyyy#..',
  '.#yyyyy#yy#.',
  '.#yyyyyyyyo#',
  '.#wyyyyyyo#.',
  '.#wwyyyyyy#.',
  '..#yyyyyy#..',
  '...######...',
  '....#..#....',
  '...##..##...'],
 [ // 小猪
  '............',
  '.###....###.',
  '.#pp####pp#.',
  '.#pppppppp#.',
  '#pp#pppp#pp#',
  '#pppppppppp#',
  '#ppp####ppp#',
  '#pp#q##q#pp#',
  '#ppp####ppp#',
  '.#pppppppp#.',
  '..########..',
  '............'],
 [ // 青蛙
  '............',
  '.###....###.',
  '#w#w#..#w#w#',
  '#www#gg#www#',
  '#gggggggggg#',
  '#gggggggggg#',
  '#g#gggggg#g#',
  '#gg######gg#',
  '.#gggggggg#.',
  '..########..',
  '............',
  '............'],
 [ // 企鹅
  '....####....',
  '..##bbbb##..',
  '.#bbbbbbbb#.',
  '.#bb#bb#bb#.',
  '.#bbbyybbb#.',
  '#bbwwwwwwbb#',
  '#bwwwwwwwwb#',
  '#bwwwwwwwwb#',
  '.#bwwwwwwb#.',
  '..#bwwwwb#..',
  '..########..',
  '..#oo##oo#..'],
 [ // 小鱼
  '............',
  '............',
  '...####.....',
  '.##rrrr##.##',
  '#r#rrrrrr#r#',
  '#rrrrrrrrrr#',
  '#rrrrrrrr#r#',
  '.##rrrr##.##',
  '...####.....',
  '............',
  '............',
  '............'],
 [ // 铃铛
  '....####....',
  '....#..#....',
  '...######...',
  '...#kkkk#...',
  '..#kwkkkk#..',
  '..#kwkkkk#..',
  '..#kkkkkk#..',
  '.#kkkkkkkk#.',
  '#kkkkkkkkkk#',
  '############',
  '.....##.....',
  '............'],
 [ // 气球
  '...######...',
  '..#rrrrrr#..',
  '.#rwrrrrrr#.',
  '.#rwrrrrrr#.',
  '.#rrrrrrrr#.',
  '.#rrrrrrrr#.',
  '..#rrrrrr#..',
  '...#rrrr#...',
  '....####....',
  '.....##.....',
  '......#.....',
  '.....#......'],
 [ // 礼物
  '..##....##..',
  '.#rr#..#rr#.',
  '..##r##r##..',
  '############',
  '#bbbbrrbbbb#',
  '############',
  '.#bbbrrbbb#.',
  '.#bbbrrbbb#.',
  '.#bbbrrbbb#.',
  '.#bbbrrbbb#.',
  '.##########.',
  '............'],
 [ // 铅笔
  '............',
  '........###.',
  '.......#ppp#',
  '......#ypp#.',
  '.....#yyy#..',
  '....#yyy#...',
  '...#yyy#....',
  '..#myy#.....',
  '.#mmm#......',
  '.#d#m#......',
  '.##.........',
  '............'],
 [ // 灯泡
  '...######...',
  '..#yyyyyy#..',
  '.#ywyyyyyy#.',
  '.#ywyyyyyy#.',
  '.#yyoyyoyy#.',
  '..#yyooyy#..',
  '...#yyyy#...',
  '...######...',
  '...#mmmm#...',
  '...######...',
  '...#mmmm#...',
  '....####....'],
 [ // 四叶草
  '............',
  '.###....###.',
  '#ggg#..#ggg#',
  '#gggg##gggg#',
  '.#gggggggg#.',
  '..##gggg##..',
  '.#gggggggg#.',
  '#gggg##gggg#',
  '#ggg#..#ggg#',
  '.###.#..###.',
  '....#.......',
  '...#........'],
 [ // 小船
  '.....#......',
  '.....##.....',
  '....##w#....',
  '...#w#ww#...',
  '..#ww#www#..',
  '.#www#wwww#.',
  '.#####r####.',
  '.....#......',
  '############',
  '.#dddddddd#.',
  '..#dddddd#..',
  '...######...'],
 [ // 菠萝
  '..#..##..#..',
  '..#g#gg#g#..',
  '...#gggg#...',
  '..########..',
  '.#yyoyyoyy#.',
  '#oyyoyyoyyo#',
  '#yoyyoyyoyy#',
  '#yyoyyoyyoy#',
  '#oyyoyyoyyo#',
  '.#yoyyoyyo#.',
  '..########..',
  '............']
]
const NAMES=['西瓜','草莓','香蕉','茄子','梨','橙子','冰淇淋','甜甜圈','小猫','小狗','兔子','小鸡','小猪','青蛙','企鹅','小鱼','铃铛','气球','礼物','铅笔','灯泡','四叶草','小船','菠萝']
// 颜色都在 link.css 里定义（深色模式下描边换成深色、白色部分换成浅色，图案看起来和浅色模式一样）
const PAL={'#':'--lk-ink',w:'--lk-w',r:'--red',g:'--green',b:'--blue',y:'--yellow',m:'--lk-m',d:'--mid',o:'--lk-o',p:'--lk-p',q:'--lk-q',v:'--lk-v',l:'--lk-l',k:'--lk-k'}
const rects=rows=>{
 let out=''
 rows.forEach((row,y)=>{
  for(let x=0;x<row.length;){
   const ch=row[x]
   let n=1
   while(row[x+n]===ch)n++
   if(PAL[ch])out+='<rect x="'+x+'" y="'+y+'" width="'+n+'" height="1" fill="var('+PAL[ch]+')"/>'
   x+=n
  }
 })
 return out
}
const DEFS=ICONS.map((rows,i)=>'<symbol id="lk-i'+(i+1)+'" viewBox="0 0 12 12">'+rects(rows)+'</symbol>').join('')

// ---------- 存档 ----------
const fmt=ms=>{
 const s=Math.floor(ms/1000)
 return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')
}
const enc=b=>b.map(t=>t?String.fromCharCode(96+t):'.').join('')
const dec=s=>[...s].map(c=>c==='.'?0:c.charCodeAt(0)-96)
const int=(v,lo,hi)=>Number.isInteger(v)&&v>=lo&&v<=hi
function validGame(g,cfg){
 if(!g||typeof g!=='object'||typeof g.b!=='string'||g.b.length!==cfg.w*cfg.h)return false
 if(!new RegExp('^[.a-'+String.fromCharCode(96+cfg.kinds)+']+$').test(g.b))return false
 // 每种图案剩下的张数都得是偶数
 const cnt={}
 for(const c of g.b)if(c!=='.')cnt[c]=(cnt[c]||0)+1
 if(Object.values(cnt).some(n=>n%2))return false
 return int(g.hints,0,HINTS)&&int(g.shuffles,0,SHUFFLES)&&typeof g.elapsed==='number'&&g.elapsed>=0&&isFinite(g.elapsed)
}
const load=()=>{
 const d=RestAnytime.store.get('link',null)
 return d&&typeof d==='object'&&!Array.isArray(d)?d:{}
}
// 主页卡片上的状态不在 mount 里，用自己的范围查译文
const t=(s,v)=>RestAnytime.t(s,v,'link')

function mount(root,api){
 const t=api.t
 const data=load()
 data.games=data.games&&typeof data.games==='object'?data.games:{}
 data.best=data.best&&typeof data.best==='object'?data.best:{}
 let size=CFG[data.size]?data.size:'easy'
 let cfg,game,board=[],w=0,h=0
 let sel=-1,hint=null,flip=false,cur=-1,kb=false,newBest=false
 let cells=[],shown=[],fading=new Map(),fadeTimers=new Set(),pathTimer=0,msgTimer=0
 let paused=document.hidden,lastTick=performance.now()
 let confirming=false,confirmTimer=0
 let C=40,GAP=4,M=14,ICON=24

 const el=document.createElement('div')
 el.className='game lk'
 el.innerHTML=
  '<svg class="lk-defs" width="0" height="0" aria-hidden="true"><defs>'+DEFS+'</defs></svg>'+
  '<div class="g-top lk-top"><div class="seg" role="tablist" aria-label="'+t('大小')+'">'+
   SIZES.map(([k,n])=>'<button role="tab" data-size="'+k+'">'+t(n)+'</button>').join('')+
  '</div><span class="g-num lk-clock" aria-label="'+t('用时')+'">00:00</span></div>'+
  '<div class="lk-wrap"><div class="lk-board" role="grid" aria-label="'+t('连连看')+'"></div><svg class="lk-path" aria-hidden="true"></svg>'+
   '<div class="g-over" hidden><div><strong>'+t('完成！')+'</strong><b class="lk-wintime"></b><p class="lk-winnote"></p><button class="btn primary lk-again">'+t('再来一局')+'</button></div></div></div>'+
  '<div class="lk-side">'+
   '<div class="lk-tools">'+
    '<button class="btn" data-act="hint" title="'+t('提示一对能连的（H）')+'">'+t('提示')+' <i></i></button>'+
    '<button class="btn" data-act="shuffle" title="'+t('把剩下的牌打乱')+'">'+t('洗牌')+' <i></i></button>'+
    '<button class="btn lk-new">'+t('新的一局')+'</button>'+
   '</div>'+
   '<p class="lk-msg"></p>'+
   '<p class="lk-best"></p>'+
   '<p class="lk-help">'+t('点两张一样的牌，连线最多拐两个弯')+'<br>'+t('方向键移动 · 空格选择 · H 提示')+'</p>'+
  '</div>'
 root.append(el)
 const q=s=>el.querySelector(s)
 const wrap=q('.lk-wrap'),boardEl=q('.lk-board'),pathEl=q('.lk-path'),overEl=q('.g-over')
 const clock=q('.lk-clock'),newBtn=q('.lk-new'),msgEl=q('.lk-msg')

 const left=()=>board.reduce((n,t)=>n+(t?1:0),0)
 function fresh(){
  return{b:enc(LG.deal(cfg.w,cfg.h,cfg.kinds)),elapsed:0,hints:HINTS,shuffles:SHUFFLES,started:false,done:false}
 }
 function save(){
  data.size=size
  game.b=enc(board)
  api.store.set('link',data)
 }
 function open(k){
  tick();clearFades()
  size=k;cfg=CFG[k];w=cfg.w;h=cfg.h
  if(!validGame(data.games[k],cfg))data.games[k]=fresh()
  game=data.games[k]
  board=dec(game.b)
  game.done=!board.some(Boolean)
  game.started=!!game.started
  // 存档里的盘面没有能连的了（比如上次正好卡住）：先洗一下
  if(!game.done&&!LG.anyMove(board,w,h))board=LG.reshuffle(board,w,h)
  sel=-1;hint=null;cur=-1;kb=false;newBest=false
  cancelConfirm();setMsg('')
  cells=[];fit()
  save();paint()
 }
 function build(){
  const cols=flip?h:w,rows=flip?w:h
  boardEl.replaceChildren()
  boardEl.style.gridTemplateColumns='repeat('+cols+',var(--c))'
  cells=new Array(w*h);shown=new Array(w*h).fill('')
  for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
   const i=flip?c*w+r:r*w+c,d=document.createElement('button')
   d.className='lk-t';d.dataset.i=i;d.tabIndex=-1
   boardEl.append(d);cells[i]=d
  }
 }

 // ----- 操作 -----
 function pick(i){
  if(i<0||game.done||!board[i])return
  if(!game.started){game.started=true;lastTick=performance.now()}
  if(sel<0||sel===i||board[sel]!==board[i]){
   sel=sel===i?-1:i
   api.sfx('tap');paint();return
  }
  const p=LG.path(board,w,h,sel,i)
  if(!p){sel=i;api.sfx('bad');paint();return}
  // 连上了：画线，两张牌稍后淡出
  const a=sel,tile=board[i]
  board[a]=board[i]=0
  sel=-1;hint=null
  fading.set(a,tile);fading.set(i,tile)
  drawPath(p)
  // 每一对各自淡出，连得再快也不会积在盘面上
  const ft=setTimeout(()=>{fadeTimers.delete(ft);fading.delete(a);fading.delete(i);paint()},280)
  fadeTimers.add(ft)
  api.sfx('note')
  if(!board.some(Boolean)){
   tick();game.done=true
   if(!data.best[size]||game.elapsed<data.best[size]){data.best[size]=game.elapsed;newBest=true}
   setTimeout(()=>api.sfx('win'),200)
  }else if(!LG.anyMove(board,w,h)){
   board=LG.reshuffle(board,w,h)
   setMsg(t('没有能连的了，已经自动洗牌'))
  }
  save();paint()
 }
 function clearFades(){
  for(const id of fadeTimers)clearTimeout(id)
  fadeTimers.clear()
  if(!fading.size)return
  fading.clear();pathEl.innerHTML='';paint()
 }
 function useHint(){
  if(game.done||game.hints<=0)return
  const m=LG.anyMove(board,w,h)
  if(!m)return
  game.hints--;hint=m;sel=-1
  if(!game.started){game.started=true;lastTick=performance.now()}
  api.sfx('note');save();paint()
 }
 function useShuffle(){
  if(game.done||game.shuffles<=0)return
  game.shuffles--
  board=LG.reshuffle(board,w,h);sel=-1;hint=null
  api.sfx('open');save();paint()
 }
 function newGame(){
  data.games[size]=null
  open(size);api.sfx('open')
 }
 function cancelConfirm(){
  clearTimeout(confirmTimer);confirming=false
  newBtn.textContent=t('新的一局');newBtn.classList.remove('warn')
 }
 function setMsg(text){
  clearTimeout(msgTimer)
  msgEl.textContent=text
  if(text)msgTimer=setTimeout(()=>{msgEl.textContent=''},4000)
 }

 // ----- 绘制 -----
 // 盘面坐标 (r,c) → 包着棋盘的那个框里的像素位置；-1 和 w/h 是外面一圈
 function point(r,c){
  const rows=flip?w:h,cols=flip?h:w
  let x=flip?r:c,y=flip?c:r
  const at=(v,n)=>v<0?Math.floor(M/2):v>=n?M+n*C+(n-1)*GAP+Math.ceil(M/2):M+v*(C+GAP)+(C>>1)
  return [at(x,cols),at(y,rows)]
 }
 function drawPath(p){
  const pts=p.map(([r,c])=>point(r,c))
  const seg=(th,col)=>{
   let out=''
   for(let k=1;k<pts.length;k++){
    const [x1,y1]=pts[k-1],[x2,y2]=pts[k]
    const x=Math.min(x1,x2)-th,y=Math.min(y1,y2)-th
    out+='<rect x="'+x+'" y="'+y+'" width="'+(Math.abs(x2-x1)+2*th)+'" height="'+(Math.abs(y2-y1)+2*th)+'" fill="var('+col+')"/>'
   }
   return out
  }
  pathEl.innerHTML=seg(4,'--ink')+seg(2,'--yellow')
  clearTimeout(pathTimer);pathTimer=setTimeout(()=>{pathEl.innerHTML=''},300)
 }
 function paint(){
  const hs=hint?new Set(hint):null
  for(let i=0;i<w*h;i++){
   const tile=board[i]||fading.get(i)||0
   const cls=!tile?'lk-t lk-gone':'lk-t'+(fading.has(i)?' lk-fade':'')+(i===sel?' lk-sel':'')+(hs&&hs.has(i)?' lk-hint':'')+(kb&&i===cur?' lk-cur':'')
   const key=tile+'|'+cls+'|'+ICON
   if(shown[i]===key)continue
   shown[i]=key
   const c=cells[i]
   c.className=cls
   c.innerHTML=tile?'<svg class="px" width="'+ICON+'" height="'+ICON+'" viewBox="0 0 12 12"><use href="#lk-i'+tile+'"/></svg>':''
   c.setAttribute('aria-label',t(tile?NAMES[tile-1]:'空'))
  }
  for(const b of el.querySelectorAll('.seg button'))b.setAttribute('aria-selected',String(b.dataset.size===size))
  const hb=q('[data-act=hint]'),sb=q('[data-act=shuffle]')
  hb.querySelector('i').textContent=game.hints;hb.disabled=game.done||!game.hints
  sb.querySelector('i').textContent=game.shuffles;sb.disabled=game.done||!game.shuffles
  overEl.hidden=!game.done
  if(game.done){
   q('.lk-wintime').textContent=fmt(game.elapsed)
   const best=data.best[size]
   q('.lk-winnote').textContent=t(cfg.name)+' · '+(newBest?t('新的最佳成绩！'):best?t('最佳 {time}',{time:fmt(best)}):'')
  }
  const best=data.best[size]
  q('.lk-best').textContent=best?t('最佳 {time}',{time:fmt(best)}):''
  clock.textContent=fmt(game.elapsed)
 }
 // 牌的边长按窗口算成整数像素；横放竖放都试一下，取牌更大的那种
 function fit(){
  const W=root.clientWidth,H=root.clientHeight
  if(!W||!H||!cfg)return
  const wide=W>=680&&H>=440
  const aw=wide?W-24-28-212:W-24,ah=wide?H-44-48:H-44-48-56
  const side=(cols,rows,gap)=>Math.floor(Math.min((aw-2*M-(cols-1)*gap)/cols,(ah-2*M-(rows-1)*gap)/rows))
  const best=gap=>{
   const a=side(w,h,gap),b=side(h,w,gap)
   return b>a?[b,true]:[a,false]
  }
  let [c,f]=best(4),gap=4
  if(c<36){[c,f]=best(2);gap=2}
  c=Math.max(22,Math.min(60,c))
  if(f!==flip||!cells.length){flip=f;build()}
  C=c;GAP=gap
  ICON=c>=58?48:c>=44?36:c>=28?24:12
  const cols=flip?h:w,rows=flip?w:h
  const bw=cols*c+(cols-1)*gap,bh=rows*c+(rows-1)*gap
  el.style.setProperty('--c',c+'px')
  el.style.setProperty('--gap',gap+'px')
  el.style.setProperty('--m',M+'px')
  el.style.setProperty('--ww',bw+2*M+'px')
  el.style.setProperty('--bw',bw+'px')
  // 窄屏上顶栏和按钮至少占满一行，免得分段按钮被挤得换行
  el.style.setProperty('--tw',(wide?bw:Math.max(bw,Math.min(W-24,372)))+'px')
  pathEl.setAttribute('width',bw+2*M);pathEl.setAttribute('height',bh+2*M)
  pathEl.setAttribute('viewBox','0 0 '+(bw+2*M)+' '+(bh+2*M))
  el.classList.toggle('wide',wide)
  shown.fill('')
  if(game)paint()
 }

 // ----- 计时：第一次点牌才开始，暂停时不走 -----
 function tick(){
  const now=performance.now()
  if(game&&!paused&&game.started&&!game.done){
   game.elapsed+=now-lastTick
   const s=fmt(game.elapsed)
   if(clock.textContent!==s)clock.textContent=s
  }
  lastTick=now
 }
 let beats=0
 const timer=setInterval(()=>{tick();if(++beats%20===0&&!paused&&game.started&&!game.done)save()},250)

 // ----- 事件 -----
 boardEl.addEventListener('click',e=>{
  const cell=e.target.closest('.lk-t')
  if(!cell)return
  if(kb){kb=false}
  pick(+cell.dataset.i)
 })
 q('.lk-tools').addEventListener('click',e=>{
  const b=e.target.closest('[data-act]')
  if(!b)return
  if(b.dataset.act==='hint')useHint();else useShuffle()
 })
 q('.seg').addEventListener('click',e=>{
  const b=e.target.closest('[data-size]')
  if(b&&b.dataset.size!==size){open(b.dataset.size);api.sfx('tap')}
 })
 newBtn.onclick=()=>{
  if(game.done||!game.started||confirming){newGame();return}
  confirming=true;newBtn.textContent=t('放弃这局？');newBtn.classList.add('warn')
  confirmTimer=setTimeout(cancelConfirm,3000)
 }
 q('.lk-again').onclick=newGame
 function onKey(e){
  if(e.metaKey||e.ctrlKey||e.altKey)return
  const k=e.key
  const onButton=!!(e.target&&e.target.closest&&e.target.closest('button:not(:disabled)'))
  if(k.startsWith('Arrow')){
   e.preventDefault()
   if(onButton&&el.contains(e.target))e.target.blur()
   if(!kb||cur<0){kb=true;if(cur<0)cur=(h>>1)*w+(w>>1)}
   else{
    // 棋盘可能转了方向显示：按屏幕上的方向走
    let r=cur/w|0,c=cur%w
    const dr=k==='ArrowUp'?-1:k==='ArrowDown'?1:0,dc=k==='ArrowLeft'?-1:k==='ArrowRight'?1:0
    r=Math.max(0,Math.min(h-1,r+(flip?dc:dr)));c=Math.max(0,Math.min(w-1,c+(flip?dr:dc)))
    cur=r*w+c
   }
   paint()
  }else if(k===' '||k==='Enter'){
   if(onButton)return
   e.preventDefault()
   if(game.done){if(k==='Enter')newGame();return}
   if(!kb||cur<0){kb=true;cur=(h>>1)*w+(w>>1);paint()}
   else pick(cur)
  }else if(k==='h'||k==='H')useHint()
 }
 document.addEventListener('keydown',onKey)
 window.addEventListener('resize',fit)

 open(size)
 return{
  pause(){tick();paused=true;save()},
  resume(){lastTick=performance.now();paused=false},
  unmount(){
   tick();save()
   clearInterval(timer);clearTimeout(confirmTimer);clearFades();clearTimeout(pathTimer);clearTimeout(msgTimer)
   document.removeEventListener('keydown',onKey)
   window.removeEventListener('resize',fit)
  }
 }
}

RestAnytime.register({
 id:'link',name:'连连看',desc:'两张一样的连起来',
 // 怎么玩：每条依次是中文、英文、日文
 rules:[
  ['点两张图案一样的牌，如果能用一条线连起来，它们就一起消掉。把牌全部消完就赢。','Click two tiles with the same picture. If a line can join them, both disappear. Clear every tile to win.','同じ絵の牌を 2 枚クリックし、線でつなげられれば 2 枚とも消えます。全部消せば勝ちです。'],
  ['连线只能横着或竖着走，最多拐两个弯，途中不能穿过别的牌；线可以从棋盘外面绕过去。','The line runs only horizontally and vertically, turns at most twice and cannot pass through other tiles. It may go around the outside of the board.','線は縦と横だけで、曲がれるのは 2 回まで。ほかの牌は通り抜けられませんが、盤の外側を回ることはできます。'],
  ['没有时间限制。实在没有能连的牌时，会自动把剩下的牌重新洗一遍。','There is no time limit. If no pair can be joined, the remaining tiles are shuffled automatically.','時間制限はありません。つなげられる組がなくなると、残りの牌が自動で混ぜ直されます。'],
  ['每局有 3 次「提示」（闪出一对能连的）和 2 次「洗牌」（把剩下的牌打乱）。','Each game gives you 3 hints (a joinable pair blinks) and 2 shuffles.','1 ゲームにつき「ヒント」（つなげられる組が点滅）は 3 回、「まぜる」は 2 回使えます。'],
  ['三种难度：简单 8×6，普通 10×8，困难 12×8。操作：点牌；方向键移动，空格选择，H 提示。','Three levels: Easy 8×6, Normal 10×8, Hard 12×8. Controls: click tiles. Arrow keys move, Space selects, H gives a hint.','難しさは 3 段階：初級 8×6、中級 10×8、上級 12×8。操作：牌をクリック。矢印キーで移動、スペースで選択、H でヒント。']
 ],
 icon:[
  '................',
  '.######..######.',
  '.#wwww#..#wwww#.',
  '.#wrrw#..#wbbw#.',
  '.#wrrw#..#wbbw#.',
  '.#wwww#..#wwww#.',
  '.###y##..######.',
  '....y...........',
  '....yyyyyyyy....',
  '...........y....',
  '.######..##y###.',
  '.#wwww#..#wwww#.',
  '.#wbbw#..#wrrw#.',
  '.#wbbw#..#wrrw#.',
  '.#wwww#..#wwww#.',
  '.######..######.'],
 status(){
  const d=load(),cfg=CFG[d.size],g=cfg&&d.games&&d.games[d.size]
  if(cfg&&validGame(g,cfg)&&g.started&&/[a-z]/.test(g.b))return t('进行中 · {size} {time}',{size:t(cfg.name),time:fmt(+g.elapsed||0)})
  const k=[d.size,...SIZES.map(s=>s[0])].find(k=>CFG[k]&&d.best&&d.best[k]>0)
  return k?t('最佳 · {size} {time}',{size:t(CFG[k].name),time:fmt(d.best[k])}):''
 },
 mount
})

// 译文：键是中文原文。日文的难度用「初級 / 中級 / 上級」，三个分段按钮才放得下；
// 手机上三个工具按钮挤在一行，日文的「洗牌」「新的一局」也用短的说法
RestAnytime.strings('link',{
 en:{
  '连连看':'Pair Link','两张一样的连起来':'Link matching pairs of tiles',
  '大小':'Size','洗牌':'Shuffle','放弃这局？':'Give up?',
  '提示一对能连的（H）':'Show a pair that can be linked (H)','把剩下的牌打乱':'Shuffle the remaining tiles',
  '点两张一样的牌，连线最多拐两个弯':'Tap two matching tiles. The link can turn at most twice.',
  '方向键移动 · 空格选择 · H 提示':'Arrows\u00a0move\u00a0· Space\u00a0selects\u00a0· H\u00a0for\u00a0a\u00a0hint',
  '没有能连的了，已经自动洗牌':'No pairs could be linked, so the tiles were shuffled',
  '新的最佳成绩！':'New best!','最佳 {time}':'Best {time}',
  '进行中 · {size} {time}':'In progress · {size} · {time}','最佳 · {size} {time}':'Best · {size} · {time}',
  '空':'Empty',
  '西瓜':'Watermelon','草莓':'Strawberry','香蕉':'Banana','茄子':'Eggplant','梨':'Pear','橙子':'Orange','冰淇淋':'Ice cream','甜甜圈':'Donut',
  '小猫':'Cat','小狗':'Dog','兔子':'Rabbit','小鸡':'Chick','小猪':'Pig','青蛙':'Frog','企鹅':'Penguin','小鱼':'Fish',
  '铃铛':'Bell','气球':'Balloon','礼物':'Gift','铅笔':'Pencil','灯泡':'Light bulb','四叶草':'Four-leaf clover','小船':'Sailboat','菠萝':'Pineapple'
 },
 ja:{
  '连连看':'二角取り','两张一样的连起来':'同じ牌を線でつないで消そう',
  '大小':'サイズ','简单':'初級','普通':'中級','困难':'上級','洗牌':'まぜる','新的一局':'配り直す','放弃这局？':'配り直す？',
  '提示一对能连的（H）':'つなげるペアを1組表示（H）','把剩下的牌打乱':'残りの牌をシャッフルします',
  '点两张一样的牌，连线最多拐两个弯':'同じ牌を2枚タップ。線は2回まで曲げられます',
  '方向键移动 · 空格选择 · H 提示':'矢印キーで移動\u00a0· スペースで選択\u00a0· H\u00a0でヒント',
  '没有能连的了，已经自动洗牌':'つなげるペアがないので、自動でシャッフルしました',
  '新的最佳成绩！':'ベスト更新！','最佳 {time}':'ベスト {time}',
  '进行中 · {size} {time}':'プレイ中 · {size} {time}','最佳 · {size} {time}':'ベスト · {size} {time}',
  '空':'空き',
  '西瓜':'スイカ','草莓':'イチゴ','香蕉':'バナナ','茄子':'ナス','梨':'洋ナシ','橙子':'オレンジ','冰淇淋':'アイスクリーム','甜甜圈':'ドーナツ',
  '小猫':'ネコ','小狗':'イヌ','兔子':'ウサギ','小鸡':'ヒヨコ','小猪':'ブタ','青蛙':'カエル','企鹅':'ペンギン','小鱼':'サカナ',
  '铃铛':'ベル','气球':'風船','礼物':'プレゼント','铅笔':'鉛筆','灯泡':'電球','四叶草':'四つ葉のクローバー','小船':'ヨット','菠萝':'パイナップル'
 }
})
})()
