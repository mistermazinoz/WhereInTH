/**
 * Phase 6 — Automated Accuracy, Latency & Edge-Case Evaluation Suite
 *
 * Measures real, honest metrics:
 * 1. EXIF GPS parsing & geolocation (Thailand GPS, Outside-Thailand GPS, No GPS)
 * 2. Leave-One-Out (LOO) Cross-Validation across all multi-image locations in thailand-index.json
 *    (strictly removes the query image from the index before searching — never tests an image against itself)
 * 3. Out-of-dataset / non-landmark rejection test using real CLIP ONNX inference
 * 4. Missing/empty dataset handling
 * 5. Real CLIP ONNX inference & vector search latency
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  AutoProcessor,
  SiglipVisionModel,
  RawImage,
} from '@huggingface/transformers';
import { parseExifFromArrayBuffer } from '../src/utils/exifParser.js';
import { searchByEmbedding, searchByExifGps } from '../src/services/imageSearch.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const INDEX_FILE = path.join(__dirname, '..', 'public', 'data', 'thailand-index.json');
const CACHE_DIR = path.join(__dirname, 'data', 'image-cache-v2');
const REPORT_FILE = path.join(__dirname, 'data', 'evaluation-report.json');
const MODEL_ID = 'Xenova/siglip-base-patch16-224';

function decodeEmbedding(raw, quantization) {
  const vec = new Float32Array(raw.length);
  const scale = quantization === 'int8' ? 1 / 127 : 1;
  let normSq = 0;
  for (let i = 0; i < raw.length; i++) {
    vec[i] = raw[i] * scale;
    normSq += vec[i] * vec[i];
  }
  const norm = Math.sqrt(normSq) || 1;
  for (let i = 0; i < vec.length; i++) vec[i] /= norm;
  return vec;
}

/**
 * Build a minimal valid JPEG binary containing a real EXIF APP1 TIFF/GPS segment
 * for deterministic unit testing of exifParser.js.
 */
function buildSyntheticExifJpeg(lat, lng) {
  const buf = new ArrayBuffer(256);
  const view = new DataView(buf);
  let p = 0;

  // SOI
  view.setUint16(p, 0xffd8, false);
  p += 2;
  // APP1
  view.setUint16(p, 0xffe1, false);
  p += 2;
  const app1LenPos = p;
  p += 2;

  // "Exif\0\0"
  const exifStr = 'Exif\0\0';
  for (let i = 0; i < exifStr.length; i++) view.setUint8(p++, exifStr.charCodeAt(i));

  const tiffStart = p;
  // Little-endian "II", magic 42, IFD0 offset = 8
  view.setUint16(p, 0x4949, false);
  p += 2;
  view.setUint16(p, 0x002a, true);
  p += 2;
  view.setUint32(p, 8, true);
  p += 4;

  // IFD0: 1 entry -> GPS IFD Pointer (0x8825) at offset 26 from tiffStart
  view.setUint16(p, 1, true);
  p += 2;
  view.setUint16(p, 0x8825, true);
  p += 2;
  view.setUint16(p, 4, true); // LONG
  p += 2;
  view.setUint32(p, 1, true);
  p += 4;
  const gpsIfdRel = 26;
  view.setUint32(p, gpsIfdRel, true);
  p += 4;
  view.setUint32(p, 0, true); // next IFD = 0
  p += 4;

  // GPS IFD at tiffStart + 26: 4 entries (LatRef, Lat, LngRef, Lng)
  const gpsEntries = 4;
  const latDataRel = gpsIfdRel + 2 + gpsEntries * 12 + 4;
  const lngDataRel = latDataRel + 24;

  view.setUint16(p, gpsEntries, true);
  p += 2;

  const latRef = lat >= 0 ? 'N' : 'S';
  const lngRef = lng >= 0 ? 'E' : 'W';

  // Entry 1: GPSLatitudeRef (0x0001)
  view.setUint16(p, 0x0001, true);
  p += 2;
  view.setUint16(p, 2, true);
  p += 2;
  view.setUint32(p, 2, true);
  p += 4;
  view.setUint8(p, latRef.charCodeAt(0));
  view.setUint8(p + 1, 0);
  p += 4;

  // Entry 2: GPSLatitude (0x0002)
  view.setUint16(p, 0x0002, true);
  p += 2;
  view.setUint16(p, 5, true);
  p += 2;
  view.setUint32(p, 3, true);
  p += 4;
  view.setUint32(p, latDataRel, true);
  p += 4;

  // Entry 3: GPSLongitudeRef (0x0003)
  view.setUint16(p, 0x0003, true);
  p += 2;
  view.setUint16(p, 2, true);
  p += 2;
  view.setUint32(p, 2, true);
  p += 4;
  view.setUint8(p, lngRef.charCodeAt(0));
  view.setUint8(p + 1, 0);
  p += 4;

  // Entry 4: GPSLongitude (0x0004)
  view.setUint16(p, 0x0004, true);
  p += 2;
  view.setUint16(p, 5, true);
  p += 2;
  view.setUint32(p, 3, true);
  p += 4;
  view.setUint32(p, lngDataRel, true);
  p += 4;

  view.setUint32(p, 0, true); // next IFD

  const writeDms = (val, pos) => {
    const abs = Math.abs(val);
    const deg = Math.floor(abs);
    const minFloat = (abs - deg) * 60;
    const min = Math.floor(minFloat);
    const sec = Math.round((minFloat - min) * 60 * 100);
    view.setUint32(pos, deg, true);
    view.setUint32(pos + 4, 1, true);
    view.setUint32(pos + 8, min, true);
    view.setUint32(pos + 12, 1, true);
    view.setUint32(pos + 16, sec, true);
    view.setUint32(pos + 20, 100, true);
  };

  writeDms(lat, tiffStart + latDataRel);
  writeDms(lng, tiffStart + lngDataRel);

  const endOfExif = tiffStart + lngDataRel + 24;
  view.setUint16(app1LenPos, endOfExif - app1LenPos, false);
  // EOI
  view.setUint16(endOfExif, 0xffd9, false);

  return buf.slice(0, endOfExif + 2);
}

