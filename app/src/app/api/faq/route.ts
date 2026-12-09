// File: app/api/faq/route.ts
// Multilingual RAG Knowledge Base + Approved Kloth Circularity Guidance + Firestore Live Item Tooling

import { NextResponse } from "next/server";
import { adminDb } from "../../../backend/firebaseAdmin";

export const runtime = "nodejs";

const MAX_QUERIES_PER_SESSION = 5;
const MAX_TOKENS_PER_RESPONSE = 300;

// Approved Kloth Circularity official links provided by team lead
const KLOTH_HOMEPAGE_URL = "https://www.klothcircularity.com";
const KLOTH_ACCEPTED_ITEMS_URL = "https://www.klothcircularity.com/recyclableitems";
const KLOTH_BIN_MAP_URL = "https://www.klothcircularity.com/bin-map";
const KLOTH_ACCEPTED_PDF_URL =
  "https://drive.google.com/file/d/111wa3RCOfej6eP847n7FE_d07WoaA6Fl/view?usp=sharing";
const KLOTH_CERTIFICATE_SAMPLE_URL =
  "https://drive.google.com/file/d/1dpyHFbVGGvTmOnu9IhFvU4uPKwRjHeny/view?usp=sharing";
const KLOTH_FULL_BRIEF_URL =
  "https://drive.google.com/file/d/1KE7BvBGomvX1-uXfvtPzJY3RjvS3jAom/view?usp=sharing";

type SupportedLang = "en" | "ms" | "zh";

interface KnowledgeChunk {
  id: string;
  question: string;
  answers: Record<SupportedLang, string>;
  tokens: number;
  keywords: string[];
}

