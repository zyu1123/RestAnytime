// 点格棋规则和电脑棋手：纯逻辑，不依赖页面，可在 node 里直接测试。
// n×n 个格子、(n+1)×(n+1) 个点。线的编号：先横线（第 r 行点之间，r*n+c），再竖线（HN + r*(n+1)+c）。
// 「简单」：能吃就吃，否则乱画；「普通」：能吃就吃，不送第三条边，没有安全的线时先送最短的链，
// 并在收长链时按「控制权」决定要不要留下最后两格（送两格换先手，让对方去开下一条长链）。
const DotsAI=(()=>{
"use strict"
const GEO={}
function geo(n){
 if(GEO[n])return GEO[n]
 const HN=(n+1)*n,L=2*HN,B=n*n
 const adj=[],ends=[],sides=Array.from({length:B},()=>[])
 for(let r=0;r<=n;r++)for(let c=0;c<n;c++){
  const id=r*n+c,a=r>0?(r-1)*n+c:-1,b=r<n?r*n+c:-1
  adj[id]=[a,b];ends[id]=[r,c,r,c+1]
 }
 for(let r=0;r<n;r++)for(let c=0;c<=n;c++){
  const id=HN+r*(n+1)+c,a=c>0?r*n+c-1:-1,b=c<n?r*n+c:-1
  adj[id]=[a,b];ends[id]=[r,c,r+1,c]
 }
 for(let id=0;id<L;id++)for(const b of adj[id])if(b>=0)sides[b].push(id)
 return GEO[n]={n,HN,L,B,adj,ends,sides}
}

// ---------- 局面 ----------
function create(n){
 const g=geo(n)
 return{n,g,lines:new Uint8Array(g.L),cnt:new Uint8Array(g.B),owner:new Uint8Array(g.B),score:[0,0,0],left:g.B}
}
// 画一条线，返回这一笔围成了几个格子（0 就换人）
function draw(s,id,p){
 s.lines[id]=p
 let k=0
 for(const b of s.g.adj[id])if(b>=0&&++s.cnt[b]===4){s.owner[b]=p;s.score[p]++;s.left--;k++}
 return k
}
// list 是画线的顺序；遇到不合法的就停下。返回局面、每一笔是谁画的、现在轮到谁
function replay(n,list){
 const s=create(n),who=[]
 let turn=1
 for(const id of list){
  if(!s.left||!Number.isInteger(id)||id<0||id>=s.g.L||s.lines[id])break
  const k=draw(s,id,turn)
  who.push(turn)
  if(!k)turn=3-turn
 }
 const over=!s.left
 return{s,who,turn,over,winner:over?(s.score[1]>s.score[2]?1:s.score[2]>s.score[1]?2:3):0}
}
function fromLines(n,lines){
 const s=create(n)
 for(let id=0;id<s.g.L;id++)if(lines[id])draw(s,id,lines[id])
 return s
}

// ---------- 电脑 ----------
const capturing=(s,id)=>s.g.adj[id].some(b=>b>=0&&s.cnt[b]===3)
const safe=(s,id)=>s.g.adj[id].every(b=>b<0||s.cnt[b]<2)
// 从一个三边格出发，顺着链往下走：返回会被吃掉的格子、依次要画的线、链的另一头是什么
// end：'ground' 边界 / 'junction' 还有好几条边没画的格子 / 'capt' 另一头也是三边格（两头都能吃）
function trace(s,start){
 const {adj,sides}=s.g
 const boxes=[start],lines=[]
 let cur=start,via=sides[start].find(l=>!s.lines[l])
 for(;;){
  lines.push(via)
  const [a,b]=adj[via],next=a===cur?b:a
  if(next<0)return{boxes,lines,end:'ground'}
  const d=s.cnt[next]
  if(d===3){boxes.push(next);return{boxes,lines,end:'capt'}}
  if(d!==2)return{boxes,lines,end:'junction'}
  boxes.push(next)
  const v=via
  via=sides[next].find(l=>!s.lines[l]&&l!==v)
  cur=next
 }
}
// 拿到控制权（对方被迫一条条去开链）以后大约能净赚几格：
// 长链每条要送对方 2 格、环要送 4 格，最后一条不用送。短链（1、2 格）不计。
function controlValue(s,skip){
 const {B,sides,adj}=s.g
 const seen=new Uint8Array(B)
 let total=0,chains=0,loops=0
 for(let b0=0;b0<B;b0++){
  if(s.cnt[b0]===4||skip.has(b0)||seen[b0])continue
  const comp=[b0]
  seen[b0]=1
  let ground=0,maxDeg=0,minDeg=4
  for(let k=0;k<comp.length;k++){
   const b=comp[k]
   let deg=0
   for(const l of sides[b]){
    if(s.lines[l])continue
    const [x,y]=adj[l],o=x===b?y:x
    if(o<0){deg++;ground++;continue}
    if(skip.has(o))continue
    deg++
    if(!seen[o]){seen[o]=1;comp.push(o)}
   }
   maxDeg=Math.max(maxDeg,deg);minDeg=Math.min(minDeg,deg)
  }
  if(maxDeg===2&&minDeg===2&&!ground&&comp.length>=4){loops++;total+=comp.length}
  else if(comp.length>=3){chains++;total+=comp.length}
 }
 if(!chains&&!loops)return -Infinity
 return total-4*chains-8*loops+(chains?4:8)
}
// 我画了 id 之后，对方一口气最多能吃几格
function giveaway(s,id){
 const t={g:s.g,lines:s.lines.slice(),cnt:s.cnt.slice(),owner:s.owner.slice(),score:[0,0,0],left:s.left}
 draw(t,id,1)
 let got=0
 for(let again=true;again;){
  again=false
  for(let l=0;l<t.g.L;l++)if(!t.lines[l]&&capturing(t,l)){got+=draw(t,l,2);again=true}
 }
 return got
}
function pick(n,lines,me,level='normal',rand=Math.random){
 const s=fromLines(n,lines),{L,B,adj}=s.g
 const free=[]
 for(let l=0;l<L;l++)if(!s.lines[l])free.push(l)
 if(!free.length)return -1
 const caps=free.filter(l=>capturing(s,l))
 const any=list=>list[rand()*list.length|0]
 if(level==='easy')return caps.length?any(caps):any(free)
 const safes=free.filter(l=>!capturing(s,l)&&safe(s,l))
 if(caps.length){
  if(safes.length)return any(caps)
  // 收官：先吃不用拿主意的，最后一段再决定要不要留两格（环留四格）
  const seqs=[],keys=new Set()
  for(let b=0;b<B;b++)if(s.cnt[b]===3){
   const t=trace(s,b),key=Math.min(...t.boxes)
   if(keys.has(key))continue
   keys.add(key);seqs.push(t)
  }
  const choice=t=>t.end==='capt'?t.boxes.length===4:t.boxes.length===2
  const plain=seqs.find(t=>!choice(t))
  if(plain)return plain.lines[0]
  if(seqs.length>1)return seqs[0].lines[0]
  const t=seqs[0],cv=controlValue(s,new Set(t.boxes))
  // level 'greedy' 只在测试里用：一律吃光，用来对比「留两格」有没有用
  return level!=='greedy'&&cv>(t.end==='capt'?4:2)?t.lines[1]:t.lines[0]
 }
 if(safes.length)return any(safes)
 // 没有安全的线：送得最少的那条；一样多时优先从中间切开（对方就没法反过来留两格给我）
 let best=[],bn=Infinity,bt=-1
 for(const l of free){
  const k=giveaway(s,l),tie=adj[l].filter(b=>b>=0&&s.cnt[b]===2).length
  if(k<bn||k===bn&&tie>bt){bn=k;bt=tie;best=[l]}
  else if(k===bn&&tie===bt)best.push(l)
 }
 return any(best)
}

return{geo,create,draw,replay,pick,fromLines,trace,controlValue}
})()
if(typeof module!=='undefined')module.exports=DotsAI