async function main() {
  const raw = JSON.parse(await fs.readFile(INDEX_FILE, 'utf8'));
  const quantization = raw.meta?.quantization || null;

  const locationMap = new Map();
  const locations = raw.locations.map((loc) => {
    const hydrated = {
      ...loc,
      textEmbedding: decodeEmbedding(loc.textEmbedding, quantization),
      centroidEmbedding: loc.centroidEmbedding
        ? decodeEmbedding(loc.centroidEmbedding, quantization)
        : null,
    };
    locationMap.set(loc.id, hydrated);
    return hydrated;
  });

  const images = raw.images.map((img) => ({
    ...img,
    embedding: decodeEmbedding(img.embedding, quantization),
  }));

  const fullDataset = {
    available: true,
    meta: raw.meta,
    locations,
    locationMap,
    images,
  };

  console.log(`\n=== WhereInTH Phase 6 Evaluation ===`);
  console.log(`Dataset: ${locations.length} locations, ${images.length} images\n`);

  // --- Test 1: EXIF GPS Tests ---
  const watArunLoc = locations.find((l) => l.id === 'wat-arun') || locations[0];
  const thaiExifBuf = buildSyntheticExifJpeg(watArunLoc.lat, watArunLoc.lng);
  const parsedThaiExif = parseExifFromArrayBuffer(thaiExifBuf);
  const thaiGpsRes = searchByExifGps(parsedThaiExif.gps, fullDataset, 3);
  const gpsThailandPassed =
    parsedThaiExif.hasGps &&
    thaiGpsRes.status === 'matched' &&
    thaiGpsRes.results[0]?.locationId === watArunLoc.id;

  const parisExifBuf = buildSyntheticExifJpeg(48.8584, 2.2945);
  const parsedParisExif = parseExifFromArrayBuffer(parisExifBuf);
  const parisGpsRes = searchByExifGps(parsedParisExif.gps, fullDataset, 3);
  const gpsOutsidePassed = parsedParisExif.hasGps && parisGpsRes.status === 'outside_thailand';

  const noExifBuf = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]).buffer;
  const parsedNoExif = parseExifFromArrayBuffer(noExifBuf);
  const noExifPassed = parsedNoExif.hasGps === false;

  console.log(`[1] EXIF GPS (In-Thailand -> ${watArunLoc.id}): ${gpsThailandPassed ? 'PASS' : 'FAIL'}`);
  console.log(`[2] EXIF GPS (Outside-Thailand -> rejected): ${gpsOutsidePassed ? 'PASS' : 'FAIL'}`);
  console.log(`[3] No-EXIF JPEG detection: ${noExifPassed ? 'PASS' : 'FAIL'}`);

  // --- Test 2: Empty Dataset Handling ---
  const emptyRes = searchByEmbedding(images[0].embedding, { available: false, images: [], locations: [] });
  const emptyDatasetPassed = emptyRes.status === 'no_dataset' && emptyRes.results.length === 0;
  console.log(`[4] Empty Dataset honest status: ${emptyDatasetPassed ? 'PASS' : 'FAIL'}`);

  // --- Test 3: Leave-One-Out (LOO) Accuracy on In-Dataset Photos ---
  const byLocation = new Map();
  for (const img of images) {
    if (!byLocation.has(img.locationId)) byLocation.set(img.locationId, []);
    byLocation.get(img.locationId).push(img);
  }

  let looTotal = 0;
  let top1Hits = 0;
  let top3Hits = 0;
  let totalSearchMs = 0;
  let matchedHighCount = 0;
  const perCategory = {};
  const misses = [];

  for (const [locId, locImages] of byLocation.entries()) {
    if (locImages.length < 2) continue;
    const loc = locationMap.get(locId);
    const cat = loc?.category || 'general';
    if (!perCategory[cat]) perCategory[cat] = { total: 0, top1: 0, top3: 0 };

    for (const queryImg of locImages) {
      // Strictly recompute centroid WITHOUT the held-out query image for honest LOO evaluation!
      const remainingImgs = images.filter((candidate) => candidate.id !== queryImg.id);
      const remainingSameLoc = remainingImgs.filter((c) => c.locationId === locId);
      const looLocMap = new Map(locationMap);
      if (remainingSameLoc.length > 0) {
        const dim = queryImg.embedding.length;
        const sum = new Float32Array(dim);
        for (const r of remainingSameLoc) {
          for (let d = 0; d < dim; d++) sum[d] += r.embedding[d];
        }
        let normSq = 0;
        for (let d = 0; d < dim; d++) normSq += sum[d] * sum[d];
        const norm = Math.sqrt(normSq) || 1;
        for (let d = 0; d < dim; d++) sum[d] /= norm;
        looLocMap.set(locId, { ...locationMap.get(locId), centroidEmbedding: sum });
      }

      const looDataset = {
        available: true,
        meta: raw.meta,
        locations,
        locationMap: looLocMap,
        images: remainingImgs,
      };

      const t0 = performance.now();
      const res = searchByEmbedding(queryImg.embedding, looDataset, { topK: 3 });
      totalSearchMs += performance.now() - t0;

      looTotal++;
      perCategory[cat].total++;

      const rankedIds = res.results.map((r) => r.locationId);
      const isTop1 = rankedIds[0] === locId;
      const isTop3 = rankedIds.includes(locId);

      if (isTop1) {
        top1Hits++;
        perCategory[cat].top1++;
      }
      if (isTop3) {
        top3Hits++;
        perCategory[cat].top3++;
      } else {
        misses.push({
          queryImageId: queryImg.id,
          expected: locId,
          predictedTop1: rankedIds[0] || null,
          top1VisualSim: res.results[0]?.visualSimilarity ?? null,
        });
      }
      if (res.status === 'matched') matchedHighCount++;
    }
  }

  const top1Accuracy = looTotal > 0 ? (top1Hits / looTotal) * 100 : 0;
  const top3Accuracy = looTotal > 0 ? (top3Hits / looTotal) * 100 : 0;
  const avgSearchMs = looTotal > 0 ? totalSearchMs / looTotal : 0;

  console.log(`\n[5] Leave-One-Out Cross-Validation (${looTotal} queries across multi-image locations):`);
  console.log(`    Top-1 Accuracy: ${top1Hits}/${looTotal} (${top1Accuracy.toFixed(1)}%)`);
  console.log(`    Top-3 Accuracy: ${top3Hits}/${looTotal} (${top3Accuracy.toFixed(1)}%)`);
  console.log(`    Avg Vector Search Time: ${avgSearchMs.toFixed(2)} ms`);

  // --- Test 4: Real SigLIP ONNX Inference Latency + Out-of-Dataset Rejection ---
  console.log(`\n[6] Testing real SigLIP-B/16 ONNX inference & out-of-dataset rejection...`);
  const tModelStart = performance.now();
  const processor = await AutoProcessor.from_pretrained(MODEL_ID);
  const visionModel = await SiglipVisionModel.from_pretrained(MODEL_ID, { dtype: 'q8' });
  const modelLoadMs = performance.now() - tModelStart;

  // Test inference time on 3 real cached reference images
  const sampleInferenceTimes = [];
  const sampleFiles = (await fs.readdir(CACHE_DIR)).slice(0, 3);
  for (const fileName of sampleFiles) {
    const tInf = performance.now();
    const rawImg = await RawImage.read(path.join(CACHE_DIR, fileName));
    const inputs = await processor(rawImg);
    await visionModel(inputs);
    sampleInferenceTimes.push(performance.now() - tInf);
  }
  const avgInferenceMs =
    sampleInferenceTimes.length > 0
      ? sampleInferenceTimes.reduce((a, b) => a + b, 0) / sampleInferenceTimes.length
      : 0;

  // Out-of-dataset synthetic test images (blank gray image + random noise image)
  const makeSyntheticImageEmbedding = async (pixels) => {
    const rawImg = new RawImage(pixels, 224, 224, 3);
    const inputs = await processor(rawImg);
    const out = await visionModel(inputs);
    const tensor = out.pooler_output || out.image_embeds;
    return decodeEmbedding(Array.from(tensor.data), null);
  };

  const grayPixels = new Uint8ClampedArray(224 * 224 * 3).fill(128);
  const grayEmbed = await makeSyntheticImageEmbedding(grayPixels);
  const grayResult = searchByEmbedding(grayEmbed, fullDataset, { topK: 3 });

  const noisePixels = new Uint8ClampedArray(224 * 224 * 3);
  for (let i = 0; i < noisePixels.length; i++) {
    noisePixels[i] = (i * 73 + 19) % 256;
  }
  const noiseEmbed = await makeSyntheticImageEmbedding(noisePixels);
  const noiseResult = searchByEmbedding(noiseEmbed, fullDataset, { topK: 3 });

  const oodGrayRejected = grayResult.status === 'low_confidence';
  const oodNoiseRejected = noiseResult.status === 'low_confidence';

  console.log(`    Model Load Time (cached ONNX q8): ${(modelLoadMs / 1000).toFixed(2)}s`);
  console.log(`    Avg Single-Image CLIP Inference: ${avgInferenceMs.toFixed(0)} ms`);
  console.log(
    `    Out-of-dataset (blank gray) -> status=${grayResult.status}, topVisualSim=${grayResult.results[0]?.visualSimilarity} (${oodGrayRejected ? 'PASS' : 'WARN'})`
  );
  console.log(
    `    Out-of-dataset (noise pattern) -> status=${noiseResult.status}, topVisualSim=${noiseResult.results[0]?.visualSimilarity} (${oodNoiseRejected ? 'PASS' : 'WARN'})`
  );

  const report = {
    evaluatedAt: new Date().toISOString(),
    modelId: MODEL_ID,
    dataset: {
      locationCount: locations.length,
      imageCount: images.length,
      multiImageLocations: [...byLocation.values()].filter((arr) => arr.length >= 2).length,
    },
    unitTests: {
      exifGpsThailand: gpsThailandPassed,
      exifGpsOutsideThailand: gpsOutsidePassed,
      noExifDetection: noExifPassed,
      emptyDatasetHandling: emptyDatasetPassed,
      oodBlankRejected: oodGrayRejected,
      oodNoiseRejected: oodNoiseRejected,
    },
    leaveOneOut: {
      totalQueries: looTotal,
      top1Hits,
      top3Hits,
      top1AccuracyPct: Number(top1Accuracy.toFixed(2)),
      top3AccuracyPct: Number(top3Accuracy.toFixed(2)),
      highConfidenceMatches: matchedHighCount,
      perCategory,
      sampleMisses: misses.slice(0, 10),
    },
    performance: {
      cachedModelLoadMs: Math.round(modelLoadMs),
      avgImageInferenceMs: Math.round(avgInferenceMs),
      avgVectorSearchMs: Number(avgSearchMs.toFixed(2)),
    },
    oodDetails: {
      blankGray: {
        status: grayResult.status,
        topVisualSim: grayResult.results[0]?.visualSimilarity ?? null,
      },
      noisePattern: {
        status: noiseResult.status,
        topVisualSim: noiseResult.results[0]?.visualSimilarity ?? null,
      },
    },
  };

  await fs.writeFile(REPORT_FILE, JSON.stringify(report, null, 2), 'utf8');
  console.log(`\nSaved evaluation report to ${REPORT_FILE}`);
}

main().catch((err) => {
  console.error('[Eval] Failed:', err);
  process.exit(1);
});
