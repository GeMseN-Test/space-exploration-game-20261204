// render.js — one job: draw the world on canvas. Stars, sector grid, orbit
// ellipses, hazard ring, planets, derelicts, Home, ship, trajectory, fog.
// The HUD (numbers + log) is DOM, updated by hud.js — never drawn here.
import { returnRadius, outsideReturnRing } from './ship.js';
import { scanRange } from './scan.js';
import { artifactsAt, nearestSite } from './map.js';

// Predict the ship's path ~2.5s ahead under planet gravity, for the
// trajectory line. Returns points + whether a slingshot bend was found.
export function predictPath(ship, map, steps = 90, dt = 0.028) {
  let x = ship.x, y = ship.y, vx = ship.vx, vy = ship.vy;
  const pts = [];
  let bend = false;
  let prevAng = Math.atan2(vy, vx);
  for (let i = 0; i < steps; i++) {
    for (const p of map.planets) {
      const dx = p.x - x, dy = p.y - y;
      const d = Math.hypot(dx, dy);
      if (d < p.radius + 260 && d > p.radius + 4) {
        const pull = p.gravity / (d * d);
        vx += (dx / d) * pull * dt;
        vy += (dy / d) * pull * dt;
      }
    }
    x += vx * dt; y += vy * dt;
    if (i % 2 === 0) pts.push({ x, y });
    const ang = Math.atan2(vy, vx);
    if (Math.abs(ang - prevAng) > 0.25) bend = true;
    prevAng = ang;
  }
  return { pts, bend };
}

