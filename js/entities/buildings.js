// ==========================================================================
// Command & Conquer RTS - Building Logic, Tech Tree & Defensive Turrets
// ==========================================================================

const BUILDING_SPECS = {
  // Base structures
  command_center: {
    name: 'Command Center',
    hp: 2500,
    cost: 0,
    powerProduced: 40,
    powerConsumed: 0,
    buildTime: 12,
    footprint: { w: 4, h: 4 },
    category: 'structure'
  },
  command_center_advanced: {
    name: 'Advanced Command Center',
    hp: 3000,
    cost: 2500,
    powerProduced: 80,
    powerConsumed: 0,
    buildTime: 15,
    footprint: { w: 4, h: 4 },
    category: 'structure',
    visualCue: 'glow' // will add glowing beacon in mesh creation
  },
  power_plant: {
    name: 'Power Plant',
    hp: 850,
    cost: 300,
    powerProduced: 120,
    powerConsumed: 0,
    buildTime: 6,
    footprint: { w: 3, h: 3 },
    category: 'structure'
  },
  energy_storage: {
    name: 'Energy Storage',
    hp: 650,
    cost: 250,
    powerProduced: 0,
    powerConsumed: 0,
    batteryCap: 250,
    buildTime: 5,
    footprint: { w: 2, h: 2 },
    category: 'structure'
  },
  ore_refinery: {
    name: 'Ore Refinery',
    hp: 1300,
    cost: 1200,
    powerProduced: 0,
    powerConsumed: 30,
    buildTime: 10,
    footprint: { w: 4, h: 4 },
    category: 'structure',
    grantsHarvester: true
  },
  barracks: {
    name: 'Barracks',
    hp: 950,
    cost: 400,
    powerProduced: 0,
    powerConsumed: 20,
    buildTime: 7,
    footprint: { w: 3, h: 3 },
    category: 'structure',
    produces: ['machine_gunner', 'grenadier', 'rocket_launcher']
  },
  barracks_advanced: {
    name: 'Advanced Barracks',
    hp: 1200,
    cost: 1000,
    powerProduced: 0,
    powerConsumed: 25,
    buildTime: 9,
    footprint: { w: 3, h: 3 },
    category: 'structure',
    produces: ['light_tracks', '4x4_gunner', 'battle_tank', 'harvester', 'helicopter', 'laser_colossus', 'turret_laser']
  },
  war_factory: {
    name: 'War Factory',
    hp: 1600,
    cost: 1000,
    powerProduced: 0,
    powerConsumed: 40,
    buildTime: 12,
    footprint: { w: 4, h: 4 },
    category: 'structure',
    produces: ['light_tracks', '4x4_gunner', 'battle_tank', 'harvester', 'helicopter']
  },
  radar_facility: {
    name: 'Radar Facility',
    hp: 1000,
    cost: 600,
    powerProduced: 0,
    powerConsumed: 50,
    buildTime: 8,
    footprint: { w: 3, h: 3 },
    category: 'structure'
  },
  storage_silo: {
    name: 'Storage Silo',
    hp: 800,
    cost: 150,
    powerProduced: 0,
    powerConsumed: 0,
    buildTime: 6,
    footprint: { w: 3, h: 3 },
    category: 'structure',
    capacity: 10000
  },
  turret_gun: {
    name: 'MG Turret',
    hp: 700,
    cost: 350,
    powerProduced: 0,
    powerConsumed: 20,
    buildTime: 6,
    footprint: { w: 2, h: 2 },
    category: 'defense',
    attackRange: 18,
    damage: 18,
    attackCooldown: 0.35,
    canTargetAir: true
  },
  turret_rocket: {
    name: 'Rocket Turret',
    hp: 800,
    cost: 550,
    powerProduced: 0,
    powerConsumed: 30,
    buildTime: 8,
    footprint: { w: 2, h: 2 },
    category: 'defense',
    attackRange: 26,
    damage: 70,
    attackCooldown: 1.8,
    canTargetAir: true,
    preferAir: true,
    splashRadius: 3.5
  },
  turret_laser: {
    name: 'Laser Obelisk',
    hp: 950,
    cost: 800,
    powerProduced: 0,
    powerConsumed: 60,
    buildTime: 9,
    footprint: { w: 2, h: 2 },
    category: 'defense',
    attackRange: 24,
    damage: 140,
    attackCooldown: 1.0,
    isLaser: true,
    canTargetAir: false
  },
  wall: {
    name: 'Perimeter Wall',
    hp: 500,
    cost: 50,
    powerProduced: 0,
    powerConsumed: 0,
    buildTime: 2,
    footprint: { w: 1, h: 1 },
    category: 'defense'
  }
};

