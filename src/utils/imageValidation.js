import { logSecurityEvent, sanitizeFilename } from './security.js';

export const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_IMAGE_DIMENSION = 12000;
export const MAX_IMAGE_PIXELS = 64_000_000; // 64 MP cap against decompression bombs

export const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const DANGEROUS_EXT_RE = /\.(svg|svgz|html?|xhtml|js|mjs|cjs|php|phtml|asp|aspx|jsp|exe|bat|cmd|ps1|sh|dll|msi)$/i;

/**
 * Verify file magic bytes to prevent spoofed non-image uploads.
 */
async function checkMagicBytes(file) {
  const headerSlice = file.slice(0, 12);
  const buffer = await headerSlice.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  // JPEG: FF D8 FF
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'image/png';
  }
  // WebP: RIFF....WEBP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }

  return null;
}

/**
 * Validate uploaded image file (extension, MIME type, magic bytes, file size).
 */
export async function validateImageFile(file) {
  if (!file) {
    return { valid: false, error: 'กรุณาเลือกไฟล์รูปภาพก่อนเริ่มการวิเคราะห์' };
  }

  const safeName = sanitizeFilename(file.name);
  if (DANGEROUS_EXT_RE.test(safeName)) {
    logSecurityEvent('blocked_dangerous_file_extension', 'high', { fileName: safeName });
    return {
      valid: false,
      error: 'ไม่อนุญาตให้อัปโหลดไฟล์สคริปต์ ไฟล์ SVG หรือไฟล์ปฏิบัติการ กรุณาใช้ภาพ JPEG, PNG หรือ WebP เท่านั้น',
    };
  }

  const dotIdx = safeName.lastIndexOf('.');
  const ext = dotIdx >= 0 ? safeName.slice(dotIdx).toLowerCase() : '';
  if (ext && !ALLOWED_EXTENSIONS.has(ext)) {
    logSecurityEvent('blocked_invalid_extension', 'medium', { ext });
    return {
      valid: false,
      error: `นามสกุลไฟล์ไม่รองรับ (${ext}) กรุณาใช้ไฟล์ .jpg, .jpeg, .png หรือ .webp เท่านั้น`,
    };
  }

  if (file.size === 0) {
    return { valid: false, error: 'ไฟล์รูปภาพว่างเปล่า ไม่สามารถอ่านข้อมูลได้' };
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    const sizeMB = (file.size / (1024 * 1024)).toFixed(1);
    logSecurityEvent('blocked_oversized_file', 'medium', { sizeBytes: file.size });
    return {
      valid: false,
      error: `ขนาดไฟล์ (${sizeMB} MB) เกินกำหนดสูงสุด 15 MB กรุณาย่อขนาดภาพแล้วลองใหม่`,
    };
  }

  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    logSecurityEvent('blocked_invalid_mime', 'medium', { mime: file.type || 'unknown' });
    return {
      valid: false,
      error: `รองรับเฉพาะไฟล์ภาพ JPEG, PNG และ WebP เท่านั้น (พบ: ${file.type || 'ไม่ระบุชนิดไฟล์'})`,
    };
  }

  const detectedType = await checkMagicBytes(file);
  if (!detectedType) {
    logSecurityEvent('blocked_spoofed_magic_bytes', 'high', {
      declaredMime: file.type,
      fileName: safeName,
    });
    return {
      valid: false,
      error: 'ไฟล์ที่อัปโหลดไม่ใช่ไฟล์ภาพที่ถูกต้อง หรือไฟล์อาจเสียหาย',
    };
  }

  return { valid: true, detectedType, safeName };
}

/**
 * Load an image from Blob/File into an HTMLImageElement and compute basic quality heuristics
 * (resolution and simple Laplacian variance proxy for blur detection).
 */
