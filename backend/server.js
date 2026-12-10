require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
const jwt = require('jsonwebtoken');

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

// Middleware للتحقق من صلاحية الأدمن
function verifyAdmin(req, res, next) {
  const auth = req.headers.authorization || '';
  const token = auth.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'Unauthorized' });
  try {
    jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

// تحويل أعمدة الداتابيس لشكل camelCase المطلوب في الفرونت إند
const mapProduct = (r) => ({
  id: r.id,
  title: r.title,
  category: r.category,
  price: Number(r.price),
  oldPrice: r.old_price ? Number(r.old_price) : undefined,
  description: r.description || '',
  sizes: r.sizes || [],
  colors: r.colors || [],
  featured: r.featured,
  createdAt: r.created_at,
});

const mapOrder = (r) => ({
  id: r.id,
  orderNumber: r.order_number,
  customerName: r.customer_name,
  phone: r.phone,
  governorate: r.governorate,
  address: r.address,
  items: r.items || [],
  subtotal: Number(r.subtotal),
  shippingCost: Number(r.shipping_cost),
  promoCode: r.promo_code || undefined,
  discountAmount: Number(r.discount_amount || 0),
  total: Number(r.total),
  status: r.status,
  createdAt: r.created_at,
});

// دالة مساعدة لحساب الخصم من قاعدة البيانات
async function calculatePromoDiscount(code, subtotal) {
  if (!code || !String(code).trim()) return null;
  const cleanCode = String(code).trim().toUpperCase();
  const { rows } = await pool.query(
    'SELECT * FROM promo_codes WHERE UPPER(code) = $1 AND active = TRUE',
    [cleanCode]
  );
  if (rows.length === 0) return null;

  const promo = rows[0];
  const orderSubtotal = Number(subtotal) || 0;
  let discountAmount =
    promo.discount_type === 'percent'
      ? Math.round((orderSubtotal * Number(promo.discount_value)) / 100)
      : Number(promo.discount_value);

  if (discountAmount > orderSubtotal) discountAmount = orderSubtotal;

  return {
    code: promo.code,
    discountType: promo.discount_type,
    discountValue: Number(promo.discount_value),
    discountAmount,
  };
}

// بيانات مساعدة للتحقق من الطلبات
const EGYPT_MOBILE_RE = /^01[0125]\d{8}$/;
const MAX_ITEM_QUANTITY = 100;
const ORDER_STATUSES = ['new', 'confirmed', 'with_rep', 'delivered', 'cancelled'];

const roundMoney = (n) => Math.round((Number(n) || 0) * 100) / 100;

// توحيد شكل رقم الموبايل المصري (يقبل +20 / 0020 / مسافات وشرطات)
function normalizePhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.startsWith('0020')) return `0${digits.slice(4)}`;
  if (digits.startsWith('20') && digits.length === 12) return `0${digits.slice(2)}`;
  return digits;
}

// رقم طلب غير متكرر: عشوائي لكن بيتأكد إنه مش مستخدم قبل كده
async function generateOrderNumber() {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const candidate = `MAI-${Math.floor(100000 + Math.random() * 900000)}`;
    const { rows } = await pool.query(
      'SELECT 1 FROM orders WHERE order_number = $1 LIMIT 1',
      [candidate]
    );
    if (rows.length === 0) return candidate;
  }
  return `MAI-${Date.now().toString(36).toUpperCase()}`;
}

/* ---------------- 1. AUTH ---------------- */
app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body;
  if (username === process.env.ADMIN_USER && password === process.env.ADMIN_PASS) {
    const token = jwt.sign({ role: 'admin' }, process.env.JWT_SECRET, { expiresIn: '7d' });
    return res.json({ token });
  }
  return res.status(401).json({ error: 'بيانات الدخول غير صحيحة' });
});

