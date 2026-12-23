/* עמוד: מעקבים – פתקים בטקסט חופשי, עם יומן עדכונים ותיוג לפלגות / צוותים */
(function (K) {
  "use strict";
  const COL = "notes";
  const list = () => K.state[COL] || [];
  const UI_KEY = "kama.ui.notes";
  const ui = Object.assign({ status: "open", org: "" }, JSON.parse(localStorage.getItem(UI_KEY) || "{}"));
  ui.q = "";
  ui.sel = null;
  const saveUi = () => localStorage.setItem(UI_KEY, JSON.stringify({ status: ui.status, org: ui.org }));
  let root;

  const fmtStamp = (ms) => (ms ? new Date(ms).toLocaleString("he-IL", { day: "numeric", month: "numeric", year: "2-digit", hour: "2-digit", minute: "2-digit" }) : "");
  const lastTouch = (n) => Math.max(n.updatedAt || 0, ...(n.entries || []).map((x) => x.at || 0));

  function filtered() {
    const q = ui.q.trim().toLowerCase();
    return list()
      .filter((n) => (ui.status === "all" ? true : ui.status === "closed" ? n.status === "closed" : n.status !== "closed"))
      .filter((n) => !ui.org || K.orgRefsIn(n.orgs, ui.org, true))
      .filter((n) => !q || [n.title, n.body, K.orgRefsLabel(n.orgs), ...(n.entries || []).map((x) => x.text)].join(" ").toLowerCase().includes(q))
      .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || lastTouch(b) - lastTouch(a));
  }

  /* ---------- רינדור ---------- */
  function render(el) {
    root = el;
    el.innerHTML = `
      <div class="page-head">
        <div><h1>מעקבים</h1><p class="sub" id="nt-sub"></p></div>
        <div class="head-actions">${K.canEdit() ? `<button class="btn primary" data-act="new">${K.icon("plus", 18)}<span>מעקב חדש</span></button>` : ""}</div>
      </div>
      <div class="nt-layout">
        <aside class="nt-side">
          <div class="nt-filters">
            <label class="search">${K.icon("search", 18)}<input type="search" id="nt-q" placeholder="חיפוש במעקבים…" autocomplete="off"></label>
            <div class="nt-filter-row">
              <div class="seg seg-tight" id="nt-status">
                <button data-status="open">פעילים</button><button data-status="closed">סגורים</button><button data-status="all">הכל</button>
              </div>
              <span id="nt-org-wrap"></span>
            </div>
          </div>
          <div class="nt-list" id="nt-list"></div>
        </aside>
        <section class="nt-main" id="nt-main"></section>
      </div>`;
    const q = el.querySelector("#nt-q");
    q.oninput = K.debounce(() => {
      ui.q = q.value;
      renderList();
    }, 120);
    el.addEventListener("click", onClick);
    el.addEventListener("change", onChange);
    el.addEventListener("input", onInput);
    el.addEventListener("focusout", (e) => e.target.matches("[data-nf]") && queueSave(e.target, 200));
    if (ui.sel && !list().some((n) => n.id === ui.sel)) ui.sel = null;
    update();
  }

  function update() {
    if (!root || !root.isConnected) return;
    root.querySelectorAll("#nt-status [data-status]").forEach((b) => b.classList.toggle("on", b.dataset.status === ui.status));
    const ow = root.querySelector("#nt-org-wrap");
    if (!ow.contains(document.activeElement)) ow.innerHTML = K.orgSelectHtml('id="nt-org" aria-label="שיוך"', ui.org, { emptyLabel: "כל השיוכים" });
    const all = list();
    const open = all.filter((n) => n.status !== "closed").length;
    root.querySelector("#nt-sub").textContent = `${open} מעקבים פעילים` + (all.length - open ? ` · ${all.length - open} סגורים` : "");
    renderList();
    renderMain();
  }

  function renderList() {
    const items = filtered();
    const box = root.querySelector("#nt-list");
    if (!items.length) {
      box.innerHTML = `<div class="nt-empty">${K.icon("edit", 30)}<b>${list().length ? "לא נמצאו מעקבים" : "עוד אין מעקבים"}</b><span>${
        list().length ? "נסי לשנות את הסינון." : "מעקב הוא דף טקסט חופשי – למשל מעקב אחרי חייל, נושא או תהליך."
      }</span></div>`;
      return;
    }
    box.innerHTML = items
      .map((n) => {
        const snippet = ((n.entries || [])[0] || {}).text || n.body || "";
        return `<button class="nt-item ${ui.sel === n.id ? "on" : ""} ${n.status === "closed" ? "closed" : ""}" data-sel="${K.esc(n.id)}">
          <span class="nt-item-top"><b>${n.pinned ? K.icon("pin", 13) : ""}${K.esc(n.title || "ללא כותרת")}</b><small>${fmtStamp(lastTouch(n)).split(",")[0]}</small></span>
          ${snippet ? `<span class="nt-snip">${K.esc(snippet.slice(0, 140))}</span>` : ""}
          ${(n.orgs || []).length ? `<span class="nt-tags">${n.orgs.map((r) => `<i>${K.esc(K.orgRefLabel(r))}</i>`).join("")}</span>` : ""}
        </button>`;
      })
      .join("");
  }

  /** לוח העריכה. לא נבנה מחדש בזמן הקלדה – רק השדות שלא בפוקוס מתעדכנים */
  function renderMain() {
    const main = root.querySelector("#nt-main");
    root.querySelector(".nt-layout").classList.toggle("has-sel", !!ui.sel);
    const n = list().find((x) => x.id === ui.sel);
    if (!n) {
      main.dataset.id = "";
      main.innerHTML = `<div class="nt-placeholder">${K.icon("edit", 36)}<p>${list().length ? "בחרי מעקב מהרשימה" : K.canEdit() ? "לחצי על \"מעקב חדש\" כדי להתחיל" : "אין מעקבים להצגה"}</p></div>`;
      return;
    }
    const ro = !K.canEdit();
    if (main.dataset.id === n.id && main.querySelector(".nt-editor")) {
      // אותו מעקב – מעדכנים רק מה שלא נערך כרגע
      main.querySelectorAll("[data-nf]").forEach((f) => {
        if (f !== document.activeElement && !pending.has(n.id + ":" + f.dataset.nf)) f.value = n[f.dataset.nf] || "";
      });
      main.querySelector("#nt-meta").textContent = metaLine(n);
      const tags = main.querySelector("#nt-tags");
      if (!tags.contains(document.activeElement)) tags.innerHTML = tagsHtml(n, ro);
      main.querySelector("#nt-entries").innerHTML = entriesHtml(n, ro);
      main.querySelector("[data-act=status]").textContent = n.status === "closed" ? "פתיחה מחדש" : "סגירת המעקב";
      main.querySelector("[data-act=pin]").classList.toggle("on", !!n.pinned);
      return;
    }
    main.dataset.id = n.id;
    main.innerHTML = `<div class="nt-editor ${n.status === "closed" ? "closed" : ""}">
      <div class="nt-ed-head">
        <button class="icon-btn nt-back" data-act="back" aria-label="חזרה לרשימה">${K.icon("arrow", 18)}</button>
        <input class="nt-title" data-nf="title" value="${K.esc(n.title || "")}" placeholder="כותרת המעקב" ${ro ? "readonly" : ""}>
        ${
          ro
            ? ""
            : `<button class="icon-btn sm ${n.pinned ? "on" : ""}" data-act="pin" title="הצמדה לראש הרשימה">${K.icon("pin", 16)}</button>
               <button class="icon-btn sm" data-act="delete" title="מחיקה">${K.icon("trash", 16)}</button>`
        }
      </div>
      <div class="nt-tags-row"><span class="muted small">שיוך:</span><div id="nt-tags">${tagsHtml(n, ro)}</div></div>
      <textarea class="nt-body" data-nf="body" placeholder="כתבי כאן חופשי…" ${ro ? "readonly" : ""}>${K.esc(n.body || "")}</textarea>
      <div class="nt-log">
        <div class="nt-log-head"><h3>${K.icon("clock", 16)} יומן עדכונים</h3></div>
        ${
          ro
            ? ""
            : `<form class="nt-add" id="nt-add"><textarea name="text" rows="2" placeholder="עדכון חדש… (Ctrl+Enter לשמירה)"></textarea>
               <div class="nt-add-row"><input type="date" name="date" value="${K.today()}"><button class="btn primary sm">${K.icon("plus", 16)}הוספת עדכון</button></div></form>`
        }
        <div id="nt-entries">${entriesHtml(n, ro)}</div>
      </div>
      <div class="nt-foot">
        <span class="muted small" id="nt-meta">${metaLine(n)}</span>
        ${ro ? "" : `<button class="btn ghost sm" data-act="status">${n.status === "closed" ? "פתיחה מחדש" : "סגירת המעקב"}</button>`}
      </div>
    </div>`;
    const add = main.querySelector("#nt-add");
    if (add) {
      add.onsubmit = (e) => {
        e.preventDefault();
        const text = add.elements.text.value.trim();
        if (!text) return add.elements.text.focus();
        const cur = list().find((x) => x.id === ui.sel);
        const entries = [{ id: K.uid(), date: add.elements.date.value || K.today(), text, at: Date.now() }, ...((cur && cur.entries) || [])];
        entries.sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.at || 0) - (a.at || 0));
        K.store.updateIn(COL, ui.sel, { entries });
        add.elements.text.value = "";
      };
      add.elements.text.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) add.requestSubmit();
      });
    }
  }

  const metaLine = (n) => [n.createdAt ? "נפתח " + fmtStamp(n.createdAt) : "", n.updatedAt ? "עודכן " + fmtStamp(n.updatedAt) : "", n.updatedBy || ""].filter(Boolean).join(" · ");

  function tagsHtml(n, ro) {
    const chips = (n.orgs || []).map((r) => `<span class="nt-tag">${K.esc(K.orgRefLabel(r))}${ro ? "" : `<button data-untag="${K.esc(r)}" aria-label="הסרה">${K.icon("x", 12)}</button>`}</span>`).join("");
    return chips + (ro ? (chips ? "" : `<span class="muted small">ללא</span>`) : K.orgSelectHtml('class="nt-tag-add" data-tag-add aria-label="הוספת שיוך"', "", { emptyLabel: "+ הוספת שיוך" }));
  }

  function entriesHtml(n, ro) {
    const es = n.entries || [];
    if (!es.length) return `<p class="muted small nt-noentries">עוד אין עדכונים</p>`;
    return `<ol class="nt-entries">${es
      .map(
        (x) => `<li><div class="nt-e-head"><b>${K.fmtDate(x.date, true)}</b><small>${K.relDay(x.date)}</small>${ro ? "" : `<button class="icon-btn sm" data-delentry="${K.esc(x.id)}" aria-label="מחיקת עדכון">${K.icon("trash", 14)}</button>`}</div>
        <p>${K.esc(x.text)}</p></li>`
      )
      .join("")}</ol>`;
  }

  /* ---------- שמירה אוטומטית של כותרת וגוף ---------- */
  const pending = new Map();
  function queueSave(input, delay = 700) {
    const id = ui.sel;
    if (!id || !K.canEdit()) return;
    const f = input.dataset.nf;
    const key = id + ":" + f;
    clearTimeout(pending.get(key));
    pending.set(
      key,
      setTimeout(() => {
        pending.delete(key);
        const n = list().find((x) => x.id === id);
        if (!n || (n[f] || "") === input.value) return;
        K.store.updateIn(COL, id, { [f]: input.value });
      }, delay)
    );
  }
  function onInput(e) {
    if (e.target.matches("[data-nf]")) queueSave(e.target);
  }

  async function onClick(e) {
    const t = e.target;
    const st = t.closest("[data-status]");
    if (st) {
      ui.status = st.dataset.status;
      saveUi();
      return update();
    }
    const sel = t.closest("[data-sel]");
    if (sel) {
      ui.sel = sel.dataset.sel;
      renderList();
      renderMain();
      if (window.matchMedia("(max-width: 860px)").matches) window.scrollTo(0, 0);
      return;
    }
    const un = t.closest("[data-untag]");
    if (un) {
      const n = list().find((x) => x.id === ui.sel);
      return K.store.updateIn(COL, ui.sel, { orgs: (n.orgs || []).filter((r) => r !== un.dataset.untag) });
    }
    const de = t.closest("[data-delentry]");
    if (de) {
      if (!(await K.confirm("למחוק את העדכון?", { okText: "מחיקה", danger: true }))) return;
      const n = list().find((x) => x.id === ui.sel);
      return K.store.updateIn(COL, ui.sel, { entries: (n.entries || []).filter((x) => x.id !== de.dataset.delentry) });
    }
    const a = t.closest("[data-act]");
    if (!a) return;
    const act = a.dataset.act;
    if (act === "new") {
      const id = await K.store.addTo(COL, { title: "", body: "", orgs: ui.org ? [ui.org] : [], status: "open", entries: [] });
      ui.sel = id;
      if (ui.status === "closed") ui.status = "open";
      update();
      setTimeout(() => {
        const ti = root.querySelector(".nt-title");
        if (ti) ti.focus();
      }, 60);
    }
    if (act === "back") {
      ui.sel = null;
      update();
    }
    const n = list().find((x) => x.id === ui.sel);
    if (!n) return;
    if (act === "pin") K.store.updateIn(COL, n.id, { pinned: !n.pinned });
    if (act === "status") K.store.updateIn(COL, n.id, { status: n.status === "closed" ? "open" : "closed" });
    if (act === "delete") {
      if (await K.confirm(`למחוק את המעקב "${n.title || "ללא כותרת"}" עם כל העדכונים שלו? אי אפשר לבטל.`, { okText: "מחיקה", danger: true, title: "מחיקת מעקב" })) {
        K.store.removeFrom(COL, n.id);
        ui.sel = null;
        update();
      }
    }
  }

  function onChange(e) {
    if (e.target.id === "nt-org") {
      ui.org = e.target.value;
      saveUi();
      return renderList();
    }
    if (e.target.matches("[data-tag-add]") && e.target.value) {
      const n = list().find((x) => x.id === ui.sel);
      const orgs = [...new Set([...(n.orgs || []), e.target.value])];
      e.target.blur();
      K.store.updateIn(COL, ui.sel, { orgs });
    }
  }

  K.openNote = (id) => {
    ui.sel = id;
    location.hash = "#/notes";
  };

  K.registerPage({ id: "notes", title: "מעקבים", icon: "edit", order: 35, collections: [COL], render, update });
})(window.K);
