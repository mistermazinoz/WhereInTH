# WhereInTH

**ระบบ AI Visual Geolocation สำหรับประเทศไทย — ประมวลผลบนเบราว์เซอร์ 100% ด้วยสถาปัตยกรรม Open-Source งบประมาณ 0 บาท**

**WhereInTH** คือเว็บแอปพลิเคชันสำหรับวิเคราะห์ภาพถ่ายและค้นหาสถานที่ในประเทศไทยโดยไม่จำเป็นต้องทราบชื่อจังหวัดหรือพิกัด GPS ทำงานด้วยการรันโมเดล Vision-Language AI (`SigLIP-B/16` ONNX) บนเบราว์เซอร์ของผู้ใช้โดยตรง ทำให้รักษาความเป็นส่วนตัวของรูปภาพได้อย่างสมบูรณ์และไม่มีค่าใช้จ่ายด้าน AI API

---

## จุดเด่นของโปรเจกต์

- **ประมวลผล AI บนอุปกรณ์ผู้ใช้ 100% (On-Device AI)**: ใช้ `@huggingface/transformers` โหลดโมเดล `Xenova/siglip-base-patch16-224` (`q8` Quantized ONNX, 768 มิติ) รันผ่าน **WebGPU** พร้อม **WASM** Fallback อัตโนมัติ ไม่ส่งรูปภาพผู้ใช้ไปยังเซิร์ฟเวอร์ภายนอก
- **ระบบจัดอันดับแบบ Multi-Signal Geolocation**: ผสาน Multi-Crop Query Embedding (ภาพเต็ม + Center Crop 80%) เปรียบเทียบกับฐานข้อมูลเวกเตอร์แบบ `int8` โดยรวมคะแนนจากภาพที่คล้ายที่สุด, ค่าเฉลี่ยหลายมุมมอง, Location Prototype Centroid และความสอดคล้องกับคำอธิบายสถานที่
- **โปร่งใสและไม่สร้างคะแนนปลอม**: แยกค่า Cosine Similarity ออกจากระดับความน่าเชื่อถือ (`High Match`, `Possible Match`, `Low Confidence`) และแจ้งเตือนอย่างตรงไปตรงมาเมื่อภาพมีข้อมูลไม่เพียงพอหรืออยู่นอกฐานข้อมูล
- **ตรวจสอบพิกัด EXIF GPS อัตโนมัติ**: พัฒนาตัวอ่าน Binary JPEG EXIF GPS แบบ Zero-Dependency เพื่อตรวจสอบพิกัดในไฟล์ภาพภายในเครื่องก่อนส่งเข้าโมเดล AI
- **ฐานข้อมูลเปิดที่ผ่านการตรวจสอบสิทธิ์**: รวบรวมพิกัดจาก **OpenStreetMap** และภาพอ้างอิงที่ตรวจสอบใบอนุญาตแบบเปิดจาก **Wikimedia Commons** (CC0 / CC-BY / CC-BY-SA / Public Domain / GFDL) พร้อมแสดงเครดิตผู้สร้างและใบอนุญาตทุกผลลัพธ์
- **แผนที่โต้ตอบและสถิติการใช้งานจริง**: แสดงผลบนแผนที่ Leaflet + OpenStreetMap พร้อมปุ่มนำทาง Google Maps, ประวัติการค้นหาใน `LocalStorage` และหน้า Dashboard แสดงสถิติจากการใช้งานจริง

---

## ภาพรวมสถาปัตยกรรมระบบ (Architecture)

```text
ภาพถ่ายจากผู้ใช้ (JPEG / PNG / WebP)
   │
   ├─► ตรวจสอบไฟล์และคุณภาพภาพ (MIME, Magic Bytes, ขนาด, ความคมชัด)
   │
   ├─► ตรวจสอบ EXIF GPS ในเครื่อง ──► [พบพิกัดในไทย] ──► จับคู่สถานที่ใกล้สุดด้วย Haversine
   │
   └─► [ไม่มี GPS] ──► Multi-Crop SigLIP-B/16 (WebGPU / WASM ONNX ในเบราว์เซอร์)
                             │
                             ▼
                  768-dim L2-Normalized Embedding
                             │
                             ▼
         ค้นหาเวกเตอร์ในเบราว์เซอร์ (477 ภาพ × 66 สถานที่ในไทย, int8 Index)
         • Best-View + Top-3 Multi-View + Prototype Centroid + Text Alignment
                             │
                             ▼
            ผลลัพธ์ 3 อันดับแรก + แผนที่โต้ตอบ Leaflet (OpenStreetMap)
```

---

## เทคโนโลยีที่ใช้ (Tech Stack)

| ส่วนประกอบ | เทคโนโลยี |
| :--- | :--- |
| **Frontend** | React 19, Vite 8, Tailwind CSS v4, React Router v7, Lucide React |
| **Client-Side AI** | `@huggingface/transformers`, `Xenova/siglip-base-patch16-224` (ONNX `q8`, WebGPU + WASM) |
| **Vector Search** | JavaScript Cosine Similarity, `int8` Quantized Index (~1.57 MB) |
| **Maps & Geo** | Leaflet, React-Leaflet, OpenStreetMap, Custom Binary JPEG EXIF Parser |
| **Data Pipeline** | Node.js ESM Scripts, OpenStreetMap Overpass/Nominatim, Wikimedia Commons API |
| **Deployment** | Static SPA Hosting (Vercel) พร้อม HTTP Security Headers และ CSP |

