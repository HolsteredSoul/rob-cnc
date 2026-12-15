// ==========================================================================
// Command & Conquer RTS - Smooth Mountainous 3D Terrain & Procedural Trees
// ==========================================================================

class Terrain {
  constructor(scene, width = 100, height = 100, tileSize = 2, biome = 'temperate') {
    this.scene = scene;
    this.width = width;
    this.height = height;
    this.tileSize = tileSize;
    this.biome = biome;
    this.worldWidth = width * tileSize;
    this.worldHeight = height * tileSize;

    // Obstacle grid (0 = walkable, 1 = rock/cliff/tree, 2 = building)
    this.grid = new Uint8Array(width * height);
    this.oreDeposits = []; // Array of OreNode objects
    this.obstacles = [];   // 3D meshes for rocks
    this.trees = [];       // 3D meshes for trees
    this.groundMesh = null;
    this.oreRegenPerSec = 36;
    this.minHarvestableOre = 80;
    this.random = Terrain.randomStream(42);
    this.sites = [];
    this.protectedZones = [];

    this.init();
  }

  init() {
    this.generateTerrainMesh();
  }

  static randomStream(seed) {
    return () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  prepareLayout(mission, seed, sites) {
    this.seed = seed;
    this.random = Terrain.randomStream((mission.id * 7919 + seed) * 1337);
    this.sites = sites;
    this.start = mission.playerStart;
    this.protectedZones = [
      { ...mission.playerStart, radius: 19 }, { ...mission.enemyStart, radius: 24 },
      ...mission.oreFields.map(o => ({ ...o, radius: o.radius + 3 })),
      ...sites.map(s => ({ x: s.x, z: s.z, radius: 10 }))
    ];
  }

  canScatter(x, z, radius) {
    return !this.protectedZones.some(p => Math.hypot(x - p.x, z - p.z) < radius + p.radius);
  }

  overlapsSite(gx, gz, footprint) {
    const t = this.tileSize;
    return this.sites.some(s => {
      const dx = Math.max(0, gx*t - s.x, s.x - (gx + footprint.w)*t);
      const dz = Math.max(0, gz*t - s.z, s.z - (gz + footprint.h)*t);
      return Math.hypot(dx, dz) < 8;
    });
  }

// Flat terrain implementation
// Elevation always returns 0 (base height)
getElevation(wx, wz) {
  return 0;
}

// Generate a simple flat plane with texture
generateTerrainMesh() {
  if (this.groundMesh) {
    if (typeof SceneResources !== 'undefined') SceneResources.removeAndDispose(this.scene, [this.groundMesh]);
    else this.scene.remove(this.groundMesh);
  }

  const geo = new THREE.PlaneGeometry(this.worldWidth, this.worldHeight, 1, 1);
  geo.rotateX(-Math.PI / 2);
  geo.translate(this.worldWidth / 2, 0, this.worldHeight / 2);

  const texture = this.createTerrainTexture();
  const material = new THREE.MeshStandardMaterial({
    map: texture,
    roughness: 0.85,
    metalness: 0.12,
    flatShading: false
  });

  this.groundMesh = new THREE.Mesh(geo, material);
  this.groundMesh.receiveShadow = true;
  this.scene.add(this.groundMesh);
}

  applyBiomeAtmosphere() {
    if (!this.scene) return;
    if (this.biome === 'desert') {
      this.scene.background = new THREE.Color(0x2c2416);
      this.scene.fog = new THREE.FogExp2(0x2c2416, 0.0032);
    } else if (this.biome === 'snow') {
      this.scene.background = new THREE.Color(0x1a242c);
      this.scene.fog = new THREE.FogExp2(0x1a242c, 0.0038);
    } else {
      this.scene.background = new THREE.Color(0x0e1317);
      this.scene.fog = new THREE.FogExp2(0x0e1317, 0.0035);
    }
  }

  createTerrainTexture() {
    this.applyBiomeAtmosphere();
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d');
    const biome = this.biome;

    let colGrass = '#53693c';
    let colDirt = '#816840';
    let colRock = '#485a45';
    let colAccent = '#93a052';

    if (biome === 'desert') {
      colGrass = '#c4a36a';
      colDirt = '#9c7a45';
      colRock = '#6b4e2c';
      colAccent = '#e0c07a';
    } else if (biome === 'snow') {
      colGrass = '#d8e2e8';
      colDirt = '#8a9aa4';
      colRock = '#4a5860';
      colAccent = '#f4f7fa';
    }

    // Keep this texture deterministic: the same mission now has recognisable
    // navigation cues instead of a different camouflage pattern every load.
    const random = Terrain.randomStream((this.seed || 0) +
      (biome === 'desert' ? 0x6d2b79f5 : biome === 'snow' ? 0x39a4d9c1 : 0x184d3a71));
    const wx = (worldX) => worldX / this.worldWidth * canvas.width;
    const wz = (worldZ) => worldZ / this.worldHeight * canvas.height;
    const clearing = (x, z, radius, color) => {
      const radiusPx = radius * canvas.width / this.worldWidth;
      const grad = ctx.createRadialGradient(wx(x), wz(z), radiusPx * 0.3, wx(x), wz(z), radiusPx);
      grad.addColorStop(0, color);
      grad.addColorStop(0.72, color);
      grad.addColorStop(1, 'transparent');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(wx(x), wz(z), radiusPx, 0, Math.PI * 2);
      ctx.fill();
    };

    ctx.fillStyle = colGrass;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const blobCount = biome === 'desert' ? 260 : (biome === 'snow' ? 240 : 340);
    for (let i = 0; i < blobCount; i++) {
      const x = random() * canvas.width;
      const y = random() * canvas.height;
      const r = (biome === 'snow' ? 12 : 20) + random() * (biome === 'desert' ? 80 : 55);
      const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, random() > 0.5 ? colDirt : colRock);
      grad.addColorStop(1, 'transparent');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    if (biome === 'desert') {
      // Mission 2: a broad canyon track and the central rich-ore basin.
      clearing(40, 40, 7, 'rgba(111, 79, 38, 0.42)');
      clearing(160, 160, 7, 'rgba(111, 79, 38, 0.42)');
      clearing(100, 100, 12, 'rgba(126, 91, 42, 0.46)');
      ctx.strokeStyle = 'rgba(93, 66, 35, 0.48)';
      ctx.lineWidth = 26;
      ctx.beginPath();
      ctx.moveTo(wx(25), wz(35));
      ctx.quadraticCurveTo(wx(92), wz(88), wx(175), wz(165));
      ctx.stroke();
      ctx.strokeStyle = 'rgba(226, 188, 112, 0.18)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(wx(25), wz(35));
      ctx.quadraticCurveTo(wx(92), wz(88), wx(175), wz(165));
      ctx.stroke();
      ctx.fillStyle = colAccent;
      for (let i = 0; i < 40; i++) {
        ctx.globalAlpha = 0.15;
        ctx.fillRect(random() * 1024, random() * 1024, 80 + random() * 120, 6);
      }
      ctx.globalAlpha = 1;
    } else if (biome === 'snow') {
      // Mission 3: packed deployment pads linked by an exposed snow route.
      clearing(45, 45, 8, 'rgba(114, 135, 145, 0.34)');
      clearing(155, 155, 8, 'rgba(114, 135, 145, 0.34)');
      clearing(100, 60, 7, 'rgba(102, 124, 136, 0.26)');
      clearing(100, 140, 7, 'rgba(102, 124, 136, 0.26)');
      ctx.strokeStyle = 'rgba(102, 124, 136, 0.38)';
      ctx.lineWidth = 15;
      ctx.beginPath();
      ctx.moveTo(wx(35), wz(42));
      ctx.lineTo(wx(100), wz(60));
      ctx.lineTo(wx(100), wz(140));
      ctx.lineTo(wx(165), wz(158));
      ctx.stroke();
      ctx.fillStyle = colAccent;
      for (let i = 0; i < 900; i++) {
        ctx.globalAlpha = 0.25 + random() * 0.5;
        const r = 1 + random() * 2.5;
        ctx.beginPath();
        ctx.arc(random() * 1024, random() * 1024, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = colDirt;
      ctx.fillRect(0, 420, 1024, 28);
      ctx.fillRect(0, 710, 1024, 18);
      ctx.globalAlpha = 1;
    } else {
      // Mission 1: worn forward-base clearings and a visible approach road.
      clearing(45, 45, 8, 'rgba(91, 77, 52, 0.50)');
      clearing(155, 155, 8, 'rgba(91, 77, 52, 0.50)');
      clearing(55, 65, 6, 'rgba(102, 87, 53, 0.42)');
      ctx.strokeStyle = 'rgba(55, 48, 36, 0.58)';
      ctx.lineWidth = 15;
      ctx.beginPath();
      ctx.moveTo(wx(35), wz(42));
      ctx.quadraticCurveTo(wx(60), wz(56), wx(55), wz(65));
      ctx.quadraticCurveTo(wx(108), wz(96), wx(165), wz(158));
      ctx.moveTo(wx(55), wz(65));
      ctx.quadraticCurveTo(wx(90), wz(55), wx(125), wz(72));
      ctx.stroke();
    }

    // Fine ground grain breaks up the broad colour patches without extra
    // ground meshes, collision cells, or textures. Use the local seeded RNG.
    for (let i = 0; i < 14000; i++) {
      ctx.globalAlpha = .07 + random() * .12;
      ctx.fillStyle = i % 3 === 0 ? colAccent : (i % 3 === 1 ? colDirt : colRock);
      ctx.fillRect(random() * 1024, random() * 1024, .7 + random() * 1.5, .7 + random() * 2.4);
    }
    ctx.globalAlpha = 1;
    if (this.start) {
      // Vehicle tracks connect the three sites even when the layout changes.
      const route = [this.start, ...this.sites, { x: 155, z: 155 }];
      const dust = biome === 'snow' ? '#637d91' : biome === 'desert' ? '#593923' : '#c7975a';
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      for (const [width, alpha] of [[22,.12],[17,.17],[11,.21]]) {
        ctx.strokeStyle = dust;
        ctx.lineWidth = width;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        route.forEach((point,i) => {
          if (!i) ctx.moveTo(wx(point.x),wz(point.z));
          else ctx.lineTo(wx(point.x),wz(point.z));
        });
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      for (const p of this.sites) clearing(p.x, p.z, 11, 'rgba(85,73,57,.48)');
      // Broken paving and hazard stripes mark the apron around the HQ.
      const x0 = wx(Math.floor(this.start.x/2)*2 + 4);
      const z0 = wz(Math.floor(this.start.z/2)*2 + 4);
      clearing(x0 / canvas.width * this.worldWidth, z0 / canvas.height * this.worldHeight, 12, 'rgba(57,46,35,.55)');
      for (let z = -3; z < 3; z++) for (let x = -3; x < 3; x++) {
        ctx.globalAlpha = .48 + .35 * random();
        ctx.fillStyle = '#62625b';
        ctx.fillRect(x0 + x*10, z0 + z*10, 9.4, 9.4);
      }
      ctx.fillStyle = '#ffc15c';
      for (let x = -18; x <= 18; x += 6) ctx.fillRect(x0+x, z0+24, 3, 2);
      ctx.globalAlpha = 1;
    }
    // Layer several scales of translucent grain into the existing texture.
    // A single upload gives small ground detail without a per-frame pass.
    const noise = document.createElement('canvas');
    const nc = noise.getContext('2d');
    for (const size of (this.start ? [96, 320, 1024] : [])) {
      noise.width = noise.height = size;
      const data = nc.createImageData(size, size);
      for (let i = 0; i < data.data.length; i += 4) {
        const shade = random() < .5 ? 0 : 255;
        data.data[i] = data.data[i+1] = data.data[i+2] = shade;
        data.data[i+3] = random() * (size === 1024 ? 17 : 13);
      }
      nc.putImageData(data, 0, 0);
      ctx.drawImage(noise, 0, 0, canvas.width, canvas.height);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.anisotropy = 4;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    return texture;
  }

  // Setup level environment with ore fields, rock formations, and 3D tree groves
  setupLevelEnvironment(oreFields = [], rockClusters = []) {
    // 1. Clear previous
    const previousRoots = this.oreDeposits.map(o => o.mesh)
      .concat(this.obstacles, this.trees);
    if (this.dressing) previousRoots.push(this.dressing);
    if (typeof SceneResources !== 'undefined') SceneResources.removeAndDispose(this.scene, previousRoots);
    else previousRoots.forEach(root => this.scene.remove(root));
    this.oreDeposits = [];
    this.obstacles = [];
    this.trees = [];
    this.grid.fill(0);

    // 2. Generate Ore / Gold Crystal Fields on terrain elevation
    oreFields.forEach(field => {
      this.createOreField(field.x, field.z, field.radius, field.richness || 4000);
    });

    // 3. Generate Natural Rock Formations on Slopes
    rockClusters.forEach(cluster => {
      const offset = () => this.seed ? this.random() * 20 - 10 : 0;
      this.createRockCluster(cluster.x + offset(), cluster.z + offset(), cluster.count || 5, cluster.scale || 2);
    });

    // 4. Generate 3D Procedural Tree Groves across valleys and hillsides
    this.generateForestGroves();
    if (this.start) this.addDressing();
  }

  // Interactive 3D shimmering gold crystals matching terrain elevation
  createOreField(centerX, centerZ, radius = 6, richness = 4000) {
    const crystalsPerField = 16;
    const crystalGeo = ModelGeometry.merge([
      new THREE.CylinderGeometry(.25, .45, 1.7, 5).translate(0, .85, 0),
      new THREE.ConeGeometry(.25, .7, 5).translate(0, 2.05, 0)
    ]);

    const goldMaterial = new THREE.MeshStandardMaterial({
      color: 0xc69a32,
      emissive: 0x5b3807,
      emissiveIntensity: 0.18,
      roughness: 0.7,
      metalness: 0.15,
      flatShading: true
    });

    const fieldGroup = new THREE.Group();
    const groundY = this.getElevation(centerX, centerZ);
    fieldGroup.position.set(centerX, groundY, centerZ);
    const crystalParts = [];

    for (let i = 0; i < crystalsPerField; i++) {
      const angle = (i / crystalsPerField) * Math.PI * 2 + this.random() * 0.5;
      const dist = this.random() * radius;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      const nodeElevation = this.getElevation(centerX + x, centerZ + z) - groundY;

      const crystal = new THREE.Mesh(crystalGeo, goldMaterial);
      crystal.position.set(x, nodeElevation, z);
      crystal.rotation.y = this.random() * Math.PI;
      crystal.rotation.x = (this.random() - 0.5) * 0.35;
      crystal.rotation.z = (this.random() - 0.5) * 0.35;
      const scale = 0.7 + this.random() * 0.7;
      crystal.scale.set(scale, scale * (1 + this.random() * 0.5), scale);
      crystal.updateMatrix();
      crystalParts.push(crystalGeo.clone().applyMatrix4(crystal.matrix));
      // Decorative offshoots follow each crystal's existing transform. They
      // add no resource nodes or collision cells.
      crystalParts.push(crystalGeo.clone().scale(.48, .5, .48).rotateZ(.35)
        .translate(.24, 0, .16).applyMatrix4(crystal.matrix));
    }
    crystalGeo.dispose();
    const oreMesh = new THREE.Mesh(ModelGeometry.merge(crystalParts), goldMaterial);
    oreMesh.castShadow = true;
    fieldGroup.add(oreMesh);

    // Glowing point light on ore field
    const oreLight = new THREE.PointLight(0xffaa00, 0.5, 15);
    oreLight.position.set(0, 3.5, 0);
    fieldGroup.add(oreLight);

    this.scene.add(fieldGroup);

    const oreNode = {
      x: centerX,
      z: centerZ,
      radius: radius,
      remaining: richness,
      maxOre: richness,
      mesh: fieldGroup,
      light: oreLight,
      active: true
    };

    this.oreDeposits.push(oreNode);
  }

  // Impassable mountain rock cliffs
  createRockCluster(cx, cz, count = 5, scale = 2) {
    const rockShapes = [];
    for (let variant = 0; variant < Math.min(3, count); variant++) {
      const geo = new THREE.DodecahedronGeometry(1.4, 0);
      const p = geo.getAttribute('position');
      const colors = [];
      for (let v = 0; v < p.count; v++) {
        const x = p.getX(v), y = p.getY(v), z = p.getZ(v);
        const uneven = .88 + .1 * Math.sin(x * 4 + z * 3 + variant * 2);
        p.setXYZ(v, x * uneven, y * (.82 + .12 * Math.cos(x * 3 + variant)), z * uneven);
        const shade = .78 + .2 * (y / 2.8 + .5);
        colors.push(shade, shade, shade);
      }
      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geo.computeVertexNormals();
      rockShapes.push(geo);
    }
    const rockMat = new THREE.MeshStandardMaterial({
      color: this.biome === 'desert' ? 0x8a6a3a : (this.biome === 'snow' ? 0x8a9aa6 : 0x3d4952),
      roughness: this.biome === 'snow' ? 0.55 : 0.92,
      metalness: 0.02, flatShading: true, vertexColors: true
    });

    for (let i = 0; i < count; i++) {
      const rx = cx + (this.random() - 0.5) * scale * 4;
      const rz = cz + (this.random() - 0.5) * scale * 4;
      const ry = this.getElevation(rx, rz);
      if (!this.canScatter(rx, rz, scale * 1.8)) continue;

      const rock = new THREE.Mesh(rockShapes[i % rockShapes.length], rockMat);
      rock.position.set(rx, ry + 0.8 * scale, rz);
      rock.rotation.set(this.random() * Math.PI, this.random() * Math.PI, 0);
      rock.scale.set(scale * (0.8 + this.random() * 0.6), scale * (0.6 + this.random() * 0.5), scale);
      rock.castShadow = true;
      rock.receiveShadow = true;
      this.scene.add(rock);
      this.obstacles.push(rock);

      this.setBlocked(rx, rz, scale * 1.5, true);
    }
  }

  generateForestGroves() {
    const groveCenters = [
      { x: 30, z: 80, count: 18, radius: 14 },
      { x: 85, z: 25, count: 16, radius: 12 },
      { x: 125, z: 50, count: 20, radius: 15 },
      { x: 60, z: 140, count: 22, radius: 16 },
      { x: 140, z: 110, count: 18, radius: 14 },
      { x: 170, z: 85, count: 15, radius: 12 }
    ];

    if (this.start) groveCenters.push(
      { x: 23, z: 39, count: 14, radius: 9 },
      { x: 66, z: 26, count: 12, radius: 10 },
      { x: 69, z: 75, count: 8, radius: 7 }
    );
    groveCenters.forEach((grove) => {
      if (this.seed) {
        grove.x += this.random() * 16 - 8;
        grove.z += this.random() * 16 - 8;
      }
      const count = this.biome === 'desert' ? Math.floor(grove.count * 0.45) : grove.count;
      for (let i = 0; i < count; i++) {
        const angle = this.random() * Math.PI * 2;
        const dist = this.random() * grove.radius;
        const tx = grove.x + Math.cos(angle) * dist;
        const tz = grove.z + Math.sin(angle) * dist;
        if (tx < 6 || tx > this.worldWidth - 6 || tz < 6 || tz > this.worldHeight - 6) continue;
        if (!this.canScatter(tx, tz, 2.5)) continue;
        const ty = this.getElevation(tx, tz);
        if (ty > 14) continue;

        const prop = this.biome === 'desert'
          ? this.createDesertProp()
          : (this.biome === 'snow' ? this.createSnowPine() : this.createTemperateTree());
        const scale = 0.75 + this.random() * 0.55;
        prop.position.set(tx, ty, tz);
        prop.scale.set(scale, scale, scale);
        prop.rotation.y = this.random() * Math.PI * 2;
        this.scene.add(prop);
        this.trees.push(prop);
        this.setBlocked(tx, tz, this.biome === 'desert' ? 0.7 : 1.0, true);
      }
    });
  }

  createTemperateTree() {
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x3e2723 });
    const variation = this.random();
    const isPine = this.random() > .35;
    const leafMat = new THREE.MeshLambertMaterial({ color: isPine
      ? (variation > .5 ? 0x304b36 : 0x3d5940) : 0x536b39 });
    const group = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 1.8, 6), trunkMat);
    trunk.position.set(0, 0.9, 0);
    trunk.castShadow = true;
    group.add(trunk);
    const crown = [];
    if (isPine) {
      for (let tier = 0; tier < 3; tier++) {
        const ts = 1 - tier * 0.22;
        const cone = new THREE.ConeGeometry(1.4, 2.2, 7);
        cone.scale(ts, ts, ts * (.85 + variation * .15));
        cone.rotateY(tier * .55 + variation);
        cone.translate(Math.sin(tier * 2 + variation) * .12, 1.8 + tier * 1.1, 0);
        crown.push(cone);
      }
    } else {
      crown.push(new THREE.DodecahedronGeometry(.95, 0).scale(1.1, 1.2, 1).translate(0, 2.35, 0));
      crown.push(new THREE.DodecahedronGeometry(.8, 0).translate(-.55, 1.85, .23));
      crown.push(new THREE.DodecahedronGeometry(.75, 0).translate(.56, 2.05, -.25));
    }
    const canopy = new THREE.Mesh(ModelGeometry.merge(crown), leafMat);
    canopy.castShadow = true;
    group.add(canopy);
    return group;
  }

  createDesertProp() {
    const cactusMat = new THREE.MeshLambertMaterial({ color: 0x4a6a3a });
    const deadMat = new THREE.MeshLambertMaterial({ color: 0x6b542e });
    const group = new THREE.Group();
    if (this.random() > 0.4) {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 2.4, 8), cactusMat);
      stem.position.y = 1.2;
      stem.castShadow = true;
      group.add(stem);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.1, 6), cactusMat);
      arm.position.set(0.45, 1.5, 0);
      arm.rotation.z = -1.1;
      group.add(arm);
      const arm2 = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.8, 6), cactusMat);
      arm2.position.set(-0.35, 1.7, 0);
      arm2.rotation.z = 1.05;
      group.add(arm2);
      // Upright tips make the arms read as a cactus at the game camera angle.
      const tips = ModelGeometry.merge([
        new THREE.CylinderGeometry(.11, .13, .6, 6).translate(.9, 1.95, 0),
        new THREE.CylinderGeometry(.09, .11, .45, 6).translate(-.69, 2.05, 0)
      ]);
      group.add(new THREE.Mesh(tips, cactusMat));
    } else {
      const bush = new THREE.Mesh(new THREE.SphereGeometry(0.55, 5, 5), deadMat);
      bush.position.y = 0.4;
      bush.scale.set(1.4, 0.6, 1.1);
      bush.castShadow = true;
      group.add(bush);
      const twig = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.2, 4), deadMat);
      twig.position.set(0.1, 0.9, 0);
      twig.rotation.z = 0.4;
      group.add(twig);
    }
    return group;
  }

  createSnowPine() {
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x3a332c });
    const needleMat = new THREE.MeshLambertMaterial({ color: 0x4d5c58 });
    const snowMat = new THREE.MeshLambertMaterial({ color: 0xe8eef2 });
    const group = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 1.6, 6), trunkMat);
    trunk.position.y = 0.8;
    trunk.castShadow = true;
    group.add(trunk);
    const needles = [], snow = [];
    for (let tier = 0; tier < 3; tier++) {
      const ts = 1 - tier * 0.24;
      needles.push(new THREE.ConeGeometry(1.3, 1.9, 7).scale(ts, ts, ts)
        .rotateY(tier * .6).translate(0, 1.6 + tier * .95, 0));
      // Follow the branch slope so snow sits on the crown, not in floating discs.
      snow.push(new THREE.ConeGeometry(1.05, 1.55, 7).scale(ts, ts, ts)
        .rotateY(tier * .6).translate(0, 1.6 + tier * .95 + .2 * ts, 0));
    }
    const crown = new THREE.Mesh(ModelGeometry.merge(needles), needleMat);
    crown.castShadow = true;
    group.add(crown, new THREE.Mesh(ModelGeometry.merge(snow), snowMat));
    return group;
  }

  addDressing() {
    this.dressing = new THREE.Group();
    this.scene.add(this.dressing);
    const snow = this.biome === 'snow', dunes = this.biome === 'desert';
    const scatter = (geometry, count, colors, scale) => {
      const batch = new THREE.InstancedMesh(geometry, new THREE.MeshLambertMaterial(), count);
      const obj = new THREE.Object3D();
      for (let i = 0; i < count; i++) {
        const x = this.random() * this.worldWidth, z = this.random() * this.worldHeight;
        const size = scale * (.35 + this.random());
        obj.position.set(x, 0, z);
        obj.rotation.y = this.random() * Math.PI;
        obj.scale.set(size, size * (.4 + this.random()), size);
        obj.updateMatrix();
        batch.setMatrixAt(i, obj.matrix);
        batch.setColorAt(i, new THREE.Color(colors[i % colors.length]));
      }
      batch.receiveShadow = true;
      this.dressing.add(batch);
    };
    scatter(new THREE.DodecahedronGeometry(.32).scale(1,.5,.7), 1800,
      snow ? [0x8998a5,0xe3f0ff] : dunes ? [0xa47749,0x8d6040] : [0x7e7655,0x4e523a], 1);
    const blades = ModelGeometry.merge([-.45, 0, .45].map(angle =>
      new THREE.ConeGeometry(.1,.65,3).translate(0,.325,0).rotateZ(angle)));
    scatter(blades, dunes ? 800 : 3300,
      snow ? [0x819597,0xc1d2dc] : dunes ? [0x9b7934,0x85592b] : [0x485c21,0x87903a,0x394c26], .9);

    // Windblown snow, dust, or pollen around the camera. One draw call.
    const xyz = new Float32Array((snow ? 950 : 220) * 3);
    for (let i = 0; i < xyz.length; i += 3) {
      xyz[i] = this.random()*110 - 55;
      xyz[i+1] = this.random()*30;
      xyz[i+2] = this.random()*100 - 50;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(xyz,3));
    this.weather = new THREE.Points(geo, new THREE.PointsMaterial({
      color: snow ? 0xf3fdff : 0xffdc90, size: snow ? .25 : .18,
      transparent: true, opacity: snow ? .62 : .48, depthWrite: false
    }));
    this.weather.position.set(this.start.x,0,this.start.z);
    this.dressing.add(this.weather);
  }

  updateWeather(delta, cameraTarget) {
    if (!this.weather) return;
    const pos = this.weather.position;
    const a = this.weather.geometry.attributes.position;
    const dx = pos.x - cameraTarget.x + delta * (this.biome === 'desert' ? 7 : 1.6);
    const dz = pos.z - cameraTarget.z;
    const fall = delta * (this.biome === 'snow' ? 4.8 : .85);
    for (let i = 0; i < a.array.length; i += 3) {
      a.array[i] = (a.array[i] + dx + 275) % 110 - 55;
      a.array[i+1] = (a.array[i+1] - fall + 30) % 30;
      a.array[i+2] = (a.array[i+2] + dz + 250) % 100 - 50;
    }
    a.needsUpdate = true;
    pos.set(cameraTarget.x, 0, cameraTarget.z);
  }

  // Grid coordinates helper
  worldToGrid(wx, wz) {
    const gx = Math.floor(wx / this.tileSize);
    const gz = Math.floor(wz / this.tileSize);
    return {
      gx: Math.max(0, Math.min(this.width - 1, gx)),
      gz: Math.max(0, Math.min(this.height - 1, gz))
    };
  }

  gridToWorld(gx, gz) {
    const x = (gx + 0.5) * this.tileSize;
    const z = (gz + 0.5) * this.tileSize;
    return { x, z, wx: x, wz: z };
  }

  isBlocked(wx, wz) {
    const { gx, gz } = this.worldToGrid(wx, wz);
    return this.grid[gz * this.width + gx] !== 0;
  }

  setBlocked(wx, wz, radius = 1.5, blocked = true) {
    const radTiles = Math.ceil(radius / this.tileSize);
    const { gx, gz } = this.worldToGrid(wx, wz);

    for (let dz = -radTiles; dz <= radTiles; dz++) {
      for (let dx = -radTiles; dx <= radTiles; dx++) {
        const nx = gx + dx;
        const nz = gz + dz;
        if (nx >= 0 && nx < this.width && nz >= 0 && nz < this.height) {
          if (dx * dx + dz * dz <= radTiles * radTiles) {
            this.grid[nz * this.width + nx] = blocked ? 1 : 0;
          }
        }
      }
    }
  }

  applyOreVisual(ore) {
    if (!ore || !ore.mesh) return;
    const max = ore.maxOre || 1;
    const ratio = Math.max(0, Math.min(1, ore.remaining / max));
    const vis = Math.max(0.12, ratio);
    ore.mesh.visible = true;
    ore.mesh.scale.set(0.28 + vis * 0.72, 0.18 + vis * 0.82, 0.28 + vis * 0.72);
    if (ore.light) ore.light.intensity = 0.1 + ratio * 0.4;
  }

  // Find nearest ore node with enough remaining to be worth a trip
  getClosestOreDeposit(wx, wz) {
    let closest = null;
    let minDistSq = Infinity;
    const minAmt = this.minHarvestableOre || 80;

    for (const ore of this.oreDeposits) {
      if (ore.remaining >= minAmt) {
        const dx = ore.x - wx;
        const dz = ore.z - wz;
        const distSq = dx * dx + dz * dz;
        if (distSq < minDistSq) {
          minDistSq = distSq;
          closest = ore;
        }
      }
    }
    return closest;
  }

  // Deplete ore node when mined by Harvester
  harvestFromNode(oreNode, amount = 100) {
    if (!oreNode || oreNode.remaining <= 0) return 0;
    const harvested = Math.min(oreNode.remaining, amount);
    oreNode.remaining -= harvested;
    this.applyOreVisual(oreNode);
    return harvested;
  }

  // Ore regeneration tick — depleted fields stay visible as shrinking/growing crystals
  updateOreRegeneration(delta) {
    const rate = this.oreRegenPerSec || 36;
    this.oreDeposits.forEach((ore) => {
      if (ore.remaining < ore.maxOre) {
        ore.remaining = Math.min(ore.maxOre, ore.remaining + delta * rate);
      }
      this.applyOreVisual(ore);
    });
  }
}
