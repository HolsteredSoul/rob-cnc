// ==========================================================================
// Command & Conquer RTS - Procedural 3D Building Models
// ==========================================================================

// A drawing kit for the industrial buildings. Solid parts are batched by
// ModelGeometry.finish. Sloped plinths, roof eaves and glazing use the same
// eight-sided floor plan so their seams meet around corners.
class BuildingAssembly {
  constructor(root, colors) {
    this.root = root;
    this.c = colors;
    this.iron = 0x303b44;
    this.dark = 0x121e26;
    this.silver = 0xbec6c3;
    this.cement = 0x949389;
    this.gold = 0xf6ad3d;
    this.materials = new Map();
  }

  add(color, geometry, kind = 'steel') {
    let material = color;
    if (typeof color === 'number') {
      const key = color + kind;
      if (!this.materials.has(key)) {
        const m = new THREE.MeshLambertMaterial({color});
        m.name = kind;
        this.materials.set(key,m);
      }
      material = this.materials.get(key);
    }
    const part = new THREE.Mesh(geometry,material);
    this.root.add(part);
    return part;
  }

  bar(color, x,y,z, w,h,d, rx=0,ry=0,rz=0) {
    const part = this.add(color,new THREE.BoxGeometry(w,h,d));
    part.position.set(x,y,z);
    part.rotation.set(rx,ry,rz);
    return part;
  }

  // Positive setback narrows the top face. Negative creates a cantilever.
  deck(color, x,y,z, w,h,d, cut, setback=0, kind) {
    const p = [], a=w/2, b=d/2;
    const ring = (a,b,y) => {
      const r = Math.min(cut,a*.96,b*.96);
      return [[-a+r,y,b],[a-r,y,b],[a,y,b-r],[a,y,-b+r],
        [a-r,y,-b],[-a+r,y,-b],[-a,y,-b+r],[-a,y,b-r]];
    };
    const lower = ring(a,b,-h/2), upper = ring(a-setback,b-setback,h/2);
    for (let i=0; i<8; i++) {
      const n = (i+1)%8;
      p.push(...lower[i],...lower[n],...upper[i], ...upper[i],...lower[n],...upper[n]);
      if (i>0 && i<7) p.push(...upper[0],...upper[i],...upper[n], ...lower[0],...lower[n],...lower[i]);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(p,3));
    geo.computeVertexNormals();
    return this.add(color,geo.translate(x,y,z),kind);
  }

  drum(color, x,y,z, radius,height,top=radius, segments=20, kind) {
    return this.add(color,new THREE.CylinderGeometry(top,radius,height,segments).translate(x,y,z),kind);
  }

  rim(color, x,y,z, radius,thickness, count=24) {
    return this.add(color,new THREE.TorusGeometry(radius,thickness,5,count)
      .rotateX(Math.PI/2).translate(x,y,z),'alloy');
  }

  rod(color, start,end, radius=.036) {
    const a = new THREE.Vector3(...start), b = new THREE.Vector3(...end);
    const axis = b.clone().sub(a);
    const part = this.add(color, new THREE.CylinderGeometry(radius,radius,axis.length(),6), 'alloy');
    part.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize());
    part.position.lerpVectors(a,b,.5);
    return part;
  }

  // Short bends with a real elbow radius, separated by straight runs.
  pipe(color, radius, points) {
    const path = new THREE.CurvePath();
    const v = points.map(pt => new THREE.Vector3(...pt));
    let last = v[0];
    for (let i=1; i<v.length-1; i++) {
      const r = Math.min(radius*2.2,v[i].distanceTo(v[i-1])*.45,v[i].distanceTo(v[i+1])*.45);
      const a = v[i].clone().lerp(v[i-1],r/v[i].distanceTo(v[i-1]));
      const b = v[i].clone().lerp(v[i+1],r/v[i].distanceTo(v[i+1]));
      path.add(new THREE.LineCurve3(last,a));
      path.add(new THREE.QuadraticBezierCurve3(a,v[i],b));
      last = b;
    }
    path.add(new THREE.LineCurve3(last,v[v.length-1]));
    this.add(color,new THREE.TubeGeometry(path,points.length*4,radius,8,false),'alloy');
  }

  rail(x,y,z, length) {
    const n = Math.ceil(length/.86);
    const bars = [[length,.042,.042,x,y+.38,z],[length,.027,.027,x,y+.19,z]];
    for(let i=0; i<=n; i++) bars.push([.045,.41,.045,x+length*(i/n-.5),y+.18,z]);
    this.add(this.gold,ModelGeometry.boxes(bars));
  }

  gallery(x,y,z,radius, count=16, open=false) {
    const arc = open ? Math.PI*2-.711 : Math.PI*2, start = open ? .081 : 0;
    for (const [color,h,r] of [[this.gold,.36,.028],[this.iron,.17,.024]]) {
      this.add(color,new THREE.TorusGeometry(radius,r,5,count,arc)
        .rotateX(Math.PI/2).rotateY(-start).translate(x,y+h,z),'alloy');
    }
    for (let i=0; i<count+(open?1:0); i++) {
      const angle = start+arc*i/count;
      this.bar(this.iron,x+radius*Math.cos(angle),y+.16,z+radius*Math.sin(angle),.048,.42,.048);
    }
  }

  ladder(x,y,z, height, angle = 0) {
    const bars = [];
    for (const s of [-1,1]) {
      bars.push([.054,height,.065,.24*s,height/2,0]);
      for(let h=.156;h<height-.44;h+=1.143) bars.push([.052,.054,.5,.24*s,h,-.25]);
      bars.push([.052,.054,.267,.24*s,height-.38,-.133]);
    }
    for (let i=.12; i<height; i+=.2) bars.push([.48,.035,.043,0,i,0]);
    this.add(this.gold,ModelGeometry.boxes(bars).rotateY(angle).translate(x,y,z));
  }

  stripe(x,y,z,width) {
    this.bar(this.dark,x,y,z,width,.21,.09);
    const stripes = [];
    for(let i=.16;i<width-.09;i+=.32) stripes.push([.15,.21,.023,x-width/2+i,y,z+.052,0,0,-.48]);
    this.add(this.gold,ModelGeometry.boxes(stripes));
  }

  lights(boxes, color=0xffcc78) {
    return this.add(new THREE.MeshBasicMaterial({color}), ModelGeometry.boxes(boxes));
  }

  glass() {
    return new THREE.MeshPhongMaterial({name:'glass',color:0x2c6377,emissive:0x102f40,specular:0xc7ecff,shininess:90});
  }
}

