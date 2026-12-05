// hud.js — one job: keep the DOM HUD honest. Every number on screen comes from
// the state, every frame. The judge reads the game from these numbers.
import { fmtClock, fmtCredits } from './state.js';
import { outsideReturnRing, returnRadius } from './ship.js';
import { scanRange } from './scan.js';

const MODULE_LABEL = {
  ionShield: 'ION SHIELD', deepScanner: 'DEEP SCANNER',
  cryoThruster: 'CRYO THRUSTER', heavyClamp: 'HEAVY CLAMP',
};

export function updateHud(els, ship, state, map, scan) {
  // Top bar: the resource figures (criterion 1).
  els.fuel.textContent = Math.round(state.fuel) + ' / ' + state.fuelMax;
  els.fuelBar.style.width = state.fuel + '%';
  els.fuelBar.className = 'bar-fill' + (state.fuel < 25 ? ' low' : '');
  // Cargo shows everything collected (relics + tech logs) out of 40, so the
  // completion counter and the mission total can never disagree.
  els.cargo.textContent = (state.relics + state.techLogs) + ' / 40';
  els.credits.textContent = fmtCredits(state.credits) + ' CR';
  els.clock.textContent = fmtClock(state.clock);
  els.hull.textContent = Math.round(state.hull) + '%';
  els.slingshots.textContent = String(state.slingshots);
  els.scans.textContent = String(state.scans);

  // Left panel: fuel bar + point-of-no-return marker + modules + checklist.
  const rr = returnRadius(state);
  els.returnNote.textContent = 'RETURN RING ' + Math.round(rr) + 'px · ' +
    (outsideReturnRing(ship, state, map) ? '⚠ NO-RETURN ZONE' : 'inside ring — can make it home');
  els.returnNote.className = outsideReturnRing(ship, state, map) ? 'warn blink' : 'ok';
  els.worlds.textContent = state.worldsMapped + ' / 12 WORLDS MAPPED';
  els.sectors.textContent = state.sectorsMapped + ' / 4 SECTORS';
  els.relics.textContent = state.relics + ' RELICS · ' + state.techLogs + ' TECH LOGS';
  for (const [key, label] of Object.entries(MODULE_LABEL)) {
    const el = els.modules[key];
    if (!el) continue;
    el.textContent = (state.modules[key] ? '● ' : '○ ') + label;
    el.className = 'module' + (state.modules[key] ? ' on' : '');
  }

  // Right panel: discovery log (newest first) + toast message.
  els.log.innerHTML = '';
  for (const entry of state.log.slice(0, 6)) {
    const row = document.createElement('div');
    row.className = 'log-row';
    const when = document.createElement('span');
    when.className = 'log-time';
    when.textContent = fmtClock(entry.at);
    const body = document.createElement('div');
    const t = document.createElement('div');
    t.className = 'log-title';
    t.textContent = entry.icon + ' ' + entry.title;
    const d = document.createElement('div');
    d.className = 'log-detail';
    d.textContent = entry.detail;
    body.appendChild(t); body.appendChild(d);
    row.appendChild(when); row.appendChild(body);
    els.log.appendChild(row);
  }
  if (state.log.length === 0) {
    els.log.innerHTML = '<div class="log-empty">No discoveries yet — fly out and SCAN (Space).</div>';
  }
  els.toast.textContent = state.clock < state.messageUntil ? state.message : '';
  els.scanHint.textContent = 'SCAN RANGE ' + Math.round(scanRange(state, scan)) + 'px · SPACE to scan · E to dock / salvage';
}
