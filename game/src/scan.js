// scan.js — one job: finding things. Scan pulses reveal the fog, mark worlds
// mapped, and fill the discovery log. Docking + collecting live here too.
import { artifactsAt, nearestSite } from './map.js';
import { logDiscovery } from './state.js';

export function createScan() {
  return {
    pulses: [],       // expanding rings {x, y, r, max}
    range: 520,       // base scan radius (Deep Scanner +40%)
    revealed: [],     // {x, y, r} holes punched in the sensor fog
    cooldown: 0,
  };
}

export function scanRange(state, scan) {
  return scan.range * (state.modules.deepScanner ? 1.4 : 1);
}

// Fire a scan pulse (Space or click). Reveals sites inside the radius.
export function fireScan(ship, state, map, scan) {
  if (scan.cooldown > 0) return false;
  scan.cooldown = 1.2;
  state.scans += 1;
  const range = scanRange(state, scan);
  scan.pulses.push({ x: ship.x, y: ship.y, r: 20, max: range });
  scan.revealed.push({ x: ship.x, y: ship.y, r: range });
  let found = 0;
  for (const p of map.planets) {
    const d = Math.hypot(p.x - ship.x, p.y - ship.y);
    if (d < range && !p.scanned) {
      p.scanned = true;
      state.worldsMapped = map.planets.filter((q) => q.scanned).length;
      state.sectorsMapped = new Set(map.planets.filter((q) => q.scanned).map((q) => q.sector)).size;
      logDiscovery(state, '◉', 'WORLD MAPPED: ' + p.name.toUpperCase(),
        p.kind + ' world · ' + artifactsAt(map, p.id).length + ' artifacts on sensors');
      found += 1;
    }
  }
  for (const dSite of map.derelicts) {
    const d = Math.hypot(dSite.x - ship.x, dSite.y - ship.y);
    if (d < range && !dSite.scanned) {
      dSite.scanned = true;
      logDiscovery(state, '✦', 'DERELICT FOUND: ' + dSite.name,
        dSite.relics + ' relics aboard · est. +' + dSite.value + ' CR');
      found += 1;
    }
  }
  if (found === 0) {
    state.message = 'SCAN: nothing new in range';
    state.messageUntil = state.clock + 3;
  }
  return true;
}

// Docking: close + slow near a site. Returns the site or null.
export function dockTarget(ship, state, map) {
  if (state.dockedAt) return null;
  const { site, dist } = nearestSite(map, ship.x, ship.y);
  const speed = Math.hypot(ship.vx, ship.vy);
  if (site && dist < 40 && speed < 140) return site;
  return null;
}

// Collect everything parked at the docked site. Relics go to cargo (sold at
// Home); tech logs apply their buff at once and light a module slot.
export function collectAtSite(ship, state, map, site) {
  const items = artifactsAt(map, site.id);
  if (items.length === 0) {
    state.message = site.name + ': nothing left to salvage';
    state.messageUntil = state.clock + 3;
    return 0;
  }
  let gained = 0;
  for (const a of items) {
    a.taken = true;
    gained += 1;
    if (a.kind === 'relic') {
      state.relics += 1;
      state.cargo += 1;
      state.cargoMass = 1 + state.cargo * 0.03;
      logDiscovery(state, '◆', 'SALVAGED: ' + a.name.toUpperCase(),
        'from ' + site.name + ' · +' + a.value + ' CR at Home Station');
    } else {
      state.techLogs += 1;
      applyTech(state, a.name);
      logDiscovery(state, '⬢', 'TECH LOG: ' + a.name.toUpperCase(),
        'module unlocked — ' + a.name);
    }
  }
  state.message = 'SALVAGE +' + gained + ' · cargo ' + (state.relics + state.techLogs) + '/40';
  state.messageUntil = state.clock + 4;
  if (state.cargo + state.techLogs >= 40) state.over = true;
  return gained;
}

// 12 tech logs unlock 4 modules, 3 logs each, in a fixed order.
const MODULE_ORDER = ['ionShield', 'deepScanner', 'cryoThruster', 'heavyClamp'];
const MODULE_LABEL = {
  ionShield: 'ION SHIELD', deepScanner: 'DEEP SCANNER',
  cryoThruster: 'CRYO THRUSTER', heavyClamp: 'HEAVY CLAMP',
};
export function applyTech(state, name) {
  const idx = Math.min(Math.floor((state.techLogs - 1) / 3), 3);
  const key = MODULE_ORDER[idx];
  if (!state.modules[key]) {
    state.modules[key] = true;
    state.message = 'MODULE ONLINE: ' + MODULE_LABEL[key];
    state.messageUntil = state.clock + 5;
  }
}

// Docked at Home: sell relics, refill fuel, repair hull.
export function dockHome(ship, state, map) {
  const sold = state.relics;
  let value = 0;
  for (const a of map.artifacts) {
    if (a.kind === 'relic' && a.taken && !a.sold) { value += a.value; a.sold = true; }
  }
  state.credits += value;
  state.relics = 0;
  state.cargo = 0;
  state.cargoMass = 1;
  state.fuel = state.fuelMax;
  state.hull = 100;
  if (sold > 0) {
    logDiscovery(state, '$', 'SOLD ' + sold + ' RELICS AT HOME',
      '+' + value.toLocaleString('en-US') + ' CR · fuel + hull restored');
  }
  state.message = sold > 0 ? 'SOLD +' + value.toLocaleString('en-US') + ' CR · refuelled' : 'HOME — refuelled + repaired';
  state.messageUntil = state.clock + 4;
}

// Docked at a planet: mine raw fuel (+15) once per planet.
export function minePlanet(state, planet) {
  if (planet.mined) return false;
  planet.mined = true;
  state.fuel = Math.min(state.fuelMax, state.fuel + 15);
  logDiscovery(state, '⛏', 'MINED: ' + planet.name.toUpperCase(), '+15 fuel · raw ore refined aboard');
  return true;
}
