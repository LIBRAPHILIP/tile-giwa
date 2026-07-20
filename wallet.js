/**
 * GIWA Sepolia wallet — EIP-1193
 * Supports MetaMask, OKX Wallet, and other injected providers.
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
  const STORAGE_KEY = "tile-wallet-id";

  const CATALOG = {
    okx: {
      id: "okx",
      name: "OKX Wallet",
      nameKo: "OKX 지갑",
      download: "https://www.okx.com/download",
      icon: "okx",
    },
    metamask: {
      id: "metamask",
      name: "MetaMask",
      nameKo: "메타마스크",
      download: "https://metamask.io/download/",
      icon: "metamask",
    },
    injected: {
      id: "injected",
      name: "Browser Wallet",
      nameKo: "브라우저 지갑",
      download: "https://www.okx.com/download",
      icon: "injected",
    },
  };

  let account = null;
  let chainId = null;
  let activeProvider = null;
  let activeWalletId = localStorage.getItem(STORAGE_KEY) || null;
  const listeners = new Set();

  function emit() {
    const snap = getState();
    listeners.forEach((fn) => {
      try {
        fn(snap);
      } catch (_) {}
    });
  }

  function isOkxProvider(p) {
    if (!p) return false;
    return !!(
      p.isOkxWallet ||
      p.isOKXWallet ||
      p === window.okxwallet ||
      p === window.okxwallet?.ethereum
    );
  }

  function isMetaMaskProvider(p) {
    if (!p) return false;
    // OKX sometimes sets isMetaMask for compatibility — prefer explicit OKX first
    if (isOkxProvider(p)) return false;
    return !!(p.isMetaMask && !p.isBraveWallet);
  }

  /** Collect unique EIP-1193 providers currently injected */
  function discoverProviders() {
    const found = [];
    const seen = new Set();

    function add(id, provider) {
      if (!provider || typeof provider.request !== "function") return;
      if (seen.has(provider)) return;
      seen.add(provider);
      found.push({ id, provider, ...CATALOG[id] });
    }

    // OKX — prefer dedicated injection
    const okx =
      window.okxwallet?.ethereum ||
      window.okxwallet ||
      null;
    if (okx) add("okx", okx);

    // Multi-provider array (EIP-6963-ish / MetaMask multi-inject)
    const eth = window.ethereum;
    if (eth?.providers && Array.isArray(eth.providers)) {
      for (const p of eth.providers) {
        if (isOkxProvider(p)) add("okx", p);
        else if (isMetaMaskProvider(p)) add("metamask", p);
        else add("injected", p);
      }
    } else if (eth) {
      if (isOkxProvider(eth)) add("okx", eth);
      else if (isMetaMaskProvider(eth)) add("metamask", eth);
      else if (!okx || eth !== okx) add("injected", eth);
    }

    // Dedupe by id — keep first (okx preference when listed twice)
    const byId = new Map();
    for (const w of found) {
      if (!byId.has(w.id)) byId.set(w.id, w);
    }
    return [...byId.values()];
  }

  function listWallets() {
    const installed = discoverProviders();
    const installedIds = new Set(installed.map((w) => w.id));
    // Always surface OKX + MetaMask in picker (install CTA if missing)
    const list = [];
    for (const id of ["okx", "metamask"]) {
      const hit = installed.find((w) => w.id === id);
      if (hit) {
        list.push({ ...hit, installed: true });
      } else {
        list.push({ ...CATALOG[id], provider: null, installed: false });
      }
    }
    // Other injected wallets
    for (const w of installed) {
      if (w.id !== "okx" && w.id !== "metamask") {
        list.push({ ...w, installed: true });
      }
    }
    // If nothing at all but ethereum exists as unknown
    if (!list.some((w) => w.installed) && window.ethereum) {
      list.push({
        ...CATALOG.injected,
        provider: window.ethereum,
        installed: true,
      });
    }
    return list;
  }

  function resolveProvider(walletId) {
    const installed = discoverProviders();
    if (walletId) {
      const hit = installed.find((w) => w.id === walletId);
      if (hit) return hit;
    }
    // Prefer last used, then OKX, then MetaMask, then any
    if (activeWalletId) {
      const prev = installed.find((w) => w.id === activeWalletId);
      if (prev) return prev;
    }
    return (
      installed.find((w) => w.id === "okx") ||
      installed.find((w) => w.id === "metamask") ||
      installed[0] ||
      null
    );
  }

  function getProvider() {
    if (activeProvider) return activeProvider;
    const resolved = resolveProvider(activeWalletId);
    return resolved?.provider || null;
  }

  function getState() {
    const meta = activeWalletId ? CATALOG[activeWalletId] || CATALOG.injected : null;
    return {
      hasProvider: listWallets().some((w) => w.installed),
      account,
      chainId,
      shortAddress: account ? shortAddr(account) : null,
      isGiwa: chainId === CHAIN.chainId,
      chain: CHAIN,
      walletId: activeWalletId,
      walletName: meta?.name || null,
      walletNameKo: meta?.nameKo || null,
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
    if (!provider || provider._tileBound) return;
    provider._tileBound = true;
    provider.on?.("accountsChanged", (accs) => {
      if (provider !== activeProvider && activeProvider) return;
      account = accs?.[0] || null;
      if (!account) {
        // keep provider selection
      }
      emit();
    });
    provider.on?.("chainChanged", (id) => {
      if (provider !== activeProvider && activeProvider) return;
      chainId = parseChainId(id);
      emit();
    });
    provider.on?.("disconnect", () => {
      if (provider !== activeProvider && activeProvider) return;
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

  /**
   * @param {string} [walletId] - "okx" | "metamask" | "injected"
   */
  async function connect(walletId) {
    const resolved = resolveProvider(walletId);
    if (!resolved?.provider) {
      const cat = CATALOG[walletId] || CATALOG.okx;
      const err = new Error("NO_PROVIDER");
      err.download = cat.download;
      err.walletId = walletId || null;
      throw err;
    }

    const provider = resolved.provider;
    activeProvider = provider;
    activeWalletId = resolved.id;
    localStorage.setItem(STORAGE_KEY, resolved.id);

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
    // keep activeWalletId / provider preference for reconnect
    emit();
  }

  async function silentRestore() {
    const resolved = resolveProvider(activeWalletId);
    if (!resolved?.provider) return getState();
    try {
      activeProvider = resolved.provider;
      activeWalletId = resolved.id;
      await ensureListeners(resolved.provider);
      const accounts = await resolved.provider.request({
        method: "eth_accounts",
      });
      account = accounts?.[0] || null;
      if (account) await refreshChainId(resolved.provider);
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
    getProvider,
    listWallets,
    silentRestore,
    subscribe,
    shortAddr,
    CHAIN,
    CATALOG,
  };
})();
