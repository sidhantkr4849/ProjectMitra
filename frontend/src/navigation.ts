import {
  Activity, AlertTriangle, BarChart3, Bell, Bot, Camera, CheckSquare, ClipboardList,
  FileClock, FileText, Folder, Globe2, Home, Images, Landmark, Map, MapPin, Plus,
  Settings, ShieldCheck, Sparkles, UserRound, type LucideIcon
} from 'lucide-react';
import type { Role } from './types';

export type FeatureStatus = 'IMPLEMENTED' | 'PARTIALLY_IMPLEMENTED' | 'COMING_SOON';
export interface NavigationItem {
  label: string;
  href: string;
  icon: LucideIcon;
  description: string;
  status: FeatureStatus;
  roles: Role[];
  requiresAuth?: boolean;
}
export interface NavigationGroup {
  title: string;
  icon: LucideIcon;
  items: NavigationItem[];
}

export const routeAccess = {
  all: ['GOVERNMENT_ADMIN', 'GOVERNMENT_OFFICER', 'GOVERNMENT_EMPLOYEE', 'CITIZEN', 'CONTRACTOR', 'FIELD_ENGINEER'] as Role[],
  authenticated: ['GOVERNMENT_ADMIN', 'GOVERNMENT_OFFICER', 'GOVERNMENT_EMPLOYEE', 'CITIZEN', 'CONTRACTOR', 'FIELD_ENGINEER'] as Role[],
  governmentManage: ['GOVERNMENT_ADMIN', 'GOVERNMENT_OFFICER'] as Role[],
  governmentRead: ['GOVERNMENT_ADMIN', 'GOVERNMENT_OFFICER', 'GOVERNMENT_EMPLOYEE'] as Role[],
  governmentAndEngineer: ['GOVERNMENT_ADMIN', 'GOVERNMENT_OFFICER', 'GOVERNMENT_EMPLOYEE', 'FIELD_ENGINEER'] as Role[],
  governmentAndWorker: ['GOVERNMENT_ADMIN', 'GOVERNMENT_OFFICER', 'GOVERNMENT_EMPLOYEE', 'CONTRACTOR', 'FIELD_ENGINEER'] as Role[],
  employee: ['GOVERNMENT_EMPLOYEE'] as Role[],
  contractor: ['CONTRACTOR'] as Role[],
  fieldEngineer: ['FIELD_ENGINEER'] as Role[],
  worker: ['CONTRACTOR', 'FIELD_ENGINEER'] as Role[],
  allWorkersAndGovernment: ['GOVERNMENT_ADMIN', 'GOVERNMENT_OFFICER', 'GOVERNMENT_EMPLOYEE', 'CONTRACTOR', 'FIELD_ENGINEER'] as Role[],
  public: ['CITIZEN'] as Role[]
} satisfies Record<string, Role[]>;

const group = (title: string, icon: LucideIcon, items: NavigationItem[]): NavigationGroup => ({ title, icon, items });
const item = (
  label: string,
  href: string,
  icon: LucideIcon,
  description: string,
  roles: Role[],
  status: FeatureStatus = 'IMPLEMENTED',
  requiresAuth = true
): NavigationItem => ({ label, href, icon, description, roles, status, requiresAuth });

const publicAndAuthenticated = routeAccess.all;
const governmentConstruction = [
  ...routeAccess.governmentRead,
  'FIELD_ENGINEER'
] as Role[];

