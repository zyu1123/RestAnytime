// 掷木棍、掷骰子的立体动画共用的部分，掷柶和飞行棋在用。画法和骰子工具一样（那是一张独立的页面，自己带着一份）。
// 前一半是纯计算，可在 node 里直接测试：一个刚体怎么转、怎么磕碰，像素图怎么描边。
// 后一半是界面：把录好的一掷播在盖着棋盘的画布上。
//
// 世界坐标：x 向右，y 向上，z 朝着看的人。刚体的状态：p 重心，v 速度，q 朝向（四元数），w 转速；
// a、n、s 是它自己的 x、y、z 三个方向现在在世界里朝哪。ka、kt 是转起来有多容易（绕 a 转、绕另外两个方向转），bounce 是撞得重时弹回几成。
const RestAnytimeToss=(()=>{
"use strict"
const {sin,cos,sqrt,min,max,floor,round,hypot}=Math
const STEP=1/120

function prng(seed){
 let a=seed>>>0
 return()=>{
  a=a+0x6D2B79F5>>>0
  let t=Math.imul(a^a>>>15,a|1)
  t^=t+Math.imul(t^t>>>7,t|61)
  return((t^t>>>14)>>>0)/4294967296
 }
}
function axes(d){
 const x=d.qx,y=d.qy,z=d.qz,w=d.qw
 d.ax=1-2*(y*y+z*z);d.ay=2*(x*y+w*z);d.az=2*(x*z-w*y)
 d.nx=2*(x*y-w*z);d.ny=1-2*(x*x+z*z);d.nz=2*(y*z+w*x)
 d.sx=2*(x*z+w*y);d.sy=2*(y*z-w*x);d.sz=1-2*(x*x+y*y)
}
// 三个方向 → 四元数
function quatOf(ax,ay,az,nx,ny,nz,sx,sy,sz){
 const tr=ax+ny+sz
 let x,y,z,w
 if(tr>0){const k=sqrt(tr+1)*2;w=k/4;x=(nz-sy)/k;y=(sx-az)/k;z=(ay-nx)/k}
 else if(ax>ny&&ax>sz){const k=sqrt(1+ax-ny-sz)*2;w=(nz-sy)/k;x=k/4;y=(nx+ay)/k;z=(sx+az)/k}
 else if(ny>sz){const k=sqrt(1+ny-ax-sz)*2;w=(sx-az)/k;x=(nx+ay)/k;y=k/4;z=(sy+nz)/k}
 else{const k=sqrt(1+sz-ax-ny)*2;w=(ay-nx)/k;x=(sx+az)/k;y=(sy+nz)/k;z=k/4}
 return[x,y,z,w]
}
// 按转速转一小步
function spin(d){
 const wl=hypot(d.wx,d.wy,d.wz)
 if(wl>1e-9){
  const h=wl*STEP/2,k=sin(h)/wl,x=d.wx*k,y=d.wy*k,z=d.wz*k,w=cos(h)
  const qx=w*d.qx+x*d.qw+y*d.qz-z*d.qy,qy=w*d.qy-x*d.qz+y*d.qw+z*d.qx,qz=w*d.qz+x*d.qy-y*d.qx+z*d.qw,qw=w*d.qw-x*d.qx-y*d.qy-z*d.qz
  const l=hypot(qx,qy,qz,qw)
  d.qx=qx/l;d.qy=qy/l;d.qz=qz/l;d.qw=qw/l
 }
 axes(d)
}
// 受到力矩 c 时有多“软”
const give=(d,cx,cy,cz)=>{const k=cx*d.ax+cy*d.ay+cz*d.az;return d.kt*(cx*cx+cy*cy+cz*cz)+(d.ka-d.kt)*k*k}
// 在 r 处（相对重心）加一个冲量 J：改速度和转速
function push(d,rx,ry,rz,Jx,Jy,Jz){
 d.vx+=Jx;d.vy+=Jy;d.vz+=Jz
 const cx=ry*Jz-rz*Jy,cy=rz*Jx-rx*Jz,cz=rx*Jy-ry*Jx,k=(d.ka-d.kt)*(cx*d.ax+cy*d.ay+cz*d.az)
 d.wx+=d.kt*cx+k*d.ax;d.wy+=d.kt*cy+k*d.ay;d.wz+=d.kt*cz+k*d.az
}
// r 处撞上了法线为 N 的平面：弹回去（撞得重才弹），带摩擦。返回撞得多重
function hit(d,rx,ry,rz,Nx,Ny,Nz,mu){
 let ux=d.vx+d.wy*rz-d.wz*ry,uy=d.vy+d.wz*rx-d.wx*rz,uz=d.vz+d.wx*ry-d.wy*rx
 const vn=ux*Nx+uy*Ny+uz*Nz
 if(vn>=0)return 0
 const j=-(vn<-2.4?1+d.bounce:1)*vn/(1+give(d,ry*Nz-rz*Ny,rz*Nx-rx*Nz,rx*Ny-ry*Nx))
 let Jx=j*Nx,Jy=j*Ny,Jz=j*Nz
 ux-=vn*Nx;uy-=vn*Ny;uz-=vn*Nz
 const tl=hypot(ux,uy,uz)
 if(tl>1e-6){
  const Tx=ux/tl,Ty=uy/tl,Tz=uz/tl,f=min(mu*j,tl/(1+give(d,ry*Tz-rz*Ty,rz*Tx-rx*Tz,rx*Ty-ry*Tx)))
  Jx-=f*Tx;Jy-=f*Ty;Jz-=f*Tz
 }
 push(d,rx,ry,rz,Jx,Jy,Jz)
 return j
}
// 地面。pts 的前 n 个数是可能着地的点（相对重心，三个数一个点）：陷进地里的抬上来，贴着地的从低到高挨个处理。
// hits：把重的磕碰记下来 [时刻, 轻重, …]。返回是不是着地了
function ground(d,pts,n,t,hits){
 let deep=0
 for(let i=1;i<n;i+=3)deep=min(deep,d.py+pts[i])
 d.py-=deep
 let touch=false
 for(;;){
  let at=-1,y=.02
  for(let i=1;i<n;i+=3)if(d.py+pts[i]<y){y=d.py+pts[i];at=i-1}
  if(at<0)return touch
  const j=hit(d,pts[at],pts[at+1],pts[at+2],0,1,0,.5)
  if(hits&&j>1.6)hits.push(t,j)
  pts[at+1]=9;touch=true
 }
}
// 录像的最后一小段：从停下的样子滑到摆正的样子。T[i] 是第 i 个最后的位置 x、y、z 和朝向 q
function blend(S,T,frames,seconds){
 const steps=round(seconds/STEP)
 for(let k=1;k<=steps;k++){
  let f=k/steps;f=f*f*(3-2*f)
  S.forEach((d,i)=>{
   const t=T[i],sign=d.qx*t.q[0]+d.qy*t.q[1]+d.qz*t.q[2]+d.qw*t.q[3]<0?-1:1
   const x=d.qx+(sign*t.q[0]-d.qx)*f,y=d.qy+(sign*t.q[1]-d.qy)*f,z=d.qz+(sign*t.q[2]-d.qz)*f,w=d.qw+(sign*t.q[3]-d.qw)*f,l=hypot(x,y,z,w)
   frames.push(d.px+(t.x-d.px)*f,d.py+(t.y-d.py)*f,d.pz+(t.z-d.pz)*f,x/l,y/l,z/l,w/l)
  })
 }
}

// ---------- 画 ----------
// 斜着从上往下看（和骰子工具一个角度）：屏幕的竖直方向是 (0,-SL,CL)，朝着眼睛的方向是 (0,CL,SL)
const SL=.418,CL=sqrt(1-SL*SL)
const LIGHT=[-.49,.84,.13].map(x=>x/hypot(.49,.84,.13))
// 按受光多少分三档：亮面、侧面、暗面
const tone=l=>l>.62?0:l>.2?1:2
// 描边：贴着轮廓一圈圈往外长 thick 圈。x0…y1 是已经画了东西的范围，四周至少要留出 thick+1 格
function outline(pix,size,x0,y0,x1,y1,thick,ink){
 let ring=[]
 for(let j=y0-1;j<=y1+1;j++)for(let i=x0-1,k=j*size+i;i<=x1+1;i++,k++)if(!pix[k]&&(pix[k-1]||pix[k+1]||pix[k-size]||pix[k+size]))ring.push(k)
 for(const k of ring)pix[k]=ink
 for(let pass=1;pass<thick;pass++){
  const next=[],around=pass%2?[-1,1,-size,size,-size-1,-size+1,size-1,size+1]:[-1,1,-size,size]
  for(const k of ring)for(const o of around)if(!pix[k+o]){pix[k+o]=ink;next.push(k+o)}
  ring=next
 }
}
// 一圈点的凸包（算影子用）
function hull(pts){
 const a=[],b=[]
 pts.sort((v,w)=>v[0]-w[0]||v[1]-w[1])
 const grow=(arr,v)=>{
  while(arr.length>1){
   const w=arr[arr.length-1],o=arr[arr.length-2]
   if((w[0]-o[0])*(v[1]-o[1])-(w[1]-o[1])*(v[0]-o[0])>0)break
   arr.pop()
  }
  arr.push(v)
 }
 for(const v of pts)grow(a,v)
 for(const v of pts.reverse())grow(b,v)
 a.pop();b.pop()
 return a.concat(b)
}

// ---------- 界面 ----------
// 画布要具体的颜色数值，这里从主题色现取（el 是游戏的根元素）。返回：hex(变量名) 取一个主题色，mix(a,b,t) 两色相调（t 是 a 占几成），
// pack(颜色) 打包成像素值；dark 是不是深色主题；plain 素面的四个色阶（亮面、侧面、暗面、棱线）；ink 描边；shade 影子
function theme(el){
 const cs=getComputedStyle(el),hex=name=>{const v=cs.getPropertyValue(name).trim();return[1,3,5].map(i=>parseInt(v.slice(i,i+2),16))}
 const mix=(a,b,t)=>a.map((x,i)=>round(x*t+b[i]*(1-t))),pack=c=>(255<<24|c[2]<<16|c[1]<<8|c[0])>>>0
 const ink=hex('--ink'),bg=hex('--bg'),panel=hex('--panel'),soft=hex('--soft'),line=hex('--line')
 const dark=bg[0]+bg[1]+bg[2]<ink[0]+ink[1]+ink[2]
 return{hex,mix,pack,dark,plain:(dark?[soft,panel,mix(panel,bg,.5),line]:[panel,soft,mix(soft,line,.5),line]).map(pack),ink:pack(ink),shade:dark?'rgba(0,0,0,.4)':'rgba('+ink+',.2)'}
}

// 把录好的一掷播在盖着棋盘的画布上。
// 每样东西先在小方格里画成像素图（平涂、描边），再整数倍贴到画布上；翻滚时格子粗一点，落稳了换成精细的。
// 录像 plan：n 帧，每帧 count 样东西各 7 个数（位置 3 个、朝向 4 个），一帧 STEP 秒，一共 time 秒；hits 是磕碰的 [时刻, 轻重, …]。
// o.canvas  画布（按物理像素画，样式里要写 image-rendering:pixelated）
// o.field   场地（整张画布）宽几个单位
// o.room(sc,thick)  一个单位长度画 sc 格、描边 thick 格时，小方格的边长
// o.draw(pix,size,q,sc,thick,col,i,still)  把第 i 样东西画进小方格（正中是重心，0 是透明），返回画到的范围 [左, 上, 右, 下]；still：已经落稳
// o.rim(q,i)  它外沿上的一圈点（相对重心）
// o.colors()  颜色，原样交给 draw；其中 shade 是影子的颜色。每次开播现取，跟着主题走
// o.line()    描边几个 CSS 像素
// o.hit()     重重磕了一下（配音效）
// o.end()     播到头了
function stage(o){
 const cv=o.canvas,ctx=cv.getContext('2d'),pads=new Map()
 let fly=null,res=1,adaptive=1 // 正在播的那一掷；一个 CSS 像素几个物理像素；机器慢的时候把翻滚画粗一点
 function pad(size){
  let p=pads.get(size)
  if(!p){
   if(pads.size>5)pads.clear()
   const c=document.createElement('canvas')
   c.width=c.height=size
   // willReadFrequently：不走显卡。否则 WebKit 会在像素写完之前就贴图，颜色会错
   const gc=c.getContext('2d',{willReadFrequently:true}),im=gc.createImageData(size,size)
   pads.set(size,p={c,gc,im,pix:new Uint32Array(im.data.buffer)})
  }
  return p
 }
 // 画第 i 帧，一格 b 个物理像素
 function draw(i,b,still){
  const plan=fly.plan,F=plan.frames,sc=cv.width/o.field/b,mid=cv.width/b/2
  const thick=max(1,round(o.line()*res/b)),size=o.room(sc,thick),p=pad(size),list=[]
  for(let j=0;j<plan.count;j++){const k=(i*plan.count+j)*7;list.push({j,x:F[k],y:F[k+1],z:F[k+2],q:[F[k+3],F[k+4],F[k+5],F[k+6]]})}
  // 离眼睛远的先画
  list.sort((m,n)=>CL*(m.y-n.y)+SL*(m.z-n.z))
  ctx.clearRect(0,0,cv.width,cv.height)
  ctx.imageSmoothingEnabled=false
  // 影子：外沿投到地上，抛得越高离得越远。一行一行地填，几样东西的影子并成一块
  const shade=new Path2D()
  for(const s of list){
   const pts=hull(o.rim(s.q,s.j).map(([x,y,z])=>{const h=max(0,s.y+y);return[mid+(s.x+x+h*.3)*sc,mid+CL*(s.z+z+h*.08)*sc]}))
   let top=Infinity,bottom=-Infinity
   for(const pt of pts){top=min(top,pt[1]);bottom=max(bottom,pt[1])}
   for(let row=floor(top);row<bottom;row++){
    const y=row+.5
    let l=Infinity,r=-Infinity
    pts.forEach(([x0,y0],n)=>{
     const [x1,y1]=pts[(n+1)%pts.length]
     if(y0<=y&&y<y1||y1<=y&&y<y0){const x=x0+(x1-x0)*(y-y0)/(y1-y0);l=min(l,x);r=max(r,x)}
    })
    l=round(l);r=round(r)
    if(r>l)shade.rect(l*b,row*b,(r-l)*b,b)
   }
  }
  ctx.fillStyle=fly.col.shade;ctx.fill(shade)
  for(const s of list){
   const box=o.draw(p.pix,size,s.q,sc,thick,fly.col,s.j,still),w=box[2]-box[0]+1,h=box[3]-box[1]+1
   p.gc.putImageData(p.im,0,0,box[0],box[1],w,h)
   const x=round(mid+s.x*sc)-size/2+box[0],y=round(mid+(CL*s.z-SL*s.y)*sc)-size/2+box[1]
   ctx.drawImage(p.c,box[0],box[1],w,h,x*b,y*b,w*b,h*b)
  }
 }
 function tick(now){
  if(!fly||fly.landed)return
  if(!fly.t0)fly.t0=now
  const t=(now-fly.t0)/1000,plan=fly.plan
  if(t>=plan.time){o.end();return}
  // 磕碰的声音：只响重的，别连成一片
  for(const H=plan.hits;fly.hit<H.length&&H[fly.hit]<=t;fly.hit+=2)if(H[fly.hit+1]>2.4&&now-fly.rang>80){fly.rang=now;o.hit()}
  const began=performance.now()
  draw(floor(t/STEP),adaptive>.85?2:adaptive>.6?3:4,false)
  const cost=performance.now()-began
  adaptive=max(.48,min(1,adaptive*(cost>13?.86:cost<7?1.04:1)))
  fly.raf=requestAnimationFrame(tick)
 }
 return{
  // 棋盘大小变了。side：画布的边长（CSS 像素）
  resize(side){
   res=(devicePixelRatio||1)>1?2:1
   cv.width=cv.height=side*res
   if(fly&&fly.landed)draw(fly.plan.n-1,1,true)
  },
  // 从头播一遍，播到头时调 o.end()
  play(plan){
   if(fly)cancelAnimationFrame(fly.raf)
   fly={plan,col:o.colors(),t0:0,raf:0,hit:0,rang:0,landed:false}
   fly.raf=requestAnimationFrame(tick)
  },
  // 摆出落稳的样子（精细的），不管播到哪了
  land(plan){
   if(fly)cancelAnimationFrame(fly.raf)
   fly={plan,col:fly&&fly.plan===plan?fly.col:o.colors(),raf:0,landed:true}
   draw(plan.n-1,1,true)
  },
  clear(){
   if(fly)cancelAnimationFrame(fly.raf)
   fly=null
   ctx.clearRect(0,0,cv.width,cv.height)
  }
 }
}

return{STEP,SL,CL,LIGHT,prng,axes,quatOf,spin,give,push,hit,ground,blend,tone,outline,hull,theme,stage}
})()
if(typeof module!=='undefined')module.exports=RestAnytimeToss
