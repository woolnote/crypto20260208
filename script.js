const POLYGON_KEY = "B9AkTBamJxCELYfHgaK6qh8Ikl5psp6b";
/* =========================================================
   Trading Dashboard (B Mode)
   - NORMAL: high win-rate / frequent small wins
   - EVENT: auto-switch on big volatility (WebSocket)
   - Decision is triggered on event arrival (seconds), not candle close.
   ========================================================= */

const BINANCE_URL = "https://api.binance.com/api/v3/klines";
const BINANCE_WS_BASE = "wss://stream.binance.com:9443/ws";

const YAHOO_URL_BASE = "https://query1.finance.yahoo.com/v8/finance/chart/";
const FINNHUB_WS_BASE = "wss://ws.finnhub.io?token=d648r4hr01qkcggqm5cgd648r4hr01qkcggqm5d0"; // 替換為您的 Finnhub API key (免費註冊: https://finnhub.io/register)

/* =========================
   Assets
   ========================= */
const CRYPTO_ASSETS = [
  { id:"BTCUSDT", name:"BTC / USDT" },
  { id:"ETHUSDT", name:"ETH / USDT" },
  { id:"XRPUSDT", name:"XRP / USDT" },
  { id:"BCHUSDT", name:"BCH / USDT" },
  { id:"BNBUSDT", name:"BNB / USDT" },
  { id:"SOLUSDT", name:"SOL / USDT" },
  { id:"ADAUSDT", name:"ADA / USDT" },
  { id:"AVAXUSDT", name:"AVAX / USDT" },
  { id:"DOTUSDT", name:"DOT / USDT" },
  { id:"LINKUSDT", name:"LINK / USDT" },
  { id:"DOGEUSDT", name:"DOGE / USDT" },
  { id:"MATICUSDT", name:"MATIC / USDT" },
  { id:"LTCUSDT", name:"LTC / USDT" },
  { id:"TRXUSDT", name:"TRX / USDT" },
  { id:"ATOMUSDT", name:"ATOM / USDT" },
  { id:"NEARUSDT", name:"NEAR / USDT" },
  { id:"OPUSDT", name:"OP / USDT" },
  { id:"ARBUSDT", name:"ARB / USDT" },
  { id:"APTUSDT", name:"APT / USDT" },
  { id:"SUIUSDT", name:"SUI / USDT" },
  { id:"INJUSDT", name:"INJ / USDT" },
  { id:"FILUSDT", name:"FIL / USDT" },
  { id:"ETCUSDT", name:"ETC / USDT" },
];

const STOCK_ASSETS = [
  { id:"AAPL", name:"Apple Inc." },
  { id:"GOOGL", name:"Alphabet Inc." },
  { id:"MSFT", name:"Microsoft Corp." },
  { id:"AMZN", name:"Amazon.com Inc." },
  { id:"NVDA", name:"NVIDIA Corp." },
  { id:"TSLA", name:"Tesla Inc." },
  { id:"META", name:"Meta Platforms Inc." },
  { id:"V", name:"Visa Inc." },
  { id:"JPM", name:"JPMorgan Chase & Co." },
  { id:"WMT", name:"Walmart Inc." },
  { id:"UNH", name:"UnitedHealth Group Inc." },
  { id:"MA", name:"Mastercard Inc." },
  { id:"PG", name:"Procter & Gamble Co." },
  { id:"HD", name:"Home Depot Inc." },
  { id:"DIS", name:"Walt Disney Co." },
  { id:"KO", name:"Coca-Cola Co." },
  { id:"PEP", name:"PepsiCo Inc." },
  { id:"CSCO", name:"Cisco Systems Inc." },
  { id:"INTC", name:"Intel Corp." },
  { id:"AMD", name:"Advanced Micro Devices Inc." },
  { id:"QCOM", name:"Qualcomm Inc." },
  { id:"ORCL", name:"Oracle Corp." },
  { id:"IBM", name:"IBM Corp." },
];

/* =========================
   Favorites storage
   ========================= */
const LS_KEYS = {
  cryptoFav: "dash_fav_crypto_bmode_v1",
  lastCrypto: "dash_last_crypto_bmode_v1",
  stocksFav: "dash_fav_stocks_bmode_v1",
  lastStocks: "dash_last_stocks_bmode_v1",
  activeTab: "dash_active_tab_v1",
};

function loadSet(key) {
  try {
    const raw = localStorage.getItem(key);
    const arr = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(arr) ? arr : []);
  } catch { return new Set(); }
}
function saveSet(key, set) {
  localStorage.setItem(key, JSON.stringify(Array.from(set)));
}
function setLast(key, value) { localStorage.setItem(key, value); }
function getLast(key, fallback) { return localStorage.getItem(key) || fallback; }

/* =========================
   Event DB placeholder
   ========================= */
const EVENT_DB = {
  global: { crypto: [], stocks: [] },
  crypto: {},
  stocks: {}
};

/* =========================
   Helpers
   ========================= */
function esc(s){
  return String(s||"")
    .replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;")
    .replaceAll('"',"&quot;").replaceAll("'","&#039;");
}
function clampNumber(v, min, max, fallback) {
  const n = Number(v);
  if (!isFinite(n)) return fallback;
  if (n < min) return min;
  if (n > max) return max;
  return n;
}
function formatPrice(v) {
  if (!isFinite(v)) return "—";
  if (v >= 1000) return v.toFixed(2);
  if (v >= 1) return v.toFixed(4);
  return v.toFixed(6);
}
function pad2(n){ return String(n).padStart(2,"0"); }
function fmtDateTime(tsSec){
  const d = new Date(tsSec * 1000);
  const M = pad2(d.getMonth()+1);
  const D = pad2(d.getDate());
  const h = pad2(d.getHours());
  const m = pad2(d.getMinutes());
  return `${M}/${D} ${h}:${m}`;
}
function fmtDate(tsSec){
  const d = new Date(tsSec * 1000);
  const Y = d.getFullYear();
  const M = pad2(d.getMonth()+1);
  const D = pad2(d.getDate());
  return `${Y}/${M}/${D}`;
}
function nowMs(){ return Date.now(); }

/* =========================
   MODE (B mode)
   ========================= */
const MODE = {
  crypto: { current: "NORMAL", eventUntilMs: 0, lastEventReason: "—", lastDecision: "—" },
  stocks: { current: "NORMAL", eventUntilMs: 0, lastEventReason: "—", lastDecision: "—" },
};