class BuildingModels {
  static playerTeam = 'blue';

  static addFan(group, x, y, z, radius) {
    const blades = [];
    for (let i = 0; i < 7; i++) blades.push(new THREE.BoxGeometry(radius*.77,.06,radius*.25)
      .rotateX(.38).rotateY(.1).translate(radius*.57,0,0).rotateY(i*Math.PI*2/7));
    const fan = new THREE.Mesh(ModelGeometry.merge([
      ...blades,new THREE.CylinderGeometry(radius*.16,radius*.23,.18,12)
    ]), new THREE.MeshLambertMaterial({color:0xacb9bc}));
    fan.position.set(x, y, z);
    group.add(fan);
    (group.userData.fans ||= []).push(fan);
  }

  static addFoundation(group, c) {
    const r = group.userData.footprint.w - .06;
    const a = new BuildingAssembly(group,c);
    a.deck(a.iron,0,.045,0,2*r,.42,2*r,.46,.08);
    a.deck(0x798086,0,.29,0,2*r-.13,.13,2*r-.13,.44,.035,'concrete');
    for(const s of [-1,1]) {
      for(const k of [-1,1]) {
        const x=s*(r-.49), z=k*(r-.49);
        a.deck(a.iron,x,.4,z,.54,.15,.54,.1,.04);
        a.bar(a.gold,x,.48,z,.37,.023,.102,0,s*k*.78);
      }
    }
  }

  static createDish(radius, depth) {
    const dish = new THREE.Group();
    const a = new BuildingAssembly(dish);
    const profile = [];
    for(let i=0;i<=8;i++) profile.push(new THREE.Vector2(radius*i/8,depth*(i/8)**2));
    const bowl = a.add(new THREE.MeshPhongMaterial({color:0xd3d5c5,side:THREE.DoubleSide,shininess:18}),
      new THREE.LatheGeometry(profile,32));
    bowl.castShadow = true;
    a.rim(a.iron,0,depth,0,radius,.045,32);
    for(let i=0;i<12;i++) {
      const theta = Math.PI*i/6;
      const x = radius*Math.cos(theta), z = radius*Math.sin(theta);
      a.rod(0x656e73,[x*.985,depth-.033,z*.985],[x*.65,depth*.362-.037,z*.65],.021);
      a.rod(0x656e73,[x*.65,depth*.362-.037,z*.65],[x*.22,-.055,z*.22],.021);
      if(i%4===0) a.rod(a.iron,[x*.87,depth*.76,z*.87],[0,depth+.57,0],.028);
    }
    a.drum(a.iron,0,-.204,0,.154,.314,radius*.244);
    a.drum(0x959c95,0,.016,0,radius*.192,.082,radius*.18);
    a.drum(a.gold,0,depth+.52,0,.156,.19,.114,12);
    a.drum(a.iron,0,depth+.64,0,.092,.07,.092,12);
    dish.rotation.x = .56;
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
    const a = new BuildingAssembly(group,c);
    group.userData.footprint = {w:4,h:4};

    // Octagonal bunker with a cantilevered observation deck. Tapered walls,
    // exposed ribs, a shaded window reveal and a white cap catch the sun.
    a.deck(0x646e73,0,.82,-.16,7.5,1.15,6.86,.87,.32,'concrete');
    a.deck(a.iron,0,1.29,-.32,6.97,.22,6.47,.84,.12);
    a.deck(0x77848b,0,2.03,-.58,4.52,1.53,4.42,.92,.49,'concrete');
    a.deck(a.dark,0,2.69,-.58,3.65,.65,3.65,.77);
    a.deck(a.iron,0,3.14,-.54,3.71,.54,3.71,.92,-.67);
    a.deck(c.primary,0,3.41,-.54,5.12,.17,5.12,1.12);
    a.deck(a.dark,0,3.55,-.54,4.98,.14,4.98,1.06);
    a.deck(a.glass(),0,3.99,-.54,4.64,.82,4.64,.97,-.18);
    a.deck(a.iron,0,4.43,-.54,5.43,.18,5.43,1.16);
    a.deck(0xc1c4b7,0,4.61,-.54,5.34,.22,5.34,1.16,.2);
    a.deck(0x56626b,0,4.73,-.54,4.47,.074,4.47,1);
    // Continuous mullions, including those at each diagonal bay.
    const windows = [];
    for(let i=0; i<4; i++) {
      const theta = i*Math.PI/2;
      for(let m=-2; m<=2; m++) {
        const x=m*.705;
        windows.push(new THREE.BoxGeometry(.087,.85,.105).rotateX(.21)
          .translate(x,3.98,2.421).rotateY(theta).translate(0,0,-.54));
      }
      windows.push(new THREE.BoxGeometry(.107,.85,.11).rotateX(.29)
        .translate(0,3.98,2.735).rotateY(theta+Math.PI*.25).translate(0,0,-.54));
    }
    a.add(a.iron,ModelGeometry.merge(windows));
    const lamps = [];
    for(const s of [-1,1]) {
      // Splayed support legs reach up to the command bridge.
      a.rod(a.silver,[s*1.19,1.38,1.87],[s*1.88,3.38,1.06],.157);
      a.rod(a.iron,[s*1.27,1.36,1.72],[s*1.99,3.38,1.06],.161);
      a.pipe(0xadb6ae,.096,[[s*1.19,2.13,1.15],[s*1.62,2.13,2.14],
        [s*1.62,.76,2.88],[s*1.1,.76,3]]);
      // Low flanking engine pods with blue/red armour, louvres and ducts.
      const x = s*2.86;
      a.deck(0x646e75,x,1.57,-.28,1.57,1.53,5.62,.51,.15,'concrete');
      a.deck(a.iron,x,2.29,-.28,1.42,.25,5.41,.38,.07);
      a.deck(c.primary,x,2.47,1.25,1.27,.49,2.17,.3,.095);
      a.deck(a.dark,x,2.729,1.25,.82,.043,1.22,.14);
      for(let i=-2; i<=2; i++) a.bar(0x798489,x,2.767,1.25+i*.216,.75,.062,.111,-.21);
      for(let i=-3; i<=3; i++) a.bar(a.iron,3.546*s,1.65,i*.58-.25,.15,.98,.12,0,0,s*.098);
      for(const z of [-.56,-1.694]) {
        a.drum(a.dark,x,2.45,z,.54,.112);
        a.rim(a.silver,x,2.56,z,.49,.055);
        this.addFan(group,x,2.585,z,.435);
      }
      a.bar(c.primary,1.925*s,4.767,-.53,.29,.062,2.73);
      a.bar(a.silver,x,1.83,2.458,.79,.32,.097);
      lamps.push([.65,.105,.063,x,1.83,2.531],[.38,.116,.06,s*1.54,1.15,3.24]);
      // Roof insignia and the edge of the entry ramp.
      a.bar(0xe0dbca,s*.405,4.786,1.04,.98,.036,.27,0,s*.53);
      a.bar(a.iron,s*1.3,.53,3.53,.13,.41,1.08);
    }
    // Secondary service deck with equipment hatch and rooftop ventilation.
    a.deck(0x29353d,-1.02,4.86,-.53,1.1,.19,2.15,.2);
    for(let i=-3;i<=3;i++) a.bar(0x98a3a2,-1.02,4.978,-.53+i*.257,.87,.075,.127);
    a.rail(0,4.75,-2.56,2.39);
    // Inset shutter with ribbing, concrete piers and a louvred canopy.
    a.deck(a.cement,0,1.21,2.17,3.77,1.67,2.28,.39,.2,'concrete');
    a.bar(a.dark,0,1.14,3.297,2.69,1.62,.23);
    for(let i=0;i<9;i++) a.bar(0x566772,0,.535+i*.154,3.426,2.3,.127,.082);
    a.deck(c.primary,0,1.995,2.47,3.91,.31,2.35,.34,.115);
    a.deck(a.iron,0,2.169,2.231,2.255,.105,1.591,.199,.046);
    for(let i=-4; i<=4; i++) a.bar(0x77888a,i*.216,2.241,2.231,.132,.097,1.226,0,0,.138);
    for(const s of [-1,1]) {
      a.bar(a.silver,s*.231,2.17,3.291,.557,.067,.134,0,s*.492);
      a.bar(0xebe6d6,s*.69,3.565,1.963,.757,.048,.071);
    }
    a.stripe(0,1.764,3.519,2.65);
    for(let i=0;i<3;i++) a.bar(0x96978d,0,.43-.11*i,3.535+i*.23,2.45,.147,.25);
    a.lights(lamps);

    // Balanced dish on an offset gimbal. The antenna leaves the dish's
    // full swept volume free, even when lowered towards the horizon.
    const dish = new THREE.Group();
    dish.position.set(.63,5.49,-.72);
    const bowl = this.createDish(1.32,.5);
    dish.add(bowl);
    group.add(dish);
    a.drum(c.primary,.63,4.92,-.72,.82,.28,.61);
    a.drum(a.iron,.63,5.116,-.72,.45,.291,.171);
    a.add(a.iron,new THREE.SphereGeometry(.185,12,8).translate(.63,5.231,-.72));
    this.addAntenna(a,-2.84,2.42,-2.68,4.96);
    Object.assign(group.userData,{rotatingPart:dish,bowl});
    return group;
  }

