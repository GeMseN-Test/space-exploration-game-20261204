// map.js — one job: build the star map. 12 worlds, 9 derelicts, 40 artifacts,
// 4 sectors. One fixed seed, so every run (and every screenshot) shows the
// same map. No rendering, no input — just data.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PLANET_NAMES = [
  'Veyra', 'Kessho', 'Tarn', 'Ilyra', 'Bastion', 'Mire',
  'Halcyon', 'Ostrum', 'Pell', 'Nyx', 'Solmar', 'Quill',
];
const PLANET_KINDS = [
  { kind: 'ringed', color: '#e8b64c', radius: 64 },
  { kind: 'ice', color: '#9fd8ff', radius: 46 },
  { kind: 'desert', color: '#d98a4a', radius: 52 },
  { kind: 'jungle', color: '#7ec850', radius: 48 },
  { kind: 'lava', color: '#e05a3a', radius: 44 },
  { kind: 'ocean', color: '#4a90d9', radius: 56 },
  { kind: 'crystal', color: '#c98df0', radius: 42 },
  { kind: 'gas', color: '#d9a05a', radius: 72 },
  { kind: 'rock', color: '#a89a8a', radius: 40 },
  { kind: 'storm', color: '#b8c4d9', radius: 58 },
  { kind: 'ember', color: '#ff7a3c', radius: 46 },
  { kind: 'frost', color: '#cfe8ff', radius: 44 },
];
const DERELICT_NAMES = [
  'VANGUARD-7', 'K-9 RELAY', 'ORPHEUS', 'LONG NIGHT', 'HALCYON DRIFT',
  'MERIDIAN', 'SABLE STAR', 'ECHO PRIME', 'WIDOWMAKER',
];
const RELIC_NAMES = [
  'Ancient Beacon', 'Star Chart Fragment', 'Void Pearl', 'Ion Core', 'First Contact Plaque',
  'Quantum Compass', 'Solar Sail Shard', 'Gravity Lens', 'Time Capsule', 'Alien Seed Vault',
  'Plasma Coil', 'Nebula Orchid', 'Black Box', 'Warp Anchor', 'Crystal Skull',
  'Zero-G Loom', 'Signal Choir', 'Rust Saint', 'Helm of Tides', 'Fossil Star',
  'Mirror Engine', 'Dust Psalm', 'Cold Flame', 'Orbit Bell', 'Hollow Crown',
  'Salt Atlas', 'Moon Moth', 'Iron Hymn',
];
const TECH_NAMES = [
  'Ion Shield Mk.2', 'Deep Scanner Array', 'Cryo Thruster', 'Heavy Clamp Rig',
  'Shield Harmonics', 'Long-Range Ping', 'Fuel Siphon', 'Mag-Lock Arms',
  'Rad Plating', 'Echo Mapper', 'Burn Governor', 'Cargo Webbing',
];

export function buildMap(seed = 20261204) {
  const rnd = mulberry32(seed);
  const W = 4000, H = 4000;
  const planets = [];
  // 12 planets, 3 per sector (quadrant), spread so no two overlap.
  for (let i = 0; i < 12; i++) {
    const sector = Math.floor(i / 3);
    const sx = sector % 2 === 0 ? 300 : W / 2 + 300;
    const sy = sector < 2 ? 300 : H / 2 + 300;
    const px = sx + rnd() * (W / 2 - 700);
    const py = sy + rnd() * (H / 2 - 700);
    const spec = PLANET_KINDS[i];
    planets.push({
      id: 'planet-' + i, name: PLANET_NAMES[i], kind: spec.kind,
      x: px, y: py, radius: spec.radius, color: spec.color,
      gravity: (90000 + spec.radius * 900) * 25, // pull strength for slingshot
      scanned: false, mined: false, sector,
    });
  }
  // One world sits close to Home, so a new pilot's first scan answers
  // at once (a scan that finds nothing on the first try feels dead).
  planets[5].x = W / 2 + 380;
  planets[5].y = H / 2 - 260;
  const home = { id: 'home', name: 'HOME STATION', x: W / 2, y: H / 2, radius: 40, scanned: true };
  // 9 derelicts drift between planets, biased to the outer ring (worth the trip).
  const derelicts = [];
  for (let i = 0; i < 9; i++) {
    const angle = (i / 9) * Math.PI * 2 + rnd() * 0.5;
    const dist = 1250 + rnd() * 650;
    derelicts.push({
      id: 'derelict-' + i, name: DERELICT_NAMES[i],
      x: W / 2 + Math.cos(angle) * dist, y: H / 2 + Math.sin(angle) * dist,
      radius: 26, scanned: false, looted: false,
      relics: 2, value: 380 + Math.floor(rnd() * 260),
    });
  }
  // 40 artifacts: 28 trade relics + 12 tech logs, parked at planets & derelicts.
  const artifacts = [];
  for (let i = 0; i < 28; i++) {
    const host = i < 19 ? planets[i % 12] : derelicts[i % 9];
    artifacts.push({
      id: 'relic-' + i, kind: 'relic', name: RELIC_NAMES[i],
      hostId: host.id, value: 240 + Math.floor(rnd() * 420), taken: false,
    });
  }
  for (let i = 0; i < 12; i++) {
    const host = i % 2 === 0 ? planets[(i * 5) % 12] : derelicts[i % 9];
    artifacts.push({
      id: 'tech-' + i, kind: 'tech', name: TECH_NAMES[i],
      hostId: host.id, buff: TECH_NAMES[i], taken: false,
    });
  }
  // Asteroid belt: one hazard ring, plus drifting rocks.
  const asteroids = [];
  for (let i = 0; i < 46; i++) {
    const angle = rnd() * Math.PI * 2;
    const dist = 950 + rnd() * 220;
    asteroids.push({
      x: W / 2 + Math.cos(angle) * dist, y: H / 2 + Math.sin(angle) * dist,
      r: 8 + rnd() * 16, vx: (rnd() - 0.5) * 12, vy: (rnd() - 0.5) * 12,
    });
  }
  // Background stars (fixed, drawn cheaply).
  const stars = [];
  for (let i = 0; i < 420; i++) {
    stars.push({ x: rnd() * W, y: rnd() * H, r: rnd() * 1.6 + 0.4, tw: rnd() * 6.28 });
  }
  return { W, H, planets, home, derelicts, artifacts, asteroids, stars, seed };
}

// Artifacts parked at one site (planet or derelict), still uncollected.
export function artifactsAt(map, siteId) {
  return map.artifacts.filter((a) => a.hostId === siteId && !a.taken);
}

// The nearest site of any kind to a point — used for the callout card.
export function nearestSite(map, x, y) {
  let best = null, bestD = Infinity;
  const all = [...map.planets, ...map.derelicts, map.home];
  for (const s of all) {
    const d = Math.hypot(s.x - x, s.y - y) - s.radius;
    if (d < bestD) { bestD = d; best = s; }
  }
  return { site: best, dist: bestD };
}
