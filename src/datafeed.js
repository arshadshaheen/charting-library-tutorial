import {
	makeApiRequest,
	generateSymbol,
	parseFullSymbol,
} from './helpers.js';
import {
	subscribeOnStream,
	unsubscribeFromStream,
} from './streaming.js';

const lastBarsCache = new Map();

// DatafeedConfiguration implementation
const configurationData = {
	// Represents the resolutions for bars supported by your datafeed
	supported_resolutions: ["1", "15", "240",'1D', '1W', '1M'],

	// The `exchanges` arguments are used for the `searchSymbols` method if a user selects the exchange
	exchanges: [{
		value: 'Bitfinex',
		name: 'Bitfinex',
		desc: 'Bitfinex',
	},
	{
		value: 'Kraken',
		// Filter name
		name: 'Kraken',
		// Full exchange name displayed in the filter popup
		desc: 'Kraken bitcoin exchange',
	},
	],
	// The `symbols_types` arguments are used for the `searchSymbols` method if a user selects this symbol type
	symbols_types: [{
		name: 'crypto',
		value: 'crypto',
	},
	],
};

// Obtains all symbols for all exchanges supported by CryptoCompare API
async function getAllSymbols() {
	const data = await makeApiRequest('data/v3/all/exchanges');
	let allSymbols = [];

	for (const exchange of configurationData.exchanges) {
		const pairs = data.Data[exchange.value].pairs;

		for (const leftPairPart of Object.keys(pairs)) {
			const symbols = pairs[leftPairPart].map(rightPairPart => {
				const symbol = generateSymbol(exchange.value, leftPairPart, rightPairPart);
				return {
					symbol: symbol.short,
					full_name: symbol.full,
					description: symbol.short,
					exchange: exchange.value,
					type: 'crypto',
				};
			});
			allSymbols = [...allSymbols, ...symbols];
		}
	}
	return allSymbols;
}

