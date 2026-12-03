"""POST /tra-google (đợt ocr-kwe-gg vòng 1, P2): tra Google qua SerpApi GIẢ, không mạng.

Kiểm: chuẩn hóa q, định dạng + cắt 10 kết quả, lọc link / ảnh xấu, bộ nhớ đệm (đồng hồ giả), trần cả máy chủ / mỗi
người, thiếu khóa, lỗi SerpApi -> {loi} (máy chủ không sập, /health vẫn 200), khóa không lọt vào log / phản hồi,
AUTH_MODE=supabase thiếu token -> 401, cấu hình (settings.py)."""
from __future__ import annotations

import asyncio
import json
import logging
import socket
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


def organic(i, **kw):
    r = {"position": i + 1, "title": f"Tiêu đề {i}", "link": f"https://vi.example.com/sp/{i}", "snippet": f"Mô tả {i}",
         "source": f"Nguồn {i}", "thumbnail": f"https://img.example.com/{i}.jpg"}
    r.update(kw)
    return r


def serp_body(results=None, **extra) -> bytes:
    data = {"search_metadata": {"status": "Success"}, "organic_results": [organic(i) for i in range(3)] if results is None else results}
    data.update(extra)
    return json.dumps(data).encode()


class FakeSerp:
    """SerpApi giả: reply = (status, bytes) hoặc lỗi để ném; ghi lại (url, timeout) mỗi lần gọi."""

    def __init__(self, reply=None):
        self.reply = (200, serp_body()) if reply is None else reply
        self.calls = []

    def __call__(self, url, timeout):
        self.calls.append((url, timeout))
        if isinstance(self.reply, BaseException):
            raise self.reply
        return self.reply


class Clock:
    def __init__(self, t=1000.0):
        self.t = t

    def __call__(self):
        return self.t


def make_tg_app(fetch=None, clock=None, **kw):
    kw.setdefault("serpapi_key", KEY)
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
                      "anh_nho": "https://img.example.com/0.jpg", "nguon": "Nguồn 0"}
    assert all(set(r) == {"tieu_de", "link", "mo_ta", "anh_nho", "nguon"} for r in out)


def test_parse_loc_link_va_anh_xau():
    small = "data:image/png;base64," + "A" * 100
    big = "data:image/jpeg;base64," + "A" * (50 * 1024)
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


def test_parse_json_la_thieu_organic():
    for data in [{}, {"organic_results": "x"}, [], "x", None, {"error": "Google hasn't returned any results"}]:
        with pytest.raises(tra_google.SerpApiError):
            tra_google.parse_results(data)


def test_search_goi_dung_tham_so_va_het_gio_15():
    fake = FakeSerp()
    out = tra_google.search("mì hảo hảo", KEY, fetch=fake)
    assert len(out) == 3
    url, timeout = fake.calls[0]
    parts = urlsplit(url)
    assert parts.scheme == "https" and parts.hostname == "serpapi.com"
    qs = {k: v[0] for k, v in parse_qs(parts.query).items()}
    assert qs == {"engine": "google", "q": "mì hảo hảo", "gl": "vn", "hl": "vi", "num": "10", "api_key": KEY}
    assert timeout == 15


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
    assert r.status_code == 429 and set(r.json()) == {"loi"} and int(r.headers["retry-after"]) > 0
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
    assert r.status_code == 429 and set(r.json()) == {"loi"} and int(r.headers["retry-after"]) > 0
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
    assert r.status_code == 503 and set(r.json()) == {"loi"} and r.json()["loi"]
    assert r.headers.get("access-control-allow-origin") == ORIGIN
    assert fake.calls == []
    assert get(app, "/health").status_code == 200


@pytest.mark.parametrize("reply,status", [
    ((401, b""), 502), ((403, b""), 502), ((429, b""), 503), ((500, b""), 502), ((503, b""), 502),
    (TimeoutError("het gio"), 503), (OSError("mat mang"), 502), ((200, b"<html>"), 502),
    ((200, b'{"search_metadata": {"status": "Success"}}'), 502), ((200, b'{"organic_results": {"a": 1}}'), 502),
])
def test_loi_serpapi_ra_loi_may_chu_khong_sap(reply, status):
    fake = FakeSerp(reply)
    app = make_tg_app(fake)
    r = post(app, {"q": "mì"})
    assert r.status_code == status
    assert set(r.json()) == {"loi"} and isinstance(r.json()["loi"], str) and r.json()["loi"]
    assert r.headers.get("access-control-allow-origin") == ORIGIN
    assert get(app, "/health").status_code == 200
    # lỗi không vào bộ nhớ đệm: lượt sau gọi lại
    post(app, {"q": "mì"})
    assert len(fake.calls) == 2


