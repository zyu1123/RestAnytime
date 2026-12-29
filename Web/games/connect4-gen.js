// 四子连线规则和电脑棋手：纯逻辑，不依赖页面，可在 node 里直接测试。
// 7 列 × 6 行，第 c 列第 r 行（r 从下往上）是第 c*6+r 格。
// 不用位棋盘（49 位放不进 JS 的 32 位位运算），改成预先算好全部 69 条可能的四连，
// 每落一子只更新经过这格的几条线上的计数：判断连四、评估局面都只是查数。
const Connect4AI=(()=>{
"use strict"
const W=7,H=6,SIZE=W*H
const at=(c,r)=>c*H+r
// 所有可能的四连（69 条），以及每格属于哪些线
const LINES=[],OF=Array.from({length:SIZE},()=>[])
for(let c=0;c<W;c++)for(let r=0;r<H;r++){
 for(const [dc,dr] of [[1,0],[0,1],[1,1],[1,-1]]){
  const ec=c+dc*3,er=r+dr*3
  if(ec<0||ec>=W||er<0||er>=H)continue
  const line=[0,1,2,3].map(k=>at(c+dc*k,r+dr*k))
  const id=LINES.length
  LINES.push(line)
  for(const i of line)OF[i].push(id)
 }
}
const ORDER=[3,2,4,1,5,0,6]

// ---------- 局面：格子 + 每列高度 + 每条线上双方各有几个子 ----------
function create(){
 return{cells:new Int8Array(SIZE),h:new Int8Array(W),cnt:[null,new Int8Array(LINES.length),new Int8Array(LINES.length)],n:0}
}
function play(s,c,me){
 const r=s.h[c],i=at(c,r)
 s.cells[i]=me;s.h[c]=r+1;s.n++
 let win=false
 const cm=s.cnt[me]
 for(const id of OF[i])if(++cm[id]===4)win=true
 return win
}
function unplay(s,c,me){
 const r=--s.h[c],i=at(c,r)
 s.cells[i]=0;s.n--
 const cm=s.cnt[me]
 for(const id of OF[i])cm[id]--
}
const canPlay=(s,c)=>s.h[c]<H
// me 在 c 列落子能不能直接连成四
function wins(s,c,me){
 if(s.h[c]>=H)return false
 const i=at(c,s.h[c]),cm=s.cnt[me],co=s.cnt[3-me]
 for(const id of OF[i])if(cm[id]===3&&co[id]===0)return true
 return false
}
// 一条线上有自己 k 个子、没有对方的子：按 k 给分；中间列额外加一点
const VAL=[0,1,8,60,0]
function evaluate(s,me){
 const a=s.cnt[me],o=s.cnt[3-me]
 let v=0
 for(let id=0;id<LINES.length;id++){
  if(!o[id])v+=VAL[a[id]];else if(!a[id])v-=VAL[o[id]]
 }
 for(let r=0;r<H;r++){
  const x=s.cells[at(3,r)]
  if(x===me)v+=4;else if(x)v-=4
 }
 return v
}

// ---------- 整局重放：给界面用 ----------
// list 是落子的列号；遇到不合法（列满了、已经结束）的就停下
function replay(list){
 const s=create(),who=[]
 let turn=1,winner=0,line=null
 for(const c of list){
  if(winner||!Number.isInteger(c)||c<0||c>=W||!canPlay(s,c))break
  const won=play(s,c,turn)
  who.push(turn)
  if(won){winner=turn;line=winLine(s,c)}
  else if(s.n===SIZE)winner=3
  turn=3-turn
 }
 return{s,who,turn,winner,line,board:s.cells,heights:s.h}
}
// 刚落在 c 列最上面那颗子所在的四连（可能不止一条，合在一起返回）
function winLine(s,c){
 const i=at(c,s.h[c]-1),me=s.cells[i],out=new Set()
 for(const id of OF[i])if(s.cnt[me][id]===4)for(const k of LINES[id])out.add(k)
 return [...out]
}

// ---------- 搜索：负极大值 + α-β，中间列优先，逐层加深 ----------
const TIMEOUT={},WIN=100000
let deadline=0,nodes=0
const now=typeof performance!=='undefined'?()=>performance.now():()=>Date.now()
function negamax(s,me,depth,alpha,beta){
 if((++nodes&1023)===0&&now()>deadline)throw TIMEOUT
 if(s.n===SIZE)return 0
 // 能直接赢就赢
 for(let c=0;c<W;c++)if(wins(s,c,me))return WIN-s.n
 if(depth<=0)return evaluate(s,me)
 const opp=3-me
 // 对方有直接赢的点：只能去堵；两个以上就输定了
 let forced=-1,threats=0
 for(let c=0;c<W;c++)if(wins(s,c,opp)){threats++;forced=c}
 if(threats>1)return -(WIN-s.n-1)
 let best=-Infinity
 for(const c of forced>=0?[forced]:ORDER){
  if(!canPlay(s,c))continue
  play(s,c,me)
  const v=-negamax(s,opp,depth-1,-beta,-alpha)
  unplay(s,c,me)
  if(v>best){best=v;if(v>alpha){alpha=v;if(alpha>=beta)break}}
 }
 return best
}

// board：长度 42（第 c 列第 r 行 = c*6+r，r 从下往上），0 空 / 1 / 2；me：电脑执哪一方
function fromBoard(board){
 const s=create()
 // 按列从下往上重建；每颗子放进去时更新线上的计数
 for(let c=0;c<W;c++)for(let r=0;r<H;r++){
  const v=board[at(c,r)]
  if(!v)break
  play(s,c,v)
 }
 return s
}
function pick(board,me,level='normal',rand=Math.random,ms=320){
 const s=fromBoard(board),opp=3-me
 const legal=ORDER.filter(c=>canPlay(s,c))
 if(!legal.length)return -1
 // 1. 能赢就赢
 for(const c of legal)if(wins(s,c,me))return c
 // 2. 对方下一步能赢：堵上
 const threats=legal.filter(c=>wins(s,c,opp))
 if(level==='easy'){
  if(threats.length&&rand()<.75)return threats[0]
  // 简单：尽量不送对方「落在我上面就赢」的位置，其余靠近中间的随便挑
  const safe=legal.filter(c=>{
   play(s,c,me)
   const bad=wins(s,c,opp)
   unplay(s,c,me)
   return !bad
  })
  const pool=safe.length&&rand()<.8?safe:legal
  const weight=c=>4-Math.abs(c-3)
  let total=0
  for(const c of pool)total+=weight(c)
  let x=rand()*total
  for(const c of pool){x-=weight(c);if(x<0)return c}
  return pool[pool.length-1]
 }
 if(threats.length)return threats[0]
 const t0=now()
 deadline=t0+ms
 let best=legal[0],order=legal.slice()
 for(let depth=1;depth<=SIZE-s.n;depth++){
  try{
   const scored=[]
   let alpha=-Infinity
   for(const c of order){
    play(s,c,me)
    const v=-negamax(s,opp,depth-1,-Infinity,-alpha)
    unplay(s,c,me)
    scored.push([c,v])
    if(v>alpha)alpha=v
   }
   // 同分时靠中间的优先（sort 是稳定的，order 本来就是中间优先）
   scored.sort((p,q)=>q[1]-p[1])
   order=scored.map(x=>x[0])
   best=order[0]
   if(Math.abs(scored[0][1])>WIN/2)break // 胜负已定
  }catch(e){
   if(e!==TIMEOUT)throw e
   break
  }
  if(now()-t0>ms*.4)break
 }
 return best
}

return{W,H,at,create,play,unplay,canPlay,wins,replay,pick,fromBoard}
})()
if(typeof module!=='undefined')module.exports=Connect4AI
