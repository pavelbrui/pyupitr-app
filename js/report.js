/* Пюпитр — отчёт «что играли» для CCLI (CSV).
 *
 * Источники исполнений, в порядке доверия:
 * 1) явные отметки «Играли на служении» (song.played: дата + название служения);
 * 2) списки служения с датой сегодня или в прошлом (set.date + set.songIds):
 *    будущий список — план, а не исполнение, в отчёт не попадает.
 * Если у песни на дату уже есть явная отметка, список на ту же дату её не
 * дублирует (отметка — факт, список мог называться иначе). Два разных списка
 * в один день без отметок считаются двумя служениями.
 *
 * Чистая логика без DOM: тестируется в Node (tests/ccli-report.test.js),
 * в приложении используется из app.js (диалог отчёта в меню ⋯).
 */
(function (global) {
  'use strict';

  function isDateStr(v) {
    const s = String(v || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const p = s.split('-');
    const d = new Date(+p[0], +p[1] - 1, +p[2]);
    return d.getFullYear() === +p[0] && d.getMonth() === +p[1] - 1 && d.getDate() === +p[2];
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function dateStr(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  // Граница периода: days назад от today включительно; days<=0 — всё время.
  function sinceStr(today, days) {
    if (!days || days <= 0) return '';
    const p = String(today).split('-');
    const d = new Date(+p[0], +p[1] - 1, +p[2]);
    d.setDate(d.getDate() - (days - 1));
    return dateStr(d);
  }

  // songs/sets — как в Store.get(); opts: {days, today:'YYYY-MM-DD'}.
  // Строка: {date, service, title, author, ccli, source:'played'|'set'}.
  function buildRows(songs, sets, opts) {
    opts = opts || {};
    const today = isDateStr(opts.today) ? opts.today : dateStr(new Date());
    const since = sinceStr(today, Number(opts.days) || 0);
    const inPeriod = (date) => isDateStr(date) && date <= today && (!since || date >= since);
    const byId = new Map();
    for (const s of songs || []) if (s && s.id) byId.set(s.id, s);

    const rows = [];
    const playedKeys = new Set(); // songId|date — явная отметка перекрывает список
    for (const s of songs || []) {
      if (!s) continue;
      for (const p of s.played || []) {
        const date = p && p.date;
        if (!inPeriod(date)) continue;
        const key = s.id + '|' + date;
        if (playedKeys.has(key)) continue;
        playedKeys.add(key);
        rows.push({
          date: date, service: String((p && p.service) || '').trim(),
          title: String(s.title || ''), author: String(s.author || ''),
          ccli: String(s.ccli || '').trim(), source: 'played'
        });
      }
    }
    for (const set of sets || []) {
      if (!set || !inPeriod(set.date)) continue;
      const seen = new Set();
      for (const id of set.songIds || []) {
        if (seen.has(id)) continue;
        seen.add(id);
        const s = byId.get(id);
        if (!s) continue;
        if (playedKeys.has(id + '|' + set.date)) continue;
        rows.push({
          date: set.date, service: String(set.name || '').trim(),
          title: String(s.title || ''), author: String(s.author || ''),
          ccli: String(s.ccli || '').trim(), source: 'set'
        });
      }
    }
    rows.sort((a, b) =>
      a.date < b.date ? -1 : a.date > b.date ? 1 :
      a.service.localeCompare(b.service, 'ru') || a.title.localeCompare(b.title, 'ru'));
    return rows;
  }

  // Сводка по песням: сколько раз играли за период, первая/последняя дата.
  function summarize(rows) {
    const map = new Map();
    for (const r of rows || []) {
      const key = r.title + '|' + r.author + '|' + r.ccli;
      let x = map.get(key);
      if (!x) {
        x = { title: r.title, author: r.author, ccli: r.ccli, count: 0, first: r.date, last: r.date };
        map.set(key, x);
      }
      x.count++;
      if (r.date < x.first) x.first = r.date;
      if (r.date > x.last) x.last = r.date;
    }
    return Array.from(map.values()).sort((a, b) =>
      b.count - a.count || a.title.localeCompare(b.title, 'ru'));
  }

  // CSV для Excel (русская локаль): BOM + ';' + кавычки вокруг каждого поля.
  function csvCell(v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }
  function toCsv(rows) {
    const head = 'Дата;Служение;Песня;Автор;CCLI;Источник';
    const lines = (rows || []).map(r => [
      r.date, r.service, r.title, r.author, r.ccli,
      r.source === 'set' ? 'список служения' : 'отметка «играли»'
    ].map(csvCell).join(';'));
    return '\uFEFF' + head + '\n' + lines.join('\n') + (lines.length ? '\n' : '');
  }
  function summaryToCsv(summary) {
    const head = 'Песня;Автор;CCLI;Исполнений;Первая дата;Последняя дата';
    const lines = (summary || []).map(x =>
      [x.title, x.author, x.ccli, x.count, x.first, x.last].map(csvCell).join(';'));
    return '\uFEFF' + head + '\n' + lines.join('\n') + (lines.length ? '\n' : '');
  }

  const CcliReport = { buildRows, summarize, toCsv, summaryToCsv, sinceStr };
  global.CcliReport = CcliReport;
  if (typeof module !== 'undefined' && module.exports) module.exports = CcliReport;
})(typeof window !== 'undefined' ? window : globalThis);
