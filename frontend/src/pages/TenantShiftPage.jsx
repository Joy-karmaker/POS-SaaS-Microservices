import { useEffect, useState, useCallback, useMemo } from 'react'
import { TenantNav } from '../components/TenantNav'
import { useShift } from '../hooks/useShift'
import { useStores } from '../hooks/useStores'
import '../styles/shift.css'

/* ── Toast ────────────────────────────────────────────────────── */
function Toast({ message, type = 'success', onClose }) {
  useEffect(() => {
    const t = setTimeout(onClose, 4500)
    return () => clearTimeout(t)
  }, [onClose])
  return (
    <div className={`shift-toast ${type}`}>
      <span>{message}</span>
      <button className="shift-toast-close" onClick={onClose}>×</button>
    </div>
  )
}

/* ── Elapsed time helper ──────────────────────────────────────── */
function useElapsed(openedAt) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!openedAt) return
    setNow(Date.now())
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [openedAt])

  if (!openedAt) return null
  const ms = now - new Date(openedAt).getTime()
  if (ms < 0) return '0s'
  const h = Math.floor(ms / 3600000)
  const m = Math.floor((ms % 3600000) / 60000)
  const s = Math.floor((ms % 60000) / 1000)
  if (h > 0) return `${h}h ${m}m ${s}s`
  if (m > 0) return `${m}m ${s}s`
  return `${s}s`
}

/* ══════════════════════════════════════════════════════════════
   MAIN PAGE
   ══════════════════════════════════════════════════════════════ */
