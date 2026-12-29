// 黑白棋规则和电脑棋手：纯逻辑，不依赖页面，可在 node 里直接测试。
// 棋盘是长度 64 的数组（行 × 8 + 列），0 空 / 1 黑（先手）/ 2 白。
// 「普通」：α-β 搜索（行动力 + 位置权重），最后 12 个空位以内算到终局；「简单」：带点随机的贪心。
const OthelloAI=(()=>{
"use strict"
const N=8,NN=64
// 每格往 8 个方向的射线（只留长度 ≥ 2 的，长度 1 的方向不可能夹住子）
const RAYS=[]
for(let i=0;i<NN;i++){
 const x=i%N,y=i/N|0,list=[]
 for(const [dx,dy] of [[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]]){
  const ray=[]
  for(let cx=x+dx,cy=y+dy;cx>=0&&cy>=0&&cx<N&&cy<N;cx+=dx,cy+=dy)ray.push(cy*N+cx)
  if(ray.length>=2)list.push(ray)
 }
 RAYS.push(list)
}
function start(){
 const b=new Int8Array(NN)
 b[27]=b[36]=2;b[28]=b[35]=1
 return b
}
function canMove(b,i,me){
 if(b[i])return false
 const opp=3-me
 for(const ray of RAYS[i]){
  if(b[ray[0]]!==opp)continue
  for(let k=1;k<ray.length;k++){
   const v=b[ray[k]]
   if(v===me)return true
   if(v!==opp)break
  }
 }
 return false
}
function moves(b,me){
 const out=[]
 for(let i=0;i<NN;i++)if(!b[i]&&canMove(b,i,me))out.push(i)
 return out
}
function mobility(b,me){
 let n=0
 for(let i=0;i<NN;i++)if(!b[i]&&canMove(b,i,me))n++
 return n
}
// 落子并翻转；翻转的格子压进 stack，返回翻了几颗（0 表示不合法，棋盘不变）
const STACK=new Int8Array(64*64)
let sp=0
function apply(b,i,me){
 if(b[i])return 0
 const opp=3-me,base=sp
 for(const ray of RAYS[i]){
  let k=0
  while(k<ray.length&&b[ray[k]]===opp)k++
  if(k>0&&k<ray.length&&b[ray[k]]===me)for(let j=0;j<k;j++){b[ray[j]]=me;STACK[sp++]=ray[j]}
 }
 const n=sp-base
 if(n)b[i]=me
 return n
}
function undo(b,i,n,me){
 const opp=3-me
 for(let k=0;k<n;k++)b[STACK[--sp]]=opp
 b[i]=0
}
// 不改棋盘：这一手会翻哪些子
function flips(b,i,me){
 const out=[]
 if(b[i])return out
 const opp=3-me
 for(const ray of RAYS[i]){
  let k=0
  while(k<ray.length&&b[ray[k]]===opp)k++
  if(k>0&&k<ray.length&&b[ray[k]]===me)for(let j=0;j<k;j++)out.push(ray[j])
 }
 return out
}
function count(b){
 let x=0,o=0
 for(let i=0;i<NN;i++){if(b[i]===1)x++;else if(b[i]===2)o++}
 return [x,o]
}

// ---------- 整局重放：给界面用 ----------
// moves 是落子位置的列表，「跳过」不记，重放时自动推出来。遇到不合法的一手就停下。
// 返回棋盘、每一手是谁下的、现在轮到谁、刚才谁被跳过、是否结束
function replay(list){
 const b=start(),who=[]
 let turn=1,skipped=0,over=false
 const step=()=>{
  skipped=0
  if(mobility(b,turn))return
  if(mobility(b,3-turn)){skipped=turn;turn=3-turn;return}
  over=true
 }
 for(const m of list){
  if(over||!Number.isInteger(m)||m<0||m>=NN||!canMove(b,m,turn))break
  apply(b,m,turn);sp=0
  who.push(turn)
  turn=3-turn
  step()
 }
 const [x,o]=count(b)
 return{board:b,who,turn,skipped,over,count:[x,o],winner:over?(x>o?1:o>x?2:3):0}
}

// ---------- 评估 ----------
const W=[
 100,-20,10, 5, 5,10,-20,100,
 -20,-50,-2,-2,-2,-2,-50,-20,
  10, -2, 1, 1, 1, 1, -2, 10,
   5, -2, 1, 0, 0, 1, -2,  5,
   5, -2, 1, 0, 0, 1, -2,  5,
  10, -2, 1, 1, 1, 1, -2, 10,
 -20,-50,-2,-2,-2,-2,-50,-20,
 100,-20,10, 5, 5,10,-20,100]
// 角上已经有子时，旁边的 X / C 位不再危险
const CORNERS=[[0,[1,8,9]],[7,[6,15,14]],[56,[57,48,49]],[63,[62,55,54]]]
function evaluate(b,me){
 const opp=3-me
 let s=0,mine=0,theirs=0
 for(let i=0;i<NN;i++){
  const v=b[i]
  if(v===me){s+=W[i];mine++}
  else if(v===opp){s-=W[i];theirs++}
 }
 for(const [c,near] of CORNERS)if(b[c]){
  for(const k of near){
   if(b[k]===me)s-=W[k];else if(b[k]===opp)s+=W[k]
  }
 }
 const mm=mobility(b,me),om=mobility(b,opp)
 s+=(mm-om)*8
 if(!om&&mm)s+=20
 // 子很多的时候才开始看子数
 const filled=mine+theirs
 if(filled>50)s+=(mine-theirs)*(filled-50)
 return s
}
const BIG=1e6
function final(b,me){
 let d=0
 for(let i=0;i<NN;i++){if(b[i]===me)d++;else if(b[i])d--}
 return d>0?BIG+d:d<0?-BIG+d:0
}

// ---------- 搜索 ----------
const TIMEOUT={}
let deadline=0,nodes=0
const now=typeof performance!=='undefined'?()=>performance.now():()=>Date.now()
function tick(){if((++nodes&1023)===0&&now()>deadline)throw TIMEOUT}
// 好位置先搜，剪枝更多
function ordered(b,me){
 const ms=moves(b,me)
 return ms.sort((p,q)=>W[q]-W[p])
}
function search(b,me,depth,alpha,beta,passed){
 tick()
 if(depth<=0)return evaluate(b,me)
 const ms=ordered(b,me)
 if(!ms.length){
  if(passed)return final(b,me)
  return -search(b,3-me,depth-1,-beta,-alpha,true)
 }
 let best=-Infinity
 for(const m of ms){
  const n=apply(b,m,me)
  const v=-search(b,3-me,depth-1,-beta,-alpha,false)
  undo(b,m,n,me)
  if(v>best){best=v;if(v>alpha){alpha=v;if(alpha>=beta)break}}
 }
 return best
}
// 终局精确计算：分数就是最后的子数差
function solve(b,me,alpha,beta,passed,empties){
 tick()
 if(!empties)return diffOf(b,me)
 let any=false,best=-Infinity
 // 空位少的时候，直接按「对方下一步可走的点少」排序太贵，按位置权重就够了
 const list=[]
 for(let i=0;i<NN;i++)if(!b[i]&&canMove(b,i,me))list.push(i)
 if(empties>6)list.sort((p,q)=>W[q]-W[p])
 for(const m of list){
  any=true
  const n=apply(b,m,me)
  const v=-solve(b,3-me,-beta,-alpha,false,empties-1)
  undo(b,m,n,me)
  if(v>best){best=v;if(v>alpha){alpha=v;if(alpha>=beta)break}}
 }
 if(!any){
  if(passed)return diffOf(b,me)
  return -solve(b,3-me,-beta,-alpha,true,empties)
 }
 return best
}
function diffOf(b,me){
 let d=0,e=0
 for(let i=0;i<NN;i++){if(b[i]===me)d++;else if(b[i])d--;else e++}
 // 正式规则：空位算给赢的一方
 return d>0?d+e:d<0?d-e:0
}

// ---------- 选点 ----------
// board：长度 64；me：电脑执哪一方；level：'easy' | 'normal'；ms：思考时间上限（毫秒）
function pick(board,me,level='normal',rand=Math.random,ms=320){
 const b=Int8Array.from(board)
 sp=0
 const list=moves(b,me)
 if(!list.length)return -1
 if(list.length===1)return list[0]
 if(level==='easy'){
  // 简单：只看一步（走完之后的局面好不好），加点随机，偶尔乱走
  if(rand()<.1)return list[rand()*list.length|0]
  let best=list[0],bs=-Infinity
  for(const m of list){
   const n=apply(b,m,me)
   const s=evaluate(b,me)+rand()*40
   undo(b,m,n,me)
   if(s>bs){bs=s;best=m}
  }
  return best
 }
 const t0=now()
 deadline=t0+ms
 let empties=0
 for(let i=0;i<NN;i++)if(!b[i])empties++
 // 超时会从搜索深处直接跳出来，棋盘来不及复原：重新拷一份
 const reset=()=>{b.set(board);sp=0}
 // 先用浅层搜索得到一个保底的答案，再逐层加深
 let best=list[0]
 let rootOrder=list.slice().sort((p,q)=>W[q]-W[p])
 const endgame=empties<=ENDGAME
 for(let depth=1;depth<=(endgame?3:empties);depth++){
  try{
   const scored=[]
   let alpha=-Infinity
   for(const m of rootOrder){
    const n=apply(b,m,me)
    const v=-search(b,3-me,depth-1,-Infinity,-alpha,false)
    undo(b,m,n,me)
    scored.push([m,v])
    if(v>alpha)alpha=v
   }
   scored.sort((p,q)=>q[1]-p[1])
   rootOrder=scored.map(s=>s[0])
   best=rootOrder[0]
   if(Math.abs(scored[0][1])>=BIG)break // 已经算到终局
  }catch(e){
   if(e!==TIMEOUT)throw e
   reset()
   break
  }
  if(now()-t0>ms*.45)break // 下一层多半来不及，省下时间
 }
 // 残局：空位不多时直接算到底，拿最多的子
 if(endgame){
  try{
   let alpha=-Infinity,bm=-1
   for(const m of rootOrder){
    const n=apply(b,m,me)
    const v=-solve(b,3-me,-65,-alpha,false,empties-1)
    undo(b,m,n,me)
    if(v>alpha){alpha=v;bm=m}
   }
   if(bm>=0)best=bm
   lastSolved=true
  }catch(e){
   if(e!==TIMEOUT)throw e
   reset()
   lastSolved=false
  }
 }
 return best
}
const ENDGAME=12
let lastSolved=false

return{N,NN,start,moves,canMove,apply:(b,i,me)=>{const n=apply(b,i,me);sp=0;return n},flips,count,replay,pick,evaluate,
 solved:()=>lastSolved,exact:(board,me)=>{const b=Int8Array.from(board);let e=0;for(let i=0;i<NN;i++)if(!b[i])e++;deadline=Infinity;sp=0;return solve(b,me,-65,65,false,e)}}
})()
if(typeof module!=='undefined')module.exports=OthelloAI
