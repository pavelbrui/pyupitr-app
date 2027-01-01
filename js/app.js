/* Пюпитр — каркас приложения: состояние интерфейса (ui), роутинг слоёв (renderLayer/closeLayer), режим сцены,
   пробуждение экрана, клавиатура, регистрация service worker и запуск (boot). Вся функциональность — в модулях js/*.js:
   ui-kit, audio-engine, pad-engine, chord-shapes, export-pp, structure-ui, voice-ui, song-screen, song-menu,
   settings-ui, sets-home, sets-share, cloud-ui, home-menu, editor. */
(function () {
  'use strict';
  const Chords = window.Chords, Parser = window.Parser, Store = window.Store, Cloud = window.Cloud;
  const APP_VERSION = window.APP_VERSION;

  // Базовый набор интерфейса — из js/ui-kit.js (window.UI): DOM-хелперы, даты, диалоги, тосты.
  const UI = window.UI;
  const { $, h, icon, iconCls, clear, toast, download, plural, safeName, pad2, todayStr,
    fmtShort, fmtLong, fmtRel, fmtDateWd, openDialog, closeDialog, confirmDialog, promptText } = UI;
  // Плеер минусовок — из js/audio-engine.js (window.AudioEngine).
  const AudioEngine = window.AudioEngine;
  const { AP, stopAudio, audioMenuSub, openAudioManage, buildAudioBar } = AudioEngine;
  // Пэд тоники, метроном и шторка «Звук» — из js/pad-engine.js (window.PadEngine).
  const PadEngine = window.PadEngine;
  const { PAD, MET, padVolume, stopPad, applyPadVolume, retunePad, metVolume, syncSoundPill, startMet, stopMet,
    openSoundDialog } = PadEngine;
  // Аппликатуры аккордов — из js/chord-shapes.js (window.ChordShapes): окно «Аппликатуры аккордов».
  const ChordShapes = window.ChordShapes;
  const { openChordShapes } = ChordShapes;
  // Экспорт, печать и слайды ProPresenter — из js/export-pp.js (window.ExportPP).
  const ExportPP = window.ExportPP;
  const { saveSongText, saveChordPro, printSet, printSong, openPPExportDialog } = ExportPP;
  // Структура, аранжировки и обзор структуры — из js/structure-ui.js (window.StructureUI).
  const StructureUI = window.StructureUI;
  const { songSections, secTitle, songArrangements, mainArrangement, resolveStep, buildArrangementNodes,
    cueType, cueEventLabel, cueMark, lineCueMap, cueEntriesForSection, openStructure, renderStructureScreen,
    openRoadmap, renderRoadmapScreen, roadmapSteps, songHintsText } = StructureUI;
  // Диктовка и голосовой поиск — из js/voice-ui.js (window.VoiceUI).
  const VoiceUI = window.VoiceUI;
  const { speechCtor, stopDictation, dictationNodes, toggleVoiceSearch, voiceStop } = VoiceUI;
  // Настройки и профили чтения — из js/settings-ui.js (window.SettingsUI).
  const SettingsUI = window.SettingsUI;
  const { openSettings } = SettingsUI;
  // Экран песни, тональность и автопрокрутка — из js/song-screen.js (window.SongScreen).
  const SongScreen = window.SongScreen;
  const { makeCtx, buildSectionNode, buildAllSections, openSong, currentLayerSong, setContextSet,
    renderSongScreen, goPage, paginate, addSwipe, stopAutoscroll, clearAutoNext } = SongScreen;
  // Меню песни, партии инструментов и заметка к песне — из js/song-menu.js (window.SongMenu).
  const SongMenu = window.SongMenu;
  const { partFontSize, partEmptyHint, buildPartNodes, buildPartsBar, buildSongNote, openSongMenu } = SongMenu;
  // Главный экран, поиск и сортировка — из js/sets-home.js (window.SetsHome).
  const SetsHome = window.SetsHome;
  const { songSearchText, matchesQuery, renderHome, updateList } = SetsHome;
  // «Поделиться списком», «Играли на служении», история и темы — из js/sets-share.js (window.SetsShare).
  const SetsShare = window.SetsShare;
  const { shareSet, checkShareHash, openPlayedDialog, openHistoryDialog, buildTagPicker, openTagsDialog } = SetsShare;
  // Аккаунт и команда — из js/cloud-ui.js (window.CloudUI).
  const CloudUI = window.CloudUI;
  const {
    cloudChip, cloudTeamName, checkInviteHash, onCloudChange, menuRow, menuGroup, accountMenuSub, openAccount,
    setReadOnly, songReadOnly, teamLockedToast
  } = CloudUI;
  // Меню «⋯» главного экрана: что нового, справка, экспорт/импорт библиотеки, установка — из js/home-menu.js (window.HomeMenu).
  const HomeMenu = window.HomeMenu;
  const { whatsNewSeen, openHomeMenu } = HomeMenu;
  // Редактор и добавление песни — из js/editor.js (window.Editor).
  const Editor = window.Editor;
  const { openAdd, openEdit, renderEditorScreen, addDemoSongsFromMenu, importSongFileFromMenu } = Editor;

  // ============================================================ состояние интерфейса
  const ui = {
    tab: 'songs', setId: null, picking: false, query: '', tagFilter: null,
    layer: null,           // {type:'song', songId} | {type:'add', ...} | {type:'edit', songId, ...}
    page: 0, pages: 1, mode: null, partId: null,
    setContext: null,      // id списка, из которого открыта песня
    stage: { open: false, page: 0, pages: 1, barHidden: false, songId: null },
    auto: { on: false, raf: 0, last: 0 },
    autoNext: { timer: 0 },
    installPrompt: null,
    dict: null,             // идущая диктовка: { rec, owner, btn, hint }
    voice: null,            // результат голосового поиска: { q, ids, fuzzy }
    voiceRec: null,         // идущее распознавание голоса в поиске: { rec, input, btn, hint, timer, applied }
    cloudChip: null         // кнопка-чип облака в шапке (перерисовывается отдельно от всего главного экрана)
  };

  const S = () => Store.get().settings;
  function applyTheme() {
    const th = S().theme === 'day' ? 'day' : 'night';
    document.documentElement.dataset.theme = th;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = th === 'day' ? '#f5f0e5' : '#0f0e0c';
  }


  // ============================================================ диалоги: что сбросить при закрытии окна
  // Сами окна — в js/ui-kit.js (UI.openDialog / UI.closeDialog / UI.confirmDialog / UI.promptText).
  UI.onDialogClose(() => {
    PadEngine.onDialogClosed();
    CloudUI.onDialogClosed();
    SetsShare.onDialogClosed();
  });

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

  // ============================================================ режим сцены
  function openStage() {
    const song = currentLayerSong();
    if (!song) return;
    clearAutoNext();
    const st = S();
    let stage = $('#stage');
    if (stage) stage.remove();
    stage = h('div', { id: 'stage', role: 'dialog', 'aria-label': 'Режим сцены' });
    document.body.append(stage);
    ui.stage.open = true; ui.stage.page = 0; ui.stage.barHidden = false;
    ui.stage.songId = song.id;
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
    const ctx = makeCtx(song);
    const st = S();
    clear(stage);
    const fs = st.stageFont || 38;
    const content = h('div', { class: 'stage-content', style: { fontSize: fs + 'px' } });
    stage.append(content);

    const set = setContextSet();
    const setIndex = set ? set.songIds.indexOf(song.id) : -1;
    const nextId = set && setIndex >= 0 && setIndex < set.songIds.length - 1 ? set.songIds[setIndex + 1] : null;
    const nextSong = nextId ? Store.getSong(nextId) : null;

    const nodes = buildArrangementNodes(song, ctx, false);
    if (nextSong) {
      nodes.push(h('div', { class: 'next-card', style: { marginTop: '1.4em' } },
        h('button', { class: 'btn', onclick: () => goStageSong(nextId) }, 'Следующая: ' + nextSong.title, icon('chevR'))));
    } else if (set) {
      nodes.push(h('div', { class: 'next-card', style: { marginTop: '1.4em' } },
        h('button', { class: 'btn', onclick: () => closeStage() }, 'Конец списка · Закрыть сцену')));
    }

    ui.stage.pages = paginate(content, nodes, 1);
    if (ui.stage.page >= ui.stage.pages) ui.stage.page = ui.stage.pages - 1;
    if (ui.stage.page < 0) ui.stage.page = 0;
    content.querySelectorAll('.page').forEach((p, i) => { p.hidden = i !== ui.stage.page; });

    const bar = h('div', { class: 'stage-bar' + (ui.stage.barHidden ? ' hidden' : '') },
      h('button', { class: 'iconbtn', 'aria-label': 'Закрыть сцену', onclick: () => closeStage() }, icon('x')),
      h('div', { class: 'title' }, song.title),
      h('button', { class: 'iconbtn sm', 'aria-label': 'Меньше шрифт', onclick: () => { st.stageFont = Math.max(22, (st.stageFont || 38) - 2); Store.saveNow(); renderStage(); } }, 'A−'),
      h('button', { class: 'iconbtn sm', 'aria-label': 'Больше шрифт', onclick: () => { st.stageFont = Math.min(96, (st.stageFont || 38) + 2); Store.saveNow(); renderStage(); } }, 'A+')
    );
    const foot = h('div', { class: 'stage-foot' + (ui.stage.barHidden ? ' hidden' : '') },
      h('span', { class: 'counter' }, (ui.stage.page + 1) + ' / ' + ui.stage.pages)
    );
    const zl = h('div', { class: 'zone left', 'aria-hidden': 'true' });
    const zr = h('div', { class: 'zone right', 'aria-hidden': 'true' });
    const zc = h('div', { class: 'zone', style: { left: '32%', width: '36%' }, 'aria-hidden': 'true' });
    zl.addEventListener('click', () => stagePage(-1));
    zr.addEventListener('click', () => stagePage(1));
    zc.addEventListener('click', () => { ui.stage.barHidden = !ui.stage.barHidden; renderStage(); });

    stage.append(bar, foot, zl, zr, zc);
    addSwipe(stage, () => stagePage(1), () => stagePage(-1));
  }

  function stagePage(delta) {
    const next = ui.stage.page + delta;
    if (next < 0) return;
    if (next >= ui.stage.pages) {
      const set = setContextSet();
      const song = Store.getSong(ui.stage.songId);
      const idx = set && song ? set.songIds.indexOf(song.id) : -1;
      if (set && idx >= 0 && idx < set.songIds.length - 1) { goStageSong(set.songIds[idx + 1]); }
      return;
    }
    ui.stage.page = next;
    renderStage();
  }

  function goStageSong(id) {
    const next = Store.getSong(id);
    if (!next) return;
    ui.stage.songId = id; ui.stage.page = 0;
    // синхронизируем и экран под сценой
    ui.layer = { type: 'song', songId: id };
    ui.page = 0;
    renderLayer();
    renderStage();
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
    if (ui.stage.open) {
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') { e.preventDefault(); stagePage(1); }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); stagePage(-1); }
      return;
    }
    if (!$('#overlay').hidden) return;
    if (ui.layer && ui.layer.type === 'song' && !/input|textarea|select/i.test((e.target.tagName || ''))) {
      if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); goPage(1); }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); goPage(-1); }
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

  function boot() {
    Store.load();
    applyTheme();
    const app = $('#app');
    app.append(h('div', { id: 'home', class: 'screen' }));
    app.append(h('div', { id: 'layer' }));
    renderHome();
    renderLayer();
    checkShareHash();
    window.addEventListener('hashchange', () => { checkShareHash(); checkInviteHash(); });
    if (Cloud) {
      Cloud.subscribe(onCloudChange);
      Cloud.onLocked(teamLockedToast);
      Cloud.start().then(() => checkInviteHash()).catch(() => {});
    }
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

  // Диктовка и голосовой поиск получают зависимости приложения явно (js/voice-ui.js).
  VoiceUI.bind({ h: h, icon: icon, toast: toast, ui: ui, Store: Store, matchesQuery: matchesQuery,
    songSearchText: songSearchText, updateList: updateList, openSong: openSong });
  // Редактор и добавление песни получают зависимости приложения явно (js/editor.js).
  Editor.bind({ $: $, h: h, icon: icon, toast: toast, plural: plural, closeLayer: closeLayer, renderLayer: renderLayer,
    renderHome: renderHome, openSong: openSong, buildTagPicker: buildTagPicker, Chords: Chords, Parser: Parser, Store: Store,
    S: S, ui: ui, AIPrompt: AIPrompt, AIValidate: AIValidate, makeCtx: makeCtx, buildAllSections: buildAllSections,
    dictationNodes: dictationNodes, stopAutoscroll: stopAutoscroll, songReadOnly: songReadOnly, teamLockedToast: teamLockedToast });
  // Облако и меню главного экрана получают зависимости приложения явно (js/cloud-ui.js).
  CloudUI.bind({ $: $, h: h, icon: icon, iconCls: iconCls, clear: clear, toast: toast, download: download, pad2: pad2, fmtLong: fmtLong,
    openDialog: openDialog, closeDialog: closeDialog, confirmDialog: confirmDialog, APP_VERSION: APP_VERSION, Cloud: Cloud,
    S: S, Store: Store, ui: ui, renderHome: renderHome, renderLayer: renderLayer, closeLayer: closeLayer,
    currentLayerSong: currentLayerSong, openSettings: openSettings, addDemoSongsFromMenu: addDemoSongsFromMenu,
    importSongFileFromMenu: importSongFileFromMenu });
  // Меню «⋯» главного экрана получает зависимости приложения явно (js/home-menu.js).
  HomeMenu.bind({ $: $, h: h, icon: icon, clear: clear, toast: toast, download: download, openDialog: openDialog, closeDialog: closeDialog,
    APP_VERSION: APP_VERSION, S: S, Store: Store, ui: ui, renderHome: renderHome, openSettings: openSettings,
    menuRow: menuRow, menuGroup: menuGroup, accountMenuSub: accountMenuSub, openAccount: openAccount,
    addDemoSongsFromMenu: addDemoSongsFromMenu, importSongFileFromMenu: importSongFileFromMenu,
    plural: plural, todayStr: todayStr, fmtLong: fmtLong });
  // Главный экран получает зависимости приложения явно (js/sets-home.js).
  SetsHome.bind({ $: $, h: h, icon: icon, clear: clear, toast: toast, plural: plural, todayStr: todayStr, fmtShort: fmtShort,
    fmtLong: fmtLong, fmtRel: fmtRel, fmtDateWd: fmtDateWd, pad2: pad2, openDialog: openDialog, closeDialog: closeDialog,
    Chords: Chords, Parser: Parser, Store: Store, FuzzySearch: FuzzySearch, SetShare: SetShare,
    S: S, ui: ui, renderLayer: renderLayer, openSong: openSong, openAdd: openAdd, openHomeMenu: openHomeMenu,
    cloudChip: cloudChip, cloudTeamName: cloudTeamName, setReadOnly: setReadOnly, whatsNewSeen: whatsNewSeen,
    openPPExportDialog: openPPExportDialog, printSet: printSet, speechCtor: speechCtor,
    toggleVoiceSearch: toggleVoiceSearch, voiceStop: voiceStop, shareSet: shareSet,
    menuRow: menuRow, menuGroup: menuGroup });
  // «Поделиться списком», история и темы получают зависимости приложения явно (js/sets-share.js).
  SetsShare.bind({ $: $, h: h, icon: icon, clear: clear, toast: toast, plural: plural, todayStr: todayStr, fmtLong: fmtLong,
    openDialog: openDialog, closeDialog: closeDialog, Store: Store, SetShare: SetShare, S: S, ui: ui,
    renderLayer: renderLayer, renderHome: renderHome });
  // Настройки и профили чтения получают зависимости приложения явно (js/settings-ui.js).
  SettingsUI.bind({ $: $, h: h, icon: icon, toast: toast, openDialog: openDialog, closeDialog: closeDialog, Store: Store, S: S,
    applyTheme: applyTheme, padVolume: padVolume, applyPadVolume: applyPadVolume, metVolume: metVolume });
  // Экран песни получает зависимости приложения явно (js/song-screen.js).
  SongScreen.bind({ $: $, h: h, icon: icon, clear: clear, toast: toast, fmtRel: fmtRel, openDialog: openDialog, closeDialog: closeDialog,
    Chords: Chords, Parser: Parser, Store: Store, S: S, ui: ui, renderLayer: renderLayer, closeLayer: closeLayer, openStage: openStage, Wake: Wake,
    MET: MET, PAD: PAD, buildAudioBar: buildAudioBar, retunePad: retunePad, syncSoundPill: syncSoundPill, startMet: startMet, stopMet: stopMet,
    openSoundDialog: openSoundDialog, buildArrangementNodes: buildArrangementNodes, cueMark: cueMark, lineCueMap: lineCueMap,
    cloudTeamName: cloudTeamName, songReadOnly: songReadOnly,
    partFontSize: partFontSize, partEmptyHint: partEmptyHint, buildPartNodes: buildPartNodes, buildPartsBar: buildPartsBar,
    buildSongNote: buildSongNote, openSongMenu: openSongMenu });
  // Меню песни и партии инструментов получают зависимости приложения явно (js/song-menu.js).
  SongMenu.bind({ $: $, h: h, icon: icon, clear: clear, toast: toast, plural: plural, todayStr: todayStr, fmtRel: fmtRel,
    openDialog: openDialog, closeDialog: closeDialog, confirmDialog: confirmDialog, promptText: promptText,
    Chords: Chords, Parser: Parser, Store: Store, S: S, ui: ui, renderLayer: renderLayer, renderHome: renderHome,
    menuRow: menuRow, menuGroup: menuGroup, AP: AP, stopAudio: stopAudio, audioMenuSub: audioMenuSub, openAudioManage: openAudioManage,
    openChordShapes: openChordShapes, saveSongText: saveSongText, saveChordPro: saveChordPro, printSong: printSong,
    openPPExportDialog: openPPExportDialog, mainArrangement: mainArrangement, openRoadmap: openRoadmap, openStructure: openStructure,
    songReadOnly: songReadOnly, setReadOnly: setReadOnly, teamLockedToast: teamLockedToast, openEdit: openEdit,
    openPlayedDialog: openPlayedDialog, openHistoryDialog: openHistoryDialog, openTagsDialog: openTagsDialog,
    makeCtx: makeCtx, buildSectionNode: buildSectionNode, setContextSet: setContextSet, stopAutoscroll: stopAutoscroll });
  // Структура, аранжировки и обзор структуры получают зависимости приложения явно (js/structure-ui.js).
  StructureUI.bind({ $: $, h: h, icon: icon, toast: toast, plural: plural, download: download, safeName: safeName, clear: clear,
    openDialog: openDialog, closeDialog: closeDialog, confirmDialog: confirmDialog, promptText: promptText,
    Parser: Parser, Chords: Chords, Store: Store, S: S, ui: ui, renderLayer: renderLayer, openSong: openSong,
    buildSectionNode: buildSectionNode, stopAutoscroll: stopAutoscroll });
  // Экспорт, печать и слайды получают зависимости приложения явно (js/export-pp.js).
  ExportPP.bind({ $: $, h: h, icon: icon, toast: toast, download: download, plural: plural, safeName: safeName,
    openDialog: openDialog, closeDialog: closeDialog, fmtDateWd: fmtDateWd, clear: clear,
    Chords: Chords, Parser: Parser, Store: Store, makeCtx: makeCtx, songHintsText: songHintsText,
    mainArrangement: mainArrangement, roadmapSteps: roadmapSteps, buildAllSections: buildAllSections,
    songSections: songSections, secTitle: secTitle, cueEntriesForSection: cueEntriesForSection, cueType: cueType,
    cueEventLabel: cueEventLabel, resolveStep: resolveStep, songArrangements: songArrangements });
  // Аппликатуры аккордов получают зависимости приложения явно (js/chord-shapes.js).
  ChordShapes.bind({ Chords: Chords, S: S, Store: Store, h: h, openDialog: openDialog, closeDialog: closeDialog, makeCtx: makeCtx });
  // Плеер получает зависимости приложения явно (js/audio-engine.js); пэд и метроном — из js/pad-engine.js.
  AudioEngine.bind({ $: $, Chords: Chords, S: S, Store: Store, closeDialog: closeDialog, confirmDialog: confirmDialog,
    h: h, icon: icon, makeCtx: makeCtx, menuGroup: menuGroup, menuRow: menuRow, openDialog: openDialog, plural: plural,
    promptText: promptText, renderLayer: renderLayer, toast: toast, ui: ui,
    PAD: PAD, MET: MET, padVolume: padVolume, stopPad: stopPad, applyPadVolume: applyPadVolume, retunePad: retunePad,
    metVolume: metVolume, syncSoundPill: syncSoundPill, startMet: startMet, stopMet: stopMet, openSoundDialog: openSoundDialog });
  // Пэд, метроном и шторка «Звук» получают зависимости приложения явно (js/pad-engine.js).
  PadEngine.bind({ $: $, Chords: Chords, S: S, Store: Store, closeDialog: closeDialog, h: h, makeCtx: makeCtx,
    openDialog: openDialog, renderLayer: renderLayer, toast: toast, ui: ui });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
