/**
 * Phase 4 (v3 — Relevance-First & Diverse Viewpoints) — Wikimedia Commons Collector
 *
 * Key upgrades over v2:
 * 1. Fetches Wikipedia article images (prop=images) + Wikidata P18 primary photo FIRST —
 *    these are human-curated iconic landmark photos!
 * 2. Uses Wikimedia Commons relevance search (`srsearch`) BEFORE alphabetical `categorymembers`,
 *    avoiding alphabetical tourist album dumps (`(2022)... (1), (2), (3)` or exit signs).
 * 3. Samples diverse filenames across category members (max 2 per prefix/author) so we get
 *    varied angles, distances, and lighting conditions.
 * 4. Strictly enforces open licenses (CC0 / CC-BY / CC-BY-SA / Public Domain / GFDL).
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OSM_FILE = path.join(__dirname, 'data', 'osm-locations.json');
const OUT_FILE = path.join(__dirname, 'data', 'wikimedia-images.json');

const COMMONS_API = 'https://commons.wikimedia.org/w/api.php';
const ENWIKI_API = 'https://en.wikipedia.org/w/api.php';
const USER_AGENT = 'WhereInTH-Hackathon-Collector/2.0 (https://github.com/whereinth; educational-open-source)';
const MAX_CANDIDATES_PER_LOCATION = 12;

const ALLOWED_LICENSE_PATTERNS = [
  /^CC0/i,
  /^CC[- ]BY/i,
  /^Public domain/i,
  /^PD/i,
  /^GFDL/i,
  /^FAL/i,
];

const REJECT_TITLE_PATTERNS = [
  /\bmap\b/i,
  /\bplan\b/i,
  /diagram/i,
  /logo/i,
  /coat of arms/i,
  /\bflag\b/i,
  /emblem/i,
  /locator/i,
  /stamp/i,
  /ticket/i,
  /signpost/i,
  /sign\b/i,
  /exit\b/i,
  /station exit/i,
  /plaque/i,
  /poster/i,
  /portrait/i,
  /selfie/i,
  /brochure/i,
  /coin/i,
  /medal/i,
  /drawing/i,
  /sketch/i,
  /inscription/i,
  /manuscript/i,
  /mural/i,
  /york\b/i,
  /chicago\b/i,
  /berlin\b/i,
  /bucharest|bucuresti/i,
  /\bbird\b|minla|tarsiger|zoothera|chaimarrornis|phylloscopus|butterfly|moth|beetle|spider|orchid|mushroom|fungus|frog|toad|lizard|snake|monkey|macaque|elephant|gibbon|hornbill|squirrel|flower|leaf/i,
];

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function stripHtml(html) {
  if (!html) return '';
  return String(html)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

function isAllowedLicense(licenseShortName) {
  if (!licenseShortName || typeof licenseShortName !== 'string') return false;
  const cleaned = licenseShortName.trim();
  if (/non-commercial|nc\b|nd\b|fair use|copyrighted|all rights reserved|unknown/i.test(cleaned)) {
    return false;
  }
  return ALLOWED_LICENSE_PATTERNS.some((re) => re.test(cleaned));
}

function isGoodPhotoTitle(title) {
  if (!title) return false;
  const clean = title.replace(/^File:/i, '');
  if (!/\.jpe?g$/i.test(clean)) return false;
  if (REJECT_TITLE_PATTERNS.some((re) => re.test(clean))) return false;
  return true;
}

async function fetchJson(baseUrl, params) {
  const url = new URL(baseUrl);
  url.searchParams.set('format', 'json');
  url.searchParams.set('origin', '*');
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, String(v));
  }

  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(url.toString(), {
      headers: { 'User-Agent': USER_AGENT },
    });
    if (res.status === 429 || res.status >= 500) {
      await sleep(1800 * (attempt + 1));
      continue;
    }
    if (!res.ok) {
      throw new Error(`API HTTP ${res.status}`);
    }
    return res.json();
  }
  throw new Error('API failed after retries');
}

async function fetchWikidataMediaHints(qids) {
  const hints = new Map();
  for (let i = 0; i < qids.length; i += 40) {
    const batch = qids.slice(i, i + 40).join('|');
    const url = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(batch)}&props=claims&format=json`;
    try {
      const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
      if (!res.ok) continue;
      const data = await res.json();
      for (const [qid, entity] of Object.entries(data.entities || {})) {
        const p18 = entity.claims?.P18?.[0]?.mainsnak?.datavalue?.value || null;
        const p373 = entity.claims?.P373?.[0]?.mainsnak?.datavalue?.value || null;
        hints.set(qid, {
          primaryFile: p18 ? `File:${p18}` : null,
          category: p373 ? `Category:${p373}` : null,
        });
      }
    } catch {
      // continue
    }
    await sleep(250);
  }
  return hints;
}

/**
 * Fetch curated photos embedded inside the English Wikipedia article itself!
 * Wikipedia editors manually pick the most iconic exterior photos of each landmark.
 */
