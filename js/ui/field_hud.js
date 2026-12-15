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
    this.seed = document.getElementById('map-code');
    this.seed?.addEventListener('input', () => {
      this.seed.value = this.seed.value.replace(/\D/g, '').slice(0,4);
      this.ctx.mapSeed = Number(this.seed.value);
    });
    this.seed?.addEventListener('blur', () => this.refreshLobby());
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

  update() {
    if (!this.strip || !this.controls) return;
    const { missionManager, renderer, paused } = this.ctx;
    const field = missionManager.field;
    const rect = renderer.canvas.getBoundingClientRect();
    const write = (el, value) => { if (el.textContent !== value) el.textContent = value; };
    const shape = this.ctx.entityManager.formation;
    this.formations.forEach(btn => write(btn, 'Formation • ' + shape[0].toUpperCase() + shape.slice(1)));
    write(this.timer, this.formatTime(field.time));
    write(this.points, Math.floor(field.points) + '/' + field.capacity);
    this.meter.style.width = Math.floor(field.points * 100 / field.capacity) + '%';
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
        label.style.left = (p.x - rect.left) + 'px';
        label.style.top = (p.y - rect.top) + 'px';
      }
    }
    const site = field.sites[this.focus];
    write(this.hint, paused ? 'Paused' : this.selectedSquad() ?
      'Send squad to ' + site.letter + '  /  ' + site.perk + '  →' :
      (renderer.touchInput || window.innerWidth <= 900 ? 'Select army' : '[Q] Select army') + '  /  Hold rings to capture');
    this.support.forEach(btn => {
      const scan = btn.dataset.support === 'scan';
      const active = scan ? field.scan : field.drop;
      const cost = scan ? 30 : 75;
      btn.disabled = paused || !!active || field.points < cost || (!scan && !field.landingZone());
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
