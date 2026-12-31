/* Пюпитр — настройки приложения: профили чтения (обычный, вокалист, музыкант, барабанщик, бас) и шторка «Настройки».
   Наружу — window.SettingsUI (PROFILES, PROFILE_DEFAULTS, profileName, applyProfile, openSettings).
   Зависимости из app.js (хелперы UI, Store, S, тема, громкости пэда и метронома) подставляются через bind(). */
(function (global) {
  'use strict';

  // ============================================================ зависимости (bind из app.js)
  let $, h, icon, toast, openDialog, closeDialog, Store, S, applyTheme, padVolume, applyPadVolume, metVolume;
  function bind(d) {
    $ = d.$; h = d.h; icon = d.icon; toast = d.toast; openDialog = d.openDialog; closeDialog = d.closeDialog;
    Store = d.Store; S = d.S; applyTheme = d.applyTheme; padVolume = d.padVolume; applyPadVolume = d.applyPadVolume; metVolume = d.metVolume;
  }

  // ============================================================ настройки
  // Спокойные группы строк (как в системных настройках): подпись и короткая
  // подсказка слева, переключатель справа; широкие переключатели — на всю строку.
  // ============================================================ профили чтения
  // Профиль — набор значений по умолчанию (режим, шрифт, подсказки). Выбор профиля применяет их к настройкам,
  // дальше каждую настройку можно поменять вручную; выбор профиля ничего не блокирует.
  const PROFILES = [
    ['universal', 'Обычный', 'Слова, обычный шрифт, подсказки'],
    ['vocal', 'Вокалист', 'Только слова, крупнее, без подсказок'],
    ['musician', 'Музыкант', 'Аккорды и слова, подсказки'],
    ['drums', 'Барабанщик', 'Слова, подсказки, метроном под рукой'],
    ['bass', 'Бас', 'Аккорды и слова; партия «Бас», если она есть']
  ];
  const PROFILE_DEFAULTS = {
    universal: { mode: 'words', wordsFont: 30, chordFont: 19, showCues: true, showSections: true, perPage: 'auto', autoscroll: 2 },
    vocal: { mode: 'words', wordsFont: 38, chordFont: 19, showCues: false, showSections: true, perPage: 'auto', autoscroll: 2 },
    musician: { mode: 'chords', wordsFont: 30, chordFont: 19, showCues: true, showSections: true, perPage: 'auto', autoscroll: 2 },
    drums: { mode: 'words', wordsFont: 34, chordFont: 19, showCues: true, showSections: true, perPage: 'auto', autoscroll: 2 },
    bass: { mode: 'chords', wordsFont: 30, chordFont: 19, showCues: true, showSections: true, perPage: 'auto', autoscroll: 2 }
  };
  function profileName(id) { const p = PROFILES.find(x => x[0] === id); return p ? p[1] : PROFILES[0][1]; }
  function applyProfile(id) {
    const d = PROFILE_DEFAULTS[id];
    if (!d) return false;
    const s = S();
    s.profile = id;
    Object.assign(s, d);
    Store.saveNow();
    return true;
  }
  function openSettings(keepScroll) {
    const s = S();
    const rebuild = () => {
      const d = $('#dialog');
      const top = d ? d.scrollTop : 0;
      closeDialog();
      openSettings(top);
    };
    const seg = (options, value, onPick, cls) => h('div', { class: 'seg' + (cls ? ' ' + cls : '') }, options.map(([val, label]) =>
      h('button', { type: 'button', class: String(val) === String(value) ? 'on' : '', onclick: () => { onPick(val); rebuild(); } }, label)));
    const stepper = (value, min, max, step, onChange, fmt) => h('div', { class: 'pill-group' },
      h('button', { type: 'button', class: 'pill', 'aria-label': 'Меньше', onclick: () => { onChange(Math.max(min, value - step)); rebuild(); } }, '−'),
      h('button', { type: 'button', class: 'pill val' }, fmt ? fmt(value) : String(value)),
      h('button', { type: 'button', class: 'pill', 'aria-label': 'Больше', onclick: () => { onChange(Math.min(max, value + step)); rebuild(); } }, '+')
    );
    const row = (label, control, opts) => {
      opts = opts || {};
      return h('div', { class: 'set-card' + (opts.wide ? ' wide' : '') },
        h('div', { class: 'sc-head' },
          h('div', { class: 'sc-label' }, label),
          opts.hint ? h('div', { class: 'sc-hint' }, opts.hint) : null),
        h('div', { class: 'sc-ctl' }, control));
    };
    const group = (title, rows) => h('div', { class: 'set-group' },
      h('div', { class: 'set-sec' }, title),
      h('div', { class: 'set-rows' }, rows));

    openDialog('Настройки', [
      h('div', { class: 'set-group' },
        h('div', { class: 'set-sec' }, 'Профиль'),
        h('div', { class: 'prof-list' }, PROFILES.map(([id, name, hint]) => {
          const on = (s.profile || 'universal') === id;
          return h('button', { type: 'button', class: 'prof-opt' + (on ? ' on' : ''), 'data-profile': id, 'aria-pressed': on ? 'true' : 'false', onclick: () => { if (applyProfile(id)) { rebuild(); toast('Профиль: ' + profileName(id)); } } },
            h('span', { class: 'po-main' }, h('b', null, name), h('span', null, hint)),
            h('span', { class: 'po-mark' }, on ? icon('check') : null));
        })),
        h('div', { class: 'prof-note' }, 'Профиль задаёт значения по умолчанию — режим, шрифт и подсказки. Всё можно поменять ниже.')
      ),
      group('Оформление', [
        row('Тема', seg([['night', 'Тёмная'], ['day', 'Светлая']], s.theme, v => { s.theme = v; Store.saveNow(); applyTheme(); }),
          { hint: 'Тёмная — для сцены, светлая — как бумага' }),
        row('Язык', seg([['ru', 'Русский']], s.lang || 'ru', v => { s.lang = v; Store.saveNow(); }),
          { hint: 'Пока только русский' })
      ]),
      group('Чтение', [
        row('Показывать аккорды', seg([['words', 'Слова'], ['chords', 'Аккорды']], s.mode, v => { s.mode = v; Store.saveNow(); }),
          { hint: 'Что открывать первым' }),
        row('Буква B', seg([['ru', 'си-бемоль'], ['en', 'си']], s.bLetter === 'en' ? 'en' : 'ru', v => { s.bLetter = v; Store.saveNow(); }),
          { wide: true, hint: 'Русская нотация: B = си-бемоль, H = си. Английская: B = си. Если в тексте есть и B, и H — всегда русская' }),
        row('Вид аккордов', seg([[false, 'Буквами'], [true, 'Ступенями']], !!s.chordDeg, v => { s.chordDeg = !!v; Store.saveNow(); }),
          { wide: true, hint: 'Ступени (Nashville): 1, 4, 5, 6m… вместо букв — относительно тональности песни. Нужна указанная тональность' }),
        row('Куплетов на экране', seg([[1, '1'], [2, '2'], [3, '3'], ['auto', 'Авто']], s.perPage, v => { s.perPage = v === 'auto' ? 'auto' : Number(v); Store.saveNow(); }),
          { wide: true, hint: 'Сколько куплетов показывать на одной странице слов' }),
        row('Авто-переход', seg([[0, 'Выкл'], [10, '10 с'], [20, '20 с'], [30, '30 с']], Number(s.autoNext) || 0, v => { s.autoNext = Number(v) || 0; Store.saveNow(); }),
          { wide: true, hint: 'Сам перелистывает страницы слов; в конце списка «Служение» — следующая песня' }),
        row('Шрифт слов', stepper(s.wordsFont, 18, 72, 2, v => { s.wordsFont = v; Store.saveNow(); }),
          { hint: 'Размер на экране песни' }),
        row('Шрифт аккордов', stepper(s.chordFont, 13, 34, 1, v => { s.chordFont = v; Store.saveNow(); }),
          { hint: 'В режиме «Аккорды»' }),
        row('Скорость прокрутки', stepper(s.autoscroll, 1, 6, 1, v => { s.autoscroll = v; Store.saveNow(); }, v => '×' + v),
          { hint: 'Автопрокрутка в «Аккордах»' })
      ]),
      group('Подсказки', [
        row('Названия секций', seg([[true, 'Показывать'], [false, 'Скрыть']], s.showSections, v => { s.showSections = v; Store.saveNow(); }),
          { wide: true, hint: 'Показывать в песне заголовки «Куплет», «Припев»…' }),
        row('Подсказки', seg([[true, 'Показывать'], [false, 'Скрыть']], s.showCues !== false, v => { s.showCues = v; Store.saveNow(); }),
          { wide: true, hint: 'Заметки к шагам и метки строк — в «Словах», «Аккордах» и на сцене' })
      ]),
      group('Звук', [
        row('Громкость пэда', stepper(Math.round(padVolume() * 100), 0, 100, 10, v => { s.padVolume = v; Store.saveNow(); applyPadVolume(); }),
          { hint: 'Тихий аккорд тоники под песню — кнопка «Звук» на экране песни' })
        ,
        row('Громкость метронома', stepper(Math.round(metVolume() * 100), 0, 100, 10, v => { s.metVolume = v; Store.saveNow(); }),
          { hint: 'Щелчки метронома — кнопка «Звук» на экране песни' })
      ]),
      h('div', { class: 'dialog-row' }, h('button', { class: 'btn primary', onclick: closeDialog }, 'Готово'))
    ]);
    if (keepScroll) { const d = $('#dialog'); if (d) d.scrollTop = keepScroll; }
  }

  // ============================================================ наружу
  const api = { bind: bind, PROFILES: PROFILES, PROFILE_DEFAULTS: PROFILE_DEFAULTS, profileName: profileName, applyProfile: applyProfile, openSettings: openSettings };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (global) global.SettingsUI = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
