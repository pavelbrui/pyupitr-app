/* Пюпитр — локальный мок-провайдер облака для ?cloud=mock (тесты и отладка без сети).
   В обычной сборке файл не подключается: index.html его не грузит, sw.js не кэширует, cloud.js
   подгружает его динамически только при ?cloud=mock (см. loadMockProvider в cloud.js).
   Хранит «сервер» в localStorage (pyupitr.cloud.mockdb), сессию — в sessionStorage.
   Кого изображает мок-пользователь: ?as=mock-b&name=Анна&email=anna@example.org (по умолчанию mock-a «Павел»).
   Помощники (online, deniedError, randomStr, newToken, inviteUrl, INVITE_DAYS, ключи хранилища) приходят из cloud.js через create(env). */
(function (global) {
  'use strict';

  function create(env) {
    const online = env.online, deniedError = env.deniedError, randomStr = env.randomStr, newToken = env.newToken;
    const inviteUrl = env.inviteUrl, INVITE_DAYS = env.INVITE_DAYS;
    const MOCK_DB_KEY = env.MOCK_DB_KEY, MOCK_SESSION_KEY = env.MOCK_SESSION_KEY;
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

  global.CloudMock = { create: create };
})(typeof window !== 'undefined' ? window : globalThis);
