import React, { useState, useEffect } from 'react';
import './App.css';

const API_BASE = 'http://localhost:5000/api';
const API_KEY = 'prod-catalog-secure-key-2026';

function App() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingProduct, setEditingProduct] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [searchKeyword, setSearchKeyword] = useState('');
  const [searchCategory, setSearchCategory] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [stats, setStats] = useState(null);
  const [showStats, setShowStats] = useState(false);
  const [dashboardStats, setDashboardStats] = useState({
    totalProducts: 0,
    totalValue: 0,
    lowStock: 0,
    categories: 0
  });
  const [formData, setFormData] = useState({
    name: '',
    price: '',
    category: 'Electronics',
    description: '',
    stock: ''
  });

  useEffect(() => {
    fetchProducts();
  }, []);

  useEffect(() => {
    // Calculate dashboard stats whenever products change
    if (products.length > 0) {
      const totalValue = products.reduce((sum, p) => sum + (p.price || 0) * (p.stock || 0), 0);
      const lowStock = products.filter(p => (p.stock || 0) < 5 && (p.stock || 0) > 0).length;
      const uniqueCategories = [...new Set(products.map(p => p.category))];
      
      setDashboardStats({
        totalProducts: products.length,
        totalValue: totalValue,
        lowStock: lowStock,
        categories: uniqueCategories.length
      });
    }
  }, [products]);

  const fetchProducts = async (page = 1) => {
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE}/products?page=${page}&limit=6`);
      const data = await response.json();
      if (data.success) {
        setProducts(data.data);
        setCurrentPage(data.pagination.currentPage);
        setTotalPages(data.pagination.totalPages);
        setTotalItems(data.pagination.totalItems);
      }
    } catch (error) {
      console.error('Error:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = async () => {
    setLoading(true);
    try {
      let url = `${API_BASE}/products/search?`;
      if (searchKeyword) url += `name=${encodeURIComponent(searchKeyword)}&`;
      if (searchCategory !== 'all') url += `category=${searchCategory}`;
      
      const response = await fetch(url);
      const data = await response.json();
      if (data.success) {
        setProducts(data.data);
      }
    } catch (error) {
      console.error('Search error:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchStats = async () => {
    try {
      let response = await fetch(`${API_BASE}/stats`);
      let data = await response.json();
      
      if (!data.success) {
        response = await fetch(`${API_BASE}/advanced`);
        data = await response.json();
      }
      
      if (data.success && data.data) {
        setStats(data.data);
        setShowStats(true);
      } else if (data.analytics?.statistics) {
        setStats(data.analytics.statistics);
        setShowStats(true);
      } else {
        setStats({
          totalProducts: products.length,
          averagePrice: products.reduce((sum, p) => sum + (p.price || 0), 0) / (products.length || 1),
          totalStock: products.reduce((sum, p) => sum + (p.stock || 0), 0),
          minPrice: Math.min(...products.map(p => p.price || 0)),
          maxPrice: Math.max(...products.map(p => p.price || 0))
        });
        setShowStats(true);
      }
    } catch (error) {
      setStats({
        totalProducts: products.length,
        averagePrice: products.reduce((sum, p) => sum + (p.price || 0), 0) / (products.length || 1),
        totalStock: products.reduce((sum, p) => sum + (p.stock || 0), 0),
        minPrice: Math.min(...products.map(p => p.price || 0)),
        maxPrice: Math.max(...products.map(p => p.price || 0))
      });
      setShowStats(true);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name || !formData.price) {
      alert('Please fill product name and price');
      return;
    }
    
    try {
      const url = editingProduct 
        ? `${API_BASE}/products/${editingProduct._id}`
        : `${API_BASE}/products`;
      
      const response = await fetch(url, {
        method: editingProduct ? 'PUT' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': API_KEY
        },
        body: JSON.stringify({
          name: formData.name,
          price: parseFloat(formData.price),
          category: formData.category,
          description: formData.description,
          stock: parseInt(formData.stock) || 0
        })
      });
      
      const data = await response.json();
      if (data.success) {
        fetchProducts();
        setShowForm(false);
        setEditingProduct(null);
        setFormData({ name: '', price: '', category: 'Electronics', description: '', stock: '' });
      } else {
        alert(data.error || 'Failed to save product');
      }
    } catch (error) {
      console.error('Error:', error);
      alert('Failed to save product');
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm('Delete this product?')) {
      try {
        const response = await fetch(`${API_BASE}/products/${id}`, {
          method: 'DELETE',
          headers: { 'x-api-key': API_KEY }
        });
        const data = await response.json();
        if (data.success) {
          fetchProducts();
        }
      } catch (error) {
        console.error('Error:', error);
      }
    }
  };

  const handleEdit = (product) => {
    setEditingProduct(product);
    setFormData({
      name: product.name,
      price: product.price,
      category: product.category,
      description: product.description || '',
      stock: product.stock || ''
    });
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resetSearch = () => {
    fetchProducts();
    setSearchKeyword('');
    setSearchCategory('all');
  };

  const formatPrice = (price) => {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(price || 0);
  };

  const formatNumber = (num) => {
    return new Intl.NumberFormat('en-US').format(num || 0);
  };

  if (loading && products.length === 0) {
    return (
      <div className="loading-screen">
        <div className="loading-spinner"></div>
        <p>Loading your catalog...</p>
      </div>
    );
  }

  return (
    <div className="app">
      {/* Animated Background */}
      <div className="animated-bg"></div>
      
      {/* Navbar */}
      <nav className="navbar">
        <div className="nav-container">
          <div className="logo">
            <div className="logo-icon">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M20 7L12 12L4 7M12 12L12 21M12 12L20 17M12 12L4 17"/>
                <path d="M3.5 6.5L12 2L20.5 6.5"/>
              </svg>
            </div>
            <span className="logo-text">Product<span>Catalyst</span></span>
          </div>
          <div className="nav-actions">
            <button className="stats-trigger" onClick={fetchStats}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M3 3v18h18"/>
                <path d="M18 17V9M12 17V5M6 17v-3"/>
              </svg>
              Analytics
            </button>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <div className="hero-section">
        <div className="hero-content">
          <div className="hero-badge">
            <span className="badge-dot"></span>
            Inventory Management System
          </div>
          <h1 className="hero-title">
            Product <span className="gradient-text">Catalog</span>
          </h1>
          <p className="hero-subtitle">
            Manage, track, and analyze your product inventory with our modern dashboard
          </p>
        </div>
      </div>

      {/* Stats Dashboard Cards */}
      <div className="stats-dashboard">
        <div className="stat-card stat-card-1">
          <div className="stat-icon"></div>
          <div className="stat-info">
            <h3>{dashboardStats.totalProducts}</h3>
            <p>Total Products</p>
          </div>
          <div className="stat-trend positive">+12%</div>
        </div>
        <div className="stat-card stat-card-2">
          <div className="stat-icon"></div>
          <div className="stat-info">
            <h3>{formatPrice(dashboardStats.totalValue)}</h3>
            <p>Inventory Value</p>
          </div>
          <div className="stat-trend positive">+8%</div>
        </div>
        <div className="stat-card stat-card-3">
          <div className="stat-icon"></div>
          <div className="stat-info">
            <h3>{dashboardStats.lowStock}</h3>
            <p>Low Stock Items</p>
          </div>
          <div className="stat-trend negative">-3%</div>
        </div>
        <div className="stat-card stat-card-4">
          <div className="stat-icon"></div>
          <div className="stat-info">
            <h3>{dashboardStats.categories}</h3>
            <p>Categories</p>
          </div>
          <div className="stat-trend neutral">Stable</div>
        </div>
      </div>

      <div className="main-container">
        {/* Action Bar */}
        <div className="action-bar">
          <button className="add-product-btn" onClick={() => setShowForm(true)}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 5v14M5 12h14"/>
            </svg>
            Add New Product
          </button>
          
          <div className="search-filters">
            <div className="search-box">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="11" cy="11" r="8"/>
                <path d="m21 21-4.3-4.3"/>
              </svg>
              <input
                type="text"
                placeholder="Search products..."
                value={searchKeyword}
                onChange={(e) => setSearchKeyword(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && handleSearch()}
              />
            </div>
            <select 
              value={searchCategory} 
              onChange={(e) => setSearchCategory(e.target.value)}
              className="filter-select"
            >
              <option value="all">All Categories</option>
              <option value="Electronics">Electronics</option>
              <option value="Clothing">Clothing</option>
              <option value="Books">Books</option>
              <option value="Food">Food</option>
              <option value="Other">Other</option>
            </select>
            <button className="filter-btn" onClick={handleSearch}>Apply</button>
            <button className="reset-btn" onClick={resetSearch}>Reset</button>
          </div>
        </div>

        {/* Products Grid */}
        {products.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon"></div>
            <h3>No products yet</h3>
            <p>Get started by adding your first product to the catalog</p>
            <button className="empty-add-btn" onClick={() => setShowForm(true)}>Add Product</button>
          </div>
        ) : (
          <>
            <div className="products-grid">
              {products.map((product, index) => (
                <div key={product._id} className="product-card" style={{ animationDelay: `${index * 0.05}s` }}>
                  <div className="product-card-header">
                    <div className="product-icon-wrapper">
                      <span className="product-icon">📦</span>
                    </div>
                    <div className="product-status">
                      <span className={`status-badge ${product.stock > 0 ? 'in-stock' : 'out-stock'}`}>
                        {product.stock > 0 ? 'In Stock' : 'Out of Stock'}
                      </span>
                    </div>
                  </div>
                  <div className="product-card-body">
                    <h3 className="product-name">{product.name}</h3>
                    <span className="product-category-tag">{product.category}</span>
                    <div className="product-price-section">
                      <span className="price-label">Price</span>
                      <span className="product-price-value">{formatPrice(product.price)}</span>
                    </div>
                    {product.description && (
                      <p className="product-description-preview">{product.description.substring(0, 60)}...</p>
                    )}
                    <div className="product-stock-info">
                      <div className="stock-bar">
                        <div className="stock-fill" style={{ width: `${Math.min((product.stock / 100) * 100, 100)}%` }}></div>
                      </div>
                      <span className="stock-count">{product.stock || 0} units left</span>
                    </div>
                  </div>
                  <div className="product-card-footer">
                    <button className="card-btn edit" onClick={() => handleEdit(product)}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M17 3L21 7L7 21H3V17L17 3Z"/>
                      </svg>
                      Edit
                    </button>
                    <button className="card-btn delete" onClick={() => handleDelete(product._id)}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M4 7h16M10 11v6M14 11v6"/>
                        <path d="M5 7L6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12"/>
                      </svg>
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="pagination">
                <button 
                  onClick={() => fetchProducts(currentPage - 1)} 
                  disabled={currentPage === 1}
                  className="page-nav"
                >
                  ← Previous
                </button>
                <div className="page-numbers">
                  {[...Array(totalPages)].map((_, i) => (
                    <button
                      key={i}
                      onClick={() => fetchProducts(i + 1)}
                      className={`page-number ${currentPage === i + 1 ? 'active' : ''}`}
                    >
                      {i + 1}
                    </button>
                  ))}
                </div>
                <button 
                  onClick={() => fetchProducts(currentPage + 1)} 
                  disabled={currentPage === totalPages}
                  className="page-nav"
                >
                  Next →
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Modal Form */}
      {showForm && (
        <div className="modal-overlay" onClick={() => { setShowForm(false); setEditingProduct(null); }}>
          <div className="modal-container" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{editingProduct ? 'Edit Product' : 'Create New Product'}</h2>
              <button className="modal-close" onClick={() => { setShowForm(false); setEditingProduct(null); }}>✕</button>
            </div>
            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label>Product Name</label>
                <input
                  type="text"
                  placeholder="Enter product name"
                  value={formData.name}
                  onChange={(e) => setFormData({...formData, name: e.target.value})}
                  required
                />
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Price</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={formData.price}
                    onChange={(e) => setFormData({...formData, price: e.target.value})}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Stock</label>
                  <input
                    type="number"
                    placeholder="0"
                    value={formData.stock}
                    onChange={(e) => setFormData({...formData, stock: e.target.value})}
                  />
                </div>
              </div>
              <div className="form-group">
                <label>Category</label>
                <select
                  value={formData.category}
                  onChange={(e) => setFormData({...formData, category: e.target.value})}
                >
                  <option>Electronics</option>
                  <option>Clothing</option>
                  <option>Books</option>
                  <option>Food</option>
                  <option>Other</option>
                </select>
              </div>
              <div className="form-group">
                <label>Description</label>
                <textarea
                  placeholder="Product description..."
                  value={formData.description}
                  onChange={(e) => setFormData({...formData, description: e.target.value})}
                  rows="3"
                />
              </div>
              <div className="modal-actions">
                <button type="submit" className="submit-btn">
                  {editingProduct ? 'Update Product' : 'Create Product'}
                </button>
                <button type="button" className="cancel-btn" onClick={() => { setShowForm(false); setEditingProduct(null); }}>
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stats Modal */}
      {showStats && stats && (
        <div className="stats-modal-overlay" onClick={() => setShowStats(false)}>
          <div className="stats-modal-container" onClick={(e) => e.stopPropagation()}>
            <div className="stats-modal-header">
              <h2> Catalog Analytics</h2>
              <button className="stats-modal-close" onClick={() => setShowStats(false)}>✕</button>
            </div>
            <div className="stats-grid">
              <div className="analytics-card">
                <div className="analytics-value">{stats.totalProducts || 0}</div>
                <div className="analytics-label">Total Products</div>
              </div>
              <div className="analytics-card">
                <div className="analytics-value">{formatPrice(stats.averagePrice || 0)}</div>
                <div className="analytics-label">Average Price</div>
              </div>
              <div className="analytics-card">
                <div className="analytics-value">{formatNumber(stats.totalStock || 0)}</div>
                <div className="analytics-label">Total Stock</div>
              </div>
              <div className="analytics-card">
                <div className="analytics-value">{formatPrice(stats.minPrice || 0)}</div>
                <div className="analytics-label">Minimum Price</div>
              </div>
              <div className="analytics-card">
                <div className="analytics-value">{formatPrice(stats.maxPrice || 0)}</div>
                <div className="analytics-label">Maximum Price</div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;