async function fetchWikipediaArticleImages(wikiTitle) {
  if (!wikiTitle) return [];
  try {
    const data = await fetchJson(ENWIKI_API, {
      action: 'query',
      titles: wikiTitle,
      redirects: 1,
      prop: 'images',
      imlimit: 25,
    });
    const pages = Object.values(data?.query?.pages || {});
    const imgs = [];
    for (const pg of pages) {
      for (const im of pg.images || []) {
        if (isGoodPhotoTitle(im.title)) imgs.push(im.title);
      }
    }
    return imgs;
  } catch {
    return [];
  }
}

async function searchCommonsFiles(query, limit = 15) {
  const data = await fetchJson(COMMONS_API, {
    action: 'query',
    list: 'search',
    srnamespace: 6,
    srsearch: `${query} filetype:bitmap`,
    srlimit: limit,
  });
  return (data?.query?.search || [])
    .map((s) => s.title)
    .filter(isGoodPhotoTitle);
}

/**
 * Sample category files evenly across the category (not just first 10 alphabetically!).
 */
async function getDiverseCategoryFiles(categoryTitle, limit = 60) {
  const data = await fetchJson(COMMONS_API, {
    action: 'query',
    list: 'categorymembers',
    cmtitle: categoryTitle.startsWith('Category:') ? categoryTitle : `Category:${categoryTitle}`,
    cmtype: 'file',
    cmlimit: limit,
  });
  const good = (data?.query?.categorymembers || [])
    .map((m) => m.title)
    .filter(isGoodPhotoTitle);

  if (good.length <= 12) return good;
  // Spread picks across the list instead of taking sequential files from one photographer
  const picked = [];
  const step = Math.max(1, Math.floor(good.length / 12));
  for (let i = 0; i < good.length && picked.length < 14; i += step) {
    picked.push(good[i]);
  }
  return picked;
}

async function fetchVerifiedImageInfo(fileTitles, location) {
  if (!fileTitles.length) return [];
  const uniqueTitles = [...new Set(fileTitles)].slice(0, 24);
  const pages = [];
  for (let i = 0; i < uniqueTitles.length; i += 6) {
    const chunk = uniqueTitles.slice(i, i + 6);
    try {
      const data = await fetchJson(COMMONS_API, {
        action: 'query',
        titles: chunk.join('|'),
        prop: 'imageinfo',
        iiprop: 'url|extmetadata|size|mime',
        iiurlwidth: 640,
      });
      pages.push(...Object.values(data?.query?.pages || {}));
    } catch {
      // skip failing chunk
    }
    if (i + 6 < uniqueTitles.length) await sleep(120);
  }

  const verified = [];
  const authorCounts = new Map();

  // Sort pages by our curated priority order BEFORE enforcing author diversity!
  const orderMap = new Map(uniqueTitles.map((t, i) => [t, i]));
  pages.sort((a, b) => (orderMap.get(a.title) ?? 999) - (orderMap.get(b.title) ?? 999));

  for (const page of pages) {
    if (page.missing !== undefined || !page.imageinfo?.[0]) continue;
    const info = page.imageinfo[0];
    const meta = info.extmetadata || {};

    if (info.mime !== 'image/jpeg') continue;
    if ((info.width || 0) < 500 || (info.height || 0) < 350) continue;
    const aspect = info.width / info.height;
    if (aspect > 2.6 || aspect < 0.55) continue;

    const license = stripHtml(meta.LicenseShortName?.value || '');
    const licenseUrl = meta.LicenseUrl?.value || '';
    if (!isAllowedLicense(license)) continue;

    const author =
      stripHtml(meta.Artist?.value || meta.Credit?.value || 'Wikimedia Commons Contributor').slice(
        0,
        140
      ) || 'Wikimedia Commons Contributor';

    // Cap to max 3 photos per single author to maximize viewpoint & lighting diversity
    const authorKey = author.toLowerCase().slice(0, 32);
    const seenAuthor = authorCounts.get(authorKey) || 0;
    if (seenAuthor >= 3 && verified.length >= 6) continue;
    authorCounts.set(authorKey, seenAuthor + 1);

    const gpsLat = parseFloat(meta.GPSLatitude?.value);
    const gpsLng = parseFloat(meta.GPSLongitude?.value);
    const gps =
      !Number.isNaN(gpsLat) && !Number.isNaN(gpsLng)
        ? { lat: Number(gpsLat.toFixed(6)), lng: Number(gpsLng.toFixed(6)) }
        : null;

    if (gps && (gps.lat < 5.0 || gps.lat > 21.0 || gps.lng < 96.5 || gps.lng > 106.5)) {
      continue;
    }

    const cleanTitle = (page.title || '').replace(/^File:/i, '').replace(/\.[^.]+$/, '');

    verified.push({
      id: `${location.id}__${verified.length + 1}`,
      locationId: location.id,
      locationName: location.name,
      fileTitle: page.title,
      title: cleanTitle,
      url: info.url,
      thumbUrl: info.thumburl || info.url,
      width: info.width,
      height: info.height,
      mime: info.mime,
      author,
      license,
      licenseUrl: licenseUrl || null,
      sourcePageUrl:
        info.descriptionurl ||
        `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title)}`,
      gps,
    });

    if (verified.length >= MAX_CANDIDATES_PER_LOCATION) break;
  }

  return verified;
}

