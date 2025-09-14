# CoinDesk API Integration Guide

## 🚀 Overview

This guide covers the integration of the **CoinDesk Data API** into the TradingView charting library. The CoinDesk API provides advanced futures data and is more comprehensive than CryptoCompare for institutional-grade trading applications.

## 📚 API Documentation

- **Main Documentation**: [CoinDesk Developers](https://developers.coindesk.com/documentation)
- **Futures Historical Minutes**: [API Endpoint](https://developers.coindesk.com/documentation/data-api/futures_v1_historical_minutes)
- **API Key**: `e459128e835fcf1a73fdd58a89bedabf6efcb788838ebc612a613bb5166f8cc1`

## 🔄 CryptoCompare vs CoinDesk Comparison

| Feature | CryptoCompare | CoinDesk API |
|---------|---------------|--------------|
| **Data Type** | Spot & Futures | Advanced Futures |
| **Exchanges** | 100+ exchanges | Binance, OKX, Bybit |
| **Data Quality** | Good | Institutional Grade |
| **Real-time** | WebSocket | REST + WebSocket |
| **Rate Limits** | 1000/month (free) | Higher limits |
| **Data Structure** | Simple OHLCV | Rich OHLCV + Stats |
| **Mapping** | Basic | Advanced instrument mapping |
| **Ownership** | CoinDesk | CoinDesk |

## 🏗️ Architecture

### Files Created:
1. **`src/coindesk-datafeed.js`** - Main datafeed implementation
2. **`src/coindesk-config.js`** - Configuration and helper functions
3. **`coindesk-test.html`** - Test page with side-by-side layout

### Key Features:
- **Multi-exchange support** (Binance, OKX, Bybit)
- **Advanced instrument mapping** (e.g., BTC-USDT → BTC-USDT-VANILLA-PERPETUAL)
- **Comprehensive data groups** (ID, MAPPING, OHLC, TRADE, VOLUME, STATS)
- **Smart caching** with TTL and size limits
- **Error handling** with retry logic
- **Real-time updates** simulation

## 🔧 API Configuration

### Base Configuration
```javascript
const COINDESK_CONFIG = {
    baseUrl: 'https://data-api.coindesk.com',
    apiKey: 'e459128e835fcf1a73fdd58a89bedabf6efcb788838ebc612a613bb5166f8cc1',
    defaultMarket: 'binance',
    timeout: 30000,
    retryAttempts: 3
};
```

### Supported Exchanges
- **Binance** - Primary exchange
- **OKX** - Secondary exchange
- **Bybit** - Tertiary exchange

### Supported Instruments
```javascript
const COINDESK_INSTRUMENTS = {
    'BTC-USDT': 'BTC-USDT-VANILLA-PERPETUAL',
    'ETH-USDT': 'ETH-USDT-VANILLA-PERPETUAL',
    'BNB-USDT': 'BNB-USDT-VANILLA-PERPETUAL',
    // ... 25+ more instruments
};
```

## 📊 Data Structure

### CoinDesk API Response Format
```json
{
    "data": [
        {
            "ID": "2025-01-15T10:30:00.000Z",
            "MAPPING": {
                "instrument": "BTC-USDT-VANILLA-PERPETUAL",
                "market": "binance"
            },
            "OHLC": {
                "open": "42150.5",
                "high": "42200.0",
                "low": "42100.0",
                "close": "42175.0"
            },
            "VOLUME": {
                "volume": "1250.5",
                "quote_volume": "52750000.0"
            },
            "TRADE": {
                "count": 1250
            }
        }
    ]
}
```

### TradingView Format Conversion
```javascript
const bars = data.data.map(item => ({
    time: Math.floor(new Date(item.ID).getTime() / 1000),
    open: parseFloat(item.OHLC.open),
    high: parseFloat(item.OHLC.high),
    low: parseFloat(item.OHLC.low),
    close: parseFloat(item.OHLC.close),
    volume: parseFloat(item.VOLUME.volume) || 0
}));
```

## 🎯 API Endpoints

### 1. Historical Minutes Data
```javascript
// Endpoint: /futures/v1/historical/minutes
const params = {
    instrument: "BTC-USDT-VANILLA-PERPETUAL",
    groups: "ID,MAPPING,OHLC,TRADE,VOLUME",
    limit: 1000,
    aggregate: 15, // 15 minutes
    fill: "true",
    apply_mapping: "true"
};
```

### 2. Real-time Quotes
```javascript
// Uses same endpoint with different parameters
const params = {
    instrument: "BTC-USDT-VANILLA-PERPETUAL",
    groups: "ID,MAPPING,OHLC,TRADE,VOLUME",
    limit: 1 // Latest data only
};
```

## 🔄 Resolution Mapping

| TradingView Resolution | CoinDesk Aggregate | Description |
|------------------------|-------------------|-------------|
| `1` | 1 | 1 minute |
| `5` | 5 | 5 minutes |
| `15` | 15 | 15 minutes |
| `60` | 60 | 1 hour |
| `240` | 240 | 4 hours |
| `1D` | 1440 | 1 day (1440 minutes) |
| `1W` | 10080 | 1 week |
| `1M` | 43200 | 1 month |

## 🚀 Usage Examples

### Basic Implementation
```javascript
import DatafeedImplementation from './src/coindesk-datafeed.js';

const tvWidget = new TradingView.widget({
    symbol: 'binance:BTC-USDT',
    interval: '15',
    datafeed: DatafeedImplementation,
    container: 'chart-container',
    // ... other options
});
```

### Symbol Selection
```javascript
// Available symbols format: exchange:symbol
const symbols = [
    'binance:BTC-USDT',
    'binance:ETH-USDT',
    'okx:BTC-USDT',
    'bybit:ETH-USDT'
];
```

### Real-time Updates
```javascript
// The datafeed automatically handles real-time updates
// Updates occur every 5 seconds with latest price data
// Last bar is updated with new high/low/close values
```

## 🎨 Test Page Features

### Layout Options
1. **Side-by-Side Layout** (`coindesk-test.html`)
   - Chart on left (66% width)
   - Logs on right (33% width)
   - Responsive design

### Interactive Controls
- **Symbol Selector** - Dropdown with 25+ instruments
- **Timeframe Buttons** - 1m, 5m, 15m, 1h, 4h, 1D
- **Manual Update** - Force data refresh
- **Clear Logs** - Reset log panel

### Log Categories
- 🔵 **Info** - General API operations
- 🟢 **Success** - Successful data retrieval
- 🟡 **Warning** - API calls and data processing
- 🔴 **Error** - Error handling and failures

## 📈 Performance Features

### Caching System
```javascript
// Smart caching with TTL
const cacheKey = `${symbol}_${resolution}_${from}_${to}`;
if (historicalDataCache.has(cacheKey) && !firstDataRequest) {
    // Return cached data
}
```

### Error Handling
```javascript
// Retry logic with exponential backoff
const retryAttempts = 3;
const retryDelay = 1000;

for (let attempt = 1; attempt <= retryAttempts; attempt++) {
    try {
        return await makeCoinDeskRequest(endpoint, params);
    } catch (error) {
        if (attempt === retryAttempts) throw error;
        await new Promise(resolve => setTimeout(resolve, retryDelay * attempt));
    }
}
```

### Rate Limiting
```javascript
// Built-in rate limiting protection
const requestQueue = [];
const maxConcurrentRequests = 5;
```

## 🔧 Configuration Options

### API Settings
```javascript
export const coindeskConfig = {
    api: {
        baseUrl: 'https://data-api.coindesk.com',
        apiKey: 'your-api-key',
        timeout: 30000,
        retryAttempts: 3
    },
    
    cache: {
        enabled: true,
        maxSize: 100,
        ttl: 300000 // 5 minutes
    },
    
    realtime: {
        enabled: true,
        updateInterval: 5000 // 5 seconds
    }
};
```

### Data Groups
```javascript
// Available data groups
const dataGroups = {
    basic: 'ID,MAPPING,OHLC',
    withVolume: 'ID,MAPPING,OHLC,TRADE,VOLUME',
    full: 'ID,MAPPING,OHLC,TRADE,VOLUME,STATS'
};
```

## 🐛 Troubleshooting

### Common Issues

#### 1. API Key Issues
```javascript
// Error: Invalid API key
// Solution: Verify API key in coindesk-config.js
```

#### 2. Instrument Mapping
```javascript
// Error: Instrument not found
// Solution: Check COINDESK_INSTRUMENTS mapping
```

#### 3. Rate Limiting
```javascript
// Error: Too many requests
// Solution: Implement request queuing or reduce frequency
```

#### 4. Data Format Issues
```javascript
// Error: Invalid data structure
// Solution: Verify API response format and parsing logic
```

### Debug Mode
```javascript
// Enable debug logging
const tvWidget = new TradingView.widget({
    debug: true,
    // ... other options
});
```

## 📊 Monitoring and Analytics

### Log Categories
- **API Requests** - All outgoing requests
- **Data Processing** - Data transformation
- **Cache Operations** - Cache hits/misses
- **Error Handling** - Failed requests and retries
- **Real-time Updates** - Live data updates

### Performance Metrics
- **Response Times** - API request duration
- **Cache Hit Rate** - Percentage of cached responses
- **Error Rate** - Failed requests percentage
- **Data Volume** - Amount of data processed

## 🚀 Advanced Features

### Multi-Exchange Support
```javascript
// Switch between exchanges
tvWidget.setSymbol('okx:BTC-USDT', '15');
tvWidget.setSymbol('bybit:ETH-USDT', '15');
```

### Custom Timeframes
```javascript
// Add custom timeframes
const customTimeframes = [
    { text: "3m", resolution: "3", description: "3 Minutes" },
    { text: "45m", resolution: "45", description: "45 Minutes" },
    { text: "12h", resolution: "720", description: "12 Hours" }
];
```

### Data Validation
```javascript
// Validate incoming data
function validateBarData(bar) {
    return bar.open && bar.high && bar.low && bar.close && 
           bar.high >= bar.low && 
           bar.high >= bar.open && bar.high >= bar.close &&
           bar.low <= bar.open && bar.low <= bar.close;
}
```

## 📝 Best Practices

1. **API Key Security** - Store API keys securely
2. **Rate Limiting** - Implement proper request throttling
3. **Error Handling** - Graceful degradation on failures
4. **Caching** - Use intelligent caching strategies
5. **Monitoring** - Track API usage and performance
6. **Testing** - Comprehensive test coverage

## 🔗 Related Resources

- [CoinDesk API Documentation](https://developers.coindesk.com/documentation)
- [TradingView Charting Library](https://www.tradingview.com/charting-library/)
- [Futures Data API](https://developers.coindesk.com/documentation/data-api/futures_v1_historical_minutes)
- [CoinDesk Data Platform](https://www.coindesk.com/data/)

---

**Last Updated**: January 2025  
**Version**: 1.0.0  
**API Version**: v1
