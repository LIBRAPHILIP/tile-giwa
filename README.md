# TILE 타일 — Upbit-native DeFi on GIWA

Korean-first concept product for an **Upbit-native on/off-ramp + DeFi hub** on **GIWA Chain**.

## Brand

| | |
|--|--|
| **Name** | TILE / 타일 |
| **Idea** | Layered like *giwa* roof tiles — stack KRW into yield |
| **Pitch (KO)** | 업비트 KRW. GIWA에서 수익. 원클릭. |
| **Pitch (EN)** | Upbit KRW. Yield on GIWA. One click. |

## Features

- **Korean-first full i18n** — default `ko`, toggle KO/EN, persists in `localStorage`
- **GIWA Sepolia wallet stub** — real EIP-1193 connect (MetaMask etc.)
  - Chain ID `91342` (`0x164ce`)
  - RPC `https://sepolia-rpc.giwa.io`
  - Explorer `https://sepolia-explorer.giwa.io`
  - Faucet `https://faucet.giwa.io/`
  - `wallet_addEthereumChain` / `wallet_switchEthereumChain`
  - Balance read via `eth_getBalance`
- **Interactive demo** — on-ramp, bridge, vaults, lending, structured products (simulated KRW)

## Run

```bash
# open index.html, or:
npx serve -p 5173
```

Files:

```
giwa-tile/
  index.html   # shell (lang=ko)
  styles.css   # modern glass / bento UI
  app.js       # demo + i18n wiring + canvas
  i18n.js      # KO + EN strings
  wallet.js    # GIWA Sepolia EIP-1193 stub
  README.md
```

## Disclaimer

Concept demo only. Not affiliated with Dunamu, Upbit, GIWA, or the Optimism Foundation.  
Simulated KRW flows are fake. Wallet connect only talks to your browser wallet + public GIWA testnet RPC.
