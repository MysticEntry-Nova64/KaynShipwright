const { app, BrowserWindow, ipcMain, dialog: native } = require("electron");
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
    [normalUserData,...["Kayn Shipwright Lab 510","Kayn Shipwright Lab 504","Kayn Shipwright Lab 505","Kayn Shipwright Lab 506","Kayn Shipwright Lab 507","Kayn Shipwright Lab 508","Kayn Shipwright Lab 509"].map(name=>path.join(app.getPath("appData"),name))].some(folder=>path.resolve(explicitUserData).toLowerCase()===path.resolve(folder).toLowerCase()))) {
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
  let dialog;
  const testRoot = hiddenSmoke && process.env.SHIPWRIGHT_EXPLORER_FIXTURE;
  const useExplorer = !hiddenSmoke || !!testRoot;
  let workspaceStore;
  let closingReady=false;
  const batchFolders = {};
  let pendingInstanceNotice = false;
  function activatePrimary() {
    pendingInstanceNotice = true;
    if (!win || win.isDestroyed()) {return;}
    if (!hiddenSmoke) {
      if (win.isMinimized()) {win.restore();}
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
      ) {throw Error("Invalid location candidates");}
    }
    locationStore = createLocationStore(
      app.getPath("userData"),
      candidates,
    );
    win.webContents.once("did-finish-load", () => {
      if (pendingInstanceNotice) {activatePrimary();}
    });
    if (!useExplorer) {ipcMain.handle('explore-read', () => false);}
    dialog = useExplorer ? require('./native/explorer.cjs').install({
      win, ipcMain, app, native, testRoot, location:locationStore,
    }) : native;
    registerImportHandlers({
      locationStore,
      ipcMain,
      dialog,
      nativeImage: require("electron").nativeImage,
      window: win,
      directory: path.join(app.getPath("userData"), "imported-ships"),
    });
    // A diagnostic launch can ignore panel preferences without deleting the profile.
    const input=process.env.SHIPWRIGHT_INPUT_LAB;
    win.loadFile("index.html", {
      ...(process.argv.includes("--show-panels") ? {hash:"show-panels"} : {}),
      ...(["overlay","record"].includes(input) ? {query:{input}} : {}),
    });
  });
  let locationStore;
  ipcMain.handle('reset-window',event=>{
    if(!win || win.isDestroyed() || event.sender!==win.webContents ||
       event.senderFrame!==win.webContents.mainFrame){throw Error('Invalid window');}
    const display=require('electron').screen.getDisplayMatching(win.getBounds());
    const {workArea}=display;
    const {width,height,minWidth,minHeight}=windowPlan(display);
    if(win.isFullScreen()){win.setFullScreen(false);}
    if(win.isMaximized()){win.unmaximize();}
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
  ipcMain.handle('assembly',async(event,mode,model)=>{
    if(!win || event.sender!==win.webContents || event.senderFrame!==win.webContents.mainFrame){throw Error('Invalid window');}
    if(mode==='example'){return require('./assembly-example.json');}
    if(mode==='save'){
      const filename='Ship-'+require('node:crypto').randomUUID().slice(0,8)+'.assembly.json';
      const file=!useExplorer?path.join(app.getPath('userData'),filename):(await dialog.showSaveDialog(win,{defaultPath:filename,title:'Save a new assembly copy'})).filePath;
      if(!file){return false;}
      if(!file.toLowerCase().endsWith('.assembly.json')){throw Error('Use a filename ending in .assembly.json');}
      const data=JSON.stringify(model);
      if(Buffer.byteLength(data)>50000000){throw Error('Assembly exceeds 50 MB. Remove a section or use smaller sprites.');}
      await require('node:fs/promises').writeFile(file,data,{flag:'wx'});
      return file;
    }
    if(mode!=='export'){throw Error('Invalid action');}
    await require('./native/system-index.cjs').preflight((await locationStore.get()).installation,model.base);
    const parent=!useExplorer?app.getPath('userData'):(await dialog.showOpenDialog(win,{title:'Choose a destination for a new mod folder',properties:['openDirectory','createDirectory']})).filePaths[0];
    if(!parent){return false;}
    return require('./assembly-export.cjs').publish(parent,model,require('electron').nativeImage);
  });
  ipcMain.handle("save", async (event, { name, text, document, asCopy }) => {
    if (
      event.sender !== win.webContents ||
      typeof text !== "string" ||
      text.length > 50_000_000 ||
      typeof name !== "string" ||
      !/^[-\w.]+$/.test(name)
    ) {throw Error("Invalid save request");}
    const { filePath, canceled, stamp } = await dialog.showSaveDialog(win, {
      defaultPath: name, document:asCopy?undefined:document,
    });
    if (canceled) {return false;}
    const ok=await saveFile(filePath, text, stamp);
    if(useExplorer && ok){await dialog.record(document,name,filePath,text).catch(error=>console.warn('Will ask on next save',error));}
    return ok;
  });
  ipcMain.handle('workspace-read', event => {if(event.sender!==win.webContents){throw Error('Invalid sender');}return workspaceStore.read();});
  ipcMain.handle('workspace-write', (event,value) => {if(event.sender!==win.webContents){throw Error('Invalid sender');}return workspaceStore.write(value);});
  ipcMain.handle('prepare-exit',async(event,mode)=>{if(event.sender!==win.webContents||!['recover','discard'].includes(mode)){throw Error('Invalid exit request');}if(mode==='discard'){await workspaceStore.clear();}return true;});
  ipcMain.on('close-ready', event => {if(event.sender===win.webContents){closingReady=true;win.close();closingReady=false;}});
  ipcMain.handle('batch',async(event,{items,mode,metadata})=>{
    if(event.sender!==win.webContents){throw Error('Invalid sender');}
    const {preflight,runBatch}=require('./native/workspace-service.cjs');preflight(items,mode);if(mode==='package'){require('./package-service.cjs').buildDesignPack(items,metadata);}
    let parent=useExplorer ? null : batchFolders[mode];
    if(!parent){
const {canceled,filePaths}=await dialog.showOpenDialog(win,{title:mode==='save'?'Choose a folder for editable projects':'Choose a folder for exported designs',properties:['openDirectory','createDirectory']});if(canceled){return false;}parent=filePaths[0];
    }
    const decide = useExplorer ? dialog.review : async conflicts => {
      const {response} = await dialog.showMessageBox(win, {
        type:'warning', buttons:['Cancel','Keep both','Replace'], defaultId:0, cancelId:0,
        message:'Replace existing ships?',
        detail:conflicts.map(c => c.file + ' ← ' + c.incoming).join('\n') + '\nReplacing will overwrite existing contents.',
      });
      return response && conflicts.map(() => response === 1 ? 'copy' : 'replace');
    };
    const results = await runBatch(parent,items,mode,metadata,decide);
    if (!results) {return false;}
    batchFolders[mode] = parent;
    return {results,directory:parent};
  });
  app.on("window-all-closed", () => app.quit());

  ipcMain.handle("export-package", async (event, payload) => {
    if (event.sender !== win.webContents) {throw Error("Invalid sender");}
    require('./package-service.cjs').buildDesignPack([{project:payload.project,preview:payload.preview}],payload.metadata);
    const { canceled, filePaths } = await dialog.showOpenDialog(win, {
      title: "Choose a parent folder for the design package",
      properties: ["openDirectory", "createDirectory"],
    });
    if (canceled) {return false;}
    return require("./package-service.cjs").exportPackage(
      filePaths[0],
      payload.project,
      payload.preview,
      payload.metadata,
    );
  });
}
