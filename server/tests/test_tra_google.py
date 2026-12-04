"""POST /tra-google (đợt ocr-kwe-gg vòng 1, P2): tra Google qua SerpApi GIẢ, không mạng.

Kiểm: chuẩn hóa q, định dạng + cắt 10 kết quả, lọc link / ảnh xấu, bộ nhớ đệm (đồng hồ giả), trần cả máy chủ / mỗi
người, thiếu khóa, lỗi SerpApi -> {loi} (máy chủ không sập, /health vẫn 200), khóa không lọt vào log / phản hồi,
AUTH_MODE=supabase thiếu token -> 401, cấu hình (settings.py)."""
from __future__ import annotations

import asyncio
import json
import logging
import socket
import time
import urllib.error
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

import httpx
import pytest

import app as app_module
from conftest import ORIGIN, FakeEngine, make_settings
from settings import Settings, SettingsError, load_settings

# thử đỏ / xanh: chưa có tra_google.py thì file vẫn thu thập được, từng test đỏ riêng (không phải lỗi thu thập)
try:
    import tra_google
except ModuleNotFoundError:
    tra_google = None

KEY = "SERPAPI-KHOA-GIA-bi-mat-9f8e7d"
Q_RIENG = "banh quy bo rieng tu xyz"  # q không được ghi vào log


def thumb(i):
    return f"https://serpapi.com/searches/abc123/images/{i}.jpeg"


def organic(i, **kw):
    r = {"position": i + 1, "title": f"Tiêu đề {i}", "link": f"https://vi.example.com/sp/{i}", "snippet": f"Mô tả {i}",
         "source": f"Nguồn {i}", "thumbnail": thumb(i)}
    r.update(kw)
    return r


def serp_body(results=None, **extra) -> bytes:
    data = {"search_metadata": {"status": "Success"}, "organic_results": [organic(i) for i in range(3)] if results is None else results}
    data.update(extra)
    return json.dumps(data).encode()


def account_body(usage=0, **extra) -> bytes:
    """account.json giả (tên trường theo https://serpapi.com/account-api)."""
    data = {"account_email": "gia@example.com", "plan_searches_left": 250 - usage, "this_month_usage": usage,
            "total_searches_left": 250 - usage}
    data.update(extra)
    return json.dumps(data).encode()


# Câu SerpApi trả khi Google không có kết quả (https://serpapi.com/api-status-and-error-codes)
NO_RESULTS_ERROR = "Google hasn't returned any results for this query."
NO_RESULTS_BODY = json.dumps({"search_metadata": {"status": "Success"}, "error": NO_RESULTS_ERROR,
                              "search_information": {"organic_results_state": "Fully empty"}}).encode()


def is_account(url) -> bool:
    return urlsplit(url).path == "/account.json"


class FakeSerp:
    """SerpApi giả: reply = (status, bytes) hoặc lỗi để ném cho search.json; account = như vậy cho account.json.
    Ghi (url, timeout) lượt tìm vào calls, lượt đọc tài khoản vào account_calls."""

    def __init__(self, reply=None, account=None):
        self.reply = (200, serp_body()) if reply is None else reply
        self.account = (200, account_body(0)) if account is None else account
        self.calls = []
        self.account_calls = []

    def __call__(self, url, timeout):
        if is_account(url):
            self.account_calls.append((url, timeout))
            out = self.account
        else:
            self.calls.append((url, timeout))
            out = self.reply
        if isinstance(out, BaseException):
            raise out
        return out


class Clock:
    def __init__(self, t=1000.0):
        self.t = t

    def __call__(self):
        return self.t


def make_tg_app(fetch=None, clock=None, **kw):
    kw.setdefault("serpapi_key", KEY)
    # trần ngày mặc định (6 ở vòng 2, 25 từ vòng 9) nhỏ hơn số lượt các test trần giờ cần: test trần ngày đặt riêng
    kw.setdefault("tra_google_per_day", 10_000)
    return app_module.create_app(make_settings(**kw), engine=FakeEngine(), tra_google_fetch=fetch or FakeSerp(),
                                 tra_google_clock=clock)


async def _apost(app, payload=None, ip="198.51.100.30", raw=None, headers=None):
    transport = httpx.ASGITransport(app=app, client=(ip, 40000))
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as c:
        h = {"content-type": "application/json", "origin": ORIGIN}
        h.update(headers or {})
        body = raw if raw is not None else json.dumps(payload).encode()
        return await c.post("/tra-google", content=body, headers=h)


def post(app, payload=None, **kw):
    return asyncio.run(_apost(app, payload, **kw))


async def _aget(app, path):
    transport = httpx.ASGITransport(app=app, client=("198.51.100.30", 40000))
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as c:
        return await c.get(path)


def get(app, path):
    return asyncio.run(_aget(app, path))


# ---------------- phần thuần (tra_google.py) ----------------

def test_normalize_q():
    assert tra_google.normalize_q("  Mì  HẢO Hảo\n\t gói ") == "mì hảo hảo gói"
    assert tra_google.normalize_q("x" * 200) == "x" * 200
    for bad in ["", "   \n", "x" * 201, 123, None, ["a"], {"q": "a"}, True]:
        with pytest.raises(tra_google.QueryError) as ei:
            tra_google.normalize_q(bad)
        assert ei.value.status == 400 and ei.value.message


# ---------------- đợt tra-gg-sau P2: chuẩn hóa NFC ----------------
NFC_WORDS = ["Phở bò", "Bánh quế", "Bột ngọt ộ", "Sữa chua"]


def test_normalize_q_nfd_bang_nfc():
    import unicodedata

    for w in NFC_WORDS:
        nfc = unicodedata.normalize("NFC", w)
        nfd = unicodedata.normalize("NFD", w)
        assert nfd != nfc, w
        out = tra_google.normalize_q(nfd)
        assert out == tra_google.normalize_q(nfc) == nfc.lower(), w
        assert unicodedata.normalize("NFC", out) == out


def test_normalize_q_dem_200_ky_tu_sau_nfc():
    import unicodedata

    nfc = unicodedata.normalize("NFC", "ộ" * 200)
    nfd = unicodedata.normalize("NFD", nfc)
    assert len(nfc) == 200 and len(nfd) > 200
    assert tra_google.normalize_q(nfd) == nfc
    with pytest.raises(tra_google.QueryError):
        tra_google.normalize_q(unicodedata.normalize("NFD", "ộ" * 201))


def test_tra_google_nfd_roi_nfc_trung_bo_nho_dem():
    import unicodedata

    for w in NFC_WORDS:
        fake = FakeSerp()
        app = make_tg_app(fake, Clock())
        nfd = unicodedata.normalize("NFD", w)
        nfc = unicodedata.normalize("NFC", w)
        r1 = post(app, {"q": nfd})
        assert r1.status_code == 200 and r1.json()["cache"] is False
        assert len(fake.calls) == 1
        sent = parse_qs(urlsplit(fake.calls[0][0]).query)["q"][0]
        assert sent == nfc.lower() and sent == unicodedata.normalize("NFC", sent)
        slim = app.state.tg_server_limiter
        dlim = app.state.tg_day_limiter
        month = app.state.tg_month_guard
        before = (len(slim._hits["*"]), dlim._count, month._extra)
        assert before == (1, 1, 1)
        r2 = post(app, {"q": nfc}, ip="198.51.100.31")
        assert r2.status_code == 200 and r2.json()["cache"] is True
        assert len(fake.calls) == 1  # SerpApi giả vẫn 1 lần
        assert (len(slim._hits["*"]), dlim._count, month._extra) == before  # trần giờ / ngày / tháng không tăng


def test_tra_google_nfd_200_ky_tu_nfc_duoc_nhan():
    import unicodedata

    nfc = unicodedata.normalize("NFC", "ộ" * 200)
    nfd = unicodedata.normalize("NFD", nfc)
    assert len(nfd) > 200
    fake = FakeSerp()
    r = post(make_tg_app(fake, Clock()), {"q": nfd})
    assert r.status_code == 200
    assert parse_qs(urlsplit(fake.calls[0][0]).query)["q"][0] == nfc


