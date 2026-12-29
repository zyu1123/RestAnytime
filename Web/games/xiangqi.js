// 中国象棋界面：两人同屏，或者和电脑下。规则、记谱和电脑棋手在 xiangqi-gen.js。
;(()=>{
"use strict"
const X=XiangqiGen
const MODES=[['ai','对电脑'],['pvp','双人']]
const LEVELS=[['easy','简单'],['normal','普通']]
const LNAME=Object.fromEntries(LEVELS)
const SIDES=[[0,'执红'],[1,'执黑']]
const FILES=['九八七六五四三二一','123456789']
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{}
const cnt=v=>Number.isInteger(v)&&v>0?v:0
const t=(s,v)=>RestAnytime.t(s,v,'xiangqi')
// 棋子和河界照实物刻繁体字，红黑两边用字不同，哪种语言都一样
const PIECES=['帥仕相傌俥炮兵','將士象馬車砲卒']
// 棋谱是给人读的，跟着界面语言走：中文「炮二平五、马8进7」；日文换成日本的字形「砲二平五、馬8進7」；
// 英文用 WXF 记法（C2=5、H8+7，见 xiangqi-gen.js），棋盘边上的路数也改成阿拉伯数字
const JA={'帅':'帥','马':'馬','车':'車','炮':'砲','进':'進','后':'後'}
const jaText=s=>s.replace(/[帅马车炮进后]/g,ch=>JA[ch])
const noteFn=lang=>lang==='en'?X.wxf:lang==='ja'?(pos,mv)=>jaText(X.notation(pos,mv)):X.notation

// ---------- 像素棋子：d 个像素的圆片 + 内圈，右下多一格硬投影 ----------
// '#' 墨线 'f' 棋面（随选中 / 被将军变色）'i' 内圈（红 / 墨）'s' 投影
const FILL={'#':'var(--ink)',f:'var(--xq-face)',i:'currentColor',s:'var(--line)'}
let CHIP=''
function discRows(d,ring){
 const r=d/2
 const inC=(x,y,rad)=>x>=0&&y>=0&&x<d&&y<d&&(x+.5-r)**2+(y+.5-r)**2<=rad*rad
 const rim=(x,y,rad)=>inC(x,y,rad)&&!(inC(x-1,y,rad)&&inC(x+1,y,rad)&&inC(x,y-1,rad)&&inC(x,y+1,rad))
 const rows=[]
 for(let y=0;y<=d;y++){
  let row=''
  for(let x=0;x<=d;x++){
   if(inC(x,y,r))row+=rim(x,y,r)?'#':ring&&rim(x,y,r-ring)?'i':'f'
   else row+=inC(x-1,y-1,r)?'s':'.'
  }
  rows.push(row)
 }
 return rows
}

// ---------- 存档 ----------
function load(){
 const d=obj(RestAnytime.store.get('xiangqi',null)),t=obj(d.tally)
 const game=g=>{
  g=obj(g)
  return{moves:Array.isArray(g.moves)?g.moves.filter(m=>typeof m==='string').slice(0,3000):[],counted:g.counted===true,side:g.side===1?1:0}
 }
 const tp=obj(t.pvp),tally={pvp:{r:cnt(tp.r),b:cnt(tp.b),d:cnt(tp.d)}}
 for(const [k] of LEVELS){const x=obj(t[k]);tally[k]={w:cnt(x.w),l:cnt(x.l),d:cnt(x.d)}}
 return{mode:d.mode==='pvp'?'pvp':'ai',level:LNAME[d.level]?d.level:'normal',side:d.side===1?1:0,pvp:game(d.pvp),ai:game(d.ai),tally}
}
// 棋谱逐手重放：不合法的着法和分出胜负以后的着法都丢掉
function replay(g,note=X.notation){
 const pos=new X.Pos(),notes=[],ok=[]
 let res=null
 for(const s of g.moves){
  const mv=X.parseIccs(s)
  if(res||!mv||!pos.isLegal(mv))break
  notes.push(note(pos,mv));pos.make(mv);ok.push(s)
  res=X.result(pos)
 }
 g.moves=ok
 return{pos,notes,res,legal:res?[]:pos.legalMoves()}
}
const isStarted=(mode,g)=>g.moves.length>(mode==='ai'&&g.side===1?1:0)

function mount(root,api){
 const t=api.t
 const data=load()
 const lang=api.lang,PCS=PIECES,note=noteFn(lang)
 const files=lang==='en'?['987654321','123456789']:FILES
 CHIP=CHIP||api.icon(discRows(12,0),26,FILL)
 let G=null,sel=-1,targets=[],drag=null,cursor=-1,kbd=false
 let paused=document.hidden,aiTimer=0,showTimer=0,flashTimer=0,panel=false
 let confirming=false,confirmTimer=0
 let s=40,m=20,px=2,dU=18,fs=24,ring=0,flipped=false,shownMoves=-1
 const discs={}

 const el=document.createElement('div')
 el.className='game xq'
 const seg=(cls,label,items,attr)=>'<div class="seg '+cls+'" role="tablist" aria-label="'+t(label)+'">'+items.map(([k,n])=>'<button role="tab" data-'+attr+'="'+k+'">'+t(n)+'</button>').join('')+'</div>'
 el.innerHTML=
  '<div class="xq-boardwrap">'+
   '<div class="xq-files" aria-hidden="true"></div>'+
   '<div class="xq-board" aria-label="'+t('象棋棋盘')+'">'+
    '<svg class="px xq-lines" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"></svg>'+
    '<span class="xq-river" aria-hidden="true">楚河</span><span class="xq-river" aria-hidden="true">漢界</span>'+
    '<svg class="px xq-marks" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"></svg>'+
    '<div class="xq-pcs"></div>'+
    '<div class="xq-flash" hidden><span></span></div>'+
   '</div>'+
   '<div class="xq-files" aria-hidden="true"></div>'+
   '<div class="g-over" hidden><div><strong></strong><b></b><p></p><div class="xq-overbtns"><button class="btn primary" data-act="again">'+t('再来一局')+'</button><button class="btn" data-act="peek">'+t('看看棋盘')+'</button></div></div></div>'+
  '</div>'+
  '<div class="xq-side">'+
   seg('xq-mode','模式',MODES,'mode')+
   '<div class="xq-opts">'+seg('xq-sides','先后手',SIDES,'side')+seg('xq-levels','难度',LEVELS,'level')+'</div>'+
   '<div class="xq-status"><span class="xq-chip"></span><span class="g-num xq-turn"></span><span class="xq-check"></span></div>'+
   '<div class="xq-tools"><button class="btn big" data-act="undo" title="'+t('悔棋（Z）')+'">'+t('悔棋')+'</button><button class="btn big" data-act="new">'+t('新的一局')+'</button></div>'+
   '<div class="xq-moves" aria-label="'+t('棋谱')+'"></div>'+
   '<p class="xq-tally"></p>'+
   '<p class="xq-help">'+t('点棋子再点落点，也可以拖')+'<br>'+t('方向键 + 回车走棋 · Z 悔棋')+'</p>'+
  '</div>'
 root.append(el)
 const q=s=>el.querySelector(s)
 const board=q('.xq-board'),lines=q('.xq-lines'),marks=q('.xq-marks'),pcs=q('.xq-pcs')
 const flashEl=q('.xq-flash'),overEl=q('.g-over'),newBtn=q('[data-act=new]'),movesEl=q('.xq-moves')
 const [filesTop,filesBot]=el.querySelectorAll('.xq-files'),rivers=el.querySelectorAll('.xq-river')

 const game=()=>data[data.mode]
 const humanSide=()=>data.mode==='ai'?game().side:-1
 const human=()=>data.mode==='pvp'||G.pos.sd===game().side
 const canMove=()=>!G.res&&human()
 const started=()=>isStarted(data.mode,game())
 function save(){api.store.set('xiangqi',data)}
 function open(){
  clearTimeout(aiTimer);clearTimeout(showTimer);aiTimer=0
  G=replay(game(),note)
  sel=-1;targets=[];drag=null;panel=false
  if(G.res){
   if(!game().counted)finish(true)
   panel=true
  }
  flipped=humanSide()===1
  hideFlash();cancelConfirm();save();fit();wake()
 }

 // ----- 走棋 -----
 function select(sq){
  sel=sq;targets=sq<0?[]:G.legal.filter(mv=>(mv&255)===sq)
 }
 function play(mv){
  const text=note(G.pos,mv),cap=G.pos.b[mv>>8]
  if(!G.pos.make(mv))return
  G.notes.push(text);game().moves.push(X.iccs(mv))
  select(-1)
  G.res=X.result(G.pos);G.legal=G.res?[]:G.pos.legalMoves()
  if(G.pos.inCheck()){flash(t(G.res&&G.res.winner>=0?'绝杀':'将军'));api.sfx('open')}
  else api.sfx(cap?'note':'tap')
  finish(false);save();paint();wake()
 }
 function finish(quiet){
  const g=game()
  if(!G.res||g.counted)return
  const w=G.res.winner
  if(data.mode==='pvp'){const t=data.tally.pvp;if(w<0)t.d++;else if(w===0)t.r++;else t.b++}
  else{const t=data.tally[data.level];if(w<0)t.d++;else if(w===g.side)t.w++;else t.l++}
  g.counted=true
  if(quiet)return
  api.sfx(w<0?'note':data.mode==='pvp'||w===g.side?'win':'bad')
  // 先让人看清最后一步，再弹出结果
  panel=false
  clearTimeout(showTimer);showTimer=setTimeout(()=>{panel=true;paint()},1100)
 }
 // 轮到电脑：稍等一下让界面先画出来，再在主线程上想（普通约 0.6 秒，简单约 0.15 秒）
 function wake(){
  clearTimeout(aiTimer);aiTimer=0
  if(data.mode!=='ai'||G.res||human()||paused)return
  aiTimer=setTimeout(()=>{
   aiTimer=0
   if(paused||G.res||human())return
   const mv=X.think(G.pos,data.level)
   if(G.legal.includes(mv))play(mv)
  },260)
 }
 function undo(){
  if(G.res||!started())return
  clearTimeout(aiTimer);aiTimer=0
  const g=game(),min=data.mode==='ai'&&g.side===1?1:0
  let k=data.mode==='ai'&&human()?2:1
  while(k-->0&&g.moves.length>min){G.pos.unmake();G.notes.pop();g.moves.pop()}
  G.res=null;G.legal=G.pos.legalMoves();select(-1)
  hideFlash();api.sfx('erase');save();paint();wake()
 }
 function newGame(){
  const g=game()
  g.moves=[];g.counted=false
  if(data.mode==='ai')g.side=data.side
  api.sfx('open');open()
 }
 function cancelConfirm(){
  clearTimeout(confirmTimer);confirming=false
  newBtn.textContent=t('新的一局');newBtn.classList.remove('warn')
 }
 function flash(text){
  clearTimeout(flashTimer)
  flashEl.firstChild.textContent=text
  flashEl.hidden=true;void flashEl.offsetWidth;flashEl.hidden=false
  flashTimer=setTimeout(hideFlash,1300)
 }
 function hideFlash(){clearTimeout(flashTimer);flashEl.hidden=true}

 // ----- 坐标：屏幕上的行列 ↔ 棋盘格；执黑时棋盘倒过来 -----
 const toSq=(r,c)=>flipped?X.sqOf(9-r,8-c):X.sqOf(r,c)
 const dispR=sq=>flipped?9-X.rowOf(sq):X.rowOf(sq)
 const dispC=sq=>flipped?8-X.colOf(sq):X.colOf(sq)
 const px0=sq=>m+dispC(sq)*s,py0=sq=>m+dispR(sq)*s

 // ----- 绘制 -----
 function disc(){
  // 颜色都走 CSS 变量（红黑、选中、被将军），同一尺寸只生成一次
  const key=dU+'.'+px+'.'+ring
  if(!discs[key])discs[key]=api.icon(discRows(dU,ring),(dU+1)*px,FILL)
  return discs[key]
 }
 const rect=(x,y,w,h)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'"/>'
 // 四个角的直角框
 function corners(x,y,h,a,t=2){
  return rect(x-h,y-h,a,t)+rect(x-h,y-h,t,a)+rect(x+h-a,y-h,a,t)+rect(x+h-t,y-h,t,a)+
   rect(x-h,y+h-t,a,t)+rect(x-h,y+h-a,t,a)+rect(x+h-a,y+h-t,a,t)+rect(x+h-t,y+h-a,t,a)
 }
 function paint(){
  const pos=G.pos,b=pos.b,D=dU*px,half=D/2
  const kingChk=pos.inCheck()&&!(G.res&&G.res.reason!=='绝杀')?pos.kings[pos.sd]:-1
  // 棋子
  let h=''
  for(let r=0;r<10;r++)for(let c=0;c<9;c++){
   const sq=X.sqOf(r,c),pc=b[sq]
   if(!pc)continue
   const side=pc>>4,st=sq===sel?'sel':sq===kingChk?'chk':''
   const own=canMove()&&side===pos.sd
   h+='<div class="xq-pc '+(side?'k':'r')+(st?' '+st:'')+(own?' own':'')+'" data-sq="'+sq+'" style="left:'+(px0(sq)-half)+'px;top:'+(py0(sq)-half)+'px">'+
    disc()+'<b>'+PCS[side][pc&7]+'</b></div>'
  }
  pcs.innerHTML=h
  // 上一步的起点终点、可走的落点、键盘光标
  const n=pos.n,ca=s>=56?10:8
  let mk=''
  if(n>0){
   const mv=pos.hMv[n]
   mk+='<g class="xq-last">'+corners(px0(mv&255),py0(mv&255),half-4,ca)+corners(px0(mv>>8),py0(mv>>8),half+3,ca)+'</g>'
  }
  if(targets.length){
   let dots='',caps=''
   const ds=s>=56?12:8
   for(const mv of targets){
    const t=mv>>8,x=px0(t),y=py0(t)
    if(b[t])caps+=corners(x,y,half+3,ca)
    else dots+=rect(x-ds/2,y-ds/2,ds,ds)
   }
   mk+='<g class="xq-dot">'+dots+'</g><g class="xq-cap">'+caps+'</g>'
  }
  if(kbd&&cursor>=0)mk+='<g class="xq-cur">'+corners(px0(cursor),py0(cursor),half+3,ca+4,3)+'</g>'
  marks.innerHTML=mk
  board.classList.toggle('can',canMove())

  // 状态
  for(const x of el.querySelectorAll('[data-mode]'))x.setAttribute('aria-selected',String(x.dataset.mode===data.mode))
  for(const x of el.querySelectorAll('[data-level]'))x.setAttribute('aria-selected',String(x.dataset.level===data.level))
  const lock=data.mode==='ai'&&started()&&!G.res
  for(const x of el.querySelectorAll('[data-side]')){
   const v=+x.dataset.side
   x.setAttribute('aria-selected',String(v===(data.mode==='ai'?game().side:data.side)))
   x.disabled=lock;x.title=lock?t('这局下完或开新的一局后才能换'):''
  }
  q('.xq-opts').hidden=data.mode!=='ai'
  const res=G.res,ai=data.mode==='ai'
  const who=res?(res.winner<0?pos.sd:res.winner):pos.sd
  q('.xq-chip').innerHTML='<span class="xq-pc '+(who?'k':'r')+'">'+CHIP+'<b>'+PCS[who?1:0][X.KING]+'</b></span>'
  let turn
  if(res)turn=res.winner<0?'和棋':ai?(res.winner===game().side?'你赢了':'电脑赢了'):(res.winner?'黑方胜':'红方胜')
  else if(ai)turn=human()?'轮到你':'电脑思考…'
  else turn=pos.sd?'黑方走':'红方走'
  q('.xq-turn').textContent=t(turn)
  q('.xq-turn').classList.toggle('r',who===0)
  q('.xq-check').textContent=res?t(res.reason):pos.inCheck()?t('将军！'):''
  q('.xq-check').classList.toggle('on',!res&&pos.inCheck())
  q('[data-act=undo]').disabled=!!res||!started()
  // 棋谱：每回合一行
  if(shownMoves!==G.notes.length){
   shownMoves=G.notes.length
   let ml=''
   for(let i=0;i<G.notes.length;i+=2){
    const last=G.notes.length-1
    ml+='<div class="xq-mv"><i>'+(i/2+1)+'.</i><span'+(i===last?' class="last"':'')+'>'+G.notes[i]+'</span><span'+(i+1===last?' class="last"':'')+'>'+(G.notes[i+1]||'')+'</span></div>'
   }
   movesEl.innerHTML=ml||'<p class="xq-empty">'+t('棋谱')+'</p>'
   movesEl.scrollTop=movesEl.scrollHeight
  }
  const tl=data.tally,lv=t(LNAME[data.level]),x=tl[data.level]
  q('.xq-tally').textContent=ai?t('{level}战绩：{w} 胜 {l} 负 {d} 和',{level:lv,w:x.w,l:x.l,d:x.d})
   :t('双人战绩：红胜 {r} · 黑胜 {b} · 和 {d}',tl.pvp)
  overEl.hidden=!(res&&panel)
  if(res){
   const n=Math.ceil(G.notes.length/2)
   overEl.querySelector('strong').textContent=t(ai&&res.winner===game().side?'你赢了！':turn)
   overEl.querySelector('b').textContent=t(res.reason)+' · '+(n===1?t('1 回合'):t('{n} 回合',{n}))
   overEl.querySelector('p').textContent=ai?t('{level} · {w} 胜 {l} 负 {d} 和',{level:lv,w:x.w,l:x.l,d:x.d}):t('双人 · 红胜 {r} · 黑胜 {b} · 和 {d}',tl.pvp)
  }
 }
 // 棋盘：格距 s 取偶数，线条和棋子都落在整数像素上
 function drawBoard(){
  const W=8*s+2*m,H=9*s+2*m,X0=m,Y=r=>m+r*s,Xc=c=>m+c*s,a=s>=56?8:6,g=s>=56?4:3
  let o=''
  for(let r=0;r<10;r++)o+=rect(X0-1,Y(r)-1,8*s+2,2)
  for(let c=0;c<9;c++){
   if(c===0||c===8)o+=rect(Xc(c)-1,Y(0)-1,2,9*s+2)
   else o+=rect(Xc(c)-1,Y(0)-1,2,4*s+2)+rect(Xc(c)-1,Y(5)-1,2,4*s+2)
  }
  // 九宫斜线：一格一格的阶梯，保持像素锐利
  for(const r0 of [0,7]){
   for(let i=0;i<=2*s;i++){
    o+=rect(Xc(3)-1+i,Y(r0)-1+i,2,2)
    o+=rect(Xc(5)-1-i,Y(r0)-1+i,2,2)
   }
  }
  // 炮位、兵位的小直角
  const spots=[[2,1],[2,7],[7,1],[7,7]]
  for(let c=0;c<9;c+=2)spots.push([3,c],[6,c])
  for(const [r,c] of spots){
   const x=Xc(c),y=Y(r)
   for(const dx of [-1,1]){
    if(c===0&&dx<0||c===8&&dx>0)continue
    for(const dy of [-1,1]){
     const ex=x+dx*g,ey=y+dy*g
     o+=rect(dx>0?ex:ex-a,dy>0?ey:ey-2,a,2)+rect(dx>0?ex:ex-2,dy>0?ey:ey-a,2,a)
    }
   }
  }
  // 外框
  o+='<g class="xq-frame">'+rect(X0-5,Y(0)-5,8*s+10,2)+rect(X0-5,Y(9)+3,8*s+10,2)+rect(X0-5,Y(0)-5,2,9*s+10)+rect(Xc(8)+3,Y(0)-5,2,9*s+10)+'</g>'
  lines.setAttribute('width',W);lines.setAttribute('height',H);lines.setAttribute('viewBox','0 0 '+W+' '+H)
  lines.innerHTML=o
  marks.setAttribute('width',W);marks.setAttribute('height',H);marks.setAttribute('viewBox','0 0 '+W+' '+H)
  // 楚河 漢界
  const ry=Y(4)+s/2-fs/2
  rivers[0].style.cssText='left:'+(Xc(2)-fs)+'px;top:'+ry+'px'
  rivers[1].style.cssText='left:'+(Xc(6)-fs)+'px;top:'+ry+'px'
  // 路数：红方一到九从右往左，黑方 1 到 9 从左往右（站在各自那一边看都是从右数）
  const fileRow=(row,side)=>row.innerHTML=[...files[side]].map((ch,c)=>'<span style="left:'+(Xc(flipped?8-c:c)-4)+'px">'+ch+'</span>').join('')
  fileRow(filesTop,flipped?0:1);fileRow(filesBot,flipped?1:0)
 }
 function fit(){
  const W=root.clientWidth,H=root.clientHeight
  if(!W||!H)return
  const wide=W>=720&&H>=480
  // 窄屏：棋盘下面还有按钮、选项和棋谱，约 316px；放不下时宁可上下滚动，格距也不小于 38
  let v=wide?Math.min((W-24-28-212-8)/9,(H-44-36-4)/10):Math.min((W-24-4)/9,Math.max(38,(H-316)/10))
  v=Math.max(30,Math.min(64,Math.floor(v/2)*2))
  s=v;m=s/2
  px=2;dU=Math.floor((s-4)/px)
  fs=s>=56?36:24
  ring=px*(dU-8)>=fs+6?3:px*(dU-6)>=fs+6?2:0
  el.classList.toggle('wide',wide)
  el.classList.toggle('flip',flipped)
  const bw=9*s+4,bh=10*s+4
  el.style.setProperty('--bw',bw+'px');el.style.setProperty('--bh',bh+'px')
  el.style.setProperty('--fs',fs+'px');el.style.setProperty('--d',dU*px+'px')
  drawBoard();shownMoves=-1;paint()
 }

 // ----- 点和拖 -----
 function sqAt(e){
  const r=board.getBoundingClientRect()
  const x=e.clientX-r.left-2,y=e.clientY-r.top-2
  const c=Math.round((x-m)/s),rr=Math.round((y-m)/s)
  if(c<0||c>8||rr<0||rr>9)return -1
  return toSq(rr,c)
 }
 function tapSq(sq){
  if(sq<0||!canMove())return
  const pc=G.pos.b[sq]
  if(pc&&(pc>>4)===G.pos.sd){
   if(sel===sq)select(-1);else{select(sq);api.sfx('tap')}
   paint();return
  }
  if(sel>=0){
   const mv=X.MOVE(sel,sq)
   if(targets.includes(mv)){cancelConfirm();play(mv);return}
   if(pc)api.sfx('bad')
   select(-1);paint()
  }
 }
 function onDown(e){
  if(drag||e.button>0)return
  const sq=sqAt(e)
  if(sq<0)return
  if(kbd){kbd=false;paint()}
  if(!canMove())return
  const pc=G.pos.b[sq],own=pc&&(pc>>4)===G.pos.sd
  drag={id:e.pointerId,sq,own,x:e.clientX,y:e.clientY,moving:false,was:sel===sq,el:null}
  if(own){
   e.preventDefault()
   if(sel!==sq){select(sq);api.sfx('tap');paint()}
   drag.el=pcs.querySelector('[data-sq="'+sq+'"]')
   try{board.setPointerCapture(e.pointerId)}catch{}
  }
 }
 function onMove(e){
  const d=drag
  if(!d||e.pointerId!==d.id||!d.el)return
  const dx=Math.round(e.clientX-d.x),dy=Math.round(e.clientY-d.y)
  if(!d.moving&&Math.abs(dx)<6&&Math.abs(dy)<6)return
  d.moving=true
  d.el.classList.add('drag')
  d.el.style.transform='translate('+dx+'px,'+dy+'px)'
 }
 function onUp(e){
  const d=drag
  if(!d||e.pointerId!==d.id)return
  drag=null
  try{board.releasePointerCapture(e.pointerId)}catch{}
  const to=sqAt(e)
  if(d.own){
   if(d.moving){
    const mv=X.MOVE(d.sq,to)
    if(to>=0&&targets.includes(mv)){cancelConfirm();play(mv)}
    else paint()
   }else if(d.was){select(-1);paint()}
  }else if(to===d.sq)tapSq(to)
 }
 function onCancel(e){
  if(drag&&e.pointerId===drag.id){drag=null;paint()}
 }
 board.addEventListener('pointerdown',onDown)
 board.addEventListener('pointermove',onMove)
 board.addEventListener('pointerup',onUp)
 board.addEventListener('pointercancel',onCancel)
 board.addEventListener('lostpointercapture',onCancel)

 el.addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(!b)return
  if(e.detail)b.blur()
  if(b.dataset.mode){
   if(b.dataset.mode!==data.mode){data.mode=b.dataset.mode;api.sfx('tap');open()}
   return
  }
  if(b.dataset.level){
   if(b.dataset.level!==data.level){data.level=b.dataset.level;api.sfx('tap');save();paint()}
   return
  }
  if(b.dataset.side!==undefined){
   const v=+b.dataset.side
   if(v!==game().side){data.side=v;newGame()}
   return
  }
  const act=b.dataset.act
  if(act==='undo')undo()
  else if(act==='again')newGame()
  else if(act==='peek'){panel=false;paint()}
  else if(act==='new'){
   if(G.res||!started()||confirming){cancelConfirm();newGame();return}
   confirming=true;newBtn.textContent=t('放弃这局？');newBtn.classList.add('warn')
   confirmTimer=setTimeout(cancelConfirm,3000)
  }
 })
 function onKey(e){
  const k=e.key
  if(e.metaKey||e.ctrlKey){
   if(k==='z'||k==='Z'){e.preventDefault();undo()}
   return
  }
  if(e.altKey)return
  if(k.startsWith('Arrow')){
   e.preventDefault()
   if(document.activeElement instanceof HTMLButtonElement)document.activeElement.blur()
   if(!kbd||cursor<0){
    kbd=true
    if(cursor<0)cursor=sel>=0?sel:G.pos.kings[human()?G.pos.sd:G.pos.sd^1]||X.sqOf(9,4)
   }else{
    let r=dispR(cursor),c=dispC(cursor)
    if(k==='ArrowUp')r=Math.max(0,r-1)
    if(k==='ArrowDown')r=Math.min(9,r+1)
    if(k==='ArrowLeft')c=Math.max(0,c-1)
    if(k==='ArrowRight')c=Math.min(8,c+1)
    cursor=toSq(r,c)
   }
   paint()
  }
  else if((k==='Enter'||k===' ')&&!(e.target instanceof HTMLButtonElement)){
   e.preventDefault()
   if(kbd&&cursor>=0&&!e.repeat)tapSq(cursor)
  }
  else if(k==='z'||k==='Z')undo()
 }
 document.addEventListener('keydown',onKey)
 window.addEventListener('resize',fit)

 open()
 return{
  pause(){paused=true;clearTimeout(aiTimer);aiTimer=0;if(drag){drag=null;paint()}},
  resume(){paused=false;wake()},
  unmount(){
   clearTimeout(aiTimer);clearTimeout(showTimer);clearTimeout(confirmTimer);clearTimeout(flashTimer)
   document.removeEventListener('keydown',onKey)
   window.removeEventListener('resize',fit)
  }
 }
}