export function TenantShiftPage() {
  const { stores, storeError, isLoadingStores } = useStores({ enabled: true })
  const {
    selectedStoreId, setSelectedStoreId,
    openingBalance, setOpeningBalance,
    closingBalance, setClosingBalance,
    currentShift,
    shiftError,
    isLoadingCurrent,
    isOpeningShift, isClosingShift,
    canOpenShift, canCloseShift,
    openCurrentShift, closeCurrentShift,
    refreshCurrentShift,
  } = useShift()

  const [toast, setToast] = useState(null)
  const showToast = useCallback((msg, type = 'success') => setToast({ message: msg, type }), [])
  const clearToast = useCallback(() => setToast(null), [])

  const elapsed = useElapsed(currentShift?.status === 'OPEN' ? currentShift.opened_at : null)

  // Auto-select first store
  useEffect(() => {
    const currentId = String(selectedStoreId ?? '').trim()
    if (currentId === '' && stores.length > 0) {
      setSelectedStoreId(stores[0].id)
    }
  }, [selectedStoreId, setSelectedStoreId, stores])

  // Show errors from hooks as toasts
  const combinedError = storeError || shiftError
  const errorToast = useMemo(() => (combinedError ? { message: combinedError, type: 'error' } : null), [combinedError])

  /* ── Handlers ───────────────────────────────────────── */
  async function handleOpenShift(e) {
    e.preventDefault()
    const opened = await openCurrentShift()
    if (opened) {
      showToast(`Shift opened for store! Opening balance: $${Number(openingBalance || 0).toFixed(2)}`)
      await refreshCurrentShift()
    }
  }

  async function handleCloseShift(e) {
    e.preventDefault()
    const closed = await closeCurrentShift()
    if (closed) {
      showToast(`Shift closed successfully. Closing balance: $${Number(closingBalance || 0).toFixed(2)}`, 'info')
      await refreshCurrentShift()
    }
  }

  const isStoreSelected = String(selectedStoreId ?? '').trim() !== ''
  const isShiftOpen = currentShift?.status === 'OPEN'

  /* ── Find current store name ────────────────────────── */
  const currentStoreName = useMemo(() => {
    if (!selectedStoreId) return null
    const s = stores.find((st) => String(st.id) === String(selectedStoreId))
    return s ? s.name : null
  }, [stores, selectedStoreId])

  return (
    <div className="shift-shell">
      {/* ─── HEADER ──────────────────────────────────────── */}
      <div className="shift-header-card">
        <div className="shift-header-top">
          <div className="shift-title-group">
            <h2>⏱️ Shift Management</h2>
            <p>Open and close cashier shifts per store for POS drawer reconciliation.</p>
          </div>
          {currentShift && (
            <div className={`shift-badge ${isShiftOpen ? 'open' : 'closed'}`}>
              <span className="shift-badge-dot" />
              {isShiftOpen ? 'Shift Active' : 'Shift Closed'}
            </div>
          )}
        </div>
        <TenantNav />
      </div>

      {/* ─── TOAST ───────────────────────────────────────── */}
      {toast && <Toast message={toast.message} type={toast.type} onClose={clearToast} />}
      {!toast && errorToast && <Toast message={errorToast.message} type={errorToast.type} onClose={() => {}} />}

      {/* ─── ACTION CARDS ────────────────────────────────── */}
      <div className="shift-content-grid">
        {/* LEFT: OPEN SHIFT */}
        <div className="shift-action-card open-card">
          <div className="shift-card-header">
            <div className="shift-card-icon">🟢</div>
            <div>
              <h3>Open New Shift</h3>
              <p>Start a new cashier shift for a store branch.</p>
            </div>
          </div>

          <form className="shift-form" onSubmit={handleOpenShift}>
            <div className="shift-form-group">
              <label htmlFor="shiftStore">Store Branch</label>
              <select
                id="shiftStore"
                value={selectedStoreId}
                onChange={(e) => setSelectedStoreId(e.target.value)}
                disabled={isLoadingStores}
              >
                <option value="">Select a store</option>
                {stores.map((store) => (
                  <option key={store.id} value={store.id}>
                    {store.name} ({store.code})
                  </option>
                ))}
              </select>
            </div>

            <div className="shift-form-group">
              <label htmlFor="openingBalance">Opening Balance (Optional)</label>
              <input
                id="openingBalance"
                type="number"
                min="0"
                step="0.01"
                placeholder="e.g. 500.00"
                value={openingBalance}
                onChange={(e) => setOpeningBalance(e.target.value)}
              />
            </div>

            <button type="submit" className="btn-open-shift" disabled={!canOpenShift}>
              {isOpeningShift ? '⟳ Opening Shift...' : '▶ Open Shift'}
            </button>
          </form>
        </div>

        {/* RIGHT: CLOSE SHIFT */}
        <div className="shift-action-card close-card">
          <div className="shift-card-header">
            <div className="shift-card-icon">🔴</div>
            <div>
              <h3>Close Active Shift</h3>
              <p>End the current shift and record drawer balance.</p>
            </div>
          </div>

          <form className="shift-form" onSubmit={handleCloseShift}>
            <div className="shift-form-group">
              <label htmlFor="closingBalance">Closing Balance (Optional)</label>
              <input
                id="closingBalance"
                type="number"
                min="0"
                step="0.01"
                placeholder="e.g. 1250.00"
                value={closingBalance}
                onChange={(e) => setClosingBalance(e.target.value)}
              />
            </div>

            {isShiftOpen && elapsed && (
              <div className="shift-duration-bar">
                <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>⏱️ Duration</span>
                <div className="shift-duration-track">
                  <div className="shift-duration-fill" style={{ width: '100%' }} />
                </div>
                <span className="shift-duration-label">{elapsed}</span>
              </div>
            )}

            <button type="submit" className="btn-close-shift" disabled={!canCloseShift}>
              {isClosingShift ? '⟳ Closing Shift...' : '⏹ Close Shift'}
            </button>
          </form>
        </div>
      </div>

      {/* ─── CURRENT SHIFT STATUS ────────────────────────── */}
      <div className="shift-status-card">
        <div className="shift-status-header">
          <h3>📋 Current Shift Status</h3>
          <button className="btn-shift-refresh" onClick={() => refreshCurrentShift()}>
            ↻ Refresh
          </button>
        </div>

        {isLoadingStores ? (
          <div className="shift-empty-state">
            <span className="shift-empty-icon">⏳</span>
            <span className="shift-empty-text">Loading stores...</span>
          </div>
        ) : !isLoadingStores && stores.length === 0 ? (
          <div className="shift-empty-state">
            <span className="shift-empty-icon">🏪</span>
            <span className="shift-empty-text">No stores found. Create a store first from the Stores page.</span>
          </div>
        ) : !isStoreSelected ? (
          <div className="shift-empty-state">
            <span className="shift-empty-icon">👆</span>
            <span className="shift-empty-text">Select a store above to enable shift actions.</span>
          </div>
        ) : isLoadingCurrent ? (
          <div className="shift-empty-state">
            <span className="shift-empty-icon">⟳</span>
            <span className="shift-empty-text">Checking current shift...</span>
          </div>
        ) : currentShift ? (
          <div className="shift-info-grid">
            <div className="shift-info-item">
              <span className="shift-info-label">Shift ID</span>
              <span className="shift-info-value id">#{currentShift.id}</span>
            </div>
            <div className="shift-info-item">
              <span className="shift-info-label">Store</span>
              <span className="shift-info-value">{currentStoreName || `ID: ${currentShift.store_id}`}</span>
            </div>
            <div className="shift-info-item">
              <span className="shift-info-label">Status</span>
              <span className="shift-info-value">
                <span className={`shift-badge ${isShiftOpen ? 'open' : 'closed'}`} style={{ fontSize: '0.82rem' }}>
                  <span className="shift-badge-dot" />
                  {currentShift.status}
                </span>
              </span>
            </div>
            <div className="shift-info-item">
              <span className="shift-info-label">Opened At</span>
              <span className="shift-info-value" style={{ fontSize: '0.88rem' }}>
                {currentShift.opened_at ? new Date(currentShift.opened_at).toLocaleString() : '—'}
              </span>
            </div>
            <div className="shift-info-item">
              <span className="shift-info-label">Opening Balance</span>
              <span className="shift-info-value money">
                ${Number(currentShift.opening_balance || 0).toFixed(2)}
              </span>
            </div>
            <div className="shift-info-item">
              <span className="shift-info-label">Closing Balance</span>
              <span className="shift-info-value money">
                {currentShift.closing_balance != null
                  ? `$${Number(currentShift.closing_balance).toFixed(2)}`
                  : '—'}
              </span>
            </div>
          </div>
        ) : (
          <div className="shift-empty-state">
            <span className="shift-empty-icon">🕐</span>
            <span className="shift-empty-text">No active shift for the selected store. Open a new shift to begin cashier operations.</span>
          </div>
        )}
      </div>
    </div>
  )
}
