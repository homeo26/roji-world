// Online play over the Firebase Realtime Database: anonymous sign-in and one lasting room at rooms/<CODE>.
// The database rules (online/database.rules.json in the project notes) allow: a new room takes a free code
// and one seat (seats/roji or seats/homama holds the player's user id); anyone signed in who knows the code
// can take a free seat; only the two seat holders read the room; each writes only its own kid at p/<uid>
// (removed when that player leaves or disconnects); shared moments are events at ev/<id>; the room's saved
// progress is at save/<key> (src/online/save.js); while a player is in a minigame with the other, that
// game's live progress is at g/<uid> (src/online/together.js), removed like p/<uid>. A seat holder can free the other seat, hand their own seat
// to their Google account, or delete the room. Nothing is deleted when a player leaves.
import { initializeApp, deleteApp } from '../../vendor/firebase/firebase-app.js';
import { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, inMemoryPersistence, signInAnonymously, GoogleAuthProvider, linkWithPopup, signInWithCredential, updateCurrentUser, browserPopupRedirectResolver } from '../../vendor/firebase/firebase-auth.js';
import { getDatabase, ref, get, set, update, remove, push, query, orderByChild, startAt, endAt, onValue, onChildAdded, onDisconnect, serverTimestamp, goOnline, goOffline } from '../../vendor/firebase/firebase-database.js';
import { FIREBASE } from './config.js';
import { CODE_CHARS } from './codes.js';

const timeout = (p, ms, what) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(Object.assign(new Error(`${what} timed out`), { code: 'timeout' })), ms))]);
export const denied = (e) => /permission/i.test(e?.code || '') || /permission/i.test(e?.message || '');
export const otherKid = (k) => (k === 'roji' ? 'homama' : 'roji');
const seatOf = (seats, uid) => (seats?.roji === uid ? 'roji' : seats?.homama === uid ? 'homama' : null);
const EVENTS_KEPT = 120000; // older events are only history: the next player to arrive clears them
const EVENTS_FRESH = 15000; // after a gap in listening, older events (an invitation, a question) have passed
const CHECKS = 4; // refusals in a row, over about ten seconds, before a room counts as gone

function newCode() {
  const b = new Uint32Array(6);
  crypto.getRandomValues(b);
  return [...b].map((v) => CODE_CHARS[v % CODE_CHARS.length]).join('');
}

export class Net {
  constructor() {
    this.app = null;
    this.uid = null;
    this.code = null;
    this.seat = null; // 'roji' | 'homama': the kid this player has in the room
    this.seats = null;
    this.other = null; // the other seat holder's uid
    this.handover = null;
    this.connected = false;
    this.offset = 0; // server clock minus this clock (ms)
    this.subs = [];
    this.h = {};
  }

  // Sign in (once). Throws when Firebase cannot be reached.
  async init() {
    if (this.uid) return this.uid;
    if (!this.app) {
      this.app = initializeApp(FIREBASE, 'roji-world-online');
      // localStorage first: the IndexedDB store polls across tabs, which times out on a busy phone
      this.auth = initializeAuth(this.app, { persistence: [browserLocalPersistence, indexedDBLocalPersistence, inMemoryPersistence] });
      this.db = getDatabase(this.app, FIREBASE.databaseURL);
      onValue(ref(this.db, '.info/connected'), (s) => {
        this.connected = !!s.val();
        if (this.connected && this.code) {
          // a new connection forgets the old one's
          onDisconnect(this.r(`p/${this.uid}`)).remove().catch(() => {});
          onDisconnect(this.r(`g/${this.uid}`)).remove().catch(() => {});
        }
        this.h.onConnection?.(this.connected);
      });
      onValue(ref(this.db, '.info/serverTimeOffset'), (s) => (this.offset = s.val() || 0));
    }
    await timeout(this.auth.authStateReady(), 12000, 'sign-in');
    if (!this.auth.currentUser) await timeout(signInAnonymously(this.auth), 12000, 'sign-in');
    this.uid = this.auth.currentUser.uid;
    return this.uid;
  }

  // The seat is kept with a Google account (it comes back on any device after signing in with Google)
  google() {
    return !!this.auth?.currentUser?.providerData?.some((p) => p.providerId === 'google.com');
  }

