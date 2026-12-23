/**
 * Correspondances lignes CIEL ↔ agents OLAF, directement dans le cahier.
 *
 * Une fois OLAF chargé, chaque ligne agent reçoit un repère dans sa case nom :
 *  - « ? » orange : aucun agent OLAF rapproché (rien ne sera comparé sur la ligne) ;
 *  - « ⇄ » bleu   : correspondance fixée à la main ;
 *  - « ∅ » gris   : ligne déclarée « pas dans OLAF » ;
 *  - « ⇄ » discret au survol : correspondance automatique.
 * Un clic sur le repère ouvre un sélecteur pour changer la correspondance.
 */
class AgentLinksUI {
  constructor() {
    this.marks = [];
    this.pop = null;
    this._onDocDown = (e) => { if (this.pop && !this.pop.contains(e.target) && !e.target.closest('.icn-link-mark')) this.closePopover(); };
    this._onKey = (e) => { if (e.key === 'Escape') this.closePopover(); };
  }

  static get STATES() {
    return {
      unmatched: { glyph: '?', title: 'Aucune correspondance OLAF : rien n’est comparé sur cette ligne. Cliquer pour associer.' },
      manual:    { glyph: '⇄', title: 'Correspondance OLAF fixée à la main : ' },
      none:      { glyph: '∅', title: 'Ligne déclarée « pas dans OLAF ». Cliquer pour modifier.' },
      auto:      { glyph: '⇄', title: 'Correspondance OLAF automatique : ' }
    };
  }

  clearAll() {
    this.closePopover();
    this.marks.forEach(m => {
      const td = m.parentNode;
      if (td) {
        td.classList.remove('icn-eff-unmatched');
        if (td.dataset.icnPos) { td.style.position = ''; delete td.dataset.icnPos; }
      }
      m.remove();
    });
    this.marks = [];
  }

  /** Nombre de lignes affichées sans correspondance OLAF. */
  countUnmatched() {
    const links = window.ICN_OLAF.lastLinks;
    if (!links) return 0;
    return window.ICN_DOM.getAgentRows()
      .filter(tr => (links[window.ICN_DOM.getAgentIdFromRow(tr)] || {}).state === 'unmatched').length;
  }

  apply() {
    this.clearAll();
    const links = window.ICN_OLAF.lastLinks;
    if (!links || !window.ICN_OUTLINE.hasOlafData()) return;

    for (const tr of window.ICN_DOM.getAgentRows()) {
      const cielId = window.ICN_DOM.getAgentIdFromRow(tr);
      const link = links[cielId];
      const td = tr.querySelector('td.eff');
      if (!link || !td) continue;

      const def = AgentLinksUI.STATES[link.state];
      const mark = document.createElement('span');
      mark.className = `icn-link-mark icn-link-mark--${link.state}`;
      mark.setAttribute('data-icn-ignore', '1');
      mark.setAttribute('role', 'button');
      mark.textContent = def.glyph;
      mark.title = def.title + (link.olafName ? `${link.olafName}. Cliquer pour modifier.` : '');
      mark.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.openPopover(cielId, mark);
      });
      mark.addEventListener('mousedown', (e) => e.stopPropagation());

