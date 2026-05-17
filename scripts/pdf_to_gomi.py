#!/usr/bin/env python3
"""
市町村のごみカレンダーPDFから地区ごとの曜日を推測し、共有コード（GOMI2:...）を出力します。

使い方:
  pip install pypdf
  python scripts/pdf_to_gomi.py "https://example.lg.jp/gomi.pdf"
  python scripts/pdf_to_gomi.py "C:\\path\\to\\gomi.pdf"
"""

from __future__ import annotations

import json
import re
import sys
import urllib.request
from pathlib import Path

DAY_CHAR = {"日": 0, "月": 1, "火": 2, "水": 3, "木": 4, "金": 5, "土": 6}
DAY_WORD = {
    "日曜": 0,
    "月曜": 1,
    "火曜": 2,
    "水曜": 3,
    "木曜": 4,
    "金曜": 5,
    "土曜": 6,
}

CATEGORIES = [
    ("burnable", [r"燃やす", r"可燃", r"もやす", r"燃える"]),
    ("non-burnable", [r"燃やさない", r"不燃"]),
    ("recycle", [r"資源", r"びん", r"缶", r"ペット", r"古紙"]),
    ("plastic", [r"プラスチック", r"包装プラ", r"プラ製"]),
]

DEFAULT_TYPES = [
    {"id": "burnable", "label": "燃やすごみ", "emoji": "🔥", "days": [], "enabled": False},
    {"id": "non-burnable", "label": "燃やさないごみ", "emoji": "📦", "days": [], "enabled": False},
    {"id": "recycle", "label": "資源ごみ", "emoji": "♻️", "days": [], "enabled": False},
    {"id": "plastic", "label": "プラスチック", "emoji": "🧴", "days": [], "enabled": False},
]

DISTRICT_LINE = re.compile(
    r"^[\s　]*(?:"
    r"【([^】]+)】|"
    r"〈([^〉]+)〉|"
    r"《([^》]+)》|"
    r"(\d+)[\s　]*地区|"
    r"((?:第)?\d+地区)|"
    r"(コース[\s　]*\d+)|"
    r"([^\s　]{1,20}地区)"
    r")",
    re.MULTILINE,
)


def load_pdf_bytes(source: str) -> bytes:
    if source.startswith("http://") or source.startswith("https://"):
        req = urllib.request.Request(
            source,
            headers={"User-Agent": "Mozilla/5.0 (compatible; GomiNotify/0.1)"},
        )
        with urllib.request.urlopen(req, timeout=30) as res:
            return res.read()
    path = Path(source)
    if not path.is_file():
        raise FileNotFoundError(f"ファイルが見つかりません: {source}")
    return path.read_bytes()


def extract_text(pdf_bytes: bytes) -> str:
    try:
        from pypdf import PdfReader
    except ImportError as e:
        raise SystemExit("pypdf が必要です: pip install pypdf") from e

    import io

    reader = PdfReader(io.BytesIO(pdf_bytes))
    parts = []
    for page in reader.pages:
        parts.append(page.extract_text() or "")
    return "\n".join(parts)


def parse_weekdays(text: str) -> list[int]:
    days: set[int] = set()
    for word, d in DAY_WORD.items():
        if word in text:
            days.add(d)
    for chunk in re.split(r"[・、,\s／/|]+", text):
        c = chunk.strip()
        if len(c) == 1 and c in DAY_CHAR:
            days.add(DAY_CHAR[c])
    return sorted(days)


def parse_categories(section_text: str) -> dict[str, list[int]]:
    lines = [re.sub(r"\s+", " ", ln).strip() for ln in section_text.splitlines() if ln.strip()]
    found: dict[str, set[int]] = {cid: set() for cid, _ in CATEGORIES}

    for i, line in enumerate(lines):
        for cid, patterns in CATEGORIES:
            if not any(re.search(p, line) for p in patterns):
                continue
            block = " ".join(lines[i : i + 4])
            for d in parse_weekdays(block):
                found[cid].add(d)

    return {cid: sorted(days) for cid, days in found.items()}


def types_from_parsed(parsed: dict[str, list[int]]) -> list[dict]:
    result = []
    for t in DEFAULT_TYPES:
        days = parsed.get(t["id"], [])
        result.append({**t, "days": days, "enabled": len(days) > 0})
    return result