let nextBuildingId = 1;

class Building {
  constructor(type, faction, gridX, gridZ, scene, terrain, options = {}) {
    this.id = nextBuildingId++;
    this.type = type;
    this.faction = faction;
    this.spec = BUILDING_SPECS[type] || BUILDING_SPECS.command_center;
    this.name = this.spec.name;

    this.gridX = gridX;
    this.gridZ = gridZ;
    this.footprint = this.spec.footprint;
    this.tileSize = terrain.tileSize;
    this.scene = scene;
    this.terrain = terrain;

    // Calculate world center
    const worldW = this.footprint.w * this.tileSize;
    const worldH = this.footprint.h * this.tileSize;
    const centerX = gridX * this.tileSize + worldW / 2;
    const centerZ = gridZ * this.tileSize + worldH / 2;
    const elevationY = terrain.getElevation ? terrain.getElevation(centerX, centerZ) : 0;

    this.position = new THREE.Vector3(
      centerX,
      elevationY,
      centerZ
    );

    this.hp = this.spec.hp;
    this.maxHp = this.spec.hp;
    this.sightRange = 22;
    this.isAlive = true;
    this.currentOre = 0; // Track stored ore for storage silos
    this.isRepairing = false;
    this.isBuilding = options.complete !== true;
    this.constructionProgress = this.isBuilding ? 0 : 1;
    this.harvesterGranted = false;
    this.powerProduced = this.isBuilding ? 0 : this.spec.powerProduced;
    this.powerConsumed = this.isBuilding ? 0 : this.spec.powerConsumed;

    // Turret combat attributes
    this.isTurret = type.startsWith('turret_');
    this.attackRange = this.spec.attackRange || 0;
    this.damage = this.spec.damage || 0;
    this.attackCooldown = this.spec.attackCooldown || 1.0;
    this.canTargetAir = this.spec.canTargetAir === true;
    this.preferAir = !!this.spec.preferAir;
    this.splashRadius = this.spec.splashRadius || 0;
    this.cooldownTimer = 0;
    this.targetEntity = null;

    // Unit Production Queue
    this.productionQueue = [];
    this.currentProduction = null;
    this.productionProgress = 0;
    this.isProducer = !!(this.spec.produces && this.spec.produces.length) || type === 'ore_refinery';
    this.rallyPoint = this.position.clone().add(new THREE.Vector3(0, 0, (this.footprint.h * this.tileSize) / 2 + 5));

    // Create 3D Mesh
    this.mesh = this.createMesh(type, faction);
    this.mesh.position.copy(this.position);
    scene.add(this.mesh);

    this.scaffold = null;
    if (this.isBuilding) {
      this.applyConstructionFade(0.18);
      this.scaffold = this.createScaffold();
      scene.add(this.scaffold);
    }

    this.rallyMarker = this.createRallyMarker();
    scene.add(this.rallyMarker);
    this.rallyMarker.visible = false;

    // Mark terrain grid as blocked
    this.setTerrainGrid(terrain, true);

    // Selection ring / box
    this.selectionRing = this.createSelectionRing();
    this.mesh.add(this.selectionRing);
    this.selectionRing.visible = false;

    this.healthBar = this.createHealthBar();
    scene.add(this.healthBar);
    this._wasDamaged = false;
  }

