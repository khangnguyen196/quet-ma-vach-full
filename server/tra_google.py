"""Tra Google qua SerpApi cho POST /tra-google (đợt ocr-kwe-gg vòng 1): phần thuần, test được không cần FastAPI.

- normalize_q: chữ thường, gộp khoảng trắng, rồi NFC (đợt tra-gg-sau); rỗng / > 200 ký tự (sau NFC) / không phải chuỗi
  -> QueryError (400).
- TtlCache: bộ nhớ đệm trong RAM (tối đa 500 mục, 7 ngày; đồng hồ truyền vào được). Mất khi máy chủ ngủ / khởi động lại.
- HourLimiter: đếm lượt trong 3.600 giây gần nhất (cửa sổ trượt, RAM), cho trần cả máy chủ và trần mỗi người.
- UtcDayLimiter: trần ngày UTC cả máy chủ (vòng 2). MonthGuard + read_account_usage: trần tháng qua account.json của
  SerpApi (miễn phí, không tính lượt: https://serpapi.com/account-api), giữ 2 phút (ACCOUNT_TTL_S 120, đợt tra-gg-sau;
  trước 10 phút) + cộng lượt đã gọi từ lúc đọc; đọc account hết giờ 5 giây (ACCOUNT_TIMEOUT_S, vòng 3).
- search: gọi SerpApi bằng urllib của thư viện chuẩn (KHÔNG dùng thư viện HTTP của requirements-dev: ảnh Docker không có), engine=google, gl=vn, hl=vi,
  num=10, hết giờ 25 giây (đợt tra-gg-sau; trước 15); hàm gọi mạng (fetch) truyền vào được để test. Lỗi ->
  SerpApiError(kind, log_name), không kèm câu lỗi gốc (câu lỗi của urllib có thể chứa URL có khóa); log_name = tên
  loại lỗi cho nhật ký, danh sách cố định (đợt tra-gg-sau).
- parse_results / parse_detail: organic_results -> tối đa 10 mục {tieu_de, link, mo_ta, anh_nho, nguon}; parse_detail
  thêm cờ cacheable ([] chỉ lưu khi chắc chắn Google không có kết quả, mọi đường dẫn tới [] (vòng 4)) + số ảnh nhỏ
  bị bỏ (vòng 3).

Không ghi log ở đây. Không bao giờ đưa khóa / URL / q vào câu lỗi.
"""
from __future__ import annotations

import json
import math
import re
import socket
import ssl
import time
import unicodedata
import urllib.error
import urllib.request
from collections import OrderedDict, deque
from urllib.parse import urlencode, urlsplit

