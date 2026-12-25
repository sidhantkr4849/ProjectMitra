import 'dotenv/config';
import { createServer } from 'node:http';
import { createHash, randomBytes } from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import multer from 'multer';
import mongoose, { Types } from 'mongoose';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { Server as SocketServer } from 'socket.io';
import {
  AIInsightModel, AuditLogModel, CameraAnalysisModel, FundTransactionModel, GovernmentReportModel, InspectionModel, MediaAssetModel,
  MilestoneModel, NotificationModel, ProjectModel, ProgressReportModel, SyncRecordModel, DelayReasonModel,
  UserModel, type AppRole, type AppUser
} from './models.ts';
import { distanceMeters, verifyDistance } from './geo.ts';
import { assess } from './insights.ts';
import { analyzeConstructionImage, CameraAnalysisError } from './cameraAnalysis.ts';
import { generateMonitoringReport, ReportGenerationError } from './reportGeneration.ts';
import { csvRow, searchValue } from './sanitize.ts';
import { applyOfficerReview, parseOfficerReview } from './milestoneWorkflow.ts';
import { calculateBudgetProgressMismatch, getBudgetMismatchThreshold } from './budgetProgress.ts';
import { runDelayEscalationSweep, type DelayEscalationCandidate } from './delayEscalation.ts';
import { buildBeforeAfterPair, selectLatestVerifiedPhoto, type VerifiedPhotoCandidate } from './photoComparison.ts';
import { selectLatestVerifiedProgress } from './publicQrBoard.ts';
import { applyMigrations } from './migrations/index.ts';
import { developmentAccounts, hasDevelopmentCredentials, isDevelopmentRole, resolveDevelopmentAuthConfig } from './devAuth.ts';
import { assertMediaStorageReady, readMediaObject, removeMediaObject, resolveMediaStorageConfig, storeMediaObject, validateProductionMediaStorage } from './mediaStorage.ts';
import {
  allowsUnsafeRequestOrigin, canLoginAccount, canReadMedia, canReadPublicMedia, configureProxyTrust, cookieDomainCoversOrigin, createGlobalApiRateLimiter, isReadOnlyDemoRequest, normalizeOrigin,
  createLoginRateLimiter, databaseHealth, governmentProjectWriteRoles, sessionCookieOptions
} from './productionSecurity.ts';

const webOrigin=normalizeOrigin(process.env.WEB_ORIGIN||'http://localhost:5173');
const secret=process.env.JWT_SECRET||'local-development-secret-change-this-before-deploying-12345';
const cookieName='projectmitra_session';
const mediaStorageConfig=resolveMediaStorageConfig();
const developmentAuth=resolveDevelopmentAuthConfig(process.env.NODE_ENV,process.env.DEV_AUTO_LOGIN,process.env.DEV_DEFAULT_ROLE,process.env.DEMO_LOGIN_ENABLED);
// Browser workflows intentionally exercise many accounts from one local IP. Keep
// the normal login throttle everywhere except an explicitly marked local E2E run.
const loginRateLimit=process.env.NODE_ENV==='development'&&process.env.E2E_TEST_MODE==='true'?100:10;
let socket:SocketServer|undefined;
const app=express();
app.disable('x-powered-by');
configureProxyTrust(app);
app.use(helmet({crossOriginResourcePolicy:{policy:'cross-origin'}}));
app.use(cors({origin:webOrigin,credentials:true}));
app.use(express.json({limit:'1mb'}));
app.use(cookieParser());
app.use('/api/v1',(req,res,next)=>{if(!allowsUnsafeRequestOrigin(req.method,req.get('origin'),webOrigin)){fail(res,403,'ORIGIN_NOT_ALLOWED','This request origin is not allowed.');return}next()});
app.use('/api/v1',createGlobalApiRateLimiter());
app.get('/api/v1/health',(_req,res)=>{const health=databaseHealth(mongoose.connection.readyState);res.status(health.statusCode).json(health.body)});