  static addAntenna(a,x,y,z,height) {
    a.drum(a.iron,x,y+.2,z,.4,.5,.32,12);
    const point = (i,t) => {
      const angle = i*Math.PI*2/3, r = .28-.18*t;
      return [x+r*Math.cos(angle),y+t*height*.8,z+r*Math.sin(angle)];
    };
    for(let i=0;i<3;i++) {
      a.rod(a.silver,point(i,0),point(i,1),.045);
      for(let j=0;j<6;j++) {
        a.rod(a.iron,point(i+(j%2),j/6),point(i+1-(j%2),(j+1)/6),.031);
      }
    }
    a.drum(a.iron,x,y+height*.89,z,.093,.25*height,.046,8);
    const beacon = a.add(new THREE.MeshBasicMaterial({color:0xff6139}),new THREE.SphereGeometry(.135,10,6));
    beacon.position.set(x,y+height,z);
    a.root.userData.beacon = beacon;
  }

  // --- 2. Power Supply (Power Plant) ---
  static createPowerPlant(faction = 'player') {
    const c = this.getFactionColors(faction);
    const group = new THREE.Group();
    const a = new BuildingAssembly(group,c);
    const coils = [];
    group.userData = { footprint:{w:3,h:3}, coils };
    const z = -.72;
    const profile = [];
    for(let i=0; i<=14; i++) {
      const t=i/14;
      const r=.747*Math.sqrt(1 + 4.1*(t-.6)**2);
      profile.push(new THREE.Vector2(r,1.09+3.69*t));
    }
    for(const s of [-1,1]) {
      const x=s*1.32;
      // Open truss intake underneath the concrete cooling shell.
      a.drum(a.iron,x,.49,z,1.27,.31,1.19,24);
      a.drum(a.dark,x,.87,z,.75,.55);
      const pt=(angle,y)=>[x+1.115*Math.cos(angle),y,z+1.115*Math.sin(angle)];
      for(let i=0;i<24;i++) {
        a.rod(a.silver,pt(i*Math.PI/12,i%2?.63:1.095),
          pt((i+1)*Math.PI/12,i%2?1.095:.63),.059);
      }
      a.add(0xc1bfac,new THREE.LatheGeometry(profile,32).translate(x,0,z),'concrete');
      a.drum(a.iron,x,1.132,z,1.205,.132,1.196,32);
      a.drum(c.primary,x,1.326,z,1.16,.28,1.09,32);
      a.drum(c.primary,x,4.46,z,.871,.296,.924,32);
      a.drum(a.iron,x,4.59,z,.966,.098,.97,32);
      a.drum(a.dark,x,4.7,z,.95,.09,.951,32);
      a.rim(a.silver,x,4.795,z,.959,.074,32);
      a.gallery(x,4.645,z,.962,12);
      this.addFan(group,x,4.825,z,.86);
      const coil = a.add(new THREE.MeshBasicMaterial({color:0x95fbe1}),
        new THREE.TorusGeometry(.864,.043,6,32).rotateX(Math.PI/2));
      coil.position.set(x,4.287,z);
      coils.push(coil);

      // Turbine hall. Bright service pipes and steel expansion sleeves.
      for(const dx of [-.37,.37]) {
        const px = x+dx;
        a.pipe(dx<0?0xe49b44:0xc8c6b4,.133,[[px,1.62,z+.51],[px,1.62,.77],
          [px,2.056,1.1],[px,2.056,1.72],[px,1.41,1.72]]);
        for(const pz of [1.29,1.52]) {
          a.add(a.iron,new THREE.CylinderGeometry(.168,.168,.083,12).rotateX(Math.PI/2).translate(px,2.056,pz));
        }
      }
      a.deck(0x757d7c,x,.97,1.693,2.48,1.285,1.702,.23,.095);
      a.deck(c.primary,x,1.573,1.693,2.36,.161,1.64,.23,.042);
      a.bar(a.dark,x,1.002,2.53,1.708,.788,.098);
      for(let i=-4;i<=4;i++) a.bar(0x949d9b,x+i*.177,1.002,2.597,.078,.7,.115,0,.28);
      a.stripe(x,.555,2.587,1.84);
      a.rail(x,1.658,2.293,1.79);
      for(let i=0; i<5; i++) a.bar(a.iron,s*2.517,1.051,1.18+i*.232,.11,.784,.097);
    }
    a.deck(a.iron,0,1.277,1.44,.785,1.84,1.99,.141);
    a.deck(a.dark,0,2.216,1.44,.609,.067,1.425,.131);
    for(let i=-3;i<=3;i++) a.bar(0x98a3a2,0,2.25,1.44+i*.167,.483,.078,.081);
    a.bar(0x718485,0,1.104,2.45,.543,.785,.068);
    a.stripe(0,.742,2.496,.51);
    a.lights([[.38,.112,.058,0,1.923,2.467],[.38,.112,.058,0,1.703,2.467]],0x8dfce6);
    return group;
  }

