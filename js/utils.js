window.K = window.K || {};
(function (K) {
  "use strict";

  K.esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* ---------- תאריכים (YYYY-MM-DD לפי שעון מקומי) ---------- */
  K.pad = (n) => String(n).padStart(2, "0");
  K.iso = (d) => `${d.getFullYear()}-${K.pad(d.getMonth() + 1)}-${K.pad(d.getDate())}`;
  K.today = () => K.iso(new Date());
  K.parseISO = (s) => {
    const [y, m, d] = String(s).split("-").map(Number);
    return new Date(y, m - 1, d);
  };
  K.addDays = (iso, n) => {
    const d = iso ? K.parseISO(iso) : new Date();
    d.setDate(d.getDate() + n);
    return K.iso(d);
  };
  K.DAYS = ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳", "ש׳"];
  K.DAYS_FULL = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];
  K.fmtDate = (iso, withDay) => {
    if (!iso) return "";
    const d = K.parseISO(iso);
    if (isNaN(d)) return iso;
    const s = `${K.pad(d.getDate())}/${K.pad(d.getMonth() + 1)}/${String(d.getFullYear()).slice(2)}`;
    return withDay ? `${K.DAYS[d.getDay()]} ${s}` : s;
  };
  K.daysDiff = (iso) => Math.round((K.parseISO(iso) - K.parseISO(K.today())) / 864e5);
  K.relDay = (iso) => {
    if (!iso) return "";
    const n = K.daysDiff(iso);
    if (n === 0) return "היום";
    if (n === 1) return "מחר";
    if (n === -1) return "אתמול";
    if (n === 2) return "מחרתיים";
    return n > 0 ? `בעוד ${n} ימים` : `לפני ${-n} ימים`;
  };
  K.nextWeekday = (dow) => {
    const d = new Date();
    let add = (dow - d.getDay() + 7) % 7;
    if (add === 0) add = 7;
    d.setDate(d.getDate() + add);
    return K.iso(d);
  };
  K.longDate = (d = new Date()) =>
    `יום ${K.DAYS_FULL[d.getDay()]}, ${d.getDate()} ב${["ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"][d.getMonth()]} ${d.getFullYear()}`;

  /* ---------- רישום עמודים (כל קובץ ב-js/pages נרשם כאן) ---------- */
  K.pages = [];
  K.registerPage = (p) => {
    K.pages.push(p);
    K.pages.sort((a, b) => (a.order || 0) - (b.order || 0));
  };
  K.state = { pniyot: [], settings: {} };

  /** מקף טווח שנשאר בסדר עברי גם בין מספרים (13:00–15:00, 9.12–11.12) */
  K.DASH = "\u200F–\u200F";

  K.uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  /* ---------- טלפונים ---------- */
  K.normPhone = (s) => {
    let d = String(s || "").replace(/[^\d+]/g, "");
    if (!d) return "";
    if (d.startsWith("+")) return d;
    if (d.startsWith("00")) return "+" + d.slice(2);
    if (d.startsWith("972")) return "+" + d;
    if (d.startsWith("0")) return "+972" + d.slice(1);
    return "+972" + d;
  };
  K.prettyPhone = (s) => {
    const p = K.normPhone(s);
    if (p.startsWith("+972") && p.length === 13) return "0" + p.slice(4, 6) + "-" + p.slice(6);
    return s || "";
  };
  K.waLink = (phone) => "https://wa.me/" + K.normPhone(phone).replace("+", "");
  K.telLink = (phone) => "tel:" + K.normPhone(phone);

  K.debounce = (fn, ms = 200) => {
    let t;
    return (...a) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...a), ms);
    };
  };

  K.download = (blob, filename) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 1500);
  };

  /* ---------- אייקונים ---------- */
  const P = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h5v-6h4v6h5V9.5"/>',
    inbox: '<path d="M4 4h16v16H4z"/><path d="M4 13h4l1.5 3h5L16 13h4"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    download: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
    upload: '<path d="M12 15V3"/><path d="m7 8 5-5 5 5"/><path d="M5 21h14"/>',
    phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
    chat: '<path d="M21 11.5a8.4 8.4 0 0 1-12.3 7.5L3 21l2-5.6A8.4 8.4 0 1 1 21 11.5z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    alert: '<path d="M12 3 2 21h20L12 3z"/><path d="M12 10v5M12 18h.01"/>',
    check: '<path d="m5 12 5 5L20 7"/>',
    up: '<path d="m6 15 6-6 6 6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    users: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0"/><path d="M16 3.5a4 4 0 0 1 0 9M22 21a7 7 0 0 0-4-6.3"/>',
    file: '<path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4"/>',
    arrow: '<path d="M15 6l-6 6 6 6"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="m3.5 6 1.2 1.2L7 5M3.5 12l1.2 1.2L7 11M3.5 18l1.2 1.2L7 17"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 6.5 8.5 6.5 8.5-6.5"/>',
    more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
    grip: '<circle cx="9" cy="6" r="1.3"/><circle cx="15" cy="6" r="1.3"/><circle cx="9" cy="12" r="1.3"/><circle cx="15" cy="12" r="1.3"/><circle cx="9" cy="18" r="1.3"/><circle cx="15" cy="18" r="1.3"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    calendar: '<rect x="3" y="4.5" width="18" height="16.5" rx="2"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
    video: '<rect x="2.5" y="6" width="13" height="12" rx="2"/><path d="m15.5 10.5 6-3.5v10l-6-3.5"/>',
    pin: '<path d="M12 21s-7-6.1-7-11.5a7 7 0 0 1 14 0C19 14.9 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
    edit: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  };
  K.icon = (name, size = 20) =>
    `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ""}</svg>`;

  /* ---------- גרירה לשינוי סדר (עכבר ומגע) ---------- */
  K.sortable = (container, { item, handle = ".drag-h", onEnd }) => {
    if (container._sortable) return;
    container._sortable = true;
    container.addEventListener("pointerdown", (e) => {
      const h = e.target.closest(handle);
      if (!h || e.button > 0) return;
      const el = h.closest(item);
      if (!el || el.parentElement !== container) return;
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const offset = e.clientY - rect.top;
      const ph = document.createElement(el.tagName);
      ph.className = "drag-ph";
      ph.style.height = rect.height + "px";
      el.before(ph);
      Object.assign(el.style, { position: "fixed", left: rect.left + "px", top: rect.top + "px", width: rect.width + "px", zIndex: 1000, pointerEvents: "none" });
      el.classList.add("dragging");
      const scroller = container.closest(".modal-body") || document.scrollingElement;
      let lastY = e.clientY;
      let raf;
      const autoscroll = () => {
        const r = scroller === document.scrollingElement ? { top: 0, bottom: innerHeight } : scroller.getBoundingClientRect();
        const d = lastY < r.top + 50 ? -10 : lastY > r.bottom - 50 ? 10 : 0;
        if (d) {
          scroller.scrollTop += d;
          place(lastY);
        }
        raf = requestAnimationFrame(autoscroll);
      };
      const place = (y) => {
        el.style.top = y - offset + "px";
        const sibs = [...container.children].filter((c) => c !== el && c !== ph);
        const next = sibs.find((c) => {
          const b = c.getBoundingClientRect();
          return y < b.top + b.height / 2;
        });
        next ? next.before(ph) : container.appendChild(ph);
      };
      const move = (ev) => {
        lastY = ev.clientY;
        place(ev.clientY);
      };
      const up = () => {
        cancelAnimationFrame(raf);
        document.removeEventListener("pointermove", move);
        document.removeEventListener("pointerup", up);
        document.removeEventListener("pointercancel", up);
        ph.replaceWith(el);
        el.removeAttribute("style");
        el.classList.remove("dragging");
        onEnd && onEnd();
      };
      document.addEventListener("pointermove", move);
      document.addEventListener("pointerup", up);
      document.addEventListener("pointercancel", up);
      raf = requestAnimationFrame(autoscroll);
    });
  };

  /* ---------- טוסט ---------- */
  K.toast = (msg, type = "") => {
    const root = document.getElementById("toast");
    const el = document.createElement("div");
    el.className = "toast-item " + type;
    el.textContent = msg;
    root.appendChild(el);
    requestAnimationFrame(() => el.classList.add("show"));
    setTimeout(() => {
      el.classList.remove("show");
      setTimeout(() => el.remove(), 300);
    }, 2800);
  };

  /* ---------- חלון (מודאל) ---------- */
  K.modal = ({ title, body, footer = "", wide = false, onMount, beforeClose }) => {
    const root = document.getElementById("modal-root");
    const wrap = document.createElement("div");
    wrap.className = "modal-wrap";
    wrap.innerHTML = `
      <div class="modal-backdrop"></div>
      <div class="modal ${wide ? "wide" : ""}" role="dialog" aria-modal="true">
        <div class="modal-head">
          <h2>${K.esc(title)}</h2>
          <button class="icon-btn" data-close aria-label="סגירה">${K.icon("x")}</button>
        </div>
        <div class="modal-body">${body}</div>
        ${footer ? `<div class="modal-foot">${footer}</div>` : ""}
      </div>`;
    root.appendChild(wrap);
    document.body.classList.add("no-scroll");
    requestAnimationFrame(() => wrap.classList.add("open"));
    const api = {
      el: wrap.querySelector(".modal"),
      close: async (force) => {
        if (!force && beforeClose && !(await beforeClose())) return;
        document.removeEventListener("keydown", onKey);
        wrap.classList.remove("open");
        setTimeout(() => {
          wrap.remove();
          if (!root.children.length) document.body.classList.remove("no-scroll");
        }, 200);
      },
    };
    const onKey = (e) => {
      if (e.key === "Escape" && root.lastElementChild === wrap) api.close();
    };
    document.addEventListener("keydown", onKey);
    wrap.querySelector("[data-close]").onclick = () => api.close();
    wrap.querySelector(".modal-backdrop").onclick = () => api.close();
    onMount && onMount(api.el, api);
    return api;
  };

  K.confirm = (msg, { title = "אישור", okText = "אישור", danger = false } = {}) =>
    new Promise((resolve) => {
      let done = false;
      const m = K.modal({
        title,
        body: `<p class="confirm-text">${K.esc(msg)}</p>`,
        footer: `<button class="btn ghost" data-no>ביטול</button><button class="btn ${danger ? "danger" : "primary"}" data-yes>${K.esc(okText)}</button>`,
        beforeClose: () => {
          if (!done) resolve(false);
          return true;
        },
        onMount: (el, api) => {
          el.querySelector("[data-no]").onclick = () => api.close();
          el.querySelector("[data-yes]").onclick = () => {
            done = true;
            resolve(true);
            api.close(true);
          };
          setTimeout(() => el.querySelector("[data-yes]").focus(), 50);
        },
      });
    });
})(window.K);
