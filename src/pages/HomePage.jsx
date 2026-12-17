import { useNavigate } from 'react-router-dom';
import {
  Mountain,
  Waves,
  Landmark,
  Droplets,
  Signpost,
  Building2,
  MapPin,
  ShieldCheck,
  Database,
  ArrowRight,
  ScanLine,
  SearchCheck,
  Compass,
  Upload,
} from 'lucide-react';
import ImageUploader from '../components/ImageUploader';
import { useApp } from '../context/AppContext';

const SUPPORTED_CATEGORIES = [
  {
    title: 'ภูเขาและธรรมชาติ',
    desc: 'ยอดดอย ทะเลหมอก อุทยานแห่งชาติ และจุดชมวิว',
    Icon: Mountain,
    accent: 'text-emerald-600 bg-emerald-50',
  },
  {
    title: 'ทะเลและชายหาด',
    desc: 'เกาะ อ่าว ชายหาด แนวหินปูน และทะเลอันดามัน-อ่าวไทย',
    Icon: Waves,
    accent: 'text-sky-600 bg-sky-50',
  },
  {
    title: 'วัดและโบราณสถาน',
    desc: 'พระปรางค์ เจดีย์ อุโบสถ และอุทยานประวัติศาสตร์',
    Icon: Landmark,
    accent: 'text-amber-600 bg-amber-50',
  },
  {
    title: 'น้ำตก',
    desc: 'น้ำตกชั้นหินปูนและน้ำตกในเขตป่าธรรมชาติทั่วไทย',
    Icon: Droplets,
    accent: 'text-cyan-600 bg-cyan-50',
  },
  {
    title: 'ถนนและชุมชน',
    desc: 'ย่านเมืองเก่า ตลาดน้ำ ถนนคนเดิน และชุมชนท้องถิ่น',
    Icon: Signpost,
    accent: 'text-indigo-600 bg-indigo-50',
  },
  {
    title: 'อาคารและแลนด์มาร์ก',
    desc: 'สะพาน หอคอย อนุสาวรีย์ และสถาปัตยกรรมสำคัญ',
    Icon: Building2,
    accent: 'text-navy-700 bg-slate-100',
  },
  {
    title: 'สถานที่ทั่วไป',
    desc: 'แหล่งท่องเที่ยวและจุดสังเกตที่มีภาพอ้างอิงในฐานข้อมูล',
    Icon: MapPin,
    accent: 'text-sky-700 bg-sky-50',
  },
];

const PIPELINE_STEPS = [
  {
    step: '01',
    title: 'อัปโหลดและตรวจสอบภาพ',
    desc: 'ตรวจสอบชนิดไฟล์ ขนาดไฟล์ ความคมชัด และสแกนหาพิกัด EXIF GPS จากไฟล์ภาพโดยอัตโนมัติ',
    Icon: Upload,
  },
  {
    step: '02',
    title: 'แปลงภาพเป็น Vector Embedding',
    desc: 'ประมวลผลภาพด้วยโมเดล CLIP ONNX ภายในเบราว์เซอร์ (รองรับ WebGPU และ WASM Fallback)',
    Icon: ScanLine,
  },
  {
    step: '03',
    title: 'ค้นหาความคล้ายคลึงหลายมิติ',
    desc: 'คำนวณ Cosine Similarity เทียบกับภาพอ้างอิงที่ผ่านการตรวจสิทธิ์จาก Wikimedia Commons และคำอธิบายสถานที่',
    Icon: SearchCheck,
  },
  {
    step: '04',
    title: 'จัดอันดับและแสดงแผนที่',
    desc: 'แสดงสถานที่ที่เป็นไปได้ 3 อันดับ พร้อมพิกัด เหตุผลการเลือก และปักหมุดบนแผนที่ OpenStreetMap',
    Icon: Compass,
  },
];

