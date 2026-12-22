const { sanitizeTransferNote, stringToUtf8Bytes } = require("../utils/format");

// Danh sach ma BIN mot so ngan hang Viet Nam pho bien theo chuan NAPAS 247
const VIETNAM_BANKS = [
  { shortName: "VCB", name: "Vietcombank", bin: "970436" },
  { shortName: "MB", name: "MB Bank", bin: "970422" },
  { shortName: "TCB", name: "Techcombank", bin: "970407" },
  { shortName: "ACB", name: "ACB", bin: "970416" },
  { shortName: "BIDV", name: "BIDV", bin: "970418" },
  { shortName: "VTB", name: "VietinBank", bin: "970415" },
  { shortName: "TPB", name: "TPBank", bin: "970423" },
  { shortName: "VPB", name: "VPBank", bin: "970432" },
  { shortName: "STB", name: "Sacombank", bin: "970403" },
  { shortName: "AGR", name: "Agribank", bin: "970405" },
  { shortName: "HDB", name: "HDBank", bin: "970437" },
  { shortName: "VIB", name: "VIB", bin: "970441" },
  { shortName: "OCB", name: "OCB", bin: "970448" },
  { shortName: "MSB", name: "MSB", bin: "970426" },
  { shortName: "SHB", name: "SHB", bin: "970443" },
];

// Tao cap TLV: Tag (2 ky tu) + Length theo byte UTF-8 (2 ky tu) + Value
function tlv(tag, value) {
  const valStr = String(value);
  const byteLen = stringToUtf8Bytes(valStr).length;
  if (byteLen > 99) {
    throw new Error(`Gia tri TLV tag ${tag} vuot qua 99 byte.`);
  }
  return `${tag}${String(byteLen).padStart(2, "0")}${valStr}`;
}

// Tinh ma kiem tra CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF) theo chuan EMVCo
// Vector chuan: crc16CcittFalse("123456789") === "29B1"
function crc16CcittFalse(input) {
  const bytes = stringToUtf8Bytes(String(input));
  let crc = 0xffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i] << 8;
    for (let bit = 0; bit < 8; bit++) {
      if (crc & 0x8000) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

// Sinh chuoi VietQR dong theo chuan EMVCo / NAPAS 247 (chay 100% OFFLINE khong can API)
function buildVietQRPayload({
  bankBin,
  accountNumber,
  amountVnd,
  description,
}) {
  const cleanBin = String(bankBin || "").replace(/\D/g, "");
  const cleanAcc = String(accountNumber || "").replace(/[^A-Za-z0-9]/g, "");

  if (!/^\d{6}$/.test(cleanBin)) {
    throw new Error(
      "Ma BIN ngan hang phai gom dung 6 chu so (vd: 970436 cho Vietcombank).",
    );
  }
  if (cleanAcc.length < 4 || cleanAcc.length > 19) {
    throw new Error("So tai khoan khong hop le (4-19 ky tu).");
  }

  const hasAmount =
    amountVnd !== undefined && amountVnd !== null && amountVnd !== "";
  let amountStr = "";
  if (hasAmount) {
    const amt = Number(amountVnd);
    if (!Number.isInteger(amt) || amt <= 0) {
      throw new Error("So tien VietQR phai la so nguyen VND > 0.");
    }
    amountStr = String(amt);
  }

  const cleanDesc = sanitizeTransferNote(description || "", 25);

  // Tag 38: Merchant Account Information (NAPAS IBFT chuyen toi STK)
  const beneficiary = tlv("00", cleanBin) + tlv("01", cleanAcc);
  const napas38 =
    tlv("00", "A000000727") + tlv("01", beneficiary) + tlv("02", "QRIBFTTA");

  const fields = [
    tlv("00", "01"), // Payload Format Indicator
    tlv("01", hasAmount ? "12" : "11"), // 12 = QR dong (kem so tien), 11 = QR tinh
    tlv("38", napas38),
    tlv("53", "704"), // VND (ISO 4217)
  ];

  if (amountStr) {
    fields.push(tlv("54", amountStr));
  }

  fields.push(tlv("58", "VN"));

  if (cleanDesc) {
    fields.push(tlv("62", tlv("08", cleanDesc)));
  }

  const basePayload = fields.join("") + "6304";
  const crc = crc16CcittFalse(basePayload);
  return basePayload + crc;
}

// Ham phan tich chuoi TLV de kiem thu va debug
function parseTLV(raw) {
  const result = {};
  let i = 0;
  while (i < raw.length) {
    const tag = raw.slice(i, i + 2);
    const len = parseInt(raw.slice(i + 2, i + 4), 10);
    if (Number.isNaN(len)) break;
    const val = raw.slice(i + 4, i + 4 + len);
    result[tag] = val;
    i += 4 + len;
  }
  return result;
}

function verifyVietQRPayload(payload) {
  if (!payload || payload.length < 10) return false;
  const body = payload.slice(0, -4);
  const expectedCrc = payload.slice(-4);
  return crc16CcittFalse(body) === expectedCrc;
}

function findBankByBin(bin) {
  return VIETNAM_BANKS.find((b) => b.bin === String(bin)) || null;
}

module.exports = {
  VIETNAM_BANKS,
  crc16CcittFalse,
  buildVietQRPayload,
  parseTLV,
  verifyVietQRPayload,
  findBankByBin,
};