def test_ttl_cache_het_han_va_tran_500():
    clock = Clock()
    c = tra_google.TtlCache(clock=clock)
    assert c.max_items == 500 and c.ttl_s == 7 * 86400
    c.set("a", [1])
    clock.t += 7 * 86400 - 1
    assert c.get("a") == [1]
    clock.t += 2
    assert c.get("a") is None
    for i in range(501):
        c.set(f"k{i}", [i])
    assert len(c) == 500 and c.get("k0") is None and c.get("k500") == [500] and c.get("k1") == [1]


def test_parse_dinh_dang_va_cat_10():
    out = tra_google.parse_results(json.loads(serp_body([organic(i) for i in range(15)])))
    assert len(out) == 10
    assert out[0] == {"tieu_de": "Tiêu đề 0", "link": "https://vi.example.com/sp/0", "mo_ta": "Mô tả 0",
                      "anh_nho": thumb(0), "nguon": "Nguồn 0"}
    assert all(set(r) == {"tieu_de", "link", "mo_ta", "anh_nho", "nguon"} for r in out)


def test_parse_loc_link_va_anh_xau():
    small = "data:image/png;base64," + "A" * 100
    big = "data:image/jpeg;base64," + "A" * (8 * 1024)  # cả chuỗi > 8 KB (vòng 2: trần 8 KB)
    rows = [
        organic(0, link="javascript:alert(1)"),
        organic(1, link="ftp://x.example.com/a"),
        organic(2, link=""),
        organic(3, link=None),
        organic(4, link="data:text/html,<b>x</b>"),
        organic(5, thumbnail="http://img.example.com/khong-https.jpg"),
        organic(6, thumbnail=big),
        organic(7, thumbnail=small),
        organic(8, thumbnail="data:image/svg+xml;base64,PHN2Zz4="),
        organic(9, thumbnail="javascript:alert(1)"),
        organic(10, source=None, link="https://www.Bachhoaxanh.com/a?b=1", thumbnail=None),
        organic(11, link="http://shop.example.vn/x", source=""),
        "khong-phai-dict",
        organic(12, title=None, snippet=123),
    ]
    out = tra_google.parse_results({"organic_results": rows})
    links = [r["link"] for r in out]
    assert links == [f"https://vi.example.com/sp/{i}" for i in (5, 6, 7, 8, 9)] + [
        "https://www.Bachhoaxanh.com/a?b=1", "http://shop.example.vn/x", "https://vi.example.com/sp/12"]
    thumbs = [r["anh_nho"] for r in out]
    assert thumbs[:5] == ["", "", small, "", ""]
    assert thumbs[5] == ""
    assert out[5]["nguon"] == "bachhoaxanh.com"  # thiếu source -> tên miền (chữ thường, bỏ www.)
    assert out[6]["nguon"] == "shop.example.vn"
    assert out[7]["tieu_de"] == "" and out[7]["mo_ta"] == ""


def test_anh_nho_chi_may_serpapi_gstatic_hoac_data_8kb():
    assert tra_google.MAX_THUMB_DATA == 8 * 1024
    # vòng 3 (ảnh nhỏ hướng (b)): máy serpapi.com chỉ nhận đường /searches/…; "https://SERPAPI.com/x.png" chuyển sang bad
    ok = ["https://serpapi.com/searches/a/images/1.jpeg", "https://SERPAPI.com/searches/a/images/2.png",
          "https://encrypted-tbn0.gstatic.com/images?q=tbn:abc", "https://t1.gstatic.com/a.jpg",
          "data:image/png;base64," + "A" * (8 * 1024 - len("data:image/png;base64,"))]
    for v in ok:
        assert tra_google.clean_thumb(v) == v, v
    bad = ["https://img.example.com/a.jpg", "https://serpapi.com.evil.example/a.jpg", "https://evilserpapi.com/a.jpg",
           "https://gstatic.com/a.jpg", "https://gstatic.com.evil.example/a.jpg", "https://evilgstatic.com/a.jpg",
           "https://x.example.com/serpapi.com/a.jpg", "https://x.example.com/?u=.gstatic.com",
           "https://user@evil.example/.gstatic.com", "http://encrypted-tbn0.gstatic.com/a.jpg",
           "https://www.serpapi.com/a.jpg", "https://SERPAPI.com/x.png", "data:image/png;base64," + "A" * (8 * 1024 - len("data:image/png;base64,") + 1),
           "data:image/svg+xml;base64,PHN2Zz4=", "javascript:alert(1)", "", None, 5]
    for v in bad:
        assert tra_google.clean_thumb(v) == "", v


def test_parse_json_la_thieu_organic():
    # JSON lạ vẫn là lỗi (502 ở /tra-google)
    for data in [{}, {"organic_results": "x"}, [], "x", None, {"search_metadata": {}},
                 {"search_metadata": {"status": "Processing"}},
                 {"search_metadata": {"status": "Error"}, "error": "Invalid API key."},
                 {"search_metadata": {"status": "Error"}, "error": NO_RESULTS_ERROR},
                 {"search_metadata": {"status": "Success"}, "organic_results": {"a": 1}}]:
        with pytest.raises(tra_google.SerpApiError):
            tra_google.parse_results(data)


def test_parse_google_khong_co_ket_qua_ra_danh_sach_rong():
    # Đổi theo quyết định điều phối vòng 2 (trước: SerpApiError): theo https://serpapi.com/api-status-and-error-codes,
    # Google không có kết quả -> search_metadata.status "Success" + error "Google hasn't returned any results…".
    # Vòng 3: bỏ ca {"search_metadata": {"status": "Success"}} trống trơn khỏi nhóm này (vẫn ra [] nhưng KHÔNG lưu bộ nhớ
    # đệm: test_parse_chi_luu_khi_chac_khong_co_ket_qua + test_success_thieu_organic_khong_luu_cache_goi_lai).
    for data in [json.loads(NO_RESULTS_BODY), {"error": "Google hasn't returned any results"}]:
        assert tra_google.parse_results(data) == []


def test_search_goi_dung_tham_so_va_het_gio_25():
    fake = FakeSerp()
    out = tra_google.search("mì hảo hảo", KEY, fetch=fake)
    assert len(out) == 3
    url, timeout = fake.calls[0]
    parts = urlsplit(url)
    assert parts.scheme == "https" and parts.hostname == "serpapi.com"
    qs = {k: v[0] for k, v in parse_qs(parts.query).items()}
    assert qs == {"engine": "google", "q": "mì hảo hảo", "gl": "vn", "hl": "vi", "num": "10", "api_key": KEY}
    assert timeout == 25  # đợt tra-gg-sau: 15 -> 25 giây


@pytest.mark.parametrize("reply,kind", [
    ((401, b""), "auth"), ((403, b"{}"), "auth"), ((429, b""), "quota"), ((500, b""), "upstream"),
    ((503, b""), "upstream"), ((404, b""), "upstream"), (TimeoutError("het gio"), "timeout"),
    (OSError("mat mang"), "network"), ((200, b"<html>khong phai json</html>"), "bad_json"),
    ((200, b'{"search_metadata": {}}'), "bad_json"),
])
def test_search_loi_ra_serpapierror(reply, kind):
    with pytest.raises(tra_google.SerpApiError) as ei:
        tra_google.search("q", KEY, fetch=FakeSerp(reply))
    assert ei.value.kind == kind