function setMode(type, next, reason = "—", holdMin = 10) {
  const modeObj = MODE[type];
  const banner = document.getElementById(`mode-banner-${type}`);
  const title = document.getElementById(`mode-banner-title-${type}`);
  const meta = document.getElementById(`mode-banner-meta-${type}`);
  const pill = document.getElementById(`mode-pill-${type}`);

  modeObj.current = next;
  modeObj.lastEventReason = reason;

  if (next === "EVENT") {
    modeObj.eventUntilMs = nowMs() + holdMin * 60 * 1000;
    banner?.classList.remove("normal");
    banner?.classList.add("event");
    pill?.classList.remove("normal");
    pill?.classList.add("event");
    pill.textContent = "EVENT";
    title.textContent = "EVENT 模式啟動（吃大波動）";
    meta.textContent = `原因：${reason}｜自動維持 ${holdMin} 分鐘，之後回到 NORMAL。`;
  } else {
    modeObj.eventUntilMs = 0;
    banner?.classList.remove("event");
    banner?.classList.add("normal");
    pill?.classList.remove("event");
    pill?.classList.add("normal");
    pill.textContent = "NORMAL";
    title.textContent = "NORMAL 模式運行中（紅單節奏）";
    meta.textContent = `等待事件觸發…（WebSocket 即時）｜上次事件：${reason}`;
  }

  document.getElementById(`kpi-mode-${type}`).textContent = next;
}

function tickModeAutoRevert(type) {
  const modeObj = MODE[type];
  if (modeObj.current === "EVENT" && modeObj.eventUntilMs > 0 && nowMs() >= modeObj.eventUntilMs) {
    setMode(type, "NORMAL", modeObj.lastEventReason);
    loadAndRender(type);
  }
}

/* =========================
   Strategy profiles
   ========================= */
function readProfileFromUI(type) {
  const slN = clampNumber(document.getElementById(`sl-normal-${type}`)?.value, 0.1, 30, 0.9) / 100;
  const tpN = clampNumber(document.getElementById(`tp-normal-${type}`)?.value, 0.1, 50, 1.6) / 100;

  const slE = clampNumber(document.getElementById(`sl-event-${type}`)?.value, 0.2, 50, 2.8) / 100;
  const tpE = clampNumber(document.getElementById(`tp-event-${type}`)?.value, 0.2, 80, 6.5) / 100;

  return {
    NORMAL: {
      name: "NORMAL",
      stopLossPct: slN,
      trailDrawdownPct: tpN,
      enableMTF: true,
      enableVOL: true,
      breakoutEntry: false,
      maShort: 5,
      maLong: 20,
      emaTrendPeriod: 150,
      volPeriod: 20,
    },
    EVENT: {
      name: "EVENT",
      stopLossPct: slE,
      trailDrawdownPct: tpE,
      enableMTF: false,
      enableVOL: false,
      breakoutEntry: true,
      maShort: 5,
      maLong: 20,
      emaTrendPeriod: 150,
      volPeriod: 20,
      breakoutLookback: 30,
    }
  };
}

/* =========================
   Indicators
   ========================= */
function calcMA(data, period) {
  const out = new Array(data.length).fill(null);
  let sum = 0;
  for (let i=0;i<data.length;i++){
    sum += data[i].close;
    if (i >= period) sum -= data[i-period].close;
    if (i >= period-1) out[i] = sum/period;
  }
  return out;
}
function calcEMA(data, period) {
  const out = new Array(data.length).fill(null);
  const k = 2/(period+1);
  let ema = null;
  for (let i=0;i<data.length;i++){
    const p = data[i].close;
    if (ema === null) ema = p;
    else ema = p*k + ema*(1-k);
    if (i >= period-1) out[i] = ema;
  }
  return out;
}
function calcVolMA(data, period){
  const out = new Array(data.length).fill(null);
  let sum = 0;
  for (let i=0;i<data.length;i++){
    const v = Number(data[i].volume) || 0;
    sum += v;
    if (i >= period) sum -= (Number(data[i-period].volume) || 0);
    if (i >= period-1) out[i] = sum/period;
  }
  return out;
}

/* =========================
   Signals engine
   ========================= */
function highestHigh(data, endIdx, lookback) {
  const start = Math.max(0, endIdx - lookback);
  let hh = -Infinity;
  for (let i=start;i<=endIdx;i++){
    hh = Math.max(hh, data[i].high);
  }
  return hh;
}
function lowestLow(data, endIdx, lookback) {
  const start = Math.max(0, endIdx - lookback);
  let ll = Infinity;
  for (let i=start;i<=endIdx;i++){
    ll = Math.min(ll, data[i].low);
  }
  return ll;
}

function generateSignals(data, profile, opts = {}) {
  const maS = calcMA(data, profile.maShort);
  const maL = calcMA(data, profile.maLong);
  const emaT = calcEMA(data, profile.emaTrendPeriod);
  const volMA = calcVolMA(data, profile.volPeriod);

  const higherTrendOk = opts.higherTrendOk ?? null;

  const events = [];
  let inPosition = false;
  let entryPrice = 0;
  let peakPrice = 0;

  for (let i=1;i<data.length;i++){
    const prevS = maS[i-1], prevL = maL[i-1];
    const currS = maS[i],   currL = maL[i];
    const ema = emaT[i];
    if (prevS==null || prevL==null || currS==null || currL==null || ema==null) continue;

    const bar = data[i];
    const price = bar.close;
    const trendOk = price > ema;

    const mtfOk = (profile.enableMTF)
      ? ((higherTrendOk === null) ? true : !!higherTrendOk)
      : true;

    const v = Number(bar.volume) || 0;
    const vma = volMA[i];
    const volOk = (profile.enableVOL)
      ? ((vma == null) ? true : (v >= vma))
      : true;

    const bullCross = (prevS <= prevL && currS > currL);
    const bearCross = (prevS >= prevL && currS < currL);
    const green = bar.close > bar.open;
    const red = bar.close < bar.open;

    let breakoutUp = false;
    let breakoutDn = false;
    if (profile.breakoutEntry) {
      const N = profile.breakoutLookback || 30;
      const hh = highestHigh(data, i-1, N);
      const ll = lowestLow(data, i-1, N);
      breakoutUp = (bar.high > hh) && green;
      breakoutDn = (bar.low < ll) && red;
    }

    if (!inPosition) {
      const entry =
        (trendOk && bullCross && green && mtfOk && volOk) ||
        (profile.breakoutEntry && trendOk && breakoutUp);

      if (entry) {
        inPosition = true;
        entryPrice = price;
        peakPrice = price;

        const reason = profile.breakoutEntry && breakoutUp ? "BREAKOUT-UP" : "MA-CROSS";
        events.push({ type:"BUY", time: bar.time, price, meta:{ profile: profile.name, reason } });
      }
      continue;
    }

    if (price > peakPrice) peakPrice = price;

    const stopLossPrice = entryPrice * (1 - profile.stopLossPct);
    const trailStopPrice = peakPrice * (1 - profile.trailDrawdownPct);

    if (price <= stopLossPrice) {
      events.push({ type:"STOP LOSS", time: bar.time, price, meta:{ profile: profile.name } });
      inPosition = false; entryPrice=0; peakPrice=0;
      continue;
    }
    if (peakPrice > entryPrice && price <= trailStopPrice) {
      events.push({ type:"TAKE PROFIT", time: bar.time, price, meta:{ profile: profile.name } });
      inPosition = false; entryPrice=0; peakPrice=0;
      continue;
    }

    if (price < currL || (profile.name === "NORMAL" && bearCross)) {
      events.push({ type:"TREND FAIL", time: bar.time, price, meta:{ profile: profile.name } });
      inPosition = false; entryPrice=0; peakPrice=0;
      continue;
    }

    if (profile.name === "EVENT" && profile.breakoutEntry) {
      if (breakoutDn) {
        events.push({ type:"REVERSAL EXIT", time: bar.time, price, meta:{ profile: profile.name } });
        inPosition = false; entryPrice=0; peakPrice=0;
        continue;
      }
    }
  }

  return { events, maS, maL, emaT, volMA };
}

