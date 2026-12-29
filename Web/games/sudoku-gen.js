// 数独出题：纯逻辑，不依赖页面，可在 node 里直接测试。
// 做法：随机填出一个完整答案 → 成对挖空 → 每挖一次都用“人类解法”验证仍可解（因此必然唯一解）。
const SudokuGen=(()=>{
"use strict"
const R=[],C=[],B=[],PEERS=[]
const U=Array.from({length:27},()=>[]) // 0-8 行，9-17 列，18-26 宫
for(let i=0;i<81;i++){
 R[i]=i/9|0;C[i]=i%9;B[i]=(R[i]/3|0)*3+(C[i]/3|0)
 U[R[i]].push(i);U[9+C[i]].push(i);U[18+B[i]].push(i)
}
for(let i=0;i<81;i++){
 const s=new Set([...U[R[i]],...U[9+C[i]],...U[18+B[i]]]);s.delete(i);PEERS[i]=[...s]
}
const ALL=0x3FE
const bits=m=>{let n=0;while(m){m&=m-1;n++}return n}
const digit=m=>31-Math.clz32(m)

// 可复现的随机数（同一个种子得到同一道题）
function rng(seed){
 let a=seed>>>0
 return ()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}
}
function shuffle(a,rand){
 for(let i=a.length-1;i>0;i--){const j=rand()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}
 return a
}

// 回溯求解，最多数到 limit 个解。rand 存在时按随机顺序尝试数字（用来生成随机终盘）。
function solve(grid,limit=2,rand=null){
 const g=grid.slice(),rows=new Int32Array(9),cols=new Int32Array(9),boxes=new Int32Array(9)
 for(let i=0;i<81;i++)if(g[i]){
  const b=1<<g[i]
  if((rows[R[i]]|cols[C[i]]|boxes[B[i]])&b)return{count:0,solution:null}
  rows[R[i]]|=b;cols[C[i]]|=b;boxes[B[i]]|=b
 }
 let count=0,solution=null
 const order=[1,2,3,4,5,6,7,8,9]
 ;(function go(){
  let best=-1,mask=0,n=10
  for(let i=0;i<81;i++)if(!g[i]){
   const m=ALL&~(rows[R[i]]|cols[C[i]]|boxes[B[i]]),k=bits(m)
   if(!k)return
   if(k<n){n=k;best=i;mask=m;if(k===1)break}
  }
  if(best<0){count++;if(!solution)solution=g.slice();return}
  const ds=rand?shuffle(order.slice(),rand):order
  for(const d of ds){
   const b=1<<d
   if(!(mask&b))continue
   g[best]=d;rows[R[best]]|=b;cols[C[best]]|=b;boxes[B[best]]|=b
   go()
   g[best]=0;rows[R[best]]&=~b;cols[C[best]]&=~b;boxes[B[best]]&=~b
   if(count>=limit)return
  }
 })()
 return{count,solution}
}

// 用人类解法求解并评级：0 唯一余数，1 排除法（隐性唯一），2 区块排除 / 数对。
function grade(puzzle,maxLevel=2){
 const g=puzzle.slice(),cand=new Int32Array(81)
 let left=0,level=0
 for(let i=0;i<81;i++)if(!g[i]){
  let m=ALL
  for(const p of PEERS[i])if(g[p])m&=~(1<<g[p])
  cand[i]=m;left++
 }
 const place=(i,d)=>{g[i]=d;cand[i]=0;left--;const b=~(1<<d);for(const p of PEERS[i])cand[p]&=b}
 const locked=()=>{
  let hit=false
  for(let d=1;d<=9;d++){
   const b=1<<d
   for(let u=0;u<27;u++){
    const cells=U[u].filter(i=>cand[i]&b)
    if(cells.length<2)continue
    if(u>=18){
     const r=R[cells[0]],c=C[cells[0]]
     if(cells.every(i=>R[i]===r))for(const i of U[r])if(B[i]!==u-18&&cand[i]&b){cand[i]&=~b;hit=true}
     if(cells.every(i=>C[i]===c))for(const i of U[9+c])if(B[i]!==u-18&&cand[i]&b){cand[i]&=~b;hit=true}
    }else{
     const bx=B[cells[0]]
     if(cells.every(i=>B[i]===bx))for(const i of U[18+bx])if(!U[u].includes(i)&&cand[i]&b){cand[i]&=~b;hit=true}
    }
   }
  }
  return hit
 }
 const pairs=()=>{
  let hit=false
  for(const unit of U)for(let x=0;x<9;x++){
   const a=unit[x],m=cand[a]
   if(bits(m)!==2)continue
   for(let y=x+1;y<9;y++){
    const c=unit[y]
    if(cand[c]!==m)continue
    for(const i of unit)if(i!==a&&i!==c&&cand[i]&m){cand[i]&=~m;hit=true}
   }
  }
  return hit
 }
 while(left){
  let moved=false
  for(let i=0;i<81;i++)if(!g[i]){
   const m=cand[i]
   if(!m)return{solved:false,level}
   if(!(m&(m-1))){place(i,digit(m));moved=true}
  }
  if(moved)continue
  for(const unit of U)for(let d=1;d<=9;d++){
   const b=1<<d
   let n=0,at=-1
   for(const i of unit)if(cand[i]&b){n++;at=i}
   if(n===1){place(at,d);moved=true}
  }
  if(moved){if(level<1)level=1;continue}
  if(maxLevel>=2&&(locked()||pairs())){level=2;continue}
  return{solved:false,level}
 }
 return{solved:true,level}
}

// 难度：目标提示数 + 允许用到的解法
const LEVELS={
 easy:{clues:40,maxLevel:1},
 medium:{clues:32,maxLevel:1},
 hard:{clues:26,maxLevel:2},
}
function randomSeed(){
 try{return crypto.getRandomValues(new Uint32Array(1))[0]}catch{return(Math.random()*4294967296)>>>0}
}
function generate(diff='easy',seed=randomSeed()){
 const cfg=LEVELS[diff]||LEVELS.easy,rand=rng(seed),hard=cfg.maxLevel===2
 const rank=c=>(hard&&c.level<2?100:0)+c.clues
 let best=null
 for(let attempt=0;attempt<40;attempt++){
  const solution=solve(new Array(81).fill(0),1,rand).solution,p=solution.slice()
  let clues=81
  // 中心对称地成对挖空，盘面更好看
  for(const i of shuffle(Array.from({length:41},(_,k)=>k),rand)){
   if(clues<=cfg.clues)break
   const j=80-i,a=p[i],b=p[j]
   p[i]=p[j]=0
   if(grade(p,cfg.maxLevel).solved)clues-=i===j?1:2
   else{p[i]=a;p[j]=b}
  }
  const made={puzzle:p,solution,clues,level:grade(p,cfg.maxLevel).level,seed,diff}
  if(hard?made.level===2&&clues<=30:clues<=cfg.clues+2)return made
  if(!best||rank(made)<rank(best))best=made
 }
 return best
}
return{generate,solve,grade,PEERS,LEVELS}
})()
if(typeof module!=='undefined')module.exports=SudokuGen
