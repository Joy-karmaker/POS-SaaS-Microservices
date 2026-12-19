import { useEffect, useMemo, useState } from 'react'
import { io } from 'socket.io-client'
import {
  createCategory,
  createProduct,
  deleteCategory,
  deleteProduct,
  getCategories,
  getProductSearchIndex,
  updateCategory,
  updateProduct,
} from '../api/catalogApi'
import {
  AlertCircleIcon,
  AlertTriangleIcon,
  CheckCircleIcon,
  CheckIcon,
  PackageIcon,
  RefreshCwIcon,
  SlidersIcon,
  SparklesIcon,
  StoreIcon,
  XIcon,
  ZapIcon,
} from '../components/Icons'
import { TenantNav } from '../components/TenantNav'
import { ThemeToggle } from '../components/ThemeToggle'
import { FuzzySearchIndex } from '../utils/FuzzySearchIndex'
import '../styles/dashboard.css'
import '../styles/catalog.css'

export function TenantCatalogPage() {
  const [allCategories, setAllCategories] = useState([])
  const [categories, setCategories] = useState([])
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [newCatName, setNewCatName] = useState('')
  const [showAddProduct, setShowAddProduct] = useState(false)
  const [newProduct, setNewProduct] = useState({
    name: '',
    price: '',
    category_id: '',
    stock_quantity: '',
    sku: '',
    barcode: '',
    image_url: '',
  })
  const [searchTerm, setSearchTerm] = useState('')
  const [appliedSearchTerm, setAppliedSearchTerm] = useState('')
  const [filterCategory, setFilterCategory] = useState('')
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(10)
  const [meta, setMeta] = useState({ total: 0, totalPages: 1 })

  const [catPage, setCatPage] = useState(1)
  const [catLimit, setCatLimit] = useState(5)
  const [catMeta, setCatMeta] = useState({ total: 0, totalPages: 1 })
  const [editingId, setEditingId] = useState(null)
  const [editData, setEditData] = useState({
    name: '',
    price: '',
    category_id: '',
    stock_quantity: '',
    sku: '',
    barcode: '',
    image_url: '',
  })
  const [editingCategoryId, setEditingCategoryId] = useState(null)
  const [editCategoryName, setEditCategoryName] = useState('')
  const [selectedProductIds, setSelectedProductIds] = useState([])
  const [toast, setToast] = useState(null)

  const showToast = (type, message) => {
    setToast({ type, message })
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev))
    }, 4000)
  }

  // Fetch all categories for dropdowns
  const fetchAllCategories = async () => {
    try {
      const res = await getCategories()
      setAllCategories(Array.isArray(res) ? res : res.data || [])
    } catch (err) {
      console.error('Failed to load all categories', err)
    }
  }

  // Fetch paginated categories for the manager list
  const fetchCategoriesList = async () => {
    try {
      const res = await getCategories({ page: catPage, limit: catLimit })
      if (res && res.data && res.meta) {
        setCategories(res.data)
        setCatMeta(res.meta)
      } else if (Array.isArray(res)) {
        setCategories(res)
      }
    } catch (err) {
      console.error('Failed to load categories', err)
    }
  }

  useEffect(() => {
    fetchAllCategories()
  }, [])

  useEffect(() => {
    fetchCategoriesList()
  }, [catPage, catLimit])

  const searchIndex = useMemo(() => new FuzzySearchIndex(), [])
  const [indexVersion, setIndexVersion] = useState(0)

  // Initialize product search index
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

  useEffect(() => {
    initializeProductsIndex()
  }, [])

  const computeVisibleProducts = () => {
    let filtered = appliedSearchTerm
      ? searchIndex.search(appliedSearchTerm)
      : Array.from(searchIndex.productsMap.values())

    if (filterCategory) {
      filtered = filtered.filter((p) => p.category_id === Number(filterCategory))
    }

    const total = filtered.length
    const totalPages = Math.ceil(total / limit) || 1

    let currentPage = page
    if (page > totalPages) {
      currentPage = 1
      setPage(1)
    }

    const startIndex = (currentPage - 1) * limit
    const paginated = filtered.slice(startIndex, startIndex + limit)

    setProducts(paginated)
    setMeta({
      total,
      page: currentPage,
      limit,
      totalPages,
    })
  }

  useEffect(() => {
    computeVisibleProducts()
  }, [page, limit, appliedSearchTerm, filterCategory, indexVersion])

  // Real-time stock & catalog updates via WebSockets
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

  const handleSearchSubmit = () => {
    setAppliedSearchTerm(searchTerm)
    setPage(1)
  }

  const handleCategoryFilterChange = (e) => {
    setFilterCategory(e.target.value)
    setPage(1)
  }

  const handleCreateCategory = async (e) => {
    e.preventDefault()
    if (!newCatName.trim()) return
    try {
      await createCategory({ name: newCatName })
      fetchCategoriesList()
      fetchAllCategories()
      setNewCatName('')
      showToast('success', `Category "${newCatName}" created!`)
    } catch (err) {
      console.error(err)
      showToast('error', 'Failed to create category')
    }
  }

  const handleCreateProduct = async (e) => {
    e.preventDefault()
    if (!newProduct.name || !newProduct.price) return
    try {
      const prod = await createProduct({
        ...newProduct,
        price: parseFloat(newProduct.price),
        category_id: newProduct.category_id ? parseInt(newProduct.category_id) : undefined,
        stock_quantity: newProduct.stock_quantity ? parseInt(newProduct.stock_quantity) : 0,
        sku: newProduct.sku,
        barcode: newProduct.barcode,
        image_url: newProduct.image_url,
      })
      searchIndex.addProduct(prod)
      setIndexVersion((v) => v + 1)
      setNewProduct({
        name: '',
        price: '',
        category_id: '',
        stock_quantity: '',
        sku: '',
        barcode: '',
        image_url: '',
      })
      setShowAddProduct(false)
      showToast('success', `Product "${prod.name}" added to catalog!`)
    } catch (err) {
      console.error(err)
      showToast('error', 'Failed to create product')
    }
  }

  const handleDeleteCategory = async (id) => {
    if (!confirm('Are you sure you want to delete this category?')) return
    try {
      await deleteCategory(id)
      fetchCategoriesList()
      fetchAllCategories()
      showToast('success', 'Category deleted')
    } catch (err) {
      console.error(err)
      showToast('error', 'Failed to delete category')
    }
  }

  const handleUpdateCategory = async (e) => {
    e.preventDefault()
    if (!editCategoryName.trim()) return
    try {
      await updateCategory(editingCategoryId, { name: editCategoryName })
      setEditingCategoryId(null)
      fetchCategoriesList()
      fetchAllCategories()
      for (const [, p] of searchIndex.productsMap.entries()) {
        if (p.category_id === editingCategoryId) {
          p.category = { ...p.category, name: editCategoryName }
        }
      }
      searchIndex.rebuild()
      setIndexVersion((v) => v + 1)
      showToast('success', 'Category updated successfully')
    } catch (err) {
      console.error(err)
      showToast('error', 'Failed to update category')
    }
  }

  const handleDeleteProduct = async (id) => {
    if (!confirm('Are you sure you want to delete this product?')) return
    try {
      await deleteProduct(id)
      searchIndex.removeProduct(id)
      setIndexVersion((v) => v + 1)
      showToast('success', 'Product removed from catalog')
    } catch (err) {
      console.error(err)
      showToast('error', 'Failed to delete product')
    }
  }

  const startEditing = (p) => {
    setEditingId(p.id)
    setEditData({
      name: p.name,
      price: p.price.toString(),
      category_id: p.category_id?.toString() || '',
      stock_quantity: p.stock_quantity.toString(),
      sku: p.sku || '',
      barcode: p.barcode || '',
      image_url: p.image_url || '',
    })
  }

  const handleUpdateProduct = async (e) => {
    e.preventDefault()
    try {
      const updated = await updateProduct(editingId, {
        ...editData,
        price: parseFloat(editData.price),
        category_id: editData.category_id ? parseInt(editData.category_id) : null,
        stock_quantity: parseInt(editData.stock_quantity),
      })
      searchIndex.addProduct(updated)
      setIndexVersion((v) => v + 1)
      setEditingId(null)
      showToast('success', `Product "${updated.name}" updated!`)
    } catch (err) {
      console.error(err)
      showToast('error', 'Failed to update product')
    }
  }

  const handleToggleSelectAll = () => {
    if (selectedProductIds.length === products.length && products.length > 0) {
      setSelectedProductIds([])
    } else {
      setSelectedProductIds(products.map((p) => p.id))
    }
  }

  const handleToggleSelect = (id) => {
    if (selectedProductIds.includes(id)) {
      setSelectedProductIds(selectedProductIds.filter((sid) => sid !== id))
    } else {
      setSelectedProductIds([...selectedProductIds, id])
    }
  }

  const handleBulkDelete = async () => {
    if (!selectedProductIds.length) return
    if (!confirm(`Are you sure you want to delete ${selectedProductIds.length} products?`)) return
    try {
      await Promise.all(selectedProductIds.map((id) => deleteProduct(id)))
      selectedProductIds.forEach((id) => searchIndex.removeProduct(id))
      setIndexVersion((v) => v + 1)
      setSelectedProductIds([])
      showToast('success', 'Selected products deleted successfully')
    } catch (err) {
      console.error(err)
      showToast('error', 'Failed to delete some products')
    }
  }

  const handleExportCSV = () => {
    const headers = ['Name', 'SKU', 'Category', 'Price', 'Stock']
    let matched = appliedSearchTerm
      ? searchIndex.search(appliedSearchTerm)
      : Array.from(searchIndex.productsMap.values())
    if (filterCategory) {
      matched = matched.filter((p) => p.category_id === Number(filterCategory))
    }

    const rows = matched.map((p) => [
      p.name,
      p.sku || '',
      p.category?.name || '',
      p.price,
      p.stock_quantity,
    ])

    const csvContent = [headers, ...rows].map((e) => e.join(',')).join('\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    const url = URL.createObjectURL(blob)
    link.setAttribute('href', url)
    link.setAttribute('download', `catalog_export_${new Date().toISOString().split('T')[0]}.csv`)
    link.style.visibility = 'hidden'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    showToast('success', 'Catalog CSV exported!')
  }

  const handleImportCSV = async (e) => {
    const file = e.target.files[0]
    if (!file) return

    const reader = new FileReader()
    reader.onload = async (event) => {
      const text = event.target.result
      const lines = text.split('\n')
      const rows = lines.slice(1)
      const importedProducts = []

      for (const row of rows) {
        if (!row.trim()) continue
        const [name, sku, categoryName, price, stock] = row.split(',')

        const cat = categories.find(
          (c) => c.name.toLowerCase() === (categoryName || '').trim().toLowerCase()
        )

        try {
          const prod = await createProduct({
            name: (name || '').trim(),
            sku: (sku || '').trim(),
            price: parseFloat(price || 0),
            stock_quantity: parseInt(stock || 0),
            category_id: cat ? cat.id : undefined,
          })
          importedProducts.push(prod)
        } catch (err) {
          console.error(`Failed to import row: ${row}`, err)
        }
      }
      searchIndex.addProducts(importedProducts)
      setIndexVersion((v) => v + 1)
      showToast('success', `Imported ${importedProducts.length} products successfully!`)
      e.target.value = ''
    }
    reader.readAsText(file)
  }

  const formatStockOutDateShort = (p) => {
    if (p.stock_quantity === 0) {
      return (
        <span className="dash-risk-tag out" style={{ fontSize: '0.74rem', padding: '0.2rem 0.5rem' }}>
          OUT
        </span>
      )
    }
    if (!p.stock_out_date || parseFloat(p.sales_velocity) === 0) {
      return (
        <span className="dash-risk-tag zero-sales" style={{ fontSize: '0.74rem', padding: '0.2rem 0.5rem' }}>
          Stable
        </span>
      )
    }
    const date = new Date(p.stock_out_date)
    const now = new Date()
    const diffDays = Math.ceil((date.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))

    if (diffDays <= 0) return <span className="dash-risk-tag out">Today</span>
    if (diffDays === 1) return <span className="dash-risk-tag critical">Tomorrow</span>
    if (diffDays <= 3) return <span className="dash-risk-tag critical">&lt;3 Days</span>
    if (diffDays <= 7) return <span className="dash-risk-tag low">&lt;7 Days</span>
    return <span className="dash-risk-tag stable">{diffDays} Days</span>
  }

  const allProductsArray = Array.from(searchIndex.productsMap.values())
  const outOfStockCount = allProductsArray.filter((p) => p.stock_quantity === 0).length
  const lowStockCount = allProductsArray.filter((p) => p.stock_quantity > 0 && p.stock_quantity < 10).length

  return (
    <div className="dash-shell">
      {/* Toast Notification */}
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
              <PackageIcon size={26} style={{ color: '#2d807d' }} />
              <span>Catalog &amp; Inventory Management</span>
            </h2>
            <p>
              <span>Manage product items, barcodes, pricing, stock levels, and product categories.</span>
              <span className="dash-telemetry-badge">
                <span className="pulse-dot" />
                <span>Live Catalog Sync</span>
              </span>
            </p>
          </div>

          <div className="dash-actions-toolbar">
            <ThemeToggle />
            <button
              type="button"
              className="dash-btn-recalc"
              onClick={() => setShowAddProduct(!showAddProduct)}
            >
              <PackageIcon size={16} />
              <span>{showAddProduct ? 'Close Form' : '+ Add Product'}</span>
            </button>
          </div>
        </div>

        <TenantNav />
      </section>

      {/* KPI STATS ROW */}
      <section className="dash-kpi-grid">
        <div className="dash-kpi-card healthy-stable">
          <div className="dash-kpi-icon-wrap">
            <PackageIcon size={24} />
          </div>
          <div className="dash-kpi-body">
            <div className="dash-kpi-value">{allProductsArray.length}</div>
            <div className="dash-kpi-title">Catalog Products</div>
            <div className="dash-kpi-subtext">Total active SKUs</div>
          </div>
        </div>

        <div className="dash-kpi-card out-of-stock">
          <div className="dash-kpi-icon-wrap">
            <AlertCircleIcon size={24} />
          </div>
          <div className="dash-kpi-body">
            <div className="dash-kpi-value">{outOfStockCount}</div>
            <div className="dash-kpi-title">Out of Stock</div>
            <div className="dash-kpi-subtext">Zero inventory units</div>
          </div>
        </div>

        <div className="dash-kpi-card low-risk">
          <div className="dash-kpi-icon-wrap">
            <ZapIcon size={24} />
          </div>
          <div className="dash-kpi-body">
            <div className="dash-kpi-value">{lowStockCount}</div>
            <div className="dash-kpi-title">Low Stock (&lt;10 Units)</div>
            <div className="dash-kpi-subtext">Requires replenishment</div>
          </div>
        </div>

        <div className="dash-kpi-card">
          <div className="dash-kpi-icon-wrap" style={{ background: 'rgba(45, 128, 125, 0.1)', color: '#2d807d' }}>
            <SlidersIcon size={24} />
          </div>
          <div className="dash-kpi-body">
            <div className="dash-kpi-value" style={{ color: '#2d807d' }}>
              {allCategories.length}
            </div>
            <div className="dash-kpi-title">Categories</div>
            <div className="dash-kpi-subtext">Organized taxonomies</div>
          </div>
        </div>
      </section>

      {/* EXPANDABLE ADD PRODUCT DRAWER */}
      {showAddProduct && (
        <article className="dash-header-card" style={{ padding: '1.75rem', animation: 'dash-fade-in 0.25s ease-out' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
            <h3 style={{ margin: 0, fontSize: '1.2rem', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <PackageIcon size={20} style={{ color: '#2d807d' }} />
              <span>Create New Catalog Product</span>
            </h3>
            <button
              type="button"
              className="dash-modal-close-btn"
              onClick={() => setShowAddProduct(false)}
            >
              <XIcon size={16} />
            </button>
          </div>

          <form onSubmit={handleCreateProduct} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
            <div className="auth-input-group">
              <label>Product Name *</label>
              <input
                type="text"
                className="auth-input"
                style={{ background: 'var(--card-bg)', color: 'var(--text-main)', borderColor: 'var(--border)' }}
                placeholder="e.g. Espresso Beans 500g"
                value={newProduct.name}
                onChange={(e) => setNewProduct({ ...newProduct, name: e.target.value })}
                required
              />
            </div>

            <div className="auth-input-group">
              <label>SKU Code</label>
              <input
                type="text"
                className="auth-input"
                style={{ background: 'var(--card-bg)', color: 'var(--text-main)', borderColor: 'var(--border)' }}
                placeholder="e.g. BEAN-ESP-01"
                value={newProduct.sku}
                onChange={(e) => setNewProduct({ ...newProduct, sku: e.target.value })}
              />
            </div>

            <div className="auth-input-group">
              <label>Retail Price ($) *</label>
              <input
                type="number"
                step="0.01"
                className="auth-input"
                style={{ background: 'var(--card-bg)', color: 'var(--text-main)', borderColor: 'var(--border)' }}
                placeholder="0.00"
                value={newProduct.price}
                onChange={(e) => setNewProduct({ ...newProduct, price: e.target.value })}
                required
              />
            </div>

            <div className="auth-input-group">
              <label>Initial Stock Units</label>
              <input
                type="number"
                min="0"
                className="auth-input"
                style={{ background: 'var(--card-bg)', color: 'var(--text-main)', borderColor: 'var(--border)' }}
                placeholder="0"
                value={newProduct.stock_quantity}
                onChange={(e) => setNewProduct({ ...newProduct, stock_quantity: e.target.value })}
              />
            </div>

            <div className="auth-input-group">
              <label>Category</label>
              <select
                className="dash-simulator-select"
                style={{ width: '100%' }}
                value={newProduct.category_id}
                onChange={(e) => setNewProduct({ ...newProduct, category_id: e.target.value })}
              >
                <option value="">No Category</option>
                {allCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="auth-input-group">
              <label>Image URL (Optional)</label>
              <input
                type="text"
                className="auth-input"
                style={{ background: 'var(--card-bg)', color: 'var(--text-main)', borderColor: 'var(--border)' }}
                placeholder="https://..."
                value={newProduct.image_url}
                onChange={(e) => setNewProduct({ ...newProduct, image_url: e.target.value })}
              />
            </div>

            <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
              <button
                type="button"
                className="dash-page-btn"
                onClick={() => setShowAddProduct(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="dash-btn-recalc"
              >
                <CheckIcon size={16} />
                <span>Save Product to Catalog</span>
              </button>
            </div>
          </form>
        </article>
      )}

      {/* 2-COLUMN MAIN CONTENT: CATEGORIES SIDEBAR + PRODUCTS TABLE */}
      <div className="catalog-layout-grid">
        {/* CATEGORIES SIDEBAR */}
        <aside className="dash-header-card" style={{ padding: '1.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
            <h3 style={{ margin: 0, fontSize: '1.15rem', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <SlidersIcon size={18} style={{ color: '#2d807d' }} />
              <span>Categories</span>
            </h3>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              {catMeta.total || categories.length} total
            </span>
          </div>

          {/* Add Category Form */}
          <form onSubmit={handleCreateCategory} style={{ display: 'flex', gap: '0.45rem', margin: '0.85rem 0' }}>
            <input
              type="text"
              className="store-search-input"
              style={{ padding: '0.55rem 0.75rem', background: 'var(--card-bg)', border: '1px solid var(--border)', borderRadius: '8px' }}
              placeholder="New category name"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
            />
            <button
              type="submit"
              className="dash-btn-recalc"
              style={{ padding: '0.55rem 0.95rem' }}
              disabled={!newCatName.trim()}
            >
              Add
            </button>
          </form>

          {/* Category List */}
          <div className="category-list-wrap">
            {categories.length === 0 ? (
              <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', textAlign: 'center', padding: '1rem 0' }}>
                No categories registered yet.
              </p>
            ) : (
              categories.map((c) => (
                <div className="category-item-row" key={c.id}>
                  {editingCategoryId === c.id ? (
                    <div style={{ display: 'flex', gap: '0.4rem', width: '100%' }}>
                      <input
                        type="text"
                        className="store-search-input"
                        style={{ padding: '0.35rem 0.55rem', border: '1px solid var(--border)', borderRadius: '6px' }}
                        value={editCategoryName}
                        onChange={(e) => setEditCategoryName(e.target.value)}
                        autoFocus
                      />
                      <button
                        type="button"
                        className="category-action-btn edit"
                        onClick={handleUpdateCategory}
                      >
                        <CheckIcon size={14} />
                      </button>
                      <button
                        type="button"
                        className="category-action-btn delete"
                        onClick={() => setEditingCategoryId(null)}
                      >
                        <XIcon size={14} />
                      </button>
                    </div>
                  ) : (
                    <>
                      <strong style={{ fontSize: '0.9rem', color: 'var(--text-main)' }}>{c.name}</strong>
                      <div style={{ display: 'flex', gap: '0.25rem' }}>
                        <button
                          type="button"
                          className="category-action-btn edit"
                          onClick={() => {
                            setEditingCategoryId(c.id)
                            setEditCategoryName(c.name)
                          }}
                          title="Rename category"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="category-action-btn delete"
                          onClick={() => handleDeleteCategory(c.id)}
                          title="Delete category"
                        >
                          Delete
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ))
            )}
          </div>

          {/* Category Pagination */}
          {categories.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: '0.75rem', borderTop: '1px solid var(--border)' }}>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Page {catPage} of {catMeta.totalPages || 1}
              </span>
              <div style={{ display: 'flex', gap: '0.35rem' }}>
                <button
                  type="button"
                  className="dash-page-btn"
                  style={{ padding: '0.25rem 0.55rem', fontSize: '0.78rem' }}
                  disabled={catPage <= 1}
                  onClick={() => setCatPage((p) => Math.max(1, p - 1))}
                >
                  Prev
                </button>
                <button
                  type="button"
                  className="dash-page-btn"
                  style={{ padding: '0.25rem 0.55rem', fontSize: '0.78rem' }}
                  disabled={catPage >= (catMeta.totalPages || 1)}
                  onClick={() => setCatPage((p) => p + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </aside>

        {/* PRODUCTS DIRECTORY & TABLE */}
        <section className="dash-table-card">
          <div className="catalog-toolbar-row">
            {/* Search Box */}
            <div className="catalog-search-wrap">
              <div className="store-search-bar" style={{ flex: 1, maxWidth: '100%' }}>
                <input
                  type="text"
                  className="store-search-input"
                  placeholder="Instant search products by name, SKU..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSearchSubmit()
                  }}
                />
              </div>
              <button
                type="button"
                className="dash-btn-recalc"
                onClick={handleSearchSubmit}
                style={{ padding: '0.5rem 0.95rem' }}
              >
                Search
              </button>
            </div>

            {/* Category Filter */}
            <select
              className="dash-simulator-select"
              value={filterCategory}
              onChange={handleCategoryFilterChange}
              style={{ minWidth: 160 }}
            >
              <option value="">All Categories</option>
              {allCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            {/* Export / Import CSV */}
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button
                type="button"
                className="dash-page-btn"
                onClick={handleExportCSV}
                title="Export catalog as CSV"
              >
                Export CSV
              </button>
              <label className="dash-page-btn" style={{ display: 'inline-flex', cursor: 'pointer', margin: 0 }}>
                Import CSV
                <input type="file" accept=".csv" onChange={handleImportCSV} style={{ display: 'none' }} />
              </label>
            </div>
          </div>

          {/* Bulk Selection Bar */}
          {selectedProductIds.length > 0 && (
            <div className="catalog-bulk-bar">
              <span style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--primary)' }}>
                {selectedProductIds.length} items selected
              </span>
              <button
                type="button"
                onClick={handleBulkDelete}
                className="dash-page-btn"
                style={{ background: '#ef4444', color: '#ffffff', borderColor: '#dc2626' }}
              >
                Delete Selected ({selectedProductIds.length})
              </button>
            </div>
          )}

          {/* Products Table */}
          {products.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '3.5rem 1rem', color: 'var(--text-muted)' }}>
              <PackageIcon size={40} style={{ opacity: 0.5, marginBottom: '0.75rem' }} />
              <div style={{ fontWeight: 600, fontSize: '1rem', color: 'var(--text-main)' }}>
                {loading ? 'Loading catalog products...' : 'No products found'}
              </div>
              <p style={{ fontSize: '0.85rem', margin: '0.35rem 0 0' }}>
                Try adjusting your search query, selecting another category, or adding a new product.
              </p>
            </div>
          ) : (
            <div className="tenant-table-wrap" style={{ opacity: loading ? 0.6 : 1, transition: 'opacity 0.2s' }}>
              <table className="dash-table">
                <thead>
                  <tr>
                    <th style={{ width: '40px' }}>
                      <input
                        type="checkbox"
                        checked={products.length > 0 && selectedProductIds.length === products.length}
                        onChange={handleToggleSelectAll}
                      />
                    </th>
                    <th style={{ width: '56px' }}>Image</th>
                    <th>Product Details</th>
                    <th>Category</th>
                    <th>Price</th>
                    <th style={{ textAlign: 'center' }}>Stock</th>
                    <th style={{ textAlign: 'center' }}>Velocity</th>
                    <th style={{ textAlign: 'center' }}>Forecast</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {products.map((p) => {
                    const isEditing = editingId === p.id
                    return (
                      <tr key={p.id}>
                        <td>
                          <input
                            type="checkbox"
                            checked={selectedProductIds.includes(p.id)}
                            onChange={() => handleToggleSelect(p.id)}
                          />
                        </td>

                        <td>
                          <div className="product-thumb-box">
                            {p.image_url ? (
                              <img src={p.image_url} alt="" className="product-thumb-img" />
                            ) : (
                              <PackageIcon size={18} />
                            )}
                          </div>
                        </td>

                        {isEditing ? (
                          <>
                            <td colSpan={2}>
                              <input
                                type="text"
                                className="store-search-input"
                                style={{ padding: '0.35rem', border: '1px solid var(--border)', borderRadius: '6px', marginBottom: '0.25rem' }}
                                value={editData.name}
                                onChange={(e) => setEditData({ ...editData, name: e.target.value })}
                                placeholder="Name"
                              />
                              <input
                                type="text"
                                className="store-search-input"
                                style={{ padding: '0.35rem', border: '1px solid var(--border)', borderRadius: '6px' }}
                                value={editData.sku}
                                onChange={(e) => setEditData({ ...editData, sku: e.target.value })}
                                placeholder="SKU"
                              />
                            </td>
                            <td>
                              <input
                                type="number"
                                step="0.01"
                                className="store-search-input"
                                style={{ padding: '0.35rem', border: '1px solid var(--border)', borderRadius: '6px', width: '80px' }}
                                value={editData.price}
                                onChange={(e) => setEditData({ ...editData, price: e.target.value })}
                              />
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              <input
                                type="number"
                                className="store-search-input"
                                style={{ padding: '0.35rem', border: '1px solid var(--border)', borderRadius: '6px', width: '60px', textAlign: 'center' }}
                                value={editData.stock_quantity}
                                onChange={(e) => setEditData({ ...editData, stock_quantity: e.target.value })}
                              />
                            </td>
                            <td colSpan={2} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>-</td>
                            <td style={{ textAlign: 'right' }}>
                              <div style={{ display: 'flex', gap: '0.35rem', justifyContent: 'flex-end' }}>
                                <button
                                  type="button"
                                  className="dash-btn-recalc"
                                  style={{ padding: '0.35rem 0.65rem', fontSize: '0.78rem' }}
                                  onClick={handleUpdateProduct}
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  className="dash-page-btn"
                                  style={{ padding: '0.35rem 0.65rem', fontSize: '0.78rem' }}
                                  onClick={() => setEditingId(null)}
                                >
                                  Cancel
                                </button>
                              </div>
                            </td>
                          </>
                        ) : (
                          <>
                            <td>
                              <strong style={{ color: 'var(--text-main)', fontSize: '0.95rem' }}>{p.name}</strong>
                              <div>
                                <span className="dash-sku-pill">SKU: {p.sku || 'N/A'}</span>
                              </div>
                            </td>
                            <td>
                              <span style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                                {p.category?.name || <span className="muted">None</span>}
                              </span>
                            </td>
                            <td>
                              <span style={{ fontFamily: 'JetBrains Mono', fontWeight: 600, color: 'var(--text-main)' }}>
                                ${Number(p.price).toFixed(2)}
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
                            <td style={{ textAlign: 'center', fontFamily: 'JetBrains Mono', color: 'var(--text-muted)' }}>
                              {p.sales_velocity || 0}
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              {formatStockOutDateShort(p)}
                            </td>
                            <td style={{ textAlign: 'right' }}>
                              <div style={{ display: 'flex', gap: '0.35rem', justifyContent: 'flex-end' }}>
                                <button
                                  type="button"
                                  className="dash-page-btn"
                                  style={{ padding: '0.3rem 0.6rem', fontSize: '0.78rem' }}
                                  onClick={() => startEditing(p)}
                                  title="Edit product"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  className="dash-page-btn"
                                  style={{ padding: '0.3rem 0.6rem', fontSize: '0.78rem', color: '#ef4444' }}
                                  onClick={() => handleDeleteProduct(p.id)}
                                  title="Delete product"
                                >
                                  Delete
                                </button>
                              </div>
                            </td>
                          </>
                        )}
                      </tr>
                    )
                  })}
                </tbody>
              </table>

              {/* Products Pagination Bar */}
              <div className="dash-pagination-bar">
                <div className="dash-pagination-info">
                  Showing {products.length} of {meta.total || products.length} catalog items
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
                  <span style={{ fontSize: '0.84rem', color: 'var(--text-main)', fontWeight: 600, padding: '0 0.4rem' }}>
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
                    <option value={10}>10 / page</option>
                    <option value={20}>20 / page</option>
                    <option value={50}>50 / page</option>
                  </select>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
