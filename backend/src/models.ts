import mongoose, { type InferSchemaType, type Model, type Schema as MongooseSchema } from 'mongoose';

const { Schema, model, models } = mongoose;

const userSchema = new Schema({
  name: { type:String, required:true, trim:true, maxlength:120 },
  email: { type:String, required:true, unique:true, lowercase:true, trim:true, index:true },
  passwordHash: { type:String, required:true, select:false },
  role: { type:String, enum:['GOVERNMENT_ADMIN','GOVERNMENT_OFFICER','GOVERNMENT_EMPLOYEE','CITIZEN','CONTRACTOR','FIELD_ENGINEER'], required:true, index:true },
  phone: { type:String, trim:true }, organization: { type:String, trim:true },
  isActive: { type:Boolean, default:true, index:true }, demonstration: { type:Boolean, default:false }
}, { timestamps:true });

const projectSchema = new Schema({
  projectCode: { type:String, required:true, unique:true, trim:true, uppercase:true },
  name: { type:String, required:true, trim:true, maxlength:180 },
  description: { type:String, default:'', maxlength:4000 },
  category: { type:String, enum:['Roads','Bridges','Railways','Public Buildings','Water Infrastructure','Urban Development','Other Infrastructure'], required:true },
  constructionType:{type:String,trim:true,maxlength:120},department:{type:String,trim:true,maxlength:180},fundingSource:{type:String,trim:true,maxlength:180},
  location: {
    state:{type:String,required:true}, district:{type:String,required:true}, address:{type:String,default:''},
    coordinates:{type:{type:String,enum:['Point'],default:'Point'},coordinates:{type:[Number],required:true}}
  },
  budget:{sanctioned:{type:Number,required:true,min:0},disbursed:{type:Number,default:0,min:0}},
  physicalProgress:{type:Number,default:0,min:0,max:100}, financialProgress:{type:Number,default:0,min:0,max:100},
  startDate:{type:Date,required:true}, expectedCompletionDate:{type:Date,required:true}, actualCompletionDate:{type:Date},
  status:{type:String,enum:['PLANNED','ACTIVE','AT_RISK','DELAYED','COMPLETED','ARCHIVED'],default:'PLANNED',index:true},
  contractorId:{type:Schema.Types.ObjectId,ref:'User'}, employeeIds:[{type:Schema.Types.ObjectId,ref:'User'}], engineerIds:[{type:Schema.Types.ObjectId,ref:'User'}],
  isPublic:{type:Boolean,default:false,index:true}, createdBy:{type:Schema.Types.ObjectId,ref:'User',required:true},
  demonstration:{type:Boolean,default:false}
},{timestamps:true});
projectSchema.index({'location.coordinates':'2dsphere'});
projectSchema.index({category:1,status:1});

const milestoneSchema = new Schema({
  projectId:{type:Schema.Types.ObjectId,ref:'Project',required:true,index:true},
  name:{type:String,required:true,trim:true},description:{type:String,default:''},
  plannedStartDate:{type:Date},plannedEndDate:{type:Date,required:true},actualCompletionDate:{type:Date},
  allocatedAmount:{type:Number,required:true,min:0},progressPercentage:{type:Number,default:0,min:0,max:100},
  submissionStatus:{type:String,enum:['DRAFT','SUBMITTED','NEEDS_INFO','APPROVED','REJECTED'],default:'DRAFT',index:true},
  approvalStatus:{type:String,enum:['PENDING','APPROVED','REJECTED'],default:'PENDING',index:true},
  verificationStatus:{type:String,enum:['PENDING','VERIFIED','NEEDS_REVIEW'],default:'PENDING',index:true},
  submittedBy:{type:Schema.Types.ObjectId,ref:'User'},reviewedBy:{type:Schema.Types.ObjectId,ref:'User'},
  reviewedAt:{type:Date},verifiedBy:{type:Schema.Types.ObjectId,ref:'User'},verifiedAt:{type:Date},
  verificationRemarks:{type:String,default:''},remarks:{type:String,default:''}
},{timestamps:true});
milestoneSchema.index({projectId:1,plannedEndDate:1});

