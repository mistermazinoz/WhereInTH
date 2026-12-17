# WhereInTH — AI-Powered Visual Geolocation for Thailand

ระบบเว็บแอปพลิเคชัน **Visual Geolocation สำหรับประเทศไทย** ที่ช่วยให้ผู้ใช้อัปโหลดรูปภาพสถานที่โดยไม่จำเป็นต้องทราบชื่อสถานที่ จังหวัด หรือพิกัด GPS เพื่อวิเคราะห์และค้นหาสถานที่ที่มีโอกาสตรงกันมากที่สุด 3 อันดับแรก พร้อมพิกัด เหตุผลการเลือก และแผนที่แบบโต้ตอบ

ออกแบบด้วยสถาปัตยกรรม **งบประมาณ 0 บาท (100% Open-Source & Client-Side AI)** ประมวลผลโมเดล AI บนเบราว์เซอร์ของผู้ใช้งานโดยตรงผ่าน WebGPU / WASM ไม่ส่งภาพถ่ายผู้ใช้ไปยัง Paid AI API หรือเซิร์ฟเวอร์ภายนอก

---

## จุดเด่นของระบบ

- **ประมวลผล AI ในเบราว์เซอร์ 100% (0 THB Stack)** — ใช้ `@huggingface/transformers` โหลดโมเดล `Xenova/siglip-base-patch16-224` (ONNX Quantized `q8` 768-dim, WebGPU + WASM Fallback) พร้อม Multi-Crop Embedding (Full + 80% Center Crop) โหลดครั้งเดียวต่อ Session และแคชผ่าน Browser Cache API
- **ตรวจสอบ EXIF GPS อัตโนมัติ** — อ่านข้อมูล EXIF GPS จากไฟล์ JPEG ภายในเครื่องทันที หากมีพิกัด GPS ในประเทศไทยจะระบุตำแหน่งและจับคู่สถานที่ใกล้เคียงโดยตรง และแจ้งเตือนหากพิกัดอยู่นอกประเทศไทย
- **ค้นหาด้วย Multi-Signal Ranking** — ผสานคะแนนระหว่าง:
  - **Visual Cosine Similarity** (512-dim CLIP Image Embedding เทียบกับภาพอ้างอิงที่ผ่านการตรวจสิทธิ์)
  - **Place Description Alignment** (Cross-modal CLIP Text-Image Embedding)
  - **Multi-image Consensus & Geographic Metadata** (พิกัดตรวจสอบขอบเขตประเทศไทยจาก OpenStreetMap)
- **โปร่งใส ไม่สร้างคะแนนปลอม** — แยกค่า `Visual Cosine Similarity` ออกจากระดับความน่าเชื่อถือ (`High Match`, `Possible Match`, `Low Confidence`) อย่างชัดเจน ไม่นำค่า Cosine Similarity มาแสดงเป็นเปอร์เซ็นต์ความแม่นยำ และแจ้งเตือนทันทีเมื่อไม่สามารถระบุสถานที่ได้อย่างน่าเชื่อถือ
- **ฐานข้อมูลเปิดที่ตรวจสอบสิทธิ์แล้ว** — พิกัดจาก OpenStreetMap (Overpass API / Nominatim) และภาพอ้างอิงจาก Wikimedia Commons ที่ผ่านการคัดกรองใบอนุญาตแบบเปิด (CC0 / CC-BY / CC-BY-SA / Public Domain / GFDL) พร้อมแสดงเครดิตผู้สร้างและลิงก์ใบอนุญาตทุกภาพ
- **แผนที่ Leaflet + OpenStreetMap** — ปักหมุดทั้ง 3 อันดับ (และพิกัด EXIF หากมี) พร้อมปุ่มนำทาง Google Maps และ Attribution `© OpenStreetMap contributors`
- **History & Real Analytics Dashboard** — บันทึกประวัติการค้นหาใน `LocalStorage` และแสดงสถิติจริงทั้งหมด (ไม่มีตัวเลขสมมติ)

