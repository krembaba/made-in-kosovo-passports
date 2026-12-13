# Made in Kosovo · product passports

Proof of concept for the BlockJump Open Innovation Challenges (Kutia × Compellio), **Challenge 2: Digital Product Passports**.

Small Kosovo producers (honey, ajvar, rakia, wine, filigree) create a digital passport for each batch: origin,
ingredients or materials, production date and certificates. Every passport, and every later update, is registered as a
**TAR (Tokenised Asset Record) through the Compellio Registry API**. The product carries a QR code. A buyer scans it,
and the public page checks the passport against the checksum stored on-chain: ✓ when the data is unchanged, ✗ when it
was altered. Updates are new TAR versions, so the full history stays visible and verifiable.

## How it works

```
Producer UI ──► API (Fastify) ──► one-at-a-time queue ──► Compellio Registry ──► TAR contract (one per passport)
 /producer       stores the exact      POST = new TAR (v1)      hashes the body,        getChecksum(version - 1)
                 JSON it registered    PUT  = next version      writes it on-chain             ▲
                                                                                              │ own RPC, not our API
Buyer's phone ──► /p/<id> ──► gets the passport JSON from the API, hashes it itself (JCS + SHA-256)
                              and compares with the checksum it reads from the chain
```

- **The Registry hashes the raw request body**, so the API always sends `canonicalJson(record)` (RFC 8785 JCS) and stores
  that exact string. Then `sha256(JCS(data))` = Registry checksum = on-chain `getChecksum(version - 1)`.
- **The API never says "verified".** The public page computes the hash in the browser and reads the checksum from the TAR
  contract with viem, through the RPC configured in `VITE_RPC_URL_<chainId>`.
- **One registration at a time.** The Registry is not safe for parallel writes, so every create and update runs through a
  single queue in the API, including the seed script, which goes through the API too.
- **Every write is checked on-chain.** The Registry answers `201` even when the on-chain update failed, so the API waits
  for the new version on the contract and compares its checksum before it saves anything.

Details and evidence: [`docs/registry-notes.md`](docs/registry-notes.md) (spike findings, `pnpm spike` runs 36 checks
against the real Registry).

## Run it locally

Prerequisites: **Node 22 or 24 LTS**, **pnpm 10** (`npm i -g pnpm@10`; it must be on PATH), **Docker**.

```sh
pnpm registry              # Compellio Registry + local test chain (anvil, chain 31337), in Docker
pnpm i
cp .env.example .env       # the defaults work for the local chain
pnpm dev                   # API on :3000, web app on :5173
```

In a second terminal, add demo batches (real registrations, ~20 s; safe to run again):

```sh
pnpm seed
```

Open <http://localhost:5173/producer>. The API registers our Product Passport TAR Profile the first time it starts
on a chain (three contract deployments, about 10 s), then every passport uses it as `@context`.

> `better-sqlite3` ships prebuilt binaries for current Node LTS versions. On other Node versions it compiles from source and
> needs C++ build tools.

## Demo walkthrough

1. **Create a batch.** `/producer` → pick a producer → **New batch** → fill in product, batch, ingredients → **Create
   passport**. The API registers TAR version 1 (~5 s) and the batch page shows the QR code (downloadable PNG for the label).
2. **Scan it.** The QR code opens `/p/<id>` on the phone: ✓ Verified, with the version history.
3. **Tamper.** `pnpm tamper <passportId>` edits a stored version in our database. The page shows ✗ for that version.
4. **Update.** Batch page → **Add certificate** → **Register version 2**. The page shows both versions, both verified.

### Phone demo on the local chain

The phone must reach both the web app and the chain RPC. With the phone on the same Wi-Fi, set the laptop's LAN IP in `.env`:

```sh
PUBLIC_BASE_URL=http://192.168.1.20:5173     # goes into the QR code
VITE_RPC_URL_31337=http://192.168.1.20:8545  # the page reads the chain directly (anvil allows CORS)
```

Restart `pnpm dev`. Vite already listens on the LAN. If the phone can't connect, allow ports 5173 and 8545 in the
laptop's firewall. On the testnet the page uses the public Shadownet RPC instead, so only the web app has to be reachable.

## Testnet (Etherlink Shadownet)

We run our own Registry container that writes to Shadownet (chain `127823`) with our own wallet. Never mainnet.

1. Create a **new wallet only for this challenge** and fund it at <https://shadownet.faucet.etherlink.com>.
2. In `.env`: put its key in `DCAP_PRIVATE_KEY`, then switch `CHAIN_ID`, `RPC_URL` and `DATABASE_PATH` to the
   commented Shadownet values (see `.env.example`). The key is only read by Docker from `.env`; it is never committed.
3. Swap the Registry and restart:

   ```sh
   docker compose -f infra/registry/docker-compose.yml down
   pnpm registry:shadownet
   pnpm dev
   pnpm seed
   ```

The API refuses to start if the RPC's chain id doesn't match `CHAIN_ID`. Contracts show up on
<https://shadownet.explorer.etherlink.com> (unverified, which is expected), and the batch page links to them. Expect a
deployment to take longer than locally; the API waits up to `CHAIN_CONFIRM_TIMEOUT_MS` (60 s) for each write to be mined.

## Reset the local chain

Restarting anvil wipes the chain, but not the Registry's file store or our database, and anvil reuses the same contract
addresses. Reset all three together:

```sh
docker compose -f infra/registry/docker-compose.yml down
rm -rf infra/registry/dcap-web-data apps/api/data
pnpm registry
```

## Scripts

| Command | What it does |
|---|---|
| `pnpm registry` / `pnpm registry:shadownet` | Start the Registry (local chain / testnet) |
| `pnpm dev` | API (:3000) and web app (:5173) with reload |
| `pnpm seed` | Demo batches through the running API |
| `pnpm spike` | Registry spike: create, read, update and verify against the real Registry and chain |
| `pnpm tamper <passportId>` | Edit a stored version to demonstrate ✗ |
| `pnpm test` | Unit tests (JCS/hash, TAR helpers, queue, verification) |
| `pnpm typecheck` | TypeScript across all packages |

## Repo layout

```
apps/api/         Fastify API: Registry client, sequential queue, on-chain write check, SQLite (Drizzle)
apps/web/         React app: producer screens (/producer) and the public passport page (/p/:id)
packages/shared/  Passport schema, API contract, JCS + SHA-256, TAR ABI and helpers, verification
infra/registry/   Registry docker-compose files (local chain, Shadownet)
scripts/          spike.ts, seed.ts, tamper.ts
docs/             Registry notes
```

## Team

Dion (Registry integration, API, producer UI, QR codes) and Shpat (public page, verification, tamper demo).
