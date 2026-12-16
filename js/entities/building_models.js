// ==========================================================================
// Command & Conquer RTS - Procedural 3D Building Models
// ==========================================================================

class BuildingModels {
  static playerTeam = 'blue';

  static addFan(group, x, y, z, radius) {
    const blades = [];
    for (let i = 0; i < 3; i++) blades.push([radius*1.92,.075,radius*.29,0,0,0,.2,i*Math.PI/3]);
    const fan = new THREE.Mesh(ModelGeometry.merge([
      ModelGeometry.boxes(blades),new THREE.CylinderGeometry(radius*.27,radius*.31,.19,8)
    ]), new THREE.MeshLambertMaterial({color:0x9aa8a9}));
    fan.position.set(x, y, z);
    group.add(fan);
    (group.userData.fans ||= []).push(fan);
  }

  static addFoundation(group, c) {
    const radius = group.userData.footprint.w - .13;
    const plinth = ModelGeometry.taperedBox(radius*2,.6,radius*2,.13).translate(0,-.04,0);
    const lugs = [], caution = [];
    for (const x of [-1,1]) {
      for (const z of [-1,1]) {
        const dx = x * (radius - .31), dz = z * (radius - .31);
        lugs.push([.58,.7,.58,dx,.32,dz]);
        caution.push([.46,.08,.15,dx,.69,dz,0,.48]);
      }
    }
    group.add(new THREE.Mesh(ModelGeometry.merge([plinth, ModelGeometry.boxes(lugs)]),
      new THREE.MeshLambertMaterial({color:c.steel})));
    group.add(new THREE.Mesh(ModelGeometry.boxes(caution), new THREE.MeshLambertMaterial({color:0xffb32a})));
  }

