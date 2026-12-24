import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeConstructionImage, CameraAnalysisError } from '../cameraAnalysis.ts';

const input = {
  bytes: Buffer.from('image bytes'),
  mimeType: 'image/jpeg',
  projectCode: 'DEMO-1',
  projectName: 'Demonstration project',
  category: 'Roads',
  milestones: [{ name: 'Paving', progressPercentage: 20, approvalStatus: 'PENDING' }],
  reportedProgress: 20
};

test('camera analysis refuses to run without a backend Gemini key', async () => {
  const original = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    await assert.rejects(analyzeConstructionImage(input), (error: unknown) => error instanceof CameraAnalysisError && error.code === 'AI_NOT_CONFIGURED');
  } finally {
    if (original === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = original;
  }
});

test('camera analysis validates and returns a structured Gemini observation', async () => {
  const original = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'test-key';
  const providerResult = {
    workStageSummary: 'A paved road surface is visible in the foreground.',
    observations: [{ description: 'A paved surface is visible.', classification: 'OBSERVED', confidence: 0.82 }],
    warnings: [],
    cannotDetermine: ['The image does not show total project completion.']
  };
  let requestBody = '';
  const fetcher = (async (_url: string | URL | Request, init?: RequestInit) => {
    requestBody = String(init?.body || '');
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(providerResult) }] } }] }), { status: 200 });
  }) as typeof fetch;
  try {
    const result = await analyzeConstructionImage(input, fetcher);
    assert.equal(result.provider, 'GEMINI');
    assert.equal(result.observations[0]?.classification, 'OBSERVED');
    assert.equal(result.observations[0]?.confidence, 0.82);
    assert.equal(result.cannotDetermine.length, 1);
    assert.match(requestBody, /do not estimate a project completion percentage/i);
    assert.match(requestBody, /image\/jpeg/);
  } finally {
    if (original === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = original;
  }
});

test('camera analysis rejects provider output that invents an invalid confidence', async () => {
  const original = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'test-key';
  const fetcher = (async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({
    workStageSummary: 'Image received.',
    observations: [{ description: 'Unsupported certainty.', classification: 'OBSERVED', confidence: 1.4 }],
    warnings: [], cannotDetermine: []
  }) }] } }] }), { status: 200 })) as typeof fetch;
  try {
    await assert.rejects(analyzeConstructionImage(input, fetcher), (error: unknown) => error instanceof CameraAnalysisError && error.code === 'AI_INVALID_RESPONSE');
  } finally {
    if (original === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = original;
  }
});
