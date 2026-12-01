// Tách db/<version>/scms.dbml thành một file DBML cho mỗi nhóm bảng (module) và một file tổng quan.
// Bảng của module khác có quan hệ tới được thêm dạng rút gọn (màu xám): khóa chính + cột tên.
// Cách dùng: node tools/split_dbml.js [version]   (mặc định lấy thư mục v* mới nhất trong docs/db/)
const fs = require("fs");
const path = require("path");
const { Parser } = require("@dbml/core");

const DB_ROOT = path.join(__dirname, "..", "db");
const versions = fs.readdirSync(DB_ROOT).filter((d) => /^v\d/.test(d) && fs.statSync(path.join(DB_ROOT, d)).isDirectory()).sort();
const VERSION = process.argv[2] || versions[versions.length - 1];
if (!VERSION) throw new Error("Không tìm thấy thư mục phiên bản DB (v*) trong docs/db/");
const DB = path.join(DB_ROOT, VERSION);
const SRC = fs.readFileSync(path.join(DB, "scms.dbml"), "utf8");
const OUT = path.join(DB, "modules");
fs.mkdirSync(OUT, { recursive: true });

const TITLES = {
  identity: "1. Tài khoản và phân quyền",
  catalog: "2. Danh mục: môn, khóa học, phòng, thiết bị",
  scheduling: "3. Lớp và lịch",
  membership: "4. Gói thành viên và lượt vào",
  billing: "5. Đăng ký lớp và thanh toán",
  training: "6. Đào tạo và AI",
  support_system: "7. Hỗ trợ và hệ thống",
};

// Mục đích và luồng dữ liệu chính của từng module, in vào ghi chú "Hướng dẫn đọc" trên sơ đồ.
const GUIDE = {
  identity: {
    purpose: "Lưu tài khoản, hồ sơ và quyền. Mọi module khác đều trỏ về bảng users.",
    flow: [
      "users là gốc. Học viên có thêm member_profiles, Huấn luyện viên có thêm coach_profiles (quan hệ 1–1).",
      "users.role_id → roles. Quyền của Huấn luyện viên và Lễ tân nằm ở role_permissions (vai trò × quyền).",
      "Đăng ký, kích hoạt, quên mật khẩu, đổi SĐT dùng otp_codes. Mỗi lần đăng nhập tạo một refresh_tokens.",
    ],
  },
  catalog: {
    purpose: "Danh mục do Quản lý phụ trách: môn, khóa học, phòng, thiết bị, lịch chặn phòng và ngày nghỉ.",
    flow: [
      "sports → courses: một môn có nhiều khóa học. Lớp (module 3) được mở từ courses.",
      "rooms ↔ sports qua room_sports: phòng nào dạy được môn nào.",
      "rooms ↔ equipment qua room_equipment: phòng có bao nhiêu thiết bị, bao nhiêu đang hỏng.",
      "room_closures chặn một phòng theo giờ; holiday_closures chặn cả trung tâm theo ngày.",
    ],
  },
  scheduling: {
    purpose: "Lớp và các buổi học cụ thể.",
    flow: [
      "classes mở từ courses, có Huấn luyện viên phụ trách, phòng, sĩ số, giá và quy tắc lặp.",
      "Hệ thống sinh sessions cho đến khi đủ số buổi chuẩn, bỏ qua ngày nghỉ.",
      "sessions.coach_id và sessions.room_id là Huấn luyện viên và phòng thực của buổi; cơ sở dữ liệu chặn trùng lịch trên hai cột này.",
    ],
  },
  membership: {
    purpose: "Gói thành viên để tự tập, cộng bù ngày và lượt vào tại quầy.",
    flow: [
      "membership_plans là danh mục gói; memberships là gói Học viên đã mua (nối tiếp nhau theo ngày).",
      "membership_adjustments ghi các lần cộng bù ngày vào một gói.",
      "check_ins ghi mỗi lần Học viên đến trung tâm, do Lễ tân bấm.",
    ],
  },
  billing: {
    purpose: "Đăng ký lớp, đơn thanh toán, giao dịch, biên nhận và hoàn tiền.",
    flow: [
      "Học viên đăng ký lớp tạo enrollments; lớp có giá thì tạo orders (hạn 15 phút). Mua gói cũng tạo orders trỏ tới memberships.",
      "Tiền về (QR hoặc tiền mặt) ghi vào payments; thanh toán xong phát hành invoices (biên nhận).",
      "Khoản tiền bất thường làm orders chuyển Cần xử lý; hoàn tiền ngoài hệ thống ghi ở refund_records.",
    ],
  },
  training: {
    purpose: "Hoạt động đào tạo trong từng lớp và chỉ số sức khỏe của Học viên.",
    flow: [
      "Mỗi buổi (sessions): attendances (điểm danh) và session_results (kết quả) cho từng học viên.",
      "training_plans thuộc lớp hoặc một học viên; nội dung ở training_plan_versions.",
      "progress_notes, coach_messages (+ người nhận), class_reviews, ai_recommendations đều gắn với một lớp.",
      "body_measurements là lịch sử chỉ số cơ thể của Học viên, không phụ thuộc lớp.",
    ],
  },
  support_system: {
    purpose: "Phiếu hỗ trợ, thông báo, nhật ký và cấu hình dùng chung.",
    flow: [
      "support_tickets có nhiều support_ticket_replies; phiếu báo hỏng trỏ tới phòng và thiết bị.",
      "notifications là thông báo trong ứng dụng; gửi SMS và email (kèm retry) chạy qua Hangfire.",
      "audit_logs chỉ được thêm, không sửa, không xóa. system_settings lưu các giá trị cấu hình.",
    ],
  },
};

