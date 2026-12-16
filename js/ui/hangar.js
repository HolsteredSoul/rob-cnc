// Inspection uses the battlefield renderer while the lobby is idle. Preview
// actors own their meshes and animation clocks, but never join the simulation.
class ModelHangar {
  constructor(ctx) {
    this.ctx = ctx;
    this.active = false;
    this.dialog = document.getElementById('hangar');
    this.list = document.getElementById('hangar-list');
    this.motion = document.getElementById('hangar-motion');
    this.types = [...Object.keys(UNIT_SPECS), ...Object.keys(BUILDING_SPECS)];
    this.type = 'battle_tank';
    document.getElementById('open-hangar').addEventListener('click', () => this.open());
    document.getElementById('close-hangar').addEventListener('click', () => this.dialog.close());
    this.dialog.addEventListener('close', () => this.close());
    this.list.addEventListener('change', () => this.show(this.list.value));
    document.getElementById('hangar-prev').addEventListener('click', () => this.cycle(-1));
    document.getElementById('hangar-next').addEventListener('click', () => this.cycle(1));
    document.getElementById('hangar-plus').addEventListener('click', () => this.zoom(.82));
    document.getElementById('hangar-minus').addEventListener('click', () => this.zoom(1/.82));
    this.motion.addEventListener('click', () => {
      this.moving = !this.moving;
      this.motion.setAttribute('aria-pressed', String(this.moving));
    });
    this.dialog.addEventListener('keydown', e => {
      if (e.target === this.list) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') this.cycle(e.key === 'ArrowLeft' ? -1 : 1);
    });
    this.dialog.addEventListener('wheel', e => {
      e.stopPropagation();
      e.preventDefault();
      this.zoom(Math.exp(e.deltaY*.001));
    }, {passive:false});
    this.dialog.addEventListener('pointerdown', e => {
      if (e.target !== ctx.renderer.canvas) return;
      e.target.setPointerCapture(e.pointerId);
      this.drag = {x:e.clientX, y:e.clientY, id:e.pointerId};
    });
    this.dialog.addEventListener('pointermove', e => {
      if (this.drag?.id !== e.pointerId) return;
      this.yaw -= (e.clientX-this.drag.x)*.008;
      this.pitch = THREE.MathUtils.clamp(this.pitch + (e.clientY-this.drag.y)*.007, .03, 1.48);
      this.drag.x = e.clientX;
      this.drag.y = e.clientY;
    });
    this.dialog.addEventListener('lostpointercapture', () => this.drag = null);
  }

  cycle(step) {
    this.show(this.types[(this.types.indexOf(this.type) + step + this.types.length) % this.types.length]);
  }

  zoom(factor) {
    this.distance = THREE.MathUtils.clamp(this.distance * factor, 4.25, 25);
  }

  open() {
    if (this.active || this.ctx.missionActive) return;
    if (!this.list.options.length) {
      for (const type of this.types) this.list.add(new Option((UNIT_SPECS[type] || BUILDING_SPECS[type]).name,type));
    }
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(32,1,.05,160);
    this.stage();
    this.dialog.showModal();
    const renderer = this.ctx.renderer;
    this.dialog.prepend(renderer.canvas);
    renderer.onResize();
    this.active = true;
    this.show(this.type);
    this.render(0);
  }

  close() {
    if (!this.active) return;
    this.active = false;
    const renderer = this.ctx.renderer;
    document.getElementById('viewport').prepend(renderer.canvas);
    renderer.onResize();
    renderer.keysDown = {};
    this.sun.shadow.dispose();
    SceneResources.disposeRoots([this.scene]);
    this.scene = this.camera = this.preview = this.actor = this.sun = this.drag = null;
  }

