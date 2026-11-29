const { app, BrowserWindow, shell } = require("electron");
const path = require("path");

// Una sola finestra alla volta
const gotLock = app.requestSingleInstanceLock();

if (!gotLock) {
  app.quit();
} else {
  let win = null;

  function createWindow() {
    win = new BrowserWindow({
      useContentSize: true,
      width: 480,
      height: 640,
      minWidth: 320,
      minHeight: 427,
      backgroundColor: "#10002b",
      title: "Catch the Coin",
      icon: path.join(__dirname, "Assets", "icon-512.png"),
      autoHideMenuBar: true,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    });
    win.setMenuBarVisibility(false);
    // [audit] nessuna nuova finestra: gli indirizzi https si aprono nel browser del sistema
    win.webContents.setWindowOpenHandler(({ url }) => {
      if (url.startsWith("https://")) shell.openExternal(url);
      return { action: "deny" };
    });
    // [audit] la finestra del gioco non può spostarsi su pagine che non sono file locali
    win.webContents.on("will-navigate", (e, url) => {
      if (!url.startsWith("file://")) e.preventDefault();
    });
    win.loadFile(path.join(__dirname, "index.html"));
  }

  app.on("second-instance", () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
  app.whenReady().then(createWindow);
  app.on("window-all-closed", () => app.quit());
}
