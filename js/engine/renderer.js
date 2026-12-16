// ==========================================================================
// Command & Conquer RTS - 3D Three.js Renderer & RTS Camera
// ==========================================================================

class GameRenderer {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    if (!this.canvas && typeof document !== 'undefined') {
      this.canvas = document.createElement('canvas');
      this.canvas.id = canvasId || 'three-canvas';
    }
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.raycaster = new THREE.Raycaster();
    this.mouse = new THREE.Vector2();
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

    // Camera target & navigation
    this.targetPos = new THREE.Vector3(50, 0, 50); // Center of starting area
    this.currentPos = new THREE.Vector3(50, 48, 86); // Angled C&C perspective
    this.camOffset = new THREE.Vector3(0, 48, 36);  // ~53 degree isometric tilt
    this.zoomLevel = 1.0;
    this.minZoom = 0.28;
    this.maxZoom = 1.8;
    
    // Pan speeds
    this.keyPanSpeed = 45;
    this.edgePanSpeed = 28;
    this.keysDown = {};
    this.mousePos = { x: 0, y: 0 };
    this.isMiddleDragging = false;
    this.lastMousePos = { x: 0, y: 0 };
    this.pointerInside = false;
    this.pointerLocked = false;
    this.lockEnabled = false;
    this.touchInput = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    this.mobileGraphics = this.touchInput;
    this.virtualCursor = { x: 400, y: 300 };
    this.lockRoot = null;
    this.lockBounds = null;
    this.cursorEl = null;
    this.lockHintEl = null;
    this.orderCursor = 'select';
    this._lockWarmup = 0;
    this.cursorSensitivity = this.loadMouseSetting('vanguard-cursor-sens', 0.4, 2.5);
    this.edgeSensitivity = this.loadMouseSetting('vanguard-edge-sens', 0, 2);
    
    // Map bounds (clamping)
    this.mapBounds = { minX: 10, maxX: 190, minZ: 10, maxZ: 190 };
    