  // --- 3. Energy Storage (Battery Bank) ---
  static createEnergyStorage(faction = 'player') {
    const c = this.getFactionColors(faction);
    const group = new THREE.Group();
    const a = new BuildingAssembly(group,c);
    group.userData.footprint = { w:2,h:2 };
    const cells = [];
    for(const x of [-.91,.91]) {
      for(const z of [-.91,.91]) {
        a.drum(a.iron,x,.633,z,.824,.55,.71);
        a.drum(c.primary,x,1.691,z,.683,1.795);
        a.drum(a.silver,x,2.712,z,.735,.32,.515,24,'alloy');
        a.drum(a.dark,x,2.924,z,.49,.146,.43);
        for(const y of [.936,1.047,2.32,2.428]) a.rim(a.iron,x,y,z,.685,.05);
        for(let i=0; i<6; i++) {
          const t=i*Math.PI/3;
          a.bar(a.silver,x+.681*Math.sin(t),1.7,z+.681*Math.cos(t),.124,1.206,.065,0,t);
        }
        a.bar(a.dark,x,1.69,z+.728,.31,1.216,.077);
        for(let i=0;i<5;i++) cells.push([.218,.124,.039,x,1.255+i*.215,z+.774]);
      }
      a.pipe(0xc08957,.087,[[x,2.906,-.91],[x,3.285,-.91],[x,3.285,.91],[x,2.906,.91]]);
    }
    group.userData.charge = a.lights(cells,0x83f5c5);
    return group;
  }