interface AuthRequest extends Request { user?:AppUser }
type Handler=(req:AuthRequest,res:Response,next:NextFunction)=>void|Promise<void>;
function send<T>(res:Response,data:T,status=200){res.status(status).json({data,error:null})}
function fail(res:Response,status:number,code:string,message:string){res.status(status).json({data:null,error:{code,message}})}
const asyncRoute=(fn:Handler)=>(req:Request,res:Response,next:NextFunction)=>Promise.resolve(fn(req as AuthRequest,res,next)).catch(next);
function tokenFor(user:AppUser){return jwt.sign({sub:String(user._id),role:user.role},secret,{expiresIn:'12h'})}
function setSession(res:Response,token:string){res.cookie(cookieName,token,{...sessionCookieOptions(),maxAge:12*60*60*1000})}
const auth:Handler=(req,res,next)=>{
 const raw=req.cookies?.[cookieName] as string|undefined;
 if(!raw){fail(res,401,'AUTH_REQUIRED','Sign in to continue.');return}
 try{const decoded=jwt.verify(raw,secret) as jwt.JwtPayload;void UserModel.findById(decoded.sub).then(user=>{if(!user||!canLoginAccount(user,process.env.NODE_ENV,developmentAuth.productionReadOnlyDemo)){fail(res,401,'AUTH_REQUIRED','This account is unavailable.');return}if(isReadOnlyDemoRequest(user.demonstration,req.method,process.env.NODE_ENV,req.path)){fail(res,403,'DEMO_READ_ONLY','Production demo sessions can view fictional records but cannot change data.');return}req.user={_id:user._id as Types.ObjectId,name:user.name,email:user.email,role:user.role as AppRole,organization:user.organization??undefined,demonstration:user.demonstration===true};next()}).catch(next)}catch{fail(res,401,'INVALID_SESSION','Your session has expired. Sign in again.')}
};
const roles=(...allowed:AppRole[]):Handler=>(req,res,next)=>{if(!req.user){fail(res,401,'AUTH_REQUIRED','Sign in to continue.');return}if(!allowed.includes(req.user.role)){fail(res,403,'FORBIDDEN','Your account does not have permission for this operation.');return}next()};
const govRoles:AppRole[]=governmentProjectWriteRoles;
const govReadRoles:AppRole[]=[...govRoles,'GOVERNMENT_EMPLOYEE'];
const projectReadRoles:AppRole[]=[...govReadRoles,'CONTRACTOR','FIELD_ENGINEER'];
const canViewAllGovernmentProjects=(user:AppUser)=>govRoles.includes(user.role)&&user.demonstration!==true;
const idSchema=z.string().regex(/^[0-9a-fA-F]{24}$/,'Invalid resource ID');
function idOf(value:unknown){return value&&typeof value==='object'&&'_id'in value?(value as {_id:unknown})._id:value}
function sameId(a:unknown,b:unknown){return String(idOf(a))===String(idOf(b))}
function canAccessProject(user:AppUser,project:any){
 if(user.demonstration&&project.demonstration!==true)return false;
 if(govRoles.includes(user.role))return true;
 if(user.role==='GOVERNMENT_EMPLOYEE')return (project.employeeIds||[]).some((id:unknown)=>sameId(id,user._id));
 if(user.role==='CONTRACTOR')return sameId(project.contractorId,user._id);
 if(user.role==='FIELD_ENGINEER')return (project.engineerIds||[]).some((id:unknown)=>sameId(id,user._id));
 return false;
}
async function projectFor(user:AppUser,id:string){
 if(!Types.ObjectId.isValid(id))return null;
 const project=await ProjectModel.findById(id).populate('contractorId','name organization').populate('employeeIds','name organization').populate('engineerIds','name organization');
 return project&&canAccessProject(user,project)?project:null;
}
async function recordAudit(user:AppUser,action:string,resourceType:string,resourceId:Types.ObjectId|string,metadata:Record<string,unknown>={}){
 await AuditLogModel.create({actorId:user._id,actorRole:user.role,action,resourceType,resourceId,metadata});
}
async function notify(ids:Types.ObjectId[],type:string,title:string,message:string,relatedResourceId?:Types.ObjectId){
 if(!ids.length)return;const unique=[...new Map(ids.map(id=>[String(idOf(id)),idOf(id) as Types.ObjectId])).values()];
 const docs=await NotificationModel.insertMany(unique.map(recipientId=>({recipientId,type,title,message,relatedResourceId,isRead:false})));
 for(const n of docs)socket?.to('user:'+String(n.recipientId)).emit('notification',n.toObject());
}
let delayEscalationRunning=false;
async function runDelayReasonEscalationSweep(now=new Date()){
 if(delayEscalationRunning)return 0;delayEscalationRunning=true;
 try{
  const due=await DelayReasonModel.find({status:{$in:['OPEN','IN_PROGRESS']},resolutionDeadline:{$lte:now},escalatedAt:{$exists:false}}).populate('projectId','name').lean();
  const candidates:DelayEscalationCandidate[]=due.map(reason=>({id:String(reason._id),projectId:String(typeof reason.projectId==='object'&&reason.projectId&&'_id'in reason.projectId?reason.projectId._id:reason.projectId),projectName:typeof reason.projectId==='object'&&reason.projectId&&'name'in reason.projectId?String(reason.projectId.name):'Infrastructure project',category:reason.category,description:reason.description,responsiblePerson:reason.responsiblePerson,resolutionDeadline:reason.resolutionDeadline,status:reason.status,escalatedAt:reason.escalatedAt||undefined,createdById:String(reason.createdBy),createdByRole:reason.createdByRole}));
  return await runDelayEscalationSweep(candidates,now,{
   findNextLevelAdmins:async candidate=>{const query:any={role:'GOVERNMENT_ADMIN',isActive:true};if(candidate.createdByRole==='GOVERNMENT_ADMIN')query._id={$ne:new Types.ObjectId(candidate.createdById)};return (await UserModel.find(query).select('_id').lean()).map(user=>String(user._id))},
   claimEscalation:async(candidate,adminIds,at)=>Boolean(await DelayReasonModel.findOneAndUpdate({_id:new Types.ObjectId(candidate.id),status:{$in:['OPEN','IN_PROGRESS']},resolutionDeadline:{$lte:at},escalatedAt:{$exists:false}},{$set:{status:'ESCALATED',escalatedAt:at,escalatedToIds:adminIds.map(id=>new Types.ObjectId(id))}},{new:true})),
   recordAudit:async(candidate,adminIds,at)=>{await AuditLogModel.create({actorId:new Types.ObjectId(candidate.createdById),actorRole:'SYSTEM',action:'DELAY_REASON_ESCALATED',resourceType:'DelayReason',resourceId:new Types.ObjectId(candidate.id),metadata:{projectId:candidate.projectId,executedBy:'SCHEDULED_JOB',initiatedBy:candidate.createdById,initiatedByRole:candidate.createdByRole,previousStatus:candidate.status,nextStatus:'ESCALATED',responsiblePerson:candidate.responsiblePerson,resolutionDeadline:candidate.resolutionDeadline,escalatedTo:adminIds},timestamp:at})},
   notifyAdmins:async(candidate,adminIds)=>{await notify(adminIds.map(id=>new Types.ObjectId(id)),'DELAY_REASON_ESCALATED','Overdue delay reason escalated',candidate.projectName+': '+candidate.description+' Responsible: '+candidate.responsiblePerson+'.',new Types.ObjectId(candidate.id))}
  });
 }finally{delayEscalationRunning=false}
}
function startDelayReasonEscalationScheduler(){const configured=Number(process.env.DELAY_ESCALATION_INTERVAL_MS);const interval=Number.isFinite(configured)&&configured>=1000?configured:60_000;void runDelayReasonEscalationSweep().catch(error=>console.error('Delay escalation sweep failed',error));setInterval(()=>void runDelayReasonEscalationSweep().catch(error=>console.error('Delay escalation sweep failed',error)),interval).unref()}
async function governmentIds(){return (await UserModel.find({role:{$in:govRoles},isActive:true}).select('_id')).map(u=>u._id)}
function serverLocationStatus(project:any,coordinates?:{latitude:number;longitude:number},accuracy?:number){
 if(!coordinates)return 'NOT_CAPTURED';
 const point=project.location.coordinates.coordinates as [number,number];const distance=distanceMeters({latitude:point[1],longitude:point[0]},coordinates);
 const radius=Math.max(25,Number(process.env.LOCATION_VERIFICATION_RADIUS_METERS)||250);
 if(distance>radius)return 'OUTSIDE_RADIUS';
 return typeof accuracy==='number'&&accuracy<=100?'VERIFIED':'PENDING_REVIEW';
}
async function validMediaIds(ids:string[],user:AppUser,projectId:Types.ObjectId):Promise<Types.ObjectId[]|null>{
 if(!ids.length)return [];
 if(ids.some(id=>!Types.ObjectId.isValid(id)))return null;
 const items=await MediaAssetModel.find({_id:{$in:ids},projectId,ownerId:user._id}).select('_id');
 if(items.length!==new Set(ids).size)return null;
 return items.map(item=>item._id);
}
function publicProject(project:any){
 return {_id:project._id,projectCode:project.projectCode,name:project.name,description:project.description,category:project.category,location:project.location,budget:{sanctioned:project.budget?.sanctioned,disbursed:project.budget?.disbursed},physicalProgress:project.physicalProgress,financialProgress:project.financialProgress,startDate:project.startDate,expectedCompletionDate:project.expectedCompletionDate,actualCompletionDate:project.actualCompletionDate,status:project.status,isPublic:true,demonstration:project.demonstration,createdAt:project.createdAt};
}
function photoCandidates(reports:any[],isPublic=false):VerifiedPhotoCandidate[]{
 return reports.flatMap(report=>(report.mediaIds||[]).flatMap((media:any)=>{
  if(!media||media.verificationStatus!=='VERIFIED'||(isPublic&&!media.isPublicApproved))return [];
  const coordinates=media.coordinates||(report.locationVerificationStatus==='VERIFIED'?report.coordinates:undefined);
  return [{id:String(media._id),url:'/api/v1/'+(isPublic?'public/media/':'media/')+String(media._id)+(isPublic?'':'/file'),originalName:media.originalName,capturedAt:media.capturedAt||report.reportingDate,coordinates,verificationStatus:media.verificationStatus}];
 }));
}
function scopedQuery(user:AppUser){
 const visibility:any=govRoles.includes(user.role)?{}:user.role==='GOVERNMENT_EMPLOYEE'?{employeeIds:user._id}:user.role==='CONTRACTOR'?{contractorId:user._id}:{engineerIds:user._id};
 return {...visibility,...(user.demonstration?{demonstration:true}:{}),status:{$ne:'ARCHIVED'}};
}
const router=express.Router();
router.post('/auth/login',createLoginRateLimiter({windowMs:15*60*1000,limit:loginRateLimit}),asyncRoute(async(req,res)=>{
 const body=z.object({email:z.string().email().transform(s=>s.toLowerCase()),password:z.string().min(1).max(200)}).safeParse(req.body);
 if(!body.success){fail(res,400,'VALIDATION_ERROR','Enter a valid email and password.');return}
 const user=await UserModel.findOne({email:body.data.email,isActive:true,...(process.env.NODE_ENV==='production'?{demonstration:{$ne:true}}:{})}).select('+passwordHash');
 if(!user||!await bcrypt.compare(body.data.password,user.passwordHash)){fail(res,401,'INVALID_CREDENTIALS','Email or password is incorrect.');return}
 const safe={_id:user._id,name:user.name,email:user.email,role:user.role,organization:user.organization,demonstration:user.demonstration===true};
 setSession(res,tokenFor(safe as AppUser));send(res,safe);
}));
router.get('/auth/config',(_req,res)=>send(res,{demoLoginEnabled:developmentAuth.enabled,productionReadOnlyDemo:developmentAuth.productionReadOnlyDemo}));
if(developmentAuth.enabled)router.post('/auth/dev-session',createLoginRateLimiter({windowMs:15*60*1000,limit:loginRateLimit}),asyncRoute(async(req,res)=>{
  const body=z.object({role:z.string().optional(),email:z.string().optional(),password:z.string().optional()}).strict().refine(value=>(value.email===undefined&&value.password===undefined)||hasDevelopmentCredentials(value.email,value.password),{message:'Enter a non-empty demo email and password.'}).safeParse(req.body||{});
 if(!body.success||(body.data.role!==undefined&&!isDevelopmentRole(body.data.role))){fail(res,400,'VALIDATION_ERROR','Choose a supported development role.');return}
 const role=body.data.role&&isDevelopmentRole(body.data.role)?body.data.role:developmentAuth.defaultRole;
 const identity=developmentAccounts[role];
 let user=await UserModel.findOne({email:identity.email});
 if(user&&!user.demonstration){fail(res,409,'DEV_ACCOUNT_CONFLICT','A non-demo account already uses this development email.');return}
 if(!user){
  try{
   user=await UserModel.findOneAndUpdate({email:identity.email},{$setOnInsert:{...identity,passwordHash:await bcrypt.hash(randomBytes(48).toString('hex'),12),isActive:true,demonstration:true}},{new:true,upsert:true,runValidators:true,setDefaultsOnInsert:true});
  }catch(error){
   if((error as {code?:number}).code!==11000)throw error;
   user=await UserModel.findOne({email:identity.email});
  }
 }
 if(!user||!user.demonstration){fail(res,409,'DEV_ACCOUNT_CONFLICT','A non-demo account already uses this development email.');return}
 user.name=identity.name;user.role=identity.role;user.organization=identity.organization;user.isActive=true;user.demonstration=true;await user.save();
 const safe={_id:user._id,name:user.name,email:user.email,role:user.role,organization:user.organization,demonstration:true};
 setSession(res,tokenFor(safe as AppUser));send(res,safe);
}));
router.post('/auth/logout',(_req,res)=>{res.clearCookie(cookieName,sessionCookieOptions());send(res,{signedOut:true})});
router.post('/auth/refresh',auth,asyncRoute(async(req,res)=>{setSession(res,tokenFor(req.user!));send(res,{refreshed:true})}));
router.get('/auth/me',auth,asyncRoute(async(req,res)=>send(res,req.user)));
router.get('/users',auth,roles(...govRoles),asyncRoute(async(req,res)=>{const users=await UserModel.find({isActive:true,...(req.user!.demonstration?{demonstration:true}:{})}).where('role').in(['CONTRACTOR','GOVERNMENT_EMPLOYEE','FIELD_ENGINEER']).select('name role organization').sort({name:1}).lean();send(res,{contractors:users.filter(u=>u.role==='CONTRACTOR'),employees:users.filter(u=>u.role==='GOVERNMENT_EMPLOYEE'),engineers:users.filter(u=>u.role==='FIELD_ENGINEER')})}));
router.get('/contractor/projects',auth,roles('CONTRACTOR'),asyncRoute(async(req,res)=>{const items=await ProjectModel.find({contractorId:req.user!._id,...(req.user!.demonstration?{demonstration:true}:{})}).sort({updatedAt:-1}).populate('contractorId','name organization').populate('employeeIds','name organization').populate('engineerIds','name organization');send(res,{items,total:items.length})}));
router.get('/engineer/assignments',auth,roles('FIELD_ENGINEER'),asyncRoute(async(req,res)=>{const items=await ProjectModel.find({engineerIds:req.user!._id,...(req.user!.demonstration?{demonstration:true}:{})}).sort({updatedAt:-1}).populate('contractorId','name organization').populate('employeeIds','name organization');send(res,{items,total:items.length})}));
router.get('/projects',auth,roles(...projectReadRoles),asyncRoute(async(req,res)=>{
 const page=Math.max(1,Number(req.query.page)||1);const limit=Math.min(100,Math.max(1,Number(req.query.limit)||50));
 const query:any={...scopedQuery(req.user!)};
 if(req.query.status)query.status=String(req.query.status);
 if(req.query.category)query.category=String(req.query.category);
 if(req.query.search){const search=searchValue(req.query.search);query.$or=[{name:{$regex:search,$options:'i'}},{projectCode:{$regex:search,$options:'i'}},{'location.district':{$regex:search,$options:'i'}}]}
  const [items,total]=await Promise.all([ProjectModel.find(query).sort({updatedAt:-1}).skip((page-1)*limit).limit(limit).populate('contractorId','name organization').populate('employeeIds','name organization').populate('engineerIds','name organization'),ProjectModel.countDocuments(query)]);
 send(res,{items,total,page,limit});
}));
router.post('/projects',auth,roles(...govRoles),asyncRoute(async(req,res)=>{
  const schema=z.object({name:z.string().trim().min(3).max(180),description:z.string().max(4000).default(''),category:z.enum(['Roads','Bridges','Railways','Public Buildings','Water Infrastructure','Urban Development','Other Infrastructure']),constructionType:z.string().trim().max(120).optional(),department:z.string().trim().max(180).optional(),fundingSource:z.string().trim().max(180).optional(),state:z.string().min(2),district:z.string().min(2),address:z.string().default(''),latitude:z.coerce.number().min(-90).max(90),longitude:z.coerce.number().min(-180).max(180),budget:z.coerce.number().positive(),startDate:z.coerce.date(),expectedCompletionDate:z.coerce.date(),isPublic:z.boolean().default(false),contractorId:z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),employeeIds:z.array(z.string().regex(/^[0-9a-fA-F]{24}$/)).max(100).default([]),engineerIds:z.array(z.string().regex(/^[0-9a-fA-F]{24}$/)).max(100).default([])}).safeParse(req.body);
 if(!schema.success){fail(res,400,'VALIDATION_ERROR','Project fields are invalid.');return}
 const x=schema.data;
 if(x.contractorId){const c=await UserModel.findOne({_id:x.contractorId,role:'CONTRACTOR',isActive:true});if(!c){fail(res,400,'INVALID_CONTRACTOR','Choose an active contractor account.');return}}
  if(x.employeeIds.length){const count=await UserModel.countDocuments({_id:{$in:x.employeeIds},role:'GOVERNMENT_EMPLOYEE',isActive:true});if(count!==new Set(x.employeeIds).size){fail(res,400,'INVALID_EMPLOYEE','Choose active government employee accounts.');return}}
 if(x.engineerIds.length){const count=await UserModel.countDocuments({_id:{$in:x.engineerIds},role:'FIELD_ENGINEER',isActive:true});if(count!==new Set(x.engineerIds).size){fail(res,400,'INVALID_ENGINEER','Choose active field engineer accounts.');return}}
 if(x.expectedCompletionDate<=x.startDate){fail(res,400,'INVALID_DATES','Expected completion must follow the start date.');return}
  const project=await ProjectModel.create({projectCode:'PM-'+new Date().getFullYear()+'-'+Math.random().toString(36).slice(2,6).toUpperCase(),name:x.name,description:x.description,category:x.category,constructionType:x.constructionType||x.category,department:x.department||'',fundingSource:x.fundingSource||'',location:{state:x.state,district:x.district,address:x.address,coordinates:{type:'Point',coordinates:[x.longitude,x.latitude]}},budget:{sanctioned:x.budget,disbursed:0},startDate:x.startDate,expectedCompletionDate:x.expectedCompletionDate,isPublic:x.isPublic,status:'PLANNED',createdBy:req.user!._id,demonstration:req.user!.demonstration===true,contractorId:x.contractorId||undefined,employeeIds:x.employeeIds.map(id=>new Types.ObjectId(id)),engineerIds:x.engineerIds.map(id=>new Types.ObjectId(id))});
 await recordAudit(req.user!,'PROJECT_CREATED','Project',project._id,{projectCode:project.projectCode});
  const assigned=[...(project.contractorId?[project.contractorId as Types.ObjectId]:[]),...(project.employeeIds as Types.ObjectId[]),...(project.engineerIds as Types.ObjectId[])];await notify(assigned,'PROJECT_ASSIGNMENT','New project assignment',project.name+' was assigned to your account.',project._id);
 send(res,project,201);
}));
router.get('/projects/:id',auth,asyncRoute(async(req,res)=>{
 const id=idSchema.safeParse(req.params.id);if(!id.success){fail(res,400,'INVALID_ID','Project ID is invalid.');return}
 const project=await projectFor(req.user!,id.data);if(!project){fail(res,404,'NOT_FOUND','Project was not found.');return}
   const [milestones,reports,inspections,photos,aiReports,cameraAnalyses,populatedProject]=await Promise.all([
   MilestoneModel.find({projectId:project._id}).sort({plannedEndDate:1}),
   ProgressReportModel.find({projectId:project._id}).sort({reportingDate:-1}).limit(30).populate('mediaIds','originalName mimeType capturedAt captureTimeZone captureReference captureMethod imageHash coordinates locationAccuracy verificationStatus isPublicApproved ownerId'),
   InspectionModel.find({projectId:project._id}).sort({inspectionDate:-1}).limit(20).populate('engineerId','name organization'),
   MediaAssetModel.find({projectId:project._id}).select('projectId ownerId originalName mimeType sizeBytes capturedAt captureTimeZone captureReference captureMethod imageHash coordinates locationAccuracy verificationStatus isPublicApproved createdAt').sort({capturedAt:-1,createdAt:-1}).limit(200).populate('ownerId','name role organization'),
   AIInsightModel.find({projectId:project._id}).sort({generatedAt:-1}).limit(10),
    CameraAnalysisModel.find({projectId:project._id}).sort({generatedAt:-1}).limit(100).populate('requestedBy','name role').populate('reviewerId','name role'),
    project.populate([{path:'contractorId',select:'name organization'},{path:'employeeIds',select:'name organization'},{path:'engineerIds',select:'name organization'},{path:'createdBy',select:'name organization'}])
  ]);
  const comparisonReports=await ProgressReportModel.find({projectId:project._id}).select('reportingDate coordinates locationVerificationStatus mediaIds').sort({reportingDate:1}).limit(2000).populate('mediaIds','originalName capturedAt coordinates verificationStatus isPublicApproved').lean();
 const verifiedPhotos=photoCandidates(comparisonReports);
   send(res,{project:populatedProject,milestones,reports,inspections,photos,aiReports,cameraAnalyses,beforeAfter:buildBeforeAfterPair(verifiedPhotos),latestVerifiedPhoto:selectLatestVerifiedPhoto(verifiedPhotos)});
}));
router.patch('/projects/:id',auth,roles(...govRoles),asyncRoute(async(req,res)=>{
 const id=idSchema.safeParse(req.params.id);if(!id.success){fail(res,400,'INVALID_ID','Project ID is invalid.');return}
 const project=await ProjectModel.findById(id.data);if(!project){fail(res,404,'NOT_FOUND','Project was not found.');return}
  const previousAssignees=new Set([...(project.contractorId?[String(project.contractorId)]:[]),...project.employeeIds.map(String),...project.engineerIds.map(String)]);
  const schema=z.object({name:z.string().trim().min(3).max(180).optional(),description:z.string().max(4000).optional(),constructionType:z.string().trim().max(120).optional(),department:z.string().trim().max(180).optional(),fundingSource:z.string().trim().max(180).optional(),state:z.string().min(2).optional(),district:z.string().min(2).optional(),address:z.string().max(400).optional(),status:z.enum(['PLANNED','ACTIVE','AT_RISK','DELAYED','COMPLETED','ARCHIVED']).optional(),category:z.enum(['Roads','Bridges','Railways','Public Buildings','Water Infrastructure','Urban Development','Other Infrastructure']).optional(),budget:z.coerce.number().positive().optional(),isPublic:z.boolean().optional(),startDate:z.coerce.date().optional(),expectedCompletionDate:z.coerce.date().optional(),latitude:z.coerce.number().min(-90).max(90).optional(),longitude:z.coerce.number().min(-180).max(180).optional(),contractorId:z.string().regex(/^[0-9a-fA-F]{24}$/).nullable().optional(),employeeIds:z.array(z.string().regex(/^[0-9a-fA-F]{24}$/)).max(100).optional(),engineerIds:z.array(z.string().regex(/^[0-9a-fA-F]{24}$/)).max(100).optional()}).strict().safeParse(req.body);
 if(!schema.success){fail(res,400,'VALIDATION_ERROR','Project update is invalid.');return}
 if(schema.data.contractorId){const c=await UserModel.findOne({_id:schema.data.contractorId,role:'CONTRACTOR',isActive:true});if(!c){fail(res,400,'INVALID_CONTRACTOR','Choose an active contractor account.');return}}
  if(schema.data.employeeIds){const count=await UserModel.countDocuments({_id:{$in:schema.data.employeeIds},role:'GOVERNMENT_EMPLOYEE',isActive:true});if(count!==new Set(schema.data.employeeIds).size){fail(res,400,'INVALID_EMPLOYEE','Choose active government employee accounts.');return}}
 if(schema.data.engineerIds){const count=await UserModel.countDocuments({_id:{$in:schema.data.engineerIds},role:'FIELD_ENGINEER',isActive:true});if(count!==new Set(schema.data.engineerIds).size){fail(res,400,'INVALID_ENGINEER','Choose active field engineer accounts.');return}}
  const location=project.location!;const projectBudget=project.budget!;const {budget,state,district,address,...updates}=schema.data;Object.assign(project,updates);if(state!==undefined)location.state=state;if(district!==undefined)location.district=district;if(address!==undefined)location.address=address;if(budget!==undefined){const allocation=(await MilestoneModel.aggregate([{$match:{projectId:project._id}},{$group:{_id:null,total:{$sum:'$allocatedAmount'}}}]))[0]?.total||0;if(budget<projectBudget.disbursed||budget<allocation){fail(res,409,'BUDGET_BELOW_COMMITMENTS','Sanctioned budget cannot be reduced below recorded disbursements or milestone allocations.');return}projectBudget.sanctioned=budget;project.financialProgress=budget?Math.min(100,projectBudget.disbursed/budget*100):0}if(project.expectedCompletionDate<=project.startDate){fail(res,400,'INVALID_DATES','Expected completion must follow the start date.');return}if(schema.data.contractorId!==undefined)project.contractorId=schema.data.contractorId?new Types.ObjectId(schema.data.contractorId):undefined;if(schema.data.employeeIds)project.employeeIds=schema.data.employeeIds.map(id=>new Types.ObjectId(id));if(schema.data.engineerIds)project.engineerIds=schema.data.engineerIds.map(id=>new Types.ObjectId(id));if(schema.data.latitude!==undefined||schema.data.longitude!==undefined){const coordinates=location.coordinates!;const c=coordinates.coordinates;coordinates.coordinates=[schema.data.longitude??c[0]!,schema.data.latitude??c[1]!]}
  await project.save();await recordAudit(req.user!,'PROJECT_UPDATED','Project',project._id,{fields:Object.keys(schema.data)});const assigned=[...(project.contractorId?[project.contractorId as Types.ObjectId]:[]),...(project.employeeIds as Types.ObjectId[]),...(project.engineerIds as Types.ObjectId[])].filter(id=>!previousAssignees.has(String(id)));await notify(assigned,'PROJECT_ASSIGNMENT','New project assignment',project.name+' was assigned to your account.',project._id);send(res,project);
}));
router.delete('/projects/:id',auth,roles(...govRoles),asyncRoute(async(req,res)=>{
 const project=await ProjectModel.findById(req.params.id);if(!project){fail(res,404,'NOT_FOUND','Project was not found.');return}
 project.status='ARCHIVED';project.isPublic=false;await project.save();await recordAudit(req.user!,'PROJECT_ARCHIVED','Project',project._id,{});send(res,{archived:true});
}));
router.get('/government/dashboard',auth,roles(...govReadRoles),asyncRoute(async(req,res)=>{
 const query=scopedQuery(req.user!);const items=await ProjectModel.find(query).sort({updatedAt:-1}).limit(100).populate('contractorId','name organization').populate('employeeIds','name organization').populate('engineerIds','name organization');
 const count=items.length;const budget=items.reduce((s,p)=>s+p.budget!.sanctioned,0);const disbursed=items.reduce((s,p)=>s+p.budget!.disbursed,0);
 const budgetMismatchThresholdPercentage=getBudgetMismatchThreshold();const projects=items.map(project=>({...project.toObject(),budgetProgressMismatch:calculateBudgetProgressMismatch(project.budget!.sanctioned,project.budget!.disbursed,project.physicalProgress,budgetMismatchThresholdPercentage)}));
 const visibleIds=items.map(project=>project._id);send(res,{totalProjects:count,activeProjects:items.filter(p=>p.status==='ACTIVE').length,completedProjects:items.filter(p=>p.status==='COMPLETED').length,delayedProjects:items.filter(p=>p.status==='DELAYED').length,atRiskProjects:items.filter(p=>p.status==='AT_RISK').length,sanctionedBudget:budget,disbursedFunds:disbursed,averageProgress:count?items.reduce((s,p)=>s+p.physicalProgress,0)/count:0,pendingMilestones:await MilestoneModel.countDocuments({projectId:{$in:visibleIds},submissionStatus:'SUBMITTED'}),budgetMismatchThresholdPercentage,projects});
}));
router.get('/map/projects',auth,roles(...projectReadRoles),asyncRoute(async(req,res)=>{
 const query:any={...scopedQuery(req.user!)};
 if(req.query.latitude!==undefined||req.query.longitude!==undefined||req.query.radiusMeters!==undefined){const point=z.object({latitude:z.coerce.number().min(-90).max(90),longitude:z.coerce.number().min(-180).max(180),radiusMeters:z.coerce.number().min(1).max(500000).default(25000)}).safeParse(req.query);if(!point.success){fail(res,400,'INVALID_MAP_QUERY','Latitude, longitude and an optional radius from 1 to 500000 metres are required.');return}query['location.coordinates']={$near:{$geometry:{type:'Point',coordinates:[point.data.longitude,point.data.latitude]},$maxDistance:point.data.radiusMeters}}}
 const items=await ProjectModel.find(query).select('projectCode name location budget physicalProgress financialProgress expectedCompletionDate status contractorId isPublic demonstration').limit(500).populate('contractorId','name organization');send(res,items);
}));
router.get('/evidence',auth,roles(...projectReadRoles),asyncRoute(async(req,res)=>{
 const visibleProjects=await ProjectModel.find(scopedQuery(req.user!)).select('_id').limit(1000).lean();
 if(!visibleProjects.length){send(res,[]);return}
 const query:any={projectId:{$in:visibleProjects.map(project=>project._id)}};
 if(req.query.projectId){const parsed=idSchema.safeParse(req.query.projectId);if(!parsed.success){fail(res,400,'INVALID_ID','Project ID is invalid.');return}if(!visibleProjects.some(project=>String(project._id)===parsed.data)){fail(res,404,'NOT_FOUND','Project evidence was not found.');return}query.projectId=parsed.data}
 if(req.query.verificationStatus){const parsed=z.enum(['UNVERIFIED','PENDING_REVIEW','VERIFIED']).safeParse(req.query.verificationStatus);if(!parsed.success){fail(res,400,'INVALID_STATUS','Evidence verification status is invalid.');return}query.verificationStatus=parsed.data}
 if(req.query.publicOnly==='true')query.isPublicApproved=true;
 const limit=Math.min(300,Math.max(1,Number(req.query.limit)||200));
 const evidence=await MediaAssetModel.find(query).select('projectId ownerId capturingUserId originalName mimeType sizeBytes capturedAt captureTimeZone captureReference captureMethod imageHash coordinates locationAccuracy verificationStatus isPublicApproved createdAt')
  .sort({capturedAt:-1,createdAt:-1}).limit(limit)
  .populate('projectId','projectCode name category location status isPublic')
  .populate('ownerId','name role')
  .lean();
 send(res,evidence);
}));
router.post('/projects/:id/milestones',auth,roles(...govRoles),asyncRoute(async(req,res)=>{
 const project=await ProjectModel.findById(req.params.id);if(!project){fail(res,404,'NOT_FOUND','Project was not found.');return}
 const body=z.object({name:z.string().trim().min(3).max(160),description:z.string().max(2000).default(''),plannedStartDate:z.coerce.date().optional(),plannedEndDate:z.coerce.date(),allocatedAmount:z.coerce.number().positive()}).safeParse(req.body);
 if(!body.success){fail(res,400,'VALIDATION_ERROR','Milestone fields are invalid.');return}
 const allocated=(await MilestoneModel.aggregate([{$match:{projectId:project._id}},{$group:{_id:null,total:{$sum:'$allocatedAmount'}}}]))[0]?.total||0;
 if(allocated+body.data.allocatedAmount>project.budget!.sanctioned){fail(res,409,'ALLOCATION_EXCEEDED','Milestone allocations cannot exceed the sanctioned project budget.');return}
 if(body.data.plannedStartDate&&body.data.plannedEndDate<body.data.plannedStartDate){fail(res,400,'INVALID_DATES','Milestone completion must follow its planned start.');return}
 const milestone=await MilestoneModel.create({...body.data,projectId:project._id,submissionStatus:'DRAFT',approvalStatus:'PENDING',progressPercentage:0});
 await recordAudit(req.user!,'MILESTONE_CREATED','Milestone',milestone._id,{projectId:String(project._id)});send(res,milestone,201);
}));
 router.get('/projects/:id/progress',auth,asyncRoute(async(req,res)=>{const id=typeof req.params.id==='string'?req.params.id:'';const project=await projectFor(req.user!,id);if(!project){fail(res,404,'NOT_FOUND','Project was not found.');return}send(res,await ProgressReportModel.find({projectId:project._id}).sort({reportingDate:-1}).limit(200).populate('engineerId','name').populate('contractorId','name'))}));
 router.get('/projects/:id/timeline',auth,asyncRoute(async(req,res)=>{const id=typeof req.params.id==='string'?req.params.id:'';const project=await projectFor(req.user!,id);if(!project){fail(res,404,'NOT_FOUND','Project was not found.');return}const [milestones,reports,inspections]=await Promise.all([MilestoneModel.find({projectId:project._id}).sort({plannedEndDate:1}),ProgressReportModel.find({projectId:project._id}).sort({reportingDate:-1}).limit(100),InspectionModel.find({projectId:project._id}).sort({inspectionDate:-1}).limit(100)]);send(res,{milestones,reports,inspections})}));
