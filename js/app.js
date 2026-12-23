/* מעטפת האתר: ניווט, התחברות, טעינת נתונים */
(function (K) {
  "use strict";
  const app = document.getElementById("app");
  let current = null;
  let unsubs = [];
  let loginMsg = "";
  let timersStarted = false;

  /* ---------------- מעטפת ---------------- */
  function shellHtml() {
    const links = K.pages
      .map(
        (p) =>
          `<a href="#/${p.id}" data-page="${p.id}">${K.icon(p.icon, 21)}<span>${p.title}</span><b class="nav-badge" data-badge="${p.id}" hidden></b></a>`
      )
      .join("");
    const cloud = K.store.mode === "cloud";
    return `
      <div class="shell">
        <aside class="sidebar">
          <div class="brand"><div class="logo">קמ״ה</div><div><b>מערכת קמ״ה</b><small>ניהול התחום</small></div></div>
          <nav class="nav">${links}</nav>
          <div class="side-foot">
            ${cloud ? `<span class="role-slot"></span><span class="sync-dot" id="sync-dot"></span><span>${K.esc(K.store.userLabel())}</span>` : `<span class="local-pill">מצב מקומי</span>`}
          </div>
        </aside>
        <header class="topbar">
          <div class="brand"><div class="logo sm">קמ״ה</div><b id="top-title"></b></div>
          ${cloud ? `<span class="top-right"><span class="role-slot"></span><span class="sync-dot" id="sync-dot-m"></span></span>` : `<span class="local-pill">מקומי</span>`}
        </header>
        <main id="main"></main>
        <nav class="tabbar">${tabbarHtml()}</nav>
      </div>`;
  }

  /* בטלפון: 4 עמודים ראשונים בסרגל התחתון, והשאר תחת "עוד" */
  const TABS = 4;
  function tabbarHtml() {
    const link = (p) => `<a href="#/${p.id}" data-page="${p.id}">${K.icon(p.icon, 21)}<span>${p.title}</span><b class="nav-badge" data-badge="${p.id}" hidden></b></a>`;
    if (K.pages.length <= TABS + 1) return K.pages.map(link).join("");
    return (
      K.pages.slice(0, TABS).map(link).join("") +
      `<a href="#" data-more data-page-more>${K.icon("more", 21)}<span>עוד</span><b class="nav-badge" data-badge="__more" hidden></b></a>`
    );
  }
  function openMore() {
    const rest = K.pages.slice(TABS);
    K.modal({
      title: "עוד עמודים",
      body: `<nav class="more-list">${rest
        .map((p) => `<a href="#/${p.id}" data-more-link>${K.icon(p.icon, 22)}<span>${p.title}</span><b class="nav-badge" data-badge="${p.id}" ${p.badge && p.badge() ? "" : "hidden"}>${p.badge ? p.badge() : ""}</b></a>`)
        .join("")}</nav>`,
      onMount: (el, api) => el.querySelectorAll("[data-more-link]").forEach((a) => a.addEventListener("click", () => api.close(true))),
    });
  }
  document.addEventListener("click", (e) => {
    const m = e.target.closest("[data-more]");
    if (m) {
      e.preventDefault();
      openMore();
    }
  });

  function route() {
    const main = document.getElementById("main");
    if (!main) return;
    const id = location.hash.replace(/^#\/?/, "").split("?")[0] || "home";
    const page = K.pages.find((p) => p.id === id) || K.pages[0];
    document.querySelectorAll("[data-page]").forEach((a) => a.classList.toggle("active", a.dataset.page === page.id));
    document.querySelectorAll("[data-page-more]").forEach((a) => a.classList.toggle("active", K.pages.indexOf(page) >= TABS));
    document.getElementById("top-title").textContent = page.title;
    document.title = page.title + " · קמ״ה";
    // מעבר עמוד סוגר חלונות פתוחים
    const mr = document.getElementById("modal-root");
    if (mr && mr.children.length) {
      mr.innerHTML = "";
      document.body.classList.remove("no-scroll");
    }
    main.innerHTML = "";
    const el = document.createElement("div");
    el.className = "page page-" + page.id;
    main.appendChild(el);
    current = page;
    page.render(el);
    window.scrollTo(0, 0);
  }

  function refresh() {
    if (current && current.update) current.update();
    let more = 0;
    K.pages.forEach((p, i) => {
      if (p.badge && i >= TABS) more += p.badge() || 0;
      if (!p.badge) return;
      const n = p.badge();
      document.querySelectorAll(`[data-badge="${p.id}"]`).forEach((b) => {
        b.hidden = !n;
        b.textContent = n;
      });
    });
    document.querySelectorAll('[data-badge="__more"]').forEach((b) => {
      b.hidden = !more;
      b.textContent = more;
    });
  }
  K.refresh = refresh;

  function updateRoleSlots() {
    document.querySelectorAll(".role-slot").forEach((el) => {
      el.innerHTML = K.role === "viewer" ? `<span class="role-pill">צפייה בלבד</span>` : "";
    });
  }

  /** ניתוק משתמש שההרשאה שלו הוסרה */
  /** התנתקות מכוונת: יציאה מהחשבון וטעינה מחדש של הדף, כדי שלא יישאר שום מידע בזיכרון */
  K.logout = async () => {
    try {
      await K.store.signOut();
    } finally {
      location.replace(location.pathname);
    }
  };

  /** ניקוי הנתונים מהזיכרון כשהגישה נחסמת */
  function wipeState() {
    Object.keys(K.state).forEach((k) => (K.state[k] = Array.isArray(K.state[k]) ? [] : {}));
    K.access = null;
  }

  function kick() {
    wipeState();
    loginMsg = `ההרשאה של ${K.store.userLabel()} הוסרה או לא קיימת. אם זו טעות – פני למנהלת המערכת.`;
    K.store.signOut();
  }

  function startApp() {
    app.innerHTML = shellHtml();
    unsubs.forEach((u) => u && u());
    unsubs = [];
    let firstData = false;
    const cloud = K.store.mode === "cloud";
    K.role = cloud ? (K.store.isOwner() ? "owner" : "none") : "owner";
    updateRoleSlots();
    document.querySelectorAll(".sync-dot").forEach((d) => d.classList.toggle("off", !navigator.onLine));
    const onErr = (e) => {
      console.error(e);
      if (e.code === "permission-denied") {
        if (cloud && !K.store.isOwner()) return kick();
        K.toast("אין הרשאת גישה לנתונים", "error");
      }
    };
    if (cloud)
      unsubs.push(
        K.store.subscribeAccess((acc) => {
          K.access = acc;
          const r = K.computeRole(K.store, acc);
          if (r === "none") return kick();
          const changed = r !== K.role;
          K.role = r;
          updateRoleSlots();
          if (!firstData) return;
          if (changed) {
            K.toast(`ההרשאה שלך עודכנה: ${K.ROLE_LABEL[r]}`);
            route();
          }
          refresh();
        }, onErr)
      );
    // כל עמוד מצהיר על האוספים שלו (collections); נטענים כולם לפני הרינדור הראשון
    const cols = [...new Set(K.pages.flatMap((p) => (typeof p.collections === "function" ? p.collections() : p.collections || [])))];
    const loaded = new Set();
    cols.forEach((col) => {
      K.state[col] = K.state[col] || [];
      unsubs.push(
        K.store.subscribeCol(
          col,
          (list) => {
            K.state[col] = list;
            loaded.add(col);
            if (!firstData && loaded.size === cols.length) {
              firstData = true;
              route();
            }
            if (firstData) refresh();
          },
          onErr
        )
      );
    });
    unsubs.push(
      K.store.subscribeSettings((s) => {
        K.state.settings = s || {};
        if (firstData) refresh();
      }, onErr)
    );
    if (timersStarted) return;
    timersStarted = true;
    // מעבר יום (האתר פתוח לאורך זמן) – לרענן צבעים ומונים
    let day = K.today();
    setInterval(() => {
      if (K.today() !== day) {
        day = K.today();
        refresh();
      }
    }, 60000);
    const dot = () =>
      document.querySelectorAll(".sync-dot").forEach((d) => {
        d.classList.toggle("off", !navigator.onLine);
        d.title = navigator.onLine ? "מחובר ומסונכרן" : "אין חיבור – אל תסגרי את הדף עד שהחיבור יחזור, כדי שהשינויים יישמרו";
      });
    window.addEventListener("online", dot);
    window.addEventListener("offline", dot);
    dot();
  }

  /* ---------------- התחברות ---------------- */
  const AUTH_ERR = {
    "auth/invalid-phone-number": "מספר הטלפון לא תקין",
    "auth/missing-phone-number": "צריך להזין מספר טלפון",
    "auth/too-many-requests": "יותר מדי ניסיונות. נסי שוב בעוד כמה דקות",
    "auth/quota-exceeded": "הגעת למכסת ההודעות היומית. נסי מחר או התחברי עם Google",
    "auth/invalid-verification-code": "הקוד שגוי",
    "auth/code-expired": "תוקף הקוד פג. שלחי קוד חדש",
    "auth/billing-not-enabled": "שליחת SMS דורשת להפעיל את תוכנית Blaze בפרויקט Firebase (ראי README)",
    "auth/operation-not-allowed": "שיטת הכניסה הזו לא הופעלה ב-Firebase (ראי README)",
    "auth/unauthorized-domain": "כתובת האתר לא מאושרת ב-Firebase. יש להוסיף אותה ב-Authentication › Settings › Authorized domains",
    "auth/popup-closed-by-user": "חלון ההתחברות נסגר",
    "auth/cancelled-popup-request": "חלון ההתחברות נסגר",
    "auth/network-request-failed": "אין חיבור לאינטרנט",
    "auth/captcha-check-failed": "בדיקת האבטחה נכשלה. רענני את הדף ונסי שוב",
  };
  const errMsg = (e) => AUTH_ERR[e && e.code] || (e && e.message) || "משהו השתבש";

  function showLogin(message) {
    unsubs.forEach((u) => u && u());
    unsubs = [];
    current = null;
    const methods = (window.KAMA_CONFIG.authMethods || ["phone", "google"]).filter((m) => m === "phone" || m === "google");
    app.innerHTML = `
      <div class="login">
        <div class="login-card">
          <div class="logo lg">קמ״ה</div>
          <h1>כניסה למערכת קמ״ה</h1>
          <p class="sub">הכניסה מותרת רק לחשבונות שאושרו מראש</p>
          ${
            methods.includes("phone")
              ? `<form id="lg-phone" class="lg-step">
                  <label for="lg-ph">מספר טלפון</label>
                  <input id="lg-ph" type="tel" inputmode="tel" dir="ltr" placeholder="050-0000000" autocomplete="tel" required>
                  <button class="btn primary block" id="lg-send">שליחת קוד ב-SMS</button>
                </form>
                <form id="lg-code" class="lg-step" hidden>
                  <label for="lg-cd">הקוד שנשלח אל <span id="lg-to" dir="ltr"></span></label>
                  <input id="lg-cd" inputmode="numeric" autocomplete="one-time-code" dir="ltr" maxlength="6" placeholder="••••••" class="code-input" required>
                  <button class="btn primary block" id="lg-verify">כניסה</button>
                  <button type="button" class="link" id="lg-back">שינוי מספר / שליחה מחדש</button>
                </form>`
              : ""
          }
          ${methods.length > 1 ? `<div class="or"><span>או</span></div>` : ""}
          ${methods.includes("google") ? `<button class="btn ghost block" id="lg-google"><svg width="18" height="18" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>כניסה עם Google</button>` : ""}
          <p class="lg-err" id="lg-err" ${message ? "" : "hidden"}>${K.esc(message || "")}</p>
          <div id="lg-recaptcha"></div>
        </div>
      </div>`;
    const err = (m) => {
      const el = document.getElementById("lg-err");
      el.hidden = !m;
      el.textContent = m || "";
    };
    const busy = (btn, on, label) => {
      btn.disabled = on;
      if (label) btn.textContent = label;
    };
    const fPhone = document.getElementById("lg-phone");
    const fCode = document.getElementById("lg-code");
    if (fPhone) {
      fPhone.onsubmit = async (e) => {
        e.preventDefault();
        err("");
        const raw = document.getElementById("lg-ph").value;
        const phone = K.normPhone(raw);
        if (!/^\+\d{10,14}$/.test(phone)) return err("מספר הטלפון לא תקין");
        const btn = document.getElementById("lg-send");
        busy(btn, true, "שולחת…");
        try {
          await K.store.sendCode(phone, document.getElementById("lg-recaptcha"));
          fPhone.hidden = true;
          fCode.hidden = false;
          document.getElementById("lg-to").textContent = K.prettyPhone(phone);
          document.getElementById("lg-cd").focus();
        } catch (ex) {
          console.error(ex);
          err(errMsg(ex));
        } finally {
          busy(btn, false, "שליחת קוד ב-SMS");
        }
      };
      fCode.onsubmit = async (e) => {
        e.preventDefault();
        err("");
        const btn = document.getElementById("lg-verify");
        busy(btn, true, "בודקת…");
        try {
          await K.store.verifyCode(document.getElementById("lg-cd").value.trim());
        } catch (ex) {
          err(errMsg(ex));
          busy(btn, false, "כניסה");
        }
      };
      document.getElementById("lg-cd").oninput = (e) => {
        if (e.target.value.replace(/\D/g, "").length === 6) fCode.requestSubmit();
      };
      document.getElementById("lg-back").onclick = () => {
        fCode.hidden = true;
        fPhone.hidden = false;
        err("");
      };
    }
    const g = document.getElementById("lg-google");
    if (g)
      g.onclick = async () => {
        err("");
        try {
          await K.store.google();
        } catch (ex) {
          err(errMsg(ex));
        }
      };
  }

  function splash(msg) {
    app.innerHTML = `<div class="splash"><div class="logo lg">קמ״ה</div><p>${K.esc(msg || "טוען…")}</p></div>`;
  }

  /* ---------------- אתחול ---------------- */
  async function boot() {
    splash();
    K.store = K.createStore();
    try {
      await K.store.init();
    } catch (e) {
      console.error(e);
      app.innerHTML = `<div class="splash"><div class="logo lg">קמ״ה</div><p>${K.esc(e.message || "שגיאה בטעינה")}</p><button class="btn primary" onclick="location.reload()">ניסיון נוסף</button></div>`;
      return;
    }
    window.addEventListener("hashchange", route);
    if (!K.store.needsAuth) return startApp();
    K.store.onAuth(async (user) => {
      if (!user) {
        showLogin(loginMsg);
        loginMsg = "";
        return;
      }
      splash("בודקת הרשאות…");
      const ok = await K.store.checkAccess();
      if (!ok) {
        loginMsg = `ל-${K.store.userLabel()} אין הרשאת כניסה. אם זו טעות – פני למנהלת המערכת.`;
        wipeState();
        return K.store.signOut();
      }
      startApp();
    });
  }

  boot();
})(window.K);
