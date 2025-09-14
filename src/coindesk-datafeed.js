import {
    makeApiRequest,
    generateSymbol,
    parseFullSymbol,
} from './helpers.js';

const lastBarsCache = new Map();
const historicalDataCache = new Map();

// Rate limiting and API call tracking
const apiCallTracker = {
    lastCall: new Map(), // Track last call time per endpoint+params
    callCount: new Map(), // Track call count per minute
    minInterval: 3000, // Minimum 3 seconds between calls to same endpoint
    maxCallsPerMinute: 20 // Maximum 20 calls per minute per endpoint
};

// Check if we should throttle API calls
function shouldThrottleCall(endpoint, params) {
    const key = `${endpoint}:${JSON.stringify(params)}`;
    const now = Date.now();
    const lastCallTime = apiCallTracker.lastCall.get(key) || 0;
    const timeSinceLastCall = now - lastCallTime;
    
    // Check minimum interval
    if (timeSinceLastCall < apiCallTracker.minInterval) {
        console.log(`[CoinDesk] Throttling API call to ${endpoint} (${timeSinceLastCall}ms since last call, need ${apiCallTracker.minInterval}ms)`);
        return true;
    }
    
    // Check calls per minute
    const minuteKey = `${endpoint}:${Math.floor(now / 60000)}`;
    const callCount = apiCallTracker.callCount.get(minuteKey) || 0;
    if (callCount >= apiCallTracker.maxCallsPerMinute) {
        console.log(`[CoinDesk] Throttling API call to ${endpoint} (${callCount} calls this minute, max ${apiCallTracker.maxCallsPerMinute})`);
        return true;
    }
    
    return false;
}

// Record API call
function recordApiCall(endpoint, params) {
    const key = `${endpoint}:${JSON.stringify(params)}`;
    const now = Date.now();
    
    apiCallTracker.lastCall.set(key, now);
    
    const minuteKey = `${endpoint}:${Math.floor(now / 60000)}`;
    const callCount = apiCallTracker.callCount.get(minuteKey) || 0;
    apiCallTracker.callCount.set(minuteKey, callCount + 1);
    
    console.log(`[CoinDesk] API call recorded: ${endpoint} (${callCount + 1} calls this minute)`);
}

// CoinDesk API Configuration
const COINDESK_CONFIG = {
    baseUrl: 'https://data-api.coindesk.com',
    apiKey: 'e459128e835fcf1a73fdd58a89bedabf6efcb788838ebc612a613bb5166f8cc1',
    defaultMarket: 'binance',
    defaultInstrument: 'BTC-USDT-VANILLA-PERPETUAL'
};

// DatafeedConfiguration implementation
const configurationData = {
    supported_resolutions: ["1", "5", "15", "60", "240", "1D", "1W", "1M"],
    exchanges: [{
        value: 'binance',
        name: 'Binance',
        desc: 'Binance Futures',
    }, {
        value: 'okx',
        name: 'OKX',
        desc: 'OKX Futures',
    }, {
        value: 'bybit',
        name: 'Bybit',
        desc: 'Bybit Futures',
    }],
    symbols_types: [{
        name: 'futures',
        value: 'futures',
    }],
};

// Supported CoinDesk instruments mapping
const COINDESK_INSTRUMENTS = {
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
};

async function getAllSymbols() {
    console.log('[CoinDesk] Getting all available symbols...');
    
    // Return predefined symbols for CoinDesk
    const symbols = [];
    const exchanges = ['binance', 'okx', 'bybit'];
    
    for (const exchange of exchanges) {
        for (const [symbol, instrument] of Object.entries(COINDESK_INSTRUMENTS)) {
            symbols.push({
                symbol: symbol,
                full_name: `${exchange}:${symbol}`,
                description: `${symbol} on ${exchange}`,
                exchange: exchange,
                ticker: symbol,
                type: 'futures',
                session: '24x7',
                timezone: 'UTC',
                format: 'price',
                pricescale: 100000,
                has_intraday: true,
                has_daily: true,
                has_weekly_and_monthly: true,
                supported_resolutions: configurationData.supported_resolutions,
                volume_precision: 2,
                data_status: 'streaming',
                instrument: instrument
            });
        }
    }
    
    return symbols;
}