function buildMarkers(events) {
  return events.map(e => {
    const isBuy = e.type === "BUY";
    return {
      time: e.time,
      position: isBuy ? "belowBar" : "aboveBar",
      color: isBuy ? "#22c55e" : "#ef4444",
      shape: isBuy ? "arrowUp" : "arrowDown",
      text: isBuy ? `BUY(${e.meta?.profile||""})` : "SELL",
    };
  });
}

/* =========================
   Time Axis Formatter (robust)
   ========================= */
function timeToTsSec(time){
  if (typeof time === "number") return time;
  if (time && typeof time === "object" && typeof time.year === "number") {
    const d = new Date(time.year, (time.month||1)-1, time.day||1, 0, 0, 0);
    return Math.floor(d.getTime()/1000);
  }
  if (time && typeof time === "object" && typeof time.timestamp === "number") return time.timestamp;
  return null;
}

function applyTimeAxisFormatter(chart, interval) {
  if (!chart) return;
  const isIntraday = interval.includes("h") || interval === "1h" || interval === "4h";
  chart.applyOptions({
    timeScale: {
      timeVisible: isIntraday,
      secondsVisible: false,
      tickMarkFormatter: (time) => {
        const ts = timeToTsSec(time);
        if (!ts) return "";
        return isIntraday ? fmtDateTime(ts) : fmtDate(ts);
      }
    }
  });
}

/* =========================
   Data fetch
   ========================= */
async function fetchKlines(type, symbol, interval, limit = 900) {
  if (type === "crypto") {
    // Binance 部分保持原樣
    const url = `${BINANCE_URL}?symbol=${symbol}&interval=${interval}&limit=${limit}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error("Binance API error");
    const raw = await res.json();
    return raw.map(item => ({
      time: item[0] / 1000,
      open: parseFloat(item[1]),
      high: parseFloat(item[2]),
      low: parseFloat(item[3]),
      close: parseFloat(item[4]),
      volume: parseFloat(item[5]),
    }));
  } else if (type === "stocks") {
    // Polygon.io aggregates endpoint
    let multiplier = 1;
    let timespan = "minute";  // 預設分鐘級

    if (interval === "1m") {
      timespan = "minute";
      multiplier = 1;
    } else if (interval === "5m") {
      timespan = "minute";
      multiplier = 5;
    } else if (interval === "15m") {
      timespan = "minute";
      multiplier = 15;
    } else if (interval === "1h") {
      timespan = "hour";
      multiplier = 1;
    } else if (interval === "4h") {
      timespan = "hour";
      multiplier = 4;
    } else if (interval === "1d") {
      timespan = "day";
      multiplier = 1;
    } else {
      throw new Error("Unsupported interval for Polygon");
    }

    // 計算日期範圍（免費 tier 限 2 年內，預設最近 60 天避免超限）
    const today = new Date();
    const fromDate = new Date(today);
    fromDate.setDate(today.getDate() - 60);  // 最近 60 天（可調長，但免費限 2 年）

    const from = fromDate.toISOString().split('T')[0];  // YYYY-MM-DD
    const to = today.toISOString().split('T')[0];

    const url = `https://api.polygon.io/v2/aggs/ticker/${symbol}/range/${multiplier}/${timespan}/${from}/${to}?adjusted=true&sort=asc&limit=${limit}&apiKey=${POLYGON_KEY}`;

    console.log("Polygon URL:", url);  // 方便 debug

    const res = await fetch(url);
    if (!res.ok) {
      console.error(`Polygon fetch failed: ${res.status} ${res.statusText}`);
      throw new Error(`Polygon API error: ${res.status}`);
    }

   const json = await res.json();

if (json.status !== "OK" && json.status !== "DELAYED") {
  console.error("Polygon response error:", json);
  throw new Error("Polygon no data or error: " + (json.error || json.status));
}

if (!json.results || json.results.length === 0) {
  throw new Error("No aggregates data returned");
}

    const data = json.results.map(bar => ({
      time: Math.floor(bar.t / 1000),  // Polygon t 是毫秒，轉秒
      open: bar.o,
      high: bar.h,
      low: bar.l,
      close: bar.c,
      volume: bar.v,
    }));

    // 取最後 limit 筆（Polygon 可能回更多）
    return data.slice(-limit);
  }
}

function higherIntervalOf(interval){
  if (interval === "1h") return "4h";
  if (interval === "4h") return "1d";
  return null;
}
async function computeHigherTrendOk(type, symbol, interval, profile){
  if (!profile.enableMTF) return null;
  const hi = higherIntervalOf(interval);
  if (!hi) return null;
  const data = await fetchKlines(type, symbol, hi, 600);
  const ema = calcEMA(data, profile.emaTrendPeriod);
  const last = data[data.length-1];
  const lastEma = ema[ema.length-1];
  if (!last || lastEma == null) return null;
  return last.close > lastEma;
}

/* =========================
   Chart
   ========================= */
let charts = { crypto: null, stocks: null };
let candleSeries = { crypto: null, stocks: null };
let ma5Series = { crypto: null, stocks: null };
let ma20Series = { crypto: null, stocks: null };
let ema150Series = { crypto: null, stocks: null };
let currentInterval = { crypto: "1h", stocks: "1h" };