def extract_district_name(line: str) -> str | None:
    m = DISTRICT_LINE.match(line.strip())
    if not m:
        return None
    for g in m.groups():
        if g:
            name = g.strip()
            if "地区" not in name and m.group(4):
                name = f"{name}地区"
            if "地区" not in name and re.fullmatch(r"\d+", name):
                name = f"第{name}地区"
            return name[:40]
    return None


def split_into_districts(full_text: str) -> list[tuple[str, str]]:
    lines = full_text.splitlines()
    sections: list[tuple[str, list[str]]] = []
    current_name: str | None = None
    current_lines: list[str] = []

    for line in lines:
        stripped = line.strip()
        if not stripped:
            continue
        name = extract_district_name(stripped)
        if name:
            if current_name and current_lines:
                sections.append((current_name, current_lines))
            current_name = name
            current_lines = [stripped]
        elif current_name:
            current_lines.append(stripped)
        else:
            current_lines.append(stripped)

    if current_name and current_lines:
        sections.append((current_name, current_lines))
    elif current_lines and not current_name:
        sections.append(("全体", current_lines))

    if len(sections) >= 2:
        return [(n, "\n".join(ls)) for n, ls in sections]

    # 表形式: 「○○町」で始まる行を地区とみなす
    table_sections: list[tuple[str, list[str]]] = []
    for line in lines:
        stripped = line.strip()
        if not stripped:
            continue
        if re.match(r"^[\u4e00-\u9fff\u3040-\u30ff]{2,12}(?:町|丁目|条|区域|コース)", stripped):
            name = re.split(r"[\s　|:：]", stripped, maxsplit=1)[0]
            table_sections.append((name, [stripped]))
        elif table_sections:
            table_sections[-1][1].append(stripped)

    if len(table_sections) >= 2:
        return [(n, "\n".join(ls)) for n, ls in table_sections]

    return [("全体", full_text)]


def make_district_id(name: str, index: int) -> str:
    slug = re.sub(r"[^\w\u3040-\u30ff\u4e00-\u9fff]", "", name)[:24] or "area"
    return f"d-{index}-{slug}"


def build_districts(full_text: str) -> list[dict]:
    districts = []
    for i, (name, section) in enumerate(split_into_districts(full_text)):
        parsed = parse_categories(section)
        types = types_from_parsed(parsed)
        if not any(t["enabled"] for t in types):
            continue
        districts.append({"id": make_district_id(name, i), "name": name, "types": types})
    return districts


def build_share_code(source: str, districts: list[dict]) -> str:
    payload = {
        "areaName": "",
        "calendarUrl": source if source.startswith("http") else "",
        "districts": districts,
        "selectedDistrictId": districts[0]["id"] if districts else "",
        "notifyMode": "evening",
        "notifyHour": 19,
        "notifyMinute": 0,
    }
    raw = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    from urllib.parse import quote

    return "GOMI2:" + quote(raw, safe="")


def main() -> None:
    if len(sys.argv) < 2:
        print(__doc__)
        raise SystemExit(1)

    source = sys.argv[1]
    print(f"読み込み中: {source}", file=sys.stderr)
    pdf_bytes = load_pdf_bytes(source)
    text = extract_text(pdf_bytes)
    if len(text.strip()) < 20:
        raise SystemExit("PDFから文字をほとんど読み取れませんでした（画像PDFの可能性）")

    districts = build_districts(text)
    if not districts:
        raise SystemExit("地区・ごみ種別を読み取れませんでした。手動設定をお試しください。")

    labels = {t["id"]: t["label"] for t in DEFAULT_TYPES}
    print(f"\n--- 読み取り結果（{len(districts)} 地区）---")
    for d in districts:
        print(f"\n■ {d['name']}")
        for t in d["types"]:
            if not t["enabled"]:
                continue
            names = ["日月火水木金土"[x] for x in t["days"]]
            print(f"  {labels[t['id']]}: {'・'.join(names)}")

    if re.search(r"第\s*[1-5１-５一二三四五]", text):
        print("\n※ 「第2・第4火曜」などは自動では入れられません。アプリで手直ししてください。")

    code = build_share_code(source, districts)
    print("\n--- アプリ用共有コード（GOMI2・設定に貼り付け）---\n")
    print(code)


if __name__ == "__main__":
    main()