  serverNow() {
    return Date.now() + this.offset;
  }

  r(path = '') {
    return ref(this.db, `rooms/${this.code}${path ? '/' + path : ''}`);
  }

  // A new room with a free code and our seat in it. Returns the code.
  async create(seat) {
    await this.init();
    goOnline(this.db);
    for (let i = 0; i < 6; i++) {
      const code = newCode();
      try {
        await timeout(update(ref(this.db, `rooms/${code}`), { created: serverTimestamp(), [`seats/${seat}`]: this.uid }), 12000, 'create');
      } catch (e) {
        if (denied(e)) continue; // the code is taken: try another
        throw e;
      }
      this.code = code;
      this.seat = seat;
      this.seats = { [seat]: this.uid };
      await this.enter();
      return code;
    }
    throw Object.assign(new Error('no free code'), { code: 'nocode' });
  }

  async readSeats() {
    try {
      return (await timeout(get(this.r('seats')), 12000, 'join')).val() || {};
    } catch (e) {
      if (denied(e)) return null; // not our room (yet)
      throw e;
    }
  }

  // The room's saved progress ({ key: value }); readable once we have a seat
  async readSave(code) {
    await this.init();
    goOnline(this.db);
    return (await get(ref(this.db, `rooms/${code}/save`))).val() || {};
  }

  // Back to our seat, or take a free one (prefer: the kid to ask for first). Returns { seat, other, otherState }.
  async join(code, prefer = 'roji') {
    await this.init();
    goOnline(this.db);
    this.code = code;
    try {
      let seats = await this.readSeats();
      let seat = seatOf(seats, this.uid);
      if (!seat) {
        // A taken seat is refused, which is how we find the free one: keep that refusal out of the console
        const warn = console.warn;
        console.warn = (...a) => !/FIREBASE WARNING: set at \/rooms\/[A-Z0-9]+\/seats\/\w+ failed: permission_denied/.test(a.join(' ')) && warn(...a);
        try {
          for (const kid of [prefer, otherKid(prefer)]) {
            try {
              await timeout(set(this.r(`seats/${kid}`), this.uid), 12000, 'join');
              seat = kid;
              break;
            } catch (e) {
              if (!denied(e)) throw e;
            }
          }
        } finally {
          console.warn = warn;
        }
        if (!seat) throw Object.assign(new Error('room full'), { code: 'full' });
        seats = (await this.readSeats()) || { [seat]: this.uid };
      }
      this.seat = seat;
      this.seats = seats;
      const other = seats[otherKid(seat)] || null;
      const otherState = other ? (await timeout(get(this.r(`p/${other}`)), 12000, 'join')).val() : null;
      await this.enter();
      return { seat, other, otherState };
    } catch (e) {
      this.code = null;
      this.seat = null;
      throw e;
    }
  }

  async enter() {
    this.joinedAt = this.serverNow();
    await timeout(onDisconnect(this.r(`p/${this.uid}`)).remove(), 12000, 'join');
    onDisconnect(this.r(`g/${this.uid}`)).remove().catch(() => {});
    // Clear old events so the room does not grow
    get(query(this.r('ev'), orderByChild('t'), endAt(this.serverNow() - EVENTS_KEPT)))
      .then((s) => {
        const gone = {};
        s.forEach((c) => void (gone[c.key] = null));
        if (Object.keys(gone).length && this.code) return update(this.r('ev'), gone);
      })
      .catch(() => {});
  }

  // Listen to the room. h: { onSeats(seats), onOther(uid | null), onState(value | null), onEvent(ev), onClosed(why), onConnection(on), onUser(), onTrouble(on), onHealed() }
  watch(h) {
    this.h = h;
    this.evFrom = this.joinedAt - 4000;
    this.evSeen = 0;
    this.listen();
  }

