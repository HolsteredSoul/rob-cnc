// Outposts belong to the map. They never count as base structures or tech.
const FIELD_SITES = [
  { type: 'depot', name: 'Depot', perk: '+$12/s' },
  { type: 'workshop', name: 'Workshop', perk: 'Repairs 4%/s' },
  { type: 'relay', name: 'Relay', perk: '+80 MW' }
];
const SUPPORT_COST = { scan: 30, drones: 45, drop: 75 };

class FieldOperations {
  constructor(ctx, mission, seed) {
    this.ctx = ctx;
    this.time = 0;
    this.points = 30;
    this.capacity = 100;
    this.strikeCooldown = 0;
    this.scan = null;
    this.drop = null;
    this.drones = null;
    this.stats = { ore: 0, captures: 0, trained: 0, support: 0, losses: 0, destroyed: 0 };
    this.radius = 8;
    this.sites = FieldOperations.layout(mission, seed);
    this.scene = ctx.renderer.scene;
    this.roots = new THREE.Group();
    this.scene.add(this.roots);
    for (const site of this.sites) this.createBeacon(site);
  }

  static layout(mission, seed = 0) {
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
    return mission.outposts.map(([x, z], i) => ({
      ...types[i], x: x + offset(), z: z + offset(), letter: 'ABC'[i],
      owner: null, capturing: null, progress: 0, contested: false
    }));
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
    // Reveal a continuous arc as control changes hands. The geometry is
    // allocated once and its draw range follows the actual capture timer.
    site.arc = add(new THREE.RingGeometry(r - .47, r, 96, 1, Math.PI / 2)
      .rotateX(-Math.PI / 2).translate(0, .3, 0),
      new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
    site.arc.castShadow = site.arc.visible = false;
    const marks = [];
    for (let i = 0; i < 24; i++) {
      marks.push(new THREE.BoxGeometry(.13, .06, i % 3 ? .32 : .8)
        .translate(0, .28, r - .65).rotateY(i * Math.PI / 12));
    }
    // The drive-through center stays clear. Put all equipment at the north edge.
    add(ModelGeometry.merge(marks), lamp);
    add(ModelGeometry.boxes([[4.6,.35,2.7,0,.24,-6],[.25,4,.25,-1.7,2.2,-6.6]]), steel);
    add(ModelGeometry.boxes([[.38,.55,.38,-1.7,4.35,-6.6],[3.6,.16,.15,0,.47,-4.8]]), lamp);
    const braces = [], lights = [], panels = [];
    for (const side of [-1,1]) {
      const x = side * 2.16;
      braces.push([.24,.36,2.54,x,.53,-6], [.18,.85,.18,x,.8,-4.85]);
      lights.push([.22,.18,.22,x,1.26,-4.85]);
      for (let k=0; k<3; k++) panels.push([.18,.13,.27,x,.73,-5.4 - .56*k]);
    }
    if (site.type === 'relay') {
      add(new THREE.CylinderGeometry(.28, .85, 2.9, 6).translate(.3, 1.85, -6), body);
      for (let k=0; k<3; k++) {
        add(new THREE.CylinderGeometry(.86-k*.14,.88-k*.14,.14,8).translate(.3,.76+k*.7,-6), steel);
      }
      lights.push([.52,.14,.16,.3,1.12,-5.24]);
      site.dish = BuildingModels.createDish(1.55, .6);
      site.dish.position.set(.3, 3.4, -6);
      group.add(site.dish);
    } else if (site.type === 'workshop') {
      add(ModelGeometry.boxes([[.6,2,.8,-1.3,1.3,-6],[.6,2,.8,1.3,1.3,-6],[3.8,.5,2,0,2.5,-6]]), body);
      add(ModelGeometry.boxes([[1.5,.1,.4,0,2.8,-6],[.4,.1,1.5,0,2.8,-6]]), lamp);
      for (const s of [-1,1]) {
        braces.push([.9,.55,1.32,1.3*s,.65,-6],[.6,.08,1.78,1.33*s,2.78,-6]);
        panels.push([.16,.35,.8,1.65*s,1.86,-6]);
      }
      lights.push([1.8,.1,.16,0,2.25,-5.12]);
    } else {
      // Braced cargo pods on a loading dock.
      for (const [x,y] of [[-.84,1.06],[.84,1.06],[.84,2.39]]) {
        add(ModelGeometry.taperedBox(1.54,1.23,1.8,.07).translate(x,y,-6), body);
        for (const s of [-1,1]) {
          braces.push([.12,1.36,1.87,x+.55*s,y,-6],[1.57,.12,1.89,x,y+.61*s,-6]);
          panels.push([.18,.08,1.68,x+.32*s,y+.64,-6]);
        }
        lights.push([.58,.18,.12,x,y,-5.1]);
      }
    }
    add(ModelGeometry.boxes(braces), steel);
    add(ModelGeometry.boxes(panels), new THREE.MeshLambertMaterial({ color:0xd48633 }));
    add(ModelGeometry.boxes(lights), lamp);
    ModelGeometry.finish(group, 2.4);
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
      site.arc.visible = site.contested || site.progress > 0;
      if (site.arc.visible) {
        const segments = site.contested ? 96 : Math.ceil(96 * site.progress);
        site.arc.geometry.setDrawRange(0, segments * 6);
        site.arc.material.color.setHex(site.contested ? 0xff854e : this.color(site.capturing));
        site.arc.material.opacity = site.contested ? .64 + .34 * Math.sin(this.time * 6) : .95;
      }
      if (site.dish) site.dish.rotation.y += delta;
      if (site.owner === 'player' && !site.contested) rate += .6;
    }
    this.points = Math.min(this.capacity, this.points + delta * rate);
    this.rate = rate;
    if (this.scan) {
      this.scan.remaining -= delta;
      this.scan.sweep.rotation.y -= Math.PI * delta;
      this.scan.ring.scale.setScalar(1 + 33 * ((14 - this.scan.remaining) % 2) / 2);
      if (this.scan.remaining <= 0) {
        SceneResources.removeAndDispose(this.scene, [this.scan.ring, this.scan.sweep]);
        this.scan = null;
      }
    }
    if (this.drop) this.updateDrop(delta);
    if (this.drones) this.updateDrones(delta);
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

  supportCost(type) {
    return SUPPORT_COST[type];
  }

  canUseSupport(type) {
    const { paused, missionActive, entityManager } = this.ctx;
    const cost = this.supportCost(type);
    if (paused || !missionActive || !Number.isFinite(cost) || this.points < cost || this[type]) return false;
    if (type === 'drop') return !!this.landingZone();
    if (type === 'drones') return entityManager.units.some(u => u.isAlive && u.faction === 'player' && !u.isAir);
    return true;
  }

  useSupport(type) {
    if (!this.canUseSupport(type)) return false;
    const { renderer, hud, entityManager } = this.ctx;
    if (type === 'scan') {
      const { x, z } = renderer.targetPos;
      const ring = new THREE.Mesh(new THREE.RingGeometry(.98,1,80).rotateX(-Math.PI/2),
        new THREE.MeshBasicMaterial({ color: 0x7cebd1, transparent: true, opacity: .56, depthWrite: false }));
      const sweep = new THREE.Mesh(new THREE.CircleGeometry(34, 16, 0, .64).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0x7cebd1, transparent: true, opacity: .13, depthWrite: false }));
      sweep.add(new THREE.Mesh(new THREE.BoxGeometry(34, .01, .16).translate(17, .01, 0),
        new THREE.MeshBasicMaterial({ color: 0x7cebd1, transparent: true, opacity: .82, depthWrite: false })));
      ring.position.set(x, .32, z);
      sweep.position.copy(ring.position);
      this.roots.add(ring, sweep);
      this.scan = { x, z, ring, sweep, remaining: 14 };
      hud?.postRadioMessage('Recon scan active for 14 seconds');
    } else if (type === 'drop') {
      const zone = this.landingZone();
      const mesh = this.createParachute();
      mesh.position.set(zone.x, 16, zone.z);
      this.roots.add(mesh);
      this.drop = { zone, mesh, remaining: 4 };
      renderer.panTo(zone.x, zone.z);
      hud?.postRadioMessage('Reinforcements inbound • ' + zone.name);
    } else if (type === 'drones') {
      // Snapshot the squad. The player can issue orders to other groups while
      // the drones keep covering this one. No selection enables army-wide triage.
      const eligible = u => u.isAlive && !u.isAir && u.faction === 'player';
      const selected = entityManager.selectedUnits.filter(eligible);
      const squad = selected.length ? selected : entityManager.units.filter(eligible);
      this.drones = this.createDrones(squad);
      this.assignDrones();
      this.updateDrones(0);
      hud?.postRadioMessage('Med drones • ' + (selected.length ? 'squad' : 'army') + ' cover for 10s', 'success');
    }
    this.points -= this.supportCost(type);
    this.stats.support++;
    this.ctx.soundFX?.playOrder();
    return true;
  }

  createDrones(squad) {
    // One set of shared assets per call. Nothing enters the unit registry,
    // blocks a tile, contributes sight or affects the victory conditions.
    const root = new THREE.Group();
    this.roots.add(root);
    const pod = new THREE.Group();
    const hull = new THREE.Mesh(ModelGeometry.taperedBox(1.05, .55, 1.58, .15),
      new THREE.MeshLambertMaterial({ color: 0xeff4e7 }));
    hull.castShadow = true;
    const fans = [-1, 1].map(x => new THREE.TorusGeometry(.5, .105, 5, 16)
      .rotateX(-Math.PI / 2).translate(x, 0, 0));
    fans.push(ModelGeometry.boxes([[1.35,.22,.52,0,0,0],[.79,.32,.24,0,0,.76],[.7,.22,1.04,0,-.29,0]]));
    const frame = new THREE.Mesh(ModelGeometry.merge(fans), new THREE.MeshLambertMaterial({ color: 0x23353c }));
    const lights = new THREE.Mesh(ModelGeometry.boxes([
      [.23,.08,.98,0,.3,0],[.68,.08,.24,0,.3,0],[.54,.14,.08,0,0,.88],
      [.14,.07,.56,-1.51,.06,0],[.14,.07,.56,1.51,.06,0]
    ]), new THREE.MeshBasicMaterial({ color: 0x20ffbc }));
    const rotor = new THREE.Mesh(ModelGeometry.boxes([[.83,.02,.15,0,0,0],[.15,.02,.83,0,0,0]]),
      new THREE.MeshBasicMaterial({ color: 0xbce7e0 }));
    rotor.position.x = -1;
    const twin = rotor.clone();
    twin.position.x = 1;
    pod.add(hull, frame, lights, rotor, twin);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.1, .76, 1, 12).translate(0, -.5, 0),
      new THREE.MeshBasicMaterial({ color: 0x54ffba, transparent: true, opacity: .25,
        blending: THREE.AdditiveBlending, depthWrite: false }));
    const pulse = new THREE.Mesh(new THREE.RingGeometry(.88, 1, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x72ffc8, transparent: true, opacity: .85, depthWrite: false }));
    const flight = [];
    for (let i = 0; i < Math.min(3, squad.length); i++) {
      const craft = pod.clone(), beam = shaft.clone(), ring = pulse.clone();
      root.add(craft, beam, ring);
      flight.push({ craft, beam, ring, target: null, arrival: 0 });
    }
    return { root, squad, flight, remaining: 10, pulses: 0 };
  }

  assignDrones() {
    const { squad, flight, remaining } = this.drones;
    const priority = squad.filter(u => u.isAlive && u.faction === 'player')
      .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp).slice(0, flight.length);
    // Keep escorts with their patient even when the priority order changes.
    for (const drone of flight) {
      const index = priority.indexOf(drone.target);
      if (index >= 0) priority.splice(index, 1);
      else drone.target = null;
    }
    for (const drone of flight) {
      if (!drone.target) {
        drone.target = priority.shift();
        drone.arrival = remaining;
      }
    }
  }

  updateDrones(delta) {
    const service = this.drones;
    service.remaining -= delta;
    const t = 10 - service.remaining;
    // Discrete one-second pulses keep triage and healing frame-rate independent.
    while (service.pulses < 10 && t + 1e-8 >= service.pulses + 1) {
      this.assignDrones();
      for (const { target } of service.flight) {
        if (target) target.hp = Math.min(target.maxHp, target.hp + target.maxHp * .06);
      }
      service.pulses++;
    }
    if (service.pulses === 10) {
      SceneResources.removeAndDispose(this.scene, [service.root]);
      this.drones = null;
      return;
    }

    service.flight.forEach(({ target, craft, beam, ring, arrival }, i) => {
      craft.visible = beam.visible = ring.visible = !!target?.isAlive;
      if (!craft.visible) return;
      const { x, z } = target.position;
      const angle = t * 1.45 + 2.1 * i;
      const transit = Math.max(0, 1 - (arrival - service.remaining) * 2, 1 - service.remaining * 2) ** 2;
      const y = (target.isVehicle ? 5 : 4) + Math.sin(angle * 2) * .25 + transit * 8;
      craft.position.set(x, y, z);
      craft.rotation.set(.11 * Math.sin(angle), angle, .08 * Math.cos(angle) + transit * .5);
      craft.children[3].rotation.y = t * 38;
      craft.children[4].rotation.y = -t * 38;
      beam.position.copy(craft.position);
      beam.scale.y = y;
      beam.material.opacity = .14 + .18 * (1 - t % 1);
      ring.position.set(x, .31, z);
      ring.scale.setScalar((target.isVehicle ? 1.7 : .95) * (.8 + .7 * (t % 1)));
      ring.material.opacity = .95 - .8 * (t % 1);
    });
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
      this.points = Math.min(this.capacity, this.points + this.supportCost('drop'));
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
