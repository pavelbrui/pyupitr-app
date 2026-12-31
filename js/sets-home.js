/* Пюпитр — главный экран: поиск, список песен и списков, таймер служения, дата и заметка служения, сортировка.
   Наружу — window.SetsHome (renderHome, matchesQuery, songSearchText, updateList, openSortPicker, …).
   «Поделиться списком», «Играли на служении», история и темы — в js/sets-share.js (window.SetsShare).
   Зависимости из app.js (хелперы UI, Store, S, ui, рендер слоя, другие модули) подставляются через bind(). */
(function (global) {
  'use strict';

  // ============================================================ зависимости (bind из app.js)
  let $, h, icon, clear, toast, plural, todayStr, fmtShort, fmtLong, fmtRel, fmtDateWd, pad2, openDialog, closeDialog;
  let Chords, Parser, Store, FuzzySearch, SetShare;
  let S, ui, renderLayer, openSong, openAdd, openHomeMenu, cloudChip, cloudTeamName, setReadOnly, whatsNewSeen;
  let openPPExportDialog, printSet, speechCtor, toggleVoiceSearch, voiceStop;
  let shareSet; // из js/sets-share.js (кнопка «Поделиться» у списка)
  let menuRow, menuGroup; // строки и группы шторки-меню (js/cloud-ui.js) — меню «⋯» экрана служения
  function bind(d) {
    $ = d.$; h = d.h; icon = d.icon; clear = d.clear; toast = d.toast; plural = d.plural; todayStr = d.todayStr;
    fmtShort = d.fmtShort; fmtLong = d.fmtLong; fmtRel = d.fmtRel; fmtDateWd = d.fmtDateWd; pad2 = d.pad2;
    openDialog = d.openDialog; closeDialog = d.closeDialog;
    Chords = d.Chords; Parser = d.Parser; Store = d.Store; FuzzySearch = d.FuzzySearch; SetShare = d.SetShare;
    S = d.S; ui = d.ui; renderLayer = d.renderLayer; openSong = d.openSong; openAdd = d.openAdd; openHomeMenu = d.openHomeMenu;
    cloudChip = d.cloudChip; cloudTeamName = d.cloudTeamName; setReadOnly = d.setReadOnly; whatsNewSeen = d.whatsNewSeen;
    openPPExportDialog = d.openPPExportDialog; printSet = d.printSet; speechCtor = d.speechCtor;
    toggleVoiceSearch = d.toggleVoiceSearch; voiceStop = d.voiceStop;
    shareSet = d.shareSet;
    menuRow = d.menuRow; menuGroup = d.menuGroup;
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

    home.append(
      h('header', { class: 'topbar' },
        h('div', { class: 'brand' },
          h('div', { class: 'brand-mark' }, icon('stand')),
          h('div', null,
            h('div', { class: 'brand-name' }, 'Пюпитр'),
            h('div', { class: 'brand-sub' }, count ? count + ' ' + plural(count, 'песня', 'песни', 'песен') : 'Песенник группы прославления')
          )
        ),
        cloudChip(),
        h('button', { class: 'iconbtn menu-btn' + (whatsNewSeen() ? '' : ' has-new'), 'aria-label': 'Меню', 'data-new': whatsNewSeen() ? null : '1', onclick: openHomeMenu }, icon('more'))
      )
    );

    // поиск
    const input = h('input', {
      type: 'search', placeholder: 'Поиск по названию, автору, словам', 'aria-label': 'Поиск песен',
      value: ui.query, autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'search'
    });
    const clearBtn = h('button', { class: 'clear', 'aria-label': 'Очистить поиск', hidden: !ui.query, onclick: () => { ui.query = ''; ui.voice = null; input.value = ''; clearBtn.hidden = true; input.focus(); updateList(); } }, icon('x'));
    input.addEventListener('input', () => { ui.query = input.value; ui.voice = null; clearBtn.hidden = !ui.query; updateList(); });
    // Голосовой поиск: кнопка микрофона в строке поиска. Если браузер не умеет распознавать речь — кнопки нет.
    // В «Служении» без выбора песен поиск не работает — там и микрофона нет.
    const micBtn = (speechCtor() && window.VoiceSearch && (ui.tab === 'songs' || ui.picking))
      ? h('button', { class: 'mic-btn', type: 'button', 'aria-label': 'Голосовой поиск', 'aria-pressed': 'false', onclick: () => toggleVoiceSearch() }, icon('mic'))
      : null;
    home.append(h('div', { class: 'searchbar' }, h('div', { class: 'searchbox' }, icon('search'), input, micBtn, clearBtn)));

    // сортировка списка песен
    if (ui.tab === 'songs') {
      const cur = S().sort || 'title';
      const tags = Store.allTags();
      if (ui.tagFilter && !tags.some(t => t.key === ui.tagFilter)) ui.tagFilter = null;
      home.append(h('div', { class: 'tabs-line sort-line' },
        h('button', { class: 'pill' + (cur !== 'title' ? ' on' : ''), 'aria-label': 'Сортировка песен', onclick: openSortPicker },
          icon('sort'), sortLabel(cur), icon('chevD')),
        tags.length ? h('button', {
          class: 'pill group-toggle' + (S().groupTags ? ' on' : ''), 'aria-pressed': String(!!S().groupTags), 'aria-label': 'Группировать по темам',
          onclick: () => { S().groupTags = !S().groupTags; Store.saveNow(); renderHome(); }
        }, icon('list'), 'По темам') : null
      ));
      // темы: фильтр по темам (если у песен уже есть темы)
      if (tags.length) home.append(renderTagLine(tags));
    }

    // список на служение: выбор списка
    if (ui.tab === 'sets') home.append(renderSetChips());

    const wrap = h('div', { class: 'list-wrap', id: 'list-wrap' });
    home.append(wrap);
    updateList();
    wrap.scrollTop = scrollTop;

    if (ui.tab === 'songs') {
      home.append(h('button', { class: 'fab', 'aria-label': 'Добавить песню', onclick: openAdd }, icon('plus')));
    }

    home.append(
      h('nav', { class: 'tabbar', 'aria-label': 'Разделы' },
        h('button', { class: ui.tab === 'songs' ? 'on' : '', onclick: () => setTab('songs') }, icon('music'), 'Песни'),
        h('button', { class: ui.tab === 'sets' ? 'on' : '', onclick: () => setTab('sets') }, icon('list'), 'Служение')
      )
    );
  }

  function setTab(tab) {
    if (ui.tab === tab) return;
    ui.tab = tab; ui.query = ''; ui.picking = false; ui.tagFilter = null;
    renderHome();
  }

  // Строка тем над списком: «Все темы» и чипы тем со счётчиком (нажатие — фильтр).
  function renderTagLine(tags) {
    const row = h('div', { class: 'tabs-line tag-line', role: 'group', 'aria-label': 'Темы песен' });
    row.append(h('button', { class: 'pill' + (!ui.tagFilter ? ' on' : ''), onclick: () => { ui.tagFilter = null; renderHome(); } }, 'Все темы'));
    for (const t of tags) {
      row.append(h('button', {
        class: 'pill' + (ui.tagFilter === t.key ? ' on' : ''), 'aria-pressed': String(ui.tagFilter === t.key),
        onclick: () => { ui.tagFilter = ui.tagFilter === t.key ? null : t.key; renderHome(); }
      }, t.name, h('span', { class: 'sub' }, String(t.count))));
    }
    return row;
  }

  function renderSetChips() {
    const sets = Store.get().sets;
    const row = h('div', { class: 'tabs-line', style: { overflowX: 'auto', paddingBottom: '10px' } });
    for (const set of sets) {
      const on = set.id === ui.setId;
      row.append(h('button', {
        class: 'pill' + (on ? ' on' : ''), style: { flex: 'none' },
        onclick: () => { ui.setId = set.id; ui.picking = false; ui.query = ''; renderHome(); }
      }, set.name, set.teamId ? h('span', { class: 'team-chip' }, 'команда') : null, h('span', { class: 'sub' }, (set.date ? fmtShort(set.date) + ' · ' : '') + set.songIds.length)));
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
    if (!songs.length) {
      if (tagFilter) {
        const t = Store.allTags().find(x => x.key === tagFilter);
        wrap.append(emptyState('tag', 'В теме «' + (t ? t.name : '') + '» пока нет песен',
          ui.query ? 'Попробуйте изменить запрос или выбрать другую тему.' : 'Отметьте тему у песни: ⋯ на экране песни → «Темы песни».',
          h('button', { class: 'btn primary', onclick: () => { ui.tagFilter = null; ui.query = ''; renderHome(); } }, 'Показать все песни')));
      }
      else if (ui.query) wrap.append(emptyState('search', 'Ничего не найдено', 'Попробуйте другое слово или очистите поиск.'));
      else wrap.append(emptyState('stand', 'Пока нет песен', 'Нажмите «+» и вставьте текст песни с HolyChords — аккорды и куплеты разберутся сами.',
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
    if (s.tempo) subParts.push(s.tempo + ' bpm');
    const key = Chords.normalizeKey(s.currentKey) || Chords.normalizeKey(s.key);
    const row = h('button', {
      class: 'song-row', type: 'button',
      'aria-pressed': opts.pressed !== undefined ? String(opts.pressed) : null,
      onclick: opts.onclick || (() => openSong(s.id))
    },
      h('span', { class: 'num' }, opts.pressed !== undefined ? null : String((index || 0) + 1)),
      h('span', { class: 'main' },
        h('span', { class: 'title' }, s.title, s.teamId ? h('span', { class: 'team-chip' }, 'команда') : null),
        h('span', { class: 'sub' }, subParts.join(' · ') || 'без аккордов')
      ),
      h('span', { class: 'side' },
        opts.pressed !== undefined ? h('span', { class: 'tick' }, icon('check')) : (key ? h('span', { class: 'key-badge' + (s.currentKey && s.key && Chords.normalizeKey(s.currentKey) !== Chords.normalizeKey(s.key) ? '' : ' orig') }, key) : null)
      )
    );
    return h('li', null, row);
  }

  // Таймер служения: считает время по часам устройства (переживает перезагрузку и уход с экрана).
  function fmtTimer(ms) {
    const total = Math.floor(Math.max(0, ms) / 1000);
    const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), sec = total % 60;
    return (h ? h + ':' + pad2(m) : pad2(m)) + ':' + pad2(sec);
  }
  function stopTimerTick() { if (ui.timerTick) { clearInterval(ui.timerTick); ui.timerTick = null; } }
  function startTimerTick() {
    stopTimerTick();
    if (!S().timerOn) return;
    ui.timerTick = setInterval(() => {
      const el = document.querySelector('.set-timer .timer-val');
      if (!el || !S().timerOn) { stopTimerTick(); return; }
      el.textContent = fmtTimer(Store.timerElapsed());
    }, 500);
  }
  function toggleSetTimer() {
    const on = Store.timerToggle();
    toast(on ? 'Таймер служения пошёл' : 'Таймер служения остановлен');
    renderHome();
  }
  function resetSetTimer() {
    Store.timerReset();
    toast('Таймер служения сброшен');
    renderHome();
  }

  function renderSetsList(wrap) {
    stopTimerTick();
    const st = Store.get();
    if (!st.sets.length) {
      wrap.append(emptyState('list', 'Списки на служение', 'Соберите песни по порядку для конкретного служения — и переключайтесь между ними на сцене.',
        h('button', { class: 'btn primary', onclick: promptNewSet }, icon('plus'), 'Создать список')));
      return;
    }
    let set = Store.getSet(ui.setId) || st.sets[0];
    ui.setId = set.id;
    const ro = setReadOnly(set);
    if (ro) ui.picking = false;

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
    const tOn = !!S().timerOn;
    const tEl = Store.timerElapsed();
    const setNote = String(set.note || '').trim();

    if (set.teamId) wrap.append(h('div', { class: 'cloud-note team-note' }, icon('users'), h('span', null, 'Общий список команды «' + (cloudTeamName(set.teamId) || 'команда') + '»' + (ro ? ' · только просмотр' : ''))));

    // Шапка списка (v1.3.5): подпись даты (только если дата задана), компактный таймер (только если идёт или накопил время)
    // и кнопка «⋯» с остальными действиями списка. Пустая дата и нулевой таймер места не занимают.
    const head = h('div', { class: 'set-head' });
    const meta = h('div', { class: 'set-meta' });
    if (set.date) {
      const dateText = fmtDateWd(set.date) + (set.date === todayStr() ? ' · сегодня' : (set.date < todayStr() ? ' · прошло' : ''));
      meta.append(ro
        ? h('span', { class: 'set-date-cap' }, icon('calendar'), h('span', null, dateText))
        : h('button', { type: 'button', class: 'set-date-cap', 'aria-label': 'Дата служения', onclick: () => openSetDateDialog(set) }, icon('calendar'), h('span', null, dateText)));
    }
    if (tOn || tEl > 0) meta.append(h('button', {
      type: 'button', class: 'pill set-timer' + (tOn ? ' on' : ''), 'aria-label': 'Таймер служения', 'aria-pressed': tOn ? 'true' : 'false',
      onclick: () => toggleSetTimer()
    }, icon(tOn ? 'pause' : 'play'), h('span', { class: 'timer-val' }, fmtTimer(tEl))));
    head.append(h('div', { class: 'set-head-row' }, meta,
      h('button', { type: 'button', class: 'iconbtn set-more', 'aria-label': 'Действия со списком', 'aria-haspopup': 'dialog', onclick: () => openSetMenu(set) }, icon('more'))));
    if (setNote) head.append(ro
      ? h('div', { class: 'set-note-line ro' }, icon('info'), h('span', null, setNote))
      : h('button', { type: 'button', class: 'set-note-line', 'aria-label': 'Заметка к служению', onclick: () => openSetNote(set) }, icon('info'), h('span', null, setNote)));
    wrap.append(head);
    if (tOn) startTimerTick();

    // Главное действие — одна крупная кнопка «Открыть» (только если в списке есть песни).
    if (ids.length) wrap.append(h('button', { type: 'button', class: 'btn primary set-open', onclick: () => startSetPlayback(set) }, icon('play'), 'Открыть'));

    if (!ids.length) {
      wrap.append(emptyState('list', 'Список пуст', 'Добавьте песни в список «' + set.name + '» в нужном порядке.',
        ro ? null : h('button', { class: 'btn primary', onclick: () => { ui.picking = true; renderHome(); } }, icon('plus'), 'Добавить песни')));
      return;
    }
    const ul = h('ul', { class: 'song-list' });
    ids.forEach((id, i) => {
      const s = Store.getSong(id);
      if (!s) return;
      const li = h('li', { style: { display: 'flex', alignItems: 'center', gap: '2px' } });
      li.append(songRow(s, i, { onclick: () => openSong(s.id, { setContext: set.id }) }).firstChild);
      if (!ro) li.append(h('span', { class: 'row-actions' },
        h('button', { class: 'iconbtn sm', 'aria-label': 'Выше', disabled: i === 0, onclick: () => { Store.moveInSet(set.id, id, -1); updateList(); } }, icon('chevU')),
        h('button', { class: 'iconbtn sm', 'aria-label': 'Ниже', disabled: i === ids.length - 1, onclick: () => { Store.moveInSet(set.id, id, 1); updateList(); } }, icon('chevD')),
        h('button', { class: 'iconbtn sm', 'aria-label': 'Убрать из списка', onclick: () => { Store.removeFromSet(set.id, id); updateList(); } }, icon('x'))
      ));
      ul.append(li);
    });
    wrap.append(ul);
    // «Добавить песни» — строкой в конце списка, как «Добавить…» в нативных списках.
    if (!ro) wrap.append(h('button', { type: 'button', class: 'set-add-row', onclick: () => { ui.picking = true; ui.query = ''; renderHome(); } },
      h('span', { class: 'num' }, icon('plus')), h('span', null, 'Добавить песни')));
  }
  function renderHomeHeaderCounts() { /* счётчики в шапке не критичны при выборе */ }

  function startSetPlayback(set) {
    if (!set.songIds.length) return;
    const first = set.songIds[0];
    openSong(first, { setContext: set.id, stage: true });
  }

  // Короткая подпись для строки меню (длинный текст заметки обрезается многоточием).
  function shortText(s, n) {
    s = String(s || '').trim();
    return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s;
  }

  // Меню «⋯» экрана служения (v1.3.5): все действия списка, кроме главного «Открыть».
  // Недоступное в текущем контексте не показывается: у пустого списка нет «Поделиться», «Слайдов» и «Печати»,
  // в общем списке команды только для просмотра — нет правки даты и заметки, сброса нет, пока таймер не накопил время.
  function openSetMenu(set) {
    const cur = Store.getSet(set.id) || set;
    const ids = cur.songIds || [];
    const ro = setReadOnly(cur);
    const note = String(cur.note || '').trim();
    const tOn = !!S().timerOn;
    const tEl = Store.timerElapsed();
    const rowsExport = [];
    if (ids.length) {
      rowsExport.push(menuRow('link', 'Поделиться', 'Ссылка на список для команды', () => shareSet(cur)));
      rowsExport.push(menuRow('stage', 'Слайды', 'Для ProPresenter', () => openPPExportDialog(null, cur)));
      rowsExport.push(menuRow('printer', 'Печать', 'Лист со списком песен', () => printSet(cur)));
    }
    const rowsServe = [];
    if (!ro) {
      rowsServe.push(menuRow('calendar', 'Дата служения', cur.date ? fmtDateWd(cur.date) : 'Не задана', () => openSetDateDialog(cur)));
      rowsServe.push(menuRow('info', 'Заметка к служению', note ? shortText(note, 60) : 'Нет заметки', () => openSetNote(cur)));
    }
    rowsServe.push(menuRow(tOn ? 'pause' : 'play', tOn ? 'Пауза таймера' : (tEl > 0 ? 'Продолжить таймер' : 'Запустить таймер служения'),
      tOn || tEl > 0 ? fmtTimer(tEl) : '', () => toggleSetTimer(), { chev: false }));
    if (tOn || tEl > 0) rowsServe.push(menuRow('refresh', 'Сбросить таймер', '', () => resetSetTimer(), { chev: false }));
    const nodes = [];
    if (rowsExport.length) nodes.push(menuGroup(null, rowsExport));
    nodes.push(menuGroup(rowsExport.length ? 'Служение' : null, rowsServe));
    openDialog(cur.name, nodes);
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
  // Дата служения у списка: окно с календарём и быстрыми кнопками «Сегодня», «В воскресенье», «Без даты».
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

  // Заметка к служению: строка под названием списка на вкладке «Служение» (видна, только если есть), окно редактирования (до 300 знаков).
  function openSetNote(set) {
    const cur = Store.getSet(set.id) || set;
    const text = String(cur.note || '').trim();
    const input = h('textarea', { class: 'note-input', rows: 3, maxlength: 300, placeholder: 'Например: вход — тихо, на причастие — 2-й куплет' });
    input.value = text;
    const saveNote = (v) => {
      const t = String(v || '').replace(/\s+/g, ' ').trim().slice(0, 300);
      Store.setSetNote(cur.id, t);
      closeDialog();
      renderHome();
      toast(t ? 'Заметка сохранена' : 'Заметка убрана');
    };
    openDialog('Заметка к служению', [
      h('label', { class: 'field' }, h('span', null, 'Заметка для «' + cur.name + '»'), input),
      h('p', { class: 'note', style: { margin: '10px 0 0' } }, 'Видна на вкладке «Служение» под названием списка и печатается на листе списка. Нажмите на неё, чтобы изменить. Пустая строка — убрать заметку.'),
      h('div', { class: 'dialog-row' },
        text ? h('button', { class: 'btn danger', onclick: () => saveNote('') }, 'Убрать') : null,
        h('button', { class: 'btn primary', onclick: () => saveNote(input.value) }, 'Сохранить'))
    ]);
    setTimeout(() => input.focus(), 50);
  }


  // ============================================================ история и сортировка
  function openSortPicker() {
    const cur = S().sort || 'title';
    const opts = [
      ['title', 'По названию', 'А → Я'],
      ['recent', 'Недавно играли', 'сначала те, что звучали последними'],
      ['oldest', 'Давно не играли', 'сначала те, что не звучали дольше всех']
    ];
    openDialog('Сортировка песен', opts.map(([v, label, hint]) =>
      h('button', { class: 'menu-item' + (v === cur ? ' on' : ''), onclick: () => { S().sort = v; Store.saveNow(); closeDialog(); renderHome(); } },
        icon(v === cur ? 'check' : 'sort'),
        h('span', { class: 'mi-main' }, h('b', null, label), h('span', { class: 'mi-sub' }, hint)))
    ).concat([h('div', { class: 'dialog-row' }, h('button', { class: 'btn', onclick: closeDialog }, 'Закрыть'))]));
  }

  const api = { bind: bind, normSearch: normSearch, searchCache: searchCache, searchEntry: searchEntry, songSearchText: songSearchText, matchesQuery: matchesQuery, searchScore: searchScore, searchRanked: searchRanked, filterByQuery: filterByQuery, sortLabel: sortLabel, sortedSongs: sortedSongs, renderHome: renderHome, setTab: setTab, renderTagLine: renderTagLine, renderSetChips: renderSetChips, updateList: updateList, emptyState: emptyState, renderSongsList: renderSongsList, renderGroups: renderGroups, songRow: songRow, fmtTimer: fmtTimer, stopTimerTick: stopTimerTick, startTimerTick: startTimerTick, toggleSetTimer: toggleSetTimer, resetSetTimer: resetSetTimer, renderSetsList: renderSetsList, renderHomeHeaderCounts: renderHomeHeaderCounts, startSetPlayback: startSetPlayback, promptNewSet: promptNewSet, nextSundayStr: nextSundayStr, openSetDateDialog: openSetDateDialog, openSetNote: openSetNote, openSetMenu: openSetMenu, openSortPicker: openSortPicker };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (global) global.SetsHome = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
