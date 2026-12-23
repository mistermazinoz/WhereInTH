import {
  sanitizeHttpUrl,
  sanitizeImageSrc,
  sanitizeText,
  TRUSTED_EXTERNAL_LINK_HOSTS,
  TRUSTED_REFERENCE_IMAGE_HOSTS,
  logSecurityEvent,
} from '../utils/security.js';

const HISTORY_KEY = 'whereinth_search_history_v1';
const MAX_HISTORY_ITEMS = 50;
const VALID_STATUSES = new Set([
  'matched',
  'possible_match',
  'low_confidence',
  'no_dataset',
  'outside_thailand',
]);
const VALID_METHODS = new Set(['clip_embedding', 'exif_gps']);

function sanitizeResultEntry(entry) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
  const ref = entry.referenceImage;
  const sanitizedRef =
    ref && typeof ref === 'object'
      ? {
          title: sanitizeText(ref.title, 200),
          url: sanitizeImageSrc(ref.url, { allowedHosts: TRUSTED_REFERENCE_IMAGE_HOSTS }),
          thumbUrl: sanitizeImageSrc(ref.thumbUrl, { allowedHosts: TRUSTED_REFERENCE_IMAGE_HOSTS }),
          author: sanitizeText(ref.author, 140),
          license: sanitizeText(ref.license, 80),
          licenseUrl: sanitizeHttpUrl(ref.licenseUrl, {
            allowedHosts: TRUSTED_EXTERNAL_LINK_HOSTS,
          }),
          sourcePageUrl: sanitizeHttpUrl(ref.sourcePageUrl, {
            allowedHosts: TRUSTED_EXTERNAL_LINK_HOSTS,
          }),
        }
      : null;

  return {
    locationId: sanitizeText(entry.locationId, 80),
    name: sanitizeText(entry.name, 160),
    nameTh: sanitizeText(entry.nameTh, 160),
    province: sanitizeText(entry.province, 80),
    category: sanitizeText(entry.category, 40),
    lat: typeof entry.lat === 'number' && Number.isFinite(entry.lat) ? entry.lat : null,
    lng: typeof entry.lng === 'number' && Number.isFinite(entry.lng) ? entry.lng : null,
    osmId: sanitizeText(entry.osmId, 64) || null,
    osmUrl: sanitizeHttpUrl(entry.osmUrl, { allowedHosts: TRUSTED_EXTERNAL_LINK_HOSTS }),
    visualSimilarity:
      typeof entry.visualSimilarity === 'number' && Number.isFinite(entry.visualSimilarity)
        ? entry.visualSimilarity
        : null,
    textSimilarity:
      typeof entry.textSimilarity === 'number' && Number.isFinite(entry.textSimilarity)
        ? entry.textSimilarity
        : null,
    combinedScore:
      typeof entry.combinedScore === 'number' && Number.isFinite(entry.combinedScore)
        ? entry.combinedScore
        : null,
    distanceKm:
      typeof entry.distanceKm === 'number' && Number.isFinite(entry.distanceKm)
        ? entry.distanceKm
        : undefined,
    reliabilityLevel: ['verified_gps', 'high', 'moderate', 'low'].includes(entry.reliabilityLevel)
      ? entry.reliabilityLevel
      : 'low',
    referenceImage: sanitizedRef,
    reasons: Array.isArray(entry.reasons)
      ? entry.reasons.slice(0, 6).map((r) => sanitizeText(r, 260)).filter(Boolean)
      : [],
  };
}

export function sanitizeHistoryRecord(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return null;
  const id = sanitizeText(record.id, 64);
  if (!id) return null;

  const results = Array.isArray(record.results)
    ? record.results.slice(0, 5).map(sanitizeResultEntry).filter(Boolean)
    : [];

  const gps = record.exif?.gps;
  const hasValidGps =
    Boolean(record.exif?.hasGps) &&
    typeof gps?.lat === 'number' &&
    Number.isFinite(gps.lat) &&
    typeof gps?.lng === 'number' &&
    Number.isFinite(gps.lng);

  return {
    id,
    fileName: sanitizeText(record.fileName, 140) || 'uploaded-image',
    imageUrl: null,
    thumbnailUrl: sanitizeImageSrc(record.thumbnailUrl, { allowRasterDataUrl: true }),
    method: VALID_METHODS.has(record.method) ? record.method : 'clip_embedding',
    status: VALID_STATUSES.has(record.status) ? record.status : 'low_confidence',
    statusMessage: sanitizeText(record.statusMessage, 320),
    exif: {
      hasGps: hasValidGps,
      gps: hasValidGps
        ? {
            lat: gps.lat,
            lng: gps.lng,
            altitude:
              typeof gps.altitude === 'number' && Number.isFinite(gps.altitude)
                ? gps.altitude
                : null,
          }
        : null,
      make: sanitizeText(record.exif?.make, 60) || null,
      model: sanitizeText(record.exif?.model, 60) || null,
    },
    quality:
      record.quality && typeof record.quality === 'object'
        ? {
            width: Number.isFinite(record.quality.width) ? record.quality.width : 0,
            height: Number.isFinite(record.quality.height) ? record.quality.height : 0,
            sharpnessScore: Number.isFinite(record.quality.sharpnessScore)
              ? record.quality.sharpnessScore
              : 0,
            isLowRes: Boolean(record.quality.isLowRes),
            isBlurry: Boolean(record.quality.isBlurry),
          }
        : null,
    results,
    topResult: results[0] || null,
    processingTimeMs:
      typeof record.processingTimeMs === 'number' && Number.isFinite(record.processingTimeMs)
        ? Math.max(0, record.processingTimeMs)
        : null,
    backend: ['webgpu', 'wasm'].includes(record.backend) ? record.backend : null,
    modelId: sanitizeText(record.modelId, 100) || null,
    datasetStats:
      record.datasetStats && typeof record.datasetStats === 'object'
        ? {
            locationCount: Number.isFinite(record.datasetStats.locationCount)
              ? record.datasetStats.locationCount
              : 0,
            imageCount: Number.isFinite(record.datasetStats.imageCount)
              ? record.datasetStats.imageCount
              : 0,
          }
        : null,
    analyzedAt: sanitizeText(record.analyzedAt, 40) || new Date().toISOString(),
  };
}