export default function HomePage() {
  const navigate = useNavigate();
  const {
    selectedFile,
    previewUrl,
    selectFile,
    clearSelectedFile,
    startAnalysis,
    datasetStatus,
  } = useApp();

  const handleAnalyze = () => {
    if (!selectedFile) return;
    navigate('/analysis');
    startAnalysis(selectedFile);
  };

  return (
    <div className="animate-fade-in-up">
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-navy-900 text-white">
        {/* Subtle geometric grid backdrop */}
        <div
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'radial-gradient(circle at 1px 1px, rgba(56, 189, 248, 0.35) 1px, transparent 0)',
            backgroundSize: '32px 32px',
          }}
        />
        <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-sky-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-80 w-80 rounded-full bg-sky-600/15 blur-3xl" />

        <div className="relative mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
          <div className="mx-auto max-w-3xl text-center">
            <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-[54px] lg:leading-[1.12]">
              Discover Where Your Photo{' '}
              <span className="bg-gradient-to-r from-sky-300 via-sky-400 to-cyan-300 bg-clip-text text-transparent">
                Was Taken
              </span>
            </h1>

            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
              อัปโหลดรูปภาพสถานที่ในประเทศไทยโดยไม่จำเป็นต้องรู้ชื่อจังหวัดหรือพิกัด GPS —
              ระบบ AI Visual Geolocation จะวิเคราะห์ภาพด้วย CLIP Embedding ในเบราว์เซอร์ของคุณ
              เพื่อค้นหาสถานที่ที่เป็นไปได้ 3 อันดับ พร้อมพิกัดและแผนที่ทันที
            </p>

            {/* Trust & Real Dataset Badges */}
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3 text-xs text-slate-300">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                ไม่ส่งภาพไปภายนอก (100% ในเบราว์เซอร์)
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5">
                <Database className="h-4 w-4 text-sky-400" />
                {datasetStatus.loading
                  ? 'กำลังตรวจสอบฐานข้อมูลอ้างอิง...'
                  : datasetStatus.available
                    ? `ฐานข้อมูลจริง: ${datasetStatus.meta.locationCount} สถานที่ / ${datasetStatus.meta.imageCount} ภาพอ้างอิง`
                    : 'ยังไม่มีไฟล์ฐานข้อมูลอ้างอิง'}
              </span>
            </div>
          </div>

          {/* Upload Area Card */}
          <div className="mx-auto mt-10 max-w-3xl rounded-3xl border border-white/15 bg-white p-3 shadow-2xl shadow-navy-950/50 sm:p-4">
            <ImageUploader
              selectedFile={selectedFile}
              previewUrl={previewUrl}
              onFileSelected={selectFile}
              onClear={clearSelectedFile}
              onAnalyze={handleAnalyze}
            />
          </div>
        </div>
      </section>

      {/* Supported Categories Section */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <span className="text-xs font-bold tracking-wider text-sky-600 uppercase">
              Supported Scenes
            </span>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-navy-900 sm:text-3xl">
              รองรับภาพถ่ายสถานที่หลากหลายประเภทในประเทศไทย
            </h2>
          </div>
          <p className="max-w-md text-sm text-slate-500">
            ออกแบบให้วิเคราะห์ทั้งธรรมชาติ สถาปัตยกรรม วัฒนธรรม และแหล่งท่องเที่ยว
            โดยอ้างอิงจากข้อมูลเปิดของ OpenStreetMap และ Wikimedia Commons
          </p>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {SUPPORTED_CATEGORIES.map(({ title, desc, Icon, accent }) => (
            <div
              key={title}
              className="group rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition-all hover:-translate-y-0.5 hover:border-sky-300 hover:shadow-md"
            >
              <div
                className={`mb-3.5 inline-flex h-11 w-11 items-center justify-center rounded-xl ${accent}`}
              >
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="text-base font-bold text-navy-900">{title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How It Works Section */}
      <section className="border-y border-slate-200 bg-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="text-xs font-bold tracking-wider text-sky-600 uppercase">
              Transparent AI Pipeline
            </span>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-navy-900 sm:text-3xl">
              วิธีการทำงานของระบบ WhereInTH
            </h2>
            <p className="mt-2.5 text-sm text-slate-600">
              ทุกขั้นตอนทำงานจริงอย่างโปร่งใส ไม่สร้างคะแนนความมั่นใจปลอม
              และแจ้งเตือนทันทีเมื่อภาพมีความคล้ายคลึงต่ำเกินกว่าจะยืนยันสถานที่ได้
            </p>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {PIPELINE_STEPS.map(({ step, title, desc, Icon }) => (
              <div
                key={step}
                className="relative flex flex-col rounded-2xl border border-slate-200 bg-slate-50/70 p-6"
              >
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy-900 text-sky-400">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="font-mono text-2xl font-bold text-slate-200">
                    {step}
                  </span>
                </div>
                <h3 className="text-base font-bold text-navy-900">{title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">{desc}</p>
              </div>
            ))}
          </div>

          <div className="mt-10 flex justify-center">
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="inline-flex items-center gap-2 rounded-xl bg-navy-900 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-sky-600"
            >
              ลองอัปโหลดรูปภาพเพื่อวิเคราะห์
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