RestAnytime.register({
 id:'xiangqi',cat:'duo',name:'中国象棋',desc:'双人同屏或和电脑下',
 // 怎么玩：每条依次是中文、英文、日文
 rules:[
  ['把对方的将（帅）将死，或者让对方无子可走，就赢了。红方先走。','Checkmate the enemy general, or leave your opponent with no legal move, to win. Red moves first.','相手の将（帥）を詰ませるか、相手に指せる手をなくせば勝ちです。赤が先に指します。'],
  ['帅（将）和仕（士）不能出九宫：帅一次直走一格，仕一次斜走一格。相（象）走「田」字，不能过河，田字中心有子就走不了。','The general (帥 / 將) and advisors (仕 / 士) stay inside the palace: the general moves one point straight, an advisor one point diagonally. Elephants (相 / 象) move exactly two points diagonally, cannot cross the river, and are blocked by a piece on the point in between.','帥・將と仕・士は九宮から出られません。帥・將は縦横に 1 つ、仕・士は斜めに 1 つ進みます。相・象は斜めに 2 つ進み、川は渡れず、間の点に駒があると進めません。'],
  ['马走「日」字，前进方向上紧挨着有子时走不了（蹩马腿）。车走直线，格数不限。炮走法和车一样，但吃子时中间要正好隔着一个子。','Horses (傌 / 馬) move one point straight and then one diagonally, and are blocked by a piece right next to them in that direction. Chariots (俥 / 車) move any distance in a straight line. Cannons (炮 / 砲) move like chariots but capture only by jumping over exactly one piece.','傌・馬は縦か横に 1 つ進んでから斜めに 1 つ進みます。進む方向のすぐ隣に駒があると動けません。俥・車は縦横にいくつでも進めます。炮・砲は車と同じように動きますが、駒を取るときは間にちょうど 1 枚の駒をはさみます。'],
  ['兵（卒）一次向前一格，过河以后也可以横走，不能后退。','Soldiers (兵 / 卒) move one point forward; after crossing the river they may also move sideways. They never move backward.','兵・卒は前に 1 つ進みます。川を渡ったあとは横にも進めますが、後ろには下がれません。'],
  ['两个将帅不能在同一条直线上直接对面；也不能走完让自己的将帅被吃。','The two generals may never face each other on an open file, and you may not leave your own general under attack.','2 つの将が同じ筋で直接向かい合ってはいけません。自分の将が取られる状態になる手も指せません。'],
  ['和棋：同一局面出现三次、六十回合没有吃子、双方都没有车马炮兵。没有“长将判负”的规定。','Draws: the same position three times, sixty moves without a capture, or neither side having any chariot, horse, cannon or soldier left. There is no rule against perpetual check.','引き分け：同じ局面が 3 回、60 手のあいだ駒を取らない、どちらにも車・馬・炮・兵が残っていない。連続王手を禁じるルールはありません。'],
  ['可以两人同屏，或者和电脑下（简单 / 普通），执红执黑都行。操作：点棋子再点落点，或者拖过去；方向键 + 回车走棋，Z 悔棋。','Play two on one screen or against the computer (Easy / Normal), as Red or Black. Controls: click a piece and then a point, or drag it. Arrow keys + Enter play, Z takes back.','2 人で 1 画面でも、コンピュータ（かんたん / ふつう）とも遊べ、赤番・黒番を選べます。操作：駒をクリックしてから行き先の点をクリック、またはドラッグ。矢印キーと Enter で指す、Z で待った。']
 ],
 icon:[
  '.....#####......',
  '...##wwwww##....',
  '..#wwwwwwwww#...',
  '.#wwwwwrwwwww#..',
  '.#wwrrrrrrrww#m.',
  '#wwwwrrrrrwwww#.',
  '#wwwwrwrwrwwww#m',
  '#wwwwrrrrrwwww#m',
  '#wwwwrwrwrwwww#m',
  '#wwwwrrrrrwwww#m',
  '.#wrrrrrrrrrw#mm',
  '.#wwwwwrwwwww#m.',
  '..#wwwwwwwww#mm.',
  '...##wwwww##mm..',
  '....m#####mmm...',
  '......mmmmm.....'],
 status(){
  const d=load(),g=d[d.mode]
  if(isStarted(d.mode,g)&&!g.counted)return t('进行中 · 第 {n} 回合',{n:Math.ceil(g.moves.length/2)})
  const tl=d.tally
  if(d.mode==='pvp')return tl.pvp.r+tl.pvp.b+tl.pvp.d?t('双人 · 红 {r} 胜 黑 {b} 胜',tl.pvp):''
  const x=tl[d.level]
  return x.w+x.l+x.d?t(x.d?'{level} {w} 胜 {l} 负 {d} 和':'{level} {w} 胜 {l} 负',{level:t(LNAME[d.level]),w:x.w,l:x.l,d:x.d}):''
 },
 mount
})

