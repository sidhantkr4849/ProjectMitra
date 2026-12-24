import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Activity, ArrowRight, CircleHelp, FileText, Image, MapPin, MessageCircle, RefreshCw, Search, ShieldCheck, Sparkles } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { useAuth } from '../auth';
import type { CameraAnalysis, Dashboard, EvidenceMedia, GovernmentReport, Insight, Project, ProgressReport, PublicEvidenceItem } from '../types';
import { dateFmt, shortMoney } from '../utils/format';
import './FeaturePages.css';
import { LiveEvidenceCapture } from './LiveEvidenceCapture';

function Heading({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: React.ReactNode }) {
  return <div className="feature-page-heading"><div><span className="kpi-label">{eyebrow}</span><h1>{title}</h1><p className="muted">{description}</p></div>{action}</div>;
}

function LoadingState({ label }: { label: string }) {
  return <div className="feature-state" role="status"><span className="loading-indicator" />{label}</div>;
}

function ErrorState({ message, retry }: { message: string; retry: () => void }) {
  return <div className="notice error feature-error" role="alert"><span>{message}</span><button className="btn" type="button" onClick={retry}><RefreshCw size={15} /> Retry</button></div>;
}

function Metric({ label, value, note }: { label: string; value: string | number; note: string }) {
  return <article className="card feature-metric"><span className="kpi-label">{label}</span><strong>{value}</strong><small>{note}</small></article>;
}

function projectName(value: string | Project) {
  return typeof value === 'object' ? value.name : 'Project record';
}

function projectCode(value: string | Project) {
  return typeof value === 'object' ? value.projectCode : value;
}

export function DashboardOverviewPage() {
  const query = useQuery<Dashboard>({ queryKey: ['dashboard-overview'], queryFn: api.dashboard });
  const dashboard = query.data;
  return <div className="feature-page">
    <Heading eyebrow="HOME · PORTFOLIO SNAPSHOT" title="Dashboard overview" description="A current summary from the project records available to your government account." action={<Link className="btn btn-primary" to="/government/dashboard">Open command center <ArrowRight size={15} /></Link>} />
    {query.isLoading && <LoadingState label="Loading portfolio data…" />}
    {query.isError && <ErrorState message="Portfolio overview could not be loaded." retry={() => void query.refetch()} />}
    {dashboard && <>
      <div className="feature-metric-grid">
        <Metric label="Projects" value={dashboard.totalProjects} note="Current portfolio records" />
        <Metric label="Active" value={dashboard.activeProjects} note="Marked active in the database" />
        <Metric label="At risk or delayed" value={dashboard.atRiskProjects + dashboard.delayedProjects} note={`${dashboard.atRiskProjects} at risk · ${dashboard.delayedProjects} delayed`} />
        <Metric label="Average progress" value={`${dashboard.averageProgress.toFixed(1)}%`} note="Mean physical completion" />
      </div>
      <section className="card feature-section"><div className="card-header"><h2>Latest project records</h2><Link className="text-action" to="/government/projects">All projects <ArrowRight size={14} /></Link></div>
        {dashboard.projects.length ? <div className="table-wrap"><table><thead><tr><th>Project</th><th>Location</th><th>Status</th><th>Progress</th><th>Expected completion</th></tr></thead><tbody>{dashboard.projects.slice(0, 8).map((project) => <tr key={project._id}><td><span className="project-id">{project.projectCode}</span><br /><Link className="table-link" to={`/government/project-details?project=${project._id}`}>{project.name}</Link></td><td>{project.location.district}, {project.location.state}</td><td>{project.status.replaceAll('_', ' ')}</td><td>{project.physicalProgress.toFixed(1)}%</td><td>{dateFmt(project.expectedCompletionDate)}</td></tr>)}</tbody></table></div> : <div className="feature-empty"><FolderOpenIcon />No projects are available to this account.</div>}
      </section>
    </>}
  </div>;
}

function FolderOpenIcon() { return <FileText size={20} aria-hidden="true" />; }

export function ProjectAnalyticsPage() {
  const query = useQuery<Dashboard>({ queryKey: ['project-analytics'], queryFn: api.dashboard });
  const data = query.data;
  const statusRows = data ? [
    { label: 'Active', count: data.activeProjects, color: '#2b7555' },
    { label: 'At risk', count: data.atRiskProjects, color: '#b78231' },
    { label: 'Delayed', count: data.delayedProjects, color: '#b64b4b' },
    { label: 'Completed', count: data.completedProjects, color: '#55766b' }
  ] : [];
  const maxCount = Math.max(1, ...statusRows.map((row) => row.count));
  const projects = data?.projects || [];
  const categoryCounts = projects.reduce<Record<string, number>>((counts, project) => {
    counts[project.category] = (counts[project.category] || 0) + 1;
    return counts;
  }, {});
  return <div className="feature-page">
    <Heading eyebrow="REPORTS & ANALYTICS" title="Project analytics" description="Portfolio comparisons calculated from saved project status, budget and progress fields." action={<Link className="btn" to="/government/reports">Construction report <ArrowRight size={15} /></Link>} />
    {query.isLoading && <LoadingState label="Loading project analytics…" />}
    {query.isError && <ErrorState message="Project analytics could not be loaded." retry={() => void query.refetch()} />}
    {data && <>
      <div className="feature-metric-grid"><Metric label="Projects analysed" value={data.totalProjects} note="Records returned by the dashboard API" /><Metric label="Sanctioned" value={shortMoney(data.sanctionedBudget)} note="Total sanctioned portfolio amount" /><Metric label="Recorded disbursed" value={shortMoney(data.disbursedFunds)} note="Ledgered amount, not a real transfer" /><Metric label="Pending milestone reviews" value={data.pendingMilestones} note="Submitted milestones awaiting review" /></div>
      <div className="feature-analysis-grid">
        <section className="card feature-section"><div className="card-header"><h2>Project status</h2><span className="small muted">Current records</span></div><div className="analytics-bars">{statusRows.map((row) => <div className="analytics-bar-row" key={row.label}><span>{row.label}</span><div className="analytics-track"><span style={{ width: `${(row.count / maxCount) * 100}%`, background: row.color }} /></div><strong>{row.count}</strong></div>)}</div></section>
        <section className="card feature-section"><div className="card-header"><h2>Categories</h2><span className="small muted">Returned project mix</span></div>{Object.keys(categoryCounts).length ? <div className="category-summary">{Object.entries(categoryCounts).sort((a, b) => b[1] - a[1]).map(([category, count]) => <div className="category-summary-row" key={category}><span>{category}</span><strong>{count}</strong></div>)}</div> : <div className="feature-empty">No category data is available.</div>}</section>
      </div>
    </>}
  </div>;
}

