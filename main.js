const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs').promises;
const { OpenAI } = require('openai');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const { HttpsProxyAgent } = require('https-proxy-agent');

let mainWindow;
let poeApiKeys = [];
let geminiApiKeys = [];
let proxies = [];
let currentPoeIndex = 0;
let currentGeminiIndex = 0;
let currentProxyIndex = 0;
let poeKeysExhausted = false;
let useFlashLite = false;

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1400,
        height: 900,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false
        },
        icon: path.join(__dirname, 'icon.ico'),
        title: 'Auto Prompt Professional'
    });

    mainWindow.loadFile('renderer/index.html');
    mainWindow.setMenuBarVisibility(false);
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});

// Save settings
ipcMain.handle('save-settings', async (event, settings) => {
    poeApiKeys = settings.poeApiKeys || [];
    geminiApiKeys = settings.geminiApiKeys || [];
    proxies = settings.proxies || [];
    
    const settingsPath = path.join(app.getPath('userData'), 'settings.json');
    await fs.writeFile(settingsPath, JSON.stringify(settings, null, 2));
    
    return { success: true };
});

// Load settings
ipcMain.handle('load-settings', async () => {
    const settingsPath = path.join(app.getPath('userData'), 'settings.json');
    try {
        const data = await fs.readFile(settingsPath, 'utf-8');
        const settings = JSON.parse(data);
        poeApiKeys = settings.poeApiKeys || [];
        geminiApiKeys = settings.geminiApiKeys || [];
        proxies = settings.proxies || [];
        return settings;
    } catch (error) {
        return { 
            poeApiKeys: [], 
            geminiApiKeys: [], 
            proxies: [], 
            downloadPath: app.getPath('downloads') 
        };
    }
});

// POE API Call
ipcMain.handle('call-poe-api', async (event, { model, messages }) => {
    if (poeApiKeys.length === 0 || poeKeysExhausted) {
        // Switch to Gemini if POE keys exhausted
        return callGeminiAPI(messages[0].content);
    }

    const apiKey = poeApiKeys[currentPoeIndex];
    currentPoeIndex = (currentPoeIndex + 1) % poeApiKeys.length;
    
    // Check if we've cycled through all POE keys
    if (currentPoeIndex === 0) {
        poeKeysExhausted = true;
    }

    let agent = null;
    if (proxies.length > 0) {
        const proxy = proxies[currentProxyIndex];
        currentProxyIndex = (currentProxyIndex + 1) % proxies.length;
        
        const [ip, port, username, password] = proxy.split(':');
        const proxyUrl = `http://${username}:${password}@${ip}:${port}`;
        agent = new HttpsProxyAgent(proxyUrl);
    }

    const client = new OpenAI({
        apiKey: apiKey,
        baseURL: "https://api.poe.com/v1",
        httpAgent: agent
    });

    try {
        const chat = await client.chat.completions.create({
            model: model,
            messages: messages
        });
        
        return chat.choices[0].message.content;
    } catch (error) {
        console.error('POE API Error:', error);
        // Try Gemini as fallback
        return callGeminiAPI(messages[0].content);
    }
});

// Gemini API Call
async function callGeminiAPI(prompt) {
    if (geminiApiKeys.length === 0) {
        throw new Error('No API keys available');
    }

    const apiKey = geminiApiKeys[currentGeminiIndex];
    currentGeminiIndex = (currentGeminiIndex + 1) % geminiApiKeys.length;
    
    // Switch to lite model after cycling through all keys with flash
    if (currentGeminiIndex === 0) {
        useFlashLite = !useFlashLite;
    }

    const genAI = new GoogleGenerativeAI(apiKey);
    const modelName = useFlashLite ? 'gemini-2.0-flash-lite' : 'gemini-2.0-flash';
    const model = genAI.getGenerativeModel({ model: modelName });

    try {
        const result = await model.generateContent(prompt);
        const response = await result.response;
        return response.text();
    } catch (error) {
        console.error('Gemini API Error:', error);
        throw error;
    }
}

// Select folder
ipcMain.handle('select-folder', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
        properties: ['openDirectory']
    });
    
    return result.canceled ? null : result.filePaths[0];
});

// Save file with custom name
ipcMain.handle('save-file-custom', async (event, { content, fileName, folderPath }) => {
    const defaultPath = folderPath 
        ? path.join(folderPath, fileName)
        : path.join(app.getPath('downloads'), fileName);
    
    const result = await dialog.showSaveDialog(mainWindow, {
        defaultPath: defaultPath,
        filters: [
            { name: 'Text Files', extensions: ['txt'] }
        ]
    });
    
    if (!result.canceled) {
        await fs.writeFile(result.filePath, content);
        return { success: true, path: result.filePath };
    }
    
    return { success: false };
});