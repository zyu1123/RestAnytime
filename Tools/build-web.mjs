// 把 Web/ 里的所有东西合并成一个文件：build/restanytime.html。应用里装的就是它，单独用浏览器打开也能玩。
//   node Tools/build-web.mjs
//   node Tools/build-web.mjs --only=mines,merge --out=/tmp/t.html --full-font    只打包部分游戏（调试用）
import {readFileSync,writeFileSync,existsSync,readdirSync,mkdirSync} from 'node:fs'

const at=p=>new URL('../'+p,import.meta.url)
const text=p=>readFileSync(at(p),'utf8')
const args=Object.fromEntries(process.argv.slice(2).map(a=>{const [k,...v]=a.replace(/^--/,'').split('=');return [k,v.length?v.join('='):true]}))

// 主页上的顺序（同一类别内）。每个游戏是 Web/games/<id>.js（可选 <id>.css，以及 <id>-gen.js 这样不碰页面的纯计算），文件不存在就跳过；
// 不在列表里的游戏按文件名排在最后。Web/lib/ 里是几个游戏共用的代码，总是打包，排在游戏前面。
const ORDER=[
 'sudoku','nonogram','mines','merge','snake','breakout','sokoban','memory','link','pour','lights','point24','slide','klotski','solitaire','freecell','spider',
 'chess','xiangqi','gomoku','othello','connect4','go','dots','ludo','yut',
 'countdown','pomodoro','wheel','dice','score','noise','paint','stopwatch','calc','convert'
]
const only=args.only?String(args.only).split(','):null
const found=readdirSync(at('Web/games/')).filter(f=>/^[a-z0-9]+\.js$/.test(f)).map(f=>f.slice(0,-3))
const ids=[...ORDER.filter(id=>found.includes(id)),...found.filter(id=>!ORDER.includes(id)).sort()].filter(id=>!only||only.includes(id))
const parts=id=>readdirSync(at('Web/games/')).filter(f=>f.startsWith(id+'-')&&f.endsWith('.js')).sort()
const libs=existsSync(at('Web/lib/'))?readdirSync(at('Web/lib/')).sort():[]

// 像素字体以 base64 写进页面。正式构建用裁剪过的子集；--full-font 用完整字体（大，但不会缺字）。
// 两套字形：Pixel12 是简体中文字形，Pixel12ja 是日文字形（日语界面用）
const face=(name,file)=>'@font-face{font-family:"'+name+'";src:url(data:font/woff2;base64,'+readFileSync(at(file)).toString('base64')+') format("woff2");font-display:block}'
const fontCss=args['full-font']
 ?face('Pixel12','Art/Fonts/fusion-pixel-12px-proportional-zh_hans.otf.woff2')+'\n'+face('Pixel12ja','Art/Fonts/fusion-pixel-12px-proportional-ja.otf.woff2')
 :face('Pixel12','Web/fonts/pixel12.woff2')+'\n'+face('Pixel12ja','Web/fonts/pixel12-ja.woff2')
const credit='/* Pixel12 = Fusion Pixel Font 12px 的子集，(c) 2022 TakWolf，SIL Open Font License 1.1，https://github.com/TakWolf/fusion-pixel-font */'

// 版权信息：改 Web/meta.json 就行（作者、年份、许可、网址）
const meta=JSON.parse(text('Web/meta.json'))
// 随文件一起分发的第三方许可（字体是 SIL OFL 1.1，要求附上版权声明和许可全文）
const NOTICES=[
 {title:'缝合像素字体 Fusion Pixel Font',note:'界面像素字体，本文件内含其子集',file:'Web/fonts/licenses/fusion-pixel-OFL.txt'},
 {title:'方舟像素字体 Ark Pixel Font',note:'缝合像素字体的组成部分',file:'Web/fonts/licenses/ark-pixel-OFL.txt'},
 {title:'俐方体 11 号 Cubic 11',note:'缝合像素字体的组成部分',file:'Web/fonts/licenses/cubic-11-OFL.txt'},
 {title:'Galmuri',note:'缝合像素字体的组成部分',file:'Web/fonts/licenses/galmuri-LICENSE.txt'},
].map(n=>({title:n.title,note:n.note,text:text(n.file)}))
const metaJs='const RESTANYTIME_META='+JSON.stringify(meta)+',RESTANYTIME_NOTICES='+JSON.stringify(NOTICES)

