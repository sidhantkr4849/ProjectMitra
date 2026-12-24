const VERSION = 5;
const SIZE = 17 + VERSION * 4;
const DATA_CODEWORDS = 108;
const ERROR_CODEWORDS = 26;

function appendBits(target: number[], value: number, length: number) {
  for (let bit = length - 1; bit >= 0; bit--) target.push((value >>> bit) & 1);
}

function multiplyGalois(a: number, b: number) {
  let result = 0;
  while (b > 0) {
    if (b & 1) result ^= a;
    a <<= 1;
    if (a & 0x100) a ^= 0x11d;
    b >>>= 1;
  }
  return result;
}

function errorCorrection(data: number[]) {
  let generator = [1];
  let root = 1;
  for (let i = 0; i < ERROR_CODEWORDS; i++) {
    const next = new Array<number>(generator.length + 1).fill(0);
    generator.forEach((coefficient, index) => {
      next[index] ^= coefficient;
      next[index + 1] ^= multiplyGalois(coefficient, root);
    });
    generator = next;
    root = multiplyGalois(root, 2);
  }
  const message = [...data, ...new Array<number>(ERROR_CODEWORDS).fill(0)];
  for (let i = 0; i < data.length; i++) {
    const factor = message[i]!;
    if (!factor) continue;
    generator.forEach((coefficient, index) => { message[i + index] ^= multiplyGalois(coefficient, factor); });
  }
  return message.slice(data.length);
}

function codewordsFor(text: string) {
  const bytes = Array.from(new TextEncoder().encode(text));
  if (!bytes.length || bytes.length > 106) throw new Error('QR board URL must be between 1 and 106 UTF-8 bytes.');
  const bits: number[] = [];
  appendBits(bits, 0b0100, 4);
  appendBits(bits, bytes.length, 8);
  bytes.forEach(byte => appendBits(bits, byte, 8));
  for (let i = 0; i < Math.min(4, DATA_CODEWORDS * 8 - bits.length); i++) bits.push(0);
  while (bits.length % 8) bits.push(0);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((value, bit) => (value << 1) | bit, 0));
  for (let pad = 0; data.length < DATA_CODEWORDS; pad++) data.push(pad % 2 === 0 ? 0xec : 0x11);
  return [...data, ...errorCorrection(data)];
}

export function createQrMatrix(text: string): boolean[][] {
  const modules: (boolean | null)[][] = Array.from({ length: SIZE }, () => new Array<boolean | null>(SIZE).fill(null));
  const setFunction = (x: number, y: number, dark: boolean) => {
    if (x >= 0 && y >= 0 && x < SIZE && y < SIZE) modules[y]![x] = dark;
  };

  for (const [centerX, centerY] of [[3, 3], [SIZE - 4, 3], [3, SIZE - 4]]) {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const distance = Math.max(Math.abs(dx), Math.abs(dy));
      setFunction(centerX + dx, centerY + dy, distance <= 3 && (distance === 3 || distance <= 1));
    }
  }
  for (let i = 8; i < SIZE - 8; i++) {
    setFunction(i, 6, i % 2 === 0);
    setFunction(6, i, i % 2 === 0);
  }
  const alignmentCenter = SIZE - 7;
  if (modules[alignmentCenter]![alignmentCenter] === null) {
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const distance = Math.max(Math.abs(dx), Math.abs(dy));
      setFunction(alignmentCenter + dx, alignmentCenter + dy, distance === 2 || distance === 0);
    }
  }

  const mask = 0;
  const formatData = (0b01 << 3) | mask;
  let remainder = formatData << 10;
  for (let bit = 14; bit >= 10; bit--) if ((remainder >>> bit) & 1) remainder ^= 0x537 << (bit - 10);
  const formatBits = ((formatData << 10) | remainder) ^ 0x5412;
  const formatBit = (index: number) => Boolean((formatBits >>> index) & 1);
  for (let i = 0; i <= 5; i++) setFunction(8, i, formatBit(i));
  setFunction(8, 7, formatBit(6));
  setFunction(8, 8, formatBit(7));
  setFunction(7, 8, formatBit(8));
  for (let i = 9; i < 15; i++) setFunction(14 - i, 8, formatBit(i));
  for (let i = 0; i < 8; i++) setFunction(SIZE - 1 - i, 8, formatBit(i));
  for (let i = 8; i < 15; i++) setFunction(8, SIZE - 15 + i, formatBit(i));
  setFunction(8, SIZE - 8, true);

  const codewords = codewordsFor(text);
  let bitIndex = 0;
  let upward = true;
  for (let right = SIZE - 1; right >= 1; right -= 2) {
    if (right === 6) right--;
    for (let vertical = 0; vertical < SIZE; vertical++) {
      const y = upward ? SIZE - 1 - vertical : vertical;
      for (let offset = 0; offset < 2; offset++) {
        const x = right - offset;
        if (modules[y]![x] !== null) continue;
        const codeword = codewords[bitIndex >>> 3] ?? 0;
        const bit = bitIndex < codewords.length * 8 ? ((codeword >>> (7 - (bitIndex & 7))) & 1) !== 0 : false;
        modules[y]![x] = bit !== ((x + y) % 2 === 0);
        bitIndex++;
      }
    }
    upward = !upward;
  }
  return modules.map(row => row.map(Boolean));
}
