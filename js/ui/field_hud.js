// Deployment, outpost status and mission records. The simulation owns all
// costs, timers and bonuses. These controls also work with the virtual cursor.
class FieldHUD {
  constructor(ctx) {
    this.ctx = ctx;
    this.ctx.mapSeed = 0;
    this.strip = document.getElementById('outpost-strip');
    this.points = document.getElementById('command-points');
    this.meter = document.getElementById('charge-level');
    this.hint = document.getElementById('field-hint');
    this.timer = document.getElementById('mission-time');
    this.overlay = document.getElementById('order-overlay');
    this.toggle = document.getElementById('btn-field');
    this.support = document.querySelectorAll('[data-support]');
    this.formations = document.querySelectorAll('[data-formation]');
    this.formations.forEach(btn => btn.addEventListener('click', () => {
      this.cycleFormation();
      btn.blur();
    }));
    this.support.forEach(btn => btn.addEventListener('click', () => {
      if (ctx.missionManager.field.useSupport(btn.dataset.support)) ctx.hud.closeTouchPanels();
      btn.blur();
    }));
    this.toggle?.addEventListener('click', () => ctx.hud.toggleTouchPanel('field'));
    this.hint?.addEventListener('click', () => {
      this.hint.blur();
      if (ctx.paused) return;
      if (!this.selectedSquad()) ctx.inputManager.quickSelect('all');
      else this.sendToSite(this.focus);
    });
  }

  formatTime(seconds) {
    return [Math.floor(seconds / 60), Math.floor(seconds % 60)].map(n => String(n).padStart(2,'0')).join(':');
  }

  cycleFormation() {
    if (this.ctx.paused || !this.ctx.missionActive) return;
    const em = this.ctx.entityManager;
    em.formation = { box: 'line', line: 'column', column: 'box' }[em.formation];
    this.ctx.hud.showCommandFeedback('Next order • ' + em.formation);
    this.ctx.soundFX?.playClick();
  }

  best(index, difficulty, time) {
    try {
      const key = 'vanguard.best.' + index + '.' + difficulty;
      const previous = Number(window.localStorage.getItem(key)) || Infinity;
      if (time > 0 && time < previous) {
        window.localStorage.setItem(key, String(time));
        return time;
      }
      return previous;
    } catch (_) {
      return Infinity; // Private storage can be unavailable.
    }
  }

  initLobby(lobby) {
    this.lobby = lobby;
    this.recon = document.getElementById('recon');
    this.reconButton = document.getElementById('btn-recon');
    const toggle = open => {
      this.recon.hidden = !open;
      this.reconButton.setAttribute('aria-expanded', String(open));
      this.refreshLobby();
    };
    this.reconButton?.addEventListener('click', () => toggle(this.recon.hidden));
    document.getElementById('close-recon')?.addEventListener('click', () => toggle(false));
    this.recon?.addEventListener('click', event => {
      const order = event.target.closest('[data-opening]');
      if (!order) return;
      this.opening = order.dataset.opening === 'base' ? null : Number(order.dataset.opening);
      this.ctx.soundFX?.playClick();
      this.refreshLobby();
    });
    this.seed = document.getElementById('map-code');
    this.seed?.addEventListener('input', () => {
      this.seed.value = this.seed.value.replace(/\D/g, '').slice(0,4);
      this.ctx.mapSeed = Number(this.seed.value);
      this.refreshPlan();
    });
    this.seed?.addEventListener('blur', () => {
      this.seed.value = String(this.ctx.mapSeed).padStart(4,'0');
    });
    for (const selector of ['.team-card', '.mission-card', '.diff-btn']) {
      const buttons = lobby.querySelectorAll(selector);
      buttons.forEach(btn => {
        btn.setAttribute('aria-pressed', String(btn.classList.contains('selected')));
        btn.addEventListener('click', () => {
          buttons.forEach(other => {
            other.classList.toggle('selected', other === btn);
            other.setAttribute('aria-pressed', String(other === btn));
          });
          if (btn.dataset.team) this.ctx.playerTeam = btn.dataset.team;
          this.ctx.soundFX?.playClick();
          this.refreshLobby();
        });
      });
    }
    document.getElementById('shuffle-map')?.addEventListener('click', () => {
      this.ctx.mapSeed = (this.ctx.mapSeed + 1 + Math.floor(Math.random()*9998)) % 9999;
      this.refreshLobby();
      this.ctx.soundFX?.playClick();
    });
    this.refreshLobby();
  }

