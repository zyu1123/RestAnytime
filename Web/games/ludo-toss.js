// 掷骰子的立体动画用到的计算：一颗骰子从掷的那家的角上抛进棋盘，怎么翻滚、怎么落地（简单的刚体模拟），以及怎么画成像素图。
// 纯计算，不依赖页面，可在 node 里直接测试。刚体怎么转、怎么磕碰这些通用的部分在 lib/toss.js。
// 掷出几点由界面先定好。骰子六个面一模一样，所以随便抛一次，落稳后哪个面朝上，就把要的点数转到那个面上。
const LudoToss=(()=>{
"use strict"
const B=typeof RestAnytimeToss!=='undefined'?RestAnytimeToss:require('../lib/toss.js')
const {STEP,SL,CL,LIGHT,prng,axes,quatOf,spin,tone}=B
const {sin,cos,abs,min,max,floor,round,sqrt,PI}=Math

// ---------- 骰子 ----------
// 正方体，棱长 2H；K 是转起来有多容易
const H=.62,K=3.9
const GRAVITY=60,LIMIT=1.15,BLEND=.18,CALM=.5
const AIR=.4,RUB=10,RUB_IN=.2,FLAT=.1
// 六个面依次朝着自己的 +x、-x、+y、-y、+z、-z，各是几点（对面相加得 7）
const NUM=[3,4,1,6,2,5]
// 每种点数的点排在哪（面上的坐标，-1～1）
const PIPS=[[],[[0,0]],[[-1,-1],[1,1]],[[-1,-1],[0,0],[1,1]],[[-1,-1],[1,1],[1,-1],[-1,1]],[[-1,-1],[1,1],[1,-1],[-1,1],[0,0]],[[-1,-1],[1,1],[1,-1],[-1,1],[-1,0],[1,0]]]
const SPREAD=.54

// 着地：八个角
const low=new Float64Array(24)
function ground(d,t,hits){
 if(d.py>H*2)return false
 let n=0
 for(let i=0;i<8;i++){
  const a=i&1?H:-H,b=i&2?H:-H,c=i&4?H:-H
  low[n++]=a*d.ax+b*d.nx+c*d.sx;low[n++]=a*d.ay+b*d.ny+c*d.sy;low[n++]=a*d.az+b*d.nz+c*d.sz
 }
 return B.ground(d,low,n,t,hits)
}
// 往前算，直到不怎么动了（或者到时间）。W、D 是场地的半宽、半深；frames：每一步的位置和朝向；hits：磕碰的时刻和轻重。
// 返回 [用时, 是不是停稳了]
function simulate(d,W,D,frames,hits){
 let t=0,cool=0
 for(;;){
  t+=STEP
  d.vy-=GRAVITY*STEP
  d.px+=d.vx*STEP;d.py+=d.vy*STEP;d.pz+=d.vz*STEP
  spin(d)
  // 场地四周看不见的挡板：撞上了弹回来，顺带转一下
  if(abs(d.px)>W-H*1.3&&d.px*d.vx>0){d.px=Math.sign(d.px)*(W-H*1.3);if(hits)hits.push(t,abs(d.vx));d.wy+=d.vx*.28;d.vx*=-.6}
  if(abs(d.pz)>D-H*1.3&&d.pz*d.vz>0){d.pz=Math.sign(d.pz)*(D-H*1.3);if(hits)hits.push(t,abs(d.vz));d.wy-=d.vz*.28;d.vz*=-.6}
  // 空中几乎没有阻力；基本躺平以后在地上越蹭越慢（还翘着棱角的时候不拖它，让它痛快地倒下去）
  let k=1-AIR*STEP
  if(ground(d,t,hits)){
   if(d.t0===undefined)d.t0=t
   if(d.py<H+FLAT)k-=min(1,(t-d.t0)/RUB_IN)*RUB*STEP
  }
  d.vx*=k;d.vy*=k;d.vz*=k;d.wx*=k;d.wy*=k;d.wz*=k
  if(frames)frames.push(d.px,d.py,d.pz,d.qx,d.qy,d.qz,d.qw)
  // 还剩多少劲：动能，加上比平躺时高出来的那一截（翘着一个角也算）
  const energy=(d.vx*d.vx+d.vy*d.vy+d.vz*d.vz+(d.wx*d.wx+d.wy*d.wy+d.wz*d.wz)/K)/2+GRAVITY*max(0,d.py-H-.015)
  cool=energy<CALM?cool+1:0
  if(cool>6)return[t,true]
  if(t>LIMIT)return[t,false]
 }
}
// 四家坐在四个角上（0 左上，1 右上，2 右下，3 左下），从自己的角上往棋盘中间抛
function cast(seed,seat,W,D){
 const r=prng(seed),range=(a,b)=>a+(b-a)*r()
 const d={ka:K,kt:K,bounce:.5}
 // 随便一个朝向
 const u=r(),v=2*PI*r(),w=2*PI*r()
 d.qx=sqrt(1-u)*sin(v);d.qy=sqrt(1-u)*cos(v);d.qz=sqrt(u)*sin(w);d.qw=sqrt(u)*cos(w)
 d.px=(seat===0||seat===3?-1:1)*(W-1.3)+range(-.2,.2);d.py=range(1.2,1.6);d.pz=(seat<2?-1:1)*(D-1.4)+range(-.2,.2)
 // 朝中间一带瞄，落地前大约飞过一多半的路
 const tx=range(-1.2,1.2)-d.px,tz=range(-1.2,1.2)-d.pz
 d.vy=range(3,5)
 const air=(d.vy+sqrt(d.vy*d.vy+2*GRAVITY*(d.py-H)))/GRAVITY,go=range(.5,.75)/air
 d.vx=tx*go;d.vz=tz*go
 const sp=range(10,18),a=2*PI*r(),b=range(-.6,.6)
 d.wx=sp*cos(a)*cos(b);d.wy=sp*sin(b);d.wz=sp*sin(a)*cos(b)
 axes(d)
 return d
}
// 现在哪个面朝上（0～5，顺序同 NUM）
function top(d){
 const y=[d.ay,-d.ay,d.ny,-d.ny,d.sy,-d.sy]
 let f=0
 for(let i=1;i<6;i++)if(y[i]>y[f])f=i
 return f
}
const UNIT=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]
// 把 from 面转到 to 面的位置上，要怎么转（四元数）
function turn(from,to){
 if(from===to)return[0,0,0,1]
 const a=UNIT[from],b=UNIT[to]
 // 正对面：绕旁边的一根轴转半圈
 if(from>>1===to>>1){const o=UNIT[(from+2)%6];return[o[0],o[1],o[2],0]}
 const k=Math.SQRT1_2
 return[(a[1]*b[2]-a[2]*b[1])*k,(a[2]*b[0]-a[0]*b[2])*k,(a[0]*b[1]-a[1]*b[0])*k,k]
}
// 落稳以后摆正：朝上的面放平，四个侧面对齐屏幕的横竖
function rest(d){
 const M=[[d.ax,d.ay,d.az],[d.nx,d.ny,d.nz],[d.sx,d.sy,d.sz]]
 let i=0
 for(let k=1;k<3;k++)if(abs(M[k][1])>abs(M[i][1]))i=k
 const j=(i+1)%3,k=(i+2)%3,up=M[i][1]<0?-1:1,side=M[j]
 const e=[0,up,0],f=abs(side[0])>=abs(side[2])?[side[0]<0?-1:1,0,0]:[0,0,side[2]<0?-1:1]
 const N=[]
 N[i]=e;N[j]=f;N[k]=[e[1]*f[2]-e[2]*f[1],e[2]*f[0]-e[0]*f[2],e[0]*f[1]-e[1]*f[0]]
 return{x:d.px,y:H,z:d.pz,q:quatOf(...N[0],...N[1],...N[2])}
}
// 掷出 num 点。seat：谁掷的；field：场地宽几个单位，屏幕上是正方形。返回录好的全过程（格式见 lib/toss.js）
function plan(num,seat,field,rnd=Math.random){
 const W=field/2,D=W/CL,pick=()=>floor(rnd()*4294967296)>>>0
 // 滚得太久、到时间还没停稳的不要，换一把（十把里大约有一把）
 let seed=pick()
 for(let i=0;i<20&&!simulate(cast(seed,seat,W,D),W,D)[1];i++)seed=pick()
 const d=cast(seed,seat,W,D),frames=[],hits=[]
 simulate(d,W,D,frames,hits)
 // 把要的点数转到朝上的那个面上：从头到尾每一帧的朝向都乘上同一个转法
 const g=turn(NUM.indexOf(num),top(d))
 const mul=(x,y,z,w)=>[w*g[0]+x*g[3]+y*g[2]-z*g[1],w*g[1]-x*g[2]+y*g[3]+z*g[0],w*g[2]+x*g[1]-y*g[0]+z*g[3],w*g[3]-x*g[0]-y*g[1]-z*g[2]]
 for(let k=3;k<frames.length;k+=7){
  const q=mul(frames[k],frames[k+1],frames[k+2],frames[k+3])
  frames[k]=q[0];frames[k+1]=q[1];frames[k+2]=q[2];frames[k+3]=q[3]
 }
 const q=mul(d.qx,d.qy,d.qz,d.qw)
 d.qx=q[0];d.qy=q[1];d.qz=q[2];d.qw=q[3]
 axes(d)
 B.blend([d],[rest(d)],frames,BLEND)
 const n=frames.length/7
 return{n,count:1,time:n*STEP,frames:Float32Array.from(frames),hits}
}

// ---------- 画一颗骰子 ----------
// 一个单位长度画 sc 格时，方格至少要多大
const room=(sc,thick)=>2*Math.ceil(H*sqrt(3)*sc+thick+3)
// 把骰子画进 pix（size×size 的方格，正中是重心；0 是透明）。q 朝向，sc 一个单位长度几格，thick 描边几格。
// col：face 四个颜色（亮面、侧面、暗面、棱线），ink 描边和点，red 一点和四点。still：已经落稳，朝上的面画得清楚些。
// 返回画到的范围 [左, 上, 右, 下]
function draw(pix,size,q,sc,thick,col,index,still){
 const d={qx:q[0],qy:q[1],qz:q[2],qw:q[3]},mid=size/2
 axes(d)
 // 屏幕的横、竖和视线、光线，都换到骰子自己的坐标里（三个数依次是它的 x、y、z）
 const E=[[d.ax,d.ay,d.az],[d.nx,d.ny,d.nz],[d.sx,d.sy,d.sz]]
 const Sx=E.map(e=>e[0]),Sy=E.map(e=>CL*e[2]-SL*e[1]),V=E.map(e=>CL*e[1]+SL*e[2]),L=E.map(e=>LIGHT[0]*e[0]+LIGHT[1]*e[1]+LIGHT[2]*e[2])
 // 八个角投到屏幕上，圈出要画的范围
 let x0=size,y0=size,x1=0,y1=0
 for(let i=0;i<8;i++){
  const a=i&1?H:-H,b=i&2?H:-H,c=i&4?H:-H,X=mid+(a*Sx[0]+b*Sx[1]+c*Sx[2])*sc,Y=mid+(a*Sy[0]+b*Sy[1]+c*Sy[2])*sc
  x0=min(x0,X);x1=max(x1,X);y0=min(y0,Y);y1=max(y1,Y)
 }
 const pad=thick+1
 x0=max(pad,floor(x0)-1);y0=max(pad,floor(y0)-1);x1=min(size-1-pad,floor(x1)+1);y1=min(size-1-pad,floor(y1)+1)
 for(let j=y0-pad;j<=y1+pad;j++)pix.fill(0,j*size+x0-pad,j*size+x1+pad+1)
 const lw=max(.6/sc,.02),up=top(d),O=[0,0,0],P=[0,0,0]
 for(let j=y0;j<=y1;j++){
  const dy=(j+.5-mid)/sc
  for(let i=x0;i<=x1;i++){
   const dx=(i+.5-mid)/sc
   // 这一格对着的那条视线，在骰子自己的坐标里从 O 出发、沿 V 走：从哪个面穿出来，看见的就是哪个面
   let t0=-1e9,t1=1e9,face=-1,miss=false
   for(let k=0;k<3;k++){
    const o=O[k]=dx*Sx[k]+dy*Sy[k],v=V[k]
    if(v>1e-9){const lo=(-H-o)/v,hi=(H-o)/v;if(lo>t0)t0=lo;if(hi<t1){t1=hi;face=2*k}}
    else if(v<-1e-9){const lo=(H-o)/v,hi=(-H-o)/v;if(lo>t0)t0=lo;if(hi<t1){t1=hi;face=2*k+1}}
    else if(abs(o)>H){miss=true;break}
   }
   if(miss||t0>t1)continue
   for(let k=0;k<3;k++)P[k]=O[k]+t1*V[k]
   // 面上的坐标：另外两个方向
   const a=face>>1,b=(a+1)%3,c=(a+2)%3,u=P[b],v=P[c],n=NUM[face],crisp=still&&face===up
   let color=col.face[crisp?0:tone(face&1?-L[a]:L[a])]
   // 棱线：只在两个看得见的面相接的地方画
   if(H-abs(u)<lw&&u*V[b]>0||H-abs(v)<lw&&v*V[c]>0)color=col.face[3]
   else if(!crisp){
    const r=(n===1?.31:.22)*H
    for(const [x,y] of PIPS[n])if((u-x*SPREAD*H)**2+(v-y*SPREAD*H)**2<r*r){color=n===1||n===4?col.red:col.ink;break}
   }
   pix[j*size+i]=color
  }
 }
 B.outline(pix,size,x0,y0,x1,y1,thick,col.ink)
 if(still){
  // 朝上那一面的点：整块整块地画，按面的朝向排开；小的削掉四角，大的画成圆
  const a=up>>1,b=(a+1)%3,c=(a+2)%3,sg=up&1?-1:1,n=NUM[up],hw=H*sc
  const cx=mid+sg*H*Sx[a]*sc,cy=mid+sg*H*Sy[a]*sc,ps=max(2,round(hw*(n===1?.56:.4))),cut=ps>=5?round(ps/4):0,half=(ps-1)/2
  const color=n===1||n===4?col.red:col.ink
  for(const [x,y] of PIPS[n]){
   const px=round(cx+(x*Sx[b]+y*Sx[c])*hw*SPREAD-ps/2),py=round(cy+(x*Sy[b]+y*Sy[c])*hw*SPREAD-ps/2)
   for(let j=0;j<ps;j++)for(let i=0;i<ps;i++){
    if(ps>=9?(i-half)**2+(j-half)**2>ps*ps/4:min(i,ps-1-i)+min(j,ps-1-j)<cut)continue
    pix[(py+j)*size+px+i]=color
   }
  }
 }
 return[x0-pad,y0-pad,x1+pad,y1+pad]
}
// 骰子的八个角（相对重心），算影子用
function rim(q){
 const d={qx:q[0],qy:q[1],qz:q[2],qw:q[3]},out=[]
 axes(d)
 for(let i=0;i<8;i++){
  const a=i&1?H:-H,b=i&2?H:-H,c=i&4?H:-H
  out.push([a*d.ax+b*d.nx+c*d.sx,a*d.ay+b*d.ny+c*d.sy,a*d.az+b*d.nz+c*d.sz])
 }
 return out
}

return{H,NUM,cast,simulate,top,turn,rest,plan,room,draw,rim}
})()
if(typeof module!=='undefined')module.exports=LudoToss
