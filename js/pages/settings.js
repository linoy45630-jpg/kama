/* עמוד: הגדרות */
(function (K) {
  "use strict";
  const LOCKED = ["צריכה לטפל", "נסגרה"];
  let root;
  let access = null;

  const statuses = () => (K.state.settings.statuses && K.state.settings.statuses.length ? K.state.settings.statuses.slice() : K.DEFAULT_STATUSES.slice());

  function render(el) {
    root = el;
    access = null;
    el.addEventListener("click", onClick);
    el.addEventListener("change", onChange);
    update();
    if (K.store.mode === "cloud" && K.store.isOwner()) loadAccess();
  }

  async function loadAccess() {
    try {
      access = await K.store.getAccess();
    } catch (e) {
      access = { error: e.code === "permission-denied" ? "אין לך הרשאה לנהל משתמשים" : e.message };
    }
    update();
  }

  function update() {
    if (!root || !root.isConnected) return;
    const st = statuses();
    const used = {};
    K.state.pniyot.forEach((p) => p.status && (used[p.status] = (used[p.status] || 0) + 1));
    const cloud = K.store.mode === "cloud";

    root.innerHTML = `
      <div class="page-head"><div><h1>הגדרות</h1><p class="sub">${cloud ? "מחוברת כ-" + K.esc(K.store.userLabel()) : "מצב מקומי"}</p></div></div>

      <section class="panel">
        <div class="panel-head"><h2>סטטוסי טיפול</h2></div>
        <p class="panel-note">הרשימה שמופיעה בבחירת הסטטוס. שינוי שם מעדכן גם את כל הפניות עם הסטטוס הזה.
          לסטטוסים "צריכה לטפל" ו"נסגרה" יש משמעות מיוחדת (צבעים וסינון), ולכן אי אפשר לשנות או למחוק אותם.</p>
        <ul class="st-list">
          ${st
            .map((s, i) => {
              const locked = LOCKED.includes(s);
              return `<li>
                <span class="st-dot st-${s === "נסגרה" ? "closed" : s === "צריכה לטפל" ? "todo" : "progress"}"></span>
                ${locked ? `<span class="st-name">${K.esc(s)} ${K.icon("lock", 14)}</span>` : `<input class="st-input" data-rename="${i}" value="${K.esc(s)}">`}
                <small class="muted">${used[s] || 0} פניות</small>
                <button class="icon-btn sm" data-move="${i}" data-dir="-1" ${i === 0 ? "disabled" : ""} aria-label="למעלה">${K.icon("up", 16)}</button>
                <button class="icon-btn sm" data-move="${i}" data-dir="1" ${i === st.length - 1 ? "disabled" : ""} aria-label="למטה">${K.icon("down", 16)}</button>
                <button class="icon-btn sm" data-delst="${i}" ${locked ? "disabled" : ""} aria-label="מחיקה">${K.icon("trash", 16)}</button>
              </li>`;
            })
            .join("")}
        </ul>
        <form class="inline-add" data-form="status"><input name="v" placeholder="סטטוס חדש…" required><button class="btn primary sm">${K.icon("plus", 16)}הוספה</button></form>
      </section>

      ${cloud ? accessHtml() : localHtml()}

      <section class="panel">
        <div class="panel-head"><h2>נתונים</h2></div>
        <div class="btn-col">
          <button class="btn ghost" data-act="export">${K.icon("download", 18)}ייצוא מעקב הפניות לאקסל</button>
          <button class="btn ghost" data-act="import">${K.icon("upload", 18)}ייבוא פניות מקובץ אקסל</button>
          <button class="btn ghost" data-act="backup">${K.icon("file", 18)}הורדת גיבוי מלא (JSON)</button>
          <button class="btn ghost" data-act="restore">${K.icon("upload", 18)}שחזור מגיבוי JSON</button>
        </div>
        <input type="file" id="set-xlsx" accept=".xlsx" hidden>
        <input type="file" id="set-json" accept=".json,application/json" hidden>
      </section>

      ${cloud ? `<section class="panel"><div class="panel-head"><h2>חשבון</h2></div><button class="btn ghost" data-act="logout">${K.icon("logout", 18)}התנתקות מהמכשיר הזה</button></section>` : ""}
    `;
    root.querySelector("#set-xlsx").onchange = (e) => {
      const f = e.target.files[0];
      e.target.value = "";
      if (f) K.importPniyotFile(f);
    };
    root.querySelector("#set-json").onchange = (e) => {
      const f = e.target.files[0];
      e.target.value = "";
      if (f) restore(f);
    };
    root.querySelectorAll("form[data-form]").forEach((f) => (f.onsubmit = onSubmit));
  }

  function localHtml() {
    return `<section class="panel warn-panel">
      <div class="panel-head"><h2>${K.icon("alert", 18)} מצב מקומי</h2></div>
      <p class="panel-note">Firebase עוד לא הוגדר, ולכן הנתונים נשמרים רק בדפדפן הזה ולא מסתנכרנים למכשירים אחרים.
      כדי להפעיל סנכרון וכניסה בקוד SMS, פעלי לפי ההוראות בקובץ <b>README.md</b> ומלאי את הקובץ <b>js/firebase-config.js</b>.
      אחרי ההגדרה אפשר לייבא לכאן את הנתונים מקובץ גיבוי או מאקסל.</p>
    </section>`;
  }

  function accessHtml() {
    if (!K.store.isOwner())
      return `<section class="panel"><div class="panel-head"><h2>${K.icon("users", 18)} הרשאות</h2></div><p class="panel-note">רק מנהלת המערכת יכולה לנהל את רשימת המורשים.</p></section>`;
    const o = window.KAMA_CONFIG.owners || {};
    const owners = [...(o.phones || []).map(K.prettyPhone), ...(o.emails || [])];
    let inner;
    if (!access) inner = `<p class="panel-note">טוען…</p>`;
    else if (access.error) inner = `<p class="panel-note err">${K.esc(access.error)}</p>`;
    else {
      const row = (v, type, label) => `<li><span>${K.esc(label)}</span><button class="icon-btn sm" data-delacc="${type}" data-v="${K.esc(v)}" aria-label="הסרה">${K.icon("trash", 16)}</button></li>`;
      inner = `
        <h3 class="sub-h">טלפונים מורשים (כניסה ב-SMS)</h3>
        <ul class="acc-list">${access.phones.map((p) => row(p, "phones", K.prettyPhone(p))).join("") || `<li class="muted">אין</li>`}</ul>
        <form class="inline-add" data-form="phone"><input name="v" type="tel" dir="ltr" placeholder="050-0000000" required><button class="btn primary sm">${K.icon("plus", 16)}הוספה</button></form>
        <h3 class="sub-h">חשבונות Google מורשים</h3>
        <ul class="acc-list">${access.emails.map((e) => row(e, "emails", e)).join("") || `<li class="muted">אין</li>`}</ul>
        <form class="inline-add" data-form="email"><input name="v" type="email" dir="ltr" placeholder="name@gmail.com" required><button class="btn primary sm">${K.icon("plus", 16)}הוספה</button></form>`;
    }
    return `<section class="panel">
      <div class="panel-head"><h2>${K.icon("users", 18)} מי יכול להיכנס</h2></div>
      <p class="panel-note">רק מספרים וחשבונות שברשימה יכולים להתחבר ולראות נתונים. ההרשאה נבדקת בשרת.
      מנהלות קבועות (מוגדרות בקובץ ההגדרות ובחוקי האבטחה): ${owners.map((x) => `<bdi dir="ltr">${K.esc(x)}</bdi>`).join(", ") || "—"}</p>
      ${inner}
    </section>`;
  }

  async function saveStatuses(list, renames = []) {
    await K.store.saveSettings({ statuses: list });
    if (renames.length) {
      const ups = [];
      renames.forEach(([from, to]) => K.state.pniyot.forEach((p) => p.status === from && ups.push({ id: p.id, patch: { status: to } })));
      if (ups.length) await K.store.bulkUpdate(ups);
    }
  }

  async function onSubmit(e) {
    e.preventDefault();
    const form = e.target;
    const v = form.elements.v.value.trim();
    if (!v) return;
    try {
      if (form.dataset.form === "status") {
        const st = statuses();
        if (st.includes(v)) return K.toast("הסטטוס כבר קיים", "error");
        const idx = st.indexOf("נסגרה");
        idx >= 0 ? st.splice(idx, 0, v) : st.push(v);
        await saveStatuses(st);
        K.toast("הסטטוס נוסף", "ok");
      } else {
        const type = form.dataset.form === "phone" ? "phones" : "emails";
        const val = type === "phones" ? K.normPhone(v) : v.toLowerCase();
        if (type === "phones" && !/^\+972\d{8,9}$/.test(val)) return K.toast("מספר טלפון לא תקין", "error");
        if (!access[type].includes(val)) access[type].push(val);
        await K.store.saveAccess(access);
        K.toast("נוסף לרשימת המורשים", "ok");
        update();
      }
    } catch (err) {
      K.onStoreError(err);
    }
  }

  async function onClick(e) {
    const b = e.target.closest("button");
    if (!b || b.disabled) return;
    const st = statuses();
    if (b.dataset.move != null) {
      const i = +b.dataset.move;
      const j = i + +b.dataset.dir;
      [st[i], st[j]] = [st[j], st[i]];
      return saveStatuses(st).catch(K.onStoreError);
    }
    if (b.dataset.delst != null) {
      const s = st[+b.dataset.delst];
      const n = K.state.pniyot.filter((p) => p.status === s).length;
      if (!(await K.confirm(n ? `${n} פניות עם הסטטוס "${s}" ישמרו את הסטטוס, אבל הוא לא יופיע יותר ברשימה. למחוק?` : `למחוק את הסטטוס "${s}"?`, { okText: "מחיקה", danger: true }))) return;
      st.splice(+b.dataset.delst, 1);
      return saveStatuses(st).catch(K.onStoreError);
    }
    if (b.dataset.delacc) {
      const type = b.dataset.delacc;
      if (!(await K.confirm(`להסיר את ${type === "phones" ? K.prettyPhone(b.dataset.v) : b.dataset.v} מרשימת המורשים?`, { okText: "הסרה", danger: true }))) return;
      access[type] = access[type].filter((x) => x !== b.dataset.v);
      try {
        await K.store.saveAccess(access);
        update();
      } catch (err) {
        K.onStoreError(err);
      }
      return;
    }
    const act = b.dataset.act;
    if (act === "export") K.exportPniyot();
    if (act === "import") root.querySelector("#set-xlsx").click();
    if (act === "restore") root.querySelector("#set-json").click();
    if (act === "backup") {
      const data = { app: "kama", version: 1, exportedAt: new Date().toISOString(), settings: K.state.settings, pniyot: K.state.pniyot };
      K.download(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }), `גיבוי קמה ${K.today()}.json`);
    }
    if (act === "logout") {
      if (await K.confirm("להתנתק מהמכשיר הזה?", { okText: "התנתקות" })) K.store.signOut();
    }
  }

  async function onChange(e) {
    const inp = e.target.closest("[data-rename]");
    if (!inp) return;
    const st = statuses();
    const i = +inp.dataset.rename;
    const from = st[i];
    const to = inp.value.trim();
    if (!to || to === from) return (inp.value = from);
    if (st.includes(to)) {
      inp.value = from;
      return K.toast("כבר יש סטטוס בשם הזה", "error");
    }
    st[i] = to;
    try {
      await saveStatuses(st, [[from, to]]);
      K.toast("שם הסטטוס עודכן", "ok");
    } catch (err) {
      K.onStoreError(err);
    }
  }

  async function restore(file) {
    let data;
    try {
      data = JSON.parse(await file.text());
      if (!Array.isArray(data.pniyot)) throw new Error();
    } catch (e) {
      return K.toast("קובץ הגיבוי לא תקין", "error");
    }
    if (!(await K.confirm(`השחזור יחליף את כל ${K.state.pniyot.length} הפניות הקיימות ב-${data.pniyot.length} הפניות מהגיבוי. להמשיך?`, { okText: "שחזור", danger: true, title: "שחזור מגיבוי" })))
      return;
    try {
      if (data.settings && data.settings.statuses) await K.store.saveSettings({ statuses: data.settings.statuses });
      await K.store.replaceAll(data.pniyot);
      K.toast("הנתונים שוחזרו", "ok");
    } catch (e) {
      K.onStoreError(e);
    }
  }

  K.registerPage({ id: "settings", title: "הגדרות", icon: "settings", order: 1000, render, update });
})(window.K);
