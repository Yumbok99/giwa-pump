# GIWA PUMP

Token launchpad for **GIWA Sepolia (chain ID 91342)** using **@ammora-protocol/sdk 0.4.4 (exact)** + viem.
Docs followed: https://docs.ammora.org/#launchpad-builder and the SDK's pinned deployment catalog
(`giwaSepoliaHardenedLaunchDeployment`).

## Fee finding (preferred owner fee 1.5%)

**Unsupported as a preset.** SDK 0.4.4, its bundled docs, and the pinned catalog expose no owner-fee
preset list and no 1.5% owner-fee parameter. Launch trading fee is fixed inside the approved
registered config (`cliffFeeBps`, fee scheduler, `creatorShareOfNonProtocolBps`); protocol share is
20% of trading fee and pool-creation fee splits 10% protocol / 90% partner
(`previewAmmoraPoolCreationFeeDistribution`).

Therefore the app **never silently applies 1.5%**. The operator enters an approved `configId`,
clicks *Load config & show supported fees*, reviews that config's actual fee terms, and either
accepts them or enters a different approved config. No config is invented/hard-coded.

## Local setup

```bash
cd giwa-pump
npm install --save-exact @ammora-protocol/sdk@0.4.4   # already pinned in package.json
npm install
npm run dev        # http://localhost:5173
npm run build      # typecheck + production build
```

## Testnet walkthrough

1. Install an injected wallet (e.g. MetaMask), get GIWA Sepolia test ETH from https://faucet.giwa.io
2. Open the app, **Connect wallet** — it requests/switches to chain **91342**.
3. **Create:** enter an operator-approved `configId` → *Load config & show supported fees* →
   verify cliff fee %, creator share, pool-creation fee → fill name/symbol/metadata →
   *Preview create transaction* (uses `buildCreateAmmoraV4Launch`) → review plan/fees →
   only then **Confirm & sign**.
4. Copy the curve address from the launch receipt/explorer.
5. **Buy/Sell:** paste curve address, enter amount → *Quote + preview BUY/SELL*
   (`AmmoraV4LaunchCurveClient.quoteExactInput` + `planSwapExactInput`, with
   `classifyAmmoraV4ExactInputFill` for graduation-boundary partial fills). Review expected out,
   minimum out, fee and any ERC-20 approval requirement before confirming. If approval is
   required, approve the exact amount as a separate confirmed step first.
6. **Graduation:** *Check migration progress* (`getMigrationProgressAtBlock`) → when ready,
   *Preview migrate transaction* (`planMigrate`) → review → confirm.

Every transaction stays in preview until the user explicitly presses **Confirm & sign in wallet**.
Testnet only — never use real funds/keys.
