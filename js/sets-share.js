/* Пюпитр — «Поделиться списком» (ссылка #set=… без сервера), «Список из ссылки», «Играли на служении»,
   история и темы (теги) песен. Наружу — window.SetsShare (shareSet, checkShareHash, openPlayedDialog, openTagsDialog, …).
   Зависимости из app.js (хелперы UI, Store, ui, рендер главного экрана и слоя, SetShare) подставляются через bind(). */
(function (global) {
  'use strict';

  // ============================================================ зависимости (bind из app.js)
  let $, h, icon, clear, toast, plural, todayStr, fmtLong, openDialog, closeDialog;
  let Store, SetShare, S, ui, renderLayer, renderHome;
  function bind(d) {
    $ = d.$; h = d.h; icon = d.icon; clear = d.clear; toast = d.toast; plural = d.plural; todayStr = d.todayStr;
    fmtLong = d.fmtLong; openDialog = d.openDialog; closeDialog = d.closeDialog;
    Store = d.Store; SetShare = d.SetShare; S = d.S; ui = d.ui; renderLayer = d.renderLayer; renderHome = d.renderHome;
  }

  // ============================================================ «Поделиться списком» (ссылка без сервера)
  let shareHashPending = false; // открыта шторка «Список из ссылки» — при закрытии убрать #set=… из адреса
  function shareNorm(s) { return String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim(); }
  function findSongByTitleAuthor(title, author) {
    const t = shareNorm(title), a = shareNorm(author);
    return Store.get().songs.find(s => shareNorm(s.title) === t && shareNorm(s.author) === a) || null;
  }
  function clearShareHash() {
    if (!/^#set=/.test(location.hash || '')) return;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { location.hash = ''; }
  }
  async function shareSet(set) {
    const songs = set.songIds.map(id => Store.getSong(id)).filter(Boolean);
    if (!songs.length) { toast('В списке нет песен'); return; }
    if (!window.SetShare) { toast('Не удалось создать ссылку'); return; }
    let token;
    try { token = await SetShare.encode(SetShare.buildPayload(set.name, songs)); } catch (e) { token = ''; }
    if (!token) { toast('Не удалось создать ссылку'); return; }
    const url = location.origin + location.pathname + '#set=' + token;
    openShareDialog(set.name, songs.length, url);
  }
  function openShareDialog(name, count, url) {
    const ta = h('textarea', { class: 'share-link', readonly: 'readonly', rows: 3, spellcheck: 'false', onfocus: (e) => { try { e.target.select(); } catch (err) {} } });
    ta.value = url;
    const copy = async () => {
      let ok = false;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(url); ok = true; }
      } catch (e) { ok = false; }
      if (!ok) {
        try { ta.focus(); ta.select(); ok = document.execCommand && document.execCommand('copy'); } catch (e) { ok = false; }
      }
      toast(ok ? 'Ссылка скопирована' : 'Скопируйте ссылку из поля');
    };
    const nodes = [
      h('p', { class: 'share-lead' }, 'Список «' + name + '» · ' + count + ' ' + plural(count, 'песня', 'песни', 'песен') + '. Откройте ссылку на другом устройстве — Пюпитр предложит добавить песни в библиотеку.'),
      h('label', { class: 'field' }, h('span', null, 'Ссылка на список'), ta),
      h('div', { class: 'dialog-row' },
        h('button', { class: 'btn', onclick: closeDialog }, 'Закрыть'),
        typeof navigator.share === 'function' ? h('button', { class: 'btn', onclick: () => {
          try {
            const p = navigator.share({ title: 'Список «' + name + '» — Пюпитр', url: url });
            if (p && p.catch) p.catch(() => {});
          } catch (e) {}
        } }, 'Поделиться…') : null,
        h('button', { class: 'btn primary', onclick: copy }, icon('clipboard'), 'Скопировать ссылку')
      )
    ];
    openDialog('Поделиться ссылкой', nodes);
  }
  async function checkShareHash() {
    const m = /^#set=(.+)$/.exec(location.hash || '');
    if (!m) return;
    if (shareHashPending) return;
    let payload = null;
    try { payload = await SetShare.decode(decodeURIComponent(m[1])); } catch (e) { payload = null; }
    if (!payload || !payload.s.length) {
      clearShareHash();
      toast('Ссылка на список повреждена или не подходит');
      return;
    }
    openImportShareDialog(payload);
  }
  function openImportShareDialog(payload) {
    shareHashPending = true;
    const total = payload.s.length;
    const fresh = payload.s.filter(x => !findSongByTitleAuthor(x.title, x.author));
    const already = total - fresh.length;
    const list = h('ul', { class: 'share-list' });
    payload.s.slice(0, 10).forEach(x => list.append(h('li', null, x.title)));
    if (total > 10) list.append(h('li', { class: 'share-more' }, '… и ещё ' + (total - 10)));
    const name = payload.n || 'Список из ссылки';
    let note;
    if (!fresh.length) note = 'Все эти песни уже есть в вашей библиотеке — добавим только список.';
    else if (already) note = 'Уже есть в библиотеке: ' + already + ' — их не будем дублировать. Новых песен: ' + fresh.length + '.';
    else note = 'Песни добавятся в вашу библиотеку и в список «' + name + '» в этом порядке.';
    openDialog('Список из ссылки', [
      h('p', { class: 'share-lead' }, '«' + name + '» · ' + total + ' ' + plural(total, 'песня', 'песни', 'песен')),
      list,
      h('p', { class: 'share-note' }, note),
      h('div', { class: 'dialog-row' },
        h('button', { class: 'btn', onclick: () => { closeDialog(); toast('Список не добавлен'); } }, 'Не добавлять'),
        h('button', { class: 'btn primary', onclick: () => addSongsFromShare(payload) }, fresh.length ? 'Добавить песни в библиотеку' : 'Добавить список')
      )
    ]);
  }
  function addSongsFromShare(payload) {
    const st = Store.get();
    const ids = [];
    let added = 0;
    for (const x of payload.s) {
      let s = findSongByTitleAuthor(x.title, x.author);
      if (!s) { s = Store.addSong({ title: x.title, author: x.author, key: x.key, body: x.body, tags: x.tags }); added++; }
      ids.push(s.id);
    }
    const base = payload.n || 'Список из ссылки';
    let set = st.sets.find(z => shareNorm(z.name) === shareNorm(base) && ids.every(id => z.songIds.includes(id)));
    const reused = !!set;
    if (!set) {
      let nm = base, k = 2;
      while (st.sets.some(z => shareNorm(z.name) === shareNorm(nm))) nm = base + ' (' + (k++) + ')';
      set = Store.addSet(nm);
      for (const id of ids) Store.addToSet(set.id, id);
    }
    Store.saveNow();
    closeDialog();
    ui.tab = 'sets'; ui.setId = set.id; ui.picking = false; ui.query = '';
    renderHome();
    if (added) toast('Добавлено новых песен: ' + added);
    else if (reused) toast('Этот список уже есть — открыли его');
    else toast('Песни уже были в библиотеке — список добавлен');
  }

  function openPlayedDialog(song) {
    const lp = Store.lastPlayed(song);
    const today = todayStr();
    const dateInp = h('input', { type: 'date', value: today, max: today });
    const svcInp = h('input', { type: 'text', placeholder: 'Например: Воскресное служение', maxlength: 60, value: lp && lp.date === today ? (lp.service || '') : '' });
    const names = [];
    for (const set of Store.get().sets) if (set.name && !names.includes(set.name)) names.push(set.name);
    for (const nm of Store.playedServices()) if (!names.includes(nm)) names.push(nm);
    const chips = names.length ? h('div', { class: 'chip-row' }, names.slice(0, 8).map(nm =>
      h('button', { class: 'pill', type: 'button', onclick: () => { svcInp.value = nm; } }, nm))) : null;
    openDialog('Играли на служении', [
      h('label', { class: 'field' }, h('span', null, 'Дата'), dateInp),
      h('label', { class: 'field' }, h('span', null, 'Служение (необязательно)'), svcInp),
      chips,
      h('div', { class: 'dialog-row' },
        h('button', { class: 'btn', onclick: closeDialog }, 'Отмена'),
        h('button', { class: 'btn primary', onclick: () => {
          const date = /^\d{4}-\d{2}-\d{2}$/.test(dateInp.value) ? dateInp.value : todayStr();
          const service = svcInp.value.trim();
          Store.markPlayed(song.id, { date: date, service: service });
          closeDialog();
          if (ui.layer && ui.layer.type === 'song') renderLayer();
          renderHome();
          toast('Отмечено: ' + fmtLong(date) + (service ? ' · ' + service : ''));
        } }, icon('check'), 'Отметить')
      )
    ]);
  }

  function openHistoryDialog(song) {
    const cur = Store.getSong(song.id) || song;
    const list = (cur.played || []).slice().sort((a, b) => (b.at || 0) - (a.at || 0));
    const rows = list.length ? list.map(p => h('div', { class: 'hist-row' },
      h('div', { class: 'hist-main' },
        h('b', null, fmtLong(p.date)),
        p.service ? h('span', null, p.service) : null
      ),
      h('button', { class: 'iconbtn sm', 'aria-label': 'Удалить отметку', onclick: () => {
        Store.unmarkPlayed(cur.id, p.date);
        renderHome();
        if (ui.layer && ui.layer.type === 'song') renderLayer();
        openHistoryDialog(Store.getSong(cur.id) || cur);
      } }, icon('x'))
    )) : [h('p', { style: { color: 'var(--muted)', margin: '0 0 8px' } }, 'Пока не отмечено.')];
    openDialog('История песни', [
      h('p', { class: 'hist-title' }, cur.title),
      h('div', { class: 'hist-list' }, rows),
      h('div', { class: 'dialog-row' },
        h('button', { class: 'btn', onclick: closeDialog }, 'Закрыть'),
        h('button', { class: 'btn primary', onclick: () => openPlayedDialog(cur) }, icon('plus'), 'Отметить')
      )
    ]);
  }

  // ============================================================ темы (теги)
  // Выбор тем: чипы существующих тем (нажатие — выбрать/снять) + поле для новой темы.
  // Хранит выбор в meta.tags (массив строк).
  function buildTagPicker(meta, label) {
    if (!Array.isArray(meta.tags)) meta.tags = Store.normalizeTags(meta.tags || []);
    const all = Store.allTags().map(t => t.name);
    const inp = h('input', { type: 'text', placeholder: 'Новая тема', maxlength: 30, 'aria-label': 'Новая тема' });
    const chips = h('div', { class: 'chip-row tags-chips' });
    const render = () => {
      clear(chips);
      const names = all.slice();
      for (const t of meta.tags) if (!names.some(x => Store.tagKey(x) === Store.tagKey(t))) names.push(t);
      if (!names.length) chips.append(h('span', { class: 'tags-empty' }, 'Тем пока нет — впишите первую в поле выше.'));
      for (const name of names) {
        const on = meta.tags.some(x => Store.tagKey(x) === Store.tagKey(name));
        chips.append(h('button', {
          class: 'pill' + (on ? ' on' : ''), type: 'button', 'aria-pressed': String(on),
          onclick: () => {
            if (on) meta.tags = meta.tags.filter(x => Store.tagKey(x) !== Store.tagKey(name));
            else meta.tags.push(name);
            render();
          }
        }, on ? icon('check') : null, name));
      }
    };
    const add = () => {
      const t = Store.normalizeTags([inp.value])[0];
      if (!t) { inp.focus(); return; }
      if (!meta.tags.some(x => Store.tagKey(x) === Store.tagKey(t))) meta.tags.push(t);
      if (!all.some(x => Store.tagKey(x) === Store.tagKey(t))) all.push(t);
      inp.value = '';
      render();
    };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
    render();
    return h('div', { class: 'tags-pick' },
      h('div', { class: 'field' }, h('span', null, label || 'Темы (нажмите, чтобы выбрать, или добавьте новую)'),
        h('div', { class: 'tag-add' }, inp, h('button', { class: 'btn sm', type: 'button', onclick: add }, icon('plus'), 'Добавить'))),
      chips
    );
  }

  function openTagsDialog(song) {
    const cur = Store.getSong(song.id) || song;
    const meta = { tags: (cur.tags || []).slice() };
    openDialog('Темы песни', [
      h('p', { class: 'hist-title' }, cur.title),
      buildTagPicker(meta, 'Выберите темы или добавьте новую'),
      h('div', { class: 'dialog-row' },
        h('button', { class: 'btn', onclick: closeDialog }, 'Отмена'),
        h('button', { class: 'btn primary', onclick: () => {
          const tags = Store.normalizeTags(meta.tags);
          Store.setTags(cur.id, tags);
          closeDialog();
          if (ui.layer && ui.layer.type === 'song') renderLayer();
          renderHome();
          toast(tags.length ? 'Темы: ' + tags.join(', ') : 'Темы убраны');
        } }, icon('check'), 'Сохранить'))
    ]);
  }

  // Закрылось любое окно: если шторка «Поделиться списком» открыта по ссылке #share=… — убрать хвост из адреса.
  function onDialogClosed() {
    if (shareHashPending) { shareHashPending = false; clearShareHash(); }
  }

  // ============================================================ наружу
  const api = { bind: bind, onDialogClosed: onDialogClosed, shareHashPending: shareHashPending, shareNorm: shareNorm,
    findSongByTitleAuthor: findSongByTitleAuthor, clearShareHash: clearShareHash, shareSet: shareSet, openShareDialog: openShareDialog,
    checkShareHash: checkShareHash, openImportShareDialog: openImportShareDialog, addSongsFromShare: addSongsFromShare,
    openPlayedDialog: openPlayedDialog, openHistoryDialog: openHistoryDialog, buildTagPicker: buildTagPicker, openTagsDialog: openTagsDialog };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (global) global.SetsShare = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
