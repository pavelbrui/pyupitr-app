/* Пюпитр — генератор презентации ProPresenter в формате .pro6 (XML эпохи ProPresenter 6).
 *
 * ЧЕСТНО ПРО ФОРМАТ: официальной опубликованной схемы .pro6 у Renewed Vision нет.
 * Структура ниже собрана по реальным файлам ProPresenter 6 и открытым парсерам/
 * конвертерам (см. research-propresenter-infra.md, блок 1), а не по спецификации.
 * Поэтому сгенерированный файл ОБЯЗАТЕЛЬНО нужно проверить импортом в той версии
 * ProPresenter, которой пользуется команда (File → Import / перетаскивание в
 * библиотеку; ProPresenter 7+ конвертирует .pro6 в свой .pro). Если импорт даст
 * пустую презентацию — сравнивать разметку с файлом-шаблоном, созданным настоящим
 * ProPresenter, и править этот модуль под шаблон. Экспорт .txt (официальный
 * текстовый импорт с разделителем по абзацам) остаётся запасным путём и никуда
 * не девается.
 *
 * Решения генератора:
 * - Группы выкладываются в порядке исполнения, как переданы; повтор припева —
 *   отдельная группа с новым UUID. Arrangement НЕ генерируется: его разметка —
 *   самое шаблонозависимое место, а ссылка на несуществующий UUID — классическая
 *   причина «импортировалось, но пусто». Без arrangement ProPresenter идёт по
 *   группам в порядке следования в XML.
 * - Имена групп — стандартные английские (Verse 1 / Chorus / Bridge …): по ним
 *   ProPresenter узнаёт тип секции. Русские/украинские/польские заголовки секций
 *   переводятся через groupNameFor; неизвестный заголовок остаётся как есть.
 * - Текст слайда хранится дважды и из одного исходника: PlainText = base64(UTF-8),
 *   RTFData = base64(ASCII RTF). В RTF вся не-ASCII (кириллица, польская и
 *   украинская диакритика) пишется только \uN? — сырая кириллица и \'hh с
 *   кодовой страницей на macOS-стеке ProPresenter дают «кракозябры».
 * - Документ 1920×1080, текстовый блок целиком внутри кадра с полями, шрифт
 *   Arial (есть на Mac и Windows, полная кириллица), белый, по центру.
 * - Пустые слайды и группы без слайдов пропускаются; каждый UUID — новый v4.
 */
