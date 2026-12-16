// ==========================================================================
// Command & Conquer RTS - Projectiles, Ballistics & Particle Explosions
// ==========================================================================

class ProjectileManager {
  constructor(scene, fogOfWar = null) {
    this.scene = scene;
    this.fogOfWar = fogOfWar;
    this.projectiles = [];
    this.particles = [];
    this.particleLimit = 220;

    // Shared geometries and materials for max performance
    this.tracerMat = new THREE.MeshBasicMaterial({ color: 0xffe066 });
    this.tracerGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.9);
    this.tracerGeo.rotateX(Math.PI / 2);
    this.shellMat = new THREE.MeshBasicMaterial({ color: 0xffaa22 });

    this.rocketGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.7, 6);
    this.rocketGeo.rotateX(Math.PI / 2);
    this.rocketMat = new THREE.MeshLambertMaterial({ color: 0xcccccc });

    this.grenadeGeo = new THREE.SphereGeometry(0.16, 6, 6);
    this.grenadeMat = new THREE.MeshLambertMaterial({ color: 0x222222 });

    this.bombGeo = new THREE.CylinderGeometry(0.18, 0.25, 0.9, 8);
    this.bombGeo.rotateX(Math.PI / 2);
    this.bombMat = new THREE.MeshLambertMaterial({ color: 0x334433 });

    this.sparkGeo = new THREE.BoxGeometry(0.12, 0.12, 0.12);
    this.sparkMat = new THREE.MeshBasicMaterial({ color: 0xffcc00 });
    this.impactRingGeo = new THREE.RingGeometry(.85, 1, 48);
    this.impactRingGeo.rotateX(-Math.PI / 2);
    this.scorchGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.fxTexture = this.createFxTexture();
    this.cloudTexture = this.createCloudTexture();
    this.laserBeams = [];
    this.laserCoreMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.laserAuraMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.65 });
  }

  createFxTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const glow = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    glow.addColorStop(0, 'rgba(255,255,255,1)');
    glow.addColorStop(0.35, 'rgba(255,210,115,0.9)');
    glow.addColorStop(1, 'rgba(255,120,20,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(canvas);
  }

  // Build a single irregular, feathered silhouette. Each plume rotates a
  // different copy, and the same texture makes the ground scars less uniform.
  createCloudTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 96;
    const ctx = canvas.getContext('2d');
    for (let i = 0; i < 15; i++) {
      const angle = 2.4 * i, dist = 6 * Math.sqrt(i);
      const x = 48 + Math.cos(angle) * dist, y = 48 + Math.sin(angle) * dist;
      const radius = 19 + 5 * Math.sin(i * 5);
      const puff = ctx.createRadialGradient(x, y, 0, x, y, radius);
      puff.addColorStop(0, 'rgba(255,255,255,.9)');
      puff.addColorStop(.55, 'rgba(224,220,209,.43)');
      puff.addColorStop(1, 'rgba(160,162,161,0)');
      ctx.fillStyle = puff;
      ctx.fillRect(x-radius, y-radius, radius*2, radius*2);
    }
    return new THREE.CanvasTexture(canvas);
  }

  visibleAt(pos) {
    return !this.fogOfWar || this.fogOfWar.isVisible(pos.x, pos.z);
  }

  removeProjectile(projectile) {
    if (projectile && projectile.mesh) this.scene.remove(projectile.mesh);
  }

  removeParticle(particle) {
    if (!particle) return;
    if (particle.mesh) this.scene.remove(particle.mesh);
    // Sprite geometry belongs to THREE; only the per-particle material is ours.
    if (particle.ownedMaterial && particle.mesh && particle.mesh.material) particle.mesh.material.dispose();
    if (particle.ownedGeometry && particle.mesh && particle.mesh.geometry) particle.mesh.geometry.dispose();
  }

  removeLaser(beam) {
    if (!beam || !beam.mesh) return;
    this.scene.remove(beam.mesh);
    beam.mesh.traverse((object) => {
      if (object.geometry) object.geometry.dispose();
      if (object.material && object.material !== this.laserCoreMat) object.material.dispose();
    });
  }

  // Remove all transient combat visuals and effects when changing missions.
  // This prevents an in-flight shot or delayed explosion from crossing into
  // the newly spawned battlefield.
  clear() {
    this.projectiles.forEach((p) => {
      this.removeProjectile(p);
    });
    this.particles.forEach((p) => {
      this.removeParticle(p);
    });
    this.laserBeams.forEach((beam) => {
      this.removeLaser(beam);
    });
    this.projectiles = [];
    this.particles = [];
    this.laserBeams = [];
  }

  reset() {
    this.clear();
  }

  // Call only when the manager itself is permanently discarded.  Mission
  // reloads deliberately use clear() so these cached GPU assets can be reused.
  dispose() {
    this.clear();
    [this.tracerGeo, this.rocketGeo, this.grenadeGeo, this.bombGeo, this.sparkGeo, this.impactRingGeo, this.scorchGeo]
      .forEach((geometry) => geometry.dispose());
    [this.tracerMat, this.shellMat, this.rocketMat, this.grenadeMat, this.bombMat,
      this.sparkMat, this.laserCoreMat, this.laserAuraMat].forEach((material) => material.dispose());
    if (this.fxTexture) this.fxTexture.dispose();
    this.cloudTexture.dispose();
  }

  // Fire bullet / machine gun tracer
  spawnBullet(fromPos, toPos, targetEntity, damage, shooter) {
    const mesh = new THREE.Mesh(this.tracerGeo, this.tracerMat);
    mesh.visible = this.visibleAt(fromPos);
    mesh.position.copy(fromPos);
    mesh.lookAt(toPos);
    this.scene.add(mesh);

    this.projectiles.push({
      type: 'bullet',
      mesh: mesh,
      pos: fromPos.clone(),
      startPos: fromPos.clone(),
      targetPos: toPos.clone(),
      targetEntity: targetEntity,
      damage: damage,
      shooter: shooter,
      speed: 65,
      progress: 0,
      totalDist: fromPos.distanceTo(toPos)
    });
  }

  // Fire arcing grenade
  spawnGrenade(fromPos, toPos, targetEntity, damage, shooter, splashRadius = 3.5) {
    const mesh = new THREE.Mesh(this.grenadeGeo, this.grenadeMat);
    mesh.visible = this.visibleAt(fromPos);
    mesh.position.copy(fromPos);
    this.scene.add(mesh);

    this.projectiles.push({
      type: 'grenade',
      mesh: mesh,
      startPos: fromPos.clone(),
      targetPos: toPos.clone(),
      targetEntity: targetEntity,
      damage: damage,
      shooter: shooter,
      splashRadius: splashRadius,
      speed: 22,
      progress: 0,
      arcHeight: 5.5,
      totalDist: fromPos.distanceTo(toPos)
    });
  }

  // Fire homing or straight rocket
  spawnRocket(fromPos, toPos, targetEntity, damage, shooter, splashRadius = 2.0) {
    const mesh = new THREE.Mesh(this.rocketGeo, this.rocketMat);
    mesh.visible = this.visibleAt(fromPos);
    mesh.position.copy(fromPos);
    mesh.lookAt(toPos);
    this.scene.add(mesh);

    this.projectiles.push({
      type: 'rocket',
      mesh: mesh,
      pos: fromPos.clone(),
      startPos: fromPos.clone(),
      targetPos: toPos.clone(),
      targetEntity: targetEntity,
      damage: damage,
      shooter: shooter,
      splashRadius: splashRadius,
      speed: 38,
      progress: 0,
      totalDist: fromPos.distanceTo(toPos)
    });
  }

  // Tank heavy shell
  spawnTankShell(fromPos, toPos, targetEntity, damage, shooter) {
    const mesh = new THREE.Mesh(this.tracerGeo, this.shellMat);
    mesh.visible = this.visibleAt(fromPos);
    mesh.scale.set(2, 2, 2.5);
    mesh.position.copy(fromPos);
    mesh.lookAt(toPos);
    this.scene.add(mesh);

    this.projectiles.push({
      type: 'shell',
      mesh: mesh,
      pos: fromPos.clone(),
      startPos: fromPos.clone(),
      targetPos: toPos.clone(),
      targetEntity: targetEntity,
      damage: damage,
      shooter: shooter,
      splashRadius: 2.5,
      speed: 75,
      progress: 0,
      totalDist: fromPos.distanceTo(toPos)
    });
  }

  // Aerial bomb dropped by Harrier
  spawnAerialBomb(dropPos, damage, shooter) {
    const mesh = new THREE.Mesh(this.bombGeo, this.bombMat);
    mesh.visible = this.visibleAt(dropPos);
    mesh.position.copy(dropPos);
    mesh.rotation.x = Math.PI / 2; // Point down
    this.scene.add(mesh);

    this.projectiles.push({
      type: 'bomb',
      mesh: mesh,
      pos: dropPos.clone(),
      targetPos: new THREE.Vector3(dropPos.x, 0, dropPos.z),
      damage: damage,
      shooter: shooter,
      splashRadius: 5.0,
      fallSpeed: 28
    });
  }

  // High-Energy Continuous Laser Beam
  spawnLaserBeam(fromPos, toPos, targetEntity, damage, shooter, colorHex = 0x00e5ff) {
    const dist = fromPos.distanceTo(toPos);
    const midPoint = fromPos.clone().add(toPos).multiplyScalar(0.5);

    // Laser Core (Intense white hot)
    const coreGeo = new THREE.CylinderGeometry(0.08, 0.08, dist, 6);
    coreGeo.rotateX(Math.PI / 2);
    const coreMesh = new THREE.Mesh(coreGeo, this.laserCoreMat);

    // Laser Aura (Faction/Energy color)
    const auraGeo = new THREE.CylinderGeometry(0.24, 0.24, dist, 6);
    auraGeo.rotateX(Math.PI / 2);
    const auraMat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.65 });
    const auraMesh = new THREE.Mesh(auraGeo, auraMat);

    const laserGroup = new THREE.Group();
    laserGroup.add(coreMesh, auraMesh);
    laserGroup.position.copy(midPoint);
    laserGroup.lookAt(toPos);
    laserGroup.visible = this.visibleAt(fromPos) && this.visibleAt(toPos);
    this.scene.add(laserGroup);

    // Deal immediate damage
    if (targetEntity && targetEntity.isAlive) {
      targetEntity.takeDamage(damage, shooter);
    }
    this.spawnSparks(toPos, 4);

    this.laserBeams.push({
      mesh: laserGroup,
      origin: fromPos.clone(),
      end: toPos.clone(),
      duration: 0.35,
      maxDuration: 0.35,
      targetEntity: targetEntity
    });
  }

  // Update physics and collision
  update(delta, entityManager) {
    // 0. Update Laser Beams
    for (let i = this.laserBeams.length - 1; i >= 0; i--) {
      const lb = this.laserBeams[i];
      lb.mesh.visible = this.visibleAt(lb.origin) && this.visibleAt(lb.end);
      lb.duration -= delta;
      const progress = lb.duration / lb.maxDuration;
      lb.mesh.scale.set(progress, progress, 1);

      if (lb.duration <= 0) {
        this.removeLaser(lb);
        this.laserBeams.splice(i, 1);
      }
    }
    // 1. Update Projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];

      if (p.type === 'bomb') {
        p.pos.y -= p.fallSpeed * delta;
        p.mesh.position.copy(p.pos);
        p.mesh.visible = this.visibleAt(p.pos);

        if (p.pos.y <= 0.2) {
          // Detonate bomb
          this.explodeAt(p.pos, true, 2.5);
          this.spawnImpactMark(p.pos, 0x241b18, 2.1, 0.62);
          if (entityManager) {
            entityManager.applyAreaDamage(p.pos, p.damage, p.splashRadius, p.shooter);
          }
          if (window.soundFX) window.soundFX.playExplosion(true);
          this.removeProjectile(p);
          this.projectiles.splice(i, 1);
        }
        continue;
      }

      // If guided rocket has target entity, update target coordinate
      if (p.type === 'rocket' && p.targetEntity && p.targetEntity.isAlive) {
        p.targetPos.copy(p.targetEntity.position);
        p.totalDist = p.startPos.distanceTo(p.targetPos);
      }

      const step = (p.speed * delta) / Math.max(1, p.totalDist);
      p.progress += step;

      if (p.progress >= 1.0) {
        // Impact
        this.onImpact(p, entityManager);
        this.removeProjectile(p);
        this.projectiles.splice(i, 1);
      } else {
        // Interpolate position
        if (p.type === 'grenade') {
          const currentX = THREE.MathUtils.lerp(p.startPos.x, p.targetPos.x, p.progress);
          const currentZ = THREE.MathUtils.lerp(p.startPos.z, p.targetPos.z, p.progress);
          const heightArc = Math.sin(p.progress * Math.PI) * p.arcHeight;
          const currentY = THREE.MathUtils.lerp(p.startPos.y, p.targetPos.y, p.progress) + heightArc;

          p.mesh.position.set(currentX, currentY, currentZ);
          p.mesh.rotation.x += 10 * delta;
          p.mesh.rotation.y += 10 * delta;
        } else {
          p.pos.lerpVectors(p.startPos, p.targetPos, p.progress);
          p.mesh.position.copy(p.pos);

          // Rocket smoke trail
          if (p.type === 'rocket' && p.progress >= (p.nextTrail || 0)) {
            this.spawnSmokeParticle(p.pos, .67);
            p.nextTrail = p.progress + 1.15 / Math.max(1, p.totalDist);
          }
        }
        p.mesh.visible = this.visibleAt(p.mesh.position);
      }
    }

    // 2. Update Explosion Particles & Debris
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= delta;

      if (pt.life <= 0) {
        this.removeParticle(pt);
        this.particles.splice(i, 1);
      } else {
        pt.pos.addScaledVector(pt.velocity, delta);
        if (pt.gravity) pt.velocity.y -= 18 * delta;
        pt.mesh.position.copy(pt.pos);
        pt.mesh.visible = this.visibleAt(pt.pos);

        const progress = 1 - (pt.life / pt.maxLife);
        if (pt.type === 'fire') {
          const scale = pt.baseScale * (1 + Math.sqrt(progress) * 2.6);
          pt.mesh.scale.set(scale, scale, scale);
          pt.mesh.material.color.setRGB(1, 1 - .81 * progress, .75 * (1 - progress) ** 4);
          pt.mesh.material.opacity = (1 - progress) ** 1.6;
        } else if (pt.type === 'smoke') {
          const scale = pt.baseScale * (1 + Math.sqrt(progress) * 2.7);
          pt.mesh.scale.set(scale, scale * (1 + .3 * progress), 1);
          pt.mesh.material.rotation += pt.spin * delta;
          pt.mesh.material.opacity = .62 * (1 - progress);
        } else if (pt.type === 'wave') {
          pt.mesh.scale.setScalar(pt.baseScale * (.15 + .85 * Math.sqrt(progress)));
          pt.mesh.material.opacity = .7 * (1 - progress) ** 2;
        } else if (pt.type === 'mark') {
          const scale = pt.baseScale * (1 + progress * 0.35);
          pt.mesh.scale.set(scale, scale, scale);
          pt.mesh.material.opacity = Math.max(0, pt.baseOpacity * (1 - progress));
        } else if (pt.type === 'debris') {
          pt.mesh.rotation.set(-Math.atan2(pt.velocity.y, Math.hypot(pt.velocity.x, pt.velocity.z)),
            Math.atan2(pt.velocity.x, pt.velocity.z), 0, 'YXZ');
          pt.mesh.scale.z = (1 - progress) * 4;
        }
      }
    }
  }

  onImpact(p, entityManager) {
    const impactPos = p.targetPos.clone();

    if (p.type === 'bullet') {
      // Direct damage
      if (p.targetEntity && p.targetEntity.isAlive) {
        p.targetEntity.takeDamage(p.damage, p.shooter);
      }
      this.spawnSparks(impactPos, 3);
      this.spawnImpactMark(impactPos, 0x8c6a3d, 0.38, 0.28);
    } else if (p.type === 'grenade') {
      // AoE damage
      if (entityManager) {
        entityManager.applyAreaDamage(impactPos, p.damage, p.splashRadius, p.shooter);
      }
      this.explodeAt(impactPos, false, 1.2);
      this.spawnImpactMark(impactPos, 0x4c4033, 1.0, 0.42);
      if (window.soundFX) window.soundFX.playExplosion(false);
    } else if (p.type === 'rocket') {
      if (p.targetEntity && p.targetEntity.isAlive) {
        p.targetEntity.takeDamage(p.damage, p.shooter);
      }
      if (entityManager && p.splashRadius) {
        entityManager.applyAreaDamage(impactPos, p.damage * 0.45, p.splashRadius, p.shooter);
      }
      this.explodeAt(impactPos, false, 1.5);
      this.spawnImpactMark(impactPos, 0x47392f, 1.2, 0.48);
      if (window.soundFX) window.soundFX.playExplosion(false);
    } else if (p.type === 'shell') {
      if (p.targetEntity && p.targetEntity.isAlive) {
        p.targetEntity.takeDamage(p.damage, p.shooter);
      }
      if (entityManager) {
        entityManager.applyAreaDamage(impactPos, p.damage * 0.5, p.splashRadius, p.shooter);
      }
      this.explodeAt(impactPos, true, 1.8);
      this.spawnImpactMark(impactPos, 0x30251f, 1.55, 0.55);
      if (window.soundFX) window.soundFX.playExplosion(true);
    }
  }

  // Create a compact fire, spark, and smoke impact effect.
  explodeAt(pos, isLarge = false, scaleMul = 1.0) {
    if (!this.visibleAt(pos) || this.particles.length + 2 > this.particleLimit) return;
    const count = Math.min(isLarge ? 10 : 5, this.particleLimit - this.particles.length - 2);
    if (pos.y < 3) {
      const wave = new THREE.Mesh(this.impactRingGeo, new THREE.MeshBasicMaterial({
        color: 0xffdaa2, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
      }));
      wave.position.set(pos.x, .16, pos.z);
      this.scene.add(wave);
      this.particles.push({
        type: 'wave', mesh: wave, pos: wave.position.clone(), velocity: new THREE.Vector3(),
        life: .44, maxLife: .44, baseScale: 2.7 * scaleMul, ownedMaterial: true
      });
    }

    // Billboard fire gives a clear impact read with one shared canvas texture.
    const fireMesh = this.createFxSprite(0xfff5c2, .95, 1.6 * scaleMul);
    fireMesh.material.blending = THREE.AdditiveBlending;
    fireMesh.renderOrder = 1;
    fireMesh.position.copy(pos);
    fireMesh.position.y = Math.max(pos.y, .4);
    this.scene.add(fireMesh);

    this.particles.push({
      type: 'fire',
      mesh: fireMesh,
      pos: fireMesh.position.clone(),
      velocity: new THREE.Vector3(0, 2.8, 0),
      life: .45,
      maxLife: .45,
      baseScale: 1.6 * scaleMul,
      ownedMaterial: true
    });

    // Flying debris sparks
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.sparkGeo, this.sparkMat);
      mesh.position.copy(pos);
      this.scene.add(mesh);

      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 16 * scaleMul,
        (3 + Math.random() * 5) * scaleMul,
        (Math.random() - 0.5) * 16 * scaleMul
      );

      this.particles.push({
        type: 'debris',
        mesh: mesh,
        pos: pos.clone(),
        velocity: vel,
        gravity: true,
        life: 0.5 + Math.random() * 0.4,
        maxLife: 0.9
      });
    }

    // Rising Smoke Puffs
    for (let i = 0; i < (isLarge ? 5 : 2); i++) {
      this.spawnSmokeParticle(
        pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2, 0.5, (Math.random() - 0.5) * 2)),
        scaleMul
      );
    }
  }

  spawnSmokeParticle(pos, scaleMul = 1.0) {
    if (!this.visibleAt(pos) || this.particles.length >= this.particleLimit) return;
    const mesh = this.createFxSprite(0x646462, .58, scaleMul, this.cloudTexture);
    mesh.material.rotation = Math.random() * Math.PI * 2;
    mesh.position.copy(pos);
    this.scene.add(mesh);
    const duration = .8 + Math.random() * .7;
    this.particles.push({
      type: 'smoke',
      mesh: mesh,
      pos: pos.clone(),
      velocity: new THREE.Vector3(.25 + Math.random() * 2, 1.8 + Math.random() * 1.9, Math.random() - .5),
      spin: Math.random() * 1.8 - .9,
      life: duration, maxLife: duration,
      baseScale: scaleMul,
      ownedMaterial: true
    });
  }

  createFxSprite(color, opacity, scale, map = this.fxTexture) {
    const material = new THREE.SpriteMaterial({
      map,
      color: color,
      transparent: true,
      opacity: opacity,
      depthWrite: false
    });
    const sprite = new THREE.Sprite(material);
    sprite.scale.set(scale, scale, 1);
    return sprite;
  }

  spawnImpactMark(pos, color, size, opacity) {
    if (pos.y > 4 || !this.visibleAt(pos) || this.particles.length >= this.particleLimit) return;
    const material = new THREE.MeshBasicMaterial({ color, map: this.cloudTexture, transparent: true, opacity, depthWrite: false });
    const mesh = new THREE.Mesh(this.scorchGeo, material);
    mesh.rotation.y = Math.random() * Math.PI * 2;
    mesh.position.set(pos.x, 0.025, pos.z);
    this.scene.add(mesh);
    const duration = size >= 1 ? 5 : .8;
    this.particles.push({
      type: 'mark', mesh, pos: mesh.position.clone(), velocity: new THREE.Vector3(),
      life: duration, maxLife: duration, baseScale: size, baseOpacity: opacity,
      ownedMaterial: true
    });
  }

  spawnSparks(pos, count = 3) {
    if (!this.visibleAt(pos)) return;
    for (let i = 0; i < count && this.particles.length < this.particleLimit; i++) {
      const mesh = new THREE.Mesh(this.sparkGeo, this.sparkMat);
      mesh.scale.set(0.6, 0.6, 0.6);
      mesh.position.copy(pos);
      this.scene.add(mesh);

      this.particles.push({
        type: 'debris',
        mesh: mesh,
        pos: pos.clone(),
        velocity: new THREE.Vector3((Math.random() - 0.5) * 8, 3 + Math.random() * 6, (Math.random() - 0.5) * 8),
        gravity: true,
        life: 0.25,
        maxLife: 0.25
      });
    }
  }
}
