// IMb 条形码是 USPS 的固定规范，这里把规范里的映射表和编码流程搬到前端。
// 注释尽量说明“为什么这样做”，便于审计编码正确性。

type BarTableEntry = [number, number];

import { BAR_TABLE } from "./imb_table";

// 把规范表拆成两个查表：一个给升条位(tableA)，一个给降条位(tableD)。
// 这样在生成条码时可以直接查到“这一位要看哪个 codeword 的哪一位”。
const { tableA, tableD } = (() => {
  const a: Record<number, BarTableEntry> = {};
  const d: Record<number, BarTableEntry> = {};
  for (let i = 0; i < 65; i += 1) {
    const [i0, dBit, i1, aBit] = BAR_TABLE[i];
    const i0Index = i0.charCodeAt(0) - 65;
    const i1Index = i1.charCodeAt(0) - 65;
    d[i] = [i0Index, Number(dBit)];
    a[i] = [i1Index, Number(aBit)];
  }
  return { tableA: a, tableD: d };
})();

// IMb 的 13 位 codeword 需要“n-of-13”编码：
// 有一组 13 位里恰好 5 个 1 的表(tab5)，和 2 个 1 的表(tab2)。
// 这两个表用于把 codeword 映射成 13 位“条字符”。
const tab5 = initNof13(5, 1287);
const tab2 = initNof13(2, 78);

export type ImbInput = {
  barcodeId: number;
  serviceTypeId: number;
  mailerId: number | string;
  serial: number | string;
  deliveryPointZip: string;
};

export type ImbValidatedInput = {
  barcodeId: number;
  serviceTypeId: number;
  mailerId: string;
  serial: string;
  deliveryPointZip: string;
};

// USPS Encoder 用例的基础校验；发现问题直接 throw 字符串。
// 这样测试只需断言“是否 throw”，不必纠结错误码细节。
export function assertImbEncoderInput(trackingRaw: string, routingRaw: string): ImbValidatedInput {
  const tracking = trackingRaw.trim();
  const routing = routingRaw.trim();

  if (tracking.length !== 20) {
    throw `Invalid tracking length: ${tracking.length}`;
  }
  if (![0, 5, 9, 11].includes(routing.length)) {
    throw `Invalid routing length: ${routing.length}`;
  }
  if (/\D/.test(tracking)) {
    throw "Non-numeric tracking number";
  }
  if (routing.length > 0 && /\D/.test(routing)) {
    throw "Non-numeric routing number";
  }
  if (tracking[1] >= "5") {
    throw "Tracking number digit 2 must be 0-4";
  }

  const barcodeId = Number(tracking.slice(0, 2));
  const serviceTypeId = Number(tracking.slice(2, 5));
  if (tracking[5] === "9") {
    return {
      barcodeId,
      serviceTypeId,
      mailerId: tracking.slice(5, 14),
      serial: tracking.slice(14, 20),
      deliveryPointZip: routing,
    };
  }
  return {
    barcodeId,
    serviceTypeId,
    mailerId: tracking.slice(5, 11),
    serial: tracking.slice(11, 20),
    deliveryPointZip: routing,
  };
}

// IMb 编码总流程：
// 1) 组合 routing(邮编/投递点) 与 tracking(条码 ID + 业务类型 + mailer/serial)
// 2) 把组合后的大数转成 codewords
// 3) 计算 FCS 校验并按规范调整
// 4) 映射成 65 位条码字符（A/D/F/T）
export function encodeImb(input: ImbInput): string {
  const routing = convertRoutingCode(input.deliveryPointZip);
  const tracking = buildTrackingCode(
    input.barcodeId,
    input.serviceTypeId,
    String(input.mailerId),
    String(input.serial),
  );
  const combined = convertTrackingCode(routing, tracking);
  // FCS 采用 USPS 规范的 CRC11 对 13 字节数据校验。
  const fcs = crc11(toBytes(combined, 13));
  const codewords = binaryToCodewords(combined);
  // 规范要求第 10 个 codeword 左移一位（*2），以留出奇偶/方向校验。
  codewords[9] *= 2;
  if (fcs & (1 << 10)) {
    // FCS 的最高位为 1 时，按规范在第一个 codeword 上加偏移。
    codewords[0] += 659;
  }
  const encoded: number[] = [];
  for (const b of codewords) {
    if (b < 1287) {
      encoded.push(tab5[b]);
    } else if (b <= 1364) {
      encoded.push(tab2[b - 1287]);
    } else {
      throw new Error("Invalid codeword");
    }
  }
  // 低 10 位 FCS 逐个异或到对应的 13 位 codeword 上。
  for (let i = 0; i < 10; i += 1) {
    if (fcs & (1 << i)) {
      encoded[i] ^= 0x1fff;
    }
  }
  return makeBars(encoded);
}

