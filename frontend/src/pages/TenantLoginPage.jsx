import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { getHomePathByRole } from '../auth/routeUtils'
import { AuthLayout } from '../components/AuthLayout'
import {
  AlertCircleIcon,
  ArrowRightIcon,
  EyeIcon,
  EyeOffIcon,
  LockIcon,
  RefreshCwIcon,
  SparklesIcon,
  StoreIcon,
  UserIcon,
} from '../components/Icons'
import { useServiceHealth } from '../hooks/useServiceHealth'

export function TenantLoginPage({ auth }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { healthItems, isCheckingHealth, refreshHealth } = useServiceHealth()

  // Form State
  const [tenantCode, setTenantCode] = useState(() => {
    return localStorage.getItem('pos_saved_tenant') || 'store1'
  })
  const [username, setUsername] = useState('admin')
  const [password, setPassword] = useState('password123')
  const [rememberStore, setRememberStore] = useState(() => {
    return localStorage.getItem('pos_remember_store') === 'true'
  })
  const [showPassword, setShowPassword] = useState(false)
  const [capsLockActive, setCapsLockActive] = useState(false)

  // Redirect if already authenticated
  if (auth.isAuthenticated) {
    return <Navigate to={getHomePathByRole(auth.user?.role, auth.tenantProfile)} replace />
  }

  // Smart input detection: if user types or pastes "mystore.cashier", auto-split into store + user
  const handleTenantChange = (value) => {
    if (value.includes('.')) {
      const parts = value.split('.')
      setTenantCode(parts[0].trim())
      if (parts[1]) setUsername(parts.slice(1).join('.').trim())
    } else {
      setTenantCode(value)
    }
  }

  const handleUsernameChange = (value) => {
    if (value.includes('.')) {
      const parts = value.split('.')
      setTenantCode(parts[0].trim())
      setUsername(parts.slice(1).join('.').trim())
    } else {
      setUsername(value)
    }
  }

  const handleKeyDown = (e) => {
    if (e.getModifierState) {
      setCapsLockActive(e.getModifierState('CapsLock'))
    }
  }

  const handleQuickFill = (store, user, pass = 'password123') => {
    auth.clearError()
    setTenantCode(store)
    setUsername(user)
    setPassword(pass)
  }

  async function handleLogin(event) {
    event.preventDefault()
    auth.clearError()

    const cleanTenant = tenantCode.trim()
    const cleanUser = username.trim()

    // Save or clear remember store
    if (rememberStore && cleanTenant) {
      localStorage.setItem('pos_saved_tenant', cleanTenant)
      localStorage.setItem('pos_remember_store', 'true')
    } else {
      localStorage.removeItem('pos_saved_tenant')
      localStorage.removeItem('pos_remember_store')
    }

    // Construct the actual username payload
    // If the username already includes tenant prefix, use as is; otherwise format as "tenant.user"
    const finalUsername =
      cleanTenant && !cleanUser.includes('.')
        ? `${cleanTenant}.${cleanUser}`
        : cleanUser

    const user = await auth.login({
      username: finalUsername,
      password,
      tenantId: cleanTenant || null,
      allowedRoles: ['tenant_admin', 'user'],
    })

    if (!user) {
      return
    }

    const requestedPath = location.state?.from
    const defaultHome = getHomePathByRole(user.role, auth.tenantProfile)
    const nextPath =
      typeof requestedPath === 'string' && requestedPath.startsWith('/app/')
        ? requestedPath
        : defaultHome.startsWith('/app/')
        ? defaultHome
        : '/app/dashboard'

    await refreshHealth()
    navigate(nextPath, { replace: true })
  }

  return (
    <AuthLayout
      activeTab="tenant"
      title="Store Terminal Login"
      subtitle="Sign in to your retail store terminal, staff shift, and POS catalog."
      healthItems={healthItems}
      isCheckingHealth={isCheckingHealth}
      onRefreshHealth={refreshHealth}
    >
      <form className="auth-form" onSubmit={handleLogin} onKeyDown={handleKeyDown}>
        {/* Error Notification Banner */}
        {auth.authError && (
          <div className="auth-error-banner" role="alert">
            <AlertCircleIcon size={18} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>Sign In Failed</strong>
              <div style={{ marginTop: 2 }}>{auth.authError}</div>
            </div>
          </div>
        )}

        {/* Store / Tenant Code Input */}
        <div className="auth-input-group">
          <label htmlFor="tenantCode">
            <span>Store / Tenant Code</span>
            <span className="auth-label-hint">e.g. store1, megashop</span>
          </label>
          <div className="auth-input-wrapper">
            <input
              id="tenantCode"
              type="text"
              className="auth-input"
              placeholder="e.g. store1"
              value={tenantCode}
              onChange={(e) => handleTenantChange(e.target.value)}
              required
              autoComplete="organization"
            />
            <div className="auth-input-icon">
              <StoreIcon size={18} />
            </div>
          </div>
        </div>

        {/* Staff Username Input */}
        <div className="auth-input-group">
          <label htmlFor="staffUsername">
            <span>Staff Username</span>
            <span className="auth-label-hint">e.g. admin or cashier</span>
          </label>
          <div className="auth-input-wrapper">
            <input
              id="staffUsername"
              type="text"
              className="auth-input"
              placeholder="e.g. admin, cashier"
              value={username}
              onChange={(e) => handleUsernameChange(e.target.value)}
              required
              autoComplete="username"
            />
            <div className="auth-input-icon">
              <UserIcon size={18} />
            </div>
          </div>
        </div>

        {/* Password Input with Visibility Toggle */}
        <div className="auth-input-group">
          <label htmlFor="staffPassword">
            <span>Password</span>
          </label>
          <div className="auth-input-wrapper">
            <input
              id="staffPassword"
              type={showPassword ? 'text' : 'password'}
              className="auth-input"
              placeholder="Enter your terminal password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
            />
            <div className="auth-input-icon">
              <LockIcon size={18} />
            </div>
            <button
              type="button"
              className="auth-password-toggle"
              onClick={() => setShowPassword(!showPassword)}
              title={showPassword ? 'Hide password' : 'Show password'}
              tabIndex={-1}
            >
              {showPassword ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
            </button>
          </div>
          {capsLockActive && (
            <div className="auth-capslock-warning">
              <AlertCircleIcon size={14} />
              <span>Caps Lock is ON</span>
            </div>
          )}
        </div>

        {/* Options Row: Remember Store */}
        <div className="auth-options-row">
          <label className="auth-checkbox-label">
            <input
              type="checkbox"
              checked={rememberStore}
              onChange={(e) => setRememberStore(e.target.checked)}
            />
            <span>Remember store code on this terminal</span>
          </label>
        </div>

        {/* Submit Action */}
        <button
          type="submit"
          className="auth-submit-btn"
          disabled={auth.isLoggingIn || !tenantCode.trim() || !username.trim()}
        >
          {auth.isLoggingIn ? (
            <>
              <RefreshCwIcon size={18} className="spinner-icon" />
              <span>Authenticating Terminal...</span>
            </>
          ) : (
            <>
              <span>Sign In to Store</span>
              <ArrowRightIcon size={18} />
            </>
          )}
        </button>

        {/* 1-Click Quick Fill Demo Accounts */}
        <div className="auth-quick-fill-section">
          <div className="auth-quick-fill-header">
            <span className="auth-quick-fill-title">
              <SparklesIcon size={13} style={{ color: '#2dd4bf' }} />
              <span>1-Click Demo Accounts</span>
            </span>
            <span style={{ fontSize: '0.72rem', color: '#64748b' }}>store1</span>
          </div>
          <div className="auth-quick-pills">
            <button
              type="button"
              className="auth-quick-pill"
              onClick={() => handleQuickFill('store1', 'admin')}
              title="Sign in as Store Owner/Admin"
            >
              <span>👑 Store Admin</span>
              <span className="role-badge">admin</span>
            </button>
            <button
              type="button"
              className="auth-quick-pill"
              onClick={() => handleQuickFill('store1', 'manager')}
              title="Sign in as Store Manager"
            >
              <span>👔 Manager</span>
              <span className="role-badge">manager</span>
            </button>
            <button
              type="button"
              className="auth-quick-pill"
              onClick={() => handleQuickFill('store1', 'cashier')}
              title="Sign in as Cashier (POS & Shift register)"
            >
              <span>💳 Cashier</span>
              <span className="role-badge">cashier</span>
            </button>
          </div>
        </div>
      </form>
    </AuthLayout>
  )
}
