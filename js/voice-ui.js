/* Пюпитр — голос: диктовка текста песни и голосовой поиск (Web Speech API + VoiceSearch).
   Наружу — window.VoiceUI (speechCtor, stopDictation, dictationNodes, toggleVoiceSearch, voiceStop, applyVoiceText).
   Зависимости из app.js (хелперы UI, Store, ui, поиск и список главного экрана, открытие песни) подставляются через bind(). */
(function (global) {
  'use strict';

  // ============================================================ зависимости (bind из app.js)
  let h, icon, toast, ui, Store, matchesQuery, songSearchText, updateList, openSong;
  function bind(d) {
    h = d.h; icon = d.icon; toast = d.toast; ui = d.ui; Store = d.Store;
    matchesQuery = d.matchesQuery; songSearchText = d.songSearchText; updateList = d.updateList; openSong = d.openSong;
  }

  // ---------- диктовка текста (Web Speech API) ----------
  function speechCtor() {
    return window.SpeechRecognition || window.webkitSpeechRecognition || null;
  }
  // Останавливает диктовку (если идёт) и возвращает кнопку в исходный вид.
  function stopDictation() {
    const d = ui.dict;
    if (!d) return;
    ui.dict = null;
    try { if (d.rec.stop) d.rec.stop(); else if (d.rec.abort) d.rec.abort(); } catch (e) { /* уже остановлено */ }
    if (d.btn) { d.btn.classList.remove('dict-on'); d.btn.setAttribute('aria-pressed', 'false'); d.btn.replaceChildren(icon('mic'), 'Надиктовать'); }
    if (d.hint) { d.hint.hidden = true; d.hint.replaceChildren(); }
  }
  // ---------- голосовой поиск (Web Speech API + VoiceSearch) ----------
  // Кнопка микрофона в строке поиска: распознаёт «найди Велик Ты Боже» / «открой …»,
  // отбрасывает «найди/открой/песню/пожалуйста», ищет и с опечатками (VoiceSearch.rank).
  function voiceUI(on, interim) {
    const v = ui.voiceRec;
    if (!v) return;
    if (v.btn) {
      v.btn.classList.toggle('on', !!on);
      v.btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      v.btn.setAttribute('aria-label', on ? 'Остановить голосовой поиск' : 'Голосовой поиск');
    }
    if (v.hint) {
      v.hint.hidden = !on;
      if (on) v.hint.replaceChildren(h('span', { class: 'dict-dot' }), interim ? 'Слышу: ' + interim : 'Слушаю… скажите название песни');
    }
  }
  // Останавливает распознавание (если идёт) и убирает подсказку; поле возвращает к текущему запросу.
  function voiceStop() {
    const v = ui.voiceRec;
    if (!v) return;
    ui.voiceRec = null;
    if (v.timer) clearTimeout(v.timer);
    try { if (v.rec.stop) v.rec.stop(); else if (v.rec.abort) v.rec.abort(); } catch (e) { /* уже остановлено */ }
    if (v.btn) { v.btn.classList.remove('on'); v.btn.setAttribute('aria-pressed', 'false'); v.btn.setAttribute('aria-label', 'Голосовой поиск'); }
    if (v.hint && v.hint.parentNode) v.hint.parentNode.removeChild(v.hint);
    if (v.input && !v.applied) v.input.value = ui.query || '';
  }
  function toggleVoiceSearch() {
    if (ui.voiceRec) { voiceStop(); return; }
    startVoiceSearch();
  }
  function startVoiceSearch() {
    const SR = speechCtor();
    const VS = window.VoiceSearch;
    if (!SR || !VS) { toast('Голосовой поиск не поддерживается этим браузером — введите запрос текстом'); return; }
    voiceStop();
    let rec;
    try { rec = new SR(); } catch (e) { toast('Не удалось включить микрофон'); return; }
    rec.lang = 'ru-RU';
    rec.continuous = false;
    rec.interimResults = true;
    if ('maxAlternatives' in rec) rec.maxAlternatives = 3;
    const input = document.querySelector('.searchbox input');
    const btn = document.querySelector('.searchbox .mic-btn');
    const bar = document.querySelector('.searchbar');
    let hint = null;
    if (bar) { hint = h('div', { class: 'voice-hint', role: 'status', hidden: true }); bar.append(hint); }
    const v = { rec: rec, input: input, btn: btn, hint: hint, timer: 0, applied: false };
    ui.voiceRec = v;
    rec.onresult = (ev) => {
      if (ui.voiceRec !== v) return;
      let interim = '', finalText = '';
      const res = (ev && ev.results) || [];
      for (let i = (ev && ev.resultIndex) || 0; i < res.length; i++) {
        const r = res[i];
        const text = r && r[0] ? r[0].transcript : '';
        if (r && r.isFinal) finalText += text; else interim += text;
      }
      if (finalText.trim()) { v.applied = true; voiceStop(); applyVoiceText(finalText); return; }
      if (v.input && interim.trim()) v.input.value = interim.trim();
      voiceUI(true, interim.trim());
    };
    rec.onerror = (ev) => {
      if (ui.voiceRec !== v) return;
      const code = ev && ev.error;
      voiceStop();
      if (code === 'not-allowed' || code === 'service-not-allowed') toast('Микрофон недоступен: разрешите доступ к микрофону в браузере');
      else if (code === 'audio-capture') toast('Микрофон не найден');
      else if (code === 'no-speech') toast('Ничего не расслышал — попробуйте ещё раз');
      else if (code !== 'aborted') toast('Голосовой поиск прервался: ' + (code || 'ошибка'));
    };
    rec.onend = () => { if (ui.voiceRec === v) voiceStop(); };
    try { rec.start(); } catch (e) { toast('Не удалось включить микрофон'); voiceStop(); return; }
    voiceUI(true, '');
    // Защита от зависания (iOS Safari): нет ответа 8 с — остановить и подсказать.
    v.timer = setTimeout(() => {
      if (ui.voiceRec !== v) return;
      voiceStop();
      toast('Распознавание не ответило. Попробуйте ещё раз или введите запрос текстом');
    }, 8000);
  }
  // Распознанная фраза → запрос в поиске: обычный поиск, а если так ничего не нашлось — поиск с опечатками.
  function applyVoiceText(text) {
    const VS = window.VoiceSearch;
    const input = document.querySelector('.searchbox input');
    const clearBtn = document.querySelector('.searchbox .clear');
    const cmd = VS ? VS.parseCommand(text) : { action: 'find', query: String(text || '').trim() };
    const q = cmd.query;
    if (!q) { toast('Не расслышал название. Скажите: «Найди Велик Ты Боже»'); return; }
    const all = Store.get().songs;
    let ids = all.filter(s => matchesQuery(s, q)).map(s => s.id);
    let fuzzy = false;
    if (!ids.length && VS) {
      fuzzy = true;
      ids = VS.rank(q, all.map(s => ({ id: s.id, title: s.title, text: songSearchText(s) }))).map(r => r.id);
    }
    ui.query = q;
    ui.tagFilter = null;
    ui.voice = ids.length ? { q: q, ids: ids, fuzzy: fuzzy } : null;
    if (input) input.value = q;
    if (clearBtn) clearBtn.hidden = false;
    updateList();
    if (cmd.action === 'open') {
      if (ids.length) { openSong(ids[0]); return; }
      toast('Не нашёл песню «' + q + '». Попробуйте сказать иначе или найдите вручную');
      return;
    }
    if (!ids.length) toast('Ничего не нашлось по запросу «' + q + '»');
    else if (fuzzy) toast('Нашёл похожее: ' + (Store.getSong(ids[0]) || {}).title);
  }
  // Кнопка «Надиктовать» и подсказка для поля текста в шаге «Вставка» редактора.
  // Возвращает узлы для body.append(...): [кнопка, подсказка] или только подсказку, если браузер не умеет.
  function dictationNodes(layer, ta) {
    const Dict = speechCtor();
    if (!Dict) return [h('div', { class: 'ai-help dict-unsupported' }, 'Надиктовать текст голосом нельзя: этот браузер не поддерживает распознавание речи. Оно работает в Chrome, Edge и Safari.')];
    const dictBtn = h('button', { class: 'btn wide', 'aria-pressed': 'false', style: { marginBottom: '10px' }, onclick: () => toggleDictation() }, icon('mic'), 'Надиктовать');
    const dictHint = h('div', { class: 'dict-hint', hidden: true });
    function setDictUI(on, interim) {
      dictBtn.classList.toggle('dict-on', !!on);
      dictBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      dictBtn.replaceChildren(icon(on ? 'x' : 'mic'), on ? 'Остановить' : 'Надиктовать');
      dictHint.hidden = !on;
      if (on) dictHint.replaceChildren(h('span', { class: 'dict-dot' }), 'Слушаю…' + (interim ? ' ' + interim : ''));
    }
    function appendDictText(chunk) {
      const t = String(chunk || '').trim();
      if (!t) return;
      const cur = ta.value || '';
      ta.value = cur + (cur && !/\s$/.test(cur) ? ' ' : '') + t;
      layer.text = ta.value;
    }
    function toggleDictation() {
      if (ui.dict && ui.dict.owner === layer) { stopDictation(); return; }
      stopDictation();
      let rec;
      try { rec = new Dict(); } catch (e) { toast('Не удалось включить диктовку'); return; }
      rec.lang = 'ru-RU';
      rec.continuous = true;
      rec.interimResults = true;
      if ('maxAlternatives' in rec) rec.maxAlternatives = 1;
      const d = { rec: rec, owner: layer, btn: dictBtn, hint: dictHint };
      ui.dict = d;
      rec.onresult = (ev) => {
        if (ui.dict !== d) return;
        let interim = '';
        const res = (ev && ev.results) || [];
        for (let i = (ev && ev.resultIndex) || 0; i < res.length; i++) {
          const r = res[i];
          const text = r && r[0] ? r[0].transcript : '';
          if (r && r.isFinal) appendDictText(text); else interim += text;
        }
        setDictUI(true, interim.trim());
      };
      rec.onerror = (ev) => {
        if (ui.dict !== d) return;
        const code = ev && ev.error;
        if (code === 'not-allowed' || code === 'service-not-allowed') toast('Микрофон недоступен: разрешите доступ к микрофону в браузере');
        else if (code === 'audio-capture') toast('Микрофон не найден');
        else if (code === 'no-speech') toast('Ничего не расслышал — попробуйте ещё раз');
        else if (code !== 'aborted') toast('Диктовка прервалась: ' + (code || 'ошибка'));
        stopDictation();
      };
      rec.onend = () => { if (ui.dict === d) stopDictation(); };
      try { rec.start(); } catch (e) { toast('Не удалось включить диктовку'); stopDictation(); return; }
      setDictUI(true, '');
    }
    return [dictBtn, dictHint];
  }


  // ============================================================ наружу
  const api = {
    bind: bind,
    speechCtor: speechCtor, stopDictation: stopDictation, dictationNodes: dictationNodes,
    voiceUI: voiceUI, voiceStop: voiceStop, toggleVoiceSearch: toggleVoiceSearch, startVoiceSearch: startVoiceSearch,
    applyVoiceText: applyVoiceText
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (global) global.VoiceUI = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
