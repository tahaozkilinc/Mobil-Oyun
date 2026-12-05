const fs=require('fs');global.window={};
const R=require('path').join(__dirname,'..','web');for(const f of ['config.js','data.js']) new Function('window',fs.readFileSync(require('path').join(R,f),'utf8'))(window);
const h=fs.readFileSync(require('path').join(R,'game.js'),'utf8');const code=h.slice(h.indexOf('/*SIM*/'),h.indexOf('/*END*/'));
const C=k=>window.CONFIG[k].value;
const api=new Function('window','C',code+';return {S,spawn,setup,step,fighting,total};')(window,C);
const {S,spawn,setup,step,fighting,total}=api;const UD=window.DATA.UNITS;
function form(team,type,n,cols,cx,cz){const s=UD[type],sx=s.r*2+.5,sz=sx*1.25,dir=team?-1:1;for(let i=0;i<n;i++){const c=i%cols,r=Math.floor(i/cols);spawn(type,team,cx+(c-(cols-1)/2)*sx,cz+dir*r*sz)}}
function run(b,player,trials=12){let w=0,t=0,cost=0;for(let k=0;k<trials;k++){setup(b.sides,b.mods,1000+k,b.bounds);
 if(b.walls)for(let x=b.walls.from;x<=b.walls.to+.01;x+=b.walls.step)spawn('sur',1,x,b.walls.z);
 for(const e of b.enemy)form(1,...e);cost=0;for(const p of player){form(0,...p);cost+=UD[p[0]].cost*p[1]}
 let time=0,wi=0;while(time<240){ if(b.waves&&wi<b.waves.length&&time>=b.waves[wi].t){const w=b.waves[wi];if(w.flip){S.units.filter(u=>u.team===1&&u.alive&&!u.rout&&!u.s.fixed&&!u.s.support&&(!w.ftype||u.type===w.ftype)).sort((a,c)=>c.x-a.x).slice(0,w.flip).forEach(u=>{u.team=0;u.mor=110;u.tgt=null})}else for(const e of w.units)form(w.team||1,...e);wi++}
  if(!fighting(0)||(!fighting(1)&&!(b.waves&&wi<b.waves.length&&!b.waves[wi].flip)))break; step(1/30);time+=1/30}
 t+=time;if(fighting(0)>0&&fighting(1)==0)w++}
 return `cost ${cost}/${b.gold} win ${w}/${trials} t ${(t/trials).toFixed(0)}s`}
const B=Object.fromEntries(window.DATA.BATTLES.map(b=>[b.id,b]));
const T=JSON.parse(fs.readFileSync(require('path').join(__dirname,'armies.json'),'utf8'));
const only=process.argv[2];
for(const id in T){if(only&&id!==only)continue;console.log(id);for(const p of T[id])console.log('  ',p.map(x=>x[0]+x[1]).join(' '),run(B[id],p))}