// Lấy nguyên văn từng khối Table và Enum trong file gốc.
function blocks(kind) {
  const map = {};
  const re = new RegExp(`^${kind} (\\w+)[^\\n]*\\{\\n[\\s\\S]*?^\\}`, "gm");
  for (const m of SRC.matchAll(re)) map[m[1]] = m[0];
  return map;
}
const tables = blocks("Table");
const enums = blocks("Enum");

const db = new Parser().parse(SRC, "dbmlv2");
const schema = db.schemas[0];
const groups = schema.tableGroups.map((g) => ({ name: g.name, color: g.color, tables: g.tables.map((t) => t.name) }));
const groupOf = {};
groups.forEach((g) => g.tables.forEach((t) => (groupOf[t] = g.name)));
// Mỗi quan hệ thành [phía khóa ngoại, phía được tham chiếu].
const refs = schema.refs.map((r) => {
  const [x, y] = r.endpoints.map((e) => ({ table: e.tableName, field: e.fieldNames[0], rel: e.relation }));
  const xIsFk = x.rel === "*" || (x.rel === y.rel && x.field !== "id" && y.field === "id");
  return xIsFk ? [x, y] : [y, x];
});

// Bảng rút gọn: khóa chính + cột mô tả đầu tiên có trong bảng.
const DESC = ["name", "full_name", "code", "title", "order_code", "receipt_no", "phone", "member_code"];
function stub(name) {
  const t = schema.tables.find((x) => x.name === name);
  const pk = t.fields.filter((f) => f.pk || (t.indexes.find((i) => i.pk)?.columns || []).some((c) => c.value === f.name));
  const desc = DESC.map((d) => t.fields.find((f) => f.name === d)).find(Boolean);
  const cols = [...pk, ...(desc && !pk.includes(desc) ? [desc] : [])];
  const lines = cols.map((f) => `  ${f.name} ${f.type.type_name}${f.pk ? " [pk]" : ""}`);
  const compositePk = !pk.some((f) => f.pk) && pk.length > 1 ? [`  Indexes {\n    (${pk.map((f) => f.name).join(", ")}) [pk]\n  }`] : [];
  return `Table ${name} [headercolor: #9E9E9E] {\n${lines.join("\n")}\n${compositePk.join("\n")}${compositePk.length ? "\n" : ""}  Note: 'Thuộc module ${TITLES[groupOf[name]]}'\n}`;
}

