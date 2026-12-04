"""Đợt tra-gg-sau P3: TÊN loại lỗi trong nhật ký khi đọc account.json / gọi SerpApi lỗi (SerpApi GIẢ, không mạng).

Tên lấy từ danh sách cố định (ssl, timeout, network, http_<mã 100–599>, http_other, json, field, other), KHÔNG bao
giờ từ str(e) / e.reason / thân phản hồi. Phản hồi lỗi (mã HTTP, "ma", Retry-After) giữ NGUYÊN như trước đợt này;
câu loi giữ nguyên, trừ câu hết giờ nêu số giây theo hằng SERPAPI_TIMEOUT_S (15 -> 25). Bảng OLD_* dưới đây ghi cứng
hành vi cũ (câu chép từ 5bead41), không so với ERROR_REPLIES hiện tại."""
from __future__ import annotations

import logging
import re
import socket
import ssl
import urllib.error

import pytest

from test_tra_google import KEY, Clock, FakeSerp, account_body, is_account, make_tg_app, post, serp_body

import tra_google

TOKEN = "TOKEN-GIA-eyJhbGciOi.bi-mat.123"
EMAIL = "gia@example.com"  # có trong account_body
Q = "banh quy bo rieng tu xyz nhat ky"
CERT_MSG = "[SSL: CERTIFICATE_VERIFY_FAILED] certificate verify failed for https://serpapi.com/search.json?api_key=" + KEY
NAME_RE = re.compile(r"^(ssl|timeout|network|json|field|other|http_other|http_[1-5][0-9][0-9])$")
# chuỗi không bao giờ được có trong nhật ký của máy chủ
FORBIDDEN = [KEY, TOKEN, EMAIL, Q, "banh quy", "api_key", "serpapi.com", "http://", "https://", "CERTIFICATE",
             "certificate"]


class Resp:
    """Phản hồi giả của opener urllib: read() trả thân hoặc ném lỗi (ssl.SSLError lúc đọc)."""

    status = 200

    def __init__(self, data=b"", read_error=None):
        self.data = data
        self.read_error = read_error

    def read(self, n=-1):
        if self.read_error is not None:
            raise self.read_error
        return self.data if n < 0 else self.data[:n]

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


def http_error(code):
    def opener(url, timeout):
        raise urllib.error.HTTPError(url, code, "x", {}, None)
    return opener


def raising(exc_factory):
    def opener(url, timeout):
        raise exc_factory()
    return opener


def returning(data=b"", read_error=None):
    def opener(url, timeout):
        return Resp(data, read_error)
    return opener


def ssl_cert_error():
    return urllib.error.URLError(ssl.SSLCertVerificationError(1, CERT_MSG))


# (tên ca, opener giả của urllib, tên mong đợi). Mọi ca đi qua default_fetch thật (đường urllib của máy chủ).
NET_CASES = [
    ("ssl_mo", raising(ssl_cert_error), "ssl"),
    ("ssl_doc", returning(read_error=ssl.SSLError(1, CERT_MSG)), "ssl"),
    ("timeout_socket", raising(lambda: socket.timeout("timed out " + KEY)), "timeout"),
    ("timeout_urlerror", raising(lambda: urllib.error.URLError(socket.timeout("timed out " + KEY))), "timeout"),
    ("dns", raising(lambda: urllib.error.URLError(socket.gaierror(11001, "getaddrinfo failed https://serpapi.com"))),
     "network"),
    ("tu_choi", raising(lambda: ConnectionRefusedError(10061, "refused https://serpapi.com/?api_key=" + KEY)), "network"),
    ("401", http_error(401), "http_401"),
    ("403", http_error(403), "http_403"),
    ("429", http_error(429), "http_429"),
    ("500", http_error(500), "http_500"),
    ("302", http_error(302), "http_302"),
    ("999", http_error(999), "http_other"),
    ("json_hong", returning(b"<html>khong phai json " + KEY.encode() + b"</html>"), "json"),
    ("qua_lon", returning(b"x" * (tra_google.MAX_RESPONSE_BYTES + 10)), "json"),
]
SEARCH_EXTRA = [("field", returning(b'{"organic_results": {"a": 1}}'), "field")]
ACCOUNT_EXTRA = [
    ("thieu_usage", returning(b'{"account_email": "' + EMAIL.encode() + b'"}'), "field"),
    ("sai_kieu", returning(b'{"account_email": "' + EMAIL.encode() + b'", "this_month_usage": "12"}'), "field"),
]

