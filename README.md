# TILE 타일 — Real txs on GIWA Sepolia

Korean-first **Upbit-native DeFi hub concept** with **live GIWA Sepolia transactions**.

**Live:** https://tile-giwa.vercel.app  
**Repo:** https://github.com/LIBRAPHILIP/tile-giwa

## Features

- **OKX Wallet + MetaMask** connect picker
- **Real GIWA Sepolia txs** via `TileVault` (deploy / deposit / withdraw / send)
- **Live network bar** — block height, RPC latency, gas price
- **⌘K command palette** — jump to settle, send, vault, faucet, docs
- **Ideas roadmap** — paymaster, tax export, agent guardrails
- **Korean-first i18n** (KO/EN)
- Modern glass UI, ticker, mobile dock, portfolio allocation

## On-chain

| Action | Behavior |
|--------|----------|
| Connect | OKX / MetaMask → chain `91342` |
| Deploy vault | `TileVault` create tx |
| Settle / Earn / Lend / Structure | `deposit(strategyId)` + ETH |
| Withdraw | `withdrawAll()` |
| Send | Native ETH transfer |

- Chain ID: **91342**
- RPC: https://sepolia-rpc.giwa.io  
- Explorer: https://sepolia-explorer.giwa.io  
- Faucet: https://faucet.giwa.io/

## Local

```bash
npx serve -p 5173
```

## Disclaimer

Testnet only. Not affiliated with Dunamu, Upbit, GIWA, or the Optimism Foundation.  
Upbit KRW on-ramp is conceptual; ETH actions are real testnet transactions.
