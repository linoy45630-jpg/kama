/* עמוד: דף יחידה – בוחרים מסגרת (יחידה / פלגה / צוות) ורואים כל מה שמשויך אליה */
(function (K) {
  "use strict";
  const CLOSED = "נסגרה";
  const UI_KEY = "kama.ui.unit";
  const ui = Object.assign({ frame: "", sub: true, pastEvents: false, closedPniyot: false }, JSON.parse(localStorage.getItem(UI_KEY) || "{}"));
  const saveUi = () => localStorage.setItem(UI_KEY, JSON.stringify({ frame: ui.frame, sub: ui.sub }));
  let root;

  function render(el) {
    root = el;
    el.addEventListener("click", onClick);
    el.addEventListener("change", onChange);
    update();
  }

  function frameValid(org) {
    if (!ui.frame) return false;
    return K.orgRefLabel(ui.frame, org) && !/שנמחק/.test(K.orgRefLabel(ui.frame, org));
  }

  function pickerHtml(org) {
    const chip = (ref, label, cls = "") => `<button class="fr-chip ${cls} ${ui.frame === ref ? "on" : ""}" data-frame="${ref}">${K.esc(label)}</button>`;
    return `<div class="fr-picker">
      <div class="fr-row fr-unit">${chip("u", org.unitName || "כל היחידה", "lvl0")}</div>
      ${org.companies
        .map(
          (c) => `<div class="fr-row">${chip("c:" + c.id, c.name, "lvl1")}${c.teams.length ? `<span class="fr-teams">${c.teams.map((t) => chip("t:" + t.id, t.name, "lvl2")).join("")}</span>` : ""}</div>`
        )
        .join("")}
    </div>
    <div class="fr-mobile">${K.orgSelectHtml('id="fr-sel" aria-label="מסגרת"', ui.frame, { emptyLabel: "בחירת מסגרת…" })}</div>`;
  }

  function collect(org) {
    const f = ui.frame;
    const sub = ui.sub;
    const today = K.today();
    const events = (K.state.events || [])
      .filter((e) => K.eventRefs(e).some((r) => K.orgRefIn(r, f, sub, org)))
      .sort((a, b) => K.eventSpan(a)[0].localeCompare(K.eventSpan(b)[0]));
    const upcoming = events.filter((e) => K.eventSpan(e)[1] >= today && e.status !== "cancelled");
    const past = events.filter((e) => !(K.eventSpan(e)[1] >= today && e.status !== "cancelled"));
    const pn = (K.state.pniyot || []).filter((p) => K.orgRefIn(p.org, f, sub, org));
    const pnOpen = pn.filter((p) => p.status !== CLOSED).sort((a, b) => (a.followUp || "9999").localeCompare(b.followUp || "9999"));
    const pnClosed = pn.filter((p) => p.status === CLOSED);
    const tasks = (K.myTasks ? K.myTasks() : []).filter((t) => !t.done && K.orgRefIn(t.org, f, sub, org)).sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999"));
    const contacts = (K.state.contacts || []).filter((c) => K.orgRefIn(c.org, f, sub, org)).sort((a, b) => (a.name || "").localeCompare(b.name || "", "he"));
    const notes = (K.state.notes || []).filter((n) => n.status !== "closed" && K.orgRefsIn(n.orgs, f, sub, org)).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    const docs = (K.state.docs || []).filter((d) => K.orgRefsIn(d.orgs, f, sub, org)).sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    return { upcoming, past, pnOpen, pnClosed, tasks, contacts, notes, docs };
  }

  const subLabel = (ref, org) => (ui.sub && ref && ref !== ui.frame ? `<span class="fr-from">${K.esc(K.orgRefLabel(ref, org))}</span>` : "");

  function evRow(e, org) {
    const from = ui.sub ? K.eventRefs(e).find((r) => r !== ui.frame && K.orgRefIn(r, ui.frame, true, org)) : null;
    return `<button class="u-row sc-${e.scope || "unit"} ${e.status === "cancelled" ? "cancelled" : ""}" data-event="${K.esc(e.id)}">
      <span class="u-bar"></span>
      <span class="u-main"><b>${e.mode === "zoom" ? K.icon("video", 13) : ""}${K.esc(e.title)}</b><small>${K.esc(K.eventWhen(e))}${e.owner ? " · " + K.esc(e.owner) : ""}</small></span>
      ${from && !K.eventRefs(e).includes(ui.frame) ? subLabel(from, org) : ""}
    </button>`;
  }
  function pnRow(p, org) {
    const s = K.pniyaState(p, K.today());
    return `<button class="u-row st-${s}" data-open="${K.esc(p.id)}">
      <span class="u-bar hk-bar"></span>
      <span class="u-main"><b>${K.esc(p.name || "ללא שם")}</b><small>${K.esc(p.problem || "")}</small></span>
      <span class="u-side">${p.followUp ? `<em>${K.relDay(p.followUp)}</em>` : ""}<small>${K.esc(p.status || "")}</small></span>
      ${subLabel(p.org, org)}
    </button>`;
  }
  function taskRow(t, org) {
    const late = t.due && t.due < K.today();
    return `<div class="u-row">
      <label class="hk-check"><input type="checkbox" data-mytask="${K.esc(t.id)}" aria-label="בוצע"></label>
      <span class="u-main" data-go="tasks"><b>${K.esc(t.text)}</b>${t.notes ? `<small>${K.esc(t.notes)}</small>` : ""}</span>
      ${t.due ? `<span class="u-side"><em class="${late ? "late" : ""}">${late ? "באיחור" : K.relDay(t.due)}</em></span>` : ""}
      ${subLabel(t.org, org)}
    </div>`;
  }
  function ctRow(c, org) {
    return `<div class="u-row u-ct" data-contact="${K.esc(c.id)}">
      <span class="ct-av sm">${K.esc((c.name || "?").trim().charAt(0))}</span>
      <span class="u-main"><b>${K.esc(c.name)}</b><small>${[c.role, c.phone ? K.prettyPhone(c.phone) : ""].filter(Boolean).map(K.esc).join(" · ")}</small></span>
      ${subLabel(c.org, org)}
      ${c.phone ? `<a class="icon-btn sm" href="${K.telLink(c.phone)}" aria-label="חיוג">${K.icon("phone", 16)}</a><a class="icon-btn sm wa" href="${K.waLink(c.phone)}" target="_blank" rel="noopener" aria-label="וואטסאפ">${K.icon("chat", 16)}</a>` : ""}
    </div>`;
  }

  function section(icon, title, count, add, inner, empty, extra = "") {
    return `<section class="panel u-sec">
      <div class="panel-head"><h2>${K.icon(icon, 18)} ${title} <span class="count">${count}</span></h2>${add && K.canEdit() ? `<button class="btn ghost sm" data-add="${add}">${K.icon("plus", 16)}הוספה</button>` : ""}</div>
      ${inner || `<p class="panel-empty">${empty}</p>`}
      ${extra}
    </section>`;
  }

  function update() {
    if (!root || !root.isConnected) return;
    const org = K.org();
    if (!org.companies.length && !org.unitName) {
      root.innerHTML = `<div class="page-head"><div><h1>דף יחידה</h1></div></div>
        <div class="empty">${K.icon("users", 40)}<h3>עוד לא הוגדר מבנה היחידה</h3><p>כדי לראות מידע לפי פלגה או צוות, צריך קודם להגדיר אותם.</p>
        <div class="row-btns"><a class="btn primary" href="#/settings">להגדרת מבנה היחידה</a></div></div>`;
      return;
    }
    if (!frameValid(org)) ui.frame = org.companies[0] ? "c:" + org.companies[0].id : "u";
    const D = collect(org);
    const label = K.orgRefLabel(ui.frame, org, { full: true });
    const kind = ui.frame === "u" ? "יחידה" : ui.frame.startsWith("c:") ? "פלגה" : "צוות";
    root.innerHTML = `
      <div class="page-head"><div><h1>דף יחידה</h1><p class="sub">כל מה שמשויך למסגרת שנבחרה</p></div></div>
      <div class="panel fr-panel">
        ${pickerHtml(org)}
        ${ui.frame !== "u" && ui.frame.startsWith("t:") ? "" : `<label class="fr-sub"><input type="checkbox" id="fr-subchk" ${ui.sub ? "checked" : ""}> ${ui.frame === "u" ? "כולל כל הפלגות והצוותים" : "כולל הצוותים של הפלגה"}</label>`}
      </div>
      <div class="u-title"><span class="u-kind">${kind}</span><h2>${K.esc(label)}</h2></div>
      <div class="kpis u-kpis">
        <div class="kpi"><b>${D.upcoming.length}</b><span>אירועים קרובים</span></div>
        <div class="kpi"><b>${D.pnOpen.length}</b><span>פניות פתוחות</span></div>
        <div class="kpi"><b>${D.tasks.length}</b><span>משימות פתוחות</span></div>
        <div class="kpi"><b>${D.contacts.length}</b><span>אנשי קשר</span></div>
      </div>
      <div class="u-grid">
        ${section(
          "calendar",
          "אירועים",
          D.upcoming.length,
          "event",
          (D.upcoming.length ? D.upcoming.map((e) => evRow(e, org)).join("") : "") + (ui.pastEvents && D.past.length ? `<h3 class="u-subh">שעברו / בוטלו</h3>` + D.past.map((e) => evRow(e, org)).join("") : ""),
          D.upcoming.length || (ui.pastEvents && D.past.length) ? "" : "אין אירועים קרובים",
          D.past.length ? `<button class="link" data-toggle="pastEvents">${ui.pastEvents ? "הסתרת" : "הצגת"} ${D.past.length} אירועים שעברו או בוטלו</button>` : ""
        )}
        ${section(
          "inbox",
          "פניות",
          D.pnOpen.length,
          "pniya",
          D.pnOpen.map((p) => pnRow(p, org)).join("") + (ui.closedPniyot && D.pnClosed.length ? `<h3 class="u-subh">סגורות</h3>` + D.pnClosed.map((p) => pnRow(p, org)).join("") : ""),
          D.pnOpen.length || (ui.closedPniyot && D.pnClosed.length) ? "" : "אין פניות פתוחות",
          D.pnClosed.length ? `<button class="link" data-toggle="closedPniyot">${ui.closedPniyot ? "הסתרת" : "הצגת"} ${D.pnClosed.length} פניות סגורות</button>` : ""
        )}
        ${section("list", "המשימות שלי", D.tasks.length, "", D.tasks.map((t) => taskRow(t, org)).join(""), "אין משימות פתוחות שמשויכות לכאן")}
        ${section(
          "edit",
          "מעקבים פעילים",
          D.notes.length,
          "",
          D.notes
            .map(
              (n) => `<button class="u-row" data-note="${K.esc(n.id)}"><span class="u-main"><b>${K.esc(n.title || "ללא כותרת")}</b><small>${K.esc(((n.entries || [])[0] || {}).text || n.body || "")}</small></span></button>`
            )
            .join(""),
          "אין מעקבים פעילים שמשויכים לכאן"
        )}
        ${section(
          "image",
          "תיעודים",
          D.docs.length,
          "doc",
          D.docs
            .slice(0, 12)
            .map((d) => {
              const th = (d.files || []).find((x) => x.thumb);
              return `<button class="u-row" data-docopen="${K.esc(d.id)}">${th ? `<img class="u-thumb" src="${th.thumb}" alt="">` : `<span class="u-thumb ic">${K.icon("file", 16)}</span>`}<span class="u-main"><b>${K.esc(d.title || "תיעוד")}</b><small>${d.date ? K.fmtDate(d.date) : ""} · ${(d.files || []).length} קבצים</small></span></button>`;
            })
            .join(""),
          "אין תיעודים שמשויכים לכאן"
        )}
        ${section("phone", "אנשי קשר", D.contacts.length, "contact", D.contacts.map((c) => ctRow(c, org)).join(""), "אין אנשי קשר שמשויכים לכאן")}
      </div>`;
  }

  function onClick(e) {
    const t = e.target;
    if (t.closest("input, a")) return;
    const fr = t.closest("[data-frame]");
    if (fr) {
      ui.frame = fr.dataset.frame;
      saveUi();
      return update();
    }
    const tg = t.closest("[data-toggle]");
    if (tg) {
      ui[tg.dataset.toggle] = !ui[tg.dataset.toggle];
      return update();
    }
    const add = t.closest("[data-add]");
    if (add) {
      const f = ui.frame;
      if (add.dataset.add === "pniya") K.newPniya({ org: f });
      if (add.dataset.add === "contact") K.newContact({ org: f });
      if (add.dataset.add === "doc") K.newDoc({ orgs: [f] });
      if (add.dataset.add === "event")
        K.openNewEvent(f === "u" ? { scope: "unit" } : f.startsWith("c:") ? { scope: "companies", targetIds: [f.slice(2)] } : { scope: "teams", targetIds: [f.slice(2)] });
      return;
    }
    const ev = t.closest("[data-event]");
    if (ev) return K.openEvent(ev.dataset.event);
    const p = t.closest("[data-open]");
    if (p) return K.openPniya(p.dataset.open);
    const nt = t.closest("[data-note]");
    if (nt) return K.openNote(nt.dataset.note);
    const dco = t.closest("[data-docopen]");
    if (dco) return K.openDoc(dco.dataset.docopen);
    const c = t.closest("[data-contact]");
    if (c) return K.openContact(c.dataset.contact);
    const go = t.closest("[data-go]");
    if (go) location.hash = "#/" + go.dataset.go;
  }

  function onChange(e) {
    if (e.target.id === "fr-sel") {
      if (!e.target.value) return;
      ui.frame = e.target.value;
      saveUi();
      return update();
    }
    if (e.target.id === "fr-subchk") {
      ui.sub = e.target.checked;
      saveUi();
      return update();
    }
    const my = e.target.closest("[data-mytask]");
    if (my) {
      my.closest(".u-row").classList.add("done");
      setTimeout(() => K.store.updateIn(K.myTasksCol(), my.dataset.mytask, { done: my.checked, doneAt: my.checked ? Date.now() : 0 }), 350);
      if (my.checked) K.toast("המשימה סומנה כבוצעה", "ok");
    }
  }

  K.registerPage({ id: "unit", title: "דף יחידה", icon: "users", order: 50, render, update });
})(window.K);