  refreshLobby() {
    const index = Number(this.lobby.querySelector('.mission-card.selected')?.dataset.mission || 0);
    const diff = this.lobby.querySelector('.diff-btn.selected')?.dataset.diff || 'easy';
    const m = MISSIONS[index];
    const record = this.best(index, diff);
    this.lobby.dataset.theater = m.biome;
    const set = (id, value) => {
      const el = document.getElementById(id);
      if (el) el.textContent = value;
    };
    set('mission-number', 'Mission 0' + m.id + '   /   ' + (m.biome === 'snow' ? 'Arctic' : m.biome));
    set('starting-funds', '$' + m.startingCredits.toLocaleString('en-US') + ' funds');
    set('mission-name', m.name);
    set('mission-brief', m.briefing);
    if (this.seed) this.seed.value = String(this.ctx.mapSeed).padStart(4,'0');
    set('personal-best', Number.isFinite(record) ? 'Best ' + this.formatTime(record) : '');
    this.refreshPlan();
  }

  refreshPlan() {
    if (!this.recon) return;
    const m = MISSIONS[Number(this.lobby.querySelector('.mission-card.selected').dataset.mission)];
    const layout = m.id + '/' + this.ctx.mapSeed;
    if (this.layout !== layout) this.opening = null;
    this.layout = layout;
    const sites = FieldOperations.layout(m, this.ctx.mapSeed);
    const target = sites[this.opening];
    this.reconButton.querySelector('span').textContent = target ? 'Opening · ' + target.letter : 'Plan opening';
    this.reconButton.classList.toggle('planned', !!target);
    if (this.recon.hidden) return;
    // A schematic of known objectives. Never reveal enemy positions or paths
    // through the shroud. Movement uses the real pathfinder after deployment.
    const hq = this.ctx.terrain.worldToGrid(m.playerStart.x, m.playerStart.z);
    const startX = (hq.gx + 2) * this.ctx.terrain.tileSize;
    const startZ = (hq.gz + 2) * this.ctx.terrain.tileSize;
    const route = target ? `<path class="approach" d="M${startX} ${startZ} L${target.x} ${target.z}"/>` : '';
    const ore = m.oreFields.map(o => `<circle cx="${o.x}" cy="${o.z}" r="${o.radius}" />`).join('');
    const map = document.getElementById('recon-map');
    map.innerHTML = `<svg aria-hidden="true" viewBox="0 0 200 200">${ore}${route}
      <path class="base-pin" d="M${startX} ${startZ - 7}l7 4v8h-14v-8z"/></svg>` +
      sites.map((s,i) => `<button data-opening="${i}" aria-label="Send to ${s.name}" aria-pressed="${target === s}"
        style="left:${s.x / 2}%;top:${s.z / 2}%">${s.letter}</button>`).join('');
    document.getElementById('recon-orders').innerHTML =
      `<button data-opening="base" aria-pressed="${!target}">Hold at HQ</button>` +
      sites.map((s,i) => `<button data-opening="${i}" aria-pressed="${s === target}">
        <strong>${s.letter}</strong> ${s.name}<small>${s.perk}</small></button>`).join('');
    const squad = {};
    for (const unit of m.starterUnits) squad[unit.type] = (squad[unit.type] || 0) + 1;
    const units = Object.entries(squad).map(([type,n]) => n + '× ' + UNIT_SPECS[type].name);
    document.getElementById('recon-squad').textContent =
      (target ? 'On deploy, send to ' + target.name : 'Starting squad') + '  ·  ' + units.join('  /  ');
  }

  executeOpening() {
    if (this.recon) {
      this.recon.hidden = true;
      this.reconButton.setAttribute('aria-expanded', 'false');
    }
    if (this.opening == null || this.ctx.paused) return;
    this.ctx.inputManager.quickSelect('all');
    this.sendToSite(this.opening);
    this.opening = null;
  }

