import { useEffect, useRef, useState } from 'react'
import { io } from 'socket.io-client'
import {
  getAnalyticsSummary,
  getForecastList,
  recalculateAnalytics,
  seedSimulationSales,
} from '../api/analyticsApi'
import { createRestockOrder } from '../api/restockApi'
import { HealthCard } from '../components/HealthCard'
import {
  ActivityIcon,
  AlertCircleIcon,
  AlertTriangleIcon,
  CheckCircleIcon,
  CheckIcon,
  FlameIcon,
  PackageIcon,
  RefreshCwIcon,
  TrendingUpIcon,
  WarehouseIcon,
  XIcon,
  ZapIcon,
} from '../components/Icons'
import { TenantNav } from '../components/TenantNav'
import { ThemeToggle } from '../components/ThemeToggle'
import { useServiceHealth } from '../hooks/useServiceHealth'
import '../styles/dashboard.css'

export function TenantDashboardPage() {
  const { healthItems, isCheckingHealth, refreshHealth } = useServiceHealth()
  const [summary, setSummary] = useState({ outOfStock: 0, criticalRisk: 0, lowRisk: 0, stable: 0 })
  const [topProduct, setTopProduct] = useState(null)
  const [forecastProducts, setForecastProducts] = useState([])
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(5)
  const [meta, setMeta] = useState({ total: 0, totalPages: 1 })
  const [loading, setLoading] = useState(true)
  const [seeding, setSeeding] = useState(false)
  const [recalculating, setRecalculating] = useState(false)
  const [seedCount, setSeedCount] = useState(1000)
  const [socketConnected, setSocketConnected] = useState(false)
  const [riskFilter, setRiskFilter] = useState('all') // 'all' | 'out' | 'critical' | 'low' | 'stable'
  const [showHealth, setShowHealth] = useState(false)

  // Non-blocking in-app toast
  const [toast, setToast] = useState(null)

  const showToast = (type, message) => {
    setToast({ type, message })
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev))
    }, 4500)
  }

  // 1-Click Warehouse Restock modal states
  const [restockProduct, setRestockProduct] = useState(null)
  const [restockQty, setRestockQty] = useState(50)
  const [restockWarehouse, setRestockWarehouse] = useState('Central Distribution Hub')
  const [restockNotes, setRestockNotes] = useState('')
  const [isSubmittingRestock, setIsSubmittingRestock] = useState(false)

  const handleOpenRestock = (p) => {
    setRestockProduct(p)
    const suggested = Math.max(25, Math.ceil(Number(p.sales_velocity || 0) * 14))
    setRestockQty(suggested)
    setRestockNotes(`Auto-replenishment order from Stock-out Forecast: current stock was ${p.stock_quantity}`)
  }

  const handleConfirmRestock = async (e) => {
    e.preventDefault()
    if (!restockProduct || restockQty <= 0) return
    setIsSubmittingRestock(true)
    try {
      await createRestockOrder({
        warehouse_name: restockWarehouse,
        notes: restockNotes || `Urgent restock for ${restockProduct.name}`,
        items: [{ product_id: restockProduct.id, quantity: Number(restockQty) }],
      })
      showToast(
        'success',
        `Restock order for ${restockQty} units of "${restockProduct.name}" submitted to ${restockWarehouse}! Track shipment in the Restock tab.`
      )
      setRestockProduct(null)
    } catch (err) {
      console.error(err)
      showToast('error', err.response?.data?.message || 'Failed to submit restock order')
    } finally {
      setIsSubmittingRestock(false)
    }
  }

  // Fetch initial analytics summary
  const fetchSummary = async () => {
    try {
      const res = await getAnalyticsSummary()
      if (res) {
        setSummary(res.summary || { outOfStock: 0, criticalRisk: 0, lowRisk: 0, stable: 0 })
        setTopProduct(res.topProduct || null)
      }
    } catch (err) {
      console.error('Failed to load analytics summary', err)
    }
  }

  // Fetch paginated forecast products
  const fetchForecast = async () => {
    setLoading(true)
    try {
      const res = await getForecastList({ page, limit })
      if (res && res.data) {
        setForecastProducts(res.data)
        setMeta(res.meta || { total: res.data.length, totalPages: 1 })
      }
    } catch (err) {
      console.error('Failed to load forecast list', err)
    } finally {
      setLoading(false)
    }
  }

  const fetchSummaryRef = useRef(fetchSummary)
  const fetchForecastRef = useRef(fetchForecast)
  fetchSummaryRef.current = fetchSummary
  fetchForecastRef.current = fetchForecast

  // Initial load
  useEffect(() => {
    fetchSummary()
  }, [])

  // Load forecast when page or limit changes
  useEffect(() => {
    fetchForecast()
  }, [page, limit])

  // Real-time updates via WebSockets
  useEffect(() => {
    const socket = io(window.location.origin, {
      path: '/catalog/socket.io',
      transports: ['websocket'],
      upgrade: false,
      withCredentials: true,
    })

    socket.on('connect', () => {
      setSocketConnected(true)
    })

    socket.on('connect_error', (err) => {
      console.warn('Real-time analytics connection failed:', err.message)
      setSocketConnected(false)
    })

    socket.on('disconnect', () => {
      setSocketConnected(false)
    })

    socket.on('stock_updated', () => {
      fetchSummaryRef.current()
      fetchForecastRef.current()
    })

    socket.on('product_updated', () => {
      fetchSummaryRef.current()
      fetchForecastRef.current()
    })

    return () => {
      socket.disconnect()
    }
  }, [])

  // Handlers
  const handleSeedSales = async (e) => {
    e.preventDefault()
    setSeeding(true)
    try {
      const res = await seedSimulationSales(seedCount)
      showToast('success', res.message || `Successfully simulated ${seedCount.toLocaleString()} sales transactions!`)
      fetchSummaryRef.current()
      fetchForecastRef.current()
    } catch (err) {
      console.error(err)
      showToast('error', 'Failed to seed simulation sales data')
    } finally {
      setSeeding(false)
    }
  }

  const handleRecalculate = async () => {
    setRecalculating(true)
    try {
      const res = await recalculateAnalytics()
      showToast('success', res.message || 'Inventory velocity & forecasting models recalculated!')
      fetchSummaryRef.current()
      fetchForecastRef.current()
    } catch (err) {
      console.error(err)
      showToast('error', 'Failed to recalculate forecasts')
    } finally {
      setRecalculating(false)
    }
  }

  // Calculate product risk level
  const getProductRisk = (p) => {
    if (p.stock_quantity === 0) return 'out'
    if (!p.stock_out_date || parseFloat(p.sales_velocity) === 0) return 'stable'
    const date = new Date(p.stock_out_date)
    const now = new Date()
    const diffDays = Math.ceil((date.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
    if (diffDays <= 3) return 'critical'
    if (diffDays <= 7) return 'low'
    return 'stable'
  }

  // Filter products locally if a filter pill is active
  const displayedProducts = forecastProducts.filter((p) => {
    if (riskFilter === 'all') return true
    return getProductRisk(p) === riskFilter
  })

  // Format stock-out dates beautifully
  const renderStockOutBadge = (product) => {
    if (product.stock_quantity === 0) {
      return (
        <span className="dash-risk-tag out">
          <AlertCircleIcon size={14} />
          <span>OUT OF STOCK</span>
        </span>
      )
    }

    if (!product.stock_out_date || parseFloat(product.sales_velocity) === 0) {
      return (
        <span className="dash-risk-tag zero-sales">
          <span>Stable (No Recent Sales)</span>
        </span>
      )
    }

    const date = new Date(product.stock_out_date)
    const now = new Date()
    const diffDays = Math.ceil((date.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))

    if (diffDays <= 0) {
      return (
        <span className="dash-risk-tag out">
          <AlertCircleIcon size={14} />
          <span>Stocks out today</span>
        </span>
      )
    }
    if (diffDays === 1) {
      return (
        <span className="dash-risk-tag critical">
          <AlertTriangleIcon size={14} />
          <span>Stocks out tomorrow</span>
        </span>
      )
    }
    if (diffDays <= 3) {
      return (
        <span className="dash-risk-tag critical">
          <AlertTriangleIcon size={14} />
          <span>Stocks out in {diffDays} days</span>
        </span>
      )
    }
    if (diffDays <= 7) {
      return (
        <span className="dash-risk-tag low">
          <ZapIcon size={14} />
          <span>Stocks out in {diffDays} days</span>
        </span>
      )
    }

    return (
      <span className="dash-risk-tag stable">
        <CheckIcon size={14} />
        <span>{date.toLocaleDateString()} ({diffDays}d)</span>
      </span>
    )
  }

  return (
    <div className="dash-shell">
      {/* Toast Notification */}
      {toast && (
        <div className={`dash-toast ${toast.type}`}>
          {toast.type === 'success' ? (
            <CheckCircleIcon size={18} />
          ) : (
            <AlertCircleIcon size={18} />
          )}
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

      {/* DASHBOARD HEADER & WORKSPACE NAVIGATION */}
      <section className="dash-header-card">
        <div className="dash-header-top">
          <div className="dash-title-group">
            <h2>
              <TrendingUpIcon size={26} style={{ color: '#2d807d' }} />
              <span>Inventory Analytics &amp; Forecasting</span>
            </h2>
            <p>
              <span>Predictive inventory velocity engine. Avoid stock-outs before they happen.</span>
              <span className={`dash-telemetry-badge ${socketConnected ? '' : 'disconnected'}`}>
                <span className="pulse-dot" style={{ background: socketConnected ? '#10b981' : '#ef4444' }} />
                <span>{socketConnected ? 'Live Socket Sync' : 'Socket Reconnecting'}</span>
              </span>
            </p>
          </div>

          <div className="dash-actions-toolbar">
            <ThemeToggle />
            <button
              type="button"
              className="dash-page-btn"
              onClick={() => setShowHealth(!showHealth)}
              title="Toggle Live Cluster Health Panel"
            >
              <ActivityIcon size={16} />
              <span>{showHealth ? 'Hide Health' : 'Live Health'}</span>
            </button>

            <button
              type="button"
              className="dash-btn-recalc"
              disabled={recalculating}
              onClick={handleRecalculate}
            >
              <RefreshCwIcon size={16} className={recalculating ? 'spinner-icon' : ''} />
              <span>{recalculating ? 'Recalculating Models...' : 'Force Recalculate'}</span>
            </button>
          </div>
        </div>

        {/* Tenant Navigation Tabs */}
        <TenantNav />
      </section>

      {/* Optional Collapsible Service Health Panel */}
      {showHealth && (
        <section style={{ animation: 'dash-fade-in 0.25s ease-out' }}>
          <HealthCard
            healthItems={healthItems}
            isCheckingHealth={isCheckingHealth}
            onRefresh={refreshHealth}
            title="Cluster Service Health"
          />
        </section>
      )}

      {/* KPI METRICS CARDS */}
      <section className="dash-kpi-grid">
        {/* Out of Stock Card */}
        <div className="dash-kpi-card out-of-stock">
          <div className="dash-kpi-icon-wrap">
            <AlertCircleIcon size={24} />
          </div>
          <div className="dash-kpi-body">
            <div className="dash-kpi-value">{summary.outOfStock}</div>
            <div className="dash-kpi-title">Out of Stock</div>
            <div className="dash-kpi-subtext">Immediate restock required</div>
          </div>
        </div>

        {/* Critical Risk Card (< 3 Days) */}
        <div className="dash-kpi-card critical-risk">
          <div className="dash-kpi-icon-wrap">
            <AlertTriangleIcon size={24} />
          </div>
          <div className="dash-kpi-body">
            <div className="dash-kpi-value">{summary.criticalRisk}</div>
            <div className="dash-kpi-title">Critical Risk (&lt;3 Days)</div>
            <div className="dash-kpi-subtext">Depletion imminent</div>
          </div>
        </div>

        {/* Low Risk Card (3–7 Days) */}
        <div className="dash-kpi-card low-risk">
          <div className="dash-kpi-icon-wrap">
            <ZapIcon size={24} />
          </div>
          <div className="dash-kpi-body">
            <div className="dash-kpi-value">{summary.lowRisk}</div>
            <div className="dash-kpi-title">Low Risk (3–7 Days)</div>
            <div className="dash-kpi-subtext">Monitor replenishment</div>
          </div>
        </div>

        {/* Healthy & Stable Card (> 7 Days) */}
        <div className="dash-kpi-card healthy-stable">
          <div className="dash-kpi-icon-wrap">
            <CheckCircleIcon size={24} />
          </div>
          <div className="dash-kpi-body">
            <div className="dash-kpi-value">{summary.stable}</div>
            <div className="dash-kpi-title">Healthy &amp; Stable</div>
            <div className="dash-kpi-subtext">Sufficient buffer</div>
          </div>
        </div>
      </section>

      {/* SPOTLIGHT & SIMULATOR ROW */}
      <section className="dash-spotlight-row">
        {/* Top Product Velocity Spotlight */}
        <article className="dash-spotlight-card">
          <div className="dash-spotlight-head">
            <span className="dash-spotlight-badge">
              <FlameIcon size={14} />
              <span>Highest Sales Velocity</span>
            </span>
            <span style={{ fontSize: '0.8rem', color: '#64748b', fontFamily: 'JetBrains Mono' }}>
              30-Day Rolling Buffer
            </span>
          </div>

          {topProduct ? (
            <div className="dash-spotlight-info">
              <div>
                <div className="dash-spotlight-name">{topProduct.name}</div>
                <div style={{ fontSize: '0.82rem', color: '#64748b', marginTop: '0.2rem' }}>
                  SKU: <span className="dash-sku-pill">{topProduct.sku || 'N/A'}</span> • Current Stock: <strong>{topProduct.stock_quantity ?? 0} units</strong>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                <div className="dash-spotlight-rate">
                  <span className="dash-spotlight-rate-num">{topProduct.sales_velocity}</span>
                  <span className="dash-spotlight-rate-label">units / day</span>
                </div>
                <button
                  type="button"
                  className="dash-btn-restock-action"
                  style={{ background: '#2d807d' }}
                  onClick={() => handleOpenRestock(topProduct)}
                >
                  <PackageIcon size={14} />
                  <span>Restock</span>
                </button>
              </div>
            </div>
          ) : (
            <div style={{ padding: '1rem 0', color: '#64748b', fontSize: '0.9rem' }}>
              No sales activity recorded yet. Run a simulation or process transactions at the POS to calculate velocity.
            </div>
          )}
        </article>

        {/* Historical Sales Simulator */}
        <article className="dash-simulator-card">
          <div className="dash-simulator-header">
            <h3>
              <ZapIcon size={18} style={{ color: '#0f766e' }} />
              <span>Sales History Simulator</span>
            </h3>
            <p>
              Generate historical transaction volume over 30 days to stress test velocity forecasting.
            </p>
          </div>

          <form className="dash-simulator-form" onSubmit={handleSeedSales}>
            <select
              className="dash-simulator-select"
              value={seedCount}
              onChange={(e) => setSeedCount(Number(e.target.value))}
            >
              <option value={100}>100 transactions (Light)</option>
              <option value={500}>500 transactions (Standard)</option>
              <option value={1000}>1,000 transactions (Production scale)</option>
              <option value={2500}>2,500 transactions (Stress test)</option>
            </select>

            <button
              type="submit"
              className="dash-simulator-btn"
              disabled={seeding}
            >
              <RefreshCwIcon size={15} className={seeding ? 'spinner-icon' : ''} />
              <span>{seeding ? 'Simulating...' : `Simulate ${seedCount.toLocaleString()} Sales`}</span>
            </button>
          </form>
        </article>
      </section>

      {/* STOCK-OUT FORECASTING DATA TABLE */}
      <section className="dash-table-card">
        <div className="dash-table-header">
          <div className="dash-table-title">
            <h3>
              <PackageIcon size={20} style={{ color: '#2d807d' }} />
              <span>Stock-out Date Predictions</span>
            </h3>
            <p>Algorithmic stock depletion forecasting sorted by replenishment urgency.</p>
          </div>

          {/* Filter Pills */}
          <div className="dash-filter-pills" role="tablist">
            <button
              type="button"
              className={`dash-filter-pill ${riskFilter === 'all' ? 'active' : ''}`}
              onClick={() => setRiskFilter('all')}
            >
              All Items ({forecastProducts.length})
            </button>
            <button
              type="button"
              className={`dash-filter-pill ${riskFilter === 'out' ? 'active' : ''}`}
              onClick={() => setRiskFilter('out')}
            >
              Out of Stock ({summary.outOfStock})
            </button>
            <button
              type="button"
              className={`dash-filter-pill ${riskFilter === 'critical' ? 'active' : ''}`}
              onClick={() => setRiskFilter('critical')}
            >
              Critical ({summary.criticalRisk})
            </button>
            <button
              type="button"
              className={`dash-filter-pill ${riskFilter === 'low' ? 'active' : ''}`}
              onClick={() => setRiskFilter('low')}
            >
              Low Risk ({summary.lowRisk})
            </button>
            <button
              type="button"
              className={`dash-filter-pill ${riskFilter === 'stable' ? 'active' : ''}`}
              onClick={() => setRiskFilter('stable')}
            >
              Stable ({summary.stable})
            </button>
          </div>
        </div>

        {displayedProducts.length === 0 ? (
          <div style={{ padding: '3.5rem 1rem', textAlign: 'center', color: '#64748b' }}>
            <PackageIcon size={36} style={{ color: '#94a3b8', marginBottom: '0.75rem' }} />
            <div style={{ fontWeight: 600, fontSize: '1rem', color: '#334155' }}>
              {forecastProducts.length === 0
                ? 'No products available for forecasting'
                : 'No products match the selected risk filter'}
            </div>
            <p style={{ fontSize: '0.85rem', margin: '0.35rem 0 0' }}>
              {forecastProducts.length === 0
                ? 'Add inventory in the Catalog module or simulate sales above.'
                : 'Try switching the filter pill above to view all inventory items.'}
            </p>
          </div>
        ) : (
          <div className="tenant-table-wrap" style={{ opacity: loading ? 0.6 : 1, transition: 'opacity 0.2s' }}>
            <table className="dash-table">
              <thead>
                <tr>
                  <th>Product Details</th>
                  <th>Category</th>
                  <th style={{ textAlign: 'center' }}>Current Stock</th>
                  <th style={{ textAlign: 'center' }}>Sales Velocity</th>
                  <th style={{ textAlign: 'right' }}>Predicted Stock-out</th>
                  <th style={{ textAlign: 'center' }}>Replenish</th>
                </tr>
              </thead>
              <tbody>
                {displayedProducts.map((p) => {
                  const riskLevel = getProductRisk(p)
                  return (
                    <tr key={p.id}>
                      <td>
                        <strong style={{ color: '#0f172a', fontSize: '0.95rem' }}>{p.name}</strong>
                        <div>
                          <span className="dash-sku-pill">SKU: {p.sku || 'N/A'}</span>
                        </div>
                      </td>
                      <td>
                        <span style={{ color: '#475569', fontWeight: 500 }}>
                          {p.category?.name || <span className="muted">Uncategorized</span>}
                        </span>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <span
                          className={`dash-stock-pill ${
                            p.stock_quantity === 0
                              ? 'out'
                              : p.stock_quantity < 10
                              ? 'low'
                              : 'normal'
                          }`}
                        >
                          {p.stock_quantity}
                        </span>
                      </td>
                      <td style={{ textAlign: 'center', fontFamily: 'JetBrains Mono', fontWeight: 600, color: '#334155' }}>
                        {p.sales_velocity} <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 400 }}>qty/d</span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {renderStockOutBadge(p)}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <button
                          type="button"
                          className="dash-btn-restock-action"
                          style={{
                            background:
                              riskLevel === 'out'
                                ? '#dc2626'
                                : riskLevel === 'critical'
                                ? '#ea580c'
                                : '#16a34a',
                          }}
                          onClick={() => handleOpenRestock(p)}
                          title="Generate replenishment purchase order to central warehouse"
                        >
                          <PackageIcon size={14} />
                          <span>Restock</span>
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>

            {/* Pagination Controls */}
            <div className="dash-pagination-bar">
              <div className="dash-pagination-info">
                Showing {displayedProducts.length} of {meta.total || forecastProducts.length} inventory items
              </div>

              <div className="dash-pagination-controls">
                <button
                  type="button"
                  className="dash-page-btn"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </button>
                <span style={{ fontSize: '0.84rem', color: '#475569', fontWeight: 600, padding: '0 0.4rem' }}>
                  Page {page} of {meta.totalPages || 1}
                </span>
                <button
                  type="button"
                  className="dash-page-btn"
                  disabled={page >= (meta.totalPages || 1)}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </button>

                <select
                  className="dash-limit-select"
                  value={limit}
                  onChange={(e) => {
                    setLimit(Number(e.target.value))
                    setPage(1)
                  }}
                  title="Rows per page"
                >
                  <option value={5}>5 / page</option>
                  <option value={10}>10 / page</option>
                  <option value={20}>20 / page</option>
                </select>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 1-CLICK WAREHOUSE RESTOCK MODAL */}
      {restockProduct && (
        <div className="dash-modal-backdrop" onClick={() => setRestockProduct(null)}>
          <div className="dash-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="dash-modal-head">
              <div>
                <h3>
                  <WarehouseIcon size={20} style={{ color: '#2d807d' }} />
                  <span>Warehouse Restock Order</span>
                </h3>
                <p>Submit replenishment order to central supply chain</p>
              </div>
              <button
                type="button"
                className="dash-modal-close-btn"
                onClick={() => setRestockProduct(null)}
                aria-label="Close restock modal"
              >
                <XIcon size={18} />
              </button>
            </div>

            {/* Product Summary Card */}
            <div className="dash-modal-product-summary">
              <div className="dash-modal-product-name">{restockProduct.name}</div>
              <div className="dash-modal-product-meta">
                <span>SKU: <strong>{restockProduct.sku || 'N/A'}</strong></span>
                <span>•</span>
                <span>Current Stock: <strong style={{ color: restockProduct.stock_quantity === 0 ? '#dc2626' : '#ea580c' }}>{restockProduct.stock_quantity} units</strong></span>
              </div>
              <div style={{ marginTop: '0.4rem', fontSize: '0.8rem', color: '#0f766e', fontWeight: 500 }}>
                💡 Algorithmic Suggestion: 14-day velocity buffer = {Math.max(25, Math.ceil(Number(restockProduct.sales_velocity || 0) * 14))} units
              </div>
            </div>

            <form onSubmit={handleConfirmRestock} style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Restock Quantity (Units):
                </label>
                <input
                  type="number"
                  min="1"
                  className="auth-input"
                  style={{ padding: '0.65rem 0.85rem', color: '#0f172a', background: '#ffffff', borderColor: '#cbd5e1' }}
                  value={restockQty}
                  onChange={(e) => setRestockQty(Math.max(1, Number(e.target.value)))}
                  required
                />
                {/* Quick Add Chips */}
                <div className="dash-quick-qty-chips">
                  <button type="button" className="dash-quick-qty-chip" onClick={() => setRestockQty((q) => q + 10)}>
                    +10
                  </button>
                  <button type="button" className="dash-quick-qty-chip" onClick={() => setRestockQty((q) => q + 25)}>
                    +25
                  </button>
                  <button type="button" className="dash-quick-qty-chip" onClick={() => setRestockQty((q) => q + 50)}>
                    +50
                  </button>
                  <button type="button" className="dash-quick-qty-chip" onClick={() => setRestockQty((q) => q + 100)}>
                    +100
                  </button>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Fulfillment Warehouse:
                </label>
                <select
                  className="dash-simulator-select"
                  style={{ width: '100%' }}
                  value={restockWarehouse}
                  onChange={(e) => setRestockWarehouse(e.target.value)}
                >
                  <option value="Central Distribution Hub">Central Distribution Hub</option>
                  <option value="Regional North Warehouse">Regional North Warehouse</option>
                  <option value="Regional South Logistics">Regional South Logistics</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                  Order Notes (Optional):
                </label>
                <input
                  type="text"
                  className="auth-input"
                  style={{ padding: '0.65rem 0.85rem', color: '#0f172a', background: '#ffffff', borderColor: '#cbd5e1', fontSize: '0.85rem' }}
                  placeholder="e.g. Expedited pallet transfer"
                  value={restockNotes}
                  onChange={(e) => setRestockNotes(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  className="dash-page-btn"
                  onClick={() => setRestockProduct(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingRestock || restockQty <= 0}
                  className="dash-btn-recalc"
                  style={{ background: '#16a34a', borderColor: '#15803d' }}
                >
                  <PackageIcon size={16} />
                  <span>{isSubmittingRestock ? 'Submitting PO...' : `Confirm Order (+${restockQty} Units)`}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