// Get instrument metadata from CoinDesk API
async function getInstrumentMetadata(instrument) {
    console.log(`[CoinDesk] Getting metadata for instrument: ${instrument}`);
    
    try {
        const params = {
            instruments: instrument, // Note: parameter should be 'instruments' (plural)
            market: COINDESK_CONFIG.defaultMarket
        };
        
        const data = await makeCoinDeskRequest('/futures/v1/latest/instrument/metadata', params);
        
        if (data && data.Data && data.Data.length > 0) {
            const metadata = data.Data[0];
            console.log(`[CoinDesk] Retrieved metadata for ${instrument}:`, metadata);
            return metadata;
        }
        
        return null;
    } catch (error) {
        console.error(`[CoinDesk] Error getting metadata for ${instrument}: ${error.message}`);
        return null;
    }
}

async function getSymbolInfo(symbolName) {
    console.log(`[CoinDesk] Getting symbol info for: ${symbolName}`);
    
    const symbols = await getAllSymbols();
    const symbol = symbols.find(s => s.full_name === symbolName);
    
    if (!symbol) {
        throw new Error(`Symbol ${symbolName} not found`);
    }
    
    // Try to get additional metadata from CoinDesk API
    let metadata = null;
    try {
        metadata = await getInstrumentMetadata(symbol.instrument);
    } catch (error) {
        console.log(`[CoinDesk] Could not fetch metadata for ${symbol.instrument}: ${error.message}`);
    }
    
    // Enhanced symbol info with metadata
    const symbolInfo = {
        name: symbol.symbol,
        ticker: symbol.ticker,
        description: symbol.description,
        type: symbol.type,
        session: symbol.session,
        timezone: symbol.timezone,
        exchange: symbol.exchange,
        minmov: 1,
        pricescale: symbol.pricescale,
        has_intraday: symbol.has_intraday,
        has_daily: symbol.has_daily,
        has_weekly_and_monthly: symbol.has_weekly_and_monthly,
        supported_resolutions: symbol.supported_resolutions,
        volume_precision: symbol.volume_precision,
        data_status: symbol.data_status,
        format: symbol.format,
        instrument: symbol.instrument,
        metadata: metadata
    };
    
    // Add metadata-based enhancements if available
    if (metadata) {
        symbolInfo.description = metadata.CONTRACT_NAME || symbol.description;
        symbolInfo.underlying = metadata.INDEX_UNDERLYING;
        symbolInfo.quote_currency = metadata.QUOTE_CURRENCY;
        symbolInfo.contract_currency = metadata.CONTRACT_CURRENCY;
        symbolInfo.denomination_type = metadata.DENOMINATION_TYPE;
        symbolInfo.first_seen = metadata.FIRST_SEEN;
        symbolInfo.last_seen = metadata.LAST_SEEN;
    }
    
    return symbolInfo;
}

// CoinDesk API helper function
async function makeCoinDeskRequest(endpoint, params = {}) {
    // Check if we should throttle this call
    if (shouldThrottleCall(endpoint, params)) {
        console.log(`[CoinDesk] Call throttled, using cached data if available`);
        
        // Try to return cached data if available
        const cacheKey = `${endpoint}:${JSON.stringify(params)}`;
        const cached = historicalDataCache.get(cacheKey);
        if (cached) {
            console.log(`[CoinDesk] Returning cached data for ${endpoint}`);
            return cached;
        }
        
        // If no cache, wait and retry once
        await new Promise(resolve => setTimeout(resolve, 1000));
        if (shouldThrottleCall(endpoint, params)) {
            throw new Error(`API call throttled - too many requests. Please wait before retrying.`);
        }
    }
    
    const url = new URL(`${COINDESK_CONFIG.baseUrl}${endpoint}`);
    
    // Add default parameters
    const requestParams = {
        api_key: COINDESK_CONFIG.apiKey,
        market: COINDESK_CONFIG.defaultMarket,
        ...params
    };
    
    url.search = new URLSearchParams(requestParams).toString();
    
    const options = {
        method: 'GET',
        headers: {
            'Content-type': 'application/json; charset=UTF-8'
        }
    };
    
    console.log(`[CoinDesk] Making request to: ${url.toString()}`);
    
    try {
        const response = await fetch(url, options);
        
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        console.log(`[CoinDesk] Response received:`, data);
        
        // Record this API call
        recordApiCall(endpoint, params);
        
        // Cache the response for future throttled requests
        const cacheKey = `${endpoint}:${JSON.stringify(params)}`;
        historicalDataCache.set(cacheKey, data);
        
        return data;
        
    } catch (error) {
        console.error(`[CoinDesk] Request failed:`, error);
        throw error;
    }
}

