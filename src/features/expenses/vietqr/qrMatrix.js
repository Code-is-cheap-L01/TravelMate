const { stringToUtf8Bytes } = require("../utils/format");

// Bang GF(256) voi da thuc nguyen thuy 0x11D cho ma sua loi Reed-Solomon
const EXP = new Array(512).fill(0);
const LOG = new Array(256).fill(0);
let gx = 1;
for (let i = 0; i < 255; i++) {
  EXP[i] = gx;
  LOG[gx] = i;
  gx <<= 1;
  if (gx & 0x100) gx ^= 0x11d;
}
for (let i = 255; i < 512; i++) {
  EXP[i] = EXP[i - 255];
}

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return EXP[LOG[a] + LOG[b]];
}

function rsGeneratorPoly(deg) {
  let g = [1];
  for (let i = 0; i < deg; i++) {
    const next = new Array(g.length + 1).fill(0);
    for (let j = 0; j < g.length; j++) {
      next[j] ^= gfMul(g[j], 1);
      next[j + 1] ^= gfMul(g[j], EXP[i]);
    }
    g = next;
  }
  return g;
}

function rsEncode(data, ecLen) {
  const gen = rsGeneratorPoly(ecLen);
  const res = data.concat(new Array(ecLen).fill(0));
  for (let i = 0; i < data.length; i++) {
    const factor = res[i];
    if (factor !== 0) {
      for (let j = 1; j < gen.length; j++) {
        res[i + j] ^= gfMul(gen[j], factor);
      }
    }
  }
  return res.slice(data.length);
}

// Bang ISO/IEC 18004 cho ECC Level M: [ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data]
const ECC_M = {
  1: [10, 1, 16, 0, 0],
  2: [16, 1, 28, 0, 0],
  3: [26, 1, 44, 0, 0],
  4: [18, 2, 32, 0, 0],
  5: [24, 2, 43, 0, 0],
  6: [16, 4, 27, 0, 0],
  7: [18, 4, 31, 0, 0],
  8: [22, 2, 38, 2, 39],
  9: [22, 3, 36, 2, 37],
  10: [26, 4, 43, 1, 44],
};

const ALIGN_POS = {
  1: [],
  2: [6, 18],
  3: [6, 22],
  4: [6, 26],
  5: [6, 30],
  6: [6, 34],
  7: [6, 22, 38],
  8: [6, 24, 42],
  9: [6, 26, 46],
  10: [6, 28, 50],
};

function bchFormatBits(eccBits, maskId) {
  const data = ((eccBits << 3) | maskId) << 10;
  let rem = data;
  for (let i = 14; i >= 10; i--) {
    if ((rem >> i) & 1) {
      rem ^= 0x537 << (i - 10);
    }
  }
  return ((((eccBits << 3) | maskId) << 10) | rem) ^ 0x5412;
}

function bchVersionBits(version) {
  const data = version << 12;
  let rem = data;
  for (let i = 17; i >= 12; i--) {
    if ((rem >> i) & 1) {
      rem ^= 0x1f25 << (i - 12);
    }
  }
  return (version << 12) | rem;
}

function pickVersion(byteLen) {
  for (let v = 1; v <= 10; v++) {
    const [, g1b, g1d, g2b, g2d] = ECC_M[v];
    const totalData = g1b * g1d + g2b * g2d;
    const countBits = v <= 9 ? 8 : 16;
    if (4 + countBits + 8 * byteLen <= totalData * 8) {
      return v;
    }
  }
  throw new Error("Chuoi QR vuot qua dung luong ho tro (toi da 213 byte).");
}

