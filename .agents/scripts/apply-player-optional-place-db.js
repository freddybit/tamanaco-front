#!/usr/bin/env node
/**
 * Aplica de forma NO DESTRUCTIVA e idempotente el delta de SPEC-031 en BD existentes:
 *   - sql/apply-player-optional-place-update.sql
 *     1. Permite NULL en player.place_placekey
 *
 * Uso:
 *   node .agents/scripts/apply-player-optional-place-db.js               -> usa DATABASE_URL de api-tamanaco/.env (Neon / dev)
 *   node .agents/scripts/apply-player-optional-place-db.js --target=test -> usa DATABASE_URL_TEST o Postgres local :5433
 */
const fs = require('fs');
const path = require('path');

const repoRoot = path.resolve(__dirname, '..', '..');
const { Client } = require(path.join(repoRoot, 'api-tamanaco', 'node_modules', 'pg'));

const useTest = process.argv.includes('--target=test');

function readEnvValue(envPath, key) {
  if (!fs.existsSync(envPath)) return null;
  const text = fs.readFileSync(envPath, 'utf8');
  const match = text.match(new RegExp(`^${key}=(.+)$`, 'm'));
  return match ? match[1].trim().replace(/^['"]|['"]$/g, '') : null;
}

const envPath = path.join(repoRoot, 'api-tamanaco', '.env');
const targetUrl = useTest
  ? (process.env.DATABASE_URL_TEST || 'postgresql://postgres:postgres@localhost:5433/tamanaco_test').trim()
  : (process.env.DATABASE_URL || readEnvValue(envPath, 'DATABASE_URL') || '').trim();

if (!targetUrl) {
  console.error('ERROR: No se encontró DATABASE_URL (revisa api-tamanaco/.env o usa --target=test).');
  process.exit(1);
}

let isLocal = false;
let hostLabel = 'unknown';
try {
  const parsed = new URL(targetUrl);
  hostLabel = `${parsed.hostname}:${parsed.port || '5432'}${parsed.pathname}`;
  isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
} catch {
  console.error('ERROR: DATABASE_URL no es una URL válida.');
  process.exit(1);
}

const client = new Client({
  connectionString: targetUrl,
  ssl: isLocal ? false : { rejectUnauthorized: false },
  connectionTimeoutMillis: 15000,
});

(async () => {
  try {
    console.log(`Conectando a ${useTest ? 'TEST' : 'DEV/NEON'} (${hostLabel})...`);
    await client.connect();

    const ddlSql = fs.readFileSync(
      path.join(repoRoot, 'sql', 'apply-player-optional-place-update.sql'),
      'utf8',
    );

    await client.query('BEGIN');
    await client.query(ddlSql);
    await client.query('COMMIT');

    const { rows } = await client.query(`
      SELECT column_name, data_type, is_nullable
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'player'
        AND column_name = 'place_placekey'
    `);

    if (!rows.length || rows[0].is_nullable !== 'YES') {
      console.error('ERROR: player.place_placekey no quedó nullable:', rows);
      process.exit(1);
    }

    console.log('PLAYER_OPTIONAL_PLACE_UPDATE_OK:', rows[0]);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('PLAYER_OPTIONAL_PLACE_UPDATE_FAILED:', err.message);
    process.exit(1);
  } finally {
    await client.end().catch(() => {});
  }
})();