export function ProgressReportsPage() {
  const query = useQuery<ProgressReport[]>({ queryKey: ['progress-reports'], queryFn: api.progress });
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('ALL');
  const reports = query.data || [];
  const rows = useMemo(() => reports.filter((report) => {
    const needle = search.trim().toLowerCase();
    const matchesSearch = !needle || `${report.description} ${report.completedWork} ${report.pendingWork} ${projectName(report.projectId)} ${projectCode(report.projectId)}`.toLowerCase().includes(needle);
    return matchesSearch && (status === 'ALL' || report.locationVerificationStatus === status);
  }), [reports, search, status]);
  return <div className="feature-page">
    <Heading eyebrow="REPORTS & ANALYTICS" title="Progress reports" description="Search submitted progress reports and inspect their stored GPS review and synchronization status." />
    <div className="feature-toolbar"><label className="feature-filter"><Search size={16} /><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search project or report" aria-label="Search progress reports" /></label><label className="feature-filter-select"><span>GPS review</span><select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by GPS review status"><option value="ALL">All statuses</option><option value="VERIFIED">Verified</option><option value="PENDING_REVIEW">Pending review</option><option value="OUTSIDE_RADIUS">Outside radius</option><option value="NOT_CAPTURED">Not captured</option></select></label></div>
    {query.isLoading && <LoadingState label="Loading progress reports…" />}
    {query.isError && <ErrorState message="Progress reports could not be loaded." retry={() => void query.refetch()} />}
    {!query.isLoading && !query.isError && <section className="card feature-section"><div className="card-header"><h2>{rows.length} matching reports</h2></div>{rows.length ? <div className="table-wrap"><table><thead><tr><th>Reported</th><th>Project</th><th>Progress</th><th>GPS review</th><th>Completed work</th><th>Pending work</th></tr></thead><tbody>{rows.map((report) => <tr key={report._id}><td>{dateFmt(report.reportingDate)}</td><td><span className="project-id">{projectCode(report.projectId)}</span><br /><strong>{projectName(report.projectId)}</strong></td><td>{report.progressPercentage.toFixed(1)}%</td><td><span className="badge badge-neutral">{report.locationVerificationStatus.replaceAll('_', ' ')}</span></td><td>{report.completedWork || report.description}</td><td>{report.pendingWork || 'Not recorded'}</td></tr>)}</tbody></table></div> : <div className="feature-empty"><FileText size={20} />No reports match these filters. Clear search or choose all GPS review statuses.</div>}</section>}
  </div>;
}

