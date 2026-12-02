// Sinh db/<version>/README.md: hướng dẫn dùng sơ đồ trên dbdiagram.io và từ điển dữ liệu theo module.
// Cách dùng: node tools/gen_db_readme.js [version]   (mặc định lấy thư mục v* mới nhất trong docs/db/)
const fs = require("fs");
const path = require("path");
const { Parser } = require("@dbml/core");

const DB_ROOT = path.join(__dirname, "..", "db");
const versions = fs.readdirSync(DB_ROOT).filter((d) => /^v\d/.test(d) && fs.statSync(path.join(DB_ROOT, d)).isDirectory()).sort();
const VERSION = process.argv[2] || versions[versions.length - 1];
if (!VERSION) throw new Error("Không tìm thấy thư mục phiên bản DB (v*) trong docs/db/");
const DB = path.join(DB_ROOT, VERSION);
const SRC = fs.readFileSync(path.join(DB, "scms.dbml"), "utf8");
const schema = new Parser().parse(SRC, "dbmlv2").schemas[0];

const TITLES = {
  identity: "1. Tài khoản và phân quyền",
  catalog: "2. Danh mục: môn, khóa học, phòng, thiết bị",
  scheduling: "3. Lớp và lịch",
  membership: "4. Gói thành viên và lượt vào",
  billing: "5. Đăng ký lớp và thanh toán",
  training: "6. Đào tạo và AI",
  support_system: "7. Hỗ trợ và hệ thống",
};
const FILES = Object.keys(TITLES).map((k, i) => `${i + 1}-${k}.dbml`);

// Khóa ngoại: bảng.cột → bảng đích
const fk = {};
for (const r of schema.refs) {
  const [x, y] = r.endpoints;
  const xIsFk = x.relation === "*" || (x.relation === y.relation && x.fieldNames[0] !== "id" && y.fieldNames[0] === "id");
  const [a, b] = xIsFk ? [x, y] : [y, x];
  fk[`${a.tableName}.${a.fieldNames[0]}`] = `${b.tableName}.${b.fieldNames[0]}`;
}
const esc = (s) => String(s || "").replace(/\|/g, "\\|").replace(/\n/g, " ");
const typeOf = (f) => f.type.type_name;

function tableDoc(t) {
  const pkIdx = t.indexes.find((i) => i.pk);
  const pkCols = new Set(pkIdx ? pkIdx.columns.map((c) => c.value) : t.fields.filter((f) => f.pk).map((f) => f.name));
  const rows = t.fields.map((f) => {
    const keys = [pkCols.has(f.name) ? "PK" : "", fk[`${t.name}.${f.name}`] ? `FK → \`${fk[`${t.name}.${f.name}`]}\`` : "", f.unique ? "Unique" : ""]
      .filter(Boolean).join(", ");
    const nn = f.not_null || pkCols.has(f.name) ? "Có" : "";
    const def = f.dbdefault ? `Mặc định ${f.dbdefault.value}. ` : f.increment ? "Tự tăng." : "";
    return `| \`${f.name}\` | ${esc(typeOf(f))} | ${keys} | ${nn} | ${esc(def + (f.note || ""))} |`;
  });
  const idx = t.indexes.filter((i) => !i.pk).map((i) => `\`(${i.columns.map((c) => c.value).join(", ")})\`${i.unique ? " unique" : ""}${i.note ? ` – ${i.note}` : ""}`);
  return [
    `#### \`${t.name}\``,
    "",
    esc(t.note),
    "",
    "| Cột | Kiểu | Khóa | Bắt buộc | Ghi chú |",
    "|---|---|---|:-:|---|",
    ...rows,
    "",
    idx.length ? `Chỉ mục: ${idx.join("; ")}.` : "",
    "",
  ].join("\n");
}

