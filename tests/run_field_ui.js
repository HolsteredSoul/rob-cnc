'use strict';

// Real Chrome/Chromium interaction checks. Uses the same optional Playwright
// installation and local HTTP server as test:launch.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { startServer, killProcessTree, loadPlaywright } = require('./launch_page');
const scratch = process.env.CNC_SCRATCH || path.resolve(__dirname, '../output/playwright/field');

async function run() {
  const { playwright, reason } = loadPlaywright([]);
  assert(playwright, reason);
  const server = await startServer();
  let browser;
  const errors = [];
  fs.mkdirSync(scratch, {recursive:true});
  try {
    browser = await playwright.chromium.launch({
      channel: process.env.CNC_BROWSER_CHANNEL || undefined,
      args: ['--enable-webgl', '--ignore-gpu-blocklist']
    });
    async function open(width, height, hasTouch = false) {
      const page = await browser.newPage({viewport:{width, height}, hasTouch});
      page.setDefaultTimeout(15000);
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
      await page.goto(server.url);
      await page.waitForFunction(() => window.gameContext?.renderer.renderer.readRenderTargetPixels &&
        document.getElementById('portrait-sheet')?.naturalWidth === 800);
      return page;
    }
    const shot = (page, name) => page.screenshot({path: path.join(scratch, name + '.png')});
    const desktop = await open(1280, 720);
    await desktop.click('#btn-recon');
    await desktop.fill('#map-code', '281');
    await desktop.click('#recon-orders [data-opening="0"]');
    assert.equal(await desktop.inputValue('#map-code'), '0281');
    await shot(desktop, 'opening');
    await desktop.click('#btn-deploy-forces');
    await desktop.waitForFunction(() => gameContext.missionManager.playerHasMovedUnits);
    await desktop.waitForSelector('#order-overlay:visible');
    assert.equal(await desktop.evaluate(() => gameContext.entityManager.selectedUnits.length), 4);
    assert.equal(await desktop.evaluate(() => gameContext.renderer.pointerLocked), false);
    assert.equal(await desktop.locator('.build-card canvas').evaluateAll(cs => cs.filter(c => c.portraitKey).length), 6);
    await desktop.click('#group-slots button:first-child');
    await desktop.click('#focus-squad');
    await desktop.keyboard.press('f');
    assert.equal(await desktop.evaluate(() => gameContext.entityManager.formation), 'line');
    await shot(desktop, 'orders');
    await desktop.click('#focus-base');
    await desktop.click('[data-type="power_plant"]');
    const point = await desktop.evaluate(() => {
      const {renderer, inputManager} = gameContext;
      for (let x=15; x<22; x++) {
        if (inputManager.checkPlacementValidity(x, 23, {w:3,h:3})) {
          return renderer.worldToScreen(new THREE.Vector3(x*2+1, 0, 47));
        }
      }
    });
    await desktop.mouse.move(point.x, point.y);
    await shot(desktop, 'placement');
    await desktop.mouse.click(point.x, point.y);
    await desktop.waitForFunction(() => gameContext.economy.credits.player < 3000);
    await desktop.click('#production-strip [data-job="focus"]');
    assert.equal(await desktop.evaluate(() => gameContext.entityManager.selectedBuilding.type), 'power_plant');
    await desktop.click('#group-slots button:first-child');
    assert.equal(await desktop.evaluate(() => gameContext.entityManager.selectedUnits.length), 4);
    console.log('PASS map code, opening, group, hotkeys, construction and production focus');

    // Set up a mid-game economy, then exercise normal card and support input.
    await desktop.evaluate(() => {
      const {entityManager: em} = gameContext;
      em.getPlayerBuildings().find(b => b.type === 'power_plant').finishConstruction(gameContext);
      em.spawnBuilding('barracks', 'player', 22, 16, {complete:true});
      em.field.points = 80;
      em.selectedUnits[0].hp = 20;
    });
    await desktop.click('[data-tab="infantry"]');
    await desktop.click('[data-type="machine_gunner"]', {modifiers:['Shift']});
    await desktop.waitForSelector('.build-card.building[data-type="machine_gunner"]');
    await desktop.click('[data-tab="vehicles"]');
    await desktop.waitForFunction(() => gameContext.hud.job?.count === 5);
    await desktop.click('[data-job="cancel"]');
    assert.equal(await desktop.evaluate(() => gameContext.hud.job.count), 4);
    await desktop.click('#focus-squad');
    await desktop.click('[data-support="drones"]');
    await desktop.waitForFunction(() => gameContext.entityManager.selectedUnits[0]?.hp > 20);
    await desktop.click('#btn-pause');
    await shot(desktop, 'support');
    assert(await desktop.isDisabled('[data-job="cancel"]'));
    await desktop.click('#btn-pause');
    await desktop.click('[data-support="scan"]');
    await desktop.waitForFunction(() => !!gameContext.entityManager.field.scan);
    await desktop.click('[data-tab="defenses"]');
    await desktop.click('[data-type="turret_gun"]');
    await desktop.mouse.move(450, 360);
    await desktop.waitForSelector('#order-overlay:visible');
    await shot(desktop, 'defense');
    await desktop.keyboard.press('Escape');
    assert.equal(await desktop.evaluate(() => gameContext.inputManager.placementBuildingType), null);
    await desktop.click('#btn-menu');
    await desktop.click('#btn-back-to-lobby');
    await desktop.click('#modal-lobby [data-mission="2"]');
    await desktop.click('#team-red');
    await desktop.click('#btn-deploy-forces');
    await desktop.waitForFunction(() => gameContext.missionActive && gameContext.missionManager.currentMissionIndex === 2);
    assert(await desktop.evaluate(() => !gameContext.entityManager.field.drones &&
      !gameContext.entityManager.selectedUnits.length && !gameContext.hud.job &&
      document.querySelector('.build-card canvas').portraitKey.endsWith(':red')));
    await shot(desktop, 'arctic');
    // The very first battlefield click must select before locking the pointer.
    const soldier = await desktop.evaluate(() => {
      const c = gameContext;
      const unit = c.entityManager.getPlayerUnits().find(u => !u.isVehicle && !u.isAir);
      return c.renderer.worldToScreen(unit.position);
    });
    await desktop.mouse.click(soldier.x, soldier.y);
    await desktop.waitForFunction(() => gameContext.entityManager.selectedUnits.length === 1);
    await desktop.keyboard.press('q');
    await desktop.keyboard.press('s');
    await desktop.waitForFunction(() => gameContext.entityManager.selectedUnits.length === 5);
    await desktop.setViewportSize({width: 960,height: 620});
    await shot(desktop, 'small-desktop');
    await desktop.setViewportSize({width: 1536,height: 864});
    await shot(desktop, 'wide-desktop');
    await desktop.evaluate(() => gameContext.renderer.exitPlayLock());
    await desktop.waitForFunction(() => !document.pointerLockElement);
    await desktop.keyboard.press('[');
    await desktop.click('#btn-menu');
    await desktop.click('#mouse-controls summary');
    assert.equal(await desktop.inputValue('#cursor-speed'), '90');
    await desktop.press('#cursor-speed', 'ArrowLeft');
    await desktop.press('#edge-speed', 'Home');
    assert.equal(await desktop.textContent('output[for="edge-speed"]'), 'Off');
    assert.deepEqual(await desktop.evaluate(() => [
      gameContext.renderer.cursorSensitivity, gameContext.renderer.edgeSensitivity,
      localStorage.getItem('vanguard-cursor-sens'), localStorage.getItem('vanguard-edge-sens')
    ]), [0.8, 0, '0.8', '0']);
    await desktop.click('#reset-mouse');
    assert.deepEqual(await desktop.evaluate(() => [
      gameContext.renderer.cursorSensitivity, gameContext.renderer.edgeSensitivity
    ]), [1, 1]);
    console.log('PASS cursor shortcut, independent mouse settings, storage and reset');
    await desktop.click('#btn-back-to-lobby');
    await desktop.click('#modal-lobby [data-mission="1"]');
    await desktop.fill('#map-code', '0000');
    await desktop.click('#btn-deploy-forces');
    await desktop.click('#squad-tools [data-quick="all"]');
    await desktop.click('#field-hint');
    await desktop.waitForFunction(() => gameContext.terrain.tracks.count >= 6);
    await shot(desktop, 'tracks');
    // Reproduce a close encounter without waiting for the AI's full buildup.
    await desktop.evaluate(() => {
      const {entityManager: em, renderer} = gameContext;
      const lead = em.selectedUnits[0].position;
      renderer.panTo(lead.x + 2, lead.z + 4);
      em.spawnUnit('battle_tank', 'enemy', lead.x - 4, lead.z + 10);
      em.spawnUnit('grenadier', 'enemy', lead.x - 8, lead.z + 5);
    });
    await desktop.waitForFunction(() => gameContext.projectileManager.particles.some(p => p.type === 'fire'));
    await shot(desktop, 'combat');
    assert(await desktop.evaluate(() => gameContext.entityManager.selectedUnits.length > 0));
    console.log('PASS first battlefield selection, hotkeys, tracks and combat effects');
    await desktop.close();
    console.log('PASS batch training, cross-tab cancellation, healing, scan, pause and redeployment');

    const phone = await open(390, 844, true);
    await shot(phone, 'portrait');
    const title = await phone.locator('#modal-lobby .wordmark').boundingBox();
    const button = await phone.locator('#open-hangar').boundingBox();
    assert(button.y >= title.y + title.height,'hangar button covers the portrait lobby title');
    await phone.tap('#open-hangar');
    await phone.tap('#hangar-motion');
    await phone.waitForFunction(() => gameContext.hangar.actor.mesh.userData.drive > .5);
    await phone.tap('#close-hangar');
    await phone.waitForSelector('#viewport > #three-canvas');
    await phone.tap('#btn-recon');
    await phone.tap('#recon-orders [data-opening="0"]');
    await phone.tap('#btn-deploy-forces');
    await phone.waitForFunction(() => gameContext.paused && gameContext.missionManager.playerHasMovedUnits);
    await phone.setViewportSize({width:844,height:390});
    await phone.tap('#btn-pause');
    await phone.waitForFunction(() => !gameContext.paused);
    await phone.tap('#btn-field');
    await shot(phone, 'mobile-ops');
    await phone.tap('[data-support="scan"]');
    await phone.waitForFunction(() => !!gameContext.entityManager.field.scan);
    await phone.tap('#btn-build');
    await shot(phone, 'mobile-build');
    await phone.tap('[data-type="power_plant"]');
    await phone.tap('#btn-cancel-command');
    assert(await phone.evaluate(() => !gameContext.inputManager.placementBuildingType));
    console.log('PASS touch opening, rotate and resume, support and placement');
    assert.deepEqual(errors, []);
    console.log('FIELD_UI_OK');
  } finally {
    if (browser) await browser.close();
    killProcessTree(server.child);
    if (errors.length) console.error(errors);
  }
}

run().catch(e => { console.error(e); process.exitCode = 1; });
