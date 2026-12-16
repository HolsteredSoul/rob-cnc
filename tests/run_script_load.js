'use strict';

const { createSandbox, loadGameScripts, fireDOMContentLoaded } = require('./browser_sandbox');

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

try {
  const sandbox = createSandbox();
  assert(sandbox.module === undefined, 'sandbox leaked Node module');
  assert(sandbox.require === undefined, 'sandbox leaked Node require');
  assert(sandbox.exports === undefined, 'sandbox leaked Node exports');

  const scripts = loadGameScripts(sandbox, { includeMain: true });
  console.log('loaded scripts:', scripts.join(', '));
  assert(scripts.every((s) => !s.startsWith('http')), 'scripts must be local <script src> files');
  assert(scripts.indexOf('js/engine/scene_resources.js') !== -1, 'scene resource helper must load before model scripts');

  fireDOMContentLoaded(sandbox);

  assert(typeof sandbox.THREE === 'object', 'THREE was not installed on window (possible module leak)');
  assert(sandbox.hud, 'window.hud missing after DOMContentLoaded');
  assert(sandbox.hud.ctx, 'window.hud.ctx missing');
  assert(sandbox.gameContext, 'window.gameContext missing');

  const ctx = sandbox.hud.ctx;
  ctx.missionManager.loadMission(0, 'easy');
  sandbox.hud.refreshBuildCards();

  const playerBuildings = ctx.entityManager.getPlayerBuildings();
  const playerUnits = ctx.entityManager.getPlayerUnits();
  const hq = playerBuildings.find((b) => b.type === 'command_center');
  assert(!!hq, 'Mission 1 missing player command center');
  assert(playerUnits.length >= 4, 'Mission 1 missing starter units (got ' + playerUnits.length + ')');

  const creditsEl = sandbox.document.getElementById('credits-val');
  sandbox.hud.update(0.016);
  const creditsText = creditsEl.textContent;
  console.log('credits display:', creditsText);
  const creditsNum = Number(String(creditsText).replace(/[^0-9]/g, ''));
  assert(creditsNum > 0, 'credits display is not a positive number: ' + creditsText);

  const mover = playerUnits[0];
  const x0 = mover.position.x;
  const z0 = mover.position.z;
  mover.moveTo(x0 + 12, z0 + 8, ctx.pathfinding);
  assert(mover.waypoints.length > 0, 'move order did not assign waypoints');
  const wp = mover.waypoints[mover.waypoints.length - 1];
  const destChanged = (wp.x !== x0) || (wp.z !== z0);
  assert(destChanged, 'move order did not change unit waypoint/position');

  const grid = sandbox.document.getElementById('build-grid');
  const cards = grid ? Array.from(grid.querySelectorAll('.build-card')) : [];
  assert(cards.length > 0, 'sidebar has no structure/infantry cards');
  const types = cards.map((c) => c.dataset.type);
  assert(types.indexOf('power_plant') !== -1, 'structures tab missing power plant card');
  console.log('sidebar cards:', types.join(', '));

  const locked = cards.filter((c) => c.classList.contains('locked')).map((c) => c.dataset.type);
  const unlocked = cards.filter((c) => !c.classList.contains('locked')).map((c) => c.dataset.type);
  console.log('locked cards:', locked.join(', ') || '(none)');
  console.log('unlocked cards:', unlocked.join(', ') || '(none)');
  assert(unlocked.indexOf('power_plant') !== -1, 'power plant should be unlocked at mission start');
  assert(locked.indexOf('ore_refinery') !== -1 || locked.indexOf('war_factory') !== -1, 'tech-gated cards should be locked');
  assert(typeof sandbox.isPlayerRadarOperational === 'function' && !sandbox.isPlayerRadarOperational(ctx), 'missing radar must not be operational');
  const powerCard = cards.find((c) => c.dataset.type === 'power_plant');
  assert(powerCard && powerCard._listeners && powerCard._listeners.keydown, 'power plant card is not keyboard wired');
  powerCard._listeners.keydown[0]({ type: 'keydown', key: 'Enter', preventDefault() {}, stopPropagation() {} });
  assert(ctx.inputManager.placementBuildingType === 'power_plant', 'Enter should activate a focused build card');
  ctx.inputManager.cancelBuildingPlacement();

  const renderer = ctx.renderer;
  // Locked hover must run on movement, use virtual coordinates, and clear off-card.
  const originalElementFromPoint = sandbox.document.elementFromPoint;
  renderer.pointerLocked = true;
  renderer.virtualCursor = { x: 123, y: 234 };
  sandbox.document.elementFromPoint = (x, y) => {
    assert(x === 123 && y === 234, 'tooltip hit-test used lock-element coordinates');
    return powerCard;
  };
  ctx.inputManager.onMouseMove({ clientX: 500, clientY: 400 });
  assert(sandbox.hud.tooltipEl.style.display === 'block', 'locked movement did not show build tooltip');
  assert(sandbox.document.getElementById('tooltip-title').textContent === 'Power Plant', 'wrong virtual hover tooltip');
  sandbox.document.elementFromPoint = () => null;
  ctx.inputManager.onMouseMove({ clientX: 500, clientY: 400 });
  assert(sandbox.hud.tooltipEl.style.display === 'none', 'locked tooltip remained after leaving card');
  sandbox.document.elementFromPoint = originalElementFromPoint;
  renderer.pointerLocked = false;
  sandbox.dispatchEvent({ type: 'keydown', key: 'w', target: powerCard, preventDefault() {} });
  assert(!renderer.keysDown.w, 'focused build card also activated camera panning');
  sandbox.dispatchEvent({ type: 'keyup', key: 'w', target: powerCard });
  console.log('keyboard camera guard / virtual build tooltip: ok');

  // Readiness and command execution both reject unfinished or unpowered radar.
  const radar = ctx.entityManager.spawnBuilding('radar_facility', 'player', 55, 55);
  ctx.economy.update(0, ctx.entityManager, null);
  sandbox.hud.update(0);
  assert(sandbox.hud.btnAirstrike.disabled, 'unfinished radar enabled Airstrike');
  const jetsBefore = ctx.entityManager.units.filter(u => u.type === 'harrier_jet').length;
  ctx.inputManager.executeAirstrikeAtMouse(100, 100);
  assert(ctx.entityManager.units.filter(u => u.type === 'harrier_jet').length === jetsBefore, 'unfinished radar allowed airstrike execution');
  radar.finishConstruction(ctx);
  ctx.economy.update(0, ctx.entityManager, null);
  assert(!sandbox.isPlayerRadarOperational(ctx), 'unpowered radar was operational');
  const power = ctx.entityManager.spawnBuilding('power_plant', 'player', 50, 55, { complete: true });
  ctx.economy.update(0, ctx.entityManager, null);
  sandbox.hud.update(0);
  assert(!sandbox.hud.btnAirstrike.disabled, 'completed powered radar did not enable Airstrike');
  power.takeDamage(power.maxHp + 1);
  ctx.economy.update(0, ctx.entityManager, null);
  ctx.inputManager.executeAirstrikeAtMouse(100, 100);
  assert(ctx.entityManager.units.filter(u => u.type === 'harrier_jet').length === jetsBefore, 'power loss after arming allowed airstrike execution');
  console.log('radar construction / power-loss command guard: ok');

  renderer.pointerInside = false;
  renderer.pointerLocked = false;
  renderer.virtualCursor = { x: 0, y: 0 };
  const idlePan = renderer.getEdgePan();
  assert(idlePan.x === 0 && idlePan.z === 0, 'edge pan must be zero when the pointer left the window');
  renderer.pointerInside = true;
  renderer.virtualCursor = { x: 0, y: 200 };
  const lockRoot = renderer.lockRoot;
  const bounds = { left: 0, top: 0, right: 1000, bottom: 720 };
  renderer.lockRoot = { getBoundingClientRect: () => ({ ...bounds }) };
  const edgePan = renderer.getEdgePan();
  assert(edgePan.x < 0, 'left-edge pan should move camera left/west');
  renderer.setPlayCapture(true);
  assert(renderer.lockEnabled === true, 'play capture should enable pointer lock');
  assert(renderer.pointerLocked === false, 'deploy must not steal the cursor before a battlefield click');
  renderer.seedVirtualCursor(120, 80);
  renderer.pointerLocked = true;
  const lockedPt = renderer.getPointerClient({ clientX: 500, clientY: 400 });
  assert(lockedPt.x === 120 && lockedPt.y === 80, 'locked picks must use the seeded cursor, not the lock-element center');
  renderer._lockWarmup = 3;
  const before = { x: renderer.virtualCursor.x, y: renderer.virtualCursor.y };
  renderer.applyMouseMove({ movementX: 400, movementY: -300, clientX: 0, clientY: 0 });
  assert(renderer.virtualCursor.x === before.x && renderer.virtualCursor.y === before.y, 'lock recenter jump must not move the virtual cursor');
  renderer.applyMouseMove({ movementX: 1, movementY: -1 });
  assert(renderer.virtualCursor.x === 121 && renderer.virtualCursor.y === 79, 'first fine movement was swallowed');
  renderer._lockWarmup = 0;
  for (const [right, bottom] of [[1000, 720], [1280, 720], [1920, 1080], [3840, 2160]]) {
    Object.assign(bounds, { right, bottom });
    for (const count of [1, 6, 120]) {
      renderer.seedVirtualCursor(200, 200);
      for (let i = 0; i < count; i++) renderer.applyMouseMove({ movementX: 120 / count, movementY: -60 / count });
      assert(renderer.virtualCursor.x === 320 && renderer.virtualCursor.y === 140,
        'cursor speed changed with viewport or mouse event batching at ' + right + 'px, ' + count + ' events');
    }
  }
  renderer.setMouseSpeeds(0.5, 0);
  renderer.applyMouseMove({ movementX: 11, movementY: -7 });
  assert(renderer.virtualCursor.x === 325.5 && renderer.virtualCursor.y === 136.5, 'fractional sensitivity lost precision');
  renderer.seedVirtualCursor(1, 200);
  assert(renderer.getEdgePan().x === 0, 'edge scroll off should stop the camera');
  renderer.setMouseSpeeds(1, 1);
  const panDistance = (x, y) => {
    renderer.panTo(80, 80);
    renderer.seedVirtualCursor(x, y);
    renderer.update(0.1);
    return Math.hypot(renderer.targetPos.x - 80, renderer.targetPos.z - 80);
  };
  const maximum = panDistance(1, 200);
  const partial = panDistance(9, 200);
  assert(panDistance(16, 200) === 0 && partial > 0 && partial < maximum, 'edge speed should ramp up with proximity');
  assert(Math.abs(panDistance(1, 1) - maximum) < 1e-6, 'corners must not boost edge speed');
  renderer.keysDown.arrowright = true;
  const keyDistance = panDistance(1, 200);
  assert(renderer.targetPos.x > 80 && keyDistance > maximum, 'keyboard pan should override slower edge scrolling');
  renderer.keysDown.arrowright = false;
  renderer.seedVirtualCursor(2880, 1080);
  sandbox.document.pointerLockElement = renderer.lockRoot;
  renderer.onPointerLockChange();
  Object.assign(bounds, { right: 1280, bottom: 720 });
  renderer.onResize();
  assert(renderer.virtualCursor.x === 960 && renderer.virtualCursor.y === 360 && !renderer.getEdgePan().x,
    'leaving fullscreen must keep the cursor on screen without starting a pan');
  renderer.lockRoot = lockRoot;
  renderer.setPlayCapture(false);
  assert(renderer.lockEnabled === false, 'lobby should release pointer lock');
  console.log('pointer lock, cursor speed, edge and keyboard panning: ok');

  const mini = ctx.minimap;
  assert(mini && typeof mini.panFromClient === 'function', 'minimap missing panFromClient');
  const camBefore = { x: ctx.renderer.targetPos.x, z: ctx.renderer.targetPos.z };
  mini.canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 220, height: 200, right: 220, bottom: 200 });
  mini.panFromClient(200, 180);
  assert(
    ctx.renderer.targetPos.x !== camBefore.x || ctx.renderer.targetPos.z !== camBefore.z,
    'radar click did not pan camera'
  );
  console.log('radar panFromClient: ok');

  // Two completed producers train concurrently. Cancelling a fresh order
  // should preserve the progress of both active orders.
  const em = ctx.entityManager;
  const first = em.spawnBuilding('barracks','player',20,34,{complete:true});
  const second = em.spawnBuilding('barracks','player',24,34,{complete:true});
  const item = { type:'machine_gunner', spec:sandbox.UNIT_SPECS.machine_gunner, isBuilding:false };
  const funds = ctx.economy.credits.player;
  ctx.hud.onBuildCardClicked(item);
  ctx.hud.onBuildCardClicked(item);
  assert(first.productionQueue.length === 1 && second.productionQueue.length === 1, 'second producer left idle');
  first.updateProduction(1,ctx,true);
  second.updateProduction(1,ctx,true);
  ctx.hud.onBuildCardClicked(item);
  ctx.hud.onBuildCardCancel(item);
  assert(first.currentProduction && second.currentProduction && !first.productionQueue.length &&
    !second.productionQueue.length && ctx.economy.credits.player === funds-2*item.spec.cost, 'queue cancellation lost work or funds');
  console.log('parallel production and refund: ok');

  const battery = em.spawnBuilding('energy_storage','player',17,35,{complete:true});
  ctx.economy.update(0,em,null);
  em.field.update(.05);
  assert(em.field.capacity === 100, 'storage active during blackout');
  em.spawnBuilding('power_plant','player',32,29,{complete:true});
  ctx.economy.update(0,em,null);
  em.field.update(.05);
  assert(em.field.capacity === 125 && em.field.rate > .5, 'powered storage did not boost support');
  battery.takeDamage(battery.maxHp+1);
  ctx.economy.update(0,em,null);
  em.field.update(.05);
  assert(em.field.capacity === 100, 'destroyed bank retained bonus');
  console.log('storage completion, power and destruction: ok');

  renderer.getGroundIntersection = () => new sandbox.THREE.Vector3(90,0,90);
  ctx.inputManager.executeAirstrikeAtMouse(100,100);
  ctx.inputManager.executeAirstrikeAtMouse(100,100);
  const jets = em.getPlayerUnits().filter(u => u.type === 'harrier_jet');
  assert(jets.length === 1 && em.field.strikeCooldown > 0, 'airstrike cooldown not applied');
  for (let i = 0; i < 65; i++) jets[0].update(.1,ctx);
  const drops = ctx.projectileManager.projectiles.filter(p => p.type === 'bomb');
  assert(drops.length === 1 && drops[0].pos.x === 90 && !jets[0].isAlive, 'airstrike missed point or failed to exit');
  console.log('single air support pass and recharge: ok');

  // The fixture has no planner DOM. Set the chosen order, then exercise the
  // actual lobby deployment handler, mission reset and formation pathfinder.
  ctx.mapSeed = 281;
  ctx.fieldHUD.opening = 1;
  const target = sandbox.FieldOperations.layout(sandbox.MISSIONS[0], ctx.mapSeed)[ctx.fieldHUD.opening];
  // The fixture matches [data-*] selectors broadly, so use the explicit
  // deploy handler registered after the shared HUD listeners.
  sandbox.document.getElementById('btn-deploy-forces')._listeners.click.at(-1)({});
  const starters = em.getPlayerUnits();
  assert(ctx.missionActive && ctx.fieldHUD.opening === null && !renderer.pointerLocked,
    'deployment must consume the opening order without stealing the pointer');
  assert(ctx.missionManager.playerHasMovedUnits && starters.length === sandbox.MISSIONS[0].starterUnits.length &&
    starters.every(u => u.selected && u.order === 'attackMove' && u.waypoints.length &&
      Math.hypot(u.destX - target.x, u.destZ - target.z) <= em.field.radius),
    'starter squad did not receive paths to the planned outpost on the seeded map');
  console.log('seeded lobby deployment and opening order: ok');
  starters[0].takeDamage(starters[0].hp);
  sandbox.hud.updateSelectionCard();
  assert(em.selectedUnits.length === starters.length - 1 && em.selectedUnits.every(u => u.isAlive && u.selected),
    'a casualty between simulation and HUD updates should not deselect survivors');
  console.log('squad selection after casualty: ok');

  const left = em.spawnBuilding('barracks','player',20,34,{complete:true});
  const right = em.spawnBuilding('barracks','player',24,34,{complete:true});
  const infantry = Array.from(sandbox.document.querySelectorAll('.build-tab')).find(tab => tab.dataset.tab === 'infantry');
  infantry._listeners.click[0]({ currentTarget: infantry });
  const card = Array.from(grid.querySelectorAll('.build-card')).find(c => c.dataset.type === item.type);
  const cost = item.spec.cost;
  ctx.economy.credits.player = 4 * cost - 1;
  card._listeners.click[0]({ shiftKey: true });
  assert(ctx.economy.credits.player === cost - 1 && left.productionQueue.length + right.productionQueue.length === 3 &&
    left.productionQueue.length && right.productionQueue.length, 'Shift-click missed the credit limit or left a producer idle');
  ctx.economy.credits.player = 6 * cost;
  card._listeners.click[0]({ shiftKey: true });
  assert(ctx.economy.credits.player === cost && [left, right].every(b =>
    b.productionQueue.length === 4 && b.productionQueue.every(type => type === item.type)),
    'Shift-click must cap each batch at five and balance the two queues');
  console.log('Shift-click batch size, affordability and producer spread: ok');

  console.log('SCRIPT_LOAD_OK');
  process.exit(0);
} catch (err) {
  console.error('FAIL ' + err.message);
  console.error(err.stack);
  process.exit(1);
}