  // --- 4. Ore Refinery (Processing Facility) ---
  static createOreRefinery(faction = 'player') {
    const c = this.getFactionColors(faction);
    const group = new THREE.Group();
    const a = new BuildingAssembly(group,c);
    group.userData = {
      footprint:{w:4,h:4}, dockPos:new THREE.Vector3(2.0,0,.2),
      stacks:[], conveyor:[]
    };

    // Smelter tank, roof plating and maintenance catwalk.
    const x = -1.48, z = -1.49;
    a.drum(a.iron,x,.782,z,2.028,.951,1.767,32);
    a.drum(0xa89375,x,2.632,z,1.75,3.047,1.668,32,'alloy');
    a.drum(c.primary,x,3.853,z,1.697,.434,1.693,32);
    for(const y of [1.276,2.426,3.546]) a.rim(a.iron,x,y,z,1.779-y*.026,.075,32);
    a.drum(a.iron,x,4.159,z,1.985,.185,1.985,32);
    a.gallery(x,4.255,z,1.89,24,true);
    a.drum(0xb8b9ad,x,4.425,z,1.449,.375,.93,24,'alloy');
    a.drum(a.dark,x,4.665,z,.885,.137);
    a.rim(c.primary,x,4.769,z,.851,.077);
    this.addFan(group,x,4.775,z,.777);
    a.ladder(-3.11,.355,-.118,4.325,-.868);

    // Flue gas returns lead into two ringed stacks with separate plume origins.
    const pipes = [[-2.419,1.935,6.06],[-1.04,1.548,5.19]];
    for(const [px,pz,h] of pipes) {
      a.drum(a.iron,px,1.005,pz,.635,1.546,.581,16);
      a.drum(0x726859,px,(h+1.51)/2,pz,.493,h-1.51,.328,20,'alloy');
      a.pipe(0xb6aa93,.226,[[px,3.032,-.597],[px,3.032,pz-.433],[px,2.377,pz-.433],[px,2.377,pz]]);
      for(const t of [.3,.89,1.48]) a.drum(t===.89?0xdcd6c3:0xc96431,px,h-t,pz,
        .379+t*.041,.589,.353+t*.041);
      a.rim(a.silver,px,h,pz,.342,.067);
      a.drum(a.dark,px,h+.008,pz,.303,.064);
      for(const y of [1.888,2.967,h-1.76]) a.rim(a.iron,px,y,pz,.505-(y-1.51)*.034,.056);
      group.userData.stacks.push(new THREE.Vector3(px,h+.051,pz));
    }
    for(const px of [-.48,.085]) {
      const pathZ = px<0?2.818:3.229, endX=px<0?-2.214:-2.624;
      a.pipe(px<0?a.gold:a.silver,.157,[[px,2.142,-.985],[px,2.142,.761],
        [px,1.175,.761],[px,1.175,pathZ],[endX,1.175,pathZ],[endX,1.175,1.935]]);
      for (const dx of [-1.758,-1.21]) a.add(a.iron,new THREE.CylinderGeometry(.196,.196,.127,12)
        .rotateZ(Math.PI/2).translate(dx,1.175,pathZ));
    }
    // Drive-on grated dock with a dark rubber lane and painted threshold.
    a.deck(0x61707b,2,.445,.349,3.389,.298,6.916,.32,.068);
    a.bar(a.dark,2,.613,1.497,2.536,.067,3.639);
    for(let i=0;i<15;i++) a.bar(0x707679,2,.661,-.21+i*.236,2.428,.073,.102);
    for(const px of [.547,3.453]) {
      a.bar(a.gold,px,.607,1.443,.149,.093,4.053);
      a.bar(a.iron,px,1.117,-.826,.266,1.107,2.138);
      a.stripe(px,1.48,.248,.254);
    }
    a.stripe(2,.487,3.756,2.799);

    // Flared intake hopper fed by a live inclined belt.
    a.drum(a.iron,2,1.011,-1.984,.612,1.289,.736);
    a.drum(0xab7444,2,2.038,-1.984,.668,1.282,1.484,12);
    a.rim(a.gold,2,2.685,-1.984,1.476,.113,12);
    a.drum(a.dark,2,2.699,-1.984,1.308,.036,1.308,12);
    for(let i=0;i<11;i++) {
      const r=.25+.077*i,t=2.4*i;
      a.add(i%2?0xcd7a1e:0xffbc38,new THREE.OctahedronGeometry(.37)
        .scale(.89,1.37,.9).rotateX(t*.25).translate(2+Math.cos(t)*r,2.797,-1.984+Math.sin(t)*r));
    }
    const belt = new THREE.Group();
    belt.position.set(1.986,2.888,-1.966);
    belt.rotation.z = -.697;
    // A receiving hood encloses the end roller above the catwalk.
    for(const s of [-1,1]) a.bar(a.iron,-.017,4.665,-1.966+.525*s,.451,.889,.146);
    a.deck(c.primary,-.018,5.188,-1.966,.886,.308,1.292,.107,.105);
    a.bar(a.dark,-.23,4.723,-1.966,.232,.849,.944);
    group.add(belt);
    const b = new BuildingAssembly(belt,c);
    b.bar(a.dark,-1.426,.091,0,2.913,.269,.743);
    for(const s of [-1,1]) {
      b.bar(c.primary,-1.426,.199,s*.39,2.955,.239,.115);
      b.bar(a.silver,-1.426,.347,s*.39,2.955,.071,.121);
    }
    for(let i=0; i<6; i++) {
      const chunk = b.add(new THREE.MeshPhongMaterial({color:0xffb832,emissive:0x694208}),
        new THREE.OctahedronGeometry(.235).scale(.857,1.173,1).rotateX(i));
      chunk.position.set(-i*.475,.359,Math.sin(i)*.083);
      group.userData.conveyor.push(chunk);
    }
    return group;
  }

