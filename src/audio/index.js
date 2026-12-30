// Audio module: procedural Web Audio sound design (no files, except the spoken voices: voices.js). See docs/decisions/audio.md.
import { PERK } from '../gear/perks.js';
import { PHONE } from '../core/device.js';
import { buildSfx, windLoop, rainLoop } from './sounds.js';
import { buildMusic } from './music.js';
import MusicWorker from './music.worker.js?worker&inline';
import { impulseResponse } from './dsp.js';
import { createVoices } from './voices.js';

const LS_MUTED = 'nova.audio.muted', LS_VOL = 'nova.audio.volume', LS_MUS = 'nova.audio.music', LS_VOICE = 'nova.audio.voice';
const MUSIC_GAIN = 0.55, AMB_GAIN = 0.22, ANN_GAIN = 0.75, VOX_GAIN = 1;
const MAX_VOICES = 32;
const lsGet = k => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, String(v)); } catch { /* ignore */ } };

export function createAudio(ctx) {
  const vol0 = parseFloat(lsGet(LS_VOL)), mus0 = parseFloat(lsGet(LS_MUS)), voice0 = parseFloat(lsGet(LS_VOICE));
  const audio = {
    muted: lsGet(LS_MUTED) === '1', volume: Number.isFinite(vol0) ? Math.min(1, Math.max(0, vol0)) : 0.8,
    musicVolume: Number.isFinite(mus0) ? Math.min(1, Math.max(0, mus0)) : 1,
    voiceVolume: Number.isFinite(voice0) ? Math.min(1, Math.max(0, voice0)) : 1,
    ready: false, ac: null, voices: null,
    setMuted(m) { this.muted = !!m; lsSet(LS_MUTED, this.muted ? 1 : 0); applyMaster(); ctx.events?.emit?.('audio:muted', { muted: this.muted }); },
    toggleMute() { this.setMuted(!this.muted); },
    setVolume(v) { this.volume = Math.min(1, Math.max(0, +v || 0)); lsSet(LS_VOL, this.volume); applyMaster(); ctx.events?.emit?.('audio:volume', { volume: this.volume }); },
    setMusicVolume(v) { this.musicVolume = Math.min(1, Math.max(0, +v || 0)); lsSet(LS_MUS, this.musicVolume); if (buses) buses.music.gain.setTargetAtTime(MUSIC_GAIN * this.musicVolume, ac.currentTime, 0.05); ctx.events?.emit?.('audio:music', { volume: this.musicVolume }); },
    setVoiceVolume(v) { this.voiceVolume = Math.min(1, Math.max(0, +v || 0)); lsSet(LS_VOICE, this.voiceVolume); if (buses) { const t = ac.currentTime; buses.ann.gain.setTargetAtTime(ANN_GAIN * this.voiceVolume, t, 0.05); buses.vox.gain.setTargetAtTime(VOX_GAIN * this.voiceVolume, t, 0.05); } },
    play: () => null, playUi: () => null, stinger: () => null, update() {},
  };

  addEventListener('keydown', e => {
    if (e.repeat || (e.key !== 'm' && e.key !== 'M')) return;
    const tg = e.target; if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA')) return;
    audio.toggleMute();
  });

  let ac = null;
  try { const AC = window.AudioContext || window.webkitAudioContext; if (AC) ac = new AC({ latencyHint: 'interactive' }); } catch { ac = null; }
  function applyMaster() { if (!master) return; const g = audio.muted ? 0 : audio.volume; master.gain.setTargetAtTime(g, ac.currentTime, 0.03); }
  let master = null;
  if (!ac) return audio;

  const resume = () => { if (ac.state !== 'running') ac.resume().catch(() => {}); };
  for (const ev of ['pointerdown', 'keydown', 'click', 'touchstart']) addEventListener(ev, resume, { capture: true });

  // ---------------- graph: buses -> (sfx muffle LP) -> master -> compressor -> limiter -> out
  let bank = {}, buses;
  const sfxRate = PHONE ? ac.sampleRate / 2 : ac.sampleRate; // phones: half the memory of the sounds (the reverbs need the rate of the card)
  const toBuffer = a => { const ch = Array.isArray(a) ? a : [a]; const b = ac.createBuffer(ch.length, ch[0].length, sfxRate); ch.forEach((c, i) => b.copyToChannel(c, i)); return b; };
  let windSeed = 99; const makeWindRng = () => { let s = windSeed; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };
  try {
    const sr = ac.sampleRate;
    const raw = buildSfx(sfxRate);
    for (const k in raw) bank[k] = raw[k].map(a => toBuffer(a));
    master = ac.createGain();
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.25;
    const lim = ac.createDynamicsCompressor(); lim.threshold.value = -1.5; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.1;
    master.connect(comp); comp.connect(lim); lim.connect(ac.destination);
    const muffle = ac.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = 20000; muffle.Q.value = 0.7; muffle.connect(master);
    const mk = (dest, g) => { const n = ac.createGain(); n.gain.value = g; n.connect(dest); return n; };
    // duck nodes: gunfire/explosions briefly lower music + ambience so the action stays punchy
    const musicDuck = mk(master, 1), ambDuck = mk(muffle, 1);
    buses = { sfx: mk(muffle, 0.9), ui: mk(master, 0.7), music: mk(musicDuck, MUSIC_GAIN * audio.musicVolume), amb: mk(ambDuck, AMB_GAIN),
      ann: mk(master, ANN_GAIN * audio.voiceVolume), vox: mk(muffle, VOX_GAIN * audio.voiceVolume), muffle, musicDuck, ambDuck };
    bank.wind = [toBuffer(windLoop(sfxRate, makeWindRng()))];
    bank.rain = [toBuffer(rainLoop(sfxRate, makeWindRng()))];
    const ir = impulseResponse(sr); const irb = ac.createBuffer(2, ir[0].length, sr); irb.copyToChannel(ir[0], 0); irb.copyToChannel(ir[1], 1);
    const conv = ac.createConvolver(); conv.buffer = irb; buses.reverb = ac.createGain(); conv.connect(buses.sfx);
    // two acoustics, cross-faded by how enclosed the listener is: the street (long tail, slaps off the façades) and a room
    // (short, dense). Fed by the same sends.
    const irR = impulseResponse(sr, 0.7, 0.16, 11), irRb = ac.createBuffer(2, irR[0].length, sr); irRb.copyToChannel(irR[0], 0); irRb.copyToChannel(irR[1], 1);
    const room = ac.createConvolver(); room.buffer = irRb; room.connect(buses.sfx);
    buses.street = mk(conv, 1); buses.room = mk(room, 0); buses.reverb.connect(buses.street); buses.reverb.connect(buses.room);
    applyMaster();
    audio.ready = true; audio.ac = ac;
  } catch (e) { console.warn('[audio] disabled:', e); return audio; }

  // ---------------- voice pool (2D + 3D chains reused; only the source node is created per play)
  const voices = [];
  for (let i = 0; i < MAX_VOICES; i++) {
    const g = ac.createGain(), f = ac.createBiquadFilter(), send = ac.createGain();
    f.type = 'lowpass'; g.connect(f);
    let panner = null;
    if (i >= 12) { panner = ac.createPanner(); panner.panningModel = PHONE ? 'equalpower' : 'HRTF'; panner.distanceModel = 'inverse'; panner.refDistance = 2.5; panner.rolloffFactor = 1.1; panner.maxDistance = 250; f.connect(panner); }
    const out = panner || f; out.connect(send); send.connect(buses.reverb);
    voices.push({ g, f, send, panner, out, dest: null, src: null, end: 0, start: 0, prio: 0, name: '' });
  }
  const camPos = new ctx.THREE.Vector3(), tmpV = new ctx.THREE.Vector3(), fwd = new ctx.THREE.Vector3();
  function grab(name, is3d, prio, maxSame) {
    const now = ac.currentTime; let free = null, same = 0, oldestSame = null, victim = null;
    for (const v of voices) {
      if (!!v.panner !== is3d) continue;
      if (v.end <= now) { if (!free) free = v; continue; }
      if (v.name === name) { same++; if (!oldestSame || v.start < oldestSame.start) oldestSame = v; }
      if (v.prio <= prio && (!victim || v.prio < victim.prio || (v.prio === victim.prio && v.start < victim.start))) victim = v;
    }
    const v = (maxSame && same >= maxSame) ? oldestSame : (free || victim);
    if (v?.src) { try { v.src.onended = null; v.src.stop(); v.src.disconnect(); } catch { /* ignore */ } v.src = null; }
    return v;
  }
  // opts: pos (Vector3) | null, gain, rate, pitchVar, gainVar, delay, bus, send, lp, prio, max, occlude
  function play(name, o = {}) {
    if (ac.state !== 'running') return null;
    const list = bank[name]; if (!list?.length) return null;
    const buf = list[o.variant != null ? Math.min(list.length - 1, o.variant) : (Math.random() * list.length) | 0];
    const is3d = !!o.pos; const v = grab(name, is3d, o.prio ?? 1, o.max ?? 6); if (!v) return null;
    const now = ac.currentTime, t = now + (o.delay || 0);
    const rate = (o.rate || 1) * (1 + (Math.random() * 2 - 1) * (o.pitchVar ?? 0.04));
    let gain = (o.gain ?? 1) * (1 + (Math.random() * 2 - 1) * (o.gainVar ?? 0.1));
    let cutoff = o.lp || 20000;
    if (is3d) {
      const d = camPos.distanceTo(o.pos);
      cutoff = Math.min(cutoff, Math.max(700, 20000 * Math.exp(-d / 30)));
      if (o.occlude !== false && d > 1.5 && ctx.physics?.lineOfSight && !ctx.physics.lineOfSight(camPos, o.pos)) { cutoff = Math.min(cutoff, 1100); gain *= 0.55; }
      const p = v.panner;
      if (p.positionX) { p.positionX.setValueAtTime(o.pos.x, now); p.positionY.setValueAtTime(o.pos.y, now); p.positionZ.setValueAtTime(o.pos.z, now); }
      else p.setPosition(o.pos.x, o.pos.y, o.pos.z);
    }
    const dest = buses[o.bus || 'sfx'];
    if (v.dest !== dest) { try { v.out.disconnect(); } catch { /* ignore */ } v.out.connect(v.send); v.out.connect(dest); v.dest = dest; }
    v.g.gain.cancelScheduledValues(now); v.g.gain.setValueAtTime(gain, now); v.f.frequency.setValueAtTime(cutoff, now); v.send.gain.setValueAtTime(o.send ?? 0.12, now);
    const src = ac.createBufferSource(); src.buffer = buf; src.playbackRate.value = rate; src.connect(v.g);
    src.onended = () => { try { src.disconnect(); } catch { /* ignore */ } if (v.src === src) v.src = null; };
    src.start(t);
    v.src = src; v.name = name; v.prio = o.prio ?? 1; v.start = t; v.end = t + buf.duration / rate + 0.02;
    return v;
  }
  audio.play = play;

  // ---------------- music: stingers built in a Worker (fallback: main thread in idle slices)
  function addMusic(name, chans) { bank[name] = [toBuffer(chans)]; }
  try {
    const wk = new MusicWorker();
    wk.onmessage = e => { if (e.data.done) wk.terminate(); else addMusic(e.data.name, e.data.chans); };
    wk.onerror = () => { wk.terminate(); fallbackMusic(); };
    wk.postMessage({ sr: sfxRate });
  } catch { fallbackMusic(); }
  function fallbackMusic() { setTimeout(() => { try { buildMusic(sfxRate, (n, v) => addMusic(n, v[0])); } catch (e) { console.warn('[audio] music disabled', e); } }, 1500); }
  // stinger: one at a time on the music bus (a new one fades the previous out)
  let curSting = null;
  function stinger(name, o = {}) {
    if (!bank[name]) return null;
    if (curSting?.src) { const c = curSting; c.g.gain.setTargetAtTime(0, ac.currentTime + (o.delay || 0), 0.08); }
    const v = play(name, { bus: 'music', send: 0, prio: 7, max: 1, pitchVar: 0, gainVar: 0, ...o });
    if (v) { curSting = v; duck('amb', 0.45, (bank[name][0].duration) * 0.6 + (o.delay || 0), 1.2); }
    return v;
  }
  audio.stinger = stinger;
  function duck(which, level, hold, rec) {
    const g = (which === 'music' ? buses.musicDuck : buses.ambDuck).gain, now = ac.currentTime;
    g.cancelScheduledValues(now); g.setTargetAtTime(Math.min(level, g.value), now, 0.015); g.setTargetAtTime(1, now + hold, rec);
  }
  const speech = audio.voices = createVoices(ctx, { ac, bank, play, duck, volume: () => audio.voiceVolume }); // announcer and bots
  // looping beds: menu pad (music bus) and wind ambience (amb bus, muffled with sfx)
  function makeLoop(name, dest) {
    const g = ac.createGain(); g.gain.value = 0; g.connect(dest);
    return { g, src: null, target: 0, offT: 0, set(v, tc) {
      if (v !== this.target) { this.target = v; g.gain.setTargetAtTime(v, ac.currentTime, tc); this.offT = 0; }
      if (v > 0 && !this.src && bank[name] && ac.state === 'running') { const s = ac.createBufferSource(); s.buffer = bank[name][0]; s.loop = true; s.connect(g); s.start(); this.src = s; }
    }, tick(dt) { if (this.target === 0 && this.src && (this.offT += dt) > 6) { try { this.src.stop(); this.src.disconnect(); } catch { /* ignore */ } this.src = null; } } };
  }
  const menuBed = makeLoop('mus:menu', buses.music), windBed = makeLoop('wind', buses.amb), rainBed = makeLoop('rain', buses.amb);
  // engines that move (kill streak rewards): the same with a place in the world, fainter behind a wall
  function makeLoop3d(name, ref) {
    const f = ac.createBiquadFilter(), p = ac.createPanner(); f.type = 'lowpass'; p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = ref; p.rolloffFactor = 1.2; f.connect(p); p.connect(buses.sfx);
    const l = makeLoop(name, f); let seen = 0, clear = true;
    return { at(pos, gain, rate = 1) {
      if (!pos) { l.set(0, 0.12); return; }
      const now = ac.currentTime; if (now > seen) { seen = now + 0.2; clear = !!ctx.physics?.lineOfSight?.(camPos, tmpV.copy(pos).setY(pos.y + 0.3)); }
      l.set(clear ? gain : gain * 0.6, 0.1); f.frequency.setTargetAtTime(clear ? 16000 : 1300, now, 0.1); l.src?.playbackRate.setTargetAtTime(rate, now, 0.06);
      if (p.positionX) { p.positionX.setTargetAtTime(pos.x, now, 0.02); p.positionY.setTargetAtTime(pos.y, now, 0.02); p.positionZ.setTargetAtTime(pos.z, now, 0.02); } else p.setPosition(pos.x, pos.y, pos.z);
    }, tick: dt => l.tick(dt) };
  }
  const rotor = makeLoop3d('rotor', 16), motors = [makeLoop3d('motor', 2.2), makeLoop3d('motor', 2.2)]; let growlAt = 0;
  function engines(dt) {
    const quiet = ctx.paused || ctx.replay, H = !quiet && ctx.heli?.flying ? ctx.heli.unit : null;
    rotor.at(H?.position || null, 1.1, H && !H.alive ? 0.75 : 1); rotor.tick(dt);
    const cars = quiet ? [] : (ctx.rcxd?.list || []).filter(c => c.alive).sort((a, b) => a.position.distanceToSquared(camPos) - b.position.distanceToSquared(camPos));
    motors.forEach((m, i) => { const c = cars[i]; m.at(c?.position || null, 0.32, c ? 0.55 + c.moveSpeed * 0.085 : 1); m.tick(dt); });
    const Z = quiet ? [] : ctx.pack?.zombies || [];
    if (Z.length && ac.currentTime > growlAt) { growlAt = ac.currentTime + 0.35 + Math.random() * 0.5; const z = Z[Math.random() * Z.length | 0]; if (z.alive) play('growl', { pos: z.head, gain: 0.9, prio: 2, max: 3, pitchVar: 0.12, send: 0.15 }); }
  }
  audio.playUi = n => play(n === 'hover' ? 'uiHover' : 'uiClick', { bus: 'ui', send: 0, prio: 3, gainVar: 0.05 });

  // ---------------- events
  const E = ctx.events, P = () => ctx.player, me = a => a && a === ctx.player;
  let lastKillSfx = -1;
  E.on('weapon:fire', (e) => {
    if (!e?.quiet) duck('amb', 0.6, 0.08, 0.35);
    const snd = e?.sound; // arsenal: shot sound + playback rate per weapon (weapon/arsenal.js)
    if (e?.quiet) play('silenced', { gain: 0.8 * Math.min(1, snd?.gain ?? 1), rate: snd?.name === 'sniper' ? 0.82 : snd?.rate ?? 1, prio: 5, max: 4, send: 0.1, pitchVar: 0.03 });
    else if (snd?.rate) play(snd.name, { gain: snd.gain ?? 1, rate: snd.rate, prio: 5, max: 4, send: snd.name === 'sniper' ? 0.4 : 0.28, pitchVar: 0.03 });
    else if (e?.weapon === 'sniper') play('sniper', { gain: 1, prio: 5, max: 2, send: 0.4, pitchVar: 0.02 });
    else play('rifle', { gain: 1, prio: 4, max: 5, send: 0.28, pitchVar: 0.03 });
    if (Math.random() < 0.6) play('casing', { gain: 0.25, delay: 0.35 + Math.random() * 0.25, prio: 0, max: 2, send: 0.05, pitchVar: 0.1 });
  });
  E.on('weapon:bolt', e => play('bolt', { prio: 4, max: 1, rate: e?.pump ? 1.35 : 1 }));
  E.on('weapon:shell', () => play('magIn', { prio: 4, max: 2, rate: 1.5, gain: 0.8 })); // shotgun: one shell pushed in
  E.on('weapon:equip', (e) => { if (e?.switched) play('draw', { prio: 3, max: 1 }); });
  E.on('weapon:dryfire', () => play('dryFire', { prio: 3 }));
  E.on('weapon:hit', p => {
    if (p?.point && !p.actor) return;
    if (p?.killed) { lastKillSfx = ac.currentTime; play('kill', { bus: 'ui', send: 0, prio: 5 }); }
    if (p?.headshot) play('headshot', { bus: 'ui', send: 0, gain: 0.8, prio: 5 });
    else if (!p?.killed) play('hit', { bus: 'ui', send: 0, gain: 0.9, prio: 5, max: 3 });
    if (p?.point) play(p.actor?.machine ? 'impact:metal' : 'impact:flesh', { pos: p.point, gain: 0.5, prio: 1, occlude: false });
  });
  E.on('actor:killed', p => {
    if (me(p?.killer) && ac.currentTime - lastKillSfx > 0.1) play('kill', { bus: 'ui', send: 0, prio: 5 });
    if (p?.victim && !p.victim.isPlayer) play('bodyFall', { pos: tmpV.copy(p.victim.position).setY(0.3).clone(), delay: 0.35, prio: 1 });
  });
  E.on('player:damaged', p => { if (P()?.alive !== false || p?.amount) play('damage', { gain: Math.min(1, 0.5 + (p?.amount || 20) / 60), prio: 5, send: 0.05 }); });
  E.on('player:died', () => { play('death', { prio: 6, send: 0.2 }); deathMuffle = 1; });
  E.on('round:start', () => { deathMuffle = 0; botUse = null; play('draw', { delay: 0.15, prio: 3 }); stinger(ctx.game?.isMatchPoint ? 'mus:matchPoint' : 'mus:roundStart', { gain: 0.9 }); });
  E.on('round:live', () => stinger('mus:go', { gain: 0.8 }));
  E.on('round:end', p => {
    if (!p) return; const n = p.matchOver ? (p.weWon ? 'mus:matchWin' : 'mus:matchLoss') : (p.weWon ? 'mus:roundWin' : 'mus:roundLoss');
    stinger(n, { delay: ctx.game?.bomb?.state === 'exploded' ? 0.9 : 0.35 }); matchStung = p.matchOver;
  });
  E.on('match:end', p => { if (!matchStung) stinger(p?.weWon ? 'mus:matchWin' : 'mus:matchLoss'); matchStung = false; });
  E.on('bomb:planted', p => { botUse = null; play('wireCut', { pos: p?.position || null, prio: 4 }); stinger('mus:planted', { delay: 0.15, gain: 0.85 }); });
  // bots planting/defusing: positional keypad / clicks while in progress
  E.on('bomb:planting', p => { if (p?.actor && !me(p.actor)) botUse = { actor: p.actor, kind: 'plant', t: 0 }; });
  E.on('bomb:defusing', p => { if (p?.actor && !me(p.actor)) botUse = { actor: p.actor, kind: 'defuse', t: 0 }; });
  for (const n of ['bomb:plantCancel', 'bomb:defuseCancel', 'bomb:defused', 'bomb:exploded']) E.on(n, () => { botUse = null; });
  E.on('bomb:defused', () => { play('wireCut', { prio: 5, bus: 'ui' }); play('keypad', { bus: 'ui', delay: 0.1, rate: 1.3 }); });
  E.on('bomb:pickup', p => { if (me(p?.actor)) play('pickup', { bus: 'ui', prio: 3 }); });
  // capture du drapeau
  E.on('player:respawn', () => { deathMuffle = 0; play('draw', { delay: 0.1, prio: 3 }); });
  E.on('flag:taken', p => { if (me(p?.actor)) play('pickup', { bus: 'ui', prio: 4 }); else if (p?.team === P()?.team) play('keypad', { bus: 'ui', rate: 0.7, prio: 4 }); });
  E.on('flag:returned', p => { if (p?.actor && me(p.actor)) play('pickup', { bus: 'ui', prio: 3 }); });
  E.on('flag:captured', p => stinger(p?.weScored ? 'mus:roundWin' : 'mus:roundLoss', { gain: 0.6 }));
  // domination: a zone taken by us rings up, one lost or under attack rings down
  E.on('zone:captured', p => { const ours = p?.team === P()?.team; play(ours ? 'pickup' : 'keypad', { bus: 'ui', prio: 4, rate: ours ? 1 : 0.6 }); });
  E.on('zone:attacked', p => { if (p?.team !== P()?.team) play('keypad', { bus: 'ui', prio: 4, rate: 0.8, gain: 0.8 }); });
  // escouade: two low rings when our relay is hit, a blast when one falls, a call for the parcels
  E.on('relay:attacked', p => { if (p?.relay?.team === P()?.team) for (const d of [0, 0.22, 0.44]) play('keypad', { bus: 'ui', prio: 6, rate: 0.55, gain: 1.1, delay: d, max: 3 }); });
  E.on('relay:destroyed', p => { play('explosion', { pos: p.relay.position.clone(), gain: 1.3, prio: 8, send: 0.4, max: 2 }); play('shatterJar', { pos: p.relay.position.clone(), rate: 0.6, gain: 1, prio: 5 }); stinger(p.team === P()?.team ? 'mus:roundLoss' : 'mus:roundWin', { gain: 0.6, delay: 0.3 }); });
  E.on('relay:open', () => stinger('mus:planted', { gain: 0.6 }));
  E.on('parcel:coming', () => { for (const d of [0, 0.15]) play('keypad', { bus: 'ui', prio: 4, rate: 1.5, delay: d, max: 2 }); });
  E.on('parcel:landed', p => play('crackCrate', { pos: p.parcel.position.clone(), gain: 1, rate: 0.7, prio: 5 }));
  E.on('parcel:opened', p => { play('magIn', { pos: p.parcel.position.clone(), rate: 0.7, prio: 4 }); if (me(p.actor)) play('pickup', { bus: 'ui', prio: 5 }); });
  // météo: thunder (delay = distance / speed of sound), debris (jars, crates)
  E.on('weather:thunder', p => { const close = (p?.dist ?? 1000) < 700; play('thunder', { variant: close ? 1 : 0, gain: close ? 1.2 : 0.8, delay: p?.delay ?? 1, prio: 7, send: 0.35, max: 2 }); });
  E.on('world:debris', p => play(p?.sound === 'crate' ? 'crackCrate' : 'shatterJar', { pos: p?.position || null, gain: 0.9, prio: 3, max: 4, send: 0.2, pitchVar: 0.08 }));
  E.on('bomb:exploded', p => {
    const pos = p?.position || ctx.game?.bomb?.position; const d = pos ? camPos.distanceTo(pos) : 30;
    play('explosion', { pos: pos ? pos.clone().setY(1) : null, gain: 1.4, prio: 9, send: 0.5, occlude: false, max: 2 });
    play('explosionSub', { gain: Math.max(0.25, 1.2 - d / 60), prio: 9, send: 0 });
    duck('music', 0.35, 0.6, 0.8); duck('amb', 0.2, 1.5, 1.5);
    if (d < 20) { play('tinnitus', { gain: 0.35 * (1 - d / 20), bus: 'ui', send: 0, prio: 8 }); blastMuffle = 1; }
  });
  // grenades (src/grenades)
  E.on('grenade:pin', () => play('grenadePin', { prio: 4, max: 1, send: 0.05 }));
  E.on('grenade:throw', p => play('grenadeThrow', me(p?.actor) ? { prio: 4, max: 2, send: 0.05 } : { pos: p.pos, gain: 0.8, prio: 2, max: 3 }));
  E.on('grenade:bounce', p => p?.pos && play(p.kind !== 'smoke' ? 'grenadeBounce' : 'smokeBounce', { pos: p.pos, gain: Math.min(1, 0.25 + p.speed / 9), prio: 2, max: 4, send: 0.12 }));
  // knives (thrown: grenades/index.js, in hand: weapon/index.js) and tactical beacon (gear/beacon.js)
  E.on('weapon:melee', p => play('slash', me(p?.actor) ? { prio: 4, gain: 0.8, max: 2, send: 0.05 } : { pos: p?.actor?.position, gain: 0.7, prio: 2, max: 3 }));
  E.on('knife:hit', p => play('stab', { pos: p?.pos || null, gain: 0.9, prio: 4, max: 3 }));
  E.on('knife:stick', p => play('knifeStick', { pos: p?.pos || null, gain: 0.7, prio: 2, max: 3, send: 0.15 }));
  E.on('knife:pickup', p => { if (me(p?.actor)) play('knifeStick', { prio: 4, gain: 0.35, rate: 1.5 }); });
  E.on('beacon:placed', p => { play('stepMetal', { pos: p?.pos || null, gain: 0.7, prio: 3 }); if (me(p?.actor)) { play('keypad', { bus: 'ui', delay: 0.12, rate: 1.1 }); play('keypad', { bus: 'ui', delay: 0.24, rate: 1.5 }); } });
  E.on('beacon:used', p => play('keypad', { pos: p?.pos || null, gain: 0.8, rate: 0.7, prio: 3 }));
  E.on('beacon:destroyed', p => play('impact:metal', { pos: p?.pos || null, gain: 1, rate: 0.8, prio: 4 }));
  E.on('grenade:smoke', p => p?.pos && play('smokeHiss', { pos: p.pos.clone().setY(p.pos.y + 0.3), gain: 0.9, prio: 4, max: 3, send: 0.2 }));
  E.on('grenade:frag', p => { // sharper and shorter than the bomb
    if (!p?.pos) return; const d = camPos.distanceTo(p.pos);
    play('explosion', { pos: p.pos.clone(), gain: 1, rate: 1.45, prio: 7, send: 0.35, max: 3 });
    if (d < 25) { play('explosionSub', { gain: 0.6 * (1 - d / 25), rate: 1.3, prio: 6, send: 0 }); duck('music', 0.5, 0.25, 0.5); duck('amb', 0.4, 0.5, 0.8); }
    if (d < 7) { play('tinnitus', { gain: 0.2 * (1 - d / 7), bus: 'ui', send: 0, prio: 6 }); blastMuffle = Math.max(blastMuffle, 0.6 * (1 - d / 7)); }
  });
  // items of the classes (src/gear)
  E.on('grenade:stick', p => play('grenadeBounce', { pos: p.pos, gain: 0.7, rate: 0.6, prio: 4, max: 2 }));
  E.on('gear:placed', p => play('magIn', { pos: p.pos, gain: me(p.actor) ? 0.9 : 0.5, rate: 0.8, prio: 4, max: 2 }));
  E.on('gear:tripped', p => play('keypad', { pos: p.pos, gain: 1.2, rate: 1.6, prio: 6, max: 2 }));
  E.on('gear:ping', p => play('keypad', { pos: p.pos, gain: p.found ? 0.6 : 0.25, rate: p.found ? 1.35 : 0.9, prio: 2, max: 2 }));
  E.on('gear:broken', p => play('grenadeBounce', { pos: p.pos, gain: 0.8, prio: 4, max: 2 }));
  E.on('gear:stim', p => play('smokeHiss', { ...(me(p.actor) ? {} : { pos: p.pos }), gain: 0.25, rate: 2.6, prio: 3, max: 1 }));
  // kill streak rewards (game/streaks.js)
  E.on('supply:drop', p => play('crackCrate', { pos: p.pos, gain: 0.5, rate: 0.7, prio: 4, max: 1 }));
  E.on('supply:taken', () => { play('pickup', { bus: 'ui', prio: 5 }); play('magIn', { delay: 0.12, prio: 4 }); });
  E.on('strike:shell', p => play('shellWhistle', { pos: p.pos.clone().setY(p.pos.y + 8), gain: 1, prio: 6, max: 3, send: 0.2, occlude: false }));
  E.on('strike:impact', p => {
    const d = camPos.distanceTo(p.pos);
    play('explosion', { pos: p.pos, gain: 1.15, rate: 1.2, prio: 7, send: 0.4, max: 3, pitchVar: 0.08 });
    if (d < 45) play('explosionSub', { gain: 0.8 * (1 - d / 45), rate: 1.15, prio: 6, send: 0, max: 2 });
    duck('music', 0.4, 0.4, 0.6); duck('amb', 0.3, 0.6, 1);
  });
  E.on('strike:jet', p => play('jet', { pos: p.pos, gain: 2.2, prio: 7, max: 3, send: 0.3, occlude: false }));
  E.on('strike:pick', () => play('keypad', { bus: 'ui', send: 0, prio: 5, rate: 1.4 }));
  E.on('rcxd:hop', p => play('stepMetal', { pos: p.pos, gain: 0.4, rate: 1.5, prio: 2, max: 2 }));
  E.on('heli:fire', p => play('rifleEnemy', { pos: p.pos, gain: 1.3, rate: 0.72, prio: 4, max: 4, send: 0.3, pitchVar: 0.03, occlude: false }));
  E.on('pack:bite', p => { play('stab', { pos: p.pos, gain: 0.7, rate: 0.8, prio: 3, max: 3 }); play('growl', { pos: p.pos, gain: 1, rate: 1.2, prio: 3, max: 3 }); });
  E.on('vest:on', p => play('magIn', me(p.actor) ? { gain: 0.8, rate: 0.6, prio: 5 } : { pos: p.actor.position, gain: 0.5, rate: 0.6, prio: 2 }));
  E.on('shield:hit', p => { if (me(p.actor)) play('impact:metal', { gain: p.left > 0 ? 0.35 : 0.8, rate: p.left > 0 ? 0.7 : 0.45, prio: 5, max: 2, send: 0.05 }); });
  E.on('target:down', p => { if (p.kind === 'rcxd') play('explosion', { pos: p.pos, gain: 0.6, rate: 1.7, prio: 5, max: 2 }); else if (p.kind === 'heli') play('explosion', { pos: p.pos, gain: 1.2, rate: 0.9, prio: 8, max: 2, occlude: false }); });
  E.on('nuke:launch', () => play('siren', { bus: 'ui', gain: 0.45, prio: 9, max: 1 }));
  E.on('nuke:tick', p => play('keypad', { bus: 'ui', send: 0, prio: 6, rate: p.left <= 3 ? 1.5 : 1 }));
  E.on('nuke:blast', () => {
    play('explosion', { gain: 1.5, rate: 0.55, prio: 9, send: 0.6, max: 2 });
    play('explosionSub', { gain: 1.3, rate: 0.6, prio: 9, send: 0 }); play('thunder', { variant: 0, gain: 1.2, delay: 0.9, rate: 0.7, prio: 8, send: 0.4 });
    play('tinnitus', { gain: 0.25, bus: 'ui', send: 0, prio: 8 }); blastMuffle = 1;
    duck('amb', 0.1, 3, 3);
  });
  E.on('grenade:flash', p => {
    if (!p?.pos) return; const d = camPos.distanceTo(p.pos);
    play('flashBang', { pos: p.pos, gain: 1.4, prio: 8, max: 3, send: 0.45, occlude: false });
    if (d < 25) duck('amb', 0.3, 0.4, 1);
  });
  E.on('grenade:flashed', p => {
    if (!me(p?.actor) || !(p.amount > 0.2)) return;
    flashMuffle = Math.max(flashMuffle, Math.min(1, p.amount * 1.2)); flashMuffleDur = 1.5 + 4 * p.amount;
    play('flashRing', { gain: 0.25 + 0.4 * p.amount, bus: 'ui', send: 0, prio: 8, max: 1 });
    duck('music', 0.3, 1 + 2 * p.amount, 1.5); duck('amb', 0.15, 1 + 2 * p.amount, 1.5);
  });
  E.on('round:start', () => { flashMuffle = 0; });
  // effects hooks (impacts, enemy tracers) — wrap ctx.effects functions once
  function hookEffects() {
    const fx = ctx.effects; if (!fx || fx.__audioHooked) return; fx.__audioHooked = true;
    const imp = fx.impact; if (imp) fx.impact = function (point, normal, material) {
      if (ctx.replay?.mute) return; // live fight behind the killcam
      try { if (point) play('impact:' + (bank['impact:' + material] ? material : 'concrete'), { pos: point, gain: 0.6, prio: 1, max: 4, send: 0.1 }); if (Math.random() < 0.08 && point) play('ricochet', { pos: point, gain: 0.35, prio: 0, max: 1 }); } catch { /* ignore */ }
      return imp.apply(this, arguments);
    };
    const tr = fx.tracer; if (tr) fx.tracer = function (from, to) {
      if (ctx.replay?.mute) return;
      try { nearMiss(from, to); } catch { /* ignore */ }
      return tr.apply(this, arguments);
    };
  }
  let lastWhiz = 0;
  function nearMiss(from, to) {
    if (!from || !to || camPos.distanceTo(from) < 4 || ac.currentTime - lastWhiz < 0.08) return;
    tmpV.subVectors(to, from); const L = tmpV.length(); if (L < 1e-3) return; tmpV.divideScalar(L);
    fwd.subVectors(camPos, from); const t = Math.max(0, Math.min(L, fwd.dot(tmpV)));
    const closest = from.clone().addScaledVector(tmpV, t); const dist = closest.distanceTo(camPos);
    if (dist < 2.5) { lastWhiz = ac.currentTime; play(dist < 1 ? 'whizCrack' : 'whiz', { pos: closest, gain: 0.8, prio: 4, occlude: false, max: 2, send: 0.05 }); }
  }

  // what a boot lands on: sheet metal, boards, sand / rubble, or paving (world.surfaceAt)
  const STEP = { metal: 'stepMetal', wood: 'stepWood', dirt: 'stepDirt' };
  const stepSound = p => STEP[ctx.world?.surfaceAt?.(p)] || 'step';
  // enclosure 0 (open sky) .. 1 (room): a ceiling above and walls close by, probed a few times a second
  const UP = new ctx.THREE.Vector3(0, 1, 0), SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, z]) => new ctx.THREE.Vector3(x, 0, z));
  let encT = 0, enclosed = 0;
  function probeRoom(dt) {
    if ((encT -= dt) > 0 || !ctx.physics?.raycast) return; encT = 0.25;
    const e = ctx.physics.raycast(camPos, UP, 7) ? 0.4 + 0.15 * SIDES.filter(d => ctx.physics.raycast(camPos, d, 9)).length : 0;
    if (Math.abs(e - enclosed) < 0.05) return; enclosed = e;
    buses.street.gain.setTargetAtTime(1 - 0.8 * e, ac.currentTime, 0.2); buses.room.gain.setTargetAtTime(1.5 * e, ac.currentTime, 0.2);
  }
  // the battle beyond the map: muffled bursts and shell hits from behind the citadel and the far quay (where the smoke
  // columns of hdlife.js rise). Low, dull and out of bounds, so that it never passes for a fight one could walk to.
  const FAR = [[-60, -190], [70, -180], [-200, 20]]; let farT = 6;
  function farBattle(dt) {
    if ((farT -= dt) > 0) return; farT = 5 + Math.random() * 13;
    const [x, z] = FAR[(Math.random() * FAR.length) | 0], pos = tmpV.set(x, 6, z).clone();
    if (Math.random() < 0.3) play('explosion', { pos, gain: 20, rate: 0.7, lp: 260, bus: 'amb', send: 0, prio: 0, max: 1, occlude: false });
    else { const n = 2 + Math.random() * 6, gap = 0.09 + Math.random() * 0.12, rate = 0.75 + Math.random() * 0.25; for (let i = 0; i < n; i++) play('rifleFar', { pos, gain: 15, rate, lp: 650, bus: 'amb', delay: i * gap, send: 0, prio: 0, max: 8, occlude: false }); }
  }

  // ---------------- UI sounds via delegation on the HUD
  const SEL = 'button, [role=button], .btn, [data-sfx], input[type=range], a';
  let lastHover = null;
  document.addEventListener('pointerover', e => { const el = e.target?.closest?.(SEL); if (el && el !== lastHover) { lastHover = el; audio.playUi('hover'); } }, true);
  document.addEventListener('click', e => { if (e.target?.closest?.(SEL)) audio.playUi('click'); }, true);

  // ---------------- per-frame state polling
  const st = new WeakMap();
  let flashMuffle = 0, flashMuffleDur = 3;
  let deathMuffle = 0, blastMuffle = 0, lastCut = 20000, reloadStage = 0, wasReloading = false, wasOnGround = true, minVy = 0;
  let stepAcc = 0, hbTimer = 0, breathFlip = false, bombBeepT = 0, warned = false, useT = 0, lastPhase = '';
  let errOnce = false, botUse = null, matchStung = false;
  audio.update = function (dt) {
    try {
      hookEffects();
      // listener follows camera
      const cam = ctx.camera; cam.getWorldPosition(camPos); cam.getWorldDirection(fwd);
      const L = ac.listener, now = ac.currentTime;
      if (L.positionX) {
        L.positionX.setValueAtTime(camPos.x, now); L.positionY.setValueAtTime(camPos.y, now); L.positionZ.setValueAtTime(camPos.z, now);
        L.forwardX.setValueAtTime(fwd.x, now); L.forwardY.setValueAtTime(fwd.y, now); L.forwardZ.setValueAtTime(fwd.z, now);
        L.upX.setValueAtTime(0, now); L.upY.setValueAtTime(1, now); L.upZ.setValueAtTime(0, now);
      } else { L.setPosition(camPos.x, camPos.y, camPos.z); L.setOrientation(fwd.x, fwd.y, fwd.z, 0, 1, 0); }

      const p = ctx.player, w = ctx.weapon, g = ctx.game, inp = ctx.input;
      // muffle: low health, death, explosion, pause menu
      blastMuffle = Math.max(0, blastMuffle - dt / 2.5);
      flashMuffle = Math.max(0, flashMuffle - dt / flashMuffleDur);
      let cut = 20000;
      if (ctx.paused && g?.started) cut = 900;
      if (p?.alive && p.health < 30) cut = Math.min(cut, 1500 + p.health * 40);
      if (deathMuffle && !ctx.spectator?.on) cut = Math.min(cut, 500);
      if (blastMuffle) cut = Math.min(cut, 600 + (1 - blastMuffle) * 8000);
      if (flashMuffle) cut = Math.min(cut, 450 + Math.pow(1 - flashMuffle, 2) * 9000);
      if (Math.abs(cut - lastCut) / lastCut > 0.04) { buses.muffle.frequency.setTargetAtTime(cut, now, 0.12); lastCut = cut; }
      if (g?.phase !== lastPhase) { lastPhase = g?.phase; if (lastPhase === 'freeze') warned = false; }
      // beds: menu pad on the main menu / end screen, wind whenever a match is running
      const inMenu = !g?.started || g?.phase === 'menu' || g?.phase === 'over';
      menuBed.set(inMenu ? 0.55 : 0, inMenu ? 1.2 : 0.5); menuBed.tick(dt);
      windBed.set(inMenu ? 0 : (ctx.paused ? 0.5 : 1), 1.5); windBed.tick(dt);
      { const W = ctx.world?.weather, r = W?.rain || 0; // météo: rain bed, quieter under a roof (world/weather.js)
        const v = r ? (0.9 + 0.9 * r) * (1 - 0.55 * (W.covered || 0)) * (inMenu ? 0.55 : ctx.paused ? 0.5 : 1) : 0;
        rainBed.set(Math.round(v * 20) / 20, 1.2); rainBed.tick(dt); }
      speech.update(dt); engines(dt);
      if (ctx.paused) return;
      probeRoom(dt); if (!inMenu) farBattle(dt);

      // heartbeat + breathing at low health
      if (p?.alive && p.health < 30 && p.health > 0) {
        hbTimer -= dt;
        if (hbTimer <= 0) { hbTimer = 0.55 + p.health / 60; play('heartbeat', { gain: 0.9, bus: 'ui', send: 0, prio: 6, max: 1 }); breathFlip = !breathFlip; play(breathFlip ? 'breathIn' : 'breathOut', { gain: 0.25, bus: 'ui', send: 0, prio: 2, max: 1 }); }
      } else hbTimer = 0;

      // reload foley by reloadProgress thresholds (weapon reload ~2.2 s)
      if (w) {
        if (w.reloading && !wasReloading) reloadStage = 0;
        if (w.reloading && !w.def?.shell) { // shotgun: one 'weapon:shell' sound per shell instead
          const rp = w.reloadProgress || 0;
          if (reloadStage === 0 && rp >= 0.1) { play('magOut', { prio: 4 }); reloadStage = 1; }
          if (reloadStage === 1 && rp >= 0.58) { play('magIn', { prio: 4 }); reloadStage = 2; }
          if (reloadStage === 2 && rp >= 0.69) { if (!w.def?.bolt && w.emptyReload) play('charge', { prio: 4, rate: w.def?.cat === 'pistol' ? 1.35 : 1 }); reloadStage = 3; } // sniper: bolt sound comes from 'weapon:bolt'
        }
        wasReloading = !!w.reloading;
        if (inp?.firePressed && w.mag === 0 && !w.reloading && p?.alive) play('dryFire', { prio: 3, max: 1 });
      }

      // player footsteps / jump / landing
      if (p?.alive) {
        if (!p.onGround) { minVy = Math.min(minVy, p.velocity?.y ?? 0); if (wasOnGround && (p.velocity?.y ?? 0) > 3) play('jump', { gain: 0.5, prio: 2 }); }
        else if (!wasOnGround && minVy < -4) { play('land', { gain: Math.min(1, -minVy / 10), prio: 3 }); minVy = 0; stepAcc = 0; }
        if (p.onGround) minVy = 0;
        wasOnGround = p.onGround;
        if (p.onGround && p.moveSpeed > 0.6) {
          stepAcc += p.moveSpeed * dt;
          const stride = 1.0 + p.moveSpeed * 0.14;
          if (stepAcc >= stride) {
            stepAcc = 0;
            const silent = inp?.walk && !inp?.crouch, hush = ctx.perks?.has(p, 'silence') ? PERK.STEPS : 1;
            if (!silent) play(stepSound(p.position), { gain: hush * (inp?.crouch ? 0.25 : 0.55) * Math.min(1, p.moveSpeed / 5), prio: 2, max: 3, send: 0.06, pitchVar: 0.07, lp: 6000 });
          }
        } else stepAcc = 0.6;
      }

      // bots: positional footsteps + gunshots
      for (const a of ctx.actors || []) {
        if (a.isPlayer) continue;
        let s = st.get(a); if (!s) { s = { pos: a.position.clone(), shot: a.lastShotTime, hush: a.quietShotTime, acc: 0 }; st.set(a, s); continue; }
        if (a.alive && !ctx.replay) { // killcam: only the replayed shots are heard
          const d = Math.hypot(a.position.x - s.pos.x, a.position.z - s.pos.z);
          if (d < 3) {
            const sp = d / Math.max(dt, 1e-3); s.acc += d;
            if (sp > 1.8 && s.acc > 1.0 + sp * 0.14) {
              s.acc = 0; const dist = camPos.distanceTo(a.position), ears = a.team !== p?.team && ctx.perks?.has(p, 'demineur') ? PERK.EARS : 1, loud = ears * (ctx.perks?.has(a, 'silence') ? PERK.STEPS : 1);
              if (dist < 32 * ears) play(stepSound(a.position), { pos: tmpV.copy(a.position).setY(a.position.y + 0.2), gain: loud * 0.7 * Math.min(1, (sp - 1.5) / 3.5), prio: 1, max: 6, send: 0.08, pitchVar: 0.08 });
            }
          }
          if (a.quietShotTime !== s.hush && a.quietShotTime > 0) { // silencer: dies out quickly
            const pos = tmpV.copy(a.position).setY(a.position.y + 1.4), ws = a.weaponDef?.sound;
            if (camPos.distanceTo(pos) < 40) play('silenced', { pos, gain: 0.7 * Math.min(1, ws?.gain ?? 1), rate: ws?.name === 'sniper' ? 0.82 : ws?.rate ?? 1, prio: 3, max: 6, send: 0.1, pitchVar: 0.04 });
          }
          if (a.lastShotTime !== s.shot && a.lastShotTime > 0) {
            const pos = tmpV.copy(a.position).setY(a.position.y + 1.4), dist = camPos.distanceTo(pos);
            const enemy = a.team !== p?.team;
            const ws = a.weaponDef?.sound, sn = ws ? ws.name === 'sniper' : a.weapon === 'sniper';
            play(dist > 40 ? 'rifleFar' : sn ? (enemy ? 'sniperEnemy' : 'sniper') : (enemy ? 'rifleEnemy' : 'rifle'), { pos, gain: (dist > 40 ? 1 : 0.9) * (ws?.gain ?? 1), rate: ws?.rate || 1, prio: 3, max: 8, send: Math.min(0.6, 0.15 + dist / 80), pitchVar: 0.04 });
          }
        }
        s.shot = a.lastShotTime; s.hush = a.quietShotTime; s.pos.copy(a.position);
      }

      // bomb: planting keypad, defuse clicks, planted beeps, 10 s warning, arm tone
      const b = g?.bomb;
      if (g?.useProgress > 0 && g.useAction) {
        useT -= dt;
        if (useT <= 0) {
          if (g.useAction === 'plant') { play('keypad', { bus: 'ui', gain: 0.6, send: 0, prio: 3 }); useT = 0.32; }
          else { play('defuseClick', { gain: 0.8, prio: 3 }); useT = 0.25 + Math.random() * 0.3; }
        }
      } else useT = 0;
      if (b?.state === 'planted' && b.position && g.phase === 'live') {
        const tl = b.timeLeft;
        const interval = tl > 10 ? 1.0 : tl > 5 ? 0.5 : tl > 2 ? 0.25 : 0.12;
        bombBeepT -= dt;
        if (tl > 1 && bombBeepT <= 0) { bombBeepT = interval; play('bombBeep', { pos: tmpV.copy(b.position).setY(b.position.y + 0.3), gain: 1.1, prio: 6, max: 2, send: 0.15, pitchVar: 0, gainVar: 0 }); }
        if (tl <= 10 && !warned) { warned = true; play('keypad', { bus: 'ui', rate: 1.5 }); play('keypad', { bus: 'ui', rate: 1.5, delay: 0.15 }); stinger('mus:bomb10', { gain: 0.8 }); }
        if (tl <= 1 && bombBeepT > -50) { bombBeepT = -100; play('bombArm', { pos: tmpV.copy(b.position).setY(0.4), gain: 1, prio: 7, pitchVar: 0 }); }
      } else bombBeepT = 0;
      if (botUse) {
        const a = botUse.actor;
        if (!a.alive || g?.phase !== 'live') botUse = null;
        else if ((botUse.t -= dt) <= 0 && camPos.distanceTo(a.position) < 30) {
          const pos = tmpV.copy(a.position).setY(a.position.y + 0.6);
          if (botUse.kind === 'plant') { play('keypad', { pos, gain: 0.6, prio: 3, max: 2, send: 0.1 }); botUse.t = 0.32; }
          else { play('defuseClick', { pos, gain: 0.8, prio: 3, max: 2, send: 0.1 }); botUse.t = 0.25 + Math.random() * 0.3; }
        }
      }
    } catch (e) { if (!errOnce) { errOnce = true; console.warn('[audio] update error', e); } }
  };
  return audio;
}
