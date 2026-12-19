import { useEffect, useState, useMemo, useCallback } from 'react'
import {
  getRestockOrders,
  createRestockOrder,
  dispatchRestockOrder,
  receiveRestockOrder,
  cancelRestockOrder,
} from '../api/restockApi'
import { initiatePayment, verifyPayment } from '../api/paymentApi'
import { getProductSearchIndex } from '../api/catalogApi'
import { TenantNav } from '../components/TenantNav'
import '../styles/restock.css'

/* ── Inline toast instead of alert() ─────────────────────────────── */
function Toast({ message, type = 'success', onClose }) {
  useEffect(() => {
    const t = setTimeout(onClose, 4500)
    return () => clearTimeout(t)
  }, [onClose])

  return (
    <div className={`restock-toast ${type}`}>
      <span>{message}</span>
      <button className="restock-toast-close" onClick={onClose}>×</button>
    </div>
  )
}

/* ── Confirm dialog instead of confirm() ─────────────────────────── */
function ConfirmDialog({ title, message, icon, iconType = 'warning', confirmLabel, confirmColor, onConfirm, onCancel }) {
  return (
    <div className="restock-modal-backdrop" onClick={onCancel}>
      <div className="restock-modal-content confirm-dialog-content" onClick={(e) => e.stopPropagation()}>
        <div className={`confirm-dialog-icon ${iconType}`}>{icon}</div>
        <div>
          <h3 style={{ fontSize: '1.2rem', fontWeight: 700, margin: '0 0 0.4rem' }}>{title}</h3>
          <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', margin: 0 }}>{message}</p>
        </div>
        <div className="restock-modal-footer" style={{ justifyContent: 'center' }}>
          <button className="btn-modal-cancel" onClick={onCancel}>Cancel</button>
          <button className="btn-modal-submit" style={{ background: confirmColor || '#16a34a' }} onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  )
}

/* ── Status badge ─────────────────────────────────────────────────── */
function StatusBadge({ status }) {
  const map = {
    RECEIVED:   { cls: 'received',   label: 'Received' },
    DISPATCHED: { cls: 'dispatched', label: 'In-Transit' },
    REQUESTED:  { cls: 'requested',  label: 'Requested' },
    CANCELLED:  { cls: 'cancelled',  label: 'Cancelled' },
  }
  const info = map[status] || { cls: '', label: status }
  return (
    <span className={`badge-status ${info.cls}`}>
      <span className="badge-dot" />
      {info.label}
    </span>
  )
}

/* ── Payment badge ────────────────────────────────────────────────── */
function PaymentBadge({ status, gateway }) {
  if (status === 'PAID') {
    return (
      <span className="badge-pay paid">
        <span className="badge-dot" style={{ width: 6, height: 6, borderRadius: '50%', background: '#22c55e' }} />
        PAID {gateway ? `(${gateway})` : ''}
      </span>
    )
  }
  return (
    <span className="badge-pay unpaid">
      <span className="badge-dot" style={{ width: 6, height: 6, borderRadius: '50%', background: '#f59e0b' }} />
      UNPAID
    </span>
  )
}

/* ══════════════════════════════════════════════════════════════════
   MAIN PAGE
   ══════════════════════════════════════════════════════════════════ */
