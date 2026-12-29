export type Tone = "gold" | "red" | "teal" | "green" | "blue" | "ink";

export type Inst = {
  symbol: string;
  name: string;
  group: "Metals" | "Indices" | "Stocks and Forex" | "Crypto";
  yahoo: string;
  badge: string;
  tone: Tone;
  title: string;
};

export const UNIVERSE: Inst[] = [
  { symbol: "XAUUSD", name: "Gold futures (GC=F)", group: "Metals", yahoo: "GC=F", badge: "Au", tone: "gold", title: "Gold futures · GC=F" },
  { symbol: "SPX", name: "S&P 500", group: "Indices", yahoo: "^GSPC", badge: "500", tone: "red", title: "S&P 500" },
  { symbol: "NDQ", name: "US 100", group: "Indices", yahoo: "^NDX", badge: "100", tone: "teal", title: "Nasdaq 100" },
  { symbol: "DXY", name: "Dollar Index", group: "Indices", yahoo: "DX-Y.NYB", badge: "S", tone: "green", title: "US Dollar Index" },
  { symbol: "DJI", name: "Dow 30", group: "Indices", yahoo: "^DJI", badge: "30", tone: "ink", title: "Dow Jones" },
  { symbol: "RUT", name: "US 2000", group: "Indices", yahoo: "^RUT", badge: "2k", tone: "red", title: "Russell 2000" },
  { symbol: "TSLA", name: "Tesla", group: "Stocks and Forex", yahoo: "TSLA", badge: "T", tone: "red", title: "Tesla" },
  { symbol: "EURUSD", name: "Euro / Dollar", group: "Stocks and Forex", yahoo: "EURUSD=X", badge: "€", tone: "blue", title: "Euro / U.S. Dollar" },
  { symbol: "USDJPY", name: "Dollar / Yen", group: "Stocks and Forex", yahoo: "JPY=X", badge: "¥", tone: "red", title: "U.S. Dollar / Yen" },
  { symbol: "BTCUSD", name: "Bitcoin", group: "Crypto", yahoo: "BTC-USD", badge: "B", tone: "gold", title: "Bitcoin" },
  { symbol: "ETHUSD", name: "Ether", group: "Crypto", yahoo: "ETH-USD", badge: "E", tone: "teal", title: "Ether" },
];

export const DEFAULT_WATCH = ["XAUUSD", "SPX", "NDQ", "DXY", "TSLA", "EURUSD"];

export const EXPLORE_CARDS = ["SPX", "DJI", "NDQ", "RUT"];

export function findInst(symbol: string) {
  return UNIVERSE.find((item) => item.symbol === symbol.toUpperCase());
}

export type Frame = {
  id: string;
  label: string;
  seconds: number;
  interval: string;
  range: string;
  binance: string;
  cryptoOnly?: boolean;
};

export const FRAMES: Frame[] = [
  { id: "1s", label: "1s", seconds: 1, interval: "1m", range: "1d", binance: "1s", cryptoOnly: true },
  { id: "1m", label: "1m", seconds: 60, interval: "1m", range: "1d", binance: "1m" },
  { id: "3m", label: "3m", seconds: 180, interval: "1m", range: "5d", binance: "3m" },
  { id: "5m", label: "5m", seconds: 300, interval: "5m", range: "5d", binance: "5m" },
  { id: "15m", label: "15m", seconds: 900, interval: "15m", range: "5d", binance: "15m" },
  { id: "30m", label: "30m", seconds: 1800, interval: "30m", range: "1mo", binance: "30m" },
  { id: "1h", label: "1h", seconds: 3600, interval: "60m", range: "1mo", binance: "1h" },
  { id: "2h", label: "2h", seconds: 7200, interval: "60m", range: "3mo", binance: "2h" },
  { id: "4h", label: "4h", seconds: 14400, interval: "60m", range: "6mo", binance: "4h" },
  { id: "1D", label: "1D", seconds: 86400, interval: "1d", range: "2y", binance: "1d" },
  { id: "1W", label: "1W", seconds: 604800, interval: "1wk", range: "5y", binance: "1w" },
  { id: "1M", label: "1M", seconds: 2_592_000, interval: "1mo", range: "10y", binance: "1M" },
];

export function findFrame(id: string) {
  return FRAMES.find((frame) => frame.id === id) ?? FRAMES[3];
}

export function framesFor(group: Inst["group"]) {
  return FRAMES.filter((frame) => !frame.cryptoOnly || group === "Crypto");
}

export const BINANCE_SYMBOL: Record<string, string> = {
  BTCUSD: "BTCUSDT",
  ETHUSD: "ETHUSDT",
};