  static createDish(radius, depth) {
    const dish = new THREE.Group();
    const bowlMat = new THREE.MeshLambertMaterial({ color: 0x939ea2, side: THREE.DoubleSide });
    const frameMat = new THREE.MeshLambertMaterial({ color: 0x35434b });
    const profile = [[0, 0], [radius * .25, depth * .04], [radius * .6, depth * .3], [radius, depth]];
    const bowl = new THREE.Mesh(new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(p[0], p[1])), 16), bowlMat);
    bowl.castShadow = true;
    dish.add(bowl);
    const rim = new THREE.TorusGeometry(radius, .055, 4, 16).rotateX(Math.PI / 2).translate(0, depth, 0);
    const feed = new THREE.CylinderGeometry(.055, .08, depth + .5, 6).translate(0, (depth + .5) / 2, 0);
    const supports = [rim, feed];
    const span = radius * .84;
    for (let i = 0; i < 3; i++) {
      const strut = new THREE.CylinderGeometry(.025,.04,Math.hypot(span,.6),5)
        .rotateZ(Math.atan2(span,.6)).translate(span*.5,depth+.2,0)
        .rotateY(i * Math.PI*2/3);
      supports.push(strut);
    }
    dish.add(new THREE.Mesh(ModelGeometry.merge(supports), frameMat),
      new THREE.Mesh(new THREE.CylinderGeometry(.102,.125,.14,6).translate(0,depth+.52,0),
        new THREE.MeshLambertMaterial({color:0xe98d26})));
    dish.rotation.x = .4;
    return dish;
  }

  static getFactionColors(faction = 'player') {
    const isPlayerBlue = (this.playerTeam || 'blue') === 'blue';
    const isBlue = faction === 'player' ? isPlayerBlue : !isPlayerBlue;

    if (isBlue) {
      return {
        primary: 0x1e88e5,
        secondary: 0x1565c0,
        concrete: 0x4a5b66,
        steel: 0x2b3842
      };
    } else {
      return {
        primary: 0xd32f2f,
        secondary: 0xb71c1c,
        concrete: 0x484242,
        steel: 0x2b2424
      };
    }
  }

  // --- 1. Command Center (HQ / Construction Yard) ---
  static createCommandCenter(faction = 'player') {
    const c = this.getFactionColors(faction);
    const group = new THREE.Group();

    // The command centre is deliberately mostly neutral.  At RTS distance the
    // team colour reads as an ownership marker, while the building reads as a
    // heavy command structure rather than a stack of bright team-colour boxes.
    const concreteMat = new THREE.MeshLambertMaterial({ color: 0x59646a });
    const armorMat = new THREE.MeshLambertMaterial({ color: 0x364249 });
    const steelMat = new THREE.MeshLambertMaterial({ color: c.steel });
    const trimMat = new THREE.MeshLambertMaterial({ color: c.primary });
    const lightTrimMat = new THREE.MeshLambertMaterial({ color: c.secondary });
    const glassMat = new THREE.MeshPhongMaterial({color:0x346276, emissive:0x153343, shininess:65});

    // Main Bunker Base
    const baseGeo = ModelGeometry.taperedBox(7.4, 1.4, 7.4, .26);
    const base = new THREE.Mesh(baseGeo, concreteMat);
    base.position.set(0, 0.7, 0);
    base.receiveShadow = true;
    base.castShadow = true;
    group.add(base);

    // Command Tower
    const towerGeo = new THREE.BoxGeometry(4.0, 2.5, 4.0);
    const tower = new THREE.Mesh(towerGeo, armorMat);
    tower.position.set(0, 2.65, 0);
    tower.castShadow = true;
    group.add(tower);

    // Recessed-looking side buttresses and a narrow command band make the
    // silhouette legible from the game camera without changing its footprint.
    const buttressGeo = new THREE.BoxGeometry(0.48, 2.0, 3.7);
    [-2.35, 2.35].forEach((x) => {
      const buttress = new THREE.Mesh(buttressGeo, steelMat);
      buttress.position.set(x, 1.85, 0);
      buttress.castShadow = true;
      group.add(buttress);
    });
    const commandBand = new THREE.Mesh(new THREE.BoxGeometry(4.25, 0.22, 4.25), trimMat);
    commandBand.position.set(0, 3.9, 0);
    group.add(commandBand);

    // Observation Control Deck
    const deckGeo = new THREE.BoxGeometry(4.5, 0.8, 4.5);
    const deck = new THREE.Mesh(deckGeo, glassMat);
    deck.position.set(0, 4.2, 0);
    group.add(deck);

    const roofCap = new THREE.Mesh(ModelGeometry.taperedBox(4.92, .33, 4.92, .22), steelMat);
    roofCap.position.set(0, 4.66, 0);
    group.add(roofCap);

    // Satellite Dish on Roof
    const dishGroup = new THREE.Group();
    dishGroup.position.set(0, 5.5, 0);
    dishGroup.add(this.createDish(1.2, .45));
    group.add(dishGroup);

    // Blast Doors / Entry Ramp
    const doorGeo = new THREE.BoxGeometry(2.4, 1.2, 0.2);
    const door = new THREE.Mesh(doorGeo, steelMat);
    door.position.set(0, 0.7, 3.52);
    group.add(door);
    const doorMark = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.12, 0.04), lightTrimMat);
    doorMark.position.set(0, 1.05, 3.64);
    group.add(doorMark);

    const ribs = [], panels = [], lights = [], trim = [];
    for (const side of [-1,1]) {
      panels.push([.85,1.05,5.6,side*2.98,1.8,0],[.65,.45,1.6,side*1.55,1.6,2.75],
        [.34,.08,4.25,side*1.95,4.86,0],[.78,.45,1.76,side*2.9,2.5,1.83]);
      ribs.push([.98,.18,5.75,side*2.98,2.31,0],[.8,1.17,1.1,side*2.75,2.37,-2.32]);
      trim.push([.88,.14,1.83,side*2.9,2.74,1.83],[1.12,.09,.42,side*.48,4.87,1.65,0,side*.52]);
      lights.push([2.92,.12,.09,0,4.13,side*2.255], [.18,.13,.17,side*2.9,2.88,-2.32]);
      for (let i = -1; i <= 1; i++) ribs.push([.62,.09,.086,side*2.9,2.85,1.83+i*.29]);
      for (let i = -2; i <= 2; i++) ribs.push([.18,.72,.13,side*2.25,4.21,i*.92]);
      for (let i = -3; i <= 3; i++) {
        ribs.push([.92,.12,.26,side*2.98,2.45,i*.38-.6]);
      }
      for (let i = -2; i <= 2; i++) ribs.push([.12,.8,.1,i*.94,4.23,side*2.26]);
      lights.push([.36,.16,.12,side*1.55,1.33,3.5],[.1,.12,4.5,side*2.23,4.08,0]);
    }
    ribs.push([.16,4.8,.16,-2.85,4.75,-1.95],[.09,2.9,.09,-2.42,4.6,-1.95]);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(.2, 8, 6), new THREE.MeshBasicMaterial({color:0xff6346}));
    beacon.position.set(-2.85,7.24,-1.95);
    group.add(beacon, new THREE.Mesh(ModelGeometry.boxes(trim), new THREE.MeshLambertMaterial({color:0xc4c8bd})),
      new THREE.Mesh(new THREE.CylinderGeometry(.58,.82,.3,12).translate(0,4.92,0), trimMat),
      new THREE.Mesh(new THREE.CylinderGeometry(.26,.4,.51,10).translate(0,5.28,0), steelMat));
    group.add(new THREE.Mesh(ModelGeometry.boxes(ribs), steelMat),
      new THREE.Mesh(ModelGeometry.boxes(panels), trimMat),
      new THREE.Mesh(ModelGeometry.boxes(lights), new THREE.MeshBasicMaterial({color:0xffc158})));
    const apron = new THREE.Mesh(ModelGeometry.boxes([[2.5,.1,1.5,0,.27,4.1],[2.5,.12,.14,0,.32,4.7]]), steelMat);
    group.add(apron);

    group.userData = { footprint: { w: 4, h: 4 }, rotatingPart: dishGroup, beacon };
    return group;
  }

  // --- 2. Power Supply (Power Plant) ---
  static createPowerPlant(faction = 'player') {
    const c = this.getFactionColors(faction);
    const group = new THREE.Group();

    const concreteMat = new THREE.MeshLambertMaterial({ color: c.concrete });
    const armorMat = new THREE.MeshLambertMaterial({ color: 0xa4a49a });
    const teamMat = new THREE.MeshLambertMaterial({ color: c.primary });
    const steelMat = new THREE.MeshLambertMaterial({ color: 0x222222 });
    const glowMat = new THREE.MeshBasicMaterial({ color: 0x33ff66 });

    // Foundation
    const baseGeo = new THREE.BoxGeometry(5.2, 0.8, 5.2);
    const base = new THREE.Mesh(baseGeo, concreteMat);
    base.position.set(0, 0.4, 0);
    group.add(base);

    // Dual Hyperbolic Cooling Towers
    const towerGeo = new THREE.LatheGeometry([
      new THREE.Vector2(1.15, -1.9), new THREE.Vector2(1.02, -1.3),
      new THREE.Vector2(.76, .2), new THREE.Vector2(.9, 1.3), new THREE.Vector2(1.05, 1.9)
    ], 16);
    const leftTower = new THREE.Mesh(towerGeo, armorMat);
    leftTower.position.set(-1.4, 2.7, 0);
    leftTower.castShadow = true;
    const rightTower = new THREE.Mesh(towerGeo, armorMat);
    rightTower.position.set(1.4, 2.7, 0);
    rightTower.castShadow = true;
    group.add(leftTower, rightTower);

    // Glowing Power Coils / Reactor Core
    const coilGeo = new THREE.TorusGeometry(.91, .055, 4, 16);
    coilGeo.rotateX(Math.PI / 2);
    const coil1 = new THREE.Mesh(coilGeo, glowMat);
    coil1.position.set(-1.4, 4.0, 0);
    const coil2 = new THREE.Mesh(coilGeo, glowMat);
    coil2.position.set(1.4, 4.0, 0);
    group.add(coil1, coil2);

    // Generator Turbines
    const genGeo = new THREE.BoxGeometry(1.4, 1.2, 2.4);
    const gen = new THREE.Mesh(genGeo, steelMat);
    gen.position.set(0, 1.2, 0);
    group.add(gen);
    const rims = [], mouths = [], bands = [];
    [-1.4, 1.4].forEach(x => {
      rims.push(new THREE.TorusGeometry(1.05, .09, 4, 16).rotateX(Math.PI / 2).translate(x, 4.6, 0));
      mouths.push(new THREE.CylinderGeometry(1, 1, .08, 16).translate(x, 4.35, 0));
      bands.push(new THREE.CylinderGeometry(1.16, 1.16, .25, 16).translate(x, 1.03, 0));
      bands.push(new THREE.CylinderGeometry(1.038,.96,.29,16).translate(x,4.26,0));
      for (const z of [-1.7,1.7]) {
        mouths.push(new THREE.BoxGeometry(1.7,.67,1.05).translate(x,1.08,z));
        for (let i = -2; i <= 2; i++) bands.push(new THREE.BoxGeometry(.13,.22,1.04).translate(x+i*.28,1.45,z));
      }
    });
    group.add(new THREE.Mesh(ModelGeometry.merge(rims), teamMat));
    group.add(new THREE.Mesh(ModelGeometry.merge(mouths), steelMat));
    group.add(new THREE.Mesh(ModelGeometry.merge(bands), teamMat));
    group.add(new THREE.Mesh(ModelGeometry.boxes([
      [.13, .05, 1.9, -.42, 1.83, 0], [.13, .05, 1.9, 0, 1.83, 0], [.13, .05, 1.9, .42, 1.83, 0]
    ]), armorMat));

    group.userData = { footprint: { w: 3, h: 3 }, coils: [coil1, coil2] };
    for (const x of [-1.4,1.4]) this.addFan(group,x,4.48,0,.9);
    return group;
  }

  // --- 3. Energy Storage (Battery Bank) ---
  static createEnergyStorage(faction = 'player') {
    const c = this.getFactionColors(faction);
    const group = new THREE.Group();

    const baseGeo = new THREE.BoxGeometry(4.0, 0.6, 4.0);
    const base = new THREE.Mesh(baseGeo, new THREE.MeshLambertMaterial({ color: c.concrete }));
    base.position.set(0, 0.3, 0);
    group.add(base);

    // 4 High-Capacity Battery Cells with Charge Level Bars
    const cellGeo = new THREE.CylinderGeometry(0.65, 0.65, 2.6, 12);
    const cellMat = new THREE.MeshLambertMaterial({ color: c.primary });
    const chargeMat = new THREE.MeshBasicMaterial({ color: 0x00e676 });

    const positions = [
      [-1.0, 1.6, -1.0],
      [1.0, 1.6, -1.0],
      [-1.0, 1.6, 1.0],
      [1.0, 1.6, 1.0]
    ];

    positions.forEach(pos => {
      const cell = new THREE.Mesh(cellGeo, cellMat);
      cell.position.set(pos[0], pos[1], pos[2]);
      cell.castShadow = true;
      group.add(cell);

      // Charge strip
      const stripGeo = new THREE.BoxGeometry(0.1, 1.8, 0.3);
      const strip = new THREE.Mesh(stripGeo, chargeMat);
      strip.position.set(pos[0], pos[1], pos[2] + 0.6);
      group.add(strip);
      group.add(new THREE.Mesh(ModelGeometry.merge([
        new THREE.CylinderGeometry(.55,.72,.21,12).translate(pos[0],2.96,pos[2]),
        new THREE.CylinderGeometry(.71,.78,.3,12).translate(pos[0],.74,pos[2])
      ]), new THREE.MeshLambertMaterial({color:c.steel})),
      new THREE.Mesh(new THREE.CylinderGeometry(.38,.39,.05,12).translate(pos[0],3.08,pos[2]), chargeMat));
    });

    group.userData = { footprint: { w: 2, h: 2 } };
    return group;
  }

  // --- 4. Ore Refinery (Processing Facility) ---
  static createOreRefinery(faction = 'player') {
    const c = this.getFactionColors(faction);
    const group = new THREE.Group();

    const concreteMat = new THREE.MeshLambertMaterial({ color: c.concrete });
    const armorMat = new THREE.MeshLambertMaterial({ color: 0x727971 });
    const teamMat = new THREE.MeshLambertMaterial({ color: c.primary });
    const steelMat = new THREE.MeshLambertMaterial({ color: 0x272b2e });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xffcc00,
      emissive: 0xaa7700,
      emissiveIntensity: 0.12, side: THREE.DoubleSide
    });

    // Base Pad
    const baseGeo = new THREE.BoxGeometry(7.5, 0.6, 7.5);
    const base = new THREE.Mesh(baseGeo, concreteMat);
    base.position.set(0, 0.3, 0);
    group.add(base);

    // Main Smelter Silo
    const siloGeo = new THREE.CylinderGeometry(2.0, 2.2, 4.2, 16);
    const silo = new THREE.Mesh(siloGeo, armorMat);
    silo.position.set(-1.4, 2.7, -1.2);
    silo.castShadow = true;
    group.add(silo);

    // Smokestacks
    const stackGeo = new THREE.CylinderGeometry(0.35, 0.45, 5.4, 8);
    const stack1 = new THREE.Mesh(stackGeo, steelMat);
    stack1.position.set(-2.4, 3.3, 1.4);
    const stack2 = new THREE.Mesh(stackGeo, steelMat);
    stack2.position.set(-1.2, 3.3, 1.8);
    group.add(stack1, stack2);

    // Harvester Unloading Ramp / Dock Bay (Right side)
    const rampGeo = new THREE.BoxGeometry(3.2, 0.4, 4.5);
    rampGeo.rotateX(0.08);
    const ramp = new THREE.Mesh(rampGeo, steelMat);
    ramp.position.set(2.0, 0.35, 0.2);
    group.add(ramp);

    // Ore Hopper Intake Funnel
    const hopperGeo = new THREE.CylinderGeometry(1.6, 0.6, 1.8, 8, 1, true);
    const hopper = new THREE.Mesh(hopperGeo, goldMat);
    hopper.position.set(2.0, 1.6, -1.8);
    group.add(hopper);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 2.02, .35, 16), steelMat);
    roof.position.set(-1.4, 4.95, -1.2);
    roof.castShadow = true;
    group.add(roof);
    group.add(new THREE.Mesh(ModelGeometry.merge([
      new THREE.CylinderGeometry(2.035, 2.05, .3, 16).translate(-1.4, 4.45, -1.2),
      new THREE.TorusGeometry(1.6, .1, 4, 8).rotateX(Math.PI / 2).translate(2, 2.5, -1.8)
    ]), teamMat));
    group.add(new THREE.Mesh(ModelGeometry.merge([
      new THREE.CylinderGeometry(.18, .18, 2.6, 8).rotateZ(Math.PI / 2).translate(.65, 2.4, -1.8),
      new THREE.CylinderGeometry(.38, .38, .16, 8).translate(-2.4, 6.0, 1.4),
      new THREE.CylinderGeometry(.38, .38, .16, 8).translate(-1.2, 6.0, 1.8)
    ]), armorMat));
    const dockMarks = [[.16, .05, 3.5, .66, .69, .35], [.16, .05, 3.5, 3.32, .69, .35]];
    for (let i = 0; i < 5; i++) dockMarks.push([.27, .04, .55, 1.0 + i * .5, .63, 1.88, 0, .4]);
    group.add(new THREE.Mesh(ModelGeometry.boxes(dockMarks), goldMat));

    const piping = [], bands = [];
    for (const stack of [stack1,stack2]) {
      const {x,z} = stack.position;
      for (const y of [4.7,5.48]) bands.push(new THREE.CylinderGeometry(.39,.405,.32,8).translate(x,y,z));
      piping.push(new THREE.CylinderGeometry(.27,.27,.08,8).translate(x,6.1,z));
    }
    for (const y of [1.1,3.08,5.18]) {
      const r = y < 4 ? 2.25 - y*.04 : 1.08;
      piping.push(new THREE.TorusGeometry(r,.083,4,16).rotateX(Math.PI/2).translate(-1.4,y,-1.2));
    }
    piping.push(new THREE.CylinderGeometry(.86,.86,.16,12).translate(-1.4,5.18,-1.2));
    for (const x of [-.45,.18]) piping.push(new THREE.CylinderGeometry(.115,.115,2.75,8).rotateX(Math.PI/2).translate(x,1.18,1.97));
    group.add(new THREE.Mesh(ModelGeometry.merge(piping),steelMat),
      new THREE.Mesh(ModelGeometry.merge(bands),new THREE.MeshLambertMaterial({color:0xff782b})));

    group.userData = {
      footprint: { w: 4, h: 4 },
      dockPos: new THREE.Vector3(2.0, 0, 0.2), // Unload point for harvesters
      stacks: [stack1.position, stack2.position]
    };
    this.addFan(group,-1.4,5.35,-1.2,.79);
    return group;
  }

  // --- 5. Barracks (Infantry Training) ---
  static createBarracks(faction = 'player') {
    const c = this.getFactionColors(faction);
    const group = new THREE.Group();

    const baseGeo = new THREE.BoxGeometry(5.4, 0.5, 5.4);
    const base = new THREE.Mesh(baseGeo, new THREE.MeshLambertMaterial({ color: c.concrete }));
    base.position.set(0, 0.25, 0);
    group.add(base);

    // Quonset Hut Arched Hangar
    const archGeo = new THREE.CylinderGeometry(2.2, 2.2, 4.4, 16, 1, false, Math.PI/2, Math.PI);
    archGeo.rotateX(Math.PI / 2);
    const archMat = new THREE.MeshLambertMaterial({ color: c.primary });
    const arch = new THREE.Mesh(archGeo, archMat);
    arch.position.set(0, 0.5, 0);
    arch.castShadow = true;
    group.add(arch);
    const arches = [];
    for (let i = -2; i <= 2; i++) {
      arches.push(new THREE.TorusGeometry(2.2,.1,4,16,Math.PI).translate(0,.5,i*1.03));
    }
    arches.push(new THREE.BoxGeometry(2.1,.19,1.2).translate(0,1.9,2.11));
    group.add(new THREE.Mesh(ModelGeometry.merge(arches),new THREE.MeshLambertMaterial({color:c.steel})),
      new THREE.Mesh(ModelGeometry.boxes([[1.7,.08,.39,0,2.82,0],[.4,.08,1.7,0,2.82,0]]),
        new THREE.MeshLambertMaterial({color:0xe1e3d3})));

    // Front Double Blast Doors
    const doorGeo = new THREE.BoxGeometry(1.8, 1.8, 0.2);
    const door = new THREE.Mesh(doorGeo, new THREE.MeshLambertMaterial({ color: 0x1f2427 }));
    door.position.set(0, 1.0, 2.22);
    group.add(door);

    // Sandbag Fortification in front
    const sandbagGeo = ModelGeometry.boxes([
      [1.3,.53,.62,-1.9,.56,2.73],[1.3,.53,.62,1.9,.56,2.73],
      [1.05,.24,.5,-1.9,.945,2.73],[1.05,.24,.5,1.9,.945,2.73]
    ]);
    const sandbags = new THREE.Mesh(sandbagGeo, new THREE.MeshLambertMaterial({ color: 0x9e875e }));
    group.add(sandbags);

    // Troop Rally Flag
    const poleGeo = new THREE.CylinderGeometry(0.04, 0.04, 3.8);
    const pole = new THREE.Mesh(poleGeo, new THREE.MeshLambertMaterial({ color: 0xdddddd }));
    pole.position.set(-2.0, 1.9, 2.0);
    
    const flagGeo = new THREE.PlaneGeometry(1.36, .85, 6, 1).translate(.68,0,0);
    const flagMat = new THREE.MeshBasicMaterial({ color: c.primary, side: THREE.DoubleSide });
    const flag = new THREE.Mesh(flagGeo, flagMat);
    flag.position.set(-2, 3.3, 2.0);
    group.add(pole, flag);

    group.userData = {
      footprint: { w: 3, h: 3 },
      spawnOffset: new THREE.Vector3(0, 0, 3.8),
      flag
    };
    return group;
  }

  // --- 6. Heavy Vehicle Factory (War Factory) ---
  static createWarFactory(faction = 'player') {
    const c = this.getFactionColors(faction);
    const group = new THREE.Group();

    const baseGeo = new THREE.BoxGeometry(8.0, 0.6, 8.0);
    const base = new THREE.Mesh(baseGeo, new THREE.MeshLambertMaterial({ color: c.concrete }));
    base.position.set(0, 0.3, 0);
    group.add(base);

    // Massive Industrial Assembly Hall
    const hallGeo = new THREE.BoxGeometry(7.0, 3.4, 7.0);
    const hallMat = new THREE.MeshLambertMaterial({ color: 0x626e70 });
    const steelMat = new THREE.MeshLambertMaterial({ color: 0x303d44 });
    const teamMat = new THREE.MeshLambertMaterial({ color: c.primary });
    const hall = new THREE.Mesh(hallGeo, hallMat);
    hall.position.set(0, 2.3, 0);
    hall.castShadow = true;
    group.add(hall);

    // Large Rolling Garage Bay Doors
    const doorGeo = new THREE.BoxGeometry(3.8, 2.4, 0.2);
    const door = new THREE.Mesh(doorGeo, new THREE.MeshLambertMaterial({color:0x7a878a}));
    door.position.set(0, 1.5, 3.52);
    group.add(door);

    // Industrial Overhead Gantry Crane / Truss
    const trussGeo = new THREE.BoxGeometry(6.6, 0.4, 0.4);
    const truss = new THREE.Mesh(trussGeo, teamMat);
    truss.position.set(0, 3.8, 3.45);
    group.add(truss);

    // Ventilation Exhaust Fans
    const ventGeo = new THREE.CylinderGeometry(0.8, 0.8, 0.6, 10);
    const vent = new THREE.Mesh(ventGeo, steelMat);
    vent.position.set(-2.0, 4.3, -1.8);
    group.add(vent);
    const roof = new THREE.Mesh(ModelGeometry.boxes([
      [2.0, .45, 5.6, .9, 4.23, -.25], [.23, .45, 6.7, -3.25, 4.18, 0], [.23, .45, 6.7, 3.25, 4.18, 0],
      [.45, 3.2, .35, -3.05, 2.25, 3.45], [.45, 3.2, .35, 3.05, 2.25, 3.45]
    ]), steelMat);
    roof.castShadow = true;
    group.add(roof);
    const panels = [], seams = [], slats = [];
    for (let i = 0; i < 4; i++) {
      panels.push([1.62, .07, .88, .9, 4.49, -2.3 + i * 1.35]);
      seams.push([6.25, .055, .09, 0, 4.035, -2.6 + i * 1.7]);
      slats.push([3.5, .045, .04, 0, -.75 + i * .5, .11]);
    }
    group.add(new THREE.Mesh(ModelGeometry.boxes(panels), teamMat));
    door.add(new THREE.Mesh(ModelGeometry.boxes(slats),steelMat));
    group.add(new THREE.Mesh(ModelGeometry.boxes(seams), steelMat));
    const stripes = [];
    for (let i = -4; i <= 4; i++) stripes.push([.19,.36,.12,i*.49,2.92,3.71,0,0,.5]);
    group.add(new THREE.Mesh(ModelGeometry.boxes(stripes),new THREE.MeshLambertMaterial({color:0xffbd42})),
      new THREE.Mesh(ModelGeometry.boxes([[3.9,2.42,.04,0,1.5,3.53],[4.65,.46,.26,0,2.92,3.56]]),
        new THREE.MeshLambertMaterial({color:0x151c22})));

    group.userData = {
      footprint: { w: 4, h: 4 },
      spawnOffset: new THREE.Vector3(0, 0, 4.5),
      door: door
    };
    this.addFan(group,-2,4.68,-1.8,.75);
    return group;
  }

  // --- 7. Radar Facility ---
  static createRadarFacility(faction = 'player') {
    const c = this.getFactionColors(faction);
    const group = new THREE.Group();

    const baseGeo = new THREE.BoxGeometry(4.8, 0.6, 4.8);
    const base = new THREE.Mesh(baseGeo, new THREE.MeshLambertMaterial({ color: c.concrete }));
    base.position.set(0, 0.3, 0);
    group.add(base);

    // Geodesic Dome Bunker
    const domeGeo = new THREE.SphereGeometry(1.8, 12, 10, 0, Math.PI * 2, 0, Math.PI / 2);
    const dome = new THREE.Mesh(domeGeo, new THREE.MeshLambertMaterial({ color: c.primary }));
    dome.position.set(0, 0.6, 0);
    dome.castShadow = true;
    group.add(dome);

    // Rotating Radar Mast & Dish
    const mastGeo = new THREE.CylinderGeometry(0.12, 0.16, 2.8);
    const mast = new THREE.Mesh(mastGeo, new THREE.MeshLambertMaterial({ color: 0x2b3842 }));
    mast.position.set(0, 2.6, 0);
    group.add(mast);

    const radarGroup = new THREE.Group();
    radarGroup.position.set(0, 4.0, 0);

    radarGroup.add(this.createDish(1.8, .65));
    group.add(radarGroup);

    group.userData = {
      footprint: { w: 3, h: 3 },
      rotatingPart: radarGroup
    };
    return group;
  }

  // --- 8. Machine Gun Turret (Pillbox Defense) ---
  static createGunTurret(faction = 'player') {
    const c = this.getFactionColors(faction);
    const group = new THREE.Group();

    // Reinforced Concrete Base
    const baseGeo = new THREE.CylinderGeometry(1.4, 1.7, 1.2, 12);
    const base = new THREE.Mesh(baseGeo, new THREE.MeshLambertMaterial({ color: c.concrete }));
    base.position.set(0, 0.6, 0);
    base.castShadow = true;
    group.add(base);

    // Rotating Twin-Barrel Turret
    const turretGroup = new THREE.Group();
    turretGroup.position.set(0, 1.3, 0);

    const capGeo = new THREE.SphereGeometry(0.9, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    const cap = new THREE.Mesh(capGeo, new THREE.MeshLambertMaterial({ color: c.primary }));
    turretGroup.add(cap);

    const barrelGeo = new THREE.CylinderGeometry(0.06, 0.06, 1.4);
    barrelGeo.rotateX(Math.PI / 2);
    const barrel1 = new THREE.Mesh(barrelGeo, new THREE.MeshLambertMaterial({ color: 0x111111 }));
    barrel1.position.set(-0.25, 0.35, 0.8);
    const barrel2 = new THREE.Mesh(barrelGeo, new THREE.MeshLambertMaterial({ color: 0x111111 }));
    barrel2.position.set(0.25, 0.35, 0.8);

    const muzzle = new THREE.Object3D();
    muzzle.position.set(0, 0.35, 1.5);

    turretGroup.add(barrel1, barrel2, muzzle);
    group.add(turretGroup);

    group.userData = {
      footprint: { w: 2, h: 2 },
      turret: turretGroup,
      muzzlePos: muzzle,
      type: 'turret_gun'
    };
    return group;
  }

  // --- 9. Heavy Rocket Turret (Anti-Armor / Anti-Air SAM) ---
  static createRocketTurret(faction = 'player') {
    const c = this.getFactionColors(faction);
    const group = new THREE.Group();

    // Silo Base
    const baseGeo = new THREE.CylinderGeometry(1.6, 2.0, 1.4, 12);
    const base = new THREE.Mesh(baseGeo, new THREE.MeshLambertMaterial({ color: c.concrete }));
    base.position.set(0, 0.7, 0);
    base.castShadow = true;
    group.add(base);

    // Swivel Launcher Rack
    const turretGroup = new THREE.Group();
    turretGroup.position.set(0, 1.5, 0);

    const rackBox = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 0.8, 1.8),
      new THREE.MeshLambertMaterial({ color: c.primary })
    );
    turretGroup.add(rackBox);

    // Quad Rocket Launch Tubes
    const tubeGeo = new THREE.CylinderGeometry(0.16, 0.16, 1.6, 8);
    tubeGeo.rotateX(Math.PI / 2);
    const tubeMat = new THREE.MeshLambertMaterial({ color: 0x22262a });

    const offsets = [
      [-0.45, 0.15],
      [0.45, 0.15],
      [-0.45, -0.15],
      [0.45, -0.15]
    ];
    offsets.forEach(off => {
      const tube = new THREE.Mesh(tubeGeo, tubeMat);
      tube.position.set(off[0], off[1], 0.6);
      turretGroup.add(tube);
    });

    const muzzle = new THREE.Object3D();
    muzzle.position.set(0, 0, 1.5);
    turretGroup.add(muzzle);

    group.add(turretGroup);

    group.userData = {
      footprint: { w: 2, h: 2 },
      turret: turretGroup,
      muzzlePos: muzzle,
      type: 'turret_rocket'
    };
    return group;
  }

  // --- 10. Perimeter Wall / Fence Segment ---
  static createWallSegment(faction = 'player') {
    const c = this.getFactionColors(faction);
    const group = new THREE.Group();

    // Concrete Security Barrier
    const wallGeo = new THREE.BoxGeometry(2.0, 1.2, 0.8);
    const wall = new THREE.Mesh(wallGeo, new THREE.MeshLambertMaterial({ color: c.concrete }));
    wall.position.set(0, 0.6, 0);
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);

    // Steel Top Rail / Barbed Top
    const railGeo = new THREE.BoxGeometry(2.0, 0.2, 0.2);
    const rail = new THREE.Mesh(railGeo, new THREE.MeshLambertMaterial({ color: 0x1a242c }));
    rail.position.set(0, 1.3, 0);
    group.add(rail);

    group.userData = {
      footprint: { w: 1, h: 1 },
      type: 'wall'
    };
    return group;
  }

  // --- 11. Prism Laser Obelisk (Advanced Laser Defense) ---
  static createLaserTurret(faction = 'player') {
    const c = this.getFactionColors(faction);
    const group = new THREE.Group();

    const concreteMat = new THREE.MeshLambertMaterial({ color: c.concrete });
    const steelMat = new THREE.MeshLambertMaterial({ color: 0x1a2128 });
    const crystalMat = new THREE.MeshStandardMaterial({
      color: faction === 'player' ? 0x00e5ff : 0xff1744,
      emissive: faction === 'player' ? 0x00b0ff : 0xd50000,
      emissiveIntensity: 0.95,
      roughness: 0.1,
      metalness: 0.9
    });

    // Heavy Hexagonal Base
    const baseGeo = new THREE.CylinderGeometry(1.8, 2.2, 1.4, 6);
    const base = new THREE.Mesh(baseGeo, concreteMat);
    base.position.set(0, 0.7, 0);
    base.castShadow = true;
    group.add(base);

    // Rotating Obelisk Spire Turret
    const turretGroup = new THREE.Group();
    turretGroup.position.set(0, 1.4, 0);

    const spireGeo = new THREE.CylinderGeometry(0.5, 1.4, 4.2, 4);
    const spire = new THREE.Mesh(spireGeo, steelMat);
    spire.position.set(0, 2.1, 0);
    turretGroup.add(spire);

    // Energy Conduit Rings
    for (let i = 1; i <= 3; i++) {
      const ringGeo = new THREE.TorusGeometry(1.2 - i * 0.25, 0.08, 6, 16);
      ringGeo.rotateX(Math.PI / 2);
      const ring = new THREE.Mesh(ringGeo, crystalMat);
      ring.position.set(0, i * 1.0, 0);
      turretGroup.add(ring);
    }

    // Apex Laser Prism Crystal
    const crystalGeo = new THREE.OctahedronGeometry(0.65);
    const crystal = new THREE.Mesh(crystalGeo, crystalMat);
    crystal.position.set(0, 4.6, 0);
    turretGroup.add(crystal);

    const muzzle = new THREE.Object3D();
    muzzle.position.set(0, 4.6, 0.8);
    turretGroup.add(muzzle);

    group.add(turretGroup);

    group.userData = {
      footprint: { w: 2, h: 2 },
      turret: turretGroup,
      crystal: crystal,
      muzzlePos: muzzle,
      type: 'turret_laser'
    };
    return group;
  }

  static createStorageSilo(faction) {
    const c = this.getFactionColors(faction);
    const group = new THREE.Group();
    const drums = [], collars = [], caps = [];
    for (const [x,z] of [[0,-1.24],[-1.31,1.03],[1.31,1.03]]) {
      drums.push(new THREE.CylinderGeometry(1.17,1.17,3.15,12).translate(x,1.7,z));
      caps.push(new THREE.CylinderGeometry(.5,1.21,.54,12).translate(x,3.5,z));
      for (const y of [.56,2.9]) collars.push(new THREE.CylinderGeometry(1.23,1.23,.28,12).translate(x,y,z));
    }
    group.add(new THREE.Mesh(ModelGeometry.merge(drums),new THREE.MeshLambertMaterial({color:0xb0a792})),
      new THREE.Mesh(ModelGeometry.merge(collars),new THREE.MeshLambertMaterial({color:c.primary})),
      new THREE.Mesh(ModelGeometry.merge(caps),new THREE.MeshLambertMaterial({color:c.steel})));
    group.userData = { footprint: {w:3,h:3} };
    return group;
  }

  static create(type, faction = 'player') {
    const group = this.createStructure(type, faction);
    const data = group.userData, c = this.getFactionColors(faction);
    if (data.footprint.w >= 2 && !data.turret) this.addFoundation(group,c);
    if (type === 'command_center_advanced' || type === 'barracks_advanced') {
      const y = type === 'command_center_advanced' ? 5 : 3;
      const ring = new THREE.TorusGeometry(1.67,.075,4,24).rotateX(Math.PI/2).translate(0,y,0);
      group.add(new THREE.Mesh(ring,new THREE.MeshBasicMaterial({color:0xffc455})));
    }
    return ModelGeometry.finish(group, 3.16, [data.door, ...(data.fans || [])]);
  }

  static createStructure(type, faction) {
    switch (type) {
      case 'command_center_advanced':
      case 'command_center': return this.createCommandCenter(faction);
      case 'power_plant': return this.createPowerPlant(faction);
      case 'energy_storage': return this.createEnergyStorage(faction);
      case 'storage_silo': return this.createStorageSilo(faction);
      case 'ore_refinery': return this.createOreRefinery(faction);
      case 'barracks_advanced':
      case 'barracks': return this.createBarracks(faction);
      case 'war_factory': return this.createWarFactory(faction);
      case 'radar_facility': return this.createRadarFacility(faction);
      case 'turret_gun': return this.createGunTurret(faction);
      case 'turret_rocket': return this.createRocketTurret(faction);
      case 'turret_laser': return this.createLaserTurret(faction);
      case 'wall': return this.createWallSegment(faction);
      default: return this.createCommandCenter(faction);
    }
  }
}
