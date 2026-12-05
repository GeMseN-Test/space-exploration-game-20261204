// shots.js — one job: deterministic screenshot staging. ?shot=cover|flight|
// salvage|summary (plus &seed=) puts the game in a fixed, photogenic state:
// the ship mid-slingshot, the scan mid-pulse, a fresh salvage, a full 40/40.
// The game itself never reads this in normal play — only the URL says so.
import { logDiscovery } from './state.js';
import { artifactsAt } from './map.js';

export function applyShot(shot, ship, state, map, scan) {
  const ringed = map.planets[0]; // Veyra, the ringed world — the cover star
  if (shot === 'cover') {
    // Mid-game, dense: ship slingshotting Veyra, scan pulse out, log full.
    ringed.scanned = true; // the cover world is charted — callout reads SCAN 100%
    ship.x = ringed.x - ringed.radius - 180;
    ship.y = ringed.y + 60;
    ship.vx = 210; ship.vy = -140; ship.angle = -0.6;
    ship.slingshotBadge = 999; // badge stays on for the still
    ship.slingshotGain = 42;
    state.slingshots = 7;
    state.scans = 11;
    state.fuel = 62;
    state.cargo = 14; state.cargoMass = 1.42;
    state.relics = 9; state.techLogs = 5;
    state.credits = 3840;
    state.clock = 14 * 60 + 22;
    state.worldsMapped = 6; state.sectorsMapped = 2;
    state.modules.ionShield = true;
    state.modules.deepScanner = true;
    scan.pulses.push({ x: ship.x, y: ship.y, r: 300, max: 520 });
    scan.revealed.push({ x: ship.x, y: ship.y, r: 520 });
    scan.revealed.push({ x: map.home.x, y: map.home.y, r: 700 });
    // Cover must read as a charted map, not one bubble in the dark: open
    // the ground around Veyra, Kessho and the belt too.
    scan.revealed.push({ x: ringed.x, y: ringed.y, r: 560 });
    scan.revealed.push({ x: map.planets[1].x, y: map.planets[1].y, r: 480 });
    scan.revealed.push({ x: map.W / 2 + 1060, y: map.H / 2, r: 420 });
    seedLog(state, map, 7);
    return { camX: ship.x - 640, camY: ship.y - 400 };
  }
  if (shot === 'flight') {
    // Close-up: skimming the ice world Kessho, scan pulse opening the fog.
    const ice = map.planets[1];
    ship.x = ice.x - 320; ship.y = ice.y + 180;
    ship.vx = 160; ship.vy = -40; ship.angle = -0.25;
    state.fuel = 62; state.cargo = 6; state.cargoMass = 1.18;
    state.relics = 4; state.techLogs = 2;
    state.credits = 1980;
    state.scans = 5; state.slingshots = 2;
    state.clock = 9 * 60 + 41;
    state.worldsMapped = 3; state.sectorsMapped = 1;
    state.modules.deepScanner = true;
    scan.pulses.push({ x: ship.x, y: ship.y, r: 180, max: 520 });
    scan.revealed.push({ x: ship.x, y: ship.y, r: 520 });
    seedLog(state, map, 4);
    return { camX: ship.x - 640, camY: ship.y - 400 };
  }
  if (shot === 'salvage') {
    // Docked at derelict K-9, fresh salvage: module unlocked, tether visible.
    const der = map.derelicts[1]; // K-9 RELAY
    der.scanned = true;
    ship.x = der.x - 60; ship.y = der.y + 40;
    ship.vx = 0; ship.vy = 0; ship.angle = 0.4;
    state.dockedAt = der.id;
    state.fuel = 48; state.cargo = 15; state.cargoMass = 1.45;
    state.relics = 10; state.techLogs = 5;
    state.credits = 4320;
    state.scans = 9; state.slingshots = 3;
    state.clock = 18 * 60 + 5;
    state.worldsMapped = 8; state.sectorsMapped = 3;
    state.modules.ionShield = true;
    state.modules.deepScanner = true;
    state.modules.cryoThruster = true;
    // The fresh find sits on top of the log.
    logDiscovery(state, '◆', 'SALVAGED: ANCIENT BEACON', 'from K-9 RELAY · +480 CR at Home Station');
    logDiscovery(state, '⬢', 'TECH LOG: CRYO THRUSTER', 'module unlocked — Cryo Thruster');
    seedLog(state, map, 4);
    scan.revealed.push({ x: ship.x, y: ship.y, r: 620 });
    return { camX: ship.x - 640, camY: ship.y - 400 };
  }
  if (shot === 'summary') {
    // Mission complete: 40/40, full log, whole map charted, route replay.
    for (const a of map.artifacts) a.taken = true;
    for (const p of map.planets) p.scanned = true;
    for (const d of map.derelicts) { d.scanned = true; d.looted = true; }
    state.cargo = 28; state.relics = 28; state.techLogs = 12;
    state.credits = 12480;
    state.fuel = 100;
    state.clock = 2 * 3600 + 41 * 60 + 10;
    state.worldsMapped = 12; state.sectorsMapped = 4;
    state.modules.ionShield = true;
    state.modules.deepScanner = true;
    state.modules.cryoThruster = true;
    state.modules.heavyClamp = true;
    state.slingshots = 23;
    state.scans = 31;
    state.over = true;
    ship.x = map.home.x + 140; ship.y = map.home.y + 60;
    ship.vx = 0; ship.vy = 0;
    // Route replay: one smooth loop around Home, not a scribble.
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2 * 1.25;
      const r = 620 + 260 * Math.sin(i * 0.22);
      ship.trail.push({
        x: map.home.x + Math.cos(a) * r,
        y: map.home.y + Math.sin(a) * r * 0.8,
      });
    }
    scan.revealed.push({ x: map.home.x, y: map.home.y, r: 2600 });
    logDiscovery(state, '★', 'MISSION COMPLETE — 40/40 ARTIFACTS', 'all worlds mapped · 12 tech logs · 23 slingshots');
    seedLog(state, map, 5);
    return { camX: ship.x - 640, camY: ship.y - 400 };
  }
  return null;
}

// Pre-fill the log with plausible earlier finds so staged shots read as mid-game.
// Newest first, 90 seconds apart, never before T+00:00.
function seedLog(state, map, count) {
  const lines = [
    ['◉', 'WORLD MAPPED: VEYRA', 'ringed world · 3 artifacts on sensors'],
    ['◆', 'SALVAGED: VOID PEARL', 'from Veyra · +610 CR at Home Station'],
    ['✦', 'DERELICT FOUND: VANGUARD-7', '2 relics aboard · est. +480 CR'],
    ['◉', 'WORLD MAPPED: KESSHO', 'ice world · 2 artifacts on sensors'],
    ['◆', 'SALVAGED: STAR CHART FRAGMENT', 'from Kessho · +355 CR at Home Station'],
    ['⛏', 'MINED: TARN', '+15 fuel · raw ore refined aboard'],
    ['◉', 'WORLD MAPPED: ILYRA', 'jungle world · 4 artifacts on sensors'],
  ];
  for (let i = Math.min(count, lines.length) - 1; i >= 0; i--) {
    const [icon, title, detail] = lines[i];
    state.log.push({ icon, title, detail, at: Math.max(0, state.clock - (count - i) * 90) });
  }
}