---

## เทคโนโลยีที่ใช้ (Technology Stack)

| ส่วนประกอบ | เทคโนโลยี |
| :--- | :--- |
| **Frontend** | React 19, Vite 8, Tailwind CSS v4, React Router v7, Lucide React |
| **Client-Side AI** | `@huggingface/transformers` v4, `Xenova/siglip-base-patch16-224` (ONNX `q8` 768-dim, WebGPU + WASM Fallback, Multi-Crop Averaging) |
| **Vector Search** | 768-dim L2-Normalized Embeddings, `int8` Quantized Multi-View + Centroid Index JSON, JavaScript Cosine Similarity |
| **Maps & Geo Data** | Leaflet, React-Leaflet, OpenStreetMap (Overpass API & Nominatim) |
| **Reference Media** | Wikimedia Commons MediaWiki API (Strict Open-License Verification) |
| **Storage (Prototype)** | Static JSON Dataset (`public/data/thailand-index.json`) + Browser `LocalStorage` (พร้อมต่อยอดสู่ Supabase PostgreSQL + pgvector) |
| **Hosting** | GitHub + Vercel Hobby (ฟรี 0 บาท) |

---

## โครงสร้างโปรเจกต์

```text
WhereInTH/
├── public/
│   ├── favicon.svg
│   └── data/
│       └── thailand-index.json        # ฐานข้อมูลสถานที่ + CLIP Embeddings (36 สถานที่, 144 ภาพ, ~394 KB)
├── scripts/
│   ├── collect-osm.mjs                # รวบรวมพิกัด & OSM ID จริงจาก OpenStreetMap + Wikipedia QID
│   ├── collect-wikimedia.mjs          # รวบรวมภาพอ้างอิงจาก Wikimedia Commons + ตรวจสอบ License
│   ├── build-index.mjs                # สร้าง CLIP Image & Text Embeddings และบีบอัด int8 JSON
│   ├── evaluate-accuracy.mjs          # ชุดทดสอบความแม่นยำ Top-1/Top-3, EXIF GPS และ OOD Rejection
│   └── data/
│       ├── osm-locations.json
│       ├── wikimedia-images.json
│       └── evaluation-report.json     # รายงานผลการทดสอบจริง
├── src/
│   ├── components/                    # Layout, Logo, ImageUploader, MapView, ResultCard, ModelStatusBadge
│   ├── context/AppContext.jsx         # จัดการสถานะ AI Pipeline, Dataset และ History
│   ├── pages/                         # HomePage, AnalysisPage, ResultsPage, HistoryPage, DashboardPage
│   ├── services/
│   │   ├── aiEngine.js                # CLIP ONNX Engine (WebGPU/WASM, Session Cache, Statuses)
│   │   ├── imageSearch.js             # Cosine Similarity & Multi-Signal Ranking Engine
│   │   ├── datasetLoader.js           # Lazy-load & decode int8 embeddings JSON
│   │   └── historyStorage.js          # LocalStorage history & Real Dashboard stats
│   └── utils/
│       ├── exifParser.js              # Zero-dependency JPEG EXIF GPS parser
│       ├── imageValidation.js         # ตรวจ MIME, Magic Bytes, ขนาดไฟล์, Blur/Sharpness, Resize
│       └── geoUtils.js                # Thailand BBox, Haversine distance, Google Maps URL
├── vercel.json                        # SPA rewrites และ Cache headers สำหรับ Vercel
└── vite.config.js
```

---

## วิธีติดตั้งและรันโปรเจกต์ (Local Development)

### ความต้องการเบื้องต้น
- **Node.js** เวอร์ชัน 18 ขึ้นไป (แนะนำ v20+)
- **npm** เวอร์ชัน 9 ขึ้นไป

### 1. ติดตั้ง Dependencies
```bash
npm install
```

