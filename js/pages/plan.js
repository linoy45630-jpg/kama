/* עמוד: תוכנית שנתית (לוח שנה של אירועים) */
(function (K) {
  "use strict";

  const COL = "events";
  const MONTHS = ["ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"];
  const MODES = { physical: "פיזי", zoom: "זום" };
  const SCOPES = { unit: "יחידתי", companies: "פלגתי", teams: "צוותי" };
  const STATUSES = { planned: "מתוכנן", confirmed: "סגור", done: "בוצע", cancelled: "בוטל" };
  const TIME_TYPES = { date: "תאריך", range: "טווח תאריכים", month: "כללי (חודש)" };

  /* ---------------- מבנה היחידה ---------------- */
  const allTeams = (org) => K.orgTeams(org);

  function scopeLabel(e, org = K.org()) {
    const ids = e.targetIds || [];
    if (e.scope === "companies") {
      const names = org.companies.filter((c) => ids.includes(c.id)).map((c) => c.name);
      return names.length ? names.join(", ") : "פלגתי";
    }
    if (e.scope === "teams") {
      const names = allTeams(org)
        .filter((t) => ids.includes(t.id))
        .map((t) => t.name);
      return names.length ? names.join(", ") : "צוותי";
    }
    return org.unitName ? `יחידתי · ${org.unitName}` : "יחידתי";
  }
  K.eventScopeLabel = scopeLabel;

  /** האם האירוע רלוונטי לסינון ארגוני: "" / "c:<id>" / "t:<id>" */
  function matchOrg(e, filter, org) {
    if (!filter) return true;
    if (!e.scope || e.scope === "unit") return true;
    const ids = e.targetIds || [];
    const [kind, id] = filter.split(":");
    if (kind === "c") {
      if (e.scope === "companies") return ids.includes(id);
      const c = org.companies.find((x) => x.id === id);
      return !!c && c.teams.some((t) => ids.includes(t.id));
    }
    if (kind === "t") {
      if (e.scope === "teams") return ids.includes(id);
      const t = allTeams(org).find((x) => x.id === id);
      return !!t && ids.includes(t.companyId);
    }
    return true;
  }

  /* ---------------- זמנים ---------------- */
  const ym = (iso) => iso.slice(0, 7);
  const monthStart = (m) => m + "-01";
  const monthEnd = (m) => {
    const [y, mo] = m.split("-").map(Number);
    return K.iso(new Date(y, mo, 0));
  };
  const addMonths = (m, n) => {
    const [y, mo] = m.split("-").map(Number);
    const d = new Date(y, mo - 1 + n, 1);
    return `${d.getFullYear()}-${K.pad(d.getMonth() + 1)}`;
  };
  const monthTitle = (m) => {
    const [y, mo] = m.split("-").map(Number);
    return `${MONTHS[mo - 1]} ${y}`;
  };
  /** תחילת וסוף האירוע (YYYY-MM-DD) לצורך מיון וחפיפה */
  function span(e) {
    if (e.timeType === "month" && e.month) return [monthStart(e.month), monthEnd(e.month)];
    if (e.timeType === "range" && e.date) return [e.date, e.endDate && e.endDate >= e.date ? e.endDate : e.date];
    if (e.date) return [e.date, e.date];
    return ["9999-12-31", "9999-12-31"];
  }
  K.eventSpan = span;
  const sortKey = (e) => span(e)[0] + (e.timeType === "month" ? "0" : "1") + (e.startTime || "99:99");

  function whenLabel(e, withYear = false) {
    const f = (iso) => {
      const d = K.parseISO(iso);
      return `${K.DAYS[d.getDay()]} ${d.getDate()}.${d.getMonth() + 1}${withYear ? "." + String(d.getFullYear()).slice(2) : ""}`;
    };
    const hours = e.startTime ? ` · ${e.startTime}${e.endTime ? K.DASH + e.endTime : ""}` : "";
    if (e.timeType === "month" && e.month) return `${monthTitle(e.month)}${e.timeNote ? " · " + e.timeNote : ""}`;
    if (e.timeType === "range" && e.date) return `${f(e.date)} ${K.DASH} ${f(e.endDate || e.date)}${hours}`;
    if (e.date) return `${f(e.date)}${hours}`;
    return "ללא מועד";
  }
  K.eventWhen = whenLabel;

  const taskProgress = (e) => {
    const all = (e.tasks || []).filter((t) => t.text);
    return { done: all.filter((t) => t.done).length, total: all.length };
  };

  /* ---------------- מצב התצוגה ---------------- */
  const UI_KEY = "kama.ui.plan";
  const ui = Object.assign({ view: "month", month: ym(K.today()), org: "", mode: "", showCancelled: false, q: "" }, JSON.parse(localStorage.getItem(UI_KEY) || "{}"));
  ui.q = "";
  ui.selected = K.today();
  const saveUi = () => localStorage.setItem(UI_KEY, JSON.stringify({ view: ui.view, month: ui.month, org: ui.org, mode: ui.mode, showCancelled: ui.showCancelled }));

  function filtered() {
    const org = K.org();
    const q = ui.q.trim().toLowerCase();
    return (K.state[COL] || [])
      .filter((e) => (ui.showCancelled || e.status !== "cancelled") && (!ui.mode || e.mode === ui.mode) && matchOrg(e, ui.org, org))
      .filter((e) => {
        if (!q) return true;
        const hay = [e.title, e.category, e.location, e.notes, scopeLabel(e, org), e.owner, ...(e.participants || []).map((p) => p.name + " " + p.role), ...(e.tasks || []).map((t) => t.text + " " + (t.owner || ""))]
          .join(" ")
          .toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
  }

  /* ---------------- רינדור ---------------- */
  let root;
  function render(el) {
    root = el;
    if (window.matchMedia("(max-width: 860px)").matches && ui.view === "year") ui.view = "list";
    el.innerHTML = `
      <div class="page-head">
        <div><h1>תוכנית שנתית</h1><p class="sub" id="pl-sub"></p></div>
        <div class="head-actions">
          <button class="btn ghost" data-act="export" title="ייצוא לאקסל">${K.icon("download", 18)}<span>ייצוא לאקסל</span></button>
          ${K.canEdit() ? `<button class="btn primary hide-mobile" data-act="new">${K.icon("plus", 18)}<span>אירוע חדש</span></button>` : ""}
        </div>
      </div>
      <div class="cal-bar">
        <div class="seg seg-tight" id="pl-views">
          ${[["month", "חודש"], ["year", "שנה"], ["list", "רשימה"]].map(([v, t]) => `<button data-view="${v}">${t}</button>`).join("")}
        </div>
        <div class="cal-nav">
          <h2 id="pl-title"></h2>
          <button class="icon-btn flip" data-nav="-1" aria-label="הקודם">${K.icon("arrow", 18)}</button>
          <button class="btn ghost sm" data-nav="0">היום</button>
          <button class="icon-btn" data-nav="1" aria-label="הבא">${K.icon("arrow", 18)}</button>
        </div>
      </div>
      <div class="toolbar">
        <label class="search">${K.icon("search", 18)}<input type="search" id="pl-q" placeholder="חיפוש אירוע, משתתף, אחראי…" autocomplete="off"></label>
        <select id="pl-org" aria-label="שיוך"></select>
        <select id="pl-mode" aria-label="אופן"><option value="">פיזי + זום</option><option value="physical">פיזי בלבד</option><option value="zoom">זום בלבד</option></select>
      </div>
      <div id="pl-body"></div>
      <div class="legend">
        <span class="lg sc-unit"><i></i>יחידתי</span><span class="lg sc-companies"><i></i>פלגתי</span><span class="lg sc-teams"><i></i>צוותי</span>
        <span class="lg">${K.icon("video", 14)} זום</span>
        <label class="lg check"><input type="checkbox" id="pl-cancelled"> הצגת אירועים שבוטלו</label>
      </div>
      ${K.canEdit() ? `<button class="fab" data-act="new" aria-label="אירוע חדש">${K.icon("plus", 26)}</button>` : ""}`;
    const q = el.querySelector("#pl-q");
    q.oninput = K.debounce(() => {
      ui.q = q.value;
      renderBody();
    }, 150);
    el.querySelector("#pl-mode").value = ui.mode;
    el.querySelector("#pl-mode").onchange = (e) => {
      ui.mode = e.target.value;
      saveUi();
      renderBody();
    };
    el.querySelector("#pl-org").onchange = (e) => {
      ui.org = e.target.value;
      saveUi();
      renderBody();
    };
    el.querySelector("#pl-cancelled").checked = ui.showCancelled;
    el.querySelector("#pl-cancelled").onchange = (e) => {
      ui.showCancelled = e.target.checked;
      saveUi();
      renderBody();
    };
    el.addEventListener("click", onClick);
    el.addEventListener("change", onChange);
    update();
  }

  function orgOptions() {
    const org = K.org();
    let html = `<option value="">כל היחידה</option>`;
    org.companies.forEach((c) => {
      html += `<option value="c:${K.esc(c.id)}">${K.esc(c.name)}</option>`;
      c.teams.forEach((t) => (html += `<option value="t:${K.esc(t.id)}">— ${K.esc(t.name)}</option>`));
    });
    return html;
  }

  function update() {
    if (!root || !root.isConnected) return;
    const sel = root.querySelector("#pl-org");
    sel.innerHTML = orgOptions();
    sel.value = ui.org;
    if (sel.value !== ui.org) ui.org = "";
    renderBody();
  }

  function renderBody() {
    root.querySelectorAll("#pl-views [data-view]").forEach((b) => b.classList.toggle("on", b.dataset.view === ui.view));
    const list = filtered();
    const all = K.state[COL] || [];
    const upcoming = all.filter((e) => e.status !== "cancelled" && span(e)[1] >= K.today()).length;
    root.querySelector("#pl-sub").textContent = `${all.length} אירועים בתוכנית · ${upcoming} קרובים`;
    const title = root.querySelector("#pl-title");
    const body = root.querySelector("#pl-body");
    root.querySelector(".cal-nav").hidden = ui.view === "list";
    if (ui.view === "month") {
      title.textContent = monthTitle(ui.month);
      body.innerHTML = monthHtml(list);
    } else if (ui.view === "year") {
      title.textContent = ui.month.slice(0, 4);
      body.innerHTML = yearHtml(list);
    } else {
      body.innerHTML = listHtml(list);
    }
  }

  function chip(e, compact) {
    const cls = `ev sc-${e.scope || "unit"} ${e.status === "cancelled" ? "cancelled" : ""} ${e.status === "done" ? "done" : ""}`;
    const time = !compact && e.timeType === "date" && e.startTime ? `<b>${e.startTime}</b> ` : "";
    return `<button class="${cls}" data-open="${K.esc(e.id)}" title="${K.esc(e.title)}">${e.mode === "zoom" ? K.icon("video", 12) : ""}${time}<span>${K.esc(e.title || "ללא שם")}</span></button>`;
  }

  /* ----- חודש ----- */
  function monthHtml(list) {
    const m = ui.month;
    const first = K.parseISO(monthStart(m));
    const start = new Date(first);
    start.setDate(1 - first.getDay());
    const last = K.parseISO(monthEnd(m));
    const end = new Date(last);
    end.setDate(last.getDate() + (6 - last.getDay()));
    const today = K.today();
    const general = list.filter((e) => e.timeType === "month" && e.month === m);
    const dayEvents = (iso) => list.filter((e) => e.timeType !== "month" && span(e)[0] <= iso && span(e)[1] >= iso);
    let cells = "";
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const iso = K.iso(d);
      const evs = dayEvents(iso);
      const out = ym(iso) !== m;
      cells += `<div class="day ${out ? "out" : ""} ${iso === today ? "today" : ""} ${iso === ui.selected ? "sel" : ""} ${d.getDay() === 6 ? "sat" : ""}" data-day="${iso}">
        <div class="day-num">${d.getDate()}</div>
        <div class="day-evs">${evs.slice(0, 3).map((e) => chip(e)).join("")}${evs.length > 3 ? `<span class="more">+${evs.length - 3}</span>` : ""}</div>
        <div class="day-dots">${evs.slice(0, 4).map((e) => `<i class="sc-${e.scope || "unit"}"></i>`).join("")}</div>
      </div>`;
    }
    const sel = ui.selected && ym(ui.selected) === m ? ui.selected : null;
    const selEvents = sel ? dayEvents(sel) : [];
    return `
      ${general.length ? `<div class="month-general"><span class="mg-label">${K.icon("clock", 15)} במהלך החודש</span>${general.map((e) => chip(e)).join("")}</div>` : ""}
      <div class="cal">
        <div class="cal-head">${K.DAYS_FULL.map((d, i) => `<div><span class="dl">${d}</span><span class="ds">${K.DAYS[i]}</span></div>`).join("")}</div>
        <div class="cal-grid">${cells}</div>
      </div>
      <div class="day-panel">
        ${
          sel
            ? `<div class="dp-head"><h3>${K.DAYS_FULL[K.parseISO(sel).getDay()]}, ${K.parseISO(sel).getDate()} ב${MONTHS[K.parseISO(sel).getMonth()]}</h3>
               ${K.canEdit() ? `<button class="btn ghost sm" data-new-on="${sel}">${K.icon("plus", 16)}אירוע ביום הזה</button>` : ""}</div>
               ${selEvents.length ? `<div class="ev-cards">${selEvents.map(card).join("")}</div>` : `<p class="panel-empty">אין אירועים ביום הזה</p>`}`
            : ""
        }
      </div>`;
  }

  /* ----- שנה ----- */
  function yearHtml(list) {
    const y = ui.month.slice(0, 4);
    let html = `<div class="year-grid">`;
    for (let i = 1; i <= 12; i++) {
      const m = `${y}-${K.pad(i)}`;
      const evs = list.filter((e) => span(e)[0] <= monthEnd(m) && span(e)[1] >= monthStart(m));
      html += `<section class="ym ${m === ym(K.today()) ? "now" : ""}">
        <button class="ym-head" data-month="${m}"><b>${MONTHS[i - 1]}</b><span>${evs.length || ""}</span></button>
        <div class="ym-list">${
          evs.length
            ? evs
                .map(
                  (e) => `<button class="ym-ev sc-${e.scope || "unit"} ${e.status === "cancelled" ? "cancelled" : ""}" data-open="${K.esc(e.id)}">
                  <span class="ym-date">${e.timeType === "month" ? "כללי" : K.parseISO(span(e)[0]).getDate() + (span(e)[1] !== span(e)[0] ? K.DASH + K.parseISO(span(e)[1]).getDate() + (ym(span(e)[1]) !== m ? "." + (K.parseISO(span(e)[1]).getMonth() + 1) : "") : "")}</span>
                  <span class="ym-title">${e.mode === "zoom" ? K.icon("video", 12) : ""}${K.esc(e.title || "ללא שם")}</span></button>`
                )
                .join("")
            : `<p class="muted ym-empty">—</p>`
        }</div>
      </section>`;
    }
    return html + `</div>`;
  }

  /* ----- רשימה ----- */
  function card(e) {
    const pr = taskProgress(e);
    return `<article class="ev-card sc-${e.scope || "unit"} ${e.status === "cancelled" ? "cancelled" : ""}" data-open="${K.esc(e.id)}">
      <div class="evc-top">
        <span class="evc-when">${K.esc(whenLabel(e))}</span>
        <span class="tag st-${e.status || "planned"}">${STATUSES[e.status || "planned"]}</span>
      </div>
      <h3>${K.esc(e.title || "ללא שם")}</h3>
      <div class="evc-meta">
        <span class="tag sc">${K.esc(scopeLabel(e))}</span>
        <span class="tag">${e.mode === "zoom" ? K.icon("video", 13) + " זום" : K.icon("pin", 13) + " " + K.esc(e.location || "פיזי")}</span>
        ${e.category ? `<span class="tag">${K.esc(e.category)}</span>` : ""}
        ${e.owner ? `<span class="tag">${K.icon("user", 13)} ${K.esc(e.owner)}</span>` : ""}
        ${pr.total ? `<span class="tag prog ${pr.done === pr.total ? "full" : ""}">${K.icon("check", 13)} ${pr.done}/${pr.total}</span>` : ""}
      </div>
    </article>`;
  }

  function listHtml(list) {
    const today = K.today();
    const showPast = ui.showPast;
    const items = showPast ? list : list.filter((e) => span(e)[1] >= today);
    const past = list.length - list.filter((e) => span(e)[1] >= today).length;
    if (!items.length)
      return `<div class="empty">${K.icon("calendar", 40)}<h3>${(K.state[COL] || []).length ? "אין אירועים להצגה" : "התוכנית עוד ריקה"}</h3>
        <p>${(K.state[COL] || []).length ? "נסי לשנות את הסינון." : "הוסיפי את האירוע הראשון בתוכנית השנתית."}</p>
        ${K.canEdit() && !(K.state[COL] || []).length ? `<div class="row-btns"><button class="btn primary" data-act="new">${K.icon("plus", 18)}אירוע חדש</button></div>` : ""}
        ${past && !showPast ? `<button class="link" data-act="past">הצגת ${past} אירועים שעברו</button>` : ""}</div>`;
    const groups = {};
    items.forEach((e) => (groups[ym(span(e)[0])] = groups[ym(span(e)[0])] || []).push(e));
    return (
      (past && !showPast ? `<button class="link past-link" data-act="past">הצגת ${past} אירועים שעברו</button>` : "") +
      Object.keys(groups)
        .sort()
        .map((m) => `<h2 class="list-month">${monthTitle(m)}</h2><div class="ev-cards">${groups[m].map(card).join("")}</div>`)
        .join("")
    );
  }

  /* ---------------- אירועים ---------------- */
  function onClick(e) {
    const o = e.target.closest("[data-open]");
    if (o) return openDetails(o.dataset.open);
    const a = e.target.closest("[data-act]");
    if (a) {
      if (a.dataset.act === "new") openEditor(null, ui.view === "month" && ui.selected && ym(ui.selected) === ui.month ? { date: ui.selected } : {});
      if (a.dataset.act === "export") exportXlsx();
      if (a.dataset.act === "past") {
        ui.showPast = true;
        renderBody();
      }
      return;
    }
    const n = e.target.closest("[data-new-on]");
    if (n) return openEditor(null, { date: n.dataset.newOn });
    const v = e.target.closest("[data-view]");
    if (v) {
      ui.view = v.dataset.view;
      saveUi();
      return renderBody();
    }
    const nav = e.target.closest("[data-nav]");
    if (nav) {
      const d = +nav.dataset.nav;
      if (d === 0) {
        ui.month = ym(K.today());
        ui.selected = K.today();
      } else ui.month = addMonths(ui.month, ui.view === "year" ? 12 * d : d);
      saveUi();
      return renderBody();
    }
    const mh = e.target.closest("[data-month]");
    if (mh) {
      ui.month = mh.dataset.month;
      ui.view = "month";
      saveUi();
      return renderBody();
    }
    const day = e.target.closest("[data-day]");
    if (day) {
      ui.selected = day.dataset.day;
      if (ym(ui.selected) !== ui.month) ui.month = ym(ui.selected);
      renderBody();
    }
  }
  function onChange() {}

  /* ---------------- תצוגת אירוע ---------------- */
  function checklistHtml(kind, items, ro) {
    return `<ul class="checklist" data-sort-list="${kind}">${items
      .map(
        (t, i) => `<li class="${t.done ? "done" : ""}" data-i="${i}">${ro ? "" : `<span class="drag-h" title="גרירה לשינוי הסדר">${K.icon("grip", 16)}</span>`}<label><input type="checkbox" data-check="${kind}" data-i="${i}" ${t.done ? "checked" : ""} ${ro ? "disabled" : ""}><span>${K.esc(t.text)}</span></label>
        ${t.owner || t.due ? `<small>${[t.owner, t.due ? "עד " + K.fmtDate(t.due) : ""].filter(Boolean).map(K.esc).join(" · ")}</small>` : ""}</li>`
      )
      .join("")}</ul>`;
  }

  function openDetails(id) {
    const e0 = (K.state[COL] || []).find((x) => x.id === id);
    if (!e0) return;
    const ro = !K.canEdit();
    const body = (e) => {
      const pr = taskProgress(e);
      const sec = (title, inner) => (inner ? `<section class="ed-sec"><h3>${title}</h3>${inner}</section>` : "");
      return `
        <div class="ed-top">
          <span class="tag st-${e.status || "planned"}">${STATUSES[e.status || "planned"]}</span>
          <span class="tag sc-pill sc-${e.scope || "unit"}">${K.esc(scopeLabel(e))}</span>
          ${e.category ? `<span class="tag">${K.esc(e.category)}</span>` : ""}
        </div>
        <dl class="ed-facts">
          <dt>${K.icon("calendar", 16)} מתי</dt><dd>${K.esc(whenLabel(e, true))}${e.timeType === "date" && !e.startTime ? " · כל היום" : ""}${e.timeType !== "month" && e.timeNote ? ` · ${K.esc(e.timeNote)}` : ""}</dd>
          ${e.owner ? `<dt>${K.icon("user", 16)} אחראי/ת</dt><dd><b>${K.esc(e.owner)}</b></dd>` : ""}
          <dt>${e.mode === "zoom" ? K.icon("video", 16) + " זום" : K.icon("pin", 16) + " איפה"}</dt>
          <dd>${
            e.mode === "zoom"
              ? e.link
                ? `<a href="${K.esc(/^https?:\/\//.test(e.link) ? e.link : "https://" + e.link)}" target="_blank" rel="noopener" dir="ltr">${K.esc(e.link)}</a>`
                : "קישור יתווסף"
              : K.esc(e.location || "—")
          }</dd>
        </dl>
        ${sec(
          `משימות ${pr.total ? `<span class="count">${pr.done}/${pr.total}</span>` : ""}`,
          (e.tasks || []).length ? checklistHtml("tasks", e.tasks, ro) : ""
        )}
        ${sec(
          `משתתפים <span class="count">${(e.participants || []).length}</span>`,
          (e.participants || []).length ? `<ul class="people">${e.participants.map((p) => `<li><b>${K.esc(p.name)}</b>${p.role ? `<small>${K.esc(p.role)}</small>` : ""}</li>`).join("")}</ul>` : ""
        )}
        ${sec("הערות", e.notes ? `<p class="pre">${K.esc(e.notes)}</p>` : "")}
        ${(() => {
          const ds = (K.state.docs || []).filter((d) => d.eventId === e.id).sort((a, b) => (b.date || "").localeCompare(a.date || ""));
          const inner = ds.length
            ? `<div class="ev-docs">${ds
                .map((d) => {
                  const th = (d.files || []).find((f) => f.thumb);
                  return `<button class="ev-doc" data-doc="${K.esc(d.id)}">${th ? `<img src="${th.thumb}" alt="">` : `<span class="ev-doc-ic">${K.icon("file", 18)}</span>`}<span><b>${K.esc(d.title || "תיעוד")}</b><small>${d.date ? K.fmtDate(d.date) : ""} · ${(d.files || []).length} קבצים</small></span></button>`;
                })
                .join("")}</div>`
            : "";
          return K.canEdit() || ds.length
            ? `<section class="ed-sec"><h3>תיעודים <span class="count">${ds.length}</span>${K.canEdit() ? `<button class="btn ghost sm" data-add-doc style="margin-inline-start:auto">${K.icon("upload", 15)}הוספת תיעוד</button>` : ""}</h3>${inner}</section>`
            : "";
        })()}
        ${e.updatedAt ? `<p class="meta-line">עודכן ${new Date(e.updatedAt).toLocaleString("he-IL", { dateStyle: "short", timeStyle: "short" })}${e.updatedBy ? " · " + K.esc(e.updatedBy) : ""}</p>` : ""}`;
    };
    K.modal({
      title: e0.title || "אירוע",
      wide: true,
      body: `<div id="ed-body">${body(e0)}</div>`,
      footer: ro
        ? `<span class="grow"></span><button class="btn ghost" data-close-btn>סגירה</button>`
        : `<button class="btn danger-ghost" data-del>${K.icon("trash", 18)}מחיקה</button><button class="btn ghost" data-dup>${K.icon("copy", 18)}שכפול</button><span class="grow"></span><button class="btn primary" data-edit>${K.icon("edit", 18)}עריכה</button>`,
      onMount: (el, api) => {
        const box = el.querySelector("#ed-body");
        const c = el.querySelector("[data-close-btn]");
        if (c) c.onclick = () => api.close();
        box.addEventListener("click", (ev) => {
          const dc = ev.target.closest("[data-doc]");
          if (dc) {
            api.close(true);
            return K.openDoc(dc.dataset.doc);
          }
          if (ev.target.closest("[data-add-doc]")) {
            api.close(true);
            K.newDoc({ eventId: id });
          }
        });
        if (ro) return;
        // עותק מקומי, כדי שסימונים ושינויי סדר רצופים יישארו עקביים
        const cur = JSON.parse(JSON.stringify(e0));
        const bindSort = () =>
          box.querySelectorAll("[data-sort-list]").forEach((ul) =>
            K.sortable(ul, {
              item: "li",
              onEnd: () => {
                const kind = ul.dataset.sortList;
                cur[kind] = [...ul.children].map((li) => cur[kind][+li.dataset.i]);
                K.store.updateIn(COL, id, { [kind]: cur[kind] });
                box.innerHTML = body(cur);
                bindSort();
              },
            })
          );
        bindSort();
        box.addEventListener("change", (ev) => {
          const cb = ev.target.closest("[data-check]");
          if (!cb) return;
          const kind = cb.dataset.check;
          cur[kind] = (cur[kind] || []).map((t) => ({ ...t }));
          cur[kind][+cb.dataset.i].done = cb.checked;
          cb.closest("li").classList.toggle("done", cb.checked);
          K.store.updateIn(COL, id, { [kind]: cur[kind] });
          const cnt = box.querySelector(".ed-sec .count");
          const pr = taskProgress(cur);
          if (cnt && pr.total) cnt.textContent = `${pr.done}/${pr.total}`;
        });
        el.querySelector("[data-edit]").onclick = () => {
          api.close(true);
          openEditor((K.state[COL] || []).find((x) => x.id === id));
        };
        el.querySelector("[data-dup]").onclick = () => {
          const e = (K.state[COL] || []).find((x) => x.id === id);
          const copy = JSON.parse(JSON.stringify(e));
          delete copy.id;
          delete copy.createdAt;
          delete copy.updatedAt;
          delete copy.updatedBy;
          copy.title = (copy.title || "") + " (עותק)";
          copy.tasks = [...(copy.tasks || []), ...(copy.preparations || [])].map((t) => ({ ...t, done: false }));
          copy.preparations = [];
          api.close(true);
          openEditor(null, copy);
        };
        el.querySelector("[data-del]").onclick = async () => {
          if (await K.confirm(`למחוק את "${e0.title}" מהתוכנית? אי אפשר לבטל את המחיקה.`, { okText: "מחיקה", danger: true, title: "מחיקת אירוע" })) {
            K.store.removeFrom(COL, id);
            api.close(true);
            K.toast("האירוע נמחק");
          }
        };
      },
    });
  }
  K.openEvent = openDetails;

  /* ---------------- עריכה ---------------- */
  const LISTS = {
    participants: { title: "משתתפים", add: "הוספת משתתף", fields: [["name", "שם", 2], ["role", "תפקיד / שיוך", 2]] },
    tasks: { title: "משימות", add: "הוספת משימה", check: true, fields: [["text", "משימה", 3], ["owner", "אחראי/ת", 2], ["due", "עד תאריך", 2, "date"]] },
  };

  function rowHtml(kind, item = {}) {
    const def = LISTS[kind];
    return `<div class="lrow" data-row>
      <span class="drag-h" title="גרירה לשינוי הסדר">${K.icon("grip", 16)}</span>
      ${def.check ? `<input type="checkbox" class="lrow-check" data-f="done" ${item.done ? "checked" : ""} aria-label="בוצע">` : ""}
      ${def.fields
        .map(
          ([f, ph, w, type]) =>
            `<input ${type === "date" ? 'type="date"' : 'type="text"'} data-f="${f}" placeholder="${ph}" value="${K.esc(item[f] || "")}" style="flex:${w}" ${f === "role" || f === "owner" ? 'list="dl-roles"' : ""} autocomplete="off">`
        )
        .join("")}
      <button type="button" class="icon-btn sm" data-rmrow aria-label="הסרה">${K.icon("x", 16)}</button>
    </div>`;
  }

  function listEditor(kind, items) {
    const def = LISTS[kind];
    return `<section class="le" data-list="${kind}">
      <div class="le-head"><h3>${def.title}</h3>${
        kind === "participants" ? `<button type="button" class="chip" data-addmany>${K.icon("users", 14)} הוספת רשימה</button>` : ""
      }</div>
      <div class="le-rows" data-sortable>${(items || []).map((it) => rowHtml(kind, it)).join("")}</div>
      <button type="button" class="chip add-row" data-addrow="${kind}">${K.icon("plus", 14)} ${def.add}</button>
    </section>`;
  }

  function suggestions(fn) {
    const set = new Set();
    (K.state[COL] || []).forEach((e) => fn(e).forEach((v) => v && set.add(v)));
    return [...set].sort((a, b) => a.localeCompare(b, "he"));
  }

  function openEditor(e, preset = {}) {
    const isNew = !e;
    const org = K.org();
    e = e ? JSON.parse(JSON.stringify(e)) : { timeType: "date", mode: "physical", scope: "unit", status: "planned", date: K.today(), ...preset };
    if (preset.date && !preset.timeType) e.timeType = "date";
    if ((e.preparations || []).length) e.tasks = [...(e.tasks || []), ...e.preparations];
    const ids = e.targetIds || [];
    const orgHint = !org.companies.length
      ? `<p class="hint-box">${K.icon("alert", 16)} כדי לשייך אירוע לפלגות או לצוותים, צריך קודם להגדיר את מבנה היחידה ב<a href="#/settings" data-close-link>הגדרות</a>.</p>`
      : "";
    const companiesPick = org.companies.map((c) => `<label class="pick"><input type="checkbox" name="tc" value="${K.esc(c.id)}" ${e.scope === "companies" && ids.includes(c.id) ? "checked" : ""}><span>${K.esc(c.name)}</span></label>`).join("");
    const teamsPick = org.companies
      .filter((c) => c.teams.length)
      .map(
        (c) => `<div class="pick-group"><small>${K.esc(c.name)}</small>${c.teams
          .map((t) => `<label class="pick"><input type="checkbox" name="tt" value="${K.esc(t.id)}" ${e.scope === "teams" && ids.includes(t.id) ? "checked" : ""}><span>${K.esc(t.name)}</span></label>`)
          .join("")}</div>`
      )
      .join("");
    const seg = (name, options, value) =>
      `<div class="seg seg-tight seg-input">${Object.entries(options)
        .map(([v, t]) => `<label><input type="radio" name="${name}" value="${v}" ${value === v ? "checked" : ""}><span>${t}</span></label>`)
        .join("")}</div>`;
    const roles = suggestions((x) => [...(x.participants || []).map((p) => p.role), x.owner, ...(x.tasks || []).map((t) => t.owner)]);
    const cats = suggestions((x) => [x.category]);
    let dirty = false;

    K.modal({
      title: isNew ? "אירוע חדש" : "עריכת אירוע",
      wide: true,
      body: `<form id="ev-form" class="ev-form" novalidate>
        <div class="form-grid">
          <div class="field full"><label for="ev-title">שם האירוע *</label><input id="ev-title" name="title" type="text" value="${K.esc(e.title || "")}" placeholder="לדוגמה: אימון פלגתי, כנס מפקדים, ערב גיבוש" autocomplete="off"></div>
          <div class="field"><label for="ev-cat">סוג פעילות</label><input id="ev-cat" name="category" type="text" list="dl-cats" value="${K.esc(e.category || "")}" placeholder="אימון / כנס / טקס…" autocomplete="off"><datalist id="dl-cats">${cats.map((c) => `<option value="${K.esc(c)}">`).join("")}</datalist></div>
          <div class="field"><label for="ev-owner">אחראי/ת אירוע</label><input id="ev-owner" name="owner" type="text" list="dl-roles" value="${K.esc(e.owner || "")}" placeholder="שם או תפקיד" autocomplete="off"></div>
          <div class="field"><label>סטטוס</label><select name="status">${Object.entries(STATUSES).map(([v, t]) => `<option value="${v}" ${e.status === v ? "selected" : ""}>${t}</option>`).join("")}</select></div>
        </div>

        <section class="fs"><h3>${K.icon("calendar", 17)} מועד</h3>
          ${seg("timeType", TIME_TYPES, e.timeType || "date")}
          <div class="form-grid tt-fields">
            <div class="field" data-tt="date range"><label data-tt-label>תאריך</label><input type="date" name="date" value="${K.esc(e.date || "")}"></div>
            <div class="field" data-tt="range"><label>עד תאריך</label><input type="date" name="endDate" value="${K.esc(e.endDate || "")}"></div>
            <div class="field" data-tt="month"><label>חודש</label><input type="month" name="month" value="${K.esc(e.month || ym(e.date || K.today()))}"></div>
            <div class="field" data-tt="date range"><label>משעה</label><input type="time" name="startTime" value="${K.esc(e.startTime || "")}"></div>
            <div class="field" data-tt="date range"><label>עד שעה</label><input type="time" name="endTime" value="${K.esc(e.endTime || "")}"></div>
            <div class="field full"><label>הערת זמן</label><input type="text" name="timeNote" value="${K.esc(e.timeNote || "")}" placeholder="לדוגמה: אמצע החודש, אחרי החגים, בוקר" autocomplete="off"></div>
          </div>
        </section>

        <section class="fs"><h3>${K.icon("pin", 17)} אופן</h3>
          ${seg("mode", MODES, e.mode || "physical")}
          <div class="form-grid">
            <div class="field full" data-mode="physical"><label>מיקום</label><input type="text" name="location" value="${K.esc(e.location || "")}" placeholder="בסיס / כתובת" autocomplete="off"></div>
            <div class="field full" data-mode="zoom"><label>קישור לזום</label><input type="url" name="link" dir="ltr" value="${K.esc(e.link || "")}" placeholder="https://zoom.us/j/…" autocomplete="off"></div>
          </div>
        </section>

        <section class="fs"><h3>${K.icon("users", 17)} שיוך</h3>
          ${seg("scope", SCOPES, e.scope || "unit")}
          ${orgHint}
          <div data-scope="companies" class="picks">${companiesPick || '<p class="muted">לא הוגדרו פלגות</p>'}</div>
          <div data-scope="teams" class="picks">${teamsPick || '<p class="muted">לא הוגדרו צוותים</p>'}</div>
          <p class="muted small" data-scope="companies teams">אפשר לבחור כמה ביחד.</p>
        </section>

        <div class="le-grid">
          ${listEditor("tasks", e.tasks)}
          ${listEditor("participants", e.participants)}
        </div>
        <datalist id="dl-roles">${roles.map((r) => `<option value="${K.esc(r)}">`).join("")}</datalist>

        <div class="field full"><label>הערות</label><textarea name="notes" rows="3">${K.esc(e.notes || "")}</textarea></div>
      </form>`,
      footer: `<span class="grow"></span><button class="btn ghost" data-cancel>ביטול</button><button class="btn primary" data-save>${K.icon("check", 18)}שמירה</button>`,
      beforeClose: async () => !dirty || (await K.confirm("יש שינויים שלא נשמרו. לסגור בלי לשמור?", { okText: "סגירה בלי שמירה", danger: true })),
      onMount: (el, api) => {
        const form = el.querySelector("#ev-form");
        const val = (n) => (form.querySelector(`[name="${n}"]:checked`) || {}).value;
        const sync = () => {
          const tt = val("timeType");
          form.querySelectorAll("[data-tt]").forEach((f) => (f.hidden = !f.dataset.tt.split(" ").includes(tt)));
          form.querySelector("[data-tt-label]").textContent = tt === "range" ? "מתאריך" : "תאריך";
          const mode = val("mode");
          form.querySelectorAll("[data-mode]").forEach((f) => (f.hidden = f.dataset.mode !== mode));
          const sc = val("scope");
          form.querySelectorAll("[data-scope]").forEach((f) => (f.hidden = !f.dataset.scope.split(" ").includes(sc)));
        };
        sync();
        form.querySelectorAll("[data-sortable]").forEach((c) => K.sortable(c, { item: ".lrow", onEnd: () => (dirty = true) }));
        form.addEventListener("input", () => (dirty = true));
        form.addEventListener("change", () => {
          dirty = true;
          sync();
        });
        form.addEventListener("click", (ev) => {
          const add = ev.target.closest("[data-addrow]");
          if (add) {
            const rows = form.querySelector(`[data-list="${add.dataset.addrow}"] .le-rows`);
            rows.insertAdjacentHTML("beforeend", rowHtml(add.dataset.addrow));
            rows.lastElementChild.querySelector('input[type="text"]').focus();
            dirty = true;
          }
          const rm = ev.target.closest("[data-rmrow]");
          if (rm) {
            rm.closest("[data-row]").remove();
            dirty = true;
          }
          if (ev.target.closest("[data-addmany]")) addMany(form);
          if (ev.target.closest("[data-close-link]")) api.close(true);
        });
        // Enter בשורה ברשימה מוסיף שורה חדשה
        form.addEventListener("keydown", (ev) => {
          if (ev.key !== "Enter" || ev.target.tagName === "TEXTAREA") return;
          const row = ev.target.closest("[data-row]");
          ev.preventDefault();
          if (row) row.closest(".le").querySelector("[data-addrow]").click();
        });
        const collect = (kind) =>
          [...form.querySelectorAll(`[data-list="${kind}"] [data-row]`)]
            .map((r) => {
              const o = {};
              r.querySelectorAll("[data-f]").forEach((i) => (o[i.dataset.f] = i.type === "checkbox" ? i.checked : i.value.trim()));
              return o;
            })
            .filter((o) => LISTS[kind].fields.some(([f]) => o[f]));
        el.querySelector("[data-cancel]").onclick = () => api.close();
        el.querySelector("[data-save]").onclick = () => {
          const g = (n) => (form.elements[n].value || "").trim();
          const data = {
            title: g("title"),
            category: g("category"),
            owner: g("owner"),
            status: g("status"),
            timeType: val("timeType"),
            mode: val("mode"),
            scope: val("scope"),
            location: g("location"),
            link: g("link"),
            timeNote: g("timeNote"),
            notes: g("notes"),
            date: "",
            endDate: "",
            month: "",
            startTime: "",
            endTime: "",
          };
          if (!data.title) {
            form.querySelector("#ev-title").focus();
            return K.toast("צריך לתת לאירוע שם", "error");
          }
          if (data.timeType === "month") {
            data.month = g("month");
            if (!data.month) return K.toast("צריך לבחור חודש", "error");
          } else {
            data.date = g("date");
            if (!data.date) return K.toast("צריך לבחור תאריך", "error");
            data.startTime = g("startTime");
            data.endTime = g("endTime");
            if (data.timeType === "range") {
              data.endDate = g("endDate") || data.date;
              if (data.endDate < data.date) return K.toast("תאריך הסיום לפני תאריך ההתחלה", "error");
            }
          }
          data.targetIds =
            data.scope === "companies"
              ? [...form.querySelectorAll('[name="tc"]:checked')].map((i) => i.value)
              : data.scope === "teams"
              ? [...form.querySelectorAll('[name="tt"]:checked')].map((i) => i.value)
              : [];
          Object.keys(LISTS).forEach((k) => (data[k] = collect(k)));
          data.preparations = [];
          const s = span(data)[0];
          if (s && s !== "9999-12-31") {
            ui.month = ym(s);
            if (data.timeType !== "month") ui.selected = s;
            saveUi();
          }
          if (isNew) K.store.addTo(COL, data);
          else K.store.updateIn(COL, e.id, data);
          dirty = false;
          api.close(true);
          if (root && root.isConnected) renderBody();
          K.toast(isNew ? "האירוע נוסף לתוכנית" : "השינויים נשמרו", "ok");
        };
        if (isNew) setTimeout(() => form.querySelector("#ev-title").focus(), 80);
      },
    });
  }

  /** הדבקת רשימת שמות (שורה לכל משתתף, אפשר "שם - תפקיד") */
  function addMany(form) {
    K.modal({
      title: "הוספת רשימת משתתפים",
      body: `<p class="panel-note">הדביקי או הקלידי שם בכל שורה. אפשר להוסיף תפקיד אחרי מקף, למשל: <b>דנה כהן - מ"פ</b></p><textarea id="many" rows="8" dir="rtl"></textarea>`,
      footer: `<span class="grow"></span><button class="btn ghost" data-x>ביטול</button><button class="btn primary" data-ok>הוספה</button>`,
      onMount: (el, api) => {
        el.querySelector("[data-x]").onclick = () => api.close();
        el.querySelector("[data-ok]").onclick = () => {
          const rows = form.querySelector('[data-list="participants"] .le-rows');
          el.querySelector("#many")
            .value.split(/\n/)
            .map((l) => l.trim())
            .filter(Boolean)
            .forEach((l) => {
              const [name, ...rest] = l.split(/\s+[-–]\s+|\t|,/);
              rows.insertAdjacentHTML("beforeend", rowHtml("participants", { name: name.trim(), role: rest.join(" ").trim() }));
            });
          api.close(true);
        };
        setTimeout(() => el.querySelector("#many").focus(), 60);
      },
    });
  }

  K.setPlanView = (v) => {
    ui.view = v;
    if (v === "month") {
      ui.month = ym(K.today());
      ui.selected = K.today();
    }
    saveUi();
  };
  K.openNewEvent = (preset) => openEditor(null, preset || {});

  /* ---------------- ייצוא לאקסל ---------------- */
  function exportXlsx() {
    const S = K.xlsx.S;
    const org = K.org();
    const list = (K.state[COL] || []).slice().sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
    const cols = [
      ["מתי", 24],
      ["תאריך התחלה", 13],
      ["שם האירוע", 30],
      ["אחראי/ת אירוע", 18],
      ["סוג", 14],
      ["שיוך", 22],
      ["אופן", 8],
      ["מיקום / קישור", 26],
      ["סטטוס", 10],
      ["משימות", 40],

      ["משתתפים", 34],
      ["הערות", 34],
    ];
    const lines = (arr, fn) => (arr || []).map(fn).join("\n");
    const check = (t) => `${t.done ? "☑" : "☐"} ${t.text}${t.owner ? " (" + t.owner + ")" : ""}${t.due ? " עד " + K.fmtDate(t.due) : ""}`;
    const rows = [[{ v: "תוכנית שנתית" + (org.unitName ? " – " + org.unitName : ""), s: S.title }], null, cols.map(([h]) => ({ v: h, s: S.head }))];
    list.forEach((e) =>
      rows.push([
        { v: whenLabel(e, true), s: S.text },
        { v: span(e)[0] === "9999-12-31" ? "" : span(e)[0], t: "d", s: S.date },
        { v: e.title || "", s: S.text },
        { v: e.owner || "", s: S.text },
        { v: e.category || "", s: S.text },
        { v: scopeLabel(e, org), s: S.text },
        { v: MODES[e.mode] || "", s: S.text },
        { v: e.mode === "zoom" ? e.link || "" : e.location || "", s: S.text },
        { v: STATUSES[e.status || "planned"], s: S.text },
        { v: lines(e.tasks, check), s: S.text },
        { v: lines(e.participants, (p) => p.name + (p.role ? " – " + p.role : "")), s: S.text },
        { v: e.notes || "", s: S.text },
      ])
    );
    const last = Math.max(rows.length, 4);
    if (rows.length === 3) rows.push(cols.map(() => ({ v: "", s: S.text })));
    const blob = K.xlsx.build({
      sheets: [
        {
          name: "תוכנית שנתית",
          rtl: true,
          cols: cols.map((c) => c[1]),
          rows,
          heights: { 0: 26 },
          freezeRows: 3,
          table: { name: "tblPlan", ref: `A3:${K.xlsx.colL(cols.length - 1)}${last}`, columns: cols.map((c) => c[0]) },
        },
      ],
    });
    K.download(blob, `תוכנית שנתית ${K.today()}.xlsx`);
    K.toast("קובץ האקסל ירד", "ok");
  }

  K.registerPage({
    id: "plan",
    title: "תוכנית שנתית",
    icon: "calendar",
    order: 20,
    collections: [COL],
    module: "לוח אירועים ומשימות",
    render,
    update,
  });
})(window.K);
