// Seasonal crop guides shown in Suggestions: what to do now for a crop, the fertiliser for it, and where to get things.
// shortcut: a fixed list for Bangladesh's main crops by calendar season; read per-district guidance from extension data once available.
// Doses follow BARI/BRRI/BJRI recommendations per hectare, converted to a bigha (33 decimals, about 0.134 ha) and rounded.

type Text = { en: string; bn: string };

export type CropGuide = {
  id: string;
  /** Season window in Dhaka dates, month 1–12; may wrap past December. */
  from: { month: number; day: number };
  to: { month: number; day: number };
  title: Text;
  summary: Text;
  fertilizer: Text;
  steps: Text;
  where: Text;
  task: Text;
};

const DEALERS: Text = {
  en: "Fertiliser: a licensed BCIC or BADC fertiliser dealer in your union, at the government price; ask for a memo. Advice and soil testing: your Upazila Agriculture Office or the union's Sub-Assistant Agriculture Officer (SAAO). Free phone advice: Krishi Call Centre 16123.",
  bn: "সার: আপনার ইউনিয়নের বিসিআইসি বা বিএডিসি অনুমোদিত সার ডিলার, সরকারি দামে; ক্যাশ মেমো চেয়ে নিন। পরামর্শ ও মাটি পরীক্ষা: উপজেলা কৃষি অফিস বা ইউনিয়নের উপসহকারী কৃষি কর্মকর্তা (SAAO)। বিনা খরচে ফোনে পরামর্শ: কৃষি কল সেন্টার ১৬১২৩।",
};