const progressReportSchema = new Schema({
  clientSubmissionId:{type:String,sparse:true,unique:true},
  projectId:{type:Schema.Types.ObjectId,ref:'Project',required:true,index:true},
  contractorId:{type:Schema.Types.ObjectId,ref:'User'},engineerId:{type:Schema.Types.ObjectId,ref:'User'},
  reportingDate:{type:Date,required:true},description:{type:String,required:true,maxlength:4000},
  progressPercentage:{type:Number,required:true,min:0,max:100},completedWork:{type:String,default:''},pendingWork:{type:String,default:''},
  coordinates:{latitude:Number,longitude:Number},locationAccuracy:{type:Number,min:0},
  locationVerificationStatus:{type:String,enum:['VERIFIED','OUTSIDE_RADIUS','PENDING_REVIEW','NOT_CAPTURED'],default:'NOT_CAPTURED'},
  mediaIds:[{type:Schema.Types.ObjectId,ref:'MediaAsset'}],
  submissionSource:{type:String,enum:['CONTRACTOR','ENGINEER','OFFLINE_SYNC'],required:true},
  syncStatus:{type:String,enum:['SYNCED','PENDING','FAILED'],default:'SYNCED'}
},{timestamps:true});
progressReportSchema.index({projectId:1,reportingDate:-1});

const inspectionSchema = new Schema({
  projectId:{type:Schema.Types.ObjectId,ref:'Project',required:true,index:true},
  engineerId:{type:Schema.Types.ObjectId,ref:'User',required:true},
  inspectionDate:{type:Date,required:true},coordinates:{latitude:Number,longitude:Number},locationAccuracy:{type:Number},
  observations:{type:String,required:true,maxlength:4000},verifiedProgress:{type:Number,min:0,max:100},
  mediaIds:[{type:Schema.Types.ObjectId,ref:'MediaAsset'}],
  inspectionStatus:{type:String,enum:['VERIFIED','NEEDS_REVIEW','REJECTED'],required:true},remarks:{type:String,default:''}
},{timestamps:true});
inspectionSchema.index({engineerId:1,inspectionDate:-1});

const mediaAssetSchema = new Schema({
  projectId:{type:Schema.Types.ObjectId,ref:'Project',required:true,index:true},
  ownerId:{type:Schema.Types.ObjectId,ref:'User',required:true},
  storageKey:{type:String,required:true,unique:true},originalName:{type:String,required:true},
  mimeType:{type:String,required:true},sizeBytes:{type:Number,required:true},
  capturedAt:{type:Date},captureTimeZone:{type:String,trim:true,maxlength:100},captureReference:{type:String,trim:true,maxlength:100},
  captureMethod:{type:String,enum:['BROWSER_CAMERA','LEGACY_UPLOAD'],default:'LEGACY_UPLOAD'},imageHash:{type:String,match:/^[a-f0-9]{64}$/},
  capturingUserId:{type:Schema.Types.ObjectId,ref:'User'},coordinates:{latitude:Number,longitude:Number},locationAccuracy:{type:Number},
  verificationStatus:{type:String,enum:['UNVERIFIED','PENDING_REVIEW','VERIFIED'],default:'UNVERIFIED'},
  isPublicApproved:{type:Boolean,default:false}
},{timestamps:true});
mediaAssetSchema.index({projectId:1,capturedAt:-1});
mediaAssetSchema.index({captureReference:1},{unique:true,sparse:true});

const aiInsightSchema = new Schema({
  projectId:{type:Schema.Types.ObjectId,ref:'Project',required:true,index:true},
  insightType:{type:String,required:true},riskCategory:{type:String,enum:['LOW','MODERATE','HIGH','CRITICAL','INSUFFICIENT_DATA'],required:true},
  predictedCompletionDate:{type:Date},delayProbability:{type:Number,min:0,max:1},
  explanation:{type:String,required:true},supportingEvidence:[{type:String}],recommendation:{type:String,required:true},
  generatedAt:{type:Date,default:Date.now,index:true},modelVersion:{type:String,required:true},
  insufficientData:{type:Boolean,default:false}
},{timestamps:true});
aiInsightSchema.index({projectId:1,generatedAt:-1});

