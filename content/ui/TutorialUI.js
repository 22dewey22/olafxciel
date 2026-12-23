/**
 * Visite guidée : la page est assombrie sauf la zone dont parle l'étape, et
 * le projecteur glisse d'une zone à la suivante. Lancée à la première
 * utilisation, puis à la demande (bouton « Voir le tuto » du panneau).
 */
class TutorialUI {
  constructor() {
    this.KEY_SEEN = 'icn_tuto_seen';
    this.active = false;
    this.index = 0;
    this.steps = [];
    this._restore = null;
    this._timer = null;
    this._onKey = (e) => {
      if (!this.active) return;
      if (e.key === 'Escape') this.stop();
      else if (e.key === 'ArrowRight' || e.key === 'Enter') this.next();
      else if (e.key === 'ArrowLeft') this.prev();
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
  }

  // ── Étapes ──────────────────────────────────────────────────────────────

  _buildSteps() {
    const panel = window.ICN_PANEL_UI.panel;
    const q = (s) => panel.querySelector(s);
    const settings = window.ICN_PANEL_UI.settingsPanel;
    const union = (els) => {
      const rs = els.filter(Boolean).map(e => e.getBoundingClientRect()).filter(r => r.width && r.height);
      if (!rs.length) return null;
      const left = Math.min(...rs.map(r => r.left)), top = Math.min(...rs.map(r => r.top));
      const right = Math.max(...rs.map(r => r.right)), bottom = Math.max(...rs.map(r => r.bottom));
      return { left, top, right, bottom };
    };
    const openDetails = (sel) => () => {
      const d = q(sel);
      if (!d || d.open) return null;
      d.open = true;
      return () => { d.open = false; };
    };

    return [
      {
        title: 'Bienvenue dans OLAF × CIEL',
        html: 'Cette extension compare le cahier CIEL avec OLAF, directement dans la grille : congés et stages posés d’un côté et pas de l’autre sautent aux yeux.<br><br>Petit tour en une minute. Flèches ← → pour naviguer, Échap pour quitter.'
      },
      {
        title: 'Le panneau',
        target: () => panel,
        html: 'Tout se pilote d’ici. Déplacez le panneau en le tirant par son bandeau bleu, réduisez-le avec <b>–</b>, ouvrez les paramètres avec <b>⚙</b>.'
      },
      {
        title: 'Se connecter à OLAF',
        target: () => q('#icn-olaf-load')?.closest('section'),
        html: 'Le plus simple : <b>Ouvrir OLAF</b>, vous y connecter dans l’onglet, puis revenir ici. La pastille passe au vert et <b>Charger OLAF</b> récupère la période affichée.<br><br>Ensuite, OLAF se recharge tout seul quand vous changez de période.'
      },
      {
        title: 'Les contours dans le cahier',
        target: () => window.ICN_DOM.getCielTable(),
        html: 'Chaque congé ou stage du cahier reçoit un contour et une pastille : <b style="color:#15803d">vert</b> validé dans OLAF, <b style="color:#d97706">orange</b> en attente, <b style="color:#ef4444">rouge</b> absent d’OLAF, <b style="color:#a855f7">violet</b> type inversé, <b style="color:#0ea5e9">bleu clair</b> dans OLAF mais rien dans CIEL.'
      },
      {
        title: 'Activer / couper, et la légende',
        target: () => q('.icn-legend'),
        before: openDetails('.icn-legend'),
        html: 'La légende complète des couleurs est toujours disponible ici. L’interrupteur <b>Contours CIEL ↔ OLAF</b>, en haut du panneau, retire tous les marquages d’un clic.'
      },
      {
        title: 'Apprendre vos cases',
        target: () => settings,
        before: () => {
          if (settings.classList.contains('open')) return null;
          settings.classList.add('open');
          return () => settings.classList.remove('open');
        },
        html: '<b>À faire une fois.</b> L’extension ne sait pas d’avance quelles cases de votre cahier sont des congés ou des stages. Dans <b>⚙ Paramètres</b>, choisissez <b>Congé</b> (ou <b>Stage</b>), puis cliquez dans le cahier sur une case de ce type : toutes les cases de la même couleur sont reconnues. Revenez sur <b>Normal</b> pour finir.<br><br>C’est aussi ici que se règlent les jours travaillés du cycle.'
      },
      {
        title: 'Les noms : correspondance CIEL ↔ OLAF',
        target: () => {
          const rows = window.ICN_DOM.getAgentRows();
          const cells = rows.map(tr => tr.querySelector('td.eff')).filter(Boolean);
          return union([cells[0], cells[cells.length - 1]]);
        },
        html: 'Les agents sont rapprochés d’après leur nom. Une fois OLAF chargé, un <span class="icn-link-mark icn-link-mark--unmatched icn-link-mark--inline">?</span> orange à droite d’un nom signale une ligne sans agent OLAF : rien n’y est comparé.<br><br>Cliquez sur ce repère (ou sur le <b>⇄</b> qui apparaît au survol des autres lignes) pour choisir l’agent OLAF à la main, ou déclarer la ligne « pas dans OLAF ».'
      },
      {
        title: 'Poser un congé sans quitter CIEL',
        target: () => q('#icn-cg-open-btn')?.closest('section'),
        html: '<b>+ Nouveau congé</b> ouvre un formulaire : type, dates, et la demande part dans OLAF. Les conflits éventuels vous sont montrés avant validation.'
      },
      {
        title: 'C’est tout !',
        target: () => q('#icn-tuto-btn'),
        html: 'Vous pouvez revoir cette visite à tout moment avec ce bouton. Bon cahier !'
      }
    ];
  }

  // ── Cycle de vie ────────────────────────────────────────────────────────

  async startIfFirstUse() {
    const r = await window.ICN_STORAGE.get(this.KEY_SEEN);
    if (!r[this.KEY_SEEN]) this.start();
  }

  start() {
    if (this.active || !window.ICN_PANEL_UI.panel) return;
    window.ICN_STORAGE.set({ [this.KEY_SEEN]: true });
    if (window.ICN_LINKS_UI) window.ICN_LINKS_UI.closePopover();
    const panel = window.ICN_PANEL_UI.panel;
    this._wasMinimized = panel.classList.contains('minimized');
    panel.classList.remove('minimized');

    this.steps = this._buildSteps();
    const mk = (cls) => {
      const el = document.createElement('div');
      el.className = cls;
      el.setAttribute('data-icn-ignore', '1');
      document.body.appendChild(el);
      return el;
    };
    this.block = mk('icn-tuto-block');
    this.spot = mk('icn-tuto-spot');
    this.card = mk('icn-tuto-card');
    this.card.setAttribute('role', 'dialog');
    // Tout clic hors de la carte est absorbé : la visite ne déclenche rien dans la page
    this.block.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); });

    this.active = true;
    document.addEventListener('keydown', this._onKey, true);
    this._timer = setInterval(() => this._place(), 250);
    this._onResize = () => this._place();
    window.addEventListener('resize', this._onResize);
    this.show(0);
  }

  stop() {
    if (!this.active) return;
    this.active = false;
    if (this._restore) { this._restore(); this._restore = null; }
    clearInterval(this._timer);
    window.removeEventListener('resize', this._onResize);
    document.removeEventListener('keydown', this._onKey, true);
    [this.block, this.spot, this.card].forEach(el => el && el.remove());
    this.block = this.spot = this.card = null;
    if (this._wasMinimized) window.ICN_PANEL_UI.panel.classList.add('minimized');
  }

  next() { this.index < this.steps.length - 1 ? this.show(this.index + 1) : this.stop(); }
  prev() { if (this.index > 0) this.show(this.index - 1); }

  show(i) {
    if (this._restore) { this._restore(); this._restore = null; }
    this.index = i;
    const step = this.steps[i];
    if (step.before) this._restore = step.before() || null;

    const last = i === this.steps.length - 1;
    this.card.innerHTML = `
      <div class="icn-tuto-head"><span class="icn-tuto-title"></span><span class="icn-tuto-count">${i + 1} / ${this.steps.length}</span></div>
      <div class="icn-tuto-text">${step.html}</div>
      <div class="icn-tuto-actions">
        <button type="button" class="icn-tuto-skip">${last ? '' : 'Passer'}</button>
        <button type="button" class="icn-tuto-btn icn-tuto-prev" ${i === 0 ? 'disabled' : ''}>Précédent</button>
        <button type="button" class="icn-tuto-btn icn-tuto-next">${last ? 'Terminer' : 'Suivant'}</button>
      </div>`;
    this.card.querySelector('.icn-tuto-title').textContent = step.title;
    this.card.querySelector('.icn-tuto-skip').addEventListener('click', () => this.stop());
    this.card.querySelector('.icn-tuto-prev').addEventListener('click', () => this.prev());
    this.card.querySelector('.icn-tuto-next').addEventListener('click', () => this.next());

    // Amener la zone à l'écran si elle est hors champ (un élément, pas un rectangle calculé)
    const t = step.target ? step.target() : null;
    if (t && t.scrollIntoView && t !== window.ICN_DOM.getCielTable()) {
      const panel = window.ICN_PANEL_UI.panel;
      const r = t.getBoundingClientRect();
      if (t !== panel && panel.contains(t)) t.scrollIntoView({ block: 'nearest' }); // le corps du panneau défile
      else if (r.bottom < 0 || r.top > window.innerHeight) t.scrollIntoView({ block: 'center' });
    }
    this._place();
    this.card.querySelector('.icn-tuto-next').focus();
  }

  // ── Placement ───────────────────────────────────────────────────────────

  _rect(step) {
    let t = null;
    try { t = step.target ? step.target() : null; } catch (e) { t = null; }
    if (!t) return null;
    const r = t.getBoundingClientRect ? t.getBoundingClientRect() : t;
    const pad = 6, vw = window.innerWidth, vh = window.innerHeight;
    const left = Math.max(4, r.left - pad), top = Math.max(4, r.top - pad);
    const right = Math.min(vw - 4, r.right + pad), bottom = Math.min(vh - 4, r.bottom + pad);
    if (right - left < 8 || bottom - top < 8) return null;
    return { left, top, right, bottom, width: right - left, height: bottom - top };
  }

  _place() {
    if (!this.active) return;
    const vw = window.innerWidth, vh = window.innerHeight;
    const r = this._rect(this.steps[this.index]);
    const s = this.spot.style;
    if (r) {
      s.left = r.left + 'px'; s.top = r.top + 'px'; s.width = r.width + 'px'; s.height = r.height + 'px';
    } else {
      // Pas de zone : tout est assombri, le projecteur se replie au centre
      s.left = vw / 2 + 'px'; s.top = vh / 2 + 'px'; s.width = '0px'; s.height = '0px';
    }
    this.spot.classList.toggle('icn-tuto-spot--none', !r);

    const cw = this.card.offsetWidth, ch = this.card.offsetHeight, gap = 14;
    let x = (vw - cw) / 2, y = (vh - ch) / 2;
    if (r) {
      const clampX = (v) => Math.max(8, Math.min(v, vw - cw - 8));
      const clampY = (v) => Math.max(8, Math.min(v, vh - ch - 8));
      if (r.left - gap - cw >= 8) { x = r.left - gap - cw; y = clampY(r.top); }
      else if (r.right + gap + cw <= vw - 8) { x = r.right + gap; y = clampY(r.top); }
      else if (r.bottom + gap + ch <= vh - 8) { x = clampX(r.left); y = r.bottom + gap; }
      else if (r.top - gap - ch >= 8) { x = clampX(r.left); y = r.top - gap - ch; }
      else { x = clampX(r.left + 16); y = clampY(r.bottom - ch - 16); } // zone plein écran : carte dedans
    }
    this.card.style.left = Math.round(x) + 'px';
    this.card.style.top = Math.round(y) + 'px';
  }
}

window.ICN_TUTO = new TutorialUI();