  createMesh(type, faction) {
    const model = BuildingModels.create(type, faction);
    const ud = model.userData;
    if (ud.stacks || ud.coils) {
      // Each sprite belongs to the building so visibility follows fog and
      // mission resets/captures release the shared texture automatically.
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 64;
      const ctx = canvas.getContext('2d');
      const gradient = ctx.createRadialGradient(32,32,0,32,32,32);
      gradient.addColorStop(0,'#fff');
      gradient.addColorStop(.39,'rgba(255,255,255,.64)');
      gradient.addColorStop(1,'rgba(255,255,255,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0,0,64,64);
      const map = new THREE.CanvasTexture(canvas);
      ud.plume = [];
      for (let i = 0; i < 8; i++) {
        const puff = new THREE.Sprite(new THREE.SpriteMaterial({
          map, color:ud.stacks ? 0xb0a590 : 0xe8f8ff, transparent:true, depthWrite:false
        }));
        puff.visible = false;
        model.add(puff);
        ud.plume.push(puff);
      }
    }
    return model;
  }

  // Combat Engineer Capture Method: flips ownership to capturing faction
  capture(newFaction) {
    this.faction = newFaction;
    this.hp = this.maxHp; // Refurbish structure to full health
    this.isRepairing = false;
    this.targetEntity = null;
    this.productionQueue = [];
    this.currentProduction = null;
    this.productionProgress = 0;

    // Replace 3D mesh with new faction team colors
    if (this.mesh && this.mesh.parent) {
      this.mesh.parent.remove(this.mesh);
    }
    if (this.mesh && typeof SceneResources !== 'undefined') SceneResources.disposeRoots([this.mesh]);
    this.mesh = this.createMesh(this.type, newFaction);
    this.mesh.position.copy(this.position);
    if (this.scene) {
      this.scene.add(this.mesh);
    }

    this.selectionRing = this.createSelectionRing();
    this.mesh.add(this.selectionRing);
    this.selectionRing.visible = false;
    if (this.rallyMarker && this.rallyMarker.userData.flag) {
      this.rallyMarker.userData.flag.material.color.setHex(newFaction === 'player' ? 0x33ff66 : 0xff3333);
    }
  }

  createScaffold() {
    const w = this.footprint.w * this.tileSize;
    const d = this.footprint.h * this.tileSize;
    const group = new THREE.Group();
    group.position.copy(this.position);

    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.95, 0.18, d * 0.95),
      new THREE.MeshLambertMaterial({ color: 0x3a3328 })
    );
    pad.position.y = 0.09;
    group.add(pad);