function initChart(type) {
  const el = document.getElementById(`chart-${type}`);
  if (!el) return;

  if (typeof LightweightCharts === "undefined") {
    el.innerHTML = '<div style="padding:18px;color:#e5e7eb;font-size:14px;">Chart library failed to load (lightweight-charts). Check network / script tag.</div>';
    return;
  }

  charts[type] = LightweightCharts.createChart(el, {
    layout: { background: { color: "#020617" }, textColor: "#e5e7eb" },
    grid: { vertLines: { color: "#111827" }, horzLines: { color: "#111827" } },
    timeScale: { borderColor: "#1f2937" },
    rightPriceScale: { borderColor: "#1f2937" },
    crosshair: {
      vertLine: { color: "#6b7280", width: 1, style: 0 },
      horzLine: { color: "#6b7280", width: 1, style: 0 },
    },
  });

  candleSeries[type] = charts[type].addCandlestickSeries({
    upColor: "#22c55e",
    downColor: "#ef4444",
    borderVisible: false,
    wickUpColor: "#22c55e",
    wickDownColor: "#ef4444",
  });

  ma5Series[type] = charts[type].addLineSeries({ color: "#38bdf8", lineWidth: 1.6 });
  ma20Series[type] = charts[type].addLineSeries({ color: "#f59e0b", lineWidth: 1.6 });
  ema150Series[type] = charts[type].addLineSeries({ color: "#a78bfa", lineWidth: 1.6 });

  applyTimeAxisFormatter(charts[type], currentInterval[type]);
}
function resizeChart(type) {
  const el = document.getElementById(`chart-${type}`);
  if (!el || !charts[type]) return;
  const r = el.getBoundingClientRect();
  if (r.width > 0 && r.height > 0) charts[type].resize(Math.floor(r.width), Math.floor(r.height));
}

/* =========================
   KPI + Log
   ========================= */
function setKpis(type, { mode, lastPrice, trendOk, lastDecision, detail }) {
  document.getElementById(`kpi-status-${type}`).textContent = "LIVE";
  document.getElementById(`kpi-mode-${type}`).textContent = mode;
  document.getElementById(`kpi-signal-${type}`).textContent = lastDecision || "—";
  document.getElementById(`kpi-trend-${type}`).textContent = detail || (trendOk ? "TREND OK" : "TREND OFF");
  document.getElementById(`kpi-price-${type}`).textContent = formatPrice(lastPrice);
}

function renderLog(type, events, symbol, interval, profile) {
  const body = document.getElementById(`trade-log-body-${type}`);
  const meta = document.getElementById(`log-meta-${type}`);
  meta.textContent = `${symbol}｜${interval}｜Profile ${profile.name}｜SL ${(profile.stopLossPct*100).toFixed(1)}%｜Trail ${(profile.trailDrawdownPct*100).toFixed(1)}%`;

  if (!events.length) { body.textContent = "此資料段沒有產生訊號。"; return; }

  body.innerHTML = `<ul>${
    events.map(e => {
      const ts = new Date(e.time * 1000).toLocaleString();
      if (e.type === "BUY") {
        const rs = e.meta?.reason ? ` (${esc(e.meta.reason)})` : "";
        return `<li>${ts} ｜ <b style="color:#22c55e;">BUY</b> <span style="color:#9ca3af;">[${esc(e.meta?.profile||"")}]</span>${rs}</li>`;
      }
      return `<li>${ts} ｜ <b style="color:#ef4444;">SELL</b> (${esc(e.type)}) <span style="color:#9ca3af;">[${esc(e.meta?.profile||"")}]</span></li>`;
    }).join("")
  }</ul>`;
}

/* =========================
   Events render (optional)
   ========================= */
function parseTs(ts) {
  const d = new Date(ts);
  const t = d.getTime();
  return Number.isFinite(t) ? t : 0;
}
function humanAgo(ms){
  if (!ms) return "—";
  const diff = Math.max(0, nowMs() - ms);
  const min = Math.floor(diff/60000);
  if (min < 60) return `${min} 分鐘前`;
  const hr = Math.floor(min/60);
  if (hr < 24) return `${hr} 小時前`;
  const day = Math.floor(hr/24);
  if (day < 14) return `${day} 天前`;
  const wk = Math.floor(day/7);
  if (wk < 12) return `${wk} 週前`;
  const mo = Math.floor(day/30);
  return `${mo} 個月前`;
}
function windowToMs(w){
  if (w==="7d") return 7*24*3600*1000;
  if (w==="30d") return 30*24*3600*1000;
  return 90*24*3600*1000;
}
function impactTag(impact){
  if (impact==="bull") return { cls:"good", text:"偏多" };
  if (impact==="bear") return { cls:"bad", text:"偏空" };
  return { cls:"neu", text:"中性" };
}
function renderEvents({ type, bodyId, titleId, mode, symbol, windowStr, favSet }) {
  const body = document.getElementById(bodyId);
  const title = document.getElementById(titleId);
  if (!body) return;

  const cutoff = nowMs() - windowToMs(windowStr);
  const globalList = (EVENT_DB.global?.[mode] || []).map(e => ({...e, _scope:"Market"}));
  const assetList = (EVENT_DB[mode]?.[symbol] || []).map(e => ({...e, _scope:"Asset"}));

  const merged = [...assetList, ...globalList]
    .map(e => ({...e, _ms: parseTs(e.ts)}))
    .filter(e => e._ms >= cutoff)
    .sort((a,b) => b._ms - a._ms)
    .slice(0, 5);

  const isFav = favSet?.has(symbol);
  if (title) title.textContent = `近期事件（${mode.charAt(0).toUpperCase() + mode.slice(1)}）｜${symbol}${isFav ? " ★" : ""}`;

  if (!merged.length) {
    body.innerHTML = "目前沒有事件摘要（你可以之後再擴充來源）。";
    return;
  }

  body.innerHTML = merged.map((e) => {
    const it = impactTag(e.impact);
    const favTag = isFav ? `<span class="tag fav">★ Favorite</span>` : "";
    return `
      <div class="eventItem">
        <div class="eventTopRow">
          <div class="eventTitle">${esc(e.title)}</div>
          <div class="eventMeta">${humanAgo(e._ms)}</div>
        </div>
        ${e.note ? `<div style="color:#9ca3af; font-size:11px;margin-top:4px;">${esc(e.note)}</div>` : ""}
        <div class="eventTags">
          <span class="tag type">${esc(e.type || "Event")}</span>
          <span class="tag ${it.cls}">${it.text}</span>
          <span class="tag">${esc(e._scope === "Asset" ? "資產事件" : "市場事件")}</span>
          ${favTag}
        </div>
      </div>
    `;
  }).join("");
}

