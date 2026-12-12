const { app, BrowserWindow, ipcMain, dialog } = require("electron");
const path = require("node:path");
// Electron reports the work area in device-independent units. Leave room
// for the frame rounding outward on a scaled display with little spare space.
function windowPlan({workArea:area,scaleFactor}) {
  const pad=scaleFactor>1 ? 2 : 0;
  const width=Math.min(1440,Math.max(1,area.width-2*pad));
  const height=Math.min(960,Math.max(1,area.height-2*pad));
  return {width,height,minWidth:Math.min(1080,width),minHeight:Math.min(720,height)};
}
app.setName("Kayn Shipwright");
const normalUserData = path.join(app.getPath("appData"), "Kayn Shipwright");
const explicitUserData = process.env.SHIPWRIGHT_USER_DATA;
const hiddenSmoke = process.env.SHIPWRIGHT_TEST_HIDDEN === "1";
if (hiddenSmoke && (!explicitUserData || !path.isAbsolute(explicitUserData) ||
    path.resolve(explicitUserData).toLowerCase() === path.resolve(normalUserData).toLowerCase())) {
  process.stderr.write("Hidden smoke mode requires an explicit absolute non-default SHIPWRIGHT_USER_DATA.\n");
  process.exit(64);
}
app.setPath("userData", explicitUserData || normalUserData);

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  const { saveFile } = require("./save-service.cjs");
  const { registerImportHandlers } = require("./native/import-ipc.cjs");
  const { createLocationStore } = require("./native/location-service.cjs");
  let win;
  let workspaceStore;
  let closingReady=false;
  const batchFolders = {};
  let pendingInstanceNotice = false;
  function activatePrimary() {
    pendingInstanceNotice = true;
    if (!win || win.isDestroyed()) return;
    if (!hiddenSmoke) {
      if (win.isMinimized()) win.restore();
      win.show();
      win.focus();
    }
    if (!win.webContents.isLoadingMainFrame()) {
      win.webContents.send("single-instance-notice");
      pendingInstanceNotice = false;
    }
  }
  app.on("second-instance", activatePrimary);
  app.whenReady().then(() => {
    win = new BrowserWindow({
      show: !hiddenSmoke,
      ...windowPlan(require('electron').screen.getPrimaryDisplay()),
      backgroundColor: "#10171b",
      title: `Kayn Shipwright V${app.getVersion()}`,
      webPreferences: {
        preload: path.join(__dirname, "preload.cjs"),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    workspaceStore = require('./native/workspace-service.cjs').createWorkspaceStore(app.getPath('userData'));
    win.on('close', event => { if (!closingReady) { event.preventDefault(); win.webContents.send('prepare-close'); } });
    win.setMenuBarVisibility(false);
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (e) => e.preventDefault());
    let candidates;
    if (process.env.SHIPWRIGHT_LOCATION_CANDIDATES) {
      candidates = JSON.parse(process.env.SHIPWRIGHT_LOCATION_CANDIDATES);
      if (
        !Array.isArray(candidates) ||
        candidates.some((p) => typeof p !== "string" || !path.isAbsolute(p))
      )
        throw Error("Invalid location candidates");
    }
    const locationStore = createLocationStore(
      app.getPath("userData"),
      candidates,
    );
    win.webContents.once("did-finish-load", () => {
      if (pendingInstanceNotice) activatePrimary();
    });
    registerImportHandlers({
      locationStore,
      ipcMain,
      dialog,
      nativeImage: require("electron").nativeImage,
      window: win,
      directory: path.join(app.getPath("userData"), "imported-ships"),
    });
    // A diagnostic launch can ignore panel preferences without deleting the profile.
    win.loadFile("index.html", process.argv.includes("--show-panels") ? {hash:"show-panels"} : {});
  });
  ipcMain.handle('reset-window',event=>{
    if(!win || win.isDestroyed() || event.sender!==win.webContents ||
       event.senderFrame!==win.webContents.mainFrame)throw Error('Invalid window');
    const display=require('electron').screen.getDisplayMatching(win.getBounds());
    const {workArea}=display;
    const {width,height,minWidth,minHeight}=windowPlan(display);
    if(win.isFullScreen())win.setFullScreen(false);
    if(win.isMaximized())win.unmaximize();
    win.setMinimumSize(minWidth,minHeight);
    const x=workArea.x+Math.floor((workArea.width-width)/2);
    const y=workArea.y+Math.floor((workArea.height-height)/2);
    win.setBounds({x,y,width,height});
    const actual=win.getBounds();
    const tolerance=display.scaleFactor>1 ? 2 : 1;
    return Math.abs(actual.width-width)<=tolerance && Math.abs(actual.height-height)<=tolerance &&
      Math.abs(actual.x-x)<=tolerance && Math.abs(actual.y-y)<=tolerance &&
      actual.x>=workArea.x && actual.y>=workArea.y &&
      actual.x+actual.width<=workArea.x+workArea.width &&
      actual.y+actual.height<=workArea.y+workArea.height;
  });
  ipcMain.handle("save", async (event, { name, text }) => {
    if (
      event.sender !== win.webContents ||
      typeof text !== "string" ||
      text.length > 50_000_000 ||
      typeof name !== "string" ||
      !/^[-\w.]+$/.test(name)
    )
      throw Error("Invalid save request");
    const { filePath, canceled } = await dialog.showSaveDialog(win, {
      defaultPath: name,
    });
    if (canceled) return false;
    return saveFile(filePath, text);
  });
  ipcMain.handle('workspace-read', event => {if(event.sender!==win.webContents)throw Error('Invalid sender');return workspaceStore.read();});
  ipcMain.handle('workspace-write', (event,value) => {if(event.sender!==win.webContents)throw Error('Invalid sender');return workspaceStore.write(value);});
  ipcMain.handle('prepare-exit',async(event,mode)=>{if(event.sender!==win.webContents||!['recover','discard'].includes(mode))throw Error('Invalid exit request');if(mode==='discard')await workspaceStore.clear();return true;});
  ipcMain.on('close-ready', event => {if(event.sender===win.webContents){closingReady=true;win.close();closingReady=false;}});
  ipcMain.handle('batch',async(event,{items,mode,metadata})=>{
    if(event.sender!==win.webContents)throw Error('Invalid sender');
    const {preflight,runBatch}=require('./native/workspace-service.cjs');preflight(items,mode);if(mode==='package')require('./package-service.cjs').buildDesignPack(items,metadata);
    let parent=batchFolders[mode];
    if(!parent){const {canceled,filePaths}=await dialog.showOpenDialog(win,{title:mode==='save'?'Choose a folder for all editable projects (matching IDs will be replaced)':'Choose a folder for all exported designs',properties:['openDirectory','createDirectory']});if(canceled)return false;parent=filePaths[0];
      if(mode!=='package'){const fs=require('node:fs/promises');const existing=[];for(const item of items){const file=path.join(parent,item.project.hull.hullId+(mode==='save'?'.shipwright.json':'.ship'));try{await fs.access(file);existing.push(path.basename(file));}catch(e){if(e.code!=='ENOENT')throw e;}}if(existing.length){const answer=await dialog.showMessageBox(win,{type:'question',buttons:['Cancel','Replace matching files'],defaultId:0,cancelId:0,message:'Replace existing files?',detail:existing.join('\n')});if(answer.response!==1)return false;}}
      batchFolders[mode]=parent;
    }
    return {results:await runBatch(parent,items,mode,metadata),directory:parent};
  });
  app.on("window-all-closed", () => app.quit());

  ipcMain.handle("export-package", async (event, payload) => {
    if (event.sender !== win.webContents) throw Error("Invalid sender");
    require('./package-service.cjs').buildDesignPack([{project:payload.project,preview:payload.preview}],payload.metadata);
    const { canceled, filePaths } = await dialog.showOpenDialog(win, {
      title: "Choose a parent folder for the design package",
      properties: ["openDirectory", "createDirectory"],
    });
    if (canceled) return false;
    return require("./package-service.cjs").exportPackage(
      filePaths[0],
      payload.project,
      payload.preview,
      payload.metadata,
    );
  });
}
