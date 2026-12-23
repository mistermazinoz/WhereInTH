/**
 * WhereInTH Application Security Utilities
 *
 * Provides defense-in-depth protections for a client-side AI web application:
 * - HTML entity escaping (prevents DOM XSS in Leaflet divIcon & HTML sinks)
 * - Strict URL protocol & host sanitization (blocks javascript:, vbscript:, data:text/html, svg XSS)
 * - Filename & text sanitization (blocks path traversal & control character spoofing)
 * - Client-side sliding-window rate limiter (mitigates inference flooding / DoS)
 * - Privacy-safe Security Event Logger (never logs secrets, tokens, or raw user image data)
 */

const SECURITY_LOG_KEY = 'whereinth_security_events_v1';
const MAX_SECURITY_EVENTS = 100;

const FORBIDDEN_SECRET_KEY_RE = /(password|passwd|secret|token|authorization|cookie|apikey|api_key|credential|private_key)/i;

const HTML_ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
  '/': '&#x2F;',
};

/**
 * Escape untrusted strings before interpolating into any HTML string sink.
 */
export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"'/]/g, (ch) => HTML_ESCAPE_MAP[ch]);
}

/**
 * Strip ASCII control characters and trim untrusted text to a safe length.
 */
export function sanitizeText(value, maxLength = 240) {
  if (typeof value !== 'string') return '';
  let out = '';
  for (let i = 0; i < value.length && out.length < maxLength; i++) {
    const code = value.charCodeAt(i);
    if ((code >= 0x20 && code !== 0x7f) || code === 0x09) {
      out += value[i];
    }
  }
  return out.trim();
}

/**
 * Sanitize uploaded filenames against path traversal, null bytes, and control chars.
 */
export function sanitizeFilename(name) {
  const raw = sanitizeText(String(name || 'uploaded-image'), 140);
  const basename = raw.replace(/^.*[/\\]/, '').replace(/\.\./g, '');
  const cleaned = basename.replace(/[<>:"|?*]/g, '_').trim();
  return cleaned || 'uploaded-image';
}

/**
 * Validate external navigation URLs (Google Maps, OpenStreetMap, Wikimedia, License links).
 * Strictly allows http: and https: only; rejects javascript:, data:, vbscript:, file:, and embedded credentials.
 */
export function sanitizeHttpUrl(rawUrl, { allowedHosts = null } = {}) {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      logSecurityEvent('blocked_unsafe_url', 'high', {
        reason: `Disallowed protocol: ${parsed.protocol}`,
      });
      return null;
    }
    if (parsed.username || parsed.password) {
      logSecurityEvent('blocked_unsafe_url', 'medium', {
        reason: 'URL contains embedded credentials',
      });
      return null;
    }
    if (Array.isArray(allowedHosts) && allowedHosts.length > 0) {
      const host = parsed.hostname.toLowerCase();
      const matched = allowedHosts.some(
        (allowed) => host === allowed || host.endsWith(`.${allowed}`)
      );
      if (!matched) {
        logSecurityEvent('blocked_untrusted_host', 'medium', { host });
        return null;
      }
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Validate image src attributes (supports safe HTTPS reference images, local blob URLs,
 * and strictly raster JPEG/PNG/WebP data URLs — never SVG or HTML data URLs).
 */
export function sanitizeImageSrc(
  rawUrl,
  { allowBlob = false, allowRasterDataUrl = false, allowedHosts = null } = {}
) {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  if (allowBlob && trimmed.startsWith('blob:')) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'blob:') return trimmed;
    } catch {
      return null;
    }
  }

  if (allowRasterDataUrl && trimmed.startsWith('data:')) {
    // Strictly allow base64 raster JPEG/PNG/WebP thumbnails only (never SVG!)
    if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
      if (trimmed.length <= 250_000) return trimmed;
    }
    logSecurityEvent('blocked_unsafe_data_uri', 'high', {
      reason: 'Rejected non-raster or oversized data URI',
    });
    return null;
  }

  return sanitizeHttpUrl(trimmed, { allowedHosts });
}

/**
 * Map potentially verbose technical errors into safe, non-leaking user messages.
 */
