import { useEffect, useState, useMemo } from 'react'
import { getReportSummary, getDailySales } from '../api/reportApi'
import { TenantNav } from '../components/TenantNav'
import '../styles/reports.css'

export function TenantReportsPage() {
  const [summary, setSummary] = useState(null)
  const [daily, setDaily] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [dateRange, setDateRange] = useState('ALL')

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const [s, d] = await Promise.all([getReportSummary(), getDailySales()])
      setSummary(s)
      setDaily(Array.isArray(d) ? d : [])
    } catch (err) {
      console.error(err)
      setError(err.response?.data?.message || 'Failed to load reports')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  /* ── Computed ────────────────────────────────────────── */
  const avgOrderValue = useMemo(() => {
    if (!summary || !summary.total_orders || summary.total_orders === 0) return 0
    return Number(summary.total_sales || 0) / summary.total_orders
  }, [summary])

  const filteredDaily = useMemo(() => {
    if (dateRange === 'ALL') return daily
    const now = new Date()
    const days = dateRange === '7D' ? 7 : dateRange === '14D' ? 14 : 30
    const cutoff = new Date(now.getTime() - days * 24 * 60 * 60 * 1000)
    return daily.filter((r) => new Date(r.date) >= cutoff)
  }, [daily, dateRange])

  const chartMax = useMemo(() => {
    if (filteredDaily.length === 0) return 1
    return Math.max(...filteredDaily.map((r) => Number(r.total_sales || 0)), 1)
  }, [filteredDaily])

  /* ── CSV Export ──────────────────────────────────────── */
  const handleExportCSV = () => {
    if (filteredDaily.length === 0) return
    const header = 'Date,Orders,Items,Sales\n'
    const rows = filteredDaily
      .map((r) => `${r.date},${r.total_orders},${r.total_items},${Number(r.total_sales).toFixed(2)}`)
      .join('\n')
    const blob = new Blob([header + rows], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `sales-report-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const DATE_TABS = [
    { key: 'ALL', label: 'All Time' },
    { key: '30D', label: 'Last 30 Days' },
    { key: '14D', label: 'Last 14 Days' },
    { key: '7D',  label: 'Last 7 Days' },
  ]

  return (
    <div className="reports-shell">
      {/* ─── HEADER ──────────────────────────────────────── */}
      <div className="reports-header-card">
        <div className="reports-header-top">
          <div className="reports-title-group">
            <h2>📊 Sales Reports</h2>
            <p>Aggregated sales performance from the CQRS read model.</p>
          </div>
          <div className="reports-actions-toolbar">
            <button className="btn-report-refresh" onClick={load} disabled={loading}>
              {loading ? '⟳ Loading…' : '↻ Refresh'}
            </button>
            <button className="btn-report-export" onClick={handleExportCSV} disabled={filteredDaily.length === 0}>
              📥 Export CSV
            </button>
          </div>
        </div>
        <TenantNav />
      </div>

      {/* ─── LOADING / ERROR ─────────────────────────────── */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '3rem 0', color: 'var(--text-muted)' }}>Loading reports…</div>
      ) : error ? (
        <div style={{ padding: '1rem 1.25rem', background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 12, color: '#ef4444', fontSize: '0.9rem' }}>
          {error}
        </div>
      ) : (
        <>
          {/* ─── KPI METRICS ─────────────────────────────── */}
          <div className="reports-kpi-grid">
            <div className="reports-kpi-card green">
              <div className="reports-kpi-icon">💰</div>
              <div className="reports-kpi-content">
                <span className="reports-kpi-label">Total Revenue</span>
                <span className="reports-kpi-value currency">${Number(summary?.total_sales || 0).toFixed(2)}</span>
              </div>
            </div>

            <div className="reports-kpi-card blue">
              <div className="reports-kpi-icon">🧾</div>
              <div className="reports-kpi-content">
                <span className="reports-kpi-label">Total Orders</span>
                <span className="reports-kpi-value">{summary?.total_orders || 0}</span>
              </div>
            </div>

            <div className="reports-kpi-card teal">
              <div className="reports-kpi-icon">📅</div>
              <div className="reports-kpi-content">
                <span className="reports-kpi-label">Days Tracked</span>
                <span className="reports-kpi-value">{summary?.days || 0}</span>
              </div>
            </div>

            <div className="reports-kpi-card purple">
              <div className="reports-kpi-icon">📈</div>
              <div className="reports-kpi-content">
                <span className="reports-kpi-label">Avg. Order Value</span>
                <span className="reports-kpi-value currency">${avgOrderValue.toFixed(2)}</span>
              </div>
            </div>
          </div>

          {/* ─── DATE RANGE FILTER ───────────────────────── */}
          <div className="reports-date-bar">
            <div className="date-range-tabs">
              {DATE_TABS.map((t) => (
                <button
                  key={t.key}
                  className={`date-tab-btn ${dateRange === t.key ? 'active' : ''}`}
                  onClick={() => setDateRange(t.key)}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)', fontWeight: 500 }}>
              Showing {filteredDaily.length} day{filteredDaily.length !== 1 ? 's' : ''}
            </span>
          </div>

          {/* ─── BAR CHART ───────────────────────────────── */}
          {filteredDaily.length > 0 && (
            <div className="reports-chart-card">
              <h3>📉 Daily Revenue Overview</h3>
              <div className="bar-chart-container">
                {filteredDaily.map((row, i) => {
                  const val = Number(row.total_sales || 0)
                  const pct = (val / chartMax) * 100
                  return (
                    <div className="bar-col" key={row.id || i} title={`${new Date(row.date).toLocaleDateString()}: $${val.toFixed(2)}`}>
                      <div className="bar-fill" style={{ height: `${Math.max(pct, 2)}%` }} />
                    </div>
                  )
                })}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.5rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                <span>{filteredDaily.length > 0 ? new Date(filteredDaily[0].date).toLocaleDateString() : ''}</span>
                <span>{filteredDaily.length > 1 ? new Date(filteredDaily[filteredDaily.length - 1].date).toLocaleDateString() : ''}</span>
              </div>
            </div>
          )}

          {/* ─── DAILY SALES TABLE ───────────────────────── */}
          <div className="reports-table-card">
            <h3>🗓️ Daily Sales Breakdown</h3>
            {filteredDaily.length === 0 ? (
              <div style={{ padding: '2.5rem 1rem', textAlign: 'center' }}>
                <p style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}>📭</p>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.95rem' }}>
                  No sales recorded yet. Complete a POS checkout to populate reports.
                </p>
              </div>
            ) : (
              <div className="reports-table-wrap">
                <table className="reports-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Orders</th>
                      <th>Items Sold</th>
                      <th style={{ textAlign: 'right' }}>Revenue</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredDaily.map((row) => (
                      <tr key={row.id}>
                        <td style={{ fontWeight: 600 }}>{new Date(row.date).toLocaleDateString()}</td>
                        <td>{row.total_orders}</td>
                        <td>{row.total_items}</td>
                        <td style={{ textAlign: 'right' }}>
                          <span className="sales-amount">${Number(row.total_sales).toFixed(2)}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
