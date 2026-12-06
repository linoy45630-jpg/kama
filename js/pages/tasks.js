/* עמוד: המשימות שלי – רשימת משימות אישית (כל משתמש רואה רק את שלו) */
(function (K) {
  "use strict";

  /** האוסף האישי: בענן לפי המייל של המשתמש המחובר, במצב מקומי – אוסף אחד */
  const col = () => {
    const u = K.store && K.store.user;
    return K.store && K.store.mode === "cloud" && u && u.email ? `users/${u.email.toLowerCase()}/tasks` : "mytasks";
  };
  K.myTasks = () => K.state[col()] || [];
  K.myTasksCol = col;

  const UI_KEY = "kama.ui.tasks";
  const ui = Object.assign({ sort: "manual", showDone: false }, JSON.parse(localStorage.getItem(UI_KEY) || "{}"));
  const saveUi = () => localStorage.setItem(UI_KEY, JSON.stringify({ sort: ui.sort, showDone: ui.showDone }));
  let openId = null; // המשימה שפתוחה לעריכה
  let root;

  const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.createdAt || 0) - (b.createdAt || 0);
  const byDue = (a, b) => (a.due || "9999").localeCompare(b.due || "9999") || byOrder(a, b);

  function dueBadge(t) {
    if (!t.due) return "";
    const today = K.today();
    const cls = t.done ? "" : t.due < today ? "late" : t.due === today ? "today" : K.daysDiff(t.due) <= 3 ? "soon" : "";
    const d = K.parseISO(t.due);
    const short = `${K.DAYS[d.getDay()]} ${d.getDate()}.${d.getMonth() + 1}`;
    const txt = t.due === today ? "היום" : K.daysDiff(t.due) === 1 ? "מחר" : short;
    return `<span class="due ${cls}" title="${t.due < today && !t.done ? "באיחור – " : ""}${K.fmtDate(t.due)}">${K.icon("clock", 13)} ${txt}</span>`;
  }

  function rowHtml(t) {
    const open = openId === t.id;
    const draggable = ui.sort === "manual" && !t.done;
    return `<li class="tk ${t.done ? "done" : ""} ${open ? "open" : ""}" data-id="${K.esc(t.id)}">
      <div class="tk-line">
        ${draggable ? `<span class="drag-h" title="גרירה לשינוי הסדר">${K.icon("grip", 16)}</span>` : `<span class="drag-sp"></span>`}
        <label class="tk-check"><input type="checkbox" data-done ${t.done ? "checked" : ""} aria-label="בוצע"></label>
        <button class="tk-text" data-toggle>${K.esc(t.text)}${t.notes ? `<span class="tk-note-ic" title="יש הערות">${K.icon("file", 13)}</span>` : ""}</button>
        ${t.org ? `<span class="tk-org">${K.esc(K.orgRefLabel(t.org))}</span>` : ""}
        ${dueBadge(t)}
      </div>
      ${
        open
          ? `<div class="tk-edit">
              <input class="tk-title" data-f="text" value="${K.esc(t.text)}" aria-label="משימה">
              <div class="tk-due-row">
                <label>תאריך יעד</label>
                <input type="date" data-f="due" value="${K.esc(t.due || "")}">
                <div class="chips">
                  <button type="button" class="chip" data-due="${K.today()}">היום</button>
                  <button type="button" class="chip" data-due="${K.addDays(null, 1)}">מחר</button>
                  <button type="button" class="chip" data-due="${K.addDays(null, 7)}">בעוד שבוע</button>
                  ${t.due ? `<button type="button" class="chip ghost" data-due="">ללא תאריך</button>` : ""}
                </div>
              </div>
              <div class="tk-due-row"><label>שיוך</label>${K.orgSelectHtml('data-f="org" class="tk-org-sel"', t.org || "")}</div>
              <textarea data-f="notes" rows="3" placeholder="הערות ופרטים נוספים…">${K.esc(t.notes || "")}</textarea>
              <div class="tk-edit-foot">
                <button class="btn danger-ghost sm" data-del>${K.icon("trash", 16)}מחיקה</button>
                <span class="grow"></span>
                <button class="btn ghost sm" data-toggle>סגירה</button>
              </div>
            </div>`
          : t.notes
          ? `<p class="tk-notes" data-toggle>${K.esc(t.notes)}</p>`
          : ""
      }
    </li>`;
  }

  function render(el) {
    root = el;
    el.innerHTML = `
      <div class="page-head">
        <div><h1>המשימות שלי</h1><p class="sub" id="tk-sub"></p></div>
        <div class="seg seg-tight" id="tk-sort">
          <button data-sort="manual">הסדר שלי</button>
          <button data-sort="due">לפי תאריך</button>
        </div>
      </div>
      <form class="tk-add" id="tk-add" autocomplete="off">
        <input name="text" placeholder="הוספת משימה…" aria-label="משימה חדשה" enterkeyhint="done">
        <input type="date" name="due" class="tk-due-hidden" tabindex="-1" aria-hidden="true">
        <button type="button" class="tk-date-btn" id="tk-date-btn" title="תאריך יעד (לא חובה)">${K.icon("calendar", 18)}<span></span></button>
        <button class="tk-add-btn" aria-label="הוספה">${K.icon("plus", 22)}</button>
      </form>
      <ul class="tk-list" id="tk-open"></ul>
      <div id="tk-done-wrap"></div>`;
    el.querySelector("#tk-add").onsubmit = (e) => {
      e.preventDefault();
      const f = e.target;
      const text = f.elements.text.value.trim();
      if (!text) return f.elements.text.focus();
      const open = K.myTasks().filter((t) => !t.done);
      const minOrder = open.reduce((m, t) => Math.min(m, t.order ?? 0), 0);
      K.store.addTo(col(), { text, due: f.elements.due.value || "", notes: "", done: false, order: minOrder - 1 });
      f.reset();
      showDate();
      f.elements.text.focus();
    };
    // כפתור תאריך קומפקטי במקום שדה תאריך מלא
    const dueIn = el.querySelector('#tk-add [name="due"]');
    const dateBtn = el.querySelector("#tk-date-btn");
    const showDate = () => {
      const v = dueIn.value;
      dateBtn.classList.toggle("has", !!v);
      dateBtn.querySelector("span").textContent = v ? (v === K.today() ? "היום" : v === K.addDays(null, 1) ? "מחר" : `${K.DAYS[K.parseISO(v).getDay()]} ${K.parseISO(v).getDate()}.${K.parseISO(v).getMonth() + 1}`) : "";
      dateBtn.title = v ? "תאריך יעד: " + K.fmtDate(v) + " (לחיצה לשינוי)" : "תאריך יעד (לא חובה)";
    };
    dateBtn.onclick = () => {
      try {
        dueIn.showPicker();
      } catch (e) {
        dueIn.focus();
        dueIn.click();
      }
    };
    dueIn.onchange = showDate;
    el.addEventListener("click", onClick);
    // כפתורי התאריך המהירים מטופלים ב-pointerdown, כדי שלא "ייבלעו" כשהשדה הפתוח נשמר ברגע היציאה ממנו
    el.addEventListener("pointerdown", (e) => {
      const chip = e.target.closest("[data-due]");
      const li = chip && chip.closest(".tk");
      if (!li) return;
      e.preventDefault();
      const v = chip.dataset.due;
      const input = li.querySelector('input[data-f="due"]');
      if (input) input.value = v;
      K.store.updateIn(col(), li.dataset.id, { due: v });
    });
    el.addEventListener("change", onChange);
    el.addEventListener("input", (e) => e.target.matches(".tk-edit [data-f]") && queueSave(e.target));
    el.addEventListener("focusout", (e) => e.target.matches(".tk-edit [data-f]") && queueSave(e.target, 300));
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && e.target.matches(".tk-title")) {
        e.preventDefault();
        e.target.blur();
        openId = null;
        update();
      }
      if (e.key === "Escape" && openId) {
        openId = null;
        update();
      }
    });
    K.sortable(el.querySelector("#tk-open"), { item: ".tk", onEnd: saveOrder });
    update();
  }

  function update() {
    if (!root || !root.isConnected) return;
    // לא לרנדר מחדש בזמן הקלדה בשדה עריכה (כדי לא לאבד את הסמן)
    const active = document.activeElement;
    if (active && root.contains(active) && active.matches(".tk-edit [data-f]")) return;
    const all = K.myTasks();
    const open = all.filter((t) => !t.done).sort(ui.sort === "due" ? byDue : byOrder);
    const done = all.filter((t) => t.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));
    const today = K.today();
    const late = open.filter((t) => t.due && t.due < today).length;
    const dueToday = open.filter((t) => t.due === today).length;
    root.querySelector("#tk-sub").textContent =
      `${open.length} פתוחות` + (dueToday ? ` · ${dueToday} להיום` : "") + (late ? ` · ${late} באיחור` : "") + (done.length ? ` · ${done.length} הושלמו` : "");
    root.querySelectorAll("#tk-sort [data-sort]").forEach((b) => b.classList.toggle("on", b.dataset.sort === ui.sort));
    root.querySelector("#tk-open").innerHTML = open.length
      ? open.map(rowHtml).join("")
      : `<li class="tk-empty">${K.icon("check", 28)}<b>${all.length ? "סיימת הכל!" : "אין משימות עדיין"}</b><span>${all.length ? "אין משימות פתוחות" : "כתבי משימה בשורה למעלה ולחצי Enter"}</span></li>`;
    root.querySelector("#tk-done-wrap").innerHTML = done.length
      ? `<div class="tk-done-head">
          <button class="link" data-showdone>${ui.showDone ? "הסתרת" : "הצגת"} ${done.length} משימות שהושלמו</button>
          ${ui.showDone ? `<button class="link danger" data-cleardone>מחיקת כל שהושלמו</button>` : ""}
        </div>
        ${ui.showDone ? `<ul class="tk-list tk-done-list">${done.map(rowHtml).join("")}</ul>` : ""}`
      : "";
    const title = root.querySelector(".tk.open .tk-title");
    if (title && !title.dataset.focused) {
      title.dataset.focused = "1";
    }
  }

  function saveOrder() {
    const ids = [...root.querySelectorAll("#tk-open > .tk")].map((li) => li.dataset.id);
    const map = new Map(K.myTasks().map((t) => [t.id, t]));
    ids.forEach((id, i) => {
      const t = map.get(id);
      if (t && t.order !== i) {
        t.order = i;
        K.store.updateIn(col(), id, { order: i });
      }
    });
  }

  const findTask = (id) => K.myTasks().find((t) => t.id === id);

  async function onClick(e) {
    const s = e.target.closest("[data-sort]");
    if (s) {
      ui.sort = s.dataset.sort;
      saveUi();
      return update();
    }
    if (e.target.closest("[data-showdone]")) {
      ui.showDone = !ui.showDone;
      saveUi();
      return update();
    }
    if (e.target.closest("[data-cleardone]")) {
      const done = K.myTasks().filter((t) => t.done);
      if (await K.confirm(`למחוק ${done.length} משימות שהושלמו? אי אפשר לבטל.`, { okText: "מחיקה", danger: true })) done.forEach((t) => K.store.removeFrom(col(), t.id));
      return;
    }
    const li = e.target.closest(".tk");
    if (!li) return;
    const id = li.dataset.id;
    if (e.target.closest("[data-del]")) {
      const t = findTask(id);
      if (await K.confirm(`למחוק את "${t ? t.text : ""}"?`, { okText: "מחיקה", danger: true })) {
        openId = null;
        K.store.removeFrom(col(), id);
      }
      return;
    }
    if (e.target.closest("[data-toggle]")) {
      openId = openId === id ? null : id;
      update();
      if (openId) setTimeout(() => {
        const ta = root.querySelector(`.tk[data-id="${CSS.escape(id)}"] textarea`);
        if (ta && !ta.value) ta.focus();
      }, 30);
    }
  }

  function onChange(e) {
    const li = e.target.closest(".tk");
    if (!li) return;
    const id = li.dataset.id;
    if (e.target.matches("[data-done]")) {
      const done = e.target.checked;
      li.classList.toggle("done", done);
      if (done && openId === id) openId = null;
      // השהייה קצרה כדי שיראו את הסימון לפני שהמשימה עוברת לרשימת "הושלמו"
      setTimeout(() => K.store.updateIn(col(), id, { done, doneAt: done ? Date.now() : 0 }), done ? 350 : 0);
      if (done) K.toast("כל הכבוד! ✓", "ok");
      return;
    }
  }

  /* שמירת שדות העריכה תוך כדי הקלדה (עם השהייה קצרה), ולא ביציאה מהשדה –
     כך לחיצה על כפתור אחר לא "נבלעת" בגלל רינדור מחדש */
  const pending = new Map();
  function queueSave(input, delay = 600) {
    const li = input.closest(".tk");
    if (!li) return;
    const id = li.dataset.id;
    const f = input.dataset.f;
    const key = id + ":" + f;
    clearTimeout(pending.get(key));
    pending.set(
      key,
      setTimeout(() => {
        pending.delete(key);
        const v = input.value.trim();
        if (f === "text" && !v) return;
        const t = findTask(id);
        if (t && (t[f] || "") === v) return;
        K.store.updateIn(col(), id, { [f]: v });
      }, delay)
    );
  }

  K.registerPage({
    id: "tasks",
    title: "המשימות שלי",
    icon: "list",
    order: 30,
    collections: () => [col()],
    render,
    update,
    badge: () => K.myTasks().filter((t) => !t.done && t.due && t.due <= K.today()).length,
  });
})(window.K);
