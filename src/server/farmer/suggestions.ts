import "server-only";

import { withAuthRlsContext } from "@/server/auth/rls";
import { getFarmerShadowCopy, type FarmerShadowCopy } from "./shadow-copy";
import type { SuggestionCadence } from "@/generated/prisma/client";
import type { SuggestionItem } from "./ai-types";
import { CROP_GUIDES, seasonalGuides } from "./crop-guides";
import { VIDEO_TIPS, videoTipCaption, videoTipTitle } from "./video-tips";

export type { SuggestionItem };

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const SEVEN_DAYS_MS = 7 * ONE_DAY_MS;
const THIRTY_DAYS_MS = 30 * ONE_DAY_MS;

type LocalizedText = { en: string; bn: string };

type SeedSuggestion = {
  cadence: "DAILY" | "WEEKLY" | "MONTHLY";
  title: LocalizedText;
  description: LocalizedText;
  isActionable: boolean;
  suggestedTaskTitle?: LocalizedText;
  suggestedTaskDueDays?: number;
};

function getSeedSuggestions(shadow: FarmerShadowCopy): SeedSuggestion[] {
  const cropNames = shadow.activeCrops.map((c) => c.cropName.toLowerCase());
  const hasRice = cropNames.some((c) => c.includes("rice") || c.includes("ধান") || c.includes("boro") || c.includes("aman"));
  const hasPotato = cropNames.some((c) => c.includes("potato") || c.includes("আলু"));

  return [
    // Daily Suggestions
    {
      cadence: "DAILY",
      title: {
        en: "Morning soil moisture & leaf inspection",
        bn: "সকালে মাটির আর্দ্রতা ও পাতার অবস্থা পরীক্ষা",
      },
      description: {
        en: "Check soil moisture before midday. Inspect leaf undersides for early insect eggs or dew accumulation.",
        bn: "দুপুরের আগেই মাটির আর্দ্রতা দেখুন। পাতার নিচে পোকার ডিম বা অতিরিক্ত শিশির জমেছে কি না খেয়াল করুন।",
      },
      isActionable: true,
      suggestedTaskTitle: {
        en: "Inspect plot moisture and leaf undersides",
        bn: "জমির আর্দ্রতা ও পাতা পরীক্ষা করুন",
      },
      suggestedTaskDueDays: 1,
    },
    {
      cadence: "DAILY",
      title: {
        en: "Drain excess standing irrigation water",
        bn: "জমিতে জমে থাকা অতিরিক্ত সেচের পানি নিষ্কাশন",
      },
      description: {
        en: "Standing water in winter vegetable and potato plots can induce root rot. Maintain shallow drainage furrows.",
        bn: "শীতকালীন সবজি ও আলুর জমিতে পানি জমে থাকলে শিকড় পচে যেতে পারে। পানি নিষ্কাশনের নালা পরিষ্কার রাখুন।",
      },
      isActionable: true,
      suggestedTaskTitle: {
        en: "Clear plot drainage furrows",
        bn: "জমির নিষ্কাশন নালা পরিষ্কার করুন",
      },
      suggestedTaskDueDays: 1,
    },

    // Weekly Suggestions
    {
      cadence: "WEEKLY",
      title: {
        en: hasPotato
          ? "Preventive spray against potato late blight"
          : "Prepare organic neem extract for pest management",
        bn: hasPotato
          ? "আলুর নাবি ধসা (লেট ব্লাইট) প্রতিরোধে আগাম ব্যবস্থা"
          : "পোকা দমনে নিম পাতার নির্যাস বা জৈব বালাইনাশক তৈরি",
      },
      description: {
        en: hasPotato
          ? "Continuous fog and low temperature trigger blight. Spray preventive Mancozeb (2g/L) during cloudy periods."
          : "Neem leaf boiled water or seed kernel extract repels aphids and caterpillars without chemical residue.",
        bn: hasPotato
          ? "কুয়াশাচ্ছন্ন আবহাওয়ায় ম্যানকোজেব জাতীয় ছত্রাকনাশক প্রতি লিটারে ২ গ্রাম হারে স্প্রে করে আগাম সতর্ক থাকুন।"
          : "নিম পাতার সেদ্ধ পানি বা খৈল পোকা দমনে অত্যন্ত কার্যকর এবং রাসায়নিক বিষমুক্ত।",
      },
      isActionable: true,
      suggestedTaskTitle: {
        en: hasPotato ? "Apply preventive spray on potato plot" : "Apply organic bio-pesticide spray",
        bn: hasPotato ? "আলুর জমিতে ছত্রাকনাশক স্প্রে করুন" : "জৈব বালাইনাশক স্প্রে করুন",
      },
      suggestedTaskDueDays: 3,
    },
    {
      cadence: "WEEKLY",
      title: {
        en: "Split application of nitrogen & balanced weeding",
        bn: "কিস্তিতে ইউরিয়া সার প্রয়োগ ও নিড়ানি দেওয়া",
      },
      description: {
        en: "Weed the plots while soil is friable. Apply split urea only when the soil has sufficient moisture.",
        bn: "মাটিতে জো আসার পর আগাছা পরিষ্কার করুন এবং মাটি আর্দ্র থাকা অবস্থায় ইউরিয়ার পরবর্তী কিস্তি প্রয়োগ করুন।",
      },
      isActionable: true,
      suggestedTaskTitle: {
        en: "Weed field and top-dress urea",
        bn: "আগাছা পরিষ্কার ও ইউরিয়া প্রয়োগ",
      },
      suggestedTaskDueDays: 5,
    },
    {
      cadence: "WEEKLY",
      title: {
        en: "Pest monitoring: install yellow sticky traps",
        bn: "ক্ষতিকর পোকা নিয়ন্ত্রণে হলুদ আঠালো ফাঁদ স্থাপন",
      },
      description: {
        en: "Yellow sticky traps monitor whiteflies, thrips, and aphids early, saving on expensive pesticide costs.",
        bn: "হলুদ ফাঁদ ব্যবহার করলে সাদা মাছি ও জাবপোকা সহজেই ধরা পড়ে এবং বালাইনাশকের খরচ বাঁচে।",
      },
      isActionable: false,
    },

    // Monthly Suggestions
    {
      cadence: "MONTHLY",
      title: {
        en: hasRice
          ? "Boro seedling hardening & transplanting schedule"
          : "Soil fertility booster: apply well-rotted vermicompost",
        bn: hasRice
          ? "বোরো ধানের চারা শক্তকরণ ও রোপণ প্রস্তুতি"
          : "মাটির উর্বরতা বৃদ্ধিতে কেঁচো সার বা ট্রাইকো-কম্পোস্ট প্রয়োগ",
      },
      description: {
        en: hasRice
          ? "Stop watering seedbeds 3-4 days before lifting. Lift seedlings gently without snapping root collars."
          : "Incorporate 50kg vermicompost per 10 decimals to improve water retention and soil microbe diversity.",
        bn: hasRice
          ? "চারা তোলার ৩-৪ দিন আগে বীজতলার পানি সরিয়ে দিন যাতে চারা শক্ত হয়। তোলার সময় শিকড় সাবধানে রাখুন।"
          : "প্রতি ১০ শতাংশ জমিতে ৫০ কেজি কেঁচো সার প্রয়োগ করলে মাটির রস ধরে রাখার ক্ষমতা ও স্বাস্থ্য বহুগুণ বাড়ে।",
      },
      isActionable: true,
      suggestedTaskTitle: {
        en: hasRice ? "Prepare plots for seedling transplantation" : "Apply vermicompost to cultivated plots",
        bn: hasRice ? "রোপণের জন্য জমি প্রস্তুত করুন" : "জমিতে কেঁচো সার প্রয়োগ করুন",
      },
      suggestedTaskDueDays: 14,
    },
    {
      cadence: "MONTHLY",
      title: {
        en: "Monthly farm budget review & input planning",
        bn: "মাসিক কৃষি আয়-ব্যয় পর্যালোচনা ও সার-বীজ পরিকল্পনা",
      },
      description: {
        en: "Review total costs against expected harvest prices. Pre-book seeds and fertilizers from verified dealers.",
        bn: "চলতি মাসের মোট খরচ পরীক্ষা করে আগামী মাসের বীজ ও সার আগাম সংগ্রহ করে বাজেট নিয়ন্ত্রণে রাখুন।",
      },
      isActionable: false,
    },
  ];
}

