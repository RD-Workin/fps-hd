// Signs of the kill streak rewards on the minimap and the whole map: helicopter, RC-XD, zombies of a pack (ctx.targets.marks).
// angle: direction it faces on the map drawn, 0 = up, counter-clockwise
export function drawMark(g, x, y, { kind, foe }, angle, k = 1) {
  g.save(); g.translate(x, y); g.rotate(-angle); g.scale(k, k);
  g.fillStyle = g.strokeStyle = foe ? '#ff4646' : kind === 'zombie' ? '#9be05a' : '#40d9ff'; g.lineWidth = 2; g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowBlur = 4;
  if (kind === 'heli') {
    g.beginPath(); g.ellipse(0, -1, 3.2, 5.5, 0, 0, 6.3); g.fill(); g.fillRect(-1, 3, 2, 9); g.fillRect(-3, 10, 6, 1.8);
    g.beginPath(); g.moveTo(-8, -9); g.lineTo(8, 7); g.moveTo(8, -9); g.lineTo(-8, 7); g.stroke();
  } else if (kind === 'car') { g.fillRect(-3, -5, 6, 10); g.fillRect(-5, -4, 10, 2.4); g.fillRect(-5, 2, 10, 2.4); }
  else { g.beginPath(); g.arc(0, 0, 3, 0, 6.3); g.fill(); g.beginPath(); g.moveTo(-3, -1); g.lineTo(-3, -6); g.moveTo(3, -1); g.lineTo(3, -6); g.stroke(); }
  g.restore();
}
