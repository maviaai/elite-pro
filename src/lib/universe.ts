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
  { symbol: "XAUUSD", name: "Gold", group: "Metals", yahoo: "GC=F", badge: "Au", tone: "gold", title: "Gold Spot / U.S. Dollar" },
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

export const FRAMES = [
  { id: "1m", label: "1m", interval: "1m", range: "1d" },
  { id: "5m", label: "5m", interval: "5m", range: "5d" },
  { id: "15m", label: "15m", interval: "15m", range: "5d" },
  { id: "1h", label: "1h", interval: "60m", range: "1mo" },
  { id: "1D", label: "1D", interval: "1d", range: "6mo" },
] as const;

export function findFrame(id: string) {
  return FRAMES.find((frame) => frame.id === id) ?? FRAMES[1];
}