def test_default_fetch_doi_loi_urllib_khong_mang():
    class Resp:
        status = 200

        def __init__(self, data):
            self.data = data

        def read(self, n=-1):
            return self.data if n < 0 else self.data[:n]

        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

    seen = {}

    def ok(url, timeout):
        seen["timeout"] = timeout
        return Resp(b'{"a": 1}')

    assert tra_google.default_fetch("https://serpapi.com/search.json", 15, opener=ok) == (200, b'{"a": 1}')
    assert seen["timeout"] == 15

    def http_err(url, timeout):
        raise urllib.error.HTTPError(url, 401, "Unauthorized", {}, None)

    assert tra_google.default_fetch("https://serpapi.com/x", 15, opener=http_err)[0] == 401

    def slow(url, timeout):
        raise socket.timeout("timed out")

    with pytest.raises(TimeoutError):
        tra_google.default_fetch("https://serpapi.com/x", 15, opener=slow)

    def slow2(url, timeout):
        raise urllib.error.URLError(socket.timeout("timed out"))

    with pytest.raises(TimeoutError):
        tra_google.default_fetch("https://serpapi.com/x", 15, opener=slow2)

    def huge(url, timeout):
        return Resp(b"x" * (tra_google.MAX_RESPONSE_BYTES + 10))

    status, body = tra_google.default_fetch("https://serpapi.com/x", 15, opener=huge)
    assert status == 200 and len(body) > tra_google.MAX_RESPONSE_BYTES  # quá trần -> search coi là bad_json
    with pytest.raises(tra_google.SerpApiError) as ei:
        tra_google.search("q", KEY, fetch=lambda u, t: (status, body))
    assert ei.value.kind == "bad_json"


def test_default_fetch_khong_di_theo_chuyen_huong():
    """Máy chủ HTTP trên 127.0.0.1 trả 302 sang đường khác: default_fetch (opener mặc định) trả (302, b"") và KHÔNG gọi
    địa chỉ đích; search coi 3xx là lỗi upstream (502)."""
    import http.server
    import threading

    hits = []

    class H(http.server.BaseHTTPRequestHandler):
        def do_GET(self):  # noqa: N802
            hits.append(self.path)
            if self.path.startswith("/dich"):
                body = serp_body()
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return
            self.send_response(302)
            self.send_header("Location", "/dich")
            self.send_header("Content-Length", "0")
            self.end_headers()

        def log_message(self, *a):
            pass

    srv = http.server.HTTPServer(("127.0.0.1", 0), H)
    t = threading.Thread(target=srv.serve_forever, daemon=True)
    t.start()
    try:
        url = f"http://127.0.0.1:{srv.server_address[1]}/search.json"
        status, body = tra_google.default_fetch(url, 5)
        assert status == 302 and body == b""
        assert hits == ["/search.json"]
    finally:
        srv.shutdown()
        srv.server_close()
    with pytest.raises(tra_google.SerpApiError) as ei:
        tra_google.search("q", KEY, fetch=lambda u, t: (302, b""))
    assert ei.value.kind == "upstream"


def test_tra_google_khong_import_httpx():
    src = Path(tra_google.__file__).read_text(encoding="utf-8")
    assert "httpx" not in src and "urllib.request" in src


# ---------------- POST /tra-google ----------------

def test_tra_google_thanh_cong_dinh_dang_va_cors():
    fake = FakeSerp((200, serp_body([organic(i) for i in range(12)])))
    app = make_tg_app(fake)
    r = post(app, {"q": "  Mì HẢO hảo  "})
    assert r.status_code == 200
    j = r.json()
    assert set(j) == {"ket_qua", "cache"} and j["cache"] is False and len(j["ket_qua"]) == 10
    assert r.headers.get("access-control-allow-origin") == ORIGIN
    assert len(fake.calls) == 1
    assert parse_qs(urlsplit(fake.calls[0][0]).query)["q"] == ["mì hảo hảo"]
    assert KEY not in r.text


def test_tra_google_preflight_cors():
    app = make_tg_app()
    r = asyncio.run(_preflight(app))
    assert r.status_code == 200 and r.headers["access-control-allow-origin"] == ORIGIN


async def _preflight(app):
    transport = httpx.ASGITransport(app=app, client=("198.51.100.30", 1))
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as c:
        return await c.options("/tra-google", headers={"Origin": ORIGIN, "Access-Control-Request-Method": "POST",
                                                        "Access-Control-Request-Headers": "content-type, authorization"})


def test_bo_nho_dem_cung_q_goi_1_lan_het_7_ngay_goi_lai():
    clock = Clock()
    fake = FakeSerp()
    app = make_tg_app(fake, clock)
    a = post(app, {"q": "Sữa Vinamilk"})
    b = post(app, {"q": "  sữa   VINAMILK "})
    assert a.status_code == b.status_code == 200
    assert a.json()["cache"] is False and b.json()["cache"] is True
    assert a.json()["ket_qua"] == b.json()["ket_qua"]
    assert len(fake.calls) == 1
    clock.t += 7 * 86400 + 1
    c = post(app, {"q": "sữa vinamilk"})
    assert c.status_code == 200 and c.json()["cache"] is False and len(fake.calls) == 2


def test_tran_moi_nguoi_mac_dinh_10_cache_khong_tinh_luot():
    assert Settings().tra_google_user_per_hour == 10
    clock = Clock()
    fake = FakeSerp()
    app = make_tg_app(fake, clock)
    for i in range(10):
        assert post(app, {"q": f"mon {i}"}).status_code == 200
    # lượt thứ 11 (q mới) bị chặn TRƯỚC khi gọi SerpApi
    r = post(app, {"q": "mon 10"})
    assert r.status_code == 429 and set(r.json()) == {"loi", "ma"} and r.json()["ma"] == "user_cap" and int(r.headers["retry-after"]) > 0
    assert len(fake.calls) == 10
    # người khác (IP khác, AUTH_MODE=off) vẫn được
    assert post(app, {"q": "mon 10"}, ip="198.51.100.31").status_code == 200
    # sau 1 giờ người cũ được lại
    clock.t += 3601
    assert post(app, {"q": "mon 11"}).status_code == 200


def test_cache_trung_khong_tinh_vao_luot_moi_nguoi():
    fake = FakeSerp()
    app = make_tg_app(fake, Clock(), tra_google_user_per_hour=2)
    assert post(app, {"q": "a b"}).status_code == 200
    for _ in range(5):
        r = post(app, {"q": "a b"})
        assert r.status_code == 200 and r.json()["cache"] is True
    assert post(app, {"q": "c d"}).status_code == 200
    assert post(app, {"q": "e f"}).status_code == 429
    assert len(fake.calls) == 2


def test_tran_ca_may_chu_mac_dinh_30_chi_dem_luot_goi_that():
    assert Settings().tra_google_per_hour == 30
    clock = Clock()
    fake = FakeSerp()
    app = make_tg_app(fake, clock)
    n = 0
    for ip in range(4):
        for j in range(8):
            if n == 30:
                break
            assert post(app, {"q": f"sp {ip} {j}"}, ip=f"198.51.100.{40 + ip}").status_code == 200
            n += 1
    assert len(fake.calls) == 30
    r = post(app, {"q": "sp moi"}, ip="198.51.100.60")
    assert r.status_code == 429 and set(r.json()) == {"loi", "ma"} and r.json()["ma"] == "hour_cap" and int(r.headers["retry-after"]) > 0
    assert r.headers.get("access-control-allow-origin") == ORIGIN
    assert len(fake.calls) == 30
    # q đã có trong bộ nhớ đệm vẫn trả được khi đã chạm trần
    r = post(app, {"q": "sp 0 0"}, ip="198.51.100.61")
    assert r.status_code == 200 and r.json()["cache"] is True
    clock.t += 3601
    assert post(app, {"q": "sp moi"}, ip="198.51.100.60").status_code == 200


def test_thieu_khoa_503_khong_goi_serpapi():
    fake = FakeSerp()
    app = make_tg_app(fake, serpapi_key="")
    r = post(app, {"q": "mì"})
    assert r.status_code == 503 and set(r.json()) == {"loi", "ma"} and r.json()["ma"] == "no_key" and r.json()["loi"]
    assert r.headers.get("access-control-allow-origin") == ORIGIN
    assert fake.calls == []
    assert get(app, "/health").status_code == 200