      // La case nom est souvent « sticky » : on ne force relative que si elle est statique
      if (getComputedStyle(td).position === 'static') { td.style.position = 'relative'; td.dataset.icnPos = '1'; }
      if (link.state === 'unmatched') td.classList.add('icn-eff-unmatched');
      td.appendChild(mark);
      this.marks.push(mark);
    }
  }

  // ── Sélecteur ───────────────────────────────────────────────────────────

  closePopover() {
    if (!this.pop) return;
    this.pop.remove();
    this.pop = null;
    document.removeEventListener('mousedown', this._onDocDown, true);
    document.removeEventListener('keydown', this._onKey, true);
  }

  openPopover(cielId, anchor) {
    this.closePopover();
    const olaf = window.ICN_OLAF;
    const links = olaf.lastLinks || {};
    const link = links[cielId] || { state: 'unmatched' };
    const cache = window.ICN_AGENTS._cache || {};
    const cielLabel = (id) => (cache[id] ? cache[id].fullName : `CIEL n°${id}`);
    const mk = (tag, cls, text) => {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      if (text !== undefined) el.textContent = text;
      return el;
    };

    const pop = mk('div', 'icn-link-pop');
    pop.setAttribute('data-icn-ignore', '1');
    pop.appendChild(mk('div', 'icn-link-pop-title', cielLabel(cielId)));
    const stateText = {
      unmatched: 'Aucun agent OLAF rapproché : rien n’est comparé sur cette ligne.',
      auto: `Rapproché automatiquement de ${link.olafName} (OLAF).`,
      manual: `Associé à la main à ${link.olafName} (OLAF).`,
      none: 'Déclaré « pas dans OLAF ».'
    }[link.state];
    pop.appendChild(mk('div', 'icn-link-pop-state icn-link-pop-state--' + link.state, stateText));
    pop.appendChild(mk('label', 'icn-link-pop-label', 'Agent OLAF correspondant'));

    // Qui occupe déjà quel agent OLAF
    const takenBy = {};
    for (const [id, l] of Object.entries(links)) {
      if (l.olafId && id !== String(cielId)) takenBy[l.olafId] = cielLabel(id);
    }
    const all = Object.entries(olaf.lastOlafAgents || {}).sort((a, b) => a[1].localeCompare(b[1], 'fr'));
    const free = all.filter(([id]) => !takenBy[id]);
    const taken = all.filter(([id]) => takenBy[id]);

    const select = mk('select', 'icn-link-pop-select');
    select.appendChild(new Option('Automatique (d’après le nom)', 'auto'));
    const group = (label, items, suffix) => {
      if (!items.length) return;
      const g = document.createElement('optgroup');
      g.label = label;
      for (const [id, name] of items) g.appendChild(new Option(name + (suffix ? suffix(id) : ''), id));
      select.appendChild(g);
    };
    group('Agents OLAF libres', free);
    group('Déjà associés à une autre ligne', taken, (id) => ` (→ ${takenBy[id]})`);
    select.appendChild(new Option('Pas dans OLAF (ne plus signaler)', 'none'));
    select.value = link.state === 'manual' ? link.olafId : link.state === 'none' ? 'none' : 'auto';
    pop.appendChild(select);

    // Reprendre un agent OLAF déjà rapproché d'une autre ligne : le lien manuel
    // est prioritaire, l'autre ligne repasse en « sans correspondance ».
    const warn = mk('div', 'icn-link-pop-warn');
    const refreshWarn = () => {
      const who = takenBy[select.value];
      warn.textContent = who ? `${who} perdra cette correspondance.` : '';
      warn.style.display = who ? '' : 'none';
    };
    select.addEventListener('change', refreshWarn);
    refreshWarn();
    pop.appendChild(warn);

    const actions = mk('div', 'icn-link-pop-actions');
    const save = mk('button', 'icn-link-pop-btn icn-link-pop-btn--primary', 'Enregistrer');
    const cancel = mk('button', 'icn-link-pop-btn', 'Annuler');
    save.type = cancel.type = 'button';
    cancel.addEventListener('click', () => this.closePopover());
    save.addEventListener('click', async () => {
      save.disabled = true;
      await olaf.setLink(cielId, select.value);
      this.closePopover();
      const h = window.ICN_PANEL_HANDLERS_INSTANCE;
      if (h) await h._aliasesChanged();
    });
    actions.append(cancel, save);
    pop.appendChild(actions);

    document.body.appendChild(pop);
    const r = anchor.getBoundingClientRect();
    const pr = pop.getBoundingClientRect();
    let x = r.right + 8;
    let y = r.top - 8;
    if (x + pr.width > window.innerWidth - 8) x = Math.max(8, r.left - pr.width - 8);
    if (y + pr.height > window.innerHeight - 8) y = Math.max(8, window.innerHeight - pr.height - 8);
    pop.style.left = x + 'px';
    pop.style.top = y + 'px';
    this.pop = pop;
    document.addEventListener('mousedown', this._onDocDown, true);
    document.addEventListener('keydown', this._onKey, true);
    select.focus();
  }
}

window.ICN_LINKS_UI = new AgentLinksUI();
