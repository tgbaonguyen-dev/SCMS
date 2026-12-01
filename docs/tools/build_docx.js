// Chuyển SRS-SCMS-<LANG>.md (bản đã ghép) thành file Word theo bố cục template.
// Cách dùng: node tools/build_docx.js vi
const fs = require("fs");
const path = require("path");
const d = require("docx");
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, ShadingType,
  AlignmentType, HeadingLevel, LevelFormat, BorderStyle, PageBreak, Header, Footer, PageNumber,
  TableOfContents, StyleLevel, VerticalAlign, TableLayoutType,
} = d;

const LANG = process.argv[2] || "vi";
const ROOT = path.join(__dirname, "..", "requirements");
const SRC = path.join(ROOT, `SRS-SCMS-${LANG.toUpperCase()}.md`);
const OUT = path.join(ROOT, `SRS-SCMS-${LANG.toUpperCase()}.docx`);
const T = {
  vi: { toc: "Mục lục", lof: "Danh mục hình ảnh", lot: "Danh mục bảng biểu", table: "Bảng", figure: "Hình",
        header: "Đặc tả yêu cầu phần mềm – Hệ thống Quản lý Trung tâm Thể thao", firstChapter: "gioi-thieu",
        placeholder: "Chỗ chèn hình" },
  en: { toc: "Table of Contents", lof: "List of Figures", lot: "List of Tables", table: "Table", figure: "Figure",
        header: "Software Requirements Specification – Sports Center Management System", firstChapter: "introduction",
        placeholder: "Figure placeholder" },
}[LANG];

// Khổ A4, lề trái 3 cm, các lề khác 2 cm. 1 cm = 567 DXA.
const PAGE = { width: 11906, height: 16838, top: 1134, bottom: 1134, left: 1701, right: 1134 };
const CONTENT = PAGE.width - PAGE.left - PAGE.right; // 9071
const FONT = "Times New Roman";
const BODY = 26; // 13 pt
const SMALL = 22; // 11 pt cho bảng
const BORDER = { style: BorderStyle.SINGLE, size: 4, color: "404040" };
const CELL_BORDERS = { top: BORDER, bottom: BORDER, left: BORDER, right: BORDER };
const GREY = "D9D9D9";
const HEAD_FILL = "EDEDED";

