// Small geometry helpers for procedural assets. Returned geometry belongs to
// the model that uses it; no GPU resources are shared between model instances.
class ModelGeometry {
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

  // Immutable pixels are reusable. The WebGL texture and material themselves
  // belong to one model, so a capture or sale never invalidates another model.
  static paintMap() {
    const size = 64;
    if (!this.paintPixels) {
      const pixels = new Uint8Array(size * size * 4);
      let seed = 1295;
      const random = () => ((seed = seed * 16807 % 2147483647) / 2147483647);
      for (let y = 0; y < size; y++) {
        const streak = random() * 13;
        for (let x = 0; x < size; x++) {
          const u = x % 32, v = (y + (x < 32 ? 0 : 16)) % 32;
          const edge = Math.min(u, v, 32 - u, 32 - v);
          let value = 211 + random() * 28 + streak - ((x >> 5) ^ (y >> 5)) * 14;
          if (edge === 0) value *= .45;
          if (edge === 1) value = random() > .22 ? 255 : 160;
          if ((u === 4 || u === 28) && (v === 4 || v === 28)) value = 86;
          const i = (y * size + x) * 4;
          pixels[i] = value;
          pixels[i + 1] = value * .99;
          pixels[i + 2] = value * .96;
          pixels[i + 3] = 255;
        }
      }
      this.paintPixels = pixels;
    }
    const map = new THREE.DataTexture(this.paintPixels, size, size, THREE.RGBAFormat);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.magFilter = THREE.LinearFilter;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.generateMipmaps = map.needsUpdate = true;
    return map;
  }

  // One opaque shell per rigid group. Project each triangle onto its dominant
  // plane in group space, keeping panel scale consistent through bevels and
  // detail meshes. Never bake rotating parts, glass, beacons or effects.
  static finish(root, repeatSize, moving = []) {
    const paint = new THREE.MeshPhongMaterial({
      map: this.paintMap(), vertexColors: true, specular: 0x262c30, shininess: 19
    });
    const groups = [];
    root.traverse(node => { if (node.isGroup) groups.push(node); });
    const v = new THREE.Vector3(), normal = new THREE.Vector3();
    for (const group of groups) {
      const parts = group.children.filter(node => node.isMesh && node.material.isMeshLambertMaterial &&
        !node.material.transparent && node.material.side === THREE.FrontSide && !moving.includes(node));
      if (!parts.length) continue;
      const count = parts.reduce((n, part) => n + (part.geometry.index || part.geometry.attributes.position).count, 0);
      const pos = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
      const normals = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
      const colors = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
      const uv = new THREE.BufferAttribute(new Float32Array(count * 2), 2);
      let offset = 0;
      for (const part of parts) {
        part.updateMatrix();
        const geo = part.geometry, color = part.material.color;
        const n = (geo.index || geo.attributes.position).count;
        for (let i = 0; i < n; i++, offset++) {
          const index = geo.index ? geo.index.getX(i) : i;
          v.fromBufferAttribute(geo.attributes.position, index).applyMatrix4(part.matrix);
          normal.fromBufferAttribute(geo.attributes.normal, index).transformDirection(part.matrix);
          pos.setXYZ(offset, v.x, v.y, v.z);
          normals.setXYZ(offset, normal.x, normal.y, normal.z);
          colors.setXYZ(offset, color.r, color.g, color.b);
          if (i % 3 !== 2) continue;
          const x = Math.abs(normal.x), y = Math.abs(normal.y), z = Math.abs(normal.z);
          for (let k = offset - 2; k <= offset; k++) {
            const u = x > y && x > z ? pos.getZ(k) : pos.getX(k);
            const t = y >= x && y >= z ? pos.getZ(k) : pos.getY(k);
            uv.setXY(k, u / repeatSize + .25, t / repeatSize + .25);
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
