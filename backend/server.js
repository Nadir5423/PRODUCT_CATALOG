require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const validator = require('validator');

const Product = require('./models/Product');

const app = express();


// Security middleware
app.use(helmet());
app.use(cors());
app.use(express.json());

// Rate limiting to prevent abuse
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Limit each IP to 100 requests
  message: { success: false, error: 'Too many requests, please try again later.' }
});
app.use('/api/', limiter);

// API Key authentication for write operations
const authenticateApiKey = (req, res, next) => {
  // Allow GET requests without API key (public read)
  if (req.method === 'GET') {
    return next();
  }
  
  const apiKey = req.headers['x-api-key'];
  const validApiKey = process.env.API_KEY;
  
  if (!apiKey) {
    return res.status(401).json({ 
      success: false, 
      error: 'API key is required for write operations' 
    });
  }
  
  if (apiKey !== validApiKey) {
    return res.status(401).json({ 
      success: false, 
      error: 'Invalid API key' 
    });
  }
  
  next();
};

app.use('/api/', authenticateApiKey);


const validateProduct = (req, res, next) => {
  const { name, price, category, description, stock } = req.body;
  const errors = [];
  
  // Name validation
  if (!name || name.trim().length < 2) {
    errors.push('Product name must be at least 2 characters');
  }
  if (name && name.trim().length > 100) {
    errors.push('Product name cannot exceed 100 characters');
  }
  
  // Price validation
  if (price === undefined || price === null) {
    errors.push('Price is required');
  } else if (isNaN(price) || price < 0) {
    errors.push('Price must be a positive number');
  } else if (price > 999999) {
    errors.push('Price cannot exceed 999999');
  }
  
  // Category validation
  const validCategories = ['Electronics', 'Clothing', 'Books', 'Food', 'Other'];
  if (!category) {
    errors.push('Category is required');
  } else if (!validCategories.includes(category)) {
    errors.push(`Category must be one of: ${validCategories.join(', ')}`);
  }
  
  // Stock validation
  if (stock !== undefined && (isNaN(stock) || stock < 0)) {
    errors.push('Stock must be a non-negative number');
  }
  
  // Description validation
  if (description && description.length > 500) {
    errors.push('Description cannot exceed 500 characters');
  }
  
  if (errors.length > 0) {
    return res.status(400).json({ success: false, errors });
  }
  
  next();
};

// ==================== MONGODB CONNECTION ====================

mongoose.connect(process.env.MONGODB_URI)
  .then(() => console.log('✅ MongoDB Atlas Connected'))
  .catch(err => console.error('❌ MongoDB Error:', err.message));

// ==================== 3. RESTful API ENDPOINTS ====================

