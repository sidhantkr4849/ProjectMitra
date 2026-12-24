import { z } from 'zod';
import { calculateBudgetProgressMismatch, getBudgetMismatchThreshold } from './budgetProgress.ts';

type Report={reportingDate:Date;progressPercentage:number;pendingWork?:string;description?:string};
type Milestone={name:string;plannedEndDate:Date;approvalStatus:string};
type Project={projectCode:string;name:string;physicalProgress:number;expectedCompletionDate:Date;status:string;budget?:{sanctioned:number;disbursed:number}|null};
const responseSchema=z.object({
  riskCategory:z.enum(['LOW','MODERATE','HIGH','CRITICAL']),
  delayProbability:z.number().min(0).max(1),
  predictedCompletionDate:z.string().datetime().optional(),
  explanation:z.string().min(20),
  supportingEvidence:z.array(z.string().min(5)).min(1).max(8),
  recommendation:z.string().min(10)
});
export interface Assessment {
  riskCategory:string;delayProbability?:number;predictedCompletionDate?:Date;explanation:string;
  supportingEvidence:string[];riskReasons:string[];recommendation:string;insufficientData:boolean;modelVersion:string;
}
export function deterministicAssessment(project:Project,reports:Report[],milestones:Milestone[],now=new Date(),mismatchThreshold=getBudgetMismatchThreshold()):Assessment {
 const ordered=[...reports].sort((a,b)=>new Date(a.reportingDate).getTime()-new Date(b.reportingDate).getTime());
 const distinct=ordered.filter((r,i)=>i===0||new Date(r.reportingDate).getTime()!==new Date(ordered[i-1]!.reportingDate).getTime());
 if(distinct.length<3){const riskReasons=[distinct.length?`Only ${distinct.length} dated progress update(s) are available; 3 are needed to estimate schedule risk.`:'No progress updates are recorded to estimate schedule risk.'];return {riskCategory:'INSUFFICIENT_DATA',explanation:'There are not enough distinct stored progress reports to estimate schedule risk.',supportingEvidence:[...riskReasons,'Available progress reports: '+distinct.length,'At least 3 reports on distinct dates are required for a trend estimate.'],riskReasons,recommendation:'Continue dated reporting and request an engineering inspection if project conditions require it.',insufficientData:true,modelVersion:'deterministic-v1'}}
 const first=distinct[0]!;const last=distinct[distinct.length-1]!;
 const days=(new Date(last.reportingDate).getTime()-new Date(first.reportingDate).getTime())/86400000;
 const progressGain=last.progressPercentage-first.progressPercentage;
 if(days<=0||progressGain<=0){const riskReasons=['Progress has not advanced across the stored reporting period.','Latest recorded progress is '+last.progressPercentage.toFixed(1)+'%.'];return {riskCategory:'INSUFFICIENT_DATA',explanation:'Stored project reports do not show a usable positive progress trend.',supportingEvidence:[...riskReasons,'Progress change over '+Math.max(0,days).toFixed(1)+' days: '+progressGain.toFixed(1)+' percentage points'],riskReasons,recommendation:'Verify the latest field state and maintain consistent progress reporting before forecasting.',insufficientData:true,modelVersion:'deterministic-v1'}}
 const rate=progressGain/days;const remaining=Math.max(0,100-last.progressPercentage);const estimatedDays=remaining/rate;
 const estimate=new Date(new Date(last.reportingDate).getTime()+estimatedDays*86400000);
 const deadline=new Date(project.expectedCompletionDate);const overrunDays=Math.max(0,(estimate.getTime()-deadline.getTime())/86400000);
 const budgetMismatch=project.budget?calculateBudgetProgressMismatch(project.budget.sanctioned,project.budget.disbursed,project.physicalProgress,mismatchThreshold):undefined;
 const mismatchRiskAdjustment=budgetMismatch?.isMismatch?Math.min(0.2,0.05+Math.max(0,budgetMismatch.gapPercentagePoints-budgetMismatch.thresholdPercentagePoints)*0.005):0;
 const delayProbability=Math.max(0,Math.min(0.98,0.15+overrunDays/Math.max(30,estimatedDays)*0.7+mismatchRiskAdjustment));
 const overdueMilestones=milestones.filter(m=>m.approvalStatus!=='APPROVED'&&new Date(m.plannedEndDate)<now);
 const riskCategory=delayProbability>=0.8?'CRITICAL':delayProbability>=0.55?'HIGH':delayProbability>=0.3?'MODERATE':'LOW';
 const daysSinceUpdate=Math.max(0,Math.floor((now.getTime()-new Date(last.reportingDate).getTime())/86400000));
 const riskReasons:string[]=[];
 if(overrunDays>0)riskReasons.push('Current progress pace forecasts completion '+Math.ceil(overrunDays)+' days after the deadline.');
 riskReasons.push(daysSinceUpdate===0?'A progress update was recorded today.':daysSinceUpdate===1?'No progress update for 1 day.':'No progress update for '+daysSinceUpdate+' days.');
 if(overdueMilestones.length)riskReasons.push(overdueMilestones.length+' milestone'+(overdueMilestones.length===1?' is':'s are')+' overdue.');
 if(budgetMismatch?.isMismatch)riskReasons.push('Spending is '+budgetMismatch.gapPercentagePoints.toFixed(1)+' percentage points ahead of physical progress.');
 if(!riskReasons.some(reason=>reason.includes('forecasts completion')))riskReasons.push('Current progress pace forecasts completion on or before the deadline.');
 if(!overdueMilestones.length)riskReasons.push('No unapproved milestones are past their planned completion date.');
 if(!budgetMismatch?.isMismatch)riskReasons.push('Spend and physical progress are within the configured mismatch threshold.');
 const evidence=[
  'Progress increased from '+first.progressPercentage.toFixed(1)+'% to '+last.progressPercentage.toFixed(1)+'% over '+days.toFixed(1)+' days.',
  'Observed progress rate: '+rate.toFixed(2)+' percentage points per day.',
  'Estimated completion from the latest reporting trend: '+estimate.toISOString().slice(0,10)+'.',
  'Registered expected completion date: '+deadline.toISOString().slice(0,10)+'.'
 ];
 if(budgetMismatch)evidence.push('Budget spend: '+budgetMismatch.spendPercentage.toFixed(1)+'% versus physical progress: '+budgetMismatch.physicalProgress.toFixed(1)+'% (gap '+budgetMismatch.gapPercentagePoints.toFixed(1)+' percentage points; threshold '+budgetMismatch.thresholdPercentagePoints+' points).');
 if(budgetMismatch?.isMismatch)evidence.push('The spend-progress mismatch increased advisory delay probability by '+(mismatchRiskAdjustment*100).toFixed(1)+' percentage points.');
 if(overdueMilestones.length)evidence.push('Unapproved milestones past their planned completion date: '+overdueMilestones.length+'.');
 return {riskCategory,delayProbability,predictedCompletionDate:estimate,explanation:'A deterministic schedule estimate was calculated from stored progress history. It is an advisory signal and assumes the recent reporting rate continues.',supportingEvidence:[...riskReasons,...evidence],riskReasons,recommendation:overdueMilestones.length?'Review overdue milestone evidence and arrange a site inspection before changing financial plans.':budgetMismatch?.isMismatch?'Reconcile budget disbursements with verified physical progress before approving further spending.':overrunDays>0?'Review the critical path and contractor resource plan with the assigned field engineer.':'Continue scheduled inspections and compare subsequent reports with this baseline.',insufficientData:false,modelVersion:'deterministic-v1'};
}
export async function assess(project:Project,reports:Report[],milestones:Milestone[]):Promise<Assessment>{
 const mismatchThreshold=getBudgetMismatchThreshold();const fallback=deterministicAssessment(project,reports,milestones,new Date(),mismatchThreshold);
 const key=process.env.GEMINI_API_KEY;const model=process.env.GEMINI_MODEL||'gemini-2.5-flash';
 if(!key||fallback.insufficientData)return fallback;
 const summary={projectCode:project.projectCode,name:project.name,physicalProgress:project.physicalProgress,expectedCompletionDate:project.expectedCompletionDate,budgetProgressMismatch:project.budget?calculateBudgetProgressMismatch(project.budget.sanctioned,project.budget.disbursed,project.physicalProgress,mismatchThreshold):undefined,progressReports:reports.map(r=>({reportingDate:r.reportingDate,progressPercentage:r.progressPercentage,pendingWork:r.pendingWork,description:r.description})),milestones:milestones.map(m=>({name:m.name,plannedEndDate:m.plannedEndDate,approvalStatus:m.approvalStatus}))};
 try{
  const response=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent?key='+encodeURIComponent(key),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({contents:[{parts:[{text:'Analyze this stored infrastructure project record. Do not infer facts absent from the input. Return JSON only with keys riskCategory, delayProbability from 0 to 1, predictedCompletionDate as ISO datetime if supported, explanation, supportingEvidence array quoting the available measurements, recommendation. Advisory only. Data: '+JSON.stringify(summary)}]}],generationConfig:{responseMimeType:'application/json',temperature:0.1}})});
  if(!response.ok)return fallback;
  const payload=await response.json() as {candidates?:{content?:{parts?:{text?:string}[]}}[]};
  const text=payload.candidates?.[0]?.content?.parts?.[0]?.text;if(!text)return fallback;
  const parsed=responseSchema.safeParse(JSON.parse(text));if(!parsed.success)return fallback;
  return {...parsed.data,supportingEvidence:[...fallback.riskReasons,...parsed.data.supportingEvidence],riskReasons:fallback.riskReasons,predictedCompletionDate:parsed.data.predictedCompletionDate?new Date(parsed.data.predictedCompletionDate):fallback.predictedCompletionDate,insufficientData:false,modelVersion:model};
 }catch{return fallback}
}
