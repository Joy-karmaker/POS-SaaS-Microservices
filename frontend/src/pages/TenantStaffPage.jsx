import { useEffect, useState, useMemo, useCallback } from 'react'
import { TenantNav } from '../components/TenantNav'
import { useStaffUsers } from '../hooks/useStaffUsers'
import { useStores } from '../hooks/useStores'
import '../styles/staff.css'

/* ── Toast ────────────────────────────────────────────────────── */
function Toast({ message, type = 'success', onClose }) {
  useEffect(() => {
    const t = setTimeout(onClose, 4500)
    return () => clearTimeout(t)
  }, [onClose])
  return (
    <div className={`staff-toast ${type}`}>
      <span>{message}</span>
      <button className="staff-toast-close" onClick={onClose}>×</button>
    </div>
  )
}

/* ── Role badge ───────────────────────────────────────────────── */
function RoleBadge({ role }) {
  const name = (role || '').toLowerCase()
  const icons = { admin: '👑', manager: '📋', staff: '🏷️', cashier: '💰' }
  const cls = ['admin', 'manager', 'staff', 'cashier'].includes(name) ? name : 'default'
  return (
    <span className={`role-badge ${cls}`}>
      {icons[name] || '👤'} {role || 'N/A'}
    </span>
  )
}

/* ── Avatar color hash ────────────────────────────────────────── */
function getAvatarColor(name) {
  const colors = ['#8b5cf6', '#0284c7', '#16a34a', '#d97706', '#ef4444', '#2d807d', '#ec4899', '#6366f1']
  let hash = 0
  for (let i = 0; i < (name || '').length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash)
  return colors[Math.abs(hash) % colors.length]
}

function getInitials(name) {
  if (!name) return '?'
  return name.split(' ').map((w) => w[0]).join('').toUpperCase().slice(0, 2)
}

/* ══════════════════════════════════════════════════════════════
   MAIN PAGE
   ══════════════════════════════════════════════════════════════ */