  // --- 5. Barracks (Infantry Training) ---
  static createBarracks(faction = 'player') {
    const c = this.getFactionColors(faction);
    const group = new THREE.Group();
    const a = new BuildingAssembly(group,c);
    group.userData = { footprint:{w:3,h:3}, spawnOffset:new THREE.Vector3(0,0,3.8), doors:[] };
    a.deck(a.iron,0,.641,-.341,4.788,.699,4.795,.36,.148,'concrete');

    // Corrugated half-round hangar on a raised concrete sill.
    const arch = (r,length,z) => new THREE.CylinderGeometry(r,r,length,26,1,false,Math.PI/2,Math.PI)
      .rotateX(Math.PI/2).translate(0,.912,z);
    a.add(0xa6aca4,arch(2.162,4.144,-.33),'alloy');
    a.add(c.primary,arch(2.188,.303,1.6));
    a.add(c.primary,arch(2.188,.303,-2.254));
    for(let i=0; i<=30; i++) {
      const rib = i%6===0;
      a.add(rib?a.iron:0x747f7d,new THREE.TorusGeometry(2.174,rib?.081:.021,5,24,Math.PI)
        .translate(0,.912,i*.138-.33-2.07),'alloy');
    }
    // Painted central roof stripe follows the curve of the metal.
    a.add(c.primary,new THREE.CylinderGeometry(2.198,2.198,1.136,16,1,true,Math.PI-.744,1.488)
      .rotateX(Math.PI/2).translate(0,.917,-.33));
    for(const [length,arc] of [[.276,.967],[1.475,.139]]) {
      a.add(0xf4ebd2,new THREE.CylinderGeometry(2.277,2.277,length,16,1,true,Math.PI-arc/2,arc)
        .rotateX(Math.PI/2).translate(0,.917,-.33));
    }

    // Glazed fanlight, split sliding doors and a rain canopy.
    a.add(a.glass(),arch(.974,.084,1.776).scale(1,.407,1).translate(0,2.023,0));
    a.bar(a.dark,0,1.334,1.782,2.161,1.914,.094);
    a.deck(a.iron,0,2.281,2.068,2.639,.19,1.336,.209,.063);
    a.bar(c.primary,0,2.33,2.691,2.164,.111,.132);
    a.lights([[1.655,.073,.096,0,2.16,2.57]]);
    for(let i=0;i<5;i++) a.bar(0xb0afa1,0,.531-i*.107,2.246+i*.25,2.104,.18,.277);
    for(let i=-1; i<=1; i++) a.bar(a.iron,i*.457,2.532,1.853,.062,.321,.066);
    for(const s of [-1,1]) {
      const door = new THREE.Group();
      const b = new BuildingAssembly(door,c);
      door.position.set(.468*s,1.325,1.898);
      b.bar(0x788382,0,0,0,.912,1.745,.09);
      b.bar(c.primary,0,-.412,.053,.912,.184,.066);
      b.bar(a.dark,0,.368,.072,.632,.426,.064);
      b.bar(0x497784,0,.368,.111,.524,.299,.019);
      b.bar(a.silver,-.352*s,-.084,.106,.079,.271,.076);
      group.add(door);
      group.userData.doors.push(door);
      a.deck(0x545f65,1.371*s,1.259,2.069,.788,1.815,.313,.089,.024);
      a.rod(a.silver,[1.07*s,1.546,2.144],[1.07*s,2.26,2.536],.041);
      a.bar(a.iron,1.452*s,1.352,2.224,.469,.795,.065);
      for(let i=0;i<5;i++) a.bar(a.silver,1.452*s,1.1+i*.134,2.273,.43,.055,.129,-.21);
      a.pipe(a.silver,.073,[[s*2.329,.501,1.396],[s*2.329,1.331,1.396],
        [s*2.329,1.331,-1.923],[s*2.329,.379,-1.923]]);
      // Staggered rows of soft oblong canvas bags with pinched ends.
      for(let row=0; row<3; row++) {
        const count = row%2 ? 2 : 3;
        for(let i=0;i<count;i++) {
          a.add(row===1?0xa79676:0xb6a482,new THREE.SphereGeometry(.315,9,5)
            .scale(1.019,.462,.762).rotateY(.133*Math.cos(i+s*row))
            .translate(s*(1.886+(i-(count-1)/2)*.535),.446+.216*row,2.507),'concrete');
        }
      }
    }
    a.drum(a.iron,1.266,2.979,-1.631,.176,1.991,.143,12);
    a.drum(a.silver,1.266,3.955,-1.631,.235,.133,.172,12);
    a.drum(a.silver,-2.314,2.33,2.101,.054,4.166,.036,8);
    a.drum(a.gold,-2.314,4.428,2.101,.086,.11,.064,8);
    const flag = a.add(new THREE.MeshPhongMaterial({color:c.primary,side:THREE.DoubleSide,shininess:9}),
      new THREE.PlaneGeometry(1.531,.887,16,5).translate(.7655,0,0));
    flag.position.set(-2.314,3.9,2.101);
    flag.castShadow = true;
    group.userData.flag = flag;
    group.userData.cloth = flag.geometry.attributes.position.array.slice();
    return group;
  }

  // --- 6. Heavy Vehicle Factory (War Factory) ---
  static createWarFactory(faction = 'player') {
    const c = this.getFactionColors(faction);
    const group = new THREE.Group();
    const a = new BuildingAssembly(group,c);
    group.userData = {footprint:{w:4,h:4},spawnOffset:new THREE.Vector3(0,0,4.5),doors:[]};
    a.deck(0x838783,0,.646,-.212,7.682,.677,7.151,.542,.131,'concrete');
    a.deck(0x798584,0,1.954,-.254,6.57,2.953,6.2,.36,.081);
    a.deck(a.iron,0,3.384,-.254,6.876,.247,6.38,.38,.061);

    // Three sawtooth bays. The northlight panels face the field camera.
    const glass = [];
    for(let i=0;i<3;i++) {
      const z=-3.128+i*1.899;
      const shape = new THREE.Shape();
      shape.moveTo(0,0);
      shape.lineTo(0,1.854);
      shape.lineTo(.9,1.593);
      shape.closePath();
      const bay = new THREE.ExtrudeGeometry(shape,{depth:4.951,bevelEnabled:false});
      bay.rotateZ(Math.PI/2).rotateY(Math.PI/2);
      // Extrude local Y towards +Z, X towards +Y and depth towards +X.
      a.add(a.iron,bay.translate(-2.475,3.485,z));
      a.bar(i===2?c.primary:0x9aa59d,0,3.953,z+.784,5,.117,1.858,-.517);
      for(let j=-4;j<=4;j++) {
        a.bar(a.silver,j*.593,4.024,z+.784,.047,.059,1.888,-.517);
        a.bar(a.iron,j*.593,3.947,z+1.791,.077,.959,.077,-.282);
      }
      glass.push([4.809,.826,.065,0,3.956,z+1.761,-.282]);
      a.bar(a.silver,0,4.406,z+1.598,5.074,.135,.155);
    }
    a.add(a.glass(),ModelGeometry.boxes(glass));
    for(const s of [-1,1]) {
      // Protective wing piers and setback exhaust banks.
      const x=3.036*s;
      a.deck(0x555f62,x,1.765,-.244,1.48,2.716,6.68,.282,.091);
      a.deck(a.iron,x,3.259,-.244,1.393,.33,6.68,.282,.031);
      for(let i=0;i<3;i++) {
        const z = i*1.906-2.277;
        if(i===1) {
          a.deck(c.primary,x,3.507,z,1.126,.201,1.487,.2);
          for(let j=-2;j<=2;j++) a.bar(a.silver,x,3.663,z+j*.216,.76,.118,.087);
        } else {
          a.drum(a.iron,x,3.57,z,.576,.387,.647);
          a.drum(a.dark,x,3.784,z,.559,.063);
          this.addFan(group,x,3.882,z,.506);
          a.rim(a.silver,x,3.879,z,.598,.077);
        }
        a.bar(c.primary,3.776*s,1.96,z,.137,2.214,.247);
        for(const k of [-1,1]) {
          a.rod(a.silver,[3.802*s,.927,z+.712*k],[3.802*s,2.893,z],.057);
        }
      }
      a.deck(a.cement,x,1.897,3.167,1.507,3.126,1.207,.255,.116,'concrete');
      a.deck(c.primary,x,3.644,3.167,1.347,.463,1.179,.24,.132);
      a.bar(a.iron,x,3.894,3.167,.726,.067,.655);
      for(let j=-1;j<=1;j++) a.bar(a.silver,x,3.94,3.167+j*.191,.631,.063,.087,-.27);
      a.bar(a.dark,x,2.128,3.746,.703,1.403,.152);
      for(let j=-3;j<=3;j++) a.bar(a.silver,x,2.131+j*.172,3.834,.628,.073,.124,-.268);
      a.pipe(a.gold,.092,[[x,1.162,3.645],[x,1.162,3.891],[s*2.489,1.162,3.891],
        [s*2.489,3.226,3.891],[s*2.489,3.226,3.165]]);
    }
    // Deep entry with two sliding leaves behind the corner piers.
    a.bar(a.dark,0,1.804,2.89,4.282,2.84,.196);
    a.bar(a.iron,0,3.178,3.223,4.657,.382,.822);
    a.stripe(0,3.143,3.673,4.341);
    a.lights([[3.682,.083,.128,0,2.946,3.569]]);
    for(const s of [-1,1]) {
      const door = new THREE.Group();
      door.position.set(s*1.046,1.756,3.158);
      group.userData.doors.push(door);
      group.add(door);
      const b = new BuildingAssembly(door,c);
      b.bar(a.iron,0,0,0,2.071,2.599,.273);
      for(let i=-4;i<=4;i++) b.bar(i===1?c.primary:0x7c8988,0,i*.278,.161,1.941,.23,.122);
      b.bar(a.iron,-.936*s,0,.21,.133,2.59,.058);
      b.stripe(0,-1.193,.216,1.915);
    }
    // Open-web gantry. The trolley traverses the roofline while assembling.
    for(const s of [-1,1]) {
      a.bar(a.iron,2.12*s,4.047,2.708,.219,1.391,.236);
      a.rod(a.silver,[2.12*s,3.373,2.676],[1.511*s,4.256,2.715],.066);
    }
    for(const y of [4.113,4.751]) a.bar(c.primary,0,y,2.711,4.985,.163,.57);
    for(let i=0;i<10;i++) a.rod(a.gold,[-2.4+i*.48,i%2?4.137:4.736,2.877],[-1.92+i*.48,i%2?4.736:4.137,2.877],.066);
    const crane = new THREE.Group();
    const b = new BuildingAssembly(crane,c);
    crane.position.set(-.78,4.423,3.044);
    b.deck(a.gold,0,.031,0,.872,.827,.544,.097,.051);
    b.bar(a.iron,0,.027,.293,.585,.422,.079);
    b.rod(a.silver,[-.135,-.319,.188],[-.135,-.789,.188],.029);
    b.rod(a.silver,[.135,-.319,.188],[.135,-.789,.188],.029);
    b.bar(a.gold,0,-.777,.188,.468,.174,.193);
    group.add(crane);
    group.userData.crane = crane;
    group.userData.workLamp = b.lights([[.317,.154,.041,0,.026,.349]]);
    return group;
  }

