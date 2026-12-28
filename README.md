# makefun-solana-1h-sprint-dec27

[![make.fun · u-bryanphan-solana-1h-bar-paper-4f6b32c7](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-4f6b32c7.svg)](https://make.fun/bounty/u-bryanphan-solana-1h-bar-paper-4f6b32c7?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-solana-1h-bar-paper-4f6b32c7)
[![rank](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-4f6b32c7/angelitafulks-web/makefun-solana-1h-sprint-dec27/rank.svg)](https://make.fun/bounty/u-bryanphan-solana-1h-bar-paper-4f6b32c7/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-solana-1h-bar-paper-4f6b32c7)
[![reward](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-4f6b32c7/angelitafulks-web/makefun-solana-1h-sprint-dec27/reward.svg)](https://make.fun/bounty/u-bryanphan-solana-1h-bar-paper-4f6b32c7?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-solana-1h-bar-paper-4f6b32c7)

Entry for the make.fun competition "Solana 1H Bar Paper Sprint (Dec 27):
Free Entry, Top 10 Paid" (bars-replay/v1, paper money only).

Strategy (`main.ts`): cross-sectional momentum with a trend filter,
rebalanced every 12 hourly bars. Each symbol is scored by its 24h return
divided by realised hourly volatility; only names up more than 1% over
24h and trading above their 48h EMA qualify. The bot holds the top 3 in
equal notional, sits in cash when nothing qualifies, and stops out of a
position that falls 8% from its entry close. `vendor/makefun-bars.ts` is
the competition kit's SDK, vendored unchanged.
