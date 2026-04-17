import { LogOut, RefreshCcw, Zap } from 'lucide-react';
import { NavLink, useLocation } from 'react-router-dom';
import { APP_ROUTES, findRouteMeta } from '../../constants/routes.js';
import StatusBadge from '../ui/StatusBadge.jsx';

const liveToneBySource = {
  live: 'success',
  demo: 'warning',
  degraded: 'danger',
};

const liveLabelBySource = {
  live: 'Live Data',
  demo: 'Demo Fallback',
  degraded: 'Partial Data',
};

export default function AppShell({
  children,
  anomalyCount = 0,
  dataSource = 'live',
  lastRefresh,
  onRefresh,
  refreshing = false,
  buildingName = 'HQ Tower 01',
  currentUser,
  onLogout,
}) {
  const location = useLocation();
  const routeMeta = findRouteMeta(location.pathname);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar__brand">
          <div className="sidebar__building">
            <div className="sidebar__building-mark">
              <Zap size={20} color="var(--accent-green)" />
            </div>
            <div>
              <div className="sidebar__building-name">{buildingName}</div>
              <div className="sidebar__building-subtitle">Industrial control room interface</div>
            </div>
          </div>
        </div>

        <div className="sidebar__section">Operations</div>
        <nav className="sidebar__nav">
          {APP_ROUTES.map((route) => {
            const Icon = route.icon;
            const badgeValue = route.badgeKey === 'anomalyCount' ? anomalyCount : null;

            return (
              <NavLink
                key={route.id}
                to={route.path}
                className={({ isActive }) => `nav-item ${isActive ? 'nav-item--active' : ''}`.trim()}
              >
                <Icon size={18} />
                <span className="nav-item__label">{route.shortLabel}</span>
                {typeof badgeValue === 'number' && badgeValue > 0 ? (
                  <StatusBadge tone={badgeValue > 0 ? 'danger' : 'neutral'} className="nav-item__badge">
                    {badgeValue}
                  </StatusBadge>
                ) : null}
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar__footer">
          <div className="sidebar__user-card stack">
            <div className="split">
              <div>
                <div className="text-muted" style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
                  Active User
                </div>
                <div className="nav-font" style={{ marginTop: 4, fontSize: '0.95rem' }}>
                  {currentUser?.username || 'Control Operator'}
                </div>
                <div className="text-secondary" style={{ marginTop: 2, fontSize: '0.78rem' }}>
                  {currentUser?.role || 'operator'}
                </div>
              </div>
              <StatusBadge tone={liveToneBySource[dataSource] || 'neutral'}>
                {liveLabelBySource[dataSource] || 'Status'}
              </StatusBadge>
            </div>

            <button type="button" className="btn-ghost" onClick={onLogout}>
              <LogOut size={16} />
              Sign Out
            </button>
          </div>
        </div>
      </aside>

      <main className="shell-main">
        <header className="topbar">
          <div>
            <div className="topbar__eyebrow">TENSOR ’26 | PS09 Smart Building Platform</div>
            <h1 className="topbar__title">{routeMeta.label}</h1>
            <div className="topbar__subtitle">{routeMeta.description}</div>
          </div>

          <div className="topbar__actions">
            {lastRefresh ? (
              <span className="text-secondary" style={{ fontSize: '0.8rem' }}>
                Updated {new Date(lastRefresh).toLocaleTimeString()}
              </span>
            ) : null}
            <StatusBadge tone={liveToneBySource[dataSource] || 'neutral'}>
              {liveLabelBySource[dataSource] || 'Unknown'}
            </StatusBadge>
            <button type="button" className="btn-secondary" onClick={onRefresh} disabled={refreshing}>
              <RefreshCcw size={16} />
              {refreshing ? 'Refreshing…' : 'Refresh'}
            </button>
          </div>
        </header>

        {children}
      </main>
    </div>
  );
}
