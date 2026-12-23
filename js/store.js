/*
 * שכבת הנתונים.
 * LocalStore    – שמירה בדפדפן בלבד (כשאין הגדרות Firebase).
 * FirebaseStore – Firestore + התחברות (SMS / Google), סנכרון בזמן אמת בין המכשירים.
 * לשני המחלקות אותו ממשק, כך שהעמודים לא יודעים באיזה מצב הם רצים.
 */
window.K = window.K || {};
(function (K) {
  "use strict";

  K.DEFAULT_STATUSES = ["צריכה לטפל", "מחכה לתשובה מגורם מטפל", "מחכה לטפסים מהפונה", "בטיפול הפונה - נדרש מעקב", "נסגרה"];
  const FB_VER = "10.14.1";

  const clean = (o) => {
    const r = {};
    for (const [k, v] of Object.entries(o)) if (v !== undefined) r[k] = v;
    return r;
  };

  /* ===================== מקומי ===================== */
  class LocalStore {
    constructor() {
      this.mode = "local";
      this.needsAuth = false;
      this.subs = {};
      window.addEventListener("storage", (e) => {
        if (e.key && e.key.startsWith("kama.")) this._emit(e.key.slice(5));
      });
    }
    async init() {}
    _get(k, def) {
      try {
        const v = localStorage.getItem("kama." + k);
        return v ? JSON.parse(v) : def;
      } catch (e) {
        return def;
      }
    }
    _set(k, v) {
      localStorage.setItem("kama." + k, JSON.stringify(v));
      this._emit(k);
    }
    _emit(k) {
      const v = k === "settings" ? this._get("settings", {}) : this._get(k, []);
      (this.subs[k] || []).forEach((cb) => cb(v));
    }
    _sub(k, cb) {
      (this.subs[k] = this.subs[k] || []).push(cb);
      this._emit(k);
      return () => (this.subs[k] = this.subs[k].filter((x) => x !== cb));
    }
    subscribeSettings(cb) {
      return this._sub("settings", cb);
    }
    /* ---- אוספים כלליים (פניות, אירועים, ועמודים עתידיים) ---- */
    subscribeCol(col, cb) {
      return this._sub(col, cb);
    }
    async addTo(col, o) {
      const list = this._get(col, []);
      const id = o.id || K.uid();
      list.push(clean({ ...o, id, createdAt: Date.now(), updatedAt: Date.now() }));
      this._set(col, list);
      return id;
    }
    async updateIn(col, id, patch) {
      this._set(col, this._get(col, []).map((p) => (p.id === id ? clean({ ...p, ...patch, updatedAt: Date.now() }) : p)));
    }
    async removeFrom(col, id) {
      this._set(col, this._get(col, []).filter((p) => p.id !== id));
    }
    async bulkAddTo(col, items) {
      const list = this._get(col, []);
      const now = Date.now();
      items.forEach((o) => list.push(clean({ ...o, id: o.id || K.uid(), createdAt: o.createdAt || now, updatedAt: now })));
      this._set(col, list);
    }
    async replaceAllIn(col, items) {
      this._set(col, []);
      await this.bulkAddTo(col, items);
    }
    async bulkUpdate(updates) {
      const map = new Map(updates.map((u) => [u.id, u.patch]));
      this._set("pniyot", this._get("pniyot", []).map((p) => (map.has(p.id) ? { ...p, ...map.get(p.id), updatedAt: Date.now() } : p)));
    }
    /* ---- קבצים (במצב מקומי: בדפדפן בלבד, לבדיקה) ---- */
    async putFile(file, onProgress) {
      const buf = new Uint8Array(await file.arrayBuffer());
      const id = K.uid();
      let bin = "";
      for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
      try {
        localStorage.setItem("kama.file." + id, btoa(bin));
      } catch (e) {
        throw new Error("אין מספיק מקום בדפדפן לקובץ הזה (מצב מקומי)");
      }
      onProgress && onProgress(1);
      return { id, name: file.name, type: file.type || "", size: buf.length, chunks: 1 };
    }
    async getFileBlob(meta) {
      const b = localStorage.getItem("kama.file." + meta.id);
      if (!b) throw new Error("הקובץ לא נמצא");
      const bin = atob(b);
      const u8 = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      return new Blob([u8], { type: meta.type || "application/octet-stream" });
    }
    async deleteFile(meta) {
      localStorage.removeItem("kama.file." + meta.id);
    }
    async saveSettings(patch) {
      this._set("settings", { ...this._get("settings", {}), ...patch });
    }
    userLabel() {
      return "";
    }
    isOwner() {
      return true;
    }
    subscribeAccess(cb) {
      cb(null);
      return () => {};
    }
  }

  /* ===================== Firebase ===================== */
  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = src;
      s.onload = res;
      s.onerror = () => rej(new Error("לא ניתן לטעון את " + src + " – בדקי חיבור לאינטרנט"));
      document.head.appendChild(s);
    });
  }

  class FirebaseStore {
    constructor(cfg) {
      this.cfg = cfg;
      this.mode = "cloud";
      this.needsAuth = true;
    }
    async init() {
      const base = `https://www.gstatic.com/firebasejs/${FB_VER}/`;
      await loadScript(base + "firebase-app-compat.js");
      await Promise.all([loadScript(base + "firebase-auth-compat.js"), loadScript(base + "firebase-firestore-compat.js")]);
      firebase.initializeApp(this.cfg.firebase);
      this.auth = firebase.auth();
      this.auth.languageCode = "he";
      this.db = firebase.firestore();
      // אין שמירה של נתונים או קבצים על המכשיר: הכל נטען מהשרת ונשמר רק בזיכרון הדף, ונעלם כשסוגרים אותו.
      // מוחקים גם עותק מקומי ישן, אם נשמר בגרסה קודמת של האתר.
      try {
        await this.db.clearPersistence();
      } catch (e) {
        /* לשונית אחרת עם גרסה ישנה פתוחה – יימחק בפעם הבאה */
      }
    }

    /* ---- התחברות ---- */
    onAuth(cb) {
      return this.auth.onAuthStateChanged(cb);
    }
    get user() {
      return this.auth && this.auth.currentUser;
    }
    userLabel() {
      const u = this.user;
      if (!u) return "";
      return u.phoneNumber ? K.prettyPhone(u.phoneNumber) : u.email || "";
    }
    isOwner() {
      const u = this.user;
      const o = this.cfg.owners || {};
      if (!u) return false;
      return (u.phoneNumber && (o.phones || []).includes(u.phoneNumber)) || (!!u.email && (o.emails || []).map((e) => e.toLowerCase()).includes(u.email.toLowerCase()));
    }
    async sendCode(phoneE164, recaptchaHost) {
      if (this.verifier) {
        try {
          this.verifier.clear();
        } catch (e) {}
      }
      recaptchaHost.innerHTML = "<div></div>";
      this.verifier = new firebase.auth.RecaptchaVerifier(recaptchaHost.firstChild, { size: "invisible" });
      this.confirmation = await this.auth.signInWithPhoneNumber(phoneE164, this.verifier);
    }
    async verifyCode(code) {
      if (!this.confirmation) throw { code: "auth/code-expired" };
      return this.confirmation.confirm(code);
    }
    async google() {
      const p = new firebase.auth.GoogleAuthProvider();
      p.setCustomParameters({ prompt: "select_account" });
      try {
        await this.auth.signInWithPopup(p);
      } catch (e) {
        if (e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment") await this.auth.signInWithRedirect(p);
        else throw e;
      }
    }
    async signOut() {
      await this.auth.signOut();
    }
    /** בודק מול השרת אם המשתמש המחובר מורשה (חוקי האבטחה מחליטים) */
    async checkAccess() {
      try {
        await this.db.doc("settings/app").get({ source: "server" });
        return true;
      } catch (e) {
        if (e.code === "permission-denied") return false;
        // אין רשת – אם יש מטמון מקומי נמשיך, החוקים ייאכפו כשתחזור הרשת
        try {
          await this.db.doc("settings/app").get({ source: "cache" });
          return true;
        } catch (e2) {
          return true;
        }
      }
    }

    /* ---- נתונים ---- */
    _meta() {
      return { updatedAt: Date.now(), updatedBy: this.userLabel() };
    }
    subscribeSettings(cb, onErr) {
      return this.db.doc("settings/app").onSnapshot(
        (d) => cb(d.exists ? d.data() : {}),
        (e) => onErr && onErr(e)
      );
    }
    subscribeCol(col, cb, onErr) {
      return this.db.collection(col).onSnapshot(
        (s) => cb(s.docs.map((d) => ({ ...d.data(), id: d.id }))),
        (e) => onErr && onErr(e)
      );
    }
    async addTo(col, o) {
      const id = o.id || K.uid();
      const data = clean({ ...o, createdAt: Date.now(), ...this._meta() });
      delete data.id;
      this.db.collection(col).doc(id).set(data).catch(K.onStoreError);
      return id;
    }
    async updateIn(col, id, patch) {
      const data = clean({ ...patch, ...this._meta() });
      delete data.id;
      this.db.collection(col).doc(id).set(data, { merge: true }).catch(K.onStoreError);
    }
    async removeFrom(col, id) {
      this.db.collection(col).doc(id).delete().catch(K.onStoreError);
    }
    async _batched(ops) {
      for (let i = 0; i < ops.length; i += 400) {
        const b = this.db.batch();
        ops.slice(i, i + 400).forEach((fn) => fn(b));
        await b.commit();
      }
    }
    async bulkAddTo(col, items) {
      const now = Date.now();
      await this._batched(
        items.map((o) => (b) => {
          const data = clean({ ...o, createdAt: o.createdAt || now, ...this._meta() });
          const id = o.id || K.uid();
          delete data.id;
          b.set(this.db.collection(col).doc(id), data);
        })
      );
    }
    async replaceAllIn(col, items) {
      const snap = await this.db.collection(col).get();
      await this._batched(snap.docs.map((d) => (b) => b.delete(d.ref)));
      await this.bulkAddTo(col, items);
    }
    async bulkUpdate(updates) {
      await this._batched(updates.map((u) => (b) => b.set(this.db.collection("pniyot").doc(u.id), clean({ ...u.patch, ...this._meta() }), { merge: true })));
    }
    async saveSettings(patch) {
      await this.db.doc("settings/app").set(clean(patch), { merge: true });
    }
    /** רשימת המורשים: { editors:[], viewers:[] } – מתעדכנת בזמן אמת */
    subscribeAccess(cb, onErr) {
      return this.db.doc("settings/access").onSnapshot(
        (d) => {
          const v = d.exists ? d.data() : {};
          cb({ editors: v.editors || [], viewers: v.viewers || [] });
        },
        (e) => onErr && onErr(e)
      );
    }
    /* ---- קבצים: נשמרים במסד הנתונים כחלקים של עד ~900KB (לא דורש Cloud Storage / תוכנית בתשלום) ---- */
    async putFile(file, onProgress) {
      const CH = 900 * 1024;
      const buf = new Uint8Array(await file.arrayBuffer());
      const id = K.uid();
      const n = Math.max(1, Math.ceil(buf.length / CH));
      for (let i = 0; i < n; i++) {
        const part = buf.subarray(i * CH, Math.min(buf.length, (i + 1) * CH));
        await this.db
          .collection("fileChunks")
          .doc(`${id}_${i}`)
          .set({ fileId: id, i, n, data: firebase.firestore.Blob.fromUint8Array(part), createdAt: Date.now() });
        onProgress && onProgress((i + 1) / n);
      }
      return { id, name: file.name, type: file.type || "", size: buf.length, chunks: n };
    }
    async getFileBlob(meta) {
      const snaps = await Promise.all(Array.from({ length: meta.chunks || 1 }, (_, i) => this.db.collection("fileChunks").doc(`${meta.id}_${i}`).get()));
      const parts = snaps.map((d) => {
        if (!d.exists) throw new Error("חלק מהקובץ חסר");
        return d.data().data.toUint8Array();
      });
      return new Blob(parts, { type: meta.type || "application/octet-stream" });
    }
    async deleteFile(meta) {
      await this._batched(Array.from({ length: meta.chunks || 1 }, (_, i) => (b) => b.delete(this.db.collection("fileChunks").doc(`${meta.id}_${i}`))));
    }
    async saveAccess(access) {
      const norm = (l) => [...new Set(l.map((e) => e.trim().toLowerCase()).filter(Boolean))];
      await this.db.doc("settings/access").set({ editors: norm(access.editors), viewers: norm(access.viewers), updatedAt: Date.now(), updatedBy: this.userLabel() });
    }
  }

  /** תפקיד המשתמש הנוכחי: owner / editor / viewer / none */
  K.computeRole = (store, access) => {
    if (store.isOwner()) return "owner";
    const email = ((store.user && store.user.email) || "").toLowerCase();
    if (!access || !email) return "none";
    if (access.editors.includes(email)) return "editor";
    if (access.viewers.includes(email)) return "viewer";
    return "none";
  };
  K.role = "owner";
  K.canEdit = () => K.role === "owner" || K.role === "editor";
  K.ROLE_LABEL = { owner: "מנהלת", editor: "עריכה", viewer: "צפייה בלבד", none: "ללא הרשאה" };

  // קיצורים לאוסף הפניות (השם המקורי שבו משתמש עמוד הפניות)
  for (const C of [LocalStore, FirebaseStore]) {
    Object.assign(C.prototype, {
      subscribePniyot(cb, e) { return this.subscribeCol("pniyot", cb, e); },
      add(o) { return this.addTo("pniyot", o); },
      update(id, p) { return this.updateIn("pniyot", id, p); },
      remove(id) { return this.removeFrom("pniyot", id); },
      bulkAdd(items) { return this.bulkAddTo("pniyot", items); },
      replaceAll(items) { return this.replaceAllIn("pniyot", items); },
    });
  }

  K.onStoreError = (e) => {
    console.error(e);
    K.toast(e && e.code === "permission-denied" ? "אין הרשאה לשמור – ייתכן שההרשאה שלך הוסרה" : "שגיאה בשמירה: " + (e.message || e), "error");
  };

  K.isCloudConfigured = () => {
    const c = window.KAMA_CONFIG;
    return !!(c && c.firebase && c.firebase.apiKey && !/^YOUR/.test(c.firebase.apiKey));
  };
  K.createStore = () => (K.isCloudConfigured() ? new FirebaseStore(window.KAMA_CONFIG) : new LocalStore());
})(window.K);
