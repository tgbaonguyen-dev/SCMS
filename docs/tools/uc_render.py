"""Sinh bảng đặc tả use case (Markdown) từ các file YAML trong src-<lang>/uc/.

Mỗi file YAML là một use case. Xem uc/_SCHEMA.md để biết cấu trúc.
Token {{UCSPECS}} trong file Markdown được thay bằng toàn bộ đặc tả, theo thứ tự mã UC.
"""
import html
import os
import re
from pathlib import Path

import yaml

LABELS = {
    "vi": {
        "field": "Mục", "content": "Nội dung",
        "id": "Mã use case", "name": "Tên use case", "author": "Người viết", "date": "Ngày viết",
        "priority": "Độ ưu tiên", "actors": "Tác nhân", "summary": "Tóm tắt", "trigger": "Sự kiện kích hoạt",
        "pre": "Tiền điều kiện", "post": "Hậu điều kiện", "refs": "Yêu cầu liên quan",
        "main": "Luồng cơ bản (Basic Flow)", "alt": "Luồng thay thế (Alternative Flow)",
        "exc": "Luồng ngoại lệ (Exception Flow)", "rules": "Quy tắc nghiệp vụ (Business Rules)",
        "data": "Dữ liệu đầu vào",
        "step": "Bước", "no": "STT", "from": "Rẽ từ bước", "at": "Ở bước", "kind_alt": "Thay thế", "kind_exc": "Ngoại lệ", "flow": "Luồng sự kiện (luồng chính kèm các nhánh rẽ)", "actor": "Hành động của tác nhân",
        "system": "Phản hồi của hệ thống", "rule": "Quy tắc",
        "dcols": ["STT", "Trường dữ liệu", "Mô tả", "Bắt buộc", "Điều kiện hợp lệ", "Ví dụ"],
        "none": "Không có.", "caption": "Đặc tả use case",
    },
    "en": {
        "field": "Item", "content": "Description",
        "id": "Use Case No.", "name": "Use Case Name", "author": "Created By", "date": "Date",
        "priority": "Priority", "actors": "Actors", "summary": "Summary", "trigger": "Trigger",
        "pre": "Preconditions", "post": "Post-conditions", "refs": "Related requirements",
        "main": "Basic Flow", "alt": "Alternative Flow", "exc": "Exception Flow",
        "rules": "Business Rules", "data": "Input data",
        "step": "Step", "no": "No.", "from": "From step", "at": "At step", "kind_alt": "Alternative", "kind_exc": "Exception", "flow": "Flow of events (main flow with branches)", "actor": "Actor Action",
        "system": "System Response", "rule": "Rule",
        "dcols": ["No.", "Field", "Description", "Required", "Validation", "Example"],
        "none": "None.", "caption": "Use case specification",
    },
}

REQUIRED = ["id", "name", "priority", "actors", "summary", "trigger", "pre", "post", "refs", "main"]


def cell(value):
    """Một ô bảng: danh sách thành nhiều dòng, escape dấu |."""
    if value is None:
        return ""
    if isinstance(value, list):
        items = [str(v).strip() for v in value if str(v).strip()]
        if len(items) == 1:
            return items[0].replace("|", "\\|")
        return "<br>".join(f"{i + 1}. {v}" for i, v in enumerate(items)).replace("|", "\\|")
    return str(value).strip().replace("\n", " ").replace("|", "\\|")


def code(text):
    """`mã` thành <code>mã</code> trong ô HTML."""
    return re.sub(r"`([^`]+)`", r"<code>\1</code>", text)


def hcell(value):
    """Một ô HTML: escape ký tự đặc biệt, danh sách thành các dòng đánh số."""
    if value is None:
        return ""
    if isinstance(value, list):
        items = [html.escape(str(v).strip()) for v in value if str(v).strip()]
        if len(items) == 1:
            return code(items[0])
        return code("<br>".join(f"{i + 1}. {v}" for i, v in enumerate(items)))
    return code(html.escape(str(value).strip().replace("\n", " ")))


