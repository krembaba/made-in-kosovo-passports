# Registry notes (spike findings)

Spike: `scripts/spike.ts` (`pnpm spike`). Last run 2026-12-11 against `ghcr.io/compellio/dcap-web:latest`
and a local anvil chain (31337): **36/36 checks passed**.

Sources: Swagger (`http://localhost:8080/swagger/v1/swagger.json`, "IETF SATP Registry API" 1.0) and the
DCAP.Web source (github.com/compellio/DCAP.Web, `master`, pushed 2026-12-01), mainly
`RestApi/Models/V1/TAR.cs`, `RestApi/Controllers/V1/TARController.cs` and `Contracts/TARContract.cs`.

## Answers to the spike questions

### 1. `getChecksum` signature and checksum format

```solidity
function getChecksum(uint256 version) external view returns (bytes32);   // selector 0x4c9c2757
function totalVersions() external view returns (uint256);
function hasVersion(uint256 version) external view returns (bool);
```

- The ABI is in `packages/shared/src/tar.ts` (`tarAbi`). Its source is the Solidity embedded in `Contracts/TARContract.cs`
  (`TAR.sol`, `ITAR.sol`, `DCAPv2.sol`). The spike confirmed the selector is in the deployed bytecode.
- viem returns `bytes32` as lowercase `0x…` hex (66 chars).
- The Registry returns `checksum` as **uppercase** hex with a `0x` prefix: `0x57DFC466…`.
  Always compare with `checksumsEqual()` / `normaliseChecksum()` from `@mik/shared`.
- The C# wrapper declares the output as `string` in one DTO, but the contract and the call itself use `bytes32`. Ignore the DTO.

### 2. What is the checksum computed over?

**The raw text of the request body. The Registry does not canonicalise.**

```csharp
// TAR.cs, AddOrUpdateAsync
hash.ComputeHash(Encoding.UTF8.GetBytes(tar.Data.RootElement.ToString()))   // RootElement.ToString() == raw JSON text
```

- If you POST a pretty-printed or unsorted body, the checksum is `sha256(that exact text)`, which is **not** `sha256(JCS(body))`.
  Step 7 of the spike demonstrates this.
- The Registry adds no fields to `data`: `canonicalJson(response.data) === body sent`.
- `GET /api/v1/TAR/version/canonicalized/{id}:{n}` does **not** canonicalise anything. It returns the same raw text as `/version/raw/`.

**Decision:** we always send `canonicalJson(record)` (JCS, RFC 8785) as the body and store that exact string in
`passport_versions.data`. Then `sha256(JCS(data)) == registry checksum == getChecksum(n - 1)`. The page computes JCS + SHA-256
as the guide describes, and the result matches because the bytes we registered already were JCS.
Never send `JSON.stringify(record)` to the Registry.

### 3. Does our JCS match?

Yes, as long as rule 2 is followed. Tested with `ë`, `ç`, emoji, `4.50 → 4.5`, `1e21 → 1e+21`, `-0 → 0`, nested arrays.
Registry checksum, on-chain checksum and `sha256(canonicalJson(...))` all agree, and `canonicalJson(response.data)` round-trips.
Library: `canonicalize@5` (ESM). The response JSON keeps `ë` literal (no `ë` escapes).

### 4. Version numbering

- **REST API: 1-based.** POST gives `version: 1`, each PUT adds 1. `GET version/{id}:0` returns 404.
- **Contract: 0-based.** The constructor pushes the first checksum as index 0.
- So **Registry version n ↔ `getChecksum(n - 1)`**. Use `onChainVersionIndex(n)` from `@mik/shared`.
- `getChecksum(i)` for a version that doesn't exist reverts with `TAR: version does not exist`. The page should show ⚠ or ✗ for that, not crash.

### 5. `@context` / TAR Profile

Profiles are TARs themselves (README, "Data initialization"):

1. Register the **root asset schema** (README JSON, unchanged) → `rootTarId`.
2. Register our **Product Passport asset profile**: `"@context": [rootTarId, { …our terms… }]` → `profileTarId`.
   Draft in `scripts/spike.ts` (`passportProfile()`).
3. Every passport uses `"@context": profileTarId`.

