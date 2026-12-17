/**
 * Phase 4 (v3 — Expanded Coverage) — OpenStreetMap & Verified Metadata Collector for Thailand
 *
 * Covers 65 iconic Thailand locations across all 7 categories and 25+ provinces.
 * Resolves authentic Wikidata QIDs from English Wikipedia and verifies real WGS84
 * coordinates & OSM IDs via OpenStreetMap Overpass API / Nominatim (with retry &
 * multi-query fallback — never fabricates coordinates).
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_FILE = path.join(__dirname, 'data', 'osm-locations.json');

const USER_AGENT = 'WhereInTH-Hackathon-Collector/2.0 (https://github.com/whereinth; educational-open-source)';
const THAILAND_BBOX = '5.55,97.25,20.55,105.75';

const TARGET_PLACES = [
  // ==================== วัดและโบราณสถาน (temple) ====================
  {
    id: 'wat-arun',
    wikiTitle: 'Wat Arun',
    osmQueries: ['Wat Arun, Bangkok, Thailand'],
    province: 'กรุงเทพมหานคร',
    category: 'temple',
    name: 'Wat Arun',
    nameTh: 'วัดอรุณราชวรารามราชวรมหาวิหาร',
    descriptionPrompt: 'Wat Arun temple towering ornate white porcelain Khmer-style prang spire beside Chao Phraya River Bangkok Thailand',
  },
  {
    id: 'wat-phra-kaew',
    wikiTitle: 'Wat Phra Kaew',
    osmQueries: ['Wat Phra Kaew, Bangkok, Thailand'],
    province: 'กรุงเทพมหานคร',
    category: 'temple',
    name: 'Wat Phra Kaew (Grand Palace)',
    nameTh: 'วัดพระศรีรัตนศาสดาราม (วัดพระแก้ว)',
    descriptionPrompt: 'Wat Phra Kaew Grand Palace Bangkok glittering golden chedi ornate Thai tiered roofs guardian yaksha Thailand',
  },
  {
    id: 'wat-pho',
    wikiTitle: 'Wat Pho',
    osmQueries: ['Wat Pho, Bangkok, Thailand'],
    province: 'กรุงเทพมหานคร',
    category: 'temple',
    name: 'Wat Pho',
    nameTh: 'วัดพระเชตุพนวิมลมังคลาราม (วัดโพธิ์)',
    descriptionPrompt: 'Wat Pho colorful ceramic flower-tiled chedi stupas and giant golden Reclining Buddha temple Bangkok Thailand',
  },
  {
    id: 'wat-saket',
    wikiTitle: 'Wat Saket',
    osmQueries: ['Wat Saket, Bangkok, Thailand', 'Golden Mount, Bangkok, Thailand'],
    province: 'กรุงเทพมหานคร',
    category: 'temple',
    name: 'Wat Saket (The Golden Mount)',
    nameTh: 'วัดสระเกศราชวรมหาวิหาร (ภูเขาทอง)',
    descriptionPrompt: 'Wat Saket Golden Mount Phu Khao Thong golden chedi perched atop green hilltop temple Bangkok Thailand',
  },
  {
    id: 'wat-benchamabophit',
    wikiTitle: 'Wat Benchamabophit',
    osmQueries: ['Wat Benchamabophit, Bangkok, Thailand'],
    province: 'กรุงเทพมหานคร',
    category: 'temple',
    name: 'Wat Benchamabophit (Marble Temple)',
    nameTh: 'วัดเบญจมบพิตรดุสิตวนาราม',
    descriptionPrompt: 'Wat Benchamabophit Marble Temple white Carrara marble exterior and multi-tiered orange Thai roof Bangkok Thailand',
  },
  {
    id: 'wat-paknam',
    wikiTitle: 'Wat Paknam Bhasicharoen',
    osmQueries: ['Wat Paknam Phasi Charoen, Bangkok, Thailand', 'Wat Paknam, Bangkok, Thailand'],
    province: 'กรุงเทพมหานคร',
    category: 'temple',
    name: 'Wat Paknam Phasi Charoen',
    nameTh: 'วัดปากน้ำ ภาษีเจริญ',
    descriptionPrompt: 'Wat Paknam Phasi Charoen gigantic seated bronze golden Big Buddha statue and white stupa Bangkok Thailand',
  },
  {
    id: 'wat-rong-khun',
    wikiTitle: 'Wat Rong Khun',
    osmQueries: ['Wat Rong Khun, Chiang Rai, Thailand'],
    province: 'เชียงราย',
    category: 'temple',
    name: 'Wat Rong Khun (White Temple)',
    nameTh: 'วัดร่องขุ่น',
    descriptionPrompt: 'Wat Rong Khun White Temple all-white ornate mirrored intricate contemporary Thai temple pond Chiang Rai Thailand',
  },
  {
    id: 'wat-rong-suea-ten',
    wikiTitle: 'Wat Rong Suea Ten',
    osmQueries: ['Wat Rong Suea Ten, Chiang Rai, Thailand', 'Blue Temple, Chiang Rai, Thailand'],
    province: 'เชียงราย',
    category: 'temple',
    name: 'Wat Rong Suea Ten (Blue Temple)',
    nameTh: 'วัดร่องเสือเต้น (วัดสีน้ำเงิน)',
    descriptionPrompt: 'Wat Rong Suea Ten Blue Temple vivid sapphire blue and gold Thai Buddhist temple dragon nagas Chiang Rai Thailand',
  },
  {
    id: 'wat-phra-that-doi-suthep',
    wikiTitle: 'Wat Phra That Doi Suthep',
    osmQueries: ['Wat Phra That Doi Suthep, Thailand', 'Doi Suthep Temple, Chiang Mai, Thailand'],
    province: 'เชียงใหม่',
    category: 'temple',
    name: 'Wat Phra That Doi Suthep',
    nameTh: 'วัดพระธาตุดอยสุเทพราชวรวิหาร',
    descriptionPrompt: 'Wat Phra That Doi Suthep gleaming golden Lanna stupa chedi golden umbrellas hilltop temple Chiang Mai Thailand',
  },
  {
    id: 'wat-chedi-luang',
    wikiTitle: 'Wat Chedi Luang',
    osmQueries: ['Wat Chedi Luang, Chiang Mai, Thailand'],
    province: 'เชียงใหม่',
    category: 'temple',
    name: 'Wat Chedi Luang',
    nameTh: 'วัดเจดีย์หลวงวรวิหาร',
    descriptionPrompt: 'Wat Chedi Luang massive ancient ruined brick Lanna pagoda stupa stone elephants Chiang Mai Thailand',
  },
  {
    id: 'wat-phra-singh',
    wikiTitle: 'Wat Phra Singh',
    osmQueries: ['Wat Phra Singh, Chiang Mai, Thailand'],
    province: 'เชียงใหม่',
    category: 'temple',
    name: 'Wat Phra Singh',
    nameTh: 'วัดพระสิงห์วรมหาวิหาร',
    descriptionPrompt: 'Wat Phra Singh classic northern Lanna wooden golden viharn temple roofs Chiang Mai Thailand',
  },
  {
    id: 'wat-chaiwatthanaram',
    wikiTitle: 'Wat Chaiwatthanaram',
    osmQueries: ['Wat Chaiwatthanaram, Thailand', 'วัดไชยวัฒนาราม'],
    province: 'พระนครศรีอยุธยา',
    category: 'temple',
    name: 'Wat Chaiwatthanaram',
    nameTh: 'วัดไชยวัฒนาราม',
    descriptionPrompt: 'Wat Chaiwatthanaram dramatic row of ancient red brick Khmer-style prang towers beside river Ayutthaya Thailand',
  },
  {
    id: 'wat-mahathat-ayutthaya',
    wikiTitle: 'Wat Mahathat, Ayutthaya',
    osmQueries: ['Wat Mahathat, Ayutthaya, Thailand'],
    province: 'พระนครศรีอยุธยา',
    category: 'temple',
    name: 'Wat Mahathat Ayutthaya',
    nameTh: 'วัดมหาธาตุ พระนครศรีอยุธยา',
    descriptionPrompt: 'Wat Mahathat Ayutthaya sandstone Buddha head entwined in banyan tree roots ancient brick ruins Thailand',
  },
  {
    id: 'wat-yai-chai-mongkhon',
    wikiTitle: 'Wat Yai Chai Mongkhon',
    osmQueries: ['Wat Yai Chai Mongkhon, Ayutthaya, Thailand', 'วัดใหญ่ชัยมงคล'],
    province: 'พระนครศรีอยุธยา',
    category: 'temple',
    name: 'Wat Yai Chai Mongkhon',
    nameTh: 'วัดใหญ่ชัยมงคล',
    descriptionPrompt: 'Wat Yai Chai Mongkhon tall bell-shaped brick chedi surrounded by rows of yellow-robed seated Buddha statues Ayutthaya Thailand',
  },
  {
    id: 'sukhothai-historical-park',
    wikiTitle: 'Sukhothai Historical Park',
    osmQueries: ['Sukhothai Historical Park, Thailand'],
    province: 'สุโขทัย',
    category: 'temple',
    name: 'Sukhothai Historical Park',
    nameTh: 'อุทยานประวัติศาสตร์สุโขทัย',
    descriptionPrompt: 'Sukhothai Historical Park Wat Mahathat ancient seated Buddha statue brick columns lotus pond stupas Thailand',
  },
  {
    id: 'phanom-rung',
    wikiTitle: 'Phanom Rung Historical Park',
    osmQueries: ['Phanom Rung, Buriram, Thailand'],
    province: 'บุรีรัมย์',
    category: 'temple',
    name: 'Phanom Rung Historical Park',
    nameTh: 'อุทยานประวัติศาสตร์พนมรุ้ง',
    descriptionPrompt: 'Phanom Rung ancient pink sandstone Khmer temple sanctuary naga bridge stairway Buriram Thailand',
  },
  {
    id: 'phimai-historical-park',
    wikiTitle: 'Phimai Historical Park',
    osmQueries: ['Phimai Historical Park, Thailand', 'ปราสาทหินพิมาย'],
    province: 'นครราชสีมา',
    category: 'temple',
    name: 'Phimai Historical Park',
    nameTh: 'อุทยานประวัติศาสตร์พิมาย',
    descriptionPrompt: 'Phimai Historical Park white sandstone Khmer central prang tower courtyard Nakhon Ratchasima Thailand',
  },
  {
    id: 'wat-pha-sorn-kaew',
    wikiTitle: 'Wat Phra That Pha Sorn Kaew',
    osmQueries: ['Wat Phra That Pha Sorn Kaew, Thailand', 'วัดพระธาตุผาซ่อนแก้ว'],
    province: 'เพชรบูรณ์',
    category: 'temple',
    name: 'Wat Phra That Pha Sorn Kaew',
    nameTh: 'วัดพระธาตุผาซ่อนแก้ว',
    descriptionPrompt: 'Wat Phra That Pha Sorn Kaew five nested giant white seated Buddha statues mosaic pagoda mountain backdrop Khao Kho Phetchabun Thailand',
  },
  {
    id: 'wat-chalong',
    wikiTitle: 'Wat Chalong',
    osmQueries: ['Wat Chalong, Phuket, Thailand', 'วัดไชยธาราราม ภูเก็ต'],
    province: 'ภูเก็ต',
    category: 'temple',
    name: 'Wat Chalong',
    nameTh: 'วัดฉลอง (วัดไชยธาราราม)',
    descriptionPrompt: 'Wat Chalong Phuket white and red ornate Thai Buddhist grand pagoda chedi temple complex Thailand',
  },
  {
    id: 'phra-pathommachedi',
    wikiTitle: 'Phra Pathommachedi',
    osmQueries: ['Phra Pathommachedi, Nakhon Pathom, Thailand', 'องค์พระปฐมเจดีย์'],
    province: 'นครปฐม',
    category: 'temple',
    name: 'Phra Pathommachedi',
    nameTh: 'องค์พระปฐมเจดีย์',
    descriptionPrompt: 'Phra Pathommachedi gigantic orange-brown glazed tile bell-shaped stupa chedi Nakhon Pathom Thailand',
  },
  {
    id: 'wat-phra-that-phanom',
    wikiTitle: 'Wat Phra That Phanom',
    osmQueries: ['Wat Phra That Phanom, Thailand', 'วัดพระธาตุพนม'],
    province: 'นครพนม',
    category: 'temple',
    name: 'Wat Phra That Phanom',
    nameTh: 'วัดพระธาตุพนมวรมหาวิหาร',
    descriptionPrompt: 'Wat Phra That Phanom tall square white and gold Lao-style lotus-bud stupa chedi Nakhon Phanom Thailand',
  },

  // ==================== ภูเขาและธรรมชาติ (mountain) ====================
  {
    id: 'doi-inthanon',
    wikiTitle: 'Doi Inthanon',
    osmQueries: ['Doi Inthanon, Chiang Mai, Thailand'],
    province: 'เชียงใหม่',
    category: 'mountain',
    name: 'Doi Inthanon',
    nameTh: 'ดอยอินทนนท์',
    descriptionPrompt: 'Doi Inthanon highest mountain Thailand twin royal pagodas Phra Mahathat Naphamethanidon landscaped gardens misty ridge Chiang Mai',
  },
  {
    id: 'phu-chi-fa',
    wikiTitle: 'Phu Chi Fa',
    osmQueries: ['Phu Chi Fa, Chiang Rai, Thailand'],
    province: 'เชียงราย',
    category: 'mountain',
    name: 'Phu Chi Fa',
    nameTh: 'ภูชี้ฟ้า',
    descriptionPrompt: 'Phu Chi Fa dramatic pointed grassy mountain cliff overhanging sea of white mist clouds sunrise Chiang Rai Thailand',
  },
  {
    id: 'doi-chiang-dao',
    wikiTitle: 'Doi Chiang Dao',
    osmQueries: ['Doi Chiang Dao, Chiang Mai, Thailand'],
    province: 'เชียงใหม่',
    category: 'mountain',
    name: 'Doi Chiang Dao',
    nameTh: 'ดอยหลวงเชียงดาว',
    descriptionPrompt: 'Doi Chiang Dao towering jagged steep limestone mountain peaks above green valley clouds Chiang Mai Thailand',
  },
  {
    id: 'doi-ang-khang',
    wikiTitle: 'Doi Ang Khang',
    osmQueries: ['Doi Ang Khang, Chiang Mai, Thailand', 'ดอยอ่างขาง'],
    province: 'เชียงใหม่',
    category: 'mountain',
    name: 'Doi Ang Khang',
    nameTh: 'ดอยอ่างขาง',
    descriptionPrompt: 'Doi Ang Khang misty northern highland tea plantation terraces cherry blossoms mountain ridges Chiang Mai Thailand',
  },
  {
    id: 'khao-sok',
    wikiTitle: 'Khao Sok National Park',
    osmQueries: ['Khao Sok National Park, Surat Thani, Thailand'],
    province: 'สุราษฎร์ธานี',
    category: 'mountain',
    name: 'Khao Sok National Park (Cheow Lan Lake)',
    nameTh: 'อุทยานแห่งชาติเขาสก (เขื่อนเชี่ยวหลาน)',
    descriptionPrompt: 'Khao Sok Cheow Lan Lake emerald green lake towering jagged limestone karst mountains floating raft bungalows rainforest Thailand',
  },
  {
    id: 'phu-kradueng',
    wikiTitle: 'Phu Kradueng National Park',
    osmQueries: ['Phu Kradueng National Park, Loei, Thailand'],
    province: 'เลย',
    category: 'mountain',
    name: 'Phu Kradueng National Park',
    nameTh: 'อุทยานแห่งชาติภูกระดึง',
    descriptionPrompt: 'Phu Kradueng sandstone cliff plateau Pha Lom Sak overhanging rock pine tree sunrise cliff Loei Thailand',
  },
  {
    id: 'phu-thap-boek',
    wikiTitle: 'Phu Thap Boek',
    osmQueries: ['Phu Thap Boek, Phetchabun, Thailand', 'ภูทับเบิก'],
    province: 'เพชรบูรณ์',
    category: 'mountain',
    name: 'Phu Thap Boek',
    nameTh: 'ภูทับเบิก',
    descriptionPrompt: 'Phu Thap Boek winding mountain road green cabbage fields sea of fog clouds Phetchabun Thailand',
  },
  {
    id: 'khao-yai',
    wikiTitle: 'Khao Yai National Park',
    osmQueries: ['Khao Yai National Park, Thailand'],
    province: 'นครราชสีมา',
    category: 'mountain',
    name: 'Khao Yai National Park',
    nameTh: 'อุทยานแห่งชาติเขาใหญ่',
    descriptionPrompt: 'Khao Yai National Park lush green tropical rainforest mountains scenic cliff viewpoint Thailand',
  },
  {
    id: 'pai-canyon',
    wikiTitle: 'Pai, Thailand',
    osmQueries: ['Pai Canyon, Mae Hong Son, Thailand', 'กองแลน ปาย'],
    province: 'แม่ฮ่องสอน',
    category: 'mountain',
    name: 'Pai Canyon (Kong Lan)',
    nameTh: 'ปายแคนยอน (กองแลน)',
    commonsCategoryOverride: 'Category:Pai Canyon',
    descriptionPrompt: 'Pai Canyon Kong Lan narrow red-orange eroded sandstone ridges steep drop-offs green hills Mae Hong Son Thailand',
  },
  {
    id: 'pang-ung',
    wikiTitle: 'Pang Ung',
    osmQueries: ['Pang Ung, Mae Hong Son, Thailand', 'ปางอุ๋ง'],
    province: 'แม่ฮ่องสอน',
    category: 'mountain',
    name: 'Pang Ung',
    nameTh: 'ปางอุ๋ง',
    commonsCategoryOverride: 'Category:Pang Ung',
    descriptionPrompt: 'Pang Ung serene mountain lake morning mist over water tall pine trees bamboo rafts Mae Hong Son Thailand',
  },

  // ==================== ทะเลและชายหาด (beach) ====================
  {
    id: 'ko-phi-phi-le',
    wikiTitle: 'Ko Phi Phi Le',
    osmQueries: ['Ko Phi Phi Le, Krabi, Thailand'],
    province: 'กระบี่',
    category: 'beach',
    name: 'Maya Bay (Ko Phi Phi Le)',
    nameTh: 'อ่าวมาหยา เกาะพีพีเล',
    descriptionPrompt: 'Maya Bay Ko Phi Phi Le turquoise blue bay white sand beach enclosed by vertical limestone karst cliffs longtail boats Krabi Thailand',
  },
  {
    id: 'railay-beach',
    wikiTitle: 'Railay Beach',
    osmQueries: ['Railay Beach, Krabi, Thailand'],
    province: 'กระบี่',
    category: 'beach',
    name: 'Railay Beach',
    nameTh: 'หาดไร่เลย์',
    descriptionPrompt: 'Railay Beach Krabi wooden longtail boats white sand beach towering sheer limestone cliffs turquoise water Thailand',
  },
  {
    id: 'ko-tapu',
    wikiTitle: 'Khao Phing Kan',
    osmQueries: ['Khao Phing Kan, Phang Nga, Thailand'],
    province: 'พังงา',
    category: 'beach',
    name: 'Ko Tapu / Khao Phing Kan (James Bond Island)',
    nameTh: 'เขาตาปู - เขาพิงกัน อ่าวพังงา',
    descriptionPrompt: 'Ko Tapu James Bond Island tall thin nail-shaped vertical limestone rock pillar rising from emerald green Phang Nga Bay Thailand',
  },
  {
    id: 'similan-islands',
    wikiTitle: 'Similan Islands',
    osmQueries: ['Mu Ko Similan National Park, Thailand', 'Ko Similan, Phang Nga, Thailand'],
    province: 'พังงา',
    category: 'beach',
    name: 'Similan Islands',
    nameTh: 'หมู่เกาะสิมิลัน',
    descriptionPrompt: 'Similan Islands crystal clear electric blue Andaman sea white sand beach huge rounded granite boulders Sail Rock Thailand',
  },
  {
    id: 'patong-beach',
    wikiTitle: 'Patong',
    osmQueries: ['Patong Beach, Phuket, Thailand'],
    province: 'ภูเก็ต',
    category: 'beach',
    name: 'Patong Beach',
    nameTh: 'หาดป่าตอง',
    descriptionPrompt: 'Patong Beach Phuket wide sandy curved bay Andaman Sea beach umbrellas palm trees coastal hills Thailand',
  },
  {
    id: 'promthep-cape',
    wikiTitle: 'Phromthep Cape',
    osmQueries: ['Promthep Cape, Phuket, Thailand', 'แหลมพรหมเทพ'],
    province: 'ภูเก็ต',
    category: 'beach',
    name: 'Promthep Cape',
    nameTh: 'แหลมพรหมเทพ',
    commonsCategoryOverride: 'Category:Promthep Cape',
    descriptionPrompt: 'Promthep Cape Phuket dramatic palm-dotted rocky headland jutting into golden sunset Andaman Sea Thailand',
  },
  {
    id: 'ko-nang-yuan',
    wikiTitle: 'Ko Tao',
    osmQueries: ['Ko Nang Yuan, Surat Thani, Thailand'],
    province: 'สุราษฎร์ธานี',
    category: 'beach',
    name: 'Ko Nang Yuan',
    nameTh: 'เกาะนางยวน',
    commonsCategoryOverride: 'Category:Ko Nang Yuan',
    descriptionPrompt: 'Ko Nang Yuan three small forested islands connected by white sandbar turquoise crystal clear Gulf of Thailand viewpoint',
  },
  {
    id: 'ko-samui',
    wikiTitle: 'Ko Samui',
    osmQueries: ['Chaweng Beach, Ko Samui, Thailand', 'Ko Samui, Thailand'],
    province: 'สุราษฎร์ธานี',
    category: 'beach',
    name: 'Ko Samui',
    nameTh: 'เกาะสมุย',
    descriptionPrompt: 'Ko Samui tropical coconut palm white sand beach turquoise sea coastal granite rocks Thailand',
  },
  {
    id: 'ko-lipe',
    wikiTitle: 'Ko Lipe',
    osmQueries: ['Ko Lipe, Satun, Thailand', 'เกาะหลีเป๊ะ'],
    province: 'สตูล',
    category: 'beach',
    name: 'Ko Lipe',
    nameTh: 'เกาะหลีเป๊ะ',
    descriptionPrompt: 'Ko Lipe powdery white sand beach glowing turquoise clear shallow sea anchored longtail boats Satun Thailand',
  },
  {
    id: 'ko-larn',
    wikiTitle: 'Ko Lan',
    osmQueries: ['Ko Lan, Chonburi, Thailand', 'เกาะล้าน'],
    province: 'ชลบุรี',
    category: 'beach',
    name: 'Ko Larn (Coral Island)',
    nameTh: 'เกาะล้าน',
    descriptionPrompt: 'Ko Larn Pattaya turquoise bay white sand beach speedboats green island hills Chonburi Thailand',
  },
  {
    id: 'pattaya-beach',
    wikiTitle: 'Pattaya',
    osmQueries: ['Pattaya Beach, Chonburi, Thailand'],
    province: 'ชลบุรี',
    category: 'beach',
    name: 'Pattaya Bay & Beach',
    nameTh: 'อ่าวพัทยา - หาดพัทยา',
    commonsCategoryOverride: 'Category:Pattaya Beach',
    descriptionPrompt: 'Pattaya Bay curved sandy coastline beachfront high-rise skyline city sign bay view Chonburi Thailand',
  },
  {
    id: 'hua-hin-beach',
    wikiTitle: 'Hua Hin',
    osmQueries: ['Hua Hin Beach, Prachuap Khiri Khan, Thailand'],
    province: 'ประจวบคีรีขันธ์',
    category: 'beach',
    name: 'Hua Hin Beach',
    nameTh: 'หาดหัวหิน',
    commonsCategoryOverride: 'Category:Hua Hin Beach',
    descriptionPrompt: 'Hua Hin long flat white sand beach Gulf of Thailand seaside rocks Khao Takiab hill Prachuap Khiri Khan Thailand',
  },

  // ==================== น้ำตก (waterfall) ====================
  {
    id: 'erawan-waterfall',
    wikiTitle: 'Erawan National Park',
    osmQueries: ['Erawan Waterfall, Kanchanaburi, Thailand'],
    province: 'กาญจนบุรี',
    category: 'waterfall',
    name: 'Erawan Waterfall',
    nameTh: 'น้ำตกเอราวัณ',
    commonsCategoryOverride: 'Category:Erawan Falls',
    descriptionPrompt: 'Erawan Waterfall 7-tiered travertine limestone waterfall vivid turquoise emerald pools tropical jungle Kanchanaburi Thailand',
  },
  {
    id: 'thi-lo-su-waterfall',
    wikiTitle: 'Thi Lo Su Waterfall',
    osmQueries: ['Thi Lo Su Waterfall, Tak, Thailand'],
    province: 'ตาก',
    category: 'waterfall',
    name: 'Thi Lo Su Waterfall',
    nameTh: 'น้ำตกทีลอซู',
    descriptionPrompt: 'Thi Lo Su gigantic wide multi-stream waterfall cascading down tall mossy green limestone cliffs Tak Thailand',
  },
  {
    id: 'wachirathan-waterfall',
    wikiTitle: 'Wachirathan Waterfall',
    osmQueries: ['Wachirathan Waterfall, Chiang Mai, Thailand'],
    province: 'เชียงใหม่',
    category: 'waterfall',
    name: 'Wachirathan Waterfall',
    nameTh: 'น้ำตกวชิรธาร',
    descriptionPrompt: 'Wachirathan Waterfall powerful crashing white waterfall granite rock cliff spray mist Doi Inthanon Chiang Mai Thailand',
  },
  {
    id: 'mae-ya-waterfall',
    wikiTitle: 'Mae Ya Waterfall',
    osmQueries: ['Mae Ya Waterfall, Chiang Mai, Thailand', 'น้ำตกแม่ยะ'],
    province: 'เชียงใหม่',
    category: 'waterfall',
    name: 'Mae Ya Waterfall',
    nameTh: 'น้ำตกแม่ยะ',
    commonsCategoryOverride: 'Category:Mae Ya Waterfall',
    descriptionPrompt: 'Mae Ya Waterfall tall broad fan-shaped tiered cascade flowing over stepped rock ledges Doi Inthanon Chiang Mai Thailand',
  },
  {
    id: 'haew-narok-waterfall',
    wikiTitle: 'Haew Narok Waterfall',
    osmQueries: ['Haew Narok Waterfall, Thailand', 'น้ำตกเหวนรก'],
    province: 'นครนายก',
    category: 'waterfall',
    name: 'Haew Narok Waterfall',
    nameTh: 'น้ำตกเหวนรก',
    commonsCategoryOverride: 'Category:Haew Narok Waterfall',
    descriptionPrompt: 'Haew Narok steep tall vertical jungle waterfall plunging down dark rocky gorge Khao Yai Thailand',
  },

  // ==================== ถนนและชุมชน (street) ====================
  {
    id: 'yaowarat-road',
    wikiTitle: 'Yaowarat Road',
    osmQueries: ['Yaowarat Road, Bangkok, Thailand'],
    province: 'กรุงเทพมหานคร',
    category: 'street',
    name: 'Yaowarat Road (Bangkok Chinatown)',
    nameTh: 'ถนนเยาวราช',
    descriptionPrompt: 'Yaowarat Road bustling Bangkok Chinatown street glowing colorful Thai and Chinese neon signs night street food Thailand',
  },
  {
    id: 'khaosan-road',
    wikiTitle: 'Khaosan Road',
    osmQueries: ['Khao San Road, Bangkok, Thailand'],
    province: 'กรุงเทพมหานคร',
    category: 'street',
    name: 'Khaosan Road',
    nameTh: 'ถนนข้าวสาร',
    descriptionPrompt: 'Khaosan Road lively pedestrian tourist street bright neon signs bars street stalls Bangkok Thailand',
  },
  {
    id: 'damnoen-saduak',
    wikiTitle: 'Damnoen Saduak Floating Market',
    osmQueries: ['Damnoen Saduak Floating Market, Ratchaburi, Thailand'],
    province: 'ราชบุรี',
    category: 'street',
    name: 'Damnoen Saduak Floating Market',
    nameTh: 'ตลาดน้ำดำเนินสะดวก',
    descriptionPrompt: 'Damnoen Saduak Floating Market crowded wooden canal boats filled with tropical fruits vendors wearing conical hats Ratchaburi Thailand',
  },
  {
    id: 'maeklong-railway-market',
    wikiTitle: 'Maeklong Railway Market',
    osmQueries: ['Maeklong Railway Market, Samut Songkhram, Thailand', 'ตลาดร่มหุบ'],
    province: 'สมุทรสงคราม',
    category: 'street',
    name: 'Maeklong Railway Market',
    nameTh: 'ตลาดร่มหุบ (สถานีรถไฟแม่กลอง)',
    descriptionPrompt: 'Maeklong Railway Market yellow-striped Thai train passing narrowly through crowded market stalls awnings on railway tracks Thailand',
  },
  {
    id: 'chatuchak-market',
    wikiTitle: 'Chatuchak Weekend Market',
    osmQueries: ['Chatuchak Weekend Market, Bangkok, Thailand'],
    province: 'กรุงเทพมหานคร',
    category: 'street',
    name: 'Chatuchak Weekend Market',
    nameTh: 'ตลาดนัดจตุจักร',
    descriptionPrompt: 'Chatuchak Weekend Market bustling outdoor Bangkok market clock tower rows of colorful stall roofs Thailand',
  },
  {
    id: 'phuket-old-town',
    wikiTitle: 'Thalang Road',
    osmQueries: ['Thalang Road, Phuket, Thailand'],
    province: 'ภูเก็ต',
    category: 'street',
    name: 'Thalang Road (Phuket Old Town)',
    nameTh: 'ถนนถลาง ย่านเมืองเก่าภูเก็ต',
    commonsCategoryOverride: 'Category:Thalang Road',
    descriptionPrompt: 'Thalang Road Phuket Old Town colorful pastel Sino-Portuguese two-story shophouses arched walkways wooden shutters Thailand',
  },
  {
    id: 'tha-phae-gate',
    wikiTitle: 'Tha Phae Gate',
    osmQueries: ['Tha Phae Gate, Chiang Mai, Thailand'],
    province: 'เชียงใหม่',
    category: 'street',
    name: 'Tha Phae Gate',
    nameTh: 'ประตูท่าแพ',
    descriptionPrompt: 'Tha Phae Gate historic red brick ancient city wall gate and wide brick square pigeons Chiang Mai Thailand',
  },

  // ==================== อาคารและแลนด์มาร์ก (landmark) ====================
  {
    id: 'democracy-monument',
    wikiTitle: 'Democracy Monument',
    osmQueries: ['Democracy Monument, Bangkok, Thailand'],
    province: 'กรุงเทพมหานคร',
    category: 'landmark',
    name: 'Democracy Monument',
    nameTh: 'อนุสาวรีย์ประชาธิปไตย',
    descriptionPrompt: 'Democracy Monument four white curved wing-like pillars surrounding golden turret traffic roundabout Ratchadamnoen Bangkok Thailand',
  },
  {
    id: 'victory-monument',
    wikiTitle: 'Victory Monument (Bangkok)',
    osmQueries: ['Victory Monument, Bangkok, Thailand'],
    province: 'กรุงเทพมหานคร',
    category: 'landmark',
    name: 'Victory Monument',
    nameTh: 'อนุสาวรีย์ชัยสมรภูมิ',
    descriptionPrompt: 'Victory Monument tall central white obelisk bayonet roundabout BTS Skytrain elevated walkway Bangkok Thailand',
  },
  {
    id: 'giant-swing',
    wikiTitle: 'Giant Swing',
    osmQueries: ['Giant Swing, Bangkok, Thailand'],
    province: 'กรุงเทพมหานคร',
    category: 'landmark',
    name: 'Giant Swing (Sao Chingcha)',
    nameTh: 'เสาชิงช้า',
    descriptionPrompt: 'Giant Swing Sao Chingcha towering bright red teak wood pillars ornamental archway plaza Bangkok Thailand',
  },
  {
    id: 'mahanakhon',
    wikiTitle: 'King Power MahaNakhon',
    osmQueries: ['King Power Mahanakhon, Bangkok, Thailand'],
    province: 'กรุงเทพมหานคร',
    category: 'landmark',
    name: 'King Power Mahanakhon',
    nameTh: 'คิง เพาเวอร์ มหานคร',
    descriptionPrompt: 'King Power Mahanakhon iconic glass supertall skyscraper with distinctive pixelated spiral ribbon cutout facade Bangkok Thailand',
  },
  {
    id: 'baiyoke-tower-ii',
    wikiTitle: 'Baiyoke Tower II',
    osmQueries: ['Baiyoke Tower II, Bangkok, Thailand'],
    province: 'กรุงเทพมหานคร',
    category: 'landmark',
    name: 'Baiyoke Tower II',
    nameTh: 'อาคารใบหยก 2',
    descriptionPrompt: 'Baiyoke Tower II tall beige skyscraper with stacked stepped tiers red antenna spire Bangkok Thailand',
  },
  {
    id: 'iconsiam',
    wikiTitle: 'Iconsiam',
    osmQueries: ['ICONSIAM, Bangkok, Thailand'],
    province: 'กรุงเทพมหานคร',
    category: 'landmark',
    name: 'ICONSIAM',
    nameTh: 'ไอคอนสยาม',
    descriptionPrompt: 'ICONSIAM luxury glass folded-facade waterfront mall illuminated along Chao Phraya River Bangkok Thailand',
  },
  {
    id: 'rama-viii-bridge',
    wikiTitle: 'Rama VIII Bridge',
    osmQueries: ['Rama VIII Bridge, Bangkok, Thailand'],
    province: 'กรุงเทพมหานคร',
    category: 'landmark',
    name: 'Rama VIII Bridge',
    nameTh: 'สะพานพระราม 8',
    descriptionPrompt: 'Rama VIII Bridge asymmetrical single golden Y-shaped pylon fan of golden cables spanning Chao Phraya River Bangkok Thailand',
  },
  {
    id: 'bhumibol-bridge',
    wikiTitle: 'Bhumibol Bridge',
    osmQueries: ['Bhumibol Bridge, Bangkok, Thailand', 'สะพานภูมิพล'],
    province: 'สมุทรปราการ',
    category: 'landmark',
    name: 'Bhumibol Bridge',
    nameTh: 'สะพานภูมิพล',
    descriptionPrompt: 'Bhumibol Bridge twin tall diamond-shaped cable-stayed bridge pylons curving highway over Chao Phraya River Thailand',
  },
  {
    id: 'sanctuary-of-truth',
    wikiTitle: 'Sanctuary of Truth',
    osmQueries: ['Sanctuary of Truth, Pattaya, Thailand'],
    province: 'ชลบุรี',
    category: 'landmark',
    name: 'Sanctuary of Truth',
    nameTh: 'ปราสาทสัจธรรม',
    descriptionPrompt: 'Sanctuary of Truth colossal intricately hand-carved dark wooden temple spires towering by the ocean Pattaya Chonburi Thailand',
  },
  {
    id: 'river-kwai-bridge',
    wikiTitle: 'Bridge over the River Kwai',
    osmQueries: ['River Kwai Bridge, Kanchanaburi, Thailand'],
    province: 'กาญจนบุรี',
    category: 'landmark',
    name: 'Bridge over the River Kwai',
    nameTh: 'สะพานข้ามแม่น้ำแคว',
    commonsCategoryOverride: 'Category:Bridge over the River Kwai',
    descriptionPrompt: 'Bridge over the River Kwai historic curved black steel truss railway bridge arches crossing wide river Kanchanaburi Thailand',
  },
  {
    id: 'phuket-big-buddha',
    wikiTitle: 'Phuket Big Buddha',
    osmQueries: ['Big Buddha, Phuket, Thailand', 'พระพุทธมิ่งมงคลเอกนาคคีรี'],
    province: 'ภูเก็ต',
    category: 'landmark',
    name: 'Phuket Big Buddha',
    nameTh: 'พระใหญ่เมืองภูเก็ต',
    descriptionPrompt: 'Phuket Big Buddha massive white Burmese marble seated Buddha statue atop Nakkerd Hill overlooking sea Phuket Thailand',
  },

  // ==================== สถานที่ทั่วไป (general) ====================
  {
    id: 'lumphini-park',
    wikiTitle: 'Lumphini Park',
    osmQueries: ['Lumphini Park, Bangkok, Thailand'],
    province: 'กรุงเทพมหานคร',
    category: 'general',
    name: 'Lumphini Park',
    nameTh: 'สวนลุมพินี',
    descriptionPrompt: 'Lumphini Park green urban lake park swan paddle boats lush trees Bangkok skyline skyscrapers Thailand',
  },
  {
    id: 'sam-phan-bok',
    wikiTitle: 'Sam Phan Bok',
    osmQueries: ['Sam Phan Bok, Ubon Ratchathani, Thailand'],
    province: 'อุบลราชธานี',
    category: 'general',
    name: 'Sam Phan Bok',
    nameTh: 'สามพันโบก',
    descriptionPrompt: 'Sam Phan Bok sculpted wavy sandstone rock canyon water potholes along Mekong River Ubon Ratchathani Thailand',
  },
  {
    id: 'hua-hin-railway-station',
    wikiTitle: 'Hua Hin railway station',
    osmQueries: ['Hua Hin railway station, Thailand', 'สถานีรถไฟหัวหิน'],
    province: 'ประจวบคีรีขันธ์',
    category: 'general',
    name: 'Hua Hin Railway Station',
    nameTh: 'สถานีรถไฟหัวหิน',
    descriptionPrompt: 'Hua Hin Railway Station historic red-and-cream Victorian Thai wooden royal pavilion train station Thailand',
  },
];

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function resolveWikipediaQids(places) {
  const map = new Map();
  const titles = places.map((p) => p.wikiTitle);

  for (let i = 0; i < titles.length; i += 40) {
    const batch = titles.slice(i, i + 40).join('|');
    const url = `https://en.wikipedia.org/w/api.php?action=query&redirects=1&prop=pageprops&ppprop=wikibase_item&format=json&titles=${encodeURIComponent(batch)}`;
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
    if (!res.ok) throw new Error(`Wikipedia API HTTP ${res.status}`);
    const data = await res.json();

    const normMap = new Map((data.query?.normalized || []).map((n) => [n.from, n.to]));
    const redirMap = new Map((data.query?.redirects || []).map((r) => [r.from, r.to]));
    const pagesByTitle = new Map(
      Object.values(data.query?.pages || {}).map((pg) => [pg.title, pg])
    );

    for (const orig of titles.slice(i, i + 40)) {
      let cur = normMap.get(orig) || orig;
      if (redirMap.has(cur)) cur = redirMap.get(cur);
      const pg = pagesByTitle.get(cur);
      if (pg?.pageprops?.wikibase_item) {
        map.set(orig, pg.pageprops.wikibase_item);
      }
    }
    await sleep(300);
  }
  return map;
}

async function lookupOsmNominatim(place, verifiedQid) {
  const queries = place.osmQueries || [`${place.name}, Thailand`];
  for (const q of queries) {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=th&limit=5&namedetails=1&extratags=1&q=${encodeURIComponent(q)}`;
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await fetch(url, {
        headers: {
          'User-Agent': USER_AGENT,
          'Accept-Language': 'th,en',
        },
      });
      if (res.status === 429 || res.status >= 500) {
        await sleep(2000);
        continue;
      }
      if (!res.ok) break;
      const items = await res.json();
      if (!Array.isArray(items) || items.length === 0) break;

      const best =
        items.find((it) => verifiedQid && it.extratags?.wikidata === verifiedQid) ||
        items.find((it) => {
          const lat = parseFloat(it.lat);
          const lng = parseFloat(it.lon);
          return lat >= 5.55 && lat <= 20.55 && lng >= 97.25 && lng <= 105.75;
        }) ||
        null;

      if (!best) break;
      const lat = parseFloat(best.lat);
      const lng = parseFloat(best.lon);
      if (Number.isNaN(lat) || Number.isNaN(lng)) break;

      const osmType = best.osm_type || 'node';
      const osmIdNum = best.osm_id;
      return {
        osmId: `${osmType}/${osmIdNum}`,
        osmUrl: `https://www.openstreetmap.org/${osmType}/${osmIdNum}`,
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
        wikimediaCommons: best.extratags?.wikimedia_commons || null,
        matchedWikidata: best.extratags?.wikidata || null,
      };
    }
    await sleep(1100);
  }
  return null;
}

async function tryOverpassBatch(qids) {
  if (!qids.length) return new Map();
  const byQid = new Map();
  const typeScore = { relation: 3, way: 2, node: 1 };

  for (let i = 0; i < qids.length; i += 25) {
    const chunk = qids.slice(i, i + 25);
    const clauses = chunk.map((q) => `  nwr["wikidata"="${q}"](${THAILAND_BBOX});`).join('\n');
    const query = `[out:json][timeout:18];\n(\n${clauses}\n);\nout center tags;`;

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20000);
      const res = await fetch('https://overpass-api.de/api/interpreter', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
          'User-Agent': USER_AGENT,
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      for (const el of data.elements || []) {
        const qid = el.tags?.wikidata;
        const lat = el.lat ?? el.center?.lat;
        const lng = el.lon ?? el.center?.lon;
        if (!qid || typeof lat !== 'number' || typeof lng !== 'number') continue;
        const score = (typeScore[el.type] || 0) + (el.tags?.wikimedia_commons ? 2 : 0);
        if (!byQid.has(qid) || score > byQid.get(qid)._score) {
          byQid.set(qid, {
            osmId: `${el.type}/${el.id}`,
            osmUrl: `https://www.openstreetmap.org/${el.type}/${el.id}`,
            lat: Number(lat.toFixed(6)),
            lng: Number(lng.toFixed(6)),
            wikimediaCommons: el.tags?.wikimedia_commons || null,
            _score: score,
          });
        }
      }
    } catch {
      // Fall through cleanly to Nominatim for remaining items
      break;
    }
    await sleep(1000);
  }
  return byQid;
}

async function main() {
  // Reuse already-verified OSM entries from previous run to avoid hammering Nominatim unnecessarily
  const existingById = new Map();
  try {
    const prev = JSON.parse(await fs.readFile(OUT_FILE, 'utf8'));
    for (const loc of prev.locations || []) {
      existingById.set(loc.id, loc);
    }
  } catch {
    // fresh run
  }

  console.log(`[OSM] Resolving authentic Wikidata QIDs for ${TARGET_PLACES.length} Thailand locations...`);
  const qidByWikiTitle = await resolveWikipediaQids(TARGET_PLACES);
  const missingQids = TARGET_PLACES.filter((p) => !existingById.has(p.id))
    .map((p) => qidByWikiTitle.get(p.wikiTitle))
    .filter(Boolean);

  const overpassByQid = missingQids.length > 0 ? await tryOverpassBatch(missingQids) : new Map();
  const collected = [];

  for (const place of TARGET_PLACES) {
    const verifiedQid = qidByWikiTitle.get(place.wikiTitle) || null;
    const prev = existingById.get(place.id);

    let osm;
    let source;

    if (prev && typeof prev.lat === 'number' && typeof prev.lng === 'number' && prev.osmId) {
      osm = {
        osmId: prev.osmId,
        osmUrl: prev.osmUrl,
        lat: prev.lat,
        lng: prev.lng,
        wikimediaCommons: prev.wikimediaCommons || null,
      };
      source = prev.source || 'cached-osm';
    } else if (verifiedQid && overpassByQid.has(verifiedQid)) {
      osm = overpassByQid.get(verifiedQid);
      source = 'overpass-api';
    } else {
      await sleep(1100);
      osm = await lookupOsmNominatim(place, verifiedQid);
      source = 'osm-nominatim';
    }

    if (!osm) {
      console.warn(`[OSM] Could not verify OSM entry for ${place.id} — skipping.`);
      continue;
    }

    collected.push({
      id: place.id,
      wikidata: verifiedQid || prev?.wikidata || osm.matchedWikidata || null,
      wikiTitle: place.wikiTitle,
      name: place.name,
      nameTh: place.nameTh,
      province: place.province,
      category: place.category,
      lat: osm.lat,
      lng: osm.lng,
      osmId: osm.osmId,
      osmUrl: osm.osmUrl,
      wikimediaCommons: place.commonsCategoryOverride || osm.wikimediaCommons || null,
      descriptionPrompt: place.descriptionPrompt,
      source,
    });
    console.log(
      `[OSM] ✓ ${place.id.padEnd(26)} ${osm.lat.toFixed(4)}, ${osm.lng.toFixed(4)} (${osm.osmId} via ${source})`
    );
  }

  await fs.mkdir(path.dirname(OUT_FILE), { recursive: true });
  await fs.writeFile(
    OUT_FILE,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        source: 'OpenStreetMap (Overpass API + Nominatim) + Wikipedia QID verification',
        attribution: '© OpenStreetMap contributors',
        count: collected.length,
        locations: collected,
      },
      null,
      2
    ),
    'utf8'
  );

  console.log(`\n[OSM] Saved ${collected.length} verified Thailand locations to ${OUT_FILE}`);
}

main().catch((err) => {
  console.error('[OSM] Collector failed:', err);
  process.exit(1);
});
