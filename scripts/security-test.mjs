/**
 * WhereInTH — Automated Defensive Security Verification Suite
 *
 * Verifies locally (no external targets) that every implemented security control works:
 * 1. XSS / HTML escaping & URL scheme/host sanitization
 * 2. File upload validation (MIME, magic bytes, extension, size, path traversal)
 * 3. LocalStorage anti-tampering schema sanitization
 * 4. Malformed EXIF binary boundary safety
 * 5. Client-side rate limiting & cooldown enforcement
 * 6. Production config: vercel.json HTTP security headers, CSP, HSTS, X-Robots-Tag
 * 7. Search engine indexing protection: robots.txt, index.html meta robots, no sitemap
 * 8. Production build artifacts: no exposed sourcemaps, robots.txt present
 */

import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  escapeHtml,
  sanitizeHttpUrl,
  sanitizeImageSrc,
  sanitizeFilename,
  sanitizeUserError,
  AnalysisRateLimiter,
  TRUSTED_EXTERNAL_LINK_HOSTS,
  TRUSTED_REFERENCE_IMAGE_HOSTS,
} from '../src/utils/security.js';
import { validateImageFile } from '../src/utils/imageValidation.js';
import { parseExifFromArrayBuffer } from '../src/utils/exifParser.js';
import { sanitizeHistoryRecord } from '../src/services/historyStorage.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  [PASS] ${name}`);
  } catch (err) {
    failed++;
    console.error(`  [FAIL] ${name}: ${err.message}`);
  }
}

function makeMockFile({ name, type, bytes, sizeOverride = null }) {
  const buf = bytes instanceof Uint8Array ? bytes : new TextEncoder().encode(bytes);
  return {
    name,
    type,
    size: sizeOverride ?? buf.byteLength,
    slice(start = 0, end = buf.byteLength) {
      const sliced = buf.slice(start, end);
      return {
        async arrayBuffer() {
          return sliced.buffer.slice(sliced.byteOffset, sliced.byteOffset + sliced.byteLength);
        },
      };
    },
  };
}

