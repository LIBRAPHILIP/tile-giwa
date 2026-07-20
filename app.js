/**
 * TILE 타일 — Korean-first i18n + GIWA wallet + interactive demo
 */
(function () {
  "use strict";

  const I18N = window.TILE_I18N;
  const Wallet = window.TileWallet;

  const state = {
    locale: localStorage.getItem("tile-locale") || I18N.defaultLocale || "ko",
    upbitKrw: 18_500_000,
    giwaKrw: 0,
    vaultsDeposited: 0,
    selectedVault: null,
    bridgeFromUpbit: true,
  };

  const vaultDefs = [
    { id: "core", apy: 5.2, tvl: "₩18.2B", riskKey: "riskCore" },
    { id: "growth", apy: 8.4, tvl: "₩9.6B", riskKey: "riskGrowth" },
    { id: "edge", apy: 12.1, tvl: "₩4.1B", riskKey: "riskEdge" },
    { id: "boost", apy: 7.6, tvl: "₩6.8B", riskKey: "riskGrowth" },
  ];

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  function t(path) {
    const parts = path.split(".");
    let node = I18N[state.locale];
    for (const p of parts) {
      node = node?.[p];
    }
    if (node == null) {
      node = I18N.en;
      for (const p of parts) node = node?.[p];
    }
    return node ?? path;
  }

  function fmt(n) {
    const locale = state.locale === "ko" ? "ko-KR" : "en-US";
    return "₩" + Math.round(n).toLocaleString(locale);
  }

  function fmtShort(n) {
    if (n >= 1_000_000) return "₩" + (n / 1_000_000).toFixed(1) + "M";
    if (n >= 1_000) return "₩" + (n / 1_000).toFixed(0) + "K";
    return fmt(n);
  }

  function toast(msg) {
    const el = $("#toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove("show"), 2800);
  }

  function logActivity(text) {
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
    item.innerHTML = `<time>${time}</time>${text}`;
    box.prepend(item);
  }

  function applyI18n() {
    document.documentElement.lang = state.locale;
    document.title = t("meta.title");
    const meta = document.querySelector('meta[name="description"]');
    if (meta) meta.content = t("meta.description");

    $$("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      const val = t(key);
      if (typeof val === "string") el.textContent = val;
    });

    // Bridge select options
    const sel = $("#bridge-from");
    if (sel) {
      const opts = sel.querySelectorAll("option");
      if (opts[0]) opts[0].textContent = t("bridge.upbit");
      if (opts[1]) opts[1].textContent = t("bridge.giwa");
    }

    $$(".lang-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.locale === state.locale);
    });

    renderVaults();
    updateSummary();
    syncBridgeUI();
    updateWalletUI(Wallet.getState());

    // Restore dynamic statuses that are locale-bound defaults if idle
    const rampStatus = $("#ramp-status");
    if (rampStatus && !rampStatus.classList.contains("ok") && !rampStatus.classList.contains("busy")) {
      rampStatus.textContent = t("ramp.ready");
    }
  }

  function setLocale(locale) {
    if (!I18N[locale]) return;
    state.locale = locale;
    localStorage.setItem("tile-locale", locale);
    applyI18n();
    toast(t("toast.lang"));
  }

  function updateSummary() {
    $("#upbit-bal").textContent = fmt(state.upbitKrw);
    $("#giwa-bal").textContent = fmt(state.giwaKrw);
    $("#sum-upbit").textContent = fmtShort(state.upbitKrw);
    $("#sum-giwa").textContent = fmtShort(state.giwaKrw);
    $("#sum-vaults").textContent = fmtShort(state.vaultsDeposited);
    const daily =
      state.vaultsDeposited > 0
        ? (state.vaultsDeposited * ((state.selectedVault?.apy || 8) / 100)) / 365
        : 0;
    $("#sum-yield").textContent = daily > 0 ? "+" + fmt(daily) : "₩0";
  }

  function setStatus(id, text, cls) {
    const el = $(id);
    if (!el) return;
    el.textContent = text;
    el.classList.remove("ok", "busy");
    if (cls) el.classList.add(cls);
  }

  function wait(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  /* ── Canvas ambient tiles ── */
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
      tiles = Array.from({ length: 18 }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        s: 18 + Math.random() * 40,
        r: (Math.random() - 0.5) * 0.4,
        a: 0.03 + Math.random() * 0.06,
        vx: (Math.random() - 0.5) * 0.15,
        vy: (Math.random() - 0.5) * 0.1,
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
        ctx.strokeStyle = `hsla(${t.hue}, 80%, 60%, ${t.a * 1.5})`;
        ctx.lineWidth = 1;
        roundRect(ctx, -t.s / 2, -t.s / 2, t.s, t.s, 4);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      raf = requestAnimationFrame(frame);
    }

    function roundRect(c, x, y, rw, rh, rad) {
      c.beginPath();
      c.moveTo(x + rad, y);
      c.arcTo(x + rw, y, x + rw, y + rh, rad);
      c.arcTo(x + rw, y + rh, x, y + rh, rad);
      c.arcTo(x, y + rh, x, y, rad);
      c.arcTo(x, y, x + rw, y, rad);
      c.closePath();
    }

    resize();
    spawn();
    frame();
    window.addEventListener("resize", () => {
      resize();
      spawn();
    });
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      cancelAnimationFrame(raf);
      ctx.clearRect(0, 0, w, h);
    }
  }

  /* ── Wallet UI ── */
  async function updateWalletUI(snap) {
    const btn = $("#btn-wallet");
    const label = $("#wallet-label");
    const dot = $("#wallet-dot");
    const chip = $("#net-chip");
    const idle = $("#wc-idle");
    const connected = $("#wc-connected");
    const wrong = $("#wc-wrong");

    btn.classList.remove("connected", "wrong");

    if (!snap.account) {
      label.textContent = t("nav.connect");
      idle?.classList.remove("hidden");
      connected?.classList.add("hidden");
      chip.textContent = "91342";
      chip.classList.remove("wrong");
      return;
    }

    label.textContent = snap.shortAddress;
    btn.classList.add("connected");
    idle?.classList.add("hidden");
    connected?.classList.remove("hidden");
    $("#wc-addr").textContent = snap.shortAddress;

    if (!snap.isGiwa) {
      btn.classList.add("wrong");
      wrong?.classList.remove("hidden");
      chip.textContent = String(snap.chainId || "?");
      chip.classList.add("wrong");
      $("#wc-eth").textContent = "—";
    } else {
      wrong?.classList.add("hidden");
      chip.textContent = "91342";
      chip.classList.remove("wrong");
      const bal = await Wallet.getBalance(snap.account);
      $("#wc-eth").textContent =
        bal == null ? "—" : bal.toFixed(4) + " ETH";
      // explorer link
      const exp = $("#link-explorer");
      if (exp) exp.href = `${Wallet.CHAIN.blockExplorerUrls[0]}/address/${snap.account}`;
    }
  }

  async function handleConnect() {
    try {
      const label = $("#wallet-label");
      if (label) label.textContent = t("app.walletConnecting");
      const snap = await Wallet.connect();
      await updateWalletUI(snap);
      if (snap.account) {
        toast(t("toast.walletOk"));
        logActivity(
          t("activity.wallet").replace("{addr}", snap.shortAddress)
        );
      }
    } catch (e) {
      if (e?.message === "NO_PROVIDER" || e?.code === "NO_PROVIDER") {
        toast(t("toast.noWallet"));
        window.open("https://metamask.io/download/", "_blank");
      } else if (e?.code === 4001) {
        updateWalletUI(Wallet.getState());
      } else {
        console.warn(e);
        toast(t("toast.noWallet"));
        updateWalletUI(Wallet.getState());
      }
    }
  }

  /* ── Nav ── */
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
  $("#btn-disconnect")?.addEventListener("click", () => {
    Wallet.disconnect();
    updateWalletUI(Wallet.getState());
    toast(t("toast.walletDisc"));
  });
  $("#btn-switch-net")?.addEventListener("click", async () => {
    try {
      const label = $("#btn-switch-net");
      if (label) label.textContent = t("app.walletSwitching");
      await Wallet.switchOrAddGiwa();
      await updateWalletUI(Wallet.getState());
      toast(t("toast.walletOk"));
    } catch (e) {
      if (e?.code !== 4001) toast(t("toast.wrongNet"));
    } finally {
      const label = $("#btn-switch-net");
      if (label) label.textContent = t("nav.switchNet");
    }
  });

  Wallet.subscribe((snap) => updateWalletUI(snap));

  /* ── Panels ── */
  $$(".rail-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      $$(".rail-item").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      $$(".panel").forEach((p) => p.classList.remove("active"));
      $(`#panel-${btn.dataset.panel}`)?.classList.add("active");
    });
  });

  /* ── Ramp ── */
  const rampAmount = $("#ramp-amount");

  $("#ramp-max")?.addEventListener("click", () => {
    rampAmount.value = state.upbitKrw;
  });

  $$(".preset").forEach((p) => {
    p.addEventListener("click", () => {
      $$(".preset").forEach((x) => x.classList.remove("active"));
      p.classList.add("active");
      rampAmount.value = p.dataset.amt;
    });
  });

  $("#btn-ramp")?.addEventListener("click", async () => {
    const amt = Number(rampAmount.value);
    if (!amt || amt < 10_000) {
      toast(t("ramp.errMin"));
      return;
    }
    if (amt > state.upbitKrw) {
      toast(t("ramp.errBal"));
      setStatus("#ramp-status", t("ramp.errBal"), null);
      return;
    }
    const btn = $("#btn-ramp");
    btn.disabled = true;
    setStatus("#ramp-status", t("ramp.busyAuth"), "busy");
    await wait(700);
    setStatus("#ramp-status", t("ramp.busyBridge"), "busy");
    await wait(900);
    setStatus("#ramp-status", t("ramp.busySettle"), "busy");
    await wait(600);
    state.upbitKrw -= amt;
    state.giwaKrw += amt;
    updateSummary();
    setStatus("#ramp-status", t("ramp.success"), "ok");
    logActivity(t("activity.ramp").replace("{amt}", fmt(amt)));
    toast(t("toast.rampOk"));
    btn.disabled = false;
  });

  /* ── Bridge ── */
  function syncBridgeUI() {
    const from = $("#bridge-from");
    const toLabel = $("#bridge-to-label");
    if (!from || !toLabel) return;
    if (state.bridgeFromUpbit) {
      from.value = "upbit";
      toLabel.textContent = t("bridge.giwa");
    } else {
      from.value = "giwa";
      toLabel.textContent = t("bridge.upbit");
    }
    const amt = Number($("#bridge-amt").value) || 0;
    $("#bridge-preview").textContent = fmt(amt);
  }

  $("#bridge-from")?.addEventListener("change", (e) => {
    state.bridgeFromUpbit = e.target.value === "upbit";
    syncBridgeUI();
  });
  $("#bridge-amt")?.addEventListener("input", syncBridgeUI);
  $("#bridge-flip")?.addEventListener("click", () => {
    state.bridgeFromUpbit = !state.bridgeFromUpbit;
    syncBridgeUI();
  });

  $("#btn-bridge")?.addEventListener("click", async () => {
    const amt = Number($("#bridge-amt").value);
    if (!amt || amt < 1000) {
      toast(t("bridge.errAmt"));
      return;
    }
    const fromUpbit = state.bridgeFromUpbit;
    const source = fromUpbit ? state.upbitKrw : state.giwaKrw;
    if (amt > source) {
      toast(fromUpbit ? t("bridge.errUpbit") : t("bridge.errGiwa"));
      return;
    }
    const btn = $("#btn-bridge");
    btn.disabled = true;
    setStatus("#bridge-status", t("bridge.busy"), "busy");
    await wait(1000);
    if (fromUpbit) {
      state.upbitKrw -= amt;
      state.giwaKrw += amt;
      logActivity(t("activity.bridgeIn").replace("{amt}", fmt(amt)));
    } else {
      state.giwaKrw -= amt;
      state.upbitKrw += amt;
      logActivity(t("activity.bridgeOut").replace("{amt}", fmt(amt)));
    }
    updateSummary();
    setStatus("#bridge-status", t("bridge.done"), "ok");
    toast(t("toast.bridgeOk"));
    btn.disabled = false;
  });

  /* ── Earn ── */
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
          <div class="vault-desc">${desc} · ${risk}</div>
        </div>
        <div class="vault-apy">${v.apy.toFixed(1)}%</div>
        <div class="vault-tvl">${v.tvl}</div>
      `;
      btn.addEventListener("click", () => {
        state.selectedVault = { ...v, name };
        renderVaults();
        const dep = $("#btn-deposit-vault");
        dep.disabled = false;
        dep.textContent = `${t("earn.deposit")} ${name}`;
        setStatus(
          "#earn-status",
          `${name} @ ${v.apy}% APY`,
          null
        );
      });
      list.appendChild(btn);
    });
  }

  $("#btn-deposit-vault")?.addEventListener("click", async () => {
    if (!state.selectedVault) return;
    if (state.giwaKrw <= 0) {
      toast(t("earn.noBal"));
      setStatus("#earn-status", t("earn.noBal"), null);
      return;
    }
    const amt = state.giwaKrw;
    const btn = $("#btn-deposit-vault");
    btn.disabled = true;
    setStatus("#earn-status", t("earn.busy"), "busy");
    await wait(900);
    state.giwaKrw = 0;
    state.vaultsDeposited += amt;
    updateSummary();
    setStatus("#earn-status", t("earn.success"), "ok");
    logActivity(
      t("activity.vault")
        .replace("{amt}", fmt(amt))
        .replace("{name}", state.selectedVault.name)
        .replace("{apy}", state.selectedVault.apy)
    );
    toast(t("toast.vaultOk"));
    btn.disabled = false;
    btn.textContent = `${t("earn.deposit")} ${state.selectedVault.name}`;
  });

  /* ── Lend ── */
  $("#btn-supply")?.addEventListener("click", async () => {
    if (state.giwaKrw < 100_000) {
      toast(t("lend.needBal"));
      setStatus("#lend-status", t("lend.needBal"), null);
      return;
    }
    setStatus("#lend-status", t("lend.busy"), "busy");
    await wait(800);
    const amt = Math.min(state.giwaKrw, 1_000_000);
    state.giwaKrw -= amt;
    state.vaultsDeposited += amt;
    updateSummary();
    setStatus("#lend-status", t("lend.suppliedOk"), "ok");
    logActivity(t("activity.supply").replace("{amt}", fmt(amt)));
    toast(t("toast.supplyOk"));
  });

  $("#btn-borrow")?.addEventListener("click", () => {
    setStatus("#lend-status", t("lend.borrowHint"), "busy");
    toast(t("toast.borrowDemo"));
    logActivity(t("activity.borrow"));
  });

  $("#btn-structure")?.addEventListener("click", () => {
    setStatus("#structure-status", t("structure.opened"), "ok");
    toast(t("toast.structure"));
    logActivity(t("activity.structure"));
  });

  /* ── Counters ── */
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
  Wallet.silentRestore().then((snap) => updateWalletUI(snap));
})();