// ===== CREATE - Add new product =====
app.post('/api/products', validateProduct, async (req, res) => {
  try {
    const product = new Product(req.body);
    await product.save();
    res.status(201).json({ 
      success: true, 
      data: product,
      message: 'Product created successfully'
    });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
});

// ===== READ ALL with PAGINATION =====
app.get('/api/products', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 6;
    const skip = (page - 1) * limit;
    
    const products = await Product.find()
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);
    
    const total = await Product.countDocuments();
    
    res.json({
      success: true,
      data: products,
      pagination: {
        currentPage: page,
        totalPages: Math.ceil(total / limit),
        totalItems: total,
        itemsPerPage: limit,
        hasNextPage: page < Math.ceil(total / limit),
        hasPrevPage: page > 1
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ===== SEARCH by name OR category =====
app.get('/api/products/search', async (req, res) => {
  try {
    const { name, category } = req.query;
    let searchQuery = {};
    
    // Search by product name (case-insensitive)
    if (name && name.trim()) {
      searchQuery.name = { $regex: name.trim(), $options: 'i' };
    }
    
    // Filter by category
    if (category && category !== 'All' && category !== 'all') {
      searchQuery.category = category;
    }
    
    const products = await Product.find(searchQuery)
      .sort({ createdAt: -1 });
    
    res.json({
      success: true,
      data: products,
      searchParams: { name: name || null, category: category || null },
      count: products.length
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ===== ADVANCED QUERY with MONGODB AGGREGATION =====
app.get('/api/products/advanced', async (req, res) => {
  try {
    const { minPrice, maxPrice, category, minStock } = req.query;
    
    // Build match stage for aggregation
    let matchStage = {};
    
    if (minPrice || maxPrice) {
      matchStage.price = {};
      if (minPrice) matchStage.price.$gte = parseFloat(minPrice);
      if (maxPrice) matchStage.price.$lte = parseFloat(maxPrice);
    }
    
    if (category && category !== 'All' && category !== 'all') {
      matchStage.category = category;
    }
    
    if (minStock) {
      matchStage.stock = { $gte: parseInt(minStock) };
    }
    
    // MongoDB Aggregation Pipeline - Advanced analytics
    const aggregationPipeline = [
      { $match: matchStage },
      {
        $facet: {
          // Overall statistics
          statistics: [
            {
              $group: {
                _id: null,
                totalProducts: { $sum: 1 },
                averagePrice: { $avg: '$price' },
                totalStock: { $sum: '$stock' },
                minPrice: { $min: '$price' },
                maxPrice: { $max: '$price' }
              }
            },
            {
              $project: {
                _id: 0,
                totalProducts: 1,
                averagePrice: { $round: ['$averagePrice', 2] },
                totalStock: 1,
                minPrice: 1,
                maxPrice: 1
              }
            }
          ],
          // Category breakdown
          categoryBreakdown: [
            {
              $group: {
                _id: '$category',
                count: { $sum: 1 },
                avgPrice: { $avg: '$price' },
                totalStock: { $sum: '$stock' }
              }
            },
            { $sort: { count: -1 } }
          ],
          // Price distribution buckets
          priceDistribution: [
            {
              $bucket: {
                groupBy: '$price',
                boundaries: [0, 50, 100, 200, 500, 1000],
                default: '1000+',
                output: {
                  count: { $sum: 1 },
                  totalValue: { $sum: '$price' }
                }
              }
            }
          ]
        }
      }
    ];
    
    const aggregationResult = await Product.aggregate(aggregationPipeline);
    
    // Get filtered products (limit for performance)
    let productsQuery = Product.find(matchStage);
    const products = await productsQuery.limit(100);
    
    res.json({
      success: true,
      data: products,
      analytics: {
        statistics: aggregationResult[0]?.statistics[0] || {
          totalProducts: 0,
          averagePrice: 0,
          totalStock: 0,
          minPrice: 0,
          maxPrice: 0
        },
        categoryBreakdown: aggregationResult[0]?.categoryBreakdown || [],
        priceDistribution: aggregationResult[0]?.priceDistribution || []
      },
      appliedFilters: { minPrice, maxPrice, category, minStock }
    });
    
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ===== READ single product =====
app.get('/api/products/:id', async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, error: 'Invalid product ID' });
    }
    
    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ success: false, error: 'Product not found' });
    }
    res.json({ success: true, data: product });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ===== UPDATE product =====
app.put('/api/products/:id', validateProduct, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, error: 'Invalid product ID' });
    }
    
    const product = await Product.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    );
    if (!product) {
      return res.status(404).json({ success: false, error: 'Product not found' });
    }
    res.json({ success: true, data: product, message: 'Product updated successfully' });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
});

// ===== DELETE product =====
app.delete('/api/products/:id', async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, error: 'Invalid product ID' });
    }
    
    const product = await Product.findByIdAndDelete(req.params.id);
    if (!product) {
      return res.status(404).json({ success: false, error: 'Product not found' });
    }
    res.json({ success: true, message: 'Product deleted successfully' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ===== Test endpoint =====
app.get('/api/test', (req, res) => {
  res.json({ 
    success: true, 
    message: 'API is working!',
    features: ['RESTful API', 'Search', 'Pagination', 'Aggregation', 'Security', 'Validation']
  });
});

// ==================== START SERVER ====================

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`\n Server running on http://localhost:${PORT}`);
  console.log(`\n API Endpoints:`);
  console.log(`   GET    /api/products           - Get all products (paginated)`);
  console.log(`   GET    /api/products/search    - Search by name/category`);
  console.log(`   GET    /api/products/advanced  - Advanced stats with aggregation`);
  console.log(`   GET    /api/products/:id       - Get single product`);
  console.log(`   POST   /api/products           - Create product (API key required)`);
  console.log(`   PUT    /api/products/:id       - Update product (API key required)`);
  console.log(`   DELETE /api/products/:id       - Delete product (API key required)`);
  console.log(`\n All requirements implemented:`);
  console.log(`   1. RESTful API`);
  console.log(`   2. Search by name/category`);
  console.log(`   3. Pagination`);
  console.log(`   4. MongoDB Aggregation`);
  console.log(`   5. API Security (Helmet + Rate Limit + API Key)`);
  console.log(`   6. Input Validation\n`);
});