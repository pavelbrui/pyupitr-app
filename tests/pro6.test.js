/* Тесты генератора ProPresenter .pro6 (js/pro6.js).
   Запуск: node --test tests/pro6.test.js — без зависимостей.
   Официальной схемы .pro6 нет, поэтому тесты фиксируют структуру по реальным
   файлам/открытым парсерам (research-propresenter-infra.md, блок 1) и грабли
   пустого импорта: баланс тегов, уникальные UUID, enabled=true, совпадение
   PlainText ↔ RTF, кириллица/диакритика только через \uN? в ASCII-RTF. */
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const Pro6 = require('../js/pro6.js');

/* ---------- помощники ---------- */

// Базовая проверка well-formed: баланс тегов (без полноценного XML-парсера)
// и отсутствие сырого & вне сущностей.
function assertWellFormed(xml) {
  assert.ok(!/&(?!(amp|lt|gt|quot);)/.test(xml), 'сырой & в XML');
  const stack = [];
  const tagRe = /<(\/?)([A-Za-z][\w.-]*)((?:\s+[\w.-]+="[^"]*")*)\s*(\/?)>/g;
  let m;
  let matched = 0;
  while ((m = tagRe.exec(xml)) !== null) {
    matched += m[0].length;
    const [, closing, name, , selfClosing] = m;
    if (selfClosing) continue;
    if (closing) {
      assert.equal(stack.pop(), name, 'несбалансированный тег </' + name + '>');
    } else {
      stack.push(name);
    }
  }
  assert.deepEqual(stack, [], 'незакрытые теги: ' + stack.join(', '));
  // Весь текст вне тегов — только base64 и пробелы: открытого текста песен в XML нет.
  const outside = xml.replace(/<\?xml[^>]*\?>/, '').replace(tagRe, '');
  assert.ok(/^[A-Za-z0-9+/=\s]*$/.test(outside), 'вне тегов что-то кроме base64/пробелов');
  return matched;
}

function groupNames(xml) {
  return [...xml.matchAll(/<RVSlideGrouping name="([^"]*)"/g)].map(m => m[1]);
}

function plainTexts(xml) {
  return [...xml.matchAll(/<NSString rvXMLIvarName="PlainText">([^<]*)<\/NSString>/g)]
    .map(m => Buffer.from(m[1], 'base64').toString('utf8'));
}

function rtfTexts(xml) {
  return [...xml.matchAll(/<NSString rvXMLIvarName="RTFData">([^<]*)<\/NSString>/g)]
    .map(m => Buffer.from(m[1], 'base64').toString('ascii'));
}

const SONG = {
  title: 'Слава Тебе',
  author: 'Автор Песни',
  ccliNumber: '1234567',
  groups: [
    { name: 'Куплет 1', slides: ['Слава Тебе\nГосподь мой', 'Ты достоин\nвсей хвалы'] },
    { name: 'Припев', slides: ['Аллилуйя, аллилуйя'] },
    { name: 'Куплет 2', slides: ['Zażółć gęślą jaźń\nŚwięty, święty'] },
    { name: 'Припев', slides: ['Аллилуйя, аллилуйя'] },
    { name: 'Бридж', slides: ['Мостовая часть'] }
  ]
};

/* ---------- groupNameFor ---------- */

test('groupNameFor: RU/UA/PL/EN → стандартные имена, номер сохраняется', () => {
  const cases = [
    // Русский
    ['Куплет 1', 'Verse 1'], ['Куплет 2', 'Verse 2'], ['куплет', 'Verse'],
    ['Припев', 'Chorus'], ['Предприпев', 'Pre-Chorus'], ['Бридж', 'Bridge'],
    ['Вступление', 'Intro'], ['Проигрыш', 'Interlude'], ['Концовка', 'Ending'],
    ['Финал', 'Ending'], ['Кода', 'Tag'], ['Соло', 'Solo'],
    // Украинский
    ['Приспів', 'Chorus'], ['Міст', 'Bridge'], ['Вступ', 'Intro'],
    ['Програш', 'Interlude'], ['Закінчення', 'Ending'],
    // Польский
    ['Zwrotka 1', 'Verse 1'], ['Zwrotka 3', 'Verse 3'], ['Refren', 'Chorus'],
    ['Przedrefren', 'Pre-Chorus'], ['Mostek', 'Bridge'], ['Wstęp', 'Intro'],
    ['Zakończenie', 'Ending'],
    // Английский (уже стандартное — как есть)
    ['Verse 1', 'Verse 1'], ['Chorus', 'Chorus'], ['Pre-Chorus', 'Pre-Chorus'],
    ['Bridge', 'Bridge'], ['Intro', 'Intro'], ['Interlude', 'Interlude'],
    ['Outro', 'Ending'], ['Tag', 'Tag'], ['Solo', 'Solo'],
    // Оформление заголовка не мешает
    ['[Куплет 2]', 'Verse 2'], ['Припев:', 'Chorus'], ['  Бридж  ', 'Bridge']
  ];
  for (const [input, expected] of cases) {
    assert.equal(Pro6.groupNameFor(input), expected, JSON.stringify(input));
  }
});

test('groupNameFor: неизвестное — исходный заголовок как есть (обрезанный)', () => {
  assert.equal(Pro6.groupNameFor('Молитва'), 'Молитва');
  assert.equal(Pro6.groupNameFor('  Речитатив 2 '), 'Речитатив 2');
  assert.equal(Pro6.groupNameFor(''), '');
  assert.equal(Pro6.groupNameFor(null), '');
  assert.equal(Pro6.groupNameFor(undefined), '');
});

/* ---------- escapeXml / rtfForText ---------- */

test('escapeXml: & < > "', () => {
  assert.equal(Pro6.escapeXml('A & B <C> "D"'), 'A &amp; B &lt;C&gt; &quot;D&quot;');
  assert.equal(Pro6.escapeXml(null), '');
});

test('rtfForText: чисто ASCII, кириллица и диакритика только через \\uN?', () => {
  const rtf = Pro6.rtfForText('Слава Тебе\nГосподь');
  assert.ok(/^[\x00-\x7f]*$/.test(rtf), 'RTF не ASCII');
  assert.ok(rtf.startsWith('{\\rtf1\\ansi\\ansicpg1251\\deff0'), 'заголовок RTF');
  assert.ok(rtf.includes('\\fcharset204'), 'кириллический charset шрифта');
  assert.ok(rtf.includes('\\fs96'), 'размер 48 pt');
  assert.ok(rtf.includes('\\qc'), 'выравнивание по центру');
  // С = U+0421 = 1057, Г = U+0413 = 1043
  assert.ok(rtf.includes('\\u1057?'), 'С через \\u1057?');
  assert.ok(rtf.includes('\\u1043?'), 'Г через \\u1043?');
  assert.ok(rtf.includes('\\par'), 'строки разделены \\par');
  assert.ok(rtf.endsWith('}'));

  const pl = Pro6.rtfForText('Święty');
  assert.ok(/^[\x00-\x7f]*$/.test(pl));
  assert.ok(pl.includes('\\u346?'), 'Ś = U+015A = 346');
  assert.ok(pl.includes('\\u281?'), 'ę = U+0119 = 281');
});

test('rtfForText: эскейп служебных символов RTF \\ { }', () => {
  const rtf = Pro6.rtfForText('a\\b {c}');
  assert.ok(rtf.includes('a\\\\b \\{c\\}'), rtf);
});

/* ---------- buildPresentation ---------- */

test('buildPresentation: well-formed, корень 1920×1080, CCLI-атрибуты', () => {
  const xml = Pro6.buildPresentation(SONG);
  assertWellFormed(xml);
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(xml.includes('<RVPresentationDocument'));
  assert.ok(xml.includes('width="1920"'));
  assert.ok(xml.includes('height="1080"'));
  assert.ok(xml.includes('CCLISongTitle="Слава Тебе"'));
  assert.ok(xml.includes('CCLIAuthor="Автор Песни"'));
  assert.ok(xml.includes('CCLISongNumber="1234567"'));
  // Arrangement не генерируем — группы уже в порядке исполнения.
  assert.ok(!xml.includes('arrangements'));
  assert.ok(!xml.includes('RVArrangement'));
});

test('buildPresentation: группы Verse/Chorus/Bridge в порядке исполнения, повтор — отдельная группа', () => {
  const xml = Pro6.buildPresentation(SONG);
  assert.deepEqual(groupNames(xml),
    ['Verse 1', 'Chorus', 'Verse 2', 'Chorus', 'Bridge']);
});

test('buildPresentation: горячие клавиши по типу группы и номеру куплета', () => {
  const xml = Pro6.buildPresentation(SONG);
  const keys = [...xml.matchAll(/<RVSlideGrouping name="([^"]*)" color="[^"]*" hotKey="([^"]*)"/g)]
    .map(m => [m[1], m[2]]);
  assert.deepEqual(keys, [
    ['Verse 1', 'A'], ['Chorus', 'C'], ['Verse 2', 'S'], ['Chorus', 'C'], ['Bridge', 'B']
  ]);
});

