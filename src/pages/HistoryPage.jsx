import { useNavigate, Link } from 'react-router-dom';
import {
  Clock,
  MapPin,
  Trash2,
  ExternalLink,
  Upload,
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getCategoryLabel } from '../utils/geoUtils';

const STATUS_BADGE = {
  matched: {
    label: 'ระบุสถานที่ได้',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Icon: CheckCircle2,
  },
  possible_match: {
    label: 'สถานที่ใกล้เคียง',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
    Icon: HelpCircle,
  },
  low_confidence: {
    label: 'ความน่าเชื่อถือต่ำ',
    className: 'bg-rose-50 text-rose-700 border-rose-200',
    Icon: AlertTriangle,
  },
  no_dataset: {
    label: 'ไม่มีฐานข้อมูล',
    className: 'bg-slate-100 text-slate-600 border-slate-200',
    Icon: AlertTriangle,
  },
  outside_thailand: {
    label: 'นอกประเทศไทย',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
    Icon: AlertTriangle,
  },
};

export default function HistoryPage() {
  const navigate = useNavigate();
  const { history, openHistoryRecord, removeHistoryItem, clearAllHistory } = useApp();

  const handleOpen = (record) => {
    openHistoryRecord(record);
    navigate('/results');
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 animate-fade-in-up">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-sky-600 uppercase">
            <Clock className="h-3.5 w-3.5" />
            Local Search History
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-navy-900 sm:text-3xl">
            ประวัติการค้นหาสถานที่
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            จัดเก็บไว้ใน LocalStorage ของเบราว์เซอร์คุณเท่านั้น ({history.length} รายการ)
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {history.length > 0 && (
            <button
              type="button"
              onClick={clearAllHistory}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-4 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              ล้างประวัติทั้งหมด
            </button>
          )}
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-xl bg-navy-900 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-600"
          >
            <Upload className="h-3.5 w-3.5" />
            วิเคราะห์ภาพใหม่
          </Link>
        </div>
      </div>

      {history.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-12 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
            <Clock className="h-7 w-7" />
          </div>
          <h2 className="text-lg font-bold text-navy-900">ยังไม่มีประวัติการค้นหา</h2>
          <p className="mt-1.5 text-sm text-slate-500">
            เมื่อคุณอัปโหลดและวิเคราะห์รูปภาพ ผลลัพธ์จะถูกบันทึกไว้ที่นี่โดยอัตโนมัติ
          </p>
          <Link
            to="/"
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-sky-500"
          >
            <Upload className="h-4 w-4" />
            เริ่มวิเคราะห์ภาพแรก
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {history.map((item) => {
            const badge = STATUS_BADGE[item.status] || STATUS_BADGE.low_confidence;
            const BadgeIcon = badge.Icon;
            const top = item.topResult;

            return (
              <div
                key={item.id}
                className="group flex overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition hover:border-sky-300 hover:shadow-md"
              >
                {/* Thumbnail */}
                <div className="w-32 shrink-0 bg-navy-950 sm:w-36">
                  {item.thumbnailUrl ? (
                    <img
                      src={item.thumbnailUrl}
                      alt={item.fileName}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-xs text-slate-500">
                      No Preview
                    </div>
                  )}
                </div>

                {/* Details */}
                <div className="flex min-w-0 flex-1 flex-col justify-between p-4">
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${badge.className}`}
                      >
                        <BadgeIcon className="h-3 w-3" />
                        {badge.label}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeHistoryItem(item.id)}
                        className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        title="ลบรายการนี้"
                        aria-label="ลบประวัติรายการนี้"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <h3 className="truncate text-sm font-bold text-navy-900">
                      {top ? top.nameTh || top.name : item.fileName}
                    </h3>

                    {top && (
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3 text-sky-600" />
                          จ.{top.province}
                        </span>
                        <span className="text-slate-400">•</span>
                        <span>{getCategoryLabel(top.category)}</span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                      <span>{new Date(item.analyzedAt).toLocaleString('th-TH')}</span>
                      {typeof top?.visualSimilarity === 'number' && (
                        <span className="font-mono text-slate-600">
                          • cos: {top.visualSimilarity.toFixed(3)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleOpen(item)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-navy-900 transition hover:bg-navy-900 hover:text-white"
                    >
                      ดูรายละเอียดและแผนที่
                      <ExternalLink className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
