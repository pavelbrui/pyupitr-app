/* Пюпитр — ИИ-разбор, часть 1: протокол и валидатор ответа ИИ.
   Принимает исходный сырой текст песни (как вставил пользователь) и ответ ИИ — структурированный текст
   в формате Пюпитра ([Куплет 1], [Припев], аккорды над словами или [Am]слово) — и проверяет, что ИИ не изменил песню:
   (а) последовательность слов та же (регистр, ё/е, пунктуация, пробелы не важны);
   (б) набор и число аккордов те же (нормализованные токены);
   (в) заголовки секций только из белого списка (те, что понимает парсер Пюпитра);
   (г) нет выдуманных строк: заметок, табов, разделителей, мусора.
   Возвращает { ok, errors: [{code, message, …}], warnings: [{code, message}], parsed: {blocks, sections, body, stats} }.
   Коды ошибок: empty | raw | words | chords | section | line. Коды предупреждений: chord-order | no-sections. */
(function (global) {
  'use strict';
  const Parser = global.Parser;
  const PROTOCOL = 1;       // версия протокола «ответ ИИ → Пюпитр»
  const MAX_LIST = 8;       // сколько расхождений перечислять в сообщении
  const MAX_DETAILS = 60;   // сколько расхождений хранить в ошибке
  const SECTION_HINT = 'Куплет 1, Куплет 2, Припев, Бридж, Вступление, Проигрыш, Концовка, Кода, Предприпев, Мост, Вставка, Переход';

  // Слова для сравнения: нижний регистр, ё → е, вся пунктуация → пробел, пробелы схлопнуты.
  function normWords(text) {
    return String(text || '').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(/\s+/).filter(Boolean);
  }
  // Последовательность слов песни из разобранных блоков (строки с аккордами и без; заголовки, заметки, табы — не слова).
  function wordsOf(parsed) {
    const out = [];
    for (const b of (parsed && parsed.blocks) || []) {
      if (b.type === 'pair' || b.type === 'lyric') out.push.apply(out, normWords(b.text));
    }
    return out;
  }
  // Все аккорды в порядке чтения: из строк над словами, инлайн [Am]слово (парсер уже превратил их в пары) и хвостовых аккордов.
  function chordsOf(parsed) {
    const out = [];
    for (const b of (parsed && parsed.blocks) || []) {
      if (b.type === 'pair' || b.type === 'chord') {
        for (const t of (Parser.chordLineTokens(b.chords || '', 'ru') || [])) if (!t.mark) out.push(t.token);
        if (b.trail) for (const t of (Parser.chordLineTokens(b.trail, 'ru') || [])) if (!t.mark) out.push(t.token);
      }
    }
    return out;
  }
  function countMap(list) {
    const m = new Map();
    for (const x of list) m.set(x, (m.get(x) || 0) + 1);
    return m;
  }
  function diffCounts(ref, got) {
    const a = countMap(ref), b = countMap(got), missing = [], extra = [];
    for (const kv of a) { const d = kv[1] - (b.get(kv[0]) || 0); if (d > 0) missing.push({ chord: kv[0], count: d }); }
    for (const kv of b) { const d = kv[1] - (a.get(kv[0]) || 0); if (d > 0) extra.push({ chord: kv[0], count: d }); }
    return { missing: missing, extra: extra };
  }
  function listChords(arr) { return arr.map(x => x.chord + (x.count > 1 ? ' ×' + x.count : '')).join(', '); }

  // Сравнение последовательностей слов (наибольшая общая подпоследовательность): пропущенные, лишние и заменённые слова.
  function diffWords(ref, got) {
    const n = ref.length, m = got.length, w = m + 1;
    const dp = new Uint16Array((n + 1) * w);
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        dp[i * w + j] = ref[i] === got[j] ? dp[(i + 1) * w + j + 1] + 1 : Math.max(dp[(i + 1) * w + j], dp[i * w + j + 1]);
      }
    }
    const ops = [];
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (ref[i] === got[j]) { ops.push({ k: 'eq' }); i++; j++; }
      else if (dp[(i + 1) * w + j] >= dp[i * w + j + 1]) { ops.push({ k: 'del', i: i }); i++; }
      else { ops.push({ k: 'ins', j: j }); j++; }
    }
    while (i < n) { ops.push({ k: 'del', i: i }); i++; }
    while (j < m) { ops.push({ k: 'ins', j: j }); j++; }
    const out = [];
    let k = 0;
    while (k < ops.length) {
      if (ops[k].k === 'eq') { k++; continue; }
      const dels = [], inss = [];
      while (k < ops.length && ops[k].k !== 'eq') { if (ops[k].k === 'del') dels.push(ops[k].i); else inss.push(ops[k].j); k++; }
      const pairs = Math.min(dels.length, inss.length);
      for (let t = 0; t < pairs; t++) out.push({ kind: 'replaced', refIndex: dels[t], aiIndex: inss[t], expected: ref[dels[t]], got: got[inss[t]] });
      for (let t = pairs; t < dels.length; t++) out.push({ kind: 'missing', refIndex: dels[t], expected: ref[dels[t]] });
      for (let t = pairs; t < inss.length; t++) out.push({ kind: 'extra', aiIndex: inss[t], got: got[inss[t]] });
    }
    return out;
  }
  function wordsMessage(mm) {
    const parts = [];
    for (const x of mm.slice(0, MAX_LIST)) {
      if (x.kind === 'missing') parts.push('пропущено «' + x.expected + '» (слово №' + (x.refIndex + 1) + ')');
      else if (x.kind === 'extra') parts.push('лишнее «' + x.got + '» (слово №' + (x.aiIndex + 1) + ')');
      else parts.push('вместо «' + x.expected + '» — «' + x.got + '» (слово №' + (x.refIndex + 1) + ')');
    }
    return 'Слова не совпадают (расхождений ' + mm.length + '): ' + parts.join('; ') + (mm.length > MAX_LIST ? '; …' : '') + '.';
  }
  // Строка, похожая на заголовок: [..], (..), **..**, ## .., «..:» в конце.
  function headingAttempt(s) {
    if (!s || s.length > 60) return null;
    if (/^\[[^\[\]]+\]$/.test(s)) return { inner: s.slice(1, -1).trim() };
    if (/^\([^()]+\)$/.test(s)) return { inner: s.slice(1, -1).trim() };
    const bold = /^\*\*([^*]+)\*\*$/.exec(s);
    if (bold) return { inner: bold[1].trim() };
    const md = /^#{1,6}\s+(.+)$/.exec(s);
    if (md) return { inner: md[1].trim() };
    if (/[:：]\s*$/.test(s) && !/[\[\]]/.test(s)) return { inner: s.replace(/[:：]\s*$/, '').trim() };
    return null;
  }
  function containsSeq(hay, needle) {
    if (!needle.length) return false;
    for (let i = 0; i + needle.length <= hay.length; i++) {
      let ok = true;
      for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) { ok = false; break; }
      if (ok) return true;
    }
    return false;
  }

  // opts.notation: 'ru' (по умолчанию; B = си-бемоль, H = си) или 'en' (B = си) — та же нотация, что у песни.
  function check(raw, aiText, opts) {
    opts = opts || {};
    const notation = opts.notation === 'en' ? 'en' : 'ru';
    const errors = [], warnings = [];
    const res = { ok: false, errors: errors, warnings: warnings, parsed: null };
    const rawStr = String(raw == null ? '' : raw);
    const aiStr = String(aiText == null ? '' : aiText).replace(/^\uFEFF/, '');
    if (!rawStr.trim()) { errors.push({ code: 'raw', message: 'Исходный текст пуст — проверять не с чем.' }); return res; }
    if (!aiStr.trim()) { errors.push({ code: 'empty', message: 'Ответ ИИ пуст — вставьте текст, который вернула нейросеть.' }); return res; }

    // Эталон — тот же путь, которым приложение разбирает вставленный текст.
    const prep = Parser.prepareImport(rawStr, { notation: notation });
    const refNotation = (prep.stats && prep.stats.notation) || notation;
    const ref = Parser.parseBody(prep.text, { notation: refNotation });
    const refWords = wordsOf(ref);
    const refChords = chordsOf(ref);

    // Ответ ИИ — обычный текст Пюпитра в той же нотации.
    const aiNorm = Parser.normalizeInput(aiStr);
    const parsed = Parser.parseBody(aiNorm, { notation: refNotation });
    const aiWords = wordsOf(parsed);
    const aiChords = chordsOf(parsed);
    const body = Parser.serialize(parsed.blocks);
    res.parsed = {
      blocks: parsed.blocks, sections: parsed.sections, body: body,
      stats: { words: aiWords.length, chords: aiChords.length, sections: parsed.sections.filter(s => s.title).length, refWords: refWords.length, refChords: refChords.length }
    };

    // (в) заголовки секций и (г) выдуманные строки — построчно по ответу ИИ.
    const rawLines = new Set(rawStr.split(/\r?\n/).map(s => s.trim()).filter(Boolean));
    const refNotes = new Set((ref.blocks || []).filter(b => b.type === 'note').map(b => b.text));
    const refTabs = new Set((ref.blocks || []).filter(b => b.type === 'tabs').map(b => String(b.text).trim()));
    let headings = 0;
    const lines = aiNorm.split('\n');
    for (let li = 0; li < lines.length; li++) {
      const s = lines[li].trim();
      if (!s) continue;
      const lineNo = li + 1;
      // 1. Заголовок секции из белого списка (его понимает Parser.sectionInfo).
      const info = Parser.sectionInfo(s);
      if (info) { headings++; continue; }
      // 2. Директивы {comment: …} и прочие {…}.
      const dir = Parser.directive(s);
      if (dir) {
        if (dir.name === 'comment' || dir.name === 'c' || dir.name === 'ci') {
          const ci = Parser.commentInfo(dir.value);
          if (ci.section) {
            if (Parser.sectionInfo(ci.title)) { headings++; continue; }
            errors.push({ code: 'section', line: lineNo, message: 'Строка ' + lineNo + ': заголовок «' + s + '» не из разрешённого списка. Можно: ' + SECTION_HINT + '.' });
            continue;
          }
          if (ci.text && refNotes.has(ci.text)) continue;
          errors.push({ code: 'line', line: lineNo, message: 'Строка ' + lineNo + ': выдуманная заметка «' + s + '» — в исходнике её нет.' });
          continue;
        }
        if (rawLines.has(s)) continue;
        errors.push({ code: 'line', line: lineNo, message: 'Строка ' + lineNo + ': лишняя директива «' + s.slice(0, 40) + '» — в формате Пюпитра она не нужна.' });
        continue;
      }
      // 3. Табы — только если они есть в исходнике.
      if (Parser.isTabsLine(s)) {
        if (refTabs.has(s) || rawLines.has(s)) continue;
        errors.push({ code: 'line', line: lineNo, message: 'Строка ' + lineNo + ': выдуманная строка табов «' + s.slice(0, 30) + '».' });
        continue;
      }
      // 4. Строка аккордов.
      if (Parser.chordLineTokens(s, notation)) continue;
      // 5. Похоже на заголовок, но не из списка / не по формату.
      const ha = headingAttempt(s);
      if (ha) {
        const innerInfo = Parser.sectionInfo(ha.inner);
        if (innerInfo) {
          errors.push({ code: 'section', line: lineNo, message: 'Строка ' + lineNo + ': заголовок «' + s.slice(0, 40) + '» записан не по формату — нужно «[' + innerInfo.title + ']».' });
          continue;
        }
        const innerWords = normWords(ha.inner);
        if (innerWords.length && containsSeq(refWords, innerWords)) continue; // обычная строка слов в скобках или с двоеточием
        if (rawLines.has(s)) continue;
        errors.push({ code: 'section', line: lineNo, message: 'Строка ' + lineNo + ': «' + s.slice(0, 40) + '» — не заголовок из разрешённого списка. Можно: ' + SECTION_HINT + '.' });
        continue;
      }
      // 6. Строка без слов и не аккорды (разделитель, рамка, «…» и т. п.).
      if (!/[\p{L}\p{N}]/u.test(s)) {
        if (rawLines.has(s)) continue;
        errors.push({ code: 'line', line: lineNo, message: 'Строка ' + lineNo + ': лишняя строка без слов «' + s.slice(0, 30) + '».' });
        continue;
      }
      // 7. Обычная строка слов (возможно, с инлайн-аккордами [Am] или аккордами в конце) — её проверит сравнение слов.
    }

    // (а) Слова: та же последовательность.
    const mm = diffWords(refWords, aiWords);
    if (mm.length) errors.push({ code: 'words', message: wordsMessage(mm), count: mm.length, mismatches: mm.slice(0, MAX_DETAILS) });

    // (б) Аккорды: тот же набор и то же число.
    const cd = diffCounts(refChords, aiChords);
    if (cd.missing.length || cd.extra.length) {
      const parts = [];
      if (cd.missing.length) parts.push('не хватает ' + listChords(cd.missing));
      if (cd.extra.length) parts.push('лишние ' + listChords(cd.extra));
      errors.push({ code: 'chords', message: 'Аккорды не совпадают: ' + parts.join('; ') + '.', missing: cd.missing, extra: cd.extra });
    } else if (refChords.join(' ') !== aiChords.join(' ')) {
      warnings.push({ code: 'chord-order', message: 'Набор аккордов тот же, но порядок другой: аккорды стоят в других местах — проверьте, что каждый аккорд над своим словом.' });
    }
    if (!headings && aiWords.length) warnings.push({ code: 'no-sections', message: 'В ответе нет заголовков секций — добавьте [Куплет 1], [Припев] и т. д.' });

    res.ok = errors.length === 0;
    return res;
  }

  global.AIValidate = { check: check, normWords: normWords, wordsOf: wordsOf, chordsOf: chordsOf, PROTOCOL: PROTOCOL };
})(typeof window !== 'undefined' ? window : globalThis);
