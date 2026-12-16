// ==========================================================================
// Operation Vanguard • seed-based terrain, vegetation and weather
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
    this.starterSpots = (mission.starterUnits || []).map(u => ({
      x: this.start.x + u.offset[0] * this.tileSize,
      z: this.start.z + u.offset[1] * this.tileSize
    }));
    this.enemyStart = mission.enemyStart;
    this.fields = mission.oreFields;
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

  // Relief is visual only so picking, pathfinding and foundations agree.
  getElevation(wx, wz) {
    return 0;
  }

  generateTerrainMesh() {
    if (this.groundMesh) {
      if (typeof SceneResources !== 'undefined') SceneResources.removeAndDispose(this.scene, [this.groundMesh]);
      else this.scene.remove(this.groundMesh);
    }

    const geo = new THREE.PlaneGeometry(this.worldWidth, this.worldHeight, 1, 1);
    geo.rotateX(-Math.PI / 2);
    geo.translate(this.worldWidth / 2, 0, this.worldHeight / 2);

    const material = new THREE.MeshStandardMaterial({
      map: this.createTerrainTexture(), roughness: .96,
      color: this.biome === 'temperate' ? 0xffffff : 0xd8d8d8
    });
    this.wind = { value: new THREE.Vector2() };
    if (this.start) {
      // Two scales from a single seamless tile. Keep it on the material
      // so the normal scene resource cleanup owns both ground textures.
      material.detail = this.createDetailTile();
      material.onBeforeCompile = shader => {
        shader.uniforms.soilTile = { value: material.detail };
        shader.uniforms.cloudDrift = this.wind;
        shader.fragmentShader = 'uniform sampler2D soilTile; uniform vec2 cloudDrift;\n' +
          shader.fragmentShader.replace('#include <map_fragment>', `
            #include <map_fragment>
            vec2 grit = texture2D(soilTile, vUv * 19.0).rb;
            float shade = smoothstep(.39, .69, texture2D(soilTile, vUv * 1.45 + cloudDrift).g);
            diffuseColor.rgb *= 1.0 + dot(grit - .5, vec2(.26, .17));
            diffuseColor.rgb *= mix(vec3(1.04,1.02,.99), vec3(.76,.81,.89), shade);
          `);
      };
    }

    this.groundMesh = new THREE.Mesh(geo, material);
    this.groundMesh.receiveShadow = true;
    this.scene.add(this.groundMesh);
  }

  createDetailTile() {
    const rng = Terrain.randomStream(413);
    const pixels = new Uint8ClampedArray(256 * 256 * 4);
    for (let i = 0; i < pixels.length; i += 4) {
      pixels[i] = rng() * 255;
      pixels[i+1] = pixels[i+2] = 128;
      pixels[i+3] = 255;
    }
    // Wrap each octave at the texture edges, including its derivatives.
    for (const [size, channel, amplitude] of [[4,1,185],[8,1,85],[16,1,48],[32,1,24],[64,2,200],[128,2,135]]) {
      const values = Float32Array.from({ length: size * size }, () => (rng() - .5) * amplitude);
      for (let z = 0; z < 256; z++) {
        const v = z * size / 256, row = v | 0, fz = v - row;
        const t = fz * fz * (3 - 2 * fz);
        const a = row * size, b = (row + 1) % size * size;
        for (let x = 0; x < 256; x++) {
          const u = x * size / 256, i = u | 0, j = (i + 1) % size, fx = u - i;
          const s = fx * fx * (3 - 2 * fx);
          const top = values[a+i] * (1-s) + values[a+j] * s;
          const bottom = values[b+i] * (1-s) + values[b+j] * s;
          pixels[(x + z*256)*4 + channel] += top * (1-t) + bottom * t;
        }
      }
    }
    const tile = new THREE.DataTexture(new Uint8Array(pixels.buffer), 256, 256, THREE.RGBAFormat);
    tile.wrapS = tile.wrapT = THREE.RepeatWrapping;
    tile.magFilter = THREE.LinearFilter;
    tile.minFilter = THREE.LinearMipmapLinearFilter;
    tile.generateMipmaps = tile.needsUpdate = true;
    return tile;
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

    const desert = biome === 'desert', snow = biome === 'snow';
    const palette = desert ? [[110,59,38],[181,111,68],[213,155,95],[229,191,130]]
      : snow ? [[66,91,109],[129,158,180],[188,213,224],[221,231,240]]
      : [[39,59,43],[69,94,52],[110,126,69],[142,108,74]];
    const random = Terrain.randomStream((this.seed || 0) +
      (desert ? 0x6d2b79f5 : snow ? 0x39a4d9c1 : 0x184d3a71));
    // The lobby needs only a placeholder. During deployment generate a
    // height and moisture field at increasingly fine scales.
    ctx.fillStyle = '#53693c';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (this.start) {
      const noise = document.createElement('canvas');
      const nc = noise.getContext('2d');
      for (const [size, opacity] of [[10,1],[22,.41],[48,.27],[96,.17],[224,.13],[512,.08]]) {
        noise.width = size;
        noise.height = desert ? size * 2 : size;
        const data = nc.createImageData(size, noise.height);
        for (let i = 0; i < data.data.length; i += 4) {
          data.data[i] = random() * 255;
          data.data[i+1] = random() * 255;
          data.data[i+3] = 255;
        }
        nc.putImageData(data, 0, 0);
        ctx.globalAlpha = opacity;
        ctx.drawImage(noise, 0, 0, canvas.width, canvas.height);
      }
      ctx.globalAlpha = 1;
      const surface = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const pixels = surface.data;
      // Sample ahead to light small ridges without disturbing unit heights.
      const neighbor = 4 * (canvas.width + 1) + 1;
      for (let i = 0; i < pixels.length; i += 4) {
        const t = (pixels[i] - 127) * .024 + 1.52;
        const v = t < 0 ? 0 : t > 2.999 ? 2.999 : t;
        const k = v | 0, f = v-k;
        const a = palette[k], b = palette[k+1];
        const rise = i + neighbor < pixels.length ? pixels[i+neighbor] - pixels[i+1] : 0;
        const relief = .32 * (pixels[i+1] - 128) + 1.38 * rise;
        for (let c = 0; c < 3; c++) pixels[i+c] = a[c] * (1-f) + b[c] * f + relief;
      }
      ctx.putImageData(surface, 0, 0);

      ctx.save();
      ctx.scale(canvas.width / this.worldWidth, canvas.height / this.worldHeight);
      this.paintSupplyRoutes(ctx, random);
      ctx.restore();
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.anisotropy = 4;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    return texture;
  }

  groundShade(ctx, x, z, r, color, edge = 'transparent') {
    const grad = ctx.createRadialGradient(x, z, r*.14, x, z, r);
    grad.addColorStop(0, color);
    grad.addColorStop(1, edge);
    ctx.fillStyle = grad;
    ctx.fillRect(x-r, z-r, 2*r, 2*r);
  }

  paintSupplyRoutes(ctx, rng) {
    const snow = this.biome === 'snow', sand = this.biome === 'desert';
    const earth = snow ? '#7d97ae' : sand ? '#966440' : '#a6845a';
    const rut = snow ? '#354858' : sand ? '#663e2a' : '#483727';
    const dust = snow ? '#d7edf8' : sand ? '#f8c387' : '#d1b185';
    const origin = this.worldToGrid(this.start.x, this.start.z);
    const home = {x: (origin.gx+2)*this.tileSize, z: (origin.gz+2)*this.tileSize};
    const route = [home, ...this.sites, this.enemyStart];
    this.roadMask = new Uint8Array(this.width * this.height);
    ctx.lineCap = ctx.lineJoin = 'round';

    // Sample each bend at regular intervals. Offset the tracks along the
    // local normal, so they follow the curve through every outpost.
    const road = (a, b, bend, width) => {
      const length = Math.hypot(b.x-a.x, b.z-a.z);
      if (!length) return;
      const dx = (b.x-a.x)/length, dz = (b.z-a.z)/length;
      const points = [], count = Math.ceil(length * 3);
      for (let i = 0; i <= count; i++) {
        const t = i/count;
        const d = Math.sin(t*Math.PI)*bend + Math.sin(t*Math.PI*2)*1.4;
        const x = a.x + t*(b.x-a.x) - d*dz;
        const z = a.z + t*(b.z-a.z) + d*dx;
        const slope = (Math.cos(t*Math.PI)*bend + Math.cos(t*Math.PI*2)*2.8) * Math.PI / length;
        const n = Math.hypot(1, slope);
        points.push({ x, z, nx: -(dz + slope*dx)/n, nz: (dx - slope*dz)/n });
        const { gx, gz } = this.worldToGrid(x, z);
        for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
          if (gx+k < 0 || gx+k >= this.width || gz+j < 0 || gz+j >= this.height) continue;
          this.roadMask[(gz+j)*this.width+gx+k] = 1;
        }
      }
      const stroke = (offset, w, color, opacity) => {
        ctx.lineWidth = w*width;
        ctx.strokeStyle = color;
        ctx.globalAlpha = opacity;
        ctx.beginPath();
        for (const {x,z,nx,nz} of points) {
          const u = width*(offset + (rng()-.5)*.1);
          ctx.lineTo(x + nx*u, z + nz*u);
        }
        ctx.stroke();
      };
      for (const w of [8.5,7,6,5,4.3]) stroke(0, w, earth, .2);
      stroke(0, 3.75, dust, .16);
      for (const side of [-1,1]) {
        stroke(side*1.15, 1.14, earth, .35);
        stroke(side*1.22, .66, rut, .24);
        stroke(side*1.18, .31, rut, .22);
        stroke(side*.91, .18, dust, .48);
      }
      // Irregular banks, tread marks and splash of gravel across the tracks.
      for (const {x,z,nx,nz} of points) {
        for (let j = 0; j < 8; j++) {
          const s = (rng()-.5) * width * 9;
          const radius = rng() * (Math.abs(s) > 2 ? .86 : .25);
          ctx.globalAlpha = .06+rng()*.2;
          ctx.fillStyle = j%3 === 0 ? dust : j%3 === 1 ? earth : rut;
          ctx.beginPath();
          ctx.arc(x+nx*s,z+nz*s,radius,0,Math.PI*2);
          ctx.fill();
        }
        if (rng() > .35) {
          ctx.strokeStyle = rut;
          ctx.globalAlpha = rng()*.4;
          ctx.lineWidth = .13;
          for (const side of [-1,1]) {
            ctx.beginPath();
            ctx.moveTo(x+nx*width*side*.98, z+nz*width*side*.98);
            ctx.lineTo(x+nx*width*side*1.45+.11*nz, z+nz*width*side*1.45-.11*nx);
            ctx.stroke();
          }
        }
      }
      ctx.globalAlpha = 1;
    };
    for (let i = 1; i < route.length; i++) road(route[i-1],route[i], i%2 ? -4 : 4, 1);
    const first = this.fields[0], last = this.fields[this.fields.length-1];
    if (first) {
      road(home,first,3,.81);
      road(first,{x:0,z:first.z+16},6,.81);
    }
    if (last) road(this.enemyStart,last,-3,.81);
    for (const field of this.fields) {
      const { x, z, radius } = field;
      this.groundShade(ctx,x,z,radius*1.5,'rgba(46,32,25,.91)');
      for (let i=0; i<290; i++) {
        const angle = rng()*Math.PI*2, d = rng()*radius*1.21;
        const u = x + Math.cos(angle)*d, v = z + Math.sin(angle)*d;
        const r = .06+rng()*.37;
        ctx.globalAlpha = .25+rng()*.42;
        ctx.fillStyle = i%4 === 0 ? '#dd9c39' : '#493929';
        ctx.fillRect(u,v,r,r*.75);
      }
      ctx.globalAlpha = 1;
    }
    for (const p of [home,...this.sites]) {
      this.groundShade(ctx,p.x,p.z,11,earth);
      this.groundShade(ctx,p.x,p.z,9,'rgba(52,46,39,.74)');
      const hq = p === home;
      ctx.save();
      ctx.translate(p.x, p.z + (hq ? 0 : -6));
      const w = hq ? 3 : 2, h = hq ? 3 : 1;
      for (let z = -h; z < h; z++) for (let x = -w; x < w; x++) {
        ctx.globalAlpha = .56 + .29*rng();
        ctx.fillStyle = rng() > .5 ? '#747677' : '#636768';
        ctx.fillRect(x*2, z*2, 1.92, 1.92);
        ctx.fillStyle = '#989898';
        ctx.fillRect(x*2, z*2, 1.9, .12);
        ctx.fillStyle = '#444444';
        ctx.fillRect(x*2+.23, z*2+.23, .16, .16);
      }
      ctx.globalAlpha = .8;
      ctx.fillStyle = '#252829';
      ctx.fillRect(-3, h*2-.74, 6, .58);
      ctx.fillStyle = '#fdb953';
      for (let x = -2.95; x < 2.85; x+=.76) {
        ctx.beginPath();
        ctx.moveTo(x, h*2-.16); ctx.lineTo(x+.36, h*2-.16);
        ctx.lineTo(x+.62,h*2-.74); ctx.lineTo(x+.26,h*2-.74);
        ctx.fill();
      }
      ctx.restore();
    }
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
    this.elapsed = 0;
    this.weather = null;
    this.spindrift = null;
    this.dressing = null;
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
    if (this.start) {
      // Bake contact shadows into the ground under rocks and foliage. This
      // keeps props anchored even on touch devices without real-time shadows.
      const canvas = this.groundMesh.material.map.image;
      const ctx = canvas.getContext('2d');
      ctx.save();
      ctx.scale(canvas.width / this.worldWidth, canvas.height / this.worldHeight);
      for (const prop of [...this.trees, ...this.obstacles]) {
        const {x,z} = prop.position;
        const size = prop.scale.x;
        this.groundShade(ctx,x,z,2.9*size,'rgba(20,23,16,.53)');
        this.groundShade(ctx,x-.35*size,z-.25*size,1.32*size,'rgba(14,12,13,.76)');
      }
      ctx.restore();
      this.groundMesh.material.map.needsUpdate = true;
      this.addDressing();
    }
  }

  // Interactive 3D shimmering gold crystals matching terrain elevation
  createOreField(centerX, centerZ, radius = 6, richness = 4000) {
    const crystalsPerField = 16;
    const crystalGeo = ModelGeometry.merge([
      new THREE.CylinderGeometry(.25, .45, 1.7, 5).translate(0, .85, 0),
      new THREE.ConeGeometry(.25, .7, 5).translate(0, 2.05, 0)
    ]);

    const p = crystalGeo.attributes.position;
    const colors = [];
    for (let i=0; i<p.count; i++) {
      const y = p.getY(i);
      const c = y < .1 ? 0x884620 : y < 2 ? 0xffbf33 : 0xfff6ae;
      colors.push(...new THREE.Color(c).toArray());
    }
    crystalGeo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    const goldMaterial = new THREE.MeshStandardMaterial({
      vertexColors: true,
      emissive: 0xb16c0b,
      emissiveIntensity: .25,
      roughness: .38,
      metalness: .17,
      flatShading: true
    });

    const fieldGroup = new THREE.Group();
    const groundY = this.getElevation(centerX, centerZ);
    fieldGroup.position.set(centerX, groundY, centerZ);
    const crystalParts = [];
    const tips = [];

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
      tips.push(new THREE.Vector3(0,2.4,0).applyMatrix4(crystal.matrix));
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

    // A small four-point glint jumps between actual tips at zero opacity.
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d');
    this.groundShade(ctx,32,32,32,'rgba(255,198,36,.68)');
    ctx.fillStyle = '#fffce8';
    ctx.beginPath();
    for (let i=0; i<8; i++) {
      const r = i%2 ? 4 : 32;
      ctx.lineTo(32+r*Math.cos(i*Math.PI/4),32+r*Math.sin(i*Math.PI/4));
    }
    ctx.fill();
    const glint = new THREE.Points(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3()]),
      new THREE.PointsMaterial({
        map: new THREE.CanvasTexture(canvas), size: 3.2, transparent: true,
        blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0
      }));
    glint.material.defines = { FIELD_PARTICLE: 1 };
    fieldGroup.add(glint);
    this.scene.add(fieldGroup);

    const oreNode = {
      x: centerX,
      z: centerZ,
      radius: radius,
      remaining: richness,
      maxOre: richness,
      mesh: fieldGroup,
      light: oreLight,
      glint, tips, goldMaterial,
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

  pineTier(tier, size, phase) {
    // Alternating long boughs and short ones keep the outline broken.
    const cone = new THREE.ConeGeometry(1, 1.95, 18, 1, true);
    const p = cone.attributes.position;
    const tint = [];
    for (let i = 0; i < p.count; i++) {
      const k = i%18, long = k%2 === 1;
      const s = Math.sin(k*1.78 + phase + tier);
      const length = (long ? 1.5 : .88) + .22*s;
      if (p.getY(i) < 0) {
        p.setXYZ(i, length*p.getX(i), -.67+s*.22 - (long ? .32 : 0), length*p.getZ(i));
        const c = (long ? .85 : .58) + s*.16 + tier*.085;
        tint.push(c,c,c*.91);
      } else {
        tint.push(.72+tier*.12,.78+tier*.12,.7+tier*.12);
      }
    }
    cone.setAttribute('color', new THREE.Float32BufferAttribute(tint,3));
    cone.computeVertexNormals();
    return cone.scale(size,size,size).rotateY(tier*.46 + phase);
  }

  createTemperateTree() {
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x3e2723 });
    const variation = this.random();
    const isPine = this.random() > .35;
    const leafMat = new THREE.MeshLambertMaterial({
      vertexColors: isPine, side: isPine ? THREE.DoubleSide : THREE.FrontSide,
      color: isPine ? (variation > .5 ? 0x325638 : 0x416844) :
        (variation > .5 ? 0x748837 : 0x61773a)
    });
    const group = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 1.8, 6), trunkMat);
    trunk.position.set(0, 0.9, 0);
    trunk.castShadow = true;
    group.add(trunk);
    const crown = [];
    if (isPine) {
      for (let tier = 0; tier < 6; tier++) {
        const ts = 1 - tier*.13;
        crown.push(this.pineTier(tier,ts,variation)
          .translate(Math.sin(tier*2 + variation)*.09, 1.82 + tier*.56, 0));
      }
    } else {
      crown.push(new THREE.DodecahedronGeometry(.95, 0).scale(1.1, 1.2, 1).translate(0, 2.35, 0));
      crown.push(new THREE.DodecahedronGeometry(.8, 0).translate(-.55, 1.85, .23));
      crown.push(new THREE.DodecahedronGeometry(.75, 0).translate(.56, 2.05, -.25));
      for (let i=0; i<5; i++) {
        const a = i * 1.26;
        crown.push(new THREE.IcosahedronGeometry(.61+.1*Math.cos(a))
          .translate(.84*Math.cos(a),2.35+.42*Math.sin(a*2),.8*Math.sin(a)));
      }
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
    const needleMat = new THREE.MeshLambertMaterial({ color: 0x355550, vertexColors: true, side: THREE.DoubleSide });
    const snowMat = new THREE.MeshLambertMaterial({ color: 0xc4dae9, vertexColors: true, side: THREE.DoubleSide });
    const group = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 1.6, 6), trunkMat);
    trunk.position.y = 0.8;
    trunk.castShadow = true;
    group.add(trunk);
    const needles = [], snow = [];
    for (let tier = 0; tier < 5; tier++) {
      const ts = 1 - tier*.15, y = 1.75 + tier*.61;
      const bough = this.pineTier(tier,ts,0);
      snow.push(bough.clone().scale(.84,.84,.84).translate(0,y+.23*ts,0));
      needles.push(bough.translate(0,y,0));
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
    // Separate visual RNG so extra detail never changes the obstacle grid.
    const random = Terrain.randomStream((this.seed || 0) + 0x5e1781);
    const scatter = (geometry, count, colors, scale, grass = false) => {
      const material = new THREE.MeshLambertMaterial({ vertexColors: grass });
      if (grass) {
        material.side = THREE.DoubleSide;
        material.defines = { WIND_GRASS: 1 };
      }
      const batch = new THREE.InstancedMesh(geometry, material, count);
      const obj = new THREE.Object3D();
      let cx, cz, placed = 0;
      for (let i = 0; i < count; i++) {
        if (i % (grass ? 9 : 4) === 0) {
          const anchor = this.trees.length && random() < .18 ?
            this.trees[Math.floor(random()*this.trees.length)].position : null;
          cx = anchor ? anchor.x : random() * this.worldWidth;
          cz = anchor ? anchor.z : random() * this.worldHeight;
        }
        const x = cx + (random()-.5)*4.2, z = cz + (random()-.5)*4.2;
        if (x < 0 || x > this.worldWidth || z < 0 || z > this.worldHeight) continue;
        const {gx,gz} = this.worldToGrid(x,z);
        if (this.roadMask[gz*this.width+gx] || this.overlapsSite(gx,gz,{w:1,h:1})) continue;
        if (Math.abs(x-(this.start.x+3)) < 6.4 && Math.abs(z-(this.start.z+3)) < 6.4) continue;
        const size = scale * (.35 + random());
        obj.position.set(x, 0, z);
        obj.rotation.y = random() * Math.PI;
        obj.scale.set(size, size * (.4 + random()), size);
        // Keep starter selection rings clear of tall grass and loose rock.
        if (this.starterSpots.some(p => (x-p.x)**2 + (z-p.z)**2 < 6.25)) continue;
        obj.updateMatrix();
        batch.setMatrixAt(placed, obj.matrix);
        batch.setColorAt(placed++, new THREE.Color(colors[i % colors.length]));
      }
      batch.count = placed;
      batch.receiveShadow = true;
      this.dressing.add(batch);
    };
    scatter(new THREE.IcosahedronGeometry(.32).scale(1,.57,.72), 1700,
      snow ? [0x8998a5,0xe3f0ff] : dunes ? [0xaa6947,0x8d6040] : [0x8d886f,0x555948], 1.25);
    const verts = [], tint = [];
    for (let i=0; i<9; i++) {
      const a = i*2.4, x = Math.cos(a), z = Math.sin(a);
      const h = .32 + i*.041;
      verts.push(x*.15+z*.075,0,z*.15-x*.075, x*.15-z*.075,0,z*.15+x*.075,
        x*.39,h,z*.39);
      tint.push(.4,.44,.37, .4,.44,.37, 1.23,1.2,1.1);
    }
    const blades = new THREE.BufferGeometry();
    blades.setAttribute('position', new THREE.Float32BufferAttribute(verts,3));
    blades.setAttribute('color', new THREE.Float32BufferAttribute(tint,3));
    blades.computeVertexNormals();
    scatter(blades, dunes ? 1500 : snow ? 2300 : 5700,
      snow ? [0x819597,0xc1d2dc] : dunes ? [0xb28d48,0x9e7538] : [0x618132,0xa3a44a,0x59773e], 1, true);

    // Windblown snow, dust, or pollen around the camera. One draw call.
    const xyz = new Float32Array((snow ? 1300 : 320) * 3);
    for (let i = 0; i < xyz.length; i += 3) {
      xyz[i] = this.random()*110 - 55;
      xyz[i+1] = this.random()*30;
      xyz[i+2] = this.random()*100 - 50;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(xyz,3));
    const fleck = document.createElement('canvas');
    fleck.width = fleck.height = 16;
    this.groundShade(fleck.getContext('2d'),8,8,8,'white','rgba(255,255,255,0)');
    this.weather = new THREE.Points(geo, new THREE.PointsMaterial({
      map: new THREE.CanvasTexture(fleck),
      color: snow ? 0xf3fdff : 0xffdc90, size: snow ? .44 : .29,
      transparent: true, opacity: snow ? .88 : .72, depthWrite: false
    }));
    this.weather.position.set(this.start.x,0,this.start.z);
    this.dressing.add(this.weather);
    this.initTracks();

    if (snow || dunes) {
      // Ground-hugging spindrift moves more slowly than airborne flakes.
      // Bake one soft, ragged profile for the whole layer.
      const plume = document.createElement('canvas');
      plume.width = plume.height = 128;
      const ctx = plume.getContext('2d');
      ctx.scale(1, .48);
      for (let i=0; i<64; i++) {
        const x = 27 + random()*74;
        this.groundShade(ctx,x,135 + (random()-.5)*34,12+random()*15,'rgba(255,255,255,.23)');
      }
      const centers = new Float32Array(18*3);
      for (let i=0; i<centers.length; i+=3) {
        centers[i] = random()*110-55;
        centers[i+1] = .5 + random()*1.1;
        centers[i+2] = random()*100-50;
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(centers,3));
      const haze = new THREE.PointsMaterial({
        map: new THREE.CanvasTexture(plume), color: snow ? 0xf2fdff : 0xffcb85,
        size: 46, transparent: true, opacity: snow ? .28 : .24, depthWrite: false
      });
      haze.defines = { FIELD_PARTICLE: 1 };
      this.spindrift = new THREE.Points(geometry, haze);
      this.spindrift.position.copy(this.weather.position);
      this.dressing.add(this.spindrift);
    }
  }

  // One bounded batch of paired tread impressions. Each segment joins two
  // observed positions so a stationary vehicle or aircraft never paints marks.
  initTracks() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d');
    for (const x of [5, 59]) {
      ctx.fillStyle = '#ffffff66';
      ctx.fillRect(x-5, 0, 10, 64);
      ctx.fillStyle = '#fff';
      for (let y=0; y<64; y+=16) ctx.fillRect(x-4, y, 8, 8);
    }
    const material = new THREE.MeshBasicMaterial({
      color: this.biome === 'snow' ? 0x344f66 : 0x2f2219, map: new THREE.CanvasTexture(canvas),
      transparent: true, opacity: .38, depthWrite: false
    });
    const plane = new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2);
    const capacity = 256;
    const born = new THREE.InstancedBufferAttribute(new Float32Array(capacity),1);
    plane.setAttribute('trackBirth', born);
    this.tracks = new THREE.InstancedMesh(plane, material, capacity);
    this.tracks.count = 0;
    this.tracks.frustumCulled = false;
    this.trackCursor = 0;
    this.trackPos = new WeakMap();
    this.trackTransform = new THREE.Object3D();
    this.trackTime = {value: 0};
    material.onBeforeCompile = shader => {
      shader.uniforms.trackTime = this.trackTime;
      shader.vertexShader = 'attribute float trackBirth; uniform float trackTime; varying float imprint;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', `
          #include <begin_vertex>
          imprint = 1. - smoothstep(1., 7., trackTime - trackBirth);
        `);
      shader.fragmentShader = 'varying float imprint;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
          #include <map_fragment>
          diffuseColor.a *= imprint;
        `);
    };
    // Separate from the scenery shader. No tracks are recorded in the fog.
    this.dressing.add(this.tracks);
  }

  updateTracks(units, fog) {
    const marks = this.tracks;
    if (!marks) return;
    this.trackTime.value = this.elapsed;
    const birth = marks.geometry.attributes.trackBirth;
    const obj = this.trackTransform;
    for (const u of units) {
      if (!u.isVehicle || u.isAir || !u.isAlive) continue;
      const {x,z} = u.position;
      if (!fog.isVisible(x,z)) {
        this.trackPos.delete(u);
        continue;
      }
      const last = this.trackPos.get(u);
      if (!last) { this.trackPos.set(u, {x,z}); continue; }
      const dx = x-last.x, dz = z-last.z, length = Math.hypot(dx,dz);
      if (length < 1.25) continue;
      if (length < 4) {
        obj.position.set((x+last.x)/2,.045,(z+last.z)/2);
        obj.rotation.y = Math.atan2(dx,dz);
        obj.scale.set(u.mesh.scale.x * (u.type === 'light_tracks' || u.type === '4x4_gunner' ? 1.8 : 2.55), 1, length+.08);
        obj.updateMatrix();
        marks.setMatrixAt(this.trackCursor, obj.matrix);
        birth.setX(this.trackCursor, this.elapsed);
        this.trackCursor = (this.trackCursor+1) % birth.count;
        marks.count = Math.min(marks.count+1,birth.count);
        marks.instanceMatrix.needsUpdate = birth.needsUpdate = true;
      }
      last.x = x;
      last.z = z;
    }
  }

  updateWeather(delta, cameraTarget) {
    if (!this.weather) return;
    this.elapsed += delta;
    this.wind.value.set(-.009*this.elapsed, .003*this.elapsed);
    for (let i=0; i<this.oreDeposits.length; i++) {
      const {mesh, glint, tips, goldMaterial} = this.oreDeposits[i];
      const beat = this.elapsed*1.65 + i*.69;
      const flash = Math.pow(Math.sin(Math.PI*beat), 10);
      glint.position.copy(tips[(Math.floor(beat)*7)%tips.length]);
      glint.material.opacity = flash * mesh.scale.y;
      goldMaterial.emissiveIntensity = .24 + flash*.15;
    }
    const pos = this.weather.position;
    const a = this.weather.geometry.attributes.position;
    const windSpeed = this.biome === 'desert' ? 7 : this.biome === 'snow' ? 5 : 1.6;
    const wind = delta * windSpeed * (1 + .29*Math.sin(this.elapsed*1.4));
    const dx = pos.x - cameraTarget.x;
    const dz = pos.z - cameraTarget.z;
    const fall = delta * (this.biome === 'snow' ? 4.8 : .85);
    for (let i = 0; i < a.array.length; i += 3) {
      a.array[i] = (a.array[i] + dx + wind*(.7 + (i%7)*.1) + 275) % 110 - 55;
      a.array[i+1] = (a.array[i+1] - fall + 30) % 30;
      a.array[i+2] = (a.array[i+2] + dz + 250) % 100 - 50;
    }
    a.needsUpdate = true;
    pos.set(cameraTarget.x, 0, cameraTarget.z);
    if (this.spindrift) {
      const centers = this.spindrift.geometry.attributes.position;
      for (let i=0; i<centers.array.length; i+=3) {
        centers.array[i] = (centers.array[i] + dx + wind*(.41 + (i%5)*.09) + 275) % 110 - 55;
        centers.array[i+2] = (centers.array[i+2] + dz + wind*.08 + 250) % 100 - 50;
      }
      centers.needsUpdate = true;
      this.spindrift.position.copy(pos);
    }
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
