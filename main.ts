// Solana 1H Bar Paper Sprint entry: cross-sectional momentum with a
// trend filter, rebalanced every 12 hourly bars.
//
// Idea: over a 72h forward window, hourly crypto bars trend more than
// they mean-revert at the 1-3 day scale, but the whole universe often
// falls together. So hold only the strongest names that are actually
// trending up, in cash otherwise (the buy-and-hold baseline cannot do
// that, which is where the edge over it has to come from).
//
// Rules, evaluated every 12 bars once 49 closes are known per symbol:
//   score  = 24h return / (24h realised hourly volatility + 0.2%)
//   filter = close above its 48h EMA and 24h return > +2%
//   hold   = top 3 by score, equal notional, capped by weight room
//   exit   = anything held that drops out of the top 3 or fails filter
// Between rebalances, a held name that falls 8% from its entry close
// is sold immediately (stop), and not re-bought until the next
// rebalance. Slippage cap 250 bps on every order.

import { runBars, type OrderInput } from './vendor/makefun-bars.ts';

const REBALANCE_EVERY = 12;
const MAX_HOLD = 3;
const MIN_RETURN_24H = 0.02;
const STOP_LOSS = 0.08;
const MAX_SLIPPAGE_BPS = 250;

const closes = new Map<string, number[]>();
const entryClose = new Map<string, number>();
let barsSeen = 0;
let lastRebalanceBar = -REBALANCE_EVERY;

function ema(values: number[], period: number): number {
  const k = 2 / (period + 1);
  let e = values[0]!;
  for (let i = 1; i < values.length; i++) e = values[i]! * k + e * (1 - k);
  return e;
}

await runBars({
  onBatch(state) {
    if (state.warmingUp) {
      for (const s of state.hello.symbols) {
        const c = state.close(s.symbol);
        if (c !== null) {
          const arr = closes.get(s.symbol) ?? [];
          arr.push(Number(c) / 10 ** s.price_scale);
          closes.set(s.symbol, arr);
        }
      }
      return [];
    }
    barsSeen++;
    const price = new Map<string, number>();
    for (const s of state.hello.symbols) {
      const c = state.close(s.symbol);
      if (c === null) continue;
      const p = Number(c) / 10 ** s.price_scale;
      price.set(s.symbol, p);
      const arr = closes.get(s.symbol) ?? [];
      arr.push(p);
      if (arr.length > 200) arr.shift();
      closes.set(s.symbol, arr);
    }

    const orders: OrderInput[] = [];
    const held = new Set(state.positions.keys());

    // Stop-loss between rebalances.
    for (const symbol of held) {
      const entry = entryClose.get(symbol);
      const p = price.get(symbol);
      const pos = state.positions.get(symbol);
      if (entry !== undefined && p !== undefined && pos && p < entry * (1 - STOP_LOSS)) {
        orders.push({ side: 'sell', symbol, qty: pos.qty, max_slippage_bps: MAX_SLIPPAGE_BPS });
        held.delete(symbol);
        entryClose.delete(symbol);
      }
    }

    const enoughHistory = [...closes.values()].some((a) => a.length >= 49);
    if (!enoughHistory || barsSeen - lastRebalanceBar < REBALANCE_EVERY) return orders;
    lastRebalanceBar = barsSeen;

    // Score every symbol with enough history.
    const scored: { symbol: string; score: number }[] = [];
    for (const [symbol, arr] of closes) {
      if (arr.length < 49 || !price.has(symbol)) continue;
      const last = arr[arr.length - 1]!;
      const dayAgo = arr[arr.length - 25]!;
      const ret24 = last / dayAgo - 1;
      if (ret24 <= MIN_RETURN_24H) continue;
      if (last <= ema(arr.slice(-48), 48)) continue;
      let varSum = 0;
      for (let i = arr.length - 24; i < arr.length; i++) {
        const r = Math.log(arr[i]! / arr[i - 1]!);
        varSum += r * r;
      }
      const vol = Math.sqrt(varSum / 24);
      scored.push({ symbol, score: ret24 / (vol + 0.002) });
    }
    scored.sort((a, b) => b.score - a.score);
    const target = new Set(scored.slice(0, MAX_HOLD).map((s) => s.symbol));

    // Sell held names that are no longer targets.
    for (const symbol of [...held]) {
      if (!target.has(symbol)) {
        const pos = state.positions.get(symbol);
        if (pos) orders.push({ side: 'sell', symbol, qty: pos.qty, max_slippage_bps: MAX_SLIPPAGE_BPS });
        held.delete(symbol);
        entryClose.delete(symbol);
      }
    }

    // Buy targets not already held, equal slice of equity.
    const toBuy = [...target].filter((s) => !held.has(s));
    if (toBuy.length > 0 && target.size > 0) {
      const slice = state.equity / BigInt(target.size);
      const minNotional = BigInt(state.hello.fees.min_notional_quote_units);
      for (const symbol of toBuy) {
        const room = state.weightRoom(symbol);
        const notional = slice < room ? slice : room;
        const spend = notional < state.cash ? notional : state.cash;
        // Skip thin pools: if the estimated price impact of this buy
        // alone exceeds 150 bps, the fill cost eats the signal.
        const impact = state.impactBps(symbol, spend);
        if (impact !== null && impact > 150n) continue;
        if (spend >= minNotional && spend > 0n) {
          orders.push({ side: 'buy', symbol, notional_quote_units: spend, max_slippage_bps: MAX_SLIPPAGE_BPS });
          const p = price.get(symbol);
          if (p !== undefined) entryClose.set(symbol, p);
        }
      }
    }
    return orders.slice(0, state.hello.caps.max_orders_per_bar);
  },
});
