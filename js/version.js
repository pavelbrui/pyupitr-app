/* Пюпитр — единая версия приложения.
   Один файл для окна (window.APP_VERSION) и service worker (self.APP_VERSION через importScripts).
   При релизе меняется только строка APP_VERSION здесь; sw.js берёт версию кэша из неё,
   app.js показывает её в «О приложении», тесты и tools/preflight.js сверяют согласованность. */
(function (global) {
  'use strict';
  global.APP_VERSION = '1.3.7';
})(typeof self !== 'undefined' ? self : this);
