/* Пюпитр — меню песни «⋯»: быстрые действия, структура, темы и история, слайды/печать/файлы, удаление;
   партии инструментов (свой текст для каждого инструмента), заметка к песне, «сколько на экране».
   Наружу — window.SongMenu (openSongMenu, buildPartsBar, buildPartNodes, partFontSize, partEmptyHint, buildSongNote, …).
   Зависимости из app.js (хелперы UI, Store, S, ui, рендер, другие модули, функции экрана песни) подставляются через bind(). */
(function (global) {
  'use strict';

  // ============================================================ зависимости (bind из app.js)
  let $, h, icon, clear, toast, plural, todayStr, fmtRel, openDialog, closeDialog, confirmDialog, promptText;
  let Chords, Parser, Store, S, ui, renderLayer, renderHome, menuRow, menuGroup;
  let AP, stopAudio, audioMenuSub, openAudioManage, openChordShapes, saveSongText, saveChordPro, printSong, openPPExportDialog;
  let mainArrangement, openRoadmap, openStructure, songReadOnly, setReadOnly, teamLockedToast, openEdit;
  let openPlayedDialog, openHistoryDialog, openTagsDialog;
  let makeCtx, buildSectionNode, setContextSet, stopAutoscroll; // из js/song-screen.js (через app.js)
  function bind(d) {
    $ = d.$; h = d.h; icon = d.icon; clear = d.clear; toast = d.toast; plural = d.plural; todayStr = d.todayStr; fmtRel = d.fmtRel;
    openDialog = d.openDialog; closeDialog = d.closeDialog; confirmDialog = d.confirmDialog; promptText = d.promptText;
    Chords = d.Chords; Parser = d.Parser; Store = d.Store; S = d.S; ui = d.ui; renderLayer = d.renderLayer; renderHome = d.renderHome;
    menuRow = d.menuRow; menuGroup = d.menuGroup;
    AP = d.AP; stopAudio = d.stopAudio; audioMenuSub = d.audioMenuSub; openAudioManage = d.openAudioManage;
    openChordShapes = d.openChordShapes; saveSongText = d.saveSongText; saveChordPro = d.saveChordPro; printSong = d.printSong;
    openPPExportDialog = d.openPPExportDialog; mainArrangement = d.mainArrangement; openRoadmap = d.openRoadmap; openStructure = d.openStructure;
    songReadOnly = d.songReadOnly; setReadOnly = d.setReadOnly; teamLockedToast = d.teamLockedToast; openEdit = d.openEdit;
    openPlayedDialog = d.openPlayedDialog; openHistoryDialog = d.openHistoryDialog; openTagsDialog = d.openTagsDialog;
    makeCtx = d.makeCtx; buildSectionNode = d.buildSectionNode; setContextSet = d.setContextSet; stopAutoscroll = d.stopAutoscroll;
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
  // Заметка к песне: плашка под панелью инструментов и окно редактирования (меню песни → «Заметка к песне»).
  function buildSongNote(song) {
    const text = String(song && song.note || '').trim();
    if (!text) return null;
    return h('button', { type: 'button', class: 'song-note', 'aria-label': 'Заметка к песне — изменить', onclick: () => openSongNote(song) },
      icon('info'), h('span', null, text));
  }
  function openSongNote(song) {
    const cur = String(song.note || '').trim();
    const input = h('textarea', { class: 'note-input', rows: 3, maxlength: 300, placeholder: 'Например: вступление 2 такта, 2-й куплет тише' });
    input.value = cur;
    const saveNote = (v) => {
      const text = String(v || '').replace(/\s+/g, ' ').trim().slice(0, 300);
      Store.updateSong(song.id, { note: text });
      closeDialog();
      renderLayer();
      toast(text ? 'Заметка сохранена' : 'Заметка убрана');
    };
    openDialog('Заметка к песне', [
      h('label', { class: 'field' }, h('span', null, 'Заметка для «' + song.title + '»'), input),
      h('p', { class: 'note', style: { margin: '10px 0 0' } }, 'Показывается плашкой под панелью песни в «Словах» и «Аккордах». Нажмите на плашку, чтобы изменить. Пустая строка — убрать заметку.'),
      h('div', { class: 'dialog-row' },
        cur ? h('button', { class: 'btn danger', onclick: () => saveNote('') }, 'Убрать') : null,
        h('button', { class: 'btn primary', onclick: () => saveNote(input.value) }, 'Сохранить')
      )
    ]);
    setTimeout(() => input.focus(), 50);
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
  function openSongMenu(song) {
    const st = Store.get();
    let set = setContextSet() || (st.sets.length ? st.sets[0] : null);
    const inSet = set && set.songIds.includes(song.id);
    const mainArr = mainArrangement(song);
    const lastPlay = Store.lastPlayed(song);
    const tags = song.tags || [];
    const ro = songReadOnly(song);

    const quick = [
      ro ? null : menuRow('edit', 'Редактировать песню', 'Текст, аккорды, тональность', () => openEdit(song.id))
    ];
    if (set) {
      const setRo = setReadOnly(set);
      quick.push(menuRow(inSet ? 'list' : 'plus', (inSet ? 'Убрать из списка «' : 'В список «') + set.name + '»', '',
        () => {
          if (setRo) { teamLockedToast(); return; }
          if (inSet) Store.removeFromSet(set.id, song.id); else Store.addToSet(set.id, song.id);
          if (ui.layer && ui.layer.type === 'song') renderLayer();
          toast(inSet ? 'Убрано из списка' : 'Добавлено в список «' + set.name + '»');
        }, { chev: false, mark: inSet ? 'check' : null }));
    } else {
      quick.push(menuRow('plus', 'Создать список и добавить песню', '', () => promptNewSetForSong(song), { chev: false }));
    }

    const structure = [
      menuRow('list', 'Структура песни', 'Аранжировка «' + mainArr.name + '» · ' + mainArr.steps.length + ' ' + plural(mainArr.steps.length, 'шаг', 'шага', 'шагов'),
        () => openStructure(song.id)),
      menuRow('stage', 'Обзор структуры (roadmap)', 'Цветные шаги, подсказки и метки', () => openRoadmap(song.id, mainArr.id)),
      menuRow('info', 'Заметка к песне', song.note ? (song.note.length > 42 ? song.note.slice(0, 42) + '…' : song.note) : 'нет — добавить', () => openSongNote(song))
    ];

    const parts = [
      menuRow('list', 'Партии инструментов', partsSub(song), () => openPartsDialog(song.id))
    ];
    const audio = [
      menuRow('music', 'Аудио песни', audioMenuSub(song), () => openAudioManage(song.id))
    ];
    const history = [
      menuRow('tag', 'Темы песни', tags.length ? tags.join(', ') : 'не выбраны', () => openTagsDialog(song)),
      menuRow('calendar', lastPlay && lastPlay.date === todayStr() ? 'Играли сегодня — изменить' : 'Играли на служении…',
        lastPlay ? fmtRel(lastPlay.date) + (lastPlay.service ? ' · ' + lastPlay.service : '') : 'ещё не отмечали',
        () => openPlayedDialog(song))
    ];
    if ((song.played || []).length) history.push(menuRow('history', 'История песни (' + song.played.length + ')', 'даты и служения', () => openHistoryDialog(song)));

    const screenRows = [
      menuRow('stage', 'Куплетов на экране', String(S().perPage) === 'auto' ? 'Авто' : String(S().perPage), () => openPerPageDialog(), { chev: true }),
      menuRow('music', 'Аккорды ступенями', S().chordDeg ? 'Сейчас: ступенями (1, 4, 5…)' : 'Сейчас: буквами', () => {
        S().chordDeg = !S().chordDeg;
        Store.saveNow();
        renderLayer();
        toast(S().chordDeg ? 'Аккорды: ступенями' : 'Аккорды: буквами');
      }, { chev: false }),
      menuRow('music', 'Аппликатуры аккордов', 'Клавиши пианино для каждого аккорда', () => openChordShapes(song))
    ];
    const files = [
      menuRow('download', 'Слайды для ProPresenter', 'Презентация .pro6 с превью · запасной .txt', () => openPPExportDialog(song, null)),
      menuRow('printer', 'Печать с аккордами', '', () => printSong(song, true), { chev: false }),
      menuRow('printer', 'Печать без аккордов', '', () => printSong(song, false), { chev: false }),
      menuRow('printer', 'Печать партии', (song.parts || []).length ? (song.parts || []).map(p => p.instrument).join(', ').slice(0, 48) : 'партий пока нет', () => openPrintPartDialog(song.id)),
      menuRow('download', 'Скачать .cho (ChordPro)', 'Инлайн-аккорды для других программ', () => saveChordPro(song), { chev: false }),
      menuRow('download', 'Скачать .txt с аккордами', '', () => saveSongText(song, true), { chev: false }),
      menuRow('download', 'Скачать .txt без аккордов', '', () => saveSongText(song, false), { chev: false })
    ];

    const remove = [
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
    ];

    const groups = [
      ro ? h('div', { class: 'cloud-note song-ro' }, icon('eye'), h('span', null, 'Только просмотр — в команде у вас роль «Медиаслужба». Песню можно читать, листать, печатать и открывать на сцене.')) : null,
      quick.filter(Boolean).length ? menuGroup(null, quick.filter(Boolean)) : null,
      ro ? null : menuGroup('Структура и подсказки', structure),
      menuGroup('Экран', screenRows),
      ro ? null : menuGroup('Партии', parts),
      ro ? null : menuGroup('Аудио', audio),
      ro ? null : menuGroup('Темы и история', history),
      menuGroup('Слайды, печать и файлы', files),
      ro ? null : menuGroup(null, remove)
    ];
    openDialog(song.title, groups);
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

  // ============================================================ наружу
  const api = { bind: bind, PART_PRESETS: PART_PRESETS, PART_TYPE_LABELS: PART_TYPE_LABELS, partTypeName: partTypeName, partFirstLine: partFirstLine,
    partsSub: partsSub, partPreview: partPreview, partFontSize: partFontSize, partEmptyHint: partEmptyHint, buildPartNodes: buildPartNodes,
    buildPartsBar: buildPartsBar, setPart: setPart, printPart: printPart, openPrintPartDialog: openPrintPartDialog, buildSongNote: buildSongNote,
    openSongNote: openSongNote, openPartsDialog: openPartsDialog, openPartPresets: openPartPresets, openPartEditor: openPartEditor,
    openPerPageDialog: openPerPageDialog, openSongMenu: openSongMenu, promptNewSetForSong: promptNewSetForSong };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (global) global.SongMenu = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
