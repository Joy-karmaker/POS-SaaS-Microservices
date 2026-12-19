import { useEffect, useMemo, useState } from 'react'
import { io } from 'socket.io-client'
import {
  addToCart,
  calculatePricing,
  clearCart,
  createCart,
  getCart,
  removeFromCart,
  updateCartItem,
} from '../api/cartApi'
import { getCategories, getProductSearchIndex } from '../api/catalogApi'
import { initiatePayment, verifyPayment } from '../api/paymentApi'
import {
  AlertCircleIcon,
  CheckCircleIcon,
  CheckIcon,
  PackageIcon,
  RefreshCwIcon,
  SparklesIcon,
  StoreIcon,
  TerminalIcon,
  XIcon,
  ZapIcon,
} from '../components/Icons'
import { TenantNav } from '../components/TenantNav'
import { ThemeToggle } from '../components/ThemeToggle'
import { FuzzySearchIndex } from '../utils/FuzzySearchIndex'
import '../styles/dashboard.css'
import '../styles/pos.css'

export function TenantPOSPage({ user }) {
  const [allCategories, setAllCategories] = useState([])
  const [filterCategory, setFilterCategory] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [appliedSearchTerm, setAppliedSearchTerm] = useState('')
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)

  // Cart & Pricing States
  const [cartId, setCartId] = useState(() => localStorage.getItem('pos_cart_id') || '')
  const [cartItems, setCartItems] = useState([])
  const [pricingResult, setPricingResult] = useState(null)
  const [loadingCart, setLoadingCart] = useState(false)
  const [discountPercent, setDiscountPercent] = useState(0)
  const [discountCode, setDiscountCode] = useState('')
  const [tempCode, setTempCode] = useState('')

  // Checkout states
  const [showCheckout, setShowCheckout] = useState(false)
  const [paymentMethod, setPaymentMethod] = useState('CASH')
  const [amountReceived, setAmountReceived] = useState('')
  const [checkoutError, setCheckoutError] = useState('')
  const [receipt, setReceipt] = useState(null)
  const [isProcessingCheckout, setIsProcessingCheckout] = useState(false)
  const [saleSuccessToast, setSaleSuccessToast] = useState(null)

  // Fuzzy Search Trie Index
  const searchIndex = useMemo(() => new FuzzySearchIndex(), [])
  const [indexVersion, setIndexVersion] = useState(0)

  // Load and refresh initial data
  const fetchAllCategories = async () => {
    try {
      const res = await getCategories()
      setAllCategories(Array.isArray(res) ? res : res.data || [])
    } catch (err) {
      console.error('Failed to load categories', err)
    }
  }

  const initializeProductsIndex = async () => {
    setLoading(true)
    try {
      const data = await getProductSearchIndex()
      searchIndex.clear()
      searchIndex.addProducts(data)
      setIndexVersion((v) => v + 1)
    } catch (err) {
      console.error('Failed to load product search index', err)
    } finally {
      setLoading(false)
    }
  }

  // Load Cart Items from backend Redis
  const loadCart = async (cid) => {
    if (!cid) return
    setLoadingCart(true)
    try {
      const items = await getCart(cid)
      setCartItems(items)
      await triggerPricing(cid, items, discountCode, discountPercent)
    } catch (err) {
      console.error('Failed to load cart', err)
    } finally {
      setLoadingCart(false)
    }
  }

  // Trigger Pricing Calculation Microservice
  const triggerPricing = async (cid, items, code, percentage) => {
    if (!items || items.length === 0) {
      setPricingResult(null)
      return
    }
    try {
      const payload = { cartId: cid }
      if (percentage > 0) {
        payload.discountPercentage = parseFloat(percentage)
      } else if (code) {
        payload.discountCode = code
      }
      const res = await calculatePricing(payload)
      setPricingResult(res)
    } catch (err) {
      console.error('Failed to calculate pricing', err)
    }
  }

  // Initialize POS cart and catalog
  useEffect(() => {
    fetchAllCategories()
    initializeProductsIndex()
  }, [])

  useEffect(() => {
    async function initCart() {
      let currentCartId = cartId
      if (!currentCartId) {
        try {
          const res = await createCart()
          currentCartId = res.cartId
          localStorage.setItem('pos_cart_id', currentCartId)
          setCartId(currentCartId)
        } catch (err) {
          console.error('Failed to create new cart session', err)
        }
      }
      if (currentCartId) {
        loadCart(currentCartId)
      }
    }
    initCart()
  }, [cartId])

  // Filter products locally using Fuzzy index
  const computeVisibleProducts = () => {
    let filtered = appliedSearchTerm
      ? searchIndex.search(appliedSearchTerm)
      : Array.from(searchIndex.productsMap.values())

    if (filterCategory) {
      filtered = filtered.filter((p) => p.category_id === Number(filterCategory))
    }
    setProducts(filtered)
  }

  useEffect(() => {
    computeVisibleProducts()
  }, [appliedSearchTerm, filterCategory, indexVersion])

  // Real-time updates via WebSockets
  useEffect(() => {
    const socket = io(window.location.origin, {
      path: '/catalog/socket.io',
      transports: ['websocket'],
      upgrade: false,
      withCredentials: true,
    })

    socket.on('stock_updated', ({ productId, stockQuantity }) => {
      const prod = searchIndex.productsMap.get(productId)
      if (prod) {
        searchIndex.addProduct({ ...prod, stock_quantity: stockQuantity })
        setIndexVersion((v) => v + 1)
      }
    })

    socket.on('product_updated', (updatedProduct) => {
      searchIndex.addProduct(updatedProduct)
      setIndexVersion((v) => v + 1)
    })

    socket.on('product_created', (newP) => {
      searchIndex.addProduct(newP)
      setIndexVersion((v) => v + 1)
    })

    socket.on('product_deleted', (deletedProductId) => {
      searchIndex.removeProduct(deletedProductId)
      setIndexVersion((v) => v + 1)
    })

    return () => {
      socket.disconnect()
    }
  }, [searchIndex])

  // Cart actions handlers
  const handleAddToCart = async (product) => {
    if (product.stock_quantity <= 0) {
      alert(`"${product.name}" is currently out of stock!`)
      return
    }

    const existing = cartItems.find((item) => item.product_id === product.id)
    if (existing && existing.quantity >= product.stock_quantity) {
      alert(`Cannot add more. Only ${product.stock_quantity} units available in stock.`)
      return
    }

    try {
      const updatedCart = await addToCart(cartId, product.id, 1)
      setCartItems(updatedCart)
      await triggerPricing(cartId, updatedCart, discountCode, discountPercent)
    } catch (err) {
      console.error(err)
      alert(err.response?.data?.message || 'Failed to add item to cart')
    }
  }

  const handleUpdateQty = async (productId, currentQty, newQty, maxStock) => {
    if (newQty < 0) return
    if (newQty > maxStock) {
      alert(`Insufficient stock. Only ${maxStock} units available.`)
      return
    }

    try {
      let updatedCart
      if (newQty === 0) {
        updatedCart = await removeFromCart(cartId, productId)
      } else {
        updatedCart = await updateCartItem(cartId, productId, newQty)
      }
      setCartItems(updatedCart)
      await triggerPricing(cartId, updatedCart, discountCode, discountPercent)
    } catch (err) {
      console.error(err)
      alert(err.response?.data?.message || 'Failed to update quantity')
    }
  }

  const handleRemoveItem = async (productId) => {
    try {
      const updatedCart = await removeFromCart(cartId, productId)
      setCartItems(updatedCart)
      await triggerPricing(cartId, updatedCart, discountCode, discountPercent)
    } catch (err) {
      console.error(err)
      alert(err.response?.data?.message || 'Failed to remove item')
    }
  }

  const handleClearCart = async () => {
    if (cartItems.length === 0) return
    if (!confirm('Are you sure you want to clear the shopping cart?')) return
    try {
      await clearCart(cartId)
      setCartItems([])
      setPricingResult(null)
    } catch (err) {
      console.error(err)
      alert('Failed to clear cart')
    }
  }

  // Discounts
  const handleApplyDiscountCode = () => {
    setDiscountPercent(0)
    setDiscountCode(tempCode)
    triggerPricing(cartId, cartItems, tempCode, 0)
  }

  const handlePercentChange = (val) => {
    const num = Math.max(0, Math.min(100, val))
    setDiscountPercent(num)
    setDiscountCode('')
    setTempCode('')
    triggerPricing(cartId, cartItems, '', num)
  }

  // Checkout flows
  const totalToPay = pricingResult?.total || 0
  const changeDue = amountReceived ? parseFloat(amountReceived) - totalToPay : 0

  const handleConfirmCheckout = async () => {
    if (
      paymentMethod === 'CASH' &&
      (isNaN(parseFloat(amountReceived)) || parseFloat(amountReceived) < totalToPay)
    ) {
      setCheckoutError('Amount received must be greater than or equal to the total.')
      return
    }

    setCheckoutError('')
    setIsProcessingCheckout(true)

    try {
      const chosenGateway =
        paymentMethod === 'CASH'
          ? 'CASH'
          : paymentMethod === 'STRIPE' || paymentMethod === 'CARD'
          ? 'STRIPE'
          : 'SSLCOMMERZ'
      const currency = chosenGateway === 'STRIPE' ? 'USD' : 'BDT'

      const initRes = await initiatePayment({
        purpose: 'POS_SALE',
        method: paymentMethod,
        gateway: chosenGateway,
        amount: pricingResult.total,
        currency,
        subtotal: pricingResult.subtotal,
        tax: pricingResult.tax,
        discount: pricingResult.discount,
        total: pricingResult.total,
        items: cartItems.map((item) => ({
          product_id: item.product_id,
          product_name: item.name,
          quantity: item.quantity,
          unit_price: item.price,
        })),
        idempotency_key: crypto.randomUUID(),
      })

      let finalPayment = initRes
      if (initRes.status !== 'SUCCESS') {
        finalPayment = await verifyPayment({
          payment_id: initRes.id,
          gateway: chosenGateway,
          gateway_ref: initRes.gateway_ref,
          verification_data: { tran_id: initRes.gateway_ref, val_id: `VAL_${Date.now()}` },
        })
      }

      const receiptData = {
        paymentId: finalPayment.id,
        receiptNumber:
          finalPayment.receipt_number || `REC-${String(finalPayment.id).padStart(6, '0')}`,
        date: new Date().toLocaleString(),
        items: [...cartItems],
        pricing: { ...pricingResult },
        paymentMethod:
          chosenGateway === 'STRIPE'
            ? 'Stripe Card (USD)'
            : chosenGateway === 'SSLCOMMERZ'
            ? 'SSLCOMMERZ (bKash/BDT)'
            : 'Cash',
        gatewayRef: finalPayment.gateway_ref,
        currency,
        amountReceived: paymentMethod === 'CASH' ? parseFloat(amountReceived) : pricingResult.total,
        changeDue: paymentMethod === 'CASH' ? changeDue : 0,
      }

      await clearCart(cartId)
      const res = await createCart()
      const nextCartId = res.cartId
      localStorage.setItem('pos_cart_id', nextCartId)
      setCartId(nextCartId)
      setCartItems([])
      setPricingResult(null)

      setDiscountCode('')
      setTempCode('')
      setDiscountPercent(0)
      setAmountReceived('')

      setShowCheckout(false)
      setSaleSuccessToast(receiptData)
      setTimeout(() => {
        setSaleSuccessToast((prev) =>
          prev?.receiptNumber === receiptData.receiptNumber ? null : prev
        )
      }, 5000)
    } catch (err) {
      console.error(err)
      setCheckoutError(
        err.response?.data?.message || 'Checkout failed. Please verify stock availability.'
      )
    } finally {
      setIsProcessingCheckout(false)
    }
  }

  const getStockBadge = (stock) => {
    if (stock === 0) return <span className="dash-risk-tag out">Out</span>
    if (stock < 5) return <span className="dash-risk-tag critical">Low ({stock})</span>
    return <span className="dash-risk-tag stable">Stock: {stock}</span>
  }

  return (
    <div className="dash-shell">
      {/* HEADER & TENANT NAV */}
      <section className="dash-header-card">
        <div className="dash-header-top">
          <div className="dash-title-group">
            <h2>
              <TerminalIcon size={26} style={{ color: '#2d807d' }} />
              <span>Cashier Terminal &amp; Point of Sale</span>
            </h2>
            <p>
              <span>Instant barcode scanning, dynamic cart calculations, multi-tender payments.</span>
              <span className="dash-telemetry-badge">
                <span className="pulse-dot" />
                <span>Redis Cart Session Active</span>
              </span>
            </p>
          </div>

          <div className="dash-actions-toolbar">
            <ThemeToggle />
          </div>
        </div>

        <TenantNav />
      </section>

      {/* Instant Checkout Success Notification Banner */}
      {saleSuccessToast && (
        <div
          style={{
            background: 'linear-gradient(135deg, #15803d 0%, #166534 100%)',
            color: '#ffffff',
            borderRadius: 14,
            padding: '1rem 1.35rem',
            boxShadow: '0 8px 20px -4px rgba(21, 128, 61, 0.4)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
            animation: 'dash-fade-in 0.3s ease-out',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: '50%',
                background: 'rgba(255, 255, 255, 0.2)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <CheckIcon size={20} />
            </div>
            <div>
              <strong style={{ fontSize: '1rem' }}>
                Sale {saleSuccessToast.receiptNumber} Completed!
              </strong>
              <div style={{ fontSize: '0.84rem', opacity: 0.9, marginTop: '0.15rem' }}>
                ${Number(saleSuccessToast.pricing?.total || 0).toFixed(2)} settled via{' '}
                {saleSuccessToast.paymentMethod} • Register reset and ready for next sale.
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
            <button
              type="button"
              onClick={() => {
                setReceipt(saleSuccessToast)
                setSaleSuccessToast(null)
              }}
              style={{
                background: '#ffffff',
                color: '#15803d',
                border: 'none',
                borderRadius: 8,
                padding: '0.45rem 0.95rem',
                fontSize: '0.84rem',
                cursor: 'pointer',
                fontWeight: 700,
              }}
            >
              🧾 View Receipt
            </button>
            <button
              type="button"
              onClick={() => setSaleSuccessToast(null)}
              style={{ background: 'none', border: 'none', color: '#ffffff', cursor: 'pointer', padding: '0.35rem' }}
            >
              <XIcon size={16} />
            </button>
          </div>
        </div>
      )}

      {/* POS TERMINAL GRID */}
      <main className="pos-grid">
        {/* Left Side: Product Browsing */}
        <section className="dash-header-card" style={{ padding: '1.5rem' }}>
          <div className="pos-filters">
            <input
              type="text"
              placeholder="Instant search by product name, SKU, or barcode..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') setAppliedSearchTerm(searchTerm)
              }}
              className="pos-search-input"
            />
            <button
              type="button"
              onClick={() => setAppliedSearchTerm(searchTerm)}
              className="dash-btn-recalc"
              style={{ padding: '0.65rem 1.15rem' }}
            >
              Search
            </button>
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="pos-category-select"
            >
              <option value="">All Categories</option>
              {allCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {loading && products.length === 0 ? (
            <p style={{ textAlign: 'center', padding: '4rem 0', color: 'var(--text-muted)' }}>
              Loading product catalog...
            </p>
          ) : products.length === 0 ? (
            <p style={{ textAlign: 'center', padding: '4rem 0', color: 'var(--text-muted)' }}>
              No products found matching filters.
            </p>
          ) : (
            <div className="pos-product-grid">
              {products.map((p) => {
                const velocity = parseFloat(p.sales_velocity) || 0
                return (
                  <div
                    key={p.id}
                    className={`pos-product-card ${p.stock_quantity === 0 ? 'disabled' : ''}`}
                  >
                    <div className="pos-card-img">
                      {p.image_url ? (
                        <img src={p.image_url} alt={p.name} />
                      ) : (
                        <PackageIcon size={28} style={{ opacity: 0.4 }} />
                      )}
                      <div className="pos-card-badge-wrap">{getStockBadge(p.stock_quantity)}</div>
                    </div>
                    <div className="pos-card-body">
                      <div>
                        <div className="pos-card-title">{p.name}</div>
                        <div className="pos-card-sku">SKU: {p.sku || 'N/A'}</div>

                        {velocity > 0 && (
                          <div className="pos-card-velocity">🔥 {velocity} sold/day</div>
                        )}
                      </div>

                      <div className="pos-card-footer">
                        <span className="pos-card-price">${parseFloat(p.price).toFixed(2)}</span>
                        <button
                          type="button"
                          disabled={p.stock_quantity === 0}
                          onClick={() => handleAddToCart(p)}
                          className="pos-add-btn"
                          title="Add item to checkout cart"
                        >
                          + Add
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>

        {/* Right Side: Checkout Cart */}
        <section className="pos-cart-side">
          <div className="pos-cart-header">
            <h3>
              <PackageIcon size={20} style={{ color: '#2d807d' }} />
              <span>Checkout Cart</span>
            </h3>
            <button
              type="button"
              onClick={handleClearCart}
              disabled={cartItems.length === 0}
              className="pos-clear-btn"
            >
              Clear Cart
            </button>
          </div>

          {loadingCart && cartItems.length === 0 ? (
            <p style={{ textAlign: 'center', padding: '4rem 0', color: 'var(--text-muted)' }}>
              Loading active cart...
            </p>
          ) : cartItems.length === 0 ? (
            <div className="pos-empty-cart">
              <PackageIcon size={44} style={{ opacity: 0.4, marginBottom: '0.75rem' }} />
              <p style={{ fontWeight: 600, color: 'var(--text-main)' }}>Your shopping cart is empty.</p>
              <p style={{ fontSize: '0.84rem' }}>Click "+ Add" on items to build the customer's order.</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
              {/* Cart Items List */}
              <div className="pos-cart-items">
                {cartItems.map((item) => {
                  const productInMap = searchIndex.productsMap.get(item.product_id)
                  const maxStock = productInMap ? productInMap.stock_quantity : 99999

                  return (
                    <div key={item.product_id} className="pos-cart-item">
                      <div className="pos-item-info">
                        <strong className="pos-item-name">{item.name}</strong>
                        <span className="pos-item-price">
                          ${parseFloat(item.price).toFixed(2)} each
                        </span>
                      </div>
                      <div className="pos-item-actions">
                        <div className="pos-qty-control">
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateQty(
                                item.product_id,
                                item.quantity,
                                item.quantity - 1,
                                maxStock
                              )
                            }
                            className="pos-qty-btn"
                          >
                            -
                          </button>
                          <span className="pos-qty-value">{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateQty(
                                item.product_id,
                                item.quantity,
                                item.quantity + 1,
                                maxStock
                              )
                            }
                            className="pos-qty-btn"
                          >
                            +
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(item.product_id)}
                          className="pos-delete-item-btn"
                          title="Remove item"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* Pricing & Discounts */}
              <div className="pos-pricing-panel">
                {/* Manual percentage discount */}
                <div className="pos-discount-row">
                  <label>Discount %</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={discountPercent || ''}
                    onChange={(e) =>
                      handlePercentChange(e.target.value ? parseInt(e.target.value, 10) : 0)
                    }
                    className="pos-discount-number-input"
                    placeholder="0"
                  />
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={discountPercent}
                    onChange={(e) => handlePercentChange(parseInt(e.target.value, 10))}
                    className="pos-discount-slider"
                  />
                </div>

                {/* Discount Code */}
                <div className="pos-coupon-row">
                  <input
                    type="text"
                    placeholder="Coupon / Promo code..."
                    value={tempCode}
                    onChange={(e) => setTempCode(e.target.value)}
                    className="pos-coupon-input"
                  />
                  <button
                    type="button"
                    onClick={handleApplyDiscountCode}
                    className="pos-coupon-btn"
                  >
                    Apply
                  </button>
                </div>
                {discountCode && (
                  <div style={{ fontSize: '0.82rem', color: '#16a34a', fontWeight: 600 }}>
                    ✓ Promo Code <strong>{discountCode}</strong> applied
                  </div>
                )}

                {/* Subtotals & Taxes */}
                {pricingResult && (
                  <div className="pos-totals-box">
                    <div className="pos-total-row">
                      <span>Subtotal</span>
                      <span style={{ fontFamily: 'JetBrains Mono' }}>
                        ${pricingResult.subtotal.toFixed(2)}
                      </span>
                    </div>
                    {pricingResult.discount > 0 && (
                      <div className="pos-total-row discount">
                        <span>Discount ({pricingResult.appliedPercentage}%)</span>
                        <span style={{ fontFamily: 'JetBrains Mono' }}>
                          -${pricingResult.discount.toFixed(2)}
                        </span>
                      </div>
                    )}
                    <div className="pos-total-row">
                      <span>VAT (15%)</span>
                      <span style={{ fontFamily: 'JetBrains Mono' }}>
                        ${pricingResult.tax.toFixed(2)}
                      </span>
                    </div>
                    <hr className="pos-total-divider" />
                    <div className="pos-total-row final">
                      <span>Total to Pay</span>
                      <span style={{ fontFamily: 'JetBrains Mono', color: 'var(--primary)', fontSize: '1.3rem' }}>
                        ${pricingResult.total.toFixed(2)}
                      </span>
                    </div>
                  </div>
                )}

                {/* Checkout Trigger */}
                <button
                  type="button"
                  onClick={() => {
                    setShowCheckout(true)
                    setAmountReceived('')
                    setCheckoutError('')
                  }}
                  className="pos-checkout-trigger-btn"
                >
                  <ZapIcon size={18} />
                  <span>Proceed to Payment (${totalToPay.toFixed(2)})</span>
                </button>
              </div>
            </div>
          )}
        </section>
      </main>

      {/* CHECKOUT PAYMENT MODAL */}
      {showCheckout && (
        <div className="pos-modal-overlay" onClick={() => setShowCheckout(false)}>
          <div className="pos-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.25rem', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <ZapIcon size={20} style={{ color: '#2d807d' }} />
                <span>Payment &amp; Tender Settlement</span>
              </h3>
              <button
                type="button"
                className="dash-modal-close-btn"
                onClick={() => setShowCheckout(false)}
              >
                <XIcon size={16} />
              </button>
            </div>

            <div style={{ background: 'rgba(45, 128, 125, 0.08)', borderRadius: 12, padding: '1rem', marginBottom: '1.25rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)', fontWeight: 600 }}>Total Order Due:</span>
              <strong style={{ fontSize: '1.5rem', color: 'var(--primary)', fontFamily: 'JetBrains Mono' }}>
                ${totalToPay.toFixed(2)}
              </strong>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: '0.35rem' }}>
                  Payment Method
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="dash-simulator-select"
                  style={{ width: '100%', padding: '0.75rem', fontWeight: 600 }}
                >
                  <option value="CASH">💵 Cash (Physical In-Store Tender)</option>
                  <option value="STRIPE">💳 Stripe Gateway (Credit/Debit Card / USD)</option>
                  <option value="SSLCOMMERZ">📱 SSLCOMMERZ (bKash / Nagad / BDT)</option>
                </select>
              </div>

              {paymentMethod === 'STRIPE' && (
                <div style={{ background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.25)', borderRadius: 10, padding: '0.85rem', fontSize: '0.84rem', color: '#059669' }}>
                  <strong>💳 Stripe Card Terminal:</strong> Instant tokenized credit card authorization.
                </div>
              )}

              {paymentMethod === 'SSLCOMMERZ' && (
                <div style={{ background: 'rgba(59, 130, 246, 0.1)', border: '1px solid rgba(59, 130, 246, 0.25)', borderRadius: 10, padding: '0.85rem', fontSize: '0.84rem', color: '#2563eb' }}>
                  <strong>📱 SSLCOMMERZ:</strong> Mobile financial service &amp; regional wallet verification.
                </div>
              )}

              {paymentMethod === 'CASH' && (
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: '0.35rem' }}>
                    Amount Tendered / Received ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Enter cash given by customer..."
                    value={amountReceived}
                    onChange={(e) => setAmountReceived(e.target.value)}
                    className="auth-input"
                    style={{ background: 'var(--card-bg)', color: 'var(--text-main)', borderColor: 'var(--border)' }}
                    autoFocus
                  />
                  {amountReceived && !isNaN(parseFloat(amountReceived)) && (
                    <div style={{ marginTop: '0.5rem', padding: '0.65rem 0.85rem', borderRadius: 8, fontSize: '0.9rem', fontWeight: 600, background: changeDue >= 0 ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)', color: changeDue >= 0 ? '#10b981' : '#ef4444' }}>
                      {changeDue >= 0 ? (
                        <>💵 Change to Return: <strong>${changeDue.toFixed(2)}</strong></>
                      ) : (
                        <>⚠️ Short Tender: <strong>${Math.abs(changeDue).toFixed(2)}</strong></>
                      )}
                    </div>
                  )}
                </div>
              )}

              {checkoutError && (
                <div className="auth-error-banner" role="alert">
                  <AlertCircleIcon size={16} />
                  <span>{checkoutError}</span>
                </div>
              )}

              <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  className="dash-page-btn"
                  onClick={() => setShowCheckout(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmCheckout}
                  disabled={isProcessingCheckout}
                  className="dash-btn-recalc"
                  style={{ flex: 1, justifyContent: 'center', background: '#16a34a', borderColor: '#15803d' }}
                >
                  {isProcessingCheckout ? (
                    <>
                      <RefreshCwIcon size={16} className="spinner-icon" />
                      <span>Processing Sale...</span>
                    </>
                  ) : (
                    <>
                      <CheckIcon size={16} />
                      <span>Complete Sale &amp; Print</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* RECEIPT PREVIEW MODAL */}
      {receipt && (
        <div className="pos-modal-overlay" onClick={() => setReceipt(null)}>
          <div className="pos-modal receipt-card" onClick={(e) => e.stopPropagation()}>
            <div className="receipt-paper">
              <div className="receipt-header">
                <h3 style={{ margin: '0 0 0.25rem', fontSize: '1.2rem', color: '#0f172a' }}>🏬 SALES INVOICE</h3>
                <p style={{ margin: 0 }}>OmniPOS Cloud Retail System</p>
                <p style={{ margin: 0 }}>Tenant Scope: #{user?.tenant_id || 1}</p>
                <div style={{ borderBottom: '1px dashed #94a3b8', margin: '0.5rem 0' }} />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', marginBottom: '0.5rem' }}>
                <div><strong>Receipt #:</strong> {receipt.receiptNumber}</div>
                <div><strong>Date:</strong> {receipt.date}</div>
                <div><strong>Cashier:</strong> {user?.username || 'Staff'}</div>
                <div style={{ borderBottom: '1px dashed #94a3b8', margin: '0.5rem 0' }} />
              </div>

              <table className="receipt-items-table">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th style={{ textAlign: 'center' }}>Qty</th>
                    <th style={{ textAlign: 'right' }}>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {receipt.items.map((item) => (
                    <tr key={item.product_id}>
                      <td>
                        <div>{item.name}</div>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                          ${parseFloat(item.price).toFixed(2)}/unit
                        </div>
                      </td>
                      <td style={{ textAlign: 'center' }}>{item.quantity}</td>
                      <td style={{ textAlign: 'right' }}>
                        ${(item.quantity * parseFloat(item.price)).toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div style={{ borderBottom: '1px dashed #94a3b8', margin: '0.5rem 0' }} />

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Subtotal:</span>
                  <span>${receipt.pricing.subtotal.toFixed(2)}</span>
                </div>
                {receipt.pricing.discount > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#16a34a' }}>
                    <span>Discount ({receipt.pricing.appliedPercentage}%):</span>
                    <span>-${receipt.pricing.discount.toFixed(2)}</span>
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>VAT Tax (15%):</span>
                  <span>${receipt.pricing.tax.toFixed(2)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: '1rem', marginTop: '0.25rem' }}>
                  <span>Total Amount Paid:</span>
                  <span>${receipt.pricing.total.toFixed(2)}</span>
                </div>
              </div>

              <div style={{ borderBottom: '1px dashed #94a3b8', margin: '0.5rem 0' }} />

              <div style={{ fontSize: '0.78rem', color: '#475569' }}>
                <div><strong>Payment Tender:</strong> {receipt.paymentMethod}</div>
                {receipt.paymentMethod === 'Cash' && (
                  <>
                    <div><strong>Tendered:</strong> ${receipt.amountReceived.toFixed(2)}</div>
                    <div><strong>Change Returned:</strong> ${receipt.changeDue.toFixed(2)}</div>
                  </>
                )}
              </div>

              <div style={{ textAlign: 'center', marginTop: '1rem', fontSize: '0.75rem', color: '#64748b' }}>
                Thank you for shopping with us!
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1.25rem' }}>
              <button
                type="button"
                onClick={() => window.print()}
                className="dash-page-btn"
                style={{ flex: 1, padding: '0.65rem' }}
              >
                🖨️ Print Receipt
              </button>
              <button
                type="button"
                onClick={() => setReceipt(null)}
                className="dash-btn-recalc"
                style={{ flex: 1, padding: '0.65rem', justifyContent: 'center' }}
              >
                Start Next Sale
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
