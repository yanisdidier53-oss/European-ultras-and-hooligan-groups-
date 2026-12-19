(() => {
  const clubs = window.CLUBS ?? [];
  const clubsById = new Map(clubs.map((club) => [club.id, club]));
  const groupTypes = [
    { key: 'firms', label: 'Hooligans / Firms', icon: 'shield' },
    { key: 'ultras', label: 'Ultras', icon: 'flag' },
  ];
  const statuses = { active: 'Actif', historical: 'Historique', dissolved: 'Dissous' };
  const outcomes = [
    { key: 'win', short: 'V', label: 'Victoires' },
    { key: 'loss', short: 'D', label: 'Défaites' },
    { key: 'draw', short: 'N', label: 'Nuls' },
  ];
  const labels = ['Date', 'Participants', 'Format', 'Catégorie', 'Durée', 'Vainqueur'];
  const dateFormat = new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC',
  });
  const displayLimit = 4;
  const dialog = document.getElementById('club-search');
  const searchInput = document.getElementById('search-input');
  const searchTrigger = document.getElementById('open-search');
  const sectionLinks = [...document.querySelectorAll('.section-nav a')];
  let currentClub;

  function node(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function icon(symbol, className = 'icon') {
    const namespace = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(namespace, 'svg');
    const use = document.createElementNS(namespace, 'use');
    svg.setAttribute('class', className);
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    use.setAttribute('href', `#${symbol}`);
    svg.append(use);
    return svg;
  }

  function flag(country) {
    const code = country.code.toUpperCase();
    const element = node('span', 'flag');
    element.setAttribute('aria-hidden', 'true');
    element.dataset.country = code;
    element.textContent = /^[A-Z]{2}$/.test(code)
      ? String.fromCodePoint(...Array.from(code, (letter) => letter.charCodeAt(0) + 127397))
      : code;
    return element;
  }

  function plural(count, singular, multiple) {
    return `${count} ${count === 1 ? singular : multiple}`;
  }

  function summarize(fights) {
    const counts = { win: 0, loss: 0, draw: 0 };
    fights.forEach(({ result }) => {
      if (Object.hasOwn(counts, result)) counts[result] += 1;
    });
    return counts;
  }

  function renderRecord(groups) {
    const totalFights = groups.flatMap((group) => group.fights);
    const counts = summarize(totalFights);
    const summary = node('dl', 'record-numbers');
    const segments = node('div', 'record-bar');
    segments.setAttribute('aria-hidden', 'true');
    outcomes.forEach(({ key, label }) => {
      const metric = node('div', `metric ${key}`);
      metric.append(node('dt', '', label), node('dd', '', counts[key]));
      summary.append(metric);
      if (counts[key]) {
        const segment = node('span', key);
        segment.style.flexGrow = counts[key];
        segments.append(segment);
      }
    });
    const caption = node('p', 'record-caption', 'Bilan global');
    caption.prepend(icon('icon-archive'));
    document.getElementById('club-record').replaceChildren(caption, summary, segments);
  }

  function renderGroups(club) {
    const panels = groupTypes.map(({ key, label, icon: groupIcon }) => {
      const list = club.groups[key];
      const card = node('article', 'group-card');
      const heading = node('div', 'group-card-heading');
      const groupCount = node('span', 'group-count', String(list.length).padStart(2, '0'));
      groupCount.setAttribute('aria-label', plural(list.length, 'groupe', 'groupes'));
      heading.append(icon(`icon-${groupIcon}`), node('h3', '', label), groupCount);
      const rows = node('ul', 'group-list');
      list.forEach((group) => {
        const status = statuses[group.status] ?? 'Non renseigné';
        const row = node('li', 'group-row');
        row.append(node('span', 'group-name', group.name), node('span', `status ${group.status}`, status));
        rows.append(row);
      });
      card.append(heading, list.length ? rows : node('p', 'empty', 'Aucun groupe répertorié.'));
      return card;
    });
    document.getElementById('group-grid').replaceChildren(...panels);
  }

  function clubUrl(club) {
    const url = new URL(window.location.href);
    url.searchParams.set('club', club.id);
    url.hash = '';
    return url;
  }

  function selectClub(club) {
    if (window.location.protocol === 'file:') {
      window.location.assign(clubUrl(club));
      return;
    }
    if (currentClub !== club || window.location.hash) {
      window.history.pushState(null, '', clubUrl(club));
      if (currentClub !== club) renderClub(club);
      updateSection();
    }
    document.getElementById('club-name').focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function clubLink(club, className) {
    const link = node('a', className);
    link.href = clubUrl(club).href;
    link.addEventListener('click', (event) => {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (dialog.open) dialog.close();
      selectClub(club);
    });
    return link;
  }

  function renderRelationships(target, relationships, emptyLabel) {
    const list = document.getElementById(target);
    const badges = relationships.flatMap((relationship) => {
      const linkedClub = clubsById.get(relationship.clubId);
      const related = linkedClub ?? relationship;
      if (!related.name || !related.country) return [];
      const badge = linkedClub ? clubLink(linkedClub, 'relation-chip') : node('span', 'relation-chip');
      const flagIcon = flag(related.country);
      flagIcon.title = related.country.name;
      flagIcon.removeAttribute('aria-hidden');
      flagIcon.setAttribute('role', 'img');
      flagIcon.setAttribute('aria-label', related.country.name);
      const name = node('span', 'relation-name', related.name);
      const group = node('span', 'relation-group', relationship.group);
      badge.append(flagIcon, name, group);
      if (linkedClub) badge.append(icon('icon-right'));
      return [badge];
    });
    list.replaceChildren(...(badges.length ? badges : [node('p', 'empty', emptyLabel)]));
  }

  function makeFightRow(fight, groupName) {
    const row = node('tr');
    row.setAttribute('role', 'row');
    const time = node('time', '', dateFormat.format(new Date(`${fight.date}T00:00:00Z`)));
    time.dateTime = fight.date;
    const participants = node('span', 'participants', groupName);
    participants.append(node('span', 'versus', ' vs '), node('span', 'opponent', fight.opponent));
    const winner = fight.result === 'win' ? groupName : fight.result === 'loss' ? fight.opponent : 'Match nul';
    const values = [time, participants, node('span', 'format-badge', fight.format), fight.category, fight.duration, node('span', `winner ${fight.result}`, winner)];
    values.forEach((value, index) => {
      const cell = node('td');
      cell.setAttribute('role', 'cell');
      const mobileLabel = node('span', 'cell-label', labels[index]);
      mobileLabel.setAttribute('aria-hidden', 'true');
      cell.append(mobileLabel, value);
      row.append(cell);
    });
    return row;
  }

  function makeFightTable(group, index) {
    const fights = [...group.fights].sort((first, second) => second.date.localeCompare(first.date));
    const table = node('table', 'fight-table');
    table.id = `fight-table-${index}`;
    table.setAttribute('role', 'table');
    table.setAttribute('aria-label', `Combats archivés de ${group.name}`);
    const head = node('thead');
    head.setAttribute('role', 'rowgroup');
    const titles = node('tr');
    titles.setAttribute('role', 'row');
    labels.forEach((label) => {
      const title = node('th', '', label);
      title.scope = 'col';
      title.setAttribute('role', 'columnheader');
      titles.append(title);
    });
    head.append(titles);
    const body = node('tbody');
    body.setAttribute('role', 'rowgroup');
    const rows = fights.map((fight, rowIndex) => {
      const row = makeFightRow(fight, group.name);
      row.hidden = rowIndex >= displayLimit;
      return row;
    });
    body.append(...rows);
    table.append(head, body);

    const content = node('div', 'fight-content');
    content.append(table);
    if (fights.length > displayLimit) {
      const controls = node('div', 'fight-controls');
      const toggle = node('button', 'show-fights', `Voir les ${fights.length} combats`);
      toggle.type = 'button';
      toggle.setAttribute('aria-controls', table.id);
      toggle.setAttribute('aria-expanded', 'false');
      toggle.addEventListener('click', () => {
        const expanded = toggle.getAttribute('aria-expanded') === 'true';
        rows.slice(displayLimit).forEach((row) => { row.hidden = expanded; });
        toggle.setAttribute('aria-expanded', String(!expanded));
        toggle.textContent = expanded ? `Voir les ${fights.length} combats` : 'Afficher moins de combats';
        if (expanded) toggle.focus();
      });
      controls.append(toggle);
      content.append(controls);
    }
    return content;
  }

  function renderFights(groups) {
    const firstArchived = Math.max(0, groups.findIndex((group) => group.fights.length > 0));
    const panels = groups.map((group, index) => {
      const panel = node('details', 'fight-card');
      panel.open = index === firstArchived;
      const heading = node('summary', 'fight-heading');
      const identity = node('span', 'fight-identity');
      const meta = node('span', 'fight-meta');
      const counts = summarize(group.fights);
      const score = node('span', 'compact-score');
      outcomes.forEach(({ key, short, label }) => {
        const part = node('span', key, `${counts[key]}${short}`);
        part.setAttribute('aria-label', `${label} : ${counts[key]}`);
        score.append(part);
      });
      identity.append(node('strong', '', group.name), node('small', '', group.type));
      meta.append(node('span', 'fight-count', plural(group.fights.length, 'combat', 'combats')), score, icon('icon-down', 'icon fight-chevron'));
      heading.append(identity, meta);
      panel.append(heading, group.fights.length ? makeFightTable(group, index) : node('p', 'empty', 'Aucun combat archivé pour ce groupe.'));
      return panel;
    });
    document.getElementById('fight-list').replaceChildren(...(panels.length ? panels : [node('p', 'empty', 'Aucun groupe n’est encore répertorié.')]));
  }

  function updateSection() {
    const hash = sectionLinks.some((link) => link.hash === window.location.hash) ? window.location.hash : '#groupes';
    sectionLinks.forEach((link) => {
      if (link.hash === hash) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }

  function renderClub(club) {
    currentClub = club;
    const groups = groupTypes.flatMap(({ key, label }) => club.groups[key].map((group) => ({ ...group, type: label })));
    const fightCount = groups.reduce((total, group) => total + group.fights.length, 0);
    document.getElementById('club-name').textContent = club.name;
    document.getElementById('breadcrumb-name').textContent = club.name;
    document.getElementById('club-number').textContent = `N° ${String(clubs.indexOf(club) + 1).padStart(2, '0')}`;
    const crest = document.getElementById('club-crest');
    crest.dataset.crest = club.crest ?? '';
    const crestId = `crest-${club.crest}`;
    crest.replaceChildren(document.getElementById(crestId) ? icon(crestId, 'crest-image') : icon('icon-shield', 'crest-image crest-fallback'));
    document.getElementById('club-country').replaceChildren(flag(club.country), club.country.name);
    document.getElementById('club-city').replaceChildren(icon('icon-pin'), club.city);
    document.getElementById('groups-count').textContent = plural(groups.length, 'groupe recensé', 'groupes recensés');
    document.getElementById('fights-count').textContent = plural(fightCount, 'combat archivé', 'combats archivés');
    renderRecord(groups);
    renderGroups(club);
    renderRelationships('alliance-list', club.alliances, 'Aucune alliance répertoriée.');
    renderRelationships('rivalry-list', club.rivalries, 'Aucune rivalité répertoriée.');
    renderFights(groups);
    document.title = `${club.name} — Terraces`;
  }

  function toSearchText(value) {
    return value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
  }

  function renderSearch(query) {
    const normalized = toSearchText(query.trim());
    const filtered = clubs.filter((club) => toSearchText(`${club.name} ${club.city} ${club.country.name}`).includes(normalized));
    const results = document.getElementById('search-results');
    const items = filtered.map((club) => {
      const item = node('li');
      const link = clubLink(club, 'search-result');
      const details = node('span', 'search-result-details');
      details.append(node('strong', '', club.name), node('small', '', `${club.city} · ${club.country.name}`));
      link.append(flag(club.country), details, icon('icon-right'));
      if (club === currentClub) link.setAttribute('aria-current', 'page');
      item.append(link);
      return item;
    });
    results.replaceChildren(...(items.length ? items : [node('li', 'empty', 'Aucun club ne correspond à cette recherche.')]));
    document.getElementById('search-status').textContent = plural(filtered.length, 'club trouvé', 'clubs trouvés');
  }

  function openSearch() {
    if (dialog.open) return;
    searchInput.value = '';
    renderSearch('');
    dialog.showModal();
    searchInput.focus();
  }

  function clubFromUrl() {
    return clubsById.get(new URLSearchParams(window.location.search).get('club')) ?? clubs[0];
  }

  if (!clubs.length) {
    document.getElementById('empty-clubs').hidden = false;
    return;
  }

  if (window.location.protocol === 'file:') {
    document.documentElement.style.setProperty('--stadium-image', 'url("./img/stadium.webp")');
  }
  renderClub(clubFromUrl());
  document.getElementById('club-view').hidden = false;
  searchTrigger.hidden = false;
  updateSection();
  searchTrigger.addEventListener('click', openSearch);
  document.getElementById('browse-clubs').addEventListener('click', openSearch);
  document.getElementById('close-search').addEventListener('click', () => dialog.close());
  searchInput.addEventListener('input', () => renderSearch(searchInput.value));
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || dialog.open) return;
    if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable]')) return;
    event.preventDefault();
    openSearch();
  });
  window.addEventListener('hashchange', updateSection);
  window.addEventListener('popstate', () => {
    const club = clubFromUrl();
    if (currentClub !== club) renderClub(club);
    updateSection();
  });
})();
