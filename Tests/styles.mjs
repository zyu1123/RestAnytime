// 各个游戏的样式最后是拼进同一个页面的，类名撞了就会互相改版面（24 点和像素画板都用过 pt-，两边的字叠在了一起）。
// 这里只看样式文件本身，不开浏览器。由 test.sh 调用。
//   node Tests/styles.mjs
import {readFileSync,readdirSync} from 'node:fs'
const at=p=>new URL('../Web/'+p,import.meta.url)
const read=p=>readFileSync(at(p),'utf8').replace(/\/\*[\s\S]*?\*\//g,'')
// 样式表里的全部选择器（@keyframes 里的不算，@media、@container 里的算）
function selectors(css){
 const out=[],stack=[]
 let start=0
 for(let i=0;i<css.length;i++){
  const c=css[i]
  if(c==='{'){
   const head=css.slice(start,i).trim(),inside=stack.includes('frames')
   if(inside)stack.push('frames')
   else if(/^@(-webkit-)?keyframes/.test(head))stack.push('frames')
   else if(head[0]==='@')stack.push(/^@(media|container|supports|layer)/.test(head)?'group':'other')
   else{
    if(!stack.includes('other')){
     let depth=0,from=0
     for(let k=0;k<=head.length;k++){
      const h=head[k]
      if(h==='('||h==='[')depth++
      else if(h===')'||h===']')depth--
      else if((h===','&&!depth)||k===head.length){const s=head.slice(from,k).trim();if(s)out.push(s);from=k+1}
     }
    }
    stack.push('rule')
   }
   start=i+1
  }else if(c==='}'){stack.pop();start=i+1}
  else if(c===';')start=i+1
 }
 return out
}
const classes=sel=>[...sel.matchAll(/\.(-?[A-Za-z_][\w-]*)/g)].map(m=>m[1])
const prefix=c=>c.split('-')[0]

// 公用的样式（外壳、伪装页、Web/lib 里几个游戏共用的）：它们的前缀谁都可以用
const shared=new Set()
for(const f of ['core.css','boss.css',...readdirSync(at('lib/')).filter(f=>f.endsWith('.css')).map(f=>'lib/'+f)])
 for(const s of selectors(read(f)))for(const c of classes(s))shared.add(prefix(c))

const files=readdirSync(at('games/')).filter(f=>f.endsWith('.css')).sort()
const sels={},own={},owner={}
const problems=[]
for(const f of files){
 sels[f]=selectors(read('games/'+f))
 // 自己的前缀：带横线的类名的头一段（sd-cell → sd）
 own[f]=new Set(sels[f].flatMap(classes).filter(c=>c.includes('-')).map(prefix).filter(p=>!shared.has(p)))
 for(const p of own[f]){
  if(owner[p])problems.push(owner[p]+' 和 '+f+' 都在用 .'+p+'- 开头的类名，拼到一起会互相覆盖：给其中一个换个前缀')
  else owner[p]=f
 }
}
for(const f of files){
 const bare=new Set(),borrowed=new Set()
 for(const s of sels[f]){
  const cs=classes(s)
  // 每条规则都要挂在自己的（或公用的）前缀下面，不然会漏到别的游戏里
  if(!cs.some(c=>own[f].has(prefix(c))||shared.has(prefix(c))))bare.add(s)
  // 表示状态的短类名（sel、on 这种）不能和别的游戏的前缀同名：那个游戏给整块定的样式会套到这个元素上
  for(const c of cs)if(!c.includes('-')&&owner[c]&&owner[c]!==f)borrowed.add(c)
 }
 for(const s of bare)problems.push(f+' 里的「'+s+'」没有挂在自己的前缀下面')
 for(const c of borrowed)problems.push(f+' 里用了类名 .'+c+'，和 '+owner[c]+' 的前缀同名：换个名字')
}
for(const p of problems)console.log('  失败  '+p)
console.log('样式'+(problems.length?' 有 '+problems.length+' 项没通过':' 全部通过')+'（'+files.length+' 个文件）')
process.exitCode=problems.length?1:0
