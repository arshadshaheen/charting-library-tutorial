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
const historicalDataCache = new Map(); // Add caching

// DatafeedConfiguration implementation
const configurationData = {
	supported_resolutions: ["1", "15", "240",'1D', '1W', '1M'],
	exchanges: [{
		value: 'Bitfinex',
		name: 'Bitfinex',
		desc: 'Bitfinex',
	}, {
		value: 'Kraken',
		name: 'Kraken',
		desc: 'Kraken bitcoin exchange',
	}],
	symbols_types: [{
		name: 'crypto',
		value: 'crypto',
	}],
};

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
			has_intraday: true,
			has_no_volume: true,
			has_weekly_and_monthly: false,
			supported_resolutions: configurationData.supported_resolutions,
			volume_precision: 2,
			data_status: 'streaming',
			force_session_rebuild: false,
			has_empty_bars: false,
		};

		console.log('[resolveSymbol]: Symbol resolved', symbolName);
		onSymbolResolvedCallback(symbolInfo);
	},

	getBars: async (symbolInfo, resolution, periodParams, onHistoryCallback, onErrorCallback) => {
		const { from, to, firstDataRequest } = periodParams;
		console.log('[getBars]: Method call', symbolInfo, resolution, from, to);
		
		// ✅ OPTIMIZATION: Check cache first
		const cacheKey = `${symbolInfo.full_name}_${resolution}_${from}_${to}`;
		if (historicalDataCache.has(cacheKey)) {
			console.log('[getBars]: Using cached data, skipping API call');
			onHistoryCallback(historicalDataCache.get(cacheKey), { noData: false });
			return;
		}
		
		// ✅ OPTIMIZATION: Skip API calls for recent data if not first request
		const now = Date.now() / 1000;
		const isRecentData = (now - to) < 3600; // Less than 1 hour old
		
		if (isRecentData && !firstDataRequest) {
			console.log('[getBars]: Skipping API call for recent data, WebSocket will handle it');
			onHistoryCallback([], { noData: false });
			return;
		}
		
		const parsedSymbol = parseFullSymbol(symbolInfo.full_name);
		
		let apiEndpoint = 'data/histoday';
		if (resolution === '1' || resolution === '15' || resolution === '240') {
			apiEndpoint = 'data/histominute';
		}
		
		const urlParameters = {
			e: parsedSymbol.exchange,
			fsym: parsedSymbol.fromSymbol,
			tsym: parsedSymbol.toSymbol,
			toTs: to,
			limit: 2000,
		};
		
		if (apiEndpoint === 'data/histominute') {
			urlParameters.aggregate = resolution;
		}
		
		const query = Object.keys(urlParameters)
			.map(name => `${name}=${encodeURIComponent(urlParameters[name])}`)
			.join('&');
		try {
			console.log('[getBars]: Making API call to', apiEndpoint);
			const data = await makeApiRequest(`${apiEndpoint}?${query}`);
			if (data.Response && data.Response === 'Error' || data.Data.length === 0) {
				onHistoryCallback([], {
					noData: true,
				});
				return;
			}
			let bars = [];
			data.Data.forEach(bar => {
				if (bar.time >= from && bar.time < to) {
					bars = [...bars, {
						time: bar.time * 1000,
						low: bar.low,
						high: bar.high,
						open: bar.open,
						close: bar.close,
					}];
				}
			});
			
			// ✅ OPTIMIZATION: Cache the result
			historicalDataCache.set(cacheKey, bars);
			
			if (firstDataRequest && bars.length > 0) {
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
	
	clearCache: () => {
		console.log('[clearCache]: Clearing all cached bars');
		lastBarsCache.clear();
		historicalDataCache.clear(); // Clear historical cache too
	},
};