export const CROP_GUIDES: CropGuide[] = [
  {
    id: "00000000-0000-4000-8000-00000000c001",
    from: { month: 3, day: 15 },
    to: { month: 4, day: 30 },
    title: { en: "Jute sowing time: seed, fertiliser and care", bn: "পাট বোনার সময়: বীজ, সার ও পরিচর্যা" },
    summary: {
      en: "Sow tossa jute from mid-March to April on high or medium-high land that does not flood. Good varieties: BJRI Tossa Pat 8 (Robi-1) and O-9897.",
      bn: "মার্চের মাঝামাঝি থেকে এপ্রিল পর্যন্ত বন্যামুক্ত উঁচু বা মাঝারি উঁচু জমিতে তোষা পাট বুনুন। ভালো জাত: বিজেআরআই তোষা পাট ৮ (রবি-১) ও ও-৯৮৯৭।",
    },
    fertilizer: {
      en: "Per bigha: 650 kg cow dung or compost, Urea 27 kg (half at sowing, half 45 days later), TSP 7 kg, MoP 8 kg, Gypsum 13 kg, Zinc sulphate 1.5 kg. Mix everything except the second urea into the soil at the last ploughing.",
      bn: "প্রতি বিঘায়: ৬৫০ কেজি গোবর বা কম্পোস্ট, ইউরিয়া ২৭ কেজি (অর্ধেক বোনার সময়, বাকি অর্ধেক ৪৫ দিন পর), টিএসপি ৭ কেজি, এমওপি ৮ কেজি, জিপসাম ১৩ কেজি, দস্তা সার ১.৫ কেজি। দ্বিতীয় কিস্তির ইউরিয়া ছাড়া সব সার শেষ চাষে মাটিতে মিশিয়ে দিন।",
    },
    steps: {
      en: "Plough 4–5 times until the soil is fine. Use 0.6 kg seed per bigha (broadcast) or 0.5 kg in lines 30 cm apart. Thin plants to 7–10 cm apart at 15–20 days. Weed at 15–20 and 35–40 days. Drain water after heavy rain.",
      bn: "৪–৫টি চাষ দিয়ে মাটি ঝুরঝুরে করুন। প্রতি বিঘায় ছিটিয়ে ০.৬ কেজি বা ৩০ সেমি দূরে সারিতে ০.৫ কেজি বীজ দিন। ১৫–২০ দিনে চারা পাতলা করে ৭–১০ সেমি দূরত্ব রাখুন। ১৫–২০ ও ৩৫–৪০ দিনে নিড়ানি দিন। ভারী বৃষ্টির পর জমির পানি বের করে দিন।",
    },
    where: {
      en: `Seed: the BADC seed sales centre in your district or upazila, or a BJRI-approved seed dealer; buy sealed, labelled packets. ${DEALERS.en}`,
      bn: `বীজ: জেলা বা উপজেলার বিএডিসি বীজ বিক্রয় কেন্দ্র, বা বিজেআরআই অনুমোদিত বীজ ডিলার; সিলমোহর ও লেবেলসহ প্যাকেট কিনুন। ${DEALERS.bn}`,
    },
    task: { en: "Buy jute seed and fertiliser", bn: "পাটের বীজ ও সার কিনুন" },
  },
  {
    id: "00000000-0000-4000-8000-00000000c002",
    from: { month: 12, day: 15 },
    to: { month: 2, day: 15 },
    title: { en: "Boro rice transplanting: fertiliser and spacing", bn: "বোরো ধান রোপণ: সার ও দূরত্ব" },
    summary: {
      en: "Transplant 35–45 day old Boro seedlings from mid-December to mid-February. Good varieties: BRRI dhan 89, 92 and 58.",
      bn: "ডিসেম্বরের মাঝামাঝি থেকে ফেব্রুয়ারির মাঝামাঝি পর্যন্ত ৩৫–৪৫ দিন বয়সের বোরো চারা রোপণ করুন। ভালো জাত: ব্রি ধান ৮৯, ৯২ ও ৫৮।",
    },
    fertilizer: {
      en: "Per bigha: Urea 37 kg in three parts (15, 30 and 45 days after transplanting), TSP 13 kg, MoP 16 kg, Gypsum 9 kg, Zinc sulphate 1.3 kg. Give TSP, MoP, gypsum and zinc at the last puddling.",
      bn: "প্রতি বিঘায়: ইউরিয়া ৩৭ কেজি তিন কিস্তিতে (রোপণের ১৫, ৩০ ও ৪৫ দিন পর), টিএসপি ১৩ কেজি, এমওপি ১৬ কেজি, জিপসাম ৯ কেজি, দস্তা সার ১.৩ কেজি। টিএসপি, এমওপি, জিপসাম ও দস্তা শেষ চাষে দিন।",
    },
    steps: {
      en: "Plant 2–3 seedlings per hill, 20 cm between rows and 15 cm between hills. Keep 2–5 cm of water in the field. On cold nights keep the water a little deeper to protect the plants.",
      bn: "প্রতি গোছায় ২–৩টি চারা দিন, সারি থেকে সারি ২০ সেমি ও গোছা থেকে গোছা ১৫ সেমি দূরে। জমিতে ২–৫ সেমি পানি রাখুন। ঠান্ডা রাতে চারা বাঁচাতে পানি একটু বেশি রাখুন।",
    },
    where: {
      en: `Seed: BADC seed sales centres and BRRI-approved dealers; BRRI regional stations sell foundation seed. ${DEALERS.en}`,
      bn: `বীজ: বিএডিসি বীজ বিক্রয় কেন্দ্র ও ব্রি অনুমোদিত ডিলার; ব্রি আঞ্চলিক কেন্দ্রেও ভিত্তি বীজ পাওয়া যায়। ${DEALERS.bn}`,
    },
    task: { en: "Buy urea, TSP and MoP for Boro", bn: "বোরোর জন্য ইউরিয়া, টিএসপি ও এমওপি কিনুন" },
  },
  {
    id: "00000000-0000-4000-8000-00000000c003",
    from: { month: 12, day: 1 },
    to: { month: 1, day: 31 },
    title: { en: "Potato care now: top-dressing and late blight", bn: "এখন আলুর যত্ন: উপরি সার ও নাবি ধসা" },
    summary: {
      en: "Potatoes planted in November need their second urea and earthing up now, and fog brings late blight. Act before the leaves turn black.",
      bn: "নভেম্বরে লাগানো আলুতে এখন দ্বিতীয় কিস্তির ইউরিয়া ও মাটি তুলে দেওয়ার সময়, আর কুয়াশায় নাবি ধসা রোগ আসে। পাতা কালো হওয়ার আগেই ব্যবস্থা নিন।",
    },
    fertilizer: {
      en: "Whole season per bigha: Urea 35 kg (half at planting, half 30–35 days later with earthing up), TSP 29 kg, MoP 35 kg, Gypsum 16 kg, Zinc sulphate 1.3 kg, Boric acid 1.3 kg.",
      bn: "পুরো মৌসুমে প্রতি বিঘায়: ইউরিয়া ৩৫ কেজি (অর্ধেক রোপণের সময়, বাকি অর্ধেক ৩০–৩৫ দিন পর মাটি তোলার সময়), টিএসপি ২৯ কেজি, এমওপি ৩৫ কেজি, জিপসাম ১৬ কেজি, দস্তা সার ১.৩ কেজি, বোরিক এসিড ১.৩ কেজি।",
    },
    steps: {
      en: "After top-dressing, earth up the rows and water lightly. In foggy weather spray Mancozeb 2 g per litre every 7 days as protection; if dark spots appear, spray Metalaxyl + Mancozeb 2 g per litre. Stop watering 10 days before harvest.",
      bn: "উপরি সার দিয়ে সারিতে মাটি তুলে হালকা সেচ দিন। কুয়াশায় প্রতিরোধ হিসেবে ৭ দিন পরপর প্রতি লিটারে ২ গ্রাম ম্যানকোজেব স্প্রে করুন; কালো দাগ দেখা দিলে প্রতি লিটারে ২ গ্রাম মেটালেক্সিল + ম্যানকোজেব স্প্রে করুন। তোলার ১০ দিন আগে সেচ বন্ধ করুন।",
    },
    where: {
      en: `Fungicide: a licensed pesticide dealer; check the registration number and expiry date on the packet. ${DEALERS.en}`,
      bn: `ছত্রাকনাশক: লাইসেন্সধারী বালাইনাশক ডিলার; প্যাকেটে নিবন্ধন নম্বর ও মেয়াদ দেখে কিনুন। ${DEALERS.bn}`,
    },
    task: { en: "Top-dress urea and earth up potatoes", bn: "আলুতে উপরি ইউরিয়া দিয়ে মাটি তুলুন" },
  },
  {
    id: "00000000-0000-4000-8000-00000000c004",
    from: { month: 12, day: 1 },
    to: { month: 1, day: 31 },
    title: { en: "Onion transplanting: fertiliser and care", bn: "পেঁয়াজের চারা রোপণ: সার ও পরিচর্যা" },
    summary: {
      en: "Transplant 40–45 day old onion seedlings in December and January. Good varieties: BARI Piyaz-1 and BARI Piyaz-4.",
      bn: "ডিসেম্বর ও জানুয়ারিতে ৪০–৪৫ দিন বয়সের পেঁয়াজের চারা রোপণ করুন। ভালো জাত: বারি পেঁয়াজ-১ ও বারি পেঁয়াজ-৪।",
    },
    fertilizer: {
      en: "Per bigha: 650 kg cow dung, Urea 33 kg (in two parts, 25 and 50 days after transplanting), TSP 35 kg, MoP 20 kg, Gypsum 15 kg. Give all but urea at the last ploughing.",
      bn: "প্রতি বিঘায়: ৬৫০ কেজি গোবর, ইউরিয়া ৩৩ কেজি (রোপণের ২৫ ও ৫০ দিন পর দুই কিস্তিতে), টিএসপি ৩৫ কেজি, এমওপি ২০ কেজি, জিপসাম ১৫ কেজি। ইউরিয়া ছাড়া সব সার শেষ চাষে দিন।",
    },
    steps: {
      en: "Plant 15 cm between rows and 10 cm between plants. Water every 10–12 days; never let water stand. Weed twice. Stop watering 15 days before harvest so the bulbs store well.",
      bn: "সারি থেকে সারি ১৫ সেমি ও চারা থেকে চারা ১০ সেমি দূরে রোপণ করুন। ১০–১২ দিন পরপর সেচ দিন; পানি জমতে দেবেন না। দুবার নিড়ানি দিন। ভালোভাবে রাখার জন্য তোলার ১৫ দিন আগে সেচ বন্ধ করুন।",
    },
    where: {
      en: `Seedlings and seed: BADC seed sales centres, BARI regional stations, or trusted local nurseries. ${DEALERS.en}`,
      bn: `চারা ও বীজ: বিএডিসি বীজ বিক্রয় কেন্দ্র, বারি আঞ্চলিক কেন্দ্র বা বিশ্বস্ত স্থানীয় নার্সারি। ${DEALERS.bn}`,
    },
    task: { en: "Prepare land and buy onion seedlings", bn: "জমি তৈরি করে পেঁয়াজের চারা কিনুন" },
  },
];

