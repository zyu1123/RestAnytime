// 飞行棋规则：纯逻辑，不依赖页面，可在 node 里直接测试。
// 棋盘 15×15 格：四角是机库，十字形的外圈 52 格颜色按 红黄蓝绿 轮流，中间 3×3 是终点。
// 每架飞机的进度 p：-1 在机库，0 在起飞点，1～52 外圈（相对自己的起点），53～57 自己颜色的终点通道，58 到达终点。
const LudoRules=(()=>{
"use strict"
const COLORS=['red','yellow','blue','green']
const NAMES=['红方','黄方','蓝方','绿方']
const FIN=58,LAST=52,FLY_FROM=20,FLY_TO=32

// ---------- 棋盘几何（以左上角红方为准，其余三家顺时针转 90° 得到） ----------
const rot=([x,y])=>[14-y,x]
const rotN=(c,k)=>{for(let i=0;i<k;i++)c=rot(c);return c}
const RING=[]
for(let x=1;x<=5;x++)RING.push([x,6])
for(let y=5;y>=0;y--)RING.push([6,y])
RING.push([7,0],[8,0])
const QUARTER=RING.length // 13
for(let k=1;k<4;k++)for(let i=0;i<QUARTER;i++)RING.push(rotN(RING[i],k))
const HOME=[],TAKEOFF=[],SLOTS=[],FINISH=[],HANGAR=[]
for(let k=0;k<4;k++){
 HOME.push([1,2,3,4,5].map(x=>rotN([x,7],k)))
 TAKEOFF.push(rotN([0,5],k))
 // 机库里四个停机位（格子坐标，可以是小数：中心点）
 SLOTS.push([[2,2],[4,2],[2,4],[4,4]].map(([x,y])=>{let p=[x,y];for(let i=0;i<k;i++)p=[15-p[1],p[0]];return p}))
 // 到达终点的飞机停在中间三角形里
 let f=[6.65,7.5];for(let i=0;i<k;i++)f=[15-f[1],f[0]];FINISH.push(f)
 // 机库占的 6×6 区域：左上角格子
 const corners=[[0,0],[9,0],[9,9],[0,9]];HANGAR.push(corners[k])
}
const ENTRY=[0,1,2,3].map(k=>(51+13*k)%52)
// 外圈第 i 格的颜色（座位号）：每家自己的颜色格在 p = 4, 8, …, 52
const ringColor=i=>((i-2)%4+4)%4
const ringOf=(s,p)=>(50+13*s+p)%52
// 进度 p 所在的格子（x, y），机库里按停机位
function cellOf(s,p,k){
 if(p<0)return SLOTS[s][k]
 if(p===0)return TAKEOFF[s]
 if(p<=LAST)return RING[ringOf(s,p)]
 if(p<FIN)return HOME[s][p-53]
 return FINISH[s]
}
// 外圈格 i 对 s 家来说是第几步（1～52）
const progressAt=(s,i)=>((i-ENTRY[s])%52+52)%52+1

// ---------- 对局状态 ----------
// seats：每家 'human' / 'cpu' / 'off'；phase：'roll' 等掷骰、'move' 等选飞机、'over' 结束
function create(seats){
 const g={seats:seats.slice(),planes:[0,1,2,3].map(()=>[-1,-1,-1,-1]),turn:0,phase:'roll',roll:0,sixes:0,last:-1,winner:-1}
 g.turn=firstSeat(g)
 return g
}
const active=(g,s)=>g.seats[s]==='human'||g.seats[s]==='cpu'
function firstSeat(g){for(let s=0;s<4;s++)if(active(g,s))return s;return 0}
function nextTurn(g){
 g.sixes=0;g.last=-1;g.roll=0;g.phase='roll'
 let t=g.turn
 for(let i=0;i<4;i++){t=(t+1)%4;if(active(g,t))break}
 g.turn=t
}
// 这一把能走的飞机：机库里的要掷到 6，已到终点的不能走
function movable(g,d=g.roll){
 const P=g.planes[g.turn],out=[]
 for(let k=0;k<4;k++)if((P[k]===-1&&d===6)||(P[k]>=0&&P[k]<FIN))out.push(k)
 return out
}
// 走法去重：同一格上的飞机（包括机库里的）走哪架都一样
function choices(g){
 const P=g.planes[g.turn],seen=new Set(),out=[]
 for(const k of movable(g))if(!seen.has(P[k])){seen.add(P[k]);out.push(k)}
 return out
}
// 掷骰子：连续第三个 6 时，这一轮刚走过的飞机回机库，换下一家
function roll(g,d){
 g.roll=d
 if(d===6)g.sixes++
 if(d===6&&g.sixes>=3){
  const P=g.planes[g.turn],k=g.last
  let sent=-1
  if(k>=0&&P[k]>=0&&P[k]<FIN){P[k]=-1;sent=k}
  const s=g.turn
  nextTurn(g)
  return{kind:'penalty',seat:s,plane:sent}
 }
 if(!movable(g,d).length){
  const s=g.turn
  if(d===6){g.phase='roll';g.roll=0}else nextTurn(g)
  return{kind:'none',seat:s}
 }
 g.phase='move'
 return{kind:'move',seat:g.turn}
}
// 走一架飞机。返回走过的路线（给界面做动画）和撞回去的飞机
function move(g,k){
 const s=g.turn,d=g.roll,P=g.planes[s],from=P[k]
 const steps=[],hops=[],caps=[]
 let p=from
 if(p===-1){p=0;steps.push(0)}
 else{
  let dir=1
  for(let i=0;i<d;i++){if(p===FIN)dir=-1;p+=dir;steps.push(p)}
 }
 // 停下的格子上有别家的飞机：撞回机库
 const land=q=>{
  if(q<1||q>LAST)return
  const r=ringOf(s,q)
  for(let t=0;t<4;t++){
   if(t===s||!active(g,t))continue
   const Q=g.planes[t]
   for(let j=0;j<4;j++)if(Q[j]>=1&&Q[j]<=LAST&&ringOf(t,Q[j])===r){Q[j]=-1;caps.push({seat:t,plane:j,at:q})}
  }
 }
 land(p)
 // 落在自己颜色的格子：跳到下一个同色格；落在（或跳到）虚线起点：沿虚线飞过去
 if(p>=1&&p<LAST&&p%4===0){
  if(p===FLY_FROM){p=FLY_TO;hops.push({kind:'fly',p});land(p)}
  else{
   p+=4;hops.push({kind:'jump',p});land(p)
   if(p===FLY_FROM){p=FLY_TO;hops.push({kind:'fly',p});land(p)}
  }
 }
 P[k]=p;g.last=k
 if(P.every(v=>v===FIN)){g.winner=s;g.phase='over';g.roll=0}
 else if(d===6){g.phase='roll';g.roll=0} // 掷到 6 再掷一次
 else nextTurn(g)
 return{seat:s,plane:k,from,to:p,steps,hops,caps,again:d===6&&g.phase==='roll'}
}
const clone=g=>({...g,seats:g.seats.slice(),planes:g.planes.map(P=>P.slice())})

// ---------- 电脑：能撞就撞 > 能起飞就起飞 > 往前走最远的那架，尽量不停在别人能撞到的地方 ----------
function threatened(g,s,p){
 if(p<1||p>LAST)return false
 const r=ringOf(s,p)
 for(let t=0;t<4;t++){
  if(t===s||!active(g,t))continue
  const need=progressAt(t,r)
  for(const q of g.planes[t])if(q>=0&&q<=LAST&&need>q&&need-q<=6)return true
 }
 return false
}
function cpuPick(g){
 const s=g.turn,list=choices(g)
 let best=list[0],top=-Infinity
 for(const k of list){
  const c=clone(g),r=move(c,k),from=Math.max(r.from,0)
  let v=r.caps.length*1000
  if(r.from===-1)v+=500
  if(r.to===FIN)v+=400
  else if(r.to>LAST&&r.from<=LAST)v+=200
  const risk=threatened(c,s,r.to)
  if(risk)v-=300
  if(r.from>=1&&threatened(g,s,r.from)&&!risk)v+=150
  v+=(r.to-from)*2+from
  if(v>top){top=v;best=k}
 }
 return best
}

// ---------- 存档检查：坏数据返回 null ----------
function validate(raw){
 if(!raw||typeof raw!=='object')return null
 const seats=Array.isArray(raw.seats)&&raw.seats.length===4&&raw.seats.every(x=>['human','cpu','off'].includes(x))?raw.seats.slice():null
 if(!seats||seats.filter(x=>x!=='off').length<2)return null
 if(!Array.isArray(raw.planes)||raw.planes.length!==4)return null
 const planes=[]
 for(let s=0;s<4;s++){
  const P=raw.planes[s]
  if(!Array.isArray(P)||P.length!==4||!P.every(v=>Number.isInteger(v)&&v>=-1&&v<=FIN))return null
  if(seats[s]==='off'&&P.some(v=>v!==-1))return null
  planes.push(P.slice())
 }
 const g={seats,planes,turn:raw.turn,phase:raw.phase,roll:raw.roll|0,sixes:raw.sixes|0,last:Number.isInteger(raw.last)?raw.last:-1,winner:Number.isInteger(raw.winner)?raw.winner:-1}
 if(!Number.isInteger(g.turn)||g.turn<0||g.turn>3||!active(g,g.turn))return null
 if(!['roll','move','over'].includes(g.phase))return null
 if(g.sixes<0||g.sixes>2||g.last<-1||g.last>3)return null
 // 外圈同一格上不会有两家的飞机
 const seen=new Map()
 for(let s=0;s<4;s++)for(const v of planes[s])if(v>=1&&v<=LAST){
  const r=ringOf(s,v)
  if(seen.has(r)&&seen.get(r)!==s)return null
  seen.set(r,s)
 }
 const done=planes.map(P=>P.every(v=>v===FIN))
 if(g.phase==='over'){
  if(!done[g.winner])return null
 }else{
  if(done.some(Boolean))return null
  g.winner=-1
  if(g.phase==='move'&&!(g.roll>=1&&g.roll<=6&&movable(g).length))return null
  if(g.phase==='roll')g.roll=0
 }
 return g
}

return{COLORS,NAMES,FIN,LAST,FLY_FROM,FLY_TO,RING,HOME,TAKEOFF,SLOTS,FINISH,HANGAR,ENTRY,ringColor,ringOf,cellOf,progressAt,
 create,active,nextTurn,movable,choices,roll,move,clone,threatened,cpuPick,validate}
})()
if(typeof module!=='undefined')module.exports=LudoRules
