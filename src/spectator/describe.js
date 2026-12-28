// What a bot is doing and why, in words, for the spectator. `bot.act` is set by the branch of Bot.update that ran this frame.
const name = a => (a?.isZombie ? 'un zombie' : a?.name || '?');
const NADE = { frag: 'grenade', sticky: 'grenade collante', smoke: 'fumigène', flash: 'grenade flash', knife: 'couteau' };
const SQUAD = { move: 'en route', stage: 'se regroupe avant l’assaut', go: 'à l’assaut' };

export function actionOf(ctx, b) {
  if (!b.alive) return 'Mort';
  const t = ctx.time, who = name(b.target);
  switch (b.act) {
    case 'wait': return ctx.game?.phase === 'freeze' ? 'Attend le départ' : 'À l’arrêt';
    case 'use': return b.goal?.kind === 'defuse' ? 'Désamorce la bombe' : 'Pose la bombe';
    case 'blind': return 'Aveuglé, recule';
    case 'flee': return 'Fuit une grenade';
    case 'chase': return `Fonce au couteau${b.prey?.alive || b.target ? ` sur ${name(b.prey?.alive ? b.prey : b.target)}` : ''}`;
    case 'throw': return `Lance : ${NADE[b.throwPlan?.kind] || 'grenade'}`;
    case 'dive': return `Court se couvrir de ${who}`;
    case 'back': return `Recule face à ${who}`;
    case 'fight': return b.reloadT >= 0 ? `Recharge face à ${who}` : t < b.reactUntil ? `Repère ${who}` : `Tire sur ${who}`;
    case 'close': return `Fonce au contact de ${who}`;
    case 'pass': return `Évite un duel à distance avec ${who}`;
    case 'lurk': return 'Attend au coin, à portée de son arme';
    case 'shift': return 'Change de position après ses tirs';
    case 'watch': return `Garde ${who} en ligne de mire`;
    case 'push': return 'Fonce après sa flash';
    case 'trade': return `Venge un équipier, cherche ${name(b.trade?.who)}`;
    case 'cover': return b.reloadT >= 0 ? 'Recharge à couvert' : 'Récupère à couvert';
    case 'flank': return `Contourne ${who}`;
    case 'hunt': return `Cherche ${who}, perdu de vue`;
    case 'hold': return b.reloadT >= 0 ? 'Recharge en position' : 'Tient sa position';
    case 'go': return b.moveSpeed < 0.3 ? 'Arrêté en chemin' : b.moveSpeed > 5.4 ? 'Sprinte vers son objectif' : b.moveSpeed > 4 ? 'Court vers son objectif' : 'Avance prudemment';
    default: return 'Sans ordre';
  }
}

// the order the team gave him
export function orderOf(ctx, b) {
  const g = ctx.game, brain = ctx.bots?.brain, P = brain?.plan; if (!P) return '';
  switch (g.mode) {
    case 'sd': {
      const bomb = g.bomb, planted = bomb?.state === 'planted';
      if (b.team === 'ATK') {
        if (planted) return `Garder la bombe, site ${bomb.site}`;
        if (b.goal?.kind === 'plant') return 'Aller poser la bombe';
        const q = P.member?.get(b), s = q?.site ? `Groupe ${(b.squad ?? 0) + 1}, site ${q.site.name}${SQUAD[q.state] ? ` : ${SQUAD[q.state]}` : ''}` : 'Attaquer';
        return b.hasBomb ? `Porteur de la bombe · ${s}` : s;
      }
      if (planted) return b.goal?.kind === 'defuse' ? 'Aller désamorcer' : `Reprendre le site ${bomb.site}`;
      const r = P.roles?.get(b); return r === 'mid' ? 'Tenir le milieu' : r ? `Défendre le site ${r}` : 'Défendre';
    }
    case 'ctf': return b.hasFlag ? 'Rapporter le drapeau' : P.ctf?.role.get(b) === 'def' ? 'Défendre son drapeau' : 'Prendre le drapeau adverse';
    case 'dom': { const z = brain.zonePlay.job.get(b)?.zone; return z ? `Zone ${z.name}, ${z.owner === b.team ? 'à tenir' : 'à prendre'}` : ''; }
    case 'esc': { const j = brain.relayPlay.job.get(b)?.what; return j === 'guard' ? 'Protéger son antenne' : j === 'fetch' ? 'Aller chercher un colis' : g.relays.some(r => r.team !== b.team && r.alive) ? 'Attaquer l\'antenne adverse' : 'Éliminer les survivants'; }
    case 'inf': return b.team === 'DEF' ? 'Éliminer les survivants' : 'Tenir avec son groupe';
    case 'zombie': return 'Tenir la position du groupe';
    default: return 'Trouver un adversaire';
  }
}

// living opponents he sees at this moment
export const seenBy = b => { let n = 0; for (const e of b.seen?.keys() || []) if (e.alive && b.isVisible(e)) n++; return n; };