const cameraAnalysisSchema = new Schema({
  projectId:{type:Schema.Types.ObjectId,ref:'Project',required:true,index:true},
  evidenceId:{type:Schema.Types.ObjectId,ref:'MediaAsset',required:true,index:true},
  cameraId:{type:String,trim:true},requestedBy:{type:Schema.Types.ObjectId,ref:'User',required:true},
  provider:{type:String,enum:['GEMINI'],required:true},modelVersion:{type:String,required:true},
  workStageSummary:{type:String,required:true,maxlength:1200},
  observations:[{description:{type:String,required:true,maxlength:800},classification:{type:String,enum:['OBSERVED','INFERRED'],required:true},confidence:{type:Number,min:0,max:1,required:true}}],
  warnings:[{type:String,maxlength:600}],cannotDetermine:[{type:String,maxlength:600}],
  reviewStatus:{type:String,enum:['PENDING_REVIEW','ACCEPTED','REJECTED'],default:'PENDING_REVIEW',index:true},
  reviewerId:{type:Schema.Types.ObjectId,ref:'User'},reviewedAt:{type:Date},reviewNotes:{type:String,default:'',maxlength:1000},
  generatedAt:{type:Date,default:Date.now,index:true}
},{timestamps:true});
cameraAnalysisSchema.index({projectId:1,generatedAt:-1});

const governmentReportSchema = new Schema({
  projectId:{type:Schema.Types.ObjectId,ref:'Project',required:true,index:true},
  createdBy:{type:Schema.Types.ObjectId,ref:'User',required:true},
  reportingPeriodStart:{type:Date,required:true},reportingPeriodEnd:{type:Date,required:true},
  status:{type:String,enum:['AI_GENERATED','PENDING_REVIEW','APPROVED','SUBMITTED','ACKNOWLEDGED','REJECTED'],default:'AI_GENERATED',index:true},
  provider:{type:String,enum:['GEMINI'],required:true},modelVersion:{type:String,required:true},
  sections:{type:Schema.Types.Mixed,required:true},factsSnapshot:{type:Schema.Types.Mixed,required:true},
  evidenceReferences:[{type:Schema.Types.ObjectId,ref:'MediaAsset'}],
  reviewerId:{type:Schema.Types.ObjectId,ref:'User'},reviewedAt:{type:Date},reviewNotes:{type:String,default:'',maxlength:2000},
  submissionMode:{type:String,enum:['NONE','MANUAL_RECORDED'],default:'NONE'},externalReference:{type:String,default:'',maxlength:240},
  acknowledgedAt:{type:Date},acknowledgementReference:{type:String,default:'',maxlength:240},
  history:[{status:{type:String,required:true},actorId:{type:Schema.Types.ObjectId,ref:'User',required:true},at:{type:Date,required:true},note:{type:String,default:'',maxlength:2000},externalReference:{type:String,default:'',maxlength:240}}]
},{timestamps:true});
governmentReportSchema.index({projectId:1,createdAt:-1});

const fundTransactionSchema = new Schema({
  projectId:{type:Schema.Types.ObjectId,ref:'Project',required:true,index:true},
  milestoneId:{type:Schema.Types.ObjectId,ref:'Milestone'},amount:{type:Number,required:true,min:0},
  transactionType:{type:String,enum:['ALLOCATION','DISBURSEMENT','ADJUSTMENT'],required:true},
  referenceNumber:{type:String,required:true,unique:true},status:{type:String,enum:['RECORDED','PENDING','CANCELLED'],default:'RECORDED'},
  recordedBy:{type:Schema.Types.ObjectId,ref:'User',required:true},recordedAt:{type:Date,default:Date.now},remarks:{type:String,default:''}
},{timestamps:true});
fundTransactionSchema.index({projectId:1,recordedAt:-1});

const notificationSchema = new Schema({
  recipientId:{type:Schema.Types.ObjectId,ref:'User',required:true,index:true},
  type:{type:String,required:true},title:{type:String,required:true},message:{type:String,required:true},
  relatedResourceId:{type:Schema.Types.ObjectId},isRead:{type:Boolean,default:false,index:true}
},{timestamps:true});
notificationSchema.index({recipientId:1,isRead:1,createdAt:-1});