// 人类可读的 IMb 字段格式，仅用于展示，不参与条码编码。
export function buildHumanReadableImb(
  barcodeId: number,
  serviceTypeId: number,
  mailerId: number | string,
  serial: number | string,
  recipientZip: string,
): string {
  const barcode = padLeft(String(barcodeId), 2);
  const service = padLeft(String(serviceTypeId), 3);
  const mailer = String(mailerId);
  // mailer_id 以 9 开头代表 9 位 mailer_id + 6 位 serial。
  if (mailer.startsWith("9")) {
    return `${barcode}-${service}-${padLeft(mailer, 9)}-${padLeft(String(serial), 6)}-${recipientZip}`;
  }
  return `${barcode}-${service}-${padLeft(mailer, 6)}-${padLeft(String(serial), 9)}-${recipientZip}`;
}

// 生成 20 位 tracking code，结构由 USPS 规范决定：
// barcode_id(2) + service_type(3) + mailer_id + serial。
function buildTrackingCode(barcodeId: number, serviceTypeId: number, mailerId: string, serial: string): string {
  const barcode = padLeft(String(barcodeId), 2);
  const service = padLeft(String(serviceTypeId), 3);
  if (mailerId.startsWith("9")) {
    return `${barcode}${service}${padLeft(mailerId, 9)}${padLeft(serial, 6)}`;
  }
  return `${barcode}${service}${padLeft(mailerId, 6)}${padLeft(serial, 9)}`;
}

// 按 USPS 规范需要的位数左补零。
function padLeft(value: string, length: number): string {
  return value.padStart(length, "0");
}

// routing code 是“邮编 + 可选扩展”的统一数字表示：
// 5 位 ZIP 加 1；9 位 ZIP+4 加 100000+1；
// 11 位 ZIP+4+DP 加 1000000000+100000+1。
// 这个偏移是 USPS 规范为了让不同长度在数字空间中可区分。
function convertRoutingCode(zip: string): bigint {
  if (zip.length === 0) return 0n;
  if (zip.length === 5) return BigInt(zip) + 1n;
  if (zip.length === 9) return BigInt(zip) + 100000n + 1n;
  if (zip.length === 11) return BigInt(zip) + 1000000000n + 100000n + 1n;
  throw new Error(`Invalid delivery point zip: ${zip}`);
}

// 把 routing 与 tracking 按规范拼接成一个大整数：
// tracking 前两位用 10 与 5 的混合进制编码，剩余按 10 进制展开。
function convertTrackingCode(routing: bigint, track: string): bigint {
  if (track.length !== 20) {
    throw new Error("Tracking code must be 20 digits");
  }
  let enc = routing * 10n + BigInt(track[0]);
  enc = enc * 5n + BigInt(track[1]);
  for (let i = 2; i < 20; i += 1) {
    enc = enc * 10n + BigInt(track[i]);
  }
  return enc;
}

