#!/usr/bin/env python3
"""Ghép các file nguồn SRS, đánh số đề mục, hình, bảng, sinh mục lục và kiểm tra tham chiếu.

Cách dùng:  python3 tools/build.py vi   (hoặc: en)
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / "requirements"
LANG = sys.argv[1] if len(sys.argv) > 1 else "vi"
SRC = ROOT / f"src-{LANG}"
OUT = ROOT / f"SRS-SCMS-{LANG.upper()}.md"
WORD = {
    "vi": {"table": "Bảng", "figure": "Hình", "appendix": "Phụ lục", "section": "mục"},
    "en": {"table": "Table", "figure": "Figure", "appendix": "Appendix", "section": "section"},
}[LANG]

import uc_render

errors = []
text = "\n\n".join(p.read_text(encoding="utf-8").rstrip() for p in sorted(SRC.glob("*.md"))) + "\n"
text = uc_render.expand(text, SRC, LANG, errors)


def assumptions():
    """Gom giả định từ src-<lang>/uc/_NOTES-*.md thành bảng (bỏ mục đã xử lý)."""
    rows = []
    for f in sorted((SRC / "uc").glob("_NOTES-*.md")):
        for line in f.read_text(encoding="utf-8").splitlines():
            if not line.startswith("- "):
                continue
            item = line[2:].strip()
            if "[Đã xử lý]" in item or "[Resolved]" in item:
                continue
            item = re.sub(r"^\[(Soát|Đồng bộ|Review|Sync)\]\s*", "", item)
            m = re.match(r"^((?:UC\d{2}(?:[,/ ]+(?:và )?)?)+):\s*(.+)$", item)
            uc, txt = (m.group(1).strip(" ,/"), m.group(2)) if m else ("Chung" if LANG == "vi" else "General", item)
            rows.append((uc, txt.replace("|", "\\|")))
    rows.sort(key=lambda r: (r[0] == "Chung", r[0]))
    head = "| STT | Use case | Giả định |" if LANG == "vi" else "| No. | Use case | Assumption |"
    return "\n".join([head, "|:-:|---|---|"] + [f"| {i} | {u} | {t} |" for i, (u, t) in enumerate(rows, 1)])


text = text.replace("{{ASSUMPTIONS}}", assumptions())
lines = text.split("\n")

HEAD = re.compile(r"^(#{1,4}) (.+?)(?: \{([^}]*)\})?\s*$")
counters = [0, 0, 0, 0]
chapter = None
tcount = fcount = 0
toc, lof, lot = [], [], []
refs = {}
out = []
in_code = False

for line in lines:
    if line.startswith("```"):
        in_code = not in_code
    m = None if in_code else HEAD.match(line)
    if m:
        level = len(m.group(1))
        title = m.group(2)
        attrs = (m.group(3) or "").split()
        hid = next((a[1:] for a in attrs if a.startswith("#")), None)
        if ".unnumbered" in attrs:
            out.append(f"{m.group(1)} {title}")
            continue
        if ".appendix" in attrs:
            letter = re.search(rf"{WORD['appendix']} ([A-Z])", title).group(1)
            chapter, tcount, fcount = letter, 0, 0
            counters = [0, 0, 0, 0]
            number = letter
            label = title
        else:
            if level == 1:
                counters = [counters[0] + 1, 0, 0, 0]
                chapter, tcount, fcount = str(counters[0]), 0, 0
            else:
                counters[level - 1] += 1
                for i in range(level, 4):
                    counters[i] = 0
            number = ".".join(str(c) for c in counters[:level])
            label = f"{number} {title}"
        anchor = hid or "sec-" + number.replace(".", "-")
        if hid:
            if hid in refs:
                errors.append(f"Trùng id đề mục: {hid}")
            refs[hid] = number
        out.append(f'<a id="{anchor}"></a>\n\n{m.group(1)} {label}')
        if level <= 3:
            toc.append((level, label, anchor))
        continue

    def caption(match, kind):
        global tcount, fcount
        if kind == "table":
            tcount += 1
            n = f"{chapter}-{tcount}"
            name = WORD["table"]
            lst = lot
        else:
            fcount += 1
            n = f"{chapter}-{fcount}"
            name = WORD["figure"]
            lst = lof
        anchor = f"{kind}-{n}"
        lst.append((f"{name} {n}: {match.group(1)}", anchor))
        return f'<a id="{anchor}"></a>\n\n*{name} {n}: {match.group(1)}*'

    line = re.sub(r"\{\{BANG:(.+?)\}\}", lambda mm: caption(mm, "table"), line)
    line = re.sub(r"\{\{TABLE:(.+?)\}\}", lambda mm: caption(mm, "table"), line)
    line = re.sub(r"\{\{HINH:(.+?)\}\}", lambda mm: caption(mm, "figure"), line)
    line = re.sub(r"\{\{FIGURE:(.+?)\}\}", lambda mm: caption(mm, "figure"), line)
    out.append(line)

body = "\n".join(out)


def ref(mm):
    rid = mm.group(1)
    if rid not in refs:
        errors.append(f"REF không tồn tại: {rid}")
        return f"??{rid}??"
    return f'<a href="#{rid}">{refs[rid]}</a>'


body = re.sub(r"\{\{REF:([\w-]+)\}\}", ref, body)

toc_md = "\n".join(f"{'    ' * (lvl - 1)}- [{label}](#{a})" for lvl, label, a in toc)
lof_md = "\n".join(f"- [{t}](#{a})" for t, a in lof) or "-"
lot_md = "\n".join(f"- [{t}](#{a})" for t, a in lot) or "-"
body = body.replace("{{TOC}}", toc_md).replace("{{LOF}}", lof_md).replace("{{LOT}}", lot_md)

# Kiểm tra mã yêu cầu và use case
defined = set(re.findall(r"^\| ((?:FR|BR|NFR)-[\d.]+) \|", body, re.M))
defined |= set(re.findall(r"^#{1,4} [\d.]+ (UC\d{2}) ", body, re.M))
used = set(re.findall(r"\b((?:FR|BR|NFR)-\d+(?:\.\d+)?|UC\d{2})\b", body))
for u in sorted(used - defined):
    errors.append(f"Tham chiếu tới mã chưa định nghĩa: {u}")
uc_rows = set(re.findall(r"^\| (UC\d{2}) \|", body, re.M))
for u in sorted(uc_rows - defined):
    errors.append(f"Use case có trong danh sách nhưng chưa đặc tả: {u}")
leftover = re.findall(r"\{\{[^}]+\}\}", body)
errors += [f"Token chưa thay: {t}" for t in leftover]

OUT.write_text(body, encoding="utf-8", newline="\n")
print(f"Đã ghi {OUT.name}: {len(toc)} đề mục, {len(lot)} bảng, {len(lof)} hình, "
      f"{len(defined)} mã định nghĩa, {len(used)} mã được dùng")
if errors:
    print("LỖI:")
    for e in errors:
        print("  -", e)
    sys.exit(1)
print("Không có lỗi tham chiếu.")
