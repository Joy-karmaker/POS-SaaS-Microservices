import './App.css'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { getHomePathByRole } from './auth/routeUtils'
import { ProtectedRoute } from './components/ProtectedRoute'
import { ShieldIcon, TerminalIcon } from './components/Icons'
import { ThemeToggle } from './components/ThemeToggle'
import { useAuth } from './hooks/useAuth'
import { AdminLoginPage } from './pages/AdminLoginPage'
import { AdminTenantsPage } from './pages/AdminTenantsPage'
import { TenantDashboardPage } from './pages/TenantDashboardPage'
import { TenantLoginPage } from './pages/TenantLoginPage'
import { TenantShiftPage } from './pages/TenantShiftPage'
import { TenantStaffPage } from './pages/TenantStaffPage'
import { TenantStoresPage } from './pages/TenantStoresPage'
import { TenantCatalogPage } from './pages/TenantCatalogPage'
import { TenantPOSPage } from './pages/TenantPOSPage'
import { TenantRestockPage } from './pages/TenantRestockPage'
import { TenantReportsPage } from './pages/TenantReportsPage'

function App() {
  const auth = useAuth()
  const location = useLocation()
  const isPlatformAdmin = auth.user?.role === 'platform_admin'
  const fallbackPath = auth.isAuthenticated
    ? getHomePathByRole(auth.user?.role, auth.tenantProfile)
    : '/app/login'

  const isAuthRoute =
    !auth.isAuthenticated &&
    (location.pathname === '/app/login' ||
      location.pathname === '/admin/login' ||
      location.pathname === '/')

  if (isAuthRoute) {
    return (
      <Routes>
        <Route path="/" element={<Navigate to="/app/login" replace />} />
        <Route path="/admin/login" element={<AdminLoginPage auth={auth} />} />
        <Route path="/app/login" element={<TenantLoginPage auth={auth} />} />
        <Route path="*" element={<Navigate to="/app/login" replace />} />
      </Routes>
    )
  }

  return (
    <div className="app-shell">
      {auth.isAuthenticated ? (
        <header className="modern-topbar" aria-label="Session Navigation Header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: 10,
                background: 'linear-gradient(135deg, #2d807d 0%, #155250 100%)',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {isPlatformAdmin ? <ShieldIcon size={20} /> : <TerminalIcon size={20} />}
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <strong style={{ fontSize: '1.05rem', color: '#0f172a' }}>OmniPOS Cloud</strong>
                <span className="role-chip" style={{ margin: 0 }}>
                  {auth.tenantProfile?.role_name || auth.user?.role}
                </span>
              </div>
              <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '0.1rem' }}>
                {isPlatformAdmin ? (
                  <span>Platform Scope: Superadmin Management</span>
                ) : (
                  <span>
                    Tenant: <strong>{auth.tenantProfile?.tenant_name || 'Store'}</strong> • {auth.tenantProfile?.full_name || auth.user?.username}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <ThemeToggle />
            <button
              type="button"
              onClick={auth.logout}
              className="dash-page-btn"
              style={{
                background: 'rgba(239, 68, 68, 0.08)',
                color: '#dc2626',
                borderColor: 'rgba(239, 68, 68, 0.25)',
                fontWeight: 600,
              }}
            >
              Sign Out
            </button>
          </div>
        </header>
      ) : null}

      <Routes>
        <Route path="/" element={<Navigate to={fallbackPath} replace />} />
        <Route path="/admin/login" element={<AdminLoginPage auth={auth} />} />
        <Route path="/app/login" element={<TenantLoginPage auth={auth} />} />

        <Route
          path="/admin/tenants"
          element={
            <ProtectedRoute
              isLoadingSession={auth.isLoadingSession}
              isAuthenticated={auth.isAuthenticated}
              user={auth.user}
              tenantProfile={auth.tenantProfile}
              allowedRoles={['platform_admin']}
              loginPath="/admin/login"
            >
              <AdminTenantsPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/app/dashboard"
          element={
            <ProtectedRoute
              isLoadingSession={auth.isLoadingSession}
              isAuthenticated={auth.isAuthenticated}
              user={auth.user}
              tenantProfile={auth.tenantProfile}
              allowedRoles={['tenant_admin']}
              allowedBusinessRoles={['admin']}
              loginPath="/app/login"
            >
              <TenantDashboardPage user={auth.user} />
            </ProtectedRoute>
          }
        />

        <Route
          path="/app/stores"
          element={
            <ProtectedRoute
              isLoadingSession={auth.isLoadingSession}
              isAuthenticated={auth.isAuthenticated}
              user={auth.user}
              tenantProfile={auth.tenantProfile}
              allowedRoles={['tenant_admin', 'user']}
              allowedBusinessRoles={['admin', 'manager']}
              loginPath="/app/login"
            >
              <TenantStoresPage user={auth.user} />
            </ProtectedRoute>
          }
        />

        <Route
          path="/app/shift"
          element={
            <ProtectedRoute
              isLoadingSession={auth.isLoadingSession}
              isAuthenticated={auth.isAuthenticated}
              user={auth.user}
              tenantProfile={auth.tenantProfile}
              allowedRoles={['tenant_admin', 'user']}
              allowedBusinessRoles={['admin', 'manager', 'cashier']}
              loginPath="/app/login"
            >
              <TenantShiftPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/app/catalog"
          element={
            <ProtectedRoute
              isLoadingSession={auth.isLoadingSession}
              isAuthenticated={auth.isAuthenticated}
              user={auth.user}
              tenantProfile={auth.tenantProfile}
              allowedRoles={['tenant_admin', 'user']}
              allowedBusinessRoles={['admin', 'manager']}
              loginPath="/app/login"
            >
              <TenantCatalogPage user={auth.user} />
            </ProtectedRoute>
          }
        />

        <Route
          path="/app/pos"
          element={
            <ProtectedRoute
              isLoadingSession={auth.isLoadingSession}
              isAuthenticated={auth.isAuthenticated}
              user={auth.user}
              tenantProfile={auth.tenantProfile}
              allowedRoles={['tenant_admin', 'user']}
              allowedBusinessRoles={['admin', 'manager', 'cashier']}
              loginPath="/app/login"
            >
              <TenantPOSPage user={auth.user} />
            </ProtectedRoute>
          }
        />


        <Route
          path="/app/restock"
          element={
            <ProtectedRoute
              isLoadingSession={auth.isLoadingSession}
              isAuthenticated={auth.isAuthenticated}
              user={auth.user}
              tenantProfile={auth.tenantProfile}
              allowedRoles={['tenant_admin', 'user']}
              allowedBusinessRoles={['admin', 'manager']}
              loginPath="/app/login"
            >
              <TenantRestockPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/app/staff"
          element={
            <ProtectedRoute
              isLoadingSession={auth.isLoadingSession}
              isAuthenticated={auth.isAuthenticated}
              user={auth.user}
              tenantProfile={auth.tenantProfile}
              allowedRoles={['tenant_admin', 'user']}
              allowedBusinessRoles={['admin', 'manager', 'staff']}
              loginPath="/app/login"
            >
              <TenantStaffPage user={auth.user} />
            </ProtectedRoute>
          }
        />

        <Route
          path="/app/reports"
          element={
            <ProtectedRoute
              isLoadingSession={auth.isLoadingSession}
              isAuthenticated={auth.isAuthenticated}
              user={auth.user}
              tenantProfile={auth.tenantProfile}
              allowedRoles={['tenant_admin', 'user']}
              allowedBusinessRoles={['admin', 'manager']}
              loginPath="/app/login"
            >
              <TenantReportsPage />
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<Navigate to={getHomePathByRole(auth.user?.role, auth.tenantProfile)} replace />} />
      </Routes>
    </div>
  )
}

export default App
