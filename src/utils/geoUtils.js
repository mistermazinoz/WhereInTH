// Thailand approximate geographic bounding box (with small coastal margin)
export const THAILAND_BOUNDS = {
  minLat: 5.55,
  maxLat: 20.55,
  minLng: 97.25,
  maxLng: 105.75,
};

export const THAILAND_CENTER = [13.7563, 100.5018];

/**
 * Check if coordinates fall inside Thailand's approximate bounding box.
 */
export function isWithinThailand(lat, lng) {
  if (typeof lat !== 'number' || typeof lng !== 'number' || Number.isNaN(lat) || Number.isNaN(lng)) {
    return false;
  }
  return (
    lat >= THAILAND_BOUNDS.minLat &&
    lat <= THAILAND_BOUNDS.maxLat &&
    lng >= THAILAND_BOUNDS.minLng &&
    lng <= THAILAND_BOUNDS.maxLng
  );
}

/**
 * Calculate Haversine distance in kilometers between two WGS84 coordinates.
 */
export function haversineDistanceKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Format coordinates nicely for UI display.
 */
export function formatCoords(lat, lng, decimals = 5) {
  if (typeof lat !== 'number' || typeof lng !== 'number' || Number.isNaN(lat) || Number.isNaN(lng)) {
    return 'ไม่มีพิกัด';
  }
  const latDir = lat >= 0 ? 'N' : 'S';
  const lngDir = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(decimals)}° ${latDir}, ${Math.abs(lng).toFixed(decimals)}° ${lngDir}`;
}

/**
 * Build an external Google Maps link for navigation.
 */
export function getGoogleMapsUrl(lat, lng, label = '') {
  if (typeof lat !== 'number' || typeof lng !== 'number') return 'https://www.google.com/maps';
  const query = encodeURIComponent(label ? `${lat},${lng} (${label})` : `${lat},${lng}`);
  return `https://www.google.com/maps/search/?api=1&query=${query}`;
}

export const CATEGORY_LABELS_TH = {
  mountain: 'ภูเขาและธรรมชาติ',
  beach: 'ทะเลและชายหาด',
  temple: 'วัดและโบราณสถาน',
  waterfall: 'น้ำตก',
  street: 'ถนนและชุมชน',
  landmark: 'อาคารและแลนด์มาร์ก',
  general: 'สถานที่ทั่วไป',
};

export function getCategoryLabel(category) {
  return CATEGORY_LABELS_TH[category] || category || 'สถานที่ทั่วไป';
}