function encodeBytes(dataBytes, version) {
  const [ecLen, g1b, g1d, g2b, g2d] = ECC_M[version];
  const totalData = g1b * g1d + g2b * g2d;
  const countBits = version <= 9 ? 8 : 16;
  const bits = [];

  function pushBits(val, nbits) {
    for (let i = nbits - 1; i >= 0; i--) {
      bits.push((val >> i) & 1);
    }
  }

  pushBits(0b0100, 4); // Byte mode
  pushBits(dataBytes.length, countBits);
  for (let i = 0; i < dataBytes.length; i++) {
    pushBits(dataBytes[i], 8);
  }

  const term = Math.min(4, totalData * 8 - bits.length);
  pushBits(0, term);
  while (bits.length % 8 !== 0) bits.push(0);

  const cw = [];
  for (let i = 0; i < bits.length; i += 8) {
    let val = 0;
    for (let j = 0; j < 8; j++) val = (val << 1) | bits[i + j];
    cw.push(val);
  }

  const pads = [0xec, 0x11];
  let p = 0;
  while (cw.length < totalData) {
    cw.push(pads[p % 2]);
    p++;
  }

  const dataBlocks = [];
  const ecBlocks = [];
  let offset = 0;

  for (let i = 0; i < g1b; i++) {
    const blk = cw.slice(offset, offset + g1d);
    offset += g1d;
    dataBlocks.push(blk);
    ecBlocks.push(rsEncode(blk, ecLen));
  }
  for (let i = 0; i < g2b; i++) {
    const blk = cw.slice(offset, offset + g2d);
    offset += g2d;
    dataBlocks.push(blk);
    ecBlocks.push(rsEncode(blk, ecLen));
  }

  const out = [];
  const maxData = dataBlocks.reduce((m, b) => Math.max(m, b.length), 0);
  for (let i = 0; i < maxData; i++) {
    for (let b = 0; b < dataBlocks.length; b++) {
      if (i < dataBlocks[b].length) out.push(dataBlocks[b][i]);
    }
  }
  for (let i = 0; i < ecLen; i++) {
    for (let b = 0; b < ecBlocks.length; b++) {
      out.push(ecBlocks[b][i]);
    }
  }
  return out;
}

function maskFn(maskId, r, c) {
  switch (maskId) {
    case 0:
      return (r + c) % 2 === 0;
    case 1:
      return r % 2 === 0;
    case 2:
      return c % 3 === 0;
    case 3:
      return (r + c) % 3 === 0;
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5:
      return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6:
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    default:
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

function penalty(mat) {
  const n = mat.length;
  let score = 0;

  // Rule 1: 5+ o lien tiep cung mau
  for (const isRow of [true, false]) {
    for (let i = 0; i < n; i++) {
      let runVal = isRow ? mat[i][0] : mat[0][i];
      let runLen = 1;
      for (let j = 1; j < n; j++) {
        const v = isRow ? mat[i][j] : mat[j][i];
        if (v === runVal) {
          runLen++;
        } else {
          if (runLen >= 5) score += 3 + (runLen - 5);
          runVal = v;
          runLen = 1;
        }
      }
      if (runLen >= 5) score += 3 + (runLen - 5);
    }
  }

  // Rule 2: khoi 2x2 cung mau
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const v = mat[r][c];
      if (
        v === mat[r][c + 1] &&
        v === mat[r + 1][c] &&
        v === mat[r + 1][c + 1]
      ) {
        score += 3;
      }
    }
  }

  // Rule 3: mau giong finder pattern
  const p1 = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
  const p2 = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
  for (const isRow of [true, false]) {
    for (let i = 0; i < n; i++) {
      for (let j = 0; j <= n - 11; j++) {
        let m1 = true;
        let m2 = true;
        for (let k = 0; k < 11; k++) {
          const v = isRow ? mat[i][j + k] : mat[j + k][i];
          if (v !== p1[k]) m1 = false;
          if (v !== p2[k]) m2 = false;
          if (!m1 && !m2) break;
        }
        if (m1 || m2) score += 40;
      }
    }
  }

  // Rule 4: ti le o den gan 50%
  let dark = 0;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) dark += mat[r][c];
  }
  const pct = (dark * 100) / (n * n);
  const prev5 = Math.floor(pct / 5) * 5;
  const next5 = prev5 + 5;
  score += Math.min(Math.abs(prev5 - 50) / 5, Math.abs(next5 - 50) / 5) * 10;

  return score;
}

