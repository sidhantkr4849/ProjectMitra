import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AIInsightModel, AuditLogModel, CameraAnalysisModel, FundTransactionModel, GovernmentReportModel, InspectionModel, MediaAssetModel,
  MilestoneModel, NotificationModel, ProgressReportModel, ProjectModel, SyncRecordModel, UserModel
} from '../models.ts';

test('Mongoose models load through the Node ESM runtime', () => {
  assert.deepEqual(
    [UserModel, ProjectModel, MilestoneModel, ProgressReportModel, InspectionModel, MediaAssetModel, AIInsightModel, CameraAnalysisModel, GovernmentReportModel, FundTransactionModel, NotificationModel, AuditLogModel, SyncRecordModel].map(item => item.modelName),
    ['User', 'Project', 'Milestone', 'ProgressReport', 'Inspection', 'MediaAsset', 'AIInsight', 'CameraAnalysis', 'GovernmentReport', 'FundTransaction', 'Notification', 'AuditLog', 'SyncRecord']
  );
});

test('user role schema accepts demo employee and citizen identities', () => {
  assert.deepEqual(UserModel.schema.path('role')?.enumValues, [
    'GOVERNMENT_ADMIN', 'GOVERNMENT_OFFICER', 'GOVERNMENT_EMPLOYEE', 'CITIZEN', 'CONTRACTOR', 'FIELD_ENGINEER'
  ]);
});
