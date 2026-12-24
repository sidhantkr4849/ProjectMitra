import { z } from 'zod';

const sectionSchema = z.object({
  projectOverview: z.string().min(1).max(1600),
  progressAnalysis: z.string().min(1).max(2400),
  aiObservedActivities: z.string().min(1).max(2400),
  delayAnalysis: z.string().min(1).max(2000),
  financialSummary: z.string().min(1).max(1600),
  potentialRisks: z.array(z.string().min(2).max(700)).max(15),
  recommendedActions: z.array(z.string().min(2).max(700)).max(15),
  evidenceReferences: z.array(z.string().min(1).max(100)).max(100)
});

export type MonitoringReportSections = z.infer<typeof sectionSchema>;
export class ReportGenerationError extends Error {
  readonly code: 'AI_NOT_CONFIGURED' | 'AI_PROVIDER_ERROR' | 'AI_INVALID_RESPONSE';
  constructor(code: 'AI_NOT_CONFIGURED' | 'AI_PROVIDER_ERROR' | 'AI_INVALID_RESPONSE', message: string) {
    super(message);
    this.code = code;
    this.name = 'ReportGenerationError';
  }
}

export async function generateMonitoringReport(input: {
  project: Record<string, unknown>;
  period: { start: string; end: string };
  progressReports: Record<string, unknown>[];
  milestones: Record<string, unknown>[];
  inspections: Record<string, unknown>[];
  evidence: Record<string, unknown>[];
  cameraAnalyses: Record<string, unknown>[];
}, fetcher: typeof fetch = fetch): Promise<{ sections: MonitoringReportSections; provider: 'GEMINI'; modelVersion: string }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new ReportGenerationError('AI_NOT_CONFIGURED', 'AI report generation is unavailable because GEMINI_API_KEY is not configured on the backend.');
  const model = process.env.GEMINI_REPORT_MODEL || process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const referenceIds = new Set(input.evidence.map(item => String(item.id || '')).filter(Boolean));
  const prompt = [
    'Prepare a cautious, submission-ready infrastructure monitoring report from only the supplied structured records.',
    'Return JSON only with projectOverview, progressAnalysis, aiObservedActivities, delayAnalysis, financialSummary, potentialRisks, recommendedActions, evidenceReferences.',
    'Use evidenceReferences only for supplied evidence IDs. Do not invent IDs, facts, dates, locations, costs, completion values, observations, or government actions.',
    'Use "not recorded" when a required fact is unavailable. Distinguish employee/contractor-reported progress from AI visual observations.',
    'Do not call the report approved or officially submitted. Do not claim that an image proves authenticity or GPS genuineness.',
    'AI visual summaries are model outputs pending human review; label their uncertainty. Do not derive a project completion percentage from a single image.',
    'If planned progress is not provided, say that a planned-vs-actual comparison cannot be calculated.',
    'Facts and evidence records:',
    JSON.stringify({ period: input.period, project: input.project, progressReports: input.progressReports, milestones: input.milestones, inspections: input.inspections, evidence: input.evidence, cameraAnalyses: input.cameraAnalyses })
  ].join('\n');
  let response: Response;
  try {
    response = await fetcher('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      signal: AbortSignal.timeout(Number(process.env.GEMINI_TIMEOUT_MS) || 20000),
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.1 } })
    });
  } catch {
    throw new ReportGenerationError('AI_PROVIDER_ERROR', 'The report generation provider could not be reached. No report was saved.');
  }
  if (!response.ok) throw new ReportGenerationError('AI_PROVIDER_ERROR', `The report provider returned HTTP ${response.status}. No report was saved.`);
  const payload = await response.json() as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const text = payload.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new ReportGenerationError('AI_INVALID_RESPONSE', 'The report provider returned no report. No report was saved.');
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { throw new ReportGenerationError('AI_INVALID_RESPONSE', 'The report provider returned malformed JSON. No report was saved.'); }
  const result = sectionSchema.safeParse(parsed);
  if (!result.success || result.data.evidenceReferences.some(id => !referenceIds.has(id))) {
    throw new ReportGenerationError('AI_INVALID_RESPONSE', 'The report provider response did not match the evidence-safe report schema. No report was saved.');
  }
  return { sections: result.data, provider: 'GEMINI', modelVersion: model };
}