# Phản hồi CŨ (trước đợt tra-gg-sau) của từng ca: (mã HTTP, ma, Retry-After)
_UP = (502, "upstream", None)
OLD_SEARCH = {
    "ssl_mo": _UP, "ssl_doc": _UP, "timeout_socket": (503, "upstream_timeout", "30"),
    "timeout_urlerror": (503, "upstream_timeout", "30"), "dns": _UP, "tu_choi": _UP, "401": _UP, "403": _UP,
    "429": (503, "upstream_quota", "3600"), "500": _UP, "302": _UP, "999": _UP, "json_hong": _UP, "qua_lon": _UP,
    "field": _UP,
}
OLD_SEARCH_KIND = {
    "ssl_mo": "network", "ssl_doc": "network", "timeout_socket": "timeout", "timeout_urlerror": "timeout",
    "dns": "network", "tu_choi": "network", "401": "auth", "403": "auth", "429": "quota", "500": "upstream",
    "302": "upstream", "999": "upstream", "json_hong": "bad_json", "qua_lon": "bad_json", "field": "bad_json",
}
OLD_ACCOUNT = (503, "account_error", None)  # mọi lỗi account.json
# Câu `loi` CŨ ghi cứng (ERROR_REPLIES / MSG_ACCOUNT_ERROR của server/tra_google.py ở 5bead41), theo kind.
OLD_LOI = {
    "auth": "Dịch vụ tra Google từ chối yêu cầu của máy chủ. Thử lại sau.",
    "quota": "Dịch vụ tra Google đang hết lượt. Thử lại sau.",
    "upstream": "Dịch vụ tra Google đang lỗi. Thử lại sau.",
    "network": "Máy chủ không kết nối được dịch vụ tra Google. Thử lại sau.",
    "bad_json": "Không đọc được kết quả tra Google. Thử lại sau.",
}
# Câu hết giờ cũ (dựng bằng f-string từ SERPAPI_TIMEOUT_S = 15 ở 5bead41), chỉ để ghi lại.
OLD_LOI_TIMEOUT_15 = "Dịch vụ tra Google không trả lời trong 15 giây. Thử lại sau."
# Đổi có chủ ý ở đợt tra-gg-sau (15 -> 25 theo SERPAPI_TIMEOUT_S): câu hết giờ hiện tại, ghi cứng.
NEW_LOI_TIMEOUT_25 = "Dịch vụ tra Google không trả lời trong 25 giây. Thử lại sau."
OLD_LOI_ACCOUNT = "Không kiểm được số lượt tra Google còn lại của tháng. Thử lại sau."


def expected_loi(kind: str) -> str:
    """Câu loi mong đợi của kind: câu cũ ghi cứng, riêng hết giờ là câu 25 giây (đổi có chủ ý)."""
    return NEW_LOI_TIMEOUT_25 if kind == "timeout" else OLD_LOI[kind]


def fetch_for(path, opener):
    """fetch giả: đường `path` ("account" / "search") đi qua default_fetch với opener lỗi; đường kia trả bình thường."""
    def fetch(url, timeout):
        if (path == "account") == is_account(url):
            return tra_google.default_fetch(url, timeout, opener=opener)
        return (200, account_body(0)) if is_account(url) else (200, serp_body())
    return fetch


