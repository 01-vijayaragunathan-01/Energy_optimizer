import { useEffect, useState } from 'react';
import { Database, ServerCog, ShieldCheck, UserPlus, Wifi } from 'lucide-react';
import toast from 'react-hot-toast';

import EmptyState from '../components/ui/EmptyState.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import { useAppContext } from '../context/AppContext.jsx';
import { api } from '../utils/api.js';

function serviceTone(status) {
  if (status === 'ok' || status === 'connected') return 'success';
  if (status === 'offline') return 'danger';
  return 'warning';
}

function AddUserModal({ form, onChange, onClose, onSubmit, submitting }) {
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(10, 13, 18, 0.82)',
        backdropFilter: 'blur(6px)',
        display: 'grid',
        placeItems: 'center',
        padding: 20,
        zIndex: 45,
      }}
    >
      <div className="card section-card" style={{ width: '100%', maxWidth: 460 }}>
        <PageHeader
          eyebrow="User management"
          title="Add user"
          description="Create a new admin, operator, or viewer account without changing the current session."
          action={<button type="button" className="btn-ghost" onClick={onClose}>Close</button>}
        />
        <div className="stack">
          <label className="stack stack--sm">
            <span className="text-secondary">Username</span>
            <input value={form.username} onChange={(event) => onChange('username', event.target.value)} />
          </label>
          <label className="stack stack--sm">
            <span className="text-secondary">Email</span>
            <input type="email" value={form.email} onChange={(event) => onChange('email', event.target.value)} />
          </label>
          <label className="stack stack--sm">
            <span className="text-secondary">Password</span>
            <input type="password" value={form.password} onChange={(event) => onChange('password', event.target.value)} />
          </label>
          <label className="stack stack--sm">
            <span className="text-secondary">Role</span>
            <select value={form.role} onChange={(event) => onChange('role', event.target.value)}>
              <option value="admin">admin</option>
              <option value="operator">operator</option>
              <option value="viewer">viewer</option>
            </select>
          </label>
          <button type="button" className="btn-primary" disabled={submitting} onClick={onSubmit}>
            {submitting ? 'Creating…' : 'Create user'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AdminPage({ healthStatus }) {
  const { user, handleRefresh } = useAppContext();
  const [health, setHealth] = useState(healthStatus);
  const [users, setUsers] = useState([]);
  const [config, setConfig] = useState(null);
  const [audit, setAudit] = useState({ logs: [], page: 1, pageSize: 12, total: 0 });
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [creatingUser, setCreatingUser] = useState(false);
  const [addUserForm, setAddUserForm] = useState({ username: '', email: '', password: '', role: 'viewer' });

  const isAdmin = user?.role === 'admin';

  const loadAdminData = async (auditPage = audit.page || 1) => {
    try {
      const nextHealth = await api.getHealth();
      setHealth(nextHealth);

      if (!isAdmin) return;

      const [userRows, configData, auditRows] = await Promise.all([
        api.getUsers(),
        api.getSystemConfig(),
        api.getAuditLog(auditPage, audit.pageSize || 12),
      ]);

      setUsers(Array.isArray(userRows?.users) ? userRows.users : []);
      setConfig(configData?.config || null);
      setAudit(auditRows || { logs: [], page: 1, pageSize: 12, total: 0 });
    } catch (error) {
      toast.error(error?.message || 'Failed to load admin data');
    }
  };

  useEffect(() => {
    setHealth(healthStatus);
  }, [healthStatus]);

  useEffect(() => {
    loadAdminData(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  const updateRole = async (id, role) => {
    try {
      await api.updateUserRole(id, role);
      toast.success('User role updated');
      await loadAdminData(audit.page || 1);
    } catch (error) {
      toast.error(error?.message || 'Failed to update role');
    }
  };

  const deactivateUser = async (id) => {
    try {
      await api.deactivateUser(id);
      toast.success('User deactivated');
      await loadAdminData(audit.page || 1);
    } catch (error) {
      toast.error(error?.message || 'Failed to deactivate user');
    }
  };

  const createUser = async () => {
    setCreatingUser(true);
    try {
      await api.register({ ...addUserForm, adminCreate: true });
      toast.success('User created');
      setUserModalOpen(false);
      setAddUserForm({ username: '', email: '', password: '', role: 'viewer' });
      await loadAdminData(audit.page || 1);
    } catch (error) {
      toast.error(error?.message || 'Failed to create user');
    } finally {
      setCreatingUser(false);
    }
  };

  const saveConfig = async () => {
    try {
      await api.updateSystemConfig(config);
      toast.success('System configuration updated');
      await loadAdminData(audit.page || 1);
      await handleRefresh?.();
    } catch (error) {
      toast.error(error?.message || 'Failed to update config');
    }
  };

  const exportCsv = async () => {
    try {
      const response = await api.exportEnergyReadings();
      if (!response.ok) throw new Error(`Export failed (${response.status})`);
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'energy-readings.csv';
      link.click();
      URL.revokeObjectURL(url);
      toast.success('Energy readings exported');
    } catch (error) {
      toast.error(error?.message || 'Export failed');
    }
  };

  const runDataAction = async (label, request) => {
    try {
      await request();
      toast.success(label);
      await loadAdminData(audit.page || 1);
      await handleRefresh?.();
    } catch (error) {
      toast.error(error?.message || `${label} failed`);
    }
  };

  const serviceCards = [
    { key: 'server', label: 'Server status', icon: ServerCog },
    { key: 'db', label: 'DB status', icon: Database },
    { key: 'ai_engine', label: 'AI engine status', icon: ShieldCheck },
    { key: 'weather_api', label: 'Weather API status', icon: Wifi },
  ];

  if (!isAdmin) {
    return (
      <div className="page-grid">
        <PageHeader
          eyebrow="Restricted"
          title="Admin & System Settings"
          description="This route is admin-only. Operators and viewers can still see top-level service health below."
        />

        <div className="page-grid page-grid--cards-4">
          {serviceCards.map((card) => {
            const Icon = card.icon;
            const service = health?.[card.key] || {};
            return (
              <section key={card.key} className="card section-card">
                <div className="split">
                  <div className="metric-card__label">{card.label}</div>
                  <Icon size={16} color="var(--text-secondary)" />
                </div>
                <div className="metric-card__value" style={{ marginTop: 10 }}>
                  <StatusBadge tone={serviceTone(service.status)}>{service.status || 'unknown'}</StatusBadge>
                </div>
                <div className="metric-card__subtext">{service.latency_ms ?? '—'} ms</div>
              </section>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="page-grid">
      <PageHeader
        eyebrow="System control"
        title="Admin & System Settings"
        description="Service health, user roles, system configuration, data maintenance, and the full audit trail."
        action={<StatusBadge tone="warning">Admin mode</StatusBadge>}
      />

      <section className="card section-card">
        <PageHeader
          eyebrow="Section A"
          title="System health"
          description="Live service status and latency measurements from `/api/health`."
          action={<button type="button" className="btn-secondary" onClick={() => loadAdminData(audit.page || 1)}>Refresh health</button>}
        />
        <div className="page-grid page-grid--cards-4">
          {serviceCards.map((card) => {
            const Icon = card.icon;
            const service = health?.[card.key] || {};
            return (
              <div key={card.key} className="card" style={{ padding: 16 }}>
                <div className="split">
                  <div className="metric-card__label">{card.label}</div>
                  <Icon size={16} color="var(--text-secondary)" />
                </div>
                <div style={{ marginTop: 10 }}>
                  <StatusBadge tone={serviceTone(service.status)}>{service.status || 'unknown'}</StatusBadge>
                </div>
                <div className="metric-card__subtext">{service.latency_ms ?? '—'} ms</div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="card section-card">
        <PageHeader
          eyebrow="Section B"
          title="User management"
          description="Add users, change roles, and deactivate access."
          action={
            <button type="button" className="btn-primary" onClick={() => setUserModalOpen(true)}>
              <UserPlus size={16} />
              Add User
            </button>
          }
        />

        {users.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Username</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Last Login</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((row) => (
                  <tr key={row._id}>
                    <td>{row.username}</td>
                    <td>{row.email}</td>
                    <td>
                      <select value={row.role} onChange={(event) => updateRole(row._id, event.target.value)} style={{ width: 140 }}>
                        <option value="admin">admin</option>
                        <option value="operator">operator</option>
                        <option value="viewer">viewer</option>
                      </select>
                    </td>
                    <td>{row.lastLogin ? new Date(row.lastLogin).toLocaleString() : '—'}</td>
                    <td><StatusBadge tone={row.isActive ? 'success' : 'danger'}>{row.isActive ? 'active' : 'inactive'}</StatusBadge></td>
                    <td>
                      <button type="button" className="btn-danger" disabled={!row.isActive} onClick={() => deactivateUser(row._id)}>
                        Deactivate
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="No users loaded" description="User records will appear here once the admin APIs respond successfully." />
        )}
      </section>

      <section className="card section-card">
        <PageHeader
          eyebrow="Section C"
          title="System configuration"
          description="Editable building identity, AI endpoint, cron schedule strings, and JWT expiry."
          action={<button type="button" className="btn-primary" onClick={saveConfig} disabled={!config}>Save config</button>}
        />

        {config ? (
          <div className="page-grid page-grid--cards-2">
            <label className="stack stack--sm">
              <span className="text-secondary">Building name</span>
              <input value={config.buildingName || ''} onChange={(event) => setConfig((current) => ({ ...current, buildingName: event.target.value }))} />
            </label>
            <label className="stack stack--sm">
              <span className="text-secondary">Number of zones</span>
              <input value={config.zoneCount || 0} disabled />
            </label>
            <label className="stack stack--sm">
              <span className="text-secondary">AI engine URL</span>
              <input value={config.aiEngineUrl || ''} onChange={(event) => setConfig((current) => ({ ...current, aiEngineUrl: event.target.value }))} />
            </label>
            <label className="stack stack--sm">
              <span className="text-secondary">Live data ingestion interval</span>
              <input value={config.liveIngestionInterval || ''} onChange={(event) => setConfig((current) => ({ ...current, liveIngestionInterval: event.target.value }))} />
            </label>
            <label className="stack stack--sm">
              <span className="text-secondary">Feedback auto-adjust interval</span>
              <input value={config.feedbackAutoAdjustInterval || ''} onChange={(event) => setConfig((current) => ({ ...current, feedbackAutoAdjustInterval: event.target.value }))} />
            </label>
            <label className="stack stack--sm">
              <span className="text-secondary">JWT expiry duration (hours)</span>
              <input type="number" value={config.jwtExpiryHours || 24} onChange={(event) => setConfig((current) => ({ ...current, jwtExpiryHours: event.target.value }))} />
            </label>
          </div>
        ) : (
          <EmptyState title="Config unavailable" description="System configuration is stored in the database and will populate here for admin users." />
        )}
      </section>

      <section className="card section-card">
        <PageHeader
          eyebrow="Section D"
          title="Data management"
          description="Exports, cleanup actions, and manual revalidation."
        />
        <div className="inline inline--wrap">
          <button type="button" className="btn-secondary" onClick={exportCsv}>Export all energy readings</button>
          <button type="button" className="btn-danger" onClick={() => runDataAction('Resolved anomalies cleared', () => api.clearResolvedAnomalies())}>Clear anomaly history</button>
          <button type="button" className="btn-danger" onClick={() => runDataAction('Feedback rules reset', () => api.resetComfortRules())}>Reset feedback rules to default</button>
          <button type="button" className="btn-primary" onClick={() => runDataAction('Manual AI revalidation completed', () => api.validateAccuracy({ force: true }))}>Trigger manual AI revalidation</button>
        </div>
      </section>

      <section className="card section-card">
        <PageHeader
          eyebrow="Section E"
          title="Audit log"
          description="Every sensitive POST, PATCH, and DELETE action recorded in the new audit collection."
        />
        {audit.logs?.length ? (
          <div className="stack">
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Timestamp</th>
                    <th>User</th>
                    <th>Action</th>
                    <th>Resource</th>
                    <th>Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {audit.logs.map((row) => (
                    <tr key={row._id}>
                      <td>{new Date(row.timestamp).toLocaleString()}</td>
                      <td>{row.user || 'system'}</td>
                      <td>{row.action}</td>
                      <td>{row.resource}{row.resourceId ? ` • ${row.resourceId}` : ''}</td>
                      <td>{row.detail || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="split">
              <StatusBadge tone="neutral">Page {audit.page || 1} of {Math.max(1, Math.ceil((audit.total || 0) / (audit.pageSize || 12)))}</StatusBadge>
              <div className="inline">
                <button type="button" className="btn-ghost" disabled={(audit.page || 1) <= 1} onClick={() => loadAdminData((audit.page || 1) - 1)}>Previous</button>
                <button type="button" className="btn-ghost" disabled={(audit.page || 1) >= Math.ceil((audit.total || 0) / (audit.pageSize || 12))} onClick={() => loadAdminData((audit.page || 1) + 1)}>Next</button>
              </div>
            </div>
          </div>
        ) : (
          <EmptyState title="No audit records found" description="As admin actions are performed, they will be stored and listed here." />
        )}
      </section>

      {userModalOpen ? (
        <AddUserModal
          form={addUserForm}
          onChange={(key, value) => setAddUserForm((current) => ({ ...current, [key]: value }))}
          onClose={() => setUserModalOpen(false)}
          onSubmit={createUser}
          submitting={creatingUser}
        />
      ) : null}
    </div>
  );
}
