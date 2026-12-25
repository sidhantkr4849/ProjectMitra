import type { BeforeAfterPair, CameraAnalysis, Dashboard, DelayReason, DelayReasonStatus, DevelopmentRole, EvidenceMedia, GovernmentReport, Insight, Milestone, Notification, Project, ProgressReport, PublicEvidenceItem, PublicQrBoard, User } from './types';

// Production API traffic stays on the Vercel origin so session cookies are
// first-party and follow Vercel's proxy to Render. Local development can still
// point directly at the API with VITE_API_BASE_URL.
const base = import.meta.env.PROD ? '/api/v1' : import.meta.env.VITE_API_BASE_URL || '/api/v1';
export class ApiError extends Error {
  status: number; code?: string;
  constructor(message: string, status: number, code?: string) { super(message); this.status = status; this.code = code; }
}
export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (!(init.body instanceof FormData) && init.body) headers.set('Content-Type', 'application/json');
  const response = await fetch(base + path, { ...init, headers, credentials: 'include' });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(body?.error?.message || 'Request failed', response.status, body?.error?.code);
  return body.data as T;
}
export const api = {
  authConfig: () => request<{demoLoginEnabled:boolean;productionReadOnlyDemo:boolean}>('/auth/config'),
  me: () => request<User>('/auth/me'),
  login: (email: string, password: string) => request<User>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  devSession: (role?: DevelopmentRole, email?: string, password?: string) => request<User>('/auth/dev-session', { method: 'POST', body: JSON.stringify({ ...(role ? { role } : {}), ...(email !== undefined ? { email } : {}), ...(password !== undefined ? { password } : {}) }) }),
  logout: () => request<void>('/auth/logout', { method: 'POST' }),
  dashboard: () => request<Dashboard>('/government/dashboard'),
  users: () => request<{contractors:User[];employees:User[];engineers:User[]}>('/users'),
  projects: (query = '') => request<{ items: Project[]; total: number }>('/projects' + query),
  publicProjects: (query = '') => request<{ items: Project[]; total: number }>('/public/projects' + query),
  publicStats: () => request<{ total: number; active: number; completed: number; delayed: number; sanctionedBudget: number }>('/public/statistics'),
  publicEvidence: (query = '') => request<PublicEvidenceItem[]>('/public/evidence' + query),
  publicProject: (id: string) => request<{project:Project;milestones:Milestone[];photos:{_id:string;originalName:string;capturedAt?:string;url:string}[];beforeAfter:BeforeAfterPair|null}>('/public/projects/' + id),
  publicQrBoard: (id: string) => request<PublicQrBoard>('/public/projects/' + id + '/qr-board'),
  createProject: (data: unknown) => request<Project>('/projects', { method: 'POST', body: JSON.stringify(data) }),
  updateProject: (id: string, data: unknown) => request<Project>('/projects/' + id, { method: 'PATCH', body: JSON.stringify(data) }),
  archiveProject: (id: string) => request<{archived:boolean}>('/projects/' + id, { method: 'DELETE' }),
  milestones: () => request<Milestone[]>('/milestones'),
  submitMilestone: (id: string) => request<Milestone>('/contractor/milestones/' + id + '/submit', { method: 'POST' }),
  verifyMilestone: (id: string, verificationStatus: 'VERIFIED' | 'NEEDS_REVIEW', remarks: string) => request<Milestone>('/engineer/milestones/' + id + '/verify', { method: 'POST', body: JSON.stringify({ verificationStatus, remarks }) }),
  reviewMilestone: (id: string, action: 'approve' | 'reject', remarks: string) => request<Milestone>('/government/milestones/' + id + '/' + action, { method: 'POST', body: JSON.stringify({ remarks }) }),
  progress: () => request<ProgressReport[]>('/progress'),
  submitProgress: (data: unknown) => request<ProgressReport>('/contractor/progress', { method: 'POST', body: JSON.stringify(data) }),
  inspections: () => request<unknown[]>('/inspections'),
  submitInspection: (data: unknown) => request<unknown>('/engineer/inspections', { method: 'POST', body: JSON.stringify(data) }),
  verifyLocation: (data: unknown) => request<{ distanceMeters: number; verified: boolean; status: string }>('/engineer/verify-location', { method: 'POST', body: JSON.stringify(data) }),
  funds: () => request<{ transactions: unknown[]; summary: { sanctioned: number; disbursed: number; remaining: number } }>('/funds'),
  recordFund: (data: unknown) => request<unknown>('/funds/transactions', { method: 'POST', body: JSON.stringify(data) }),
  insights: () => request<Insight[]>('/ai/insights'),
  predict: (id: string) => request<Insight>('/ai/projects/' + id + '/predict', { method: 'POST' }),
  notifications: () => request<Notification[]>('/notifications'),
  readNotification: (id: string) => request<Notification>('/notifications/' + id + '/read', { method: 'PATCH' }),
  delayReasons: () => request<DelayReason[]>('/delay-reasons'),
  createDelayReason: (projectId: string, data: unknown) => request<DelayReason>('/projects/' + projectId + '/delay-reasons', { method: 'POST', body: JSON.stringify(data) }),
  updateDelayReason: (id: string, status: Extract<DelayReasonStatus,'IN_PROGRESS'|'RESOLVED'>) => request<DelayReason>('/delay-reasons/' + id + '/status', { method: 'PATCH', body: JSON.stringify({ status }) }),
  audit: () => request<{ items: unknown[]; total: number }>('/government/audit-logs'),
  mapProjects: () => request<Project[]>('/map/projects'),
  evidence: (query = '') => request<EvidenceMedia[]>('/evidence' + query),
  analyzeEvidence: (id: string) => request<CameraAnalysis>('/ai/evidence/' + id + '/analyze', { method: 'POST' }),
  cameraAnalyses: () => request<CameraAnalysis[]>('/ai/analyses'),
  reviewCameraAnalysis: (id: string, reviewStatus: 'ACCEPTED' | 'REJECTED', reviewNotes = '') => request<CameraAnalysis>('/ai/analyses/' + id + '/review', { method: 'PATCH', body: JSON.stringify({ reviewStatus, reviewNotes }) }),
  governmentReports: () => request<GovernmentReport[]>('/government/reports'),
  generateGovernmentReport: (projectId: string, reportingPeriodStart: string, reportingPeriodEnd: string) => request<GovernmentReport>('/government/reports/generate', { method: 'POST', body: JSON.stringify({ projectId, reportingPeriodStart, reportingPeriodEnd }) }),
  requestGovernmentReportReview: (id: string) => request<GovernmentReport>('/government/reports/' + id + '/request-review', { method: 'POST' }),
  reviewGovernmentReport: (id: string, decision: 'APPROVE' | 'REJECT', notes = '') => request<GovernmentReport>('/government/reports/' + id + '/review', { method: 'PATCH', body: JSON.stringify({ decision, notes }) }),
  recordManualReportSubmission: (id: string, externalReference: string) => request<GovernmentReport>('/government/reports/' + id + '/manual-submission', { method: 'POST', body: JSON.stringify({ externalReference }) }),
  recordManualReportAcknowledgement: (id: string, acknowledgementReference: string) => request<GovernmentReport>('/government/reports/' + id + '/manual-acknowledgement', { method: 'POST', body: JSON.stringify({ acknowledgementReference }) })
};
