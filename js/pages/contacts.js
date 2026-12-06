/* עמוד: אלפון – אנשי קשר, תפקידים, שיוך ופרטי התקשרות */
(function (K) {
  "use strict";
  const COL = "contacts";
  const list = () => K.state[COL] || [];
  const phoneKey = (p) => K.normPhone(p).replace(/\D/g, "");

  /**
   * הוספה אוטומטית לאלפון (למשל ממספר טלפון שנרשם בפנייה).
   * אם כבר קיים איש קשר עם אותו טלפון – רק משלימים שדות ריקים, לא דורסים.
   */
  K.captureContact = (c) => {
    if (!K.canEdit() || !c || !c.phone || !String(c.name || "").trim()) return;
    const key = phoneKey(c.phone);
    if (key.length < 9) return;
    const ex = list().find((x) => x.phone && phoneKey(x.phone) === key);
    if (!ex) {
      K.store.addTo(COL, { name: c.name.trim(), role: c.role || "", org: c.org || "", phone: c.phone.trim(), email: c.email || "", notes: "", source: c.source || "" });
      return "added";
    }
    const patch = {};
    ["role", "org", "email"].forEach((f) => c[f] && !ex[f] && (patch[f] = c[f]));
    if (Object.keys(patch).length) K.store.updateIn(COL, ex.id, patch);
    return "exists";
  };

  const UI_KEY = "kama.ui.contacts";
  const ui = Object.assign({ org: "", sub: true }, JSON.parse(localStorage.getItem(UI_KEY) || "{}"));
  ui.q = "";
  const saveUi = () => localStorage.setItem(UI_KEY, JSON.stringify({ org: ui.org, sub: ui.sub }));

  function filtered() {
    const org = K.org();
    const q = ui.q.trim().toLowerCase();
    const qd = q.replace(/\D/g, "");
    return list()
      .filter((c) => !ui.org || K.orgRefIn(c.org, ui.org, ui.sub, org))
      .filter((c) => {
        if (!q) return true;
        const hay = [c.name, c.role, c.email, c.notes, K.orgRefLabel(c.org, org, { full: true })].join(" ").toLowerCase();
        return hay.includes(q) || (qd.length >= 3 && phoneKey(c.phone || "").includes(qd.replace(/^0/, "")));
      })
      .sort((a, b) => (a.name || "").localeCompare(b.name || "", "he"));
  }

  let root;
  function render(el) {
    root = el;
    el.innerHTML = `
      <div class="page-head">
        <div><h1>אלפון</h1><p class="sub" id="ct-sub"></p></div>
        <div class="head-actions">
          <button class="btn ghost" data-act="export">${K.icon("download", 18)}<span>ייצוא לאקסל</span></button>
          ${K.canEdit() ? `<button class="btn primary hide-mobile" data-act="new">${K.icon("plus", 18)}<span>איש קשר חדש</span></button>` : ""}
        </div>
      </div>
      <div class="toolbar">
        <label class="search">${K.icon("search", 18)}<input type="search" id="ct-q" placeholder="חיפוש שם, תפקיד, טלפון…" autocomplete="off"></label>
        <span id="ct-org-wrap"></span>
      </div>
      <div id="ct-list"></div>
      ${K.canEdit() ? `<button class="fab" data-act="new" aria-label="איש קשר חדש">${K.icon("plus", 26)}</button>` : ""}`;
    const q = el.querySelector("#ct-q");
    q.oninput = K.debounce(() => {
      ui.q = q.value;
      renderList();
    }, 120);
    el.addEventListener("click", onClick);
    el.addEventListener("change", (e) => {
      if (e.target.id === "ct-org") {
        ui.org = e.target.value;
        saveUi();
        renderList();
      }
    });
    update();
  }

  function update() {
    if (!root || !root.isConnected) return;
    root.querySelector("#ct-org-wrap").innerHTML = K.orgSelectHtml('id="ct-org" aria-label="שיוך"', ui.org, { emptyLabel: "כל השיוכים" });
    renderList();
  }

  function card(c, org) {
    const label = K.orgRefLabel(c.org, org, { full: true });
    return `<article class="ct" data-id="${K.esc(c.id)}">
      <div class="ct-av">${K.esc((c.name || "?").trim().charAt(0))}</div>
      <div class="ct-main" data-edit>
        <b>${K.esc(c.name || "ללא שם")}</b>
        <small>${[c.role, label].filter(Boolean).map(K.esc).join(" · ") || "&nbsp;"}</small>
      </div>
      <div class="ct-info">
        ${c.phone ? `<span dir="ltr">${K.esc(K.prettyPhone(c.phone))}</span>` : ""}
        ${c.email ? `<span dir="ltr" class="ct-mail">${K.esc(c.email)}</span>` : ""}
      </div>
      <div class="ct-actions">
        ${c.phone ? `<a class="icon-btn" href="${K.telLink(c.phone)}" aria-label="חיוג">${K.icon("phone", 18)}</a><a class="icon-btn wa" href="${K.waLink(c.phone)}" target="_blank" rel="noopener" aria-label="וואטסאפ">${K.icon("chat", 18)}</a>` : ""}
        ${c.email ? `<a class="icon-btn" href="mailto:${K.esc(c.email)}" aria-label="מייל">${K.icon("mail", 18)}</a>` : ""}
      </div>
    </article>`;
  }

  function renderList() {
    const items = filtered();
    const all = list();
    root.querySelector("#ct-sub").textContent = `${all.length} אנשי קשר` + (items.length !== all.length ? ` · מוצגים ${items.length}` : "");
    const box = root.querySelector("#ct-list");
    if (!items.length) {
      box.innerHTML = `<div class="empty">${K.icon("phone", 40)}<h3>${all.length ? "לא נמצאו אנשי קשר" : "האלפון עוד ריק"}</h3>
        <p>${all.length ? "נסי לשנות את החיפוש או את השיוך." : "אפשר להוסיף אנשי קשר כאן. מספרי טלפון שנרשמים בפניות נכנסים לכאן אוטומטית."}</p>
        ${!all.length && K.canEdit() ? `<div class="row-btns"><button class="btn primary" data-act="new">${K.icon("plus", 18)}איש קשר חדש</button></div>` : ""}</div>`;
      return;
    }
    const org = K.org();
    // קבוצות לפי האות הראשונה
    let html = "";
    let letter = null;
    items.forEach((c) => {
      const l = (c.name || "?").trim().charAt(0);
      if (l !== letter) {
        if (letter !== null) html += `</div>`;
        html += `<h2 class="ct-letter">${K.esc(l)}</h2><div class="ct-group">`;
        letter = l;
      }
      html += card(c, org);
    });
    box.innerHTML = html + `</div>`;
  }

  function onClick(e) {
    const a = e.target.closest("[data-act]");
    if (a) {
      if (a.dataset.act === "new") openEditor(null);
      if (a.dataset.act === "export") exportXlsx();
      return;
    }
    if (e.target.closest("a, button")) return;
    const c = e.target.closest(".ct");
    if (c) openEditor(list().find((x) => x.id === c.dataset.id));
  }

  function openEditor(c, preset = {}) {
    const isNew = !c;
    const ro = !K.canEdit();
    if (isNew && ro) return;
    c = c || { org: ui.org || "", ...preset };
    const roles = [...new Set(list().map((x) => x.role).filter(Boolean))].sort((a, b) => a.localeCompare(b, "he"));
    let dirty = false;
    K.modal({
      title: isNew ? "איש קשר חדש" : c.name || "איש קשר",
      body: `<form id="ct-form" novalidate><fieldset class="form-grid ct-grid" ${ro ? "disabled" : ""}>
          <div class="field"><label for="ct-name">שם *</label><input id="ct-name" name="name" type="text" value="${K.esc(c.name || "")}" autocomplete="off"></div>
          <div class="field"><label for="ct-role">תפקיד</label><input id="ct-role" name="role" type="text" list="dl-ct-roles" value="${K.esc(c.role || "")}" autocomplete="off"><datalist id="dl-ct-roles">${roles.map((r) => `<option value="${K.esc(r)}">`).join("")}</datalist></div>
          <div class="field full"><label>שיוך</label>${K.orgSelectHtml('name="org"', c.org || "")}</div>
          <div class="field"><label for="ct-phone">טלפון</label><input id="ct-phone" name="phone" type="tel" dir="ltr" value="${K.esc(c.phone || "")}" autocomplete="off"></div>
          <div class="field"><label for="ct-email">מייל</label><input id="ct-email" name="email" type="email" dir="ltr" value="${K.esc(c.email || "")}" autocomplete="off"></div>
          <div class="field full"><label>הערות</label><textarea name="notes" rows="2">${K.esc(c.notes || "")}</textarea></div>
        </fieldset></form>
        ${c.source ? `<p class="meta-line">נוסף אוטומטית מ${K.esc(c.source)}</p>` : ""}`,
      footer: ro
        ? `<span class="grow"></span><button class="btn ghost" data-cancel>סגירה</button>`
        : `${isNew ? "" : `<button class="btn danger-ghost" data-del>${K.icon("trash", 18)}מחיקה</button>`}<span class="grow"></span><button class="btn ghost" data-cancel>ביטול</button><button class="btn primary" data-save>${K.icon("check", 18)}שמירה</button>`,
      beforeClose: async () => !dirty || (await K.confirm("יש שינויים שלא נשמרו. לסגור בלי לשמור?", { okText: "סגירה בלי שמירה", danger: true })),
      onMount: (el, api) => {
        const form = el.querySelector("#ct-form");
        form.addEventListener("input", () => (dirty = true));
        form.addEventListener("submit", (e) => e.preventDefault());
        el.querySelector("[data-cancel]").onclick = () => api.close(ro);
        if (ro) return;
        el.querySelector("[data-save]").onclick = () => {
          const g = (n) => (form.elements[n].value || "").trim();
          const data = { name: g("name"), role: g("role"), org: g("org"), phone: g("phone"), email: g("email"), notes: g("notes") };
          if (!data.name) {
            form.elements.name.focus();
            return K.toast("צריך למלא שם", "error");
          }
          const dup = data.phone && list().find((x) => x.id !== c.id && x.phone && phoneKey(x.phone) === phoneKey(data.phone));
          if (dup) return K.toast(`המספר כבר שמור אצל ${dup.name}`, "error");
          if (isNew) K.store.addTo(COL, data);
          else K.store.updateIn(COL, c.id, data);
          dirty = false;
          api.close(true);
          K.toast(isNew ? "איש הקשר נוסף" : "השינויים נשמרו", "ok");
        };
        const del = el.querySelector("[data-del]");
        if (del)
          del.onclick = async () => {
            if (await K.confirm(`למחוק את ${c.name} מהאלפון?`, { okText: "מחיקה", danger: true })) {
              K.store.removeFrom(COL, c.id);
              api.close(true);
            }
          };
        if (isNew) setTimeout(() => form.elements.name.focus(), 80);
      },
    });
  }
  K.openContact = (id) => openEditor(list().find((x) => x.id === id));
  K.newContact = (preset) => openEditor(null, preset || {});

  function exportXlsx() {
    const S = K.xlsx.S;
    const org = K.org();
    const cols = [
      ["שם", 22],
      ["תפקיד", 20],
      ["שיוך", 24],
      ["טלפון", 15],
      ["מייל", 28],
      ["הערות", 34],
    ];
    const items = list().slice().sort((a, b) => (a.name || "").localeCompare(b.name || "", "he"));
    const rows = [[{ v: "אלפון" + (org.unitName ? " – " + org.unitName : ""), s: S.title }], null, cols.map(([h]) => ({ v: h, s: S.head }))];
    items.forEach((c) =>
      rows.push([c.name, c.role, K.orgRefLabel(c.org, org, { full: true }), K.prettyPhone(c.phone || ""), c.email, c.notes].map((v) => ({ v: v || "", s: S.text })))
    );
    if (!items.length) rows.push(cols.map(() => ({ v: "", s: S.text })));
    const blob = K.xlsx.build({
      sheets: [{ name: "אלפון", rtl: true, cols: cols.map((c) => c[1]), rows, heights: { 0: 26 }, freezeRows: 3, table: { name: "tblContacts", ref: `A3:F${rows.length}`, columns: cols.map((c) => c[0]) } }],
    });
    K.download(blob, `אלפון ${K.today()}.xlsx`);
  }

  K.registerPage({ id: "contacts", title: "אלפון", icon: "phone", order: 40, collections: [COL], render, update });
})(window.K);
