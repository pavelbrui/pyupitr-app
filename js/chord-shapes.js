/* Пюпитр — аппликатуры аккордов: клавиши пианино и гитарные схемы для окна «Аппликатуры аккордов».
   Наружу — window.ChordShapes (openChordShapes). Зависимости из app.js (h, диалоги, Chords, S, Store, makeCtx)
   подставляются через bind(). */
(function (global) {
  'use strict';
  // ============================================================ зависимости (bind из app.js)
  let Chords, S, Store, h, openDialog, closeDialog, makeCtx;
  function bind(d) {
    Chords = d.Chords; S = d.S; Store = d.Store; h = d.h;
    openDialog = d.openDialog; closeDialog = d.closeDialog; makeCtx = d.makeCtx;
  }
  // ============================================================ аппликатуры аккордов (пианино)
  // Для каждого аккорда песни — мини-клавиатура: какие клавиши нажать. Аккорды берутся из текста,
  // с учётом транспонирования и каподастра (в той тональности, как они показаны на экране).
  const PIANO_NAMES = ['До', 'До#', 'Ре', 'Ре#', 'Ми', 'Фа', 'Фа#', 'Соль', 'Соль#', 'Ля', 'Ля#', 'Си'];
  const PIANO_WHITE = [0, 2, 4, 5, 7, 9, 11]; // C D E F G A H
  const PIANO_BLACK = [[1, 0], [3, 1], [6, 3], [8, 4], [10, 5]]; // [нота, номер белой клавиши слева]
  // Интервалы аккорда по его надстройке: трезвучие, септаккорд, sus, dim, aug, add9, 6, 9.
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
  // Аккорд → список нот (0…11) и нота баса (для слэш-аккордов вроде G/H).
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
  function pianoSvg(pc, bass) {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 140 84'); svg.setAttribute('class', 'piano'); svg.setAttribute('aria-hidden', 'true');
    const rect = (x, y, w, h, rx, cls) => {
      const r = document.createElementNS(NS, 'rect');
      r.setAttribute('x', x); r.setAttribute('y', y); r.setAttribute('width', w); r.setAttribute('height', h); r.setAttribute('rx', rx);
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
  // Все аккорды песни по порядку (без повторов), как они показаны на экране: с транспонированием и каподастром.
  function songChords(song) {
    const ctx = makeCtx(song);
    const letter = (tok) => {
      if (!ctx.steps) return Chords.normalizeChord(tok);
      return Chords.shift(tok, ctx.steps, ctx.flats);
    };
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
        pic = pianoSvg(pc, pc.bass);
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
      h('div', { class: 'dialog-row' }, h('button', { class: 'btn', onclick: closeDialog }, 'Закрыть'))
    ]);
  }

  // ============================================================ наружу
  const api = { bind: bind, openChordShapes: openChordShapes };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (global) global.ChordShapes = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
