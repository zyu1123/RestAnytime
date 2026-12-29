// 数织出题：纯逻辑，不依赖页面，可在 node 里直接测试。
// 做法：随机涂一张图 → 算出每行每列的提示 → 用“逐行推理”求解器验证能完全解开，解不开就换一张。
// 逐行推理只会填“必然如此”的格子，所以能解完就说明答案唯一，而且不需要猜。
const NonogramGen=(()=>{
"use strict"
// 可复现的随机数（同一个种子得到同一道题）
function rng(seed){
 let a=seed>>>0
 return ()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}
}
function randomSeed(){
 try{return crypto.getRandomValues(new Uint32Array(1))[0]}catch{return(Math.random()*4294967296)>>>0}
}

// 一条线的提示数字：连续涂色格的长度。只有值为 1 的格子算涂色。
function clue(line){
 const out=[]
 let run=0
 for(let i=0;i<line.length;i++){
  if(+line[i]===1)run++
  else if(run){out.push(run);run=0}
 }
 if(run)out.push(run)
 return out
}
// 整张图（长度 n*n，按行排列）的行提示和列提示
function clues(grid,n){
 const rows=[],cols=[]
 for(let r=0;r<n;r++){
  const line=[]
  for(let c=0;c<n;c++)line.push(grid[r*n+c])
  rows.push(clue(line))
 }
 for(let c=0;c<n;c++){
  const line=[]
  for(let r=0;r<n;r++)line.push(grid[r*n+c])
  cols.push(clue(line))
 }
 return{rows,cols}
}

// 推理一条线：0 未知，1 涂色，2 空白。
// 在所有与已知格相容的摆法中，每种摆法都涂色的格子定为 1，都空白的定为 2。
// 返回新确定的格子数；已知格与提示矛盾时返回 -1。
function solveLine(cl,line){
 const n=line.length,k=cl.length
 const twos=new Int16Array(n+1)
 for(let i=0;i<n;i++)twos[i+1]=twos[i]+(line[i]===2?1:0)
 // pre[j][i]：前 i 格恰好能放下前 j 段；suf[j][i]：后 i 格恰好能放下后 j 段
 const pre=[],suf=[]
 for(let j=0;j<=k;j++){pre.push(new Uint8Array(n+1));suf.push(new Uint8Array(n+1))}
 pre[0][0]=suf[0][0]=1
 for(let i=1;i<=n;i++){
  pre[0][i]=pre[0][i-1]&&line[i-1]!==1?1:0
  suf[0][i]=suf[0][i-1]&&line[n-i]!==1?1:0
 }
 for(let j=1;j<=k;j++){
  const a=cl[j-1],b=cl[k-j]
  for(let i=1;i<=n;i++){
   let ok=line[i-1]!==1&&pre[j][i-1]
   if(!ok&&i>=a&&twos[i]===twos[i-a]){
    const s=i-a
    ok=s===0?j===1:line[s-1]!==1&&pre[j-1][s-1]
   }
   pre[j][i]=ok?1:0
   ok=line[n-i]!==1&&suf[j][i-1]
   if(!ok&&i>=b&&twos[n-i+b]===twos[n-i]){
    ok=i===b?j===1:line[n-i+b]!==1&&suf[j-1][i-b-1]
   }
   suf[j][i]=ok?1:0
  }
 }
 if(!pre[k][n])return -1
 const fill=new Uint8Array(n),empty=new Uint8Array(n)
 for(let b=0;b<k;b++){
  const len=cl[b]
  for(let s=0;s+len<=n;s++){
   const e=s+len
   if(twos[e]!==twos[s])continue
   if(!(s===0?b===0:line[s-1]!==1&&pre[b][s-1]))continue
   if(!(e===n?b===k-1:line[e]!==1&&suf[k-1-b][n-e-1]))continue
   for(let i=s;i<e;i++)fill[i]=1
  }
 }
 for(let i=0;i<n;i++){
  if(line[i]===1)continue
  for(let j=0;j<=k;j++)if(pre[j][i]&&suf[k-j][n-i-1]){empty[i]=1;break}
 }
 let changed=0
 for(let i=0;i<n;i++){
  if(line[i])continue
  if(fill[i]&&!empty[i]){line[i]=1;changed++}
  else if(empty[i]&&!fill[i]){line[i]=2;changed++}
 }
 return changed
}

// 只用逐行推理解整张图。solved 为 true 表示不用猜就能解完。
function solve(rows,cols){
 const h=rows.length,w=cols.length,grid=new Uint8Array(w*h)
 const dirty=new Uint8Array(h+w).fill(1),queue=[]
 for(let i=0;i<h+w;i++)queue.push(i)
 const line=new Array(Math.max(w,h))
 while(queue.length){
  const u=queue.shift()
  dirty[u]=0
  const isRow=u<h,idx=isRow?u:u-h,len=isRow?w:h
  line.length=len
  for(let i=0;i<len;i++)line[i]=isRow?grid[idx*w+i]:grid[i*w+idx]
  const before=line.slice()
  const got=solveLine(isRow?rows[idx]:cols[idx],line)
  if(got<0)return{solved:false,grid,contradiction:true}
  if(!got)continue
  for(let i=0;i<len;i++){
   if(line[i]===before[i])continue
   if(isRow)grid[idx*w+i]=line[i];else grid[i*w+idx]=line[i]
   const cross=isRow?h+i:i
   if(!dirty[cross]){dirty[cross]=1;queue.push(cross)}
  }
 }
 let left=0
 for(let i=0;i<grid.length;i++)if(!grid[i])left++
 return{solved:left===0,grid,left}
}

// 生成一道 n×n 的题。solution 是长度 n*n 的 0/1 数组。
function generate(n=10,seed=randomSeed()){
 const rand=rng(seed)
 for(let tries=1;;tries++){
  const density=.55+rand()*.05,solution=new Array(n*n)
  for(let i=0;i<n*n;i++)solution[i]=rand()<density?1:0
  const cl=clues(solution,n)
  // 不要空行空列：整行都是空白太无聊
  if(cl.rows.some(c=>!c.length)||cl.cols.some(c=>!c.length))continue
  if(solve(cl.rows,cl.cols).solved)return{n,solution,rows:cl.rows,cols:cl.cols,seed,tries}
 }
}
return{generate,solve,solveLine,clue,clues}
})()
if(typeof module!=='undefined')module.exports=NonogramGen
