/* Пюпитр — разбор текста песни: секции, аккорды над словами, инлайн-аккорды [Am],
   исправление «смешанных» букв (латиница, замаскированная под кириллицу). */
(function (global) {
  'use strict';
  const Chords = global.Chords;
  // Версия парсера: записывается в песню при разборе (song.parserVersion). Меняется при изменении правил разбора —
  // тогда в редакторе видно, что песня разобрана старой версией, и её можно «Переразобрать заново» из исходника.
  const VERSION = 4;

  // ---------- нормализация ----------
  function expandTabs(line) {
    if (!line.includes('\t')) return line;
    let out = '', col = 0;
    for (const ch of line) {
      if (ch === '\t') { const n = 4 - (col % 4); out += ' '.repeat(n); col += n; }
      else { out += ch; col++; }
    }
    return out;
  }

  function normalizeInput(text) {
    return String(text || '')
      .replace(/\r\n?/g, '\n')
      .replace(/[\u2028\u2029]/g, '\n')
      .replace(/[\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]/g, ' ')
      .replace(/[\u200b-\u200f\u2060\ufeff\u00ad\u180e]/g, '')
      .split('\n').map(expandTabs).join('\n');
  }

  // ---------- HTML → текст (вставка с сайтов) ----------
  const ENTITIES = {
    nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", laquo: '«', raquo: '»',
    ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', bdquo: '„', sbquo: '‚', mdash: '—', ndash: '–',
    hellip: '…', bull: '•', middot: '·', copy: '©', reg: '®', trade: '™', deg: '°', times: '×',
    divide: '÷', shy: '', zwnj: '', zwj: '', lrm: '', rlm: '', ensp: ' ', emsp: ' ', thinsp: ' ',
    prime: '′', Prime: '″', sect: '§', para: '¶', euro: '€', pound: '£', yen: '¥', cent: '¢',
    frac12: '½', frac14: '¼', frac34: '¾', sup2: '²', sup3: '³', larr: '←', rarr: '→', uarr: '↑',
    darr: '↓', harr: '↔', minus: '−', sdot: '⋅', le: '≤', ge: '≥', ne: '≠', asymp: '≈', infin: '∞',
    hearts: '♥', spades: '♠', clubs: '♣', diams: '♦', sharp: '♯', flat: '♭', natural: '♮', ordf: 'ª', ordm: 'º'
  };
  function decodeEntities(s) {
    return String(s).replace(/&(#[xX][0-9a-fA-F]+|#\d+|[a-zA-Z][a-zA-Z0-9]{1,10});/g, (m, e) => {
      if (e.charAt(0) === '#') {
        const code = e.charAt(1).toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        if (code > 0 && code <= 0x10ffff) { try { return String.fromCodePoint(code); } catch (err) { return m; } }
        return m;
      }
      const v = ENTITIES[e];
      return v !== undefined ? v : m;
    });
  }
  function htmlToText(raw) {
    let t = String(raw || '');
    if (!/<\/?[a-zA-Z][^>]*>/.test(t) && !/&(#[xX]?[0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]{1,10});/.test(t)) return t;
    t = t.replace(/<\s*(script|style|noscript)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '');
    t = t.replace(/<\s*br\s*\/?\s*>/gi, '\n');
    t = t.replace(/<\s*\/\s*(p|div|li|tr|h[1-6]|section|article|blockquote|pre|table|ul|ol)\s*>/gi, '\n');
    t = t.replace(/<[^>]+>/g, '');
    return decodeEntities(t);
  }

  // Латинские двойники кириллицы (HolyChords перемешивает алфавиты).
  const LAT2CYR = {
    a: 'а', c: 'с', e: 'е', o: 'о', p: 'р', x: 'х', y: 'у', k: 'к', m: 'м', t: 'т', h: 'н', b: 'в',
    A: 'А', C: 'С', E: 'Е', O: 'О', P: 'Р', X: 'Х', Y: 'У', K: 'К', M: 'М', T: 'Т', H: 'Н', B: 'В'
  };
  const CYR_RE = /[А-Яа-яЁё]/;
  const LAT_RE = /[A-Za-z]/;
  // Английские слова, которые не стоит превращать в кириллицу, даже если в строке есть русские буквы.
  const EN_KEEP = new Set(['my', 'by', 'oh', 'ah', 'ha', 'hey', 'yeah', 'yea', 'ooh', 'aah', 'hmm', 'shh', 'ohh']);
  const SENT_START_RE = /(^|[.!?…:;—–-]\s*|["«„(]\s*)$/;
  function fixMixedLetters(line) {
    if (!LAT_RE.test(line)) return line;
    const hasCyr = CYR_RE.test(line);
    if (!hasCyr) return line; // чисто английская строка — не трогаем
    let out = '', last = 0, m;
    const re = /\S+/g;
    while ((m = re.exec(line)) !== null) {
      const word = m[0];
      const before = line.slice(0, m.index);
      out += line.slice(last, m.index);
      last = m.index + word.length;
      if (LAT_RE.test(word) && CYR_RE.test(word)) {
        // смешанное слово: латиница → кириллица
        out += word.replace(/[A-Za-z]/g, ch => LAT2CYR[ch] || ch);
      } else if (LAT_RE.test(word)) {
        // слово целиком из латинских двойников («Bce», «He», «c», «B») в русской строке
        const lower = word.toLowerCase();
        if (word.length <= 6 && !EN_KEEP.has(lower) && [...word].every(ch => LAT2CYR[ch])) {
          let cyr = [...word].map(ch => LAT2CYR[ch]).join('');
          if (/^[А-ЯЁ]/.test(cyr) && !SENT_START_RE.test(before)) cyr = cyr.charAt(0).toLowerCase() + cyr.slice(1);
          out += cyr;
        } else out += word;
      } else out += word;
    }
    return out + line.slice(last);
  }

  // ---------- пометки повтора: «x2», «(2 раза)» ----------
  const RE_REPEAT_ONLY = /^[(\[]?\s*(?:[xх×]\s*\d+|\d+\s*[xх×]|\d+\s*раз[а]?)\s*[)\]]?\s*[.!]?$/i;
  const RE_TRAIL_REPEAT = /\s+[(\[]?\s*(?:[xх×]\s*\d+|\d+\s*[xх×]|\d+\s*раз[а]?)\s*[)\]]?\s*$/i;
  const RE_BRACKET_REPEAT = /^(?:[xх×]\s*(\d+)|(\d+)\s*[xх×]|(\d+)\s*раз[а]?)$/i;
  function repeatCount(s) {
    const m = /(?:[xх×]\s*(\d+)|(\d+)\s*[xх×]|(\d+)\s*раз)/i.exec(String(s));
    const n = m ? parseInt(m[1] || m[2] || m[3], 10) : 1;
    return Math.min(12, Math.max(1, n || 1));
  }
  // «Ты держишь мир в руке Своей.  x2» → {text:'Ты держишь мир в руке Своей.', repeat:2}
  function stripTrailRepeat(text) {
    const src = String(text);
    const m = RE_TRAIL_REPEAT.exec(src);
    if (!m) return { text: src, repeat: 1 };
    const rest = src.slice(0, m.index).replace(/\s+$/, '');
    if (!/[A-Za-zА-Яа-яЁё]{2,}/.test(rest)) return { text: src, repeat: 1 };
    return { text: rest, repeat: repeatCount(m[0]) };
  }

  // ---------- секции ----------
  // Секции RU/UA/PL/EN: приспів, вступ, програш, міст, закінчення; zwrotka, refren, wstęp, mostek… (и без диакритики).
  const SECTION_WORDS = 'куплет|припев|бридж|мост|вступление|проигрыш|концовка|кода|интро|аутро|предприпев|пред-?припев|пре-?припев|пред-?хорус|пре-?хорус|вставка|переход|речитатив|молитва|скит|тег|соло|финал|приспів|передприспів|перед-?приспів|вступ|програш|міст|закінчення|фінал|повтор|zwrotka|refren|przedrefren|przed-?refren|wstęp|wstep|mostek|most|zakończenie|zakonczenie|finał|przejście|przejscie|verse|chorus|bridge|intro|outro|interlude|pre-?chorus|tag|ending|refrain|vamp|instrumental|solo|final|купл|прип';
  const SECTION_RE = new RegExp('^(?:\\d+\\s*)?(?:пред\\s*)?(?:' + SECTION_WORDS + ')(?:\\s*\\d+[a-zа-яіїє]?)?$', 'i');

  // Заголовок секции с подробностями: {title, repeat, marker} или null.
  // Понимает «Куплет 1:», «Припев:», «[Бридж]», «(Припев)», «Припев (2 раза):», «Бридж — 2 раза», «Куплет 1 (x2)».
  // marker — это строка-пометка повтора без двоеточия и скобок («Бридж — 2 раза»): повтор предыдущей секции с тем же названием.
  function sectionInfo(line) {
    let s = String(line).trim();
    if (!s || s.length > 64) return null;
    let bracketed = false;
    if (/^\[[^\[\]]+\]$/.test(s)) { s = s.slice(1, -1).trim(); bracketed = true; }
    else if (/^\([^()]+\)$/.test(s)) { s = s.slice(1, -1).trim(); bracketed = true; }
    const hasColon = /[:：]\s*$/.test(s);
    s = s.replace(/[:：.\s]+$/, '').trim();
    let repeat = 1, hadRepeat = false;
    const repRe = /\s*[—–-]?\s*\(?\s*(?:[xх×]\s*(\d+)|(\d+)\s*[xх×]|(\d+)\s*раз[а]?)\s*\)?\s*$/i;
    let m;
    while ((m = repRe.exec(s)) !== null) {
      const n = parseInt(m[1] || m[2] || m[3], 10) || 1;
      if (n >= 1 && n <= 12) { repeat = Math.max(repeat, n); hadRepeat = true; }
      s = s.slice(0, m.index).replace(/[\s—–-]+$/, '').trim();
      if (!s) break;
    }
    if (!s) return null;
    // «[Припев] (2 раза)»: повтор уже снят выше, скобки вокруг названия снимаем здесь.
    if (/^\[[^\[\]]+\]$/.test(s)) { s = s.slice(1, -1).trim(); bracketed = true; }
    else if (/^\([^()]+\)$/.test(s)) { s = s.slice(1, -1).trim(); bracketed = true; }
    const normalized = s.replace(/\s+/g, ' ');
    if (!SECTION_RE.test(normalized)) return null;
    const title = normalized.charAt(0).toUpperCase() + normalized.slice(1);
    return { title: title, repeat: repeat, marker: hadRepeat && !hasColon && !bracketed };
  }
  // Возвращает нормализованный заголовок секции или null.
  function sectionTitle(line) {
    const info = sectionInfo(line);
    return info ? info.title : null;
  }

  // ---------- табы ----------
  // Строки табов: «e|--0--2--3--0--|», «E|--------------|», «B|--1--1--1--1--|», «|--0--2--|».
  // Это не слова и не аккорды: в «Словах» скрыты, в «Аккордах» — моно-строкой как есть.
  const TABS_BODY = '[-\\d|hpbrxHPBRX/\\\\~^*. ]';
  const TABS_RE = new RegExp('^[A-Ga-gHh][#b]?\\s*\\|' + TABS_BODY + '*\\|\\s*$');
  const TABS_BARE_RE = new RegExp('^\\|?' + TABS_BODY + '*\\|' + TABS_BODY + '*$');
  function isTabsLine(line) {
    const s = String(line).trim();
    if (s.length < 6 || s.indexOf('|') < 0) return false;
    if (TABS_RE.test(s) && /-{2,}/.test(s)) return true;
    if (TABS_BARE_RE.test(s) && /-{2,}/.test(s) && /[0-9]|-{4,}/.test(s)) return true;
    return false;
  }

  // ---------- строки аккордов ----------
  const MARK_RE = /^(?:[|:;/\\\-–—%.]+|[xх×]\s*\d+|\d+\s*[xх×]|\(\s*[xх×]?\s*\d+\s*\)|N\.?\s?C\.?|\(?%\)?)$/i;

  function cleanToken(t) {
    return t.replace(/^[\[(]+/, '').replace(/[)\],.;:]+$/, '');
  }

  // Если строка целиком из аккордов (и ритмических пометок) — массив токенов с позициями, иначе null.
  function chordLineTokens(line, notation) {
    const src = String(line);
    if (!src.trim() || src.length > 200) return null;
    const re = /[^\s|]+|\|+/g;
    const out = [];
    let m, chords = 0;
    while ((m = re.exec(src)) !== null) {
      const raw = m[0];
      if (/^\|+$/.test(raw)) { out.push({ token: raw, mark: true, pos: m.index }); continue; }
      const core = cleanToken(raw);
      if (!core) continue;
      if (Chords.isChord(core)) { out.push({ token: Chords.normalizeChord(core, notation), raw: raw, pos: m.index }); chords++; }
      else if (MARK_RE.test(raw)) { out.push({ token: raw, mark: true, pos: m.index }); }
      else return null;
    }
    return chords ? out : null;
  }

  function isChordLine(line) { return chordLineTokens(line) !== null; }

  // Аккорд(ы) в конце строки слов: «Великий Бог, Ты выше всех.   Am» → {text, chords, gap}.
  // Признак: текст кончается знаком конца фразы (. ! ? … , ; : » " )) и хотя бы один пробел до аккорда.
  // «Here I Am» (без знака) и «Свят, свят, свят Господь! (2 раза)» не трогаем.
  function splitTrailingChords(line) {
    const src = String(line);
    if (src.length > 300) return null;
    const re = /\S+/g;
    const toks = [];
    let m;
    while ((m = re.exec(src)) !== null) toks.push({ w: m[0], start: m.index, end: m.index + m[0].length });
    if (toks.length < 3) return null;
    let k = toks.length;
    while (k > 0 && Chords.isChord(cleanToken(toks[k - 1].w))) k--;
    if (k === toks.length || k === 0) return null;
    const textEnd = toks[k - 1].end;
    const text = src.slice(0, textEnd);
    const gap = toks[k].start - textEnd;
    if (gap < 1) return null;
    if (!/[.!?,;:…»”"')\]]$/.test(text)) return null;
    if (!/[А-Яа-яЁёA-Za-z]{2,}/.test(text)) return null;
    return { text: text, chords: src.slice(toks[k].start).replace(/\s+$/, ''), gap: gap };
  }

  // Инлайн-аккорды вида «[Am]Великий [F]Бог» → строка аккордов над текстом.
  // «[x2]»/«[2 раза]» — пометка повтора (убирается из слов, repeat), «[припев]» — обычные скобки, остаются в тексте.
  function extractInline(line, notation) {
    if (!/\[[^\[\]\n]+\]/.test(line)) return null;
    const re = /\[([^\[\]\n]{1,16})\]/g;
    let text = '', chordsLine = '', last = 0, found = false, repeat = 1, m;
    while ((m = re.exec(line)) !== null) {
      const inner = m[1].trim();
      if (RE_BRACKET_REPEAT.test(inner)) {
        found = true;
        repeat = Math.max(repeat, repeatCount(inner));
        text += line.slice(last, m.index);
        last = m.index + m[0].length;
        continue;
      }
      const core = cleanToken(m[1]);
      if (!Chords.isChord(core)) continue;
      found = true;
      text += line.slice(last, m.index);
      const chord = Chords.normalizeChord(core, notation);
      let pos = text.length;
      if (chordsLine.length > pos) pos = chordsLine.length + 1;
      chordsLine = chordsLine.padEnd(pos, ' ') + chord;
      last = m.index + m[0].length;
    }
    if (!found) return null;
    text += line.slice(last);
    return { chords: chordsLine, text: text, repeat: repeat };
  }

  // ---------- ChordPro: директивы в фигурных скобках ----------
  // {title: …}, {key: Am}, {capo: 2}, {tempo: 76}, {artist: …}, {comment: …}/{c: …},
  // {start_of_chorus}/{soc}, {end_of_chorus}/{eoc}, {start_of_verse}/{sov}, {start_of_bridge}/{sob}.
  // Строка целиком «{слово}» или «{слово: значение}» — директива; обычный текст со скобками не трогаем.
  const DIRECTIVE_RE = /^\{\s*([a-zA-Z_][a-zA-Z0-9_-]*)\s*(?::\s*([^}]*))?\s*\}$/;
  const CP_START = {
    start_of_chorus: 'Припев', soc: 'Припев', chorus: 'Припев',
    start_of_verse: 'Куплет', sov: 'Куплет', verse: 'Куплет',
    start_of_bridge: 'Бридж', sob: 'Бридж', bridge: 'Бридж',
    start_of_tab: '', sot: '', start_of_grid: '', start_of_abc: ''
  };
  const CP_END_RE = /^(?:end_of_[a-z]+|eoc|eov|eob|eot|eog)$/i;
  // Комментарии ChordPro: {comment}/{c}, {comment_italic}/{ci}, {comment_box}/{cb} — все считаем комментарием.
  const CP_COMMENT_RE = /^(?:comment|c|ci|comment_italic|comment_box|cb)$/;
  function isCommentDirective(name) { return CP_COMMENT_RE.test(name); }
  function directive(line) {
    const m = DIRECTIVE_RE.exec(String(line).trim());
    return m ? { name: m[1].toLowerCase(), value: (m[2] || '').trim() } : null;
  }
  // Комментарий ChordPro: «Припев», «Куплет 1 (2 раза)» → заголовок секции; «Медленно» → строка-заметка.
  function commentInfo(value) {
    const info = sectionInfo(value);
    return info ? { section: true, title: info.title, repeat: info.repeat } : { section: false, text: String(value || '').trim() };
  }

  // Английская нотация (B = си) → русская (H = си, Bb остаётся си-бемолем). Длина токена не меняется,
  // поэтому аккорды остаются над теми же словами. Трогаем только аккорды: строки аккордов, [B] в инлайне, хвост строки.
  function convertBLine(line) {
    const conv = (tok) => {
      const core = cleanToken(tok);
      if (!Chords.isChord(core)) return tok;
      return tok.replace(core, Chords.normalizeChord(core, 'en'));
    };
    let out = String(line).replace(/\[([^\[\]\n]{1,16})\]/g, (m, inner) => {
      if (RE_BRACKET_REPEAT.test(inner.trim())) return m;
      const core = cleanToken(inner);
      if (!Chords.isChord(core)) return m;
      return '[' + Chords.normalizeChord(inner, 'en') + ']';
    });
    if (chordLineTokens(out)) return out.replace(/[^\s|]+/g, conv);
    const tr = splitTrailingChords(out);
    if (tr) return tr.text + out.slice(tr.text.length).replace(/\S+/g, conv);
    return out;
  }
  function convertNotationText(text) {
    return String(text).split('\n').map(l => {
      if (directive(l)) return l;
      if (isTabsLine(l)) return l;
      return convertBLine(l);
    }).join('\n');
  }

  // ---------- разбор на блоки ----------
  // Блоки: {type:'section', title} | {type:'pair', chords, text} | {type:'chord', chords}
  //        | {type:'lyric', text} | {type:'blank'} | {type:'tabs', text}
  // У секции может быть repeat (повтор шага структуры), у pair/lyric — без пометок «x2»/«(2 раза)» в тексте.
  function parseBody(rawText, opts) {
    const notation = (opts && opts.notation === 'en') ? 'en' : 'ru';
    const srcText = notation === 'en' ? convertNotationText(rawText) : rawText;
    const lines = normalizeInput(srcText).split('\n');
    const blocks = [];
    let curSec = null;      // последний блок-секция (для повторов)
    let curHasText = false; // была ли в текущей секции строка слов
    const noteRepeat = (n) => { if (n > 1 && curSec) curSec.repeat = Math.max(curSec.repeat || 1, n); };
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].replace(/\s+$/, '');
      if (!line.trim()) {
        if (blocks.length && blocks[blocks.length - 1].type !== 'blank') blocks.push({ type: 'blank' });
        continue;
      }
      // строка только из пометки повтора: «x2», «(2 раза)», «[x2]»
      if (RE_REPEAT_ONLY.test(line.trim())) { if (!curHasText) noteRepeat(repeatCount(line)); continue; }
      // директивы ChordPro
      const dir = directive(line);
      if (dir) {
        if (isCommentDirective(dir.name)) {
          if (!dir.value) continue;
          const ci = commentInfo(dir.value);
          if (ci.section) {
            if (curSec && curSec.title === ci.title && ci.repeat > 1 && !curHasText) { noteRepeat(ci.repeat); continue; }
            curSec = { type: 'section', title: ci.title };
            if (ci.repeat > 1) curSec.repeat = ci.repeat;
            blocks.push(curSec);
            curHasText = false;
          } else blocks.push({ type: 'note', text: ci.text });
          continue;
        }
        if (CP_START[dir.name] !== undefined) {
          const title = sectionInfo(dir.value) ? sectionInfo(dir.value).title : (dir.value || CP_START[dir.name]);
          if (title) {
            if (curSec && curSec.title === title && !curHasText) continue; // {start_of_chorus} + {soc} подряд — одна секция
            curSec = { type: 'section', title: title };
            blocks.push(curSec);
            curHasText = false;
          }
          continue;
        }
        if (CP_END_RE.test(dir.name)) continue;
        continue; // прочие директивы ({title: …} и т.п.) в теле песни не показываем
      }
      const info = sectionInfo(line);
      if (info !== null) {
        // «Бридж — 2 раза» после бриджа — пометка повтора, а не новая пустая секция
        if (info.marker && curSec && curSec.title === info.title) { noteRepeat(info.repeat); continue; }
        curSec = { type: 'section', title: info.title };
        if (info.repeat > 1) curSec.repeat = info.repeat;
        blocks.push(curSec);
        curHasText = false;
        continue;
      }
      if (isTabsLine(line)) { blocks.push({ type: 'tabs', text: line }); continue; }
      const chordTokens = chordLineTokens(line, notation);
      if (chordTokens) {
        const next = lines[i + 1] !== undefined ? lines[i + 1].replace(/\s+$/, '') : '';
        if (next && next.trim() && sectionTitle(next) === null && !isTabsLine(next) && !RE_REPEAT_ONLY.test(next.trim()) && !chordLineTokens(next, notation) && !extractInline(next, notation) && !directive(next)) {
          const tr = splitTrailingChords(next);
          const rp = stripTrailRepeat(tr ? tr.text : next);
          if (rp.repeat > 1 && !curHasText) noteRepeat(rp.repeat);
          const pb = { type: 'pair', chords: line.trimEnd(), text: fixMixedLetters(rp.text) };
          if (tr) { pb.trail = tr.chords; pb.trailGap = tr.gap; }
          blocks.push(pb);
          curHasText = true;
          i++;
        } else {
          blocks.push({ type: 'chord', chords: line.trimEnd() });
        }
        continue;
      }
      const inline = extractInline(line, notation);
      if (inline) {
        if (!inline.text.trim() && !inline.chords.trim()) { if (inline.repeat > 1 && !curHasText) noteRepeat(inline.repeat); continue; }
        const rp = stripTrailRepeat(inline.text.replace(/\s+$/, ''));
        const irep = Math.max(rp.repeat, inline.repeat || 1);
        if (irep > 1 && !curHasText) noteRepeat(irep);
        blocks.push({ type: 'pair', chords: inline.chords, text: fixMixedLetters(rp.text) });
        curHasText = true;
        continue;
      }
      const trail = splitTrailingChords(line);
      if (trail) {
        const rp = stripTrailRepeat(trail.text);
        if (rp.repeat > 1 && !curHasText) noteRepeat(rp.repeat);
        blocks.push({ type: 'pair', chords: '', text: fixMixedLetters(rp.text), trail: trail.chords, trailGap: trail.gap });
        curHasText = true;
        continue;
      }
      const rp = stripTrailRepeat(line);
      if (rp.repeat > 1 && !curHasText) noteRepeat(rp.repeat);
      blocks.push({ type: 'lyric', text: fixMixedLetters(rp.text) });
      curHasText = true;
    }
    while (blocks.length && blocks[blocks.length - 1].type === 'blank') blocks.pop();
    while (blocks.length && blocks[0].type === 'blank') blocks.shift();
    return { blocks: blocks, sections: toSections(blocks) };
  }

  // Секции: {title, repeat, blocks:[...]} — для постраничного показа.
  function toSections(blocks) {
    const sections = [];
    let cur = { title: '', blocks: [] };
    const push = () => {
      while (cur.blocks.length && cur.blocks[cur.blocks.length - 1].type === 'blank') cur.blocks.pop();
      while (cur.blocks.length && cur.blocks[0].type === 'blank') cur.blocks.shift();
      // пустая секция без названия не нужна; секция с названием (например, «Проигрыш») — нужна
      if (cur.blocks.length || cur.title) sections.push(cur);
    };
    for (const b of blocks) {
      if (b.type === 'section') {
        push();
        cur = { title: b.title, blocks: [] };
        if (b.repeat > 1) cur.repeat = b.repeat;
      } else {
        cur.blocks.push(b);
      }
    }
    push();
    if (!sections.length) sections.push({ title: '', blocks: [] });
    return sections;
  }

  // ---------- сериализация ----------
  function serialize(blocks) {
    const out = [];
    for (const b of blocks) {
      if (b.type === 'section') {
        if (out.length && out[out.length - 1] !== '') out.push('');
        const rep = b.repeat > 1 ? ' (' + b.repeat + ' ' + (b.repeat % 10 === 1 && b.repeat % 100 !== 11 ? 'раз' : 'раза') + ')' : '';
        out.push('[' + b.title + rep + ']');
      } else if (b.type === 'pair') {
        if (b.chords) out.push(b.chords);
        out.push(b.trail ? b.text + ' '.repeat(Math.max(1, b.trailGap || 3)) + b.trail : b.text);
      }
      else if (b.type === 'chord') { out.push(b.chords); }
      else if (b.type === 'lyric') { out.push(b.text); }
      else if (b.type === 'tabs') { out.push(b.text); }
      else if (b.type === 'note') { out.push('{comment: ' + b.text + '}'); }
      else if (b.type === 'blank') { if (out.length && out[out.length - 1] !== '') out.push(''); }
    }
    return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  // Только слова (для поиска, экспорта, ProPresenter).
  function plainText(blocks, withSections) {
    const out = [];
    for (const b of blocks) {
      if (b.type === 'section') { if (withSections) out.push(b.title); }
      else if (b.type === 'pair' || b.type === 'lyric') out.push(b.text);
    }
    return out.join('\n');
  }

  // Выравнивание аккордов по словам: [{word, chords:[...]}]
  // Выравнивание аккордов по словам.
  // Возвращает { words:[{word,start,end,chords:[],marks:[]}], trailing:[], rhythm:[], extra:[] }.
  // Правила: аккорд привязывается к ближайшему слову справа (по началу), если он левее слова;
  // аккорд внутри слова — к этому слову; порядок аккордов сохраняется; аккорд правее последнего
  // слова с зазором ≥3 пробела — хвостовой (trailing), иначе к последнему слову; ничего не теряется.
  // «N.C.» — тихая метка у слова (marks), «%», «|», «:» и прочие ритмические пометки — в rhythm,
  // они не привязываются к словам. trail/trailGap — аккорды, снятые со строки слов (см. splitTrailingChords).
  const NC_RE = /^N\.?\s?C\.?$/i;
  function alignChords(chordsLine, lyric, trail, trailGap) {
    const tokens = chordLineTokens(chordsLine) || [];
    const words = [];
    const re = /\S+/g;
    let m;
    while ((m = re.exec(String(lyric || ''))) !== null) words.push({ word: m[0], start: m.index, end: m.index + m[0].length, chords: [], marks: [] });
    const trailing = [], rhythm = [];
    if (!words.length) {
      for (const t of tokens) { if (t.mark) rhythm.push(t.token); else trailing.push(t.token); }
      return { words: [], trailing: trailing, rhythm: rhythm, extra: tokens.map(t => t.token) };
    }
    const last = words[words.length - 1];
    const place = (t) => {
      if (t.mark) {
        if (NC_RE.test(t.token)) {
          const w = words.find(w => t.pos < w.end) || last;
          w.marks.push('N.C.');
        } else rhythm.push(t.token);
        return;
      }
      const w = words.find(w => t.pos < w.end);
      if (w) { w.chords.push(t.token); return; }
      if (t.pos - last.end >= 3) trailing.push(t.token); else last.chords.push(t.token);
    };
    for (const t of tokens) place(t);
    if (trail && String(trail).trim()) {
      const gap = trailGap === undefined ? 3 : Number(trailGap);
      const ts = chordLineTokens(trail) || [];
      for (const t of ts) {
        if (t.mark) {
          if (NC_RE.test(t.token)) { if (gap >= 3) trailing.push('N.C.'); else last.marks.push('N.C.'); }
          else rhythm.push(t.token);
          continue;
        }
        if (gap >= 3) trailing.push(t.token); else last.chords.push(t.token);
      }
    }
    return { words: words, trailing: trailing, rhythm: rhythm, extra: [] };
  }

  // Первая тональность по аккордам тела.
  function inferKey(blocks) {
    const tokens = [];
    for (const b of blocks) {
      if (b.type === 'pair' || b.type === 'chord') {
        const ts = chordLineTokens(b.chords) || [];
        for (const t of ts) if (!t.mark) tokens.push(t.token);
        if (b.trail) for (const t of chordLineTokens(b.trail) || []) if (!t.mark) tokens.push(t.token);
      }
    }
    return Chords.inferKeyFromTokens(tokens);
  }

  // ---------- универсальная очистка при вставке с любых сайтов ----------
  // Типовой мусор сайтов-агрегаторов (сравнивается без эмодзи, знаков и регистра).
  const JUNK_LINE_RE = /^(?:аккорды|аккорды песни|аккорды и текст|аккорды и слова|аккорды к песне|текст песни|слова песни|слова и аккорды|смотреть видео|смотреть|слушать|слушать песню|слушать онлайн|видео|клип|поделиться|поделиться ссылкой|поделиться в соцсетях|реклама|реклама на сайте|читать далее|читать полностью|читать|другие песни исполнителя|другие песни|похожие песни|похожие|подобрать ещё|подобрать еще|комментарии|комментарий|добавить комментарий|оставить комментарий|войти|зарегистрироваться|скачать|скачать текст|скачать песню|в избранное|наверх|пожаловаться|ещё песни|еще песни|смотрите также|читайте также|рекомендуем|популярное|новости|транспонировать|аппликатуры|варианты|распечатать|копировать ссылку|нашли ошибку|нашли опечатку|сообщить об ошибке|вернуться к списку|все песни|песни исполнителя|ещё от исполнителя|еще от исполнителя|добавить в плейлист)$/;
  function stripDecor(s) { return String(s).replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\s+/g, ' ').trim().toLowerCase(); }
  function titleFromSiteHeader(line) {
    const m = /аккорды(?:\s+песни)?\s*[«"„“']([^»"“”']{1,70})[»"“”']/i.exec(String(line));
    return m ? m[1].trim() : '';
  }
  function isJunkLine(line) {
    const raw = String(line).trim();
    if (!raw) return false;
    if (/^(?:https?:\/\/|www\.)\S+$/i.test(raw)) return true;
    if (/^(?:https?:\/\/|www\.)\S+/i.test(raw) && raw.split(/\s+/).length <= 3) return true;
    if (!/[A-Za-zА-Яа-яЁё0-9]/.test(raw)) return true; // одни эмодзи/знаки
    if (/^.{0,8}аккорды(?:\s+песни)?\s*[«"„“'][^»"“”']+[»"“”']\s*[—–-]\s*\S/i.test(raw)) return true; // шапка «Аккорды песни „X“ — Site.ru»
    return JUNK_LINE_RE.test(stripDecor(raw));
  }
  const META_AUTHOR_RE = /^\s*(автор|исполнитель|artist|author)\s*[:—–-]\s*(.{1,60}?)\s*$/i;
  const META_KEY_RE = /^\s*(тональность|тон|key)\s*[:—–-]?\s*([A-H][#b♯♭]?m?)\s*$/i;
  const META_CAPO_RE = /^\s*(капо(?:дастр)?|capo)\s*[:—–-]?\s*(\d{1,2})\s*$/i;
  const META_TEMPO_RE = /^\s*(темп|bpm|tempo)\s*[:—–-]?\s*(\d{2,3})\s*(?:bpm|уд\/мин)?\s*\.?\s*$/i;
  const META_STRUM_RE = /^\s*(бой|ритм|перебор|strum(?:ming)?)\s*[:—–-]\s*(.{1,70}?)\s*$/i;

  // Чистит сырой текст при вставке: HTML и сущности, zero-width, NBSP→пробел, табы→пробелы,
  // мусор сайтов (реклама, ссылки, «Смотреть видео»…), мета-строки (Автор/Тональность/Капо/Темп/Бой),
  // название и автор. Слова песни не удаляются.
  // Возвращает {text, title, author, url, meta:{key,capo,tempo,strum}, stats:{junk:[], metaLines, html, titleSource}}.
  // Какая нотация у текста: есть и B, и H → русская; только B → по настройке (opts.notation, по умолчанию русская).
  function detectNotation(text) {
    let b = 0, h = 0;
    for (const line of normalizeInput(text).split('\n')) {
      const inl = extractInline(line);
      const lists = [chordLineTokens(line), inl ? chordLineTokens(inl.chords) : null];
      for (const toks of lists) {
        if (!toks) continue;
        for (const t of toks) {
          if (t.mark) continue;
          const core = String(t.token).replace(/^[(\[]+/, '');
          if (/^B(?![b#])/.test(core)) b++;
          else if (/^H/.test(core)) h++;
        }
      }
    }
    return { b: b, h: h, mixed: b > 0 && h > 0 };
  }

  // Составная мета-шапка одной строкой: «Тональность: Am (капо 2)», «Key: G, Capo 3, BPM 72»,
  // «Темп: 72, размер 6/8», «BPM: 76». Возвращает {key,capo,tempo,timeSig} или null, если строка —
  // не чистая шапка (в ней есть обычный текст: такую строку не съедаем).
  function parseMetaLine(line, notation) {
    const s = String(line || '').trim();
    if (!s || s.length > 90) return null;
    if (!/(тональность|тональність|тон|key|tonacja|капо|capo|bpm|темп|tempo|размер|розмір|метр|metrum)/i.test(s)) return null;
    const out = {};
    let rest = ' ' + s + ' ';
    const take = (re, fn) => {
      const m = re.exec(rest);
      if (!m) return false;
      fn(m);
      rest = rest.slice(0, m.index) + ' ' + rest.slice(m.index + m[0].length);
      return true;
    };
    take(/(?:тональность|тональність|тон|key|tonacja)\s*[:=]?\s*([A-H][#b♯♭]?m?)\b/i, m => {
      const k = Chords.normalizeKey(m[1], notation);
      if (k) out.key = k;
    });
    take(/(?:каподастр|капо|capo)\s*[:=]?\s*(\d{1,2})\b/i, m => {
      const n = parseInt(m[1], 10);
      if (n >= 0 && n <= 12) out.capo = String(n);
    });
    take(/(?:bpm|темп|tempo)\s*[:=]?\s*(\d{2,3})\b/i, m => {
      const n = parseInt(m[1], 10);
      if (n >= 30 && n <= 260) out.tempo = String(n);
    });
    take(/\b(\d{2,3})\s*bpm\b/i, m => {
      const n = parseInt(m[1], 10);
      if (!out.tempo && n >= 30 && n <= 260) out.tempo = String(n);
    });
    take(/(?:размер|розмір|метр|metrum|time(?:\s*signature)?)\s*[:=]?\s*(\d{1,2}\s*\/\s*\d{1,2})\b/i, m => {
      out.timeSig = m[1].replace(/\s+/g, '');
    });
    if (!Object.keys(out).length) return null;
    // Остаток должен быть только разделителями: иначе это предложение, а не шапка.
    if (/[\p{L}\p{N}]/u.test(rest.replace(/\bbpm\b/gi, ''))) return null;
    return out;
  }

  function prepareImport(raw, opts) {
    const original = String(raw || '');
    const optNotation = (opts && opts.notation === 'en') ? 'en' : 'ru';
    const hadHtml = /<\/?[a-zA-Z][^>]*>/.test(original) || /&(#[xX]?[0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]{1,10});/.test(original);
    const text = normalizeInput(htmlToText(original)).replace(/^\n+|\n+$/g, '');
    let title = '', author = '', url = '', headerTitle = '';
    const meta = {};
    const stats = { junk: [], metaLines: 0, html: hadHtml, titleSource: '', notation: optNotation };
    const kept = [];
    for (const rawLine of text.split('\n')) {
      const line = rawLine.replace(/\s+$/, '');
      const t = line.trim();
      if (!t) { kept.push(''); continue; }
      if (/^(?:https?:\/\/|www\.)\S+$/i.test(t)) { if (!url) url = t; stats.junk.push(t); continue; }
      let mm;
      // директивы ChordPro
      const dir = directive(line);
      if (dir) {
        const dn = dir.name, dv = dir.value;
        if (dn === 'title' || dn === 't') { if (!title && dv) { title = dv; stats.titleSource = 'directive'; } stats.metaLines++; continue; }
        if (dn === 'subtitle' || dn === 'st' || dn === 'artist' || dn === 'author' || dn === 'composer') { if (!author && dv) author = dv; stats.metaLines++; continue; }
        if (dn === 'key') { const k = Chords.normalizeKey(dv, optNotation); if (k && !meta.key) meta.key = k; stats.metaLines++; continue; }
        if (dn === 'capo') { const n = parseInt(dv, 10); if (n >= 0 && n <= 12) { if (meta.capo === undefined) meta.capo = String(n); stats.metaLines++; continue; } }
        if (dn === 'tempo' || dn === 'bpm') { const n = parseInt(dv, 10); if (n >= 30 && n <= 260) { if (meta.tempo === undefined) meta.tempo = String(n); stats.metaLines++; continue; } }
        if (dn === 'time' || dn === 'timesig' || dn === 'time_signature' || dn === 'metre' || dn === 'meter') { if (/^\d{1,2}\/\d{1,2}$/.test(dv)) { if (!meta.timeSig) meta.timeSig = dv; stats.metaLines++; continue; } }
        if (isCommentDirective(dn)) { if (dv) { if (kept.length && kept[kept.length - 1] !== '') kept.push(''); kept.push('{comment: ' + dv + '}'); } continue; }
        if (CP_START[dn] !== undefined) {
          const si = sectionInfo(dv);
          const tt = si ? si.title + (si.repeat > 1 ? ' (' + si.repeat + ' раза)' : '') : (dv || CP_START[dn]);
          const prev = kept.length ? kept[kept.length - 1] : '';
          // {comment: Куплет 1} + {start_of_verse} подряд — заголовок уже есть, второй не нужен
          const pm = /^\{comment:\s*(.*)\}$/.exec(prev);
          const prevSec = pm ? sectionInfo(pm[1]) : null;
          if (tt && prev !== '[' + tt + ']' && !(prevSec && (!dv || prevSec.title === tt))) { if (kept.length && prev !== '') kept.push(''); kept.push('[' + tt + ']'); }
          continue;
        }
        if (CP_END_RE.test(dn)) { if (kept.length && kept[kept.length - 1] !== '') kept.push(''); continue; }
        stats.metaLines++; continue; // прочие служебные директивы ({x_…}, {new_page}…) не показываем
      }
      if (!chordLineTokens(line) && !extractInline(line) && !isTabsLine(line)) {
        const composite = parseMetaLine(line, optNotation);
        if (composite) {
          if (composite.key && !meta.key) meta.key = composite.key;
          if (composite.capo !== undefined && meta.capo === undefined) meta.capo = composite.capo;
          if (composite.tempo && meta.tempo === undefined) meta.tempo = composite.tempo;
          if (composite.timeSig && !meta.timeSig) meta.timeSig = composite.timeSig;
          stats.metaLines++; continue;
        }
        if ((mm = META_AUTHOR_RE.exec(line))) { if (!author) author = mm[2].trim(); stats.metaLines++; continue; }
        if ((mm = META_KEY_RE.exec(line))) { const k = Chords.normalizeKey(mm[2], optNotation); if (k) { if (!meta.key) meta.key = k; stats.metaLines++; continue; } }
        if ((mm = META_CAPO_RE.exec(line))) { const n = parseInt(mm[2], 10); if (n >= 0 && n <= 12) { if (meta.capo === undefined) meta.capo = String(n); stats.metaLines++; continue; } }
        if ((mm = META_TEMPO_RE.exec(line))) { const n = parseInt(mm[2], 10); if (n >= 30 && n <= 260) { if (meta.tempo === undefined) meta.tempo = String(n); stats.metaLines++; continue; } }
        if ((mm = META_STRUM_RE.exec(line))) { if (!meta.strum) meta.strum = mm[2].trim(); stats.metaLines++; continue; }
      }
      if (isJunkLine(line)) {
        stats.junk.push(t);
        if (!headerTitle) headerTitle = titleFromSiteHeader(line);
        continue;
      }
      kept.push(line);
    }
    while (kept.length && !kept[0].trim()) kept.shift();
    while (kept.length && !kept[kept.length - 1].trim()) kept.pop();
    if (headerTitle) { title = headerTitle; stats.titleSource = 'site-header'; }
    // Первая строка-заголовок: короткая, не аккорды, не секция, не табы, далее пустая строка.
    if (!title && kept.length > 2 && kept[0].trim() && kept[0].trim().length <= 70 && !kept[1].trim() &&
        sectionTitle(kept[0]) === null && !chordLineTokens(kept[0]) && !isTabsLine(kept[0]) && !extractInline(kept[0]) && !directive(kept[0]) &&
        /[А-Яа-яЁёA-Za-z]{2,}/.test(kept[0]) && !/^\s*\[/.test(kept[0]) &&
        !/^\s*(?:темп|бой|ритм|перебор|тональность|тон|капо(?:дастр)?|автор|исполнитель|key|capo|tempo|bpm|artist|author|strum)\b/i.test(kept[0])) {
      const first = kept[0].trim();
      const rest = kept.slice(2).join('\n');
      const normFirst = first.toLowerCase();
      // Текст без аккордов и секций (только слова): не считать названием строку, которая повторяется ниже
      // (даже с другой пунктуацией в конце) — иначе первая строка припева пропадёт из песни.
      const wordsOnly = !kept.some(l => chordLineTokens(l) || extractInline(l)) && !kept.some(l => sectionTitle(l) !== null);
      const normLine = (s) => String(s).toLowerCase().replace(/[\s.,;:!?…—–-]+$/, '').replace(/\s+/g, ' ');
      const repeatsLater = kept.slice(2).some(l => {
        if (!l.trim()) return false;
        if (l.trim().toLowerCase() === normFirst) return true;
        return wordsOnly && normLine(l) === normLine(first);
      });
      if (rest.trim() && !repeatsLater) {
        // «Название — Автор» / «Название - Автор»
        const sep = first.match(/^(.{2,60}?)\s+[—–-]\s+(.{2,40})$/);
        if (sep) { title = sep[1].trim(); author = author || sep[2].trim(); }
        else title = first;
        kept.splice(0, 2);
        stats.titleSource = 'first-line';
      }
    }
    let body = kept.join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\n+$/g, '');
    const nt = detectNotation(body);
    stats.b = nt.b; stats.h = nt.h; stats.mixed = nt.mixed;
    // есть и B, и H → русская нотация; иначе — выбранная в настройке/предпросмотре
    stats.notation = nt.mixed ? 'ru' : optNotation;
    if (stats.notation === 'en') body = convertNotationText(body); // B = си → H, дальше всё в русской нотации
    if (stats.notation !== optNotation && meta.key) meta.key = Chords.normalizeKey(meta.key, 'ru');
    return { text: body, title: title, author: author, url: url, meta: meta, stats: stats };
  }


  // OpenSong (XML): <song><title>…<author>…<lyrics>[V1]\n. C       G\n Текст…
  // Строка аккордов в OpenSong начинается с точки, секция — [V1]/[C]/[B] в квадратных скобках.
  // Возвращает {title, author, ccli, key, tempo, text} или null, если это не OpenSong.
  function parseOpenSong(xml) {
    const src = String(xml || '');
    if (!/<song[\s>]/i.test(src) || !/<lyrics>/i.test(src)) return null;
    const tag = (name) => {
      const m = new RegExp('<' + name + '>([\\s\\S]*?)</' + name + '>', 'i').exec(src);
      return m ? decodeEntities(m[1].replace(/<[^>]+>/g, '')).trim() : '';
    };
    const SEC = { V: 'Куплет', C: 'Припев', B: 'Бридж', P: 'Предприпев', I: 'Вступление', E: 'Окончание', T: 'Тэг', O: 'Проигрыш' };
    const out = [];
    for (const rawLine of tag('lyrics').split(/\r?\n/)) {
      const line = rawLine.replace(/\s+$/, '');
      const sec = /^\[([A-Za-z])(\d*)\]\s*$/.exec(line.trim());
      if (sec && SEC[sec[1].toUpperCase()]) {
        out.push('', SEC[sec[1].toUpperCase()] + (sec[2] ? ' ' + sec[2] : ''));
      } else if (/^\./.test(line)) {
        out.push(line.slice(1)); // аккорды над словами — как обычная строка аккордов
      } else if (/^ /.test(line)) {
        out.push(line.slice(1));
      } else if (/^;/.test(line)) {
        continue; // комментарий OpenSong
      } else {
        out.push(line);
      }
    }
    const text = out.join('\n').replace(/^\n+/, '').replace(/\n{3,}/g, '\n\n').trim();
    if (!text) return null;
    return {
      title: tag('title'), author: tag('author'), ccli: tag('ccli'),
      key: tag('key'), tempo: parseInt(tag('tempo'), 10) || 0, text: text
    };
  }

  // Совместимость: старый splitMeta возвращает то же, что prepareImport.
  function splitMeta(raw) { return prepareImport(raw); }

  global.Parser = {
    normalizeInput, htmlToText, decodeEntities, fixMixedLetters, sectionTitle, sectionInfo, isTabsLine,
    isChordLine, chordLineTokens, extractInline, splitTrailingChords, stripTrailRepeat, parseBody,
    toSections, serialize, plainText, alignChords, inferKey, prepareImport, splitMeta, isJunkLine,
    directive, commentInfo, detectNotation, parseMetaLine, parseOpenSong, VERSION
  };
})(typeof window !== 'undefined' ? window : globalThis);