@pytest.mark.parametrize("reply,status,ma", [
    ((401, b""), 502, "upstream"), ((403, b""), 502, "upstream"), ((429, b""), 503, "upstream_quota"),
    ((500, b""), 502, "upstream"), ((503, b""), 502, "upstream"),
    (TimeoutError("het gio"), 503, "upstream_timeout"), (OSError("mat mang"), 502, "upstream"),
    ((200, b"<html>"), 502, "upstream"),
    ((200, b'{"search_metadata": {"status": "Processing"}}'), 502, "upstream"),
    ((200, b'{"organic_results": {"a": 1}}'), 502, "upstream"),
    ((302, b""), 502, "upstream"),
])
def test_loi_serpapi_ra_loi_may_chu_khong_sap(reply, status, ma):
    fake = FakeSerp(reply)
    app = make_tg_app(fake)
    r = post(app, {"q": "mì"})
    assert r.status_code == status
    assert set(r.json()) == {"loi", "ma"} and r.json()["ma"] == ma and isinstance(r.json()["loi"], str) and r.json()["loi"]
    assert r.headers.get("access-control-allow-origin") == ORIGIN
    assert get(app, "/health").status_code == 200
    # lỗi không vào bộ nhớ đệm: lượt sau gọi lại
    post(app, {"q": "mì"})
    assert len(fake.calls) == 2


def test_loi_la_trong_ham_goi_van_co_cors_500():
    def boom(url, timeout):
        if is_account(url):
            return 200, account_body(0)
        raise ValueError("loi la " + KEY)

    app = make_tg_app(boom)
    r = post(app, {"q": "mì"})
    assert r.status_code == 500 and set(r.json()) == {"loi", "ma"} and r.json()["ma"] == "server_error"
    assert r.headers.get("access-control-allow-origin") == ORIGIN
    assert KEY not in r.text
    assert get(app, "/health").status_code == 200


@pytest.mark.parametrize("payload,raw", [
    ({"q": ""}, None), ({"q": "   "}, None), ({"q": 123}, None), ({"q": None}, None), ({"q": "x" * 201}, None),
    ({}, None), ({"query": "mì"}, None), (["mì"], None), (None, b"khong phai json"), (None, b""),
    (None, json.dumps({"q": "a" * 10000}).encode()),
])
def test_q_sai_400_khong_goi_serpapi(payload, raw):
    fake = FakeSerp()
    app = make_tg_app(fake)
    r = post(app, payload, raw=raw)
    assert r.status_code == 400 and set(r.json()) == {"loi", "ma"} and r.json()["ma"] == "bad_q" and r.json()["loi"]
    assert r.headers.get("access-control-allow-origin") == ORIGIN
    assert fake.calls == []


def test_than_json_long_qua_sau_400():
    raw = b"[" * 4000  # ≤ 4 KB nhưng lồng sâu hơn giới hạn đệ quy của json -> RecursionError
    assert len(raw) <= 4096
    fake = FakeSerp()
    r = post(make_tg_app(fake), raw=raw)
    assert r.status_code == 400 and r.json() == {"loi": tra_google.MSG_BAD_BODY, "ma": "bad_q"}
    assert r.headers.get("access-control-allow-origin") == ORIGIN
    r = post(make_tg_app(fake), raw=b'{"q": ' + b"[" * 4000 + b"}")
    assert r.status_code == 400 and r.json() == {"loi": tra_google.MSG_BAD_BODY, "ma": "bad_q"}
    assert fake.calls == [] and fake.account_calls == []


def test_google_khong_co_ket_qua_200_rong_va_luu_bo_nho_dem():
    fake = FakeSerp((200, NO_RESULTS_BODY))
    app = make_tg_app(fake, Clock())
    a = post(app, {"q": "zzqxw vvkpt"})
    assert a.status_code == 200 and a.json() == {"ket_qua": [], "cache": False}
    b = post(app, {"q": "ZZQXW  vvkpt"})
    assert b.status_code == 200 and b.json() == {"ket_qua": [], "cache": True}
    assert len(fake.calls) == 1


def test_luot_serpapi_loi_van_tinh_tran_gio():
    fake = FakeSerp((500, b""))
    app = make_tg_app(fake, Clock(), tra_google_per_hour=2)
    assert post(app, {"q": "a"}).status_code == 502
    assert post(app, {"q": "b"}, ip="198.51.100.31").status_code == 502
    r = post(app, {"q": "c"}, ip="198.51.100.32")
    assert r.status_code == 429 and len(fake.calls) == 2


def test_cua_so_truot_nha_luot_cu_giua_gio_retry_after_dung_giay():
    clock = Clock(1000.0)
    fake = FakeSerp()
    app = make_tg_app(fake, clock, tra_google_per_hour=2)
    assert post(app, {"q": "a"}).status_code == 200            # lượt lúc 1000
    clock.t = 2000.0
    assert post(app, {"q": "b"}, ip="198.51.100.31").status_code == 200  # lượt lúc 2000
    clock.t = 3000.0
    r = post(app, {"q": "c"}, ip="198.51.100.32")
    assert r.status_code == 429 and r.headers["retry-after"] == "1600"  # lượt 1000 hết hạn lúc 4600
    assert "1600" in r.json()["loi"]
    clock.t = 4599.0
    r = post(app, {"q": "c"}, ip="198.51.100.32")
    assert r.status_code == 429 and r.headers["retry-after"] == "1"
    clock.t = 4600.0  # giữa giờ: lượt 1000 được nhả, lượt 2000 vẫn còn
    assert post(app, {"q": "c"}, ip="198.51.100.32").status_code == 200
    r = post(app, {"q": "d"}, ip="198.51.100.33")
    assert r.status_code == 429 and r.headers["retry-after"] == str(2000 + 3600 - 4600)
    assert len(fake.calls) == 3


def test_tran_ngay_mac_dinh_25_dem_luot_that_theo_ngay_utc():
    # vòng 9 (04/12/2026): chủ dự án nâng mặc định 6 -> 25
    assert Settings().tra_google_per_day == 25
    clock = Clock(1000.0)  # 1000 giây sau 00:00 UTC ngày 1970-01-01
    fake = FakeSerp((200, serp_body()))
    app = make_tg_app(fake, clock, tra_google_per_day=3)
    assert post(app, {"q": "a"}).status_code == 200
    fake.reply = (500, b"")
    assert post(app, {"q": "b"}, ip="198.51.100.31").status_code == 502  # lượt lỗi vẫn tính
    fake.reply = (200, serp_body())
    assert post(app, {"q": "c"}, ip="198.51.100.32").status_code == 200
    r = post(app, {"q": "d"}, ip="198.51.100.33")
    assert r.status_code == 429 and set(r.json()) == {"loi", "ma"} and r.json()["ma"] == "day_cap" and r.json()["loi"]
    assert r.headers["retry-after"] == str(86400 - 1000)
    assert r.headers.get("access-control-allow-origin") == ORIGIN
    assert len(fake.calls) == 3 and len(fake.account_calls) == 1  # bị chặn trước khi đọc tài khoản / gọi
    # bộ nhớ đệm vẫn trả được
    assert post(app, {"q": "a"}, ip="198.51.100.34").json()["cache"] is True
    clock.t = 86400.0  # sang ngày UTC mới
    assert post(app, {"q": "d"}, ip="198.51.100.33").status_code == 200
    assert len(fake.calls) == 4


def test_tran_gio_chan_thi_khong_tieu_luot_ngay():
    clock = Clock(1000.0)
    fake = FakeSerp()
    app = make_tg_app(fake, clock, tra_google_per_hour=1, tra_google_per_day=2)
    assert post(app, {"q": "a"}).status_code == 200
    r = post(app, {"q": "b"}, ip="198.51.100.31")
    assert r.status_code == 429 and r.json()["loi"] == tra_google.MSG_SERVER_CAP.format(retry=3600)
    clock.t += 3601
    assert post(app, {"q": "b"}, ip="198.51.100.31").status_code == 200  # lượt ngày thứ 2
    clock.t += 3601
    r = post(app, {"q": "c"}, ip="198.51.100.32")
    assert r.status_code == 429 and r.json()["loi"] != tra_google.MSG_SERVER_CAP.format(retry=3600)
    assert len(fake.calls) == 2


