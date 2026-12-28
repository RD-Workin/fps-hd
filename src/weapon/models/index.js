// Arsenal viewmodels. buildModel(id) -> kit {rifle, mag, magFresh, charger, leftHand, muzzle, flash, star, eject, ...}
import { buildPistol } from './pistol.js';
import { buildFrelon, buildVega } from './smg.js';
import { buildBrisant, buildEnclume } from './heavy.js';
import { buildKr7, buildC2, buildSr3 } from './rifles.js';
import { buildKnife } from './knife.js';
// variants made after the HD models: animated on the kit of a close cousin, whose body is only seen if arsenal2.glb is missing
const KIT = { faucon: 'c2', mistral: 'c2', guepard: 'c2', rafale: 'vega', vipere: 'c2', trident: 'c2', murene: 'c2', orage: 'c2', colosse: 'sr3', tonnerre: 'c2', rempart: 'enclume', guepe: 'p9', lynx: 'p9' };
export function buildModel(id) {
  id = KIT[id] || id;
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
