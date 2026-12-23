/**
 * Client OLAF — planning mensuel équipe (afficherMois.php) + parsing.
 * Produit, pour chaque jour travaillé de la période, les agents en congé
 * (alpha) et en stage (beta) avec leur statut OLAF.
 */
class OlafClient {
  constructor() {
    this.EXCLUDED_IDS = [];
    this.KEY_ALIASES = 'icn_agent_aliases';
    this.KEY_CIEL_UNLINKED = 'icn_agent_ciel_unlinked';
    this.lastOlafAgents = {};  // { idOlaf: nom OLAF } du dernier chargement
    this.lastPending = [];     // agents OLAF sans correspondance CIEL
    this.lastLinks = null;     // { idCiel: { state, olafId?, olafName? } } — null tant qu'OLAF n'est pas chargé
    this._monthCache = new Map(); // "cible-année-mois" → HTML agenda (pour recalculer sans refaire les requêtes)
  }

  /**
   * Correspondances manuelles OLAF → CIEL (noms différents : mariage, etc.).
   * { idOlaf: idCiel } ; idCiel === null → agent OLAF ignoré. Aucun nom stocké.
   */
  async loadAliases() {
    const r = await window.ICN_STORAGE.get(this.KEY_ALIASES);
    const a = r[this.KEY_ALIASES];
    return a && typeof a === 'object' ? a : {};
  }

  /** Agents CIEL déclarés « pas dans OLAF » : [idCiel]. Exclus du rapprochement automatique. */
  async loadCielUnlinked() {
    const r = await window.ICN_STORAGE.get(this.KEY_CIEL_UNLINKED);
    const a = r[this.KEY_CIEL_UNLINKED];
    return Array.isArray(a) ? a.map(String) : [];
  }

  /** Côté OLAF : associe un agent OLAF à un agent CIEL (null → agent OLAF ignoré). */
  async setAlias(olafId, cielId) {
    if (cielId === null) {
      const a = await this.loadAliases();
      a[olafId] = null;
      await window.ICN_STORAGE.set({ [this.KEY_ALIASES]: a });
      return;
    }
    await this.setLink(cielId, olafId);
  }

  /**
   * Côté CIEL : fixe la correspondance d'une ligne du cahier.
   * @param {string} cielId
   * @param {string} target - id OLAF, 'auto' (rapprochement par le nom) ou 'none' (pas dans OLAF)
   */
  async setLink(cielId, target) {
    cielId = String(cielId);
    const a = await this.loadAliases();
    // Une ligne CIEL ↔ un agent OLAF : on retire l'ancien lien manuel de cette ligne
    for (const k of Object.keys(a)) if (a[k] !== null && String(a[k]) === cielId) delete a[k];
    const unlinked = (await this.loadCielUnlinked()).filter(id => id !== cielId);
    if (target === 'none') unlinked.push(cielId);
    else if (target !== 'auto') a[String(target)] = cielId;
    await window.ICN_STORAGE.set({ [this.KEY_ALIASES]: a, [this.KEY_CIEL_UNLINKED]: unlinked });
  }

  async removeAlias(olafId) {
    const a = await this.loadAliases();
    delete a[olafId];
    await window.ICN_STORAGE.set({ [this.KEY_ALIASES]: a });
  }