export function parseLocalized(raw: string, locale?: string): string {
  if (raw.startsWith("{") && raw.endsWith("}")) {
    try {
      const parsed = JSON.parse(raw);
      if (locale === "bn" && parsed.bn) return parsed.bn;
      if (locale === "en" && parsed.en) return parsed.en;
      return parsed.bn || parsed.en || raw;
    } catch {
      return raw;
    }
  }
  return raw;
}

export async function listFarmerSuggestions(
  userId: string,
  locale?: string
): Promise<SuggestionItem[]> {
  const now = new Date();
  const suggestions = await withAuthRlsContext({ userId }, async (tx) => {
    let rows = await tx.aiSuggestion.findMany({
      where: {
        userId,
        expiresAt: { gt: now },
      },
      orderBy: { createdAt: "desc" },
    });

    // Each cadence renews on its own once its suggestions expire (a day, a week, a month).
    const missing = (["DAILY", "WEEKLY", "MONTHLY"] as const).filter((cadence) => !rows.some((row) => row.cadence === cadence));
    if (missing.length > 0) {
      const shadow = await getFarmerShadowCopy(userId);
      const seeds = getSeedSuggestions(shadow).filter((seed) => missing.includes(seed.cadence));

      for (const seed of seeds) {
        const expiresAt = new Date(
          now.getTime() +
            (seed.cadence === "DAILY"
              ? ONE_DAY_MS
              : seed.cadence === "WEEKLY"
              ? SEVEN_DAYS_MS
              : THIRTY_DAYS_MS)
        );

        await tx.aiSuggestion.create({
          data: {
            userId,
            cadence: seed.cadence as SuggestionCadence,
            title: JSON.stringify(seed.title),
            description: JSON.stringify(seed.description),
            isActionable: seed.isActionable,
            suggestedTaskTitle: seed.suggestedTaskTitle
              ? JSON.stringify(seed.suggestedTaskTitle)
              : null,
            suggestedTaskDueDays: seed.suggestedTaskDueDays ?? null,
            expiresAt,
          },
        });
      }

      rows = await tx.aiSuggestion.findMany({
        where: { userId, expiresAt: { gt: now } },
        orderBy: { createdAt: "desc" },
      });
    }

    const saved = await tx.savedItem.findMany({
      where: { userId, suggestionTitle: { in: [...rows.map((row) => row.title), ...VIDEO_TIPS.map(videoTipTitle), ...CROP_GUIDES.map((g) => JSON.stringify(g.title))] } },
      select: { suggestionTitle: true },
    });
    return { rows, savedTitles: new Set(saved.map((item) => item.suggestionTitle)) };
  });

  const items: SuggestionItem[] = suggestions.rows.map((s) => ({
    id: s.id,
    cadence: s.cadence as "DAILY" | "WEEKLY" | "MONTHLY",
    title: parseLocalized(s.title, locale),
    description: s.description ? parseLocalized(s.description, locale) : null,
    isActionable: s.isActionable,
    suggestedTaskTitle: s.suggestedTaskTitle
      ? parseLocalized(s.suggestedTaskTitle, locale)
      : null,
    suggestedTaskDueDays: s.suggestedTaskDueDays,
    createdAt: s.createdAt.toISOString(),
    expiresAt: s.expiresAt.toISOString(),
    saved: suggestions.savedTitles.has(s.title),
    videoUrl: null,
  }));
  // Seasonal crop guides come first: in season now, then starting within 90 days.
  const loc = (text: { en: string; bn: string }) => (locale === "en" ? text.en : text.bn);
  const guides: SuggestionItem[] = seasonalGuides().map(({ guide, startsInDays }) => ({
    id: guide.id,
    cadence: "WEEKLY",
    title: loc(guide.title),
    description: loc(guide.summary),
    isActionable: true,
    suggestedTaskTitle: loc(guide.task),
    suggestedTaskDueDays: Math.max(1, startsInDays),
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 7 * ONE_DAY_MS).toISOString(),
    saved: suggestions.savedTitles.has(JSON.stringify(guide.title)),
    videoUrl: null,
    guide: { startsInDays, fertilizer: loc(guide.fertilizer), steps: loc(guide.steps), where: loc(guide.where) },
  }));
  items.unshift(...guides);
  // Videos sit among the text suggestions (second and fifth place), not in a section of their own.
  VIDEO_TIPS.forEach((tip, i) => {
    items.splice(Math.min(1 + i * 3, items.length), 0, {
      id: tip.id,
      cadence: tip.cadence,
      title: parseLocalized(videoTipTitle(tip), locale),
      description: parseLocalized(videoTipCaption(tip), locale),
      isActionable: false,
      suggestedTaskTitle: null,
      suggestedTaskDueDays: null,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 7 * ONE_DAY_MS).toISOString(),
      saved: suggestions.savedTitles.has(videoTipTitle(tip)),
      videoUrl: tip.src,
    });
  });
  return items;
}

