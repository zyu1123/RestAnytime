// 围棋规则：纯逻辑，不依赖页面，可在 node 里直接测试。
// 提子、禁止自杀、简单劫（不能立刻提回单个子）、停一手；数子用中国规则（子 + 围住的空点），白贴 7.5。
const GoRules=(()=>{
"use strict"
const KOMI=7.5
const STARS={9:[[2,2],[6,2],[4,4],[2,6],[6,6]],13:[[3,3],[9,3],[6,6],[3,9],[9,9]]}
const NB={}
// 每个点的上下左右邻点
function nbrs(n){
 if(NB[n])return NB[n]
 const out=[]
 for(let i=0;i<n*n;i++){
  const x=i%n,y=i/n|0,a=[]
  if(x>0)a.push(i-1)
  if(x<n-1)a.push(i+1)
  if(y>0)a.push(i-n)
  if(y<n-1)a.push(i+n)
  out.push(a)
 }
 return NB[n]=out
}
// 一块棋：和 i 相连的同色子，以及它们的气
function group(b,n,i){
 const c=b[i],nb=nbrs(n),stones=[i],libs=new Set(),seen=new Set([i])
 for(let k=0;k<stones.length;k++)for(const j of nb[stones[k]]){
  if(b[j]===0)libs.add(j)
  else if(b[j]===c&&!seen.has(j)){seen.add(j);stones.push(j)}
 }
 return{stones,libs}
}
// 新棋局：turn 1 黑 / 2 白；ko 是这一手不能下的劫点（-1 没有）；caps[1] 黑提的子数，caps[2] 白提的
function create(n){
 return{n,b:new Int8Array(n*n),turn:1,ko:-1,caps:[0,0,0],passes:0,moves:[],last:-1}
}
// 下一手（i=-1 表示停一手）。不合法时返回 {ok:false,why}，棋盘不变
function play(s,i){
 const n=s.n,b=s.b,me=s.turn,op=3-me
 if(i===-1){
  s.ko=-1;s.passes++;s.turn=op;s.moves.push(-1);s.last=-1
  return{ok:true,captured:[]}
 }
 if(!Number.isInteger(i)||i<0||i>=n*n)return{ok:false,why:'range'}
 if(b[i])return{ok:false,why:'occupied'}
 if(i===s.ko)return{ok:false,why:'ko'}
 b[i]=me
 const captured=[]
 for(const j of nbrs(n)[i])if(b[j]===op){
  const g=group(b,n,j)
  if(!g.libs.size)for(const k of g.stones){b[k]=0;captured.push(k)}
 }
 const mine=group(b,n,i)
 if(!mine.libs.size){b[i]=0;return{ok:false,why:'suicide'}}
 // 单子提单子、提完只剩一口气（就是刚提掉的那点）：对方下一手不能马上提回
 s.ko=captured.length===1&&mine.stones.length===1&&mine.libs.size===1?captured[0]:-1
 s.caps[me]+=captured.length
 s.passes=0;s.turn=op;s.moves.push(i);s.last=i
 return{ok:true,captured}
}
// 按棋谱重放；遇到不合法的一手就停下（坏存档不至于出错）
function replay(n,moves){
 const s=create(n)
 if(Array.isArray(moves))for(const m of moves){
  if(!Number.isInteger(m)||!play(s,m).ok)break
 }
 return s
}
// 数子：dead 里的子当作被提掉；空点只挨着一种颜色就归那一方。返回双方子数和每个空点的归属
function score(n,b,dead){
 const v=Array.from(b,(c,i)=>dead&&dead.has(i)?0:c)
 const owner=new Int8Array(n*n),seen=new Uint8Array(n*n),nb=nbrs(n)
 let black=0,white=0
 for(let i=0;i<n*n;i++){
  if(v[i]===1)black++
  else if(v[i]===2)white++
 }
 for(let i=0;i<n*n;i++){
  if(v[i]||seen[i])continue
  const region=[i];let touch=0
  seen[i]=1
  for(let k=0;k<region.length;k++)for(const j of nb[region[k]]){
   if(v[j])touch|=v[j]
   else if(!seen[j]){seen[j]=1;region.push(j)}
  }
  if(touch===1||touch===2){
   for(const j of region)owner[j]=touch
   if(touch===1)black+=region.length;else white+=region.length
  }
 }
 return{black,white,owner,diff:black-white-KOMI}
}

return{KOMI,STARS,nbrs,group,create,play,replay,score}
})()
if(typeof module!=='undefined')module.exports=GoRules