  /**
   * Détecte la « cible » (agenda d'équipe) de l'utilisateur, mise en cache.
   */
  async detectCible(force = false) {
    if (!force) {
      const stored = await window.ICN_STORAGE.get('icn_olaf_cible');
      if (stored.icn_olaf_cible) return { ok: true, cible: stored.icn_olaf_cible, cached: true };
    }
    const r = await window.ICN_OLAF_PROXY.request({
      path: '/dist/module/planningMonth.php?page_id=40',
      headers: { 'Accept': 'text/html', 'Cache-Control': 'no-cache' }
    });
    if (!r.ok) return { ok: false, error: r.status === 401 ? 'OLAF non connecté' : (r.error || `HTTP ${r.status}`) };
    const html = r.text || '';
    let m = html.match(/olafatco\.planningMonth\s*=\s*\{[^}]*cible\s*:\s*["'](\d+)["']/)
         || html.match(/cible\s*:\s*["']?(\d+)["']?/);
    if (!m) return { ok: false, error: 'Cible OLAF introuvable' };
    const cible = parseInt(m[1], 10);
    await window.ICN_STORAGE.set({ icn_olaf_cible: cible });
    return { ok: true, cible };
  }

  async fetchMonth({ year, month, cible }) {
    const formData = new URLSearchParams({
      page_id: '40',
      today: `${year}-${String(month).padStart(2, '0')}-01`,
      annee: String(year),
      mois: String(month),
      cible: String(cible)
    });
    const r = await window.ICN_OLAF_PROXY.json({
      path: '/dist/ajax/planningMonth/afficherMois.php',
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        'X-Requested-With': 'XMLHttpRequest'
      },
      body: formData.toString()
    });
    if (!r.ok) return { ok: false, error: r.status === 401 ? 'OLAF non connecté' : r.error };
    return { ok: true, data: r.data };
  }

  /**
   * Parse le HTML agenda d'un mois →
   * { byDate: Map(dateStr → [{agentId, agentName, classes, text}]), agents: { idOlaf: nom } }
   */
  parseAgenda(agendaHtml, year, month, isWorkingDate) {
    const doc = new DOMParser().parseFromString(agendaHtml, 'text/html');

    const agentNames = {};
    doc.querySelectorAll('div[id^="nom_"]').forEach(div => {
      const m = div.id.match(/nom_(\d+)/);
      if (!m) return;
      const name = (div.getAttribute('title') || '').split(/<br>|<br>/i)[0].trim();
      if (name) agentNames[m[1]] = name;
    });

    const byDate = new Map();
    doc.querySelectorAll('div[id^="case_"]').forEach(caseDiv => {
      const dayNum = parseInt(caseDiv.getAttribute('data-n'), 10);
      const agentId = caseDiv.getAttribute('data-ki');
      if (!Number.isFinite(dayNum) || !agentId) return;
      if (this.EXCLUDED_IDS.includes(agentId)) return;

      const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
      if (!isWorkingDate(dateStr)) return;

      if (!byDate.has(dateStr)) byDate.set(dateStr, []);
      byDate.get(dateStr).push({
        agentId,
        agentName: agentNames[agentId] || `Agent_${agentId}`,
        classes: caseDiv.className || '',
        text: (caseDiv.textContent || '').trim()
      });
    });
    return { byDate, agents: agentNames };
  }

  /**
   * Rapproche les agents OLAF des lignes CIEL du cahier affiché.
   * Priorité aux liens manuels ; le rapprochement par le nom ne porte que sur
   * les lignes CIEL ni liées manuellement ni déclarées « pas dans OLAF ».
   * @returns {{ resolved: Map<string, string|null|false>, links: Object }}
   *   resolved : idOlaf → idCiel | null (aucune correspondance) | false (ignoré)
   *   links    : idCiel → { state:'auto'|'manual'|'unmatched'|'none', olafId?, olafName? }
   */
  _computeLinks(olafAgents, agents, aliases, unlinked) {
    const matcher = window.ICN_AGENT_MATCHER;
    const resolved = new Map();
    const links = {};
    const off = new Set(unlinked);

    for (const [olafId, olafName] of Object.entries(olafAgents)) {
      if (!(olafId in aliases)) continue;
      const cielId = aliases[olafId];
      if (cielId !== null && agents[cielId] && !links[cielId]) {
        resolved.set(olafId, String(cielId));
        links[cielId] = { state: 'manual', olafId, olafName };
      } else {
        resolved.set(olafId, false); // ignoré, ou lié à un agent absent du cahier affiché
      }
    }

    const pool = Object.values(agents).filter(a => !links[a.id] && !off.has(String(a.id)));
    const poolNames = pool.map(a => a.fullName);
    for (const [olafId, olafName] of Object.entries(olafAgents)) {
      if (resolved.has(olafId)) continue;
      const name = matcher && poolNames.length ? matcher.findCielMatch(olafName, poolNames) : null;
      const agent = name ? pool.find(a => a.fullName === name) : null;
      resolved.set(olafId, agent ? String(agent.id) : null);
      if (agent && !links[agent.id]) links[agent.id] = { state: 'auto', olafId, olafName };
    }

    for (const a of Object.values(agents)) {
      if (!links[a.id]) links[a.id] = { state: off.has(String(a.id)) ? 'none' : 'unmatched' };
    }
    return { resolved, links };
  }

  /**
   * Agents OLAF sans correspondance CIEL, avec les lignes CIEL elles-mêmes
   * orphelines comme candidates (même initiale de prénom en premier).
   * @returns {Array<{olafId, olafName, candidates:Array<{id, fullName}>, others:Array<{id, fullName}>}>}
   */
  _findPending(olafAgents, agents, resolved, links) {
    const matcher = window.ICN_AGENT_MATCHER;
    if (!matcher) return [];
    const orphansCiel = Object.values(agents).filter(a => links[a.id].state === 'unmatched');
    if (!orphansCiel.length) return [];

    const hasInitial = (olafName) => /[A-Z]+\./.test(matcher.normalizeName(olafName));
    const pending = [];
    for (const [olafId, olafName] of Object.entries(olafAgents)) {
      if (resolved.get(olafId) !== null) continue;
      const candidates = [];
      const others = [];
      for (const a of orphansCiel) {
        const first = a.firstName || matcher.parseCielName(a.fullName).firstName;
        const item = { id: String(a.id), fullName: a.fullName };
        if (first && hasInitial(olafName) && matcher.firstNameMatches(first, olafName)) candidates.push(item);
        else others.push(item);
      }
      pending.push({ olafId, olafName, candidates, others });
    }
    return pending;
  }

  hasTPA(text, classes) {
    return /\btpa\b/.test(`${text} ${classes}`.toLowerCase());
  }

  hasStClass(classes) {
    return classes.split(/\s+/).includes('st');
  }

  /**
   * Rapport pour une période (plusieurs mois possibles).
   * { reuse } : repart des agendas déjà téléchargés (après un changement de
   * correspondance, inutile de réinterroger OLAF).
   * @returns {{ok:boolean, days?:Array<{day_str, alpha:Object, beta:Object}>, error?:string}}
   */
  async buildReport({ months, cible, reuse = false }) {
    try {
      const cycleConfig = await window.ICN_CONST.getCycleConfig();
      const isWorkingDate = (d) => window.ICN_CONST.isWorkingDay(d, cycleConfig);

      // Lignes du cahier affiché uniquement (le cache peut contenir d'autres équipes)
      const agents = {};
      if (window.ICN_AGENTS) {
        const all = (await window.ICN_AGENTS.getAgentsList()) || {};
        for (const id of window.ICN_AGENTS.detectPageAgents()) if (all[id]) agents[id] = all[id];
      }

      if (!reuse) this._monthCache.clear();
      const olafAgents = {};
      const parsed = [];
      for (const { year, month } of months) {
        const key = `${cible}-${year}-${month}`;
        let agendaHtml = this._monthCache.get(key);
        if (!agendaHtml) {
          const result = await this.fetchMonth({ year, month, cible });
          if (!result.ok) return { ok: false, error: `OLAF : ${result.error}` };
          agendaHtml = result.data?.agenda;
          if (!agendaHtml) return { ok: false, error: `OLAF : agenda vide (${month}/${year})` };
          this._monthCache.set(key, agendaHtml);
        }
        const { byDate, agents: names } = this.parseAgenda(agendaHtml, year, month, isWorkingDate);
        Object.assign(olafAgents, names);
        parsed.push(byDate);
      }

      const aliases = await this.loadAliases();
      const unlinked = await this.loadCielUnlinked();
      const { resolved, links } = this._computeLinks(olafAgents, agents, aliases, unlinked);

      const days = [];
      for (const byDate of parsed) {
        for (const [dateStr, cases] of byDate.entries()) {
          const alpha = {};
          const beta = {};
          for (const c of cases) {
            if (c.agentName.startsWith('Agent_')) continue;
            if (this.hasTPA(c.text, c.classes)) continue;

            // Agent OLAF sans ligne dans le cahier : rien à comparer (et son nom
            // OLAF ne doit pas retomber par hasard sur celui d'une ligne CIEL)
            const cielId = resolved.get(c.agentId);
            if (!cielId) continue;
            const name = agents[cielId].fullName;

            let status = null;
            if (c.classes.includes('statut_18')) status = 'validated';
            else if (c.classes.includes('statut_17')) status = 'pending';

            if (c.classes.includes('conges')) alpha[name] = status;
            else if (this.hasStClass(c.classes)) beta[name] = status;
          }
          days.push({ day_str: dateStr, alpha, beta });
        }
      }
      this.lastOlafAgents = olafAgents;
      this.lastLinks = links;
      this.lastPending = this._findPending(olafAgents, agents, resolved, links);
      return { ok: true, days, pending: this.lastPending };
    } catch (error) {
      window.ICN_DEBUG.error('[ICN-OLAF] buildReport:', error);
      return { ok: false, error: error.message || String(error) };
    }
  }
}

window.ICN_OLAF = new OlafClient();