# ---------------- vòng 9: trần ngày mặc định 25 (chủ dự án nâng từ 6, 04/12/2026) ----------------

def tg_app_tu_env(env, fake, clock):
    """App dựng từ load_settings(env) THẬT (không qua make_tg_app, vốn đặt trần ngày 10.000)."""
    return app_module.create_app(load_settings(env), engine=FakeEngine(), tra_google_fetch=fake, tra_google_clock=clock)


def chay_den_tran_ngay(app, fake, n_qua):
    """Gửi n_qua lượt khác câu, khác IP (AUTH_MODE=off: khác IP = khác người, không chạm 10 / người / giờ
    hay trần IP / phút): tất cả phải 200; lượt n_qua + 1 phải 429 day_cap. Trả phản hồi lượt bị chặn."""
    for i in range(n_qua):
        r = post(app, {"q": f"tran ngay {i}"}, ip=f"198.51.100.{100 + i}")
        assert r.status_code == 200, (i + 1, r.status_code, r.text)
    assert len(fake.calls) == n_qua
    return post(app, {"q": "tran ngay vuot"}, ip="198.51.100.200")


def test_mac_dinh_env_trong_tran_ngay_25_cac_tran_khac_giu_nguyen():
    s = load_settings({})
    assert s.tra_google_per_day == 25
    # giữ nguyên: trần tháng 200, trần giờ máy chủ 30, 10 / người / giờ, bộ nhớ đệm 7 ngày
    assert s.tra_google_month_cap == 200 and s.tra_google_per_hour == 30 and s.tra_google_user_per_hour == 10
    assert s.tra_google_cache_days == 7
    assert tra_google.CACHE_MAX_ITEMS == 500 and tra_google.CACHE_TTL_S == 7 * 86400


def test_mac_dinh_luot_25_qua_luot_26_bi_chan_day_cap():
    clock = Clock(1000.0)  # 1000 giây sau 00:00 UTC
    fake = FakeSerp(account=(200, account_body(0)))
    app = tg_app_tu_env({"SERPAPI_KEY": KEY}, fake, clock)
    r = chay_den_tran_ngay(app, fake, 25)
    assert r.status_code == 429 and set(r.json()) == {"loi", "ma"} and r.json()["ma"] == "day_cap"
    assert r.headers["retry-after"] == str(86400 - 1000)  # tới 00:00 UTC hôm sau
    assert len(fake.calls) == 25  # lượt 26 không gọi SerpApi
    clock.t = 86400.0  # sang ngày UTC mới
    assert post(app, {"q": "tran ngay vuot"}, ip="198.51.100.201").status_code == 200


def test_tra_google_per_day_dat_ro_5_thang_mac_dinh():
    # lần chạy thật dùng TRA_GOOGLE_PER_DAY=5: đặt rõ vẫn thắng mặc định 25
    assert load_settings({"TRA_GOOGLE_PER_DAY": "5"}).tra_google_per_day == 5
    clock = Clock(1000.0)
    fake = FakeSerp(account=(200, account_body(0)))
    app = tg_app_tu_env({"SERPAPI_KEY": KEY, "TRA_GOOGLE_PER_DAY": "5"}, fake, clock)
    r = chay_den_tran_ngay(app, fake, 5)
    assert r.status_code == 429 and r.json()["ma"] == "day_cap"
    assert r.headers["retry-after"] == str(86400 - 1000)
    assert len(fake.calls) == 5


def test_tran_thang_qua_account_api():
    clock = Clock(1000.0)
    fake = FakeSerp(account=(200, account_body(198)))
    app = make_tg_app(fake, clock)  # TRA_GOOGLE_MONTH_CAP mặc định 200
    assert Settings().tra_google_month_cap == 200
    assert post(app, {"q": "a"}).status_code == 200   # 198 + 0 < 200
    assert post(app, {"q": "b"}, ip="198.51.100.31").status_code == 200  # 198 + 1 < 200
    r = post(app, {"q": "c"}, ip="198.51.100.32")      # 198 + 2 ≥ 200
    assert r.status_code == 429 and set(r.json()) == {"loi", "ma"} and r.json()["ma"] == "month_cap"
    assert "đã dùng hết lượt tra Google của tháng" in r.json()["loi"]
    assert r.headers.get("access-control-allow-origin") == ORIGIN
    assert len(fake.calls) == 2 and len(fake.account_calls) == 1  # account đọc 1 lần, giữ ACCOUNT_TTL_S (2 phút)
    url, timeout = fake.account_calls[0]
    parts = urlsplit(url)
    assert parts.scheme == "https" and parts.hostname == "serpapi.com" and parts.path == "/account.json"
    assert parse_qs(parts.query) == {"api_key": [KEY]}
    # q đã có trong bộ nhớ đệm vẫn trả được
    assert post(app, {"q": "a"}, ip="198.51.100.33").json()["cache"] is True
    # sau ACCOUNT_TTL_S đọc lại account (SerpApi đếm lại từ 0 ở kỳ mới) -> được tra tiếp
    clock.t += tra_google.ACCOUNT_TTL_S + 1
    fake.account = (200, account_body(0))
    assert post(app, {"q": "c"}, ip="198.51.100.32").status_code == 200
    assert len(fake.account_calls) == 2 and len(fake.calls) == 3


def test_tran_thang_dat_bien():
    fake = FakeSerp(account=(200, account_body(4)))
    app = make_tg_app(fake, Clock(), tra_google_month_cap=5)
    assert post(app, {"q": "a"}).status_code == 200
    assert post(app, {"q": "b"}, ip="198.51.100.31").status_code == 429
    assert len(fake.calls) == 1


@pytest.mark.parametrize("account", [
    (500, b""), (401, b""), (429, b""), (200, b"<html>"), (200, b"{}"), (200, b'{"this_month_usage": "12"}'),
    (200, b'{"this_month_usage": true}'), (200, b'{"this_month_usage": -1}'), (200, b"[]"),
    TimeoutError("het gio"), OSError("mat mang"), ValueError("la"),
])
def test_account_loi_503_khong_goi_tim_kiem(account):
    fake = FakeSerp(account=account)
    app = make_tg_app(fake, Clock())
    r = post(app, {"q": "mì"})
    assert r.status_code == 503 and set(r.json()) == {"loi", "ma"} and r.json()["ma"] == "account_error" and r.json()["loi"]
    assert r.headers.get("access-control-allow-origin") == ORIGIN
    assert fake.calls == [] and len(fake.account_calls) == 1
    assert get(app, "/health").status_code == 200
    # lỗi không được nhớ: lượt sau đọc lại account
    fake.account = (200, account_body(0))
    assert post(app, {"q": "mì"}).status_code == 200
    assert len(fake.account_calls) == 2 and len(fake.calls) == 1


def test_q_200_ky_tu_duoc():
    app = make_tg_app()
    assert post(app, {"q": "x" * 200}).status_code == 200


def test_gioi_han_ip_dung_truoc():
    fake = FakeSerp()
    app = make_tg_app(fake, rate_limit_per_min=2)
    assert post(app, {"q": "a"}).status_code == 200
    assert post(app, {"q": "b"}).status_code == 200
    r = post(app, {"q": "c"})
    assert r.status_code == 429 and set(r.json()) == {"loi", "ma"} and r.json()["ma"] == "ip_cap" and "retry-after" in r.headers
    assert len(fake.calls) == 2


def test_auth_supabase_thieu_token_401_khong_goi_serpapi():
    from test_auth import make_sb_app

    fake = FakeSerp()
    app = make_sb_app(serpapi_key=KEY)
    app.state.tra_google_fetch = fake
    r = post(app, {"q": "mì"})
    assert r.status_code == 401 and set(r.json()) == {"loi", "ma"} and r.json()["ma"] == "auth"
    assert r.headers.get("access-control-allow-origin") == ORIGIN
    assert fake.calls == []
    r = post(app, {"q": "mì"}, headers={"authorization": "Bearer rac.rac.rac"})
    assert r.status_code == 401 and fake.calls == []