  show(type) {
    if (this.preview) SceneResources.removeAndDispose(this.scene,[this.preview]);
    this.type = this.list.value = type;
    const spec = UNIT_SPECS[type] || BUILDING_SPECS[type];
    const infantry = spec.category === 'infantry';
    const building = !!BUILDING_SPECS[type];
    const factory = building ? BuildingModels : UnitModels;
    const side = (this.ctx.playerTeam || 'blue') === factory.playerTeam ? 'player' : 'enemy';
    this.actor = Object.assign(Object.create(building ? Building.prototype : Unit.prototype), {
      id:1, type, spec, speed:spec.speed, attackCooldown:spec.attackCooldown, cooldownTimer:0,
      waypoints:[], isAlive:true, isAir:spec.isAir, isVehicle:spec.isVehicle,
      position:new THREE.Vector3(), currentProduction:'light_tracks', productionProgress:0
    });
    const model = this.actor.mesh = this.actor.createMesh(type,side);
    const bounds = ModelGeometry.bounds(model);
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    const scale = (infantry ? 3.48 : 5.18) / Math.max(size.x,size.y,size.z);
    this.preview = new THREE.Group();
    this.preview.scale.setScalar(scale);
    this.preview.add(model);
    this.preview.position.set(-center.x*scale,-bounds.min.y*scale + (spec.isAir ? .61 : .01),-center.z*scale);
    this.scene.add(this.preview);
    this.focus = (center.y - bounds.min.y)*scale + (spec.isAir ? .61 : 0);
    this.yaw = infantry ? -.5 : type === 'ore_refinery' ? .73 : building ? -.65 : -.89;
    this.pitch = infantry ? .12 : building ? .48 : spec.isAir ? .3 : .245;
    this.distance = infantry ? 8.4 : building ? 14 : 10;
    // Fit in projected space. A tall mast, a low nose and a wide foundation
    // need different centres even when their world-space bounds match.
    const fitCamera = this.camera.clone();
    fitCamera.aspect = infantry ? .7 : 1.38;
    fitCamera.updateProjectionMatrix();
    for (let i=0; i<2; i++) {
      this.positionCamera(fitCamera,this.distance);
      const projection = new THREE.Matrix4().multiplyMatrices(fitCamera.projectionMatrix,fitCamera.matrixWorldInverse);
      const box = ModelGeometry.bounds(this.preview,projection);
      this.focus += (box.min.y + box.max.y) * .14 * this.distance / Math.cos(this.pitch);
      const frame = Math.max((box.max.y-box.min.y)/1.44, (box.max.x-box.min.x)/1.73);
      this.distance *= .18 + .82*frame;
    }
    if (type === 'helicopter') this.distance *= 1.16;
    this.time = 0;
    this.moving = false;
    this.motion.hidden = building;
    this.motion.setAttribute('aria-pressed','false');
    document.getElementById('hangar-title').textContent = spec.name;
    document.getElementById('hangar-label').textContent = 'Hangar  /  ' +
      String(this.types.indexOf(type)+1).padStart(2,'0') + ' of ' + this.types.length + '  /  ' +
      (building ? 'Structure' : infantry ? 'Infantry' : spec.isAir ? 'Aircraft' : 'Vehicle');
  }

  positionCamera(camera,d) {
    camera.position.set(Math.sin(this.yaw)*d*Math.cos(this.pitch),this.focus + d*Math.sin(this.pitch),
      Math.cos(this.yaw)*d*Math.cos(this.pitch));
    camera.lookAt(0,this.focus,0);
    camera.updateMatrixWorld();
  }

  render(delta) {
    const {canvas,renderer} = this.ctx.renderer;
    const aspect = canvas.width / Math.max(1,canvas.height);
    if (this.camera.aspect !== aspect) {
      this.camera.aspect = aspect;
      this.camera.updateProjectionMatrix();
    }
    const d = this.distance / Math.min(1,aspect / (this.actor.spec.category === 'infantry' ? .7 : 1.38));
    // Keep the display lit when backing away on a portrait screen.
    this.scene.fog.near = d + 3;
    this.scene.fog.far = d + 26;
    this.positionCamera(this.camera,d);
    this.time += delta;
    const actor = this.actor;
    if (actor instanceof Building) {
      actor.productionProgress = (this.time*.15)%1;
      actor.animateStructure(delta,true);
    } else {
      actor.waypoints.length = this.moving ? 1 : 0;
      actor.previewSpeed = this.moving ? actor.speed*.38 : 0;
      if (actor.type === 'harvester') {
        const cycle = this.time % 8;
        actor.harvesterState = this.moving ? 'RETURNING' : cycle < 6 ? 'MINING' : 'UNLOADING';
        actor.miningTimer = Math.max(0,cycle-6);
        actor.mesh.userData.oreCargo.visible = cycle < 7;
      }
      actor.updateAnimations(delta);
    }
    renderer.render(this.scene,this.camera);
  }