def test_loi_la_trong_ham_goi_van_co_cors_500():
    def boom(url, timeout):
        raise ValueError("loi la " + KEY)

    app = make_tg_app(boom)
    r = post(app, {"q": "mì"})
    assert r.status_code in (500, 502) and set(r.json()) == {"loi"}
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
    assert r.status_code == 400 and set(r.json()) == {"loi"} and r.json()["loi"]
    assert r.headers.get("access-control-allow-origin") == ORIGIN
    assert fake.calls == []


def test_q_200_ky_tu_duoc():
    app = make_tg_app()
    assert post(app, {"q": "x" * 200}).status_code == 200


def test_gioi_han_ip_dung_truoc():
    fake = FakeSerp()
    app = make_tg_app(fake, rate_limit_per_min=2)
    assert post(app, {"q": "a"}).status_code == 200
    assert post(app, {"q": "b"}).status_code == 200
    r = post(app, {"q": "c"})
    assert r.status_code == 429 and set(r.json()) == {"loi"} and "retry-after" in r.headers
    assert len(fake.calls) == 2


def test_auth_supabase_thieu_token_401_khong_goi_serpapi():
    from test_auth import make_sb_app

    fake = FakeSerp()
    app = make_sb_app(serpapi_key=KEY)
    app.state.tra_google_fetch = fake
    r = post(app, {"q": "mì"})
    assert r.status_code == 401 and set(r.json()) == {"loi"}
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


def test_khoa_va_q_khong_co_trong_log_va_phan_hoi(caplog):
    caplog.set_level(logging.DEBUG)
    texts = []
    app = make_tg_app(FakeSerp())
    texts.append(post(app, {"q": Q_RIENG}).text)
    texts.append(post(app, {"q": Q_RIENG}).text)  # trúng bộ nhớ đệm
    for reply in [(401, b""), (429, b""), (500, b""), TimeoutError("het gio " + KEY + " " + Q_RIENG),
                  OSError("https://serpapi.com/search.json?api_key=" + KEY), (200, b"<html>" + KEY.encode())]:
        a = make_tg_app(FakeSerp(reply))
        texts.append(post(a, {"q": Q_RIENG}).text)

    def boom(url, timeout):
        raise ValueError(url)

    texts.append(post(make_tg_app(boom), {"q": Q_RIENG}).text)
    texts.append(post(make_tg_app(FakeSerp(), serpapi_key=""), {"q": Q_RIENG}).text)
    log_text = caplog.text
    assert "serpapi gọi" in log_text and "cache trúng" in log_text and "/tra-google 200" in log_text
    for secret in [KEY, Q_RIENG, "banh quy", "serpapi.com", "api_key", "het gio", "search.json"]:
        assert secret not in log_text, f"log có {secret!r}"
        for t in texts:
            assert secret not in t, f"phản hồi có {secret!r}"
    assert not any(rec.exc_info for rec in caplog.records)


# ---------------- cấu hình ----------------

def test_settings_mac_dinh_va_doc_bien():
    s = load_settings({})
    assert s.serpapi_key == "" and s.tra_google_per_hour == 30 and s.tra_google_user_per_hour == 10
    assert s.tra_google_cache_days == 7
    s = load_settings({"SERPAPI_KEY": "  " + KEY + " ", "TRA_GOOGLE_PER_HOUR": "5", "TRA_GOOGLE_USER_PER_HOUR": "2",
                       "TRA_GOOGLE_CACHE_DAYS": "3"})
    assert s.serpapi_key == KEY and s.tra_google_per_hour == 5 and s.tra_google_user_per_hour == 2
    assert s.tra_google_cache_days == 3
    assert KEY not in repr(s) and KEY not in str(s)


@pytest.mark.parametrize("name,value", [
    ("TRA_GOOGLE_PER_HOUR", "abc"), ("TRA_GOOGLE_PER_HOUR", "0"), ("TRA_GOOGLE_PER_HOUR", "-1"),
    ("TRA_GOOGLE_USER_PER_HOUR", "1.5"), ("TRA_GOOGLE_USER_PER_HOUR", "0"), ("TRA_GOOGLE_CACHE_DAYS", "bay"),
    ("TRA_GOOGLE_CACHE_DAYS", "0"), ("SERPAPI_KEY", "co khoang trang"),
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