RestAnytime.strings('xiangqi',{
 en:{'中国象棋':'Xiangqi',
  // 公共译文太长：窄屏上一行要放下模式和状态，按钮是两列
  '放弃这局？':'Give up?','双人':'2P','对电脑':'vs CPU','双人同屏或和电脑下':'Two players on one screen, or play the computer',
  '执红':'Red','执黑':'Black','模式':'Mode','先后手':'Side','难度':'Difficulty',
  '象棋棋盘':'Xiangqi board','看看棋盘':'View board','悔棋（Z）':'Take back (Z)','棋谱':'Moves',
  '点棋子再点落点，也可以拖':'Tap or drag a piece to move it','方向键 + 回车走棋 · Z 悔棋':'Arrow keys + Enter · Z to take back',
  '这局下完或开新的一局后才能换':'Finish this game or start a new one to change this',
  '将军':'Check','将军！':'Check!','绝杀':'Checkmate','困毙':'Stalemate','三次重复局面':'Threefold repetition','六十回合未吃子':'60 moves without a capture','双方无进攻棋子':'No attacking pieces left',
  '你赢了':'You win','电脑赢了':'CPU wins','红方胜':'Red wins','黑方胜':'Black wins','电脑思考…':'Thinking…','红方走':'Red to move','黑方走':'Black to move',
  '{n} 回合':'{n} moves','1 回合':'1 move',
  '{level}战绩：{w} 胜 {l} 负 {d} 和':'{level} record: {w}W {l}L {d}D','双人战绩：红胜 {r} · 黑胜 {b} · 和 {d}':'2P: Red {r} · Black {b} · Draws {d}',
  '{level} · {w} 胜 {l} 负 {d} 和':'{level} · {w}W {l}L {d}D','双人 · 红胜 {r} · 黑胜 {b} · 和 {d}':'2P · Red {r} · Black {b} · Draws {d}',
  '进行中 · 第 {n} 回合':'In progress · move {n}','双人 · 红 {r} 胜 黑 {b} 胜':'2P · Red {r} · Black {b}',
  '{level} {w} 胜 {l} 负':'{level} · {w}W {l}L','{level} {w} 胜 {l} 负 {d} 和':'{level} · {w}W {l}L {d}D'},
 ja:{'中国象棋':'シャンチー',
  '放弃这局？':'やめますか？','双人':'対人戦','对电脑':'CPU戦','简单':'初級','普通':'中級','双人同屏或和电脑下':'ひとつの画面でふたりで、またはコンピュータと',
  '执红':'赤番','执黑':'黒番','模式':'モード','先后手':'手番','难度':'難易度',
  '象棋棋盘':'シャンチー盤','看看棋盘':'盤面を見る','悔棋（Z）':'待った（Z）','棋谱':'棋譜',
  '点棋子再点落点，也可以拖':'タップかドラッグで駒を動かす','方向键 + 回车走棋 · Z 悔棋':'矢印キー + Enter · Z で待った',
  '这局下完或开新的一局后才能换':'この対局が終わるか、新しいゲームを始めると変更できます',
  '将军':'王手','将军！':'王手！','绝杀':'詰み','困毙':'手詰まり','三次重复局面':'同一局面3回','六十回合未吃子':'60手駒取りなし','双方无进攻棋子':'双方攻め駒なし',
  '你赢了':'あなたの勝ち','电脑赢了':'CPUの勝ち','红方胜':'赤の勝ち','黑方胜':'黒の勝ち','电脑思考…':'CPU思考中…','红方走':'赤の番','黑方走':'黒の番',
  '{n} 回合':'{n}手','1 回合':'1手',
  '{level}战绩：{w} 胜 {l} 负 {d} 和':'{level}の戦績：{w}勝 {l}敗 {d}分','双人战绩：红胜 {r} · 黑胜 {b} · 和 {d}':'対人戦：赤 {r}勝 · 黒 {b}勝 · {d}分',
  '{level} · {w} 胜 {l} 负 {d} 和':'{level} · {w}勝 {l}敗 {d}分','双人 · 红胜 {r} · 黑胜 {b} · 和 {d}':'対人戦 · 赤 {r}勝 · 黒 {b}勝 · {d}分',
  '进行中 · 第 {n} 回合':'プレイ中 · {n}手目','双人 · 红 {r} 胜 黑 {b} 胜':'対人戦 · 赤 {r}勝 黒 {b}勝',
  '{level} {w} 胜 {l} 负':'{level} {w}勝{l}敗','{level} {w} 胜 {l} 负 {d} 和':'{level} {w}勝{l}敗{d}分'}
})
})()
