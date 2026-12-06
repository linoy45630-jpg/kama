/* עמוד: מעקב פניות */
(function (K) {
  "use strict";

  const FIELDS = [
    { key: "date", label: "תאריך פנייה", type: "date", width: 14 },
    { key: "name", label: "שם", width: 18, required: true },
    { key: "personalNumber", label: "מספר אישי", ltr: true, inputmode: "numeric", width: 13 },
    { key: "phone", label: "מספר טלפון", type: "tel", ltr: true, width: 14 },
    { key: "org", label: "פלגה/צוות", type: "org", uiLabel: "שיוך (פלגה / צוות)", width: 18 },
    { key: "content", label: "תוכן הפנייה אליי", type: "textarea", rows: 5, width: 45 },
    { key: "problem", label: "הבעיה", type: "textarea", rows: 2, width: 30 },
    { key: "caseNumber", label: "מספר פנייה", width: 16 },
    { key: "status", label: "סטטוס טיפול", type: "status", width: 26 },
    { key: "handlers", label: "גורמים מטפלים", suggest: true, width: 20 },
    { key: "followUp", label: "תאריך מעקב", type: "date", width: 14 },
    { key: "notes", label: "הערות", type: "textarea", rows: 3, width: 45 },
    { key: "unit", label: "תפקיד", suggest: true, uiLabel: "תפקיד הפונה", width: 16 },
  ];
  const ALIASES = { phone: ["טלפון", "מס' טלפון", "מס טלפון"], personalNumber: ["מ.א", 'מ"א', "מס' אישי"], org: ["פלגה", "צוות", "פלוגה", "שיוך"], unit: ["תפקיד הפונה"], status: ["סטטוס"] };
  const who = (p) => [p.unit, K.orgRefLabel(p.org)].filter(Boolean).join(" · ");
  const CLOSED = "נסגרה";
  const TODO = "צריכה לטפל";
  K.PNIYOT_FIELDS = FIELDS;

  /** אותו סדר עדיפויות כמו בעיצוב המותנה באקסל: צבעי תאריך המעקב גוברים על הסטטוס */
  function stateOf(p, today) {
    if (p.followUp && p.followUp < today) return "overdue";
    if (p.followUp && p.followUp === today) return "today";
    if (p.status === CLOSED) return "closed";
    if (p.status === TODO) return "todo";
    if (p.status) return "progress";
    return "none";
  }
  K.pniyaState = stateOf;
  K.STATE_LABEL = { overdue: "מעקב באיחור", today: "מעקב היום", closed: "נסגרה", todo: "צריכה לטפל", progress: "בטיפול", none: "ללא סטטוס" };

  const VIEWS = [
    ["open", "פתוחות"],
    ["followups", "למעקב היום"],
    ["todo", "צריכה לטפל"],
    ["closed", "סגורות"],
    ["all", "הכל"],
  ];
  const SORTS = [
    ["followUp", "לפי תאריך מעקב"],
    ["dateDesc", "פניות חדשות קודם"],
    ["dateAsc", "פניות ישנות קודם"],
    ["name", "לפי שם"],
    ["updated", "עודכנו לאחרונה"],
  ];

  const UI_KEY = "kama.ui.pniyot";
  const ui = Object.assign({ view: "open", status: "", q: "", sort: "followUp" }, JSON.parse(localStorage.getItem(UI_KEY) || "{}"));
  ui.q = "";
  const saveUi = () => localStorage.setItem(UI_KEY, JSON.stringify({ view: ui.view, status: ui.status, sort: ui.sort }));

  function counts(list, today) {
    const c = { all: list.length, open: 0, followups: 0, overdue: 0, today: 0, todo: 0, closed: 0 };
    list.forEach((p) => {
      const s = stateOf(p, today);
      if (p.status !== CLOSED) c.open++;
      else c.closed++;
      if (s === "overdue") c.overdue++;
      if (s === "today") c.today++;
      if (p.status === TODO) c.todo++;
    });
    c.followups = c.overdue + c.today;
    return c;
  }
  K.pniyotCounts = counts;

  function matchView(p, view, today) {
    switch (view) {
      case "open":
        return p.status !== CLOSED;
      case "followups":
        return !!p.followUp && p.followUp <= today;
      case "todo":
        return p.status === TODO;
      case "closed":
        return p.status === CLOSED;
      default:
        return true;
    }
  }

  function filtered() {
    const today = K.today();
    const q = ui.q.trim().toLowerCase();
    let list = K.state.pniyot.filter((p) => matchView(p, ui.view, today) && (!ui.status || p.status === ui.status));
    if (q) list = list.filter((p) => FIELDS.some((f) => String(f.type === "org" ? K.orgRefLabel(p.org) : p[f.key] ?? "").toLowerCase().includes(q)));
    const by = {
      followUp: (a, b) => (a.followUp || "9999").localeCompare(b.followUp || "9999") || (b.date || "").localeCompare(a.date || ""),
      dateDesc: (a, b) => (b.date || "").localeCompare(a.date || "") || (b.createdAt || 0) - (a.createdAt || 0),
      dateAsc: (a, b) => (a.date || "").localeCompare(b.date || "") || (a.createdAt || 0) - (b.createdAt || 0),
      name: (a, b) => (a.name || "").localeCompare(b.name || "", "he"),
      updated: (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0),
    };
    return list.sort(by[ui.sort] || by.followUp);
  }

  const statuses = () => (K.state.settings.statuses && K.state.settings.statuses.length ? K.state.settings.statuses : K.DEFAULT_STATUSES);
  const statusOptions = (current, withEmpty = true) => {
    const list = statuses().slice();
    if (current && !list.includes(current)) list.push(current);
    return (withEmpty ? `<option value="">—</option>` : "") + list.map((s) => `<option ${s === current ? "selected" : ""}>${K.esc(s)}</option>`).join("");
  };

  /* ---------------- רינדור ---------------- */
  let root;
  function render(el) {
    root = el;
    el.innerHTML = `
      <div class="page-head">
        <div>
          <h1>מעקב פניות</h1>
          <p class="sub" id="pn-sub"></p>
        </div>
        <div class="head-actions">
          ${K.canEdit() ? `<button class="btn ghost" data-act="import" title="ייבוא מקובץ Excel">${K.icon("upload", 18)}<span>ייבוא</span></button>` : ""}
          <button class="btn ghost" data-act="export" title="ייצוא לקובץ Excel">${K.icon("download", 18)}<span>ייצוא לאקסל</span></button>
          ${K.canEdit() ? `<button class="btn primary hide-mobile" data-act="new">${K.icon("plus", 18)}<span>פנייה חדשה</span></button>` : ""}
        </div>
      </div>
      <div class="seg" id="pn-views" role="tablist"></div>
      <div class="toolbar">
        <label class="search">${K.icon("search", 18)}<input type="search" id="pn-q" placeholder="חיפוש בשם, בעיה, הערות, מספר…" autocomplete="off"></label>
        <select id="pn-status" aria-label="סינון לפי סטטוס"></select>
        <select id="pn-sort" aria-label="מיון">${SORTS.map(([v, t]) => `<option value="${v}">${t}</option>`).join("")}</select>
      </div>
      <div id="pn-list"></div>
      <div class="legend">
        ${["overdue", "today", "closed", "todo", "progress"].map((k) => `<span class="lg st-${k}"><i></i>${K.STATE_LABEL[k]}</span>`).join("")}
      </div>
      ${K.canEdit() ? `<button class="fab" data-act="new" aria-label="פנייה חדשה">${K.icon("plus", 26)}</button>` : ""}
      <input type="file" id="pn-file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden>`;

    const q = el.querySelector("#pn-q");
    q.value = ui.q;
    q.oninput = K.debounce(() => {
      ui.q = q.value;
      renderList();
    }, 150);
    el.querySelector("#pn-sort").value = ui.sort;
    el.querySelector("#pn-sort").onchange = (e) => {
      ui.sort = e.target.value;
      saveUi();
      renderList();
    };
    el.querySelector("#pn-status").onchange = (e) => {
      ui.status = e.target.value;
      saveUi();
      renderList();
    };
    el.querySelector("#pn-views").onclick = (e) => {
      const b = e.target.closest("[data-view]");
      if (!b) return;
      ui.view = b.dataset.view;
      saveUi();
      update();
    };
    el.addEventListener("click", onClick);
    el.addEventListener("change", onChange);
    el.querySelector("#pn-file").onchange = (e) => {
      const f = e.target.files[0];
      e.target.value = "";
      if (f) importFile(f);
    };
    update();
  }

  function update() {
    if (!root || !root.isConnected) return;
    const today = K.today();
    const c = counts(K.state.pniyot, today);
    root.querySelector("#pn-sub").textContent = `${c.all} פניות · ${c.open} פתוחות` + (c.followups ? ` · ${c.followups} למעקב היום` : "");
    root.querySelector("#pn-views").innerHTML = VIEWS.map(
      ([v, t]) =>
        `<button role="tab" data-view="${v}" class="${ui.view === v ? "on" : ""} ${v === "followups" && c.overdue ? "warn" : ""}">${t}<b>${c[v]}</b></button>`
    ).join("");
    const st = root.querySelector("#pn-status");
    st.innerHTML = `<option value="">כל הסטטוסים</option>` + statuses().map((s) => `<option ${s === ui.status ? "selected" : ""}>${K.esc(s)}</option>`).join("");
    renderList();
  }

  function followHtml(p) {
    if (!p.followUp) return `<span class="muted">—</span>`;
    return `<span class="fu-date">${K.fmtDate(p.followUp, true)}</span><small class="fu-rel">${K.relDay(p.followUp)}</small>`;
  }

  function renderList() {
    const box = root.querySelector("#pn-list");
    const list = filtered();
    const today = K.today();
    if (!list.length) {
      const empty = !K.state.pniyot.length;
      box.innerHTML = `<div class="empty">
        ${K.icon("inbox", 40)}
        <h3>${empty ? "עוד אין פניות" : "לא נמצאו פניות"}</h3>
        <p>${empty ? (K.canEdit() ? "אפשר להוסיף פנייה חדשה או לייבא את קובץ האקסל הקיים." : "כשיתווספו פניות הן יופיעו כאן.") : "נסי לשנות את הסינון או את החיפוש."}</p>
        ${empty && K.canEdit() ? `<div class="row-btns"><button class="btn primary" data-act="new">${K.icon("plus", 18)}פנייה חדשה</button><button class="btn ghost" data-act="import">${K.icon("upload", 18)}ייבוא מאקסל</button></div>` : ""}
      </div>`;
      return;
    }
    const rows = list
      .map((p) => {
        const s = stateOf(p, today);
        return `<tr class="st-${s}" data-id="${K.esc(p.id)}" tabindex="0">
          <td class="c-date">${K.fmtDate(p.date)}</td>
          <td class="c-name"><b>${K.esc(p.name)}</b>${who(p) ? `<small>${K.esc(who(p))}</small>` : ""}</td>
          <td class="c-text"><div class="clamp">${K.esc(p.problem)}</div></td>
          <td class="c-case">${K.esc(p.caseNumber)}</td>
          <td class="c-status"><select class="status-sel" data-status="${K.esc(p.id)}" aria-label="סטטוס" ${K.canEdit() ? "" : "disabled"}>${statusOptions(p.status)}</select></td>
          <td class="c-text"><div class="clamp">${K.esc(p.handlers)}</div></td>
          <td class="c-fu">${followHtml(p)}</td>
          <td class="c-text c-notes"><div class="clamp">${K.esc(p.notes)}</div></td>
        </tr>`;
      })
      .join("");
    const cards = list
      .map((p) => {
        const s = stateOf(p, today);
        const badge = s === "overdue" || s === "today" ? K.STATE_LABEL[s] : p.status || "ללא סטטוס";
        return `<article class="pcard st-${s}" data-id="${K.esc(p.id)}">
          <div class="pc-top">
            <span class="badge">${K.esc(badge)}</span>
            ${p.followUp ? `<span class="pc-fu">${K.icon("clock", 15)} ${K.fmtDate(p.followUp, true)} · ${K.relDay(p.followUp)}</span>` : ""}
          </div>
          <h3>${K.esc(p.name || "ללא שם")}${who(p) ? ` <small>${K.esc(who(p))}</small>` : ""}</h3>
          ${p.problem ? `<p class="pc-problem">${K.esc(p.problem)}</p>` : ""}
          ${p.notes ? `<p class="pc-notes">${K.esc(p.notes)}</p>` : ""}
          <div class="pc-meta">
            ${p.handlers ? `<span>${K.esc(p.handlers)}</span>` : ""}
            ${p.date ? `<span>נפתחה ${K.fmtDate(p.date)}</span>` : ""}
          </div>
          <div class="pc-actions">
            <select class="status-sel" data-status="${K.esc(p.id)}" aria-label="סטטוס" ${K.canEdit() ? "" : "disabled"}>${statusOptions(p.status)}</select>
            ${p.phone ? `<a class="icon-btn" href="${K.telLink(p.phone)}" aria-label="חיוג">${K.icon("phone", 18)}</a><a class="icon-btn wa" href="${K.waLink(p.phone)}" target="_blank" rel="noopener" aria-label="וואטסאפ">${K.icon("chat", 18)}</a>` : ""}
          </div>
        </article>`;
      })
      .join("");
    box.innerHTML = `
      <div class="table-wrap"><table class="ptable">
        <thead><tr><th>תאריך פנייה</th><th>שם</th><th>הבעיה</th><th>מספר פנייה</th><th>סטטוס טיפול</th><th>גורמים מטפלים</th><th>תאריך מעקב</th><th>הערות</th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>
      <div class="cards">${cards}</div>
      <p class="list-count">מוצגות ${list.length} מתוך ${K.state.pniyot.length}</p>`;
  }

  function onClick(e) {
    const act = e.target.closest("[data-act]");
    if (act) {
      const a = act.dataset.act;
      if (a === "new" && K.canEdit()) openEditor(null);
      if (a === "export") exportXlsx();
      if (a === "import" && K.canEdit()) root.querySelector("#pn-file").click();
      return;
    }
    if (e.target.closest("select, a, button, input")) return;
    const row = e.target.closest("[data-id]");
    if (row) openEditor(K.state.pniyot.find((p) => p.id === row.dataset.id));
  }
  function onChange(e) {
    const sel = e.target.closest("[data-status]");
    if (!sel || !K.canEdit()) return;
    K.store.update(sel.dataset.status, { status: sel.value });
    K.toast("הסטטוס עודכן");
  }
  root = null;

  /* ---------------- עריכה ---------------- */
  function suggestions(key) {
    const set = new Set();
    K.state.pniyot.forEach((p) => {
      String(p[key] || "")
        .split(/[,،]/)
        .map((s) => s.trim())
        .filter(Boolean)
        .forEach((s) => set.add(s));
    });
    return [...set].sort((a, b) => a.localeCompare(b, "he"));
  }

  function fieldHtml(f, p) {
    const v = p[f.key] ?? "";
    const id = "f-" + f.key;
    const attrs = `id="${id}" name="${f.key}" ${f.ltr ? 'dir="ltr"' : ""} ${f.inputmode ? `inputmode="${f.inputmode}"` : ""}`;
    let input;
    if (f.type === "textarea") input = `<textarea ${attrs} rows="${f.rows || 3}">${K.esc(v)}</textarea>`;
    else if (f.type === "status") input = `<select ${attrs}>${statusOptions(v)}</select>`;
    else if (f.type === "org") input = K.orgSelectHtml(attrs, v);
    else if (f.type === "date") input = `<input type="date" ${attrs} value="${K.esc(v)}">`;
    else if (f.type === "tel") input = `<input type="tel" ${attrs} value="${K.esc(v)}" autocomplete="off">`;
    else
      input = `<input type="text" ${attrs} value="${K.esc(v)}" ${f.suggest ? `list="dl-${f.key}"` : ""} autocomplete="off">${
        f.suggest ? `<datalist id="dl-${f.key}">${suggestions(f.key).map((s) => `<option value="${K.esc(s)}">`).join("")}</datalist>` : ""
      }`;
    let extra = "";
    if (f.key === "followUp") {
      const days = [0, 1, 2, 3, 4, 5].map((d) => `<button type="button" class="chip" data-fu="${K.nextWeekday(d)}">${K.DAYS[d]}</button>`).join("");
      extra = `<div class="chips">
        <button type="button" class="chip" data-fu="${K.today()}">היום</button>
        <button type="button" class="chip" data-fu="${K.addDays(null, 1)}">מחר</button>
        <button type="button" class="chip" data-fu="${K.addDays(null, 3)}">+3 ימים</button>
        <button type="button" class="chip" data-fu="${K.addDays(null, 7)}">שבוע</button>
        <span class="chip-sep"></span>${days}
        <button type="button" class="chip ghost" data-fu="">ניקוי</button>
      </div>`;
    }
    if (f.key === "phone" && v) {
      extra = `<div class="chips"><a class="chip" href="${K.telLink(v)}">${K.icon("phone", 14)} חיוג</a><a class="chip" href="${K.waLink(v)}" target="_blank" rel="noopener">${K.icon("chat", 14)} וואטסאפ</a></div>`;
    }
    const full = f.type === "textarea" ? "full" : "";
    return `<div class="field ${full} fld-${f.key}"><label for="${id}">${f.uiLabel || f.label}${f.required ? " *" : ""}</label>${input}${extra}</div>`;
  }

  function openEditor(p, preset = {}) {
    const ro = !K.canEdit();
    if (!p && ro) return;
    const isNew = !p;
    p = p || { date: K.today(), status: TODO, ...preset };
    const order = ["name", "unit", "org", "date", "personalNumber", "phone", "caseNumber", "problem", "content", "status", "handlers", "followUp", "notes"];
    const byKey = Object.fromEntries(FIELDS.map((f) => [f.key, f]));
    const meta =
      !isNew && p.updatedAt
        ? `<p class="meta-line">עודכן לאחרונה ${new Date(p.updatedAt).toLocaleString("he-IL", { dateStyle: "short", timeStyle: "short" })}${p.updatedBy ? " · " + K.esc(p.updatedBy) : ""}</p>`
        : "";
    let dirty = false;
    K.modal({
      title: isNew ? "פנייה חדשה" : p.name || "עריכת פנייה",
      wide: true,
      body: `${ro ? `<p class="ro-note">${K.icon("lock", 16)} יש לך הרשאת צפייה בלבד</p>` : ""}<form id="pn-form" novalidate><fieldset class="form-grid" ${ro ? "disabled" : ""}>
          ${order.map((k) => fieldHtml(byKey[k], p)).join("")}
          <div class="field full closed-hint" hidden><div class="hint">${K.icon("alert", 16)} הפנייה מסומנת כסגורה אבל עדיין יש לה תאריך מעקב, ולכן היא תמשיך להופיע כמעקב. <button type="button" class="link" data-clear-fu>ניקוי תאריך המעקב</button></div></div>
        </fieldset></form>${meta}`,
      footer: ro
        ? `<span class="grow"></span><button class="btn ghost" data-cancel>סגירה</button>`
        : `${isNew ? "" : `<button class="btn danger-ghost" data-del>${K.icon("trash", 18)}מחיקה</button>`}
        <span class="grow"></span>
        <button class="btn ghost" data-cancel>ביטול</button>
        <button class="btn primary" data-save>${K.icon("check", 18)}שמירה</button>`,
      beforeClose: async () => !dirty || (await K.confirm("יש שינויים שלא נשמרו. לסגור בלי לשמור?", { okText: "סגירה בלי שמירה", danger: true })),
      onMount: (el, api) => {
        const form = el.querySelector("#pn-form");
        const fu = form.querySelector("#f-followUp");
        const stSel = form.querySelector("#f-status");
        const hint = form.querySelector(".closed-hint");
        const refreshHint = () => (hint.hidden = ro || !(stSel.value === CLOSED && fu.value));
        refreshHint();
        form.addEventListener("input", () => {
          dirty = true;
          refreshHint();
        });
        form.addEventListener("change", refreshHint);
        form.addEventListener("click", (e) => {
          const c = e.target.closest("[data-fu]");
          if (c) {
            fu.value = c.dataset.fu;
            dirty = true;
            refreshHint();
          }
          if (e.target.closest("[data-clear-fu]")) {
            fu.value = "";
            dirty = true;
            refreshHint();
          }
        });
        form.addEventListener("submit", (e) => {
          e.preventDefault();
          save();
        });
        const save = () => {
          const data = {};
          FIELDS.forEach((f) => (data[f.key] = (form.elements[f.key].value || "").trim()));
          if (!data.name) {
            form.querySelector("#f-name").focus();
            K.toast("צריך למלא שם", "error");
            return;
          }
          if (data.phone && K.captureContact && K.captureContact({ name: data.name, phone: data.phone, role: data.unit, org: data.org, source: "פנייה" }) === "added")
            setTimeout(() => K.toast(`${data.name} נוסף/ה לאלפון`, "ok"), 900);
          if (isNew) K.store.add(data);
          else K.store.update(p.id, data);
          dirty = false;
          api.close(true);
          K.toast(isNew ? "הפנייה נוספה" : "השינויים נשמרו", "ok");
        };
        if (ro) {
          el.querySelector("[data-cancel]").onclick = () => api.close(true);
          return;
        }
        el.querySelector("[data-save]").onclick = save;
        el.querySelector("[data-cancel]").onclick = () => api.close();
        const del = el.querySelector("[data-del]");
        if (del)
          del.onclick = async () => {
            if (await K.confirm(`למחוק את הפנייה של ${p.name || "ללא שם"}? אי אפשר לבטל את המחיקה.`, { okText: "מחיקה", danger: true, title: "מחיקת פנייה" })) {
              K.store.remove(p.id);
              api.close(true);
              K.toast("הפנייה נמחקה");
            }
          };
        if (isNew) setTimeout(() => form.querySelector("#f-name").focus(), 80);
      },
    });
  }
  K.setPniyotView = (v) => {
    ui.view = v;
    ui.status = "";
    saveUi();
  };
  K.newPniya = (preset) => openEditor(null, preset || {});
  K.openPniya = (id) => openEditor(id ? K.state.pniyot.find((p) => p.id === id) : null);

  /* ---------------- ייצוא לאקסל ---------------- */
  function exportXlsx() {
    const S = K.xlsx.S;
    const list = K.state.pniyot.slice().sort((a, b) => (a.date || "").localeCompare(b.date || "") || (a.createdAt || 0) - (b.createdAt || 0));
    const n = Math.max(list.length, 1);
    const last = 3 + n;
    const cfEnd = last + 300;
    const rows = [];
    rows[0] = [
      { v: "מעקב פניות", s: S.title },
      null,
      null,
      { v: "פניות למעקב היום:", s: S.bold },
      { f: `COUNTIFS(K4:K${last},TODAY())`, s: S.count },
      null,
      { v: "מעקבים באיחור:", s: S.bold },
      { f: `COUNTIFS(K4:K${last},"<"&TODAY())`, s: S.count },
    ];
    rows[1] = null;
    rows[2] = FIELDS.map((f) => ({ v: f.label, s: S.head }));
    const cell = (f, v) => (f.type === "date" ? { v: v || "", t: "d", s: S.date } : f.type === "org" ? { v: K.orgRefLabel(v, undefined, { full: true }), s: S.text } : { v: v ?? "", s: S.text });
    list.forEach((p, i) => (rows[3 + i] = FIELDS.map((f) => cell(f, p[f.key]))));
    if (!list.length) rows[3] = FIELDS.map((f) => cell(f, ""));

    const st = statuses();
    const lists = [];
    lists[0] = [{ v: "סטטוס טיפול", s: S.head }, null, { v: "מקרא צבעים – גיליון מעקב פניות", s: S.bold }];
    st.forEach((s, i) => (lists[1 + i] = [{ v: s, s: S.text }]));
    const legend = [
      ["overdue", "תאריך המעקב עבר – מעקב באיחור"],
      ["today", "תאריך המעקב הוא היום – לשלוח הודעת מעקב"],
      ["closed", 'סטטוס "נסגרה" – הפנייה טופלה ונסגרה'],
      ["todo", 'סטטוס "צריכה לטפל" – הפנייה ממתינה לטיפול שלי'],
      ["progress", "כל סטטוס אחר – הפנייה בטיפול"],
    ];
    legend.forEach(([k, t], i) => {
      const r = 2 + i;
      lists[r] = lists[r] || [];
      lists[r][2] = { v: t, s: S.legend + K.xlsx.LEGEND_KEYS.indexOf(k) };
    });
    const nr = Math.max(st.length + 1, 8) + 1;
    lists[nr] = lists[nr] || [];
    lists[nr][2] = { v: "סדר עדיפות: צבעי תאריך המעקב (סגול) גוברים על צבעי הסטטוס, גם על פנייה שנסגרה.", s: S.note };

    const LC = K.xlsx.colL(FIELDS.length - 1);
    const rng = `A4:${LC}${cfEnd}`;
    const rule = (dxf, pr, f) => `<cfRule type="expression" dxfId="${dxf}" priority="${pr}" stopIfTrue="1"><formula>${f}</formula></cfRule>`;
    const xe = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    const extraXml =
      `<conditionalFormatting sqref="${rng}">` +
      rule(0, 1, xe('AND($K4<>"",$K4<TODAY())')) +
      rule(1, 2, xe('AND($K4<>"",$K4=TODAY())')) +
      rule(2, 3, xe(`$I4="${CLOSED}"`)) +
      rule(3, 4, xe(`$I4="${TODO}"`)) +
      rule(4, 5, xe('$I4<>""')) +
      `</conditionalFormatting>` +
      `<dataValidations count="2">` +
      `<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="סטטוס לא ברשימה" error="בחרי סטטוס מהרשימה (אפשר להוסיף סטטוסים בגיליון רשימות)" sqref="I4:I${cfEnd}"><formula1>${xe(`'רשימות'!$A$2:$A$${st.length + 1}`)}</formula1></dataValidation>` +
      `<dataValidation type="date" operator="greaterThan" allowBlank="1" showErrorMessage="1" error="יש להזין תאריך" sqref="A4:A${cfEnd} K4:K${cfEnd}"><formula1>1</formula1></dataValidation>` +
      `</dataValidations>`;

    const blob = K.xlsx.build({
      sheets: [
        {
          name: "מעקב פניות",
          rtl: true,
          cols: FIELDS.map((f) => f.width),
          rows,
          heights: { 0: 26 },
          freezeRows: 3,
          extraXml,
          table: { name: "tblPniyot", ref: `A3:${LC}${last}`, columns: FIELDS.map((f) => f.label) },
        },
        { name: "רשימות", rtl: true, cols: [30, 3, 62], rows: lists },
      ],
    });
    K.download(blob, `מעקב פניות ${K.today()}.xlsx`);
    K.toast("קובץ האקסל ירד", "ok");
  }
  K.exportPniyot = exportXlsx;

  /* ---------------- ייבוא מאקסל ---------------- */
  const norm = (s) => String(s ?? "").replace(/[\s"'״׳`]/g, "").toLowerCase();
  function toISO(v) {
    if (v == null || v === "") return "";
    if (typeof v === "number") return v > 20000 && v < 80000 ? K.xlsx.serialToISO(v) : "";
    const s = String(v).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    const m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})$/);
    if (m) {
      const y = m[3].length === 2 ? "20" + m[3] : m[3];
      return `${y}-${K.pad(+m[2])}-${K.pad(+m[1])}`;
    }
    return "";
  }

  async function parseFile(file) {
    const wb = await K.xlsx.read(await file.arrayBuffer());
    let sheet, headerRow, colMap;
    for (const sh of wb.sheets) {
      for (let r = 0; r < Math.min(sh.rows.length, 20); r++) {
        const hdr = (sh.rows[r] || []).map(norm);
        if (hdr.includes(norm("שם")) && (hdr.includes(norm("סטטוס טיפול")) || hdr.includes(norm("תאריך פנייה")) || hdr.includes(norm("הבעיה")))) {
          sheet = sh;
          headerRow = r;
          colMap = {};
          FIELDS.forEach((f) => {
            const names = [f.label, ...(ALIASES[f.key] || [])].map(norm);
            const idx = hdr.findIndex((h) => names.includes(h));
            if (idx >= 0) colMap[f.key] = idx;
          });
          break;
        }
      }
      if (sheet) break;
    }
    if (!sheet) throw new Error('לא נמצאה בקובץ טבלה עם כותרות כמו "שם" ו"סטטוס טיפול"');
    const items = [];
    for (let r = headerRow + 1; r < sheet.rows.length; r++) {
      const row = sheet.rows[r] || [];
      const o = {};
      FIELDS.forEach((f) => {
        if (colMap[f.key] == null) return;
        let v = row[colMap[f.key]];
        if (f.type === "date") v = toISO(v);
        else if (v == null) v = "";
        else if (typeof v === "number") {
          v = String(v);
          if (f.key === "phone" && /^5\d{8}$/.test(v)) v = "0" + v;
        } else v = String(v).trim();
        o[f.key] = v;
      });
      // "פלגה/צוות" מאקסל הוא טקסט: מנסים להתאים למסגרת קיימת, אחרת שומרים אותו כתפקיד
      if (o.org) {
        const ref = K.orgRefFromText(o.org);
        if (!ref && !o.unit) o.unit = o.org;
        o.org = ref;
      }
      if (FIELDS.some((f) => o[f.key])) items.push(o);
    }
    // סטטוסים מגיליון "רשימות"
    const found = [];
    const lists = wb.sheets.find((s) => norm(s.name) === norm("רשימות"));
    if (lists) {
      const hr = lists.rows.findIndex((r) => r && norm(r[0]) === norm("סטטוס טיפול"));
      if (hr >= 0) for (let r = hr + 1; r < lists.rows.length && lists.rows[r] && lists.rows[r][0]; r++) found.push(String(lists.rows[r][0]).trim());
    }
    items.forEach((i) => i.status && found.push(i.status));
    return { items, statuses: [...new Set(found)] };
  }

  const dupKey = (p) => [p.date, norm(p.name), norm(p.problem)].join("|");

  async function importFile(file) {
    if (!K.canEdit()) return;
    let res;
    try {
      res = await parseFile(file);
    } catch (e) {
      console.error(e);
      K.toast(e.message || "לא ניתן לקרוא את הקובץ", "error");
      return;
    }
    const existing = new Set(K.state.pniyot.map(dupKey));
    const fresh = res.items.filter((i) => !existing.has(dupKey(i)));
    const dups = res.items.length - fresh.length;
    const newStatuses = res.statuses.filter((s) => !statuses().includes(s));
    K.modal({
      title: "ייבוא מאקסל",
      body: `<div class="import-sum">
          <p><b>${K.esc(file.name)}</b></p>
          <ul>
            <li>נמצאו <b>${res.items.length}</b> פניות בקובץ</li>
            ${K.state.pniyot.length ? `<li><b>${fresh.length}</b> חדשות${dups ? `, <b>${dups}</b> כבר קיימות במערכת (אותו תאריך, שם ובעיה)` : ""}</li>` : ""}
            ${newStatuses.length ? `<li>סטטוסים חדשים שיתווספו לרשימה: ${newStatuses.map(K.esc).join(", ")}</li>` : ""}
          </ul>
          ${res.items.length ? `<div class="preview">${res.items
            .slice(0, 5)
            .map((i) => `<div><b>${K.esc(i.name || "—")}</b> · ${K.esc(i.problem || "")} <span class="muted">${K.esc(i.status || "")}</span></div>`)
            .join("")}${res.items.length > 5 ? `<div class="muted">ועוד ${res.items.length - 5}…</div>` : ""}</div>` : ""}
        </div>`,
      footer: `<button class="btn ghost" data-close-btn>ביטול</button>
        ${K.state.pniyot.length ? `<button class="btn danger-ghost" data-replace>החלפת כל הנתונים</button>` : ""}
        <button class="btn primary" data-add ${fresh.length ? "" : "disabled"}>${K.state.pniyot.length ? `הוספת ${fresh.length} החדשות` : `ייבוא ${fresh.length} פניות`}</button>`,
      onMount: (el, api) => {
        el.querySelector("[data-close-btn]").onclick = () => api.close();
        const addStatuses = async () => {
          if (newStatuses.length) {
            const all = statuses().filter((s) => s !== CLOSED);
            await K.store.saveSettings({ statuses: [...all, ...newStatuses, ...(statuses().includes(CLOSED) ? [CLOSED] : [])] });
          }
        };
        el.querySelector("[data-add]").onclick = async () => {
          api.close(true);
          try {
            await addStatuses();
            await K.store.bulkAdd(fresh);
            fresh.forEach((i) => i.phone && K.captureContact && K.captureContact({ name: i.name, phone: i.phone, role: i.unit, org: i.org, source: "ייבוא פניות" }));
            K.toast(`יובאו ${fresh.length} פניות`, "ok");
          } catch (e) {
            K.onStoreError(e);
          }
        };
        const rep = el.querySelector("[data-replace]");
        if (rep)
          rep.onclick = async () => {
            if (!(await K.confirm(`כל ${K.state.pniyot.length} הפניות שבמערכת יימחקו ובמקומן ייכנסו ${res.items.length} הפניות מהקובץ. להמשיך?`, { okText: "החלפה", danger: true }))) return;
            api.close(true);
            try {
              await addStatuses();
              await K.store.replaceAll(res.items);
              res.items.forEach((i) => i.phone && K.captureContact && K.captureContact({ name: i.name, phone: i.phone, role: i.unit, org: i.org, source: "ייבוא פניות" }));
              K.toast("הנתונים הוחלפו", "ok");
            } catch (e) {
              K.onStoreError(e);
            }
          };
      },
    });
  }
  K.importPniyotFile = importFile;

  K.registerPage({ id: "pniyot", title: "מעקב פניות", icon: "inbox", order: 10, collections: ["pniyot"], module: "פניות חיילים, סטטוסים ומעקבים", render, update, badge: () => counts(K.state.pniyot, K.today()).followups });
})(window.K);
