#!/usr/bin/env node
/**
 * Aplica de forma NO DESTRUCTIVA e idempotente el delta de SPEC-034 en BD existentes:
 *   - sql/apply-tournament-identity-update.sql
 *     1. Agrega logo, banner, sponsorImage (TEXT) y primaryColor, secondaryColor, tertiaryColor (VARCHAR(7)) a Tournament
 *     2. Ejecuta backfill seguro para torneos existentes
 *     3. Agrega CHECK constraints regex de colores y amplía MediaObject_Purpose_Check
 *
 * Uso:
 *   node .agents/scripts/apply-tournament-identity-db.js               -> usa DATABASE_URL de api-tamanaco/.env (Neon / dev)
 *   node .agents/scripts/apply-tournament-identity-db.js --target=test -> usa DATABASE_URL_TEST o Postgres local :5433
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
      path.join(repoRoot, 'sql', 'apply-tournament-identity-update.sql'),
      'utf8',
    );

    await client.query('BEGIN');
    await client.query(ddlSql);
    await client.query('COMMIT');

    const colCheck = await client.query(`
      SELECT column_name, data_type, is_nullable, column_default
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'tournament'
        AND column_name IN ('logo', 'banner', 'sponsorimage', 'primarycolor', 'secondarycolor', 'tertiarycolor')
      ORDER BY column_name
    `);

    const constraintCheck = await client.query(`
      SELECT conname, pg_get_constraintdef(oid) AS def
      FROM pg_constraint
      WHERE conname IN (
        'tournament_primarycolor_check',
        'tournament_secondarycolor_check',
        'tournament_tertiarycolor_check',
        'mediaobject_purpose_check'
      )
      ORDER BY conname
    `);

    if (colCheck.rows.length !== 6) {
      console.error(`ERROR: Se esperaban 6 columnas en tournament, encontradas: ${colCheck.rows.length}`);
      process.exit(1);
    }

    const purposeConstraint = constraintCheck.rows.find((r) => r.conname === 'mediaobject_purpose_check');
    if (!purposeConstraint || !purposeConstraint.def.includes('tournament-logo')) {
      console.error('ERROR: MediaObject_Purpose_Check no contiene tournament-logo.');
      process.exit(1);
    }

    console.log('TOURNAMENT_IDENTITY_UPDATE_OK:', {
      columns: colCheck.rows.map((r) => `${r.column_name}:${r.data_type}:${r.is_nullable}`),
      constraints: constraintCheck.rows.map((r) => r.conname),
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('TOURNAMENT_IDENTITY_UPDATE_FAILED:', err.message);
    process.exit(1);
  } finally {
    await client.end().catch(() => {});
  }
})();