/* =========================
   Favorites + Picker
   ========================= */
let favs = { crypto: loadSet(LS_KEYS.cryptoFav), stocks: loadSet(LS_KEYS.stocksFav) };
let currentAsset = { crypto: getLast(LS_KEYS.lastCrypto, "BTCUSDT"), stocks: getLast(LS_KEYS.lastStocks, "AAPL") };
let eventWindow = { crypto: "7d", stocks: "7d" };

function findAsset(assets, id){
  return assets.find(x => x.id === id) || null;
}
function updateFavButton(type){
  const btn = document.getElementById(`${type}-fav-toggle`);
  const star = document.getElementById(`${type}-fav-star`);
  const isFav = favs[type].has(currentAsset[type]);
  star.textContent = isFav ? "★" : "☆";
  btn?.classList.toggle("fav", isFav);
}
function setCurrentDisplay(type){
  const assets = type === "crypto" ? CRYPTO_ASSETS : STOCK_ASSETS;
  const a = findAsset(assets, currentAsset[type]);
  document.getElementById(`${type}-current`).textContent = a ? a.name : currentAsset[type];
  document.getElementById(`${type}-current-sub`).textContent = a ? a.id : "—";
  updateFavButton(type);
}

function toggleFavorite(type){
  const favSet = favs[type];
  if (favSet.has(currentAsset[type])) favSet.delete(currentAsset[type]);
  else favSet.add(currentAsset[type]);
  saveSet(LS_KEYS[`${type}Fav`], favSet);
  updateFavButton(type);
  renderPickerList(type);
  refreshEvents(type);
}

function matchesSearch(asset, q){
  if (!q) return true;
  const s = q.toLowerCase().trim();
  return asset.id.toLowerCase().includes(s) || asset.name.toLowerCase().includes(s);
}
function renderGroup({ title, items, activeId, favSet, searchQ }) {
  if (!items.length) return "";
  const groupTitle = `<div class="groupTitle">${title}</div>`;
  const rows = items
    .filter(a => matchesSearch(a, searchQ))
    .map(a => {
      const isActive = a.id === activeId;
      const isFav = favSet.has(a.id);
      return `
        <div class="itemBtn ${isActive ? "active" : ""}" data-id="${a.id}">
          <div class="itemLeft">
            <div class="itemName">${esc(a.name)}</div>
            <div class="itemCode">${esc(a.id)}</div>
          </div>
          <button class="starBtn ${isFav ? "fav" : ""}" data-star="${a.id}" type="button" title="收藏/取消收藏">
            ${isFav ? "★" : "☆"}
          </button>
        </div>
      `;
    }).join("");

  return groupTitle + rows;
}

function renderPickerList(type){
  const searchQRaw = (document.getElementById(`${type}-search`)?.value || "");
  const searchQ = searchQRaw.trim();
  const listEl = document.getElementById(`${type}-list`);
  if (!listEl) return;

  const assets = type === "crypto" ? CRYPTO_ASSETS : STOCK_ASSETS;
  const favSet = favs[type];
  const fav = assets.filter(a => favSet.has(a.id));
  const nonFav = assets.filter(a => !favSet.has(a.id));

  const TOP_CRYPTO = ["BTCUSDT","ETHUSDT","SOLUSDT","XRPUSDT","BNBUSDT","ADAUSDT","DOGEUSDT","AVAXUSDT","LINKUSDT","MATICUSDT","DOTUSDT","LTCUSDT"];
  const TOP_STOCKS = ["AAPL","GOOGL","MSFT","AMZN","NVDA","TSLA","META","V","JPM","WMT","UNH","MA"];
  const topList = (type === "crypto" ? TOP_CRYPTO : TOP_STOCKS).map(id => findAsset(assets, id)).filter(Boolean);

  if (!searchQ && fav.length === 0) {
    listEl.innerHTML =
      renderGroup({ title:"Top", items:topList, activeId:currentAsset[type], favSet, searchQ }) +
      renderGroup({ title:"All", items:nonFav, activeId:currentAsset[type], favSet, searchQ });
    return;
  }

  listEl.innerHTML =
    renderGroup({ title:"★ Favorites", items:fav, activeId:currentAsset[type], favSet, searchQ }) +
    renderGroup({ title:"All", items:nonFav, activeId:currentAsset[type], favSet, searchQ });
}

function bindPickerClicks(type){
  const listEl = document.getElementById(`${type}-list`);
  if (!listEl) return;

  listEl.onclick = (ev) => {
    const starId = ev.target?.dataset?.star;
    if (starId) {
      ev.preventDefault();
      ev.stopPropagation();
      const favSet = favs[type];
      if (favSet.has(starId)) favSet.delete(starId); else favSet.add(starId);
      saveSet(LS_KEYS[`${type}Fav`], favSet);
      renderPickerList(type); updateFavButton(type); refreshEvents(type);
      return;
    }

    const item = ev.target.closest(".itemBtn");
    const id = item?.dataset?.id;
    if (!id) return;

    currentAsset[type] = id;
    setLast(LS_KEYS[`${type === "crypto" ? "lastCrypto" : "lastStocks"}`], id);
    setCurrentDisplay(type);
    renderPickerList(type);

    startEventWatcher(type);
    loadAndRender(type);
    refreshEvents(type);
  };
}

/* =========================
   Event windows
   ========================= */
function setWindowChipsActive(mode, windowStr) {
  const chips = Array.from(document.querySelectorAll(`.chip[data-ev-mode="${mode}"]`));
  chips.forEach(c => c.classList.toggle("active", c.dataset.evWindow === windowStr));
}
function refreshEvents(type){
  const mode = type;
  setWindowChipsActive(mode, eventWindow[type]);
  renderEvents({
    type,
    bodyId:`events-body-${type}`,
    titleId:`events-title-${type}`,
    mode,
    symbol: currentAsset[type],
    windowStr: eventWindow[type],
    favSet: favs[type]
  });
}

/* =========================
   WebSocket Event Watcher
   ========================= */
let ws = { crypto: null, stocks: null };
let wsToken = { crypto: 0, stocks: 0 };
const RT = {
  crypto: { prices: [], volumes: [], baselineVol: 0, lastDecisionTs: 0, cooldownMs: 12_000 },
  stocks: { prices: [], volumes: [], baselineVol: 0, lastDecisionTs: 0, cooldownMs: 12_000 },
};

function beep(type) {
  const enabled = !!document.getElementById(`event-sound-${type}`)?.checked;
  if (!enabled) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.value = 880;
    g.gain.value = 0.03;
    o.connect(g); g.connect(ctx.destination);
    o.start();
    setTimeout(() => { o.stop(); ctx.close(); }, 150);
  } catch {}
}

