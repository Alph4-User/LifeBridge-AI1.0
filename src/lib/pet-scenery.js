// Stylized original pixel landscapes; landmarks are illustrative, not to scale.
export const scenes=[
{id:'bay',name:'港珠澳大桥',note:'跨海大桥 · 湾区天际线',sky:'#a9d5df',horizon:'#fff0cf',sea:'#5198ab',far:'#91b7b8',near:'#567e89',gold:'#efbd67'},
{id:'hk',name:'香港',note:'维港 · 中银大厦 · 摩天轮',sky:'#98c3e4',horizon:'#f5ddd1',sea:'#477fa6',far:'#8fa9c4',near:'#405c79',gold:'#f4ca83'},
{id:'mo',name:'澳门',note:'旅游塔 · 新葡京 · 大三巴',sky:'#e0b5d5',horizon:'#ffe6b7',sea:'#827eaf',far:'#b79bad',near:'#765c86',gold:'#ffd27e'},
{id:'zh',name:'珠海',note:'日月贝 · 渔女 · 情侣路',sky:'#a8d8ca',horizon:'#fff1ca',sea:'#4f9e9d',far:'#8abbb0',near:'#4e827b',gold:'#f1c36f'}];
export function sceneFor(id){return scenes.find(s=>s.id===id)||scenes[0]}
function poly(c,p,color){c.fillStyle=color;c.beginPath();p.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fill()}
function rect(c,x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
function line(c,p,color,w=1){c.strokeStyle=color;c.lineWidth=w;c.beginPath();p.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.stroke()}
function buildings(c,x,y,color,hs){hs.forEach((h,i)=>rect(c,x+i*15,y-h,12,h,color))}
function landmarks(c,id,x,y){
 c.save();c.translate(Math.round(x),y);
 if(id==='hk'){
 rect(c,18,-91,21,91,'#4a6880');rect(c,22,-97,13,6,'#4a6880');rect(c,27,-105,3,8,'#4a6880');
 for(let i=0;i<8;i++)rect(c,23,-84+i*9,11,2,'#a6d1dc');
 poly(c,[[59,0],[59,-72],[74,-98],[88,-81],[88,0]],'#567b95');
 line(c,[[59,-72],[88,-38],[59,0]],'#d5edf1',1.5);line(c,[[88,-81],[59,-38],[88,0]],'#d5edf1',1.5);
 rect(c,106,-58,21,58,'#406078');rect(c,109,-64,15,6,'#406078');
 c.strokeStyle='#f6e6d0';c.lineWidth=2;c.beginPath();c.arc(156,-23,19,0,Math.PI*2);c.stroke();
 for(let i=0;i<8;i++){const t=i*Math.PI/4;line(c,[[156,-23],[156+19*Math.cos(t),-23+19*Math.sin(t)]],'#f6e6d0');rect(c,Math.round(154+19*Math.cos(t)),Math.round(-25+19*Math.sin(t)),4,4,'#edb596')}
 poly(c,[[144,0],[156,-23],[168,0]],'#69899b');
 }else if(id==='mo'){
 poly(c,[[20,0],[27,-80],[32,-80],[39,0]],'#71627d');rect(c,20,-83,20,6,'#eee0d2');rect(c,23,-88,14,5,'#eee0d2');rect(c,29,-111,3,23,'#eee0d2');
 poly(c,[[61,0],[64,-29],[51,-55],[56,-76],[78,-92],[100,-76],[105,-55],[92,-29],[95,0]],'#d9a450');
 poly(c,[[78,-92],[64,-52],[78,-33],[92,-52]],'#f9d894');
 for(let i=0;i<5;i++)rect(c,66,-70+i*8,24,2,'#805b63');
 rect(c,126,-32,42,32,'#e3ccb1');rect(c,133,-47,28,15,'#e3ccb1');poly(c,[[133,-47],[147,-58],[161,-47]],'#e3ccb1');
 for(const p of [[143,-23,8,23],[131,-25,5,9],[158,-25,5,9],[143,-41,8,9],[146,-64,2,10],[142,-61,10,2]])rect(c,...p,'#8b6d73');
 }else if(id==='zh'){
 poly(c,[[12,0],[11,-23],[20,-48],[35,-71],[47,-53],[53,-23],[49,0]],'#f3eee1');
 poly(c,[[43,0],[47,-19],[58,-40],[70,-48],[80,-29],[85,0]],'#d9e9e5');
 for(let i=0;i<5;i++)line(c,[[35,-69],[16+i*7,-1]],'#a3c5c4');
 rect(c,112,-7,34,7,'#749998');rect(c,124,-33,10,26,'#749998');rect(c,127,-43,6,10,'#749998');
 poly(c,[[126,-32],[116,-16],[139,-16],[132,-32]],'#a8c5bf');
 line(c,[[127,-35],[119,-51],[130,-57]],'#a8c5bf',3);line(c,[[133,-35],[140,-51],[130,-57]],'#a8c5bf',3);rect(c,127,-62,6,6,'#f8eac0');
 rect(c,168,-20,3,18,'#628e79');poly(c,[[158,-15],[169,-30],[180,-15]],'#79a58a');
 }else{
 rect(c,22,-58,15,58,'#688b96');rect(c,28,-67,3,9,'#688b96');rect(c,51,-79,19,79,'#688b96');
 poly(c,[[86,0],[88,-46],[104,-66],[119,-46],[121,0]],'#d4bd8d');
 poly(c,[[136,0],[138,-18],[148,-39],[159,-48],[173,-27],[179,0]],'#e9eee6');rect(c,196,-49,13,49,'#829eab');rect(c,218,-64,17,64,'#829eab');
 }
 c.restore();
}
const wrap=(n,w)=>((n%w)+w)%w;
export function drawScene(c,id,offset=0,phase=0){
 const s=sceneFor(id),g=c.createLinearGradient(0,0,0,150);g.addColorStop(0,s.sky);g.addColorStop(1,s.horizon);rect(c,0,0,320,180,g);
 c.fillStyle='#fff0c7';c.beginPath();c.arc(258,28,14,0,Math.PI*2);c.fill();
 for(let i=-1;i<4;i++){const x=Math.round(i*160+20-wrap(offset*.12,160));rect(c,x,19,26,5,'#ffffff60');rect(c,x+7,14,15,5,'#ffffff60')}
 for(let i=-1;i<4;i++)buildings(c,Math.round(i*120-wrap(offset*.25,120)),140,s.far,[22,43,31,53,37,47,26,39]);
 for(let i=-1;i<3;i++){const x=Math.round(i*320-wrap(offset*.65,320));buildings(c,x,140,s.near,[18,27,20]);landmarks(c,id,x+47,140);buildings(c,x+247,140,s.near,[29,46,24,37])}
 rect(c,0,148,320,32,s.sea);
 for(let i=-1;i<16;i++)rect(c,Math.round(i*23+wrap(phase,23)),157+wrap(i,3)*7,10,2,'#ffffff38');
 // Fixed deck preserves existing collision and character coordinates.
 c.strokeStyle=s.gold;c.lineWidth=2;c.beginPath();c.moveTo(8,142);c.quadraticCurveTo(160,72,312,142);c.stroke();
 for(let x=28;x<=292;x+=24){const t=(x-8)/304;line(c,[[x,142-140*t*(1-t)],[x,142]],s.gold)}
 rect(c,0,142,320,8,'#234b58');rect(c,0,142,320,2,'#d4dbcf');
 for(let i=-1;i<20;i++)rect(c,Math.round(i*20-wrap(offset,20)),146,9,1,'#ffffff70');
}
