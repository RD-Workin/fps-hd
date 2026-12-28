// Spoken voices: the announcer (announcer.js) and what the bots shout (callouts.js). See docs/decisions/audio.md.
// One MP3 per voice (public/assets/audio/voices, made by scripts/audio/voices.py), cut into lines with voiceSprites.json:
//   bank['ann:<line>'] for the announcer, bank['vox:<soldier>:<line>'] for the soldiers. Loaded behind the game: until then,
//   or if a file is missing, nobody speaks.
import SPRITES from './voiceSprites.json';
import { createAnnouncer } from './announcer.js';
import { createCallouts } from './callouts.js';

const RATE = 24000; // decoded at the rate of the files: half the memory of the rate of the sound card

export function createVoices(ctx, au) { // au: { ac, bank, play, duck, volume() }
  const has = name => !!au.bank[name]?.length;
  async function load(voice, prefix) {
    const res = await fetch(`./assets/audio/voices/${voice}.mp3`); if (!res.ok) throw new Error(`${voice}: ${res.status}`);
    const all = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await res.arrayBuffer()), pcm = all.getChannelData(0);
    for (const [line, cuts] of Object.entries(SPRITES[voice])) au.bank[prefix + line] = cuts.map(([at, dur]) => {
      const part = pcm.subarray(Math.round(at * RATE), Math.round((at + dur) * RATE)), b = au.ac.createBuffer(1, part.length, RATE);
      b.copyToChannel(part, 0); return b;
    });
  }
  const soldiers = Object.keys(SPRITES).filter(v => !v.startsWith('announcer'));
  let loading = false;
  function loadAll() {
    loading = true;
    const jobs = [load('announcer', 'ann:'), load('announcer2', 'ann:'), ...soldiers.map((v, i) => load(v, `vox:${i}:`))];
    Promise.allSettled(jobs).then(r => { voices.ready = true; const bad = r.find(x => x.reason); if (bad) console.warn('[audio] voices:', bad.reason); });
  }
  const announcer = createAnnouncer(ctx, { ...au, has }), callouts = createCallouts(ctx, { ...au, has, count: soldiers.length });
  const voices = {
    ready: false, announcer, callouts,
    update(dt) {
      if (!loading) { if (ctx.world && !ctx.loading) loadAll(); return; } // the map and the soldiers first; nobody speaks in the menus
      if (!ctx.paused) { announcer.update(); callouts.update(dt); }
    },
  };
  return voices;
}
