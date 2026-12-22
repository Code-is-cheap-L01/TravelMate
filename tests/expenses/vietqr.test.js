const test = require('node:test');
const assert = require('node:assert/strict');
const {
  crc16CcittFalse,
  buildVietQRPayload,
  parseTLV,
  verifyVietQRPayload,
} = require('../../src/features/expenses/vietqr/vietqr');
const { generateQRMatrix } = require('../../src/features/expenses/vietqr/qrMatrix');

test('crc16CcittFalse: khop vector chuan "123456789" -> "29B1"', () => {
  assert.equal(crc16CcittFalse('123456789'), '29B1');
});

test('buildVietQRPayload: dung chuan EMVCo / NAPAS 247 kem so tien va bo dau tieng Viet', () => {
  const payload = buildVietQRPayload({
    bankBin: '970436',
    accountNumber: '0123456789',
    amountVnd: 150000,
    description: 'Đà Lạt Bình trả An',
  });

  assert.equal(verifyVietQRPayload(payload), true);

  const top = parseTLV(payload);
  assert.equal(top['00'], '01');
  assert.equal(top['01'], '12'); // QR dong co kem so tien
  assert.equal(top['53'], '704'); // VND
  assert.equal(top['54'], '150000');
  assert.equal(top['58'], 'VN');

  const tag38 = parseTLV(top['38']);
  assert.equal(tag38['00'], 'A000000727');
  assert.equal(tag38['02'], 'QRIBFTTA');

  const bank = parseTLV(tag38['01']);
  assert.equal(bank['00'], '970436');
  assert.equal(bank['01'], '0123456789');

  const tag62 = parseTLV(top['62']);
  assert.equal(tag62['08'], 'DA LAT BINH TRA AN');
});

test('buildVietQRPayload: tu choi BIN sai hoac so tien am', () => {
  assert.throws(() =>
    buildVietQRPayload({ bankBin: '123', accountNumber: '0123456789', amountVnd: 10000 })
  );
  assert.throws(() =>
    buildVietQRPayload({ bankBin: '970436', accountNumber: '0123456789', amountVnd: -5000 })
  );
});

test('generateQRMatrix: sinh ma tran vuong hop le co 3 o dinh vi (finder pattern)', () => {
  const payload = buildVietQRPayload({
    bankBin: '970436',
    accountNumber: '0123456789',
    amountVnd: 150000,
    description: 'TRAVELMATE AN TRA BINH',
  });
  const { matrix, size, version } = generateQRMatrix(payload);
  assert.ok(version >= 7 && version <= 10);
  assert.equal(matrix.length, size);
  assert.equal(matrix[0].length, size);
  // Goc tren-trai va duoi-trai phai co vien den finder pattern
  assert.equal(matrix[0][0], 1);
  assert.equal(matrix[0][6], 1);
  assert.equal(matrix[size - 1][0], 1);
});
