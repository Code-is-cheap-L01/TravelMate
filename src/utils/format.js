// Dinh dang so nguyen VND, vi du: 150000 -> "150.000đ"
function formatVnd(amount) {
  const n = Math.round(Number(amount) || 0);
  const absStr = Math.abs(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return (n < 0 ? "-" : "") + absStr + "đ";
}

// Bo dau tieng Viet de tao noi dung chuyen khoan VietQR an toan cho moi app ngan hang
function removeVietnameseTones(input) {
  if (!input) return "";
  return String(input)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");
}

// Chuan hoa noi dung chuyen khoan: chi giu chu in hoa ASCII, so, khoang trang, toi da maxLen ky tu
function sanitizeTransferNote(input, maxLen = 25) {
  const noTone = removeVietnameseTones(input).toUpperCase();
  return noTone
    .replace(/[^A-Z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

// Chuyen chuoi JS sang mang byte UTF-8 (khong phu thuoc TextEncoder tren Hermes cu)
function stringToUtf8Bytes(str) {
  const bytes = [];
  for (let i = 0; i < str.length; i++) {
    let code = str.charCodeAt(i);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6));
      bytes.push(0x80 | (code & 0x3f));
    } else if (code < 0xd800 || code >= 0xe000) {
      bytes.push(0xe0 | (code >> 12));
      bytes.push(0x80 | ((code >> 6) & 0x3f));
      bytes.push(0x80 | (code & 0x3f));
    } else {
      // Surrogate pair (vi du emoji)
      i++;
      const next = str.charCodeAt(i) || 0;
      code = 0x10000 + (((code & 0x3ff) << 10) | (next & 0x3ff));
      bytes.push(0xf0 | (code >> 18));
      bytes.push(0x80 | ((code >> 12) & 0x3f));
      bytes.push(0x80 | ((code >> 6) & 0x3f));
      bytes.push(0x80 | (code & 0x3f));
    }
  }
  return bytes;
}

function formatTimeShort(isoString) {
  if (!isoString) return "";
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return "";
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

function formatDurationSeconds(ms) {
  const sec = Math.max(0, (Number(ms) || 0) / 1000);
  return `${sec.toFixed(1)}s`;
}

module.exports = {
  formatVnd,
  removeVietnameseTones,
  sanitizeTransferNote,
  stringToUtf8Bytes,
  formatTimeShort,
  formatDurationSeconds,
};