function resetRealtimeBuffers(type) {
  RT[type].prices = [];
  RT[type].volumes = [];
  RT[type].baselineVol = 0;
  RT[type].lastDecisionTs = 0;
}

function shouldTriggerEvent(type) {
  const enabled = !!document.getElementById(`bmode-enabled-${type}`)?.checked;
  if (!enabled) return null;

  const thrPct = clampNumber(document.getElementById(`event-thr-pct-${type}`)?.value, 0.2, 20, 0.9);
  const volMult = clampNumber(document.getElementById(`event-vol-mult-${type}`)?.value, 1.0, 20, 2.2);

  const now = nowMs();
  const windowMs = 20_000;

  const recent = RT[type].prices.filter(x => now - x.t <= windowMs);
  if (recent.length < 8) return null;

  const p0 = recent[0].p;
  const p1 = recent[recent.length - 1].p;
  if (!isFinite(p0) || !isFinite(p1) || p0 <= 0) return null;

  const pct = ((p1 - p0) / p0) * 100;

  const vRecent = RT[type].volumes.filter(x => now - x.t <= windowMs);
  const volSum = vRecent.reduce((a,b)=> a + b.q, 0);
  const base = RT[type].baselineVol || 1e-9;
  const volRatio = volSum / base;

  if (Math.abs(pct) >= thrPct && volRatio >= volMult) {
    return { pct, volRatio };
  }
  return null;
}

function startEventWatcher(type) {
  wsToken[type] += 1;
  const myToken = wsToken[type];

  if (ws[type]) { try { ws[type].close(); } catch {} ws[type] = null; }
  resetRealtimeBuffers(type);

  const symbol = currentAsset[type];
  let url, stream;
  if (type === "crypto") {
    stream = `${symbol.toLowerCase()}@trade`;
    url = `${BINANCE_WS_BASE}/${stream}`;
  } else {
    stream = `{"type":"subscribe","symbol":"${symbol.toUpperCase()}"}`; // Finnhub format
    url = FINNHUB_WS_BASE;
  }

  ws[type] = new WebSocket(url);

  ws[type].onopen = () => {
    if (myToken !== wsToken[type]) return;
    if (type === "stocks") ws[type].send(stream); // Subscribe for stocks
    const meta = document.getElementById(`mode-banner-meta-${type}`);
    if (MODE[type].current === "NORMAL") {
      meta.textContent = `WebSocket 連線成功｜等待事件觸發…（${symbol}）`;
    }
  };

  ws[type].onmessage = (ev) => {
    if (myToken !== wsToken[type]) return;

    try {
      const msg = JSON.parse(ev.data);
      let p, q, t;
      if (type === "crypto") {
        p = Number(msg.p);
        q = Number(msg.q);
        t = Number(msg.T);
      } else {
        if (msg.type !== "trade") return;
        const trade = msg.data[0];
        p = Number(trade.p);
        q = Number(trade.v);
        t = Number(trade.t);
      }

      if (!isFinite(p) || !isFinite(q) || !isFinite(t)) return;

      RT[type].prices.push({ t, p });
      RT[type].volumes.push({ t, q });

      const cutoff = t - 60_000;
      RT[type].prices = RT[type].prices.filter(x => x.t >= cutoff);
      RT[type].volumes = RT[type].volumes.filter(x => x.t >= cutoff);

      const v20 = RT[type].volumes.filter(x => t - x.t <= 20_000).reduce((a,b)=>a+b.q,0);
      RT[type].baselineVol = RT[type].baselineVol === 0 ? v20 : (RT[type].baselineVol*0.92 + v20*0.08);

      tickModeAutoRevert(type);

      const trig = shouldTriggerEvent(type);
      if (!trig) return;

      if (nowMs() - RT[type].lastDecisionTs < RT[type].cooldownMs) return;
      RT[type].lastDecisionTs = nowMs();

      const holdMin = clampNumber(document.getElementById(`event-hold-min-${type}`)?.value, 1, 120, 12);
      const dir = trig.pct >= 0 ? "UP" : "DOWN";
      const reason = `Impulse ${dir}｜20s ${trig.pct.toFixed(2)}%｜Vol x${trig.volRatio.toFixed(2)}`;

      setMode(type, "EVENT", reason, holdMin);
      beep(type);

      instantDecisionOnEvent(type, dir, p, reason);
    } catch {}
  };

  ws[type].onerror = () => {
    if (myToken !== wsToken[type]) return;
    const meta = document.getElementById(`mode-banner-meta-${type}`);
    meta.textContent = "WebSocket 連線失敗｜可能被網路或防火牆阻擋。";
  };

  ws[type].onclose = () => {
    if (myToken !== wsToken[type]) return;
    setTimeout(() => {
      if (document.visibilityState === "hidden") return;
      startEventWatcher(type);
    }, 1500);
  };
}

/* =========================
   Instant decision (EVENT)
   ========================= */
let lastKlineCache = { crypto: null, stocks: null }; // {symbol, interval, data, ts}

async function getFreshKlines(type, symbol, interval) {
  const ttlMs = 12_000;
  const now = nowMs();
  const cache = lastKlineCache[type];
  if (cache && cache.symbol === symbol && cache.interval === interval && (now - cache.ts) < ttlMs) {
    return cache.data;
  }
  const data = await fetchKlines(type, symbol, interval, 260);
  lastKlineCache[type] = { symbol, interval, data, ts: now };
  return data;
}

async function instantDecisionOnEvent(type, direction, livePrice, reason) {
  try {
    const profiles = readProfileFromUI(type);
    const profile = profiles.EVENT;

    const interval = document.getElementById(`interval-select-${type}`)?.value || "1h";
    const data = await getFreshKlines(type, currentAsset[type], interval);

    const ema = calcEMA(data, profile.emaTrendPeriod);
    const lastEma = ema[ema.length - 1];
    const trendOk = (lastEma != null) ? (livePrice > lastEma) : true;

    let decision = "WAIT";
    let detail = "";

    if (direction === "UP") {
      if (trendOk) {
        decision = "EVENT BUY (Impulse-Up)";
        detail = `EVENT 決策：順勢吃波動｜${reason}`;
      } else {
        decision = "WAIT (Impulse-Up but below EMA)";
        detail = `EVENT 防呆：上衝但仍在 EMA 下方，避免追到假突破｜${reason}`;
      }
    } else {
      if (!trendOk) {
        decision = "AVOID / RISK-OFF (Impulse-Down)";
        detail = `EVENT 決策：下砸且趨勢失真，先不接刀｜${reason}`;
      } else {
        decision = "WAIT (Impulse-Down but still above EMA)";
        detail = `EVENT 防呆：下砸但仍在 EMA 上方，等待下一步確認｜${reason}`;
      }
    }

    MODE[type].lastDecision = decision;
    document.getElementById(`kpi-signal-${type}`).textContent = decision;

    await loadAndRender(type, true);

    const meta = document.getElementById(`mode-banner-meta-${type}`);
    meta.textContent = `原因：${reason}｜即時決策：${decision}｜EVENT 到期：${new Date(MODE[type].eventUntilMs).toLocaleTimeString()}`;
  } catch (e) {
    console.error(e);
  }
}

