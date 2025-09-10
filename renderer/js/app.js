// Khởi tạo managers
const apiManager = new APIManager();
const proxyManager = new ProxyManager();

// Format số tiếng Việt
function formatNumber(num) {
    return new Intl.NumberFormat('vi-VN').format(num);
}

// Format thời gian
function formatTime(seconds) {
    if (seconds < 60) return `${Math.round(seconds)} giây`;
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = Math.round(seconds % 60);
    if (minutes < 60) return `${minutes} phút ${remainingSeconds} giây`;
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;
    return `${hours} giờ ${remainingMinutes} phút`;
}

// Custom Dialog replacement for prompt()
function showCustomDialog(title, defaultValue = '') {
    return new Promise((resolve) => {
        const dialog = document.getElementById('customDialog');
        const dialogTitle = document.getElementById('dialogTitle');
        const dialogInput = document.getElementById('dialogInput');
        
        dialogTitle.textContent = title;
        dialogInput.value = defaultValue;
        dialog.style.display = 'flex';
        
        // Focus input
        setTimeout(() => dialogInput.focus(), 100);
        
        // Handle Enter key
        dialogInput.onkeypress = (e) => {
            if (e.key === 'Enter') {
                closeDialog(true);
            }
        };
        
        // Store resolve function
        window.dialogResolve = resolve;
    });
}

window.closeDialog = function(confirm) {
    const dialog = document.getElementById('customDialog');
    const dialogInput = document.getElementById('dialogInput');
    
    dialog.style.display = 'none';
    
    if (window.dialogResolve) {
        if (confirm) {
            window.dialogResolve(dialogInput.value);
        } else {
            window.dialogResolve(null);
        }
        window.dialogResolve = null;
    }
};

// Main Application Controller
class AutoPromptApp {
    constructor() {
        this.apiManager = apiManager;
        this.proxyManager = proxyManager;
        this.promptGenerator = new PromptGenerator();
        
        // State management
        this.poeApiKeys = [];
        this.geminiApiKeys = [];
        this.proxies = [];
        this.generatedStructure = null;
        this.generatedPrompts = [];
        this.isGenerating = false;
        this.isPaused = false;
        this.isStopped = false;
        this.startTime = null;
        this.processedCount = 0;
        
        // Multi-threading settings
        this.concurrentThreads = 3;
        this.activeThreads = 0;
        this.minDelay = 300;
        this.maxDelay = 1000;
        this.proxyStrategy = 'round-robin';
        this.downloadPath = '';
        this.promptMode = 'diverse';
        
        // API & Proxy tracking
        this.apiUsageCount = {};
        this.proxyUsageCount = {};
        this.currentApiType = 'POE';
        
        // Settings
        this.settings = {
            poeApiKeys: [],
            geminiApiKeys: [],
            proxies: [],
            downloadPath: '',
            concurrentThreads: 3,
            minDelay: 300,
            maxDelay: 1000,
            proxyStrategy: 'round-robin'
        };
        
        // Default values for Adobe Stock
        this.adobeDefaults = {
            categoryCount: 19,
            topicCount: 4,
            subtopicCount: 2,
            promptsPerSubtopic: 80
        };
        
        // Default values for Trending
        this.trendingDefaults = {
            categoryCount: 15,
            topicCount: 5,
            subtopicCount: 2,
            promptsPerSubtopic: 80
        };
        
        this.init();
    }

    async init() {
        console.log('🚀 Khởi tạo Auto Prompt Professional...');
        console.log('📌 Version: 1.0.0 - Copyright Free Edition');
        
        try {
            // Load settings
            await this.loadSettings();
            
            // Setup event listeners
            this.setupEventListeners();
            
            // Setup advanced settings
            this.setupAdvancedSettings();
            
            // Set initial values based on source
            this.initializeDefaults();
            
            // Update calculations
            this.updateCalculations();
            
            // Update UI
            this.updateStatusBar();
            
            console.log('✅ Ứng dụng đã sẵn sàng!');
            this.showToast('Auto Prompt Professional đã sẵn sàng!', 'success');
        } catch (error) {
            console.error('❌ Lỗi khởi tạo:', error);
            this.showToast('Lỗi khởi tạo ứng dụng: ' + error.message, 'error');
        }
    }

    initializeDefaults() {
        const source = document.getElementById('categorySource').value;
        
        if (source === 'adobe') {
            // Hide category count for Adobe
            document.getElementById('categoryCountContainer').classList.add('hidden');
            document.getElementById('categoryCount').value = this.adobeDefaults.categoryCount;
            document.getElementById('topicCount').value = this.adobeDefaults.topicCount;
            document.getElementById('subtopicCount').value = this.adobeDefaults.subtopicCount;
            document.getElementById('promptsPerSubtopic').value = this.adobeDefaults.promptsPerSubtopic;
        } else {
            // Show category count for Trending
            document.getElementById('categoryCountContainer').classList.remove('hidden');
            document.getElementById('categoryCount').value = this.trendingDefaults.categoryCount;
            document.getElementById('topicCount').value = this.trendingDefaults.topicCount;
            document.getElementById('subtopicCount').value = this.trendingDefaults.subtopicCount;
            document.getElementById('promptsPerSubtopic').value = this.trendingDefaults.promptsPerSubtopic;
        }
    }

