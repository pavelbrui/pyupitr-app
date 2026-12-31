/* Пюпитр — поиск с опечатками (fuzzy): расстояние Дамерау–Левенштейна (перестановка соседних букв = одна правка),
   допуск на опечатку по длине слова, неполные слова (начало слова с опечаткой или без).
   Ранжирование: точное начало названия → начало слова в названии → подстрока в названии → автор → темы → слова песни → похожие (fuzzy).
   Без внешних сервисов. */
(function (global) {
  'use strict';
  // Приводит строку к виду для сравнения: нижний регистр, ё → е, только буквы и цифры через пробел.
  function normalize(s) {
    return String(s || '').toLowerCase().replace(/ё/g, 'е')
      .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  }
  function wordsOf(s) { return s ? s.split(' ').filter(Boolean) : []; }
  // Расстояние Дамерау–Левенштейна (оптимальная строковая перестановка: «благдоать» → «благодать» — одна перестановка).
  // limit — отсечение: если длины слов различаются больше чем на limit, вернуть limit + 1 (расстояние заведомо больше).
  function distance(a, b, limit) {
    a = String(a || ''); b = String(b || '');
    if (a === b) return 0;
    const n = a.length, m = b.length;
    if (!n) return m; if (!m) return n;
    if (limit != null && Math.abs(n - m) > limit) return limit + 1;
    let prev2 = null;
    let prev = new Array(m + 1);
    for (let j = 0; j <= m; j++) prev[j] = j;
    for (let i = 1; i <= n; i++) {
      const cur = new Array(m + 1);
      cur[0] = i;
      for (let j = 1; j <= m; j++) {
        const cost = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
        let v = prev[j] + 1;
        const ins = cur[j - 1] + 1; if (ins < v) v = ins;
        const sub = prev[j - 1] + cost; if (sub < v) v = sub;
        if (i > 1 && j > 1 && a.charCodeAt(i - 1) === b.charCodeAt(j - 2) && a.charCodeAt(i - 2) === b.charCodeAt(j - 1)) {
          const tr = prev2[j - 2] + 1; if (tr < v) v = tr;
        }
        cur[j] = v;
      }
      prev2 = prev; prev = cur;
    }
    return prev[m];
  }
  // Допуск на опечатку по длине слова: 1–2 буквы — только точно; 3–6 — 1 правка; 7–10 — 2; 11 и больше — 3.
  // В коротких словах две правки — это уже другое слово (например, «поклон» и «покров»), поэтому там не больше одной.
  function tolerance(len) { return len <= 2 ? 0 : len <= 6 ? 1 : len <= 10 ? 2 : 3; }
  // Слова песни, разложенные по буквам: для буквы — слова, где она на 1-м или 2-м месте.
  // Нужно только для скорости: слово, отличающееся от запроса в первых двух буквах, всё равно дальше допуска.
  function buckets(words) {
    const m = new Map();
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      const lim = Math.min(2, w.length);
      for (let k = 0; k < lim; k++) {
        const c = w[k];
        let list = m.get(c);
        if (!list) { list = []; m.set(c, list); }
        if (list.indexOf(w) < 0) list.push(w);
      }
    }
    return m;
  }
  // Индекс песни для поиска: нормализованные поля и слова.
  function index(song) {
    const title = normalize(song && song.title);
    const author = normalize(song && song.author);
    const tags = normalize(song && song.tags);
    const lyrics = normalize(song && song.lyrics);
    const titleWords = wordsOf(title), authorWords = wordsOf(author), tagWords = wordsOf(tags), lyricWords = wordsOf(lyrics);
    return {
      title: title, author: author, tags: tags, lyrics: lyrics,
      titleWords: titleWords, authorWords: authorWords, tagWords: tagWords, lyricWords: lyricWords,
      titleBuckets: buckets(titleWords), authorBuckets: buckets(authorWords), tagBuckets: buckets(tagWords), lyricBuckets: buckets(lyricWords)
    };
  }
  // Кандидаты для fuzzy: слова, где первая или вторая буква запроса стоит на 1-м или 2-м месте.
  function candidates(qw, bk) {
    const out = [];
    const seen = new Set();
    const lim = Math.min(2, qw.length);
    for (let i = 0; i < lim; i++) {
      const list = bk.get(qw[i]);
      if (!list) continue;
      for (let k = 0; k < list.length; k++) {
        const w = list[k];
        if (seen.has(w)) continue;
        seen.add(w); out.push(w);
      }
    }
    return out;
  }
  // Минимальное расстояние от слова запроса до слова из списка: слово целиком или его начало (неполное слово) той же длины
  // или на букву длиннее. Infinity — ничего похожего в пределах допуска.
  function fuzzyWords(qw, words, bk, tol) {
    if (!tol || !words || !words.length) return Infinity;
    const cand = candidates(qw, bk);
    let best = Infinity;
    for (let i = 0; i < cand.length; i++) {
      const w = cand[i];
      const dl = Math.abs(w.length - qw.length);
      if (dl <= tol) {
        const d = distance(qw, w, tol);
        if (d <= tol && d < best) best = d;
      }
      if (w.length > qw.length) {
        const d1 = distance(qw, w.slice(0, qw.length), tol);
        if (d1 <= tol && d1 < best) best = d1;
        if (best > 0) {
          const d2 = distance(qw, w.slice(0, qw.length + 1), tol);
          if (d2 <= tol && d2 < best) best = d2;
        }
      }
      if (best <= 1) break;
    }
    return best;
  }
  // Оценка одного слова запроса по индексу песни. Чем меньше — тем лучше; Infinity — слово не нашлось.
  //   0 — название начинается с этого слова; 1 — с него начинается слово названия; 2 — подстрока в названии;
  //   3 — начало слова автора; 4 — подстрока в авторе; 5 — тема; 6 — подстрока в словах песни;
  //   20+d / 22+d / 24+d / 26+d — похоже с опечаткой d в названии / авторе / теме / словах песни.
  function wordScore(qw, idx) {
    if (idx.title) {
      if (idx.title.indexOf(qw) === 0) return 0;
      for (let i = 0; i < idx.titleWords.length; i++) if (idx.titleWords[i].indexOf(qw) === 0) return 1;
      if (idx.title.indexOf(qw) >= 0) return 2;
    }
    if (idx.author) {
      for (let i = 0; i < idx.authorWords.length; i++) if (idx.authorWords[i].indexOf(qw) === 0) return 3;
      if (idx.author.indexOf(qw) >= 0) return 4;
    }
    if (idx.tags && idx.tags.indexOf(qw) >= 0) return 5;
    if (idx.lyrics && idx.lyrics.indexOf(qw) >= 0) return 6;
    const tol = tolerance(qw.length);
    if (!tol) return Infinity;
    const dt = fuzzyWords(qw, idx.titleWords, idx.titleBuckets, tol);
    if (dt < Infinity) return 20 + dt;
    const da = fuzzyWords(qw, idx.authorWords, idx.authorBuckets, tol);
    if (da < Infinity) return 22 + da;
    const dg = fuzzyWords(qw, idx.tagWords, idx.tagBuckets, tol);
    if (dg < Infinity) return 24 + dg;
    const dl = fuzzyWords(qw, idx.lyricWords, idx.lyricBuckets, tol);
    if (dl < Infinity) return 26 + dl;
    return Infinity;
  }
  // Оценка песни по всему запросу (уже нормализованному). Все слова запроса должны найтись; Infinity — не подошла.
  function score(idx, q) {
    const words = wordsOf(String(q || ''));
    if (!words.length) return 0;
    let total = 0;
    for (let i = 0; i < words.length; i++) {
      const sc = wordScore(words[i], idx);
      if (sc === Infinity) return Infinity;
      total += sc;
    }
    if (words.length > 1 && idx.title && idx.title.indexOf(words.join(' ')) === 0) total -= 0.5; // всё начало названия целиком
    return total;
  }
  // Поиск по массиву песен: [{ id, title, author, tags, lyrics }] → [{ id, score }] по возрастанию оценки (лучшие первыми).
  function search(query, items) {
    const q = normalize(query);
    if (!q) return [];
    const out = [];
    for (let i = 0; i < (items || []).length; i++) {
      const sc = score(index(items[i]), q);
      if (sc !== Infinity) out.push({ id: items[i].id, score: sc, i: i });
    }
    out.sort((a, b) => a.score - b.score || a.i - b.i);
    return out.map(x => ({ id: x.id, score: x.score }));
  }
  const api = { normalize: normalize, distance: distance, tolerance: tolerance, index: index, score: score, search: search };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (global) global.FuzzySearch = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
