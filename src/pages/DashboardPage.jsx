import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  Database,
  Search,
  MapPin,
  Clock,
  Layers,
  Upload,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { computeDashboardStats } from '../services/historyStorage';
import { getCategoryLabel } from '../utils/geoUtils';

export default function DashboardPage() {
  const { history, datasetStatus } = useApp();

  const stats = useMemo(
    () => computeDashboardStats(history, datasetStatus.meta),
    [history, datasetStatus.meta]
  );

  const maxProvinceCount = stats.topProvinces[0]?.count || 1;
  const maxCategoryCount = stats.topCategories[0]?.count || 1;

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 animate-fade-in-up">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-sky-600 uppercase">
            <BarChart3 className="h-3.5 w-3.5" />
            Real-Time Analytics Dashboard
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-navy-900 sm:text-3xl">
            สถิติการใช้งานและข้อมูลระบบจริง
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            ตัวเลขทั้งหมดคำนวณจากประวัติการค้นหาจริงใน LocalStorage และฐานข้อมูลอ้างอิงที่โหลดอยู่ (ไม่มีตัวเลขสมมติ)
          </p>
        </div>

        <Link
          to="/"
          className="inline-flex items-center gap-2 rounded-xl bg-navy-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-sky-600"
        >
          <Upload className="h-3.5 w-3.5" />
          วิเคราะห์ภาพเพิ่มเติม
        </Link>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">จำนวนครั้งที่ค้นหา</span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              <Search className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 font-mono text-3xl font-bold text-navy-900">
            {stats.totalSearches}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            ระบุได้/ใกล้เคียง {stats.aiMatchedCount} • ความน่าเชื่อถือต่ำ {stats.unreliableCount}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">ภาพอ้างอิงใน Dataset</span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-navy-900 text-sky-400">
              <Database className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 font-mono text-3xl font-bold text-navy-900">
            {stats.datasetImageCount}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            ครอบคลุม {stats.datasetLocationCount} สถานที่ ({stats.datasetProvinceCount} จังหวัด)
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">เวลาประมวลผลเฉลี่ย</span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <Clock className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 font-mono text-3xl font-bold text-navy-900">
            {stats.avgProcessingMs !== null
              ? `${(stats.avgProcessingMs / 1000).toFixed(2)}s`
              : '—'}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {stats.avgProcessingMs !== null
              ? `รวมการตรวจจับ EXIF GPS ${stats.gpsDetectedCount} ครั้ง`
              : 'ยังไม่มีข้อมูลการค้นหา'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">จังหวัดที่พบมากที่สุด</span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <MapPin className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 truncate text-2xl font-bold text-navy-900">
            {stats.topProvinces[0]?.province || 'ยังไม่มีข้อมูล'}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {stats.topProvinces[0]
              ? `พบ ${stats.topProvinces[0].count} ครั้งจากผลการค้นหา`
              : 'เริ่มต้นจากการอัปโหลดภาพเพื่อเก็บสถิติ'}
          </p>
        </div>
      </div>

      {/* Breakdown Charts */}
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {/* Top Provinces */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-bold text-navy-900">
              <MapPin className="h-4 w-4 text-sky-600" />
              จังหวัดที่ถูกค้นหามากที่สุด
            </h2>
            <span className="text-xs text-slate-400">จากผลการค้นหาจริง</span>
          </div>

          {stats.topProvinces.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-500">
              ยังไม่มีข้อมูลจังหวัดที่ระบุได้จากการค้นหา
            </div>
          ) : (
            <div className="space-y-3">
              {stats.topProvinces.slice(0, 8).map(({ province, count }) => (
                <div key={province}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-medium text-navy-900">จังหวัด{province}</span>
                    <span className="font-mono font-semibold text-slate-600">{count} ครั้ง</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-sky-600 transition-all"
                      style={{ width: `${Math.round((count / maxProvinceCount) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Top Categories */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-bold text-navy-900">
              <Layers className="h-4 w-4 text-sky-600" />
              ประเภทสถานที่ที่พบมากที่สุด
            </h2>
            <span className="text-xs text-slate-400">จากผลการค้นหาจริง</span>
          </div>

          {stats.topCategories.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-500">
              ยังไม่มีข้อมูลประเภทสถานที่จากการค้นหา
            </div>
          ) : (
            <div className="space-y-3">
              {stats.topCategories.slice(0, 8).map(({ category, count }) => (
                <div key={category}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-medium text-navy-900">
                      {getCategoryLabel(category)}
                    </span>
                    <span className="font-mono font-semibold text-slate-600">{count} ครั้ง</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-navy-800 transition-all"
                      style={{ width: `${Math.round((count / maxCategoryCount) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Dataset Metadata Panel */}
      <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-bold text-navy-900">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            รายละเอียดฐานข้อมูลอ้างอิงที่ใช้งานอยู่
          </h2>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              datasetStatus.available
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-amber-50 text-amber-800'
            }`}
          >
            {datasetStatus.available ? 'พร้อมใช้งาน' : 'ยังไม่มีข้อมูล'}
          </span>
        </div>

        <div className="mt-4 grid gap-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl bg-slate-50 p-3.5">
            <div className="text-slate-500">CLIP Embedding Model</div>
            <div className="mt-1 font-mono font-semibold text-navy-900">
              {stats.datasetModel || '—'}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 p-3.5">
            <div className="text-slate-500">แหล่งพิกัดและสถานที่</div>
            <div className="mt-1 font-semibold text-navy-900">
              OpenStreetMap / Overpass API
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 p-3.5">
            <div className="text-slate-500">แหล่งภาพอ้างอิง (ตรวจสิทธิ์แล้ว)</div>
            <div className="mt-1 font-semibold text-navy-900">
              Wikimedia Commons (CC / PD)
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 p-3.5">
            <div className="text-slate-500">อัปเดตฐานข้อมูลล่าสุด</div>
            <div className="mt-1 font-semibold text-navy-900">
              {stats.datasetUpdatedAt
                ? new Date(stats.datasetUpdatedAt).toLocaleString('th-TH')
                : 'ยังไม่ได้สร้าง Index'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
