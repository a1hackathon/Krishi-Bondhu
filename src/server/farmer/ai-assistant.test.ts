import { describe, expect, it, vi } from "vitest";
import { PRE_SUGGESTED_PROMPTS } from "./ai-types";
import { generateAiReply, getFallbackAgriculturalReply } from "./ai-provider";
import type { FarmerShadowCopy } from "./shadow-copy";

const mockShadow: FarmerShadowCopy = {
  farmerName: "Abdur Rahim",
  location: {
    division: "Rajshahi",
    district: "Bogra",
    upazila: "Sariakandi",
  },
  totalLandDecimals: 150,
  plots: [{ label: "North plot", amount: 150, unit: "decimal" }],
  activeCrops: [
    { cropName: "Boro Rice", variety: "BRRI dhan28", plot: "North plot", startDate: "2026-01-01", daysPassed: 20, totalDays: 120, stage: "sowing" },
  ],
  tasksSummary: { pending: 2, completed: 1, upcomingTitles: ["Check nursery seedbed"] },
  cashflowSummary: { totalCost: 5000, totalIncome: 12000, netProfit: 7000 },
  currentSeason: "Rabi (Winter)",
};

describe("M5 Krishi AI Assistant", () => {
  it("defines pre-suggested prompts for all 5 required domains in both English and Bangla", () => {
    expect(PRE_SUGGESTED_PROMPTS).toHaveLength(5);
    const topicIds = PRE_SUGGESTED_PROMPTS.map((p) => p.topicId);
    expect(topicIds).toEqual(["cultivate", "disease", "guide", "weather", "finance"]);

    for (const prompt of PRE_SUGGESTED_PROMPTS) {
      expect(prompt.en.length).toBeGreaterThan(10);
      expect(prompt.bn.length).toBeGreaterThan(10);
      expect(/[\u0980-\u09FF]/.test(prompt.bn)).toBe(true);
    }
  });

  describe("Fallback Agricultural Reasoning Engine", () => {
    it("generates fallback reply with clarifying options for crop cultivation inquiries", () => {
      const resEn = getFallbackAgriculturalReply("What is good to cultivate right now?", mockShadow, false);
      expect(resEn.content).toContain("Rabi");
      expect(resEn.options).toBeDefined();
      expect(resEn.options!.length).toBeGreaterThanOrEqual(3);
      expect(resEn.options).toContain("Boro Rice Cultivation");

      const resBn = getFallbackAgriculturalReply("এই মৌসুমে কী চাষ করা ভালো?", mockShadow, true);
      expect(resBn.content).toContain("রবি");
      expect(resBn.options).toBeDefined();
      expect(resBn.options!.length).toBeGreaterThanOrEqual(3);
      expect(resBn.options).toContain("বোরো ধান চাষ");
    });

    it("generates fallback reply with clarifying options for disease/pest inquiries", () => {
      const res = getFallbackAgriculturalReply("My crops have disease and insects, what should I do?", mockShadow, false);
      expect(res.content.toLowerCase()).toMatch(/disease|pest|blight/);
      expect(res.options).toBeDefined();
      expect(res.options!.some((opt) => opt.toLowerCase().includes("blight") || opt.toLowerCase().includes("pest"))).toBe(true);
    });

    it("generates fallback reply with shadow copy cashflow context for finance inquiries", () => {
      const res = getFallbackAgriculturalReply("How can I minimize cost and increase profit?", mockShadow, false);
      expect(res.content).toContain("5000"); // totalCost from mockShadow
      expect(res.content).toContain("12000"); // totalIncome from mockShadow
      expect(res.options).toBeDefined();
      expect(res.options!.length).toBeGreaterThan(0);
    });

    it("generates fallback reply with weather and seasonal guidance", () => {
      const res = getFallbackAgriculturalReply("What is the weather precaution for cold and fog?", mockShadow, false);
      expect(res.content.toLowerCase()).toMatch(/fog|weather|seedbed|cold/);
      expect(res.options).toBeDefined();
    });
  });

  describe("generateAiReply End-to-End Resilience", () => {
    it("returns a valid response with options when invoked", async () => {
      // Force the offline fallback so the test does not depend on the live provider.
      vi.stubEnv("AI_API_KEY", "");
      const res = await generateAiReply({
        prompt: "How should I prepare soil for planting?",
        conversationContext: "",
        shadowCopy: mockShadow,
        locale: "en",
      });

      expect(res.content.length).toBeGreaterThan(20);
      expect(res.options).toBeDefined();
    }, 15000);

    const okBody = (content: string) =>
      new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });
    const limited = (retryAfter: string) =>
      new Response("{}", { status: 429, headers: { "retry-after": retryAfter } });
    const ask = (prompt: string, locale: string) =>
      generateAiReply({ prompt, conversationContext: "", shadowCopy: mockShadow, locale });

    it("retries once after a short rate limit and strips reasoning tags", async () => {
      vi.stubEnv("AI_API_KEY", "test-key");
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(limited("0.01"))
        .mockResolvedValueOnce(okBody("<think>plan</think>ধানে পানি দিন।"));
      vi.stubGlobal("fetch", fetchMock);
      try {
        const res = await ask("amar dhane ki korbo?", "bn");
        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(res.content).toBe("ধানে পানি দিন।");
      } finally {
        vi.unstubAllGlobals();
        vi.unstubAllEnvs();
      }
    });

    it("says the AI is busy instead of a canned topic when the provider stays unavailable", async () => {
      vi.stubEnv("AI_API_KEY", "test-key");
      const fetchMock = vi.fn().mockResolvedValue(limited("60"));
      vi.stubGlobal("fetch", fetchMock);
      try {
        const res = await ask("My cow is not eating", "en");
        expect(fetchMock).toHaveBeenCalledTimes(1); // 60s is too long to wait
        expect(res.content).toMatch(/busy/i);
        expect(res.options).toBeUndefined();

        fetchMock.mockReset().mockRejectedValue(new Error("network"));
        const bn = await ask("আমার গরু খাচ্ছে না", "bn");
        expect(bn.content).toContain("এক মিনিট পর");
      } finally {
        vi.unstubAllGlobals();
        vi.unstubAllEnvs();
      }
    });
  });
});
