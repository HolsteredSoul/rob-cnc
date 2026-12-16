// ==========================================================================
// Command & Conquer RTS - Procedural 3D Unit Models
// ==========================================================================

class UnitModels {
  static playerTeam = 'blue';

  static create(type, faction = 'player') {
    switch (type) {
      case 'machine_gunner': return UnitModels.createMachineGunner(faction);
      case 'grenadier': return UnitModels.createGrenadier(faction);
      case 'rocket_launcher': return UnitModels.createRocketLauncher(faction);
      case 'light_tracks': return UnitModels.createLightTracks(faction);
      case '4x4_gunner': return UnitModels.create4x4Gunner(faction);
      case 'battle_tank': return UnitModels.createBattleTank(faction);
      case 'harvester': return UnitModels.createOreHarvester(faction);
      case 'engineer': return UnitModels.createEngineer(faction);
      case 'laser_colossus': return UnitModels.createLaserColossus(faction);
      case 'helicopter': return UnitModels.createHelicopter(faction);
      case 'harrier_jet': return UnitModels.createHarrierJet(faction);
      default: return UnitModels.createMachineGunner(faction);
    }
  }

  static getFactionColors(faction = 'player') {
    const isPlayerBlue = (this.playerTeam || 'blue') === 'blue';
    const isBlue = faction === 'player' ? isPlayerBlue : !isPlayerBlue;

    if (isBlue) {
      return {
        primary: 0x1e88e5,    // Military Blue
        secondary: 0x1565c0,  // Dark Blue
        trim: 0x90caf9,       // Light Blue
        accent: 0xffb300      // Gold trim
      };
    } else {
      return {
        primary: 0xd32f2f,    // Combat Red
        secondary: 0xb71c1c,  // Dark Crimson
        trim: 0xef5350,       // Light Red
        accent: 0x424242      // Charcoal Dark
      };
    }
  }

