/*
 * קריאה וכתיבה של קבצי Excel (xlsx) ללא ספריות חיצוניות.
 * כתיבה: קובץ zip לא דחוס עם גיליונות, סגנונות, טבלה, עיצוב מותנה ורשימות נפתחות.
 * קריאה: פתיחת ה-zip (DecompressionStream) וקריאת התאים, כולל זיהוי תאריכים.
 */
window.K = window.K || {};
(function (K) {
  "use strict";
  const enc = new TextEncoder();

  /* ---------------- ZIP ---------------- */
  const CRC = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(buf) {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  function zipStore(files) {
    const parts = [];
    const central = [];
    let offset = 0;
    for (const f of files) {
      const data = typeof f.data === "string" ? enc.encode(f.data) : f.data;
      const name = enc.encode(f.name);
      const crc = crc32(data);
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true);
      lh.setUint16(4, 20, true);
      lh.setUint16(6, 0x0800, true);
      lh.setUint16(8, 0, true);
      lh.setUint16(10, 0, true);
      lh.setUint16(12, 0x21, true);
      lh.setUint32(14, crc, true);
      lh.setUint32(18, data.length, true);
      lh.setUint32(22, data.length, true);
      lh.setUint16(26, name.length, true);
      lh.setUint16(28, 0, true);
      parts.push(new Uint8Array(lh.buffer), name, data);

      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true);
      ch.setUint16(4, 20, true);
      ch.setUint16(6, 20, true);
      ch.setUint16(8, 0x0800, true);
      ch.setUint16(10, 0, true);
      ch.setUint16(12, 0, true);
      ch.setUint16(14, 0x21, true);
      ch.setUint32(16, crc, true);
      ch.setUint32(20, data.length, true);
      ch.setUint32(24, data.length, true);
      ch.setUint16(28, name.length, true);
      ch.setUint32(42, offset, true);
      central.push(new Uint8Array(ch.buffer), name);
      offset += 30 + name.length + data.length;
    }
    const cdSize = central.reduce((s, a) => s + a.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true);
    end.setUint16(10, files.length, true);
    end.setUint32(12, cdSize, true);
    end.setUint32(16, offset, true);
    return new Blob([...parts, ...central, new Uint8Array(end.buffer)], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
  }

  async function unzip(buf) {
    const u8 = new Uint8Array(buf);
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let eocd = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) {
        eocd = i;
        break;
      }
    }
    if (eocd < 0) throw new Error("הקובץ אינו קובץ Excel תקין (xlsx)");
    const count = dv.getUint16(eocd + 10, true);
    let p = dv.getUint32(eocd + 16, true);
    const dec = new TextDecoder();
    const entries = {};
    for (let i = 0; i < count; i++) {
      const method = dv.getUint16(p + 10, true);
      const csize = dv.getUint32(p + 20, true);
      const nlen = dv.getUint16(p + 28, true);
      const elen = dv.getUint16(p + 30, true);
      const clen = dv.getUint16(p + 32, true);
      const lho = dv.getUint32(p + 42, true);
      const name = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
      const start = lho + 30 + dv.getUint16(lho + 26, true) + dv.getUint16(lho + 28, true);
      entries[name.toLowerCase()] = { method, data: u8.subarray(start, start + csize) };
      p += 46 + nlen + elen + clen;
    }
    return {
      async text(name) {
        const e = entries[name.replace(/^\//, "").toLowerCase()];
        if (!e) return null;
        let d = e.data;
        if (e.method === 8) {
          if (typeof DecompressionStream === "undefined")
            throw new Error("הדפדפן הזה לא תומך בפתיחת קבצי Excel – נסי בדפדפן עדכני");
          const stream = new Blob([d]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
          d = new Uint8Array(await new Response(stream).arrayBuffer());
        } else if (e.method !== 0) throw new Error("שיטת דחיסה לא נתמכת");
        return dec.decode(d);
      },
    };
  }

  /* ---------------- עזרים ---------------- */
  const xesc = (s) =>
    String(s)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  function colL(i) {
    let s = "";
    i++;
    while (i > 0) {
      const m = (i - 1) % 26;
      s = String.fromCharCode(65 + m) + s;
      i = Math.floor((i - 1) / 26);
    }
    return s;
  }
  function colIdx(letters) {
    let n = 0;
    for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
    return n - 1;
  }
  const EPOCH = Date.UTC(1899, 11, 30);
  const isoToSerial = (iso) => {
    const [y, m, d] = iso.split("-").map(Number);
    return (Date.UTC(y, m - 1, d) - EPOCH) / 864e5;
  };
  const serialToISO = (n) => new Date(EPOCH + Math.floor(n) * 864e5).toISOString().slice(0, 10);

  /* ---------------- סגנונות ---------------- */
  const COLORS = {
    overdue: ["FF7030A0", "FFFFFFFF"],
    today: ["FFD9C3E9", "FF4B2366"],
    closed: ["FFC6EFCE", "FF006100"],
    todo: ["FFFFC7CE", "FF9C0006"],
    progress: ["FFFFEB9C", "FF7F6000"],
  };
  const LEGEND_KEYS = ["overdue", "today", "closed", "todo", "progress"];
  // מזהי סגנון תאים
  const S = { def: 0, date: 1, text: 2, head: 3, title: 4, bold: 5, count: 6, legend: 7 /* 7..11 */, note: 12 };

  function stylesXml() {
    const font = (o = {}) =>
      `<font>${o.b ? "<b/>" : ""}${o.i ? "<i/>" : ""}<sz val="${o.sz || 11}"/>${o.color ? `<color rgb="${o.color}"/>` : ""}<name val="Arial"/><family val="2"/></font>`;
    const fonts = [font(), font({ b: 1, color: "FFFFFFFF" }), font({ b: 1, sz: 16, color: "FF24445C" }), font({ b: 1 }), font({ i: 1, color: "FF555555" })];
    LEGEND_KEYS.forEach((k) => fonts.push(font({ color: COLORS[k][1] })));
    const solid = (rgb) => `<fill><patternFill patternType="solid"><fgColor rgb="${rgb}"/><bgColor indexed="64"/></patternFill></fill>`;
    const fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>', solid("FF24445C")];
    LEGEND_KEYS.forEach((k) => fills.push(solid(COLORS[k][0])));
    const side = (n) => `<${n} style="thin"><color rgb="FFD0D7DE"/></${n}>`;
    const borders = ["<border><left/><right/><top/><bottom/><diagonal/></border>", `<border>${side("left")}${side("right")}${side("top")}${side("bottom")}<diagonal/></border>`];
    const al = (h, wrap = true) => `<alignment ${h ? `horizontal="${h}" ` : ""}vertical="top"${wrap ? ' wrapText="1"' : ""} readingOrder="2"/>`;
    const xfs = [
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>',
      `<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1">${al("center", false)}</xf>`,
      `<xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1">${al("right")}</xf>`,
      `<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1" readingOrder="2"/></xf>`,
      `<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>`,
      `<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"><alignment horizontal="left" vertical="center" readingOrder="2"/></xf>`,
      `<xf numFmtId="0" fontId="3" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>`,
    ];
    LEGEND_KEYS.forEach((k, i) =>
      xfs.push(`<xf numFmtId="0" fontId="${5 + i}" fillId="${3 + i}" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">${al("right")}</xf>`)
    );
    xfs.push(`<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1">${al("right")}</xf>`);
    const dxf = (k) =>
      `<dxf><font><color rgb="${COLORS[k][1]}"/></font><fill><patternFill><bgColor rgb="${COLORS[k][0]}"/></patternFill></fill></dxf>`;
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts>
<fonts count="${fonts.length}">${fonts.join("")}</fonts>
<fills count="${fills.length}">${fills.join("")}</fills>
<borders count="${borders.length}">${borders.join("")}</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="${xfs.length}">${xfs.join("")}</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
<dxfs count="${LEGEND_KEYS.length}">${LEGEND_KEYS.map(dxf).join("")}</dxfs>
<tableStyles count="0" defaultTableStyle="TableStyleMedium2" defaultPivotStyle="PivotStyleLight16"/>
</styleSheet>`;
  }

  /* ---------------- כתיבה ---------------- */
  function cellXml(ref, c) {
    if (c == null) return "";
    if (typeof c !== "object") c = { v: c };
    const s = c.s != null ? ` s="${c.s}"` : "";
    if (c.f) return `<c r="${ref}"${s}><f>${xesc(c.f)}</f></c>`;
    if (c.v === "" || c.v == null) return c.s != null ? `<c r="${ref}"${s}/>` : "";
    if (c.t === "d") {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(c.v)) return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${xesc(c.v)}</t></is></c>`;
      return `<c r="${ref}"${s}><v>${isoToSerial(c.v)}</v></c>`;
    }
    if (typeof c.v === "number") return `<c r="${ref}"${s}><v>${c.v}</v></c>`;
    return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${xesc(c.v)}</t></is></c>`;
  }

  function sheetXml(sh, hasTable) {
    const rows = sh.rows
      .map((r, i) => {
        if (!r) return "";
        const cells = r.map((c, j) => cellXml(colL(j) + (i + 1), c)).join("");
        if (!cells) return "";
        const ht = sh.heights && sh.heights[i] ? ` ht="${sh.heights[i]}" customHeight="1"` : "";
        return `<row r="${i + 1}"${ht}>${cells}</row>`;
      })
      .join("");
    const cols = (sh.cols || []).map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("");
    const pane = sh.freezeRows
      ? `<pane ySplit="${sh.freezeRows}" topLeftCell="A${sh.freezeRows + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${sh.freezeRows + 1}" sqref="A${sh.freezeRows + 1}"/>`
      : "";
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheetViews><sheetView ${sh.rtl ? 'rightToLeft="1" ' : ""}workbookViewId="0"${sh.active ? ' tabSelected="1"' : ""}>${pane}</sheetView></sheetViews>
<sheetFormatPr defaultRowHeight="15"/>
${cols ? `<cols>${cols}</cols>` : ""}
<sheetData>${rows}</sheetData>
${sh.extraXml || ""}
<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>
${hasTable ? '<tableParts count="1"><tablePart r:id="rId1"/></tableParts>' : ""}
</worksheet>`;
  }

  function tableXml(t, id) {
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<table xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" id="${id}" name="${t.name}" displayName="${t.name}" ref="${t.ref}" totalsRowShown="0">
<autoFilter ref="${t.ref}"/>
<tableColumns count="${t.columns.length}">${t.columns.map((c, i) => `<tableColumn id="${i + 1}" name="${xesc(c)}"/>`).join("")}</tableColumns>
<tableStyleInfo name="TableStyleLight1" showFirstColumn="0" showLastColumn="0" showRowStripes="1" showColumnStripes="0"/>
</table>`;
  }

  /** spec = { sheets: [{ name, rtl, cols, rows, freezeRows, extraXml, table:{name, ref, columns} }] } */
  function build(spec) {
    const files = [];
    const ns = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    let tableCount = 0;
    const ct = [
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
      '<Default Extension="xml" ContentType="application/xml"/>',
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>',
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>',
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>',
    ];
    const wbRels = [];
    spec.sheets.forEach((sh, i) => {
      const n = i + 1;
      ct.push(`<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`);
      wbRels.push(`<Relationship Id="rId${n}" Type="${ns}/worksheet" Target="worksheets/sheet${n}.xml"/>`);
      files.push({ name: `xl/worksheets/sheet${n}.xml`, data: sheetXml({ ...sh, active: i === 0 }, !!sh.table) });
      if (sh.table) {
        tableCount++;
        ct.push(`<Override PartName="/xl/tables/table${tableCount}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.table+xml"/>`);
        files.push({ name: `xl/tables/table${tableCount}.xml`, data: tableXml(sh.table, tableCount) });
        files.push({
          name: `xl/worksheets/_rels/sheet${n}.xml.rels`,
          data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${ns}/table" Target="../tables/table${tableCount}.xml"/></Relationships>`,
        });
      }
    });
    wbRels.push(`<Relationship Id="rId${spec.sheets.length + 1}" Type="${ns}/styles" Target="styles.xml"/>`);
    const now = new Date().toISOString().replace(/\.\d+Z$/, "Z");
    files.unshift(
      { name: "[Content_Types].xml", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">${ct.join("")}</Types>` },
      {
        name: "_rels/.rels",
        data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${ns}/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
      },
      {
        name: "docProps/core.xml",
        data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:creator>מערכת קמ"ה</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`,
      },
      {
        name: "xl/workbook.xml",
        data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${ns}"><workbookPr/><bookViews><workbookView activeTab="0"/></bookViews><sheets>${spec.sheets
          .map((sh, i) => `<sheet name="${xesc(sh.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
          .join("")}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`,
      },
      { name: "xl/_rels/workbook.xml.rels", data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${wbRels.join("")}</Relationships>` },
      { name: "xl/styles.xml", data: stylesXml() }
    );
    return zipStore(files);
  }

  /* ---------------- קריאה ---------------- */
  const DATE_IDS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 30, 36, 45, 46, 47, 50, 57]);
  function isDateCode(code) {
    const c = String(code || "").replace(/"[^"]*"/g, "").replace(/\[[^\]]*\]/g, "").replace(/\\./g, "");
    return /[dy]/i.test(c) || (/m/i.test(c) && !/^[hms:.\s0]+$/i.test(c) && /[\/\-.]/.test(c));
  }

  async function read(arrayBuffer) {
    const z = await unzip(arrayBuffer);
    const P = (s) => new DOMParser().parseFromString(s, "application/xml");
    const wbText = await z.text("xl/workbook.xml");
    if (!wbText) throw new Error("לא נמצא גיליון בקובץ");
    const wb = P(wbText);
    const rels = P((await z.text("xl/_rels/workbook.xml.rels")) || "<r/>");
    const relMap = {};
    for (const r of rels.getElementsByTagName("Relationship")) relMap[r.getAttribute("Id")] = r.getAttribute("Target");

    const ss = [];
    const sst = await z.text("xl/sharedStrings.xml");
    if (sst) {
      for (const si of P(sst).getElementsByTagName("si")) {
        // רק טקסט ראשי (לא rPh = הערות הגייה)
        let t = "";
        for (const node of si.getElementsByTagName("t")) if (node.parentNode.nodeName !== "rPh") t += node.textContent;
        ss.push(t);
      }
    }

    const dateXf = new Set();
    const stylesText = await z.text("xl/styles.xml");
    if (stylesText) {
      const st = P(stylesText);
      const custom = {};
      for (const nf of st.getElementsByTagName("numFmt")) custom[nf.getAttribute("numFmtId")] = nf.getAttribute("formatCode");
      const cellXfs = st.getElementsByTagName("cellXfs")[0];
      if (cellXfs) {
        [...cellXfs.getElementsByTagName("xf")].forEach((xf, i) => {
          const id = +xf.getAttribute("numFmtId");
          if (DATE_IDS.has(id) || (custom[id] && isDateCode(custom[id]))) dateXf.add(i);
        });
      }
    }

    const sheets = [];
    for (const s of wb.getElementsByTagName("sheet")) {
      const target = relMap[s.getAttribute("r:id")];
      if (!target) continue;
      const path = target.startsWith("/") ? target.slice(1) : "xl/" + target.replace(/^\.\//, "");
      const xml = await z.text(path);
      if (!xml) continue;
      const doc = P(xml);
      const rows = [];
      for (const row of doc.getElementsByTagName("row")) {
        const ri = +row.getAttribute("r") - 1;
        const arr = [];
        let pos = 0;
        for (const c of row.getElementsByTagName("c")) {
          const ref = c.getAttribute("r");
          const ci = ref ? colIdx(ref.replace(/\d+/g, "")) : pos;
          pos = ci + 1;
          const t = c.getAttribute("t");
          const vEl = c.getElementsByTagName("v")[0];
          let v = vEl ? vEl.textContent : null;
          if (t === "s") v = ss[+v] ?? "";
          else if (t === "inlineStr") v = [...c.getElementsByTagName("t")].map((n) => n.textContent).join("");
          else if (t === "b") v = v === "1";
          else if (t === "str" || t === "e") v = v ?? "";
          else if (v != null && v !== "") {
            const num = +v;
            v = dateXf.has(+c.getAttribute("s")) && num > 0 && num < 2958466 ? serialToISO(num) : num;
          }
          if (v != null) arr[ci] = v;
        }
        rows[ri >= 0 ? ri : rows.length] = arr;
      }
      for (let i = 0; i < rows.length; i++) if (!rows[i]) rows[i] = [];
      sheets.push({ name: s.getAttribute("name"), rows });
    }
    return { sheets };
  }

  K.xlsx = { build, read, colL, S, COLORS, LEGEND_KEYS, serialToISO, isoToSerial };
})(window.K);