def render(uc, lang, errors):
    L = LABELS[lang]
    for k in REQUIRED:
        if not uc.get(k):
            errors.append(f"{uc.get('id', '?')}: thiếu trường '{k}'")
    H = 'style="background:#d9d9d9;text-align:left"'
    C = 'style="text-align:center"'
    nsteps = len(uc["main"])

    t = ['<table style="width:100%;border-collapse:collapse">',
         '<colgroup><col style="width:20%"><col style="width:12%"><col style="width:34%"><col style="width:34%"></colgroup>',
         f'<tr><th colspan="4" {C}>{L["caption"].upper()}</th></tr>']

    def info(label, value):
        t.append(f'<tr><th style="text-align:left">{label}</th><td colspan="3">{hcell(value)}</td></tr>')

    info(L["id"], uc["id"])
    info(L["name"], uc["name"])
    info(L["author"], uc.get("author") or "……………")
    t.append(f'<tr><th style="text-align:left">{L["date"]}</th><td>{hcell(uc.get("date", "30/11/2026"))}</td>'
             f'<th style="text-align:right">{L["priority"]}</th><td>{hcell(uc["priority"])}</td></tr>')
    for k in ("actors", "summary", "trigger", "pre", "post", "refs"):
        info(L[k], uc[k])

    # Gán nhãn nhánh theo bước: 3a, 3b... (thay thế trước, ngoại lệ sau)
    branches = {}  # bước -> [(nhãn, loại, nhánh)]
    for key in ("alt", "exc"):
        for s in uc.get(key) or []:
            frm = s.get("from")
            if frm is None or not (1 <= int(str(frm).split(".")[0]) <= nsteps):
                errors.append(f"{uc['id']}: nhánh rẽ từ bước {frm} không tồn tại (có {nsteps} bước)")
                continue
            lst = branches.setdefault(int(frm), [])
            lst.append((f"{int(frm)}{'abcdefghijklmnop'[len(lst)]}", key, s))
    style = os.environ.get("BRANCH_STYLE", "plain")
    KIND = {"alt": L["kind_alt"], "exc": L["kind_exc"]}
    TINT = {"alt": "#eef4ff", "exc": "#fdeeee"}

    # Luồng chính
    t.append(f'<tr><th colspan="4" {H}>{L["flow"] if style == "inline" else L["main"]}</th></tr>')
    t.append(f'<tr><th {C}>{L["step"]}</th><th colspan="2">{L["actor"]}</th><th>{L["system"]}</th></tr>')
    for i, s in enumerate(uc["main"], 1):
        sysr = hcell(s.get("system"))
        bs = branches.get(i, [])
        if style == "linked" and bs:
            parts = []
            for key in ("alt", "exc"):
                labs = [b[0] for b in bs if b[1] == key]
                if labs:
                    parts.append(f'{KIND[key]}: {", ".join(labs)}')
            sysr += f'<br><span style="color:#555">↳ {" · ".join(parts)}</span>'
        t.append(f'<tr><td {C}><b>{i}</b></td><td colspan="2">{hcell(s.get("actor"))}</td><td>{sysr}</td></tr>')
        if style == "inline":
            for lab, key, b in bs:
                act = hcell(b.get("actor"))
                tag = f'<i>{KIND[key]}.</i>'
                t.append(f'<tr style="background:{TINT[key]}"><td {C}>↳ {lab}</td>'
                         f'<td colspan="2">{tag} {act}</td><td>{hcell(b.get("system"))}</td></tr>')

    # Luồng thay thế, ngoại lệ (kiểu "linked")
    for key in (("alt", "exc") if style != "inline" else ()):
        t.append(f'<tr><th colspan="4" {H}>{L[key]}</th></tr>')
        items = [(lab, b) for step in sorted(branches) for lab, k, b in branches[step] if k == key]
        if not items:
            t.append(f'<tr><td colspan="4">{L["none"]}</td></tr>')
            continue
        t.append(f'<tr><th {C}>{L["no"] if style == "plain" else L["step"]}</th><th colspan="2">{L["actor"]}</th><th>{L["system"]}</th></tr>')
        for n, (lab, b) in enumerate(items, 1):
            if style == "plain":
                lab = str(n)
            t.append(f'<tr><td {C}><b>{lab}</b></td><td colspan="2">{hcell(b.get("actor"))}</td>'
                     f'<td>{hcell(b.get("system"))}</td></tr>')

    for key, prefix in ():
        t.append(f'<tr><th colspan="4" {H}>{L[key]}</th></tr>')
        items = uc.get(key) or []
        if not items:
            t.append(f'<tr><td colspan="4">{L["none"]}</td></tr>')
            continue
        t.append(f'<tr><th {C}>{L["no"]}</th><th colspan="2">{L["actor"]}</th><th>{L["system"]}</th></tr>')
        for i, s in enumerate(items, 1):
            frm = s.get("from")
            if frm is not None and not (1 <= int(str(frm).split(".")[0]) <= nsteps):
                errors.append(f"{uc['id']}: {prefix}{i} rẽ từ bước {frm} không tồn tại (có {nsteps} bước)")
            act = hcell(s.get("actor"))
            if frm is not None:
                lead = f'<b>{L["at"]} {frm}:</b>'
                act = f"{lead} {act}" if act else lead
            t.append(f'<tr><td {C}><b>{prefix}{i}</b></td>'
                     f'<td colspan="2">{act}</td><td>{hcell(s.get("system"))}</td></tr>')

    # Quy tắc nghiệp vụ
    t.append(f'<tr><th colspan="4" {H}>{L["rules"]}</th></tr>')
    rules = uc.get("rules") or []
    if not rules:
        t.append(f'<tr><td colspan="4">{L["none"]}</td></tr>')
    for i, r in enumerate(rules, 1):
        t.append(f'<tr><td {C}>R{i}</td><td colspan="3">{hcell(r)}</td></tr>')
    t.append("</table>")

    out = [f"### {uc['id']} – {uc['name']}", "", "\n".join(t), "",
           f"{{{{BANG:{L['caption']} {uc['id']} {uc['name']}}}}}", ""]

    data = uc.get("data") or []
    if data:
        out += ["| " + " | ".join(L["dcols"]) + " |", "|:-:|---|---|:-:|---|---|"]
        for i, row in enumerate(data, 1):
            if len(row) != 5:
                errors.append(f"{uc['id']}: dòng dữ liệu {i} cần 5 cột, có {len(row)}")
            out.append(f"| {i} | " + " | ".join(cell(c) for c in row) + " |")
        out += ["", f"{{{{BANG:{L['data']} {uc['id']} {uc['name']}}}}}", ""]
    return "\n".join(out)


def expand(text, src_dir: Path, lang, errors):
    if "{{UCSPECS}}" not in text:
        return text
    files = sorted((src_dir / "uc").glob("UC*.yaml"))
    parts = []
    for f in files:
        try:
            uc = yaml.safe_load(f.read_text(encoding="utf-8"))
        except yaml.YAMLError as e:
            errors.append(f"{f.name}: YAML lỗi: {e}")
            continue
        if uc.get("id") != f.stem:
            errors.append(f"{f.name}: id '{uc.get('id')}' không khớp tên file")
        parts.append(render(uc, lang, errors))
    return text.replace("{{UCSPECS}}", "\n\n".join(parts))