  stage() {
    const scene = this.scene;
    scene.background = new THREE.Color(0x182832);
    scene.fog = new THREE.Fog(0x12212b,17,39);
    const key = this.sun = new THREE.DirectionalLight(0xffe2c1,.86);
    key.position.set(-5,8,4);
    key.castShadow = true;
    Object.assign(key.shadow.camera,{left:-5,right:5,top:5,bottom:-5,near:.2,far:24});
    key.shadow.mapSize.set(2048,2048);
    key.shadow.bias = -.00016;
    key.shadow.normalBias = .009;
    const rim = new THREE.DirectionalLight(0x88ceff,.62);
    rim.position.set(4,1.9,-5);
    scene.add(key,rim,new THREE.HemisphereLight(0xdbeeff,0xb59e88,.56));
    const deck = document.createElement('canvas');
    deck.width = deck.height = 1024;
    const ctx = deck.getContext('2d');
    const stone = ctx.createImageData(1024,1024);
    let seed = 43661;
    for (let i=0; i<stone.data.length; i+=4) {
      seed = seed*16807%2147483647;
      const v = 48 + seed%26;
      stone.data[i] = v-6;
      stone.data[i+1] = v;
      stone.data[i+2] = v+3;
      stone.data[i+3] = 255;
    }
    ctx.putImageData(stone,0,0);
    for (let i=0; i<4; i++) {
      ctx.fillStyle = '#151c20';
      ctx.fillRect(i*256,0,2,1024);
      ctx.fillRect(0,i*256,1024,2);
    }
    ctx.translate(512,512);
    for (const [r,w,c] of [[270,2,'#ad9567'],[283,6,'#c58535'],[354,4,'#262d31']]) {
      ctx.lineWidth = w;
      ctx.strokeStyle = c;
      ctx.beginPath();
      ctx.arc(0,0,r,0,Math.PI*2);
      ctx.stroke();
    }
    for (let i=0; i<96; i++) {
      ctx.fillStyle = i%4 ? '#9c9f97' : '#ef9a35';
      ctx.fillRect(-1,295,2,i%4 ? 6 : 17);
      ctx.rotate(Math.PI/48);
    }
    ctx.setLineDash([4,10]);
    ctx.strokeStyle = '#afb9b766';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0,0,371,0,Math.PI*2);
    ctx.stroke();
    const shade = ctx.createRadialGradient(0,0,70,0,0,500);
    shade.addColorStop(0,'rgba(0,4,9,.7)');
    shade.addColorStop(.44,'rgba(0,4,9,0)');
    shade.addColorStop(1,'rgba(0,4,9,.86)');
    ctx.fillStyle = shade;
    ctx.fillRect(-512,-512,1024,1024);
    const map = new THREE.CanvasTexture(deck);
    map.anisotropy = 8;
    const floor = new THREE.Mesh(new THREE.CircleGeometry(6.5,96).rotateX(-Math.PI/2),
      new THREE.MeshPhongMaterial({map,bumpMap:map,bumpScale:.009,specular:0x262b2f,shininess:25}));
    floor.receiveShadow = true;
    const apron = new THREE.Mesh(new THREE.PlaneGeometry(50,50).rotateX(-Math.PI/2),
      new THREE.MeshLambertMaterial({color:0x0b1319}));
    apron.position.y = -.009;
    scene.add(floor,apron);
    const guides = [];
    for (let i=0; i<32; i++) {
      const a = i*Math.PI/16;
      const part = (w,h,d,y,r) => [w,h,d,r*Math.sin(a),y,r*Math.cos(a),0,a];
      guides.push(part(.72,.045,.06,.10,6.65));
    }
    scene.add(new THREE.Mesh(ModelGeometry.boxes(guides),new THREE.MeshBasicMaterial({color:0xb07136})));
    // Diffuse skylights and recessed perimeter lamps on the hangar wall.
    const wall = document.createElement('canvas');
    wall.width = 512;
    wall.height = 1024;
    const w = wall.getContext('2d');
    w.fillStyle = '#0a141a';
    w.fillRect(0,0,512,1024);
    for (let y=0; y<1024; y+=16) {
      w.fillStyle = '#0f1e26';
      w.fillRect(0,y,512,3);
    }
    for (let x=0; x<512; x+=128) {
      w.fillStyle = '#070e12';
      w.fillRect(x,0,5,1024);
      for (const [y,color,width] of [[961,'#ff913c',27],[702,'#9decff',107]]) {
        const glow = w.createRadialGradient(x+64,y,0,x+64,y,160);
        glow.addColorStop(0,color+'87');
        glow.addColorStop(.26,color+'2a');
        glow.addColorStop(1,color+'00');
        w.fillStyle = glow;
        w.fillRect(x-96,y-160,320,320);
        w.fillStyle = color;
        w.fillRect(x+64-width/2,y,width,5);
      }
      w.fillStyle = '#223742';
      for (let j=0; j<8; j++) w.fillRect(x+13,753+j*7,102,3);
    }
    // Draw uprights onto the inward-facing wall. The camera can pull back
    // past the wall without any uprights crossing in front of the model.
    for (let x=0; x<=512; x+=128) {
      w.fillStyle = '#071117';
      w.fillRect(x-7,0,14,1024);
      w.fillRect(x-12,978,24,46);
    }
    const back = new THREE.CanvasTexture(wall);
    back.wrapS = THREE.RepeatWrapping;
    back.repeat.x = 8;
    const surround = new THREE.Mesh(new THREE.CylinderGeometry(13.65,13.65,16,96,1,true),
      new THREE.MeshBasicMaterial({map:back,side:THREE.BackSide}));
    surround.position.y = 7.85;
    scene.add(surround);
  }
}