export function TenantRestockPage() {
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedOrder, setSelectedOrder] = useState(null)
  const [showCreateModal, setShowCreateModal] = useState(false)

  // Toast state
  const [toast, setToast] = useState(null)
  const showToast = useCallback((message, type = 'success') => setToast({ message, type }), [])
  const clearToast = useCallback(() => setToast(null), [])

  // Confirm dialog state
  const [confirmDialog, setConfirmDialog] = useState(null)

  // Restock Supplier Payment States
  const [payingOrder, setPayingOrder] = useState(null)
  const [payGateway, setPayGateway] = useState('STRIPE')
  const [isProcessingPayment, setIsProcessingPayment] = useState(false)

  // Catalog products for order creation
  const [catalogProducts, setCatalogProducts] = useState([])
  const [selectedProductId, setSelectedProductId] = useState('')
  const [quantity, setQuantity] = useState(50)
  const [warehouseName, setWarehouseName] = useState('Central Distribution Hub')
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [actionLoadingId, setActionLoadingId] = useState(null)

  const fetchOrders = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await getRestockOrders({
        status: statusFilter === 'ALL' ? undefined : statusFilter,
      })
      setOrders(Array.isArray(data) ? data : [])
    } catch (err) {
      console.error('Failed to load restock orders', err)
      setError(err.response?.data?.message || 'Failed to fetch restock orders')
    } finally {
      setLoading(false)
    }
  }, [statusFilter])

  const fetchProducts = useCallback(async () => {
    try {
      const res = await getProductSearchIndex()
      setCatalogProducts(Array.isArray(res) ? res : [])
      if (res && res.length > 0) {
        setSelectedProductId((prev) => prev || res[0].id)
      }
    } catch (err) {
      console.error('Failed to load catalog products', err)
    }
  }, [])

  useEffect(() => {
    fetchOrders()
  }, [fetchOrders])

  useEffect(() => {
    fetchProducts()
  }, [fetchProducts])

  /* ── Computed ────────────────────────────────────────────── */
  const filteredOrders = useMemo(() => {
    if (!searchTerm.trim()) return orders
    const term = searchTerm.toLowerCase().trim()
    return orders.filter((o) => {
      const numMatch = o.order_number?.toLowerCase().includes(term)
      const itemMatch = o.items?.some((i) => i.product_name?.toLowerCase().includes(term))
      const warehouseMatch = o.warehouse_name?.toLowerCase().includes(term)
      return numMatch || itemMatch || warehouseMatch
    })
  }, [orders, searchTerm])

  const kpis = useMemo(() => {
    const totalCount = orders.length
    const requestedCount = orders.filter((o) => o.status === 'REQUESTED').length
    const dispatchedCount = orders.filter((o) => o.status === 'DISPATCHED').length
    const receivedCount = orders.filter((o) => o.status === 'RECEIVED').length
    const totalUnitsReplenished = orders
      .filter((o) => o.status === 'RECEIVED')
      .reduce((sum, o) => sum + Number(o.total_items || 0), 0)
    return { totalCount, requestedCount, dispatchedCount, receivedCount, totalUnitsReplenished }
  }, [orders])

  /* ── Handlers (replace alert/confirm with toast & dialog) ── */
  const handleCreateOrder = async (e) => {
    e.preventDefault()
    if (!selectedProductId || quantity <= 0) {
      showToast('Please select a product and enter a valid quantity', 'error')
      return
    }

    setSubmitting(true)
    try {
      await createRestockOrder({
        warehouse_name: warehouseName,
        notes,
        items: [
          {
            product_id: Number(selectedProductId),
            quantity: Number(quantity),
          },
        ],
      })
      showToast('Restock order submitted to warehouse successfully!')
      setShowCreateModal(false)
      setNotes('')
      setQuantity(50)
      await fetchOrders()
    } catch (err) {
      console.error(err)
      showToast(err.response?.data?.message || 'Failed to submit restock order', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDispatch = async (orderId) => {
    setActionLoadingId(orderId)
    try {
      await dispatchRestockOrder(orderId)
      showToast(`Order #${orderId} marked as DISPATCHED (In-Transit from warehouse).`)
      await fetchOrders()
    } catch (err) {
      console.error(err)
      showToast(err.response?.data?.message || 'Failed to dispatch order', 'error')
    } finally {
      setActionLoadingId(null)
    }
  }

  const handleReceive = (orderId) => {
    setConfirmDialog({
      title: 'Confirm Shipment Receipt',
      message: 'This will instantly increase shelf inventory for all items in this order.',
      icon: '📥',
      iconType: 'success',
      confirmLabel: 'Confirm Receipt',
      confirmColor: '#16a34a',
      onConfirm: async () => {
        setConfirmDialog(null)
        setActionLoadingId(orderId)
        try {
          const res = await receiveRestockOrder(orderId)
          showToast(`Order #${orderId} marked as RECEIVED! Store stock has been replenished.`)
          if (selectedOrder?.id === orderId) {
            setSelectedOrder(res)
          }
          await fetchOrders()
        } catch (err) {
          console.error(err)
          showToast(err.response?.data?.message || 'Failed to receive order', 'error')
        } finally {
          setActionLoadingId(null)
        }
      },
      onCancel: () => setConfirmDialog(null),
    })
  }

  const handleCancel = (orderId) => {
    setConfirmDialog({
      title: 'Cancel Purchase Order?',
      message: `Are you sure you want to cancel Purchase Order #${orderId}? This cannot be undone.`,
      icon: '⚠️',
      iconType: 'danger',
      confirmLabel: 'Yes, Cancel Order',
      confirmColor: '#ef4444',
      onConfirm: async () => {
        setConfirmDialog(null)
        setActionLoadingId(orderId)
        try {
          await cancelRestockOrder(orderId)
          showToast(`Order #${orderId} has been cancelled.`, 'info')
          await fetchOrders()
        } catch (err) {
          console.error(err)
          showToast(err.response?.data?.message || 'Failed to cancel order', 'error')
        } finally {
          setActionLoadingId(null)
        }
      },
      onCancel: () => setConfirmDialog(null),
    })
  }

  const handleConfirmWarehousePayment = async () => {
    if (!payingOrder) return
    setIsProcessingPayment(true)
    try {
      const cost = Number(payingOrder.total_cost || 0)
      const currency = payGateway === 'STRIPE' ? 'USD' : 'BDT'

      const initRes = await initiatePayment({
        purpose: 'RESTOCK_ORDER',
        restock_order_id: payingOrder.id,
        reference_id: String(payingOrder.id),
        method: payGateway,
        gateway: payGateway,
        amount: cost > 0 ? cost : 100,
        currency,
        warehouse_name: payingOrder.warehouse_name,
        notes: `Supplier restock payment for ${payingOrder.order_number}`,
        idempotency_key: `restock_${payingOrder.id}_${Date.now()}`,
      })

      let finalPayment = initRes
      if (initRes.status !== 'SUCCESS') {
        finalPayment = await verifyPayment({
          payment_id: initRes.id,
          gateway: payGateway,
          gateway_ref: initRes.gateway_ref,
          verification_data: { tran_id: initRes.gateway_ref, val_id: `VAL_RESTOCK_${Date.now()}` },
        })
      }

      showToast(`Restock Order ${payingOrder.order_number} paid via ${payGateway}! Receipt: ${finalPayment.receipt_number || `REC-${finalPayment.id}`}`)
      setPayingOrder(null)
      await fetchOrders()
    } catch (err) {
      console.error(err)
      showToast(err.response?.data?.message || 'Failed to process warehouse payment', 'error')
    } finally {
      setIsProcessingPayment(false)
    }
  }

  const STATUS_TABS = ['ALL', 'REQUESTED', 'DISPATCHED', 'RECEIVED', 'CANCELLED']
  const STATUS_LABELS = { ALL: 'All Orders', REQUESTED: 'Requested', DISPATCHED: 'In-Transit', RECEIVED: 'Received', CANCELLED: 'Cancelled' }

  /* ══════════════════════════════════════════════════════════════
     RENDER
     ══════════════════════════════════════════════════════════════ */
  return (
    <div className="restock-shell">
      {/* ─── HEADER CARD ─────────────────────────────────────── */}
      <div className="restock-header-card">
        <div className="restock-header-top">
          <div className="restock-title-group">
            <h2>📦 Warehouse Restock &amp; Purchase Orders</h2>
            <p>Replenish store inventory directly from distribution centers before stock-outs happen.</p>
          </div>
          <div className="restock-actions-toolbar">
            <button className="btn-refresh" onClick={fetchOrders} disabled={loading}>
              {loading ? '⟳ Refreshing…' : '↻ Refresh'}
            </button>
            <button className="btn-new-order" onClick={() => setShowCreateModal(true)}>
              + New Restock Order
            </button>
          </div>
        </div>
        <TenantNav />
      </div>

      {/* ─── TOAST NOTIFICATIONS ─────────────────────────────── */}
      {toast && <Toast message={toast.message} type={toast.type} onClose={clearToast} />}

      {/* ─── KPI METRICS ─────────────────────────────────────── */}
      <div className="restock-kpi-grid">
        <div className="restock-kpi-card green">
          <div className="restock-kpi-icon">📊</div>
          <div className="restock-kpi-content">
            <span className="restock-kpi-label">Replenished Units</span>
            <span className="restock-kpi-value">{kpis.totalUnitsReplenished.toLocaleString()}</span>
          </div>
        </div>

        <div className="restock-kpi-card amber">
          <div className="restock-kpi-icon">⏳</div>
          <div className="restock-kpi-content">
            <span className="restock-kpi-label">Pending Warehouse</span>
            <span className="restock-kpi-value">{kpis.requestedCount}</span>
          </div>
        </div>

        <div className="restock-kpi-card blue">
          <div className="restock-kpi-icon">🚚</div>
          <div className="restock-kpi-content">
            <span className="restock-kpi-label">In-Transit / Shipped</span>
            <span className="restock-kpi-value">{kpis.dispatchedCount}</span>
          </div>
        </div>

        <div className="restock-kpi-card purple">
          <div className="restock-kpi-icon">✅</div>
          <div className="restock-kpi-content">
            <span className="restock-kpi-label">Received Orders</span>
            <span className="restock-kpi-value">{kpis.receivedCount}</span>
          </div>
        </div>
      </div>

      {/* ─── FILTER / SEARCH TOOLBAR ─────────────────────────── */}
      <div className="restock-filter-bar">
        <div className="restock-filter-tabs">
          {STATUS_TABS.map((st) => (
            <button
              key={st}
              className={`filter-tab-btn ${statusFilter === st ? 'active' : ''}`}
              onClick={() => setStatusFilter(st)}
            >
              {STATUS_LABELS[st]}
            </button>
          ))}
        </div>

        <div className="restock-search-box">
          <span style={{ color: 'var(--text-muted)', fontSize: '0.95rem' }}>🔍</span>
          <input
            type="text"
            placeholder="Search by PO #, Product, Warehouse..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      {/* ─── ORDERS TABLE ────────────────────────────────────── */}
      <div className="restock-table-card">
        {loading ? (
          <p style={{ padding: '2.5rem 0', textAlign: 'center', color: 'var(--text-muted)' }}>Loading restock purchase orders...</p>
        ) : error ? (
          <div className="restock-toast error" style={{ animation: 'none' }}>{error}</div>
        ) : filteredOrders.length === 0 ? (
          <div style={{ padding: '3rem 1rem', textAlign: 'center' }}>
            <p style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}>📭</p>
            <p style={{ fontSize: '1rem', color: 'var(--text-muted)', margin: '0 0 1.25rem' }}>No restock orders found.</p>
            <button className="btn-new-order" onClick={() => setShowCreateModal(true)}>
              + Place Restock Order
            </button>
          </div>
        ) : (
          <div className="restock-table-wrap">
            <table className="restock-table">
              <thead>
                <tr>
                  <th>PO Number</th>
                  <th>Warehouse</th>
                  <th>Status</th>
                  <th>Products Requested</th>
                  <th style={{ textAlign: 'center' }}>Total Units</th>
                  <th style={{ textAlign: 'right' }}>Total Cost</th>
                  <th style={{ textAlign: 'center' }}>Payment</th>
                  <th>Date Requested</th>
                  <th style={{ textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.map((o) => (
                  <tr key={o.id}>
                    <td><span className="po-number">{o.order_number}</span></td>
                    <td><span className="warehouse-name">🏭 {o.warehouse_name}</span></td>
                    <td><StatusBadge status={o.status} /></td>
                    <td>
                      <span className="items-cell">
                        {o.items?.map((i) => `${i.product_name} (${i.quantity})`).join(', ') || '—'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'center', fontWeight: 700 }}>{o.total_items}</td>
                    <td className="cost-cell">${Number(o.total_cost || 0).toFixed(2)}</td>
                    <td style={{ textAlign: 'center' }}>
                      <PaymentBadge status={o.payment_status} gateway={o.payment_gateway} />
                    </td>
                    <td style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                      {new Date(o.created_at).toLocaleDateString()}
                    </td>
                    <td>
                      <div className="restock-actions-cell">
                        {o.payment_status !== 'PAID' && o.status !== 'CANCELLED' && (
                          <button
                            className="btn-action-pay"
                            onClick={() => setPayingOrder(o)}
                            title="Pay warehouse supplier invoice via Stripe or SSLCOMMERZ"
                          >
                            💳 Pay
                          </button>
                        )}
                        {o.status === 'REQUESTED' && (
                          <>
                            <button
                              className="btn-action-dispatch"
                              onClick={() => handleDispatch(o.id)}
                              disabled={actionLoadingId === o.id}
                              title="Simulate warehouse dispatching shipment"
                            >
                              🚚 Dispatch
                            </button>
                            <button
                              className="btn-action-cancel"
                              onClick={() => handleCancel(o.id)}
                              disabled={actionLoadingId === o.id}
                            >
                              Cancel
                            </button>
                          </>
                        )}
                        {o.status === 'DISPATCHED' && (
                          <button
                            className="btn-action-receive"
                            onClick={() => handleReceive(o.id)}
                            disabled={actionLoadingId === o.id}
                            title="Confirm arrival and replenish stock"
                          >
                            📥 Receive
                          </button>
                        )}
                        <button
                          className="btn-action-details"
                          onClick={() => setSelectedOrder(o)}
                        >
                          Details
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ─── DETAILS MODAL ───────────────────────────────────── */}
      {selectedOrder && (
        <div className="restock-modal-backdrop" onClick={() => setSelectedOrder(null)}>
          <div className="restock-modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="restock-modal-header">
              <div>
                <h3>{selectedOrder.order_number}</h3>
                <p>🏭 Warehouse: {selectedOrder.warehouse_name}</p>
              </div>
              <StatusBadge status={selectedOrder.status} />
            </div>

            <div className="restock-modal-summary-box">
              <table style={{ width: '100%', fontSize: '0.88rem', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ textAlign: 'left', color: 'var(--text-muted)', fontSize: '0.78rem' }}>
                    <th style={{ paddingBottom: '0.5rem' }}>Product</th>
                    <th style={{ paddingBottom: '0.5rem' }}>SKU</th>
                    <th style={{ paddingBottom: '0.5rem', textAlign: 'right' }}>Quantity</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedOrder.items?.map((item) => (
                    <tr key={item.id} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ padding: '0.5rem 0', fontWeight: 600 }}>{item.product_name}</td>
                      <td style={{ padding: '0.5rem 0', color: 'var(--text-muted)', fontFamily: 'monospace', fontSize: '0.84rem' }}>{item.sku || '—'}</td>
                      <td style={{ padding: '0.5rem 0', textAlign: 'right', fontWeight: 700, color: '#16a34a' }}>+{item.quantity} units</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {selectedOrder.notes && (
              <div style={{ background: 'var(--bg-main)', border: '1px solid var(--border)', borderRadius: 10, padding: '0.7rem 0.9rem', fontSize: '0.86rem', color: 'var(--text-muted)' }}>
                <strong style={{ color: 'var(--text-main)' }}>Notes:</strong> {selectedOrder.notes}
              </div>
            )}

            <div className="restock-modal-footer" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                {selectedOrder.received_at
                  ? `Replenished on ${new Date(selectedOrder.received_at).toLocaleString()}`
                  : `Created on ${new Date(selectedOrder.created_at).toLocaleString()}`}
              </span>
              <button className="btn-modal-submit" onClick={() => setSelectedOrder(null)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* ─── CREATE ORDER MODAL ──────────────────────────────── */}
      {showCreateModal && (
        <div className="restock-modal-backdrop" onClick={() => setShowCreateModal(false)}>
          <div className="restock-modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="restock-modal-header">
              <div>
                <h3>📋 Create Warehouse Restock Order</h3>
                <p>Submit a Purchase Order to central warehouse to replenish low or out-of-stock products.</p>
              </div>
            </div>

            <form onSubmit={handleCreateOrder} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="restock-form-group">
                <label>Target Product</label>
                <select value={selectedProductId} onChange={(e) => setSelectedProductId(e.target.value)} required>
                  {catalogProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (Current Stock: {p.stock_quantity})
                    </option>
                  ))}
                </select>
              </div>

              <div className="restock-form-group">
                <label>Restock Quantity (Units)</label>
                <input
                  type="number"
                  min="1"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  required
                />
              </div>

              <div className="restock-form-group">
                <label>Distribution Warehouse</label>
                <select value={warehouseName} onChange={(e) => setWarehouseName(e.target.value)}>
                  <option value="Central Distribution Hub">Central Distribution Hub</option>
                  <option value="Regional North Warehouse">Regional North Warehouse</option>
                  <option value="Regional South Logistics">Regional South Logistics</option>
                </select>
              </div>

              <div className="restock-form-group">
                <label>Order Notes</label>
                <input
                  type="text"
                  placeholder="e.g., Urgent restock for weekend promo"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <div className="restock-modal-footer">
                <button type="button" className="btn-modal-cancel" onClick={() => setShowCreateModal(false)}>Cancel</button>
                <button type="submit" className="btn-modal-submit" disabled={submitting}>
                  {submitting ? 'Submitting...' : '✓ Submit to Warehouse'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── PAY WAREHOUSE SUPPLIER MODAL ────────────────────── */}
      {payingOrder && (
        <div className="restock-modal-backdrop">
          <div className="restock-modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="restock-modal-header">
              <div>
                <h3>💳 Pay Warehouse Invoice</h3>
                <p>Settle supplier restock purchase order for <strong>{payingOrder.order_number}</strong></p>
              </div>
            </div>

            <div className="restock-modal-summary-box">
              <div className="restock-summary-row">
                <span>Warehouse</span>
                <strong>{payingOrder.warehouse_name}</strong>
              </div>
              <div className="restock-summary-row">
                <span>Total Units</span>
                <strong>{payingOrder.total_items} items</strong>
              </div>
              <div className="restock-summary-row total">
                <span>Invoice Total</span>
                <strong>${Number(payingOrder.total_cost || 0).toFixed(2)}</strong>
              </div>
            </div>

            <div className="restock-form-group">
              <label>Select Payment Gateway</label>
              <select value={payGateway} onChange={(e) => setPayGateway(e.target.value)} style={{ fontWeight: 600 }}>
                <option value="STRIPE">🌎 Stripe (International Cards / Apple Pay / USD)</option>
                <option value="SSLCOMMERZ">🇧🇩 SSLCOMMERZ (bKash / Nagad / Local Cards / BDT)</option>
              </select>
            </div>

            {payGateway === 'STRIPE' && (
              <div className="restock-gateway-info stripe">
                ✓ Corporate Card &amp; B2B Wire settlement via Stripe PaymentIntents in USD.
              </div>
            )}
            {payGateway === 'SSLCOMMERZ' && (
              <div className="restock-gateway-info sslcommerz">
                ✓ Bangladesh local banking, bKash, &amp; Nagad verified via SSLCOMMERZ IPN in BDT.
              </div>
            )}

            <div className="restock-modal-footer">
              <button className="btn-modal-cancel" onClick={() => setPayingOrder(null)} disabled={isProcessingPayment}>Cancel</button>
              <button className="btn-modal-submit" onClick={handleConfirmWarehousePayment} disabled={isProcessingPayment}>
                {isProcessingPayment ? 'Processing Settlement...' : `✓ Settle $${Number(payingOrder.total_cost || 0).toFixed(2)}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── CONFIRM DIALOG ──────────────────────────────────── */}
      {confirmDialog && <ConfirmDialog {...confirmDialog} />}
    </div>
  )
}
