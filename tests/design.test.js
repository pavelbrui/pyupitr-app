// Дизайн-правила v1.4: версия согласована, в интерфейсе нет жаргона
// и эмодзи-иконок, ключевые нативные паттерны на месте. См. docs/DESIGN.md.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');

test('версия приложения и service worker согласованы (1.4.0)', () => {
  assert.ok(sw.includes("pyupitr-v1.4.0"), 'sw.js версия');
  assert.ok(app.includes('Версия 1.4.0'), 'экран «О приложении»');
  // 1.3.0/1.2.25 остаются только в списке «Что нового», не как текущая версия.
  assert.ok(!sw.includes('1.3.0') && !app.includes("menuRow('info', 'О приложении', 'Версия 1.3.0'"), 'текущая версия не старая');
});

test('в подписях интерфейса нет жаргона override/cues/roadmap', () => {
  // Ищем только пользовательские строки в кавычках, не имена функций/переменных.
  const strings = app.match(/'[^'\n]{2,}'/g) || [];
  const bad = strings.filter(s => /\b(override|cues|roadmap)\b/i.test(s) && s !== "'roadmap'");
  assert.deepStrictEqual(bad, []);
});

test('нет плавающей кнопки-дубля и меню-дубля на главной', () => {
  assert.ok(!app.includes("class: 'fab'"), 'FAB убрана: «Добавить» уже во вкладках');
  assert.ok(!app.includes('openHomeMenu'), 'меню «⋯» главной убрано в настройки');
});

test('нативные паттерны: переключатели, шторка, онбординг, выход со сцены', () => {
  assert.ok(app.includes('function switchBtn'), 'переключатель да/нет');
  assert.ok(app.includes('confirmCloseStage'), 'осознанный выход со сцены');
  assert.ok(app.includes('maybeOnboard'), 'первый запуск с выбором роли');
  assert.ok(app.includes('openFilterSheet'), 'сортировка и темы одной шторкой');
  assert.ok(app.includes('openSongTools'), 'инструменты песни в шторке');
  assert.ok(app.includes('openStageTools'), 'инструменты сцены в шторке');
  assert.ok(app.includes("v: '1.4.0'") && app.includes('whatsNewSeen'), '«Что нового» с точкой на настройках (main 90dba94)');
});

test('тапы и доступность в CSS', () => {
  assert.ok(css.includes(':focus-visible'), 'видимый фокус');
  assert.ok(css.includes('prefers-reduced-motion'), 'reduced motion');
  assert.ok(css.includes('--tap: 44px'), 'токен минимального тапа');
  assert.ok(css.includes('.switch'), 'стили переключателя');
  const zOf = (selector) => {
    const block = css.match(new RegExp(selector.replace('#', '#') + ' \\{[^}]*z-index: (\\d+)'));
    return block ? Number(block[1]) : null;
  };
  assert.ok(zOf('#overlay') > zOf('#stage'), 'шторка поверх сцены, иначе её зоны перехватывают тапы');
});
