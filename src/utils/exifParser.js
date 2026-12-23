/**
 * Zero-dependency JPEG EXIF GPS & camera metadata parser.
 * Parses APP1 (0xFFE1) TIFF headers in both Intel (II) and Motorola (MM) byte orders.
 * Never uploads the image anywhere — runs 100% locally on an ArrayBuffer.
 */

function readAscii(view, offset, length) {
  let out = '';
  const end = Math.min(view.byteLength, offset + length);
  for (let i = offset; i < end; i++) {
    const ch = view.getUint8(i);
    if (ch === 0) break;
    out += String.fromCharCode(ch);
  }
  return out.trim();
}

function readRationals(view, offset, count, littleEndian) {
  const values = [];
  for (let i = 0; i < count; i++) {
    const base = offset + i * 8;
    if (base + 8 > view.byteLength) break;
    const num = view.getUint32(base, littleEndian);
    const den = view.getUint32(base + 4, littleEndian);
    values.push(den === 0 ? 0 : num / den);
  }
  return values;
}

function dmsToDecimal(dms, ref) {
  if (!Array.isArray(dms) || dms.length < 3) return null;
  const [deg, min, sec] = dms;
  if ([deg, min, sec].some((n) => typeof n !== 'number' || Number.isNaN(n))) {
    return null;
  }
  let decimal = deg + min / 60 + sec / 3600;
  if (ref === 'S' || ref === 'W') {
    decimal = -decimal;
  }
  return Number(decimal.toFixed(6));
}

const MAX_TIFF_ENTRIES = 128;

function parseGpsIfd(view, tiffStart, gpsIfdOffset, littleEndian) {
  const start = tiffStart + gpsIfdOffset;
  if (start < tiffStart || start + 2 > view.byteLength) return null;

  const entryCount = Math.min(view.getUint16(start, littleEndian), MAX_TIFF_ENTRIES);
  const raw = {};

  for (let i = 0; i < entryCount; i++) {
    const entryOffset = start + 2 + i * 12;
    if (entryOffset + 12 > view.byteLength) break;

    const tag = view.getUint16(entryOffset, littleEndian);
    const type = view.getUint16(entryOffset + 2, littleEndian);
    const count = view.getUint32(entryOffset + 4, littleEndian);
    const valueOffsetField = entryOffset + 8;

    // 0x0001 GPSLatitudeRef (ASCII)
    if (tag === 0x0001 && type === 2) {
      raw.latRef = readAscii(view, valueOffsetField, Math.min(count, 4));
    }
    // 0x0002 GPSLatitude (3 RATIONAL)
    if (tag === 0x0002 && type === 5 && count >= 3) {
      const valOffset = tiffStart + view.getUint32(valueOffsetField, littleEndian);
      raw.latDms = readRationals(view, valOffset, 3, littleEndian);
    }
    // 0x0003 GPSLongitudeRef (ASCII)
    if (tag === 0x0003 && type === 2) {
      raw.lngRef = readAscii(view, valueOffsetField, Math.min(count, 4));
    }
    // 0x0004 GPSLongitude (3 RATIONAL)
    if (tag === 0x0004 && type === 5 && count >= 3) {
      const valOffset = tiffStart + view.getUint32(valueOffsetField, littleEndian);
      raw.lngDms = readRationals(view, valOffset, 3, littleEndian);
    }
    // 0x0005 GPSAltitudeRef (BYTE)
    if (tag === 0x0005 && type === 1) {
      raw.altRef = view.getUint8(valueOffsetField);
    }
    // 0x0006 GPSAltitude (1 RATIONAL)
    if (tag === 0x0006 && type === 5 && count >= 1) {
      const valOffset = tiffStart + view.getUint32(valueOffsetField, littleEndian);
      const vals = readRationals(view, valOffset, 1, littleEndian);
      if (vals.length === 1) raw.altitude = vals[0];
    }
  }

  const lat = dmsToDecimal(raw.latDms, raw.latRef);
  const lng = dmsToDecimal(raw.lngDms, raw.lngRef);

  if (lat === null || lng === null) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  if (lat === 0 && lng === 0) return null;

  let altitude = null;
  if (typeof raw.altitude === 'number' && !Number.isNaN(raw.altitude)) {
    altitude = raw.altRef === 1 ? -Math.round(raw.altitude) : Math.round(raw.altitude);
  }

  return { lat, lng, altitude };
}