  listen() {
    const fail = () => this.check('denied');
    const from = this.evFrom;
    this.subs.push(
      onValue(
        this.r('seats'),
        (s) => {
          const v = s.val() || {};
          if (v[this.seat] !== this.uid && v[this.seat] !== this.handover) return this.check('seat');
          this.seats = v;
          this.watchOther(v[otherKid(this.seat)] || null);
          this.h.onSeats?.(v);
        },
        fail,
      ),
    );
    this.subs.push(
      onChildAdded(
        query(this.r('ev'), orderByChild('t'), startAt(from)),
        (s) => {
          const v = s.val();
          if (!v || typeof v.t !== 'number' || v.t < from) return;
          if (v.t > this.evSeen) this.evSeen = v.t;
          if (v.from === this.uid) return;
          let data = null;
          try {
            data = v.data ? JSON.parse(v.data) : null;
          } catch {
            return;
          }
          this.h.onEvent?.({ id: s.key, type: String(v.type), t: v.t, data });
        },
        fail,
      ),
    );
  }

  // A read was refused, or the seats do not show us. That can be a passing thing (a token being renewed,
  // a reconnect), so nothing is concluded from it: the seats are read again, a few times and only while
  // connected. Still ours: the listeners start again and the room carries on. Refused every time: the room
  // is gone or the seat went to someone else, and only then is the room closed (onClosed).
  async check(why) {
    if (!this.code || this.quiet || this.checking) return;
    this.checking = true;
    const code = this.code;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    let refused = 0;
    let healed = false;
    this.h.onTrouble?.(true);
    try {
      // expected: the other player said the room is being deleted (or our seat freed): one refusal confirms it
      const need = () => (this.expected ? 1 : CHECKS);
      while (this.code === code && refused < need()) {
        if (!this.connected) {
          await wait(1000); // offline: the room cannot be asked, so it is still ours
          continue;
        }
        let seats;
        try {
          if (refused === 1) await timeout(this.auth.currentUser.getIdToken(true), 8000, 'token'); // a stale token is the usual reason
          seats = await this.readSeats();
        } catch {
          await wait(2000); // no answer: ask again
          continue;
        }
        if (this.code !== code || this.quiet) return;
        if (seats && (seats[this.seat] === this.uid || (this.handover && seats[this.seat] === this.handover))) {
          this.unwatch();
          this.seats = seats;
          this.evFrom = Math.max(this.evSeen + 1, this.serverNow() - EVENTS_FRESH); // what was missed and still matters
          this.listen();
          healed = true;
          return;
        }
        refused++;
        if (refused < need()) await wait(1500 * refused);
      }
    } finally {
      this.checking = false;
      if (this.code === code) this.h.onTrouble?.(false);
      if (healed) this.h.onHealed?.();
    }
    if (this.code === code) this.closed(why);
  }

  watchOther(uid) {
    if (uid === this.other) return;
    this.otherSub?.();
    this.otherGameSub?.();
    this.other = uid;
    // A refused read here would leave the other kid frozen: check the room and listen again
    this.otherSub = uid ? onValue(this.r(`p/${uid}`), (s) => this.h.onState?.(s.val()), () => this.check('denied')) : null;
    this.otherGameSub = uid ? onValue(this.r(`g/${uid}`), (s) => this.h.onGame?.(s.val()), () => this.check('denied')) : null;
    this.h.onOther?.(uid);
  }

  closed(why) {
    if (!this.code || this.quiet) return;
    this.stop();
    this.h.onClosed?.(why);
  }

  unwatch() {
    for (const u of this.subs) u();
    this.subs = [];
    this.otherSub?.();
    this.otherSub = null;
    this.otherGameSub?.();
    this.otherGameSub = null;
    this.other = null;
  }

  stop() {
    this.unwatch();
    this.code = null;
    this.seat = null;
    this.seats = null;
    this.expected = false;
  }

  sendState(patch) {
    if (!this.code) return;
    update(this.r(`p/${this.uid}`), patch).catch(() => {});
  }

  // Our live progress in the minigame we play with the other player (g/<uid>); null clears it
  sendGame(patch) {
    if (!this.code) return Promise.resolve();
    const r = this.r(`g/${this.uid}`);
    return (patch ? update(r, { ...patch, t: Date.now() }) : remove(r)).catch(() => {});
  }

  sendEvent(type, data = null) {
    if (!this.code) return Promise.resolve();
    const ev = { from: this.uid, type, t: serverTimestamp() };
    if (data !== null) ev.data = JSON.stringify(data);
    if (ev.data?.length > 800) return Promise.resolve(); // the rules refuse it; the callers keep their messages short
    return push(this.r('ev'), ev).catch(() => {});
  }