router.get('/public/projects',asyncRoute(async(req,res)=>{
 const page=Math.max(1,Number(req.query.page)||1);const limit=Math.min(100,Math.max(1,Number(req.query.limit)||50));const query:any={isPublic:true,status:{$ne:'ARCHIVED'}};
 if(req.query.status)query.status=String(req.query.status);
 if(req.query.district)query['location.district']=String(req.query.district);
 if(req.query.search){const search=searchValue(req.query.search);query.$or=[{name:{$regex:search,$options:'i'}},{projectCode:{$regex:search,$options:'i'}},{category:{$regex:search,$options:'i'}},{'location.district':{$regex:search,$options:'i'}}]}
 const [items,total]=await Promise.all([ProjectModel.find(query).sort({updatedAt:-1}).skip((page-1)*limit).limit(limit).lean(),ProjectModel.countDocuments(query)]);
 send(res,{items:items.map(publicProject),total,page,limit});
}));
router.get('/public/statistics',asyncRoute(async(_req,res)=>{
 const projects=await ProjectModel.find({isPublic:true,status:{$ne:'ARCHIVED'}}).select('status budget.sanctioned').lean();
 send(res,{total:projects.length,active:projects.filter(p=>p.status==='ACTIVE'||p.status==='AT_RISK').length,completed:projects.filter(p=>p.status==='COMPLETED').length,delayed:projects.filter(p=>p.status==='DELAYED').length,sanctionedBudget:projects.reduce((s,p)=>s+(p.budget?.sanctioned||0),0)});
}));
router.get('/public/evidence',asyncRoute(async(req,res)=>{
 const limit=Math.min(200,Math.max(1,Number(req.query.limit)||100));
 const publicProjects=await ProjectModel.find({isPublic:true,status:{$ne:'ARCHIVED'}}).select('_id').limit(1000).lean();
 if(!publicProjects.length){send(res,[]);return}
 const photos=await MediaAssetModel.find({projectId:{$in:publicProjects.map(project=>project._id)},isPublicApproved:true,verificationStatus:'VERIFIED'})
  .select('projectId originalName mimeType capturedAt coordinates locationAccuracy verificationStatus isPublicApproved createdAt')
  .sort({capturedAt:-1,createdAt:-1}).limit(limit)
  .populate('projectId','projectCode name category location')
  .lean();
 const published=photos.flatMap(photo=>{
  const project=photo.projectId as unknown as {_id:Types.ObjectId;projectCode:string;name:string;category:string;location?:{state?:string;district?:string}};
  if(!project?.projectCode)return [];
  return [{
   _id:photo._id,
   project:{_id:project._id,projectCode:project.projectCode,name:project.name,category:project.category,location:{state:project.location?.state,district:project.location?.district}},
   originalName:photo.originalName,
   mimeType:photo.mimeType,
   capturedAt:photo.capturedAt,
   verificationStatus:photo.verificationStatus,
   isPublicApproved:photo.isPublicApproved,
   createdAt:photo.createdAt,
   url:'/api/v1/public/media/'+photo._id
  }];
 });
 send(res,published);
}));
router.get('/public/projects/:id',asyncRoute(async(req,res)=>{
 const project=await ProjectModel.findOne({_id:req.params.id,isPublic:true,status:{$ne:'ARCHIVED'}}).lean();if(!project){fail(res,404,'NOT_FOUND','Public project was not found.');return}
 const milestones=await MilestoneModel.find({projectId:project._id,submissionStatus:'APPROVED'}).select('name description plannedEndDate actualCompletionDate progressPercentage approvalStatus').sort({plannedEndDate:1}).lean();
 const photos=await MediaAssetModel.find({projectId:project._id,isPublicApproved:true,verificationStatus:'VERIFIED'}).select('_id originalName capturedAt').sort({capturedAt:1}).lean();
 const comparisonReports=await ProgressReportModel.find({projectId:project._id}).select('reportingDate coordinates locationVerificationStatus mediaIds').sort({reportingDate:1}).limit(2000).populate('mediaIds','originalName capturedAt coordinates verificationStatus isPublicApproved').lean();
 send(res,{project:publicProject(project),milestones,photos:photos.map(p=>({_id:p._id,originalName:p.originalName,capturedAt:p.capturedAt,url:'/api/v1/public/media/'+p._id})),beforeAfter:buildBeforeAfterPair(photoCandidates(comparisonReports,true))});
}));
router.get('/public/projects/:id/qr-board',asyncRoute(async(req,res)=>{
 const parsedId=idSchema.safeParse(req.params.id);if(!parsedId.success){fail(res,400,'INVALID_ID','Project ID is invalid.');return}
 const project=await ProjectModel.findOne({_id:parsedId.data,isPublic:true,status:{$ne:'ARCHIVED'}}).lean();if(!project){fail(res,404,'NOT_FOUND','Public project board was not found.');return}
 const [contractor,reports,inspections,photo]=await Promise.all([
  project.contractorId?UserModel.findById(project.contractorId).select('name organization').lean():Promise.resolve(null),
  ProgressReportModel.find({projectId:project._id,locationVerificationStatus:'VERIFIED'}).select('progressPercentage reportingDate').sort({reportingDate:-1}).limit(100).lean(),
  InspectionModel.find({projectId:project._id,inspectionStatus:'VERIFIED',verifiedProgress:{$exists:true}}).select('verifiedProgress inspectionDate').sort({inspectionDate:-1}).limit(100).lean(),
  MediaAssetModel.findOne({projectId:project._id,verificationStatus:'VERIFIED',isPublicApproved:true}).select('_id originalName capturedAt createdAt').sort({capturedAt:-1,createdAt:-1}).lean()
 ]);
 const progress=selectLatestVerifiedProgress([
  ...reports.map(report=>({percentage:report.progressPercentage,capturedAt:report.reportingDate})),
  ...inspections.map(inspection=>({percentage:inspection.verifiedProgress!,capturedAt:inspection.inspectionDate}))
 ]);
 send(res,{projectId:project._id,projectCode:project.projectCode,projectName:project.name,contractor:contractor?.organization||contractor?.name||'Not assigned',sanctionedBudget:project.budget?.sanctioned||0,deadline:project.expectedCompletionDate,latestVerifiedProgress:progress,lastVerifiedPhoto:photo?{url:'/api/v1/public/media/'+photo._id,originalName:photo.originalName,capturedAt:photo.capturedAt||photo.createdAt}:null});
}));
router.get('/milestones',auth,roles(...projectReadRoles),asyncRoute(async(req,res)=>{
  const projectIds=canViewAllGovernmentProjects(req.user!)?undefined:(await ProjectModel.find(scopedQuery(req.user!)).select('_id')).map(p=>p._id);
 const query:any=projectIds?{projectId:{$in:projectIds}}:{};const items=await MilestoneModel.find(query).sort({plannedEndDate:1}).populate('projectId','projectCode name').populate('submittedBy','name').populate('reviewedBy','name');send(res,items);
}));
router.get('/delay-reasons',auth,roles(...projectReadRoles),asyncRoute(async(req,res)=>{
  const projectIds=canViewAllGovernmentProjects(req.user!)?undefined:(await ProjectModel.find(scopedQuery(req.user!)).select('_id')).map(project=>project._id);
 const query:any=projectIds?{projectId:{$in:projectIds}}:{};
 const items=await DelayReasonModel.find(query).sort({resolutionDeadline:1,createdAt:-1}).limit(500).populate('projectId','projectCode name').populate('createdBy','name role');send(res,items);
}));
router.post('/projects/:id/delay-reasons',auth,roles(...govRoles),asyncRoute(async(req,res)=>{
 const parsedProjectId=idSchema.safeParse(req.params.id);if(!parsedProjectId.success){fail(res,400,'INVALID_ID','Project ID is invalid.');return}
 const project=await ProjectModel.findById(parsedProjectId.data);if(!project){fail(res,404,'NOT_FOUND','Project was not found.');return}
 const body=z.object({category:z.enum(['MATERIAL_SHORTAGE','PAYMENT_PENDING','PERMISSION','WEATHER','LABOUR','OTHER']),description:z.string().trim().min(3).max(2000),responsiblePerson:z.string().trim().min(2).max(120),resolutionDeadline:z.coerce.date()}).safeParse(req.body);
 if(!body.success){fail(res,400,'VALIDATION_ERROR','Delay reason fields are invalid.');return}
 const reason=await DelayReasonModel.create({...body.data,projectId:project._id,status:'OPEN',createdBy:req.user!._id,createdByRole:req.user!.role as 'GOVERNMENT_ADMIN'|'GOVERNMENT_OFFICER'});await recordAudit(req.user!,'DELAY_REASON_CREATED','DelayReason',reason._id,{projectId:String(project._id),category:reason.category,status:reason.status,responsiblePerson:reason.responsiblePerson,resolutionDeadline:reason.resolutionDeadline});send(res,reason,201);
}));
router.patch('/delay-reasons/:id/status',auth,roles(...govRoles),asyncRoute(async(req,res)=>{
 const parsedId=idSchema.safeParse(req.params.id);if(!parsedId.success){fail(res,400,'INVALID_ID','Delay reason ID is invalid.');return}
 const body=z.object({status:z.enum(['IN_PROGRESS','RESOLVED'])}).safeParse(req.body);if(!body.success){fail(res,400,'VALIDATION_ERROR','Delay reason status is invalid.');return}
 const reason=await DelayReasonModel.findById(parsedId.data);if(!reason){fail(res,404,'NOT_FOUND','Delay reason was not found.');return}
 if(reason.status==='RESOLVED'){fail(res,409,'INVALID_WORKFLOW','A resolved delay reason cannot be changed through this action.');return}
 const previousStatus=reason.status;reason.status=body.data.status;if(body.data.status==='RESOLVED')reason.resolvedAt=new Date();else reason.resolvedAt=undefined;await reason.save();await recordAudit(req.user!,'DELAY_REASON_STATUS_CHANGED','DelayReason',reason._id,{previousStatus,nextStatus:reason.status});send(res,reason);
}));
 router.get('/contractor/milestones',auth,roles('CONTRACTOR'),asyncRoute(async(req,res)=>{const projects=await ProjectModel.find({contractorId:req.user!._id,...(req.user!.demonstration?{demonstration:true}:{})}).select('_id');send(res,await MilestoneModel.find({projectId:{$in:projects.map(p=>p._id)}}).sort({plannedEndDate:1}).populate('projectId','projectCode name'))}));
