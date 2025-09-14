// CoinDesk API Configuration
export const coindeskConfig = {
    // API Configuration
    api: {
        baseUrl: 'https://data-api.coindesk.com',
        apiKey: 'e459128e835fcf1a73fdd58a89bedabf6efcb788838ebc612a613bb5166f8cc1',
        defaultMarket: 'binance',
        timeout: 30000, // 30 seconds
        retryAttempts: 3,
        retryDelay: 1000 // 1 second
    },
    
    // Supported Exchanges
    exchanges: [
        {
            value: 'binance',
            name: 'Binance',
            desc: 'Binance Futures Exchange',
            active: true
        },
        {
            value: 'okx',
            name: 'OKX',
            desc: 'OKX Futures Exchange',
            active: true
        },
        {
            value: 'bybit',
            name: 'Bybit',
            desc: 'Bybit Futures Exchange',
            active: true
        }
    ],
    
    // Supported Instruments (Symbol -> CoinDesk Instrument mapping)
    instruments: {
        'BTC-USDT': 'BTC-USDT-VANILLA-PERPETUAL',
        'ETH-USDT': 'ETH-USDT-VANILLA-PERPETUAL',
        'BNB-USDT': 'BNB-USDT-VANILLA-PERPETUAL',
        'ADA-USDT': 'ADA-USDT-VANILLA-PERPETUAL',
        'SOL-USDT': 'SOL-USDT-VANILLA-PERPETUAL',
        'DOT-USDT': 'DOT-USDT-VANILLA-PERPETUAL',
        'AVAX-USDT': 'AVAX-USDT-VANILLA-PERPETUAL',
        'LINK-USDT': 'LINK-USDT-VANILLA-PERPETUAL',
        'MATIC-USDT': 'MATIC-USDT-VANILLA-PERPETUAL',
        'UNI-USDT': 'UNI-USDT-VANILLA-PERPETUAL',
        'LTC-USDT': 'LTC-USDT-VANILLA-PERPETUAL',
        'XRP-USDT': 'XRP-USDT-VANILLA-PERPETUAL',
        'DOGE-USDT': 'DOGE-USDT-VANILLA-PERPETUAL',
        'SHIB-USDT': 'SHIB-USDT-VANILLA-PERPETUAL',
        'ATOM-USDT': 'ATOM-USDT-VANILLA-PERPETUAL',
        'NEAR-USDT': 'NEAR-USDT-VANILLA-PERPETUAL',
        'FTM-USDT': 'FTM-USDT-VANILLA-PERPETUAL',
        'ALGO-USDT': 'ALGO-USDT-VANILLA-PERPETUAL',
        'VET-USDT': 'VET-USDT-VANILLA-PERPETUAL',
        'ICP-USDT': 'ICP-USDT-VANILLA-PERPETUAL',
        'FIL-USDT': 'FIL-USDT-VANILLA-PERPETUAL',
        'TRX-USDT': 'TRX-USDT-VANILLA-PERPETUAL',
        'ETC-USDT': 'ETC-USDT-VANILLA-PERPETUAL',
        'XLM-USDT': 'XLM-USDT-VANILLA-PERPETUAL'
    },
    
    // Resolution mapping (TradingView -> CoinDesk aggregate minutes)
    resolutions: {
        '1': 1,      // 1 minute
        '5': 5,      // 5 minutes
        '15': 15,    // 15 minutes
        '30': 30,    // 30 minutes
        '60': 60,    // 1 hour
        '240': 240,  // 4 hours
        '480': 480,  // 8 hours
        '1D': 1440,  // 1 day (1440 minutes)
        '1W': 10080, // 1 week (10080 minutes)
        '1M': 43200  // 1 month (43200 minutes)
    },
    
    // Supported resolutions for the datafeed
    supportedResolutions: ["1", "5", "15", "30", "60", "240", "480", "1D", "1W", "1M"],
    
    // Default chart configuration
    chart: {
        symbol: 'binance:BTC-USDT',
        interval: '15',
        theme: 'dark',
        locale: 'en',
        timezone: 'UTC'
    },
    
    // API endpoints
    endpoints: {
        historicalMinutes: '/futures/v1/historical/minutes',
        historicalHours: '/futures/v1/historical/hours',
        historicalDays: '/futures/v1/historical/days',
        quotes: '/futures/v1/quotes',
        instruments: '/futures/v1/instruments'
    },
    
    // Data groups for API requests
    dataGroups: {
        basic: 'ID,MAPPING,OHLC',
        withVolume: 'ID,MAPPING,OHLC,TRADE,VOLUME',
        full: 'ID,MAPPING,OHLC,TRADE,VOLUME,STATS'
    },
    
    // Cache configuration
    cache: {
        enabled: true,
        maxSize: 100, // Maximum number of cached responses
        ttl: 300000, // 5 minutes in milliseconds
        cleanupInterval: 60000 // 1 minute cleanup interval
    },
    
    // Real-time update configuration
    realtime: {
        enabled: true,
        updateInterval: 5000, // 5 seconds
        maxRetries: 3,
        retryDelay: 2000 // 2 seconds
    },
    
    // Error handling configuration
    errorHandling: {
        showUserFriendlyErrors: true,
        logErrors: true,
        retryOnError: true,
        fallbackToCache: true
    }
};

// Helper function to get instrument for a symbol
export function getInstrumentForSymbol(symbol) {
    return coindeskConfig.instruments[symbol] || null;
}

// Helper function to get resolution in minutes
export function getResolutionMinutes(resolution) {
    return coindeskConfig.resolutions[resolution] || 1;
}

// Helper function to check if resolution is supported
export function isResolutionSupported(resolution) {
    return coindeskConfig.supportedResolutions.includes(resolution);
}

// Helper function to get data groups for request
export function getDataGroups(includeVolume = true, includeStats = false) {
    if (includeStats) {
        return coindeskConfig.dataGroups.full;
    } else if (includeVolume) {
        return coindeskConfig.dataGroups.withVolume;
    } else {
        return coindeskConfig.dataGroups.basic;
    }
}

// Helper function to build API URL
export function buildApiUrl(endpoint, params = {}) {
    const url = new URL(`${coindeskConfig.api.baseUrl}${endpoint}`);
    
    // Add default parameters
    const requestParams = {
        api_key: coindeskConfig.api.apiKey,
        market: coindeskConfig.api.defaultMarket,
        ...params
    };
    
    url.search = new URLSearchParams(requestParams).toString();
    return url.toString();
}

// Helper function to get all available symbols
export function getAllAvailableSymbols() {
    const symbols = [];
    const exchanges = coindeskConfig.exchanges.filter(ex => ex.active);
    
    for (const exchange of exchanges) {
        for (const [symbol, instrument] of Object.entries(coindeskConfig.instruments)) {
            symbols.push({
                symbol: symbol,
                full_name: `${exchange.value}:${symbol}`,
                description: `${symbol} on ${exchange.name}`,
                exchange: exchange.value,
                ticker: symbol,
                type: 'futures',
                session: '24x7',
                timezone: 'UTC',
                format: 'price',
                pricescale: 100000,
                has_intraday: true,
                has_daily: true,
                has_weekly_and_monthly: true,
                supported_resolutions: coindeskConfig.supportedResolutions,
                volume_precision: 2,
                data_status: 'streaming',
                instrument: instrument,
                exchange_name: exchange.name
            });
        }
    }
    
    return symbols;
}

export default coindeskConfig;