const out = [];
out.push(`# ERD – Sports Center Management System (${VERSION})

Tài liệu này sinh tự động từ \`db/${VERSION}/scms.dbml\` bằng \`tools/gen_db_readme.js\`. Không sửa tay; sửa file gốc rồi chạy lại.

Tổng cộng **${schema.tables.length} bảng**, **${schema.refs.length} quan hệ**, **${schema.enums.length} enum**, chia **${schema.tableGroups.length} module**.

## 1. Các file

| File | Dùng để |
|---|---|
| \`scms.dbml\` | **File gốc**, chứa toàn bộ ${schema.tables.length} bảng. Chỉ sửa ở đây |
| \`modules/0-overview.dbml\` | Sơ đồ tổng quan: 7 khối module và quan hệ phụ thuộc giữa chúng |
${FILES.map((f, i) => `| \`modules/${f}\` | Sơ đồ chi tiết module ${TITLES[Object.keys(TITLES)[i]]} |`).join("\n")}
| \`README.md\` | Tài liệu này |

## 2. Mở sơ đồ trên dbdiagram.io

1. Vào https://dbdiagram.io, đăng nhập (tài khoản miễn phí là đủ), chọn **Create your diagram**.
2. Xóa toàn bộ đoạn mẫu ở khung soạn thảo bên trái.
3. Mở một file trong \`db/modules/\`, sao chép **toàn bộ** nội dung, dán vào khung soạn thảo. Sơ đồ hiện ở khung bên phải.
4. Đặt tên diagram theo file, ví dụ "SCMS – 5. Đăng ký lớp và thanh toán".
5. Nếu các bảng chồng lên nhau, bấm **Auto-arrange** trên thanh công cụ để dbdiagram tự sắp xếp. Sau đó kéo thả bảng cho gọn.
6. Khung **Hướng dẫn đọc** (sticky note) nằm cùng sơ đồ; kéo nó sang cạnh các bảng.
7. Lặp lại bước 1–6 cho từng file, bắt đầu từ \`0-overview.dbml\`. Mỗi file nên là một diagram riêng.

### Đọc sơ đồ

- **Bảng có màu** là bảng của module đang xem, hiện đủ cột. Mỗi module có một màu riêng, giống nhau ở mọi file.
- **Bảng màu xám** là bảng của module khác mà module này trỏ tới. Chỉ giữ khóa chính và tên, để thấy đường nối mà không rối.
- **Đường nối** đi từ cột khóa ngoại tới khóa chính. Đầu có dấu \`*\` là phía nhiều, đầu có số \`1\` là phía một. Ví dụ \`orders.member_id *——1 users.id\`: một người dùng có nhiều đơn.
- Mỗi sơ đồ chỉ vẽ quan hệ **đi ra** khỏi module. Quan hệ đi vào được vẽ ở module kia, nên sơ đồ Tài khoản không có 30 bảng khác bám vào.
- Rê chuột vào **tên bảng** để xem mô tả bảng, vào **tên cột** để xem ghi chú (khoảng giá trị, ý nghĩa, quy tắc).
- Biểu tượng chìa khóa là khóa chính. Cột in đậm hoặc có dấu \`!\` là bắt buộc (not null).

### Xuất hình để chèn vào báo cáo

1. Trên dbdiagram, chọn **Export → Export to PNG** (hoặc PDF).
2. Lưu với tên theo module, ví dụ \`erd-5-billing.png\`.
3. Trong file Word SRS, chèn hình vào cuối Phụ lục C hoặc một chương thiết kế dữ liệu riêng, mỗi module một hình, đặt tên "Hình C-1: ERD module …".

## 3. Quy ước thiết kế

| Quy ước | Chi tiết |
|---|---|
| Hệ quản trị | PostgreSQL, truy cập bằng EF Core + Npgsql |
| Đặt tên | Bảng và cột dạng snake_case, tên bảng số nhiều |
| Khóa chính | \`smallint\` (\`roles\`, \`permissions\`); \`int\` (bảng nghiệp vụ); \`bigint\` (5 bảng log/tần suất cao). Bảng nối dùng khóa chính ghép |
| Chuỗi và độ dài | Văn bản tự do lưu \`text\` (validate độ dài ở Backend bằng FluentValidation); chỉ giữ \`varchar(n)\` cho mã định danh cố định |
| Tiền | \`bigint\`, đơn vị VND, số nguyên, không âm (NFR-17) |
| Thời điểm | \`timestamptz\`, lưu UTC, hiển thị giờ Việt Nam. Ngày thuần dùng \`date\` |
| Trạng thái (Enum) | Lưu chuỗi \`varchar(30)\`, quản lý giá trị tại C# (\`SCMS.Domain/Enums\`). Enum trong DBML chỉ để hiển thị sơ đồ |
| Xóa mềm | Cột \`deleted_at timestamptz\` cho các bảng có thao tác xóa; unique kèm \`WHERE deleted_at IS NULL\` |
| Chống ghi đè đồng thời | Cột hệ thống \`xmin\` của PostgreSQL làm RowVersion cho \`classes\`, \`orders\`, \`payments\`, \`system_settings\` |
| Chống trùng lịch | Ràng buộc loại trừ (\`btree_gist\`) trên \`sessions\` (\`WHERE status IN ('SCHEDULED', 'COMPLETED')\`) và \`holiday_closures\` |
| Đăng ký trùng | Unique một phần trên \`enrollments(class_id, member_id)\` với trạng thái còn hiệu lực |
| Idempotent webhook | \`payments.provider_txn_id\` unique |
| Không sửa, không xóa | \`invoices\` (biên nhận) và \`audit_logs\` (trigger chặn UPDATE, DELETE) |
| Ngoài sơ đồ | Bảng của Hangfire (kể cả hàng đợi retry SMS/Email) nằm ở schema riêng, không vẽ |

## 4. Tổng quan module

| Module | Số bảng | File | Mô tả |
|---|:-:|---|---|
${schema.tableGroups.map((g, i) => `| ${TITLES[g.name]} | ${g.tables.length} | \`${FILES[i]}\` | ${esc(g.tables.map((t) => t.name).join(", "))} |`).join("\n")}

## 5. Từ điển dữ liệu
`);

schema.tableGroups.forEach((g) => {
  out.push(`### ${TITLES[g.name]}\n`);
  g.tables.forEach((gt) => out.push(tableDoc(schema.tables.find((t) => t.name === gt.name))));
});

out.push(`## 6. Enum

| Enum | Giá trị |
|---|---|
${schema.enums.map((e) => `| \`${e.name}\` | ${e.values.map((v) => `\`${v.name}\`${v.note ? ` (${esc(v.note)})` : ""}`).join(", ")} |`).join("\n")}
`);

fs.writeFileSync(path.join(DB, "README.md"), out.join("\n"));
console.log(`Đã ghi db/${VERSION}/README.md: ${schema.tables.length} bảng, ${schema.enums.length} enum`);
