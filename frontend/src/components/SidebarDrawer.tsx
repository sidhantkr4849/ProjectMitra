import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, ChevronDown, Landmark, LogOut, Menu, Search, ShieldCheck, UserRound, X } from 'lucide-react';
import { useAuth } from '../auth';
import { clearUserOfflineCaches, pendingOfflineReportCount } from '../offlineQueue';
import { findNavigationTrail, navigationForRole, type NavigationItem } from '../navigation';
import type { DevelopmentRole, Role } from '../types';
import { useReducedMotionPreference } from '../utils/motion';
import './SidebarDrawer.css';

const roleHome: Record<Role, string> = {
  GOVERNMENT_ADMIN: '/government/dashboard',
  GOVERNMENT_OFFICER: '/government/dashboard',
  GOVERNMENT_EMPLOYEE: '/government/dashboard',
  CITIZEN: '/citizen',
  CONTRACTOR: '/contractor/dashboard',
  FIELD_ENGINEER: '/engineer/dashboard'
};

function FeatureStatusBadge({ status }: { status: NavigationItem['status'] }) {
  if (status === 'IMPLEMENTED') return null;
  const partial = status === 'PARTIALLY_IMPLEMENTED';
  return <span className={'feature-status' + (partial ? ' partial' : '')} aria-label={partial ? 'Partially implemented' : 'Coming soon'}>{partial ? 'Partial' : 'Soon'}</span>;
}