MAX_Q_LEN = 200
MAX_RESULTS = 10
SERPAPI_URL = "https://serpapi.com/search.json"
# Chờ SerpApi tìm (đợt tra-gg-sau: 15 -> 25): lần chạy thật vòng 11 của đợt ocr-kwe-gg chờ ~14,8 giây, sát 15; hết
# giờ thì người dùng thấy lỗi trong khi lượt có thể vẫn bị SerpApi trừ. App chờ 45 giây (src/tra-google.js).
SERPAPI_TIMEOUT_S = 25
ACCOUNT_TIMEOUT_S = 5                 # đọc account.json (vòng 3): tối đa 5 giây, cả lượt máy chủ ~30 giây (5 + 25)
MAX_RESPONSE_BYTES = 2 * 1024 * 1024  # phản hồi SerpApi lớn hơn -> coi như dữ liệu lạ
MAX_THUMB_DATA = 8 * 1024             # ảnh nhỏ dạng data: tối đa 8 KB (cả chuỗi)
# Ảnh nhỏ https (vòng 3, hướng (b)): máy ĐÚNG serpapi.com và đường dẫn bắt đầu /searches/ (ảnh SerpApi lưu lại), hoặc
# máy kết thúc bằng .gstatic.com. App (src/tra-google.js cleanItems) dùng cùng luật.
THUMB_HOST = "serpapi.com"
THUMB_PATH_PREFIX = "/searches/"
THUMB_HOST_SUFFIX = ".gstatic.com"
_DOT_SEGMENTS = {".", "..", "%2e", "%2e%2e", ".%2e", "%2e."}  # trình duyệt gộp các đoạn này -> đường khác /searches/
SERPAPI_ACCOUNT_URL = "https://serpapi.com/account.json"
# Giữ kết quả account.json trong RAM (đợt tra-gg-sau: 600 -> 120 giây): account.json miễn phí và chỉ đọc khi sắp gọi
# SerpApi thật (≤ 30 lần / giờ theo trần giờ, khi đọc thành công; yêu cầu bị lỗi account không ghi lượt nên trần giờ
# không chặn; mỗi yêu cầu như vậy đọc lại account.json, chỉ bị trần IP / phút giới hạn (account.json miễn phí)), nên đọc
# thường hơn không tốn lượt; số lượt tháng lệch so với lượt dùng ngoài máy chủ (bảng điều khiển, máy khác) tối đa 2
# phút thay vì 10 phút; vẫn cộng lượt đã gọi từ lúc đọc.
ACCOUNT_TTL_S = 120
# Google không có kết quả: SerpApi trả search_metadata.status "Success" + error "Google hasn't returned any results for
# this query." và search_information.organic_results_state "Fully empty" (https://serpapi.com/api-status-and-error-codes:
# "Status: Success with empty organic results in Google Search API").
NO_RESULTS_PHRASE = "hasn't returned any results"  # so với error đã hạ chữ thường (vòng 4)
NO_RESULTS_STATE = "fully empty"      # so chữ thường (tài liệu viết cả "Fully empty" lẫn "Fully Empty")
MAX_URL_LEN = 2048
MAX_TITLE_LEN = 300
MAX_SNIPPET_LEN = 1000
MAX_SOURCE_LEN = 120
CACHE_MAX_ITEMS = 500
CACHE_TTL_S = 7 * 86400
HOUR_SECONDS = 3600.0

_DATA_IMG_RE = re.compile(r"data:image/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]*={0,2}")
_CTRL_RE = re.compile(r"[\x00-\x20\x7f]")


class QueryError(ValueError):
    """q sai: trả 400 với câu tiếng Việt."""

    def __init__(self, message: str):
        super().__init__(message)
        self.status = 400
        self.message = message


# ---------------- tên loại lỗi cho nhật ký (đợt tra-gg-sau) ----------------
# Chỉ để ghi nhật ký (phân biệt lỗi chứng chỉ SSL / hết giờ / mạng / mã HTTP / JSON / trường lạ mà không cần khóa
# giả). Danh sách CỐ ĐỊNH; tên KHÔNG BAO GIỜ lấy từ str(e) / e.reason / thân phản hồi (có thể chứa URL có khóa).
# Không đổi phản hồi lỗi (kind / mã HTTP / ma / Retry-After / câu), trừ câu hết giờ nêu số giây theo SERPAPI_TIMEOUT_S
# (15 → 25, đợt tra-gg-sau).
LOG_NAMES = ("ssl", "timeout", "network", "json", "field", "other", "http_other")  # + http_<100–599>
# [0-9] (không dùng \d: \d của re nhận cả chữ số Unicode như "١٠٠"); fullmatch nên không nhận "\n" ở cuối.
_HTTP_NAME_RE = re.compile(r"http_[1-5][0-9][0-9]")


def http_log_name(status) -> str:
    """Mã HTTP -> "http_<mã>" (số nguyên 100–599), ngoài khoảng / không phải số nguyên -> "http_other"."""
    if isinstance(status, int) and not isinstance(status, bool) and 100 <= status <= 599:
        return f"http_{status}"
    return "http_other"


def safe_log_name(name) -> str:
    """Tên thuộc danh sách cố định hoặc "http_<100–599>" (đúng 3 chữ số ASCII) thì giữ, còn lại "other"."""
    if name in LOG_NAMES:
        return name
    if isinstance(name, str) and _HTTP_NAME_RE.fullmatch(name):
        return name
    return "other"


class FetchTimeout(TimeoutError):
    """default_fetch: hết giờ (vẫn là TimeoutError như trước)."""

    log_name = "timeout"