### 2. รันเซิร์ฟเวอร์สำหรับพัฒนา
```bash
npm run dev
```
เปิดเบราว์เซอร์ไปที่ `http://localhost:5173` (รองรับทั้ง Desktop และ Mobile)

### 3. Build สำหรับ Production
```bash
npm run build
npm run preview
```

### 4. การอัปเดต/สร้างฐานข้อมูลสถานที่และ Embedding Index ใหม่ (Dataset Pipeline)
โปรเจกต์มีไฟล์ฐานข้อมูลที่สร้างเสร็จแล้วอยู่ที่ `public/data/thailand-index.json` แต่สามารถรันเก็บข้อมูลและสร้าง Index ใหม่ได้ทุกเมื่อด้วยคำสั่ง:

```bash
# ขั้นตอนที่ 1: รวบรวมข้อมูลสถานที่และพิกัดจาก OpenStreetMap
npm run data:osm

# ขั้นตอนที่ 2: รวบรวมและตรวจสอบใบอนุญาตภาพจาก Wikimedia Commons
npm run data:wikimedia

# ขั้นตอนที่ 3: ดาวน์โหลดภาพที่ผ่านสิทธิ์และสร้าง CLIP Image & Text Embeddings
npm run data:index

# หรือรันครบทั้ง 3 ขั้นตอนต่อเนื่อง
npm run data:all
```

### 5. รันชุดทดสอบความแม่นยำและ Edge Cases
```bash
npm run test:eval
```

---

## วิธี Deploy บน GitHub และ Vercel Hobby (งบ 0 บาท)

1. **สร้าง Repository บน GitHub และ Push โค้ด**
   ```bash
   git init
   git add .
   git commit -m "Initial commit: WhereInTH AI Visual Geolocation"
   git branch -M main
   git remote add origin https://github.com/<your-username>/WhereInTH.git
   git push -u origin main
   ```
   *(หมายเหตุ: `scripts/data/image-cache/` ถูกระบุไว้ใน `.gitignore` แล้ว เพื่อไม่ให้ commit ภาพต้นฉบับจำนวนมาก ส่วน `public/data/thailand-index.json` มีขนาดเพียง ~394 KB จึง Deploy เป็น Static Asset ได้ทันที)*

