import { Cpu, Loader2, CheckCircle2, AlertTriangle, Circle } from 'lucide-react';

const STATUS_CONFIG = {
  'Model Not Loaded': {
    label: 'AI พร้อมโหลดเมื่อใช้งาน',
    bg: 'bg-slate-100 text-slate-600 border-slate-200',
    dot: 'text-slate-400',
    Icon: Circle,
  },
  'Loading Model': {
    label: 'กำลังโหลดโมเดล AI...',
    bg: 'bg-sky-50 text-sky-700 border-sky-200',
    dot: 'text-sky-500 animate-spin',
    Icon: Loader2,
  },
  'Model Ready': {
    label: 'AI พร้อมใช้งาน',
    bg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'text-emerald-500',
    Icon: CheckCircle2,
  },
  Analyzing: {
    label: 'กำลังวิเคราะห์ภาพ...',
    bg: 'bg-sky-50 text-sky-700 border-sky-200',
    dot: 'text-sky-500 animate-spin',
    Icon: Loader2,
  },
  Completed: {
    label: 'วิเคราะห์เสร็จสิ้น',
    bg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'text-emerald-500',
    Icon: CheckCircle2,
  },
  Failed: {
    label: 'โหลดโมเดลไม่สำเร็จ',
    bg: 'bg-rose-50 text-rose-700 border-rose-200',
    dot: 'text-rose-500',
    Icon: AlertTriangle,
  },
};

export default function ModelStatusBadge({ status, backend }) {
  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG['Model Not Loaded'];
  const Icon = cfg.Icon;

  return (
    <div
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${cfg.bg}`}
      title={`AI Status: ${status}${backend ? ` (${backend.toUpperCase()})` : ''}`}
    >
      <Icon className={`h-3.5 w-3.5 ${cfg.dot}`} />
      <span>{cfg.label}</span>
      {backend && (
        <span className="inline-flex items-center gap-1 rounded-full bg-white/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-navy-900 uppercase">
          <Cpu className="h-2.5 w-2.5 text-sky-600" />
          {backend}
        </span>
      )}
    </div>
  );
}
