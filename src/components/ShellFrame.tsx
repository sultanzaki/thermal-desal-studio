'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { api } from '@/lib/client.ts';
import Avatar from './Avatar.tsx';
import { BRAND } from '@/lib/brand.ts';

const SIDEBAR_KEY = 'sidebar-collapsed-v1';
const TITLES: Array<[string, string, string]> = [['/projects', 'Projects', 'projects'], ['/admin/users', 'Users', 'users'], ['/profile', 'Profile', 'profile']];
const GROUP_KEY = 'nav-projects-open';

const Burger = <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>;
const Chevron = <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 6-6 6 6 6" /></svg>;

/** Sidebar + header identical to the calculator's, around the page content. */
export default function ShellFrame({ user, children }: { user: { name: string; email: string; role: 'admin' | 'user'}; children: ReactNode }) {
  const path = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [groupOpen, setGroupOpen] = useState(true);

  useEffect(() => {
    let stored: string | null = null;
    try { stored = localStorage.getItem(SIDEBAR_KEY); } catch { /* storage unavailable */ }
    setCollapsed(stored === null ? matchMedia('(min-width:901px) and (max-width:1499px)').matches : stored === '1');
  }, []);
  useEffect(() => { try { if (localStorage.getItem(GROUP_KEY) === '0') setGroupOpen(false); } catch { /* storage unavailable */ } }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setDrawer(false); };
    const mq = matchMedia('(min-width:901px)'), on = (e: MediaQueryListEvent) => { if (e.matches) setDrawer(false); };
    document.addEventListener('keydown', key); mq.addEventListener('change', on);
    return () => { document.removeEventListener('keydown', key); mq.removeEventListener('change', on); };
  }, []);
  useEffect(() => { setDrawer(false); }, [path]);
  const toggle = () => setCollapsed(c => { try { localStorage.setItem(SIDEBAR_KEY, c ? '0' : '1'); } catch { /* storage unavailable */ } return !c; });

  const kids = TITLES.filter(([, , k]) => k === 'projects');
  const others = TITLES.filter(([, , k]) => (k === 'users' && user.role === 'admin') || k === 'profile');
  const home = '/projects';
  const isActive = (href: string) => path === href || path.startsWith(href + '/');
  const open = groupOpen;
  const toggleGroup = () => setGroupOpen(o => { try { localStorage.setItem(GROUP_KEY, o ? '0' : '1'); } catch { /* storage unavailable */ } return !o; });
  const NavLink = ({ href, label, k, sub }: { href: string; label: string; k: string; sub?: boolean }) => {
    const active = isActive(href);
    return <Link href={href} className={`nav-item ${sub ? 'sub' : ''} ${active ? 'active' : ''}`} data-nav={k} aria-current={active ? 'page' : undefined} title={label}>{label}</Link>;
  };
  const current = TITLES.find(([href]) => path === href || path.startsWith(href + '/'));

  return (
    <div className={`ui app-frame ${collapsed ? 'is-collapsed' : ''} ${drawer ? 'drawer-open' : ''}`}>
      <aside className="sidebar" id="sidebar" aria-label="Application sidebar">
        <div className="sb-head">
          <Link className="sb-brand" href={home} aria-label={BRAND}><img className="sb-logo" src="/assets/zekindo-chemicals-white.png" alt="ZEKINDO Chemicals" width="108" height="36" /><img className="sb-mark" src="/assets/zekindo-mark-white.png" alt="" width="34" height="34" /></Link>
          <button className="sb-close" type="button" aria-label="Close menu" onClick={() => setDrawer(false)}>×</button>
        </div>
        <nav id="nav" aria-label="Main navigation">
          {kids.length > 0 && (
            <div className={`nav-group ${open ? 'open' : ''}`}>
              <button type="button" className="nav-parent" data-nav="projects" aria-expanded={open} aria-controls="nav-projects" onClick={toggleGroup}>
                <span>Projects</span><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
              </button>
              <div className="nav-children" id="nav-projects"><div>{kids.map(([href, , k]) => <NavLink key={href} href={href} label="Projects" k={k} sub />)}</div></div>
            </div>)}
          {others.map(([href, label, k]) => <NavLink key={href} href={href} label={label} k={k} />)}
        </nav>
        <div className="sb-user">
          <Avatar name={user.name} email={user.email} size="sm" />
          <div className="who"><b>{user.name || user.email}</b><span>{user.role === 'admin' ? 'Administrator' : 'User'}</span></div>
          <button className="out" type="button" onClick={async () => { try { await api('POST', '/api/auth/logout'); } finally { window.location.assign('/login'); } }} aria-label="Sign out" title="Sign out">Sign out</button>
        </div>
        <div className="sb-foot">
          <div className="sb-meta"><span className="sb-by">A software by <img src="/assets/zekindo-chemicals-white.png" alt="ZEKINDO Chemicals" width="420" height="140" /></span></div>
          <button className="sb-toggle" type="button" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-pressed={collapsed} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={toggle}>{Chevron}</button>
        </div>
      </aside>
      <div className="sb-scrim" hidden={!drawer} onClick={() => setDrawer(false)} />
      <div className="app-main">
        <header className="corporate-header">
          <button className="sb-burger" type="button" aria-label="Open menu" aria-controls="sidebar" aria-expanded={drawer} onClick={() => setDrawer(true)}>{Burger}</button>
          <div className="top-title"><div className="breadcrumb">Desalination</div><h1>{current?.[1] ?? BRAND}</h1></div>
        </header>
        <main className="shell-scroll"><div className="page">{children}</div></main>
      </div>
    </div>
  );
}