/* =========================
   Main render
   ========================= */
function chooseProfile(type) {
  const profiles = readProfileFromUI(type);
  return (MODE[type].current === "EVENT") ? profiles.EVENT : profiles.NORMAL;
}

async function loadAndRender(type, fromEvent = false) {
  const chart = charts[type];
  const candleS = candleSeries[type];
  if (!chart || !candleS) return;

  try {
    tickModeAutoRevert(type);

    const profile = chooseProfile(type);
    const interval = document.getElementById(`interval-select-${type}`).value;
    currentInterval[type] = interval;
    applyTimeAxisFormatter(chart, interval);

    const higherOk = await computeHigherTrendOk(type, currentAsset[type], interval, profile);

    const data = await fetchKlines(type, currentAsset[type], interval, 900);
    candleS.setData(data);

    const { events, maS, maL, emaT, volMA } = generateSignals(data, profile, { higherTrendOk: higherOk });

    const ma5Line = [], ma20Line = [], ema150Line = [];
    for (let i=0;i<data.length;i++){
      if (maS[i] != null) ma5Line.push({ time: data[i].time, value: maS[i] });
      if (maL[i] != null) ma20Line.push({ time: data[i].time, value: maL[i] });
      if (emaT[i] != null) ema150Line.push({ time: data[i].time, value: emaT[i] });
    }
    ma5Series[type].setData(ma5Line);
    ma20Series[type].setData(ma20Line);
    ema150Series[type].setData(ema150Line);

    candleS.setMarkers(buildMarkers(events));

    const last = data[data.length-1];
    const lastEma = emaT[emaT.length-1];
    const trendOk = (lastEma != null) ? (last.close > lastEma) : false;

    const lastEvent = events.length ? events[events.length-1] : null;
    const lastDecision =
      (MODE[type].current === "EVENT" && fromEvent && MODE[type].lastDecision !== "—")
        ? MODE[type].lastDecision
        : (lastEvent ? `${lastEvent.type} [${lastEvent.meta?.profile||profile.name}]` : "—");

    const detailParts = [];
    detailParts.push(trendOk ? "TREND OK" : "TREND OFF");
    if (profile.enableMTF) detailParts.push(higherOk === null ? "MTF ?" : (higherOk ? "MTF OK" : "MTF OFF"));
    if (profile.enableVOL) {
      const vma = volMA[volMA.length-1];
      const volOk = (vma == null) ? true : (Number(last.volume)||0) >= vma;
      detailParts.push(volOk ? "VOL OK" : "VOL OFF");
    }
    if (profile.breakoutEntry) detailParts.push("BREAKOUT ON");

    setKpis(type, {
      mode: MODE[type].current,
      lastPrice: last.close,
      trendOk,
      lastDecision,
      detail: detailParts.join(" | ")
    });

    renderLog(type, events, currentAsset[type], interval, profile);

    if (!fromEvent) chart.timeScale().fitContent();
    refreshEvents(type);
  } catch (e) {
    console.error(e);
    document.getElementById(`trade-log-body-${type}`).textContent = "資料抓取失敗：請確認網路或 API 狀態。";
  }
}

function clearMarkers(type) {
  candleSeries[type]?.setMarkers?.([]);
  document.getElementById(`trade-log-body-${type}`).textContent = "已清除圖上標記。";
  document.getElementById(`kpi-signal-${type}`).textContent = "—";
  MODE[type].lastDecision = "—";
}

/* =========================
   Manual force EVENT
   ========================= */
function manualTriggerEvent(type) {
  const holdMin = clampNumber(document.getElementById(`event-hold-min-${type}`)?.value, 1, 120, 12);
  const reason = "Manual Trigger";
  setMode(type, "EVENT", reason, holdMin);
  beep(type);
  const last = RT[type].prices.length ? RT[type].prices[RT[type].prices.length-1].p : NaN;
  const dir = "UP";
  instantDecisionOnEvent(type, dir, isFinite(last) ? last : 0, reason);
}

/* =========================================================
   ✅ Exchange open (BUGFIX): Popup blocker safe-open
   ========================================================= */
function safeOpen(url){
  // 先嘗試新分頁（正常情境）
  const w = window.open(url, "_blank", "noopener,noreferrer");
  if (!w) {
    // 被擋就改用本頁跳轉，確保「一定有反應」
    window.location.href = url;
  }
}

function symbolToBase(symbol, type){
  if (type === "crypto") return String(symbol||"").replace("USDT","").replace("USD","").replace("BUSD","");
  return symbol.toUpperCase();
}

function openBinance(symbol){
  const base = symbolToBase(symbol, "crypto");
  const url = `https://www.binance.com/en/trade/${encodeURIComponent(base)}_USDT?type=spot`;
  safeOpen(url);
}

function openCoinhako(symbol){
  const url = `https://www.coinhako.com/markets`;
  safeOpen(url);
}

function openCoinbase(symbol){
  const base = symbolToBase(symbol, "crypto").toLowerCase();
  const map = {
    btc: "bitcoin",
    eth: "ethereum",
    xrp: "xrp",
    sol: "solana",
    doge: "dogecoin",
    bnb: "bnb",
    ada: "cardano",
    avax: "avalanche",
    dot: "polkadot",
    link: "chainlink",
    ltc: "litecoin",
    trx: "tron",
    near: "near-protocol",
    op: "optimism",
    arb: "arbitrum",
    apt: "aptos",
    sui: "sui",
    inj: "injective",
    fil: "filecoin",
    etc: "ethereum-classic",
    bch: "bitcoin-cash",
    matic: "polygon",
  };
  const slug = map[base] || base;
  const url = `https://www.coinbase.com/price/${encodeURIComponent(slug)}`;
  safeOpen(url);
}

function openYahoo(symbol){
  const url = `https://finance.yahoo.com/quote/${encodeURIComponent(symbol)}`;
  safeOpen(url);
}

