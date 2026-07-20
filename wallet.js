/**
 * GIWA Sepolia wallet — EIP-1193 (MetaMask / compatible)
 * Chain ID 91342 · RPC https://sepolia-rpc.giwa.io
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
  const listeners = new Set();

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
    return {
      hasProvider: !!getProvider(),
      account,
      chainId,
      shortAddress: account ? shortAddr(account) : null,
      isGiwa: chainId === CHAIN.chainId,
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
      return Number(BigInt(hex)) / 1e18;
    } catch {
      return null;
    }
  }

  async function getBalanceWei(addr) {
    const provider = getProvider();
    if (!provider || !addr) return null;
    try {
      const hex = await provider.request({
        method: "eth_getBalance",
        params: [addr, "latest"],
      });
      return BigInt(hex);
    } catch {
      return null;
    }
  }

  async function connect() {
    const provider = getProvider();
    if (!provider) throw new Error("NO_PROVIDER");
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
      if (
        e?.code === 4902 ||
        e?.code === -32603 ||
        /Unrecognized chain/i.test(e?.message || "")
      ) {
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
        throw e;
      } else {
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
      }
    }
    await refreshChainId(provider);
    emit();
  }

  function disconnect() {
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
    getBalanceWei,
    getState,
    silentRestore,
    subscribe,
    shortAddr,
    CHAIN,
  };
})();
