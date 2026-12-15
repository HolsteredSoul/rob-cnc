// Outposts belong to the map. They never count as base structures or tech.
const FIELD_SITES = [
  { type: 'depot', name: 'Depot', perk: '+$12/s' },
  { type: 'workshop', name: 'Workshop', perk: 'Repairs 4%/s' },
  { type: 'relay', name: 'Relay', perk: '+80 MW' }
];

class FieldOperations {
  constructor(ctx, mission, seed) {
    this.ctx = ctx;
    this.time = 0;
    this.points = 30;
    this.capacity = 100;
    this.strikeCooldown = 0;
    this.scan = null;
    this.drop = null;
    this.stats = { ore: 0, captures: 0, trained: 0, support: 0, losses: 0, destroyed: 0 };
    this.radius = 8;
    const rng = Terrain.randomStream(seed + 37 * mission.id);
    // Keep the authored clearings on the first run. Shuffles also change which
    // benefit is on each approach, without moving either starting economy.
    const types = FIELD_SITES.slice();
    if (seed) {
      for (let i = types.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [types[i], types[j]] = [types[j], types[i]];
      }
    }
    const offset = () => seed ? Math.round(rng() * 12 - 6) : 0;
    this.sites = mission.outposts.map(([x, z], i) => ({
      ...types[i], x: x + offset(), z: z + offset(), letter: 'ABC'[i],
      owner: null, capturing: null, progress: 0, contested: false
    }));
    this.scene = ctx.renderer.scene;
    this.roots = new THREE.Group();
    this.scene.add(this.roots);
    for (const site of this.sites) this.createBeacon(site);
  }

  dispose() {
    SceneResources.removeAndDispose(this.scene, [this.roots]);
  }

  color(faction) {
    if (!faction) return 0xffc35d;
    return (this.ctx.playerTeam !== 'red') === (faction === 'player') ? 0x51d9ff : 0xff604c;
  }