  reset(mission) {
    if (!this.strip) return;
    const field = this.ctx.missionManager.field;
    this.focus = 0;
    document.getElementById('operation-label').textContent = '0' + mission.id + ' / ' + mission.name;
    document.getElementById('radio-feed').textContent = '';
    const labels = document.getElementById('site-labels');
    this.strip.textContent = '';
    labels.textContent = '';
    this.controls = field.sites.map((site, i) => {
      const button = document.createElement('button');
      button.dataset.site = i;
      button.innerHTML = '<b>' + site.letter + '</b><strong>' + site.name + '</strong><small></small><i></i>';
      button.title = 'View ' + site.name + ' • right-click to send squad • hold the ring with ground units';
      button.addEventListener('click', () => {
        this.focus = i;
        this.ctx.renderer.panTo(site.x,site.z);
        this.ctx.soundFX?.playClick();
        button.blur();
      });
      this.strip.appendChild(button);
      const label = document.createElement('span');
      labels.appendChild(label);
      return { button, label, detail: button.querySelector('small'), progress: button.querySelector('i'),
        anchor: new THREE.Vector3(site.x, .45, site.z - 9) };
    });
  }

  selectedSquad() {
    const selected = this.ctx.entityManager.selectedUnits;
    return selected.length && selected.every(u => u.faction === 'player');
  }

  sendToSite(index) {
    const { missionManager, paused, missionActive, inputManager, hud } = this.ctx;
    if (!missionActive || paused || !this.selectedSquad() || inputManager.placementBuildingType) return;
    const site = missionManager.field.sites[index];
    this.focus = index;
    inputManager.issueOrderAt(site, { forceAttackMove: true });
    inputManager.setCommandMode('normal');
    hud.closeTouchPanels();
    hud.postRadioMessage('Squad en route • ' + site.name);
  }

  // Project only friendly move orders and defense coverage. Use the actual
  // waypoints, never a target's position or the path of a pursuing unit.
  drawOrders(rect) {
    if (!this.overlay) return;
    const { entityManager: em, inputManager: input, renderer } = this.ctx;
    const placing = input.placementBuildingType;
    const building = em.selectedBuilding;
    const radius = placing ? BUILDING_SPECS[placing].attackRange :
      building?.faction === 'player' ? building.attackRange : 0;
    const center = placing ? input.ghostMesh?.visible && input.ghostMesh.position : building?.position;
    const routes = placing ? [] : em.selectedUnits.filter(u => u.faction === 'player' && u.waypoints.length &&
      !u.targetEntity && (u.order === 'move' || u.order === 'attackMove'));
    this.overlay.hidden = !(radius && center) && !routes.length;
    if (this.overlay.hidden) return;
    const c = this.overlay.getContext('2d');
    const width = Math.round(rect.width), height = Math.round(rect.height);
    if (this.overlay.width !== width || this.overlay.height !== height) {
      this.overlay.width = width;
      this.overlay.height = height;
    }
    c.clearRect(0, 0, width, height);
    const point = new THREE.Vector3();
    const project = (x, z) => {
      point.set(x, .24, z).project(renderer.camera);
      if (point.z > 1) return false;
      point.x = (point.x + 1) * width / 2;
      point.y = (1 - point.y) * height / 2;
      return true;
    };
    const stroke = color => {
      c.lineWidth = 3.2;
      c.strokeStyle = '#00151d99';
      c.stroke();
      c.lineWidth = 1.55;
      c.strokeStyle = color;
      c.stroke();
    };
    if (radius && center) {
      c.setLineDash([9, 5]);
      c.lineDashOffset = 0;
      c.beginPath();
      let connect = false;
      for (let n = 0; n <= 128; n++) {
        const a = n * Math.PI / 64;
        if (!project(center.x + Math.cos(a)*radius, center.z + Math.sin(a)*radius)) {
          connect = false;
          continue;
        }
        if (connect) c.lineTo(point.x, point.y);
        else c.moveTo(point.x, point.y);
        connect = true;
      }
      stroke(placing && !input.canPlaceCurrentGhost ? '#ff805e' : '#9eecff');
    }
    // Limit clutter for large control groups, retaining every destination.
    const step = Math.ceil(routes.length / 6);
    const time = em.field.time;
    routes.forEach((u,i) => {
      const color = u.order === 'attackMove' ? '#ffba76' : '#88ffdc';
      if (i % step === 0 && project(u.position.x, u.position.z)) {
        c.beginPath();
        c.moveTo(point.x, point.y);
        for (const p of u.waypoints) {
          if (!project(p.x,p.z)) break;
          c.lineTo(point.x, point.y);
        }
        c.setLineDash([6,7]);
        c.lineDashOffset = -(time * 21) % 13;
        stroke(color);
      }
      const end = u.waypoints[u.waypoints.length - 1];
      if (!project(end.x, end.z)) return;
      c.beginPath();
      c.arc(point.x, point.y, 4.5, 0, 2*Math.PI);
      c.setLineDash([]);
      stroke(color);
    });
  }