  // The chassis is built from horizontal sections. Varying overhang and
  // shoulder cuts between stations gives a continuous slope around the nose.
  // Each station is [height, half width, rear Z, front Z, aft cut, fore cut].
  static coachwork(stations) {
    const points = [], faces = [];
    for (const [y, w, b, f, a, c = a] of stations) {
      const i = points.length / 3;
      points.push(-w+a,y,b, w-a,y,b, w,y,b+a, w,y,f-c, w-c,y,f, -w+c,y,f, -w,y,f-c, -w,y,b+a);
      if (!i) continue;
      for (let j = 0; j < 8; j++) {
        const k = i + j, next = i + (j+1)%8;
        faces.push(k-8,k,next-8, next-8,k,next);
      }
    }
    const top = points.length/3 - 8;
    for (let i = 1; i < 7; i++) faces.push(0,i,i+1, top,top+i+1,top+i);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points,3));
    geometry.setIndex(faces);
    const shell = geometry.toNonIndexed();
    shell.computeVertexNormals();
    return shell;
  }

  // Construction tools for one rigid assembly. finish() folds all painted
  // geometry into textured shells, leaving just the changing pieces separate.
  static vehicleParts(parent) {
    const paint = new Map();
    const mesh = (geometry, color, x=0, y=0, z=0) => {
      if (!color.isMaterial && !paint.has(color)) {
        const material = new THREE.MeshLambertMaterial({color});
        if (color === 0x171d22) material.name = 'rubber';
        if (color === 0xa4afb0 || color === 0x52626b) material.name = 'alloy';
        paint.set(color,material);
      }
      const part = new THREE.Mesh(geometry, color.isMaterial ? color : paint.get(color));
      part.position.set(x,y,z);
      parent.add(part);
      return part;
    };
    const shell = (stations, color, x=0, y=0, z=0) => mesh(this.coachwork(stations),color,x,y,z);
    const boxes = (parts,color) => mesh(ModelGeometry.boxes(parts),color);
    const rod = (color,x,y,z,r,h,axis='y',top=r,n=12) => {
      const geo = new THREE.CylinderGeometry(top,r,h,n);
      if (axis === 'z') geo.rotateX(Math.PI/2);
      if (axis === 'x') geo.rotateZ(-Math.PI/2);
      return mesh(geo,color,x,y,z);
    };
    const brace = (color,r,start,end) => {
      const a = new THREE.Vector3(...start), b = new THREE.Vector3(...end);
      const mid = a.clone().lerp(b,.5);
      const part = rod(color,mid.x,mid.y,mid.z,r,a.distanceTo(b),'y',r,6);
      part.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0), b.sub(a).normalize());
    };
    return {mesh,shell,boxes,rod,brace};
  }

  static canopyGlass() {
    const mat = new THREE.MeshPhongMaterial({color:0x256780, shininess:78, specular:0xc7ebff});
    mat.name = 'glass';
    return mat;
  }

  static vehicleInstances(parent, sections, count) {
    // Share the weathering shader with the body. Finish the part at its
    // local pivot without baking a ground shadow into a spinning wheel.
    const prototype = new THREE.Group(), assembly = new THREE.Group();
    assembly.add(prototype);
    const {mesh} = this.vehicleParts(prototype);
    for (const [shape,hex] of sections) mesh(shape,hex);
    ModelGeometry.finish(assembly,.78);
    const {geometry,material} = prototype.children[0];
    material.shininess = 14;
    material.bumpScale = .009;
    material.specular.setHex(0x252930);
    const instances = new THREE.InstancedMesh(geometry,material,count);
    instances.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    instances.receiveShadow = instances.castShadow = true;
    parent.add(instances);
    return instances;
  }

  // Dished rims, rolled sidewalls and a recessed hubcap. Only one visible
  // outboard face is required per tire, so rotate left wheels through 180°.
  static roadWheels(parent, x, y, zs, radius, width, offroad=false) {
    const ring = profile => new THREE.LatheGeometry(profile.map(([r,h]) =>
      new THREE.Vector2(radius*r, width*h)), offroad ? 20 : 14).rotateZ(-Math.PI/2);
    const sections = [
      [ring([[.001,-.46],[.84,-.46],[1,-.34],[1,.34],[.87,.5],[.65,.5]]),0x24292a],
      [ring([[.65,.5],[.57,.522],[.49,.415],[.001,.415]]),0x738185],
      [ring([[.38,.415],[.34,.537],[.174,.547],[.146,.579],[.001,.579]]),0x39454a]
    ];
    const studs = [];
    for (let i = 0; i < 5; i++) {
      const a = 2*Math.PI*i/5;
      studs.push([.021,.1*radius,.093*radius,width*.543,.283*radius*Math.cos(a),.283*radius*Math.sin(a),a]);
    }
    sections.push([ModelGeometry.boxes(studs),0xb3b6a9]);
    if (offroad) {
      const grips = [], recesses = [];
      for (let i = 0; i < 20; i++) {
        const a = Math.PI*i/10;
        for (const side of [-1,1]) {
          grips.push(new THREE.BoxGeometry(width*.446,.053,.067).rotateY(side*.35)
            .translate(side*.21*width,radius,0).rotateX(a+.032*side));
        }
        if (i%2) recesses.push(new THREE.CylinderGeometry(.027,.022,.013,7)
          .rotateZ(-Math.PI/2).translate(width*.419,.456*radius,0).rotateX(a));
      }
      sections.push([ModelGeometry.merge(grips),0x303638],[ModelGeometry.merge(recesses),0x111922],
        [ring([[.816,.505],[.765,.51],[.744,.496]]),0x3b3f40]);
    }
    const wheels = this.vehicleInstances(parent,sections,zs.length*2);
    wheels.userData = {x,y,zs,radius};
    this.rollWheels(wheels,0);
    return wheels;
  }

  static rollWheels(wheels, distance) {
    const {x,y,zs,radius} = wheels.userData;
    const a = distance / radius, c = Math.cos(a), s = Math.sin(a);
    const data = wheels.instanceMatrix.array;
    let i = 0;
    // Rx(a) followed in local space by the left-side flip. Other 7 slots
    // are permanently zero on this r128 instance buffer.
    for (let side = -1; side <= 1; side += 2) {
      for (const z of zs) {
        data[i] = side;
        data[i+5] = c;
        data[i+6] = s;
        data[i+9] = -s*side;
        data[i+10] = c*side;
        data[i+12] = x*side;
        data[i+13] = y;
        data[i+14] = z;
        data[i+15] = 1;
        i += 16;
      }
    }
    wheels.instanceMatrix.needsUpdate = true;
  }

  // Place each cast link along the tangents and return arcs of a closed
  // belt. Both sides (and both axle pairs on the Colossus) share one draw.
  static rollBelt(belt,distance) {
    const {length,straight,radius,centers,links,pitch,pose} = belt.userData;
    const arc = radius*Math.PI;
    for (let i = 0; i < links; i++) {
      const d = (i*pitch + distance) % length;
      let a, z;
      if (d < straight) {
        a = 0; z = d - straight/2;
      } else if (d < straight + arc) {
        a = (d - straight)/radius; z = straight/2 + radius*Math.sin(a);
      } else if (d < 2*straight + arc) {
        a = Math.PI; z = 1.5*straight + arc - d;
      } else {
        a = Math.PI + (d - 2*straight - arc)/radius;
        z = -straight/2 + radius*Math.sin(a);
      }
      pose.makeRotationX(a);
      const y = .04 + radius*(1 + Math.cos(a));
      for (let j = 0; j < centers.length; j++) {
        const center = centers[j];
        belt.setMatrixAt(i + j*links,pose.setPosition(center.x,y,center.z+z));
      }
    }
    belt.instanceMatrix.needsUpdate = true;
  }

  static crawler(root,x,width,height,span,axles,offsets=[0]) {
    const radius = (height-.08)/2;
    const straight = span - height;
    const length = 2*(straight+Math.PI*radius);
    const links = Math.ceil(length / (.11 + .11*width));
    const pitch = length/links;
    const centers = [], zs = [];
    const frame = [];
    for (const z of offsets) {
      for (const side of [-1,1]) {
        centers.push({x:x*side,z});
        frame.push([width*.64,height*.72,span-height*.6,x*side,height/2,z]);
      }
      for (let i = 0; i < axles; i++) zs.push(z + straight*(i/(axles-1)-.5));
    }
    this.vehicleParts(root).boxes(frame,0x242d30);
    const belt = this.vehicleInstances(root,[
      [new THREE.BoxGeometry(width,.051,pitch*.96),0x535754],
      [new THREE.BoxGeometry(width*.79,.038,pitch*.72).translate(0,.022,0),0x171d22]
    ],links*centers.length);
    belt.userData = {radius,length,straight,centers,links,pitch,pose:new THREE.Matrix4()};
    this.rollBelt(belt,0);
    root.userData.belt = belt;
    const wheelRadius = Math.min(radius-.027, straight/(axles-1)*.49);
    root.userData.wheels = this.roadWheels(root,x,.066+wheelRadius,zs,wheelRadius,width*.935);
  }

  // Keep the fabric weave, flecked camouflage and worn hard surfaces on a
  // single atlas. Pixel data is immutable, texture ownership stays per unit.
  static infantryFabric() {
    const size = 128;
    if (!this.fabricPixels) {
      let seed = 913;
      const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
      const pixels = new Uint8ClampedArray(size * size * 4);
      const flecks = Array.from({length: 32 * 64}, () => random());
      const sample = (x, y, n) => flecks[((y >> n) % 64) * 32 + ((x >> n) % 32)];
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const i = (x + y * size) * 4;
          const v = sample(x,y,3) * .53 + sample(x,y,2) * .29 + sample(x,y,1) * .18;
          const weave = ((x ^ y) & 1) ? 8 : -8;
          // Leave a margin near the centre line for minification.
          const cloth = x < 64;
          const thread = v < .32 ? 109 : v < .52 ? 171 : v < .66 ? 202 : 231;
          const scratch = random() < .055 || ((x*4+y)%41<2 && v>.52);
          const shade = cloth ? thread + weave + random() * 23 : 173 + random()*56 + v*53 - (scratch ? 93 : 0);
          pixels[i] = shade * (cloth && v > .6 ? 1.1 : 1);
          pixels[i+1] = shade;
          pixels[i+2] = shade * (cloth ? .9 : .99);
          pixels[i+3] = 255;
        }
      }
      this.fabricPixels = new Uint8Array(pixels.buffer);
    }
    const map = new THREE.DataTexture(this.fabricPixels, size, size, THREE.RGBAFormat);
    map.magFilter = THREE.LinearFilter;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.generateMipmaps = map.needsUpdate = true;
    return map;
  }

  // Loft elliptical sections along a local axis. A lower exponent flattens
  // the sides of a plate or pouch without giving it hard rectangular edges.
  // Each part is a rigid batch, indexed and shaded with smooth normals.
  static infantryPattern(type, colors) {
    const engineer = type === 'engineer', heavy = type === 'grenadier', rocket = type === 'rocket_launcher';
    const cloth = engineer ? 0x757d71 : heavy ? 0x797d69 : 0x869176;
    const webbing = 0x606a58, black = 0x192126, rubber = 0x292c2c, steel = 0x49535a;
    const plate = 0x394447, khaki = 0xb5aa88, bone = 0xe2dbc4, gold = 0xf6a137;
    const team = colors.primary, shade = colors.secondary;
    const parts = {};
    const point = new THREE.Vector3(), tint = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
    const turn = (x, y = 0, z = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
    const curve = (v, power) => Math.sign(v) * Math.pow(Math.abs(v), power);
    const loft = (id, color, x, y, z, rings, sides = 10, power = 1, orientation) => {
      const batch = parts[id] ||= {position:[], color:[], uv:[], index:[], distant:[], seams:[]};
      const base = batch.position.length / 3;
      const n = sides + 1;
      const fabric = color === cloth;
      const height = rings[rings.length-1][0] - rings[0][0];
      rings.forEach(([h, rx, rz, dx = 0, dz = 0, value = 1], row) => {
        tint.setHex(color).multiplyScalar(value);
        const start = base + row*n;
        for (let j = 0; j <= sides; j++) {
          const theta = (j % sides) * Math.PI * 2 / sides;
          point.set(dx + rx * curve(Math.sin(theta), power), h, dz - rz * curve(Math.cos(theta), power));
          if (orientation) point.applyQuaternion(orientation);
          batch.position.push(x+point.x, y+point.y, z+point.z);
          batch.color.push(tint.r, tint.g, tint.b);
          batch.uv.push((fabric ? .025 : .525) + .45*j/sides, .02 + .96*(h-rings[0][0])/height);
          if (row && j) {
            const a = start + j - n - 1;
            batch.index.push(a, a+n, a+1, a+1, a+n, a+n+1);
          }
        }
        batch.seams.push(start, start + sides);
      });
      const top = base + (rings.length-1)*n;
      for (let j = 1; j < sides-1; j++) {
        batch.index.push(base, base+j, base+j+1, top, top+j+1, top+j);
      }

      // At command distance, drop subpixel seams and hardware. Reuse the
      // same vertex buffer with fewer profile rows and every second spoke.
      if (height < .017 || !rings.some(r => Math.max(r[1],r[2]) >= .028)) return;
      const far = batch.distant;
      const corner = power < .5 ? 1 : 0;
      let prev = base;
      for (let row=1; row<rings.length; row++) {
        const start = base + row*n;
        if (start !== top && (corner || row%2)) continue;
        for (let i=corner; i<sides; i+=2) {
          const j = i+2 <= sides ? i+2 : corner;
          far.push(prev+i,start+i,prev+j,prev+j,start+i,start+j);
        }
        prev = start;
      }
      for (let i=corner+2; i<sides-2; i+=2) {
        far.push(base+corner,base+i,base+i+2,top+corner,top+i+2,top+i);
      }
    };
    const pad = (id, color, x, y, z, w, h, d, rotation) => {
      const a = h/2, b = Math.min(w,h,d)*.18;
      loft(id, color, x,y,z, [
        [-a,.41*w,.41*d,0,0,.75], [-a+b,w/2,d/2], [a-b,w/2,d/2], [a,.42*w,.42*d]
      ], 8, .35, rotation);
    };
    const link = (id, color, from, to, start, end = start, soft = false) => {
      const vector = new THREE.Vector3(to[0]-from[0],to[1]-from[1],to[2]-from[2]);
      const d = vector.length();
      const q = new THREE.Quaternion().setFromUnitVectors(up, vector.normalize());
      const rings = soft
        ? [[-start*.65,start*.48,start*.48], [0,start,start], [.33*d,start*1.06,start],
           [.62*d,end,end], [.72*d,end*.94,end*.94,0,0,.7], [.83*d,end*1.07,end*1.05],
           [d,end,end], [d+end*.52,end*.63,end*.66]]
        : [[0,start,start],[d,end,end]];
      loft(id, color, ...from, rings, soft ? 10 : 8, 1, q);
    };

    // A single set of patterns serves both legs. The outside pockets and
    // ankle hardware are mirrored by the rig. Coordinates are joint-relative.
    loft('thigh', cloth, 0,0,0, [
      [-.393,.055,.062],[-.349,.084,.088],[-.31,.088,.092],[-.292,.082,.079,0,.008,.67],
      [-.28,.091,.093],[-.24,.093,.096],[-.218,.087,.088,0,.003,.8],[-.184,.1,.11],
      [-.078,.102,.122],[-.02,.104,.116],[.054,.078,.086]
    ]);
    pad('thigh', webbing, .093,-.158,-.015, .064,.148,.119);
    pad('thigh', khaki, .103,-.12,-.015, .057,.055,.127);
    pad('thigh', rubber, .125,-.153,-.015, .021,.04,.028);
    loft('shin', cloth, 0,0,0, [
      [-.335,.067,.079],[-.256,.07,.082],[-.226,.081,.085],[-.21,.071,.075,0,0,.7],
      [-.195,.086,.09],[-.151,.08,.086,0,-.015],[-.091,.086,.091,0,-.013],
      [-.046,.08,.084,0,-.006,.76],[.004,.084,.085],[.046,.06,.051]
    ]);
    pad('shin', rubber, 0,-.036,0, .184,.046,.19);
    pad('shin', plate, 0,-.019,.063, .142,.15,.084, turn(-.19));
    loft('shin', steel, 0,-.014,.095, [
      [-.056,.029,.015],[-.034,.057,.023],[.026,.062,.029],[.049,.044,.014]
    ], 8,.66,turn(-.19));
    for (let i=0; i<2; i++) pad('shin', rubber,0,.006-i*.019,.122-i*.004,.077-i*.01,.008,.006);
    loft('shin', rubber, 0,0,0, [
      [-.38,.062,.075],[-.33,.072,.081],[-.32,.073,.087],[-.29,.078,.088],[-.277,.077,.089],[-.235,.087,.092],[-.218,.082,.09]
    ], 10, .77);
    loft('boot', 0x373634, 0,0,0, [
      [-.086,.082,.147,0,.054],[-.048,.081,.14,0,.052],[-.023,.078,.119,0,.033],
      [.004,.071,.084,0,.004],[.044,.068,.077],[.071,.063,.072]
    ], 12, .58);
    loft('boot', black, 0,0,0, [
      [-.106,.079,.142,0,.056],[-.095,.084,.149,0,.056],[-.072,.084,.149,0,.056],
      [-.066,.081,.147,0,.056]
    ], 12, .58);
    for (let j = 0; j < 3; j++) {
      const h = .039-.028*j, f = .088+.014*j;
      link('boot', webbing, [-.043,h,f], [.043,h-.026,f+.014], .006);
      link('boot', webbing, [.043,h,f], [-.043,h-.026,f+.014], .006);
    }

    // Layered vest, belt, strap keepers and a rolled top to the back pack.
    const width = heavy ? .222 : .198;
    loft('torso', cloth, 0,0,0, [
      [-.065,.164,.104],[.012,.192,.13],[.115,.173,.13],[.21,.177,.132],[.392,width,.137],[.448,.158,.11]
    ], 12, .81);
    loft('torso', engineer ? gold : plate, 0,0,0, [
      [.104,.179,.137],[.133,width*.97,.15],[.315,width,.176],[.38,width+.008,.165],[.447,.167,.137],[.465,.127,.114]
    ], 12, .61);
    loft('torso', rubber, 0,0,0, [[.021,.2,.151],[.094,.2,.15]], 12, .64);
    pad('torso', khaki, 0,.058,.152, .115,.061,.026);
    pad('torso', steel, 0,.058,.168, .066,.033,.018);
    pad('torso', heavy ? webbing : plate, 0,.258,-.201, .342,.376,heavy ? .234 : .167);
    pad('torso', team, 0,.415,-.208, .354,.108,.178);
    pad('torso', shade, 0,.25,heavy ? -.314 : -.292, .303,.196,.056);
    pad('torso', team, 0,.365,.169, .203,.069,.025);
    for (const s of [-1,1]) {
      pad('torso', engineer ? bone : webbing, .135*s,.318,.143, .06,.282,.044, turn(-.12,.39*s));
      pad('torso', khaki, .135*s,.39,.149, .071,.041,.042, turn(-.12,.4*s));
      pad('torso', rubber, .113*s,.427,-.197, .042,.115,.212);
      pad('torso', rubber, .112*s,.269,heavy ? -.335 : -.311, .037,.206,.028);
      pad('torso', bone, .047*s,.36,.185, .071,.016,.007, turn(0,0,s*.415));
      pad('torso', webbing, .178*s,.068,.084, .079,.123,.108, turn(0,s*.44));
      pad('torso', black, .178*s,.091,.096, .088,.037,.096, turn(0,s*.44));
    }
    for (let i=-1; i<=1; i++) {
      const x = i*.107;
      if (heavy) {
        link('torso', steel, [x,.116,.178], [x,.278,.178], .048);
        link('torso', gold, [x,.257,.178], [x,.29,.178], .044);
      } else {
        pad('torso', webbing, x,.201,.182, .098,.16,.083);
        pad('torso', engineer ? bone : khaki, x,.251,.189, .094,.054,.084);
        pad('torso', rubber, x,.215,.224, .036,.044,.012);
      }
    }
    if (engineer) {
      link('torso', black, [.14,.43,-.23], [.14,.887,-.25], .016,.007);
      link('torso', 0xff3246, [.14,.887,-.25], [.14,.923,-.252], .021);
    }
    loft('torso', rubber, 0,0,.027, [[.414,.118,.12],[.457,.141,.132],[.508,.133,.128],[.54,.088,.09]]);
    // Flexible neck and mask below a wraparound goggle gasket. Slope the
    // visor out at the brow and tint its lower edge like a sky reflection.
    loft('head', rubber, 0,0,0, [
      [-.035,.087,.096],[.039,.101,.112,0,.015],[.111,.121,.125,0,.016],[.205,.136,.151],[.259,.112,.124]
    ], 12, .81);
    // Concentric profiles keep a clean gap from gasket to lens at the
    // sides as well as across the bridge of the mask.
    loft('head', black, 0,0,.061, [
      [.087,.112,.12],[.097,.125,.126],[.183,.132,.128],[.199,.125,.121]
    ], 16, .73);
    loft('visor', engineer ? 0x68eaf7 : 0xffb84b, 0,0,.061, [
      [.102,.13,.133,0,0,.24],[.109,.132,.138,0,0,.46],[.132,.135,.142,0,0,.71],
      [.155,.138,.144,0,0,1.18],[.165,.138,.141,0,0,.88],[.174,.137,.137,0,0,.41]
    ], 16, .73);
    loft('head', steel, 0,0,.119, [
      [.014,.044,.034],[.046,.072,.057],[.089,.073,.064],[.108,.024,.066]
    ], 8, .68);
    for (let i = -1; i <= 1; i++) {
      pad('head', black, .026*i,.061,.18-.005*Math.abs(i), .012,.038,.009, turn(.15));
    }
    const shell = engineer ? 0xffbf25 : team;
    loft('head', plate, 0,0,-.004, [[.178,.164,.198],[.205,.171,.204]], 16);
    loft('head', shell, 0,0,-.007, [
      [.193,.17,.204],[.214,.167,.2],[.262,.155,.182],[.306,.123,.14],
      [.334,.078,.093],[.344,.035,.049]
    ], 16);
    if (engineer) {
      loft('head', shell, 0,0,.019, [[.181,.188,.216],[.202,.188,.216]], 16);
      pad('head', rubber, 0,.241,.185,.127,.068,.044,turn(-.37));
      pad('head', 0xb8ecff, 0,.246,.203,.094,.031,.018,turn(-.37));
    } else {
      // Brow plate, retention tabs and weather strip over the visor.
      pad('head', steel, 0,.236,.182,.09,.074,.026,turn(-.46));
      pad('head', black, 0,.243,.189,.063,.032,.019,turn(-.46));
      pad('head', khaki, 0,.217,.205,.043,.009,.01);
      loft('head', shade,0,0,-.007,[[.202,.17,.206],[.214,.169,.204]],16);
    }
    for (const s of [-1,1]) {
      const tab = heavy ? gold : engineer ? bone : steel;
      pad('head', rubber,s*.154,.232,-.014,.031,.048,.144);
      pad('head', tab,s*.17,.232,-.014,.014,.019,.109);
      pad('head', heavy ? gold : khaki,s*.135,.256,.082,.021,.05,.03,turn(0,s*.48));
      pad('head', rubber, .137*s,.133,-.015, .061,.156,.131);
      pad('head', engineer ? team : shade, .159*s,.131,-.019, .047,.11,.111);
      link('head', plate, [.173*s,.131,-.019], [.19*s,.131,-.019], .035);
      link('head', khaki, [.186*s,.131,-.019], [.193*s,.131,-.019], .012);
      link('head', black, [.079*s,.055,.107], [.124*s,.088,.072], .031);
    }

    // Both arms travel together around the line of the clavicles so that
    // the palms stay in contact with carried equipment throughout the run.
    for (const s of [-1,1]) {
      const shoulder = [s*.212,0,0];
      const elbow = [s*.247,rocket ? -.156 : -.212, s < 0 ? .133 : .054];
      const hand = engineer ? [s*.154,-.104,.342]
        : rocket ? (s > 0 ? [.273,.002,.259] : [.004,-.065,.25])
        : (s > 0 ? [.142,-.12,.25] : [.028,-.092,.398]);
      link('arms', cloth, shoulder, elbow, .086,.069,true);
      link('arms', cloth, elbow, hand, .074,.053,true);
      const cuff = hand.map((v,i) => .75*v+.25*elbow[i]);
      link('arms', rubber, cuff, hand, .062,.056);
      pad('arms', plate, elbow[0],elbow[1],elbow[2]-.04,.127,.115,.101);
      loft('arms', team, s*.238,-.017,0, [
        [-.109,.089,.11,0,0,.42],[-.075,.101,.121],[-.065,.097,.119,0,0,.44],
        [-.063,.106,.127],[-.021,.113,.13],[.031,.104,.115],[.071,.072,.08],[.081,.039,.051]
      ], 12, .85, turn(0,0,s*.24));
      pad('arms', plate, .351*s,-.018,.002, .014,.057,.086, turn(0,0,s*.24));
      for (const chevron of [-1,1]) {
        pad('arms', heavy ? gold : bone,.359*s,-.018,.016*chevron, .008,.012,.037, turn(chevron*.49,0,s*.24));
      }
      const [x,y,z] = hand;
      pad('arms', rubber,x,y,z, .104,.112,.123, turn(.23,s*.31));
      link('arms', webbing, [x-s*.032,y+.022,z-.029], [x-s*.048,y+.05,z+.031], .021);
      for (let j=-1; j<=1; j++) {
        link('arms', steel, [x-s*.031,y+j*.028,z+.051], [x+s*.028,y+j*.028,z+.059], .014);
      }
    }
    if (engineer) {
      pad('arms', black, 0,-.102,.338, .322,.047,.201, turn(-.46));
      pad('arms', steel, 0,-.131,.354, .218,.013,.121, turn(-.46));
      pad('arms', 0x59eaf4, 0,-.14,.358, .061,.011,.021, turn(-.46));
      pad('arms', 0x348692, 0,-.075,.329, .264,.009,.163, turn(-.46));
      for (let i=0; i<4; i++) {
        pad('arms', 0x98ffed, -.031,-.092+i*.015,.277+i*.03, .146-i*.023,.006,.012, turn(-.46));
      }
    } else if (rocket) {
      link('arms', plate, [.292,.184,-.492], [.292,.184,.562], .105,.102);
      for (const z of [-.5,-.328,.29,.5]) {
        link('arms', black, [.292,.184,z], [.292,.184,z+.055], .119);
      }
      link('arms', 0xeb5c36, [.292,.184,.552], [.292,.184,.771], .09,.014);
      pad('arms', steel, .283,.051,.25, .076,.172,.109);
      pad('arms', webbing, .14,-.041,.255, .233,.055,.088);
    } else {
      const end = heavy ? .679 : .799;
      pad('arms', plate, .097,-.061,.256, .115,.139,.458);
      pad('arms', black, .113,-.137,.249, .062,.111,.081);
      pad('arms', steel, .096,.013,.294, .068,.026,.213);
      link('arms', black, [.097,-.039,.397], [.097,-.039,end], heavy ? .07 : .031);
      if (heavy) link('arms', steel, [-.008,-.109,.271], [.209,-.109,.271], .114);
      const band = heavy ? gold : steel;
      const r = heavy ? .077 : .043;
      link('arms', plate, [.097,-.039,end-.074],[.097,-.039,end+.01],r);
      link('arms', black, [.097,-.039,end+.01],[.097,-.039,end+.019],r*.69);
      link('arms', band, [.097,-.039,end-.071],[.097,-.039,end-.058],r+.003);
      if (heavy) {
        link('arms', gold, [.097,-.039,.432],[.097,-.039,.456],.078);
      } else {
        pad('arms', shade, .097,-.048,.426, .118,.12,.13);
      }
    }

    // Cache only immutable attribute data. New soldiers have independent
    // materials, scene nodes and GPU buffers that can be disposed normally.
    const result = {};
    for (const [key, batch] of Object.entries(parts)) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(batch.position, 3));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(batch.color, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(batch.uv, 2));
      geometry.setIndex(batch.index);
      geometry.computeVertexNormals();
      const normal = geometry.getAttribute('normal');
      const mate = new THREE.Vector3();
      for (let i=0; i<batch.seams.length; i+=2) {
        const a = batch.seams[i], b = batch.seams[i+1];
        point.fromBufferAttribute(normal,a).add(mate.fromBufferAttribute(normal,b)).normalize();
        normal.setXYZ(a,point.x,point.y,point.z);
        normal.setXYZ(b,point.x,point.y,point.z);
      }
      const index = new Uint16Array(batch.index.length + batch.distant.length);
      index.set(batch.index);
      index.set(batch.distant,batch.index.length);
      result[key] = {
        position: geometry.attributes.position.array, color: geometry.attributes.color.array,
        uv: geometry.attributes.uv.array, normal: normal.array, index, fullCount:batch.index.length
      };
      geometry.dispose();
    }
    return result;
  }

  static rigInfantry(type, faction) {
    const group = new THREE.Group(), colors = this.getFactionColors(faction);
    const data = group.userData;
    const cache = this.uniformPatterns ||= new Map();
    const key = type + ':' + colors.primary;
    if (!cache.has(key)) cache.set(key, this.infantryPattern(type, colors));
    const patterns = cache.get(key), pieces = {};
    const kit = new THREE.MeshPhongMaterial({
      map: this.infantryFabric(), vertexColors:true, specular:0x171a17, shininess:15
    });
    const lens = new THREE.MeshPhongMaterial({
      vertexColors:true, specular:0xfffdf3, shininess:54,
      emissive:type === 'engineer' ? 0x0e444c : 0x562203
    });
    const part = (name, parent, x, y, z) => {
      if (!pieces[name]) {
        const g = new THREE.BufferGeometry(), pattern = patterns[name];
        for (const attr of ['position','color','normal','uv']) {
          g.setAttribute(attr, new THREE.BufferAttribute(pattern[attr], attr === 'uv' ? 2 : 3));
        }
        g.setIndex(new THREE.BufferAttribute(pattern.index, 1));
        g.userData.fullCount = pattern.fullCount;
        g.setDrawRange(0,pattern.fullCount);
        pieces[name] = g;
      }
      const mesh = new THREE.Mesh(pieces[name], name === 'visor' ? lens : kit);
      mesh.position.set(x,y,z);
      mesh.castShadow = mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };
    data.type = type;
    data.isEngineer = type === 'engineer';
    group.scale.setScalar(data.isEngineer ? 1.25 : 1.3);
    data.hips = new THREE.Group();
    group.add(data.hips);
    data.hips.position.y = .798;
    data.upper = part('torso',data.hips,0,0,0);
    data.head = part('head',data.upper,0,.485,.034);
    part('visor',data.head,0,0,0);
    data.arms = part('arms',data.upper,0,.398,.009);
    if (!data.isEngineer) {
      data.gunGroup = data.arms;
      data.muzzlePos = new THREE.Object3D();
      if (type === 'rocket_launcher') data.muzzlePos.position.set(.292,.184,.771);
      else data.muzzlePos.position.set(.097,-.039,type === 'grenadier' ? .679 : .799);
      data.arms.add(data.muzzlePos);
    }
    data.legs = [-1,1].map(side => {
      const thigh = part('thigh',data.hips,side*.113,0,0);
      const shin = part('shin',thigh,0,-.365,0);
      const boot = part('boot',shin,0,-.365,0);
      thigh.scale.x = side;
      thigh.rotation.order = 'ZXY';
      boot.rotation.order = 'XZY';
      return {thigh,shin,boot,side};
    });
    data.leftLeg = data.legs[0].thigh;
    data.rightLeg = data.legs[1].thigh;
    data.kitParts = Object.values(pieces);
    data.distant = false;
    this.poseInfantry(data,0,0,0,0,0);
    return group;
  }

  static infantryDetail(data, distanceSq) {
    // Hysteresis keeps the draw range stable during small camera movements.
    const distant = distanceSq > (data.distant ? 36*36 : 40*40);
    if (distant === data.distant) return;
    data.distant = distant;
    for (const geometry of data.kitParts) {
      const count = geometry.userData.fullCount;
      if (distant) geometry.setDrawRange(count,geometry.index.count-count);
      else geometry.setDrawRange(0,count);
    }
  }

  // Analytic two-bone leg solve. During each contact the planted ankle
  // travels backwards at ground speed. In flight the heel lifts first, the
  // knee drives forward, then the boot levels out ahead of touchdown.
  static poseInfantry(data, time, phase, drive, kick, focus) {
    const stride = Math.sin(phase), sway = stride * drive;
    const breathe = Math.sin(time*2.75);
    const rest = 1-drive;
    const glance = rest * (1-focus);
    const tablet = data.isEngineer ? (.5+.5*Math.sin(time*1.77))*glance : 0;
    const shoulder = data.type === 'rocket_launcher';
    const pelvis = .798*rest + (.72+.058*stride*stride)*drive - .025*kick - .031*focus;
    data.hips.position.y = pelvis;
    data.upper.position.y = .008*breathe-.014*kick;
    data.upper.rotation.set(.075+.11*drive-.104*kick+.08*focus,
      -.12*rest-.139*sway+.029*Math.sin(time*1.56)*glance, .044*drive*Math.cos(phase));
    data.head.rotation.x = .015*breathe-.095*drive+.26*tablet-.062*focus;
    data.head.rotation.y = .12*rest+.096*sway+.33*Math.sin(time*1.19)*Math.cos(time*.54)*glance;
    data.arms.rotation.x = (shoulder ? 0 : .087)*glance+.063*sway-.116*kick-.113*focus-.19*tablet;
    data.arms.rotation.y = .075*sway-.13*tablet+.112*focus;
    for (const leg of data.legs) {
      const contact = .815;
      const p = (phase+contact+(leg.side>0 ? Math.PI : 0)) % (Math.PI*2) - contact;
      let z = -.36*p, lift = 0, pitch = 0;
      if (p > contact) {
        const u = Math.PI * (p-contact) / (2*Math.PI-2*contact);
        const a = Math.cos(u), b = Math.sin(u);
        z = -.36*contact*a - .24*a*b;
        lift = b*(.22+.106*a)*drive;
        pitch = b*(.476+.73*a)*drive;
      }
      const extension = z*drive-.116*leg.side*rest;
      const spread = .116*rest;
      const drop = (pelvis - .106 - lift)/Math.cos(spread);
      const bend = Math.acos(Math.min(1, Math.sqrt(drop*drop + extension*extension)/.73));
      const angle = Math.atan2(-extension, drop);
      leg.thigh.rotation.x = angle - bend;
      leg.thigh.rotation.z = spread * leg.side;
      leg.shin.rotation.x = 2*bend;
      leg.boot.rotation.x = pitch - angle - bend;
      leg.boot.rotation.y = .088*rest;
      leg.boot.rotation.z = -spread;
    }
  }

  static chassis(type,scale) {
    const root = new THREE.Group(), body = new THREE.Group();
    root.add(body);
    root.scale.setScalar(scale);
    root.userData = {type,body};
    return root;
  }

  static radioWhip(root,mount,x,y,z,h) {
    const mast = new THREE.Group();
    mast.position.set(x,y,z);
    const {rod} = this.vehicleParts(mast);
    rod(0x171d22,0,.05,0,.044,.1,'y',.028,8);
    rod(0x38434c,0,h/2,0,.015,h,'y',.007,6);
    rod(0xe8c85d,0,h,0,.016,.065,'y',.016,6);
    root.userData.antenna = mast;
    mount.add(mast);
  }

  static mountTurret(root,y,z,muzzleY,muzzleZ) {
    const turret = new THREE.Group();
    turret.position.set(0,y,z);
    const muzzlePos = new THREE.Object3D();
    muzzlePos.position.set(0,muzzleY,muzzleZ);
    turret.add(muzzlePos);
    root.userData.body.add(turret);
    Object.assign(root.userData,{turret,muzzlePos});
    return turret;
  }

  static fenders(body,color,x,w,y,span,offsets=[0]) {
    const {shell,boxes,rod,mesh} = this.vehicleParts(body);
    const bolts = [], covers = [], lights = [], trim = [];
    for (const offset of offsets) {
      for (const side of [-1,1]) {
        const sx = x*side, edge = (x+w)*side;
        const length = span*.25, end = span*.5;
        shell([[y,w,-end,end,.065],[y+.113,w,-end+.05,end-.07,.07],
          [y+.16,w-.035,-end+.1,end-.14,.055]],0x52626b,sx,0,offset);
        for (let i = 0; i < 4; i++) {
          const z = offset+(i-1.5)*length;
          const plate = i === 1 || i === 2 ? color : 0x687773;
          shell([[-.125,.041,-length*.45,length*.45,.028],[.095,.063,-length*.48,length*.48,.029],
            [.145,.036,-length*.43,length*.43,.018]],plate,edge,y,z);
          for (const k of [-1,1]) {
            bolts.push(new THREE.CylinderGeometry(.023,.029,.024,6)
              .rotateZ(-side*Math.PI/2).translate(edge+side*.061,y+.057,z+length*.33*k));
            if (i === 2) trim.push([.012,.168,.038,edge+side*.061,y-.011,z+.053*k,k*.61,0,-side*.1]);
          }
          covers.push([w*1.56,.017,.026,sx,y+.165,z+length*.31]);
        }
        const front = offset+end;
        if (offset >= 0) {
          rod(0x242d30,sx,y+.087,front-.078,.097,.187,'z',.092,10);
          rod(0xa4afb0,sx,y+.087,front+.016,.084,.022,'z',.083);
          lights.push(new THREE.CylinderGeometry(.066,.066,.028,10).rotateX(Math.PI/2).translate(sx,y+.087,front+.016));
          for (const k of [-1,1]) covers.push([.019,.137,.022,sx+k*.026,y+.087,front+.041]);
        }
        if (offset <= 0) boxes([[w,.089,.045,sx,y+.068,offset-end+.016]],0xca342a);
      }
    }
    mesh(ModelGeometry.merge(bolts),0xa4afb0);
    boxes(covers,0x283437);
    boxes(trim,0xe4e6dc);
    mesh(ModelGeometry.merge(lights),new THREE.MeshBasicMaterial({color:0xffefc2}));
  }

  static engineGrille(body,w,y,z,count) {
    const {boxes} = this.vehicleParts(body);
    const ribs = [];
    boxes([[w,.04,.067*count,0,y,z]],0x171d22);
    for (let i = 0; i < count; i++) ribs.push([w*.93,.03,.031,0,y+.029,z+.067*(i-(count-1)/2),-.45]);
    boxes(ribs,0x718181);
  }

  // --- 1. Machine Gunner (Infantry) ---
  static createMachineGunner(faction = 'player') {
    return this.rigInfantry('machine_gunner', faction);
  }

  // --- 2. Grenadier (Infantry) ---
  static createGrenadier(faction = 'player') {
    return this.rigInfantry('grenadier', faction);
  }

  // --- 3. Rocket Launcher (Infantry) ---
  static createRocketLauncher(faction = 'player') {
    return this.rigInfantry('rocket_launcher', faction);
  }

  // --- 4. Light Tracks and 6. Battle Tank ---
  static createLightTracks(faction = 'player') {
    return this.trackedVehicle(faction,false);
  }

  static createBattleTank(faction = 'player') {
    return this.trackedVehicle(faction,true);
  }

  static trackedVehicle(faction,heavy) {
    const {primary,secondary} = this.getFactionColors(faction);
    const root = this.chassis(heavy ? 'battle_tank' : 'light_tracks', heavy ? 1.3 : 1.4);
    const body = root.userData.body;
    const {shell,boxes,rod,brace,mesh} = this.vehicleParts(body);
    const steel = 0x52626b, dark = 0x273238, hull = 0x64716a, ivory = 0xe2e5d9;
    const x = heavy ? 1.02 : .727;
    const width = heavy ? .529 : .396;
    const h = heavy ? .675 : .497;
    const span = heavy ? 3.48 : 2.46;
    this.crawler(root,x,width,h,span,heavy ? 6 : 5);
    this.fenders(body,primary,x,width*.514,h+.036,span*.87);
    // Counter-sloped belly and nose planes with a planed top deck.
    const deck = h+.263, end = span/2;
    shell([[.178,x*.77,-end+.29,end-.37,.089,.18],
      [h-.061,x*.95,-end+.104,end-.037,.09,.22],
      [h+.056,x+.061,-end+.125,end-.081,.105,.24],
      [deck,x-.12,-end+.226,end-.579,.117,.23]],hull);
    this.engineGrille(body,x*.97,deck,-end+.472,heavy ? 7 : 5);
    for (const s of [-1,1]) {
      boxes([[.127,.024,.539,s*x*.57,h+.161,end-.322,.394],
        [.13,.028,span*.46,s*x*.804,deck,-.172]],primary);
      // Field identification and two inverted U-shaped tie-downs.
      mesh(new THREE.BoxGeometry(x*.35,.012,.073).rotateY(.46*s).rotateX(.394),
        ivory,s*x*.155,h+.167,end-.34);
      const a = x*.73*s;
      brace(steel,.026,[a,h-.038,end-.091],[a,h+.07,end-.008]);
      brace(steel,.026,[a,h+.07,end-.008],[a+.102*s,h+.07,end-.008]);
      brace(steel,.026,[a+.102*s,h+.07,end-.008],[a+.102*s,h-.038,end-.132]);
      rod(dark,s*x*.71,deck+.009,-end+.43,.067,.21,'y',.059,8);
    }
    const turret = this.mountTurret(root,deck+.084,heavy ? -.072 : .038,.118,heavy ? 2.894 : 1.221);
    const t = this.vehicleParts(turret);
    const r = heavy ? .703 : .471, top = heavy ? .405 : .314;
    t.rod(dark,0,-.046,0,r*.89,.115,'y',r*.92,20);
    t.rod(steel,0,.014,0,r*.93,.043,'y',r*.93,20);
    if (heavy) {
      t.shell([[0,.566,-.919,.789,.139,.202],[.166,.78,-.969,.957,.186,.347],
        [.349,.649,-.912,.726,.165,.295],[top,.538,-.774,.546,.119,.209]],0x566663);
      for (const s of [-1,1]) {
        t.shell([[.059,.095,-.693,.315,.054],[.188,.164,-.787,.603,.079,.132],
          [.309,.12,-.618,.476,.048]],secondary,s*.642,0,0);
        t.boxes([[.168,.025,.89,s*.472,.389,-.235,0,0,-s*.392],
          [.197,.248,.255,s*.502,.22,-.929]],primary);
        for (let i=0;i<3;i++) t.boxes([[.042,.076,.157,s*.796,.201,-.471+i*.256]],steel);
        t.brace(0xa4afb0,.019,[s*.526,.42,-.558],[s*.526,.42,-.25]);
        for (const z of [-.558,-.25]) t.brace(steel,.021,[s*.526,.34,z],[s*.526,.42,z]);
        t.boxes([[.039,.102,.068,s*.799,.176,.192,0,0,-.31*s],
          [.039,.102,.068,s*.799,.176,.288,0,0,-.31*s]],ivory);
      }
      // A rolled tarp strapped to the basket breaks the flat rear silhouette.
      t.rod(0x657155,0,.304,-.952,.128,.75,'x',.125,12);
      for (const s of [-1,1]) t.rod(dark,.239*s,.304,-.952,.133,.059,'x');
      t.rod(dark,0,.118,.83,.203,.438,'x',.203,14);
      t.rod(steel,0,.118,1.241,.17,.597,'z',.137);
      t.rod(dark,0,.118,2.169,.114,1.383,'z',.08);
      t.rod(steel,0,.118,1.894,.145,.311,'z',.139);
      t.rod(0xa4afb0,0,.118,2.342,.104,.066,'z');
      t.rod(steel,0,.118,2.771,.113,.233,'z',.131);
      t.rod(0x11181e,0,.118,2.888,.079,.012,'z');
    } else {
      t.rod(hull,0,.11,0,.48,.194,'y',.515,14);
      t.rod(primary,0,.248,0,.518,.101,'y',.432,14);
      t.rod(steel,0,.3,0,.429,.027,'y',.41,14);
      for (const s of [-1,1]) {
        t.rod(dark,s*.173,.118,.706,.069,.975,'z',.05);
        t.rod(steel,s*.173,.118,.476,.124,.359,'z',.092);
        t.rod(steel,s*.173,.118,1.146,.075,.148,'z');
        t.rod(0x11181e,s*.173,.118,1.22,.043,.01,'z');
      }
    }
    // Raised hatch, handles, contrasting roof arrow and radio pivot.
    const cx = .322*r, cz = -.473*r;
    t.rod(dark,cx,top,cz,.386*r,.078,'y',.357*r,16);
    t.rod(primary,cx,top+.058,cz,.322*r,.052,'y',.29*r,16);
    t.brace(0xa4afb0,.017,[cx-.067,top+.093,cz],[cx+.067,top+.093,cz]);
    t.boxes([[.128,.128,.187,-.344*r,top+.041,-.355*r]],dark);
    t.boxes([[.096,.054,.032,-.344*r,top+.058,-.252*r]],0x46bad2);
    for (const s of [-1,1]) {
      t.boxes([[.56*r,.027,.104,s*.244*r,top+.011,.374*r,0,s*.5]],ivory);
    }
    this.radioWhip(root,turret,-.54*r,top-.028,-.53*r,heavy ? .848 : .613);
    return ModelGeometry.finish(root,1.52);
  }

  // --- 5. 4x4 Gunner ---
  static create4x4Gunner(faction = 'player') {
    const {primary,secondary} = this.getFactionColors(faction);
    const root = this.chassis('4x4_gunner',1.35);
    const body = root.userData.body;
    const {shell,boxes,rod,brace,mesh} = this.vehicleParts(body);
    const dark = 0x263138, trim = 0xa4afb0;
    root.userData.wheels = this.roadWheels(root,.784,.394,[-.871,.858],.368,.35,true);
    shell([[.251,.467,-1.166,1.15,.135],[.461,.609,-1.285,1.303,.097],
      [.73,.604,-1.248,1.248,.088],[.808,.549,-1.177,1.056,.057]],primary);
    // Wraparound windshield, door pillars, kick rails, front and rear arches.
    shell([[.788,.574,-.892,.624,.081],[1.223,.489,-.761,.282,.103]],this.canopyGlass());
    shell([[1.205,.535,-.797,.331,.081],[1.266,.576,-.82,.36,.089],
      [1.312,.483,-.758,.301,.063]],secondary);
    for (const s of [-1,1]) {
      for (const z of [-.871,.858]) {
        shell([[.786,.212,-.434,.434,.061],[.871,.17,-.271,.271,.049]],
          dark,s*.789,0,z);
        if (s === 1) rod(dark,0,.386,z,.087,1.45,'x');
        for (const k of [-1,1]) {
          boxes([[.35,.072,.288,s*.765,.698,z+.419*k,k*.919]],dark);
        }
      }
      const x = s*.549;
      brace(dark,.044,[x,.757,.614],[s*.465,1.226,.282]);
      brace(dark,.054,[x,.763,-.837],[s*.468,1.224,-.719]);
      brace(secondary,.05,[s*.571,.789,-.202],[s*.49,1.217,-.202]);
      brace(trim,.036,[s*.687,.323,-.479],[s*.687,.323,.468]);
      brace(dark,.027,[x,.857,.387],[s*.722,.934,.377]);
      brace(dark,.013,[s*.354,.813,.628],[s*.213,.907,.545]);
      brace(dark,.018,[s*.047,.91,.547],[s*.407,.91,.547]);
      boxes([[.142,.112,.062,s*.735,.975,.378],[.035,.269,.788,s*.603,.581,0],
        [.122,.043,.508,s*.354,.796,.931]],dark);
      boxes([[.117,.086,.021,s*.735,.975,.343],
        [.021,.164,.047,s*.641,.596,.111,.55],[.021,.164,.047,s*.641,.596,.022,-.55]],0xe3e2ce);
      boxes([[.023,.208,.718,s*.623,.595,0]],secondary);
      boxes([[.023,.035,.136,s*.64,.67,-.194]],trim);
      rod(dark,s*.409,.6,1.26,.133,.128,'z');
      rod(new THREE.MeshBasicMaterial({color:0xffe9ae}),s*.409,.6,1.324,.089,.016,'z');
    }
    const vanes = [];
    for (let i = -3; i <= 3; i++) vanes.push([.038,.207,.057,i*.069,.569,1.297]);
    boxes(vanes,0x171d22);
    for (const s of [-1,1]) {
      mesh(new THREE.BoxGeometry(.134,.012,.053).rotateY(.483*s).rotateX(.386),trim,s*.054,.764,1.175);
    }
    brace(dark,.054,[-.694,.404,1.324],[.694,.404,1.324]);
    brace(trim,.024,[-.535,.859,1.151],[.535,.859,1.151]);
    for (const s of [-1,1]) brace(dark,.042,[s*.512,.391,1.321],[s*.512,.859,1.151]);
    rod(0x171d22,0,.823,-1.207,.361,.29,'z',.361,16);
    rod(trim,0,.823,-1.359,.216,.033,'z');
    this.radioWhip(root,body,-.425,.78,-1.062,.911);
    const turret = this.mountTurret(root,1.34,-.202,.181,.982);
    const t = this.vehicleParts(turret);
    t.rod(dark,0,.042,0,.219,.165,'y',.118);
    t.shell([[.089,.232,-.228,.246,.091],[.29,.178,-.176,.165,.088]],primary);
    t.rod(dark,0,.181,.531,.065,.834,'z',.038);
    t.rod(0x52626b,0,.181,.878,.072,.198,'z');
    t.rod(0x11181e,0,.181,.977,.047,.012,'z');
    t.boxes([[.246,.038,.193,0,.297,-.021]],dark);
    return ModelGeometry.finish(root,1.34);
  }

  // --- 7. Ore Harvester ---
  static createOreHarvester(faction = 'player') {
    const {primary} = this.getFactionColors(faction);
    const root = this.chassis('harvester',1.2);
    const body = root.userData.body;
    const {shell,boxes,rod,brace} = this.vehicleParts(body);
    const dark = 0x343d40, steel = 0x52626b, yellow = 0xeaa223, ivory = 0xfdf3d4;
    this.crawler(root,1.135,.634,.784,3.56,6);
    this.fenders(body,yellow,1.135,.325,.821,3.231);
    shell([[.268,.86,-1.54,1.469,.149],[.883,.951,-1.668,1.705,.157],
      [1.03,.83,-1.598,1.556,.145]],yellow);
    shell([[1,.812,.512,1.56,.142],[1.19,.742,.513,1.732,.116]],dark);
    shell([[1.191,.716,.527,1.716,.102],[1.765,.641,.558,1.428,.094]],this.canopyGlass());
    shell([[1.746,.745,.501,1.55,.093],[1.85,.704,.522,1.483,.08]],primary);
    brace(dark,.037,[0,1.162,1.734],[0,1.763,1.434]);
    for (const s of [-1,1]) {
      brace(yellow,.057,[s*.648,1.171,1.678],[s*.555,1.761,1.42]);
      brace(yellow,.041,[s*.711,1.159,.73],[s*.647,1.783,.754]);
      brace(dark,.015,[s*.538,1.184,1.742],[s*.264,1.293,1.683]);
      brace(dark,.021,[s*.071,1.293,1.683],[s*.521,1.293,1.683]);
      brace(steel,.032,[s*.664,1.572,1.444],[s*.884,1.529,1.538]);
      boxes([[.139,.208,.065,s*.891,1.502,1.528]],dark);
      boxes([[.175,.052,.062,s*.557,1.791,1.549]],ivory);
      brace(yellow,.024,[s*1.131,.953,.459],[s*1.131,1.288,.459]);
      brace(yellow,.024,[s*1.131,.953,1.398],[s*1.131,1.288,1.398]);
      brace(yellow,.024,[s*1.131,1.288,.459],[s*1.131,1.288,1.398]);
      brace(dark,.068,[s*.872,1.111,.591],[s*.872,1.61,.591]);
      brace(steel,.046,[s*.872,1.61,.591],[s*.872,1.665,.492]);
      boxes([[.089,.025,.708,s*.483,1.851,.971]],ivory);
      brace(steel,.078,[s*1.165,.768,1.526],[s*1.226,.471,2.074]);
      brace(yellow,.056,[s*1.138,.893,1.486],[s*1.201,.501,2.072]);
    }
    this.engineGrille(body,.571,1.85,.968,7);
    rod(dark,.572,1.877,.768,.104,.051);
    const beacon = rod(new THREE.MeshBasicMaterial({color:0xffb223,transparent:true,opacity:.85}),
      .572,1.963,.768,.087,.133,'y',.071);
    // Helical picks interleave across the drum. Pin the axle at local origin.
    const drill = new THREE.Group();
    drill.position.set(0,.462,2.073);
    const drum = this.vehicleParts(drill);
    drum.rod(dark,0,0,0,.312,2.218,'x',.312,18);
    for (const s of [-1,1]) {
      drum.rod(yellow,1.093*s,0,0,.394,.118,'x',.394,16);
      drum.rod(dark,1.149*s,0,0,.3,.029,'x',.3,16);
      drum.rod(steel,1.186*s,0,0,.174,.15,'x');
      for (let i=0; i<6; i++) {
        const a = Math.PI*i/3;
        drum.rod(0xa4afb0,1.17*s,.239*Math.cos(a),.239*Math.sin(a),.029,.029,'x',.028,6);
      }
    }
    const teeth = [];
    for (let col = -5; col <= 5; col++) for (let i = 0; i < 6; i++) {
      const a = Math.PI*i/3+.28*Math.abs(col);
      teeth.push([.129,.137,.083,col*.19,.359*Math.cos(a),.359*Math.sin(a),a+.31]);
    }
    drum.boxes(teeth,0xa4afb0);
    body.add(drill);
    // Open dump bed pivots about the tailgate, taking the cargo with it.
    const hopper = new THREE.Group();
    hopper.position.set(0,1.038,-1.546);
    const bed = this.vehicleParts(hopper);
    bed.boxes([[1.718,.09,1.913,0,.051,.958]],dark);
    for (const s of [-1,1]) {
      bed.boxes([[.117,.782,1.919,s*.925,.394,.958,0,0,-s*.296],
        [.161,.077,2.126,s*1.027,.754,.933]],yellow);
      const ribs = [];
      for (let i = 0; i < 4; i++) ribs.push([.083,.651,.083,s*1.011,.399,.194+i*.507,0,0,-s*.295]);
      bed.boxes(ribs,primary);
    }
    for (const s of [-1,1]) bed.boxes([[1.916,.761,.11,0,.38,.958+s*.926,s*.113]],yellow);
    const cargo = [];
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
      const y = .622 + .241*Math.cos(i*.816)*Math.cos(j*.936);
      cargo.push(new THREE.IcosahedronGeometry(.286,0).scale(1,y*1.96,1).rotateY(i*.477+j*.829)
        .translate(.334*i,.461*y,.341*j));
    }
    const oreCargo = new THREE.Mesh(ModelGeometry.merge(cargo),new THREE.MeshStandardMaterial({
      color:0xffb128, emissive:0xb46403, emissiveIntensity:.4, roughness:.36, metalness:.19
    }));
    oreCargo.position.set(0,.105,.954);
    oreCargo.scale.set(.9,.1,.9);
    oreCargo.visible = false;
    hopper.add(oreCargo);
    body.add(hopper);
    Object.assign(root.userData,{drill,hopper,oreCargo,beacon});
    return ModelGeometry.finish(root,1.614);
  }

  // Aircraft are lofted through elliptical cross-sections along the flight
  // axis. Shared vertex normals preserve the curve as the aircraft banks.
  static airframe(stations, sides=16) {
    const points = [], faces = [];
    for (const [z,w,h,center] of stations) {
      const i = points.length/3;
      for (let j = 0; j < sides; j++) {
        const a = j*Math.PI*2/sides;
        points.push(w*Math.cos(a),center+h*Math.sin(a),z);
        if (!i) continue;
        const k = i+j, n = i + (j+1)%sides;
        faces.push(k-sides,n-sides,k, k,n-sides,n);
      }
    }
    const last = points.length/3 - sides;
    for (let j = 1; j < sides-1; j++) faces.push(0,j+1,j, last,last+j,last+j+1);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
    geometry.setIndex(faces);
    geometry.computeVertexNormals();
    return geometry;
  }

  static wing(plan,thickness,bevel=.012) {
    const shape = new THREE.Shape(plan.map(([x,z]) => new THREE.Vector2(x,z)));
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth:thickness,bevelEnabled:!!bevel,bevelThickness:bevel,bevelSize:bevel,bevelSegments:1
    });
    return geo.translate(0,0,-thickness*.5).rotateX(Math.PI/2);
  }

  // --- 8. Attack Chopper ---
  static createHelicopter(faction = 'player') {
    const {primary,secondary} = this.getFactionColors(faction);
    const group = new THREE.Group();
    const {mesh,rod,brace} = this.vehicleParts(group);
    const steel = 0x52626b, alloy = 0xa4afb0, dark = 0x263136, amber = 0xffb72d, ivory = 0xf4edcf;
    mesh(this.airframe([[-1.53,.155,.181,.155],[-1.18,.362,.319,.081],
      [-.737,.568,.502,.007],[-.181,.613,.603,-.026],[.426,.57,.485,-.119],
      [1.07,.425,.353,-.2],[1.494,.291,.207,-.225],[1.661,.119,.105,-.203],
      [1.695,.031,.023,-.175]]),0x435251);
    // The canopy frame follows the glass rather than cutting into the cabin.
    const canopy = [[-.065,.479,.331,.213],[.284,.572,.456,.19],[.794,.539,.439,.108],
      [1.247,.447,.382,-.016],[1.512,.282,.241,-.088],[1.583,.166,.103,-.103]];
    mesh(this.airframe(canopy),this.canopyGlass());
    const frames = [];
    for (const i of [1,3]) {
      const [z,w,h,y] = canopy[i];
      frames.push(new THREE.TorusGeometry(1,.06,5,16).scale(w,h,w).translate(0,y,z));
    }
    mesh(ModelGeometry.merge(frames),dark);
    for (let i=1; i<canopy.length; i++) {
      const a = canopy[i-1], b = canopy[i];
      brace(steel,.034,[0,a[2]+a[3],a[0]],[0,b[2]+b[3],b[0]]);
    }
    // Tail boom, banding, swept stabilizers and anti-torque rotor.
    mesh(this.airframe([[-3.367,.092,.112,.396],[-2.957,.104,.126,.344],
      [-1.163,.24,.256,.079]],12),primary);
    for (const z of [-2.743,-2.547]) rod(ivory,0,.344-(z+2.957)*.147,z,.148,.077,'z',.162);
    mesh(this.wing([[0,-2.936],[.823,-3.607],[.909,-3.355],[.091,-2.766],[-.356,-2.976],
      [-.368,-3.184]],.091).rotateZ(Math.PI/2),secondary,0,.249,0);
    mesh(this.wing([[0,-2.407],[.843,-2.814],[.779,-3.022],[-.779,-3.022],[-.843,-2.814]],.054),steel,0,.363,0);
    const tailRotor = new THREE.Group();
    tailRotor.position.set(-.137,.899,-3.321);
    group.add(tailRotor);
    const tail = this.vehicleParts(tailRotor);
    tail.rod(dark,0,0,0,.071,.166,'x');
    for (let i=0; i<3; i++) {
      const a = i*2*Math.PI/3;
      tail.mesh(this.wing([[.036,-.042],[.423,-.077],[.443,.004],[.031,.034]],.021,0)
        .rotateZ(Math.PI/2).rotateX(a),dark);
      tail.mesh(new THREE.BoxGeometry(.023,.043,.077).translate(0,.395,-.035).rotateX(a),amber);
    }
    const skids = [];
    for (const s of [-1,1]) {
      const x = s*.566;
      mesh(this.airframe([[-1.227,.123,.135,.174],[-.674,.239,.237,.277],
        [-.294,.222,.217,.268],[.019,.175,.183,.236]],12),primary,x);
      rod(steel,x,.239,.029,.187,.143,'z',.165);
      rod(0x171d22,x,.239,.102,.138,.019,'z',.14);
      rod(dark,x,.167,-1.216,.143,.298,'z',.159);
      rod(alloy,x,.167,-1.36,.153,.064,'z');
      rod(0x171d22,x,.167,-1.388,.12,.028,'z');
      const curve = new THREE.CatmullRomCurve3([[-1.191,-.726],[-.912,-.791],[.839,-.791],[1.088,-.738],
        [1.296,-.607]].map(([z,y])=>new THREE.Vector3(s*.681,y,z)));
      skids.push(new THREE.TubeGeometry(curve,12,.049,7));
      for (const z of [-.708,.684]) brace(steel,.044,[s*.287,-.286,z-.128],[s*.677,-.789,z]);
      mesh(this.wing([[.377*s,.466],[1.22*s,.193],[1.168*s,-.107],[s*.382,-.126]],.062),secondary,0,-.149);
      rod(steel,s*.935,-.26,.192,.127,.946,'z',.146);
      rod(dark,s*.935,-.26,.711,.131,.162,'z',.092);
      rod(primary,s*.935,-.26,.524,.149,.084,'z');
      brace(primary,.044,[x,-.167,.234],[s*.443,-.291,1.127]);
    }
    mesh(ModelGeometry.merge(skids),dark);
    rod(dark,0,.612,-.099,.342,.157,'y',.193,16);
    rod(alloy,0,.795,-.099,.058,.361);
    rod(steel,0,.765,-.099,.173,.072);
    const mainRotor = new THREE.Group();
    mainRotor.position.set(0,.929,-.099);
    group.add(mainRotor);
    const rotor = this.vehicleParts(mainRotor);
    const sweep = [];
    for (let i=0; i<4; i++) {
      const a = i*Math.PI/2;
      rotor.mesh(this.wing([[.266,-.074],[2.284,-.071],[2.67,-.148],[2.687,.011],
        [2.351,.098],[.319,.102]],.024,.006).rotateY(a),0x1b242b);
      rotor.mesh(this.wing([[2.488,-.122],[2.674,-.154],[2.695,.012],[2.488,.068]],.042,0).rotateY(a),amber);
      rotor.mesh(new THREE.CylinderGeometry(.042,.052,.49,7).rotateZ(Math.PI/2)
        .translate(.244,0,0).rotateY(a),alloy);
      rotor.mesh(new THREE.BoxGeometry(.056,.045,.175).translate(.566,0,.016).rotateY(a),ivory);
      const arc = new THREE.RingGeometry(.479,2.681,16,1,-a,.691).rotateX(-Math.PI/2);
      const fade = new THREE.BufferAttribute(new Float32Array(arc.attributes.position.count*3),3);
      for (let j = 0; j < fade.count; j++) {
        const strength = Math.pow(1-(j%17)/16,1.42)*(j<17 ? .14 : 1);
        fade.setXYZ(j,strength,strength,strength);
      }
      sweep.push(arc.setAttribute('color',fade));
    }
    const rotorBlur = rotor.mesh(ModelGeometry.merge(sweep),new THREE.MeshBasicMaterial({
      color:0xe4eddf, transparent:true, opacity:.139, depthWrite:false, side:THREE.DoubleSide,
      vertexColors:true, blending:THREE.AdditiveBlending
    }));
    rotor.rod(dark,0,.011,0,.18,.124,'y',.13);
    rotor.rod(primary,0,.087,0,.129,.061,'y',.08);
    const muzzlePos = new THREE.Object3D();
    muzzlePos.position.set(0,-.35,1.1);
    group.add(muzzlePos);
    group.scale.setScalar(1.2);
    group.userData = {mainRotor,tailRotor,rotorBlur,muzzlePos,isAerial:true,flightHeight:12,type:'helicopter'};
    return ModelGeometry.finish(group,1.63);
  }

  // --- 9. Harrier Jet ---
  static createHarrierJet(faction = 'player') {
    const {primary,secondary} = this.getFactionColors(faction);
    const group = new THREE.Group();
    const {mesh,rod,brace} = this.vehicleParts(group);
    const dark = 0x253037, steel = 0x52626b, alloy = 0xa4afb0, ivory = 0xe8e2cb;
    mesh(this.airframe([[-2.093,.304,.306,0],[-1.322,.446,.427,.061],
      [-.376,.532,.489,.064],[.381,.531,.477,.045],[1.122,.427,.373,-.024],
      [1.889,.262,.222,-.105],[2.571,.027,.026,-.179]],18),0x687878);
    mesh(this.airframe([[1.91,.263,.217,-.105],[2.123,.213,.174,-.123],
      [2.582,.03,.025,-.178]],14),dark);
    mesh(this.airframe([[-.387,.219,.182,.39],[.226,.364,.273,.417],
      [.602,.339,.315,.377],[1.019,.297,.299,.276],[1.566,.187,.141,.147],
      [1.802,.084,.057,.075]]),this.canopyGlass());
    mesh(new THREE.TorusGeometry(1,.067,6,16).scale(.345,.315,.327).translate(0,.377,.602),steel);
    for (const s of [-1,1]) {
      const wing = (plan,y,mat,depth=.043,bevel=.009) => mesh(this.wing(plan.map(([x,z])=>[x*s,z]),depth,bevel),mat,0,y,0);
      wing([[.238,.813],[2.655,-1.173],[2.658,-1.553],[1.329,-1.438],[.279,-1.704]],.015,primary,.081);
      wing([[1.003,.175],[2.417,-.998],[2.42,-1.158],[1.091,-.155]],.072,secondary,.015,0);
      wing([[.779,-1.031],[2.508,-1.292],[2.507,-1.522],[1.321,-1.412],[.799,-1.533]],.069,steel,.012,0);
      wing([[2.329,-.889],[2.469,-1.011],[2.469,-1.515],[2.329,-1.513]],.083,ivory,.013,0);
      wing([[.244,-1.245],[1.406,-2.058],[1.307,-2.318],[.267,-2.112]],-.027,secondary);
      const fin = this.wing([[0,-.932],[.913,-1.896],[.954,-2.306],[0,-2.021]],.058);
      mesh(fin.rotateZ(Math.PI/2-s*.314),primary,s*.43,.122,0);
      mesh(this.wing([[.703,-1.686],[.778,-1.759],[.789,-2.268],[.713,-2.241]],.082,0)
        .rotateZ(Math.PI/2-s*.314),ivory,s*.43,.123,0);
      const x = s*.517;
      mesh(this.airframe([[-1.791,.192,.205,.043],[-.777,.363,.369,.019],
        [.012,.34,.326,-.021],[.662,.261,.25,-.051]],12),steel,x);
      rod(alloy,x,-.051,.637,.293,.163,'z',.26);
      rod(0x171d22,x,-.051,.719,.229,.018,'z');
      for (let i=0;i<9;i++) {
        mesh(new THREE.BoxGeometry(.018,.152,.018).translate(0,.133,0).rotateZ(i*2*Math.PI/9),dark,x,-.051,.738);
      }
      rod(steel,x,-.051,.767,.089,.092,'z',.042);
      rod(dark,x,.032,-1.787,.21,.201,'z',.22);
      rod(0xffb456,x,.032,-1.892,.15,.017,'z');
      brace(secondary,.058,[s*.336,.294,.006],[s*.239,.177,1.467]);
    }
    rod(steel,0,0,-2.031,.329,.414,'z',.373,18);
    rod(dark,0,0,-2.238,.35,.11,'z',.342,18);
    const exhaust = new THREE.Group();
    exhaust.position.z = -2.29;
    group.add(exhaust);
    const plume = this.vehicleParts(exhaust);
    plume.rod(new THREE.MeshBasicMaterial({color:0xc6f6ff}),0,0,-.341,.014,.704,'z',.237);
    plume.rod(new THREE.MeshBasicMaterial({color:0x1ac3fd,transparent:true,opacity:.42,
      depthWrite:false,blending:THREE.AdditiveBlending}),0,0,-.633,.018,1.297,'z',.288);
    group.scale.setScalar(1.3);
    group.userData = {isAerial:true,flightHeight:22,type:'harrier_jet',exhaust};
    return ModelGeometry.finish(group,1.68);
  }

  // --- 10. Combat Engineer (Building Capture Specialist) ---
  static createEngineer(faction = 'player') {
    return this.rigInfantry('engineer', faction);
  }

  // --- 11. Laser Colossus ---
  static createLaserColossus(faction = 'player') {
    const {primary,secondary} = this.getFactionColors(faction);
    const root = this.chassis('laser_colossus',1.5);
    const body = root.userData.body;
    const {shell,boxes,brace} = this.vehicleParts(body);
    const steel = 0x52626b, alloy = 0xa4afb0, dark = 0x212b32;
    const stations = [-1.295,1.295];
    this.crawler(root,1.506,.752,.851,2.265,3,stations);
    this.fenders(body,primary,1.506,.396,.906,2.073,stations);
    shell([[.231,.825,-1.795,1.812,.306,.56],[.862,1.316,-2.243,2.148,.512,.763],
      [1.257,1.196,-1.894,1.627,.409,.633],[1.342,1.02,-1.698,1.474,.364,.514]],secondary);
    for (const s of [-1,1]) {
      for (const z of stations) {
        brace(alloy,.107,[s*.903,1.158,z],[s*1.416,.51,z]);
        shell([[1.067,.376,-.817,.753,.142],[1.213,.344,-.692,.546,.191],
          [1.283,.267,-.406,.28,.112]],steel,s*1.52,0,z);
        boxes([[.27,.03,.578,s*1.51,1.286,z-.071]],primary);
      }
    }
    this.engineGrille(body,.896,1.346,-1.502,6);
    const turret = this.mountTurret(root,1.428,0,.388,3.473);
    const t = this.vehicleParts(turret);
    t.rod(dark,0,.017,0,1.148,.29,'y',1.339,22);
    t.rod(steel,0,.202,0,1.36,.13,'y',1.301,22);
    t.rod(primary,0,.368,0,1.233,.224,'y',.937,18);
    const glow = new THREE.MeshStandardMaterial({
      color: primary === 0x1e88e5 ? 0x44dafb : 0xf55562,
      emissive:primary === 0x1e88e5 ? 0x0478af : 0xa1162a,
      emissiveIntensity:.66,metalness:.22,roughness:.26,flatShading:true
    });
    const crystals = [];
    for (const s of [-1,1]) {
      const x = s*.68;
      t.shell([[.273,.443,-1.257,.918,.29],[.504,.416,-1.287,1.295,.246],
        [.779,.31,-.991,.936,.18]],steel,x);
      t.boxes([[.346,.032,1.318,x,.778,-.184]],primary);
      t.rod(dark,x,.388,1.946,.293,2.523,'z',.2);
      for (let i = 0; i < 5; i++) {
        t.rod(i%2 ? alloy : primary,x,.388,1.507+i*.278,.322-.016*i,.109,'z');
      }
      t.rod(steel,x,.388,3.079,.251,.39,'z',.298);
      crystals.push(t.mesh(new THREE.OctahedronGeometry(.281),glow,x,.388,3.265));
    }
    t.rod(dark,0,.605,-.34,.516,.412,'y',.421,16);
    t.rod(alloy,0,.827,-.34,.438,.09,'y',.462,16);
    for (let i=0;i<8;i++) {
      const a = Math.PI*i/4;
      t.rod(steel,.46*Math.cos(a),.927,-.34+.46*Math.sin(a),.074,.318,'y',.028,6);
    }
    crystals.push(t.mesh(new THREE.OctahedronGeometry(.46).scale(1,1.554,1),glow,0,1.097,-.34));
    Object.assign(root.userData,{isSuperUnit:true,crystals});
    return ModelGeometry.finish(root,1.708);
  }
}
