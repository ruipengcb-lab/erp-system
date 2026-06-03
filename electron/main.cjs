const { app, BrowserWindow, Menu, ipcMain } = require('electron')
const fs = require('fs')
const path = require('path')
const { setupIpc } = require('./database.cjs')

let mainWindow

function writeLog(message, error) {
  try {
    const logPath = path.join(app.getPath('userData'), 'app.log')
    const detail = error ? ` ${error.stack || error.message || error}` : ''
    fs.appendFileSync(logPath, `[${new Date().toISOString()}] ${message}${detail}\n`, 'utf8')
  } catch {
    // Logging must never stop the app from starting.
  }
}

function createMenu() {
  const template = [
    {
      label: '文件',
      submenu: [
        { label: '新建窗口', accelerator: 'CmdOrCtrl+N', click: createWindow },
        { type: 'separator' },
        { label: '退出', role: 'quit' },
      ],
    },
    {
      label: '编辑',
      submenu: [
        { label: '撤销', role: 'undo' },
        { label: '重做', role: 'redo' },
        { type: 'separator' },
        { label: '剪切', role: 'cut' },
        { label: '复制', role: 'copy' },
        { label: '粘贴', role: 'paste' },
        { label: '全选', role: 'selectAll' },
      ],
    },
    {
      label: '视图',
      submenu: [
        { label: '重新加载', role: 'reload' },
        { label: '切换开发者工具', role: 'toggleDevTools' },
        { type: 'separator' },
        { label: '放大', role: 'zoomIn' },
        { label: '缩小', role: 'zoomOut' },
        { label: '实际大小', role: 'resetZoom' },
      ],
    },
    {
      label: '窗口',
      submenu: [
        { label: '最小化', role: 'minimize' },
        { label: '关闭窗口', role: 'close' },
      ],
    },
    {
      label: '帮助',
      submenu: [
        { label: 'ERP 系统', enabled: false },
      ],
    },
  ]

  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

function createWindow() {
  writeLog(`createWindow packaged=${app.isPackaged}`)
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 1080,
    minHeight: 680,
    title: 'ERP 系统',
    icon: path.join(__dirname, '..', 'build', 'icon.ico'),
    backgroundColor: '#f5f5f7',
    frame: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  if (app.isPackaged) {
    const indexPath = path.join(__dirname, '..', 'dist', 'index.html')
    writeLog(`loadFile ${indexPath}`)
    mainWindow.loadFile(indexPath)
  } else {
    writeLog('loadURL http://localhost:5173')
    mainWindow.loadURL('http://localhost:5173')
  }
}

app.whenReady().then(() => {
  writeLog('app ready')
  try {
    createMenu()
    writeLog('menu created')
    setupIpc()
    writeLog('ipc ready')
    createWindow()
  } catch (error) {
    writeLog('startup failed', error)
    throw error
  }

  ipcMain.on('window:minimize', () => mainWindow?.minimize())
  ipcMain.on('window:maximize', () => {
    if (!mainWindow) return
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize()
    } else {
      mainWindow.maximize()
    }
  })
  ipcMain.on('window:close', () => mainWindow?.close())

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

process.on('uncaughtException', (error) => {
  writeLog('uncaughtException', error)
})

process.on('unhandledRejection', (error) => {
  writeLog('unhandledRejection', error)
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