export function loadHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      logSecurityEvent('tampered_local_storage', 'medium', { key: HISTORY_KEY });
      return [];
    }
    const sanitized = parsed
      .slice(0, MAX_HISTORY_ITEMS)
      .map(sanitizeHistoryRecord)
      .filter(Boolean);
    if (sanitized.length !== parsed.slice(0, MAX_HISTORY_ITEMS).length) {
      logSecurityEvent('sanitized_corrupt_history_entries', 'low', {
        dropped: parsed.length - sanitized.length,
      });
    }
    return sanitized;
  } catch {
    logSecurityEvent('corrupt_local_storage', 'medium', { key: HISTORY_KEY });
    return [];
  }
}

export function saveHistoryItem(item) {
  const safeItem = sanitizeHistoryRecord(item);
  if (!safeItem) return loadHistory();
  try {
    const current = loadHistory();
    const updated = [safeItem, ...current.filter((entry) => entry.id !== safeItem.id)].slice(
      0,
      MAX_HISTORY_ITEMS
    );
    localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
    return updated;
  } catch {
    // QuotaExceededError fallback: drop thumbnails on older items and retry
    try {
      const current = loadHistory().map((entry, idx) =>
        idx >= 5 ? { ...entry, thumbnailUrl: null } : entry
      );
      const updated = [safeItem, ...current].slice(0, 25);
      localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
      return updated;
    } catch {
      return loadHistory();
    }
  }
}

export function deleteHistoryItem(id) {
  const updated = loadHistory().filter((item) => item.id !== id);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
  return updated;
}

export function clearHistory() {
  try {
    localStorage.removeItem(HISTORY_KEY);
  } catch {
    // ignore
  }
  return [];
}

/**
 * Compute real dashboard statistics strictly from LocalStorage history & real Dataset metadata.
 * Never fabricates numbers.
 */
export function computeDashboardStats(history, datasetMeta) {
  const totalSearches = history.length;

  const provinceCounts = {};
  const categoryCounts = {};
  let gpsDetectedCount = 0;
  let aiMatchedCount = 0;
  let unreliableCount = 0;
  let totalProcessingMs = 0;
  let processingCount = 0;

  for (const item of history) {
    if (item.method === 'exif_gps') {
      gpsDetectedCount++;
    }
    if (item.status === 'matched' || item.status === 'possible_match') {
      aiMatchedCount++;
    } else if (item.status === 'low_confidence' || item.status === 'no_dataset') {
      unreliableCount++;
    }

    if (typeof item.processingTimeMs === 'number' && item.processingTimeMs > 0) {
      totalProcessingMs += item.processingTimeMs;
      processingCount++;
    }

    const top = item.topResult;
    if (top && item.status !== 'low_confidence' && item.status !== 'no_dataset') {
      if (top.province) {
        provinceCounts[top.province] = (provinceCounts[top.province] || 0) + 1;
      }
      if (top.category) {
        categoryCounts[top.category] = (categoryCounts[top.category] || 0) + 1;
      }
    }
  }

  const topProvinces = Object.entries(provinceCounts)
    .map(([province, count]) => ({ province, count }))
    .sort((a, b) => b.count - a.count);

  const topCategories = Object.entries(categoryCounts)
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count);

  const avgProcessingMs = processingCount > 0 ? Math.round(totalProcessingMs / processingCount) : null;

  return {
    totalSearches,
    gpsDetectedCount,
    aiMatchedCount,
    unreliableCount,
    avgProcessingMs,
    topProvinces,
    topCategories,
    datasetLocationCount: datasetMeta?.locationCount ?? 0,
    datasetImageCount: datasetMeta?.imageCount ?? 0,
    datasetProvinceCount: datasetMeta?.provinceCount ?? 0,
    datasetModel: datasetMeta?.modelId ?? null,
    datasetUpdatedAt: datasetMeta?.generatedAt ?? null,
  };
}
