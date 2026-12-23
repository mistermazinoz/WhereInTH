import {
  MapPin,
  ExternalLink,
  Navigation,
  Info,
  Camera,
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
} from 'lucide-react';
import { formatCoords, getGoogleMapsUrl, getCategoryLabel } from '../utils/geoUtils';
import {
  sanitizeHttpUrl,
  sanitizeImageSrc,
  TRUSTED_EXTERNAL_LINK_HOSTS,
  TRUSTED_REFERENCE_IMAGE_HOSTS,
} from '../utils/security';

const RELIABILITY_STYLES = {
  verified_gps: {
    label: 'ยืนยันพิกัดจาก EXIF GPS',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Icon: CheckCircle2,
  },
  high: {
    label: 'โอกาสตรงกันสูง (High Visual Match)',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Icon: CheckCircle2,
  },
  moderate: {
    label: 'เป็นไปได้ / สถานที่ใกล้เคียง (Possible Match)',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    Icon: HelpCircle,
  },
  low: {
    label: 'ความน่าเชื่อถือต่ำ (Low Confidence)',
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
    Icon: AlertTriangle,
  },
};

export default function ResultCard({
  result,
  rank,
  isSelected,
  onSelect,
}) {
  const rel = RELIABILITY_STYLES[result.reliabilityLevel] || RELIABILITY_STYLES.low;
  const RelIcon = rel.Icon;
  const hasCoords = typeof result.lat === 'number' && typeof result.lng === 'number';
  const safeRefImgSrc = sanitizeImageSrc(
    result.referenceImage?.thumbUrl || result.referenceImage?.url,
    { allowedHosts: TRUSTED_REFERENCE_IMAGE_HOSTS }
  );
  const safeGoogleMapsUrl = hasCoords
    ? sanitizeHttpUrl(getGoogleMapsUrl(result.lat, result.lng, result.nameTh || result.name), {
        allowedHosts: TRUSTED_EXTERNAL_LINK_HOSTS,
      })
    : null;
  const safeOsmUrl = sanitizeHttpUrl(result.osmUrl, {
    allowedHosts: TRUSTED_EXTERNAL_LINK_HOSTS,
  });
  const safeSourcePageUrl = sanitizeHttpUrl(result.referenceImage?.sourcePageUrl, {
    allowedHosts: TRUSTED_EXTERNAL_LINK_HOSTS,
  });
  const safeLicenseUrl = sanitizeHttpUrl(result.referenceImage?.licenseUrl, {
    allowedHosts: TRUSTED_EXTERNAL_LINK_HOSTS,
  });

  return (
    <article
      onClick={onSelect}
      className={`cursor-pointer overflow-hidden rounded-2xl border bg-white transition-all ${
        isSelected
          ? 'border-sky-500 ring-2 ring-sky-500/20 shadow-md'
          : 'border-slate-200 hover:border-slate-300 shadow-sm'
      }`}
    >
      <div className="grid gap-0 sm:grid-cols-12">
        {/* Reference Image Column */}
        <div className="relative bg-slate-100 sm:col-span-4">
          {safeRefImgSrc ? (
            <img
              src={safeRefImgSrc}
              alt={`ภาพอ้างอิง ${result.nameTh || result.name}`}
              loading="lazy"
              referrerPolicy="no-referrer"
              className="h-52 w-full object-cover sm:h-full"
            />
          ) : (
            <div className="flex h-52 flex-col items-center justify-center gap-2 bg-slate-100 p-4 text-center text-xs text-slate-400 sm:h-full">
              <Camera className="h-6 w-6" />
              <span>ไม่มีภาพอ้างอิง</span>
            </div>
          )}

          {/* Rank Badge */}
          <div className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-navy-900/90 px-3 py-1 text-xs font-bold text-white shadow backdrop-blur-sm">
            อันดับ #{rank}
          </div>
        </div>

        {/* Details Column */}
        <div className="flex flex-col justify-between p-5 sm:col-span-8">
          <div className="space-y-3">
            {/* Header & Reliability Badge */}
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold text-navy-900">
                  {result.nameTh || result.name}
                </h3>
                {result.name && result.nameTh && result.name !== result.nameTh && (
                  <p className="text-xs font-medium text-slate-500">{result.name}</p>
                )}
              </div>

              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${rel.badge}`}
              >
                <RelIcon className="h-3.5 w-3.5" />
                {rel.label}
              </span>
            </div>

            {/* Location Meta */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1 font-medium text-navy-800">
                <MapPin className="h-3.5 w-3.5 text-sky-600" />
                จังหวัด{result.province || 'ไม่ระบุ'}
              </span>
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-700">
                {getCategoryLabel(result.category)}
              </span>
              <span className="font-mono text-slate-500">
                {hasCoords ? formatCoords(result.lat, result.lng) : 'ไม่มีพิกัด'}
              </span>
              {typeof result.distanceKm === 'number' && (
                <span className="text-emerald-700 font-medium">
                  ห่างจากพิกัด EXIF ~{result.distanceKm.toFixed(2)} กม.
                </span>
              )}
            </div>

            {/* Distinct Similarity Metrics (never misrepresented as accuracy %) */}
            <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-100 bg-slate-50/80 p-3 sm:grid-cols-3">
              <div>
                <div className="text-[11px] font-medium text-slate-500">
                  Visual Cosine Similarity
                </div>
                <div className="mt-0.5 font-mono text-sm font-bold text-navy-900">
                  {typeof result.visualSimilarity === 'number'
                    ? result.visualSimilarity.toFixed(4)
                    : '—'}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-medium text-slate-500">
                  Description Alignment
                </div>
                <div className="mt-0.5 font-mono text-sm font-bold text-navy-900">
                  {typeof result.textSimilarity === 'number'
                    ? result.textSimilarity.toFixed(4)
                    : '—'}
                </div>
              </div>

              <div className="col-span-2 sm:col-span-1">
                <div className="text-[11px] font-medium text-slate-500">
                  Combined Rank Score
                </div>
                <div className="mt-0.5 font-mono text-sm font-bold text-sky-700">
                  {typeof result.combinedScore === 'number'
                    ? result.combinedScore.toFixed(4)
                    : '—'}
                </div>
              </div>
            </div>

            {/* Reasoning */}
            {result.reasons && result.reasons.length > 0 && (
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-navy-800">
                  <Info className="h-3.5 w-3.5 text-sky-600" />
                  เหตุผลที่ระบบเลือกสถานที่นี้
                </div>
                <ul className="space-y-1 text-xs leading-relaxed text-slate-600">
                  {result.reasons.map((reason, idx) => (
                    <li key={idx} className="flex items-start gap-1.5">
                      <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-sky-500" />
                      <span>{reason}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Actions & Wikimedia Attribution */}
          <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-3">
            <div className="flex flex-wrap items-center gap-2">
              {safeGoogleMapsUrl && (
                <a
                  href={safeGoogleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-sky-600"
                >
                  <Navigation className="h-3.5 w-3.5" />
                  เปิดใน Google Maps
                </a>
              )}
              {safeOsmUrl && (
                <a
                  href={safeOsmUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                >
                  OpenStreetMap
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>

            {result.referenceImage && (
              <div className="text-[11px] leading-snug text-slate-500">
                ภาพอ้างอิง:{' '}
                {safeSourcePageUrl ? (
                  <a
                    href={safeSourcePageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="underline hover:text-sky-600"
                  >
                    {result.referenceImage.title || 'Wikimedia Commons'}
                  </a>
                ) : (
                  <span>{result.referenceImage.title || 'Wikimedia Commons'}</span>
                )}{' '}
                โดย <span className="font-medium text-slate-700">{result.referenceImage.author || 'Unknown'}</span> •{' '}
                {safeLicenseUrl ? (
                  <a
                    href={safeLicenseUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="underline hover:text-sky-600"
                  >
                    {result.referenceImage.license}
                  </a>
                ) : (
                  <span>{result.referenceImage.license}</span>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
