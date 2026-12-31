/* Пюпитр — звук для песни: пэд тоники, метроном и шторка «Звук» (Web Audio, без файлов).
   Наружу — window.PadEngine: функции и состояние (PAD, MET) для экрана песни, плеера и настроек.
   Плеер минусовок — в js/audio-engine.js (window.AudioEngine).
   Зависимости из app.js (UI-хелперы, Store, Chords, контекст отрисовки) подставляются через bind(). */
(function (global) {
  'use strict';
  // ============================================================ зависимости (bind из app.js)
  let $, Chords, S, Store, closeDialog, h, makeCtx, openDialog, renderLayer, toast, ui;
  function bind(d) {
    $ = d.$; Chords = d.Chords; S = d.S; Store = d.Store;
    closeDialog = d.closeDialog; h = d.h; makeCtx = d.makeCtx; openDialog = d.openDialog;
    renderLayer = d.renderLayer; toast = d.toast; ui = d.ui;
  }
  let soundDialogRefresh = null; // перерисовка открытой шторки «Звук» (после блокировки экрана или смены состояния)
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
  function metBpmOf(song) { const t = Math.round(Number(song && song.tempo) || 0); return t >= 40 && t <= 240 ? t : 90; }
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
      h('button', { type: 'button', class: 'pill val' }, fmt ? fmt(value) : String(value)),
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

  // ============================================================ наружу
  // Закрылось окно приложения — открытая шторка «Звук» больше не перерисовывается.
  function onDialogClosed() { soundDialogRefresh = null; }
  const api = {
    bind: bind, onDialogClosed: onDialogClosed,
    PAD: PAD, MET: MET,
    padVolume: padVolume, stopPad: stopPad, applyPadVolume: applyPadVolume, retunePad: retunePad,
    metVolume: metVolume, syncSoundPill: syncSoundPill, startMet: startMet, stopMet: stopMet, openSoundDialog: openSoundDialog
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (global) global.PadEngine = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
