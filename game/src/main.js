// main.js — one job: boot the game and run the loop. Input, camera, timing.
// Everything else lives in its own file: state, map, ship, scan, render, hud.
import { createState, logDiscovery, fmtClock } from './state.js';
import { buildMap, artifactsAt, nearestSite } from './map.js';
import { createShip, stepShip, outsideReturnRing } from './ship.js';
import { createScan, fireScan, dockTarget, collectAtSite, dockHome, minePlanet } from './scan.js';
import { drawWorld } from './render.js';
import { updateHud } from './hud.js';
import { sfx } from './audio.js';
import { applyShot } from './shots.js';

const params = new URLSearchParams(location.search);
const seed = parseInt(params.get('seed') || '20261204', 10);
const shot = params.get('shot');

const map = buildMap(seed);
const state = createState();
const ship = createShip(map);
const scan = createScan();

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const els = {
  fuel: document.getElementById('fuel'), fuelBar: document.getElementById('fuel-bar'),
  cargo: document.getElementById('cargo'), credits: document.getElementById('credits'),
  clock: document.getElementById('clock'), hull: document.getElementById('hull'),
  slingshots: document.getElementById('slingshots'), scans: document.getElementById('scans'),
  returnNote: document.getElementById('return-note'),
  worlds: document.getElementById('worlds'), sectors: document.getElementById('sectors'),
  relics: document.getElementById('relics'),
  modules: {
    ionShield: document.getElementById('mod-ion'),
    deepScanner: document.getElementById('mod-scan'),
    cryoThruster: document.getElementById('mod-thrust'),
    heavyClamp: document.getElementById('mod-clamp'),
  },
  log: document.getElementById('log'), toast: document.getElementById('toast'),
  scanHint: document.getElementById('scan-hint'),
  overlay: document.getElementById('overlay'),
  overlayTitle: document.getElementById('overlay-title'),
  overlayBody: document.getElementById('overlay-body'),
};

// Camera follows the ship; staged shots pin it.
let cam = { x: ship.x - 640, y: ship.y - 400 };
let shotCam = null;
if (shot) shotCam = applyShot(shot, ship, state, map, scan);

// Input: keyboard + mouse. Click sets a waypoint marker (trajectory preview).
const keys = { up: false, down: false, left: false, right: false };
let waypoint = null;
const KEYMAP = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
window.addEventListener('keydown', (e) => {
  if (KEYMAP[e.code]) { keys[KEYMAP[e.code]] = true; e.preventDefault(); }
  if (e.code === 'Space') { e.preventDefault(); doScan(); }
  if (e.code === 'KeyE') doInteract();
  if (e.code === 'KeyM') sfx.toggleMute();
  if (e.code === 'Enter' && !started) startGame();
});
window.addEventListener('keyup', (e) => { if (KEYMAP[e.code]) keys[KEYMAP[e.code]] = false; });
canvas.addEventListener('click', (e) => {
  const r = canvas.getBoundingClientRect();
  waypoint = { x: cam.x + (e.clientX - r.left), y: cam.y + (e.clientY - r.top) };
  if (started) doScan();
});
document.getElementById('btn-scan').addEventListener('click', doScan);
document.getElementById('btn-dock').addEventListener('click', doInteract);
document.getElementById('btn-start').addEventListener('click', startGame);

let started = !!shot; // staged shots skip the title screen
// Debug handle for play-testing (read-only inspection from the console).
window.__game = { state, ship, map, scan, keys };
window.__version = 'slingshot-horizon-1.0';
let last = performance.now();
let warnedNoReturn = false;

function doScan() {
  if (!started || state.over) return;
  if (fireScan(ship, state, map, scan)) sfx.scan();
}

function doInteract() {
  if (!started || state.over) return;
  if (state.dockedAt) {
    const site = [...map.planets, ...map.derelicts, map.home].find((s) => s.id === state.dockedAt);
    if (!site) { state.dockedAt = null; return; }
    if (site.id === 'home') { dockHome(ship, state, map); sfx.dock(); }
    else if (site.kind) { minePlanet(state, site); collectAtSite(ship, state, map, site); sfx.pickup(); }
    else { collectAtSite(ship, state, map, site); sfx.pickup(); }
    state.dockedAt = null;
    return;
  }
  const site = dockTarget(ship, state, map);
  if (site) {
    state.dockedAt = site.id;
    ship.vx = 0; ship.vy = 0;
    sfx.dock();
    if (site.id === 'home') {
      state.message = 'DOCKED AT HOME — press E to sell + refuel';
    } else if (site.kind) {
      state.message = 'DOCKED AT ' + site.name.toUpperCase() + ' — press E to mine + salvage';
    } else {
      state.message = 'DOCKED AT ' + site.name + ' — press E to salvage';
    }
    state.messageUntil = state.clock + 5;
  }
}

