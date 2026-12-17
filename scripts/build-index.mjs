/**
 * Phase 4 (v2 — SigLIP-B/16 Self-Filtered & Deduplicated Multi-View Index Builder)
 *
 * Uses `Xenova/siglip-base-patch16-224` (`dtype: 'q8'`, 768-dim, 4x finer spatial detail than ViT-B/32).
 * For each location:
 * 1. Downloads up to 12 license-verified Wikimedia Commons candidate thumbnails.
 * 2. Computes SigLIP image embeddings + scores each candidate against:
 *    - Positive landmark description prompt
 *    - Negative distractor prompts (signs, plaques, animals/insects, maps/diagrams, portraits)
 * 3. Rejects off-topic / sign / non-landmark outlier photos automatically!
 * 4. Deduplicates near-identical angles (cosine > 0.94) so kept photos maximize viewpoint diversity.
 * 5. Retains up to 8 best diverse views per location + computes L2-normalized location centroid embedding
 *    + location SigLIP text embedding, all quantized to int8 for compact fast browser loading.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  AutoProcessor,
  AutoTokenizer,
  SiglipVisionModel,
  SiglipTextModel,
  RawImage,
} from '@huggingface/transformers';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OSM_FILE = path.join(__dirname, 'data', 'osm-locations.json');
const WIKI_FILE = path.join(__dirname, 'data', 'wikimedia-images.json');
const CACHE_DIR = path.join(__dirname, 'data', 'image-cache-v2');
const OUTPUT_INDEX = path.join(__dirname, '..', 'public', 'data', 'thailand-index.json');

const MODEL_ID = 'Xenova/siglip-base-patch16-224';
const USER_AGENT = 'WhereInTH-Hackathon-IndexBuilder/2.0 (https://github.com/whereinth; educational-open-source)';
const MAX_KEPT_PER_LOCATION = 8;
const DEDUP_COSINE_THRESHOLD = 0.945;

const NEGATIVE_PROMPTS = [
  'a road sign, street sign, exit sign, information board, or plaque',
  'a close-up photo of a bird, insect, flower, plant, or animal',
  'a map, diagram, floor plan, logo, or old black and white document',
  'a portrait selfie of a person inside a room',
];

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function l2Normalize(typedArray) {
  const out = new Float32Array(typedArray.length);
  let normSq = 0;
  for (let i = 0; i < typedArray.length; i++) {
    const v = typedArray[i];
    out[i] = v;
    normSq += v * v;
  }
  const norm = Math.sqrt(normSq) || 1;
  for (let i = 0; i < out.length; i++) {
    out[i] /= norm;
  }
  return out;
}

function dot(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

function quantizeInt8(unitVec) {
  const out = new Array(unitVec.length);
  for (let i = 0; i < unitVec.length; i++) {
    const clamped = Math.max(-1, Math.min(1, unitVec[i]));
    out[i] = Math.round(clamped * 127);
  }
  return out;
}

async function downloadWithCache(imgRecord) {
  const localPath = path.join(CACHE_DIR, `${imgRecord.id}.jpg`);

  try {
    const stat = await fs.stat(localPath);
    if (stat.size > 1024) {
      return localPath;
    }
  } catch {
    // not cached yet
  }

  const urlsToTry = [imgRecord.thumbUrl, imgRecord.url].filter(Boolean);
  for (const targetUrl of urlsToTry) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetch(targetUrl, {
          headers: { 'User-Agent': USER_AGENT },
        });
        if (res.status === 429 || res.status >= 500) {
          await sleep(1600 * (attempt + 1));
          continue;
        }
        if (!res.ok) break;
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length < 1024) break;
        await fs.writeFile(localPath, buf);
        return localPath;
      } catch {
        await sleep(900);
      }
    }
  }

  return null;
}

async function main() {
  const osmRaw = JSON.parse(await fs.readFile(OSM_FILE, 'utf8'));
  const wikiRaw = JSON.parse(await fs.readFile(WIKI_FILE, 'utf8'));

  const locations = osmRaw.locations || [];
  const wikiImages = wikiRaw.images || [];

  if (!locations.length || !wikiImages.length) {
    throw new Error('Missing collected OSM or Wikimedia data. Run collect-osm.mjs and collect-wikimedia.mjs first.');
  }

  await fs.mkdir(CACHE_DIR, { recursive: true });
  await fs.mkdir(path.dirname(OUTPUT_INDEX), { recursive: true });

  console.log(`[Index v2] Loading SigLIP-B/16 ONNX model (${MODEL_ID}, q8)...`);
  const t0 = Date.now();
  const processor = await AutoProcessor.from_pretrained(MODEL_ID);
  const tokenizer = await AutoTokenizer.from_pretrained(MODEL_ID);
  const visionModel = await SiglipVisionModel.from_pretrained(MODEL_ID, { dtype: 'q8' });
  const textModel = await SiglipTextModel.from_pretrained(MODEL_ID, { dtype: 'q8' });
  console.log(`[Index v2] Model loaded in ${((Date.now() - t0) / 1000).toFixed(2)}s`);

  // Precompute negative distractor text embeddings
  const negInputs = tokenizer(NEGATIVE_PROMPTS, { padding: 'max_length', truncation: true });
  const negOut = await textModel(negInputs);
  const dim = negOut.pooler_output.dims[1];
  const negVecs = NEGATIVE_PROMPTS.map((_, i) =>
    l2Normalize(negOut.pooler_output.data.slice(i * dim, (i + 1) * dim))
  );

  // Group Wikimedia candidates by locationId
  const candidatesByLoc = new Map();
  for (const img of wikiImages) {
    if (!candidatesByLoc.has(img.locationId)) candidatesByLoc.set(img.locationId, []);
    candidatesByLoc.get(img.locationId).push(img);
  }

  const indexedLocations = [];
  const indexedImages = [];
  let totalFilteredOut = 0;

  for (let locIdx = 0; locIdx < locations.length; locIdx++) {
    const loc = locations[locIdx];
    const candidates = candidatesByLoc.get(loc.id) || [];
    if (!candidates.length) continue;

    // Compute location positive SigLIP text embedding
    const prompt = loc.descriptionPrompt || `a photo of ${loc.name}, ${loc.province}, Thailand`;
    const posInputs = tokenizer(prompt, { padding: 'max_length', truncation: true });
    const posOut = await textModel(posInputs);
    const posTextVec = l2Normalize(posOut.pooler_output.data);

    // Download & embed candidates
    const scoredCandidates = [];
    for (const img of candidates) {
      const localPath = await downloadWithCache(img);
      if (!localPath) continue;

      try {
        const rawImage = await RawImage.read(localPath);
        const imgInputs = await processor(rawImage);
        const { pooler_output } = await visionModel(imgInputs);
        const imgVec = l2Normalize(pooler_output.data);

        const posScore = dot(imgVec, posTextVec);
        const maxNegScore = Math.max(...negVecs.map((nv) => dot(imgVec, nv)));
        const relevanceMargin = posScore - maxNegScore;

        scoredCandidates.push({
          img,
          vec: imgVec,
          posScore,
          maxNegScore,
          relevanceMargin,
        });
      } catch (err) {
        console.warn(`[Index v2] Failed embedding ${img.id}: ${err.message}`);
      }
      await sleep(60);
    }

    if (!scoredCandidates.length) continue;

    // Sort by SigLIP relevance margin (highest iconic landmark match, lowest distractor match)
    scoredCandidates.sort((a, b) => b.relevanceMargin - a.relevanceMargin);

    // Keep up to MAX_KEPT_PER_LOCATION diverse, relevant images
    const kept = [];
    for (const cand of scoredCandidates) {
      // Reject clear off-topic/sign/animal outliers (only if we already have at least 2 images)
      if (kept.length >= 2 && (cand.posScore < 0.015 || cand.relevanceMargin < -0.01)) {
        totalFilteredOut++;
        continue;
      }
      // Skip near-identical duplicate angles
      const isDuplicate = kept.some((k) => dot(cand.vec, k.vec) > DEDUP_COSINE_THRESHOLD);
      if (isDuplicate) {
        totalFilteredOut++;
        continue;
      }
      kept.push(cand);
      if (kept.length >= MAX_KEPT_PER_LOCATION) break;
    }

    if (!kept.length) continue;

    // Compute L2-normalized centroid embedding across all kept views of this location
    const centroidSum = new Float32Array(dim);
    for (const k of kept) {
      for (let d = 0; d < dim; d++) centroidSum[d] += k.vec[d];
    }
    const centroidVec = l2Normalize(centroidSum);

    indexedLocations.push({
      id: loc.id,
      name: loc.name,
      nameTh: loc.nameTh,
      province: loc.province,
      category: loc.category,
      lat: loc.lat,
      lng: loc.lng,
      osmId: loc.osmId,
      osmUrl: loc.osmUrl,
      wikidata: loc.wikidata,
      descriptionPrompt: prompt,
      textEmbedding: quantizeInt8(posTextVec),
      centroidEmbedding: quantizeInt8(centroidVec),
    });

    kept.forEach((k, i) => {
      indexedImages.push({
        id: `${loc.id}__${i + 1}`,
        locationId: loc.id,
        title: k.img.title,
        url: k.img.url,
        thumbUrl: k.img.thumbUrl,
        author: k.img.author,
        license: k.img.license,
        licenseUrl: k.img.licenseUrl,
        sourcePageUrl: k.img.sourcePageUrl,
        gps: k.img.gps || null,
        embedding: quantizeInt8(k.vec),
      });
    });

    console.log(
      `[Index v2] (${locIdx + 1}/${locations.length}) ${loc.id.padEnd(26)} kept ${kept.length}/${scoredCandidates.length} (best textSim=${kept[0].posScore.toFixed(3)})`
    );
  }

  const dataset = {
    meta: {
      version: '2.0.0',
      modelId: MODEL_ID,
      dtype: 'q8',
      embeddingDim: dim,
      quantization: 'int8',
      generatedAt: new Date().toISOString(),
      sources: ['OpenStreetMap (Overpass API / Nominatim)', 'Wikimedia Commons (Verified Open Licenses)'],
      attribution:
        'Map/Location data © OpenStreetMap contributors; Reference photos via Wikimedia Commons under their respective open licenses.',
      locationCount: indexedLocations.length,
      imageCount: indexedImages.length,
      filteredOutliers: totalFilteredOut,
    },
    locations: indexedLocations,
    images: indexedImages,
  };

  const serialized = JSON.stringify(dataset);
  await fs.writeFile(OUTPUT_INDEX, serialized, 'utf8');

  const sizeKB = (Buffer.byteLength(serialized, 'utf8') / 1024).toFixed(1);
  console.log(
    `\n[Index v2] Done! Wrote ${OUTPUT_INDEX} (${sizeKB} KB) — ${indexedLocations.length} locations, ${indexedImages.length} high-quality images (filtered ${totalFilteredOut} outliers/duplicates).`
  );
}

main().catch((err) => {
  console.error('[Index v2] Builder failed:', err);
  process.exit(1);
});