  update() {
    if (!this.strip || !this.controls) return;
    const { missionManager, renderer, paused } = this.ctx;
    const field = missionManager.field;
    const rect = renderer.canvas.getBoundingClientRect();
    this.drawOrders(rect);
    const write = (el, value) => { if (el.textContent !== value) el.textContent = value; };
    const shape = this.ctx.entityManager.formation;
    this.formations.forEach(btn => write(btn, 'Formation • ' + shape[0].toUpperCase() + shape.slice(1)));
    write(this.timer, this.formatTime(field.time));
    write(this.points, Math.floor(field.points) + '/' + field.capacity);
    this.meter.style.transform = 'scaleX(' + field.points / field.capacity + ')';
    this.points.parentNode.title = 'Command points • +' + (field.rate || .4).toFixed(1) + ' per second';
    for (const [i, site] of field.sites.entries()) {
      const { button, label, detail, progress, anchor } = this.controls[i];
      const owner = site.owner === 'player' ? 'Ours' : site.owner ? 'Enemy' : 'Neutral';
      const state = site.contested ? 'Contested' : site.capturing
        ? (site.capturing === 'player' ? 'Taking ' : 'Enemy ') + Math.floor(site.progress * 100) + '%'
        : owner;
      const color = '#' + field.color(site.owner).toString(16);
      button.style.color = label.style.color = color;
      button.classList.toggle('focused', this.focus === i);
      button.classList.toggle('contested', site.contested);
      write(detail, state === 'Neutral' ? site.perk : state);
      progress.style.width = (site.progress * 100) + '%';
      progress.style.backgroundColor = '#' + field.color(site.capturing).toString(16);
      const p = renderer.worldToScreen(anchor);
      label.hidden = field.drop?.zone === site || !p.visible || p.x < rect.left || p.x > rect.right || p.y < rect.top || p.y > rect.bottom;
      if (!label.hidden) {
        write(label, site.letter + '  ' + site.name + '  /  ' + state);
        label.style.left = Math.max(80, Math.min(rect.width - 80, p.x - rect.left)) + 'px';
        label.style.top = (p.y - rect.top) + 'px';
      }
    }
    const site = field.sites[this.focus];
    const placing = this.ctx.inputManager.placementBuildingType;
    this.hint.disabled = paused || !!placing;
    write(this.hint, paused ? 'Paused' : placing ? 'Placing ' + BUILDING_SPECS[placing].name : this.selectedSquad() ?
      'Send squad to ' + site.letter + '  ·  ' + site.name + '  →' :
      (renderer.touchInput || window.innerWidth <= 900 ? 'Select army' : 'Select army  [Q]') + '  →');
    this.support.forEach(btn => {
      const type = btn.dataset.support;
      const active = field[type];
      const cost = field.supportCost(type);
      btn.disabled = !field.canUseSupport(type);
      btn.classList.toggle('running', !!active);
      write(btn.querySelector('b'), active ? Math.ceil(active.remaining) + 's' : String(cost));
    });
  }

  report(won) {
    const report = document.getElementById(won ? 'victory-report' : 'defeat-report');
    if (!report) return;
    const { currentMissionIndex: index, field } = this.ctx.missionManager;
    const diff = this.ctx.skirmishAI.difficulty;
    const { time, stats } = field;
    const best = this.best(index, diff, won ? time : null);
    const rows = [
      ['Time', this.formatTime(time)], ['Outposts taken', stats.captures],
      ['Ore delivered', '$' + Math.floor(stats.ore).toLocaleString('en-US')],
      ['Support calls', stats.support], ['Enemy units destroyed', stats.destroyed], ['Units lost', stats.losses]
    ];
    report.innerHTML = '<h2>' + MISSIONS[index].name + ' / ' + diff + '</h2>' +
      rows.map(([label,value]) => '<div>' + label + '<strong>' + value + '</strong></div>').join('') +
      (Number.isFinite(best) ? '<p>Best time  ' + this.formatTime(best) + '</p>' : '');
  }
}