export const navigationCatalog: NavigationGroup[] = [
  group('HOME', Home, [
    item('Home', '/', Home, 'Return to the ProjectMitra landing page.', publicAndAuthenticated, 'IMPLEMENTED', false),
    item('Command Center', '/government/dashboard', Activity, 'Review portfolio health, priority risks and operational summaries.', routeAccess.governmentRead),
    item('Dashboard Overview', '/government/overview', BarChart3, 'See the current portfolio totals and the latest project changes.', routeAccess.governmentRead)
  ]),
  group('PROJECT MANAGEMENT', Folder, [
    item('All Projects', '/government/projects', Folder, 'Browse, filter and manage infrastructure projects.', routeAccess.governmentManage),
    item('Create New Project', '/government/projects/new', Plus, 'Create a project and assign its construction team. Add milestones from project details after saving; camera setup is unavailable.', routeAccess.governmentManage, 'PARTIALLY_IMPLEMENTED'),
    item('Project Details', '/government/project-details', FileText, 'Review a selected project record, budget and evidence.', routeAccess.governmentRead),
    item('Project Timeline', '/government/timeline', ClipboardList, 'Follow milestones, field reports and inspections in date order.', routeAccess.governmentRead),
    item('Project Milestones', '/government/milestones', CheckSquare, 'Review milestone submissions and approvals.', routeAccess.governmentManage),
    item('Project Updates', '/government/project-updates', ClipboardList, 'Read the latest submitted progress updates.', routeAccess.governmentRead),
    item('Assigned Projects', '/government/employee/projects', Folder, 'View projects available to your government employee account.', routeAccess.employee),
    item('Assigned Projects', '/contractor/projects', Folder, 'Open projects assigned to your contractor account.', routeAccess.contractor),
    item('Project Updates', '/contractor/dashboard#contractor-progress-section', ClipboardList, 'Submit a construction progress update for an assigned project.', routeAccess.contractor),
    item('Project Milestones', '/contractor/milestones', CheckSquare, 'Submit milestones and review officer feedback.', routeAccess.contractor),
    item('Assigned Projects', '/engineer/sites', MapPin, 'Open sites assigned to your field engineer account.', routeAccess.fieldEngineer),
    item('Project Milestones', '/engineer/dashboard#engineer-milestone-verification', CheckSquare, 'Verify submitted construction milestones or request further review.', routeAccess.fieldEngineer),
    item('Project Updates', '/engineer/dashboard#engineer-field-report-section', ClipboardList, 'Submit a geotagged field progress report.', routeAccess.fieldEngineer)
  ]),
  group('CONSTRUCTION MONITORING', Map, [
    item('Live Monitoring', '/government/live-monitoring', Activity, 'Connected live camera feeds are not configured; review the available project map and evidence.', governmentConstruction, 'COMING_SOON'),
    item('Site Cameras', '/government/cameras', Camera, 'Review the camera integration status for registered sites.', governmentConstruction, 'COMING_SOON'),
    item('Camera Management', '/government/camera-management', Settings, 'Camera registration and stream configuration are not connected in this build.', routeAccess.governmentManage, 'COMING_SOON'),
    item('Construction Evidence', '/evidence', Images, 'Browse project photos, capture details, GPS and review status.', routeAccess.allWorkersAndGovernment),
    item('Photo Capture', '/government/photo-capture', Camera, 'Upload a site photo with optional GPS for government review.', routeAccess.employee),
    item('Photo Capture', '/engineer/photo-capture', Camera, 'Capture site photos and submit a GPS-tagged field report.', routeAccess.fieldEngineer),
    item('Infrastructure Map', '/government/map', Map, 'Explore authorized project locations and current delivery status.', governmentConstruction)
  ]),
  group('AI INTELLIGENCE', Sparkles, [
    item('AI Assistant', '/government/ai-assistant', Bot, 'Ask supported questions answered from authorized project, risk and evidence records.', routeAccess.governmentRead, 'PARTIALLY_IMPLEMENTED'),
    item('Camera Analysis', '/government/camera-analysis', Camera, 'Analyze stored site photographs with a configured Gemini vision model and require human review.', routeAccess.governmentRead, 'PARTIALLY_IMPLEMENTED'),
    item('Progress Comparison', '/government/progress-comparison', Images, 'Compare verified photographs captured at the same project location.', routeAccess.governmentRead),
    item('Delay Detection', '/government/ai-insights', AlertTriangle, 'Review stored-history risk assessments and their supporting evidence.', routeAccess.governmentRead),
    item('Activity Monitoring', '/government/activity-monitoring', Activity, 'Automated construction activity detection is not connected in this build.', routeAccess.governmentRead, 'COMING_SOON'),
    item('AI Reports', '/government/ai-reports', FileText, 'Review saved advisory assessments and their project evidence.', routeAccess.governmentRead)
  ]),
  group('PUBLIC TRANSPARENCY', Globe2, [
    item('Public Projects', '/citizen', Globe2, 'Browse projects explicitly approved for public viewing.', routeAccess.public, 'IMPLEMENTED', false),
    item('Public Ledger', '/citizen/ledger', Landmark, 'Review published budgets, progress and project deadlines.', routeAccess.public, 'IMPLEMENTED', false),
    item('Public Progress Tracking', '/citizen/progress', Activity, 'Follow progress disclosed for public infrastructure projects.', routeAccess.public, 'IMPLEMENTED', false),
    item('Project Locations', '/citizen/map', Map, 'Explore locations of projects approved for public viewing.', routeAccess.public, 'IMPLEMENTED', false),
    item('Public Evidence Gallery', '/citizen/evidence', Images, 'View verified photographs approved for public release.', routeAccess.public, 'IMPLEMENTED', false)
  ]),
  group('REPORTS & ANALYTICS', BarChart3, [
    item('Progress Reports', '/government/progress-reports', ClipboardList, 'Filter and review stored progress reports and their field status.', routeAccess.governmentRead),
    item('Project Analytics', '/government/analytics', BarChart3, 'Compare project status and progress using the current portfolio records.', routeAccess.governmentRead),
    item('Budget Analytics', '/government/funds', Landmark, 'Review sanctioned budgets, recorded disbursements and ledger entries.', routeAccess.governmentRead),
    item('Construction Reports', '/government/reports', FileText, 'Generate a source-linked AI monitoring report, request review and record authorized manual submission references.', routeAccess.governmentRead),
    item('Delay Reasons', '/delay-reasons', AlertTriangle, 'Track project blockers, owners and resolution deadlines.', routeAccess.allWorkersAndGovernment),
    item('Notifications', '/notifications', Bell, 'Review role-scoped project alerts and workflow updates.', routeAccess.authenticated),
    item('Activity History', '/government/audit-logs', FileClock, 'Review the protected audit history of government actions.', routeAccess.governmentManage)
  ]),
  group('ACCOUNT', UserRound, [
    item('Profile', '/account/profile', UserRound, 'Review the identity and permissions for your current session.', routeAccess.authenticated),
    item('Settings', '/account/settings', Settings, 'Set accessibility and navigation preferences on this device.', routeAccess.authenticated),
    item('Help & Support', '/help', ShieldCheck, 'Learn how to use ProjectMitra and where its demo limits apply.', publicAndAuthenticated, 'IMPLEMENTED', false)
  ])
];

export function navigationForRole(role: Role, authenticated: boolean) {
  return navigationCatalog
    .map((navGroup) => ({
      ...navGroup,
      items: navGroup.items.filter((navItem) => navItem.roles.includes(role) && (!navItem.requiresAuth || authenticated))
    }))
    .filter((navGroup) => navGroup.items.length > 0);
}

export function findNavigationTrail(role: Role, pathname: string) {
  for (const navGroup of navigationForRole(role, true)) {
    const navItem = navGroup.items
      .filter((candidate) => candidate.href !== '/')
      .sort((a, b) => b.href.length - a.href.length)
      .find((candidate) => pathname === candidate.href || pathname.startsWith(candidate.href.split('#')[0] + '/'));
    if (navItem) return { group: navGroup.title, item: navItem.label };
  }
  return undefined;
}
