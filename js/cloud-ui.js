/* Пюпитр — облако и меню главного экрана: вход и команда (аккаунт, участники, приглашения, синхронизация),
   пункты меню «⋯» (menuRow, menuGroup, menuItem) и окно «Аккаунт и команда».
   Наружу — window.CloudUI (cloudTeamName, songReadOnly, setReadOnly, teamLockedToast, menuRow, menuGroup, openAccount, …).
   Зависимости из app.js (хелперы UI, Cloud, Store, S, ui, рендер главного экрана и слоя) подставляются через bind(). */
(function (global) {
  'use strict';

  // ============================================================ зависимости (bind из app.js)
  let $, h, icon, iconCls, clear, toast, download, pad2, fmtLong, openDialog, closeDialog, confirmDialog;
  let APP_VERSION, Cloud, S, Store, ui, renderHome, renderLayer, closeLayer, currentLayerSong, openSettings;
  let addDemoSongsFromMenu, importSongFileFromMenu;
  function bind(d) {
    $ = d.$; h = d.h; icon = d.icon; iconCls = d.iconCls; clear = d.clear; toast = d.toast; download = d.download; pad2 = d.pad2; fmtLong = d.fmtLong;
    openDialog = d.openDialog; closeDialog = d.closeDialog; confirmDialog = d.confirmDialog;
    APP_VERSION = d.APP_VERSION; Cloud = d.Cloud; S = d.S; Store = d.Store; ui = d.ui; renderHome = d.renderHome; renderLayer = d.renderLayer;
    closeLayer = d.closeLayer; currentLayerSong = d.currentLayerSong; openSettings = d.openSettings;
    addDemoSongsFromMenu = d.addDemoSongsFromMenu; importSongFileFromMenu = d.importSongFileFromMenu;
  }

  // ============================================================ аккаунт и команда (облако)
  // Всё облачное — необязательное дополнение: без входа и без сети приложение работает как раньше.
  let accountOpen = false;   // открыто окно «Аккаунт и команда» (перерисовывается при изменениях облака)
  let invitePending = '';    // токен приглашения из #invite=…, который ждёт входа

  function cloudUser() { return Cloud ? Cloud.user() : null; }
  function cloudTeams() {
    const st = Cloud ? Cloud.state() : null;
    return st ? Object.keys(st.teams).map(k => st.teams[k]) : [];
  }
  function cloudActiveTeam() { return Cloud && Cloud.user() ? Cloud.activeTeam() : null; }
  function cloudTeamName(id) { const st = Cloud ? Cloud.state() : null; return (st && id && st.teams[id] && st.teams[id].name) || ''; }
  function songReadOnly(s) { return !!(s && s.teamId && Cloud && Cloud.isTeamReadOnly(s.teamId)); }
  function setReadOnly(z) { return !!(z && z.teamId && Cloud && Cloud.isTeamReadOnly(z.teamId)); }
  function teamLockedToast() { toast('Только просмотр: в команде у вас роль «Медиаслужба»', 3200); }

  function tsDate(ts) { const d = new Date(Number(ts) || Date.now()); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function initialsOf(name) {
    const p = String(name || '').trim().split(/\s+/).filter(Boolean);
    return (((p[0] || '')[0] || '') + ((p[1] || '')[0] || '')).toUpperCase() || 'П';
  }
  function avatarNode(url, name, big) {
    if (url) return h('img', { class: 'avatar' + (big ? ' big' : ''), src: url, alt: '', referrerpolicy: 'no-referrer' });
    return h('span', { class: 'avatar av-text' + (big ? ' big' : '') }, initialsOf(name));
  }
  async function copyText(text, ta) {
    let ok = false;
    try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); ok = true; } } catch (e) { ok = false; }
    if (!ok && ta) { try { ta.focus(); ta.select(); ok = document.execCommand && document.execCommand('copy'); } catch (e) { ok = false; } }
    return ok;
  }

  // Кнопка-чип в шапке главного экрана: видна только когда вошли в аккаунт.
  function cloudChip() {
    if (!Cloud || !Cloud.user()) return null;
    const st = Cloud.status();
    const cls = !st.online ? ' off' : ((st.pending || !st.ready || st.syncing) ? ' warn' : ' ok');
    return h('button', { type: 'button', class: 'cloud-chip ' + cls, 'aria-label': 'Аккаунт и команда: ' + st.text, onclick: openAccount }, icon('cloud'), h('span', null, st.short || ''));
  }
  function updateCloudChip() {
    const topbar = $('#home .topbar');
    if (!topbar) return;
    const old = topbar.querySelector('.cloud-chip');
    const next = cloudChip();
    if (old) old.remove();
    if (next) topbar.insertBefore(next, topbar.querySelector('.menu-btn'));
  }
  function accountMenuSub() {
    const u = cloudUser();
    if (!u) return 'Вход через Google, общие песни команды';
    const ts = cloudActiveTeam();
    return (u.name || u.email || 'вы вошли') + (ts ? ' · команда «' + ts.name + '»' : ' · без команды');
  }

  async function doSignIn(btn) {
    const oldHtml = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.textContent = 'Входим…'; }
    let msg = '';
    try {
      const u = await Cloud.signIn();
      msg = u ? ('Вы вошли: ' + (u.name || u.email || '')) : 'Вход отменён';
    } catch (e) {
      msg = Cloud.errText(e);
    }
    // Сначала перерисовываем окно (оно убирает старые всплывающие подсказки), потом показываем сообщение.
    if (accountOpen) renderAccount();
    if (btn && document.body.contains(btn)) { btn.disabled = false; btn.innerHTML = oldHtml; }
    if (msg) toast(msg, 3200);
  }
  function doSignOut() {
    const pending = Cloud.status().pending;
    const go = () => {
      Cloud.signOut().then(() => {
        renderHome();
        openAccount();
        toast('Вы вышли из аккаунта');
      }).catch((e) => toast(Cloud.errText(e), 3800));
    };
    if (pending) confirmDialog('Выйти из аккаунта?', 'Есть неотправленные правки (' + pending + '). Если выйти сейчас, они не попадут в облако.', 'Выйти', go, true);
    else go();
  }
  function doSync() {
    toast('Синхронизация…', 1200);
    Cloud.syncNow().then(() => { if (accountOpen) renderAccount(); renderHome(); toast('Синхронизировано'); })
      .catch((e) => { if (accountOpen) renderAccount(); toast(Cloud.errText(e), 3800); });
  }

  function openAccount() { accountOpen = true; renderAccount(); }

  // Окно «Аккаунт и команда»: перерисовывается целиком, но сохраняет прокрутку, фокус и то, что уже вписано в поля.
  function renderAccount() {
    if (!accountOpen) return;
    const overlay = $('#overlay'), dialog = $('#dialog');
    if (!overlay || !dialog) return;
    const oldScroll = dialog.scrollTop;
    const keep = {};
    const active = document.activeElement;
    const activeKey = active && active.getAttribute ? active.getAttribute('data-keep') : '';
    dialog.querySelectorAll('[data-keep]').forEach((el) => { keep[el.getAttribute('data-keep')] = el.value; });
    clear(dialog); // подсказки (toast) не трогаем: окно то же самое, сообщение о действии должно остаться видно
    dialog.append(h('div', { class: 'grip' }), h('h2', null, 'Аккаунт и команда'));
    for (const n of buildAccountNodes()) if (n) dialog.append(n);
    overlay.hidden = false;
    dialog.scrollTop = oldScroll;
    dialog.querySelectorAll('[data-keep]').forEach((el) => {
      const k = el.getAttribute('data-keep');
      if (k in keep) el.value = keep[k];
    });
    if (activeKey) {
      const el = dialog.querySelector('[data-keep="' + activeKey + '"]');
      if (el) { try { el.focus(); } catch (e) { /* ok */ } }
    }
  }

  function buildAccountNodes() {
    const nodes = [];
    const u = cloudUser();
    if (!u) {
      nodes.push(h('p', { class: 'cloud-lead' }, 'Войдите через Google, чтобы держать общую библиотеку песен и списков служения вместе с командой. Без входа Пюпитр работает как раньше — всё хранится только на этом устройстве.'));
      if (!Cloud || !Cloud.status().online) nodes.push(h('p', { class: 'cloud-note' }, 'Сейчас нет связи с интернетом — вход получится, когда появится сеть.'));
      nodes.push(h('button', { class: 'btn wide primary', style: { marginBottom: '12px' }, onclick: (e) => doSignIn(e.currentTarget) }, icon('user'), 'Войти через Google'));
      nodes.push(h('div', { class: 'cloud-hint' }, icon('users'), h('span', null, 'Участники команды видят и меняют общие песни, а роль «Медиаслужба» — только смотрит. Личные песни остаются личными, пока вы сами не загрузите их в команду.')));
      nodes.push(h('div', { class: 'dialog-row' }, h('button', { class: 'btn', onclick: closeDialog }, 'Закрыть')));
      return nodes;
    }
    const st = Cloud.status();
    nodes.push(h('div', { class: 'acc-card' },
      avatarNode(u.avatarUrl, u.name || u.email, true),
      h('div', { class: 'acc-main' },
        h('div', { class: 'acc-name' }, u.name || 'Без имени'),
        h('div', { class: 'acc-mail' }, u.email || '')
      )
    ));
    nodes.push(h('div', { class: 'cloud-status ' + (!st.online ? 'off' : (st.pending || !st.ready || st.syncing ? 'warn' : 'ok')) },
      icon('cloud'), h('span', null, st.text),
      h('button', { class: 'btn sm', onclick: doSync }, icon('refresh'), 'Обновить')
    ));
    const teams = cloudTeams();
    const ts = cloudActiveTeam();
    if (teams.length) {
      nodes.push(h('div', { class: 'cloud-sec' }, 'Мои команды'));
      nodes.push(h('div', { class: 'menu-card' }, teams.map((t) => h('button', {
        class: 'menu-item' + (ts && ts.id === t.id ? ' on' : ''),
        onclick: () => {
          Cloud.setActiveTeam(t.id).then(() => { renderHome(); if (accountOpen) renderAccount(); }).catch((e) => toast(Cloud.errText(e), 3800));
        }
      },
        icon('users'),
        h('span', { class: 'mi-main' }, h('b', null, t.name), h('span', { class: 'mi-sub' }, Cloud.roleLabel(t.role))),
        ts && ts.id === t.id ? iconCls('check', 'mi-check') : null
      ))));
    }
    if (ts) {
      const myRole = ts.role;
      const ro = myRole === 'media';
      nodes.push(h('div', { class: 'cloud-sec' }, 'Команда «' + ts.name + '»'));
      nodes.push(h('div', { class: 'team-card' },
        h('div', { class: 'team-head' },
          h('div', { class: 'team-name' }, ts.name),
          h('span', { class: 'role-badge ' + myRole }, Cloud.roleLabel(myRole))
        ),
        h('div', { class: 'team-hint' }, Cloud.roleHint(myRole)),
        ro ? h('div', { class: 'cloud-note' }, 'Только просмотр: песни и списки команды нельзя менять.') : null,
        h('div', { class: 'team-actions' },
          myRole === 'owner' ? h('button', { class: 'btn sm primary', onclick: openInviteRoleDialog }, icon('plus'), 'Пригласить участника') : null,
          !ro ? h('button', { class: 'btn sm', onclick: confirmUploadSongs }, icon('upload'), 'Загрузить мои песни в команду') : null
        )
      ));
      const members = ts.members || [];
      nodes.push(h('div', { class: 'cloud-sec' }, 'Участники (' + members.length + ')'));
      if (members.length) nodes.push(h('div', { class: 'member-list' }, members.map((m) => memberRow(m, ts, myRole))));
      else nodes.push(h('p', { class: 'cloud-note' }, 'Список участников появится, когда будет связь с облаком.'));
      if (myRole !== 'owner') nodes.push(h('div', { class: 'dialog-row' }, h('button', { class: 'btn danger', onclick: confirmLeaveTeam }, icon('logout'), 'Выйти из команды')));
      else nodes.push(h('p', { class: 'cloud-hint' }, icon('info'), h('span', null, 'Вы владелец команды — выйти из неё нельзя. Роль участника и удаление — в списке выше.')));
    }
    nodes.push(h('div', { class: 'cloud-sec' }, 'Создать команду'));
    const teamInp = h('input', { type: 'text', maxlength: 60, placeholder: 'Например: Группа прославления', 'aria-label': 'Название команды', 'data-keep': 'teamName', autocomplete: 'off' });
    nodes.push(h('div', { class: 'cloud-form' }, teamInp,
      h('button', { class: 'btn sm primary', onclick: () => {
        const nm = teamInp.value.trim();
        if (!nm) { teamInp.focus(); return; }
        teamInp.value = '';
        Cloud.createTeam(nm).then(() => { renderHome(); if (accountOpen) renderAccount(); toast('Команда «' + nm + '» создана'); })
          .catch((e) => toast(Cloud.errText(e), 3800));
      } }, icon('plus'), 'Создать')));
    nodes.push(h('div', { class: 'cloud-sec' }, 'Вступить по коду'));
    const codeInp = h('input', { type: 'text', maxlength: 24, placeholder: 'Код из приглашения, например iabcd2345', 'aria-label': 'Код приглашения', 'data-keep': 'joinCode', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
    nodes.push(h('div', { class: 'cloud-form' }, codeInp,
      h('button', { class: 'btn sm', onclick: () => joinByCode(codeInp.value) }, icon('key'), 'Вступить')));
    nodes.push(h('div', { class: 'dialog-row' },
      h('button', { class: 'btn', onclick: closeDialog }, 'Закрыть'),
      h('button', { class: 'btn danger', onclick: doSignOut }, icon('logout'), 'Выйти')));
    return nodes;
  }

  function memberRow(m, ts, myRole) {
    const nm = m.name || m.email || 'Участник';
    const me = cloudUser() || {};
    const canManage = myRole === 'owner' && m.role !== 'owner';
    return h('div', { class: 'member-row' },
      avatarNode(m.avatarUrl, nm, false),
      h('div', { class: 'member-main' },
        h('div', { class: 'member-name' }, nm, m.uid === me.uid ? h('span', { class: 'member-you' }, 'это вы') : null),
        m.email ? h('div', { class: 'member-sub' }, m.email) : null,
        canManage ? h('div', { class: 'member-ctl' },
          h('button', { type: 'button', class: 'pill role-pill', 'aria-label': 'Сменить роль', onclick: () => openMemberRoleDialog(m) }, Cloud.roleLabel(m.role), icon('chevD')),
          h('button', { type: 'button', class: 'pill danger-pill', onclick: () => confirmRemoveMember(m) }, icon('trash'), 'Удалить')
        ) : null
      ),
      canManage ? null : h('span', { class: 'role-badge ' + m.role }, Cloud.roleLabel(m.role))
    );
  }

  function openMemberRoleDialog(m) {
    const ts = cloudActiveTeam();
    if (!ts) return;
    const nm = m.name || m.email || 'Участник';
    openDialog('Роль участника', [
      h('p', { class: 'cloud-lead' }, nm + ' — роль в команде «' + ts.name + '».'),
      h('div', { class: 'menu-card' },
        ['musician', 'media'].map((r) => menuRow(r === 'media' ? 'eye' : 'music', Cloud.roleLabel(r), Cloud.roleHint(r), () => {
          Cloud.setRole(m.uid, r).then(() => { openAccount(); toast('Роль: ' + Cloud.roleLabel(r)); })
            .catch((e) => { openAccount(); toast(Cloud.errText(e), 3800); });
        }, { chev: false, mark: m.role === r ? 'check' : null }))
      ),
      h('div', { class: 'dialog-row' }, h('button', { class: 'btn', onclick: openAccount }, 'Назад'))
    ]);
  }
  function confirmRemoveMember(m) {
    const ts = cloudActiveTeam();
    const nm = m.name || m.email || 'Участник';
    confirmDialog('Удалить из команды?', nm + ' потеряет доступ к общей библиотеке команды «' + (ts ? ts.name : '') + '». Песни и списки останутся у остальных участников.', 'Удалить', () => {
      Cloud.removeMember(m.uid).then(() => { openAccount(); toast(nm + ' удалён из команды'); })
        .catch((e) => { openAccount(); toast(Cloud.errText(e), 3800); });
    }, true);
  }
  function confirmLeaveTeam() {
    const ts = cloudActiveTeam();
    if (!ts) return;
    confirmDialog('Выйти из команды?', 'Вы потеряете доступ к общей библиотеке команды «' + ts.name + '». Песни, которые вы загрузили в команду, останутся у вас как личные.', 'Выйти', () => {
      Cloud.leaveTeam().then(() => { renderHome(); openAccount(); toast('Вы вышли из команды «' + ts.name + '»'); })
        .catch((e) => { openAccount(); toast(Cloud.errText(e), 3800); });
    }, true);
  }
  function confirmUploadSongs() {
    const ts = cloudActiveTeam();
    if (!ts) return;
    if (ts.role === 'media') { teamLockedToast(); return; }
    const st = Store.get();
    const songs = st.songs.filter(s => !s.teamId).length;
    const sets = st.sets.filter(z => !z.teamId).length;
    if (!songs && !sets) { toast('Личных песен и списков нет — всё уже в команде'); return; }
    confirmDialog('Загрузить мои песни в команду?', 'В общую библиотеку команды «' + ts.name + '» попадут ваши личные песни (' + songs + ') и списки служения (' + sets + '). Их увидят и смогут менять участники команды. Личные копии останутся у вас.', 'Загрузить', () => {
      Cloud.uploadMySongs().then((r) => {
        toast('Загружено песен: ' + r.songs + ', списков: ' + r.sets);
        renderHome();
      }).catch((e) => toast(Cloud.errText(e), 3800));
    });
  }

  function openInviteRoleDialog() {
    const ts = cloudActiveTeam();
    if (!ts) return;
    openDialog('Пригласить участника', [
      h('p', { class: 'cloud-lead' }, 'Приглашение в команду «' + ts.name + '»: выберите роль, затем отправьте ссылку или короткий код. Приглашение действует ' + Cloud.INVITE_DAYS + ' дней и срабатывает один раз.'),
      h('div', { class: 'menu-card' },
        menuRow('music', 'Музыкант', Cloud.roleHint('musician'), () => createInviteAndShow('musician')),
        menuRow('eye', 'Медиаслужба', Cloud.roleHint('media'), () => createInviteAndShow('media'))
      ),
      h('div', { class: 'dialog-row' }, h('button', { class: 'btn', onclick: openAccount }, 'Назад'))
    ]);
  }
  function createInviteAndShow(role) {
    toast('Создаём приглашение…', 1200);
    Cloud.createInvite(role).then((inv) => openInviteLinkDialog(inv))
      .catch((e) => { openAccount(); toast(Cloud.errText(e), 3800); });
  }
  function openInviteLinkDialog(inv) {
    const ts = cloudActiveTeam();
    const ta = h('textarea', { class: 'share-link', readonly: 'readonly', rows: 3, spellcheck: 'false', onfocus: (e) => { try { e.target.select(); } catch (err) {} } });
    ta.value = inv.url;
    const copy = async () => { const ok = await copyText(inv.url, ta); toast(ok ? 'Ссылка скопирована' : 'Скопируйте ссылку из поля'); };
    openDialog('Приглашение в команду', [
      h('p', { class: 'cloud-lead' }, 'Команда «' + (ts ? ts.name : '') + '» · роль «' + Cloud.roleLabel(inv.role) + '». Действует до ' + fmtLong(tsDate(inv.expiresAt)) + ' (' + Cloud.INVITE_DAYS + ' дней).'),
      h('div', { class: 'invite-code-box' },
        h('div', { class: 'invite-code-label' }, 'Короткий код'),
        h('div', { class: 'invite-code' }, inv.token),
        h('div', { class: 'invite-code-hint' }, 'Его можно продиктовать: ⋯ → «Аккаунт и команда» → «Вступить по коду».')
      ),
      h('label', { class: 'field' }, h('span', null, 'Ссылка-приглашение'), ta),
      h('div', { class: 'dialog-row' },
        h('button', { class: 'btn', onclick: openAccount }, 'Закрыть'),
        typeof navigator.share === 'function' ? h('button', { class: 'btn', onclick: () => {
          try {
            const p = navigator.share({ title: 'Приглашение в команду «' + (ts ? ts.name : '') + '» — Пюпитр', text: 'Код приглашения: ' + inv.token, url: inv.url });
            if (p && p.catch) p.catch(() => {});
          } catch (e) { /* ok */ }
        } }, icon('share'), 'Поделиться…') : null
      ),
      h('button', { class: 'btn primary wide', style: { marginTop: '10px' }, onclick: copy }, icon('clipboard'), 'Скопировать ссылку')
    ]);
  }

  // Вступление по короткому коду из окна «Аккаунт и команда».
  async function joinByCode(raw) {
    const token = Cloud.normCode(raw);
    if (token.length < 5) { toast('Впишите код из приглашения'); return; }
    try {
      const inv = await Cloud.lookupInvite(token);
      if (!inv) { toast('Приглашение не найдено — проверьте код', 3800); return; }
      invitePending = token;
      openInviteLanding(token);
    } catch (e) { toast(Cloud.errText(e), 3800); }
  }

  // Приглашение по ссылке: #invite=<код>. После принятия параметр убирается из адреса.
  function clearInviteHash() {
    if (!/^#invite=/.test(location.hash || '')) return;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { location.hash = ''; }
  }
  async function checkInviteHash() {
    const m = /^#invite=([A-Za-z0-9_-]+)$/.exec(location.hash || '');
    if (!m) return;
    const token = Cloud.normCode(decodeURIComponent(m[1]));
    if (!token) return;
    invitePending = token;
    await openInviteLanding(token);
  }
  function showInviteProblem(msg) {
    openDialog('Приглашение в команду', [
      h('p', { class: 'cloud-lead' }, msg),
      h('div', { class: 'dialog-row' }, h('button', { class: 'btn primary', onclick: () => { invitePending = ''; closeDialog(); clearInviteHash(); } }, 'Понятно'))
    ]);
  }
  async function openInviteLanding(token) {
    if (!Cloud) return;
    if (!Cloud.user()) {
      const online = Cloud.status().online;
      openDialog('Приглашение в команду', [
        h('p', { class: 'cloud-lead' }, 'Вас приглашают в команду в Пюпитре. Войдите через Google — и вы сможете принять приглашение.'),
        online ? null : h('p', { class: 'cloud-note' }, 'Сейчас нет связи с интернетом — откройте ссылку, когда появится сеть.'),
        h('button', { class: 'btn wide primary', style: { marginBottom: '10px' }, onclick: (e) => doSignIn(e.currentTarget) }, icon('user'), 'Войти через Google'),
        h('div', { class: 'dialog-row' }, h('button', { class: 'btn', onclick: () => { invitePending = ''; closeDialog(); clearInviteHash(); } }, 'Не сейчас'))
      ]);
      return;
    }
    let inv = null;
    try { inv = await Cloud.lookupInvite(token); }
    catch (e) { showInviteProblem(Cloud.errText(e)); return; }
    if (!inv) { showInviteProblem('Приглашение не найдено — возможно, ссылка неполная или устарела. Попросите новую.'); return; }
    if (Number(inv.expiresAt) && Number(inv.expiresAt) < Date.now()) { showInviteProblem('Срок приглашения истёк — попросите новую ссылку.'); return; }
    const u = Cloud.user();
    if (cloudTeamName(inv.teamId)) {
      openDialog('Вы уже в команде', [
        h('p', { class: 'cloud-lead' }, 'Вы уже в команде «' + (inv.teamName || cloudTeamName(inv.teamId) || 'Команда') + '».'),
        h('div', { class: 'dialog-row' },
          h('button', { class: 'btn', onclick: () => { invitePending = ''; closeDialog(); clearInviteHash(); } }, 'Закрыть'),
          h('button', { class: 'btn primary', onclick: () => { invitePending = ''; clearInviteHash(); Cloud.setActiveTeam(inv.teamId).then(() => { renderHome(); openAccount(); }).catch((e) => toast(Cloud.errText(e), 3800)); } }, 'Открыть команду'))
      ]);
      return;
    }
    if (inv.acceptedBy && inv.acceptedBy !== u.uid) { showInviteProblem('Это приглашение уже использовано — попросите новую ссылку.'); return; }
    openDialog('Приглашение в команду', [
      h('p', { class: 'cloud-lead' }, 'Вас приглашают в команду «' + (inv.teamName || 'Команда') + '».'),
      h('div', { class: 'invite-role' },
        h('b', null, 'Роль: ' + Cloud.roleLabel(inv.role)),
        h('span', null, Cloud.roleHint(inv.role))
      ),
      h('div', { class: 'dialog-row' },
        h('button', { class: 'btn', onclick: () => { invitePending = ''; closeDialog(); clearInviteHash(); toast('Приглашение не принято'); } }, 'Не сейчас'),
        h('button', { class: 'btn primary', onclick: (e) => acceptInviteClick(token, e.currentTarget) }, icon('check'), 'Вступить'))
    ]);
  }
  async function acceptInviteClick(token, btn) {
    const oldHtml = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.textContent = 'Вступаем…'; }
    try {
      const res = await Cloud.acceptInvite(token);
      invitePending = '';
      clearInviteHash();
      closeDialog();
      renderHome();
      openAccount();
      toast('Вы в команде «' + ((res && res.teamName) || cloudTeamName(res && res.teamId) || 'Команда') + '»');
    } catch (e) {
      if (btn && document.body.contains(btn)) { btn.disabled = false; btn.innerHTML = oldHtml; }
      toast(Cloud.errText(e), 3800);
    }
  }

  // Изменения облака: обновить чип в шапке, окно аккаунта и общий список.
  function onCloudChange(reason) {
    updateCloudChip();
    if (reason === 'items') {
      renderHome();
      if (ui.layer && ui.layer.type === 'song') { if (currentLayerSong()) renderLayer(); else closeLayer(); }
      return;
    }
    if (accountOpen) renderAccount();
    if (reason === 'auth' && invitePending && cloudUser()) openInviteLanding(invitePending);
  }

  // ============================================================ меню главного экрана
  function menuItem(iconName, label, fn, cls) {
    return h('button', { class: 'menu-item ' + (cls || ''), onclick: () => { closeDialog(); fn(); } }, icon(iconName), label);
  }

  // Строка сгруппированного меню: значок, заголовок, подпись и шеврон справа.
  // opts: { chev:false } — без шеврона; { mark:'check' } — своя отметка справа; { cls:'danger' };
  // { dot:true } — оранжевая точка «есть новое» перед шевроном.
  function menuRow(iconName, title, sub, fn, opts) {
    opts = opts || {};
    let mark = null;
    if (opts.mark) { mark = icon(opts.mark); mark.classList.add('mi-check'); }
    else if (opts.chev !== false) { mark = icon('chevR'); mark.classList.add('mi-chev'); }
    const dot = opts.dot ? h('span', { class: 'mi-dot', 'aria-hidden': 'true' }) : null;
    return h('button', { class: 'menu-item' + (opts.cls ? ' ' + opts.cls : ''), onclick: () => { closeDialog(); fn(); } },
      iconName ? icon(iconName) : null,
      h('span', { class: 'mi-main' }, h('b', null, title), sub ? h('span', { class: 'mi-sub' }, sub) : null),
      dot, mark);
  }

  // Группа строк в шторке: необязательный заголовок и карточка со строками.
  function menuGroup(title, rows) {
    return h('div', { class: 'menu-group' },
      title ? h('div', { class: 'menu-sec' }, title) : null,
      h('div', { class: 'menu-card' }, rows));
  }


  // Закрылось любое окно: окно «Аккаунт и команда» больше не открыто.
  function onDialogClosed() { accountOpen = false; }

  // ============================================================ наружу
  const api = { bind: bind, onDialogClosed: onDialogClosed, accountOpen: accountOpen, invitePending: invitePending, cloudUser: cloudUser, cloudTeams: cloudTeams, cloudActiveTeam: cloudActiveTeam, cloudTeamName: cloudTeamName, songReadOnly: songReadOnly, setReadOnly: setReadOnly, teamLockedToast: teamLockedToast, tsDate: tsDate, initialsOf: initialsOf, avatarNode: avatarNode, copyText: copyText, cloudChip: cloudChip, updateCloudChip: updateCloudChip, accountMenuSub: accountMenuSub, doSignIn: doSignIn, doSignOut: doSignOut, doSync: doSync, openAccount: openAccount, renderAccount: renderAccount, buildAccountNodes: buildAccountNodes, memberRow: memberRow, openMemberRoleDialog: openMemberRoleDialog, confirmRemoveMember: confirmRemoveMember, confirmLeaveTeam: confirmLeaveTeam, confirmUploadSongs: confirmUploadSongs, openInviteRoleDialog: openInviteRoleDialog, createInviteAndShow: createInviteAndShow, openInviteLinkDialog: openInviteLinkDialog, joinByCode: joinByCode, clearInviteHash: clearInviteHash, checkInviteHash: checkInviteHash, showInviteProblem: showInviteProblem, openInviteLanding: openInviteLanding, acceptInviteClick: acceptInviteClick, onCloudChange: onCloudChange, menuItem: menuItem, menuRow: menuRow, menuGroup: menuGroup };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (global) global.CloudUI = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
