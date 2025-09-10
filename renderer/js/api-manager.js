class APIManager {
    constructor() {
        this.apiKeys = [];
        this.currentIndex = 0;
        this.usageCount = {};
        this.failedKeys = new Set();
        this.lastUsedTime = {};
        this.rateLimitDelay = 1000; // 1 second between calls per key
    }

    // Khởi tạo danh sách API keys
    initialize(apiKeys) {
        this.apiKeys = apiKeys.filter(key => key && key.trim());
        this.currentIndex = 0;
        this.usageCount = {};
        this.failedKeys.clear();
        
        // Khởi tạo bộ đếm cho mỗi key
        this.apiKeys.forEach(key => {
            this.usageCount[key] = 0;
            this.lastUsedTime[key] = 0;
        });
        
        console.log(`✅ Đã khởi tạo ${this.apiKeys.length} API keys`);
    }

    // Lấy API key tiếp theo (xoay vòng)
    getNextApiKey() {
        if (this.apiKeys.length === 0) {
            throw new Error('Không có API key nào được cấu hình');
        }

        // Tìm key khả dụng
        let attempts = 0;
        let selectedKey = null;
        
        while (attempts < this.apiKeys.length) {
            const key = this.apiKeys[this.currentIndex];
            
            // Kiểm tra key có bị lỗi không
            if (!this.failedKeys.has(key)) {
                // Kiểm tra rate limit
                const timeSinceLastUse = Date.now() - (this.lastUsedTime[key] || 0);
                
                if (timeSinceLastUse >= this.rateLimitDelay) {
                    selectedKey = key;
                    this.lastUsedTime[key] = Date.now();
                    this.usageCount[key] = (this.usageCount[key] || 0) + 1;
                    break;
                }
            }
            
            // Chuyển sang key tiếp theo
            this.currentIndex = (this.currentIndex + 1) % this.apiKeys.length;
            attempts++;
        }

        if (!selectedKey) {
            // Nếu tất cả keys đều bận, chờ và lấy key ít dùng nhất
            selectedKey = this.getLeastUsedKey();
            this.lastUsedTime[selectedKey] = Date.now();
            this.usageCount[selectedKey]++;
        }

        // Cập nhật index cho lần sau
        this.currentIndex = (this.currentIndex + 1) % this.apiKeys.length;
        
        return selectedKey;
    }

    // Lấy key ít được sử dụng nhất
    getLeastUsedKey() {
        let minUsage = Infinity;
        let selectedKey = this.apiKeys[0];
        
        for (const key of this.apiKeys) {
            if (!this.failedKeys.has(key) && this.usageCount[key] < minUsage) {
                minUsage = this.usageCount[key];
                selectedKey = key;
            }
        }
        
        return selectedKey;
    }

    // Đánh dấu key bị lỗi
    markKeyAsFailed(key, error) {
        this.failedKeys.add(key);
        console.error(`❌ API key bị lỗi: ${key.substring(0, 10)}...`, error.message);
        
        // Tự động retry sau 5 phút
        setTimeout(() => {
            this.failedKeys.delete(key);
            console.log(`🔄 Đã khôi phục API key: ${key.substring(0, 10)}...`);
        }, 5 * 60 * 1000);
    }

    // Lấy thống kê sử dụng
    getStatistics() {
        const stats = {
            total: this.apiKeys.length,
            active: this.apiKeys.length - this.failedKeys.size,
            failed: this.failedKeys.size,
            usage: {}
        };

        this.apiKeys.forEach(key => {
            const shortKey = key.substring(0, 10) + '...';
            stats.usage[shortKey] = {
                count: this.usageCount[key] || 0,
                status: this.failedKeys.has(key) ? 'failed' : 'active'
            };
        });

        return stats;
    }

    // Reset bộ đếm
    resetCounters() {
        this.usageCount = {};
        this.apiKeys.forEach(key => {
            this.usageCount[key] = 0;
        });
        console.log('📊 Đã reset bộ đếm sử dụng API');
    }

    // Kiểm tra tính khả dụng
    hasAvailableKeys() {
        return this.apiKeys.length > 0 && this.failedKeys.size < this.apiKeys.length;
    }

    // Đợi nếu cần thiết (rate limiting)
    async waitIfNeeded() {
        const minWaitTime = Math.min(...this.apiKeys.map(key => {
            const timeSinceLastUse = Date.now() - (this.lastUsedTime[key] || 0);
            return Math.max(0, this.rateLimitDelay - timeSinceLastUse);
        }));

        if (minWaitTime > 0) {
            console.log(`⏳ Đợi ${minWaitTime}ms để tránh rate limit...`);
            await new Promise(resolve => setTimeout(resolve, minWaitTime));
        }
    }

    // Cân bằng tải giữa các keys
    async balanceLoad(batchSize) {
        const keysPerBatch = Math.ceil(batchSize / this.apiKeys.length);
        const distribution = {};
        
        this.apiKeys.forEach(key => {
            if (!this.failedKeys.has(key)) {
                distribution[key] = keysPerBatch;
            }
        });

        return distribution;
    }
}

// Export cho các module khác sử dụng
if (typeof module !== 'undefined' && module.exports) {
    module.exports = APIManager;
}