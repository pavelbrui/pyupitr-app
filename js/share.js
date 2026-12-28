/* Пюпитр — «Поделиться списком на служение»: данные списка сжимаются (deflate-raw)
   и кодируются в base64url для #hash. Без сервера.
   v2: песня целиком для служения — оригинал и тональность именно этого списка,
   капо, темп, размер, аранжировки с подсказками, метки строк, заметка перехода.
   Старые ссылки v1 (только название/автор/тональность/текст/темы) тоже открываются.
   Если сжатие недоступно — данные кладутся без сжатия (префикс p1.). */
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
  const str = (v, n) => String(v == null ? '' : v).slice(0, n);
  // entries: [{song, item}] (item — настройки песни в списке) или просто [song].
  function buildPayload(name, entries) {
    return {
      v: 2,
      n: str(name, 80),
      s: (entries || []).filter(Boolean).map(e => {
        const s = e.song || e;
        const item = e.item || {};
        const out = {
          t: str(s.title, 200),
          a: str(s.author, 120),
          k: str(s.key, 12),
          b: str(s.body, 200000),
          g: Array.isArray(s.tags) ? s.tags.slice(0, 8).map(x => str(x, 40)) : []
        };
        const effKey = item.key || s.currentKey || '';
        if (effKey && effKey !== s.key) out.ck = str(effKey, 12);
        const capo = item.capo !== undefined ? item.capo : s.capo;
        if (Number(capo) > 0) out.cp = Math.min(12, Math.round(Number(capo)));
        const tempo = item.tempo || s.tempo;
        if (Number(tempo) > 0) out.tmp = Math.round(Number(tempo));
        if (s.timeSig) out.ts = str(s.timeSig, 7);
        if (s.strum) out.st = str(s.strum, 70);
        if (s.notes) out.nt = str(s.notes, 2000);
        if (item.note) out.sn = str(item.note, 240);
        if (item.arrId) out.ai = str(item.arrId, 80);
        if (Array.isArray(s.arrangements) && s.arrangements.length) {
          out.ar = s.arrangements.slice(0, 8).map(a => ({
            i: str(a.id, 80), n: str(a.name, 40),
            st: (a.steps || []).slice(0, 80).map(st => [st.s | 0, str(st.t, 60), Math.min(6, Math.max(1, st.rep | 0 || 1)), str(st.note, 120)])
          }));
          if (s.mainArr) out.ma = str(s.mainArr, 80);
        }
        if (Array.isArray(s.lineCues) && s.lineCues.length) {
          out.lc = s.lineCues.slice(0, 400).map(c => [c.s | 0, str(c.t, 60), c.l | 0, str(c.k, 16), str(c.text, 60), c.bars | 0]);
        }
        return out;
      })
    };
  }
  // Проверка и приведение объекта из ссылки (v1 и v2). Возвращает null, если это не наш список.
  function cleanPayload(obj) {
    if (!obj || typeof obj !== 'object' || (obj.v !== 1 && obj.v !== 2) || !Array.isArray(obj.s)) return null;
    const songs = [];
    for (const x of obj.s) {
      if (!x || typeof x !== 'object') continue;
      const title = str(x.t, 200).trim();
      const body = str(x.b, 200000);
      if (!title && !body.trim()) continue;
      const song = {
        title: title || 'Без названия',
        author: str(x.a, 120).trim(),
        key: str(x.k, 12).trim(),
        currentKey: str(x.ck || x.k, 12).trim(),
        capo: Math.min(12, Math.max(0, Math.round(Number(x.cp) || 0))),
        tempo: Math.min(260, Math.max(0, Math.round(Number(x.tmp) || 0))),
        timeSig: /^\d{1,2}\/\d{1,2}$/.test(str(x.ts, 7).trim()) ? str(x.ts, 7).trim() : '',
        strum: str(x.st, 70).trim(),
        notes: str(x.nt, 2000),
        setNote: str(x.sn, 240).trim(),
        setArrId: str(x.ai, 80).trim(),
        body: body,
        tags: Array.isArray(x.g) ? x.g.slice(0, 8).map(z => str(z, 40).trim()).filter(Boolean) : [],
        arrangements: [],
        mainArr: str(x.ma, 80).trim(),
        lineCues: []
      };
      if (Array.isArray(x.ar)) {
        for (const a of x.ar.slice(0, 8)) {
          if (!a || typeof a !== 'object') continue;
          const steps = [];
          for (const st of (Array.isArray(a.st) ? a.st.slice(0, 80) : [])) {
            if (!Array.isArray(st)) continue;
            const sIdx = Math.round(Number(st[0]));
            if (!isFinite(sIdx) || sIdx < 0) continue;
            steps.push({ s: sIdx, t: str(st[1], 60).trim(), rep: Math.min(6, Math.max(1, Math.round(Number(st[2]) || 1))), note: str(st[3], 120).trim() });
          }
          song.arrangements.push({ id: str(a.i, 80).trim(), name: str(a.n, 40).trim() || 'Аранжировка', steps: steps });
        }
      }
      if (Array.isArray(x.lc)) {
        for (const c of x.lc.slice(0, 400)) {
          if (!Array.isArray(c)) continue;
          const sIdx = Math.round(Number(c[0])), lIdx = Math.round(Number(c[2]));
          if (!isFinite(sIdx) || sIdx < 0 || !isFinite(lIdx) || lIdx < 0 || !str(c[3], 16).trim()) continue;
          const cue = { s: sIdx, t: str(c[1], 60).trim(), l: lIdx, k: str(c[3], 16).trim() };
          if (str(c[4], 60).trim()) cue.text = str(c[4], 60).trim();
          if (Number(c[5]) > 0) cue.bars = Math.min(32, Math.round(Number(c[5])));
          song.lineCues.push(cue);
        }
      }
      songs.push(song);
      if (songs.length >= 200) break;
    }
    return { v: 2, n: str(obj.n, 80).trim(), s: songs };
  }
  async function encode(payload) {
    const json = JSON.stringify(payload);
    const bytes = new TextEncoder().encode(json);
    if (typeof CompressionStream === 'function' && typeof Blob === 'function' && typeof Response === 'function') {
      try {
        const cs = new CompressionStream('deflate-raw');
        const buf = await new Response(new Blob([bytes]).stream().pipeThrough(cs)).arrayBuffer();
        return PREFIX_Z + b64url(new Uint8Array(buf));
      } catch (e) { /* сжать не вышло — кладём как есть */ }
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
