/* עמוד: ראשי – מה דורש טיפול היום, ומה מתוכנן בשבוע הקרוב */
(function (K) {
  "use strict";
  const CLOSED = "נסגרה";
  const TODO = "צריכה לטפל";
  let root;

  function render(el) {
    root = el;
    el.addEventListener("click", onClick);
    el.addEventListener("change", onChange);
    update();
  }

  function onClick(e) {
    const t = e.target;
    if (t.closest("input, label.hk-check")) return;
    const a = t.closest("[data-act]");
    if (a) {
      if (a.dataset.act === "new-pniya") K.openPniya(null);
      if (a.dataset.act === "new-event") K.openNewEvent();
      return;
    }
    const p = t.closest("[data-open]");
    if (p) return K.openPniya(p.dataset.open);
    const ev = t.closest("[data-event]");
    if (ev) return K.openEvent(ev.dataset.event);
    const go = t.closest("[data-go]");
    if (go) {
      const [page, view] = go.dataset.go.split(":");
      if (page === "pniyot" && view) K.setPniyotView(view);
      if (page === "plan" && view) K.setPlanView(view);
      location.hash = "#/" + page;
    }
  }

  /** סימון משימה של אירוע כבוצעה, ישירות מהמסך הראשי */
  function onChange(e) {
    const my = e.target.closest("[data-mytask]");
    if (my) {
      my.closest(".hk-row").classList.toggle("done", my.checked);
      const t = K.myTasks().find((x) => x.id === my.dataset.mytask);
      if (t) setTimeout(() => K.store.updateIn(K.myTasksCol(), t.id, { done: my.checked, doneAt: my.checked ? Date.now() : 0 }), 350);
      if (my.checked) K.toast("המשימה סומנה כבוצעה", "ok");
      return;
    }
    const cb = e.target.closest("[data-task]");
    if (!cb || !K.canEdit()) return;
    const [id, i] = cb.dataset.task.split(":");
    const ev = (K.state.events || []).find((x) => x.id === id);
    if (!ev) return;
    const tasks = (ev.tasks || []).map((t) => ({ ...t }));
    tasks[+i].done = cb.checked;
    cb.closest(".hk-row").classList.toggle("done", cb.checked);
    K.store.updateIn("events", id, { tasks });
    if (cb.checked) K.toast("המשימה סומנה כבוצעה", "ok");
  }

  /* ---------- איסוף הנתונים ---------- */
  function collect() {
    const today = K.today();
    const week = K.addDays(today, 6);
    const pniyot = K.state.pniyot || [];
    const events = (K.state.events || []).filter((e) => e.status !== "cancelled");

    const follow = pniyot.filter((p) => p.followUp && p.followUp <= today).sort((a, b) => a.followUp.localeCompare(b.followUp));
    const followIds = new Set(follow.map((p) => p.id));
    const todo = pniyot.filter((p) => p.status === TODO && !followIds.has(p.id)).sort((a, b) => (a.date || "").localeCompare(b.date || ""));

    // משימות פתוחות שדורשות תשומת לב: שתאריך היעד שלהן הגיע, או של אירוע שמתחיל ב-3 הימים הקרובים
    const soon = K.addDays(today, 3);
    const tasks = [];
    events.forEach((e) => {
      const [start, end] = K.eventSpan(e);
      (e.tasks || []).forEach((t, i) => {
        if (!t.text || t.done) return;
        const urgent = (t.due && t.due <= today) || (!t.due && e.timeType !== "month" && start <= soon && end >= today);
        if (urgent) tasks.push({ e, t, i, key: t.due || start });
      });
    });
    tasks.sort((a, b) => a.key.localeCompare(b.key));
    const mine = (K.myTasks ? K.myTasks() : []).filter((t) => !t.done);
    const myDue = mine.filter((t) => t.due && t.due <= today).sort((a, b) => a.due.localeCompare(b.due));
    const openTasks = events.reduce((n, e) => n + (e.tasks || []).filter((t) => t.text && !t.done).length, 0);

    // סדר יום ל-7 הימים הקרובים
    const days = [];
    for (let d = today; d <= week; d = K.addDays(d, 1)) {
      const items = [];
      events
        // אירוע רב-יומי מוצג פעם אחת: ביום שבו הוא מתחיל (או היום, אם כבר התחיל)
        .filter((e) => e.timeType !== "month" && (K.eventSpan(e)[0] === d || (d === today && K.eventSpan(e)[0] < today && K.eventSpan(e)[1] >= today)))
        .sort((a, b) => (a.startTime || "99").localeCompare(b.startTime || "99"))
        .forEach((e) => items.push({ kind: "event", e, multi: K.eventSpan(e)[0] !== K.eventSpan(e)[1] }));
      if (d > today) {
        pniyot.filter((p) => p.followUp === d && p.status !== CLOSED).forEach((p) => items.push({ kind: "follow", p }));
        events.forEach((e) => (e.tasks || []).forEach((t, i) => t.text && !t.done && t.due === d && items.push({ kind: "task", e, t, i })));
        mine.filter((t) => t.due === d).forEach((t) => items.push({ kind: "mine", t }));
      }
      if (items.length) days.push({ d, items });
    }
    const month = K.today().slice(0, 7);
    const monthly = events.filter((e) => e.timeType === "month" && e.month === month);
    const weekEvents = events.filter((e) => e.timeType !== "month" && K.eventSpan(e)[0] <= week && K.eventSpan(e)[1] >= today).length;

    return { today, follow, todo, tasks, openTasks, mine, myDue, days, monthly, weekEvents, c: K.pniyotCounts(pniyot, today) };
  }

  /* ---------- רינדור ---------- */
  const dayTitle = (iso) => {
    const n = K.daysDiff(iso);
    const d = K.parseISO(iso);
    const date = `${d.getDate()}.${d.getMonth() + 1}`;
    if (n === 0) return `<b>היום</b><small>${K.DAYS_FULL[d.getDay()]} ${date}</small>`;
    if (n === 1) return `<b>מחר</b><small>${K.DAYS_FULL[d.getDay()]} ${date}</small>`;
    return `<b>${K.DAYS_FULL[d.getDay()]}</b><small>${date}</small>`;
  };

  function pniyaRow(p, today) {
    const s = K.pniyaState(p, today);
    const when = p.followUp ? (p.followUp < today ? `באיחור · ${K.relDay(p.followUp)}` : "מעקב היום") : "";
    return `<button class="hk-row st-${s}" data-open="${K.esc(p.id)}">
      <span class="hk-bar"></span>
      <span class="hk-main"><b>${K.esc(p.name || "ללא שם")}</b><small>${K.esc(p.problem || p.notes || "")}</small></span>
      <span class="hk-side">${when ? `<em>${when}</em>` : ""}<small>${K.esc(p.status || "")}</small></span>
    </button>`;
  }

  function taskRow({ e, t, i }, today) {
    const late = t.due && t.due < today;
    return `<div class="hk-row hk-task sc-${e.scope || "unit"}">
      <label class="hk-check"><input type="checkbox" data-task="${K.esc(e.id)}:${i}" ${K.canEdit() ? "" : "disabled"} aria-label="בוצע"></label>
      <span class="hk-main" data-event="${K.esc(e.id)}"><b>${K.esc(t.text)}</b><small>${K.icon("calendar", 12)} ${K.esc(e.title)}${t.owner ? " · " + K.esc(t.owner) : ""}</small></span>
      <span class="hk-side">${t.due ? `<em class="${late ? "late" : ""}">${late ? "באיחור · " + K.relDay(t.due) : t.due === today ? "להיום" : "עד " + K.fmtDate(t.due)}</em>` : `<small>האירוע ${K.relDay(K.eventSpan(e)[0])}</small>`}</span>
    </div>`;
  }

  function myRow(t, today) {
    const late = t.due < today;
    return `<div class="hk-row hk-task hk-mine">
      <label class="hk-check"><input type="checkbox" data-mytask="${K.esc(t.id)}" aria-label="בוצע"></label>
      <span class="hk-main" data-go="tasks"><b>${K.esc(t.text)}</b>${t.notes ? `<small>${K.esc(t.notes)}</small>` : ""}</span>
      <span class="hk-side"><em class="${late ? "late" : ""}">${late ? "באיחור · " + K.relDay(t.due) : "להיום"}</em></span>
    </div>`;
  }

  function group(title, count, inner) {
    return count ? `<div class="hk-group"><h3>${title}<span>${count}</span></h3>${inner}</div>` : "";
  }

  function agendaItem(it) {
    if (it.kind === "event") {
      const e = it.e;
      const [s0, s1] = K.eventSpan(e);
      const dm = (iso) => `${K.parseISO(iso).getDate()}.${K.parseISO(iso).getMonth() + 1}`;
      const time = it.multi ? `${dm(s0)}${K.DASH}${dm(s1)}` : e.startTime ? `${e.startTime}${e.endTime ? K.DASH + e.endTime : ""}` : "כל היום";
      return `<button class="ag-item ag-ev sc-${e.scope || "unit"}" data-event="${K.esc(e.id)}">
        <span class="ag-time">${time}</span>
        <span class="ag-main"><b>${e.mode === "zoom" ? K.icon("video", 13) : ""}${K.esc(e.title)}</b><small>${K.esc(K.eventScopeLabel(e))}${e.mode !== "zoom" && e.location ? " · " + K.esc(e.location) : ""}</small></span>
      </button>`;
    }
    if (it.kind === "follow") {
      const p = it.p;
      return `<button class="ag-item ag-follow" data-open="${K.esc(p.id)}">
        <span class="ag-time">${K.icon("inbox", 14)} מעקב</span>
        <span class="ag-main"><b>${K.esc(p.name || "ללא שם")}</b><small>${K.esc(p.problem || "")}</small></span>
      </button>`;
    }
    if (it.kind === "mine")
      return `<button class="ag-item ag-task" data-go="tasks">
        <span class="ag-time">${K.icon("list", 14)} שלי</span>
        <span class="ag-main"><b>${K.esc(it.t.text)}</b>${it.t.notes ? `<small>${K.esc(it.t.notes)}</small>` : ""}</span>
      </button>`;
    return `<button class="ag-item ag-task" data-event="${K.esc(it.e.id)}">
      <span class="ag-time">${K.icon("check", 14)} משימה</span>
      <span class="ag-main"><b>${K.esc(it.t.text)}</b><small>${K.esc(it.e.title)}</small></span>
    </button>`;
  }

  function update() {
    if (!root || !root.isConnected) return;
    const D = collect();
    const { today, c } = D;
    const edit = K.canEdit();
    const allClear = !D.follow.length && !D.todo.length && !D.tasks.length && !D.myDue.length;

    root.innerHTML = `
      <div class="page-head home-head">
        <div>
          <h1>שלום 👋</h1>
          <p class="sub">${K.longDate()}</p>
        </div>
        ${
          edit
            ? `<div class="head-actions">
                <button class="btn ghost" data-act="new-event">${K.icon("calendar", 18)}<span>אירוע חדש</span></button>
                <button class="btn primary" data-act="new-pniya">${K.icon("plus", 18)}<span>פנייה חדשה</span></button>
              </div>`
            : ""
        }
      </div>

      <div class="kpis">
        <button class="kpi ${c.overdue ? "alert" : ""}" data-go="pniyot:followups"><b>${c.overdue}</b><span>מעקבים באיחור</span></button>
        <button class="kpi" data-go="pniyot:followups"><b>${c.today}</b><span>מעקבים היום</span></button>
        <button class="kpi" data-go="pniyot:todo"><b>${c.todo}</b><span>צריכה לטפל</span></button>
        <button class="kpi" data-go="pniyot:open"><b>${c.open}</b><span>פניות פתוחות</span></button>
        <button class="kpi" data-go="plan:list"><b>${D.weekEvents}</b><span>אירועים השבוע</span></button>
        <button class="kpi" data-go="tasks"><b>${D.mine.length}</b><span>המשימות שלי</span></button>
      </div>

      <div class="home-cols">
        <section class="panel hk">
          <div class="panel-head"><h2>${K.icon("alert", 18)} לטיפול עכשיו</h2></div>
          ${
            allClear
              ? `<div class="all-clear">${K.icon("check", 28)}<b>הכל מטופל</b><span>אין מעקבים, פניות או משימות שממתינים לך היום</span></div>`
              : group("מעקבים", D.follow.length, D.follow.map((p) => pniyaRow(p, today)).join("")) +
                group("פניות שצריך לטפל בהן", D.todo.length, D.todo.map((p) => pniyaRow(p, today)).join("")) +
                group("המשימות שלי", D.myDue.length, D.myDue.map((t) => myRow(t, today)).join("")) +
                group("משימות לאירועים קרובים", D.tasks.length, D.tasks.map((x) => taskRow(x, today)).join(""))
          }
        </section>

        <section class="panel agenda">
          <div class="panel-head"><h2>${K.icon("calendar", 18)} השבוע הקרוב</h2><button class="link" data-go="plan:month">ללוח המלא</button></div>
          ${
            D.monthly.length
              ? `<div class="ag-month"><small>במהלך החודש</small>${D.monthly
                  .map((e) => `<button class="ag-chip sc-${e.scope || "unit"}" data-event="${K.esc(e.id)}">${K.esc(e.title)}</button>`)
                  .join("")}</div>`
              : ""
          }
          ${
            D.days.length
              ? D.days.map((day) => `<div class="ag-day ${day.d === today ? "is-today" : ""}"><div class="ag-date">${dayTitle(day.d)}</div><div class="ag-items">${day.items.map(agendaItem).join("")}</div></div>`).join("")
              : `<p class="panel-empty">אין אירועים, מעקבים או משימות בשבוע הקרוב</p>`
          }
        </section>
      </div>`;
  }

  K.registerPage({ id: "home", title: "ראשי", icon: "home", order: 0, render, update });
})(window.K);