    this.init();
  }

  init() {
    // 1. Scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0e1317);
    this.scene.fog = new THREE.FogExp2(0x0e1317, 0.0035);

    // 2. Camera: Angled RTS perspective
    const size = this.getViewportSize();
    const aspect = size.width / Math.max(1, size.height);
    this.camera = new THREE.PerspectiveCamera(42, aspect, 1, 600);
    this.updateCameraPosition();

    // 3. WebGL Renderer
    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: !this.mobileGraphics,
        powerPreference: "high-performance",
        preserveDrawingBuffer: true
      });
      this.renderer.setPixelRatio(this.mobileGraphics ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.setSize(size.width, size.height, false);
      this.renderer.shadowMap.enabled = !this.mobileGraphics;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    } catch (err) {
      console.warn('[CNC RTS]: WebGL unavailable, using fallback renderer', err);
      this.renderer = this.createFallbackRenderer();
      this.renderer.setSize(size.width, size.height);
    }

    // 4. Lighting
    this.setupLighting();

    // 5. Event Listeners
    this.lockRoot = document.getElementById('game-container') || this.canvas;
    this.cursorEl = document.getElementById('game-cursor');
    this.lockHintEl = document.getElementById('pointer-lock-hint');

    window.addEventListener('resize', () => this.onResize());
    if (window.visualViewport) window.visualViewport.addEventListener('resize', () => this.onResize());
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.onResize());
      this.resizeObserver.observe(this.canvas);
    }
    window.addEventListener('pointerdown', (e) => {
      this.setTouchInput(e.pointerType === 'touch' || e.pointerType === 'pen');
    }, true);
    window.addEventListener('keydown', (e) => {
      const target = e.target;
      const focusedControl = !!(target && target.closest && target.closest('#sidebar, #top-tactical-bar, #selection-card, #mission-objective-bar, .modal-overlay, button, .build-card, .build-tab, .cmd-mode-btn'));
      if (!focusedControl) this.keysDown[e.key.toLowerCase()] = true;
      if (this.lockEnabled && this.isScrollKey(e) && !focusedControl) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.keysDown[e.key.toLowerCase()] = false);

    window.addEventListener('mousemove', (e) => this.applyMouseMove(e));
    this.canvas.addEventListener('mouseenter', () => {
      if (!this.pointerLocked) this.pointerInside = true;
    });
    this.canvas.addEventListener('mouseleave', () => {
      if (!this.pointerLocked) this.pointerInside = false;
    });
    document.addEventListener('mouseout', (e) => {
      if (!e.relatedTarget && !this.pointerLocked) this.pointerInside = false;
    });
    window.addEventListener('blur', () => {
      this.keysDown = {};
      this.isMiddleDragging = false;
      if (!this.pointerLocked) this.pointerInside = false;
    });
    document.addEventListener('pointerlockchange', () => this.onPointerLockChange());
    document.addEventListener('mozpointerlockchange', () => this.onPointerLockChange());

    // While locked, mouse events target the game container, even over the canvas.
    this.lockRoot.addEventListener('mousedown', (e) => {
      if (this.touchInput || e.button !== 1) return;
      const pt = this.getPointerClient(e);
      const target = this.pointerLocked ? document.elementFromPoint(pt.x, pt.y) : e.target;
      if (target !== this.canvas) return;
      this.isMiddleDragging = true;
      this.lastMousePos = pt;
      e.preventDefault();
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 1) this.isMiddleDragging = false;
    });

    window.addEventListener('wheel', (e) => {
      if (this.touchInput || (!this.pointerLocked && e.target !== this.canvas)) return;
      if (this.pointerLocked) {
        const { x, y } = this.virtualCursor;
        const ui = document.elementFromPoint(x, y);
        if (ui?.closest('#sidebar')) {
          const grid = document.getElementById('build-grid-container');
          if (grid) grid.scrollTop += e.deltaY;
          return;
        }
      }
      e.preventDefault();
      if (this.lockEnabled || this.pointerInside || this.pointerLocked) {
        // Keep the inspected squad under the cursor, even in pointer lock.
        const pointer = this.getPointerClient(e);
        this.zoomAtClient(Math.exp(e.deltaY * .00125), pointer);
      }
    }, { passive: false });

    window.addEventListener('scroll', () => {
      if (window.scrollTo) window.scrollTo(0, 0);
    });
  }

  isScrollKey(e) {
    const key = (e.key || '').toLowerCase();
    return key === 'arrowup' || key === 'arrowdown' || key === 'arrowleft' || key === 'arrowright'
      || key === ' ' || key === 'pageup' || key === 'pagedown' || key === 'home' || key === 'end';
  }

  seedVirtualCursor(x, y) {
    if (typeof x !== 'number' || typeof y !== 'number') return;
    this.setCursorPosition(x, y);
    this.syncCursorHud();
  }

  setCursorPosition(x, y) {
    const bounds = this.getLockBounds();
    this.virtualCursor.x = Math.max(bounds.left + 1, Math.min(bounds.right - 1, x));
    this.virtualCursor.y = Math.max(bounds.top + 1, Math.min(bounds.bottom - 1, y));
  }

  applyMouseMove(e) {
    if (this.touchInput) return;
    if (this.pointerLocked) {
      const mx = e.movementX || 0;
      const my = e.movementY || 0;
      // Reject recenter jumps during lock transitions only. A fast sweep can
      // legitimately cover more than 80 pixels in a single mousemove.
      if (this._lockWarmup > 0) {
        this._lockWarmup -= 1;
        if (Math.abs(mx) > 80 || Math.abs(my) > 80) return;
      }
      // Browser deltas already include platform pointer settings. Keep gain
      // independent of window size, WebGL resolution and event batching.
      this.setCursorPosition(
        this.virtualCursor.x + mx * this.cursorSensitivity,
        this.virtualCursor.y + my * this.cursorSensitivity
      );
      this.pointerInside = true;
    } else {
      this.virtualCursor.x = e.clientX;
      this.virtualCursor.y = e.clientY;
      const root = this.lockRoot;
      if (root && root.getBoundingClientRect) {
        const r = root.getBoundingClientRect();
        this.pointerInside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      } else {
        this.pointerInside = true;
      }
    }

    const rect = this.canvas.getBoundingClientRect();
    this.mousePos.x = this.virtualCursor.x - rect.left;
    this.mousePos.y = this.virtualCursor.y - rect.top;
    if (rect.width > 0 && rect.height > 0) {
      this.mouse.x = (this.mousePos.x / rect.width) * 2 - 1;
      this.mouse.y = -(this.mousePos.y / rect.height) * 2 + 1;
    }

    if (this.isMiddleDragging) {
      this.panBetweenClients(this.lastMousePos, this.virtualCursor);
      this.lastMousePos = { x: this.virtualCursor.x, y: this.virtualCursor.y };
    }

    this.syncCursorHud();
  }

  loadMouseSetting(key, min, max) {
    try {
      const v = parseFloat(localStorage.getItem(key));
      if (v >= min && v <= max) return v;
    } catch (err) { /* no storage */ }
    return 1;
  }

  setMouseSpeeds(cursor, edge = this.edgeSensitivity) {
    this.cursorSensitivity = Math.max(0.4, Math.min(2.5, Math.round(cursor * 10) / 10));
    this.edgeSensitivity = Math.max(0, Math.min(2, Math.round(edge * 10) / 10));
    try {
      localStorage.setItem('vanguard-cursor-sens', String(this.cursorSensitivity));
      localStorage.setItem('vanguard-edge-sens', String(this.edgeSensitivity));
    } catch (err) { /* no storage */ }
  }

  getLockBounds() {
    const root = this.lockRoot;
    if (root && root.getBoundingClientRect) {
      const r = root.getBoundingClientRect();
      if (r.right > r.left && r.bottom > r.top) {
        return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
      }
    }
    return { left: 0, top: 0, right: window.innerWidth || 1280, bottom: window.innerHeight || 720 };
  }

  getPointerClient(e) {
    if (this.pointerLocked) return { x: this.virtualCursor.x, y: this.virtualCursor.y };
    if (e && typeof e.clientX === 'number') return { x: e.clientX, y: e.clientY };
    return { x: this.virtualCursor.x, y: this.virtualCursor.y };
  }

  onPointerLockChange() {
    const el = document.pointerLockElement || document.mozPointerLockElement;
    this.pointerLocked = !!(el && (el === this.lockRoot || el === this.canvas));
    if (this.pointerLocked) {
      this.pointerInside = true;
      this._lockWarmup = 3;
      this.lockBounds = this.getLockBounds();
    } else {
      this._lockWarmup = 0;
      this.lockBounds = null;
      this.isMiddleDragging = false;
      this.pointerInside = false;
    }
    const root = this.lockRoot || document.body;
    if (root && root.classList) {
      if (this.pointerLocked) root.classList.add('pointer-locked');
      else root.classList.remove('pointer-locked');
    }
    if (document.documentElement && document.documentElement.classList) {
      document.documentElement.classList.toggle('pointer-locked', this.pointerLocked);
    }
    this.syncCursorHud();
  }

  requestPlayLock() {
    if (!this.lockEnabled || this.touchInput || (window.gameContext && window.gameContext.paused)) return;
    if (document.querySelector('.modal-overlay:not(.hidden)')) return;
    const el = this.lockRoot || this.canvas;
    if (!el) return;
    const fn = el.requestPointerLock || el.mozRequestPointerLock || el.webkitRequestPointerLock;
    if (!fn) return;
    try {
      const ret = fn.call(el);
      if (ret && typeof ret.catch === 'function') ret.catch(() => {});
    } catch (err) {
      // Gesture required or API unavailable — hint stays visible
    }
  }

  exitPlayLock() {
    const fn = document.exitPointerLock || document.mozExitPointerLock || document.webkitExitPointerLock;
    if (fn) {
      try { fn.call(document); } catch (err) { /* ignore */ }
    }
    this.pointerLocked = false;
    this.syncCursorHud();
  }

  setPlayCapture(on) {
    this.lockEnabled = !!on;
    // Do not lock on Deploy — that click is on the lobby button, not the unit.
    // Lock after a battlefield click so select/move keep the real cursor position.
    if (!on) this.exitPlayLock();
    this.syncCursorHud();
  }

  setOrderCursor(kind) {
    this.orderCursor = kind || 'select';
    if (this.cursorEl) {
      this.cursorEl.className = this.pointerLocked ? `is-${this.orderCursor}` : `hidden is-${this.orderCursor}`;
      const cap = this.cursorEl.querySelector('.cursor-caption');
      if (cap) {
        const labels = {
          attack: 'ATTACK', harvest: 'HARVEST', return: 'RETURN', capture: 'CAPTURE', follow: 'ESCORT',
          rally: 'RALLY', move: 'MOVE', attackmove: 'A-MOVE', repair: 'REPAIR',
          sell: 'SELL', select: '', place: 'PLACE'
        };
        cap.textContent = labels[this.orderCursor] || '';
      }
    }
  }

  syncCursorHud() {
    if (this.cursorEl) {
      if (this.pointerLocked) {
        this.cursorEl.classList.remove('hidden');
        this.cursorEl.style.left = `${this.virtualCursor.x}px`;
        this.cursorEl.style.top = `${this.virtualCursor.y}px`;
        this.setOrderCursor(this.orderCursor);
      } else {
        this.cursorEl.classList.add('hidden');
      }
    }
    if (this.lockHintEl) {
      if (!this.lockEnabled || this.touchInput) {
        this.lockHintEl.classList.add('hidden');
      } else {
        this.lockHintEl.classList.remove('hidden');
        this.lockHintEl.textContent = this.pointerLocked
          ? 'Esc releases mouse · [ ] speed'
          : 'Click field to lock mouse';
      }
    }
  }

  getEdgePan() {
    if (this.touchInput || this.isMiddleDragging || !this.edgeSensitivity) return { x: 0, z: 0 };
    if (!this.pointerInside && !this.pointerLocked) return { x: 0, z: 0 };

    // Start gently inside the outer 16 CSS pixels. The locked cursor stops
    // one pixel short of the boundary, so that is already full speed.
    const bounds = this.getLockBounds();
    const { x, y } = this.virtualCursor;
    const strength = distance => Math.max(0, Math.min(1, (16 - distance) / 15));
    return {
      x: strength(bounds.right - x) - strength(x - bounds.left),
      z: strength(bounds.bottom - y) - strength(y - bounds.top)
    };
  }

  setupLighting() {
    // Cool sky fill balances the warm low sun in the shadowed faces.
    const ambient = new THREE.HemisphereLight(0xc6dcf0, 0xb9a48a, .65);
    this.scene.add(ambient);

    // Main Sun Directional Light with Shadows
    this.sunLight = new THREE.DirectionalLight(0xffecd5, 1.03);
    this.sunLight.position.set(80, 100, 60);
    this.sunLight.castShadow = true;
    
    // High-resolution shadow frustum covering RTS battlefield area
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 300;
    const d = 76;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = .036;
    
    this.scene.add(this.sunLight);

    // Tactical ground rim light
    const rimLight = new THREE.DirectionalLight(0x83aece, 0.23);
    rimLight.position.set(-60, 40, -60);
    this.scene.add(rimLight);
  }

  update(delta) {
    let moveX = 0;
    let moveZ = 0;

    // Keyboard Pan: WASD (S is unit-stop) or Arrow Keys
    if (this.keysDown['w'] || this.keysDown['arrowup']) moveZ -= 1;
    if (this.keysDown['arrowdown']) moveZ += 1;
    if (this.keysDown['a'] || this.keysDown['arrowleft']) moveX -= 1;
    if (this.keysDown['d'] || this.keysDown['arrowright']) moveX += 1;

    let panSpeed = this.keyPanSpeed;
    if (!moveX && !moveZ) {
      const edge = this.getEdgePan();
      moveX = edge.x;
      moveZ = edge.z;
      panSpeed = this.edgePanSpeed * this.edgeSensitivity;
    }

    if (moveX !== 0 || moveZ !== 0) {
      // Limit diagonal speed without boosting partial edge input to full speed.
      const len = Math.max(1, Math.hypot(moveX, moveZ));
      const speed = panSpeed * this.zoomLevel * delta;
      this.targetPos.x += (moveX / len) * speed;
      this.targetPos.z += (moveZ / len) * speed;
      this.clampTargetPos();
    }

    this.updateCameraPosition();
  }

  updateCameraPosition() {
    const currentOffset = this.camOffset.clone().multiplyScalar(this.zoomLevel);
    this.camera.position.copy(this.targetPos).add(currentOffset);
    this.camera.lookAt(this.targetPos.x, 0, this.targetPos.z);
    this.camera.updateMatrixWorld();
    
    // Keep sun shadow camera centered on the active viewport
    if (this.sunLight) {
      // Reserve the full shadow map for nearby detail when zoomed in.
      const shadow = this.sunLight.shadow;
      const extent = Math.ceil(76 * Math.min(1,this.zoomLevel) / 4) * 4;
      if (extent !== shadow.camera.right) {
        Object.assign(shadow.camera,{left:-extent,right:extent,top:extent,bottom:-extent});
        shadow.camera.updateProjectionMatrix();
        shadow.bias = -.0005 * extent / 76;
      }
      this.sunLight.position.set(this.targetPos.x + 80, 100, this.targetPos.z + 60);
      this.sunLight.target.position.set(this.targetPos.x, 0, this.targetPos.z);
      this.sunLight.target.updateMatrixWorld();
    }
  }

  clampTargetPos() {
    this.targetPos.x = Math.max(this.mapBounds.minX, Math.min(this.mapBounds.maxX, this.targetPos.x));
    this.targetPos.z = Math.max(this.mapBounds.minZ, Math.min(this.mapBounds.maxZ, this.targetPos.z));
  }

  panTo(worldX, worldZ) {
    this.targetPos.x = worldX;
    this.targetPos.z = worldZ;
    this.clampTargetPos();
    this.updateCameraPosition();
  }

  setTouchInput(enabled) {
    if (this.touchInput === enabled) return;
    this.touchInput = enabled;
    if (window.gameContext && window.gameContext.inputManager) window.gameContext.inputManager.cancelTouchGesture();
    if (enabled) {
      this.exitPlayLock();
      this.pointerInside = false;
      this.keysDown = {};
      if (!this.mobileGraphics) {
        this.mobileGraphics = true;
        this.renderer.setPixelRatio(1);
        this.renderer.shadowMap.enabled = false;
        this.onResize();
      }
    }
    this.syncCursorHud();
    if (window.gameContext && window.gameContext.updateOrientation) window.gameContext.updateOrientation();
  }

  panBetweenClients(from, to) {
    const a = this.getGroundIntersection(from.x, from.y);
    const b = this.getGroundIntersection(to.x, to.y);
    if (a && b) this.panTo(this.targetPos.x + a.x - b.x, this.targetPos.z + a.z - b.z);
  }

  zoomAtClient(scale, center) {
    const before = this.getGroundIntersection(center.x, center.y);
    this.zoomLevel = Math.max(this.minZoom, Math.min(this.maxZoom, this.zoomLevel * scale));
    this.updateCameraPosition();
    const after = this.getGroundIntersection(center.x, center.y);
    if (before && after) this.panTo(this.targetPos.x + before.x - after.x, this.targetPos.z + before.z - after.z);
  }

  // Convert screen coordinates to world ground position (Y=0)
  getGroundIntersection(screenX, screenY) {
    const rect = this.canvas.getBoundingClientRect();
    const x = ((screenX - rect.left) / rect.width) * 2 - 1;
    const y = -((screenY - rect.top) / rect.height) * 2 + 1;
    
    this.raycaster.setFromCamera({ x, y }, this.camera);
    const target = new THREE.Vector3();
    const hit = this.raycaster.ray.intersectPlane(this.groundPlane, target);
    return hit ? target : null;
  }

  // Convert 3D world position to 2D screen coordinate
  worldToScreen(worldPos) {
    const p = worldPos.clone().project(this.camera);
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((p.x + 1) / 2) * rect.width + rect.left,
      y: ((-p.y + 1) / 2) * rect.height + rect.top,
      visible: p.z < 1
    };
  }

  getGroundViewBounds() {
    const rect = this.canvas.getBoundingClientRect();
    const pts = [
      this.getGroundIntersection(rect.left + 8, rect.top + 8),
      this.getGroundIntersection(rect.right - 8, rect.top + 8),
      this.getGroundIntersection(rect.right - 8, rect.bottom - 8),
      this.getGroundIntersection(rect.left + 8, rect.bottom - 8)
    ].filter(Boolean);
    if (pts.length < 2) {
      const z = 22 * this.zoomLevel;
      return {
        minX: this.targetPos.x - z * 1.2,
        maxX: this.targetPos.x + z * 1.2,
        minZ: this.targetPos.z - z * 0.9,
        maxZ: this.targetPos.z + z * 0.9
      };
    }
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    pts.forEach((p) => {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    });
    return { minX, maxX, minZ, maxZ };
  }

  getViewportSize() {
    const parent = this.canvas && this.canvas.parentElement;
    let width = this.canvas ? this.canvas.clientWidth : 0;
    let height = this.canvas ? this.canvas.clientHeight : 0;
    if (!width && parent) width = parent.clientWidth;
    if (!height && parent) height = parent.clientHeight;
    if (!width && typeof window !== 'undefined') {
      width = Math.max(64, (window.innerWidth || 1024) - 280);
    }
    if (!height && typeof window !== 'undefined') {
      height = Math.max(64, window.innerHeight || 720);
    }
    return {
      width: Math.max(64, width || 800),
      height: Math.max(64, height || 600)
    };
  }

  createFallbackRenderer() {
    const self = this;
    return {
      shadowMap: { enabled: false, type: 0 },
      setSize(w, h) {
        if (self.canvas) {
          self.canvas.width = w;
          self.canvas.height = h;
        }
      },
      setPixelRatio() {},
      render() {},
      getContext() {
        return {
          drawingBufferWidth: self.canvas ? self.canvas.width : 0,
          drawingBufferHeight: self.canvas ? self.canvas.height : 0
        };
      }
    };
  }

  onResize() {
    if (!this.canvas || !this.camera || !this.renderer) return;
    // Keep the cursor in the same relative place when leaving fullscreen.
    // Clamping the old coordinates to a smaller window would trigger edge pan.
    if (this.pointerLocked && this.lockBounds) {
      const old = this.lockBounds;
      const next = this.getLockBounds();
      const u = (this.virtualCursor.x - old.left) / (old.right - old.left);
      const v = (this.virtualCursor.y - old.top) / (old.bottom - old.top);
      this.lockBounds = next;
      this.seedVirtualCursor(next.left + u * (next.right - next.left), next.top + v * (next.bottom - next.top));
      this.lastMousePos = { ...this.virtualCursor };
      this._lockWarmup = 3;
    }
    const { width, height } = this.getViewportSize();
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  render() {
    if (this.canvas && this.canvas.clientWidth > 64) {
      const gl = this.renderer.getContext && this.renderer.getContext();
      if (gl && gl.drawingBufferWidth <= 300 && this.canvas.clientWidth > 300) {
        this.onResize();
      }
    }
    this.renderer.render(this.scene, this.camera);
  }
}
