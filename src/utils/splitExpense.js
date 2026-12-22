function splitEquallyVnd(amountVnd, memberIds) {
  const amount = Number(amountVnd);
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new Error("Số tiền VND phải là số nguyên dương (> 0).");
  }
  if (!Array.isArray(memberIds) || memberIds.length === 0) {
    throw new Error("Phải chọn ít nhất 1 thành viên để chia tiền.");
  }

  const uniqueIds = Array.from(
    new Set(memberIds.map((id) => String(id).trim()).filter(Boolean)),
  );
  if (uniqueIds.length !== memberIds.length) {
    throw new Error("Danh sách thành viên chia tiền bị trùng lặp hoặc rỗng.");
  }

  uniqueIds.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

  const count = uniqueIds.length;
  const base = Math.floor(amount / count);
  const remainder = amount % count;

  const splits = uniqueIds.map((memberId, index) => ({
    memberId,
    amountVnd: base + (index < remainder ? 1 : 0),
  }));

  const sum = splits.reduce((acc, s) => acc + s.amountVnd, 0);
  if (sum !== amount) {
    throw new Error(`Lỗi chia tiền: tổng=${sum}, kỳ vọng=${amount}`);
  }

  return splits;
}

module.exports = { splitEquallyVnd };