function openRobinhood(symbol){
  const url = `https://robinhood.com/stocks/${encodeURIComponent(symbol)}`;
  safeOpen(url);
}

function openWebull(symbol){
  const url = `https://www.webull.com/quote/us/${encodeURIComponent(symbol.toLowerCase())}`;
  safeOpen(url);
}

/* =========================
   Boot
   ========================= */
let autoTimers = { crypto: null, stocks: null };
let activeTab = getLast(LS_KEYS.activeTab, "crypto");

function switchTab(tab) {
  activeTab = tab;
  setLast(LS_KEYS.activeTab, tab);
  document.querySelectorAll(".tab").forEach(t => t.classList.toggle("active", t.dataset.tab === tab));
  document.querySelectorAll(".page").forEach(p => p.classList.toggle("active", p.id === `page-${tab}`));
  startEventWatcher(tab);
  loadAndRender(tab);
  refreshEvents(tab);
  resizeChart(tab);
}

document.addEventListener("DOMContentLoaded", () => {
  initChart("crypto");
  initChart("stocks");
  window.addEventListener("resize", () => {
    resizeChart("crypto");
    resizeChart("stocks");
  });

  if (!findAsset(CRYPTO_ASSETS, currentAsset.crypto)) {
    currentAsset.crypto = "BTCUSDT";
    setLast(LS_KEYS.lastCrypto, currentAsset.crypto);
  }
  if (!findAsset(STOCK_ASSETS, currentAsset.stocks)) {
    currentAsset.stocks = "AAPL";
    setLast(LS_KEYS.lastStocks, currentAsset.stocks);
  }

  setCurrentDisplay("crypto");
  setCurrentDisplay("stocks");
  renderPickerList("crypto");
  renderPickerList("stocks");
  bindPickerClicks("crypto");
  bindPickerClicks("stocks");

  document.getElementById("crypto-search")?.addEventListener("input", () => renderPickerList("crypto"));
  document.getElementById("stocks-search")?.addEventListener("input", () => renderPickerList("stocks"));
  document.getElementById("crypto-fav-toggle")?.addEventListener("click", () => toggleFavorite("crypto"));
  document.getElementById("stocks-fav-toggle")?.addEventListener("click", () => toggleFavorite("stocks"));

  document.getElementById("refresh-btn-crypto")?.addEventListener("click", () => loadAndRender("crypto"));
  document.getElementById("refresh-btn-stocks")?.addEventListener("click", () => loadAndRender("stocks"));
  document.getElementById("force-clear-btn-crypto")?.addEventListener("click", () => clearMarkers("crypto"));
  document.getElementById("force-clear-btn-stocks")?.addEventListener("click", () => clearMarkers("stocks"));
  document.getElementById("interval-select-crypto")?.addEventListener("change", () => loadAndRender("crypto"));
  document.getElementById("interval-select-stocks")?.addEventListener("change", () => loadAndRender("stocks"));

  document.getElementById("bmode-enabled-crypto")?.addEventListener("change", () => {
    const enabled = !!document.getElementById("bmode-enabled-crypto")?.checked;
    const meta = document.getElementById("mode-banner-meta-crypto");
    meta.textContent = enabled ? "EVENT 自動切換已啟用｜WebSocket 即時監控中…" : "EVENT 自動切換已關閉（只跑 NORMAL）。";
  });
  document.getElementById("bmode-enabled-stocks")?.addEventListener("change", () => {
    const enabled = !!document.getElementById("bmode-enabled-stocks")?.checked;
    const meta = document.getElementById("mode-banner-meta-stocks");
    meta.textContent = enabled ? "EVENT 自動切換已啟用｜WebSocket 即時監控中…" : "EVENT 自動切換已關閉（只跑 NORMAL）。";
  });

  document.getElementById("force-event-btn-crypto")?.addEventListener("click", () => manualTriggerEvent("crypto"));
  document.getElementById("force-event-btn-stocks")?.addEventListener("click", () => manualTriggerEvent("stocks"));

  Array.from(document.querySelectorAll(`.chip[data-ev-mode="crypto"]`)).forEach(chip => {
    chip.addEventListener("click", () => {
      eventWindow.crypto = chip.dataset.evWindow || "7d";
      refreshEvents("crypto");
    });
  });
  Array.from(document.querySelectorAll(`.chip[data-ev-mode="stocks"]`)).forEach(chip => {
    chip.addEventListener("click", () => {
      eventWindow.stocks = chip.dataset.evWindow || "7d";
      refreshEvents("stocks");
    });
  });
  document.getElementById("events-refresh-crypto")?.addEventListener("click", () => refreshEvents("crypto"));
  document.getElementById("events-refresh-stocks")?.addEventListener("click", () => refreshEvents("stocks"));

  // ✅ Exchange buttons events (works + safeOpen)
  document.getElementById("open-binance-btn")?.addEventListener("click", () => openBinance(currentAsset.crypto));
  document.getElementById("open-coinhako-btn")?.addEventListener("click", () => openCoinhako(currentAsset.crypto));
  document.getElementById("open-coinbase-btn")?.addEventListener("click", () => openCoinbase(currentAsset.crypto));
  document.getElementById("open-yahoo-btn")?.addEventListener("click", () => openYahoo(currentAsset.stocks));
  document.getElementById("open-robinhood-btn")?.addEventListener("click", () => openRobinhood(currentAsset.stocks));
  document.getElementById("open-webull-btn")?.addEventListener("click", () => openWebull(currentAsset.stocks));

  setMode("crypto", "NORMAL", "—");
  setMode("stocks", "NORMAL", "—");

  document.querySelectorAll(".tab").forEach(tab => {
    tab.addEventListener("click", () => switchTab(tab.dataset.tab));
  });

  switchTab(activeTab);

  if (autoTimers.crypto) clearInterval(autoTimers.crypto);
  autoTimers.crypto = setInterval(() => {
    tickModeAutoRevert("crypto");
    if (activeTab === "crypto") loadAndRender("crypto");
  }, 60_000);

  if (autoTimers.stocks) clearInterval(autoTimers.stocks);
  autoTimers.stocks = setInterval(() => {
    tickModeAutoRevert("stocks");
    if (activeTab === "stocks") loadAndRender("stocks");
  }, 60_000);

  setInterval(() => {
    tickModeAutoRevert("crypto");
    tickModeAutoRevert("stocks");
  }, 1000);

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      if (ws.crypto) { try { ws.crypto.close(); } catch {} }
      if (ws.stocks) { try { ws.stocks.close(); } catch {} }
    } else {
      startEventWatcher(activeTab);
    }
  });
});