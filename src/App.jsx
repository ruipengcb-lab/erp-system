import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  BarChart3,
  Ban,
  Boxes,
  Building2,
  ClipboardCheck,
  ClipboardList,
  DollarSign,
  Download,
  Edit3,
  FileSpreadsheet,
  History,
  ImageOff,
  LayoutDashboard,
  LogOut,
  Package,
  Plus,
  Search,
  ShieldCheck,
  ShoppingCart,
  Printer,
  Save,
  Trash2,
  Truck,
  Upload,
  UserCog,
  Users,
} from 'lucide-react'
import './App.css'

const today = new Date().toISOString().slice(0, 10)
const sections = [
  { id: 'dashboard', label: '经营看板', icon: LayoutDashboard },
  { id: 'products', label: '商品管理', icon: Package },
  { id: 'customers', label: '客户管理', icon: Users },
  { id: 'suppliers', label: '供应商', icon: Building2 },
  { id: 'purchase', label: '采购入库', icon: Truck },
  { id: 'sale', label: '销售出库', icon: ShoppingCart },
  { id: 'stock', label: '库存查询', icon: Boxes },
  { id: 'stockLogs', label: '库存流水', icon: History },
  { id: 'stockCheck', label: '库存盘点', icon: ClipboardCheck },
  { id: 'reports', label: '简单报表', icon: BarChart3 },
  { id: 'users', label: '用户权限', icon: UserCog },
]

const roleLabels = {
  admin: '系统管理员',
  manager: '店长/主管',
  warehouse: '仓库',
  sales: '销售',
  viewer: '只读',
}

const pageRoles = {
  dashboard: ['admin', 'manager', 'warehouse', 'sales', 'viewer'],
  products: ['admin', 'manager', 'warehouse'],
  customers: ['admin', 'manager', 'sales'],
  suppliers: ['admin', 'manager', 'warehouse'],
  purchase: ['admin', 'manager', 'warehouse'],
  sale: ['admin', 'manager', 'sales'],
  stock: ['admin', 'manager', 'warehouse', 'sales', 'viewer'],
  stockLogs: ['admin', 'manager', 'warehouse', 'viewer'],
  stockCheck: ['admin', 'manager', 'warehouse'],
  reports: ['admin', 'manager', 'warehouse', 'sales', 'viewer'],
  users: ['admin', 'manager'],
}

const emptyData = {
  products: [],
  customers: [],
  suppliers: [],
  purchases: [],
  purchaseItems: [],
  sales: [],
  saleItems: [],
  stockLogs: [],
  users: [],
  auditLogs: [],
}

