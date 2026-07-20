const fs = require("fs");
const path = require("path");
const solc = require("solc");

const root = path.join(__dirname, "..");
const srcPath = path.join(root, "contracts", "TileVault.sol");
const source = fs.readFileSync(srcPath, "utf8");

const input = {
  language: "Solidity",
  sources: { "TileVault.sol": { content: source } },
  settings: {
    optimizer: { enabled: true, runs: 200 },
    outputSelection: {
      "*": { "*": ["abi", "evm.bytecode.object"] },
    },
  },
};

const out = JSON.parse(solc.compile(JSON.stringify(input)));
if (out.errors) {
  const fatal = out.errors.filter((e) => e.severity === "error");
  for (const e of out.errors) console.error(e.formattedMessage || e.message);
  if (fatal.length) process.exit(1);
}

const art = out.contracts["TileVault.sol"].TileVault;
const payload = {
  contractName: "TileVault",
  abi: art.abi,
  bytecode: "0x" + art.evm.bytecode.object,
  compiledAt: new Date().toISOString(),
  solc: "0.8.24",
};

const dest = path.join(root, "tile-vault.json");
fs.writeFileSync(dest, JSON.stringify(payload, null, 2));
console.log("Wrote", dest);
console.log("Bytecode length:", payload.bytecode.length);
console.log("ABI functions:", art.abi.filter((x) => x.type === "function").map((x) => x.name).join(", "));
