'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

// localStorage-стаб для store.js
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
const Store = globalThis.Store;
const SetShare = require('../js/share.js');

test('аккорды: транспонирование, капо, H/B', () => {
  assert.strictEqual(Chords.shift('Am', 2, false), 'Hm');
  assert.strictEqual(Chords.shift('H', 1, false), 'C');
  assert.strictEqual(Chords.shift('B', 2, false), 'C'); // B = си-бемоль в русской нотации
  assert.strictEqual(Chords.shift('Am/G', 2, false), 'Hm/A');
  assert.strictEqual(Chords.capoKey('A', 2), 'G');
  assert.strictEqual(Chords.capoKey('Hm', 2), 'Am');
  assert.strictEqual(Chords.normalizeKey('B'), 'Bb');
  assert.strictEqual(Chords.normalizeKey('B', 'en'), 'H');
});

test('миграция старых данных: песня без новых полей, список без items', () => {
  const st = Store.normalizeState({
    songs: [{ id: 'old1', title: 'Старая', body: '[Куплет]\nAm\nСтрока', parts: {}, played: ['2026-12-20'] }],
    sets: [{ id: 'set1', name: 'Служение', songIds: ['old1', 'gone'] }],
    settings: { profile: 'musician', mode: 'chords' }
  });
  assert.strictEqual(st.songs[0].raw, st.songs[0].body);
  assert.deepStrictEqual(st.songs[0].parts, []);
  assert.strictEqual(st.songs[0].notes, '');
  assert.deepStrictEqual(st.sets[0].songIds, ['old1']);
  assert.deepStrictEqual(st.sets[0].items, {});
  assert.strictEqual(st.settings.profile, 'musician');
});

test('тональность списка не трогает библиотеку', () => {
  mem.clear();
  Store.load();
  const song = Store.addSong({ title: 'Песня', key: 'Am', currentKey: 'Am', capo: 0, tempo: 72, body: '[Припев]\nСлава' });
  const set = Store.addSet('Воскресное');
  Store.addToSet(set.id, song.id);
  Store.updateSetItem(set.id, song.id, { key: 'Gm', capo: 3, note: 'Переход без паузы' });
  assert.strictEqual(Store.getSong(song.id).currentKey, 'Am');
  assert.deepStrictEqual(Store.getSetItem(set.id, song.id), { key: 'Gm', capo: 3, note: 'Переход без паузы' });
  Store.removeFromSet(set.id, song.id);
  assert.deepStrictEqual(Store.getSetItem(set.id, song.id), {});
});

test('экспорт/импорт библиотеки сохраняет items списка', () => {
  const data = JSON.parse(Store.exportData());
  assert.ok(Array.isArray(data.songs));
  const song = Store.get().songs[0];
  const set = Store.addSet('Вечернее');
  Store.addToSet(set.id, song.id);
  Store.updateSetItem(set.id, song.id, { key: 'Em' });
  const exported = JSON.parse(Store.exportData());
  const found = exported.sets.find(s => s.name === 'Вечернее');
  assert.strictEqual(found.items[song.id].key, 'Em');
});

test('share v2 round-trip: тональность списка, аранжировка, подсказки', async () => {
  const song = {
    title: 'Слава Тебе', author: '', key: 'Am', currentKey: 'Am', capo: 0, tempo: 72,
    timeSig: '6/8', body: '[Припев]\nСлава', tags: ['поклонение'],
    arrangements: [{ id: 'a1', name: 'Воскресная', steps: [{ s: 0, t: 'Припев', rep: 2, note: 'Все вместе' }] }],
    mainArr: 'a1',
    lineCues: [{ s: 0, t: 'Припев', l: 0, k: 'quiet', bars: 2 }]
  };
  const payload = SetShare.buildPayload('Воскресное', [{ song, item: { key: 'Gm', capo: 3, note: 'Без паузы' } }]);
  const token = await SetShare.encode(payload);
  const back = await SetShare.decode(token);
  assert.strictEqual(back.n, 'Воскресное');
  assert.strictEqual(back.s[0].key, 'Am');
  assert.strictEqual(back.s[0].currentKey, 'Gm');
  assert.strictEqual(back.s[0].capo, 3);
  assert.strictEqual(back.s[0].setNote, 'Без паузы');
  assert.strictEqual(back.s[0].arrangements[0].steps[0].note, 'Все вместе');
  assert.strictEqual(back.s[0].lineCues[0].k, 'quiet');
});

test('share v1 старая ссылка открывается', async () => {
  const old = { v: 1, n: 'Старый список', s: [{ t: 'Песня', a: '', k: 'G', b: '[Куплет]\nСтрока', g: [] }] };
  const token = await SetShare.encode(old);
  const back = await SetShare.decode(token);
  assert.strictEqual(back.s[0].title, 'Песня');
  assert.strictEqual(back.s[0].currentKey, 'G');
  assert.deepStrictEqual(back.s[0].arrangements, []);
});

test('примеры песен v1.2.32: добавляются один раз, без дублей, заметка и капо на месте', () => {
  mem.clear();
  Store.load();
  const before = Store.get().songs.length;
  assert.strictEqual(Store.addDemoSongs(), 3);
  assert.strictEqual(Store.get().songs.length, before + 3);
  assert.strictEqual(Store.addDemoSongs(), 0, 'повторное добавление не создаёт дублей');
  assert.strictEqual(Store.get().songs.length, before + 3);
  const demo = Store.get().songs.filter(s => s.author === 'Пюпитр' && s.title !== 'Пример песни');
  assert.deepStrictEqual(demo.map(s => s.title).sort(), ['Пасхальная песнь', 'Свет утра', 'Ты рядом']);
  const ty = demo.find(s => s.title === 'Ты рядом');
  assert.strictEqual(ty.capo, 2);
  assert.ok(ty.strum.includes('↓'));
  assert.ok(ty.notes.includes('каподастр'), 'note из v1.2.32 складывается в notes');
  const pasha = demo.find(s => s.title === 'Пасхальная песнь');
  assert.ok(pasha.body.includes('e|--0--2--3--2--|'), 'табы сохранены');
});
