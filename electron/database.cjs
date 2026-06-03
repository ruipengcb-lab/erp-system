const { app, ipcMain, dialog } = require('electron')
const { DatabaseSync } = require('node:sqlite')
const crypto = require('crypto')
const fs = require('fs')
const path = require('path')

let db

function getDbPath() {
  return path.join(app.getPath('userData'), 'erp.sqlite')
}

function now() {
  return new Date().toISOString()
}

function toNumber(value) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

const roleNames = {
  admin: '系统管理员',
  manager: '店长/主管',
  warehouse: '仓库',
  sales: '销售',
  viewer: '只读',
}

const rolePermissions = {
  admin: ['all'],
  manager: ['all'],
  warehouse: ['product:write', 'supplier:write', 'purchase:write', 'stock:write', 'export'],
  sales: ['customer:write', 'sale:write', 'export'],
  viewer: [],
}

const defaultAdminPassword = 'Erp@2026'

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(String(password || ''), salt, 64).toString('hex')
  return { salt, hash }
}

function verifyPassword(password, salt, hash) {
  const next = hashPassword(password, salt).hash
  return crypto.timingSafeEqual(Buffer.from(next, 'hex'), Buffer.from(hash, 'hex'))
}

function connect() {
  if (db) return db

  const dbPath = getDbPath()
  db = new DatabaseSync(dbPath)
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category TEXT DEFAULT '',
      spec TEXT DEFAULT '',
      purchase_price REAL DEFAULT 0,
      sale_price REAL DEFAULT 0,
      stock INTEGER DEFAULT 0,
      low_stock INTEGER DEFAULT 5,
      image_data TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      phone TEXT DEFAULT '',
      address TEXT DEFAULT '',
      note TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS suppliers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      contact TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS purchases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      supplier_id INTEGER,
      date TEXT NOT NULL,
      total REAL NOT NULL,
      note TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS purchase_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      purchase_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      quantity INTEGER NOT NULL,
      price REAL NOT NULL,
      amount REAL NOT NULL,
      FOREIGN KEY (purchase_id) REFERENCES purchases(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS sales (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER,
      date TEXT NOT NULL,
      total REAL NOT NULL,
      cost REAL NOT NULL,
      profit REAL NOT NULL,
      note TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS sale_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sale_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      quantity INTEGER NOT NULL,
      price REAL NOT NULL,
      cost_price REAL NOT NULL,
      amount REAL NOT NULL,
      cost REAL NOT NULL,
      FOREIGN KEY (sale_id) REFERENCES sales(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS stock_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      type TEXT NOT NULL,
      change_qty INTEGER NOT NULL,
      before_stock INTEGER NOT NULL,
      after_stock INTEGER NOT NULL,
      source_type TEXT NOT NULL,
      source_id INTEGER,
      source_label TEXT DEFAULT '',
      operated_at TEXT NOT NULL,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'sales',
      password_hash TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      action TEXT NOT NULL,
      target_type TEXT DEFAULT '',
      target_id INTEGER,
      detail TEXT DEFAULT '',
      operated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );
  `)

  migrate()
  seedData()
  return db
}

function migrate() {
  addColumnIfMissing('purchases', 'status', "TEXT NOT NULL DEFAULT 'active'")
  addColumnIfMissing('purchases', 'voided_at', 'TEXT')
  addColumnIfMissing('purchases', 'void_reason', "TEXT DEFAULT ''")
  addColumnIfMissing('sales', 'status', "TEXT NOT NULL DEFAULT 'active'")
  addColumnIfMissing('sales', 'voided_at', 'TEXT')
  addColumnIfMissing('sales', 'void_reason', "TEXT DEFAULT ''")
  addColumnIfMissing('products', 'image_data', "TEXT DEFAULT ''")
  rotateDefaultAdminPasswordIfNeeded()
}

function addColumnIfMissing(table, column, definition) {
  const exists = db.prepare(`PRAGMA table_info(${table})`).all().some((item) => item.name === column)
  if (!exists) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`)
}

function seedData() {
  seedUsers()
  const count = db.prepare('SELECT COUNT(*) AS count FROM products').get().count
  if (count > 0) return

  const stamp = now()
  const insertProduct = db.prepare(`
    INSERT INTO products (name, category, spec, purchase_price, sale_price, stock, low_stock, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  const insertCustomer = db.prepare(`
    INSERT INTO customers (name, phone, address, note, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `)
  const insertSupplier = db.prepare(`
    INSERT INTO suppliers (name, contact, phone, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?)
  `)

  insertProduct.run('办公打印纸 A4', '办公耗材', '70g 500张/包', 18, 28, 120, 20, stamp, stamp)
  insertProduct.run('无线扫码枪', '设备', 'USB 2.4G', 86, 138, 12, 5, stamp, stamp)
  insertProduct.run('收银小票纸', '耗材', '80x60mm', 3.2, 5.8, 48, 50, stamp, stamp)
  insertCustomer.run('晨光便利店', '13800000001', '东城区民安路 18 号', '月结客户', stamp, stamp)
  insertSupplier.run('华东办公供应链', '李经理', '021-60000001', stamp, stamp)
}

function seedUsers() {
  const count = db.prepare('SELECT COUNT(*) AS count FROM users').get().count
  if (count > 0) return
  const stamp = now()
  const password = hashPassword(defaultAdminPassword)
  db.prepare(`
    INSERT INTO users (username, name, role, password_hash, password_salt, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run('admin', '管理员', 'admin', password.hash, password.salt, 'active', stamp, stamp)
}

function rotateDefaultAdminPasswordIfNeeded() {
  const admin = db.prepare('SELECT * FROM users WHERE username = ?').get('admin')
  if (!admin) return
  if (!verifyPassword('admin123', admin.password_salt, admin.password_hash)) return
  const stamp = now()
  const password = hashPassword(defaultAdminPassword)
  db.prepare('UPDATE users SET password_hash = ?, password_salt = ?, updated_at = ? WHERE id = ?')
    .run(password.hash, password.salt, stamp, admin.id)
}

function rows(sql, params = []) {
  return connect().prepare(sql).all(...params)
}

function publicUser(user) {
  if (!user) return null
  return {
    id: user.id,
    username: user.username,
    name: user.name,
    role: user.role,
    role_name: roleNames[user.role] || user.role,
    status: user.status,
  }
}

function loadData() {
  return {
    products: rows('SELECT * FROM products ORDER BY id DESC'),
    customers: rows('SELECT * FROM customers ORDER BY id DESC'),
    suppliers: rows('SELECT * FROM suppliers ORDER BY id DESC'),
    users: rows('SELECT id, username, name, role, status, created_at, updated_at FROM users ORDER BY id DESC'),
    auditLogs: rows(`
      SELECT a.*, u.name AS user_name, u.username
      FROM audit_logs a
      LEFT JOIN users u ON u.id = a.user_id
      ORDER BY a.operated_at DESC, a.id DESC
      LIMIT 200
    `),
    purchases: rows(`
      SELECT p.*, s.name AS supplier_name
      FROM purchases p
      LEFT JOIN suppliers s ON s.id = p.supplier_id
      ORDER BY p.date DESC, p.id DESC
    `),
    purchaseItems: rows('SELECT * FROM purchase_items ORDER BY id DESC'),
    sales: rows(`
      SELECT s.*, c.name AS customer_name
      FROM sales s
      LEFT JOIN customers c ON c.id = s.customer_id
      ORDER BY s.date DESC, s.id DESC
    `),
    saleItems: rows('SELECT * FROM sale_items ORDER BY id DESC'),
    stockLogs: rows(`
      SELECT l.*, p.name AS product_name, p.category AS product_category, p.spec AS product_spec
      FROM stock_logs l
      LEFT JOIN products p ON p.id = l.product_id
      ORDER BY l.operated_at DESC, l.id DESC
    `),
  }
}

function getOperator(payload = {}) {
  const id = Number(payload.operator_id || payload.operatorId || 0)
  if (!id) throw new Error('请先登录')
  const user = connect().prepare('SELECT * FROM users WHERE id = ?').get(id)
  if (!user || user.status !== 'active') throw new Error('当前用户不可用，请重新登录')
  return user
}

function can(user, permission) {
  const permissions = rolePermissions[user.role] || []
  return permissions.includes('all') || permissions.includes(permission)
}

function requirePermission(payload, permission) {
  const user = getOperator(payload)
  if (!can(user, permission)) throw new Error(`没有权限：${permission}`)
  return user
}

function addAuditLog(database, user, action, targetType = '', targetId = null, detail = '') {
  database.prepare(`
    INSERT INTO audit_logs (user_id, action, target_type, target_id, detail, operated_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(user?.id || null, action, targetType, targetId, detail, now())
}

function addStockLog(database, log) {
  database.prepare(`
    INSERT INTO stock_logs (
      product_id, type, change_qty, before_stock, after_stock,
      source_type, source_id, source_label, operated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    log.product_id,
    log.type,
    log.change_qty,
    log.before_stock,
    log.after_stock,
    log.source_type,
    log.source_id ?? null,
    log.source_label || '',
    log.operated_at || now(),
  )
}

function login(_, credentials = {}) {
  const username = String(credentials.username || '').trim()
  const password = String(credentials.password || '')
  if (!username || !password) throw new Error('请输入账号和密码')
  const user = connect().prepare('SELECT * FROM users WHERE username = ?').get(username)
  if (!user || user.status !== 'active' || !verifyPassword(password, user.password_salt, user.password_hash)) {
    throw new Error('账号或密码不正确')
  }
  addAuditLog(connect(), user, '登录', 'user', user.id, '用户登录系统')
  return { user: publicUser(user), data: loadData(), roles: roleNames }
}

function saveUser(_, payload = {}) {
  const operator = requirePermission(payload, 'user:write')
  const item = payload.item || payload
  const database = connect()
  const stamp = now()
  const username = String(item.username || '').trim()
  const name = String(item.name || '').trim()
  const role = item.role || 'sales'
  const status = item.status || 'active'
  if (!username || !name) throw new Error('账号和姓名不能为空')
  if (!roleNames[role]) throw new Error('角色不正确')

  if (item.id) {
    const existing = database.prepare('SELECT * FROM users WHERE id = ?').get(item.id)
    if (!existing) throw new Error('用户不存在')
    if (Number(item.id) === operator.id && status !== 'active') throw new Error('不能停用当前登录用户')
    if (item.password) {
      const password = hashPassword(item.password)
      database.prepare(`
        UPDATE users
        SET username = ?, name = ?, role = ?, status = ?, password_hash = ?, password_salt = ?, updated_at = ?
        WHERE id = ?
      `).run(username, name, role, status, password.hash, password.salt, stamp, item.id)
    } else {
      database.prepare('UPDATE users SET username = ?, name = ?, role = ?, status = ?, updated_at = ? WHERE id = ?')
        .run(username, name, role, status, stamp, item.id)
    }
    addAuditLog(database, operator, '保存用户', 'user', item.id, username)
  } else {
    if (!item.password) throw new Error('新用户必须设置密码')
    const password = hashPassword(item.password)
    const id = database.prepare(`
      INSERT INTO users (username, name, role, password_hash, password_salt, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(username, name, role, password.hash, password.salt, status, stamp, stamp).lastInsertRowid
    addAuditLog(database, operator, '新增用户', 'user', id, username)
  }
  return loadData()
}

function deleteUser(_, payload = {}) {
  const operator = requirePermission(payload, 'user:write')
  const id = Number(payload.id)
  if (id === operator.id) throw new Error('不能删除当前登录用户')
  connect().prepare('DELETE FROM users WHERE id = ?').run(id)
  addAuditLog(connect(), operator, '删除用户', 'user', id, '')
  return loadData()
}

function saveProduct(_, item) {
  const operator = requirePermission(item, 'product:write')
  const database = connect()
  const stamp = now()
  if (item.id) {
    database.exec('BEGIN')
    try {
      const current = database.prepare('SELECT stock FROM products WHERE id = ?').get(item.id)
      if (!current) throw new Error('商品不存在')
      const nextStock = Math.trunc(toNumber(item.stock))
      database.prepare(`
        UPDATE products
        SET name = ?, category = ?, spec = ?, purchase_price = ?, sale_price = ?, stock = ?, low_stock = ?, image_data = ?, updated_at = ?
        WHERE id = ?
      `).run(
        item.name,
        item.category || '',
        item.spec || '',
        toNumber(item.purchase_price),
        toNumber(item.sale_price),
        nextStock,
        Math.trunc(toNumber(item.low_stock)),
        item.image_data || '',
        stamp,
        item.id,
      )
      if (current.stock !== nextStock) {
        addStockLog(database, {
          product_id: item.id,
          type: 'manual',
          change_qty: nextStock - current.stock,
          before_stock: current.stock,
          after_stock: nextStock,
          source_type: '商品编辑',
          source_id: item.id,
          source_label: '商品资料直接修改库存',
          operated_at: stamp,
        })
      }
      addAuditLog(database, operator, '保存商品', 'product', item.id, item.name || '')
      database.exec('COMMIT')
    } catch (error) {
      database.exec('ROLLBACK')
      throw error
    }
  } else {
    database.exec('BEGIN')
    try {
      const initialStock = Math.trunc(toNumber(item.stock))
      const productId = database.prepare(`
        INSERT INTO products (name, category, spec, purchase_price, sale_price, stock, low_stock, image_data, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        item.name,
        item.category || '',
        item.spec || '',
        toNumber(item.purchase_price),
        toNumber(item.sale_price),
        initialStock,
        Math.trunc(toNumber(item.low_stock)),
        item.image_data || '',
        stamp,
        stamp,
      ).lastInsertRowid
      if (initialStock !== 0) {
        addStockLog(database, {
          product_id: productId,
          type: 'initial',
          change_qty: initialStock,
          before_stock: 0,
          after_stock: initialStock,
          source_type: '期初库存',
          source_id: productId,
          source_label: '新增商品初始库存',
          operated_at: stamp,
        })
      }
      addAuditLog(database, operator, '新增商品', 'product', productId, item.name || '')
      database.exec('COMMIT')
    } catch (error) {
      database.exec('ROLLBACK')
      throw error
    }
  }
  return loadData()
}

function voidPurchase(_, payload) {
  const operator = requirePermission(payload, 'purchase:write')
  const database = connect()
  const stamp = now()
  const purchaseId = Number(payload.id)
  database.exec('BEGIN')
  try {
    const purchase = database.prepare('SELECT id, status FROM purchases WHERE id = ?').get(purchaseId)
    if (!purchase) throw new Error('采购单不存在')
    if (purchase.status === 'voided') throw new Error('采购单已经作废')
    const items = database.prepare('SELECT * FROM purchase_items WHERE purchase_id = ?').all(purchaseId)
    const getStock = database.prepare('SELECT stock FROM products WHERE id = ?')
    const updateStock = database.prepare('UPDATE products SET stock = ?, updated_at = ? WHERE id = ?')

    items.forEach((item) => {
      const before = getStock.get(item.product_id).stock
      const after = before - item.quantity
      updateStock.run(after, stamp, item.product_id)
      addStockLog(database, {
        product_id: item.product_id,
        type: 'purchase_void',
        change_qty: -item.quantity,
        before_stock: before,
        after_stock: after,
        source_type: '采购作废',
        source_id: purchaseId,
        source_label: `采购单 #${purchaseId}`,
        operated_at: stamp,
      })
    })
    database.prepare("UPDATE purchases SET status = 'voided', voided_at = ?, void_reason = ? WHERE id = ?")
      .run(stamp, payload.reason || '作废采购单', purchaseId)
    addAuditLog(database, operator, '作废采购单', 'purchase', purchaseId, payload.reason || '')
    database.exec('COMMIT')
  } catch (error) {
    database.exec('ROLLBACK')
    throw error
  }
  return loadData()
}

function voidSale(_, payload) {
  const operator = requirePermission(payload, 'sale:write')
  const database = connect()
  const stamp = now()
  const saleId = Number(payload.id)
  database.exec('BEGIN')
  try {
    const sale = database.prepare('SELECT id, status FROM sales WHERE id = ?').get(saleId)
    if (!sale) throw new Error('销售单不存在')
    if (sale.status === 'voided') throw new Error('销售单已经作废')
    const items = database.prepare('SELECT * FROM sale_items WHERE sale_id = ?').all(saleId)
    const getStock = database.prepare('SELECT stock FROM products WHERE id = ?')
    const updateStock = database.prepare('UPDATE products SET stock = ?, updated_at = ? WHERE id = ?')

    items.forEach((item) => {
      const before = getStock.get(item.product_id).stock
      const after = before + item.quantity
      updateStock.run(after, stamp, item.product_id)
      addStockLog(database, {
        product_id: item.product_id,
        type: 'sale_void',
        change_qty: item.quantity,
        before_stock: before,
        after_stock: after,
        source_type: '销售作废',
        source_id: saleId,
        source_label: `销售单 #${saleId}`,
        operated_at: stamp,
      })
    })
    database.prepare("UPDATE sales SET status = 'voided', voided_at = ?, void_reason = ? WHERE id = ?")
      .run(stamp, payload.reason || '作废销售单', saleId)
    addAuditLog(database, operator, '作废销售单', 'sale', saleId, payload.reason || '')
    database.exec('COMMIT')
  } catch (error) {
    database.exec('ROLLBACK')
    throw error
  }
  return loadData()
}

async function backupDatabase(_, payload = {}) {
  requirePermission(payload, 'export')
  const database = connect()
  database.exec('PRAGMA wal_checkpoint(FULL)')
  const result = await dialog.showSaveDialog({
    title: '备份数据库',
    defaultPath: `erp-backup-${new Date().toISOString().slice(0, 10)}.db`,
    filters: [{ name: '数据备份文件', extensions: ['db', 'sqlite'] }],
  })
  if (result.canceled || !result.filePath) return { canceled: true }
  fs.copyFileSync(getDbPath(), result.filePath)
  return { canceled: false, filePath: result.filePath }
}

async function restoreDatabase(_, payload = {}) {
  requirePermission(payload, 'user:write')
  const result = await dialog.showOpenDialog({
    title: '恢复数据库',
    properties: ['openFile'],
    filters: [{ name: '数据备份文件', extensions: ['db', 'sqlite'] }],
  })
  if (result.canceled || !result.filePaths[0]) return { canceled: true }
  if (db) {
    db.close()
    db = null
  }
  fs.copyFileSync(result.filePaths[0], getDbPath())
  connect()
  return { canceled: false, data: loadData() }
}

function saveCustomer(_, item) {
  const operator = requirePermission(item, 'customer:write')
  const stamp = now()
  if (item.id) {
    connect().prepare('UPDATE customers SET name = ?, phone = ?, address = ?, note = ?, updated_at = ? WHERE id = ?')
      .run(item.name, item.phone || '', item.address || '', item.note || '', stamp, item.id)
  } else {
    connect().prepare('INSERT INTO customers (name, phone, address, note, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(item.name, item.phone || '', item.address || '', item.note || '', stamp, stamp)
  }
  addAuditLog(connect(), operator, item.id ? '保存客户' : '新增客户', 'customer', item.id || null, item.name || '')
  return loadData()
}

function saveSupplier(_, item) {
  const operator = requirePermission(item, 'supplier:write')
  const stamp = now()
  if (item.id) {
    connect().prepare('UPDATE suppliers SET name = ?, contact = ?, phone = ?, updated_at = ? WHERE id = ?')
      .run(item.name, item.contact || '', item.phone || '', stamp, item.id)
  } else {
    connect().prepare('INSERT INTO suppliers (name, contact, phone, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
      .run(item.name, item.contact || '', item.phone || '', stamp, stamp)
  }
  addAuditLog(connect(), operator, item.id ? '保存供应商' : '新增供应商', 'supplier', item.id || null, item.name || '')
  return loadData()
}

function deleteById(table, payload = {}) {
  const permissions = {
    products: 'product:write',
    customers: 'customer:write',
    suppliers: 'supplier:write',
  }
  const operator = requirePermission(payload, permissions[table])
  const id = Number(payload.id || payload)
  connect().prepare(`DELETE FROM ${table} WHERE id = ?`).run(id)
  addAuditLog(connect(), operator, '删除资料', table, id, '')
  return loadData()
}

function createPurchase(_, order) {
  const operator = requirePermission(order, 'purchase:write')
  const database = connect()
  const stamp = now()
  const items = order.items.filter((item) => item.product_id && toNumber(item.quantity) > 0)
  if (items.length === 0) throw new Error('采购单至少需要一条商品明细')

  database.exec('BEGIN')
  try {
    const normalized = items.map((item) => ({
      product_id: Number(item.product_id),
      quantity: Math.trunc(toNumber(item.quantity)),
      price: toNumber(item.price),
    }))
    const total = normalized.reduce((sum, item) => sum + item.quantity * item.price, 0)
    const purchaseId = database.prepare('INSERT INTO purchases (supplier_id, date, total, note, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(order.supplier_id || null, order.date, total, order.note || '', stamp).lastInsertRowid
    const addItem = database.prepare('INSERT INTO purchase_items (purchase_id, product_id, quantity, price, amount) VALUES (?, ?, ?, ?, ?)')
    const updateStock = database.prepare('UPDATE products SET stock = stock + ?, purchase_price = ?, updated_at = ? WHERE id = ?')
    const getStock = database.prepare('SELECT stock FROM products WHERE id = ?')

    normalized.forEach((item) => {
      const before = getStock.get(item.product_id).stock
      const after = before + item.quantity
      addItem.run(purchaseId, item.product_id, item.quantity, item.price, item.quantity * item.price)
      updateStock.run(item.quantity, item.price, stamp, item.product_id)
      addStockLog(database, {
        product_id: item.product_id,
        type: 'purchase',
        change_qty: item.quantity,
        before_stock: before,
        after_stock: after,
        source_type: '采购入库',
        source_id: purchaseId,
        source_label: `采购单 #${purchaseId}`,
        operated_at: stamp,
      })
    })
    addAuditLog(database, operator, '采购入库', 'purchase', purchaseId, `合计 ${total}`)
    database.exec('COMMIT')
  } catch (error) {
    database.exec('ROLLBACK')
    throw error
  }

  return loadData()
}

function createSale(_, order) {
  const operator = requirePermission(order, 'sale:write')
  const database = connect()
  const stamp = now()
  const items = order.items.filter((item) => item.product_id && toNumber(item.quantity) > 0)
  if (items.length === 0) throw new Error('销售单至少需要一条商品明细')

  database.exec('BEGIN')
  try {
    const getProduct = database.prepare('SELECT id, name, purchase_price, stock FROM products WHERE id = ?')
    const normalized = items.map((item) => {
      const product = getProduct.get(Number(item.product_id))
      if (!product) throw new Error('商品不存在')
      const quantity = Math.trunc(toNumber(item.quantity))
      if (product.stock < quantity) throw new Error(`${product.name} 库存不足，当前仅 ${product.stock}`)
      const price = toNumber(item.price)
      const costPrice = toNumber(product.purchase_price)
      return {
        product_id: product.id,
        quantity,
        price,
        cost_price: costPrice,
        amount: quantity * price,
        cost: quantity * costPrice,
      }
    })

    const total = normalized.reduce((sum, item) => sum + item.amount, 0)
    const cost = normalized.reduce((sum, item) => sum + item.cost, 0)
    const saleId = database.prepare('INSERT INTO sales (customer_id, date, total, cost, profit, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(order.customer_id || null, order.date, total, cost, total - cost, order.note || '', stamp).lastInsertRowid
    const addItem = database.prepare(`
      INSERT INTO sale_items (sale_id, product_id, quantity, price, cost_price, amount, cost)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    const updateStock = database.prepare('UPDATE products SET stock = stock - ?, updated_at = ? WHERE id = ?')
    const getStock = database.prepare('SELECT stock FROM products WHERE id = ?')

    normalized.forEach((item) => {
      const before = getStock.get(item.product_id).stock
      if (before < item.quantity) throw new Error(`商品 #${item.product_id} 库存不足，当前仅 ${before}`)
      const after = before - item.quantity
      addItem.run(saleId, item.product_id, item.quantity, item.price, item.cost_price, item.amount, item.cost)
      updateStock.run(item.quantity, stamp, item.product_id)
      addStockLog(database, {
        product_id: item.product_id,
        type: 'sale',
        change_qty: -item.quantity,
        before_stock: before,
        after_stock: after,
        source_type: '销售出库',
        source_id: saleId,
        source_label: `销售单 #${saleId}`,
        operated_at: stamp,
      })
    })
    addAuditLog(database, operator, '销售出库', 'sale', saleId, `合计 ${total}`)
    database.exec('COMMIT')
  } catch (error) {
    database.exec('ROLLBACK')
    throw error
  }

  return loadData()
}

function createStockCheck(_, payload) {
  const operator = requirePermission(payload, 'stock:write')
  const database = connect()
  const stamp = now()
  const productId = Number(payload.product_id)
  const actualStock = Math.trunc(toNumber(payload.actual_stock))
  if (!productId) throw new Error('请选择商品')

  database.exec('BEGIN')
  try {
    const product = database.prepare('SELECT id, stock FROM products WHERE id = ?').get(productId)
    if (!product) throw new Error('商品不存在')
    const before = Math.trunc(toNumber(product.stock))
    const change = actualStock - before
    database.prepare('UPDATE products SET stock = ?, updated_at = ? WHERE id = ?').run(actualStock, stamp, productId)
    addStockLog(database, {
      product_id: productId,
      type: 'check',
      change_qty: change,
      before_stock: before,
      after_stock: actualStock,
      source_type: '库存盘点',
      source_id: null,
      source_label: payload.note || '盘点调整',
      operated_at: stamp,
    })
    addAuditLog(database, operator, '库存盘点', 'stock_check', productId, `实际库存 ${actualStock}`)
    database.exec('COMMIT')
  } catch (error) {
    database.exec('ROLLBACK')
    throw error
  }

  return loadData()
}

function setupIpc() {
  connect()
  ipcMain.handle('erp:load', loadData)
  ipcMain.handle('erp:login', login)
  ipcMain.handle('erp:user:save', saveUser)
  ipcMain.handle('erp:user:delete', deleteUser)
  ipcMain.handle('erp:product:save', saveProduct)
  ipcMain.handle('erp:customer:save', saveCustomer)
  ipcMain.handle('erp:supplier:save', saveSupplier)
  ipcMain.handle('erp:product:delete', (_, payload) => deleteById('products', payload))
  ipcMain.handle('erp:customer:delete', (_, payload) => deleteById('customers', payload))
  ipcMain.handle('erp:supplier:delete', (_, payload) => deleteById('suppliers', payload))
  ipcMain.handle('erp:purchase:create', createPurchase)
  ipcMain.handle('erp:sale:create', createSale)
  ipcMain.handle('erp:purchase:void', voidPurchase)
  ipcMain.handle('erp:sale:void', voidSale)
  ipcMain.handle('erp:stock-check:create', createStockCheck)
  ipcMain.handle('erp:database:backup', backupDatabase)
  ipcMain.handle('erp:database:restore', restoreDatabase)
}

module.exports = { setupIpc }
