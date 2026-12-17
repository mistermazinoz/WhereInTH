const HISTORY_KEY = 'whereinth_search_history_v1';
const MAX_HISTORY_ITEMS = 50;

export function loadHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveHistoryItem(item) {
  try {
    const current = loadHistory();
    const updated = [item, ...current.filter((entry) => entry.id !== item.id)].slice(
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
      const updated = [item, ...current].slice(0, 25);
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