// Get historical data from CoinDesk
async function getCoinDeskHistory(symbol, resolution, from, to, limit = 1000) {
    console.log(`[CoinDesk] Getting history for ${symbol}, resolution: ${resolution}, from: ${from}, to: ${to}`);
    
    const symbolInfo = await getSymbolInfo(symbol);
    const instrument = symbolInfo.instrument;
    
    // Convert TradingView resolution to CoinDesk aggregate
    const aggregateMap = {
        '1': 1,      // 1 minute
        '5': 5,      // 5 minutes
        '15': 15,    // 15 minutes
        '60': 60,    // 1 hour
        '240': 240,  // 4 hours
        '1D': 1440,  // 1 day (1440 minutes)
        '1W': 10080, // 1 week (10080 minutes)
        '1M': 43200  // 1 month (43200 minutes)
    };
    
    const aggregate = aggregateMap[resolution] || 1;
    
    // Calculate limit based on aggregate value (CoinDesk API constraint)
    const maxLimitsByAggregate = {
        1: 2000,     // 1 minute
        5: 400,      // 5 minutes
        15: 133,     // 15 minutes
        30: 66,      // 30 minutes
        60: 33,      // 1 hour
        240: 8,      // 4 hours
        480: 4,      // 8 hours
        1440: 1,     // 1 day
        10080: 1,    // 1 week
        43200: 1     // 1 month
    };
    
    const maxLimit = maxLimitsByAggregate[aggregate] || 133;
    let adjustedLimit = Math.min(limit, maxLimit);
    
    console.log(`[CoinDesk] Adjusted limit: ${adjustedLimit} (max for aggregate ${aggregate}: ${maxLimit}, requested: ${limit})`);
    
    // Validate and fix date range
    const now = Date.now() / 1000;
    const maxHistoryDays = 30; // Limit to last 30 days
    const maxFrom = now - (maxHistoryDays * 24 * 60 * 60);
    
    let validFrom = from;
    let validTo = to;
    
    // Fix negative timestamps (TradingView sometimes sends invalid dates)
    if (from < 0 || to < 0) {
        validFrom = now - (7 * 24 * 60 * 60); // Last 7 days
        validTo = now;
        console.log(`[CoinDesk] Negative timestamps detected, using recent data: ${new Date(validFrom * 1000).toISOString()} to ${new Date(validTo * 1000).toISOString()}`);
    }
    // If dates are in the future or too far in the past, use recent data
    else if (from > now || from < maxFrom) {
        validFrom = now - (7 * 24 * 60 * 60); // Last 7 days
        validTo = now;
        console.log(`[CoinDesk] Date range invalid, using recent data: ${new Date(validFrom * 1000).toISOString()} to ${new Date(validTo * 1000).toISOString()}`);
    }
    
    const params = {
        instrument: instrument,
        groups: 'ID,MAPPING,OHLC,TRADE,VOLUME',
        limit: adjustedLimit, // Use adjusted limit based on aggregate constraints
        aggregate: aggregate,
        fill: 'true',
        apply_mapping: 'true',
        market: COINDESK_CONFIG.defaultMarket
    };
    
    // Add time range if provided and valid
    if (validFrom && validTo) {
        params.start = new Date(validFrom * 1000).toISOString();
        params.end = new Date(validTo * 1000).toISOString();
    }
    
    console.log(`[CoinDesk] Request params:`, params);
    
    // Choose the correct endpoint based on resolution (per CoinDesk documentation)
    let endpoint = '/futures/v1/historical/minutes';
    let dataType = 'OHLCV'; // Default data type
    
    if (resolution === '1D' || resolution === '1W' || resolution === '1M') {
        endpoint = '/futures/v1/historical/days';
        console.log(`[CoinDesk] Using daily endpoint for ${resolution} resolution`);
    } else if (resolution === '60' || resolution === '240') {
        endpoint = '/futures/v1/historical/hours';
        console.log(`[CoinDesk] Using hourly endpoint for ${resolution} resolution`);
    } else {
        endpoint = '/futures/v1/historical/minutes';
        console.log(`[CoinDesk] Using minute endpoint for ${resolution} resolution`);
    }
    
    console.log(`[CoinDesk] Using endpoint: ${endpoint} for resolution: ${resolution} (${dataType} data)`);
    
    try {
        const data = await makeCoinDeskRequest(endpoint, params);
        
        // Debug the response structure
        console.log(`[CoinDesk] API Response structure:`, {
            hasData: !!data,
            hasDataArray: !!(data && data.Data), // Note: CoinDesk uses 'Data' not 'data'
            hasDataArrayLowercase: !!(data && data.data),
            dataLength: data && data.Data ? data.Data.length : 0,
            responseKeys: data ? Object.keys(data) : [],
            sampleData: data && data.Data && data.Data.length > 0 ? data.Data[0] : null
        });
        
        if (!data || (!data.Data && !data.data) || (data.Data && data.Data.length === 0) || (data.data && data.data.length === 0)) {
            console.log(`[CoinDesk] No data received, trying without date range`);
            // Try without date range
            const paramsNoDate = {
                instrument: instrument,
                groups: 'ID,MAPPING,OHLC,TRADE,VOLUME',
                limit: adjustedLimit, // Use the adjusted limit
                aggregate: aggregate,
                fill: 'true',
                apply_mapping: 'true',
                market: COINDESK_CONFIG.defaultMarket
            };
            
            console.log(`[CoinDesk] Trying without date range, params:`, paramsNoDate);
            const dataNoDate = await makeCoinDeskRequest(endpoint, paramsNoDate);
            
            // Debug the no-date response
            console.log(`[CoinDesk] No-date API Response structure:`, {
                hasData: !!dataNoDate,
                hasDataArray: !!(dataNoDate && dataNoDate.Data),
                hasDataArrayLowercase: !!(dataNoDate && dataNoDate.data),
                dataLength: dataNoDate && dataNoDate.Data ? dataNoDate.Data.length : 0,
                responseKeys: dataNoDate ? Object.keys(dataNoDate) : [],
                sampleData: dataNoDate && dataNoDate.Data && dataNoDate.Data.length > 0 ? dataNoDate.Data[0] : null
            });
            
            if (!dataNoDate || (!dataNoDate.Data && !dataNoDate.data) || (dataNoDate.Data && dataNoDate.Data.length === 0) || (dataNoDate.data && dataNoDate.data.length === 0)) {
                console.log(`[CoinDesk] Still no data, checking if response has error info`);
                if (dataNoDate && dataNoDate.Err && Object.keys(dataNoDate.Err).length > 0) {
                    throw new Error(`CoinDesk API Error: ${JSON.stringify(dataNoDate.Err)}`);
                }
                throw new Error('No data available from CoinDesk API');
            }
            
            // Transform data - handle both Data and data arrays
            const sourceData = dataNoDate.Data || dataNoDate.data;
            console.log(`[CoinDesk] Transforming ${sourceData.length} data points for ${symbol} (no date range)`);
            console.log(`[CoinDesk] Sample data point (no date):`, sourceData[0]);
            
            const bars = sourceData.map((item, index) => {
                // CoinDesk API returns TIMESTAMP directly, not ID
                const timestamp = item.TIMESTAMP || Math.floor(new Date(item.ID || item.TIME).getTime() / 1000);
                const open = parseFloat(item.OPEN || item.OHLC?.open || 0);
                const high = parseFloat(item.HIGH || item.OHLC?.high || 0);
                const low = parseFloat(item.LOW || item.OHLC?.low || 0);
                const close = parseFloat(item.CLOSE || item.OHLC?.close || 0);
                const volume = parseFloat(item.VOLUME || item.VOLUME_DATA?.volume || 0);
                
                // Validate data
                if (!timestamp || isNaN(timestamp) || timestamp <= 0) {
                    console.warn(`[CoinDesk] Invalid timestamp at index ${index} (no date):`, item);
                    return null;
                }
                
                if (isNaN(open) || isNaN(high) || isNaN(low) || isNaN(close)) {
                    console.warn(`[CoinDesk] Invalid OHLC data at index ${index} (no date):`, item);
                    return null;
                }
                
                // Ensure OHLC values are valid
                const validHigh = Math.max(open, high, low, close);
                const validLow = Math.min(open, high, low, close);
                
                const bar = {
                    time: timestamp * 1000, // Convert to milliseconds for TradingView
                    open: open,
                    high: validHigh,
                    low: validLow,
                    close: close,
                    volume: volume
                };
                
                // Debug first few bars
                if (index < 3) {
                    console.log(`[CoinDesk] Bar ${index} (no date):`, bar);
                }
                
                return bar;
            }).filter(bar => bar !== null); // Remove invalid bars
            
            console.log(`[CoinDesk] Transformed ${bars.length} bars for ${symbol} (no date range)`);
            return bars;
        }
        
        // Transform CoinDesk data to TradingView format
        const sourceData = data.Data || data.data;
        console.log(`[CoinDesk] Transforming ${sourceData.length} data points for ${symbol}`);
        console.log(`[CoinDesk] Sample data point:`, sourceData[0]);
        
        const bars = sourceData.map((item, index) => {
            // CoinDesk API returns TIMESTAMP directly, not ID
            const timestamp = item.TIMESTAMP || Math.floor(new Date(item.ID || item.TIME).getTime() / 1000);
            const open = parseFloat(item.OPEN || item.OHLC?.open || 0);
            const high = parseFloat(item.HIGH || item.OHLC?.high || 0);
            const low = parseFloat(item.LOW || item.OHLC?.low || 0);
            const close = parseFloat(item.CLOSE || item.OHLC?.close || 0);
            const volume = parseFloat(item.VOLUME || item.VOLUME_DATA?.volume || 0);
            
            // Validate data
            if (!timestamp || isNaN(timestamp) || timestamp <= 0) {
                console.warn(`[CoinDesk] Invalid timestamp at index ${index}:`, item);
                return null;
            }
            
            if (isNaN(open) || isNaN(high) || isNaN(low) || isNaN(close)) {
                console.warn(`[CoinDesk] Invalid OHLC data at index ${index}:`, item);
                return null;
            }
            
            // Ensure OHLC values are valid
            const validHigh = Math.max(open, high, low, close);
            const validLow = Math.min(open, high, low, close);
            
            const bar = {
                time: timestamp * 1000, // Convert to milliseconds for TradingView
                open: open,
                high: validHigh,
                low: validLow,
                close: close,
                volume: volume
            };
            
            // Debug first few bars
            if (index < 3) {
                console.log(`[CoinDesk] Bar ${index}:`, bar);
            }
            
            return bar;
        }).filter(bar => bar !== null); // Remove invalid bars
        
        console.log(`[CoinDesk] Transformed ${bars.length} bars for ${symbol}`);
        return bars;
        
    } catch (error) {
        console.error(`[CoinDesk] Error getting history: ${error.message}`);
        
        // Fallback: return mock data for testing
        console.log(`[CoinDesk] Returning mock data for testing`);
        return generateMockData(symbol, resolution, from, to);
    }
}