def server_log(caplog) -> str:
    """Chỉ nhật ký của máy chủ (bỏ nhật ký của httpx: thư viện test, không chạy trong máy chủ)."""
    out = []
    for rec in caplog.records:
        if rec.name.startswith(("httpx", "httpcore")):
            continue
        out.append(rec.getMessage())
        if rec.exc_text:
            out.append(rec.exc_text)
    return "\n".join(out)


def leaks(text: str) -> list:
    return [s for s in FORBIDDEN if s in text]


def run_case(path, opener, caplog):
    caplog.clear()
    fake = fetch_for(path, opener)
    app = make_tg_app(fake, Clock())
    r = post(app, {"q": Q}, headers={"authorization": "Bearer " + TOKEN})
    return r, server_log(caplog)


def reply_of(r):
    return r.status_code, r.json().get("ma"), r.headers.get("retry-after")


# ---------------- phản hồi giữ nguyên (bảng cũ; câu hết giờ 15 -> 25 giây là đổi có chủ ý) ----------------

def test_cau_het_gio_chi_doi_so_giay():
    """Câu hết giờ mới chỉ khác câu cũ ở số giây (15 -> 25), phần chữ còn lại giữ nguyên."""
    assert NEW_LOI_TIMEOUT_25 == OLD_LOI_TIMEOUT_15.replace("15", "25")


@pytest.mark.parametrize("name,opener,_n", NET_CASES + SEARCH_EXTRA, ids=[c[0] for c in NET_CASES + SEARCH_EXTRA])
def test_tim_phan_hoi_giu_nguyen(name, opener, _n, caplog):
    caplog.set_level(logging.DEBUG)
    r, _ = run_case("search", opener, caplog)
    assert reply_of(r) == OLD_SEARCH[name]
    assert r.json()["loi"] == expected_loi(OLD_SEARCH_KIND[name])
    assert not leaks(r.text)


@pytest.mark.parametrize("name,opener,_n", NET_CASES + ACCOUNT_EXTRA, ids=[c[0] for c in NET_CASES + ACCOUNT_EXTRA])
def test_account_phan_hoi_giu_nguyen(name, opener, _n, caplog):
    caplog.set_level(logging.DEBUG)
    r, _ = run_case("account", opener, caplog)
    assert reply_of(r) == OLD_ACCOUNT
    assert r.json()["loi"] == OLD_LOI_ACCOUNT
    assert not leaks(r.text)


# ---------------- tên lỗi trong nhật ký ----------------

@pytest.mark.parametrize("name,opener,want", NET_CASES + SEARCH_EXTRA, ids=[c[0] for c in NET_CASES + SEARCH_EXTRA])
def test_tim_log_ten_loi(name, opener, want, caplog):
    caplog.set_level(logging.DEBUG)
    r, text = run_case("search", opener, caplog)
    line = f"tra-google: serpapi lỗi {OLD_SEARCH_KIND[name]} {want}"
    assert line in text.splitlines(), text
    assert leaks(text) == [], text


@pytest.mark.parametrize("name,opener,want", NET_CASES + ACCOUNT_EXTRA, ids=[c[0] for c in NET_CASES + ACCOUNT_EXTRA])
def test_account_log_ten_loi(name, opener, want, caplog):
    caplog.set_level(logging.DEBUG)
    r, text = run_case("account", opener, caplog)
    assert f"tra-google: account lỗi {want}" in text.splitlines(), text
    assert leaks(text) == [], text


