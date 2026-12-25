// Arsenal viewmodels (competitive mode). buildModel(id) -> kit {rifle, mag, magFresh, charger, leftHand, muzzle, flash, star, eject, ...}
import { buildPistol } from './pistol.js';
import { buildFrelon, buildVega } from './smg.js';
import { buildBrisant, buildEnclume } from './heavy.js';
import { buildKr7, buildC2, buildSr3 } from './rifles.js';
import { buildKnife } from './knife.js';
export function buildModel(id) {
  switch (id) {
    case 'p9': case 'g45': case 'm50': return buildPistol(id);
    case 'frelon': return buildFrelon();
    case 'vega': return buildVega();
    case 'brisant': return buildBrisant();
    case 'enclume': return buildEnclume();
    case 'kr7': return buildKr7();
    case 'c2': return buildC2();
    case 'sr3': return buildSr3();
    case 'knife': return buildKnife();
    default: throw new Error('unknown weapon model ' + id);
  }
}
