// 华容道的布局和规则：纯逻辑，不依赖页面，可在 node 里直接测试。
// 棋盘 4 列 × 5 行，曹操（2×2）从底边正中的出口出去就算赢，也就是走到第 4、5 行的第 2、3 列。
// 布局是流传下来的传统摆法。每一关的“最少步数”用广度优先搜索算过（见文件末尾的 solve）：
// 计步方法和民间玩法一样——同一块棋子连续挪动（拐弯也行）只算一步。
const KlotskiData=(()=>{
"use strict"
const W=4,H=5
// 每个字母是一块棋子，C 是曹操；'.' 是空格。min 是用 solve() 算出的最少步数。
// 第一关是最有名的横刀立马，后面大致由易到难。
const LAYOUTS=[
 ['横刀立马','aCCb aCCb deef dghf i..j',81],
 ['捷足先登','aCCb dCCe .ff. ghij ghij',32],
 ['一路顺风','aCCb aCCd effg ehig .ji.',39],
 ['左右布兵','aCCb dCCe fghi fghi .jj.',54],
 ['一路进军','aCCb aCCd efgh efgi .jj.',58],
 ['齐头并进','aCCb aCCb defg hiij h..j',60],
 ['插翅难飞','aCCb aCCd eefg hiij h..j',62],
 ['指挥若定','aCCb aCCb deef ghij g..j',70],
 ['桃花园中','aCCb dCCe dfge hfgi .jj.',70],
 ['将拥曹营','.CC. aCCb adeb fdeg hhij',72],
 ['兵分三路','aCCb dCCe dffe ghij g..j',72],
 ['水泄不通','aCCb aCCd eeff gghh i..j',79],
 ['守口如瓶','aCCb aCCb de.f ge.h iijj',81],
 ['层层设防','aCCb aCCb deef ghhi .jj.',102],
 ['峰回路转','abde CCfe CCfg .hhg .ijj',138]
].map(([name,rows,min])=>({name,rows:rows.split(' '),min}))
const GENERALS=['关羽','张飞','赵云','马超','黄忠']

// 把布局拆成棋子：k 是种类（C 曹操 / H 横放的将 / V 竖放的将 / S 兵），x y 是左上角
function parse(rows){
 const seen={},pieces=[]
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const ch=rows[y][x]
  if(ch==='.'||seen[ch])continue
  let w=1,h=1
  while(x+w<W&&rows[y][x+w]===ch)w++
  while(y+h<H&&rows[y+h][x]===ch)h++
  seen[ch]=1
  pieces.push({k:w===2&&h===2?'C':w===2?'H':h===2?'V':'S',w,h,x,y,name:''})
 }
 // 名字：第一块横放的将是关羽（横刀立马里的那块），其余的将按从上到下、从左到右的顺序
 const gens=pieces.filter(p=>p.k==='H'||p.k==='V')
 const guan=gens.find(p=>p.k==='H')||gens[0]
 let n=1
 for(const p of pieces){
  if(p.k==='C')p.name='曹操'
  else if(p.k==='S')p.name='兵'
  else p.name=p===guan?GENERALS[0]:GENERALS[n++]||'将'
 }
 // 曹操排第一，其余按位置排，存档里的编号就是这个顺序
 pieces.sort((a,b)=>(b.k==='C')-(a.k==='C'))
 return pieces
}
const open=n=>parse(LAYOUTS[n].rows)
const clone=ps=>ps.map(p=>Object.assign({},p))
// 每一格被哪块棋子占着（-1 是空）
function grid(ps){
 const g=new Int8Array(W*H).fill(-1)
 ps.forEach((p,i)=>{for(let y=p.y;y<p.y+p.h;y++)for(let x=p.x;x<p.x+p.w;x++)g[y*W+x]=i})
 return g
}
// 第 i 块棋子能不能朝 (dx,dy) 挪一格
function fits(ps,g,i,x,y){
 const p=ps[i]
 if(x<0||y<0||x+p.w>W||y+p.h>H)return false
 for(let yy=y;yy<y+p.h;yy++)for(let xx=x;xx<x+p.w;xx++){
  const o=g[yy*W+xx]
  if(o!==-1&&o!==i)return false
 }
 return true
}
const DIRS=[[0,-1],[0,1],[-1,0],[1,0]]
// 第 i 块棋子不动别的棋子、一格一格挪（可以拐弯）能到的所有位置。返回 Map：'x,y' → 最少几格
function reach(ps,i,g=grid(ps)){
 const p=ps[i],out=new Map([[p.x+','+p.y,0]]),todo=[[p.x,p.y]]
 for(let k=0;k<todo.length;k++){
  const [x,y]=todo[k],d=out.get(x+','+y)
  for(const [dx,dy] of DIRS){
   const nx=x+dx,ny=y+dy,key=nx+','+ny
   if(out.has(key)||!fits(ps,g,i,nx,ny))continue
   out.set(key,d+1);todo.push([nx,ny])
  }
 }
 out.delete(p.x+','+p.y)
 return out
}
const won=ps=>ps[0].x===1&&ps[0].y===3
// 局面的唯一编号：同种的棋子互相换位置算同一个局面
function key(ps){
 const g=new Array(W*H).fill('.')
 for(const p of ps){
  g[p.y*W+p.x]=p.k
  for(let y=p.y;y<p.y+p.h;y++)for(let x=p.x;x<p.x+p.w;x++)if(x!==p.x||y!==p.y)g[y*W+x]=p.k.toLowerCase()
 }
 return g.join('')
}
// 广度优先求最少步数。metric：'piece' 同一块连续挪（可拐弯）算一步；'line' 直线滑任意格算一步；'unit' 每挪一格算一步
function solve(start,metric='piece',limit=2e6){
 const seen=new Set([key(start)])
 let depth=0,next=[]
 for(let frontier=[start];frontier.length;depth++,frontier=next,next=[]){
  for(const ps of frontier){
   if(won(ps))return{moves:depth,states:seen.size}
   const g=grid(ps)
   for(let i=0;i<ps.length;i++){
    const targets=[]
    if(metric==='piece')for(const k of reach(ps,i,g).keys())targets.push(k.split(',').map(Number))
    else for(const [dx,dy] of DIRS){
     for(let s=1;;s++){
      const x=ps[i].x+dx*s,y=ps[i].y+dy*s
      if(!fits(ps,g,i,x,y))break
      targets.push([x,y])
      if(metric==='unit')break
     }
    }
    for(const [x,y] of targets){
     const q=clone(ps);q[i].x=x;q[i].y=y
     const k=key(q)
     if(seen.has(k))continue
     seen.add(k);next.push(q)
     if(seen.size>limit)return null
    }
   }
  }
 }
 return{moves:-1,states:seen.size}
}
return{W,H,LAYOUTS,open,clone,grid,fits,reach,won,key,solve}
})()
if(typeof module!=='undefined')module.exports=KlotskiData