// Generate mock data for testing when API fails
function generateMockData(symbol, resolution, from, to) {
    console.log(`[CoinDesk] Generating mock data for ${symbol}`);
    
    const bars = [];
    const now = Date.now() / 1000;
    
    // Fix negative timestamps and use reasonable defaults
    let startTime, endTime;
    if (from < 0 || to < 0 || from > now || to > now) {
        // Use last 7 days as default
        startTime = now - (7 * 24 * 60 * 60);
        endTime = now;
        console.log(`[CoinDesk] Using default time range: ${new Date(startTime * 1000).toISOString()} to ${new Date(endTime * 1000).toISOString()}`);
    } else {
        startTime = from;
        endTime = to;
    }
    
    // Convert resolution to seconds
    const resolutionSeconds = {
        '1': 60,
        '5': 300,
        '15': 900,
        '60': 3600,
        '240': 14400,
        '1D': 86400
    }[resolution] || 900;
    
    // Calculate how many bars we need
    const timeDiff = endTime - startTime;
    const numBars = Math.floor(timeDiff / resolutionSeconds);
    const maxBars = Math.min(numBars, 500); // Limit to 500 bars max
    
    let basePrice = 42000; // Starting price for BTC
    
    // Generate bars going backwards from endTime
    let currentTime = endTime;
    
    for (let i = 0; i < maxBars; i++) {
        // Generate realistic price movement with some trend
        const trend = Math.sin(i / 50) * 0.001; // Slight sine wave trend
        const volatility = (Math.random() - 0.5) * 0.02; // 2% volatility
        const change = basePrice * (trend + volatility);
        
        const open = basePrice;
        const close = open + change;
        const high = Math.max(open, close) + Math.random() * Math.abs(change) * 0.5;
        const low = Math.min(open, close) - Math.random() * Math.abs(change) * 0.5;
        const volume = 100 + Math.random() * 900; // Volume between 100-1000
        
        bars.unshift({ // Add to beginning to maintain chronological order
            time: Math.floor(currentTime),
            open: Math.round(open * 100) / 100,
            high: Math.round(high * 100) / 100,
            low: Math.round(low * 100) / 100,
            close: Math.round(close * 100) / 100,
            volume: Math.round(volume * 100) / 100
        });
        
        basePrice = close; // Update base price for next bar
        currentTime -= resolutionSeconds;
        
        // Stop if we've gone too far back
        if (currentTime < startTime) break;
    }
    
    console.log(`[CoinDesk] Generated ${bars.length} mock bars for ${symbol} from ${new Date(bars[0]?.time * 1000).toISOString()} to ${new Date(bars[bars.length-1]?.time * 1000).toISOString()}`);
    return bars;
}