function startGame() {
  started = true;
  els.overlay.style.display = 'none';
  logDiscovery(state, '🚀', 'LAUNCHED FROM HOME STATION', 'mission clock running · 40 artifacts out there');
}

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  // Staged shots are frozen stills: no physics, no clock, no drift.
  if (started && !state.over && !shot) {
    state.clock += dt;
    stepShip(ship, state, map, keys, dt);
    // Scan pulse expansion + cooldown.
    for (const pu of scan.pulses) pu.r += 420 * dt;
    scan.pulses = scan.pulses.filter((pu) => pu.r < pu.max);
    if (scan.cooldown > 0) scan.cooldown -= dt;
    // Asteroid drift.
    for (const a of map.asteroids) {
      a.x += a.vx * dt; a.y += a.vy * dt;
      if (a.x < 0 || a.x > map.W) a.vx *= -1;
      if (a.y < 0 || a.y > map.H) a.vy *= -1;
    }
    // Slingshot sound once per assist.
    if (ship.slingshotBadge > 2.4) sfx.slingshot();
    // No-return warning (once per crossing).
    const outside = outsideReturnRing(ship, state, map);
    if (outside && !warnedNoReturn) { warnedNoReturn = true; sfx.warn(); }
    if (!outside) warnedNoReturn = false;
    // Auto-dock prompt: show hint when a dock is possible.
    if (!state.dockedAt) {
      const site = dockTarget(ship, state, map);
      if (site) { state.message = 'IN DOCK RANGE: ' + site.name.toUpperCase() + ' — press E'; state.messageUntil = state.clock + 0.5; }
    }
    // Win check.
    if (state.cargo + state.techLogs >= 40 && !state.over) {
      state.over = true;
      sfx.win();
      showWinPanel();
    }
  }
  // Camera: staged shots pin it; live play follows the ship smoothly.
  if (shotCam) { cam.x = shotCam.camX; cam.y = shotCam.camY; }
  else {
    cam.x += ((ship.x - 640) - cam.x) * 0.08;
    cam.y += ((ship.y - 400) - cam.y) * 0.08;
  }
  drawWorld(ctx, { camX: cam.x, camY: cam.y, scale: 1, w: 1280, h: 800 }, ship, state, map, scan, now);
  updateHud(els, ship, state, map, scan);
  requestAnimationFrame(frame);
}

function showOverlay(title, body) {
  els.overlayTitle.textContent = title;
  els.overlayBody.textContent = body;
  els.overlay.style.display = 'flex';
  document.getElementById('btn-start').textContent = 'FLY AGAIN';
  document.getElementById('btn-start').onclick = () => location.reload();
}

// A win is a centred panel, not a full-screen dim: the map, the numbers and
// the log stay visible around it — that is what shot 4 is for.
function showWinPanel() {
  els.overlay.classList.add('win');
  showOverlay('MISSION COMPLETE — 40/40 ARTIFACTS',
    'All 12 worlds mapped · 12 tech logs · ' + state.slingshots + ' slingshots · ' +
    fmtClock(state.clock) + ' mission time · ' + state.credits.toLocaleString('en-US') + ' CR banked.');
}

// Staged shots render one frozen frame for the screenshot, then keep looping.
if (shot) {
  els.overlay.style.display = 'none';
  if (state.over) showWinPanel();
  // Freeze the staged state: no physics drift between load and screenshot.
  drawWorld(ctx, { camX: shotCam.camX, camY: shotCam.camY, scale: 1, w: 1280, h: 800 }, ship, state, map, scan, 1200);
  updateHud(els, ship, state, map, scan);
  document.title = 'SLINGSHOT HORIZON — shot ' + shot;
}
requestAnimationFrame(frame);