export function drawWorld(ctx, view, ship, state, map, scan, now) {
  const { camX, camY, scale } = view;
  ctx.clearRect(0, 0, view.w, view.h);
  // Deep-space backdrop.
  ctx.fillStyle = '#05070f';
  ctx.fillRect(0, 0, view.w, view.h);

  ctx.save();
  ctx.translate(-camX * scale, -camY * scale);
  ctx.scale(scale, scale);

  // Stars.
  for (const s of map.stars) {
    const tw = 0.5 + 0.5 * Math.sin(now / 700 + s.tw);
    ctx.fillStyle = 'rgba(255,255,255,' + (0.25 + 0.55 * tw) + ')';
    ctx.fillRect(s.x, s.y, s.r, s.r);
  }

  // Sector grid (SEC-I..IV) — the cartography layer that kills empty black.
  ctx.strokeStyle = 'rgba(90,140,200,0.10)';
  ctx.lineWidth = 1;
  for (let gx = 0; gx <= 4; gx++) {
    ctx.beginPath(); ctx.moveTo(gx * 1000, 0); ctx.lineTo(gx * 1000, map.H); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, gx * 1000); ctx.lineTo(map.W, gx * 1000); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(120,170,230,0.35)';
  ctx.font = '22px monospace';
  ctx.fillText('SEC-I', 60, 60); ctx.fillText('SEC-II', 2060, 60);
  ctx.fillText('SEC-III', 60, 2060); ctx.fillText('SEC-IV', 2060, 2060);

  // Asteroid belt (hazard ring, hatched look via dotted stroke).
  ctx.strokeStyle = 'rgba(220,120,60,0.28)';
  ctx.setLineDash([4, 10]);
  ctx.lineWidth = 130;
  ctx.beginPath(); ctx.arc(map.W / 2, map.H / 2, 1060, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(220,140,70,0.5)';
  ctx.font = '20px monospace';
  ctx.fillText('⚠ ASTEROID BELT', map.W / 2 - 90, map.H / 2 - 990);

  // Orbit ellipses, one per planet.
  ctx.strokeStyle = 'rgba(120,170,230,0.16)';
  ctx.lineWidth = 1;
  for (const p of map.planets) {
    ctx.beginPath();
    ctx.ellipse(map.W / 2, map.H / 2, Math.abs(p.x - map.W / 2), Math.abs(p.y - map.H / 2), 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Fuel Return Ring around Home — how far fuel still buys a trip home.
  const rr = returnRadius(state);
  ctx.strokeStyle = outsideReturnRing(ship, state, map) ? 'rgba(255,190,60,0.85)' : 'rgba(90,220,160,0.55)';
  ctx.setLineDash([12, 8]);
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(map.home.x, map.home.y, rr, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(255,210,110,0.75)';
  ctx.font = '18px monospace';
  ctx.fillText('RETURN RING — ' + Math.round(rr) + 'px ON CURRENT FUEL',
    map.home.x - 150, map.home.y - rr - 12);

  // Travelled route (dotted).
  if (ship.trail.length > 1) {
    ctx.strokeStyle = 'rgba(140,200,255,0.45)';
    ctx.setLineDash([2, 8]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ship.trail[0].x, ship.trail[0].y);
    for (const t of ship.trail) ctx.lineTo(t.x, t.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Planets.
  for (const p of map.planets) {
    drawPlanet(ctx, p, now);
    // Gravity ring (slingshot zone) — faint, so the mechanic reads.
    ctx.strokeStyle = 'rgba(90,220,200,0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.radius + 220, 0, Math.PI * 2); ctx.stroke();
    // Name label.
    ctx.fillStyle = p.scanned ? 'rgba(220,235,255,0.9)' : 'rgba(220,235,255,0.4)';
    ctx.font = 'bold 17px monospace';
    ctx.fillText(p.name.toUpperCase(), p.x - p.radius, p.y - p.radius - 10);
    const left = artifactsAt(map, p.id).length;
    if (left > 0) {
      ctx.fillStyle = 'rgba(255,210,110,0.9)';
      ctx.font = '15px monospace';
      ctx.fillText('◆ ' + left + ' ARTIFACT' + (left > 1 ? 'S' : ''), p.x - p.radius, p.y + p.radius + 22);
    }
  }

  // Derelicts — wrecked stations, blinking amber light.
  for (const d of map.derelicts) {
    const blink = 0.5 + 0.5 * Math.sin(now / 350 + d.x);
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.rotate(0.5);
    ctx.strokeStyle = d.scanned ? '#ffb84d' : 'rgba(255,184,77,0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(-18, -8, 36, 16);
    ctx.beginPath(); ctx.moveTo(-18, 0); ctx.lineTo(-30, -12); ctx.moveTo(18, 0); ctx.lineTo(30, 10); ctx.stroke();
    ctx.fillStyle = 'rgba(255,80,60,' + blink + ')';
    ctx.beginPath(); ctx.arc(0, -12, 3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.fillStyle = d.scanned ? 'rgba(255,210,140,0.9)' : 'rgba(255,210,140,0.45)';
    ctx.font = 'bold 15px monospace';
    ctx.fillText(d.name, d.x - 34, d.y - 26);
    if (d.scanned && !d.looted) {
      ctx.fillStyle = 'rgba(255,210,110,0.95)';
      ctx.font = '14px monospace';
      ctx.fillText('◆ ' + d.relics + ' RELICS · +' + d.value + ' CR', d.x - 34, d.y + 34);
    }
  }

  // Home Station.
  ctx.save();
  ctx.translate(map.home.x, map.home.y);
  ctx.strokeStyle = '#7ee8c8';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, 0, 40, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#7ee8c8';
  ctx.font = 'bold 16px monospace';
  ctx.fillText('HOME', -22, 58);
  ctx.restore();

  // Asteroids.
  ctx.fillStyle = '#8a7a68';
  for (const a of map.asteroids) {
    ctx.beginPath(); ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2); ctx.fill();
  }

  // Scan pulses (expanding rings).
  for (const pu of scan.pulses) {
    ctx.strokeStyle = 'rgba(90,220,255,' + Math.max(0, 1 - pu.r / pu.max) + ')';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(pu.x, pu.y, pu.r, 0, Math.PI * 2); ctx.stroke();
  }

  // Predictive trajectory: green + curved when a slingshot bend is ahead,
  // plain cyan otherwise. Plus the red "straight line" cost comparison.
  const pred = predictPath(ship, map);
  ctx.strokeStyle = pred.bend ? 'rgba(80,255,170,0.95)' : 'rgba(120,200,255,0.75)';
  ctx.setLineDash([6, 6]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(ship.x, ship.y);
  for (const pt of pred.pts) ctx.lineTo(pt.x, pt.y);
  ctx.stroke();
  ctx.setLineDash([]);
  const { site } = nearestSite(map, ship.x, ship.y);
  if (site && site.id !== 'home') {
    ctx.strokeStyle = 'rgba(255,90,80,0.55)';
    ctx.setLineDash([3, 9]);
    ctx.beginPath(); ctx.moveTo(ship.x, ship.y); ctx.lineTo(site.x, site.y); ctx.stroke();
    ctx.setLineDash([]);
    const directFuel = Math.round(Math.hypot(site.x - ship.x, site.y - ship.y) / 14);
    ctx.fillStyle = 'rgba(255,120,110,0.9)';
    ctx.font = '15px monospace';
    // Label sits a third of the way from the ship, never on top of the site.
    const lx = ship.x + (site.x - ship.x) / 3 + 12;
    const ly = ship.y + (site.y - ship.y) / 3 - 10;
    ctx.fillText('DIRECT: -' + directFuel + ' FUEL', lx, ly);
  }

  // The ship — a silhouette you know: amber dart + thrust flame + tethered cargo.
  drawShip(ctx, ship, state, now);

  // Slingshot badge: the mechanic, written on the picture. It shows whenever
  // an assist is live (real play) or staged (screenshot mode) — no bend
  // test, the badge itself is the proof.
  if (ship.slingshotBadge > 0) {
    ctx.fillStyle = 'rgba(10,40,30,0.85)';
    ctx.strokeStyle = '#50ffaa';
    ctx.lineWidth = 2;
    // Below the ship, in empty space — the callout card lives above it.
    const bx = ship.x - 160, by = ship.y + 56;
    ctx.beginPath(); ctx.roundRect(bx, by, 320, 34, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#50ffaa';
    ctx.font = 'bold 17px monospace';
    ctx.fillText('SLINGSHOT +' + ship.slingshotGain + '% SPD • 0 FUEL', bx + 10, by + 23);
  }

  // Callout card on the nearest site — a goal you can read at a glance.
  // Flip to the left of the site when the right side would slide under the
  // discovery-log panel.
  if (site && site.id !== 'home') {
    const left = artifactsAt(map, site.id).length;
    const label = site.name.toUpperCase() + ' • SCAN ' + (site.scanned ? '100%' : '0%') +
      ' • ' + left + ' RELICS' + (site.value ? ' • +' + site.value + ' CR' : '');
    const screenX = (site.x - camX) * scale;
    const flip = screenX > 640;
    ctx.fillStyle = 'rgba(8,18,30,0.85)';
    ctx.strokeStyle = 'rgba(140,200,255,0.7)';
    ctx.lineWidth = 1;
    const cx = flip ? site.x - site.radius - 14 - 330 : site.x + site.radius + 14;
    const cy = site.y - site.radius - 30;
    ctx.beginPath(); ctx.roundRect(cx, cy, 330, 28, 5); ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(flip ? site.x - site.radius : site.x + site.radius, site.y - 6);
    ctx.lineTo(flip ? cx + 330 : cx, cy + 14);
    ctx.stroke();
    ctx.fillStyle = '#cfe6ff';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(label, cx + 8, cy + 19);
  }

  ctx.restore();

  // Sensor fog: dark over everything except scanned ground + the ship.
  drawFog(ctx, view, ship, state, map, scan);
}

function drawPlanet(ctx, p, now) {
  ctx.save();
  ctx.translate(p.x, p.y);
  const g = ctx.createRadialGradient(-p.radius * 0.35, -p.radius * 0.35, 4, 0, 0, p.radius);
  g.addColorStop(0, lighten(p.color));
  g.addColorStop(1, p.color);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, p.radius, 0, Math.PI * 2); ctx.fill();
  // Surface bands.
  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.lineWidth = 5;
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.ellipse(0, i * p.radius * 0.45, p.radius * 0.95, p.radius * 0.22, 0.15, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (p.kind === 'ringed') {
    ctx.strokeStyle = 'rgba(232,182,76,0.8)';
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.ellipse(0, 0, p.radius * 1.7, p.radius * 0.42, -0.35, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(232,182,76,0.4)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(0, 0, p.radius * 1.95, p.radius * 0.5, -0.35, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

function drawShip(ctx, ship, state, now) {
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.angle);
  // Thrust flame.
  if (ship.thrusting) {
    const flick = 14 + Math.random() * 14;
    ctx.fillStyle = 'rgba(255,170,60,0.9)';
    ctx.beginPath();
    ctx.moveTo(-12, -5); ctx.lineTo(-12 - flick, 0); ctx.lineTo(-12, 5); ctx.closePath(); ctx.fill();
  }
  // Hull: amber dart.
  ctx.fillStyle = '#ffb84d';
  ctx.beginPath();
  ctx.moveTo(18, 0); ctx.lineTo(-12, -9); ctx.lineTo(-7, 0); ctx.lineTo(-12, 9); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#0a1420';
  ctx.beginPath(); ctx.arc(6, 0, 3.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // Tethered cargo: relics trail behind on a plasma line (mass you can see).
  if (state.cargo > 0) {
    const n = Math.min(state.cargo, 5);
    ctx.strokeStyle = 'rgba(120,220,255,0.6)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(ship.x - Math.cos(ship.angle) * 14, ship.y - Math.sin(ship.angle) * 14);
    const tx = ship.x - Math.cos(ship.angle) * (14 + n * 12);
    const ty = ship.y - Math.sin(ship.angle) * (14 + n * 12);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.fillStyle = '#ffd76e';
    for (let i = 1; i <= n; i++) {
      ctx.beginPath();
      ctx.arc(ship.x - Math.cos(ship.angle) * (14 + i * 12), ship.y - Math.sin(ship.angle) * (14 + i * 12), 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// Fog of the unexplored: a dark veil with holes where the ship has scanned.
let fogCanvas = null;
function drawFog(ctx, view, ship, state, map, scan) {
  if (!fogCanvas) {
    fogCanvas = document.createElement('canvas');
    fogCanvas.width = view.w; fogCanvas.height = view.h;
  }
  const f = fogCanvas.getContext('2d');
  f.clearRect(0, 0, view.w, view.h);
  f.fillStyle = 'rgba(3,5,12,0.82)';
  f.fillRect(0, 0, view.w, view.h);
  f.globalCompositeOperation = 'destination-out';
  const { camX, camY, scale } = view;
  const toScreen = (x, y) => [(x - camX) * scale, (y - camY) * scale];
  // Ship's own sensor bubble (always open).
  const [sx, sy] = toScreen(ship.x, ship.y);
  const sr = scanRange(state, scan) * scale * 0.9;
  f.beginPath(); f.arc(sx, sy, sr, 0, Math.PI * 2); f.fill();
  // Permanently revealed scan areas.
  for (const r of scan.revealed) {
    const [rx, ry] = toScreen(r.x, r.y);
    f.beginPath(); f.arc(rx, ry, r.r * scale, 0, Math.PI * 2); f.fill();
  }
  // Home is always charted.
  const [hx, hy] = toScreen(map.home.x, map.home.y);
  f.beginPath(); f.arc(hx, hy, 320 * scale, 0, Math.PI * 2); f.fill();
  f.globalCompositeOperation = 'source-over';
  ctx.drawImage(fogCanvas, 0, 0);
}

function lighten(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) + 70);
  const g = Math.min(255, ((n >> 8) & 255) + 70);
  const b = Math.min(255, (n & 255) + 70);
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}
