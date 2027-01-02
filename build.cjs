const fs=require('node:fs'),path=require('node:path');
const root=__dirname;
const read=p=>fs.readFileSync(path.join(root,'src',p),'utf8');
let html=read('index.template.html');
for(const [token,p] of [['STYLE','style.css'],['CLOCK','clock.js'],['PROGRESS','progression.js'],['RELATIONSHIPS','relationships.js'],['RAIDDATA','raid-data.js'],['EQUIPMENT','equipment.js'],['ITEMS','items.js'],['CLASSES','classes.js'],['COMBAT','combat.js'],['RAIDS','raids.js'],['PVP','pvp.js'],['PLAYERS','players.js'],['ALLEGIANCES','allegiances.js'],['WORLDEVENTS','world-events.js'],['ENGINE','engine.js'],['MAP','map.js'],['SOCIALUI','social-ui.js'],['APP','app.js']]){
  html=html.replace('/*'+token+'*/',()=>read(p));
}
fs.writeFileSync(path.join(root,'index.html'),html);
console.log('Built index.html',Buffer.byteLength(html),'bytes');
