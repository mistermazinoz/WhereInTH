import { useRef, useState } from 'react';
import {
  UploadCloud,
  Image as ImageIcon,
  X,
  Sparkles,
  AlertCircle,
  ShieldCheck,
  FileCheck2,
} from 'lucide-react';
import { validateImageFile, formatFileSize } from '../utils/imageValidation';

export default function ImageUploader({
  selectedFile,
  previewUrl,
  onFileSelected,
  onClear,
  onAnalyze,
  disabled = false,
}) {
  const inputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState(null);

  const handleFile = async (file) => {
    setError(null);
    const result = await validateImageFile(file);
    if (!result.valid) {
      setError(result.error);
      return;
    }
    onFileSelected(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (disabled) return;
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      handleFile(file);
    }
  };

  const handleInputChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFile(file);
    }
    e.target.value = '';
  };

  return (
    <div className="w-full">
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={handleInputChange}
        disabled={disabled}
      />

      {!selectedFile ? (
        <div
          role="button"
          tabIndex={0}
          onClick={() => !disabled && inputRef.current?.click()}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && !disabled) {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled) setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`group relative flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition-all sm:p-11 ${
            isDragging
              ? 'border-sky-500 bg-sky-50/70 scale-[1.01]'
              : 'border-slate-300 bg-white hover:border-sky-400 hover:bg-slate-50/70'
          }`}
        >
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-sky-50 text-sky-600 ring-1 ring-sky-100 transition-transform group-hover:scale-105">
            <UploadCloud className="h-8 w-8" />
          </div>

          <h3 className="text-base font-semibold text-navy-900 sm:text-lg">
            ลากและวางรูปภาพที่นี่ หรือคลิกเพื่อเลือกไฟล์
          </h3>
          <p className="mt-1.5 max-w-md text-sm text-slate-500">
            รองรับภาพถ่ายสถานที่ทุกประเภทในประเทศไทย ทั้งที่มีและไม่มีพิกัด GPS
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-xs text-slate-500">
            <span className="rounded-full bg-slate-100 px-3 py-1 font-medium">
              JPEG / PNG / WebP
            </span>
            <span className="rounded-full bg-slate-100 px-3 py-1 font-medium">
              ขนาดสูงสุด 15 MB
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 font-medium text-emerald-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              ประมวลผลในเบราว์เซอร์
            </span>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="relative flex max-h-[380px] items-center justify-center bg-navy-950/95 p-3">
            {previewUrl ? (
              <img
                src={previewUrl}
                alt="ภาพตัวอย่างที่อัปโหลด"
                className="max-h-[350px] w-auto rounded-xl object-contain shadow-md"
              />
            ) : (
              <div className="flex h-52 items-center justify-center text-slate-400">
                <ImageIcon className="h-10 w-10" />
              </div>
            )}

            <button
              type="button"
              onClick={onClear}
              disabled={disabled}
              className="absolute right-4 top-4 inline-flex h-9 w-9 items-center justify-center rounded-full bg-navy-900/80 text-white backdrop-blur-sm transition hover:bg-rose-600 disabled:opacity-50"
              title="เปลี่ยนรูปภาพ"
              aria-label="ลบรูปภาพที่เลือก"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                <FileCheck2 className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-navy-900">
                  {selectedFile.name}
                </p>
                <p className="text-xs text-slate-500">
                  {formatFileSize(selectedFile.size)} • {selectedFile.type}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                disabled={disabled}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              >
                เปลี่ยนรูป
              </button>
              <button
                type="button"
                onClick={onAnalyze}
                disabled={disabled}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-sky-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm shadow-sky-600/25 transition hover:bg-sky-500 active:scale-[0.99] disabled:opacity-60 sm:flex-initial"
              >
                <Sparkles className="h-4 w-4" />
                Analyze Image
              </button>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mt-3 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