// ---------- Định dạng trong dòng ----------
function decode(s) {
  return s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#x27;/g, "'")
    .replace(/&#39;/g, "'").replace(/&amp;/g, "&");
}

// Trả về mảng TextRun từ chuỗi có **đậm**, *nghiêng*, `mã`, <b>, <i>, <code>, liên kết.
function runs(text, base = {}) {
  let s = text
    .replace(/<a href="[^"]*">(.*?)<\/a>/g, "$1")
    .replace(/<a id="[^"]*"><\/a>/g, "")
    .replace(/\[([^\]]+)\]\(#[^)]+\)/g, "$1")
    .replace(/<span[^>]*>(.*?)<\/span>/g, "$1")
    .replace(/<\/?small>/g, "");
  const out = [];
  const re = /(\*\*[^*]+\*\*|<b>.*?<\/b>|<i>.*?<\/i>|<code>.*?<\/code>|`[^`]+`|\*[^*\s][^*]*\*)/g;
  let last = 0, m;
  const push = (t, fmt) => { if (t) out.push(new TextRun({ text: decode(t), font: FONT, ...base, ...fmt })); };
  while ((m = re.exec(s))) {
    push(s.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith("**")) push(tok.slice(2, -2), { bold: true });
    else if (tok.startsWith("<b>")) push(tok.slice(3, -4), { bold: true });
    else if (tok.startsWith("<i>")) push(tok.slice(3, -4), { italics: true });
    else if (tok.startsWith("<code>")) push(tok.slice(6, -7), { font: "Consolas", size: (base.size || BODY) - 4 });
    else if (tok.startsWith("`")) push(tok.slice(1, -1), { font: "Consolas", size: (base.size || BODY) - 4 });
    else push(tok.slice(1, -1), { italics: true });
    last = m.index + tok.length;
  }
  push(s.slice(last));
  return out.length ? out : [new TextRun({ text: "", font: FONT, ...base })];
}

function para(text, opts = {}, base = {}) {
  return new Paragraph({ children: runs(text, base), ...opts });
}

// Ô bảng: <br> tách thành nhiều đoạn.
function cellParas(text, { bold = false, align, size = SMALL } = {}) {
  return text.split(/<br\s*\/?>/).map((line) =>
    new Paragraph({ alignment: align, spacing: { before: 20, after: 20, line: 264 },
      children: runs(line.trim(), { size, bold }) }));
}

function cell(text, width, { span = 1, fill, bold = false, align } = {}) {
  return new TableCell({
    width: { size: width, type: WidthType.DXA },
    columnSpan: span > 1 ? span : undefined,
    borders: CELL_BORDERS,
    shading: fill ? { fill, type: ShadingType.CLEAR, color: "auto" } : undefined,
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    verticalAlign: VerticalAlign.TOP,
    children: cellParas(text, { bold, align }),
  });
}

// ---------- Bảng Markdown ----------
function splitRow(line) {
  const cells = line.trim().replace(/^\|/, "").replace(/\|$/, "").split(/(?<!\\)\|/);
  return cells.map((c) => c.trim().replace(/\\\|/g, "|"));
}

function mdTable(lines, { centered = false, total = CONTENT } = {}) {
  const header = splitRow(lines[0]);
  const aligns = splitRow(lines[1]).map((a) => (a.startsWith(":") && a.endsWith(":") ? AlignmentType.CENTER : undefined));
  const body = lines.slice(2).map(splitRow);
  const n = header.length;
  const hasHeader = header.some((h) => h);
  // Độ rộng cột theo độ dài nội dung (giới hạn), tối thiểu 7%.
  const lens = Array.from({ length: n }, (_, i) =>
    Math.min(60, Math.max(4, ...[header, ...body].map((r) => (r[i] || "").replace(/<[^>]+>|\*|`/g, "").length))));
  const sum = lens.reduce((a, b) => a + b, 0);
  let widths = lens.map((l) => Math.max(Math.round((l / sum) * total), Math.round(total * 0.07)));
  const k = total / widths.reduce((a, b) => a + b, 0);
  widths = widths.map((w) => Math.floor(w * k));
  widths[n - 1] += total - widths.reduce((a, b) => a + b, 0);
  const rows = [];
  if (hasHeader) rows.push(new TableRow({ tableHeader: true,
    children: header.map((h, i) => cell(h, widths[i], { fill: HEAD_FILL, bold: true, align: AlignmentType.CENTER })) }));
  for (const r of body) rows.push(new TableRow({ cantSplit: true,
    children: Array.from({ length: n }, (_, i) => cell(r[i] || "", widths[i], { align: aligns[i] })) }));
  return new Table({ width: { size: total, type: WidthType.DXA }, columnWidths: widths, rows,
    alignment: centered ? AlignmentType.CENTER : undefined, layout: TableLayoutType.FIXED });
}

// ---------- Bảng HTML của đặc tả use case ----------
function htmlTable(html) {
  const pct = [...html.matchAll(/<col style="width:(\d+)%">/g)].map((m) => +m[1]);
  let widths = pct.map((p) => Math.floor((p / 100) * CONTENT));
  widths[widths.length - 1] += CONTENT - widths.reduce((a, b) => a + b, 0);
  const rows = [];
  for (const tr of html.matchAll(/<tr([^>]*)>(.*?)<\/tr>/gs)) {
    const rowFill = /background:#([0-9a-fA-F]{6})/.exec(tr[1]);
    let col = 0;
    const cells = [];
    for (const c of tr[2].matchAll(/<(th|td)([^>]*)>(.*?)<\/\1>/gs)) {
      const attrs = c[2];
      const span = +((/colspan="(\d+)"/.exec(attrs) || [])[1] || 1);
      const fillM = /background:#([0-9a-fA-F]{6})/.exec(attrs);
      const al = /text-align:(center|right)/.exec(attrs);
      const w = widths.slice(col, col + span).reduce((a, b) => a + b, 0);
      col += span;
      const isTh = c[1] === "th";
      const fill = fillM ? fillM[1].toUpperCase() : rowFill ? rowFill[1].toUpperCase() : undefined;
      cells.push(cell(c[3], w, { span, fill, bold: isTh,
        align: al ? (al[1] === "center" ? AlignmentType.CENTER : AlignmentType.RIGHT) : undefined }));
    }
    rows.push(new TableRow({ cantSplit: true, children: cells }));
  }
  return new Table({ width: { size: CONTENT, type: WidthType.DXA }, columnWidths: widths, rows,
    layout: TableLayoutType.FIXED });
}

// ---------- Danh sách ----------
const numberingConfig = [
  { reference: "bullet", levels: [0, 1, 2].map((l) => ({ level: l, format: LevelFormat.BULLET,
      text: ["•", "–", "▪"][l], alignment: AlignmentType.LEFT,
      style: { paragraph: { indent: { left: 567 * (l + 1), hanging: 284 } } } })) },
  { reference: "num", levels: [0, 1, 2].map((l) => ({ level: l, format: [LevelFormat.DECIMAL, LevelFormat.LOWER_LETTER, LevelFormat.LOWER_ROMAN][l],
      text: `%${l + 1}.`, alignment: AlignmentType.LEFT,
      style: { paragraph: { indent: { left: 567 * (l + 1), hanging: 340 } } } })) },
];
let listInstance = 0;

// ---------- Duyệt Markdown ----------
const md = fs.readFileSync(SRC, "utf8").split("\n");
const children = [];
let i = 0;
let inCover = false;
let front = true;
let newList = true;

function heading(level, text) {
  const H = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4][level - 1];
  return new Paragraph({ heading: H, children: runs(text), pageBreakBefore: level === 1 && !front });
}

function frontHeading(text) {
  return new Paragraph({ style: "FrontHeading", children: runs(text) });
}

function captionPara(kind, text) {
  return new Paragraph({ style: kind === "table" ? "BangCaption" : "HinhCaption", children: runs(text) });
}

function tocField(title, opts) {
  children.push(frontHeading(title));
  children.push(new TableOfContents(title, { hyperlink: true, ...opts }));
}

while (i < md.length) {
  let line = md[i];
  const t = line.trim();

  if (t === '<div align="center">') { inCover = true; i++; continue; }
  if (t === "</div>") { inCover = false; i++; continue; }
  if (/^<div style="page-break-after: always;"><\/div>$/.test(t)) {
    children.push(new Paragraph({ children: [new PageBreak()] })); i++; continue;
  }
  if (/^<a id="[^"]*"><\/a>$/.test(t)) {
    if (t === `<a id="${T.firstChapter}"></a>`) front = false;
    i++; continue;
  }
  if (t === "") { newList = true; i++; continue; }

  // Bìa
  if (inCover) {
    const h = /^(#{1,4}) (.*)$/.exec(t);
    if (h) {
      const sizes = { 1: 36, 2: 32, 3: 28, 4: 26 };
      children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 120, after: 120 },
        children: runs(h[2], { bold: h[1].length !== 3 || h[2].startsWith("Sports"), size: sizes[h[1].length] }) }));
      i++; continue;
    }
    if (t === "<br>") { children.push(new Paragraph({ spacing: { after: 360 }, children: [] })); i++; continue; }
    if (t.startsWith("|")) {
      const tbl = []; while (i < md.length && md[i].trim().startsWith("|")) tbl.push(md[i++]);
      children.push(mdTable(tbl, { centered: true, total: Math.round(CONTENT * 0.85) }));
      children.push(new Paragraph({ spacing: { after: 240 }, children: [] }));
      continue;
    }
    children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 120, after: 120 },
      children: runs(t, { size: 28 }) }));
    i++; continue;
  }

  // Tiêu đề
  const h = /^(#{1,4}) (.*)$/.exec(t);
  if (h) {
    const text = h[2];
    if (front) {
      if (text === T.toc) { tocField(T.toc, { headingStyleRange: "1-3" }); skipToNextHeading(); continue; }
      if (text === T.lof) { tocField(T.lof, { stylesWithLevels: [new StyleLevel("HinhCaption", 1)] }); skipToNextHeading(); continue; }
      if (text === T.lot) { tocField(T.lot, { stylesWithLevels: [new StyleLevel("BangCaption", 1)] }); skipToNextHeading(); continue; }
      children.push(frontHeading(text)); i++; continue;
    }
    children.push(heading(h[1].length, text));
    i++; continue;
  }

  // Bảng HTML (đặc tả use case)
  if (t.startsWith("<table")) {
    let html = ""; while (i < md.length) { html += md[i]; if (md[i].includes("</table>")) { i++; break; } i++; }
    children.push(htmlTable(html));
    continue;
  }

  // Bảng Markdown
  if (t.startsWith("|") && i + 1 < md.length && /^\|[\s:|-]+\|$/.test(md[i + 1].trim())) {
    const tbl = []; while (i < md.length && md[i].trim().startsWith("|")) tbl.push(md[i++]);
    children.push(mdTable(tbl));
    continue;
  }

  // Chú thích bảng, hình
  const cap = new RegExp(`^\\*((${T.table}|${T.figure}) [A-Z0-9]+-\\d+: .*)\\*$`).exec(t);
  if (cap) { children.push(captionPara(cap[2] === T.table ? "table" : "figure", cap[1])); i++; continue; }

  // Ô chừa chỗ cho hình (trích dẫn)
  if (t.startsWith(">")) {
    children.push(new Paragraph({ style: "Placeholder", children: runs(t.replace(/^>\s*/, "")) }));
    i++; continue;
  }

  // Danh sách
  const li = /^(\s*)([-*]|\d+\.) (.*)$/.exec(line);
  if (li) {
    const level = Math.min(2, Math.floor(li[1].length / 4));
    const ordered = /\d+\./.test(li[2]);
    if (ordered && newList && level === 0) listInstance++;
    newList = false;
    children.push(new Paragraph({
      numbering: ordered ? { reference: "num", level, instance: listInstance } : { reference: "bullet", level },
      spacing: { after: 60 }, children: runs(li[3]) }));
    i++; continue;
  }

  // Đoạn văn
  newList = true;
  children.push(para(t, { spacing: { after: 120 } }));
  i++;
}

function skipToNextHeading() {
  i++;
  while (i < md.length && !/^#{1,4} /.test(md[i].trim()) && !/^<div style="page-break/.test(md[i].trim())) i++;
}

const doc = new Document({
  creator: "SCMS",
  title: "SRS – Sports Center Management System",
  features: { updateFields: true },
  styles: {
    default: { document: { run: { font: FONT, size: BODY }, paragraph: { spacing: { line: 300 } } } },
    paragraphStyles: [
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 32, bold: true, allCaps: true }, paragraph: { spacing: { before: 240, after: 240 }, keepNext: true, outlineLevel: 0 } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 28, bold: true }, paragraph: { spacing: { before: 240, after: 120 }, keepNext: true, outlineLevel: 1 } },
      { id: "Heading3", name: "Heading 3", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 26, bold: true }, paragraph: { spacing: { before: 200, after: 120 }, keepNext: true, outlineLevel: 2 } },
      { id: "Heading4", name: "Heading 4", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 26, bold: true, italics: true }, paragraph: { spacing: { before: 160, after: 80 }, keepNext: true, outlineLevel: 3 } },
      { id: "FrontHeading", name: "Front Heading", basedOn: "Normal", next: "Normal",
        run: { font: FONT, size: 32, bold: true, allCaps: true }, paragraph: { alignment: AlignmentType.CENTER, spacing: { before: 240, after: 240 }, keepNext: true } },
      { id: "BangCaption", name: "Bang Caption", basedOn: "Normal", next: "Normal",
        run: { font: FONT, size: 24, bold: true, italics: true }, paragraph: { alignment: AlignmentType.CENTER, spacing: { before: 80, after: 240 } } },
      { id: "HinhCaption", name: "Hinh Caption", basedOn: "Normal", next: "Normal",
        run: { font: FONT, size: 24, bold: true, italics: true }, paragraph: { alignment: AlignmentType.CENTER, spacing: { before: 80, after: 240 } } },
      { id: "Placeholder", name: "Figure Placeholder", basedOn: "Normal", next: "Normal",
        run: { font: FONT, size: 24, italics: true, color: "555555" },
        paragraph: { alignment: AlignmentType.CENTER, spacing: { before: 240, after: 80 },
          indent: { left: 567, right: 567 },
          shading: { fill: "F2F2F2", type: ShadingType.CLEAR, color: "auto" },
          border: { top: { style: BorderStyle.DASHED, size: 6, color: "808080", space: 40 },
                    bottom: { style: BorderStyle.DASHED, size: 6, color: "808080", space: 40 },
                    left: { style: BorderStyle.DASHED, size: 6, color: "808080", space: 8 },
                    right: { style: BorderStyle.DASHED, size: 6, color: "808080", space: 8 } } } },
    ],
  },
  numbering: { config: numberingConfig },
  sections: [{
    properties: {
      titlePage: true,
      page: { size: { width: PAGE.width, height: PAGE.height },
        margin: { top: PAGE.top, bottom: PAGE.bottom, left: PAGE.left, right: PAGE.right, header: 567, footer: 567 } },
    },
    headers: {
      first: new Header({ children: [new Paragraph({ children: [] })] }),
      default: new Header({ children: [new Paragraph({ alignment: AlignmentType.RIGHT,
        border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: "808080", space: 4 } },
        children: [new TextRun({ text: T.header, font: FONT, size: 20, italics: true, color: "555555" })] })] }),
    },
    footers: {
      first: new Footer({ children: [new Paragraph({ children: [] })] }),
      default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER,
        children: [new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 22 })] })] }),
    },
    children,
  }],
});

Packer.toBuffer(doc).then((buf) => {
  fs.writeFileSync(OUT, buf);
  console.log(`Đã ghi ${path.basename(OUT)}: ${children.length} khối, ${(buf.length / 1024).toFixed(0)} KB`);
});