router.get('/government/approvals',auth,roles(...govRoles),asyncRoute(async(req,res)=>{const projectIds=canViewAllGovernmentProjects(req.user!)?undefined:await ProjectModel.find(scopedQuery(req.user!)).distinct('_id');const query:any={submissionStatus:'SUBMITTED',...(projectIds?{projectId:{$in:projectIds}}:{})};send(res,await MilestoneModel.find(query).populate('projectId','projectCode name').populate('submittedBy','name').sort({updatedAt:1}))}));
router.post('/contractor/milestones/:id/submit',auth,roles('CONTRACTOR'),asyncRoute(async(req,res)=>{
 const milestone=await MilestoneModel.findById(req.params.id);if(!milestone){fail(res,404,'NOT_FOUND','Milestone was not found.');return}
 const project=await ProjectModel.findById(milestone.projectId);if(!project||!canAccessProject(req.user!,project)){fail(res,403,'FORBIDDEN','This milestone is not assigned to your account.');return}
 if(!['DRAFT','NEEDS_INFO','REJECTED'].includes(milestone.submissionStatus)){fail(res,409,'INVALID_WORKFLOW','This milestone cannot be submitted in its current state.');return}
 const previousState={submissionStatus:milestone.submissionStatus,approvalStatus:milestone.approvalStatus,verificationStatus:milestone.verificationStatus};milestone.submissionStatus='SUBMITTED';milestone.approvalStatus='PENDING';milestone.verificationStatus='PENDING';milestone.verifiedBy=undefined;milestone.verifiedAt=undefined;milestone.verificationRemarks='';milestone.submittedBy=req.user!._id;milestone.remarks='';await milestone.save();await recordAudit(req.user!,'MILESTONE_SUBMITTED','Milestone',milestone._id,{projectId:String(project._id),previousState,nextState:{submissionStatus:milestone.submissionStatus,approvalStatus:milestone.approvalStatus,verificationStatus:milestone.verificationStatus}});await notify(await governmentIds(),'MILESTONE_SUBMITTED','Milestone submitted',project.name+' has a milestone awaiting review.',milestone._id);await notify(project.engineerIds as Types.ObjectId[],'MILESTONE_NEEDS_VERIFICATION','Milestone needs field verification',project.name+' has a contractor-submitted milestone awaiting engineer verification.',milestone._id);send(res,milestone);
}));
router.post('/engineer/milestones/:id/verify',auth,roles('FIELD_ENGINEER'),asyncRoute(async(req,res)=>{
 const milestone=await MilestoneModel.findById(req.params.id);if(!milestone){fail(res,404,'NOT_FOUND','Milestone was not found.');return}
 const project=await projectFor(req.user!,String(milestone.projectId));if(!project){fail(res,403,'FORBIDDEN','This milestone is not assigned to your account.');return}
 if(milestone.submissionStatus!=='SUBMITTED'){fail(res,409,'INVALID_WORKFLOW','Only submitted milestones can receive engineering verification.');return}
 const body=z.object({verificationStatus:z.enum(['VERIFIED','NEEDS_REVIEW']),remarks:z.string().max(1000).default('')}).safeParse(req.body);if(!body.success){fail(res,400,'VALIDATION_ERROR','Engineering verification fields are invalid.');return}
 const previousState={submissionStatus:milestone.submissionStatus,verificationStatus:milestone.verificationStatus};milestone.verificationStatus=body.data.verificationStatus;milestone.verifiedBy=req.user!._id;milestone.verifiedAt=new Date();milestone.verificationRemarks=body.data.remarks;await milestone.save();
 await recordAudit(req.user!,body.data.verificationStatus==='VERIFIED'?'MILESTONE_ENGINEERING_VERIFIED':'MILESTONE_ENGINEERING_REVIEW_REQUIRED','Milestone',milestone._id,{projectId:String(project._id),previousState,nextState:{submissionStatus:milestone.submissionStatus,verificationStatus:milestone.verificationStatus},remarks:body.data.remarks});
 await notify(await governmentIds(),'MILESTONE_ENGINEERING_REVIEWED','Engineering milestone review recorded',project.name+' has an engineering verification update.',milestone._id);
 send(res,milestone);
}));
router.post('/government/milestones/:id/:action',auth,roles(...govRoles),asyncRoute(async(req,res)=>{
 const milestone=await MilestoneModel.findById(req.params.id);if(!milestone){fail(res,404,'NOT_FOUND','Milestone was not found.');return}
 const parsed=parseOfficerReview(req.params.action,req.body);if(!parsed.success){fail(res,400,parsed.code,parsed.message);return}
 const previousState={submissionStatus:milestone.submissionStatus,approvalStatus:milestone.approvalStatus,verificationStatus:milestone.verificationStatus};const transition=applyOfficerReview(previousState,parsed.data.action);if(!transition.success){fail(res,409,transition.code,transition.message);return}
 const approved=parsed.data.action==='approve';Object.assign(milestone,transition.changes);milestone.reviewedBy=req.user!._id;milestone.remarks=parsed.data.remarks;await milestone.save();
 const nextState={submissionStatus:milestone.submissionStatus,approvalStatus:milestone.approvalStatus,verificationStatus:milestone.verificationStatus};await recordAudit(req.user!,approved?'MILESTONE_APPROVED':'MILESTONE_REJECTED','Milestone',milestone._id,{previousState,nextState,reason:approved?undefined:parsed.data.remarks});
 const project=await ProjectModel.findById(milestone.projectId);if(project){const recipients=project.contractorId?[project.contractorId]:[];const message=approved?milestone.name+' was approved.':milestone.name+' was returned for changes: '+parsed.data.remarks;await notify(recipients,'MILESTONE_REVIEW',approved?'Milestone approved':'Milestone rejected',message,milestone._id)}
 send(res,milestone);
}));
router.get('/progress',auth,roles(...projectReadRoles),asyncRoute(async(req,res)=>{
  const pids=canViewAllGovernmentProjects(req.user!)?undefined:(await ProjectModel.find(scopedQuery(req.user!)).select('_id')).map(x=>x._id);
 const q:any=pids?{projectId:{$in:pids}}:{};if(req.user!.role==='CONTRACTOR')q.contractorId=req.user!._id;if(req.user!.role==='FIELD_ENGINEER')q.engineerId=req.user!._id;
 send(res,await ProgressReportModel.find(q).sort({reportingDate:-1}).limit(200).populate('projectId','projectCode name').populate('mediaIds','originalName mimeType verificationStatus'));
}));
const progressSchema=z.object({projectId:z.string().regex(/^[0-9a-fA-F]{24}$/),reportingDate:z.coerce.date().default(()=>new Date()),description:z.string().min(3).max(4000),progressPercentage:z.coerce.number().min(0).max(100),completedWork:z.string().default(''),pendingWork:z.string().default(''),coordinates:z.object({latitude:z.number().min(-90).max(90),longitude:z.number().min(-180).max(180)}).optional(),locationAccuracy:z.number().min(0).optional(),locationVerificationStatus:z.enum(['VERIFIED','OUTSIDE_RADIUS','PENDING_REVIEW','NOT_CAPTURED']).optional(),mediaIds:z.array(z.string().regex(/^[0-9a-fA-F]{24}$/)).default([])});
router.post('/contractor/progress',auth,roles('CONTRACTOR'),asyncRoute(async(req,res)=>{
 const parsed=progressSchema.safeParse(req.body);if(!parsed.success){fail(res,400,'VALIDATION_ERROR','Progress report fields are invalid.');return}
 const project=await projectFor(req.user!,parsed.data.projectId);if(!project){fail(res,404,'NOT_FOUND','Assigned project was not found.');return}
 const mediaIds=await validMediaIds(parsed.data.mediaIds,req.user!,project._id);if(!mediaIds){fail(res,403,'MEDIA_NOT_AUTHORIZED','One or more photographs do not belong to this user and project.');return}const record=await ProgressReportModel.create({...parsed.data,projectId:project._id,contractorId:req.user!._id,mediaIds,submissionSource:'CONTRACTOR',syncStatus:'SYNCED',locationVerificationStatus:serverLocationStatus(project,parsed.data.coordinates,parsed.data.locationAccuracy)});
 project.physicalProgress=Math.max(project.physicalProgress,record.progressPercentage);await project.save();await recordAudit(req.user!,'PROGRESS_SUBMITTED','ProgressReport',record._id,{projectId:String(project._id)});await notify(project.engineerIds as Types.ObjectId[],'PROGRESS_SUBMITTED','New progress report',project.name+' received a contractor progress report.',record._id);
 send(res,record,201);
}));
router.get('/inspections',auth,roles(...projectReadRoles),asyncRoute(async(req,res)=>{
  const pids=canViewAllGovernmentProjects(req.user!)?undefined:(await ProjectModel.find(scopedQuery(req.user!)).select('_id')).map(x=>x._id);
 const q:any=pids?{projectId:{$in:pids}}:{};if(req.user!.role==='FIELD_ENGINEER')q.engineerId=req.user!._id;
 send(res,await InspectionModel.find(q).sort({inspectionDate:-1}).limit(200).populate('projectId','projectCode name').populate('engineerId','name'));
}));
router.post('/engineer/verify-location',auth,roles('FIELD_ENGINEER'),asyncRoute(async(req,res)=>{
 const body=z.object({projectId:z.string(),latitude:z.number().min(-90).max(90),longitude:z.number().min(-180).max(180),accuracy:z.number().min(0).optional()}).safeParse(req.body);
 if(!body.success){fail(res,400,'VALIDATION_ERROR','A valid device location is required.');return}
 const project=await projectFor(req.user!,body.data.projectId);if(!project){fail(res,404,'NOT_FOUND','Assigned project was not found.');return}
 const [longitude,latitude]=project.location!.coordinates!.coordinates as [number,number];const distance=distanceMeters({latitude,longitude},{latitude:body.data.latitude,longitude:body.data.longitude});const radius=Math.max(25,Number(process.env.LOCATION_VERIFICATION_RADIUS_METERS)||250);const withinRadius=verifyDistance(distance,radius)==='VERIFIED';const verified=withinRadius&&(body.data.accuracy??999)<=100;const status=verified?'VERIFIED':withinRadius?'PENDING_REVIEW':'OUTSIDE_RADIUS';
 send(res,{distanceMeters:distance,verified,status,radiusMeters:radius,accuracyMeters:body.data.accuracy??null});
}));
router.post('/engineer/inspections',auth,roles('FIELD_ENGINEER'),asyncRoute(async(req,res)=>{
 const parsed=z.object({projectId:z.string(),inspectionDate:z.coerce.date().default(()=>new Date()),coordinates:z.object({latitude:z.number(),longitude:z.number()}).optional(),locationAccuracy:z.number().optional(),observations:z.string().min(3).max(4000),verifiedProgress:z.number().min(0).max(100).optional(),inspectionStatus:z.enum(['VERIFIED','NEEDS_REVIEW','REJECTED']),remarks:z.string().max(1000).default(''),mediaIds:z.array(z.string()).default([])}).safeParse(req.body);
 if(!parsed.success){fail(res,400,'VALIDATION_ERROR','Inspection fields are invalid.');return}
 const project=await projectFor(req.user!,parsed.data.projectId);if(!project){fail(res,404,'NOT_FOUND','Assigned project was not found.');return}
 const mediaIds=await validMediaIds(parsed.data.mediaIds,req.user!,project._id);if(!mediaIds){fail(res,403,'MEDIA_NOT_AUTHORIZED','One or more photographs do not belong to this user and project.');return}
 const locationStatus=serverLocationStatus(project,parsed.data.coordinates,parsed.data.locationAccuracy);const inspectionStatus=locationStatus==='VERIFIED'?parsed.data.inspectionStatus:'NEEDS_REVIEW';
 const record=await InspectionModel.create({...parsed.data,projectId:project._id,engineerId:req.user!._id,mediaIds,inspectionStatus,remarks:locationStatus==='VERIFIED'?parsed.data.remarks:(parsed.data.remarks+' Location requires manual review.')});
 await recordAudit(req.user!,'INSPECTION_SUBMITTED','Inspection',record._id,{projectId:String(project._id),inspectionStatus:record.inspectionStatus});await notify(project.contractorId?[project.contractorId]:[],'INSPECTION_COMPLETED','Inspection recorded',project.name+' received an engineer inspection.',record._id);send(res,record,201);
}));
router.post('/engineer/sync',auth,roles('FIELD_ENGINEER'),asyncRoute(async(req,res)=>{
 const parsed=progressSchema.extend({clientSubmissionId:z.string().uuid()}).safeParse(req.body);
 if(!parsed.success){fail(res,400,'VALIDATION_ERROR','Offline report fields or submission ID are invalid.');return}
 const project=await projectFor(req.user!,parsed.data.projectId);if(!project){fail(res,404,'NOT_FOUND','Assigned project was not found.');return}
 const existing=await ProgressReportModel.findOne({clientSubmissionId:parsed.data.clientSubmissionId});if(existing){if(!sameId(existing.engineerId,req.user!._id)||!sameId(existing.projectId,project._id)){fail(res,409,'SYNC_ID_REUSED','This offline submission ID is already in use.');return}send(res,{report:existing,duplicate:true});return}
 const mediaIds=await validMediaIds(parsed.data.mediaIds,req.user!,project._id);if(!mediaIds){fail(res,403,'MEDIA_NOT_AUTHORIZED','One or more photographs do not belong to this user and project.');return}
 const locationVerificationStatus=serverLocationStatus(project,parsed.data.coordinates,parsed.data.locationAccuracy);
 let report:any;
 try{report=await ProgressReportModel.create({...parsed.data,projectId:project._id,engineerId:req.user!._id,mediaIds,submissionSource:'OFFLINE_SYNC',syncStatus:'SYNCED',locationVerificationStatus})}
 catch(error){if(typeof error==='object'&&error&&'code'in error&&(error as {code?:number}).code===11000){const duplicate=await ProgressReportModel.findOne({clientSubmissionId:parsed.data.clientSubmissionId});if(duplicate&&sameId(duplicate.engineerId,req.user!._id)&&sameId(duplicate.projectId,project._id)){send(res,{report:duplicate,duplicate:true});return}}throw error}
 project.physicalProgress=Math.max(project.physicalProgress,report.progressPercentage);await project.save();
 const inspection=await InspectionModel.create({projectId:project._id,engineerId:req.user!._id,inspectionDate:parsed.data.reportingDate,coordinates:parsed.data.coordinates,locationAccuracy:parsed.data.locationAccuracy,observations:parsed.data.description,verifiedProgress:parsed.data.progressPercentage,mediaIds,inspectionStatus:locationVerificationStatus==='VERIFIED'?'VERIFIED':'NEEDS_REVIEW',remarks:locationVerificationStatus==='VERIFIED'?'':'Location evidence requires manual review.'});
 await SyncRecordModel.updateOne({clientSubmissionId:parsed.data.clientSubmissionId},{$setOnInsert:{userId:req.user!._id,projectId:project._id,status:'ACCEPTED',progressReportId:report._id,response:{reportId:String(report._id)}}},{upsert:true});
 await recordAudit(req.user!,'OFFLINE_REPORT_SYNCED','ProgressReport',report._id,{clientSubmissionId:parsed.data.clientSubmissionId});await recordAudit(req.user!,'INSPECTION_SUBMITTED','Inspection',inspection._id,{projectId:String(project._id),inspectionStatus:inspection.inspectionStatus});await notify(project.contractorId?[project.contractorId as Types.ObjectId]:[],'INSPECTION_COMPLETED','Field report received',project.name+' has a field report awaiting review.',inspection._id);send(res,{report,duplicate:false},201);
}));

