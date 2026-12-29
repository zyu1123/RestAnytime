// 掷柶（韩国的传统棋戏）规则：纯逻辑，不依赖页面，可在 node 里直接测试。
// 棋盘 29 站。外圈 20 站：0 是出发点（右下角），逆时针 1～19，5、10、15 是另外三个角。
// 两条对角线：5 → 20 → 21 → 22（中心）→ 23 → 24 → 15，10 → 25 → 26 → 22 → 27 → 28 → 0。
//   10 ─  9 ─  8 ─  7 ─  6 ─  5
//    │  25               20   │
//   11                        4
//    │      26       21       │
//   12                        3
//    │           22           │
//   13                        2
//    │      23       27       │
//   14                        1
//    │  24               28   │
//   15 ─ 16 ─ 17 ─ 18 ─ 19 ─  0
// 棋子的位置：-1 还没上场，0～28 在棋盘上，29 到家。站在 0 上的是绕回出发点的棋子，再走一步就到家。
const YutRules=(()=>{
"use strict"
const RES=-1,FIN=29,CENTER=22

// ---------- 木棍 ----------
// 四根木棍掷出五种结果：平面朝上 1～4 根走 1～4 步，四根全是圆面走 5 步。五种结果按传统叫法各用一种家畜命名，
// 走得越远的跑得越快；牛（4 步）和马（5 步）可以再掷一次
const NAMES=['','猪','狗','羊','牛','马']
// 木棍是半圆柱，平面朝上的机会比圆面大一些
const P_FLAT=.6
const PROB=[0,0,0,0,0,0]
for(let m=0;m<16;m++){
 let n=0
 for(let i=0;i<4;i++)n+=m>>i&1
 PROB[n||5]+=P_FLAT**n*(1-P_FLAT)**(4-n)
}
function toss(rnd=Math.random){
 const flat=[0,1,2,3].map(()=>rnd()<P_FLAT),n=flat.filter(Boolean).length
 return{flat,r:n||5}
}

// ---------- 棋盘 ----------
// 每一站的位置，棋盘边长算 30 份：外圈每 6 份一站，对角线每 5 份一站
const XY=[]
for(let i=0;i<5;i++){XY[i]=[30,30-6*i];XY[5+i]=[30-6*i,0];XY[10+i]=[0,6*i];XY[15+i]=[6*i,30]}
for(const [s,x,y] of [[20,25,5],[21,20,10],[22,15,15],[23,10,20],[24,5,25],[25,5,5],[26,10,10],[27,20,20],[28,25,25]])XY[s]=[x,y]
// 站在 5、10 两个角上出发时有两条路：走对角线（近），或者接着走外圈
const forks=s=>s===5||s===10?[true,false]:[false]
// 从 s 再走一步到哪一站。first：这次移动的第一步；short：在角上时走不走对角线；prev：上一站
function next(s,first,short,prev){
 if(s===RES)return 1
 if(s===0)return FIN
 if(first&&short&&s===5)return 20
 if(first&&short&&s===10)return 25
 // 中心：停在这里再出发，走最近的路回家；从 5 那条对角线一口气穿过去的，接着往 15 走
 if(s===CENTER)return !first&&prev===21?23:27
 if(s<19)return s+1
 return s===19||s===28?0:s===21||s===26?CENTER:s===24?15:s+1
}
// 走 n 步经过的每一站；越过出发点就到家，后面的步数不用走完
function route(from,n,short){
 const path=[]
 let s=from,prev=RES
 for(let i=0;i<n&&s!==FIN;i++){
  const t=next(s,i===0,short,prev)
  prev=s;s=t;path.push(s)
 }
 return path
}

// ---------- 对局 ----------
// pcs：两边各四枚棋子的位置；phase：'throw' 等掷木棍、'move' 等走棋、'over' 结束；
// throws：还能掷几次；pend：掷出来还没走的步数
function create(first){
 return{pcs:[[RES,RES,RES,RES],[RES,RES,RES,RES]],turn:first===1?1:0,phase:'throw',throws:1,pend:[],winner:-1}
}
const clone=g=>({...g,pcs:g.pcs.map(P=>P.slice()),pend:g.pend.slice()})
// 一方能动的“单位”：没上场的算一个（一次上一枚），叠在同一站上的一起走
function units(g,side){
 const out=[]
 for(const p of g.pcs[side])if(p!==FIN&&!out.includes(p))out.push(p)
 return out
}
// 记下掷出的结果。走 1～3 步的用掉一次机会，牛、马不用掉
function throwResult(g,r){
 g.pend.push(r)
 if(r<4)g.throws--
 if(g.throws<=0){g.throws=0;g.phase='move'}
}
// 现在所有的走法。i 是用 pend 里的第几个结果，同样的步数只列一次
function options(g){
 const out=[]
 if(g.phase!=='move')return out
 const U=units(g,g.turn)
 g.pend.forEach((r,i)=>{
  if(g.pend.indexOf(r)!==i)return
  for(const from of U)for(const short of forks(from)){
   const path=route(from,r,short)
   out.push({i,r,from,to:path[path.length-1],short,path})
  }
 })
 return out
}
// 走一步。停在对方棋子上：吃掉（送回场外），自己多掷一次
function move(g,mv){
 const side=g.turn,P=g.pcs[side],Q=g.pcs[1-side],moved=[],caps=[]
 const joined=mv.to!==FIN&&P.includes(mv.to)
 if(mv.from===RES)moved.push(P.indexOf(RES))
 else P.forEach((p,k)=>{if(p===mv.from)moved.push(k)})
 for(const k of moved)P[k]=mv.to
 if(mv.to!==FIN)Q.forEach((p,k)=>{if(p===mv.to){Q[k]=RES;caps.push(k)}})
 g.pend.splice(mv.i,1)
 if(caps.length)g.throws++
 if(P.every(p=>p===FIN)){g.phase='over';g.winner=side;g.pend=[];g.throws=0}
 else if(!g.pend.length){
  g.phase='throw'
  if(!g.throws){g.turn=1-side;g.throws=1}
 }
 return{side,from:mv.from,to:mv.to,path:mv.path,moved,caps,joined}
}

// ---------- 电脑 ----------
// left(s)：只看这一枚（或这一叠）棋子，从 s 走到家平均还要几轮。能抄近路时按省的算；牛、马接着掷，不算用掉一轮
const memo=new Map([[FIN,0]])
function left(s){
 if(memo.has(s))return memo.get(s)
 let e=0
 for(let r=1;r<=5;r++){
  let best=Infinity
  for(const short of forks(s)){
   const p=route(s,r,short)
   best=Math.min(best,left(p[p.length-1]))
  }
  e+=PROB[r]*((r<4?1:0)+best)
 }
 memo.set(s,e)
 return e
}
// 一方全部到家还要多少轮：叠在一起的只算一份，所以叠起来划算
function work(g,side){
 let w=0
 for(const s of units(g,side))w+=s===RES?left(RES)*g.pcs[side].filter(p=>p===RES).length:left(s)
 return w
}
// 从每一站走 r 步能停在哪（到家的不算），先算好备查
const ENDS=new Map()
for(let s=RES;s<FIN;s++)for(let r=1;r<=5;r++)ENDS.set(s*8+r,forks(s).map(short=>{const p=route(s,r,short);return p[p.length-1]}).filter(t=>t!==FIN))
const ends=(from,r)=>ENDS.get(from*8+r)
// side 下一轮能停到哪些站、机会各有多大（算到“掷出牛或马再掷一次”为止）
function reach(g,side){
 const U=units(g,side)
 const one=[]
 for(let r=1;r<=5;r++){
  one[r]=new Set()
  for(const u of U)for(const s of ends(u,r))one[r].add(s)
 }
 const prob=new Map(),add=(S,p)=>{for(const s of S)prob.set(s,(prob.get(s)||0)+p)}
 for(let r=1;r<=3;r++)add(one[r],PROB[r])
 for(let a=4;a<=5;a++)for(let b=1;b<=5;b++){
  const S=new Set([...one[a],...one[b]])
  for(const u of U){
   for(const m of ends(u,a))for(const s of ends(m,b))S.add(s)
   for(const m of ends(u,b))for(const s of ends(m,a))S.add(s)
  }
  add(S,PROB[a]*PROB[b])
 }
 return prob
}
const BONUS=.85 // 多掷一次大约顶多少轮
// 局面对 me 有多好：双方离全部到家各差多少轮，加上被吃的风险和吃子的机会
function evaluate(g,me){
 if(g.phase==='over')return g.winner===me?1e4:-1e4
 const opp=1-me,mine=g.turn===me
 let v=work(g,opp)-work(g,me)+(mine?g.throws*BONUS:0)
 // 这一站上的棋子被吃掉要亏多少：全部重走，对方还多掷一次
 const loss=(side,s)=>g.pcs[side].filter(p=>p===s).length*left(RES)-left(s)+BONUS
 // 我还能接着掷的话，棋子多半还会挪走，风险打对折
 const danger=reach(g,opp)
 for(const s of units(g,me))if(s!==RES)v-=(danger.get(s)||0)*loss(me,s)*(mine?.5:1)
 // 对方先走，可能跑掉，所以轮到对方时吃子的机会只算三成
 const chance=reach(g,me)
 for(const s of units(g,opp))if(s!==RES)v+=(chance.get(s)||0)*loss(opp,s)*(mine?1:.3)
 return v
}
// 电脑选一步：手上的几个结果怎么用，最多往后看三步；连掷好几次、结果攒得多时少看一点，免得卡住
function cpuPick(g){
 const me=g.turn
 let budget=600
 const search=(g,depth)=>{
  let best=null,top=-Infinity
  for(const mv of options(g)){
   const c=clone(g)
   move(c,mv)
   let v
   if(c.phase==='move'&&c.turn===me&&depth<2&&budget>0)v=search(c,depth+1)[0]
   else{v=evaluate(c,me);budget--}
   if(v>top){top=v;best=mv}
  }
  return[top,best]
 }
 return search(g,0)[1]
}

// ---------- 存档检查：坏数据返回 null ----------
function validate(raw){
 if(!raw||typeof raw!=='object')return null
 const int=(v,lo,hi)=>Number.isInteger(v)&&v>=lo&&v<=hi
 if(!Array.isArray(raw.pcs)||raw.pcs.length!==2)return null
 const pcs=[]
 for(const P of raw.pcs){
  if(!Array.isArray(P)||P.length!==4||!P.every(p=>int(p,RES,FIN)))return null
  pcs.push(P.slice())
 }
 // 同一站上不会有两边的棋子
 if(pcs[0].some(p=>p>=0&&p<FIN&&pcs[1].includes(p)))return null
 if(!int(raw.turn,0,1)||!['throw','move','over'].includes(raw.phase))return null
 if(!Array.isArray(raw.pend)||raw.pend.length>20||!raw.pend.every(r=>int(r,1,5)))return null
 const g={pcs,turn:raw.turn,phase:raw.phase,throws:int(raw.throws,0,20)?raw.throws:0,pend:raw.pend.slice(),winner:-1}
 const done=pcs.map(P=>P.every(p=>p===FIN))
 if(g.phase==='over'){
  if(!int(raw.winner,0,1)||!done[raw.winner]||done[1-raw.winner])return null
  g.winner=raw.winner;g.pend=[];g.throws=0
 }else{
  if(done[0]||done[1])return null
  if(g.phase==='throw'&&g.throws<1)return null
  if(g.phase==='move'&&!g.pend.length)return null
 }
 return g
}

return{RES,FIN,CENTER,NAMES,PROB,XY,toss,forks,route,create,clone,units,throwResult,options,move,left,reach,evaluate,cpuPick,validate}
})()
if(typeof module!=='undefined')module.exports=YutRules