/* ---------------- 2. PRODUCTS ---------------- */
app.get('/api/products', async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM products ORDER BY created_at DESC');
    res.json(rows.map(mapProduct));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/products', verifyAdmin, async (req, res) => {
  try {
    const { title, category, price, oldPrice, description, sizes, colors, featured } = req.body;
    const { rows } = await pool.query(
      `INSERT INTO products (title, category, price, old_price, description, sizes, colors, featured)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [title, category, price, oldPrice || null, description, JSON.stringify(sizes || []), JSON.stringify(colors || []), Boolean(featured)]
    );
    res.status(201).json(mapProduct(rows[0]));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/products/:id', verifyAdmin, async (req, res) => {
  try {
    const { title, category, price, oldPrice, description, sizes, colors, featured } = req.body;
    const { rows } = await pool.query(
      `UPDATE products SET
        title = COALESCE($1, title),
        category = COALESCE($2, category),
        price = COALESCE($3, price),
        old_price = $4,
        description = COALESCE($5, description),
        sizes = COALESCE($6, sizes),
        colors = COALESCE($7, colors),
        featured = COALESCE($8, featured)
       WHERE id = $9 RETURNING *`,
      [
        title,
        category,
        price,
        oldPrice ?? null,
        description,
        sizes ? JSON.stringify(sizes) : null,
        colors ? JSON.stringify(colors) : null,
        featured,
        req.params.id,
      ]
    );
    res.json(mapProduct(rows[0]));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/products/:id', verifyAdmin, async (req, res) => {
  try {
    await pool.query('DELETE FROM products WHERE id = $1', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* ---------------- 3. SHIPPING ---------------- */
app.get('/api/shipping/governorates', async (req, res) => {
  try {
    const activeOnly = req.query.activeOnly === 'true';
    const query = activeOnly
      ? 'SELECT * FROM governorates WHERE COALESCE(active, TRUE) = TRUE ORDER BY id ASC'
      : 'SELECT * FROM governorates ORDER BY id ASC';
    const { rows } = await pool.query(query);
    res.json(
      rows.map((r) => ({
        id: String(r.id),
        name: r.name,
        shippingCost: Number(r.shipping_cost),
        active: r.active !== false,
      }))
    );
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/shipping/governorates/:id', verifyAdmin, async (req, res) => {
  try {
    const { shippingCost, active } = req.body || {};
    const parsedCost =
      shippingCost !== undefined &&
      shippingCost !== null &&
      String(shippingCost).trim() !== '' &&
      !Number.isNaN(Number(shippingCost))
        ? Number(shippingCost)
        : null;

    const parsedActive = typeof active === 'boolean' ? active : null;

    if (parsedCost === null && parsedActive === null) {
      return res.status(400).json({ error: 'لا توجد بيانات صالحة للتحديث' });
    }

    if (parsedCost !== null && parsedCost < 0) {
      return res.status(400).json({ error: 'تكلفة الشحن يجب أن تكون صفر أو أكثر' });
    }

    const { rows } = await pool.query(
      `UPDATE governorates SET
        shipping_cost = COALESCE($1, shipping_cost),
        active = COALESCE($2, active)
       WHERE id = $3 RETURNING *`,
      [parsedCost, parsedActive, req.params.id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Governorate not found' });
    }
    const r = rows[0];
    res.json({
      id: String(r.id),
      name: r.name,
      shippingCost: Number(r.shipping_cost),
      active: r.active !== false,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/* ---------------- 4. ORDERS ---------------- */
app.get('/api/orders', verifyAdmin, async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM orders ORDER BY created_at DESC');
    res.json(rows.map(mapOrder));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/orders', async (req, res) => {
  try {
    const { customerName, phone, governorate, address, items, total, promoCode } = req.body || {};

    // 1) التحقق من بيانات العميل
    const cleanName = String(customerName || '').trim();
    if (!cleanName) {
      return res.status(400).json({ error: 'الاسم مطلوب' });
    }

    const cleanPhone = normalizePhone(phone);
    if (!EGYPT_MOBILE_RE.test(cleanPhone)) {
      return res
        .status(400)
        .json({ error: 'رقم الموبايل غير صحيح (لازم 11 رقم مصري يبدأ بـ 010 أو 011 أو 012 أو 015)' });
    }

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'الطلب لازم يحتوي على منتج واحد على الأقل' });
    }

    const requestedItems = [];
    for (const rawItem of items) {
      const productId = String((rawItem && rawItem.productId) || '').trim();
      const quantity = Number(rawItem && rawItem.quantity);
      if (!productId) {
        return res.status(400).json({ error: 'منتج غير معروف في الطلب' });
      }
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_ITEM_QUANTITY) {
        return res.status(400).json({ error: 'كمية المنتج غير صحيحة' });
      }
      requestedItems.push({ productId, quantity, rawItem });
    }

    // 2) الشحن من الداتابيز
    const govRes = await pool.query(
      'SELECT name, shipping_cost, COALESCE(active, TRUE) AS active FROM governorates WHERE name = $1 LIMIT 1',
      [governorate]
    );
    if (govRes.rows.length === 0 || govRes.rows[0].active === false) {
      return res.status(400).json({ error: 'الشحن لهذه المحافظة متوقف حالياً' });
    }
    const verifiedShippingCost = Number(govRes.rows[0].shipping_cost);

    // 3) أسعار المنتجات من الداتابيز (مش من المتصفح)
    const productIds = [...new Set(requestedItems.map((item) => item.productId))];
    const placeholders = productIds.map((_, idx) => `$${idx + 1}`).join(', ');
    const productsRes = await pool.query(
      `SELECT id, title, price, sizes, colors FROM products WHERE id::text IN (${placeholders})`,
      productIds
    );
    const productsById = new Map(productsRes.rows.map((r) => [String(r.id), r]));

    const verifiedItems = [];
    let verifiedSubtotal = 0;
    for (const { productId, quantity, rawItem } of requestedItems) {
      const product = productsById.get(productId);
      if (!product) {
        return res
          .status(400)
          .json({ error: 'أحد المنتجات في السلة لم يعد متاحاً، من فضلك حدّثي الصفحة وحاولي تاني' });
      }
      const price = Number(product.price);

      // اللون والمقاس لازم يكونوا من اللي المنتج عارضهم فعلاً
      const productColors = Array.isArray(product.colors) ? product.colors : [];
      const productSizes = Array.isArray(product.sizes) ? product.sizes : [];

      const wantedColor = String(rawItem.colorName || '').trim();
      const matchedColor = productColors.find(
        (color) => String((color && color.name) || '').trim() === wantedColor
      );
      if (productColors.length > 0 && !matchedColor) {
        return res
          .status(400)
          .json({ error: 'اللون المختار مش متاح للمنتج ده، من فضلك اختاري لون تاني' });
      }

      const wantedSize = String(rawItem.size || '').trim();
      const sizeAvailable = productSizes.some(
        (size) => String(size || '').trim() === wantedSize
      );
      if (productSizes.length > 0 && !sizeAvailable) {
        return res
          .status(400)
          .json({ error: 'المقاس المختار مش متاح للمنتج ده، من فضلك اختاري مقاس تاني' });
      }

      verifiedSubtotal += price * quantity;
      verifiedItems.push({
        productId,
        title: product.title,
        price,
        colorName: matchedColor ? matchedColor.name : rawItem.colorName,
        colorHex: matchedColor ? matchedColor.hex : rawItem.colorHex,
        size: rawItem.size,
        image: (matchedColor && matchedColor.image) || rawItem.image,
        quantity,
      });
    }
    verifiedSubtotal = roundMoney(verifiedSubtotal);

    // 4) كود الخصم والإجمالي بيتحسبوا على السيرفر
    const validPromo = await calculatePromoDiscount(promoCode, verifiedSubtotal);
    const appliedCode = validPromo ? validPromo.code : null;
    const discountAmount = validPromo ? validPromo.discountAmount : 0;
    const finalTotal = roundMoney(
      Math.max(0, verifiedSubtotal - discountAmount) + verifiedShippingCost
    );

    // 5) لو المتصفح بعت إجمالي مختلف عن المحسوب، نرفض الطلب
    const claimedTotal = Number(total);
    if (Number.isFinite(claimedTotal) && Math.abs(claimedTotal - finalTotal) > 0.5) {
      return res
        .status(400)
        .json({ error: 'إجمالي الطلب غير مطابق، من فضلك حدّثي الصفحة وحاولي تاني' });
    }

    // 6) الحفظ برقم طلب متأكد إنه مش مستخدم
    let inserted = null;
    for (let attempt = 0; attempt < 3 && !inserted; attempt += 1) {
      const orderNumber = await generateOrderNumber();
      try {
        const { rows } = await pool.query(
          `INSERT INTO orders (order_number, customer_name, phone, governorate, address, items, subtotal, shipping_cost, promo_code, discount_amount, total)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING *`,
          [
            orderNumber,
            cleanName,
            cleanPhone,
            governorate,
            address,
            JSON.stringify(verifiedItems),
            verifiedSubtotal,
            verifiedShippingCost,
            appliedCode,
            discountAmount,
            finalTotal,
          ]
        );
        inserted = rows[0];
      } catch (err) {
        if (err.code !== '23505' || attempt === 2) throw err;
      }
    }

    res.status(201).json(mapOrder(inserted));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/orders/track', async (req, res) => {
  try {
    const q = (req.query.q || '').trim();
    const { rows } = await pool.query(
      'SELECT * FROM orders WHERE order_number ILIKE $1 OR phone = $2 ORDER BY created_at DESC',
      [q, q]
    );
    res.json(rows.map(mapOrder));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

async function updateOrderStatus(req, res) {
  try {
    const { status } = req.body || {};
    if (!ORDER_STATUSES.includes(status)) {
      return res.status(400).json({ error: 'حالة الطلب غير صحيحة' });
    }
    const { rows } = await pool.query(
      'UPDATE orders SET status = $1 WHERE id = $2 RETURNING *',
      [status, req.params.id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'الطلب غير موجود' });
    }
    res.json(mapOrder(rows[0]));
  } catch (err) {
    // 22P02 = id غير صالح (مثلاً مش UUID)، يعني الطلب مش موجود
    if (err.code === '22P02') {
      return res.status(404).json({ error: 'الطلب غير موجود' });
    }
    res.status(500).json({ error: err.message });
  }
}

app.patch('/api/orders/:id/status', verifyAdmin, updateOrderStatus);
app.put('/api/orders/:id/status', verifyAdmin, updateOrderStatus);

// حذف طلب واحد - للأدمن بس
app.delete('/api/orders/:id', verifyAdmin, async (req, res) => {
  try {
    const { rows } = await pool.query(
      'DELETE FROM orders WHERE id = $1 RETURNING id',
      [req.params.id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'الطلب غير موجود' });
    }
    res.json({ deleted: true, id: rows[0].id });
  } catch (err) {
    // 22P02 = id غير صالح (مثلاً مش UUID)، يعني الطلب مش موجود
    if (err.code === '22P02') {
      return res.status(404).json({ error: 'الطلب غير موجود' });
    }
    res.status(500).json({ error: err.message });
  }
});

/* ---------------- 5. PROMO CODES ---------------- */
app.post('/api/promo-codes/validate', async (req, res) => {
  try {
    const { code, subtotal } = req.body;
    if (!code || !String(code).trim()) {
      return res.status(400).json({ error: 'يرجى إدخال كود الخصم' });
    }
    const validPromo = await calculatePromoDiscount(code, subtotal);
    if (!validPromo) {
      return res.status(404).json({ error: 'كود الخصم غير صحيح أو منتهي الصلاحية' });
    }
    res.json(validPromo);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/promo-codes', verifyAdmin, async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM promo_codes ORDER BY created_at DESC');
    res.json(
      rows.map((r) => ({
        id: r.id,
        code: r.code,
        discountType: r.discount_type,
        discountValue: Number(r.discount_value),
        active: r.active,
        createdAt: r.created_at,
      }))
    );
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/promo-codes', verifyAdmin, async (req, res) => {
  try {
    const { code, discountType, discountValue } = req.body;
    if (!code || !discountType || !discountValue || Number(discountValue) <= 0) {
      return res.status(400).json({ error: 'بيانات كود الخصم غير مكتملة' });
    }
    const cleanCode = String(code).trim().toUpperCase();
    const { rows } = await pool.query(
      `INSERT INTO promo_codes (code, discount_type, discount_value, active)
       VALUES ($1, $2, $3, TRUE) RETURNING *`,
      [cleanCode, discountType, Number(discountValue)]
    );
    const r = rows[0];
    res.status(201).json({
      id: r.id,
      code: r.code,
      discountType: r.discount_type,
      discountValue: Number(r.discount_value),
      active: r.active,
      createdAt: r.created_at,
    });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(400).json({ error: 'هذا الكود موجود بالفعل' });
    }
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/promo-codes/:id', verifyAdmin, async (req, res) => {
  try {
    const { active } = req.body;
    const { rows } = await pool.query(
      'UPDATE promo_codes SET active = $1 WHERE id = $2 RETURNING *',
      [Boolean(active), req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Promo code not found' });
    res.json({ success: true, active: rows[0].active });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/promo-codes/:id', verifyAdmin, async (req, res) => {
  try {
    await pool.query('DELETE FROM promo_codes WHERE id = $1', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

if (!process.env.VERCEL) {
  const PORT = process.env.PORT || 5000;
  app.listen(PORT, () => console.log(`MAI Store Backend running on http://localhost:${PORT}`));
}

module.exports = app;