class FetchSslError(OSError):
    """default_fetch: lỗi SSL / chứng chỉ lúc mở hoặc lúc đọc (vẫn là OSError như trước)."""

    log_name = "ssl"


class FetchNetworkError(OSError):
    """default_fetch: lỗi mạng khác (DNS, từ chối kết nối…) (vẫn là OSError như trước)."""

    log_name = "network"


def exc_log_name(e: BaseException) -> str:
    """Lỗi khi gọi mạng -> tên theo LOẠI lỗi (không đọc câu lỗi): ssl | timeout | network | other."""
    name = getattr(type(e), "log_name", None)
    if name in ("ssl", "timeout", "network"):
        return name
    if isinstance(e, urllib.error.URLError) and not isinstance(e, urllib.error.HTTPError):
        reason = e.reason
        if isinstance(reason, ssl.SSLError):
            return "ssl"
        if isinstance(reason, (socket.timeout, TimeoutError)):
            return "timeout"
        return "network"
    if isinstance(e, ssl.SSLError):
        return "ssl"
    if isinstance(e, (socket.timeout, TimeoutError)):
        return "timeout"
    if isinstance(e, OSError):
        return "network"
    return "other"


class SerpApiError(Exception):
    """Lỗi khi gọi / đọc SerpApi. kind: auth | quota | upstream | timeout | network | bad_json. KHÔNG chứa câu lỗi gốc.
    log_name (đợt tra-gg-sau): tên loại lỗi cho nhật ký, thuộc danh sách cố định (safe_log_name)."""

    def __init__(self, kind: str, log_name: str = "other"):
        super().__init__(kind)
        self.kind = kind
        self.log_name = safe_log_name(log_name)


def normalize_q(q) -> str:
    """Chuỗi -> chữ thường, gộp mọi khoảng trắng thành 1 dấu cách, bỏ 2 đầu, rồi đổi về dạng chuẩn NFC (đợt tra-gg-sau:
    chữ có dấu dạng tách rời NFD và dạng dựng sẵn NFC ra CÙNG một khóa bộ nhớ đệm / cùng câu gửi SerpApi). Rỗng / > 200
    ký tự (đếm SAU NFC) / không phải chuỗi -> lỗi."""
    if not isinstance(q, str):
        raise QueryError("Thiếu từ khóa tra cứu (trường \"q\" phải là chữ).")
    s = unicodedata.normalize("NFC", " ".join(q.lower().split()))
    if not s:
        raise QueryError("Từ khóa tra cứu đang trống.")
    if len(s) > MAX_Q_LEN:
        raise QueryError(f"Từ khóa tra cứu quá dài (tối đa {MAX_Q_LEN} ký tự).")
    return s


class TtlCache:
    """Bộ nhớ đệm trong RAM: tối đa max_items mục, mỗi mục sống ttl_s giây; đầy thì bỏ mục dùng lâu nhất."""

    def __init__(self, max_items: int = CACHE_MAX_ITEMS, ttl_s: float = CACHE_TTL_S, clock=time.monotonic):
        self.max_items = max_items
        self.ttl_s = ttl_s
        self.clock = clock
        self._items: OrderedDict[str, tuple] = OrderedDict()  # khóa -> (hết hạn lúc, giá trị)

    def __len__(self):
        return len(self._items)

    def get(self, key: str):
        entry = self._items.get(key)
        if entry is None:
            return None
        if self.clock() >= entry[0]:
            del self._items[key]
            return None
        self._items.move_to_end(key)
        return entry[1]

    def set(self, key: str, value) -> None:
        now = self.clock()
        if key in self._items:
            del self._items[key]
        elif len(self._items) >= self.max_items:
            for k in [k for k, (exp, _) in self._items.items() if now >= exp]:
                del self._items[k]
            while len(self._items) >= self.max_items:
                self._items.popitem(last=False)
        self._items[key] = (now + self.ttl_s, value)