    const beamMat = new THREE.MeshLambertMaterial({ color: 0xc4a35a });
    const posts = [
      [-w * 0.42, -d * 0.42], [w * 0.42, -d * 0.42],
      [-w * 0.42, d * 0.42], [w * 0.42, d * 0.42]
    ];
    posts.forEach((p) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3.2, 0.12), beamMat);
      post.position.set(p[0], 1.6, p[1]);
      group.add(post);
    });
    const cross = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.88, 0.08, 0.08),
      beamMat
    );
    cross.position.set(0, 3.1, 0);
    group.add(cross);

    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffaa00 })
    );
    beacon.position.set(0, 3.4, 0);
    group.add(beacon);
    group.userData.beacon = beacon;
    return group;
  }

  createRallyMarker() {
    const group = new THREE.Group();
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6),
      new THREE.MeshLambertMaterial({ color: 0x222222 })
    );
    pole.position.y = 1.2;
    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 0.7),
      new THREE.MeshBasicMaterial({ color: this.faction === 'player' ? 0x33ff66 : 0xff3333, side: THREE.DoubleSide })
    );
    flag.position.set(0.55, 2.0, 0);
    group.add(pole, flag);
    group.userData.flag = flag;
    this.updateRallyMarkerPos(group);
    return group;
  }

  updateRallyMarkerPos(marker) {
    const m = marker || this.rallyMarker;
    if (!m || !this.rallyPoint) return;
    m.position.set(this.rallyPoint.x, 0, this.rallyPoint.z);
  }

  setRally(wx, wz) {
    if (!this.isProducer) return;
    this.rallyPoint = new THREE.Vector3(wx, 0, wz);
    this.updateRallyMarkerPos();
  }

  setRallyVisible(visible) {
    if (this.rallyMarker) this.rallyMarker.visible = !!(visible && this.isProducer && this.rallyPoint);
  }

  createSelectionRing() {
    const radius = this.footprint.w * this.tileSize * .5 + .27;
    return ModelGeometry.selectionBrackets(radius, this.faction === 'player', true);
  }

  healthBarHeight() {
    if (this.type === 'wall') return 1.56;
    if (this.type === 'turret_laser') return 4.8;
    return this.footprint.w * 1.54;
  }

  createHealthBar() {
    const width = Math.max(2.6, this.footprint.w * this.tileSize * .65);
    return ModelGeometry.createGauge(width, .14);
  }

  updateHealthBar(gameContext) {
    const bar = this.healthBar;
    if (!bar) return;
    const ratio = this.maxHp > 0 ? Math.max(0, Math.min(1, this.hp / this.maxHp)) : 0;
    const selected = !!(this.selectionRing && this.selectionRing.visible);
    const show = this.isAlive && (selected || ratio < 0.999 || this.isBuilding);
    bar.visible = show && (this.mesh ? this.mesh.visible !== false : true);
    if (!bar.visible) return;

    ModelGeometry.updateGauge(bar, this.position, this.healthBarHeight(), gameContext?.renderer?.camera,
      this.isBuilding ? this.constructionProgress : ratio, this.isBuilding ? 0xffc35d : null);
  }

  applyConstructionFade(t) {
    if (!this.mesh) return;
    const amt = Math.max(0.12, Math.min(1, t));
    this.mesh.traverse((obj) => {
      if (!obj.material) return;
      const list = Array.isArray(obj.material) ? obj.material : [obj.material];
      list.forEach((m) => {
        if (m.userData._baseOpacity === undefined) {
          m.userData._baseOpacity = m.opacity !== undefined ? m.opacity : 1;
          m.userData._baseTransparent = !!m.transparent;
        }
        if (!m.transparent) {
          m.transparent = true;
          m.needsUpdate = true;
        }
        m.opacity = Math.max(0.12, m.userData._baseOpacity * amt);
      });
    });
  }

  restoreConstructionMaterials() {
    if (!this.mesh) return;
    this.mesh.traverse((obj) => {
      if (!obj.material) return;
      const list = Array.isArray(obj.material) ? obj.material : [obj.material];
      list.forEach((m) => {
        if (m.userData._baseOpacity === undefined) return;
        m.opacity = m.userData._baseOpacity;
        m.transparent = m.userData._baseTransparent;
        m.needsUpdate = true;
      });
    });
  }

  applyDamageTint() {
    if (!this.mesh) return;
    const ratio = this.maxHp > 0 ? this.hp / this.maxHp : 1;
    const damaged = this.isAlive && !this.isBuilding && ratio < 0.3;
    if (damaged === this._wasDamaged) return;
    this._wasDamaged = damaged;
    const heat = damaged ? 0.4 : 0;
    this.mesh.traverse((obj) => {
      if (!obj.material) return;
      const list = Array.isArray(obj.material) ? obj.material : [obj.material];
      list.forEach((m) => {
        if (m.emissive) m.emissive.setRGB(heat, heat * 0.08, 0);
      });
    });
  }

  setSelected(selected) {
    if (this.selectionRing) {
      this.selectionRing.visible = selected;
    }
    this.setRallyVisible(selected);
  }

  setTerrainGrid(terrain, blocked) {
    for (let dz = 0; dz < this.footprint.h; dz++) {
      for (let dx = 0; dx < this.footprint.w; dx++) {
        const gx = this.gridX + dx;
        const gz = this.gridZ + dz;
        if (gx >= 0 && gx < terrain.width && gz >= 0 && gz < terrain.height) {
          terrain.grid[gz * terrain.width + gx] = blocked ? 2 : 0;
        }
      }
    }
  }

  getDockPosition() {
    if (this.mesh.userData.dockPos) {
      return this.position.clone().add(this.mesh.userData.dockPos);
    }
    return this.position.clone().add(new THREE.Vector3(2.5, 0, 0));
  }

  getSpawnPosition() {
    const base = this.mesh.userData.spawnOffset
      ? this.position.clone().add(this.mesh.userData.spawnOffset)
      : this.position.clone().add(new THREE.Vector3(0, 0, 4));
    this._spawnIndex = (this._spawnIndex || 0) + 1;
    const i = this._spawnIndex;
    base.x += ((i % 3) - 1) * 1.35;
    base.z += (Math.floor((i - 1) / 3) % 3) * 1.1;
    return base;
  }

  // Enqueue unit training
  queueUnit(unitType) {
    this.productionQueue.push(unitType);
  }

  cancelQueueIndex(index) {
    if (index >= 0 && index < this.productionQueue.length) {
      const removed = this.productionQueue.splice(index, 1)[0];
      return removed;
    }
    return null;
  }

  finishConstruction(gameContext) {
    this.isBuilding = false;
    this.constructionProgress = 1;
    this.powerProduced = this.spec.powerProduced;
    this.powerConsumed = this.spec.powerConsumed;
    if (this.mesh) {
      this.mesh.scale.set(1, 1, 1);
      this.restoreConstructionMaterials();
    }
    if (this.scaffold && this.scaffold.parent) {
      this.scaffold.parent.remove(this.scaffold);
    }
    if (this.scaffold && typeof SceneResources !== 'undefined') SceneResources.disposeRoots([this.scaffold]);
    this.scaffold = null;
    if (this.type === 'command_center_advanced') {
      TechTree.upgradeCommandCenter();
    }
    if (gameContext && gameContext.entityManager) {
      gameContext.entityManager.grantRefineryHarvester(this);
    }
    if (this.faction === 'player' && gameContext && gameContext.soundFX) {
      gameContext.soundFX.speak('Construction complete');
    }
    if (this.faction === 'player' && typeof window !== 'undefined' && window.hud) {
      window.hud.refreshBuildCards();
    }
  }

  animateStructure(delta, isPowered) {
    const ud = this.mesh.userData;
    this.animationTime = (this.animationTime || this.id * 1.15) + delta;
    const t = this.animationTime;
    if (ud.beacon) {
      const pulse = Math.pow(Math.max(0,Math.cos(t * 4)),6);
      ud.beacon.scale.setScalar(.71+.57*pulse);
      ud.beacon.material.color.setRGB(.51+.49*pulse,.058+.204*pulse,.013+.133*pulse);
    }
    if (ud.rotatingPart && (isPowered || ud.beacon)) {
      ud.rotatingPart.rotation.y += (ud.beacon ? .57 : 1.19) * delta;
      if (ud.bowl) ud.bowl.rotation.x = .61 + .184*Math.sin(t*.92);
    }
    if (ud.fans) {
      const speed = (this.currentProduction ? 11 : 4.3) * (isPowered || ud.coils ? 1 : .27);
      for (let i=0; i<ud.fans.length; i++) ud.fans[i].rotation.y += (i%2 ? -1.09 : 1)*speed*delta;
    }
    if (ud.charge) {
      const k = isPowered ? .85+.15*Math.sin(t*3) : .14;
      ud.charge.material.color.setRGB(k*.46,k,k*.79);
    }
    if (ud.coils) {
      const k = .83+.17*Math.sin(t*3);
      for (const coil of ud.coils) coil.material.color.setRGB(.38*k,k,.88*k);
    }
    if (ud.conveyor) {
      // Ore crests the end roller and disappears into the covered intake.
      const rate = isPowered ? .51 : .2;
      ud.feed = ((ud.feed || 0)+delta*rate)%1;
      const pieces = ud.conveyor;
      for(let i=0; i<pieces.length; i++) {
        const phase = (i/pieces.length+ud.feed)%1;
        const chunk = pieces[i];
        chunk.position.x = -phase*2.867;
        chunk.rotation.z = phase*1.56;
        chunk.position.y = .382+.036*Math.sin(i+37*phase);
        chunk.scale.setScalar(Math.min(1,phase*12,(1-phase)*9));
      }
    }
    if (ud.plume && this.mesh.visible) {
      for (let i = 0; i < ud.plume.length; i++) {
        const p = ud.plume[i];
        const source = ud.stacks ? ud.stacks[i%2] : ud.coils[i%2].position;
        const age = (t * .51 + i / ud.plume.length) % 1;
        p.visible = true;
        p.position.set(source.x + age * (1.6 + .37*Math.sin(t+i)),
          source.y + (ud.stacks ? .05 : .58) + age * 3.87,source.z-.82*age);
        p.scale.setScalar((ud.stacks ? 1.18 : 1.68) + age*2.27);
        p.material.opacity = (ud.stacks ? .49 : .31) * Math.sin(age * Math.PI);
      }
    }
    if (ud.flag && this.mesh.visible) {
      const g = ud.flag.geometry;
      const pos = g.attributes.position;
      const gust = .096 + .067*Math.sin(t*2.69);
      for (let i = 0; i < pos.count; i++) {
        const x = ud.cloth[3*i], y = ud.cloth[3*i+1], phase = 5*x - 6*t + .72*y;
        pos.setXYZ(i, x*(.93+.036*Math.sin(phase)),
          y-.087*x*x+.057*x*Math.cos(phase), x*(gust*Math.sin(phase)+.039*Math.sin(phase*2.4)));
      }
      pos.needsUpdate = true;
      g.computeVertexNormals();
    }
    if (ud.doors) {
      // Two rigid leaves slide behind the jambs as the unit nears completion.
      const busy = !!this.currentProduction;
      const open = busy && this.productionProgress > .81;
      ud.opening = (ud.opening || 0) + ((open?1:0)-(ud.opening || 0))*(1-Math.exp(-6*delta));
      const offset = ud.crane ? 1.046 + 1.732*ud.opening : .468 + .823*ud.opening;
      ud.doors[0].position.x = -offset;
      ud.doors[1].position.x = offset;
      if (ud.crane) {
        const target = busy ? 1.59*Math.sin(this.productionProgress*4*Math.PI) : -.78;
        ud.crane.position.x += (target-ud.crane.position.x)*(1-Math.exp(-4*delta));
        const pulse = busy ? .83+.17*Math.cos(19*t) : .27;
        ud.workLamp.material.color.setRGB(pulse,.61*pulse,.19*pulse);
      }
    }
    if (ud.crystal) {
      ud.crystal.rotation.y += delta;
      ud.crystal.material.emissiveIntensity = isPowered ? .85 + .2 * Math.sin(5*t) : .08;
    }
  }

  update(delta, gameContext) {
    if (!this.isAlive) return;

    if (this.isBuilding) {
      const buildTime = Math.max(0.25, this.spec.buildTime || 1);
      this.constructionProgress = Math.min(1, this.constructionProgress + delta / buildTime);
      this.applyConstructionFade(0.18 + 0.82 * this.constructionProgress);
      if (this.scaffold) {
        const beacon = this.scaffold.userData.beacon;
        if (beacon && beacon.material) {
          beacon.material.transparent = true;
          beacon.material.opacity = 0.45 + 0.55 * Math.abs(Math.sin(this.constructionProgress * 12));
        }
      }
      this.updateHealthBar(gameContext);
      if (this.constructionProgress >= 1) {
        this.finishConstruction(gameContext);
      }
      return;
    }

    // Check power availability
    const isPowered = gameContext.economy ? gameContext.economy.isBasePowered(this.faction) : true;

    this.animateStructure(delta, isPowered);

    // Repairing
    if (this.isRepairing && this.hp < this.maxHp) {
      const repairCost = 15 * delta;
      if (gameContext.economy && gameContext.economy.spendCredits(this.faction, repairCost)) {
        this.hp = Math.min(this.maxHp, this.hp + 40 * delta);
        if (this.hp >= this.maxHp) {
          this.isRepairing = false;
        }
      } else {
        this.isRepairing = false;
      }
    }

    // Defensive Turret Combat (Disabled when low power!)
    if (this.isTurret) {
      if (isPowered) {
        this.updateTurretCombat(delta, gameContext);
      }
    }

    // Unit Production Queue
    this.updateProduction(delta, gameContext, isPowered);
    this.applyDamageTint();
    this.updateHealthBar(gameContext);
  }

  updateTurretCombat(delta, gameContext) {
    if (this.cooldownTimer > 0) {
      this.cooldownTimer -= delta;
    }

    const { entityManager, projectileManager, soundFX } = gameContext;

    if (!this.targetEntity || !this.targetEntity.isAlive || (this.targetEntity.isAir && !this.canTargetAir)) {
      this.targetEntity = entityManager.findClosestEnemy(this.position, this.attackRange, this.faction, {
        canTargetAir: this.canTargetAir,
        preferAir: this.preferAir
      });
    }

    if (!this.targetEntity) return;

    const dist = this.position.distanceTo(this.targetEntity.position);
    if (dist > this.attackRange) {
      this.targetEntity = null;
      return;
    }

    // Rotate turret towards target
    const dir = this.targetEntity.position.clone().sub(this.position);
    const angle = Math.atan2(dir.x, dir.z);
    if (this.mesh.userData.turret) {
      this.mesh.userData.turret.rotation.y = angle;
    }

    // Fire!
    if (this.cooldownTimer <= 0) {
      const muzzleWorld = new THREE.Vector3();
      if (this.mesh.userData.muzzlePos) {
        this.mesh.userData.muzzlePos.getWorldPosition(muzzleWorld);
      } else {
        muzzleWorld.copy(this.position).add(new THREE.Vector3(0, 1.8, 0));
      }

      const targetPos = this.targetEntity.position.clone().add(new THREE.Vector3(0, 1.0, 0));

      if (this.type === 'turret_gun') {
        projectileManager.spawnBullet(muzzleWorld, targetPos, this.targetEntity, this.damage, this);
        if (soundFX && this.isAudibleToPlayer(gameContext)) soundFX.playMachineGun();
      } else if (this.type === 'turret_rocket') {
        projectileManager.spawnRocket(muzzleWorld, targetPos, this.targetEntity, this.damage, this, this.splashRadius);
        if (soundFX && this.isAudibleToPlayer(gameContext)) soundFX.playRocketLaunch();
      } else if (this.type === 'turret_laser') {
        projectileManager.spawnLaserBeam(
          muzzleWorld,
          targetPos,
          this.targetEntity,
          this.damage,
          this,
          this.faction === 'player' ? 0x00e5ff : 0xff1744
        );
        if (soundFX && this.isAudibleToPlayer(gameContext)) soundFX.playLaserSound();
      }

      this.cooldownTimer = this.attackCooldown;
    }
  }

  updateProduction(delta, gameContext, isPowered) {
    if (this.productionQueue.length === 0 && !this.currentProduction) return;

    if (!this.currentProduction && this.productionQueue.length > 0) {
      this.currentProduction = this.productionQueue.shift();
      this.productionProgress = 0;
    }

    if (this.currentProduction) {
      const spec = UNIT_SPECS[this.currentProduction];
      if (!spec) {
        this.currentProduction = null;
        return;
      }

      // Low power slows (does not instantly cancel) construction
      const prodSpeed = gameContext.economy
        ? gameContext.economy.getProductionSpeed(this.faction)
        : (isPowered ? 1.0 : 0.35);
      const baseBuildTime = Math.max(3, spec.cost / 90); // ~1s per 90 credits
      this.productionProgress += (delta * prodSpeed) / baseBuildTime;

      if (this.productionProgress >= 1.0) {
        // Spawn finished unit
        const spawnPos = this.getSpawnPosition();
        const newUnit = gameContext.entityManager.spawnUnit(
          this.currentProduction,
          this.faction,
          spawnPos.x,
          spawnPos.z
        );

        if (newUnit && this.rallyPoint) {
          this.sendUnitToRally(newUnit, gameContext);
        }

        if (this.faction === 'player' && gameContext.soundFX) {
          gameContext.soundFX.speak('Unit ready');
        }

        this.currentProduction = null;
        if (this.faction === 'player' && !newUnit.isVehicle && !newUnit.isAir && gameContext.entityManager.field) {
          gameContext.entityManager.field.stats.trained++;
        }
        this.productionProgress = 0;
      }
    }
  }

  sendUnitToRally(unit, gameContext) {
    this._rallySlot = (this._rallySlot || 0) + 1;
    const spacing = unit && unit.isVehicle ? 3.0 : 2.2;
    const slot = this._rallySlot - 1;
    const cols = 3;
    const rx = this.rallyPoint.x + ((slot % cols) - 1) * spacing;
    const rz = this.rallyPoint.z + Math.floor(slot / cols) * spacing;
    if (unit.type === 'harvester') {
      const ore = gameContext.terrain && gameContext.terrain.getClosestOreDeposit
        ? gameContext.terrain.getClosestOreDeposit(rx, rz)
        : null;
      if (ore && Math.hypot(ore.x - rx, ore.z - rz) <= (ore.radius || 4) + 2) {
        unit.harvestOre(ore, gameContext.pathfinding);
      } else {
        unit.order = 'harvest';
        unit.setPathTo(rx, rz, gameContext.pathfinding);
      }
      return;
    }
    if (typeof unit.attackMoveTo === 'function') {
      unit.attackMoveTo(rx, rz, gameContext.pathfinding);
    } else {
      unit.moveTo(rx, rz, gameContext.pathfinding);
    }
  }

  takeDamage(amount, attacker) {
    if (!this.isAlive) return;
    this.hp = Math.max(0, this.hp - amount);

    if (this.hp <= 0) {
      this.die(attacker);
    }
    if (this.faction === 'player' && typeof window !== 'undefined' && window.gameContext && window.gameContext.entityManager) {
      window.gameContext.entityManager.notePlayerAlert(this.position.x, this.position.z);
    }
  }

  die(attacker) {
    this.isAlive = false;
    if (this.selectionRing) {
      this.selectionRing.visible = false;
    }
    if (this.healthBar) this.healthBar.visible = false;
    if (this.scaffold && this.scaffold.parent) this.scaffold.parent.remove(this.scaffold);
    if (this.scaffold && typeof SceneResources !== 'undefined') SceneResources.disposeRoots([this.scaffold]);
    if (this.rallyMarker && this.rallyMarker.parent) this.rallyMarker.parent.remove(this.rallyMarker);
    if (this.rallyMarker && typeof SceneResources !== 'undefined') SceneResources.disposeRoots([this.rallyMarker]);
  }

  storeOre(amount) {
    if (this.spec && typeof this.spec.capacity === 'number') {
      const newAmount = Math.min(this.spec.capacity, (this.currentOre || 0) + amount);
      this.currentOre = newAmount;
    }
  }

  isAudibleToPlayer(gameContext) {
    if (!gameContext.fogOfWar) return true;
    return gameContext.fogOfWar.isVisible(this.position.x, this.position.z);
  }
}
