/**
 * Loads and caches the precomputed Thailand visual geolocation dataset (/data/thailand-index.json).
 * Handles empty or missing datasets honestly without fabricating fallback data.
 */

const DATASET_URL = '/data/thailand-index.json';

let cachedDataset = null;
let loadPromise = null;

/**
 * Decode a quantized int8 embedding array (scaled by 127) or float array back to Float32Array
 * and ensure unit L2 norm for fast cosine similarity via dot product.
 */
function decodeEmbedding(raw, quantization = null) {
  if (!raw || !Array.isArray(raw) || raw.length === 0) return null;
  const vec = new Float32Array(raw.length);
  const scale = quantization === 'int8' ? 1 / 127 : 1;
  let normSq = 0;
  for (let i = 0; i < raw.length; i++) {
    const v = raw[i] * scale;
    vec[i] = v;
    normSq += v * v;
  }
  const norm = Math.sqrt(normSq);
  if (norm > 0) {
    for (let i = 0; i < vec.length; i++) {
      vec[i] /= norm;
    }
  }
  return vec;
}

export function getCachedDataset() {
  return cachedDataset;
}

export async function loadDataset({ force = false } = {}) {
  if (cachedDataset && !force) {
    return cachedDataset;
  }
  if (loadPromise && !force) {
    return loadPromise;
  }

  loadPromise = (async () => {
    try {
      const response = await fetch(DATASET_URL, { cache: 'default' });
      if (!response.ok) {
        if (response.status === 404) {
          cachedDataset = {
            available: false,
            reason: 'ยังไม่มีไฟล์ฐานข้อมูลอ้างอิง (public/data/thailand-index.json)',
            meta: {
              locationCount: 0,
              imageCount: 0,
              provinceCount: 0,
              modelId: null,
              generatedAt: null,
            },
            locations: [],
            images: [],
          };
          return cachedDataset;
        }
        throw new Error(`HTTP ${response.status}`);
      }

      const raw = await response.json();
      const quantization = raw?.meta?.quantization || null;
      const locations = Array.isArray(raw?.locations) ? raw.locations : [];
      const rawImages = Array.isArray(raw?.images) ? raw.images : [];

      const locationMap = new Map();
      const hydratedLocations = locations.map((loc) => {
        const hydrated = {
          ...loc,
          textEmbedding: decodeEmbedding(loc.textEmbedding, quantization),
          centroidEmbedding: decodeEmbedding(loc.centroidEmbedding, quantization),
        };
        locationMap.set(loc.id, hydrated);
        return hydrated;
      });

      const hydratedImages = rawImages
        .map((img) => ({
          ...img,
          embedding: decodeEmbedding(img.embedding, quantization),
        }))
        .filter((img) => img.embedding && locationMap.has(img.locationId));

      const uniqueProvinces = new Set(
        hydratedLocations.map((l) => l.province).filter(Boolean)
      );

      cachedDataset = {
        available: hydratedLocations.length > 0 && hydratedImages.length > 0,
        reason:
          hydratedLocations.length === 0 || hydratedImages.length === 0
            ? 'ฐานข้อมูลอ้างอิงว่างเปล่า ยังไม่มีภาพอ้างอิงที่ผ่านการสร้าง Embedding'
            : null,
        meta: {
          version: raw?.meta?.version || '1.0.0',
          modelId: raw?.meta?.modelId || null,
          embeddingDim: raw?.meta?.embeddingDim || 512,
          quantization,
          generatedAt: raw?.meta?.generatedAt || null,
          sources: raw?.meta?.sources || ['OpenStreetMap', 'Wikimedia Commons'],
          locationCount: hydratedLocations.length,
          imageCount: hydratedImages.length,
          provinceCount: uniqueProvinces.size,
        },
        locations: hydratedLocations,
        locationMap,
        images: hydratedImages,
      };

      return cachedDataset;
    } catch (err) {
      cachedDataset = {
        available: false,
        reason: `ไม่สามารถโหลดฐานข้อมูลอ้างอิงได้ (${err.message})`,
        meta: {
          locationCount: 0,
          imageCount: 0,
          provinceCount: 0,
          modelId: null,
          generatedAt: null,
        },
        locations: [],
        locationMap: new Map(),
        images: [],
      };
      return cachedDataset;
    } finally {
      loadPromise = null;
    }
  })();

  return loadPromise;
}