  createBeacon(site) {
    const group = new THREE.Group();
    group.position.set(site.x, 0, site.z);
    this.roots.add(group);
    const lamp = new THREE.MeshBasicMaterial({ color: this.color(null) });
    const steel = new THREE.MeshLambertMaterial({ color: 0x303c42 });
    const body = new THREE.MeshLambertMaterial({ color: 0xa7a394 });
    const add = (geometry, material) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = material !== lamp;
      group.add(mesh);
      return mesh;
    };
    const r = this.radius;
    add(new THREE.RingGeometry(r - .16, r, 64).rotateX(-Math.PI / 2).translate(0, .26, 0), lamp);
    const marks = [];
    for (let i = 0; i < 24; i++) {
      marks.push(new THREE.BoxGeometry(.13, .06, i % 3 ? .32 : .8)
        .translate(0, .28, r - .65).rotateY(i * Math.PI / 12));
    }
    // The drive-through center stays clear. Put all equipment at the north edge.
    add(ModelGeometry.merge(marks), lamp);
    add(ModelGeometry.boxes([[4.6,.35,2.7,0,.24,-6],[.25,4,.25,-1.7,2.2,-6.6]]), steel);
    add(ModelGeometry.boxes([[.38,.55,.38,-1.7,4.35,-6.6],[3.6,.16,.15,0,.47,-4.8]]), lamp);
    if (site.type === 'relay') {
      add(new THREE.CylinderGeometry(.28, .85, 2.9, 6).translate(.3, 1.85, -6), body);
      site.dish = BuildingModels.createDish(1.55, .6);
      site.dish.position.set(.3, 3.4, -6);
      group.add(site.dish);
    } else if (site.type === 'workshop') {
      add(ModelGeometry.boxes([[.6,2,.8,-1.3,1.3,-6],[.6,2,.8,1.3,1.3,-6],[3.8,.5,2,0,2.5,-6]]), body);
      add(ModelGeometry.boxes([[1.5,.1,.4,0,2.8,-6],[.4,.1,1.5,0,2.8,-6]]), lamp);
    } else {
      add(ModelGeometry.boxes([[1.55,1.35,1.8,-.78,1.06,-6],[1.5,1.25,1.8,1,1,-6],[1.4,1,1.5,.85,2.15,-6]]), body);
      add(ModelGeometry.boxes([[.28,1.4,1.84,-.78,1.07,-6],[.25,2.28,1.84,.9,1.55,-6]]), steel);
    }
    site.lamp = lamp;
  }

  update(delta) {
    this.time += delta;
    const power = this.ctx.economy;
    const banks = power.isBasePowered('player')
      ? Math.min(2, power.batteryStorage.player / BUILDING_SPECS.energy_storage.batteryCap) : 0;
    this.capacity = 100 + banks * 25;
    let rate = .4 + banks * .2;
    this.strikeCooldown = Math.max(0, this.strikeCooldown - delta);
    for (const site of this.sites) {
      this.updateSite(site, delta);
      if (site.dish) site.dish.rotation.y += delta;
      if (site.owner === 'player' && !site.contested) rate += .6;
    }
    this.points = Math.min(this.capacity, this.points + delta * rate);
    this.rate = rate;
    if (this.scan) {
      this.scan.remaining -= delta;
      this.scan.ring.scale.setScalar(1 + 33 * ((14 - this.scan.remaining) % 2) / 2);
      if (this.scan.remaining <= 0) {
        SceneResources.removeAndDispose(this.scene, [this.scan.ring]);
        this.scan = null;
      }
    }
    if (this.drop) this.updateDrop(delta);
  }

  updateSite(site, delta) {
    const { entityManager, economy } = this.ctx;
    let player = 0, enemy = 0;
    for (const u of entityManager.units) {
      if (!u.isAlive || u.isAir || u.type === 'harvester') continue;
      if (Math.hypot(u.position.x - site.x, u.position.z - site.z) > this.radius) continue;
      const weight = u.type === 'engineer' ? 2 : 1;
      if (u.faction === 'player') player += weight;
      else enemy += weight;
    }
    site.contested = !!(player && enemy);
    if (site.contested) return;

    const side = player ? 'player' : enemy ? 'enemy' : null;
    if (side && side !== site.owner) {
      if (site.capturing !== side) site.progress = 0;
      site.capturing = side;
      site.progress += delta * Math.min(2, 1 + .5 * (player + enemy - 1)) / 8;
      if (site.progress >= 1 - 1e-8) {
        const previous = site.owner;
        site.owner = previous ? null : side;
        site.lamp.color.setHex(this.color(site.owner));
        site.capturing = null;
        site.progress = 0;
        if (site.owner === 'player') {
          this.stats.captures++;
          this.ctx.hud?.postRadioMessage(site.name + ' secured • ' + site.perk, 'success');
          this.ctx.soundFX?.playCaptureSound(site.name + ' secured');
        } else if (previous === 'player') {
          this.ctx.hud?.postRadioMessage(site.name + ' lost', 'alert');
        } else if (site.owner) {
          this.ctx.hud?.postRadioMessage('Enemy secured the ' + site.name, 'alert');
        }
      }
    } else {
      site.progress = Math.max(0, site.progress - delta / 6);
      if (!site.progress) site.capturing = null;
    }

    if (!site.owner) return;
    if (site.type === 'depot') economy.addCredits(site.owner, 12 * delta);
    if (site.type === 'workshop') {
      for (const u of entityManager.units) {
        if (!u.isAlive || u.isAir || u.faction !== site.owner || u.hp >= u.maxHp) continue;
        if (Math.hypot(u.position.x - site.x, u.position.z - site.z) <= this.radius) {
          u.hp = Math.min(u.maxHp, u.hp + u.maxHp * .04 * delta);
        }
      }
    }
  }

  bonusPower(side) {
    return this.sites.some(s => s.type === 'relay' && s.owner === side && !s.contested) ? 80 : 0;
  }

  reveal(fog) {
    for (const site of this.sites) {
      if (site.owner === 'player' && !site.contested) fog.revealCircle(site.x, site.z, 23);
    }
    if (this.scan) fog.revealCircle(this.scan.x, this.scan.z, 34);
  }

  landingZone() {
    const { renderer, entityManager } = this.ctx;
    const zones = this.sites.filter(s => s.owner === 'player' && !s.contested && !s.capturing);
    const hq = entityManager.getPlayerBuildings().find(b => b.type === 'command_center' && !b.isBuilding);
    if (hq) zones.push({ x: hq.position.x, z: hq.position.z + 8, name: 'HQ' });
    const distance = p => Math.hypot(p.x - renderer.targetPos.x, p.z - renderer.targetPos.z);
    return zones.sort((a,b) => distance(a) - distance(b))[0];
  }

  useSupport(type) {
    const { renderer, paused, missionActive, hud } = this.ctx;
    if (paused || !missionActive) return false;
    if (type === 'scan' && this.points >= 30 && !this.scan) {
      const { x, z } = renderer.targetPos;
      this.points -= 30;
      const ring = new THREE.Mesh(new THREE.RingGeometry(.98,1,80).rotateX(-Math.PI/2),
        new THREE.MeshBasicMaterial({ color: 0x7cebd1, transparent: true, opacity: .56, depthWrite: false }));
      ring.position.set(x, .32, z);
      this.roots.add(ring);
      this.scan = { x, z, ring, remaining: 14 };
      hud?.postRadioMessage('Recon scan active for 14 seconds');
    } else if (type === 'drop' && this.points >= 75 && !this.drop) {
      const zone = this.landingZone();
      if (!zone) return false;
      this.points -= 75;
      const mesh = this.createParachute();
      mesh.position.set(zone.x, 16, zone.z);
      this.roots.add(mesh);
      this.drop = { zone, mesh, remaining: 4 };
      renderer.panTo(zone.x, zone.z);
      hud?.postRadioMessage('Reinforcements inbound • ' + zone.name);
    } else return false;
    this.stats.support++;
    this.ctx.soundFX?.playOrder();
    return true;
  }

  createParachute() {
    const root = new THREE.Group();
    const fabric = new THREE.MeshLambertMaterial({ color: this.ctx.playerTeam === 'red' ? 0xb52d18 : 0x1573bc, side: THREE.DoubleSide });
    const stripe = new THREE.MeshLambertMaterial({ color: 0xd9ceaa, side: THREE.DoubleSide });
    const panels = [[], []];
    for (let i = 0; i < 12; i++) {
      panels[i%2].push(new THREE.SphereGeometry(2.8, 4, 6, i*Math.PI/6, Math.PI/6, 0, Math.PI/2)
        .scale(1,.72,1).translate(0,4,0));
    }
    root.add(new THREE.Mesh(ModelGeometry.merge(panels[0]), fabric), new THREE.Mesh(ModelGeometry.merge(panels[1]), stripe));
    root.add(new THREE.Mesh(ModelGeometry.boxes([[.28,1.34,1.52,0,.66,0],[1.52,1.34,.28,0,.66,0]]), stripe));
    const pieces = [new THREE.BoxGeometry(1.5,1.3,1.5).translate(0,.65,0)];
    for (let i = 0; i < 8; i++) {
      pieces.push(new THREE.CylinderGeometry(.036,.036,4,4).rotateZ(-.63)
        .translate(1.62,2.45,0).rotateY(i*Math.PI/4));
    }
    root.add(new THREE.Mesh(ModelGeometry.merge(pieces), new THREE.MeshLambertMaterial({ color: 0x423f31 })));
    return root;
  }

  updateDrop(delta) {
    const { zone, mesh } = this.drop;
    const { entityManager, pathfinding } = this.ctx;
    this.drop.remaining -= delta;
    const t = Math.max(0, this.drop.remaining);
    mesh.position.y = t * 4;
    mesh.position.x = zone.x + Math.sin(t * 2) * t * .5;
    mesh.rotation.z = Math.sin(t * 2) * t * .04;
    if (t > 0) return;
    SceneResources.removeAndDispose(this.scene, [mesh]);
    this.drop = null;
    if (this.landingZoneInvalid(zone)) {
      this.points = Math.min(this.capacity, this.points + 75);
      this.ctx.hud?.postRadioMessage('Landing zone lost • airlift refunded', 'alert');
      return;
    }
    ['machine_gunner', 'rocket_launcher'].forEach((type, i) => {
      const p = entityManager.resolveWalkableSlot(zone.x + (i ? 2 : -2), zone.z, pathfinding, zone.x, zone.z);
      entityManager.spawnUnit(type, 'player', p.x, p.z);
    });
    this.ctx.inputManager?.spawnGroundPip(zone.x, zone.z, 0x84ffad, 1);
  }

  landingZoneInvalid(zone) {
    return zone.type ? zone.owner !== 'player' || zone.contested || !!zone.capturing
      : !this.ctx.entityManager.getPlayerBuildings().some(b => b.type === 'command_center');
  }
}
