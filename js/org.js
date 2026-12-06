/*
 * מבנה היחידה ושיוך למסגרות – משותף לכל העמודים.
 * הפניה למסגרת (orgRef) היא מחרוזת:
 *   ""        – ללא שיוך
 *   "u"       – יחידתי
 *   "c:<id>"  – פלגה
 *   "t:<id>"  – צוות
 * אירועים בתוכנית השנתית משתמשים במבנה משלהם (scope + targetIds) ומומרים לאותן הפניות.
 */
window.K = window.K || {};
(function (K) {
  "use strict";

  K.org = () => {
    const o = (K.state.settings && K.state.settings.org) || {};
    return { unitName: o.unitName || "", companies: (o.companies || []).map((c) => ({ ...c, teams: c.teams || [] })) };
  };
  K.orgTeams = (org = K.org()) => org.companies.flatMap((c) => c.teams.map((t) => ({ ...t, companyId: c.id, companyName: c.name })));

  /** שם קריא להפניה */
  K.orgRefLabel = (ref, org = K.org(), { full = false } = {}) => {
    if (!ref) return "";
    if (ref === "u") return org.unitName || "יחידתי";
    const [kind, id] = ref.split(":");
    if (kind === "c") {
      const c = org.companies.find((x) => x.id === id);
      return c ? c.name : "פלגה שנמחקה";
    }
    if (kind === "t") {
      const t = K.orgTeams(org).find((x) => x.id === id);
      return t ? (full ? `${t.companyName} › ${t.name}` : t.name) : "צוות שנמחק";
    }
    return "";
  };

  /** תיבת בחירה של מסגרת (יחידה / פלגה / צוות) */
  K.orgSelectHtml = (attrs, value = "", { emptyLabel = "ללא שיוך" } = {}) => {
    const org = K.org();
    let html = `<option value="">${emptyLabel}</option><option value="u" ${value === "u" ? "selected" : ""}>${K.esc(org.unitName || "יחידתי")} (כל היחידה)</option>`;
    org.companies.forEach((c) => {
      html += `<option value="c:${K.esc(c.id)}" ${value === "c:" + c.id ? "selected" : ""}>${K.esc(c.name)}</option>`;
      c.teams.forEach((t) => (html += `<option value="t:${K.esc(t.id)}" ${value === "t:" + t.id ? "selected" : ""}>　${K.esc(c.name)} › ${K.esc(t.name)}</option>`));
    });
    // הפניה למסגרת שנמחקה – שלא תיעלם בשקט
    if (value && !html.includes(`value="${K.esc(value)}"`)) html += `<option value="${K.esc(value)}" selected>${K.esc(K.orgRefLabel(value, org))}</option>`;
    return `<select ${attrs}>${html}</select>`;
  };

  /** ניסיון להתאים טקסט חופשי (למשל מאקסל) למסגרת לפי שם */
  K.orgRefFromText = (text) => {
    const n = (s) => String(s || "").replace(/[\s"'״׳›>\/-]/g, "").toLowerCase();
    const v = n(text);
    if (!v) return "";
    const org = K.org();
    if (org.unitName && n(org.unitName) === v) return "u";
    const c = org.companies.find((x) => n(x.name) === v);
    if (c) return "c:" + c.id;
    const t = K.orgTeams(org).find((x) => n(x.name) === v || n(x.companyName + x.name) === v);
    return t ? "t:" + t.id : "";
  };

  /** הפניות של אירוע (לפי scope + targetIds) */
  K.eventRefs = (e) => {
    if (!e.scope || e.scope === "unit") return ["u"];
    const p = e.scope === "companies" ? "c:" : "t:";
    return (e.targetIds || []).map((id) => p + id);
  };

  /**
   * האם הפניה שייכת למסגרת שנבחרה.
   * sub=true: גם מסגרות משנה (פלגה ← הצוותים שלה, יחידה ← הכל).
   */
  K.orgRefIn = (ref, frame, sub = true, org = K.org()) => {
    if (!ref || !frame) return false;
    if (ref === frame) return true;
    if (!sub) return false;
    if (frame === "u") return true;
    const [fk, fid] = frame.split(":");
    if (fk === "c" && ref.startsWith("t:")) {
      const t = K.orgTeams(org).find((x) => x.id === ref.slice(2));
      return !!t && t.companyId === fid;
    }
    return false;
  };
})(window.K);