export function GovernmentReportsPage() {
  const { user } = useAuth();
  const projectsQuery = useQuery({ queryKey: ['report-projects'], queryFn: () => api.projects('?limit=100') });
  const reportsQuery = useQuery({ queryKey: ['government-reports'], queryFn: api.governmentReports });
  const queryClient = useQueryClient();
  const [projectId, setProjectId] = useState('');
  const [periodStart, setPeriodStart] = useState(() => new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10));
  const [periodEnd, setPeriodEnd] = useState(() => new Date().toISOString().slice(0, 10));
  const [reference, setReference] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const projects = projectsQuery.data?.items || [];
  const reports = reportsQuery.data || [];
  const authority = user?.role === 'GOVERNMENT_ADMIN' || user?.role === 'GOVERNMENT_OFFICER';
  useEffect(() => { if (!projectId && projects.length) setProjectId(projects[0]!._id); }, [projectId, projects]);
  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ['government-reports'] });
    await queryClient.invalidateQueries({ queryKey: ['government-dashboard'] });
  }
  async function generate(event: FormEvent) {
    event.preventDefault(); setBusy('generate'); setMessage(''); setError('');
    try { await api.generateGovernmentReport(projectId, new Date(periodStart).toISOString(), new Date(periodEnd).toISOString()); setMessage('AI report generated from stored records. It is not approved or officially submitted.'); await refresh(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Report generation failed.'); }
    finally { setBusy(''); }
  }
  async function requestReview(report: GovernmentReport) {
    setBusy(report._id); setMessage(''); setError('');
    try { await api.requestGovernmentReportReview(report._id); setMessage('Report sent to an authorized government reviewer.'); await refresh(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not request review.'); }
    finally { setBusy(''); }
  }
  async function review(report: GovernmentReport, decision: 'APPROVE' | 'REJECT') {
    setBusy(report._id); setMessage(''); setError('');
    try { await api.reviewGovernmentReport(report._id, decision, notes[report._id] || ''); setMessage(decision === 'APPROVE' ? 'Report approved by the current authority.' : 'Report rejected with reviewer notes.'); await refresh(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Review could not be saved.'); }
    finally { setBusy(''); }
  }
  async function recordSubmission(report: GovernmentReport) {
    setBusy(report._id); setMessage(''); setError('');
    try { await api.recordManualReportSubmission(report._id, reference[report._id] || ''); setMessage('Manual external submission reference recorded. ProjectMitra did not transmit the report.'); await refresh(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Submission reference could not be saved.'); }
    finally { setBusy(''); }
  }
  async function recordAcknowledgement(report: GovernmentReport) {
    setBusy(report._id); setMessage(''); setError('');
    try { await api.recordManualReportAcknowledgement(report._id, reference[report._id] || ''); setMessage('External acknowledgement reference recorded manually.'); await refresh(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Acknowledgement could not be saved.'); }
    finally { setBusy(''); }
  }
  const statusText = (status: GovernmentReport['status']) => status.replaceAll('_', ' ');
  return <div className="feature-page government-report-page">
    <Heading eyebrow="REPORTS & ANALYTICS" title="Government report workflow" description="Generate a source-linked AI report, review it, and record authorized manual submission references. Government API transmission is not configured." action={<button type="button" className="btn" onClick={() => window.print()}>Print / Save as PDF</button>} />
    <section className="card feature-section no-print"><div className="card-header"><h2>Generate a project monitoring report</h2></div><div className="card-pad"><div className="notice warning">The report uses actual stored project records. AI text is advisory and needs human review. Manual submission and acknowledgement references are entered by authorized staff; this app does not transmit official reports.</div><form className="feature-toolbar section-gap" onSubmit={generate}><label className="field"><span>Project</span><select className="select" required value={projectId} onChange={event => setProjectId(event.target.value)} disabled={!projects.length}>{projects.map(project => <option key={project._id} value={project._id}>{project.projectCode} · {project.name}</option>)}</select></label><label className="field"><span>Period from</span><input className="input" type="date" required value={periodStart} onChange={event => setPeriodStart(event.target.value)} /></label><label className="field"><span>Period to</span><input className="input" type="date" required min={periodStart} value={periodEnd} onChange={event => setPeriodEnd(event.target.value)} /></label><button className="btn btn-primary" disabled={busy === 'generate' || !projectId || projectsQuery.isLoading}>{busy === 'generate' ? 'Generating with AI…' : 'Generate AI report'}</button></form>{projectsQuery.isError && <ErrorState message="Projects could not be loaded." retry={() => void projectsQuery.refetch()} />}{message && <div className="notice success section-gap" role="status">{message}</div>}{error && <div className="notice error section-gap" role="alert">{error}</div>}</div></section>
    {reportsQuery.isLoading && <LoadingState label="Loading report workflow…" />}
    {reportsQuery.isError && <ErrorState message="Government report records could not be loaded." retry={() => void reportsQuery.refetch()} />}
    {!reportsQuery.isLoading && !reportsQuery.isError && !reports.length && <div className="feature-empty">No government reports have been generated for projects available to this account.</div>}
    <div className="government-report-list">{reports.map(report => {
      const project = typeof report.projectId === 'object' ? report.projectId : undefined;
      const data = report.sections;
      return <article className="card government-report-card" key={report._id}>
        <div className="card-header"><div><span className="project-id">{project?.projectCode || 'PROJECT RECORD'}</span><h2>{project?.name || 'Monitoring report'}</h2><p className="small muted">{dateFmt(report.reportingPeriodStart)} – {dateFmt(report.reportingPeriodEnd)} · Generated {dateFmt(report.createdAt)} · {report.provider} {report.modelVersion}</p></div><span className="badge badge-neutral">{statusText(report.status)}</span></div>
        <div className="card-pad report-print-content"><div className="notice warning">AI-generated advisory report. Review each fact and evidence link before relying on it. {report.factsSnapshot.demonstration === true ? 'This project is labelled demonstration data.' : ''}</div>
          <div className="report-section"><h3>1. Project overview</h3><p>{data.projectOverview}</p></div>
          <div className="report-section"><h3>2. Progress and milestones</h3><p>{data.progressAnalysis}</p></div>
          <div className="report-section"><h3>3. AI observed activities</h3><p>{data.aiObservedActivities}</p></div>
          <div className="report-section"><h3>4. Delay analysis</h3><p>{data.delayAnalysis}</p></div>
          <div className="report-section"><h3>5. Financial summary</h3><p>{data.financialSummary}</p></div>
          <div className="grid-two"><div className="report-section"><h3>6. Potential risks</h3>{data.potentialRisks.length ? <ul>{data.potentialRisks.map((risk, index) => <li key={index}>{risk}</li>)}</ul> : <p>No risks were listed in the AI output.</p>}</div><div className="report-section"><h3>7. Recommended actions</h3>{data.recommendedActions.length ? <ul>{data.recommendedActions.map((action, index) => <li key={index}>{action}</li>)}</ul> : <p>No actions were listed in the AI output.</p>}</div></div>
          <div className="report-section"><h3>Supporting evidence references</h3>{data.evidenceReferences.length ? <ul>{data.evidenceReferences.map(id => <li key={id}><a className="text-action" href={`/api/v1/media/${id}/file`} target="_blank" rel="noreferrer">Open stored evidence {id}</a></li>)}</ul> : <p>No image evidence was referenced by the report.</p>}<p className="small muted">ProjectMitra retains the referenced evidence record. A stored reference does not independently prove authenticity or location.</p></div>
          <div className="report-section"><h3>Workflow history</h3>{report.history.map((entry, index) => <div className="small report-history-row" key={`${entry.status}-${entry.at}-${index}`}><strong>{statusText(entry.status)}</strong> · {dateFmt(entry.at)} · {entry.note}{entry.externalReference ? ` · Reference ${entry.externalReference}` : ''}</div>)}</div>
          {report.status === 'PENDING_REVIEW' && <div className="field no-print"><label htmlFor={`report-note-${report._id}`}>Reviewer notes / rejection reason</label><textarea id={`report-note-${report._id}`} className="textarea" value={notes[report._id] || ''} onChange={event => setNotes({ ...notes, [report._id]: event.target.value })} /></div>}
          {(report.status === 'APPROVED' || report.status === 'SUBMITTED') && <div className="field no-print"><label htmlFor={`report-ref-${report._id}`}>{report.status === 'APPROVED' ? 'External submission reference' : 'External acknowledgement reference'}</label><input id={`report-ref-${report._id}`} className="input" minLength={3} value={reference[report._id] || ''} onChange={event => setReference({ ...reference, [report._id]: event.target.value })} /></div>}
          <div className="toolbar no-print section-gap">{report.status === 'AI_GENERATED' && <button className="btn btn-primary" disabled={busy === report._id} onClick={() => void requestReview(report)}>Request review</button>}{authority && report.status === 'PENDING_REVIEW' && <><button className="btn btn-primary" disabled={busy === report._id} onClick={() => void review(report, 'APPROVE')}>Approve report</button><button className="btn" disabled={busy === report._id} onClick={() => void review(report, 'REJECT')}>Reject report</button></>}{authority && report.status === 'APPROVED' && <button className="btn btn-primary" disabled={busy === report._id || (reference[report._id] || '').trim().length < 3} onClick={() => void recordSubmission(report)}>Record manual submission</button>}{authority && report.status === 'SUBMITTED' && report.submissionMode === 'MANUAL_RECORDED' && <button className="btn btn-primary" disabled={busy === report._id || (reference[report._id] || '').trim().length < 3} onClick={() => void recordAcknowledgement(report)}>Record acknowledgement</button>}</div>
        </div>
      </article>;
    })}</div>
  </div>;
}

export function CameraAnalysisPage() {
  const evidenceQuery = useQuery({ queryKey: ['construction-evidence'], queryFn: () => api.evidence('?limit=300') });
  const analysesQuery = useQuery({ queryKey: ['camera-analyses'], queryFn: api.cameraAnalyses });
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const evidence = evidenceQuery.data || [];
  const analyses = analysesQuery.data || [];
  const matches = evidence.filter(item => {
    const project = typeof item.projectId === 'object' ? `${item.projectId.name} ${item.projectId.projectCode}` : '';
    return `${item.originalName} ${project}`.toLowerCase().includes(search.trim().toLowerCase());
  });
  async function analyze(item: EvidenceMedia) {
    setBusy(item._id); setMessage(''); setError('');
    try { await api.analyzeEvidence(item._id); await queryClient.invalidateQueries({ queryKey: ['camera-analyses'] }); setMessage('Gemini observation saved as pending human review. It is not a verified progress measurement.'); }
    catch (err) { setError(err instanceof Error ? err.message : 'Analysis could not run.'); }
    finally { setBusy(''); }
  }
  async function review(analysis: CameraAnalysis, reviewStatus: 'ACCEPTED' | 'REJECTED') {
    setBusy(analysis._id); setMessage(''); setError('');
    try { await api.reviewCameraAnalysis(analysis._id, reviewStatus); await queryClient.invalidateQueries({ queryKey: ['camera-analyses'] }); setMessage(`Observation marked ${reviewStatus.toLowerCase()} by the current reviewer.`); }
    catch (err) { setError(err instanceof Error ? err.message : 'Review could not be saved.'); }
    finally { setBusy(''); }
  }
  return <div className="feature-page">
    <Heading eyebrow="AI INTELLIGENCE" title="Camera analysis" description="Send stored site evidence to the configured backend Gemini vision model. Analysis describes only visible facts and remains subject to human review." />
    <div className="notice warning">Browser-captured images are self-attested evidence, not independently authenticated. A single photograph cannot establish project completion, continuous activity, camera status, date or genuine GPS.</div>
    <div className="feature-toolbar section-gap"><label className="feature-filter"><Search size={16} /><input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search evidence or project" aria-label="Search camera evidence" /></label></div>
    {message && <div className="notice success section-gap" role="status">{message}</div>}{error && <div className="notice error section-gap" role="alert">{error}</div>}
    {evidenceQuery.isLoading || analysesQuery.isLoading ? <LoadingState label="Loading evidence and saved analyses…" /> : evidenceQuery.isError || analysesQuery.isError ? <ErrorState message="Camera evidence or analyses could not be loaded." retry={() => { void evidenceQuery.refetch(); void analysesQuery.refetch(); }} /> : !matches.length ? <div className="feature-empty">No stored construction evidence matches this search.</div> : <div className="camera-analysis-list">{matches.map(item => {
      const report = analyses.find(analysis => analysis.evidenceId === item._id);
      const project = typeof item.projectId === 'object' ? item.projectId : undefined;
      return <article className="card camera-analysis-card" key={item._id}><div className="camera-analysis-image"><img src={`/api/v1/media/${item._id}/file`} alt={item.originalName} loading="lazy" /></div><div className="card-pad"><div className="split"><div><span className="project-id">{project?.projectCode || 'PROJECT RECORD'}</span><h2>{project?.name || 'Construction evidence'}</h2></div><span className="badge badge-neutral">{report?.reviewStatus || 'NOT ANALYZED'}</span></div><div className="small muted">{item.captureMethod === 'BROWSER_CAMERA' ? 'Browser live camera · self-attested' : 'Legacy upload'} · {item.capturedAt ? dateFmt(item.capturedAt) : 'Capture time not recorded'} · {item.verificationStatus || 'UNVERIFIED'}</div>{report ? <div className="report-section"><p>{report.workStageSummary}</p>{report.observations.map((observation,index)=><p className="small" key={index}><strong>{observation.classification}</strong> · {observation.description} · {Math.round(observation.confidence*100)}% model confidence</p>)}{report.warnings.map((warning,index)=><p className="small risk-warning" key={`warning-${index}`}>Warning: {warning}</p>)}{report.cannotDetermine.map((item,index)=><p className="small muted" key={`unknown-${index}`}>Cannot determine: {item}</p>)}<p className="small muted">{report.provider} {report.modelVersion} · {dateFmt(report.generatedAt)} · evidence ID {report.evidenceId}</p>{report.reviewStatus === 'PENDING_REVIEW' && <div className="toolbar"><button className="btn" disabled={busy===report._id} onClick={()=>void review(report,'ACCEPTED')}>Accept observation</button><button className="btn" disabled={busy===report._id} onClick={()=>void review(report,'REJECTED')}>Reject observation</button></div>}</div> : <p className="small muted section-gap">No AI analysis has been stored for this image.</p>}<button className="btn btn-primary section-gap" disabled={busy===item._id} onClick={()=>void analyze(item)}>{busy===item._id?'Analyzing with Gemini…':'Analyze stored image'}</button></div></article>;
    })}</div>}
  </div>;
}

export function ConstructionEvidencePage() {
  const query = useQuery<EvidenceMedia[]>({ queryKey: ['construction-evidence'], queryFn: () => api.evidence('?limit=300') });
  const [search, setSearch] = useState('');
  const [verification, setVerification] = useState('ALL');
  const [projectId, setProjectId] = useState('ALL');
  const evidence = query.data || [];
  const projectOptions = useMemo(() => {
    const map = new Map<string, Project>();
    for (const media of evidence) if (typeof media.projectId === 'object') map.set(media.projectId._id, media.projectId);
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [evidence]);
  const rows = useMemo(() => evidence.filter((media) => {
    const name = typeof media.projectId === 'object' ? `${media.projectId.name} ${media.projectId.projectCode}` : '';
    const needle = search.trim().toLowerCase();
    return (!needle || `${media.originalName} ${name}`.toLowerCase().includes(needle))
      && (verification === 'ALL' || media.verificationStatus === verification)
      && (projectId === 'ALL' || (typeof media.projectId === 'object' && media.projectId._id === projectId));
  }), [evidence, search, verification, projectId]);
  return <div className="feature-page">
    <Heading eyebrow="CONSTRUCTION MONITORING" title="Construction evidence" description="Project photos with their capture time, GPS accuracy, uploader and verification or publication state." action={<Link className="btn" to="/government/progress-comparison">Progress comparison <ArrowRight size={15} /></Link>} />
    <div className="feature-toolbar"><label className="feature-filter"><Search size={16} /><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search project or filename" aria-label="Search construction evidence" /></label><label className="feature-filter-select"><span>Verification</span><select value={verification} onChange={(event) => setVerification(event.target.value)} aria-label="Filter evidence by verification"><option value="ALL">All evidence</option><option value="VERIFIED">Verified</option><option value="PENDING_REVIEW">Pending review</option><option value="UNVERIFIED">Unverified</option></select></label><label className="feature-filter-select"><span>Project</span><select value={projectId} onChange={(event) => setProjectId(event.target.value)} aria-label="Filter evidence by project"><option value="ALL">All projects</option>{projectOptions.map((project) => <option key={project._id} value={project._id}>{project.projectCode} · {project.name}</option>)}</select></label></div>
    {query.isLoading && <LoadingState label="Loading construction evidence…" />}
    {query.isError && <ErrorState message="Construction evidence could not be loaded for your account." retry={() => void query.refetch()} />}
    {!query.isLoading && !query.isError && rows.length === 0 && <div className="card feature-empty feature-empty-card"><Image size={22} /><strong>No construction photos match this view.</strong><span>Uploaded photos appear here when they are attached to a project report.</span></div>}
    {!query.isLoading && !query.isError && rows.length > 0 && <div className="evidence-gallery">{rows.map((media) => {
      const project = typeof media.projectId === 'object' ? media.projectId : undefined;
      const owner = typeof media.ownerId === 'object' ? media.ownerId : undefined;
      return <article className="card evidence-card" key={media._id}>
        <a className="evidence-image-link" href={`/api/v1/media/${media._id}/file`} target="_blank" rel="noreferrer" aria-label={`Open ${media.originalName}`}><img src={`/api/v1/media/${media._id}/file`} alt={`${media.originalName} for ${project?.name || 'project evidence'}`} loading="lazy" /></a>
        <div className="evidence-card-body"><div className="split"><span className="project-id">{project?.projectCode || 'Project evidence'}</span><span className={`badge ${media.verificationStatus === 'VERIFIED' ? 'badge-success' : 'badge-warning'}`}>{media.verificationStatus.replaceAll('_', ' ')}</span></div><h2>{media.originalName}</h2><p className="small muted">{project?.name || 'Assigned project'} · {project?.location.district}, {project?.location.state}</p><div className="evidence-metadata"><span><strong>Captured</strong>{media.capturedAt ? dateFmt(media.capturedAt) : 'Capture time not recorded'}</span><span><strong>Uploaded by</strong>{owner?.name || 'Account unavailable'}</span><span><strong>GPS</strong>{media.coordinates?.latitude !== undefined && media.coordinates.longitude !== undefined ? `${media.coordinates.latitude.toFixed(5)}, ${media.coordinates.longitude.toFixed(5)}${media.locationAccuracy !== undefined ? ` · ±${Math.round(media.locationAccuracy)} m` : ''}` : 'Coordinates not recorded'}</span><span><strong>Public visibility</strong>{media.isPublicApproved ? 'Approved for public view' : 'Internal only'}</span></div></div>
      </article>;
    })}</div>}
  </div>;
}

export function GovernmentPhotoCapturePage() {
  const projectsQuery = useQuery({ queryKey: ['capture-projects'], queryFn: () => api.projects('?limit=100') });
  const queryClient = useQueryClient();
  const [projectId, setProjectId] = useState('');
  const projects = projectsQuery.data?.items || [];
  useEffect(() => {
    if (projects.length && !projects.some(project => project._id === projectId)) setProjectId(projects[0]!._id);
  }, [projects, projectId]);
  const project = projects.find(item => item._id === projectId);
  return <div className="feature-page">
    <Heading eyebrow="CONSTRUCTION MONITORING" title="Photo capture" description="Capture a new site image from the live device camera. A current device GPS fix is required before the evidence can be uploaded." />
    {projectsQuery.isLoading && <LoadingState label="Loading authorized project records…" />}
    {projectsQuery.isError && <ErrorState message="Authorized projects could not be loaded." retry={() => void projectsQuery.refetch()} />}
    {!projectsQuery.isLoading && !projectsQuery.isError && <div className="grid-two">
      <section className="card feature-section"><div className="card-header"><h2>Capture and submit evidence</h2></div><div className="card-pad">
        <div className="field"><label htmlFor="capture-project">Project</label><select id="capture-project" className="select" required value={projectId} onChange={event => setProjectId(event.target.value)} disabled={!projects.length}><option value="">{projects.length ? 'Choose a project' : 'No authorized projects available'}</option>{projects.map(item => <option key={item._id} value={item._id}>{item.projectCode} · {item.name}</option>)}</select></div>
        {project && <LiveEvidenceCapture project={project} onUploaded={() => { void queryClient.invalidateQueries({ queryKey: ['project-evidence', project._id] }); void queryClient.invalidateQueries({ queryKey: ['construction-evidence'] }); void queryClient.invalidateQueries({ queryKey: ['assistant-evidence'] }); }} />}
        {!projects.length && <div className="feature-empty"><FileText size={18} />No authorized projects are available for photo capture.</div>}
      </div></section>
      <section className="card feature-section"><div className="card-header"><h2>Evidence handling</h2></div><div className="card-pad"><p>The camera frame, device capture time, timezone, GPS coordinates, accuracy, account and project are saved with a server-computed SHA-256 image hash.</p><p className="muted">A browser camera frame and location are submitted evidence, not independent proof of authenticity. New evidence remains unverified and private until an authorized review.</p><Link className="btn" to="/evidence">Open construction evidence <ArrowRight size={15} /></Link></div></section>
    </div>}
  </div>;
}
export function PublicEvidenceGalleryPage() {
  const query = useQuery<PublicEvidenceItem[]>({ queryKey: ['public-evidence-gallery'], queryFn: () => api.publicEvidence('?limit=200') });
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [district, setDistrict] = useState('ALL');
  const photos = query.data || [];
  const categories = [...new Set(photos.map((photo) => photo.project.category))].sort();
  const districts = [...new Set(photos.map((photo) => photo.project.location.district))].sort();
  const rows = photos.filter((photo) => {
    const needle = search.trim().toLowerCase();
    return (!needle || `${photo.project.name} ${photo.project.projectCode} ${photo.originalName} ${photo.project.location.district} ${photo.project.location.state}`.toLowerCase().includes(needle))
      && (category === 'ALL' || photo.project.category === category)
      && (district === 'ALL' || photo.project.location.district === district);
  });
  return <div className="feature-page public-gallery-page">
    <Heading eyebrow="PUBLIC TRANSPARENCY" title="Public evidence gallery" description="Only verified photos approved for public release are shown. Internal notes and uploader identities are not included." action={<Link className="btn" to="/citizen">Public projects <ArrowRight size={15} /></Link>} />
    <div className="feature-toolbar"><label className="feature-filter"><Search size={16} /><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search project, filename or location" aria-label="Search public evidence" /></label><label className="feature-filter-select"><span>Category</span><select value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Filter public evidence by category"><option value="ALL">All categories</option>{categories.map((value) => <option key={value}>{value}</option>)}</select></label><label className="feature-filter-select"><span>District</span><select value={district} onChange={(event) => setDistrict(event.target.value)} aria-label="Filter public evidence by district"><option value="ALL">All districts</option>{districts.map((value) => <option key={value}>{value}</option>)}</select></label></div>
    {query.isLoading && <LoadingState label="Loading approved public photographs…" />}
    {query.isError && <ErrorState message="The public evidence gallery could not be loaded." retry={() => void query.refetch()} />}
    {!query.isLoading && !query.isError && !rows.length && <div className="card feature-empty feature-empty-card"><Image size={22} /><strong>No approved public photos match these filters.</strong><span>Private or unverified evidence is never shown in this gallery.</span></div>}
    {!query.isLoading && !query.isError && rows.length > 0 && <div className="public-evidence-grid">{rows.map((photo) => <article className="card public-evidence-card" key={photo._id}><a href={photo.url} target="_blank" rel="noreferrer" aria-label={`View publicly approved photo ${photo.originalName}`}><img src={photo.url} alt={`${photo.project.name}, ${photo.project.location.district}`} loading="lazy" /></a><div className="public-evidence-copy"><div className="split"><span className="project-id">{photo.project.projectCode}</span><span className="badge badge-success">Verified · public</span></div><h2><Link to={`/citizen/projects/${photo.project._id}`}>{photo.project.name}</Link></h2><p className="small muted"><MapPin size={13} /> {photo.project.location.district}, {photo.project.location.state} · {photo.project.category}</p><p className="small">{photo.capturedAt ? `Captured ${dateFmt(photo.capturedAt)}` : 'Capture date not recorded'}</p></div></article>)}</div>}
  </div>;
}

interface AssistantReply {
  id: number;
  question: string;
  answer: string;
  sources: { label: string; href: string }[];
}

function answerFromRecords(question: string, projects: Project[], insights: Insight[], evidence: EvidenceMedia[]): { answer: string; sources: AssistantReply['sources'] } {
  const normalized = question.trim().toLowerCase();
  const namedProjects = projects.filter((project) => normalized.includes(project.projectCode.toLowerCase()) || normalized.includes(project.name.toLowerCase()));
  const scope = namedProjects.length ? namedProjects : projects;
  const scopeIds = new Set(scope.map((project) => project._id));
  const matchingInsights = insights.filter((insight) => typeof insight.projectId === 'object' && scopeIds.has(insight.projectId._id));
  const matchingEvidence = evidence.filter((photo) => typeof photo.projectId === 'object' && scopeIds.has(photo.projectId._id));
  const sources: AssistantReply['sources'] = scope.slice(0, 6).map((project) => ({ label: `${project.projectCode} · ${project.name}`, href: `/government/project-details?project=${project._id}` }));

  if (/camera|live feed|stream/.test(normalized)) {
    return { answer: `No connected site-camera streams are registered in the available ProjectMitra records. I found ${matchingEvidence.length} stored photo record${matchingEvidence.length === 1 ? '' : 's'} for this scope; those are uploaded evidence, not live camera feeds.`, sources: matchingEvidence.slice(0, 6).map((photo) => ({ label: `${photo.originalName} · ${projectName(photo.projectId)}`, href: `/evidence?project=${typeof photo.projectId === 'object' ? photo.projectId._id : ''}` })) };
  }
  if (/photo|evidence|image/.test(normalized)) {
    return { answer: `${matchingEvidence.length} stored photo record${matchingEvidence.length === 1 ? '' : 's'} are available for this scope. Verification and public-approval values come from the evidence records; I have not inferred anything from image content.`, sources: matchingEvidence.slice(0, 6).map((photo) => ({ label: `${photo.originalName} · ${projectName(photo.projectId)}`, href: `/evidence?project=${typeof photo.projectId === 'object' ? photo.projectId._id : ''}` })) };
  }
  if (/budget|fund|spend|disburse|financial/.test(normalized)) {
    const sanctioned = scope.reduce((total, project) => total + project.budget.sanctioned, 0);
    const disbursed = scope.reduce((total, project) => total + project.budget.disbursed, 0);
    return { answer: namedProjects.length ? `${scope[0]!.name} has a sanctioned budget of ${shortMoney(sanctioned)} and recorded disbursements of ${shortMoney(disbursed)}. These are prototype ledger values; no transfer is made by this app.` : `For ${scope.length} authorized project records, sanctioned budget totals ${shortMoney(sanctioned)} and recorded disbursements total ${shortMoney(disbursed)}. These are prototype ledger values; no transfer is made by this app.`, sources };
  }
  if (/delay|late|risk|overdue|assessment/.test(normalized)) {
    if (!matchingInsights.length) return { answer: 'There are no saved risk assessments for the available project records in this scope. Open Delay Detection to request an advisory assessment from stored project history.', sources: [] };
    return { answer: matchingInsights.slice(0, 5).map((insight) => {
      const name = typeof insight.projectId === 'object' ? insight.projectId.name : 'Project record';
      const probability = typeof insight.delayProbability === 'number' ? `, ${Math.round(insight.delayProbability * 100)}% delay probability` : '';
      const reasons = insight.supportingEvidence.slice(0, 3).join('; ');
      return `${name}: ${insight.riskCategory}${probability}. ${insight.insufficientData ? 'Stored history is insufficient for a probability estimate.' : insight.explanation}${reasons ? ` Evidence: ${reasons}.` : ''}`;
    }).join(' ') , sources: matchingInsights.slice(0, 6).map((insight) => ({ label: `${typeof insight.projectId === 'object' ? insight.projectId.projectCode : 'Project'} · ${insight.riskCategory}`, href: '/government/ai-reports' })) };
  }
  if (!projects.length) return { answer: 'No project records are currently available to your account, so I cannot answer from project data.', sources: [] };
  if (namedProjects.length === 0 && /\b(pm[-\s]|project\s+[a-z0-9])/i.test(question)) return { answer: 'I could not find a project matching that name or code in the records available to your account.', sources: [] };
  const average = scope.reduce((total, project) => total + project.physicalProgress, 0) / scope.length;
  return { answer: namedProjects.length ? `${scope[0]!.name} is ${scope[0]!.physicalProgress.toFixed(1)}% physically complete, is marked ${scope[0]!.status.replaceAll('_', ' ').toLowerCase()}, and has an expected completion date of ${dateFmt(scope[0]!.expectedCompletionDate)}.` : `I found ${scope.length} authorized project records with average physical progress of ${average.toFixed(1)}%. Current project names, status and progress are available in the linked source records.`, sources };
}

export function GroundedAssistantPage() {
  const projectsQuery = useQuery({ queryKey: ['assistant-projects'], queryFn: () => api.projects('?limit=100') });
  const insightsQuery = useQuery({ queryKey: ['assistant-insights'], queryFn: api.insights });
  const evidenceQuery = useQuery({ queryKey: ['assistant-evidence'], queryFn: () => api.evidence('?limit=300') });
  const [question, setQuestion] = useState('');
  const [replies, setReplies] = useState<AssistantReply[]>([]);
  const dataLoading = projectsQuery.isLoading || insightsQuery.isLoading || evidenceQuery.isLoading;
  const allFailed = projectsQuery.isError && insightsQuery.isError && evidenceQuery.isError;

  function ask(event: FormEvent) {
    event.preventDefault();
    const prompt = question.trim();
    if (!prompt) return;
    const response = answerFromRecords(prompt, projectsQuery.data?.items || [], insightsQuery.data || [], evidenceQuery.data || []);
    setReplies((previous) => [...previous, { id: Date.now(), question: prompt, ...response }]);
    setQuestion('');
  }

  return <div className="feature-page assistant-page">
    <Heading eyebrow="AI INTELLIGENCE · DATA GROUNDED" title="AI assistant" description="Answers use only the project, saved-risk and uploaded-evidence records returned for your account. No camera feed is connected." />
    <div className="notice assistant-disclaimer"><ShieldCheck size={17} /> This limited, rules-based demo answers supported questions from returned project records; it does not call a generative AI model or infer construction activity from photos. Each answer links to its source records or says when stored data is missing.</div>
    {dataLoading && <LoadingState label="Loading authorized project and evidence records…" />}
    {allFailed && <ErrorState message="Project, risk and evidence records could not be loaded." retry={() => { void projectsQuery.refetch(); void insightsQuery.refetch(); void evidenceQuery.refetch(); }} />}
    {!allFailed && <>
      <section className="card assistant-conversation" aria-label="ProjectMitra assistant conversation">
        {!replies.length && <div className="assistant-welcome"><span className="assistant-welcome-icon"><Sparkles size={20} /></span><h2>Ask about the records available to your role.</h2><p className="muted">Try a project progress, budget, delay-assessment or evidence question.</p></div>}
        {replies.map((reply) => <article className="assistant-exchange" key={reply.id}><div className="assistant-question"><MessageCircle size={16} /><strong>{reply.question}</strong></div><div className="assistant-answer"><span className="assistant-mark"><Sparkles size={16} /></span><div><p>{reply.answer}</p>{reply.sources.length > 0 && <div className="assistant-sources"><strong>Sources</strong>{reply.sources.map((source, index) => <Link to={source.href} key={`${reply.id}-${index}-${source.href}`}>{source.label} <ArrowRight size={13} /></Link>)}</div>}</div></div></article>)}
        <form className="assistant-form" onSubmit={ask}><label className="sr-only" htmlFor="assistant-question">Ask about authorized project records</label><input id="assistant-question" value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Ask about a project, budget, delay or uploaded evidence…" disabled={dataLoading} /><button className="btn btn-primary" type="submit" disabled={!question.trim() || dataLoading}>Ask <ArrowRight size={15} /></button></form>
      </section>
      <div className="assistant-suggestions" aria-label="Suggested questions">{['Which projects are delayed?', 'Show the portfolio budget totals', 'Are any live camera feeds connected?', 'What evidence is available?'].map((prompt) => <button type="button" className="assistant-suggestion" key={prompt} onClick={() => setQuestion(prompt)}>{prompt}</button>)}</div>
    </>}
  </div>;
}

export function HelpSupportPage() {
  return <div className="feature-page">
    <Heading eyebrow="ACCOUNT · HELP" title="Help & support" description="Quick guidance for the ProjectMitra demonstration workspace and its available workflows." />
    <div className="help-grid">
      <article className="card help-card"><span className="help-card-icon"><CircleHelp size={20} /></span><h2>Find a feature</h2><p>Open the left menu, search by feature name, and use the category buttons to expand or collapse sections. Press Escape or click the backdrop to close it.</p></article>
      <article className="card help-card"><span className="help-card-icon"><ShieldCheck size={20} /></span><h2>Switch demo roles</h2><p>When development auto-login is enabled, use the role selector in the drawer footer. The backend still checks every protected request independently.</p></article>
      <article className="card help-card"><span className="help-card-icon"><Activity size={20} /></span><h2>Demo data and ledger</h2><p>Seed records are fictional. Fund entries are prototype ledger records and do not transfer real money. AI risk outputs are advisory.</p></article>
      <article className="card help-card"><span className="help-card-icon"><Image size={20} /></span><h2>Camera and evidence limits</h2><p>Government employees can upload project photos for review; field engineers can submit GPS-tagged field reports. Connected site cameras and automated camera analysis are not configured in this build.</p></article>
    </div>
    <div className="notice help-note">No external support service is configured in this prototype. For project setup, see the README and docs folder in the repository.</div>
  </div>;
}

export function NotFoundPage() {
  return <div className="feature-page not-found-page"><div className="not-found-code">404</div><h1>This page is not in ProjectMitra.</h1><p className="muted">Check the address or choose a feature from the navigation menu.</p><div className="toolbar"><Link className="btn btn-primary" to="/">Go to home <ArrowRight size={15} /></Link><Link className="btn" to="/citizen">Public projects <ArrowRight size={15} /></Link></div></div>;
}
