/* Пюпитр — экспорт, печать и слайды ProPresenter: текст песни, .cho, печать списка и песни,
   слайды для ProPresenter (по шагам структуры и аранжировкам).
   Наружу — window.ExportPP (saveSongText, saveChordPro, printSet, printSong, openPPExportDialog).
   Зависимости из app.js (хелперы UI, Chords, Parser, Store, структура и аранжировки) подставляются через bind(). */
(function (global) {
  'use strict';
  // ============================================================ зависимости (bind из app.js)
  let $, h, icon, toast, download, plural, safeName, openDialog, closeDialog, fmtDateWd, clear;
  let Chords, Parser, Store, makeCtx, songHintsText, mainArrangement, roadmapSteps, buildAllSections, songSections, secTitle, cueEntriesForSection, cueType, cueEventLabel, resolveStep, songArrangements;
  function bind(d) {
    $ = d.$; h = d.h; icon = d.icon; toast = d.toast; download = d.download; plural = d.plural; safeName = d.safeName;
    openDialog = d.openDialog; closeDialog = d.closeDialog; fmtDateWd = d.fmtDateWd; clear = d.clear;
    Chords = d.Chords; Parser = d.Parser; Store = d.Store; makeCtx = d.makeCtx; songHintsText = d.songHintsText;
    mainArrangement = d.mainArrangement; roadmapSteps = d.roadmapSteps; buildAllSections = d.buildAllSections;
    songSections = d.songSections; secTitle = d.secTitle; cueEntriesForSection = d.cueEntriesForSection;
    cueType = d.cueType; cueEventLabel = d.cueEventLabel; resolveStep = d.resolveStep; songArrangements = d.songArrangements;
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
    if (song.ccli) out.push('{ccli: ' + song.ccli + '}');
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

  // Печать списка на служение: лист с названием, датой и песнями по порядку (тон, каподастр, темп, темы).
  function printSet(set) {
    const paper = $('#print-sheet');
    if (!paper) return;
    clear(paper);
    const st = Store.get();
    const songs = set.songIds.map(id => Store.getSong(id)).filter(Boolean);
    paper.append(h('h1', null, set.name || 'Служение'));
    const meta = [set.date ? fmtDateWd(set.date) : '', songs.length + ' ' + plural(songs.length, 'песня', 'песни', 'песен'), 'Пюпитр'].filter(Boolean).join(' · ');
    paper.append(h('div', { class: 'meta' }, meta));
    const setNote = String(set.note || '').trim();
    if (setNote) paper.append(h('div', { class: 'sp-note' }, setNote));
    const ol = h('ol', { class: 'set-print' });
    songs.forEach((song) => {
      const info = [song.author];
      if (song.key) info.push('тон ' + song.key + (song.capo ? ', капо ' + song.capo : ''));
      if (song.tempo) info.push(song.tempo + ' bpm');
      if ((song.tags || []).length) info.push(song.tags.join(', '));
      ol.append(h('li', null,
        h('span', { class: 'sp-title' }, song.title),
        h('span', { class: 'sp-meta' }, info.filter(Boolean).join(' · '))));
    });
    paper.append(ol);
    try { window.print(); } catch (e) { toast('Печать недоступна в этом браузере'); }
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
    if (!global.Pro6) return '';
    if (!set) {
      const groups = ppSlideGroups(song, opts.arr || ppArrFor(song, opts.arrs), opts);
      if (!groups.length) return '';
      if (opts.title) groups.unshift({ name: 'Title', slides: [song.title] });
      return global.Pro6.buildPresentation({ title: song.title, author: song.author, ccliNumber: song.ccli || '', groups: groups });
    }
    const groups = [];
    const seen = new Set();
    for (const id of set.songIds || []) {
      if (seen.has(id)) continue;
      seen.add(id);
      const sg = Store.getSong(id);
      if (!sg) continue;
      const sgGroups = ppSlideGroups(sg, ppArrFor(sg, opts.arrs), opts);
      if (!sgGroups.length) continue;
      if (opts.title) groups.push({ name: 'Title', slides: [sg.title] });
      for (const g of sgGroups) groups.push(g);
    }
    if (!groups.length) return '';
    return global.Pro6.buildPresentation({ title: set.name, author: '', groups: groups });
  }
  function openPPHelp() {
    openDialog('Как импортировать в ProPresenter', [
      h('ol', { class: 'pp-help' },
        h('li', null, 'Основной файл — .pro6: в ProPresenter File → Import, выберите файл (или перетащите в библиотеку). Группы Verse/Chorus/Bridge и порядок аранжировки уже внутри, название, автор и номер CCLI песни — тоже.'),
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
      const slides = text.split('\n\n').filter(x => x.trim());
      const n = slides.length;
      const segOpt = (val, onPick) => h('div', { class: 'seg' },
        h('button', { type: 'button', class: !val ? 'on' : '', onclick: () => onPick(false) }, 'Выкл'),
        h('button', { type: 'button', class: val ? 'on' : '', onclick: () => onPick(true) }, 'Вкл'));
      const arrBlock = ppArrBlock(songs, st, rebuild);
      openDialog('Презентация для ProPresenter', [
        h('p', { class: 'pp-info' }, (set ? 'Список «' + set.name + '»: ' : '') + (n ? n + ' ' + plural(n, 'слайд', 'слайда', 'слайдов') : 'пока нет слов') + '. Только слова, без аккордов. Скачайте .pro6 и импортируйте в ProPresenter: File → Import.'),
        n ? h('div', { class: 'pp-preview', 'aria-label': 'Превью слайдов' },
          slides.slice(0, 24).map(slide =>
            h('div', { class: 'pp-slide' }, slide.split('\n').map(line => h('div', null, line))))) : null,
        arrBlock,
        h('div', { class: 'pp-opt' }, h('div', null,
            h('div', { class: 'pp-opt-t' }, 'Подсказки в шапке слайда'),
            h('div', { class: 'pp-opt-s' }, 'Первой строкой «[Припев ×2 · тихо · стр. 2: Пауза]» — будет видно на экране')),
          segOpt(st.cues, v => { st.cues = v; rebuild(); })),
        h('div', { class: 'pp-opt' }, h('div', null,
            h('div', { class: 'pp-opt-t' }, set ? 'Титульный слайд перед каждой песней' : 'Титульный слайд с названием'),
            h('div', { class: 'pp-opt-s' }, set ? 'Название песни отдельным слайдом — удобно ориентироваться' : 'Название песни первым слайдом')),
          segOpt(st.title, v => { st.title = v; rebuild(); })),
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

  // ============================================================ наружу
  const api = {
    bind: bind,
    saveSongText: saveSongText, saveChordPro: saveChordPro, printSet: printSet, printSong: printSong, openPPExportDialog: openPPExportDialog
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (global) global.ExportPP = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
