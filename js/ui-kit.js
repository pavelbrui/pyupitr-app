/* Пюпитр — базовый набор интерфейса: DOM-хелперы ($, h, icon), тосты, скачивание файлов,
   русские даты и диалоги/шторки. Без зависимостей от состояния приложения.
   Наружу — window.UI; app.js и другие модули берут функции отсюда. */
(function (global) {
  'use strict';

  // ============================================================ утилиты
  const $ = (sel, root) => (root || document).querySelector(sel);

  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const k in attrs) {
        const v = attrs[k];
        if (v === null || v === undefined || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
        else if (k === 'dataset') Object.assign(el.dataset, v);
        else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
        else if (v === true) el.setAttribute(k, '');
        else el.setAttribute(k, v);
      }
    }
    for (const kid of kids.flat(Infinity)) {
      if (kid === null || kid === undefined || kid === false) continue;
      el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    }
    return el;
  }

  const ICONS = {
    back: '<path d="M15 18l-6-6 6-6"/>',
    more: '<circle cx="5" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.7" fill="currentColor" stroke="none"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20.5 20.5L16.5 16.5"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
    chevL: '<path d="M15 18l-6-6 6-6"/>',
    chevR: '<path d="M9 6l6 6-6 6"/>',
    chevU: '<path d="M6 15l6-6 6 6"/>',
    chevD: '<path d="M6 9l6 6 6-6"/>',
    music: '<path d="M9 18V5l10-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1.2" fill="currentColor" stroke="none"/><circle cx="3.5" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="3.5" cy="18" r="1.2" fill="currentColor" stroke="none"/>',
    edit: '<path d="M4 20h4L19.5 8.5l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
    trash: '<path d="M4 7h16M9.5 7V4h5v3M6.5 7l.9 13h9.2l.9-13"/>',
    printer: '<path d="M7 8V3.5h10V8"/><rect x="4" y="8" width="16" height="8" rx="2"/><path d="M7 14h10v6.5H7z"/>',
    download: '<path d="M12 4v11M7.5 11l4.5 4.5L16.5 11M5 20h14"/>',
    upload: '<path d="M12 16V5M7.5 9L12 4.5 16.5 9M5 20h14"/>',
    settings: '<path d="M4 7h8M16 7h4M4 17h4M12 17h8"/><circle cx="14" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
    stage: '<path d="M4 9V4.5h4.5M20 9V4.5h-4.5M4 15v4.5h4.5M20 15v4.5h-4.5"/>',
    play: '<path d="M7 4.5l12.5 7.5L7 19.5z" fill="currentColor" stroke="none"/>',
    pause: '<rect x="6.5" y="4.5" width="4" height="15" rx="1" fill="currentColor" stroke="none"/><rect x="13.5" y="4.5" width="4" height="15" rx="1" fill="currentColor" stroke="none"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.2"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.2 1.2"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.2-1.2"/>',
    stand: '<path d="M5 4h14L12 13 5 4zM12 13v7M8.5 20h7"/>',
    clipboard: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4.5V3h6v1.5M9 10h6M9 14h4"/>',
    text: '<path d="M5 6h14M12 6v13M9 19h6"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    calendar: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>',
    history: '<path d="M4 12a8 8 0 1 0 2.5-5.8"/><path d="M4 4.5V8.5h4"/><path d="M12 8v4.2l2.6 1.8"/>',
    sort: '<path d="M7 5v14M4 16l3 3 3-3M17 19V5M14 8l3-3 3 3"/>',
    tag: '<path d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3-8.7 8.7L3.5 12.2z"/><circle cx="8" cy="8" r="1.3" fill="currentColor" stroke="none"/>',
    cloud: '<path d="M7 18.5h10.5a4 4 0 0 0 .5-7.97A6 6 0 0 0 6.2 9.8 4.5 4.5 0 0 0 7 18.5z"/>',
    users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 19.5a6 6 0 0 1 12 0"/><path d="M16 5.4a3 3 0 0 1 0 5.6"/><path d="M18 14.3a5.5 5.5 0 0 1 3 5.2"/>',
    user: '<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>',
    logout: '<path d="M14 5H6.5A1.5 1.5 0 0 0 5 6.5v11A1.5 1.5 0 0 0 6.5 19H14"/><path d="M10 12h9M16 8.5l3.5 3.5-3.5 3.5"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14.6-4.4L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.6 4.4L20 16"/><path d="M20 20v-4h-4"/>',
    share: '<path d="M12 15V4M8 7.5L12 3.5l4 4"/><path d="M5 12v6.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V12"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l8.5-8.5M16 7l2.5 2.5M13.5 9.5L16 12"/>'
  };

  function icon(name) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('fill', 'none');
    s.setAttribute('stroke', 'currentColor');
    s.setAttribute('stroke-width', '1.9');
    s.setAttribute('stroke-linecap', 'round');
    s.setAttribute('stroke-linejoin', 'round');
    s.setAttribute('aria-hidden', 'true');
    s.innerHTML = ICONS[name] || '';
    return s;
  }
  function iconCls(name, cls) { const s = icon(name); if (cls) s.classList.add(cls); return s; }

  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }

  let toastTimer = 0;
    function toast(msg, ms) {
    let t = $('#toast');
    if (!t) { t = h('div', { id: 'toast', class: 'toast', role: 'status', 'aria-live': 'polite' }); document.body.append(t); }
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, ms || 2800);
  }

  function download(filename, text, type) {
    const blob = new Blob([text], { type: type || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: filename });
    document.body.append(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 800);
  }

  function plural(n, one, few, many) {
    const n10 = n % 10, n100 = n % 100;
    if (n10 === 1 && n100 !== 11) return one;
    if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return few;
    return many;
  }

  function safeName(s) { return String(s || '').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60) || 'песня'; }

  // ============================================================ даты
  const MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const pad2 = (n) => (n < 10 ? '0' : '') + n;
  function parseDate(str) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(str || ''));
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
  }
  function todayStr() { const d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function fmtShort(str) {
    const d = parseDate(str); if (!d) return '';
    const now = new Date();
    return d.getDate() + ' ' + MONTHS_SHORT[d.getMonth()] + (d.getFullYear() === now.getFullYear() ? '' : ' ' + d.getFullYear());
  }
  function fmtLong(str) {
    const d = parseDate(str); if (!d) return '';
    return d.getDate() + ' ' + MONTHS_GEN[d.getMonth()] + ' ' + d.getFullYear();
  }
  function fmtRel(str) {
    const d = parseDate(str); if (!d) return '';
    const t = todayStr();
    if (str === t) return 'сегодня';
    const y = new Date(); y.setDate(y.getDate() - 1);
    const ys = y.getFullYear() + '-' + pad2(y.getMonth() + 1) + '-' + pad2(y.getDate());
    if (str === ys) return 'вчера';
    return fmtShort(str);
  }
  const WEEKDAYS = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
  // «вс, 28 декабря 2026» — дата служения с днём недели.
  function fmtDateWd(str) {
    const d = parseDate(str); if (!d) return '';
    return WEEKDAYS[d.getDay()] + ', ' + fmtLong(str);
  }


  // ============================================================ диалоги
  function openDialog(title, nodes) {
    const overlay = $('#overlay'), dialog = $('#dialog');
    const oldToast = $('.toast'); if (oldToast) oldToast.remove();
    clear(dialog);
    dialog.append(h('div', { class: 'grip' }), h('h2', null, title));
    for (const n of nodes) if (n) dialog.append(n);
    overlay.hidden = false;
    dialog.scrollTop = 0;
  }
  // Действия при закрытии окна (сброс состояния экранов из app.js) — регистрируются снаружи.
  const closeHooks = [];
  function onDialogClose(fn) { if (typeof fn === 'function') closeHooks.push(fn); }
  function closeDialog() {
    const overlay = $('#overlay');
    if (overlay) overlay.hidden = true;
    clear($('#dialog'));
    for (const fn of closeHooks) fn();
  }
  function confirmDialog(title, text, yesLabel, onYes, danger) {
    openDialog(title, [
      text ? h('p', { style: { margin: '0 0 4px', color: 'var(--text-2)', lineHeight: '1.5' } }, text) : null,
      h('div', { class: 'dialog-row' },
        h('button', { class: 'btn', onclick: closeDialog }, 'Отмена'),
        h('button', { class: 'btn ' + (danger ? 'danger' : 'primary'), onclick: () => { closeDialog(); onYes(); } }, yesLabel || 'OK')
      )
    ]);
  }
  function promptText(title, label, value, onOk, okLabel) {
    const input = h('input', { type: 'text', value: value || '', maxlength: 80 });
    openDialog(title, [
      h('label', { class: 'field' }, h('span', null, label), input),
      h('div', { class: 'dialog-row' },
        h('button', { class: 'btn', onclick: closeDialog }, 'Отмена'),
        h('button', { class: 'btn primary', onclick: () => { const v = input.value.trim(); if (!v) { input.focus(); return; } closeDialog(); onOk(v); } }, okLabel || 'Сохранить')
      )
    ]);
    setTimeout(() => input.focus(), 50);
  }


  // ============================================================ экспорт
  const api = {
    $: $, h: h, ICONS: ICONS, icon: icon, iconCls: iconCls, clear: clear,
    toast: toast, download: download, plural: plural, safeName: safeName,
    pad2: pad2, parseDate: parseDate, todayStr: todayStr, fmtShort: fmtShort,
    fmtLong: fmtLong, fmtRel: fmtRel, fmtDateWd: fmtDateWd,
    openDialog: openDialog, closeDialog: closeDialog, onDialogClose: onDialogClose,
    confirmDialog: confirmDialog, promptText: promptText
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (global) global.UI = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
