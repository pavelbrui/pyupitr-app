/* Пюпитр — плеер минусовок песни (Web Audio + IndexedDB, без серверов).
   Наружу — window.AudioEngine: функции и состояние (AP) для экрана песни, меню и шторки «Звук».
   Пэд тоники, метроном и сама шторка «Звук» — в js/pad-engine.js (window.PadEngine).
   Зависимости из app.js (UI-хелперы, Store, Chords, контекст отрисовки) подставляются через bind(). */
(function (global) {
  'use strict';
  // ============================================================ зависимости (bind из app.js)
  let $, Chords, S, Store, closeDialog, confirmDialog, h, icon, makeCtx, menuGroup, menuRow, openDialog, plural, promptText, renderLayer, toast, ui;
  let PAD, MET, padVolume, stopPad, applyPadVolume, retunePad, metVolume, syncSoundPill, startMet, stopMet, openSoundDialog;
  function bind(d) {
    $ = d.$; Chords = d.Chords; S = d.S; Store = d.Store;
    closeDialog = d.closeDialog; confirmDialog = d.confirmDialog; h = d.h; icon = d.icon; makeCtx = d.makeCtx;
    menuGroup = d.menuGroup; menuRow = d.menuRow; openDialog = d.openDialog; plural = d.plural;
    promptText = d.promptText; renderLayer = d.renderLayer; toast = d.toast; ui = d.ui;
    PAD = d.PAD; MET = d.MET; padVolume = d.padVolume; stopPad = d.stopPad; applyPadVolume = d.applyPadVolume;
    retunePad = d.retunePad; metVolume = d.metVolume; syncSoundPill = d.syncSoundPill; startMet = d.startMet;
    stopMet = d.stopMet; openSoundDialog = d.openSoundDialog;
  }
  // ============================================================ аудио песни (плеер)
  // song.audio = [{id, title, kind:'file'|'url', src, duration?}]; файлы — в IndexedDB (AudioLib), ссылки — как есть.
  let soundDialogRefresh = null; // перерисовка открытой шторки «Звук» (после блокировки экрана или смены состояния)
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

  // ============================================================ наружу
  const api = {
    bind: bind,
    AP: AP,
    stopAudio: stopAudio, audioMenuSub: audioMenuSub, openAudioManage: openAudioManage, buildAudioBar: buildAudioBar
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (global) global.AudioEngine = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