class HourLimiter:
    """Mỗi khóa giữ thời điểm các lượt trong 3.600 giây gần nhất (trong RAM). Giữ tối đa max_keys khóa.
    check(key, record=False) chỉ xem còn lượt không; record=True thì còn lượt mới ghi lượt."""

    def __init__(self, per_hour: int, max_keys: int = 10_000, clock=time.monotonic, window: float = HOUR_SECONDS):
        self.per_hour = per_hour
        self.max_keys = max_keys
        self.clock = clock
        self.window = window
        self._hits: OrderedDict[str, deque] = OrderedDict()

    def check(self, key: str, record: bool = True):
        """(cho qua?, số giây nên chờ)."""
        now = self.clock()
        q = self._hits.get(key)
        if q is None:
            if not record:
                return (True, 0) if self.per_hour > 0 else (False, int(self.window))
            if len(self._hits) >= self.max_keys:
                for k in [k for k, d in self._hits.items() if not d or now - d[-1] >= self.window]:
                    del self._hits[k]
                while len(self._hits) >= self.max_keys:
                    self._hits.popitem(last=False)
            q = self._hits[key] = deque()
        self._hits.move_to_end(key)
        while q and now - q[0] >= self.window:
            q.popleft()
        if len(q) >= self.per_hour:
            retry = max(1, math.ceil(self.window - (now - q[0]))) if q else int(self.window)
            return False, retry
        if record:
            q.append(now)
        return True, 0


DAY_SECONDS = 86400


