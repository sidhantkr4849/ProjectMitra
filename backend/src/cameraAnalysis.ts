import { z } from 'zod';

const responseSchema = z.object({
  workStageSummary: z.string().min(1).max(1200),
  observations: z.array(z.object({
    description: z.string().min(3).max(800),
    classification: z.enum(['OBSERVED', 'INFERRED']),
    confidence: z.number().min(0).max(1)
  })).max(20),
  warnings: z.array(z.string().min(2).max(600)).max(20),
  cannotDetermine: z.array(z.string().min(2).max(600)).max(20)
});

export type CameraAnalysisResult = z.infer<typeof responseSchema> & { provider: 'GEMINI'; modelVersion: string };

export class CameraAnalysisError extends Error {
  readonly code: 'AI_NOT_CONFIGURED' | 'AI_PROVIDER_ERROR' | 'AI_INVALID_RESPONSE';
  constructor(code: 'AI_NOT_CONFIGURED' | 'AI_PROVIDER_ERROR' | 'AI_INVALID_RESPONSE', message: string) {
    super(message);
    this.code = code;
    this.name = 'CameraAnalysisError';
  }
}

export async function analyzeConstructionImage(input: {
  bytes: Buffer;
  mimeType: string;
  projectCode: string;
  projectName: string;
  category: string;
  milestones: { name: string; progressPercentage: number; approvalStatus: string }[];
  reportedProgress?: number;
}, fetcher: typeof fetch = fetch): Promise<CameraAnalysisResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new CameraAnalysisError('AI_NOT_CONFIGURED', 'Gemini vision analysis is unavailable because GEMINI_API_KEY is not configured on the backend.');
  const model = process.env.GEMINI_VISION_MODEL || process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const prompt = [
    'Analyze the attached image as construction-site evidence for a government infrastructure monitoring workflow.',
    'Return JSON only with workStageSummary, observations, warnings, cannotDetermine.',
    'Each observation must have description, classification (OBSERVED or INFERRED), and confidence from 0 to 1.',
    'OBSERVED means directly visible in this one image. INFERRED means a cautious interpretation and must say why it is uncertain.',
    'Do not estimate a project completion percentage, elapsed work, GPS, date, identity, or camera status from pixels.',
    'Do not state that work is active or inactive from a single frame. List limitations and what cannot be determined.',
    'Use empty arrays when there are no supported warnings or observations. If the image does not clearly show construction activity, say that.',
    'This is one frame and no image metadata can independently verify authenticity.',
    'Project context (context only, not visual evidence): ' + JSON.stringify({
      projectCode: input.projectCode,
      projectName: input.projectName,
      category: input.category,
      reportedProgress: input.reportedProgress,
      milestones: input.milestones
    })
  ].join('\n');
  let response: Response;
  try {
    response = await fetcher('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      signal: AbortSignal.timeout(Number(process.env.GEMINI_TIMEOUT_MS) || 20000),
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }, { inlineData: { mimeType: input.mimeType, data: input.bytes.toString('base64') } }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.1 }
      })
    });
  } catch {
    throw new CameraAnalysisError('AI_PROVIDER_ERROR', 'The vision provider could not be reached. No analysis was saved.');
  }
  if (!response.ok) throw new CameraAnalysisError('AI_PROVIDER_ERROR', `The vision provider returned HTTP ${response.status}. No analysis was saved.`);
  const payload = await response.json() as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const text = payload.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new CameraAnalysisError('AI_INVALID_RESPONSE', 'The vision provider returned no analysis. No analysis was saved.');
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { throw new CameraAnalysisError('AI_INVALID_RESPONSE', 'The vision provider returned malformed analysis. No analysis was saved.'); }
  const result = responseSchema.safeParse(parsed);
  if (!result.success) throw new CameraAnalysisError('AI_INVALID_RESPONSE', 'The vision provider response did not match the required evidence schema. No analysis was saved.');
  return { ...result.data, provider: 'GEMINI', modelVersion: model };
}