def test_ten_loi_phan_thuan():
    """search_detail / read_account_usage gắn log_name; tên luôn thuộc danh sách cố định."""
    for name, opener, want in NET_CASES + SEARCH_EXTRA:
        with pytest.raises(tra_google.SerpApiError) as ei:
            tra_google.search_detail(Q, KEY, lambda u, t, o=opener: tra_google.default_fetch(u, t, opener=o))
        assert ei.value.log_name == want, name
        assert ei.value.kind == OLD_SEARCH_KIND[name], name
        assert NAME_RE.match(ei.value.log_name)
    for name, opener, want in NET_CASES + ACCOUNT_EXTRA:
        with pytest.raises(tra_google.AccountError) as ei:
            tra_google.read_account_usage(KEY, lambda u, t, o=opener: tra_google.default_fetch(u, t, opener=o))
        assert ei.value.log_name == want, name
        assert NAME_RE.match(ei.value.log_name)
    # lỗi lạ của hàm gọi (không phải mạng) ở account -> other
    with pytest.raises(tra_google.AccountError) as ei:
        tra_google.read_account_usage(KEY, lambda u, t: (_ for _ in ()).throw(ValueError("la " + KEY)))
    assert ei.value.log_name == "other"


@pytest.mark.parametrize("status,want", [(99, "http_other"), (100, "http_100"), (302, "http_302"), (599, "http_599"),
                                         (600, "http_other"), (999, "http_other"), (-1, "http_other"),
                                         (True, "http_other"), ("401", "http_other")])
def test_ten_http_trong_khoang(status, want):
    with pytest.raises(tra_google.SerpApiError) as ei:
        tra_google.search_detail(Q, KEY, lambda u, t: (status, b""))
    assert ei.value.log_name == want
    with pytest.raises(tra_google.AccountError) as ei2:
        tra_google.read_account_usage(KEY, lambda u, t: (status, b""))
    assert ei2.value.log_name == want


@pytest.mark.parametrize("name,want", [
    ("http_100", "http_100"), ("http_599", "http_599"), ("http_401", "http_401"),
    ("http_600", "other"), ("http_099", "other"), ("http_1²3", "other"), ("http_١٠٠", "other"),
    ("http_1000", "other"), ("http_40", "other"), ("http_401\n", "other"), ("HTTP_401", "other"), (401, "other"),
])
def test_safe_log_name_chi_chu_so_ascii(name, want):
    """http_<mã> chỉ nhận đúng 3 chữ số ASCII 100–599 (chữ số mũ / chữ số Ả Rập -> other, không ném lỗi)."""
    assert tra_google.safe_log_name(name) == want


def test_loi_gan_ten_chu_so_la_thanh_other():
    assert tra_google.SerpApiError("upstream", "http_1²3").log_name == "other"
    assert tra_google.SerpApiError("upstream", "http_١٠٠").log_name == "other"
    assert tra_google.AccountError("http_1²3").log_name == "other"


def test_ten_khong_lay_tu_cau_loi():
    """Câu lỗi lạ trông giống tên ("http_401", "ssl") không được chép: tên chỉ theo LOẠI lỗi."""
    with pytest.raises(tra_google.SerpApiError) as ei:
        tra_google.search_detail(Q, KEY, lambda u, t: (_ for _ in ()).throw(OSError("ssl http_401 " + KEY)))
    assert ei.value.log_name == "network" and KEY not in ei.value.log_name
    with pytest.raises(tra_google.SerpApiError) as ei:
        tra_google.search_detail(Q, KEY, lambda u, t: (_ for _ in ()).throw(TimeoutError("network " + KEY)))
    assert ei.value.log_name == "timeout"


def test_mau_sai_log_chep_cau_loi_bi_bat():
    """Mẫu sai: một hàm log chép str(e) của lỗi SSL thì lộ URL có khóa + chữ CERTIFICATE; leaks() bắt được."""
    e = ssl_cert_error()
    bad_line = f"tra-google: serpapi lỗi network {e}"
    assert leaks(bad_line), bad_line
    assert KEY in bad_line and "CERTIFICATE" in bad_line
    e2 = urllib.error.URLError(socket.gaierror(11001, "getaddrinfo failed https://serpapi.com"))
    assert leaks(f"tra-google: account lỗi {e2.reason}")
    # bản đúng: chỉ kind + tên
    assert leaks("tra-google: serpapi lỗi network ssl") == []