function currency(value) {
  return `￥${Number(value || 0).toLocaleString('zh-CN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

function number(value) {
  return Number(value || 0).toLocaleString('zh-CN')
}

function monthOf(date) {
  return date.slice(0, 7)
}

function App() {
  const [active, setActive] = useState('dashboard')
  const [data, setData] = useState(emptyData)
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')
  const [loading] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [currentUser, setCurrentUser] = useState(null)
  const [loginError, setLoginError] = useState('')

  const api = window.erpAPI
  const allowedSections = useMemo(() => sections.filter((section) => pageRoles[section.id]?.includes(currentUser?.role)), [currentUser])

  function withOperator(payload = {}) {
    return { ...payload, operator_id: currentUser?.id }
  }

  async function run(action, successText) {
    try {
      setData(await action())
      setNotice(successText)
      window.setTimeout(() => setNotice(''), 2400)
    } catch (error) {
      const message = error.message || '操作失败'
      console.error(message, error)
      setNotice(message)
      window.alert(message)
      window.setTimeout(() => setNotice(''), 3600)
    }
  }

  function exportCsv() {
    downloadFile(`erp-${today}.csv`, buildCsvExport(data), 'text/csv;charset=utf-8')
    setNotice('CSV 已导出')
    window.setTimeout(() => setNotice(''), 2400)
  }

  function exportExcel() {
    downloadFile(`erp-${today}.xls`, buildExcelExport(data), 'application/vnd.ms-excel;charset=utf-8')
    setNotice('Excel 文件已导出')
    window.setTimeout(() => setNotice(''), 2400)
  }

  async function backupDatabase() {
    const result = await api.backupDatabase(withOperator())
    if (!result?.canceled) {
      setNotice('数据库备份完成')
      window.setTimeout(() => setNotice(''), 2400)
    }
  }

  async function restoreDatabase() {
    const confirmed = window.confirm('恢复数据库会覆盖当前数据。请确认已经备份当前数据库，是否继续？')
    if (!confirmed) return
    const result = await api.restoreDatabase(withOperator())
    if (!result?.canceled) {
      setData(result.data)
      setNotice('数据库恢复完成')
      window.setTimeout(() => setNotice(''), 2400)
    }
  }

  async function login(credentials) {
    try {
      setLoginError('')
      const result = await api.login(credentials)
      setCurrentUser(result.user)
      setData(result.data)
      const firstPage = sections.find((section) => pageRoles[section.id]?.includes(result.user.role))?.id || 'dashboard'
      setActive(firstPage)
    } catch (error) {
      setLoginError(error.message || '登录失败')
    }
  }

  function logout() {
    setCurrentUser(null)
    setData(emptyData)
    setActive('dashboard')
  }

  const metrics = useMemo(() => {
    const currentMonth = monthOf(today)
    const activeSales = data.sales.filter((sale) => sale.status !== 'voided')
    const todaySales = activeSales.filter((sale) => sale.date === today)
    const monthSales = activeSales.filter((sale) => monthOf(sale.date) === currentMonth)
    const stockValue = data.products.reduce((sum, product) => sum + product.stock * product.purchase_price, 0)
    const lowStock = data.products.filter((product) => product.stock <= product.low_stock)
    const totalProfit = monthSales.reduce((sum, sale) => sum + sale.profit, 0)

    return {
      todaySales: todaySales.reduce((sum, sale) => sum + sale.total, 0),
      monthSales: monthSales.reduce((sum, sale) => sum + sale.total, 0),
      stockValue,
      totalProfit,
      lowStock,
    }
  }, [data])

  const pageTitle = sections.find((section) => section.id === active)?.label
  const searchablePages = ['products', 'customers', 'suppliers', 'stock']
  const showSearch = searchablePages.includes(active)

  if (!api) {
    return (
      <main className="standalone">
        <div>
          <Package size={42} />
          <h1>请用 Electron 启动</h1>
          <p>请运行 npm run electron:dev 打开桌面窗口。</p>
        </div>
      </main>
    )
  }

  if (!currentUser) {
    return <LoginScreen onLogin={login} error={loginError} api={api} />
  }

  return (
    <div className="shell">
      <WindowControls api={api} />
      <div className="app-bg"></div>
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark"><Boxes size={21} /></div>
          <div>
            <strong>ERP 系统</strong>
            <span>经营管理工作台</span>
          </div>
        </div>

        <nav>
          {allowedSections.map(({ id, label, icon: Icon }) => (
            <button className={active === id ? 'active' : ''} key={id} onClick={() => setActive(id)} type="button">
              <Icon size={18} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="db-card">
          <ClipboardList size={18} />
          <div>
            <b>{number(data.products.length)}</b>
            <span>商品档案</span>
          </div>
          <div>
            <b>{number(data.sales.length)}</b>
            <span>销售单</span>
          </div>
        </div>
        <div className="user-card">
          <ShieldCheck size={18} />
          <div>
            <b>{currentUser.name}</b>
            <span>{roleLabels[currentUser.role] || currentUser.role}</span>
          </div>
          <button type="button" onClick={logout} title="退出登录">
            <LogOut size={16} />
          </button>
        </div>
      </aside>

      <main className="workspace">
        <header className="topbar">
          <div>
            <span className="eyebrow">经营管理工作台</span>
            <h1>{pageTitle}</h1>
          </div>
          {showSearch && (
            <div className="searchbox">
              <Search size={18} />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索当前页面" />
            </div>
          )}
          <div className="top-actions">
            {currentUser.role !== 'viewer' && (
              <div className="dropdown">
                <button className="toolbar-btn" type="button" onClick={() => setExportOpen(!exportOpen)}>
                  <Download size={16} /> 导出
                </button>
                {exportOpen && (
                  <div className="dropdown-menu">
                    <button type="button" onClick={() => { exportCsv(); setExportOpen(false) }}>
                      <Download size={15} /> 导出 CSV
                    </button>
                    <button type="button" onClick={() => { exportExcel(); setExportOpen(false) }}>
                      <FileSpreadsheet size={15} /> 导出 Excel
                    </button>
                  </div>
                )}
              </div>
            )}
            <IconButton title="打印当前页面" icon={Printer} onClick={() => window.print()} />
            {['admin', 'manager', 'warehouse', 'sales'].includes(currentUser.role) && <IconButton title="备份数据库" icon={Save} onClick={backupDatabase} />}
            {['admin', 'manager'].includes(currentUser.role) && <IconButton title="恢复数据库" icon={Upload} onClick={restoreDatabase} />}
          </div>
        </header>

        {notice && <div className="toast">{notice}</div>}
        {loading ? <div className="loading">正在读取经营数据...</div> : null}

        {active === 'dashboard' && <Dashboard data={data} metrics={metrics} setActive={setActive} />}
        {active === 'products' && <ProductManager products={data.products} query={query} run={run} api={api} withOperator={withOperator} />}
        {active === 'customers' && <CustomerManager customers={data.customers} query={query} run={run} api={api} withOperator={withOperator} />}
        {active === 'suppliers' && <SupplierManager suppliers={data.suppliers} query={query} run={run} api={api} withOperator={withOperator} />}
        {active === 'purchase' && <PurchasePanel products={data.products} suppliers={data.suppliers} purchases={data.purchases} purchaseItems={data.purchaseItems} run={run} api={api} withOperator={withOperator} />}
        {active === 'sale' && <SalePanel products={data.products} customers={data.customers} sales={data.sales} saleItems={data.saleItems} run={run} api={api} withOperator={withOperator} />}
        {active === 'stock' && <StockPanel products={data.products} query={query} />}
        {active === 'stockLogs' && <StockLogsPanel products={data.products} stockLogs={data.stockLogs} />}
        {active === 'stockCheck' && <StockCheckPanel products={data.products} run={run} api={api} withOperator={withOperator} />}
        {active === 'reports' && <Reports data={data} metrics={metrics} />}
        {active === 'users' && <UserManager users={data.users} auditLogs={data.auditLogs} run={run} api={api} withOperator={withOperator} currentUser={currentUser} />}
      </main>
    </div>
  )
}

function WindowControls({ api }) {
  return (
    <div className="window-controls">
      <button className="win-btn win-min" onClick={() => api.minimize()} title="最小化" type="button">
        <span></span>
      </button>
      <button className="win-btn win-max" onClick={() => api.maximize()} title="最大化" type="button">
        <span></span>
      </button>
      <button className="win-btn win-close" onClick={() => api.close()} title="关闭" type="button">
        <span></span>
      </button>
    </div>
  )
}

function LoginScreen({ onLogin, error, api }) {
  const [form, setForm] = useState({ username: '', password: '' })

  function submit(event) {
    event.preventDefault()
    onLogin(form)
  }

  return (
    <main className="login-page">
      <WindowControls api={api} />
      <div className="login-drag-region"></div>
      <div className="app-bg"></div>
      <form className="login-panel" onSubmit={submit}>
        <div className="brand login-brand">
          <div className="brand-mark"><Boxes size={21} /></div>
          <div>
            <strong>ERP 系统</strong>
            <span>多用户权限登录</span>
          </div>
        </div>
        <label>
          <span>账号</span>
          <input value={form.username} onChange={(event) => setForm({ ...form, username: event.target.value })} autoFocus />
        </label>
        <label>
          <span>密码</span>
          <input type="password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} />
        </label>
        {error && <div className="form-error">{error}</div>}
        <button type="submit">
          <ShieldCheck size={16} /> 登录系统
        </button>
        <small>请使用管理员分配的账号登录。</small>
      </form>
    </main>
  )
}

function Dashboard({ data, metrics, setActive }) {
  return (
    <section className="page">
      <div className="metric-grid">
        <Metric icon={DollarSign} label="今日销售额" value={currency(metrics.todaySales)} tone="green" />
        <Metric icon={BarChart3} label="本月销售额" value={currency(metrics.monthSales)} tone="blue" />
        <Metric icon={Boxes} label="库存价值" value={currency(metrics.stockValue)} tone="amber" />
        <Metric icon={AlertTriangle} label="低库存提醒" value={`${metrics.lowStock.length} 项`} tone="red" />
      </div>

      <div className="split">
        <section className="panel">
          <div className="panel-title">
            <h2>待关注库存</h2>
            <button type="button" onClick={() => setActive('stock')}>查看库存</button>
          </div>
          <div className="stock-list">
            {metrics.lowStock.length === 0 ? <Empty text="当前没有低库存商品" /> : metrics.lowStock.map((product) => (
              <div className="stock-row" key={product.id}>
                <span>{product.name}</span>
                <b className="danger">{product.stock}</b>
              </div>
            ))}
          </div>
        </section>

        <section className="panel">
          <div className="panel-title">
            <h2>最近销售单</h2>
            <button type="button" onClick={() => setActive('sale')}>新增销售</button>
          </div>
          <table>
            <tbody>
              {data.sales.filter((sale) => sale.status !== 'voided').slice(0, 6).map((sale) => (
                <tr key={sale.id}>
                  <td>{sale.date}</td>
                  <td>{sale.customer_name || '散客'}</td>
                  <td className="right">{currency(sale.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.sales.length === 0 && <Empty text="还没有销售记录" />}
        </section>
      </div>
    </section>
  )
}

function Metric({ icon: Icon, label, value, tone }) {
  return (
    <article className={`metric ${tone}`}>
      <div className="metric-icon"><Icon size={20} /></div>
      <span>{label}</span>
      <strong>{value}</strong>
    </article>
  )
}

function ProductManager({ products, query, run, api, withOperator }) {
  const [form, setForm] = useState(blankProduct())
  const filtered = search(products, query, ['name', 'category', 'spec'])

  function pickImage(event) {
    const file = event.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => setForm((current) => ({ ...current, image_data: reader.result }))
    reader.readAsDataURL(file)
  }

  function submit(event) {
    event.preventDefault()
    run(() => api.saveProduct(withOperator(form)), form.id ? '商品已更新' : '商品已新增')
    setForm(blankProduct())
  }

  return (
    <section className="page split-wide">
      <FormPanel title={form.id ? '编辑商品' : '新增商品'} onSubmit={submit} onReset={() => setForm(blankProduct())}>
        <div className="image-uploader">
          {form.image_data ? <img src={form.image_data} alt="商品图片预览" /> : <div>无图片</div>}
          <div>
            <label className="upload-btn">
              上传商品图片
              <input type="file" accept="image/*" onChange={pickImage} />
            </label>
            {form.image_data && (
              <button type="button" className="secondary" onClick={() => setForm({ ...form, image_data: '' })}>移除图片</button>
            )}
          </div>
        </div>
        <Field label="商品名称" value={form.name} onChange={(name) => setForm({ ...form, name })} required />
        <Field label="分类" value={form.category} onChange={(category) => setForm({ ...form, category })} />
        <Field label="规格" value={form.spec} onChange={(spec) => setForm({ ...form, spec })} />
        <div className="form-row">
          <Field label="进价" type="number" value={form.purchase_price} onChange={(purchase_price) => setForm({ ...form, purchase_price })} />
          <Field label="售价" type="number" value={form.sale_price} onChange={(sale_price) => setForm({ ...form, sale_price })} />
        </div>
        <div className="form-row">
          <Field label="库存数量" type="number" value={form.stock} onChange={(stock) => setForm({ ...form, stock })} />
          <Field label="低库存线" type="number" value={form.low_stock} onChange={(low_stock) => setForm({ ...form, low_stock })} />
        </div>
      </FormPanel>

      <DataPanel title="商品档案">
        <table>
          <thead>
            <tr>
              <th>商品</th>
              <th>图片</th>
              <th>分类</th>
              <th>进价</th>
              <th>售价</th>
              <th>库存</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((product) => (
              <tr key={product.id}>
                <td><b>{product.name}</b><small>{product.spec}</small></td>
                <td>{product.image_data ? <img className="product-thumb" src={product.image_data} alt={product.name} /> : <span className="no-image">无</span>}</td>
                <td>{product.category}</td>
                <td>{currency(product.purchase_price)}</td>
                <td>{currency(product.sale_price)}</td>
                <td><Badge danger={product.stock <= product.low_stock}>{product.stock}</Badge></td>
                <td className="actions">
                  <IconButton title="编辑" icon={Edit3} onClick={() => setForm(product)} />
                  <IconButton title="删除" icon={Trash2} danger onClick={() => run(() => api.deleteProduct(withOperator({ id: product.id })), '商品已删除')} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </DataPanel>
    </section>
  )
}

function CustomerManager({ customers, query, run, api, withOperator }) {
  const [form, setForm] = useState(blankCustomer())
  const filtered = search(customers, query, ['name', 'phone', 'address'])

  function submit(event) {
    event.preventDefault()
    run(() => api.saveCustomer(withOperator(form)), form.id ? '客户已更新' : '客户已新增')
    setForm(blankCustomer())
  }

  return (
    <section className="page split-wide">
      <FormPanel title={form.id ? '编辑客户' : '新增客户'} onSubmit={submit} onReset={() => setForm(blankCustomer())}>
        <Field label="客户姓名" value={form.name} onChange={(name) => setForm({ ...form, name })} required />
        <Field label="电话" value={form.phone} onChange={(phone) => setForm({ ...form, phone })} />
        <Field label="地址" value={form.address} onChange={(address) => setForm({ ...form, address })} />
        <Field label="备注" value={form.note} onChange={(note) => setForm({ ...form, note })} />
      </FormPanel>

      <DataPanel title="客户列表">
        <table>
          <tbody>
            {filtered.map((customer) => (
              <tr key={customer.id}>
                <td><b>{customer.name}</b><small>{customer.note || '无备注'}</small></td>
                <td>{customer.phone}</td>
                <td>{customer.address}</td>
                <td className="actions">
                  <IconButton title="编辑" icon={Edit3} onClick={() => setForm(customer)} />
                  <IconButton title="删除" icon={Trash2} danger onClick={() => run(() => api.deleteCustomer(withOperator({ id: customer.id })), '客户已删除')} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </DataPanel>
    </section>
  )
}

function SupplierManager({ suppliers, query, run, api, withOperator }) {
  const [form, setForm] = useState(blankSupplier())
  const filtered = search(suppliers, query, ['name', 'contact', 'phone'])

  function submit(event) {
    event.preventDefault()
    run(() => api.saveSupplier(withOperator(form)), form.id ? '供应商已更新' : '供应商已新增')
    setForm(blankSupplier())
  }

  return (
    <section className="page split-wide">
      <FormPanel title={form.id ? '编辑供应商' : '新增供应商'} onSubmit={submit} onReset={() => setForm(blankSupplier())}>
        <Field label="供应商名称" value={form.name} onChange={(name) => setForm({ ...form, name })} required />
        <Field label="联系人" value={form.contact} onChange={(contact) => setForm({ ...form, contact })} />
        <Field label="电话" value={form.phone} onChange={(phone) => setForm({ ...form, phone })} />
      </FormPanel>

      <DataPanel title="供应商列表">
        <table>
          <tbody>
            {filtered.map((supplier) => (
              <tr key={supplier.id}>
                <td><b>{supplier.name}</b></td>
                <td>{supplier.contact}</td>
                <td>{supplier.phone}</td>
                <td className="actions">
                  <IconButton title="编辑" icon={Edit3} onClick={() => setForm(supplier)} />
                  <IconButton title="删除" icon={Trash2} danger onClick={() => run(() => api.deleteSupplier(withOperator({ id: supplier.id })), '供应商已删除')} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </DataPanel>
    </section>
  )
}

function PurchasePanel({ products, suppliers, purchases, purchaseItems, run, api, withOperator }) {
  const [order, setOrder] = useState({ supplier_id: '', date: today, note: '', items: [blankOrderItem()] })

  function submit(event) {
    event.preventDefault()
    run(() => api.createPurchase(withOperator(order)), '采购入库完成，库存已增加')
    setOrder({ supplier_id: '', date: today, note: '', items: [blankOrderItem()] })
  }

  return <OrderPanel mode="purchase" order={order} setOrder={setOrder} products={products} partners={suppliers} history={purchases} historyItems={purchaseItems} onSubmit={submit} run={run} api={api} withOperator={withOperator} />
}

function SalePanel({ products, customers, sales, saleItems, run, api, withOperator }) {
  const [order, setOrder] = useState({ customer_id: '', date: today, note: '', items: [blankOrderItem()] })

  function submit(event) {
    event.preventDefault()
    run(() => api.createSale(withOperator(order)), '销售出库完成，库存已减少')
    setOrder({ customer_id: '', date: today, note: '', items: [blankOrderItem()] })
  }

  return <OrderPanel mode="sale" order={order} setOrder={setOrder} products={products} partners={customers} history={sales} historyItems={saleItems} onSubmit={submit} run={run} api={api} withOperator={withOperator} />
}

function OrderPanel({ mode, order, setOrder, products, partners, history, historyItems, onSubmit, run, api, withOperator }) {
  const isSale = mode === 'sale'
  const partnerKey = isSale ? 'customer_id' : 'supplier_id'
  const total = order.items.reduce((sum, item) => sum + Number(item.quantity || 0) * Number(item.price || 0), 0)
  const productMap = useMemo(() => new Map(products.map((product) => [product.id, product])), [products])

  function updateItem(index, patch) {
    const items = order.items.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item)
    setOrder({ ...order, items })
  }

  function chooseProduct(index, productId) {
    const product = products.find((item) => item.id === Number(productId))
    updateItem(index, {
      product_id: productId,
      price: product ? (isSale ? product.sale_price : product.purchase_price) : '',
    })
  }

  function voidOrder(item) {
    const confirmed = window.confirm(`确认作废这张${isSale ? '销售单' : '采购单'}吗？作废后会自动冲回库存，并写入库存流水。`)
    if (!confirmed) return
    run(
      () => isSale ? api.voidSale(withOperator({ id: item.id, reason: '用户作废' })) : api.voidPurchase(withOperator({ id: item.id, reason: '用户作废' })),
      isSale ? '销售单已作废，库存已补回' : '采购单已作废，库存已扣回',
    )
  }

  return (
    <section className="page order-page">
      <form className="panel order-form" onSubmit={onSubmit}>
        <div className="panel-title">
          <h2>{isSale ? '新建销售单' : '新建采购单'}</h2>
          <strong>{currency(total)}</strong>
        </div>
        <div className="form-row">
          <label>
            <span>{isSale ? '客户' : '供应商'}</span>
            <select value={order[partnerKey]} onChange={(event) => setOrder({ ...order, [partnerKey]: event.target.value })}>
              <option value="">{isSale ? '散客' : '未选择'}</option>
              {partners.map((partner) => <option value={partner.id} key={partner.id}>{partner.name}</option>)}
            </select>
          </label>
          <Field label="日期" type="date" value={order.date} onChange={(date) => setOrder({ ...order, date })} />
        </div>

        <div className="line-items">
          <div className="line-item line-head">
            <span>图片</span>
            <span>商品</span>
            <span>数量</span>
            <span>{isSale ? '销售单价' : '采购单价'}</span>
            <span>小计</span>
          </div>
          {order.items.map((item, index) => (
            <div className="line-item" key={index}>
              <ProductImage product={productMap.get(Number(item.product_id))} />
              <select value={item.product_id} onChange={(event) => chooseProduct(index, event.target.value)} required>
                <option value="">选择商品</option>
                {products.map((product) => <option value={product.id} key={product.id}>{product.name} / 库存 {product.stock}</option>)}
              </select>
              <input type="number" min="1" value={item.quantity} onChange={(event) => updateItem(index, { quantity: event.target.value })} placeholder="数量" required />
              <input type="number" min="0" step="0.01" value={item.price} onChange={(event) => updateItem(index, { price: event.target.value })} placeholder="单价" required />
              <span>{currency(Number(item.quantity || 0) * Number(item.price || 0))}</span>
            </div>
          ))}
        </div>

        <div className="order-actions">
          <button type="button" className="secondary" onClick={() => setOrder({ ...order, items: [...order.items, blankOrderItem()] })}>
            <Plus size={16} /> 再加一个商品
          </button>
          <button type="submit">{isSale ? '确认出库' : '确认入库'}</button>
        </div>
      </form>

      <DataPanel title={isSale ? '销售记录' : '采购记录'}>
        <div className="order-history">
          {history.length === 0 && <Empty text={isSale ? '还没有销售记录' : '还没有采购记录'} />}
          {history.slice(0, 12).map((item) => {
            const lines = getOrderLines(item.id, historyItems, productMap, isSale)
            const voided = item.status === 'voided'
            return (
              <article className={voided ? 'order-card voided' : 'order-card'} key={item.id}>
                <div className="order-card-main">
                  <div>
                    <b>{item.date} {voided && <Badge danger>已作废</Badge>}</b>
                    <small>{isSale ? item.customer_name || '散客' : item.supplier_name || '未选择供应商'}</small>
                  </div>
                  <div className="order-card-total">
                    <span>{isSale ? '销售合计' : '采购合计'}</span>
                    <strong>{currency(item.total)}</strong>
                  </div>
                  {isSale && (
                    <div className="order-card-total profit">
                      <span>利润估算</span>
                      <strong>{currency(item.profit)}</strong>
                    </div>
                  )}
                  <div className="order-card-actions">
                    <button className="text-action" type="button" onClick={() => printOrder(item, lines, isSale)}>
                      <Printer size={15} /> 打印
                    </button>
                    {!voided && (
                      <button className="text-action danger" type="button" onClick={() => voidOrder(item)}>
                        <Ban size={15} /> 作废
                      </button>
                    )}
                  </div>
                </div>
              <div className="order-lines">
                {lines.map((line) => (
                  <span className="order-line-chip" key={line.id}>
                    <ProductImage product={line} small />
                    {line.name} x {line.quantity}，单价 {currency(line.price)}
                  </span>
                ))}
              </div>
                {voided && <small>作废时间：{formatDateTime(item.voided_at)}；原因：{item.void_reason || '-'}</small>}
              </article>
            )
          })}
        </div>
      </DataPanel>
    </section>
  )
}

function getOrderLines(orderId, items, productMap, isSale) {
  const key = isSale ? 'sale_id' : 'purchase_id'
  return items
    .filter((item) => item[key] === orderId)
    .map((item) => ({
      id: item.id,
      name: productMap.get(item.product_id)?.name || `商品 #${item.product_id}`,
      image_data: productMap.get(item.product_id)?.image_data || '',
      quantity: item.quantity,
      price: item.price,
    }))
}