export async function refreshFarmerSuggestions(
  userId: string,
  locale?: string
): Promise<SuggestionItem[]> {
  const now = new Date();
  const shadow = await getFarmerShadowCopy(userId);
  const seeds = getSeedSuggestions(shadow);

  await withAuthRlsContext({ userId }, async (tx) => {
    // Delete existing suggestions so fresh ones are populated
    await tx.aiSuggestion.deleteMany({ where: { userId } });

    for (const seed of seeds) {
      const expiresAt = new Date(
        now.getTime() +
          (seed.cadence === "DAILY"
            ? ONE_DAY_MS
            : seed.cadence === "WEEKLY"
            ? SEVEN_DAYS_MS
            : THIRTY_DAYS_MS)
      );

      await tx.aiSuggestion.create({
        data: {
          userId,
          cadence: seed.cadence as SuggestionCadence,
          title: JSON.stringify(seed.title),
          description: JSON.stringify(seed.description),
          isActionable: seed.isActionable,
          suggestedTaskTitle: seed.suggestedTaskTitle
            ? JSON.stringify(seed.suggestedTaskTitle)
            : null,
          suggestedTaskDueDays: seed.suggestedTaskDueDays ?? null,
          expiresAt,
        },
      });
    }
  });

  return listFarmerSuggestions(userId, locale);
}