// Sinh ma tran QR (mang 2 chieu 0/1) chay thuan JavaScript, KHONG can thu vien ngoai
function generateQRMatrix(text) {
  const dataBytes = stringToUtf8Bytes(String(text));
  const version = pickVersion(dataBytes.length);
  const codewords = encodeBytes(dataBytes, version);
  const size = 17 + 4 * version;

  const base = Array.from({ length: size }, () => new Array(size).fill(0));
  const reserved = Array.from({ length: size }, () =>
    new Array(size).fill(false),
  );

  function setFn(r, c, val) {
    base[r][c] = val ? 1 : 0;
    reserved[r][c] = true;
  }

  function placeFinder(top, left) {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = top + dr;
        const c = left + dc;
        if (r >= 0 && r < size && c >= 0 && c < size) {
          const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
          if (inOuter) {
            const isBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
            const isCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
            setFn(r, c, isBorder || isCenter);
          } else {
            setFn(r, c, false);
          }
        }
      }
    }
  }

  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  // Alignment patterns
  const pos = ALIGN_POS[version];
  for (let i = 0; i < pos.length; i++) {
    for (let j = 0; j < pos.length; j++) {
      const pr = pos[i];
      const pc = pos[j];
      if (reserved[pr][pc]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const isDark =
            Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
          setFn(pr + dr, pc + dc, isDark);
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    if (!reserved[6][i]) setFn(6, i, i % 2 === 0);
    if (!reserved[i][6]) setFn(i, 6, i % 2 === 0);
  }

  // Dark module
  setFn(4 * version + 9, 8, true);

  // Reserve format info
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      reserved[8][i] = true;
      reserved[i][8] = true;
    }
  }
  for (let i = 0; i < 8; i++) {
    reserved[8][size - 1 - i] = true;
    if (i < 7) reserved[size - 1 - i][8] = true;
  }

  // Version info (V7+)
  if (version >= 7) {
    const vbits = bchVersionBits(version);
    for (let i = 0; i < 18; i++) {
      const bit = (vbits >> i) & 1;
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setFn(a, b, bit);
      setFn(b, a, bit);
    }
  }

  // Bit stream
  const bitStream = [];
  for (let i = 0; i < codewords.length; i++) {
    const cw = codewords[i];
    for (let b = 7; b >= 0; b--) bitStream.push((cw >> b) & 1);
  }

  // Zig-zag bit placement
  let idx = 0;
  let col = size - 1;
  let upward = true;
  while (col > 0) {
    if (col === 6) col -= 1;
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (const dc of [0, -1]) {
        const c = col + dc;
        if (!reserved[r][c]) {
          base[r][c] = idx < bitStream.length ? bitStream[idx] : 0;
          idx++;
        }
      }
    }
    col -= 2;
    upward = !upward;
  }

  // Thu 8 mask va chon mask co diem phat thap nhat
  let bestMat = null;
  let bestScore = Infinity;

  for (let mid = 0; mid < 8; mid++) {
    const mat = base.map((row) => row.slice());
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!reserved[r][c] && maskFn(mid, r, c)) {
          mat[r][c] ^= 1;
        }
      }
    }

    const fbits = bchFormatBits(0b00, mid); // ECC Level M = 00
    for (let i = 0; i < 15; i++) {
      const bit = (fbits >> i) & 1;
      if (i < 6) mat[i][8] = bit;
      else if (i < 8) mat[i + 1][8] = bit;
      else if (i === 8) mat[8][7] = bit;
      else mat[8][14 - i] = bit;

      if (i < 7) mat[8][size - 1 - i] = bit;
      else if (i === 7) mat[8][size - 8] = bit;
      else mat[size - 15 + i][8] = bit;
    }

    mat[4 * version + 9][8] = 1;
    const sc = penalty(mat);
    if (sc < bestScore) {
      bestScore = sc;
      bestMat = mat;
    }
  }

  return { matrix: bestMat, size, version };
}

module.exports = { generateQRMatrix };