// Bỏ ref nội dòng tới bảng không có trong file (giữ nguyên [] của kiểu mảng như text[], smallint[]).
function pruneRefs(block, present) {
  return block.replace(/,?\s*ref: [<>-] (\w+)\.\w+/g, (m, t) => (present.has(t) ? m : ""))
    .replace(/\[\s*,\s*/g, "[").replace(/\s+\[\s*\]/g, "");
}


// Ghi chú "Hướng dẫn đọc" dán trên sơ đồ (sticky note của dbdiagram).
function firstSentence(t) {
  const note = (schema.tables.find((x) => x.name === t) || {}).note || "";
  return note.split(/(?<=\.)\s/)[0];
}
function guideNote(g, neighbours) {
  const G = GUIDE[g.name];
  const lines = [
    `HƯỚNG DẪN ĐỌC – ${TITLES[g.name].toUpperCase()}`,
    "",
    `Mục đích: ${G.purpose}`,
    "",
    `Các bảng của module (${g.tables.length}):`,
    ...g.tables.map((t) => `• ${t}: ${firstSentence(t)}`),
    "",
    "Luồng dữ liệu chính:",
    ...G.flow.map((f, i) => `${i + 1}. ${f}`),
    "",
    "Cách đọc sơ đồ:",
    `• Bảng có màu là bảng của module này, hiện đủ cột.`,
    neighbours.length ? `• Bảng màu xám (${neighbours.join(", ")}) thuộc module khác, chỉ giữ khóa chính và tên để thấy đường nối.` : "• Module này không trỏ sang bảng của module khác.",
    "• Đường nối: đầu có dấu * là phía nhiều, đầu có số 1 là phía một. Mỗi đường đi từ cột khóa ngoại tới khóa chính.",
    "• Rê chuột vào tên bảng để xem mô tả bảng, vào tên cột để xem ghi chú của cột.",
  ];
  return `Note guide_${g.name} {\n  \'\'\'\n${lines.map((l) => "  " + l.replace(/'/g, "’")).join("\n")}\n  \'\'\'\n}`;
}

let index = [];
for (const g of groups) {
  const own = new Set(g.tables);
  const neighbours = new Set();
  // Chỉ thêm bảng mà module này trỏ tới (khóa ngoại đi ra). Quan hệ đi vào được vẽ ở module kia.
  for (const [a, b] of refs) {
    if (own.has(a.table) && !own.has(b.table)) neighbours.add(b.table);
  }
  const present = new Set([...own, ...neighbours]);
  const ownBlocks = g.tables.map((t) => pruneRefs(tables[t], present));
  const usedEnums = Object.keys(enums).filter((e) => ownBlocks.some((b) => new RegExp(`\\s${e}\\s`).test(b)));
    const extraRefs = [];
  const out = [
    `// ${TITLES[g.name]}`,
    `// Sinh tự động từ db/scms.dbml bằng tools/split_dbml.js. Sửa ở file gốc rồi chạy lại.`,
    `// Bảng màu xám là bảng của module khác, chỉ giữ khóa chính và tên.`,
    "",
    `Project SCMS_${g.name} {\n  database_type: 'PostgreSQL'\n  Note: '${TITLES[g.name]}'\n}`,
    "",
    ...usedEnums.map((e) => enums[e]),
    "",
    ...ownBlocks.map((b) => b.replace(/^Table (\w+)/, `Table $1 [headercolor: ${g.color}]`)),
    "",
    ...[...neighbours].sort().map(stub),
    "",
    ...extraRefs,
    guideNote(g, [...neighbours]),
    "",
  ].join("\n\n").replace(/\n{3,}/g, "\n\n");
  const file = path.join(OUT, `${Object.keys(TITLES).indexOf(g.name) + 1}-${g.name}.dbml`);
  fs.writeFileSync(file, out);
  const check = new Parser().parse(out, "dbmlv2").schemas[0];
  index.push(`${path.basename(file)}: ${own.size} bảng + ${neighbours.size} bảng tham chiếu, ${check.refs.length} quan hệ`);
}

// Sơ đồ tổng quan: mỗi module là một "bảng", mỗi cột là một quan hệ tới module khác.
const links = {};
for (const [a, b] of refs) {
  const ga = groupOf[a.table], gb = groupOf[b.table];
  if (ga && gb && ga !== gb) {
    const key = [ga, gb].join(">");
    (links[key] = links[key] || new Set()).add(`${a.table} → ${b.table}`);
  }
}
const ov = [
  "// Tổng quan các module và quan hệ giữa chúng. Sinh tự động, không sửa tay.",
  "Project SCMS_overview {\n  database_type: 'PostgreSQL'\n  Note: 'Mỗi khối là một module, liệt kê các bảng của module'\n}",
  ...groups.map((g) => `Table ${g.name} [headercolor: ${g.color}, note: '${TITLES[g.name]}'] {\n  id int [pk]\n${g.tables.map((t) => `  ${t} table`).join("\n")}\n}`),
  ...Object.keys(links).map((k) => { const [a, b] = k.split(">"); return `Ref: ${a}.id > ${b}.id`; }),
  `Note guide_overview {\n  \'\'\'\n${[
    "HƯỚNG DẪN ĐỌC – TỔNG QUAN 7 MODULE",
    "",
    "• Mỗi khối là một module, KHÔNG phải bảng thật. Các dòng trong khối là tên các bảng của module đó; chữ table và dòng id chỉ để đủ cú pháp.",
    "• Mũi tên A → B: có ít nhất một bảng của A có khóa ngoại trỏ sang bảng của B, tức là A phụ thuộc B.",
    "• identity là nền: mọi module trỏ về bảng users. Nên đọc sơ đồ chi tiết theo thứ tự 1 → 7.",
    "• Chi tiết từng module ở các file 1-identity.dbml … 7-support_system.dbml.",
  ].map((l) => "  " + l).join("\n")}\n  \'\'\'\n}`,
].join("\n\n");
const ovFile = path.join(OUT, "0-overview.dbml");
fs.writeFileSync(ovFile, ov);
new Parser().parse(ov, "dbmlv2");
console.log(["0-overview.dbml: 7 module, " + Object.keys(links).length + " quan hệ giữa module", ...index].join("\n"));
