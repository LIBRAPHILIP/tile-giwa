/**
 * TILE on-chain helpers — real txs on GIWA Sepolia via EIP-1193
 */
window.TileChain = (function () {
  const CHAIN = window.GIWA_CHAIN;
  const VaultArt = null; // loaded async from tile-vault.json

  const SEL = {
    deposit: "0xebe41b73", // deposit(uint8)
    withdraw: "0x2e1a7d4d", // withdraw(uint256)
    withdrawAll: "0x853828b6",
    balanceOf: "0x70a08231", // balanceOf(address)
    totalDeposits: "0x7d882097",
  };

  let artifact = null;

  function provider() {
    const p =
      (window.TileWallet && window.TileWallet.getProvider()) ||
      window.okxwallet?.ethereum ||
      window.okxwallet ||
      window.ethereum ||
      null;
    if (!p) throw new Error("NO_PROVIDER");
    return p;
  }

  function vaultKey(account) {
    return `tile-vault-${CHAIN.chainId}-${(account || "").toLowerCase()}`;
  }

  function getVaultAddress(account) {
    return localStorage.getItem(vaultKey(account)) || "";
  }

  function setVaultAddress(account, addr) {
    localStorage.setItem(vaultKey(account), addr);
  }

  async function loadArtifact() {
    if (artifact) return artifact;
    const res = await fetch("./tile-vault.json", { cache: "no-cache" });
    if (!res.ok) throw new Error("VAULT_ARTIFACT");
    artifact = await res.json();
    return artifact;
  }

  function toHex(value) {
    if (typeof value === "bigint") return "0x" + value.toString(16);
    if (typeof value === "number") return "0x" + Math.floor(value).toString(16);
    if (typeof value === "string" && value.startsWith("0x")) return value;
    return "0x" + BigInt(value).toString(16);
  }

  function pad32(hexOrNum) {
    let h =
      typeof hexOrNum === "bigint" || typeof hexOrNum === "number"
        ? BigInt(hexOrNum).toString(16)
        : String(hexOrNum).replace(/^0x/i, "");
    return h.padStart(64, "0");
  }

  function ethToWei(eth) {
    // support up to 18 decimals from string/number
    const s = String(eth).trim();
    if (!s || Number(s) < 0) throw new Error("BAD_AMOUNT");
    const [whole, frac = ""] = s.split(".");
    const fracPadded = (frac + "000000000000000000").slice(0, 18);
    return BigInt(whole || "0") * 10n ** 18n + BigInt(fracPadded || "0");
  }

  function weiToEth(wei) {
    const w = BigInt(wei);
    const whole = w / 10n ** 18n;
    const frac = (w % 10n ** 18n).toString().padStart(18, "0").replace(/0+$/, "");
    return frac ? `${whole}.${frac}` : whole.toString();
  }

  function formatEth(weiOrEth, asWei = true) {
    const eth = asWei ? Number(weiToEth(weiOrEth)) : Number(weiOrEth);
    if (!Number.isFinite(eth)) return "0";
    if (eth === 0) return "0";
    if (eth < 0.0001) return eth.toExponential(2);
    return eth.toLocaleString(undefined, { maximumFractionDigits: 6 });
  }

  function explorerTx(hash) {
    return `${CHAIN.blockExplorerUrls[0]}/tx/${hash}`;
  }

  function explorerAddress(addr) {
    return `${CHAIN.blockExplorerUrls[0]}/address/${addr}`;
  }

  async function request(method, params = []) {
    return provider().request({ method, params });
  }

  async function ensureGiwa(account) {
    if (!account) throw new Error("NO_ACCOUNT");
    const id = parseInt(await request("eth_chainId"), 16);
    if (id !== CHAIN.chainId) {
      await window.TileWallet.switchOrAddGiwa();
      const id2 = parseInt(await request("eth_chainId"), 16);
      if (id2 !== CHAIN.chainId) throw new Error("WRONG_NETWORK");
    }
  }

  async function getBalanceWei(address) {
    const hex = await request("eth_getBalance", [address, "latest"]);
    return BigInt(hex);
  }

  async function waitReceipt(txHash, { timeoutMs = 120000, intervalMs = 1200 } = {}) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const receipt = await request("eth_getTransactionReceipt", [txHash]);
      if (receipt) {
        if (receipt.status === "0x0") {
          const err = new Error("TX_REVERTED");
          err.receipt = receipt;
          err.hash = txHash;
          throw err;
        }
        return receipt;
      }
      await new Promise((r) => setTimeout(r, intervalMs));
    }
    const err = new Error("TX_TIMEOUT");
    err.hash = txHash;
    throw err;
  }

  async function sendTx(tx) {
    const hash = await request("eth_sendTransaction", [tx]);
    const receipt = await waitReceipt(hash);
    return { hash, receipt, explorer: explorerTx(hash) };
  }

  async function ethCall(to, data) {
    return request("eth_call", [{ to, data }, "latest"]);
  }

  async function deployVault(from) {
    await ensureGiwa(from);
    const art = await loadArtifact();
    if (!art.bytecode || art.bytecode === "0x") throw new Error("NO_BYTECODE");
    const result = await sendTx({
      from,
      data: art.bytecode,
      value: "0x0",
    });
    const addr = result.receipt.contractAddress;
    if (!addr) throw new Error("NO_CONTRACT_ADDRESS");
    setVaultAddress(from, addr);
    return { address: addr, ...result };
  }

  async function ensureVault(from) {
    let addr = getVaultAddress(from);
    if (addr && /^0x[a-fA-F0-9]{40}$/.test(addr)) {
      // verify code exists
      const code = await request("eth_getCode", [addr, "latest"]);
      if (code && code !== "0x" && code !== "0x0") return addr;
    }
    const deployed = await deployVault(from);
    return deployed.address;
  }

  function encodeDeposit(strategyId) {
    return SEL.deposit + pad32(strategyId);
  }

  function encodeWithdraw(amountWei) {
    return SEL.withdraw + pad32(amountWei);
  }

  function encodeBalanceOf(address) {
    return SEL.balanceOf + pad32(address.toLowerCase().replace(/^0x/, ""));
  }

  async function vaultBalanceOf(vault, user) {
    const data = encodeBalanceOf(user);
    const hex = await ethCall(vault, data);
    return BigInt(hex || "0x0");
  }

  async function vaultTotalDeposits(vault) {
    const hex = await ethCall(vault, SEL.totalDeposits);
    return BigInt(hex || "0x0");
  }

  async function deposit(from, ethAmount, strategyId = 1) {
    await ensureGiwa(from);
    const vault = await ensureVault(from);
    const value = ethToWei(ethAmount);
    if (value <= 0n) throw new Error("BAD_AMOUNT");
    const bal = await getBalanceWei(from);
    if (bal < value) throw new Error("INSUFFICIENT_ETH");
    const result = await sendTx({
      from,
      to: vault,
      value: toHex(value),
      data: encodeDeposit(strategyId),
    });
    return { vault, amountWei: value, strategyId, ...result };
  }

  async function withdraw(from, ethAmount) {
    await ensureGiwa(from);
    const vault = getVaultAddress(from);
    if (!vault) throw new Error("NO_VAULT");
    const value = ethToWei(ethAmount);
    const result = await sendTx({
      from,
      to: vault,
      data: encodeWithdraw(value),
      value: "0x0",
    });
    return { vault, amountWei: value, ...result };
  }

  async function withdrawAll(from) {
    await ensureGiwa(from);
    const vault = getVaultAddress(from);
    if (!vault) throw new Error("NO_VAULT");
    const result = await sendTx({
      from,
      to: vault,
      data: SEL.withdrawAll,
      value: "0x0",
    });
    return { vault, ...result };
  }

  /** Native ETH transfer (bridge / send demo) */
  async function transferEth(from, to, ethAmount) {
    await ensureGiwa(from);
    if (!/^0x[a-fA-F0-9]{40}$/.test(to)) throw new Error("BAD_ADDRESS");
    const value = ethToWei(ethAmount);
    if (value <= 0n) throw new Error("BAD_AMOUNT");
    const bal = await getBalanceWei(from);
    if (bal < value) throw new Error("INSUFFICIENT_ETH");
    const result = await sendTx({
      from,
      to,
      value: toHex(value),
      data: "0x",
    });
    return { amountWei: value, to, ...result };
  }

  /**
   * On-ramp "settlement" stamp: tiny self-transfer with TILE tag in data,
   * or deposit into vault with strategy 0 if amount provided.
   */
  async function settleOnRamp(from, ethAmount) {
    return deposit(from, ethAmount, 0);
  }

  return {
    SEL,
    loadArtifact,
    getVaultAddress,
    setVaultAddress,
    ensureVault,
    deployVault,
    deposit,
    withdraw,
    withdrawAll,
    transferEth,
    settleOnRamp,
    vaultBalanceOf,
    vaultTotalDeposits,
    getBalanceWei,
    ethToWei,
    weiToEth,
    formatEth,
    explorerTx,
    explorerAddress,
    ensureGiwa,
    toHex,
  };
})();
