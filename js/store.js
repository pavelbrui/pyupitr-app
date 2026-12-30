/* Пюпитр — хранилище: localStorage, модель песни, списки на служение, настройки. */
(function (global) {
  'use strict';

  const KEY = 'pyupitr.v1';

  const DEMO_BODY = [
    '[Куплет 1]',
    'Em          C',
    'Утро встречает тишиной,',
    'G           D',
    'Свет за окном — как Твой ответ.',
    'Em            C',
    'Ты собираешь нас с Тобой,',
    'G             D',
    'Чтобы любить и видеть свет.',
    '',
    '[Припев]',
    'C        G',
    'Слава Тебе, слава Тебе,',
    'D          Em',
    'В сердце моём — Твоя любовь.',
    'C        G',
    'Слава Тебе, слава Тебе,',
    'D             Em',
    'Ты — наша песнь и наш покров.',
    '',
    '[Бридж]',
    'Am           Em',
    'Ты верен в каждом дне,',
    'C            D',
    'Ты верен в каждом дне.'
  ].join('\n');

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  // ---------- связь с облаком (cloud.js) ----------
  // Песня/список с полем teamId принадлежит общей библиотеке команды: каждая правка уходит в очередь облака,
  // а при роли «Медиаслужба» (только просмотр) правки не применяются — приложение показывает подсказку.
  function cloud() { return global.Cloud || null; }
  function locked(item) {
    const C = cloud();
    if (!item || !item.teamId || !C || typeof C.isTeamReadOnly !== 'function') return false;
    if (!C.isTeamReadOnly(item.teamId)) return false;
    try { if (typeof C.notifyLocked === 'function') C.notifyLocked(); } catch (e) { /* ok */ }
    return true;
  }
  function hook(kind, item, deleted) {
    const C = cloud();
    if (!C || !item || !item.teamId || typeof C.onLocalChange !== 'function') return;
    try { C.onLocalChange(kind, item, !!deleted); } catch (e) { /* облако не должно ломать сохранение */ }
  }

  function defaults() {
    return {
      version: 1,
      songs: [],
      sets: [],
      settings: {
        theme: 'night',
        wordsFont: 30,
        chordFont: 19,
        stageFont: 38,
        perPage: 'auto',
        mode: 'words',
        profile: 'universal',
        bLetter: 'ru',
        chordDeg: false,
        shapeView: 'piano',
        autoscroll: 2,
        autoNext: 0,
        lang: 'ru',
        showSections: true,
        showCues: true,
        structMode: 'full',
        sort: 'title',
        groupTags: false,
        audioRate: 1,
        padVolume: 60,
        metVolume: 60,
        firstRun: true,
        whatsNewSeen: '',
        timerOn: false,
        timerStart: 0,
        timerAcc: 0
      }
    };
  }

  // Темы (теги): массив строк, без повторов (регистр и ё/е не важны), до 12 тем по 30 символов.
  function tagKey(t) { return String(t || '').toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim(); }
  function normalizeTags(list) {
    const out = [], seen = new Set();
    const arr = Array.isArray(list) ? list : String(list || '').split(',');
    for (const raw of arr) {
      const t = String(raw || '').replace(/^#+/, '').replace(/\s+/g, ' ').trim().slice(0, 30);
      if (!t) continue;
      const k = tagKey(t);
      if (seen.has(k)) continue;
      seen.add(k); out.push(t);
      if (out.length >= 12) break;
    }
    return out;
  }

  // Аудио песни: [{id, title, kind:'file'|'url', src, duration?, mime?, size?}].
  // kind:'url' — src это ссылка (http(s):// или data:), файл лежит как есть;
  // kind:'file' — src это ключ файла в IndexedDB (AudioLib), до 50 МБ.
  // Несколько вариантов на песню: оригинал, акустика, минус… (до 12).
  // Партии инструментов: [{id, instrument, type:'chords'|'text'|'tabs'|'notes', body}].
  // Старые песни могли хранить parts как {} — считаем, что партий нет.
  const PART_TYPES = ['chords', 'text', 'tabs', 'notes'];
  const PART_MAX = 12;
  function normalizeParts(list) {
    if (!Array.isArray(list)) return [];
    const out = [], seen = new Set();
    for (const p of list) {
      if (!p || typeof p !== 'object') continue;
      let id = String(p.id || '').trim();
      if (!id || seen.has(id)) id = uid();
      seen.add(id);
      out.push({
        id: id,
        instrument: String(p.instrument || '').replace(/\s+/g, ' ').trim().slice(0, 40) || 'Партия',
        type: PART_TYPES.indexOf(p.type) >= 0 ? p.type : 'chords',
        body: String(p.body == null ? '' : p.body).slice(0, 20000)
      });
      if (out.length >= PART_MAX) break;
    }
    return out;
  }
  function addPart(songId, data) {
    const s = getSong(songId);
    if (!s) return null;
    const parts = normalizeParts(s.parts);
    if (parts.length >= PART_MAX) return null;
    const p = normalizeParts([Object.assign({ id: uid() }, data || {})])[0];
    parts.push(p);
    updateSong(songId, { parts: parts });
    return p;
  }
  function updatePart(songId, partId, patch) {
    const s = getSong(songId);
    if (!s) return null;
    const parts = normalizeParts(s.parts);
    const i = parts.findIndex(x => x.id === partId);
    if (i < 0) return null;
    parts[i] = normalizeParts([Object.assign({}, parts[i], patch || {}, { id: partId })])[0];
    updateSong(songId, { parts: parts });
    return parts[i];
  }
  function removePart(songId, partId) {
    const s = getSong(songId);
    if (!s) return null;
    const parts = normalizeParts(s.parts).filter(x => x.id !== partId);
    updateSong(songId, { parts: parts });
    return parts;
  }
  function normalizeAudio(list) {
    if (!Array.isArray(list)) return [];
    const out = [], seen = new Set();
    for (const a of list) {
      if (!a || typeof a !== 'object') continue;
      const src = String(a.src == null ? '' : a.src).trim();
      if (!src) continue;
      const id = String(a.id || uid());
      if (seen.has(id)) continue;
      seen.add(id);
      const kind = a.kind === 'file' ? 'file' : 'url';
      const item = {
        id: id,
        title: String(a.title || '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Аудио',
        kind: kind,
        src: src.slice(0, 2000000)
      };
      const dur = Number(a.duration);
      if (isFinite(dur) && dur > 0) item.duration = Math.round(dur * 10) / 10;
      if (kind === 'file') {
        item.mime = String(a.mime || '').slice(0, 60);
        item.size = Math.max(0, Math.round(Number(a.size) || 0));
      }
      out.push(item);
      if (out.length >= 12) break;
    }
    return out;
  }

  function normalizeSong(s) {
    const now = Date.now();
    const body = String(s.body || '');
    return {
      id: s.id || uid(),
      title: String(s.title || 'Без названия').trim() || 'Без названия',
      author: String(s.author || '').trim(),
      // Номер CCLI (необязательный): для отчёта «что играли» и атрибута .pro6.
      // Поле обычное, поэтому синк команды (cloud.js stripTeam) везёт его как author.
      ccli: String(s.ccli || '').replace(/\s+/g, '').trim().slice(0, 40),
      key: s.key || '',
      currentKey: s.currentKey || s.key || '',
      capo: Number(s.capo) || 0,
      tempo: Number(s.tempo) || 0,
      strum: String(s.strum || '').trim(),
      // Заметка к песне: свободный текст до 300 знаков, показывается плашкой под панелью песни.
      note: String(s.note || '').replace(/\s+/g, ' ').trim().slice(0, 300),
      tags: normalizeTags(s.tags),
      body: body,
      // Исходник: сырой текст, как вставил пользователь (до чистки и нормализации). У старых песен без raw
      // миграция подставляет текущий текст песни, а parserVersion = 0 («разобрана до появления исходников»).
      raw: typeof s.raw === 'string' && s.raw ? s.raw : body,
      rawNotation: s.rawNotation === 'en' ? 'en' : 'ru',
      parserVersion: Math.max(0, Math.round(Number(s.parserVersion) || 0)),
      source: s.source || '',
      createdAt: s.createdAt || now,
      updatedAt: s.updatedAt || now,
      played: normalizePlayed(s.played),
      parts: normalizeParts(s.parts),
      arrangements: normalizeArrangements(s.arrangements),
      mainArr: String(s.mainArr || ''),
      lineCues: normalizeLineCues(s.lineCues),
      audio: normalizeAudio(s.audio),
      // Общая библиотека команды: teamId — к какой команде относится песня ('' — личная),
      // teamOwn — это моя песня, загруженная в команду (при выходе из команды остаётся личной).
      teamId: String(s.teamId || ''),
      teamOwn: !!s.teamOwn
    };
  }

  // Метки строк (подсказки 2-го уровня): [{s, t, l, k, text?, bars?}] — секция (номер с 0 и название), строка текста (с 0), вид метки;
  // text — текст события (подсказки 3-го уровня, до 60 символов), bars — длительность в тактах (1..32, нет поля — без длительности).
  const CUE_KINDS = ['pause', 'stop', 'repeat', 'vocal', 'riff', 'drums', 'mod', 'slow', 'quiet', 'loud'];
  function normalizeLineCues(list) {
    if (!Array.isArray(list)) return [];
    const out = [], seen = new Set();
    for (const c of list) {
      if (!c || typeof c !== 'object') continue;
      const s = Number(c.s), l = Number(c.l), k = String(c.k || '');
      if (!Number.isInteger(s) || s < 0 || !Number.isInteger(l) || l < 0 || CUE_KINDS.indexOf(k) < 0) continue;
      const key = s + ':' + l;
      if (seen.has(key)) continue;
      seen.add(key);
      const item = { s: s, t: String(c.t || '').trim().slice(0, 60), l: l, k: k };
      const text = String(c.text == null ? '' : c.text).replace(/\s+/g, ' ').trim().slice(0, 60);
      const bars = Math.min(32, Math.max(0, Math.round(Number(c.bars) || 0)));
      if (text) item.text = text;
      if (bars > 0) item.bars = bars;
      out.push(item);
      if (out.length >= 400) break;
    }
    return out;
  }

  // Аранжировки (структура): [{id, name, steps:[{s, t, rep, note}]}], mainArr — id основной.
  // s — номер секции в тексте (с 0), t — её название (для восстановления после правки текста), rep — повторов 1..6,
  // note — подсказка к шагу (уровень 1), до 120 символов.
  function normalizeArrangements(list) {
    if (!Array.isArray(list)) return [];
    const out = [];
    for (const a of list) {
      if (!a || typeof a !== 'object') continue;
      const steps = [];
      for (const st of (Array.isArray(a.steps) ? a.steps : [])) {
        if (!st) continue;
        const s = Number(st.s);
        if (!Number.isInteger(s) || s < 0) continue;
        steps.push({
          s: s, t: String(st.t || '').trim().slice(0, 60),
          rep: Math.min(6, Math.max(1, Math.round(Number(st.rep) || 1))),
          note: String(st.note || '').replace(/\s+/g, ' ').trim().slice(0, 120)
        });
        if (steps.length >= 80) break;
      }
      out.push({ id: a.id || uid(), name: (String(a.name || '').trim() || 'Аранжировка').slice(0, 40), steps: steps });
      if (out.length >= 8) break;
    }
    return out;
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function dateStr(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  // 'YYYY-MM-DD', только существующая дата (месяц 13 и 30 февраля отбрасываются); иначе пустая строка.
  function normDate(v) {
    const str = String(v || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return '';
    const p = str.split('-');
    const d = new Date(+p[0], +p[1] - 1, +p[2]);
    return (d.getFullYear() === +p[0] && d.getMonth() === +p[1] - 1 && d.getDate() === +p[2]) ? str : '';
  }

  // История: [{date:'YYYY-MM-DD', service:'…', at: timestamp}], новые сверху.
  function normalizePlayed(list) {
    if (!Array.isArray(list)) return [];
    const out = [];
    for (const it of list) {
      if (!it) continue;
      let date = '', service = '', at = 0;
      if (typeof it === 'string') date = it.slice(0, 10);
      else { date = String(it.date || '').slice(0, 10); service = String(it.service || '').trim(); at = Number(it.at) || 0; }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        if (at) date = dateStr(new Date(at)); else continue;
      }
      const p = date.split('-');
      if (!at) at = new Date(+p[0], +p[1] - 1, +p[2], 12, 0, 0).getTime();
      out.push({ date: date, service: service.slice(0, 60), at: at });
    }
    out.sort((a, b) => b.at - a.at);
    return out;
  }

  // Список служения (один и тот же вид у личных и у общих списков команды).
  function normalizeSet(x) {
    const now = Date.now();
    return {
      id: x.id || uid(),
      name: String(x.name || 'Служение').trim() || 'Служение',
      songIds: Array.isArray(x.songIds) ? x.songIds.filter(id => typeof id === 'string' && id).slice() : [],
      createdAt: x.createdAt || now,
      date: normDate(x.date),
      note: String(x.note || '').replace(/\s+/g, ' ').trim().slice(0, 300),
      updatedAt: x.updatedAt || x.createdAt || now,
      teamId: String(x.teamId || ''),
      teamOwn: !!x.teamOwn
    };
  }

  function normalizeState(raw) {
    const base = defaults();
    const st = raw && typeof raw === 'object' ? raw : {};
    const out = {
      version: 1,
      songs: Array.isArray(st.songs) ? st.songs.map(normalizeSong) : [],
      sets: Array.isArray(st.sets) ? st.sets.filter(x => x && x.id).map(normalizeSet) : [],
      settings: Object.assign(base.settings, st.settings && typeof st.settings === 'object' ? st.settings : {})
    };
    out.settings.timerOn = !!out.settings.timerOn;
    out.settings.timerStart = Number(out.settings.timerStart) || 0;
    out.settings.timerAcc = Math.max(0, Number(out.settings.timerAcc) || 0);
    if (out.settings.timerOn && !out.settings.timerStart) out.settings.timerOn = false;
    if (out.settings.structMode !== 'simple') out.settings.structMode = 'full';
    if (['universal', 'vocal', 'musician', 'drums', 'bass'].indexOf(out.settings.profile) < 0) out.settings.profile = 'universal';
    // Чистим ссылки на несуществующие песни.
    const ids = new Set(out.songs.map(s => s.id));
    out.sets.forEach(set => { set.songIds = set.songIds.filter(id => ids.has(id)); });
    return out;
  }

  function seedDemo(st) {
    if (st.songs.length || st.sets.length) return;
    const now = Date.now();
    const song = normalizeSong({
      title: 'Пример песни',
      author: 'Пюпитр',
      key: 'Em',
      body: DEMO_BODY,
      createdAt: now, updatedAt: now
    });
    st.songs.push(song);
    st.sets.push({ id: uid(), name: 'Воскресное служение', songIds: [song.id], createdAt: now });
  }

  // Примеры песен (меню ⋯ → «Библиотека» → «Добавить примеры песен»): простые учебные тексты,
  // показывают аккорды, повтор припева, каподастр с боем, заметку к песне и табы.
  const DEMO_SONGS = [
    {
      title: 'Свет утра', author: 'Пюпитр', key: 'G', tempo: 76, tags: ['Хвала'],
      note: 'Пример: аккорды, припев с повтором и заметка к песне.',
      body: [
        '[Куплет 1]',
        'G        C',
        'Тихое утро входит в дом,',
        'Em       D',
        'Свет на ладони, как роса.',
        'G         C',
        'Мы собираемся вдвоём,',
        'Em        D',
        'Чтобы услышать голос Твой.',
        '',
        'Припев (2 раза):',
        'C      G',
        'Свет утра, свет утра,',
        'D        Em',
        'Ты освещаешь каждый шаг.',
        'C      G',
        'Свет утра, свет утра,',
        'D          G',
        'С Тобой теплее нам в сердцах.'
      ].join('\n')
    },
    {
      title: 'Ты рядом', author: 'Пюпитр', key: 'D', capo: 2, strum: '↓ ↓ ↑ ↑ ↓ ↑', tempo: 68, tags: ['Поклонение'],
      note: 'Пример: каподастр на 2-м ладу, бой для гитары и аккорды в русской нотации (Hm — си минор).',
      body: [
        '[Куплет 1]',
        'D          A',
        'Ты рядом — и не страшно мне,',
        'Hm          G',
        'Ты рядом — и светло.',
        'D            A',
        'В любой тревоге и огне',
        'Hm         G',
        'Ты держишь нас тепло.',
        '',
        '[Припев]',
        'G       D',
        'Ты рядом, Ты рядом,',
        'A         Hm',
        'Не оставляешь нас.',
        'G       D',
        'Ты рядом, Ты рядом,',
        'A          D',
        'И этот час — про нас.'
      ].join('\n')
    },
    {
      title: 'Пасхальная песнь', author: 'Пюпитр', key: 'C', tempo: 92, tags: ['Пасха'],
      note: 'Пример: табы в конце песни (в «Словах» скрыты, в «Аккордах» видны).',
      body: [
        '[Куплет 1]',
        'C          F',
        'Камень отвален, утро поёт,',
        'C            G',
        'Путь открыт и дверь не заперта.',
        'Am          F',
        'Кто искал — сегодня найдёт,',
        'C          G',
        'В этом свете — наша весна.',
        '',
        '[Припев]',
        'F      C',
        'Он жив, Он жив,',
        'G        Am',
        'Смерть побеждена.',
        'F      C',
        'Он жив, Он жив,',
        'G        C',
        'Наша песнь одна.',
        '',
        '[Кода]',
        'e|--0--2--3--2--|',
        'H|--0--0--0--0--|'
      ].join('\n')
    }
  ];
  // Добавляет примеры песен, которых ещё нет в библиотеке (по названию и автору). Возвращает, сколько добавлено.
  function addDemoSongs() {
    const st = get();
    let added = 0;
    for (const d of DEMO_SONGS) {
      if (st.songs.some(x => x.title === d.title && x.author === d.author)) continue;
      const now = Date.now();
      st.songs.push(normalizeSong(Object.assign({}, d, { createdAt: now, updatedAt: now })));
      added++;
    }
    if (added) saveNow();
    return added;
  }

  let state = null;
  let saveTimer = null;

  function load() {
    try {
      const raw = global.localStorage.getItem(KEY);
      if (raw) state = normalizeState(JSON.parse(raw));
    } catch (e) {
      console.warn('Не удалось прочитать хранилище:', e);
    }
    if (!state) state = defaults();
    if (state.settings.firstRun) {
      seedDemo(state);
      state.settings.firstRun = false;
      saveNow();
    }
    return state;
  }

  function saveNow() {
    try {
      global.localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {
      console.warn('Не удалось сохранить:', e);
      if (typeof global.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
        global.dispatchEvent(new CustomEvent('pyupitr-save-error', { detail: e }));
      }
    }
  }

  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 120);
  }

  function get() { if (!state) load(); return state; }

  function getSong(id) { return get().songs.find(s => s.id === id) || null; }
  function getSet(id) { return get().sets.find(s => s.id === id) || null; }

  function addSong(data) {
    const now = Date.now();
    const song = normalizeSong(Object.assign({}, data, { createdAt: now, updatedAt: now }));
    get().songs.push(song);
    hook('song', song, false);
    saveNow();
    return song;
  }

  function updateSong(id, patch) {
    const s = getSong(id);
    if (!s) return null;
    if (locked(s)) return null;
    Object.assign(s, patch, { updatedAt: Date.now() });
    hook('song', s, false);
    saveNow();
    return s;
  }
  function setArrangements(songId, arrangements, mainId) {
    const arrs = normalizeArrangements(arrangements);
    const main = arrs.some(a => a.id === mainId) ? mainId : (arrs[0] ? arrs[0].id : '');
    return updateSong(songId, { arrangements: arrs, mainArr: main });
  }
  function setLineCues(songId, list) {
    return updateSong(songId, { lineCues: normalizeLineCues(list) });
  }
  function setAudio(songId, list) {
    return updateSong(songId, { audio: normalizeAudio(list) });
  }
  // Добавить вариант аудио (id можно не задавать — выдадим сами).
  function addAudio(songId, item) {
    const s = getSong(songId);
    if (!s || !item || !item.src) return null;
    const it = Object.assign({}, item, { id: item.id || uid() });
    const list = normalizeAudio((s.audio || []).concat([it]));
    setAudio(songId, list);
    return list.find(a => a.id === it.id) || null;
  }
  function removeAudio(songId, itemId) {
    const s = getSong(songId);
    if (!s) return;
    setAudio(songId, (s.audio || []).filter(a => a.id !== itemId));
  }
  // Переставить вариант: dir < 0 — выше, dir > 0 — ниже.
  function moveAudio(songId, itemId, dir) {
    const s = getSong(songId);
    if (!s) return;
    const list = (s.audio || []).slice();
    const i = list.findIndex(a => a.id === itemId);
    const j = i + (dir < 0 ? -1 : 1);
    if (i < 0 || j < 0 || j >= list.length) return;
    const t = list[i]; list[i] = list[j]; list[j] = t;
    setAudio(songId, list);
  }
  function renameAudio(songId, itemId, title) {
    const s = getSong(songId);
    if (!s) return;
    setAudio(songId, (s.audio || []).map(a => a.id === itemId ? Object.assign({}, a, { title: String(title || '') }) : a));
  }

  function deleteSong(id) {
    const st = get();
    const song = st.songs.find(s => s.id === id);
    if (!song) return;
    if (locked(song)) return;
    if (song.teamId) hook('song', song, true);
    st.songs = st.songs.filter(s => s.id !== id);
    st.sets.forEach(set => {
      if (!set.songIds.includes(id)) return;
      set.songIds = set.songIds.filter(x => x !== id);
      if (set.teamId && !locked(set)) { set.updatedAt = Date.now(); hook('set', set, false); }
    });
    saveNow();
  }

  function addSet(name, date) {
    const now = Date.now();
    const set = { id: uid(), name: String(name || 'Служение').trim() || 'Служение', songIds: [], createdAt: now, date: normDate(date), note: '', updatedAt: now, teamId: '', teamOwn: false };
    get().sets.push(set);
    hook('set', set, false);
    saveNow();
    return set;
  }

  function renameSet(id, name) {
    const set = getSet(id);
    if (!set || locked(set)) return;
    set.name = String(name || '').trim() || set.name;
    set.updatedAt = Date.now();
    hook('set', set, false);
    saveNow();
  }
  // Дата служения у списка: 'YYYY-MM-DD' или пустая строка (убрать дату).
  function setSetDate(id, date) {
    const set = getSet(id);
    if (!set || locked(set)) return;
    set.date = normDate(date);
    set.updatedAt = Date.now();
    hook('set', set, false);
    saveNow();
  }

  // Заметка к служению: до 300 знаков, пустая строка — убрать заметку.
  function setSetNote(id, note) {
    const set = getSet(id);
    if (!set || locked(set)) return;
    set.note = String(note || '').replace(/\s+/g, ' ').trim().slice(0, 300);
    set.updatedAt = Date.now();
    hook('set', set, false);
    saveNow();
  }

  function deleteSet(id) {
    const st = get();
    const set = st.sets.find(s => s.id === id);
    if (!set) return;
    if (locked(set)) return;
    if (set.teamId) hook('set', set, true);
    st.sets = st.sets.filter(s => s.id !== id);
    saveNow();
  }

  function setHasSong(setId, songId) {
    const set = getSet(setId);
    return !!(set && set.songIds.includes(songId));
  }

  function addToSet(setId, songId) {
    const set = getSet(setId);
    if (!set || set.songIds.includes(songId) || locked(set)) return;
    set.songIds.push(songId);
    set.updatedAt = Date.now();
    hook('set', set, false);
    saveNow();
  }

  function removeFromSet(setId, songId) {
    const set = getSet(setId);
    if (!set || locked(set)) return;
    set.songIds = set.songIds.filter(x => x !== songId);
    set.updatedAt = Date.now();
    hook('set', set, false);
    saveNow();
  }

  function moveInSet(setId, songId, delta) {
    const set = getSet(setId);
    if (!set || locked(set)) return;
    const i = set.songIds.indexOf(songId);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= set.songIds.length) return;
    const tmp = set.songIds[i]; set.songIds[i] = set.songIds[j]; set.songIds[j] = tmp;
    set.updatedAt = Date.now();
    hook('set', set, false);
    saveNow();
  }

  // ---------- история «играли на служении» ----------
  function markPlayed(songId, entry) {
    const s = getSong(songId);
    if (!s || locked(s)) return null;
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(entry && entry.date || '')) ? entry.date : dateStr(new Date());
    const service = String(entry && entry.service || '').trim().slice(0, 60);
    const p = date.split('-');
    const at = new Date(+p[0], +p[1] - 1, +p[2], 12, 0, 0).getTime();
    s.played = normalizePlayed(s.played);
    const same = s.played.find(x => x.date === date);
    if (same) { if (service) same.service = service; }
    else s.played.push({ date: date, service: service, at: at });
    s.played.sort((a, b) => b.at - a.at);
    s.updatedAt = Date.now();
    hook('song', s, false);
    saveNow();
    return s;
  }

  function unmarkPlayed(songId, date) {
    const s = getSong(songId);
    if (!s || locked(s)) return null;
    s.played = normalizePlayed(s.played).filter(x => x.date !== date);
    s.updatedAt = Date.now();
    hook('song', s, false);
    saveNow();
    return s;
  }

  function lastPlayed(song) {
    if (!song || !Array.isArray(song.played) || !song.played.length) return null;
    let best = null;
    for (const p of song.played) if (!best || (p.at || 0) > (best.at || 0)) best = p;
    return best;
  }

  // Названия служений, которые уже встречались в истории (сначала свежие).
  function playedServices() {
    const map = new Map();
    for (const s of get().songs) for (const p of (s.played || [])) {
      if (p && p.service) map.set(p.service, Math.max(map.get(p.service) || 0, p.at || 0));
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]).map(x => x[0]);
  }

  // ---------- темы (теги) ----------
  // Все темы библиотеки: [{name, key, count}], сначала частые, потом по алфавиту.
  function allTags() {
    const map = new Map();
    for (const s of get().songs) for (const t of (s.tags || [])) {
      const k = tagKey(t);
      if (!k) continue;
      const cur = map.get(k);
      if (cur) cur.count++;
      else map.set(k, { name: String(t).trim(), key: k, count: 1 });
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ru'));
  }

  function setTags(songId, tags) {
    return updateSong(songId, { tags: normalizeTags(tags) });
  }

  function exportData() {
    return JSON.stringify({
      app: 'pyupitr', version: 1, exportedAt: new Date().toISOString(),
      songs: get().songs, sets: get().sets, settings: get().settings
    }, null, 2);
  }

  // mode: 'merge' | 'replace'
  function importData(obj, mode) {
    if (!obj || !Array.isArray(obj.songs)) throw new Error('Это не файл библиотеки Пюпитра');
    const st = get();
    if (mode === 'replace') {
      const next = normalizeState({ songs: obj.songs, sets: obj.sets || [], settings: st.settings });
      state = next;
    } else {
      const existing = new Set(st.songs.map(s => s.id));
      const byTitle = new Map(st.songs.map(s => [s.title.toLowerCase() + '|' + s.author.toLowerCase(), s]));
      for (const raw of obj.songs) {
        const s = normalizeSong(raw);
        const key = s.title.toLowerCase() + '|' + s.author.toLowerCase();
        if (existing.has(s.id) || byTitle.has(key)) continue;
        st.songs.push(s); existing.add(s.id); byTitle.set(key, s);
      }
      for (const rawSet of (obj.sets || [])) {
        if (!rawSet || !rawSet.songIds) continue;
        let target = st.sets.find(x => x.name === rawSet.name);
        if (!target) { target = { id: uid(), name: rawSet.name || 'Служение', songIds: [], createdAt: Date.now(), updatedAt: Date.now(), date: '', note: '', teamId: '', teamOwn: false }; st.sets.push(target); }
        for (const id of rawSet.songIds) if (getSong(id) && !target.songIds.includes(id)) target.songIds.push(id);
      }
    }
    saveNow();
    return state;
  }

  // Таймер служения: идёт по часам устройства, поэтому переживает перезагрузку и уход с экрана.
  function timerElapsed() {
    const st = get().settings;
    const acc = Math.max(0, Number(st.timerAcc) || 0);
    const run = st.timerOn && st.timerStart ? Math.max(0, Date.now() - st.timerStart) : 0;
    return acc + run;
  }
  function timerToggle() {
    const st = get().settings;
    if (st.timerOn) { st.timerAcc = timerElapsed(); st.timerStart = 0; st.timerOn = false; }
    else { st.timerStart = Date.now(); st.timerOn = true; }
    saveNow();
    return st.timerOn;
  }
  function timerReset() {
    const st = get().settings;
    st.timerOn = false; st.timerStart = 0; st.timerAcc = 0;
    saveNow();
  }
  function resetAll() {
    const keepSettings = get().settings;
    state = defaults();
    state.settings = keepSettings;
    state.settings.firstRun = false;
    saveNow();
  }

  global.Store = {
    load, get, save, saveNow, uid, getSong, getSet,
    addSong, updateSong, deleteSong,
    normalizeArrangements, setArrangements, CUE_KINDS, normalizeLineCues, setLineCues,
    normalizeAudio, setAudio, addAudio, removeAudio, moveAudio, renameAudio,
    normalizeParts, addPart, updatePart, removePart, PART_TYPES,
    addSet, renameSet, setSetDate, setSetNote, deleteSet, setHasSong, addToSet, removeFromSet, moveInSet,
    markPlayed, unmarkPlayed, lastPlayed, playedServices, dateStr,
    tagKey, normalizeTags, allTags, setTags,
    exportData, importData, resetAll, normalizeSong, normalizeSet, DEMO_BODY, DEMO_SONGS, addDemoSongs, timerElapsed, timerToggle, timerReset
  };
})(typeof window !== 'undefined' ? window : globalThis);