export function inspectImageQuality(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const width = img.naturalWidth;
      const height = img.naturalHeight;

      if (
        width <= 0 ||
        height <= 0 ||
        width > MAX_IMAGE_DIMENSION ||
        height > MAX_IMAGE_DIMENSION ||
        width * height > MAX_IMAGE_PIXELS
      ) {
        URL.revokeObjectURL(url);
        logSecurityEvent('blocked_decompression_bomb', 'high', { width, height });
        reject(
          new Error(
            `ความละเอียดภาพ (${width}×${height} px) เกินขอบเขตความปลอดภัยสูงสุด (ไม่เกิน ${MAX_IMAGE_DIMENSION} px และ 64 ล้านพิกเซล)`
          )
        );
        return;
      }

      // Downsample onto a small canvas to estimate sharpness (Laplacian variance)
      const sampleSize = 160;
      const scale = Math.min(1, sampleSize / Math.max(width, height));
      const cw = Math.max(16, Math.round(width * scale));
      const ch = Math.max(16, Math.round(height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = cw;
      canvas.height = ch;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, cw, ch);

      const { data } = ctx.getImageData(0, 0, cw, ch);
      const gray = new Float32Array(cw * ch);
      for (let i = 0; i < cw * ch; i++) {
        const idx = i * 4;
        gray[i] = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      }

      // 4-neighbor Laplacian variance
      let sum = 0;
      let sumSq = 0;
      let count = 0;
      for (let y = 1; y < ch - 1; y++) {
        for (let x = 1; x < cw - 1; x++) {
          const i = y * cw + x;
          const lap =
            gray[i - cw] + gray[i + cw] + gray[i - 1] + gray[i + 1] - 4 * gray[i];
          sum += lap;
          sumSq += lap * lap;
          count++;
        }
      }

      const mean = count > 0 ? sum / count : 0;
      const variance = count > 0 ? sumSq / count - mean * mean : 0;
      const isLowRes = Math.min(width, height) < 160;
      const isBlurry = variance < 35;

      URL.revokeObjectURL(url);
      resolve({
        width,
        height,
        sharpnessScore: Math.round(variance),
        isLowRes,
        isBlurry,
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('ไม่สามารถถอดรหัสภาพได้ กรุณาลองใช้ไฟล์ภาพอื่น'));
    };
    img.src = url;
  });
}

/**
 * Create a lightweight JPEG thumbnail data URL for storing safely in LocalStorage history.
 */
export function createThumbnailDataUrl(file, maxDimension = 320, quality = 0.72) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDimension / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      URL.revokeObjectURL(url);
      resolve(dataUrl);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to create thumbnail'));
    };
    img.src = url;
  });
}

/**
 * Resize an image before feeding to the vision model and also produce an 80% center crop
 * for multi-crop test-time augmentation (reduces sky/border clutter on landmark photos).
 */
export function resizeImageForModel(file, maxDimension = 512) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const natW = img.naturalWidth;
      const natH = img.naturalHeight;
      const scale = Math.min(1, maxDimension / Math.max(natW, natH));
      const w = Math.max(1, Math.round(natW * scale));
      const h = Math.max(1, Math.round(natH * scale));

      const fullCanvas = document.createElement('canvas');
      fullCanvas.width = w;
      fullCanvas.height = h;
      fullCanvas.getContext('2d').drawImage(img, 0, 0, w, h);

      // 80% center crop
      const cropFrac = 0.8;
      const sx = Math.round((natW * (1 - cropFrac)) / 2);
      const sy = Math.round((natH * (1 - cropFrac)) / 2);
      const sw = Math.max(1, Math.round(natW * cropFrac));
      const sh = Math.max(1, Math.round(natH * cropFrac));
      const cw = Math.max(1, Math.round(sw * Math.min(1, maxDimension / Math.max(sw, sh))));
      const ch = Math.max(1, Math.round(sh * Math.min(1, maxDimension / Math.max(sw, sh))));

      const cropCanvas = document.createElement('canvas');
      cropCanvas.width = cw;
      cropCanvas.height = ch;
      cropCanvas.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, cw, ch);

      const toBlobPromise = (canvas) =>
        new Promise((res, rej) =>
          canvas.toBlob(
            (b) => (b ? res(b) : rej(new Error('ไม่สามารถปรับขนาดภาพสำหรับโมเดลได้'))),
            'image/jpeg',
            0.92
          )
        );

      Promise.all([toBlobPromise(fullCanvas), toBlobPromise(cropCanvas)])
        .then(([blob, centerCropBlob]) => {
          URL.revokeObjectURL(url);
          resolve({
            blob,
            centerCropBlob,
            width: w,
            height: h,
            originalWidth: natW,
            originalHeight: natH,
          });
        })
        .catch((err) => {
          URL.revokeObjectURL(url);
          reject(err);
        });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('ไม่สามารถเปิดไฟล์ภาพเพื่อประมวลผลได้'));
    };
    img.src = url;
  });
}

export function formatFileSize(bytes) {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
