const { contextBridge, ipcRenderer } = require('electron')

async function invoke(channel, payload) {
  try {
    return await ipcRenderer.invoke(channel, payload)
  } catch (error) {
    const message = String(error?.message || '操作失败')
      .replace(/^Error invoking remote method '[^']+': Error:\s*/u, '')
      .replace(/^Error invoking remote method "[^"]+": Error:\s*/u, '')
    throw new Error(message)
  }
}

contextBridge.exposeInMainWorld('erpAPI', {
  load: () => invoke('erp:load'),
  login: (credentials) => invoke('erp:login', credentials),
  saveUser: (payload) => invoke('erp:user:save', payload),
  deleteUser: (payload) => invoke('erp:user:delete', payload),
  saveProduct: (item) => invoke('erp:product:save', item),
  saveCustomer: (item) => invoke('erp:customer:save', item),
  saveSupplier: (item) => invoke('erp:supplier:save', item),
  deleteProduct: (id) => invoke('erp:product:delete', id),
  deleteCustomer: (id) => invoke('erp:customer:delete', id),
  deleteSupplier: (id) => invoke('erp:supplier:delete', id),
  createPurchase: (order) => invoke('erp:purchase:create', order),
  createSale: (order) => invoke('erp:sale:create', order),
  voidPurchase: (payload) => invoke('erp:purchase:void', payload),
  voidSale: (payload) => invoke('erp:sale:void', payload),
  createStockCheck: (payload) => invoke('erp:stock-check:create', payload),
  backupDatabase: (payload) => invoke('erp:database:backup', payload),
  restoreDatabase: (payload) => invoke('erp:database:restore', payload),
  minimize: () => ipcRenderer.send('window:minimize'),
  maximize: () => ipcRenderer.send('window:maximize'),
  close: () => ipcRenderer.send('window:close'),
})