const delayReasonSchema = new Schema({
  projectId:{type:Schema.Types.ObjectId,ref:'Project',required:true,index:true},
  category:{type:String,enum:['MATERIAL_SHORTAGE','PAYMENT_PENDING','PERMISSION','WEATHER','LABOUR','OTHER'],required:true,index:true},
  description:{type:String,required:true,trim:true,maxlength:2000},responsiblePerson:{type:String,required:true,trim:true,maxlength:120},
  resolutionDeadline:{type:Date,required:true,index:true},status:{type:String,enum:['OPEN','IN_PROGRESS','RESOLVED','ESCALATED'],default:'OPEN',index:true},
  createdBy:{type:Schema.Types.ObjectId,ref:'User',required:true},createdByRole:{type:String,enum:['GOVERNMENT_ADMIN','GOVERNMENT_OFFICER'],required:true},
  resolvedAt:{type:Date},escalatedAt:{type:Date},escalatedToIds:[{type:Schema.Types.ObjectId,ref:'User'}]
},{timestamps:true});
delayReasonSchema.index({status:1,resolutionDeadline:1,escalatedAt:1},{name:'delay_reason_escalation_due'});
delayReasonSchema.index({projectId:1,status:1,resolutionDeadline:1},{name:'delay_reason_project_status_deadline'});

const auditLogSchema = new Schema({
  actorId:{type:Schema.Types.ObjectId,ref:'User',required:true,index:true},actorRole:{type:String,required:true},
  action:{type:String,required:true},resourceType:{type:String,required:true},resourceId:{type:Schema.Types.ObjectId,required:true},
  metadata:{type:Schema.Types.Mixed,default:{}},timestamp:{type:Date,default:Date.now,index:true}
},{versionKey:false});
auditLogSchema.index({resourceType:1,resourceId:1,timestamp:-1});

const syncRecordSchema = new Schema({
  clientSubmissionId:{type:String,required:true,unique:true,index:true},
  userId:{type:Schema.Types.ObjectId,ref:'User',required:true},projectId:{type:Schema.Types.ObjectId,ref:'Project',required:true},
  status:{type:String,enum:['ACCEPTED','REJECTED'],required:true},progressReportId:{type:Schema.Types.ObjectId,ref:'ProgressReport'},
  response:{type:Schema.Types.Mixed},errorMessage:{type:String}
},{timestamps:true});

function getModel<T extends MongooseSchema>(name:string,schema:T):Model<InferSchemaType<T>>{
  return (models[name] as Model<InferSchemaType<T>>|undefined) ?? model<InferSchemaType<T>>(name,schema);
}

export const UserModel = getModel('User',userSchema);
export const ProjectModel = getModel('Project',projectSchema);
export const MilestoneModel = getModel('Milestone',milestoneSchema);
export const ProgressReportModel = getModel('ProgressReport',progressReportSchema);
export const InspectionModel = getModel('Inspection',inspectionSchema);
export const MediaAssetModel = getModel('MediaAsset',mediaAssetSchema);
export const AIInsightModel = getModel('AIInsight',aiInsightSchema);
export const CameraAnalysisModel = getModel('CameraAnalysis',cameraAnalysisSchema);
export const GovernmentReportModel = getModel('GovernmentReport',governmentReportSchema);
export const FundTransactionModel = getModel('FundTransaction',fundTransactionSchema);
export const NotificationModel = getModel('Notification',notificationSchema);
export const DelayReasonModel = getModel('DelayReason',delayReasonSchema);
export const AuditLogModel = getModel('AuditLog',auditLogSchema);
export const SyncRecordModel = getModel('SyncRecord',syncRecordSchema);
export type AppRole = 'GOVERNMENT_ADMIN'|'GOVERNMENT_OFFICER'|'GOVERNMENT_EMPLOYEE'|'CITIZEN'|'CONTRACTOR'|'FIELD_ENGINEER';
export type AppUser = { _id: mongoose.Types.ObjectId; name:string; email:string; role:AppRole; organization?:string; demonstration?:boolean };