  // --- 7. Radar Facility ---
  static createRadarFacility(faction = 'player') {
    const c = this.getFactionColors(faction);
    const group = new THREE.Group();
    const a = new BuildingAssembly(group,c);
    a.drum(0x898983,0,.696,0,2.636,.818,2.362,24,'concrete');
    a.drum(a.iron,0,1.121,0,2.416,.125,2.435,24);
    a.gallery(0,1.185,0,2.331,24);
    a.drum(a.silver,0,1.213,0,2.084,.134,2.046,24);
    a.add(c.primary,new THREE.SphereGeometry(1.958,24,12,0,2*Math.PI,0,Math.PI/2)
      .scale(1,.772,1).translate(0,1.23,0));
    // Geodesic bracing spans alternating rings of the radome.
    const point = (i,j) => {
      const t = (i+(j%2)*.5)*Math.PI/6, arc=j*Math.PI/8;
      const r = 2.032*Math.cos(arc);
      return [r*Math.sin(t),1.226+1.581*Math.sin(arc),r*Math.cos(t)];
    };
    for(let j=0; j<3; j++) {
      for(let i=0; i<12; i++) {
        a.rod(a.silver,point(i,j),point(i,j+1),.034);
        a.rod(a.silver,point(i,j),point(i+(j%2?1:-1),j+1),.034);
        a.rod(a.iron,point(i,j+1),point(i+1,j+1),.031);
      }
    }
    a.drum(a.iron,0,2.779,0,.877,.284,.748,16);
    a.drum(a.silver,0,3.166,0,.548,.678,.321,12);
    a.drum(c.primary,0,3.535,0,.459,.128,.473,16);
    a.drum(a.iron,0,3.715,0,.277,.312,.171,12);
    a.add(a.iron,new THREE.SphereGeometry(.185,12,8).translate(0,3.856,0));
    a.deck(a.iron,0,.821,2.361,1.481,.966,.83,.122,.089);
    a.stripe(0,1.19,2.752,1.126);
    a.lights([[.713,.127,.073,0,.951,2.771]]);
    const radar = new THREE.Group();
    radar.position.y = 4.117;
    const bowl = this.createDish(1.979,.741);
    radar.add(bowl);
    group.add(radar);
    group.userData = {footprint:{w:3,h:3},rotatingPart:radar,bowl};
    return group;
  }

  static addTurretPlinth(group,c) {
    const a = new BuildingAssembly(group,c);
    a.drum(0x7d8581,0,.584,0,1.841,1.224,1.346,16,'concrete');
    a.drum(a.iron,0,.124,0,1.914,.301,1.798,16);
    a.drum(a.iron,0,1.204,0,1.472,.229,1.436,16);
    a.rim(c.primary,0,1.318,0,1.162,.092);
    for(let i=0; i<8; i++) {
      const theta = i*Math.PI/4;
      a.add(a.iron,new THREE.BoxGeometry(.338,1.013,.179).rotateX(-.383)
        .translate(0,.662,1.549).rotateY(theta));
      a.add(a.gold,new THREE.BoxGeometry(.261,.124,.033).rotateX(-.383)
        .translate(0,.922,1.557).rotateY(theta));
    }
  }

