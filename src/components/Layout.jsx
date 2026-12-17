import { useState } from 'react';
import { NavLink, Link } from 'react-router-dom';
import {
  Compass,
  Clock,
  BarChart3,
  ScanSearch,
  MapPin,
  Menu,
  X,
  ShieldCheck,
} from 'lucide-react';
import Logo from './Logo';
import ModelStatusBadge from './ModelStatusBadge';
import { useApp } from '../context/AppContext';

const NAV_ITEMS = [
  { to: '/', label: 'หน้าแรก', Icon: Compass, end: true },
  { to: '/analysis', label: 'วิเคราะห์ภาพ', Icon: ScanSearch },
  { to: '/results', label: 'ผลลัพธ์', Icon: MapPin },
  { to: '/history', label: 'ประวัติ', Icon: Clock },
  { to: '/dashboard', label: 'แดชบอร์ด', Icon: BarChart3 },
];

export default function Layout({ children }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { aiStatus, aiBackend } = useApp();

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      {/* Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" className="focus:outline-none">
            <Logo />
          </Link>

          {/* Desktop Nav */}
          <nav className="hidden items-center gap-1 md:flex" aria-label="Main Navigation">
            {NAV_ITEMS.map(({ to, label, Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-navy-900 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-navy-900'
                  }`
                }
              >
                <Icon className="h-4 w-4" />
                {label}
              </NavLink>
            ))}
          </nav>

          {/* Right Status Badge + Mobile Toggle */}
          <div className="flex items-center gap-3">
            <div className="hidden lg:block">
              <ModelStatusBadge status={aiStatus} backend={aiBackend} />
            </div>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 md:hidden"
              aria-label="เปิดเมนู"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-slate-200 bg-white px-4 pb-4 pt-3 md:hidden">
            <div className="mb-3">
              <ModelStatusBadge status={aiStatus} backend={aiBackend} />
            </div>
            <nav className="flex flex-col gap-1">
              {NAV_ITEMS.map(({ to, label, Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `inline-flex items-center gap-2.5 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-navy-900 text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`
                  }
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </NavLink>
              ))}
            </nav>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1">{children}</main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-navy-900 text-slate-300">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="grid gap-8 md:grid-cols-3">
            <div className="space-y-3">
              <Logo dark />
              <p className="text-sm leading-relaxed text-slate-400">
                ระบบ AI Visual Geolocation สำหรับค้นหาสถานที่ในประเทศไทย ประมวลผลด้วย
                CLIP ONNX Model ในเบราว์เซอร์ของคุณโดยตรง ปลอดภัย ไม่ส่งภาพไปยังเซิร์ฟเวอร์ภายนอก
              </p>
            </div>

            <div className="space-y-3">
              <h3 className="text-sm font-semibold tracking-wider text-white uppercase">
                เทคโนโลยีและแหล่งข้อมูลเปิด
              </h3>
              <ul className="space-y-1.5 text-sm text-slate-400">
                <li>• Transformers.js (CLIP ONNX — WebGPU / WASM)</li>
                <li>• ข้อมูลพิกัดและสถานที่: OpenStreetMap & Overpass API</li>
                <li>• ภาพอ้างอิงที่ตรวจสอบสิทธิ์แล้ว: Wikimedia Commons</li>
                <li>• แผนที่แบบโต้ตอบ: Leaflet & © OpenStreetMap contributors</li>
              </ul>
            </div>

            <div className="space-y-3">
              <h3 className="text-sm font-semibold tracking-wider text-white uppercase">
                ความเป็นส่วนตัวและความโปร่งใส
              </h3>
              <div className="rounded-xl border border-navy-700 bg-navy-800/70 p-3.5 text-xs leading-relaxed text-slate-300">
                <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-sky-400">
                  <ShieldCheck className="h-4 w-4" />
                  100% Client-Side Privacy
                </div>
                ภาพถ่ายที่คุณอัปโหลดถูกประมวลผลภายในเครื่องของคุณเท่านั้น ไม่มีการอัปโหลดภาพไปยัง
                Paid AI API หรือคลาวด์ภายนอก และผลลัพธ์จะแจ้งอย่างตรงไปตรงมาหากข้อมูลอ้างอิงไม่เพียงพอ
              </div>
            </div>
          </div>

          <div className="mt-8 flex flex-col items-center justify-between gap-2 border-t border-navy-800 pt-6 text-xs text-slate-500 sm:flex-row">
            <p>© {new Date().getFullYear()} WhereInTH — Open-Source Hackathon Project (0 THB Stack)</p>
            <p>Map data © OpenStreetMap contributors • Reference images via Wikimedia Commons</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
