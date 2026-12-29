// 连连看的规则和发牌（纯逻辑，不碰界面）。
// 盘面是长度 w*h 的数组：0 = 空，1..n = 图案。连线可以绕到盘面外面一圈，最多拐两个弯。
const LinkGen=(()=>{
"use strict"

// 两格之间能不能连：返回拐点列表 [[r,c],…]（含两端，坐标可以是 -1 或 h / w，表示盘面外一圈），连不上返回 null
function path(b,w,h,a,z){
 if(a===z||!b[a]||b[a]!==b[z])return null
 const ar=a/w|0,ac=a%w,zr=z/w|0,zc=z%w
 const free=(r,c)=>r<0||r>=h||c<0||c>=w||!b[r*w+c]||(r===ar&&c===ac)||(r===zr&&c===zc)
 // 同一行或同一列上两点之间（不含两端）是否都空着
 const clear=(r1,c1,r2,c2)=>{
  if(r1===r2){const s=Math.sign(c2-c1);for(let c=c1+s;c!==c2;c+=s)if(!free(r1,c))return false;return true}
  if(c1===c2){const s=Math.sign(r2-r1);for(let r=r1+s;r!==r2;r+=s)if(!free(r,c1))return false;return true}
  return false
 }
 const A=[ar,ac],Z=[zr,zc]
 // 不拐弯
 if((ar===zr||ac===zc)&&clear(ar,ac,zr,zc))return [A,Z]
 // 拐一个弯
 for(const [r,c] of [[ar,zc],[zr,ac]]){
  if(free(r,c)&&clear(ar,ac,r,c)&&clear(r,c,zr,zc))return [A,[r,c],Z]
 }
 // 拐两个弯：先横着或竖着走到某一行 / 列，再拐过去；取总长度最短的一条
 let best=null,len=1e9
 for(let r=-1;r<=h;r++){
  if(r===ar||r===zr)continue
  if(!free(r,ac)||!free(r,zc))continue
  if(clear(ar,ac,r,ac)&&clear(r,ac,r,zc)&&clear(r,zc,zr,zc)){
   const l=Math.abs(r-ar)+Math.abs(zc-ac)+Math.abs(r-zr)
   if(l<len){len=l;best=[A,[r,ac],[r,zc],Z]}
  }
 }
 for(let c=-1;c<=w;c++){
  if(c===ac||c===zc)continue
  if(!free(ar,c)||!free(zr,c))continue
  if(clear(ar,ac,ar,c)&&clear(ar,c,zr,c)&&clear(zr,c,zr,zc)){
   const l=Math.abs(c-ac)+Math.abs(zr-ar)+Math.abs(c-zc)
   if(l<len){len=l;best=[A,[ar,c],[zr,c],Z]}
  }
 }
 return best
}

// 找一对现在就能连的（找不到返回 null）
function anyMove(b,w,h){
 const groups={}
 for(let i=0;i<b.length;i++)if(b[i])(groups[b[i]]=groups[b[i]]||[]).push(i)
 for(const t in groups){
  const g=groups[t]
  for(let i=0;i<g.length;i++)for(let j=i+1;j<g.length;j++)if(path(b,w,h,g[i],g[j]))return [g[i],g[j]]
 }
 return null
}

const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a}

// 新的一局：kinds 种图案，每种 per 张（per 为偶数），刚好铺满 w*h。
// 随机摆好之后让电脑按顺序消一遍，能消完才用（一般一两次就成），保证这一局有解。
function deal(w,h,kinds){
 const per=w*h/kinds,tiles=[]
 for(let t=1;t<=kinds;t++)for(let k=0;k<per;k++)tiles.push(t)
 let b=tiles
 for(let attempt=0;attempt<200;attempt++){
  b=shuffle(tiles.slice())
  if(solvable(b,w,h))return b
 }
 return b
}

// 洗牌：剩下的牌留在原来的位置上，只把图案打乱重新分配，同样要能消完
function reshuffle(b,w,h){
 const cells=[],types=[]
 for(let i=0;i<b.length;i++)if(b[i]){cells.push(i);types.push(b[i])}
 let out=b.slice()
 for(let attempt=0;attempt<200;attempt++){
  shuffle(types)
  out=b.slice()
  cells.forEach((c,i)=>{out[c]=types[i]})
  if(solvable(out,w,h))return out
 }
 return out
}

// 每次消掉找到的第一对，看能不能消完（能消完就一定有解；消不完不代表无解，只是换一种摆法再试）
function solvable(b,w,h){
 b=b.slice()
 for(;;){
  if(!b.some(Boolean))return true
  const m=anyMove(b,w,h)
  if(!m)return false
  b[m[0]]=b[m[1]]=0
 }
}

const api={path,anyMove,deal,reshuffle,solvable}
if(typeof module!=='undefined'&&module.exports)module.exports=api
return api
})()
