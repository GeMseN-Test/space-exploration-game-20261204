// ship.js — one job: fly the ship. Thrust, drift, gravity slingshot, collisions.
// Pure physics on the state; rendering lives in render.js.
export function createShip(map) {
  return {
    x: map.home.x + 140, y: map.home.y + 60,
    vx: 0, vy: 0, angle: -0.6,
    thrusting: false,
    trail: [],          // travelled route, drawn dotted (the "been there" line)
    slingshotBadge: 0, // seconds left showing the SLINGSHOT badge
    slingshotGain: 0,  // last assist speed gain, shown in the badge
  };
}

const THRUST = 150;      // px/s^2 at full thrust
const MAX_SPEED = 340;
const FUEL_BURN = 3.2;   // fuel per second at full thrust

// One physics step. keys: {up,down,left,right}. dt in seconds.
export function stepShip(ship, state, map, keys, dt) {
  // Docked: the ship sits still — no gravity, no drift, no fuel burn.
  if (state.dockedAt) {
    ship.vx = 0; ship.vy = 0; ship.thrusting = false;
    return;
  }
  const mass = state.cargoMass * (state.modules.heavyClamp ? 0.6 : 1);
  const thrustMul = state.modules.cryoThruster ? 1.25 : 1;
  const burnMul = state.modules.cryoThruster ? 0.85 : 1;

  // Thrust: WASD / arrows. Burns fuel; no fuel = no thrust (drift only).
  let ax = 0, ay = 0;
  if (keys.up) ay -= 1;
  if (keys.down) ay += 1;
  if (keys.left) ax -= 1;
  if (keys.right) ax += 1;
  const wantThrust = (ax !== 0 || ay !== 0) && state.fuel > 0 && !state.dockedAt;
  ship.thrusting = wantThrust;
  if (wantThrust) {
    const len = Math.hypot(ax, ay);
    ship.vx += (ax / len) * THRUST * thrustMul * dt / mass;
    ship.vy += (ay / len) * THRUST * thrustMul * dt / mass;
    ship.angle = Math.atan2(ay, ax);
    state.fuel = Math.max(0, state.fuel - FUEL_BURN * burnMul * dt * (0.7 + 0.3 * mass));
  }

  // Gravity: every planet pulls. Close pass = free speed (the slingshot).
  // Pull is strong enough to bend a fast pass visibly — a slingshot you can
  // see on a still screenshot, not a rounding error.
  let nearPlanet = null, nearD = Infinity;
  for (const p of map.planets) {
    const dx = p.x - ship.x, dy = p.y - ship.y;
    const d = Math.hypot(dx, dy);
    if (d < p.radius + 260 && d > p.radius + 4) {
      const pull = p.gravity / (d * d);
      ship.vx += (dx / d) * pull * dt;
      ship.vy += (dy / d) * pull * dt;
    }
    // Never let a planet swallow the ship: push out to the surface.
    if (d < p.radius + 14) {
      const nx = dx / (d || 1), ny = dy / (d || 1);
      ship.x = p.x - nx * (p.radius + 14);
      ship.y = p.y - ny * (p.radius + 14);
      const radial = ship.vx * nx + ship.vy * ny;
      if (radial < 0) { ship.vx -= radial * nx; ship.vy -= radial * ny; }
    }
    if (d < nearD) { nearD = d; nearPlanet = p; }
  }
  // Slingshot assist: inside a planet's gravity ring and moving fast.
  const speed = Math.hypot(ship.vx, ship.vy);
  if (nearPlanet && nearD < nearPlanet.radius + 220 && speed > 150 && !state.dockedAt) {
    if (ship.slingshotBadge <= 0) {
      state.slingshots += 1;
      ship.slingshotGain = Math.round((speed - 150) / 10) + 18; // % shown in badge
      ship.slingshotBadge = 2.5;
    }
  }
  if (ship.slingshotBadge > 0) ship.slingshotBadge -= dt;

  // Gentle drag so the ship settles; cap speed.
  ship.vx *= (1 - 0.02 * dt);
  ship.vy *= (1 - 0.02 * dt);
  const sp = Math.hypot(ship.vx, ship.vy);
  if (sp > MAX_SPEED) { ship.vx = (ship.vx / sp) * MAX_SPEED; ship.vy = (ship.vy / sp) * MAX_SPEED; }

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  // World bounds: soft bounce.
  if (ship.x < 40) { ship.x = 40; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > map.W - 40) { ship.x = map.W - 40; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < 40) { ship.y = 40; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > map.H - 40) { ship.y = map.H - 40; ship.vy = -Math.abs(ship.vy) * 0.5; }

  // Trail: one point every ~90ms while moving.
  if (sp > 20 && ship.trail.length < 600) {
    const last = ship.trail[ship.trail.length - 1];
    if (!last || Math.hypot(ship.x - last.x, ship.y - last.y) > 26) {
      ship.trail.push({ x: ship.x, y: ship.y });
    }
  }

  // Asteroid hits chip the hull.
  for (const a of map.asteroids) {
    const d = Math.hypot(a.x - ship.x, a.y - ship.y);
    if (d < a.r + 12 && !state.dockedAt) {
      state.hull = Math.max(0, state.hull - 5);
      // shove the ship away so one rock cannot drain the hull in a second
      ship.vx += ((ship.x - a.x) / (d || 1)) * 120;
      ship.vy += ((ship.y - a.y) / (d || 1)) * 120;
      a.x += 400; a.y += 400; // rock tumbles away
    }
  }

  // Fuel empty, far from home: rescue tow (soft fail, never a hard game over).
  if (state.fuel <= 0 && !state.dockedAt) {
    const homeD = Math.hypot(map.home.x - ship.x, map.home.y - ship.y);
    if (homeD > 420 && speed < 30) {
      state.rescued += 1;
      state.credits = Math.max(0, state.credits - Math.round(state.credits * 0.2));
      state.fuel = 50;
      ship.x = map.home.x + 140; ship.y = map.home.y + 60;
      ship.vx = 0; ship.vy = 0;
      state.message = 'RESCUE TOW — fuel 50, credits -20%';
      state.messageUntil = state.clock + 6;
    }
  }
}

// Fuel Return Ring: how far can the ship fly out AND still make it home?
// One fuel unit buys ~14px of thrust flight. The ring is drawn around Home.
export function returnRadius(state) {
  return state.fuel * 14;
}

export function outsideReturnRing(ship, state, map) {
  const homeD = Math.hypot(map.home.x - ship.x, map.home.y - ship.y);
  return homeD > returnRadius(state);
}