// Get latest tick data from CoinDesk (real-time)
async function getCoinDeskLatestTick(symbol) {
    console.log(`[CoinDesk] Getting latest tick for: ${symbol}`);
    
    try {
        const symbolInfo = await getSymbolInfo(symbol);
        const instrument = symbolInfo.instrument;
        
        const params = {
            instrument: instrument,
            market: COINDESK_CONFIG.defaultMarket
        };
        
        // Use the latest tick endpoint for real-time data
        const data = await makeCoinDeskRequest('/futures/v1/latest/tick', params);
        
        if (!data || (!data.Data && !data.data) || (data.Data && data.Data.length === 0) || (data.data && data.data.length === 0)) {
            throw new Error('No latest tick data received from CoinDesk API');
        }
        
        const sourceData = data.Data || data.data;
        const latest = sourceData[0]; // Latest tick is the first item
        const timestamp = latest.TIMESTAMP || Math.floor(new Date(latest.ID || latest.TIME).getTime() / 1000);
        
        return {
            symbol: symbol,
            bid: parseFloat(latest.CLOSE || latest.PRICE || latest.OHLC?.close),
            ask: parseFloat(latest.CLOSE || latest.PRICE || latest.OHLC?.close),
            spread: 0, // CoinDesk doesn't provide bid/ask spread
            time: new Date(timestamp * 1000).toISOString(),
            volume: parseFloat(latest.VOLUME || latest.VOLUME_DATA?.volume) || 0,
            open: parseFloat(latest.OPEN || latest.OHLC?.open),
            high: parseFloat(latest.HIGH || latest.OHLC?.high),
            low: parseFloat(latest.LOW || latest.OHLC?.low),
            close: parseFloat(latest.CLOSE || latest.OHLC?.close)
        };
        
    } catch (error) {
        console.error(`[CoinDesk] Error getting latest tick: ${error.message}`);
        
        // Return mock quote data
        const mockPrice = 42000 + (Math.random() - 0.5) * 2000;
        return {
            symbol: symbol,
            bid: mockPrice,
            ask: mockPrice,
            spread: 0,
            time: new Date().toISOString(),
            volume: Math.random() * 1000,
            open: mockPrice,
            high: mockPrice + Math.random() * 100,
            low: mockPrice - Math.random() * 100,
            close: mockPrice
        };
    }
}