export function TenantStaffPage({ user }) {
  const { stores, isLoadingStores } = useStores({ enabled: true })
  const {
    username, setUsername,
    fullName, setFullName,
    storeId, setStoreId,
    roleId, setRoleId,
    password, setPassword,
    users, roles,
    error, isLoadingUsers, isLoadingRoles, isCreatingUser,
    canCreateUser, submitUser,
  } = useStaffUsers({ enabled: true })

  const [toast, setToast] = useState(null)
  const showToast = useCallback((msg, type = 'success') => setToast({ message: msg, type }), [])
  const clearToast = useCallback(() => setToast(null), [])

  const [searchTerm, setSearchTerm] = useState('')
  const [showPassword, setShowPassword] = useState(false)

  /* ── KPI Stats ─────────────────────────────────────── */
  const kpis = useMemo(() => {
    const total = users.length
    const roleCounts = {}
    users.forEach((u) => {
      const r = (u.role_name || 'Other').toLowerCase()
      roleCounts[r] = (roleCounts[r] || 0) + 1
    })
    const storeCount = new Set(users.map((u) => u.store_name).filter(Boolean)).size
    return { total, roleCounts, storeCount }
  }, [users])

  /* ── Filtered users ────────────────────────────────── */
  const filteredUsers = useMemo(() => {
    if (!searchTerm.trim()) return users
    const term = searchTerm.toLowerCase()
    return users.filter(
      (u) =>
        u.full_name?.toLowerCase().includes(term) ||
        u.username?.toLowerCase().includes(term) ||
        u.role_name?.toLowerCase().includes(term) ||
        u.store_name?.toLowerCase().includes(term)
    )
  }, [users, searchTerm])

  /* ── Submit handler ────────────────────────────────── */
  async function handleCreateUser(e) {
    e.preventDefault()
    const result = await submitUser()
    if (result) {
      showToast(`Staff user "${result.full_name}" created successfully!`)
    }
  }

  /* ── Show hook-level error as toast ────────────────── */
  const lastError = useMemo(() => error, [error])
  const errorToast = lastError ? { message: lastError, type: 'error' } : null

  return (
    <div className="staff-shell">
      {/* ─── HEADER ──────────────────────────────────────── */}
      <div className="staff-header-card">
        <div className="staff-header-top">
          <div className="staff-title-group">
            <h2>👥 Staff Management</h2>
            <p>Create, view, and manage tenant staff users across your store branches.</p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: '0.4rem',
              padding: '0.3rem 0.7rem', borderRadius: 9999, fontSize: '0.82rem', fontWeight: 600,
              background: 'rgba(45, 128, 125, 0.12)', color: 'var(--primary)', border: '1px solid rgba(45, 128, 125, 0.25)',
            }}>
              👤 {user?.role || 'N/A'}
            </span>
          </div>
        </div>
        <TenantNav />
      </div>

      {/* ─── TOAST ───────────────────────────────────────── */}
      {toast && <Toast message={toast.message} type={toast.type} onClose={clearToast} />}
      {!toast && errorToast && <Toast message={errorToast.message} type={errorToast.type} onClose={() => {}} />}

      {/* ─── KPI CARDS ───────────────────────────────────── */}
      <div className="staff-kpi-grid">
        <div className="staff-kpi-card teal">
          <div className="staff-kpi-icon">👥</div>
          <div>
            <span className="staff-kpi-label">Total Staff</span>
            <div className="staff-kpi-value">{kpis.total}</div>
          </div>
        </div>
        <div className="staff-kpi-card blue">
          <div className="staff-kpi-icon">🏪</div>
          <div>
            <span className="staff-kpi-label">Stores Assigned</span>
            <div className="staff-kpi-value">{kpis.storeCount}</div>
          </div>
        </div>
        <div className="staff-kpi-card purple">
          <div className="staff-kpi-icon">🛡️</div>
          <div>
            <span className="staff-kpi-label">Roles Defined</span>
            <div className="staff-kpi-value">{roles.length}</div>
          </div>
        </div>
        <div className="staff-kpi-card amber">
          <div className="staff-kpi-icon">👑</div>
          <div>
            <span className="staff-kpi-label">Admins</span>
            <div className="staff-kpi-value">{kpis.roleCounts['admin'] || 0}</div>
          </div>
        </div>
      </div>

      {/* ─── CONTENT GRID ────────────────────────────────── */}
      <div className="staff-content-grid">
        {/* LEFT: CREATE FORM */}
        <div className="staff-create-card">
          <h3>➕ Create Staff User</h3>
          <p>Invite a new team member and assign them to a store branch with a role.</p>

          <form className="staff-form" onSubmit={handleCreateUser}>
            <div className="staff-form-group">
              <label htmlFor="staffFullName">Full Name</label>
              <input
                id="staffFullName" type="text" placeholder="John Doe"
                value={fullName} onChange={(e) => setFullName(e.target.value)}
              />
            </div>

            <div className="staff-form-group">
              <label htmlFor="staffUsername">Username</label>
              <input
                id="staffUsername" type="text" placeholder="e.g. cashier1 or john"
                value={username} onChange={(e) => setUsername(e.target.value)}
              />
            </div>

            <div className="staff-form-group">
              <label htmlFor="staffStore">Store Assignment</label>
              <select
                id="staffStore" value={storeId}
                onChange={(e) => setStoreId(e.target.value)} disabled={isLoadingStores}
              >
                <option value="">Select a Store</option>
                {stores.map((store) => (
                  <option key={store.id} value={store.id}>{store.name}</option>
                ))}
              </select>
            </div>

            <div className="staff-form-group">
              <label htmlFor="staffRole">Staff Role</label>
              <select
                id="staffRole" value={roleId}
                onChange={(e) => setRoleId(e.target.value)} disabled={isLoadingRoles}
              >
                <option value="">Select a Role</option>
                {roles.map((role) => (
                  <option key={role.id} value={role.id}>{role.name}</option>
                ))}
              </select>
            </div>

            <div className="staff-form-group">
              <label htmlFor="staffPassword">Password</label>
              <div style={{ position: 'relative' }}>
                <input
                  id="staffPassword"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Minimum 8 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  style={{ paddingRight: '2.5rem' }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  style={{
                    position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)',
                    background: 'transparent', border: 'none', cursor: 'pointer',
                    color: 'var(--text-muted)', fontSize: '0.9rem', width: 'auto', padding: '0.2rem',
                  }}
                  tabIndex={-1}
                >
                  {showPassword ? '🙈' : '👁️'}
                </button>
              </div>
            </div>

            <button type="submit" className="staff-submit-btn" disabled={!canCreateUser}>
              {isCreatingUser ? '⟳ Creating...' : '✓ Create Staff User'}
            </button>
          </form>
        </div>

        {/* RIGHT: STAFF TABLE */}
        <div className="staff-table-card">
          <div className="staff-table-header">
            <h3>📋 Staff Directory ({filteredUsers.length})</h3>
            <div className="staff-search-box">
              <span style={{ color: 'var(--text-muted)', fontSize: '0.95rem' }}>🔍</span>
              <input
                type="text"
                placeholder="Search staff..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>

          {filteredUsers.length === 0 ? (
            <div style={{ padding: '2.5rem 1rem', textAlign: 'center' }}>
              <p style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}>👤</p>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.95rem' }}>
                {isLoadingUsers ? 'Loading staff users...' : 'No staff users found.'}
              </p>
            </div>
          ) : (
            <div className="staff-table-wrap">
              <table className="staff-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Store</th>
                    <th>Role</th>
                    <th>Created</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((u) => (
                    <tr key={u.id}>
                      <td>
                        <div className="staff-name-cell">
                          <div className="staff-avatar" style={{ background: getAvatarColor(u.full_name) }}>
                            {getInitials(u.full_name)}
                          </div>
                          <div className="staff-name-text">
                            <strong>{u.full_name}</strong>
                            <span>@{u.username || '—'}</span>
                          </div>
                        </div>
                      </td>
                      <td style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                        {u.store_name || 'N/A'}
                      </td>
                      <td><RoleBadge role={u.role_name} /></td>
                      <td style={{ color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                        {u.created_at ? new Date(u.created_at).toLocaleDateString() : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