def test_auth_supabase_co_token_dung_qua_va_dem_theo_nguoi():
    from test_auth import es256, make_sb_app

    fake = FakeSerp()
    app = make_sb_app(serpapi_key=KEY, tra_google_user_per_hour=1)
    app.state.tra_google_fetch = fake
    h = {"authorization": "Bearer " + es256()}
    assert post(app, {"q": "mì"}, headers=h).status_code == 200
    # cùng người, IP khác: vẫn bị chặn (đếm theo user id)
    assert post(app, {"q": "phở"}, headers=h, ip="198.51.100.99").status_code == 429
    assert len(fake.calls) == 1


# ---------------- trường "ma" của thân lỗi (vòng 2 lượt B: app phân biệt loại lỗi) ----------------

MA_DU_KIEN = {"bad_q", "auth", "auth_error", "ip_cap", "user_cap", "hour_cap", "day_cap", "month_cap", "no_key",
              "account_error", "upstream", "upstream_quota", "upstream_timeout", "server_error"}


def test_ma_loi_danh_sach_va_bang_serpapi():
    assert set(tra_google.ERROR_CODES) == MA_DU_KIEN
    # mỗi loại lỗi SerpApi có mã HTTP, câu, Retry-After và "ma" nằm trong danh sách
    for kind, reply in tra_google.ERROR_REPLIES.items():
        assert len(reply) == 4 and reply[3] in MA_DU_KIEN, kind


def test_ma_supabase_loi_503_auth_error_khong_goi_serpapi():
    from test_auth import FakeSupabase, es256, make_sb_app

    fake = FakeSerp()
    app = make_sb_app(FakeSupabase(jwks=OSError("mat mang")), serpapi_key=KEY)
    app.state.tra_google_fetch = fake
    r = post(app, {"q": "mì"}, headers={"authorization": "Bearer " + es256()})
    assert r.status_code == 503 and set(r.json()) == {"loi", "ma"} and r.json()["ma"] == "auth_error"
    assert r.headers.get("access-control-allow-origin") == ORIGIN
    assert fake.calls == []


def test_ma_tran_thang_429_khong_retry_after_khac_tran_gio():
    # app nhận ra hết lượt tháng nhờ "ma" (429 trần tháng không có Retry-After)
    fake = FakeSerp(account=(200, account_body(200)))
    r = post(make_tg_app(fake, Clock()), {"q": "a"})
    assert r.status_code == 429 and "retry-after" not in r.headers
    assert r.json() == {"loi": tra_google.MSG_MONTH_CAP, "ma": "month_cap"}


def test_thanh_cong_khong_co_truong_ma():
    r = post(make_tg_app(), {"q": "mì"})
    assert r.status_code == 200 and "ma" not in r.json()


def test_khoa_va_q_khong_co_trong_log_va_phan_hoi(caplog):
    caplog.set_level(logging.DEBUG)
    texts = []
    # ảnh nhỏ hợp lệ có thể ở máy serpapi.com (vòng 2): test này dùng ảnh gstatic để "serpapi.com" trong phản hồi chỉ
    # có thể là URL gọi SerpApi bị lộ
    gs = serp_body([organic(i, thumbnail=f"https://t{i}.gstatic.com/a.jpg") for i in range(3)])
    app = make_tg_app(FakeSerp((200, gs)))
    texts.append(post(app, {"q": Q_RIENG}).text)
    texts.append(post(app, {"q": Q_RIENG}).text)  # trúng bộ nhớ đệm
    for reply in [(401, b""), (429, b""), (500, b""), TimeoutError("het gio " + KEY + " " + Q_RIENG),
                  OSError("https://serpapi.com/search.json?api_key=" + KEY), (200, b"<html>" + KEY.encode())]:
        a = make_tg_app(FakeSerp(reply))
        texts.append(post(a, {"q": Q_RIENG}).text)

    def boom(url, timeout):
        if is_account(url):
            return 200, account_body(0)
        raise ValueError(url)

    def account_boom(url, timeout):
        raise ValueError(url)  # account.json lỗi lạ -> 503, câu lỗi không lộ URL / khóa

    texts.append(post(make_tg_app(boom), {"q": Q_RIENG}).text)
    texts.append(post(make_tg_app(account_boom), {"q": Q_RIENG}).text)
    texts.append(post(make_tg_app(FakeSerp(), serpapi_key=""), {"q": Q_RIENG}).text)
    log_text = caplog.text
    assert "serpapi gọi" in log_text and "cache trúng" in log_text and "/tra-google 200" in log_text
    for secret in [KEY, Q_RIENG, "banh quy", "serpapi.com", "api_key", "het gio", "search.json", "account.json"]:
        assert secret not in log_text, f"log có {secret!r}"
        for t in texts:
            assert secret not in t, f"phản hồi có {secret!r}"
    assert not any(rec.exc_info for rec in caplog.records)


# ---------------- cấu hình ----------------

def test_settings_mac_dinh_va_doc_bien():
    s = load_settings({})
    assert s.serpapi_key == "" and s.tra_google_per_hour == 30 and s.tra_google_user_per_hour == 10
    assert s.tra_google_cache_days == 7 and s.tra_google_per_day == 25 and s.tra_google_month_cap == 200
    s = load_settings({"SERPAPI_KEY": "  " + KEY + " ", "TRA_GOOGLE_PER_HOUR": "5", "TRA_GOOGLE_USER_PER_HOUR": "2",
                       "TRA_GOOGLE_CACHE_DAYS": "3", "TRA_GOOGLE_PER_DAY": "4", "TRA_GOOGLE_MONTH_CAP": "150"})
    assert s.serpapi_key == KEY and s.tra_google_per_hour == 5 and s.tra_google_user_per_hour == 2
    assert s.tra_google_cache_days == 3 and s.tra_google_per_day == 4 and s.tra_google_month_cap == 150
    assert KEY not in repr(s) and KEY not in str(s)


@pytest.mark.parametrize("name,value", [
    ("TRA_GOOGLE_PER_HOUR", "abc"), ("TRA_GOOGLE_PER_HOUR", "0"), ("TRA_GOOGLE_PER_HOUR", "-1"),
    ("TRA_GOOGLE_USER_PER_HOUR", "1.5"), ("TRA_GOOGLE_USER_PER_HOUR", "0"), ("TRA_GOOGLE_CACHE_DAYS", "bay"),
    ("TRA_GOOGLE_CACHE_DAYS", "0"), ("SERPAPI_KEY", "co khoang trang"),
    ("TRA_GOOGLE_PER_DAY", "sau"), ("TRA_GOOGLE_PER_DAY", "0"), ("TRA_GOOGLE_PER_DAY", "-6"), ("TRA_GOOGLE_PER_DAY", "6.5"),
    ("TRA_GOOGLE_MONTH_CAP", "hai tram"), ("TRA_GOOGLE_MONTH_CAP", "0"), ("TRA_GOOGLE_MONTH_CAP", "1e3"),
])
def test_settings_gia_tri_la_khong_khoi_dong_chi_neu_ten(name, value):
    with pytest.raises(SettingsError) as ei:
        load_settings({name: value})
    msg = str(ei.value)
    assert name in msg and value not in msg


def test_thieu_serpapi_key_van_khoi_dong_ocr_chay():
    app = app_module.create_app(load_settings({}), engine=FakeEngine())
    assert get(app, "/health").status_code == 200


def test_cache_days_doi_thoi_gian_het_han():
    clock = Clock()
    fake = FakeSerp()
    app = make_tg_app(fake, clock, tra_google_cache_days=1)
    post(app, {"q": "mì"})
    clock.t += 86400 + 1
    post(app, {"q": "mì"})
    assert len(fake.calls) == 2


# ---------------- vòng 3: nhiều yêu cầu cùng lúc không vượt trần ----------------

