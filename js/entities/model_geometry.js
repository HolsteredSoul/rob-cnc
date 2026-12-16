// Geometry belongs to the model. The surface atlas is reference counted.
class ModelGeometry {
  // Frame visible hard surfaces only. Box3.setFromObject in Three r128
  // does not account for the per-instance transforms on running gear.
  static bounds(root, view = new THREE.Matrix4()) {
    const box = new THREE.Box3(), p = new THREE.Vector3();
    const base = new THREE.Matrix4(), transform = new THREE.Matrix4();
    root.updateMatrixWorld(true);
    root.traverseVisible(part => {
      if (!part.isMesh || part.material.opacity < .22) return;
      base.multiplyMatrices(view, part.matrixWorld);
      const vertices = part.geometry.attributes.position;
      for (let n=0; n < (part.isInstancedMesh ? part.count : 1); n++) {
        if (part.isInstancedMesh) {
          part.getMatrixAt(n,transform);
          transform.premultiply(base);
        } else transform.copy(base);
        for (let i=0; i<vertices.count; i++) box.expandByPoint(p.fromBufferAttribute(vertices,i).applyMatrix4(transform));
      }
    });
    return box;
  }

  // A camera-parallel plane above the projected model. Offsetting along
  // screen-up keeps the gauge centered even at the edges of the viewport.
  static createGauge(width, height) {
    const bar = new THREE.Group();
    const plate = (w, h, color, order) => {
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({color, fog:false, depthTest:false, depthWrite:false}));
      plane.renderOrder = order;
      bar.add(plane);
      return plane;
    };
    plate(width + .12, height + .092, 0x0a1a20, 20);
    bar.userData.fill = plate(width, height, 0x55efba, 21);
    bar.userData.width = width;
    bar.visible = false;
    return bar;
  }

  static updateGauge(bar, origin, lift, camera, ratio, color) {
    if (camera && camera.quaternion) bar.quaternion.copy(camera.quaternion);
    bar.position.set(0,lift,0).applyQuaternion(bar.quaternion).add(origin);
    const fill = bar.userData.fill;
    fill.scale.x = Math.max(0.015, ratio);
    fill.position.x = (fill.scale.x - 1) * bar.userData.width * .5;
    fill.material.color.setHex(color || (ratio < .3 ? 0xff6256 : ratio < .6 ? 0xffb84d : 0x55efba));
  }

  static selectionBrackets(radius, friendly, square = false) {
    const group = new THREE.Group();
    const makeStroke = (width, color, height) => {
      const parts = [];
      for (let i = 0; i < 4; i++) {
        const angle = i * Math.PI/2;
        if (square) {
          const r = radius;
          parts.push(this.boxes([[r*.52,.017,width,r*.74,0,r],[width,.017,r*.52,r,0,r*.74]]).rotateY(angle));
        } else {
          parts.push(new THREE.RingGeometry(radius - width*.5, radius + width*.5,
            14,1,angle+.18,Math.PI/2-.36).rotateX(-Math.PI/2));
        }
      }
      const mesh = new THREE.Mesh(this.merge(parts), new THREE.MeshBasicMaterial({
        color, fog:false, transparent:true, opacity: height ? .97 : .65, depthWrite:false
      }));
      mesh.position.y = height;
      mesh.renderOrder = height ? 3 : 2;
      group.add(mesh);
    };
    makeStroke(square ? .25 : .15, 0x081d24, 0);
    makeStroke(square ? .125 : .072, friendly ? 0x55efba : 0xff7366, .016);
    group.position.y = .12;
    return group;
  }

  // Four seamless surface types in one texture. Every rigid group can still
  // draw in one pass. Each channel stores albedo variation and relief.
  static paintMap() {
    if (this.surface) return this.surface;
    const size = 256;
    const pixels = new Uint8ClampedArray(size * size * 4);
    let seed = 1295;
    const rng = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const grain = Float32Array.from({length:size * size}, () => rng() - .5);
    const noise = (x,y,k) => {
      const i = x >> k, j = y >> k, mask = (size >> k) - 1;
      const value = (a,b) => grain[(a & mask) + (b & mask) * size];
      const u = x / (1 << k) - i, v = y / (1 << k) - j;
      return (value(i,j)*(1-u)+value(i+1,j)*u)*(1-v) +
        (value(i,j+1)*(1-u)+value(i+1,j+1)*u)*v;
    };
    for (let y=0; y<size; y++) {
      const brushing = rng() * 10;
      for (let x=0; x<size; x++) {
        const i = (y * size + x)*4;
        const clouds = noise(x,y,5)*25 + noise(x,y,3)*18 + noise(x,y,1)*15;
        const grit = grain[i/4];
        const u = (x + (y < 128 ? 0 : 64)) % 128, v = y % 128;
        const edge = Math.min(u,v,128-u,128-v);
        const seam = edge === 0 ? -116 : edge === 1 ? 33 : edge < 5 ? -13 : 0;
        const bolt = Math.hypot(Math.min(u,128-u)-7,Math.min(v,128-v)-7);
        const pit = bolt < 1.4 ? 25 : bolt < 2.65 ? -90 : 0;
        const runoff = Math.max(0, noise(x,y,2) + noise(x,0,3)*.42) * 53;
        const groove = Math.abs((x + Math.abs((y%64)-32))%32-16);
        pixels[i] = 224 + clouds + grit*24 + seam + pit - runoff - (v<20? .5*(20-v) : 0);
        pixels[i+1] = 229 + clouds*.7 + brushing + grit*16 - runoff + (x<128 ? 0 : seam*.38);
        pixels[i+2] = 208 + clouds*1.65 + grit*49 + seam*.62 + pit*.5 - 1.16*runoff - (rng()<.017 ? 61 : 0);
        pixels[i+3] = 201 + clouds + grit*26 + (groove<2 ? -94 : groove<3.5 ? 23 : 0);
      }
    }
    // Scraped paint exposes light alloy along the lip and a dark hairline below it.
    for (let n=0; n<170; n++) {
      const x = rng()*size, y = rng()*size, angle = rng()*Math.PI;
      const len = 2 + rng()**4 * 28;
      for (let j=0; j<len; j++) {
        if (rng()<.19) continue;
        const i = 4 * (((x+j*Math.cos(angle)) & 255) + ((y+j*Math.sin(angle)) & 255)*size);
        pixels[i] = 245;
        pixels[(i+size*4)%pixels.length] -= 43;
        pixels[i+1] += 14;
      }
    }
    const map = new THREE.DataTexture(new Uint8Array(pixels.buffer), size, size, THREE.RGBAFormat);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.magFilter = THREE.LinearFilter;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.generateMipmaps = map.needsUpdate = true;
    map.userData = {surfaceUsers:0};
    this.surface = map;
    return map;
  }

  static shellMaterial() {
    const map = this.paintMap();
    const mat = new THREE.MeshPhongMaterial({
      map, bumpMap:map, bumpScale:.012, vertexColors:true, specular:0x434e58, shininess:30
    });
    map.userData.surfaceUsers++;
    mat.addEventListener('dispose', function release() {
      mat.removeEventListener('dispose',release);
      map.userData.surfaceUsers--;
    });
    // Bump, pigment and gloss respond to the same features. The channel
    // weights are constant over a triangle, with no atlas bleeding at distance.
    mat.onBeforeCompile = shader => {
      shader.vertexShader = 'attribute vec4 finishType; varying vec4 surfaceType;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n surfaceType = finishType;');
      shader.fragmentShader = 'varying vec4 surfaceType;\n' + shader.fragmentShader
        .replace('#include <map_fragment>', `
          float coating = dot(texture2D(map,vUv), surfaceType);
          diffuseColor.rgb *= coating * 1.06;
        `)
        .replace('#include <specularmap_fragment>', `
          float specularStrength = dot(vec4(.52,1.,.07,.12), surfaceType) * smoothstep(.49,.94,coating);
        `)
        .replace('#include <bumpmap_pars_fragment>', THREE.ShaderChunk.bumpmap_pars_fragment
          .replace(/texture2D\( bumpMap, ([^)]+)\)\.x/g, 'dot(texture2D(bumpMap,$1), surfaceType)'));
    };
    return mat;
  }

  // A soft sky / horizon reflection with a Fresnel edge for cab glass.
  static glaze(mesh) {
    const {material, geometry} = mesh;
    geometry.computeBoundingBox();
    const {min,max} = geometry.boundingBox;
    const p = geometry.attributes.position;
    const glass = new THREE.BufferAttribute(new Float32Array(p.count * 2),2);
    for (let i=0; i<p.count; i++) {
      glass.setXY(i, p.getX(i) + p.getZ(i), (p.getY(i) - min.y) / Math.max(.001,max.y - min.y));
    }
    geometry.setAttribute('glassUV',glass);
    material.onBeforeCompile = shader => {
      shader.vertexShader = 'attribute vec2 glassUV; varying vec2 pane;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n pane = glassUV;');
      shader.fragmentShader = 'varying vec2 pane;\n' + shader.fragmentShader.replace('#include <envmap_fragment>', `
        vec3 ray = normalize(vViewPosition);
        vec3 reflected = inverseTransformDirection(reflect(-ray,normal),viewMatrix);
        float fresnel = pow(1.0 - max(0.,dot(ray,normal)),3.);
        float sky = smoothstep(-.15,.35,reflected.y);
        float haze = exp(-abs(reflected.y-.16)*14.);
        float strip = smoothstep(.92,1.,cos(reflected.x*19.+reflected.z*5.)) * smoothstep(-.28,.32,reflected.y);
        vec3 tint = mix(vec3(.035,.065,.1),vec3(.24,.54,.75),sky) + vec3(.56,.45,.39)*haze;
        outgoingLight = mix(outgoingLight * .66, tint, .49 + .4*fresnel) + strip * vec3(.09,.14,.17);
        float height = smoothstep(.01, .94, pane.y);
        float sheen = smoothstep(.74,1.,cos(8.*pane.x + 3.5*pane.y + 4.*reflected.x));
        outgoingLight = outgoingLight * (.56+.48*height) + vec3(.08,.16,.21)*height*(.45+sheen);
        outgoingLight *= 1.-.35*smoothstep(.87,1.,pane.y);
      `);
    };
  }

  // One opaque shell per rigid group. Project each triangle onto its dominant
  // plane in group space, keeping panel scale consistent through bevels and
  // detail meshes. Never bake rotating parts, glass, beacons or effects.
  static finish(root, repeatSize, moving = []) {
    let paint;
    const groups = [];
    root.traverse(node => {
      if (node.isGroup) groups.push(node);
      if (node.material?.name === 'glass') this.glaze(node);
    });
    const v = new THREE.Vector3(), normal = new THREE.Vector3();
    const normalMatrix = new THREE.Matrix3();
    for (const group of groups) {
      const parts = group.children.filter(node => node.isMesh && !node.isInstancedMesh && node.material.isMeshLambertMaterial &&
        !node.material.transparent && node.material.side === THREE.FrontSide && !moving.includes(node));
      if (!parts.length) continue;
      const count = parts.reduce((n, part) => n + (part.geometry.index || part.geometry.attributes.position).count, 0);
      const pos = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
      const normals = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
      const colors = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
      const uv = new THREE.BufferAttribute(new Float32Array(count * 2), 2);
      const finishes = new THREE.BufferAttribute(new Uint8Array(count * 4), 4, true);
      let offset = 0;
      for (const part of parts) {
        part.updateMatrix();
        normalMatrix.getNormalMatrix(part.matrix);
        const geo = part.geometry, color = part.material.color;
        const channel = ['steel','alloy','concrete','rubber'].indexOf(part.material.name);
        const uvScale = (channel === 3 ? 1.5 : channel === 1 ? .78 : 1) / repeatSize;
        const n = (geo.index || geo.attributes.position).count;
        for (let i = 0; i < n; i++, offset++) {
          const index = geo.index ? geo.index.getX(i) : i;
          v.fromBufferAttribute(geo.attributes.position, index).applyMatrix4(part.matrix);
          normal.fromBufferAttribute(geo.attributes.normal, index).applyNormalMatrix(normalMatrix);
          pos.setXYZ(offset, v.x, v.y, v.z);
          normals.setXYZ(offset, normal.x, normal.y, normal.z);
          const base = group === root ? Math.max(0,1-v.y*2/repeatSize) : 0;
          const ao = (1 - base * .31) * (1 - .25 * Math.max(0,-normal.y));
          colors.setXYZ(offset, color.r*ao + .036*base, color.g*ao + .024*base, color.b*ao + .013*base);
          finishes.array[offset*4+Math.max(0,channel)] = 255;
          if (i % 3 !== 2) continue;
          const x = Math.abs(normal.x), y = Math.abs(normal.y), z = Math.abs(normal.z);
          for (let k = offset - 2; k <= offset; k++) {
            const u = x > y && x > z ? pos.getZ(k) : pos.getX(k);
            const t = y >= x && y >= z ? pos.getZ(k) : pos.getY(k);
            uv.setXY(k, u * uvScale + .216, t * uvScale + .278);
          }
        }
        // Source geometry and materials may still be used on another part.
        // None were uploaded to the renderer during model construction.
        group.remove(part);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', pos);
      geo.setAttribute('normal', normals);
      geo.setAttribute('color', colors);
      geo.setAttribute('uv', uv);
      geo.setAttribute('finishType', finishes);
      paint ||= this.shellMaterial();
      const shell = new THREE.Mesh(geo, paint);
      shell.castShadow = shell.receiveShadow = true;
      group.add(shell);
    }
    return root;
  }

  // Consume temporary geometries and combine static parts into one draw call.
  static merge(parts) {
    const positions = [], normals = [], colors = [];
    const colored = parts.some(part => part.getAttribute('color'));
    parts.forEach(part => {
      const geo = part.index ? part.toNonIndexed() : part;
      const p = geo.getAttribute('position'), n = geo.getAttribute('normal');
      const c = geo.getAttribute('color');
      for (let i = 0; i < p.count; i++) {
        positions.push(p.getX(i), p.getY(i), p.getZ(i));
        normals.push(n.getX(i), n.getY(i), n.getZ(i));
        if (colored) colors.push(c ? c.getX(i) : 1, c ? c.getY(i) : 1, c ? c.getZ(i) : 1);
      }
      if (geo !== part) geo.dispose();
      part.dispose();
    });
    const result = new THREE.BufferGeometry();
    result.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    result.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    if (colored) result.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    return result;
  }

  // Each box: width, height, depth, x, y, z, optional X/Y/Z rotation.
  static boxes(specs) {
    return this.merge(specs.map(s => new THREE.BoxGeometry(s[0], s[1], s[2])
      .rotateX(s[6] || 0).rotateY(s[7] || 0).rotateZ(s[8] || 0)
      .translate(s[3], s[4], s[5])));
  }

  static taperedBox(width, height, depth, inset) {
    const geo = new THREE.BoxGeometry(width, height, depth);
    const p = geo.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) > 0) p.setXYZ(i, p.getX(i) * (1 - inset * 2 / width), p.getY(i), p.getZ(i) * (1 - inset * 2 / depth));
    }
    geo.computeVertexNormals();
    return geo;
  }

  static track(width, height, length) {
    const outline = (w, h, y) => [
      [-w / 2 + h * .28, y], [w / 2 - h * .28, y],
      [w / 2, y + h * .3], [w / 2, y + h * .7],
      [w / 2 - h * .28, y + h], [-w / 2 + h * .28, y + h],
      [-w / 2, y + h * .7], [-w / 2, y + h * .3]
    ].map(p => new THREE.Vector2(p[0], p[1]));
    const shape = new THREE.Shape(outline(length, height, 0));
    shape.holes.push(new THREE.Path(outline(length - .2, height - .16, .08).reverse()));
    const geo = new THREE.ExtrudeGeometry(shape, {depth: width, steps: 1, bevelEnabled: false});
    geo.translate(0, 0, -width / 2);
    geo.rotateY(Math.PI / 2);
    return geo;
  }
}
