import { haversineDistanceKm, isWithinThailand, getCategoryLabel } from '../utils/geoUtils.js';

/**
 * Compute cosine similarity between two equal-length vectors.
 */
export function cosineSimilarity(vecA, vecB) {
  if (!vecA || !vecB || vecA.length !== vecB.length || vecA.length === 0) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    const a = vecA[i];
    const b = vecB[i];
    dot += a * b;
    normA += a * a;
    normB += b * b;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

/**
 * Calibrated thresholds for SigLIP-B/16 (`Xenova/siglip-base-patch16-224`, q8).
 * SigLIP produces sharply separated cross-modal text alignment (typically 0.06..0.16
 * for matching landmarks vs <0.02 or negative for unrelated / blank / noise images).
 * NOTE: Similarity thresholds are NOT accuracy probabilities.
 */
export const THRESHOLDS = {
  HIGH_VISUAL: 0.72,
  HIGH_TEXT: 0.055,
  MODERATE_VISUAL: 0.62,
  MODERATE_TEXT: 0.03,
  STRONG_COMBINED: 0.68,
  MODERATE_COMBINED: 0.56,
};

/**
 * Normalize SigLIP image-text cosine similarity (typically -0.02..0.15) into [0, 1] for fusion only.
 * The raw textSimilarity is always preserved and displayed transparently.
 */
function normalizeSiglipTextAlignment(rawTextSim) {
  if (typeof rawTextSim !== 'number' || Number.isNaN(rawTextSim)) return 0;
  const clamped = Math.max(0.0, Math.min(0.15, rawTextSim));
  return clamped / 0.15;
}

/**
 * Search by EXIF GPS coordinates when present in the uploaded image.
 */
export function searchByExifGps(gps, dataset, topK = 3) {
  if (!gps || typeof gps.lat !== 'number' || typeof gps.lng !== 'number') {
    return {
      status: 'low_confidence',
      statusMessage: 'ไม่พบพิกัด GPS ที่ถูกต้องในไฟล์ภาพ',
      results: [],
    };
  }

  if (!isWithinThailand(gps.lat, gps.lng)) {
    return {
      status: 'outside_thailand',
      statusMessage: `พิกัด EXIF GPS (${gps.lat.toFixed(5)}, ${gps.lng.toFixed(5)}) อยู่นอกขอบเขตประเทศไทย ระบบ WhereInTH รองรับเฉพาะสถานที่ในประเทศไทย`,
      results: [],
    };
  }

  if (!dataset || !dataset.available || !dataset.locations?.length) {
    return {
      status: 'matched',
      statusMessage: 'พบพิกัด EXIF GPS ในประเทศไทย แต่ยังไม่มีฐานข้อมูลสถานที่เพื่อจับคู่ชื่อสถานที่ใกล้เคียง',
      results: [
        {
          locationId: 'exif-direct',
          name: 'EXIF GPS Coordinates (Thailand)',
          nameTh: 'ตำแหน่งพิกัดจากไฟล์ภาพ (EXIF GPS)',
          province: 'ระบุจากพิกัด GPS',
          category: 'general',
          lat: gps.lat,
          lng: gps.lng,
          osmUrl: `https://www.openstreetmap.org/?mlat=${gps.lat}&mlon=${gps.lng}#map=16/${gps.lat}/${gps.lng}`,
          visualSimilarity: null,
          textSimilarity: null,
          combinedScore: null,
          distanceKm: 0,
          reliabilityLevel: 'verified_gps',
          referenceImage: null,
          reasons: [
            'ตรวจพบพิกัด EXIF GPS ฝังอยู่ในไฟล์ภาพต้นฉบับและอยู่ในเขตประเทศไทย',
            'ยังไม่มีฐานข้อมูลสถานที่อ้างอิง จึงแสดงตำแหน่งตามพิกัด GPS โดยตรง',
          ],
        },
      ],
    };
  }

  const imagesByLoc = new Map();
  for (const img of dataset.images || []) {
    if (!imagesByLoc.has(img.locationId)) {
      imagesByLoc.set(img.locationId, img);
    }
  }

  const ranked = dataset.locations
    .filter((loc) => typeof loc.lat === 'number' && typeof loc.lng === 'number')
    .map((loc) => {
      const distanceKm = haversineDistanceKm(gps.lat, gps.lng, loc.lat, loc.lng);
      const refImg = imagesByLoc.get(loc.id) || null;
      const isVeryClose = distanceKm <= 5;
      return {
        locationId: loc.id,
        name: loc.name,
        nameTh: loc.nameTh || loc.name,
        province: loc.province,
        category: loc.category,
        lat: loc.lat,
        lng: loc.lng,
        osmId: loc.osmId,
        osmUrl: loc.osmUrl,
        visualSimilarity: null,
        textSimilarity: null,
        combinedScore: null,
        distanceKm,
        reliabilityLevel: isVeryClose ? 'verified_gps' : 'moderate',
        referenceImage: refImg
          ? {
              title: refImg.title,
              url: refImg.url,
              thumbUrl: refImg.thumbUrl,
              author: refImg.author,
              license: refImg.license,
              licenseUrl: refImg.licenseUrl,
              sourcePageUrl: refImg.sourcePageUrl,
            }
          : null,
        reasons: [
          `ตรวจพบพิกัด EXIF GPS ในไฟล์ภาพ (${gps.lat.toFixed(5)}, ${gps.lng.toFixed(5)})`,
          isVeryClose
            ? `สถานที่นี้อยู่ห่างจากพิกัด EXIF เพียง ${distanceKm.toFixed(2)} กม.`
            : `สถานที่อ้างอิงที่ใกล้พิกัด EXIF ที่สุดในฐานข้อมูล (ระยะห่าง ${distanceKm.toFixed(1)} กม.)`,
        ],
      };
    })
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, topK);

  const closest = ranked[0];
  return {
    status: closest && closest.distanceKm <= 25 ? 'matched' : 'possible_match',
    statusMessage:
      closest && closest.distanceKm <= 5
        ? `ยืนยันตำแหน่งจาก EXIF GPS ใกล้กับ ${closest.nameTh} จังหวัด${closest.province}`
        : 'พบพิกัด EXIF GPS ในประเทศไทย และแสดงสถานที่อ้างอิงที่อยู่ใกล้พิกัดนี้มากที่สุด',
    results: ranked,
  };
}