The Registry does not validate `@context` at all; it only stores it. Both profile TARs must be registered once per chain
(local and Shadownet get different ids). **Implemented:** the API registers both on first start per chain (through the
queue, confirmed on-chain) and stores the ids in the `tar_profiles` table, not in `.env`. A chain reset deletes the DB
too, so a stale profile id can't survive it. `PASSPORT_PROFILE_TAR_ID` is only an optional override.
Spike run ids (local, throwaway): root `…0x5fbdb231…`, profile `…0xe7f1725e…`.

## Endpoint details (Swagger + source)

| Call | Notes |
|---|---|
| `POST /api/v1/TAR` | Body = any JSON. `201` → `{ id, receipt, data, checksum, version, _sdHashes }`. Deploys one contract. **~4.3 s** locally (two hard-coded 2 s sleeps in `DeployAsync`). |
| `PUT /api/v1/TAR/{id}` | Full record. `201` → same shape, same `id`, `version + 1`. Calls `push(bytes32)`. ~60 ms locally. 404 if the TAR id is unknown. |
| `GET /api/v1/TAR/{id}` | Latest version. Works with the id URL-encoded or not. |
| `GET /api/v1/TAR/version/{id}:{n}` | Specific version. Swagger says "semicolon", but the code splits on the **last `:`**, so `{id}:{n}` is correct. |
| `GET /api/v1/TAR/version/raw/{id}:{n}` | Exact registered text (send `Accept: text/plain`, otherwise it comes back as a JSON string). |
| `receipt` | A GUID per version (the Registry's own file name). We don't need it. |

- TAR id: `urn:tar:eip155.<chainId>:0x<address>`. With the current image the address **has** the `0x` prefix
  (the README example doesn't). `parseTarId()` accepts both.
- No auth: all 401/403 responses in Swagger are commented out in the code.

## Gotchas that shape our code

1. **A failed on-chain update still returns 201.** `SetNewChecksum` catches the exception and returns it as a string, and
   `AddOrUpdateAsync` ignores it. The off-chain version is saved and the version number goes up anyway.
   → After every PUT, the API checks `totalVersions() == version` and `getChecksum(version - 1) == sha256(body)` before
   saving the version. If the check fails, the request fails. (Found by reading the source; not reproduced.)
2. **No concurrency safety.** The Registry keeps a CSV index (`/data/TARReceipts.csv`) that it reads, edits and rewrites,
   and one wallet sends every transaction (nonce clashes). → All POST/PUT calls go through one sequential queue (rule 3).
3. **Restarting anvil wipes the chain but not the Registry's `/data`.** Anvil reuses the same deterministic contract
   addresses (`0x5fbdb231…` first), so old CSV rows would collide with new contracts and break version numbering.
   → After restarting the chain, also delete `infra/registry/dcap-web-data/*` and our SQLite DB, then reseed.
4. **Deployment timing on testnet.** The Registry reads the receipt once, 4 s after sending, without retrying.
   If the block isn't mined yet, the POST fails with "Contract deployment failed". Retry once in the client.
5. **Etherscan verification only runs for chain 128123** (old Etherlink testnet), not Shadownet 127823.
   Shadownet contracts will show up on the explorer unverified, which is fine for us.
6. `DCAP__UriPrefix` only affects the contract's `dataUri()`. We don't use it.

## Open questions (ask on the challenge Discord)

- The guide says "canonicalise with JCS", but the Registry hashes the raw body. Is sending a JCS body the intended way?
  (It works either way for us, and stays correct if the Registry starts canonicalising server-side.)
- Is there a shared Product / Digital Product Passport TAR Profile on Shadownet that we should reference, or is
  registering our own profile (above) what you expect?
- Is the swallowed-failure-on-PUT behaviour known? Is there a planned fix, or should clients verify on-chain as we do?
- Shadownet: are we expected to run our own Registry against Shadownet with our own wallet (that's what
  `infra/registry/docker-compose.shadownet.yml` does), or is there a shared one?
  RPC, checked 2026-12-11: `https://node.shadownet.etherlink.com` answers `eth_chainId` = `0x1f34f` (127823) with
  `Access-Control-Allow-Origin: *`, so the public page can use it from a phone. `relay.shadownet.etherlink.com` has
  `eth_chainId` disabled; don't use it.