test('buildPresentation: UUID уникальны и в формате v4, слайды enabled=true', () => {
  const xml = Pro6.buildPresentation(SONG);
  const uuids = [...xml.matchAll(/uuid="([^"]+)"/g)].map(m => m[1]);
  // 5 групп + 6 слайдов
  assert.equal(uuids.length, 11);
  assert.equal(new Set(uuids).size, uuids.length, 'дубли UUID');
  for (const u of uuids) {
    assert.match(u, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  }
  const slides = [...xml.matchAll(/<RVDisplaySlide [^>]*>/g)].map(m => m[0]);
  assert.equal(slides.length, 6);
  for (const s of slides) assert.ok(s.includes('enabled="true"'), s);
  // Служебный пустой cues-массив не выкидываем (парсер может его ждать).
  assert.equal([...xml.matchAll(/<array rvXMLIvarName="cues"\/>/g)].length, 6);
});

test('buildPresentation: PlainText декодируется в исходный текст (кириллица + польская диакритика)', () => {
  const xml = Pro6.buildPresentation(SONG);
  assert.deepEqual(plainTexts(xml), [
    'Слава Тебе\nГосподь мой',
    'Ты достоин\nвсей хвалы',
    'Аллилуйя, аллилуйя',
    'Zażółć gęślą jaźń\nŚwięty, święty',
    'Аллилуйя, аллилуйя',
    'Мостовая часть'
  ]);
});

test('buildPresentation: RTFData — ASCII RTF из того же текста, что PlainText', () => {
  const xml = Pro6.buildPresentation(SONG);
  const rtfs = rtfTexts(xml);
  assert.equal(rtfs.length, 6);
  for (const rtf of rtfs) {
    assert.ok(/^[\x00-\x7f]*$/.test(rtf), 'RTF не ASCII: ' + rtf);
    assert.ok(rtf.includes('\\fcharset204'));
  }
  // Первый слайд: «Слава» начинается с \u1057? (\u1057 = С), две строки — два \par.
  assert.ok(rtfs[0].includes('\\u1057?'));
  assert.equal([...rtfs[0].matchAll(/\\par(?![a-z])/g)].length, 2);
  // Польский слайд: ż = U+017C = 380, ą = U+0105 = 261.
  assert.ok(rtfs[3].includes('\\u380?'));
  assert.ok(rtfs[3].includes('\\u261?'));
});

test('buildPresentation: спецсимволы в названии/авторе/группе эскейпятся', () => {
  const xml = Pro6.buildPresentation({
    title: 'Песня & <Друзья> "Live"',
    author: 'A & B',
    ccliNumber: '',
    groups: [{ name: 'Молитва & <тихо>', slides: ['Текст & <слайд>'] }]
  });
  assertWellFormed(xml);
  assert.ok(xml.includes('CCLISongTitle="Песня &amp; &lt;Друзья&gt; &quot;Live&quot;"'));
  assert.ok(xml.includes('CCLIAuthor="A &amp; B"'));
  assert.deepEqual(groupNames(xml), ['Молитва &amp; &lt;тихо&gt;']);
  // Текст слайда — в base64, спецсимволы внутри не ломают XML и возвращаются как есть.
  assert.deepEqual(plainTexts(xml), ['Текст & <слайд>']);
});

test('buildPresentation: пустые слайды и группы пропускаются', () => {
  const xml = Pro6.buildPresentation({
    title: 'Тест',
    groups: [
      { name: 'Куплет 1', slides: ['', '   ', '\n\n', 'Единственный слайд', ''] },
      { name: 'Припев', slides: [] },
      { name: 'Бридж', slides: ['', '  '] },
      { name: 'Припев', slides: ['Припев есть'] }
    ]
  });
  assertWellFormed(xml);
  assert.deepEqual(groupNames(xml), ['Verse 1', 'Chorus']);
  assert.deepEqual(plainTexts(xml), ['Единственный слайд', 'Припев есть']);
});

test('buildPresentation: пустая песня — валидный документ без групп', () => {
  for (const input of [{}, { groups: [] }, null, undefined]) {
    const xml = Pro6.buildPresentation(input);
    assertWellFormed(xml);
    assert.deepEqual(groupNames(xml), []);
  }
});
