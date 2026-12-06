/* עמוד: ראשי */
(function (K) {
  "use strict";
  let root;

  function render(el) {
    root = el;
    el.addEventListener("click", (e) => {
      const it = e.target.closest("[data-open]");
      if (it) K.openPniya(it.dataset.open);
      const ev = e.target.closest("[data-event]");
      if (ev) K.openEvent(ev.dataset.event);
      const go = e.target.closest("[data-go]");
      if (go) location.hash = "#/" + go.dataset.go;
    });
    update();
  }

  function item(p, today) {
    const s = K.pniyaState(p, today);
    return `<button class="mini st-${s}" data-open="${K.esc(p.id)}">
      <span class="mini-main"><b>${K.esc(p.name || "ללא שם")}</b><small>${K.esc(p.problem || p.notes || "")}</small></span>
      <span class="mini-side">${p.followUp ? `<span>${K.relDay(p.followUp)}</span>` : ""}<small>${K.esc(p.status || "")}</small></span>
    </button>`;
  }

  function update() {
    if (!root || !root.isConnected) return;
    const today = K.today();
    const list = K.state.pniyot;
    const c = K.pniyotCounts(list, today);
    const follow = list.filter((p) => p.followUp && p.followUp <= today).sort((a, b) => a.followUp.localeCompare(b.followUp));
    const todo = list.filter((p) => p.status === "צריכה לטפל" && !(p.followUp && p.followUp <= today));
    const upcoming = list
      .filter((p) => p.followUp && p.followUp > today && p.followUp <= K.addDays(today, 7) && p.status !== "נסגרה")
      .sort((a, b) => a.followUp.localeCompare(b.followUp));
    const horizon = K.addDays(today, 14);
    const events = (K.state.events || [])
      .filter((e) => e.status !== "cancelled" && K.eventSpan(e)[1] >= today && K.eventSpan(e)[0] <= horizon)
      .sort((a, b) => K.eventSpan(a)[0].localeCompare(K.eventSpan(b)[0]));
    const openTasks = (K.state.events || []).reduce((n, e) => n + (e.status === "cancelled" ? 0 : [...(e.tasks || []), ...(e.preparations || [])].filter((t) => t.text && !t.done).length), 0);
    const name = (K.store && K.store.userLabel && K.store.userLabel()) || "";

    root.innerHTML = `
      <div class="page-head">
        <div>
          <h1>שלום${name && !name.includes("@") && !/\d/.test(name) ? " " + K.esc(name) : ""} 👋</h1>
          <p class="sub">${K.longDate()}</p>
        </div>
      </div>

      <div class="stats">
        <button class="stat st-overdue" data-go="pniyot" ${c.overdue ? "" : "data-zero"}><b>${c.overdue}</b><span>מעקבים באיחור</span></button>
        <button class="stat st-today" data-go="pniyot"><b>${c.today}</b><span>למעקב היום</span></button>
        <button class="stat st-todo" data-go="pniyot"><b>${c.todo}</b><span>צריכה לטפל</span></button>
        <button class="stat st-plain" data-go="pniyot"><b>${c.open}</b><span>פניות פתוחות</span></button>
      </div>

      <div class="home-grid">
        <section class="panel">
          <div class="panel-head"><h2>${K.icon("calendar", 18)} אירועים בשבועיים הקרובים</h2><span class="count">${events.length}</span></div>
          ${
            events.length
              ? `<div class="mini-list">${events
                  .map(
                    (e) => `<button class="mini ev-mini sc-${e.scope || "unit"}" data-event="${K.esc(e.id)}">
                      <span class="mini-main"><b>${e.mode === "zoom" ? K.icon("video", 13) + " " : ""}${K.esc(e.title)}</b><small>${K.esc(K.eventScopeLabel(e))}</small></span>
                      <span class="mini-side"><span>${K.esc(K.eventWhen(e))}</span></span></button>`
                  )
                  .join("")}</div>`
              : `<p class="panel-empty">אין אירועים מתוכננים בשבועיים הקרובים</p>`
          }
          ${openTasks ? `<button class="link" data-go="plan">${openTasks} משימות והכנות פתוחות בתוכנית</button>` : ""}
        </section>
        <section class="panel">
          <div class="panel-head"><h2>${K.icon("clock", 18)} מעקבים להיום</h2><span class="count">${follow.length}</span></div>
          ${follow.length ? `<div class="mini-list">${follow.map((p) => item(p, today)).join("")}</div>` : `<p class="panel-empty">${K.icon("check", 18)} אין מעקבים פתוחים להיום</p>`}
        </section>
        <section class="panel">
          <div class="panel-head"><h2>${K.icon("alert", 18)} צריכה לטפל</h2><span class="count">${todo.length}</span></div>
          ${todo.length ? `<div class="mini-list">${todo.map((p) => item(p, today)).join("")}</div>` : `<p class="panel-empty">${K.icon("check", 18)} אין פניות שממתינות לטיפול שלך</p>`}
        </section>
        <section class="panel">
          <div class="panel-head"><h2>${K.icon("inbox", 18)} מעקבים בשבוע הקרוב</h2><span class="count">${upcoming.length}</span></div>
          ${upcoming.length ? `<div class="mini-list">${upcoming.map((p) => item(p, today)).join("")}</div>` : `<p class="panel-empty">אין מעקבים מתוכננים לשבוע הקרוב</p>`}
        </section>
      </div>

      <h2 class="section-title">תחומים</h2>
      <div class="modules">
        ${K.pages
          .filter((p) => p.module)
          .map(
            (p) => `<button class="module" data-go="${p.id}"><span class="m-ico">${K.icon(p.icon, 22)}</span><span><b>${p.title}</b><small>${p.module}</small></span></button>`
          )
          .join("")}
        <div class="module soon"><span class="m-ico">${K.icon("plus", 22)}</span><span><b>עמודים נוספים</b><small>בקרוב</small></span></div>
      </div>
      ${K.canEdit() ? `<button class="fab" data-new aria-label="פנייה חדשה">${K.icon("plus", 26)}</button>` : ""}`;
    const fab = root.querySelector("[data-new]");
    if (fab) fab.onclick = () => K.openPniya(null);
  }

  K.registerPage({ id: "home", title: "ראשי", icon: "home", order: 0, render, update });
})(window.K);