function ProductImage({ product, small = false }) {
  if (!product?.image_data) {
    return (
      <div className={small ? 'product-mini empty' : 'product-preview empty'} aria-label="无商品图片">
        <ImageOff size={small ? 14 : 20} />
      </div>
    )
  }
  return <img className={small ? 'product-mini' : 'product-preview'} src={product.image_data} alt={product.name || '商品图片'} />
}

function StockPanel({ products, query }) {
  const filtered = search(products, query, ['name', 'category', 'spec'])
  return (
    <section className="page">
      <DataPanel title="当前库存">
        <table>
          <thead>
            <tr>
              <th>商品</th>
              <th>分类</th>
              <th>当前库存</th>
              <th>低库存线</th>
              <th>库存价值</th>
              <th>状态</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((product) => {
              const low = product.stock <= product.low_stock
              return (
                <tr key={product.id}>
                  <td><b>{product.name}</b><small>{product.spec}</small></td>
                  <td>{product.category}</td>
                  <td>{product.stock}</td>
                  <td>{product.low_stock}</td>
                  <td>{currency(product.stock * product.purchase_price)}</td>
                  <td><Badge danger={low}>{low ? '低库存' : '正常'}</Badge></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </DataPanel>
    </section>
  )
}

function StockLogsPanel({ products, stockLogs }) {
  const [filters, setFilters] = useState({ productId: '', type: '', date: '' })
  const filtered = stockLogs.filter((log) => {
    const matchProduct = !filters.productId || log.product_id === Number(filters.productId)
    const matchType = !filters.type || log.type === filters.type
    const matchDate = !filters.date || log.operated_at.slice(0, 10) === filters.date
    return matchProduct && matchType && matchDate
  })

  return (
    <section className="page">
      <section className="panel">
        <div className="panel-title">
          <h2>库存流水筛选</h2>
          <span>{filtered.length} 条记录</span>
        </div>
        <div className="filter-grid">
          <label>
            <span>商品</span>
            <select value={filters.productId} onChange={(event) => setFilters({ ...filters, productId: event.target.value })}>
              <option value="">全部商品</option>
              {products.map((product) => <option value={product.id} key={product.id}>{product.name}</option>)}
            </select>
          </label>
          <label>
            <span>类型</span>
            <select value={filters.type} onChange={(event) => setFilters({ ...filters, type: event.target.value })}>
              <option value="">全部类型</option>
              <option value="purchase">采购入库</option>
              <option value="sale">销售出库</option>
              <option value="purchase_void">采购作废</option>
              <option value="sale_void">销售作废</option>
              <option value="check">盘点调整</option>
              <option value="manual">手动调整</option>
              <option value="initial">期初库存</option>
            </select>
          </label>
          <Field label="日期" type="date" value={filters.date} onChange={(date) => setFilters({ ...filters, date })} />
        </div>
      </section>

      <DataPanel title="库存流水">
        <table>
          <thead>
            <tr>
              <th>时间</th>
              <th>商品</th>
              <th>类型</th>
              <th>变化</th>
              <th>变化前</th>
              <th>变化后</th>
              <th>来源单据</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((log) => (
              <tr key={log.id}>
                <td>{formatDateTime(log.operated_at)}</td>
                <td><b>{log.product_name || `商品 #${log.product_id}`}</b><small>{log.product_spec}</small></td>
                <td><Badge danger={log.change_qty < 0}>{stockLogTypeLabel(log.type)}</Badge></td>
                <td className={log.change_qty < 0 ? 'stock-negative' : 'stock-positive'}>{signedNumber(log.change_qty)}</td>
                <td>{log.before_stock}</td>
                <td>{log.after_stock}</td>
                <td><b>{log.source_type}</b><small>{log.source_label || '-'}</small></td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && <Empty text="没有符合条件的库存流水" />}
      </DataPanel>
    </section>
  )
}

function StockCheckPanel({ products, run, api, withOperator }) {
  const [form, setForm] = useState({ product_id: '', actual_stock: '', note: '' })
  const product = products.find((item) => item.id === Number(form.product_id))
  const currentStock = product?.stock ?? 0
  const actualStock = form.actual_stock === '' ? currentStock : Math.trunc(Number(form.actual_stock))
  const diff = Number.isFinite(actualStock) ? actualStock - currentStock : 0

  function submit(event) {
    event.preventDefault()
    run(() => api.createStockCheck(withOperator(form)), '库存盘点完成，已写入库存流水')
    setForm({ product_id: '', actual_stock: '', note: '' })
  }

  return (
    <section className="page split-wide">
      <form className="panel form-panel" onSubmit={submit}>
        <div className="panel-title">
          <h2>库存盘点</h2>
        </div>
        <label>
          <span>选择商品</span>
          <select value={form.product_id} onChange={(event) => setForm({ ...form, product_id: event.target.value, actual_stock: '' })} required>
            <option value="">请选择商品</option>
            {products.map((item) => <option value={item.id} key={item.id}>{item.name} / 当前 {item.stock}</option>)}
          </select>
        </label>
        <div className="inventory-card">
          <ReportItem label="当前系统库存" value={product ? `${currentStock}` : '-'} />
          <ReportItem label="实际库存" value={form.actual_stock === '' ? '-' : `${actualStock}`} />
          <ReportItem label="差异" value={product ? signedNumber(diff) : '-'} />
        </div>
        <Field label="输入实际库存" type="number" value={form.actual_stock} onChange={(actual_stock) => setForm({ ...form, actual_stock })} required />
        <Field label="备注" value={form.note} onChange={(note) => setForm({ ...form, note })} />
        <div className="form-actions">
          <button type="button" className="secondary" onClick={() => setForm({ product_id: '', actual_stock: '', note: '' })}>清空</button>
          <button type="submit">确认盘点</button>
        </div>
      </form>

      <section className="panel">
        <div className="panel-title">
          <h2>盘点说明</h2>
        </div>
        <div className="guide-list">
          <p>例如：当前库存 10，实际库存 8，差异为 -2。</p>
          <p>确认后系统库存会变成 8，并写入一条“盘点调整 -2”的库存流水。</p>
        </div>
      </section>
    </section>
  )
}

function UserManager({ users, auditLogs, run, api, withOperator, currentUser }) {
  const blank = { username: '', name: '', role: 'sales', status: 'active', password: '' }
  const [form, setForm] = useState(blank)

  function submit(event) {
    event.preventDefault()
    run(() => api.saveUser(withOperator({ item: form })), form.id ? '用户已更新' : '用户已新增')
    setForm(blank)
  }

  return (
    <section className="page split-wide">
      <form className="panel form-panel" onSubmit={submit}>
        <div className="panel-title">
          <h2>{form.id ? '编辑用户' : '新增用户'}</h2>
          {form.id && <button type="button" className="secondary" onClick={() => setForm(blank)}>新建</button>}
        </div>
        <Field label="账号" value={form.username} onChange={(username) => setForm({ ...form, username })} />
        <Field label="姓名" value={form.name} onChange={(name) => setForm({ ...form, name })} />
        <label>
          <span>角色</span>
          <select value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })}>
            {Object.entries(roleLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
          </select>
        </label>
        <label>
          <span>状态</span>
          <select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
            <option value="active">启用</option>
            <option value="disabled">停用</option>
          </select>
        </label>
        <Field label={form.id ? '新密码（不填不改）' : '密码'} type="password" value={form.password} onChange={(password) => setForm({ ...form, password })} />
        <button type="submit"><Save size={16} /> 保存用户</button>
      </form>

      <DataPanel title="用户权限">
        <table>
          <thead>
            <tr><th>账号</th><th>姓名</th><th>角色</th><th>状态</th><th></th></tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.id}>
                <td>{user.username}</td>
                <td>{user.name}</td>
                <td><Badge>{roleLabels[user.role] || user.role}</Badge></td>
                <td>{user.status === 'active' ? '启用' : '停用'}</td>
                <td className="actions">
                  <IconButton title="编辑" icon={Edit3} onClick={() => setForm({ ...user, password: '' })} />
                  {user.id !== currentUser.id && <IconButton title="删除" icon={Trash2} danger onClick={() => run(() => api.deleteUser(withOperator({ id: user.id })), '用户已删除')} />}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="audit-list">
          <h3>最近操作</h3>
          {auditLogs.slice(0, 8).map((log) => (
            <div className="audit-row" key={log.id}>
              <span>{formatDateTime(log.operated_at)}</span>
              <b>{log.user_name || log.username || '未知用户'}</b>
              <em>{log.action}</em>
              <small>{log.detail}</small>
            </div>
          ))}
        </div>
      </DataPanel>
    </section>
  )
}

function Reports({ data, metrics }) {
  const monthSalesCount = data.sales.filter((sale) => sale.status !== 'voided' && monthOf(sale.date) === monthOf(today)).length
  return (
    <section className="page">
      <div className="metric-grid">
        <Metric icon={DollarSign} label="今天卖了多少钱" value={currency(metrics.todaySales)} tone="green" />
        <Metric icon={BarChart3} label="本月销售额" value={currency(metrics.monthSales)} tone="blue" />
        <Metric icon={Boxes} label="库存价值" value={currency(metrics.stockValue)} tone="amber" />
        <Metric icon={ClipboardList} label="本月利润估算" value={currency(metrics.totalProfit)} tone="red" />
      </div>
      <section className="panel">
        <div className="panel-title">
          <h2>报表摘要</h2>
          <span>{today}</span>
        </div>
        <div className="report-grid">
          <ReportItem label="本月销售单数" value={`${monthSalesCount} 单`} />
          <ReportItem label="商品种类" value={`${data.products.length} 个`} />
          <ReportItem label="客户数量" value={`${data.customers.length} 位`} />
          <ReportItem label="低库存商品" value={`${metrics.lowStock.length} 个`} />
        </div>
      </section>
    </section>
  )
}

function FormPanel({ title, children, onSubmit, onReset }) {
  return (
    <form className="panel form-panel" onSubmit={onSubmit}>
      <div className="panel-title">
        <h2>{title}</h2>
      </div>
      {children}
      <div className="form-actions">
        <button type="button" className="secondary" onClick={onReset}>清空</button>
        <button type="submit"><Plus size={16} /> 保存</button>
      </div>
    </form>
  )
}

function DataPanel({ title, children }) {
  return (
    <section className="panel data-panel">
      <div className="panel-title">
        <h2>{title}</h2>
      </div>
      {children}
    </section>
  )
}

function Field({ label, value, onChange, type = 'text', required = false }) {
  return (
    <label>
      <span>{label}</span>
      <input type={type} value={value ?? ''} onChange={(event) => onChange(event.target.value)} required={required} step={type === 'number' ? '0.01' : undefined} />
    </label>
  )
}

function Badge({ children, danger }) {
  return <span className={danger ? 'badge danger' : 'badge'}>{children}</span>
}

function IconButton({ icon: Icon, title, onClick, danger }) {
  return (
    <button className={danger ? 'icon-btn danger' : 'icon-btn'} onClick={onClick} title={title} type="button">
      <Icon size={16} />
    </button>
  )
}

function ReportItem({ label, value }) {
  return (
    <div className="report-item">
      <span>{label}</span>
      <b>{value}</b>
    </div>
  )
}

function Empty({ text }) {
  return <div className="empty">{text}</div>
}

function signedNumber(value) {
  const numberValue = Number(value || 0)
  return numberValue > 0 ? `+${numberValue}` : `${numberValue}`
}

function formatDateTime(value) {
  if (!value) return '-'
  return value.replace('T', ' ').slice(0, 19)
}

function stockLogTypeLabel(type) {
  const labels = {
    purchase: '采购入库',
    sale: '销售出库',
    purchase_void: '采购作废',
    sale_void: '销售作废',
    check: '盘点调整',
    manual: '手动调整',
    initial: '期初库存',
  }
  return labels[type] || type
}

function downloadFile(filename, content, type) {
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

function buildCsvExport(data) {
  const sections = [
    ['商品', ['ID', '名称', '分类', '规格', '进价', '售价', '库存', '低库存线'], data.products.map((item) => [item.id, item.name, item.category, item.spec, item.purchase_price, item.sale_price, item.stock, item.low_stock])],
    ['客户', ['ID', '姓名', '电话', '地址', '备注'], data.customers.map((item) => [item.id, item.name, item.phone, item.address, item.note])],
    ['供应商', ['ID', '名称', '联系人', '电话'], data.suppliers.map((item) => [item.id, item.name, item.contact, item.phone])],
    ['采购单', ['ID', '日期', '供应商', '合计', '状态', '作废时间'], data.purchases.map((item) => [item.id, item.date, item.supplier_name, item.total, orderStatusLabel(item.status), item.voided_at || ''])],
    ['销售单', ['ID', '日期', '客户', '合计', '成本', '利润', '状态', '作废时间'], data.sales.map((item) => [item.id, item.date, item.customer_name, item.total, item.cost, item.profit, orderStatusLabel(item.status), item.voided_at || ''])],
    ['库存流水', ['时间', '商品', '类型', '变化', '变化前', '变化后', '来源'], data.stockLogs.map((item) => [formatDateTime(item.operated_at), item.product_name, stockLogTypeLabel(item.type), item.change_qty, item.before_stock, item.after_stock, `${item.source_type} ${item.source_label || ''}`])],
  ]
  return `\uFEFF${sections.map(([title, header, rows]) => [
    [title],
    header,
    ...rows,
    [],
  ].map(csvRow).join('\n')).join('\n')}`
}

function buildExcelExport(data) {
  const sheet = (title, header, rows) => `
    <h2>${escapeHtml(title)}</h2>
    <table border="1">
      <thead><tr>${header.map((cell) => `<th>${escapeHtml(cell)}</th>`).join('')}</tr></thead>
      <tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`).join('')}</tbody>
    </table>
  `
  return `
    <html><head><meta charset="utf-8" /></head><body>
      ${sheet('商品', ['ID', '名称', '分类', '规格', '进价', '售价', '库存'], data.products.map((item) => [item.id, item.name, item.category, item.spec, item.purchase_price, item.sale_price, item.stock]))}
      ${sheet('采购单', ['ID', '日期', '供应商', '合计', '状态'], data.purchases.map((item) => [item.id, item.date, item.supplier_name, item.total, orderStatusLabel(item.status)]))}
      ${sheet('销售单', ['ID', '日期', '客户', '合计', '利润', '状态'], data.sales.map((item) => [item.id, item.date, item.customer_name, item.total, item.profit, orderStatusLabel(item.status)]))}
      ${sheet('库存流水', ['时间', '商品', '类型', '变化', '变化前', '变化后', '来源'], data.stockLogs.map((item) => [formatDateTime(item.operated_at), item.product_name, stockLogTypeLabel(item.type), item.change_qty, item.before_stock, item.after_stock, `${item.source_type} ${item.source_label || ''}`]))}
    </body></html>
  `
}

function csvRow(row) {
  return row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function orderStatusLabel(status) {
  return status === 'voided' ? '已作废' : '正常'
}

function printOrder(order, lines, isSale) {
  const title = isSale ? `销售单 #${order.id}` : `采购单 #${order.id}`
  const partner = isSale ? order.customer_name || '散客' : order.supplier_name || '未选择供应商'
  const rows = lines.map((line) => `
    <tr>
      <td>${escapeHtml(line.name)}</td>
      <td>${line.quantity}</td>
      <td>${currency(line.price)}</td>
      <td>${currency(line.quantity * line.price)}</td>
    </tr>
  `).join('')
  const printWindow = window.open('', '_blank', 'width=760,height=860')
  if (!printWindow) return
  printWindow.document.write(`
    <html>
      <head>
        <meta charset="utf-8" />
        <title>${escapeHtml(title)}</title>
        <style>
          body { font-family: "Microsoft YaHei", Arial, sans-serif; padding: 32px; color: #111; }
          h1 { margin: 0 0 18px; }
          .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 20px; }
          table { width: 100%; border-collapse: collapse; }
          th, td { border: 1px solid #ddd; padding: 10px; text-align: left; }
          .total { margin-top: 18px; text-align: right; font-size: 18px; font-weight: 700; }
        </style>
      </head>
      <body>
        <h1>${escapeHtml(title)}</h1>
        <div class="meta">
          <div>日期：${escapeHtml(order.date)}</div>
          <div>${isSale ? '客户' : '供应商'}：${escapeHtml(partner)}</div>
          <div>状态：${orderStatusLabel(order.status)}</div>
          <div>单据编号：#${order.id}</div>
        </div>
        <table>
          <thead><tr><th>商品</th><th>数量</th><th>单价</th><th>小计</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
        <div class="total">合计：${currency(order.total)}</div>
      </body>
    </html>
  `)
  printWindow.document.close()
  printWindow.focus()
  printWindow.print()
}

function search(items, query, keys) {
  const keyword = query.trim().toLowerCase()
  if (!keyword) return items
  return items.filter((item) => keys.some((key) => String(item[key] || '').toLowerCase().includes(keyword)))
}

function blankProduct() {
  return { name: '', category: '', spec: '', purchase_price: '', sale_price: '', stock: 0, low_stock: 5, image_data: '' }
}

function blankCustomer() {
  return { name: '', phone: '', address: '', note: '' }
}

function blankSupplier() {
  return { name: '', contact: '', phone: '' }
}

function blankOrderItem() {
  return { product_id: '', quantity: 1, price: '' }
}

export default App