(function (global) {
  'use strict';

  /* ---------- Имена групп ---------- */

  // Заголовок секции (RU/UA/PL/EN, в нижнем регистре) → стандартное имя группы
  // ProPresenter. Номер («Куплет 2») отделяется до поиска и приклеивается обратно.
  const GROUP_NAMES = {
    // Куплет
    'куплет': 'Verse', 'купл': 'Verse', 'verse': 'Verse', 'zwrotka': 'Verse',
    // Припев
    'припев': 'Chorus', 'прип': 'Chorus', 'приспів': 'Chorus',
    'chorus': 'Chorus', 'refren': 'Chorus', 'refrain': 'Chorus',
    // Предприпев
    'предприпев': 'Pre-Chorus', 'пред-припев': 'Pre-Chorus', 'пре-припев': 'Pre-Chorus',
    'предприспів': 'Pre-Chorus', 'предхорус': 'Pre-Chorus', 'прехорус': 'Pre-Chorus',
    'pre-chorus': 'Pre-Chorus', 'prechorus': 'Pre-Chorus', 'pre chorus': 'Pre-Chorus',
    'przedrefren': 'Pre-Chorus',
    // Бридж
    'бридж': 'Bridge', 'міст': 'Bridge', 'мост': 'Bridge',
    'bridge': 'Bridge', 'mostek': 'Bridge',
    // Вступление
    'вступление': 'Intro', 'вступ': 'Intro', 'интро': 'Intro',
    'intro': 'Intro', 'wstęp': 'Intro',
    // Проигрыш
    'проигрыш': 'Interlude', 'програш': 'Interlude', 'interlude': 'Interlude',
    // Концовка
    'концовка': 'Ending', 'финал': 'Ending', 'закінчення': 'Ending',
    'zakończenie': 'Ending', 'outro': 'Ending', 'аутро': 'Ending',
    'ending': 'Ending', 'end': 'Ending',
    // Кода / тег
    'кода': 'Tag', 'тег': 'Tag', 'tag': 'Tag',
    // Соло
    'соло': 'Solo', 'solo': 'Solo'
  };

  // «Куплет 1» / «Verse 1» / «Zwrotka 1» → «Verse 1»; «Приспів» → «Chorus»;
  // неизвестное («Молитва») → исходный заголовок как есть (обрезанный).
  function groupNameFor(sectionTitle) {
    const raw = String(sectionTitle == null ? '' : sectionTitle)
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^[[(]+/, '')
      .replace(/[\]):.]+$/, '')
      .trim();
    if (!raw) return '';

    // Номер может стоять в конце («Куплет 2», «Куплет-2») или в начале («2 куплет»).
    let base = raw;
    let num = '';
    let m = raw.match(/^(.*?)[\s\-–—:.]*(\d+)$/);
    if (m && m[1].trim()) {
      base = m[1].trim();
      num = m[2];
    } else {
      m = raw.match(/^(\d+)[\s\-–—:.]+(.+)$/);
      if (m) {
        num = m[1];
        base = m[2].trim();
      }
    }

    const mapped = GROUP_NAMES[base.toLowerCase()];
    if (!mapped) return raw;
    return num ? mapped + ' ' + num : mapped;
  }

  /* ---------- Цвета и горячие клавиши по типу группы ---------- */

  // Цвета — строка компонент «R G B A» в диапазоне 0–1, как принято в .pro6.
  // Горячие клавиши: куплеты по домашнему ряду (Verse 1 = A, Verse 2 = S, …),
  // остальные — по первой букве/принятой практике (Chorus = C, Bridge = B …).
  const GROUP_STYLES = {
    'Verse':      { color: '0.2 0.4 0.9 1',    hotKeys: 'ASDFGHJKL' },
    'Chorus':     { color: '0.9 0.3 0.3 1',    hotKey: 'C' },
    'Pre-Chorus': { color: '0.95 0.55 0.15 1', hotKey: 'X' },
    'Bridge':     { color: '0.55 0.3 0.85 1',  hotKey: 'B' },
    'Intro':      { color: '0.1 0.7 0.7 1',    hotKey: 'I' },
    'Interlude':  { color: '0.35 0.55 0.75 1', hotKey: 'P' },
    'Ending':     { color: '0.25 0.6 0.35 1',  hotKey: 'Z' },
    'Tag':        { color: '0.9 0.45 0.7 1',   hotKey: 'N' },
    'Solo':       { color: '0.9 0.75 0.2 1',   hotKey: 'O' }
  };
  const UNKNOWN_STYLE = { color: '0.5 0.5 0.5 1', hotKey: '' };

  function styleForGroup(name) {
    const m = String(name).match(/^(.*?)(?:\s+(\d+))?$/);
    const base = m ? m[1] : String(name);
    const style = GROUP_STYLES[base];
    if (!style) return UNKNOWN_STYLE;
    if (style.hotKeys) {
      const n = m && m[2] ? parseInt(m[2], 10) : 1;
      const key = style.hotKeys[n - 1] || '';
      return { color: style.color, hotKey: key };
    }
    return style;
  }

  /* ---------- Служебное: XML, UUID, base64 ---------- */

  function escapeXml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function uuid() {
    const c = (typeof crypto !== 'undefined') ? crypto : null;
    if (c && typeof c.randomUUID === 'function') return c.randomUUID();
    const bytes = new Uint8Array(16);
    if (c && typeof c.getRandomValues === 'function') {
      c.getRandomValues(bytes);
    } else {
      for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    bytes[6] = (bytes[6] & 0x0f) | 0x40; // версия 4
    bytes[8] = (bytes[8] & 0x3f) | 0x80; // вариант RFC 4122
    const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
    return hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-' + hex.slice(12, 16) +
      '-' + hex.slice(16, 20) + '-' + hex.slice(20);
  }

  // base64 от UTF-8 байтов строки (в браузере и в Node одинаково).
  function base64Utf8(str) {
    const bytes = new TextEncoder().encode(str);
    if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
    let bin = '';
    const CHUNK = 0x8000;
    for (let i = 0; i < bytes.length; i += CHUNK) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
    }
    return btoa(bin);
  }

  /* ---------- RTF ---------- */

  // Одна строка текста → RTF: ASCII как есть, \ { } эскейпятся, всё остальное —
  // \uN? по UTF-16 кодовым единицам (суррогатные пары дают два \uN, как требует
  // RTF; N — знаковый 16-битный, поэтому коды > 32767 пишутся отрицательными).
  function rtfEscapeLine(line) {
    let out = '';
    for (let i = 0; i < line.length; i++) {
      const code = line.charCodeAt(i);
      const ch = line[i];
      if (ch === '\\' || ch === '{' || ch === '}') {
        out += '\\' + ch;
      } else if (ch === '\t') {
        out += '\\tab ';
      } else if (code >= 0x20 && code <= 0x7e) {
        out += ch;
      } else {
        out += '\\u' + (code > 32767 ? code - 65536 : code) + '?';
      }
    }
    return out;
  }

  // Текст слайда (строки через \n) → RTF-документ: белый Arial 48 pt (\fs96 —
  // полупункты) по центру (\qc), кириллический charset шрифта, строки — \par.
  // Результат чисто ASCII. Пробел после \fs96 — разделитель управляющего слова.
  function rtfForText(text) {
    const lines = String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n');
    const body = lines.map(rtfEscapeLine).join('\\par') + '\\par';
    return '{\\rtf1\\ansi\\ansicpg1251\\deff0' +
      '{\\fonttbl{\\f0\\fnil\\fcharset204 Arial;}}' +
      '{\\colortbl;\\red255\\green255\\blue255;}' +
      '\\pard\\qc\\cf1\\f0\\fs96 ' + body + '}';
  }

  /* ---------- Сборка презентации ---------- */

  // Нормализация текста слайда: переводы строк к \n, пустые строки по краям
  // убираются, внутреннее содержимое — как есть. Пустой слайд → ''.
  function normalizeSlide(text) {
    const lines = String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n');
    while (lines.length && !lines[0].trim()) lines.shift();
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    return lines.join('\n');
  }

  function slideXml(text, indent) {
    const plain = base64Utf8(text);
    const rtf = base64Utf8(rtfForText(text)); // RTF — ASCII, тот же путь кодирования
    return [
      indent + '<RVDisplaySlide label="" enabled="true" highlightColor="0 0 0 0"' +
        ' hotKey="" uuid="' + uuid() + '">',
      indent + '  <array rvXMLIvarName="cues"/>',
      indent + '  <array rvXMLIvarName="displayElements">',
      indent + '    <RVTextElement displayName="Text" fromTemplate="false"' +
        ' position="{100, 300, 1720, 480}" verticalAlignment="1">',
      indent + '      <NSString rvXMLIvarName="PlainText">' + plain + '</NSString>',
      indent + '      <NSString rvXMLIvarName="RTFData">' + rtf + '</NSString>',
      indent + '    </RVTextElement>',
      indent + '  </array>',
      indent + '</RVDisplaySlide>'
    ].join('\n');
  }

  // {title, author, ccliNumber, groups: [{name, slides: [текст слайда с \n]}]}
  // → строка XML .pro6. name — заголовок секции как в песне («Куплет 1»):
  // в файл пишется стандартное английское имя группы. Группы идут в переданном
  // порядке исполнения, повторы — отдельными группами; arrangement не пишется.
  function buildPresentation(song) {
    const input = song || {};
    const groupsIn = Array.isArray(input.groups) ? input.groups : [];

    const groupChunks = [];
    for (const group of groupsIn) {
      if (!group) continue;
      const slides = (Array.isArray(group.slides) ? group.slides : [])
        .map(normalizeSlide)
        .filter(text => text.trim());
      if (!slides.length) continue; // группа без слайдов в файл не попадает

      const name = groupNameFor(group.name) || 'Verse';
      const style = styleForGroup(name);
      groupChunks.push([
        '    <RVSlideGrouping name="' + escapeXml(name) + '"' +
          ' color="' + style.color + '" hotKey="' + style.hotKey + '"' +
          ' uuid="' + uuid() + '">',
        '      <array rvXMLIvarName="slides">',
        slides.map(text => slideXml(text, '        ')).join('\n'),
        '      </array>',
        '    </RVSlideGrouping>'
      ].join('\n'));
    }

    return [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<RVPresentationDocument versionNumber="600" width="1920" height="1080"' +
        ' backgroundColor="0 0 0 1" drawingBackgroundColor="false"' +
        ' CCLISongTitle="' + escapeXml(input.title) + '"' +
        ' CCLIAuthor="' + escapeXml(input.author) + '"' +
        ' CCLICopyrightYear="" CCLIPublisher=""' +
        ' CCLISongNumber="' + escapeXml(input.ccliNumber) + '"' +
        ' CCLILicenseNumber="">',
      '  <array rvXMLIvarName="groups">',
      groupChunks.join('\n'),
      '  </array>',
      '</RVPresentationDocument>',
      ''
    ].filter(line => line !== '').join('\n');
  }

  const Pro6 = { groupNameFor, buildPresentation, rtfForText, escapeXml };
  global.Pro6 = Pro6;
  if (typeof module !== 'undefined' && module.exports) module.exports = Pro6;
})(typeof window !== 'undefined' ? window : globalThis);