// CRC11 校验：这是 USPS IMb 规范中的固定生成多项式 0x0f35。
// 这里严格按字节流逐位移位计算。
function crc11(input: number[]): number {
  const genPoly = 0x0f35;
  let fcs = 0x07ff;
  let data = input[0] << 5;
  for (let bit = 2; bit < 8; bit += 1) {
    if ((fcs ^ data) & 0x400) {
      fcs = (fcs << 1) ^ genPoly;
    } else {
      fcs <<= 1;
    }
    fcs &= 0x7ff;
    data <<= 1;
  }
  for (let byteIndex = 1; byteIndex < 13; byteIndex += 1) {
    data = input[byteIndex] << 3;
    for (let bit = 0; bit < 8; bit += 1) {
      if ((fcs ^ data) & 0x400) {
        fcs = (fcs << 1) ^ genPoly;
      } else {
        fcs <<= 1;
      }
      fcs &= 0x7ff;
      data <<= 1;
    }
  }
  return fcs;
}

// 13 位 codeword 的反转表生成需要用到 16 位反转（丢掉低 3 位）。
function reverseInt16(value: number): number {
  let reverse = 0;
  let input = value;
  for (let i = 0; i < 16; i += 1) {
    reverse <<= 1;
    reverse |= input & 1;
    input >>= 1;
  }
  return reverse;
}

// 生成 n-of-13 编码表：
// 1) 枚举 13 位的所有组合
// 2) 选择恰好有 n 个 1 的项
// 3) 使用正向/反向对称规则填表（和规范一致）
function initNof13(n: number, tableLength: number): number[] {
  const table: number[] = new Array(tableLength);
  let indexLow = 0;
  let indexHi = tableLength - 1;
  for (let i = 0; i < 8192; i += 1) {
    // 统计 1 的个数，保证符合 n-of-13。
    const bitCount = i.toString(2).split("1").length - 1;
    if (bitCount !== n) continue;
    const reverse = reverseInt16(i) >> 3;
    if (reverse < i) continue;
    if (i === reverse) {
      table[indexHi] = i;
      indexHi -= 1;
    } else {
      table[indexLow] = i;
      indexLow += 1;
      table[indexLow] = reverse;
      indexLow += 1;
    }
  }
  if (indexLow !== indexHi + 1) {
    throw new Error("Failed to build n-of-13 table");
  }
  return table;
}

// 大整数按规范拆成 10 个 codewords：
// 前 9 个基数为 1365，最后一个基数为 636。
function binaryToCodewords(value: bigint): number[] {
  const result: number[] = [];
  let n = value;
  let x = n % 636n;
  n /= 636n;
  result.push(Number(x));
  for (let i = 0; i < 9; i += 1) {
    x = n % 1365n;
    n /= 1365n;
    result.push(Number(x));
  }
  result.reverse();
  return result;
}

// CRC11 以字节为输入，因此需要把 BigInt 转成定长字节数组。
function toBytes(value: bigint, nbytes: number): number[] {
  const bytes = new Array<number>(nbytes);
  let v = value;
  for (let i = nbytes - 1; i >= 0; i -= 1) {
    bytes[i] = Number(v & 0xffn);
    v >>= 8n;
  }
  return bytes;
}

// 把 10 个 13 位 codewords 转成 65 位条码字符序列。
// 每一位同时看“升条位”和“降条位”，组合成 T/A/D/F 四种状态。
function makeBars(code: number[]): string {
  const bars: string[] = [];
  for (let position = 0; position < 65; position += 1) {
    const [ascWordIndex, ascBit] = tableA[position];
    const [descWordIndex, descBit] = tableD[position];
    const hasAscender = (code[ascWordIndex] & (1 << ascBit)) !== 0;
    const hasDescender = (code[descWordIndex] & (1 << descBit)) !== 0;
    bars.push(barFromBits(hasAscender, hasDescender));
  }
  return bars.join("");
}

// 组合位模式 → 条码字符：
// 只有升条为 A，只有降条为 D，两者都有为 F，都没有为 T。
function barFromBits(hasAscender: boolean, hasDescender: boolean): string {
  if (hasAscender && hasDescender) return "F";
  if (hasAscender) return "A";
  if (hasDescender) return "D";
  return "T";
}
