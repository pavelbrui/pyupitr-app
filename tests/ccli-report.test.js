/* Тесты отчёта «что играли» для CCLI (js/report.js) и поля ccli в Store.
   Запуск: node --test tests/ccli-report.test.js — без зависимостей. */
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const R = require('../js/report.js');
require('../js/store.js'); // ставит global.Store
const Store = globalThis.Store;

const TODAY = '2026-12-30';
const SONGS = [
  { id: 'a', title: 'Слава Тебе', author: 'Автор А', ccli: '1234567',
    played: [{ date: '2026-12-27', service: 'Воскресное' }, { date: '2026-01-05', service: '' }] },
  { id: 'b', title: 'Тихая ночь; "Live"', author: '', ccli: '', played: [] },
  { id: 'c', title: 'Будущая', author: 'Автор В', ccli: '999', played: [{ date: '2027-01-03', service: '' }] }
];
const SETS = [
  // тот же день, что явная отметка песни a: a не дублируется, b добавляется из списка
  { id: 's1', name: 'Воскресное служение', date: '2026-12-27', songIds: ['a', 'b', 'b', 'missing'] },
  // будущий список — план, не исполнение
  { id: 's2', name: 'Новогоднее', date: '2027-01-01', songIds: ['a', 'b'] },
  // список без даты в отчёт не попадает
  { id: 's3', name: 'Черновик', date: '', songIds: ['b'] },
  // второе служение в тот же день без отметок — отдельное исполнение
  { id: 's4', name: 'Вечернее', date: '2026-12-27', songIds: ['b'] }
];

test('buildRows: отметки + прошлые списки, без дублей и без будущего', () => {
  const rows = R.buildRows(SONGS, SETS, { days: 0, today: TODAY });
  assert.deepEqual(rows.map(r => [r.date, r.title, r.source]), [
    ['2026-01-05', 'Слава Тебе', 'played'],
    ['2026-12-27', 'Тихая ночь; "Live"', 'set'],
    ['2026-12-27', 'Слава Тебе', 'played'],
    ['2026-12-27', 'Тихая ночь; "Live"', 'set']
  ]);
  assert.equal(rows[2].ccli, '1234567');
  assert.equal(rows[1].service, 'Вечернее'); // сортировка по служению внутри даты
});

test('buildRows: период в днях включительно, граница не теряется', () => {
  assert.equal(R.sinceStr(TODAY, 30), '2026-12-01');
  const rows = R.buildRows(SONGS, SETS, { days: 4, today: TODAY }); // с 27.12
  assert.equal(rows.length, 3);
  assert.equal(R.buildRows(SONGS, SETS, { days: 3, today: TODAY }).length, 0);
});

test('summarize: счётчики и первая/последняя дата', () => {
  const sum = R.summarize(R.buildRows(SONGS, SETS, { days: 0, today: TODAY }));
  assert.deepEqual(sum.map(x => [x.title, x.count, x.first, x.last]), [
    ['Слава Тебе', 2, '2026-01-05', '2026-12-27'],
    ['Тихая ночь; "Live"', 2, '2026-12-27', '2026-12-27']
  ]);
});

test('toCsv: BOM, ;, кавычки и экранирование кавычек внутри', () => {
  const csv = R.toCsv(R.buildRows(SONGS, SETS, { days: 4, today: TODAY }));
  assert.ok(csv.startsWith('\uFEFFДата;Служение;Песня;Автор;CCLI;Источник\n'));
  assert.ok(csv.includes('"2026-12-27";"Воскресное";"Слава Тебе";"Автор А";"1234567";"отметка «играли»"'));
  assert.ok(csv.includes('"Тихая ночь; ""Live"""'));
  const sum = R.summaryToCsv(R.summarize(R.buildRows(SONGS, SETS, { days: 0, today: TODAY })));
  assert.ok(sum.includes('"Слава Тебе";"Автор А";"1234567";"2";"2026-01-05";"2026-12-27"'));
});

test('Store.normalizeSong: ccli сохраняется и чистится (синк команды — то же поле)', () => {
  const s = Store.normalizeSong({ title: 'X', body: '', ccli: ' 1234567 ', teamId: 't1' });
  assert.equal(s.ccli, '1234567');
  assert.equal(s.teamId, 't1');
  assert.equal(Store.normalizeSong({ title: 'X', body: '' }).ccli, '');
});
