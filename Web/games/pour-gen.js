// 倒水排序：出题和求解。纯逻辑，不依赖页面，可在 node 里直接测试。
// 一根管子是一个字符串，从下往上，每个字母是一层颜色（a 是第 0 种）。每根管子最多 4 层。
// 出题：把每种颜色的 4 层打乱装进管子，再加 2 根空管；用深度优先搜索（记住见过的局面）确认解得开才拿出来。
const PourGen=(()=>{
"use strict"
const CAP=4
const DIFFS={easy:{colors:4,empty:2},normal:{colors:7,empty:2},hard:{colors:10,empty:2}}
const top=t=>t[t.length-1]
// 顶上同色连着几层
function run(t){
 let n=0
 for(let i=t.length-1;i>=0&&t[i]===t[t.length-1];i--)n++
 return n
}
const full=t=>t.length===CAP&&run(t)===CAP
// 从 i 倒进 j 能倒几层；0 表示不能倒（j 满了、颜色不同、i 是空的）
function amount(ts,i,j){
 if(i===j)return 0
 const a=ts[i],b=ts[j]
 if(typeof a!=='string'||typeof b!=='string'||!a.length||b.length>=CAP)return 0
 if(b.length&&top(b)!==top(a))return 0
 return Math.min(run(a),CAP-b.length)
}
function pour(ts,i,j,n){
 const a=ts[i]
 ts[j]+=a.slice(a.length-n)
 ts[i]=a.slice(0,a.length-n)
}
const solved=ts=>ts.every(t=>!t.length||full(t))

// 找一个解（不一定最短）。返回 [[从,到,层数],…]；搜了 limit 个局面还没找到就返回 null
function solve(start,limit=200000){
 const ts=start.slice(),seen=new Set(),path=[]
 let nodes=0
 const key=()=>ts.slice().sort().join('|')
 seen.add(key())
 function moves(){
  const out=[]
  for(let i=0;i<ts.length;i++){
   const a=ts[i]
   if(!a.length||full(a))continue
   const r=run(a),c=top(a),uniform=r===a.length
   let empty=false
   for(let j=0;j<ts.length;j++){
    const b=ts[j]
    if(j===i||b.length>=CAP)continue
    if(!b.length){
     // 空管都一样，只试第一根；整根同色的倒进空管没有意义
     if(uniform||empty)continue
     empty=true
     out.push([i,j,r,0])
    }else if(top(b)===c){
     const n=Math.min(r,CAP-b.length)
     // 先试能凑满一根的，再试整段倒过去的，最后是只倒一部分的
     out.push([i,j,n,b.length+n===CAP&&run(b)===b.length?3:n===r?2:1])
    }
   }
  }
  return out.sort((x,y)=>y[3]-x[3])
 }
 function dfs(){
  if(solved(ts))return true
  if(++nodes>limit)return false
  for(const [i,j,n] of moves()){
   const a=ts[i],b=ts[j]
   pour(ts,i,j,n)
   const k=key()
   if(!seen.has(k)){
    seen.add(k);path.push([i,j,n])
    if(dfs())return true
    path.pop()
   }
   ts[i]=a;ts[j]=b
   if(nodes>limit)return false
  }
  return false
 }
 return dfs()?path:null
}

// 出一关：rnd 是 0..1 的随机数函数（测试时可以传固定种子的）
function generate(diff,rnd=Math.random){
 const {colors,empty}=DIFFS[diff]||DIFFS.easy
 for(let tries=1;;tries++){
  const balls=[]
  for(let c=0;c<colors;c++)for(let k=0;k<CAP;k++)balls.push(String.fromCharCode(97+c))
  for(let i=balls.length-1;i>0;i--){
   const j=Math.floor(rnd()*(i+1))
   ;[balls[i],balls[j]]=[balls[j],balls[i]]
  }
  const ts=[]
  for(let c=0;c<colors;c++)ts.push(balls.slice(c*CAP,c*CAP+CAP).join(''))
  // 一开始就有三层同色叠在一起的太容易，重新洗
  if(ts.some(t=>/(.)\1\1/.test(t)))continue
  for(let e=0;e<empty;e++)ts.push('')
  const sol=solve(ts)
  if(sol)return{tubes:ts,solution:sol,tries}
 }
}
// 存档里的管子是否合法：每种颜色正好 4 层，每根不超过 4 层
function valid(ts,colors){
 if(!Array.isArray(ts)||!ts.every(t=>typeof t==='string'&&t.length<=CAP&&/^[a-z]*$/.test(t)))return false
 const count={}
 for(const t of ts)for(const ch of t)count[ch]=(count[ch]||0)+1
 const keys=Object.keys(count)
 return keys.length===colors&&keys.every(k=>count[k]===CAP&&k.charCodeAt(0)-97<colors)
}
return{CAP,DIFFS,run,full,amount,pour,solved,solve,generate,valid}
})()
if(typeof module!=='undefined')module.exports=PourGen
