/* Пюпитр — структура песни, аранжировки и обзор структуры (roadmap): секции, шаги, подсказки и метки строк,
   печатные листы, печать и .txt структуры.
   Наружу — window.StructureUI (songSections, mainArrangement, roadmapSteps, openStructure, openRoadmap, …).
   Зависимости из app.js (хелперы UI, Parser, Chords, Store, S, ui, рендер слоя) подставляются через bind(). */
(function (global) {
  'use strict';

  // ============================================================ зависимости (bind из app.js)
  let $, h, icon, toast, plural, download, safeName, clear;
  let openDialog, closeDialog, confirmDialog, promptText;
  let Parser, Chords, Store, S, ui, renderLayer, openSong, buildSectionNode, stopAutoscroll;
  function bind(d) {
    $ = d.$; h = d.h; icon = d.icon; toast = d.toast; plural = d.plural; download = d.download; safeName = d.safeName; clear = d.clear;
    openDialog = d.openDialog; closeDialog = d.closeDialog; confirmDialog = d.confirmDialog; promptText = d.promptText;
    Parser = d.Parser; Chords = d.Chords; Store = d.Store; S = d.S; ui = d.ui; renderLayer = d.renderLayer; openSong = d.openSong;
    buildSectionNode = d.buildSectionNode; stopAutoscroll = d.stopAutoscroll;
  }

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
  function mainArrangement(song) {
    const list = songArrangements(song);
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

  // ============================================================ наружу
  const api = {
    bind: bind,
    songSections: songSections, secTitle: secTitle, autoArrangement: autoArrangement, songArrangements: songArrangements,
    mainArrangement: mainArrangement, resolveStep: resolveStep, buildArrangementNodes: buildArrangementNodes,
    cueType: cueType, cueEventLabel: cueEventLabel, cueBadge: cueBadge, cueMark: cueMark, resolveCueSection: resolveCueSection,
    lineCueMap: lineCueMap, cueEntriesForSection: cueEntriesForSection, openStructure: openStructure, renderStructureScreen: renderStructureScreen,
    sectionTone: sectionTone, roadmapSteps: roadmapSteps, songHintsText: songHintsText, openRoadmap: openRoadmap,
    renderRoadmapScreen: renderRoadmapScreen, structureText: structureText, saveStructureText: saveStructureText, printStructure: printStructure,
    promptNewArrangement: promptNewArrangement, openArrangementMenu: openArrangementMenu, openAddStepDialog: openAddStepDialog,
    openStepNote: openStepNote, openLineCues: openLineCues
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (global) global.StructureUI = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
