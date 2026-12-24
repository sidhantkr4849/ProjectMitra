import test from 'node:test';
import assert from 'node:assert/strict';
import { generateMonitoringReport, ReportGenerationError } from '../reportGeneration.ts';

const input = {
  project: { projectCode: 'DEMO-1', name: 'Demo road', physicalProgress: 35 },
  period: { start: '2026-12-01', end: '2026-12-24' },
  progressReports: [{ id: 'progress-1', progressPercentage: 35 }],
  milestones: [],
  inspections: [],
  evidence: [{ id: 'evidence-1', verificationStatus: 'UNVERIFIED' }],
  cameraAnalyses: []
};
const validSections = (evidenceReferences: string[] = ['evidence-1']) => ({
  projectOverview: 'Demonstration road project record.',
  progressAnalysis: 'One stored report states 35%; there is no planned baseline.',
  aiObservedActivities: 'No camera analyses are available for this period.',
  delayAnalysis: 'Insufficient dated information to assess a delay trend.',
  financialSummary: 'Financial summary is not supplied in this test record.',
  potentialRisks: ['Only one progress report is available.'],
  recommendedActions: ['Continue dated field reporting.'],
  evidenceReferences
});

test('report generation requires backend AI configuration', async () => {
  const original = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    await assert.rejects(generateMonitoringReport(input), (error: unknown) => error instanceof ReportGenerationError && error.code === 'AI_NOT_CONFIGURED');
  } finally {
    if (original === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = original;
  }
});

test('report generation accepts a structured response with known evidence references only', async () => {
  const original = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'test-key';
  let prompt = '';
  const fetcher = (async (_url: string | URL | Request, init?: RequestInit) => {
    prompt = String(init?.body || '');
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(validSections()) }] } }] }), { status: 200 });
  }) as typeof fetch;
  try {
    const result = await generateMonitoringReport(input, fetcher);
    assert.equal(result.provider, 'GEMINI');
    assert.deepEqual(result.sections.evidenceReferences, ['evidence-1']);
    assert.match(prompt, /do not invent IDs/i);
  } finally {
    if (original === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = original;
  }
});

test('report generation rejects evidence references that were not in the stored source records', async () => {
  const original = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'test-key';
  const fetcher = (async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(validSections(['not-a-known-id'])) }] } }] }), { status: 200 })) as typeof fetch;
  try {
    await assert.rejects(generateMonitoringReport(input, fetcher), (error: unknown) => error instanceof ReportGenerationError && error.code === 'AI_INVALID_RESPONSE');
  } finally {
    if (original === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = original;
  }
});
