const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("desktop", {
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
  save: (name, text) => ipcRenderer.invoke("save", { name, text }),
  exportPackage: (project, preview, metadata) =>
    ipcRenderer.invoke("export-package", { project, preview, metadata }),
});
