const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    saveSettings: (settings) => ipcRenderer.invoke('save-settings', settings),
    loadSettings: () => ipcRenderer.invoke('load-settings'),
    callPoeAPI: (params) => ipcRenderer.invoke('call-poe-api', params),
    saveFile: (params) => ipcRenderer.invoke('save-file', params),
    saveFileCustom: (params) => ipcRenderer.invoke('save-file-custom', params),
    selectFolder: () => ipcRenderer.invoke('select-folder')
});