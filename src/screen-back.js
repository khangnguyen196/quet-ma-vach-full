// Luật ghi "màn trước" cho nút "← Quay lại" (đợt tra-gg-chinh vòng 3). Thuần: không DOM, không import thư viện.
// main.js (showScreen) giữ backInfo[màn] = { key: màn trước, opener: nút đã mở }; hàm ở đây chỉ quyết CÓ GHI hay không.
// Test: tests/screen-back.test.js (ca cụ thể + vét mọi chuỗi thao tác ngắn).

/** Các màn có nút "← Quay lại" (Tủ đồ, So sánh). Tra Google / Quét mã không có nút này. */
export const BACK_SCREENS = Object.freeze(["pantry", "compare"]);

/**
 * Có ghi backInfo[to] = { key: from, … } khi chuyển từ màn from sang màn to không.
 * - Đang quay lại (isBack) hoặc mở đúng màn đang ở: không ghi.
 * - Chống lặp: chỉ xét khi màn hiện tại (from) là màn CÓ nút quay lại. Mở màn to mà to đang là "màn trước" của from
 *   (vd Tra Google → So sánh → Tủ đồ → menu So sánh) thì coi như quay lại, không ghi; nếu ghi, Tủ đồ ↔ So sánh trỏ về
 *   nhau và "← Quay lại" đi qua đi lại mãi.
 * - from là Tra Google / Quét mã: luôn ghi. backInfo của 2 màn này có thể còn giá trị cũ nhưng không bao giờ dùng để
 *   quay lại, nên không được dùng để chặn (vòng 2 xét cả ở đây nên "← Quay lại" về sai màn, ca A / B ở test).
 * @param {Record<string, {key: string}|undefined>} backInfo
 * @param {string} from màn hiện tại
 * @param {string} to màn sắp mở
 * @param {boolean} isBack đang đi bằng nút quay lại
 * @returns {boolean}
 */
export function shouldRecordBack(backInfo, from, to, isBack) {
  return !isBack && from !== to && !(BACK_SCREENS.includes(from) && backInfo[from]?.key === to);
}
