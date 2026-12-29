// 推箱子的关卡和规则：纯逻辑，不依赖页面，可在 node 里直接测试。
// 关卡是为本项目原创的：房间形状手工画出，箱子和小猫的起始位置由“倒着玩”（从完成状态往回拉箱子）
// 的搜索得到，因此每一关必然有解；每关的最少步数另用广度优先求解器验证过。
const SokobanData=(()=>{
"use strict"
// '#' 墙  ' ' 地板  '.' 目标  '$' 箱子  '*' 目标上的箱子  '@' 小猫  '+' 目标上的小猫
const LEVELS=[
 ['#######','#    @#','# $  .#','#     #','#######'],
 ['######','#+   #','#  # #','#  $ #','#    #','######'],
 ['#######','#  +  #','#  .  #','# $ $ #','#     #','#######'],
 ['  #####','###  @#','#.    #','#.$$###','#   #','#####'],
 ['########','#    .+#','#  #   #','#     ##','##$$# #',' #    #',' ######'],
 ['  #####','###   ###','#@    $ #','# # # # #','#..  $  #','###   ###','  #####'],
 ['#######','#     #','#  $$ #','#   $ #','#+..  #','#######'],
 ['  ###','###@###','#..$  #','#.    #','# $$  #','###  ##','  ####'],
 [' #######','##   .+#','#   #. #','# $   ##','# $$  #','##    #',' ######'],
 ['#########','#@  #   #','#  $    #','#. $# $ #','#.. #   #','#########'],
 ['######','#    ###','# #  $ #','# $$   #','###  #.#','  #  .+#','  ######'],
 ['########','#+.    #','#.   $ #','#. ##$ #','#  $ $ #','#      #','########'],
 [' ########','##  #  @#','# $     #','# #    .#','#  $$#..#','#     $.#','#########'],
 ['#########','#...#   #','#.. $   #','##  $$$##','#   $   #','#@  #   #','#########'],
 ['#########','#  .#   #','#...    #','### #$###','#     $ #','#   #$$ #','#   #  @#','#########'],
 ['#########','#  #@$ .#','#   $$ .#','#  $# #.#','#     $.#','###  # .#','  #######'],
 ['########','#  #..+#','#  $ $.#','##  #$ #','#    $ #','#   #  #','########'],
 ['##########','#...##   #','#..$     #','#  #  #  #','#   $  $ #','##  ##$$##',' #@     #',' ########'],
 ['##########','#    #   #','#.  $    #','#.## # $ #','#.  $# $ #','#..$@#  ##','#########'],
 ['########','#@  ...##','#  ##.  #','#   #.  #','## $$ $ #',' #  $#$##',' #     #',' #######']
]
// 所有关卡里最宽、最高的尺寸（界面按它留出棋盘的位置）
const MAXW=Math.max(...LEVELS.map(l=>Math.max(...l.map(r=>r.length)))),MAXH=Math.max(...LEVELS.map(l=>l.length))
const DX={u:0,d:0,l:-1,r:1},DY={u:-1,d:1,l:0,r:0}

// 打开第 n 关：返回可以直接操作的局面
function open(n){
 const rows=LEVELS[n],h=rows.length,w=Math.max(...rows.map(r=>r.length))
 const wall=new Uint8Array(w*h),goal=new Uint8Array(w*h),box=new Uint8Array(w*h),floor=new Uint8Array(w*h)
 let player=0
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const ch=rows[y][x]||' ',i=y*w+x
  if(ch==='#')wall[i]=1
  if(ch==='.'||ch==='*'||ch==='+')goal[i]=1
  if(ch==='$'||ch==='*')box[i]=1
  if(ch==='@'||ch==='+')player=i
 }
 // 地板 = 从小猫出发、不穿墙能走到的格子（墙外的空白不画）
 const todo=[player]
 floor[player]=1
 while(todo.length){
  const p=todo.pop()
  for(const q of [p-1,p+1,p-w,p+w])if(!wall[q]&&!floor[q]){floor[q]=1;todo.push(q)}
 }
 return{n,w,h,wall,goal,box,floor,player,face:'d',hist:''}
}
// 走一步。返回 0 走不动 / 1 走了 / 2 推了箱子。hist 里小写是走、大写是推。
function step(s,d){
 if(!(d in DX))return 0
 const k=DX[d]+DY[d]*s.w,to=s.player+k
 s.face=d
 if(s.wall[to])return 0
 if(s.box[to]){
  const next=to+k
  if(s.wall[next]||s.box[next])return 0
  s.box[to]=0;s.box[next]=1;s.player=to;s.hist+=d.toUpperCase()
  return 2
 }
 s.player=to;s.hist+=d
 return 1
}
function undo(s){
 if(!s.hist)return false
 const m=s.hist[s.hist.length-1],d=m.toLowerCase(),k=DX[d]+DY[d]*s.w
 if(m!==d){s.box[s.player+k]=0;s.box[s.player]=1}
 s.player-=k;s.face=d;s.hist=s.hist.slice(0,-1)
 return true
}
const solved=s=>{
 for(let i=0;i<s.box.length;i++)if(s.box[i]&&!s.goal[i])return false
 return true
}
// 按存档里的走法重放；走法不合法（比如关卡改过）就返回 null
function replay(n,hist){
 if(!LEVELS[n]||typeof hist!=='string'||!/^[udlrUDLR]*$/.test(hist))return null
 const s=open(n)
 for(const m of hist){
  const r=step(s,m.toLowerCase())
  if(r!==(m<'a'?2:1))return null
 }
 return s
}
return{LEVELS,MAXW,MAXH,open,step,undo,solved,replay}
})()
