// 点灯：出题和求解。纯逻辑，不依赖页面，可在 node 里直接测试。
// 盘面是 n×n 个 0/1（1 = 亮）。按一格会切换它和上下左右四格。
// 按两次等于没按，按的先后也无所谓，所以“怎么按”就是在 GF(2) 上解一个线性方程组；
// 方程组的解不唯一时（4×4、5×5 会这样），把零空间里的组合都试一遍，取按得最少的那组。
const LightsGen=(()=>{
"use strict"
function press(b,n,i){
 const r=i/n|0,c=i%n
 b[i]^=1
 if(r>0)b[i-n]^=1
 if(r<n-1)b[i+n]^=1
 if(c>0)b[i-1]^=1
 if(c<n-1)b[i+1]^=1
}
// 化简后的矩阵按尺寸缓存：E 是行变换，R 是化简结果，pivots[行]=主元列，free 是自由变量
const cache={}
function prep(n){
 if(cache[n])return cache[n]
 const N=n*n,A=[],E=[]
 for(let i=0;i<N;i++){
  const row=new Uint8Array(N),e=new Uint8Array(N)
  const b=new Uint8Array(N)
  press(b,n,i) // 对称矩阵：第 i 行 = 按第 i 格影响到哪些格
  row.set(b);e[i]=1
  A.push(row);E.push(e)
 }
 const pivots=[]
 let r=0
 for(let c=0;c<N&&r<N;c++){
  let p=r
  while(p<N&&!A[p][c])p++
  if(p===N)continue
  ;[A[p],A[r]]=[A[r],A[p]];[E[p],E[r]]=[E[r],E[p]]
  for(let k=0;k<N;k++)if(k!==r&&A[k][c]){
   for(let x=0;x<N;x++){A[k][x]^=A[r][x];E[k][x]^=E[r][x]}
  }
  pivots.push(c);r++
 }
 const isPivot=new Uint8Array(N)
 for(const c of pivots)isPivot[c]=1
 const free=[]
 for(let c=0;c<N;c++)if(!isPivot[c])free.push(c)
 // 零空间的基：每个自由变量取 1，主元变量跟着定
 const basis=free.map(f=>{
  const v=new Uint8Array(N)
  v[f]=1
  pivots.forEach((c,row)=>{if(A[row][f])v[c]=1})
  return v
 })
 return cache[n]={N,A,E,pivots,basis}
}
// 最少要按哪几格才能全灭。返回格子编号的数组；解不开时返回 null
function solve(board,n){
 const {N,E,pivots,basis}=prep(n)
 const y=new Uint8Array(N)
 for(let r=0;r<N;r++){
  let s=0
  for(let x=0;x<N;x++)if(E[r][x]&&board[x])s^=1
  y[r]=s
 }
 for(let r=pivots.length;r<N;r++)if(y[r])return null
 const x0=new Uint8Array(N)
 pivots.forEach((c,r)=>{x0[c]=y[r]})
 let best=null,bestW=Infinity
 for(let m=0;m<1<<basis.length;m++){
  const x=x0.slice()
  basis.forEach((v,k)=>{if(m>>k&1)for(let i=0;i<N;i++)x[i]^=v[i]})
  let w=0
  for(let i=0;i<N;i++)w+=x[i]
  if(w<bestW){bestW=w;best=x}
 }
 const out=[]
 for(let i=0;i<N;i++)if(best[i])out.push(i)
 return out
}
// 最少几步的门槛：太容易的题重出
const MIN={4:4,5:6,6:8}
// 从全灭的盘面随机按若干格得到题目，所以一定解得开
function generate(n,rnd=Math.random){
 const N=n*n
 for(;;){
  const b=new Uint8Array(N),k=Math.round(N*.3+rnd()*N*.2)
  const cells=Array.from({length:N},(_,i)=>i)
  for(let i=0;i<k;i++){
   const j=i+Math.floor(rnd()*(N-i))
   ;[cells[i],cells[j]]=[cells[j],cells[i]]
   press(b,n,cells[i])
  }
  const sol=solve(b,n)
  if(sol&&sol.length>=(MIN[n]||n))return{board:b,min:sol.length}
 }
}
return{press,solve,generate}
})()
if(typeof module!=='undefined')module.exports=LightsGen
