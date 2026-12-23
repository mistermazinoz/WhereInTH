import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  MapPin,
  AlertTriangle,
  CheckCircle2,
  Upload,
  Cpu,
  Clock,
  Info,
  Compass,
  Navigation,
  Database,
} from 'lucide-react';
import MapView from '../components/MapView';
import ResultCard from '../components/ResultCard';
import { useApp } from '../context/AppContext';
import { formatCoords, getGoogleMapsUrl } from '../utils/geoUtils';
import {
  sanitizeHttpUrl,
  sanitizeImageSrc,
  TRUSTED_EXTERNAL_LINK_HOSTS,
} from '../utils/security';

export default function ResultsPage() {
  const { lastResult, clearSelectedFile } = useApp();
  const [selectedRank, setSelectedRank] = useState(1);

  if (!lastResult) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-6">
        <div className="rounded-3xl border border-slate-200 bg-white p-10 shadow-sm">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-50 text-sky-600">
            <Compass className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-bold text-navy-900">ยังไม่มีผลการวิเคราะห์</h1>
          <p className="mt-2 text-sm text-slate-600">
            อัปโหลดรูปภาพสถานที่ในประเทศไทยเพื่อให้ระบบค้นหาและแสดงผลลัพธ์บนแผนที่
          </p>
          <Link
            to="/"
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-navy-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-sky-600"
          >
            <Upload className="h-4 w-4" />
            อัปโหลดรูปภาพใหม่
          </Link>
        </div>
      </div>
    );
  }

  const {
    fileName,
    imageUrl,
    thumbnailUrl,
    method,
    status,
    statusMessage,
    exif,
    quality,
    results = [],
    processingTimeMs,
    backend,
    modelId,
    datasetStats,
    analyzedAt,
  } = lastResult;

  const displayImage = sanitizeImageSrc(imageUrl || thumbnailUrl, {
    allowBlob: true,
    allowRasterDataUrl: true,
  });
  const safeExifMapsUrl = exif?.hasGps
    ? sanitizeHttpUrl(getGoogleMapsUrl(exif.gps.lat, exif.gps.lng, 'EXIF GPS Location'), {
        allowedHosts: TRUSTED_EXTERNAL_LINK_HOSTS,
      })
    : null;
  const isUnreliable = status === 'low_confidence' || status === 'no_dataset' || status === 'outside_thailand';

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 animate-fade-in-up">
      {/* Header Bar */}
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-sky-600 uppercase">
            <MapPin className="h-3.5 w-3.5" />
            Analysis Results
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-navy-900 sm:text-3xl">
            ผลการวิเคราะห์สถานที่ในประเทศไทย
          </h1>
        </div>

        <Link
          to="/"
          onClick={clearSelectedFile}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-navy-900 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-sky-600"
        >
          <Upload className="h-4 w-4" />
          วิเคราะห์ภาพอื่น
        </Link>
      </div>

      {/* Status Alert Banner */}
      {status === 'no_dataset' && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-900">
          <Database className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <h2 className="text-sm font-bold">ยังไม่มีฐานข้อมูลภาพอ้างอิง</h2>
            <p className="mt-1 text-xs leading-relaxed text-amber-800">
              {statusMessage ||
                'ไม่พบฐานข้อมูลอ้างอิง (public/data/thailand-index.json) จึงไม่สามารถเปรียบเทียบภาพและระบุสถานที่ได้ ระบบจะไม่สร้างผลลัพธ์ปลอมขึ้นมาแทน'}
            </p>
          </div>
        </div>
      )}

      {status === 'low_confidence' && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-rose-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
          <div>
            <h2 className="text-sm font-bold">ไม่สามารถระบุสถานที่ได้อย่างน่าเชื่อถือ</h2>
            <p className="mt-1 text-xs leading-relaxed text-rose-800">
              {statusMessage ||
                'คะแนนความคล้ายคลึงของภาพนี้ต่ำกว่าเกณฑ์มาตรฐาน สถานที่ในภาพอาจยังไม่มีอยู่ในฐานข้อมูลอ้างอิง ภาพไม่ชัดเจน หรือไม่ใช่สถานที่สำคัญในประเทศไทย ด้านล่างคือภาพที่มีความคล้ายคลึงทางสายตาใกล้เคียงที่สุดเพื่อการอ้างอิงเท่านั้น (ไม่ถือว่ายืนยันสถานที่)'}
            </p>
          </div>
        </div>
      )}

      {status === 'outside_thailand' && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <h2 className="text-sm font-bold">พิกัด EXIF GPS อยู่นอกขอบเขตประเทศไทย</h2>
            <p className="mt-1 text-xs leading-relaxed text-amber-800">
              {statusMessage}
            </p>
          </div>
        </div>
      )}

      {status === 'matched' && method === 'exif_gps' && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-900">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
          <div className="flex-1">
            <h2 className="text-sm font-bold">พบพิกัด EXIF GPS ในไฟล์ภาพต้นฉบับ</h2>
            <p className="mt-1 text-xs leading-relaxed text-emerald-800">
              ระบบอ่านพิกัด GPS จากข้อมูล EXIF ของภาพโดยตรง ({formatCoords(exif.gps.lat, exif.gps.lng)})
              และจับคู่กับสถานที่ใกล้เคียงที่สุดในฐานข้อมูลประเทศไทย
            </p>
          </div>
          {safeExifMapsUrl && (
            <a
              href={safeExifMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              <Navigation className="h-3.5 w-3.5" />
              นำทางไปยังพิกัด EXIF
            </a>
          )}
        </div>
      )}

      {/* Quality Warning if image is blurry or very low-res */}
      {(quality?.isBlurry || quality?.isLowRes) && (
        <div className="mb-6 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-800">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>
            ข้อสังเกตคุณภาพภาพ:{' '}
            {quality.isLowRes && `ความละเอียดภาพค่อนข้างต่ำ (${quality.width}×${quality.height} px) `}
            {quality.isBlurry && 'ภาพอาจเบลอหรือมีรายละเอียดน้อย '}
            ซึ่งอาจลดความแม่นยำของการเปรียบเทียบ Visual Embedding
          </span>
        </div>
      )}

      {/* Main Grid: Original Image + Map on Top, Top-3 Ranked Results Below */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Original Photo Summary Card */}
        <div className="lg:col-span-4">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-4 py-3 text-xs font-bold tracking-wider text-navy-900 uppercase">
              ภาพต้นฉบับที่วิเคราะห์
            </div>
            <div className="flex max-h-[300px] items-center justify-center bg-navy-950 p-3">
              {displayImage ? (
                <img
                  src={displayImage}
                  alt={fileName || 'ภาพต้นฉบับ'}
                  className="max-h-[275px] w-auto rounded-lg object-contain"
                />
              ) : (
                <div className="py-16 text-xs text-slate-400">ไม่มีภาพตัวอย่าง</div>
              )}
            </div>
            <div className="space-y-2.5 p-4 text-xs text-slate-600">
              <div className="font-semibold text-navy-900 truncate">{fileName}</div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <div className="rounded-lg bg-slate-50 p-2.5">
                  <div className="text-[11px] text-slate-500">วิธีระบุตำแหน่ง</div>
                  <div className="mt-0.5 font-semibold text-navy-900">
                    {method === 'exif_gps' ? 'EXIF GPS + Geo' : 'CLIP Vector Search'}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-50 p-2.5">
                  <div className="flex items-center gap-1 text-[11px] text-slate-500">
                    <Clock className="h-3 w-3" /> เวลาประมวลผล
                  </div>
                  <div className="mt-0.5 font-mono font-semibold text-navy-900">
                    {typeof processingTimeMs === 'number'
                      ? `${(processingTimeMs / 1000).toFixed(2)} วินาที`
                      : '—'}
                  </div>
                </div>
              </div>

              <div className="space-y-1 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1">
                    <Cpu className="h-3 w-3" /> Engine / Model
                  </span>
                  <span className="font-mono text-slate-700">
                    {backend ? `${backend.toUpperCase()} • ` : ''}
                    {modelId ? modelId.split('/').pop() : 'EXIF'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>EXIF GPS</span>
                  <span className="font-mono text-slate-700">
                    {exif?.hasGps ? formatCoords(exif.gps.lat, exif.gps.lng, 4) : 'ไม่พบในไฟล์'}
                  </span>
                </div>
                {datasetStats && (
                  <div className="flex items-center justify-between">
                    <span>ขอบเขตฐานข้อมูล</span>
                    <span className="text-slate-700">
                      {datasetStats.locationCount} สถานที่ / {datasetStats.imageCount} ภาพ
                    </span>
                  </div>
                )}
                {analyzedAt && (
                  <div className="flex items-center justify-between">
                    <span>เวลาที่วิเคราะห์</span>
                    <span>{new Date(analyzedAt).toLocaleString('th-TH')}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Interactive Leaflet Map */}
        <div className="lg:col-span-8">
          <MapView
            results={results}
            gpsCoords={exif?.hasGps ? exif.gps : null}
            selectedRank={selectedRank}
            onSelectRank={setSelectedRank}
            heightClass="h-[360px] lg:h-[440px]"
          />
        </div>
      </div>

      {/* Top-3 Ranked Results */}
      <section className="mt-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold text-navy-900">
              {isUnreliable
                ? 'สถานที่ที่มีความคล้ายคลึงใกล้เคียงที่สุด (ยังไม่ผ่านเกณฑ์ยืนยัน)'
                : `สถานที่ที่เป็นไปได้ ${results.length} อันดับแรก`}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              หมายเหตุ: ค่า Cosine Similarity คือความคล้ายคลึงของเวกเตอร์ภาพ (0.00–1.00)
              ไม่ใช่เปอร์เซ็นต์ความน่าจะเป็นที่สถานที่นั้นถูกต้อง
            </p>
          </div>
        </div>

        {results.length > 0 ? (
          <div className="space-y-4">
            {results.map((item, idx) => (
              <ResultCard
                key={item.locationId || idx}
                result={item}
                rank={idx + 1}
                isSelected={selectedRank === idx + 1}
                onSelect={() => setSelectedRank(idx + 1)}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            ไม่พบสถานที่อ้างอิงที่สามารถแสดงได้สำหรับภาพนี้
          </div>
        )}
      </section>
    </div>
  );
}