const upload=multer({storage:multer.memoryStorage(),limits:{fileSize:10*1024*1024,files:1},fileFilter:(_req,file,cb)=>cb(null,['image/jpeg','image/png','image/webp'].includes(file.mimetype))});
router.post('/media/upload',auth,upload.single('file'),asyncRoute(async(req,res)=>{
 const file=req.file;if(!file){fail(res,400,'FILE_REQUIRED','Choose a JPEG, PNG or WebP image under 10 MB.');return}
 const bytes=file.buffer;const jpeg=bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff;const png=bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));const webp=bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP';
 if(!jpeg&&!png&&!webp){fail(res,400,'INVALID_IMAGE','File contents are not a supported JPEG, PNG or WebP image.');return}
  const parsed=z.object({projectId:z.string(),capturedAt:z.coerce.date().optional(),captureTimeZone:z.string().trim().min(1).max(100).optional(),captureReference:z.string().uuid().optional(),captureMethod:z.enum(['BROWSER_CAMERA']).optional(),latitude:z.coerce.number().min(-90).max(90).optional(),longitude:z.coerce.number().min(-180).max(180).optional(),locationAccuracy:z.coerce.number().min(0).optional()}).safeParse(req.body);
 if(!parsed.success){fail(res,400,'VALIDATION_ERROR','Image metadata is invalid.');return}
  if(parsed.data.captureMethod==='BROWSER_CAMERA'&&(!parsed.data.capturedAt||!parsed.data.captureTimeZone||!parsed.data.captureReference||parsed.data.latitude===undefined||parsed.data.longitude===undefined||parsed.data.locationAccuracy===undefined)){fail(res,400,'CAMERA_METADATA_REQUIRED','Camera evidence requires a capture time, timezone, unique capture reference and device GPS with accuracy.');return}
 const project=await projectFor(req.user!,parsed.data.projectId);if(!project){fail(res,403,'FORBIDDEN','This project is not assigned to your account.');return}
  const imageHash=createHash('sha256').update(bytes).digest('hex');
  const storageKey=new Types.ObjectId().toString();
  await storeMediaObject(storageKey,bytes,file.mimetype,mediaStorageConfig);
  let doc;
  try{doc=await MediaAssetModel.create({projectId:project._id,ownerId:req.user!._id,capturingUserId:req.user!._id,storageKey,originalName:file.originalname,mimeType:file.mimetype,sizeBytes:file.size,capturedAt:parsed.data.capturedAt,captureTimeZone:parsed.data.captureTimeZone,captureReference:parsed.data.captureReference,captureMethod:parsed.data.captureMethod||'LEGACY_UPLOAD',imageHash,coordinates:parsed.data.latitude!==undefined&&parsed.data.longitude!==undefined?{latitude:parsed.data.latitude,longitude:parsed.data.longitude}:undefined,locationAccuracy:parsed.data.locationAccuracy,verificationStatus:'UNVERIFIED'})}
  catch(error){await removeMediaObject(storageKey,mediaStorageConfig).catch(cleanupError=>console.error('Could not remove an unreferenced evidence object',cleanupError));throw error}
  await recordAudit(req.user!,'MEDIA_UPLOADED','MediaAsset',doc._id,{projectId:String(project._id),sizeBytes:file.size,imageHash,captureMethod:doc.captureMethod,captureReference:doc.captureReference,capturedAt:doc.capturedAt,captureTimeZone:doc.captureTimeZone,coordinates:doc.coordinates,locationAccuracy:doc.locationAccuracy});send(res,doc,201);
}));
router.get('/public/media/:id',asyncRoute(async(req,res)=>{const media=await MediaAssetModel.findById(req.params.id);if(!media){fail(res,404,'NOT_FOUND','Publicly approved image was not found.');return}const project=await ProjectModel.findById(media.projectId);if(!canReadPublicMedia({projectIsPublic:!!project?.isPublic,mediaIsPublicApproved:media.isPublicApproved,verificationStatus:media.verificationStatus})){fail(res,404,'NOT_FOUND','Publicly approved image was not found.');return}let bytes:Buffer;try{bytes=await readMediaObject(media.storageKey,mediaStorageConfig)}catch{fail(res,404,'FILE_MISSING','Image file is unavailable.');return}res.set('Cache-Control','private, no-store').type(media.mimeType).send(bytes)}));
router.patch('/government/media/:id/review',auth,roles(...govRoles),asyncRoute(async(req,res)=>{const body=z.object({verificationStatus:z.enum(['UNVERIFIED','PENDING_REVIEW','VERIFIED']),isPublicApproved:z.boolean().default(false)}).safeParse(req.body);if(!body.success){fail(res,400,'VALIDATION_ERROR','Media review fields are invalid.');return}const media=await MediaAssetModel.findById(req.params.id);if(!media){fail(res,404,'NOT_FOUND','Image was not found.');return}const project=await ProjectModel.findById(media.projectId);if(body.data.isPublicApproved&&(!project?.isPublic||body.data.verificationStatus!=='VERIFIED')){fail(res,409,'PUBLICATION_REQUIRES_VERIFICATION','Only verified photographs on public projects can be published.');return}media.verificationStatus=body.data.verificationStatus;media.isPublicApproved=body.data.isPublicApproved;await media.save();await recordAudit(req.user!,'MEDIA_REVIEWED','MediaAsset',media._id,{verificationStatus:media.verificationStatus,isPublicApproved:media.isPublicApproved});send(res,{_id:media._id,verificationStatus:media.verificationStatus,isPublicApproved:media.isPublicApproved})}));
router.get('/media/:id/file',auth,asyncRoute(async(req,res)=>{
 const media=await MediaAssetModel.findById(req.params.id);if(!media){fail(res,404,'NOT_FOUND','Image was not found.');return}
 const project=await ProjectModel.findById(media.projectId);
 if(!project||!canReadMedia({projectIsPublic:project.isPublic,mediaIsPublicApproved:media.isPublicApproved,verificationStatus:media.verificationStatus,userCanAccessProject:canAccessProject(req.user!,project)})){fail(res,403,'FORBIDDEN','You cannot access this image.');return}
 let bytes:Buffer;try{bytes=await readMediaObject(media.storageKey,mediaStorageConfig)}catch{fail(res,404,'FILE_MISSING','The stored evidence image is unavailable.');return}
 res.set('Cache-Control','private, no-store').type(media.mimeType).send(bytes);
}));
router.get('/funds',auth,roles(...projectReadRoles),asyncRoute(async(req,res)=>{
  const pids=canViewAllGovernmentProjects(req.user!)?undefined:(await ProjectModel.find(scopedQuery(req.user!)).select('_id')).map(x=>x._id);
 const query:any=pids?{projectId:{$in:pids}}:{};const [transactions,projects]=await Promise.all([FundTransactionModel.find(query).sort({recordedAt:-1}).limit(300).populate('projectId','name projectCode').populate('milestoneId','name').populate('recordedBy','name'),ProjectModel.find(scopedQuery(req.user!)).select('budget')]);
 const sanctioned=projects.reduce((s,p)=>s+p.budget!.sanctioned,0);const disbursed=projects.reduce((s,p)=>s+p.budget!.disbursed,0);send(res,{transactions,summary:{sanctioned,disbursed,remaining:sanctioned-disbursed}});
}));
router.get('/funds/projects/:id',auth,asyncRoute(async(req,res)=>{
  const id=typeof req.params.id==='string'?req.params.id:'';const project=await projectFor(req.user!,id);if(!project){fail(res,404,'NOT_FOUND','Project was not found.');return}
 const transactions=await FundTransactionModel.find({projectId:project._id}).sort({recordedAt:-1}).populate('milestoneId','name');send(res,{project,transactions});
}));
router.post('/funds/transactions',auth,roles(...govRoles),asyncRoute(async(req,res)=>{
 const body=z.object({milestoneId:z.string(),amount:z.coerce.number().positive(),remarks:z.string().max(1000).default('')}).safeParse(req.body);
 if(!body.success){fail(res,400,'VALIDATION_ERROR','Fund transaction fields are invalid.');return}
 const milestone=await MilestoneModel.findById(body.data.milestoneId);if(!milestone){fail(res,404,'NOT_FOUND','Milestone was not found.');return}
 if(milestone.approvalStatus!=='APPROVED'){fail(res,409,'MILESTONE_NOT_APPROVED','A milestone must be approved before recording a disbursement.');return}
 const prior=await FundTransactionModel.aggregate([{$match:{milestoneId:milestone._id,transactionType:'DISBURSEMENT',status:'RECORDED'}},{$group:{_id:null,total:{$sum:'$amount'}}}]);const already=prior[0]?.total||0;
 if(already+body.data.amount>milestone.allocatedAmount){fail(res,409,'ALLOCATION_EXCEEDED','Disbursement exceeds the approved milestone allocation.');return}
 const reference='DEMO-'+Date.now()+'-'+Math.random().toString(36).slice(2,6).toUpperCase();
 const tx=await FundTransactionModel.create({projectId:milestone.projectId,milestoneId:milestone._id,amount:body.data.amount,transactionType:'DISBURSEMENT',referenceNumber:reference,status:'RECORDED',recordedBy:req.user!._id,remarks:body.data.remarks+' Prototype record only; no real transfer.'});
 const project=await ProjectModel.findById(milestone.projectId);if(project){const projectBudget=project.budget!;projectBudget.disbursed+=body.data.amount;project.financialProgress=Math.min(100,projectBudget.sanctioned?projectBudget.disbursed/projectBudget.sanctioned*100:0);await project.save()}
 await recordAudit(req.user!,'FUND_DISBURSEMENT_RECORDED','FundTransaction',tx._id,{amount:tx.amount,referenceNumber:reference});await notify(project?.contractorId?[project.contractorId]:[],'FUND_RECORDED','Prototype disbursement recorded',milestone.name+' has a tracked ledger entry.',tx._id);send(res,tx,201);
}));
router.get('/ai/insights',auth,roles(...projectReadRoles),asyncRoute(async(req,res)=>{
  const pids=canViewAllGovernmentProjects(req.user!)?undefined:(await ProjectModel.find(scopedQuery(req.user!)).select('_id')).map(x=>x._id);
 send(res,await AIInsightModel.find(pids?{projectId:{$in:pids}}:{}).sort({generatedAt:-1}).limit(100).populate('projectId','projectCode name status'));
}));
router.get('/ai/analyses',auth,roles(...govReadRoles,'FIELD_ENGINEER'),asyncRoute(async(req,res)=>{
 const pids=canViewAllGovernmentProjects(req.user!)?undefined:(await ProjectModel.find(scopedQuery(req.user!)).select('_id')).map(item=>item._id);
 send(res,await CameraAnalysisModel.find(pids?{projectId:{$in:pids}}:{}).sort({generatedAt:-1}).limit(300).populate('projectId','projectCode name status').populate('requestedBy','name role').populate('reviewerId','name role'));
}));
router.post('/ai/evidence/:id/analyze',auth,roles(...govReadRoles,'FIELD_ENGINEER'),asyncRoute(async(req,res)=>{
 const mediaId=idSchema.safeParse(req.params.id);if(!mediaId.success){fail(res,400,'INVALID_ID','Evidence ID is invalid.');return}
 const media=await MediaAssetModel.findById(mediaId.data);if(!media){fail(res,404,'NOT_FOUND','Construction evidence was not found.');return}
 const project=await projectFor(req.user!,String(media.projectId));if(!project){fail(res,404,'NOT_FOUND','Construction evidence is not available to this account.');return}
 let bytes:Buffer;try{bytes=await readMediaObject(media.storageKey,mediaStorageConfig)}catch{fail(res,404,'FILE_MISSING','The stored evidence image is unavailable.');return}
 const [milestones,latestReport]=await Promise.all([MilestoneModel.find({projectId:project._id}).select('name progressPercentage approvalStatus').lean(),ProgressReportModel.findOne({projectId:project._id}).sort({reportingDate:-1}).select('progressPercentage').lean()]);
 let result;try{result=await analyzeConstructionImage({bytes,mimeType:media.mimeType,projectCode:project.projectCode,projectName:project.name,category:project.category,milestones,reportedProgress:latestReport?.progressPercentage})}catch(error){if(error instanceof CameraAnalysisError){const status=error.code==='AI_NOT_CONFIGURED'?503:error.code==='AI_PROVIDER_ERROR'?502:502;fail(res,status,error.code,error.message);return}throw error}
 const analysis=await CameraAnalysisModel.create({projectId:project._id,evidenceId:media._id,requestedBy:req.user!._id,provider:result.provider,modelVersion:result.modelVersion,workStageSummary:result.workStageSummary,observations:result.observations,warnings:result.warnings,cannotDetermine:result.cannotDetermine,reviewStatus:'PENDING_REVIEW',generatedAt:new Date()});
 await recordAudit(req.user!,'CAMERA_EVIDENCE_ANALYZED','CameraAnalysis',analysis._id,{projectId:String(project._id),evidenceId:String(media._id),modelVersion:result.modelVersion});await notify(await governmentIds(),'CAMERA_ANALYSIS_READY','AI evidence analysis ready',project.name+' has an AI observation awaiting human review.',analysis._id);send(res,analysis,201);
}));
router.patch('/ai/analyses/:id/review',auth,roles(...govReadRoles,'FIELD_ENGINEER'),asyncRoute(async(req,res)=>{
 const parsedId=idSchema.safeParse(req.params.id);if(!parsedId.success){fail(res,400,'INVALID_ID','Analysis ID is invalid.');return}
 const body=z.object({reviewStatus:z.enum(['ACCEPTED','REJECTED']),reviewNotes:z.string().trim().max(1000).default('')}).safeParse(req.body);if(!body.success){fail(res,400,'VALIDATION_ERROR','Analysis review fields are invalid.');return}
 const analysis=await CameraAnalysisModel.findById(parsedId.data);if(!analysis){fail(res,404,'NOT_FOUND','Camera analysis was not found.');return}
 const project=await projectFor(req.user!,String(analysis.projectId));if(!project){fail(res,404,'NOT_FOUND','Camera analysis is not available to this account.');return}
 const previousStatus=analysis.reviewStatus;analysis.reviewStatus=body.data.reviewStatus;analysis.reviewNotes=body.data.reviewNotes;analysis.reviewerId=req.user!._id;analysis.reviewedAt=new Date();await analysis.save();
 await recordAudit(req.user!,'CAMERA_ANALYSIS_REVIEWED','CameraAnalysis',analysis._id,{projectId:String(project._id),evidenceId:String(analysis.evidenceId),previousStatus,nextStatus:analysis.reviewStatus,reviewNotes:analysis.reviewNotes});send(res,analysis);
}));
router.post('/ai/projects/:id/predict',auth,roles(...govRoles),asyncRoute(async(req,res)=>{
 const project=await ProjectModel.findById(req.params.id);if(!project){fail(res,404,'NOT_FOUND','Project was not found.');return}
 const [reports,milestones]=await Promise.all([ProgressReportModel.find({projectId:project._id}).sort({reportingDate:1}).lean(),MilestoneModel.find({projectId:project._id}).lean()]);
 const result=await assess(project.toObject(),reports,milestones);
 const insight=await AIInsightModel.create({projectId:project._id,insightType:'DELAY_PREDICTION',riskCategory:result.riskCategory as 'LOW'|'MODERATE'|'HIGH'|'CRITICAL'|'INSUFFICIENT_DATA',delayProbability:result.delayProbability,predictedCompletionDate:result.predictedCompletionDate,explanation:result.explanation,supportingEvidence:result.supportingEvidence,recommendation:result.recommendation,generatedAt:new Date(),modelVersion:result.modelVersion,insufficientData:result.insufficientData});
 await recordAudit(req.user!,'AI_ASSESSMENT_GENERATED','AIInsight',insight._id,{riskCategory:insight.riskCategory,modelVersion:insight.modelVersion});send(res,insight,201);
}));
router.get('/notifications',auth,asyncRoute(async(req,res)=>send(res,await NotificationModel.find({recipientId:req.user!._id}).sort({createdAt:-1}).limit(100))));
router.patch('/notifications/:id/read',auth,asyncRoute(async(req,res)=>{
 const n=await NotificationModel.findOneAndUpdate({_id:req.params.id,recipientId:req.user!._id},{isRead:true},{new:true});if(!n){fail(res,404,'NOT_FOUND','Notification was not found.');return}send(res,n);
}));
router.patch('/notifications/read-all',auth,asyncRoute(async(req,res)=>{const out=await NotificationModel.updateMany({recipientId:req.user!._id,isRead:false},{isRead:true});send(res,{updated:out.modifiedCount})}));
router.get('/government/audit-logs',auth,roles(...govRoles),asyncRoute(async(req,res)=>{
 const page=Math.max(1,Number(req.query.page)||1);const limit=Math.min(200,Math.max(1,Number(req.query.limit)||100));
 let query:any={};if(req.user!.demonstration){const projectIds=await ProjectModel.find({demonstration:true}).distinct('_id');const projectIdStrings=projectIds.map(id=>String(id));query={$or:[{resourceType:'Project',resourceId:{$in:projectIds}},{'metadata.projectId':{$in:projectIdStrings}}]}}
 const [items,total]=await Promise.all([AuditLogModel.find(query).sort({timestamp:-1}).skip((page-1)*limit).limit(limit).populate('actorId','name email'),AuditLogModel.countDocuments(query)]);send(res,{items,total,page,limit});
}));
router.get('/government/reports',auth,roles(...govReadRoles),asyncRoute(async(req,res)=>{
 const projectIds=canViewAllGovernmentProjects(req.user!)?undefined:(await ProjectModel.find(scopedQuery(req.user!)).select('_id')).map(item=>item._id);
 const query=projectIds?{projectId:{$in:projectIds}}:{};
 send(res,await GovernmentReportModel.find(query).sort({createdAt:-1}).limit(200).populate('projectId','projectCode name category location status demonstration').populate('createdBy','name role').populate('reviewerId','name role'));
}));
router.post('/government/reports/generate',auth,roles(...govReadRoles),asyncRoute(async(req,res)=>{
 const body=z.object({projectId:idSchema,reportingPeriodStart:z.coerce.date(),reportingPeriodEnd:z.coerce.date()}).strict().safeParse(req.body);
 if(!body.success){fail(res,400,'VALIDATION_ERROR','Choose a valid project and reporting period.');return}
 if(body.data.reportingPeriodEnd<body.data.reportingPeriodStart){fail(res,400,'INVALID_PERIOD','The reporting period end must follow its start.');return}
 const project=await projectFor(req.user!,body.data.projectId);if(!project){fail(res,404,'NOT_FOUND','Project was not found or is not assigned to your account.');return}
 const period={reportingDate:{$gte:body.data.reportingPeriodStart,$lte:body.data.reportingPeriodEnd}};
 const [progressReports,milestones,inspections,evidence,cameraAnalyses]=await Promise.all([
  ProgressReportModel.find({projectId:project._id,...period}).sort({reportingDate:1}).limit(200).lean(),
  MilestoneModel.find({projectId:project._id}).sort({plannedEndDate:1}).limit(200).lean(),
  InspectionModel.find({projectId:project._id,inspectionDate:period.reportingDate}).sort({inspectionDate:1}).limit(200).lean(),
  MediaAssetModel.find({projectId:project._id,$or:[{capturedAt:{$gte:body.data.reportingPeriodStart,$lte:body.data.reportingPeriodEnd}},{createdAt:{$gte:body.data.reportingPeriodStart,$lte:body.data.reportingPeriodEnd}}]}).sort({capturedAt:1}).limit(200).lean(),
  CameraAnalysisModel.find({projectId:project._id,generatedAt:period.reportingDate}).sort({generatedAt:1}).limit(200).lean()
 ]);
 const evidenceInputs=evidence.map(item=>({id:String(item._id),capturedAt:item.capturedAt?.toISOString()||null,captureMethod:item.captureMethod,verificationStatus:item.verificationStatus,originalName:item.originalName,coordinates:item.coordinates||null,locationAccuracy:item.locationAccuracy??null}));
 const aiInputs=cameraAnalyses.map(item=>({evidenceId:String(item.evidenceId),generatedAt:item.generatedAt.toISOString(),reviewStatus:item.reviewStatus,workStageSummary:item.workStageSummary,observations:item.observations,warnings:item.warnings,cannotDetermine:item.cannotDetermine,modelVersion:item.modelVersion}));
 let generated;try{generated=await generateMonitoringReport({project:{projectCode:project.projectCode,name:project.name,description:project.description,category:project.category,constructionType:project.constructionType,department:project.department,location:project.location,budget:project.budget,physicalProgress:project.physicalProgress,financialProgress:project.financialProgress,startDate:project.startDate.toISOString(),expectedCompletionDate:project.expectedCompletionDate.toISOString(),status:project.status,demonstration:project.demonstration},period:{start:body.data.reportingPeriodStart.toISOString(),end:body.data.reportingPeriodEnd.toISOString()},progressReports:progressReports.map(item=>({id:String(item._id),reportingDate:item.reportingDate.toISOString(),progressPercentage:item.progressPercentage,description:item.description,completedWork:item.completedWork,pendingWork:item.pendingWork,locationVerificationStatus:item.locationVerificationStatus})),milestones:milestones.map(item=>({id:String(item._id),name:item.name,plannedStartDate:item.plannedStartDate?.toISOString()||null,plannedEndDate:item.plannedEndDate.toISOString(),actualCompletionDate:item.actualCompletionDate?.toISOString()||null,progressPercentage:item.progressPercentage,approvalStatus:item.approvalStatus,verificationStatus:item.verificationStatus})),inspections:inspections.map(item=>({id:String(item._id),inspectionDate:item.inspectionDate.toISOString(),observations:item.observations,verifiedProgress:item.verifiedProgress??null,inspectionStatus:item.inspectionStatus})),evidence:evidenceInputs,cameraAnalyses:aiInputs})}catch(error){if(error instanceof ReportGenerationError){const status=error.code==='AI_NOT_CONFIGURED'?503:502;fail(res,status,error.code,error.message);return}throw error}
 const report=await GovernmentReportModel.create({projectId:project._id,createdBy:req.user!._id,reportingPeriodStart:body.data.reportingPeriodStart,reportingPeriodEnd:body.data.reportingPeriodEnd,status:'AI_GENERATED',provider:generated.provider,modelVersion:generated.modelVersion,sections:generated.sections,factsSnapshot:{projectCode:project.projectCode,projectName:project.name,category:project.category,location:project.location,projectStatus:project.status,physicalProgress:project.physicalProgress,financialProgress:project.financialProgress,sanctionedBudget:project.budget?.sanctioned??null,recordedDisbursed:project.budget?.disbursed??null,progressReportCount:progressReports.length,milestoneCount:milestones.length,inspectionCount:inspections.length,cameraAnalysisCount:cameraAnalyses.length,demonstration:project.demonstration},evidenceReferences:generated.sections.evidenceReferences.map(id=>new Types.ObjectId(id)),history:[{status:'AI_GENERATED',actorId:req.user!._id,at:new Date(),note:'AI report generated from stored project records; awaiting human review.'}]});
 await recordAudit(req.user!,'GOVERNMENT_REPORT_GENERATED','GovernmentReport',report._id,{projectId:String(project._id),periodStart:body.data.reportingPeriodStart,periodEnd:body.data.reportingPeriodEnd,provider:generated.provider,modelVersion:generated.modelVersion});
 await notify(await governmentIds(),'GOVERNMENT_REPORT_READY','Monitoring report ready for review',project.name+' has an AI-generated report awaiting review.',report._id);
 send(res,report,201);
}));
router.post('/government/reports/:id/request-review',auth,roles(...govReadRoles),asyncRoute(async(req,res)=>{
 const parsedId=idSchema.safeParse(req.params.id);if(!parsedId.success){fail(res,400,'INVALID_ID','Report ID is invalid.');return}
 const report=await GovernmentReportModel.findById(parsedId.data);if(!report){fail(res,404,'NOT_FOUND','Monitoring report was not found.');return}
 const project=await projectFor(req.user!,String(report.projectId));if(!project){fail(res,404,'NOT_FOUND','Monitoring report is not available to this account.');return}
 if(report.status!=='AI_GENERATED'&&report.status!=='REJECTED'){fail(res,409,'INVALID_REPORT_STATE','Only a new or rejected report can be submitted for review.');return}
 report.status='PENDING_REVIEW';report.history.push({status:'PENDING_REVIEW',actorId:req.user!._id,at:new Date(),note:'Submitted for government authority review.'});await report.save();await recordAudit(req.user!,'GOVERNMENT_REPORT_REVIEW_REQUESTED','GovernmentReport',report._id,{projectId:String(project._id)});await notify(await governmentIds(),'GOVERNMENT_REPORT_REVIEW_REQUESTED','Monitoring report needs review',project.name+' has a report awaiting an authorized review.',report._id);send(res,report);
}));
router.patch('/government/reports/:id/review',auth,roles(...govRoles),asyncRoute(async(req,res)=>{
 const parsedId=idSchema.safeParse(req.params.id);if(!parsedId.success){fail(res,400,'INVALID_ID','Report ID is invalid.');return}
 const body=z.object({decision:z.enum(['APPROVE','REJECT']),notes:z.string().trim().max(2000).default('')}).strict().safeParse(req.body);if(!body.success){fail(res,400,'VALIDATION_ERROR','Review decision is invalid.');return}
 if(body.data.decision==='REJECT'&&body.data.notes.length<3){fail(res,400,'REJECTION_REASON_REQUIRED','Add a rejection reason of at least 3 characters.');return}
 const report=await GovernmentReportModel.findById(parsedId.data);if(!report){fail(res,404,'NOT_FOUND','Monitoring report was not found.');return}
 if(report.status!=='PENDING_REVIEW'){fail(res,409,'INVALID_REPORT_STATE','Only a report pending review can be approved or rejected.');return}
 const nextStatus=body.data.decision==='APPROVE'?'APPROVED':'REJECTED';report.status=nextStatus;report.reviewerId=req.user!._id;report.reviewedAt=new Date();report.reviewNotes=body.data.notes;report.history.push({status:nextStatus,actorId:req.user!._id,at:report.reviewedAt,note:body.data.notes});await report.save();await recordAudit(req.user!,`GOVERNMENT_REPORT_${nextStatus}`,'GovernmentReport',report._id,{projectId:String(report.projectId),notes:body.data.notes});send(res,report);
}));
router.post('/government/reports/:id/manual-submission',auth,roles(...govRoles),asyncRoute(async(req,res)=>{
 const parsedId=idSchema.safeParse(req.params.id);if(!parsedId.success){fail(res,400,'INVALID_ID','Report ID is invalid.');return}
 const body=z.object({externalReference:z.string().trim().min(3).max(240)}).strict().safeParse(req.body);if(!body.success){fail(res,400,'VALIDATION_ERROR','Enter the reference issued by the external submission channel.');return}
 const report=await GovernmentReportModel.findById(parsedId.data);if(!report){fail(res,404,'NOT_FOUND','Monitoring report was not found.');return}
 if(report.status!=='APPROVED'){fail(res,409,'INVALID_REPORT_STATE','Only an approved report can be recorded as manually submitted.');return}
 report.status='SUBMITTED';report.submissionMode='MANUAL_RECORDED';report.externalReference=body.data.externalReference;report.history.push({status:'SUBMITTED',actorId:req.user!._id,at:new Date(),note:'Manual external submission recorded by an authorized user; ProjectMitra did not transmit this report.',externalReference:body.data.externalReference});await report.save();await recordAudit(req.user!,'GOVERNMENT_REPORT_MANUAL_SUBMISSION_RECORDED','GovernmentReport',report._id,{externalReference:body.data.externalReference,transmittedByProjectMitra:false});send(res,report);
}));
router.post('/government/reports/:id/manual-acknowledgement',auth,roles(...govRoles),asyncRoute(async(req,res)=>{
 const parsedId=idSchema.safeParse(req.params.id);if(!parsedId.success){fail(res,400,'INVALID_ID','Report ID is invalid.');return}
 const body=z.object({acknowledgementReference:z.string().trim().min(3).max(240)}).strict().safeParse(req.body);if(!body.success){fail(res,400,'VALIDATION_ERROR','Enter the acknowledgement reference received externally.');return}
 const report=await GovernmentReportModel.findById(parsedId.data);if(!report){fail(res,404,'NOT_FOUND','Monitoring report was not found.');return}
 if(report.status!=='SUBMITTED'||report.submissionMode!=='MANUAL_RECORDED'){fail(res,409,'INVALID_REPORT_STATE','A manually recorded submission is required before acknowledgement.');return}
 report.status='ACKNOWLEDGED';report.acknowledgedAt=new Date();report.acknowledgementReference=body.data.acknowledgementReference;report.history.push({status:'ACKNOWLEDGED',actorId:req.user!._id,at:report.acknowledgedAt,note:'External acknowledgement recorded manually by an authorized user.',externalReference:body.data.acknowledgementReference});await report.save();await recordAudit(req.user!,'GOVERNMENT_REPORT_ACKNOWLEDGEMENT_RECORDED','GovernmentReport',report._id,{acknowledgementReference:body.data.acknowledgementReference});send(res,report);
}));
router.get('/reports/projects.csv',auth,roles(...govRoles),asyncRoute(async(req,res)=>{
 const projects=await ProjectModel.find(scopedQuery(req.user!)).populate('contractorId','name').lean();const rows=[['Project ID','Name','District','Status','Sanctioned budget','Disbursed','Physical progress','Financial progress','Expected completion'],...projects.map(p=>[p.projectCode,p.name,p.location!.district,p.status,p.budget!.sanctioned,p.budget!.disbursed,p.physicalProgress,p.financialProgress,p.expectedCompletionDate.toISOString()])];
 const csv=rows.map(csvRow).join('\n');res.type('text/csv').attachment('projectmitra-projects.csv').send(csv);
}));
router.use((_req,res)=>fail(res,404,'ROUTE_NOT_FOUND','The requested API route was not found.'));
app.use('/api/v1',router);
app.use((err:unknown,_req:Request,res:Response,_next:NextFunction)=>{
 if(err instanceof multer.MulterError){fail(res,400,'UPLOAD_ERROR',err.code==='LIMIT_FILE_SIZE'?'Image exceeds the 10 MB limit.':'Image upload is invalid.');return}
 if(err instanceof z.ZodError){fail(res,400,'VALIDATION_ERROR','Request fields are invalid.');return}
 if(typeof err==='object'&&err&&'code'in err&&(err as {code?:number}).code===11000){fail(res,409,'DUPLICATE','This record already exists.');return}
 console.error(err);fail(res,500,'INTERNAL_ERROR','The server could not complete the request.');
});
export {app};
export const httpServer=createServer(app);
export function attachSocket(server=httpServer){socket=new SocketServer(server,{cors:{origin:webOrigin,credentials:true}});socket.use(async(client,next)=>{
 const raw=client.handshake.headers.cookie||'';const match=raw.split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='));
 if(!match){next(new Error('Authentication required'));return}
 try{
  const decoded=jwt.verify(decodeURIComponent(match.slice(cookieName.length+1)),secret) as jwt.JwtPayload;
  const user=await UserModel.findById(decoded.sub).select('_id isActive demonstration');
  if(!user||!canLoginAccount(user,process.env.NODE_ENV,developmentAuth.productionReadOnlyDemo)){next(new Error('Account is unavailable'));return}
  client.data.userId=String(user._id);next();
 }catch{next(new Error('Invalid session'))}
});socket.on('connection',client=>{client.join('user:'+client.data.userId)});return socket}
export async function start(){
 if(process.env.NODE_ENV==='production'){
  if(process.env.DEV_AUTO_LOGIN==='true')throw new Error('DEV_AUTO_LOGIN must be false in production.');
  if(!process.env.JWT_SECRET||process.env.JWT_SECRET.length<32||process.env.JWT_SECRET==='local-development-secret-change-this-before-deploying-12345')throw new Error('JWT_SECRET must be a non-default secret of at least 32 characters in production.');
  if(!process.env.MONGODB_URI)throw new Error('MONGODB_URI is required in production.');
  if(!process.env.WEB_ORIGIN)throw new Error('WEB_ORIGIN is required in production.');
  if(!process.env.API_ORIGIN)throw new Error('API_ORIGIN is required in production for Socket.IO.');
  const origin=new URL(webOrigin);if(origin.protocol!=='https:'||['localhost','127.0.0.1'].includes(origin.hostname))throw new Error('WEB_ORIGIN must be the HTTPS production frontend origin without a path.');
  const apiOrigin=new URL(normalizeOrigin(process.env.API_ORIGIN));if(apiOrigin.protocol!=='https:'||['localhost','127.0.0.1'].includes(apiOrigin.hostname))throw new Error('API_ORIGIN must be the HTTPS production API origin without a path.');
  // Vercel proxies API and Socket.IO requests on the frontend origin. In that
  // setup a host-only cookie belongs to the Vercel host and needs no shared
  // cookie domain across Vercel and Hugging Face.
  if(!cookieDomainCoversOrigin(process.env.COOKIE_DOMAIN,webOrigin)||!cookieDomainCoversOrigin(process.env.COOKIE_DOMAIN,apiOrigin.origin))throw new Error('COOKIE_DOMAIN, when set, must cover WEB_ORIGIN and API_ORIGIN.');
  validateProductionMediaStorage(mediaStorageConfig);
 }
 await assertMediaStorageReady(mediaStorageConfig);
 await mongoose.connect(process.env.MONGODB_URI||'mongodb://127.0.0.1:27017/projectmitra');
 const db=mongoose.connection.db;if(!db)throw new Error('MongoDB connection is unavailable.');const applied=await applyMigrations(db);if(applied.length)console.log('Applied database migrations: '+applied.join(', '));
 attachSocket();startDelayReasonEscalationScheduler();const port=Number(process.env.PORT)||4000;httpServer.listen(port,()=>console.log('ProjectMitra API listening on '+port))
}
if(process.env.NODE_ENV!=='test')void start().catch(err=>{console.error('ProjectMitra API failed to start',err);process.exitCode=1});
