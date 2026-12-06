/* עמוד: הגדרות */
(function (K) {
  "use strict";
  const LOCKED = ["צריכה לטפל", "נסגרה"];
  let root;

  const statuses = () => (K.state.settings.statuses && K.state.settings.statuses.length ? K.state.settings.statuses.slice() : K.DEFAULT_STATUSES.slice());

  function render(el) {
    root = el;
    el.addEventListener("click", onClick);
    el.addEventListener("change", onChange);
    doUpdate();
  }

  /** מזהה יציב לשדה, כדי להחזיר אליו את הסמן אחרי רינדור מחדש */
  function fieldKey(a) {
    if (a.id) return "#" + CSS.escape(a.id);
    const f = a.closest("form[data-form]");
    if (f) return `form[data-form="${f.dataset.form}"]${f.dataset.co ? `[data-co="${CSS.escape(f.dataset.co)}"]` : ""} [name="${a.name}"]`;
    for (const attr of ["data-org-co", "data-org-team", "data-rename", "data-role"])
      if (a.hasAttribute(attr)) return `[${attr}="${CSS.escape(a.getAttribute(attr))}"]`;
    return null;
  }

  // הרינדור נדחה לסוף האירוע הנוכחי: כך כשעוברים משדה לשדה, הסמן כבר נמצא בשדה החדש ונשמר בו
  let pendingRender = null;
  function update() {
    clearTimeout(pendingRender);
    pendingRender = setTimeout(doUpdate, 0);
  }

  function doUpdate() {
    if (!root || !root.isConnected) return;
    // שמירת השדה הפעיל (ערך ומיקום הסמן) כדי שהרינדור לא "יגנוב" את ההקלדה
    const a = document.activeElement;
    let keep = null;
    if (a && root.contains(a) && a.matches("input, textarea, select")) {
      keep = { key: fieldKey(a), value: a.value };
      try {
        keep.ss = a.selectionStart;
        keep.se = a.selectionEnd;
      } catch (e) {}
    }
    render_();
    if (keep && keep.key) {
      const n = root.querySelector(keep.key);
      if (n) {
        n.value = keep.value;
        n.focus();
        try {
          n.setSelectionRange(keep.ss, keep.se);
        } catch (e) {}
      }
    }
  }

  function render_() {
    const st = statuses();
    const used = {};
    K.state.pniyot.forEach((p) => p.status && (used[p.status] = (used[p.status] || 0) + 1));
    const cloud = K.store.mode === "cloud";

    root.innerHTML = `
      <div class="page-head"><div><h1>הגדרות</h1><p class="sub">${cloud ? `מחובר/ת כ-<bdi dir="ltr">${K.esc(K.store.userLabel())}</bdi> · הרשאה: ${K.ROLE_LABEL[K.role]}` : "מצב מקומי"}</p></div></div>

      ${K.canEdit() ? `<section class="panel">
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
      </section>` : ""}

      ${K.canEdit() ? orgHtml() : ""}

      ${cloud ? accessHtml() : localHtml()}

      <section class="panel">
        <div class="panel-head"><h2>נתונים</h2></div>
        <div class="btn-col">
          <button class="btn ghost" data-act="export">${K.icon("download", 18)}ייצוא מעקב הפניות לאקסל</button>
          ${K.canEdit() ? `<button class="btn ghost" data-act="import">${K.icon("upload", 18)}ייבוא פניות מקובץ אקסל</button>` : ""}
          <button class="btn ghost" data-act="backup">${K.icon("file", 18)}הורדת גיבוי מלא (JSON)</button>
          ${K.canEdit() ? `<button class="btn ghost" data-act="restore">${K.icon("upload", 18)}שחזור מגיבוי JSON</button>` : ""}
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

  /* ---------- מבנה היחידה (פלגות וצוותים) ---------- */
  function orgHtml() {
    const org = K.org();
    return `<section class="panel">
      <div class="panel-head"><h2>${K.icon("users", 18)} מבנה היחידה</h2></div>
      <p class="panel-note">הפלגות והצוותים שאליהם אפשר לשייך אירועים בתוכנית השנתית. כל שינוי נשמר מיד. שינוי שם מתעדכן בכל האירועים.</p>
      <div class="field"><label for="org-unit">שם היחידה</label><input id="org-unit" data-org-unit value="${K.esc(org.unitName)}" placeholder="לדוגמה: גדוד 1234"></div>
      <div class="org-list">
        ${org.companies
          .map(
            (c) => `<div class="org-co">
              <div class="org-co-head"><input class="st-input" data-org-co="${K.esc(c.id)}" value="${K.esc(c.name)}" aria-label="שם הפלגה">
                <button class="icon-btn sm" data-org-delco="${K.esc(c.id)}" aria-label="מחיקת פלגה">${K.icon("trash", 16)}</button></div>
              <div class="org-teams">
                ${c.teams
                  .map(
                    (t) => `<span class="team-chip"><input data-org-team="${K.esc(t.id)}" data-co="${K.esc(c.id)}" value="${K.esc(t.name)}" size="${Math.max(4, t.name.length + 1)}" aria-label="שם הצוות"><button data-org-delteam="${K.esc(t.id)}" data-co="${K.esc(c.id)}" aria-label="מחיקת צוות">${K.icon("x", 13)}</button></span>`
                  )
                  .join("")}
                <form class="team-add" data-form="team" data-co="${K.esc(c.id)}"><input name="v" placeholder="צוות חדש" required><button aria-label="הוספת צוות">${K.icon("plus", 15)}</button></form>
              </div>
            </div>`
          )
          .join("")}
      </div>
      <form class="inline-add" data-form="company"><input name="v" placeholder="פלגה חדשה…" required><button class="btn primary sm">${K.icon("plus", 16)}הוספת פלגה</button></form>
    </section>`;
  }

  async function saveOrg(fn) {
    const org = K.org();
    fn(org);
    try {
      await K.store.saveSettings({ org });
    } catch (err) {
      K.onStoreError(err);
    }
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
      return `<section class="panel"><div class="panel-head"><h2>${K.icon("users", 18)} ההרשאה שלך</h2></div>
        <p class="panel-note">${K.role === "viewer" ? "יש לך הרשאת <b>צפייה בלבד</b>: אפשר לראות פניות ולייצא לאקסל, אבל לא להוסיף או לשנות." : "יש לך הרשאת <b>עריכה</b>: אפשר להוסיף, לערוך ולמחוק פניות."}
        את ההרשאות מנהלת מנהלת המערכת.</p></section>`;
    const acc = K.access || { editors: [], viewers: [] };
    const owners = ((window.KAMA_CONFIG.owners || {}).emails || []).map((e) => e.toLowerCase());
    const users = [...acc.editors.map((e) => [e, "editor"]), ...acc.viewers.filter((e) => !acc.editors.includes(e)).map((e) => [e, "viewer"])].sort((a, b) =>
      a[0].localeCompare(b[0])
    );
    const roleSel = (v, attrs) =>
      `<select ${attrs}><option value="viewer" ${v === "viewer" ? "selected" : ""}>צפייה בלבד</option><option value="editor" ${v === "editor" ? "selected" : ""}>עריכה</option></select>`;
    return `<section class="panel">
      <div class="panel-head"><h2>${K.icon("users", 18)} מי יכול להיכנס</h2><span class="count">${users.length + owners.length}</span></div>
      <p class="panel-note">רק חשבונות Google שברשימה יכולים להתחבר ולראות נתונים, וההרשאה נבדקת בשרת.
        <b>צפייה בלבד</b>: רואים את הפניות ויכולים לייצא לאקסל. <b>עריכה</b>: יכולים גם להוסיף, לערוך ולמחוק.
        שינוי הרשאה חל מיד, גם על מי שכבר מחובר.</p>
      <ul class="acc-list">
        ${owners.map((e) => `<li class="acc-row"><span class="acc-email">${K.esc(e)}</span><span class="role-pill">מנהלת</span><span style="width:32px"></span></li>`).join("")}
        ${users
          .map(
            ([e, r]) => `<li class="acc-row"><span class="acc-email">${K.esc(e)}</span>${roleSel(r, `data-role="${K.esc(e)}" aria-label="הרשאה"`)}
            <button class="icon-btn sm" data-delacc="${K.esc(e)}" aria-label="הסרה">${K.icon("trash", 16)}</button></li>`
          )
          .join("")}
      </ul>
      <form class="inline-add" data-form="email"><input name="v" type="email" dir="ltr" placeholder="name@gmail.com" required>${roleSel("viewer", 'name="role" aria-label="הרשאה"')}<button class="btn primary sm">${K.icon("plus", 16)}הוספה</button></form>
    </section>`;
  }

  /** שמירת תפקיד למייל (null = הסרה) */
  async function setRole(email, role) {
    const acc = K.access || { editors: [], viewers: [] };
    const editors = acc.editors.filter((e) => e !== email);
    const viewers = acc.viewers.filter((e) => e !== email);
    if (role === "editor") editors.push(email);
    if (role === "viewer") viewers.push(email);
    await K.store.saveAccess({ editors, viewers });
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
    form.elements.v.value = "";
    try {
      if (form.dataset.form === "status") {
        const st = statuses();
        if (st.includes(v)) return K.toast("הסטטוס כבר קיים", "error");
        const idx = st.indexOf("נסגרה");
        idx >= 0 ? st.splice(idx, 0, v) : st.push(v);
        await saveStatuses(st);
        K.toast("הסטטוס נוסף", "ok");
      } else if (form.dataset.form === "company") {
        await saveOrg((o) => o.companies.push({ id: K.uid(), name: v, teams: [] }));
        K.toast("הפלגה נוספה", "ok");
      } else if (form.dataset.form === "team") {
        await saveOrg((o) => {
          const c = o.companies.find((x) => x.id === form.dataset.co);
          if (c) c.teams.push({ id: K.uid(), name: v });
        });
        setTimeout(() => {
          const f = root.querySelector(`form[data-form="team"][data-co="${form.dataset.co}"] input`);
          if (f) f.focus();
        }, 50);
      } else if (form.dataset.form === "email") {
        const email = v.toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return K.toast("כתובת המייל לא תקינה", "error");
        const owners = ((window.KAMA_CONFIG.owners || {}).emails || []).map((e) => e.toLowerCase());
        if (owners.includes(email)) return K.toast("זו כתובת של מנהלת המערכת", "error");
        await setRole(email, form.elements.role.value);
        K.toast("נוסף לרשימת המורשים", "ok");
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
    if (b.dataset.orgDelco) {
      const id = b.dataset.orgDelco;
      const n = (K.state.events || []).filter((e) => (e.targetIds || []).includes(id)).length;
      if (!(await K.confirm(`למחוק את הפלגה ואת כל הצוותים שלה?${n ? ` ${n} אירועים משויכים אליה.` : ""}`, { okText: "מחיקה", danger: true }))) return;
      return saveOrg((o) => (o.companies = o.companies.filter((c) => c.id !== id)));
    }
    if (b.dataset.orgDelteam) {
      const id = b.dataset.orgDelteam;
      if (!(await K.confirm("למחוק את הצוות?", { okText: "מחיקה", danger: true }))) return;
      return saveOrg((o) => {
        const c = o.companies.find((x) => x.id === b.dataset.co);
        if (c) c.teams = c.teams.filter((t) => t.id !== id);
      });
    }
    if (b.dataset.delacc) {
      const email = b.dataset.delacc;
      if (!(await K.confirm(`להסיר את ${email} מרשימת המורשים? הגישה תיחסם מיד.`, { okText: "הסרה", danger: true }))) return;
      try {
        await setRole(email, null);
        K.toast("הוסר מרשימת המורשים");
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
      const data = { app: "kama", version: 2, exportedAt: new Date().toISOString(), settings: K.state.settings, pniyot: K.state.pniyot, events: K.state.events || [] };
      K.download(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }), `גיבוי קמה ${K.today()}.json`);
    }
    if (act === "logout") {
      if (await K.confirm("להתנתק מהמכשיר הזה?", { okText: "התנתקות" })) K.store.signOut();
    }
  }

  async function onChange(e) {
    const t = e.target;
    if (t.matches("[data-org-unit]")) return saveOrg((o) => (o.unitName = t.value.trim()));
    if (t.matches("[data-org-co]") && t.value.trim())
      return saveOrg((o) => {
        const c = o.companies.find((x) => x.id === t.dataset.orgCo);
        if (c) c.name = t.value.trim();
      });
    if (t.matches("[data-org-team]") && t.value.trim())
      return saveOrg((o) => {
        const c = o.companies.find((x) => x.id === t.dataset.co);
        const tm = c && c.teams.find((x) => x.id === t.dataset.orgTeam);
        if (tm) tm.name = t.value.trim();
      });
    const rs = e.target.closest("[data-role]");
    if (rs) {
      try {
        await setRole(rs.dataset.role, rs.value);
        K.toast(`ההרשאה של ${rs.dataset.role} עודכנה`, "ok");
      } catch (err) {
        K.onStoreError(err);
      }
      return;
    }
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
    if (!(await K.confirm(`השחזור יחליף את כל הנתונים הקיימים (פניות${Array.isArray(data.events) ? ", אירועי התוכנית השנתית" : ""} והגדרות) בנתונים מהגיבוי: ${data.pniyot.length} פניות${Array.isArray(data.events) ? " ו-" + data.events.length + " אירועים" : ""}. להמשיך?`, { okText: "שחזור", danger: true, title: "שחזור מגיבוי" })))
      return;
    try {
      if (data.settings) await K.store.saveSettings(data.settings);
      await K.store.replaceAll(data.pniyot);
      if (Array.isArray(data.events)) await K.store.replaceAllIn("events", data.events);
      K.toast("הנתונים שוחזרו", "ok");
    } catch (e) {
      K.onStoreError(e);
    }
  }

  K.registerPage({ id: "settings", title: "הגדרות", icon: "settings", order: 1000, render, update });
})(window.K);