class SlowSerp(FakeSerp):
    """Như FakeSerp nhưng đọc account.json chậm (chạy trong threadpool): yêu cầu thứ 2 kịp tới trong lúc yêu cầu 1 chờ."""

    def __init__(self, *a, delay=0.3, **kw):
        super().__init__(*a, **kw)
        self.delay = delay

    def __call__(self, url, timeout):
        if is_account(url):
            time.sleep(self.delay)
        return super().__call__(url, timeout)


async def _apost_cung_luc(app, reqs):
    return await asyncio.gather(*[_apost(app, payload, ip=ip) for payload, ip in reqs])


def post_cung_luc(app, reqs):
    """Gửi các yêu cầu SONG SONG trên cùng một app (cùng vòng lặp sự kiện), trả theo thứ tự gửi."""
    return asyncio.run(_apost_cung_luc(app, reqs))


def test_song_song_tran_ngay_1_chi_1_luot():
    fake = SlowSerp()
    app = make_tg_app(fake, Clock(1000.0), tra_google_per_day=1)
    rs = post_cung_luc(app, [({"q": "song song a"}, "198.51.100.70"), ({"q": "song song b"}, "198.51.100.71")])
    assert sorted(r.status_code for r in rs) == [200, 429]
    bad = next(r for r in rs if r.status_code == 429)
    assert bad.json()["ma"] == "day_cap" and bad.headers["retry-after"] == str(86400 - 1000)
    assert len(fake.calls) == 1


def test_song_song_tran_nguoi_1_chi_1_luot():
    fake = SlowSerp()
    app = make_tg_app(fake, Clock(), tra_google_user_per_hour=1)
    ip = "198.51.100.72"  # AUTH_MODE=off: cùng IP = cùng người
    rs = post_cung_luc(app, [({"q": "nguoi a"}, ip), ({"q": "nguoi b"}, ip)])
    assert sorted(r.status_code for r in rs) == [200, 429]
    bad = next(r for r in rs if r.status_code == 429)
    assert bad.json()["ma"] == "user_cap" and int(bad.headers["retry-after"]) > 0
    assert len(fake.calls) == 1


def test_song_song_tran_thang_con_1_luot():
    fake = SlowSerp(account=(200, account_body(199)))  # TRA_GOOGLE_MONTH_CAP mặc định 200: còn đúng 1 lượt
    app = make_tg_app(fake, Clock())
    rs = post_cung_luc(app, [({"q": "thang a"}, "198.51.100.73"), ({"q": "thang b"}, "198.51.100.74")])
    assert sorted(r.status_code for r in rs) == [200, 429]
    bad = next(r for r in rs if r.status_code == 429)
    assert bad.json() == {"loi": tra_google.MSG_MONTH_CAP, "ma": "month_cap"} and "retry-after" not in bad.headers
    assert len(fake.calls) == 1


def test_song_song_chi_doc_account_1_lan():
    fake = SlowSerp()
    app = make_tg_app(fake, Clock())
    rs = post_cung_luc(app, [({"q": "acc a"}, "198.51.100.75"), ({"q": "acc b"}, "198.51.100.76")])
    assert [r.status_code for r in rs] == [200, 200]
    assert len(fake.account_calls) == 1 and len(fake.calls) == 2


def test_month_guard_luot_ghi_trong_luc_doc_van_con():
    g = tra_google.MonthGuard(11, clock=Clock())
    g.record()                      # lượt trước lúc đọc: account.json đã tính
    snap = g.extra_snapshot()
    g.record()                      # lượt ghi TRONG lúc đang đọc account.json
    g.set_usage(10, since=snap)
    assert not g.allowed()          # 10 + 1 (lượt trong lúc đọc) ≥ 11
    g2 = tra_google.MonthGuard(11, clock=Clock())
    g2.record()
    g2.set_usage(10, since=g2.extra_snapshot())  # không có lượt nào trong lúc đọc
    assert g2.allowed()
    g2.set_usage(10)                # không truyền since: như cũ (bỏ hết phần cộng thêm)
    assert g2.allowed()


# ---------------- vòng 3: "không có kết quả" chỉ lưu khi chắc chắn ----------------

SUCCESS_TRONG = json.dumps({"search_metadata": {"status": "Success"}}).encode()
SUCCESS_ERROR = json.dumps({"search_metadata": {"status": "Success"}, "error": NO_RESULTS_ERROR}).encode()
SUCCESS_FULLY_EMPTY = json.dumps({"search_metadata": {"status": "Success"},
                                  "search_information": {"organic_results_state": "Fully empty"}}).encode()


def test_parse_chi_luu_khi_chac_khong_co_ket_qua():
    for body in [NO_RESULTS_BODY, SUCCESS_ERROR, SUCCESS_FULLY_EMPTY]:
        p = tra_google.parse_detail(json.loads(body))
        assert p.results == [] and p.cacheable is True, body
    for data in [json.loads(SUCCESS_TRONG),
                 {"search_metadata": {"status": "Success"},
                  "search_information": {"organic_results_state": "Results for exact spelling"}},
                 {"error": "Google hasn't returned any results"}]:
        p = tra_google.parse_detail(data)
        assert p.results == [] and p.cacheable is False, data
    p = tra_google.parse_detail(json.loads(serp_body()))
    assert len(p.results) == 3 and p.cacheable is True


def test_success_thieu_organic_khong_luu_cache_goi_lai(caplog):
    caplog.set_level(logging.INFO)
    fake = FakeSerp((200, SUCCESS_TRONG))
    app = make_tg_app(fake, Clock())
    a = post(app, {"q": Q_RIENG})
    assert a.status_code == 200 and a.json() == {"ket_qua": [], "cache": False}
    b = post(app, {"q": Q_RIENG})
    assert b.status_code == 200 and b.json() == {"ket_qua": [], "cache": False}
    assert len(fake.calls) == 2  # lần 2 cùng q GỌI LẠI
    assert "tra-google: không có organic (không lưu)" in caplog.text
    assert Q_RIENG not in caplog.text


@pytest.mark.parametrize("body", [SUCCESS_ERROR, SUCCESS_FULLY_EMPTY])
def test_khong_co_ket_qua_chac_chan_luu_cache(body):
    fake = FakeSerp((200, body))
    app = make_tg_app(fake, Clock())
    assert post(app, {"q": "zz qq"}).json() == {"ket_qua": [], "cache": False}
    assert post(app, {"q": "zz qq"}).json() == {"ket_qua": [], "cache": True}
    assert len(fake.calls) == 1


@pytest.mark.parametrize("reply,status,ma", [
    ((200, json.dumps({"search_metadata": {"status": "Error"}, "error": NO_RESULTS_ERROR}).encode()), 502, "upstream"),
    ((401, b""), 502, "upstream"), ((429, b""), 503, "upstream_quota"),
])
def test_status_error_401_429_van_loi(reply, status, ma):
    fake = FakeSerp(reply)
    r = post(make_tg_app(fake, Clock()), {"q": "mì"})
    assert r.status_code == status and r.json()["ma"] == ma


# ---------------- vòng 3: ảnh nhỏ hướng (b), "\" trong URL, hết giờ account ----------------

def test_anh_nho_serpapi_chi_duong_searches():
    ok = ["https://serpapi.com/searches/x/images/y.jpeg", "https://serpapi.com/searches/abc123/images/0.jpeg"]
    for v in ok:
        assert tra_google.clean_thumb(v) == v, v
    bad = ["https://serpapi.com/search.json", "https://serpapi.com/search.json?api_key=x", "https://serpapi.com/",
           "https://serpapi.com", "https://www.serpapi.com/searches/x/images/y.jpeg",
           "http://serpapi.com/searches/x/images/y.jpeg", "https://serpapi.com.evil/searches/x/images/y.jpeg",
           "https://serpapi.com.evil.example/searches/x/images/y.jpeg", "https://serpapi.com/searchesx/y.jpeg",
           "https://serpapi.com/searches", "https://serpapi.com/searches/../search.json",
           "https://serpapi.com/searches/%2e%2e/search.json", "https://serpapi.com/searches/x/./y.jpeg",
           "https://serpapi.com/x/searches/y.jpeg"]
    for v in bad:
        assert tra_google.clean_thumb(v) == "", v