2. **Deploy บน Vercel Hobby**
   - ไปที่ [vercel.com](https://vercel.com) → **Add New Project** → เชื่อมต่อ GitHub Repository `WhereInTH`
   - ตั้งค่า Build Settings (Vercel ตรวจจับให้อัตโนมัติ):
     - **Framework Preset**: `Vite`
     - **Build Command**: `npm run build`
     - **Output Directory**: `dist`
   - กด **Deploy** (ไฟล์ `vercel.json` ในโปรเจกต์ตั้งค่า SPA Fallback Rewrite และ Cache Header สำหรับ `/data/` ไว้เรียบร้อยแล้ว)

3. **การตรวจสอบหลัง Deploy บน Production**
   - ทดสอบเปิดเว็บจากอุปกรณ์อื่น (เช่น มือถือหรือคอมพิวเตอร์เครื่องอื่นโดยไม่เปิดเครื่อง Developer)
   - อัปโหลดภาพที่ไม่มี GPS เพื่อตรวจสอบการโหลดโมเดล CLIP ONNX จาก Hugging Face Hub และการแสดงผลแผนที่ Leaflet

---

## รายงานผลการทดสอบความแม่นยำและประสิทธิภาพ (Phase 6 Evaluation)

ผลการทดสอบจริงจากสคริปต์ `scripts/evaluate-accuracy.mjs` (บันทึกไว้ใน `scripts/data/evaluation-report.json`) ด้วยวิธี **Leave-One-Out Cross-Validation** (นำภาพทดสอบออกจากฐานข้อมูลอ้างอิงก่อนค้นหาทุกครั้ง เพื่อไม่ให้ทดสอบภาพกับตัวเอง):

- **โมเดลที่ใช้**: `Xenova/siglip-base-patch16-224` (Quantized `q8` ONNX, 768-dim, Patch 16×16)
- **ขนาดฐานข้อมูลจริง**: **66 สถานที่ในประเทศไทย** (ครอบคลุมทั้ง 7 หมวดหมู่) / **477 ภาพอ้างอิงที่ผ่านการตรวจสอบสิทธิ์และคัดกรองความหลากหลายแล้ว** (ขนาด Index JSON: **1.57 MB** / ~450 KB gzipped)

### ผลการทดสอบ Unit & Edge-Case Tests

| กรณีทดสอบ | ผลลัพธ์ |
| :--- | :--- |
| ภาพที่มี EXIF GPS ในประเทศไทย (วัดอรุณฯ) | **PASS** — ระบุตำแหน่งตรงและจับคู่สถานที่ใกล้สุดได้ถูกต้อง |
| ภาพที่มี EXIF GPS นอกประเทศไทย (หอไอเฟล ปารีส) | **PASS** — แจ้งเตือน `outside_thailand` อย่างถูกต้อง |
| ภาพที่ไม่มี EXIF GPS | **PASS** — ส่งเข้าสู่ CLIP AI Pipeline อัตโนมัติ |
| กรณีฐานข้อมูลว่าง / ไม่พบไฟล์ Index | **PASS** — แสดงสถานะ `no_dataset` โดยไม่สร้างผลลัพธ์ปลอม |
| ภาพนอก Dataset (ภาพสีเทาล้วน / ภาพ Noise) | **PASS** — แจ้งเตือน `low_confidence` ไม่ยืนยันสถานที่ผิดพลาด |

### ความแม่นยำ Leave-One-Out Cross-Validation (475 Queries / 66 สถานที่)

| หมวดหมู่สถานที่ | จำนวนภาพทดสอบ | Top-1 Accuracy | Top-3 Accuracy |
| :--- | :---: | :---: | :---: |
| **น้ำตก (Waterfall)** | 29 | **100.0%** (29/29) | **100.0%** (29/29) |
| **สถานที่ทั่วไป (General)** | 22 | **95.5%** (21/22) | **100.0%** (22/22) |
| **อาคารและแลนด์มาร์ก (Landmark)** | 69 | **94.2%** (65/69) | **97.1%** (67/69) |
| **ถนนและชุมชน (Street)** | 46 | **91.3%** (42/46) | **100.0%** (46/46) |
| **ภูเขาและธรรมชาติ (Mountain)** | 73 | **63.0%** (46/73) | **84.9%** (62/73) |
| **ทะเลและชายหาด (Beach)** | 88 | **61.4%** (54/88) | **86.4%** (76/88) |
| **วัดและโบราณสถาน (Temple)** | 148 | **60.8%** (90/148) | **82.4%** (122/148) |
| **รวมทั้งหมด (Overall)** | **475** | **73.1%** (347/475) | **89.3%** (424/475) |

### ประสิทธิภาพเวลาประมวลผล (Measured Latency)
- **เวลาโหลดโมเดลจากแคช (ONNX `q8` Node/WASM)**: `~0.31 วินาที` *(การโหลดครั้งแรกบนเบราว์เซอร์ขึ้นกับความเร็วอินเทอร์เน็ตในการดาวน์โหลดไฟล์ ONNX ~93 MB)*
- **เวลาแปลงภาพเป็น 768-dim SigLIP Embedding (เฉลี่ยต่อภาพ)**: `~105 ms` (บน CPU/WASM บนเบราว์เซอร์ประมาณ 1–3 วินาที)
- **เวลาค้นหา Vector Similarity (477 ภาพ + 66 Centroids + 66 คำอธิบาย)**: `0.63 ms`

---

## รายการข้อจำกัดของ AI และแนวทางพัฒนาต่อ

1. **ข้อจำกัดด้านขอบเขตฐานข้อมูล (Closed-Set Reference Index)**
   - ระบบค้นหาสถานที่จากการเปรียบเทียบกับภาพอ้างอิงที่มีอยู่ในฐานข้อมูล (`36 สถานที่ / 144 ภาพ` ในเวอร์ชันต้นแบบ) หากภาพที่ผู้ใช้อัปโหลดเป็นสถานที่ที่ยังไม่มีในฐานข้อมูล ระบบจะไม่สามารถระบุพิกัดที่ถูกต้องได้ และจะแจ้งเตือน `low_confidence`
2. **สถานที่ธรรมชาติที่มีลักษณะคล้ายคลึงกันสูง**
   - น้ำตก (Top-1: 41.7%) ภูเขา หรือชายหาดหลายแห่งในประเทศไทยมีองค์ประกอบทางสายตาคล้ายกัน (หินปูน น้ำสีเขียว ป่าไม้) ทำให้โมเดลอาจสลับอันดับระหว่างสถานที่ลักษณะเดียวกัน เช่น อ่าวมาหยา กับ หาดไร่เลย์ หรือวัดในกรุงเทพฯ ที่มีสถาปัตยกรรมคล้ายกัน
3. **มุมมอง แสง และสภาพอากาศที่ต่างจากภาพอ้างอิง**
   - ภาพถ่ายกลางคืน ภาพระยะใกล้มาก (Close-up) ภาพที่มีบุคคลบังฉากหลัก หรือภาพที่เบลอ จะลดค่า Cosine Similarity ลงอย่างมีนัยสำคัญ
4. **การตีความค่า Cosine Similarity**
   - ค่า `Visual Cosine Similarity` ไม่ใช่ค่าความน่าจะเป็นที่สถานที่นั้นถูกต้อง ระบบจึงบังคับใช้เกณฑ์ร่วมระหว่าง Visual Similarity และ Cross-Modal Text Alignment เพื่อป้องกัน False Positive
5. **การโหลดโมเดลครั้งแรกบนอุปกรณ์มือถือ**
   - การใช้งานครั้งแรกเบราว์เซอร์ต้องดาวน์โหลดไฟล์โมเดล CLIP ONNX (~88 MB สำหรับ `q8`) ซึ่งอาจใช้เวลา 10–60 วินาทีขึ้นอยู่กับความเร็วอินเทอร์เน็ตและสเปกอุปกรณ์ แต่จะถูกแคชไว้ใช้ซ้ำในครั้งถัดไป
6. **แผนพัฒนาต่อ (Roadmap)**
   - ขยายฐานข้อมูลเป็นหลายร้อย–หลายพันสถานที่ทั่ว 77 จังหวัด พร้อมเชื่อมต่อ **Supabase PostgreSQL + `pgvector`**
   - เพิ่มระบบ Client-Side OCR (เช่น Tesseract.js) เพื่ออ่านป้ายชื่อสถานที่ภาษาไทย/อังกฤษจากภาพมาช่วยยืนยันผลลัพธ์
   - รองรับภาพมุมมองหลากหลายฤดูกาลและกลางคืนมากยิ่งขึ้นต่อสถานที่

---

## ลิขสิทธิ์และการอ้างอิงข้อมูล (Attribution)

- ข้อมูลแผนที่และพิกัดสถานที่: **© OpenStreetMap contributors** (ODbL)
- ภาพอ้างอิงทุกภาพ: **Wikimedia Commons** ภายใต้ใบอนุญาตแบบเปิดของเจ้าของผลงานแต่ละภาพ (แสดงเครดิตผู้สร้างและลิงก์ใบอนุญาตใต้ทุกผลลัพธ์)
- โมเดล AI: **CLIP ViT-B/32** (`Xenova/clip-vit-base-patch32`) ผ่าน `@huggingface/transformers`
