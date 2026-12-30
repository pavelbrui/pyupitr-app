/* Пюпитр — облако: аккаунт (вход через Google), команды, общая библиотека песен и списков служения.
   Firebase SDK (ES-модули с CDN) подключается лениво — только когда облако реально понадобилось.
   Без сети и без входа приложение работает как раньше: облачные функции просто не показываются.
   Для тестов есть подменяемый слой: window.__pyupitrCloudMock (свой провайдер с тем же набором методов)
   или параметр ?cloud=mock — локальный мок на localStorage (см. createMockProvider). */
(function (global) {
  'use strict';

  const SDK_VERSION = '13.5.1';
  const FIREBASE_CONFIG = {
    projectId: 'pyupitr',
    apiKey: 'AIzaSyA3TRqvWVtRYs7V2UJw3EGR9Yjo-u9W2Co',
    authDomain: 'pyupitr.firebaseapp.com',
    appId: '1:755655292321:web:e526e2aaeb01f788be87e0'
  };
  const INVITE_DAYS = 14;
  const CLOUD_KEY = 'pyupitr.cloud.v1';
  const MOCK_DB_KEY = 'pyupitr.cloud.mockdb';
  const MOCK_SESSION_KEY = 'pyupitr.cloud.mocksession';
  const CODE_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'; // без i, l, o, 0, 1 — чтобы код не перепутать при вводе

  const ROLE_LABEL = { owner: 'Владелец', musician: 'Музыкант', media: 'Медиаслужба' };
  const ROLE_HINT = {
    owner: 'владелец: все права, роли и приглашения',
    musician: 'музыкант: смотрит и меняет песни команды',
    media: 'медиаслужба: только просмотр'
  };

  function roleLabel(role) { return ROLE_LABEL[role] || 'Участник'; }
  function roleHint(role) { return ROLE_HINT[role] || ''; }

  // ------------------------------------------------------------ состояние (localStorage)
  function defaultState() {
    return { v: 1, user: null, activeTeamId: '', teams: {}, outbox: [], lastSync: 0 };
  }
  let state = defaultState();
  let loaded = false;
  function loadState() {
    if (loaded) return;
    loaded = true;
    try {
      const raw = global.localStorage.getItem(CLOUD_KEY);
      if (raw) {
        const s = JSON.parse(raw);
        if (s && typeof s === 'object') {
          state = Object.assign(defaultState(), s);
          if (!state.teams || typeof state.teams !== 'object') state.teams = {};
          if (!Array.isArray(state.outbox)) state.outbox = [];
        }
      }
    } catch (e) { state = defaultState(); }
  }
  function saveState() {
    try { global.localStorage.setItem(CLOUD_KEY, JSON.stringify(state)); } catch (e) { /* переполнено — не критично */ }
  }

  let applying = false;       // сейчас применяем данные из облака — не ставить правки в очередь
  let provider = null;        // выбранный провайдер (Firebase, мок или тестовый)
  let providerInit = null;    // обещание первичного подключения
  let sdkReady = false;
  let sdkFailed = '';
  let syncing = false;
  let lastError = '';
  let authNullTimer = 0;
  let signingOut = false;
  const syncLocks = {};
  const syncAgain = {};
  const listeners = new Set();
  const lockListeners = new Set();
  let syncTimer = 0;

  function online() { return typeof navigator === 'undefined' || navigator.onLine !== false; }
  function emit(reason) { listeners.forEach((fn) => { try { fn(reason || 'status'); } catch (e) { /* слушатель не должен ломать облако */ } }); }
  function notifyLocked() { lockListeners.forEach((fn) => { try { fn(); } catch (e) { /* ok */ } }); }

  function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
  function onLocked(fn) { lockListeners.add(fn); return () => lockListeners.delete(fn); }

  // ------------------------------------------------------------ тексты ошибок
  function errText(e) {
    if (!e) return 'Не получилось — попробуйте ещё раз';
    const code = String(e.code || '');
    const msg = String(e.message || '');
    if (/приглашение|Срок приглашения|В команде|команду/i.test(msg) && !/Firebase|Firestore|network/i.test(msg)) return msg;
    if (code === 'permission-denied' || /permission-denied|Missing or insufficient permissions/i.test(msg)) {
      return 'Нет доступа. Проверьте, что вы в команде и ваша роль позволяет это действие';
    }
    if (code === 'unavailable' || /unavailable|offline|Failed to get document|network/i.test(msg)) {
      return 'Нет связи с облаком — попробуйте, когда появится интернет';
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return 'Вход отменён';
    if (code === 'auth/popup-blocked') return 'Браузер заблокировал окно входа — разрешите всплывающие окна и попробуйте снова';
    if (code === 'auth/unauthorized-domain') return 'Этот адрес не разрешён для входа в Firebase';
    if (code === 'auth/network-request-failed') return 'Нет связи с интернетом — вход не получился';
    if (code === 'auth/operation-not-supported-in-this-environment') return 'В этом браузере вход окном не поддерживается — откройте приложение в Safari или Chrome';
    if (/auth\/.*invalid|auth\/user/i.test(code)) return 'Не получилось войти через Google — попробуйте ещё раз';
    return msg && msg.length < 160 ? msg : 'Не получилось — попробуйте ещё раз';
  }
  function deniedError(text) {
    const e = new Error(text || 'Нет доступа');
    e.code = 'permission-denied';
    return e;
  }
  function isDenied(e) {
    const c = String((e && e.code) || '');
    return c === 'permission-denied' || /permission-denied|Missing or insufficient permissions/i.test(String((e && e.message) || ''));
  }

  // ------------------------------------------------------------ провайдер: Firebase (настоящий)
  async function createFirebaseProvider() {
    const base = 'https://www.gstatic.com/firebasejs/' + SDK_VERSION + '/';
    const [appMod, authMod, fsMod] = await Promise.all([
      import(base + 'firebase-app.js'),
      import(base + 'firebase-auth.js'),
      import(base + 'firebase-firestore.js')
    ]);
    const app = appMod.initializeApp(FIREBASE_CONFIG);
    const auth = authMod.getAuth(app);
    const db = fsMod.getFirestore(app);
    let authCb = null;

    function mapUser(u) {
      if (!u) return null;
      return { uid: u.uid, name: u.displayName || '', email: u.email || '', avatarUrl: u.photoURL || '' };
    }
    function needUser() {
      const u = auth.currentUser;
      if (!u) throw deniedError('Нужно войти в аккаунт');
      return u;
    }
    function isIOS() {
      const ua = String(navigator.userAgent || '');
      return /iP(hone|ad|od)/.test(ua) || (/Macintosh/.test(ua) && Number(navigator.maxTouchPoints) > 1);
    }
    function isStandalone() {
      return navigator.standalone === true || (typeof global.matchMedia === 'function' && global.matchMedia('(display-mode: standalone)').matches);
    }
    // Вход окном Google. В части браузеров окно Google закрыто для связи с нашей страницей (Cross-Origin-Opener-Policy),
    // и Firebase не замечает, что окно закрыли: кнопка «Входим…» зависала бы. Поэтому ловим возврат фокуса
    // на нашу вкладку: окно открылось (мы потеряли фокус) и снова появился фокус, а входа за секунду не случилось —
    // считаем, что окно закрыли. Если вход всё же завершится в окне, onAuthStateChanged сам сообщит о нём.
    function popupSignIn(prov) {
      return new Promise((resolve, reject) => {
        let done = false, blurred = false;
        const onBlur = () => { blurred = true; };
        const onFocus = () => {
          if (!blurred) return;
          setTimeout(() => {
            if (done || auth.currentUser) return;
            done = true; cleanup(); resolve(null);
          }, 1500);
        };
        function cleanup() { global.removeEventListener('blur', onBlur); global.removeEventListener('focus', onFocus); }
        global.addEventListener('blur', onBlur);
        global.addEventListener('focus', onFocus);
        authMod.signInWithPopup(auth, prov).then(
          (res) => { if (done) return; done = true; cleanup(); resolve(res); },
          (e) => { if (done) return; done = true; cleanup(); reject(e); }
        );
      });
    }
    function recFromData(d) {
      return {
        doc: d && typeof d.doc === 'object' && d.doc ? d.doc : {},
        title: String((d && d.title) || ''),
        updatedAt: Number(d && d.updatedAt) || 0,
        updatedBy: String((d && d.updatedBy) || ''),
        deleted: !!(d && d.deleted),
        deletedAt: Number(d && d.deletedAt) || 0
      };
    }

    return {
      kind: 'firebase',
      async init() {
        // после возврата со страницы Google (вход переходом)
        try { await authMod.getRedirectResult(auth); } catch (e) { /* вход не завершён — не беда */ }
        authMod.onAuthStateChanged(auth, (u) => { if (authCb) authCb(mapUser(u)); });
      },
      onAuth(cb) { authCb = cb; },
      currentUser() { return mapUser(auth.currentUser); },
      async signIn() {
        const prov = new authMod.GoogleAuthProvider();
        try { prov.setCustomParameters({ prompt: 'select_account' }); } catch (e) { /* ok */ }
        // На iPhone/Safari и в приложении с экрана «Домой» всплывающие окна ненадёжны — сразу переход на Google и возврат.
        if (isIOS() || isStandalone()) {
          await authMod.signInWithRedirect(auth, prov);
          return null;
        }
        try {
          const res = await popupSignIn(prov);
          return mapUser(res && res.user);
        } catch (e) {
          const code = String((e && e.code) || '');
          if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
            await authMod.signInWithRedirect(auth, prov);
            return null;
          }
          if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return null;
          throw e;
        }
      },
      async signOut() { await authMod.signOut(auth); },
      async saveProfile(p) {
        const u = needUser();
        await fsMod.setDoc(fsMod.doc(db, 'users', u.uid), {
          name: p.name || '', email: p.email || '', avatarUrl: p.avatarUrl || '', createdAt: Date.now()
        }, { merge: true });
      },
      async myTeams() {
        const u = needUser();
        const snap = await fsMod.getDocs(fsMod.query(fsMod.collectionGroup(db, 'members'), fsMod.where('uid', '==', u.uid)));
        const out = [];
        for (const m of snap.docs) {
          const teamId = m.ref.parent.parent.id;
          const t = await fsMod.getDoc(fsMod.doc(db, 'teams', teamId));
          if (t.exists()) out.push({ teamId: teamId, role: m.data().role || 'musician', name: t.data().name || 'Команда' });
        }
        return out;
      },
      async createTeam(name) {
        const u = needUser();
        const teamRef = fsMod.doc(fsMod.collection(db, 'teams'));
        await fsMod.setDoc(teamRef, { name: String(name || '').trim().slice(0, 60), createdBy: u.uid, createdAt: Date.now() });
        const memberData = {
          uid: u.uid, role: 'owner', name: u.displayName || '', email: u.email || '', avatarUrl: u.photoURL || '', joinedAt: Date.now()
        };
        // Второй запрос — отдельно: правила проверяют, что команда уже существует.
        try {
          await fsMod.setDoc(fsMod.doc(db, 'teams', teamRef.id, 'members', u.uid), memberData);
        } catch (e) {
          await fsMod.setDoc(fsMod.doc(db, 'teams', teamRef.id, 'members', u.uid), memberData);
        }
        return teamRef.id;
      },
      async teamMembers(teamId) {
        needUser();
        const snap = await fsMod.getDocs(fsMod.collection(db, 'teams', teamId, 'members'));
        return snap.docs.map((d) => {
          const x = d.data() || {};
          return {
            uid: x.uid || d.id, role: x.role || 'musician', name: x.name || '', email: x.email || '',
            avatarUrl: x.avatarUrl || '', joinedAt: Number(x.joinedAt) || 0
          };
        });
      },
      async createInvite(teamId, teamName, role) {
        const u = needUser();
        const token = newToken();
        const now = Date.now();
        const expiresAt = now + INVITE_DAYS * 86400000;
        await fsMod.setDoc(fsMod.doc(db, 'invites', token), {
          token: token, teamId: teamId, teamName: String(teamName || '').slice(0, 60), role: role === 'media' ? 'media' : 'musician',
          createdBy: u.uid, createdAt: now, expiresAt: expiresAt
        });
        return { token: token, url: inviteUrl(token), expiresAt: expiresAt };
      },
      async getInvite(token) {
        needUser();
        const snap = await fsMod.getDoc(fsMod.doc(db, 'invites', token));
        return snap.exists() ? snap.data() : null;
      },
      async acceptInvite(token) {
        const u = needUser();
        const invRef = fsMod.doc(db, 'invites', token);
        const inv = await fsMod.getDoc(invRef);
        if (!inv.exists()) throw new Error('Приглашение не найдено — возможно, ссылка неполная или устарела');
        const d = inv.data() || {};
        if (Number(d.expiresAt) < Date.now()) throw new Error('Срок приглашения истёк — попросите новую ссылку');
        if (d.acceptedBy && d.acceptedBy !== u.uid) throw new Error('Это приглашение уже использовано');
        const mRef = fsMod.doc(db, 'teams', d.teamId, 'members', u.uid);
        if ((await fsMod.getDoc(mRef)).exists()) return { teamId: d.teamId, role: d.role, already: true, teamName: d.teamName || '' };
        if (!d.acceptedBy) await fsMod.updateDoc(invRef, { acceptedBy: u.uid, acceptedAt: Date.now() });
        await fsMod.setDoc(mRef, {
          uid: u.uid, role: d.role, name: u.displayName || '', email: u.email || '', avatarUrl: u.photoURL || '',
          joinedAt: Date.now(), inviteToken: token
        });
        return { teamId: d.teamId, role: d.role, teamName: d.teamName || '' };
      },
      async leaveTeam(teamId) {
        const u = needUser();
        await fsMod.deleteDoc(fsMod.doc(db, 'teams', teamId, 'members', u.uid));
      },
      async setRole(teamId, uid, role) {
        needUser();
        await fsMod.updateDoc(fsMod.doc(db, 'teams', teamId, 'members', uid), { role: role });
      },
      async removeMember(teamId, uid) {
        needUser();
        await fsMod.deleteDoc(fsMod.doc(db, 'teams', teamId, 'members', uid));
      },
      async pull(teamId) {
        needUser();
        const res = { songs: {}, sets: {} };
        for (const kind of ['songs', 'sets']) {
          const snap = await fsMod.getDocs(fsMod.collection(db, 'teams', teamId, kind));
          for (const d of snap.docs) res[kind][d.id] = recFromData(d.data());
        }
        return res;
      },
      async push(teamId, kind, id, rec) {
        const u = needUser();
        const docData = rec && rec.doc && typeof rec.doc === 'object' ? rec.doc : {};
        const data = {
          doc: docData,
          title: String((rec && rec.title) || docData.title || docData.name || '').slice(0, 200),
          updatedAt: Number(rec && rec.updatedAt) || Date.now(),
          updatedBy: u.uid,
          deleted: !!(rec && rec.deleted)
        };
        if (data.deleted) data.deletedAt = Number(rec && rec.deletedAt) || data.updatedAt;
        await fsMod.setDoc(fsMod.doc(db, 'teams', teamId, kind, id), data);
      }
    };
  }

  // ------------------------------------------------------------ провайдер: локальный мок (?cloud=mock)
  // Хранит «сервер» в localStorage (pyupitr.cloud.mockdb), сессию — в sessionStorage.
  // Кого изображает мок-пользователь: ?as=mock-b&name=Анна&email=anna@example.org (по умолчанию mock-a «Павел»).
  function createMockProvider() {
    const qs = new URLSearchParams(global.location.search || '');
    const meId = qs.get('as') || 'mock-a';
    const meName = qs.get('name') || 'Павел Брюй';
    const meEmail = qs.get('email') || 'pavel@example.org';
    let authCb = null;

    function emptyDb() { return { users: {}, teams: {}, members: {}, songs: {}, sets: {}, invites: {} }; }
    function readDb() {
      try {
        const raw = global.localStorage.getItem(MOCK_DB_KEY);
        if (!raw) return emptyDb();
        const d = JSON.parse(raw);
        return Object.assign(emptyDb(), d && typeof d === 'object' ? d : {});
      } catch (e) { return emptyDb(); }
    }
    function writeDb(db) { try { global.localStorage.setItem(MOCK_DB_KEY, JSON.stringify(db)); } catch (e) { /* ok */ } }
    function session() { try { return global.sessionStorage.getItem(MOCK_SESSION_KEY) || ''; } catch (e) { return ''; } }
    function setSession(uid) {
      try { if (uid) global.sessionStorage.setItem(MOCK_SESSION_KEY, uid); else global.sessionStorage.removeItem(MOCK_SESSION_KEY); } catch (e) { /* ok */ }
    }
    function netCheck() {
      if (!online()) { const e = new Error('offline'); e.code = 'unavailable'; throw e; }
    }
    function me() {
      const uid = session();
      if (!uid) return null;
      const db = readDb();
      return db.users[uid] || null;
    }
    function needMe() { const u = me(); if (!u) throw deniedError('Нужно войти в аккаунт'); return u; }
    function member(teamId, uid) {
      const db = readDb();
      return (db.members[teamId] && db.members[teamId][uid]) || null;
    }
    function needMember(teamId) {
      const u = needMe();
      const m = member(teamId, u.uid);
      if (!m) throw deniedError();
      return { u: u, m: m, db: readDb() };
    }
    function needOwner(teamId) {
      const x = needMember(teamId);
      if (x.m.role !== 'owner') throw deniedError();
      return x;
    }

    return {
      kind: 'mock',
      async init() {
        const db = readDb();
        if (!db.users[meId]) {
          db.users[meId] = { uid: meId, name: meName, email: meEmail, avatarUrl: '' };
          writeDb(db);
        }
        // сессия могла остаться от прошлого запуска с другим ?as= — тогда выходим
        const cur = session();
        if (cur && cur !== meId) setSession('');
        setTimeout(() => { if (authCb) authCb(me()); }, 0);
      },
      onAuth(cb) { authCb = cb; },
      currentUser() { return me(); },
      async signIn() {
        netCheck();
        const db = readDb();
        if (!db.users[meId]) {
          db.users[meId] = { uid: meId, name: meName, email: meEmail, avatarUrl: '' };
          writeDb(db);
        }
        setSession(meId);
        const u = db.users[meId];
        if (authCb) authCb(u);
        return u;
      },
      async signOut() {
        setSession('');
        if (authCb) authCb(null);
      },
      async saveProfile(p) {
        const u = needMe();
        const db = readDb();
        db.users[u.uid] = Object.assign({}, db.users[u.uid], { name: p.name || '', email: p.email || '', avatarUrl: p.avatarUrl || '' });
        writeDb(db);
      },
      async myTeams() {
        netCheck();
        const u = needMe();
        const db = readDb();
        const out = [];
        for (const teamId of Object.keys(db.members)) {
          const m = db.members[teamId] && db.members[teamId][u.uid];
          if (!m) continue;
          const t = db.teams[teamId];
          if (!t) continue;
          out.push({ teamId: teamId, role: m.role, name: t.name || 'Команда' });
        }
        return out;
      },
      async createTeam(name) {
        netCheck();
        const u = needMe();
        const db = readDb();
        const teamId = 't' + randomStr(10);
        db.teams[teamId] = { name: String(name || '').trim().slice(0, 60), createdBy: u.uid, createdAt: Date.now() };
        db.members[teamId] = {};
        db.members[teamId][u.uid] = {
          uid: u.uid, role: 'owner', name: u.name || '', email: u.email || '', avatarUrl: u.avatarUrl || '', joinedAt: Date.now()
        };
        writeDb(db);
        return teamId;
      },
      async teamMembers(teamId) {
        netCheck();
        const x = needMember(teamId);
        const list = x.db.members[teamId] || {};
        return Object.keys(list).map((k) => list[k]);
      },
      async createInvite(teamId, teamName, role) {
        netCheck();
        const x = needOwner(teamId);
        const token = newToken();
        const now = Date.now();
        const expiresAt = now + INVITE_DAYS * 86400000;
        x.db.invites[token] = {
          token: token, teamId: teamId, teamName: String(teamName || '').slice(0, 60), role: role === 'media' ? 'media' : 'musician',
          createdBy: x.u.uid, createdAt: now, expiresAt: expiresAt
        };
        writeDb(x.db);
        return { token: token, url: inviteUrl(token), expiresAt: expiresAt };
      },
      async getInvite(token) {
        netCheck();
        needMe();
        const db = readDb();
        return db.invites[token] || null;
      },
      async acceptInvite(token) {
        netCheck();
        const u = needMe();
        const db = readDb();
        const inv = db.invites[token];
        if (!inv) throw new Error('Приглашение не найдено — возможно, ссылка неполная или устарела');
        if (Number(inv.expiresAt) < Date.now()) throw new Error('Срок приглашения истёк — попросите новую ссылку');
        if (inv.acceptedBy && inv.acceptedBy !== u.uid) throw new Error('Это приглашение уже использовано');
        db.members[inv.teamId] = db.members[inv.teamId] || {};
        if (db.members[inv.teamId][u.uid]) return { teamId: inv.teamId, role: inv.role, already: true, teamName: inv.teamName || '' };
        inv.acceptedBy = u.uid;
        inv.acceptedAt = Date.now();
        db.members[inv.teamId][u.uid] = {
          uid: u.uid, role: inv.role, name: u.name || '', email: u.email || '', avatarUrl: u.avatarUrl || '',
          joinedAt: Date.now(), inviteToken: token
        };
        writeDb(db);
        return { teamId: inv.teamId, role: inv.role, teamName: inv.teamName || '' };
      },
      async leaveTeam(teamId) {
        netCheck();
        const x = needMember(teamId);
        if (x.m.role === 'owner') throw new Error('Владелец не может выйти из команды');
        delete x.db.members[teamId][x.u.uid];
        writeDb(x.db);
      },
      async setRole(teamId, uid, role) {
        netCheck();
        const x = needOwner(teamId);
        const m = x.db.members[teamId] && x.db.members[teamId][uid];
        if (!m) throw new Error('Участник не найден');
        if (m.role === 'owner') throw deniedError();
        m.role = role;
        writeDb(x.db);
      },
      async removeMember(teamId, uid) {
        netCheck();
        const x = needOwner(teamId);
        const m = x.db.members[teamId] && x.db.members[teamId][uid];
        if (!m) return;
        if (m.role === 'owner') throw deniedError();
        delete x.db.members[teamId][uid];
        writeDb(x.db);
      },
      async pull(teamId) {
        netCheck();
        const x = needMember(teamId);
        return {
          songs: JSON.parse(JSON.stringify(x.db.songs[teamId] || {})),
          sets: JSON.parse(JSON.stringify(x.db.sets[teamId] || {}))
        };
      },
      async push(teamId, kind, id, rec) {
        netCheck();
        const x = needMember(teamId);
        if (x.m.role !== 'owner' && x.m.role !== 'musician') throw deniedError();
        const docData = rec && rec.doc && typeof rec.doc === 'object' ? rec.doc : {};
        const data = {
          doc: JSON.parse(JSON.stringify(docData)),
          title: String((rec && rec.title) || docData.title || docData.name || '').slice(0, 200),
          updatedAt: Number(rec && rec.updatedAt) || Date.now(),
          updatedBy: x.u.uid,
          deleted: !!(rec && rec.deleted)
        };
        if (data.deleted) data.deletedAt = Number(rec && rec.deletedAt) || data.updatedAt;
        x.db[kind] = x.db[kind] || {};
        x.db[kind][teamId] = x.db[kind][teamId] || {};
        x.db[kind][teamId][id] = data;
        writeDb(x.db);
      }
    };
  }

  // ------------------------------------------------------------ мелкие помощники
  function randomStr(n) {
    const bytes = new Uint8Array(n);
    if (global.crypto && global.crypto.getRandomValues) global.crypto.getRandomValues(bytes);
    else for (let i = 0; i < n; i++) bytes[i] = Math.floor(Math.random() * 256);
    let s = '';
    for (let i = 0; i < n; i++) s += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
    return s;
  }
  // Токен приглашения = короткий код: «i» + 8 знаков (без похожих букв). Он же в ссылке #invite=<код>.
  function newToken() { return 'i' + randomStr(8); }
  function normCode(v) {
    let s = String(v || '').trim().toLowerCase().replace(/[\s\-_]+/g, '');
    if (!s) return '';
    if (s[0] !== 'i') s = 'i' + s;
    return s;
  }
  function inviteUrl(token) {
    const loc = global.location;
    return loc.origin + loc.pathname + '#invite=' + token;
  }
  function stripTeam(item) {
    const out = {};
    for (const k of Object.keys(item || {})) {
      if (k === 'teamId' || k === 'teamOwn') continue;
      out[k] = item[k];
    }
    return JSON.parse(JSON.stringify(out));
  }
  function recFromWire(r) {
    return {
      doc: r && typeof r.doc === 'object' && r.doc ? r.doc : {},
      title: String((r && r.title) || ''),
      updatedAt: Number(r && r.updatedAt) || 0,
      updatedBy: String((r && r.updatedBy) || ''),
      deleted: !!(r && r.deleted),
      deletedAt: Number((r && r.deletedAt) || 0)
    };
  }

  // ------------------------------------------------------------ подключение и вход
  function ensureProvider() {
    if (provider) return Promise.resolve(provider);
    if (providerInit) return providerInit;
    providerInit = (async () => {
      let p;
      if (global.__pyupitrCloudMock && typeof global.__pyupitrCloudMock === 'object') p = global.__pyupitrCloudMock;
      else if (new URLSearchParams(global.location.search || '').get('cloud') === 'mock') p = createMockProvider();
      else p = await createFirebaseProvider();
      if (!p || typeof p.init !== 'function') throw new Error('Облако недоступно');
      await p.init();
      provider = p;
      sdkReady = true;
      sdkFailed = '';
      if (typeof p.onAuth === 'function') p.onAuth((u) => onProviderUser(u));
      return p;
    })();
    providerInit.catch((e) => { sdkFailed = errText(e); providerInit = null; sdkReady = false; });
    return providerInit;
  }

  function onProviderUser(u) {
    if (u) {
      clearTimeout(authNullTimer);
      if (state.user && state.user.uid !== u.uid) clearTeamsLocal();
      const prev = state.user || {};
      state.user = {
        uid: u.uid, name: u.name || prev.name || '', email: u.email || prev.email || '', avatarUrl: u.avatarUrl || prev.avatarUrl || ''
      };
      saveState();
      emit('auth');
      if (provider && typeof provider.saveProfile === 'function') {
        Promise.resolve().then(() => provider.saveProfile(state.user)).catch(() => { /* профиль необязателен */ });
      }
      refreshTeams().catch(() => { /* покажем статус, когда появится связь */ });
    } else {
      if (signingOut || !state.user) { if (state.user) localSignOut(); return; }
      // Первый ответ «не вошли» бывает до восстановления сессии — дадим секунду и проверим ещё раз.
      clearTimeout(authNullTimer);
      authNullTimer = setTimeout(() => {
        if (provider && typeof provider.currentUser === 'function' && provider.currentUser()) return;
        localSignOut();
      }, 1500);
    }
  }

  function clearTeamsLocal() {
    const ids = Object.keys(state.teams);
    for (const id of ids) unmaterialize(id);
    state.teams = {};
    state.activeTeamId = '';
    state.outbox = [];
    state.lastSync = 0;
  }

  function localSignOut() {
    clearTeamsLocal();
    state.user = null;
    saveState();
    emit('auth');
  }

  async function start() {
    loadState();
    global.addEventListener('online', onOnline);
    global.addEventListener('offline', onOffline);
    if (global.document) global.document.addEventListener('visibilitychange', onVisible);
    emit('status');
    if (!online()) { sdkFailed = 'Нет связи с облаком'; return false; }
    // SDK (модули Firebase с CDN) грузим только когда облако реально нужно: сессия уже была (вход сохранился)
    // или открыта ссылка-приглашение. Иначе — при первом обращении: экран «Аккаунт и команда», кнопка входа.
    const needNow = !!state.user || /^#invite=/.test(String(global.location.hash || ''));
    if (!needNow) return true;
    try {
      await ensureProvider();
      if (state.user && provider && typeof provider.currentUser === 'function') {
        // сессия могла сохраниться в Firebase — onAuthStateChanged сам сообщит; на случай мока — спросим сразу
        const cur = provider.currentUser();
        if (cur && provider.kind === 'mock') onProviderUser(cur);
      }
      return true;
    } catch (e) {
      sdkFailed = errText(e);
      emit('status');
      return false;
    }
  }

  async function signIn() {
    if (!online()) throw new Error('Нет связи с интернетом — вход не получился');
    let p;
    try { p = await ensureProvider(); } catch (e) { throw new Error('Не удалось подключиться к облаку — проверьте интернет'); }
    const u = await p.signIn();
    if (u) { clearTimeout(authNullTimer); onProviderUser(u); }
    return u;
  }

  async function signOut() {
    signingOut = true;
    try { if (provider && typeof provider.signOut === 'function') await provider.signOut(); } catch (e) { /* выйдем локально в любом случае */ }
    signingOut = false;
    localSignOut();
  }

  // ------------------------------------------------------------ команды и участники
  async function refreshTeams() {
    if (!provider || !state.user || !online()) return;
    const list = await provider.myTeams();
    const seen = new Set();
    const prevActive = state.activeTeamId;
    for (const t of list) {
      seen.add(t.teamId);
      const cur = state.teams[t.teamId] || { id: t.teamId, members: [], songs: {}, sets: {}, pulledAt: 0 };
      cur.name = t.name || cur.name || 'Команда';
      cur.role = t.role || cur.role || 'musician';
      state.teams[t.teamId] = cur;
    }
    for (const id of Object.keys(state.teams)) {
      if (seen.has(id)) continue;
      if (prevActive === id) unmaterialize(id);
      delete state.teams[id];
      state.outbox = state.outbox.filter((x) => x.teamId !== id);
    }
    if (!state.activeTeamId || !state.teams[state.activeTeamId]) {
      const next = list.length ? list[0].teamId : '';
      if (next && prevActive && prevActive !== next) unmaterialize(prevActive);
      state.activeTeamId = next;
      if (next) materialize(next);
    }
    saveState();
    emit('team');
    if (state.activeTeamId) {
      try { await loadMembers(state.activeTeamId); } catch (e) { /* не критично */ }
      try { await syncTeam(state.activeTeamId); } catch (e) { /* статус покажет ошибку */ }
    }
  }

  async function loadMembers(teamId) {
    if (!provider || !state.user || !state.teams[teamId]) return [];
    const list = await provider.teamMembers(teamId);
    const arr = (list || []).map((m) => ({
      uid: m.uid, role: m.role || 'musician', name: m.name || '', email: m.email || '', avatarUrl: m.avatarUrl || '',
      joinedAt: Number(m.joinedAt) || 0
    }));
    arr.sort((a, b) => (a.role === 'owner' ? -1 : 0) - (b.role === 'owner' ? -1 : 0) || (a.joinedAt || 0) - (b.joinedAt || 0) || String(a.name).localeCompare(String(b.name), 'ru'));
    state.teams[teamId].members = arr;
    saveState();
    emit('team');
    return arr;
  }

  async function createTeam(name) {
    if (!provider) throw new Error('Нет связи с облаком');
    const nm = String(name || '').trim().slice(0, 60);
    if (!nm) throw new Error('Впишите название команды');
    const teamId = await provider.createTeam(nm);
    state.teams[teamId] = { id: teamId, name: nm, role: 'owner', members: [], songs: {}, sets: {}, pulledAt: 0 };
    const prev = state.activeTeamId;
    if (prev && prev !== teamId) unmaterialize(prev);
    state.activeTeamId = teamId;
    saveState();
    emit('team');
    try { await loadMembers(teamId); } catch (e) { /* ok */ }
    try { await syncTeam(teamId); } catch (e) { /* ok */ }
    return teamId;
  }

  async function setActiveTeam(teamId) {
    if (!teamId || !state.teams[teamId]) return;
    if (state.activeTeamId === teamId) { await syncTeam(teamId); return; }
    if (state.activeTeamId) unmaterialize(state.activeTeamId);
    state.activeTeamId = teamId;
    saveState();
    materialize(teamId);
    emit('team');
    try { await loadMembers(teamId); } catch (e) { /* ok */ }
    try { await syncTeam(teamId); } catch (e) { /* ok */ }
  }

  async function leaveTeam() {
    const teamId = state.activeTeamId;
    if (!teamId || !state.teams[teamId]) return;
    if (!provider) throw new Error('Нет связи с облаком');
    await provider.leaveTeam(teamId);
    unmaterialize(teamId);
    delete state.teams[teamId];
    state.outbox = state.outbox.filter((x) => x.teamId !== teamId);
    const next = Object.keys(state.teams)[0] || '';
    state.activeTeamId = next;
    saveState();
    if (next) { materialize(next); try { await loadMembers(next); } catch (e) {} try { await syncTeam(next); } catch (e) {} }
    emit('team');
  }

  async function setRole(uid, role) {
    const teamId = state.activeTeamId;
    if (!teamId) return;
    if (!provider) throw new Error('Нет связи с облаком');
    await provider.setRole(teamId, uid, role);
    await loadMembers(teamId);
  }

  async function removeMember(uid) {
    const teamId = state.activeTeamId;
    if (!teamId) return;
    if (!provider) throw new Error('Нет связи с облаком');
    await provider.removeMember(teamId, uid);
    await loadMembers(teamId);
  }

  async function createInvite(role) {
    const teamId = state.activeTeamId;
    const ts = state.teams[teamId];
    if (!ts) throw new Error('Сначала выберите команду');
    if (!provider) throw new Error('Нет связи с облаком');
    const res = await provider.createInvite(teamId, ts.name, role === 'media' ? 'media' : 'musician');
    return { token: res.token, url: res.url || inviteUrl(res.token), expiresAt: Number(res.expiresAt) || (Date.now() + INVITE_DAYS * 86400000), role: role === 'media' ? 'media' : 'musician' };
  }

  async function lookupInvite(token) {
    const t = normCode(token);
    if (!t) return null;
    try { await ensureProvider(); } catch (e) { throw new Error('Не удалось подключиться к облаку — проверьте интернет'); }
    const inv = await provider.getInvite(t);
    if (!inv) return null;
    return inv;
  }

  async function acceptInvite(token) {
    const t = normCode(token);
    try { await ensureProvider(); } catch (e) { throw new Error('Не удалось подключиться к облаку — проверьте интернет'); }
    const res = await provider.acceptInvite(t);
    await refreshTeams();
    if (res && res.teamId && state.teams[res.teamId]) await setActiveTeam(res.teamId);
    return res;
  }

  // ------------------------------------------------------------ синхронизация общей библиотеки (LWW + мягкие удаления)
  function teamReadOnly(teamId) {
    if (applying) return false;
    if (!state.user || !teamId) return false;
    const ts = state.teams[teamId];
    return !!(ts && ts.role === 'media');
  }
  function isTeamReadOnly(teamId) { return teamReadOnly(teamId); }

  function mergeRemote(ts, remote) {
    for (const key of ['songs', 'sets']) {
      const rem = (remote && remote[key]) || {};
      for (const id of Object.keys(rem)) {
        const r = recFromWire(rem[id]);
        const cur = ts[key][id];
        if (!cur || (r.updatedAt || 0) > (cur.updatedAt || 0)) ts[key][id] = r;
      }
    }
  }

  // Переносит состояние команды в обычную библиотеку приложения (Store):
  // песни и списки команды живут в общем списке с пометкой teamId, личные остаются личными.
  function materialize(teamId) {
    const ts = state.teams[teamId];
    const Store = global.Store;
    if (!ts || !Store) return;
    applying = true;
    try {
      const st = Store.get();
      const recSongIds = new Set();
      for (const id of Object.keys(ts.songs)) {
        const rec = ts.songs[id];
        const cur = st.songs.find((s) => s.id === id);
        if (rec.deleted) {
          if (cur && cur.teamId === teamId) {
            if (cur.teamOwn) { delete cur.teamId; delete cur.teamOwn; }
            else removeFromStore(st, 'song', id);
          }
          continue;
        }
        recSongIds.add(id);
        const doc = Object.assign({}, rec.doc || {}, { id: id });
        if (!cur) {
          st.songs.push(Store.normalizeSong(Object.assign({}, doc, { teamId: teamId, teamOwn: false, updatedAt: doc.updatedAt || rec.updatedAt })));
        } else if (!cur.teamId) {
          // личная песня с тем же id — она загружена в команду
          Object.assign(cur, Store.normalizeSong(Object.assign({}, doc, { teamId: teamId, teamOwn: true, createdAt: cur.createdAt || doc.createdAt, updatedAt: doc.updatedAt || rec.updatedAt })));
        } else if (cur.teamId === teamId) {
          Object.assign(cur, Store.normalizeSong(Object.assign({}, doc, { teamId: teamId, teamOwn: !!cur.teamOwn, createdAt: cur.createdAt || doc.createdAt, updatedAt: doc.updatedAt || rec.updatedAt })));
        }
      }
      for (let i = st.songs.length - 1; i >= 0; i--) {
        const s = st.songs[i];
        if (s.teamId !== teamId || recSongIds.has(s.id)) continue;
        if (s.teamOwn) { delete s.teamId; delete s.teamOwn; }
        else removeFromStore(st, 'song', s.id);
      }
      // списки служения — так же
      const recSetIds = new Set();
      for (const id of Object.keys(ts.sets)) {
        const rec = ts.sets[id];
        const cur = st.sets.find((z) => z.id === id);
        if (rec.deleted) {
          if (cur && cur.teamId === teamId) {
            if (cur.teamOwn) { delete cur.teamId; delete cur.teamOwn; }
            else removeFromStore(st, 'set', id);
          }
          continue;
        }
        recSetIds.add(id);
        const doc = Object.assign({}, rec.doc || {}, { id: id });
        const norm = Store.normalizeSet(Object.assign({}, doc, { teamId: teamId, teamOwn: cur ? !!cur.teamOwn : false }));
        if (!cur) st.sets.push(norm);
        else if (!cur.teamId) Object.assign(cur, Store.normalizeSet(Object.assign({}, doc, { teamId: teamId, teamOwn: true })));
        else if (cur.teamId === teamId) Object.assign(cur, Store.normalizeSet(Object.assign({}, doc, { teamId: teamId, teamOwn: !!cur.teamOwn })));
      }
      for (let i = st.sets.length - 1; i >= 0; i--) {
        const z = st.sets[i];
        if (z.teamId !== teamId || recSetIds.has(z.id)) continue;
        if (z.teamOwn) { delete z.teamId; delete z.teamOwn; }
        else removeFromStore(st, 'set', z.id);
      }
      // в списках не должно оставаться ссылок на несуществующие песни
      const songIds = new Set(st.songs.map((s) => s.id));
      st.sets.forEach((z) => { z.songIds = (z.songIds || []).filter((id) => songIds.has(id)); });
      Store.saveNow();
    } finally {
      applying = false;
    }
  }

  function removeFromStore(st, kind, id) {
    if (kind === 'song') {
      st.songs = st.songs.filter((s) => s.id !== id);
      st.sets.forEach((z) => { z.songIds = (z.songIds || []).filter((x) => x !== id); });
    } else {
      st.sets = st.sets.filter((z) => z.id !== id);
    }
  }

  function unmaterialize(teamId) {
    const Store = global.Store;
    if (!Store) return;
    applying = true;
    try {
      const st = Store.get();
      for (let i = st.songs.length - 1; i >= 0; i--) {
        const s = st.songs[i];
        if (s.teamId !== teamId) continue;
        if (s.teamOwn) { delete s.teamId; delete s.teamOwn; }
        else st.songs.splice(i, 1);
      }
      for (let i = st.sets.length - 1; i >= 0; i--) {
        const z = st.sets[i];
        if (z.teamId !== teamId) continue;
        if (z.teamOwn) { delete z.teamId; delete z.teamOwn; }
        else st.sets.splice(i, 1);
      }
      const ids = new Set(st.songs.map((s) => s.id));
      st.sets.forEach((z) => { z.songIds = (z.songIds || []).filter((id) => ids.has(id)); });
      Store.saveNow();
    } finally {
      applying = false;
    }
  }

  function queueOutbox(it) {
    state.outbox = state.outbox.filter((x) => !(x.teamId === it.teamId && x.kind === it.kind && x.id === it.id));
    state.outbox.push(it);
  }
  function dropOutbox(it) {
    state.outbox = state.outbox.filter((x) => x !== it);
  }

  // Правка песни или списка на устройстве (вызывается из Store): сразу в локальную копию команды и в очередь отправки.
  function onLocalChange(kind, item, deleted) {
    if (applying || !state.user || !item || !item.teamId) return;
    const teamId = item.teamId;
    const ts = state.teams[teamId];
    if (!ts) return;
    const key = kind === 'set' ? 'sets' : 'songs';
    const prev = ts[key][item.id];
    const at = Math.max(Date.now(), Number(item.updatedAt) || 0, prev ? (prev.updatedAt || 0) + 1 : 0);
    if (kind === 'set') item.updatedAt = at;
    const doc = stripTeam(item);
    const rec = { doc: doc, title: String(doc.title || doc.name || '').slice(0, 200), updatedAt: at, updatedBy: state.user.uid, deleted: !!deleted, deletedAt: deleted ? at : 0 };
    ts[key][item.id] = rec;
    queueOutbox({ kind: kind, teamId: teamId, id: item.id, doc: doc, title: rec.title, deleted: !!deleted, deletedAt: rec.deletedAt, updatedAt: at });
    saveState();
    emit('outbox');
    scheduleSync(teamId);
  }

  function scheduleSync(teamId) {
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      if (!online() || !provider || !state.user) return;
      syncTeam(teamId || state.activeTeamId).catch(() => {});
    }, 500);
  }

  async function flushOutbox(teamId, remote) {
    const items = state.outbox.filter((x) => x.teamId === teamId);
    for (const it of items) {
      const key = it.kind === 'song' ? 'songs' : 'sets';
      const r = remote && remote[key] ? remote[key][it.id] : null;
      const remoteAt = r ? (Number(r.updatedAt) || 0) : 0;
      if ((it.updatedAt || 0) < remoteAt) { dropOutbox(it); continue; } // в облаке новее — наша правка устарела (LWW)
      try {
        await provider.push(teamId, key, it.id, { doc: it.doc, title: it.title, updatedAt: it.updatedAt, deleted: it.deleted, deletedAt: it.deletedAt });
        dropOutbox(it);
      } catch (e) {
        if (isDenied(e)) {
          // роль понизили или доступ убрали: правку не отправляем, возвращаем то, что в облаке
          dropOutbox(it);
          const ts = state.teams[teamId];
          if (ts) {
            const rr = r ? recFromWire(r) : null;
            if (rr) ts[key][it.id] = rr; else delete ts[key][it.id];
            materialize(teamId);
          }
          lastError = errText(e);
          emit('items');
          continue;
        }
        lastError = errText(e);
        break; // нет сети — попробуем позже
      }
    }
    saveState();
  }

  function syncTeam(teamId) {
    teamId = teamId || state.activeTeamId;
    if (!provider || !state.user || !teamId || !state.teams[teamId]) return Promise.resolve();
    if (!online()) return Promise.resolve();
    if (syncLocks[teamId]) { syncAgain[teamId] = true; return syncLocks[teamId]; }
    syncLocks[teamId] = (async () => {
      syncing = true;
      emit('status');
      try {
        const remote = await provider.pull(teamId);
        const ts = state.teams[teamId];
        if (!ts) return;
        mergeRemote(ts, remote);
        materialize(teamId);
        await flushOutbox(teamId, remote);
        ts.pulledAt = Date.now();
        state.lastSync = Date.now();
        lastError = '';
        saveState();
      } catch (e) {
        lastError = errText(e);
      } finally {
        syncing = false;
        delete syncLocks[teamId];
        emit('items');
        if (syncAgain[teamId]) { syncAgain[teamId] = false; syncTeam(teamId); }
      }
    })();
    return syncLocks[teamId];
  }

  // «Загрузить мои песни в команду»: личные песни и списки служения становятся общими (только по нажатию).
  async function uploadMySongs() {
    const teamId = state.activeTeamId;
    const ts = state.teams[teamId];
    if (!ts) throw new Error('Сначала выберите команду');
    if (ts.role === 'media') throw new Error('В команде у вас роль «Медиаслужба» — только просмотр');
    if (!provider) throw new Error('Нет связи с облаком');
    const Store = global.Store;
    const st = Store.get();
    const now = Date.now();
    let songs = 0, sets = 0, i = 0;
    for (const s of st.songs) {
      if (s.teamId) continue;
      const doc = stripTeam(s);
      const at = now + (i++);
      ts.songs[s.id] = { doc: doc, title: String(doc.title || '').slice(0, 200), updatedAt: at, updatedBy: state.user.uid, deleted: false, deletedAt: 0 };
      s.teamId = teamId; s.teamOwn = true;
      queueOutbox({ kind: 'song', teamId: teamId, id: s.id, doc: doc, title: String(doc.title || '').slice(0, 200), deleted: false, deletedAt: 0, updatedAt: at });
      songs++;
    }
    for (const z of st.sets) {
      if (z.teamId) continue;
      const doc = stripTeam(z);
      const at = now + (i++);
      ts.sets[z.id] = { doc: doc, title: String(doc.name || '').slice(0, 200), updatedAt: at, updatedBy: state.user.uid, deleted: false, deletedAt: 0 };
      z.teamId = teamId; z.teamOwn = true;
      queueOutbox({ kind: 'set', teamId: teamId, id: z.id, doc: doc, title: String(doc.name || '').slice(0, 200), deleted: false, deletedAt: 0, updatedAt: at });
      sets++;
    }
    Store.saveNow();
    saveState();
    emit('outbox');
    await syncTeam(teamId);
    return { songs: songs, sets: sets };
  }

  function status() {
    const on = online();
    const pending = state.outbox.length;
    const signedIn = !!state.user;
    if (!signedIn) {
      return { signedIn: false, online: on, pending: 0, syncing: false, ready: sdkReady, short: '', text: 'Вы не вошли' };
    }
    if (!on) {
      return { signedIn: true, online: false, pending: pending, syncing: false, ready: sdkReady, short: 'офлайн', text: pending ? 'Офлайн · ждут отправки: ' + pending : 'Офлайн — правки сохранятся на телефоне' };
    }
    if (!sdkReady) {
      return { signedIn: true, online: true, pending: pending, syncing: false, ready: false, short: '…', text: sdkFailed ? 'Нет связи с облаком' : 'Подключение…' };
    }
    if (syncing) return { signedIn: true, online: true, pending: pending, syncing: true, ready: true, short: '…', text: 'Синхронизация…' };
    if (pending) return { signedIn: true, online: true, pending: pending, syncing: false, ready: true, short: 'отправка', text: 'Есть неотправленные: ' + pending };
    return { signedIn: true, online: true, pending: 0, syncing: false, ready: true, short: 'синхр.', text: lastError ? 'Не синхронизировано: ' + lastError : 'Синхронизировано' };
  }

  function onOnline() {
    emit('status');
    if (!state.user) return; // без входа облако не подключаем — SDK загрузится при первом обращении
    ensureProvider().then(() => {
      if (!provider) return;
      if (!state.activeTeamId) return refreshTeams().catch(() => {});
      return refreshTeams().then(() => syncTeam(state.activeTeamId));
    }).catch(() => {});
  }
  function onOffline() { emit('status'); }
  function onVisible() {
    if (global.document && global.document.hidden) return;
    if (!state.user || !online() || !provider) return;
    const last = state.lastSync || 0;
    if (Date.now() - last > 60000) syncTeam(state.activeTeamId).catch(() => {});
  }

  async function syncNow() {
    if (!state.user) return;
    if (!online()) throw new Error('Нет связи с интернетом');
    try { await ensureProvider(); } catch (e) { throw new Error('Не удалось подключиться к облаку — проверьте интернет'); }
    await refreshTeams();
    if (state.activeTeamId) await syncTeam(state.activeTeamId);
    if (lastError) throw new Error(lastError);
  }

  function activeTeam() {
    return state.activeTeamId ? (state.teams[state.activeTeamId] || null) : null;
  }

  global.Cloud = {
    start: start,
    subscribe: subscribe,
    onLocked: onLocked,
    notifyLocked: notifyLocked,
    status: status,
    state: function () { loadState(); return state; },
    activeTeam: activeTeam,
    user: function () { loadState(); return state.user; },
    isTeamReadOnly: isTeamReadOnly,
    roleLabel: roleLabel,
    roleHint: roleHint,
    INVITE_DAYS: INVITE_DAYS,
    inviteUrl: inviteUrl,
    normCode: normCode,
    errText: errText,
    signIn: signIn,
    signOut: signOut,
    refreshTeams: refreshTeams,
    createTeam: createTeam,
    setActiveTeam: setActiveTeam,
    leaveTeam: leaveTeam,
    setRole: setRole,
    removeMember: removeMember,
    createInvite: createInvite,
    lookupInvite: lookupInvite,
    acceptInvite: acceptInvite,
    uploadMySongs: uploadMySongs,
    syncNow: syncNow,
    syncTeam: syncTeam,
    onLocalChange: onLocalChange,
    _mock: {
      dump: function () { try { return JSON.parse(global.localStorage.getItem(MOCK_DB_KEY) || 'null'); } catch (e) { return null; } },
      load: function (json) { global.localStorage.setItem(MOCK_DB_KEY, JSON.stringify(json)); },
      reset: function () { try { global.localStorage.removeItem(MOCK_DB_KEY); global.sessionStorage.removeItem(MOCK_SESSION_KEY); } catch (e) { /* ok */ } }
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