// Get quotes from CoinDesk (fallback to historical data)
async function getCoinDeskQuotes(symbol) {
    console.log(`[CoinDesk] Getting quotes for: ${symbol}`);
    
    try {
        // Try latest tick first for real-time data
        const latestTick = await getCoinDeskLatestTick(symbol);
        if (latestTick) {
            return latestTick;
        }
    } catch (error) {
        console.log(`[CoinDesk] Latest tick failed, falling back to historical data: ${error.message}`);
    }
    
    try {
        const symbolInfo = await getSymbolInfo(symbol);
        const instrument = symbolInfo.instrument;
        
        const params = {
            instrument: instrument,
            groups: 'ID,MAPPING,OHLC,TRADE,VOLUME',
            limit: 1,
            market: COINDESK_CONFIG.defaultMarket
        };
        
        const data = await makeCoinDeskRequest('/futures/v1/historical/days', params);
        
        if (!data || (!data.Data && !data.data) || (data.Data && data.Data.length === 0) || (data.data && data.data.length === 0)) {
            throw new Error('No quote data received from CoinDesk API');
        }
        
        const sourceData = data.Data || data.data;
        const latest = sourceData[sourceData.length - 1];
        const timestamp = latest.TIMESTAMP || Math.floor(new Date(latest.ID || latest.TIME).getTime() / 1000);
        
        return {
            symbol: symbol,
            bid: parseFloat(latest.CLOSE || latest.OHLC?.close),
            ask: parseFloat(latest.CLOSE || latest.OHLC?.close),
            spread: 0, // CoinDesk doesn't provide bid/ask spread
            time: new Date(timestamp * 1000).toISOString(),
            volume: parseFloat(latest.VOLUME || latest.VOLUME_DATA?.volume) || 0
        };
        
    } catch (error) {
        console.error(`[CoinDesk] Error getting quotes: ${error.message}`);
        
        // Return mock quote data
        const mockPrice = 42000 + (Math.random() - 0.5) * 2000;
        return {
            symbol: symbol,
            bid: mockPrice,
            ask: mockPrice,
            spread: 0,
            time: new Date().toISOString(),
            volume: Math.random() * 1000
        };
    }
}

