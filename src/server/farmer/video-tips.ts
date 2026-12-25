// shortcut: the same two demo videos for every farmer; pick by the farmer's crops once there is a video library.
/** Video suggestions shown among the normal ones. Saved like a suggestion, by their stored (JSON) title. */
export const VIDEO_TIPS = [
  {
    id: "00000000-0000-4000-8000-00000000d001",
    cadence: "WEEKLY",
    src: "/videos/suggestion_paddy.mp4",
    title: { bn: "সঠিক নিয়মে ধানের চারা রোপণ", en: "Planting rice seedlings the right way" },
    caption: {
      bn: "সঠিক সময়ে, সঠিক নিয়মে ধানের চারা রোপণ করুন। যত্ন নিন ফসলের, বাড়ান ভালো ফলনের সম্ভাবনা। 🌾",
      en: "Plant rice seedlings at the right time and the right way. Care for the crop to raise the chance of a good yield. 🌾",
    },
  },
  {
    id: "00000000-0000-4000-8000-00000000d002",
    cadence: "DAILY",
    src: "/videos/suggestion_tomato.mp4",
    title: { bn: "টমেটো পাতার বাদামি দাগ চিনুন", en: "Spot brown leaf spots on tomatoes" },
    caption: {
      bn: "টমেটো গাছের পাতায় বাদামি দাগ দেখলেই সতর্ক হোন! সময়মতো রোগ শনাক্ত করুন, সঠিক পরিচর্যায় বাঁচান আপনার ফসল। 🍅",
      en: "Watch out as soon as you see brown spots on tomato leaves! Spot the disease early and save your crop with the right care. 🍅",
    },
  },
] as const;

export const videoTipTitle = (tip: (typeof VIDEO_TIPS)[number]) => JSON.stringify(tip.title);
export const videoTipCaption = (tip: (typeof VIDEO_TIPS)[number]) => JSON.stringify(tip.caption);
