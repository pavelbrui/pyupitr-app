/* Пюпитр — редактор и добавление песни: шаги «Вставка», «ИИ», «Предпросмотр», исходный текст (raw) и переразбор,
   импорт песни из файла, примеры песен. Диктовка голосом и проверка ответа ИИ — в js/voice-ui.js и js/aivalidate.js.
   Наружу — window.Editor (openAdd, openEdit, renderEditorScreen, addDemoSongsFromMenu, importSongFileFromMenu, …).
   Зависимости из app.js (хелперы UI, Store, S, ui, рендер слоя, другие модули) подставляются через bind(). */
(function (global) {
  'use strict';

  // ============================================================ зависимости (bind из app.js)
  let $, h, icon, toast, plural, closeLayer, renderLayer, renderHome, openSong, buildTagPicker;
  let Chords, Parser, Store, S, ui, AIPrompt, AIValidate, makeCtx, buildAllSections, dictationNodes, stopAutoscroll;
  let songReadOnly, teamLockedToast;
  function bind(d) {
    $ = d.$; h = d.h; icon = d.icon; toast = d.toast; plural = d.plural; closeLayer = d.closeLayer; renderLayer = d.renderLayer;
    renderHome = d.renderHome; openSong = d.openSong; buildTagPicker = d.buildTagPicker;
    Chords = d.Chords; Parser = d.Parser; Store = d.Store; S = d.S; ui = d.ui; AIPrompt = d.AIPrompt; AIValidate = d.AIValidate;
    makeCtx = d.makeCtx; buildAllSections = d.buildAllSections; dictationNodes = d.dictationNodes; stopAutoscroll = d.stopAutoscroll;
    songReadOnly = d.songReadOnly; teamLockedToast = d.teamLockedToast;
  }

  // ============================================================ редактор / добавление
  function openAdd() {
    stopAutoscroll();
    ui.layer = { type: 'add', step: 'paste', text: '', meta: null };
    renderLayer();
  }

  function openEdit(songId) {
    const song = Store.getSong(songId);
    if (!song) return;
    if (songReadOnly(song)) { teamLockedToast(); return; }
    stopAutoscroll();
    ui.layer = {
      type: 'edit', step: 'paste', songId: songId,
      text: song.body,
      meta: { title: song.title, author: song.author, ccli: song.ccli || '', key: song.key, capo: song.capo, tempo: song.tempo, strum: song.strum || '', tags: (song.tags || []).slice() }
    };
    renderLayer();
  }

  function renderEditorScreen(root, layer) {
    const isEdit = layer.type === 'edit';
    const head = h('div', { class: 'screen-head' },
      h('button', { class: 'iconbtn', 'aria-label': 'Назад', onclick: () => { if (layer.step === 'preview' || layer.step === 'reparse' || layer.step === 'ai') { layer.step = 'paste'; renderLayer(); } else closeLayer(); } }, icon('back')),
      h('h1', null, layer.step === 'reparse' ? 'Переразобрать заново' : (layer.step === 'ai' ? 'Разобрать с ИИ' : (isEdit ? 'Редактировать песню' : 'Добавить песню')))
    );
    const body = h('div', { class: 'screen-body' });
    const foot = h('div', { class: 'screen-foot' });
    const screen = h('div', { class: 'screen' }, head, body, foot);
    root.append(screen);

    if (layer.step === 'paste') renderPasteStep(body, foot, layer);
    else if (layer.step === 'ai') renderAiStep(body, foot, layer);
    else if (layer.step === 'reparse') renderReparseStep(body, foot, layer);
    else renderPreviewStep(body, foot, layer);
  }

  function renderPasteStep(body, foot, layer) {
    const ta = h('textarea', {
      placeholder: 'Вставьте сюда текст песни с аккордами.\n\nНапример:\nКуплет 1:\nAm          F\nВеликий Бог, Ты выше всех…',
      spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off'
    });
    ta.value = layer.text || '';
    ta.addEventListener('input', () => { layer.text = ta.value; });
    body.append(
      h('div', { class: 'note' }, h('b', null, 'Как это работает: '), 'вставьте текст с HolyChords (кнопка «Скопировать текст» над песней) или просто слова. Пюпитр сам найдёт куплеты, припев, бридж и аккорды над словами.'),
      h('label', { class: 'field' }, h('span', null, 'Текст песни'), ta),
      h('button', { class: 'btn wide', style: { marginBottom: '10px' }, onclick: pasteFromClipboard(ta, layer) }, icon('clipboard'), 'Вставить из буфера обмена')
    );
    // Открыть файл ChordPro (.cho/.chopro) или обычный .txt: текст кладётся в поле, дальше обычное «Разобрать».
    const fileIn = h('input', { type: 'file', class: 'song-file-input', accept: '.cho,.chopro,.chordpro,.pro,.txt,text/plain', hidden: true });
    fileIn.addEventListener('change', () => {
      const f = fileIn.files && fileIn.files[0];
      fileIn.value = '';
      if (f) readSongFile(f, ta, layer);
    });
    body.append(
      fileIn,
      h('button', { class: 'btn wide', style: { marginBottom: '6px' }, onclick: () => fileIn.click() }, icon('upload'), 'Открыть файл .cho / .txt'),
      h('div', { class: 'ai-help' }, 'Файл ChordPro (.cho, .chopro) или обычный текст (.txt). Пюпитр прочитает {title}, {artist}, {key}, {capo}, {tempo}, куплеты, припевы и аккорды.')
    );
    // Диктовка голосом (Web Speech API): текст дописывается в поле. Кнопка и подсказка — из js/voice-ui.js.
    body.append(...dictationNodes(layer, ta));
    // «Разобрать с ИИ» — если текст уже разметил ИИ (секции и аккорды), Пюпитр проверит, что слова и аккорды не изменились.
    body.append(
      h('button', { class: 'btn wide', style: { marginBottom: '6px' }, onclick: () => openAiStep(layer) }, icon('edit'), 'Разобрать с ИИ'),
      h('div', { class: 'ai-help' }, 'Есть ИИ (ChatGPT, Алиса, другой)? Он разметит текст: секции и аккорды. Пюпитр проверит, что слова и аккорды не изменились, и покажет расхождения.')
    );
    // Раздел «Исходный текст» — только у сохранённой песни: посмотреть, скопировать, переразобрать заново.
    if (layer.type === 'edit' && layer.songId) {
      const card = rawCard(layer);
      if (card) body.append(card);
    }
    body.append(h('div', { class: 'note' },
      h('b', null, 'Где взять текст: '),
      h('ol', null,
        h('li', null, 'Откройте holychords.pro, найдите песню.'),
        h('li', null, 'Нажмите значок «Скопировать текст» над песней.'),
        h('li', null, 'Вернитесь сюда и нажмите «Вставить из буфера» или вставьте вручную.')
      )
    ));
    foot.append(h('button', { class: 'btn primary', onclick: () => parseDraft(layer) }, layer.type === 'edit' ? 'Обновить' : 'Разобрать', icon('chevR')));
  }

  // ---------- исходный текст песни (raw) и переразбор ----------
  function rawStatus(pv) {
    const cur = Parser.VERSION;
    if (pv === cur) return 'разобран парсером v' + cur;
    if (pv > 0) return 'разобран парсером v' + pv + ' · сейчас v' + cur;
    return 'исходник восстановлен из текста песни · парсер v' + cur;
  }
  function rawCard(layer) {
    const song = Store.getSong(layer.songId);
    if (!song) return null;
    const raw = String(song.raw || song.body || '');
    const pv = Number(song.parserVersion) || 0;
    return h('div', { class: 'raw-card' },
      h('div', { class: 'raw-head' },
        h('div', { class: 'raw-title' }, icon('text'), h('span', null, 'Исходный текст')),
        h('div', { class: 'raw-status' }, rawStatus(pv))
      ),
      h('pre', { class: 'raw-pre' }, raw),
      h('div', { class: 'raw-actions' },
        h('button', { class: 'btn', onclick: () => copyRaw(raw) }, icon('clipboard'), 'Скопировать'),
        h('button', { class: 'btn', onclick: () => startReparse(layer) }, icon('history'), 'Переразобрать заново')
      ),
      h('div', { class: 'help' }, pv === 0
        ? 'Песня сохранена до появления исходников — за исходник взят её текущий текст. «Переразобрать заново» соберёт текст песни из исходника текущим парсером; структура, подсказки, темы и история сохранятся.'
        : 'Текст, который вы вставили при добавлении песни. «Переразобрать заново» соберёт текст песни из исходника текущим парсером; структура, подсказки, темы и история сохранятся.')
    );
  }
  function copyText(text, okMsg) {
    const fallback = () => {
      try {
        const ta = h('textarea', { style: { position: 'fixed', top: '-1000px', left: '0', opacity: '0' } });
        ta.value = text;
        document.body.append(ta);
        ta.select();
        const ok = document.execCommand && document.execCommand('copy');
        ta.remove();
        toast(ok ? okMsg : 'Браузер не дал скопировать — выделите текст вручную');
      } catch (e) { toast('Браузер не дал скопировать — выделите текст вручную'); }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => toast(okMsg), fallback);
    } else fallback();
  }
  function copyRaw(text) { copyText(text, 'Исходный текст скопирован'); }

  // ---------- «Разобрать с ИИ»: промпт (js/aiprompt.js) → ответ ИИ → проверка (js/aivalidate.js) → применение ----------
  function aiNotation(layer) {
    // при правке сохранённой песни текст уже в русской нотации — не перекодируем B
    return layer.type === 'edit' ? 'ru' : (S().bLetter === 'en' ? 'en' : 'ru');
  }
  function openAiStep(layer) {
    const raw = String(layer.text || '').trim();
    if (!raw) { toast('Сначала вставьте текст песни'); return; }
    if (!layer.ai) layer.ai = { answer: '', result: null, raw: raw, answerAt: '' };
    if (layer.ai.raw !== raw) { layer.ai.raw = raw; layer.ai.result = null; }
    layer.step = 'ai';
    renderLayer();
    const b = $('.screen-body'); if (b) b.scrollTop = 0;
  }
  function renderAiStep(body, foot, layer) {
    const raw = String(layer.text || '').trim();
    if (!layer.ai) layer.ai = { answer: '', result: null, raw: raw, answerAt: '' };
    const ai = layer.ai;
    const prompt = AIPrompt.build(raw);

    const promptCard = h('div', { class: 'raw-card ai-prompt-card' },
      h('div', { class: 'raw-head' },
        h('div', { class: 'raw-title' }, icon('text'), h('span', null, 'Шаг 1. Текст для ИИ')),
        h('div', { class: 'raw-status' }, 'задание и исходник')
      ),
      h('pre', { class: 'raw-pre' }, prompt),
      h('div', { class: 'raw-actions' },
        h('button', { class: 'btn', onclick: () => copyText(prompt, 'Текст для ИИ скопирован — вставьте его в чат с ИИ') }, icon('clipboard'), 'Скопировать для ИИ')
      ),
      h('div', { class: 'help' }, 'Скопируйте всё это в ChatGPT, Алису или другой ИИ. Он вернёт текст песни с заголовками секций и аккордами.')
    );

    const ta = h('textarea', { placeholder: 'Вставьте сюда ответ ИИ целиком…', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off' });
    ta.value = ai.answer || '';
    const resBox = h('div', { class: 'ai-result-box' });
    const applyBtn = h('button', { class: 'btn primary', onclick: () => applyAi(layer) }, icon('check'), 'Применить');

    // Результат показан, только если ответ не менялся после проверки.
    function currentResult() {
      const res = ai.result;
      if (!res) return null;
      if (ai.raw !== raw || ai.answerAt !== String(ai.answer || '').trim()) return null;
      return res;
    }
    function renderResult() {
      const res = currentResult();
      applyBtn.disabled = !(res && res.ok);
      resBox.replaceChildren();
      if (!res) {
        if (ai.result) resBox.append(h('div', { class: 'ai-help ai-stale' }, 'Ответ изменился — нажмите «Проверить» ещё раз.'));
        return;
      }
      if (res.ok) {
        const st = (res.parsed && res.parsed.stats) || {};
        resBox.append(h('div', { class: 'ai-result ok' },
          h('div', { class: 'ai-result-head' }, icon('check'), h('span', null, 'Проверено: слова совпадают, аккорды совпадают')),
          h('div', { class: 'ai-result-sub' }, 'Секций: ' + (st.sections || 0) + ' · слов: ' + (st.words || 0) + ' · аккордов: ' + (st.chords || 0) + '. Можно применять.'),
          res.warnings.length ? h('div', { class: 'ai-warn' }, ...res.warnings.map(w => h('div', null, 'Замечание: ' + w.message))) : null
        ));
      } else {
        resBox.append(h('div', { class: 'ai-result bad' },
          h('div', { class: 'ai-result-head' }, icon('x'), h('span', null, 'Проверено: есть расхождения — применить нельзя')),
          h('ul', null, ...res.errors.map(e => h('li', null, e.message))),
          res.warnings.length ? h('div', { class: 'ai-warn' }, ...res.warnings.map(w => h('div', null, 'Замечание: ' + w.message))) : null
        ));
      }
    }
    function runAiCheck() {
      ai.answer = ta.value;
      const answer = String(ai.answer || '').trim();
      if (!answer) { toast('Вставьте ответ ИИ'); ta.focus(); return; }
      let res;
      try { res = AIValidate.check(raw, answer, { notation: aiNotation(layer) }); }
      catch (e) { toast('Не удалось проверить ответ'); return; }
      ai.result = res; ai.raw = raw; ai.answerAt = answer;
      renderResult();
      try { resBox.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) { /* не критично */ }
    }
    ta.addEventListener('input', () => { ai.answer = ta.value; renderResult(); });

    body.append(
      h('div', { class: 'note' }, h('b', null, 'Как это работает: '), 'скопируйте текст для ИИ и вставьте его в чат с ИИ; затем вставьте сюда ответ ИИ, нажмите «Проверить» и, если всё совпало, — «Применить».'),
      promptCard,
      h('label', { class: 'field' }, h('span', null, 'Шаг 2. Ответ ИИ'), ta),
      h('button', { class: 'btn wide', style: { marginBottom: '12px' }, onclick: () => runAiCheck() }, icon('check'), 'Проверить'),
      resBox
    );
    renderResult();
    foot.append(
      h('button', { class: 'btn', onclick: () => { layer.step = 'paste'; renderLayer(); } }, 'Назад'),
      applyBtn
    );
  }
  function applyAi(layer) {
    const ai = layer.ai;
    if (!ai || !ai.result || !ai.result.ok) return;
    const answer = String(ai.answer || '').trim();
    if (ai.raw !== String(layer.text || '').trim() || ai.answerAt !== answer) { toast('Нажмите «Проверить» ещё раз'); return; }
    parseDraft(layer, answer);
  }
  // Разбор исходника текущим парсером: тот же путь, что при добавлении песни.
  function reparseSong(song) {
    const raw = String(song.raw || song.body || '');
    const optNotation = song.rawNotation === 'en' ? 'en' : 'ru';
    const prep = Parser.prepareImport(raw, { notation: optNotation });
    const notation = prep.stats && prep.stats.notation ? prep.stats.notation : optNotation;
    const parsed = Parser.parseBody(prep.text, { notation: notation });
    return { prep: prep, parsed: parsed, notation: notation, body: Parser.serialize(parsed.blocks) };
  }
  // Сколько строк изменится: удалённые + добавленные (через наибольшую общую подпоследовательность строк).
  function diffLineCount(a, b) {
    if (a === b) return 0;
    const x = a.split('\n'), y = b.split('\n');
    let prev = new Array(y.length + 1).fill(0);
    for (let i = 1; i <= x.length; i++) {
      const cur = new Array(y.length + 1).fill(0);
      for (let j = 1; j <= y.length; j++) cur[j] = x[i - 1] === y[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]);
      prev = cur;
    }
    const lcs = prev[y.length];
    return (x.length - lcs) + (y.length - lcs);
  }
  function startReparse(layer) {
    const song = Store.getSong(layer.songId);
    if (!song) return;
    let res;
    try { res = reparseSong(song); } catch (e) { toast('Не удалось разобрать исходный текст'); return; }
    if (!res.parsed.blocks.length) { toast('Не удалось разобрать исходный текст'); return; }
    const oldBody = String(song.body || '');
    layer.reparse = {
      body: res.body, parsed: res.parsed,
      changed: diffLineCount(oldBody, res.body),
      was: oldBody ? oldBody.split('\n').length : 0,
      now: res.body ? res.body.split('\n').length : 0,
      fromVersion: Number(song.parserVersion) || 0
    };
    layer.step = 'reparse';
    renderLayer();
    const b = $('.screen-body'); if (b) b.scrollTop = 0;
  }
  function renderReparseStep(body, foot, layer) {
    const song = Store.getSong(layer.songId);
    const rp = layer.reparse;
    if (!song || !rp) { layer.step = 'paste'; renderLayer(); return; }
    const ctx = makeCtx(song);
    const preview = h('div', { class: 'preview' },
      h('div', { class: 'preview-label' }, 'Предпросмотр после переразбора'),
      h('div', { class: 'song-content', style: { padding: '0', fontSize: '16px', overflow: 'visible' } },
        ...buildAllSections({ body: rp.body }, ctx, true))
    );
    const info = rp.changed === 0
      ? 'Текст песни не изменится: исходник разбирается текущим парсером так же, как сейчас. Обновится только версия парсера (v' + (rp.fromVersion || '—') + ' → v' + Parser.VERSION + ').'
      : 'Текст песни изменится: ' + rp.changed + ' ' + plural(rp.changed, 'строка', 'строки', 'строк') + ' (было ' + rp.was + ', станет ' + rp.now + ').';
    body.append(
      h('div', { class: 'note' }, h('b', null, 'Переразобрать заново: '), 'текст песни собирается из исходника парсером v' + Parser.VERSION + '. Структура, подсказки, темы, тональность и история песни сохранятся.'),
      h('div', { class: 'note reparse-info' }, info),
      preview
    );
    foot.append(
      h('button', { class: 'btn', onclick: () => { layer.step = 'paste'; renderLayer(); } }, 'Отмена'),
      h('button', { class: 'btn primary', onclick: () => applyReparse(layer) }, icon('check'), 'Переразобрать')
    );
  }
  function applyReparse(layer) {
    const song = Store.getSong(layer.songId);
    const rp = layer.reparse;
    if (!song || !rp) return;
    Store.updateSong(song.id, { body: rp.body, parserVersion: Parser.VERSION });
    toast(rp.changed === 0 ? 'Без изменений — версия парсера обновлена' : 'Текст песни пересобран из исходника');
    renderHome();
    openSong(song.id);
  }

  // Файл песни (.cho/.chopro/.txt) → текст в поле. Разбор — обычной кнопкой «Разобрать».
  const SONG_FILE_MAX = 512 * 1024;
  function readSongFile(file, ta, layer) {
    if (!file) return;
    if (file.size > SONG_FILE_MAX) { toast('Файл слишком большой — это не текст песни'); return; }
    const rd = new FileReader();
    rd.onload = () => {
      const text = String(rd.result || '');
      if (text.indexOf('\u0000') >= 0) { toast('Это не текстовый файл'); return; }
      if (!text.trim()) { toast('Файл пустой'); return; }
      ta.value = text; layer.text = text;
      ta.scrollTop = 0;
      toast('Файл «' + file.name + '» загружен — нажмите «Разобрать»', 3500);
    };
    rd.onerror = () => toast('Не удалось прочитать файл');
    rd.readAsText(file);
  }
  // Примеры песен: три песни-образца добавляются в библиотеку, уже добавленные не дублируются
  function addDemoSongsFromMenu() {
    const n = Store.addDemoSongs();
    if (n) { ui.tab = 'songs'; ui.query = ''; ui.tagFilter = null; renderHome(); }
    toast(n ? 'Добавлено примеров песен: ' + n : 'Примеры песен уже в библиотеке');
  }

  function importSongFileFromMenu() {
    openAdd();
    const inp = document.querySelector('.song-file-input');
    if (inp) inp.click();
  }
  function pasteFromClipboard(ta, layer) {
    return async () => {
      try {
        if (!navigator.clipboard || !navigator.clipboard.readText) throw new Error('no clipboard');
        const text = await navigator.clipboard.readText();
        if (!text || !text.trim()) { toast('В буфере нет текста'); return; }
        ta.value = text; layer.text = text;
        toast('Текст вставлен — нажмите «Разобрать»');
      } catch (e) {
        ta.focus();
        toast('Браузер не дал доступ к буферу — вставьте вручную (долгое нажатие → «Вставить»)');
      }
    };
  }

  // aiText — ответ ИИ, уже проверенный валидатором: из него собирается текст песни, а исходник (raw) остаётся тем, что вставил пользователь.
  function parseDraft(layer, aiText) {
    const raw = String(layer.text || '').trim();
    if (!raw) { toast('Сначала вставьте текст песни'); return; }
    const notation = aiNotation(layer);
    const meta = Parser.prepareImport(raw, { notation: notation });
    layer.notation = (meta.stats && meta.stats.notation) || 'ru';
    layer.prepared = aiText ? Parser.normalizeInput(String(aiText)) : meta.text;
    const parsed = Parser.parseBody(layer.prepared, { notation: layer.notation });
    layer.fromAi = !!aiText;
    if (!parsed.blocks.length) { toast('Не удалось разобрать текст'); return; }
    const key = (meta.meta.key && Chords.normalizeKey(meta.meta.key, layer.notation)) || Parser.inferKey(parsed.blocks) || '';
    const prev = layer.meta || {};
    layer.meta = {
      title: meta.title || prev.title || '',
      author: meta.author || prev.author || '',
      ccli: meta.meta.ccli || prev.ccli || '',
      key: key || prev.key || '',
      capo: meta.meta.capo ? Math.min(12, Math.max(0, parseInt(meta.meta.capo, 10) || 0)) : (prev.capo || 0),
      tempo: meta.meta.tempo ? (parseInt(meta.meta.tempo, 10) || prev.tempo || 0) : (prev.tempo || 0),
      strum: meta.meta.strum || prev.strum || '',
      tags: Array.isArray(prev.tags) ? prev.tags.slice() : Store.normalizeTags(prev.tags || []),
      url: meta.url || prev.url || ''
    };
    layer.importInfo = { stats: meta.stats || {}, meta: meta.meta || {} };
    layer.parsed = parsed;
    layer.step = 'preview';
    renderLayer();
    const b = $('.screen-body'); if (b) b.scrollTop = 0;
  }

  function renderPreviewStep(body, foot, layer) {
    const parsed = layer.parsed || Parser.parseBody(layer.text);
    layer.parsed = parsed;
    if (!layer.notation) layer.notation = 'ru';
    const meta = layer.meta;

    const titleInput = h('input', { type: 'text', value: meta.title, placeholder: 'Название песни', maxlength: 90 });
    titleInput.addEventListener('input', () => { meta.title = titleInput.value; });
    const authorInput = h('input', { type: 'text', value: meta.author, placeholder: 'Автор / исполнитель', maxlength: 90 });
    authorInput.addEventListener('input', () => { meta.author = authorInput.value; });
    const ccliInput = h('input', { type: 'text', value: meta.ccli || '', placeholder: 'Например, 1234567', maxlength: 40, inputmode: 'numeric', autocomplete: 'off' });
    ccliInput.addEventListener('input', () => { meta.ccli = ccliInput.value; });

    const keySel = h('select', { 'aria-label': 'Тональность' });
    keySel.append(h('option', { value: '' }, 'не указана'));
    for (const k of [...Chords.MAJOR_KEYS, ...Chords.MINOR_KEYS]) keySel.append(h('option', { value: k }, k));
    if (meta.key && ![...keySel.options].some(o => o.value === meta.key)) keySel.append(h('option', { value: meta.key }, meta.key));
    keySel.value = meta.key || '';
    keySel.addEventListener('change', () => { meta.key = keySel.value; });

    const capoSel = h('select', { 'aria-label': 'Каподастр' });
    for (let i = 0; i <= 12; i++) capoSel.append(h('option', { value: String(i) }, i === 0 ? 'нет' : String(i)));
    capoSel.value = String(meta.capo || 0);
    capoSel.addEventListener('change', () => { meta.capo = Number(capoSel.value); });

    const tempoInput = h('input', { type: 'number', min: '30', max: '260', inputmode: 'numeric', value: meta.tempo || '', placeholder: '—' });
    tempoInput.addEventListener('input', () => { meta.tempo = Number(tempoInput.value) || 0; });

    // буква B: русская нотация (B = си-бемоль) или английская (B = си); при смеси B и H — всегда русская
    const noteSel = h('select', { 'aria-label': 'Буква B' });
    noteSel.append(h('option', { value: 'ru' }, 'B = си-бемоль (рус.)'));
    noteSel.append(h('option', { value: 'en' }, 'B = си (англ.)'));
    noteSel.value = layer.notation;
    const mixed = !!(layer.importInfo && layer.importInfo.stats && layer.importInfo.stats.mixed);
    if (mixed) noteSel.disabled = true;
    noteSel.addEventListener('change', () => {
      layer.notation = noteSel.value === 'en' ? 'en' : 'ru';
      layer.parsed = Parser.parseBody(layer.prepared || layer.text, { notation: layer.notation });
      const im = layer.importInfo && layer.importInfo.meta;
      if (!(im && im.key)) meta.key = Parser.inferKey(layer.parsed.blocks) || meta.key;
      renderLayer();
    });

    // предпросмотр
    const ctx = {
      original: Chords.normalizeKey(meta.key) || '', current: Chords.normalizeKey(meta.key) || '',
      capo: 0, shapes: Chords.normalizeKey(meta.key) || '', steps: 0, flats: false, showSections: true
    };
    const preview = h('div', { class: 'preview' },
      h('div', { class: 'preview-label' }, 'Предпросмотр'),
      h('div', { class: 'song-content', style: { padding: '0', fontSize: '16px', overflow: 'visible' } },
        ...buildAllSections({ body: Parser.serialize(parsed.blocks) }, ctx, true))
    );

    const stats = parsed.sections.length;
    const chordLines = parsed.blocks.filter(b => b.type === 'pair' || b.type === 'chord').length;
    const info = layer.importInfo || { stats: {} };
    const ist = info.stats || {};
    const recog = [
      'название ' + (meta.title ? '«' + meta.title + '»' : 'не найдено'),
      'автор ' + (meta.author ? '«' + meta.author + '»' : 'не указан'),
      'тональность ' + (meta.key || 'не указана'),
      'капо ' + (Number(meta.capo) || 0),
      'темп ' + (Number(meta.tempo) || 'не указан')
    ];
    if (meta.strum) recog.push('бой «' + meta.strum + '»');
    recog.push('буква B: ' + (layer.notation === 'en' ? 'си (англ.)' : 'си-бемоль'));
    recog.push('секций ' + stats, 'строк с аккордами ' + chordLines);
    const cleaned = [];
    if (ist.junk && ist.junk.length) cleaned.push('убрано лишних строк: ' + ist.junk.length);
    if (ist.metaLines) cleaned.push('строк-мета: ' + ist.metaLines);
    if (ist.html) cleaned.push('HTML-разметка очищена');
    if (layer.fromAi) body.append(h('div', { class: 'note reparse-info ai-applied' }, h('b', null, 'Разобрано из ответа ИИ: '), 'слова и аккорды сверены с исходником. Проверьте предпросмотр и нажмите «' + (layer.type === 'edit' ? 'Сохранить' : 'Добавить в библиотеку') + '».'));
    body.append(
      h('div', { class: 'note' }, h('b', null, 'Распознано: '), recog.join(' · ') + '.' + (cleaned.length ? ' ' + cleaned.join(' · ').replace(/^./, c => c.toUpperCase()) + '.' : '')),
      h('label', { class: 'field' }, h('span', null, 'Название'), titleInput),
      h('label', { class: 'field' }, h('span', null, 'Автор / исполнитель'), authorInput),
      h('label', { class: 'field' }, h('span', null, 'Номер CCLI (необязательно)'), ccliInput,
        h('div', { class: 'help' }, 'Для отчёта «что играли» (меню ⋯ → «Отчётность») и файла .pro6. Если номера нет — оставьте пустым')),
      h('div', { class: 'field-row' },
        h('label', { class: 'field' }, h('span', null, 'Тональность'), keySel),
        h('label', { class: 'field' }, h('span', null, 'Каподастр'), capoSel),
        h('label', { class: 'field' }, h('span', null, 'Темп, bpm'), tempoInput)
      ),
      h('label', { class: 'field' }, h('span', null, 'Буква B'), noteSel,
        h('div', { class: 'help' }, mixed ? 'В тексте есть и B, и H — это русская нотация: B = си-бемоль, H = си' : 'Как читать B: си-бемоль (русская нотация) или си (английская). H — всегда си')),
      buildTagPicker(meta),
      preview
    );

    foot.append(
      h('button', { class: 'btn', onclick: () => { layer.step = 'paste'; renderLayer(); } }, 'Текст'),
      h('button', { class: 'btn primary', onclick: () => saveDraft(layer) }, icon('check'), layer.type === 'edit' ? 'Сохранить' : 'Добавить в библиотеку')
    );
  }

  function saveDraft(layer) {
    const parsed = layer.parsed || Parser.parseBody(layer.text);
    const meta = layer.meta;
    const title = String(meta.title || '').trim();
    if (!title) {
      const inp = $('.screen-body input');
      if (inp) inp.focus();
      toast('Впишите название песни');
      return;
    }
    const body = Parser.serialize(parsed.blocks);
    const key = Chords.normalizeKey(meta.key, layer.notation || 'ru') || Parser.inferKey(parsed.blocks) || '';
    const tags = Store.normalizeTags(meta.tags || []);
    const rawText = String(layer.text || '');
    const data = {
      title: title, author: String(meta.author || '').trim(), ccli: String(meta.ccli || '').replace(/\s+/g, '').trim(), key: key, currentKey: key,
      capo: Number(meta.capo) || 0, tempo: Number(meta.tempo) || 0, strum: String(meta.strum || '').trim(), tags: tags, body: body,
      raw: rawText, rawNotation: layer.notation === 'en' ? 'en' : 'ru', parserVersion: Parser.VERSION,
      source: meta.url || ''
    };
    if (layer.type === 'edit' && layer.songId) {
      const old = Store.getSong(layer.songId);
      if (old) {
        // Текст песни не меняли (правили только название, темы и т. п.) — исходник и версия парсера остаются прежними.
        if (rawText === old.body) {
          data.raw = old.raw || old.body;
          data.rawNotation = old.rawNotation || 'ru';
          data.parserVersion = Number(old.parserVersion) || 0;
        }
        if (Chords.normalizeKey(old.key) !== key) data.currentKey = key;
      }
      Store.updateSong(layer.songId, data);
      toast('Песня сохранена');
      renderHome();
      openSong(layer.songId);
    } else {
      const song = Store.addSong(data);
      toast('Песня добавлена');
      renderHome();
      openSong(song.id);
    }
  }

  // ============================================================ наружу
  const api = { bind: bind, openAdd: openAdd, openEdit: openEdit, renderEditorScreen: renderEditorScreen, renderPasteStep: renderPasteStep, rawStatus: rawStatus, rawCard: rawCard, copyText: copyText, copyRaw: copyRaw, aiNotation: aiNotation, openAiStep: openAiStep, renderAiStep: renderAiStep, applyAi: applyAi, reparseSong: reparseSong, diffLineCount: diffLineCount, startReparse: startReparse, renderReparseStep: renderReparseStep, applyReparse: applyReparse, SONG_FILE_MAX: SONG_FILE_MAX, readSongFile: readSongFile, addDemoSongsFromMenu: addDemoSongsFromMenu, importSongFileFromMenu: importSongFileFromMenu, pasteFromClipboard: pasteFromClipboard, parseDraft: parseDraft, renderPreviewStep: renderPreviewStep, saveDraft: saveDraft };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (global) global.Editor = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