export default {
	onReady: (callback) => {
		console.log('[onReady]: Method call');
		setTimeout(() => callback(configurationData));
	},

	searchSymbols: async (
		userInput,
		exchange,
		symbolType,
		onResultReadyCallback,
	) => {
		console.log('[searchSymbols]: Method call');
		const symbols = await getAllSymbols();
		const newSymbols = symbols.filter(symbol => {
			const isExchangeValid = exchange === '' || symbol.exchange === exchange;
			const isFullSymbolContainsInput = symbol.full_name
				.toLowerCase()
				.indexOf(userInput.toLowerCase()) !== -1;
			return isExchangeValid && isFullSymbolContainsInput;
		});
		onResultReadyCallback(newSymbols);
	},

	resolveSymbol: async (
		symbolName,
		onSymbolResolvedCallback,
		onResolveErrorCallback,
		extension
	) => {
		console.log('[resolveSymbol]: Method call', symbolName);
		const symbols = await getAllSymbols();
		const symbolItem = symbols.find(({
			full_name,
		}) => full_name === symbolName);
		if (!symbolItem) {
			console.log('[resolveSymbol]: Cannot resolve symbol', symbolName);
			onResolveErrorCallback('cannot resolve symbol');
			return;
		}
		// Symbol information object
		const symbolInfo = {
			ticker: symbolItem.full_name,
			name: symbolItem.symbol,
			description: symbolItem.description,
			type: symbolItem.type,
					session: '24x7',
		timezone: 'Etc/UTC',
		exchange: symbolItem.exchange,
		minmov: 1,
		pricescale: 100,
		has_intraday: true,                 // Enable intraday data
		has_no_volume: true,
		has_weekly_and_monthly: false,
		supported_resolutions: configurationData.supported_resolutions,
		volume_precision: 2,
		data_status: 'streaming',
		force_session_rebuild: false,       // Don't force session rebuild
		has_empty_bars: false,              // Don't show empty bars
		};

		console.log('[resolveSymbol]: Symbol resolved', symbolName);
		onSymbolResolvedCallback(symbolInfo);
	},

	getBars: async (symbolInfo, resolution, periodParams, onHistoryCallback, onErrorCallback) => {
		const { from, to, firstDataRequest } = periodParams;
		console.log('[getBars]: Method call', symbolInfo, resolution, from, to);
		
		// ✅ SOLUTION 3: Time-based logic to reduce API calls
		const now = Date.now() / 1000;
		const isRecentData = (now - to) < 3600; // Less than 1 hour old
		const isVeryRecentData = (now - to) < 300; // Less than 5 minutes old
		
		// Skip API calls for recent data if not first request
		if (isRecentData && !firstDataRequest) {
			console.log('[getBars]: Skipping API call for recent data, WebSocket will handle it');
			onHistoryCallback([], { noData: false });
			return;
		}
		
		// For very recent data, always skip API (WebSocket handles it)
		if (isVeryRecentData) {
			console.log('[getBars]: Skipping API call for very recent data, WebSocket will handle it');
			onHistoryCallback([], { noData: false });
			return;
		}
		
		// Only call API for:
		// 1. Initial load (firstDataRequest)
		// 2. Historical data requests (not recent data)
		// 3. Different timeframes that need historical data
		
		console.log('[getBars]: Making API call for historical data');
		const parsedSymbol = parseFullSymbol(symbolInfo.full_name);
		
		// Use different API endpoints based on resolution
		let apiEndpoint = 'data/histoday'; // Default for daily
		if (resolution === '1' || resolution === '15' || resolution === '240') {
			apiEndpoint = 'data/histominute'; // For intraday timeframes
		}
		
		const urlParameters = {
			e: parsedSymbol.exchange,
			fsym: parsedSymbol.fromSymbol,
			tsym: parsedSymbol.toSymbol,
			toTs: to,
			limit: 2000,
		};
		
		// Add timeframe parameter for intraday data
		if (apiEndpoint === 'data/histominute') {
			urlParameters.aggregate = resolution;
		}
		
		const query = Object.keys(urlParameters)
			.map(name => `${name}=${encodeURIComponent(urlParameters[name])}`)
			.join('&');
		try {
			const data = await makeApiRequest(`${apiEndpoint}?${query}`);
			if (data.Response && data.Response === 'Error' || data.Data.length === 0) {
				// "noData" should be set if there is no data in the requested period
				onHistoryCallback([], {
					noData: true,
				});
				return;
			}
			let bars = [];
			data.Data.forEach(bar => {
				if (bar.time >= from && bar.time < to) {
					bars = [...bars, {
						time: bar.time * 1000, // Convert to milliseconds
						low: bar.low,
						high: bar.high,
						open: bar.open,
						close: bar.close,
					}];
				}
			});
			if (firstDataRequest && bars.length > 0) {
				// Cache with resolution-specific key to prevent conflicts
				const cacheKey = `${symbolInfo.full_name}_${resolution}`;
				lastBarsCache.set(cacheKey, {
					...bars[bars.length - 1],
				});
				console.log('[getBars]: Cached last bar for resolution', resolution, ':', bars[bars.length - 1]);
			}
			console.log(`[getBars]: returned ${bars.length} bar(s) from API`);
			onHistoryCallback(bars, {
				noData: false,
			});
		} catch (error) {
			console.log('[getBars]: Get error', error);
			onErrorCallback(error);
		}
	},

	subscribeBars: (
		symbolInfo,
		resolution,
		onRealtimeCallback,
		subscriberUID,
		onResetCacheNeededCallback,
	) => {
		console.log('[subscribeBars]: Method call with subscriberUID:', subscriberUID, 'symbolInfo:', symbolInfo, 'resolution:', resolution);
		
		// Clear the cache when switching timeframes to prevent time violations
		const cacheKey = `${symbolInfo.full_name}_${resolution}`;
		const lastBar = lastBarsCache.get(cacheKey);
		console.log('[subscribeBars]: Last bar from cache for resolution', resolution, ':', lastBar);
		
		subscribeOnStream(
			symbolInfo,
			resolution,
			onRealtimeCallback,
			subscriberUID,
			onResetCacheNeededCallback,
			lastBar,
		);
	},

	unsubscribeBars: (subscriberUID) => {
		console.log('[unsubscribeBars]: Method call with subscriberUID:', subscriberUID);
		unsubscribeFromStream(subscriberUID);
	},
	
	// Clear cache when switching timeframes to prevent time violations
	clearCache: () => {
		console.log('[clearCache]: Clearing all cached bars');
		lastBarsCache.clear();
	},
};
