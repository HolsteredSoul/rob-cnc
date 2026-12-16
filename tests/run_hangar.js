'use strict';

// Exercise real browser controls and save unedited close-ups from the game.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const {startServer, killProcessTree, loadPlaywright} = require('./launch_page');
const output = process.env.CNC_SCRATCH || path.resolve(__dirname, '../output/playwright/closeups');

async function run() {
  const {playwright, reason} = loadPlaywright([]);
  assert(playwright, reason);
  const server = await startServer();
  const errors = [];
  let browser;
  fs.mkdirSync(output,{recursive:true});
  try {
    browser = await playwright.chromium.launch({
      channel:process.env.CNC_BROWSER_CHANNEL || undefined,
      args:['--enable-webgl','--ignore-gpu-blocklist']
    });
    const page = await browser.newPage({viewport:{width:1536,height:960}});
    page.setDefaultTimeout(15000);
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type()==='error') errors.push(m.text()); });
    const shot = name => page.screenshot({path:path.join(output,name+'.png')});
    await page.goto(server.url);
    await page.click('#open-hangar');
    const models = await page.locator('#hangar-list option').evaluateAll(options =>
      options.map(o => ({type:o.value, label:o.textContent})));
    assert.equal(models.length,25);
    for (const {type} of models) {
      await page.selectOption('#hangar-list',type);
      await page.waitForFunction(type => {
        const h = gameContext.hangar;
        return h.type === type && h.time > .24 && h.actor.type === type;
      },type);
      const fit = await page.evaluate(() => {
        const {camera,preview} = gameContext.hangar;
        const vp = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
        const b = ModelGeometry.bounds(preview,vp);
        return Math.max(...b.min.toArray().slice(0,2).map(Math.abs),b.max.x,b.max.y);
      });
      assert(fit > .25 && fit < 1, type+' out of frame: '+fit);
      await shot(type);
      if (type==='battle_tank' || type==='engineer') {
        await page.click('#hangar-motion');
        await page.waitForFunction(() => gameContext.hangar.actor.mesh.userData.drive > .85);
        await page.waitForFunction(() => {
          const data = gameContext.hangar.actor.mesh.userData;
          return data.legs ? data.animPhase > 2 : data.belt.instanceMatrix.version > 2;
        });
        await shot(type+'-motion');
      }
      assert.deepEqual(errors,[]);
    }
    console.log('PASS projected bounds and Chrome captures for all 25 models, infantry and track motion');
    await page.click('#hangar-next');
    assert.equal(await page.inputValue('#hangar-list'),models[0].type);
    await page.click('#hangar-prev');
    assert.equal(await page.inputValue('#hangar-list'),models[models.length-1].type);
    const before = await page.evaluate(() => gameContext.hangar.distance);
    await page.mouse.move(700,490);
    await page.mouse.wheel(0,-120);
    await page.waitForFunction(before => gameContext.hangar.distance < before,before);
    await page.mouse.down();
    await page.mouse.move(900,480,{steps:4});
    await page.mouse.up();
    assert(await page.evaluate(() => gameContext.hangar.yaw < -1));
    await page.keyboard.press('Escape');
    await page.waitForSelector('#viewport > #three-canvas');
    assert.equal(await page.evaluate(() => ModelGeometry.paintMap().userData.surfaceUsers),0);
    await page.click('#team-red');
    await page.click('#open-hangar');
    await page.selectOption('#hangar-list','battle_tank');
    await shot('red');
    await page.click('#close-hangar');
    await page.waitForSelector('#viewport > #three-canvas');
    await page.click('#btn-deploy-forces');
    await page.waitForFunction(() => gameContext.missionActive && gameContext.renderer.renderer.info.render.triangles > 0);
    await page.keyboard.press('h');
    await page.mouse.move(630,480);
    for (let i=0; i<9; i++) await page.mouse.wheel(0,-120);
    await page.waitForFunction(() => gameContext.renderer.zoomLevel <= .29);
    await shot('battlefield');
    assert.deepEqual(errors,[]);
    console.log('PASS orbit, zoom, cycling, disposal, red team, deployment and battlefield zoom');
    fs.writeFileSync(path.join(output,'models.json'),JSON.stringify(models,null,2));
    console.log('HANGAR_OK');
  } finally {
    if (browser) await browser.close();
    killProcessTree(server.child);
    if (errors.length) console.error(errors);
  }
}

run().catch(e => { console.error(e); process.exitCode = 1; });
