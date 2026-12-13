/**
 * Demo of rule 2: changes a stored passport version in OUR database only, never the Registry or
 * the chain. The public page then computes a different hash and shows ✗ for that version.
 *
 *   pnpm tamper <passportId>              # changes the latest version
 *   pnpm tamper <passportId> <version>    # changes that version
 *   pnpm tamper <passportId> --restore    # puts back the exact registered text (latest version)
 *   pnpm tamper <passportId> 1 --restore  # same, for version 1
 *
 * The change: the producer's village (e.g. "Llapushnik" → "Prizren"), the easiest thing to spot in
 * the demo video. --restore reads the original from the Registry, which keeps the registered text
 * of every version, so the demo can be recorded again.
 */
import { fromRepoRoot } from '../apps/api/src/config.ts';
import { openDb } from '../apps/api/src/db/index.ts';

const usage = 'Usage: pnpm tamper <passportId> [version] [--restore]';

interface Args {
  passportId: string;
  version?: number;
  restore: boolean;
}

function parseArgs(argv: string[]): Args | string {
  const restore = argv.includes('--restore');
  const positional = argv.filter((a) => !a.startsWith('--'));
  const unknown = argv.filter((a) => a.startsWith('--') && a !== '--restore');
  if (unknown.length) return `Unknown option ${unknown.join(', ')}. ${usage}`;
  const [passportId, versionArg, ...rest] = positional;
  if (!passportId || rest.length) return usage;
  if (versionArg === undefined) return { passportId, restore };
  const version = Number(versionArg);
  if (!Number.isInteger(version) || version < 1) return `Version must be a whole number from 1, got "${versionArg}". ${usage}`;
  return { passportId, version, restore };
}

/** The value that gets changed. Prizren is a real Kosovo town, so the tampered page still looks plausible. */
function tamperData(data: unknown): { changed: unknown; description: string } {
  const record = data && typeof data === 'object' && !Array.isArray(data) ? (data as Record<string, unknown>) : undefined;
  const producer = record?.producer;
  if (record && producer && typeof producer === 'object' && !Array.isArray(producer)) {
    const before = (producer as Record<string, unknown>).village;
    const after = before === 'Prizren' ? 'Peja' : 'Prizren';
    return {
      changed: { ...record, producer: { ...producer, village: after } },
      description: `producer.village: ${JSON.stringify(before)} → ${JSON.stringify(after)}`,
    };
  }
  // Not the usual shape (already tampered by hand?): add a field instead, which changes the hash too.
  return { changed: { ...(record ?? { value: data }), tampered: true }, description: 'added "tampered": true' };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (typeof args === 'string') {
    console.error(args);
    process.exitCode = 1;
    return;
  }
  const { passportId, restore } = args;

  const db = openDb(fromRepoRoot(process.env.DATABASE_PATH ?? 'apps/api/data/passports.sqlite'));
  const sql = db.$client;
  try {
    const passport = sql.prepare('SELECT id, tar_id FROM passports WHERE id = ?').get(passportId) as
      | { id: string; tar_id: string }
      | undefined;
    if (!passport) {
      const known = sql.prepare('SELECT id FROM passports ORDER BY created_at DESC LIMIT 10').all() as { id: string }[];
      console.error(`No passport "${passportId}" in ${process.env.DATABASE_PATH ?? 'apps/api/data/passports.sqlite'}.`);
      if (known.length) console.error(`Known passports: ${known.map((p) => p.id).join(', ')}`);
      process.exitCode = 1;
      return;
    }

    const row = (
      args.version === undefined
        ? sql.prepare('SELECT version, data FROM passport_versions WHERE passport_id = ? ORDER BY version DESC LIMIT 1').get(passportId)
        : sql.prepare('SELECT version, data FROM passport_versions WHERE passport_id = ? AND version = ?').get(passportId, args.version)
    ) as { version: number; data: string } | undefined;
    if (!row) {
      const versions = sql.prepare('SELECT version FROM passport_versions WHERE passport_id = ? ORDER BY version').all(passportId) as {
        version: number;
      }[];
      console.error(
        `Passport ${passportId} has no version ${args.version ?? '(none at all)'}. ` +
          `Versions: ${versions.map((v) => v.version).join(', ') || 'none'}.`,
      );
      process.exitCode = 1;
      return;
    }

    const update = sql.prepare('UPDATE passport_versions SET data = ? WHERE passport_id = ? AND version = ?');

    if (restore) {
      const registryUrl = (process.env.REGISTRY_URL ?? 'http://localhost:8080').replace(/\/+$/, '');
      const url = `${registryUrl}/api/v1/TAR/version/raw/${encodeURIComponent(`${passport.tar_id}:${row.version}`)}`;
      let original: string;
      try {
        // accept: text/plain matters: otherwise the Registry wraps the text in a JSON string.
        const res = await fetch(url, { headers: { accept: 'text/plain' }, signal: AbortSignal.timeout(10_000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
        original = await res.text();
        JSON.parse(original); // must be the registered JSON, not an error page
      } catch (err) {
        console.error(`Could not read the registered text of v${row.version} from the Registry (${url}): ${String(err)}`);
        process.exitCode = 1;
        return;
      }
      if (original === row.data) {
        console.log(`${passportId} v${row.version} already holds the registered text. Nothing to restore.`);
      } else {
        update.run(original, passportId, row.version);
        console.log(`Restored ${passportId} v${row.version} to the exact text registered on the Registry.`);
      }
    } else {
      let data: unknown;
      try {
        data = JSON.parse(row.data);
      } catch {
        console.error(`${passportId} v${row.version} does not hold valid JSON. Run with --restore first.`);
        process.exitCode = 1;
        return;
      }
      const { changed, description } = tamperData(data);
      // Formatting doesn't matter: the page re-canonicalises before hashing. Only the value changes the hash.
      // registry_checksum stays as it is: the page never reads it, it reads the chain.
      update.run(JSON.stringify(changed), passportId, row.version);
      console.log(`Tampered ${passportId} v${row.version} in our database (the Registry and the chain are untouched):`);
      console.log(`  ${description}`);
      console.log(`Undo with: pnpm tamper ${passportId} ${row.version} --restore`);
    }

    const base = (process.env.PUBLIC_BASE_URL ?? 'http://localhost:5173').replace(/\/+$/, '');
    console.log(`Open: ${base}/p/${passportId}`);
  } finally {
    sql.close();
  }
}

await main();