    setupEventListeners() {
        // Tab Navigation
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', (e) => this.switchTab(e));
        });

        // Dashboard Controls - Step 1
        document.getElementById('categorySource').addEventListener('change', () => this.updateCategorySource());
        document.getElementById('categoryCount').addEventListener('input', () => this.updateCalculations());
        document.getElementById('topicCount').addEventListener('input', () => this.updateCalculations());
        document.getElementById('subtopicCount').addEventListener('input', () => this.updateCalculations());
        document.getElementById('generateStructure').addEventListener('click', () => this.generateStructure());

        // Dashboard Controls - Step 2  
        document.getElementById('promptsPerSubtopic').addEventListener('input', () => this.updateCalculations());
        document.getElementById('generatePrompts').addEventListener('click', () => this.generatePrompts());
        
        // Prompt mode selection
        document.querySelectorAll('input[name="promptMode"]').forEach(radio => {
            radio.addEventListener('change', (e) => {
                this.promptMode = e.target.value;
                this.promptGenerator.setPromptMode(this.promptMode);
                console.log(`Switched to ${this.promptMode} prompt mode`);
                this.showToast(`Đã chuyển sang chế độ: ${this.promptMode === 'diverse' ? 'Đa dạng 7 yếu tố' : 'Vật dụng thường ngày'}`, 'info');
            });
        });
        
        // Structure Preview Controls
        const expandAllBtn = document.getElementById('expandAll');
        const collapseAllBtn = document.getElementById('collapseAll');
        const saveStructureBtn = document.getElementById('saveStructure');
        const confirmStructureBtn = document.getElementById('confirmStructure');
        
        if (expandAllBtn) {
            expandAllBtn.addEventListener('click', () => this.expandAllTree());
        }
        if (collapseAllBtn) {
            collapseAllBtn.addEventListener('click', () => this.collapseAllTree());
        }
        if (saveStructureBtn) {
            saveStructureBtn.addEventListener('click', () => this.saveStructureChanges());
        }
        if (confirmStructureBtn) {
            confirmStructureBtn.addEventListener('click', () => this.confirmStructure());
        }
        
        // Results Actions
        const addBulkTextBtn = document.getElementById('addBulkText');
        const copyResultsBtn = document.getElementById('copyResults');
        const downloadResultsBtn = document.getElementById('downloadResults');
        
        if (addBulkTextBtn) {
            addBulkTextBtn.addEventListener('click', () => this.showBulkAddModal());
        }
        if (copyResultsBtn) {
            copyResultsBtn.addEventListener('click', () => this.copyResults());
        }
        if (downloadResultsBtn) {
            downloadResultsBtn.addEventListener('click', () => this.downloadResultsCustom());
        }

        // Settings
        document.getElementById('saveSettings').addEventListener('click', () => this.saveSettings());
        document.getElementById('resetSettings').addEventListener('click', () => this.resetSettings());
        document.getElementById('testProxies').addEventListener('click', () => this.testProxies());

        // Auto-save on input change
        document.getElementById('poeKeysInput').addEventListener('blur', () => this.autoSaveSettings());
        document.getElementById('geminiKeysInput').addEventListener('blur', () => this.autoSaveSettings());
        document.getElementById('proxiesInput').addEventListener('blur', () => this.autoSaveSettings());

        // Progress Modal Controls
        const pauseBtn = document.getElementById('pauseBtn');
        const resumeBtn = document.getElementById('resumeBtn');
        const stopBtn = document.getElementById('stopBtn');
        
        if (pauseBtn) {
            pauseBtn.addEventListener('click', () => this.pauseGeneration());
        }
        if (resumeBtn) {
            resumeBtn.addEventListener('click', () => this.resumeGeneration());
        }
        if (stopBtn) {
            stopBtn.addEventListener('click', () => this.stopGeneration());
        }
    }

    setupAdvancedSettings() {
        // Toggle advanced settings
        const toggleBtn = document.getElementById('toggleAdvanced');
        const advancedContent = document.getElementById('advancedContent');
        
        toggleBtn.addEventListener('click', () => {
            advancedContent.classList.toggle('hidden');
            toggleBtn.classList.toggle('collapsed');
        });
        
        // Concurrent threads
        document.getElementById('concurrentThreads').addEventListener('change', (e) => {
            this.concurrentThreads = parseInt(e.target.value);
            console.log(`Đã đặt số luồng: ${this.concurrentThreads}`);
            this.showToast(`Số luồng xử lý: ${this.concurrentThreads}`, 'info');
        });
        
        // Delays
        document.getElementById('minDelay').addEventListener('change', (e) => {
            this.minDelay = parseInt(e.target.value);
        });
        
        document.getElementById('maxDelay').addEventListener('change', (e) => {
            this.maxDelay = parseInt(e.target.value);
        });
        
        // Proxy strategy
        document.getElementById('proxyStrategy').addEventListener('change', (e) => {
            this.proxyStrategy = e.target.value;
            this.proxyManager.setStrategy(this.proxyStrategy);
            this.showToast(`Chiến lược proxy: ${this.proxyStrategy}`, 'info');
        });
        
        // Folder selector
        document.getElementById('selectFolder').addEventListener('click', async () => {
            const folder = await window.electronAPI.selectFolder();
            if (folder) {
                this.downloadPath = folder;
                document.getElementById('downloadPath').value = folder;
                this.showToast(`Đã chọn thư mục: ${folder}`, 'success');
            }
        });
    }

    switchTab(e) {
        const targetTab = e.currentTarget.dataset.tab;
        
        // Update tab buttons
        document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
        e.currentTarget.classList.add('active');
        
        // Update tab panes
        document.querySelectorAll('.tab-pane').forEach(pane => pane.classList.remove('active'));
        document.getElementById(targetTab).classList.add('active');
        
        console.log(`📂 Chuyển sang tab: ${targetTab}`);
    }

    updateCategorySource() {
        const source = document.getElementById('categorySource').value;
        const categoryCountContainer = document.getElementById('categoryCountContainer');
        const categoryCountInput = document.getElementById('categoryCount');
        const topicCountInput = document.getElementById('topicCount');
        const subtopicCountInput = document.getElementById('subtopicCount');
        
        if (source === 'adobe') {
            // Hide category count for Adobe
            categoryCountContainer.classList.add('hidden');
            categoryCountInput.value = 19; // Fixed 19 categories
            
            // Set recommended values for Adobe
            topicCountInput.value = 4;
            subtopicCountInput.value = 2;
            
            this.showToast('Adobe Stock: 19 danh mục cố định, đề xuất 4 topics và 2 subtopics', 'info');
        } else {
            // Show category count for Trending
            categoryCountContainer.classList.remove('hidden');
            categoryCountInput.value = 15;
            
            // Set default values for Trending
            topicCountInput.value = 5;
            subtopicCountInput.value = 2;
            
            this.showToast('Danh mục Trending: Tùy chỉnh số lượng danh mục', 'info');
        }
        
        this.updateCalculations();
    }

    updateCalculations() {
        const source = document.getElementById('categorySource').value;
        let categories;
        
        if (source === 'adobe') {
            categories = 19; // Fixed for Adobe
        } else {
            categories = parseInt(document.getElementById('categoryCount').value) || this.trendingDefaults.categoryCount;
        }
        
        const topics = parseInt(document.getElementById('topicCount').value) || 4;
        const subtopics = parseInt(document.getElementById('subtopicCount').value) || 2;
        const promptsPerSubtopic = parseInt(document.getElementById('promptsPerSubtopic').value) || 80;
        
        const totalSubtopics = categories * topics * subtopics;
        const totalPrompts = totalSubtopics * promptsPerSubtopic;
        
        // Update display with formatted numbers
        document.getElementById('totalSubtopics').textContent = formatNumber(totalSubtopics);
        document.getElementById('totalPrompts').textContent = formatNumber(totalPrompts);
        
        // Show warning if too many prompts
        if (totalPrompts > 20000) {
            this.showToast('⚠️ Lưu ý: Tạo quá nhiều prompt có thể mất nhiều thời gian!', 'warning');
        }
    }

    // Random delay
    getRandomDelay() {
        return Math.floor(Math.random() * (this.maxDelay - this.minDelay + 1)) + this.minDelay;
    }

    // Update API & Proxy usage display
    updateUsageDisplay() {
        // API usage
        const usedPoeApis = Object.keys(this.apiUsageCount).filter(k => k.startsWith('poe')).length;
        const usedGeminiApis = Object.keys(this.apiUsageCount).filter(k => k.startsWith('gemini')).length;
        document.getElementById('apiKeyUsage').textContent = `(POE: ${usedPoeApis}/${this.poeApiKeys.length}, Gemini: ${usedGeminiApis}/${this.geminiApiKeys.length})`;
        
        // Proxy usage
        const usedProxies = Object.keys(this.proxyUsageCount).length;
        document.getElementById('proxyUsage').textContent = `(${usedProxies}/${this.proxies.length})`;
    }

    async generateStructure() {
        if (this.isGenerating) {
            this.showToast('Đang xử lý, vui lòng đợi...', 'warning');
            return;
        }

        // Validate API keys
        if (this.poeApiKeys.length === 0 && this.geminiApiKeys.length === 0) {
            this.showToast('❌ Vui lòng cấu hình API Keys trước!', 'error');
            this.switchToSettingsTab();
            return;
        }

        const mode = document.querySelector('input[name="generationMode"]:checked').value;
        this.isGenerating = true;
        this.updateStatus('Đang tạo cấu trúc...', 'processing');
        
        const categorySource = document.getElementById('categorySource').value;
        const categoryCount = categorySource === 'adobe' ? 19 : parseInt(document.getElementById('categoryCount').value);
        const topicCount = parseInt(document.getElementById('topicCount').value);
        const subtopicCount = parseInt(document.getElementById('subtopicCount').value);
        
        // Disable button
        const generateBtn = document.getElementById('generateStructure');
        generateBtn.disabled = true;
        generateBtn.innerHTML = '<span class="loading"></span> Đang xử lý...';
        
        try {
            console.log(`📊 Bắt đầu tạo cấu trúc: ${categoryCount} danh mục, ${topicCount} chủ đề, ${subtopicCount} chủ đề phụ`);
            
            // Show progress modal
            this.showProgressModal();
            document.getElementById('progressLabel').textContent = 'Đang tạo cấu trúc danh mục (1 API call)...';
            
            // Clear previous prompt cache
            this.promptGenerator.clearCache();
            
            // Generate structure with optimized single API call
            this.generatedStructure = await this.generateStructureOptimized(
                categorySource,
                categoryCount,
                topicCount,
                subtopicCount
            );
            
            // Hide progress modal
            this.hideProgressModal();
            
            // Enable generate prompts button
            document.getElementById('generatePrompts').disabled = false;
            
            // Handle mode
            if (mode === 'manual') {
                // Show tree view for manual mode
                this.renderStructureTree(this.generatedStructure);
                this.showToast('✅ Cấu trúc đã tạo xong! Bạn có thể xem và điều chỉnh.', 'success');
            } else {
                // Auto mode - continue to generate prompts
                this.showToast('✅ Cấu trúc đã tạo xong! Tự động chuyển sang tạo prompts...', 'success');
                
                // Auto start generating prompts after 2 seconds
                setTimeout(() => {
                    if (!this.isGenerating) {
                        document.getElementById('generatePrompts').click();
                    }
                }, 2000);
            }
            
            // Show success
            const totalSubtopics = this.countSubtopics();
            console.log(`✅ Đã tạo thành công cấu trúc với ${formatNumber(totalSubtopics)} chủ đề phụ!`);
            this.updateStatus('Cấu trúc đã sẵn sàng', 'ready');
            
        } catch (error) {
            console.error('❌ Lỗi tạo cấu trúc:', error);
            this.showToast(`Lỗi: ${error.message}`, 'error');
            this.updateStatus('Lỗi', 'error');
            this.hideProgressModal();
        } finally {
            this.isGenerating = false;
            generateBtn.disabled = false;
            generateBtn.innerHTML = '<span class="btn-icon">🚀</span><span>Tạo Cấu Trúc Danh Mục</span>';
        }
    }

    // TỐI ƯU: Generate structure với 1 API call
    async generateStructureOptimized(categorySource, categoryCount, topicCount, subtopicCount) {
        try {
            // Get next API key (prioritize POE)
            let apiKey, apiType;
            if (this.poeApiKeys.length > 0) {
                apiKey = this.apiManager.getNextApiKey();
                apiType = 'POE';
                this.currentApiType = 'POE';
            } else if (this.geminiApiKeys.length > 0) {
                apiKey = this.geminiApiKeys[0];
                apiType = 'Gemini';
                this.currentApiType = 'Gemini';
            } else {
                throw new Error('Không có API keys khả dụng');
            }
            
            const proxy = this.proxyManager.assignProxyToApiKey(apiKey);
            
            // Track usage
            this.apiUsageCount[`${apiType.toLowerCase()}_${apiKey}`] = (this.apiUsageCount[`${apiType.toLowerCase()}_${apiKey}`] || 0) + 1;
            this.proxyUsageCount[proxy?.original] = (this.proxyUsageCount[proxy?.original] || 0) + 1;
            
            // Update display
            this.updateUsageDisplay();
            document.getElementById('currentApiType').textContent = apiType;
            document.getElementById('currentApiKey').textContent = apiKey.substring(0, 20) + '...';
            document.getElementById('currentProxy').textContent = proxy ? proxy.ip : 'None';
            
            // Generate full structure in one call
            this.generatedStructure = await this.promptGenerator.generateFullStructure(
                categorySource,
                categoryCount,
                topicCount,
                subtopicCount
            );
            
            return this.generatedStructure;
            
        } catch (error) {
            console.error('Error generating structure:', error);
            throw error;
        }
    }

    async generatePrompts() {
        if (this.isGenerating || !this.generatedStructure) {
            this.showToast('Vui lòng tạo cấu trúc trước!', 'warning');
            return;
        }

        // Validate
        if (this.poeApiKeys.length === 0 && this.geminiApiKeys.length === 0) {
            this.showToast('❌ Vui lòng cấu hình API Keys trước!', 'error');
            return;
        }

        this.isGenerating = true;
        this.isStopped = false;
        this.isPaused = false;
        this.updateStatus('Đang tạo prompts...', 'processing');
        
        const promptsPerSubtopic = parseInt(document.getElementById('promptsPerSubtopic').value);
        const additionalText = document.getElementById('promptAddition').value.trim();
        const addPosition = document.getElementById('addonPosition').value;
        
        // Reset progress
        this.generatedPrompts = [];
        this.processedCount = 0;
        this.startTime = Date.now();
        
        const totalSubtopics = this.countSubtopics();
        const totalPromptsToGenerate = totalSubtopics * promptsPerSubtopic;
        
        console.log(`🎯 Bắt đầu tạo ${formatNumber(totalPromptsToGenerate)} prompts từ ${totalSubtopics} chủ đề phụ`);
        console.log(`🔄 Sử dụng ${this.concurrentThreads} luồng song song`);
        
        // Show progress modal
        this.showProgressModal();
        document.getElementById('progressLabel').textContent = `Đang tạo prompts (${this.concurrentThreads} luồng)...`;
        
        // Disable button
        const generateBtn = document.getElementById('generatePrompts');
        generateBtn.disabled = true;
        generateBtn.innerHTML = '<span class="loading"></span> Đang tạo prompts...';
        
        try {
            // Use multi-threaded generation
            await this.generatePromptsMultiThreaded(promptsPerSubtopic, additionalText, addPosition);
            
            // Hide progress modal
            this.hideProgressModal();
            
            if (!this.isStopped) {
                // Show results
                this.showResults();
                this.renderResultsTable(this.generatedPrompts);
                this.showToast(`✅ Đã tạo thành công ${formatNumber(this.generatedPrompts.length)} prompts!`, 'success');
                this.updateStatus('Hoàn thành', 'success');
            } else {
                this.showToast('Đã dừng quá trình tạo prompts', 'warning');
                this.updateStatus('Đã dừng', 'warning');
                
                // Show partial results if any
                if (this.generatedPrompts.length > 0) {
                    this.showResults();
                    this.renderResultsTable(this.generatedPrompts);
                }
            }
            
            console.log(`✅ Hoàn thành! Đã tạo ${this.generatedPrompts.length} prompts`);
            
        } catch (error) {
            console.error('❌ Lỗi tạo prompts:', error);
            this.showToast(`Lỗi: ${error.message}`, 'error');
            this.updateStatus('Lỗi', 'error');
            this.hideProgressModal();
        } finally {
            this.isGenerating = false;
            generateBtn.disabled = false;
            generateBtn.innerHTML = '<span class="btn-icon">✨</span><span>Bắt Đầu Tạo Prompt</span>';
        }
    }

    // ĐA LUỒNG: Generate prompts với multiple threads
    async generatePromptsMultiThreaded(promptsPerSubtopic, additionalText, addPosition) {
        const allSubtopics = [];
        
        // Collect all subtopics
        for (const category of this.generatedStructure) {
            for (const topic of category.topics) {
                for (const subtopic of topic.subtopics) {
                    allSubtopics.push({
                        category: category.name,
                        topic: topic.name,
                        subtopic: subtopic
                    });
                }
            }
        }
        
        // Process in parallel with thread limit
        const results = [];
        const queue = [...allSubtopics];
        const processing = [];
        
        while (queue.length > 0 || processing.length > 0) {
            // Check if stopped or paused
            if (this.isStopped) break;
            
            while (this.isPaused && !this.isStopped) {
                await this.delay(100);
            }
            
            // Start new threads if available
            while (processing.length < this.concurrentThreads && queue.length > 0) {
                const item = queue.shift();
                const thread = this.processSubtopic(item, promptsPerSubtopic, additionalText, addPosition);
                processing.push(thread);
                
                // Update active threads display
                document.getElementById('activeThreads').textContent = processing.length;
            }
            
            // Wait for any thread to complete
            if (processing.length > 0) {
                const completedIndex = await Promise.race(
                    processing.map((p, i) => p.then(() => i))
                );
                
                const result = await processing[completedIndex];
                if (result && result.length > 0) {
                    results.push(...result);
                }
                
                processing.splice(completedIndex, 1);
                
                // Update progress
                const progress = ((allSubtopics.length - queue.length - processing.length) / allSubtopics.length) * 100;
                this.updateProgressModal(
                    progress,
                    results.length,
                    allSubtopics.length * promptsPerSubtopic,
                    `Đã xử lý ${allSubtopics.length - queue.length} / ${allSubtopics.length} subtopics`
                );
                
                // Random delay between batches
                await this.delay(this.getRandomDelay());
            }
        }
        
        this.generatedPrompts = results;
        return results;
    }

    // Process single subtopic (1 API call per subtopic)
    async processSubtopic(item, count, additionalText, addPosition) {
        try {
            // Get API key (POE first, then Gemini)
            let apiKey, apiType;
            
            if (this.poeApiKeys.length > 0 && Math.random() > 0.3) { // 70% chance use POE if available
                const index = Math.floor(Math.random() * this.poeApiKeys.length);
                apiKey = this.poeApiKeys[index];
                apiType = 'POE';
            } else if (this.geminiApiKeys.length > 0) {
                const index = Math.floor(Math.random() * this.geminiApiKeys.length);
                apiKey = this.geminiApiKeys[index];
                apiType = 'Gemini';
            } else {
                throw new Error('No API keys available');
            }
            
            const proxy = this.proxyManager.assignProxyToApiKey(apiKey);
            
            // Track usage
            this.apiUsageCount[`${apiType.toLowerCase()}_${apiKey}`] = (this.apiUsageCount[`${apiType.toLowerCase()}_${apiKey}`] || 0) + 1;
            this.proxyUsageCount[proxy?.original] = (this.proxyUsageCount[proxy?.original] || 0) + 1;
            
            // Update display
            this.updateUsageDisplay();
            document.getElementById('currentApiType').textContent = apiType;
            document.getElementById('currentApiKey').textContent = apiKey.substring(0, 20) + '...';
            document.getElementById('currentProxy').textContent = proxy ? proxy.ip : 'None';
            
            // Generate prompts based on mode
            const prompts = await this.promptGenerator.generatePromptsForSubtopic(
                item.subtopic,
                count,
                additionalText,
                addPosition
            );
            
            console.log(`✅ Thread completed: ${item.subtopic} - ${prompts.length} prompts (${apiType})`);
            
            return prompts;
            
        } catch (error) {
            console.error(`Error processing ${item.subtopic}:`, error);
            return [];
        }
    }

    // Check for copyrighted content
    containsCopyrightedContent(text) {
        const copyrightedTerms = [
            'disney', 'marvel', 'nike', 'adidas', 'coca-cola', 'pepsi',
            'microsoft', 'apple', 'google', 'facebook', 'instagram',
            'batman', 'superman', 'spiderman', 'harry potter', 'star wars',
            'pokemon', 'mario', 'zelda', 'minecraft', 'fortnite'
        ];
        
        const lowerText = text.toLowerCase();
        return copyrightedTerms.some(term => lowerText.includes(term));
    }

    // Progress Modal Controls
    showProgressModal() {
        const modal = document.getElementById('progressModal');
        if (modal) {
            modal.style.display = 'flex';
            this.isPaused = false;
            document.getElementById('progressStatus').textContent = 'Đang khởi tạo...';
        }
    }

    hideProgressModal() {
        const modal = document.getElementById('progressModal');
        if (modal) {
            modal.style.display = 'none';
        }
    }

    pauseGeneration() {
        this.isPaused = true;
        document.getElementById('pauseBtn').style.display = 'none';
        document.getElementById('resumeBtn').style.display = 'inline-flex';
        document.getElementById('progressStatus').textContent = 'Đã tạm dừng';
        this.showToast('Đã tạm dừng quá trình', 'info');
    }

    resumeGeneration() {
        this.isPaused = false;
        document.getElementById('pauseBtn').style.display = 'inline-flex';
        document.getElementById('resumeBtn').style.display = 'none';
        document.getElementById('progressStatus').textContent = 'Đang tiếp tục...';
        this.showToast('Đã tiếp tục quá trình', 'info');
    }

    async stopGeneration() {
        const confirmed = await showCustomDialog('Bạn có chắc muốn dừng hẳn quá trình tạo prompt?');
        if (confirmed !== null && confirmed !== '') {
            this.isStopped = true;
            this.hideProgressModal();
            this.showToast('Đã dừng quá trình tạo prompt', 'warning');
        }
    }

    updateProgressModal(percentage, current, total, currentItem) {
        const progressBarFill = document.getElementById('progressBarFill');
        const progressPercentageLarge = document.getElementById('progressPercentageLarge');
        const progressProcessed = document.getElementById('progressProcessed');
        const currentProcessingDetail = document.getElementById('currentProcessingDetail');
        const progressSpeed = document.getElementById('progressSpeed');
        const progressTimeRemaining = document.getElementById('progressTimeRemaining');
        
        if (progressBarFill) {
            progressBarFill.style.width = percentage + '%';
        }
        if (progressPercentageLarge) {
            progressPercentageLarge.textContent = Math.round(percentage) + '%';
        }
        if (progressProcessed) {
            progressProcessed.textContent = `${formatNumber(current)} / ${formatNumber(total)}`;
        }
        if (currentProcessingDetail) {
            currentProcessingDetail.textContent = currentItem;
        }
        
        // Calculate speed and remaining time
        if (this.startTime && current > 0) {
            const elapsed = (Date.now() - this.startTime) / 1000;
            const speed = (current / elapsed) * 60; // items per minute
            const remaining = ((total - current) / (current / elapsed));
            
            if (progressSpeed) {
                progressSpeed.textContent = `${Math.round(speed)} prompt/phút`;
            }
            if (progressTimeRemaining) {
                progressTimeRemaining.textContent = formatTime(remaining);
            }
        }
    }

    // Enhanced Tree View with Mind Map Style
    renderStructureTree(structure) {
        const treeView = document.getElementById('structureTreeView');
        if (!treeView) return;
        
        // Calculate statistics
        const totalTopics = structure.reduce((sum, cat) => sum + cat.topics.length, 0);
        const totalSubtopics = structure.reduce((sum, cat) => 
            sum + cat.topics.reduce((topicSum, topic) => topicSum + topic.subtopics.length, 0), 0);
        
        // Render stats
        let html = `
            <div class="tree-stats">
                <div class="stat">
                    <div class="stat-value">${structure.length}</div>
                    <div class="stat-label">Danh mục</div>
                </div>
                <div class="stat">
                    <div class="stat-value">${totalTopics}</div>
                    <div class="stat-label">Chủ đề</div>
                </div>
                <div class="stat">
                    <div class="stat-value">${totalSubtopics}</div>
                    <div class="stat-label">Chủ đề phụ</div>
                </div>
            </div>
        `;
        
        // Render tree nodes
        structure.forEach((category, catIndex) => {
            html += `
                <div class="tree-node node-category" data-index="${catIndex}">
                    <div class="node-category-header">
                        <div class="node-category-title">
                            <span class="node-toggle">▼</span>
                            <span>📁</span>
                            <span>${category.name}</span>
                        </div>
                        <div class="node-actions">
                            <span class="node-badge">${category.topics.length} topics</span>
                            <button class="node-edit" data-type="category" data-indices="${catIndex}">✏️</button>
                        </div>
                    </div>
                    <div class="node-content">
            `;
            
            category.topics.forEach((topic, topicIndex) => {
                html += `
                    <div class="tree-node node-topic">
                        <div class="node-topic-title">
                            <span>📝</span>
                            <span>${topic.name}</span>
                            <span class="node-badge">${topic.subtopics.length} subs</span>
                            <button class="node-edit" data-type="topic" data-indices="${catIndex},${topicIndex}">✏️</button>
                        </div>
                        <div class="node-content">
                `;
                
                topic.subtopics.forEach((subtopic, subIndex) => {
                    html += `
                        <div class="tree-node node-subtopic">
                            <div class="node-subtopic-title">
                                <span>🔸</span>
                                <span>${subtopic}</span>
                                <button class="node-edit" data-type="subtopic" data-indices="${catIndex},${topicIndex},${subIndex}">✏️</button>
                            </div>
                        </div>
                    `;
                });
                
                html += `
                        </div>
                    </div>
                `;
            });
            
            html += `
                    </div>
                </div>
            `;
        });
        
        treeView.innerHTML = html;
        
        // Add event listeners
        this.attachTreeEventListeners();
        
        // Show the preview card
        document.getElementById('structurePreviewCard').style.display = 'block';
        document.getElementById('structurePreviewCard').scrollIntoView({ behavior: 'smooth' });
    }

    attachTreeEventListeners() {
        // Toggle nodes
        document.querySelectorAll('.node-category-header').forEach(header => {
            header.addEventListener('click', (e) => {
                if (!e.target.classList.contains('node-edit')) {
                    const node = header.parentElement;
                    const toggle = header.querySelector('.node-toggle');
                    node.classList.toggle('node-collapsed');
                    toggle.textContent = node.classList.contains('node-collapsed') ? '▶' : '▼';
                }
            });
        });
        
        // Edit buttons
        document.querySelectorAll('.node-edit').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.stopPropagation();
                const type = e.target.dataset.type;
                const indices = e.target.dataset.indices.split(',').map(i => parseInt(i));
                await this.editTreeItem(type, indices);
            });
        });
    }

    async editTreeItem(type, indices) {
        let currentValue = '';
        
        if (type === 'category') {
            currentValue = this.generatedStructure[indices[0]].name;
        } else if (type === 'topic') {
            currentValue = this.generatedStructure[indices[0]].topics[indices[1]].name;
        } else if (type === 'subtopic') {
            currentValue = this.generatedStructure[indices[0]].topics[indices[1]].subtopics[indices[2]];
        }
        
        const newValue = await showCustomDialog(`Nhập giá trị mới cho ${type}:`, currentValue);
        
        if (newValue && newValue !== currentValue) {
            // Check for copyrighted content
            if (this.containsCopyrightedContent(newValue)) {
                this.showToast('⚠️ Không được sử dụng nội dung có bản quyền!', 'warning');
                return;
            }
            
            if (type === 'category') {
                this.generatedStructure[indices[0]].name = newValue;
            } else if (type === 'topic') {
                this.generatedStructure[indices[0]].topics[indices[1]].name = newValue;
            } else if (type === 'subtopic') {
                this.generatedStructure[indices[0]].topics[indices[1]].subtopics[indices[2]] = newValue;
            }
            
            this.renderStructureTree(this.generatedStructure);
            this.showToast('Đã cập nhật cấu trúc!', 'success');
        }
    }

    expandAllTree() {
        document.querySelectorAll('.node-category').forEach(node => {
            node.classList.remove('node-collapsed');
            node.querySelector('.node-toggle').textContent = '▼';
        });
    }

    collapseAllTree() {
        document.querySelectorAll('.node-category').forEach(node => {
            node.classList.add('node-collapsed');
            node.querySelector('.node-toggle').textContent = '▶';
        });
    }

    saveStructureChanges() {
        this.showToast('Cấu trúc đã được lưu!', 'success');
        console.log('Cấu trúc hiện tại:', this.generatedStructure);
    }

    confirmStructure() {
        document.getElementById('generatePrompts').disabled = false;
        this.showToast('Cấu trúc đã được xác nhận! Bạn có thể tạo prompts.', 'success');
        
        const structurePreviewCard = document.getElementById('structurePreviewCard');
        if (structurePreviewCard) {
            structurePreviewCard.style.display = 'none';
        }
    }

    // Results Table Functions
    renderResultsTable(prompts) {
        const tbody = document.getElementById('resultsTableBody');
        if (!tbody) return;
        
        tbody.innerHTML = '';
        
        prompts.forEach((prompt, index) => {
            const row = document.createElement('tr');
            row.innerHTML = `
                <td>${index + 1}</td>
                <td class="prompt-text">${prompt}</td>
                <td class="table-actions">
                    <button class="btn btn-table" data-index="${index}" data-action="edit">✏️</button>
                    <button class="btn btn-table" data-index="${index}" data-action="delete">🗑️</button>
                </td>
            `;
            tbody.appendChild(row);
        });
        
        // Add event listeners for table actions
        tbody.querySelectorAll('.btn-table').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const index = parseInt(e.currentTarget.dataset.index);
                const action = e.currentTarget.dataset.action;
                
                if (action === 'edit') {
                    this.editPrompt(index);
                } else if (action === 'delete') {
                    this.deletePrompt(index);
                }
            });
        });
    }

    async editPrompt(index) {
        const currentPrompt = this.generatedPrompts[index];
        const newPrompt = await showCustomDialog('Chỉnh sửa prompt:', currentPrompt);
        
        if (newPrompt && newPrompt !== currentPrompt) {
            // Check for copyrighted content
            if (this.containsCopyrightedContent(newPrompt)) {
                this.showToast('⚠️ Không được sử dụng nội dung có bản quyền!', 'warning');
                return;
            }
            
            this.generatedPrompts[index] = newPrompt;
            this.renderResultsTable(this.generatedPrompts);
            this.showToast('Đã cập nhật prompt!', 'success');
        }
    }

    async deletePrompt(index) {
        const confirmed = await showCustomDialog('Xóa prompt này?');
        if (confirmed !== null && confirmed !== '') {
            this.generatedPrompts.splice(index, 1);
            this.renderResultsTable(this.generatedPrompts);
            document.getElementById('totalGenerated').textContent = formatNumber(this.generatedPrompts.length);
            this.showToast('Đã xóa prompt!', 'success');
        }
    }

    // Bulk Add Functions
    showBulkAddModal() {
        const modal = document.getElementById('bulkAddModal');
        if (modal) {
            modal.style.display = 'flex';
        }
    }

    closeBulkAddModal() {
        const modal = document.getElementById('bulkAddModal');
        if (modal) {
            modal.style.display = 'none';
        }
    }

    applyBulkAdd() {
        const position = document.getElementById('bulkAddPosition').value;
        const text = document.getElementById('bulkAddText').value.trim();
        
        if (!text) {
            this.showToast('Vui lòng nhập nội dung cần thêm!', 'warning');
            return;
        }
        
        // Check for copyrighted content
        if (this.containsCopyrightedContent(text)) {
            this.showToast('⚠️ Không được sử dụng nội dung có bản quyền!', 'warning');
            return;
        }
        
        this.generatedPrompts = this.generatedPrompts.map(prompt => {
            if (position === 'start') {
                return `${text}, ${prompt}`;
            } else {
                return `${prompt}, ${text}`;
            }
        });
        
        this.renderResultsTable(this.generatedPrompts);
        this.closeBulkAddModal();
        this.showToast('Đã thêm text vào tất cả prompts!', 'success');
    }

    // Results Functions
    showResults() {
        const resultsSection = document.getElementById('resultsSection');
        if (resultsSection) {
            resultsSection.style.display = 'block';
            resultsSection.scrollIntoView({ behavior: 'smooth' });
        }
        
        // Update stats
        const totalGenerated = document.getElementById('totalGenerated');
        if (totalGenerated) {
            totalGenerated.textContent = formatNumber(this.generatedPrompts.length);
        }
    }

    async copyResults() {
        if (this.generatedPrompts.length === 0) {
            this.showToast('Không có prompts để sao chép!', 'warning');
            return;
        }
        
        const content = this.generatedPrompts.join('\n');
        
        try {
            await navigator.clipboard.writeText(content);
            this.showToast(`✅ Đã sao chép ${formatNumber(this.generatedPrompts.length)} prompts vào clipboard!`, 'success');
        } catch (error) {
            console.error('Lỗi sao chép:', error);
            this.showToast('Không thể sao chép vào clipboard!', 'error');
        }
    }

    // Custom file save
    async downloadResultsCustom() {
        if (this.generatedPrompts.length === 0) {
            this.showToast('Không có prompts để tải xuống!', 'warning');
            return;
        }
        
        // Show save dialog
        const saveDialog = document.getElementById('saveFileDialog');
        saveDialog.style.display = 'flex';
        
        // Set default filename
        const timestamp = new Date().toISOString().slice(0, 10);
        const mode = this.promptMode === 'diverse' ? 'diverse' : 'everyday';
        document.getElementById('saveFileName').value = `prompts_${mode}_${timestamp}`;
        
        // Wait for user input
        window.saveDialogResolve = async (save) => {
            saveDialog.style.display = 'none';
            
            if (save) {
                const fileName = document.getElementById('saveFileName').value || 'prompts';
                const content = this.generatedPrompts.join('\n');
                
                try {
                    const result = await window.electronAPI.saveFileCustom({
                        content: content,
                        fileName: `${fileName}.txt`,
                        folderPath: this.downloadPath
                    });
                    
                    if (result.success) {
                        this.showToast(`✅ Đã lưu file: ${result.path}`, 'success');
                    }
                } catch (error) {
                    this.showToast('Lỗi khi lưu file!', 'error');
                }
            }
        };
    }

    // Settings Functions
    async loadSettings() {
        try {
            const settings = await window.electronAPI.loadSettings();
            
            this.settings = settings;
            
            // Load POE API Keys
            if (settings.poeApiKeys && settings.poeApiKeys.length > 0) {
                this.poeApiKeys = settings.poeApiKeys;
                document.getElementById('poeKeysInput').value = settings.poeApiKeys.join('\n');
            }
            
            // Load Gemini API Keys
            if (settings.geminiApiKeys && settings.geminiApiKeys.length > 0) {
                this.geminiApiKeys = settings.geminiApiKeys;
                document.getElementById('geminiKeysInput').value = settings.geminiApiKeys.join('\n');
            }
            
            // Initialize API Manager with POE keys first
            if (this.poeApiKeys.length > 0) {
                this.apiManager.initialize(this.poeApiKeys);
            }
            
            // Load Proxies
            if (settings.proxies && settings.proxies.length > 0) {
                this.proxies = settings.proxies;
                this.proxyManager.initialize(this.proxies);
                document.getElementById('proxiesInput').value = settings.proxies.join('\n');
            }
            
            // Load advanced settings
            if (settings.concurrentThreads) {
                this.concurrentThreads = settings.concurrentThreads;
                document.getElementById('concurrentThreads').value = settings.concurrentThreads;
            }
            if (settings.minDelay) {
                this.minDelay = settings.minDelay;
                document.getElementById('minDelay').value = settings.minDelay;
            }
            if (settings.maxDelay) {
                this.maxDelay = settings.maxDelay;
                document.getElementById('maxDelay').value = settings.maxDelay;
            }
            if (settings.downloadPath) {
                this.downloadPath = settings.downloadPath;
                document.getElementById('downloadPath').value = settings.downloadPath;
            }
            
            this.updateStatusBar();
            
            console.log('✅ Đã tải cài đặt:', {
                poeKeys: this.poeApiKeys.length,
                geminiKeys: this.geminiApiKeys.length,
                proxies: this.proxies.length
            });
            
        } catch (error) {
            console.error('Lỗi tải cài đặt:', error);
            this.showToast('Không thể tải cài đặt đã lưu', 'warning');
        }
    }

    async saveSettings() {
        // Get values from inputs
        const poeKeysText = document.getElementById('poeKeysInput').value;
        const geminiKeysText = document.getElementById('geminiKeysInput').value;
        const proxiesText = document.getElementById('proxiesInput').value;
        
        // Parse and clean
        this.poeApiKeys = poeKeysText.split('\n').filter(key => key.trim());
        this.geminiApiKeys = geminiKeysText.split('\n').filter(key => key.trim());
        this.proxies = proxiesText.split('\n').filter(proxy => proxy.trim());
        
        // Validate
        if (this.poeApiKeys.length === 0 && this.geminiApiKeys.length === 0) {
            this.showToast('⚠️ Vui lòng nhập ít nhất 1 API key (POE hoặc Gemini)!', 'warning');
            return;
        }
        
        // Initialize managers
        if (this.poeApiKeys.length > 0) {
            this.apiManager.initialize(this.poeApiKeys);
        }
        if (this.proxies.length > 0) {
            this.proxyManager.initialize(this.proxies);
        }
        
        // If we have both keys and proxies, optimize distribution
        if ((this.poeApiKeys.length > 0 || this.geminiApiKeys.length > 0) && this.proxies.length > 0) {
            const allKeys = [...this.poeApiKeys, ...this.geminiApiKeys];
            this.proxyManager.optimizeDistribution(allKeys);
        }
        
        // Prepare settings object
        this.settings = {
            poeApiKeys: this.poeApiKeys,
            geminiApiKeys: this.geminiApiKeys,
            proxies: this.proxies,
            downloadPath: this.downloadPath,
            concurrentThreads: this.concurrentThreads,
            minDelay: this.minDelay,
            maxDelay: this.maxDelay,
            proxyStrategy: this.proxyStrategy
        };
        
        try {
            // Save to electron store
            await window.electronAPI.saveSettings(this.settings);
            
            // Update UI
            this.updateStatusBar();
            
            this.showToast('✅ Đã lưu cài đặt thành công!', 'success');
            
            console.log('✅ Cài đặt đã lưu:', {
                poeKeys: this.poeApiKeys.length,
                geminiKeys: this.geminiApiKeys.length,
                proxies: this.proxies.length
            });
            
        } catch (error) {
            console.error('Lỗi lưu cài đặt:', error);
            this.showToast('❌ Lỗi khi lưu cài đặt!', 'error');
        }
    }

    async autoSaveSettings() {
        // Silent save without notification
        const poeKeysText = document.getElementById('poeKeysInput').value;
        const geminiKeysText = document.getElementById('geminiKeysInput').value;
        const proxiesText = document.getElementById('proxiesInput').value;
        
        this.poeApiKeys = poeKeysText.split('\n').filter(key => key.trim());
        this.geminiApiKeys = geminiKeysText.split('\n').filter(key => key.trim());
        this.proxies = proxiesText.split('\n').filter(proxy => proxy.trim());
        
        if (this.poeApiKeys.length > 0) {
            this.apiManager.initialize(this.poeApiKeys);
        }
        
        if (this.proxies.length > 0) {
            this.proxyManager.initialize(this.proxies);
        }
        
        this.updateStatusBar();
    }

    async resetSettings() {
        const confirmed = await showCustomDialog('Bạn có chắc muốn đặt lại tất cả cài đặt về mặc định?');
        if (!confirmed) return;
        
        // Clear inputs
        document.getElementById('poeKeysInput').value = '';
        document.getElementById('geminiKeysInput').value = '';
        document.getElementById('proxiesInput').value = '';
        
        // Clear state
        this.poeApiKeys = [];
        this.geminiApiKeys = [];
        this.proxies = [];
        this.apiManager.initialize([]);
        this.proxyManager.initialize([]);
        
        // Reset to default values
        this.initializeDefaults();
        this.concurrentThreads = 3;
        this.minDelay = 300;
        this.maxDelay = 1000;
        
        // Update UI
        this.updateStatusBar();
        
        // Save empty settings
        await this.saveSettings();
        
        this.showToast('🔄 Đã đặt lại cài đặt về mặc định', 'info');
    }

    async testProxies() {
        if (this.proxies.length === 0) {
            this.showToast('Không có proxy để kiểm tra!', 'warning');
            return;
        }
        
        const testBtn = document.getElementById('testProxies');
        testBtn.disabled = true;
        testBtn.innerHTML = '<span class="loading"></span> Đang kiểm tra...';
        
        this.showToast(`🔍 Đang kiểm tra ${this.proxies.length} proxy...`, 'info');
        
        // Show progress modal for testing
        this.showProgressModal();
        document.getElementById('progressLabel').textContent = 'Đang kiểm tra proxy...';
        
        try {
            const results = [];
            
            for (let i = 0; i < this.proxies.length; i++) {
                const proxyString = this.proxies[i];
                const progress = ((i + 1) / this.proxies.length) * 100;
                
                this.updateProgressModal(
                    progress,
                    i + 1,
                    this.proxies.length,
                    `Proxy: ${proxyString.split(':')[0]}`
                );
                
                const isWorking = await this.proxyManager.testProxy(proxyString);
                results.push({
                    proxy: proxyString,
                    status: isWorking ? 'working' : 'failed'
                });
            }
            
            const working = results.filter(r => r.status === 'working').length;
            const failed = results.filter(r => r.status === 'failed').length;
            
            let message = `Kết quả kiểm tra:\n`;
            message += `✅ Hoạt động: ${working}/${this.proxies.length}\n`;
            if (failed > 0) {
                message += `❌ Lỗi: ${failed}/${this.proxies.length}`;
            }
            
            this.showToast(message, working > 0 ? 'success' : 'error');
            
            console.log('Kết quả test proxy:', results);
            
        } catch (error) {
            console.error('Lỗi test proxy:', error);
            this.showToast('Lỗi khi kiểm tra proxy!', 'error');
        } finally {
            this.hideProgressModal();
            testBtn.disabled = false;
            testBtn.innerHTML = '<span class="btn-icon">🔌</span> Kiểm tra Proxy';
        }
    }

    // Helper Functions
    countSubtopics() {
        let count = 0;
        if (this.generatedStructure) {
            for (const category of this.generatedStructure) {
                for (const topic of category.topics) {
                    count += topic.subtopics.length;
                }
            }
        }
        return count;
    }

    updateStatusBar() {
        const totalApis = this.poeApiKeys.length + this.geminiApiKeys.length;
        document.getElementById('apiKeyCount').textContent = totalApis;
        document.getElementById('apiKeyUsage').textContent = `(POE: ${this.poeApiKeys.length}, Gemini: ${this.geminiApiKeys.length})`;
        document.getElementById('proxyCount').textContent = this.proxies.length;
    }

    updateStatus(text, type = 'ready') {
        const statusText = document.getElementById('statusText');
        const statusIndicator = document.getElementById('statusIndicator');
        
        if (statusText) {
            statusText.textContent = text;
        }
        
        if (statusIndicator) {
            // Update indicator color based on type
            statusIndicator.className = 'status-indicator';
            
            switch(type) {
                case 'processing':
                    statusIndicator.className += ' pulse';
                    statusIndicator.style.background = '#f59e0b';
                    break;
                case 'success':
                    statusIndicator.style.background = '#10b981';
                    break;
                case 'error':
                    statusIndicator.style.background = '#ef4444';
                    break;
                case 'warning':
                    statusIndicator.style.background = '#f59e0b';
                    break;
                case 'ready':
                default:
                    statusIndicator.className += ' pulse';
                    statusIndicator.style.background = '#10b981';
                    break;
            }
        }
    }

    switchToSettingsTab() {
        const settingsTabBtn = document.querySelector('[data-tab="settings"]');
        if (settingsTabBtn) {
            settingsTabBtn.click();
        }
    }

    showToast(message, type = 'info') {
        const toastContainer = document.getElementById('toastContainer');
        if (!toastContainer) {
            console.error('Toast container not found!');
            return;
        }
        
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        
        const icons = {
            success: '✅',
            error: '❌',
            info: 'ℹ️',
            warning: '⚠️'
        };
        
        // Support multi-line messages
        const formattedMessage = message.split('\n').join('<br>');
        
        toast.innerHTML = `
            <span class="toast-icon">${icons[type] || icons.info}</span>
            <span class="toast-message">${formattedMessage}</span>
        `;
        
        toastContainer.appendChild(toast);
        
        // Auto remove after 4 seconds
        setTimeout(() => {
            toast.style.animation = 'slideOut 0.3s ease forwards';
            setTimeout(() => {
                if (toast.parentNode) {
                    toast.remove();
                }
            }, 300);
        }, 4000);
    }

    delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}

