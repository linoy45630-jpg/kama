/* עמוד: תיעודים – העלאת קבצים מכל סוג, עם תאריך, קישור לאירוע בלוח השנה ושיוך לפלגה / צוות */
(function (K) {
  "use strict";
  const COL = "docs";
  const list = () => K.state[COL] || [];
  const MAX_MB = 25;
  const UI_KEY = "kama.ui.docs";
  const ui = Object.assign({ org: "" }, JSON.parse(localStorage.getItem(UI_KEY) || "{}"));
  ui.q = "";
  const saveUi = () => localStorage.setItem(UI_KEY, JSON.stringify({ org: ui.org }));
  let root;

  /* ---------- סוגי קבצים ---------- */
  const ext = (name) => (String(name).match(/\.([a-z0-9]+)$/i) || [, ""])[1].toLowerCase();
  function kindOf(f) {
    const e = ext(f.name);
    const t = f.type || "";
    if (t.startsWith("image/") || ["jpg", "jpeg", "png", "gif", "webp", "heic", "heif", "bmp"].includes(e)) return "image";
    if (t === "application/pdf" || e === "pdf") return "pdf";
    if (["xls", "xlsx", "csv", "ods"].includes(e)) return "excel";
    if (["doc", "docx", "odt", "rtf"].includes(e)) return "word";
    if (["ppt", "pptx", "odp"].includes(e)) return "ppt";
    if (t.startsWith("video/") || ["mp4", "mov", "avi", "mkv"].includes(e)) return "video";
    if (t.startsWith("audio/") || ["mp3", "m4a", "wav", "ogg"].includes(e)) return "audio";
    if (t.startsWith("text/") || ["txt", "md"].includes(e)) return "text";
    return "file";
  }
  const KIND = {
    image: ["תמונה", "#7a5cc2"],
    pdf: ["PDF", "#c8382f"],
    excel: ["Excel", "#1d7a44"],
    word: ["Word", "#2b5fb4"],
    ppt: ["PowerPoint", "#c8551f"],
    video: ["וידאו", "#6b4a8a"],
    audio: ["שמע", "#4a6b8a"],
    text: ["טקסט", "#5b6670"],
    file: ["קובץ", "#5b6670"],
  };
  const fmtSize = (b) => (b >= 1048576 ? (b / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1024)) + " KB");
  const badge = (f) => `<span class="fk" style="--fk:${KIND[kindOf(f)][1]}">${ext(f.name).toUpperCase().slice(0, 4) || "FILE"}</span>`;

  /* ---------- תמונות: דחיסה ותמונה ממוזערת ---------- */
  async function loadImage(file) {
    if (window.createImageBitmap) {
      try {
        return await createImageBitmap(file, { imageOrientation: "from-image" });
      } catch (e) {}
    }
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = rej;
      img.src = URL.createObjectURL(file);
    });
  }
  function toJpeg(img, max, q) {
    const w = img.width,
      h = img.height;
    const s = Math.min(1, max / Math.max(w, h));
    const c = document.createElement("canvas");
    c.width = Math.round(w * s);
    c.height = Math.round(h * s);
    const g = c.getContext("2d");
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    return c;
  }
  async function prepareImage(file, compress) {
    try {
      const img = await loadImage(file);
      const thumb = toJpeg(img, 360, 0.72).toDataURL("image/jpeg", 0.72);
      let out = file;
      if (compress && file.size > 1.2 * 1048576 && !/gif/i.test(file.type)) {
        const blob = await new Promise((r) => toJpeg(img, 2400, 0.85).toBlob(r, "image/jpeg", 0.85));
        if (blob && blob.size < file.size) out = new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
      }
      return { file: out, thumb };
    } catch (e) {
      return { file, thumb: "" }; // פורמט שהדפדפן לא מצליח לפתוח (למשל HEIC) – נשמר כמו שהוא
    }
  }

  /* ---------- סינון ---------- */
  function filtered() {
    const q = ui.q.trim().toLowerCase();
    const evs = K.state.events || [];
    return list()
      .filter((d) => !ui.org || K.orgRefsIn(d.orgs, ui.org, true))
      .filter((d) => {
        if (!q) return true;
        const ev = evs.find((e) => e.id === d.eventId);
        return [d.title, d.notes, ev && ev.title, K.orgRefsLabel(d.orgs), ...(d.files || []).map((f) => f.name)].join(" ").toLowerCase().includes(q);
      })
      .sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.createdAt || 0) - (a.createdAt || 0));
  }

  /* ---------- רינדור ---------- */
  function render(el) {
    root = el;
    el.innerHTML = `
      <div class="page-head">
        <div><h1>תיעודים</h1><p class="sub" id="dc-sub"></p></div>
        <div class="head-actions">${K.canEdit() ? `<button class="btn primary" data-act="new">${K.icon("upload", 18)}<span>תיעוד חדש</span></button>` : ""}</div>
      </div>
      <div class="toolbar">
        <label class="search">${K.icon("search", 18)}<input type="search" id="dc-q" placeholder="חיפוש בכותרות, הערות, אירועים ושמות קבצים…" autocomplete="off"></label>
        <span id="dc-org-wrap"></span>
      </div>
      <div id="dc-list"></div>
      ${K.canEdit() ? `<button class="fab" data-act="new" aria-label="תיעוד חדש">${K.icon("plus", 26)}</button>` : ""}`;
    const q = el.querySelector("#dc-q");
    q.oninput = K.debounce(() => {
      ui.q = q.value;
      renderList();
    }, 120);
    el.addEventListener("click", onClick);
    el.addEventListener("change", (e) => {
      if (e.target.id === "dc-org") {
        ui.org = e.target.value;
        saveUi();
        renderList();
      }
    });
    update();
  }

  function update() {
    if (!root || !root.isConnected) return;
    root.querySelector("#dc-org-wrap").innerHTML = K.orgSelectHtml('id="dc-org" aria-label="שיוך"', ui.org, { emptyLabel: "כל השיוכים" });
    renderList();
  }

  function cardHtml(d) {
    const ev = (K.state.events || []).find((e) => e.id === d.eventId);
    const files = d.files || [];
    const imgs = files.filter((f) => f.thumb);
    const others = files.filter((f) => !f.thumb);
    return `<article class="dc" data-doc="${K.esc(d.id)}">
      ${imgs.length ? `<div class="dc-thumbs n${Math.min(imgs.length, 3)}">${imgs.slice(0, 3).map((f, i) => `<img src="${f.thumb}" alt="" loading="lazy">${i === 2 && imgs.length > 3 ? `<span class="dc-more">+${imgs.length - 3}</span>` : ""}`).join("")}</div>` : ""}
      <div class="dc-body">
        <div class="dc-top"><span class="dc-date">${d.date ? K.fmtDate(d.date, true) : ""}</span>${files.length ? `<span class="dc-count">${K.icon("file", 13)} ${files.length}</span>` : ""}</div>
        <h3>${K.esc(d.title || (ev ? ev.title : "ללא כותרת"))}</h3>
        ${d.notes ? `<p class="dc-notes">${K.esc(d.notes)}</p>` : ""}
        ${others.length ? `<div class="dc-files">${others.slice(0, 4).map((f) => `<span class="dc-file">${badge(f)}<span>${K.esc(f.name)}</span></span>`).join("")}${others.length > 4 ? `<span class="muted small">ועוד ${others.length - 4}</span>` : ""}</div>` : ""}
        <div class="dc-meta">
          ${ev ? `<span class="tag sc sc-${ev.scope || "unit"}">${K.icon("calendar", 12)} ${K.esc(ev.title)}</span>` : ""}
          ${(d.orgs || []).map((r) => `<span class="tag">${K.esc(K.orgRefLabel(r))}</span>`).join("")}
        </div>
      </div>
    </article>`;
  }

  function renderList() {
    const items = filtered();
    const all = list();
    const nFiles = all.reduce((n, d) => n + (d.files || []).length, 0);
    const bytes = all.reduce((n, d) => n + (d.files || []).reduce((m, f) => m + (f.size || 0), 0), 0);
    root.querySelector("#dc-sub").textContent = `${all.length} תיעודים · ${nFiles} קבצים` + (bytes ? ` · ${fmtSize(bytes)}` : "");
    const box = root.querySelector("#dc-list");
    if (!items.length) {
      box.innerHTML = `<div class="empty">${K.icon("upload", 40)}<h3>${all.length ? "לא נמצאו תיעודים" : "עוד אין תיעודים"}</h3>
        <p>${all.length ? "נסי לשנות את החיפוש או את השיוך." : "אפשר להעלות תמונות, מסמכים, מצגות וקבצי אקסל, ולקשר אותם לאירוע מהתוכנית השנתית."}</p>
        ${!all.length && K.canEdit() ? `<div class="row-btns"><button class="btn primary" data-act="new">${K.icon("upload", 18)}תיעוד חדש</button></div>` : ""}</div>`;
      return;
    }
    const groups = {};
    items.forEach((d) => (groups[(d.date || "").slice(0, 7) || "—"] = groups[(d.date || "").slice(0, 7) || "—"] || []).push(d));
    const MONTHS = ["ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"];
    box.innerHTML = Object.keys(groups)
      .sort()
      .reverse()
      .map((m) => {
        const title = m === "—" ? "ללא תאריך" : `${MONTHS[+m.slice(5, 7) - 1]} ${m.slice(0, 4)}`;
        return `<h2 class="list-month">${title}</h2><div class="dc-grid">${groups[m].map(cardHtml).join("")}</div>`;
      })
      .join("");
  }

  function onClick(e) {
    const a = e.target.closest("[data-act]");
    if (a && a.dataset.act === "new") return openEditor(null);
    const c = e.target.closest("[data-doc]");
    if (c) openDetails(c.dataset.doc);
  }

  /* ---------- פתיחת קובץ ---------- */
  async function openFile(f, mode = "open") {
    const k = kindOf(f);
    // חלון חדש נפתח מיד (לפני ההורדה מהשרת), אחרת הדפדפן חוסם אותו
    const win = mode === "open" && (k === "pdf" || k === "text" || k === "video" || k === "audio") ? window.open("", "_blank") : null;
    K.toast("טוען את הקובץ…");
    try {
      const blob = await K.store.getFileBlob(f);
      if (mode === "open" && k === "image") return lightbox(blob, f);
      if (win) {
        const u = URL.createObjectURL(blob);
        win.location.href = u;
        setTimeout(() => URL.revokeObjectURL(u), 120000);
        return;
      }
      K.download(blob, f.name);
    } catch (err) {
      if (win) win.close();
      K.toast("לא ניתן לפתוח את הקובץ: " + (err.message || err), "error");
    }
  }
  function lightbox(blob, f) {
    const url = URL.createObjectURL(blob);
    setTimeout(() => URL.revokeObjectURL(url), 600000);
    K.modal({
      title: f.name,
      wide: true,
      body: `<div class="lb"><img src="${url}" alt="${K.esc(f.name)}"></div>`,
      footer: `<span class="muted small">${fmtSize(f.size)}</span><span class="grow"></span><button class="btn ghost" data-dl>${K.icon("download", 18)}הורדה</button>`,
      onMount: (el) => (el.querySelector("[data-dl]").onclick = () => K.download(blob, f.name)),
    });
  }

  /* ---------- תצוגת תיעוד ---------- */
  function openDetails(id) {
    const d = list().find((x) => x.id === id);
    if (!d) return;
    const ev = (K.state.events || []).find((e) => e.id === d.eventId);
    const ro = !K.canEdit();
    const files = d.files || [];
    K.modal({
      title: d.title || (ev ? ev.title : "תיעוד"),
      wide: true,
      body: `
        <dl class="ed-facts">
          <dt>${K.icon("calendar", 16)} תאריך</dt><dd>${d.date ? K.fmtDate(d.date, true) : "—"}</dd>
          ${ev ? `<dt>${K.icon("calendar", 16)} אירוע</dt><dd><button class="link" data-ev="${K.esc(ev.id)}">${K.esc(ev.title)}</button> <span class="muted small">${K.esc(K.eventWhen(ev))}</span></dd>` : ""}
          ${(d.orgs || []).length ? `<dt>${K.icon("users", 16)} שיוך</dt><dd>${K.esc(K.orgRefsLabel(d.orgs))}</dd>` : ""}
        </dl>
        ${d.notes ? `<section class="ed-sec"><h3>הערות</h3><p class="pre">${K.esc(d.notes)}</p></section>` : ""}
        <section class="ed-sec"><h3>קבצים <span class="count">${files.length}</span></h3>
          ${
            files.length
              ? `<div class="dc-flist">${files
                  .map(
                    (f, i) => `<div class="dc-frow">
                      ${f.thumb ? `<img class="dc-fthumb" src="${f.thumb}" alt="" data-open-file="${i}">` : `<span class="dc-ficon" data-open-file="${i}">${badge(f)}</span>`}
                      <button class="dc-fname" data-open-file="${i}"><b>${K.esc(f.name)}</b><small>${KIND[kindOf(f)][0]} · ${fmtSize(f.size)}</small></button>
                      <button class="icon-btn sm" data-dl-file="${i}" aria-label="הורדה">${K.icon("download", 16)}</button>
                    </div>`
                  )
                  .join("")}</div>`
              : `<p class="panel-empty">אין קבצים</p>`
          }
        </section>
        ${d.updatedAt ? `<p class="meta-line">עודכן ${new Date(d.updatedAt).toLocaleString("he-IL", { dateStyle: "short", timeStyle: "short" })}${d.updatedBy ? " · " + K.esc(d.updatedBy) : ""}</p>` : ""}`,
      footer: ro
        ? `<span class="grow"></span><button class="btn ghost" data-x>סגירה</button>`
        : `<button class="btn danger-ghost" data-del>${K.icon("trash", 18)}מחיקה</button><span class="grow"></span><button class="btn primary" data-edit>${K.icon("edit", 18)}עריכה / הוספת קבצים</button>`,
      onMount: (el, api) => {
        el.addEventListener("click", async (e) => {
          const o = e.target.closest("[data-open-file]");
          if (o) return openFile(files[+o.dataset.openFile], "open");
          const dl = e.target.closest("[data-dl-file]");
          if (dl) return openFile(files[+dl.dataset.dlFile], "download");
          const evb = e.target.closest("[data-ev]");
          if (evb) {
            api.close(true);
            return K.openEvent(evb.dataset.ev);
          }
          if (e.target.closest("[data-x]")) return api.close();
          if (e.target.closest("[data-edit]")) {
            api.close(true);
            return openEditor(d);
          }
          if (e.target.closest("[data-del]")) {
            if (!(await K.confirm(`למחוק את התיעוד ואת ${files.length} הקבצים שבו? אי אפשר לבטל.`, { okText: "מחיקה", danger: true, title: "מחיקת תיעוד" }))) return;
            api.close(true);
            try {
              for (const f of files) await K.store.deleteFile(f);
              K.store.removeFrom(COL, d.id);
              K.toast("התיעוד נמחק");
            } catch (err) {
              K.onStoreError(err);
            }
          }
        });
      },
    });
  }
  K.openDoc = openDetails;

  /* ---------- יצירה / עריכה ---------- */
  function eventOptions(selected, aroundDate) {
    const evs = (K.state.events || []).slice().sort((a, b) => K.eventSpan(a)[0].localeCompare(K.eventSpan(b)[0]));
    const d = aroundDate || K.today();
    // אירועים שעברו (הכי רלוונטיים לתיעוד) קודם, הקרובים לתאריך ראשונים
    const past = evs.filter((e) => K.eventSpan(e)[0] <= d).reverse();
    const future = evs.filter((e) => K.eventSpan(e)[0] > d);
    const opt = (e) => `<option value="${K.esc(e.id)}" ${e.id === selected ? "selected" : ""}>${K.esc(e.title)} · ${K.esc(K.eventWhen(e))}</option>`;
    return `<option value="">ללא קישור לאירוע</option>${past.length ? `<optgroup label="אירועים שהתקיימו">${past.map(opt).join("")}</optgroup>` : ""}${future.length ? `<optgroup label="אירועים עתידיים">${future.map(opt).join("")}</optgroup>` : ""}`;
  }

  function openEditor(d, preset = {}) {
    if (!K.canEdit()) return;
    const isNew = !d;
    d = d ? JSON.parse(JSON.stringify(d)) : { date: K.today(), orgs: [], files: [], ...preset };
    if (isNew && preset.eventId) {
      const ev = (K.state.events || []).find((e) => e.id === preset.eventId);
      if (ev) {
        d.orgs = d.orgs && d.orgs.length ? d.orgs : K.eventRefs(ev);
        if (!preset.date && ev.timeType !== "month") d.date = K.eventSpan(ev)[0] <= K.today() ? K.eventSpan(ev)[0] : K.today();
      }
    }
    const keep = (d.files || []).slice(); // קבצים קיימים
    const removed = [];
    let queue = []; // קבצים חדשים להעלאה
    let busy = false;
    let dirty = false;

    const fileRows = () =>
      keep.map((f, i) => `<div class="up-row">${f.thumb ? `<img src="${f.thumb}" alt="">` : badge(f)}<span class="up-name">${K.esc(f.name)}</span><small>${fmtSize(f.size)}</small><button type="button" class="icon-btn sm" data-rm-old="${i}" aria-label="הסרה">${K.icon("x", 15)}</button></div>`).join("") +
      queue
        .map(
          (q, i) => `<div class="up-row new ${q.err ? "err" : ""} ${busy ? "uploading" : ""}">${q.preview ? `<img src="${q.preview}" alt="">` : badge(q.file)}<span class="up-name">${K.esc(q.file.name)}</span>
          <small>${q.err ? K.esc(q.err) : fmtSize(q.file.size)}</small>
          <span class="up-bar"><i style="width:${Math.round((q.progress || 0) * 100)}%"></i></span>
          ${busy ? "" : `<button type="button" class="icon-btn sm" data-rm-new="${i}" aria-label="הסרה">${K.icon("x", 15)}</button>`}</div>`
        )
        .join("");

    K.modal({
      title: isNew ? "תיעוד חדש" : "עריכת תיעוד",
      wide: true,
      body: `<form id="dc-form" class="ev-form" novalidate>
        <div class="form-grid">
          <div class="field full"><label for="dc-title">כותרת</label><input id="dc-title" name="title" type="text" value="${K.esc(d.title || "")}" placeholder="לדוגמה: תמונות מהאימון, סיכום כנס" autocomplete="off"></div>
          <div class="field"><label>תאריך</label><input type="date" name="date" value="${K.esc(d.date || "")}"></div>
          <div class="field" style="grid-column: span 2"><label>קישור לאירוע מהתוכנית השנתית</label><select name="eventId">${eventOptions(d.eventId, d.date)}</select></div>
        </div>
        <section class="fs"><h3>${K.icon("users", 17)} שיוך</h3>${K.orgMultiHtml("dorgs", d.orgs || [])}</section>
        <section class="fs"><h3>${K.icon("file", 17)} קבצים</h3>
          <label class="drop" id="dc-drop">
            <input type="file" multiple id="dc-files" hidden>
            ${K.icon("upload", 26)}<b>גררי קבצים לכאן או לחצי לבחירה</b>
            <span class="muted small">תמונות, PDF, Word, Excel, PowerPoint וכל סוג אחר · עד ${MAX_MB}MB לקובץ</span>
          </label>
          <label class="check-line"><input type="checkbox" id="dc-compress" checked> הקטנת תמונות גדולות לפני ההעלאה (חוסך מקום, איכות טובה לצפייה)</label>
          <div class="up-list" id="dc-uplist">${fileRows()}</div>
        </section>
        <div class="field full"><label>הערות / תיאור</label><textarea name="notes" rows="4" placeholder="טקסט חופשי: מה היה, סיכום, נקודות לשימור ולשיפור…">${K.esc(d.notes || "")}</textarea></div>
      </form>`,
      footer: `<span class="muted small" id="dc-status"></span><span class="grow"></span><button class="btn ghost" data-cancel>ביטול</button><button class="btn primary" data-save>${K.icon("check", 18)}שמירה</button>`,
      beforeClose: async () => {
        if (busy) {
          K.toast("ההעלאה עדיין בתהליך", "error");
          return false;
        }
        return !dirty || (await K.confirm("יש שינויים שלא נשמרו. לסגור בלי לשמור?", { okText: "סגירה בלי שמירה", danger: true }));
      },
      onMount: (el, api) => {
        const form = el.querySelector("#dc-form");
        const upl = el.querySelector("#dc-uplist");
        const status = el.querySelector("#dc-status");
        const redraw = () => (upl.innerHTML = fileRows());
        form.addEventListener("input", () => (dirty = true));
        form.addEventListener("change", (e) => {
          dirty = true;
          // בחירת אירוע: משלימה שיוך ותאריך אם עוד לא נבחרו
          if (e.target.name === "eventId" && e.target.value) {
            const ev = (K.state.events || []).find((x) => x.id === e.target.value);
            if (ev && !K.orgMultiValue(form, "dorgs").length) K.eventRefs(ev).forEach((r) => form.querySelectorAll(`[name="dorgs"][value="${CSS.escape(r)}"]`).forEach((i) => (i.checked = true)));
            if (ev && isNew && ev.timeType !== "month" && K.eventSpan(ev)[0] <= K.today()) form.elements.date.value = K.eventSpan(ev)[0];
          }
        });
        const addFiles = async (files) => {
          const compress = el.querySelector("#dc-compress").checked;
          for (const f of files) {
            const q = { file: f, progress: 0 };
            if (f.size > MAX_MB * 1048576 && kindOf(f) !== "image") q.err = `גדול מ-${MAX_MB}MB`;
            queue.push(q);
            redraw();
            if (kindOf(f) === "image") {
              const r = await prepareImage(f, compress);
              q.file = r.file;
              q.thumb = r.thumb;
              q.preview = r.thumb;
              if (q.file.size > MAX_MB * 1048576) q.err = `גדול מ-${MAX_MB}MB`;
              redraw();
            }
          }
          dirty = true;
        };
        const input = el.querySelector("#dc-files");
        input.onchange = () => {
          addFiles([...input.files]);
          input.value = "";
        };
        const drop = el.querySelector("#dc-drop");
        ["dragenter", "dragover"].forEach((t) =>
          drop.addEventListener(t, (e) => {
            e.preventDefault();
            drop.classList.add("over");
          })
        );
        ["dragleave", "drop"].forEach((t) => drop.addEventListener(t, () => drop.classList.remove("over")));
        drop.addEventListener("drop", (e) => {
          e.preventDefault();
          if (e.dataTransfer.files.length) addFiles([...e.dataTransfer.files]);
        });
        upl.addEventListener("click", (e) => {
          const o = e.target.closest("[data-rm-old]");
          if (o) {
            removed.push(keep.splice(+o.dataset.rmOld, 1)[0]);
            dirty = true;
            redraw();
          }
          const n = e.target.closest("[data-rm-new]");
          if (n) {
            queue.splice(+n.dataset.rmNew, 1);
            redraw();
          }
        });
        el.querySelector("[data-cancel]").onclick = () => api.close();
        el.querySelector("[data-save]").onclick = async () => {
          if (busy) return;
          const g = (n) => (form.elements[n].value || "").trim();
          const good = queue.filter((q) => !q.err);
          if (!g("title") && !g("eventId") && !keep.length && !good.length && !g("notes")) return K.toast("צריך כותרת, קובץ או הערה", "error");
          busy = true;
          el.querySelector("[data-save]").disabled = true;
          redraw();
          const uploaded = [];
          try {
            for (let i = 0; i < good.length; i++) {
              const q = good[i];
              status.textContent = `מעלה ${i + 1} מתוך ${good.length}…`;
              const meta = await K.store.putFile(q.file, (p) => {
                q.progress = p;
                redraw();
              });
              if (q.thumb) meta.thumb = q.thumb;
              uploaded.push(meta);
            }
            const data = {
              title: g("title"),
              date: g("date"),
              eventId: g("eventId"),
              orgs: K.orgMultiValue(form, "dorgs"),
              notes: g("notes"),
              files: [...keep, ...uploaded],
            };
            if (isNew) await K.store.addTo(COL, data);
            else await K.store.updateIn(COL, d.id, data);
            for (const f of removed) K.store.deleteFile(f).catch(() => {});
            busy = false;
            dirty = false;
            api.close(true);
            K.toast(isNew ? "התיעוד נשמר" : "השינויים נשמרו", "ok");
          } catch (err) {
            busy = false;
            el.querySelector("[data-save]").disabled = false;
            status.textContent = "";
            // קבצים שכבר עלו לפני התקלה – לא להשאיר שאריות
            uploaded.forEach((m) => K.store.deleteFile(m).catch(() => {}));
            redraw();
            K.onStoreError(err);
          }
        };
      },
    });
  }
  K.newDoc = (preset) => openEditor(null, preset || {});

  K.registerPage({ id: "docs", title: "תיעודים", icon: "image", order: 38, collections: [COL], render, update });
})(window.K);
