export type Role = 'GOVERNMENT_ADMIN' | 'GOVERNMENT_OFFICER' | 'GOVERNMENT_EMPLOYEE' | 'CITIZEN' | 'CONTRACTOR' | 'FIELD_ENGINEER';
export type DevelopmentRole = Extract<Role, 'GOVERNMENT_ADMIN' | 'GOVERNMENT_EMPLOYEE' | 'CONTRACTOR' | 'CITIZEN'>;
export type ProjectStatus = 'PLANNED' | 'ACTIVE' | 'AT_RISK' | 'DELAYED' | 'COMPLETED' | 'ARCHIVED';
export interface User { _id: string; name: string; email: string; role: Role; organization?: string }
export interface Project {
  _id: string; projectCode: string; name: string; description: string; category: string;
  location: { state: string; district: string; address?: string; coordinates: { type: 'Point'; coordinates: [number, number] } };
  budget: { sanctioned: number; disbursed: number }; physicalProgress: number; financialProgress: number;
  budgetProgressMismatch?: { spendPercentage: number; physicalProgress: number; gapPercentagePoints: number; thresholdPercentagePoints: number; isMismatch: boolean };
  startDate: string; expectedCompletionDate: string; actualCompletionDate?: string; status: ProjectStatus;
  contractorId?: User | string; employeeIds?: (User | string)[]; engineerIds: (User | string)[]; createdBy?: User | string;
  department?: string; constructionType?: string; fundingSource?: string; isPublic: boolean; demonstration: boolean;
}
export interface Milestone {
  _id: string; projectId: string | Project; name: string; description?: string; plannedStartDate?: string;
  plannedEndDate: string; actualCompletionDate?: string; allocatedAmount: number; progressPercentage: number;
  submissionStatus: 'DRAFT' | 'SUBMITTED' | 'NEEDS_INFO' | 'APPROVED' | 'REJECTED';
  approvalStatus: 'PENDING' | 'APPROVED' | 'REJECTED'; verificationStatus?: 'PENDING' | 'VERIFIED' | 'NEEDS_REVIEW';
  verificationRemarks?: string; verifiedAt?: string; submittedBy?: User | string; reviewedBy?: User | string; remarks?: string;
}
export interface ProgressReport {
  _id: string; projectId: string | Project; reportingDate: string; description: string; progressPercentage: number;
  completedWork: string; pendingWork: string; coordinates?: { latitude: number; longitude: number };
  locationAccuracy?: number; locationVerificationStatus: string; syncStatus: string; createdAt: string;
}
export interface EvidenceMedia {
  _id: string; projectId: Project | string; ownerId?: User | string; originalName: string; mimeType: string;
  sizeBytes?: number; capturedAt?: string; captureTimeZone?: string; captureReference?: string;
  captureMethod?: 'BROWSER_CAMERA' | 'LEGACY_UPLOAD'; imageHash?: string; capturingUserId?: User | string;
  coordinates?: { latitude?: number; longitude?: number };
  locationAccuracy?: number; verificationStatus: 'UNVERIFIED' | 'PENDING_REVIEW' | 'VERIFIED';
  isPublicApproved: boolean; createdAt: string;
}
export interface PublicEvidenceItem {
  _id: string;
  project: { _id: string; projectCode: string; name: string; category: string; location: { state: string; district: string } };
  originalName: string; mimeType: string; capturedAt?: string; verificationStatus: 'VERIFIED';
  isPublicApproved: true; createdAt: string; url: string;
}
export interface BeforeAfterPhoto { id: string; url: string; originalName: string; capturedAt: string; coordinates: { latitude: number; longitude: number } }
export interface BeforeAfterPair { before: BeforeAfterPhoto; after: BeforeAfterPhoto }
export interface PublicQrBoard {
  projectId: string; projectCode: string; projectName: string; contractor: string; sanctionedBudget: number; deadline: string;
  latestVerifiedProgress: { percentage: number; capturedAt: string } | null;
  lastVerifiedPhoto: { url: string; originalName: string; capturedAt: string } | null;
}
export interface Notification { _id: string; title: string; message: string; type: string; isRead: boolean; createdAt: string }
export type DelayReasonCategory = 'MATERIAL_SHORTAGE' | 'PAYMENT_PENDING' | 'PERMISSION' | 'WEATHER' | 'LABOUR' | 'OTHER';
export type DelayReasonStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'ESCALATED';
export interface DelayReason {
  _id: string; projectId: string | { _id: string; projectCode: string; name: string };
  category: DelayReasonCategory; description: string; responsiblePerson: string; resolutionDeadline: string;
  status: DelayReasonStatus; resolvedAt?: string; escalatedAt?: string; createdAt: string;
}
export interface Dashboard {
  totalProjects: number; activeProjects: number; completedProjects: number; delayedProjects: number; atRiskProjects: number;
  sanctionedBudget: number; disbursedFunds: number; averageProgress: number; projects: Project[]; pendingMilestones: number; budgetMismatchThresholdPercentage: number;
}
export interface Insight {
  _id?: string; projectId: string | Project; insightType: string; riskCategory: string; predictedCompletionDate?: string;
  delayProbability?: number; explanation: string; supportingEvidence: string[]; recommendation: string; generatedAt: string; insufficientData?: boolean;
  modelVersion?: string;
}
export interface CameraAnalysis {
  _id: string; projectId: string | Project; evidenceId: string; cameraId?: string; requestedBy?: User | string;
  provider: 'GEMINI'; modelVersion: string; workStageSummary: string;
  observations: { description: string; classification: 'OBSERVED' | 'INFERRED'; confidence: number }[];
  warnings: string[]; cannotDetermine: string[];
  reviewStatus: 'PENDING_REVIEW' | 'ACCEPTED' | 'REJECTED'; reviewerId?: User | string; reviewedAt?: string; reviewNotes?: string; generatedAt: string;
}
export type GovernmentReportStatus = 'AI_GENERATED' | 'PENDING_REVIEW' | 'APPROVED' | 'SUBMITTED' | 'ACKNOWLEDGED' | 'REJECTED';
export interface GovernmentReport {
  _id: string; projectId: Project | string; createdBy?: User | string;
  reportingPeriodStart: string; reportingPeriodEnd: string; status: GovernmentReportStatus;
  provider: 'GEMINI'; modelVersion: string;
  sections: { projectOverview: string; progressAnalysis: string; aiObservedActivities: string; delayAnalysis: string; financialSummary: string; potentialRisks: string[]; recommendedActions: string[]; evidenceReferences: string[] };
  factsSnapshot: Record<string, unknown>; evidenceReferences: string[];
  reviewerId?: User | string; reviewedAt?: string; reviewNotes?: string;
  submissionMode: 'NONE' | 'MANUAL_RECORDED'; externalReference?: string;
  acknowledgedAt?: string; acknowledgementReference?: string;
  history: { status: GovernmentReportStatus; actorId?: User | string; at: string; note: string; externalReference?: string }[];
  createdAt: string;
}