const UPCOMING_DAYS = 90;
const DAY_MS = 86_400_000;

/** Today's month and day in Dhaka. */
function dhakaToday(now: Date): { year: number; month: number; day: number } {
  const [year, month, day] = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(now).split("-").map(Number);
  return { year, month, day };
}

/**
 * The guides in season now (`startsInDays` 0), then the ones whose season starts within 90 days, soonest first.
 * Windows may wrap past December (Boro: 15 Dec – 15 Feb).
 */
export function seasonalGuides(now = new Date()): { guide: CropGuide; startsInDays: number }[] {
  const today = dhakaToday(now);
  const todayMs = Date.UTC(today.year, today.month - 1, today.day);
  const result: { guide: CropGuide; startsInDays: number }[] = [];
  for (const guide of CROP_GUIDES) {
    // Check the window that began last year, this year and next year.
    let best: number | null = null;
    for (const year of [today.year - 1, today.year, today.year + 1]) {
      const start = Date.UTC(year, guide.from.month - 1, guide.from.day);
      const endYear = guide.to.month < guide.from.month ? year + 1 : year;
      const end = Date.UTC(endYear, guide.to.month - 1, guide.to.day);
      if (todayMs >= start && todayMs <= end) best = 0;
      else if (start > todayMs && start - todayMs <= UPCOMING_DAYS * DAY_MS && best === null) best = Math.round((start - todayMs) / DAY_MS);
    }
    if (best !== null) result.push({ guide, startsInDays: best });
  }
  return result.sort((a, b) => a.startsInDays - b.startsInDays);
}