class UtcDayLimiter:
    """Đếm lượt của NGÀY UTC hiện tại (đổi ngày lúc 00:00 UTC), trong RAM, như ratelimit.DailyLimiter nhưng có
    check(record=False) để chỉ xem (trần ngày xem trước, chỉ ghi lượt khi mọi trần khác cũng cho qua).
    clock = giờ thật dạng epoch giây (time.time; test thay bằng đồng hồ giả)."""

    def __init__(self, per_day: int, clock=time.time):
        self.per_day = per_day
        self.clock = clock
        self._day = None
        self._count = 0

    def check(self, record: bool = True):
        """(cho qua?, số giây tới 00:00 UTC nếu bị chặn)."""
        now = self.clock()
        day = int(now // DAY_SECONDS)
        if day != self._day:
            self._day, self._count = day, 0
        if self._count >= self.per_day:
            return False, max(1, math.ceil((day + 1) * DAY_SECONDS - now))
        if record:
            self._count += 1
        return True, 0


class AccountError(Exception):
    """Không đọc được account.json của SerpApi (mạng, mã HTTP lạ, JSON lạ). KHÔNG chứa câu lỗi gốc.
    log_name (đợt tra-gg-sau): tên loại lỗi cho nhật ký, thuộc danh sách cố định (safe_log_name)."""

    def __init__(self, log_name: str = "other"):
        super().__init__()
        self.log_name = safe_log_name(log_name)


def read_account_usage(api_key: str, fetch=None, timeout: float = ACCOUNT_TIMEOUT_S) -> int:
    """GET account.json (miễn phí, không tính vào lượt tìm theo https://serpapi.com/account-api) -> this_month_usage
    (số nguyên ≥ 0). Mọi lỗi (kể cả lỗi lạ của hàm gọi) -> AccountError (log_name: ssl / timeout / network / other khi
    gọi lỗi, http_<mã> khi mã khác 200, json khi thân không đọc được / quá lớn, field khi thiếu / sai trường)."""
    fetch = fetch or default_fetch
    url = SERPAPI_ACCOUNT_URL + "?" + urlencode({"api_key": api_key})
    try:
        status, body = fetch(url, timeout)
    except Exception as e:  # noqa: BLE001 - không biết số lượt thì coi như hết (app trả 503, không gọi tìm kiếm)
        raise AccountError(exc_log_name(e)) from None
    if status != 200:
        raise AccountError(http_log_name(status))
    if not isinstance(body, (bytes, bytearray)) or len(body) > MAX_RESPONSE_BYTES:
        raise AccountError("json")
    try:
        data = json.loads(bytes(body).decode("utf-8"))
    except Exception:  # noqa: BLE001
        raise AccountError("json") from None
    usage = data.get("this_month_usage") if isinstance(data, dict) else None
    if not isinstance(usage, int) or isinstance(usage, bool) or usage < 0:
        raise AccountError("field")
    return usage


class MonthGuard:
    """Trần tháng: this_month_usage đọc từ account.json, giữ ttl_s giây; cộng thêm số lượt đã gọi từ lúc đọc.
    usage + thêm ≥ cap -> hết lượt. clock = đồng hồ đơn điệu (giây).

    Vòng 3: app chụp extra_snapshot() lúc BẮT ĐẦU đọc account.json rồi set_usage(usage, since=snapshot): chỉ bỏ phần
    cộng thêm đã có trước lúc đọc (account.json đã tính), giữ các lượt ghi trong lúc đang đọc. Lượt đang bay (đã ghi
    trước lúc đọc nhưng SerpApi chưa kịp đếm) có thể bị đếm thiếu tối đa vài lượt: giới hạn bởi trần giờ 30 và trần ngày 25."""

    def __init__(self, cap: int, ttl_s: float = ACCOUNT_TTL_S, clock=time.monotonic):
        self.cap = cap
        self.ttl_s = ttl_s
        self.clock = clock
        self._read_at = None
        self._usage = 0
        self._extra = 0

    def needs_refresh(self) -> bool:
        return self._read_at is None or self.clock() - self._read_at >= self.ttl_s

    def extra_snapshot(self) -> int:
        """Số lượt cộng thêm lúc bắt đầu đọc account.json (truyền lại cho set_usage(since=…))."""
        return self._extra

    def set_usage(self, usage: int, since: int | None = None) -> None:
        """since = extra_snapshot() lúc bắt đầu đọc: giữ phần ghi trong lúc đọc. None = bỏ hết phần cộng thêm."""
        self._read_at = self.clock()
        self._usage = usage
        self._extra = 0 if since is None else max(0, self._extra - since)

    def allowed(self) -> bool:
        return self._usage + self._extra < self.cap

    def record(self) -> None:
        self._extra += 1


# ---------------- gọi SerpApi ----------------

class _NoRedirect(urllib.request.HTTPRedirectHandler):
    """Không đi theo chuyển hướng (3xx -> HTTPError -> search coi là lỗi upstream), như _NoRedirect của auth.py."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


_opener = urllib.request.build_opener(_NoRedirect)


def default_fetch(url: str, timeout: float, opener=None):
    """GET url bằng urllib (KHÔNG đi theo chuyển hướng) -> (mã HTTP, thân bytes, đọc tối đa MAX_RESPONSE_BYTES + 1).
    Lỗi HTTP / 3xx -> (mã, b""). Hết giờ -> FetchTimeout (là TimeoutError); lỗi SSL / chứng chỉ lúc mở hoặc lúc đọc ->
    FetchSslError (là OSError); lỗi mạng khác -> FetchNetworkError (là OSError). Đợt tra-gg-sau: lớp lỗi con mang tên
    loại lỗi cho nhật ký, các nhánh except TimeoutError / OSError của nơi gọi không đổi. Lỗi mới KHÔNG kèm câu lỗi gốc
    (có thể chứa URL có khóa). Không bao giờ ghi URL ra đâu cả."""
    opener = opener or _opener.open
    try:
        with opener(url, timeout=timeout) as resp:
            status = getattr(resp, "status", None) or resp.getcode()
            return int(status), resp.read(MAX_RESPONSE_BYTES + 1)
    except urllib.error.HTTPError as e:
        code = e.code
        try:
            e.close()
        except Exception:  # noqa: BLE001
            pass
        return int(code), b""
    except urllib.error.URLError as e:
        if isinstance(e.reason, (socket.timeout, TimeoutError)):
            raise FetchTimeout() from None
        if isinstance(e.reason, ssl.SSLError):
            raise FetchSslError() from None
        raise FetchNetworkError() from None
    except (socket.timeout, TimeoutError):
        raise FetchTimeout() from None
    except ssl.SSLError:  # vd lỗi SSL ném thẳng lúc đọc thân (không bọc URLError)
        raise FetchSslError() from None
    except OSError:  # lỗi mạng khác ném thẳng (từ chối kết nối, mất kết nối lúc đọc…)
        raise FetchNetworkError() from None


def build_url(q: str, api_key: str) -> str:
    params = {"engine": "google", "q": q, "gl": "vn", "hl": "vi", "num": str(MAX_RESULTS), "api_key": api_key}
    return SERPAPI_URL + "?" + urlencode(params)


def search(q: str, api_key: str, fetch=None, timeout: float = SERPAPI_TIMEOUT_S) -> list:
    """q đã chuẩn hóa -> danh sách kết quả (parse_results). Lỗi như search_detail."""
    return search_detail(q, api_key, fetch, timeout).results


def search_detail(q: str, api_key: str, fetch=None, timeout: float = SERPAPI_TIMEOUT_S) -> "Parsed":
    """q đã chuẩn hóa -> Parsed (parse_detail: kết quả + có lưu bộ nhớ đệm được không + đếm ảnh nhỏ bị bỏ). Chạy đồng
    bộ: app gọi trong threadpool. Lỗi -> SerpApiError(kind); lỗi lạ khác (không phải mạng) ném tiếp để app bắt."""
    fetch = fetch or default_fetch
    url = build_url(q, api_key)
    try:
        status, body = fetch(url, timeout)
    except TimeoutError as e:
        raise SerpApiError("timeout", exc_log_name(e)) from None
    except OSError as e:
        raise SerpApiError("network", exc_log_name(e)) from None
    if status in (401, 403):
        raise SerpApiError("auth", http_log_name(status))
    if status == 429:
        raise SerpApiError("quota", http_log_name(status))
    if status != 200:
        raise SerpApiError("upstream", http_log_name(status))
    if not isinstance(body, (bytes, bytearray)) or len(body) > MAX_RESPONSE_BYTES:
        raise SerpApiError("bad_json", "json")
    try:
        data = json.loads(bytes(body).decode("utf-8"))
    except (ValueError, UnicodeDecodeError):
        raise SerpApiError("bad_json", "json") from None
    try:
        return parse_detail(data)
    except SerpApiError as e:  # JSON đọc được nhưng sai dạng (thiếu / sai trường)
        raise SerpApiError(e.kind, "field") from None


# ---------------- đọc kết quả ----------------

def _text(value, limit: int) -> str:
    if not isinstance(value, str):
        return ""
    return " ".join(value.split())[:limit]


def _http_url(value, schemes) -> str:
    """URL hợp lệ (scheme trong schemes, có tên miền, không ký tự điều khiển / khoảng trắng, ≤ 2048) -> giữ nguyên; sai -> ""."""
    if not isinstance(value, str):
        return ""
    v = value.strip()
    # "\" (vòng 3): urlsplit coi là chữ của tên máy, trình duyệt lại coi là "/" -> tên máy khác nhau; từ chối hẳn
    if not v or len(v) > MAX_URL_LEN or _CTRL_RE.search(v) or "\\" in v:
        return ""
    try:
        parts = urlsplit(v)
        host = parts.hostname
    except ValueError:
        return ""
    if parts.scheme.lower() not in schemes or not host:
        return ""
    return v


def clean_link(value) -> str:
    return _http_url(value, ("http", "https"))


def clean_thumb(value) -> str:
    """Ảnh nhỏ: chỉ https:// có tên máy ĐÚNG serpapi.com với đường dẫn bắt đầu /searches/ (không có đoạn "." / ".."),
    hoặc tên máy kết thúc bằng .gstatic.com (so tên máy / đường dẫn sau khi tách URL, không so chuỗi con), hoặc
    data:image/(png|jpeg|webp|gif);base64,… ≤ 8 KB; còn lại ""."""
    if not isinstance(value, str):
        return ""
    v = value.strip()
    if v.startswith("data:"):
        return v if len(v) <= MAX_THUMB_DATA and _DATA_IMG_RE.fullmatch(v) else ""
    v = _http_url(v, ("https",))
    if not v:
        return ""
    parts = urlsplit(v)
    host = (parts.hostname or "").lower()
    if host.endswith(THUMB_HOST_SUFFIX):
        return v
    if host == THUMB_HOST and parts.path.startswith(THUMB_PATH_PREFIX):
        if any(seg.lower() in _DOT_SEGMENTS for seg in parts.path.split("/")):
            return ""
        return v
    return ""


def host_of(link: str) -> str:
    host = (urlsplit(link).hostname or "").lower()
    return host[4:] if host.startswith("www.") else host


class Parsed:
    """Kết quả đọc phản hồi SerpApi: results (≤ 10 mục), cacheable (được lưu bộ nhớ đệm không), thumbs_dropped /
    thumbs_total (số ảnh nhỏ bị bỏ / số mục có ảnh nhỏ, để app ghi log chỉ số)."""

    __slots__ = ("results", "cacheable", "thumbs_dropped", "thumbs_total")

    def __init__(self, results: list, cacheable: bool, thumbs_dropped: int = 0, thumbs_total: int = 0):
        self.results = results
        self.cacheable = cacheable
        self.thumbs_dropped = thumbs_dropped
        self.thumbs_total = thumbs_total


def parse_results(data) -> list:
    """organic_results -> tối đa 10 mục {tieu_de, link, mo_ta, anh_nho, nguon} (= parse_detail(data).results)."""
    return parse_detail(data).results


def _surely_empty(data: dict) -> tuple:
    """(status, has_phrase, sure): sure = Google CHẮC CHẮN không có kết quả = search_metadata.status == "Success" VÀ
    (error chứa NO_RESULTS_PHRASE sau khi hạ chữ thường HOẶC organic_results_state hạ chữ thường == "fully empty")."""
    meta = data.get("search_metadata")
    status = meta.get("status") if isinstance(meta, dict) else None
    error = data.get("error")
    has_phrase = isinstance(error, str) and NO_RESULTS_PHRASE in error.lower()
    info = data.get("search_information")
    state = info.get("organic_results_state") if isinstance(info, dict) else None
    fully_empty = isinstance(state, str) and state.strip().lower() == NO_RESULTS_STATE
    return status, has_phrase, status == "Success" and (has_phrase or fully_empty)


def parse_detail(data) -> Parsed:
    """organic_results -> tối đa 10 mục {tieu_de, link, mo_ta, anh_nho, nguon}. Mục không phải dict / link không phải
    http(s) bị bỏ.
    Kết quả CUỐI rỗng, mọi đường (không có khóa organic_results, danh sách rỗng, hoặc mọi mục bị lọc; vòng 4):
    -> [] và CHỈ lưu bộ nhớ đệm khi Google chắc chắn không có kết quả: search_metadata.status == "Success" VÀ (error
    chứa "…hasn't returned any results…" HOẶC search_information.organic_results_state là "fully empty"; cả 2 so chữ
    thường). Còn lại [] KHÔNG lưu (lần sau cùng câu gọi lại).
    Không có khóa organic_results mà cũng không phải "Success" / không có status kèm câu trên (status khác, JSON lạ)
    -> SerpApiError("bad_json"). Có ≥ 1 mục: lưu như cũ.
    organic_results không phải danh sách / data không phải JSON object -> SerpApiError("bad_json")."""
    if not isinstance(data, dict):
        raise SerpApiError("bad_json")
    status, has_phrase, sure = _surely_empty(data)
    if "organic_results" not in data:
        if status == "Success" or (status is None and has_phrase):
            return Parsed([], sure)
        raise SerpApiError("bad_json")
    if not isinstance(data["organic_results"], list):
        raise SerpApiError("bad_json")
    out = []
    dropped = total = 0
    for r in data["organic_results"]:
        if len(out) >= MAX_RESULTS:
            break
        if not isinstance(r, dict):
            continue
        link = clean_link(r.get("link"))
        if not link:
            continue
        raw_thumb = r.get("thumbnail")
        thumb = clean_thumb(raw_thumb)
        if isinstance(raw_thumb, str) and raw_thumb.strip():
            total += 1
            if not thumb:
                dropped += 1
        out.append({
            "tieu_de": _text(r.get("title"), MAX_TITLE_LEN),
            "link": link,
            "mo_ta": _text(r.get("snippet"), MAX_SNIPPET_LEN),
            "anh_nho": thumb,
            "nguon": _text(r.get("source"), MAX_SOURCE_LEN) or host_of(link)[:MAX_SOURCE_LEN],
        })
    return Parsed(out, bool(out) or sure, dropped, total)


# ---------------- câu lỗi cho người dùng ----------------
# Trường "ma" của thân lỗi {loi, ma} (vòng 2 lượt B): app phân biệt loại lỗi bằng trường này (không so câu loi),
# nhất là 429 trần tháng (không có Retry-After) với 429 các trần khác. Chỉ THÊM trường: mã HTTP / câu loi không đổi.
ERROR_CODES = (
    "bad_q",            # 400: q / thân sai
    "auth",             # 401: thiếu / sai token
    "auth_error",       # 5xx khi kiểm token (Supabase lỗi, cấu hình sai)
    "ip_cap",           # 429: quá giới hạn IP / phút
    "user_cap",         # 429: quá TRA_GOOGLE_USER_PER_HOUR
    "hour_cap",         # 429: quá TRA_GOOGLE_PER_HOUR cả máy chủ
    "day_cap",          # 429: quá TRA_GOOGLE_PER_DAY
    "month_cap",        # 429: hết TRA_GOOGLE_MONTH_CAP (không có Retry-After)
    "no_key",           # 503: thiếu SERPAPI_KEY
    "account_error",    # 503: không đọc được account.json
    "upstream",         # 502: SerpApi lỗi / từ chối / mạng / JSON lạ
    "upstream_quota",   # 503: SerpApi trả 429
    "upstream_timeout", # 503: SerpApi không trả lời kịp
    "server_error",     # 500: lỗi lạ trong máy chủ
)
# (mã HTTP, câu tiếng Việt, Retry-After hoặc None, "ma") theo kind của SerpApiError
ERROR_REPLIES = {
    "auth": (502, "Dịch vụ tra Google từ chối yêu cầu của máy chủ. Thử lại sau.", None, "upstream"),
    "quota": (503, "Dịch vụ tra Google đang hết lượt. Thử lại sau.", 3600, "upstream_quota"),
    "upstream": (502, "Dịch vụ tra Google đang lỗi. Thử lại sau.", None, "upstream"),
    "network": (502, "Máy chủ không kết nối được dịch vụ tra Google. Thử lại sau.", None, "upstream"),
    "timeout": (503, f"Dịch vụ tra Google không trả lời trong {SERPAPI_TIMEOUT_S} giây. Thử lại sau.", 30,
                "upstream_timeout"),
    "bad_json": (502, "Không đọc được kết quả tra Google. Thử lại sau.", None, "upstream"),
}
MSG_NO_KEY = "Máy chủ chưa được cấu hình để tra Google."
MSG_SERVER_CAP = "Máy chủ đã tra Google đủ số lượt cho phép trong 1 giờ. Thử lại sau {retry} giây."
MSG_DAY_CAP = "Máy chủ đã tra Google đủ số lượt cho phép trong ngày. Thử lại sau {retry} giây."
MSG_MONTH_CAP = "Máy chủ đã dùng hết lượt tra Google của tháng. Thử lại tháng sau."
MSG_ACCOUNT_ERROR = "Không kiểm được số lượt tra Google còn lại của tháng. Thử lại sau."
MSG_USER_CAP ="Bạn đã tra Google đủ {n} lượt trong 1 giờ. Thử lại sau {retry} giây."
MSG_IP_CAP = "Gửi quá nhiều yêu cầu (tối đa {n} mỗi phút). Thử lại sau {retry} giây."
MSG_BAD_BODY = "Yêu cầu tra Google không hợp lệ (cần JSON dạng {\"q\": \"…\"})."
MSG_SERVER_ERROR = "Lỗi máy chủ khi tra Google, thử lại sau."
