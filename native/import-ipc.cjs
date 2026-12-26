const { scan, prepare, inspect, referenceSprites } = require("./ship-source.cjs");
const { createLibrary } = require("./ship-library.cjs");

function summarize(entry) {
  const hull = entry.project.hull;
  return {
    id: entry.id,
    name: hull.hullName || hull.hullId,
    hullId: hull.hullId,
    hullSize: hull.hullSize,
    source: entry.sourceName,
    createdUTC: entry.createdUTC,
  };
}

function registerImportHandlers({
  ipcMain,
  dialog,
  nativeImage,
  window,
  directory,
  locationStore,
}) {
  const library = createLibrary(directory);
  let catalog = new Map();

  function handle(channel, action) {
    ipcMain.handle(channel, async (event, ...args) => {
      if (event.sender !== window.webContents) {throw Error("Invalid sender");}
      return action(...args);
    });
  }

  async function chooseFile(title, extensions) {
    const result = await dialog.showOpenDialog(window, {
      title,
      filters: [{ name: "Shipwright import", extensions }],
      properties: ["openFile"],
    });
    return result.canceled ? null : result.filePaths?.[0] || null;
  }

  function sourceEntry(id) {
    const entry = catalog.get(id);
    if (!entry) {throw Error("Select a ship from the current source list.");}
    return entry;
  }

  function verifyImage(bytes) {
    if (nativeImage.createFromBuffer(bytes).isEmpty()) {
      throw Error("Sprite PNG could not be decoded.");
    }
  }

  handle('inventory',async()=>require('./inventory.cjs').inventory((await locationStore.get()).installation));
  handle('equipment-index',async()=>{
   const folder=(await locationStore.get()).installation;
   if(!folder){return null;}
   const discovered=await require('./catalog431.cjs').discover(require('node:path').join(folder,'starsector-core'));
   const {equipment}=require('../core-node.cjs');
   return Object.keys(discovered).filter(id=>Object.hasOwn(equipment,id)&&JSON.stringify(discovered[id])===JSON.stringify(equipment[id]));
  });
  handle('system-index',async()=>require('./system-index.cjs').readSystems((await locationStore.get()).installation));
  let index,version=0;
  handle('game-index',async()=>{
    const installation=(await locationStore.get()).installation;
    const serial=++version;
    index=null;
    if(!installation){return null;}
    const result=await require('./game-catalog.cjs').readCatalog(installation);
    if(serial!==version){throw Error('Index changed');}
    index=result;
    return {serial,installation,rows:result.summary,notes:result.notes};
  });
  handle('game-detail',(serial,key,review)=>{
    if(!index||serial!==version||typeof key!=='string'){throw Error('Refresh the game index.');}
    return index.detail(key,nativeImage,review===true);
  });
  handle("ship-library-list", async () => {
    const result = await library.list();
    return {
      entries: result.entries.map(summarize),
      warnings: result.warnings,
    };
  });

  handle("ship-library-get", async (id) => (await library.get(id)).project);
  handle("starsector-location", () => locationStore.get());
  handle("class-reference-sprites", async () =>
    referenceSprites((await locationStore.get()).installation),
  );
  handle("starsector-location-choose", async () => {
    const current = await locationStore.get();
    const choice = await dialog.showOpenDialog(window, {
      title: "Select your Starsector installation folder",
      properties: ["openDirectory"],
      defaultPath: current.installation || undefined,
    });
    if (choice.canceled || !choice.filePaths?.length) {return false;}
    return locationStore.set(choice.filePaths[0]);
  });

  handle("ship-source-scan", async () => {
    const location = await locationStore.get();
    const choice = await dialog.showOpenDialog(window, {
      title: "Choose Starsector installation or mod folder",
      properties: ["openDirectory"],
      defaultPath: location.installation || undefined,
    });
    if (choice.canceled || !choice.filePaths?.length) {return false;}
    const entries = await scan(choice.filePaths[0]);
    await locationStore.rememberIfInstallation(choice.filePaths[0]);
    catalog = new Map(entries.map((entry) => [entry.id, entry]));
    return entries.map(({ file, roots, ...entry }) => entry);
  });

  handle("ship-source-preview", async (id) => {
    const entry = sourceEntry(id);
    try {
      const result = await inspect(entry.file, entry.roots, null, verifyImage);
      const { image, hull } = result.project;
      return {
        image,
        name: hull.hullName || hull.hullId,
        hullSize: hull.hullSize,
        issues: result.issues,
      };
    } catch (error) {
      if (error.code !== "SPRITE_REQUIRED") {throw error;}
      return {
        name: entry.name,
        hullSize: entry.hullSize,
        issues: [],
        needsSprite: true,
        message: error.message,
      };
    }
  });

  handle("ship-library-add", async (id) => {
    const source = id
      ? sourceEntry(id)
      : {
          file: await chooseFile("Choose a Starsector .ship file", ["ship"]),
          roots: [],
        };
    if (!source.file) {return false;}
    let prepared;
    try {
      prepared = await prepare(source.file, source.roots, null, verifyImage);
    } catch (error) {
      if (error.code !== "SPRITE_REQUIRED") {throw error;}
      const sprite = await chooseFile(error.message, ["png"]);
      if (!sprite) {return false;}
      prepared = await prepare(source.file, source.roots, sprite, verifyImage);
    }
    const result = await library.add(prepared);
    return { entry: summarize(result.entry), duplicate: result.duplicate };
  });
}

module.exports = { registerImportHandlers };