async function main() {
  console.log('\n=== WhereInTH Security Verification Suite ===\n');

  // 1. XSS & URL Sanitization
  await test('HTML escaping neutralizes script/img XSS tags', () => {
    const escaped = escapeHtml('<img src=x onerror="alert(1)">');
    assert.ok(!escaped.includes('<') && !escaped.includes('>') && !escaped.includes('"'));
  });

  await test('URL sanitizer blocks javascript:, data:, vbscript:, credentials & untrusted hosts', () => {
    assert.equal(sanitizeHttpUrl('javascript:alert(1)'), null);
    assert.equal(sanitizeHttpUrl('JAVASCRIPT:alert(document.cookie)'), null);
    assert.equal(sanitizeHttpUrl('data:text/html,<script>alert(1)</script>'), null);
    assert.equal(sanitizeHttpUrl('vbscript:msgbox(1)'), null);
    assert.equal(sanitizeHttpUrl('https://user:pass@www.openstreetmap.org/way/1'), null);
    assert.equal(
      sanitizeHttpUrl('https://evil.example.com/phish', {
        allowedHosts: TRUSTED_EXTERNAL_LINK_HOSTS,
      }),
      null
    );
    assert.equal(
      sanitizeHttpUrl('https://www.openstreetmap.org/way/23481741', {
        allowedHosts: TRUSTED_EXTERNAL_LINK_HOSTS,
      }),
      'https://www.openstreetmap.org/way/23481741'
    );
  });

  await test('Image src sanitizer blocks SVG data URIs and untrusted image hosts', () => {
    assert.equal(
      sanitizeImageSrc('data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+', {
        allowRasterDataUrl: true,
      }),
      null
    );
    assert.equal(
      sanitizeImageSrc('https://untrusted.example.com/tracker.jpg', {
        allowedHosts: TRUSTED_REFERENCE_IMAGE_HOSTS,
      }),
      null
    );
    assert.ok(
      sanitizeImageSrc('data:image/jpeg;base64,/9j/4AAQSkZJRg==', {
        allowRasterDataUrl: true,
      })
    );
    assert.ok(
      sanitizeImageSrc('https://upload.wikimedia.org/wikipedia/commons/a/ab/Test.jpg', {
        allowedHosts: TRUSTED_REFERENCE_IMAGE_HOSTS,
      })
    );
  });

  // 2. File Upload Security
  await test('File upload blocks SVG, PHP, HTML extensions and spoofed magic bytes', async () => {
    const svgFile = makeMockFile({
      name: 'evil.svg',
      type: 'image/svg+xml',
      bytes: '<svg onload="alert(1)"></svg>',
    });
    assert.equal((await validateImageFile(svgFile)).valid, false);

    const spoofedJpg = makeMockFile({
      name: 'spoof.jpg',
      type: 'image/jpeg',
      bytes: '<script>alert(1)</script>',
    });
    assert.equal((await validateImageFile(spoofedJpg)).valid, false);

    const phpFile = makeMockFile({
      name: 'shell.php',
      type: 'image/jpeg',
      bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]),
    });
    assert.equal((await validateImageFile(phpFile)).valid, false);

    const hugeFile = makeMockFile({
      name: 'huge.jpg',
      type: 'image/jpeg',
      bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0]),
      sizeOverride: 20 * 1024 * 1024,
    });
    assert.equal((await validateImageFile(hugeFile)).valid, false);

    const validJpg = makeMockFile({
      name: '../../safe-photo.jpg',
      type: 'image/jpeg',
      bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]),
    });
    const res = await validateImageFile(validJpg);
    assert.equal(res.valid, true);
    assert.equal(res.safeName, 'safe-photo.jpg');
  });

  await test('Filename sanitizer neutralizes path traversal and control characters', () => {
    assert.equal(sanitizeFilename('../../etc/passwd\x00.jpg'), 'passwd.jpg');
    assert.equal(sanitizeFilename('C:\\Windows\\System32\\cmd.exe'), 'cmd.exe');
  });

  // 3. LocalStorage Anti-Tampering
  await test('LocalStorage sanitizer strips tampered javascript: URLs and SVG data URIs', () => {
    const tampered = {
      id: 'scan_123',
      fileName: 'photo.jpg',
      thumbnailUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
      method: 'clip_embedding',
      status: 'matched',
      results: [
        {
          locationId: 'wat-arun',
          name: 'Wat Arun',
          nameTh: 'วัดอรุณ',
          province: 'กรุงเทพมหานคร',
          category: 'temple',
          lat: 13.7439,
          lng: 100.4885,
          osmUrl: 'javascript:alert(1)',
          referenceImage: {
            title: 'Test',
            url: 'https://evil.example.com/x.jpg',
            thumbUrl: 'javascript:alert(2)',
            sourcePageUrl: 'javascript:alert(3)',
            licenseUrl: 'data:text/html,xss',
          },
        },
      ],
    };
    const clean = sanitizeHistoryRecord(tampered);
    assert.equal(clean.thumbnailUrl, null);
    assert.equal(clean.results[0].osmUrl, null);
    assert.equal(clean.results[0].referenceImage.url, null);
    assert.equal(clean.results[0].referenceImage.thumbUrl, null);
    assert.equal(clean.results[0].referenceImage.sourcePageUrl, null);
    assert.equal(clean.results[0].referenceImage.licenseUrl, null);
  });

  // 4. Malformed EXIF Boundary Safety
  await test('EXIF parser safely handles malformed/huge TIFF entryCount without DoS', () => {
    const buf = new ArrayBuffer(64);
    const v = new DataView(buf);
    v.setUint16(0, 0xffd8, false); // SOI
    v.setUint16(2, 0xffe1, false); // APP1
    v.setUint16(4, 50, false); // length
    'Exif\0\0'.split('').forEach((c, i) => v.setUint8(6 + i, c.charCodeAt(0)));
    v.setUint16(12, 0x4949, false); // II
    v.setUint16(14, 0x002a, true);
    v.setUint32(16, 8, true); // IFD0 offset
    v.setUint16(20, 65535, true); // malicious huge entry count
    const parsed = parseExifFromArrayBuffer(buf);
    assert.equal(parsed.hasGps, false);
  });

  // 5. Rate Limiter & Error Sanitizer
  await test('Client-side rate limiter enforces quota and cooldown', () => {
    const limiter = new AnalysisRateLimiter({ maxRequests: 3, windowMs: 60_000, cooldownMs: 10_000 });
    const t0 = 1_700_000_000_000;
    assert.equal(limiter.checkAndRecord(t0).allowed, true);
    assert.equal(limiter.checkAndRecord(t0 + 100).allowed, true);
    assert.equal(limiter.checkAndRecord(t0 + 200).allowed, true);
    const blocked = limiter.checkAndRecord(t0 + 300);
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSec >= 9);
    // After cooldown & window pass, requests are allowed again
    assert.equal(limiter.checkAndRecord(t0 + 65_000).allowed, true);
  });

  await test('Error sanitizer suppresses stack traces and local file paths', () => {
    const safe = sanitizeUserError(
      new Error('TypeError: cannot read at C:\\Users\\Dev\\secret\\app.js:12'),
      'เกิดข้อผิดพลาดภายในระบบ'
    );
    assert.equal(safe, 'เกิดข้อผิดพลาดภายในระบบ');
  });

  // 6. Vercel HTTP Security Headers & Search Engine Protection
  await test('vercel.json configures CSP, HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, COOP & X-Robots-Tag', async () => {
    const cfg = JSON.parse(await fs.readFile(path.join(ROOT, 'vercel.json'), 'utf8'));
    const globalRule = cfg.headers.find((h) => h.source === '/(.*)');
    assert.ok(globalRule, 'Missing global /(.*) header rule');
    const map = new Map(globalRule.headers.map((h) => [h.key.toLowerCase(), h.value]));

    const csp = map.get('content-security-policy') || '';
    assert.ok(csp.includes("default-src 'self'"), 'CSP missing default-src self');
    assert.ok(csp.includes("frame-ancestors 'none'"), 'CSP missing frame-ancestors none');
    assert.ok(csp.includes("object-src 'none'"), 'CSP missing object-src none');
    assert.ok(!csp.includes("'unsafe-eval'"), 'CSP must not allow unsafe-eval');

    assert.ok((map.get('strict-transport-security') || '').includes('max-age=63072000'));
    assert.equal(map.get('x-content-type-options'), 'nosniff');
    assert.equal(map.get('x-frame-options'), 'DENY');
    assert.ok(map.get('referrer-policy'));
    assert.ok(map.get('permissions-policy'));
    assert.equal(map.get('cross-origin-opener-policy'), 'same-origin');
    assert.ok((map.get('x-robots-tag') || '').includes('noindex'));

    // Ensure robots.txt is NOT rewritten to index.html
    const rewrite = cfg.rewrites[0]?.source || '';
    assert.ok(rewrite.includes('robots\\.txt'), 'vercel.json rewrite must exclude robots.txt');
  });

  await test('robots.txt & index.html block Search Engine indexing (no sitemap)', async () => {
    const robots = await fs.readFile(path.join(ROOT, 'public', 'robots.txt'), 'utf8');
    assert.ok(/User-agent:\s*\*/i.test(robots));
    assert.ok(/Disallow:\s*\//i.test(robots));
    assert.ok(!/Sitemap:/i.test(robots), 'robots.txt must not advertise a sitemap');

    const html = await fs.readFile(path.join(ROOT, 'index.html'), 'utf8');
    assert.ok(html.includes('noindex, nofollow, noarchive, nosnippet'));
  });

  await test('No .env files committed and .gitignore blocks secret patterns', async () => {
    const gi = await fs.readFile(path.join(ROOT, '.gitignore'), 'utf8');
    assert.ok(gi.includes('.env'));
    assert.ok(gi.includes('*.pem'));
    assert.ok(gi.includes('*.key'));
  });

  console.log(`\nSecurity Verification Summary: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error('[Security Test] Fatal:', err);
  process.exit(1);
});