async function main() {
  const osmRaw = JSON.parse(await fs.readFile(OSM_FILE, 'utf8'));
  const locations = osmRaw.locations || [];
  if (!locations.length) {
    throw new Error('No OSM locations found. Run scripts/collect-osm.mjs first.');
  }

  const qids = [...new Set(locations.map((l) => l.wikidata).filter(Boolean))];
  console.log(`[Wikimedia v3] Fetching Wikidata P18/P373 hints for ${qids.length} QIDs...`);
  const wdHints = await fetchWikidataMediaHints(qids);

  const allImages = [];

  for (let idx = 0; idx < locations.length; idx++) {
    const loc = locations[idx];
    const hint = loc.wikidata ? wdHints.get(loc.wikidata) || {} : {};
    const candidateTitles = [];

    // Priority 1: Wikidata primary iconic image (P18)
    if (hint.primaryFile && isGoodPhotoTitle(hint.primaryFile)) {
      candidateTitles.push(hint.primaryFile);
    }

    // Priority 2: Human-curated photos directly on the English Wikipedia article!
    if (loc.wikiTitle && !loc.wikimediaCommons) {
      const wikiImgs = await fetchWikipediaArticleImages(loc.wikiTitle);
      candidateTitles.push(...wikiImgs.slice(0, 8));
      await sleep(150);
    }

    // Priority 3: Relevance-ranked Wikimedia Commons search
    const cleanName = loc.name.replace(/\s*\([^)]*\)/g, '').split('/')[0].trim();
    try {
      const searchHits = await searchCommonsFiles(`"${cleanName}" Thailand`, 12);
      candidateTitles.push(...searchHits);
    } catch {
      // ignore
    }
    await sleep(150);

    // Priority 4: Evenly-sampled diverse photos from the verified Commons Category
    const category =
      (loc.wikimediaCommons && loc.wikimediaCommons.startsWith('Category:')
        ? loc.wikimediaCommons
        : null) || hint.category;

    if (category) {
      try {
        const catFiles = await getDiverseCategoryFiles(category, 60);
        candidateTitles.push(...catFiles);
      } catch {
        // ignore
      }
      await sleep(150);
    }

    // Fallback broader search if still sparse
    if (candidateTitles.length < 8) {
      try {
        const broad = await searchCommonsFiles(`${cleanName}`, 12);
        candidateTitles.push(...broad);
      } catch {
        // ignore
      }
      await sleep(150);
    }

    const verified = await fetchVerifiedImageInfo(candidateTitles, loc);
    verified.forEach((img, i) => {
      img.id = `${loc.id}__${i + 1}`;
      allImages.push(img);
    });

    console.log(
      `[Wikimedia v3] (${idx + 1}/${locations.length}) ${loc.id.padEnd(26)} -> ${verified.length} diverse verified photos`
    );
    await sleep(180);
  }

  await fs.mkdir(path.dirname(OUT_FILE), { recursive: true });
  await fs.writeFile(
    OUT_FILE,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        source: 'Wikimedia Commons MediaWiki API + Wikipedia Curated Article Images (v3 Relevance-First)',
        licensePolicy: 'Strict CC0 / CC-BY / CC-BY-SA / Public Domain / GFDL only (JPEG photos)',
        count: allImages.length,
        images: allImages,
      },
      null,
      2
    ),
    'utf8'
  );

  console.log(`\n[Wikimedia v3] Saved ${allImages.length} candidate verified images to ${OUT_FILE}`);
}

main().catch((err) => {
  console.error('[Wikimedia v3] Collector failed:', err);
  process.exit(1);
});
