/* Пюпитр — приложение: главный экран, песня, сцена, добавление и редактирование. */
(function () {
  'use strict';
  const Chords = window.Chords, Parser = window.Parser, Store = window.Store;

  // ============================================================ утилиты
  const $ = (sel, root) => (root || document).querySelector(sel);

  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const k in attrs) {
        const v = attrs[k];
        if (v === null || v === undefined || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
        else if (k === 'dataset') Object.assign(el.dataset, v);
        else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
        else if (v === true) el.setAttribute(k, '');
        else el.setAttribute(k, v);
      }
    }
    for (const kid of kids.flat(Infinity)) {
      if (kid === null || kid === undefined || kid === false) continue;
      el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    }
    return el;
  }

  const ICONS = {
    back: '<path d="M15 18l-6-6 6-6"/>',
    more: '<circle cx="5" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.7" fill="currentColor" stroke="none"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20.5 20.5L16.5 16.5"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
    chevL: '<path d="M15 18l-6-6 6-6"/>',
    chevR: '<path d="M9 6l6 6-6 6"/>',
    chevU: '<path d="M6 15l6-6 6 6"/>',
    chevD: '<path d="M6 9l6 6 6-6"/>',
    music: '<path d="M9 18V5l10-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1.2" fill="currentColor" stroke="none"/><circle cx="3.5" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="3.5" cy="18" r="1.2" fill="currentColor" stroke="none"/>',
    edit: '<path d="M4 20h4L19.5 8.5l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
    trash: '<path d="M4 7h16M9.5 7V4h5v3M6.5 7l.9 13h9.2l.9-13"/>',
    printer: '<path d="M7 8V3.5h10V8"/><rect x="4" y="8" width="16" height="8" rx="2"/><path d="M7 14h10v6.5H7z"/>',
    download: '<path d="M12 4v11M7.5 11l4.5 4.5L16.5 11M5 20h14"/>',
    upload: '<path d="M12 16V5M7.5 9L12 4.5 16.5 9M5 20h14"/>',
    settings: '<path d="M4 7h8M16 7h4M4 17h4M12 17h8"/><circle cx="14" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
    stage: '<path d="M4 9V4.5h4.5M20 9V4.5h-4.5M4 15v4.5h4.5M20 15v4.5h-4.5"/>',
    play: '<path d="M7 4.5l12.5 7.5L7 19.5z" fill="currentColor" stroke="none"/>',
    pause: '<rect x="6.5" y="4.5" width="4" height="15" rx="1" fill="currentColor" stroke="none"/><rect x="13.5" y="4.5" width="4" height="15" rx="1" fill="currentColor" stroke="none"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.2"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.2 1.2"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.2-1.2"/>',
    stand: '<path d="M5 4h14L12 13 5 4zM12 13v7M8.5 20h7"/>',
    clipboard: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4.5V3h6v1.5M9 10h6M9 14h4"/>',
    text: '<path d="M5 6h14M12 6v13M9 19h6"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    calendar: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>',
    history: '<path d="M4 12a8 8 0 1 0 2.5-5.8"/><path d="M4 4.5V8.5h4"/><path d="M12 8v4.2l2.6 1.8"/>',
    sort: '<path d="M7 5v14M4 16l3 3 3-3M17 19V5M14 8l3-3 3 3"/>',
    tag: '<path d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3-8.7 8.7L3.5 12.2z"/><circle cx="8" cy="8" r="1.3" fill="currentColor" stroke="none"/>',
    filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
    share: '<path d="M12 15V4M8 7.5L12 3.5l4 4"/><path d="M5 12v7a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-7"/>',
    loop: '<path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 3.5v4h-4"/>',
    order: '<path d="M8 5v14M5 16l3 3 3-3"/><path d="M16 19V5M13 8l3-3 3 3"/>',
    star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.2 4.1 1 5.8-5.3-2.8-5.3 2.8 1-5.8L3.5 9.7l5.9-.9z"/>'
  };

  function icon(name) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('fill', 'none');
    s.setAttribute('stroke', 'currentColor');
    s.setAttribute('stroke-width', '1.9');
    s.setAttribute('stroke-linecap', 'round');
    s.setAttribute('stroke-linejoin', 'round');
    s.setAttribute('aria-hidden', 'true');
    s.innerHTML = ICONS[name] || '';
    return s;
  }

  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }

  let toastTimer = 0;
  let soundDialogRefresh = null; // перерисовка открытой шторки «Звук» (после блокировки экрана или смены состояния)
  function toast(msg, ms) {
    let t = $('#toast');
    if (!t) { t = h('div', { id: 'toast', class: 'toast', role: 'status', 'aria-live': 'polite' }); document.body.append(t); }
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, ms || 2800);
  }

  function download(filename, text, type) {
    const blob = new Blob([text], { type: type || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: filename });
    document.body.append(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 800);
  }

  function plural(n, one, few, many) {
    const n10 = n % 10, n100 = n % 100;
    if (n10 === 1 && n100 !== 11) return one;
    if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return few;
    return many;
  }

  function safeName(s) { return String(s || '').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60) || 'песня'; }

  // ============================================================ даты
  const MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const pad2 = (n) => (n < 10 ? '0' : '') + n;
  function parseDate(str) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(str || ''));
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
  }
  function todayStr() { const d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function fmtShort(str) {
    const d = parseDate(str); if (!d) return '';
    const now = new Date();
    return d.getDate() + ' ' + MONTHS_SHORT[d.getMonth()] + (d.getFullYear() === now.getFullYear() ? '' : ' ' + d.getFullYear());
  }
  function fmtLong(str) {
    const d = parseDate(str); if (!d) return '';
    return d.getDate() + ' ' + MONTHS_GEN[d.getMonth()] + ' ' + d.getFullYear();
  }
  const WEEKDAYS = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
  // «вс, 28 декабря 2026» — дата служения с днём недели.
  function fmtDateWd(str) {
    const d = parseDate(str); if (!d) return '';
    return WEEKDAYS[d.getDay()] + ', ' + fmtLong(str);
  }
  function fmtRel(str) {
    const d = parseDate(str); if (!d) return '';
    const t = todayStr();
    if (str === t) return 'сегодня';
    const y = new Date(); y.setDate(y.getDate() - 1);
    const ys = y.getFullYear() + '-' + pad2(y.getMonth() + 1) + '-' + pad2(y.getDate());
    if (str === ys) return 'вчера';
    return fmtShort(str);
  }

  // ============================================================ состояние интерфейса
  const ui = {
    tab: 'songs', setId: null, picking: false, query: '', tagFilter: null, setEdit: false,
    layer: null,           // {type:'song', songId} | {type:'add', ...} | {type:'edit', songId, ...}
    page: 0, pages: 1, mode: null, partId: null,
    setContext: null,      // id списка, из которого открыта песня
    stage: { open: false, page: 0, pages: 1, barHidden: false, songId: null, step: 0, loop: false, showAll: false },
    auto: { on: false, raf: 0, last: 0 },
    autoNext: { timer: 0 },
    installPrompt: null,
    dict: null,             // идущая диктовка: { rec, owner, btn, hint }
    voice: null,            // результат голосового поиска: { q, ids, fuzzy }
    voiceRec: null          // идущее распознавание голоса в поиске: { rec, input, btn, hint, timer, applied }
  };

  const S = () => Store.get().settings;
  function applyTheme() {
    const th = S().theme === 'day' ? 'day' : 'night';
    document.documentElement.dataset.theme = th;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = th === 'day' ? '#f6f1e7' : '#0e1218';
  }

  // ============================================================ поиск
  function normSearch(s) {
    return String(s || '').toLowerCase().replace(/ё/g, 'е')
      .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  }
  const searchCache = new Map();
  // В кэше — и строка для точного поиска, и индекс для поиска с опечатками (FuzzySearch). Ключ — id и время изменения песни.
  function searchEntry(song) {
    const key = song.id + '|' + song.updatedAt;
    const hit = searchCache.get(key);
    if (hit) return hit;
    let lyrics = '';
    try { lyrics = Parser.plainText(Parser.parseBody(song.body).blocks, false); } catch (e) { lyrics = song.body; }
    const tags = (song.tags || []).join(' ');
    const entry = {
      text: normSearch(song.title + ' ' + song.author + ' ' + tags + ' ' + lyrics),
      idx: window.FuzzySearch ? FuzzySearch.index({ title: song.title, author: song.author, tags: tags, lyrics: lyrics }) : null
    };
    searchCache.set(key, entry);
    if (searchCache.size > 400) searchCache.clear();
    return entry;
  }
  function songSearchText(song) { return searchEntry(song).text; }
  function matchesQuery(song, q) {
    const words = normSearch(q).split(' ').filter(Boolean);
    if (!words.length) return true;
    const text = songSearchText(song);
    return words.every(w => text.includes(w));
  }
  // Поиск с опечатками: оценка песни по запросу (меньше — лучше, Infinity — не подошла). Все слова запроса должны найтись.
  // Без FuzzySearch — запасной точный поиск.
  function searchScore(song, qn) {
    const entry = searchEntry(song);
    if (!entry.idx) return matchesQuery(song, qn) ? 1 : Infinity;
    return FuzzySearch.score(entry.idx, qn);
  }
  // Песни по запросу от лучших к худшим: начало названия → начало слова в названии → подстрока в названии → автор →
  // темы → слова песни → похожие с опечаткой (в названии, авторе, словах). При равной оценке — прежний порядок списка.
  function searchRanked(all, q) {
    const qn = normSearch(q);
    if (!qn) return all;
    const scored = [];
    all.forEach((s, i) => { const sc = searchScore(s, qn); if (sc !== Infinity) scored.push({ s: s, sc: sc, i: i }); });
    scored.sort((a, b) => a.sc - b.sc || a.i - b.i);
    return scored.map(x => x.s);
  }
  // Список песен по запросу: поиск с опечатками и ранжированием, а для голосового запроса — порядок из голосового поиска.
  function filterByQuery(all, q) {
    if (!q) return all;
    const v = ui.voice;
    if (v && v.q === q && v.ids && v.ids.length) {
      const order = new Map();
      v.ids.forEach((id, i) => order.set(id, i));
      return all.filter(s => order.has(s.id)).sort((a, b) => order.get(a.id) - order.get(b.id));
    }
    if (!normSearch(q)) return all;
    return searchRanked(all, q);
  }
  function sortLabel(v) { return v === 'recent' ? 'Недавно играли' : v === 'oldest' ? 'Давно не играли' : 'По названию'; }
  function sortedSongs() {
    const sort = S().sort || 'title';
    const byTitle = (a, b) => a.title.localeCompare(b.title, 'ru') || a.createdAt - b.createdAt;
    const songs = Store.get().songs.slice();
    if (sort !== 'recent' && sort !== 'oldest') return songs.sort(byTitle);
    const lp = (s) => { const l = Store.lastPlayed(s); return l ? l.at : null; };
    return songs.sort((a, b) => {
      const la = lp(a), lb = lp(b);
      if (la === null || lb === null) {
        if (la === lb) return byTitle(a, b);
        if (sort === 'recent') return la === null ? 1 : -1;
        return la === null ? -1 : 1;
      }
      return sort === 'recent' ? lb - la : la - lb;
    });
  }

  // ============================================================ главный экран
  function renderHome() {
    if (ui.voiceRec) voiceStop();
    const home = $('#home');
    const oldWrap = home.querySelector('.list-wrap');
    const scrollTop = oldWrap ? oldWrap.scrollTop : 0;
    clear(home);
    const st = Store.get();
    const count = st.songs.length;
    const isSongs = ui.tab === 'songs';

    // Шапка одна на оба раздела: бренд и настройки. Всё остальное из прежнего
    // меню «⋯» живёт в настройках (Данные / Помощь) — дублей входов нет.
    home.append(
      h('header', { class: 'topbar' },
        h('div', { class: 'brand' },
          h('div', { class: 'brand-mark' }, icon('stand')),
          h('div', null,
            h('div', { class: 'brand-name' }, 'Пюпитр'),
            h('div', { class: 'brand-sub' }, isSongs
              ? (count ? count + ' ' + plural(count, 'песня', 'песни', 'песен') : 'Песенник группы прославления')
              : 'Список на служение')
          )
        ),
        h('button', { class: 'iconbtn menu-btn' + (whatsNewSeen() ? '' : ' has-new'), 'aria-label': whatsNewSeen() ? 'Настройки' : 'Настройки, есть новое', onclick: openSettings }, icon('settings'))
      )
    );

    if (isSongs || ui.picking) {
      // поиск + одна кнопка фильтра (сортировка и темы — в шторке, не тремя рядами)
      const input = h('input', {
        type: 'search', placeholder: ui.picking ? 'Найти песню для списка' : 'Поиск песни', 'aria-label': 'Поиск по названию, автору и словам',
        value: ui.query, autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'search'
      });
      const clearBtn = h('button', { class: 'clear', 'aria-label': 'Очистить поиск', hidden: !ui.query, onclick: () => { ui.query = ''; ui.voice = null; input.value = ''; clearBtn.hidden = true; input.focus(); updateList(); } }, icon('x'));
      input.addEventListener('input', () => { ui.query = input.value; ui.voice = null; clearBtn.hidden = !ui.query; updateList(); });
      const micBtn = (speechCtor() && window.VoiceSearch)
        ? h('button', { class: 'mic-btn', type: 'button', 'aria-label': 'Голосовой поиск', 'aria-pressed': 'false', onclick: () => toggleVoiceSearch() }, icon('mic'))
        : null;
      const filterOn = isSongs && ((S().sort && S().sort !== 'title') || ui.tagFilter || S().groupTags);
      home.append(h('div', { class: 'searchbar' },
        h('div', { class: 'searchbox' }, icon('search'), input, micBtn, clearBtn),
        isSongs ? h('button', {
          class: 'iconbtn filter-btn' + (filterOn ? ' on' : ''), 'aria-label': 'Сортировка и темы',
          onclick: openFilterSheet
        }, icon('filter'), filterOn ? h('span', { class: 'filter-dot', 'aria-hidden': 'true' }) : null) : null
      ));
    }

    if (isSongs) {
      // Роль — одна спокойная строка. Копия библиотеки переехала в настройки
      // (Данные): напоминание не должно спорить с песнями каждый день.
      home.append(h('div', { class: 'tabs-line role-line' },
        h('button', { class: 'pill role-pill', onclick: openRolePicker, 'aria-label': 'Роль в команде' },
          icon('eye'), profileName(S().profile || 'universal'), icon('chevD')),
        h('span', { class: 'role-hint' }, 'ваш вид песен')
      ));
    }

    // список на служение: выбор списка
    if (!isSongs) home.append(renderSetChips());

    const wrap = h('div', { class: 'list-wrap', id: 'list-wrap' });
    home.append(wrap);
    updateList();
    wrap.scrollTop = scrollTop;

    home.append(
      h('nav', { class: 'tabbar', 'aria-label': 'Разделы' },
        h('button', { class: ui.tab === 'songs' ? 'on' : '', 'aria-current': ui.tab === 'songs' ? 'page' : null, onclick: () => setTab('songs') }, icon('music'), 'Песни'),
        h('button', { class: ui.tab === 'sets' ? 'on' : '', 'aria-current': ui.tab === 'sets' ? 'page' : null, onclick: () => setTab('sets') }, icon('list'), 'Служение'),
        h('button', { onclick: openAdd }, icon('plus'), 'Добавить')
      )
    );
  }

  // Сортировка и темы — одна шторка вместо трёх рядов над списком.
  function openFilterSheet() {
    const cur = S().sort || 'title';
    const tags = Store.allTags();
    if (ui.tagFilter && !tags.some(t => t.key === ui.tagFilter)) ui.tagFilter = null;
    const sortOpts = [
      ['title', 'По названию', 'А → Я'],
      ['recent', 'Недавно играли', 'сначала те, что звучали последними'],
      ['oldest', 'Давно не играли', 'сначала те, что не звучали дольше всех']
    ];
    const nodes = [
      menuGroup(null, [
        h('div', { class: 'set-card' },
          h('div', { class: 'sc-head' }, h('div', { class: 'sc-label' }, 'Только избранное'),
            h('div', { class: 'sc-hint' }, 'Песни со звёздочкой')),
          h('div', { class: 'sc-ctl' }, switchBtn(!!S().favOnly, v => { S().favOnly = v; Store.saveNow(); renderHome(); }, 'Только избранное')))
      ]),
      menuGroup('Сортировка', sortOpts.map(([v, label, hint]) =>
        menuRow(v === cur ? 'check' : 'sort', label, hint, () => { S().sort = v; Store.saveNow(); renderHome(); },
          { chev: false, cls: v === cur ? 'on' : '' })))
    ];
    if (tags.length) {
      nodes.push(menuGroup('Темы', [
        h('div', { class: 'filter-tags' },
          h('button', { class: 'pill' + (!ui.tagFilter ? ' on' : ''), onclick: () => { ui.tagFilter = null; closeDialog(); renderHome(); } }, 'Все темы'),
          tags.map(t => h('button', {
            class: 'pill' + (ui.tagFilter === t.key ? ' on' : ''), 'aria-pressed': String(ui.tagFilter === t.key),
            onclick: () => { ui.tagFilter = ui.tagFilter === t.key ? null : t.key; closeDialog(); renderHome(); }
          }, t.name, h('span', { class: 'sub' }, String(t.count))))),
        h('div', { class: 'set-card' },
          h('div', { class: 'sc-head' }, h('div', { class: 'sc-label' }, 'Группировать по темам')),
          h('div', { class: 'sc-ctl' }, switchBtn(!!S().groupTags, v => { S().groupTags = v; Store.saveNow(); renderHome(); }, 'Группировать по темам')))
      ]));
    }
    nodes.push(h('div', { class: 'dialog-row' }, h('button', { class: 'btn primary', onclick: closeDialog }, 'Готово')));
    openDialog('Сортировка и темы', nodes);
  }

  // Переключатель да/нет как в системных настройках.
  function switchBtn(on, onChange, label) {
    const b = h('button', {
      type: 'button', class: 'switch' + (on ? ' on' : ''), role: 'switch',
      'aria-checked': String(!!on), 'aria-label': label || '',
      onclick: () => {
        const v = !b.classList.contains('on');
        b.classList.toggle('on', v);
        b.setAttribute('aria-checked', String(v));
        onChange(v);
      }
    }, h('span', { class: 'switch-knob', 'aria-hidden': 'true' }));
    return b;
  }

  function setTab(tab) {
    if (ui.tab === tab) return;
    ui.tab = tab; ui.query = ''; ui.picking = false; ui.tagFilter = null; ui.setEdit = false;
    renderHome();
  }

  function renderSetChips() {
    const sets = Store.get().sets;
    const row = h('div', { class: 'tabs-line', style: { overflowX: 'auto', paddingBottom: '10px' } });
    for (const set of sets) {
      const on = set.id === ui.setId;
      row.append(h('button', {
        class: 'pill' + (on ? ' on' : ''), style: { flex: 'none' },
        onclick: () => { ui.setId = set.id; ui.picking = false; ui.query = ''; renderHome(); }
      }, set.name, h('span', { class: 'sub' }, (set.date ? fmtShort(set.date) + ' · ' : '') + set.songIds.length)));
    }
    row.append(h('button', { class: 'pill', style: { flex: 'none' }, onclick: promptNewSet }, icon('plus'), 'Новый список'));
    return row;
  }

  function updateList() {
    const wrap = $('#list-wrap');
    if (!wrap) return;
    clear(wrap);
    if (ui.tab === 'songs') renderSongsList(wrap);
    else renderSetsList(wrap);
  }

  function emptyState(iconName, title, text, actions) {
    return h('div', { class: 'empty' },
      h('div', { class: 'art' }, icon(iconName)),
      h('h3', null, title),
      text ? h('p', null, text) : null,
      actions || null
    );
  }

  function renderSongsList(wrap) {
    const all = sortedSongs();
    let songs = filterByQuery(all, ui.query);
    const tagFilter = ui.tagFilter;
    if (tagFilter) songs = songs.filter(s => (s.tags || []).some(t => Store.tagKey(t) === tagFilter));
    if (S().favOnly) songs = songs.filter(s => s.fav);
    if (!songs.length) {
      if (tagFilter) {
        const t = Store.allTags().find(x => x.key === tagFilter);
        wrap.append(emptyState('tag', 'В теме «' + (t ? t.name : '') + '» пока нет песен',
          ui.query ? 'Попробуйте изменить запрос или выбрать другую тему.' : 'Отметьте тему у песни: ⋯ на экране песни → «Темы песни».',
          h('button', { class: 'btn primary', onclick: () => { ui.tagFilter = null; ui.query = ''; renderHome(); } }, 'Показать все песни')));
      }
      else if (S().favOnly && !ui.query) wrap.append(emptyState('star', 'В избранном пока пусто', 'Отметьте песню: ⋯ на экране песни → «Ещё» → «В избранное».',
        h('button', { class: 'btn primary', onclick: () => { S().favOnly = false; Store.saveNow(); renderHome(); } }, 'Показать все песни')));
      else if (ui.query) wrap.append(emptyState('search', 'Ничего не найдено', 'Попробуйте другое слово или очистите поиск.'));
      else wrap.append(emptyState('stand', 'Пока нет песен', 'Нажмите «Добавить песню» и вставьте текст с HolyChords — аккорды и куплеты разберутся сами.',
        h('button', { class: 'btn primary', onclick: openAdd }, icon('plus'), 'Добавить песню')));
      return;
    }
    if (S().groupTags && !tagFilter && Store.allTags().length) { renderGroups(wrap, songs); return; }
    const ul = h('ul', { class: 'song-list' });
    songs.forEach((s, i) => ul.append(songRow(s, i)));
    wrap.append(ul);
  }

  // Группировка библиотеки по темам: песня с несколькими темами видна в каждой своей теме, песни без тем — в конце.
  function renderGroups(wrap, songs) {
    const groups = [];
    for (const t of Store.allTags()) {
      const list = songs.filter(s => (s.tags || []).some(x => Store.tagKey(x) === t.key));
      if (list.length) groups.push({ title: t.name, list: list });
    }
    const untagged = songs.filter(s => !(s.tags || []).length);
    if (untagged.length) groups.push({ title: 'Без темы', list: untagged });
    let n = 0;
    for (const g of groups) {
      wrap.append(h('div', { class: 'group-head' }, icon('tag'), h('b', null, g.title), h('span', null, String(g.list.length))));
      const ul = h('ul', { class: 'song-list' });
      for (const s of g.list) ul.append(songRow(s, n++));
      wrap.append(ul);
    }
  }

  function songRow(s, index, opts) {
    opts = opts || {};
    const subParts = [];
    const lastPlay = Store.lastPlayed(s);
    if (s.author) subParts.push(s.author);
    if (lastPlay) subParts.push('играли ' + fmtRel(lastPlay.date));
    if (s.key) subParts.push('тон. ' + (Chords.normalizeKey(s.currentKey) || Chords.normalizeKey(s.key)));
    if (s.tempo) subParts.push('темп ' + s.tempo);
    if (s.timeSig) subParts.push(s.timeSig);
    if (Number(s.capo) > 0) subParts.push('капо ' + s.capo);
    const key = Chords.normalizeKey(s.currentKey) || Chords.normalizeKey(s.key);
    const row = h('button', {
      class: 'song-row', type: 'button',
      'aria-pressed': opts.pressed !== undefined ? String(opts.pressed) : null,
      onclick: opts.onclick || (() => openSong(s.id))
    },
      opts.num ? h('span', { class: 'num' }, String((index || 0) + 1)) : null,
      h('span', { class: 'main' },
        h('span', { class: 'title' }, s.fav ? h('span', { class: 'fav-star', 'aria-label': 'В избранном' }, icon('star')) : null, s.title),
        h('span', { class: 'sub' }, subParts.join(' · ') || 'без аккордов')
      ),
      h('span', { class: 'side' },
        opts.pressed !== undefined ? h('span', { class: 'tick' }, icon('check')) : (key ? h('span', { class: 'key-badge' + (s.currentKey && s.key && Chords.normalizeKey(s.currentKey) !== Chords.normalizeKey(s.key) ? '' : ' orig') }, key) : null)
      )
    );
    return h('li', null, row);
  }


  // Оценка длительности списка: явная длительность песни/в списке, иначе ~4 минуты на песню.
  function setDurationMin(set) {
    let total = 0;
    for (const id of set.songIds || []) {
      const song = Store.getSong(id);
      if (!song) continue;
      const item = Store.getSetItem(set.id, id);
      total += Number(item.durationMin || song.durationMin) || 4;
    }
    return Math.round(total);
  }
  function openSetMenu(set) {
    openDialog('Список «' + set.name + '»', [
      menuGroup(null, [
        menuRow('order', ui.setEdit ? 'Готово с порядком' : 'Изменить порядок песен', 'Стрелки вверх и вниз у каждой песни', () => { ui.setEdit = !ui.setEdit; renderHome(); }, { chev: false }),
        menuRow('edit', 'Переименовать список', '', () => promptText('Название списка', 'Название', set.name, (name) => { Store.renameSet(set.id, name); renderHome(); }, 'Сохранить')),
        menuRow('link', 'Поделиться с командой', 'Ссылка: песни, тональности и подсказки этого списка', () => shareSet(set)),
        menuRow('stage', 'Презентация для ProPresenter', 'Слайды по порядку списка', () => openPPExportDialog(null, set)),
        menuRow('printer', 'Печать списка', 'Слова, аккорды или структура — для бумаги', () => openPrintSetDialog(set))
      ]),
      menuGroup(null, [
        menuRow('trash', 'Удалить список', 'Песни в библиотеке останутся', () => {
          confirmDialog('Удалить список?', '«' + set.name + '» будет удалён. Сами песни останутся в библиотеке.', 'Удалить', () => {
            Store.deleteSet(set.id); ui.setId = null; renderHome(); toast('Список удалён');
          }, true);
        }, { cls: 'danger', chev: false })
      ])
    ]);
  }
  function openPrintSetDialog(set) {
    const mode = S().mode;
    openDialog('Печать списка', [
      h('p', { class: 'pp-info' }, 'Тональности — как в этом списке. Выберите, что нужно на бумаге:'),
      menuGroup(null, [
        menuRow('text', 'Слова', 'Для вокала', () => printSet(set, 'words')),
        menuRow('music', 'Аккорды', 'Для гитары и клавиш', () => printSet(set, 'chords')),
        menuRow('list', 'Структура и подсказки', 'Для барабанов и медиа', () => printSet(set, 'structure'))
      ])
    ]);
  }
  function printSet(set, mode) {
    const paper = $('#print-sheet');
    clear(paper);
    paper.append(h('h1', null, set.name));
    paper.append(h('div', { class: 'meta' }, set.songIds.length + ' ' + plural(set.songIds.length, 'песня', 'песни', 'песен') + ' · ≈ ' + setDurationMin(set) + ' мин'));
    for (const id of set.songIds) {
      const song = Store.getSong(id);
      if (!song) continue;
      const eff = effSong(song, set);
      const ctx = makeCtx(song, set);
      const block = h('div', { class: 'print-song' });
      block.append(h('h2', null, song.title));
      const meta = [song.author,
        ctx.current ? 'Тональность: ' + ctx.current + (ctx.capo ? ', капо ' + ctx.capo + ' (фигуры ' + ctx.shapes + ')' : '') : '',
        eff.tempo ? 'темп ' + eff.tempo : '', song.timeSig || '',
        eff._setNote ? 'Переход: ' + eff._setNote : ''].filter(Boolean).join(' · ');
      if (meta) block.append(h('div', { class: 'meta' }, meta));
      if (mode === 'structure') {
        const list = h('div', { class: 'rm-print' });
        for (const st of roadmapSteps(song, mainArrangement(song, set))) {
          list.append(h('div', { class: 'rmp-step' },
            h('div', { class: 'rmp-title' }, st.n + '. ' + st.title + (st.rep > 1 ? ' ×' + st.rep : '')),
            st.note ? h('div', { class: 'rmp-note' }, 'Подсказка: ' + st.note) : null));
        }
        block.append(list);
      } else {
        for (const node of buildAllSections(song, ctx, mode === 'chords')) block.append(node);
      }
      paper.append(block);
    }
    try { window.print(); } catch (e) { toast('Печать недоступна в этом браузере'); }
  }
  // Песня именно в этом списке: тональность воскресенья, капо, темп, аранжировка, заметка перехода.
  function openSetItemDialog(set, song) {
    const item = Store.getSetItem(set.id, song.id);
    const keySel = h('select', { 'aria-label': 'Тональность в списке' });
    keySel.append(h('option', { value: '' }, 'как в песне (' + (Chords.normalizeKey(song.currentKey) || Chords.normalizeKey(song.key) || '—') + ')'));
    for (const k of [...Chords.MAJOR_KEYS, ...Chords.MINOR_KEYS]) keySel.append(h('option', { value: k }, k));
    keySel.value = item.key || '';
    const capoSel = h('select', { 'aria-label': 'Капо в списке' });
    capoSel.append(h('option', { value: '' }, 'как в песне (' + (Number(song.capo) || 0) + ')'));
    for (let i = 0; i <= 12; i++) capoSel.append(h('option', { value: String(i) }, i === 0 ? 'без капо' : String(i)));
    capoSel.value = item.capo !== undefined ? String(item.capo) : '';
    const tempoInp = h('input', { type: 'number', min: '30', max: '260', inputmode: 'numeric', value: item.tempo || '', placeholder: song.tempo ? String(song.tempo) : '—' });
    const arrSel = h('select', { 'aria-label': 'Аранжировка в списке' });
    arrSel.append(h('option', { value: '' }, 'основная'));
    for (const a of songArrangements(song)) arrSel.append(h('option', { value: a.id }, a.name));
    arrSel.value = item.arrId || '';
    const noteInp = h('input', { type: 'text', value: item.note || '', maxlength: 240, placeholder: 'Например: переход без паузы, лидер говорит' });
    const durInp = h('input', { type: 'number', min: '1', max: '30', step: '0.5', inputmode: 'decimal', value: item.durationMin || song.durationMin || '', placeholder: '≈4' });
    openDialog(song.title + ' — в списке', [
      h('p', { class: 'pp-info' }, 'Эти настройки действуют только в списке «' + set.name + '» и не меняют песню в библиотеке.'),
      h('div', { class: 'field-row' },
        h('label', { class: 'field' }, h('span', null, 'Тональность'), keySel),
        h('label', { class: 'field' }, h('span', null, 'Капо'), capoSel),
        h('label', { class: 'field' }, h('span', null, 'Темп'), tempoInp)),
      h('label', { class: 'field' }, h('span', null, 'Аранжировка'), arrSel),
      h('label', { class: 'field' }, h('span', null, 'Заметка / переход'), noteInp),
      h('label', { class: 'field' }, h('span', null, 'Длительность, мин'), durInp),
      h('div', { class: 'dialog-row' },
        h('button', { class: 'btn danger', onclick: () => { Store.removeFromSet(set.id, song.id); closeDialog(); renderHome(); toast('Убрано из списка'); } }, 'Убрать из списка'),
        h('button', { class: 'btn', onclick: () => { Store.updateSetItem(set.id, song.id, { key: '', capo: '', tempo: 0, arrId: '', note: '', durationMin: 0 }); closeDialog(); renderHome(); toast('Сброшено к настройкам песни'); } }, 'Как в песне'),
        h('button', { class: 'btn primary', onclick: () => {
          Store.updateSetItem(set.id, song.id, {
            key: keySel.value,
            capo: capoSel.value === '' ? '' : Number(capoSel.value),
            tempo: Number(tempoInp.value) || 0,
            arrId: arrSel.value,
            note: noteInp.value,
            durationMin: Number(durInp.value) || 0
          });
          closeDialog(); renderHome(); toast('Сохранено для этого списка');
        } }, 'Сохранить'))
    ]);
  }

  function renderSetsList(wrap) {
    const st = Store.get();
    if (!st.sets.length) {
      wrap.append(emptyState('list', 'Списки на служение', 'Соберите песни по порядку для конкретного служения — и переключайтесь между ними на сцене.',
        h('button', { class: 'btn primary', onclick: promptNewSet }, icon('plus'), 'Создать список')));
      return;
    }
    let set = Store.getSet(ui.setId) || st.sets[0];
    ui.setId = set.id;

    if (ui.picking) {
      const bar = h('div', { class: 'tabs-line', style: { padding: '0 4px 10px', justifyContent: 'space-between' } },
        h('div', { style: { fontSize: '13.5px', color: 'var(--muted)' } }, 'Отметьте песни для списка'),
        h('button', { class: 'btn sm primary', onclick: () => { ui.picking = false; ui.query = ''; renderHome(); } }, 'Готово')
      );
      wrap.append(bar);
      const all = sortedSongs();
      const songs = filterByQuery(all, ui.query);
      if (!songs.length) { wrap.append(emptyState('search', 'Ничего не найдено', '')); return; }
      const ul = h('ul', { class: 'song-list' });
      songs.forEach((s, i) => {
        const inSet = set.songIds.includes(s.id);
        ul.append(songRow(s, i, {
          pressed: inSet,
          onclick: () => {
            if (Store.setHasSong(set.id, s.id)) Store.removeFromSet(set.id, s.id);
            else Store.addToSet(set.id, s.id);
            updateList(); renderHomeHeaderCounts();
          }
        }));
      });
      wrap.append(ul);
      return;
    }

    const ids = set.songIds;
    if (ids.length) {
      wrap.append(h('div', { class: 'set-summary' },
        h('b', null, set.name),
        h('span', null, ids.length + ' ' + plural(ids.length, 'песня', 'песни', 'песен') + ' · ≈ ' + setDurationMin(set) + ' мин · готово офлайн'),
        h('span', { class: 'set-hint' }, 'Тональность справа нажимается — меняется только в этом списке.')));
    }
    // Одно главное действие экрана — «Начать служение». Отправка команде и
    // меню рядом тихими кнопками, добавление песен — строкой в конце списка.
    const actions = h('div', { class: 'set-actions' },
      ids.length ? h('button', { class: 'btn primary set-start', onclick: () => startSetPlayback(set) }, icon('play'), 'Начать служение') : null,
      ids.length ? h('button', { class: 'btn', onclick: () => shareSet(set) }, icon('share'), 'Команде') : null,
      h('button', { class: 'iconbtn', 'aria-label': 'Меню списка', onclick: () => openSetMenu(set) }, icon('more'))
    );
    wrap.append(actions);
    const datePast = !!set.date && set.date < todayStr();
    const dateText = set.date ? fmtDateWd(set.date) + (set.date === todayStr() ? ' · сегодня' : (datePast ? ' · прошло' : '')) : 'Дата служения';
    wrap.append(h('div', { class: 'set-date-row' },
      h('button', { type: 'button', class: 'pill set-date' + (set.date ? ' on' : ''), 'aria-label': 'Дата служения', onclick: () => openSetDateDialog(set) },
        icon('calendar'), h('span', null, dateText))));
    if (ui.setEdit && ids.length) {
      wrap.append(h('div', { class: 'set-editbar' },
        h('span', null, 'Порядок песен'),
        h('button', { class: 'btn sm primary', onclick: () => { ui.setEdit = false; renderHome(); } }, 'Готово')));
    }

    if (!ids.length) {
      wrap.append(emptyState('list', 'Список пуст', 'Добавьте песни в список «' + set.name + '» в нужном порядке.',
        h('button', { class: 'btn primary', onclick: () => { ui.picking = true; renderHome(); } }, icon('plus'), 'Добавить песни')));
      return;
    }
    const ul = h('ul', { class: 'song-list' });
    ids.forEach((id, i) => {
      const s = Store.getSong(id);
      if (!s) return;
      const li = h('li', { style: { display: 'flex', alignItems: 'center', gap: '2px' } });
      const eff = effSong(s, set);
      const item = Store.getSetItem(set.id, s.id);
      const row = songRow(eff, i, { num: true, onclick: () => openSong(s.id, { setContext: set.id }) });
      if (item.note) {
        const sub = row.querySelector('.sub');
        if (sub) sub.textContent = (sub.textContent ? sub.textContent + ' · ' : '') + item.note;
      }
      li.append(row.firstChild); // без вложенного li: длинные названия обрезаются, кнопки не уезжают (v1.2.23)
      // Тональность — сама кнопка: тап открывает настройки песни в этом списке.
      const badge = li.querySelector('.key-badge');
      if (badge) {
        // Кнопка тональности — сосед строки, а не внутри неё: вложенные
        // кнопки невалидны и тап по тональности открывал бы песню.
        const btn = h('button', {
          type: 'button', class: 'key-btn' + (Object.keys(item).length ? ' has-item' : ''),
          'aria-label': 'Тональность и заметка в списке', onclick: () => openSetItemDialog(set, s)
        }, badge.cloneNode(true));
        badge.remove();
        li.append(btn);
      }
      if (ui.setEdit) {
        li.append(h('span', { class: 'row-actions' },
          h('button', { class: 'iconbtn sm', 'aria-label': 'Выше', disabled: i === 0, onclick: () => { Store.moveInSet(set.id, id, -1); updateList(); } }, icon('chevU')),
          h('button', { class: 'iconbtn sm', 'aria-label': 'Ниже', disabled: i === ids.length - 1, onclick: () => { Store.moveInSet(set.id, id, 1); updateList(); } }, icon('chevD'))
        ));
      }
      ul.append(li);
    });
    wrap.append(ul);
    wrap.append(h('button', { class: 'add-row', onclick: () => { ui.picking = true; ui.query = ''; ui.setEdit = false; renderHome(); } },
      icon('plus'), 'Добавить песни в список'));
  }
  function renderHomeHeaderCounts() { /* счётчики в шапке не критичны при выборе */ }

  function startSetPlayback(set) {
    if (!set.songIds.length) return;
    const first = set.songIds[0];
    openSong(first, { setContext: set.id, stage: true });
  }

  function promptNewSet() {
    const input = h('input', { type: 'text', placeholder: 'Например: Воскресное служение', maxlength: 60 });
    const dateInp = h('input', { type: 'date' });
    openDialog('Новый список на служение', [
      h('label', { class: 'field' }, h('span', null, 'Название'), input),
      h('label', { class: 'field' }, h('span', null, 'Дата служения (необязательно)'), dateInp),
      h('div', { class: 'dialog-row' },
        h('button', { class: 'btn', onclick: closeDialog }, 'Отмена'),
        h('button', { class: 'btn primary', onclick: () => {
          const name = input.value.trim() || 'Служение';
          const set = Store.addSet(name, dateInp.value);
          ui.setId = set.id; ui.tab = 'sets'; ui.picking = true; ui.query = '';
          closeDialog(); renderHome();
        } }, 'Создать и выбрать песни')
      )
    ]);
    setTimeout(() => input.focus(), 50);
  }

  // Дата служения у списка: календарь и быстрые кнопки «Сегодня», «В воскресенье», «Без даты».
  function nextSundayStr() {
    const d = new Date();
    d.setDate(d.getDate() + ((7 - d.getDay()) % 7 || 7));
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function openSetDateDialog(set) {
    const cur = Store.getSet(set.id) || set;
    const inp = h('input', { type: 'date', value: cur.date || '' });
    openDialog('Дата служения', [
      h('p', { class: 'wn-lead' }, cur.name),
      h('label', { class: 'field' }, h('span', null, 'Дата'), inp),
      h('div', { class: 'chip-row' },
        h('button', { class: 'pill', type: 'button', onclick: () => { inp.value = todayStr(); } }, 'Сегодня'),
        h('button', { class: 'pill', type: 'button', onclick: () => { inp.value = nextSundayStr(); } }, 'В воскресенье'),
        h('button', { class: 'pill', type: 'button', onclick: () => { inp.value = ''; } }, 'Без даты')),
      h('div', { class: 'dialog-row' },
        h('button', { class: 'btn', onclick: closeDialog }, 'Отмена'),
        h('button', { class: 'btn primary', onclick: () => {
          const v = /^\d{4}-\d{2}-\d{2}$/.test(inp.value) ? inp.value : '';
          Store.setSetDate(cur.id, v);
          closeDialog(); renderHome();
          toast(v ? 'Служение: ' + fmtLong(v) : 'Дата служения убрана');
        } }, icon('check'), 'Сохранить'))
    ]);
  }

  // ============================================================ «Поделиться списком» (ссылка без сервера)
  let shareHashPending = false; // открыта шторка «Список из ссылки» — при закрытии убрать #set=… из адреса
  function shareNorm(s) { return String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim(); }
  function findSongByTitleAuthor(title, author) {
    const t = shareNorm(title), a = shareNorm(author);
    return Store.get().songs.find(s => shareNorm(s.title) === t && shareNorm(s.author) === a) || null;
  }
  function clearShareHash() {
    if (!/^#set=/.test(location.hash || '')) return;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { location.hash = ''; }
  }
  async function shareSet(set) {
    const songs = set.songIds.map(id => Store.getSong(id)).filter(Boolean);
    if (!songs.length) { toast('В списке нет песен'); return; }
    if (!window.SetShare) { toast('Не удалось создать ссылку'); return; }
    let token;
    const entries = songs.map(song => ({ song: song, item: Store.getSetItem(set.id, song.id) }));
    try { token = await SetShare.encode(SetShare.buildPayload(set.name, entries)); } catch (e) { token = ''; }
    if (!token) { toast('Не удалось создать ссылку'); return; }
    const url = location.origin + location.pathname + '#set=' + token;
    openShareDialog(set.name, songs.length, url);
  }
  function openShareDialog(name, count, url) {
    const ta = h('textarea', { class: 'share-link', readonly: 'readonly', rows: 3, spellcheck: 'false', onfocus: (e) => { try { e.target.select(); } catch (err) {} } });
    ta.value = url;
    const copy = async () => {
      let ok = false;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(url); ok = true; }
      } catch (e) { ok = false; }
      if (!ok) {
        try { ta.focus(); ta.select(); ok = document.execCommand && document.execCommand('copy'); } catch (e) { ok = false; }
      }
      toast(ok ? 'Ссылка скопирована' : 'Скопируйте ссылку из поля');
    };
    const nodes = [
      h('p', { class: 'share-lead' }, 'Список «' + name + '» · ' + count + ' ' + plural(count, 'песня', 'песни', 'песен') + ' с тональностями, аранжировками и подсказками этого служения. Откройте ссылку на другом устройстве — Пюпитр предложит добавить список.'),
      h('label', { class: 'field' }, h('span', null, 'Ссылка на список'), ta),
      h('div', { class: 'dialog-row' },
        h('button', { class: 'btn', onclick: closeDialog }, 'Закрыть'),
        typeof navigator.share === 'function' ? h('button', { class: 'btn', onclick: () => {
          try {
            const p = navigator.share({ title: 'Список «' + name + '» — Пюпитр', url: url });
            if (p && p.catch) p.catch(() => {});
          } catch (e) {}
        } }, 'Поделиться…') : null,
        h('button', { class: 'btn primary', onclick: copy }, icon('clipboard'), 'Скопировать ссылку')
      )
    ];
    openDialog('Поделиться ссылкой', nodes);
  }
  async function checkShareHash() {
    const m = /^#set=(.+)$/.exec(location.hash || '');
    if (!m) return;
    if (shareHashPending) return;
    let payload = null;
    try { payload = await SetShare.decode(decodeURIComponent(m[1])); } catch (e) { payload = null; }
    if (!payload || !payload.s.length) {
      clearShareHash();
      toast('Ссылка на список повреждена или не подходит');
      return;
    }
    openImportShareDialog(payload);
  }
  function openImportShareDialog(payload) {
    shareHashPending = true;
    const total = payload.s.length;
    const fresh = payload.s.filter(x => !findSongByTitleAuthor(x.title, x.author));
    const already = total - fresh.length;
    const list = h('ul', { class: 'share-list' });
    payload.s.slice(0, 10).forEach(x => list.append(h('li', null, x.title + (x.currentKey ? ' · ' + x.currentKey : '') + (x.setNote ? ' · ' + x.setNote : ''))));
    if (total > 10) list.append(h('li', { class: 'share-more' }, '… и ещё ' + (total - 10)));
    const name = payload.n || 'Список из ссылки';
    let note;
    if (!fresh.length) note = 'Все эти песни уже есть в вашей библиотеке — добавим только список.';
    else if (already) note = 'Уже есть в библиотеке: ' + already + ' — их не будем дублировать. Новых песен: ' + fresh.length + '.';
    else note = 'Песни добавятся в вашу библиотеку и в список «' + name + '» в этом порядке.';
    openDialog('Список из ссылки', [
      h('p', { class: 'share-lead' }, '«' + name + '» · ' + total + ' ' + plural(total, 'песня', 'песни', 'песен')),
      list,
      h('p', { class: 'share-note' }, note),
      h('div', { class: 'dialog-row' },
        h('button', { class: 'btn', onclick: () => { closeDialog(); toast('Список не добавлен'); } }, 'Не добавлять'),
        h('button', { class: 'btn primary', onclick: () => addSongsFromShare(payload) }, fresh.length ? 'Добавить песни в библиотеку' : 'Добавить список')
      )
    ]);
  }
  function addSongsFromShare(payload) {
    const st = Store.get();
    const ids = [];
    let added = 0;
    const items = {};
    for (const x of payload.s) {
      let s = findSongByTitleAuthor(x.title, x.author);
      if (!s) {
        s = Store.addSong({
          title: x.title, author: x.author, key: x.key, currentKey: x.currentKey || x.key,
          capo: x.capo || 0, tempo: x.tempo || 0, timeSig: x.timeSig || '', strum: x.strum || '',
          notes: x.notes || '', body: x.body, tags: x.tags,
          arrangements: x.arrangements || [], mainArr: x.mainArr || '', lineCues: x.lineCues || []
        });
        added++;
      }
      ids.push(s.id);
      // Тональность/капо/темп/заметка именно этого служения — в список, библиотеку не переписываем.
      const item = {};
      const effKey = Chords.normalizeKey(x.currentKey);
      if (effKey && effKey !== Chords.normalizeKey(s.currentKey)) item.key = effKey;
      if (Number(x.capo) !== (Number(s.capo) || 0)) item.capo = Number(x.capo) || 0;
      if (x.tempo && Number(x.tempo) !== (Number(s.tempo) || 0)) item.tempo = Number(x.tempo);
      if (x.setNote) item.note = x.setNote;
      const arrId = x.setArrId && (s.arrangements || []).some(a => a.id === x.setArrId) ? x.setArrId : '';
      if (arrId) item.arrId = arrId;
      if (Object.keys(item).length) items[s.id] = item;
    }
    const base = payload.n || 'Список из ссылки';
    let set = st.sets.find(z => shareNorm(z.name) === shareNorm(base) && ids.every(id => z.songIds.includes(id)));
    const reused = !!set;
    if (!set) {
      let nm = base, k = 2;
      while (st.sets.some(z => shareNorm(z.name) === shareNorm(nm))) nm = base + ' (' + (k++) + ')';
      set = Store.addSet(nm);
      for (const id of ids) Store.addToSet(set.id, id);
    }
    for (const id of Object.keys(items)) Store.updateSetItem(set.id, id, items[id]);
    Store.saveNow();
    closeDialog();
    ui.tab = 'sets'; ui.setId = set.id; ui.picking = false; ui.query = '';
    renderHome();
    if (added) toast('Добавлено новых песен: ' + added);
    else if (reused) toast('Этот список уже есть — открыли его');
    else toast('Песни уже были в библиотеке — список добавлен');
  }

  // ============================================================ диалоги
  function openDialog(title, nodes) {
    const overlay = $('#overlay'), dialog = $('#dialog');
    const oldToast = $('.toast'); if (oldToast) oldToast.remove();
    clear(dialog);
    dialog.setAttribute('aria-label', title);
    const grip = h('div', { class: 'grip', 'aria-hidden': 'true' });
    dialog.append(grip, h('h2', null, title));
    for (const n of nodes) if (n) dialog.append(n);
    overlay.hidden = false;
    dialog.scrollTop = 0;
    // Шторка закрывается тапом вне её и свайпом вниз за ручку/заголовок,
    // как в нативных приложениях. Escape обрабатывает общий keydown.
    overlay.onclick = (e) => { if (e.target === overlay) closeDialog(); };
    let y0 = null;
    const swipeStart = (e) => { y0 = e.touches[0].clientY; };
    const swipeEnd = (e) => {
      if (y0 === null) return;
      const dy = e.changedTouches[0].clientY - y0;
      y0 = null;
      if (dy > 64) closeDialog();
    };
    grip.ontouchstart = swipeStart; grip.ontouchend = swipeEnd;
    const head = dialog.querySelector('h2');
    if (head) { head.ontouchstart = swipeStart; head.ontouchend = swipeEnd; }
  }
  function closeDialog() {
    const overlay = $('#overlay');
    if (overlay) overlay.hidden = true;
    clear($('#dialog'));
    soundDialogRefresh = null;
    if (shareHashPending) { shareHashPending = false; clearShareHash(); }
  }
  function confirmDialog(title, text, yesLabel, onYes, danger) {
    openDialog(title, [
      text ? h('p', { style: { margin: '0 0 4px', color: 'var(--text-2)', lineHeight: '1.5' } }, text) : null,
      h('div', { class: 'dialog-row' },
        h('button', { class: 'btn', onclick: closeDialog }, 'Отмена'),
        h('button', { class: 'btn ' + (danger ? 'danger' : 'primary'), onclick: () => { closeDialog(); onYes(); } }, yesLabel || 'OK')
      )
    ]);
  }
  function promptText(title, label, value, onOk, okLabel) {
    const input = h('input', { type: 'text', value: value || '', maxlength: 80 });
    openDialog(title, [
      h('label', { class: 'field' }, h('span', null, label), input),
      h('div', { class: 'dialog-row' },
        h('button', { class: 'btn', onclick: closeDialog }, 'Отмена'),
        h('button', { class: 'btn primary', onclick: () => { const v = input.value.trim(); if (!v) { input.focus(); return; } closeDialog(); onOk(v); } }, okLabel || 'Сохранить')
      )
    ]);
    setTimeout(() => input.focus(), 50);
  }

  // ============================================================ меню главного экрана
  function menuItem(iconName, label, fn, cls) {
    return h('button', { class: 'menu-item ' + (cls || ''), onclick: () => { closeDialog(); fn(); } }, icon(iconName), label);
  }

  // Строка сгруппированного меню: значок, заголовок, подпись и шеврон справа.
  // opts: { chev:false } — без шеврона; { mark:'check' } — своя отметка справа; { cls:'danger' }.
  function menuRow(iconName, title, sub, fn, opts) {
    opts = opts || {};
    let mark = null;
    if (opts.mark) { mark = icon(opts.mark); mark.classList.add('mi-check'); }
    else if (opts.chev !== false) { mark = icon('chevR'); mark.classList.add('mi-chev'); }
    const dot = opts.dot ? h('span', { class: 'mi-dot', 'aria-hidden': 'true' }) : null;
    return h('button', { class: 'menu-item' + (opts.cls ? ' ' + opts.cls : ''), onclick: () => { closeDialog(); fn(); } },
      iconName ? icon(iconName) : null,
      h('span', { class: 'mi-main' }, h('b', null, title), sub ? h('span', { class: 'mi-sub' }, sub) : null),
      dot, mark);
  }

  // Группа строк в шторке: необязательный заголовок и карточка со строками.
  function menuGroup(title, rows) {
    return h('div', { class: 'menu-group' },
      title ? h('div', { class: 'menu-sec' }, title) : null,
      h('div', { class: 'menu-card' }, rows));
  }

  function openAbout() {
    openDialog('О приложении', [
      h('p', { style: { color: 'var(--text-2)', lineHeight: 1.55, margin: '0 0 8px' } }, 'Пюпитр — простой песенник для церковной группы прославления: слова крупно, аккорды над словами, тональность и капо, списки на служение и режим сцены.'),
      h('p', { style: { color: 'var(--text-2)', lineHeight: 1.55, margin: '0 0 8px' } }, 'Аккорды записываются в русской нотации: H — си, B — си-бемоль (Bb). Английская нотация (B — си) включается в настройках, в «Дополнительно», или при вставке текста.'),
      h('p', { style: { color: 'var(--muted)', fontSize: '14px', margin: 0 } }, 'Версия 1.5.0 · работает офлайн, данные хранятся только на этом устройстве.')
    ]);
  }

  function openHelp() {
    openDialog('Песня с HolyChords', [
      h('div', { class: 'note' },
        h('b', null, 'Как перенести песню:'),
        h('ol', null,
          h('li', null, 'Откройте holychords.pro и найдите песню.'),
          h('li', null, 'Нажмите кнопку «Скопировать текст» над песней (значок двух листов).'),
          h('li', null, 'Вернитесь в Пюпитр, нажмите «Добавить» и вставьте текст в поле.'),
          h('li', null, 'Нажмите «Разобрать» — куплеты, припев и аккорды определятся сами.')
        )
      ),
      h('p', { style: { color: 'var(--muted)', fontSize: '13.5px', lineHeight: '1.5', margin: '0 0 8px' } },
        'Автоматическая загрузка по ссылке не используется: сайт HolyChords запрещает копирование, а сервер отдаёт аккорды только авторизованным. Поэтому перенос — копипастом, зато работает всегда.'),
      h('div', { class: 'dialog-row' },
        h('button', { class: 'btn', onclick: closeDialog }, 'Понятно'),
        h('button', { class: 'btn primary', onclick: () => { closeDialog(); window.open('https://holychords.pro/', '_blank', 'noopener,noreferrer'); } }, icon('link'), 'Открыть HolyChords')
      )
    ]);
  }

  function exportLibrary() {
    download('pyupitr-backup-' + new Date().toISOString().slice(0, 10) + '.json', Store.exportData(), 'application/json');
    S().lastBackupAt = Date.now(); Store.saveNow();
    toast('Копия библиотеки сохранена');
  }

  function importLibrary() {
    const input = $('#file-input');
    input.value = '';
    input.onchange = () => {
      const file = input.files && input.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        let obj;
        try { obj = JSON.parse(String(reader.result)); } catch (e) { toast('Не удалось прочитать файл'); return; }
        if (!obj || !Array.isArray(obj.songs)) { toast('Это не файл библиотеки Пюпитра'); return; }
        openDialog('Импорт библиотеки', [
          h('p', { style: { color: 'var(--text-2)', margin: '0 0 4px' } }, 'В файле песен: ' + obj.songs.length + '.'),
          h('div', { class: 'dialog-row' },
            h('button', { class: 'btn', onclick: closeDialog }, 'Отмена'),
            h('button', { class: 'btn', onclick: () => { closeDialog(); Store.importData(obj, 'merge'); renderHome(); toast('Песни добавлены в библиотеку'); } }, 'Добавить к текущим'),
            h('button', { class: 'btn primary', onclick: () => { closeDialog(); Store.importData(obj, 'replace'); renderHome(); toast('Библиотека заменена'); } }, 'Заменить всё')
          )
        ]);
      };
      reader.readAsText(file);
    };
    input.click();
  }

  function doInstall() {
    const p = ui.installPrompt;
    if (!p) return;
    p.prompt();
    p.userChoice && p.userChoice.then(() => { ui.installPrompt = null; }).catch(() => {});
    ui.installPrompt = null;
  }

  // ============================================================ настройки
  // Спокойные группы строк (как в системных настройках): подпись и короткая
  // подсказка слева, переключатель справа; широкие переключатели — на всю строку.
  // ============================================================ профили чтения
  // Профиль — набор значений по умолчанию (режим, шрифт, подсказки). Выбор профиля применяет их к настройкам,
  // дальше каждую настройку можно поменять вручную; выбор профиля ничего не блокирует.
  const PROFILES = [
    ['vocal', 'Вокал', 'Только слова, крупно, структура и подсказки'],
    ['musician', 'Гитара', 'Аккорды с капо и подсказки'],
    ['keys', 'Клавиши', 'Аккорды в звучащей тональности'],
    ['drums', 'Барабаны', 'Структура, темп и подсказки крупно'],
    ['bass', 'Бас', 'Аккорды; партия «Бас», если она есть'],
    ['media', 'Медиа', 'Структура и порядок слайдов'],
    ['universal', 'Обычный', 'Слова, обычный шрифт, подсказки']
  ];
  const PROFILE_DEFAULTS = {
    universal: { mode: 'words', wordsFont: 30, chordFont: 19, showCues: true, showSections: true, perPage: 'auto', autoscroll: 2 },
    vocal: { mode: 'words', wordsFont: 38, chordFont: 19, showCues: true, showSections: true, perPage: 'auto', autoscroll: 2 },
    musician: { mode: 'chords', wordsFont: 30, chordFont: 19, showCues: true, showSections: true, perPage: 'auto', autoscroll: 2 },
    keys: { mode: 'chords', wordsFont: 30, chordFont: 20, showCues: true, showSections: true, perPage: 'auto', autoscroll: 2 },
    drums: { mode: 'structure', wordsFont: 34, chordFont: 19, showCues: true, showSections: true, perPage: 'auto', autoscroll: 2 },
    bass: { mode: 'chords', wordsFont: 30, chordFont: 19, showCues: true, showSections: true, perPage: 'auto', autoscroll: 2 },
    media: { mode: 'structure', wordsFont: 32, chordFont: 19, showCues: true, showSections: true, perPage: 'auto', autoscroll: 2 }
  };
  function profileName(id) { const p = PROFILES.find(x => x[0] === id); return p ? p[1] : 'Обычный'; }
  function applyProfile(id) {
    const d = PROFILE_DEFAULTS[id];
    if (!d) return false;
    const s = S();
    s.profile = id;
    Object.assign(s, d);
    Store.saveNow();
    // Роль меняется на месте: песня и позиция не сбрасываются.
    if (ui.layer && ui.layer.type === 'song') { ui.mode = d.mode; ui.partId = null; }
    return true;
  }
  // «Что нового»: короткий список того, что добавили в последних версиях (новые сверху).
  // Точка на кнопке настроек горит, пока владелец не открыл этот список в текущей версии
  // (settings.whatsNewSeen хранит последнюю просмотренную версию).
  const WHATS_NEW = [
    { v: '1.5.0', d: '28 декабря', items: ['По мотивам лучших приложений для команд: вид аккордов буквами, ступенями (1, 4, 5, 6m) или простые без надстроек; аппликатуры аккордов на пианино и гитаре; избранное со звёздочкой и фильтром; версии песни на других языках одним нажатием; импорт нескольких файлов сразу и песен OpenSong; «Как пользоваться» с поиском в настройках → «Помощь»; отчёт «что играли» для CCLI в настройках → «Данные»; дата служения у списка.'] },
    { v: '1.4.0', d: '28 декабря', items: ['Спокойный интерфейс: один главный сценарий на экран, редкое спрятано в шторки «Ещё» и «Инструменты», настройки сгруппированы по смыслу, все кнопки не меньше 44px. При первом запуске приложение спрашивает вашу роль. Выход со сцены теперь с подтверждением — случайный тап не уведёт посреди песни.'] },
    { v: '1.3.0', d: '28 декабря', items: ['Роли команды (вокал, гитара, клавиши, барабаны, бас, медиа): у каждого свой вид песни и сцены. Сцена идёт по шагам аранжировки — текущая секция крупно, следующая видна заранее. В списке служения тональность, капо и темп можно задать только на это воскресенье. Добавление песни в 3 шага, презентация для ProPresenter (.pro6) с группами Verse/Chorus.'] },
    { v: '1.2.32', d: '28 декабря', items: ['Примеры песен: настройки → «Данные» → «Добавить примеры песен» — три песни-образца (аккорды и структура, каподастр и бой, табы) появляются в библиотеке; повторное нажатие не создаёт дублей.'] },
    { v: '1.2.31', d: '28 декабря', items: ['Планирование служений: у списка на служение появилась дата — «Дата служения» под кнопками списка, быстрые кнопки «Сегодня» и «В воскресенье»; дата с днём недели видна в списке и в чипах, прошедшие дни помечаются.'] },
    { v: '1.2.30', d: '28 декабря', items: ['Аппликатуры аккордов для гитары: переключатель «Пианино / Гитара» — схема ладов с точками, открытыми и заглушёнными струнами.'] },
    { v: '1.2.29', d: '28 декабря', items: ['«Как пользоваться»: короткие подсказки по всем экранам приложения с поиском по словам.'] },
    { v: '1.2.28', d: '28 декабря', items: ['Заметка к песне: короткая заметка показывается под панелью песни.'] },
    { v: '1.2.27', d: '28 декабря', items: ['Аппликатуры аккордов: мини-клавиатура пианино и ноты для каждого аккорда песни.'] },
    { v: '1.2.26', d: '28 декабря', items: ['Ступени (Nashville): аккорды цифрами 1, 4, 5, 6m вместо букв.'] },
    { v: '1.2.25', d: '28 декабря', items: ['«Что нового»: этот список в меню ⋯ → «Что нового». Точка на кнопке меню подскажет, что появилось что-то новое.'] },
    { v: '1.2.24', d: '28 декабря', items: ['Листание с клавиатуры и ножной педали: стрелки ← → и PageUp/PageDown в «Словах». Под открытым окном клавиши больше не перелистывают песню.'] },
    { v: '1.2.23', d: '28 декабря', items: ['Починен открытый список служения: длинные названия больше не выталкивают кнопки ↑ ↓ × за край экрана.'] },
    { v: '1.2.22', d: '28 декабря', items: ['Компактная шапка песни: текст начинается выше, «Сцена» — в одном ряду с A−/A+ и «Звук», полоса партий — только если партии есть.'] },
    { v: '1.2.21', d: '28 декабря', items: ['ProPresenter: выбор аранжировки песни перед экспортом слайдов.'] },
    { v: '1.2.20', d: '28 декабря', items: ['Поиск понимает опечатки и переставленные буквы.'] },
    { v: '1.2.19', d: '28 декабря', items: ['Профили чтения: «Обычный», «Вокалист», «Музыкант», «Барабанщик», «Бас» — одним нажатием подбирают шрифт и вид экрана.'] },
    { v: '1.2.18', d: '28 декабря', items: ['Импорт ChordPro (.cho, аккорды в [квадратных скобках]) и экспорт песни в .cho.'] },
    { v: '1.2.17', d: '28 декабря', items: ['«Поделиться» списком на служение: ссылка, по которой список открывается у другого человека.'] },
    { v: '1.2.16', d: '28 декабря', items: ['Голосовой поиск песни: кнопка микрофона в строке поиска.'] },
    { v: '1.2.15', d: '28 декабря', items: ['Чипсы партий в экране песни: переключение между партиями инструментов одним касанием.'] },
    { v: '1.2.14', d: '28 декабря', items: ['Партии инструментов: у песни можно хранить отдельные партии (аккорды, текст, табулатура, заметки).'] },
    { v: '1.2.13', d: '28 декабря', items: ['«Звук» — одна кнопка в экране песни: пэд и метроном в одном окне.'] },
    { v: '1.2.12', d: '28 декабря', items: ['Метроном. Звук пэда и метронома не глушится переключателем «Без звука» на iPhone.'] },
    { v: '1.2.11', d: '28 декабря', items: ['Пэд: тихий аккордовый фон в тональности песни.'] }
  ];
  function whatsNewSeen() { return S().whatsNewSeen === WHATS_NEW[0].v; }
  function openWhatsNew() {
    const cur = WHATS_NEW[0].v;
    const nodes = [h('p', { class: 'wn-lead' }, 'Что добавили в Пюпитр за последние дни')];
    for (const g of WHATS_NEW) {
      nodes.push(h('div', { class: 'wn-row' },
        h('div', { class: 'wn-head' }, h('span', { class: 'wn-v' }, 'Версия ' + g.v), h('span', { class: 'wn-d' }, g.d)),
        g.items.map(t => h('div', { class: 'wn-item' }, t))));
    }
    openDialog('Что нового', nodes);
    if (S().whatsNewSeen !== cur) {
      S().whatsNewSeen = cur;
      Store.saveNow();
      renderHome(); // убрать точку «есть новое» с кнопки настроек
    }
  }

  function openRolePicker(onDone) {
    const cur = S().profile || 'universal';
    openDialog('Кто вы в команде?', [
      h('p', { class: 'pp-info' }, 'Один список — у каждого свой вид. Роль можно поменять в любой момент, песня не собьётся.'),
      h('div', { class: 'prof-list' }, PROFILES.map(([id, name, hint]) =>
        h('button', { type: 'button', class: 'prof-opt' + (cur === id ? ' on' : ''), 'aria-pressed': String(cur === id), onclick: () => {
          applyProfile(id); closeDialog();
          if (typeof onDone === 'function') onDone();
          else if (ui.stage.open) renderStage();
          else if (ui.layer) renderLayer(); else renderHome();
          toast('Роль: ' + name);
        } },
          h('span', { class: 'po-main' }, h('b', null, name), h('span', null, hint)),
          h('span', { class: 'po-mark' }, cur === id ? icon('check') : null))))
    ]);
  }
  function openSettings() {
    const s = S();
    // Контролы обновляются на месте, без пересборки диалога: тап — сразу виден результат.
    const seg = (options, value, onPick) => {
      const wrap = h('div', { class: 'seg' });
      options.forEach(([val, label]) => {
        const b = h('button', { type: 'button', class: String(val) === String(value) ? 'on' : '', onclick: () => {
          wrap.querySelectorAll('button').forEach(x => x.classList.remove('on'));
          b.classList.add('on');
          onPick(val);
        } }, label);
        wrap.append(b);
      });
      return wrap;
    };
    const stepper = (value, min, max, step, onChange, fmt) => {
      let v = value;
      const val = h('span', { class: 'pill val', 'aria-hidden': 'true' }, fmt ? fmt(v) : String(v));
      const bump = (d) => { v = Math.min(max, Math.max(min, v + d)); val.textContent = fmt ? fmt(v) : String(v); onChange(v); };
      return h('div', { class: 'pill-group' },
        h('button', { type: 'button', class: 'pill', 'aria-label': 'Меньше', onclick: () => bump(-step) }, '−'),
        val,
        h('button', { type: 'button', class: 'pill', 'aria-label': 'Больше', onclick: () => bump(step) }, '+'));
    };
    const row = (label, control, hint) => h('div', { class: 'set-card' },
      h('div', { class: 'sc-head' }, h('div', { class: 'sc-label' }, label),
        hint ? h('div', { class: 'sc-hint' }, hint) : null),
      h('div', { class: 'sc-ctl' }, control));
    const group = (title, rows) => h('div', { class: 'set-group' },
      h('div', { class: 'set-sec' }, title), h('div', { class: 'set-rows' }, rows));
    const example = h('div', { class: 'set-example', style: { fontSize: s.wordsFont + 'px' } },
      h('span', { class: 'se-chord', style: { fontSize: s.chordFont + 'px' } }, 'Am'), 'Слава Тебе');
    const paintExample = () => {
      example.style.fontSize = s.wordsFont + 'px';
      example.querySelector('.se-chord').style.fontSize = s.chordFont + 'px';
    };
    const backupSub = s.lastBackupAt
      ? 'Последняя копия: ' + fmtRel(new Date(s.lastBackupAt).toISOString().slice(0, 10))
      : 'Копии ещё не было — сделайте, чтобы не потерять песни';
    openDialog('Настройки', [
      group('Роль в команде', [
        menuRow('eye', 'Роль: ' + profileName(s.profile || 'universal'),
          (PROFILES.find(x => x[0] === (s.profile || 'universal')) || [])[2] || 'Что вы видите в песне и на сцене',
          () => openRolePicker(openSettings))
      ]),
      group('Вид', [
        row('Тема', seg([['night', 'Тёмная'], ['day', 'Светлая']], s.theme, v => { s.theme = v; Store.saveNow(); applyTheme(); }),
          'Тёмная — для сцены, светлая — как бумага'),
        row('Что показывать', seg([['words', 'Слова'], ['chords', 'Аккорды'], ['structure', 'Структура']], s.mode, v => { s.mode = v; Store.saveNow(); }),
          'Структура — без аккордов: секции, темп, подсказки'),
        row('Шрифт слов', stepper(s.wordsFont, 18, 72, 2, v => { s.wordsFont = v; Store.saveNow(); paintExample(); })),
        row('Шрифт аккордов', stepper(s.chordFont, 13, 34, 1, v => { s.chordFont = v; Store.saveNow(); paintExample(); })),
        h('div', { class: 'set-example-wrap' }, h('div', { class: 'sc-hint' }, 'Пример:'), example),
        row('Подсказки', switchBtn(s.showCues !== false, v => { s.showCues = v; Store.saveNow(); }, 'Показывать подсказки'),
          '«Тихо», «все вместе», метки строк'),
        row('Вид аккордов', seg(CHORD_MODES, s.chordMode || (s.chordDeg ? 'degrees' : 'letters'),
          v => { s.chordMode = v; s.chordDeg = v === 'degrees'; Store.saveNow(); }),
          'Ступени — 1, 4, 5, 6m вместо букв. Простые — без надстроек: Am7 станет Am')
      ]),
      group('Сцена и чтение', [
        row('Куплетов на экране', seg([[1, '1'], [2, '2'], [3, '3'], ['auto', 'Авто']], s.perPage, v => { s.perPage = v === 'auto' ? 'auto' : Number(v); Store.saveNow(); })),
        row('Авто-переход страниц', seg([[0, 'Выкл'], [10, '10 с'], [20, '20 с'], [30, '30 с']], Number(s.autoNext) || 0, v => { s.autoNext = Number(v) || 0; Store.saveNow(); })),
        row('Скорость автопрокрутки', stepper(s.autoscroll, 1, 6, 1, v => { s.autoscroll = v; Store.saveNow(); }, v => '×' + v)),
        row('Названия секций', switchBtn(s.showSections !== false, v => { s.showSections = v; Store.saveNow(); }, 'Показывать названия секций'))
      ]),
      group('Звук', [
        row('Громкость пэда', stepper(Math.round(padVolume() * 100), 0, 100, 10, v => { s.padVolume = v; Store.saveNow(); applyPadVolume(); })),
        row('Громкость метронома', stepper(Math.round(metVolume() * 100), 0, 100, 10, v => { s.metVolume = v; Store.saveNow(); }))
      ]),
      group('Данные', [
        menuRow('download', 'Сделать копию библиотеки', backupSub, () => { exportLibrary(); }, { chev: false }),
        menuRow('upload', 'Восстановить из копии', 'Добавить или заменить песни из файла', importLibrary, { chev: false }),
        menuRow('upload', 'Добавить песню из файла', 'Файлы .cho, .txt, OpenSong — можно несколько', importSongFileFromMenu, { chev: false }),
        menuRow('history', 'Отчёт: что играли', 'Список для CCLI и учёта — файлом', openPlayedReport, { chev: false }),
        menuRow('music', 'Добавить примеры песен', 'Три песни-образца: аккорды, каподастр, табы', addDemoSongsFromMenu, { chev: false })
      ]),
      group('Помощь', [
        ui.installPrompt ? menuRow('plus', 'Установить приложение на телефон', 'Ярлык на главном экране', doInstall, { chev: false }) : null,
        menuRow('info', 'Что нового', 'Версия ' + WHATS_NEW[0].v + ' — что добавили', openWhatsNew, { dot: !whatsNewSeen() }),
        menuRow('info', 'Как пользоваться', 'Короткие подсказки по всем экранам', openGuide),
        menuRow('info', 'Как добавить песню с HolyChords', 'Скопировать текст и вставить', openHelp),
        menuRow('info', 'О приложении', 'Версия 1.5.0', openAbout)
      ].filter(Boolean)),
      h('details', { class: 'set-more' },
        h('summary', null, 'Дополнительно'),
        group('Нотация', [
          row('Буква B', seg([['ru', 'си-бемоль'], ['en', 'си']], s.bLetter === 'en' ? 'en' : 'ru', v => { s.bLetter = v; Store.saveNow(); }),
            'Русская нотация: B = си-бемоль, H = си. Если в тексте есть и B, и H — всегда русская')
        ])),
      h('div', { class: 'dialog-row' }, h('button', { class: 'btn primary', onclick: () => { closeDialog(); if (ui.layer) renderLayer(); else renderHome(); } }, 'Готово'))
    ]);
  }

  // ============================================================ контекст аккордов
  // Песня как она звучит в конкретном списке служения: тональность/капо/темп списка
  // перекрывают библиотечные, сама песня не меняется. set не задан — берём текущий контекст.
  function effItem(song, set) {
    const st = set || setContextSet();
    if (!st || !song || !st.songIds.includes(song.id)) return {};
    return Store.getSetItem(st.id, song.id) || {};
  }
  function effSong(song, set) {
    if (!song) return song;
    const item = effItem(song, set);
    if (!Object.keys(item).length) return song;
    const out = Object.assign({}, song);
    if (item.key) out.currentKey = item.key;
    if (item.capo !== undefined) out.capo = item.capo;
    if (item.tempo) out.tempo = item.tempo;
    out._setNote = item.note || '';
    out._setArrId = item.arrId || '';
    return out;
  }
  function makeCtx(song, set) {
    const eff = effSong(song, set);
    const original = Chords.normalizeKey(song.key) || '';
    const current = Chords.normalizeKey(eff.currentKey) || original;
    const capo = Number(eff.capo) || 0;
    const shapes = capo ? Chords.capoKey(current, capo) : current;
    let steps = 0, flats = false;
    if (original && shapes && Chords.pitch(original) !== null && Chords.pitch(shapes) !== null) {
      steps = ((Chords.pitch(shapes) - Chords.pitch(original)) % 12 + 12) % 12;
      flats = Chords.FLAT_KEYS.has(shapes);
    }
    return { original, current, capo, shapes, steps, flats, tempo: Number(eff.tempo) || 0, setNote: eff._setNote || '', showSections: !!S().showSections, showCues: S().showCues !== false, lineCues: lineCueMap(song) };
  }
  function chordName(token, ctx) {
    let name = (!ctx || !ctx.steps) ? Chords.normalizeChord(token) : Chords.shift(token, ctx.steps, ctx.flats);
    const mode = S().chordMode || (S().chordDeg ? 'degrees' : 'letters');
    if (mode === 'degrees') {
      // Ступени (Nashville): 1, 4, 5, 6m… относительно тональности показанных аккордов
      // (с каподастром — относительно тональности аппликатур). Без тональности остаются буквы.
      const key = ctx ? (ctx.shapes || ctx.current || '') : '';
      if (key && Chords.pitch(key) !== null) return Chords.degreeChord(name, key);
    } else if (mode === 'simple') {
      name = Chords.simplify(name);
    }
    return name;
  }
  const CHORD_MODES = [['letters', 'Буквами'], ['degrees', 'Ступенями'], ['simple', 'Простые']];
  function chordModeLabel() {
    const m = S().chordMode || (S().chordDeg ? 'degrees' : 'letters');
    return (CHORD_MODES.find(x => x[0] === m) || CHORD_MODES[0])[1];
  }

  // ============================================================ отрисовка песни
  // Ритмические пометки строки аккордов («%», «|», «:», «x2»…) — не аккорды над словами:
  // для такой пары строка аккордов рисуется отдельно сверху (см. buildSectionNode).
  function pairHasRhythm(block) {
    return Parser.alignChords(block.chords || '', block.text, block.trail, block.trailGap).rhythm.length > 0;
  }

  function buildPairNode(block, ctx, withChords) {
    if (!withChords) {
      return h('div', { class: 'line plain' }, block.text);
    }
    const al = Parser.alignChords(block.chords || '', block.text, block.trail, block.trailGap);
    const words = al.words;
    const line = h('div', { class: 'line' });
    if (!words.length) {
      line.classList.add('plain');
      line.textContent = block.text;
      return line;
    }
    for (const w of words) {
      const cs = h('span', { class: 'cs' });
      const marks = w.marks || [];
      if (w.chords.length || marks.length) {
        line.classList.add('has-ch');
        for (const c of w.chords) cs.append(h('span', { class: 'c' }, chordName(c, ctx)));
        for (const mk of marks) cs.append(h('span', { class: 'c nc' }, mk)); // «N.C.» — тихая метка, не аккорд
      } else cs.append(h('span', { class: 'c ph' }, '\u00a0'));
      line.append(h('span', { class: 'w' }, cs, h('span', { class: 't' }, w.word)));
    }
    // Хвостовые аккорды (правее последнего слова с зазором ≥3 пробела): после слова, не над ним
    for (const c of (al.trailing || [])) {
      const nc = /^N\.?\s?C\.?$/i.test(c);
      line.classList.add('has-ch');
      line.append(h('span', { class: 'w tail' },
        h('span', { class: 'cs' }, h('span', { class: 'c' + (nc ? ' nc' : '') }, nc ? c : chordName(c, ctx))),
        h('span', { class: 't' }, '\u00a0')));
    }
    return line;
  }

  function buildChordLineNode(chordsLine, ctx) {
    const tokens = Parser.chordLineTokens(chordsLine) || [];
    const line = h('div', { class: 'line chordline' });
    if (!tokens.length) { line.textContent = chordsLine; return line; }
    for (const t of tokens) {
      if (t.mark) line.append(h('span', { class: 'mark' }, t.token));
      else line.append(h('span', { class: 'c' }, chordName(t.token, ctx)));
    }
    return line;
  }

  // Табы: в «Аккордах» — моно-строкой как есть (с горизонтальной прокруткой), в «Словах» и на сцене скрыты.
  function buildTabsNode(text) {
    return h('div', { class: 'line tabs' }, text);
  }

  function buildSectionNode(section, ctx, withChords, secIndex) {
    if (!withChords && !section.blocks.some(b => (b.type === 'pair' || b.type === 'lyric') && String(b.text || '').trim())) return null;
    const sec = h('section', { class: 'sec' });
    if (section.title && ctx.showSections) sec.append(h('h3', { class: 'sec-title' }, section.title));
    let li = 0; // номер текстовой строки в секции (для меток строк)
    for (const b of section.blocks) {
      if (b.type === 'blank') { sec.append(h('div', { class: 'blank' })); continue; }
      if (b.type === 'chord') { if (withChords) sec.append(buildChordLineNode(b.chords, ctx)); continue; }
      if (b.type === 'tabs') { if (withChords) sec.append(buildTabsNode(b.text)); continue; }
      if (b.type === 'note') { if (withChords) sec.append(h('div', { class: 'line lnote' }, b.text)); continue; }
      let node = null;
      if (b.type === 'pair') {
        if (withChords && pairHasRhythm(b)) {
          // «%», «|», «F   %   C   %», «| F | C | G |» — сначала строка аккордов как есть, потом слова
          const chordSrc = [b.chords, b.trail].filter(Boolean).join('  ');
          sec.append(buildChordLineNode(chordSrc, ctx));
          node = h('div', { class: 'line plain' }, b.text);
        } else node = buildPairNode(b, ctx, withChords);
      }
      else if (b.type === 'lyric') node = h('div', { class: 'line plain' }, b.text);
      if (!node) continue;
      if (ctx.showCues !== false && ctx.lineCues && secIndex !== undefined) {
        const cue = ctx.lineCues.get(secIndex + ':' + li);
        const mark = cue ? cueMark(cue.k, cue) : null;
        if (mark) { node.classList.add('has-cue'); node.prepend(mark); }
      }
      li++;
      sec.append(node);
    }
    return sec;
  }

  function buildAllSections(song, ctx, withChords) {
    let sections;
    try { sections = Parser.parseBody(song.body).sections; } catch (e) { sections = []; }
    return sections.map((sec, i) => buildSectionNode(sec, ctx, withChords, i)).filter(Boolean);
  }

  // ============================================================ экран песни
  function openSong(id, opts) {
    opts = opts || {};
    const song = Store.getSong(id);
    if (!song) { toast('Песня не найдена'); return; }
    stopAutoscroll();
    ui.layer = { type: 'song', songId: id };
    ui.mode = ['chords', 'structure'].includes(S().mode) ? S().mode : 'words';
    ui.page = 0; ui.pages = 1;
    ui.partId = null;
    ui.jumpStep = opts.step != null ? opts.step : null;
    ui.setContext = opts.setContext || null;
    // Профиль «Бас»: если у песни есть партия «Бас» с текстом — открываем её сразу (чип «Песня» вернёт к аккордам).
    if ((S().profile || 'universal') === 'bass') {
      const bp = (song.parts || []).find(p => /бас|bass/i.test(String(p.instrument || '')) && String(p.body || '').trim());
      if (bp) ui.partId = bp.id;
    }
    renderLayer();
    if (opts.stage) setTimeout(() => openStage(), 60);
  }

  function currentLayerSong() {
    if (!ui.layer || ui.layer.type !== 'song') return null;
    return Store.getSong(ui.layer.songId);
  }

  function setContextSet() {
    if (!ui.setContext) return null;
    const set = Store.getSet(ui.setContext);
    if (!set) return null;
    return set;
  }

  function renderLayer() {
    const layerRoot = $('#layer');
    if (!layerRoot) return;
    clearAutoNext();
    stopAutoscroll();
    stopDictation();
    // музыка играет, пока открыта та же песня (переключение «Слова»/«Аккорды» её не останавливает)
    if (!(ui.layer && ui.layer.type === 'song' && AP.songId === ui.layer.songId)) stopAudio();
    // пэд звучит, пока открыта та же песня (листание и «Слова»/«Аккорды» его не трогают), при выходе — стоп
    if (!(ui.layer && ui.layer.type === 'song' && PAD.songId === ui.layer.songId)) stopPad(true);
    if (!(ui.layer && ui.layer.type === 'song' && MET.songId === ui.layer.songId)) stopMet(true);
    Wake.release();
    clear(layerRoot);
    const layer = ui.layer;
    if (!layer) return;
    if (layer.type === 'song') renderSongScreen(layerRoot, layer.songId);
    else if (layer.type === 'struct') renderStructureScreen(layerRoot, layer);
    else if (layer.type === 'roadmap') renderRoadmapScreen(layerRoot, layer);
    else if (layer.type === 'add' || layer.type === 'edit') renderEditorScreen(layerRoot, layer);
  }

  function closeLayer() {
    clearAutoNext();
    stopAutoscroll();
    Wake.release();
    closeStage(true);
    ui.layer = null;
    ui.setContext = null;
    renderLayer();
    renderHome();
  }

  // ============================================================ аудио песни (плеер)
  // song.audio = [{id, title, kind:'file'|'url', src, duration?}]; файлы — в IndexedDB (AudioLib), ссылки — как есть.
  const AUDIO_RATES = [0.75, 1, 1.25];
  const AP = { el: null, songId: null, itemId: null, objUrl: null, token: 0, pendingSeek: null, loading: false, bar: null };

  function audioRate() {
    const r = Number(S().audioRate) || 1;
    return AUDIO_RATES.indexOf(r) >= 0 ? r : 1;
  }
  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(Number(sec) || 0));
    const m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }
  function rateLabel(r) { return '×' + String(r).replace('.', ','); }
  function audioItems(song) { return song && Array.isArray(song.audio) ? song.audio : []; }
  function currentAudioItem(song) {
    const list = audioItems(song);
    if (!list.length) return null;
    if (AP.songId === song.id && AP.itemId) { const it = list.find(a => a.id === AP.itemId); if (it) return it; }
    return list[0];
  }
  // Отпустить звук: пауза, освободить объектную ссылку на файл.
  function releaseAudio() {
    if (AP.el) {
      try { AP.el.pause(); } catch (e) { /* уже остановлено */ }
      try { AP.el.removeAttribute('src'); AP.el.load(); } catch (e) { /* ok */ }
      AP.el = null;
    }
    if (AP.objUrl) { try { URL.revokeObjectURL(AP.objUrl); } catch (e) { /* ok */ } AP.objUrl = null; }
    AP.pendingSeek = null;
    AP.loading = false;
  }
  // Полная остановка — при уходе с экрана песни или переходе к другой песне.
  function stopAudio() {
    AP.token++;
    releaseAudio();
    AP.songId = null; AP.itemId = null; AP.bar = null;
  }
  // Источник звука: ссылка как есть или файл из IndexedDB → объектная ссылка.
  function audioSrc(item) {
    if (item.kind === 'url') return Promise.resolve(item.src);
    if (!window.AudioLib) return Promise.reject(new Error('Нет хранилища аудио'));
    return window.AudioLib.get(item.src).then(blob => {
      if (!blob) throw new Error('Файл не найден');
      AP.objUrl = URL.createObjectURL(blob);
      return AP.objUrl;
    });
  }
  function startAudio(song, item, seekTo) {
    releaseAudio();
    const token = ++AP.token;
    AP.songId = song.id; AP.itemId = item.id; AP.loading = true;
    if (seekTo != null) AP.pendingSeek = seekTo;
    updateAudioBar();
    audioSrc(item).then(src => {
      if (token !== AP.token) { if (AP.objUrl) { try { URL.revokeObjectURL(AP.objUrl); } catch (e) { /* ok */ } AP.objUrl = null; } return; }
      const el = new window.Audio();
      el.preload = 'auto';
      el.playbackRate = audioRate();
      AP.el = el;
      el.addEventListener('loadedmetadata', () => {
        if (AP.el !== el) return;
        AP.loading = false;
        if (AP.pendingSeek != null) { try { el.currentTime = AP.pendingSeek; } catch (e) { /* ok */ } AP.pendingSeek = null; }
        updateAudioBar();
      });
      el.addEventListener('durationchange', () => { if (AP.el === el) updateAudioBar(); });
      el.addEventListener('timeupdate', () => { if (AP.el === el) updateAudioBar(); });
      el.addEventListener('play', () => { if (AP.el === el) updateAudioBar(); });
      el.addEventListener('pause', () => { if (AP.el === el) updateAudioBar(); });
      el.addEventListener('ended', () => { if (AP.el === el) updateAudioBar(); });
      el.addEventListener('error', () => { if (AP.el !== el) return; AP.loading = false; toast('Не удалось воспроизвести аудио'); updateAudioBar(); });
      el.src = src;
      const p = el.play();
      if (p && p.catch) p.catch(() => { if (AP.el === el) { AP.loading = false; updateAudioBar(); toast('Не удалось воспроизвести аудио'); } });
    }).catch(() => {
      if (token !== AP.token) return;
      AP.loading = false;
      toast(item.kind === 'file' ? 'Аудиофайл не найден на этом устройстве' : 'Не удалось открыть ссылку на аудио');
      updateAudioBar();
    });
  }
  function toggleAudio(song) {
    const item = currentAudioItem(song);
    if (!item) return;
    if (AP.el && AP.songId === song.id && AP.itemId === item.id) {
      const el = AP.el;
      if (el.paused) { const p = el.play(); if (p && p.catch) p.catch(() => toast('Не удалось воспроизвести аудио')); }
      else el.pause();
      return;
    }
    startAudio(song, item, null);
  }
  // Перемотка ±10 с (если ещё не играло — запускаем и отматываем от начала).
  function skipAudio(song, delta) {
    const item = currentAudioItem(song);
    if (!item) return;
    const el = AP.el;
    if (!el || AP.songId !== song.id || AP.itemId !== item.id) { startAudio(song, item, delta > 0 ? delta : 0); return; }
    const dur = isFinite(el.duration) && el.duration > 0 ? el.duration : null;
    let t = (Number(el.currentTime) || 0) + delta;
    if (t < 0) t = 0;
    if (dur && t > dur) t = dur;
    try { el.currentTime = t; } catch (e) { /* ok */ }
    updateAudioBar();
  }
  function seekAudio(song, ratio) {
    const el = AP.el;
    if (!el || AP.songId !== song.id) return;
    const dur = isFinite(el.duration) && el.duration > 0 ? el.duration : null;
    if (!dur) return;
    try { el.currentTime = Math.max(0, Math.min(dur, dur * ratio)); } catch (e) { /* ok */ }
    updateAudioBar();
  }
  // Скорость: 0.75 → 1 → 1.25 → 0.75, запоминается в настройках.
  function cycleAudioRate() {
    const cur = audioRate();
    const next = AUDIO_RATES[(AUDIO_RATES.indexOf(cur) + 1) % AUDIO_RATES.length];
    S().audioRate = next; Store.saveNow();
    if (AP.el) { try { AP.el.playbackRate = next; } catch (e) { /* ok */ } }
    updateAudioBar();
  }
  // Выбор варианта (оригинал, акустика, минус…) — шторка со списком.
  function selectAudio(song, itemId) {
    const item = audioItems(song).find(a => a.id === itemId);
    if (!item) return;
    if (AP.el && AP.songId === song.id && AP.itemId === item.id) return;
    startAudio(song, item, null);
  }
  // Подпись варианта: «файл · 94 КБ · 0:12» или «ссылка · 0:12».
  function audioSub(a) {
    const size = a.kind === 'file' && a.size && window.AudioLib ? ' · ' + window.AudioLib.fmtSize(a.size) : '';
    return (a.kind === 'file' ? 'файл' + size : 'ссылка') + (a.duration ? ' · ' + fmtTime(a.duration) : '');
  }
  function openAudioPicker(song) {
    const list = audioItems(song);
    const cur = currentAudioItem(song);
    const rows = list.map(a => menuRow('music', a.title, audioSub(a), () => selectAudio(song, a.id), { mark: cur && cur.id === a.id ? 'check' : null, chev: false }));
    openDialog('Аудио песни', [menuGroup(null, rows)]);
  }
  // ---------- управление аудио: меню песни → «Аудио песни» (добавить, переименовать, порядок, удалить)
  // После изменения списка: если играет исчезнувший вариант — остановить; экран песни перерисовать.
  function refreshAudioUi(songId) {
    const song = Store.getSong(songId);
    const cur = song ? currentAudioItem(song) : null;
    if (AP.songId === songId && (!cur || cur.id !== AP.itemId)) stopAudio();
    if (ui.layer && ui.layer.type === 'song' && ui.layer.songId === songId) renderLayer();
  }
  function audioMenuSub(song) {
    const list = audioItems(song);
    if (!list.length) return 'не добавлено';
    return list.length + ' ' + plural(list.length, 'вариант', 'варианта', 'вариантов') + ' · ' + list[0].title;
  }
  function openAudioManage(songId) {
    const song = Store.getSong(songId);
    if (!song) return;
    const list = audioItems(song);
    const rows = list.map(a => menuRow('music', a.title, audioSub(a), () => openAudioItemActions(songId, a.id)));
    const add = [
      menuRow('upload', 'Добавить файл с устройства', 'mp3, m4a, wav… до 50 МБ', () => pickAudioFile(songId), { chev: false }),
      menuRow('link', 'Добавить по ссылке', 'https://… — прямой адрес файла', () => promptAudioLink(songId), { chev: false })
    ];
    openDialog('Аудио песни', [
      list.length ? menuGroup(null, rows) : h('p', { class: 'audio-empty' }, 'Пока нет аудио. Добавьте файл с устройства или ссылку — и внизу песни появится плеер.'),
      menuGroup('Добавить', add),
      h('p', { class: 'audio-hint' }, 'Аудио с HolyChords: откройте песню на сайте holychords.pro, нажмите там кнопку скачивания (обычно mp3) и добавьте сохранённый файл сюда — «Добавить файл с устройства». Само приложение с сайтов ничего не скачивает.'),
      h('div', { class: 'dialog-row' }, h('button', { class: 'btn', onclick: closeDialog }, 'Готово'))
    ]);
  }
  function openAudioItemActions(songId, itemId) {
    const song = Store.getSong(songId);
    if (!song) return;
    const list = audioItems(song);
    const i = list.findIndex(a => a.id === itemId);
    if (i < 0) { openAudioManage(songId); return; }
    const a = list[i];
    const move = (dir) => () => {
      Store.moveAudio(songId, itemId, dir);
      refreshAudioUi(songId);
      openAudioManage(songId);
      toast('Порядок изменён');
    };
    const rows = [menuRow('edit', 'Переименовать', '«' + a.title + '»', () => promptRenameAudio(songId, itemId), { chev: false })];
    if (i > 0) rows.push(menuRow('back', 'Переместить выше', '', move(-1), { chev: false }));
    if (i < list.length - 1) rows.push(menuRow('chevD', 'Переместить ниже', '', move(1), { chev: false }));
    rows.push(menuRow('trash', 'Удалить аудио', a.kind === 'file' ? 'файл будет удалён с устройства' : 'ссылка будет убрана из песни', () => confirmDeleteAudio(songId, itemId), { cls: 'danger', chev: false }));
    openDialog(a.title, [
      menuGroup(null, rows),
      h('div', { class: 'dialog-row' }, h('button', { class: 'btn', onclick: () => openAudioManage(songId) }, 'Назад'))
    ]);
  }
  function promptRenameAudio(songId, itemId) {
    const song = Store.getSong(songId);
    const a = song && (song.audio || []).find(x => x.id === itemId);
    if (!a) return;
    promptText('Переименовать аудио', 'Название варианта', a.title, (v) => {
      Store.renameAudio(songId, itemId, v);
      refreshAudioUi(songId);
      openAudioManage(songId);
      toast('Название изменено');
    });
  }
  function confirmDeleteAudio(songId, itemId) {
    const song = Store.getSong(songId);
    const a = song && (song.audio || []).find(x => x.id === itemId);
    if (!a) return;
    confirmDialog('Удалить аудио?', a.kind === 'file' ? '«' + a.title + '» будет убрано из песни, файл удалён с устройства.' : '«' + a.title + '» будет убрано из песни.', 'Удалить', () => {
      Store.removeAudio(songId, itemId);
      if (a.kind === 'file' && window.AudioLib) window.AudioLib.del(a.src).catch(() => {});
      refreshAudioUi(songId);
      openAudioManage(songId);
      toast('Аудио удалено');
    }, true);
  }
  // Добавление файла с устройства: скрытое поле выбора файла (audio/*).
  function pickAudioFile(songId) {
    const input = h('input', { type: 'file', accept: 'audio/*', class: 'audio-file-input', style: { display: 'none' } });
    input.addEventListener('change', () => {
      const file = input.files && input.files[0];
      input.remove();
      if (file) addAudioFile(songId, file);
    });
    document.body.append(input);
    input.click();
  }
  function addAudioFile(songId, file) {
    if (!window.AudioLib) { toast('Хранилище аудио недоступно в этом браузере'); return; }
    if (file.size > window.AudioLib.MAX) { toast('Файл больше 50 МБ — выберите файл поменьше'); return; }
    const id = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const title = String(file.name || '').replace(/\.[a-z0-9]{2,5}$/i, '').trim().slice(0, 60) || 'Аудио';
    window.AudioLib.put(id, file).then(() => {
      Store.addAudio(songId, { id: id, title: title, kind: 'file', src: id, mime: file.type || '', size: file.size });
      refreshAudioUi(songId);
      openAudioManage(songId);
      toast('Аудио добавлено: ' + title);
      probeAudioDuration(songId, id);
    }).catch((e) => { toast(e && e.message === 'Файл больше 50 МБ' ? 'Файл больше 50 МБ — выберите файл поменьше' : 'Не удалось сохранить файл на устройстве'); });
  }
  // Узнаём длительность файла (если браузер смог прочитать) и записываем в вариант.
  function probeAudioDuration(songId, itemId) {
    if (!window.AudioLib) return;
    window.AudioLib.get(itemId).then((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = new window.Audio();
      let done = false;
      const finish = (dur) => {
        if (done) return;
        done = true;
        URL.revokeObjectURL(url);
        if (!(isFinite(dur) && dur > 0)) return;
        const song = Store.getSong(songId);
        if (!song) return;
        const list = (song.audio || []).map(x => x.kind === 'file' && x.src === itemId ? Object.assign({}, x, { duration: Math.round(dur * 10) / 10 }) : x);
        Store.setAudio(songId, list);
        refreshAudioUi(songId);
        refreshAudioManageIfOpen(songId);
      };
      a.addEventListener('loadedmetadata', () => finish(Number(a.duration)));
      a.addEventListener('error', () => finish(0));
      a.src = url;
    }).catch(() => {});
  }
  // Если открыта шторка «Аудио песни» — перерисовать её (например, после определения длительности файла).
  function refreshAudioManageIfOpen(songId) {
    const ov = $('#overlay'), d = $('#dialog');
    const h2 = d && d.querySelector('h2');
    if (ov && !ov.hidden && h2 && h2.textContent === 'Аудио песни') {
      const t = $('#toast'), keep = t && !t.hidden ? t.textContent : '';
      openAudioManage(songId);
      if (keep) toast(keep);
    }
  }
  // Добавление по ссылке: проверяем, что это http(s)-адрес; название — из имени файла в ссылке.
  function promptAudioLink(songId, prefill) {
    promptText('Аудио по ссылке', 'Ссылка на файл (https://…)', prefill || '', (v) => {
      const url = String(v || '').trim();
      if (!/^https?:\/\/\S+$/i.test(url)) {
        promptAudioLink(songId, url);
        toast('Нужна ссылка вида https://…');
        return;
      }
      const title = linkTitle(url);
      Store.addAudio(songId, { id: 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), title: title, kind: 'url', src: url });
      refreshAudioUi(songId);
      openAudioManage(songId);
      toast('Аудио добавлено: ' + title);
    }, 'Добавить');
  }
  function linkTitle(url) {
    let t = '';
    try {
      const u = new URL(url);
      t = decodeURIComponent((u.pathname.split('/').filter(Boolean).pop() || ''));
    } catch (e) {}
    t = t.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/_+/g, ' ').trim();
    return t || 'Аудио';
  }
  // Компактная панель плеера внизу экрана песни.
  function buildAudioBar(song) {
    const list = audioItems(song);
    if (!list.length) return null;
    const item = currentAudioItem(song);
    const seek = h('input', { type: 'range', class: 'audio-seek', min: 0, max: 1000, step: 1, value: 0, 'aria-label': 'Позиция воспроизведения' });
    seek.addEventListener('input', () => seekAudio(song, Number(seek.value) / 1000));
    const playBtn = h('button', { class: 'audio-play', 'aria-label': 'Слушать', onclick: () => toggleAudio(song) }, icon('play'));
    const titleName = h('span', { class: 'at-name' }, item.title);
    const titleTime = h('span', { class: 'at-time' }, '0:00 / ' + (item.duration ? fmtTime(item.duration) : '0:00'));
    const titleBtn = h('button', { class: 'audio-title', 'aria-label': list.length > 1 ? 'Выбрать вариант аудио' : 'Аудио', onclick: () => openAudioPicker(song) },
      h('span', { class: 'at-main' }, titleName, titleTime),
      list.length > 1 ? icon('chevU') : null);
    const speedBtn = h('button', { class: 'audio-speed', 'aria-label': 'Скорость воспроизведения', onclick: () => cycleAudioRate() }, rateLabel(audioRate()));
    const bar = h('div', { class: 'audio-bar', role: 'group', 'aria-label': 'Аудио песни' },
      seek,
      h('div', { class: 'audio-row' },
        playBtn,
        titleBtn,
        h('button', { class: 'audio-skip', 'aria-label': 'Назад на 10 секунд', onclick: () => skipAudio(song, -10) }, '−10'),
        h('button', { class: 'audio-skip', 'aria-label': 'Вперёд на 10 секунд', onclick: () => skipAudio(song, 10) }, '+10'),
        speedBtn
      )
    );
    AP.bar = { songId: song.id, bar: bar, seek: seek, playBtn: playBtn, titleName: titleName, titleTime: titleTime, speedBtn: speedBtn };
    updateAudioBar();
    return bar;
  }
  // Обновить панель по состоянию плеера (без перерисовки экрана).
  function updateAudioBar() {
    const b = AP.bar;
    if (!b) return;
    const song = Store.getSong(b.songId);
    const item = song ? currentAudioItem(song) : null;
    if (!item) return;
    const el = (AP.songId === song.id && AP.itemId === item.id) ? AP.el : null;
    const playing = !!(el && !el.paused && !el.ended);
    const dur = el && isFinite(el.duration) && el.duration > 0 ? el.duration : (Number(item.duration) || 0);
    const cur = el ? (Number(el.currentTime) || 0) : 0;
    b.playBtn.replaceChildren(icon(playing ? 'pause' : 'play'));
    b.playBtn.setAttribute('aria-label', playing ? 'Пауза' : 'Слушать');
    b.playBtn.classList.toggle('playing', playing);
    b.titleName.textContent = item.title;
    b.titleTime.textContent = fmtTime(cur) + ' / ' + (dur ? fmtTime(dur) : '0:00');
    b.seek.value = String(dur ? Math.round(Math.min(1, cur / dur) * 1000) : 0);
    b.seek.disabled = !dur;
    b.speedBtn.textContent = rateLabel(audioRate());
    b.bar.classList.toggle('playing', playing);
  }

  // ============================================================ пэд: мягкий аккорд тоники (Web Audio, без файлов)
  const PAD = { ctx: null, nodes: null, on: false, songId: '', key: '' };
  function padVolume() {
    const v = Number(S().padVolume);
    return Math.max(0, Math.min(100, isFinite(v) ? v : 60)) / 100;
  }
  // Аккорд пэда по тональности: основной тон (октава 3), квинта, октава — без терции, поэтому подходит и мажору, и минору.
  function padNotes(key) {
    const k = Chords.normalizeKey(key) || 'C';
    const p = Chords.pitch(k);
    const base = 48 + (p === null ? 0 : p); // C3…H3
    return { key: k, midis: [base, base + 7, base + 12] };
  }
  function midiFreq(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function padAudioCtor() { return window.AudioContext || window.webkitAudioContext || null; }
  // Один общий AudioContext на пэд и метроном.
  const AUDIO = { ctx: null };
  function audioCtx() { if (!AUDIO.ctx) AUDIO.ctx = new (padAudioCtor())(); return AUDIO.ctx; }
  // iOS Safari (все браузеры на iPhone — WebKit): Web Audio глушится тихим переключателем, пока сессия звука не «playback».
  // Включаем 'playback' только пока звучит пэд или метроном (он монопольный — ставит на паузу другие звуки), при остановке возвращаем прежний тип.
  let audioSessionPrev = null;
  function audioGenStart() {
    try {
      const s = navigator.audioSession;
      if (!s) return;
      if (audioSessionPrev === null) audioSessionPrev = s.type || 'auto';
      if (s.type !== 'playback') s.type = 'playback';
    } catch (e) {}
  }
  function audioGenStop() {
    try {
      if (PAD.on || MET.on) return;
      const s = navigator.audioSession;
      if (!s || audioSessionPrev === null) return;
      s.type = audioSessionPrev; audioSessionPrev = null;
    } catch (e) {}
  }
  // Текущая (звучащая) тональность песни: транспонирование учитывается, каподастр — нет (пэд звучит в реальной тональности).
  function padKeyOf(song) { const ctx = makeCtx(song); return ctx.current || ctx.original || 'C'; }
  function stopPad(silent) {
    if (!PAD.on && !PAD.nodes) return;
    PAD.on = false;
    const n = PAD.nodes; PAD.nodes = null;
    if (n && PAD.ctx) {
      try {
        const ac = PAD.ctx, t = ac.currentTime;
        n.master.gain.cancelScheduledValues(t);
        n.master.gain.setValueAtTime(Math.max(0.0001, n.master.gain.value), t);
        n.master.gain.linearRampToValueAtTime(0.0001, t + 0.25);
        setTimeout(() => {
          n.oscs.forEach(o => { try { o.stop(); } catch (e) {} });
          try { n.lfo.stop(); } catch (e) {}
          try { n.master.disconnect(); } catch (e) {}
        }, 360);
      } catch (e) {}
    }
    audioGenStop();
    syncSoundPill(PAD.songId);
    if (!silent) toast('Пэд выключен');
  }
  function startPad(song, silent) {
    const Ctor = padAudioCtor();
    if (!Ctor) { toast('Пэд не поддерживается этим браузером'); return false; }
    try {
      audioGenStart();
      const ac = audioCtx(); PAD.ctx = ac;
      if (ac.state === 'suspended' && ac.resume) ac.resume().catch(() => {});
      const info = padNotes(padKeyOf(song));
      const master = ac.createGain();
      master.gain.value = 0.0001;
      const filter = ac.createBiquadFilter();
      filter.type = 'lowpass'; filter.frequency.value = 820; filter.Q.value = 0.4;
      // «Дыхание»: медленная волна громкости (0,17 Гц, ±12%).
      const lfo = ac.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 0.17;
      const lfoGain = ac.createGain(); lfoGain.gain.value = 0.12;
      const breath = ac.createGain(); breath.gain.value = 0.88;
      lfo.connect(lfoGain); lfoGain.connect(breath.gain);
      filter.connect(breath); breath.connect(master); master.connect(ac.destination);
      const oscs = [];
      // Тёплый тембр: синус + тихий треугольник, лёгкая расстройка в центах; квинта и октава тише основного тона.
      const defs = [
        [['sine', 1, 0], ['triangle', 0.35, 4], ['sine', 0.3, -5]],
        [['sine', 0.5, 2], ['triangle', 0.18, -3]],
        [['sine', 0.42, 0], ['triangle', 0.12, 3]]
      ];
      info.midis.forEach((m, i) => {
        const f = midiFreq(m);
        defs[i].forEach(([type, g, cents]) => {
          const o = ac.createOscillator();
          o.type = type; o.frequency.value = f;
          if (o.detune) o.detune.value = cents;
          const vg = ac.createGain(); vg.gain.value = g * 0.22;
          o.connect(vg); vg.connect(filter); o.start();
          oscs.push(o);
        });
      });
      lfo.start();
      const t = ac.currentTime;
      master.gain.setValueAtTime(0.0001, t);
      master.gain.exponentialRampToValueAtTime(Math.max(0.0002, padVolume() * 0.9), t + 0.9);
      PAD.nodes = { master: master, oscs: oscs, lfo: lfo, filter: filter };
      PAD.on = true; PAD.songId = song.id; PAD.key = info.key;
      syncSoundPill(song.id);
      if (!silent) toast('Пэд: ' + info.key + (song.key || song.currentKey ? '' : ' (тональность не указана)'));
      return true;
    } catch (e) {
      PAD.on = false; PAD.nodes = null;
      audioGenStop();
      toast('Не удалось включить пэд');
      return false;
    }
  }
  function togglePad(song) {
    if (PAD.on && PAD.songId === song.id) stopPad();
    else { if (PAD.on) stopPad(true); startPad(song); }
    if (ui.layer && ui.layer.type === 'song' && ui.layer.songId === song.id) renderLayer();
  }
  // Громкость пэда поменяли в настройках — применяем сразу.
  function applyPadVolume() {
    if (!PAD.on || !PAD.nodes || !PAD.ctx) return;
    try {
      const t = PAD.ctx.currentTime;
      PAD.nodes.master.gain.cancelScheduledValues(t);
      PAD.nodes.master.gain.setTargetAtTime(Math.max(0.0002, padVolume() * 0.9), t, 0.05);
    } catch (e) {}
  }
  // Пэд следует за тональностью: если включён — перезапускаем на новой тонике.
  function retunePad(song) {
    if (!PAD.on || PAD.songId !== song.id) return;
    stopPad(true);
    startPad(song);
  }

  // ============================================================ метроном (Web Audio, 4/4 с акцентом на 1)
  const MET = { ctx: null, on: false, songId: '', bpm: 90, beat: 0, nextTime: 0, timer: null, uiBeat: -1, flashT: null, tapTimes: [] };
  function metVolume() {
    const v = Number(S().metVolume);
    return Math.max(0, Math.min(100, isFinite(v) ? v : 60)) / 100;
  }
  // BPM песни (song.tempo), если не задан — 90.
  function metBpmOf(song) { const t = Math.round(Number(song && effSong(song).tempo) || 0); return t >= 40 && t <= 240 ? t : 90; }
  // Щелчок: короткий тон с быстрым затуханием; первый удар такта выше и громче.
  function metClick(ac, when, accent) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = accent ? 'triangle' : 'sine';
    o.frequency.setValueAtTime(accent ? 1560 : 1040, when);
    const v = Math.max(0.0002, metVolume() * (accent ? 0.55 : 0.34));
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(v, when + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, when + (accent ? 0.09 : 0.06));
    o.connect(g); g.connect(ac.destination);
    o.start(when); o.stop(when + 0.12);
  }
  // Планировщик с запасом: удары ставятся в AudioContext чуть заранее, таймер лишь подсыпает следующие.
  function metSchedule() {
    if (!MET.on || !MET.ctx) return;
    const ac = MET.ctx;
    let guard = 0;
    while (MET.nextTime < ac.currentTime + 0.12 && guard++ < 8) {
      const b = MET.beat;
      metClick(ac, MET.nextTime, b === 0);
      const ms = Math.max(0, (MET.nextTime - ac.currentTime) * 1000);
      setTimeout(() => { if (MET.on) flashMetBeat(b); }, ms);
      MET.beat = (b + 1) % 4;
      MET.nextTime += 60 / MET.bpm;
    }
  }
  // Визуальная точка: вспыхивает на каждый удар (на первом — с ободком), счётчик показывает «1…4».
  function flashMetBeat(b) {
    MET.uiBeat = b;
    document.querySelectorAll('.met-dot').forEach(d => { d.classList.add('on'); d.classList.toggle('accent', b === 0); });
    document.querySelectorAll('.met-beat').forEach(el => { el.textContent = String(b + 1); });
    clearTimeout(MET.flashT);
    MET.flashT = setTimeout(() => { document.querySelectorAll('.met-dot').forEach(d => d.classList.remove('on')); }, 110);
  }
  // Кнопка «Звук» в экране песни: горит, пока звучит пэд или метроном; точка мигает в такт метроному и скрыта, пока он выключен.
  function syncSoundPill(songId) {
    const b = document.querySelector('.song-tools .pill[aria-label="Звук"]');
    const metOn = MET.on && MET.songId === songId;
    if (b) {
      const padOn = PAD.on && PAD.songId === songId;
      b.classList.toggle('on', padOn || metOn);
      b.setAttribute('aria-pressed', padOn || metOn ? 'true' : 'false');
      const d = b.querySelector('.met-dot');
      if (d) d.classList.toggle('off', !metOn);
    }
    // кнопка «Метро» в панели песни (профиль «Барабанщик»)
    const m = document.querySelector('.song-tools .pill[aria-label="Метроном"]');
    if (m) {
      m.classList.toggle('on', metOn);
      m.setAttribute('aria-pressed', metOn ? 'true' : 'false');
      const md = m.querySelector('.met-dot');
      if (md) md.classList.toggle('off', !metOn);
    }
  }
  function startMet(song, silent) {
    const Ctor = padAudioCtor();
    if (!Ctor) { toast('Метроном не поддерживается этим браузером'); return false; }
    try {
      audioGenStart();
      const ac = audioCtx(); MET.ctx = ac;
      if (ac.state === 'suspended' && ac.resume) ac.resume().catch(() => {});
      MET.on = true; MET.songId = song.id; MET.bpm = metBpmOf(song); MET.beat = 0; MET.uiBeat = -1;
      MET.nextTime = ac.currentTime + 0.06;
      clearInterval(MET.timer);
      MET.timer = setInterval(metSchedule, 25);
      metSchedule();
      syncSoundPill(song.id);
      if (!silent) toast('Метроном: ' + MET.bpm + ' BPM');
      return true;
    } catch (e) {
      MET.on = false; clearInterval(MET.timer); MET.timer = null;
      audioGenStop();
      toast('Не удалось включить метроном');
      return false;
    }
  }
  function stopMet(silent) {
    if (!MET.on && !MET.timer) return;
    MET.on = false;
    clearInterval(MET.timer); MET.timer = null;
    clearTimeout(MET.flashT);
    MET.uiBeat = -1;
    audioGenStop();
    document.querySelectorAll('.met-dot').forEach(d => d.classList.remove('on', 'accent'));
    document.querySelectorAll('.met-beat').forEach(el => { el.textContent = '—'; });
    syncSoundPill(MET.songId);
    if (!silent) toast('Метроном выключен');
  }
  // Темп сохраняется в песню (song.tempo) и сразу применяется к идущему метроному.
  function setMetBpm(song, bpm) {
    const v = Math.max(40, Math.min(240, Math.round(Number(bpm) || 90)));
    Store.updateSong(song.id, { tempo: v });
    if (MET.on && MET.songId === song.id) MET.bpm = v;
    return v;
  }
  // Тап-темп: среднее по последним нажатиям (пауза больше 2,5 с начинает счёт заново).
  function metTap(song) {
    const now = (window.performance && performance.now) ? performance.now() : Date.now();
    const ts = MET.tapTimes;
    if (ts.length && now - ts[ts.length - 1] > 2500) ts.length = 0;
    ts.push(now);
    if (ts.length > 5) ts.shift();
    if (ts.length < 2) return 0;
    const span = ts[ts.length - 1] - ts[0];
    return setMetBpm(song, 60000 / (span / (ts.length - 1)));
  }
  // Элементы шторки «Звук»: степпер «− значение +» и строка-карточка настройки.
  function sndStepper(value, min, max, step, onChange, fmt) {
    return h('div', { class: 'pill-group' },
      h('button', { type: 'button', class: 'pill', 'aria-label': 'Меньше', onclick: () => onChange(Math.max(min, value - step)) }, '−'),
      h('span', { class: 'pill val', 'aria-hidden': 'true' }, fmt ? fmt(value) : String(value)),
      h('button', { type: 'button', class: 'pill', 'aria-label': 'Больше', onclick: () => onChange(Math.min(max, value + step)) }, '+')
    );
  }
  function sndRow(label, control, opts) {
    opts = opts || {};
    return h('div', { class: 'set-card' + (opts.wide ? ' wide' : '') },
      h('div', { class: 'sc-head' },
        h('div', { class: 'sc-label' }, label),
        opts.hint ? h('div', { class: 'sc-hint' }, opts.hint) : null),
      h('div', { class: 'sc-ctl' }, control));
  }
  // Одна шторка «Звук» на пэд и метроном: оба включаются здесь же, без выхода в экран песни.
  function openSoundDialog(song, keepScroll) {
    const s2 = Store.getSong(song.id) || song;
    const bpm = metBpmOf(s2);
    const padOn = PAD.on && PAD.songId === s2.id;
    const metOn = MET.on && MET.songId === s2.id;
    const padKey = padNotes(padKeyOf(s2)).key;
    const rebuild = () => {
      const d = $('#dialog');
      const top = d ? d.scrollTop : 0;
      closeDialog();
      openSoundDialog(s2, top);
    };
    soundDialogRefresh = rebuild;
    openDialog('Звук', [
      h('div', { class: 'set-group' },
        h('div', { class: 'met-panel' },
          h('i', { class: 'met-dot big' }),
          h('div', { class: 'met-big' }, String(bpm)),
          h('div', { class: 'met-unit' }, 'BPM'),
          h('div', { class: 'met-count' }, metOn ? 'Удар ' : 'выкл', metOn ? h('span', { class: 'met-beat' }, String((MET.uiBeat >= 0 ? MET.uiBeat : 0) + 1)) : null, metOn ? ' из 4' : '')
        ),
        h('div', { class: 'set-rows' },
          sndRow('Пэд', h('button', { type: 'button', class: 'btn', 'aria-label': 'Пэд', onclick: () => {
            if (padOn) { stopPad(true); rebuild(); toast('Пэд выключен'); }
            else { if (PAD.on) stopPad(true); const ok = startPad(s2, true); rebuild(); if (ok) toast('Пэд: ' + PAD.key + (s2.key || s2.currentKey ? '' : ' (тональность не указана)')); }
          } }, padOn ? 'Выключить' : 'Включить'),
            { hint: padOn ? 'Звучит аккорд ' + PAD.key + ' по тональности песни' : 'Мягкий аккорд тоники ' + padKey + ' по тональности песни' }),
          sndRow('Громкость пэда', sndStepper(Math.round(padVolume() * 100), 0, 100, 10, v => { S().padVolume = v; Store.saveNow(); applyPadVolume(); rebuild(); }),
            { hint: 'Она же в настройках: «Звук → Громкость пэда»' })
        )
      ),
      h('div', { class: 'set-group' },
        h('div', { class: 'set-rows' },
          sndRow('Метроном', h('button', { type: 'button', class: 'btn', 'aria-label': 'Метроном', onclick: () => {
            if (metOn) { stopMet(true); rebuild(); toast('Метроном выключен'); }
            else { if (MET.on) stopMet(true); const ok = startMet(s2, true); rebuild(); if (ok) toast('Метроном: ' + MET.bpm + ' BPM'); }
          } }, metOn ? 'Выключить' : 'Включить'),
            { hint: metOn ? 'Играет: 4 удара, первый — с акцентом' : '4 удара в такт, первый — с акцентом' }),
          sndRow('Темп', sndStepper(bpm, 40, 240, 1, v => { setMetBpm(s2, v); rebuild(); }, v => v + ' BPM'), { hint: 'Сохраняется в песню' }),
          sndRow('Тап-темп', h('button', { type: 'button', class: 'btn', onclick: () => { const v = metTap(s2); if (v) { rebuild(); toast('Тап: ' + v + ' BPM'); } else toast('Постучите ещё раз'); } }, 'Тап'), { hint: 'Постучите в ритм 2–4 раза' }),
          sndRow('Громкость метронома', sndStepper(Math.round(metVolume() * 100), 0, 100, 10, v => { S().metVolume = v; Store.saveNow(); rebuild(); }),
            { hint: 'Она же в настройках: «Звук → Громкость метронома»' })
        )
      ),
      h('p', { class: 'audio-hint' }, 'Пэд и метроном звучат вместе. Когда экран гаснет или вы выходите из песни, звук останавливается.'),
      h('div', { class: 'dialog-row' }, h('button', { class: 'btn', onclick: closeDialog }, 'Закрыть'))
    ]);
    if (keepScroll) { const d = $('#dialog'); if (d) d.scrollTop = keepScroll; }
  }
  // Экран погас или приложение ушло в фон — пэд и метроном замолкают; после возврата сами не включаются.
  function stopSoundAll() {
    const was = PAD.on || MET.on;
    if (PAD.on) stopPad(true);
    if (MET.on) stopMet(true);
    if (was && soundDialogRefresh) soundDialogRefresh();
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopSoundAll(); });
  window.addEventListener('pagehide', stopSoundAll);

  function renderSongScreen(root, songId) {
    const song = Store.getSong(songId);
    if (!song) { ui.layer = null; renderLayer(); return; }
    const ctx = makeCtx(song);
    const mode = ui.mode;
    const parts = song.parts || [];
    const activePart = ui.partId ? (parts.find(p => p.id === ui.partId) || null) : null;
    const set = setContextSet();
    const setIndex = set ? set.songIds.indexOf(song.id) : -1;
    const nextId = set && setIndex >= 0 && setIndex < set.songIds.length - 1 ? set.songIds[setIndex + 1] : null;
    const prevId = set && setIndex > 0 ? set.songIds[setIndex - 1] : null;

    // верхняя панель
    const top = h('div', { class: 'song-top' },
      h('button', { class: 'iconbtn', 'aria-label': 'Назад', onclick: closeLayer }, icon('back')),
      h('div', { class: 'titles' },
        h('div', { class: 't' }, song.title),
        h('div', { class: 's' }, [song.author,
          ctx.tempo ? 'темп ' + ctx.tempo : '', song.timeSig || '',
          profileName(S().profile || 'universal'),
          song.strum ? 'бой: ' + song.strum : '',
          ctx.setNote || '',
          set && setIndex >= 0 ? set.name + ' · ' + (setIndex + 1) + ' из ' + set.songIds.length : '',
          Store.lastPlayed(song) ? 'играли ' + fmtRel(Store.lastPlayed(song).date) : ''
        ].filter(Boolean).join(' · ') || 'Пюпитр')
      ),
      h('button', { class: 'iconbtn', 'aria-label': 'Меню песни', onclick: () => openSongMenu(song) }, icon('more'))
    );

    // Панель инструментов — два спокойных ряда: вид песни и главное на служение.
    // Шрифт, автопрокрутка, куплеты на экране и роль — в шторке инструментов:
    // они нужны не каждую песню и не должны спорить с текстом.
    const tools = h('div', { class: 'song-tools' });
    tools.append(h('div', { class: 'seg mode-seg', role: 'group', 'aria-label': 'Что показывать' },
      h('button', { class: !activePart && mode === 'words' ? 'on' : '', onclick: () => setMode('words') }, 'Слова'),
      h('button', { class: !activePart && mode === 'chords' ? 'on' : '', onclick: () => setMode('chords') }, 'Аккорды'),
      h('button', { class: !activePart && mode === 'structure' ? 'on' : '', onclick: () => setMode('structure') }, 'Структура')
    ));
    const toolRow = h('div', { class: 'tool-row' });
    toolRow.append(h('button', { class: 'pill' + (ctx.current !== ctx.original && ctx.original ? ' on' : ''), onclick: () => openKeyPicker(song), 'aria-label': 'Тональность' },
      h('span', { class: 'sub' }, 'тон.'), ctx.current || ctx.original || '—'));
    toolRow.append(h('button', { class: 'pill' + (ctx.capo ? ' on' : ''), onclick: () => openCapoPicker(song), 'aria-label': 'Каподастр' },
      h('span', { class: 'sub' }, 'капо'), String(ctx.capo)));
    toolRow.append(h('span', { class: 'tool-spacer' }));
    const soundOn = (PAD.on && PAD.songId === song.id) || (MET.on && MET.songId === song.id);
    toolRow.append(h('button', { class: 'pill icon-pill' + (soundOn ? ' on' : ''), onclick: () => openSoundDialog(song), 'aria-label': 'Звук: пэд и метроном', 'aria-pressed': soundOn ? 'true' : 'false' },
      h('i', { class: 'met-dot' + (MET.on && MET.songId === song.id ? '' : ' off') }), 'Звук'));
    toolRow.append(h('button', { class: 'iconbtn tool-btn', onclick: () => openSongTools(song), 'aria-label': 'Инструменты: роль, шрифт, автопрокрутка' }, icon('settings')));
    toolRow.append(h('button', { class: 'pill accent stage-btn', onclick: () => openStage(), 'aria-label': 'Режим сцены' }, icon('stage'), 'Сцена'));
    tools.append(toolRow);

    // содержимое (сначала в DOM — потом измеряем для постраничной раскладки)
    const content = h('div', { class: 'song-content' + ((mode === 'chords' || mode === 'structure') && !activePart ? ' scroll' : '') });
    // базовый кегль — всегда шрифт слов; у текстовых партий («Вокал») — крупнее; аккорды масштабируются через --chord-fs
    const baseFs = activePart ? partFontSize(activePart) : S().wordsFont;
    content.style.fontSize = baseFs + 'px';
    content.style.setProperty('--word-fs', baseFs + 'px');
    content.style.setProperty('--chord-fs', S().chordFont + 'px');
    const audioBar = buildAudioBar(song);
    const partsBar = parts.length ? buildPartsBar(parts, activePart) : null;
    const screen = h('div', { class: 'song-screen' }, top, tools, partsBar, content, audioBar);
    root.append(screen);

    // нижняя панель: строится до постраничной раскладки (чтобы зарезервировать свою высоту —
    // иначе последняя строка страницы обрезается панелью) и перестраивается после неё
    const makeBottom = () => {
      if (mode === 'words' || activePart) {
        const autoSec = Number(S().autoNext) || 0;
        const dots = h('div', { class: 'dots' });
        for (let i = 0; i < Math.min(ui.pages, 12); i++) dots.append(h('i', { class: i === ui.page ? 'on' : '' }));
        return h('div', { class: 'song-bottom' },
          h('button', { class: 'nav-btn', 'aria-label': 'Предыдущая страница', disabled: ui.page <= 0, onclick: () => goPage(-1) }, icon('chevL')),
          h('div', { class: 'mid' },
            h('div', { class: 'page-num' }, 'Стр. ' + (ui.page + 1) + ' из ' + ui.pages),
            ui.pages > 1 ? dots : null,
            autoSec ? h('div', { class: 'auto-note' }, 'авто-переход ' + autoSec + ' с') : null
          ),
          h('button', { class: 'nav-btn', 'aria-label': 'Следующая страница', disabled: ui.page >= ui.pages - 1, onclick: () => goPage(1) }, icon('chevR'))
        );
      }
      const nextSong = nextId ? Store.getSong(nextId) : null;
      return h('div', { class: 'song-bottom' },
        h('button', { class: 'nav-btn', 'aria-label': 'Предыдущая песня', disabled: !prevId, onclick: () => prevId && openSong(prevId, { setContext: set.id }) }, icon('chevL')),
        h('div', { class: 'mid' },
          h('div', { class: 'page-num' }, (set && setIndex >= 0) ? 'Песня ' + (setIndex + 1) + ' из ' + set.songIds.length : song.title),
          h('div', { class: 'next-name' }, nextSong ? h('span', null, 'далее: ') : null, nextSong ? nextSong.title : '')
        ),
        h('button', { class: 'nav-btn', 'aria-label': 'Следующая песня', disabled: !nextId, onclick: () => nextId && openSong(nextId, { setContext: set.id }) }, icon('chevR'))
      );
    };

    if (activePart) {
      // просмотр партии: «Вокал» — слова крупно, «Гитара»/«Клавиши» — текст с аккордами в тональности песни, «Бас»/«Ударные» — моноширинный текст
      if (activePart.type === 'tabs' || activePart.type === 'notes') {
        content.classList.add('scroll');
        if (String(activePart.body || '').trim()) content.append(h('pre', { class: 'part-pre' }, activePart.body));
        else content.append(h('div', { class: 'audio-hint' }, partEmptyHint(activePart)));
        ui.pages = 1; ui.page = 0;
        screen.append(makeBottom());
      } else {
        const nodes = buildPartNodes(song, activePart, ctx);
        if (!nodes.length) nodes.push(h('div', { class: 'audio-hint' }, partEmptyHint(activePart)));
        const slot = makeBottom();
        screen.append(slot);
        ui.pages = paginate(content, nodes, S().perPage);
        if (ui.page >= ui.pages) ui.page = ui.pages - 1;
        if (ui.page < 0) ui.page = 0;
        screen.replaceChild(makeBottom(), slot);
        addSwipe(content, () => goPage(1), () => goPage(-1));
        showPage(content, ui.page);
      }
      Wake.enable();
      return;
    }
    if (mode === 'structure') {
      const page = h('div', { class: 'page structure-page' });
      for (const node of buildStructureNodes(song, set)) page.append(node);
      if (nextId) page.append(nextSongCard(set, nextId));
      content.append(page);
      ui.pages = 1; ui.page = 0;
      screen.append(makeBottom());
    } else if (mode === 'chords') {
      const page = h('div', { class: 'page' });
      for (const node of buildArrangementNodes(song, ctx, true)) page.append(node);
      if (nextId) page.append(nextSongCard(set, nextId));
      content.append(page);
      ui.pages = 1; ui.page = 0;
      ui.jumpStep = null;
      screen.append(makeBottom());
    } else {
      const nodes = buildArrangementNodes(song, ctx, false);
      if (nextId) nodes.push(nextSongCard(set, nextId));
      const slot = makeBottom();
      screen.append(slot);
      ui.pages = paginate(content, nodes, S().perPage);
      // переход к шагу из обзора структуры: находим страницу, где этот шаг начинается
      if (ui.jumpStep != null) {
        const el = content.querySelector('[data-step="' + ui.jumpStep + '"]');
        const pg = el ? el.closest('.page') : null;
        const idx = pg ? Array.prototype.indexOf.call(content.querySelectorAll('.page'), pg) : -1;
        if (idx >= 0) ui.page = idx;
        ui.jumpStep = null;
      }
      if (ui.page >= ui.pages) ui.page = ui.pages - 1;
      if (ui.page < 0) ui.page = 0;
      screen.replaceChild(makeBottom(), slot);
      addSwipe(content, () => goPage(1), () => goPage(-1));
      showPage(content, ui.page);
    }

    Wake.enable();
    if (ui.auto.on && mode === 'chords') startAutoscroll();
    if (mode === 'words') scheduleAutoNext();
  }

  // Режим «Структура»: без аккордов и слов — секции по порядку, темп, подсказки.
  // Тап по шагу открывает сцену с этого шага (лидер переиграл аранжировку — один тап).
  function buildStructureNodes(song, set) {
    const ctx = makeCtx(song, set);
    const eff = effSong(song, set);
    const nodes = [];
    const meta = [
      ctx.current ? 'Звучит: ' + ctx.current + (ctx.capo ? ' · капо ' + ctx.capo + ' · фигуры ' + ctx.shapes : '') : '',
      ctx.original && ctx.current !== ctx.original ? 'оригинал ' + ctx.original : '',
      eff.tempo ? 'темп ' + eff.tempo : '', song.timeSig || '',
      eff._setNote ? 'Переход: ' + eff._setNote : ''
    ].filter(Boolean).join(' · ');
    if (meta) nodes.push(h('div', { class: 'struct-meta' }, meta));
    if (song.notes) nodes.push(h('div', { class: 'step-cue' }, icon('info'), h('span', null, song.notes)));
    const steps = roadmapSteps(song, mainArrangement(song, set));
    const list = h('div', { class: 'rm-list live-steps' });
    if (!steps.length) list.append(h('div', { class: 'struct-empty' }, 'Структуры пока нет — добавьте секции в текст песни.'));
    for (const st of steps) {
      list.append(h('button', { type: 'button', class: 'rm-step t-' + sectionTone(st.title) + (st.missing ? ' missing' : ''),
        'aria-label': 'Шаг ' + st.n + ': ' + st.title,
        onclick: () => openStage(st.n - 1) },
        h('span', { class: 'rm-num' }, String(st.n)),
        h('span', { class: 'rm-main' },
          h('span', { class: 'rm-title' }, h('b', null, st.title), st.rep > 1 ? h('span', { class: 'rm-rep' }, '×' + st.rep) : null),
          st.note ? h('span', { class: 'rm-note' }, icon('info'), h('span', null, st.note)) : null,
          st.marks.length ? h('span', { class: 'rm-marks' }, st.marks.map(c => h('span', { class: 'rm-mark' }, h('span', { class: 'rm-l' }, 'стр. ' + (c.l + 1)), cueMark(c.k, c)))) : null),
        h('span', { class: 'rm-go' }, icon('stage'))));
    }
    nodes.push(list);
    nodes.push(h('p', { class: 'struct-hint' }, 'Нажмите шаг — сцена откроется с него. Педаль и стрелки листают шаги.'));
    return nodes;
  }

  function nextSongCard(set, nextId) {
    const next = Store.getSong(nextId);
    if (!next) return h('div');
    return h('div', { class: 'next-card', style: { marginTop: '1.2em', paddingTop: '0.9em', borderTop: '1px solid var(--line)' } },
      h('button', { class: 'btn wide', onclick: () => openSong(next.id, { setContext: set.id }) }, 'Следующая: ' + next.title, icon('chevR'))
    );
  }

  function setMode(mode) {
    if (ui.mode === mode && !ui.partId) return;
    ui.mode = mode; ui.partId = null; // позиция сохраняется: страница слов не сбрасывается
    stopAutoscroll();
    renderLayer();
  }

  function changeFont(delta) {
    const s = S();
    if (ui.mode !== 'chords') { s.wordsFont = Math.min(72, Math.max(18, s.wordsFont + delta)); }
    else { s.chordFont = Math.min(34, Math.max(13, s.chordFont + delta)); }
    Store.saveNow();
    renderLayer();
  }

  function showPage(content, index) {
    const pages = content.querySelectorAll('.page');
    pages.forEach((p, i) => { p.hidden = i !== index; });
    const bottom = content.parentElement.querySelector('.song-bottom');
    if (bottom) {
      const num = bottom.querySelector('.page-num');
      if (num) num.textContent = 'Стр. ' + (index + 1) + ' из ' + ui.pages;
      bottom.querySelectorAll('.dots i').forEach((d, i) => d.classList.toggle('on', i === index));
      const btns = bottom.querySelectorAll('.nav-btn');
      if (btns[0]) btns[0].disabled = index <= 0;
      if (btns[1]) btns[1].disabled = index >= ui.pages - 1;
    }
  }

  function goPage(delta) {
    const next = ui.page + delta;
    if (next < 0 || next >= ui.pages) return;
    ui.page = next;
    const content = $('.song-screen .song-content');
    if (content) showPage(content, ui.page);
    scheduleAutoNext();
  }

  // Листание клавишами/педалью в экране песни (v1.2.24): постраничный режим —
  // следующая страница, прокручиваемый (аккорды/структура) — прокрутка на экран.
  function scrollSong(delta) {
    if (ui.pages > 1) { goPage(delta); return; }
    const content = $('.song-screen .song-content');
    if (content) content.scrollBy({ top: delta * content.clientHeight * 0.85, behavior: 'smooth' });
  }

  // Постраничная раскладка слов: возвращает число страниц.
  function paginate(container, nodes, perPage) {
    const pcs = getComputedStyle(container);
    const maxH = container.clientHeight - (parseFloat(pcs.paddingTop) || 0) - (parseFloat(pcs.paddingBottom) || 0);
    clear(container);
    if (maxH < 40) {
      const only = h('div', { class: 'page' });
      for (const n of nodes) only.append(n);
      container.append(only);
      return 1;
    }
    const pages = [];
    let page = null, count = 0;
    let overflowed = false; // строка выше страницы целиком — страница станет прокручиваемой
    const newPage = () => { page = h('div', { class: 'page' }); container.append(page); pages.push(page); count = 0; };
    const fits = () => page.offsetHeight <= maxH + 1;
    newPage();
    const maxSections = perPage === 'auto' ? Infinity : Math.max(1, Number(perPage) || 1);
    for (const node of nodes) {
      if (count >= maxSections) newPage();
      page.append(node);
      if (fits()) { count++; continue; }
      if (count > 0 || page.childNodes.length > 1) {
        page.removeChild(node);
        newPage();
        page.append(node);
        if (fits()) { count = 1; continue; }
      }
      // одна секция не помещается на пустую страницу — режем по строкам
      // Сцена оборачивает секцию в .stage-step-node (шапка + section.sec):
      // разворачиваем строки секции, иначе вся секция уезжает на следующую
      // страницу целиком, а шапка остаётся одна на пустой странице.
      const kids = Array.from(node.childNodes).flatMap(k =>
        (k.matches && k.matches('section.sec')) ? Array.from(k.childNodes) : [k]);
      const stepTag = node.dataset && node.dataset.step;
      node.replaceWith(...kids);
      if (stepTag) kids.forEach(k => { if (k.dataset) k.dataset.step = stepTag; });
      // раскладываем детей по одному: проверка высоты должна видеть только уже размещённые
      kids.forEach(k => k.remove());
      for (const kid of kids) {
        page.append(kid);
        if (!fits() && page.childNodes.length > 1) {
          page.removeChild(kid);
          // заголовок секции не оставляем на странице один — переносим вместе с первой строкой
          const heads = [];
          while (page.lastChild && page.lastChild.matches && page.lastChild.matches('.sec-title, .step-cue, .stage-sec-head')) heads.unshift(page.removeChild(page.lastChild));
          newPage();
          heads.forEach(hd => page.append(hd));
          page.append(kid);
          if (!fits()) overflowed = true;
        } else if (!fits()) {
          overflowed = true;
        }
      }
      count = 1;
      newPage();
    }
    // убрать пустые страницы (в конце или случайно оставшиеся в середине)
    for (let i = pages.length - 1; i >= 0 && pages.length > 1; i--) {
      if (pages[i].childNodes.length === 0) { pages[i].remove(); pages.splice(i, 1); }
    }
    container.classList.toggle('can-scroll', overflowed);
    if (pages.length === 1 && pages[0].childNodes.length === 0) {
      pages[0].append(h('div', { class: 'empty', style: { padding: '24px 0' } }, h('p', null, 'В этой песне пока нет текста. Откройте ⋯ → Редактировать.')));
    }
    return pages.length;
  }

  // свайпы
  function addSwipe(el, onLeft, onRight) {
    let x0 = null, y0 = null, t0 = 0, locked = null;
    el.addEventListener('touchstart', e => {
      if (e.touches.length !== 1) { x0 = null; return; }
      x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = Date.now(); locked = null;
    }, { passive: true });
    el.addEventListener('touchmove', e => {
      if (x0 === null) return;
      const dx = e.touches[0].clientX - x0, dy = e.touches[0].clientY - y0;
      if (locked === null && (Math.abs(dx) > 10 || Math.abs(dy) > 10)) locked = Math.abs(dx) > Math.abs(dy) * 1.3 ? 'x' : 'y';
    }, { passive: true });
    el.addEventListener('touchend', e => {
      if (x0 === null) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - x0, dy = t.clientY - y0;
      const dt = Date.now() - t0;
      x0 = null;
      if (dt > 700 || locked === 'y') return;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.3) {
        if (dx < 0) onLeft && onLeft(); else onRight && onRight();
      }
    }, { passive: true });
  }

  // Шторка инструментов песни: то, что нужно не каждую песню.
  function openSongTools(song) {
    const mode = ui.mode;
    const fsStep = mode === 'chords' ? 1 : 2;
    const rows = [
      menuRow('eye', 'Роль: ' + profileName(S().profile || 'universal'), 'Что вы видите в песне и на сцене', openRolePicker),
      h('div', { class: 'set-card' },
        h('div', { class: 'sc-head' }, h('div', { class: 'sc-label' }, mode === 'chords' ? 'Шрифт аккордов' : 'Шрифт слов')),
        h('div', { class: 'sc-ctl' }, h('div', { class: 'pill-group', role: 'group', 'aria-label': 'Размер шрифта' },
          h('button', { class: 'pill', 'aria-label': 'Уменьшить шрифт', onclick: () => { changeFont(-fsStep); } }, 'A−'),
          h('button', { class: 'pill', 'aria-label': 'Увеличить шрифт', onclick: () => { changeFont(fsStep); } }, 'A+'))))
    ];
    if (mode === 'words') {
      rows.push(h('div', { class: 'set-card' },
        h('div', { class: 'sc-head' }, h('div', { class: 'sc-label' }, 'Куплетов на экране')),
        h('div', { class: 'sc-ctl' }, h('div', { class: 'seg', role: 'group', 'aria-label': 'Куплетов на экране' },
          [[1, '1'], [2, '2'], [3, '3'], ['auto', 'Авто']].map(([v, label]) =>
            h('button', { class: String(S().perPage) === String(v) ? 'on' : '', onclick: (e) => {
              S().perPage = v; Store.saveNow(); ui.page = 0;
              e.currentTarget.parentElement.querySelectorAll('button').forEach(x => x.classList.remove('on'));
              e.currentTarget.classList.add('on');
              renderLayer();
            } }, label))))));
    }
    if (mode === 'chords') {
      rows.push(h('div', { class: 'set-card' },
        h('div', { class: 'sc-head' },
          h('div', { class: 'sc-label' }, 'Автопрокрутка'),
          h('div', { class: 'sc-hint' }, 'Текст едет сам — руки свободны')),
        h('div', { class: 'sc-ctl' }, switchBtn(!!ui.auto.on, v => { if (v !== !!ui.auto.on) toggleAutoscroll(song); }, 'Автопрокрутка'))));
      rows.push(h('div', { class: 'set-card' },
        h('div', { class: 'sc-head' }, h('div', { class: 'sc-label' }, 'Скорость прокрутки')),
        h('div', { class: 'sc-ctl' }, h('div', { class: 'pill-group' },
          h('button', { class: 'pill', 'aria-label': 'Медленнее', onclick: (e) => { S().autoscroll = Math.max(1, (S().autoscroll || 2) - 1); Store.saveNow(); e.currentTarget.nextSibling.textContent = '×' + S().autoscroll; } }, '−'),
          h('span', { class: 'pill val' }, '×' + (S().autoscroll || 2)),
          h('button', { class: 'pill', 'aria-label': 'Быстрее', onclick: (e) => { S().autoscroll = Math.min(6, (S().autoscroll || 2) + 1); Store.saveNow(); e.currentTarget.previousSibling.textContent = '×' + S().autoscroll; } }, '+')))));
    }
    if (mode === 'chords') {
      rows.push(h('div', { class: 'set-card' },
        h('div', { class: 'sc-head' },
          h('div', { class: 'sc-label' }, 'Вид аккордов'),
          h('div', { class: 'sc-hint' }, 'Ступени — 1, 4, 5, 6m. Простые — Am7 как Am')),
        h('div', { class: 'sc-ctl' }, h('div', { class: 'seg', role: 'group', 'aria-label': 'Вид аккордов' },
          CHORD_MODES.map(([v, label]) => h('button', {
            class: (S().chordMode || (S().chordDeg ? 'degrees' : 'letters')) === v ? 'on' : '',
            onclick: (e) => {
              S().chordMode = v; S().chordDeg = v === 'degrees'; Store.saveNow();
              e.currentTarget.parentElement.querySelectorAll('button').forEach(x => x.classList.remove('on'));
              e.currentTarget.classList.add('on');
              renderLayer();
            }
          }, label))))));
      rows.push(menuRow('music', 'Аппликатуры аккордов', 'Пианино или гитара для каждого аккорда', () => openChordShapes(song)));
    }
    if ((S().profile || 'universal') === 'drums') {
      const metHere = MET.on && MET.songId === song.id;
      rows.push(h('div', { class: 'set-card' },
        h('div', { class: 'sc-head' }, h('div', { class: 'sc-label' }, 'Метроном')),
        h('div', { class: 'sc-ctl' }, switchBtn(metHere, v => {
          if (v) { if (MET.on) stopMet(true); startMet(song, false); } else stopMet(false);
          syncSoundPill(song.id);
        }, 'Метроном'))));
    }
    openDialog('Инструменты', [
      h('div', { class: 'set-rows' }, rows),
      h('div', { class: 'dialog-row' }, h('button', { class: 'btn primary', onclick: closeDialog }, 'Готово'))
    ]);
  }

  // ============================================================ выбор тональности и капо
  function openKeyPicker(song, minorOverride) {
    const ctx = makeCtx(song);
    const original = ctx.original;
    const current = ctx.current || original || '';
    const isMin = minorOverride !== undefined ? minorOverride : Chords.isMinor(current);
    const keys = isMin ? Chords.MINOR_KEYS : Chords.MAJOR_KEYS;
    const grid = h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px' } });
    const set = setContextSet();
    const inSet = !!(set && set.songIds.includes(song.id));
    const pick = (k) => {
      // В списке служения тональность меняется только для этого списка — библиотека не трогается.
      if (inSet) Store.updateSetItem(set.id, song.id, { key: k === Chords.normalizeKey(song.currentKey) ? '' : k });
      else Store.updateSong(song.id, { currentKey: k });
      const s2 = Store.getSong(song.id); if (s2) retunePad(s2);
      closeDialog(); renderLayer(); renderHome();
    };
    for (const k of keys) {
      grid.append(h('button', { class: 'pill' + (Chords.normalizeKey(current) === k ? ' on' : ''), style: { justifyContent: 'center', height: '46px' }, onclick: () => pick(k) }, k));
    }
    openDialog('Тональность', [
      h('p', { style: { color: 'var(--muted)', fontSize: '13.5px', margin: '0 0 12px' } },
        'Оригинал: ' + (original || 'не определён') + '. Сейчас звучит: ' + (current || '—') + (ctx.capo ? ' · капо ' + ctx.capo + ' → фигуры ' + ctx.shapes : '') + '.' + (inSet ? ' Меняется только в списке «' + set.name + '».' : '')),
      h('div', { class: 'seg', style: { marginBottom: '12px' } },
        h('button', { class: !isMin ? 'on' : '', onclick: () => openKeyPicker(song, false) }, 'Мажорные'),
        h('button', { class: isMin ? 'on' : '', onclick: () => openKeyPicker(song, true) }, 'Минорные')),
      grid,
      h('div', { class: 'dialog-row' },
        h('button', { class: 'btn', onclick: () => { if (inSet) Store.updateSetItem(set.id, song.id, { key: '' }); else Store.updateSong(song.id, { currentKey: original || current }); const s2 = Store.getSong(song.id); if (s2) retunePad(s2); closeDialog(); renderLayer(); renderHome(); } }, inSet ? 'Как в песне' : 'Вернуть оригинал'),
        h('button', { class: 'btn primary', onclick: closeDialog }, 'Закрыть')
      )
    ]);
  }

  function openCapoPicker(song) {
    const ctx = makeCtx(song);
    const set = setContextSet();
    const inSet = !!(set && set.songIds.includes(song.id));
    const easyShapes = ['C', 'G', 'D', 'A', 'E', 'Am', 'Em', 'Dm'];
    const grid = h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px' } });
    for (let f = 0; f <= 12; f++) {
      const shapes = f ? Chords.capoKey(ctx.current || ctx.original, f) : (ctx.current || ctx.original);
      grid.append(h('button', {
        class: 'pill' + (ctx.capo === f ? ' on' : ''), style: { justifyContent: 'center', height: '46px', flexDirection: 'column', gap: '0' },
        onclick: () => { if (inSet) Store.updateSetItem(set.id, song.id, { capo: f }); else Store.updateSong(song.id, { capo: f }); closeDialog(); renderLayer(); renderHome(); }
      }, String(f), h('span', { class: 'sub' }, (shapes || '—') + (f > 0 && easyShapes.includes(shapes) ? ' · удобно' : ''))));
    }
    openDialog('Каподастр', [
      h('p', { style: { color: 'var(--muted)', fontSize: '13.5px', margin: '0 0 12px' } }, 'Лад каподастра и фигуры, которые играть. Звучит: ' + (ctx.current || ctx.original || '—') + '. «Удобно» — открытые фигуры без баррэ.' + (inSet ? ' Меняется только в списке «' + set.name + '».' : '')),
      grid,
      h('div', { class: 'dialog-row' }, h('button', { class: 'btn primary', onclick: closeDialog }, 'Закрыть'))
    ]);
  }

  // ============================================================ автопрокрутка
  function toggleAutoscroll(song) {
    if (ui.auto.on) { stopAutoscroll(); renderLayer(); }
    else { ui.auto.on = true; renderLayer(); startAutoscroll(); }
  }
  function startAutoscroll() {
    stopAutoscroll();
    const content = $('.song-screen .song-content');
    if (!content) return;
    ui.auto.raf = requestAnimationFrame(step);
    ui.auto.last = performance.now();
    function step(now) {
      if (!ui.auto.on) return;
      const dt = Math.min(0.1, (now - ui.auto.last) / 1000);
      ui.auto.last = now;
      const speed = 14 * (S().autoscroll || 2); // px/сек
      content.scrollTop += speed * dt;
      if (content.scrollTop + content.clientHeight >= content.scrollHeight - 1) {
        stopAutoscroll();
        const btn = $('.song-tools .pill.on');
        return;
      }
      ui.auto.raf = requestAnimationFrame(step);
    }
  }
  function stopAutoscroll() {
    ui.auto.on = false;
    if (ui.auto.raf) cancelAnimationFrame(ui.auto.raf);
    ui.auto.raf = 0;
  }

  // ============================================================ авто-переход страниц
  // Если в настройках выбран интервал, в режиме «Слова» страницы перелистываются сами.
  // На последней странице песни, открытой из списка «Служение», открывается следующая песня.
  function clearAutoNext() {
    if (ui.autoNext.timer) { clearTimeout(ui.autoNext.timer); ui.autoNext.timer = 0; }
  }
  function scheduleAutoNext() {
    clearAutoNext();
    const sec = Number(S().autoNext) || 0;
    if (!sec || !ui.layer || ui.layer.type !== 'song' || ui.mode !== 'words' || ui.stage.open) return;
    ui.autoNext.timer = setTimeout(() => {
      ui.autoNext.timer = 0;
      if (!ui.layer || ui.layer.type !== 'song' || ui.mode !== 'words' || ui.stage.open) return;
      if (ui.page < ui.pages - 1) { goPage(1); return; }
      const set = setContextSet();
      const song = currentLayerSong();
      const idx = set && song ? set.songIds.indexOf(song.id) : -1;
      if (set && idx >= 0 && idx < set.songIds.length - 1) openSong(set.songIds[idx + 1], { setContext: set.id });
    }, sec * 1000);
  }

  // ============================================================ история и сортировка
  function openPlayedDialog(song) {
    const lp = Store.lastPlayed(song);
    const today = todayStr();
    const dateInp = h('input', { type: 'date', value: today, max: today });
    const svcInp = h('input', { type: 'text', placeholder: 'Например: Воскресное служение', maxlength: 60, value: lp && lp.date === today ? (lp.service || '') : '' });
    const names = [];
    for (const set of Store.get().sets) if (set.name && !names.includes(set.name)) names.push(set.name);
    for (const nm of Store.playedServices()) if (!names.includes(nm)) names.push(nm);
    const chips = names.length ? h('div', { class: 'chip-row' }, names.slice(0, 8).map(nm =>
      h('button', { class: 'pill', type: 'button', onclick: () => { svcInp.value = nm; } }, nm))) : null;
    openDialog('Играли на служении', [
      h('label', { class: 'field' }, h('span', null, 'Дата'), dateInp),
      h('label', { class: 'field' }, h('span', null, 'Служение (необязательно)'), svcInp),
      chips,
      h('div', { class: 'dialog-row' },
        h('button', { class: 'btn', onclick: closeDialog }, 'Отмена'),
        h('button', { class: 'btn primary', onclick: () => {
          const date = /^\d{4}-\d{2}-\d{2}$/.test(dateInp.value) ? dateInp.value : todayStr();
          const service = svcInp.value.trim();
          Store.markPlayed(song.id, { date: date, service: service });
          closeDialog();
          if (ui.layer && ui.layer.type === 'song') renderLayer();
          renderHome();
          toast('Отмечено: ' + fmtLong(date) + (service ? ' · ' + service : ''));
        } }, icon('check'), 'Отметить')
      )
    ]);
  }

  function openHistoryDialog(song) {
    const cur = Store.getSong(song.id) || song;
    const list = (cur.played || []).slice().sort((a, b) => (b.at || 0) - (a.at || 0));
    const rows = list.length ? list.map(p => h('div', { class: 'hist-row' },
      h('div', { class: 'hist-main' },
        h('b', null, fmtLong(p.date)),
        p.service ? h('span', null, p.service) : null
      ),
      h('button', { class: 'iconbtn sm', 'aria-label': 'Удалить отметку', onclick: () => {
        Store.unmarkPlayed(cur.id, p.date);
        renderHome();
        if (ui.layer && ui.layer.type === 'song') renderLayer();
        openHistoryDialog(Store.getSong(cur.id) || cur);
      } }, icon('x'))
    )) : [h('p', { style: { color: 'var(--muted)', margin: '0 0 8px' } }, 'Пока не отмечено.')];
    openDialog('История песни', [
      h('p', { class: 'hist-title' }, cur.title),
      h('div', { class: 'hist-list' }, rows),
      h('div', { class: 'dialog-row' },
        h('button', { class: 'btn', onclick: closeDialog }, 'Закрыть'),
        h('button', { class: 'btn primary', onclick: () => openPlayedDialog(cur) }, icon('plus'), 'Отметить')
      )
    ]);
  }

  // ============================================================ меню песни
  // ============================================================ темы (теги)
  // Выбор тем: чипы существующих тем (нажатие — выбрать/снять) + поле для новой темы.
  // Хранит выбор в meta.tags (массив строк).
  function buildTagPicker(meta, label) {
    if (!Array.isArray(meta.tags)) meta.tags = Store.normalizeTags(meta.tags || []);
    const all = Store.allTags().map(t => t.name);
    const inp = h('input', { type: 'text', placeholder: 'Новая тема', maxlength: 30, 'aria-label': 'Новая тема' });
    const chips = h('div', { class: 'chip-row tags-chips' });
    const render = () => {
      clear(chips);
      const names = all.slice();
      for (const t of meta.tags) if (!names.some(x => Store.tagKey(x) === Store.tagKey(t))) names.push(t);
      if (!names.length) chips.append(h('span', { class: 'tags-empty' }, 'Тем пока нет — впишите первую в поле выше.'));
      for (const name of names) {
        const on = meta.tags.some(x => Store.tagKey(x) === Store.tagKey(name));
        chips.append(h('button', {
          class: 'pill' + (on ? ' on' : ''), type: 'button', 'aria-pressed': String(on),
          onclick: () => {
            if (on) meta.tags = meta.tags.filter(x => Store.tagKey(x) !== Store.tagKey(name));
            else meta.tags.push(name);
            render();
          }
        }, on ? icon('check') : null, name));
      }
    };
    const add = () => {
      const t = Store.normalizeTags([inp.value])[0];
      if (!t) { inp.focus(); return; }
      if (!meta.tags.some(x => Store.tagKey(x) === Store.tagKey(t))) meta.tags.push(t);
      if (!all.some(x => Store.tagKey(x) === Store.tagKey(t))) all.push(t);
      inp.value = '';
      render();
    };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
    render();
    return h('div', { class: 'tags-pick' },
      h('div', { class: 'field' }, h('span', null, label || 'Темы (нажмите, чтобы выбрать, или добавьте новую)'),
        h('div', { class: 'tag-add' }, inp, h('button', { class: 'btn sm', type: 'button', onclick: add }, icon('plus'), 'Добавить'))),
      chips
    );
  }

  function openTagsDialog(song) {
    const cur = Store.getSong(song.id) || song;
    const meta = { tags: (cur.tags || []).slice() };
    openDialog('Темы песни', [
      h('p', { class: 'hist-title' }, cur.title),
      buildTagPicker(meta, 'Выберите темы или добавьте новую'),
      h('div', { class: 'dialog-row' },
        h('button', { class: 'btn', onclick: closeDialog }, 'Отмена'),
        h('button', { class: 'btn primary', onclick: () => {
          const tags = Store.normalizeTags(meta.tags);
          Store.setTags(cur.id, tags);
          closeDialog();
          if (ui.layer && ui.layer.type === 'song') renderLayer();
          renderHome();
          toast(tags.length ? 'Темы: ' + tags.join(', ') : 'Темы убраны');
        } }, icon('check'), 'Сохранить'))
    ]);
  }

  // ============================================================ меню песни
  // Сгруппированная шторка: быстрые действия, структура, темы и история,
  // слайды/печать/файлы; удаление — отдельно внизу.
  // ============================================================ партии инструментов
  // Партия — свой текст для каждого инструмента: слова для вокалиста, аккорды для гитары, табы для баса, заметки для ударных.
  const PART_PRESETS = [['Вокал', 'text'], ['Гитара', 'chords'], ['Клавиши', 'chords'], ['Бас', 'tabs'], ['Ударные', 'notes'], ['Другое', 'text']];
  const PART_TYPE_LABELS = { chords: 'С аккордами', text: 'Только текст', tabs: 'Табулатура', notes: 'Заметки' };
  function partTypeName(t) { return PART_TYPE_LABELS[t] || PART_TYPE_LABELS.chords; }
  function partFirstLine(p) { const l = String(p.body || '').split('\n').map(x => x.trim()).find(Boolean); return l ? l.slice(0, 40) : ''; }
  function partsSub(song) {
    const parts = song.parts || [];
    if (!parts.length) return 'пока нет — добавить';
    return parts.map(p => p.instrument).join(', ').slice(0, 48);
  }
  // Текст партии для показа: строки аккордов пересчитываются в текущую тональность песни (тот же парсер и Chords, что у песни).
  function partPreview(song, part) {
    const ctx = makeCtx(song);
    const raw = String(part.body || '');
    if (!raw.trim()) return '';
    if (part.type !== 'chords') return raw;
    return raw.replace(/\r\n?/g, '\n').split('\n').map(line => {
      if (!line.trim() || !Parser.isChordLine(line)) return line;
      return (ctx.steps || ctx.flats) ? Chords.transposeChordLine(line, ctx.steps || 0, ctx.flats) : line;
    }).join('\n');
  }
  // ============================================================ партии в экране песни (часть 2)
  // Партия показывается своим текстом: аккорды пересчитываются в текущую тональность песни,
  // «Вокал» и другие текстовые партии — слова крупно, табулатура и заметки — моноширинным текстом.
  function partFontSize(part) {
    return part && part.type === 'text' ? Math.max(26, Math.round(S().wordsFont * 1.3)) : S().wordsFont;
  }
  function partEmptyHint(part) {
    return 'В партии «' + part.instrument + '» пока нет текста. Добавьте его: меню песни → Партии → «Партии инструментов».';
  }
  function buildPartNodes(song, part, ctx) {
    let parsed = { sections: [], blocks: [] };
    try { parsed = Parser.parseBody(String(part.body || '')); } catch (e) {}
    const withChords = part.type === 'chords';
    const pctx = Object.assign({}, ctx, { showSections: true, showCues: false, lineCues: null });
    const nodes = [];
    for (const sec of (parsed.sections || [])) {
      const node = buildSectionNode(sec, pctx, withChords, undefined);
      if (node && node.childNodes.length) nodes.push(node);
    }
    return nodes;
  }
  function buildPartsBar(parts, activePart) {
    const bar = h('div', { class: 'parts-bar', role: 'tablist', 'aria-label': 'Партии' });
    bar.append(h('button', { class: 'part-chip' + (!activePart ? ' on' : ''), role: 'tab', 'aria-selected': !activePart ? 'true' : 'false', 'data-part': '', onclick: () => setPart(null) }, 'Песня'));
    for (const p of parts) {
      const on = !!activePart && activePart.id === p.id;
      bar.append(h('button', { class: 'part-chip' + (on ? ' on' : ''), role: 'tab', 'aria-selected': on ? 'true' : 'false', 'data-part': p.instrument, onclick: () => setPart(p.id) }, 'Партия: ' + p.instrument));
    }
    return bar;
  }
  function setPart(partId) {
    ui.partId = partId || null;
    ui.page = 0;
    stopAutoscroll();
    renderLayer();
  }
  function printPart(song, part) {
    const paper = $('#print-sheet');
    clear(paper);
    const ctx = makeCtx(song);
    paper.append(h('h1', null, song.title));
    const meta = [song.author, 'Партия: ' + part.instrument + ' · ' + partTypeName(part.type),
      song.key ? 'Тональность: ' + (ctx.current || ctx.original) + (ctx.capo ? ', капо ' + ctx.capo : '') : ''].filter(Boolean).join(' · ');
    if (meta) paper.append(h('div', { class: 'meta' }, meta));
    if (part.type === 'tabs' || part.type === 'notes') {
      if (String(part.body || '').trim()) paper.append(h('pre', { class: 'part-print-pre' }, part.body));
    } else {
      for (const node of buildPartNodes(song, part, ctx)) paper.append(node);
    }
    try { window.print(); } catch (e) { toast('Печать недоступна в этом браузере'); }
  }
  function openPrintPartDialog(songId) {
    const song = Store.getSong(songId);
    if (!song) return;
    const parts = song.parts || [];
    if (!parts.length) {
      openDialog('Печать партии', [
        h('p', { class: 'audio-hint' }, 'У этой песни пока нет партий. Добавьте партию: меню песни → Партии → «Партии инструментов».'),
        h('div', { class: 'dialog-row' }, h('button', { class: 'btn primary', onclick: closeDialog }, 'Понятно'))
      ]);
      return;
    }
    const rows = parts.map(p => h('button', { class: 'menu-item part-print-row', 'data-part': p.instrument, onclick: () => { closeDialog(); printPart(song, p); } },
      icon('printer'),
      h('span', { class: 'mi-main' }, h('b', null, p.instrument), h('span', { class: 'mi-sub' }, partTypeName(p.type) + ' · ' + (String(partPreview(song, p)).split('\n').map(x => x.trim()).find(Boolean) || 'пусто'))),
      icon('chevR')));
    openDialog('Печать партии', [
      menuGroup(null, rows),
      h('p', { class: 'audio-hint' }, 'Печатается только текст партии; аккорды — в тональности песни.'),
      h('div', { class: 'dialog-row' }, h('button', { class: 'btn', onclick: closeDialog }, 'Закрыть'))
    ]);
  }
  function openPartsDialog(songId, keepScroll) {
    const song = Store.getSong(songId);
    if (!song) return;
    const parts = song.parts || [];
    const rows = parts.map(p => h('button', { class: 'menu-item part-row', 'data-part': p.instrument, onclick: () => { closeDialog(); openPartEditor(songId, p.id); } },
      icon('edit'),
      h('span', { class: 'mi-main' }, h('b', null, p.instrument), h('span', { class: 'mi-sub' }, partTypeName(p.type) + (partFirstLine(p) ? ' · ' + partFirstLine(p) : ' · пусто'))),
      icon('chevR')));
    openDialog('Партии', [
      parts.length ? menuGroup(null, rows) : h('p', { class: 'audio-hint' }, 'Пока нет ни одной партии. Партия — это свой текст для каждого инструмента: слова для вокалиста, аккорды для гитары, табы для баса, заметки для ударных.'),
      h('p', { class: 'audio-hint' }, 'Партии хранятся отдельно от основного текста песни.'),
      h('div', { class: 'dialog-row' }, h('button', { class: 'btn primary', onclick: () => { closeDialog(); openPartPresets(songId); } }, 'Добавить партию')),
      h('div', { class: 'dialog-row' }, h('button', { class: 'btn', onclick: closeDialog }, 'Закрыть'))
    ]);
    if (keepScroll) { const d = $('#dialog'); if (d) d.scrollTop = keepScroll; }
  }
  function openPartPresets(songId) {
    const rows = PART_PRESETS.map(([name, type]) => h('button', { class: 'menu-item part-preset', 'data-preset': name, onclick: () => {
      const p = Store.addPart(songId, { instrument: name, type: type, body: '' });
      closeDialog();
      if (!p) { toast('Больше 12 партий не бывает'); openPartsDialog(songId); return; }
      openPartEditor(songId, p.id);
    } }, icon('plus'), h('span', { class: 'mi-main' }, h('b', null, name), h('span', { class: 'mi-sub' }, partTypeName(type))), icon('chevR')));
    openDialog('Новая партия', [
      menuGroup('Инструмент', rows),
      h('p', { class: 'audio-hint' }, 'Название можно поменять в редакторе партии.'),
      h('div', { class: 'dialog-row' }, h('button', { class: 'btn', onclick: () => { closeDialog(); openPartsDialog(songId); } }, 'Назад'))
    ]);
  }
  function openPartEditor(songId, partId) {
    const song = Store.getSong(songId);
    const part = song && (song.parts || []).find(p => p.id === partId);
    if (!part) { openPartsDialog(songId); return; }
    const nameInp = h('input', { type: 'text', value: part.instrument, maxlength: 40, 'aria-label': 'Название партии', autocapitalize: 'off', autocomplete: 'off' });
    const typeSel = h('select', { 'aria-label': 'Тип партии' }, [['chords', 'С аккордами'], ['text', 'Только текст'], ['tabs', 'Табулатура'], ['notes', 'Заметки']].map(([v, l]) => h('option', { value: v }, l)));
    typeSel.value = part.type;
    const ta = h('textarea', { 'aria-label': 'Текст партии', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', placeholder: 'Например:\nAm        Dm\nСлова песни для этого инструмента' });
    ta.value = part.body;
    ta.style.minHeight = '170px';
    const prev = h('div', { class: 'part-preview' });
    const updatePrev = () => {
      const txt = partPreview(song, { type: typeSel.value, body: ta.value });
      prev.textContent = txt.trim() ? txt : 'Пока пусто — вставьте текст партии.';
      prev.classList.toggle('empty', !txt.trim());
    };
    ta.addEventListener('input', updatePrev);
    typeSel.addEventListener('change', updatePrev);
    updatePrev();
    const save = () => {
      const name = nameInp.value.replace(/\s+/g, ' ').trim() || 'Партия';
      Store.updatePart(songId, partId, { instrument: name, type: typeSel.value, body: ta.value });
      closeDialog();
      toast('Партия сохранена: ' + name);
    };
    openDialog('Партия', [
      h('label', { class: 'field' }, h('span', null, 'Инструмент или название'), nameInp),
      h('label', { class: 'field' }, h('span', null, 'Что это'), typeSel),
      h('label', { class: 'field' }, h('span', null, 'Текст партии'), ta, h('div', { class: 'help' }, 'Аккорды — строкой над словами, как в песне. Строки аккордов показываются в тональности песни.')),
      h('div', { class: 'field' }, h('span', null, 'Как будет в тональности песни'), prev),
      h('div', { class: 'dialog-row' },
        h('button', { class: 'btn primary', onclick: save }, 'Сохранить'),
        h('button', { class: 'btn', onclick: () => { closeDialog(); openPartsDialog(songId); } }, 'Отмена')),
      h('div', { class: 'dialog-row' },
        h('button', { class: 'btn danger', onclick: () => confirmDialog('Удалить партию?', '«' + part.instrument + '» будет удалена из песни.', 'Удалить', () => { Store.removePart(songId, partId); openPartsDialog(songId); toast('Партия удалена'); }, true) }, 'Удалить партию'))
    ]);
  }
  // «Куплетов на экране»: на узком экране переключатель прячется из панели песни, поэтому он есть и в меню ⋯.
  function openPerPageDialog() {
    const rebuild = () => {
      openDialog('Куплетов на экране', [
        h('p', { class: 'pp-info' }, 'Сколько куплетов показывать на одном экране в режиме «Слова». «Авто» — сколько поместится по высоте.'),
        h('div', { class: 'perpage-row' },
          h('div', { class: 'pp-opt-t' }, 'Куплетов на экране'),
          h('div', { class: 'seg', role: 'group', 'aria-label': 'Куплетов на экране' },
            [[1, '1'], [2, '2'], [3, '3'], ['auto', 'Авто']].map(([v, label]) =>
              h('button', { class: String(S().perPage) === String(v) ? 'on' : '', onclick: () => { S().perPage = v; Store.saveNow(); ui.page = 0; rebuild(); renderLayer(); } }, label)))),
        h('div', { class: 'dialog-row' }, h('button', { class: 'btn primary', onclick: closeDialog }, 'Готово'))
      ]);
    };
    rebuild();
  }
  // ============================================================ аппликатуры аккордов (пианино)
  // Для каждого аккорда песни — мини-клавиатура: какие клавиши нажать (v1.2.27, адаптировано к шторкам).
  const PIANO_NAMES = ['До', 'До#', 'Ре', 'Ре#', 'Ми', 'Фа', 'Фа#', 'Соль', 'Соль#', 'Ля', 'Ля#', 'Си'];
  const PIANO_WHITE = [0, 2, 4, 5, 7, 9, 11];
  const PIANO_BLACK = [[1, 0], [3, 1], [6, 3], [8, 4], [10, 5]];
  function chordIntervals(suffix) {
    const s = String(suffix || '');
    if (/^(dim|°|o)/.test(s)) return [0, 3, 6];
    if (/^(aug|\+)/.test(s)) return [0, 4, 8];
    if (/sus2/.test(s)) return [0, 2, 7];
    if (/sus/.test(s)) return [0, 5, 7];
    const minor = /^m(?!aj)/.test(s);
    const iv = minor ? [0, 3, 7] : [0, 4, 7];
    if (/maj7|Δ/.test(s)) iv.push(11);
    else if (/7/.test(s)) iv.push(10);
    if (/9/.test(s)) { iv.push(2); if (!/7|maj7/.test(s)) iv.push(10); }
    else if (/add9|add2/.test(s)) iv.push(2);
    else if (/6/.test(s) && !/7/.test(s)) iv.push(9);
    return iv;
  }
  function pianoChord(token) {
    const g = Chords.parse(token);
    if (!g) return null;
    const root = Chords.NOTES[g.root];
    if (root === undefined) return null;
    const pcs = [];
    for (const i of chordIntervals(g.suffix)) {
      const pc = ((root + i) % 12 + 12) % 12;
      if (pcs.indexOf(pc) < 0) pcs.push(pc);
    }
    let bass = null;
    if (g.bass && Chords.NOTES[g.bass] !== undefined) {
      bass = Chords.NOTES[g.bass];
      if (pcs.indexOf(bass) < 0) pcs.push(bass);
    }
    return { pcs: pcs, bass: bass };
  }
  function pianoSvg(pc) {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 140 84'); svg.setAttribute('class', 'piano'); svg.setAttribute('aria-hidden', 'true');
    const rect = (x, y, w, hh, rx, cls) => {
      const r = document.createElementNS(NS, 'rect');
      r.setAttribute('x', x); r.setAttribute('y', y); r.setAttribute('width', w); r.setAttribute('height', hh); r.setAttribute('rx', rx);
      r.setAttribute('class', cls);
      svg.append(r);
    };
    PIANO_WHITE.forEach((n, i) => {
      rect(i * 20 + 1, 1, 18, 82, 3, 'pk' + (pc.pcs.indexOf(n) >= 0 ? ' on' : '') + (pc.bass === n ? ' bass' : ''));
    });
    PIANO_BLACK.forEach(([n, wi]) => {
      rect(wi * 20 + 13, 1, 12, 50, 2.5, 'pk bk' + (pc.pcs.indexOf(n) >= 0 ? ' on' : ''));
    });
    return svg;
  }

  function songChords(song) {
    const ctx = makeCtx(song);
    const letter = (tok) => (!ctx.steps ? Chords.normalizeChord(tok) : Chords.shift(tok, ctx.steps, ctx.flats));
    const out = [], seen = new Set();
    const add = (tok) => {
      if (!tok || /^N\.?\s?C\.?$/i.test(tok)) return;
      const name = letter(tok);
      if (!Chords.isChord(name)) return;
      const key = name.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key); out.push(name);
    };
    let blocks = [];
    try { blocks = Parser.parseBody(song.body).blocks || []; } catch (e) { blocks = []; }
    for (const b of blocks) {
      if (b.type === 'chord' && b.chords) {
        for (const t of (Parser.chordLineTokens(b.chords) || [])) if (!t.mark) add(t.token);
      } else if (b.type === 'pair') {
        if (b.chords) for (const t of (Parser.chordLineTokens(b.chords) || [])) if (!t.mark) add(t.token);
        if (b.trail) for (const t of (Parser.chordLineTokens(b.trail) || [])) if (!t.mark) add(t.token);
      }
      if (out.length >= 30) break;
    }
    return { names: out, ctx: ctx };
  }
  // Гитара: готовые аппликатуры в стандартном строе. Строки слева направо — от низкой E до высокой e;
  // x — струну не играть, 0 — открытая, цифра — лад. Ля-диез = си-бемоль (B в русской нотации).
  const GUITAR_SHAPES = {
    '0:': 'x32010', '1:': 'x43121', '2:': 'xx0232', '3:': 'xx1343', '4:': '022100', '5:': '133211', '6:': '244322', '7:': '320003', '8:': '466544', '9:': 'x02220', '10:': 'x13331', '11:': 'x24442',
    '0:m': 'x35543', '1:m': 'x46654', '2:m': 'xx0231', '3:m': 'x68876', '4:m': '022000', '5:m': '133111', '6:m': '244222', '7:m': '355333', '8:m': '466444', '9:m': 'x02210', '10:m': 'x13321', '11:m': 'x24432',
    '0:7': 'x32310', '1:7': 'x43424', '2:7': 'xx0212', '3:7': 'xx1323', '4:7': '020100', '5:7': '131211', '6:7': '242322', '7:7': '320001', '8:7': '464544', '9:7': 'x02020', '10:7': 'x13131', '11:7': 'x21202',
    '0:m7': 'x35343', '1:m7': 'x46454', '2:m7': 'xx0211', '3:m7': 'x68676', '4:m7': '022030', '5:m7': '131111', '6:m7': '242222', '7:m7': '353333', '8:m7': '464444', '9:m7': 'x02010', '10:m7': 'x13121', '11:m7': 'x24232',
    '0:sus4': 'x33011', '2:sus4': 'xx0233', '4:sus4': '022200', '7:sus4': '330013', '9:sus4': 'x02230'
  };
  // Если точной аппликатуры нет — берём ближайшую по смыслу (dim → m, 9 → 7, sus2 → sus4, aug → мажор и т. п.).
  const GUITAR_FALLBACK = { 'dim': 'm', 'm6': 'm', 'm7': 'm', '7': '', 'maj7': '', '6': '', 'add9': '', '9': '7', 'm9': 'm7', 'sus2': 'sus4', 'aug': '', 'sus4': '' };
  function guitarQuality(suffix) {
    const s = String(suffix || '');
    if (/^(dim|°|o)/.test(s)) return 'dim';
    if (/^(aug|\+)/.test(s)) return 'aug';
    if (/sus2/.test(s)) return 'sus2';
    if (/sus/.test(s)) return 'sus4';
    const minor = /^m(?!aj)/.test(s);
    if (minor) {
      if (/maj7|Δ/.test(s)) return 'm';
      if (/9/.test(s)) return 'm9';
      if (/7/.test(s)) return 'm7';
      if (/6/.test(s)) return 'm6';
      return 'm';
    }
    if (/maj7|Δ/.test(s)) return 'maj7';
    if (/9/.test(s)) return '9';
    if (/7/.test(s)) return '7';
    if (/6/.test(s)) return '6';
    if (/add9|add2/.test(s)) return 'add9';
    return '';
  }
  function guitarShape(token) {
    const g = Chords.parse(token);
    if (!g) return null;
    const pc = Chords.NOTES[g.root];
    if (pc === undefined) return null;
    let q = guitarQuality(g.suffix);
    for (let i = 0; i < 4; i++) {
      const str = GUITAR_SHAPES[pc + ':' + q];
      if (str) return { frets: str.split('').map(c => (c === 'x' ? -1 : Number(c))) };
      if (!(q in GUITAR_FALLBACK)) break;
      q = GUITAR_FALLBACK[q];
    }
    return null;
  }
  function guitarSvg(shape) {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 140 84'); svg.setAttribute('class', 'guitar'); svg.setAttribute('aria-hidden', 'true');
    const TOP = 15, FH = 17, X0 = 20, DX = 20.4, BOT = TOP + FH * 4;
    const line = (x1, y1, x2, y2, cls, w) => {
      const l = document.createElementNS(NS, 'line');
      l.setAttribute('x1', x1); l.setAttribute('y1', y1); l.setAttribute('x2', x2); l.setAttribute('y2', y2);
      l.setAttribute('class', cls); if (w) l.setAttribute('stroke-width', w);
      svg.append(l);
    };
    const text = (x, y, str, cls) => {
      const t = document.createElementNS(NS, 'text');
      t.setAttribute('x', x); t.setAttribute('y', y); t.setAttribute('class', cls); t.textContent = str;
      svg.append(t);
    };
    line(X0 - 4, TOP, X0 + DX * 5 + 4, TOP, 'gt-nut', 3);
    for (let k = 1; k <= 4; k++) line(X0 - 4, TOP + k * FH, X0 + DX * 5 + 4, TOP + k * FH, 'gt-fret', 1);
    for (let i = 0; i < 6; i++) line(X0 + i * DX, TOP, X0 + i * DX, BOT, 'gt-str', 1);
    const positive = shape.frets.filter(f => f > 0);
    const base = positive.length ? Math.min.apply(null, positive) : 1;
    if (base > 1) text(3, TOP + FH - 3, String(base), 'gt-base');
    for (let i = 0; i < 6; i++) {
      const f = shape.frets[i];
      const x = X0 + i * DX;
      if (f < 0) { text(x, 10, '×', 'gt-mark'); continue; }
      if (f === 0) { text(x, 10, '○', 'gt-mark'); continue; }
      const c = document.createElementNS(NS, 'circle');
      c.setAttribute('cx', x); c.setAttribute('cy', TOP + (f - base) * FH + FH / 2); c.setAttribute('r', 5);
      c.setAttribute('class', 'gt-dot');
      svg.append(c);
    }
    return svg;
  }
  function openChordShapes(song) {
    const res = songChords(song);
    const view = S().shapeView === 'guitar' ? 'guitar' : 'piano';
    const cards = [];
    for (const name of res.names) {
      const pc = pianoChord(name);
      if (!pc) continue;
      let pic;
      if (view === 'guitar') {
        const gs = guitarShape(name);
        pic = gs ? guitarSvg(gs) : h('div', { class: 'pc-noshape' }, 'Нет готовой аппликатуры — откройте «Пианино»');
      } else {
        pic = pianoSvg(pc);
      }
      cards.push(h('div', { class: 'piano-card' },
        h('div', { class: 'pc-name' }, name),
        pic,
        h('div', { class: 'pc-notes' }, pc.pcs.map(n => PIANO_NAMES[n]).join(' · '))));
    }
    const notes = [];
    if (res.ctx.current && res.ctx.current !== res.ctx.original) notes.push('Тональность: ' + res.ctx.original + ' → ' + res.ctx.current);
    else if (res.ctx.current) notes.push('Тональность: ' + res.ctx.current);
    if (res.ctx.capo) notes.push('Капо ' + res.ctx.capo + ': аккорды как на экране — аппликатуры для капо');
    const lead = notes.length ? notes.join(' · ') : (view === 'guitar' ? 'Гитара: аппликатуры для каждого аккорда песни' : 'Пианино: какие клавиши нажать для каждого аккорда песни');
    const seg = h('div', { class: 'seg shape-seg', role: 'group', 'aria-label': 'Инструмент' },
      [['piano', 'Пианино'], ['guitar', 'Гитара']].map(([v, label]) =>
        h('button', { class: view === v ? 'on' : '', onclick: () => { if (view !== v) { S().shapeView = v; Store.saveNow(); openChordShapes(song); } } }, label)));
    const hint = view === 'guitar'
      ? 'Стандартный строй: точки — где прижать струну, ○ — открытая, × — не играть. Цифра слева — с какого лада схема.'
      : 'Нажатые клавиши подсвечены; у слэш-аккорда бас обведён.';
    openDialog('Аппликатуры аккордов', [
      h('p', { class: 'wn-lead' }, lead),
      seg,
      h('p', { class: 'shape-hint' }, hint),
      cards.length
        ? h('div', { class: 'piano-grid' }, cards)
        : h('p', { class: 'audio-hint' }, 'В этой песне нет аккордов — аппликатуры показывать не для чего.'),
      h('div', { class: 'dialog-row' }, h('button', { class: 'btn primary', onclick: closeDialog }, 'Готово'))
    ]);
  }

  // ============================================================ версии на других языках
  // Одна песня на русском, украинском, польском, английском — связанные записи библиотеки.
  // Связь — общий linkId; язык каждой версии выбирается в этой же шторке.
  const LANGS = [['ru', 'Русский'], ['ua', 'Українська'], ['pl', 'Polski'], ['en', 'English']];
  function langLabel(code) { const l = LANGS.find(x => x[0] === code); return l ? l[1] : 'язык не указан'; }
  function linkedSongs(song) {
    if (!song || !song.linkId) return [];
    return Store.get().songs.filter(s => s.linkId === song.linkId && s.id !== song.id);
  }
  function langVersionsSub(song) {
    const linked = linkedSongs(song);
    if (!linked.length) return 'связать с той же песней на другом языке';
    return linked.map(s => langLabel(s.lang)).join(' · ');
  }
  function openLangVersions(song) {
    const linked = linkedSongs(song);
    const rows = [];
    rows.push(h('div', { class: 'set-card' },
      h('div', { class: 'sc-head' }, h('div', { class: 'sc-label' }, 'Язык этой версии')),
      h('div', { class: 'sc-ctl' }, h('div', { class: 'seg', role: 'group', 'aria-label': 'Язык этой версии' },
        LANGS.map(([v, label]) => h('button', {
          class: song.lang === v ? 'on' : '',
          onclick: (e) => {
            Store.updateSong(song.id, { lang: song.lang === v ? '' : v });
            openLangVersions(Store.getSong(song.id));
          }
        }, label))))));
    if (linked.length) {
      rows.push(menuGroup('Другие версии', linked.map(s =>
        menuRow('list', s.title, langLabel(s.lang) + (s.key ? ' · тон. ' + s.key : ''), () => {
          const ctx = ui.setContext;
          openSong(s.id, { setContext: ctx });
        }))));
    }
    rows.push(menuGroup(null, [
      menuRow('plus', 'Связать с песней из библиотеки', 'Та же песня на другом языке', () => openLinkPicker(song)),
      linked.length ? menuRow('x', 'Отвязать эту версию', 'Песни останутся, связь уберётся', () => {
        Store.updateSong(song.id, { linkId: '' });
        toast('Связь убрана');
        openLangVersions(Store.getSong(song.id));
      }, { chev: false }) : null
    ].filter(Boolean)));
    openDialog('Версии на других языках', [
      h('p', { class: 'pp-info' }, '«' + song.title + '» — ' + langLabel(song.lang) + '. Связанные версии переключаются одним нажатием, список служения не теряется.'),
      ...rows,
      h('div', { class: 'dialog-row' }, h('button', { class: 'btn primary', onclick: closeDialog }, 'Готово'))
    ]);
  }
  function openLinkPicker(song) {
    const others = Store.get().songs.filter(s => s.id !== song.id)
      .sort((a, b) => a.title.localeCompare(b.title, 'ru'));
    if (!others.length) { toast('В библиотеке нет других песен'); return; }
    const list = h('div', { class: 'link-list' });
    const render = (q) => {
      clear(list);
      const qq = shareNorm(q);
      const found = others.filter(s => !qq || shareNorm(s.title + ' ' + s.author).includes(qq)).slice(0, 40);
      if (!found.length) { list.append(h('p', { class: 'audio-hint' }, 'Ничего не нашлось.')); return; }
      for (const s of found) {
        list.append(menuRow('list', s.title, langLabel(s.lang) + (s.author ? ' · ' + s.author : ''), () => {
          const linkId = song.linkId || s.linkId || ('lng' + Date.now().toString(36));
          Store.updateSong(song.id, { linkId: linkId });
          Store.updateSong(s.id, { linkId: linkId });
          toast('Версии связаны');
          openLangVersions(Store.getSong(song.id));
        }));
      }
    };
    const input = h('input', { type: 'search', placeholder: 'Найти песню', 'aria-label': 'Поиск песни для связи', oninput: () => render(input.value) });
    render('');
    openDialog('Связать с песней', [
      h('label', { class: 'field' }, input),
      list,
      h('div', { class: 'dialog-row' }, h('button', { class: 'btn', onclick: () => openLangVersions(Store.getSong(song.id)) }, 'Назад'))
    ]);
  }

  // ============================================================ отчёт «что играли» (CCLI)
  function playedReportRows(days) {
    const since = Date.now() - days * 86400000;
    const rows = [];
    for (const s of Store.get().songs) {
      for (const p of (s.played || [])) {
        const at = p.at || (parseDate(p.date) ? parseDate(p.date).getTime() : 0);
        if (at >= since) rows.push({ date: p.date, service: p.service || '', title: s.title, author: s.author || '', ccli: s.ccli || '' });
      }
    }
    rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.title.localeCompare(b.title, 'ru')));
    return rows;
  }
  function openPlayedReport() {
    const periods = [[30, 'За месяц'], [90, 'За 3 месяца'], [365, 'За год']];
    openDialog('Отчёт: что играли', [
      h('p', { class: 'pp-info' }, 'Песни, отмеченные «Играли на служении», одним файлом: дата, название, автор и номер CCLI. Удобно для отчётности и учёта.'),
      menuGroup(null, periods.map(([days, label]) => {
        const rows = playedReportRows(days);
        return menuRow('download', label, rows.length
          ? rows.length + ' ' + plural(rows.length, 'исполнение', 'исполнения', 'исполнений')
          : 'нет отметок за этот срок', () => {
          if (!rows.length) { toast('Нет отметок за этот срок'); return; }
          const esc = (v) => '"' + String(v).replace(/"/g, '""') + '"';
          const csv = '﻿Дата;Служение;Песня;Автор;CCLI\n' +
            rows.map(r => [r.date, r.service, r.title, r.author, r.ccli].map(esc).join(';')).join('\n');
          download('pyupitr-igralli-' + todayStr() + '.csv', csv, 'text/csv;charset=utf-8');
          toast('Отчёт сохранён');
        }, { chev: false });
      })),
      h('div', { class: 'dialog-row' }, h('button', { class: 'btn primary', onclick: closeDialog }, 'Готово'))
    ]);
  }

  // ============================================================ «Как пользоваться»
  const GUIDE_SECTIONS = [
    { t: 'Песни и поиск', b: [
      'Вкладка «Песни» — вся библиотека. Поиск понимает опечатки и ищет по словам песни.',
      'Кнопка фильтра рядом с поиском: сортировка, темы и «Только избранное». Звёздочка ставится в меню песни → «Ещё» → «В избранное».'
    ] },
    { t: 'Экран песни', b: [
      '«Слова» — текст крупно без аккордов, «Аккорды» — с аккордами, «Структура» — только секции, темп и подсказки.',
      '«тон.» — транспонировать, «капо» — каподастр. Шрифт, роль и автопрокрутка — в шторке инструментов (шестерёнка).',
      'Вид аккордов там же: буквами, ступенями (1, 4, 5, 6m) или простые без надстроек. «Аппликатуры аккордов» покажут клавиши пианино или лады гитары.'
    ] },
    { t: 'Сцена', b: [
      '«Сцена» — полноэкранный режим по шагам аранжировки: текущая секция крупно, внизу видно, что дальше.',
      'Чипы секций — прыжок в любую секцию одним нажатием, если аранжировку переиграли на ходу. Выход — крестик с подтверждением.'
    ] },
    { t: 'Список служения', b: [
      'Вкладка «Служение»: порядок песен, тональность и капо только на это воскресенье — библиотека не меняется.',
      '«Команде» — ссылка на список: у другого человека откроется тот же порядок и тональности. «Начать служение» — сцена по списку.'
    ] },
    { t: 'Добавить песню', b: [
      'Вставьте текст с аккордами — куплеты, припев и аккорды определятся сами. Работает на русском, украинском, польском и английском.',
      '«Из файла» — .cho, .txt или OpenSong, можно выбрать несколько файлов сразу: каждая песня добавится сама, дубли пропустятся.'
    ] },
    { t: 'Роли команды', b: [
      'Роль выбирается в настройках и в инструментах песни: вокал видит слова, гитара — аккорды с капо, барабаны — структуру и темп, медиа — порядок секций.',
      'Один список служения — у каждого свой вид, песня при смене роли не собьётся.'
    ] },
    { t: 'Листание и педаль', b: [
      'Стрелки ← → и PageUp/PageDown листают песню и сцену. Bluetooth-педаль работает как PageDown.',
      'Пока открыта шторка или меню, клавиши не листают песню под ней.'
    ] },
    { t: 'Звук: пэд и метроном', b: [
      'Кнопка «Звук» на экране песни: тихий пэд в тональности песни и метроном по её темпу.',
      'Темп можно настучать кнопкой в шторке звука.'
    ] },
    { t: 'ProPresenter', b: [
      'Меню песни → «Презентация для ProPresenter»: файл .pro6 с группами Verse/Chorus в порядке аранжировки и превью слайдов.',
      'Если .pro6 не импортируется — рядом запасной .txt, он импортируется как текст.'
    ] },
    { t: 'Версии на других языках', b: [
      'Меню песни → «Ещё» → «Версии на других языках»: свяжите ту же песню на русском, украинском, польском или английском.',
      'Переключение — одним нажатием, список служения не теряется.'
    ] },
    { t: 'Свои данные', b: [
      'Все песни хранятся только на этом устройстве, приложение работает офлайн.',
      'Настройки → «Данные»: копия библиотеки файлом, восстановление и «Отчёт: что играли» для CCLI.',
      'Там же «Добавить примеры песен»: три песни-образца (аккорды, каподастр и бой, табы), чтобы посмотреть, как всё устроено. Повторное нажатие дублей не создаёт.'
    ] },
    { t: 'Установить на телефон', b: [
      'Android (Chrome): меню браузера → «Установить приложение».',
      'iPhone (Safari): «Поделиться» → «На экран „Домой“».'
    ] }
  ];
  function openGuide() {
    const list = h('div', { class: 'guide-list' });
    const render = (q) => {
      const qq = String(q || '').toLowerCase().replace(/ё/g, 'е').trim();
      clear(list);
      let n = 0;
      for (const sec of GUIDE_SECTIONS) {
        const hay = (sec.t + ' ' + sec.b.join(' ')).toLowerCase().replace(/ё/g, 'е');
        if (qq && hay.indexOf(qq) < 0) continue;
        n++;
        list.append(h('div', { class: 'guide-sec' }, h('div', { class: 'guide-t' }, sec.t), sec.b.map(p => h('p', { class: 'guide-p' }, p))));
      }
      if (!n) list.append(h('p', { class: 'audio-hint' }, 'Ничего не нашлось — попробуйте другое слово.'));
    };
    const input = h('input', { type: 'search', placeholder: 'Найти в подсказках', 'aria-label': 'Поиск по подсказкам', oninput: () => render(input.value) });
    render('');
    openDialog('Как пользоваться', [
      h('label', { class: 'field' }, input),
      list,
      h('div', { class: 'dialog-row' }, h('button', { class: 'btn primary', onclick: closeDialog }, 'Готово'))
    ]);
  }

  function openSongMenu(song) {
    const st = Store.get();
    const set = setContextSet() || (st.sets.length ? st.sets[0] : null);
    const inSet = set && set.songIds.includes(song.id);
    const mainArr = mainArrangement(song);
    const main = [];
    if (set) {
      main.push(menuRow(inSet ? 'list' : 'plus', (inSet ? 'Убрать из списка «' : 'В список «') + set.name + '»', '',
        () => {
          if (inSet) Store.removeFromSet(set.id, song.id); else Store.addToSet(set.id, song.id);
          if (ui.layer && ui.layer.type === 'song') renderLayer();
          renderHome();
          toast(inSet ? 'Убрано из списка' : 'Добавлено в список «' + set.name + '»');
        }, { chev: false, mark: inSet ? 'check' : null }));
    } else {
      main.push(menuRow('plus', 'Создать список и добавить песню', '', () => promptNewSetForSong(song), { chev: false }));
    }
    main.push(
      menuRow('list', 'Структура и подсказки', 'Аранжировка «' + mainArr.name + '» · ' + mainArr.steps.length + ' ' + plural(mainArr.steps.length, 'шаг', 'шага', 'шагов'),
        () => openRoadmap(song.id, mainArr.id)),
      menuRow('stage', 'Презентация для ProPresenter', 'Слайды с группами Verse/Chorus', () => openPPExportDialog(song, null)),
      menuRow('edit', 'Редактировать песню', 'Текст, аккорды, тональность', () => openEdit(song.id)),
      menuRow('more', 'Ещё', 'Партии, аудио, печать, файлы, история', () => openSongMore(song))
    );
    openDialog(song.title, [menuGroup(null, main)]);
  }

  function openSongMore(song) {
    const mainArr = mainArrangement(song);
    const lastPlay = Store.lastPlayed(song);
    const tags = song.tags || [];
    const groups = [
      menuGroup('Песня', [
        menuRow('list', 'Редактор структуры', 'Порядок секций, повторы, подсказки', () => openStructure(song.id)),
        menuRow('info', 'Заметка к песне', song.notes ? song.notes.slice(0, 48) : 'для команды: вступление, динамика…', () => openSongNotes(song)),
        menuRow('list', 'Партии инструментов', partsSub(song), () => openPartsDialog(song.id)),
        menuRow('music', 'Аудио песни', audioMenuSub(song), () => openAudioManage(song.id)),
        menuRow('tag', 'Темы песни', tags.length ? tags.join(', ') : 'не выбраны', () => openTagsDialog(song)),
        menuRow('star', song.fav ? 'Убрать из избранного' : 'В избранное', 'Быстрый фильтр на главном экране', () => {
          Store.updateSong(song.id, { fav: !song.fav });
          toast(song.fav ? 'Убрано из избранного' : 'Добавлено в избранное');
          openSongMore(Store.getSong(song.id));
        }, { chev: false, mark: song.fav ? 'check' : null }),
        menuRow('list', 'Версии на других языках', langVersionsSub(song), () => openLangVersions(song))
      ]),
      menuGroup('Экран', [
        menuRow('stage', 'Куплетов на экране', String(S().perPage) === 'auto' ? 'Авто' : String(S().perPage), () => openPerPageDialog()),
        menuRow('music', 'Вид аккордов: ' + chordModeLabel().toLowerCase(), 'Буквами, ступенями или простые', () => openSongTools(song)),
        menuRow('music', 'Аппликатуры аккордов', 'Пианино или гитара для каждого аккорда', () => openChordShapes(song))
      ]),
      menuGroup('Печать и файлы', [
        menuRow('printer', 'Печать с аккордами', '', () => printSong(song, true), { chev: false }),
        menuRow('printer', 'Печать без аккордов', '', () => printSong(song, false), { chev: false }),
        menuRow('printer', 'Печать партии', (song.parts || []).length ? (song.parts || []).map(x => x.instrument).join(', ').slice(0, 48) : 'партий пока нет', () => openPrintPartDialog(song.id)),
        menuRow('download', 'Скачать .cho (ChordPro)', 'Для других программ', () => saveChordPro(song), { chev: false }),
        menuRow('download', 'Скачать .txt с аккордами', '', () => saveSongText(song, true), { chev: false }),
        menuRow('download', 'Скачать .txt без аккордов', '', () => saveSongText(song, false), { chev: false })
      ]),
      menuGroup('История', [
        menuRow('calendar', lastPlay && lastPlay.date === todayStr() ? 'Играли сегодня — изменить' : 'Играли на служении…',
          lastPlay ? fmtRel(lastPlay.date) + (lastPlay.service ? ' · ' + lastPlay.service : '') : 'ещё не отмечали',
          () => openPlayedDialog(song))
      ].concat((song.played || []).length
        ? [menuRow('history', 'История песни (' + song.played.length + ')', 'даты и служения', () => openHistoryDialog(song))]
        : [])),
      menuGroup(null, [
        menuRow('trash', 'Удалить песню', '', () => {
          confirmDialog('Удалить песню?', '«' + song.title + '» будет удалена из библиотеки и из всех списков.' + ((song.audio || []).some(a => a.kind === 'file') ? ' Её аудиофайлы тоже будут удалены с устройства.' : ''), 'Удалить', () => {
            if (AP.songId === song.id) stopAudio();
            (song.audio || []).forEach(a => { if (a.kind === 'file' && window.AudioLib) window.AudioLib.del(a.src).catch(() => {}); });
            Store.deleteSong(song.id);
            ui.layer = null; ui.setContext = null;
            renderLayer(); renderHome();
            toast('Песня удалена');
          }, true);
        }, { cls: 'danger', chev: false })
      ])
    ];
    openDialog(song.title + ' — ещё', groups);
  }

  function openSongNotes(song) {
    const ta = h('textarea', { rows: 4, maxlength: 2000, placeholder: 'Например: вступление только клавиши, бридж тихо, финал все вместе' });
    ta.value = song.notes || '';
    openDialog('Заметка к песне', [
      h('label', { class: 'field' }, h('span', null, 'Для команды'), ta),
      h('div', { class: 'dialog-row' },
        h('button', { class: 'btn', onclick: closeDialog }, 'Отмена'),
        h('button', { class: 'btn primary', onclick: () => {
          Store.updateSong(song.id, { notes: ta.value.trim() });
          closeDialog(); renderLayer(); toast('Заметка сохранена');
        } }, 'Сохранить'))
    ]);
    setTimeout(() => ta.focus(), 50);
  }

  function promptNewSetForSong(song) {
    promptText('Новый список', 'Название списка', 'Воскресное служение', (name) => {
      const set = Store.addSet(name);
      Store.addToSet(set.id, song.id);
      ui.setContext = set.id; ui.setId = set.id;
      renderLayer(); renderHome();
      toast('Список «' + set.name + '» создан');
    }, 'Создать');
  }

  // ============================================================ экспорт и печать
  function songToText(song, withChords, useCurrentKey) {
    const ctx = makeCtx(song);
    const blocks = Parser.parseBody(song.body).blocks;
    const out = [];
    const shiftLine = (line) => {
      if (!useCurrentKey || (!ctx.steps)) return line;
      return Chords.transposeChordLine(line, ctx.steps, ctx.flats);
    };
    for (const b of blocks) {
      if (b.type === 'section') {
        if (out.length && out[out.length - 1] !== '') out.push('');
        const rep = b.repeat > 1 ? ' (' + b.repeat + ' ' + (b.repeat % 10 === 1 && b.repeat % 100 !== 11 ? 'раз' : 'раза') + ')' : '';
        out.push('[' + b.title + rep + ']');
      }
      else if (b.type === 'pair') {
        if (withChords && b.chords) out.push(shiftLine(b.chords));
        out.push(b.text + (withChords && b.trail ? ' '.repeat(Math.max(1, b.trailGap || 3)) + shiftLine(b.trail) : ''));
      }
      else if (b.type === 'chord') { if (withChords) out.push(shiftLine(b.chords)); }
      else if (b.type === 'lyric') out.push(b.text);
      else if (b.type === 'tabs') { if (withChords) out.push(b.text); }
      else if (b.type === 'blank') { if (out.length && out[out.length - 1] !== '') out.push(''); }
    }
    return out.join('\n').trim() + '\n';
  }

  function saveSongText(song, withChords) {
    const head = song.title + (song.author ? ' — ' + song.author : '') + '\n' +
      (song.key ? 'Тональность: ' + (Chords.normalizeKey(song.currentKey) || Chords.normalizeKey(song.key)) + (song.capo ? ' · капо ' + song.capo : '') + '\n' : '') + '\n';
    let extra = '';
    const hints = songHintsText(song);
    if (hints.length) {
      const arr = mainArrangement(song);
      extra = 'Структура (' + arr.name + '): ' + roadmapSteps(song, arr).map(st => st.title + (st.rep > 1 ? ' ×' + st.rep : '')).join(' → ') + '\n' +
        'Подсказки:\n' + hints.map(x => '• ' + x).join('\n') + '\n\n';
    }
    download(safeName(song.title) + (withChords ? ' (аккорды)' : ' (слова)') + '.txt', head + extra + songToText(song, withChords, true));
    toast('Файл сохранён');
  }

  // Экспорт в ChordPro (.cho): инлайн-аккорды [Am]над словами, секции — {comment: …},
  // заголовок {title}/{artist}/{key}/{capo}/{tempo}; заметки ({comment: …} в тексте) остаются комментариями.
  function songToChordPro(song, useCurrentKey) {
    const ctx = makeCtx(song);
    const blocks = Parser.parseBody(song.body).blocks;
    const sh = (tok) => (useCurrentKey && (ctx.steps || ctx.flats)) ? Chords.shift(tok, ctx.steps, ctx.flats) : Chords.normalizeChord(tok);
    const out = [];
    const keyNow = Chords.normalizeKey(song.currentKey) || Chords.normalizeKey(song.key) || '';
    if (song.title) out.push('{title: ' + song.title + '}');
    if (song.author) out.push('{artist: ' + song.author + '}');
    if (keyNow) out.push('{key: ' + keyNow + '}');
    if (Number(song.capo) > 0) out.push('{capo: ' + Number(song.capo) + '}');
    if (Number(song.tempo) > 0) out.push('{tempo: ' + Number(song.tempo) + '}');
    out.push('');
    const inlinePair = (b) => {
      const al = Parser.alignChords(b.chords || '', b.text, b.trail, b.trailGap);
      if (!al.words.length) return (b.chords ? '[' + sh(b.chords.split(/\s+/)[0]) + ']' : '') + b.text;
      let line = '', pos = 0;
      for (const w of al.words) {
        line += b.text.slice(pos, w.start);
        for (const c of w.chords) line += '[' + sh(c) + ']';
        line += w.word;
        pos = w.end;
      }
      line += b.text.slice(pos);
      for (const c of (al.trailing || [])) line += ' [' + sh(c) + ']';
      return line;
    };
    for (let bi = 0; bi < blocks.length; bi++) {
      const b = blocks[bi];
      if (b.type === 'section') {
        if (out.length && out[out.length - 1] !== '') out.push('');
        const rep = b.repeat > 1 ? ' (' + b.repeat + ' ' + (b.repeat % 10 === 1 && b.repeat % 100 !== 11 ? 'раз' : 'раза') + ')' : '';
        out.push('{comment: ' + b.title + rep + '}');
      }
      else if (b.type === 'pair') out.push(b.chords ? inlinePair(b) : b.text);
      else if (b.type === 'chord') out.push((Parser.chordLineTokens(b.chords) || []).filter(t => !t.mark).map(t => '[' + sh(t.token) + ']').join(' '));
      else if (b.type === 'lyric') out.push(b.text);
      else if (b.type === 'tabs') {
        // все строки табов подряд — одним блоком {start_of_tab} … {end_of_tab}
        out.push('{start_of_tab}');
        while (bi < blocks.length && blocks[bi].type === 'tabs') out.push(blocks[bi++].text);
        bi--;
        out.push('{end_of_tab}');
      }
      else if (b.type === 'note') out.push('{comment: ' + b.text + '}');
      else if (b.type === 'blank') { if (out.length && out[out.length - 1] !== '') out.push(''); }
    }
    return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }

  function saveChordPro(song) {
    download(safeName(song.title) + '.cho', songToChordPro(song, true), 'text/plain;charset=utf-8');
    toast('Файл сохранён');
  }

  function printSong(song, withChords) {
    const paper = $('#print-sheet');
    clear(paper);
    const ctx = makeCtx(song);
    paper.append(h('h1', null, song.title));
    const meta = [song.author, song.key ? 'Тональность: ' + (ctx.current || ctx.original) + (ctx.capo ? ', капо ' + ctx.capo : '') : ''].filter(Boolean).join(' · ');
    if (meta) paper.append(h('div', { class: 'meta' }, meta));
    for (const node of buildAllSections(song, ctx, withChords)) paper.append(node);
    try { window.print(); } catch (e) { toast('Печать недоступна в этом браузере'); }
  }
  window.addEventListener('afterprint', () => { const p = $('#print-sheet'); if (p) clear(p); });

  // ============================================================ структура и аранжировки
  function songSections(song) {
    try { return Parser.parseBody(song.body).sections; } catch (e) { return []; }
  }
  function secTitle(sec, i) {
    return String((sec && sec.title) || '').trim() || ('Секция ' + (i + 1));
  }
  // Авто-структура: все секции текста по порядку, по одному разу.
  function autoArrangement(song) {
    const secs = songSections(song);
    return { id: 'auto', name: 'Основная', steps: secs.map((sec, i) => ({ s: i, t: secTitle(sec, i), rep: Math.max(1, Number(sec.repeat) || 1) })) };
  }
  function songArrangements(song) {
    return (song.arrangements && song.arrangements.length) ? song.arrangements : [autoArrangement(song)];
  }
  function mainArrangement(song, set) {
    const list = songArrangements(song);
    const item = effItem(song, set);
    if (item.arrId) { const picked = list.find(a => a.id === item.arrId); if (picked) return picked; }
    return list.find(a => a.id === song.mainArr) || list[0];
  }
  // Находит секцию текста для шага: по номеру (если название совпало), иначе по названию.
  function resolveStep(secs, step) {
    const sec = secs[step.s];
    if (sec && (!step.t || secTitle(sec, step.s) === step.t)) return { sec: sec, i: step.s };
    const i = secs.findIndex((x, k) => secTitle(x, k) === step.t);
    if (i >= 0) return { sec: secs[i], i: i };
    return null;
  }
  // Содержимое песни по основной аранжировке: один шаг = один блок (шапка «Припев ×2» + плашка подсказки + текст секции).
  function buildArrangementNodes(song, ctx, withChords) {
    const arr = mainArrangement(song);
    const secs = songSections(song);
    const innerCtx = Object.assign({}, ctx, { showSections: false });
    const nodes = [];
    arr.steps.forEach((step, si) => {
      const res = resolveStep(secs, step);
      if (!res) return;
      const title = secTitle(res.sec, res.i);
      const inner = buildSectionNode(res.sec, innerCtx, withChords, res.i);
      const note = String(step.note || '').trim();
      const showCue = !!note && ctx.showCues !== false;
      const showTitle = !!ctx.showSections && (!!title || step.rep > 1);
      if (!inner && !showTitle && !showCue) return;
      const sec = h('section', { class: 'sec step-sec' + (showCue ? ' has-cue' : ''), 'data-step': String(si) });
      if (showTitle) sec.append(h('h3', { class: 'sec-title' }, title + (step.rep > 1 ? ' ×' + step.rep : '')));
      if (showCue) sec.append(h('div', { class: 'step-cue' }, icon('info'), h('span', null, note)));
      if (inner) while (inner.firstChild) sec.append(inner.firstChild);
      nodes.push(sec);
    });
    return nodes;
  }
  // Метки строк (подсказки 2-го уровня): вид → подпись и значок. Цвета — в style.css (.cue-pause и т.д.).
  const CUE_TYPES = [
    { k: 'pause', label: 'Пауза', g: '⏸' },
    { k: 'stop', label: 'Стоп', g: '✋' },
    { k: 'repeat', label: 'Повтор', g: '🔁' },
    { k: 'vocal', label: 'Вокал', g: '🎤' },
    { k: 'riff', label: 'Рифф', g: '🎸' },
    { k: 'drums', label: 'Барабаны', g: '⚡' },
    { k: 'mod', label: 'Модуляция', g: '↑' },
    { k: 'slow', label: 'Замедление', g: '🐢' },
    { k: 'quiet', label: 'Тихо', g: '🔉' },
    { k: 'loud', label: 'Громко', g: '🔊' }
  ];
  function cueType(k) { return CUE_TYPES.find(t => t.k === k) || null; }
  // Текст события у метки (подсказки 3-го уровня): «BPM 76→72 · 2 такта» или «2 такта».
  function cueEventLabel(c) {
    const text = c && c.text ? String(c.text).trim() : '';
    const bars = c && c.bars ? Math.max(0, Math.round(Number(c.bars) || 0)) : 0;
    const bl = bars > 0 ? bars + ' ' + plural(bars, 'такт', 'такта', 'тактов') : '';
    if (text && bl) {
      // если текст уже говорит «2 такта» — второй раз не дописываем
      return new RegExp('(^|\\D)' + bars + '\\s*такт', 'i').test(text) ? text : text + ' · ' + bl;
    }
    return text || bl;
  }
  function cueBadge(k, c) {
    const t = cueType(k);
    if (!t) return null;
    const ev = cueEventLabel(c);
    const label = t.label + (ev ? ': ' + ev : '');
    return h('span', { class: 'cue-badge cue-' + t.k, title: label, 'aria-label': label }, t.g);
  }
  // Значок метки вместе с текстом события — одной группой перед строкой.
  function cueMark(k, c) {
    const badge = cueBadge(k, c);
    if (!badge) return null;
    const ev = cueEventLabel(c);
    const wrap = h('span', { class: 'cue-mark' }, badge);
    if (ev) wrap.append(h('span', { class: 'cue-text' }, ev));
    return wrap;
  }
  // Секция текста, к которой относится метка строки: по номеру (если название совпало), иначе по названию.
  function resolveCueSection(secs, c) {
    const sec = secs[c.s];
    if (sec && (!c.t || secTitle(sec, c.s) === c.t)) return c.s;
    return secs.findIndex((x, k) => secTitle(x, k) === c.t);
  }
  // Карта меток строк для чтения: «номер секции:номер строки» → метка {k, text, bars}.
  function lineCueMap(song) {
    const map = new Map();
    const secs = songSections(song);
    for (const c of (song.lineCues || [])) {
      const i = resolveCueSection(secs, c);
      if (i < 0) continue;
      map.set(i + ':' + c.l, c);
    }
    return map;
  }
  function cueEntriesForSection(song, secs, secIndex) {
    const out = [];
    for (const c of (song.lineCues || [])) {
      if (resolveCueSection(secs, c) === secIndex) out.push({ l: c.l, k: c.k, text: c.text || '', bars: c.bars || 0 });
    }
    out.sort((a, b) => a.l - b.l);
    return out;
  }

  function openStructure(songId) {
    const song = Store.getSong(songId);
    if (!song) return;
    stopAutoscroll();
    ui.layer = { type: 'struct', songId: songId, arrId: mainArrangement(song).id };
    renderLayer();
  }

  function renderStructureScreen(root, layer) {
    const song = Store.getSong(layer.songId);
    if (!song) { ui.layer = null; renderLayer(); return; }
    const arrs = songArrangements(song);
    const mainId = mainArrangement(song).id;
    const arr = arrs.find(a => a.id === layer.arrId) || arrs[0];
    layer.arrId = arr.id;
    const secs = songSections(song);
    const save = (nextArr, nextMain) => {
      const list = arrs.map(a => a.id === nextArr.id ? nextArr : a);
      Store.setArrangements(song.id, list, nextMain || mainId);
      renderLayer();
    };
    const backToSong = () => { ui.layer = { type: 'song', songId: song.id }; renderLayer(); };

    const head = h('div', { class: 'screen-head' },
      h('button', { class: 'iconbtn', 'aria-label': 'Назад', onclick: backToSong }, icon('back')),
      h('div', { class: 'sh-titles' }, h('h1', null, 'Структура'), h('div', { class: 'sh-sub' }, song.title)),
      h('button', { class: 'iconbtn', 'aria-label': 'Меню аранжировки', onclick: () => openArrangementMenu(song, arr.id) }, icon('more'))
    );

    const body = h('div', { class: 'screen-body' });
    const chips = h('div', { class: 'arr-line' });
    for (const a of arrs) {
      chips.append(h('button', {
        class: 'arr-chip' + (a.id === arr.id ? ' on' : '') + (a.id === mainId ? ' main' : ''),
        onclick: () => { layer.arrId = a.id; renderLayer(); }
      }, a.name));
    }
    chips.append(h('button', { class: 'arr-chip add', onclick: () => promptNewArrangement(song) }, icon('plus'), 'Новая'));
    body.append(chips);
    // Режим редактора: «Просто» — порядок, повторы и одна подсказка; «Подробно» — ещё метки строк и события.
    const simple = S().structMode === 'simple';
    const setStructMode = (m) => { S().structMode = m; Store.saveNow(); renderLayer(); };
    body.append(h('div', { class: 'struct-mode' },
      h('div', { class: 'seg', role: 'group', 'aria-label': 'Режим редактора структуры' },
        h('button', { class: simple ? 'on' : '', onclick: () => setStructMode('simple') }, 'Просто'),
        h('button', { class: !simple ? 'on' : '', onclick: () => setStructMode('full') }, 'Подробно')
      )
    ));
    body.append(h('p', { class: 'struct-hint' }, simple
      ? 'Просто: порядок, повторы и одна подсказка на шаг. Метки строк и события — в «Подробно».'
      : 'Экран = шаг структуры, «×N» — повторы. Подсказка — плашкой, метки строк — значками у строк в песне и на сцене, с текстом события рядом.'));

    const list = h('div', { class: 'struct-list' });
    if (!arr.steps.length) list.append(h('div', { class: 'struct-empty' }, 'Шагов пока нет. Нажмите «Добавить шаг» и выберите секции из текста песни.'));
    arr.steps.forEach((step, idx) => {
      const res = resolveStep(secs, step);
      const title = res ? secTitle(res.sec, res.i) : (step.t || 'Секция ' + (step.s + 1));
      const lines = res ? res.sec.blocks.filter(b => b.type === 'pair' || b.type === 'lyric').length : 0;
      const marks = res ? cueEntriesForSection(song, secs, res.i).filter(c => c.l < lines) : [];
      const move = (d) => {
        const j = idx + d;
        if (j < 0 || j >= arr.steps.length) return;
        const tmp = arr.steps[j]; arr.steps[j] = arr.steps[idx]; arr.steps[idx] = tmp;
        save(arr);
      };
      list.append(h('div', { class: 'struct-step' + (res ? '' : ' missing') },
        h('div', { class: 'ss-top' },
          h('span', { class: 'ss-num' }, String(idx + 1)),
          h('div', { class: 'ss-main' },
            h('b', null, title),
            h('span', null, res ? (lines + ' ' + plural(lines, 'строка', 'строки', 'строк')) : 'секции нет в тексте — шаг пропустится')
          ),
          h('button', { class: 'iconbtn sm', 'aria-label': 'Выше', disabled: idx === 0, onclick: () => move(-1) }, icon('chevU')),
          h('button', { class: 'iconbtn sm', 'aria-label': 'Ниже', disabled: idx === arr.steps.length - 1, onclick: () => move(1) }, icon('chevD')),
          h('button', { class: 'iconbtn sm', 'aria-label': 'Убрать шаг', onclick: () => { arr.steps.splice(idx, 1); save(arr); } }, icon('x'))
        ),
        h('div', { class: 'ss-bottom' },
          h('div', { class: 'rep-group' },
            h('button', { class: 'rep-btn', 'aria-label': 'Меньше повторов', onclick: () => { if (step.rep > 1) { step.rep--; save(arr); } } }, '−'),
            h('span', { class: 'rep-val' }, '×' + step.rep),
            h('button', { class: 'rep-btn', 'aria-label': 'Больше повторов', onclick: () => { if (step.rep < 6) { step.rep++; save(arr); } } }, '+')
          ),
          h('span', { class: 'ss-idx' }, res ? 'Секция ' + (res.i + 1) + ' из ' + secs.length : '')
        ),
        h('div', { class: 'ss-note' },
          h('button', { class: 'note-btn' + (step.note ? ' has' : ''), 'aria-label': 'Подсказка к шагу', onclick: () => openStepNote(song, arr.id, idx) },
            icon('info'), h('span', null, step.note || 'Подсказка к шагу')),
          (!simple && res) ? h('button', { class: 'note-btn marks-btn' + (marks.length ? ' has' : ''), 'aria-label': 'Метки строк', onclick: () => openLineCues(song, arr.id, idx) },
            icon('tag'), h('span', null, marks.length
              ? ('Метки строк: ' + marks.slice(0, 5).map(c => cueType(c.k).g).join(' ') + (marks.length > 5 ? ' +' + (marks.length - 5) : ''))
              : 'Метки строк')) : null
        )
      ));
    });
    body.append(list);
    body.append(h('button', { class: 'btn ghost wide struct-add', onclick: () => openAddStepDialog(song, arr.id) }, icon('plus'), 'Добавить шаг'));

    const foot = h('div', { class: 'screen-foot' },
      h('button', { class: 'btn ghost', onclick: () => confirmDialog('Сбросить структуру?', 'Порядок шагов станет как в тексте песни: все секции по одному разу. Подсказки к секциям сохранятся.', 'Сбросить', () => {
        const auto = autoArrangement(song);
        const oldNotes = {};
        arr.steps.forEach(st => { if (st.note) oldNotes[st.s] = st.note; });
        auto.steps.forEach(st => { if (oldNotes[st.s]) st.note = oldNotes[st.s]; });
        auto.id = arr.id; auto.name = arr.name;
        save(auto);
      }, true) }, 'По тексту'),
      h('button', { class: 'btn primary', onclick: backToSong }, 'Готово')
    );
    root.append(h('div', { class: 'screen' }, head, body, foot));
  }

  // ============================================================ обзор структуры (roadmap)
  // Цвет шага по названию секции (см. .rm-step.t-* в style.css).
  function sectionTone(title) {
    const t = String(title || '').toLowerCase();
    if (/предприпев|pre-?chorus/.test(t)) return 'pre';
    if (/припев|chorus|refrain/.test(t)) return 'chorus';
    if (/куплет|verse/.test(t)) return 'verse';
    if (/бридж|bridge/.test(t)) return 'bridge';
    if (/вступ|intro/.test(t)) return 'intro';
    if (/проигр|инструм|interlude|instrument|соло|solo/.test(t)) return 'inter';
    if (/концов|аутро|outro|ending|финал|кода|coda/.test(t)) return 'outro';
    return 'other';
  }
  // Шаги аранжировки для обзора, печати и экспорта.
  function roadmapSteps(song, arr) {
    const secs = songSections(song);
    const out = [];
    (arr && arr.steps || []).forEach((step, idx) => {
      const res = resolveStep(secs, step);
      const title = res ? secTitle(res.sec, res.i) : (step.t || 'Секция ' + (step.s + 1));
      const lines = res ? res.sec.blocks.filter(b => b.type === 'pair' || b.type === 'lyric').length : 0;
      const marks = res ? cueEntriesForSection(song, secs, res.i).filter(c => c.l < lines).map(c => Object.assign({ label: (cueType(c.k) || { label: c.k }).label }, c)) : [];
      out.push({ n: idx + 1, title: title, rep: step.rep || 1, note: String(step.note || '').trim(), marks: marks, missing: !res });
    });
    return out;
  }
  // Подсказки основной аранжировки — шапкой в .txt песни.
  function songHintsText(song) {
    const arr = mainArrangement(song);
    const out = [];
    for (const st of roadmapSteps(song, arr)) {
      if (st.note) out.push('шаг ' + st.n + ' («' + st.title + '»): ' + st.note);
      for (const c of st.marks) out.push('шаг ' + st.n + ' («' + st.title + '»), стр. ' + (c.l + 1) + ': ' + c.label + (cueEventLabel(c) ? ' — ' + cueEventLabel(c) : ''));
    }
    return out;
  }
  function openRoadmap(songId, arrId) {
    const song = Store.getSong(songId);
    if (!song) return;
    stopAutoscroll();
    ui.layer = { type: 'roadmap', songId: songId, arrId: arrId || mainArrangement(song).id, set: ui.setContext || null };
    renderLayer();
  }
  function renderRoadmapScreen(root, layer) {
    const song = Store.getSong(layer.songId);
    if (!song) { ui.layer = null; renderLayer(); return; }
    const arrs = songArrangements(song);
    const mainId = mainArrangement(song).id;
    const arr = arrs.find(a => a.id === layer.arrId) || arrs[0];
    layer.arrId = arr.id;
    const steps = roadmapSteps(song, arr);
    const backToSong = () => openSong(song.id, { setContext: layer.set || null });

    const head = h('div', { class: 'screen-head' },
      h('button', { class: 'iconbtn', 'aria-label': 'Назад', onclick: backToSong }, icon('back')),
      h('div', { class: 'sh-titles' }, h('h1', null, 'Обзор структуры'), h('div', { class: 'sh-sub' }, song.title)),
      h('button', { class: 'iconbtn', 'aria-label': 'Редактор структуры', onclick: () => { ui.layer = { type: 'struct', songId: song.id, arrId: arr.id }; renderLayer(); } }, icon('edit'))
    );

    const body = h('div', { class: 'screen-body' });
    if (arrs.length > 1) {
      const chips = h('div', { class: 'arr-line' });
      for (const a of arrs) {
        chips.append(h('button', { class: 'arr-chip' + (a.id === arr.id ? ' on' : '') + (a.id === mainId ? ' main' : ''), onclick: () => { layer.arrId = a.id; renderLayer(); } }, a.name));
      }
      body.append(chips);
    }
    body.append(h('p', { class: 'struct-hint' }, 'Цвет — по типу секции. Нажмите шаг — чтение откроется с него. В .txt шаги разделены пустой строкой: файл можно вставить в ProPresenter как слайды.'));

    const list = h('div', { class: 'rm-list' });
    if (!steps.length) list.append(h('div', { class: 'struct-empty' }, 'Шагов пока нет. Нажмите ✎ и добавьте секции в редакторе структуры.'));
    for (const st of steps) {
      const tone = sectionTone(st.title);
      list.append(h('button', { type: 'button', class: 'rm-step t-' + tone + (st.missing ? ' missing' : ''), 'aria-label': 'Шаг ' + st.n + ': ' + st.title + (st.rep > 1 ? ' ×' + st.rep : ''),
        onclick: () => openSong(song.id, { step: st.n - 1, setContext: layer.set || null }) },
        h('span', { class: 'rm-num' }, String(st.n)),
        h('span', { class: 'rm-main' },
          h('span', { class: 'rm-title' }, h('b', null, st.title), st.rep > 1 ? h('span', { class: 'rm-rep' }, '×' + st.rep) : null),
          st.note ? h('span', { class: 'rm-note' }, icon('info'), h('span', null, st.note)) : null,
          st.marks.length ? h('span', { class: 'rm-marks' }, st.marks.map(c => h('span', { class: 'rm-mark' }, h('span', { class: 'rm-l' }, 'стр. ' + (c.l + 1)), cueMark(c.k, c)))) : null,
          st.missing ? h('span', { class: 'rm-sub' }, 'секции нет в тексте — шаг пропустится') : null
        ),
        h('span', { class: 'rm-go' }, icon('chevR'))
      ));
    }
    body.append(list);

    const foot = h('div', { class: 'screen-foot' },
      h('button', { class: 'btn ghost', onclick: () => printStructure(song, arr) }, icon('printer'), 'Печать'),
      h('button', { class: 'btn primary', onclick: () => saveStructureText(song, arr) }, icon('download'), 'Скачать .txt')
    );
    root.append(h('div', { class: 'screen' }, head, body, foot));
  }
  // Текстовая структура: шаг = блок, между блоками пустая строка (слайды ProPresenter).
  function structureText(song, arr) {
    const steps = roadmapSteps(song, arr);
    const title = song.title + (song.author ? ' — ' + song.author : '');
    const key = song.key ? (Chords.normalizeKey(song.currentKey) || Chords.normalizeKey(song.key)) : '';
    const head = title + '\n' + 'Структура: ' + arr.name + (key ? ' · тональность ' + key + (song.capo ? ', капо ' + song.capo : '') : '');
    const blocks = steps.map(st => {
      const lines = [st.n + '. ' + st.title + (st.rep > 1 ? ' ×' + st.rep : '')];
      if (st.note) lines.push('Подсказка: ' + st.note);
      for (const c of st.marks) lines.push('стр. ' + (c.l + 1) + ': ' + c.label + (cueEventLabel(c) ? ' — ' + cueEventLabel(c) : ''));
      return lines.join('\n');
    });
    return head + '\n\n' + blocks.join('\n\n') + '\n';
  }
  function saveStructureText(song, arr) {
    download(safeName(song.title) + ' (структура ' + safeName(arr.name) + ').txt', structureText(song, arr));
    toast('Файл сохранён');
  }
  function printStructure(song, arr) {
    const paper = $('#print-sheet');
    clear(paper);
    paper.append(h('h1', null, song.title));
    const meta = [song.author, 'Структура: ' + arr.name].filter(Boolean).join(' · ');
    paper.append(h('div', { class: 'meta' }, meta));
    const list = h('div', { class: 'rm-print' });
    for (const st of roadmapSteps(song, arr)) {
      list.append(h('div', { class: 'rmp-step' },
        h('div', { class: 'rmp-title' }, st.n + '. ' + st.title + (st.rep > 1 ? ' ×' + st.rep : '')),
        st.note ? h('div', { class: 'rmp-note' }, 'Подсказка: ' + st.note) : null,
        st.marks.map(c => h('div', { class: 'rmp-mark' }, 'стр. ' + (c.l + 1) + ': ' + c.label + (cueEventLabel(c) ? ' — ' + cueEventLabel(c) : '')))
      ));
    }
    paper.append(list);
    try { window.print(); } catch (e) { toast('Печать недоступна в этом браузере'); }
  }

  // ============================================================ слайды для ProPresenter
  // Шаг структуры = слайд (длинные секции режутся по 4 строки), между слайдами пустая строка.
  const PP_LINES_PER_SLIDE = 4;
  function ppCueHead(song, secs, step, res, lines) {
    const bits = [secTitle(res.sec, res.i) + ((step.rep || 1) > 1 ? ' ×' + step.rep : '')];
    const note = String(step.note || '').trim();
    if (note) bits.push(note);
    for (const c of cueEntriesForSection(song, secs, res.i).filter(x => x.l < lines.length)) {
      bits.push('стр. ' + (c.l + 1) + ': ' + (cueType(c.k) || { label: c.k }).label + (cueEventLabel(c) ? ' — ' + cueEventLabel(c) : ''));
    }
    return '[' + bits.join(' · ') + ']';
  }
  function ppSlides(song, arr, opts) {
    opts = opts || {};
    const secs = songSections(song);
    const out = [];
    let last = null, lastStep = -1;
    let si = -1;
    for (const step of (arr && arr.steps) || []) {
      si++;
      const res = resolveStep(secs, step);
      if (!res) continue;
      const lines = (res.sec.blocks || []).filter(b => b.type === 'pair' || b.type === 'lyric').map(b => String(b.text || '').trim()).filter(Boolean);
      if (!lines.length) continue;
      const head = opts.cues ? ppCueHead(song, secs, step, res, lines) : '';
      const rep = Math.max(1, Math.min(8, step.rep || 1));
      for (let r = 0; r < rep; r++) {
        for (let i = 0; i < lines.length; i += PP_LINES_PER_SLIDE) {
          const chunk = lines.slice(i, i + PP_LINES_PER_SLIDE);
          const s = (head ? [head].concat(chunk) : chunk).join('\n').trim();
          if (!s) continue;
          // Одинаковый слайд подряд из соседнего шага не дублируем (повторы ×N одного шага остаются).
          if (s === last && lastStep !== si) continue;
          out.push(s);
          last = s; lastStep = si;
        }
      }
    }
    return out;
  }
  // Аранжировка песни для экспорта: выбранная в окне (карта songId → arrId), иначе основная.
  function ppArrFor(song, arrs) {
    const list = songArrangements(song);
    const pick = arrs && arrs[song.id] ? list.find(a => a.id === arrs[song.id]) : null;
    return pick || mainArrangement(song);
  }
  function ppSongText(song, opts) {
    opts = opts || {};
    const arr = opts.arr || mainArrangement(song);
    const slides = ppSlides(song, arr, opts);
    if (!slides.length) return '';
    const main = mainArrangement(song);
    let title = String(song.title || '').trim() || 'Песня';
    if (arr.id !== main.id && arr.name) title += ' · ' + arr.name;
    const all = (opts.title ? [title] : []).concat(slides);
    return all.join('\n\n') + '\n';
  }
  function ppSetText(set, opts) {
    opts = opts || {};
    const blocks = [];
    const seen = new Set();
    for (const id of set.songIds || []) {
      if (seen.has(id)) continue;
      seen.add(id);
      const song = Store.getSong(id);
      if (!song) continue;
      const t = ppSongText(song, { cues: opts.cues, title: !!opts.title, arr: ppArrFor(song, opts.arrs) });
      if (t.trim()) blocks.push(t.trim());
    }
    return blocks.length ? blocks.join('\n\n') + '\n' : '';
  }
  // Группы слайдов в порядке исполнения — для .pro6 (Verse/Chorus/Bridge, повторы отдельными группами).
  function ppSlideGroups(song, arr, opts) {
    opts = opts || {};
    const secs = songSections(song);
    const groups = [];
    for (const step of (arr && arr.steps) || []) {
      const res = resolveStep(secs, step);
      if (!res) continue;
      const lines = (res.sec.blocks || []).filter(b => b.type === 'pair' || b.type === 'lyric').map(b => String(b.text || '').trim()).filter(Boolean);
      if (!lines.length) continue;
      const head = opts.cues ? ppCueHead(song, secs, step, res, lines) : '';
      const slides = [];
      for (let i = 0; i < lines.length; i += PP_LINES_PER_SLIDE) {
        const chunk = lines.slice(i, i + PP_LINES_PER_SLIDE);
        slides.push((head && i === 0 ? [head].concat(chunk) : chunk).join('\n'));
      }
      const rep = Math.max(1, Math.min(8, step.rep || 1));
      for (let r = 0; r < rep; r++) groups.push({ name: secTitle(res.sec, res.i), slides: slides.slice() });
    }
    return groups;
  }
  function ppPro6(song, set, opts) {
    if (!window.Pro6) return '';
    if (!set) {
      const groups = ppSlideGroups(song, opts.arr || ppArrFor(song, opts.arrs), opts);
      if (opts.title) groups.unshift({ name: 'Title', slides: [song.title] });
      return Pro6.buildPresentation({ title: song.title, author: song.author, ccliNumber: song.ccli || '', groups: groups });
    }
    const groups = [];
    const seen = new Set();
    for (const id of set.songIds || []) {
      if (seen.has(id)) continue;
      seen.add(id);
      const sg = Store.getSong(id);
      if (!sg) continue;
      if (opts.title) groups.push({ name: 'Title', slides: [sg.title] });
      for (const g of ppSlideGroups(sg, ppArrFor(sg, opts.arrs), opts)) groups.push(g);
    }
    return Pro6.buildPresentation({ title: set.name, author: '', groups: groups });
  }
  function openPPHelp() {
    openDialog('Как импортировать в ProPresenter', [
      h('ol', { class: 'pp-help' },
        h('li', null, 'Основной файл — .pro6: в ProPresenter File → Import, выберите файл (или перетащите в библиотеку). Группы Verse/Chorus/Bridge и порядок аранжировки уже внутри.'),
        h('li', null, 'Если .pro6 импортировался пустым — скачайте запасной .txt: File → Import → Text…, пустая строка = новый слайд. И напишите, какая у вас версия ProPresenter: генератор .pro6 подправим под неё.'),
        h('li', null, 'В файле только слова, без аккордов и пометок. Аккорды и структура с подсказками — отдельно: ⋯ песни → «Скачать .txt с аккордами» и «Обзор структуры» → «Скачать .txt».'),
        h('li', null, 'Общий файл служения: песни идут по порядку списка, каждая начинается титульным слайдом. Если у песни несколько аранжировок, в окне экспорта выберите нужную (по умолчанию основная). Шаг с повтором ×N даёт N одинаковых слайдов, а одинаковые слайды подряд из соседних шагов и пустые слайды в файл не попадают.'),
        h('li', null, 'Шрифт, фон и размер текста задаются темой в ProPresenter; слайды придут без оформления.')
      ),
      h('div', { class: 'dialog-row' }, h('button', { class: 'btn primary', onclick: closeDialog }, 'Понятно'))
    ]);
  }
  // Выбор аранжировки для песен с несколькими аранжировками (класс .pp-arrs, не .pp-opt).
  function ppArrBlock(songs, st, rebuild) {
    const rows = [];
    for (const song of songs) {
      if (!song) continue;
      const arrs = songArrangements(song);
      if (arrs.length < 2) continue;
      const cur = ppArrFor(song, st.arrs).id;
      const chips = arrs.map(a => h('button', {
        type: 'button',
        class: 'pill pp-arr-chip' + (a.id === cur ? ' on' : ''),
        'aria-pressed': String(a.id === cur),
        onclick: () => {
          if (a.id === cur) return;
          if (a.id === mainArrangement(song).id) delete st.arrs[song.id]; else st.arrs[song.id] = a.id;
          rebuild();
        }
      }, a.name || 'Аранжировка'));
      rows.push(h('div', { class: 'pp-arr-row' },
        songs.length > 1 ? h('div', { class: 'pp-arr-song' }, song.title) : null,
        h('div', { class: 'pp-arr-chips' }, chips)));
    }
    if (!rows.length) return null;
    return h('div', { class: 'pp-arrs' },
      h('div', { class: 'pp-arrs-t' }, songs.length > 1 ? 'Аранжировки песен' : 'Аранжировка'),
      rows);
  }
  function openPPExportDialog(song, set) {
    const st = { cues: false, title: !!set, arrs: {} };
    const songs = set ? (set.songIds || []).map(id => Store.getSong(id)) : [song];
    const rebuild = () => {
      const text = set ? ppSetText(set, st) : ppSongText(song, { cues: st.cues, title: st.title, arr: ppArrFor(song, st.arrs) });
      const n = text.split('\n\n').filter(x => x.trim()).length;
      const segOpt = (val, onPick, label) => switchBtn(!!val, onPick, label);
      const arrBlock = ppArrBlock(songs, st, rebuild);
      openDialog('Презентация для ProPresenter', [
        h('p', { class: 'pp-info' }, (set ? 'Список «' + set.name + '»: ' : '') + (n ? n + ' ' + plural(n, 'слайд', 'слайда', 'слайдов') : 'пока нет слов') + '. Только слова, без аккордов. Скачайте .pro6 и импортируйте в ProPresenter: File → Import.'),
        h('div', { class: 'pp-preview', 'aria-label': 'Превью слайдов' },
          text.split('\n\n').filter(x => x.trim()).slice(0, 24).map(slide =>
            h('div', { class: 'pp-slide' }, slide.split('\n').map(line => h('div', null, line))))),
        arrBlock,
        h('div', { class: 'pp-opt' }, h('div', null,
            h('div', { class: 'pp-opt-t' }, 'Подсказки в шапке слайда'),
            h('div', { class: 'pp-opt-s' }, 'Первой строкой «[Припев ×2 · тихо · стр. 2: Пауза]» — будет видно на экране')),
          segOpt(st.cues, v => { st.cues = v; rebuild(); }, 'Подсказки в шапке слайда')),
        h('div', { class: 'pp-opt' }, h('div', null,
            h('div', { class: 'pp-opt-t' }, set ? 'Титульный слайд перед каждой песней' : 'Титульный слайд с названием'),
            h('div', { class: 'pp-opt-s' }, set ? 'Название песни отдельным слайдом — удобно ориентироваться' : 'Название песни первым слайдом')),
          segOpt(st.title, v => { st.title = v; rebuild(); }, 'Титульный слайд')),
        h('div', { class: 'dialog-row' },
          h('button', { class: 'btn primary', onclick: () => {
            const xml = ppPro6(song, set, st);
            if (!xml) { toast('Нет слов для слайдов'); return; }
            download(set ? safeName(set.name) + '.pro6' : safeName(song.title) + '.pro6', xml, 'application/xml;charset=utf-8');
            toast('Презентация .pro6 сохранена — импортируйте в ProPresenter');
          } }, icon('download'), 'Скачать .pro6'),
          h('button', { class: 'btn', onclick: () => {
            if (!text.trim()) { toast('Нет слов для слайдов'); return; }
            download(set ? safeName(set.name) + '.txt' : safeName(song.title) + '.txt', text);
            toast('Запасной .txt сохранён');
          } }, 'Запасной .txt')
        ),
        h('div', { class: 'dialog-row' },
          h('button', { class: 'btn ghost', onclick: openPPHelp }, icon('info'), 'Как импортировать')
        )
      ]);
    };
    rebuild();
  }
  function promptNewArrangement(song) {
    const arrs = songArrangements(song);
    if (arrs.length >= 8) { toast('Больше 8 аранжировок не нужно'); return; }
    promptText('Новая аранжировка', 'Название (например, «Акустика»)', '', (name) => {
      const arr = { id: Store.uid(), name: name, steps: autoArrangement(song).steps };
      Store.setArrangements(song.id, arrs.concat([arr]), mainArrangement(song).id);
      if (ui.layer && ui.layer.type === 'struct') { ui.layer.arrId = arr.id; renderLayer(); }
      toast('Аранжировка «' + arr.name + '» создана');
    }, 'Создать');
  }

  function openArrangementMenu(song, arrId) {
    const arrs = songArrangements(song);
    const arr = arrs.find(a => a.id === arrId) || arrs[0];
    const mainId = mainArrangement(song).id;
    const isMain = arr.id === mainId;
    const nameInput = h('input', { type: 'text', value: arr.name, maxlength: 40 });
    const nodes = [
      h('div', { class: 'dialog-row' }, h('button', { class: 'btn ghost', onclick: () => { closeDialog(); openRoadmap(song.id, arr.id); } }, icon('stage'), 'Обзор структуры')),
      h('label', { class: 'field' }, h('span', null, 'Название аранжировки'), nameInput),
      h('p', { class: 'note', style: { margin: '10px 0 0' } }, isMain
        ? 'Это основная аранжировка — она используется при чтении песни.'
        : 'Основная сейчас — «' + ((arrs.find(a => a.id === mainId) || {}).name || '') + '».'),
      h('div', { class: 'dialog-row' },
        h('button', { class: 'btn', onclick: () => {
          const v = nameInput.value.trim();
          if (!v) { nameInput.focus(); return; }
          arr.name = v;
          Store.setArrangements(song.id, arrs, mainId);
          closeDialog(); renderLayer(); toast('Название сохранено');
        } }, 'Сохранить'),
        !isMain ? h('button', { class: 'btn primary', onclick: () => {
          Store.setArrangements(song.id, arrs, arr.id);
          closeDialog(); renderLayer(); toast('«' + arr.name + '» — основная');
        } }, 'Сделать основной') : null
      )
    ];
    if (arrs.length > 1) nodes.push(h('div', { class: 'dialog-row' },
      h('button', { class: 'btn danger', onclick: () => {
        closeDialog();
        confirmDialog('Удалить аранжировку?', '«' + arr.name + '» будет удалена, остальные останутся.', 'Удалить', () => {
          const rest = arrs.filter(a => a.id !== arr.id);
          Store.setArrangements(song.id, rest, isMain ? rest[0].id : mainId);
          if (ui.layer && ui.layer.type === 'struct') ui.layer.arrId = rest[0].id;
          renderLayer();
          toast('Аранжировка удалена');
        }, true);
      } }, icon('trash'), 'Удалить аранжировку')
    ));
    openDialog('Аранжировка', nodes);
  }

  function openAddStepDialog(song, arrId) {
    const secs = songSections(song);
    if (!secs.length) { toast('В тексте песни нет секций'); return; }
    const arrs = songArrangements(song);
    const arr = arrs.find(a => a.id === arrId) || arrs[0];
    const items = secs.map((sec, i) => {
      const lines = sec.blocks.filter(b => b.type === 'pair' || b.type === 'lyric').length;
      return h('button', { class: 'menu-item', onclick: () => {
        arr.steps.push({ s: i, t: secTitle(sec, i), rep: 1 });
        Store.setArrangements(song.id, arrs, mainArrangement(song).id);
        closeDialog(); renderLayer();
      } }, icon('list'), h('span', { class: 'mi-main' }, h('b', null, secTitle(sec, i)),
        h('span', { class: 'mi-sub' }, lines + ' ' + plural(lines, 'строка', 'строки', 'строк'))));
    });
    openDialog('Добавить шаг', items.concat([h('div', { class: 'dialog-row' }, h('button', { class: 'btn', onclick: closeDialog }, 'Отмена'))]));
  }

  // Подсказка 1-го уровня: одна короткая заметка на шаг структуры.
  function openStepNote(song, arrId, idx) {
    const arrs = songArrangements(song);
    const arr = arrs.find(a => a.id === arrId) || arrs[0];
    const step = arr && arr.steps[idx];
    if (!step) return;
    const input = h('input', { type: 'text', value: step.note || '', maxlength: 120, placeholder: 'Например: «Тихо», «A cappella»' });
    const saveNote = (v) => {
      step.note = String(v || '').replace(/\s+/g, ' ').trim().slice(0, 120);
      Store.setArrangements(song.id, arrs, mainArrangement(song).id);
      closeDialog();
      renderLayer();
      toast(step.note ? 'Подсказка сохранена' : 'Подсказка убрана');
    };
    const presets = ['Тихо', 'A cappella', 'Пауза на 5-й строке', 'Повторить 2 раза', 'Вместе с залом', 'На бис'];
    const nodes = [
      h('label', { class: 'field' }, h('span', null, 'Подсказка к шагу «' + (step.t || 'Секция') + '»'), input),
      h('div', { class: 'note-presets-label' }, 'Готовые варианты:'),
      h('div', { class: 'chip-row' }, presets.map(p => h('button', { type: 'button', class: 'pill', onclick: () => { input.value = p; input.focus(); } }, p))),
      h('p', { class: 'note', style: { margin: '10px 0 0' } }, 'Показывается плашкой в шапке шага в «Словах», «Аккордах» и на сцене. Пустая строка — убрать подсказку.'),
      h('div', { class: 'dialog-row' },
        step.note ? h('button', { class: 'btn danger', onclick: () => saveNote('') }, 'Убрать') : null,
        h('button', { class: 'btn primary', onclick: () => saveNote(input.value) }, 'Сохранить')
      )
    ];
    openDialog('Подсказка к шагу', nodes);
    setTimeout(() => input.focus(), 50);
  }

  // Подсказки 2-го уровня: цветные метки у строк секции (пауза, повтор, рифф, тихо, модуляция…).
  function openLineCues(song, arrId, idx) {
    const arrs = songArrangements(song);
    const arr = arrs.find(a => a.id === arrId) || arrs[0];
    const step = arr && arr.steps[idx];
    if (!step) return;
    const secs = songSections(song);
    const res = resolveStep(secs, step);
    if (!res) { toast('Этой секции нет в тексте песни'); return; }
    const title = secTitle(res.sec, res.i);
    const lines = res.sec.blocks.filter(b => b.type === 'pair' || b.type === 'lyric').map(b => String(b.text || '').trim());
    if (!lines.length) { toast('В этой секции нет строк текста'); return; }
    const cur = {};
    for (const c of cueEntriesForSection(song, secs, res.i)) if (c.l < lines.length) cur[c.l] = { k: c.k, text: c.text || '', bars: c.bars || 0 };
    let sel = 0;
    const store = () => {
      const rest = (song.lineCues || []).filter(c => resolveCueSection(secs, c) !== res.i);
      const mine = Object.keys(cur).filter(l => cur[l] && cur[l].k).map(l => {
        const e = cur[l];
        const item = { s: res.i, t: title, l: Number(l), k: e.k };
        const tx = String(e.text || '').trim();
        if (tx) item.text = tx;
        if (e.bars > 0) item.bars = e.bars;
        return item;
      });
      mine.sort((a, b) => a.l - b.l);
      Store.setLineCues(song.id, rest.concat(mine));
    };
    const wrap = h('div');
    // слоты строк для обновления значка с текстом без перерисовки всего диалога (чтобы не терять нажатие после ввода)
    let rows = [];
    const paintRow = (li) => {
      const slot = rows[li];
      if (!slot) return;
      clear(slot);
      const m = cur[li] ? cueMark(cur[li].k, cur[li]) : null;
      if (m) slot.append(m);
    };
    const render = () => {
      clear(wrap);
      const cc = cur[sel];
      wrap.append(h('div', { class: 'cue-palette-label' }, 'Метка для строки ' + (sel + 1) + ':'));
      const pal = h('div', { class: 'cue-palette' });
      pal.append(h('button', { type: 'button', class: 'cue-opt' + (!cc ? ' on' : ''), onclick: () => { delete cur[sel]; store(); render(); } }, 'Без метки'));
      for (const t of CUE_TYPES) {
        pal.append(h('button', { type: 'button', class: 'cue-opt' + (cc && cc.k === t.k ? ' on' : ''), onclick: () => {
          if (!cur[sel]) cur[sel] = { k: t.k, text: '', bars: 0 };
          cur[sel].k = t.k;
          store(); render();
        } }, h('span', { class: 'cue-badge cue-' + t.k }, t.g), t.label));
      }
      wrap.append(pal);
      if (cc) {
        const preview = h('div', { class: 'cue-event-preview' });
        const paint = () => { clear(preview); preview.append(h('span', { class: 'cue-preview-cap' }, 'На экране: '), cueMark(cc.k, cc)); };
        paint();
        const textInput = h('input', { type: 'text', value: cc.text || '', maxlength: 60, placeholder: 'Например: «BPM 76→72»', 'aria-label': 'Текст события' });
        textInput.addEventListener('input', () => { cc.text = textInput.value; paint(); paintRow(sel); store(); });
        textInput.addEventListener('change', () => { cc.text = textInput.value.trim(); textInput.value = cc.text; paint(); paintRow(sel); store(); });
        wrap.append(h('div', { class: 'cue-event' },
          h('label', { class: 'field' }, h('span', null, 'Текст события для строки ' + (sel + 1) + ' (необязательно)'), textInput),
          h('div', { class: 'cue-bars' },
            h('span', { class: 'cue-bars-label' }, 'Длительность в тактах'),
            h('div', { class: 'rep-group' },
              h('button', { type: 'button', class: 'rep-btn', 'aria-label': 'Меньше тактов', onclick: () => { cc.bars = Math.max(0, (cc.bars || 0) - 1); store(); render(); } }, '−'),
              h('span', { class: 'rep-val' }, cc.bars > 0 ? String(cc.bars) : '—'),
              h('button', { type: 'button', class: 'rep-btn', 'aria-label': 'Больше тактов', onclick: () => { cc.bars = Math.min(32, (cc.bars || 0) + 1); store(); render(); } }, '+')
            )
          ),
          preview
        ));
      }
      wrap.append(h('div', { class: 'cue-palette-label' }, 'Строки секции «' + title + '»: нажмите строку, затем выберите метку.'));
      const list = h('div', { class: 'cue-lines' });
      rows = [];
      lines.forEach((text, li) => {
        const slot = h('span', { class: 'cl-mark' });
        rows.push(slot);
        paintRow(li);
        list.append(h('button', { type: 'button', class: 'cue-line' + (li === sel ? ' sel' : ''), onclick: () => { sel = li; render(); } },
          h('span', { class: 'cl-num' }, String(li + 1)),
          slot,
          h('span', { class: 'cl-text' }, text)
        ));
      });
      wrap.append(list);
    };
    render();
    openDialog('Метки строк', [
      wrap,
      h('p', { class: 'note', style: { margin: '10px 0 0' } }, 'Метка показывается цветным значком у строки в «Словах», «Аккордах» и на сцене. К выбранной метке можно добавить текст события (например, «пауза 2 такта», «рифф 4 такта», «BPM 76→72», «D.S. al Coda») и длительность в тактах — они появятся рядом со значком. Скрывается всё переключателем «Показывать подсказки» в настройках.'),
      h('div', { class: 'dialog-row' }, h('button', { class: 'btn primary', onclick: () => { closeDialog(); renderLayer(); } }, 'Готово'))
    ]);
  }

  // ============================================================ режим сцены (живое служение по шагам)
  // Сцена идёт по шагам аранжировки: текущая секция крупно, следующая видна подсказкой,
  // прыжок в любую секцию — чипами, зацикливание — для репетиции. Вид зависит от роли.
  function stageSteps(song, set) {
    const secs = songSections(song);
    const arr = mainArrangement(song, set);
    const out = [];
    (arr.steps || []).forEach((step, idx) => {
      const res = resolveStep(secs, step);
      if (!res) return;
      out.push({ idx: idx, step: step, res: res, title: secTitle(res.sec, res.i), rep: step.rep || 1, note: String(step.note || '').trim() });
    });
    return out;
  }
  function openStage(stepIdx) {
    const song = currentLayerSong();
    if (!song) return;
    clearAutoNext();
    let stage = $('#stage');
    if (stage) stage.remove();
    stage = h('div', { id: 'stage', role: 'dialog', 'aria-label': 'Режим сцены' });
    document.body.append(stage);
    ui.stage.open = true; ui.stage.page = 0; ui.stage.barHidden = false;
    ui.stage.songId = song.id;
    ui.stage.step = Math.max(0, stepIdx || 0);
    ui.stage.loop = false;
    renderStage();
    Wake.enable();
    if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
  }

  function renderStage() {
    const stage = $('#stage');
    if (!stage) return;
    const song = ui.stage.open ? Store.getSong(ui.stage.songId) : null;
    if (!song) { closeStage(); return; }
    const set = setContextSet();
    const ctx = makeCtx(song, set);
    const eff = effSong(song, set);
    const st = S();
    const role = st.profile || 'universal';
    const steps = stageSteps(song, set);
    if (ui.stage.step >= steps.length) ui.stage.step = Math.max(0, steps.length - 1);
    if (ui.stage.step < 0) ui.stage.step = 0;
    const cur = steps[ui.stage.step] || null;
    const nextStep = steps[ui.stage.step + 1] || null;
    const setIndex = set ? set.songIds.indexOf(song.id) : -1;
    const nextId = set && setIndex >= 0 && setIndex < set.songIds.length - 1 ? set.songIds[setIndex + 1] : null;
    const nextSong = nextId ? Store.getSong(nextId) : null;
    clear(stage);
    const fs = st.stageFont || 38;
    const content = h('div', { class: 'stage-content role-' + role, style: { fontSize: fs + 'px' } });
    content.style.setProperty('--chord-fs', Math.max(16, Math.round(fs * 0.55)) + 'px');
    stage.append(content);

    if (!cur) {
      content.append(h('div', { class: 'page' }, h('div', { class: 'stage-empty' }, 'В песне пока нет секций.')));
      ui.stage.pages = 1;
    } else if (role === 'drums') {
      // Барабаны: только структура, темп и подсказки — крупно, без текста.
      const marks = cueEntriesForSection(song, songSections(song), cur.res.i);
      const page = h('div', { class: 'page stage-structure' },
        h('div', { class: 'stage-step-title t-' + sectionTone(cur.title) }, cur.title + (cur.rep > 1 ? ' ×' + cur.rep : '')),
        eff.tempo ? h('div', { class: 'stage-tempo' }, 'темп ' + eff.tempo + (song.timeSig ? ' · ' + song.timeSig : '')) : null,
        cur.note ? h('div', { class: 'stage-cue' }, cur.note) : null,
        marks.length ? h('div', { class: 'stage-marks' }, marks.map(c => h('div', null, 'стр. ' + (c.l + 1) + ' ', cueMark(c.k, c)))) : null
      );
      content.append(page);
      ui.stage.pages = 1; ui.stage.page = 0;
    } else {
      const withChords = role === 'musician' || role === 'keys' || role === 'bass';
      const innerCtx = Object.assign({}, ctx, { showSections: false });
      const node = buildSectionNode(cur.res.sec, innerCtx, withChords, cur.res.i);
      const head = h('div', { class: 'stage-sec-head' },
        h('span', { class: 'stage-sec-title t-' + sectionTone(cur.title) }, cur.title + (cur.rep > 1 ? ' ×' + cur.rep : '')),
        cur.note && ctx.showCues !== false ? h('span', { class: 'stage-sec-cue' }, cur.note) : null);
      const wrapNode = h('div', { class: 'stage-step-node' }, head, node || h('div', { class: 'stage-empty' }, '—'));
      const nodes = [wrapNode];
      ui.stage.pages = paginate(content, nodes, 1);
      if (ui.stage.page >= ui.stage.pages) ui.stage.page = ui.stage.pages - 1;
      if (ui.stage.page < 0) ui.stage.page = 0;
      content.querySelectorAll('.page').forEach((pg, i) => { pg.hidden = i !== ui.stage.page; });
    }

    const metaBits = [
      ctx.current ? ctx.current + (ctx.capo ? ' · капо ' + ctx.capo : '') : '',
      eff.tempo ? 'темп ' + eff.tempo : '', song.timeSig || ''
    ].filter(Boolean).join(' · ');
    // Шапка сцены минимальна: выход, песня и одна кнопка инструментов.
    // Зацикливание, роль и шрифт — в шторке: на служении они не шумят.
    const bar = h('div', { class: 'stage-bar' + (ui.stage.barHidden ? ' hidden' : '') },
      h('button', { class: 'iconbtn stage-exit', 'aria-label': 'Закрыть сцену', onclick: () => confirmCloseStage() }, icon('x')),
      h('div', { class: 'title' }, song.title, metaBits ? h('span', { class: 'stage-meta' }, metaBits) : null),
      ui.stage.loop ? h('span', { class: 'stage-loop-mark' }, icon('loop'), 'повтор') : null,
      h('button', { class: 'iconbtn stage-tools-btn', 'aria-label': 'Инструменты сцены', onclick: () => openStageTools(song) }, icon('settings'))
    );
    // Чипы шагов: прыжок в любую секцию одним тапом, если аранжировку переиграли на ходу.
    const chips = h('div', { class: 'stage-chips' + (ui.stage.barHidden ? ' hidden' : ''), role: 'group', 'aria-label': 'Секции песни' },
      steps.map((sp, i) => h('button', {
        type: 'button', class: 'stage-chip t-' + sectionTone(sp.title) + (i === ui.stage.step ? ' on' : ''),
        'aria-pressed': String(i === ui.stage.step),
        onclick: () => { ui.stage.step = i; ui.stage.page = 0; renderStage(); }
      }, sp.title + (sp.rep > 1 ? ' ×' + sp.rep : ''))));
    const nextLabel = nextStep
      ? 'Дальше: ' + nextStep.title + (nextStep.rep > 1 ? ' ×' + nextStep.rep : '') + (nextStep.note ? ' · ' + nextStep.note : '')
      : (nextSong ? 'Следующая песня: ' + nextSong.title : (set ? 'Конец списка' : 'Конец песни'));
    const foot = h('div', { class: 'stage-foot' + (ui.stage.barHidden ? ' hidden' : '') },
      h('button', { class: 'stage-nav', 'aria-label': 'Предыдущая секция', onclick: () => stagePage(-1) }, icon('chevL')),
      h('div', { class: 'stage-next' },
        h('div', { class: 'stage-next-label' }, nextLabel),
        h('span', { class: 'counter' }, 'шаг ' + (ui.stage.step + 1) + ' из ' + Math.max(1, steps.length) + (ui.stage.pages > 1 ? ' · стр. ' + (ui.stage.page + 1) + '/' + ui.stage.pages : '') + (ui.stage.loop ? ' · повтор секции' : ''))),
      h('button', { class: 'stage-nav', 'aria-label': 'Следующая секция', onclick: () => stagePage(1) }, icon('chevR'))
    );
    const zl = h('div', { class: 'zone left', 'aria-hidden': 'true' });
    const zr = h('div', { class: 'zone right', 'aria-hidden': 'true' });
    const zc = h('div', { class: 'zone', style: { left: '32%', width: '36%' }, 'aria-hidden': 'true' });
    zl.addEventListener('click', () => stagePage(-1));
    zr.addEventListener('click', () => stagePage(1));
    zc.addEventListener('click', () => { ui.stage.barHidden = !ui.stage.barHidden; renderStage(); });
    stage.append(bar, chips, foot, zl, zr, zc);
    const onChip = chips.querySelector('.stage-chip.on');
    if (onChip && onChip.scrollIntoView) onChip.scrollIntoView({ block: 'nearest', inline: 'center' });
    addSwipe(stage, () => stagePage(1), () => stagePage(-1));
  }

  function stagePage(delta) {
    const song = Store.getSong(ui.stage.songId);
    if (!song) return;
    const steps = stageSteps(song, setContextSet());
    if (delta > 0) {
      if (ui.stage.page < ui.stage.pages - 1) { ui.stage.page++; renderStage(); return; }
      if (ui.stage.loop) { ui.stage.page = 0; renderStage(); return; }
      if (ui.stage.step < steps.length - 1) { ui.stage.step++; ui.stage.page = 0; renderStage(); return; }
      const set = setContextSet();
      const idx = set ? set.songIds.indexOf(song.id) : -1;
      if (set && idx >= 0 && idx < set.songIds.length - 1) goStageSong(set.songIds[idx + 1]);
      return;
    }
    if (ui.stage.page > 0) { ui.stage.page--; renderStage(); return; }
    if (ui.stage.step > 0) { ui.stage.step--; ui.stage.page = 0; renderStage(); return; }
    const set = setContextSet();
    const idx = set ? set.songIds.indexOf(song.id) : -1;
    if (set && idx > 0) goStageSong(set.songIds[idx - 1], true);
  }

  function goStageSong(id, toEnd) {
    const next = Store.getSong(id);
    if (!next) return;
    ui.stage.songId = id; ui.stage.page = 0;
    ui.stage.step = toEnd ? Math.max(0, stageSteps(next, setContextSet()).length - 1) : 0;
    ui.layer = { type: 'song', songId: id };
    ui.page = 0;
    renderLayer();
    renderStage();
  }

  // Выход со сцены — осознанный: случайный тап по крестику не уводит
  // с экрана посреди песни. Escape и педаль работают как раньше.
  function confirmCloseStage() {
    openDialog('Выйти со сцены?', [
      h('p', { class: 'pp-info' }, 'Песня и секция запомнятся — вернуться можно кнопкой «Сцена».'),
      h('div', { class: 'dialog-row' },
        h('button', { class: 'btn', onclick: closeDialog }, 'Остаться'),
        h('button', { class: 'btn primary', onclick: () => { closeDialog(); closeStage(); } }, 'Выйти'))
    ]);
  }

  function openStageTools(song) {
    const st = S();
    const fontVal = h('span', { class: 'pill val' }, String(st.stageFont || 38));
    const bumpFont = (d) => {
      st.stageFont = Math.min(96, Math.max(22, (st.stageFont || 38) + d));
      Store.saveNow();
      fontVal.textContent = String(st.stageFont);
      renderStage();
    };
    openDialog('Инструменты сцены', [
      h('div', { class: 'set-rows' }, [
        h('div', { class: 'set-card' },
          h('div', { class: 'sc-head' },
            h('div', { class: 'sc-label' }, 'Повтор секции'),
            h('div', { class: 'sc-hint' }, 'Для репетиции: секция не сменится сама')),
          h('div', { class: 'sc-ctl' }, switchBtn(!!ui.stage.loop, v => {
            ui.stage.loop = v; renderStage();
            toast(v ? 'Секция зациклена — для репетиции' : 'Зацикливание выключено');
          }, 'Зациклить секцию для репетиции'))),
        menuRow('eye', 'Роль: ' + profileName(st.profile || 'universal'), 'Что вы видите на сцене', openRolePicker),
        h('div', { class: 'set-card' },
          h('div', { class: 'sc-head' }, h('div', { class: 'sc-label' }, 'Шрифт сцены')),
          h('div', { class: 'sc-ctl' }, h('div', { class: 'pill-group', role: 'group', 'aria-label': 'Шрифт сцены' },
            h('button', { class: 'pill', 'aria-label': 'Меньше шрифт', onclick: () => bumpFont(-2) }, 'A−'),
            fontVal,
            h('button', { class: 'pill', 'aria-label': 'Больше шрифт', onclick: () => bumpFont(2) }, 'A+'))))
      ]),
      h('p', { class: 'note', style: { marginTop: '12px' } }, 'Тап по центру экрана прячет и показывает управление. Стрелки, пробел и педаль листают секции.'),
      h('div', { class: 'dialog-row' }, h('button', { class: 'btn primary', onclick: closeDialog }, 'Готово'))
    ]);
  }

  function closeStage(silent) {
    const stage = $('#stage');
    if (stage) stage.remove();
    const wasOpen = ui.stage.open;
    ui.stage.open = false;
    if (wasOpen && !silent) {
      if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
      renderLayer();
    }
  }

  // ============================================================ редактор / добавление
  function openAdd() {
    stopAutoscroll();
    ui.layer = { type: 'add', step: 'paste', text: '', meta: null };
    renderLayer();
  }

  function openEdit(songId) {
    const song = Store.getSong(songId);
    if (!song) return;
    stopAutoscroll();
    ui.layer = {
      type: 'edit', step: 'paste', songId: songId,
      text: song.body,
      meta: { title: song.title, author: song.author, key: song.key, capo: song.capo, tempo: song.tempo, timeSig: song.timeSig || '', strum: song.strum || '', tags: (song.tags || []).slice() }
    };
    renderLayer();
  }

  function renderEditorScreen(root, layer) {
    const isEdit = layer.type === 'edit';
    const head = h('div', { class: 'screen-head' },
      h('button', { class: 'iconbtn', 'aria-label': 'Назад', onclick: () => { if (layer.step === 'preview' || layer.step === 'reparse' || layer.step === 'ai') { layer.step = 'paste'; renderLayer(); } else closeLayer(); } }, icon('back')),
      h('h1', null, layer.step === 'reparse' ? 'Переразобрать заново' : (layer.step === 'ai' ? 'Разобрать с ИИ' : (isEdit ? 'Редактировать песню' : 'Добавить песню')))
    );
    const body = h('div', { class: 'screen-body' });
    const foot = h('div', { class: 'screen-foot' });
    const screen = h('div', { class: 'screen' }, head, body, foot);
    root.append(screen);

    if (layer.step === 'paste') renderPasteStep(body, foot, layer);
    else if (layer.step === 'ai') renderAiStep(body, foot, layer);
    else if (layer.step === 'reparse') renderReparseStep(body, foot, layer);
    else renderPreviewStep(body, foot, layer);
  }

  function renderPasteStep(body, foot, layer) {
    const ta = h('textarea', {
      placeholder: 'Вставьте сюда текст песни с аккордами.\n\nНапример:\nКуплет 1:\nAm          F\nВеликий Бог, Ты выше всех…',
      spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off'
    });
    ta.value = layer.text || '';
    ta.addEventListener('input', () => { layer.text = ta.value; });
    body.append(
      h('p', { class: 'step-lead' }, h('b', null, 'Шаг 1 из 3. '), 'Вставьте текст песни — с аккордами или просто слова. Секции и аккорды найдутся сами.'),
      h('label', { class: 'field' }, h('span', null, 'Текст песни'), ta)
    );
    // Открыть файл ChordPro (.cho/.chopro) или обычный .txt: текст кладётся в поле, дальше обычное «Разобрать».
    const fileIn = h('input', { type: 'file', class: 'song-file-input', accept: '.cho,.chopro,.chordpro,.pro,.txt,.xml,text/plain,text/xml', multiple: true, hidden: true });
    fileIn.addEventListener('change', () => {
      const files = Array.from(fileIn.files || []);
      fileIn.value = '';
      if (files.length > 1) importManyFiles(files);
      else if (files.length) readSongFile(files[0], ta, layer);
    });
    body.append(
      fileIn,
      h('div', { class: 'add-ways' },
        h('button', { class: 'btn', onclick: pasteFromClipboard(ta, layer) }, icon('clipboard'), 'Из буфера'),
        h('button', { class: 'btn', onclick: () => fileIn.click() }, icon('upload'), 'Из файла'))
    );
    const moreWays = h('details', { class: 'set-more add-more' }, h('summary', null, 'Ещё способы'));
    // Диктовка голосом (Web Speech API): текст дописывается в поле. Если браузер не умеет — кнопки нет, только подсказка.
    const Dict = speechCtor();
    if (Dict) {
      const dictBtn = h('button', { class: 'btn wide', 'aria-pressed': 'false', style: { marginBottom: '10px' }, onclick: () => toggleDictation() }, icon('mic'), 'Надиктовать');
      const dictHint = h('div', { class: 'dict-hint', hidden: true });
      moreWays.append(dictBtn, dictHint);
      function setDictUI(on, interim) {
        dictBtn.classList.toggle('dict-on', !!on);
        dictBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
        dictBtn.replaceChildren(icon(on ? 'x' : 'mic'), on ? 'Остановить' : 'Надиктовать');
        dictHint.hidden = !on;
        if (on) dictHint.replaceChildren(h('span', { class: 'dict-dot' }), 'Слушаю…' + (interim ? ' ' + interim : ''));
      }
      function appendDictText(chunk) {
        const t = String(chunk || '').trim();
        if (!t) return;
        const cur = ta.value || '';
        ta.value = cur + (cur && !/\s$/.test(cur) ? ' ' : '') + t;
        layer.text = ta.value;
      }
      function toggleDictation() {
        if (ui.dict && ui.dict.owner === layer) { stopDictation(); return; }
        stopDictation();
        let rec;
        try { rec = new Dict(); } catch (e) { toast('Не удалось включить диктовку'); return; }
        rec.lang = 'ru-RU';
        rec.continuous = true;
        rec.interimResults = true;
        if ('maxAlternatives' in rec) rec.maxAlternatives = 1;
        const d = { rec: rec, owner: layer, btn: dictBtn, hint: dictHint };
        ui.dict = d;
        rec.onresult = (ev) => {
          if (ui.dict !== d) return;
          let interim = '';
          const res = (ev && ev.results) || [];
          for (let i = (ev && ev.resultIndex) || 0; i < res.length; i++) {
            const r = res[i];
            const text = r && r[0] ? r[0].transcript : '';
            if (r && r.isFinal) appendDictText(text); else interim += text;
          }
          setDictUI(true, interim.trim());
        };
        rec.onerror = (ev) => {
          if (ui.dict !== d) return;
          const code = ev && ev.error;
          if (code === 'not-allowed' || code === 'service-not-allowed') toast('Микрофон недоступен: разрешите доступ к микрофону в браузере');
          else if (code === 'audio-capture') toast('Микрофон не найден');
          else if (code === 'no-speech') toast('Ничего не расслышал — попробуйте ещё раз');
          else if (code !== 'aborted') toast('Диктовка прервалась: ' + (code || 'ошибка'));
          stopDictation();
        };
        rec.onend = () => { if (ui.dict === d) stopDictation(); };
        try { rec.start(); } catch (e) { toast('Не удалось включить диктовку'); stopDictation(); return; }
        setDictUI(true, '');
      }
    } else {
      moreWays.append(h('div', { class: 'ai-help dict-unsupported' }, 'Надиктовать текст голосом нельзя: этот браузер не поддерживает распознавание речи. Оно работает в Chrome, Edge и Safari.'));
    }
    // «Разобрать с ИИ» — если текст уже разметил ИИ (секции и аккорды), Пюпитр проверит, что слова и аккорды не изменились.
    moreWays.append(
      h('button', { class: 'btn wide', style: { marginBottom: '6px' }, onclick: () => openAiStep(layer) }, icon('edit'), 'Разобрать с ИИ'),
      h('div', { class: 'ai-help' }, 'Есть ИИ (ChatGPT, Алиса, другой)? Он разметит текст: секции и аккорды. Пюпитр проверит, что слова и аккорды не изменились, и покажет расхождения.')
    );
    // Раздел «Исходный текст» — только у сохранённой песни: посмотреть, скопировать, переразобрать заново.
    if (layer.type === 'edit' && layer.songId) {
      const card = rawCard(layer);
      if (card) body.append(card);
    }
    moreWays.append(h('div', { class: 'note' },
      h('b', null, 'Где взять текст: '),
      h('ol', null,
        h('li', null, 'Откройте holychords.pro, найдите песню.'),
        h('li', null, 'Нажмите значок «Скопировать текст» над песней.'),
        h('li', null, 'Вернитесь сюда и нажмите «Вставить из буфера» или вставьте вручную.')
      )
    ));
    body.append(moreWays);
    foot.append(h('button', { class: 'btn primary', onclick: () => parseDraft(layer) }, layer.type === 'edit' ? 'Обновить' : 'Разобрать', icon('chevR')));
  }

  // ---------- исходный текст песни (raw) и переразбор ----------
  function rawStatus(pv) {
    const cur = Parser.VERSION;
    if (pv === cur) return 'разобран парсером v' + cur;
    if (pv > 0) return 'разобран парсером v' + pv + ' · сейчас v' + cur;
    return 'исходник восстановлен из текста песни · парсер v' + cur;
  }
  function rawCard(layer) {
    const song = Store.getSong(layer.songId);
    if (!song) return null;
    const raw = String(song.raw || song.body || '');
    const pv = Number(song.parserVersion) || 0;
    return h('div', { class: 'raw-card' },
      h('div', { class: 'raw-head' },
        h('div', { class: 'raw-title' }, icon('text'), h('span', null, 'Исходный текст')),
        h('div', { class: 'raw-status' }, rawStatus(pv))
      ),
      h('pre', { class: 'raw-pre' }, raw),
      h('div', { class: 'raw-actions' },
        h('button', { class: 'btn', onclick: () => copyRaw(raw) }, icon('clipboard'), 'Скопировать'),
        h('button', { class: 'btn', onclick: () => startReparse(layer) }, icon('history'), 'Переразобрать заново')
      ),
      h('div', { class: 'help' }, pv === 0
        ? 'Песня сохранена до появления исходников — за исходник взят её текущий текст. «Переразобрать заново» соберёт текст песни из исходника текущим парсером; структура, подсказки, темы и история сохранятся.'
        : 'Текст, который вы вставили при добавлении песни. «Переразобрать заново» соберёт текст песни из исходника текущим парсером; структура, подсказки, темы и история сохранятся.')
    );
  }
  function copyText(text, okMsg) {
    const fallback = () => {
      try {
        const ta = h('textarea', { style: { position: 'fixed', top: '-1000px', left: '0', opacity: '0' } });
        ta.value = text;
        document.body.append(ta);
        ta.select();
        const ok = document.execCommand && document.execCommand('copy');
        ta.remove();
        toast(ok ? okMsg : 'Браузер не дал скопировать — выделите текст вручную');
      } catch (e) { toast('Браузер не дал скопировать — выделите текст вручную'); }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => toast(okMsg), fallback);
    } else fallback();
  }
  function copyRaw(text) { copyText(text, 'Исходный текст скопирован'); }

  // ---------- «Разобрать с ИИ»: промпт (js/aiprompt.js) → ответ ИИ → проверка (js/aivalidate.js) → применение ----------
  function aiNotation(layer) {
    // при правке сохранённой песни текст уже в русской нотации — не перекодируем B
    return layer.type === 'edit' ? 'ru' : (S().bLetter === 'en' ? 'en' : 'ru');
  }
  function openAiStep(layer) {
    const raw = String(layer.text || '').trim();
    if (!raw) { toast('Сначала вставьте текст песни'); return; }
    if (!layer.ai) layer.ai = { answer: '', result: null, raw: raw, answerAt: '' };
    if (layer.ai.raw !== raw) { layer.ai.raw = raw; layer.ai.result = null; }
    layer.step = 'ai';
    renderLayer();
    const b = $('.screen-body'); if (b) b.scrollTop = 0;
  }
  function renderAiStep(body, foot, layer) {
    const raw = String(layer.text || '').trim();
    if (!layer.ai) layer.ai = { answer: '', result: null, raw: raw, answerAt: '' };
    const ai = layer.ai;
    const prompt = AIPrompt.build(raw);

    const promptCard = h('div', { class: 'raw-card ai-prompt-card' },
      h('div', { class: 'raw-head' },
        h('div', { class: 'raw-title' }, icon('text'), h('span', null, 'Шаг 1. Текст для ИИ')),
        h('div', { class: 'raw-status' }, 'задание и исходник')
      ),
      h('pre', { class: 'raw-pre' }, prompt),
      h('div', { class: 'raw-actions' },
        h('button', { class: 'btn', onclick: () => copyText(prompt, 'Текст для ИИ скопирован — вставьте его в чат с ИИ') }, icon('clipboard'), 'Скопировать для ИИ')
      ),
      h('div', { class: 'help' }, 'Скопируйте всё это в ChatGPT, Алису или другой ИИ. Он вернёт текст песни с заголовками секций и аккордами.')
    );

    const ta = h('textarea', { placeholder: 'Вставьте сюда ответ ИИ целиком…', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off' });
    ta.value = ai.answer || '';
    const resBox = h('div', { class: 'ai-result-box' });
    const applyBtn = h('button', { class: 'btn primary', onclick: () => applyAi(layer) }, icon('check'), 'Применить');

    // Результат показан, только если ответ не менялся после проверки.
    function currentResult() {
      const res = ai.result;
      if (!res) return null;
      if (ai.raw !== raw || ai.answerAt !== String(ai.answer || '').trim()) return null;
      return res;
    }
    function renderResult() {
      const res = currentResult();
      applyBtn.disabled = !(res && res.ok);
      resBox.replaceChildren();
      if (!res) {
        if (ai.result) resBox.append(h('div', { class: 'ai-help ai-stale' }, 'Ответ изменился — нажмите «Проверить» ещё раз.'));
        return;
      }
      if (res.ok) {
        const st = (res.parsed && res.parsed.stats) || {};
        resBox.append(h('div', { class: 'ai-result ok' },
          h('div', { class: 'ai-result-head' }, icon('check'), h('span', null, 'Проверено: слова совпадают, аккорды совпадают')),
          h('div', { class: 'ai-result-sub' }, 'Секций: ' + (st.sections || 0) + ' · слов: ' + (st.words || 0) + ' · аккордов: ' + (st.chords || 0) + '. Можно применять.'),
          res.warnings.length ? h('div', { class: 'ai-warn' }, ...res.warnings.map(w => h('div', null, 'Замечание: ' + w.message))) : null
        ));
      } else {
        resBox.append(h('div', { class: 'ai-result bad' },
          h('div', { class: 'ai-result-head' }, icon('x'), h('span', null, 'Проверено: есть расхождения — применить нельзя')),
          h('ul', null, ...res.errors.map(e => h('li', null, e.message))),
          res.warnings.length ? h('div', { class: 'ai-warn' }, ...res.warnings.map(w => h('div', null, 'Замечание: ' + w.message))) : null
        ));
      }
    }
    function runAiCheck() {
      ai.answer = ta.value;
      const answer = String(ai.answer || '').trim();
      if (!answer) { toast('Вставьте ответ ИИ'); ta.focus(); return; }
      let res;
      try { res = AIValidate.check(raw, answer, { notation: aiNotation(layer) }); }
      catch (e) { toast('Не удалось проверить ответ'); return; }
      ai.result = res; ai.raw = raw; ai.answerAt = answer;
      renderResult();
      try { resBox.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) { /* не критично */ }
    }
    ta.addEventListener('input', () => { ai.answer = ta.value; renderResult(); });

    body.append(
      h('div', { class: 'note' }, h('b', null, 'Как это работает: '), 'скопируйте текст для ИИ и вставьте его в чат с ИИ; затем вставьте сюда ответ ИИ, нажмите «Проверить» и, если всё совпало, — «Применить».'),
      promptCard,
      h('label', { class: 'field' }, h('span', null, 'Шаг 2. Ответ ИИ'), ta),
      h('button', { class: 'btn wide', style: { marginBottom: '12px' }, onclick: () => runAiCheck() }, icon('check'), 'Проверить'),
      resBox
    );
    renderResult();
    foot.append(
      h('button', { class: 'btn', onclick: () => { layer.step = 'paste'; renderLayer(); } }, 'Назад'),
      applyBtn
    );
  }
  function applyAi(layer) {
    const ai = layer.ai;
    if (!ai || !ai.result || !ai.result.ok) return;
    const answer = String(ai.answer || '').trim();
    if (ai.raw !== String(layer.text || '').trim() || ai.answerAt !== answer) { toast('Нажмите «Проверить» ещё раз'); return; }
    parseDraft(layer, answer);
  }
  // Разбор исходника текущим парсером: тот же путь, что при добавлении песни.
  function reparseSong(song) {
    const raw = String(song.raw || song.body || '');
    const optNotation = song.rawNotation === 'en' ? 'en' : 'ru';
    const prep = Parser.prepareImport(raw, { notation: optNotation });
    const notation = prep.stats && prep.stats.notation ? prep.stats.notation : optNotation;
    const parsed = Parser.parseBody(prep.text, { notation: notation });
    return { prep: prep, parsed: parsed, notation: notation, body: Parser.serialize(parsed.blocks) };
  }
  // Сколько строк изменится: удалённые + добавленные (через наибольшую общую подпоследовательность строк).
  function diffLineCount(a, b) {
    if (a === b) return 0;
    const x = a.split('\n'), y = b.split('\n');
    let prev = new Array(y.length + 1).fill(0);
    for (let i = 1; i <= x.length; i++) {
      const cur = new Array(y.length + 1).fill(0);
      for (let j = 1; j <= y.length; j++) cur[j] = x[i - 1] === y[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]);
      prev = cur;
    }
    const lcs = prev[y.length];
    return (x.length - lcs) + (y.length - lcs);
  }
  function startReparse(layer) {
    const song = Store.getSong(layer.songId);
    if (!song) return;
    let res;
    try { res = reparseSong(song); } catch (e) { toast('Не удалось разобрать исходный текст'); return; }
    if (!res.parsed.blocks.length) { toast('Не удалось разобрать исходный текст'); return; }
    const oldBody = String(song.body || '');
    layer.reparse = {
      body: res.body, parsed: res.parsed,
      changed: diffLineCount(oldBody, res.body),
      was: oldBody ? oldBody.split('\n').length : 0,
      now: res.body ? res.body.split('\n').length : 0,
      fromVersion: Number(song.parserVersion) || 0
    };
    layer.step = 'reparse';
    renderLayer();
    const b = $('.screen-body'); if (b) b.scrollTop = 0;
  }
  function renderReparseStep(body, foot, layer) {
    const song = Store.getSong(layer.songId);
    const rp = layer.reparse;
    if (!song || !rp) { layer.step = 'paste'; renderLayer(); return; }
    const ctx = makeCtx(song);
    const preview = h('div', { class: 'preview' },
      h('div', { class: 'preview-label' }, 'Предпросмотр после переразбора'),
      h('div', { class: 'song-content', style: { padding: '0', fontSize: '16px', overflow: 'visible' } },
        ...buildAllSections({ body: rp.body }, ctx, true))
    );
    const info = rp.changed === 0
      ? 'Текст песни не изменится: исходник разбирается текущим парсером так же, как сейчас. Обновится только версия парсера (v' + (rp.fromVersion || '—') + ' → v' + Parser.VERSION + ').'
      : 'Текст песни изменится: ' + rp.changed + ' ' + plural(rp.changed, 'строка', 'строки', 'строк') + ' (было ' + rp.was + ', станет ' + rp.now + ').';
    body.append(
      h('div', { class: 'note' }, h('b', null, 'Переразобрать заново: '), 'текст песни собирается из исходника парсером v' + Parser.VERSION + '. Структура, подсказки, темы, тональность и история песни сохранятся.'),
      h('div', { class: 'note reparse-info' }, info),
      preview
    );
    foot.append(
      h('button', { class: 'btn', onclick: () => { layer.step = 'paste'; renderLayer(); } }, 'Отмена'),
      h('button', { class: 'btn primary', onclick: () => applyReparse(layer) }, icon('check'), 'Переразобрать')
    );
  }
  function applyReparse(layer) {
    const song = Store.getSong(layer.songId);
    const rp = layer.reparse;
    if (!song || !rp) return;
    Store.updateSong(song.id, { body: rp.body, parserVersion: Parser.VERSION });
    toast(rp.changed === 0 ? 'Без изменений — версия парсера обновлена' : 'Текст песни пересобран из исходника');
    renderHome();
    openSong(song.id);
  }

  // ---------- диктовка текста (Web Speech API) ----------
  function speechCtor() {
    return window.SpeechRecognition || window.webkitSpeechRecognition || null;
  }
  // Останавливает диктовку (если идёт) и возвращает кнопку в исходный вид.
  function stopDictation() {
    const d = ui.dict;
    if (!d) return;
    ui.dict = null;
    try { if (d.rec.stop) d.rec.stop(); else if (d.rec.abort) d.rec.abort(); } catch (e) { /* уже остановлено */ }
    if (d.btn) { d.btn.classList.remove('dict-on'); d.btn.setAttribute('aria-pressed', 'false'); d.btn.replaceChildren(icon('mic'), 'Надиктовать'); }
    if (d.hint) { d.hint.hidden = true; d.hint.replaceChildren(); }
  }
  // ---------- голосовой поиск (Web Speech API + VoiceSearch) ----------
  // Кнопка микрофона в строке поиска: распознаёт «найди Велик Ты Боже» / «открой …»,
  // отбрасывает «найди/открой/песню/пожалуйста», ищет и с опечатками (VoiceSearch.rank).
  function voiceUI(on, interim) {
    const v = ui.voiceRec;
    if (!v) return;
    if (v.btn) {
      v.btn.classList.toggle('on', !!on);
      v.btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      v.btn.setAttribute('aria-label', on ? 'Остановить голосовой поиск' : 'Голосовой поиск');
    }
    if (v.hint) {
      v.hint.hidden = !on;
      if (on) v.hint.replaceChildren(h('span', { class: 'dict-dot' }), interim ? 'Слышу: ' + interim : 'Слушаю… скажите название песни');
    }
  }
  // Останавливает распознавание (если идёт) и убирает подсказку; поле возвращает к текущему запросу.
  function voiceStop() {
    const v = ui.voiceRec;
    if (!v) return;
    ui.voiceRec = null;
    if (v.timer) clearTimeout(v.timer);
    try { if (v.rec.stop) v.rec.stop(); else if (v.rec.abort) v.rec.abort(); } catch (e) { /* уже остановлено */ }
    if (v.btn) { v.btn.classList.remove('on'); v.btn.setAttribute('aria-pressed', 'false'); v.btn.setAttribute('aria-label', 'Голосовой поиск'); }
    if (v.hint && v.hint.parentNode) v.hint.parentNode.removeChild(v.hint);
    if (v.input && !v.applied) v.input.value = ui.query || '';
  }
  function toggleVoiceSearch() {
    if (ui.voiceRec) { voiceStop(); return; }
    startVoiceSearch();
  }
  function startVoiceSearch() {
    const SR = speechCtor();
    const VS = window.VoiceSearch;
    if (!SR || !VS) { toast('Голосовой поиск не поддерживается этим браузером — введите запрос текстом'); return; }
    voiceStop();
    let rec;
    try { rec = new SR(); } catch (e) { toast('Не удалось включить микрофон'); return; }
    rec.lang = 'ru-RU';
    rec.continuous = false;
    rec.interimResults = true;
    if ('maxAlternatives' in rec) rec.maxAlternatives = 3;
    const input = document.querySelector('.searchbox input');
    const btn = document.querySelector('.searchbox .mic-btn');
    const bar = document.querySelector('.searchbar');
    let hint = null;
    if (bar) { hint = h('div', { class: 'voice-hint', role: 'status', hidden: true }); bar.append(hint); }
    const v = { rec: rec, input: input, btn: btn, hint: hint, timer: 0, applied: false };
    ui.voiceRec = v;
    rec.onresult = (ev) => {
      if (ui.voiceRec !== v) return;
      let interim = '', finalText = '';
      const res = (ev && ev.results) || [];
      for (let i = (ev && ev.resultIndex) || 0; i < res.length; i++) {
        const r = res[i];
        const text = r && r[0] ? r[0].transcript : '';
        if (r && r.isFinal) finalText += text; else interim += text;
      }
      if (finalText.trim()) { v.applied = true; voiceStop(); applyVoiceText(finalText); return; }
      if (v.input && interim.trim()) v.input.value = interim.trim();
      voiceUI(true, interim.trim());
    };
    rec.onerror = (ev) => {
      if (ui.voiceRec !== v) return;
      const code = ev && ev.error;
      voiceStop();
      if (code === 'not-allowed' || code === 'service-not-allowed') toast('Микрофон недоступен: разрешите доступ к микрофону в браузере');
      else if (code === 'audio-capture') toast('Микрофон не найден');
      else if (code === 'no-speech') toast('Ничего не расслышал — попробуйте ещё раз');
      else if (code !== 'aborted') toast('Голосовой поиск прервался: ' + (code || 'ошибка'));
    };
    rec.onend = () => { if (ui.voiceRec === v) voiceStop(); };
    try { rec.start(); } catch (e) { toast('Не удалось включить микрофон'); voiceStop(); return; }
    voiceUI(true, '');
    // Защита от зависания (iOS Safari): нет ответа 8 с — остановить и подсказать.
    v.timer = setTimeout(() => {
      if (ui.voiceRec !== v) return;
      voiceStop();
      toast('Распознавание не ответило. Попробуйте ещё раз или введите запрос текстом');
    }, 8000);
  }
  // Распознанная фраза → запрос в поиске: обычный поиск, а если так ничего не нашлось — поиск с опечатками.
  function applyVoiceText(text) {
    const VS = window.VoiceSearch;
    const input = document.querySelector('.searchbox input');
    const clearBtn = document.querySelector('.searchbox .clear');
    const cmd = VS ? VS.parseCommand(text) : { action: 'find', query: String(text || '').trim() };
    const q = cmd.query;
    if (!q) { toast('Не расслышал название. Скажите: «Найди Велик Ты Боже»'); return; }
    const all = Store.get().songs;
    let ids = all.filter(s => matchesQuery(s, q)).map(s => s.id);
    let fuzzy = false;
    if (!ids.length && VS) {
      fuzzy = true;
      ids = VS.rank(q, all.map(s => ({ id: s.id, title: s.title, text: songSearchText(s) }))).map(r => r.id);
    }
    ui.query = q;
    ui.tagFilter = null;
    ui.voice = ids.length ? { q: q, ids: ids, fuzzy: fuzzy } : null;
    if (input) input.value = q;
    if (clearBtn) clearBtn.hidden = false;
    updateList();
    if (cmd.action === 'open') {
      if (ids.length) { openSong(ids[0]); return; }
      toast('Не нашёл песню «' + q + '». Попробуйте сказать иначе или найдите вручную');
      return;
    }
    if (!ids.length) toast('Ничего не нашлось по запросу «' + q + '»');
    else if (fuzzy) toast('Нашёл похожее: ' + (Store.getSong(ids[0]) || {}).title);
  }

  // Файл песни (.cho/.chopro/.txt) → текст в поле. Разбор — обычной кнопкой «Разобрать».
  const SONG_FILE_MAX = 512 * 1024;
  function readSongFile(file, ta, layer) {
    if (!file) return;
    if (file.size > SONG_FILE_MAX) { toast('Файл слишком большой — это не текст песни'); return; }
    const rd = new FileReader();
    rd.onload = () => {
      const text = String(rd.result || '');
      if (text.indexOf('\u0000') >= 0) { toast('Это не текстовый файл'); return; }
      if (!text.trim()) { toast('Файл пустой'); return; }
      const os = Parser.parseOpenSong(text);
      const filled = os
        ? ['{title: ' + (os.title || file.name.replace(/\.[^.]+$/, '')) + '}',
           os.author ? '{artist: ' + os.author + '}' : '',
           os.key ? '{key: ' + os.key + '}' : '',
           os.tempo ? '{tempo: ' + os.tempo + '}' : '',
           '', os.text].filter(x => x !== '').join('\n')
        : text;
      ta.value = filled; layer.text = filled;
      ta.scrollTop = 0;
      toast('Файл «' + file.name + '» загружен — нажмите «Разобрать»', 3500);
    };
    rd.onerror = () => toast('Не удалось прочитать файл');
    rd.readAsText(file);
  }
  // Несколько файлов сразу: каждая песня разбирается и добавляется сама, дубли пропускаются.
  async function importManyFiles(files) {
    let added = 0, skipped = 0, failed = 0;
    for (const file of files.slice(0, 100)) {
      try {
        if (file.size > SONG_FILE_MAX) { failed++; continue; }
        const text = await file.text();
        if (!text.trim() || text.indexOf('\u0000') >= 0) { failed++; continue; }
        const os = Parser.parseOpenSong(text);
        const raw = os ? os.text : text;
        const prep = Parser.prepareImport(raw, { notation: S().bLetter === 'en' ? 'en' : 'ru' });
        const notation = prep.stats && prep.stats.notation ? prep.stats.notation : 'ru';
        const parsed = Parser.parseBody(prep.text, { notation: notation });
        if (!parsed.blocks.length) { failed++; continue; }
        const title = (os && os.title) || prep.title || file.name.replace(/\.[^.]+$/, '');
        const author = (os && os.author) || prep.author || '';
        const dup = Store.get().songs.find(x => shareNorm(x.title) === shareNorm(title) && shareNorm(x.author) === shareNorm(author));
        if (dup) { skipped++; continue; }
        const key = Chords.normalizeKey((os && os.key) || prep.meta.key || '', notation) || Parser.inferKey(parsed.blocks) || '';
        Store.addSong({
          title: title, author: author, key: key, currentKey: key,
          capo: Number(prep.meta.capo) || 0,
          tempo: (os && os.tempo) || Number(prep.meta.tempo) || 0,
          timeSig: prep.meta.timeSig || '', strum: prep.meta.strum || '',
          ccli: (os && os.ccli) || '',
          body: Parser.serialize(parsed.blocks),
          raw: raw, rawNotation: notation, parserVersion: Parser.VERSION, source: prep.url || ''
        });
        added++;
      } catch (e) { failed++; }
    }
    renderHome();
    toast('Добавлено песен: ' + added +
      (skipped ? ' · дублей пропущено: ' + skipped : '') +
      (failed ? ' · не удалось: ' + failed : ''), 4500);
    if (added) closeLayer();
  }
  // Примеры песен: три песни-образца добавляются в библиотеку, уже добавленные не дублируются
  function addDemoSongsFromMenu() {
    const n = Store.addDemoSongs();
    if (n) {
      ui.tab = 'songs'; ui.query = ''; ui.tagFilter = null;
      if (S().favOnly) { S().favOnly = false; Store.saveNow(); }
      closeDialog(); renderHome();
    }
    toast(n ? 'Добавлено примеров песен: ' + n : 'Примеры песен уже в библиотеке');
  }
  function importSongFileFromMenu() {
    openAdd();
    const inp = document.querySelector('.song-file-input');
    if (inp) inp.click();
  }
  function pasteFromClipboard(ta, layer) {
    return async () => {
      try {
        if (!navigator.clipboard || !navigator.clipboard.readText) throw new Error('no clipboard');
        const text = await navigator.clipboard.readText();
        if (!text || !text.trim()) { toast('В буфере нет текста'); return; }
        ta.value = text; layer.text = text;
        toast('Текст вставлен — нажмите «Разобрать»');
      } catch (e) {
        ta.focus();
        toast('Браузер не дал доступ к буферу — вставьте вручную (долгое нажатие → «Вставить»)');
      }
    };
  }

  // aiText — ответ ИИ, уже проверенный валидатором: из него собирается текст песни, а исходник (raw) остаётся тем, что вставил пользователь.
  function parseDraft(layer, aiText) {
    const raw = String(layer.text || '').trim();
    if (!raw) { toast('Сначала вставьте текст песни'); return; }
    const notation = aiNotation(layer);
    const meta = Parser.prepareImport(raw, { notation: notation });
    layer.notation = (meta.stats && meta.stats.notation) || 'ru';
    layer.prepared = aiText ? Parser.normalizeInput(String(aiText)) : meta.text;
    const parsed = Parser.parseBody(layer.prepared, { notation: layer.notation });
    layer.fromAi = !!aiText;
    if (!parsed.blocks.length) { toast('Не удалось разобрать текст'); return; }
    const key = (meta.meta.key && Chords.normalizeKey(meta.meta.key, layer.notation)) || Parser.inferKey(parsed.blocks) || '';
    const prev = layer.meta || {};
    layer.meta = {
      title: meta.title || prev.title || '',
      author: meta.author || prev.author || '',
      key: key || prev.key || '',
      capo: meta.meta.capo ? Math.min(12, Math.max(0, parseInt(meta.meta.capo, 10) || 0)) : (prev.capo || 0),
      tempo: meta.meta.tempo ? (parseInt(meta.meta.tempo, 10) || prev.tempo || 0) : (prev.tempo || 0),
      strum: meta.meta.strum || prev.strum || '',
      timeSig: meta.meta.timeSig || prev.timeSig || '',
      tags: Array.isArray(prev.tags) ? prev.tags.slice() : Store.normalizeTags(prev.tags || []),
      url: meta.url || prev.url || ''
    };
    layer.importInfo = { stats: meta.stats || {}, meta: meta.meta || {} };
    layer.parsed = parsed;
    layer.step = 'preview';
    renderLayer();
    const b = $('.screen-body'); if (b) b.scrollTop = 0;
  }

  function renderPreviewStep(body, foot, layer) {
    const parsed = layer.parsed || Parser.parseBody(layer.text);
    layer.parsed = parsed;
    if (!layer.notation) layer.notation = 'ru';
    const meta = layer.meta;

    const titleInput = h('input', { type: 'text', value: meta.title, placeholder: 'Название песни', maxlength: 90 });
    titleInput.addEventListener('input', () => { meta.title = titleInput.value; });
    const authorInput = h('input', { type: 'text', value: meta.author, placeholder: 'Автор / исполнитель', maxlength: 90 });
    authorInput.addEventListener('input', () => { meta.author = authorInput.value; });

    const keySel = h('select', { 'aria-label': 'Тональность' });
    keySel.append(h('option', { value: '' }, 'не указана'));
    for (const k of [...Chords.MAJOR_KEYS, ...Chords.MINOR_KEYS]) keySel.append(h('option', { value: k }, k));
    if (meta.key && ![...keySel.options].some(o => o.value === meta.key)) keySel.append(h('option', { value: meta.key }, meta.key));
    keySel.value = meta.key || '';
    keySel.addEventListener('change', () => { meta.key = keySel.value; });

    const capoSel = h('select', { 'aria-label': 'Каподастр' });
    for (let i = 0; i <= 12; i++) capoSel.append(h('option', { value: String(i) }, i === 0 ? 'нет' : String(i)));
    capoSel.value = String(meta.capo || 0);
    capoSel.addEventListener('change', () => { meta.capo = Number(capoSel.value); });

    const tempoInput = h('input', { type: 'number', min: '30', max: '260', inputmode: 'numeric', value: meta.tempo || '', placeholder: '—' });
    tempoInput.addEventListener('input', () => { meta.tempo = Number(tempoInput.value) || 0; });

    // буква B: русская нотация (B = си-бемоль) или английская (B = си); при смеси B и H — всегда русская
    const noteSel = h('select', { 'aria-label': 'Буква B' });
    noteSel.append(h('option', { value: 'ru' }, 'B = си-бемоль (рус.)'));
    noteSel.append(h('option', { value: 'en' }, 'B = си (англ.)'));
    noteSel.value = layer.notation;
    const mixed = !!(layer.importInfo && layer.importInfo.stats && layer.importInfo.stats.mixed);
    if (mixed) noteSel.disabled = true;
    noteSel.addEventListener('change', () => {
      layer.notation = noteSel.value === 'en' ? 'en' : 'ru';
      layer.parsed = Parser.parseBody(layer.prepared || layer.text, { notation: layer.notation });
      const im = layer.importInfo && layer.importInfo.meta;
      if (!(im && im.key)) meta.key = Parser.inferKey(layer.parsed.blocks) || meta.key;
      renderLayer();
    });

    // предпросмотр
    const ctx = {
      original: Chords.normalizeKey(meta.key) || '', current: Chords.normalizeKey(meta.key) || '',
      capo: 0, shapes: Chords.normalizeKey(meta.key) || '', steps: 0, flats: false, showSections: true
    };
    const preview = h('div', { class: 'preview' },
      h('div', { class: 'preview-label' }, 'Предпросмотр'),
      h('div', { class: 'song-content', style: { padding: '0', fontSize: '16px', overflow: 'visible' } },
        ...buildAllSections({ body: Parser.serialize(parsed.blocks) }, ctx, true))
    );

    const stats = parsed.sections.length;
    const chordLines = parsed.blocks.filter(b => b.type === 'pair' || b.type === 'chord').length;
    const secChips = parsed.sections.map(sec => sec.title).filter(Boolean);
    const dup = layer.type !== 'edit' && meta.title
      ? Store.get().songs.find(x => shareNorm(x.title) === shareNorm(meta.title) && shareNorm(x.author) === shareNorm(meta.author))
      : null;
    if (layer.fromAi) body.append(h('div', { class: 'note reparse-info ai-applied' }, h('b', null, 'Разобрано из ответа ИИ: '), 'слова и аккорды сверены с исходником.'));
    body.append(...[
      h('p', { class: 'step-lead' }, h('b', null, 'Шаг 2 из 3. '), 'Проверьте, что песня понята правильно, и сохраните.'),
      h('div', { class: 'recog-chips' },
        h('span', { class: 'recog-chip' }, meta.key ? 'Тональность ' + meta.key : 'Тональность не найдена'),
        h('span', { class: 'recog-chip' }, stats + ' ' + plural(stats, 'секция', 'секции', 'секций')),
        h('span', { class: 'recog-chip' }, chordLines ? 'Аккорды найдены' : 'Без аккордов'),
        meta.tempo ? h('span', { class: 'recog-chip' }, 'темп ' + meta.tempo) : null,
        meta.timeSig ? h('span', { class: 'recog-chip' }, 'размер ' + meta.timeSig) : null,
        Number(meta.capo) ? h('span', { class: 'recog-chip' }, 'капо ' + meta.capo) : null),
      secChips.length ? h('div', { class: 'recog-chips sec-chips' }, secChips.map(t => h('span', { class: 'recog-chip sec' }, t))) : null,
      dup ? h('div', { class: 'note dup-note' }, h('b', null, 'Похожая песня уже есть: '), '«' + dup.title + '». При сохранении Пюпитр спросит, что делать — дубль молча не создастся.') : null,
      h('label', { class: 'field' }, h('span', null, 'Название'), titleInput),
      h('div', { class: 'field-row' },
        h('label', { class: 'field' }, h('span', null, 'Тональность'), keySel)),
      preview,
      h('details', { class: 'set-more' },
        h('summary', null, 'Подробнее: автор, капо, темп, темы'),
        h('label', { class: 'field' }, h('span', null, 'Автор / исполнитель'), authorInput),
        h('div', { class: 'field-row' },
          h('label', { class: 'field' }, h('span', null, 'Каподастр'), capoSel),
          h('label', { class: 'field' }, h('span', null, 'Темп'), tempoInput)),
        h('label', { class: 'field' }, h('span', null, 'Буква B'), noteSel,
          h('div', { class: 'help' }, mixed ? 'В тексте есть и B, и H — это русская нотация: B = си-бемоль, H = си' : 'Как читать B: си-бемоль (русская нотация) или си (английская). H — всегда си')),
        buildTagPicker(meta))
    ].filter(Boolean));

    foot.append(
      h('button', { class: 'btn', onclick: () => { layer.step = 'paste'; renderLayer(); } }, 'Текст'),
      h('button', { class: 'btn primary', onclick: () => saveDraft(layer) }, icon('check'), 'Сохранить')
    );
  }

  function saveDraft(layer) {
    const parsed = layer.parsed || Parser.parseBody(layer.text);
    const meta = layer.meta;
    let title = String(meta.title || '').trim();
    if (!title) {
      const firstLine = parsed.blocks.find(b => (b.type === 'pair' || b.type === 'lyric') && String(b.text || '').trim());
      title = firstLine ? String(firstLine.text).trim().slice(0, 60) : 'Без названия';
      meta.title = title;
    }
    if (layer.type !== 'edit' && !layer.dupChoice) {
      const dup = Store.get().songs.find(x => shareNorm(x.title) === shareNorm(title) && shareNorm(x.author) === shareNorm(meta.author));
      if (dup) {
        openDialog('Песня уже есть', [
          h('p', { class: 'pp-info' }, '«' + dup.title + '» уже в библиотеке. Что сделать с новым текстом?'),
          menuGroup(null, [
            menuRow('eye', 'Открыть существующую', 'Новый текст не сохранится', () => { renderHome(); openSong(dup.id); }),
            menuRow('edit', 'Заменить текст существующей', 'Структура и подсказки сохранятся', () => { layer.dupChoice = 'replace:' + dup.id; saveDraft(layer); }),
            menuRow('plus', 'Сохранить как новую', 'Будут две песни с одним названием', () => { layer.dupChoice = 'new'; saveDraft(layer); })
          ])
        ]);
        return;
      }
    }
    const body = Parser.serialize(parsed.blocks);
    const key = Chords.normalizeKey(meta.key, layer.notation || 'ru') || Parser.inferKey(parsed.blocks) || '';
    const tags = Store.normalizeTags(meta.tags || []);
    const rawText = String(layer.text || '');
    const data = {
      title: title, author: String(meta.author || '').trim(), key: key, currentKey: key,
      capo: Number(meta.capo) || 0, tempo: Number(meta.tempo) || 0, timeSig: meta.timeSig || '', strum: String(meta.strum || '').trim(), tags: tags, body: body,
      raw: rawText, rawNotation: layer.notation === 'en' ? 'en' : 'ru', parserVersion: Parser.VERSION,
      source: meta.url || ''
    };
    if (layer.type === 'edit' && layer.songId) {
      const old = Store.getSong(layer.songId);
      if (old) {
        // Текст песни не меняли (правили только название, темы и т. п.) — исходник и версия парсера остаются прежними.
        if (rawText === old.body) {
          data.raw = old.raw || old.body;
          data.rawNotation = old.rawNotation || 'ru';
          data.parserVersion = Number(old.parserVersion) || 0;
        }
        if (Chords.normalizeKey(old.key) !== key) data.currentKey = key;
      }
      Store.updateSong(layer.songId, data);
      toast('Песня сохранена');
      renderHome();
      openSong(layer.songId);
    } else if (layer.dupChoice && layer.dupChoice.indexOf('replace:') === 0) {
      const dupId = layer.dupChoice.slice('replace:'.length);
      Store.updateSong(dupId, data);
      toast('Песня обновлена');
      renderHome();
      openSong(dupId);
    } else {
      const song = Store.addSong(data);
      toast('Песня добавлена');
      renderHome();
      openSong(song.id);
    }
  }

  // ============================================================ пробуждение экрана
  const Wake = {
    lock: null, want: false,
    async acquire() {
      if (!('wakeLock' in navigator)) return;
      try {
        this.lock = await navigator.wakeLock.request('screen');
        this.lock.addEventListener('release', () => { this.lock = null; });
      } catch (e) { /* экран может гаснуть, если браузер не разрешил */ }
    },
    enable() { this.want = true; if (!this.lock) this.acquire(); },
    release() { this.want = false; if (this.lock) { try { this.lock.release(); } catch (e) {} this.lock = null; } }
  };
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && Wake.want && !Wake.lock) Wake.acquire();
  });

  // ============================================================ клавиатура
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!$('#overlay').hidden) { closeDialog(); return; }
      if (ui.stage.open) { closeStage(); return; }
      if (ui.layer) { closeLayer(); return; }
      return;
    }
    // Открытое окно (диалог/шторка) — клавиши и педаль не листают под ним (v1.2.24).
    if (!$('#overlay').hidden) return;
    if (ui.stage.open) {
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === ' ') { e.preventDefault(); stagePage(1); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') { e.preventDefault(); stagePage(-1); }
      return;
    }
    // Листание в экране песни — в любом режиме (слова/аккорды/структура), не только в словах (v1.2.24).
    if (ui.layer && ui.layer.type === 'song' && !/input|textarea|select/i.test((e.target.tagName || ''))) {
      if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); scrollSong(1); }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); scrollSong(-1); }
    }
  });

  // ============================================================ запуск
  function registerSW() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return;
    window.addEventListener('load', () => {
      // если первая попытка не удалась (например, браузерная проверка сети), пробуем ещё пару раз
      let tries = 0;
      const tryReg = () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {
          if (++tries < 3) setTimeout(tryReg, 4000);
        });
      };
      tryReg();
    });
  }

  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ui.installPrompt = e; });

  // Первый запуск: один экран — роль и три шага. Можно пропустить,
  // больше не показывается (settings.onboarded).
  function maybeOnboard() {
    if (S().onboarded) return;
    if (location.hash && location.hash.indexOf('#set=') >= 0) return; // пришли по ссылке команды — не мешаем
    const finish = (roleId) => {
      if (roleId) applyProfile(roleId);
      S().onboarded = true;
      Store.saveNow();
      closeDialog();
      renderHome();
    };
    openDialog('Пюпитр для вашей команды', [
      h('p', { class: 'pp-info' }, 'Кто вы в команде? Вид песен подстроится под вас, поменять можно в любой момент.'),
      h('div', { class: 'prof-list onboard-roles' }, PROFILES.filter(([id]) => id !== 'universal').map(([id, name, hint]) =>
        h('button', { type: 'button', class: 'prof-opt', onclick: () => finish(id) },
          h('span', { class: 'po-main' }, h('b', null, name), h('span', null, hint)),
          h('span', { class: 'po-mark' }, icon('chevR'))))),
      h('ol', { class: 'onboard-steps' },
        h('li', null, h('b', null, 'Добавьте песни'), ' — вставьте текст с аккордами, Пюпитр разберёт сам.'),
        h('li', null, h('b', null, 'Соберите список'), ' на служение и отправьте ссылку команде.'),
        h('li', null, h('b', null, 'Нажмите «Начать служение»'), ' — текущая секция крупно, следующая видна заранее.')),
      h('div', { class: 'dialog-row' },
        h('button', { class: 'btn ghost', onclick: () => finish(null) }, 'Пропустить'))
    ]);
  }

  function boot() {
    Store.load();
    applyTheme();
    const app = $('#app');
    app.append(h('div', { id: 'home', class: 'screen' }));
    app.append(h('div', { id: 'layer' }));
    renderHome();
    renderLayer();
    checkShareHash();
    maybeOnboard();
    window.addEventListener('hashchange', checkShareHash);
    registerSW();
    window.addEventListener('resize', () => {
      // пересчитать постраничную раскладку при повороте/изменении размера
      if (ui.layer && ui.layer.type === 'song' && ui.mode === 'words' && !ui.stage.open) {
        clearTimeout(boot._rz);
        boot._rz = setTimeout(() => renderLayer(), 180);
      } else if (ui.stage.open) {
        clearTimeout(boot._rz);
        boot._rz = setTimeout(() => renderStage(), 180);
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