function isActive(item: NavigationItem, pathname: string) {
  const routePath = item.href.split(/[?#]/)[0];
  if (routePath === '/') return pathname === '/';
  if (pathname === routePath) return true;
  return routePath === '/citizen' && pathname.startsWith('/citizen/');
}

export function SidebarDrawer() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, devAuthEnabled, switchDevelopmentRole, signOut } = useAuth();
  const queryClient = useQueryClient();
  const reduceMotion = useReducedMotionPreference();
  const role = user?.role || 'CITIZEN';
  const groups = useMemo(() => navigationForRole(role, Boolean(user)), [role, user]);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [activeResult, setActiveResult] = useState(0);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [switching, setSwitching] = useState(false);
  const [roleMessage, setRoleMessage] = useState('');
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const roleLabel = role.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (char) => char.toUpperCase());
  const query = search.trim().toLowerCase();
  const results = useMemo(() => groups.flatMap((navGroup) => navGroup.items
    .filter((navItem) => !query || `${navItem.label} ${navItem.description} ${navGroup.title}`.toLowerCase().includes(query))
    .map((navItem) => ({ ...navItem, category: navGroup.title }))), [groups, query]);

  useEffect(() => {
    if (open) {
      const previousOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      requestAnimationFrame(() => searchRef.current?.focus());
      return () => { document.body.style.overflow = previousOverflow; };
    }
    triggerRef.current?.focus();
  }, [open]);

  useLayoutEffect(() => {
    setOpen(false);
    setSearch('');
  }, [location.pathname]);

  useEffect(() => {
    if (!open) return;
    function closeOnEscape(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const activeTrail = findNavigationTrail(role, location.pathname);
    if (activeTrail) setExpandedGroups((previous) => ({ ...previous, [activeTrail.group]: true }));
  }, [open, role, location.pathname]);

  function openDrawer() {
    setSearch('');
    setActiveResult(0);
    setOpen(true);
  }

  function closeDrawer() {
    setOpen(false);
  }

  function onSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!results.length) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveResult((index) => (index + 1) % results.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveResult((index) => (index - 1 + results.length) % results.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      navigate(results[activeResult]?.href || results[0]!.href);
      closeDrawer();
    }
  }

  function toggleGroup(title: string) {
    setExpandedGroups((previous) => ({ ...previous, [title]: !(previous[title] ?? true) }));
  }

  async function changeRole(nextRole: DevelopmentRole) {
    setSwitching(true);
    setRoleMessage('');
    try {
      const next = await switchDevelopmentRole(nextRole);
      queryClient.clear();
      setOpen(false);
      setSearch('');
      navigate(roleHome[next.role], { replace: true });
      setRoleMessage(`Switched to ${next.name}.`);
    } catch (error) {
      setRoleMessage(error instanceof Error ? error.message : 'The demo role could not be changed.');
    } finally {
      setSwitching(false);
    }
  }

  async function leaveAccount() {
    if (user?.role === 'FIELD_ENGINEER' && user._id) {
      let pending = 0;
      try { pending = await pendingOfflineReportCount(user._id); }
      catch { window.alert('Sign-out was stopped because ProjectMitra could not check the local field queue. Retry after the queue is available.'); return; }
      if (pending > 0 && !window.confirm(`${pending} unsubmitted field report(s) will remain on this device, including report text, GPS and any pending photos. They are not encrypted at rest and will only be shown or synced by this account in ProjectMitra. Sync first or use a managed device. Sign out and retain them?`)) return;
      try { await clearUserOfflineCaches(user._id); }
      catch { window.alert('Sign-out was stopped because cached field project data could not be cleared. Try again before another person uses this device.'); return; }
    }
    await signOut();
    queryClient.clear();
    setOpen(false);
    navigate('/', { replace: true });
  }

  return <>
    <button
      ref={triggerRef}
      className="feature-menu-trigger"
      type="button"
      aria-label="Open navigation"
      aria-controls="projectmitra-feature-drawer"
      aria-expanded={open}
      onClick={open ? closeDrawer : openDrawer}
    >
      {open ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
      <span className="sr-only">{open ? 'Close menu' : 'Open menu'}</span>
    </button>

    <AnimatePresence>
      {open && <>
        <motion.button
          className="feature-drawer-backdrop"
          type="button"
          aria-label="Close navigation"
          onClick={closeDrawer}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.18 }}
        />
        <motion.aside
          id="projectmitra-feature-drawer"
          className="feature-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="ProjectMitra feature navigation"
          initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%' }}
          transition={{ duration: reduceMotion ? 0 : 0.24, ease: [0.2, 0.75, 0.25, 1] }}
          onKeyDown={(event) => {
            if (event.key !== 'Tab') return;
            const focusable = event.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled])');
            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
            else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
          }}
        >
          <div className="feature-drawer-header">
            <Link className="feature-drawer-brand" to="/" onClick={closeDrawer}>
              <span className="feature-drawer-mark"><Landmark size={20} /></span>
              <span><strong>ProjectMitra</strong><small>INFRASTRUCTURE INTELLIGENCE</small></span>
            </Link>
            <button className="feature-drawer-close" type="button" aria-label="Close navigation" onClick={closeDrawer}><X size={20} /></button>
          </div>

          <div className="feature-search-wrap">
            <label className="sr-only" htmlFor="feature-search">Search features</label>
            <Search size={17} aria-hidden="true" />
            <input
              ref={searchRef}
              id="feature-search"
              type="search"
              value={search}
              placeholder="Search features..."
              autoComplete="off"
              aria-controls="feature-search-results"
              aria-activedescendant={query && results.length ? `feature-result-${activeResult}` : undefined}
              onChange={(event) => { setSearch(event.target.value); setActiveResult(0); }}
              onKeyDown={onSearchKeyDown}
            />
            {search && <button type="button" className="feature-search-clear" aria-label="Clear feature search" onClick={() => { setSearch(''); setActiveResult(0); searchRef.current?.focus(); }}><X size={14} /></button>}
          </div>

          <nav className="feature-drawer-nav" aria-label={`${roleLabel} features`}>
            {query ? <div id="feature-search-results" className="feature-search-results" role="listbox" aria-label="Matching features">
              <div className="feature-search-summary">{results.length ? `${results.length} matching feature${results.length === 1 ? '' : 's'}` : 'No matching features'}</div>
              {results.map((navItem, index) => <Link
                id={`feature-result-${index}`}
                role="option"
                aria-selected={index === activeResult}
                className={'feature-nav-item search-result' + (index === activeResult ? ' keyboard-active' : '') + (isActive(navItem, location.pathname) ? ' active' : '')}
                key={`${navItem.category}-${navItem.href}-${navItem.label}`}
                to={navItem.href}
                onMouseEnter={() => setActiveResult(index)}
                onClick={closeDrawer}
              >
                <navItem.icon size={18} aria-hidden="true" />
                <span className="feature-nav-copy"><strong>{navItem.label}</strong><small>{navItem.category} · {navItem.description}</small></span>
                <FeatureStatusBadge status={navItem.status} />
              </Link>)}
              {!results.length && <div className="feature-search-empty"><Search size={18} /><strong>No features found</strong><span>Try a project, map, camera or report search.</span></div>}
            </div> : groups.map((navGroup) => {
              const expanded = expandedGroups[navGroup.title] ?? true;
              const activeGroup = navGroup.items.some((navItem) => isActive(navItem, location.pathname));
              const contentId = `feature-group-${navGroup.title.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-')}`;
              return <section className={'feature-nav-group' + (activeGroup ? ' has-active' : '') + (expanded ? ' expanded' : '')} key={navGroup.title}>
                <button className="feature-nav-group-toggle" type="button" aria-expanded={expanded} aria-controls={contentId} onClick={() => toggleGroup(navGroup.title)}>
                  <navGroup.icon size={17} aria-hidden="true" /><span>{navGroup.title}</span><ChevronDown size={15} className="feature-nav-chevron" aria-hidden="true" />
                </button>
                <AnimatePresence initial={false}>
                  {expanded && <motion.div id={contentId} className="feature-nav-items" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: reduceMotion ? 0 : 0.18 }}>
                    {navGroup.items.map((navItem) => <Link
                      key={`${navItem.href}-${navItem.label}`}
                      className={'feature-nav-item' + (isActive(navItem, location.pathname) ? ' active' : '')}
                      to={navItem.href}
                      aria-current={isActive(navItem, location.pathname) ? 'page' : undefined}
                      onClick={closeDrawer}
                    >
                      <navItem.icon size={18} aria-hidden="true" />
                      <span className="feature-nav-copy"><strong>{navItem.label}</strong><small>{navItem.description}</small></span>
                      <FeatureStatusBadge status={navItem.status} />
                    </Link>)}
                  </motion.div>}
                </AnimatePresence>
              </section>;
            })}
          </nav>

          <footer className="feature-drawer-footer">
            {user ? <>
              {devAuthEnabled && <div className="drawer-role-switcher">
                <label htmlFor="drawer-development-role">Development role</label>
                <select id="drawer-development-role" value={user.role} disabled={switching} onChange={(event) => void changeRole(event.target.value as DevelopmentRole)}>
                  <option value="GOVERNMENT_ADMIN">Government Administrator</option>
                  <option value="GOVERNMENT_EMPLOYEE">Government Employee</option>
                  <option value="CONTRACTOR">Contractor</option>
                  <option value="CITIZEN">Public Citizen</option>
                </select>
                {roleMessage && <span className="drawer-role-message" role="status">{roleMessage}</span>}
              </div>}
              <div className="drawer-account-row">
                <div className="drawer-avatar"><UserRound size={17} /></div>
                <div className="drawer-account-copy"><strong>{user.name}</strong><small>{roleLabel}</small></div>
                <Link className="drawer-account-action" to="/account/profile" aria-label="Open profile" onClick={closeDrawer}><UserRound size={16} /></Link>
                <button className="drawer-account-action" type="button" aria-label="Sign out" title="Sign out" onClick={() => void leaveAccount()}><LogOut size={16} /></button>
              </div>
            </> : <div className="drawer-public-row"><span><ShieldCheck size={17} /> Public access</span><Link to="/login" onClick={closeDrawer}>Sign in <ArrowRight size={14} /></Link></div>}
          </footer>
        </motion.aside>
      </>}
    </AnimatePresence>
  </>;
}
