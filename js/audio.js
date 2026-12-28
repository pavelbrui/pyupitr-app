/* Пюпитр — аудиофайлы песни в IndexedDB (файлы с устройства до 50 МБ; ссылки хранятся в песне как есть). */
(function (global) {
  'use strict';

  const DB_NAME = 'pyupitr-audio';
  const DB_VERSION = 1;
  const STORE = 'files';
  const MAX = 50 * 1024 * 1024; // 50 МБ на файл

  let dbPromise = null;

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!global.indexedDB) { reject(new Error('IndexedDB недоступен')); return; }
      let req;
      try { req = global.indexedDB.open(DB_NAME, DB_VERSION); }
      catch (e) { reject(e); return; }
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Не удалось открыть хранилище аудио'));
      req.onblocked = () => reject(new Error('Хранилище аудио занято другим окном'));
    });
    dbPromise.catch(() => { dbPromise = null; });
    return dbPromise;
  }

  // Операция с хранилищем: fn(store) возвращает IDBRequest (или ничего); результат — request.result.
  function run(mode, fn) {
    return open().then(db => new Promise((resolve, reject) => {
      let tx;
      try { tx = db.transaction(STORE, mode); } catch (e) { reject(e); return; }
      const store = tx.objectStore(STORE);
      let req = null;
      try { req = fn(store); } catch (e) { reject(e); return; }
      tx.oncomplete = () => resolve(req ? req.result : undefined);
      tx.onerror = () => reject(tx.error || new Error('Ошибка хранилища аудио'));
      tx.onabort = () => reject(tx.error || new Error('Ошибка хранилища аудио'));
    }));
  }

  // Сохранить файл: put(id, blob) → Promise<id>.
  function put(id, blob) {
    if (!id) return Promise.reject(new Error('Нет идентификатора файла'));
    if (!blob) return Promise.reject(new Error('Нет файла'));
    if (blob.size > MAX) return Promise.reject(new Error('Файл больше 50 МБ'));
    return run('readwrite', s => s.put(blob, String(id))).then(() => id);
  }

  // Прочитать файл: get(id) → Promise<Blob|null>.
  function get(id) {
    return run('readonly', s => s.get(String(id))).then(v => v || null);
  }

  // Удалить файл: del(id) → Promise.
  function del(id) {
    return run('readwrite', s => s.delete(String(id))).then(() => true);
  }

  // Все ключи файлов: keys() → Promise<string[]>.
  function keys() {
    return run('readonly', s => s.getAllKeys()).then(list => (list || []).map(String));
  }

  // Размер файла в человеческом виде: 1,2 МБ.
  function fmtSize(n) {
    n = Number(n) || 0;
    if (n >= 1024 * 1024) return (Math.round(n / (1024 * 1024) * 10) / 10).toString().replace('.', ',') + ' МБ';
    if (n >= 1024) return Math.round(n / 1024) + ' КБ';
    return n + ' Б';
  }

  global.AudioLib = { MAX, open, put, get, del, keys, fmtSize };
})(typeof window !== 'undefined' ? window : globalThis);
