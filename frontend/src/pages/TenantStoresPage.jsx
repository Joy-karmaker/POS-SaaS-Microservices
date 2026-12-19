import { useState } from 'react'
import {
  AlertCircleIcon,
  CheckCircleIcon,
  CheckIcon,
  RefreshCwIcon,
  ShieldIcon,
  StoreIcon,
  WarehouseIcon,
  XIcon,
} from '../components/Icons'
import { TenantNav } from '../components/TenantNav'
import { ThemeToggle } from '../components/ThemeToggle'
import { useStores } from '../hooks/useStores'
import '../styles/dashboard.css'
import '../styles/stores.css'

export function TenantStoresPage({ user }) {
  const isTenantAdmin = user?.role === 'tenant_admin'
  const {
    storeName,
    setStoreName,
    storeCode,
    setStoreCode,
    stores,
    storeError,
    isLoadingStores,
    isCreatingStore,
    canCreateStore,
    refreshStores,
    submitStore,
  } = useStores({ enabled: true })

  const [searchQuery, setSearchQuery] = useState('')
  const [viewMode, setViewMode] = useState('grid') // 'grid' | 'table'
  const [copiedId, setCopiedId] = useState(null)
  const [toast, setToast] = useState(null)

  const showToast = (type, message) => {
    setToast({ type, message })
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev))
    }, 4000)
  }

  async function handleCreateStore(event) {
    event.preventDefault()
    const result = await submitStore()
    if (result) {
      showToast('success', `Store outlet "${result.name}" created successfully!`)
    }
  }

  const handleCopyId = (id) => {
    navigator.clipboard.writeText(String(id))
    setCopiedId(id)
    setTimeout(() => setCopiedId(null), 2000)
  }

  const filteredStores = stores.filter((s) => {
    const q = searchQuery.toLowerCase().trim()
    if (!q) return true
    return (
      s.name?.toLowerCase().includes(q) ||
      s.code?.toLowerCase().includes(q) ||
      String(s.id).includes(q)
    )
  })

  return (
    <div className="dash-shell">
      {/* In-app Toast */}
      {toast && (
        <div className={`dash-toast ${toast.type}`}>
          {toast.type === 'success' ? <CheckCircleIcon size={18} /> : <AlertCircleIcon size={18} />}
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            style={{ background: 'transparent', border: 'none', color: '#ffffff', cursor: 'pointer', padding: 0 }}
          >
            <XIcon size={14} />
          </button>
        </div>
      )}

      {/* HEADER & TENANT NAV */}
      <section className="dash-header-card">
        <div className="dash-header-top">
          <div className="dash-title-group">
            <h2>
              <StoreIcon size={26} style={{ color: '#2d807d' }} />
              <span>Store Branches &amp; Outlets</span>
            </h2>
            <p>
              <span>Manage multi-location branch outlets and terminal register configurations.</span>
            </p>
          </div>

          <div className="dash-actions-toolbar">
            <ThemeToggle />
            <button
              type="button"
              className="dash-page-btn"
              onClick={refreshStores}
              disabled={isLoadingStores}
              title="Refresh store listings"
            >
              <RefreshCwIcon size={15} className={isLoadingStores ? 'spinner-icon' : ''} />
              <span>{isLoadingStores ? 'Refreshing...' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        <TenantNav />
      </section>

      {/* KPI METRICS ROW */}
      <section className="dash-kpi-grid">
        <div className="dash-kpi-card healthy-stable">
          <div className="dash-kpi-icon-wrap">
            <StoreIcon size={24} />
          </div>
          <div className="dash-kpi-body">
            <div className="dash-kpi-value">{stores.length}</div>
            <div className="dash-kpi-title">Active Outlets</div>
            <div className="dash-kpi-subtext">Registered store branches</div>
          </div>
        </div>

        <div className="dash-kpi-card low-risk">
          <div className="dash-kpi-icon-wrap">
            <WarehouseIcon size={24} />
          </div>
          <div className="dash-kpi-body">
            <div className="dash-kpi-value" style={{ fontSize: '1.4rem' }}>
              {user?.tenant_id ? `#${user.tenant_id}` : 'Global'}
            </div>
            <div className="dash-kpi-title">Tenant Account Scope</div>
            <div className="dash-kpi-subtext">Isolated database partition</div>
          </div>
        </div>

        <div className="dash-kpi-card critical-risk">
          <div className="dash-kpi-icon-wrap">
            <ShieldIcon size={24} />
          </div>
          <div className="dash-kpi-body">
            <div className="dash-kpi-value" style={{ fontSize: '1.25rem' }}>
              {user?.role || 'user'}
            </div>
            <div className="dash-kpi-title">Staff Permissions</div>
            <div className="dash-kpi-subtext">
              {isTenantAdmin ? 'Full store creation access' : 'Branch read-only access'}
            </div>
          </div>
        </div>

        <div className="dash-kpi-card">
          <div className="dash-kpi-icon-wrap" style={{ background: 'rgba(45, 128, 125, 0.1)', color: '#2d807d' }}>
            <CheckCircleIcon size={24} />
          </div>
          <div className="dash-kpi-body">
            <div className="dash-kpi-value" style={{ fontSize: '1.4rem', color: '#2d807d' }}>
              Multi-Branch
            </div>
            <div className="dash-kpi-title">Terminal Routing</div>
            <div className="dash-kpi-subtext">Unified sales catalog</div>
          </div>
        </div>
      </section>

      {/* CREATE STORE CARD & SEARCH BAR */}
      <div style={{ display: 'grid', gridTemplateColumns: isTenantAdmin ? '1.15fr 1fr' : '1fr', gap: '1.25rem' }}>
        {/* Create Store Form (Admin Only) */}
        {isTenantAdmin ? (
          <article className="dash-header-card" style={{ padding: '1.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.5rem' }}>
              <StoreIcon size={20} style={{ color: '#2d807d' }} />
              <h3 style={{ margin: 0, fontSize: '1.2rem', color: 'var(--text-main)' }}>Register New Branch</h3>
            </div>
            <p style={{ margin: '0 0 1.25rem', fontSize: '0.86rem', color: 'var(--text-muted)' }}>
              Provision a new physical or virtual retail store outlet.
            </p>

            <form className="auth-form" onSubmit={handleCreateStore}>
              {storeError && (
                <div className="auth-error-banner" role="alert">
                  <AlertCircleIcon size={16} />
                  <span>{storeError}</span>
                </div>
              )}

              <div className="auth-input-group">
                <label htmlFor="storeName">
                  <span>Store Name</span>
                  <span className="auth-label-hint">Required (min 2 chars)</span>
                </label>
                <div className="auth-input-wrapper">
                  <input
                    id="storeName"
                    type="text"
                    className="auth-input"
                    style={{ background: 'var(--card-bg)', color: 'var(--text-main)', borderColor: 'var(--border)' }}
                    placeholder="e.g. Downtown Flagship or Airport Terminal 2"
                    value={storeName}
                    onChange={(e) => setStoreName(e.target.value)}
                    required
                  />
                  <div className="auth-input-icon">
                    <StoreIcon size={18} />
                  </div>
                </div>
              </div>

              <div className="auth-input-group">
                <label htmlFor="storeCode">
                  <span>Store Code (Optional)</span>
                  <span className="auth-label-hint">e.g. NYC-01, STORE-MAIN</span>
                </label>
                <div className="auth-input-wrapper">
                  <input
                    id="storeCode"
                    type="text"
                    className="auth-input"
                    style={{ background: 'var(--card-bg)', color: 'var(--text-main)', borderColor: 'var(--border)' }}
                    placeholder="e.g. OUTLET-001"
                    value={storeCode}
                    onChange={(e) => setStoreCode(e.target.value)}
                  />
                  <div className="auth-input-icon">
                    <WarehouseIcon size={18} />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                className="dash-btn-recalc"
                disabled={!canCreateStore}
                style={{ width: '100%', justifyContent: 'center', marginTop: '0.5rem', padding: '0.85rem' }}
              >
                {isCreatingStore ? (
                  <>
                    <RefreshCwIcon size={16} className="spinner-icon" />
                    <span>Creating Store Branch...</span>
                  </>
                ) : (
                  <>
                    <StoreIcon size={16} />
                    <span>Create Branch Outlet</span>
                  </>
                )}
              </button>
            </form>
          </article>
        ) : (
          <article className="dash-header-card" style={{ padding: '1.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.5rem' }}>
              <ShieldIcon size={20} style={{ color: '#64748b' }} />
              <h3 style={{ margin: 0, fontSize: '1.15rem', color: 'var(--text-main)' }}>Store Management Access</h3>
            </div>
            <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-muted)' }}>
              You are signed in with read-only access. Only store owners and <code>tenant_admin</code> accounts can provision new branches.
            </p>
          </article>
        )}

        {/* Store Explorer & Search Toolbar */}
        <article className="dash-header-card" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <h3 style={{ margin: '0 0 0.5rem', fontSize: '1.2rem', color: 'var(--text-main)' }}>Branch Directory</h3>
            <p style={{ margin: '0 0 1.25rem', fontSize: '0.86rem', color: 'var(--text-muted)' }}>
              Filter and search across all connected store locations.
            </p>

            <div className="store-search-bar" style={{ maxWidth: '100%' }}>
              <input
                type="text"
                className="store-search-input"
                placeholder="Search branches by name, code, or ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '1.5rem', paddingTop: '1rem', borderTop: '1px solid var(--border)' }}>
            <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              Showing {filteredStores.length} of {stores.length} outlets
            </span>
            <div className="dash-filter-pills">
              <button
                type="button"
                className={`dash-filter-pill ${viewMode === 'grid' ? 'active' : ''}`}
                onClick={() => setViewMode('grid')}
              >
                Grid View
              </button>
              <button
                type="button"
                className={`dash-filter-pill ${viewMode === 'table' ? 'active' : ''}`}
                onClick={() => setViewMode('table')}
              >
                Table View
              </button>
            </div>
          </div>
        </article>
      </div>

      {/* STORES CONTENT: GRID OR TABLE */}
      {filteredStores.length === 0 ? (
        <article className="dash-table-card" style={{ textAlign: 'center', padding: '3.5rem 1rem' }}>
          <StoreIcon size={44} style={{ color: 'var(--text-muted)', marginBottom: '0.75rem', opacity: 0.5 }} />
          <h3 style={{ margin: '0 0 0.4rem', color: 'var(--text-main)', fontSize: '1.15rem' }}>
            {stores.length === 0 ? 'No store branches registered yet' : 'No outlets match your search'}
          </h3>
          <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-muted)' }}>
            {stores.length === 0
              ? 'Use the registration form above to create your first retail branch outlet.'
              : 'Try clearing your search query to see all registered branches.'}
          </p>
        </article>
      ) : viewMode === 'grid' ? (
        <div className="store-grid-view">
          {filteredStores.map((s) => (
            <div className="store-branch-card" key={s.id}>
              <div>
                <div className="store-branch-header">
                  <div className="store-branch-icon">
                    <StoreIcon size={22} />
                  </div>
                  <span className="store-branch-status">
                    <span className="pulse-dot" style={{ width: 6, height: 6 }} />
                    <span>Active</span>
                  </span>
                </div>
                <div className="store-branch-name">{s.name}</div>
                <div className="store-branch-code">
                  Code: {s.code || <span style={{ color: 'var(--text-muted)' }}>N/A</span>}
                </div>
              </div>

              <div className="store-branch-footer">
                <span>
                  ID:{' '}
                  <button
                    type="button"
                    className="copy-id-btn"
                    onClick={() => handleCopyId(s.id)}
                    title="Click to copy ID"
                  >
                    {copiedId === s.id ? <CheckIcon size={12} style={{ color: '#10b981' }} /> : `#${s.id}`}
                  </button>
                </span>
                <span>{s.created_at ? new Date(s.created_at).toLocaleDateString() : 'Active'}</span>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <article className="dash-table-card">
          <div className="tenant-table-wrap">
            <table className="dash-table">
              <thead>
                <tr>
                  <th>Outlet Name</th>
                  <th>Branch Code</th>
                  <th style={{ textAlign: 'center' }}>Store ID</th>
                  <th style={{ textAlign: 'center' }}>Status</th>
                  <th style={{ textAlign: 'right' }}>Registered Date</th>
                </tr>
              </thead>
              <tbody>
                {filteredStores.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <strong style={{ color: 'var(--text-main)', fontSize: '0.95rem' }}>{s.name}</strong>
                    </td>
                    <td>
                      <span className="dash-sku-pill">{s.code || 'NO-CODE'}</span>
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <button
                        type="button"
                        className="copy-id-btn"
                        onClick={() => handleCopyId(s.id)}
                        title="Click to copy ID"
                      >
                        {copiedId === s.id ? <CheckIcon size={12} style={{ color: '#10b981' }} /> : `#${s.id}`}
                      </button>
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <span className="store-branch-status">
                        <span className="pulse-dot" style={{ width: 6, height: 6 }} />
                        <span>Active</span>
                      </span>
                    </td>
                    <td style={{ textAlign: 'right', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                      {s.created_at ? new Date(s.created_at).toLocaleDateString() : 'N/A'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>
      )}
    </div>
  )
}
