const { contextBridge, ipcRenderer, webFrame } = require("electron");
contextBridge.exposeInMainWorld("uiScale", {
  factor: () => webFrame.getZoomFactor(),
  resize: percent => {
    if (Number.isInteger(percent) && percent >= 80 && percent <= 150) {webFrame.setZoomFactor(percent/100);}
  },
});
contextBridge.exposeInMainWorld('shipFiles', {
  listen: callback => ipcRenderer.on('explore', (_,model) => callback(model)),
  act: (token,op,value) => ipcRenderer.invoke('explore-action',token,op,value),
});
contextBridge.exposeInMainWorld("desktop", {
  exploreRead: kind => ipcRenderer.invoke('explore-read',kind),
  inventory:()=>ipcRenderer.invoke('inventory'),equipmentIndex:()=>ipcRenderer.invoke('equipment-index'),
  systemIndex:()=>ipcRenderer.invoke('system-index'),
  gameIndex:()=>ipcRenderer.invoke('game-index'),
  gameDetail:(serial,key,review)=>ipcRenderer.invoke('game-detail',serial,key,review),
  assembly: (mode,model)=>ipcRenderer.invoke('assembly',mode,model),
  resetWindow: () => ipcRenderer.invoke('reset-window'),
  workspaceRead: () => ipcRenderer.invoke('workspace-read'),
  workspaceWrite: value => ipcRenderer.invoke('workspace-write',value),
  batch: (items,mode,metadata) => ipcRenderer.invoke('batch',{items,mode,metadata}),
  onPrepareClose: callback => ipcRenderer.on('prepare-close',callback),
  prepareExit: mode => ipcRenderer.invoke('prepare-exit',mode),
  closeReady: () => ipcRenderer.send('close-ready'),
  referenceSprites: () => ipcRenderer.invoke("class-reference-sprites"),
  starsectorLocation: () => ipcRenderer.invoke("starsector-location"),
  chooseStarsectorLocation: () =>
    ipcRenderer.invoke("starsector-location-choose"),
  onAlreadyOpen: (callback) => {
    const listener = () => callback();
    ipcRenderer.on("single-instance-notice", listener);
    return () => ipcRenderer.removeListener("single-instance-notice", listener);
  },
  libraryList: () => ipcRenderer.invoke("ship-library-list"),
  libraryGet: (id) => ipcRenderer.invoke("ship-library-get", id),
  scanShips: () => ipcRenderer.invoke("ship-source-scan"),
  previewShip: (id) => ipcRenderer.invoke("ship-source-preview", id),
  importShip: (id) => ipcRenderer.invoke("ship-library-add", id),
  save: (name, text, document, asCopy) => ipcRenderer.invoke("save", { name, text, document, asCopy }),
  exportPackage: (project, preview, metadata) =>
    ipcRenderer.invoke("export-package", { project, preview, metadata }),
});
