// 骰子是一张完整的页面（dice.html），由 build.mjs 注入后放进独立的框里。
RestAnytime.register({
 id:'dice',cat:'tool',name:'骰子',desc:'D4 到 D100，可混合投掷',
 icon:[
  '................',
  '..############..',
  '.#wwwwwwwwwwww#.',
  '.#wwwwwwwwwwww#.',
  '.#ww##wwww##ww#.',
  '.#ww##wwww##ww#.',
  '.#wwwwwwwwwwww#.',
  '.#wwwwwrrwwwww#.',
  '.#wwwwwrrwwwww#.',
  '.#wwwwwwwwwwww#.',
  '.#ww##wwww##ww#.',
  '.#ww##wwww##ww#.',
  '.#wwwwwwwwwwww#.',
  '.#wwwwwwwwwwww#.',
  '..############..',
  '................']
})
RestAnytime.strings('dice',{en:{'骰子':'Dice','D4 到 D100，可混合投掷':'D4 to D100, mixed rolls too'},ja:{'骰子':'サイコロ','D4 到 D100，可混合投掷':'D4〜D100、ミックスも可'}})