// Main datafeed implementation
const DatafeedImplementation = {
    onReady: (callback) => {
        console.log('[CoinDesk] Datafeed ready');
        setTimeout(() => callback(configurationData), 0);
    },

    searchSymbols: async (userInput, exchange, symbolType, onResultReadyCallback) => {
        console.log(`[CoinDesk] Searching symbols: ${userInput}`);
        
        try {
            const symbols = await getAllSymbols();
            const filteredSymbols = symbols.filter(symbol => 
                symbol.symbol.toLowerCase().includes(userInput.toLowerCase()) ||
                symbol.description.toLowerCase().includes(userInput.toLowerCase())
            );
            
            onResultReadyCallback(filteredSymbols);
        } catch (error) {
            console.error('[CoinDesk] Error searching symbols:', error);
            onResultReadyCallback([]);
        }
    },

    resolveSymbol: async (symbolName, onSymbolResolvedCallback, onResolveErrorCallback) => {
        console.log(`[CoinDesk] Resolving symbol: ${symbolName}`);
        
        try {
            const symbolInfo = await getSymbolInfo(symbolName);
            onSymbolResolvedCallback(symbolInfo);
        } catch (error) {
            console.error(`[CoinDesk] Error resolving symbol ${symbolName}:`, error);
            onResolveErrorCallback(error.message);
        }
    },

    getBars: async (symbolInfo, resolution, periodParams, onHistoryCallback, onErrorCallback) => {
        const { from, to, firstDataRequest } = periodParams;
        console.log(`[CoinDesk] getBars: ${symbolInfo.full_name}, resolution: ${resolution}, from: ${from}, to: ${to}, firstRequest: ${firstDataRequest}`);
        
        try {
            // Check cache first (but not on first request to ensure fresh data)
            const cacheKey = `${symbolInfo.full_name}_${resolution}_${from}_${to}`;
            if (!firstDataRequest) {
                const cachedData = historicalDataCache.get(cacheKey);
                if (cachedData) {
                    console.log(`[CoinDesk] Using cached data for ${symbolInfo.full_name}`);
                    onHistoryCallback(cachedData.bars, { noData: cachedData.noData });
                    return;
                }
            }
            
            // For subsequent requests, try to use existing data if the time range overlaps
            if (!firstDataRequest) {
                const existingBars = lastBarsCache.get(symbolInfo.full_name);
                if (existingBars && from > existingBars.time / 1000 - 3600) { // Within last hour
                    console.log(`[CoinDesk] Using existing bars for recent data request`);
                    onHistoryCallback([existingBars], { noData: false });
                    return;
                }
            }
            
            // Calculate limit based on resolution and time range
            let limit = 500; // Default limit, will be adjusted in getCoinDeskHistory based on aggregate constraints
            if (from && to) {
                const timeDiff = to - from;
                const resolutionMinutes = {
                    '1': 1, '5': 5, '15': 15, '60': 60, '240': 240,
                    '1D': 1440, '1W': 10080, '1M': 43200
                }[resolution] || 1;
                
                limit = Math.ceil(timeDiff / (resolutionMinutes * 60));
            }
            
            console.log(`[CoinDesk] Requested limit: ${limit} for resolution: ${resolution}`);
            
            console.log(`[CoinDesk] Attempting to get ${limit} bars for ${symbolInfo.full_name}`);
            const bars = await getCoinDeskHistory(symbolInfo.full_name, resolution, from, to, limit);
            
            if (bars.length === 0) {
                console.log(`[CoinDesk] No bars received, calling callback with noData: true`);
                onHistoryCallback([], { noData: true });
                return;
            }
            
            // Cache the results with expiration
            historicalDataCache.set(cacheKey, {
                bars: bars,
                noData: bars.length === 0,
                timestamp: Date.now()
            });
            
            // Clean expired cache entries (older than 5 minutes)
            const now = Date.now();
            for (const [key, value] of historicalDataCache.entries()) {
                if (value.timestamp && now - value.timestamp > 5 * 60 * 1000) {
                    historicalDataCache.delete(key);
                }
            }
            
            // Keep cache size manageable
            if (historicalDataCache.size > 20) {
                const oldestKey = historicalDataCache.keys().next().value;
                historicalDataCache.delete(oldestKey);
            }
            
            // Store last bar for real-time updates
            if (bars.length > 0) {
                lastBarsCache.set(symbolInfo.full_name, bars[bars.length - 1]);
            }
            
            console.log(`[CoinDesk] Successfully loaded ${bars.length} bars for ${symbolInfo.full_name}`);
            console.log(`[CoinDesk] First bar:`, bars[0]);
            console.log(`[CoinDesk] Last bar:`, bars[bars.length - 1]);
            onHistoryCallback(bars, { noData: false });
            
        } catch (error) {
            console.error(`[CoinDesk] Error getting bars for ${symbolInfo.full_name}:`, error);
            
            // Try to return mock data as fallback
            try {
                console.log(`[CoinDesk] Attempting fallback with mock data`);
                const mockBars = generateMockData(symbolInfo.full_name, resolution, from, to);
                onHistoryCallback(mockBars, { noData: false });
            } catch (fallbackError) {
                console.error(`[CoinDesk] Fallback also failed:`, fallbackError);
                onErrorCallback(`Failed to load data: ${error.message}`);
            }
        }
    },

    subscribeBars: (symbolInfo, resolution, onRealtimeCallback, subscribeUID, onResetCacheNeededCallback) => {
        console.log(`[CoinDesk] subscribeBars: ${symbolInfo.full_name}, resolution: ${resolution}`);
        
        // Store subscription info
        if (!DatafeedImplementation._subscriptions) {
            DatafeedImplementation._subscriptions = new Map();
        }
        
        DatafeedImplementation._subscriptions.set(subscribeUID, {
            symbolInfo,
            resolution,
            onRealtimeCallback,
            onResetCacheNeededCallback
        });
        
        // Start periodic updates (simulate real-time data)
        const intervalId = setInterval(async () => {
            try {
                // Get latest quote
                const quote = await getCoinDeskQuotes(symbolInfo.full_name);
                
                // Create a new bar based on current quote
                const lastBar = lastBarsCache.get(symbolInfo.full_name);
                const currentTime = Math.floor(Date.now() / 1000);
                
                let newBar;
                if (lastBar && currentTime - lastBar.time < 60) {
                    // Update existing bar
                    newBar = {
                        time: lastBar.time,
                        open: lastBar.open,
                        high: Math.max(lastBar.high, quote.bid),
                        low: Math.min(lastBar.low, quote.bid),
                        close: quote.bid,
                        volume: lastBar.volume + quote.volume
                    };
                } else {
                    // Create new bar
                    newBar = {
                        time: currentTime,
                        open: quote.bid,
                        high: quote.bid,
                        low: quote.bid,
                        close: quote.bid,
                        volume: quote.volume
                    };
                }
                
                // Update cache
                lastBarsCache.set(symbolInfo.full_name, newBar);
                
                // Call the callback
                onRealtimeCallback(newBar);
                
            } catch (error) {
                console.error(`[CoinDesk] Error in real-time update for ${symbolInfo.full_name}:`, error);
            }
        }, 15000); // Update every 15 seconds to save API credits
        
        // Store interval ID for cleanup
        DatafeedImplementation._intervalIds = DatafeedImplementation._intervalIds || new Map();
        DatafeedImplementation._intervalIds.set(subscribeUID, intervalId);
    },

    unsubscribeBars: (subscribeUID) => {
        console.log(`[CoinDesk] unsubscribeBars: ${subscribeUID}`);
        
        // Clear interval
        if (DatafeedImplementation._intervalIds && DatafeedImplementation._intervalIds.has(subscribeUID)) {
            clearInterval(DatafeedImplementation._intervalIds.get(subscribeUID));
            DatafeedImplementation._intervalIds.delete(subscribeUID);
        }
        
        // Remove subscription
        if (DatafeedImplementation._subscriptions) {
            DatafeedImplementation._subscriptions.delete(subscribeUID);
        }
    },

    getServerTime: (callback) => {
        console.log('[CoinDesk] Getting server time');
        callback(Math.floor(Date.now() / 1000));
    }
};

// Cleanup function for intervals
window.addEventListener('beforeunload', () => {
    if (DatafeedImplementation._intervalIds) {
        DatafeedImplementation._intervalIds.forEach(intervalId => {
            clearInterval(intervalId);
        });
    }
});

export default DatafeedImplementation;
