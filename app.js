/**
 * TILE 타일 — Korean-first UI + real GIWA Sepolia transactions
 */
(function () {
  "use strict";

  const I18N = window.TILE_I18N;
  const Wallet = window.TileWallet;
  const Chain = window.TileChain;

  const state = {
    locale: localStorage.getItem("tile-locale") || I18N.defaultLocale || "ko",
    selectedVault: null,
    selectedStructure: null,
    walletEthWei: 0n,
    vaultEthWei: 0n,
    vaultAddress: "",
  };

  const vaultDefs = [
    { id: "core", strategyId: 1, apy: 5.2, riskKey: "riskCore" },
    { id: "growth", strategyId: 2, apy: 8.4, riskKey: "riskGrowth" },
    { id: "edge", strategyId: 3, apy: 12.1, riskKey: "riskEdge" },
    { id: "boost", strategyId: 4, apy: 7.6, riskKey: "riskGrowth" },
  ];

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  function t(path) {
    const parts = path.split(".");
    let node = I18N[state.locale];
    for (const p of parts) node = node?.[p];
    if (node == null) {
      node = I18N.en;
      for (const p of parts) node = node?.[p];
    }
    return node ?? path;
  }

  function toast(msg) {
    const el = $("#toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove("show"), 3200);
  }

  function logActivity(html) {
    const box = $("#activity");
    const empty = box.querySelector(".activity-empty");
    if (empty) empty.remove();
    const item = document.createElement("div");
    item.className = "activity-item";
    const time = new Date().toLocaleTimeString(state.locale === "ko" ? "ko-KR" : "en-US", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    item.innerHTML = `<time>${time}</time>${html}`;
    box.prepend(item);
  }

  function logTx(label, hash) {
    const url = Chain.explorerTx(hash);
    logActivity(
      `${label} <a class="tx-link" href="${url}" target="_blank" rel="noopener">${hash.slice(0, 10)}…</a>`
    );
  }

  function setStatus(id, text, cls) {
    const el = $(id);
    if (!el) return;
    el.textContent = text;
    el.classList.remove("ok", "busy", "err");
    if (cls) el.classList.add(cls);
  }

  function setStatusHtml(id, html, cls) {
    const el = $(id);
    if (!el) return;
    el.innerHTML = html;
    el.classList.remove("ok", "busy", "err");
    if (cls) el.classList.add(cls);
  }

  function errMsg(e) {
    if (!e) return t("err.unknown");
    if (e.code === 4001) return t("err.rejected");
    const m = e.message || String(e);
    if (m === "NO_PROVIDER") return t("err.noWallet");
    if (m === "NO_ACCOUNT") return t("err.noAccount");
    if (m === "WRONG_NETWORK") return t("err.wrongNet");
    if (m === "INSUFFICIENT_ETH") return t("err.insufficient");
    if (m === "BAD_AMOUNT") return t("err.badAmount");
    if (m === "BAD_ADDRESS") return t("err.badAddress");
    if (m === "NO_VAULT") return t("err.noVault");
    if (m === "TX_REVERTED") return t("err.reverted");
    if (m === "TX_TIMEOUT") return t("err.timeout");
    return m.slice(0, 120);
  }

  async function requireAccount() {
    let snap = Wallet.getState();
    if (!snap.account) {
      openWalletModal();
      throw new Error("NO_ACCOUNT");
    }
    if (!snap.isGiwa) {
      await Wallet.switchOrAddGiwa();
      snap = Wallet.getState();
      if (!snap.isGiwa) throw new Error("WRONG_NETWORK");
    }
    return snap.account;
  }

  async function refreshBalances() {
    const snap = Wallet.getState();
    const account = snap.account;
    if (!account || !snap.isGiwa) {
      state.walletEthWei = 0n;
      state.vaultEthWei = 0n;
      state.vaultAddress = account ? Chain.getVaultAddress(account) : "";
      paintBalances();
      return;
    }
    try {
      state.walletEthWei = (await Chain.getBalanceWei(account)) || 0n;
    } catch {
      state.walletEthWei = 0n;
    }
    state.vaultAddress = Chain.getVaultAddress(account);
    if (state.vaultAddress) {
      try {
        state.vaultEthWei = await Chain.vaultBalanceOf(state.vaultAddress, account);
      } catch {
        state.vaultEthWei = 0n;
      }
    } else {
      state.vaultEthWei = 0n;
    }
    paintBalances();
  }

  function paintBalances() {
    const w = Chain.formatEth(state.walletEthWei) + " ETH";
    const v = Chain.formatEth(state.vaultEthWei) + " ETH";
    const set = (id, val) => {
      const el = $(id);
      if (el) el.textContent = val;
    };
    set("wallet-eth-bal", Wallet.getState().account ? w : "—");
    set("vault-eth-bal", state.vaultAddress ? v : "—");
    set("sum-wallet", Wallet.getState().account ? w : "—");
    set("sum-vaults", state.vaultAddress ? v : "—");
    set(
      "vault-addr-label",
      state.vaultAddress ? Wallet.shortAddr(state.vaultAddress) : t("ramp.noVault")
    );
    const sumAddr = $("#sum-vault-addr");
    if (sumAddr) {
      if (state.vaultAddress) {
        sumAddr.innerHTML = `<a class="tx-link" href="${Chain.explorerAddress(state.vaultAddress)}" target="_blank" rel="noopener">${Wallet.shortAddr(state.vaultAddress)}</a>`;
      } else {
        sumAddr.textContent = "—";
      }
    }
    const net = $("#sum-network");
    if (net) {
      const s = Wallet.getState();
      net.textContent = s.isGiwa ? "GIWA Sepolia ✓" : s.account ? t("err.wrongNet") : "—";
    }

    // Portfolio allocation bar
    const total = state.walletEthWei + state.vaultEthWei;
    let wp = 50;
    let vp = 50;
    if (total > 0n) {
      wp = Number((state.walletEthWei * 100n) / total);
      vp = 100 - wp;
    }
    const aw = $("#alloc-wallet");
    const av = $("#alloc-vault");
    if (aw) aw.style.width = wp + "%";
    if (av) av.style.width = vp + "%";
  }

  function applyI18n() {
    document.documentElement.lang = state.locale;
    document.title = t("meta.title");
    const meta = document.querySelector('meta[name="description"]');
    if (meta) meta.content = t("meta.description");

    $$("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      // skip dynamic status lines if busy/ok
      if (el.classList.contains("panel-foot") && (el.classList.contains("busy") || el.classList.contains("ok") || el.classList.contains("err"))) {
        return;
      }
      const val = t(key);
      if (typeof val === "string") el.textContent = val;
    });

    $$("[data-i18n-placeholder]").forEach((el) => {
      const key = el.getAttribute("data-i18n-placeholder");
      const val = t(key);
      if (typeof val === "string") el.placeholder = val;
    });

    $$(".lang-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.locale === state.locale);
    });

    renderVaults();
    paintBalances();
    refreshWalletBadges();
    updateWalletUI(Wallet.getState());
  }

  function setLocale(locale) {
    if (!I18N[locale]) return;
    state.locale = locale;
    localStorage.setItem("tile-locale", locale);
    applyI18n();
    toast(t("toast.lang"));
  }

  /* ── Wallet UI ── */
  function refreshWalletBadges() {
    const list = Wallet.listWallets();
    const byId = Object.fromEntries(list.map((w) => [w.id, w]));
    $$("[data-wallet-status]").forEach((el) => {
      const id = el.getAttribute("data-wallet-status");
      const w = byId[id];
      if (w?.installed) {
        el.textContent = t("wallet.detected");
        el.classList.add("on");
        el.classList.remove("off");
      } else {
        el.textContent = t("wallet.install");
        el.classList.add("off");
        el.classList.remove("on");
      }
    });
  }

  function openWalletModal() {
    refreshWalletBadges();
    $("#wallet-modal")?.classList.remove("hidden");
  }

  function closeWalletModal() {
    $("#wallet-modal")?.classList.add("hidden");
  }

  async function updateWalletUI(snap) {
    const btn = $("#btn-wallet");
    const label = $("#wallet-label");
    const chip = $("#net-chip");
    const idle = $("#wc-idle");
    const connected = $("#wc-connected");
    const wrong = $("#wc-wrong");

    btn?.classList.remove("connected", "wrong");
    refreshWalletBadges();

    if (!snap.account) {
      if (label) label.textContent = t("nav.connect");
      idle?.classList.remove("hidden");
      connected?.classList.add("hidden");
      if (chip) {
        chip.textContent = "91342";
        chip.classList.remove("wrong");
      }
      await refreshBalances();
      return;
    }

    const wName =
      state.locale === "ko"
        ? snap.walletNameKo || snap.walletName || ""
        : snap.walletName || "";
    if (label) label.textContent = snap.shortAddress;
    btn?.classList.add("connected");
    idle?.classList.add("hidden");
    connected?.classList.remove("hidden");
    const addrEl = $("#wc-addr");
    if (addrEl) {
      addrEl.textContent = wName
        ? `${snap.shortAddress} · ${wName}`
        : snap.shortAddress;
    }

    if (!snap.isGiwa) {
      btn?.classList.add("wrong");
      wrong?.classList.remove("hidden");
      if (chip) {
        chip.textContent = String(snap.chainId || "?");
        chip.classList.add("wrong");
      }
      const ethEl = $("#wc-eth");
      if (ethEl) ethEl.textContent = "—";
    } else {
      wrong?.classList.add("hidden");
      if (chip) {
        chip.textContent = "91342";
        chip.classList.remove("wrong");
      }
      const bal = await Wallet.getBalance(snap.account);
      const ethEl = $("#wc-eth");
      if (ethEl) ethEl.textContent = bal == null ? "—" : bal.toFixed(6) + " ETH";
      const exp = $("#link-explorer");
      if (exp) exp.href = Chain.explorerAddress(snap.account);
    }
    await refreshBalances();
  }

  /** Open picker if not already connected; nav reconnect uses same modal */
  function handleConnect() {
    const snap = Wallet.getState();
    if (snap.account) {
      // already connected — show modal to switch wallet
      openWalletModal();
      return;
    }
    openWalletModal();
  }

  async function connectWith(walletId) {
    try {
      const label = $("#wallet-label");
      if (label) label.textContent = t("app.walletConnecting");
      closeWalletModal();
      const snap = await Wallet.connect(walletId);
      await updateWalletUI(snap);
      if (snap.account) {
        const name =
          state.locale === "ko"
            ? snap.walletNameKo || snap.walletName
            : snap.walletName;
        toast(
          name
            ? `${t("toast.walletOk")} · ${name}`
            : t("toast.walletOk")
        );
      }
    } catch (e) {
      if (e?.message === "NO_PROVIDER") {
        toast(t("toast.noWallet"));
        const dl =
          e.download ||
          (walletId === "okx"
            ? "https://www.okx.com/download"
            : "https://metamask.io/download/");
        window.open(dl, "_blank");
      } else if (e?.code !== 4001) {
        toast(errMsg(e));
      }
      await updateWalletUI(Wallet.getState());
    }
  }

  /* ── Vault list ── */
  function renderVaults() {
    const list = $("#vault-list");
    if (!list) return;
    list.innerHTML = "";
    vaultDefs.forEach((v) => {
      const meta = t(`vaults.${v.id}`);
      const name = meta?.name || v.id;
      const desc = meta?.desc || "";
      const risk = t(`vaults.${v.riskKey}`);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className =
        "vault" + (state.selectedVault?.id === v.id ? " selected" : "");
      btn.innerHTML = `
        <div>
          <div class="vault-name">${name}</div>
          <div class="vault-desc">${desc} · ${risk} · id ${v.strategyId}</div>
        </div>
        <div class="vault-apy">${v.apy.toFixed(1)}%</div>
        <div class="vault-tvl">ETH</div>
      `;
      btn.addEventListener("click", () => {
        state.selectedVault = { ...v, name };
        renderVaults();
        const dep = $("#btn-deposit-vault");
        dep.disabled = false;
        dep.textContent = `${t("earn.deposit")} ${name}`;
        setStatus("#earn-status", `${name} · strategyId ${v.strategyId}`, null);
      });
      list.appendChild(btn);
    });
  }

  /* ── On-chain actions ── */
  $("#btn-deploy-vault")?.addEventListener("click", async () => {
    try {
      setStatus("#ramp-status", t("ramp.deploying"), "busy");
      const account = await requireAccount();
      const res = await Chain.deployVault(account);
      state.vaultAddress = res.address;
      setStatusHtml(
        "#ramp-status",
        `${t("ramp.deployed")} <a class="tx-link" href="${res.explorer}" target="_blank" rel="noopener">${res.hash.slice(0, 12)}…</a>`,
        "ok"
      );
      logTx(t("activity.deploy"), res.hash);
      toast(t("toast.deployed"));
      await refreshBalances();
    } catch (e) {
      setStatus("#ramp-status", errMsg(e), "err");
      toast(errMsg(e));
    }
  });

  $("#ramp-max")?.addEventListener("click", () => {
    // leave some ETH for gas
    const wei = state.walletEthWei > Chain.ethToWei("0.0002")
      ? state.walletEthWei - Chain.ethToWei("0.0002")
      : 0n;
    $("#ramp-amount").value = Chain.weiToEth(wei);
  });

  $$(".preset").forEach((p) => {
    p.addEventListener("click", () => {
      $$(".preset").forEach((x) => x.classList.remove("active"));
      p.classList.add("active");
      if (p.dataset.eth) $("#ramp-amount").value = p.dataset.eth;
    });
  });

  $("#btn-ramp")?.addEventListener("click", async () => {
    const amount = $("#ramp-amount").value;
    try {
      setStatus("#ramp-status", t("ramp.busy"), "busy");
      const account = await requireAccount();
      const res = await Chain.settleOnRamp(account, amount);
      state.vaultAddress = res.vault;
      setStatusHtml(
        "#ramp-status",
        `${t("ramp.success")} <a class="tx-link" href="${res.explorer}" target="_blank" rel="noopener">${res.hash.slice(0, 12)}…</a>`,
        "ok"
      );
      logTx(t("activity.settle"), res.hash);
      toast(t("toast.txOk"));
      await refreshBalances();
    } catch (e) {
      setStatus("#ramp-status", errMsg(e), "err");
      toast(errMsg(e));
    }
  });

  $("#bridge-self")?.addEventListener("click", () => {
    const a = Wallet.getState().account;
    if (a) $("#bridge-to").value = a;
  });

  $("#btn-bridge")?.addEventListener("click", async () => {
    const to = ($("#bridge-to").value || "").trim();
    const amount = $("#bridge-amt").value;
    try {
      setStatus("#bridge-status", t("bridge.busy"), "busy");
      const account = await requireAccount();
      const res = await Chain.transferEth(account, to, amount);
      setStatusHtml(
        "#bridge-status",
        `${t("bridge.done")} <a class="tx-link" href="${res.explorer}" target="_blank" rel="noopener">${res.hash.slice(0, 12)}…</a>`,
        "ok"
      );
      logTx(t("activity.transfer"), res.hash);
      toast(t("toast.txOk"));
      await refreshBalances();
    } catch (e) {
      setStatus("#bridge-status", errMsg(e), "err");
      toast(errMsg(e));
    }
  });

  $("#btn-deposit-vault")?.addEventListener("click", async () => {
    if (!state.selectedVault) return;
    const amount = $("#earn-amount").value;
    try {
      setStatus("#earn-status", t("earn.busy"), "busy");
      const account = await requireAccount();
      const res = await Chain.deposit(
        account,
        amount,
        state.selectedVault.strategyId
      );
      state.vaultAddress = res.vault;
      setStatusHtml(
        "#earn-status",
        `${t("earn.success")} <a class="tx-link" href="${res.explorer}" target="_blank" rel="noopener">${res.hash.slice(0, 12)}…</a>`,
        "ok"
      );
      logTx(`${t("activity.deposit")} ${state.selectedVault.name}`, res.hash);
      toast(t("toast.txOk"));
      await refreshBalances();
    } catch (e) {
      setStatus("#earn-status", errMsg(e), "err");
      toast(errMsg(e));
    }
  });

  $("#btn-withdraw-vault")?.addEventListener("click", async () => {
    try {
      setStatus("#earn-status", t("earn.withdrawBusy"), "busy");
      const account = await requireAccount();
      if (!Chain.getVaultAddress(account)) throw new Error("NO_VAULT");
      const res = await Chain.withdrawAll(account);
      setStatusHtml(
        "#earn-status",
        `${t("earn.withdrawOk")} <a class="tx-link" href="${res.explorer}" target="_blank" rel="noopener">${res.hash.slice(0, 12)}…</a>`,
        "ok"
      );
      logTx(t("activity.withdraw"), res.hash);
      toast(t("toast.txOk"));
      await refreshBalances();
    } catch (e) {
      setStatus("#earn-status", errMsg(e), "err");
      toast(errMsg(e));
    }
  });

  $("#btn-supply")?.addEventListener("click", async () => {
    const amount = $("#lend-amount").value;
    try {
      setStatus("#lend-status", t("lend.busy"), "busy");
      const account = await requireAccount();
      const res = await Chain.deposit(account, amount, 5);
      state.vaultAddress = res.vault;
      setStatusHtml(
        "#lend-status",
        `${t("lend.suppliedOk")} <a class="tx-link" href="${res.explorer}" target="_blank" rel="noopener">${res.hash.slice(0, 12)}…</a>`,
        "ok"
      );
      logTx(t("activity.lend"), res.hash);
      toast(t("toast.txOk"));
      await refreshBalances();
    } catch (e) {
      setStatus("#lend-status", errMsg(e), "err");
      toast(errMsg(e));
    }
  });

  $("#btn-borrow")?.addEventListener("click", async () => {
    try {
      setStatus("#lend-status", t("lend.withdrawBusy"), "busy");
      const account = await requireAccount();
      const res = await Chain.withdrawAll(account);
      setStatusHtml(
        "#lend-status",
        `${t("lend.withdrawOk")} <a class="tx-link" href="${res.explorer}" target="_blank" rel="noopener">${res.hash.slice(0, 12)}…</a>`,
        "ok"
      );
      logTx(t("activity.withdraw"), res.hash);
      toast(t("toast.txOk"));
      await refreshBalances();
    } catch (e) {
      setStatus("#lend-status", errMsg(e), "err");
      toast(errMsg(e));
    }
  });

  $$(".product-card.selectable").forEach((card) => {
    card.addEventListener("click", () => {
      $$(".product-card.selectable").forEach((c) => c.classList.remove("selected"));
      card.classList.add("selected");
      state.selectedStructure = Number(card.dataset.strategy);
      setStatus(
        "#structure-status",
        `${t("structure.selected")} strategyId ${state.selectedStructure}`,
        null
      );
    });
  });

  $("#btn-structure")?.addEventListener("click", async () => {
    if (!state.selectedStructure) {
      toast(t("structure.pick"));
      return;
    }
    const amount = $("#structure-amount").value;
    try {
      setStatus("#structure-status", t("structure.busy"), "busy");
      const account = await requireAccount();
      const res = await Chain.deposit(account, amount, state.selectedStructure);
      state.vaultAddress = res.vault;
      setStatusHtml(
        "#structure-status",
        `${t("structure.opened")} <a class="tx-link" href="${res.explorer}" target="_blank" rel="noopener">${res.hash.slice(0, 12)}…</a>`,
        "ok"
      );
      logTx(t("activity.structure"), res.hash);
      toast(t("toast.txOk"));
      await refreshBalances();
    } catch (e) {
      setStatus("#structure-status", errMsg(e), "err");
      toast(errMsg(e));
    }
  });

  /* ── Open app panel helper ── */
  function openPanel(panel) {
    $$(".rail-item").forEach((b) => {
      b.classList.toggle("active", b.dataset.panel === panel);
    });
    $$(".panel").forEach((p) => p.classList.remove("active"));
    $(`#panel-${panel}`)?.classList.add("active");
    $("#app")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  /* ── Command palette ── */
  let cmdIndex = 0;
  let cmdItems = [];

  function cmdCommands() {
    return [
      { id: "settle", label: t("cmd.settle"), run: () => openPanel("ramp") },
      { id: "send", label: t("cmd.send"), run: () => openPanel("bridge") },
      { id: "earn", label: t("cmd.earn"), run: () => openPanel("earn") },
      { id: "connect", label: t("cmd.connect"), run: () => openWalletModal() },
      {
        id: "faucet",
        label: t("cmd.faucet"),
        run: () => window.open("https://faucet.giwa.io/", "_blank"),
      },
      {
        id: "explorer",
        label: t("cmd.explorer"),
        run: () => window.open("https://sepolia-explorer.giwa.io", "_blank"),
      },
      {
        id: "docs",
        label: t("cmd.docs"),
        run: () => window.open("https://docs.giwa.io/", "_blank"),
      },
    ];
  }

  function renderCmdList(filter = "") {
    const q = filter.trim().toLowerCase();
    cmdItems = cmdCommands().filter(
      (c) => !q || c.label.toLowerCase().includes(q) || c.id.includes(q)
    );
    cmdIndex = 0;
    const list = $("#cmd-list");
    if (!list) return;
    list.innerHTML = cmdItems
      .map(
        (c, i) =>
          `<li class="${i === 0 ? "active" : ""}" data-cmd-i="${i}"><span>${c.label}</span><kbd>${c.id}</kbd></li>`
      )
      .join("");
  }

  function openCmd() {
    renderCmdList("");
    $("#cmd-modal")?.classList.remove("hidden");
    const input = $("#cmd-input");
    if (input) {
      input.value = "";
      setTimeout(() => input.focus(), 30);
    }
  }

  function closeCmd() {
    $("#cmd-modal")?.classList.add("hidden");
  }

  function runCmd(i) {
    const item = cmdItems[i];
    if (!item) return;
    closeCmd();
    item.run();
  }

  /* ── Live network pulse (public RPC) ── */
  async function pulseNetwork() {
    const rpc = Wallet.CHAIN.rpcUrls[0];
    const t0 = performance.now();
    try {
      const res = await fetch(rpc, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "eth_blockNumber",
          params: [],
        }),
      });
      const json = await res.json();
      const ms = Math.round(performance.now() - t0);
      const block = parseInt(json.result, 16);
      const bEl = $("#net-block");
      const lEl = $("#net-latency");
      if (bEl) bEl.textContent = "#" + block.toLocaleString();
      if (lEl) lEl.textContent = ms + "ms";
    } catch {
      const lEl = $("#net-latency");
      if (lEl) lEl.textContent = "err";
    }
    try {
      const res = await fetch(rpc, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 2,
          method: "eth_gasPrice",
          params: [],
        }),
      });
      const json = await res.json();
      const gwei = Number(BigInt(json.result)) / 1e9;
      const gEl = $("#net-gas");
      if (gEl) gEl.textContent = gwei < 0.01 ? "<0.01 gwei" : gwei.toFixed(3) + " gwei";
    } catch {
      /* ignore */
    }
  }

  function updateScrollProgress() {
    const el = $("#scroll-progress");
    if (!el) return;
    const h = document.documentElement;
    const max = h.scrollHeight - h.clientHeight;
    const p = max > 0 ? (h.scrollTop / max) * 100 : 0;
    el.style.width = p + "%";
  }

  /* ── Nav / lang / wallet ── */
  $("#nav-burger")?.addEventListener("click", () => {
    $(".nav").classList.toggle("open");
  });

  $$("[data-scroll]").forEach((btn) => {
    btn.addEventListener("click", () => {
      $(btn.getAttribute("data-scroll"))?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
      $(".nav")?.classList.remove("open");
    });
  });

  $$(".lang-btn").forEach((b) => {
    b.addEventListener("click", () => setLocale(b.dataset.locale));
  });

  $("#btn-wallet")?.addEventListener("click", handleConnect);
  $("#btn-wallet-main")?.addEventListener("click", handleConnect);
  $("#dock-wallet")?.addEventListener("click", handleConnect);
  $("#btn-cmd")?.addEventListener("click", openCmd);
  $("#btn-hero-cmd")?.addEventListener("click", openCmd);
  $("#dock-cmd")?.addEventListener("click", openCmd);
  $("#cmd-modal")?.addEventListener("click", (e) => {
    if (e.target === $("#cmd-modal")) closeCmd();
  });
  $("#cmd-input")?.addEventListener("input", (e) => renderCmdList(e.target.value));
  $("#cmd-list")?.addEventListener("click", (e) => {
    const li = e.target.closest("[data-cmd-i]");
    if (!li) return;
    runCmd(Number(li.getAttribute("data-cmd-i")));
  });
  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if ($("#cmd-modal")?.classList.contains("hidden")) openCmd();
      else closeCmd();
      return;
    }
    if (e.key === "Escape") {
      closeCmd();
      closeWalletModal();
      return;
    }
    if ($("#cmd-modal")?.classList.contains("hidden")) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      cmdIndex = Math.min(cmdItems.length - 1, cmdIndex + 1);
      $$("#cmd-list li").forEach((li, i) => li.classList.toggle("active", i === cmdIndex));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      cmdIndex = Math.max(0, cmdIndex - 1);
      $$("#cmd-list li").forEach((li, i) => li.classList.toggle("active", i === cmdIndex));
    } else if (e.key === "Enter") {
      e.preventDefault();
      runCmd(cmdIndex);
    }
  });

  $("#wallet-modal-close")?.addEventListener("click", closeWalletModal);
  $("#wallet-modal")?.addEventListener("click", (e) => {
    if (e.target === $("#wallet-modal")) closeWalletModal();
  });
  document.addEventListener("click", (e) => {
    const opt = e.target.closest?.("[data-wallet]");
    if (!opt) return;
    const id = opt.getAttribute("data-wallet");
    if (id) connectWith(id);
  });
  $("#btn-disconnect")?.addEventListener("click", () => {
    Wallet.disconnect();
    updateWalletUI(Wallet.getState());
    toast(t("toast.walletDisc"));
  });
  $("#btn-copy-addr")?.addEventListener("click", async () => {
    const a = Wallet.getState().account;
    if (!a) return;
    try {
      await navigator.clipboard.writeText(a);
      toast(t("wallet.copied"));
    } catch {
      toast(a);
    }
  });
  $("#btn-switch-net")?.addEventListener("click", async () => {
    try {
      await Wallet.switchOrAddGiwa();
      await updateWalletUI(Wallet.getState());
      toast(t("toast.walletOk"));
    } catch (e) {
      if (e?.code !== 4001) toast(errMsg(e));
    }
  });

  Wallet.subscribe((snap) => updateWalletUI(snap));
  window.addEventListener("scroll", updateScrollProgress, { passive: true });

  $$(".rail-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      openPanel(btn.dataset.panel);
    });
  });

  /* ── Canvas ambient ── */
  function initCanvas() {
    const canvas = $("#tile-canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    let w, h, tiles = [], raf;

    function resize() {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
    }
    function spawn() {
      tiles = Array.from({ length: 16 }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        s: 16 + Math.random() * 36,
        r: (Math.random() - 0.5) * 0.4,
        a: 0.03 + Math.random() * 0.05,
        vx: (Math.random() - 0.5) * 0.12,
        vy: (Math.random() - 0.5) * 0.08,
        hue: Math.random() > 0.5 ? 18 : 160,
      }));
    }
    function frame() {
      ctx.clearRect(0, 0, w, h);
      for (const t of tiles) {
        t.x += t.vx;
        t.y += t.vy;
        t.r += 0.001;
        if (t.x < -50) t.x = w + 50;
        if (t.x > w + 50) t.x = -50;
        if (t.y < -50) t.y = h + 50;
        if (t.y > h + 50) t.y = -50;
        ctx.save();
        ctx.translate(t.x, t.y);
        ctx.rotate(t.r);
        ctx.fillStyle = `hsla(${t.hue}, 80%, 55%, ${t.a})`;
        ctx.strokeStyle = `hsla(${t.hue}, 80%, 60%, ${t.a * 1.4})`;
        const s = t.s;
        const r = 4;
        const x = -s / 2;
        const y = -s / 2;
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + s, y, x + s, y + s, r);
        ctx.arcTo(x + s, y + s, x, y + s, r);
        ctx.arcTo(x, y + s, x, y, r);
        ctx.arcTo(x, y, x + s, y, r);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      raf = requestAnimationFrame(frame);
    }
    resize();
    spawn();
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      frame();
    }
    window.addEventListener("resize", () => {
      resize();
      spawn();
    });
  }

  function animateCounters() {
    $$("[data-count]").forEach((el) => {
      const target = parseFloat(el.dataset.count);
      const isFloat = String(el.dataset.count).includes(".");
      const duration = 1100;
      const start = performance.now();
      function frame(now) {
        const p = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - p, 3);
        const val = target * eased;
        el.textContent = isFloat ? val.toFixed(1) : Math.round(val).toString();
        if (p < 1) requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    });
  }

  /* ── Init ── */
  applyI18n();
  animateCounters();
  initCanvas();
  updateScrollProgress();
  pulseNetwork();
  setInterval(pulseNetwork, 12000);
  Chain.loadArtifact().catch(() => {
    console.warn("tile-vault.json missing — deploy will fail until artifact is served");
  });
  Wallet.silentRestore().then((snap) => updateWalletUI(snap));

  // refresh balances periodically when connected
  setInterval(() => {
    if (Wallet.getState().account) refreshBalances();
  }, 15000);
})();
