'use strict';

// Rebuild the two-team HUD atlas after model changes. Pixel readback and
// antialiasing happen only here, never on a player's first unit selection.
const fs = require('node:fs');
const path = require('node:path');
const { startServer, killProcessTree, loadPlaywright } = require('./launch_page');

async function bake() {
  const { playwright, reason } = loadPlaywright([]);
  if (!playwright) throw new Error(reason);
  const server = await startServer();
  let browser;
  try {
    browser = await playwright.chromium.launch({channel: process.env.CNC_BROWSER_CHANNEL || undefined});
    const page = await browser.newPage();
    await page.goto(server.url);
    const sheet = await page.evaluate(() => {
      const size = 160;
      const renderer = new THREE.WebGLRenderer({alpha:true, antialias:true});
      renderer.setSize(size*2,size*2);
      const atlas = document.createElement('canvas');
      atlas.width = size * HudIcons.columns;
      const types = HudIcons.frames;
      atlas.height = size * Math.ceil(2 * types.length / HudIcons.columns);
      const ctx = atlas.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      for (let i=0; i<types.length*2; i++) {
        const type = types[i % types.length];
        const faction = i < types.length ? 'blue' : 'red';
        const scene = new THREE.Scene();
        const building = !!BUILDING_SPECS[type];
        const factories = building ? BuildingModels : UnitModels;
        const model = factories.create(type, faction === factories.playerTeam ? 'player' : 'enemy');
        const keyLight = new THREE.DirectionalLight(0xffefd9, 1.1);
        keyLight.position.set(4, 7, 3);
        const rim = new THREE.DirectionalLight(0x8cdbff, 1.25);
        rim.position.set(-3, 2, -4);
        scene.add(model, new THREE.HemisphereLight(0xe3efff, 0x8c939c, .95), keyLight, rim);

        // Frame in camera space so tall towers and low vehicles fill their tile.
        const infantry = UNIT_SPECS[type]?.category === 'infantry';
        const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 200);
        camera.position.set(-.85, infantry ? .32 : building ? .89 : .64, 1).setLength(50);
        camera.lookAt(0, 0, 0);
        camera.updateMatrixWorld();
        model.updateMatrixWorld();
        const bounds = new THREE.Box3(), vertex = new THREE.Vector3(), transform = new THREE.Matrix4();
        model.traverseVisible(part => {
          if (!part.isMesh) return;
          transform.multiplyMatrices(camera.matrixWorldInverse, part.matrixWorld);
          const positions = part.geometry.attributes.position;
          for (let i = 0; i < positions.count; i++) {
            bounds.expandByPoint(vertex.fromBufferAttribute(positions, i).applyMatrix4(transform));
          }
        });
        const center = bounds.getCenter(new THREE.Vector3());
        const span = bounds.getSize(new THREE.Vector3());
        const extent = Math.max(span.x, span.y) * .53;
        camera.left = center.x - extent;
        camera.right = center.x + extent;
        camera.bottom = center.y - extent;
        camera.top = center.y + extent;
        camera.updateProjectionMatrix();
        renderer.render(scene, camera);
        ctx.drawImage(renderer.domElement, (i % HudIcons.columns)*size, Math.floor(i/HudIcons.columns)*size, size, size);
        SceneResources.removeAndDispose(scene, [model]);
      }
      renderer.dispose();
      return atlas.toDataURL('image/webp', .95);
    });
    if (!sheet.startsWith('data:image/webp;base64,')) throw new Error('WebP export failed');
    const dest = path.resolve(__dirname, '../assets/portraits.webp');
    fs.writeFileSync(dest, Buffer.from(sheet.split(',')[1], 'base64'));
    console.log('Wrote ' + dest);
  } finally {
    if (browser) await browser.close();
    killProcessTree(server.child);
  }
}

bake().catch(e => { console.error(e); process.exitCode = 1; });
