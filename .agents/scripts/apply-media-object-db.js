#!/usr/bin/env node
/**
 * Aplica de forma NO DESTRUCTIVA e idempotente el delta de SPEC-033 en BD existentes:
 *   - sql/apply-media-object-update.sql
 *     1. Crea tabla MediaObject + índices + FK MediaObject_Profile_FK
 *     2. Inserta permisos storage:upload y storage:cleanup (26 -> 28) y asigna a ADMIN/STAFF
 *
 * Uso:
 *   node .agents/scripts/apply-media-object-db.js               -> usa DATABASE_URL de api-tamanaco/.env (Neon / dev)
 *   node .agents/scripts/apply-media-object-db.js --target=test -> usa DATABASE_URL_TEST o Postgres local :5433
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
      path.join(repoRoot, 'sql', 'apply-media-object-update.sql'),
      'utf8',
    );

    await client.query('BEGIN');
    await client.query(ddlSql);
    await client.query('COMMIT');

    const tableCheck = await client.query(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = 'mediaobject'
    `);
    const fkCheck = await client.query(`
      SELECT conname
      FROM pg_constraint
      WHERE conname = 'mediaobject_profile_fk' AND conrelid = 'mediaobject'::regclass
    `);
    const permCheck = await client.query(`
      SELECT count(*)::int AS total,
             array_agg(slug ORDER BY slug) FILTER (WHERE slug LIKE 'storage:%') AS storage_slugs
      FROM permission
    `);

    if (!tableCheck.rows.length || !fkCheck.rows.length) {
      console.error('ERROR: MediaObject o MediaObject_Profile_FK no quedaron creados.');
      process.exit(1);
    }

    console.log('MEDIA_OBJECT_UPDATE_OK:', {
      table: tableCheck.rows[0].table_name,
      fk: fkCheck.rows[0].conname,
      permissionsTotal: permCheck.rows[0].total,
      storagePermissions: permCheck.rows[0].storage_slugs,
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('MEDIA_OBJECT_UPDATE_FAILED:', err.message);
    process.exit(1);
  } finally {
    await client.end().catch(() => {});
  }
})();
