import test from 'node:test';
import assert from 'node:assert/strict';
import { assess, deterministicAssessment } from '../insights.ts';

const project = {
  projectCode: 'PM-TEST-01',
  name: 'Test road project',
  physicalProgress: 40,
  budget: { sanctioned: 1000, disbursed: 300 },
  expectedCompletionDate: new Date('2027-12-31T00:00:00.000Z'),
  status: 'ACTIVE'
};
const reports = [
  { reportingDate: new Date('2026-10-01T00:00:00.000Z'), progressPercentage: 20 },
  { reportingDate: new Date('2026-11-15T00:00:00.000Z'), progressPercentage: 30 },
  { reportingDate: new Date('2026-12-22T00:00:00.000Z'), progressPercentage: 40 }
];

async function withGeminiStub(fetchStub: typeof fetch, run: () => Promise<void>) {
  const previousKey = process.env.GEMINI_API_KEY;
  const previousModel = process.env.GEMINI_MODEL;
  const previousFetch = globalThis.fetch;
  process.env.GEMINI_API_KEY = 'unit-test-key';
  process.env.GEMINI_MODEL = 'unit-test-model';
  globalThis.fetch = fetchStub;
  try {
    await run();
  } finally {
    globalThis.fetch = previousFetch;
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
    if (previousModel === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = previousModel;
  }
}

test('schedule assessment reports insufficient distinct history', () => {
  const result = deterministicAssessment(project, [
    reports[0]!,
    { ...reports[0]!, progressPercentage: 25 },
    reports[1]!
  ], []);
  assert.equal(result.insufficientData, true);
  assert.equal(result.riskCategory, 'INSUFFICIENT_DATA');
});

test('budget spend ahead of physical progress increases advisory delay probability', () => {
  const balanced = deterministicAssessment({ ...project, budget: { sanctioned: 1000, disbursed: 450 } }, reports, [], new Date('2026-12-23T00:00:00.000Z'), 20);
  const mismatch = deterministicAssessment({ ...project, budget: { sanctioned: 1000, disbursed: 700 } }, reports, [], new Date('2026-12-23T00:00:00.000Z'), 20);
  assert.ok((mismatch.delayProbability || 0) > (balanced.delayProbability || 0));
  assert.ok(mismatch.supportingEvidence.some(item => item.includes('Budget spend: 70.0%')));
  assert.match(mismatch.recommendation, /Reconcile budget disbursements/);
});

test('risk reasons explain stale updates, overdue milestones and budget mismatch in plain language', () => {
  const result = deterministicAssessment(
    { ...project, budget: { sanctioned: 1000, disbursed: 700 } },
    [
      { reportingDate: new Date('2026-10-01T00:00:00.000Z'), progressPercentage: 20 },
      { reportingDate: new Date('2026-11-15T00:00:00.000Z'), progressPercentage: 30 },
      { reportingDate: new Date('2026-12-11T00:00:00.000Z'), progressPercentage: 40 }
    ],
    [{ name: 'Paving', plannedEndDate: new Date('2026-12-01T00:00:00.000Z'), approvalStatus: 'PENDING' }],
    new Date('2026-12-23T00:00:00.000Z'),
    20
  );
  assert.ok(result.riskReasons.includes('No progress update for 12 days.'));
  assert.ok(result.riskReasons.includes('1 milestone is overdue.'));
  assert.ok(result.riskReasons.includes('Spending is 30.0 percentage points ahead of physical progress.'));
  assert.deepEqual(result.supportingEvidence.slice(0, result.riskReasons.length), result.riskReasons);
});

test('valid Gemini JSON is parsed without making a real provider request', async () => {
  const responseBody = {
    riskCategory: 'HIGH',
    delayProbability: 0.64,
    predictedCompletionDate: '2027-08-15T00:00:00.000Z',
    explanation: 'Stored reports show a measurable schedule risk for this project.',
    supportingEvidence: ['Progress increased from 20% to 40% in the stored history.'],
    recommendation: 'Review the critical path with the assigned field engineer.'
  };
  const fetchStub: typeof fetch = async () => new Response(JSON.stringify({
    candidates: [{ content: { parts: [{ text: JSON.stringify(responseBody) }] } }]
  }), { status: 200, headers: { 'Content-Type': 'application/json' } });

  await withGeminiStub(fetchStub, async () => {
    const result = await assess(project, reports, []);
    assert.equal(result.riskCategory, 'HIGH');
    assert.equal(result.delayProbability, 0.64);
    assert.equal(result.modelVersion, 'unit-test-model');
    assert.equal(result.predictedCompletionDate?.toISOString(), '2027-08-15T00:00:00.000Z');
  });
});

test('Gemini network errors and invalid responses use the deterministic fallback', async () => {
  const failingFetch: typeof fetch = async () => { throw new Error('simulated network failure'); };
  await withGeminiStub(failingFetch, async () => {
    const result = await assess(project, reports, []);
    assert.equal(result.modelVersion, 'deterministic-v1');
    assert.equal(result.insufficientData, false);
  });

  const invalidFetch: typeof fetch = async () => new Response('not JSON', { status: 200 });
  await withGeminiStub(invalidFetch, async () => {
    const result = await assess(project, reports, []);
    assert.equal(result.modelVersion, 'deterministic-v1');
    assert.equal(result.riskCategory, deterministicAssessment(project, reports, []).riskCategory);
  });
});
