"""Đợt ocr-kwe-gg: cách E3 (yake) của khung đo tra-google-do.mjs. Không thuộc app.

Chạy (khung đo tự gọi):  test-ocr\\.venv\\Scripts\\python -I test-ocr/chup-mat-do/tra-google-yake.py < vao.json > ra.json

KHÔNG import run_extract.py (file đó gọi load_dotenv, đọc test-ocr/.env); chỉ import yake + thư viện chuẩn.
Tham số như extract_yake của run_extract.py: KeywordExtractor(lan="vi", n=3, dedupLim=0.9, top=40), tạo lỗi thì lan="en".
Luật: test-ocr/chup-mat-do/tra-google-luat.md mục 4 (E3).

Vào (JSON, UTF-8, stdin):
  {"cases": [{"id": "...", "text": "chữ OCR nhiều dòng"}, ...]}   -> chạy yake + build_query
  {"build_query": [["chuỗi", ...], ...]}                          -> chỉ build_query (để so với bản JS)
Ra (JSON, UTF-8, stdout):
  {"yake": "<phiên bản>", "cases": [{"id", "lan", "cum": [...], "truy_van"} | {"id", "loi": "<tên lỗi>"}]}
  {"build_query": ["truy vấn", ...]}
"""
import importlib.metadata
import json
import re
import sys
import unicodedata

QUERY_WORDS_MAX = 8
_MARKS = re.compile("[̀-ͯ]")
_NON_ALNUM = re.compile("[^a-z0-9]+")


def normalize(s):
    """Giống t1.normalizeText / normalize của src/keywords.js: bỏ dấu, đ -> d, chữ thường, ký tự lạ -> dấu cách."""
    s = unicodedata.normalize("NFD", s if isinstance(s, str) else "")
    s = _MARKS.sub("", s).replace("đ", "d").replace("Đ", "D").lower()
    return _NON_ALNUM.sub(" ", s).strip()


def build_query(words):
    """Bản Python của buildQuery (src/keywords.js): chuẩn hóa, bỏ trùng, giữ thứ tự, tối đa 8 từ."""
    if not isinstance(words, list):
        return ""
    out, seen = [], set()
    for s in words:
        if not isinstance(s, str):
            continue
        for w in normalize(s).split(" "):
            if not w or w in seen:
                continue
            if len(out) >= QUERY_WORDS_MAX:
                return " ".join(out)
            seen.add(w)
            out.append(w)
    return " ".join(out)


def make_extractor():
    import yake
    try:
        return yake.KeywordExtractor(lan="vi", n=3, dedupLim=0.9, top=40), "vi"
    except Exception:
        return yake.KeywordExtractor(lan="en", n=3, dedupLim=0.9, top=40), "en"


def run_cases(cases):
    out = []
    for c in cases:
        cid = c.get("id") if isinstance(c, dict) else None
        try:
            kw, lan = make_extractor()
            text = c.get("text") if isinstance(c, dict) else ""
            phrases = [p for p, _ in kw.extract_keywords(text if isinstance(text, str) else "")]
            out.append({"id": cid, "lan": lan, "cum": phrases, "truy_van": build_query(phrases)})
        except Exception as e:  # chỉ ghi tên lỗi
            out.append({"id": cid, "loi": type(e).__name__})
    return out


def main():
    data = json.loads(sys.stdin.buffer.read().decode("utf-8") or "{}")
    if "build_query" in data:
        res = {"build_query": [build_query(x) for x in data["build_query"]]}
    else:
        res = {"yake": importlib.metadata.version("yake"), "cases": run_cases(data.get("cases") or [])}
    sys.stdout.buffer.write(json.dumps(res, ensure_ascii=False).encode("utf-8"))


if __name__ == "__main__":
    main()
