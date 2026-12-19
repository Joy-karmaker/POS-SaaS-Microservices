import { useState } from 'react'
import { NavLink } from 'react-router-dom'
import { ThemeToggle } from './ThemeToggle'
import {
  ActivityIcon,
  CheckCircleIcon,
  LockIcon,
  RefreshCwIcon,
  ShieldIcon,
  SparklesIcon,
  StoreIcon,
  TerminalIcon,
  XIcon,
  ZapIcon,
} from './Icons'
import '../styles/auth.css'

export function AuthLayout({
  activeTab = 'tenant',
  title,
  subtitle,
  children,
  healthItems = [],
  isCheckingHealth = false,
  onRefreshHealth,
}) {
  const [showHealthModal, setShowHealthModal] = useState(false)

  const isAllHealthy = healthItems.length > 0 && healthItems.every((h) => h.status === 'ok')
  const totalServices = healthItems.length || 2

  return (
    <div className="auth-viewport">
      <div className="auth-layout">
        {/* LEFT PANEL: Showcase & Microservices Architecture Branding */}
        <section className="auth-showcase-panel">
          <header className="auth-brand-header">
            <div className="auth-brand-logo">
              <TerminalIcon size={26} />
            </div>
            <div className="auth-brand-text">
              <h1>
                OmniPOS Cloud
                <span className="auth-version-pill">SaaS v2.4</span>
              </h1>
              <p>Next-Gen Multi-Tenant Point of Sale & Retail Cloud</p>
            </div>
          </header>

          <div className="auth-hero-body">
            <div className="auth-hero-badge">
              <span className="pulse-dot" />
              <span>Microservices Architecture Online</span>
            </div>

            <h2 className="auth-hero-title">
              High-Velocity POS <span>Engineered for Scale</span>
            </h2>

            <p className="auth-hero-desc">
              Powering multi-location stores with instant cart calculations, automated stock-out
              forecasting, and isolated tenant databases.
            </p>

            <div className="auth-features-list">
              <div className="auth-feature-item">
                <div className="auth-feature-icon">
                  <ZapIcon size={20} />
                </div>
                <div>
                  <div className="auth-feature-title">Sub-50ms POS Checkout</div>
                  <div className="auth-feature-desc">
                    Hardware barcode scanner integration, instant item search, and real-time pricing calculation.
                  </div>
                </div>
              </div>

              <div className="auth-feature-item">
                <div className="auth-feature-icon">
                  <SparklesIcon size={20} />
                </div>
                <div>
                  <div className="auth-feature-title">Predictive Stock Forecasting</div>
                  <div className="auth-feature-desc">
                    Sales velocity tracking predicts depletion dates and enables 1-click warehouse replenishment.
                  </div>
                </div>
              </div>

              <div className="auth-feature-item">
                <div className="auth-feature-icon">
                  <ShieldIcon size={20} />
                </div>
                <div>
                  <div className="auth-feature-title">Strict Tenant & RBAC Isolation</div>
                  <div className="auth-feature-desc">
                    Scoped schemas, shift audit trails, and role-based permissions for Cashiers, Managers, and Admins.
                  </div>
                </div>
              </div>
            </div>
          </div>

          <footer className="auth-showcase-footer">
            <button
              type="button"
              className="auth-system-status-btn"
              onClick={() => setShowHealthModal(true)}
              title="Click to inspect real-time microservices latency and health"
            >
              <ActivityIcon size={16} />
              <span>
                {isAllHealthy ? 'All Systems Normal' : 'Microservices Status'}
              </span>
              <span style={{ color: '#2dd4bf' }}>({totalServices} Services)</span>
            </button>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <span className="auth-tenant-count">Multi-Tenant Platform</span>
              <ThemeToggle />
            </div>
          </footer>
        </section>

        {/* RIGHT PANEL: Authentication Form */}
        <main className="auth-form-panel">
          <div className="auth-form-container">
            {/* Mobile Branding Header */}
            <div className="auth-mobile-brand">
              <div className="auth-brand-logo" style={{ width: 40, height: 40 }}>
                <TerminalIcon size={22} />
              </div>
              <div className="auth-brand-text">
                <h1 style={{ fontSize: '1.3rem' }}>OmniPOS Cloud</h1>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '0.75rem' }}>
              <ThemeToggle />
            </div>

            <div className="auth-card">
              {/* Segmented Mode Tabs */}
              <nav className="auth-tabs-wrapper" aria-label="Authentication portal selection">
                <NavLink
                  to="/app/login"
                  className={({ isActive }) =>
                    isActive || activeTab === 'tenant'
                      ? 'auth-tab-link active'
                      : 'auth-tab-link'
                  }
                >
                  <StoreIcon size={18} />
                  <span>Store Terminal</span>
                </NavLink>

                <NavLink
                  to="/admin/login"
                  className={({ isActive }) =>
                    isActive || activeTab === 'admin'
                      ? 'auth-tab-link active'
                      : 'auth-tab-link'
                  }
                >
                  <ShieldIcon size={18} />
                  <span>Platform Admin</span>
                </NavLink>
              </nav>

              <div className="auth-header">
                <h2>
                  {activeTab === 'tenant' ? (
                    <>
                      <StoreIcon size={24} style={{ color: '#2dd4bf' }} />
                      <span>{title || 'Store Login'}</span>
                    </>
                  ) : (
                    <>
                      <LockIcon size={24} style={{ color: '#f3ae56' }} />
                      <span>{title || 'Platform Admin'}</span>
                    </>
                  )}
                </h2>
                <p>
                  {subtitle ||
                    (activeTab === 'tenant'
                      ? 'Sign in to access your store terminal, inventory, and shift register.'
                      : 'Administrative access for system configuration and tenant provisioning.')}
                </p>
              </div>

              {children}
            </div>
          </div>
        </main>
      </div>

      {/* SYSTEM HEALTH POPUP MODAL */}
      {showHealthModal && (
        <div className="auth-modal-backdrop" onClick={() => setShowHealthModal(false)}>
          <div className="auth-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="auth-modal-head">
              <h3>
                <ActivityIcon size={20} style={{ color: '#2dd4bf' }} />
                <span>Microservice Fleet Health</span>
              </h3>
              <button
                type="button"
                className="auth-modal-close"
                onClick={() => setShowHealthModal(false)}
                aria-label="Close health dialog"
              >
                <XIcon size={18} />
              </button>
            </div>

            <div className="auth-health-list">
              {healthItems.length === 0 ? (
                <div style={{ color: '#94a3b8', padding: '1rem', textAlign: 'center' }}>
                  Checking cluster health...
                </div>
              ) : (
                healthItems.map((item) => (
                  <div className="auth-health-row" key={item.label}>
                    <div className="auth-health-name">
                      <span
                        className="pulse-dot"
                        style={{
                          background: item.status === 'ok' ? '#10b981' : '#ef4444',
                          boxShadow: 'none',
                        }}
                      />
                      <span>{item.label}</span>
                    </div>
                    <div className="auth-health-meta">
                      <span style={{ color: item.status === 'ok' ? '#6ee7b7' : '#fca5a5' }}>
                        {item.status.toUpperCase()}
                      </span>
                      <span className="auth-latency-pill">
                        {item.latency !== null ? `${item.latency} ms` : 'offline'}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
              <button
                type="button"
                className="auth-quick-pill"
                onClick={onRefreshHealth}
                disabled={isCheckingHealth}
                style={{ padding: '0.5rem 1rem' }}
              >
                <RefreshCwIcon
                  size={14}
                  className={isCheckingHealth ? 'spinner-icon' : ''}
                />
                <span>{isCheckingHealth ? 'Probing...' : 'Refresh Cluster'}</span>
              </button>
              <button
                type="button"
                className="auth-quick-pill"
                onClick={() => setShowHealthModal(false)}
                style={{ background: '#2dd4bf', color: '#091319', fontWeight: 600 }}
              >
                <CheckCircleIcon size={14} />
                <span>Dismiss</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
