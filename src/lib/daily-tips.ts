/** Short farming tips for the "Tip of the day" card; one per calendar day, in turn. */
const TIPS: ReadonlyArray<{ en: string; bn: string }> = [
  { en: "Water early in the morning: less is lost to the sun and leaves dry before night, so fewer fungal diseases.", bn: "ভোরে সেচ দিন: রোদে পানি কম উড়ে যায়, রাতের আগে পাতা শুকিয়ে যায়, তাই ছত্রাকের রোগ কম হয়।" },
  { en: "Do not grow the same crop on the same land season after season; a pulse in between brings back soil nitrogen.", bn: "একই জমিতে মৌসুমের পর মৌসুম একই ফসল করবেন না; মাঝে ডাল জাতীয় ফসল দিলে মাটির নাইট্রোজেন ফিরে আসে।" },
  { en: "Mix well-rotted cow dung or compost into the soil before sowing; it holds water and feeds the soil for months.", bn: "বপনের আগে ভালোভাবে পচানো গোবর বা কম্পোস্ট মাটিতে মিশিয়ে দিন; এটি পানি ধরে রাখে আর মাসের পর মাস মাটিকে খাবার দেয়।" },
  { en: "Check the underside of leaves twice a week; most pests lay their eggs there.", bn: "সপ্তাহে দুবার পাতার নিচের দিক দেখুন; বেশিরভাগ পোকা সেখানেই ডিম পাড়ে।" },
  { en: "Split urea into two or three doses instead of one; less is washed away and the crop uses more of it.", bn: "ইউরিয়া একবারে না দিয়ে দুই-তিন ভাগে দিন; কম ধুয়ে যায় আর ফসল বেশি কাজে লাগায়।" },
  { en: "Do not apply fertiliser or pesticide when heavy rain is expected within a day.", bn: "এক দিনের মধ্যে ভারী বৃষ্টির সম্ভাবনা থাকলে সার বা কীটনাশক দেবেন না।" },
  { en: "Keep drainage channels clear: standing water rots roots of potato and winter vegetables.", bn: "নিষ্কাশন নালা পরিষ্কার রাখুন: জমে থাকা পানিতে আলু ও শীতের সবজির শিকড় পচে যায়।" },
  { en: "Use certified seed from a trusted dealer; a cheap seed can cost a whole season.", bn: "বিশ্বস্ত ডিলারের কাছ থেকে প্রত্যয়িত বীজ কিনুন; সস্তা বীজে পুরো মৌসুম নষ্ট হতে পারে।" },
  { en: "Yellow sticky traps in the field show early which flying pests are coming.", bn: "জমিতে হলুদ আঠালো ফাঁদ দিলে আগেভাগেই বোঝা যায় কোন উড়ন্ত পোকা আসছে।" },
  { en: "Wear a mask and gloves when spraying, and never spray against the wind.", bn: "স্প্রে করার সময় মাস্ক ও গ্লাভস পরুন, আর কখনো বাতাসের বিপরীতে স্প্রে করবেন না।" },
  { en: "Write down every cost and income on the day; at season end you will know what really paid.", bn: "প্রতিটি খরচ ও আয় সেদিনই লিখে রাখুন; মৌসুম শেষে বুঝবেন কোনটায় আসলে লাভ হলো।" },
  { en: "Remove weeds before they flower, or their seeds will trouble the next season too.", bn: "আগাছায় ফুল আসার আগেই তুলে ফেলুন, নইলে তাদের বীজ পরের মৌসুমেও ঝামেলা করবে।" },
  { en: "Harvest in dry weather and dry the grain well before storing to stop mould.", bn: "শুকনো আবহাওয়ায় ফসল কাটুন আর গুদামে রাখার আগে দানা ভালো করে শুকান, যাতে ছত্রাক না ধরে।" },
  { en: "A soil test every two or three years tells you which fertiliser you can skip.", bn: "দুই-তিন বছর পর পর মাটি পরীক্ষা করালে বোঝা যায় কোন সার না দিলেও চলে।" },
];

/** The tip for a calendar day (YYYY-MM-DD), the same all day. */
export function tipOfTheDay(isoDay: string, locale: string): string {
  const day = Math.floor(Date.parse(`${isoDay}T00:00:00Z`) / 86_400_000);
  const tip = TIPS[((day % TIPS.length) + TIPS.length) % TIPS.length];
  return locale === "bn" ? tip.bn : tip.en;
}