---

## สรุปผลการทดสอบ (Evaluation Summary)

ประเมินความแม่นยำด้วยวิธี **Leave-One-Out Cross-Validation** บนฐานข้อมูลจริง **66 สถานที่ทั่วประเทศไทย** (475 การทดสอบ ครอบคลุม 7 หมวดหมู่ ได้แก่ แลนด์มาร์ก, ถนนและชุมชน, วัดและโบราณสถาน, ทะเลและชายหาด, ภูเขาและธรรมชาติ, น้ำตก และสถานที่ทั่วไป):

| ตัวชี้วัด | ผลลัพธ์ |
| :--- | :--- |
| **Top-1 Accuracy (รวมทุกหมวดหมู่)** | **73.1%** (347 / 475) |
| **Top-3 Accuracy (รวมทุกหมวดหมู่)** | **89.3%** (424 / 475) |
| **อาคารและแลนด์มาร์ก (Top-1 / Top-3)** | **94.2%** / **97.1%** |
| **ถนนและชุมชน (Top-1 / Top-3)** | **91.3%** / **100.0%** |
| **น้ำตก (Top-1 / Top-3)** | **100.0%** / **100.0%** |
| **เวลาค้นหาเวกเตอร์เฉลี่ย** | **~0.6 ms** ต่อครั้ง |
| **การคัดกรองภาพนอกฐานข้อมูล** | **ผ่าน** (ระบุสถานะ `low_confidence` อย่างถูกต้อง) |

### ข้อจำกัดของระบบในเวอร์ชันต้นแบบ
- **ขอบเขตฐานข้อมูลแบบ Closed-Set**: ระบบสามารถระบุได้อย่างแม่นยำเฉพาะสถานที่ที่มีภาพอ้างอิงอยู่ในฐานข้อมูล (66 สถานที่ในรุ่นปัจจุบัน) หากเป็นสถานที่นอกฐานข้อมูลระบบจะแจ้งเตือนความน่าเชื่อถือต่ำ
- **สถานที่ธรรมชาติที่มีลักษณะคล้ายกัน**: ภูเขา ชายหาด หรือวัดที่มีสถาปัตยกรรมคล้ายคลึงกันอาจปรากฏในอันดับที่ 2–3 แทนอันดับ 1
- **การโหลดโมเดลครั้งแรก**: การใช้งานครั้งแรกเบราว์เซอร์จะดาวน์โหลดโมเดล ONNX (~93 MB) หนึ่งครั้งและเก็บลง Browser Cache เพื่อใช้งานซ้ำอย่างรวดเร็วในครั้งถัดไป

---

## วิธีติดตั้งและรันโปรเจกต์

### ความต้องการเบื้องต้น
- Node.js เวอร์ชัน 18 ขึ้นไป (แนะนำ v20+)
- npm เวอร์ชัน 9 ขึ้นไป

### ขั้นตอนการรันบนเครื่อง (Local Development)
```bash
git clone https://github.com/mistermazinoz/WhereInTH.git
cd WhereInTH
npm install
npm run dev
```

### คำสั่งที่รองรับ
```bash
npm run dev            # รันเซิร์ฟเวอร์พัฒนา
npm run build          # สร้างไฟล์สำหรับ Production
npm run preview        # ทดสอบ Production Build ในเครื่อง
npm run lint           # ตรวจสอบโค้ดด้วย ESLint
npm run test:eval      # รันชุดทดสอบความแม่นยำ Leave-One-Out
npm run test:security  # รันชุดทดสอบความปลอดภัยอัตโนมัติ
npm run data:all       # รวบรวมข้อมูล OSM/Wikimedia และสร้าง Vector Index ใหม่
```

---

## ความเป็นส่วนตัวและความปลอดภัย

- **ไม่อัปโหลดภาพขึ้นเซิร์ฟเวอร์**: ภาพที่ผู้ใช้เลือกจะถูกตรวจสอบและประมวลผลภายในหน่วยความจำของเบราว์เซอร์เท่านั้น ไม่มีการส่งภาพไปยัง API ภายนอก
- **การป้องกันหลายชั้น (Defense-in-Depth)**: ตรวจสอบไฟล์อัปโหลดอย่างเข้มงวด (MIME, นามสกุลไฟล์, Magic Bytes, ขอบเขตความละเอียดภาพ), กรองและ Sanitize URL/HTML, พร้อมตั้งค่า Content Security Policy (CSP) และ HTTP Security Headers สำหรับการใช้งานบน Production

---

## แหล่งข้อมูลและลิขสิทธิ์ (Attribution)

- แผนที่และข้อมูลพิกัดสถานที่: **© OpenStreetMap contributors** (ODbL)
- ภาพอ้างอิงทุกภาพ: **Wikimedia Commons** ภายใต้ใบอนุญาตแบบเปิดของเจ้าของผลงานแต่ละภาพ (แสดงเครดิตและลิงก์ใบอนุญาตใต้ทุกผลลัพธ์)
- โมเดล AI: **SigLIP** (`Xenova/siglip-base-patch16-224`) ผ่าน `@huggingface/transformers`
