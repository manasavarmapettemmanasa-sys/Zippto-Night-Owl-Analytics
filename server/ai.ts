import { GoogleGenAI } from '@google/genai';
import { AnalyticsSnapshotResponse } from '../shared/types.js';

let aiClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY;
  if (!key || key === 'MY_GEMINI_API_KEY') return null;
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey: key,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return aiClient;
}

function buildGroundingContext(snap: AnalyticsSnapshotResponse): string {
  if (snap.status !== 'ready' || !snap.kpis || !snap.cleaningReport) {
    return JSON.stringify({
      datasetStatus: snap.status,
      message: 'No dataset has been uploaded yet. Do not invent any business numbers. Instruct the user to upload the original Ziptto ZIP dataset.',
    });
  }

  return JSON.stringify({
    datasetSource: snap.datasetMeta.sourceLabel,
    uploadedAt: snap.datasetMeta.uploadedAt,
    dateRangeIst: { min: snap.datasetMeta.minDate, max: snap.datasetMeta.maxDate },
    costAssumptions: {
      source: snap.costParams.source,
      grossMarginPct: snap.costParams.grossMarginPct,
      packagingCostPerOrder: snap.costParams.packagingCostPerOrder,
      nightStoreCostPerStoreNight: snap.costParams.nightStoreCostPerStoreNight,
      riderCostSource: snap.costParams.riderCostSource,
      limitations: snap.costParams.limitations,
    },
    cleaningSummary: {
      originalOrderRows: snap.cleaningReport.originalOrderRows,
      duplicateRowsRemoved: snap.cleaningReport.duplicateRowsRemoved,
      testOrdersRemoved: snap.cleaningReport.testOrdersRemoved,
      refundRowsIdentified: snap.cleaningReport.refundRowsIdentified,
      refundRowsLinked: snap.cleaningReport.refundRowsLinked,
      utcTimestampsIdentified: snap.cleaningReport.utcTimestampsIdentified,
      utcTimestampsConverted: snap.cleaningReport.utcTimestampsConverted,
      cityCorrectionsCount: snap.cleaningReport.cityCorrectionsCount,
      cityCorrectionsTop: snap.cleaningReport.cityCorrections.slice(0, 10),
      finalCleanedDeliveredAll16Weeks: snap.cleaningReport.finalCleanedDeliveredAll16Weeks,
      finalCleanedDeliveredSinceLaunch: snap.cleaningReport.finalCleanedDeliveredSinceLaunch,
      timezoneBySystem: snap.cleaningReport.timezoneBySystem,
    },
    postLaunchKpis: snap.kpis,
    nightVsDay: snap.segmentComparison,
    cityMetrics: snap.cityMetrics,
    hourlyTopBottom: {
      nightHours: snap.hourlyMetrics.filter((h) => h.isNight),
      bestHourByCm: [...snap.hourlyMetrics].sort((a, b) => b.contributionMargin - a.contributionMargin)[0],
      worstHourByCm: [...snap.hourlyMetrics].sort((a, b) => a.contributionMargin - b.contributionMargin)[0],
    },
    customerAnalytics: snap.customerAnalytics
      ? {
          totalUniqueCustomers: snap.customerAnalytics.totalUniqueCustomers,
          customersWithNightOrder: snap.customerAnalytics.customersWithNightOrder,
          customersWithTwoPlusNightOrders: snap.customerAnalytics.customersWithTwoPlusNightOrders,
          nightRepeatRatePct: snap.customerAnalytics.nightRepeatRatePct,
          returningCustomerRatePct: snap.customerAnalytics.returningCustomerRatePct,
          behaviorSegments: snap.customerAnalytics.behaviorSegments,
        }
      : null,
    experiment: snap.experiment,
    sqlAnswersSummary: snap.sqlQuestions.map((q) => ({
      id: q.id,
      question: q.question,
      available: q.available,
      answerHeadline: q.answerHeadline,
      answerDetail: q.answerDetail,
    })),
    cfoRecommendation: snap.cfoReport,
  });
}

export async function askZipttoAi(
  question: string,
  history: { role: 'user' | 'assistant'; text: string }[],
  snapshot: AnalyticsSnapshotResponse
): Promise<{ answer: string; model: string }> {
  const ai = getAiClient();
  if (!ai) {
    throw new Error(
      'GEMINI_API_KEY is not configured in the server environment. Please configure it in Settings > Secrets to enable Ask Ziptto AI.'
    );
  }

  const contextJson = buildGroundingContext(snapshot);
  const systemInstruction = `You are ASK ZIPTTO AI, an enterprise analytics assistant for Ziptto Night Owl Analytics ("Are Late-Night Orders Making or Losing Money?").
STRICT GROUNDING RULES:
1. Answer ONLY using the exact calculated metrics provided in the VERIFIED ANALYTICS CONTEXT JSON below.
2. NEVER invent, estimate, extrapolate, or fabricate any metric that is not present in the context.
3. If the dataset status is not "ready" or if a specific metric has available=false (e.g., missing SLA/on-time column or missing experiment file), explicitly state the limitation and explain why it cannot be answered yet.
4. Always show supporting numbers, units (₹, %, orders), formulas (Net Revenue = GM% * (Net GMV - Discount) + Delivery Fee; Contribution Margin = Net Revenue - Rider Cost - Packaging - Night Store Overhead), and clear executive takeaways.
5. Note that Night = 00:00 to 04:00 IST after UTC-to-IST conversion; Since Launch = 28 Sep 2026 00:00 IST; zero-order store-nights are included in Night store overhead.
6. Format answers crisply in plain readable paragraphs and concise bullet points (no giant markdown headers). Keep answers focused and executive-ready.

VERIFIED ANALYTICS CONTEXT:
${contextJson}`;

  const recentTurns = history
    .slice(-8)
    .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.text}`)
    .join('\n\n');

  const input = recentTurns
    ? `Conversation so far:\n${recentTurns}\n\nLatest question: ${question}`
    : question;

  const model = 'gemini-helium';
  const interaction = await ai.interactions.create({
    model,
    input,
    system_instruction: systemInstruction,
    generation_config: { thinking_level: 'low' },
    store: false,
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('The AI assistant returned an empty response. Please try rephrasing your question.');
  }

  return { answer: text, model };
}
