'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const mem = new Map();
globalThis.localStorage = {
  getItem: k => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: k => mem.delete(k)
};
for (const f of ['chords.js', 'parser.js', 'store.js']) {
  vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), { filename: f });
}
const Chords = globalThis.Chords;
const Parser = globalThis.Parser;
const Store = globalThis.Store;

test('простые аккорды: надстройки и бас убираются, характер сохраняется', () => {
  assert.strictEqual(Chords.simplify('Am7'), 'Am');
  assert.strictEqual(Chords.simplify('Gsus4'), 'G');
  assert.strictEqual(Chords.simplify('D/F#'), 'D');
  assert.strictEqual(Chords.simplify('Cmaj7'), 'C');
  assert.strictEqual(Chords.simplify('E7'), 'E');
  assert.strictEqual(Chords.simplify('F#m7b5'), 'F#m');
  assert.strictEqual(Chords.simplify('Bdim'), 'Bdim');
  assert.strictEqual(Chords.simplify('Caug'), 'Caug');
  assert.strictEqual(Chords.simplify('Hm'), 'Hm');
  assert.strictEqual(Chords.simplify('N.C.'), 'N.C.');
});

test('ступени Nashville относительно тональности', () => {
  assert.strictEqual(Chords.degreeChord('G', 'G'), '1');
  assert.strictEqual(Chords.degreeChord('C', 'G'), '4');
  assert.strictEqual(Chords.degreeChord('D', 'G'), '5');
  assert.strictEqual(Chords.degreeChord('Em', 'G'), '6m');
  assert.strictEqual(Chords.degreeChord('Am', 'Am'), '6m');
  assert.strictEqual(Chords.degreeChord('F', 'Am'), '4'); // относительно параллельного мажора
  assert.strictEqual(Chords.degreeChord('G/H', 'G'), '1/3');
});

test('OpenSong XML: секции, аккорды, метаданные', () => {
  const xml = '<song><title>Слава Тебе</title><author>Автор &amp; Co</author><ccli>12345</ccli>' +
    '<key>G</key><tempo>72</tempo><lyrics>[V1]\n. G       D\n Слава Тебе, Господь\n[C]\n. Em      C\n Аллилуйя\n; комментарий</lyrics></song>';
  const r = Parser.parseOpenSong(xml);
  assert.ok(r);
  assert.strictEqual(r.title, 'Слава Тебе');
  assert.strictEqual(r.author, 'Автор & Co');
  assert.strictEqual(r.ccli, '12345');
  assert.strictEqual(r.key, 'G');
  assert.strictEqual(r.tempo, 72);
  assert.match(r.text, /Куплет 1\n G {7}D\nСлава Тебе, Господь/);
  assert.match(r.text, /Припев\n Em {6}C\nАллилуйя/);
  assert.strictEqual(Parser.parseOpenSong('обычный текст без xml'), null);
  assert.strictEqual(Parser.parseOpenSong('<song><title>x</title></song>'), null);
});

test('миграция: заметка v1.2.28, избранное, язык и связь версий', () => {
  const s = Store.addSong({
    title: 'Тест миграции', body: 'Куплет\nСлова', note: 'вступление 2 такта',
    fav: true, lang: 'ua', linkId: 'lng-test'
  });
  assert.strictEqual(s.notes, 'вступление 2 такта');
  assert.strictEqual(s.fav, true);
  assert.strictEqual(s.lang, 'ua');
  assert.strictEqual(s.linkId, 'lng-test');
  const bad = Store.addSong({ title: 'Плохой язык', body: 'x', lang: 'xx' });
  assert.strictEqual(bad.lang, '');
  assert.strictEqual(bad.fav, false);
});

test('настройки: вид аккордов и фильтр избранного по умолчанию', () => {
  const st = Store.get().settings;
  assert.ok(['letters', 'degrees', 'simple'].includes(st.chordMode));
  assert.strictEqual(typeof st.favOnly, 'boolean');
});

test('дата служения у списка v1.2.31: валидация и сохранение', () => {
  const set = Store.addSet('Воскресенье тест', '2026-12-28');
  assert.strictEqual(set.date, '2026-12-28');
  Store.setSetDate(set.id, '2026-02-30');
  assert.strictEqual(Store.getSet(set.id).date, '');
  Store.setSetDate(set.id, '2027-01-03');
  assert.strictEqual(Store.getSet(set.id).date, '2027-01-03');
});
