// 24 点：发牌、分数运算和求解。纯逻辑，不依赖页面，可在 node 里直接测试。
// 所有计算都用分数 {n,d}（d>0，已约分），所以 8÷3×9 这类不会有小数误差。
const Point24Gen=(()=>{
"use strict"
const gcd=(a,b)=>{a=Math.abs(a);b=Math.abs(b);while(b)[a,b]=[b,a%b];return a||1}
function frac(n,d=1){
 if(d<0){n=-n;d=-d}
 const g=gcd(n,d)
 return{n:n/g,d:d/g}
}
const OPS=['+','-','*','/']
// 显示用的符号（像素字体里没有 U+2212 减号，用普通的连字符）
const SIGN={'+':'+','-':'-','*':'×','/':'÷'}
function calc(a,op,b){
 if(op==='+')return frac(a.n*b.d+b.n*a.d,a.d*b.d)
 if(op==='-')return frac(a.n*b.d-b.n*a.d,a.d*b.d)
 if(op==='*')return frac(a.n*b.n,a.d*b.d)
 if(op==='/')return b.n?frac(a.n*b.d,a.d*b.n):null
 return null
}
const is24=f=>f.n===24&&f.d===1
const text=f=>f.d===1?String(f.n):f.n+'/'+f.d

// 表达式树 → 可读的式子，只加必要的括号
const PREC={'+':1,'-':1,'*':2,'/':2}
function show(t){
 if(t.leaf)return String(t.v.n)
 const p=PREC[t.op]
 let l=show(t.l),r=show(t.r)
 if(!t.l.leaf&&PREC[t.l.op]<p)l='('+l+')'
 if(!t.r.leaf&&(PREC[t.r.op]<p||PREC[t.r.op]===p&&(t.op==='-'||t.op==='/')))r='('+r+')'
 return l+' '+SIGN[t.op]+' '+r
}
// 给一个解打分：分数越小越“好看”（不出现分数、负数，括号少，大数在前）
function score(t){
 if(t.leaf)return 0
 let s=score(t.l)+score(t.r)
 if(t.v.d!==1)s+=8
 if(t.v.n<0)s+=6
 if(t.op==='/')s+=1
 const str=show(t)
 s+=(str.match(/\(/g)||[]).length*2
 return s
}
// 找出所有算出 24 的式子，返回最好看的那个（字符串）；无解返回 null
function solve(nums){
 let best=null,bestS=Infinity
 function rec(items){
  if(items.length===1){
   if(is24(items[0].v)){
    const s=score(items[0])
    if(s<bestS||s===bestS&&show(items[0])<show(best)){bestS=s;best=items[0]}
   }
   return
  }
  for(let i=0;i<items.length;i++)for(let j=0;j<items.length;j++){
   if(i===j)continue
   const rest=items.filter((_,k)=>k!==i&&k!==j),a=items[i],b=items[j]
   for(const op of OPS){
    // 加法和乘法交换一下是一样的，只算一次（大的写在前面）
    if((op==='+'||op==='*')&&i>j)continue
    const v=calc(a.v,op,b.v)
    if(!v)continue
    const swap=(op==='+'||op==='*')&&a.v.n*b.v.d<b.v.n*a.v.d
    rec([...rest,{v,op,l:swap?b:a,r:swap?a:b}])
   }
  }
 }
 rec(nums.map(n=>({leaf:true,v:frac(n)})))
 return best?show(best):null
}
const solvable=nums=>!!solve(nums)
// 从一副牌（1~13 各 4 张，四种花色）里抽 4 张，只要算得出 24 的
function deal(rnd=Math.random){
 for(;;){
  const deck=Array.from({length:52},(_,i)=>i)
  const hand=[]
  for(let k=0;k<4;k++){
   const j=k+Math.floor(rnd()*(52-k))
   ;[deck[k],deck[j]]=[deck[j],deck[k]]
   hand.push({r:deck[k]%13+1,s:deck[k]/13|0})
  }
  if(solvable(hand.map(c=>c.r)))return hand
 }
}
return{frac,calc,is24,text,OPS,SIGN,solve,solvable,deal}
})()
if(typeof module!=='undefined')module.exports=Point24Gen
