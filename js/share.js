/* Пюпитр — «Поделиться списком на служение»: данные списка (название и песни: название,
   автор, тональность, текст, темы) сжимаются (deflate-raw) и кодируются в base64url для #hash.
   Без сервера. Если сжатие недоступно — данные кладутся без сжатия (префикс p1.). */
(function (global) {
  'use strict';
  const PREFIX_Z = 'z1.'; // deflate-raw + base64url
  const PREFIX_P = 'p1.'; // просто base64url (JSON в UTF-8)
  function b64url(bytes) {
    let bin = '';
    const CH = 0x8000;
    for (let i = 0; i < bytes.length; i += CH) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
    }
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unb64url(str) {
    let t = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
    while (t.length % 4) t += '=';
    const bin = atob(t);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  // Данные списка → компактный объект для ссылки: { v: 1, n: название, s: [{ t, a, k, b, g }] }.
  function buildPayload(name, songs) {
    return {
      v: 1,
      n: String(name || '').slice(0, 80),
      s: (songs || []).filter(Boolean).map(s => ({
        t: String(s.title || ''),
        a: String(s.author || ''),
        k: String(s.key || ''),
        b: String(s.body || ''),
        g: Array.isArray(s.tags) ? s.tags.slice(0, 8).map(String) : []
      }))
    };
  }
  // Проверка и приведение объекта из ссылки. Возвращает null, если это не наш список.
  function cleanPayload(obj) {
    if (!obj || typeof obj !== 'object' || obj.v !== 1 || !Array.isArray(obj.s)) return null;
    const songs = [];
    for (const x of obj.s) {
      if (!x || typeof x !== 'object') continue;
      const title = String(x.t || '').trim().slice(0, 200);
      const body = String(x.b || '').slice(0, 200000);
      if (!title && !body.trim()) continue;
      songs.push({ title: title || 'Без названия', author: String(x.a || '').trim().slice(0, 120), key: String(x.k || '').trim().slice(0, 12), body: body, tags: Array.isArray(x.g) ? x.g.slice(0, 8).map(z => String(z).trim().slice(0, 40)).filter(Boolean) : [] });
      if (songs.length >= 200) break;
    }
    return { v: 1, n: String(obj.n || '').trim().slice(0, 80), s: songs };
  }
  async function encode(payload) {
    const json = JSON.stringify(payload);
    const bytes = new TextEncoder().encode(json);
    if (typeof CompressionStream === 'function' && typeof Blob === 'function' && typeof Response === 'function') {
      try {
        const cs = new CompressionStream('deflate-raw');
        const buf = await new Response(new Blob([bytes]).stream().pipeThrough(cs)).arrayBuffer();
        return PREFIX_Z + b64url(new Uint8Array(buf));
      } catch (e) { /* сожмём не вышло — кладём как есть */ }
    }
    return PREFIX_P + b64url(bytes);
  }
  async function decode(token) {
    const t = String(token || '');
    let compressed = false, body = '';
    if (t.indexOf(PREFIX_Z) === 0) { compressed = true; body = t.slice(PREFIX_Z.length); }
    else if (t.indexOf(PREFIX_P) === 0) { compressed = false; body = t.slice(PREFIX_P.length); }
    else return null;
    let bytes;
    try { bytes = unb64url(body); } catch (e) { return null; }
    if (compressed) {
      if (typeof DecompressionStream !== 'function') throw new Error('no-decompress');
      const ds = new DecompressionStream('deflate-raw');
      const buf = await new Response(new Blob([bytes]).stream().pipeThrough(ds)).arrayBuffer();
      bytes = new Uint8Array(buf);
    }
    let obj;
    try { obj = JSON.parse(new TextDecoder().decode(bytes)); } catch (e) { return null; }
    return cleanPayload(obj);
  }
  const api = { buildPayload: buildPayload, cleanPayload: cleanPayload, encode: encode, decode: decode, PREFIX_Z: PREFIX_Z, PREFIX_P: PREFIX_P };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (global) global.SetShare = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
