/* Пюпитр — аккорды: разбор, транспонирование, капо.
   Нотация русская: H = си (B natural), B = си-бемоль (Bb). Английское B без b читается как H.
   Внутри песен аккорды хранятся уже в русской нотации (B = си-бемоль, H = си); английская
   запись (B = си) переводится в неё только при импорте: mode = 'en' у normalizeChord/normalizeKey. */
(function (global) {
  'use strict';

  const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'H'];
  const FLAT  = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'H'];

  const NOTES = {};
  SHARP.forEach((n, i) => { NOTES[n] = i; });
  FLAT.forEach((n, i) => { NOTES[n] = i; });
  Object.assign(NOTES, { B: 10, Cb: 11, 'B#': 0, 'H#': 0, E: 4, 'E#': 5, F: 5, Fb: 4 });

  // Тональности, где принято писать бемоли.
  const FLAT_KEYS = new Set(['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cm', 'Dm', 'Gm', 'Fm', 'Bbm', 'Ebm', 'Abm', 'Dbm', 'Gbm']);

  const MAJOR_KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'H'];
  const MINOR_KEYS = ['Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Hm'];

  const ROOT_RE = /^([A-H][#b]?)/;
  const SUFFIX_RE = /^(?:maj|min|dim|aug|sus|add|omit|no|alt|m|M|\d|[#b+°øΔ()\-,\/])*$/;

  function normAccidentals(v) {
    return String(v).replace(/♯/g, '#').replace(/♭/g, 'b').replace(/[–—−]/g, '-');
  }

  // Разбирает токен аккорда. Возвращает {root, suffix, bass} или null.
  function parse(token) {
    if (!token || typeof token !== 'string') return null;
    let v = normAccidentals(token).trim();
    if (!v || v.length > 24) return null;
    // Скобки/запятые вокруг аккорда: (Am), Am, — убираем.
    v = v.replace(/^[(\[]+/, '').replace(/[)\],.;]+$/, '');
    if (!v) return null;
    let bass = null;
    const slash = v.lastIndexOf('/');
    if (slash > 0) {
      const tail = v.slice(slash + 1);
      if (/^[A-H][#b]?$/.test(tail)) { bass = tail; v = v.slice(0, slash); }
    }
    const m = ROOT_RE.exec(v);
    if (!m) return null;
    const root = m[1];
    if (!(root in NOTES)) return null;
    const suffix = v.slice(root.length);
    if (!SUFFIX_RE.test(suffix)) return null;
    if (bass && !(bass in NOTES)) return null;
    return { root: root, suffix: suffix, bass: bass };
  }

  function isChord(token) { return !!parse(token); }

  // mode: 'ru' (по умолчанию) — B = си-бемоль (как есть), H = си;
  //       'en' — английская запись: B = си → H, Bb остаётся Bb (си-бемоль).
  function normalizeChord(token, mode) {
    let s = String(token).replace(/♯/g, '#').replace(/♭/g, 'b');
    if (mode === 'en') s = s.replace(/(^|\/)B(?![b#])/g, '$1H');
    return s;
  }

  function normalizeKey(key, mode) {
    let k = normAccidentals(String(key || '').trim());
    if (mode === 'en') k = k.replace(/^B(?![b#])/, 'H');
    else k = k.replace(/^B(?![b#])/, 'Bb'); // русская нотация: тональность B = си-бемоль = Bb
    const m = /^([A-H][#b]?)(m|min|maj)?$/.exec(k);
    if (!m) return '';
    return m[1] + (m[2] && m[2] !== 'maj' ? 'm' : '');
  }

  function pitch(key) {
    const k = String(key || '').replace(/m$/, '');
    return k in NOTES ? NOTES[k] : null;
  }

  function isMinor(key) { return /m$/.test(String(key || '')); }

  function shiftNote(note, steps, flats) {
    const names = flats ? FLAT : SHARP;
    const idx = NOTES[note];
    if (idx === undefined) return note;
    return names[((idx + (steps % 12)) + 12) % 12];
  }

  function shift(token, steps, flats) {
    const g = parse(token);
    if (!g) return token;
    if (steps % 12 === 0) return normalizeChord(token);
    return shiftNote(g.root, steps, flats) + g.suffix + (g.bass ? '/' + shiftNote(g.bass, steps, flats) : '');
  }

  // Аккорды-«фигуры» для игры с каподастром: звучащая тональность → тональность аппликатур.
  function capoKey(sounding, fret) {
    const key = normalizeKey(sounding);
    const f = Number(fret) || 0;
    if (!key || !f) return key;
    const minor = key.endsWith('m');
    const idx = (pitch(key) - f + 12 * 4) % 12;
    let flats = key.includes('b');
    if (!/[#b]/.test(key)) flats = (minor ? [3, 10] : [1, 3, 8, 10]).includes(idx);
    return (flats ? FLAT : SHARP)[idx] + (minor ? 'm' : '');
  }

  // Ступени (1–7) относительно тональности.
  function degreeChord(token, key) {
    const g = parse(token);
    if (!g) return token;
    const names = ['1', '♭2', '2', '♭3', '3', '4', '♯4', '5', '♭6', '6', '♭7', '7'];
    const major = (pitch(key) + (isMinor(key) ? 3 : 0)) % 12;
    const degree = note => names[((NOTES[note] - major) + 12) % 12];
    const suffix = /^[0-9]/.test(g.suffix) ? '(' + g.suffix + ')' : g.suffix;
    return degree(g.root) + suffix + (g.bass ? '/' + degree(g.bass) : '');
  }

  // Простой вид для начинающих: Am7→Am, Gsus4→G, D/F#→D, Cmaj7→C, E7→E.
  // Минор/дим/ауг сохраняем — они меняют характер; надстройки и бас убираем.
  function simplify(token) {
    const g = parse(token);
    if (!g) return token;
    let suf = '';
    if (/^(dim|°|o)/.test(g.suffix)) suf = 'dim';
    else if (/^(aug|\+)/.test(g.suffix)) suf = 'aug';
    else if (/^m(?!aj)/.test(g.suffix)) suf = 'm';
    return g.root + suf;
  }

  // Первая тональность по первому аккорду строк.
  function inferKeyFromTokens(tokens) {
    for (const token of tokens) {
      const g = parse(token);
      if (!g) continue;
      // Токены уже в русской нотации: B = си-бемоль (тональность Bb), H = си.
      return normalizeKey(g.root + (/^m(?!aj)/.test(g.suffix) ? 'm' : ''));
    }
    return '';
  }

  // Все варианты тональностей для выбора в списке.
  function keyChoices(original) {
    const list = isMinor(original) ? MINOR_KEYS.slice() : MAJOR_KEYS.slice();
    const norm = normalizeKey(original);
    if (norm && !list.includes(norm)) list.push(norm);
    return list;
  }

  // Транспонирование строки аккордов с сохранением позиций (для текстового вывода).
  function transposeChordLine(line, steps, flats) {
    return String(line).replace(/[^\s|:;]+/g, token => {
      const core = token.replace(/^[(\[]+/, '').replace(/[)\],.;]+$/, '');
      if (!parse(core)) return token;
      const shifted = shift(core, steps, flats);
      return token.replace(core, shifted);
    });
  }

  global.Chords = {
    SHARP, FLAT, NOTES, FLAT_KEYS, MAJOR_KEYS, MINOR_KEYS,
    parse, isChord, normalizeChord, normalizeKey, pitch, isMinor,
    shift, shiftNote, capoKey, degreeChord, inferKeyFromTokens, keyChoices,
    transposeChordLine, normAccidentals, simplify
  };
})(typeof window !== 'undefined' ? window : globalThis);