/**
 * Parse EXIF GPS and basic camera info from a JPEG ArrayBuffer.
 * Returns { hasGps, gps: { lat, lng, altitude } | null, make, model }.
 */
export function parseExifFromArrayBuffer(buffer) {
  const empty = { hasGps: false, gps: null, make: null, model: null };
  if (!buffer || buffer.byteLength < 12) return empty;

  const view = new DataView(buffer);
  // Must start with JPEG SOI 0xFFD8
  if (view.getUint16(0, false) !== 0xffd8) {
    return empty;
  }

  let offset = 2;
  const maxOffset = view.byteLength;

  while (offset + 4 <= maxOffset) {
    const marker = view.getUint16(offset, false);
    offset += 2;

    // Start of Scan or End of Image -> stop looking for metadata
    if (marker === 0xffda || marker === 0xffd9) break;
    // Standalone markers without length
    if ((marker >= 0xffd0 && marker <= 0xffd7) || marker === 0xff01) continue;
    if ((marker & 0xff00) !== 0xff00) break;

    const segmentLength = view.getUint16(offset, false);
    if (segmentLength < 2 || offset + segmentLength > maxOffset) break;

    // APP1 marker (0xFFE1)
    if (marker === 0xffe1) {
      const exifHeader = readAscii(view, offset + 2, 6);
      if (exifHeader === 'Exif') {
        const tiffStart = offset + 8;
        if (tiffStart + 8 > maxOffset) return empty;

        const byteOrderMark = view.getUint16(tiffStart, false);
        let littleEndian;
        if (byteOrderMark === 0x4949) {
          littleEndian = true; // II (Intel)
        } else if (byteOrderMark === 0x4d4d) {
          littleEndian = false; // MM (Motorola)
        } else {
          return empty;
        }

        if (view.getUint16(tiffStart + 2, littleEndian) !== 0x002a) {
          return empty;
        }

        const firstIfdOffset = view.getUint32(tiffStart + 4, littleEndian);
        const ifd0Start = tiffStart + firstIfdOffset;
        if (ifd0Start < tiffStart || ifd0Start + 2 > maxOffset) return empty;

        const entryCount = Math.min(view.getUint16(ifd0Start, littleEndian), MAX_TIFF_ENTRIES);
        let gpsIfdOffset = null;
        let make = null;
        let model = null;

        for (let i = 0; i < entryCount; i++) {
          const entryOffset = ifd0Start + 2 + i * 12;
          if (entryOffset + 12 > maxOffset) break;

          const tag = view.getUint16(entryOffset, littleEndian);
          const type = view.getUint16(entryOffset + 2, littleEndian);
          const count = view.getUint32(entryOffset + 4, littleEndian);

          // 0x8825 GPS IFD Pointer
          if (tag === 0x8825) {
            gpsIfdOffset = view.getUint32(entryOffset + 8, littleEndian);
          }
          // 0x010F Camera Make
          if (tag === 0x010f && type === 2) {
            const strOffset =
              count <= 4 ? entryOffset + 8 : tiffStart + view.getUint32(entryOffset + 8, littleEndian);
            make = readAscii(view, strOffset, count);
          }
          // 0x0110 Camera Model
          if (tag === 0x0110 && type === 2) {
            const strOffset =
              count <= 4 ? entryOffset + 8 : tiffStart + view.getUint32(entryOffset + 8, littleEndian);
            model = readAscii(view, strOffset, count);
          }
        }

        const gps =
          gpsIfdOffset !== null
            ? parseGpsIfd(view, tiffStart, gpsIfdOffset, littleEndian)
            : null;

        return {
          hasGps: Boolean(gps),
          gps,
          make,
          model,
        };
      }
    }

    offset += segmentLength;
  }

  return empty;
}

/**
 * Extract EXIF GPS metadata from a browser File or Blob.
 */
export async function extractExifGps(file) {
  try {
    // Only need the first 256 KB for EXIF headers
    const slice = file.slice(0, 262144);
    const buffer = await slice.arrayBuffer();
    return parseExifFromArrayBuffer(buffer);
  } catch {
    return { hasGps: false, gps: null, make: null, model: null };
  }
}