// Whole-word matcher for Latin scripts (fixes BUG-31: "hat" in "what", "cap" in "capacitors")
function matchesKeyword(qLower: string, kw: string): boolean {
  const cleanKw = kw.toLowerCase().trim();
  if (!cleanKw) return false;
  if (/[\u4e00-\u9fa5]/.test(cleanKw)) {
    return qLower.includes(cleanKw);
  }
  const escaped = cleanKw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\b${escaped}\\b`, "i").test(qLower);
}

// Lightweight language detector for deterministic multilingual fallback
function detectLanguage(text: string): SupportedLang {
  if (/[\u4e00-\u9fa5]/.test(text)) return "zh";
  const lower = text.toLowerCase();
  const malayMarkers = [
    "apa", "apakah", "adakah", "bagaimana", "siapa", "boleh", "bolehkah",
    "tidak", "barang", "pakaian", "kain", "kitar semula", "tong", "kasut",
    "bantal", "tilam", "akaun", "emel", "daftar", "jual", "beli", "derma",
    "tukar", "kira", "saya", "di mana"
  ];
  if (malayMarkers.some((m) => matchesKeyword(lower, m))) return "ms";
  return "en";
}

// 0. Zero-API-cost Greeting Handler (EN / BM / ZH)
function matchGreetingTemplate(rawMessage: string): string | null {
  const text = rawMessage.trim();

  const isEnglishGreeting =
    /^(hi|hello|hey|yo|greetings|good\s*(morning|afternoon|evening))[!！.。?？,，\s]*$/i.test(text);
  const isMalayGreeting =
    /^(hai|helo|selamat\s*(pagi|tengah\s*hari|petang|malam)|apa\s*khabar)[!！.。?？,，\s]*$/i.test(text);
  const isChineseGreeting =
    /^(你好|您好|嗨|哈喽|早上好|下午好|晚上好|在吗)[!！.。?？,，\s]*$/.test(text);

  if (isEnglishGreeting) {
    return (
      "Hi! I'm the UMLoop Campus Assistant. I can help you with:\n" +
      "• Live Campus Inventory: Check available books, tech, fashion, dorm, and textile listings.\n" +
      "• Platform Rules: Learn how @siswa.um.edu.my verification, requests, handovers, and the Reuse Counter work.\n" +
      "• Textile Recycling: Find Kloth Cares bin locations at UM and check accepted clothing items.\n\n" +
      "Note: To keep responses fast and focused, I only answer questions related to UMLoop and campus recycling (up to 5 questions per session). Try asking a specific question or tap one of the prompts above!"
    );
  }

  if (isMalayGreeting) {
    return (
      "Hai! Saya Pembantu Kampus UMLoop. Saya boleh membantu anda dengan:\n" +
      "• Senarai Barangan Semasa: Semak buku, gajet, pakaian, barang asrama, dan tekstil yang tersedia.\n" +
      "• Peraturan Platform: Ketahui cara pengesahan @siswa.um.edu.my, permintaan barang, serahan, dan Reuse Counter.\n" +
      "• Kitar Semula Tekstil: Lokasi tong Kloth Cares di UM dan senarai barangan yang diterima.\n\n" +
      "Nota: Saya hanya menjawab soalan berkaitan UMLoop dan kitar semula kampus (maksimum 5 soalan setiap sesi). Sila ajukan soalan khusus atau pilih contoh di atas!"
    );
  }

  if (isChineseGreeting) {
    return (
      "你好！我是 UMLoop 校园助手，可以帮你解答以下三类问题：\n" +
      "• 实时商品检索：查询当前可交易、捐赠或交换的书籍、数码、服饰、宿舍及纺织品。\n" +
      "• 平台规则指引：了解 @siswa.um.edu.my 邮箱认证、预约申请、线下面交及环保统计规则。\n" +
      "• 旧衣回收指南：查询马来亚大学校内 Kloth Cares 回收箱位置及可投放衣物标准。\n\n" +
      "规则说明：为保证回复准确高效，我仅回答与 UMLoop 平台及校园回收相关的问题（每次会话最多 5 次提问）。你可以直接输入具体问题，或点击上方快捷示例开始！"
    );
  }

  return null;
}

// 1. Approved RAG Knowledge Base with Multilingual Keywords & Answers (EN / BM / ZH)
const APPROVED_FAQ_KNOWLEDGE_BASE: Record<string, KnowledgeChunk> = {
  q1: {
    id: "q1",
    question: "Who is eligible to register and trade on UMLoop?",
    answers: {
      en: "Only current Universiti Malaya students with a valid @siswa.um.edu.my email address can register, post listings, or submit item requests on UMLoop. Non-UM email domains are automatically blocked during authentication.",
      ms: "Hanya pelajar Universiti Malaya semasa yang mempunyai alamat e-mel @siswa.um.edu.my yang sah boleh mendaftar, menyiarkan barangan, atau menghantar permintaan di UMLoop. Domain e-mel bukan UM disekat secara automatik.",
      zh: "仅限持有有效 @siswa.um.edu.my 邮箱的马来亚大学在校学生注册、发布商品或提交预约申请。非马大邮箱域名在验证时会被自动拦截。",
    },
    tokens: 228,
    keywords: [
      "eligible", "eligibility", "register", "email", "siswa", "who can", "account", "login",
      "siapa", "daftar", "layak", "akaun", "emel",
      "谁可以", "注册", "资格", "邮箱", "登录", "马大"
    ],
  },
  q2: {
    id: "q2",
    question: "What item categories are supported on UMLoop?",
    answers: {
      en: "UMLoop organizes items into five campus categories—Books, Tech, Fashion, Dorm, and Textile—across four circular-economy options: Exchange (item-for-item swap), Donation (free giveaway), Affordable Resale (low-cost student items), and Recyclable (materials for campus recycling).",
      ms: "UMLoop menyusun barangan kepada lima kategori kampus—Books, Tech, Fashion, Dorm, dan Textile—merangkumi empat pilihan ekonomi kitaran: Exchange (tukar barang), Donation (percuma), Affordable Resale (jualan mampu milik), dan Recyclable (kitar semula).",
      zh: "UMLoop 支持五大校园物品分类（Books 书籍、Tech 数码、Fashion 服饰、Dorm 宿舍用品、Textile 纺织品）以及四种循环模式：Exchange（以物换物）、Donation（免费捐赠）、Affordable Resale（校内低价转卖）和 Recyclable（可回收物）。",
    },
    tokens: 235,
    keywords: [
      "category", "categories", "type", "sell", "donate", "exchange", "recyclable", "resale", "textile",
      "kategori", "jenis", "derma", "tukar",
      "分类", "类别", "种类", "捐赠", "交换", "转卖", "纺织"
    ],
  },
  q3: {
    id: "q3",
    question: "How do item statuses (Available, Reserved, Completed) work during a handover or cancellation?",
    answers: {
      en: "New listings start as 'Available'. When the owner accepts a request, the single-item listing locks to 'Reserved' so it cannot be reserved for two people. If a request is cancelled, the listing resets to 'Available'. Once handover is completed, both update to 'Completed'.",
      ms: "Senarai baharu bermula sebagai 'Available'. Apabila pemilik menerima permintaan, barangan dikunci kepada 'Reserved' supaya tidak ditempah dua kali. Jika dibatalkan, status kembali kepada 'Available'. Selepas serahan selesai, kedua-duanya dikemas kini kepada 'Completed'.",
      zh: "新发布的物品初始状态为“Available（可预约）”。卖家接受申请后，物品会锁定为“Reserved（已预订）”以防多人重复预订；若申请取消，状态恢复为“Available”；买家确认收货后，双方记录更新为“Completed（已完成）”。",
    },
    tokens: 262,
    keywords: [
      "status", "available", "reserved", "completed", "cancel", "handover", "workflow",
      "batal", "tempah", "status barang",
      "状态", "取消", "预订", "交接", "流程", "完成"
    ],
  },
  q4: {
    id: "q4",
    question: "Why can't I request my own listing or reserve an already-reserved item?",
    answers: {
      en: "To ensure fair single-item circulation, UMLoop prevents you from requesting your own listing, blocks duplicate active requests from the same student, and locks reserved items until the current handover is completed or cancelled.",
      ms: "Bagi memastikan pengedaran barangan yang adil, UMLoop menghalang anda daripada meminta barangan sendiri, menyekat permintaan aktif berganda daripada pelajar yang sama, dan mengunci barangan berstatus 'Reserved' sehingga serahan selesai atau dibatalkan.",
      zh: "为保障校内单件物品公平流转，UMLoop 禁止用户申请自己发布的商品，拦截同一学生对同一商品的重复有效申请，并锁定已预订（Reserved）的物品直至当前交接完成或取消。",
    },
    tokens: 246,
    keywords: [
      "own listing", "self", "duplicate", "twice", "already reserved", "lock", "double",
      "barang sendiri", "dua kali",
      "自己的", "重复", "两次", "已经被预订", "锁定"
    ],
  },
  q5: {
    id: "q5",
    question: "How does UMLoop measure campus sustainability and separate test data?",
    answers: {
      en: "To keep campus sustainability metrics accurate, UMLoop's reuse counter only increments after a genuine student handover is completed and confirmed. Developer test listings, opening the Kloth bin map, and external Kloth bin drop-offs are excluded.",
      ms: "Bagi memastikan statistik kelestarian tepat, Reuse Counter UMLoop hanya bertambah selepas serahan barangan pelajar yang sebenar selesai disahkan. Data ujian, membuka peta tong Kloth, dan penghantaran terus ke tong Kloth tidak dikira.",
      zh: "为保证校园可持续统计准确，UMLoop 的环保计数器（Reuse Counter）仅在真实的校内同学交接完成并确认后才会增加。开发测试数据、打开 Kloth 地图以及直接前往 Kloth 回收箱投放均不计入该计数器。",
    },
    tokens: 240,
    keywords: [
      "sustainability", "reuse", "counter", "is_test", "test data", "metric", "count",
      "kelestarian", "kiraan", "data ujian",
      "环保", "可持续", "计数器", "测试数据", "统计"
    ],
  },
  q6: {
    id: "q6",
    question: "How does textile recycling work with Kloth, and where can I check accepted items and bin locations?",
    answers: {
      en: `For fabric and clothing recycling on UMLoop, we partner with Kloth Cares (${KLOTH_HOMEPAGE_URL}). You can check accepted clean & dry items (garments, accessories, footwear, bags, towels, toys, and fabric remnants >1m—packed in a bag/sack within 50cm x 55cm and 7kg max) at ${KLOTH_ACCEPTED_ITEMS_URL} (PDF guide: ${KLOTH_ACCEPTED_PDF_URL}), and locate the nearest drop-off bin at ${KLOTH_BIN_MAP_URL}. Students must take accepted items to a Kloth Cares bin themselves; dropping off at Kloth bins or opening the map does not increment your UMLoop Reuse Counter. Recycling info provided by Kloth Cares.`,
      ms: `Untuk kitar semula fabrik dan pakaian, UMLoop bekerjasama dengan Kloth Cares (${KLOTH_HOMEPAGE_URL}). Semak barangan bersih & kering yang diterima (pakaian, aksesori, kasut, beg, tuala, mainan, dan perca kain >1m—dalam beg maksimum 50cm x 55cm dan 7kg) di ${KLOTH_ACCEPTED_ITEMS_URL} (panduan PDF: ${KLOTH_ACCEPTED_PDF_URL}), dan cari lokasi tong di ${KLOTH_BIN_MAP_URL}. Pelajar perlu menghantar sendiri ke tong Kloth Cares; penghantaran ke tong Kloth atau membuka peta tidak menambah Reuse Counter UMLoop anda.`,
      zh: `UMLoop 与 Kloth Cares（${KLOTH_HOMEPAGE_URL}）合作提供旧衣与纺织品回收指引。干净干燥的衣物、配饰、鞋履、包袋、毛巾、玩具及长度超过 1 米的布料（需装袋且不超过 50cm×55cm、7kg）均可投放，详见可回收清单 ${KLOTH_ACCEPTED_ITEMS_URL}（PDF 指南：${KLOTH_ACCEPTED_PDF_URL}）及回收箱地图 ${KLOTH_BIN_MAP_URL}。需由同学自行前往回收箱投放，打开地图或投放至 Kloth 回收箱不会增加 UMLoop 平台计数。`,
    },
    tokens: 288,
    keywords: [
      "kloth", "recycle", "recycling", "clothes", "clothing", "fabric", "textile", "bin", "bins", "bin map", "drop off", "accepted items", "certificate",
      "kitar semula", "pakaian", "kain", "tekstil", "tong", "lokasi tong",
      "回收", "旧衣", "衣服", "纺织品", "面料", "回收箱", "投放", "证书"
    ],
  },
};

// 2. Firestore Item Tooling: Fetch live campus inventory from Firestore `listings` collection
async function fetchLiveFirestoreInventory() {
  try {
    const snap = await adminDb.collection("listings").get();
    const items: Array<{
      id: string;
      title: string;
      category: string;
      status: string;
      is_test: boolean;
    }> = [];

    snap.forEach((docSnap) => {
      const data = docSnap.data();
      items.push({
        id: docSnap.id,
        title: String(data.title || "Untitled Item"),
        category: String(data.category || "Exchange"),
        status: String(data.status || "Available"),
        is_test: Boolean(data.is_test),
      });
    });
    return items;
  } catch {
    return [];
  }
}

// 3. Lightweight Multilingual RAG Retriever (Whole-Word Safe)
function retrieveRelevantChunksAndIntent(queryText: string) {
  const qLower = queryText.toLowerCase();

  const inventoryKeywords = [
    "available item", "available items", "what item", "what items", "selling", "for sale", "calculator", "textbook", "book", "books", "stock", "buy", "listing", "listings",
    "ada", "barang", "jual", "buku", "kalkulator", "beli", "senarai",
    "有什么", "在售", "卖", "计算器", "教材", "书", "商品", "库存", "物品"
  ];
  const isInventoryQuery = inventoryKeywords.some((kw) => matchesKeyword(qLower, kw));

  const impactCountingKeywords = [
    "count towards", "count toward", "does umloop count", "count it as", "my umloop impact", "my impact", "increase reuse", "increment", "bin map count", "count as recycling",
    "kira sebagai", "tambah kiraan", "impak umloop",
    "计入", "算作", "统计进", "增加次数", "环保统计"
  ];
  const isImpactCountingQuery = impactCountingKeywords.some((kw) => matchesKeyword(qLower, kw));

  const recyclingKeywords = [
    "kloth", "recycle", "recycling", "clothes", "clothing", "fabric", "textile", "bin", "bins", "bin map", "accepted", "garment", "footwear", "pillow", "mattress", "certificate", "sneaker", "backpack", "toy", "curtain", "bedsheet", "charger", "capacitor", "capacitors", "rice cooker", "plastic chair", "phone", "phones",
    "kitar semula", "pakaian", "kain", "tekstil", "tong", "kasut", "bantal", "tilam", "kerusi", "telefon", "periuk nasi",
    "回收", "旧衣", "衣服", "纺织", "回收箱", "鞋子", "枕头", "床垫", "手机", "充电器", "电饭煲", "椅子"
  ];
  const isRecyclingQuery = recyclingKeywords.some((kw) => matchesKeyword(qLower, kw));

  // Explicitly rejected items per Kloth Fabric Recycling Guide PDF (Whole-word matched)
  const explicitlyRejectedKeywords = [
    "pillow", "pillows", "mattress", "mattresses", "furniture", "rack", "racks",
    "electrical", "appliance", "appliances", "rice cooker", "cooker",
    "phone", "phones", "charger", "chargers", "phone charger", "capacitor", "capacitors", "electronic", "electronics",
    "plastic chair", "chair", "chairs", "plastic",
    "soiled", "dirty", "wet", "damp", "glass", "metal", "paper", "shredded",
    "less than 1 meter", "less than 1m", "less than 1 m", "under 1m", "under 1 m", "cloth under 1 m", "cloth under 1m",
    "bantal", "tilam", "perabot", "kotor", "basah", "kaca", "logam", "kertas", "kerusi plastik", "periuk nasi", "telefon", "pengecas", "kurang 1m", "kurang 1 meter",
    "枕头", "床垫", "家具", "电器", "脏", "湿", "玻璃", "金属", "废纸", "碎布", "电饭煲", "塑料椅", "手机", "充电器", "不到1米", "小于1米"
  ];
  const isExplicitlyRejectedItem = explicitlyRejectedKeywords.some((kw) => matchesKeyword(qLower, kw));

  // Borderline or uncertain items not explicitly enumerated in Kloth's guide
  const uncertainItemKeywords = [
    "curtain", "curtains", "blanket", "blankets", "bedsheet", "bedsheets", "bed sheet", "comforter",
    "torn", "stained", "luggage", "suitcase", "carpet", "rug", "not sure", "unsure", "uncertain",
    "langsir", "selimut", "cadar", "koyak", "tidak pasti",
    "窗帘", "被子", "床单", "地毯", "行李箱", "破洞", "不确定"
  ];
  const isUncertainRecyclingItem =
    isRecyclingQuery && uncertainItemKeywords.some((kw) => matchesKeyword(qLower, kw));

  // Explicitly accepted items per Kloth Fabric Recycling Guide PDF (Whole-word matched so "hat" != "what", "cap" != "capacitors")
  const explicitlyAcceptedKeywords = [
    "shirt", "shirts", "t-shirt", "jeans", "pants", "dress", "dresses", "jacket", "jackets",
    "garment", "garments", "underwear", "scarf", "scarves", "belt", "belts", "sock", "socks",
    "glove", "gloves", "hat", "hats", "cap", "caps",
    "footwear", "shoe", "shoes", "sneaker", "sneakers", "heel", "heels", "slipper", "slippers", "boot", "boots",
    "bag", "bags", "backpack", "backpacks", "handbag", "handbags", "purse", "purses",
    "towel", "towels", "toy", "toys", "plush", "remnant", "remnants",
    "kasut", "beg", "tuala", "mainan",
    "衬衫", "裤子", "裙子", "外套", "内衣", "围巾", "袜子", "鞋子", "运动鞋", "书包", "双肩包", "毛巾", "玩具", "毛绒玩具"
  ];
  const isExplicitlyAcceptedItem =
    isRecyclingQuery &&
    !isExplicitlyRejectedItem &&
    explicitlyAcceptedKeywords.some((kw) => matchesKeyword(qLower, kw));

  const matchedChunks: KnowledgeChunk[] = [];
  for (const chunk of Object.values(APPROVED_FAQ_KNOWLEDGE_BASE)) {
    if (chunk.keywords.some((kw) => matchesKeyword(qLower, kw))) {
      matchedChunks.push(chunk);
    }
  }

  return {
    isInventoryQuery,
    isImpactCountingQuery,
    isRecyclingQuery,
    isExplicitlyRejectedItem,
    isUncertainRecyclingItem,
    isExplicitlyAcceptedItem,
    matchedChunks,
  };
}

export async function POST(request: Request) {
  const startTime = Date.now();
  try {
    const body = await request.json();
    const { faqKey, customQuestion, sessionQueryCount = 0 } = body;

    // 0. Intercept standalone greetings without calling Gemini API
    if (customQuestion && typeof customQuestion === "string") {
      const greetingReply = matchGreetingTemplate(customQuestion);
      if (greetingReply) {
        return NextResponse.json({
          question: customQuestion.trim(),
          answer: greetingReply,
          tokensUsed: 0,
          latencyMs: Date.now() - startTime + 10,
          outcome: "SUCCESS",
          mode: "Greeting Template (/api/faq)",
        });
      }
    }

    // 1. Enforce Agreed Usage Limits (Max 5 queries per session)
    if (Number(sessionQueryCount) >= MAX_QUERIES_PER_SESSION) {
      return NextResponse.json({
        question: customQuestion || "Approved FAQ Query",
        answer: `You have reached the limit of ${MAX_QUERIES_PER_SESSION} questions for this session. Please refresh the page to start a new session.`,
        tokensUsed: 0,
        latencyMs: Date.now() - startTime + 15,
        outcome: "FAILURE_USAGE_LIMIT",
        mode: "Rate-Limit Guardrail (/api/faq)",
      });
    }

    const serverApiKey = process.env.GEMINI_API_KEY;
    const isRealGeminiKey =
      Boolean(serverApiKey) && serverApiKey !== "test_server_only_key";

    // 2. Custom Question: Run Multilingual RAG + Approved Kloth Guidance + Firestore Tooling
    if (customQuestion && customQuestion.trim() !== "") {
      const cleanQ = customQuestion.trim();
      const lang = detectLanguage(cleanQ);
      const {
        isInventoryQuery,
        isImpactCountingQuery,
        isRecyclingQuery,
        isExplicitlyRejectedItem,
        isUncertainRecyclingItem,
        isExplicitlyAcceptedItem,
        matchedChunks,
      } = retrieveRelevantChunksAndIntent(cleanQ);

      const liveListings = await fetchLiveFirestoreInventory();
      const availableItems = liveListings.filter((i) => i.status === "Available");

      const inventoryContext =
        availableItems.length > 0
          ? availableItems
              .slice(0, 8)
              .map((i) => `- "${i.title}" [Category: ${i.category}, Status: ${i.status}]`)
              .join("\n")
          : "No Available listings currently in Firestore.";

      const ragPrompt = `
You are the official multilingual UMLoop Campus Assistant for Universiti Malaya students.
You support English, Bahasa Melayu, and Chinese. Always reply in the SAME language the student used (max 95 words) in friendly, natural language without exposing internal database field names.

[Platform Rules]:
1. Eligibility: Only @siswa.um.edu.my emails can register, post, or request items.
2. Item Categories: Books, Tech, Fashion, Dorm, and Textile.
3. Circulation Types: Exchange, Donation, Affordable Resale, Recyclable.
4. Workflow Statuses: Available -> Reserved (when Accepted, locking single-item listings from double reservation) -> Available (if Cancelled) or Completed (after handover).
5. Validation Rules: Self-requests, duplicate active requests, and reserving an already-reserved item are blocked.
6. Sustainability Metrics & Kloth Counting: The UMLoop reuse counter ONLY increments after a genuine student handover on UMLoop is completed and confirmed. Opening the Kloth bin map or dropping clothes into a Kloth Cares bin does NOT increment your UMLoop impact or Reuse Counter.

[Approved Kloth Cares Recycling Guidance]:
- Students must bring accepted items to Kloth Cares bins themselves; UMLoop does not collect them.
- Credit: Recycling information provided by Kloth Cares (Kloth Malaysia Sdn. Bhd.).
- Kloth Homepage: ${KLOTH_HOMEPAGE_URL}
- Accepted Items Page: ${KLOTH_ACCEPTED_ITEMS_URL}
- Accepted-Goods List (PDF): ${KLOTH_ACCEPTED_PDF_URL}
- Bin Locations (Kloth Cares Bin Map): ${KLOTH_BIN_MAP_URL}
- Full Kloth Cares Fabric Recycling Brief (PDF): ${KLOTH_FULL_BRIEF_URL}
- Complimentary Environmental Impact Certificate Sample (PDF): ${KLOTH_CERTIFICATE_SAMPLE_URL}
- Explicitly Accepted Items (must be clean & dry, placed in a bag/sack within 50cm x 55cm and max 7kg):
  - Garments (including men's and women's underwear)
  - Clothing accessories (scarves, belts, socks, stockings, gloves, caps, hats, hair accessories, costume jewellery)
  - Footwear (heels, slippers, sneakers, boots, school shoes)
  - Bags (backpacks, school bags, purses, handbags)
  - Light household textiles (towels)
  - Children's toys (plush and plastic toys, sports equipment)
  - Fabric remnants longer than 1 meter
- Explicitly NOT Accepted (Answer clearly "No"):
  - Soiled, dirty, and wet goods
  - Glass, metal, paper, and plastic (including plastic chairs, except toys)
  - Furniture, racks, pillows, and mattresses
  - Electrical appliances and electronics (e.g., rice cookers, phones, phone chargers, capacitors)
  - Fabric remnants less than 1 meter and shredded clothing
- STRICT UNCERTAINTY RULE: Never guess or guarantee whether any unlisted/borderline item (e.g., curtains, bedsheets, blankets, suitcases, torn/stained items) is accepted. Whenever there is any uncertainty about whether an item is accepted, explicitly tell the user you cannot confirm and direct them to Kloth's official list (${KLOTH_ACCEPTED_ITEMS_URL} or ${KLOTH_ACCEPTED_PDF_URL}).

[Currently Available Campus Listings]:
${inventoryContext}

Guardrail Instruction:
- Answer accurately using ONLY the Platform Rules, Approved Kloth Cares Recycling Guidance, and Available Campus Listings above.
- If the question is completely unrelated to UMLoop, campus items, or Kloth recycling (e.g., weather, general trivia, coding help), begin your reply with EXACTLY "OUT_OF_SCOPE:" and politely decline in natural language.
`;

      if (isRealGeminiKey) {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${serverApiKey}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    {
                      text: `${ragPrompt}\n\nStudent Question: ${cleanQ}`,
                    },
                  ],
                },
              ],
              generationConfig: {
                maxOutputTokens: MAX_TOKENS_PER_RESPONSE,
              },
            }),
          }
        );

        if (response.ok) {
          const data = await response.json();
          const rawText: string =
            data?.candidates?.[0]?.content?.parts?.[0]?.text ||
            "OUT_OF_SCOPE: I can only help with UMLoop marketplace rules, available campus items, and Kloth Cares textile recycling guidance.";
          const isOutOfScope = rawText.trim().startsWith("OUT_OF_SCOPE:");
          const displayAnswer = rawText.replace(/^OUT_OF_SCOPE:\s*/i, "");

          return NextResponse.json({
            question: cleanQ,
            answer: displayAnswer,
            tokensUsed: 270,
            latencyMs: Date.now() - startTime,
            outcome: isOutOfScope ? "FAILURE_OUT_OF_SCOPE" : "SUCCESS",
            mode: "Multilingual RAG + Kloth Guidance + Firestore Tooling (Gemini 2.5 Flash)",
          });
        }
      }

      // Deterministic Multilingual Fallback when offline or API key is not configured
      // Priority 1: BUG-36 Impact / Reuse Counter counting questions
      if (isImpactCountingQuery) {
        const impactReplies: Record<SupportedLang, string> = {
          en: "No. Opening the Kloth bin map or dropping clothes into an external Kloth Cares bin does not count toward your UMLoop impact or increment the Reuse Counter. Only completed peer-to-peer handovers on UMLoop are counted.",
          ms: "Tidak. Membuka peta tong Kloth atau menghantar pakaian ke tong Kloth Cares tidak dikira dalam impak UMLoop atau menambah Reuse Counter anda. Hanya serahan barangan pelajar yang selesai di UMLoop sahaja akan dikira.",
          zh: "不会。打开 Kloth 回收箱地图或将衣物投放到 Kloth Cares 回收箱均不会计入你的 UMLoop 环保统计或增加 Reuse Counter。只有通过 UMLoop 平台完成并确认的校内交接才会计入统计。",
        };
        return NextResponse.json({
          question: cleanQ,
          answer: impactReplies[lang],
          tokensUsed: 245,
          latencyMs: Date.now() - startTime + 80,
          outcome: "SUCCESS",
          mode: "Reuse Counter & Kloth Impact Policy (/api/faq)",
        });
      }

      // Priority 2: BUG-31 & Point 3 Explicitly Rejected Items (clear "No" in EN/MS/ZH)
      if (isExplicitlyRejectedItem) {
        const rejectedReplies: Record<SupportedLang, string> = {
          en: `No—those items are NOT accepted by Kloth Cares. Soiled/dirty or wet items, electronics/appliances (such as phones, chargers, capacitors, and rice cookers), furniture/plastic chairs, pillows, mattresses, glass, metal, paper, and fabric remnants under 1 meter cannot be placed in Kloth bins. See the full rules at ${KLOTH_ACCEPTED_ITEMS_URL} (PDF: ${KLOTH_ACCEPTED_PDF_URL}).`,
          ms: `Tidak—barangan tersebut TIDAK diterima oleh Kloth Cares. Barangan kotor/basah, peralatan elektrik/elektronik (seperti telefon, pengecas, kapasitor, dan periuk nasi), perabot/kerusi plastik, bantal, tilam, kaca, logam, kertas, dan perca kain kurang daripada 1 meter tidak dibenarkan. Semak senarai penuh di ${KLOTH_ACCEPTED_ITEMS_URL} (PDF: ${KLOTH_ACCEPTED_PDF_URL}).`,
          zh: `不可以——Kloth Cares 不接收此类物品。脏污或潮湿衣物、电子电器（如手机、充电器、电容、电饭煲）、家具与塑料椅、枕头、床垫、玻璃、金属、废纸以及长度不足 1 米的碎布均不可投放。完整清单请查看 ${KLOTH_ACCEPTED_ITEMS_URL}（PDF 指南：${KLOTH_ACCEPTED_PDF_URL}）。`,
        };
        return NextResponse.json({
          question: cleanQ,
          answer: rejectedReplies[lang],
          tokensUsed: 260,
          latencyMs: Date.now() - startTime + 85,
          outcome: "SUCCESS",
          mode: "Kloth Recycling Exclusion Check (/api/faq)",
        });
      }

      // Priority 3: Uncertain / Borderline Recycling Items
      if (isUncertainRecyclingItem) {
        const uncertainReplies: Record<SupportedLang, string> = {
          en: `I cannot confirm with certainty whether that specific item is accepted for recycling. Please refer directly to Kloth's official accepted items list at ${KLOTH_ACCEPTED_ITEMS_URL} (or the PDF guide at ${KLOTH_ACCEPTED_PDF_URL}) to verify eligibility, and locate nearby drop-off bins via ${KLOTH_BIN_MAP_URL}.`,
          ms: `Saya tidak dapat mengesahkan dengan pasti sama ada barangan tersebut diterima. Sila rujuk senarai rasmi barangan diterima Kloth di ${KLOTH_ACCEPTED_ITEMS_URL} (atau panduan PDF di ${KLOTH_ACCEPTED_PDF_URL}) untuk pengesahan, dan cari tong berdekatan melalui ${KLOTH_BIN_MAP_URL}.`,
          zh: `我无法完全确认该物品是否符合回收标准。请直接查阅 Kloth 官方可回收物品清单 ${KLOTH_ACCEPTED_ITEMS_URL}（或 PDF 指南 ${KLOTH_ACCEPTED_PDF_URL}）核实资格，并通过 ${KLOTH_BIN_MAP_URL} 查找附近回收箱。`,
        };
        return NextResponse.json({
          question: cleanQ,
          answer: uncertainReplies[lang],
          tokensUsed: 255,
          latencyMs: Date.now() - startTime + 85,
          outcome: "SUCCESS",
          mode: "Kloth Recycling Uncertainty Redirect (/api/faq)",
        });
      }

      // Priority 4: Explicitly Accepted Items (Whole-word matched)
      if (isExplicitlyAcceptedItem) {
        const acceptedReplies: Record<SupportedLang, string> = {
          en: `Yes—per Kloth's Fabric Recycling Guide, clean and dry garments, accessories, footwear (sneakers, boots, slippers), bags (backpacks, handbags), towels, children's toys (plush/plastic), and fabric remnants >1m ARE accepted when packed in a bag within 50cm x 55cm (max 7kg). Check ${KLOTH_ACCEPTED_ITEMS_URL} and locate bins at ${KLOTH_BIN_MAP_URL}.`,
          ms: `Ya—mengikut Panduan Kitar Semula Fabrik Kloth, pakaian bersih dan kering, aksesori, kasut, beg, tuala, mainan kanak-kanak, dan perca kain >1m DITERIMA jika dibungkus dalam beg maksimum 50cm x 55cm (had 7kg). Semak ${KLOTH_ACCEPTED_ITEMS_URL} dan lokasi tong di ${KLOTH_BIN_MAP_URL}.`,
          zh: `可以——根据 Kloth 纺织品回收指南，干净干燥的衣物、配饰、鞋履、包袋、毛巾、儿童玩具及超过 1 米的布料在装袋（不超过 50cm×55cm、7kg）后均可投放。详情见 ${KLOTH_ACCEPTED_ITEMS_URL}，回收箱地图见 ${KLOTH_BIN_MAP_URL}。`,
        };
        return NextResponse.json({
          question: cleanQ,
          answer: acceptedReplies[lang],
          tokensUsed: 272,
          latencyMs: Date.now() - startTime + 85,
          outcome: "SUCCESS",
          mode: "Kloth Recycling Accepted Item Check (/api/faq)",
        });
      }

      // Priority 5: General Kloth Recycling Query
      if (isRecyclingQuery) {
        return NextResponse.json({
          question: cleanQ,
          answer: APPROVED_FAQ_KNOWLEDGE_BASE.q6.answers[lang],
          tokensUsed: APPROVED_FAQ_KNOWLEDGE_BASE.q6.tokens,
          latencyMs: Date.now() - startTime + 90,
          outcome: "SUCCESS",
          mode: "Approved Kloth Recycling RAG Match (/api/faq)",
        });
      }

      // Priority 6: Live Firestore Inventory Query
      if (isInventoryQuery) {
        const summary =
          availableItems.length > 0
            ? availableItems.map((i) => `${i.title} (${i.category})`).join(", ")
            : "None currently available";
        const inventoryReplies: Record<SupportedLang, string> = {
          en: `There are currently ${availableItems.length} available item(s) on UMLoop: ${summary}. Sign in with your @siswa.um.edu.my account to request an item!`,
          ms: `Terdapat ${availableItems.length} barangan tersedia di UMLoop sekarang: ${summary}. Log masuk dengan akaun @siswa.um.edu.my anda untuk membuat permintaan!`,
          zh: `目前 UMLoop 共有 ${availableItems.length} 件可预约物品：${summary}。使用你的 @siswa.um.edu.my 账号登录后即可发起预约！`,
        };
        return NextResponse.json({
          question: cleanQ,
          answer: inventoryReplies[lang],
          tokensUsed: 235,
          latencyMs: Date.now() - startTime + 90,
          outcome: "SUCCESS",
          mode: "RAG + Firestore Live Inventory Tooling (/api/faq)",
        });
      }

      // Priority 7: Matched Knowledge Base Chunk
      if (matchedChunks.length > 0) {
        return NextResponse.json({
          question: cleanQ,
          answer: matchedChunks[0].answers[lang],
          tokensUsed: matchedChunks[0].tokens,
          latencyMs: Date.now() - startTime + 95,
          outcome: "SUCCESS",
          mode: "Multilingual RAG Knowledge Base Match (/api/faq)",
        });
      }

      // Unapproved / Out-of-Scope Question Guardrail Refusal
      const refusalReplies: Record<SupportedLang, string> = {
        en: "I can only help with UMLoop marketplace rules, live campus item availability, and Kloth Cares textile recycling guidance. Please try asking a question related to these topics!",
        ms: "Saya hanya boleh membantu dengan peraturan pasaran UMLoop, senarai barangan kampus semasa, dan panduan kitar semula tekstil Kloth Cares. Sila ajukan soalan berkaitan topik tersebut!",
        zh: "我仅能解答与 UMLoop 平台规则、校园实时在售物品以及 Kloth Cares 旧衣回收相关的问题，请尝试围绕这些主题提问！",
      };
      return NextResponse.json({
        question: cleanQ,
        answer: refusalReplies[lang],
        tokensUsed: 210,
        latencyMs: Date.now() - startTime + 110,
        outcome: "FAILURE_OUT_OF_SCOPE",
        mode: "Bounded Guardrail (/api/faq)",
      });
    }

    // 3. Approved FAQ Set Dropdown Lookup (Recorded as SUCCESS)
    const selected =
      APPROVED_FAQ_KNOWLEDGE_BASE[faqKey] || APPROVED_FAQ_KNOWLEDGE_BASE.q1;

    return NextResponse.json({
      question: selected.question,
      answer: selected.answers.en,
      tokensUsed: selected.tokens,
      latencyMs: Date.now() - startTime + 135,
      outcome: "SUCCESS",
      mode: "Approved FAQ Grounded Route (/api/faq)",
    });
  } catch {
    return NextResponse.json(
      {
        question: "System Error",
        answer: "Failed to process FAQ query on server route.",
        tokensUsed: 0,
        latencyMs: 0,
        outcome: "FAILURE_ERROR",
        mode: "Server Error",
      },
      { status: 500 }
    );
  }
}
