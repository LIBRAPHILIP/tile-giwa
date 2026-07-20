# TILE 타일 — Real txs on GIWA Sepolia

Korean-first **Upbit-native DeFi hub concept** with **live GIWA Sepolia transactions**.

**Live:** https://tile-giwa.vercel.app  
**Repo:** https://github.com/LIBRAPHILIP/tile-giwa

## What is on-chain?

| Action | On-chain behavior |
|--------|-------------------|
| Connect | MetaMask → chain `91342` GIWA Sepolia |
| Deploy vault | Deploys `TileVault` (your wallet pays gas) |
| Settle / Earn / Lend / Structure | `TileVault.deposit(strategyId)` with ETH |
| Withdraw | `TileVault.withdrawAll()` |
| Bridge / Send | Native `eth_sendTransaction` to any address |

Contract source: `contracts/TileVault.sol`  
Artifact: `tile-vault.json` (ABI + bytecode)

Network:

- Chain ID: **91342**
- RPC: https://sepolia-rpc.giwa.io  
- Explorer: https://sepolia-explorer.giwa.io  
- Faucet: https://faucet.giwa.io/

## How to try

1. Open the site and **Connect wallet**
2. Switch to **GIWA Sepolia** (prompted automatically)
3. Claim test ETH from the faucet
4. **Deploy vault** (once) or just **Settle / Deposit** (auto-deploys)
5. Confirm txs in MetaMask → view on explorer

## Local

```bash
npx serve -p 5173
```

Recompile vault (optional):

```bash
npm install
node scripts/compile-vault.cjs
```

## Disclaimer

Testnet only. Not affiliated with Dunamu, Upbit, GIWA, or the Optimism Foundation.  
Upbit KRW on-ramp is conceptual; ETH actions are real testnet transactions.
