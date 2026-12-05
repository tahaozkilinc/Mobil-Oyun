/* PROTOTYPE - NOT FOR PRODUCTION
   Tarih Savaslari - simulation (pure, between SIM markers) and 3D presentation. */
{
const C = k => window.CONFIG[k].value;

/*SIM*/
const UD = window.DATA.UNITS, FD = window.DATA.FACTIONS;
const FX = 60, FZ = 54;
const S = {input:{mx:0, mz:0, face:0, act:false, aim:null}, order:['auto','auto'], leader:[null,null], units:[], proj:[], fx:{}, dead:[0,0], fled:[0,0], fac:['kirmizi','mavi'], mod:{0:{},1:{}}, flagN:[0,0], auraT:0, cache:{}, bx:48};
let seed = 1;
function rng(){ seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
const rnd = (a,b) => a + rng()*(b-a);
const call = (k,...a) => { const f = S.fx[k]; if (f) f(...a); };

function stats(type, team){
  const key = type + '|' + team; if (S.cache[key]) return S.cache[key];
  const base = UD[type], f = FD[S.fac[team]] || {}, b = (f.buff || {})[type] || {}, m = S.mod[team] || {};
  const s = Object.assign({}, base);
  s.hp = base.hp*(b.hp || 1)*(base.fixed ? 1 : C('hpScale')); s.dmg = base.dmg*(b.dmg || 1); s.rng = base.rng*(b.rng || 1);
  s.spd = base.spd*(b.spd || 1)*(m.spd || 1); if (b.armor) s.armor = b.armor; if (b.arrowproof) s.arrowproof = b.arrowproof;
  return (S.cache[key] = s);
}
function setup(facs, mods, sd, bx){
  S.bx = bx || FX; S.units = []; S.proj = []; S.dead = [0,0]; S.fled = [0,0]; S.flagN = [0,0]; S.auraT = 0; S.cache = {};
  S.fac = facs; S.mod = {0:(mods && mods[0]) || {}, 1:(mods && mods[1]) || {}}; seed = sd | 0;
}
function spawn(type, team, x, z){
  const s = stats(type, team), m = S.mod[team];
  const u = {type, s, team, x, z, y:0, vx:0, vy:0, vz:0, air:false, hp:s.hp, face: team ? 0 : Math.PI,
    cd:rnd(0,.6), rt:0, tgt:null, alive:true, mv:0, at:0, ready:true, rx:0, rt2:0, spin:0, dmx:0, dmz:0,
    mor: m.morale != null ? m.morale : C('moraleStart'), rout:false, fled:false, buff:0, stakeCd:0, flag:false};
  if (type === 'piyade' || type === 'mizrak'){ u.flag = S.flagN[team] % C('flagEvery') === 0; S.flagN[team]++; }
  S.units.push(u); call('spawn', u); return u;
}
const fighter = u => u.alive && !u.s.fixed;
const active = u => fighter(u) && !u.rout && !u.s.support;
function nearest(u){
  let b = null, bd = 1e9; const sg = u.s.siege;
  for (const o of S.units){
    if (!o.alive || o.team === u.team) continue;
    if (o.s.fixed){ if (!(sg && o.s.wall)) continue; } else if (!fighter(o)) continue;
    let d = (o.x-u.x)**2 + (o.z-u.z)**2;
    if (o.rout) d *= 2.5;          // kacani kovalamak yerine once savasani sec
    if (o.s.wall) d *= .5;         // toplar once surlari doever
    if (d < bd){ bd = d; b = o; }
  }
  return b;
}
function lerpA(a, b, t){ let d = b - a; while (d > Math.PI) d -= 2*Math.PI; while (d < -Math.PI) d += 2*Math.PI; return a + d*t; }
function loseMor(u, amt){ if (!fighter(u)) return; u.mor -= amt*(u.s.elite ? C('eliteResist') : 1)*(u.s.ship ? .25 : 1); }
function moraleAround(x, z, team, r, amt){
  for (const o of S.units) if (fighter(o) && o.team === team){ const d = Math.hypot(o.x-x, o.z-z); if (d < r) loseMor(o, amt*(1 - d/r*.5)); }
}

// oyuncu saldirisi: yakin dovuste onundeki dusmana, menzillide nisangahin gosterdigi yere
function playerAttack(u){
  const s = u.s, I = S.input, fx = Math.sin(u.face), fz = Math.cos(u.face);
  u.at = .32;
  if (!s.proj){
    let best = null, bd = 1e9;
    for (const o of S.units){ if (!fighter(o) || o.team === u.team) continue; const dx = o.x - u.x, dz = o.z - u.z, d = Math.hypot(dx, dz);
      if (d > s.rng + s.r + o.s.r + .9) continue; if ((dx*fx + dz*fz)/(d || 1) < .35) continue; if (d < bd){ bd = d; best = o; } }
    if (best){ const d = bd || .01; attack(u, best, d, (best.x - u.x)/d, (best.z - u.z)/d); u.at = .32; }
    return;
  }
  const ax = I.aim ? I.aim.x : u.x + fx*12, az = I.aim ? I.aim.z : u.z + fz*12;
  let dx = ax - u.x, dz = az - u.z; const d = Math.max(1, Math.min(s.rng*1.1, Math.hypot(dx, dz))); const n = Math.hypot(dx, dz) || 1; dx /= n; dz /= n;
  if (s.proj === 'kursun'){
    let tg = null, bd = 6; for (const o of S.units){ if (!fighter(o) || o.team === u.team) continue; const q = (o.x - ax)**2 + (o.z - az)**2; if (q < bd){ bd = q; tg = o; } }
    if (tg && Math.hypot(tg.x - u.x, tg.z - u.z) <= s.rng*1.2){ S.src = u; hit(tg, s.dmg*1.1, 'kursun', dx, dz, 0); call('gun', u, tg, true); }
    else call('gun', u, {x:ax, z:az}, false);
    return;
  }
  attack(u, {x:u.x + dx*d, z:u.z + dz*d, dmx:0, dmz:0, s:{r:0}}, d, dx, dz);
}
function hit(t, dmg, kind, dx, dz, kp){
  const src = S.src; S.src = null;
  if (!t.alive) return;
  if (t.s.arrowproof && kind === 'ok') dmg *= t.s.arrowproof;   // efsanevi dev derisi: ok islemez, kilic ister
  if (t.s.armor && kind === 'kilic') dmg *= t.s.armor;
  else if (t.s.armor && kind === 'ok') dmg *= (1 + t.s.armor)/2;
  t.hp -= dmg; call('hit', t, kind, src);
  if (t.hp <= 0) S.killer = src;
  if (t.s.fixed){ if (t.hp <= 0) die(t, dx, dz, 0); return; }
  if (t.s.ship) kp *= .08; else if (t.s.mount) kp *= t.type === 'fil' ? .15 : .45;
  if (kp > 0){ t.air = true; t.vx = dx*kp; t.vz = dz*kp; t.vy = kp*.55; }
  else if (kind !== 'ok'){ t.x += dx*.18; t.z += dz*.18; }
  if (t.hp <= 0) die(t, dx, dz, kp);
}
function die(t, dx, dz, kp){
  t.alive = false;
  if (t.s.fixed){ call('die', t, 0); if (t.s.wall) call('breach', t); return; }
  if (t.s.ship){ t.air = false; t.sink = 0; S.dead[t.team]++; call('die', t, 0); moraleAround(t.x, t.z, t.team, 12, C('moraleAllyDeath')*1.5);
    if (t.s.cmd){ for (const o of S.units) if (o.team === t.team) loseMor(o, C('cmdFall')); call('cmdfall', t); } return; }
  t.air = true;
  const k = Math.max(kp, 2.5);
  t.vx = dx*k; t.vz = dz*k; t.vy = Math.max(t.vy, 2 + k*.4);
  t.spin = rnd(-7,-3) * (kp > 4 ? 1.8 : 1);
  S.dead[t.team]++; call('die', t, kp);
  if (t.s.cmd){ for (const o of S.units) if (o.team === t.team) loseMor(o, C('cmdFall')); call('cmdfall', t); }
  moraleAround(t.x, t.z, t.team, C('moraleDeathR'), C('moraleAllyDeath'));
  if (t.s.bearer){ moraleAround(t.x, t.z, t.team, 10, 10); call('flagfall', t); }
}
function boom(p){
  call('boom', p.x, p.z);
  for (const o of S.units){
    if (!o.alive || o.team === p.team) continue;
    const d = Math.hypot(o.x-p.x, o.z-p.z);
    if (d < p.sp){
      const f = 1 - d/p.sp, dd = d || .01;
      S.src = p.src; hit(o, p.dmg*(.4 + .6*f), 'gulle', (o.x-p.x)/dd, (o.z-p.z)/dd, 5 + 9*f);
    }
  }
  moraleAround(p.x, p.z, 1 - p.team, p.sp*2.2, C('moraleBlast'));
}
function attack(u, t, d, dx, dz){
  const s = u.s; u.at = .32; S.src = u;
  const bm = u.buff > 0 ? C('mehterDmg') : 1;
  if (s.proj === 'ok' || s.proj === 'gulle'){
    const gul = s.proj === 'gulle';
    const sy = gul ? .75 : (s.mount ? 1.9 : 1.3), v = gul ? 26 : (s.mount ? 20 : 22);
    const T0 = d/v, sprd = gul ? 1.2 : .8;
    const tx = t.x + t.dmx*T0 + rnd(-sprd,sprd), tz = t.z + t.dmz*T0 + rnd(-sprd,sprd);
    const dd = Math.max(.5, Math.hypot(tx-u.x, tz-u.z)), T = dd/v, ty = gul ? 0 : 1;
    const p = {kind:s.proj, x:u.x+dx*.5, y:sy, z:u.z+dz*.5, vx:(tx-u.x)/T, vz:(tz-u.z)/T,
      vy:(ty - sy + C('gravity')*T*T/2)/T, team:u.team, src:u, dmg:s.dmg*bm*rnd(.85,1.15), sp:s.splash||0, done:false};
    S.proj.push(p); call('shoot', p, u);
    return;
  }
  if (s.proj === 'kursun'){
    const ok = rng() < .78 - d/60 && !walled(u, t);
    if (ok){ S.src = u; hit(t, s.dmg*bm*rnd(.85,1.15), 'kursun', dx, dz, 0); }
    call('gun', u, t, ok);
    return;
  }
  if (s.fire){ boom({x:t.x, z:t.z, team:u.team, dmg:s.dmg, sp:s.splash}); call('fire', u); die(u, 0, 0, 0); return; }
  let dmg = s.dmg*bm*rnd(.8,1.2), kp = 0;
  if (s.anti && t.s.mount && !t.s.ship) dmg *= s.anti;
  // arkadan vurus: hedefin baktigi yon ile saldiranin geldigi yon
  const rear = Math.sin(t.face)*(-dx) + Math.cos(t.face)*(-dz) < -.35;
  if (rear){ dmg *= C('flankRear'); loseMor(t, C('moraleRear')); }
  if (s.knock && !kp) kp = s.knock*.8;
  if (s.charge && u.ready){
    dmg *= 2.2; kp = 7; u.ready = false; call('charge', u);
    loseMor(t, C('moraleCharge')); moraleAround(t.x, t.z, t.team, 3, C('moraleCharge')/3);
    if (t.s.anti){ S.src = t; hit(u, 30, 'kilic', -dx, -dz, 0); S.src = u; }
  }
  hit(t, dmg, 'kilic', dx, dz, kp);
  if (s.trample){
    const R2 = s.trample, cx = u.x + dx*R2*.8, cz = u.z + dz*R2*.8;
    for (const o of S.units) if (fighter(o) && o.team !== u.team && o !== t && Math.hypot(o.x-cx, o.z-cz) < R2){ const ox = o.x - cx, oz = o.z - cz, od = Math.hypot(ox, oz) || 1, rx = ox/od*.7 + dx*.5, rz = oz/od*.7 + dz*.5, rn = Math.hypot(rx, rz) || 1;
      S.src = u; hit(o, dmg*.5, 'kilic', rx/rn, rz/rn, (s.knock || 5)*(1.15 - od/R2*.5)); }   // carpma noktasindan disa dogru savrulur
  }
  call('melee', u, t, rear);
}
function auras(tick){
  for (const u of S.units) if (u.alive) u.buff = Math.max(0, u.buff - tick);
  for (const a of S.units){
    if (!fighter(a) || a.rout) continue;
    const mh = a.s.support, fl = a.flag, fr = a.s.fear, cm = a.s.cmd;
    if (!mh && !fl && !fr && !cm) continue;
    const R = mh ? C('mehterRadius') : cm ? C('cmdRadius') : fl ? C('flagRadius') : 6;
    for (const o of S.units){
      if (!fighter(o)) continue;
      const d = Math.hypot(o.x-a.x, o.z-a.z); if (d > R) continue;
      if (o.team === a.team){
        if (mh){ o.mor += C('mehterMorale')*tick; o.buff = .35; }
        if (fl) o.mor += C('flagMorale')*tick;
        if (cm){ o.mor += C('cmdMorale')*tick; o.buff = .35; }
      } else if (fr) loseMor(o, C('elephantFear')*tick);
    }
  }
}
// sur, arkasindaki hedefe giden kursunu durdurur (ok ve gulle ustunden asar)
function walled(u, t){
  for (const w of S.units){
    if (!w.alive || !w.s.wall || w.team === u.team) continue;
    if ((u.z - w.z)*(t.z - w.z) >= 0) continue;
    const f = (w.z - u.z)/(t.z - u.z), xc = u.x + (t.x - u.x)*f;
    if (Math.abs(xc - w.x) < 1.05) return true;
  }
  return false;
}
function enemyNear(u, r){ for (const o of S.units) if (active(o) && o.team !== u.team && Math.abs(o.x-u.x) < r && Math.abs(o.z-u.z) < r) return true; return false; }

function step(dt){
  const L = S.units, G = C('gravity');
  S.fixedL = L.filter(u => u.s.fixed && !u.s.wall);
  S.auraT += dt; if (S.auraT >= .25){ auras(S.auraT); S.auraT = 0; }
  for (const u of L){
    if (u.air){
      u.vy -= G*dt; u.x += u.vx*dt; u.y += u.vy*dt; u.z += u.vz*dt;
      if (!u.alive) u.rx += u.spin*dt;
      if (u.y <= 0){
        if (u.vy < -6) call('thud', u);
        u.y = 0; u.vy = 0; u.vx *= .35; u.vz *= .35;
        if (!u.alive || Math.hypot(u.vx,u.vz) < 1.2){
          u.air = false;
          if (!u.alive){ const k = Math.round((u.rx - Math.PI/2)/Math.PI); u.rt2 = Math.PI/2 + k*Math.PI; }
        }
      }
      continue;
    }
    if (!u.alive){ if (u.s.ship) u.sink = Math.min(5, (u.sink || 0) + dt*.5); else u.rx += (u.rt2 - u.rx)*Math.min(1, dt*10); continue; }
    if (u.s.fixed) continue;
    const s = u.s;
    u.cd -= dt; u.rt -= dt; u.at = Math.max(0, u.at - dt); u.stakeCd -= dt; u.mv = 0; u.dmx = 0; u.dmz = 0;
    // moral
    const top = Math.max(100, S.mod[u.team].morale || 0);
    if (!u.rout){
      u.mor = Math.min(top, u.mor + C('moraleRegen')*dt);
      if (u.mor < C('moraleRout')){ u.rout = true; u.tgt = null; call('rout', u); }
    } else {
      if (!enemyNear(u, 8)) u.mor = Math.min(top, u.mor + C('moraleRegen')*.6*dt);
      if (u.mor > C('moraleRally') && !enemyNear(u, 7)){ u.rout = false; call('rally', u); }
    }
    // oyuncunun yonettigi birlik: yapay zeka yerine joystick/WASD
    if (u.ctl){
      u.rout = false; u.mor = Math.max(u.mor, 60);
      const I = S.input;
      if (I.mx || I.mz){ const sp = s.spd*1.15*dt; u.x += I.mx*sp; u.z += I.mz*sp; u.mv = s.spd*1.15; u.dmx = I.mx*s.spd; u.dmz = I.mz*s.spd; }
      u.face = lerpA(u.face, I.face, Math.min(1, dt*10));
      if (I.act && u.cd <= 0){ I.act = false; u.cd = s.cd; playerAttack(u); } else if (u.cd > 0) I.act = false;
      continue;
    }
    if (u.rout){
      const dir = u.team ? -1 : 1, sp = s.spd*1.1*dt;
      u.z += dir*sp; u.x += Math.sin(u.z*.3 + u.team)*sp*.25; u.mv = s.spd*1.1; u.dmz = dir*s.spd;
      u.face = lerpA(u.face, dir > 0 ? 0 : Math.PI, Math.min(1, dt*6));
      if (Math.abs(u.z) >= FZ - 1){ u.alive = false; u.fled = true; S.fled[u.team]++; call('fled', u); }
      continue;
    }
    if (s.cmd && u.rt <= 0){ const e = nearest(u); u.cmdFight = !!(e && Math.hypot(e.x-u.x, e.z-u.z) < 6); }
    if (s.bearer && u.lead && u.lead.alive){
      // komutanin arkasinda ve yaninda kendi yolunu izler; komutan hizlanirsa geride kalir, sonra yetisir
      // oyuncu komutani yonetirken sancaktarlar kanatlara acilir: kameranin onunu kapatmaz
      const c = u.lead, f = c.face, bk = c.ctl ? .6 : 2.6, sd = c.ctl ? (u.side < 0 ? -3.4 : 3.4) : u.side, bx = c.x - Math.sin(f)*bk + Math.cos(f)*sd, bz = c.z - Math.cos(f)*bk - Math.sin(f)*sd;
      if (u.rt <= 0){ u.tgt = {x:bx + rnd(-.4,.4), z:bz + rnd(-.4,.4)}; u.rt = rnd(.4,.8); }
      const dx = u.tgt.x - u.x, dz = u.tgt.z - u.z, d = Math.hypot(dx, dz);
      if (d > .8){ const v = s.spd*(d > 6 ? 1.15 : d > 2.5 ? 1 : .6), sp = v*dt; u.x += dx/d*sp; u.z += dz/d*sp; u.mv = v; u.dmx = dx/d*v; u.dmz = dz/d*v; u.face = lerpA(u.face, Math.atan2(dx, dz), Math.min(1, dt*5)); }
      else u.face = lerpA(u.face, c.face, Math.min(1, dt*3));
      continue;
    }
    if (s.support || (s.cmd && !u.cmdFight && !s.trample)){
      if (u.rt <= 0){
        let cx = 0, cz = 0, n = 0;
        for (const o of L) if (active(o) && o.team === u.team && o !== u){ cx += o.x; cz += o.z; n++; }
        u.tgt = n ? {x:cx/n, z:cz/n + (u.team ? -1 : 1)*(s.cmd ? 4 : 5)} : null; u.rt = rnd(.5,.9);
      }
      if (u.tgt){
        const dx = u.tgt.x - u.x, dz = u.tgt.z - u.z, d = Math.hypot(dx,dz);
        if (d > 1.5){ const sp = s.spd*dt; u.x += dx/d*sp; u.z += dz/d*sp; u.mv = s.spd; u.face = lerpA(u.face, Math.atan2(dx,dz), Math.min(1, dt*6)); }
      }
      u.at = (u.at || 0); continue;
    }
    if (u.rt <= 0 || !u.tgt || !u.tgt.alive){ u.tgt = nearest(u); u.rt = rnd(.25,.45); }
    const t = u.tgt;
    if (!t) continue;
    let dx = t.x - u.x, dz = t.z - u.z; const d = Math.hypot(dx,dz) || .001; dx /= d; dz /= d;
    const reach = s.proj ? s.rng : s.rng + s.r + t.s.r;
    if (d > 9) u.ready = true;
    let mx = 0, mz = 0, fa = Math.atan2(dx,dz);
    const cornered = Math.abs(u.x) > S.bx - 4 || Math.abs(u.z) > FZ - 4;
    if (s.kite && d < 6 && !cornered){ mx = -dx; mz = -dz; fa = Math.atan2(-dx,-dz); }
    else if (d > reach){ mx = dx; mz = dz; }
    // komutanin emri: bekle (yerinde dur), bana gel (lidere toplan), hucum (serbest)
    const ord = S.order[u.team], ld = S.leader[u.team];
    if (ord === 'hold' && d > reach && d > 5){ mx = 0; mz = 0; }
    else if (ord === 'rally' && ld && ld.alive && d > 5){ const lx = ld.x - u.x, lz = ld.z - u.z, ldd = Math.hypot(lx, lz); if (ldd > 4){ mx = lx/ldd; mz = lz/ldd; fa = Math.atan2(mx, mz); } else { mx = 0; mz = 0; } }
    // kendi kazik/barikat hattinin arkasindaki piyade hatti korur: dusman yaklasana kadar disari cikmaz
    if ((mx || mz) && !s.mount && d > 3.5) for (const f of S.fixedL){ if (f.team !== u.team || !f.alive) continue; const fx = f.x - u.x, fz = f.z - u.z, fd = Math.hypot(fx, fz); if (fd < 1.7 + f.s.r && (fx*mx + fz*mz)/(fd || 1) > .4){ mx = 0; mz = 0; break; } }
    if (mx || mz){ const sp = s.spd*dt; u.x += mx*sp; u.z += mz*sp; u.mv = s.spd; u.dmx = mx*s.spd; u.dmz = mz*s.spd; }
    u.face = lerpA(u.face, fa, Math.min(1, dt*8));
    if (d <= reach + .15 && u.cd <= 0){ u.cd = s.cd*rnd(.85,1.15); attack(u, t, d, dx, dz); }
  }
  // carpisma: sabit engeller (kazik, barikat) hic itilmez
  const A = L.filter(u => u.alive && !u.air);
  for (let i = 0; i < A.length; i++){
    const a = A[i];
    for (let j = i+1; j < A.length; j++){
      const b = A[j], dx = b.x - a.x, dz = b.z - a.z, m = a.s.r + b.s.r;
      if (dx > m || dx < -m || dz > m || dz < -m) continue;
      const d2 = dx*dx + dz*dz; if (d2 >= m*m) continue;
      if (a.s.fixed && b.s.fixed) continue;
      if ((a.s.fixed || b.s.fixed) && a.team === b.team) continue;   // kendi kazik ve barikatinin arasindan gecer
      const d = Math.sqrt(d2) || .01, o = m - d;
      let wa = a.s.fixed ? 0 : b.s.fixed ? 1 : b.s.r/m, wb = b.s.fixed ? 0 : a.s.fixed ? 1 : a.s.r/m;
      a.x -= dx/d*o*wa; a.z -= dz/d*o*wa; b.x += dx/d*o*wb; b.z += dz/d*o*wb;
      const st = a.s.fixed ? a : b.s.fixed ? b : null, mv = st === a ? b : a;
      if (st && mv.team !== st.team && !mv.s.fixed){
        if (st.s.stake && mv.s.mount && mv.stakeCd <= 0){
          mv.stakeCd = .7; const ux = (mv.x - st.x)/d, uz = (mv.z - st.z)/d;
          hit(mv, C('stakeDmg')*C('hpScale'), 'kazik', ux, uz, 3); loseMor(mv, 8); st.hp -= 14; call('hit', st, 'kazik');
        } else st.hp -= (mv.s.mount ? 6 : 12)*dt;
        if (st.hp <= 0 && st.alive) die(st, 0, 0, 0);
      }
    }
  }
  const BX = S.bx; for (const u of L){ u.x = Math.max(-BX, Math.min(BX, u.x)); u.z = Math.max(-FZ, Math.min(FZ, u.z)); }
  for (const p of S.proj){
    if (p.done) continue;
    p.vy -= G*dt; p.x += p.vx*dt; p.y += p.vy*dt; p.z += p.vz*dt;
    if (p.kind === 'ok'){
      for (const o of L){
        if (!fighter(o) || o.team === p.team) continue;
        if (Math.abs(o.x-p.x) < .5 && Math.abs(o.z-p.z) < .5 && p.y < (o.s.mount ? (o.type === 'fil' ? 3.4 : 2.6) : 1.9) && p.y > o.y){
          const v = Math.hypot(p.vx,p.vz) || 1, ax = p.vx/v, az = p.vz/v;
          let dmg = p.dmg;
          if (o.s.shield && !o.rout && Math.sin(o.face)*ax + Math.cos(o.face)*az < -.3) dmg *= C('shieldArrow');
          S.src = p.src; hit(o, dmg, 'ok', ax, az, 0); p.done = true; call('pend', p, false); break;
        }
      }
    }
    if (!p.done && p.y <= 0){
      p.y = 0; p.done = true;
      if (p.kind === 'gulle'){ boom(p); call('pend', p, false); } else call('pend', p, true);
    }
  }
  if (S.proj.length > 40) S.proj = S.proj.filter(p => !p.done);
}
function count(team, f){ let n = 0; for (const u of S.units) if (u.team === team && f(u)) n++; return n; }
const fighting = team => count(team, active);
const total = team => count(team, u => !u.s.fixed);
/*END*/



if (!window.THREE){
  document.body.insertAdjacentHTML('beforeend','<div id="err"><p>3D motoru yüklenemedi / 3D engine failed to load.</p></div>');
  throw new Error('three yok');
}
const $ = id => document.getElementById(id);
const ST = window.STORE, SAVE = ST.state, BATTLES = window.DATA.BATTLES, BID = id => BATTLES.find(b => b.id === id);

/* ---------- dil ---------- */
let lang = SAVE.lang || ((navigator.language || 'tr').toLowerCase().startsWith('tr') ? 'tr' : 'en');
function t(k, v){ let s = (STRINGS[lang] || {})[k]; if (s == null) s = STRINGS.tr[k]; if (s == null) s = k; if (v) s = s.replace(/\{(\w+)\}/g, (m, n) => v[n] != null ? v[n] : m); return s; }
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fname = f => t('faction.' + f);
const uname = (type, f) => (STRINGS[lang] || {})['unit.' + type + '.' + f] || t('unit.' + type + '.name');
// komutan adi; dev bey (Tepegoz, Grendel, Surtr) kendi adini tasir
const cname = u => u.type === 'devbey' ? uname('devbey', S.fac[u.team]) : t('battle.' + cur.id + '.cmd' + u.team);
const yearTxt = y => y == null ? t('ui.sandbox') : y === 'myth' ? t('ui.myth') : y < 0 ? t('ui.bc', {y:-y}) : t('ui.ad', {y});
function applyLang(){
  if (typeof camMode !== 'undefined') $('bCam').textContent = t(camMode === 'cmd' ? 'ui.camCmd' : camMode === 'cine' ? 'ui.camCine' : camMode === 'follow' ? 'ui.camFollow' : 'ui.camFree');
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-t]').forEach(el => el.textContent = t(el.dataset.t));
  document.querySelectorAll('[data-lang]').forEach(b => b.classList.toggle('on', b.dataset.lang === lang));
  $('bMenu').textContent = t('ui.menu'); $('bUndo').textContent = t('ui.undo'); $('bClear').textContent = t('ui.clear');
  $('bGo').textContent = t('ui.fight'); $('bMode').textContent = row ? t('ui.row') : t('ui.single');
  $('bMute').textContent = muted ? t('ui.muted') : t('ui.sound');
  document.title = t('ui.title');
  if ($('bQual')) $('bQual').textContent = t('ui.quality', {q:t('ui.q' + qual)});
}

/* ---------- bayraklar ---------- */
const FLAG = {};
function flagCanvas(id){
  const c = document.createElement('canvas'); c.width = 160; c.height = 100; const x = c.getContext('2d');
  const W = 160, H = 100, gold = '#e3b23c';
  const bg = col => { x.fillStyle = col; x.fillRect(0,0,W,H); };
  const cross = (col, w) => { x.fillStyle = col; x.fillRect(W/2 - w/2, 0, w, H); x.fillRect(0, H/2 - w/2, W, w); };
  const eagle = (col, two) => {
    x.fillStyle = col; x.beginPath();
    x.moveTo(80,40); x.lineTo(30,22); x.lineTo(42,40); x.lineTo(22,46); x.lineTo(46,54); x.lineTo(70,58);
    x.lineTo(72,80); x.lineTo(80,72); x.lineTo(88,80); x.lineTo(90,58); x.lineTo(114,54); x.lineTo(138,46); x.lineTo(118,40); x.lineTo(130,22); x.closePath(); x.fill();
    if (two){ x.beginPath(); x.arc(70,32,7,0,7); x.arc(90,32,7,0,7); x.fill(); x.fillRect(66,30,8,14); x.fillRect(86,30,8,14); }
    else { x.beginPath(); x.arc(80,30,8,0,7); x.fill(); x.fillRect(76,30,8,14); }
  };
  const crescent = (cx, cy, r, col, back) => { x.fillStyle = col; x.beginPath(); x.arc(cx,cy,r,0,7); x.fill(); x.fillStyle = back; x.beginPath(); x.arc(cx + r*.35, cy, r*.8, 0, 7); x.fill(); };
  const lily = (cx, cy, s) => { x.fillStyle = gold; x.beginPath(); x.moveTo(cx, cy - 10*s); x.lineTo(cx + 4*s, cy); x.lineTo(cx, cy + 9*s); x.lineTo(cx - 4*s, cy); x.closePath(); x.fill();
    x.beginPath(); x.ellipse(cx - 7*s, cy, 4*s, 7*s, -.5, 0, 7); x.ellipse(cx + 7*s, cy, 4*s, 7*s, .5, 0, 7); x.fill(); x.fillRect(cx - 9*s, cy + 2*s, 18*s, 3*s); };
  switch (id){
    case 'hitit': bg('#8a3b1d'); eagle(gold, true); break;
    case 'misir': bg('#1f4f8f'); x.fillStyle = gold; for (let i = 0; i < 5; i++) x.fillRect(0, i*20 + 8, W, 5);
      x.strokeStyle = '#f2ecd8'; x.lineWidth = 9; x.beginPath(); x.ellipse(80,32,12,15,0,0,7); x.stroke(); x.fillStyle = '#f2ecd8'; x.fillRect(75,44,10,44); x.fillRect(58,50,44,9); break;
    case 'makedon': bg('#6a2479'); x.strokeStyle = gold; x.lineWidth = 7; x.beginPath(); x.arc(80,50,26,0,7); x.stroke(); x.fillStyle = gold; x.beginPath(); x.arc(80,50,9,0,7); x.fill(); break;
    case 'pers': bg('#a8261c'); x.fillStyle = gold; x.save(); x.translate(80,50); x.rotate(Math.PI/4); x.fillRect(-26,-26,52,52); x.fillStyle = '#a8261c'; x.fillRect(-14,-14,28,28); x.fillStyle = gold; x.fillRect(-6,-6,12,12); x.restore(); break;
    case 'kartaca': bg('#1f5f7a'); x.fillStyle = '#f2ecd8'; x.beginPath(); x.moveTo(80,40); x.lineTo(100,88); x.lineTo(60,88); x.closePath(); x.fill(); x.fillRect(54,38,52,8); x.beginPath(); x.arc(80,24,11,0,7); x.fill(); break;
    case 'roma': bg('#9e1b16'); x.strokeStyle = gold; x.lineWidth = 6; x.strokeRect(8,8,W-16,H-16); x.fillStyle = gold; x.font = '900 34px Georgia,serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('SPQR', 80, 52); break;
    case 'norman': bg('#d8a52a'); cross('#a8261c', 16); break;
    case 'sakson': bg('#2a5e33'); x.fillStyle = gold; x.beginPath(); x.moveTo(30,70); x.lineTo(60,40); x.lineTo(80,55); x.lineTo(110,25); x.lineTo(132,30); x.lineTo(112,42); x.lineTo(118,60); x.lineTo(96,52); x.lineTo(78,72); x.lineTo(58,58); x.closePath(); x.fill(); break;
    case 'selcuklu': bg('#1f8a88'); eagle(gold, true); break;
    case 'bizans': bg('#7b1f3a'); cross(gold, 12); x.fillStyle = gold; x.font = '900 26px Georgia,serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      [[40,25],[120,25],[40,76],[120,76]].forEach(([a,b],i) => { x.save(); x.translate(a,b); if (i % 2 === 0) x.scale(-1,1); x.fillText('B',0,0); x.restore(); }); break;
    case 'eyyubi': bg('#d9b51c'); eagle('#5a3e12', false); break;
    case 'hacli': bg('#f1eee6'); cross('#b0261c', 18); break;
    case 'osmanli': bg('#b8261e'); crescent(76, 50, 26, '#f6f2ea', '#b8261e'); break;
    case 'timur': bg('#1d2a5c'); x.fillStyle = gold; [[80,30],[64,60],[96,60]].forEach(([a,b]) => { x.beginPath(); x.arc(a,b,12,0,7); x.fill(); }); break;
    case 'ingiliz': x.fillStyle = '#2b3f8c'; x.fillRect(0,0,80,50); x.fillRect(80,50,80,50); x.fillStyle = '#b3241f'; x.fillRect(80,0,80,50); x.fillRect(0,50,80,50);
      lily(40,25,.8); lily(120,75,.8); x.fillStyle = gold; [[120,14],[120,26],[120,38],[40,64],[40,76],[40,88]].forEach(([a,b]) => x.fillRect(a-16,b-3,32,6)); break;
    case 'fransiz': bg('#24479a'); lily(48,36,1); lily(112,36,1); lily(80,72,1); break;
    case 'safevi': bg('#2a7a38'); x.fillStyle = gold; x.beginPath(); x.arc(80,50,18,0,7); x.fill();
      for (let i = 0; i < 12; i++){ const a = i*Math.PI/6; x.beginPath(); x.moveTo(80 + Math.cos(a-.12)*20, 50 + Math.sin(a-.12)*20); x.lineTo(80 + Math.cos(a)*34, 50 + Math.sin(a)*34); x.lineTo(80 + Math.cos(a+.12)*20, 50 + Math.sin(a+.12)*20); x.fill(); } break;
    case 'macar': for (let i = 0; i < 8; i++){ x.fillStyle = i % 2 ? '#f2ecd8' : '#b3241f'; x.fillRect(0, i*12.5, W, 12.5); } break;
    case 'lapit': bg('#3f6a2e'); x.fillStyle = '#f2ecd8'; x.beginPath(); x.arc(80,50,24,0,7); x.fill(); x.fillStyle = '#3f6a2e'; x.fillRect(77,18,6,64); break;
    case 'kentaur': bg('#6a4528'); x.strokeStyle = gold; x.lineWidth = 6; x.beginPath(); x.arc(70,50,30,-1.2,1.2); x.stroke(); x.lineWidth = 2; x.beginPath(); x.moveTo(81,22); x.lineTo(81,78); x.stroke(); x.fillStyle = gold; x.fillRect(60,48,60,4); x.beginPath(); x.moveTo(130,50); x.lineTo(118,42); x.lineTo(118,58); x.fill(); break;
    case 'akha': bg('#1f3f86'); x.fillStyle = gold; x.beginPath(); x.arc(80,50,30,0,7); x.fill(); x.fillStyle = '#1f3f86'; x.beginPath(); x.moveTo(80,28); x.lineTo(100,72); x.lineTo(91,72); x.lineTo(80,46); x.lineTo(69,72); x.lineTo(60,72); x.closePath(); x.fill(); break;
    case 'truva': bg('#92281a'); x.fillStyle = gold; x.beginPath(); x.moveTo(52,80); x.lineTo(60,40); x.lineTo(76,22); x.lineTo(98,18); x.lineTo(112,30); x.lineTo(100,36); x.lineTo(88,34); x.lineTo(90,52); x.lineTo(104,80); x.closePath(); x.fill(); break;
    case 'olimpos': bg('#f1ecdf'); x.fillStyle = '#c9a23a'; x.beginPath(); x.moveTo(92,10); x.lineTo(62,54); x.lineTo(80,54); x.lineTo(66,92); x.lineTo(104,42); x.lineTo(86,42); x.closePath(); x.fill(); break;
    case 'devler': bg('#3a3634'); x.fillStyle = '#9a2a1e'; x.beginPath(); x.moveTo(30,84); x.lineTo(80,16); x.lineTo(130,84); x.closePath(); x.fill(); x.fillStyle = '#3a3634'; x.beginPath(); x.moveTo(62,84); x.lineTo(80,54); x.lineTo(98,84); x.fill(); break;
    case 'kutsal': bg('#b3241f'); eagle('#f2ecd8', false); break;
    case 'fransa': x.fillStyle = '#23408e'; x.fillRect(0,0,54,H); x.fillStyle = '#f2ecd8'; x.fillRect(53,0,54,H); x.fillStyle = '#b3241f'; x.fillRect(106,0,54,H); break;
    case 'koalisyon': x.fillStyle = '#1a1a1a'; x.fillRect(0,0,W,50); x.fillStyle = '#e3b23c'; x.fillRect(0,50,W,50); break;
    case 'britanya': bg('#1f3a7a'); x.strokeStyle = '#f2ecd8'; x.lineWidth = 16; x.beginPath(); x.moveTo(0,0); x.lineTo(W,H); x.moveTo(W,0); x.lineTo(0,H); x.stroke();
      x.strokeStyle = '#b3241f'; x.lineWidth = 6; x.stroke(); x.fillStyle = '#f2ecd8'; x.fillRect(66,0,28,H); x.fillRect(0,36,W,28); x.fillStyle = '#b3241f'; x.fillRect(72,0,16,H); x.fillRect(0,42,W,16); break;
    case 'viking': bg('#d9cfb2'); x.fillStyle = '#1a1a1a'; x.beginPath(); x.moveTo(40,58); x.lineTo(70,40); x.lineTo(84,28); x.lineTo(100,26); x.lineTo(110,34); x.lineTo(98,38); x.lineTo(92,50); x.lineTo(118,62); x.lineTo(90,62); x.lineTo(78,76); x.lineTo(72,62); x.closePath(); x.fill(); x.fillStyle = '#b3241f'; x.fillRect(0,88,W,12); break;
    case 'yunan': bg('#2b5fa8'); x.fillStyle = '#f2ecd8'; x.beginPath(); x.arc(80,50,30,0,7); x.fill(); x.fillStyle = '#2b5fa8'; x.beginPath(); x.arc(70,44,7,0,7); x.arc(90,44,7,0,7); x.fill(); x.fillStyle = '#d4b21c'; x.beginPath(); x.moveTo(74,56); x.lineTo(86,56); x.lineTo(80,66); x.fill(); break;
    case 'tudor': x.fillStyle = '#f2ecd8'; x.fillRect(0,0,80,H); x.fillStyle = '#2f7d3a'; x.fillRect(80,0,80,H); x.fillStyle = '#b3241f'; x.beginPath(); x.arc(80,50,22,0,7); x.fill(); x.fillStyle = '#f2ecd8'; x.beginPath(); x.arc(80,50,9,0,7); x.fill(); break;
    case 'york': x.fillStyle = '#7a1f2a'; x.fillRect(0,0,80,H); x.fillStyle = '#2b3f8c'; x.fillRect(80,0,80,H); x.fillStyle = '#f2ecd8'; for (let i = 0; i < 5; i++){ const a2 = i*1.2566; x.beginPath(); x.arc(80 + Math.cos(a2)*11, 50 + Math.sin(a2)*11, 10, 0, 7); x.fill(); } x.fillStyle = '#d4b21c'; x.beginPath(); x.arc(80,50,7,0,7); x.fill(); break;
    case 'ittifak': bg('#a8261c'); x.fillStyle = gold; x.beginPath(); x.moveTo(40,78); x.lineTo(56,40); x.lineTo(76,30); x.lineTo(98,34); x.lineTo(120,24); x.lineTo(112,46); x.lineTo(96,52); x.lineTo(104,78); x.lineTo(88,62); x.lineTo(66,64); x.lineTo(56,80); x.closePath(); x.fill(); break;
    case 'ispanya': bg('#f1eee6'); x.strokeStyle = '#b3241f'; x.lineWidth = 11; x.beginPath(); x.moveTo(30,8); x.lineTo(130,92); x.moveTo(130,8); x.lineTo(30,92); x.stroke(); break;
    case 'parlamento': bg('#b3241f'); x.fillStyle = '#f2ecd8'; x.fillRect(0,0,56,40); x.fillStyle = '#b3241f'; x.fillRect(22,0,12,40); x.fillRect(0,14,56,12); break;
    case 'kraliyetci': bg('#2c4fa3'); x.fillStyle = gold; x.fillRect(54,46,52,22); [[60,44],[80,36],[100,44]].forEach(([a2,b2]) => { x.beginPath(); x.moveTo(a2-8,46); x.lineTo(a2,b2-10); x.lineTo(a2+8,46); x.fill(); }); break;
    case 'abbasi': bg('#161618'); x.fillStyle = gold; x.fillRect(0,0,W,8); x.fillRect(0,H-8,W,8); x.strokeStyle = gold; x.lineWidth = 4; x.beginPath(); x.arc(80,50,20,0,7); x.stroke(); break;
    case 'tang': bg('#b8321f'); x.fillStyle = gold; for (let i = 0; i < 8; i++){ x.beginPath(); x.moveTo(W - 14, i*12.5); x.lineTo(W, i*12.5 + 6); x.lineTo(W - 14, i*12.5 + 12.5); x.fill(); }
      x.beginPath(); x.arc(70,50,22,0,7); x.fill(); x.fillStyle = '#b8321f'; x.beginPath(); x.arc(70,50,12,0,7); x.fill(); break;
    case 'hint': bg('#e08a1e'); x.fillStyle = '#f6e6b0'; x.beginPath(); x.arc(80,50,18,0,7); x.fill(); x.strokeStyle = '#f6e6b0'; x.lineWidth = 4;
      for (let i = 0; i < 12; i++){ const a = i*Math.PI/6; x.beginPath(); x.moveTo(80 + Math.cos(a)*24, 50 + Math.sin(a)*24); x.lineTo(80 + Math.cos(a)*36, 50 + Math.sin(a)*36); x.stroke(); } break;
    case 'memluk': bg('#d9b21c'); crescent(80, 50, 24, '#8a1f14', '#d9b21c'); x.fillStyle = '#8a1f14'; x.fillRect(0,0,W,7); x.fillRect(0,H-7,W,7); break;
    case 'mogol': bg('#3a72b8'); x.fillStyle = gold; x.beginPath(); x.moveTo(80,10); x.lineTo(92,30); x.lineTo(68,30); x.closePath(); x.fill();
      x.beginPath(); x.arc(80,42,9,0,7); x.fill(); crescent(80, 62, 10, gold, '#3a72b8'); x.fillRect(66,76,28,6); x.fillRect(66,86,28,6); break;
    case 'babur': bg('#2a7a5a'); x.fillStyle = gold; [[80,32],[64,62],[96,62]].forEach(([a,c]) => { x.beginPath(); x.arc(a,c,11,0,7); x.fill(); }); x.fillRect(0,H-9,W,9); break;
    case 'lodi': bg('#7a2260'); x.fillStyle = gold; x.save(); x.translate(80,50); x.rotate(-.5); x.fillRect(-100,-8,200,16); x.restore(); x.fillStyle = '#f2ecd8'; x.beginPath(); x.arc(40,28,9,0,7); x.fill(); break;
    case 'tokugawa': bg('#f1eee6'); x.strokeStyle = '#1f2a55'; x.lineWidth = 6; x.beginPath(); x.arc(80,50,30,0,7); x.stroke(); x.fillStyle = '#1f2a55';
      [[80,34],[66,58],[94,58]].forEach(([a,c]) => { x.beginPath(); x.arc(a,c,11,0,7); x.fill(); }); break;
    case 'ishida': bg('#a8261c'); x.fillStyle = '#f2ecd8'; x.beginPath(); x.arc(80,50,26,0,7); x.fill(); x.fillStyle = '#a8261c'; x.fillRect(58,46,44,8); x.fillRect(76,28,8,44); break;
    case 'wu': bg('#c0402a'); x.fillStyle = gold; x.beginPath(); x.arc(80,50,26,0,7); x.fill(); x.fillStyle = '#c0402a'; x.beginPath(); x.arc(80,50,16,0,7); x.fill(); x.fillStyle = gold; x.beginPath(); x.arc(80,50,6,0,7); x.fill(); break;
    case 'wei': bg('#2a4a8a'); x.fillStyle = gold; x.save(); x.translate(80,50); x.rotate(Math.PI/4); x.fillRect(-22,-22,44,44); x.fillStyle = '#2a4a8a'; x.fillRect(-11,-11,22,22); x.restore(); break;
    case 'joseon': bg('#1f4f9a'); x.fillStyle = gold; x.fillRect(0,0,W,8); x.fillRect(0,H-8,W,8); x.fillStyle = '#c8321f'; x.beginPath(); x.arc(80,50,24,Math.PI,0); x.fill();
      x.fillStyle = '#f2ecd8'; x.beginPath(); x.arc(80,50,24,0,Math.PI); x.fill(); break;
    case 'japon': bg('#f1eee6'); x.fillStyle = '#b3241f'; x.beginPath(); x.arc(80,50,26,0,7); x.fill(); break;
    case 'sparta': bg('#a8261c'); x.fillStyle = gold; x.beginPath(); x.moveTo(52,22); x.lineTo(80,78); x.lineTo(108,22); x.lineTo(94,22); x.lineTo(80,52); x.lineTo(66,22); x.closePath(); x.fill(); break;   // lambda
    case 'argos': bg('#2f5f9e'); x.strokeStyle = gold; x.lineWidth = 6; x.beginPath(); x.arc(80,50,28,0,7); x.stroke(); x.fillStyle = gold; x.beginPath(); x.moveTo(80,26); x.lineTo(98,64); x.lineTo(62,64); x.closePath(); x.fill(); break;
    case 'thebai': bg('#6a2f7a'); x.fillStyle = gold; for (let i = 0; i < 7; i++){ x.fillRect(32 + i*16, 30 + (i % 2)*8, 8, 40); } x.fillRect(28,72,104,6); break;   // yedi kapi
    case 'asir': bg('#31507a'); x.fillStyle = gold; x.fillRect(50,26,60,22); x.fillRect(72,48,16,40); x.fillStyle = '#31507a'; x.fillRect(56,32,48,10); x.fillStyle = gold; x.fillRect(0,0,W,6); x.fillRect(0,H-6,W,6); break;   // Mjolnir
    case 'vanir': bg('#3f7a3a'); x.fillStyle = '#c9a23a'; x.beginPath(); x.ellipse(80,52,14,28,0,0,7); x.fill(); x.strokeStyle = '#c9a23a'; x.lineWidth = 4;
      for (let i = 0; i < 4; i++){ x.beginPath(); x.moveTo(80,40 + i*9); x.lineTo(56,28 + i*10); x.moveTo(80,40 + i*9); x.lineTo(104,28 + i*10); x.stroke(); } break;   // basak
    case 'geat': bg('#3a5a7a'); x.fillStyle = '#d8d8d0'; x.beginPath(); x.moveTo(30,70); x.lineTo(52,40); x.lineTo(80,34); x.lineTo(112,30); x.lineTo(132,40); x.lineTo(116,48); x.lineTo(118,64); x.lineTo(96,56); x.lineTo(70,66); x.closePath(); x.fill(); break;   // yaban domuzu
    case 'grendel': bg('#2a2a22'); x.fillStyle = '#6a7a3a'; [[56,30],[80,24],[104,30]].forEach(([a,c]) => { x.beginPath(); x.moveTo(a - 6, c); x.lineTo(a, c + 50); x.lineTo(a + 6, c); x.fill(); }); break;   // pence izi
    case 'jotun': bg('#2a3238'); x.fillStyle = '#d06a2a'; x.beginPath(); x.moveTo(80,10); x.lineTo(100,50); x.lineTo(88,46); x.lineTo(96,90); x.lineTo(64,46); x.lineTo(76,50); x.closePath(); x.fill(); x.fillStyle = '#9ab0bc'; x.fillRect(0,H-10,W,10); break;   // ates ve buz
    case 'oguz': bg('#2f6fb0'); x.fillStyle = '#e9e6df'; x.beginPath(); x.arc(80,50,16,0,7); x.fill(); x.strokeStyle = '#e9e6df'; x.lineWidth = 5;
      for (let i = 0; i < 8; i++){ const a = i*Math.PI/4; x.beginPath(); x.moveTo(80 + Math.cos(a)*22, 50 + Math.sin(a)*22); x.lineTo(80 + Math.cos(a)*32, 50 + Math.sin(a)*32); x.stroke(); } break;   // gok ve gunes
    case 'urum': bg('#7a2a6a'); cross(gold, 14); break;
    case 'oguzbey': bg('#2a8a8a'); x.fillStyle = gold; x.beginPath(); x.moveTo(40,74); x.quadraticCurveTo(80,6,120,74); x.lineTo(110,74); x.quadraticCurveTo(80,26,50,74); x.fill(); x.fillRect(77,30,6,50); break;   // yay ve ok
    case 'tepegoz': bg('#4a4038'); x.fillStyle = '#e8e0c8'; x.beginPath(); x.ellipse(80,50,30,18,0,0,7); x.fill(); x.fillStyle = '#8a1f14'; x.beginPath(); x.arc(80,50,11,0,7); x.fill(); x.fillStyle = '#111'; x.beginPath(); x.arc(80,50,5,0,7); x.fill(); break;   // tek goz
    case 'kirgiz': bg('#c8321f'); x.fillStyle = '#e3b23c'; x.beginPath(); x.arc(80,50,24,0,7); x.fill(); x.strokeStyle = '#c8321f'; x.lineWidth = 3;
      for (let i = -1; i <= 1; i++){ x.beginPath(); x.moveTo(64,50 + i*8); x.lineTo(96,50 + i*8); x.moveTo(80 + i*8,34); x.lineTo(80 + i*8,66); x.stroke(); } break;   // gunes ve tunduk
    case 'kitay': bg('#d4a21c'); x.fillStyle = '#8a1f14'; x.beginPath(); x.arc(80,50,22,0,7); x.fill(); x.fillStyle = '#d4a21c'; x.fillRect(70,30,20,40); x.fillStyle = '#8a1f14'; x.fillRect(0,0,W,8); x.fillRect(0,H-8,W,8); break;
    case 'sirp': x.fillStyle = '#b3241f'; x.fillRect(0,0,W,50); x.fillStyle = '#f2ecd8'; x.fillRect(0,50,W,50); eagle('#d9b21c', true); break;
    case 'kirmizi': bg('#c23a2b'); x.fillStyle = '#f2ecd8'; x.beginPath(); x.arc(80,50,20,0,7); x.fill(); break;
    default: bg('#2f62b8'); x.fillStyle = '#f2ecd8'; x.beginPath(); x.arc(80,50,20,0,7); x.fill();
  }
  x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 3; x.strokeRect(1.5,1.5,W-3,H-3);
  return c;
}
function flag(id){ if (!FLAG[id]){ const c = flagCanvas(id); FLAG[id] = {url:c.toDataURL(), tex:new THREE.CanvasTexture(c)}; } return FLAG[id]; }
const flagImg = f => `<img src="${flag(f).url}" alt="${esc(fname(f))}">`;

/* ---------- 3D ---------- */
// Performans: her birlik turu tek bir "sablon" olarak birlestirilir ve InstancedMesh ile ciziliyor.
// 300 asker de olsa savas alani ~30-50 cizim komutuyla cizilir; cevre tek bir birlesik geometri.
// iPhone/iPad: web goruntuleyicinin bellegi sinirli; orta kaliteyle ve dusuk piksel yogunluguyla baslar
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const lowEnd = IOS || (navigator.hardwareConcurrency || 4) <= 4 || (navigator.deviceMemory || 4) <= 3;
const R = new THREE.WebGLRenderer({canvas:$('c'), antialias:!IOS && devicePixelRatio < 2, powerPreference:IOS ? 'default' : 'high-performance'});
const QL = {1:{dpr:1, part:.5, decor:.55, cap30:true}, 2:{dpr:1.25, part:.8, decor:.8, cap30:false}, 3:{dpr:2, part:1, decor:1, cap30:false}};
let qual = SAVE.quality != null ? SAVE.quality : C('quality'), autoLevel = lowEnd ? 2 : 3, Q = QL[3];
R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.08;
R.shadowMap.type = THREE.PCFShadowMap;
// yuksek kalitede gercek gunes golgeleri (askerler, atlar, agaclar, kaleler); dusuk kalitede kapali
function applyShadows(){
  const on = Q === QL[3];
  if (R.shadowMap.enabled === on) return;
  R.shadowMap.enabled = on; sun.castShadow = on;
  scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { m.needsUpdate = true; }); });
}
function applyQuality(){ Q = QL[qual || autoLevel]; R.setPixelRatio(Math.min(devicePixelRatio, Q.dpr, IOS ? 1.5 : 3)); if (typeof sun !== 'undefined') applyShadows(); if (cam) resize(); }
// grafik bellegi tukenirse (ozellikle iPhone): kaliteyi en duseg alip sayfayi kendiliginden yeniden baslat
$('c').addEventListener('webglcontextlost', e => { e.preventDefault(); try { SAVE.quality = 1; ST.save(); } catch (x) {}
  document.body.insertAdjacentHTML('beforeend', '<div id="err"><p>Grafik bellegi doldu, oyun dusuk kaliteyle yeniden aciliyor... / Graphics memory ran out, restarting in low quality...</p></div>');
  setTimeout(() => location.reload(), 1200); }, false);
const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(50, 1, .5, 900);
scene.fog = new THREE.Fog(0xcccccc, 90, 520);
const hemi = new THREE.HemisphereLight(0xdfeaff, 0x4a3c28, .56); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe2b8, 1.15); sun.position.set(-55,75,60); scene.add(sun);
sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0005; sun.shadow.normalBias = .04;
const SUND = sun.position.clone().normalize(), _sd = new THREE.Vector3(); scene.add(sun.target);
// golge kutusu kameranin baktigi alani izler: yakindan bakinca golge keskin, uzaktan butun alan
function followSun(){
  if (!R.shadowMap.enabled) return;
  cam.getWorldDirection(_sd); let d = 40; if (_sd.y < -.05) d = Math.min(130, cam.position.y/-_sd.y);
  const ext = Math.max(9, Math.min(80, d*.72)), sc = sun.shadow.camera, tx = cam.position.x + _sd.x*d*.8, tz = cam.position.z + _sd.z*d*.8;
  const step = ext*2/2048, qx = Math.round(tx/step)*step, qz = Math.round(tz/step)*step;   // tekseli sabitle: golge titremesin
  sun.target.position.set(qx, 0, qz); sun.position.copy(SUND).multiplyScalar(120).add(sun.target.position);
  if (sc.right !== ext){ sc.left = sc.bottom = -ext; sc.right = sc.top = ext; sc.near = 30; sc.far = 260; sc.updateProjectionMatrix(); }
}
const rim = new THREE.DirectionalLight(0xbcd0ff, .28); rim.position.set(40,30,-60); scene.add(rim);
const flash = new THREE.PointLight(0xffaa55, 0, 28); scene.add(flash);

// organik govde parcalari: profil cizgisini eksen etrafinda dondurerek (lathe) kesintisiz, yuvarlak yuzeyler
const V2 = (x, y) => new THREE.Vector2(x, y), _sv = new THREE.Vector3();
// SEGK: orta kalite icin ayni bicimlerin daha az segmentli kopyasi uretilir
let SEGK = 1; const sg = n => Math.max(4, Math.round(n*SEGK));
function latheGeo(pts, seg, shape){ const g = new THREE.LatheGeometry(pts.map(([r, y]) => V2(r, y)), sg(seg)); if (shape){ const P = g.attributes.position; for (let i = 0; i < P.count; i++){ _sv.fromBufferAttribute(P, i); shape(_sv); P.setXYZ(i, _sv.x, _sv.y, _sv.z); } } g.computeVertexNormals(); return g; }
const ORG = {
  // govde: kalca, ince bel, genis gogus, yassi ve genis omuzlar, boyna dogru egimli trapez kasi
  torso: () => latheGeo([[0,-.5],[.38,-.5],[.41,-.43],[.4,-.3],[.355,-.14],[.37,0],[.42,.14],[.47,.27],[.49,.36],[.45,.43],[.32,.48],[.16,.5],[0,.5]], 12,
    v => { const ax = Math.abs(v.x);
      if (v.z > 0 && v.y > -.05 && v.y < .38) v.z *= 1.1;            // gogus one cikar
      if (v.z < 0 && v.y > .05 && v.y < .42) v.z *= 1.04;            // kurek kemikleri
      if (v.z > 0 && v.y < -.25) v.z *= .95;                          // karin duz
      if (v.y > .3){ v.x *= 1.08; v.z *= .9; }                        // omuzlar genis ve yassi
      if (v.y > .38) v.y -= ax*.2; }),                                // trapez: omuz hatti boyna dogru yukselir
  // kol ve bacak: kas bicimli profiller (deltoid, pazi, on kol, uyluk, baldir); eklemlerde komsu parcaya gomulur
  uarm: () => latheGeo([[0,.62],[.3,.6],[.5,.48],[.56,.3],[.5,.1],[.47,-.1],[.42,-.3],[.36,-.48],[0,-.6]], 9, v => { if (v.z > 0 && v.y < .2 && v.y > -.35) v.z *= 1.1; }),
  farm: () => latheGeo([[0,.58],[.38,.55],[.46,.35],[.44,.1],[.36,-.2],[.28,-.45],[0,-.56]], 8, v => { if (v.y > 0) v.x *= 1.08; }),
  thigh: () => latheGeo([[0,.6],[.42,.55],[.52,.35],[.5,.05],[.44,-.25],[.36,-.48],[0,-.6]], 9, v => { if (v.z > 0 && v.y > -.3) v.z *= 1.06; }),
  calf: () => latheGeo([[0,.58],[.36,.54],[.44,.3],[.42,.1],[.34,-.2],[.27,-.45],[0,-.56]], 8, v => { if (v.z < 0 && v.y > -.15) v.z *= 1.18; }),
  // ayak / cizme burnu: duz taban, one dogru alcalan yuvarlak burun
  foot: () => { const g = new THREE.SphereGeometry(1, sg(8), sg(5)), P = g.attributes.position;
    for (let i = 0; i < P.count; i++){ let x = P.getX(i), y = P.getY(i), z = P.getZ(i);
      if (y < -.35) y = -.35; if (z > 0) y -= z*z*.25*(y + .35); if (z < -.4) y += (-.4 - z)*.4*(y > 0 ? 1 : 0); x *= 1 - Math.max(0, z)*.15;
      P.setXYZ(i, x, y, z); } g.computeVertexNormals(); return g; },
  // el: hafif kapali avuc
  hand: () => { const g = new THREE.SphereGeometry(1, 6, 4), P = g.attributes.position;
    for (let i = 0; i < P.count; i++){ let x = P.getX(i), y = P.getY(i), z = P.getZ(i); if (y < 0) z *= 1 - (-y)*.25; if (z < 0) z *= .75; P.setXYZ(i, x, y, z); }
    g.computeVertexNormals(); return g; },
  // sac: kafatasinin ust ve arkasini saran kabuk (ensede biraz uzar)
  hair: () => { const g = new THREE.SphereGeometry(1, sg(10), sg(6), 0, Math.PI*2, 0, Math.PI*.62), P = g.attributes.position;
    for (let i = 0; i < P.count; i++){ let x = P.getX(i), y = P.getY(i), z = P.getZ(i); if (z < 0 && y < .3) y -= (.3 - y)*.5*(-z); if (z > .5 && y < .45) z -= .06; P.setXYZ(i, x, y, z); }
    g.computeVertexNormals(); return g; },
  // migfer: koni basli kubbe (spangenhelm), altta hafif genisleyen kenar
  helm: () => latheGeo([[0,.55],[.12,.48],[.3,.32],[.46,.12],[.55,-.08],[.58,-.3],[.62,-.42],[.6,-.5],[0,-.5]], 12),
  // sarik: ust uste sarilmis kumas katlari
  wrap: () => new THREE.TorusGeometry(1, .42, sg(5), sg(10)),
  // kalkanlar: kenari yuvarlatilmis, govdeye dogru kavisli levhalar
  kite: () => shieldGeo(sh => { sh.moveTo(0, -.5); sh.quadraticCurveTo(.31, -.08, .31, .26); sh.quadraticCurveTo(.31, .5, 0, .5); sh.quadraticCurveTo(-.31, .5, -.31, .26); sh.quadraticCurveTo(-.31, -.08, 0, -.5); }, .5),
  heater: () => shieldGeo(sh => { sh.moveTo(-.42, .5); sh.lineTo(.42, .5); sh.lineTo(.42, .12); sh.quadraticCurveTo(.4, -.3, 0, -.5); sh.quadraticCurveTo(-.4, -.3, -.42, .12); sh.lineTo(-.42, .5); }, .35),
  scutum: () => shieldGeo(sh => { const w = .32, r = .06; sh.moveTo(-w + r, -.5); sh.lineTo(w - r, -.5); sh.quadraticCurveTo(w, -.5, w, -.5 + r); sh.lineTo(w, .5 - r); sh.quadraticCurveTo(w, .5, w - r, .5);
    sh.lineTo(-w + r, .5); sh.quadraticCurveTo(-w, .5, -w, .5 - r); sh.lineTo(-w, -.5 + r); sh.quadraticCurveTo(-w, -.5, -w + r, -.5); }, 1.5),
  rshield: () => { const g = latheGeo([[0,.07],[.4,.06],[.75,.035],[.97,0],[1,-.03],[.94,-.045],[0,-.04]], 12); g.rotateZ(Math.PI/2); return g; },
  // uzuv: iki ucu yuvarlak, ust kisim kasli, alta dogru incelen kapsul; eklemlerde komsu parcayla kaynasir
  limb: () => latheGeo([[0,.6],[.36,.55],[.5,.37],[.48,.05],[.41,-.3],[.33,-.5],[0,-.59]], 7),
  // bas: kafatasi arkaya uzar, cene daralir ve one cikar, sakaklar duzlesir
  head: () => { const g = new THREE.SphereGeometry(1, sg(12), sg(9)), P = g.attributes.position;
    for (let i = 0; i < P.count; i++){ let x = P.getX(i), y = P.getY(i), z = P.getZ(i);
      if (y < -.15){ const k = 1 + (y + .15)*.45; x *= k; if (z > 0) z *= 1 + (-.15 - y)*.12; }
      if (y > .1 && z < 0) z *= 1.1; if (Math.abs(x) > .7 && y > -.2) x *= .94;
      if (z > .6 && Math.abs(x) < .45 && y > -.05 && y < .35) z -= .05*(1 - Math.abs(x)/.45);
      P.setXYZ(i, x, y, z); } g.computeVertexNormals(); return g; },
  skirt: () => latheGeo([[0,.5],[.4,.5],[.42,.3],[.47,0],[.53,-.32],[.56,-.48],[.5,-.5],[0,-.5]], 12),
  hbody: () => new THREE.SphereGeometry(1, sg(12), sg(8)),
  // at govdesi (z ekseni boyunca): arkada yuvarlak sagri, onde derin gogus, sirtta hafif cukur, karin arkaya dogru toplanir
  hbarrel: () => { const g = latheGeo([[0,-.5],[.42,-.47],[.72,-.38],[.86,-.22],[.88,-.05],[.86,.1],[.88,.24],[.82,.36],[.62,.46],[.3,.5],[0,.5]], 14, v => {
      const top = v.z < 0, a = v.y;                                        // lathe z<0 = sirt (dondurunce yukari)
      if (top && a < -.15) v.z -= .07*(-.15 - a)*4;                         // sagri yukselir
      if (top && a > -.05 && a < .2) v.z *= .92;                            // sirt cukuru (eyer yeri)
      if (!top && a < .05) v.z *= .86 + Math.max(0, a + .5)*.1;             // karin arkaya dogru toplanir
      if (!top && a > .2) v.z *= 1.06; });                                  // gogus derin
    g.rotateX(Math.PI/2); return g; },
  // at bacagi ust kismi (kol / incik kasi) ve tirnak
  hleg: () => latheGeo([[0,.55],[.5,.48],[.56,.25],[.48,-.05],[.36,-.3],[.28,-.5],[0,-.56]], 8, v => { if (v.z < 0 && v.y > 0) v.z *= 1.12; }),
  hoof: () => latheGeo([[0,.5],[.36,.5],[.42,.1],[.5,-.4],[.5,-.5],[0,-.5]], 8),
  // at basi: alin genis, burun ucuna dogru daralan
  hhead: () => latheGeo([[0,.5],[.34,.48],[.5,.34],[.5,.14],[.42,-.08],[.35,-.28],[.31,-.4],[.26,-.48],[0,-.5]], 10, v => { if (v.x < 0 && v.y > .05) v.x *= 1.12; if (v.y < -.1) v.x *= .9; }),
  hneck: () => latheGeo([[0,.5],[.36,.5],[.4,.3],[.46,0],[.52,-.3],[.55,-.5],[0,-.5]], 10)
};
/* gemi govdesi: kesitlerden orulur. z: -.5 kic, +.5 pruva; y: 0 guverte kenari, -1 omurga.
   Pruvada sivrilir, kicta genis ayna, uclara dogru yukselen guverte hatti (sheer), govde ust kenara dogru hafif iceri
   doner (tumblehome). paint(x, y, z) her kosenin rengini verir: su alti, boya bantlari, tahta kaplama cizgileri. */
function hullGeo(o, paint){
  const NS = 20, P = [], C = [], I = [], col = new THREE.Color();
  // yarim kesit (sol taraf, guverte kenarindan omurgaya): once dik borda, sonra yuvarlak sintine
  const half = []; for (let k = 0; k <= 14; k++){ const t = k/14; half.push([1 - o.tumble*(1 - t), -.62*t]); }
  for (let k = 1; k <= 7; k++){ const a = k/7*Math.PI/2; half.push([Math.cos(a), -.62 - .38*Math.sin(a)]); }
  const sec = half.map(([x, y]) => [-x, y]).concat(half.slice(0, -1).reverse().map(([x, y]) => [x, y])), NC = sec.length - 1;
  const wid = z => z > o.bowStart ? Math.pow(Math.max(0, Math.cos((z - o.bowStart)/(.5 - o.bowStart)*Math.PI/2)), o.bowSharp) : z < -.38 ? o.stern + (1 - o.stern)*Math.cos((-.38 - z)/.12*Math.PI/2) : 1;
  const dep = z => 1 - .45*Math.pow(Math.abs(z)/.5, 3);
  const sheer = z => o.sheer*Math.pow(2*z, 2) + (z < 0 ? o.sternRise*Math.pow(-2*z, 3) : o.bowRise*Math.pow(2*z, 3));
  for (let i = 0; i <= NS; i++){ const z = -.5 + i/NS, w = Math.max(.02, wid(z)), d = dep(z), sh = sheer(z);
    for (let j = 0; j <= NC; j++){ const x = sec[j][0]*w, y = sh + sec[j][1]*d*(1 + sh*.3);
      P.push(x, y, z); paint(col, x, y, z, sh); C.push(col.r, col.g, col.b); } }
  for (let i = 0; i < NS; i++) for (let j = 0; j < NC; j++){ const a = i*(NC + 1) + j, b2 = a + NC + 1; I.push(a, a + 1, b2, a + 1, b2 + 1, b2); }   // yuzler disa bakar
  // guverte: kenar hattini izleyen duz zemin (sheer ile birlikte yukselir)
  const base = P.length/3;
  for (let i = 0; i <= NS; i++){ const z = -.5 + i/NS, w = Math.max(.02, wid(z))*(1 - o.tumble)*.98, y = sheer(z) - .05; P.push(-w, y, z, w, y, z); paint(col, 0, 9, z, 0); C.push(col.r, col.g, col.b, col.r, col.g, col.b); }
  for (let i = 0; i < NS; i++){ const a = base + i*2; I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }   // guverte yukari bakar
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
  g.computeVertexNormals(); return g;
}
// yelken: ruzgarla sismis ince kavisli levha (iki yuzu de gorunur); lateen: ucgen latin yelkeni
function sailGeo(tri){
  const g = new THREE.BoxGeometry(1, 1, .02, 6, 6, 1), P = g.attributes.position;
  for (let i = 0; i < P.count; i++){ let x = P.getX(i), y = P.getY(i); const u = x + .5, v = y + .5;
    let b = Math.sin(Math.PI*u)*Math.sin(Math.PI*Math.min(1, v*.85 + .12));
    if (tri){ x = -.5 + u*(1 + v*(-.92)); y = -.5 + u*v; b = Math.sin(Math.PI*Math.min(1, u*1.1))*(1 - v*.5)*.9; }   // ucgen: kare agi ucgene katlanir
    P.setXYZ(i, x, y, P.getZ(i) + b*.45); }
  g.computeVertexNormals(); return g;
}
function shieldGeo(draw, bend){
  const sh = new THREE.Shape(); draw(sh);
  const g = new THREE.ExtrudeGeometry(sh, {depth:.05, bevelEnabled:true, bevelThickness:.018, bevelSize:.02, bevelSegments:1, curveSegments:5, steps:1});
  g.center(); const P = g.attributes.position;
  for (let i = 0; i < P.count; i++){ const x = P.getX(i); P.setZ(i, P.getZ(i) - x*x*bend); }   // kenarlar govdeye dogru kivrilir
  g.rotateY(Math.PI/2); g.computeVertexNormals(); return g;
}
function tuftGeo(n, h0, w){
  const P = [], C = [];
  for (let k = 0; k < n; k++){ const a = k/n*Math.PI*2 + k*.7, h = h0*(.7 + (k*37 % 10)/20), ca = Math.cos(a), sa = Math.sin(a), px = -sa*w, pz = ca*w, lean = .18 + (k % 3)*.08;
    const bx = ca*.03, bz = sa*.03, tx = ca*h*lean, tz = sa*h*lean, mx = ca*h*lean*.35, mz = sa*h*lean*.35;
    // iki ucgen: kok genis, ortada daralan, tepede sivri
    P.push(bx - px, 0, bz - pz,  bx + px, 0, bz + pz,  mx + px*.6, h*.5, mz + pz*.6,   bx - px, 0, bz - pz,  mx + px*.6, h*.5, mz + pz*.6,  mx - px*.6, h*.5, mz - pz*.6,
           mx - px*.6, h*.5, mz - pz*.6,  mx + px*.6, h*.5, mz + pz*.6,  tx, h, tz);
    for (let v = 0; v < 9; v++){ const yy = P[P.length - 27 + v*3 + 1]/h; const c = .62 + .5*yy; C.push(c, c, c); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.computeVertexNormals();
  const N = g.attributes.normal; for (let i = 0; i < N.count; i++) N.setXYZ(i, 0, 1, 0);   // yukari bakan normal: cim her yonden ayni aydinlanir
  return g;
}
/* Blender'da kurulan govdeler (web/models.js, uretici: tools/blender/models.py). Her parca icin yuksek (H),
   orta (M) ve kimi parcalar icin dusuk (L) kalite surumu var. Kose rengi ortam golgesidir (goz cukuru, koltuk alti,
   burun alti); bake() bunu parcanin rengiyle (ten, kiyafet, at donu) carpar. Normaller yogun agdan aktarilmistir: az ucgenle
   yuvarlak gorunur. Dosya yoksa eski lathe bicimleri kullanilir. */
const MD = (() => { const M = window.MODELS; if (!M) return null; const out = {};
  const raw = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; };
  for (const k in M){ out[k] = {}; for (const lod in M[k]){ const [h, ps, ns, cs, is] = M[k][lod];
    const q = new Int16Array(raw(ps)), n = q.length/3, pos = new Float32Array(q.length), n8 = new Int8Array(raw(ns)), nor = new Float32Array(q.length);
    for (let i = 0; i < q.length; i++){ const a = i % 3; pos[i] = h[a] + (q[i] + 32767)/65534*h[3 + a]; nor[i] = n8[i]/127; }
    const c8 = new Uint8Array(raw(cs)), g1 = c8.length === n, col = new Float32Array(n*3);
    for (let i = 0; i < n*3; i++) col[i] = (g1 ? c8[(i/3) | 0] : c8[i])/200;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));   // yogun Blender agindan aktarilmis yumusak normaller
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(raw(is)), 1)); g.userData.tint = true; out[k][lod] = g; } }
  return out; })();
const MH = k => MD && MD[k] ? MD[k].H : null;
const GE = {box:new THREE.BoxGeometry(1,1,1), tuft:tuftGeo(4, .34, .036), flower:new THREE.IcosahedronGeometry(.06, 0), sph:new THREE.SphereGeometry(1,8,6), cyl:new THREE.CylinderGeometry(1,1,1,8),
  cone:new THREE.ConeGeometry(1,1,8), cone4:new THREE.ConeGeometry(1,1,4), blob:new THREE.CircleGeometry(1,12), bow:new THREE.TorusGeometry(.36,.025,3,8,Math.PI),
  torso:MH('torso') || ORG.torso(), limb:ORG.limb(), head:ORG.head(), skirt:ORG.skirt(), uarm:MH('uarm') || ORG.uarm(), farm:MH('farm') || ORG.farm(), thigh:MH('thigh') || ORG.thigh(), calf:MH('calf') || ORG.calf(),
  kite:ORG.kite(), heater:ORG.heater(), scutum:ORG.scutum(), rshield:ORG.rshield(), sail:sailGeo(false), lsail:sailGeo(true), hbarrel:ORG.hbarrel(), hleg:ORG.hleg(), hoof:ORG.hoof(),
  foot:ORG.foot(), hand:ORG.hand(), hair:ORG.hair(), helm:ORG.helm(), wrap:ORG.wrap(),
  hbody:ORG.hbody(), hhead:ORG.hhead(), hneck:ORG.hneck(), jt:new THREE.SphereGeometry(1,6,4), tcone:new THREE.CylinderGeometry(.35,.5,1,6),
  arrow:new THREE.BoxGeometry(.035,.035,.8), ball:new THREE.SphereGeometry(.2,8,6), flag:new THREE.PlaneGeometry(1,.62,12,3), ico:new THREE.IcosahedronGeometry(1,0)};
// Blender govdeleri (mutlak olcu: part(geo, renk, 1,1,1, 0,0,0, grup)); MD yoksa null kalir ve eski yol calisir
const GB = {}; for (const k of ['head', 'eyes', 'brows', 'hair', 'beard', 'stache', 'tabard', 'hand', 'handL', 'boot', 'hbody', 'hbodyNH', 'hmane', 'htail', 'hbridle', 'hlegF', 'hlegH', 'hoof', 'ebody', 'eleg', 'ecloth']) GB[k] = MH(k);
// orta kalite: en cok ucgen tasiyan organik parcalarin seyrek kopyalari (ayni bicim, ~%60 segment)
const MED = new Map(); SEGK = .6;
for (const k of ['torso', 'limb', 'head', 'skirt', 'uarm', 'farm', 'thigh', 'calf', 'foot', 'hair', 'helm', 'wrap', 'rshield', 'hbody', 'hbarrel', 'hleg', 'hoof', 'hhead', 'hneck']) if (!GE[k].userData.tint) MED.set(GE[k], ORG[k]());
MED.set(GE.sph, new THREE.SphereGeometry(1, 6, 4)); SEGK = 1;
// Blender govdelerinin orta ve dusuk kalite surumleri
const LOWM = new Map(); if (MD) for (const k in MD){ if (MD[k].M) MED.set(MD[k].H, MD[k].M); if (MD[k].L) LOWM.set(MD[k].H, MD[k].L); }
const MC = {};
const mat = c => MC[c] || (MC[c] = new THREE.MeshLambertMaterial({color:c}));
const VMAT = new THREE.MeshLambertMaterial({vertexColors:true});
const DMAT = new THREE.MeshPhongMaterial({vertexColors:true, shininess:6, specular:0x0c0c0c});   // cevre: yumusak golgeli tas, agac, cati
// cim: ruzgarda tepeye dogru artan salinim, yamac boyunca dalga halinde (GPU, ek maliyet yok)
const GRASSMAT = new THREE.MeshBasicMaterial({vertexColors:true, side:THREE.DoubleSide});   // isiktan bagimsiz: iki yuzu de ayni tonda
GRASSMAT.onBeforeCompile = sh => { sh.uniforms.FT = FLAGT;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float FT;').replace('#include <begin_vertex>', `#include <begin_vertex>
    vec4 ip = instanceMatrix[3]; float wv = sin(FT*1.7 + ip.x*.22 + ip.z*.15) + .5*sin(FT*2.9 + ip.x*.6);
    float hh = transformed.y*transformed.y*2.4; transformed.x += wv*.07*hh; transformed.z += cos(FT*1.3 + ip.z*.2)*.035*hh;`); };
// birlik malzemesi: piksel basina isik (yuvarlak gorunum), kenar isigi (siluet), ince kumas/metal dokusu
const UMAT = new THREE.MeshPhongMaterial({vertexColors:true, shininess:14, specular:0x1a1a1a});
UMAT.onBeforeCompile = sh => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLp = position;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLp;\nfloat hs(vec3 p){ return fract(sin(dot(floor(p), vec3(12.9898, 78.233, 37.719)))*43758.5453); }')
    .replace('#include <dithering_fragment>', `float gr = hs(vLp*46.0)*.07 + hs(vLp*13.0)*.05 - .06; gl_FragColor.rgb *= 1.0 + gr;
      float rim = 1.0 - max(dot(normal, normalize(vViewPosition)), 0.0); gl_FragColor.rgb += vec3(1.0, .94, .84)*pow(rim, 3.0)*.22;
      #include <dithering_fragment>`);
};
const FM = {};
// bayrak kumasi: direge bagli kenar sabit, serbest uca dogru buyuyen dalga (GPU'da, ek maliyet yok)
const FLAGT = {value:0};
function flagMat(f){
  if (FM[f]) return FM[f];
  const m = new THREE.MeshLambertMaterial({map:flag(f).tex, side:THREE.DoubleSide});
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = FLAGT;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float w = clamp(position.x + 0.5, 0.0, 1.0);
      vec4 org = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      #ifdef USE_INSTANCING
        org = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      #endif
      float ph = org.x * 0.7 + org.z * 0.45;
      transformed.z += (sin(w * 6.0 - uTime * 6.0 + ph) * 0.11 + sin(w * 11.0 - uTime * 9.0 + ph * 1.3) * 0.03) * w;
      transformed.y += sin(w * 4.0 - uTime * 5.0 + ph) * 0.025 * w - 0.05 * w * w;`);
  };
  m.customProgramCacheKey = () => 'flagwave';
  return (FM[f] = m);
}
const SKIN = 0xdcaa7a, DARK = 0x3a2e24, WOOD = 0x7a5230, IRON = 0xaab1b9, GOLDM = 0xd9aa3a;
const HORSE = [0x6b4a2b, 0x4a3323, 0x8c6b46, 0x2f2721];
const shMat = new THREE.MeshBasicMaterial({color:0, transparent:true, opacity:.28, depthWrite:false});
let TC = [[0xc23a2b,0x7d1f16],[0x2f62b8,0x1c3c78]], METALS = [IRON, IRON];

/* ---------- arazi: yukseklik, deniz, nehir ---------- */
let TER = [], NAVAL = false;
function H(x, z){
  let h = NAVAL ? -3 : 0;
  for (let i = 0; i < TER.length; i++){
    const f = TER[i];
    switch (f.h){
      case 'hill': { const d2 = ((x-f.x)**2 + (z-f.z)**2)/(f.r*f.r); if (d2 < 6) h += f.y*Math.exp(-d2*1.2); break; }
      case 'island': { const d2 = ((x-f.x)**2 + (z-f.z)**2)/(f.r*f.r); if (d2 < 6) h += (f.y + 3)*Math.exp(-d2*1.1) + Math.sin(x*.2)*Math.cos(z*.17)*.6*Math.exp(-d2); break; }
      case 'ridge': h += f.y*Math.exp(-(((z-f.z)/f.w)**2)); break;
      case 'riverX': h -= 3.2*Math.exp(-(((x-f.x)/f.w)**2)); break;
      case 'riverZ': h -= 3.2*Math.exp(-(((z-f.z)/f.w)**2)); break;
      case 'sea': { const d = (z - f.z)*f.side; if (d > 0) h -= Math.min(6, d*.25 + .4); break; }
      case 'seaX': { const d = (x - f.x)*f.side; if (d > 0) h -= Math.min(6, d*.25 + .4); break; }
    }
  }
  if (!NAVAL){
    h += .22 + .22*Math.sin(x*.13)*Math.cos(z*.11) + .12*Math.sin(x*.29 + z*.23);
    const ax = Math.max(0, Math.abs(x) - 68), az = Math.max(0, Math.abs(z) - 62), o = Math.min(1, Math.hypot(ax, az)/45);
    if (o > 0) h += o*(1.5 + 1.8*(Math.sin(x*.035)*Math.cos(z*.03) + 1) + 2.4*(Math.sin(x*.011 + z*.017) + 1));
  }
  return h;
}
const hY = (x, z) => NAVAL ? 0 : Math.max(0, H(x, z));
// ayrinti dokulari: tek kucuk canvas, zemine ve yollara tekrar ederek uygulanir (cimen, toprak dokusu)
function noiseTex(draw, rep){ const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); draw(x); const tx = new THREE.CanvasTexture(c); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(rep, rep); tx.anisotropy = 4; return tx; }
const grassTex = noiseTex(x => { x.fillStyle = '#d8d8d8'; x.fillRect(0,0,256,256);
  for (let i = 0; i < 2600; i++){ const v = 150 + Math.random()*105|0; x.fillStyle = `rgb(${v},${v},${v})`; const px = Math.random()*256, py = Math.random()*256; x.fillRect(px, py, 1 + Math.random()*1.5, 2 + Math.random()*4); }
  for (let i = 0; i < 60; i++){ const v = 120 + Math.random()*60|0; x.fillStyle = `rgba(${v},${v},${v},.35)`; x.beginPath(); x.arc(Math.random()*256, Math.random()*256, 4 + Math.random()*14, 0, 7); x.fill(); } }, 150);
const waterTex = noiseTex(x => { x.fillStyle = '#d0dde4'; x.fillRect(0,0,256,256);
  for (let i = 0; i < 380; i++){ const v = 200 + Math.random()*55|0; x.strokeStyle = `rgba(${v},${v + 5},${v + 10},.55)`; x.lineWidth = 1 + Math.random()*2; const px = Math.random()*256, py = Math.random()*256, w = 8 + Math.random()*26; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + w/2, py - 3, px + w, py); x.stroke(); } }, 40);
const groundMat = new THREE.MeshLambertMaterial({vertexColors:true, map:grassTex});
const ground = (() => {
  const g = new THREE.PlaneGeometry(700, 700, 110, 110); g.rotateX(-Math.PI/2);
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*3), 3));
  const m = new THREE.Mesh(g, groundMat); m.receiveShadow = true; scene.add(m); return m;
})();
const WSKY = {value:new THREE.Color(0xb8d0e0)};
const water = (() => {
  const g = new THREE.PlaneGeometry(1400, 1400, 40, 40); g.rotateX(-Math.PI/2);
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*3), 3));
  const wm = new THREE.MeshPhongMaterial({vertexColors:true, map:waterTex, shininess:240, specular:0x4a6070});
  // dalgalar: dort yonden gelen sinus dalgalarinin egimi her pikselde normali oynatir (gunes parilti yapar),
  // bakis acisi yatiklastikca gokyuzu yansir (ufka dogru acik renk). Geometri degismez: telefonda ucuz.
  wm.onBeforeCompile = sh => { sh.uniforms.uT = FLAGT; sh.uniforms.uSky = WSKY;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;\nuniform float uT;\nuniform vec3 uSky;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec2 wp = vWP.xz; float wt = uT;
        vec2 d1 = vec2(.8, .6), d2 = vec2(-.5, .86), d3 = vec2(.2, -.98), d4 = vec2(-.9, -.3), d5 = vec2(.6, -.8);
        vec2 wg = d1*.13*cos(dot(d1, wp)*.35 + wt*1.1) + d2*.13*cos(dot(d2, wp)*.53 + wt*1.4)
                + d3*.12*cos(dot(d3, wp)*1.1 + wt*2.1) + d4*.11*cos(dot(d4, wp)*2.3 + wt*3.0) + d5*.07*cos(dot(d5, wp)*4.1 + wt*4.2);
        normal = normalize((viewMatrix * vec4(normalize(vec3(-wg.x, 1.0, -wg.y)), 0.0)).xyz);`)
      .replace('#include <dithering_fragment>', `float wfr = pow(1.0 - max(dot(normal, normalize(vViewPosition)), 0.0), 4.0);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uSky, clamp(wfr*.6, 0.0, .55));
        #include <dithering_fragment>`); };
  wm.customProgramCacheKey = () => 'water2';
  const m = new THREE.Mesh(g, wm); m.position.y = -.35; scene.add(m); return m;
})();
const noiseV = new Float32Array(ground.geometry.attributes.position.count).map(() => Math.random());
function paintGround(b){
  const e = b.env, base = new THREE.Color(e.ground || 0x8a8a5a), a = ground.geometry.attributes.color, p = ground.geometry.attributes.position;
  const sand = new THREE.Color(e.snow ? 0xd8dde0 : 0xcbb88a), rock = new THREE.Color(e.snow ? 0xc8ced2 : 0x8a8070), snowC = new THREE.Color(0xf2f4f5), mud = new THREE.Color(0x5a4630), dry = new THREE.Color(0x8a7a52), c = new THREE.Color();
  for (let i = 0; i < a.count; i++){
    const x = p.getX(i), z = p.getZ(i), y = H(x, z); p.setY(i, y);
    let k = .76 + noiseV[i]*.12 + Math.sin(x*.05)*Math.cos(z*.045)*.06 + Math.sin(x*.013 + z*.02)*.05;
    c.copy(base);
    if (Math.sin(x*.08 + 1.3)*Math.sin(z*.07) > .55) c.lerp(dry, .25);
    const mv = Math.sin(x*.045 + Math.cos(z*.05)*2)*Math.sin(z*.04 + 1.7); if (mv > .3 && !e.snow) c.lerp(_c.setHex(e.ground || 0x7a8a5a).multiplyScalar(.82), .5); if (mv < -.55 && !e.snow) c.lerp(_c.setHex(e.ground || 0x7a8a5a).multiplyScalar(1.12), .4);
    if (y < .05) c.lerp(sand, Math.min(1, (.05 - y)*1.2 + .35));
    if (y > 9) c.lerp(rock, Math.min(1, (y - 9)*.08));
    if (y > 24) c.lerp(snowC, Math.min(1, (y - 24)*.12));
    if (e.mud && Math.abs(x) < 40 && Math.abs(z) < 30){ c.lerp(mud, .55 + Math.sin(x*1.3)*.1); if (Math.abs(x % 3) < .6) k *= .85; }
    if (Math.abs(x) < 52 && Math.abs(z) < 44 && !e.snow) c.lerp(dry, .05 + .06*Math.sin(x*.21)*Math.sin(z*.17));
    a.setXYZ(i, c.r*k*1.04, c.g*k*1.04, c.b*k*1.04);
  }
  p.needsUpdate = true; a.needsUpdate = true; ground.geometry.computeVertexNormals(); ground.geometry.computeBoundingSphere();
  const wc = new THREE.Color(e.water || 0x3f7f9f), wa = water.geometry.attributes.color, wp = water.geometry.attributes.position;
  for (let i = 0; i < wa.count; i++){ const k = .88 + Math.sin(wp.getX(i)*.07)*Math.cos(wp.getZ(i)*.05)*.08 + Math.random()*.06; wa.setXYZ(i, wc.r*k, wc.g*k, wc.b*k); }
  wa.needsUpdate = true;
}
// gok kubbesi: tek cizim, renk gecisli
const sky = (() => {
  const g = new THREE.SphereGeometry(650, 16, 10); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*3), 3));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({vertexColors:true, side:THREE.BackSide, fog:false, depthWrite:false})); m.renderOrder = -1; scene.add(m); return m;
})();
function paintSky(hex){
  const h = new THREE.Color(hex), top = h.clone().multiplyScalar(.72).lerp(new THREE.Color(0x4a6fa5), .35), a = sky.geometry.attributes.color, p = sky.geometry.attributes.position, c = new THREE.Color();
  for (let i = 0; i < a.count; i++){ const y = Math.max(0, p.getY(i)/650); c.copy(h).lerp(top, Math.min(1, y*1.6)); a.setXYZ(i, c.r, c.g, c.b); }
  a.needsUpdate = true;
}
const sunSpr = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); const g = x.createRadialGradient(64,64,0,64,64,64);
  g.addColorStop(0,'rgba(255,250,230,1)'); g.addColorStop(.18,'rgba(255,240,200,.95)'); g.addColorStop(.45,'rgba(255,220,160,.25)'); g.addColorStop(1,'rgba(255,210,150,0)'); x.fillStyle = g; x.fillRect(0,0,128,128);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c), fog:false, depthWrite:false, transparent:true, blending:THREE.AdditiveBlending}));
  sp.position.copy(sun.position).normalize().multiplyScalar(560); sp.scale.set(140, 140, 1); scene.add(sp); return sp; })();
const zone = new THREE.Mesh(new THREE.PlaneGeometry(72, 24, 36, 12).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({color:0xffffff, transparent:true, opacity:.07, depthWrite:false}));
scene.add(zone);
const zoneEdge = new THREE.LineLoop(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({color:0xfff2c8, transparent:true, opacity:.85}));
scene.add(zoneEdge);
function placeZone(zc){ const p = zone.geometry.attributes.position; zone.position.set(0, 0, zc); for (let i = 0; i < p.count; i++) p.setY(i, hY(p.getX(i), p.getZ(i) + zc) + .12); p.needsUpdate = true;
  const bx = Math.min(36, (S.bx || 60) - 2), pts = [], add = (x, z) => pts.push(x, hY(x, z) + .18, z);
  for (let x = -bx; x <= bx; x += 2) add(x, zc - 12); for (let z = zc - 12; z <= zc + 12; z += 2) add(bx, z); for (let x = bx; x >= -bx; x -= 2) add(x, zc + 12); for (let z = zc + 12; z >= zc - 12; z -= 2) add(-bx, z);
  zoneEdge.geometry.dispose(); zoneEdge.geometry = new THREE.BufferGeometry(); zoneEdge.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); }
const decor = new THREE.Group(); scene.add(decor);
const layer = new THREE.Group(); scene.add(layer);
const rr = (a,b) => a + Math.random()*(b-a);
// dusuk grafik ayarinda yuvarlak parcalar kutuya doner (ucgen sayisi yariya iner)
const LOWG = () => Q === QL[1];
function part(geo, col, sx, sy, sz, x, y, z, par){ if (LOWG() && par && par.isGroup && Math.max(sx, sy, sz) < .04 && geo !== GE.box) return new THREE.Mesh(geo, mat(col));
  if (Q === QL[2] && par && par.isGroup && MED.has(geo)) geo = MED.get(geo);
  if (LOWG() && par && par.isGroup && LOWM.has(geo)) geo = LOWM.get(geo);
  if (LOWG() && par && par.isGroup && (geo === GE.torso || geo === GE.limb || geo === GE.skirt || geo === GE.hbody || geo === GE.hbarrel || geo === GE.hleg || geo === GE.hoof || geo === GE.tcone || geo === GE.jt || geo === GE.uarm || geo === GE.farm || geo === GE.thigh || geo === GE.calf || geo === GE.foot || geo === GE.hand || geo === GE.wrap)) geo = GE.box; const m = new THREE.Mesh(geo, mat(col)); m.scale.set(sx,sy,sz); m.position.set(x,y,z); par.add(m); return m; }
function banner(par, f, x, y, z, h, w){
  part(GE.cyl, WOOD, .04, h, .04, x, y + h/2, z, par);
  part(GE.cone, GOLDM, .06, .22, .06, x, y + h + .1, z, par); part(GE.sph, GOLDM, .06, .05, .06, x, y + h - .02, z, par);   // tepelik
  const fl = new THREE.Mesh(GE.flag, flagMat(f)); fl.scale.setScalar(w); fl.position.set(x + w/2, y + h - w*.33, z); par.add(fl); return fl;
}

// milli alem: tug (at kuyrugu), aquila/kartal; sancaktarin elinde tasinir
function stdPole(par, std, x, y, z){
  part(GE.cyl, WOOD, .035, 3.0, .035, x, y + 1.5, z, par);
  if (std === 'tug'){ part(GE.sph, GOLDM, .1, .1, .1, x, y + 3.05, z, par); part(GE.cone, GOLDM, .05, .25, .05, x, y + 3.25, z, par);
    part(GE.cyl, 0xb8261e, .07, .08, .07, x, y + 2.92, z, par); const tl = part(GE.tcone, 0xf3efe4, .22, .8, .22, x, y + 2.45, z, par); tl.rotation.x = Math.PI; }
  else { const bc = std === 'raven' ? 0x1a1a1e : GOLDM;   // Odin'in kuzgunu kara, kartallar altin
    part(GE.ico, bc, .13, .15, .19, x, y + 3.15, z, par);
    [-1,1].forEach(sd => { const w = part(GE.box, bc, .3, .05, .13, x + sd*.17, y + 3.24, z, par); w.rotation.z = sd*.5; });
    if (std === 'aquila') part(GE.box, 0xb3241f, .45, .32, .03, x, y + 2.65, z, par); }
}

/* geometri birlestirme: renkleri koseye yazar, tek malzemeyle cizilir */
const NI = new Map();
const nonIdx = g => { let r = NI.get(g); if (!r){ r = g.index ? g.toNonIndexed() : g; NI.set(g, r); } return r; };
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _n3 = new THREE.Matrix3(), _c = new THREE.Color(), _c2 = new THREE.Color();
function bake(items, aoM, ao){
  let n = 0; for (const it of items) n += nonIdx(it.geo).attributes.position.count;
  const pos = new Float32Array(n*3), nor = new Float32Array(n*3), col = new Float32Array(n*3); let o = 0;
  for (const it of items){
    const g = nonIdx(it.geo), P = g.attributes.position, N = g.attributes.normal, VC = g.attributes.color, tn = it.geo.userData.tint;   // tn: kose rengi parca rengiyle carpilir
    _n3.getNormalMatrix(it.m); _c.setHex(it.col);
    for (let i = 0; i < P.count; i++, o++){
      _v.fromBufferAttribute(P, i).applyMatrix4(it.m); pos[o*3] = _v.x; pos[o*3+1] = _v.y; pos[o*3+2] = _v.z;
      let k = 1; if (ao){ const wy = aoM ? _v2.copy(_v).applyMatrix4(aoM).y : _v.y; k = .68 + .32*Math.min(1, Math.max(0, wy/1.25)); }
      _v.fromBufferAttribute(N, i).applyMatrix3(_n3).normalize(); nor[o*3] = _v.x; nor[o*3+1] = _v.y; nor[o*3+2] = _v.z;
      if (VC && tn){ col[o*3] = VC.getX(i)*_c.r*k; col[o*3+1] = VC.getY(i)*_c.g*k; col[o*3+2] = VC.getZ(i)*_c.b*k; }
      else if (VC){ col[o*3] = VC.getX(i)*k; col[o*3+1] = VC.getY(i)*k; col[o*3+2] = VC.getZ(i)*k; }
      else { col[o*3] = _c.r*k; col[o*3+1] = _c.g*k; col[o*3+2] = _c.b*k; }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeBoundingSphere(); return geo;
}
const shown = (o, root) => { for (let a = o; a && a !== root; a = a.parent) if (!a.visible) return false; return true; };

/* ---------- birlik modelleri ---------- */
function limb(par, x, y, z, len, w, col, hoof){ const p = new THREE.Group(); p.position.set(x,y,z); par.add(p);
  if (hoof){ const dk = _c.setHex(col).multiplyScalar(.82).getHex();
    part(GE.hleg, col, w*2.1, len*.5, w*2.5, 0, -len*.2, 0, p);                 // kol / incik kasi
    part(GE.limb, col, w*.85, len*.55, w*.95, 0, -len*.64, 0, p);                // incik kemigi (ince, duz)
    part(GE.sph, dk, w*.7, w*.75, w*.78, 0, -len*.88, .01, p);                    // topuz (fetlock)
    part(GE.limb, dk, w*.6, len*.12, w*.65, 0, -len*.93, .025, p);               // bilek
    part(GE.hoof, 0x1c1610, w*1.15, .1, w*1.25, 0, -len + .05, .03, p); }       // tirnak
  else part(GE.limb, col, w*1.15, len, w*1.15, 0, -len/2, 0, p);
  return p; }
// eklemli uzuvlar: omuz/kalca topu, ust kol/uyluk, dirsek/diz, alt kol/baldir; parcalar ust uste biner, ek yeri gorunmez
function armParts(g, col, hand, knight, metal, low){
  const lc = low == null ? col : low;
  part(GE.uarm, col, .145, .27, .14, -.01, -.11, 0, g);                                 // ust kol: deltoid omuza gomulu, pazi one
  if (knight) part(GE.jt, metal, .065, .06, .065, 0, -.255, 0, g);                      // dirseklik
  part(GE.farm, lc, .12, .23, .115, 0, -.355, .008, g);                                 // on kol: dirsekte kalin, bilege incelen
  part(GE.box, _c.setHex(lc).multiplyScalar(.82).getHex(), .1, .025, .1, 0, -.455, .008, g);   // yen / bilek kenari
  if (knight) part(GE.farm, metal, .13, .11, .125, 0, -.41, .008, g);                    // kolcak
  if (GB.hand && !LOWG()) part(g.position.x < 0 ? GB.handL : GB.hand, hand, 1, 1, 1, 0, 0, 0, g);   // yumruk: avuc, kivrik parmaklar, basparmak
  else { part(GE.hand, hand, .05, .068, .058, 0, -.5, .012, g); part(GE.hand, hand, .018, .032, .02, .035, -.485, .04, g); }   // avuc ve basparmak
}
const LEGX = .14, LEGK = (.46 + LEGX)/.46;
function legParts(g, col, boot, knight, metal, low, k){
  const lc = low == null ? col : low; k = k || 1;
  part(GE.thigh, col, .19, .27*k, .19, 0, -.13*k, 0, g);                                // uyluk (ust ucu kalcaya gomulu)
  if (knight) part(GE.jt, metal, .075, .07, .08, 0, -.25*k, .015, g);                   // dizlik
  part(GE.calf, lc, .15, .24*k, .155, 0, -.355*k, -.005, g);                            // baldir: kas arkada, bilege incelen
  if (GB.boot && !LOWG()){ part(GB.boot, boot, 1, 1, 1, 0, 0, 0, g); return; }        // cizme: konc, ayak, topuk, kosele taban tek parca
  part(GE.calf, boot, .155, .12*k, .16, 0, -.41*k, -.003, g);                           // cizme konc
  part(GE.foot, boot, .068, .05, .125, 0, -.447*k, .05, g);                             // ayak: duz taban, yuvarlak burun
  part(GE.box, _c.setHex(boot).multiplyScalar(.6).getHex(), .1, .014, .2, 0, -.462*k, .045, g);   // kosele taban
}
// kalkan: sol kolda, yuzu one-sola donuk (kalkan duvari gibi); kenar, umbo (orta gobek) ve arma
function shield(h, kind, col, metal, cross, big){
  const g = new THREE.Group(); g.position.set(-.31, .8, .13); g.rotation.y = .62; h.add(g);
  const rim = _c.setHex(col).multiplyScalar(.55).getHex(), k = big ? 1.12 : 1;
  if (kind === 'round' || kind === 'hoplite'){ const r = (kind === 'hoplite' ? .36 : .29)*k, bc = kind === 'hoplite' ? 0xb88a3a : col;
    part(GE.rshield, bc, .55, r, r, 0, 0, 0, g);
    const rg = part(GE.wrap, kind === 'hoplite' ? 0x8a6424 : rim, r*.97, r*.97, .02, -.005, 0, 0, g); rg.rotation.y = Math.PI/2;
    if (kind === 'hoplite') part(GE.rshield, col, .3, r*.5, r*.5, -.012, 0, 0, g);
    else part(GE.sph, metal, .035, .055, .055, -.035, 0, 0, g); }
  else if (kind === 'scutum'){ part(GE.scutum, col, 1, .8*k, .58*k, 0, -.03, 0, g); part(GE.sph, GOLDM, .04, .065, .065, -.06, -.03, 0, g);
    part(GE.box, GOLDM, .015, .03, .5*k, -.06, .2, 0, g); part(GE.box, GOLDM, .015, .03, .5*k, -.06, -.26, 0, g); }
  else if (kind === 'kite'){ part(GE.kite, col, 1, .82*k, .62*k, 0, -.06, 0, g); part(GE.sph, metal, .03, .045, .045, -.045, .06, 0, g);
    if (cross){ part(GE.box, cross, .012, .5*k, .05, -.04, -.04, 0, g); part(GE.box, cross, .012, .05, .3*k, -.04, .12, 0, g); }
    else part(GE.box, rim, .012, .5*k, .03, -.04, -.04, 0, g); }
  else if (kind === 'heater'){ part(GE.heater, col, 1, .6*k, .55*k, 0, .02, 0, g);
    if (cross){ part(GE.box, cross, .012, .42*k, .06, -.04, .0, 0, g); part(GE.box, cross, .012, .06, .38*k, -.04, .1, 0, g); }
    else part(GE.box, _c.setHex(col).lerp(_c2.setHex(0xf0e6c8), .55).getHex(), .012, .1, .4*k, -.04, .16, 0, g); }
  else { part(GE.scutum, col, .8, .62*k, .5*k, 0, -.02, 0, g); part(GE.sph, metal, .03, .05, .05, -.04, 0, 0, g); }
  return g;
}
// sarik: ust uste sarilmis kumas katlari ve tepe
function turban(h, col, y, r, n){ const c2 = _c.setHex(col).multiplyScalar(.9).getHex();
  for (let i = 0; i < n; i++){ const w = part(GE.wrap, i % 2 ? c2 : col, r*(1 - i*.07), r*(1 - i*.07), r*.55, 0, y + i*.045, -.005, h); w.rotation.set(Math.PI/2 + (i % 2 ? .12 : -.1), 0, i*.7); }
  part(GE.sph, col, r*.82, r*.55, r*.82, 0, y + n*.045 - .005, -.005, h); }
function hat(h, t, look, tc2, metal, fac){
  if (t === 'komutan'){
    if (look === 'turban' || look === 'kizilbas'){ turban(h, 0xf3efe4, 1.17, .16, 3); part(GE.box, GOLDM, .03, .2, .03, 0, 1.38, .1, h); part(GE.sph, 0xb8261e, .04, .045, .03, 0, 1.24, .17, h);
      for (let i = 0; i < 3; i++){ const f = part(GE.box, 0xf6f2ea, .02, .14, .01, (i - 1)*.03, 1.46, .1, h); f.rotation.z = (i - 1)*.3; } }   // sorguc
    else if (look === 'shako'){ part(GE.box, 0x1a1a1a, .5, .14, .16, 0, 1.24, 0, h); part(GE.box, tc2, .06, .06, .02, .16, 1.26, .08, h); }
    else if (look === 'laurel'){ part(GE.sph, 0xd9d0c0, .16, .1, .16, 0, 1.16, -.02, h); part(GE.cyl, GOLDM, .17, .05, .17, 0, 1.18, 0, h); }
    else if (look === 'nemes' || look === 'cap'){ part(GE.cone, GOLDM, .17, .42, .17, 0, 1.36, 0, h); }
    else { part(GE.helm, GOLDM, .16, .2, .165, 0, 1.2, 0, h); part(GE.box, tc2, .05, .2, .38, 0, 1.38, -.04, h); }
    return;
  }
  if (t === 'yeniceri'){ part(GE.cyl, 0xd4a642, .135, .075, .135, 0, 1.19, 0, h);                       // altin islemeli alin bandi
    part(GE.cyl, 0xf3efe4, .118, .2, .118, 0, 1.32, -.01, h); part(GE.sph, 0xf3efe4, .118, .05, .118, 0, 1.42, -.01, h);   // bork
    const yt = part(GE.box, 0xece6da, .2, .55, .03, 0, 1.18, -.16, h); yt.rotation.x = .3;                   // arkaya dokulen yatirma
    part(GE.box, GOLDM, .03, .12, .02, 0, 1.27, .125, h); return; }                                         // kasiklik
  if (t === 'sovalye' && fac === 'kutsal'){ part(GE.cone, metal, .16, .34, .16, 0, 1.3, 0, h);
    [-1,1].forEach(sd => { const w = part(GE.box, 0xf3efe4, .05, 1.3, .22, sd*.16, 1.2, -.2, h); w.rotation.set(.25, 0, -sd*.12); part(GE.box, 0x6a4a2a, .06, 1.35, .04, sd*.16, 1.2, -.12, h).rotation.copy(w.rotation); }); return; }
  if (t === 'sovalye' && look === 'shako'){ part(GE.sph, 0xd9aa3a, .16, .14, .16, 0, 1.18, 0, h); part(GE.box, 0x1a1a1a, .05, .16, .34, 0, 1.33, -.04, h); return; }
  if (t === 'sovalye'){ part(GE.cyl, metal, .162, .27, .162, 0, 1.15, 0, h); part(GE.helm, metal, .162, .09, .162, 0, 1.3, 0, h);   // kova migfer
    part(GE.box, 0x111111, .2, .018, .02, 0, 1.15, .158, h); part(GE.box, 0x111111, .018, .08, .02, 0, 1.11, .158, h);       // goz yarigi ve nefes deligi
    part(GE.box, tc2, .04, .18, .24, 0, 1.43, 0, h); return; }
  if (t === 'kahraman'){ if (look === 'laurel'){ part(GE.sph, 0x4a3020, .15, .1, .15, 0, 1.16, -.02, h); part(GE.cyl, 0x9ab04a, .16, .04, .16, 0, 1.18, 0, h); return; }
    part(GE.sph, metal, .16, .13, .16, 0, 1.17, 0, h); part(GE.box, tc2, .06, .22, .42, 0, 1.36, -.04, h); return; }
  if (t === 'dev' || t === 'kentaur'){ part(GE.sph, 0x3a2a1c, .15, .1, .15, 0, 1.17, -.02, h); return; }
  if (t === 'mehter'){ turban(h, 0xf3efe4, 1.17, .16, 2); part(GE.cyl, 0xb8261e, .085, .2, .085, 0, 1.33, 0, h); return; }
  if (t === 'okcu' && look !== 'turban' && look !== 'kizilbas' && look !== 'shako'){ part(GE.cone, tc2, .16, .24, .16, 0, 1.3, 0, h); return; }
  if (t === 'atliokcu' && look !== 'turban'){ part(GE.cyl, 0x5b3e24, .16, .1, .16, 0, 1.2, 0, h); part(GE.cone, tc2, .14, .3, .14, 0, 1.38, 0, h); return; }
  switch (look){
    case 'kabuto': part(GE.sph, 0x1c1c20, .16, .12, .16, 0, 1.18, -.01, h); part(GE.cyl, 0x1c1c20, .26, .05, .24, 0, 1.12, -.04, h);
      [-1,1].forEach(sd => { const k = part(GE.box, GOLDM, .03, .2, .05, sd*.07, 1.33, .1, h); k.rotation.z = -sd*.45; }); break;
    case 'tang': part(GE.sph, metal, .155, .13, .155, 0, 1.17, 0, h); part(GE.box, metal, .3, .14, .06, 0, 1.06, -.12, h); part(GE.cone, 0xb3241f, .06, .14, .06, 0, 1.33, 0, h); break;
    case 'mogol': part(GE.cyl, 0x4a3420, .17, .1, .17, 0, 1.17, 0, h); part(GE.cone, tc2, .14, .3, .14, 0, 1.35, 0, h); [-1,1].forEach(sd => part(GE.box, 0x4a3420, .04, .14, .1, sd*.15, 1.08, -.02, h)); break;
    case 'shako': part(GE.cyl, 0x1a1a1a, .13, .28, .13, 0, 1.3, 0, h); part(GE.box, 0x1a1a1a, .2, .03, .14, 0, 1.17, .08, h); part(GE.box, tc2, .04, .14, .04, 0, 1.5, .06, h); break;
    case 'laurel': part(GE.cyl, 0x9ab04a, .16, .04, .16, 0, 1.18, 0, h); break;
    case 'bare': part(GE.sph, 0x3a2a1c, .15, .1, .15, 0, 1.17, -.02, h); break;
    case 'turban': if (t === 'atli' || t === 'atliokcu'){ part(GE.helm, metal, .15, .2, .15, 0, 1.24, 0, h); part(GE.cone, metal, .03, .14, .03, 0, 1.45, 0, h); turban(h, 0xf3efe4, 1.15, .155, 1); }   // sarikli sivri tolga
      else turban(h, 0xf3efe4, 1.16, .15, 3); break;
    case 'kizilbas': turban(h, 0xf3efe4, 1.15, .15, 2); part(GE.cyl, 0xb3241f, .075, .32, .09, 0, 1.34, 0, h); part(GE.sph, 0xb3241f, .075, .04, .09, 0, 1.5, 0, h); break;   // kizil taj
    case 'crest': part(GE.helm, metal, .155, .17, .16, 0, 1.18, 0, h); [-1, 1].forEach(sd => part(GE.box, metal, .012, .1, .06, sd*.12, 1.08, .06, h));   // yanaklikli tunc migfer
      for (let i = 0; i < 6; i++){ const a = -1 + i*.4; part(GE.box, tc2, .045, .07, .07, 0, 1.34 + Math.cos(a)*.06, Math.sin(a)*.17 - .02, h); } break;   // at kili sorguc
    case 'nemes': part(GE.box, 0x2a4f8f, .32, .2, .3, 0, 1.13, -.04, h); part(GE.box, 0xe3c26a, .33, .04, .31, 0, 1.08, -.04, h); break;
    case 'cap': part(GE.cone, tc2, .16, .32, .16, 0, 1.33, 0, h); break;
    default: part(GE.helm, metal, .158, .22, .165, 0, 1.22, 0, h); part(GE.box, metal, .028, .12, .03, 0, 1.12, .15, h);   // burunluklu konik migfer
      part(GE.cyl, _c.setHex(metal).multiplyScalar(.75).getHex(), .166, .025, .17, 0, 1.13, 0, h);
  }
}
// milletlere gore ten ve sac rengi
// efsanevi devlerin teni: Grendel bataklik grisi, buz devleri soguk mavi; BEY: dev bey modeli kuruluyor
const GSK = {grendel:0x6f7d5c, jotun:0x9fb4c2, tepegoz:0xb89a7a};
let BEY = false;
const SKINS = {north:0xe9c2a2, med:0xdaa880, turk:0xcf9d72, nile:0xb27e52, india:0xa8744c, east:0xe2b88c, steppe:0xc99868};
const SKG = {viking:'north',sakson:'north',norman:'north',ingiliz:'north',fransiz:'north',tudor:'north',york:'north',hacli:'north',kutsal:'north',koalisyon:'north',britanya:'north',fransa:'north',parlamento:'north',kraliyetci:'north',macar:'north',
  yunan:'med',akha:'med',truva:'med',lapit:'med',roma:'med',makedon:'med',kartaca:'med',bizans:'med',ittifak:'med',ispanya:'med',olimpos:'med',kentaur:'med',devler:'med',sparta:'med',argos:'med',thebai:'med',asir:'north',vanir:'north',geat:'north',grendel:'north',jotun:'north',urum:'med',sirp:'med',
  oguz:'steppe',oguzbey:'steppe',kirgiz:'steppe',tepegoz:'steppe',kitay:'east',
  selcuklu:'turk',osmanli:'turk',timur:'turk',safevi:'turk',pers:'turk',eyyubi:'turk',memluk:'turk',babur:'turk',abbasi:'turk',
  misir:'nile',hitit:'turk',hint:'india',lodi:'india',tang:'east',wu:'east',wei:'east',joseon:'east',japon:'east',tokugawa:'east',ishida:'east',mogol:'steppe'};
let SK = SKIN;
function human(par, base, t, team, mounted, look, bearer){
  const fac0 = S.fac[team], grp = SKG[fac0] || 'turk', skv = [0, .04, -.05][RIGHV % 3];
  SK = _c.setHex(SKINS[grp]).multiplyScalar(1 + skv).getHex();
  const surtr = BEY && fac0 === 'jotun';   // ates devi: kor kirmizisi ten, alevli kilic
  if (t === 'dev') SK = surtr ? 0x7a2e18 : GSK[fac0] || 0xb89a7a;
  const HAIR = grp === 'north' ? [0x6a4a2a, 0xb08850, 0x8a4a22, 0x3a2a1c][RIGHV % 4] : grp === 'east' || grp === 'india' || grp === 'nile' ? 0x15110e : 0x2a1e16;
  const [tc, tc2] = TC[team], metal = t === 'kahraman' || t === 'komutan' ? GOLDM : METALS[team];
  // gercek oran: bacak boyun yaklasik yarisi; ust beden bacak uzadigi kadar yukarida
  const root = new THREE.Group(); root.position.y = base; par.add(root);
  const h = new THREE.Group(); h.position.y = LEGX; root.add(h);
  const knight = t === 'sovalye', lc = knight ? metal : DARK, bc = knight ? metal : tc;
  // kiyafet: bakisa (look) gore donemin giysisi ve zirhi
  const MAIL = 0x7f868e, BRONZE = 0xb88a3c, plain = t === 'mehter' || t === 'top' || t === 'sancak' || bearer;
  const dress = knight ? 'plate' : look === 'nasal' ? 'mail' : look === 'crest' || look === 'laurel' ? 'bronze' : look === 'turban' || look === 'kizilbas' || look === 'mogol' ? 'kaftan'
    : look === 'kabuto' || look === 'tang' ? 'lamellar' : look === 'shako' || look === 'pot' || look === 'cavalier' ? 'coat' : look === 'nemes' ? 'linen' : 'tunic';
  const armUp = dress === 'mail' && !plain ? MAIL : dress === 'linen' ? SK : bc, armLo = dress === 'bronze' || dress === 'linen' ? SK : armUp;
  const thigh = dress === 'bronze' || dress === 'linen' ? SK : dress === 'kaftan' ? 0x3a2c22 : dress === 'coat' ? 0xe8e2d2 : lc, shin = dress === 'bronze' ? BRONZE : thigh;
  const boot = dress === 'kaftan' ? [0x7a2a1a, 0xa8782a, 0x4a3020][RIGHV % 3] : dress === 'coat' ? 0x141414 : dress === 'bronze' || dress === 'linen' ? 0x6a4a2a : 0x2a2018;
  const legs = [-.105, .105].map(x => { const g = new THREE.Group(); g.position.set(x, .46 + LEGX, 0); root.add(g); legParts(g, thigh, boot, knight, metal, shin, LEGK); return g; });
  part(GE.jt, lc, .2, .1, .15, 0, .48, 0, h);                                           // kalca / pelvis
  if (mounted){ legs[0].rotation.set(-.45, 0, -.78); legs[1].rotation.set(-.45, 0, .78); }
  const torsoC = dress === 'mail' && !plain ? MAIL : dress === 'bronze' && !plain ? BRONZE : dress === 'linen' ? SK : bc;
  part(GE.torso, torsoC, .46, .52, .3, 0, .73, 0, h);                                              // omuzdan bele daralan govde
  if (knight || (dress === 'bronze' && !plain)) [-.22, .22].forEach(x => { const sp = part(GE.helm, knight ? metal : BRONZE, .15, .09, .15, x*1.05, .93, 0, h); sp.rotation.z = x > 0 ? -.35 : .35; });   // omuzluk
  if (!plain){
    if (dress === 'mail'){ if (GB.tabard && !LOWG()) part(GB.tabard, tc, 1, 1, 1, 0, 0, 0, h); else part(GE.torso, tc, .475, .4, .315, 0, .665, 0, h); }   // zincir zirh ustune govdeyi saran harmani (omuzlarda zirh gorunur)
    else if (dress === 'bronze'){ part(GE.box, _c.setHex(BRONZE).multiplyScalar(.8).getHex(), .3, .02, .02, 0, .8, .15, h); part(GE.box, _c.setHex(BRONZE).multiplyScalar(.8).getHex(), .02, .3, .02, 0, .7, .155, h);   // gogus kaslari hatti
      for (let i = 0; i < 8; i++){ const a = i/8*6.28; const pt = part(GE.box, tc, .08, .2, .02, Math.sin(a)*.22, .4, Math.cos(a)*.16, h); pt.rotation.y = a; } }   // pteruges (deri seritler)
    else if (dress === 'kaftan'){ part(GE.box, GOLDM, .025, .42, .02, .045, .72, .158, h);                                   // on kapama
      part(GE.wrap, tc2, .205, .15, .09, 0, .53, .005, h).rotation.x = Math.PI/2;                                              // bele sarili kusak
      part(GE.wrap, _c.setHex(tc).multiplyScalar(.75).getHex(), .09, .075, .05, 0, .985, .015, h).rotation.x = Math.PI/2; }   // yaka
    else if (dress === 'lamellar') for (let i = 0; i < 4; i++) part(GE.wrap, _c.setHex(tc).multiplyScalar(i % 2 ? .62 : .72).getHex(), .2 + i*.01, .14, .06, 0, .56 + i*.1, 0, h).rotation.x = Math.PI/2;   // pul zirh siralari govdeyi sarar
    else if (dress === 'coat'){ for (let i = 0; i < 4; i++) part(GE.sph, GOLDM, .018, .018, .012, .06, .62 + i*.08, .152, h); part(GE.box, tc2, .16, .07, .03, 0, .95, .13, h); }   // dugmeler ve yaka
    else if (dress === 'linen'){ part(GE.cyl, 0x2a6fb0, .2, .03, .16, 0, .92, .01, h); part(GE.cyl, GOLDM, .21, .015, .17, 0, .9, .01, h); }   // genis gerdanlik
  }
  if (dress === 'lamellar' && !plain) [-1, 1].forEach(sd => { const so = part(GE.box, tc, .16, .2, .26, sd*.29, .86, 0, h); so.rotation.z = sd*.25; });   // omuz levhalari (sode)
  if (knight) part(GE.box, tc, .3, .38, .03, 0, .7, .15, h);
  part(GE.wrap, t === 'komutan' ? GOLDM : DARK, .2, .135, .07, 0, .5, .003, h).rotation.x = Math.PI/2;   // kemer govdeyi sarar
  if (!GB.head) part(GE.cyl, SK, .055, .12, .055, 0, 1.01, 0, h);                                         // boyun (Blender basinda boyun dahil)
  // bas: gercek insan oranina yakin olsun diye boyun noktasi etrafinda kucultulur
  const hG = new THREE.Group(); hG.position.set(0, 1.03, .012); hG.scale.setScalar(.74); h.add(hG);
  const hd = new THREE.Group(); hd.position.set(0, -1.03 + .06/.74, 0); hG.add(hd); { const h = hd;
  const SKD = _c.setHex(SK).multiplyScalar(.8).getHex(), SKS = _c.setHex(SK).multiplyScalar(.6).getHex();
  if (GB.head){
    part(GB.head, SK, 1, 1, 1, 0, 0, 0, h);                                                            // Blender basi: cene, elmacik, burun, kulak, goz cukuru, dudak, boyun
    if (fac0 === 'tepegoz' && t === 'dev'){ part(GE.jt, SKS, .064, .048, .02, 0, 1.132, .146, h); part(GE.jt, 0xf0ead8, .05, .038, .016, 0, 1.132, .157, h); part(GE.jt, 0x8a1f14, .023, .023, .01, 0, 1.132, .169, h); part(GE.jt, 0x0a0806, .011, .011, .006, 0, 1.132, .175, h); }   // alnin ortasinda tek iri goz (burun kokunun onunde)
    else part(GB.eyes, 0xffffff, 1, 1, 1, 0, 0, 0, h);                                                 // gozler: ak ve goz bebegi (renk koselerde; dusukte 16 ucgen)
    if (!LOWG()) part(GB.brows, HAIR, 1, 1, 1, 0, 0, 0, h);                                            // kaslar
    part(GB.hair, HAIR, 1, 1, 1, 0, 0, 0, h);                                                          // sac (ince tel seritleri)
  } else {
  part(GE.head, SK, .125, .15, .135, 0, 1.11, .005, h);
  part(GE.sph, SK, .072, .05, .07, 0, 1.0, .062, h);                                                    // cene ve cene kemigi
  [-.045, .045].forEach(x => part(GE.jt, SK, .03, .022, .02, x, 1.065, .112, h));                     // elmacik kemikleri
  const ns = part(GE.cone4, SKD, .024, .06, .03, 0, 1.085, .142, h); ns.rotation.x = -.25;              // burun (kemerli kama)
  part(GE.jt, SK, .02, .014, .016, 0, 1.06, .145, h);                                                  // burun ucu
  if (fac0 === 'tepegoz' && t === 'dev'){ part(GE.jt, SKS, .062, .046, .016, 0, 1.125, .116, h); part(GE.jt, 0xf0ead8, .048, .036, .014, 0, 1.125, .126, h); part(GE.jt, 0x8a1f14, .022, .022, .01, 0, 1.125, .136, h); part(GE.jt, 0x0a0806, .01, .01, .006, 0, 1.125, .142, h); }   // alnin ortasinda tek iri goz
  else [-.047, .047].forEach(x => { part(GE.jt, SKS, .026, .016, .012, x, 1.118, .118, h);            // goz cukuru (golge)
    part(GE.jt, 0x1c1612, .011, .011, .008, x, 1.118, .126, h); });                                    // goz bebegi
  part(GE.box, HAIR, .11, .014, .022, 0, 1.15, .125, h);                                               // kas cizgisi
  part(GE.box, _c.setHex(SK).multiplyScalar(.62).lerp(_c2.setHex(0x8a3a30), .35).getHex(), .045, .01, .012, 0, 1.025, .128, h);   // dudak
  [-.125, .125].forEach(x => part(GE.jt, SKD, .02, .036, .024, x, 1.1, -.005, h));                    // kulaklar
  part(GE.hair, HAIR, .136, .158, .146, 0, 1.12, -.008, h);                                            // sac: kafatasini saran kabuk
  }
  }
  part(GE.box, GOLDM, .06, .05, .02, 0, .5, .158, h);                                                 // kemer tokasi
  if (!knight && t !== 'mehter'){
    if (dress === 'kaftan') part(GE.skirt, tc, .5, mounted ? .22 : .36, .36, 0, mounted ? .42 : .34, 0, h);           // uzun kaftan etegi
    else if (dress === 'coat' && !mounted){ part(GE.box, tc, .2, .32, .04, -.1, .36, -.14, h); part(GE.box, tc, .2, .32, .04, .1, .36, -.14, h); }   // ceket kuyrugu
    else if (dress === 'lamellar') part(GE.skirt, _c.setHex(tc).multiplyScalar(.85).getHex(), .5, .22, .36, 0, .4, 0, h);   // kusazuri
    else if (dress === 'linen') part(GE.skirt, 0xf2ece0, .46, .26, .32, 0, .36, 0, h);                                     // keten etek
    else if (!mounted) part(GE.skirt, dress === 'mail' ? MAIL : tc2, .48, .2, .34, 0, .41, 0, h); }
  const nat = window.DATA.FACTIONS[S.fac[team]] || {}, hairC = [0x6a4a2a, 0xc9a45a, 0x8a3a1a, 0x2a2018][RIGHV % 4];
  // milli gorunum: uzun sac, sakal, gogus haci
  if (nat.hair === 'long' && t !== 'sovalye'){ part(GE.box, nat.hair === 'long' && S.fac[team] === 'viking' ? hairC : 0x3a2a1c, .3, .4, .1, 0, .98, -.12, hd); if (S.fac[team] === 'viking') [-.1, .1].forEach(x => part(GE.box, hairC, .05, .3, .05, x, .88, .1, hd)); }
  if (nat.beard && t !== 'sovalye'){ const bcol = S.fac[team] === 'viking' ? hairC : HAIR;
    if (GB.beard){ part(GB.beard, bcol, 1, 1, 1, 0, 0, 0, hd); if (!LOWG()) part(GB.stache, bcol, 1, 1, 1, 0, 0, 0, hd); }   // sakal ve biyik
    else { part(GE.sph, bcol, .1, .085, .075, 0, .99, .075, hd); part(GE.jt, bcol, .065, .055, .05, 0, .955, .1, hd);   // sakal cene hattini sarar
      [-1, 1].forEach(sd => { const m = part(GE.jt, bcol, .035, .012, .016, sd*.026, 1.04, .14, hd); m.rotation.z = sd*.35; }); } }   // biyik
  else if (grp !== 'east' && t !== 'sovalye' && RIGHV % 2){ if (GB.stache){ if (!LOWG()) part(GB.stache, HAIR, 1, 1, 1, 0, 0, 0, hd); }
    else [-1, 1].forEach(sd => { const m = part(GE.jt, HAIR, .034, .011, .015, sd*.025, 1.042, .138, hd); m.rotation.z = sd*.3; }); }   // biyik
  if (nat.cross && !knight){ part(GE.box, nat.cross, .06, .34, .02, 0, .74, .135, h); part(GE.box, nat.cross, .28, .06, .02, 0, .8, .135, h); }
  if (knight && nat.cross){ part(GE.box, nat.cross, .06, .32, .02, 0, .7, .165, h); part(GE.box, nat.cross, .26, .06, .02, 0, .76, .165, h); }
  hat(hd, t, look, tc2, metal, S.fac[team]);
  if (nat.sashi && !bearer && t !== 'komutan' && t !== 'top'){ part(GE.cyl, 0x2a1d12, .015, .9, .015, 0, 1.25, -.2, h); part(GE.box, tc, .02, .4, .2, 0, 1.5, -.12, h); }
  if (t === 'kahraman' || t === 'komutan') part(GE.box, tc2, .44, .74, .04, 0, .72, -.16, h);
  // arka/bel donanimi: sadak, kin, fisekli capraz kayis
  const swordT = t === 'piyade' || t === 'atli' || t === 'kahraman' || t === 'komutan' || knight;
  if (swordT && !bearer){ const sb = part(GE.box, 0x2a1d12, .05, .55, .07, -.24, .3, -.06, h); sb.rotation.set(.35, 0, -.25); part(GE.box, GOLDM, .1, .03, .03, -.2, .54, -.0, h); }
  if (t === 'okcu' || t === 'atliokcu' || t === 'kentaur'){ const q = part(GE.cyl, 0x6a4424, .07, .55, .07, .12, .82, -.2, h); q.rotation.z = -.35;
    for (let i = 0; i < 3; i++) part(GE.box, 0xefe8d6, .02, .1, .04, .2 + i*.025, 1.12 + i*.015, -.2, h); }
  if (t === 'yeniceri' || t === 'tufekci'){ const cb = part(GE.box, t === 'yeniceri' ? 0xe8dcc0 : 0xf0ece2, .06, .62, .02, 0, .74, .16, h); cb.rotation.z = .7;
    const ph = part(GE.cone, 0xc8b48a, .05, .2, .05, .2, .5, .1, h); ph.rotation.z = 2.3; }
  if (bearer){
    // sancaktar: kalkan ve silah yok, sancagi iki eliyle tutar
    const la = new THREE.Group(); la.position.set(-.27, .95, 0); la.rotation.set(-1.0, 0, .55); h.add(la);
    armParts(la, armUp, SK, false, metal, armLo);
    const arm = new THREE.Group(); arm.position.set(.27, .95, 0); arm.rotation.z = -.55; h.add(arm);
    armParts(arm, armUp, SK, false, metal, armLo);
    arm.rotation.x = -.6;
    const fl = bearer === true ? banner(h, S.fac[team], 0, .15, .33, 3.1, 1.0) : null;
    return {h:root, legs, arm, rest:-.6, an:'none', flag:fl};
  }
  if (t === 'mizrak' && nat.shield && nat.shield !== 'kite' && nat.shield !== 'heater') shield(h, nat.shield, tc2, metal, null, false);
  if (t === 'piyade' || t === 'kahraman'){
    const sc = t === 'kahraman' ? GOLDM : tc2, sh = nat.shield || 'box';
    shield(h, sh, sc, metal, nat.cross, t === 'kahraman');
  }
  let armL = null;
  if (!(t === 'piyade' || t === 'kahraman')){ armL = new THREE.Group(); armL.position.set(-.27, .95, 0); h.add(armL); armParts(armL, armUp, knight ? metal : SK, knight, metal, armLo); armL.rotation.set(-.08, 0, .06); }
  else { const sa = new THREE.Group(); sa.position.set(-.26, .95, 0); sa.rotation.set(-.55, 0, .12); h.add(sa); armParts(sa, armUp, SK, false, metal, armLo); }
  const arm = new THREE.Group(); arm.position.set(.27, .95, 0); h.add(arm);
  armParts(arm, armUp, knight ? metal : SK, knight, metal, armLo);
  let an = 'swing', rest = -.6;
  if (t === 'dev' && surtr){ part(GE.box, 0x3a2a1a, .05, .16, .05, 0, -.66, 0, arm); part(GE.box, 0xffa040, .07, 1.1, .03, 0, -1.3, 0, arm); part(GE.box, 0xffe08a, .02, 1.0, .035, 0, -1.28, 0, arm); }   // Surtr'un alevli kilici
  else if (t === 'dev'){ part(GE.cyl, 0x5a3e22, .07, 1.0, .07, 0, -.75, 0, arm); part(GE.sph, 0x4a3218, .16, .2, .16, 0, -1.25, 0, arm); }
  else if (t === 'piyade' || t === 'atli' || t === 'kahraman' || t === 'komutan'){ part(GE.box, metal, .055, .68, .025, 0, -.86, 0, arm); part(GE.cone4, metal, .04, .12, .018, 0, -1.26, 0, arm).rotation.z = Math.PI; part(GE.box, 0xd0d4d8, .012, .6, .027, 0, -.84, 0, arm);   // kilic agzi ve oluk
    part(GE.box, GOLDM, .2, .035, .05, 0, -.5, 0, arm); part(GE.box, 0x3a2414, .035, .1, .035, 0, -.44, 0, arm); part(GE.jt, GOLDM, .03, .03, .03, 0, -.38, 0, arm); }
  else if (t === 'mizrak' || t === 'araba' || knight || t === 'fil'){
    an = 'thrust'; rest = -1.45; const L = knight ? 2.9 : 2.5;
    part(GE.cyl, knight ? 0xe0d2a8 : WOOD, .035, L, .035, 0, -.95, 0, arm);
    const tip = part(GE.cone, metal, .07, .28, .07, 0, -.95 - L/2 - .1, 0, arm); tip.rotation.x = Math.PI;
  }
  else if (t === 'okcu' || t === 'atliokcu' || t === 'kentaur'){
    an = 'bow'; rest = -1.4;
    const bw = new THREE.Mesh(GE.bow, mat(WOOD)); bw.position.set(0, -.42, 0); bw.rotation.set(0, Math.PI/2, Math.PI); arm.add(bw);
    part(GE.box, 0xeeeeee, .01, .01, .72, 0, -.42, 0, arm);
  }
  else if (t === 'yeniceri' || t === 'tufekci'){ an = 'gun'; rest = -1.45; part(GE.box, WOOD, .07, 1.1, .09, 0, -.6, 0, arm); part(GE.box, 0x333333, .045, .55, .045, 0, -1.35, 0, arm); }
  else if (t === 'mehter'){ an = 'drum'; rest = -1.1; part(GE.box, WOOD, .03, .4, .03, 0, -.5, 0, arm);
    const dr = part(GE.cyl, 0xb88a3a, .3, .32, .3, 0, .66, .3, h); dr.rotation.x = Math.PI/2; part(GE.cyl, 0xf0e4c8, .29, .34, .29, 0, .66, .3, h).rotation.x = Math.PI/2; }
  else { an = 'none'; rest = -.2; }
  arm.rotation.x = rest;
  return {h:root, legs, arm, armL, rest, an};
}
// iki nokta arasinda ince cubuk (kayis, ip)
const _bz = new THREE.Vector3(0, 0, 1), _bd = new THREE.Vector3();
function bar(par, col, w, x0, y0, z0, x1, y1, z1){ _bd.set(x1 - x0, y1 - y0, z1 - z0); const L = _bd.length();
  const m = part(GE.box, col, w, w, L, (x0 + x1)/2, (y0 + y1)/2, (z0 + z1)/2, par); m.quaternion.setFromUnitVectors(_bz, _bd.normalize()); return m; }
function hcMane(col){ const c = _c.setHex(col); return (c.r + c.g + c.b) > 2.2 ? 0xd8d0c0 : 0x2a1c12; }
function horse(par, col, cap, noHead){
  const g = new THREE.Group(); par.add(g);
  const dk = _c.setHex(col).multiplyScalar(.7).getHex();
  if (GB.hbody){
    // Blender govdesi: govde, gogus, sagri, boyun, bas, kulak, goz ve burun tek parca; yele, kuyruk, yular ayri
    part(noHead ? GB.hbodyNH : GB.hbody, col, 1, 1, 1, 0, 0, 0, g);
    if (cap){ part(GE.skirt, cap, .7, .5, 1.3, 0, .86, -.02, g); part(GE.cyl, GOLDM, .39, .04, .72, 0, .62, -.02, g); }   // kosum ortusu, yaldiz kenar
    const mc = hcMane(col);
    if (!noHead){ part(GB.hmane, mc, 1, 1, 1, 0, 0, 0, g);
      if (GB.hbridle && !LOWG()) part(GB.hbridle, 0x2a1d12, 1, 1, 1, 0, 0, 0, g);                    // yular: burunluk, yanak kayislari, alinlik
      [-1,1].forEach(sd => bar(g, 0x2a1d12, .014, sd*.078, 1.47, 1.12, sd*.15, 1.62, .24)); }   // dizgin: gemden boynun ustunden binicinin eline
    part(GB.htail, mc, 1, 1, 1, 0, 0, 0, g);
  } else {
    part(GE.hbarrel, cap || col, .3, .33, 1.42, 0, 1.07, -.03, g);                                     // govde: sagri, sirt, gogus tek parca
    [-1, 1].forEach(sd => { part(GE.hbody, cap || col, .12, .2, .16, sd*.1, 1.0, .44, g);                  // omuz / gogus kaslari (govdeye gomulu)
      part(GE.hbody, cap || col, .14, .22, .24, sd*.11, 1.07, -.4, g); });                               // kalca kaslari
    if (cap){ part(GE.skirt, cap, .7, .5, 1.3, 0, .86, -.02, g); part(GE.cyl, GOLDM, .39, .04, .72, 0, .62, -.02, g); }   // kosum ortusu, yaldiz kenar
    if (!noHead){
      const nk = part(GE.hneck, col, .25, .78, .5, 0, 1.46, .62, g); nk.rotation.x = .62;                  // boyun: govdeye genis baglanir, yukari incelir
      const hd = part(GE.hhead, col, .17, .58, .24, 0, 1.66, .94, g); hd.rotation.x = 2.0;                 // bas: genis alin, uzun ince yuz
      part(GE.hbody, col, .1, .12, .14, 0, 1.68, .86, g);                                                   // yanak / cene kemigi
      part(GE.hbody, dk, .085, .085, .1, 0, 1.47, 1.16, g);                                               // burun ucu (koyu, yumusak)
      [-.05, .05].forEach(x => part(GE.jt, 0x1a120c, .02, .02, .015, x, 1.46, 1.25, g));                   // burun delikleri
      [-.06, .06].forEach(x => { const e = part(GE.cone4, dk, .035, .13, .03, x, 1.88, .8, g); e.rotation.x = -.2; });   // kulaklar
      const mc = hcMane(col);
      { const mn = part(GE.box, mc, .05, .14, .62, 0, 1.6, .55, g); mn.rotation.x = -.85; }                   // yele: boyun boyunca ince sirt
      part(GE.box, mc, .1, .1, .06, 0, 1.78, .9, g);                                                    // perce
      [-.1, .1].forEach(x => part(GE.sph, 0x120c08, .018, .024, .024, x, 1.72, .96, g));                 // gozler
      { const hb = part(GE.box, 0x2a1d12, .2, .025, .025, 0, 1.62, 1.02, g); hb.rotation.x = .4; part(GE.box, 0x2a1d12, .19, .025, .025, 0, 1.5, 1.15, g); }   // yular
      [-1,1].forEach(sd => { const rn = part(GE.box, 0x2a1d12, .015, .015, .62, sd*.1, 1.5, .78, g); rn.rotation.x = -.12; });   // dizgin: agizliktan binicinin eline
    }
    // kuyruk: sagridan cikan kok + asagi dokulen gur kil (sallanmaz, ek cizim yok)
    { const mc = hcMane(col); const r0 = part(GE.farm, mc, .09, .22, .09, 0, 1.24, -.74, g); r0.rotation.x = -.7;   // kuyruk koku
      const t1 = part(GE.calf, mc, .12, .62, .08, 0, .92, -.82, g); t1.rotation.x = .12; }                        // asagi dokulen kil
  }
  [-1,1].forEach(sd => { const st = part(GE.box, 0x2a1d12, .02, .36, .02, sd*.36, 1.12, .02, g); st.rotation.z = sd*.2; part(GE.box, IRON, .1, .03, .1, sd*.41, .93, .05, g); });   // uzengi
  part(GE.box, 0x2a1d12, .5, .04, .04, 0, 1.14, .58, g);                                             // gogus kayisi
  part(GE.hbody, cap ? cap : 0x5a3a22, .23, .055, .27, 0, 1.36, -.04, g);                             // eyer oturagi
  [-1,1].forEach(sd => { const fl = part(GE.box, cap ? cap : 0x5a3a22, .02, .3, .46, sd*.27, 1.2, -.04, g); fl.rotation.z = -sd*.28; });   // eyer kanatlari
  part(GE.box, 0x4a2e1a, .3, .14, .07, 0, 1.44, .2, g); part(GE.box, 0x4a2e1a, .34, .18, .07, 0, 1.46, -.29, g);   // on/arka kas part(GE.box, 0x3a2a1a, .52, .04, .08, 0, 1.0, .1, g);
  const legs = [[-.16,.42],[.16,.42],[-.16,-.46],[.16,-.46]].map(([x,z], i) => {
    if (!GB.hlegF) return limb(g, x, .82, z, .82, .11, col, true);
    const p = new THREE.Group(); p.position.set(x, .82, z); g.add(p);                                   // Blender bacagi: kol/gaskin, diz/topuk, incik, topuz, bilek
    part(i < 2 ? GB.hlegF : GB.hlegH, col, 1, 1, 1, 0, 0, 0, p); part(GB.hoof, 0x1c1610, 1, 1, 1, 0, 0, 0, p); return p; });
  return {g, legs};
}
function elephant(par, team){
  const g = new THREE.Group(); par.add(g); const c = 0x8a8682;
  if (GB.ebody){ part(GB.ebody, c, 1, 1, 1, 0, 0, 0, g);                                               // Blender govdesi: bas, alin, kulaklar, hortum, kuyruk
    [-.17,.17].forEach(x => { const tk = part(GE.cone, 0xf3efe4, .07, .62, .07, x, 1.86, 1.78, g); tk.rotation.x = 1.85; });   // fildisi
  } else {
    part(GE.box, c, 1.3, 1.25, 2.2, 0, 2.0, 0, g);
    part(GE.box, c, .9, .9, .8, 0, 2.3, 1.35, g);
    const tr = part(GE.cyl, c, .14, 1.5, .14, 0, 1.5, 1.85, g); tr.rotation.x = .25;
    [-.25,.25].forEach(x => { const tk = part(GE.cone, 0xf3efe4, .07, .6, .07, x, 1.85, 1.75, g); tk.rotation.x = 1.9; });
    [-.5,.5].forEach(x => part(GE.box, 0x7a7672, .08, .7, .6, x*1.1, 2.35, 1.2, g));
  }
  if (GB.ecloth){ part(GB.ecloth, TC[team][0], 1, 1, 1, 0, 0, 0, g);                                 // sirta dokulen ortu
    part(GE.box, WOOD, .86, .38, .86, 0, 2.83, -.3, g); part(GE.box, TC[team][1], .9, .05, .9, 0, 3.03, -.3, g);   // savas kulesi (hevdah): ortunun ustune (sirt y=2.64) oturur
    [-1, 1].forEach(sx => [-1, 1].forEach(sz => part(GE.box, WOOD, .05, .3, .05, sx*.42, 3.17, -.3 + sz*.42, g))); }   // kose direkleri
  else { part(GE.box, TC[team][0], 1.35, .5, 1.4, 0, 2.7, -.2, g);
    part(GE.box, WOOD, .9, .5, .9, 0, 3.05, -.3, g); }
  const legs = [[-.4,.7],[.4,.7],[-.4,-.7],[.4,-.7]].map(([x,z]) => { if (!GB.eleg) return limb(g, x, 1.4, z, 1.4, .36, c);
    const p = new THREE.Group(); p.position.set(x, 1.4, z); g.add(p); part(GB.eleg, c, 1, 1, 1, 0, 0, 0, p); return p; });   // sutun bacak, tirnaklar
  return {g, legs};
}
// rig: bir birligin modelini kurar ve hareketli parcalarini (pivot) isaretler
// gemiler: govde, kurekler, direkler, yelkenler; hepsi tek sablonda birlesir
function shipRig(b, style, team, fac, big){
  const [tc, tc2] = TC[team], wood = style === 'line' ? 0x2a2420 : 0x6b4a2b, dk = 0x3a2a1a, sail = 0xefe8d6;
  const L = style === 'line' ? 5.6 : style === 'galleon' || style === 'galleass' ? 5 : style === 'fire' ? 3.2 : 4.2;
  const W = style === 'line' ? 1.6 : style === 'galleon' || style === 'galleass' ? 1.4 : 1.0, Hh = style === 'line' ? 1.5 : style === 'galleon' ? 1.2 : .6;
  // govde: kesitlerden orulmus tek parca; su alti, boya bantlari ve tahta kaplama kose renkleriyle
  const deckY = Hh - .22, keelY = -.85, depth = deckY - keelY, HL = L*1.22, waterN = (-.35 - deckY)/depth;
  part(hullFor(style, team, deckY, depth, waterN), 0xffffff, W/2, depth, HL, 0, deckY, 0, b);
  part(GE.box, 0x1e1712, .06, .25, HL*.7, 0, keelY + .05, 0, b);                // omurga
  const big3 = style === 'line' || style === 'galleon';
  const mast = (z, h, sails, lat) => {
    part(GE.cyl, dk, .07, h, .07, 0, Hh - .2 + h/2, z, b);
    if (lat){ const sl = part(GE.lsail, big3 ? sail : tc, L*(big3 ? .3 : .55), h*(big3 ? .62 : .78), .28, .06, Hh + h*(big3 ? .5 : .46), z - (big3 ? L*.1 : L*.06), b); sl.rotation.y = -Math.PI/2; return; }
    // alt yelken guverteden yuksekte baslar: dumendeki gozun onu acik kalir
    const y0 = Hh + (big3 ? 1.75 : .35), span = Hh - .2 + h - y0 - .15, hs = span/sails*.92;
    for (let i = 0; i < sails; i++){ const w = W*(1.2 - i*.2), y = y0 + i*span/sails + hs/2;
      part(GE.sail, sail, w, hs, .3, 0, y, z + .06, b); if (i === 0) part(GE.box, tc, w*.9, .08, .06, 0, y - hs/2 + .06, z + .09, b);
      part(GE.box, dk, w*1.1, .05, .05, 0, y + hs/2, z, b); }
  };
  if (style === 'trireme' || style === 'galley' || style === 'galleass'){
    const rows = style === 'trireme' ? 3 : 1, n = style === 'galleass' ? 7 : 6;
    for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) [-1, 1].forEach(sd => {
      const o = part(GE.box, 0x8a6a40, .9, .04, .05, sd*(W/2 + .35), .05 + r*.12, -L*.35 + i*(L*.7/(n-1)), b); o.rotation.z = sd*.35; });
    if (style === 'trireme'){ const ram = part(GE.cone, 0xb88a3a, .12, .6, .12, 0, -.05, L/2 + L*.3, b); ram.rotation.x = Math.PI/2;
      [-1,1].forEach(sd => part(GE.box, 0xf2ecd8, .02, .1, .14, sd*W*.37, .1, L/2 + .1, b)); mast(.2, 2.2, 1, false);
      const st = part(GE.box, wood, .3, .9, .3, 0, .6, -L/2 - .1, b); st.rotation.x = -.5; }
    else { mast(.4, 2.6, 1, true); part(GE.box, tc2, W*.9, .55, .9, 0, Hh + .05, -L/2 + .5, b);
      if (style === 'galleass'){ part(GE.box, wood, W*1.1, .6, 1, 0, Hh + .05, L/2 - .6, b); for (let i = 0; i < 3; i++) [-1,1].forEach(sd => part(GE.box, 0x1a1a1a, .05, .12, .14, sd*(W/2 + .01), .2, -1 + i, b)); mast(-1.2, 2.2, 1, true); }
      else { const g = part(GE.cyl, 0x333333, .07, .6, .07, 0, Hh - .1, L/2 + .1, b); g.rotation.x = Math.PI/2; } }
  } else if (style === 'fire'){
    mast(0, 1.6, 1, false); for (let i = 0; i < 5; i++) part(GE.cone, i % 2 ? 0xff9a2a : 0xffd04a, .25, .9, .25, (i % 3 - 1)*.3, Hh + .2, -1.2 + i*.6, b);
  } else {
    part(GE.box, wood, W*.8, .55, 1.1, 0, Hh + .12, -L/2 + .45, b); part(GE.box, tc, W*.82, .08, 1.12, 0, Hh + .4, -L/2 + .45, b); part(GE.box, wood, W*.6, .35, .8, 0, Hh + .02, L/2 - .3, b);
    const decks = style === 'line' ? 2 : 1;
    for (let d = 0; d < decks; d++) for (let i = 0; i < 7; i++) [-1,1].forEach(sd => part(GE.box, 0x111111, .05, .1, .14, sd*(W/2*(d ? .955 : .99) + .005), .11 + d*.42, -L*.4 + i*L*.13, b));   // top lumbozlari
    mast(-L*.28, 3.6, 1, true); mast(0, 4.6, 3, false); mast(L*.3, 4.0, 2, false);
    const bs = part(GE.cyl, dk, .05, 1.8, .05, 0, Hh + .2, L/2 + .9, b); bs.rotation.x = 1.2;
  }
  // tayfa: guvertede birkac denizci (sabit, tek cizimde)
  const crew = (x, z) => { part(GE.torso, tc, .22, .3, .15, x, Hh - .02, z, b); part(GE.head, SKIN, .07, .085, .075, x, Hh + .2, z, b); part(GE.thigh, DARK, .1, .3, .1, x, Hh - .3, z, b); };
  if (style !== 'fire') [[-W*.3, L*.22], [W*.28, -L*.05], [-W*.25, -L*.18], [W*.3, L*.3]].forEach(([x, z]) => crew(x, z));
  // dumen: kalyon ve hat gemisinde dumen carki, kadirgada yeke (dumen kolu)
  let helm, helmY, helmZ, axis;
  if (style === 'line' || style === 'galleon' || style === 'galleass'){
    helmY = style === 'galleass' ? Hh + .05 : Hh + .6; helmZ = -L/2 + (style === 'galleass' ? .9 : .7);
    part(GE.box, WOOD, .12, .5, .12, 0, helmY + .25, helmZ - .05, b);
    helm = new THREE.Group(); helm.position.set(0, helmY + .62, helmZ); b.add(helm);
    const rim = part(GE.cyl, 0x6b4a2b, .34, .05, .34, 0, 0, 0, helm); rim.rotation.x = Math.PI/2;
    part(GE.cyl, 0x8a6a40, .27, .06, .27, 0, 0, .002, helm).rotation.x = Math.PI/2;
    for (let i = 0; i < 4; i++){ const sp = part(GE.box, 0x5a3e22, .04, .86, .04, 0, 0, .03, helm); sp.rotation.z = i*Math.PI/4; }
    part(GE.box, tc, .22, .36, .15, W*.3, helmY + .2, helmZ - .1, b); part(GE.sph, SKIN, .08, .09, .08, W*.3, helmY + .46, helmZ - .1, b);   // dumen basindaki subay
    axis = 'z';
  } else {
    helmY = style === 'trireme' ? .6 : Hh + .33; helmZ = -L/2 + .9;
    helm = new THREE.Group(); helm.position.set(W*.32, helmY + .3, helmZ); b.add(helm);
    part(GE.box, 0x6b4a2b, .07, .07, .9, 0, 0, .4, helm); part(GE.cyl, 0x5a3e22, .05, 1.6, .05, .12, -.75, -.1, helm).rotation.x = .5;
    axis = 'y';
  }
  // halatlar: direk tepesinden pruva ve kica uzanan ince cizgiler
  if (style === 'line' || style === 'galleon'){ const mh = Hh + 3.6, ln = (z0, y0, z1, y1) => { const dz = z1 - z0, dy = y1 - y0, l = Math.hypot(dz, dy), r = part(GE.box, 0x2a2018, .02, .02, l, 0, (y0 + y1)/2, (z0 + z1)/2, b); r.rotation.x = -Math.atan2(dy, dz); };
    ln(0, mh, L/2 + 1.4, Hh + .6); ln(0, mh, -L/2 + .2, Hh + .9); ln(-L*.3, Hh + 3, -L/2, Hh + .8); [-1,1].forEach(sd => { const r = part(GE.box, 0x2a2018, .02, 2.6, .02, sd*W*.45, Hh + 1.5, .2, b); r.rotation.z = sd*.18; }); }
  const top = big3 ? Hh + 4.4 : style === 'galleass' ? Hh + 3.6 : Hh + 2.2;
  return {fl:banner(b, fac, 0, top - (big ? 1 : .6), -.1, big ? 1.6 : 1, big ? 1.4 : .9), helm, helmY, helmZ, axis, L};
}
const HULLS = new Map();
function hullFor(style, team, deckY, depth, waterN){
  const key = style + '|' + TC[team][0] + '|' + deckY.toFixed(2); let g = HULLS.get(key); if (g) return g;
  const tc = TC[team][0], line = style === 'line', gal = style === 'galleon' || style === 'galleass', oared = style === 'trireme' || style === 'galley' || style === 'fire';
  const o = line ? {bowStart:.26, bowSharp:.7, stern:.78, sheer:.04, sternRise:.3, bowRise:.1, tumble:.14}
    : gal ? {bowStart:.24, bowSharp:.75, stern:.72, sheer:.06, sternRise:.5, bowRise:.18, tumble:.12}
    : {bowStart:.3, bowSharp:1.25, stern:.3, sheer:.1, sternRise:.55, bowRise:.08, tumble:.04};
  const base = new THREE.Color(line ? 0x1f1b18 : style === 'trireme' ? 0x4a3020 : 0x6b4a2b), band = new THREE.Color(line ? 0xc9a14a : tc), under = new THREE.Color(line ? 0x8a5232 : 0x2a1e16), deck = new THREE.Color(0x9a7a4e);
  g = hullGeo(o, (c, x, y, z, sh) => {
    if (y > 5){ c.copy(deck).multiplyScalar(.92 + .08*Math.sin(x*60)); return; }
    const yw = deckY + y*depth;                                                   // dunya yuksekligi
    if (y < waterN + .04){ c.copy(under); return; }                              // su alti boyasi (bakir / zift)
    if (line && ((yw > .03 && yw < .19) || (yw > .45 && yw < .61))){ c.copy(band); return; }   // top siralari boyunca sari seritler (Nelson dama)
    if (!line && y > sh - .1){ c.copy(band); return; }                           // ust kenarda renk kusagi
    c.copy(base).multiplyScalar(.9 + .1*((Math.floor(yw*9) & 1) ? 1 : .7));        // tahta kaplama siralari
  });
  HULLS.set(key, g); return g;
}
let RIGHV = 0;
function rig(type, team, flagged, hv){
  RIGHV = hv;
  const b = new THREE.Group(), piv = [], s = UD[type], fac = S.fac[team], look = (window.DATA.FACTIONS[fac] || {}).look || 'nasal';
  let hm = null, hl = null, scale = s.scale || 1, an = 'none', rest = 0, mounted = false, shadow = s.mount ? .9 : .42;
  const t = type, hcol = HORSE[hv % HORSE.length];
  if (s.ship){
    const sr = shipRig(b, s.shipStyle, team, fac, !!s.cmd);
    if (s.cmd) scale = 1.15;
    return {b, piv:[{obj:sr.fl, kind:'flag'}, {obj:sr.helm, kind:'helm'}], scale, an:'none', rest:0, shadow:0, ship:true, helm:{y:sr.helmY, z:sr.helmZ, axis:sr.axis, L:sr.L}};
  }
  if (t === 'kazik'){
    for (let i = -1; i <= 1; i++){ const p = part(GE.cyl, 0x8a6a40, .05, 1.5, .05, i*.3, .55, 0, b); p.rotation.x = team ? -.8 : .8; }
    part(GE.box, 0x6b5030, .9, .08, .08, 0, .25, 0, b); shadow = .5;
  } else if (t === 'tabur'){
    part(GE.box, WOOD, 1.8, .7, .9, 0, .8, 0, b); part(GE.box, 0x5a3e22, 1.85, .1, .95, 0, 1.2, 0, b);
    [-.6,.6].forEach(x => { [.48,-.48].forEach(z => { const c = part(GE.cyl, 0x4a3420, .42, .1, .42, x, .42, z, b); c.rotation.x = Math.PI/2; }); });
    shadow = 1.1;
  } else if (t === 'sur'){
    part(GE.box, 0xb3aa98, 2.05, 3.2, 1.6, 0, 1.6, 0, b); part(GE.box, 0x9a917f, 2.06, .25, 1.62, 0, 2.2, 0, b);
    [-.65, 0, .65].forEach(x => part(GE.box, 0xb3aa98, .45, .45, 1.6, x, 3.4, 0, b));
    if (flagged){ part(GE.box, 0xa69d8a, 2.4, 5, 2.4, 0, 2.5, -.4, b); piv.push({obj:banner(b, fac, 0, 5, -.4, 2.4, 1.2), kind:'flag'}); }
    shadow = 0;
  } else if (t === 'araba'){
    part(GE.box, WOOD, .95, .45, .75, 0, .62, -.35, b); part(GE.box, TC[team][0], .97, .12, .77, 0, .86, -.35, b);
    [-.56, .56].forEach(x => { const w = new THREE.Group(); w.position.set(x, .45, -.35); b.add(w); const c = part(GE.cyl, 0x5a3e22, .45, .08, .45, 0, 0, 0, w); c.rotation.z = Math.PI/2; part(GE.box, 0x3a2a18, .09, .8, .08, 0, 0, 0, w); piv.push({obj:w, kind:'wh'}); });
    if (fac === 'pers') [-1,1].forEach(sd => part(GE.box, IRON, .9, .04, .06, sd*1.0, .45, -.35, b));
    hl = horse(b, hcol, null); hl.g.position.z = 1.05; hl.g.scale.setScalar(.85);
    hm = human(b, .4, t, team, false, look); hm.h.position.z = -.35; shadow = 1.1; mounted = true;
  } else if (t === 'top'){
    part(GE.box, WOOD, .5, .3, 1.1, 0, .45, -.1, b);
    const bar = part(GE.cyl, 0x8c6a3a, .17, 1.6, .17, 0, .78, .25, b); bar.rotation.x = Math.PI/2 - .18; piv.push({obj:bar, kind:'bar'});
    [-.38, .38].forEach(x => { const c = part(GE.cyl, 0x4a3420, .42, .08, .42, x, .42, -.1, b); c.rotation.z = Math.PI/2; });
    hm = human(b, 0, t, team, false, look); hm.h.position.set(.85, 0, -.6); shadow = 1.1;
  } else if (t === 'fil'){
    hl = elephant(b, team); hm = human(b, GB.ecloth ? 2.68 : 2.95, 'fil', team, true, look); hm.h.position.z = -.3; shadow = 1.6; mounted = true;
  } else if (t === 'kentaur' || (t === 'komutan' && fac === 'kentaur')){
    hl = horse(b, t === 'komutan' ? 0x5a3a22 : hcol, null, true);
    hm = human(b, .8, t === 'komutan' ? 'komutan' : 'kentaur', team, false, look); hm.legs.forEach(l => l.visible = false); hm.h.position.z = .5;
  } else if (s.bearer){
    // sancaktar: flagged 1 = sancak, 2 = milli alem (tug / kartal)
    const std = (window.DATA.FACTIONS[fac] || {}).std;
    if (s.mount){ hl = horse(b, hcol, null); hm = human(b, .8, 'sancak', team, true, look, flagged === 2 ? 'std' : true); hm.h.position.z = -.08; mounted = true; }
    else hm = human(b, 0, 'sancak', team, false, look, flagged === 2 ? 'std' : true);
    if (flagged === 2) stdPole(hm.h, std, 0, .15, .33);
  } else if (t === 'komutan' && fac === 'devler'){
    hm = human(b, 0, 'dev', team, false, look); scale = 2.9; shadow = 1.2;
  } else if (t === 'devbey'){
    BEY = true; hm = human(b, 0, 'dev', team, false, look); BEY = false; scale = s.scale; shadow = 1.3;
  } else if (s.mount){
    const cap = t === 'sovalye' || t === 'komutan' ? TC[team][0] : null;
    hl = horse(b, t === 'komutan' ? 0xf0ece2 : hcol, cap);
    hm = human(b, .8, t, team, true, look); hm.h.position.z = -.08; mounted = true;
  } else hm = human(b, 0, t, team, false, look, flagged && (t === 'piyade' || t === 'mizrak'));
  if (hm){
    an = hm.an; rest = hm.rest; piv.push({obj:hm.arm, kind:'arm'}); if (hm.armL && !mounted) piv.push({obj:hm.armL, kind:'armL'});
    if (!mounted && hm.legs[0].visible){ piv.push({obj:hm.legs[0], kind:'legL'}); piv.push({obj:hm.legs[1], kind:'legR'}); }
    if (hm.flag) piv.push({obj:hm.flag, kind:'flag'});
  }
  if (hl) hl.legs.forEach((l, i) => piv.push({obj:l, kind:'h' + i}));
  return {b, piv, scale, an, rest, shadow: s.scale ? .42*s.scale : shadow};
}

/* ---------- sablonlar ve InstancedMesh ---------- */
const TPL = new Map();
const IDM = new THREE.Matrix4();
function instMesh(geo, material, cap){ const m = new THREE.InstancedMesh(geo, material, cap); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; m.castShadow = m.receiveShadow = true; layer.add(m); return m; }
function template(type, team, flagged, hv){
  const key = type + '|' + team + '|' + (flagged | 0) + '|' + hv;
  let T = TPL.get(key); if (T) return T;
  const r = rig(type, team, flagged, hv), b = r.b; b.updateMatrixWorld(true);
  const pivMap = new Map(r.piv.map(p => [p.obj, p])), buckets = new Map([[null, []]]), inv = new THREE.Matrix4();
  r.piv.forEach(p => { if (p.kind !== 'flag') buckets.set(p.obj, []); });
  b.traverse(o => {
    if (!o.isMesh || o.material.map || !shown(o, b)) return;
    let owner = null; for (let a = o; a && a !== b; a = a.parent) if (pivMap.has(a) && pivMap.get(a).kind !== 'flag'){ owner = a; break; }
    const m = new THREE.Matrix4();
    if (owner === o) m.makeScale(o.scale.x, o.scale.y, o.scale.z);
    else if (owner){ inv.copy(owner.matrixWorld).invert(); m.multiplyMatrices(inv, o.matrixWorld); }
    else m.copy(o.matrixWorld);
    buckets.get(owner).push({geo:o.geometry, m, col:o.material.color.getHex()});
  });
  T = {key, type, team, an:r.an, rest:r.rest, scale:r.scale, shadow:r.shadow, ship:!!r.ship, helm:r.helm, units:[], cap:16, parts:[]};
  for (const [obj, items] of buckets){
    if (!items.length) continue;
    const p = obj ? pivMap.get(obj) : null;
    T.parts.push({kind: p ? p.kind : 'static', mesh: instMesh(bake(items, obj ? obj.matrixWorld : null, !r.ship), r.ship || LOWG() ? VMAT : UMAT, T.cap),
      pw: obj ? obj.parent.matrixWorld.clone() : null, pos: obj ? obj.position.clone() : null, rot: obj ? obj.rotation.clone() : null});
  }
  for (const p of r.piv) if (p.kind === 'flag'){
    const o = p.obj;
    T.parts.push({kind:'flag', mesh: instMesh(GE.flag, o.material, T.cap), pw:o.parent.matrixWorld.clone(), pos:o.position.clone(), rot:o.rotation.clone(), scl:o.scale.clone()});
  }
  TPL.set(key, T); return T;
}
function grow(T){
  T.cap *= 2;
  for (const p of T.parts){ const old = p.mesh; p.mesh = instMesh(old.geometry, old.material, T.cap); layer.remove(old); }
}
function attach(u){
  const flagged = u.s.bearer ? (u.std ? 2 : 1) : u.type === 'sur' ? Math.round(u.x/2) % 5 === 0 : u.ctl && !u.s.ship ? false : u.flag || !!u.s.ship;
  const vary = UD[u.type].mount || (window.DATA.FACTIONS[S.fac[u.team]] || {}).hair === 'long';
  const T = template(u.type, u.team, flagged, vary ? (Math.round(u.x*3) & 1) + (S.fac[u.team] === 'viking' ? (Math.round(u.z*2) & 1)*2 : 0) : 0);
  if (T.units.length >= T.cap) grow(T);
  u.T = T; u.ti = T.units.length; T.units.push(u);
  Object.assign(u, {ph:Math.random()*6, pop:0, walk:0, whr:0, hidden:false});
  if (u.type === 'komutan' || u.type === 'devbey') addLabel(u);
}
function detach(u){
  const T = u.T; if (!T) return;
  const last = T.units.pop(); if (last !== u){ T.units[u.ti] = last; last.ti = u.ti; }
  u.T = null; if (u.label){ layer.remove(u.label); u.label.material.map.dispose(); u.label.material.dispose(); u.label = null; }
}
function clearTemplates(){ for (const u of S.units){ u.T = null; if (u.label){ u.label.material.map.dispose(); u.label.material.dispose(); u.label = null; } } for (const T of TPL.values()) for (const p of T.parts){ layer.remove(p.mesh); if (p.kind !== 'flag') p.mesh.geometry.dispose(); } TPL.clear(); }
// komutan ismi: tek sprite
function addLabel(u){
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d');
  const name = cname(u);
  let fs = 30; x.textAlign = 'center'; x.textBaseline = 'middle';
  do { x.font = '700 ' + fs + 'px Inter, system-ui, sans-serif'; } while (x.measureText(name).width > 226 && --fs > 14);
  const w = Math.min(252, x.measureText(name).width + 26);
  x.fillStyle = 'rgba(20,14,8,.78)'; x.beginPath(); x.rect(128 - w/2, 10, w, 44); x.fill();
  x.fillStyle = '#' + TC[u.team][0].toString(16).padStart(6,'0'); x.fillRect(128 - w/2, 50, w, 4);
  x.fillStyle = '#f4ead6'; x.fillText(name, 128, 32);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c), depthTest:false, transparent:true, sizeAttenuation:false}));
  sp.scale.set(.13, .0325, 1); sp.renderOrder = 5; layer.add(sp); u.label = sp;
}

/* ---------- cevre: tek birlesik geometri ---------- */
const FIRES = [], fireMat = new THREE.MeshBasicMaterial({color:0xffa030});
function buildDecor(b){
  decor.traverse(o => { if (o.isMesh && o.geometry && !Object.values(GE).includes(o.geometry)) o.geometry.dispose(); }); decor.clear(); FIRES.length = 0;
  const e = b.env, tmp = new THREE.Group(), N = Q.decor, sk = new THREE.Color(e.sky), snow = !!e.snow, marks = e.marks || [];
  const tint = (hex, f) => { _c.setHex(hex).lerp(sk, f); return _c.getHex(); };
  const leaf = snow ? [0xe8ecef, 0xcfd8dc] : e.trees === 'palm' ? [0x5d8a3a, 0x6e9a42] : e.trees === 'zeytin' ? [0x7d8f55, 0x6f8550] : [0x2f5a2e, 0x386a35, 0x4f7a3a];
  const put = (fn, x, z, s, ry) => { const g = new THREE.Group(); g.position.set(x, H(x, z), z); g.rotation.y = ry == null ? rr(0,6.28) : ry; g.scale.setScalar(s); tmp.add(g); fn(g); return g; };
  const at = (geo, col, sx, sy, sz, x, y, z) => part(geo, col, sx, sy, sz, x, H(x, z) + y, z, tmp);
  const land = (x, z) => H(x, z) > .4;
  const BXv = (b.bounds || 60) + 4, open = (x, z) => !(Math.abs(x) < BXv && Math.abs(z) < 57) && land(x, z);
  const shade = _c.setHex(e.ground || 0x7a8a5a).multiplyScalar(.55).getHex();
  const sh = (g, r) => { const d = part(GE.blob, shade, r, r, 1, 0, .04, 0, g); d.rotation.x = -Math.PI/2; };
  const tree = (x, z, s, i) => {
    const lc = leaf[i % leaf.length], lc2 = _c.setHex(lc).multiplyScalar(.82).getHex(), lc3 = _c.setHex(lc).multiplyScalar(1.12).getHex();
    if (e.trees === 'palm') put(g => { sh(g, 1.4); let y = 0, lean = rr(-.15, .15);
        for (let k = 0; k < 3; k++){ const tr = part(GE.tcone, 0x8a6a40, .2 - k*.03, 1.5, .2 - k*.03, lean*k*1.4, y + .75, 0, g); tr.rotation.z = -lean*(k + 1); y += 1.42; }
        for (let k = 0; k < 7; k++){ const l = part(GE.box, k % 2 ? lc : lc2, .34, .05, 1.9, lean*4, y, 0, g); l.rotation.set(-.55, k*.9, 0); l.translateZ(.85); }
        part(GE.sph, 0x6b4a2a, .12, .12, .12, lean*4, y - .15, .1, g); }, x, z, s);
    else if (e.trees === 'kaya') put(g => { part(GE.ico, i % 2 ? 0x8b8070 : 0x7a7064, rr(.8,1.8), rr(.5,1.1), rr(.8,1.6), 0, .3, 0, g); part(GE.ico, 0x6e655a, rr(.4,.8), rr(.3,.5), rr(.4,.8), rr(.6,1.2), .15, rr(-.5,.5), g);
        if (i % 3 === 0){ sh(g, 1); part(GE.tcone, 0x6a5232, .12, 1.2, .12, 2.5, .6, 0, g); part(GE.ico, lc, .9, .7, .9, 2.5, 1.6, 0, g); part(GE.ico, lc2, .6, .5, .6, 2.9, 1.9, .2, g); } }, x, z, s);
    else if (e.trees === 'zeytin') put(g => { sh(g, 1.5); const t1 = part(GE.tcone, 0x6b5338, .16, 1.2, .16, -.1, .6, 0, g); t1.rotation.z = .25; const t2 = part(GE.tcone, 0x6b5338, .12, 1, .12, .2, 1.3, 0, g); t2.rotation.z = -.35;
        part(GE.ico, lc, 1.1, .65, 1.1, 0, 1.9, 0, g); part(GE.ico, lc2, .8, .5, .8, .6, 2.15, .3, g); part(GE.ico, lc3, .7, .45, .7, -.5, 2.2, -.3, g); }, x, z, s);
    else if (i % 3 === 0) put(g => { sh(g, 1.7); part(GE.tcone, 0x5a4028, .2, 2.1, .2, 0, 1.05, 0, g);
        part(GE.ico, lc, 1.3, 1.1, 1.3, 0, 2.6, 0, g); part(GE.ico, lc2, 1, .9, 1, .7, 2.3, .4, g); part(GE.ico, lc3, .9, .8, .9, -.5, 3.1, -.3, g); part(GE.ico, lc, .8, .7, .8, .2, 3.5, .5, g); }, x, z, s);
    else put(g => { sh(g, 1.4); part(GE.tcone, 0x4a3420, .16, 1.4, .16, 0, .7, 0, g);
        part(GE.cone, lc2, 1.35, 2.2, 1.35, 0, 2.0, 0, g); part(GE.cone, lc, 1.05, 1.9, 1.05, 0, 3.0, 0, g); part(GE.cone, lc3, .7, 1.5, .7, 0, 3.9, 0, g); }, x, z, s);
  };
  // ev: tas temel, kapi, pencereler, baca; col esinde (col: sicak iklim) duz dam ve korkuluk
  const house = (x, z, s, roof) => put(g => {
    const flat = roof === 0xc9a874, wall = snow ? 0xd0c8b8 : flat ? 0xd9c49a : 0xd8cdb6, dk = 0x2a2018;
    part(GE.box, 0x8a8070, 3.15, .35, 2.55, 0, .17, 0, g);                                          // tas temel
    part(GE.box, wall, 3, 2.2, 2.4, 0, 1.25, 0, g);
    part(GE.box, 0x4a3420, .62, 1.15, .1, -.6, .9, 1.21, g); part(GE.box, 0x6a4a2a, .78, .1, .14, -.6, 1.52, 1.22, g);   // kapi ve lento
    [[.55, 1.5, 1.21, .45, .45, .08], [-1.51, 1.5, 0, .08, .45, .45], [1.51, 1.5, .5, .08, .45, .45]].forEach(([a, b2, c, sx, sy, sz]) => { part(GE.box, dk, sx, sy, sz, a, b2, c, g); part(GE.box, 0x6a4a2a, sx + .08, .06, sz + .08, a, b2 - .25, c, g); });   // pencereler
    if (flat){ part(GE.box, 0xc9b48a, 3.1, .12, 2.5, 0, 2.4, 0, g); [[0, 1.2, 3.1, .12],[0, -1.2, 3.1, .12],[1.5, 0, .12, 2.5],[-1.5, 0, .12, 2.5]].forEach(([a, c, sx, sz]) => part(GE.box, wall, sx, .35, sz, a, 2.6, c, g)); }
    else { const rf = part(GE.cone4, roof || 0x8a3b2a, 2.6, 1.5, 2.1, 0, 3.1, 0, g); rf.rotation.y = Math.PI/4; part(GE.box, 0x6a5a4a, .35, 1.1, .35, .8, 3.3, -.4, g); }   // cati ve baca
  }, x, z, s);
  // kale: mazgalli surlar, kule ve burclar, savas alanina bakan kapi, ic kale (donjon), kulelerde sancak
  const castle = (x, z, w, d, hh, col, towers) => put(g => {
    const dk = _c.setHex(col).multiplyScalar(.78).getHex(), gs = z < 0 ? 1 : -1, ow = z < 0 ? 1 : 0, fc = TC[ow][0];
    const crenel = (x0, z0, x1, z1, y) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.floor(L/1.5)); for (let i = 0; i <= n; i++){ const q = i/n; part(GE.box, col, .55, .6, .55, x0 + (x1 - x0)*q, y + .3, z0 + (z1 - z0)*q, g); } };
    [[0, d/2, w, .9],[0, -d/2, w, .9],[w/2, 0, .9, d],[-w/2, 0, .9, d]].forEach(([a, c, sx, sz]) => { part(GE.box, col, sx, hh, sz, a, hh/2, c, g); part(GE.box, dk, sx + .04, .25, sz + .04, a, hh*.35, c, g); });
    crenel(-w/2, d/2, w/2, d/2, hh); crenel(-w/2, -d/2, w/2, -d/2, hh); crenel(w/2, -d/2, w/2, d/2, hh); crenel(-w/2, -d/2, -w/2, d/2, hh);
    // kapi: iki yanda kare burc, kemerli giris, agir ahsap kanat
    const gz = gs*d/2;
    [-1.9, 1.9].forEach(a => { part(GE.box, col, 2, hh*1.25, 2, a, hh*.62, gz, g); crenel(a - .8, gz + gs*.8, a + .8, gz + gs*.8, hh*1.25); part(GE.box, 0x1e1712, .3, .7, .1, a, hh*.9, gz + gs*1.01, g); });
    part(GE.box, 0x1a120c, 1.9, hh*.62, .3, 0, hh*.31, gz + gs*.36, g); part(GE.box, 0x5a3e22, 1.6, hh*.52, .12, 0, hh*.26, gz + gs*.52, g);
    part(GE.box, dk, 2.2, .35, .5, 0, hh*.64, gz + gs*.4, g); for (let k = -2; k <= 2; k++) part(GE.box, 0x2a2018, .05, hh*.5, .05, k*.3, hh*.26, gz + gs*.6, g);
    const flag = (fx, fy, fz) => { part(GE.cyl, 0x4a3420, .05, 2.4, .05, fx, fy + 1.2, fz, g); part(GE.box, fc, .04, .75, 1.2, fx, fy + 2, fz + .62, g); part(GE.box, TC[ow][1], .045, .12, 1.21, fx, fy + 1.7, fz + .62, g); };
    if (towers) [[w/2, d/2],[-w/2, d/2],[w/2, -d/2],[-w/2, -d/2]].forEach(([a, c], i) => {
      part(GE.cyl, col, 1.35, hh*1.45, 1.35, a, hh*.72, c, g); part(GE.cyl, dk, 1.42, .3, 1.42, a, hh*1.45, c, g);
      for (let k = 0; k < 8; k++){ const an = k/8*6.28; part(GE.box, col, .45, .55, .45, a + Math.cos(an)*1.2, hh*1.45 + .4, c + Math.sin(an)*1.2, g); }
      [0, 1.57, 3.14, 4.71].forEach(an => part(GE.box, 0x1e1712, .22, .55, .22, a + Math.cos(an)*1.36, hh*.95, c + Math.sin(an)*1.36, g));   // mazgal pencereleri
      if (i % 2 === 0) flag(a, hh*1.45 + .2, c); });
    // ic kale ve ic yapilar
    const kx = -w*.18, kz = -gs*d*.15, kh = hh*1.9;
    part(GE.box, col, 4.4, kh, 4.4, kx, kh/2, kz, g); part(GE.box, dk, 4.6, .35, 4.6, kx, kh, kz, g); crenel(kx - 2.1, kz - 2.1, kx + 2.1, kz - 2.1, kh); crenel(kx - 2.1, kz + 2.1, kx + 2.1, kz + 2.1, kh);
    [-1, 1].forEach(sd => [kh*.45, kh*.75].forEach(y => part(GE.box, 0x1e1712, .35, .6, .1, kx + sd*1, y, kz + gs*2.21, g)));
    flag(kx, kh + .3, kz);
    [[w*.22, -gs*d*.1],[w*.2, gs*d*.18],[-w*.3, gs*d*.2]].forEach(([a, c]) => { part(GE.box, 0xd2c6ac, 3, 2, 2.4, a, 1, c, g); const rf = part(GE.cone4, 0x8a3b2a, 2.5, 1.2, 2, a, 2.6, c, g); rf.rotation.y = Math.PI/4; part(GE.box, 0x4a3420, .55, 1, .08, a, .5, c + gs*1.21, g); });
  }, x, z, 1, 0);
  const hedge = (x0, z0, x1, z1) => { const n = Math.ceil(Math.hypot(x1-x0, z1-z0)/2.2); for (let i = 0; i <= n; i++){ const x = x0 + (x1-x0)*i/n, z = z0 + (z1-z0)*i/n; at(GE.ico, 0x3f6a2f, 1.3, .9, 1.3, x, .5, z); } };
  const galley = (x, z, ry, col) => put(g => { part(GE.box, 0x6b4a2b, 1, .6, 4.2, 0, .1, 0, g); part(GE.cyl, 0x3a2a1a, .07, 2.4, .07, 0, 1.4, 0, g); part(GE.box, 0xefe8d6, 1.6, 1.3, .05, 0, 1.8, .1, g); part(GE.box, col, 1.62, .15, .06, 0, 1.2, .11, g); }, x, z, 1.4, ry);
  // uzak daglar ve tepeler: derinlik hissi
  for (let i = 0; i < 26; i++){ const a = i/26*Math.PI*2 + rr(-.06,.06), r = rr(300, 380), h = rr(34, 78), w = rr(34, 56), mx = Math.cos(a)*r, mz = Math.sin(a)*r;
    const base = snow ? 0xa8b2b8 : i % 3 === 0 ? 0x6a7464 : i % 3 === 1 ? 0x7a7262 : 0x6e6a5c;
    for (let k = 0; k < 3; k++){ const hh = h*(1 - k*.28), ww = w*(1 - k*.18), ox = (k - 1)*w*.55 + rr(-6, 6), oz = rr(-10, 10);
      const m = part(GE.cone, tint(base, .22 + k*.04), ww, hh, ww*.8, mx + ox*Math.sin(a), hh/2 - 3, mz - ox*Math.cos(a) + oz, tmp); m.rotation.y = rr(0, 3);
      if (hh > 52) part(GE.cone, tint(0xf4f4f2, .15), ww*.3, hh*.28, ww*.24, m.position.x, hh - hh*.14 - 3, m.position.z, tmp); }
    part(GE.ico, tint(snow ? 0xc8d0d4 : 0x6f7a58, .3), w*.9, h*.22, w*.6, mx*.93, 2, mz*.93, tmp); }
  // agaclar, cimen, kayalar
  const nT = Math.round((marks.includes('forest_flanks') ? 120 : 160)*N);
  for (let i = 0; i < nT; i++){ const a = rr(0, 6.28), r = rr(50, 170), x = Math.cos(a)*r, z = Math.sin(a)*r*.9; if (open(x, z)) tree(x, z, rr(.8, 1.7), i); }
  const grass = snow ? 0xdfe5e8 : _c.setHex(e.ground || 0x8a8a5a).multiplyScalar(.75).getHex();
  if (!b.naval) for (let i = 0; i < Math.round(420*N); i++){ const inner = i % 3 === 0, x = inner ? rr(-60, 60) : rr(-120,120), z = inner ? rr(-54, 54) : rr(-110,110); if (!land(x, z)) continue;
    const gc = _c.setHex(grass).multiplyScalar(rr(.85, 1.15)).getHex(), hh = rr(.3, .7);
    for (let k = 0; k < 3; k++){ const m = at(GE.box, gc, .05, hh, .02, x + rr(-.15,.15), hh/2, z + rr(-.15,.15)); m.rotation.set(rr(-.25,.25), k*1.05, rr(-.25,.25)); }
    if (!snow && i % 5 === 0 && (e.trees === 'cam' || e.trees === 'zeytin')) at(GE.ico, [0xc8382a, 0xf0d040, 0xf4f0e8, 0x9a5ac8][i % 4], .09, .09, .09, x + .3, .3, z); }
  for (let i = 0; i < Math.round(40*N); i++){ const a = rr(0,6.28), r = rr(46, 90), x = Math.cos(a)*r, z = Math.sin(a)*r; if (open(x, z)) at(GE.ico, i % 2 ? leaf[0] : 0x7a7064, rr(.5,1), rr(.35,.7), rr(.5,1), x, .25, z); }
  // bulutlar
  for (let i = 0; i < 12; i++){ const a = rr(0,6.28), r = rr(80, 240), x = Math.cos(a)*r, z = Math.sin(a)*r, y = rr(60, 90);
    for (let k = 0; k < 5; k++) part(GE.ico, 0xffffff, rr(6,11), rr(2.2,3.6), rr(5,8), x + (k - 2)*6 + rr(-1,1), y + rr(-1.5,1.5) + (k === 2 ? 2 : 0), z + rr(-3,3), tmp); }
  // tarlalar, saman balyalari (iliman bolgeler)
  if (!b.naval && !snow && (e.trees === 'cam' || e.trees === 'zeytin')){
    for (let i = 0; i < Math.round(12*N); i++){
      const a = rr(0, 6.28), r = rr(62, 130), cx = Math.cos(a)*r, cz = Math.sin(a)*r; if (!open(cx, cz) || H(cx, cz) > 6) continue;
      const ry = rr(0, 3.14), wheat = i % 3 !== 0, c1 = wheat ? 0xc9a64a : 0x6f8f3a, c2 = wheat ? 0xb3903a : 0x5f7f32, rows = 9;
      put(g => { for (let k = 0; k < rows; k++) part(GE.box, k % 2 ? c1 : c2, 18, .18, 1.3, 0, .09, -rows*.65 + k*1.3, g);
        if (i % 2 === 0) for (let f = 0; f < 8; f++) part(GE.box, 0x6b5030, .12, .9, .12, -9 + f*2.6, .45, rows*.68, g);
        if (wheat) for (let h2 = 0; h2 < 3; h2++){ part(GE.cyl, 0xd4b45a, .7, .9, .7, rr(-7,7), .45, rr(-4,4), g); } }, cx, cz, 1, ry);
    }
  }
  // yollar: araziyi takip eden toprak yollar, tekerlek izleri, nehir uzerinde kopru
  if (!b.naval){
    const roadC = snow ? 0xbfb8a8 : e.trees === 'palm' || e.trees === 'kaya' ? 0xc4a978 : 0x9c8458, rut = _c.setHex(roadC).multiplyScalar(.72).getHex();
    const paths = [
      (u) => ({x:-260 + u*520, z:70 + Math.sin(u*9)*7}), (u) => ({x:-260 + u*520, z:-66 + Math.sin(u*7 + 1)*6}),
      (u) => ({x:Math.sin(u*5)*14 + u*30, z:64 + u*220}), (u) => ({x:-Math.sin(u*4)*16 - u*40, z:-56 - u*210}),
      (u) => ({x:74 + Math.sin(u*6)*5, z:-64 + u*130})];
    const P = [], C = [], UV = [], push = (x, y, z, col) => { P.push(x, y, z); _c.setHex(col); C.push(_c.r, _c.g, _c.b); UV.push(x/4.7, z/4.7); };
    const strip = (pts, off, w, col, lift) => { for (let i = 0; i < pts.length - 1; i++){
      const a = pts[i], c2 = pts[i+1], dx = c2.x - a.x, dz = c2.z - a.z, l = Math.hypot(dx, dz) || 1, nx = -dz/l, nz = dx/l;
      const q = [[a, off - w/2],[a, off + w/2],[c2, off - w/2],[c2, off + w/2]].map(([p0, o]) => { const x = p0.x + nx*o, z = p0.z + nz*o; return [x, Math.max(H(x, z), p0.br ? .32 : -9) + lift, z]; });
      [0,1,2, 1,3,2].forEach(k => push(q[k][0], q[k][1], q[k][2], col)); } };
    for (const f of paths){
      const pts = []; for (let u = 0; u <= 1.0001; u += .008){ const p0 = f(u); if (Math.abs(p0.x) < 64 && Math.abs(p0.z) < 57) continue; p0.br = H(p0.x, p0.z) < -.2; pts.push(p0); }
      let seg = []; const flush = () => { if (seg.length > 1){ strip(seg, 0, 3.6, roadC, .06); strip(seg, -.75, .32, rut, .08); strip(seg, .75, .32, rut, .08); } seg = []; };
      for (let i = 0; i < pts.length; i++){ if (i && Math.hypot(pts[i].x - pts[i-1].x, pts[i].z - pts[i-1].z) > 8) flush(); seg.push(pts[i]);
        if (pts[i].br && i % 2 === 0){ at(GE.box, 0x6b4a2b, 3.8, .18, 4.4, pts[i].x, .2, pts[i].z); }
        if (!pts[i].br && i % 11 === 5) at(GE.ico, 0x8a8070, rr(.3,.6), rr(.2,.4), rr(.3,.6), pts[i].x + rr(2.2, 3), .1, pts[i].z + rr(-1,1)); }
      flush();
    }
    if (P.length){ const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.computeVertexNormals(); decor.add(new THREE.Mesh(g, groundMat)); }
  }
  if (e.marsh) for (let i = 0; i < 16; i++){ const x = rr(-90,90), z = rr(-110,-46); if (!land(x, z)) continue; const p = at(GE.blob, 0x4b6f6a, rr(3,8), rr(3,8), 1, x, .05, z); p.rotation.x = -Math.PI/2; for (let k = 0; k < 5; k++) at(GE.cone4, 0x6a7a3a, .08, rr(.8,1.4), .08, x + rr(-3,3), .5, z + rr(-3,3)); }
  // simge yapilar: savasin gercek cografyasi
  for (const mk of marks) switch (mk){
    case 'pelion': for (let i = 0; i < 70; i++){ const x = -120 + rr(-60,60), z = -160 + rr(-50,50); if (land(x, z)) tree(x, z, rr(1.2, 2), i); } break;
    case 'feast': for (let i = 0; i < 3; i++) put(g => { part(GE.box, 0x7a5230, 6, .1, 1.2, 0, .9, 0, g); [-2.6, 2.6].forEach(x => part(GE.box, 0x5a3e22, .15, .9, 1, x, .45, 0, g)); for (let k = 0; k < 5; k++) part(GE.cyl, 0xb06a3a, .15, .35, .15, -2 + k, 1.12, rr(-.3,.3), g); }, 68, -6 + i*6, 1, Math.PI/2); break;
    case 'troy': case 'thebes': put(g => { const R = 18; for (let i = 0; i < 16; i++){ const a = i/16*Math.PI*2; part(GE.box, 0xc2b088, 7.4, 6, 2, Math.cos(a)*R, 3, Math.sin(a)*R, g).rotation.y = -a + Math.PI/2; if (i % 4 === 0) part(GE.cyl, 0xb3a07a, 2, 9, 2, Math.cos(a)*R, 4.5, Math.sin(a)*R, g); }
        for (let i = 0; i < 10; i++){ const hx = rr(-11, 11), hz = rr(-11, 11), hw = rr(2.4, 3.6), hy = rr(2.2, 3.4); part(GE.box, 0xd8cdb6, hw, hy, hw*.8, hx, hy/2, hz, g); part(GE.box, 0xc9b48a, hw + .1, .15, hw*.8 + .1, hx, hy, hz, g); part(GE.box, 0x3a2a1c, .5, .9, .1, hx, .45, hz + hw*.4 + .01, g); } part(GE.box, 0xe0d6c0, 6, 6, 4, 0, 4, -4, g); part(GE.box, 0x9a3b2a, 6.4, .6, 4.4, 0, 7.2, -4, g); }, 0, -78, 1, 0);
      if (mk === 'troy') put(h => { part(GE.box, 0x8a6236, .9, .7, 2.0, 0, 1.6, 0, h); const nk = part(GE.box, 0x8a6236, .45, 1.2, .5, 0, 2.3, .9, h); nk.rotation.x = .4; part(GE.box, 0x8a6236, .4, .45, .9, 0, 2.9, 1.25, h);
        [[-.3,.7],[.3,.7],[-.3,-.7],[.3,-.7]].forEach(([a,c]) => part(GE.box, 0x7a5430, .2, 1.2, .2, a, .7, c, h)); part(GE.box, 0x5a3e22, 1.2, .1, 2.6, 0, .1, 0, h); }, 34, -50, 4, -.6); break;
    case 'ships': for (let i = 0; i < 12; i++) galley(rr(90, 98), -60 + i*10, Math.PI/2 + rr(-.2,.2), TC[0][0]); break;
    case 'olympus': { const m = part(GE.ico, tint(0x7d7462, .2), 90, 120, 80, -60, 20, -330, tmp); part(GE.ico, tint(0xf6f6f4, .15), 36, 40, 32, -60, 118, -330, tmp); for (let i = 0; i < 6; i++) part(GE.ico, 0xffffff, 26, 6, 18, -60 + rr(-40,40), 95 + rr(-5,10), -300 + rr(-20,20), tmp); break; }
    case 'temple': put(g => { part(GE.box, 0xeee8da, 14, .8, 9, 0, .4, 0, g); for (let i = 0; i < 7; i++) [-3.8, 3.8].forEach(z => part(GE.cyl, 0xf4efe4, .35, 5, .35, -6 + i*2, 3.3, z, g)); part(GE.box, 0xeee8da, 14.5, .9, 9.5, 0, 6.2, 0, g); const rf = part(GE.cone4, 0xe4dccb, 10.5, 2.4, 7, 0, 7.8, 0, g); rf.rotation.y = Math.PI/4; rf.scale.set(10.5, 2.4, 7); }, 50, -80, 1, .2); break;
    case 'kadesh': castle(96, -44, 22, 18, 5, 0xc9a874, true); for (let i = 0; i < 20; i++){ const x = rr(80, 130), z = rr(-20, 30); if (land(x, z)) tree(x, z, 1.3, i); } break;
    case 'zagros': for (let i = 0; i < 9; i++){ const x = -180 + i*45 + rr(-10,10), h = rr(50, 85); part(GE.ico, tint(0x8a7a62, .35), rr(40,60), h, rr(30,45), x, h*.25, -250 + rr(-20,20), tmp); part(GE.ico, tint(0xf2f2f0, .3), 16, h*.25, 14, x, h*.95, -250, tmp); } break;
    case 'cannae': castle(84, -70, 14, 12, 3.5, 0xd8cdb6, false); for (let i = 0; i < 6; i++) house(80 + rr(-8, 18), -58 + rr(-8, 8), 1.1); break;
    case 'bridge': put(g => { part(GE.box, 0x7a5a3a, 3.2, .3, 16, 0, 1.1, 0, g); for (let i = -2; i <= 2; i++) [-1.4, 1.4].forEach(x => part(GE.box, 0x5a3e22, .25, 2.5, .25, x, 0, i*3.6, g)); [-1.5, 1.5].forEach(x => part(GE.box, 0x6b4a2b, .1, .5, 16, x, 1.5, 0, g)); }, 8, -70, 1, 0);
      for (let i = 0; i < 8; i++) house(rr(-70, 70), rr(-95, -80), 1.2); break;
    case 'hedges': for (let i = 0; i < 5; i++){ const z = -48 + i*24; hedge(-130, z, -64, z + rr(-6,6)); hedge(64, z + rr(-6,6), 130, z); } hedge(-64, -58, -64, 58); hedge(64, -58, 64, 58); break;
    case 'kurgan': put(g => { part(GE.sph, tint(0x7a7a4a, .15), 9, 3.2, 9, 0, 0, 0, g);                       // kurgan tumsegi
        for (let i = 0; i < 7; i++){ const a = i/7*Math.PI*2, bx = Math.cos(a)*11, bz = Math.sin(a)*11; part(GE.box, 0x8a8478, .6, 1.8, .45, bx, .9, bz, g).rotation.y = -a; part(GE.sph, 0x8a8478, .32, .32, .3, bx, 2, bz, g); }   // balballar
        part(GE.cyl, 0x4a3420, .09, 7, .09, 0, 6, 0, g); part(GE.cone, 0x2a2018, .5, 1.6, .5, 0, 8.5, 0, g); part(GE.sph, 0xd4b21c, .2, .2, .2, 0, 9.5, 0, g); }, 78, -72, 1, 0);   // tug
      for (let i = 0; i < 5; i++) put(g => { part(GE.cyl, 0xefe6d2, 1.8, 1.6, 1.8, 0, .8, 0, g); part(GE.sph, 0xd9cdb2, 1.85, .9, 1.85, 0, 1.6, 0, g); part(GE.box, 0x6a3a22, .7, 1.1, .1, 0, .55, 1.8, g); }, 96 + rr(-10, 10), -50 + rr(-12, 12), 1.4, rr(0, 6.28)); break;   // otaglar
    case 'heorot': put(g => { part(GE.box, 0x6a4a2a, 7, 3.2, 18, 0, 1.6, 0, g); const r1 = part(GE.box, 0x5a3a1e, 5.4, .3, 19, -2.2, 4.2, 0, g); r1.rotation.z = .62; const r2 = part(GE.box, 0x5a3a1e, 5.4, .3, 19, 2.2, 4.2, 0, g); r2.rotation.z = -.62;   // Heorot: uzun bal salonu
        [-9.6, 9.6].forEach(z => { const h1 = part(GE.box, 0xb08840, .3, 2.2, .3, -.9, 6.6, z, g); h1.rotation.z = -.5; const h2 = part(GE.box, 0xb08840, .3, 2.2, .3, .9, 6.6, z, g); h2.rotation.z = .5; });   // catal boynuzlu cati ucu
        part(GE.box, 0x2a1a10, 1.6, 2.2, .1, 0, 1.1, 9.02, g); for (let i = -3; i <= 3; i++) part(GE.box, 0x4a3018, .4, 3.4, .4, 3.6, 1.7, i*2.6, g); }, -70, 18, 1.5, .2);
      FIRES.push({x:-66, z:34, y:H(-66, 34)}); break;
    case 'yggdrasil': { const x = 30, z = -230, hh = 120; part(GE.tcone, 0x5a4630, 10, hh, 10, x, hh/2 - 4, z, tmp);   // dunya agaci
      for (let i = 0; i < 9; i++){ const a = i/9*Math.PI*2, r = i % 2 ? 34 : 46; part(GE.ico, tint(snow ? 0xd8dee2 : 0x3a6a3a, .3), rr(30, 42), rr(18, 26), rr(30, 42), x + Math.cos(a)*r, hh - 6 + rr(-8, 8), z + Math.sin(a)*r*.6, tmp); }
      part(GE.ico, tint(snow ? 0xe8ecef : 0x4a7a40, .3), 50, 30, 50, x, hh + 14, z, tmp);
      for (let i = 0; i < 5; i++){ const a = i/5*Math.PI*2, k = part(GE.tcone, 0x5a4630, 3, 34, 3, x + Math.cos(a)*10, 6, z + Math.sin(a)*10, tmp); k.rotation.set(Math.sin(a)*.9, 0, -Math.cos(a)*.9); } break; }   // kokler
    case 'forest_back': for (let i = 0; i < Math.round(90*N); i++){ const x = rr(-70, 70), z = rr(-100, -58); tree(x, z, rr(1.1, 1.8), i); } break;
    case 'suphan': { const x = -110, z = -210, h = 85; part(GE.cone, tint(0x6e6458, .2), 75, h, 75, x, h/2 - 5, z, tmp); part(GE.cone, tint(0xf6f6f4, .2), 26, h*.32, 26, x, h - h*.16 - 5, z, tmp); break; }
    case 'malazgirt_kale': castle(95, -70, 20, 16, 5, 0xa89a80, true); break;
    case 'galilee': for (let i = 0; i < 12; i++) house(rr(-130, -110), rr(-60, 40), 1.1, 0xc9a874); break;
    case 'forest_flanks': for (let i = 0; i < Math.round(220*N); i++){ const sd = i % 2 ? 1 : -1, x = sd*rr(35, 80), z = rr(-56, 56); tree(x, z, rr(1.1, 1.9), i); } break;
    case 'villages': house(-86, -50, 1.3); house(-82, -56, 1.2); house(86, -52, 1.3); house(90, -46, 1.2); put(g => { part(GE.box, 0xd0c6b0, 3, 4, 6, 0, 2, 0, g); part(GE.box, 0xd0c6b0, 1.8, 8, 1.8, 0, 4, -3.4, g); part(GE.cone4, 0x5a5a6a, 1.4, 2.5, 1.4, 0, 9.2, -3.4, g); }, -88, -62, 1, 0); break;
    case 'nikopol': castle(-40, -62, 26, 18, 6, 0xb3aa98, true); break;
    case 'ankara_kale': castle(-110, -130, 24, 20, 6, 0xb3a68c, true); for (let i = 0; i < 16; i++) house(-110 + rr(-30,30), -110 + rr(-10,20), 1.2); break;
    case 'istanbul_city':
      for (let i = 0; i < 36; i++){ const x = rr(-80,80), z = rr(-100,-18), w = rr(3,7), hh = rr(3,9); if (!land(x, z)) continue; at(GE.box, [0xd8cdb6,0xc9b996,0xb9a98a][i%3], w, hh, w, x, hh/2, z); at(GE.box, 0x9a3b2a, w*1.05, .5, w*1.05, x, hh + .25, z); }
      put(d => { part(GE.box, 0xd9b8a0, 22, 12, 22, 0, 6, 0, d); part(GE.sph, 0xbfb7a6, 10, 7, 10, 0, 12, 0, d); [[11,11],[-11,11],[11,-11],[-11,-11]].forEach(([a,c]) => part(GE.box, 0xcfae96, 4, 10, 4, a, 5, c, d)); part(GE.sph, 0xcfc6b4, 5, 3.5, 5, 0, 10, 12, d); part(GE.sph, 0xcfc6b4, 5, 3.5, 5, 0, 10, -12, d); }, 10, -70, 1, 0);
      for (let i = 0; i < 6; i++) galley(-120 + rr(-20, 0), -40 + i*14, rr(0, 6), TC[1][0]); break;
    case 'danube_town': for (let i = 0; i < 12; i++) house(-108 + rr(-10, 10), -30 + rr(-30, 30), 1.2); put(g => { part(GE.box, 0xe0d6c0, 3, 6, 3, 0, 3, 0, g); part(GE.cone4, 0x3a4a3a, 1.8, 4, 1.8, 0, 8, 0, g); }, -106, -10, 1, 0); break;
    case 'sulby': hedge(-62, -54, -62, 54); hedge(-56, -54, -56, 54); break;
    case 'vienna': castle(-80, 70, 40, 34, 6, 0xc9bba0, true); put(g => { part(GE.box, 0xb9ad94, 6, 14, 12, 0, 7, 0, g); part(GE.box, 0xa89c84, 4, 22, 4, 0, 11, -7, g); part(GE.cone4, 0x6a5a4a, 2.8, 16, 2.8, 0, 30, -7, g); }, -80, 70, 1, 0);
      for (let i = 0; i < 20; i++) house(-80 + rr(-16, 16), 70 + rr(-14, 14), 1.1); for (let i = 0; i < 10; i++) put(g => { part(GE.cyl, i % 3 === 0 ? TC[0][0] : 0xefe6d2, 1.8, 1.8, 1.8, 0, .9, 0, g); part(GE.cone, TC[0][0], 2.1, 1.3, 2.1, 0, 2.45, 0, g); }, rr(-40, 40), rr(48, 64), 1.4); break;
    case 'kahlenberg': for (let i = 0; i < Math.round(110*N); i++){ const x = rr(-110, 110), z = rr(-95, -58); tree(x, z, rr(1.1, 1.8), i); } put(g => { part(GE.box, 0xd0c6b0, 4, 4, 7, 0, 2, 0, g); part(GE.box, 0xd0c6b0, 2, 9, 2, 0, 4.5, -4, g); part(GE.cone4, 0x5a5a6a, 1.5, 3, 1.5, 0, 10.5, -4, g); }, 10, -72, 1.2, 0); break;
    case 'pratzen': put(g => { part(GE.box, 0xe0dcd4, 3, 3.4, 4, 0, 1.7, 0, g); part(GE.cone4, 0x6a6a72, 2.4, 2.2, 3, 0, 4.4, 0, g); part(GE.cyl, 0xe0dcd4, .8, 3, .8, 0, 5, -1.6, g); part(GE.cone, 0x6a6a72, .9, 2, .9, 0, 7.3, -1.6, g); }, 40, -60, 1.2, 0); break;
    case 'hougoumont': put(g => { [[0, 8, 16, .6],[0, -8, 16, .6],[8, 0, .6, 16],[-8, 0, .6, 16]].forEach(([a,c,sx,sz]) => part(GE.box, 0xcfc2a6, sx, 2.6, sz, a, 1.3, c, g)); part(GE.box, 0xd8cdb6, 6, 5, 4, -2, 2.5, -3, g); part(GE.cone4, 0x7a3a2a, 4.6, 2, 3.2, -2, 5.9, -3, g); part(GE.box, 0xd8cdb6, 3, 7, 3, 3, 3.5, 3, g); }, -72, -16, 1, .3);
      for (let i = 0; i < 16; i++) tree(-72 + rr(-14, 14), -34 + rr(-6, 6), 1, i); break;
    case 'lahaye': put(g => { part(GE.box, 0xd8cdb6, 7, 3.4, 4, 0, 1.7, 0, g); const rf = part(GE.cone4, 0x5a5a62, 5.4, 2, 3.4, 0, 4.4, 0, g); rf.rotation.y = Math.PI/4; part(GE.box, 0xcfc2a6, 10, 2, .5, 0, 1, 4, g); }, 8, -62, 1, 0); break;
    case 'xerxes': put(g => { part(GE.box, 0xd4b21c, 3, .3, 3, 0, 0, 0, g); [[-1.3,-1.3],[1.3,-1.3],[-1.3,1.3],[1.3,1.3]].forEach(([a,c]) => part(GE.cyl, 0xd4b21c, .1, 3, .1, a, 1.5, c, g)); part(GE.box, 0x7a2a8c, 3.4, .3, 3.4, 0, 3, 0, g); part(GE.box, 0xd4b21c, .8, 1.2, .8, 0, .8, 0, g); }, 70, -90, 1.6, 0);
      for (let i = 0; i < 10; i++) house(rr(55, 90), rr(-40, 30), 1.1, 0x9a3b2a); break;
    case 'preveze_kale': castle(-40, -112, 22, 16, 5, 0xb3aa98, true); break;
    case 'white_cliffs': for (let z = -120; z < 160; z += 6){ let x = 60; while (x < 150 && H(x, z) < .2) x += 1.5; if (x < 150) part(GE.box, 0xf1efe8, 5, rr(8, 14), 6.5, x + 1, 2, z, tmp); } break;
    case 'tianshan': for (let i = 0; i < 10; i++){ const x = -200 + i*44 + rr(-10,10), h = rr(70, 110); part(GE.ico, tint(0x7a7268, .3), rr(40,60), h, rr(30,45), x, h*.25, -240 + rr(-20,20), tmp); part(GE.ico, tint(0xf6f6f4, .2), 22, h*.35, 18, x, h*.9, -240, tmp); }
      for (let i = 0; i < 6; i++) put(g => { part(GE.cyl, 0xefe6d2, 1.8, 1.6, 1.8, 0, .8, 0, g); part(GE.sph, 0xd9cdb2, 1.85, .9, 1.85, 0, 1.6, 0, g); }, -110 + rr(-12, 12), 60 + rr(-20, 20), 1.4, 0); break;
    case 'monsoon': for (let i = 0; i < 14; i++){ const x = rr(-100, 100), z = rr(-110, -50); if (land(x, z)){ const p = at(GE.blob, 0x5a6a5a, rr(4,9), rr(3,7), 1, x, .05, z); p.rotation.x = -Math.PI/2; } } break;
    case 'red_cliffs': for (let z = -130; z < 120; z += 7){ let x = 40; while (x < 140 && H(x, z) < .2) x += 1.5; if (x < 140){ part(GE.box, 0xa8402a, 6, rr(8, 15), 7.5, x + 1, 2, z, tmp); part(GE.box, 0x8a3020, 6.2, 1.2, 7.6, x + 1, rr(6, 9), z, tmp); } } break;
    case 'panipat_town': for (let i = 0; i < 14; i++) house(-120 + rr(-16, 16), -60 + rr(-14, 14), 1.2, 0xc9a874);
      put(g => { part(GE.box, 0xe0d6c0, 6, 4, 6, 0, 2, 0, g); part(GE.sph, 0xefe8d6, 2.8, 2.6, 2.8, 0, 5, 0, g); [[2.6,2.6],[-2.6,2.6],[2.6,-2.6],[-2.6,-2.6]].forEach(([a,c]) => part(GE.cyl, 0xe0d6c0, .4, 6, .4, a, 3, c, g)); }, -120, -44, 1.3, 0); break;
    case 'pagoda': put(g => { part(GE.box, 0xa89a80, 12, 3, 12, 0, 1.5, 0, g); for (let i = 0; i < 4; i++){ const w = 9 - i*1.8, y = 3 + i*3.2; part(GE.box, 0xefe8da, w*.8, 2.2, w*.8, 0, y + 1.1, 0, g); const rf = part(GE.cone4, 0x3a3e46, w*.85, 1.3, w*.85, 0, y + 2.6, 0, g); rf.rotation.y = Math.PI/4; } }, -60, -100, 1.3, 0);
      for (let i = 0; i < 8; i++) house(-40 + rr(-14, 14), -96 + rr(-8, 8), 1.1, 0x3a3e46); break;
    case 'korea_fort': castle(-58, 0, 18, 14, 4, 0xa89a80, true); put(g => { part(GE.box, 0xb8321f, 6, 2.6, 4, 0, 5.3, 0, g); const rf = part(GE.cone4, 0x2f4a3a, 5, 1.6, 3.6, 0, 7.4, 0, g); rf.rotation.y = Math.PI/4; }, -58, 0, 1.4, 0); break;
    case 'cape': put(g => { part(GE.cyl, 0xf2ecd8, 2, 12, 2, 0, 6, 0, g); part(GE.cyl, 0xb3241f, 2.1, 2, 2.1, 0, 10, 0, g); }, -150, -150, 1, 0); break;
  }
  if (e.river || marks.includes('river')) {}
  // karargahlar: cadirlar, sandiklar, saman (karada)
  if (!b.naval) [0,1].forEach(side => {
    const zz = side ? -66 : 72, f = S.fac[side], ott = ['osmanli','selcuklu','eyyubi','safevi','timur','memluk','mogol','babur','abbasi','lodi','hint'].includes(f);
    for (let i = 0; i < 5; i++){ const x = -16 + i*8, z = zz + (side ? -rr(0,4) : rr(0,4)); if (!land(x, z)) continue; put(g => {
      if (ott){ part(GE.cyl, i === 2 ? TC[side][0] : 0xefe6d2, 1.8, 1.8, 1.8, 0, .9, 0, g); part(GE.cone, TC[side][0], 2.1, 1.3, 2.1, 0, 2.45, 0, g); }
      else { const tn = part(GE.cone4, i === 2 ? TC[side][0] : 0xe9e1cf, 1.9, 2.4, 2.4, 0, 1.2, 0, g); tn.rotation.y = Math.PI/4; }
      part(GE.box, WOOD, .7, .6, .7, 2.6, .3, .8, g); part(GE.cyl, 0xc9a860, .7, .9, .7, -2.6, .45, -.5, g);
    }, x, z, side ? 1.3 : 1.6); }
    [-8, 8].forEach(x => { const z = zz + (side ? 5 : -6); if (!land(x, z)) return;
      put(g => { for (let k = 0; k < 7; k++){ const a = k/7*6.28; part(GE.ico, 0x6a6460, .22, .16, .22, Math.cos(a)*.6, .08, Math.sin(a)*.6, g); } [0, 1.2, 2.2].forEach(r2 => { const l = part(GE.box, 0x4a3020, .9, .12, .12, 0, .12, 0, g); l.rotation.y = r2; });
        [-.4, .4].forEach(x2 => part(GE.box, 0x5a3e22, .8, .2, .3, x2*3, .1, 1.6, g)); }, x, z, 1.3, 0);
      FIRES.push({x, z, y:H(x, z)}); });
  });
  tmp.updateMatrixWorld(true);
  const items = [];
  tmp.traverse(o => { if (o.isMesh && !o.material.map) items.push({geo:o.geometry, m:o.matrixWorld.clone(), col:o.material.color.getHex()}); });
  { const dm = new THREE.Mesh(bake(items), Q === QL[3] ? DMAT : VMAT); dm.castShadow = dm.receiveShadow = true; decor.add(dm); }
  // savas alaninin her yerinde cim, cicek: iklime gore yogunluk ve renk (iki cizim)
  { const dry = e.trees === 'palm' || e.trees === 'kaya', base = new THREE.Color(e.ground || 0x7a8a5a), M = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3(), cc = new THREE.Color();
    const want = Math.round((snow ? 700 : dry ? 5000 : 9000)*N*(IOS ? .55 : 1)), gm = new THREE.InstancedMesh(GE.tuft, GRASSMAT, want); let n = 0;
    const fl = snow ? null : new THREE.InstancedMesh(GE.flower, new THREE.MeshBasicMaterial(), Math.round(700*N)); let nf = 0;
    const FC = [0xf2e8c8, 0xe8c040, 0xc8382a, 0x9a6ac8, 0xf4f0f4];
    for (let tries = 0; n < want && tries < want*3; tries++){
      const inner = tries % 5 !== 0, x = inner ? rr(-58, 58) : rr(-150, 150), z = inner ? rr(-54, 54) : rr(-140, 140), y = H(x, z);
      if (y < -.05) continue;                                                            // su ve islak kiyi disi
      if (Math.abs(x) < 3 && Math.abs(z) < 3) continue;
      const patch = .5 + .5*Math.sin(x*.21 + Math.cos(z*.17)*2)*Math.sin(z*.13 + 1.1); if (Math.random() > .6 + patch*.4) continue;   // obek obek
      const s0 = (dry ? .7 : 1)*(.65 + Math.random()*.7)*(.8 + patch*.5);
      q.setFromAxisAngle(YAX, Math.random()*6.28); M.compose(ps.set(x, y - .02, z), q, sc.set(s0*1.5, s0*(.8 + Math.random()*.5), s0*1.5)); gm.setMatrixAt(n, M);
      if (snow) cc.setHex(0x9a8a62); else if (dry) cc.setHex(0xb8a466).lerp(base, .35).multiplyScalar(.85 + Math.random()*.3);
      else cc.copy(base).multiplyScalar(.95 + Math.random()*.35).lerp(_c.setHex(Math.random() < .2 ? 0xa8a050 : 0x5a8a3a), .25 + Math.random()*.2);
      gm.setColorAt(n++, cc);
      if (fl && nf < fl.count && Math.random() < (dry ? .03 : .07)){ M.compose(ps.set(x + rr(-.3, .3), y + .28*s0, z + rr(-.3, .3)), q, sc.setScalar(.8 + Math.random()*.6)); fl.setMatrixAt(nf, M); fl.setColorAt(nf++, cc.setHex(FC[(Math.random()*FC.length)|0])); }
    }
    gm.count = n; gm.frustumCulled = false; decor.add(gm);
    if (fl){ fl.count = nf; fl.frustumCulled = false; decor.add(fl); }
  }
  if (FIRES.length){ const fl = []; for (const f of FIRES){ fl.push({geo:GE.cone, m:new THREE.Matrix4().compose(new THREE.Vector3(f.x*1, f.y + .55*1.3, f.z), new THREE.Quaternion(), new THREE.Vector3(.45, 1.1, .45)), col:0xff8a20}); fl.push({geo:GE.cone, m:new THREE.Matrix4().compose(new THREE.Vector3(f.x, f.y + .5, f.z), new THREE.Quaternion(), new THREE.Vector3(.3, .7, .3)), col:0xffe070}); }
    decor.add(new THREE.Mesh(bake(fl), new THREE.MeshBasicMaterial({vertexColors:true}))); }
  if (!b.naval) [0,1].forEach(side => { const z = side ? -58 : 58; [-40, 40].forEach(x => { const g = new THREE.Group(); g.position.y = hY(x, z); decor.add(g); banner(g, S.fac[side], x, 0, z, 6, 2.6); }); });
}

/* ---------- efektler ---------- */
const dotTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const gr = x.createRadialGradient(32,32,0,32,32,32); gr.addColorStop(0,'rgba(255,255,255,1)'); gr.addColorStop(.5,'rgba(255,255,255,.6)'); gr.addColorStop(1,'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0,0,64,64); return new THREE.CanvasTexture(c); })();
function PS(n, size, op, add){
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(n*3).fill(-999), col = new Float32Array(n*3);
  geo.setAttribute('position', new THREE.BufferAttribute(pos,3)); geo.setAttribute('color', new THREE.BufferAttribute(col,3));
  const m = new THREE.Points(geo, new THREE.PointsMaterial({size, map:dotTex, vertexColors:true, transparent:true, opacity:op, depthWrite:false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending}));
  m.frustumCulled = false; scene.add(m);
  return {n, pos, col, geo, v:new Float32Array(n*3), life:new Float32Array(n), gr:new Float32Array(n), fl:new Float32Array(n), i:0};
}
const SP = PS(900, .32, 1, true), DU = PS(700, 1.5, .55, false);
const tmpC = new THREE.Color();
function emit(P, x, y, z, n, hex, spd, up, life, gr){
  n = Math.max(1, Math.round(n*Q.part)); tmpC.setHex(hex); const g0 = hY(x, z); y += g0;
  for (let k = 0; k < n; k++){
    const i = P.i = (P.i + 1) % P.n, a = Math.random()*6.283, s = Math.random()*spd;
    P.pos[i*3] = x; P.pos[i*3+1] = y; P.pos[i*3+2] = z;
    P.v[i*3] = Math.cos(a)*s; P.v[i*3+1] = up*rr(.4,1.2); P.v[i*3+2] = Math.sin(a)*s;
    const j = rr(.8, 1.1); P.col[i*3] = tmpC.r*j; P.col[i*3+1] = tmpC.g*j; P.col[i*3+2] = tmpC.b*j;
    P.life[i] = life*rr(.6,1.2); P.gr[i] = gr; P.fl[i] = g0 + .05;
  }
}
function upPS(P, dt){
  for (let i = 0; i < P.n; i++){
    if (P.life[i] <= 0) continue;
    P.life[i] -= dt;
    if (P.life[i] <= 0){ P.pos[i*3+1] = -999; continue; }
    P.v[i*3+1] -= P.gr[i]*dt; const dr = Math.max(0, 1 - dt*1.6);
    P.v[i*3] *= dr; P.v[i*3+2] *= dr;
    P.pos[i*3] += P.v[i*3]*dt; P.pos[i*3+1] += P.v[i*3+1]*dt; P.pos[i*3+2] += P.v[i*3+2]*dt;
    if (P.pos[i*3+1] < P.fl[i]){ P.pos[i*3+1] = P.fl[i]; P.v[i*3+1] *= -.3; }
  }
  P.geo.attributes.position.needsUpdate = true; P.geo.attributes.color.needsUpdate = true;
}
const fireballs = [...Array(6)].map(() => { const m = new THREE.Mesh(GE.sph, new THREE.MeshBasicMaterial({color:0xffa53a, transparent:true, depthWrite:false})); m.visible = false; scene.add(m); return {m, t:0}; });
const tracers = [...Array(14)].map(() => { const m = new THREE.Mesh(GE.box, new THREE.MeshBasicMaterial({color:0xffe08a, transparent:true, depthWrite:false})); m.visible = false; scene.add(m); return {m, t:0}; });
let fbi = 0, tri = 0, shake = 0, routN = 0, routT = 0, hurt = 0, kick = 0, bobT = 0;

/* ---------- ses ----------
   Butun sesler WebAudio ile uretilir (kayit dosyasi yok, internet yok, uygulama boyutu artmaz).
   - Mekan: her ses kameraya gore sag/sol (panner) ve uzaklik (kisilma + bogukluk); acik alan yankisi (uretilmis yanki)
   - Silahlar: kilic carpismasi (metal tinlamasi), kalkana vurus (tahta), et/zirh darbesi, ok (yay teli + vinlama),
     tufek (keskin patlama + vadide yanki), top (derin gumbur), at nali, at kisnemesi
   - Insan sesi: formant sentezi. Ses telleri = testere dalga + nefes gurultusu; girtlak ve agiz = 3 bant filtre
     (a, e, o, u unlulari). Savas narasi, hamle "hah", yaralanma, olum cigligi, kalabalik ugultusu.
   - Butce: saniyede belirli sayida ses (sb, vb); uzaktaki ve duyulmayacak sesler hic uretilmez (telefon icin). */
const MVOL = .75;
let AC = null, NB = null, master = null, comp = null, rvbIn = null, muted = !!SAVE.muted, sb = 0, vb = 0, drumT = 0, drumI = 0;
function impulse(sec, decay){
  const n = Math.floor(AC.sampleRate*sec), b = AC.createBuffer(2, n, AC.sampleRate);
  for (let c = 0; c < 2; c++){ const d = b.getChannelData(c); let lp = 0;
    for (let i = 0; i < n; i++){ const k = i/n; lp += ((Math.random()*2 - 1) - lp)*(.55 - k*.4); d[i] = lp*Math.pow(1 - k, decay)*(i < 90 ? i/90 : 1); } }
  return b;
}
function audioInit(){
  if (AC){ if (AC.state === 'suspended') AC.resume(); return; }
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    comp = AC.createDynamicsCompressor(); comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = .004; comp.release.value = .22; comp.connect(AC.destination);
    master = AC.createGain(); master.gain.value = muted ? 0 : MVOL; master.connect(comp);
    // acik alan yankisi: tum sesler kuru + yanki olarak karisir; uzaktaki ses daha cok yanki tasir
    const cv = AC.createConvolver(); cv.buffer = impulse(1.7, 3.2); rvbIn = AC.createGain(); rvbIn.gain.value = 1; const ro = AC.createGain(); ro.gain.value = .32;
    rvbIn.connect(cv); cv.connect(ro); ro.connect(master);
    NB = AC.createBuffer(1, AC.sampleRate, AC.sampleRate); const d = NB.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random()*2 - 1;
  } catch(e){ AC = null; }
}
// mekan: x,z verilirse kameraya gore yon ve uzaklik; verilmezse arayuz sesi (ortada, tam ses)
const _ear = new THREE.Vector3();
function spot(x, z, vol, wet, y){
  if (!AC || muted) return null;
  let g = vol, pan = 0, cut = 16000, w = wet == null ? .18 : wet;
  if (x != null){
    const cp = cam.position, dx = x - cp.x, dy = (y == null ? hY(x, z) + 1.2 : y) - cp.y, dz = z - cp.z, d = Math.hypot(dx, dy, dz);
    g = vol/(1 + Math.pow(d/11, 1.35)); if (g < .012 || d > 160) return null;
    const m = cam.matrixWorld.elements; pan = Math.max(-.85, Math.min(.85, (dx*m[0] + dy*m[1] + dz*m[2])/Math.max(d, 1)));
    cut = Math.max(700, 17000/(1 + d/18)); w = Math.min(.75, w + d/120);
  }
  const t0 = AC.currentTime, inG = AC.createGain(), fl = AC.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = cut; inG.gain.value = g;
  let tail = fl; inG.connect(fl);
  if (pan && AC.createStereoPanner){ const p = AC.createStereoPanner(); p.pan.value = pan; fl.connect(p); tail = p; }
  tail.connect(master); const wg = AC.createGain(); wg.gain.value = w; tail.connect(wg); wg.connect(rvbIn);
  return {n:inG, t:t0};
}
function nz(o, dur, type, f, vol, q, f2, at, delay){
  const t0 = o.t + (delay || 0), s = AC.createBufferSource(), fl = AC.createBiquadFilter(), g = AC.createGain();
  s.buffer = NB; fl.type = type; fl.frequency.setValueAtTime(f, t0); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t0 + dur); fl.Q.value = q || 1;
  g.gain.setValueAtTime(.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + (at || .003)); g.gain.exponentialRampToValueAtTime(.0005, t0 + dur);
  s.connect(fl); fl.connect(g); g.connect(o.n); s.start(t0, Math.random()*.6); s.stop(t0 + dur + .05);
}
function os(o, type, f0, f1, dur, vol, at, delay){
  const t0 = o.t + (delay || 0), v = AC.createOscillator(), g = AC.createGain(); v.type = type;
  v.frequency.setValueAtTime(f0, t0); if (f1 && f1 !== f0) v.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
  g.gain.setValueAtTime(.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + (at || .004)); g.gain.exponentialRampToValueAtTime(.0005, t0 + dur);
  v.connect(g); g.connect(o.n); v.start(t0); v.stop(t0 + dur + .05);
}
// eski cagrilar icin (arayuz sesleri, bandolar)
function noise(dur, type, f, vol, q){ const o = spot(null, null, 1); if (o) nz(o, dur, type, f, vol, q); }
function tone(f0, f1, dur, type, vol, delay){ const o = spot(null, null, 1, .1); if (o) os(o, type, f0, f1, dur, vol, .02, delay); }

/* insan sesi: formant sentezi. Erkek gogus sesi; bagirirken perde ve birinci formant yukselir */
const VOW = {a:[760, 1150, 2500], o:[560, 880, 2450], e:[560, 1800, 2550], u:[420, 950, 2300], ae:[690, 1650, 2450]};
// ses telleri: gercek girtlak darbesine benzeyen dalga. Harmonikler 1/n^p ile azalir (testere dalgasi 1/n: vizildar).
// Bagirirken egim azalir (p kucuk: daha parlak), normal seste artar. Fazlar kaydirilir: duz, makine gibi bir dalga olmaz.
const GLW = {};
function glottal(p){
  if (GLW[p]) return GLW[p];
  const N = 48, re = new Float32Array(N + 1), im = new Float32Array(N + 1);
  for (let n = 1; n <= N; n++){ const a = 1/Math.pow(n, p), ph = n*.42 + (n % 3)*.3; re[n] = a*Math.cos(ph); im[n] = a*Math.sin(ph); }
  return (GLW[p] = AC.createPeriodicWave(re, im));
}
/* insan sesi: girtlak dalgasi + nefes (aspirasyon), sonra agiz ve girtlak boslugu: 4 formant tepe filtresi
   art arda (dogal unlu zarfi). Perde ve genlik gurultuyle rastgele oynar (jitter, shimmer); her askerin
   ses yolu uzunlugu biraz farkli (tract). Bozucu (distortion) yok: kazoo / robot vizilti olusmaz. */
function voice(x, z, v){
  const o = spot(x, z, v.vol || .5, v.wet == null ? .3 : v.wet, v.y); if (!o) return;
  const t0 = o.t + (v.delay || 0), dur = v.dur, k = v.size || 1, f0 = v.f0/k, f1 = (v.f1 || v.f0*.8)/k, tr = (v.tract || rv(.93, 1.07))/Math.sqrt(k);
  const src = AC.createOscillator(); src.setPeriodicWave(glottal(v.shout ? 1.45 : 1.85));
  src.frequency.setValueAtTime(f0*.8, t0); src.frequency.linearRampToValueAtTime(f0, t0 + Math.min(.07, dur*.2));
  if (v.peak) src.frequency.linearRampToValueAtTime(v.peak/k, t0 + dur*.45);
  src.frequency.exponentialRampToValueAtTime(f1, t0 + dur*.92);
  if (v.fry) src.frequency.exponentialRampToValueAtTime(f1*.55, t0 + dur);         // sonda girtlak cizirtisi (olum)
  // perde: hafif vibrato + yavas rastgele kayma (jitter)
  const lfo = AC.createOscillator(), lg = AC.createGain(); lfo.frequency.value = rv(4.5, 6); lg.gain.value = f0*(v.vib || .006); lfo.connect(lg); lg.connect(src.frequency);
  const jit = AC.createBufferSource(), jf = AC.createBiquadFilter(), jg = AC.createGain(); jit.buffer = NB; jit.loop = true; jf.type = 'lowpass'; jf.frequency.value = 22; jg.gain.value = f0*(v.rough || 1.2);
  jit.connect(jf); jf.connect(jg); jg.connect(src.frequency);
  // genlik titremesi (shimmer)
  const am = AC.createGain(); am.gain.value = 1; const sh = AC.createBufferSource(), sf = AC.createBiquadFilter(), sg = AC.createGain(); sh.buffer = NB; sh.loop = true; sf.type = 'lowpass'; sf.frequency.value = 16; sg.gain.value = 5;
  sh.connect(sf); sf.connect(sg); sg.connect(am.gain); src.connect(am);
  // nefes: unlu boyunca hafif hava sesi, bagirirken daha cok
  const br = AC.createBufferSource(), bf = AC.createBiquadFilter(), bg = AC.createGain(); br.buffer = NB; br.loop = true; bf.type = 'bandpass'; bf.frequency.value = 2200; bf.Q.value = .5; bg.gain.value = v.rasp || .25;
  br.connect(bf); bf.connect(bg);
  const mix = AC.createGain(); am.connect(mix); bg.connect(mix);
  const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3800*tr; lp.Q.value = .5; mix.connect(lp);
  const fa = VOW[v.vow || 'a'], fb = VOW[v.vow2 || v.vow || 'a'], up = v.shout ? [1.1, 1.04, 1.02] : [1, 1, 1];
  let node = lp;
  [[0, 15, 5], [1, 12, 7], [2, 9, 9], [3, 6, 10]].forEach(([i, db, q]) => {
    const f = AC.createBiquadFilter(); f.type = 'peaking'; f.Q.value = q; f.gain.value = db;
    if (i < 3){ f.frequency.setValueAtTime(fa[i]*up[i]*tr, t0); f.frequency.linearRampToValueAtTime(fb[i]*up[i]*tr, t0 + dur*.8); } else f.frequency.value = 3400*tr;
    node.connect(f); node = f; });
  const env = AC.createGain(), at = v.att || .04, L = .16;
  env.gain.setValueAtTime(.0001, t0); env.gain.exponentialRampToValueAtTime(L, t0 + at); env.gain.setValueAtTime(L, t0 + Math.max(at, dur*(v.hold || .55))); env.gain.exponentialRampToValueAtTime(.0003, t0 + dur);
  node.connect(env); env.connect(o.n);
  if (v.h) nz(o, .08, 'bandpass', 1500, .35*v.h, .7, 0, .006, v.delay);       // "h": unludan once nefes
  [src, lfo].forEach(n => { n.start(t0); n.stop(t0 + dur + .05); }); [jit, sh, br].forEach(n => { n.start(t0, Math.random()*.6); n.stop(t0 + dur + .05); });
}
const rv = (a, b) => a + Math.random()*(b - a);
const pick = a => a[Math.random()*a.length | 0];
const vsize = u => u ? (u.type === 'dev' || u.type === 'devbey' || (u.type === 'komutan' && S.fac[u.team] === 'devler') ? 1.9 : u.type === 'kentaur' ? 1.15 : 1) : 1;
function canVoice(){ if (vb < 1) return false; vb--; return true; }
const snd = {
  // kilic: metal tinlamasi (uyumsuz kismi sesler hizla soner) + vurus ani; tahta kalkan: tok vurus
  clash(x, z, wood){ if (sb < 1) return; sb--; const o = spot(x, z, .8, .2); if (!o) return;
    if (wood){ nz(o, .14, 'lowpass', 1000, 1.3, 1); os(o, 'sine', rv(150, 200), 90, .11, .8); nz(o, .06, 'bandpass', 2400, .35, 3); return; }
    const f = rv(1100, 2100); [[1, .42, .26], [1.47, .3, .2], [2.09, .26, .16], [2.76, .22, .12], [3.85, .14, .09], [5.4, .1, .06]].forEach(([m, g, d]) => { const ff = f*m*rv(.97, 1.03); os(o, 'sine', ff, ff*rv(.985, .995), d*rv(.7, 1.4), g, .0015); });
    nz(o, .05, 'highpass', 3500, 1, .8); nz(o, .09, 'bandpass', rv(4200, 6000), .35, 2); nz(o, .22, 'bandpass', rv(2600, 3600), .1, 5, rv(1800, 2400)); os(o, 'triangle', 150, 80, .05, .3); },
  // ete / zirha darbe
  hit(x, z, armor){ if (sb < 1) return; sb--; const o = spot(x, z, .4, .12); if (!o) return;
    nz(o, .09, 'lowpass', armor ? 1600 : 520, .8, 1); os(o, 'sine', armor ? 210 : 110, 55, .08, .5); if (armor) nz(o, .05, 'bandpass', 3600, .2, 4); },
  // ok: yay teli + havada vinlama
  bow(x, z){ if (sb < 1) return; sb--; const o = spot(x, z, 1, .15); if (!o) return;
    os(o, 'triangle', rv(150, 190), 120, .11, .35); nz(o, .03, 'bandpass', 900, .3, 2); nz(o, .4, 'bandpass', 1100, .22, 3, 3200, .08); },
  arrowHit(x, z, armor){ if (sb < 1) return; sb--; const o = spot(x, z, .6, .1); if (!o) return; nz(o, .05, 'bandpass', armor ? 3000 : 1500, .6, 2); os(o, 'sine', 300, 120, .04, .2); },
  // tufek: keskin patlama, govde, vadide yanki
  gun(x, z){ const o = spot(x, z, .85, .45); if (!o) return; nz(o, .02, 'highpass', 2200, 1, .7); nz(o, .32, 'lowpass', 1400, .8, .8); os(o, 'sine', 140, 45, .18, .6); nz(o, .6, 'lowpass', 500, .2, 1, 0, .05, .09); },
  // top atisi: derin gumbur, uzun yanki
  fire(x, z){ const o = spot(x, z, 1.1, .55); if (!o) return; os(o, 'sine', 62, 28, .9, 1, .005); nz(o, 1.3, 'lowpass', 280, 1, .8); nz(o, .08, 'highpass', 1500, .8, .7); nz(o, 1.6, 'lowpass', 160, .45, .8, 0, .1, .15); },
  // patlama / gulle carpmasi
  boom(x, z){ const o = spot(x, z, 1.2, .5); if (!o) return; os(o, 'sine', 70, 24, 1.1, 1, .005); nz(o, 1.5, 'lowpass', 340, 1, .8); nz(o, .5, 'highpass', 2500, .25, .7, 0, .02, .06);
    for (let i = 0; i < 4; i++) nz(o, .05, 'bandpass', rv(1500, 4000), .15, 3, 0, .003, .15 + i*rv(.05, .15)); },
  splash(x, z){ const o = spot(x, z, .8, .3, 0); if (!o) return; nz(o, .9, 'lowpass', 1800, .8, .7, 300, .01); nz(o, .3, 'highpass', 3000, .3, .7); },
  thud(x, z){ if (sb < 1) return; sb--; const o = spot(x, z, .5, .12); if (!o) return; nz(o, .2, 'lowpass', 260, .7); os(o, 'sine', 90, 45, .15, .45); },
  hoof(x, z, v){ const o = spot(x, z, v || .35, .08, hY(x, z)); if (!o) return; nz(o, .05, 'lowpass', 700, .9, 1); os(o, 'sine', rv(160, 210), 90, .04, .35); },
  neigh(x, z){ const o = spot(x, z, .9, .25); if (!o) return; const f = rv(620, 760), d = .9;
    const v = AC.createOscillator(), l = AC.createOscillator(), lg = AC.createGain(), bp = AC.createBiquadFilter(), g = AC.createGain(), t0 = o.t;
    v.type = 'sawtooth'; v.frequency.setValueAtTime(f, t0); v.frequency.linearRampToValueAtTime(f*1.35, t0 + .25); v.frequency.exponentialRampToValueAtTime(f*.55, t0 + d);
    l.frequency.value = rv(9, 13); lg.gain.value = f*.06; l.connect(lg); lg.connect(v.frequency); bp.type = 'bandpass'; bp.frequency.value = 1300; bp.Q.value = 2;
    g.gain.setValueAtTime(.0001, t0); g.gain.exponentialRampToValueAtTime(.45, t0 + .05); g.gain.exponentialRampToValueAtTime(.0005, t0 + d);
    v.connect(bp); bp.connect(g); g.connect(o.n); v.start(t0); l.start(t0); v.stop(t0 + d + .05); l.stop(t0 + d + .05); nz(o, d*.8, 'bandpass', 1800, .35, 1.5, 900, .03); },
  // insan sesleri
  grunt(u){ if (!u || !canVoice()) return; voice(u.x, u.z, {f0:rv(150, 185), f1:rv(115, 135), dur:rv(.14, .22), vow:pick(['a', 'ae', 'o']), vol:.8, h:1.2, shout:1, size:vsize(u), rasp:.28, hold:.25}); },
  pain(u){ if (!u || !canVoice()) return; voice(u.x, u.z, {f0:rv(250, 310), peak:rv(290, 350), f1:rv(170, 200), dur:rv(.3, .45), vow:'a', vow2:pick(['e', 'ae']), vol:.75, shout:1, size:vsize(u), rasp:.3, rough:1.8}); },
  death(u){ if (!u || !canVoice()) return; voice(u.x, u.z, {f0:rv(270, 330), peak:rv(310, 370), f1:rv(130, 160), dur:rv(.7, 1.0), vow:'a', vow2:pick(['o', 'u']), vol:.85, shout:1, size:vsize(u), rasp:.34, rough:2, hold:.3, fry:1}); },
  yell(u, d){ if (!u || !canVoice()) return; voice(u.x, u.z, {f0:rv(185, 225), peak:rv(225, 275), f1:rv(160, 190), dur:d || rv(.9, 1.4), vow:'a', vow2:pick(['o', 'a', 'ae']), vol:.75, shout:1, size:vsize(u), rasp:.22, att:.09, hold:.65, delay:rv(0, .4)}); },
  // takim narasi: kameraya yakin askerlerden bir koro (her biri kendi yerinden duyulur)
  cry(team, n){ if (!AC || muted) return; const cp = cam.position, list = S.units.filter(u => u.team === team && u.alive && !u.s.fixed && !u.s.ship && !u.rout);
    list.sort((a, b) => Math.hypot(a.x - cp.x, a.z - cp.z) - Math.hypot(b.x - cp.x, b.z - cp.z));
    const use = list.slice(0, n || 10); vb += use.length; use.forEach(u => snd.yell(u, rv(1.1, 1.7))); },
  drum(big){ tone(big ? 70 : 95, big ? 40 : 60, big ? .45 : .25, 'sine', big ? .7 : .45); noise(.12, 'lowpass', 400, big ? .4 : .25); },
  zurna(){ if (!AC || muted) return; [523,587,523,466,523].forEach((f,i) => tone(f, f*1.01, .22, 'square', .05, i*.2)); },
  trumpet(){ if (!AC || muted) return; const o = spot(null, null, 1, .35); [[196,0],[262,.55]].forEach(([f,dl]) => { const t0 = AC.currentTime + dl, v = AC.createOscillator(), fl = AC.createBiquadFilter(), g = AC.createGain();
    v.type = 'sawtooth'; v.frequency.value = f; fl.type = 'lowpass'; fl.frequency.value = 900; g.gain.setValueAtTime(.0001, t0); g.gain.exponentialRampToValueAtTime(.25, t0 + .12); g.gain.setValueAtTime(.25, t0 + .45); g.gain.exponentialRampToValueAtTime(.001, t0 + (dl ? 1.4 : .6));
    v.connect(fl); fl.connect(g); g.connect(o.n); v.start(t0); v.stop(t0 + 1.5); }); },
  win(){ [392,494,587,784].forEach((f,i) => tone(f, f, .5, 'triangle', .18, i*.14)); },
  lose(){ [330,277,220].forEach((f,i) => tone(f, f*.97, .6, 'triangle', .16, i*.22)); }
};
/* ortam: surekli gurultu dongusu YOK (hisirti yapiyordu). Bunun yerine olaylar:
   - uzaktaki dovuslerden ara sira bogulmus bagiris ve kilic sesi (konumlu, uzakliga gore bogulur ve yankilanir)
   - yakindaki kosan atlardan nal sesleri
   - denizde birkac saniyede bir yumusak dalga, ara sira ahsap gicirtisi */
const AMB = {t:0, hoofT:0, seaT:0, farT:0};
function ambient(dt, fighting){
  if (!AC || muted) return;
  AMB.t += dt;
  const cp = cam.position; let melee = 0, gallop = 0, gx = 0, gz = 0; const far = [];
  for (const u of S.units){ if (!u.alive || u.s.fixed || u.hidden) continue; const d = Math.hypot(u.x - cp.x, u.z - cp.z); if (d > 110) continue;
    const busy = u.at > 0 || (u.tgt && u.tgt.alive && Math.hypot(u.tgt.x - u.x, u.tgt.z - u.z) < 3);
    if (busy){ melee += 1/(1 + Math.pow(d/18, 1.4)); if (d > 14 && !u.s.ship && far.length < 40) far.push(u); }
    if (u.s.mount && (u.mv || 0) > 2.5 && d < 40){ gallop += 1/(1 + Math.pow(d/18, 1.4)); if (Math.random() < .3){ gx = u.x; gz = u.z; } } }
  // uzaktan gelen savas: dovus yogunluguna gore saniyede birkac olay
  AMB.farT -= dt;
  if (fighting && far.length && AMB.farT <= 0){ AMB.farT = rv(.12, .35)/Math.min(3, .4 + far.length*.08); const u = pick(far), r = Math.random();
    if (r < .55){ sb++; snd.clash(u.x, u.z, Math.random() < .35); } else if (r < .8) snd.grunt(u); else snd.yell(u, rv(.5, .9)); }
  // dortnal
  AMB.hoofT -= dt; if (gallop > .15 && AMB.hoofT <= 0){ AMB.hoofT = .09/Math.min(3, .5 + gallop); snd.hoof(gx + rv(-2, 2), gz + rv(-2, 2), .3 + Math.min(.4, gallop*.1)); }
  // deniz: dalga kabarip cekilir; surekli hisirti degil
  if (NAVAL){ AMB.seaT -= dt; if (AMB.seaT <= 0){ AMB.seaT = rv(2.4, 4.5); const o = spot(null, null, 1, .45); if (o) nz(o, rv(2.4, 3.4), 'lowpass', rv(420, 650), .045, .7, rv(200, 280), rv(.8, 1.2)); }
    if (Math.random() < dt*.2){ const o = spot(null, null, 1, .4); if (o){ os(o, 'triangle', rv(110, 160), rv(80, 100), rv(.4, .7), .03, .2); } } }
}

/* ---------- milli savas muzikleri ----------
   Her taraf kendi bandosunu calar: Osmanli mehter (davul, zil, zurna - Hicaz makaminda ozgun ezgi),
   Vikingler savas borusu, Ingilizler fifre ve trampet, Fransizlar hucum trampeti, antik ordular borazan...
   Ses, kameranin o tarafin bandosuna (mehter) ya da komutanina uzakligina gore artar: yaklastikca duyulur.
   Telefon hoparloru 150 Hz altini zor verdigi icin davullar tok ama orta frekanslarla vurur. */
const MUS = {
  mehter:   {st:.21, drum:'D..TD.T.D..TD.TT', cym:'....x.......x..x', mel:[7,null,8,7,5,null,4,5,7,8,10,8,7,5,4,null, 12,10,8,7,8,7,5,4,5,4,1,0,1,4,0,null], base:293.66, inst:'zurna'},
  turkic:   {st:.24, drum:'D...T.D.D...T.T.', cym:'', mel:[0,3,5,7,5,3,0,null,7,10,12,10,7,5,3,null], base:220, inst:'kopuz'},
  viking:   {st:.34, drum:'D...D...D...D.D.', cym:'', horn:[0,8], base:98, inst:'horn'},
  fife:     {st:.17, drum:'D.r.T.rrD.r.TrTr', cym:'', mel:[7,9,11,12,14,12,11,9,7,null,11,null,9,7,5,4, 4,5,7,9,11,9,7,5,4,2,0,2,4,null,0,null], base:392, inst:'fife'},
  drum_fr:  {st:.15, drum:'D.rrT.rrD.rrTrrr', cym:'', bugle:[0,4,7,12], base:392, inst:'bugle'},
  horn_ancient:{st:.3, drum:'D..T..D.D..T..T.', cym:'', horn:[0,7], base:147, inst:'salpinx'},
  horn_east:{st:.28, drum:'D.T.D.T.D..TD.T.', cym:'..x.......x.....', mel:[0,null,3,null,7,5,3,null,0,2,3,5,3,2,0,null], base:262, inst:'harp'},
  horn_euro:{st:.3, drum:'D...T...D.T.T...', cym:'', horn:[0,7], base:131, inst:'horn'},
  lyre:     {st:.26, drum:'D.......T.......', cym:'', mel:[0,4,7,12,7,4,0,null,2,5,9,14,9,5,2,null], base:294, inst:'harp'},
  taiko:    {st:.22, drum:'D..D.TD.D..DT.TD', cym:'', mel:[0,1,5,null,7,8,7,5,1,0,null,null,5,7,8,12], base:330, inst:'flute'},
  gong:     {st:.26, drum:'D.T.D.TTD.T.DTT.', cym:'', gong:1, mel:[0,2,4,7,9,7,4,2,0,null,4,7,9,12,9,7], base:294, inst:'erhu'},
  giant:    {st:.42, drum:'D...D..TD...D...', cym:'', horn:[0], base:65, inst:'horn'}
};
const band = [{step:0, next:0, g:null}, {step:0, next:0, g:null}];
function bandGain(i){ if (!band[i].g){ const g = band[i].g = AC.createGain(); g.gain.value = 0; const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200;
  g.connect(lp); lp.connect(master); const w = AC.createGain(); w.gain.value = .45; lp.connect(w); w.connect(rvbIn); } return band[i].g; }
function vtone(dest, f, t0, dur, type, vol, opt){
  const o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.setValueAtTime(f, t0);
  if (opt && opt.glide) o.frequency.exponentialRampToValueAtTime(opt.glide, t0 + dur);
  let out = g;
  if (opt && opt.vib){ const l = AC.createOscillator(), lg = AC.createGain(); l.frequency.value = opt.vib; lg.gain.value = f*.012; l.connect(lg); lg.connect(o.frequency); l.start(t0); l.stop(t0 + dur + .05); }
  if (opt && opt.lp){ const fl = AC.createBiquadFilter(); fl.type = opt.bp ? 'bandpass' : 'lowpass'; fl.frequency.value = opt.lp; fl.Q.value = opt.q || 1; o.connect(fl); fl.connect(g); } else o.connect(g);
  const a = opt && opt.att || .01;
  g.gain.setValueAtTime(.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + a); g.gain.setValueAtTime(vol, t0 + Math.max(a, dur*.7)); g.gain.exponentialRampToValueAtTime(.0005, t0 + dur);
  out.connect(dest); o.start(t0); o.stop(t0 + dur + .05);
}
function vnoise(dest, t0, dur, type, f, vol, q){
  const s2 = AC.createBufferSource(), fl = AC.createBiquadFilter(), g = AC.createGain(); s2.buffer = NB; fl.type = type; fl.frequency.value = f; fl.Q.value = q || 1;
  g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(.0005, t0 + dur); s2.connect(fl); fl.connect(g); g.connect(dest); s2.start(t0, Math.random()*.5); s2.stop(t0 + dur + .05);
}
function bandStep(m, k, t0, dest){
  const d = m.drum[k % m.drum.length];
  if (d === 'D'){ vtone(dest, m.inst === 'horn' && m.base < 100 ? 110 : 165, t0, .32, 'sine', .9, {glide:70}); vnoise(dest, t0, .2, 'lowpass', 500, .55); vnoise(dest, t0, .03, 'highpass', 1800, .25); }
  else if (d === 'T'){ vnoise(dest, t0, .09, 'bandpass', 1100, .5, 2); vtone(dest, 340, t0, .08, 'triangle', .25, {glide:220}); }
  else if (d === 'r'){ vnoise(dest, t0, .05, 'bandpass', 2600, .35, 3); vnoise(dest, t0 + m.st/2, .05, 'bandpass', 2600, .25, 3); }
  if (m.cym && m.cym[k % m.cym.length] === 'x') vnoise(dest, t0, .3, 'bandpass', 5200, .06, .8);
  if (m.gong && k % 32 === 0){ vtone(dest, 98, t0, 2.4, 'sine', .5, {glide:92}); vtone(dest, 233, t0, 1.8, 'triangle', .12); vnoise(dest, t0, 1.6, 'bandpass', 900, .22, 1.5); }
  if (m.inst === 'flute' && d === 'D' && k % 8 === 0) vtone(dest, 70, t0, .6, 'sine', .9, {glide:48});
  const semi = n => m.base*Math.pow(2, n/12);
  if (m.mel){ const n = m.mel[k % m.mel.length]; if (n != null){ const f = semi(n), L = m.st*.95;
    if (m.inst === 'zurna'){ vtone(dest, f, t0, L, 'sawtooth', .07, {lp:1700, vib:5.5, att:.03}); vtone(dest, f*2, t0, L, 'triangle', .025, {lp:2400, att:.03}); }
    else if (m.inst === 'fife') vtone(dest, f*2, t0, L*.9, 'triangle', .1, {vib:5, att:.015});
    else if (m.inst === 'kopuz') vtone(dest, f, t0, .35, 'triangle', .16, {lp:1800});
    else if (m.inst === 'flute'){ vtone(dest, f*2, t0, L*1.6, 'sine', .12, {vib:4.5, att:.06}); vnoise(dest, t0, L, 'bandpass', f*2, .05, 4); }
    else if (m.inst === 'erhu') vtone(dest, f*2, t0, L*1.1, 'sawtooth', .05, {lp:1600, vib:5.5, att:.06});
    else vtone(dest, f, t0, .5, 'triangle', .13, {lp:2400}); } }
  if (m.horn && k % 16 === 0) m.horn.forEach((iv, j) => vtone(dest, semi(iv)*(m.inst === 'salpinx' ? 2 : 1), t0 + j*m.st*2, m.st*7, 'sawtooth', .14, {lp:m.inst === 'salpinx' ? 1400 : 800, att:.15, vib:3}));
  if (m.bugle && k % 32 === 0) m.bugle.forEach((iv, j) => vtone(dest, semi(iv), t0 + j*m.st*2, m.st*2.2, 'triangle', .12, {lp:2500, att:.02}));
}
function bands(){
  if (!AC || muted) return;
  const now = AC.currentTime, cp = cam.position;
  for (let i = 0; i < 2; i++){
    const fam = MUS[(window.DATA.FACTIONS[S.fac[i]] || {}).music || 'horn_euro'];
    let best = 1e9, boost = .65;
    for (const u of S.units){ if (u.team !== i || !fighter(u) || !(u.s.support || u.s.cmd)) continue;
      const gy = u.s.ship ? 0 : hY(u.x, u.z), d = Math.hypot(u.x - cp.x, gy + 2 - cp.y, u.z - cp.z), w = u.s.support ? 1 : .65; if (d/w < best){ best = d/w; boost = w; } }
    const near = best < 16, cyc = (fightT + i*4) % 36, play = near || cyc < 13;
    const g = bandGain(i), on = best < 1e8 && play;
    const vol = on ? Math.max(.02, Math.pow(Math.max(0, 1 - best/75), 1.6)) * boost : 0;
    g.gain.setTargetAtTime(vol*.45, now, on ? .4 : 1.2);
    if (!on) continue;
    const st = band[i]; if (st.next < now - .3) st.next = now + .05;
    while (st.next < now + .25){ bandStep(fam, st.step, st.next, g); st.step++; st.next += fam.st; }
  }
}
function bandsStop(){ if (!AC) return; band.forEach(b => { if (b.g) b.g.gain.setTargetAtTime(0, AC.currentTime, .1); b.step = 0; }); }

/* fx kancalari */
const HID = new THREE.Matrix4().makeScale(0, 0, 0), ZAX = new THREE.Vector3(0, 0, 1), ONE = new THREE.Vector3(1, 1, 1);
const VIS = 1.22;   // telefonda okunurluk icin birlikler biraz buyuk cizilir (carpisma boyutu degismez)
const _m = new THREE.Matrix4(), _r = new THREE.Matrix4(), _bm = new THREE.Matrix4(), _pm = new THREE.Matrix4();
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _t = new THREE.Vector3(), _d = new THREE.Vector3(), YAX = new THREE.Vector3(0, 1, 0);
// oklar: tek InstancedMesh (ucan ve yere saplanan butun oklar tek cizim)
const ARCAP = 520, arrows = new THREE.InstancedMesh(GE.arrow, mat(0x5b4028), ARCAP);
arrows.frustumCulled = false; arrows.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(arrows);
let arFree = [], stuckQ = [];
function arrowsReset(){ arFree = []; for (let i = ARCAP - 1; i >= 0; i--){ arFree.push(i); arrows.setMatrixAt(i, HID); } stuckQ = []; arrows.instanceMatrix.needsUpdate = true; }
function arrowMatrix(i, x, y, z, vx, vy, vz){ _d.set(vx, vy, vz).normalize(); _q.setFromUnitVectors(ZAX, _d); _m.compose(_t.set(x, y + hY(x, z), z), _q, ONE); arrows.setMatrixAt(i, _m); }
// golgeler: tek InstancedMesh
shMat.color.setHex(0xffffff); shMat.opacity = 1;
shMat.map = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(30,30,30,.5)'); g.addColorStop(.5, 'rgba(30,30,30,.3)'); g.addColorStop(.72, 'rgba(255,255,255,0)'); g.addColorStop(.8, 'rgba(255,255,255,.62)');
  g.addColorStop(.88, 'rgba(255,255,255,.62)'); g.addColorStop(.97, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const SHCAP = 900, shadows = new THREE.InstancedMesh(GE.blob, shMat, SHCAP);
const SHC = [new THREE.Color(), new THREE.Color()];
shadows.frustumCulled = false; shadows.instanceMatrix.setUsage(THREE.DynamicDrawUsage); shadows.renderOrder = 1; scene.add(shadows);
const SHQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0), -Math.PI/2);

S.fx.spawn = attach;
let kills = 0, cryCd = 0, stopT = 0, cineT = 0, fovK = 0, mkT = 0, mkN = 0, ships = 0, rsvN = 0, cryRallied = false;
function hitMark(kill){ const a = $('aim'); a.classList.remove('hm', 'hk'); void a.offsetWidth; a.classList.add(kill ? 'hk' : 'hm'); }
S.fx.hit = (u, k, src) => {
  if (src && src === ctlU && u.team !== src.team){ hitMark(false); if (!u.s.fixed) buzz(12); }
  if (u === povUnit() && u._hp != null){
    const d = Math.max(0, (u._hp - u.hp)/u.s.hp); u._hp = u.hp;
    if (d > 0){ shake = Math.min(1.1, Math.max(shake, .28 + d*5 + (k === 'gulle' ? .5 : 0))); hurt = Math.min(1, hurt + .35 + d*4); kick = Math.min(.25, kick + .06 + d); buzz(k === 'gulle' ? [80,40,80] : 35); }
  }
  u.pop = .14; const y = u.type === 'fil' ? 2.6 : u.s.mount ? 1.8 : u.s.fixed ? .6 : 1.1;
  const nat = (window.DATA.FACTIONS[S.fac[u.team]] || {}), shielded = nat.shield && (u.type === 'piyade' || u.type === 'mizrak' || u.type === 'kahraman');
  if (k === 'kilic'){ emit(SP, u.x, y, u.z, 7, u.s.armor ? 0xfff2c0 : 0xffd27a, 4, 3, .35, 9);
    if (u.s.ship) snd.hit(u.x, u.z, false); else { const r = Math.random(); if (shielded && r < .45) snd.clash(u.x, u.z, true); else if (u.s.armor || r < .7) snd.clash(u.x, u.z); else snd.hit(u.x, u.z, false); }
    if (src && !src.s.ship && Math.random() < .18) snd.grunt(src);
    if (!u.s.ship && !u.s.fixed && u.hp > 0 && Math.random() < .14) snd.pain(u); }
  else if (k === 'ok'){ emit(SP, u.x, y, u.z, 3, 0xffe0a0, 2, 2, .25, 8); snd.arrowHit(u.x, u.z, u.s.armor || (shielded && Math.random() < .5)); }
  else if (k === 'kursun'){ emit(SP, u.x, y, u.z, 5, 0xffffff, 3, 2, .3, 8); snd.hit(u.x, u.z, u.s.armor); }
  else if (k === 'kazik'){ emit(DU, u.x, .5, u.z, 4, 0x8a6a40, 2, 1, .6, 2); snd.hit(u.x, u.z, false); if (Math.random() < .4) snd.neigh(u.x, u.z); }
  else if (k === 'gulle' && u.s.wall) emit(DU, u.x, 2, u.z, 10, 0xb3aa98, 4, 2, 1.2, 3);
  else if (k === 'gulle' && u.s.ship){ const sc = u.T ? u.T.scale : 1;                    // gemiye isabet: kiymiklar ve duman
    emit(SP, u.x, 1.2*sc, u.z, 12, 0x8a6a40, 4, 3.5, .9, 9); emit(DU, u.x, 1.4*sc, u.z, 8, 0x5a5450, 1.5, 1.2, 2.2, -.6); sb++; snd.clash(u.x, u.z, true); }
};
S.fx.die = (u, kp) => {
  if (u.team === 1 && !u.s.fixed && phase === 'fight' && !cur.free){ gold += Math.max(1, Math.round(UD[u.type].cost*.2)); rsvDirty = true; }   // ganimet: dusen dusmandan altin
  if (S.killer && S.killer === ctlU && u.team !== ctlU.team && !u.s.fixed){ kills++; hitMark(true); stopT = Math.max(stopT, .07); fovK = Math.min(6, fovK + 2.5);
    const now = performance.now(); mkN = now - mkT < 2600 ? mkN + 1 : 1; mkT = now;
    if (mkN >= 2) ann(t(mkN >= 4 ? 'ui.mk4' : mkN === 3 ? 'ui.mk3' : 'ui.mk2'), 'mk'); if (mkN >= 3) ach('seri');
    ach('ilkkan'); if (kills >= 20) ach('kasap'); if (u.type === 'fil') ach('filavci'); if (u.type === 'dev' || u.type === 'devbey') ach('devavci');
    if (u.s.ship && ++ships >= 3) ach('kaptan'); if (u.s.cmd) ach('komutan'); const kn = $('phpK'); kn.textContent = t('ui.kills', {n:kills}); kn.classList.remove('pop'); void kn.offsetWidth; kn.classList.add('pop');
    if (kills % 5 === 0) toast(t('ui.streak', {n:kills})); }
  S.killer = null;
  if (u.s.fixed){ emit(DU, u.x, .4, u.z, u.s.wall ? 30 : 8, u.s.wall ? 0xb3aa98 : 0x7a5a38, u.s.wall ? 5 : 2.5, 2, 1.4, 1); u.hidden = true; return; }
  emit(DU, u.x, .4, u.z, 6, 0x9a8466, 2.5, 1.2, .9, -.3); if (kp > 4) emit(SP, u.x, 1, u.z, 6, 0xffcf70, 5, 4, .4, 9);
  if (u.label) u.label.visible = false;
  if (u.s.ship){ snd.boom(u.x, u.z); snd.splash(u.x, u.z); }
  else if (u.type !== 'fil'){ if (Math.random() < (u.s.cmd ? 1 : .45)) snd.death(u); if (u.s.mount && Math.random() < .3) snd.neigh(u.x, u.z); }
};
S.fx.cmdfall = u => { buzz([60,40,60]); cineT = 1.4; fovK = 7; ann(cname(u), 'cf'); toast(t('ui.cmdFall', {name:cname(u)})); shake = Math.max(shake, .4); };
S.fx.breach = () => { if (!breached){ breached = true; toast(t('ui.breach')); shake = Math.max(shake, .6); } };
S.fx.fled = u => { u.hidden = true; if (u.label) u.label.visible = false; };
S.fx.rout = u => { routN++; emit(DU, u.x, .3, u.z, 3, 0xb8a27e, 2, .6, .6, -.2); };
S.fx.rally = () => {};
S.fx.fire = u => { const f = fireballs[fbi = (fbi + 1) % fireballs.length]; f.m.position.set(u.x, 1, u.z); f.t = .55; f.m.visible = true; flash.position.set(u.x, 3, u.z); flash.intensity = 5; emit(DU, u.x, 1, u.z, 20, 0x3a3530, 3, 4, 2.5, -.8); };
S.fx.thud = u => { emit(DU, u.x, .2, u.z, 7, 0xa89070, 3, .6, .9, -.2); snd.thud(u.x, u.z); };
S.fx.charge = u => { shake = Math.max(shake, .25); if (u === ctlU) fovK = Math.min(8, fovK + 5);
  if (u.s.ship){ emit(DU, u.x, .2, u.z, 22, 0xeef4f6, 4, 3, 1.1, 5); emit(SP, u.x, 1, u.z, 10, 0x8a6a40, 4, 3, .8, 9); snd.splash(u.x, u.z); } else emit(DU, u.x, .3, u.z, 12, 0xa08868, 4, 1, 1, -.2);
  sb++; snd.hit(u.x, u.z, true); sb++; snd.clash(u.x, u.z); if (Math.random() < .5) snd.yell(u, .7); if (u.s.mount && Math.random() < .35) snd.neigh(u.x, u.z); };
// yere vurus: devler, kahramanlar ve filler zemine iz birakir, sok dalgasi yayar
const crackTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const g = x.createRadialGradient(64,64,4,64,64,62); g.addColorStop(0,'rgba(40,28,18,.85)'); g.addColorStop(.45,'rgba(60,44,28,.55)'); g.addColorStop(1,'rgba(60,44,28,0)'); x.fillStyle = g; x.fillRect(0,0,128,128);
  x.strokeStyle = 'rgba(25,16,10,.9)'; x.lineCap = 'round';
  for (let i = 0; i < 9; i++){ let a = i/9*6.28 + Math.random()*.4, r = 8, px = 64, py = 64; x.lineWidth = 3.2; x.beginPath(); x.moveTo(px, py);
    while (r < 58){ r += 6 + Math.random()*6; a += (Math.random() - .5)*.5; px = 64 + Math.cos(a)*r; py = 64 + Math.sin(a)*r; x.lineTo(px, py); x.lineWidth *= .85; } x.stroke(); }
  return new THREE.CanvasTexture(c); })();
const CRN = 36, craters = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({map:crackTex, transparent:true, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-2}), CRN);
craters.count = 0; craters.frustumCulled = false; craters.renderOrder = 1; scene.add(craters);
const crList = []; let crI = 0;
const waves = [...Array(5)].map(() => { const m = new THREE.Mesh(new THREE.RingGeometry(.8, 1, 40).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({color:0xf2e2c0, transparent:true, depthWrite:false, side:THREE.DoubleSide})); m.visible = false; scene.add(m); return {m, t:0, r:1}; });
let wvI = 0;
function slam(x, z, size){
  const gy = hY(x, z); crList[crI] = {x, z, y:gy + .06, s:size*(2.4 + Math.random()*.8), r:Math.random()*6.28, t:22}; crI = (crI + 1) % CRN;
  const w = waves[wvI]; wvI = (wvI + 1) % waves.length; w.m.position.set(x, gy + .15, z); w.t = .55; w.r = size*3.2; w.m.visible = true;
  emit(DU, x, .2, z, 14 + size*4, 0x9a8466, 3 + size, 1.4, 1.1, -.3); emit(DU, x, .1, z, 6, 0x6a5440, 1.2, 2.5, .8, 6);
  for (let i = 0; i < 6; i++) emit(SP, x + rr(-1, 1)*size, .2, z + rr(-1, 1)*size, 1, 0x5a4632, 2, 5, .9, 12);   // savrulan topraklar
  const d = Math.hypot(cam.position.x - x, cam.position.z - z); shake = Math.max(shake, Math.min(.9, size*.45*(1 - Math.min(1, d/60))));
  sb++; snd.thud(x, z); if (size > 1.2) snd.boom(x, z); stopT = Math.max(stopT, .05*size); fovK = Math.min(6, fovK + size*1.5);
}
function upSlam(dt){
  let n = 0; for (const c of crList){ if (!c || c.t <= 0) continue; c.t -= dt; const f = Math.min(1, c.t/4); _q.setFromAxisAngle(YAX, c.r); _m.compose(_t.set(c.x, c.y, c.z), _q, _s.set(c.s, 1, c.s*f + .001)); craters.setMatrixAt(n++, _m); }
  craters.count = n; craters.instanceMatrix.needsUpdate = true;
  for (const w of waves){ if (w.t <= 0) continue; w.t -= dt; const q = 1 - w.t/.55; w.m.scale.setScalar(.5 + q*w.r); w.m.material.opacity = Math.max(0, .75*(1 - q)); if (w.t <= 0) w.m.visible = false; }
}
S.fx.melee = (u, t) => {
  const ty = u.type, big = ty === 'dev' || ty === 'devbey' || (ty === 'komutan' && S.fac[u.team] === 'devler') ? 2 : ty === 'kahraman' ? 1.2 : ty === 'fil' ? .9 : 0;
  if (!big) return;
  const d = Math.hypot(t.x - u.x, t.z - u.z) || 1, k = Math.min(d, u.s.rng + 1);
  slam(u.x + (t.x - u.x)/d*k, u.z + (t.z - u.z)/d*k, big);
};
S.fx.gun = (u, tg, ok) => {
  const fx = Math.sin(u.face), fz = Math.cos(u.face), mx = u.x + fx*1.2, mz = u.z + fz*1.2;
  emit(DU, mx, 1.1, mz, 7, 0xe8e4dc, 1.4, .8, 1.8, -.6); emit(SP, mx, 1.1, mz, 5, 0xffc860, 3, 1, .12, 0);
  const ex = ok ? tg.x : tg.x + rr(-2,2), ez = ok ? tg.z : tg.z + rr(-2,2), tr = tracers[tri = (tri + 1) % tracers.length];
  const L = Math.hypot(ex - mx, ez - mz), ty = hY(mx, mz) + 1.1; tr.m.position.set((mx + ex)/2, ty, (mz + ez)/2); tr.m.scale.set(.04, .04, L);
  tr.m.lookAt(ex, ty, ez); tr.m.visible = true; tr.t = .09; tr.m.material.opacity = .9; snd.gun(mx, mz);
};
S.fx.shoot = (p, u) => {
  if (p.kind === 'gulle'){
    p.m = new THREE.Mesh(GE.ball, mat(0x222222)); layer.add(p.m);
    if (u && u.s.ship){
      // borda atisi: hedefe bakan bordadan iri beyaz barut dumani ve namlu alevi
      const sc = u.T ? u.T.scale : 1, dx = p.vx || 0, dz = p.vz || 0, dl = Math.hypot(dx, dz) || 1, ox = u.x + dx/dl*1.1*sc, oz = u.z + dz/dl*1.1*sc;
      emit(DU, ox, .9*sc, oz, 26, 0xf2eee6, 2.2, .7, 3.6, -.15); emit(SP, ox, .9*sc, oz, 8, 0xffc060, 4, .8, .15, 0);
      shake = Math.max(shake, .12); snd.fire(ox, oz);
    } else { emit(DU, p.x, 1, p.z, 16, 0xdedad0, 2.5, 1.2, 2.2, -.5); emit(SP, p.x, 1, p.z, 10, 0xffb040, 5, 1.5, .2, 0); shake = Math.max(shake, .2); snd.fire(p.x, p.z); }
  } else {
    let i = arFree.pop(); if (i == null && stuckQ.length) i = stuckQ.shift();
    p.ai = i; snd.bow(p.x, p.z);
  }
};
S.fx.pend = (p, st) => {
  if (p.kind === 'gulle'){ if (p.m) layer.remove(p.m); return; }
  if (p.ai == null) return;
  if (st){ arrowMatrix(p.ai, p.x, .25, p.z, p.vx, p.vy, p.vz); stuckQ.push(p.ai); if (stuckQ.length > 300){ const o = stuckQ.shift(); arrows.setMatrixAt(o, HID); arFree.push(o); } }
  else { arrows.setMatrixAt(p.ai, HID); arFree.push(p.ai); }
  arrows.instanceMatrix.needsUpdate = true; p.ai = null;
};
S.fx.boom = (x, z) => {
  const gy = hY(x, z), f = fireballs[fbi = (fbi + 1) % fireballs.length];
  if (NAVAL){ emit(DU, x, .3, z, 26, 0xe8f2f6, 5, 6, 1.4, 6); emit(SP, x, .3, z, 18, 0xffffff, 5, 8, .6, 12); shake = Math.max(shake, .35); snd.splash(x, z); return; }
  f.m.position.set(x, gy + .6, z); f.t = .55; f.m.visible = true;
  flash.position.set(x, gy + 3, z); flash.intensity = 4;
  emit(DU, x, .5, z, 34, 0x7d6a50, 7, 2.5, 1.6, -.4); emit(DU, x, .8, z, 10, 0x3a3530, 3, 3, 2.2, -.8);
  emit(SP, x, .6, z, 34, 0xffa030, 9, 7, .6, 10); shake = Math.max(shake, .75); snd.boom(x, z); if (Math.hypot(x - cam.position.x, z - cam.position.z) < 30) buzz(40);
};

/* ---------- kamera ---------- */
const O = {tx:0, tz:2, th:0, ph:.95, r:50};
function camReset(){ const p = innerWidth < innerHeight, nv = cur && cur.naval; O.tx = 0; O.tz = p ? 4 : 2; O.th = .18; O.ph = nv ? 1.0 : 1.08; O.r = (p ? 58 : 44)*(nv ? 1.3 : 1); }
/* kamera modlari: serbest, komutan gozu, takip (dokunulan birlik), sinematik */
let camMode = 'free', folU = null, camYaw = 0, camInit = false, fireCd = 0;
const CP = new THREE.Vector3(), CL = new THREE.Vector3(), _E = new THREE.Vector3(), _L = new THREE.Vector3();
const ownCmd = () => S.units.find(u => u.team === 0 && u.s.cmd && u.alive) || S.units.filter(u => u.team === 0 && fighter(u) && !u.s.fixed && !u.s.support).sort((a, b) => b.hp - a.hp)[0];
function povUnit(){ return camMode === 'cmd' ? ownCmd() : camMode === 'follow' ? folU : null; }
let ctlU = null, ctlYaw = 0, ctlPitch = .15, aimN = 0, helmView = false;
const KEYS = {}, JOY = {x:0, y:0};
const reskin = u => { if (u && u.T && u.alive && !u.s.ship){ detach(u); attach(u); } };
function setCtl(u){
  const old = ctlU; if (old) old.ctl = false;
  ctlU = u && u.team === 0 && u.alive && !u.s.fixed && !u.s.support ? u : null;
  if (old !== ctlU) reskin(old);
  if (ctlU){ ctlU.ctl = true; ctlYaw = ctlU.face; S.input.face = ctlU.face; ctlU._hp = ctlU.hp; reskin(ctlU); }
  S.leader[0] = ctlU || ownCmd() || null; S.input.mx = S.input.mz = 0; S.input.act = false;
  document.body.classList.toggle('ctl', !!ctlU); show('joy', !!ctlU); show('bCry', !!ctlU); $('bCry').textContent = t('ui.cry');
  $('bFire').textContent = ctlU ? (ctlU.s.proj ? t('ui.fire') : t('ui.attack')) : t('ui.fire');
  if (ctlU) toast(t('ui.ctlHint'));
}
function setCam(m){
  camMode = m; camInit = false; camYaw = 0;
  const nu = m === 'cmd' ? ownCmd() : m === 'follow' ? folU : null; setCtl(nu && nu.team === 0 ? nu : null);
  $('bCam').textContent = t(m === 'cmd' ? 'ui.camCmd' : m === 'cine' ? 'ui.camCine' : m === 'follow' ? 'ui.camFollow' : 'ui.camFree');
  const pov = m === 'cmd' || m === 'follow'; show('aim', pov); show('bFire', pov); show('fol', pov);
}
// POV hissi: sarsinti (konum + yuvarlanma), darbe tepmesi
function camFeel(){
  if (shake > .01){ cam.position.x += rr(-1,1)*shake*.35; cam.position.y += rr(-1,1)*shake*.3; cam.rotateZ(rr(-1,1)*shake*.05); }
  if (kick > .002) cam.rotateX(kick);
}
// kontrol edilen / izlenen karakterin can ve moral gostergesi
let hudU = null;
function povHud(u){
  const el = $('php'); if (!u){ if (hudU){ el.classList.add('hide'); hudU = null; $('hurt').style.opacity = 0; } return; }
  if (hudU !== u){ hudU = u; el.classList.remove('hide'); u._hp = u.hp; }
  const f = Math.max(0, u.hp/u.s.hp), m = Math.max(0, Math.min(1, u.mor/100));
  $('phpF').style.width = (f*100).toFixed(1) + '%'; $('phpF').style.background = f > .5 ? '#4caf50' : f > .25 ? '#e0a526' : '#d33a2c';
  $('phpN').textContent = Math.ceil(Math.max(0, u.hp)) + ' / ' + Math.round(u.s.hp);
  $('phpM').style.width = (m*100).toFixed(1) + '%';
  const low = f < .3 ? .25 + .15*Math.sin(performance.now()/180) : 0;
  $('hurt').style.opacity = Math.min(1, Math.max(hurt, low)).toFixed(2);
}
function placeCam(rdt){
  const pu = povUnit(); if (!pu) povHud(null);
  if ((camMode === 'cmd' || camMode === 'follow') && (!pu || !pu.alive || pu.hidden)){ if (camMode === 'cmd') toast(t('ui.cmdDead')); setCam('free'); }
  else if (pu){
    // omuz ustu kamera: karakter ekranin sol alt-ortasinda, orta nisan icin acik; gemide yuksekten takip
    const ctl = pu === ctlU, yaw = ctl ? ctlYaw : pu.face + camYaw, pitch = ctl ? ctlPitch : .15;
    const sc0 = pu.T ? pu.T.scale : 1, sc = sc0*VIS, ship = pu.s.ship, gy = ship ? 0 : hY(pu.x, pu.z);
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -fz, rz = fx;
    let back, up, side, ahead, look;
    if (ship){ const L = pu.T && pu.T.helm ? pu.T.helm.L*sc0 : 10*sc0; back = 1.5*L + 6; up = .75*L + 5 + pitch*14; side = 0; ahead = 30; look = 1.5 - pitch*4; }
    else if (pu.s.mount || pu.type === 'fil'){ const k = pu.type === 'fil' ? 1.6 : 1; back = 5.6*sc*k; up = (3.0 + pitch*4)*sc*k; side = .22*sc; ahead = 12; look = (.7 - pitch*2)*sc*k; }
    else { back = 4.0*sc; up = (2.0 + pitch*3.5)*sc; side = .18*sc; ahead = 12; look = (.25 - pitch*2)*sc; }
    if (ship && pu.T && pu.T.helm && helmView){
      // dumen basindan bakis (istege bagli): yelkenlerin ustunden ileri
      const hm = pu.T.helm, lz = (hm.z - 1.6)*sc0, ly = (hm.y + 1.35)*sc0 + 6;
      _E.set(pu.x + fx*lz, ly, pu.z + fz*lz); _L.set(pu.x + fx*40, ly - 6 - pitch*8, pu.z + fz*40);
    } else {
      _E.set(pu.x - fx*back + rx*side, gy + up, pu.z - fz*back + rz*side);
      _L.set(pu.x + fx*ahead + rx*side*.6, gy + look, pu.z + fz*ahead + rz*side*.6);
    }
    // kare hizindan bagimsiz yumusatma: dusuk fps'te de kamera geride kalmaz
    const dt = rdt || .016, kp = 1 - Math.exp(-dt*(ctl ? 11 : 7)), kl = 1 - Math.exp(-dt*(ctl ? 14 : 8));
    if (!camInit){ CP.copy(_E); CL.copy(_L); camInit = true; } else { CP.lerp(_E, kp); CL.lerp(_L, kl); }
    if (!ship){ const gmin = hY(CP.x, CP.z) + .8; if (CP.y < gmin) CP.y = gmin; }   // tepede araziye girmez
    bobT += dt*(pu.mv > 0 ? (pu.s.mount ? 9 : 7) : 0); const bw = ctl ? pu.walk || 0 : 0;
    cam.position.copy(CP); cam.position.y += Math.sin(bobT*2)*.05*bw*(pu.s.mount ? 1.6 : 1); cam.lookAt(CL);
    camFeel(); povHud(pu);
    $('fol').textContent = pu.s.cmd ? cname(pu) : uname(pu.type, S.fac[pu.team]) + ' - ' + fname(S.fac[pu.team]);
    return;
  }
  if (!pu && camMode === 'free'){ const sp = O.r*.9*(rdt || .016); let px = 0, pz = 0; if (KEYS.KeyW || KEYS.ArrowUp) pz -= 1; if (KEYS.KeyS || KEYS.ArrowDown) pz += 1; if (KEYS.KeyA || KEYS.ArrowLeft) px -= 1; if (KEYS.KeyD || KEYS.ArrowRight) px += 1;
    if (px || pz){ O.tx += (Math.cos(O.th)*px + Math.sin(O.th)*pz)*sp; O.tz += (-Math.sin(O.th)*px + Math.cos(O.th)*pz)*sp; O.tx = Math.max(-60, Math.min(60, O.tx)); O.tz = Math.max(-60, Math.min(60, O.tz)); } }
  if (camMode === 'cine'){
    let cx = 0, cz = 0, n = 0; for (const u of S.units) if (active(u)){ cx += u.x; cz += u.z; n++; }
    if (n){ O.tx += (cx/n - O.tx)*.03; O.tz += (cz/n - O.tz)*.03; }
    O.th += (rdt || .016)*.12; O.r += (34 - O.r)*.02; O.ph += (.98 - O.ph)*.02;
  }
  const s = Math.sin(O.ph), ty = hY(O.tx, O.tz);
  cam.position.set(O.tx + O.r*s*Math.sin(O.th), ty + O.r*Math.cos(O.ph), O.tz + O.r*s*Math.cos(O.th));
  const gmin = hY(cam.position.x, cam.position.z) + 1.2; if (cam.position.y < gmin) cam.position.y = gmin;
  cam.lookAt(O.tx, hY(O.tx, O.tz), O.tz);
  if (shake > .01){ cam.position.x += rr(-1,1)*shake; cam.position.y += rr(-1,1)*shake; }
}
function fire(){
  const u = povUnit(); if (!u || fireCd > 0) return; fireCd = 1; $('bFire').classList.add('cd'); audioInit();
  const r = $('aim').getBoundingClientRect(); if (!groundHit(r.left + r.width/2, r.top + r.height/2)) return;
  const gy = u.s.ship ? 0 : hY(u.x, u.z), sx = u.x + Math.sin(u.face)*.8, sz = u.z + Math.cos(u.face)*.8, sy = gy + (u.s.ship ? 2.4 : u.s.mount ? 2 : 1.3);
  const tg = nearUnit(hp.x, hp.z, o => fighter(o) && o.team !== u.team, 2.4), dist = Math.hypot(hp.x - u.x, hp.z - u.z);
  const ex = tg ? tg.x : hp.x, ez = tg ? tg.z : hp.z, ey = (tg ? (tg.s.ship ? 0 : hY(ex, ez)) : hp.y) + 1;
  const tr = tracers[tri = (tri + 1) % tracers.length], L = Math.hypot(ex - sx, ez - sz, ey - sy);
  tr.m.position.set((sx + ex)/2, (sy + ey)/2, (sz + ez)/2); tr.m.scale.set(.05, .05, L); tr.m.lookAt(ex, ey, ez); tr.m.visible = true; tr.t = .12; tr.m.material.opacity = .95;
  emit(DU, sx, 1.2, sz, 6, 0xe8e4dc, 1.2, .8, 1.6, -.6); snd.gun(); shake = Math.max(shake, .15);
  if (tg && dist < 48){ const d = Math.max(.01, Math.hypot(tg.x - u.x, tg.z - u.z)); S.src = u; hit(tg, tg.s.ship ? 60 : 40, 'kursun', (tg.x - u.x)/d, (tg.z - u.z)/d, 0); }
  else emit(NAVAL ? SP : DU, hp.x, .2, hp.z, 6, NAVAL ? 0xffffff : 0x9a8466, 2, 2, .6, 6);
}
// savas narasi: yakindaki askerlerin moralini ve vurusunu yukseltir, dusmani sarsar
function warCry(){
  const u = ctlU; if (!u || !u.alive || cryCd > 0) return; audioInit();
  const R = u.s.cmd ? 20 : 12; cryCd = 25; $('bCry').classList.add('cd');
  for (const o of S.units){ if (!fighter(o)) continue; const d = Math.hypot(o.x - u.x, o.z - u.z); if (d > R) continue;
    if (o.team === u.team){ o.mor = Math.max(o.mor, 100) + 25; o.buff = 8; if (o.rout && o.mor > C('moraleRally')){ o.rout = false; ach('nara'); } }
    else if (d < R*.7) o.mor -= 18; }
  for (let i = 0; i < 24; i++){ const a = i/24*6.28; emit(DU, u.x + Math.cos(a)*R*.5, .4, u.z + Math.sin(a)*R*.5, 1, 0xd8c9a0, 3, .6, .7, -.2); }
  emit(SP, u.x, 2.2, u.z, 14, 0xffe08a, 5, 3, .6, 6); shake = Math.max(shake, .35); buzz([40,30,90]); snd.trumpet(); snd.cry(0, 12); toast(t('ui.cryDone'));
}
$('bCry').addEventListener('pointerdown', e => { e.preventDefault(); warCry(); });
$('bFire').addEventListener('pointerdown', e => { e.preventDefault(); if (ctlU) S.input.act = true; else fire(); });
$('bCam').onclick = () => setCam(camMode === 'free' ? 'cmd' : camMode === 'cmd' ? 'cine' : 'free');
(() => {
  const j = $('joy'), k = j.querySelector('i'); let id = null;
  const setK = (x, y) => { k.style.transform = `translate(${x}px,${y}px)`; };
  const mv = e => { const r = j.getBoundingClientRect(), cx = r.left + r.width/2, cy = r.top + r.height/2; let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy), m = 48; if (d > m){ dx *= m/d; dy *= m/d; } setK(dx, dy); JOY.x = dx/m; JOY.y = -dy/m; };
  j.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); id = e.pointerId; j.setPointerCapture(id); mv(e); });
  j.addEventListener('pointermove', e => { if (e.pointerId === id) mv(e); });
  const end = e => { if (e.pointerId !== id) return; id = null; JOY.x = JOY.y = 0; setK(0, 0); };
  j.addEventListener('pointerup', end); j.addEventListener('pointercancel', end);
})();
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return; KEYS[e.code] = true;
  if (phase === 'fight' || phase === 'slow'){
    if (e.code === 'Space'){ e.preventDefault(); if (ctlU) S.input.act = true; else fire(); }
    if (e.code === 'KeyF' || e.code === 'KeyR') warCry();
    if (e.code === 'Digit1') setOrder('hold'); if (e.code === 'Digit2') setOrder('auto'); if (e.code === 'Digit3') setOrder('rally');
    if (e.code === 'KeyC') $('bCam').click();
  }
});
addEventListener('keyup', e => { KEYS[e.code] = false; });
function setOrder(o){ S.order[0] = o; S.leader[0] = ctlU || ownCmd() || null; document.querySelectorAll('[data-o]').forEach(b => b.classList.toggle('on', b.dataset.o === o)); toast(t(o === 'hold' ? 'ui.oHold' : o === 'rally' ? 'ui.oRally' : 'ui.oCharge')); snd.trumpet(); }
document.querySelectorAll('[data-o]').forEach(b => b.onclick = () => setOrder(b.dataset.o));
function resize(){ R.setSize(innerWidth, innerHeight); cam.aspect = innerWidth/innerHeight; cam.updateProjectionMatrix(); }
addEventListener('resize', resize);

const ray = new THREE.Raycaster(), gp = new THREE.Plane(new THREE.Vector3(0,1,0), 0), v2 = new THREE.Vector2(), hp = new THREE.Vector3();
function groundHit(x, y){
  v2.set(x/innerWidth*2 - 1, -(y/innerHeight)*2 + 1); ray.setFromCamera(v2, cam);
  if (NAVAL) return ray.ray.intersectPlane(gp, hp);
  const r = ray.intersectObject(ground, false)[0]; if (!r) return null; hp.copy(r.point); return hp;
}
const PT = new Map(); let tap = null, pd = 0, pm = null;
const cv = $('c');
const two = () => { const [a,b] = [...PT.values()]; return {d:Math.hypot(a.x-b.x, a.y-b.y), x:(a.x+b.x)/2, y:(a.y+b.y)/2}; };
let paint = null, holdT = 0;
cv.addEventListener('pointerdown', e => {
  audioInit(); cv.setPointerCapture(e.pointerId); PT.set(e.pointerId, {x:e.clientX, y:e.clientY});
  if (PT.size === 1){
    tap = {x:e.clientX, y:e.clientY, t:performance.now(), m:0};
    clearTimeout(holdT);
    if (phase === 'deploy') holdT = setTimeout(() => { if (tap && tap.m < 10 && PT.size === 1){ paint = {batch:[], last:null}; paintAt(tap.x, tap.y); } }, 280);
  } else { tap = null; clearTimeout(holdT); const q = two(); pd = q.d; pm = q; }
});
cv.addEventListener('pointermove', e => {
  const p = PT.get(e.pointerId); if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
  if (tap) tap.m += Math.abs(dx) + Math.abs(dy);
  if (paint){ paintAt(e.clientX, e.clientY); return; }
  if (PT.size === 1){ if (!tap || tap.m > 8){ if (ctlU){ ctlYaw -= dx*.007; ctlPitch = Math.max(-.12, Math.min(.65, ctlPitch + dy*.003)); } else if (camMode === 'cmd' || camMode === 'follow') camYaw -= dx*.006; else { O.th -= dx*.006; O.ph = Math.max(.3, Math.min(1.38, O.ph - dy*.005)); } } }
  else if (PT.size === 2){
    const q = two(); O.r = Math.max(10, Math.min(110, O.r*pd/q.d)); pd = q.d;
    const k = O.r*.0022, mx = q.x - pm.x, my = q.y - pm.y; pm = q;
    O.tx -= (Math.cos(O.th)*mx + Math.sin(O.th)*my)*k; O.tz -= (-Math.sin(O.th)*mx + Math.cos(O.th)*my)*k;
    O.tx = Math.max(-62, Math.min(62, O.tx)); O.tz = Math.max(-60, Math.min(60, O.tz));
  }
});
const up = e => {
  PT.delete(e.pointerId); clearTimeout(holdT);
  if (paint){ if (paint.batch.length) stack.push(paint.batch); paint = null; tap = null; pal(); hud(); return; }
  if (tap && tap.m < 12 && performance.now() - tap.t < 450 && e.type === 'pointerup') onTap(e.clientX, e.clientY);
  tap = null; if (PT.size === 2){ const q = two(); pd = q.d; pm = q; }
};
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('wheel', e => { e.preventDefault(); O.r = Math.max(10, Math.min(110, O.r*(1 + e.deltaY*.001))); }, {passive:false});

/* ---------- oyun akisi ---------- */
let fightT = 0, waveI = 0, breached = false;
let cur = BID('malazgirt'), phase = 'menu', gold = 0, sel = null, row = false, side = 0, stack = [], snap = [], speed = 1, slow = 1, slowT = 0, start = [0,0], barT = 0, runN = 0;
// titresim: mobil uygulamada yerel Haptics (iOS dahil), tarayicida navigator.vibrate
function buzz(ms){ try { if (window.TSNative && TSNative.buzz) TSNative.buzz(ms); else if (navigator.vibrate) navigator.vibrate(ms); } catch(e){} }
document.addEventListener('contextmenu', e => e.preventDefault());
function toast(s){ const el = $('toast'); el.textContent = s; el.classList.add('v'); clearTimeout(toast.h); toast.h = setTimeout(() => el.classList.remove('v'), 1600); }
function show(id, v){ $(id).classList.toggle('hide', !v); }
function setPhase(p){
  phase = p;
  show('menu', p === 'menu'); show('top', p !== 'menu'); show('dep', p === 'deploy'); show('fig', p === 'fight' || p === 'slow');
  show('bars', p !== 'menu'); show('res', p === 'end'); zone.visible = zoneEdge.visible = p === 'deploy';
  if (p === 'menu') renderMenu();
  if (p !== 'fight' && p !== 'slow'){ bandsStop(); show('rsv', false); }
  if (p !== 'fight' && p !== 'slow' && camMode !== 'free') setCam('free');
}
function hex(n){ return '#' + n.toString(16).padStart(6, '0'); }
function teamColors(b){
  TC = [0,1].map(i => (window.DATA.FACTIONS[b.sides[i]] || {}).c || [0x888888,0x444444]);
  METALS = [IRON, IRON];
  if (!b.free){
    const cp = SAVE.color && ST.owns(SAVE.color) ? ST.prod(SAVE.color) : null;
    if (cp) TC[0] = cp.color;
    if (SAVE.gold && ST.owns('cos_gold')) METALS[0] = GOLDM;
  }
}
function form(team, type, n, cols, cx, cz){
  const s = window.DATA.UNITS[type], sx = s.r*2 + .5, sz = sx*1.25, dir = team ? -1 : 1;
  for (let i = 0; i < n; i++){
    const c = i % cols, r = Math.floor(i/cols);
    spawn(type, team, cx + (c - (cols-1)/2)*sx + rnd(-.1,.1), cz + dir*r*sz + rnd(-.1,.1));
  }
}
function load(b, placed){
  crList.length = 0; craters.count = 0;
  kills = 0; cryCd = 0; S.killer = null; S.src = null; { const kn = document.getElementById('phpK'); if (kn) kn.textContent = ''; }
  cur = b; runN++;
  // eski savasin birlikleri sahneden tamamen kopar: yonetilen asker yeni sahneye hayalet olarak geri eklenmesin
  if (ctlU){ ctlU.ctl = false; ctlU = null; } folU = null; clearTemplates();
  setup(b.sides.slice(), b.mods, C('seed') + runN*7919, b.bounds);
  TER = (b.env.terrain || []).slice(); NAVAL = !!b.naval;
  layer.clear(); arrowsReset();
  [SP, DU].forEach(P => { P.life.fill(0); P.pos.fill(-999); });
  teamColors(b);
  scene.fog.color.setHex(b.env.sky); scene.fog.near = b.env.fog ? 30 : 90; scene.fog.far = b.env.fog ? 220 : 520; paintSky(b.env.sky); WSKY.value.setHex(b.env.sky).lerp(_c.setHex(0xffffff), .15);
  paintGround(b); buildDecor(b);
  if (b.walls) for (let x = b.walls.from; x <= b.walls.to + .01; x += b.walls.step) spawn('sur', 1, x, b.walls.z);
  for (const [ty,n,c,x,z] of b.enemy) form(1, ty, n, c, x, z);
  if (!b.free){ const ct = b.cmdType || 'komutan', cts = b.cmdTypes || [ct, ct];
    const c0 = cts[0] && spawn(cts[0], 0, 0, b.naval ? 22 : 17), c1 = cts[1] && spawn(cts[1], 1, 0, b.walls ? -18 : b.naval ? -26 : -21);
    if (!b.naval) [c0, c1].filter(Boolean).forEach(c => {
      const fac = S.fac[c.team], nat = window.DATA.FACTIONS[fac] || {}, std = nat.std, ty = fac === 'kentaur' || fac === 'devler' || nat.giant ? 'sancaktar' : 'sancakatli', dir = c.team ? -1 : 1;
      const add = (side, isStd) => { const u = spawn(ty, c.team, c.x + side, c.z + dir*2.6); u.lead = c; u.side = side*dir; u.std = isStd; u.flag = !isStd; if (u.T){ detach(u); attach(u); } };
      add(-1.3, false); if (std === 'tug' || std === 'aquila' || std === 'eagle' || std === 'raven') add(1.3, true);
    }); }
  fightT = 0; waveI = 0; breached = false; eRsv = false;
  gold = b.gold; stack = []; side = 0; sel = b.units[0];
  zone.material.color.setHex(TC[0][0]); placeZone(15);
  for (let i = 0; i < 2; i++) SHC[i].setHex(TC[i][0]);
  $('tName').innerHTML = esc(t('battle.' + b.id + '.name')) + '<small>' + esc(fname(b.sides[0]) + ' - ' + fname(b.sides[1])) + '</small>';
  $('hint').textContent = t('battle.' + b.id + '.tip');
  { const hn = $('hint'); hn.classList.remove('off'); clearTimeout(hn._t); hn._t = setTimeout(() => hn.classList.add('off'), 7000); hn.onclick = () => hn.classList.add('off'); }
  show('bTeam', !!b.free); $('bTeam').textContent = t('ui.side', {name:fname(b.sides[0])});
  if (placed) for (const batch of placed){ const out = []; for (const q of batch){ if (gold < UD[q.t].cost) break; gold -= UD[q.t].cost; spawn(q.t, q.team, q.x, q.z); out.push(q); } if (out.length) stack.push(out); }
  pal(); hud();
}
function showIntro(b){
  $('iYear').textContent = yearTxt(b.year) + (b.era ? '  -  ' + t('era.' + b.era + '.name') : '');
  $('iName').textContent = t('battle.' + b.id + '.name');
  $('iFlags').innerHTML = flagImg(b.sides[0]) + flagImg(b.sides[1]);
  const geo = (STRINGS[lang] || {})['battle.' + b.id + '.geo'] || ''; $('iGeo').textContent = geo || t('battle.' + b.id + '.sum');
  $('iCmd').textContent = b.free ? '-' : fname(b.sides[0]) + ': ' + t('battle.' + b.id + '.cmd0') + '  -  ' + fname(b.sides[1]) + ': ' + t('battle.' + b.id + '.cmd1');
  $('iTip').textContent = t('battle.' + b.id + '.tip');
  show('intro', true);
}
$('iGo').onclick = () => show('intro', false);
function pal(){
  const f = S.fac[side];
  const bar = (lab, v, mx) => `<em>${esc(t(lab))}</em><i style="--w:${Math.max(3, Math.min(100, Math.round(v/mx*100)))}%"></i>`;
  $('pal').innerHTML = cur.units.map(k => { const st = stats(k, side);
    const sts = UD[k].fixed ? '' : `<span class="sts">${bar('ui.hp', st.hp, 700)}${bar('ui.atk', st.support ? 0 : st.dmg/st.cd*(st.splash ? 2 : 1), 45)}${bar('ui.spd', st.spd, 6)}${bar('ui.rng', st.rng, 30)}</span>`;
    return `<button class="${k === sel ? 'on' : ''}${UD[k].cost > gold ? ' no' : ''}" data-k="${k}"><b>${esc(uname(k, f))}</b><span>${cur.free ? esc(t('ui.free')) : esc(t('ui.cost', {n:UD[k].cost}))}</span><small>${esc(t('unit.' + k + '.desc'))}</small>${sts}</button>`; }).join('');
}
function hud(){
  $('gold').textContent = cur.free ? t('ui.goldInf') : t('ui.gold', {n:gold});
  const dep = phase === 'deploy';
  [0,1].forEach(i => {
    const n = dep ? total(i) : fighting(i), base = dep ? Math.max(n,1) : Math.max(start[i],1);
    const bar = $(i ? 'barB' : 'barA'); bar.style.width = (dep ? 100 : n/base*100) + '%'; bar.style.background = hex(TC[i][0]);
    $(i ? 'cntB' : 'cntA').innerHTML = flagImg(S.fac[i]) + '<b>' + esc(fname(S.fac[i])) + ' ' + n + '</b>';
  });
}
function nearUnit(px, pz, f, r){ let b = null, bd = r*r; for (const u of S.units){ if (!f(u)) continue; const d = (u.x-px)**2 + (u.z-pz)**2; if (d < bd){ bd = d; b = u; } } return b; }
function removeOne(u){
  for (let bi = stack.length - 1; bi >= 0; bi--){ const bt = stack[bi], qi = bt.findIndex(q => q.team === u.team && q.t === u.type && Math.abs(q.x - u.x) < .01 && Math.abs(q.z - u.z) < .01); if (qi >= 0){ bt.splice(qi, 1); if (!bt.length) stack.splice(bi, 1); break; } }
  detach(u); S.units.splice(S.units.indexOf(u), 1); if (gold !== Infinity) gold += u.s.cost;
  emit(DU, u.x, .3, u.z, 5, 0xb8a27e, 2, .5, .6, -.2); snd.thud(); pal(); hud();
}
function canPlace(px, pz){ const zmin = side ? -27 : 3, zmax = side ? -3 : 27, bx = Math.min(36, S.bx - 2); return Math.abs(px) <= bx && pz >= zmin && pz <= zmax; }
function paintAt(x, y){
  if (!paint || !sel || !groundHit(x, y)) return;
  const s = UD[sel], sp = s.r*2 + (s.fixed ? .02 : .45);
  if (!canPlace(hp.x, hp.z)) return;
  if (paint.last && Math.hypot(hp.x - paint.last.x, hp.z - paint.last.z) < sp) return;
  if (nearUnit(hp.x, hp.z, u => u.team === side && !u.s.cmd, s.r + .3)) return;
  if (gold < s.cost){ if (!paint.warned){ paint.warned = true; toast(t('ui.noEnough')); } return; }
  if (S.units.filter(u => u.team === side).length >= C('maxUnits')){ if (!paint.warned){ paint.warned = true; toast(t('ui.limit')); } return; }
  gold -= s.cost; spawn(sel, side, hp.x, hp.z); paint.batch.push({t:sel, team:side, x:hp.x, z:hp.z}); paint.last = {x:hp.x, z:hp.z};
  emit(DU, hp.x, .3, hp.z, 3, 0xb8a27e, 2, .5, .5, -.2); if (paint.batch.length % 3 === 1) snd.thud();
  $('gold').textContent = cur.free ? t('ui.goldInf') : t('ui.gold', {n:gold});
}
function onTap(x, y){
  if (phase === 'fight' || phase === 'slow'){
    if (!groundHit(x, y)) return;
    const u = nearUnit(hp.x, hp.z, o => fighter(o) && !o.s.fixed, 3);
    if (u){ folU = u; setCam('follow'); } else if (camMode === 'follow') setCam('free');
    return;
  }
  if (phase !== 'deploy' || !sel) return;
  if (!groundHit(x, y)) return;
  const own = nearUnit(hp.x, hp.z, u => u.team === side && !u.s.cmd && UD[u.type].cost > 0, .8);
  if (own){ removeOne(own); return; }
  const zmin = side ? -22 : 3, zmax = side ? -3 : 22;
  if (Math.abs(hp.x) > 28 || hp.z < zmin || hp.z > zmax){ toast(side ? t('ui.zoneEnemy') : t('ui.zone')); return; }
  const s = UD[sel], n = row ? 5 : 1, sp = s.r*2 + (s.fixed ? .02 : .45), out = [];
  if (S.units.filter(u => u.team === side).length + n > C('maxUnits')){ toast(t('ui.limit')); return; }
  for (let i = 0; i < n; i++){
    if (gold < s.cost){ if (!out.length) toast(t('ui.noEnough')); break; }
    const px = Math.max(-28, Math.min(28, hp.x + (i - (n-1)/2)*sp));
    gold -= s.cost; spawn(sel, side, px, hp.z); out.push({t:sel, team:side, x:px, z:hp.z});
  }
  if (out.length){ stack.push(out); emit(DU, hp.x, .3, hp.z, 6, 0xb8a27e, 2, .5, .7, -.2); snd.thud(); }
  pal(); hud();
}
function removeUnits(batch){
  for (const q of batch){
    const i = S.units.findIndex(u => u.team === q.team && u.type === q.t && Math.abs(u.x - q.x) < .01 && Math.abs(u.z - q.z) < .01);
    if (i >= 0){ const u = S.units[i]; detach(u); S.units.splice(i, 1); if (gold !== Infinity) gold += u.s.cost; }
  }
}
// yedek kuvvet: dagitimdan kalan altin + ganimetle savas sirasinda takviye cagir
let rsvDirty = false, eRsv = false;
const rsvSize = ty => { const s = UD[ty]; return s.ship || s.cost >= 50 || ty === 'mehter' ? 1 : s.mount ? 3 : 5; };
function renderRsv(){
  const list = cur.free ? [] : cur.units.filter(k => !UD[k].fixed);
  $('rsv').innerHTML = list.map(k => { const n = rsvSize(k), c = UD[k].cost*n; return `<button data-r="${k}"${gold < c ? ' class="no"' : ''}><b>${esc(uname(k, S.fac[0]))}${n > 1 ? ' x' + n : ''}</b><small>${c}</small></button>`; }).join('');
  show('rsv', list.length > 0 && (phase === 'fight' || phase === 'slow'));
}
$('rsv').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || phase !== 'fight') return; const k = b.dataset.r, n = rsvSize(k), c = UD[k].cost*n;
  if (gold < c){ toast(t('ui.noGold')); return; }
  gold -= c; const before = total(0), bx = Math.min(24, (S.bx || 40) - 4), x = Math.max(-bx, Math.min(bx, ctlU ? ctlU.x : 0)), z = cur.naval ? 30 : 32;
  form(0, k, n, Math.min(n, 5), x, z); start[0] += total(0) - before; rsvN++; if (rsvN >= 3) ach('yedek');
  emit(DU, x, .3, z, 10, 0xb8a27e, 3, 1, .8, -.2); snd.trumpet(); toast(t('ui.rsvCome', {u:uname(k, S.fac[0])})); renderRsv(); hud();
});
function fight(){
  if (!fighting(0)){ toast(t('ui.placeFirst')); return; }
  if (!fighting(1)){ toast(t('ui.needEnemy')); return; }
  snap = stack.map(b => b.map(q => ({...q}))); start = [total(0), total(1)];
  speed = 1; markSpeed(); slow = 1; routN = 0; S.order = ['auto','auto']; document.querySelectorAll('[data-o]').forEach(b => b.classList.toggle('on', b.dataset.o === 'auto')); setPhase('fight');
  snd.trumpet(); if (!cur.naval){ snd.cry(0, 9); setTimeout(() => snd.cry(1, 9), 650); } ships = 0; rsvN = 0; mkN = 0;
  hud(); renderRsv();
}
function finish(){
  const win = fighting(0) > 0, T = $('rT');
  const stand = i => total(i) - S.dead[i] - S.fled[i];
  if (cur.free){ T.textContent = t('ui.wins', {name:fname(S.fac[win ? 0 : 1])}); T.className = ''; }
  else { T.textContent = win ? t('ui.victory') : t('ui.defeat'); T.className = win ? '' : 'l'; }
  $('rS').textContent = t('ui.result', {a:fname(S.fac[0]), as:stand(0), at:start[0], af:S.fled[0], b:fname(S.fac[1]), bs:stand(1), bt:start[1], bf:S.fled[1]});
  const rw = $('rW'); rw.innerHTML = '';
  let nextOk = false;
  if (win && !cur.free){
    const r = ST.recordWin(cur.id, stand(0)/Math.max(1, start[0]));
    if (r.stars >= 3) ach('kayipsiz'); if (Object.keys(SAVE.won).length >= 10) ach('sefer10');
    if (cur.era && BATTLES.filter(x => x.era === cur.era).every(x => SAVE.won[x.id])) ach('cag');
    if (cur.daily){ SAVE.daily = SAVE.daily || {}; if (!SAVE.daily[cur.daily]){ SAVE.daily[cur.daily] = 1; ST.addHonor(150); r.honorGained += 150; ach('gunluk'); } }
    addXp(20 + r.stars*5 + kills);
    rw.innerHTML = starsHtml(r.stars) + ' ' + esc(t('ui.reward', {stars:r.stars, honor:r.honorGained})) + (r.first ? ' <small>(' + esc(t('ui.firstWin')) + ')</small>' : '');
    const nb = cur.daily ? null : BATTLES[BATTLES.indexOf(cur) + 1]; nextOk = !!(nb && nb.era === cur.era && unlocked(nb).ok);
  }
  show('rNext', nextOk);
  if (kills > 0) $('rS').textContent += '  ' + t('ui.yourKills', {n:kills});
  const note = t('battle.' + cur.id + '.note'); $('rN').textContent = note; show('rN', !!note);
  if (!win && !cur.free && kills) addXp(kills);
  (win || cur.free) ? snd.win() : snd.lose();
  setPhase('end');
}
function markSpeed(){ document.querySelectorAll('#fig [data-s]').forEach(b => b.classList.toggle('on', +b.dataset.s === speed)); }
const starsHtml = n => '<span class="st">' + [0,1,2].map(i => `<i class="${i < n ? 'f' : ''}"></i>`).join('') + '</span>';

/* ---------- menu, kilitler, magaza ---------- */
function unlocked(b){
  if (b.free || (SAVE.won[b.id] && !b.premium)) return {ok:true};
  if (b.premium && !ST.packOpen(b.era)) return {ok:false, pack:true, why:t('ui.lockedPack', {name:t('product.pack_' + b.era + '.name')})};
  if (ST.test()) return {ok:true};
  const path = BATTLES.filter(x => x.era === b.era && (!x.premium || ST.packOpen(x.era))), i = path.indexOf(b);
  if (i > 0 && !SAVE.won[path[i-1].id]) return {ok:false, why:t('ui.lockedPrev')};
  return {ok:true};
}
function card(b){
  const i = BATTLES.indexOf(b), u = unlocked(b), sc = SAVE.stars[b.id] || 0;
  const tags = (b.premium ? '<span class="pt">' + esc(t('ui.premium')) + '</span>' : '') + (b.big ? '<span class="pt big">' + esc(t('ui.big')) + '</span>' : '');
  return `<button class="bt${u.ok ? '' : ' locked'}" data-i="${i}"><span class="y">${esc(yearTxt(b.year))}<small>${esc(t('ui.diff' + b.diff))}</small><span class="fl">${flagImg(b.sides[0])}${flagImg(b.sides[1])}</span>${b.free ? '' : starsHtml(sc)}</span>`
    + `<span><b>${esc(t('battle.' + b.id + '.name'))}</b>${tags}<span class="sd">${esc(t('battle.' + b.id + '.lead'))}</span><p>${esc(t('battle.' + b.id + '.sum'))}</p>${u.ok ? '' : '<span class="lk">' + esc(u.why) + '</span>'}</span></button>`;
}
/* ---------- ilerleme: rutbe, nisanlar, gunun savasi (FOMO yok: kacirmanin cezasi yok) ---------- */
const RANKS = [0, 40, 120, 260, 480, 800, 1250, 1900, 2800];
const rankOf = xp => { let r = 0; while (r + 1 < RANKS.length && xp >= RANKS[r + 1]) r++; return r; };
function addXp(n){
  const r0 = rankOf(SAVE.xp || 0); SAVE.xp = (SAVE.xp || 0) + n; const r1 = rankOf(SAVE.xp);
  if (r1 > r0){ ST.addHonor(60); ann(t('rank.' + r1), 'rk'); toast(t('ui.rankUp', {r:t('rank.' + r1)})); if (r1 >= 4) ach('rutbe'); }
  ST.save();
}
const ACH = ['ilkkan','kasap','seri','komutan','filavci','devavci','kaptan','nara','yedek','kayipsiz','sefer10','cag','gunluk','rutbe'];
function ach(id){
  SAVE.ach = SAVE.ach || {}; if (SAVE.ach[id]) return; SAVE.ach[id] = Date.now(); ST.addHonor(40);
  setTimeout(() => { ann(t('ach.' + id), 'ac'); toast(t('ui.achGot', {name:t('ach.' + id)})); snd.win(); }, 300);
}
let annT = 0;
function ann(text, cls){ const el = $('ann'); el.textContent = text; el.className = 'v ' + (cls || ''); clearTimeout(annT); annT = setTimeout(() => el.className = '', 1500); }
function dayKey(){ const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
function dailyBattle(){
  const k = dayKey(); let h = 2166136261; for (const ch of k){ h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  const pool = BATTLES.filter(b => !b.free && unlocked(b).ok); if (!pool.length) return null;
  const b = pool[h % pool.length], mod = ['az','kalabalik','moral','sis'][(h >>> 8) % 4];
  const d = Object.assign({}, b, {daily:k, dmod:mod, env:Object.assign({}, b.env), mods:JSON.parse(JSON.stringify(b.mods || {})), enemy:b.enemy.map(e => e.slice())});
  if (mod === 'az') d.gold = Math.round(b.gold*.8);
  if (mod === 'kalabalik') d.enemy = d.enemy.map(e => { const n = Math.max(1, Math.round(e[1]*1.25)); return [e[0], n, Math.max(e[2], Math.ceil(n/Math.ceil(e[1]/e[2]))), e[3], e[4]]; });
  if (mod === 'moral'){ d.mods[1] = Object.assign({}, d.mods[1], {morale:125}); }
  if (mod === 'sis') d.env.fog = 1;
  return d;
}
function renderAch(){
  const got = SAVE.ach || {}, r = rankOf(SAVE.xp || 0), nx = RANKS[r + 1];
  $('aRank').innerHTML = '<b>' + esc(t('rank.' + r)) + '</b> ' + (nx ? esc(t('ui.xp', {a:SAVE.xp || 0, b:nx})) : '') + '<span class="xpb"><i style="width:' + (nx ? ((SAVE.xp - RANKS[r])/(nx - RANKS[r])*100).toFixed(0) : 100) + '%"></i></span>';
  $('aList').innerHTML = ACH.map(id => `<div class="ach${got[id] ? ' on' : ''}"><b>${esc(t('ach.' + id))}</b><p>${esc(t('ach.' + id + '.d'))}</p></div>`).join('');
}
function renderMenu(){
  $('mHonor').textContent = t('ui.honor', {n:SAVE.honor});
  { const r = rankOf(SAVE.xp || 0), got = Object.keys(SAVE.ach || {}).length; $('bAch').textContent = t('rank.' + r) + '  -  ' + t('ui.achN', {n:got, m:ACH.length}); }
  const groups = window.DATA.ERAS.map(e => ({e, list:BATTLES.filter(b => b.era === e)})).concat([{e:'serbest', list:BATTLES.filter(b => b.free)}]);
  const open = SAVE.openEra === undefined ? 'osmanli' : SAVE.openEra;
  $('list').innerHTML = groups.map(g => { const won = g.list.filter(b => SAVE.won[b.id]).length, on = g.e === open;
    return `<button class="erab${on ? ' open' : ''}" data-era="${g.e}"><b>${esc(t('era.' + g.e + '.name'))}</b><small>${esc(g.e === 'serbest' ? t('battle.serbest.lead') : t('era.' + g.e + '.desc'))}</small><span class="pg"><i>${g.list.length}</i>${g.e === 'serbest' ? '' : esc(t('ui.won', {n:won, m:g.list.length}))}</span></button>`
      + (on ? `<div class="elist">${g.list.map(card).join('')}</div>` : ''); }).join('');
  const d = dailyBattle();
  if (d){ const done = SAVE.daily && SAVE.daily[d.daily];
    $('list').insertAdjacentHTML('afterbegin', `<button class="bt daily" data-daily="1"><span class="y">${esc(t('ui.daily'))}<span class="fl">${flagImg(d.sides[0])}${flagImg(d.sides[1])}</span></span><span><b>${esc(t('battle.' + d.id + '.name'))}</b><span class="pt">${esc(t('dmod.' + d.dmod))}</span><p>${esc(done ? t('ui.dailyDone') : t('ui.dailyTxt'))}</p></span></button>`); }
}
function renderShop(){
  $('sHonor').textContent = t('ui.honor', {n:SAVE.honor}); show('sTest', ST.test());
  const colorOn = id => SAVE.color === id, list = [];
  for (const p of ST.PRODUCTS){
    const own = ST.owns(p.id); let btn = '';
    if (p.kind === 'cosmetic' && own){
      const on = p.slot === 'gold' ? SAVE.gold : colorOn(p.id);
      btn = `<button data-eq="${p.id}" class="${on ? 'on' : ''}">${esc(on ? t('store.equipped') : t('store.equip'))}</button>`;
    } else if (own) btn = `<button disabled>${esc(t('store.owned'))}</button>`;
    else {
      if (p.honor != null) btn += `<button data-hon="${p.id}"${SAVE.honor < p.honor ? ' class="no"' : ''}>${esc(t('store.openHonor', {n:p.honor}))}</button>`;
      if (ST.canBuy(p.id)) btn += `<button data-buy="${p.id}" class="go">${esc(t('store.buy'))}</button>`;
    }
    const pr = ST.price(p.id), ptag = own ? '' : pr ? esc(t('store.price', {p:pr})) : p.sample && !ST.native() ? esc(t('store.sample', {p:p.sample})) : '';
    list.push(`<div class="pr"><b>${esc(t('product.' + p.id + '.name'))}</b><p>${esc(t('product.' + p.id + '.desc'))}</p>${ptag ? '<span class="tag">' + ptag + '</span>' : ''}<div class="row">${btn}</div></div>`);
  }
  if (SAVE.color) list.unshift(`<div class="pr"><div class="row"><button data-eq="none">${esc(t('store.history'))}</button></div></div>`);
  $('sList').innerHTML = list.join('');
}
$('sList').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.hon){ if (ST.spendHonor(b.dataset.hon)) toast(t('store.done')); else toast(t('store.noHonor')); }
  else if (b.dataset.buy){ b.disabled = true; const r = await ST.buy(b.dataset.buy); if (r.ok) toast(t('store.done')); else if (r.reason === 'nobilling') toast(t('store.noBilling')); else if (r.reason === 'error') toast(t('store.error')); }
  else if (b.dataset.eq){
    const id = b.dataset.eq;
    if (id === 'none') SAVE.color = null;
    else if (ST.prod(id).slot === 'gold') SAVE.gold = !SAVE.gold;
    else SAVE.color = SAVE.color === id ? null : id;
    ST.save();
  }
  renderShop(); renderMenu();
});
const qBtn = () => { $('bQual').textContent = t('ui.quality', {q:t('ui.q' + qual)}); };
$('bQual').onclick = () => { qual = (qual + 1) % 4; SAVE.quality = qual; ST.save(); applyQuality(); qBtn(); load(cur); };
$('bStore').onclick = () => { renderShop(); show('shop', true); };
$('bAch').onclick = () => { renderAch(); show('achm', true); };
$('aClose').onclick = () => show('achm', false);
$('sClose').onclick = () => show('shop', false);
// gizlilik politikasi uygulamanin icinde (magazalar bunu ister); metin strings.js icinde, ag baglantisi yok
$('bPriv').onclick = () => { $('pText').innerHTML = t('privacy.body').split('\n\n').map(x => '<p>' + esc(x) + '</p>').join(''); show('privm', true); };
$('pClose').onclick = () => show('privm', false);
$('sRestore').onclick = async () => { const r = await ST.restore(); toast(r.ok ? t('store.done') : t('store.noBilling')); renderShop(); };

$('list').addEventListener('click', e => {
  const eb = e.target.closest('.erab');
  if (eb){ SAVE.openEra = SAVE.openEra === eb.dataset.era ? null : eb.dataset.era; ST.save(); renderMenu(); const n = document.querySelector(`.erab[data-era="${eb.dataset.era}"]`); if (n) n.scrollIntoView({block:'start', behavior:'smooth'}); return; }
  const b = e.target.closest('.bt'); if (!b) return; audioInit();
  if (b.dataset.daily){ const d = dailyBattle(); if (d){ load(d); camReset(); setPhase('deploy'); showIntro(d); toast(t('dmod.' + d.dmod)); } return; }
  const bt = BATTLES[+b.dataset.i], u = unlocked(bt);
  if (!u.ok){ toast(u.why); if (u.pack){ renderShop(); show('shop', true); } return; }
  load(bt); camReset(); setPhase('deploy'); showIntro(bt);
});
document.querySelectorAll('[data-lang]').forEach(b => b.onclick = () => { lang = b.dataset.lang; SAVE.lang = lang; ST.save(); applyLang(); renderMenu(); });
$('pal').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; sel = b.dataset.k; pal(); });
$('bMode').onclick = () => { row = !row; $('bMode').textContent = row ? t('ui.row') : t('ui.single'); $('bMode').classList.toggle('on', row); };
$('bUndo').onclick = () => { const b = stack.pop(); if (b){ removeUnits(b); pal(); hud(); } };
$('bClear').onclick = () => { while (stack.length) removeUnits(stack.pop()); pal(); hud(); };
$('bTeam').onclick = () => { side = 1 - side; $('bTeam').textContent = t('ui.side', {name:fname(S.fac[side])}); zone.material.color.setHex(TC[side][0]); placeZone(side ? -15 : 15); pal(); };
$('bGo').onclick = fight;
const toMenu = () => { load(BID('malazgirt')); camReset(); setPhase('menu'); };
$('bMenu').onclick = toMenu; $('rMenu').onclick = toMenu;
document.addEventListener('pointerdown', () => audioInit(), {capture:true});
$('bMute').onclick = () => { muted = !muted; if (AC) master.gain.value = muted ? 0 : MVOL; SAVE.muted = muted; ST.save(); applyLang(); $('bMute').classList.toggle('on', muted); };
document.querySelectorAll('#fig [data-s]').forEach(b => b.onclick = () => { speed = +b.dataset.s; markSpeed(); });
const redo = () => { load(cur, snap); setPhase('deploy'); };
$('bRe').onclick = redo; $('rEdit').onclick = redo;
$('rSame').onclick = () => { load(cur, snap); setPhase('deploy'); fight(); };
$('rNext').onclick = () => { const nb = BATTLES[BATTLES.indexOf(cur) + 1]; load(nb); camReset(); setPhase('deploy'); };

/* ---------- mobil uygulama kancalari (native.js cagirir) ---------- */
// Android geri tusu: acik pencereyi kapatir, savastan menuye doner (savasta iki kez basmak gerekir).
// false donerse native.js uygulamayi arka plana alir.
let backT = 0;
function goBack(){
  for (const id of ['privm', 'achm', 'shop', 'intro']) if (!$(id).classList.contains('hide')){ show(id, false); return true; }
  if (phase === 'menu') return false;
  if ((phase === 'fight' || phase === 'slow') && performance.now() - backT > 2000){ backT = performance.now(); toast(t('ui.backAgain')); return true; }
  toMenu(); return true;
}
// uygulama arka plana gecince ses durur, one gelince devam eder
function appPause(){ try { if (AC && AC.state === 'running') AC.suspend(); } catch(e){} }
function appResume(){ try { if (AC && AC.state === 'suspended' && !document.hidden) AC.resume(); } catch(e){} clock.getDelta(); }
document.addEventListener('visibilitychange', () => document.hidden ? appPause() : appResume());
// magaza fiyatlari ya da geri yuklenen satin alimlar sonradan gelirse ekrani tazele
function appRefresh(){ if (!$('shop').classList.contains('hide')) renderShop(); if (phase === 'menu') renderMenu(); }
window.TSGame = {back:goBack, pause:appPause, resume:appResume, refresh:appRefresh};

/* ---------- dongu ---------- */
const clock = new THREE.Clock();
let lastDraw = 0, perfAcc = 0, perfN = 0;
// bir birligin butun parcalarinin matrislerini yazar (CPU'da, GPU'ya tek seferde gider)
function drawUnits(dt, rdt, tm){
  let ns = 0;
  for (const T of TPL.values()){
    const U = T.units, P = T.parts;
    for (let i = 0; i < U.length; i++){
      const u = U[i];
      if (u.hidden){ for (const p of P) p.mesh.setMatrixAt(i, HID); continue; }
      const dead = !u.alive, fixed = u.s.fixed;
      let la = 0, armX = T.rest, armZ = 0, barZ = 0, bob = 0;
      if (!dead && !fixed){
        const moving = u.mv > 0 && !u.air;
        u.walk += ((moving ? 1 : 0) - u.walk)*Math.min(1, rdt*8);
        if (moving) u.ph += dt*u.mv*(u.type === 'fil' ? 1.2 : 2.4);
        la = Math.sin(u.ph)*u.walk; bob = Math.abs(la)*.07;
        if (moving && T.type === 'araba') u.whr += dt*u.mv*2.2;
        const k = u.at > 0 ? Math.sin((1 - u.at/.32)*Math.PI) : 0;
        if (u.rout) armX = -2.8;
        else if (T.an === 'swing') armX = T.rest - k*1.9 + (k ? 0 : la*.35);
        else if (T.an === 'thrust') armZ = k*.5;
        else if (T.an === 'bow') armX = T.rest + k*.2;
        else if (T.an === 'gun') armX = T.rest - k*.35;
        else if (T.an === 'drum') armX = T.rest - Math.abs(Math.sin(tm*7 + u.ph))*.8;
        barZ = -k*.4;
        u.pop = Math.max(0, u.pop - rdt);
      }
      let gy = T.ship ? 0 : hY(u.x, u.z);
      if (T.ship){ if (dead){ gy = -u.sink*.9; } else gy = Math.sin(tm*1.6 + u.ph)*.08; }
      _q.setFromAxisAngle(YAX, u.face); _r.compose(_t.set(u.x, u.y + gy, u.z), _q, _s.setScalar(T.scale*(T.ship || u.s.fixed ? 1 : VIS)));
      if (T.ship && !dead){ let df = u.face - (u.pf == null ? u.face : u.pf); df = Math.atan2(Math.sin(df), Math.cos(df)); u.pf = u.face;
        u.helm = (u.helm || 0) + (Math.max(-1.5, Math.min(1.5, df/Math.max(rdt, .001))) - (u.helm || 0))*Math.min(1, rdt*3);
        if (u.mv > .3 && Math.random() < rdt*6*Q.part){ const L2 = T.helm ? T.helm.L*.5*T.scale : 2, sx = Math.sin(u.face), sz = Math.cos(u.face); emit(SP, u.x - sx*L2, .05, u.z - sz*L2, 2, 0xf4f8fa, 1.2, .4, .9, 2); emit(SP, u.x + sx*L2*1.1, .05, u.z + sz*L2*1.1, 1, 0xffffff, 1.5, .6, .5, 3); } }
      // hasarli gemi: guverteden duman, agir hasarda alev; batarken kopuk
      if (T.ship && !dead && u.hp < u.s.hp*.65){ const dm = 1 - u.hp/u.s.hp, sc = T.scale;
        if (Math.random() < rdt*Q.part*dm*6) emit(DU, u.x + rr(-1.2, 1.2)*sc, 2.2*sc, u.z + rr(-1.2, 1.2)*sc, 1, 0x3e3a36, .5, 1.5, 2.8, -.9);
        if (dm > .6 && Math.random() < rdt*Q.part*5) emit(SP, u.x + rr(-.8, .8)*sc, 1.5*sc, u.z + rr(-.8, .8)*sc, 1, Math.random() < .5 ? 0xff8a2a : 0xffc24a, .7, 1.8, .45, -1.5); }
      if (T.ship && dead && (u.sink || 0) < 3 && Math.random() < rdt*Q.part*8) emit(DU, u.x + rr(-1.5, 1.5), .1, u.z + rr(-1.5, 1.5), 1, 0xeef4f6, 1.2, .5, 1.2, .5);
      if (T.ship){ if (dead) _e.set((u.sink || 0)*.1, 0, (u.sink || 0)*.22); else _e.set(Math.sin(tm*1.1 + u.ph*1.7)*.03, 0, Math.sin(tm*1.3 + u.ph)*.05 - (u.helm || 0)*.07); }
      else if (dead){ if (u.s.mount || u.type === 'top') _e.set(0, 0, -u.rx); else _e.set(u.rx, 0, 0); }
      else if (!fixed){ const w = u.walk || 0, mnt = u.s.mount;
        // yumusak beden hareketi: kosarken one egilme ve yalpalama, atta dortnal inip kalkma, dururken nefes
        _e.set(mnt ? Math.sin(u.ph*2)*.045*w : w*.09 + (u.at > 0 ? .06 : 0), 0, mnt ? 0 : Math.sin(u.ph)*.035*w);
        bob += mnt ? Math.abs(Math.sin(u.ph*2))*.06*w : (1 - w)*Math.sin(tm*2.2 + u.ph)*.012; }
      else _e.set(0, 0, 0);
      _q.setFromEuler(_e); _bm.compose(_t.set(0, bob, 0), _q, _s.setScalar(1 + u.pop*.9)); _r.multiply(_bm);
      for (const p of P){
        if (p.kind === 'static'){ p.mesh.setMatrixAt(i, _r); continue; }
        _e.copy(p.rot); _t.copy(p.pos);
        switch (p.kind){
          case 'arm': _e.x = armX; _t.z += armZ; break;
          case 'armL': _e.x += dead || fixed ? 0 : -la*.55 + (1 - (u.walk || 0))*Math.sin(tm*1.3 + u.ph)*.04; break;
          case 'legL': _e.x = la*.7; break;
          case 'legR': _e.x = -la*.7; break;
          case 'h0': case 'h3': _e.x = la*.8; break;
          case 'h1': case 'h2': _e.x = -la*.8; break;
          case 'wh': _e.x = u.whr; break;
          case 'bar': _t.z += barZ; break;
          case 'helm': if (T.helm && T.helm.axis === 'y') _e.y += (u.helm || 0)*.45; else _e.z += (u.helm || 0)*2.2; break;
        }
        _q.setFromEuler(_e); _pm.compose(_t, _q, p.scl || ONE);
        _m.multiplyMatrices(_r, p.pw).multiply(_pm); p.mesh.setMatrixAt(i, _m);
      }
      if (!dead && T.shadow > 0 && ns < SHCAP){ _m.compose(_t.set(u.x, gy + .05, u.z), SHQ, _s.setScalar(T.shadow*1.15)); shadows.setColorAt(ns, SHC[u.team]); shadows.setMatrixAt(ns++, _m); }
      if (u.label){ u.label.visible = phase !== 'menu' && u.alive && povUnit() !== u; u.label.position.set(u.x, u.y + gy + (T.ship ? 7 : 4.2)*T.scale, u.z); }
    }
    for (const p of P){ p.mesh.count = U.length; p.mesh.instanceMatrix.needsUpdate = true; }
  }
  shadows.count = ns; shadows.instanceMatrix.needsUpdate = true; if (shadows.instanceColor) shadows.instanceColor.needsUpdate = true;
}
function frame(now){
  requestAnimationFrame(frame);
  if (Q.cap30 && now - lastDraw < 30) return;      // dusuk kalitede 30 fps: pil ve isi icin
  lastDraw = now;
  const rdt = Math.min(clock.getDelta(), .05);
  // otomatik kalite: 2 sn boyunca ortalama 33 fps altindaysa bir kademe dusur
  if (!qual && phase !== 'menu'){ perfAcc += rdt; perfN++; if (perfAcc > 2){ const avg = perfAcc/perfN; perfAcc = 0; perfN = 0; if (avg > .03 && autoLevel > 1){ autoLevel--; applyQuality(); } } }
  sb = Math.min(sb + rdt*40, 6); vb = Math.min(vb + rdt*4.5, 3); ambient(rdt, phase === 'fight' || phase === 'slow');
  stopT -= rdt; cineT -= rdt;
  const dt = rdt*speed*slow*(stopT > 0 ? .06 : 1)*(cineT > 0 ? .3 : 1);
  if (fovK > .05 || cam.fov !== 50){ fovK *= Math.max(0, 1 - rdt*5); const f = 50 + fovK; if (Math.abs(cam.fov - f) > .01){ cam.fov = f; cam.updateProjectionMatrix(); } }
  if (rsvDirty && (phase === 'fight' || phase === 'slow')){ rsvDirty = false; renderRsv(); hud(); }
  if (phase === 'fight' || phase === 'slow' || phase === 'end'){
    const n = dt > .025 ? 2 : 1; for (let i = 0; i < n; i++) step(dt/n);
    if (phase === 'fight'){
      fightT += dt;
      const w = cur.waves && cur.waves[waveI];
      if (!eRsv && !cur.free && !cur.waves && fightT > 32 && fighting(1) > 0 && C('enemyReserve') > 0){
        eRsv = true; const e = cur.enemy.filter(q => !UD[q[0]].fixed).sort((a, b) => b[1] - a[1])[0];
        if (e){ const n = Math.max(1, Math.round(e[1]*C('enemyReserve'))), before = total(1); form(1, e[0], n, Math.min(n, e[2]), 0, cur.naval ? -30 : -34); start[1] += total(1) - before; toast(t('ui.enemyRsv')); snd.trumpet(); }
      }
      if (w && fightT >= w.t){
        if (w.flip){ // tarihteki saf degistirme: dusman birlikleri oyuncunun safina gecer
          const pool = S.units.filter(u => u.team === 1 && u.alive && !u.rout && fighter(u) && !u.s.cmd && (!w.ftype || u.type === w.ftype)).sort((a, b) => b.x - a.x).slice(0, w.flip);
          for (const u of pool){ detach(u); u.team = 0; u.mor = 110; u.face += Math.PI; u.tgt = null; attach(u); emit(SP, u.x, 1.6, u.z, 6, 0xfff2b0, 3, 2, .5, 6); }
          start[1] -= pool.length; start[0] += pool.length; shake = Math.max(shake, .3); buzz([60,40,60]);
        } else { const tm = w.team || 1, before = total(tm); for (const [ty,n,c,x,z] of w.units) form(tm, ty, n, c, x, z); start[tm] += total(tm) - before; }
        waveI++; toast(w.msg ? t('battle.' + cur.id + '.wave') : t('ui.wave')); snd.trumpet();
      }
    }
    if (phase === 'fight' && fightT > 180){ const a0 = fighting(0)/Math.max(1,start[0]), a1 = fighting(1)/Math.max(1,start[1]); for (const u of S.units) if (u.team === (a0 >= a1 ? 1 : 0) && fighter(u)){ u.rout = true; u.mor = 0; } }
    if (phase === 'fight' && (!fighting(0) || (!fighting(1) && !(cur.waves && waveI < cur.waves.length && !cur.waves[waveI].flip && fightT > cur.waves[waveI].t - 8)))){ phase = 'slow'; slow = C('endSlowmo'); slowT = C('endSlowTime'); }
    if (phase === 'slow'){ slowT -= rdt; if (slowT <= 0){ slow = 1; finish(); } }
    if ((barT -= rdt) <= 0){ barT = .2; hud(); }
    routT -= rdt; if (routN >= 4 && routT <= 0 && phase === 'fight'){ toast(t('ui.rout')); routT = 4; } if (routT <= 0) routN = 0;
    if (phase === 'fight' || phase === 'slow') bands(); else bandsStop();
  }
  if (phase === 'menu' || phase === 'end') O.th += rdt*.06;
  drawUnits(dt, rdt, now/1000);
  let moved = false;
  for (const p of S.proj){
    if (p.done) continue;
    if (p.m){ p.m.position.set(p.x, p.y + hY(p.x, p.z), p.z); if (Math.random() < .5) emit(DU, p.x, p.y, p.z, 1, 0xcfcac0, .3, .2, .7, -.3); }
    else if (p.ai != null){ arrowMatrix(p.ai, p.x, p.y, p.z, p.vx, p.vy, p.vz); moved = true; }
  }
  if (moved) arrows.instanceMatrix.needsUpdate = true;
  if (Q.part > .6 && FIRES.length && Math.random() < .35){ const f = FIRES[Math.random()*FIRES.length|0]; DU.pos && emit(DU, f.x + rr(-.2,.2), 1.4 + f.y - hY(f.x, f.z), f.z, 1, 0x8a8682, .3, 1.6, 3, -.25); }
  FLAGT.value = now/1000;
  waterTex.offset.x += rdt*.012; waterTex.offset.y += rdt*.006;
  upPS(SP, dt); upPS(DU, dt); upSlam(rdt);
  for (const f of fireballs){ if (f.t <= 0) continue; f.t -= dt; const q = 1 - f.t/.55; f.m.scale.setScalar(.5 + q*3.2); f.m.material.opacity = Math.max(0, 1 - q); if (f.t <= 0) f.m.visible = false; }
  for (const tr of tracers){ if (tr.t <= 0) continue; tr.t -= rdt; tr.m.material.opacity = Math.max(0, tr.t/.09); if (tr.t <= 0) tr.m.visible = false; }
  flash.intensity *= Math.max(0, 1 - rdt*7);
  shake *= Math.max(0, 1 - rdt*6); hurt *= Math.max(0, 1 - rdt*2.2); kick *= Math.max(0, 1 - rdt*9);
  fireCd = Math.max(0, fireCd - rdt); if (fireCd === 0) $('bFire').classList.remove('cd');
  if (cryCd > 0){ cryCd = Math.max(0, cryCd - rdt*speed); $('bCry').style.setProperty('--p', (1 - cryCd/25)*100 + '%'); if (cryCd === 0) $('bCry').classList.remove('cd'); }
  if (ctlU){
    if (!ctlU.alive){ toast(ctlU.s.cmd ? t('ui.cmdDead') : t('ui.ctlDead')); hurt = 1; shake = Math.max(shake, .8); buzz([120,60,200]); setCam('free'); }
    else {
      let jx = JOY.x, jy = JOY.y;
      if (KEYS.KeyA || KEYS.ArrowLeft) jx -= 1; if (KEYS.KeyD || KEYS.ArrowRight) jx += 1; if (KEYS.KeyW || KEYS.ArrowUp) jy += 1; if (KEYS.KeyS || KEYS.ArrowDown) jy -= 1;
      if (KEYS.KeyQ) ctlYaw += rdt*1.8; if (KEYS.KeyE) ctlYaw -= rdt*1.8;
      const n = Math.hypot(jx, jy), k = n > 1 ? 1/n : 1; jx *= k; jy *= k;
      const fx = Math.sin(ctlYaw), fz = Math.cos(ctlYaw), rx = -Math.cos(ctlYaw), rz = Math.sin(ctlYaw);
      S.input.mx = fx*jy + rx*jx; S.input.mz = fz*jy + rz*jx;
      S.input.face = n > .15 ? Math.atan2(S.input.mx, S.input.mz) : ctlYaw;
      if ((aimN++ % 3) === 0){ const r = $('aim').getBoundingClientRect(); S.input.aim = groundHit(r.left + r.width/2, r.top + r.height/2) ? {x:hp.x, z:hp.z} : null; }
      $('bFire').classList.toggle('cd', ctlU.cd > 0);
    }
  }
  placeCam(rdt); sky.position.copy(cam.position); sunSpr.position.copy(SUND).multiplyScalar(560).add(cam.position); followSun(); R.render(scene, cam);
}
applyQuality(); resize(); setCam('free'); applyLang(); arrowsReset(); load(BID('malazgirt')); camReset(); setPhase('menu'); requestAnimationFrame(frame);
window.__ts = {camReset:() => camReset(), follow(u){ folU = u; setCam('follow'); }, get ctlU(){ return ctlU; }, cam, audio:{snd, init:audioInit, ctx:() => AC, reset(){ AC = null; for (const k in GLW) delete GLW[k]; }, budget(){ vb = 10; sb = 10; }}, scene, decor, layer, S, R, O, step, fighting, total, load:b => load(b), BATTLES, TPL, BID, setCam, setPhase, fight:() => fight(), H, spawn, form, UD, get phase(){ return phase; }, finish:() => finish()};
}
