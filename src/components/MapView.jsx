import { useEffect, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import { ExternalLink, Navigation } from 'lucide-react';
import { THAILAND_CENTER, formatCoords, getGoogleMapsUrl } from '../utils/geoUtils';
import { escapeHtml, sanitizeHttpUrl, TRUSTED_EXTERNAL_LINK_HOSTS } from '../utils/security';

function createNumberedMarkerIcon(label, isSelected = false, isGps = false) {
  const safeLabel = escapeHtml(label);
  const bg = isGps ? '#059669' : isSelected ? '#0284C7' : '#0A192F';
  const ring = isSelected ? 'box-shadow:0 0 0 4px rgba(14,165,233,0.35),0 6px 14px rgba(10,25,47,0.3);' : 'box-shadow:0 4px 12px rgba(10,25,47,0.28);';
  return L.divIcon({
    className: 'whereinth-custom-marker',
    html: `<div style="
      width:34px;height:34px;border-radius:9999px;
      background:${bg};color:#ffffff;border:2.5px solid #ffffff;
      display:flex;align-items:center;justify-content:center;
      font-weight:700;font-size:13px;font-family:Inter,sans-serif;
      ${ring}
    ">${safeLabel}</div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    popupAnchor: [0, -18],
  });
}

function MapViewportController({ points, focusCoords }) {
  const map = useMap();

  useEffect(() => {
    if (focusCoords && typeof focusCoords[0] === 'number' && typeof focusCoords[1] === 'number') {
      map.flyTo(focusCoords, 13, { duration: 0.8 });
      return;
    }

    if (points.length === 1) {
      map.setView([points[0].lat, points[0].lng], 13);
    } else if (points.length > 1) {
      const bounds = L.latLngBounds(points.map((p) => [p.lat, p.lng]));
      map.fitBounds(bounds, { padding: [44, 44], maxZoom: 12 });
    } else {
      map.setView(THAILAND_CENTER, 6);
    }
  }, [map, points, focusCoords]);

  return null;
}

export default function MapView({
  results = [],
  gpsCoords = null,
  selectedRank = 1,
  onSelectRank,
  heightClass = 'h-[400px] sm:h-[460px]',
}) {
  const validPoints = useMemo(() => {
    const pts = [];
    if (gpsCoords && typeof gpsCoords.lat === 'number' && typeof gpsCoords.lng === 'number') {
      pts.push({
        id: 'exif-gps',
        lat: gpsCoords.lat,
        lng: gpsCoords.lng,
        label: 'GPS',
        name: 'พิกัด GPS จากไฟล์ภาพ (EXIF)',
        province: null,
        isGps: true,
      });
    }
    results.forEach((item, index) => {
      if (typeof item.lat === 'number' && typeof item.lng === 'number') {
        pts.push({
          id: item.locationId || `rank-${index + 1}`,
          rank: index + 1,
          lat: item.lat,
          lng: item.lng,
          label: `#${index + 1}`,
          name: item.nameTh || item.name,
          nameEn: item.name,
          province: item.province,
          osmUrl: item.osmUrl,
          isGps: false,
        });
      }
    });
    return pts;
  }, [results, gpsCoords]);

  const focusedPoint = useMemo(() => {
    if (!selectedRank) return null;
    const match = validPoints.find((p) => p.rank === selectedRank);
    return match ? [match.lat, match.lng] : null;
  }, [validPoints, selectedRank]);

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className={`relative w-full ${heightClass}`}>
        <MapContainer
          center={THAILAND_CENTER}
          zoom={6}
          scrollWheelZoom={true}
          className="h-full w-full"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          <MapViewportController points={validPoints} focusCoords={focusedPoint} />

          {validPoints.map((pt) => (
            <Marker
              key={pt.id}
              position={[pt.lat, pt.lng]}
              icon={createNumberedMarkerIcon(
                pt.label,
                pt.rank === selectedRank,
                pt.isGps
              )}
              eventHandlers={{
                click: () => {
                  if (pt.rank && onSelectRank) onSelectRank(pt.rank);
                },
              }}
            >
              <Popup>
                <div className="min-w-[210px] space-y-2">
                  <div>
                    <div className="text-xs font-semibold text-sky-600">
                      {pt.isGps ? 'EXIF GPS Metadata' : `อันดับที่ ${pt.rank}`}
                    </div>
                    <div className="text-sm font-bold text-navy-900">{pt.name}</div>
                    {pt.province && (
                      <div className="text-xs text-slate-600">จังหวัด{pt.province}</div>
                    )}
                  </div>

                  <div className="rounded-lg bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] text-slate-700">
                    {formatCoords(pt.lat, pt.lng)}
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    {sanitizeHttpUrl(getGoogleMapsUrl(pt.lat, pt.lng, pt.name), {
                      allowedHosts: TRUSTED_EXTERNAL_LINK_HOSTS,
                    }) && (
                      <a
                        href={sanitizeHttpUrl(getGoogleMapsUrl(pt.lat, pt.lng, pt.name), {
                          allowedHosts: TRUSTED_EXTERNAL_LINK_HOSTS,
                        })}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-navy-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-sky-600"
                      >
                        <Navigation className="h-3 w-3" />
                        Google Maps
                      </a>
                    )}
                    {sanitizeHttpUrl(pt.osmUrl, { allowedHosts: TRUSTED_EXTERNAL_LINK_HOSTS }) && (
                      <a
                        href={sanitizeHttpUrl(pt.osmUrl, {
                          allowedHosts: TRUSTED_EXTERNAL_LINK_HOSTS,
                        })}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        OSM
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
              </Popup>
            </Marker>
          ))}
        </MapContainer>
      </div>
      <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-4 py-2 text-xs text-slate-500">
        <span>คลิกที่หมุดบนแผนที่เพื่อดูรายละเอียดและพิกัด</span>
        <span>© OpenStreetMap contributors</span>
      </div>
    </div>
  );
}