  // Leave for now: the room and both seats stay. Then close the connection until the next room.
  async leave() {
    if (!this.code) {
      if (this.db) goOffline(this.db);
      return;
    }
    const me = this.r(`p/${this.uid}`);
    const g = this.r(`g/${this.uid}`);
    this.stop();
    try {
      await timeout(Promise.all([remove(me), remove(g)]), 6000, 'leave');
      await timeout(Promise.all([onDisconnect(me).cancel(), onDisconnect(g).cancel()]), 4000, 'leave');
    } catch {
      /* offline: the onDisconnect clean-up runs when the server notices */
    }
    goOffline(this.db);
  }

  // Give the other seat back to the room (their phone was lost): they join again with the code
  async freeSeat(kid) {
    const uid = this.seats?.[kid];
    const u = { [`seats/${kid}`]: null };
    if (uid) u[`p/${uid}`] = u[`g/${uid}`] = null;
    await timeout(update(this.r(), u), 12000, 'free');
  }

  // Delete the room with everything saved in it
  async deleteRoom() {
    const room = this.r();
    const me = this.r(`p/${this.uid}`);
    const g = this.r(`g/${this.uid}`);
    this.quiet = true; // our own listeners stop because the room is gone
    try {
      await timeout(remove(room), 12000, 'delete');
    } finally {
      this.quiet = false;
    }
    this.stop();
    onDisconnect(me).cancel().catch(() => {});
    onDisconnect(g).cancel().catch(() => {});
    goOffline(this.db);
  }

  // Keep this player's seat with a Google account. Returns 'linked' (this user now has Google) or
  // 'switched' (that Google account already had a user here: we are that user now, with our seat).
  async linkGoogle() {
    await this.init();
    const provider = new GoogleAuthProvider();
    try {
      await linkWithPopup(this.auth.currentUser, provider, browserPopupRedirectResolver);
      return 'linked';
    } catch (e) {
      if (e?.code === 'auth/provider-already-linked') return 'linked';
      if (e?.code !== 'auth/credential-already-in-use') throw e;
      const cred = GoogleAuthProvider.credentialFromError(e);
      if (!cred) throw e;
      await this.switchUser(cred);
      return 'switched';
    }
  }

  async switchUser(cred) {
    const app2 = initializeApp(FIREBASE, `roji-world-google-${Date.now()}`);
    try {
      const auth2 = initializeAuth(app2, { persistence: inMemoryPersistence });
      const user = (await timeout(signInWithCredential(auth2, cred), 15000, 'google')).user;
      if (user.uid === this.uid) return;
      const old = this.uid;
      const inRoom = !!(this.code && this.seat);
      const h = this.h;
      if (inRoom) {
        // Hand our seat to the Google account's user first, so the seat stays ours. The listeners stop
        // meanwhile: the old user loses the right to read the room the moment the seat moves.
        this.unwatch();
        this.handover = user.uid;
        await timeout(update(this.r(), { [`seats/${this.seat}`]: user.uid, [`p/${old}`]: null, [`g/${old}`]: null }), 12000, 'google');
        for (const k of ['p', 'g'])
          onDisconnect(this.r(`${k}/${old}`))
            .cancel()
            .catch(() => {});
      }
      await updateCurrentUser(this.auth, user);
      this.uid = this.auth.currentUser.uid;
      if (inRoom) {
        // The connection takes the new user's token in a moment: read until the room answers
        for (let i = 0; i < 20 && !(await this.readSeats().catch(() => null)); i++) await new Promise((r) => setTimeout(r, 300));
        await onDisconnect(this.r(`p/${this.uid}`)).remove();
        onDisconnect(this.r(`g/${this.uid}`)).remove().catch(() => {});
        this.joinedAt = this.serverNow();
        this.watch(h);
      }
      this.h.onUser?.();
    } finally {
      this.handover = null;
      deleteApp(app2).catch(() => {});
    }
  }

  // Tests only: remove this anonymous user (after leaving the room)
  async deleteUser() {
    await this.auth?.currentUser?.delete();
    this.uid = null;
  }
}
