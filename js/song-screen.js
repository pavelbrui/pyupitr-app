/* Пюпитр — экран песни: отрисовка слов, аккордов, табов и подсказок; тональность и капо; автопрокрутка;
   авто-переход страниц; листание.
   Наружу — window.SongScreen (makeCtx, chordName, buildSectionNode, buildAllSections, openSong, renderSongScreen, …).
   Настройки и профили чтения — в js/settings-ui.js; меню песни и партии инструментов — в js/song-menu.js.
   Зависимости из app.js (хелперы UI, Store, S, ui, рендер слоя, другие модули) подставляются через bind(). */
(function (global) {
  'use strict';

  // ============================================================ зависимости (bind из app.js)
  let $, h, icon, clear, toast, fmtRel, openDialog, closeDialog;
  let Chords, Parser, Store, S, ui, renderLayer, closeLayer, openStage, Wake;
  let MET, PAD, buildAudioBar, retunePad, syncSoundPill, startMet, stopMet, openSoundDialog;
  let buildArrangementNodes, cueMark, lineCueMap, cloudTeamName, songReadOnly;
  let partFontSize, partEmptyHint, buildPartNodes, buildPartsBar, buildSongNote, openSongMenu; // из js/song-menu.js (через app.js)
  function bind(d) {
    $ = d.$; h = d.h; icon = d.icon; clear = d.clear; toast = d.toast; fmtRel = d.fmtRel; openDialog = d.openDialog; closeDialog = d.closeDialog;
    Chords = d.Chords; Parser = d.Parser; Store = d.Store; S = d.S; ui = d.ui; renderLayer = d.renderLayer; closeLayer = d.closeLayer;
    openStage = d.openStage; Wake = d.Wake;
    MET = d.MET; PAD = d.PAD; buildAudioBar = d.buildAudioBar; retunePad = d.retunePad; syncSoundPill = d.syncSoundPill;
    startMet = d.startMet; stopMet = d.stopMet; openSoundDialog = d.openSoundDialog;
    buildArrangementNodes = d.buildArrangementNodes; cueMark = d.cueMark; lineCueMap = d.lineCueMap;
    cloudTeamName = d.cloudTeamName; songReadOnly = d.songReadOnly;
    partFontSize = d.partFontSize; partEmptyHint = d.partEmptyHint; buildPartNodes = d.buildPartNodes; buildPartsBar = d.buildPartsBar;
    buildSongNote = d.buildSongNote; openSongMenu = d.openSongMenu;
  }


  // ============================================================ контекст аккордов
  function makeCtx(song) {
    const original = Chords.normalizeKey(song.key) || '';
    const current = Chords.normalizeKey(song.currentKey) || original;
    const capo = Number(song.capo) || 0;
    const shapes = capo ? Chords.capoKey(current, capo) : current;
    let steps = 0, flats = false;
    if (original && shapes && Chords.pitch(original) !== null && Chords.pitch(shapes) !== null) {
      steps = ((Chords.pitch(shapes) - Chords.pitch(original)) % 12 + 12) % 12;
      flats = Chords.FLAT_KEYS.has(shapes);
    }
    return { original, current, capo, shapes, steps, flats, showSections: !!S().showSections, showCues: S().showCues !== false, lineCues: lineCueMap(song) };
  }
  function chordName(token, ctx) {
    let name = token;
    if (!ctx || (!ctx.steps && !ctx.flats) || ctx.steps === 0) name = Chords.normalizeChord(token);
    else name = Chords.shift(token, ctx.steps, ctx.flats);
    // Ступени (Nashville): вместо букв — 1, 4, 5, 6m… относительно тональности показанных аккордов
    // (с каподастром — относительно тональности аппликатур). Без тональности остаются буквы.
    if (S().chordDeg) {
      const key = ctx ? (ctx.shapes || ctx.current || '') : '';
      if (key && Chords.pitch(key) !== null) return Chords.degreeChord(name, key);
    }
    return name;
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
    ui.mode = S().mode === 'chords' ? 'chords' : 'words';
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
          song.strum ? 'бой: ' + song.strum : '',
          set && setIndex >= 0 ? set.name + ' · ' + (setIndex + 1) + ' из ' + set.songIds.length : '',
          song.teamId ? 'команда «' + (cloudTeamName(song.teamId) || 'команда') + '»' + (songReadOnly(song) ? ' · только просмотр' : '') : '',
          Store.lastPlayed(song) ? 'играли ' + fmtRel(Store.lastPlayed(song).date) : ''
        ].filter(Boolean).join(' · ') || 'Пюпитр')
      ),
      h('button', { class: 'iconbtn', 'aria-label': 'Меню песни', onclick: () => openSongMenu(song) }, icon('more'))
    );

    // панель инструментов
    const tools = h('div', { class: 'song-tools' });
    tools.append(h('div', { class: 'seg' },
      h('button', { class: !activePart && mode === 'words' ? 'on' : '', onclick: () => setMode('words') }, 'Слова'),
      h('button', { class: !activePart && mode === 'chords' ? 'on' : '', onclick: () => setMode('chords') }, 'Аккорды')
    ));
    tools.append(h('button', { class: 'pill' + (ctx.current !== ctx.original && ctx.original ? ' on' : ''), onclick: () => openKeyPicker(song), 'aria-label': 'Тональность' },
      h('span', { class: 'sub' }, 'тон.'), ctx.current || ctx.original || '—'));
    tools.append(h('button', { class: 'pill' + (ctx.capo ? ' on' : ''), onclick: () => openCapoPicker(song), 'aria-label': 'Каподастр' },
      h('span', { class: 'sub' }, 'капо'), String(ctx.capo)));
    const fsStep = mode === 'words' ? 2 : 1;
    tools.append(h('div', { class: 'pill-group', role: 'group', 'aria-label': 'Размер шрифта' },
      h('button', { class: 'pill', 'aria-label': 'Уменьшить шрифт', onclick: () => changeFont(-fsStep) }, 'A−'),
      h('button', { class: 'pill', 'aria-label': 'Увеличить шрифт', onclick: () => changeFont(fsStep) }, 'A+')
    ));
    if (mode === 'words' && !activePart) {
      tools.append(h('div', { class: 'seg page-seg', role: 'group', 'aria-label': 'Куплетов на экране' },
        [[1, '1'], [2, '2'], [3, '3'], ['auto', 'Авто']].map(([v, label]) =>
          h('button', { class: String(S().perPage) === String(v) ? 'on' : '', onclick: () => { S().perPage = v; Store.saveNow(); ui.page = 0; renderLayer(); } }, label))
      ));
    } else if (!activePart) {
      tools.append(h('button', { class: 'pill' + (ui.auto.on ? ' on' : ''), onclick: () => toggleAutoscroll(song) },
        icon(ui.auto.on ? 'pause' : 'play'), ui.auto.on ? 'Стоп' : 'Авто'));
      tools.append(h('button', { class: 'pill', 'aria-label': 'Скорость автопрокрутки', onclick: () => { S().autoscroll = (S().autoscroll || 2) >= 6 ? 1 : (S().autoscroll || 2) + 1; Store.saveNow(); renderLayer(); } }, '×' + S().autoscroll));
    }
    // Один компактный блок «Звук»: пэд и метроном — в одной шторке, чтобы не загромождать экран песни.
    const soundOn = (PAD.on && PAD.songId === song.id) || (MET.on && MET.songId === song.id);
    tools.append(h('button', { class: 'pill' + (soundOn ? ' on' : ''), onclick: () => openSoundDialog(song), 'aria-label': 'Звук', 'aria-pressed': soundOn ? 'true' : 'false' },
      h('i', { class: 'met-dot' + (MET.on && MET.songId === song.id ? '' : ' off') }), 'Звук'));
    // Профиль «Барабанщик»: метроном включается одним нажатием прямо из панели песни.
    if ((S().profile || 'universal') === 'drums') {
      const metHere = MET.on && MET.songId === song.id;
      tools.append(h('button', { class: 'pill' + (metHere ? ' on' : ''), 'aria-label': 'Метроном', 'aria-pressed': metHere ? 'true' : 'false', onclick: () => {
        if (MET.on && MET.songId === song.id) stopMet(false);
        else { if (MET.on) stopMet(true); startMet(song, false); }
        syncSoundPill(song.id);
      } }, h('i', { class: 'met-dot' + (metHere ? '' : ' off') }), 'Метро'));
    }
    tools.append(h('button', { class: 'pill accent', onclick: () => openStage(), 'aria-label': 'Режим сцены' }, icon('stage'), 'Сцена'));

    // содержимое (сначала в DOM — потом измеряем для постраничной раскладки)
    const content = h('div', { class: 'song-content' + (mode === 'chords' && !activePart ? ' scroll' : '') });
    // базовый кегль — всегда шрифт слов; у текстовых партий («Вокал») — крупнее; аккорды масштабируются через --chord-fs
    const baseFs = activePart ? partFontSize(activePart) : S().wordsFont;
    content.style.fontSize = baseFs + 'px';
    content.style.setProperty('--word-fs', baseFs + 'px');
    content.style.setProperty('--chord-fs', S().chordFont + 'px');
    const audioBar = buildAudioBar(song);
    const partsBar = parts.length ? buildPartsBar(parts, activePart) : null;
    const noteBar = buildSongNote(song);
    const screen = h('div', { class: 'song-screen' }, top, tools, partsBar, content, audioBar);
    if (noteBar) screen.insertBefore(noteBar, content);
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
    if (mode === 'chords') {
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

  function nextSongCard(set, nextId) {
    const next = Store.getSong(nextId);
    if (!next) return h('div');
    return h('div', { class: 'next-card', style: { marginTop: '1.2em', paddingTop: '0.9em', borderTop: '1px solid var(--line)' } },
      h('button', { class: 'btn wide', onclick: () => openSong(next.id, { setContext: set.id }) }, 'Следующая: ' + next.title, icon('chevR'))
    );
  }

  function setMode(mode) {
    if (ui.mode === mode && !ui.partId) return;
    ui.mode = mode; ui.page = 0; ui.partId = null;
    stopAutoscroll();
    renderLayer();
  }

  function changeFont(delta) {
    const s = S();
    if (ui.mode === 'words') { s.wordsFont = Math.min(72, Math.max(18, s.wordsFont + delta)); }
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
      const kids = Array.from(node.childNodes);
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
          while (page.lastChild && page.lastChild.matches && page.lastChild.matches('.sec-title, .step-cue')) heads.unshift(page.removeChild(page.lastChild));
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

  // ============================================================ выбор тональности и капо
  function openKeyPicker(song, minorOverride) {
    const ctx = makeCtx(song);
    const original = ctx.original;
    const current = ctx.current || original || '';
    const isMin = minorOverride !== undefined ? minorOverride : Chords.isMinor(current);
    const keys = isMin ? Chords.MINOR_KEYS : Chords.MAJOR_KEYS;
    const grid = h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px' } });
    const pick = (k) => {
      Store.updateSong(song.id, { currentKey: k });
      const s2 = Store.getSong(song.id); if (s2) retunePad(s2);
      closeDialog(); renderLayer();
    };
    for (const k of keys) {
      grid.append(h('button', { class: 'pill' + (Chords.normalizeKey(current) === k ? ' on' : ''), style: { justifyContent: 'center', height: '46px' }, onclick: () => pick(k) }, k));
    }
    openDialog('Тональность', [
      h('p', { style: { color: 'var(--muted)', fontSize: '13.5px', margin: '0 0 12px' } },
        'Оригинал: ' + (original || 'не определён') + '. Сейчас: ' + (current || '—') + (ctx.capo ? ' · капо ' + ctx.capo + ' → играть в ' + ctx.shapes : '') + '.'),
      h('div', { class: 'seg', style: { marginBottom: '12px' } },
        h('button', { class: !isMin ? 'on' : '', onclick: () => openKeyPicker(song, false) }, 'Мажорные'),
        h('button', { class: isMin ? 'on' : '', onclick: () => openKeyPicker(song, true) }, 'Минорные')),
      grid,
      h('div', { class: 'dialog-row' },
        h('button', { class: 'btn', onclick: () => { Store.updateSong(song.id, { currentKey: original || current }); const s2 = Store.getSong(song.id); if (s2) retunePad(s2); closeDialog(); renderLayer(); } }, 'Вернуть оригинал'),
        h('button', { class: 'btn primary', onclick: closeDialog }, 'Закрыть')
      )
    ]);
  }

  function openCapoPicker(song) {
    const ctx = makeCtx(song);
    const grid = h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px' } });
    for (let f = 0; f <= 12; f++) {
      const shapes = f ? Chords.capoKey(ctx.current || ctx.original, f) : (ctx.current || ctx.original);
      grid.append(h('button', {
        class: 'pill' + (ctx.capo === f ? ' on' : ''), style: { justifyContent: 'center', height: '46px', flexDirection: 'column', gap: '0' },
        onclick: () => { Store.updateSong(song.id, { capo: f }); closeDialog(); renderLayer(); }
      }, String(f), h('span', { class: 'sub' }, shapes || '—')));
    }
    openDialog('Каподастр', [
      h('p', { style: { color: 'var(--muted)', fontSize: '13.5px', margin: '0 0 12px' } }, 'Лад каподастра и аппликатуры, которые играть. Звучащая тональность: ' + (ctx.current || ctx.original || '—') + '.'),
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


  // ============================================================ наружу
  const api = { bind: bind, makeCtx: makeCtx, chordName: chordName, pairHasRhythm: pairHasRhythm, buildPairNode: buildPairNode, buildChordLineNode: buildChordLineNode, buildTabsNode: buildTabsNode, buildSectionNode: buildSectionNode, buildAllSections: buildAllSections, openSong: openSong, currentLayerSong: currentLayerSong, setContextSet: setContextSet, renderSongScreen: renderSongScreen, nextSongCard: nextSongCard, setMode: setMode, changeFont: changeFont, showPage: showPage, goPage: goPage, paginate: paginate, addSwipe: addSwipe, openKeyPicker: openKeyPicker, openCapoPicker: openCapoPicker, toggleAutoscroll: toggleAutoscroll, startAutoscroll: startAutoscroll, stopAutoscroll: stopAutoscroll, clearAutoNext: clearAutoNext, scheduleAutoNext: scheduleAutoNext };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (global) global.SongScreen = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));

