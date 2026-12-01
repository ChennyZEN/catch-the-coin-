const { app, BrowserWindow, shell, screen } = require("electron");
const path = require("path");

// Una sola finestra alla volta
const gotLock = app.requestSingleInstanceLock();

if (!gotLock) {
  app.quit();
} else {
  let win = null;

  function createWindow() {
    // [v1.8.0] finestra più grande (3:4, il 90% dell'altezza utile, massimo 960 px);
    // all'avvio il gioco va a schermo intero, F o il pulsante ⛶ per uscire
    const area = screen.getPrimaryDisplay().workAreaSize;
    const height = Math.min(960, Math.floor(area.height * 0.9));
    const width = Math.round((height * 3) / 4);
    win = new BrowserWindow({
      useContentSize: true,
      width,
      height,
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
    // [v1.8.0] schermo intero all'avvio, con le stesse regole del browser (F per entrare e uscire)
    win.webContents.once("did-finish-load", () => {
      win.webContents
        .executeJavaScript("document.documentElement.requestFullscreen().catch(() => {})", true)
        .catch(() => {});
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
