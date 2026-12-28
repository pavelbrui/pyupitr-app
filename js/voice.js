/* Пюпитр — голосовой поиск: разбор голосовой команды («найди …», «открой …»)
   и поиск песен с опечатками (расстояние Левенштейна по словам). Без внешних сервисов. */
(function (global) {
  'use strict';
  // Приводит строку к виду для сравнения: нижний регистр, ё → е, только буквы и цифры через пробел.
  function normalize(s) {
    return String(s || '').toLowerCase().replace(/ё/g, 'е')
      .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  }
  // Расстояние Левенштейна (по символам). limit — ранний выход: если строка уже дальше limit, вернуть limit + 1.
  function levenshtein(a, b, limit) {
    a = String(a || ''); b = String(b || '');
    if (a === b) return 0;
    const n = a.length, m = b.length;
    if (!n) return m; if (!m) return n;
    if (limit != null && Math.abs(n - m) > limit) return limit + 1;
    let prev = new Array(m + 1), cur = new Array(m + 1);
    for (let j = 0; j <= m; j++) prev[j] = j;
    for (let i = 1; i <= n; i++) {
      cur[0] = i;
      let rowMin = i;
      for (let j = 1; j <= m; j++) {
        const cost = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
        let v = prev[j] + 1;
        const ins = cur[j - 1] + 1; if (ins < v) v = ins;
        const sub = prev[j - 1] + cost; if (sub < v) v = sub;
        cur[j] = v;
        if (v < rowMin) rowMin = v;
      }
      if (limit != null && rowMin > limit) return limit + 1;
      const t = prev; prev = cur; cur = t;
    }
    return prev[m];
  }
  // Допуск на опечатку для слова: короткие слова — только точно, длинные — до 3 букв.
  function tolerance(len) { return len <= 3 ? 0 : len <= 5 ? 1 : len <= 9 ? 2 : 3; }
  // Слова-команды в начале фразы и вежливые/служебные слова, которые убираем из запроса.
  const OPEN_WORDS = ['открой', 'откройте', 'открыть', 'открывай', 'включи', 'включите', 'запусти', 'перейди', 'покажи-ка'];
  const FIND_WORDS = ['найди', 'найдите', 'найти', 'поищи', 'поиск', 'ищи', 'покажи', 'показать', 'ищем'];
  const FILLER_WORDS = ['пожалуйста', 'пожалуста', 'пожалста', 'мне', 'нам', 'песню', 'песня', 'песни', 'песенку', 'песенка', 'номер', 'текст', 'слова', 'эту', 'этот'];
  // Разбор фразы: { action: 'find' | 'open', query, raw }.
  // «открой Велик Ты Боже» → { action: 'open', query: 'велик ты боже' }.
  function parseCommand(text) {
    const raw = String(text || '').trim();
    let words = normalize(raw).split(' ').filter(Boolean);
    let action = 'find';
    if (words.length && OPEN_WORDS.indexOf(words[0]) >= 0) { action = 'open'; words = words.slice(1); }
    else if (words.length && FIND_WORDS.indexOf(words[0]) >= 0) { action = 'find'; words = words.slice(1); }
    words = words.filter(w => FILLER_WORDS.indexOf(w) < 0 && FIND_WORDS.indexOf(w) < 0 && OPEN_WORDS.indexOf(w) < 0);
    return { action: action, query: words.join(' '), raw: raw };
  }
  // Ранжирует песни по запросу с опечатками. items: [{ id, title, text }] (text — уже нормализованный текст песни).
  // Каждое слово запроса должно найтись в тексте точно или с опечаткой в пределах допуска.
  // Возвращает [{ id, score }] по возрастанию score (лучшие первыми).
  function rank(query, items) {
    const qWords = normalize(query).split(' ').filter(Boolean);
    if (!qWords.length) return [];
    const out = [];
    for (const it of items || []) {
      const text = normalize(it.text || '');
      const title = normalize(it.title || '');
      if (!text) continue;
      const words = text.split(' ').filter(Boolean);
      let score = 0, ok = true;
      for (const qw of qWords) {
        if (text.indexOf(qw) >= 0) continue; // точное вхождение (в т. ч. часть слова)
        const tol = tolerance(qw.length);
        if (!tol) { ok = false; break; }
        let best = Infinity;
        for (const w of words) {
          if (Math.abs(w.length - qw.length) > tol) continue;
          const d = levenshtein(qw, w, tol);
          if (d < best) best = d;
          if (best === 0) break;
        }
        if (best > tol) { ok = false; break; }
        score += best;
      }
      if (!ok) continue;
      if (title && qWords.every(w => title.indexOf(w) >= 0)) score -= 1; // совпало с названием — выше слов песни
      out.push({ id: it.id, score: score });
    }
    return out.sort((a, b) => a.score - b.score);
  }
  const api = { normalize: normalize, levenshtein: levenshtein, tolerance: tolerance, parseCommand: parseCommand, rank: rank };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (global) global.VoiceSearch = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
