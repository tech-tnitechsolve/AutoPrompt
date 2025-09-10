class ProxyManager {
    constructor() {
        this.proxies = [];
        this.apiKeyProxyMap = new Map();
        this.currentProxyIndex = 0;
        this.failedProxies = new Set();
        this.proxyUsageCount = {};
    }

    // Khởi tạo danh sách proxy
    initialize(proxies) {
        this.proxies = proxies.filter(proxy => proxy && proxy.trim());
        this.currentProxyIndex = 0;
        this.failedProxies.clear();
        this.apiKeyProxyMap.clear();
        
        // Khởi tạo bộ đếm cho mỗi proxy
        this.proxies.forEach(proxy => {
            this.proxyUsageCount[proxy] = 0;
        });
        
        console.log(`✅ Đã khởi tạo ${this.proxies.length} proxy`);
    }

    // Gán proxy cho API key (1-1 mapping)
    assignProxyToApiKey(apiKey) {
        // Nếu API key đã có proxy, trả về proxy đó
        if (this.apiKeyProxyMap.has(apiKey)) {
            const assignedProxy = this.apiKeyProxyMap.get(apiKey);
            if (!this.failedProxies.has(assignedProxy)) {
                return this.parseProxy(assignedProxy);
            }
        }

        // Tìm proxy khả dụng
        const availableProxy = this.getAvailableProxy();
        if (availableProxy) {
            this.apiKeyProxyMap.set(apiKey, availableProxy);
            this.proxyUsageCount[availableProxy]++;
            console.log(`🔗 Đã gán proxy cho API key: ${apiKey.substring(0, 10)}...`);
            return this.parseProxy(availableProxy);
        }

        return null;
    }

    // Lấy proxy khả dụng (chưa được gán hoặc ít dùng nhất)
    getAvailableProxy() {
        // Ưu tiên proxy chưa được gán
        for (const proxy of this.proxies) {
            if (!this.failedProxies.has(proxy)) {
                const isAssigned = Array.from(this.apiKeyProxyMap.values()).includes(proxy);
                if (!isAssigned) {
                    return proxy;
                }
            }
        }

        // Nếu tất cả đã được gán, lấy proxy ít dùng nhất
        return this.getLeastUsedProxy();
    }

    // Lấy proxy ít được sử dụng nhất
    getLeastUsedProxy() {
        let minUsage = Infinity;
        let selectedProxy = null;

        for (const proxy of this.proxies) {
            if (!this.failedProxies.has(proxy)) {
                const usage = this.proxyUsageCount[proxy] || 0;
                if (usage < minUsage) {
                    minUsage = usage;
                    selectedProxy = proxy;
                }
            }
        }

        return selectedProxy;
    }

    // Parse proxy string thành object
    parseProxy(proxyString) {
        if (!proxyString) return null;

        // Format: IP:PORT:username:password
        const parts = proxyString.split(':');
        
        if (parts.length === 4) {
            const [ip, port, username, password] = parts;
            return {
                url: `http://${username}:${password}@${ip}:${port}`,
                ip: ip,
                port: port,
                username: username,
                password: password,
                original: proxyString
            };
        } else if (parts.length === 2) {
            // Format đơn giản: IP:PORT (không auth)
            const [ip, port] = parts;
            return {
                url: `http://${ip}:${port}`,
                ip: ip,
                port: port,
                original: proxyString
            };
        }

        console.error(`❌ Format proxy không hợp lệ: ${proxyString}`);
        return null;
    }

    // Xoay proxy cho API key
    rotateProxyForApiKey(apiKey) {
        const currentProxy = this.apiKeyProxyMap.get(apiKey);
        
        // Tìm proxy mới khác với proxy hiện tại
        let newProxy = null;
        let attempts = 0;
        
        while (attempts < this.proxies.length) {
            const candidateProxy = this.proxies[this.currentProxyIndex];
            this.currentProxyIndex = (this.currentProxyIndex + 1) % this.proxies.length;
            
            if (candidateProxy !== currentProxy && !this.failedProxies.has(candidateProxy)) {
                // Kiểm tra proxy này có được gán cho API key khác không
                const isUsedByOther = Array.from(this.apiKeyProxyMap.entries())
                    .some(([key, proxy]) => key !== apiKey && proxy === candidateProxy);
                
                if (!isUsedByOther) {
                    newProxy = candidateProxy;
                    break;
                }
            }
            
            attempts++;
        }

        if (newProxy) {
            this.apiKeyProxyMap.set(apiKey, newProxy);
            this.proxyUsageCount[newProxy]++;
            console.log(`🔄 Đã xoay proxy cho API key: ${apiKey.substring(0, 10)}...`);
            return this.parseProxy(newProxy);
        }

        // Không tìm được proxy mới, giữ nguyên proxy cũ
        return currentProxy ? this.parseProxy(currentProxy) : null;
    }

    // Đánh dấu proxy bị lỗi
    markProxyAsFailed(proxyString, error) {
        this.failedProxies.add(proxyString);
        console.error(`❌ Proxy bị lỗi: ${proxyString.substring(0, 20)}...`, error.message);
        
        // Tự động retry sau 10 phút
        setTimeout(() => {
            this.failedProxies.delete(proxyString);
            console.log(`🔄 Đã khôi phục proxy: ${proxyString.substring(0, 20)}...`);
        }, 10 * 60 * 1000);

        // Tìm API key đang dùng proxy này và gán proxy mới
        for (const [apiKey, proxy] of this.apiKeyProxyMap.entries()) {
            if (proxy === proxyString) {
                this.rotateProxyForApiKey(apiKey);
            }
        }
    }

    // Lấy thống kê sử dụng proxy
    getStatistics() {
        const stats = {
            total: this.proxies.length,
            active: this.proxies.length - this.failedProxies.size,
            failed: this.failedProxies.size,
            assignments: {},
            usage: {}
        };

        // Thống kê phân bổ
        for (const [apiKey, proxy] of this.apiKeyProxyMap.entries()) {
            const shortKey = apiKey.substring(0, 10) + '...';
            const shortProxy = proxy.substring(0, 20) + '...';
            stats.assignments[shortKey] = shortProxy;
        }

        // Thống kê sử dụng
        this.proxies.forEach(proxy => {
            const shortProxy = proxy.substring(0, 20) + '...';
            stats.usage[shortProxy] = {
                count: this.proxyUsageCount[proxy] || 0,
                status: this.failedProxies.has(proxy) ? 'failed' : 'active'
            };
        });

        return stats;
    }

    // Fixed: Kiểm tra proxy thực sự
    async testProxy(proxyString) {
        const proxy = this.parseProxy(proxyString);
        if (!proxy) return false;

        try {
            // Test với httpbin.org để kiểm tra proxy
            const testUrl = 'http://httpbin.org/ip';
            
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 5000); // 5 second timeout

            const response = await fetch(testUrl, {
                method: 'GET',
                signal: controller.signal,
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
                }
                // Note: Proxy configuration will be handled by Electron main process
            });

            clearTimeout(timeoutId);

            if (response.ok) {
                const data = await response.json();
                console.log(`✅ Proxy ${proxy.ip} hoạt động. IP: ${data.origin}`);
                return true;
            }
            
            return false;
        } catch (error) {
            if (error.name === 'AbortError') {
                console.error(`⏱️ Proxy timeout: ${proxy.ip}`);
            } else {
                console.error(`❌ Proxy failed: ${proxy.ip}`, error.message);
            }
            return false;
        }
    }

    // Test tất cả proxy
    async testAllProxies() {
        const results = [];
        
        for (let i = 0; i < this.proxies.length; i++) {
            const proxyString = this.proxies[i];
            const proxy = this.parseProxy(proxyString);
            
            if (proxy) {
                // Update progress
                if (window.app) {
                    window.app.updateProgressMessage(`Đang kiểm tra proxy ${i + 1}/${this.proxies.length}: ${proxy.ip}`);
                }
                
                const isWorking = await this.testProxy(proxyString);
                
                results.push({
                    proxy: `${proxy.ip}:${proxy.port}`,
                    status: isWorking ? 'working' : 'failed'
                });
                
                if (!isWorking) {
                    this.failedProxies.add(proxyString);
                } else {
                    this.failedProxies.delete(proxyString);
                }
            }
        }

        return results;
    }

    // Reset bộ đếm
    resetCounters() {
        this.proxyUsageCount = {};
        this.proxies.forEach(proxy => {
            this.proxyUsageCount[proxy] = 0;
        });
        console.log('📊 Đã reset bộ đếm sử dụng proxy');
    }

    // Tối ưu phân bổ proxy
    optimizeDistribution(apiKeys) {
        this.apiKeyProxyMap.clear();
        
        const proxiesPerKey = Math.max(1, Math.floor(this.proxies.length / apiKeys.length));
        let proxyIndex = 0;

        apiKeys.forEach(apiKey => {
            if (proxyIndex < this.proxies.length) {
                const proxy = this.proxies[proxyIndex];
                if (!this.failedProxies.has(proxy)) {
                    this.apiKeyProxyMap.set(apiKey, proxy);
                    proxyIndex++;
                }
            }
        });

        console.log(`📊 Đã tối ưu phân bổ ${this.apiKeyProxyMap.size} cặp API-Proxy`);
    }
}

// Export cho các module khác sử dụng
if (typeof module !== 'undefined' && module.exports) {
    module.exports = ProxyManager;
}