export function sanitizeUserError(err, fallbackMessage) {
  const msg = typeof err === 'string' ? err : err?.message || '';
  if (!msg) return fallbackMessage;
  // Never expose stack traces, file paths, or raw internal URLs
  if (/at\s+\S+\s+\(|file:\/\/|C:\\|\/Users\/|node_modules|TypeError:|ReferenceError:/i.test(msg)) {
    return fallbackMessage;
  }
  return sanitizeText(msg, 220) || fallbackMessage;
}

/**
 * Strip any potentially sensitive keys before recording a security event.
 */
function scrubEventDetails(details) {
  if (!details || typeof details !== 'object') return {};
  const safe = {};
  for (const [k, v] of Object.entries(details)) {
    if (FORBIDDEN_SECRET_KEY_RE.test(k)) continue;
    if (typeof v === 'string') {
      safe[k] = sanitizeText(v, 140);
    } else if (typeof v === 'number' || typeof v === 'boolean') {
      safe[k] = v;
    }
  }
  return safe;
}

/**
 * Privacy-safe Security Event Logger (session-scoped, never logs credentials/secrets/image bytes).
 */
export function logSecurityEvent(eventType, severity = 'low', details = {}) {
  try {
    if (typeof sessionStorage === 'undefined') return;
    const raw = sessionStorage.getItem(SECURITY_LOG_KEY);
    const existing = raw ? JSON.parse(raw) : [];
    const list = Array.isArray(existing) ? existing : [];

    const entry = {
      timestamp: new Date().toISOString(),
      eventType: sanitizeText(String(eventType || 'unknown'), 64),
      severity: ['low', 'medium', 'high'].includes(severity) ? severity : 'low',
      route: typeof window !== 'undefined' ? sanitizeText(window.location.pathname, 80) : 'node',
      details: scrubEventDetails(details),
    };

    const next = [entry, ...list].slice(0, MAX_SECURITY_EVENTS);
    sessionStorage.setItem(SECURITY_LOG_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage unavailability in private modes or Node test runner
  }
}

export function getSecurityEvents() {
  try {
    if (typeof sessionStorage === 'undefined') return [];
    const raw = sessionStorage.getItem(SECURITY_LOG_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Sliding-window client-side rate limiter to protect browser AI inference from rapid automated flooding.
 */
export class AnalysisRateLimiter {
  constructor({ maxRequests = 8, windowMs = 60_000, cooldownMs = 15_000 } = {}) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
    this.cooldownMs = cooldownMs;
    this.timestamps = [];
    this.cooldownUntil = 0;
  }

  checkAndRecord(now = Date.now()) {
    if (now < this.cooldownUntil) {
      const retryAfterSec = Math.ceil((this.cooldownUntil - now) / 1000);
      logSecurityEvent('rate_limit_blocked', 'medium', { retryAfterSec });
      return {
        allowed: false,
        retryAfterSec,
        message: `มีการส่งคำขอวิเคราะห์ถี่เกินไป กรุณารอ ${retryAfterSec} วินาทีแล้วลองใหม่อีกครั้ง`,
      };
    }

    const cutoff = now - this.windowMs;
    this.timestamps = this.timestamps.filter((ts) => ts > cutoff);

    if (this.timestamps.length >= this.maxRequests) {
      this.cooldownUntil = now + this.cooldownMs;
      const retryAfterSec = Math.ceil(this.cooldownMs / 1000);
      logSecurityEvent('rate_limit_triggered', 'medium', {
        requestsInWindow: this.timestamps.length,
        retryAfterSec,
      });
      return {
        allowed: false,
        retryAfterSec,
        message: `ส่งคำขอวิเคราะห์เกินโควต้าชั่วคราว (${this.maxRequests} ครั้งต่อนาที) กรุณารอ ${retryAfterSec} วินาที`,
      };
    }

    this.timestamps.push(now);
    return { allowed: true, retryAfterSec: 0, message: null };
  }

  reset() {
    this.timestamps = [];
    this.cooldownUntil = 0;
  }
}

export const TRUSTED_REFERENCE_IMAGE_HOSTS = [
  'upload.wikimedia.org',
  'thumb.wikimedia.org',
  'commons.wikimedia.org',
];

export const TRUSTED_EXTERNAL_LINK_HOSTS = [
  'openstreetmap.org',
  'www.openstreetmap.org',
  'google.com',
  'www.google.com',
  'maps.google.com',
  'commons.wikimedia.org',
  'creativecommons.org',
  'www.gnu.org',
  'gnu.org',
  'artlibre.org',
];