  // --- 8. Machine Gun Turret (Pillbox Defense) ---
  static createGunTurret(faction = 'player') {
    const c = this.getFactionColors(faction);
    const group = new THREE.Group();

    this.addTurretPlinth(group,c);

    // Rotating Twin-Barrel Turret
    const turretGroup = new THREE.Group();
    turretGroup.position.set(0, 1.3, 0);

    const capGeo = new THREE.SphereGeometry(1.014, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2);
    const cap = new THREE.Mesh(capGeo, new THREE.MeshLambertMaterial({ color: c.primary }));
    turretGroup.add(cap);
    const a = new BuildingAssembly(turretGroup,c);
    a.drum(a.iron,0,.05,0,1.047,.237);
    a.drum(a.iron,0,.956,0,.498,.124,.437);
    a.drum(a.silver,0,1.027,0,.321,.067,.275);
    for (const s of [-1,1]) {
      a.deck(a.iron,s*.863,.316,0,.42,.516,1.142,.175,.076);
      a.bar(a.gold,s*.943,.325,.484,.161,.102,.104);
    }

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

    this.addTurretPlinth(group,c);

    // Swivel Launcher Rack
    const turretGroup = new THREE.Group();
    turretGroup.position.set(0, 1.5, 0);

    const a = new BuildingAssembly(turretGroup,c);
    a.drum(a.iron,0,-.115,0,1.121,.236,1.064);
    a.deck(c.primary,0,.073,0,1.848,.827,1.831,.257,.142);
    a.deck(a.iron,0,.501,0,1.442,.146,1.512,.235,.093);
    for(let i=-2;i<=2;i++) a.bar(a.silver,0,.579,i*.19,.886,.089,.085);
    a.stripe(0,.323,.873,1.296);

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

    const a = new BuildingAssembly(group,c);
    a.deck(a.cement,0,.227,0,2,.545,1.288,.086,.207,'concrete');
    a.deck(0x858989,0,.819,0,1.977,.758,.898,.098,.083,'concrete');
    a.deck(a.iron,0,1.239,0,2,.162,.799,.079,.061);
    a.stripe(0,.965,.407,1.467);
    for (const s of [-1,1]) {
      a.bar(a.iron,s*.843,.846,0,.135,.764,.993);
      a.bar(c.primary,s*.843,1.342,0,.146,.097,.668);
    }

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

    const steelMat = new THREE.MeshLambertMaterial({ color: 0x1a2128 });
    const crystalMat = new THREE.MeshStandardMaterial({
      color: c.primary === 0x1e88e5 ? 0x00e5ff : 0xff1744,
      emissive: c.primary === 0x1e88e5 ? 0x00b0ff : 0xd50000,
      emissiveIntensity: 0.95,
      roughness: 0.1,
      metalness: 0.9
    });

    this.addTurretPlinth(group,c);

    // Rotating Obelisk Spire Turret
    const turretGroup = new THREE.Group();
    turretGroup.position.set(0, 1.4, 0);

    const spireGeo = new THREE.CylinderGeometry(0.5, 1.4, 4.2, 4);
    const spire = new THREE.Mesh(spireGeo, steelMat);
    spire.position.set(0, 2.1, 0);
    turretGroup.add(spire);
    const a = new BuildingAssembly(turretGroup,c);
    for(let i=0;i<4;i++) {
      const t=i*Math.PI/2;
      a.add(c.primary,new THREE.BoxGeometry(.129,4.152,.127)
        .rotateX(-.214).translate(0,2.075,.954).rotateY(t));
    }
    a.drum(a.silver,0,4.116,0,.543,.162,.639,8);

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
    const a = new BuildingAssembly(group,c);
    for (const [x,z] of [[0,-1.24],[-1.31,1.03],[1.31,1.03]]) {
      a.drum(0xb7ae9d,x,1.793,z,1.132,2.951,1.132,24,'alloy');
      a.drum(a.iron,x,.532,z,1.261,.363,1.204,24);
      a.drum(a.silver,x,3.557,z,1.169,.662,.48,24,'alloy');
      a.drum(a.iron,x,3.94,z,.489,.123,.446,16);
      for(const y of [.886,3.087]) a.drum(c.primary,x,y,z,1.161,.277,1.161,24);
      for(const y of [1.13,1.968,2.853]) a.rim(a.iron,x,y,z,1.137,.042);
      for(let i=0; i<8; i++) {
        const t=i*Math.PI/4;
        a.bar(a.iron,x+1.132*Math.sin(t),1.979,z+1.132*Math.cos(t),.061,1.927,.076,0,t);
      }
      a.pipe(0xaa7446,.096,[[x,3.937,z],[x,4.336,z],[x*.784,4.336,0],[x*.784,.419,0]]);
    }
    a.ladder(-1.31,.379,2.257,3.187);
    a.bar(a.iron,0,3.278,2.073,3.353,.122,.409);
    a.rail(0,3.324,2.212,2.165);
    group.userData = { footprint: {w:3,h:3} };
    return group;
  }

  static create(type, faction = 'player') {
    const group = this.createStructure(type, faction);
    const data = group.userData, c = this.getFactionColors(faction);
    if (data.footprint.w >= 2 && !data.turret) this.addFoundation(group,c);
    if (type === 'command_center_advanced' || type === 'barracks_advanced') {
      const hq = type === 'command_center_advanced';
      const a = new BuildingAssembly(group,c);
      const x = hq ? 2.779 : -2.369, z = hq ? -2.68 : -2.322;
      if(!hq) this.addAntenna(a,x,.49,z,4.135);
      else {
        a.drum(a.iron,x,4.015,z,.306,3.174,.151,12);
        a.add(0xe7e4d7,new THREE.SphereGeometry(.617,16,10).translate(x,5.706,z),'alloy');
        a.rim(a.gold,x,5.706,z,.621,.041);
      }
      for (const s of [-1,1]) {
        a.bar(a.gold,s*(hq?1.402:.874),hq?2.16:2.411,hq?3.219:2.53,.22,.061,.418);
      }
    }
    return ModelGeometry.finish(group, 3.16, data.fans || []);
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
