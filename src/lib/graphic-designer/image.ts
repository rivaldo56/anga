const allowedTypes = new Set(["image/png", "image/jpeg", "image/webp"]);

export function validateGraphicAssetUrl(value: string, allowedHosts: string[]): URL {
  let url: URL;
  try { url = new URL(value); } catch { throw new Error("Invalid graphic asset URL"); }
  if (url.protocol !== "https:" || !allowedHosts.includes(url.hostname.toLowerCase()) || url.username || url.password) {
    throw new Error("Invalid graphic asset URL");
  }
  return url;
}

export function imageDimensions(bytes: Uint8Array, mediaType: string): { width: number; height: number } {
  if (!allowedTypes.has(mediaType) || bytes.byteLength < 24) throw new Error("Invalid graphic image");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (mediaType === "image/png" && bytes.slice(0, 8).every((value, index) => value === [137, 80, 78, 71, 13, 10, 26, 10][index])) {
    return validDimensions(view.getUint32(16), view.getUint32(20));
  }
  if (mediaType === "image/jpeg" && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 8 < bytes.length) {
      if (bytes[offset] !== 0xff) { offset += 1; continue; }
      const marker = bytes[offset + 1];
      if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
        return validDimensions(view.getUint16(offset + 7), view.getUint16(offset + 5));
      }
      const length = view.getUint16(offset + 2);
      if (length < 2) break;
      offset += length + 2;
    }
  }
  if (mediaType === "image/webp" && text(bytes, 0, 4) === "RIFF" && text(bytes, 8, 4) === "WEBP") {
    const kind = text(bytes, 12, 4);
    if (kind === "VP8X" && bytes.length >= 30) return validDimensions(1 + little24(bytes, 24), 1 + little24(bytes, 27));
    if (kind === "VP8 " && bytes.length >= 30 && bytes[23] === 0x9d && bytes[24] === 0x01 && bytes[25] === 0x2a) {
      return validDimensions(view.getUint16(26, true) & 0x3fff, view.getUint16(28, true) & 0x3fff);
    }
    if (kind === "VP8L" && bytes.length >= 25 && bytes[20] === 0x2f) {
      return validDimensions(1 + bytes[21] + ((bytes[22] & 0x3f) << 8), 1 + (bytes[22] >> 6) + (bytes[23] << 2) + ((bytes[24] & 0x0f) << 10));
    }
  }
  throw new Error("Invalid graphic image");
}

function validDimensions(width: number, height: number) {
  if (width < 1 || height < 1 || width > 8192 || height > 8192) throw new Error("Invalid graphic image dimensions");
  return { width, height };
}

function text(bytes: Uint8Array, offset: number, length: number) {
  return String.fromCharCode(...bytes.slice(offset, offset + length));
}

function little24(bytes: Uint8Array, offset: number) {
  return bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16);
}
