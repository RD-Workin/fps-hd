// Class choice outside Compétitif: pick, slots, ammo kept, next round / respawn, in every mode; Compétitif unchanged.
// node scripts/weapons/loadouttest.cjs [outdir]   (vite dev server on :5199). Steps the game by hand, draw loop stopped.
const { chromium } = require('playwright');
const out=process.argv[2];
(async()=>{
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-proxy-server']});
 const p=await b.newPage({viewport:{width:1280,height:720}});const errs=[];
 p.on('pageerror',e=>errs.push(e.message+' '+(e.stack||'').split('\n')[1]));
 await p.route(u=>!u.href.startsWith('http://localhost'),r=>r.abort());
 await p.addInitScript(()=>localStorage.setItem('nova.classes',JSON.stringify({index:0,list:['rifle','kr7','c2','vega','brisant'].map(w=>({primary:w,secondary:'p9'}))})));
 await p.goto('http://localhost:5199/',{waitUntil:'commit'});
 await p.waitForFunction(()=>window.__ctx&&window.__ctx.hud&&!window.__ctx.loading,null,{timeout:400000});
 console.log('loaded');
 // draw loop stopped: we step by hand
 await p.evaluate(()=>{const c=window.__ctx;window.requestAnimationFrame=()=>0;Object.defineProperty(c.input,'locked',{get:()=>true,configurable:true});c.world.setQuality('low');
  c.paused=false;});
 const step=(n,shot)=>p.evaluate(([n,shot])=>{const c=window.__ctx,dt=1/30;for(let i=0;i<n;i++){c.paused=false;c.time+=dt;c.player.update(dt);c.weapon.update(dt);c.game.update(dt);c.hud.update(dt);c.input.endFrame();}if(shot)c.world.render(dt);return 0;},[n,shot]);
 const st=()=>p.evaluate(()=>{const c=window.__ctx,w=c.weapon;return {mode:c.game.mode,ph:c.game.phase,alive:c.player.alive,team:c.player.team,pref:w.loadout.primary,cur:w.current,mag:w.mag,res:w.reserve,slots:{...(w.slots||{})},open:w.loadout.open,ls:JSON.parse(localStorage.getItem('nova.classes')).index};});
 const ok=(c,m,x)=>console.log(c?'OK  ':'FAIL',m,c?'':JSON.stringify(x));
 const start=m=>p.evaluate(m=>{const c=window.__ctx;if(c.game.started)c.game.stop?.();c.game.setMode(m);if(m==='sd'||m==='comp')c.game.setTeamSizes?.(3,3);if(c.game.started)c.game.restart();else c.game.start();document.querySelector('.nv-menu')?.classList.remove('on');},m);
 let s;
 for(const m of ['sd','ctf','ffa','tdm','zombie']){
  await p.evaluate(()=>window.__ctx.weapon.loadout.select(0));await start(m);await step(2);
  for(const id of ['rifle','kr7','c2','frelon','vega','brisant','enclume','sr3','sniper']){await p.evaluate(id=>window.__ctx.weapon.loadout.setPrimary(id),id);await step(1);s=await st();if(s.cur!==id||s.slots.primary!==id)ok(false,m+' pick '+id,s);}
  await p.evaluate(()=>window.__ctx.weapon.loadout.setPrimary('rifle'));
  await p.keyboard.press('ArrowRight');await step(20);s=await st();ok(s.cur==='kr7'&&s.open&&s.ls===1,m+' freeze: → picks KR-7',s);
  await p.keyboard.press('Digit2');await step(2);s=await st();ok(s.cur==='p9',m+' freeze: key 2 = pistol',s);
  await p.mouse.wheel(0,100);await p.waitForTimeout(100);await step(2);s=await st();ok(s.cur==='c2',m+' wheel in freeze picks C-2',s);
  await p.evaluate(()=>dispatchEvent(new KeyboardEvent('keydown',{code:'Digit1'})));await step(20);s=await st();ok(s.cur==='kr7',m+' D-pad left picks KR-7',s);
  if(out)await step(1,true),await p.screenshot({path:`${out}/${m}_freeze.png`});
  await p.evaluate(()=>{window.__ctx.game.phaseTimeLeft=0.01});for(let k=0;k<20&&(await st()).ph==='freeze';k++)await step(30);
  s=await st();ok(s.ph==='live'&&!s.open,m+' live, picker closed',s);
  await p.evaluate(()=>{window.__ctx.weapon.mag=11;window.__ctx.weapon.reserve=44;});
  await p.keyboard.press('Digit2');await step(25);s=await st();const pist=s.cur;ok(['p9','g45'].includes(pist),m+' live: 2 = pistol',s);
  await p.evaluate(()=>{const c=window.__ctx;c.player.frozen=false;c.input.firePressed=true;});await step(1);const s2=await st();ok(s2.mag===s.mag-1,m+' pistol fires',s2);
  if(out)await step(8),await step(1,true),await p.screenshot({path:`${out}/${m}_pistol.png`});
  await p.mouse.wheel(0,100);await p.waitForTimeout(100);await step(3);s=await st();ok(s.cur==='kr7'&&s.mag===11,m+' wheel back to primary, ammo kept',s);
  await p.keyboard.press('Digit2');await step(3);const s3=await st();ok(s3.mag===s2.mag,m+' pistol ammo kept',s3);
  await p.evaluate(()=>window.__ctx.weapon.loadout.select(3));await step(2);s=await st();ok(s.cur===pist&&s.slots.primary==='kr7',m+' pick while alive waits',s);
  if(m==='sd'){await p.evaluate(()=>{const g=window.__ctx.game;for(const b of window.__ctx.bots.list)if(b.team!==window.__ctx.player.team)window.__ctx.combat.applyDamage(b,999,window.__ctx.player,{});});for(let k=0;k<30&&(await st()).ph!=='freeze';k++)await step(30);await step(3);s=await st();ok(s.cur==='vega',m+' applied next round',s);continue;}
  await p.evaluate(()=>{const c=window.__ctx;c.player.protectedUntil=0;c.combat.applyDamage(c.player,999,c.bots.list[0],{});});await step(10);s=await st();ok(!s.alive&&s.open,m+' dead: picker open',s);
  await p.keyboard.press('ArrowRight');s=await st();ok(s.pref==='brisant',m+' dead: → picks Brisant',s);
  if(out)await step(5,true),await p.screenshot({path:`${out}/${m}_dead.png`});
  if(m==='zombie')await p.evaluate(()=>{const c=window.__ctx;c.zombies?.clear?.();c.player.spawn(c.player.position.clone(),0,'ATK');c.weapon.resetForRound();});
  for(let k=0;k<40&&!(await st()).alive;k++)await step(15);await step(3);s=await st();ok(s.alive&&s.cur==='brisant'&&s.mag===8&&!s.open,m+' respawn with Brisant, full',s);
 }
 await start('comp');await step(3);s=await st();ok(!s.open&&['p9','g45'].includes(s.cur)&&!s.slots.primary,'comp: pistol only, no picker',s);
 await p.evaluate(()=>window.__ctx.weapon.loadout.setPrimary('sniper'));await step(3);s=await st();ok(['p9','g45'].includes(s.cur),'comp ignores the choice',s);
 ok(await p.evaluate(()=>!document.querySelector('.nv-slots').classList.contains('on')),'comp: no slot panel');
 await p.evaluate(()=>{const c=window.__ctx;c.player.money=9000;c.game.buy(c.player,'kr7');});await p.keyboard.press('Digit2');await step(3);s=await st();ok(s.cur!=='kr7','comp: 2 = pistol',s);await p.keyboard.press('Digit1');await step(3);s=await st();ok(s.cur==='kr7','comp: 1 = bought weapon',s);
 console.log('errors',JSON.stringify([...new Set(errs)].slice(0,8)));await b.close();
})();
