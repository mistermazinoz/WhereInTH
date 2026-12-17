import { useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  CheckCircle2,
  Loader2,
  Circle,
  AlertTriangle,
  RefreshCw,
  ArrowRight,
  Cpu,
  Upload,
  FileSearch,
} from 'lucide-react';
import ModelStatusBadge from '../components/ModelStatusBadge';
import { useApp } from '../context/AppContext';

const STEP_LABELS = [
  { id: 'validate', label: 'ตรวจสอบไฟล์และความคมชัดของภาพ' },
  { id: 'exif', label: 'ตรวจสอบพิกัด EXIF GPS จากไฟล์ภาพ' },
  { id: 'dataset', label: 'โหลดฐานข้อมูล Vector Embeddings สถานที่ในไทย' },
  { id: 'model', label: 'เตรียมโมเดล SigLIP-B/16 ONNX ในเบราว์เซอร์' },
  { id: 'embed', label: 'แปลงภาพเป็น 768-dim Multi-Crop Embedding' },
  { id: 'search', label: 'ค้นหา Cosine Similarity และจัดอันดับ 3 อันดับ' },
];

export default function AnalysisPage() {
  const navigate = useNavigate();
  const {
    selectedFile,
    previewUrl,
    aiStatus,
    aiBackend,
    modelProgress,
    analysisState,
    retryAnalysis,
    lastResult,
  } = useApp();

  // Auto-navigate to Results once analysis finishes successfully
  useEffect(() => {
    if (analysisState.status === 'completed' && lastResult) {
      const timer = setTimeout(() => {
        navigate('/results');
      }, 650);
      return () => clearTimeout(timer);
    }
  }, [analysisState.status, lastResult, navigate]);

  if (!selectedFile && analysisState.status === 'idle') {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-6">
        <div className="rounded-3xl border border-slate-200 bg-white p-10 shadow-sm">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-50 text-sky-600">
            <FileSearch className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-bold text-navy-900">ยังไม่มีภาพที่กำลังวิเคราะห์</h1>
          <p className="mt-2 text-sm text-slate-600">
            กรุณาเลือกและอัปโหลดรูปภาพจากหน้าแรกเพื่อเริ่มกระบวนการวิเคราะห์สถานที่ด้วย AI
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              to="/"
              className="inline-flex items-center gap-2 rounded-xl bg-navy-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-sky-600"
            >
              <Upload className="h-4 w-4" />
              ไปหน้าอัปโหลดรูปภาพ
            </Link>
            {lastResult && (
              <Link
                to="/results"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                ดูผลลัพธ์ล่าสุด
                <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8 animate-fade-in-up">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-navy-900">
            กำลังวิเคราะห์ภาพสถานที่
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            แสดงสถานะจริงของระบบ AI ในเบราว์เซอร์ (ไม่มีการจำลอง Progress ปลอม)
          </p>
        </div>
        <ModelStatusBadge status={aiStatus} backend={aiBackend} />
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Uploaded Image Preview */}
        <div className="lg:col-span-5">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="relative flex min-h-[280px] items-center justify-center overflow-hidden bg-navy-950 p-4">
              {previewUrl && (
                <img
                  src={previewUrl}
                  alt="ภาพที่กำลังวิเคราะห์"
                  className="max-h-[340px] w-auto rounded-xl object-contain"
                />
              )}

              {analysisState.status === 'running' && (
                <div className="pointer-events-none absolute inset-0 overflow-hidden">
                  <div className="animate-scan-sweep h-1/3 w-full bg-gradient-to-b from-transparent via-sky-400/20 to-transparent" />
                </div>
              )}
            </div>

            <div className="border-t border-slate-100 p-4 text-xs text-slate-600">
              <div className="font-semibold text-navy-900 truncate">
                {selectedFile?.name || 'Uploaded Image'}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-slate-500">
                <span>Runtime: {aiBackend ? aiBackend.toUpperCase() : 'กำลังตรวจสอบ...'}</span>
                {analysisState.elapsedMs > 0 && (
                  <span>• ใช้เวลา {(analysisState.elapsedMs / 1000).toFixed(2)} วินาที</span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Real Pipeline Steps & Model Progress */}
        <div className="space-y-5 lg:col-span-7">
          {/* Model Download / Load Progress (Real Transformers.js callback only) */}
          {aiStatus === 'Loading Model' && (
            <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-navy-900">
                  <Cpu className="h-4 w-4 text-sky-600" />
                  กำลังดาวน์โหลดและเตรียมโมเดล SigLIP-B/16 ONNX
                </div>
                <span className="font-mono text-xs font-bold text-sky-700">
                  {typeof modelProgress?.progress === 'number'
                    ? `${Math.round(modelProgress.progress)}%`
                    : 'กำลังเชื่อมต่อ...'}
                </span>
              </div>

              <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-sky-100">
                {typeof modelProgress?.progress === 'number' ? (
                  <div
                    className="h-full rounded-full bg-sky-600 transition-all duration-200"
                    style={{ width: `${Math.min(100, Math.max(0, modelProgress.progress))}%` }}
                  />
                ) : (
                  <div className="h-full w-1/3 animate-pulse rounded-full bg-sky-400" />
                )}
              </div>

              <p className="mt-2.5 text-xs text-slate-600">
                {modelProgress?.file
                  ? `ไฟล์: ${modelProgress.file} (${modelProgress.status || 'loading'})`
                  : 'โหลดเพียงครั้งเดียวต่อ Session และแคชไว้ในเบราว์เซอร์เพื่อใช้งานซ้ำทันที'}
              </p>
            </div>
          )}

          {/* Live Steps Checklist */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-bold text-navy-900">ขั้นตอนการประมวลผลจริง</h2>
            <ol className="mt-4 space-y-3">
              {STEP_LABELS.map(({ id, label }) => {
                const stepInfo = analysisState.steps?.[id] || { state: 'pending' };
                const state = stepInfo.state;

                return (
                  <li
                    key={id}
                    className={`flex items-start gap-3 rounded-xl border px-3.5 py-3 transition-colors ${
                      state === 'active'
                        ? 'border-sky-200 bg-sky-50/50'
                        : state === 'done'
                          ? 'border-emerald-100 bg-emerald-50/30'
                          : state === 'skipped'
                            ? 'border-slate-100 bg-slate-50/60 opacity-75'
                            : state === 'error'
                              ? 'border-rose-200 bg-rose-50/60'
                              : 'border-slate-100 bg-white'
                    }`}
                  >
                    <div className="mt-0.5 shrink-0">
                      {state === 'done' && (
                        <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                      )}
                      {state === 'active' && (
                        <Loader2 className="h-5 w-5 animate-spin text-sky-600" />
                      )}
                      {state === 'error' && (
                        <AlertTriangle className="h-5 w-5 text-rose-600" />
                      )}
                      {(state === 'pending' || state === 'skipped') && (
                        <Circle className="h-5 w-5 text-slate-300" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-sm font-medium ${
                            state === 'active'
                              ? 'text-navy-900 font-semibold'
                              : state === 'done'
                                ? 'text-slate-800'
                                : state === 'error'
                                  ? 'text-rose-800'
                                  : 'text-slate-500'
                          }`}
                        >
                          {label}
                        </span>
                        {stepInfo.durationMs > 0 && (
                          <span className="font-mono text-[11px] text-slate-400">
                            {(stepInfo.durationMs / 1000).toFixed(2)}s
                          </span>
                        )}
                      </div>
                      {stepInfo.detail && (
                        <p className="mt-0.5 text-xs text-slate-500">{stepInfo.detail}</p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>

          {/* Error Panel with Retry */}
          {analysisState.status === 'error' && (
            <div
              role="alert"
              className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-rose-800"
            >
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                <div className="flex-1 space-y-2">
                  <h3 className="text-sm font-bold">เกิดข้อผิดพลาดระหว่างการวิเคราะห์</h3>
                  <p className="text-xs leading-relaxed text-rose-700">
                    {analysisState.error ||
                      'ไม่สามารถโหลดโมเดล AI หรือประมวลผลภาพได้ กรุณาตรวจสอบการเชื่อมต่ออินเทอร์เน็ตแล้วลองใหม่อีกครั้ง'}
                  </p>
                  <div className="flex flex-wrap gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={retryAnalysis}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      ลองใหม่ (Retry)
                    </button>
                    <Link
                      to="/"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-4 py-2 text-xs font-medium text-rose-700 hover:bg-rose-100/50"
                    >
                      เลือกภาพอื่น
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Completed Action */}
          {analysisState.status === 'completed' && lastResult && (
            <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
              <div className="flex items-center gap-2.5 text-sm font-semibold text-emerald-800">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                วิเคราะห์ภาพเสร็จสิ้น กำลังพาไปยังหน้าผลลัพธ์...
              </div>
              <Link
                to="/results"
                className="inline-flex items-center gap-1.5 rounded-xl bg-navy-900 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-600"
              >
                ดูผลลัพธ์
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
