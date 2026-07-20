/**
 * GIWA Sepolia wallet connect stub
 * Chain ID 91342 · RPC https://sepolia-rpc.giwa.io
 * Uses EIP-1193 (window.ethereum) — MetaMask / compatible wallets.
 */
window.GIWA_CHAIN = {
  chainId: 91342,
  chainIdHex: "0x164ce",
  chainName: "GIWA Sepolia",
  rpcUrls: ["https://sepolia-rpc.giwa.io"],
  flashblocksRpc: "https://sepolia-rpc-flashblocks.giwa.io",
  blockExplorerUrls: ["https://sepolia-explorer.giwa.io"],
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  faucet: "https://faucet.giwa.io/",
  docs: "https://docs.giwa.io/get-started/connect-to-giwa",
};

window.TileWallet = (function () {
  const CHAIN = window.GIWA_CHAIN;
  let account = null;
  let chainId = null;
  let listeners = new Set();

  function emit() {
    const snap = getState();
    listeners.forEach((fn) => {
      try {
        fn(snap);
      } catch (_) {}
    });
  }

  function getProvider() {
    return typeof window !== "undefined" ? window.ethereum : null;
  }

  function getState() {
    const provider = getProvider();
    return {
      hasProvider: !!provider,
      account,
      chainId,
      shortAddress: account ? shortAddr(account) : null,
      isGiwa: chainId === CHAIN.chainId,
      ethBalance: null, // filled async via refreshBalance consumers
      chain: CHAIN,
    };
  }

  function shortAddr(a) {
    return a.slice(0, 6) + "…" + a.slice(-4);
  }

  function parseChainId(hexOrNum) {
    if (typeof hexOrNum === "string") return parseInt(hexOrNum, 16);
    return Number(hexOrNum);
  }

  async function ensureListeners(provider) {
    if (provider._tileBound) return;
    provider._tileBound = true;
    provider.on?.("accountsChanged", (accs) => {
      account = accs?.[0] || null;
      emit();
    });
    provider.on?.("chainChanged", (id) => {
      chainId = parseChainId(id);
      emit();
    });
    provider.on?.("disconnect", () => {
      account = null;
      chainId = null;
      emit();
    });
  }

  async function refreshChainId(provider) {
    try {
      const id = await provider.request({ method: "eth_chainId" });
      chainId = parseChainId(id);
    } catch {
      chainId = null;
    }
  }

  async function getBalance(addr) {
    const provider = getProvider();
    if (!provider || !addr) return null;
    try {
      const hex = await provider.request({
        method: "eth_getBalance",
        params: [addr, "latest"],
      });
      const wei = BigInt(hex);
      // format to ETH with 4 decimals
      const eth = Number(wei) / 1e18;
      return eth;
    } catch {
      return null;
    }
  }

  async function connect() {
    const provider = getProvider();
    if (!provider) {
      const err = new Error("NO_PROVIDER");
      throw err;
    }
    await ensureListeners(provider);
    const accounts = await provider.request({ method: "eth_requestAccounts" });
    account = accounts?.[0] || null;
    await refreshChainId(provider);
    if (chainId !== CHAIN.chainId) {
      await switchOrAddGiwa();
    }
    emit();
    return getState();
  }

  async function switchOrAddGiwa() {
    const provider = getProvider();
    if (!provider) throw new Error("NO_PROVIDER");
    try {
      await provider.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: CHAIN.chainIdHex }],
      });
    } catch (e) {
      // 4902 = chain not added
      if (e?.code === 4902 || e?.code === -32603 || /Unrecognized chain/i.test(e?.message || "")) {
        await provider.request({
          method: "wallet_addEthereumChain",
          params: [
            {
              chainId: CHAIN.chainIdHex,
              chainName: CHAIN.chainName,
              nativeCurrency: CHAIN.nativeCurrency,
              rpcUrls: CHAIN.rpcUrls,
              blockExplorerUrls: CHAIN.blockExplorerUrls,
            },
          ],
        });
      } else if (e?.code === 4001) {
        throw e; // user rejected
      } else {
        // try add anyway
        try {
          await provider.request({
            method: "wallet_addEthereumChain",
            params: [
              {
                chainId: CHAIN.chainIdHex,
                chainName: CHAIN.chainName,
                nativeCurrency: CHAIN.nativeCurrency,
                rpcUrls: CHAIN.rpcUrls,
                blockExplorerUrls: CHAIN.blockExplorerUrls,
              },
            ],
          });
        } catch (e2) {
          throw e2;
        }
      }
    }
    await refreshChainId(provider);
    emit();
  }

  function disconnect() {
    // EIP-1193 has no standard disconnect; clear local session only
    account = null;
    emit();
  }

  async function silentRestore() {
    const provider = getProvider();
    if (!provider) return getState();
    try {
      await ensureListeners(provider);
      const accounts = await provider.request({ method: "eth_accounts" });
      account = accounts?.[0] || null;
      await refreshChainId(provider);
      emit();
    } catch {
      /* ignore */
    }
    return getState();
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  return {
    connect,
    disconnect,
    switchOrAddGiwa,
    getBalance,
    getState,
    silentRestore,
    subscribe,
    shortAddr,
    CHAIN,
  };
})();