/**
 * Multi-view, multi-signal SigLIP visual geolocation search:
 * Combines Best View Visual Similarity + Top-3 Multi-View Mean + Location Centroid +
 * SigLIP Cross-Modal Place Description Alignment + Geographic Metadata.
 */
export function searchByEmbedding(
  queryEmbedding,
  dataset,
  { topK = 3, quality = null, ocrText = '' } = {}
) {
  if (!dataset || !dataset.available || !dataset.images?.length) {
    return {
      status: 'no_dataset',
      statusMessage:
        dataset?.reason ||
        'ยังไม่มีฐานข้อมูลภาพอ้างอิงที่พร้อมใช้งาน กรุณาสร้างฐานข้อมูลก่อนค้นหาสถานที่',
      results: [],
    };
  }

  if (!queryEmbedding || queryEmbedding.length === 0) {
    return {
      status: 'low_confidence',
      statusMessage: 'ไม่สามารถสร้างเวกเตอร์ภาพสำหรับการค้นหาได้',
      results: [],
    };
  }

  const normalizedOcr = (ocrText || '').trim().toLowerCase();
  const locationMatches = new Map();

  for (const img of dataset.images) {
    const sim = cosineSimilarity(queryEmbedding, img.embedding);
    let bucket = locationMatches.get(img.locationId);
    if (!bucket) {
      bucket = {
        bestImage: img,
        bestVisualSim: sim,
        allSims: [sim],
      };
      locationMatches.set(img.locationId, bucket);
    } else {
      bucket.allSims.push(sim);
      if (sim > bucket.bestVisualSim) {
        bucket.bestVisualSim = sim;
        bucket.bestImage = img;
      }
    }
  }

  const candidates = [];

  for (const [locationId, bucket] of locationMatches.entries()) {
    const loc = dataset.locationMap.get(locationId);
    if (!loc) continue;

    bucket.allSims.sort((a, b) => b - a);
    const bestVisual = bucket.bestVisualSim;

    // Top-3 multi-view average (rewards consistent match across multiple viewpoints)
    const topN = bucket.allSims.slice(0, Math.min(3, bucket.allSims.length));
    const topKMeanVisual = topN.reduce((acc, v) => acc + v, 0) / topN.length;

    // Prototype centroid similarity (if available in v2 index)
    const centroidSim = loc.centroidEmbedding
      ? cosineSimilarity(queryEmbedding, loc.centroidEmbedding)
      : topKMeanVisual;

    // Cross-modal SigLIP Image-to-Place-Description alignment
    const rawTextSim = loc.textEmbedding
      ? cosineSimilarity(queryEmbedding, loc.textEmbedding)
      : null;
    const normTextScore = rawTextSim !== null ? normalizeSiglipTextAlignment(rawTextSim) : 0;

    const hasValidThaiCoords = isWithinThailand(loc.lat, loc.lng);
    const geoMetadataScore = hasValidThaiCoords ? 0.015 : 0;

    let ocrBonus = 0;
    if (normalizedOcr.length >= 3) {
      const targetNames = `${loc.name || ''} ${loc.nameTh || ''} ${loc.province || ''}`.toLowerCase();
      if (targetNames.includes(normalizedOcr)) {
        ocrBonus = 0.08;
      }
    }

    // Multi-signal weighted score (empirically tuned on 66-location LOO benchmark):
    // Best View (50%) + Multi-View Top-3 Avg (25%) + Location Centroid (15%) + SigLIP Text Alignment (8.5%) + Geo (1.5%)
    const combinedScore =
      rawTextSim !== null
        ? bestVisual * 0.50 +
          topKMeanVisual * 0.25 +
          centroidSim * 0.15 +
          normTextScore * 0.085 +
          geoMetadataScore +
          ocrBonus
        : bestVisual * 0.55 + topKMeanVisual * 0.28 + centroidSim * 0.155 + geoMetadataScore + ocrBonus;

    candidates.push({
      loc,
      bestImage: bucket.bestImage,
      visualSimilarity: bestVisual,
      topKMeanVisual,
      centroidSim,
      imageCountForLocation: bucket.allSims.length,
      textSimilarity: rawTextSim,
      combinedScore,
      hasValidThaiCoords,
      ocrBonus,
    });
  }

  candidates.sort((a, b) => b.combinedScore - a.combinedScore);
  const topCandidates = candidates.slice(0, topK);

  if (topCandidates.length === 0) {
    return {
      status: 'low_confidence',
      statusMessage: 'ไม่พบสถานที่อ้างอิงที่สอดคล้องในฐานข้อมูล',
      results: [],
    };
  }

  const best = topCandidates[0];
  const second = topCandidates[1] || null;
  const margin = second ? best.combinedScore - second.combinedScore : 0.05;

  let overallStatus;
  let statusMessage;
  const bestHasText = typeof best.textSimilarity === 'number';
  const passesHighText = !bestHasText || best.textSimilarity >= THRESHOLDS.HIGH_TEXT;
  const passesModText = !bestHasText || best.textSimilarity >= THRESHOLDS.MODERATE_TEXT;

  if (
    best.visualSimilarity >= THRESHOLDS.HIGH_VISUAL &&
    passesHighText &&
    best.combinedScore >= THRESHOLDS.STRONG_COMBINED &&
    !quality?.isBlurry
  ) {
    overallStatus = 'matched';
    statusMessage = `พบความคล้ายคลึงทางสายตาและคำอธิบายสถานที่ในระดับสูงกับ ${best.loc.nameTh || best.loc.name} จังหวัด${best.loc.province}`;
  } else if (
    best.visualSimilarity >= THRESHOLDS.MODERATE_VISUAL &&
    passesModText &&
    best.combinedScore >= THRESHOLDS.MODERATE_COMBINED
  ) {
    overallStatus = 'possible_match';
    statusMessage =
      'พบสถานที่ที่มีลักษณะทางสายตาใกล้เคียง แต่ยังไม่สามารถยืนยันได้ 100% ว่าเป็นสถานที่เดียวกัน กรุณาเปรียบเทียบภาพอ้างอิงประกอบ';
  } else {
    overallStatus = 'low_confidence';
    statusMessage =
      'ไม่สามารถระบุสถานที่ได้อย่างน่าเชื่อถือ เนื่องจากค่าความคล้ายคลึงทางสายตาหรือความสอดคล้องกับคำอธิบายสถานที่ต่ำกว่าเกณฑ์ สถานที่ในภาพอาจยังไม่อยู่ในฐานข้อมูล ภาพไม่ชัดเจน หรือไม่ใช่สถานที่สำคัญในประเทศไทย';
  }

  const formattedResults = topCandidates.map((c, idx) => {
    let reliabilityLevel = 'low';
    const hasText = typeof c.textSimilarity === 'number';
    const cHighText = !hasText || c.textSimilarity >= THRESHOLDS.HIGH_TEXT;
    const cModText = !hasText || c.textSimilarity >= THRESHOLDS.MODERATE_TEXT;

    if (
      c.visualSimilarity >= THRESHOLDS.HIGH_VISUAL &&
      cHighText &&
      c.combinedScore >= THRESHOLDS.STRONG_COMBINED &&
      !quality?.isBlurry
    ) {
      reliabilityLevel = 'high';
    } else if (
      c.visualSimilarity >= THRESHOLDS.MODERATE_VISUAL &&
      cModText &&
      c.combinedScore >= THRESHOLDS.MODERATE_COMBINED
    ) {
      reliabilityLevel = 'moderate';
    }

    const reasons = [];
    reasons.push(
      `ความคล้ายคลึงทางสายตาสูงสุด (Visual Cosine) = ${c.visualSimilarity.toFixed(4)} เทียบกับ "${c.bestImage.title}"`
    );

    if (c.imageCountForLocation > 1) {
      reasons.push(
        `สอดคล้องหลายมุมมอง (ค่าเฉลี่ย Top-3 Views = ${c.topKMeanVisual.toFixed(4)} จากภาพอ้างอิง ${c.imageCountForLocation} มุมมอง)`
      );
    }

    if (typeof c.textSimilarity === 'number') {
      reasons.push(
        `ความสอดคล้องกับคำอธิบายสถานที่ "${getCategoryLabel(c.loc.category)}" (SigLIP Text Alignment = ${c.textSimilarity.toFixed(4)})`
      );
    }

    if (idx === 0 && margin >= 0.035 && reliabilityLevel !== 'low') {
      reasons.push(`คะแนนรวมนำอันดับถัดไปอย่างชัดเจน (+${margin.toFixed(4)})`);
    } else if (reliabilityLevel === 'low') {
      reasons.push(
        `ค่าความคล้ายคลึงต่ำกว่าเกณฑ์ยืนยัน (Visual >= ${THRESHOLDS.MODERATE_VISUAL} และ Text Alignment >= ${THRESHOLDS.MODERATE_TEXT}) — ภาพที่คล้ายกันบางส่วนไม่ได้หมายความว่าเป็นสถานที่เดียวกัน`
      );
    }

    if (!c.hasValidThaiCoords) {
      reasons.push('คำเตือน: ข้อมูลพิกัดของรายการนี้ไม่สมบูรณ์');
    }

    return {
      locationId: c.loc.id,
      name: c.loc.name,
      nameTh: c.loc.nameTh || c.loc.name,
      province: c.loc.province,
      category: c.loc.category,
      lat: c.loc.lat,
      lng: c.loc.lng,
      osmId: c.loc.osmId,
      osmUrl: c.loc.osmUrl,
      visualSimilarity: Number(c.visualSimilarity.toFixed(4)),
      textSimilarity:
        typeof c.textSimilarity === 'number' ? Number(c.textSimilarity.toFixed(4)) : null,
      combinedScore: Number(c.combinedScore.toFixed(4)),
      reliabilityLevel,
      referenceImage: {
        title: c.bestImage.title,
        url: c.bestImage.url,
        thumbUrl: c.bestImage.thumbUrl,
        author: c.bestImage.author,
        license: c.bestImage.license,
        licenseUrl: c.bestImage.licenseUrl,
        sourcePageUrl: c.bestImage.sourcePageUrl,
      },
      reasons,
    };
  });

  return {
    status: overallStatus,
    statusMessage,
    results: formattedResults,
  };
}
