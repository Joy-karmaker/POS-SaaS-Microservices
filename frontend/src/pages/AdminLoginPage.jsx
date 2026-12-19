import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { getHomePathByRole } from '../auth/routeUtils'
import { AuthLayout } from '../components/AuthLayout'
import {
  AlertCircleIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  ChevronRightIcon,
  EyeIcon,
  EyeOffIcon,
  KeyIcon,
  LockIcon,
  RefreshCwIcon,
  ShieldIcon,
  SparklesIcon,
  TerminalIcon,
  UserIcon,
} from '../components/Icons'
import { useServiceHealth } from '../hooks/useServiceHealth'

export function AdminLoginPage({ auth }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { healthItems, isCheckingHealth, refreshHealth } = useServiceHealth()

  // Login form state
  const [username, setUsername] = useState('superadmin')
  const [password, setPassword] = useState('password123')
  const [showPassword, setShowPassword] = useState(false)
  const [capsLockActive, setCapsLockActive] = useState(false)

  // Dev bootstrap accordion state
  const [showBootstrap, setShowBootstrap] = useState(false)
  const [bootstrapUsername, setBootstrapUsername] = useState('superadmin')
  const [bootstrapPassword, setBootstrapPassword] = useState('password123')
  const [bootstrapMessage, setBootstrapMessage] = useState('')

  if (auth.isAuthenticated) {
    return <Navigate to={getHomePathByRole(auth.user?.role, auth.tenantProfile)} replace />
  }

  const handleKeyDown = (e) => {
    if (e.getModifierState) {
      setCapsLockActive(e.getModifierState('CapsLock'))
    }
  }

  const handleQuickFill = (user = 'superadmin', pass = 'password123') => {
    auth.clearError()
    setBootstrapMessage('')
    setUsername(user)
    setPassword(pass)
  }

  async function handleLogin(event) {
    event.preventDefault()
    setBootstrapMessage('')
    auth.clearError()

    const user = await auth.login({
      username: username.trim(),
      password,
      allowedRoles: ['platform_admin'],
    })

    if (!user) {
      return
    }

    const requestedPath = location.state?.from
    const nextPath =
      typeof requestedPath === 'string' && requestedPath.startsWith('/admin/')
        ? requestedPath
        : '/admin/tenants'

    await refreshHealth()
    navigate(nextPath, { replace: true })
  }

  async function handleBootstrap(event) {
    event.preventDefault()
    auth.clearError()
    setBootstrapMessage('')

    const created = await auth.createFirstPlatformAdmin({
      username: bootstrapUsername.trim(),
      password: bootstrapPassword,
    })

    if (!created) {
      return
    }

    const user = await auth.login({
      username: bootstrapUsername.trim(),
      password: bootstrapPassword,
      allowedRoles: ['platform_admin'],
    })

    if (user) {
      await refreshHealth()
      navigate('/admin/tenants', { replace: true })
      return
    }

    setBootstrapMessage('Platform admin created. Please sign in with the new credentials.')
  }

  return (
    <AuthLayout
      activeTab="admin"
      title="Platform Admin Console"
      subtitle="Restricted infrastructure portal for tenant provisioning and platform settings."
      healthItems={healthItems}
      isCheckingHealth={isCheckingHealth}
      onRefreshHealth={refreshHealth}
    >
      <form className="auth-form" onSubmit={handleLogin} onKeyDown={handleKeyDown}>
        {/* Error Notification */}
        {auth.authError && (
          <div className="auth-error-banner" role="alert">
            <AlertCircleIcon size={18} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>Sign In Failed</strong>
              <div style={{ marginTop: 2 }}>{auth.authError}</div>
            </div>
          </div>
        )}

        {/* Success Message (from bootstrap if any) */}
        {bootstrapMessage && (
          <div className="auth-success-banner" role="status">
            <CheckCircleIcon size={18} style={{ flexShrink: 0 }} />
            <span>{bootstrapMessage}</span>
          </div>
        )}

        {/* Username */}
        <div className="auth-input-group">
          <label htmlFor="adminUsername">
            <span>Platform Admin Username</span>
            <span className="auth-label-hint">superadmin or super.admin</span>
          </label>
          <div className="auth-input-wrapper">
            <input
              id="adminUsername"
              type="text"
              className="auth-input"
              placeholder="e.g. superadmin"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              autoComplete="username"
            />
            <div className="auth-input-icon">
              <ShieldIcon size={18} />
            </div>
          </div>
        </div>

        {/* Password */}
        <div className="auth-input-group">
          <label htmlFor="adminPassword">
            <span>Master Password</span>
          </label>
          <div className="auth-input-wrapper">
            <input
              id="adminPassword"
              type={showPassword ? 'text' : 'password'}
              className="auth-input"
              placeholder="Enter platform admin password"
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

        {/* Submit Button */}
        <button
          type="submit"
          className="auth-submit-btn"
          disabled={auth.isLoggingIn || !username.trim()}
          style={{
            background: 'linear-gradient(135deg, #1f5c5a 0%, #153e3c 100%)',
          }}
        >
          {auth.isLoggingIn ? (
            <>
              <RefreshCwIcon size={18} className="spinner-icon" />
              <span>Authenticating Admin...</span>
            </>
          ) : (
            <>
              <span>Sign In as Platform Admin</span>
              <ArrowRightIcon size={18} />
            </>
          )}
        </button>

        {/* 1-Click Quick Fill Demo Account */}
        <div className="auth-quick-fill-section">
          <div className="auth-quick-fill-header">
            <span className="auth-quick-fill-title">
              <SparklesIcon size={13} style={{ color: '#f3ae56' }} />
              <span>Quick Fill Demo Admin</span>
            </span>
          </div>
          <div className="auth-quick-pills">
            <button
              type="button"
              className="auth-quick-pill"
              onClick={() => handleQuickFill('superadmin')}
              title="Fill default superadmin credentials"
            >
              <KeyIcon size={14} />
              <span>superadmin</span>
              <span className="role-badge" style={{ color: '#f3ae56' }}>
                platform_admin
              </span>
            </button>
          </div>
        </div>

        {/* Dev Bootstrap Platform Admin Accordion */}
        <div className="auth-bootstrap-card">
          <button
            type="button"
            className="auth-bootstrap-trigger"
            onClick={() => setShowBootstrap(!showBootstrap)}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <TerminalIcon size={16} />
              <span>Local Dev: Bootstrap First Admin</span>
            </span>
            <ChevronRightIcon
              size={16}
              style={{
                transform: showBootstrap ? 'rotate(90deg)' : 'none',
                transition: 'transform 0.2s ease',
              }}
            />
          </button>

          {showBootstrap && (
            <div className="auth-bootstrap-content">
              <p style={{ fontSize: '0.8rem', color: '#94a3b8', margin: '0 0 0.85rem' }}>
                Use this to provision the initial superadmin user in local development if the database is newly seeded.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div className="auth-input-group">
                  <label htmlFor="bootstrapUser" style={{ fontSize: '0.8rem' }}>
                    New Admin Username
                  </label>
                  <input
                    id="bootstrapUser"
                    type="text"
                    className="auth-input"
                    style={{ padding: '0.65rem 0.85rem' }}
                    value={bootstrapUsername}
                    onChange={(e) => setBootstrapUsername(e.target.value)}
                  />
                </div>

                <div className="auth-input-group">
                  <label htmlFor="bootstrapPass" style={{ fontSize: '0.8rem' }}>
                    New Admin Password
                  </label>
                  <input
                    id="bootstrapPass"
                    type="password"
                    className="auth-input"
                    style={{ padding: '0.65rem 0.85rem' }}
                    value={bootstrapPassword}
                    onChange={(e) => setBootstrapPassword(e.target.value)}
                  />
                </div>

                <button
                  type="button"
                  className="auth-submit-btn"
                  onClick={handleBootstrap}
                  disabled={auth.isBootstrapping}
                  style={{
                    padding: '0.65rem 1rem',
                    fontSize: '0.88rem',
                    background: '#f3ae56',
                    color: '#091319',
                    fontWeight: 700,
                  }}
                >
                  {auth.isBootstrapping ? 'Creating...' : 'Create & Login First Admin'}
                </button>
              </div>
            </div>
          )}
        </div>
      </form>
    </AuthLayout>
  )
}