def test_dem_anh_nho_bi_bo_moi_luot_goi_that(caplog):
    caplog.set_level(logging.INFO)
    rows = [organic(0), organic(1, thumbnail="https://img.example.com/a.jpg"), organic(2, thumbnail=None),
            organic(3, thumbnail="https://serpapi.com/search.json")]
    app = make_tg_app(FakeSerp((200, serp_body(rows))), Clock())
    r = post(app, {"q": "anh nho"})
    assert [x["anh_nho"] for x in r.json()["ket_qua"]] == [thumb(0), "", "", ""]
    assert caplog.text.count("tra-google: bỏ 2/3 ảnh nhỏ") == 1
    post(app, {"q": "anh nho"})  # trúng bộ nhớ đệm: không đếm lại
    assert caplog.text.count("ảnh nhỏ") == 1
    assert "img.example.com" not in caplog.text and "search.json" not in caplog.text


def test_http_url_tu_choi_dau_gach_nguoc():
    v = "https://evil.example\\.gstatic.com/a"
    assert tra_google._http_url(v, ("https",)) == ""
    assert tra_google.clean_thumb(v) == "" and tra_google.clean_link(v) == ""


def test_doc_account_het_gio_5_giay():
    assert tra_google.ACCOUNT_TIMEOUT_S == 5 and tra_google.SERPAPI_TIMEOUT_S == 25  # đợt tra-gg-sau: 15 -> 25
    fake = FakeSerp(account=(200, account_body(3)))
    assert tra_google.read_account_usage(KEY, fetch=fake) == 3
    assert fake.account_calls[0][1] == 5
    fake2 = FakeSerp()
    assert post(make_tg_app(fake2, Clock()), {"q": "mì"}).status_code == 200
    assert fake2.account_calls[0][1] == 5 and fake2.calls[0][1] == 25


# ---------------- đợt tra-gg-sau P1 + P4: chờ SerpApi 25 giây, giữ account 120 giây ----------------

def test_search_detail_truyen_het_gio_25_cho_fetch():
    fake = FakeSerp()
    tra_google.search_detail("mì", KEY, fake)
    assert fake.calls[0][1] == 25
    # câu lỗi hết giờ nêu đúng số giây đang dùng
    assert "25 giây" in tra_google.ERROR_REPLIES["timeout"][1]


def test_month_guard_giu_120_giay():
    assert tra_google.ACCOUNT_TTL_S == 120
    clock = Clock(0.0)
    g = tra_google.MonthGuard(200, clock=clock)  # ttl mặc định = ACCOUNT_TTL_S
    assert g.ttl_s == 120
    assert g.needs_refresh()
    g.set_usage(5)
    clock.t = 119.0
    assert not g.needs_refresh()
    clock.t = 120.0
    assert g.needs_refresh()


def test_app_doc_lai_account_dung_sau_120_giay():
    clock = Clock(1000.0)
    fake = FakeSerp(account=(200, account_body(3)))
    app = make_tg_app(fake, clock)
    assert app.state.tg_month_guard.ttl_s == 120
    assert post(app, {"q": "a"}).status_code == 200
    assert len(fake.account_calls) == 1
    clock.t = 1119.0
    assert post(app, {"q": "b"}, ip="198.51.100.31").status_code == 200
    assert len(fake.account_calls) == 1  # 119 giây: còn giữ
    clock.t = 1120.0
    assert post(app, {"q": "c"}, ip="198.51.100.32").status_code == 200
    assert len(fake.account_calls) == 2  # đúng 120 giây: đọc lại
    assert len(fake.calls) == 3


def test_app_py_van_truyen_account_ttl():
    src = Path(app_module.__file__).read_text(encoding="utf-8")
    assert "tra_google.MonthGuard(settings.tra_google_month_cap, tra_google.ACCOUNT_TTL_S, tg_clock)" in src


# ---------------- vòng 4: kết quả CUỐI rỗng chỉ lưu khi chắc chắn rỗng (mọi đường) ----------------
# Kết quả cuối rỗng (không có khóa organic_results, danh sách rỗng, hoặc mọi mục bị lọc) -> chỉ lưu khi
# search_metadata.status == "Success" VÀ (error chứa NO_RESULTS_PHRASE sau khi hạ chữ thường HOẶC
# organic_results_state hạ chữ thường == "fully empty"). Có ≥ 1 mục: như cũ (lưu).

def _success(**extra):
    data = {"search_metadata": {"status": "Success"}}
    data.update(extra)
    return data


LINK_SAI = [organic(0, link="javascript:alert(1)"), organic(1, link="ftp://x.example.com/a"), organic(2, link=None),
            "khong-phai-dict"]
LOI_HOA = "Google HASN'T RETURNED ANY RESULTS for this query."


def test_v4_parse_ket_qua_cuoi_rong_chi_luu_khi_chac():
    khong_luu = [
        _success(organic_results=[]),                                   # (a) [] + Success, không dấu hiệu
        _success(organic_results=LINK_SAI),                             # (c) mọi mục link sai
        _success(organic_results=[],
                 search_information={"organic_results_state": "Results for exact spelling"}),
        {"organic_results": []},                                        # không có status
        {"organic_results": [], "error": NO_RESULTS_ERROR},             # có câu nhưng không có status "Success"
        {"search_metadata": {"status": "Processing"}, "organic_results": [],
         "search_information": {"organic_results_state": "Fully empty"}},
    ]
    for data in khong_luu:
        p = tra_google.parse_detail(data)
        assert p.results == [] and p.cacheable is False, data
    luu = [
        _success(organic_results=[], search_information={"organic_results_state": "Fully empty"}),  # (b)
        _success(organic_results=[], search_information={"organic_results_state": "FULLY EMPTY"}),
        _success(organic_results=LINK_SAI, search_information={"organic_results_state": "Fully Empty"}),
        _success(error=LOI_HOA),                                                                    # (d)
        _success(organic_results=[], error=LOI_HOA),
        _success(organic_results=LINK_SAI, error=NO_RESULTS_ERROR),
    ]
    for data in luu:
        p = tra_google.parse_detail(data)
        assert p.results == [] and p.cacheable is True, data
    # có ≥ 1 mục: lưu như cũ (kể cả khi có mục bị lọc, không cần dấu hiệu)
    p = tra_google.parse_detail(_success(organic_results=LINK_SAI + [organic(5)]))
    assert len(p.results) == 1 and p.cacheable is True


@pytest.mark.parametrize("data", [
    _success(organic_results=[]),        # (a)
    _success(organic_results=LINK_SAI),  # (c)
])
def test_v4_rong_khong_chac_khong_luu_goi_lai(data, caplog):
    caplog.set_level(logging.INFO)
    fake = FakeSerp((200, json.dumps(data).encode()))
    app = make_tg_app(fake, Clock())
    assert post(app, {"q": Q_RIENG}).json() == {"ket_qua": [], "cache": False}
    assert post(app, {"q": Q_RIENG}).json() == {"ket_qua": [], "cache": False}
    assert len(fake.calls) == 2
    assert "tra-google: không có organic (không lưu)" in caplog.text
    assert Q_RIENG not in caplog.text


@pytest.mark.parametrize("data", [
    _success(organic_results=[], search_information={"organic_results_state": "Fully empty"}),  # (b)
    _success(error=LOI_HOA),                                                                    # (d)
])
def test_v4_rong_chac_chan_luu(data):
    fake = FakeSerp((200, json.dumps(data).encode()))
    app = make_tg_app(fake, Clock())
    assert post(app, {"q": "zz rong"}).json() == {"ket_qua": [], "cache": False}
    assert post(app, {"q": "zz rong"}).json() == {"ket_qua": [], "cache": True}
    assert len(fake.calls) == 1