const css=[credit,fontCss,text('Web/core.css'),text('Web/boss.css')]
const scripts=[metaJs,text('Web/core.js'),text('Web/boss.js')],sources=[text('Web/index.html'),text('Web/core.js'),text('Web/boss.js')]
for(const f of libs){
 if(f.endsWith('.css'))css.push(text('Web/lib/'+f))
 if(f.endsWith('.js')){scripts.push(text('Web/lib/'+f));sources.push(text('Web/lib/'+f))}
}
// 整页小工具（骰子）是一张完整的页面，作为字符串交给外壳，运行时放进独立的框里
const embed=s=>JSON.stringify(s).replace(/<\//g,'<\\/').replace(/<!--/g,'<\\!--')
for(const id of ids){
 const base='Web/games/'+id
 if(existsSync(at(base+'.css')))css.push(text(base+'.css'))
 for(const f of parts(id))scripts.push(text('Web/games/'+f))
 scripts.push(text(base+'.js'));sources.push(text(base+'.js'))
 if(existsSync(at(base+'.html'))){
  const page=text(base+'.html').replace('/*@font*/',()=>fontCss)
  scripts.push('RestAnytime.frame('+JSON.stringify(id)+','+embed(page)+')');sources.push(page)
 }
}
scripts.push('RestAnytime.start()')
for(const s of scripts)if(/<\/script|<!--/i.test(s))throw new Error('脚本里不能出现 </script 或 <!--')

// 每个文件一个 <script>：某个游戏出错不会连累其它游戏
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/--/g,'- -')
const owner=meta.author?'© '+meta.year+' '+meta.author+(meta.license?'，'+meta.license:''):'（未填写版权信息）'
const header='<!--\n '+esc(meta.name)+' v'+esc(meta.version)+'  '+esc(owner)+(meta.website?'\n '+esc(meta.website):'')+
 '\n 内含第三方字体，许可见页面内「关于」：缝合像素字体 Fusion Pixel Font © 2022 TakWolf 等，SIL Open Font License 1.1\n-->'
const html=text('Web/index.html')
 .replace('<meta charset="UTF-8">',()=>'<meta charset="UTF-8">\n'+header+(meta.author?'\n<meta name="author" content="'+esc(meta.author)+'">\n<meta name="copyright" content="'+esc(owner)+'">':''))
 .replace('/*@css*/',()=>css.join('\n'))
 .replace('<!--@js-->',()=>scripts.map(s=>'<script>\n'+s+'\n</script>').join('\n'))
mkdirSync(at('build/'),{recursive:true})
const out=args.out?String(args.out):at('build/restanytime.html')
writeFileSync(out,html)
console.log((args.out||'build/restanytime.html')+'  v'+meta.version+'  '+(Buffer.byteLength(html)/1024).toFixed(0)+' KB  游戏: '+ids.join(' '))
if(!meta.author)console.log('提醒：Web/meta.json 里还没有填写作者（author），页面上不会显示你的版权')

// 提醒：界面用到了字体子集里没有的字（会退回系统字体，样子不统一）
if(!args['full-font']){
 const have=new Set(text('Web/fonts/pixel12.chars.txt'))
 const ignore=new Set('≡⎇≥') // 只出现在伪装页（用系统字体）或注释里
 const missing=[...new Set(sources.join(''))].filter(c=>c.charCodeAt(0)>0x7f&&!have.has(c)&&!ignore.has(c))
 if(missing.length)console.log('字体缺字：'+missing.join('')+'  → 运行 build/venv/bin/python Tools/subset-font.py 后重新构建（第一次用先看那个文件开头）')
}