// Global functions for window access
window.closeBulkAddModal = function() {
    if (window.app) {
        window.app.closeBulkAddModal();
    }
};

window.applyBulkAdd = function() {
    if (window.app) {
        window.app.applyBulkAdd();
    }
};

window.closeSaveDialog = function(save) {
    if (window.saveDialogResolve) {
        window.saveDialogResolve(save);
        window.saveDialogResolve = null;
    }
};

// Initialize app when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    console.log('🚀 Auto Prompt Professional v1.0.0');
    console.log('📝 COPYRIGHT-FREE EDITION');
    console.log('🔧 Initializing application...');
    
    // Check if we're in Electron environment
    if (typeof window.electronAPI === 'undefined') {
        console.error('❌ Không tìm thấy Electron API! Đảm bảo ứng dụng chạy trong Electron.');
        alert('Lỗi: Ứng dụng cần chạy trong môi trường Electron!');
        return;
    }
    
    // Create app instance
    window.app = new AutoPromptApp();
});

// Handle uncaught errors
window.addEventListener('error', (event) => {
    console.error('Lỗi không xử lý:', event.error);
    if (window.app) {
        window.app.showToast(`Lỗi: ${event.error.message}`, 'error');
    }
});

// Handle unhandled promise rejections
window.addEventListener('unhandledrejection', (event) => {
    console.error('Promise rejection không xử lý:', event.reason);
    if (window.app) {
        window.app.showToast(`Lỗi: ${event.reason}`, 'error');
    }
});

// Add CSS for loading animation
const style = document.createElement('style');
style.textContent = `
    @keyframes slideOut {
        to {
            transform: translateX(120%);
            opacity: 0;
        }
    }
    
    .toast-message {
        flex: 1;
        line-height: 1.4;
    }
    
    .loading {
        display: inline-block;
        width: 16px;
        height: 16px;
        border: 2px solid rgba(255,255,255,0.3);
        border-radius: 50%;
        border-top-color: white;
        animation: spin 0.8s linear infinite;
    }
    
    @keyframes spin {
        to { transform: rotate(360deg); }
    }
    
    .hidden {
        display: none !important;
    }
    
    .collapsed span {
        transform: rotate(-90deg);
        display: inline-block;
    }
`;
document.head.appendChild(style);

console.log('✅ Auto Prompt Professional Ready!');