#!/usr/bin/env python3
"""29825.pdf のテキストから河内長野市の地区別データを JSON 化する"""

import json
import re
import urllib.request
from pathlib import Path

CN = {"一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "日": 0}

DEFAULT_TYPES = [
    {"id": "burnable", "label": "もえるごみ", "emoji": "🔥", "days": [], "enabled": False},
    {"id": "non-burnable", "label": "もえない・粗大", "emoji": "📦", "days": [], "enabled": False},
    {"id": "recycle", "label": "資源（缶・びん・古紙）", "emoji": "♻️", "days": [], "enabled": False},
    {"id": "plastic", "label": "プラ・ペットボトル", "emoji": "🧴", "days": [], "enabled": False},
]

AREA_TAIL = re.compile(r"(町|台|丘|谷|川|寺|原|野|里|園|町|市|山|瀬|町|浜|島|滝|滝|畑|作|町|丁目|番|区|丘|台)$")


def cn_weekly_days(segment: str) -> list[int]:
    segment = segment.strip().split("第")[0].strip()
    days: set[int] = set()
    m = re.match(r"星期([一二三四五六日]),?([一二三四五六日])?", segment)
    if m:
        if m.group(1) in CN:
            days.add(CN[m.group(1)])
        if m.group(2) and m.group(2) in CN:
            days.add(CN[m.group(2)])
    return sorted(days)


def make_types(burnable: list[int]) -> list[dict]:
    out = []
    for t in DEFAULT_TYPES:
        row = {**t, "days": [], "enabled": False}
        if t["id"] == "burnable":
            row["days"] = burnable
            row["enabled"] = len(burnable) > 0
        out.append(row)
    return out


AREA_PATTERN = re.compile(
    r"([\u3040-\u30ff\u4e00-\u9fff][\u3040-\u30ff\u4e00-\u9fff々ヶー・（）\(\)\d\s、～\-]{1,44}?)"
    r"\s+(星期[一二三四五六日],?(?:[一二三四五六日])?)"
)


def clean_name(raw: str) -> str:
    name = raw.strip()
    if "第" in name or "星期" in name:
        parts = re.findall(
            r"([\u3040-\u30ff\u4e00-\u9fff][\u3040-\u30ff\u4e00-\u9fff々ヶー・（）\(\)\d\s、～\-]{1,44})",
            name,
        )
        if parts:
            name = parts[-1].strip()
    name = re.sub(r"^[^ぁ-んァ-ヶ一-龥々ヶー・（）\(\)\d\s、～\-]+", "", name)
    return name.strip()


def is_area_name(name: str) -> bool:
    if len(name) < 2 or len(name) > 45:
        return False
    if "星期" in name or name.startswith("第"):
        return False
    if name.endswith(")") and "(" not in name:
        return False
    if name.endswith("（") or name.endswith("、"):
        return False
    if name in ("番除外）",) or name.startswith("アメニティ"):
        return False
    if re.fullmatch(r"[一二三四五六日\d\s、]+", name):
        return False
    if not re.search(r"[\u3040-\u30ff\u4e00-\u9fff]{2}", name):
        return False
    return True


def parse_areas_from_text(text: str) -> list[dict]:
    start = text.find("あかしあ台")
    end = text.find("町名", start)
    block = text[start:end if end > start else len(text)]

    seen: set[str] = set()
    districts = []
    for line in block.splitlines():
        line = line.strip()
        if "星期" not in line:
            continue
        # 前行の続き（第4水曜… 清水 星期三,六）
        if line.startswith("第") and not AREA_PATTERN.match(line):
            m_tail = re.search(
                r"([\u3040-\u30ff\u4e00-\u9fff][\u3040-\u30ff\u4e00-\u9fff々ヶー・（）\(\)\d\s、～\-]{1,44}?)"
                r"\s+(星期[一二三四五六日],?(?:[一二三四五六日])?)\s*$",
                line,
            )
            if m_tail:
                name = clean_name(m_tail.group(1))
                days = cn_weekly_days(m_tail.group(2))
                if is_area_name(name) and days and name not in seen:
                    seen.add(name)
                    slug = re.sub(r"[^\w\u3040-\u30ff\u4e00-\u9fff]", "", name)[:28]
                    districts.append(
                        {
                            "id": f"kng-{len(districts)}-{slug}",
                            "name": name,
                            "types": make_types(days),
                        }
                    )
        for m in AREA_PATTERN.finditer(line):
            name = clean_name(m.group(1))
            if not is_area_name(name):
                continue
            days = cn_weekly_days(m.group(2))
            if not days or name in seen:
                continue
            seen.add(name)
            slug = re.sub(r"[^\w\u3040-\u30ff\u4e00-\u9fff]", "", name)[:28] or "area"
            districts.append(
                {
                    "id": f"kng-{len(districts)}-{slug}",
                    "name": name,
                    "types": make_types(days),
                }
            )
    return districts


def main() -> None:
    txt_path = Path(__file__).parent / "kawachinagano-29825.txt"
    if not txt_path.is_file():
        import io
        from pypdf import PdfReader

        url = "https://www.city.kawachinagano.lg.jp/uploaded/attachment/29825.pdf"
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        data = urllib.request.urlopen(req, timeout=30).read()
        text = "\n".join((p.extract_text() or "") for p in PdfReader(io.BytesIO(data)).pages)
        txt_path.write_text(text, encoding="utf-8")

    text = txt_path.read_text(encoding="utf-8")
    districts = parse_areas_from_text(text)

    out = {
        "municipality": "河内長野市",
        "sourceUrl": "https://www.city.kawachinagano.lg.jp/uploaded/attachment/45441.pdf",
        "sourceNote": "もえるごみの毎週曜日のみ。ペットボトル等は「第2・4水曜」などのため未設定（PDF参照）",
        "districts": districts,
    }
    dest = Path(__file__).parent.parent / "src" / "municipality" / "presets" / "kawachinagano.json"
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"wrote {len(districts)} districts -> {dest}")
    for d in districts[:8]:
        b = next(t for t in d["types"] if t["id"] == "burnable")
        print(" ", d["name"], b["days"])


if __name__ == "__main__":
    main()
