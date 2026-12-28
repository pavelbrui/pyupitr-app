'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

for (const f of ['chords.js', 'parser.js']) {
  vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), { filename: f });
}
const Parser = globalThis.Parser;

test('секции RU/UA/PL/EN', () => {
  const cases = [
    ['Куплет 1', 'Куплет 1'], ['Припев', 'Припев'], ['Бридж', 'Бридж'],
    ['Приспів', 'Приспів'], ['Вступ', 'Вступ'], ['Програш', 'Програш'],
    ['Передприспів', 'Передприспів'], ['Закінчення', 'Закінчення'],
    ['Zwrotka 1', 'Zwrotka 1'], ['Refren', 'Refren'], ['Przedrefren', 'Przedrefren'],
    ['Wstęp', 'Wstęp'], ['Wstep', 'Wstep'], ['Mostek', 'Mostek'], ['Zakończenie', 'Zakończenie'],
    ['Verse 1', 'Verse 1'], ['Chorus', 'Chorus'], ['Pre-Chorus', 'Pre-Chorus'], ['Bridge', 'Bridge']
  ];
  for (const [input, title] of cases) {
    const info = Parser.sectionInfo(input);
    assert.ok(info, input);
    assert.strictEqual(info.title, title, input);
  }
  assert.strictEqual(Parser.sectionInfo('Обычная строка текста песни'), null);
  assert.strictEqual(Parser.sectionInfo('Слава Тебе во веки'), null);
});

test('номер с буквой и повтор 2x', () => {
  assert.strictEqual(Parser.sectionInfo('Куплет 1а').title, 'Куплет 1а');
  assert.strictEqual(Parser.sectionInfo('Verse 1a').title, 'Verse 1a');
  const rep = Parser.sectionInfo('Припев 2x');
  assert.strictEqual(rep.title, 'Припев');
  assert.strictEqual(rep.repeat, 2);
  const num = Parser.sectionInfo('Куплет 2');
  assert.strictEqual(num.title, 'Куплет 2');
  assert.strictEqual(num.repeat, 1);
  assert.strictEqual(Parser.sectionInfo('[Припев] (2 раза)').repeat, 2);
});

test('аккорды над строкой и ChordPro inline', () => {
  const body = Parser.parseBody('[Куплет 1]\nAm          F\nСтрока первая моя,\n\n[Припев]\n[C]Слава [G]Тебе');
  assert.strictEqual(body.sections.length, 2);
  assert.strictEqual(body.sections[0].title, 'Куплет 1');
  const pair = body.blocks.find(b => b.type === 'pair');
  assert.ok(pair.chords.includes('Am'));
  assert.strictEqual(Parser.plainText(body.blocks, false).includes('Слава Тебе'), true);
});

test('составная мета-шапка', () => {
  const a = Parser.prepareImport('Песня\n\nТональность: Am (капо 2)\n\n[Куплет]\nAm\nСтрока');
  assert.strictEqual(a.meta.key, 'Am');
  assert.strictEqual(a.meta.capo, '2');
  assert.ok(!a.text.includes('Тональность'));
  const b = Parser.prepareImport('Key: G, Capo 3, BPM 72\n\n[Verse]\nG\nLine');
  assert.strictEqual(b.meta.key, 'G');
  assert.strictEqual(b.meta.capo, '3');
  assert.strictEqual(b.meta.tempo, '72');
  const c = Parser.prepareImport('Темп: 72, размер 6/8\n\n[Куплет]\nAm\nСтрока');
  assert.strictEqual(c.meta.tempo, '72');
  assert.strictEqual(c.meta.timeSig, '6/8');
  const d = Parser.prepareImport('BPM: 76\n\n[Куплет]\nAm\nСтрока');
  assert.strictEqual(d.meta.tempo, '76');
  // Обычное предложение с ключевым словом не съедается.
  const e = Parser.prepareImport('[Куплет]\nAm\nТемп нашей жизни не важен, когда Ты рядом');
  assert.ok(e.text.includes('Темп нашей жизни'));
});

test('ChordPro директивы с размером', () => {
  const r = Parser.prepareImport('{title: Песня}\n{key: Am}\n{tempo: 72}\n{time: 6/8}\n{start_of_chorus}\n[C]Слава\n{end_of_chorus}');
  assert.strictEqual(r.title, 'Песня');
  assert.strictEqual(r.meta.key, 'Am');
  assert.strictEqual(r.meta.timeSig, '6/8');
  assert.ok(r.text.includes('[Припев]'));
});

test('грязная вставка: HTML, мусор, украинские секции', () => {
  const raw = '<div>Аккорды песни «Слава» — site.ru</div><br>Смотреть видео<br>' +
    '[Вступ]<br>Am&nbsp;&nbsp;F<br><br>[Приспів]<br>F&nbsp;&nbsp;G<br>Слава, слава Тобі';
  const r = Parser.prepareImport(raw);
  assert.ok(!r.text.includes('Смотреть видео'));
  const body = Parser.parseBody(r.text);
  assert.deepStrictEqual(body.sections.map(s => s.title), ['Вступ', 'Приспів']);
});

test('H/B нотация: смешанная — русская', () => {
  const r = Parser.prepareImport('[Куплет]\nHm          B\nСтрока моя здесь');
  assert.strictEqual(r.stats.mixed, true);
  assert.strictEqual(r.stats.notation, 'ru');
  assert.strictEqual(Parser.inferKey(Parser.parseBody('[Куплет]\nHm\nСтрока').blocks), 'Hm');
});

test('табы не становятся словами', () => {
  const body = Parser.parseBody('[Вступление]\ne|--0--2--3--0--|\nB|--1--1--1--1--|');
  assert.ok(body.blocks.some(b => b.type === 'tabs'));
  assert.strictEqual(Parser.plainText(body.blocks, false).trim(), '');
});
