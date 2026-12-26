#!/usr/bin/env node
/**
 * Pobla datos de prueba realistas e idempotentes en Neon (dev) o en Postgres local (--target=test):
 * - 3 Clubes, 2 Rankings, 5 Categorías de Tenis, 4 Métodos de Pago, 2 Torneos
 * - 5 Jugadores completos (IdentityDocument, Email, Phone, PlayerClub, PlayerTennisCategory,
 *   PlayerStatus, Account, Stats)
 * - 1 Cuenta STAFF sin Player (staff@tamanaco.com / StaffPass123!)
 * - 1 Cuenta PLAYER vinculada a Carlos Mendoza (carlos.mendoza@tamanaco.com o cédula 28100201 / PlayerPass123!)
 *
 * NO borra ningún dato existente ni modifica cuentas existentes.
 */
const fs = require('fs');
const path = require('path');

const repoRoot = path.resolve(__dirname, '..', '..');
const { Client } = require(path.join(repoRoot, 'api-tamanaco', 'node_modules', 'pg'));
const bcrypt = require(path.join(repoRoot, 'api-tamanaco', 'node_modules', 'bcryptjs'));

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
  console.error('ERROR: No se encontró DATABASE_URL.');
  process.exit(1);
}

const parsed = new URL(targetUrl);
const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';

const client = new Client({
  connectionString: targetUrl,
  ssl: isLocal ? false : { rejectUnauthorized: false },
  connectionTimeoutMillis: 15000,
});

async function getOrInsert(selectSql, selectParams, insertSql, insertParams) {
  const existing = await client.query(selectSql, selectParams);
  if (existing.rows.length > 0) return existing.rows[0];
  const inserted = await client.query(insertSql, insertParams);
  return inserted.rows[0];
}

(async () => {
  try {
    console.log(`Conectando a ${useTest ? 'TEST' : 'DEV/NEON'} (${parsed.hostname}${parsed.pathname})...`);
    await client.connect();

    const staffHash = await bcrypt.hash('StaffPass123!', 10);
    const playerHash = await bcrypt.hash('PlayerPass123!', 10);

    await client.query('BEGIN');

    // 1. Clubes (Baruta=205, Chacao=209, El Hatillo=211)
    const clubsData = [
      { name: 'Club Tamanaco', placeKey: 205 },
      { name: 'Caracas Country Club', placeKey: 209 },
      { name: 'Lagunita Country Club', placeKey: 211 },
    ];
    const clubIds = {};
    for (const c of clubsData) {
      const row = await getOrInsert(
        'SELECT clubkey FROM club WHERE clubname = $1 LIMIT 1',
        [c.name],
        'INSERT INTO club (clubname, place_placekey) VALUES ($1, $2) RETURNING clubkey',
        [c.name, c.placeKey],
      );
      clubIds[c.name] = row.clubkey;
    }

    // 2. Rankings
    const rankingAdult = await getOrInsert(
      'SELECT rankingkey FROM ranking WHERE name = $1 LIMIT 1',
      ['Ranking Interno Tamanaco'],
      'INSERT INTO ranking (name) VALUES ($1) RETURNING rankingkey',
      ['Ranking Interno Tamanaco'],
    );
    const rankingJunior = await getOrInsert(
      'SELECT rankingkey FROM ranking WHERE name = $1 LIMIT 1',
      ['Ranking Juvenil'],
      'INSERT INTO ranking (name) VALUES ($1) RETURNING rankingkey',
      ['Ranking Juvenil'],
    );

    // 3. Categorías de Tenis
    const categoriesData = [
      { name: '1ra Categoría Masculino', desc: 'Nivel avanzado masculino', type: 'Singles', rankingKey: rankingAdult.rankingkey },
      { name: '2da Categoría Masculino', desc: 'Nivel intermedio masculino', type: 'Singles', rankingKey: rankingAdult.rankingkey },
      { name: '1ra Categoría Femenino', desc: 'Nivel avanzado femenino', type: 'Singles', rankingKey: rankingAdult.rankingkey },
      { name: 'Dobles Mixto', desc: 'Parejas mixtas del club', type: 'Doubles', rankingKey: rankingAdult.rankingkey },
      { name: 'Sub-18', desc: 'Categoría juvenil menores de 18', type: 'Singles', rankingKey: rankingJunior.rankingkey },
    ];
    const catIds = {};
    for (const cat of categoriesData) {
      const row = await getOrInsert(
        'SELECT catkey FROM tenniscategory WHERE categoryname = $1 LIMIT 1',
        [cat.name],
        'INSERT INTO tenniscategory (categoryname, description, type, ranking_rankingkey) VALUES ($1, $2, $3, $4) RETURNING catkey',
        [cat.name, cat.desc, cat.type, cat.rankingKey],
      );
      catIds[cat.name] = row.catkey;
    }

    // 4. Métodos de Pago
    for (const method of ['Zelle', 'Pago Móvil', 'Efectivo USD', 'Transferencia Bancaria']) {
      await getOrInsert(
        'SELECT paymetkey FROM paymentmethod WHERE typemethod = $1 LIMIT 1',
        [method],
        'INSERT INTO paymentmethod (typemethod) VALUES ($1) RETURNING paymetkey',
        [method],
      );
    }

    // 5. Torneos
    const tournamentsData = [
      {
        name: 'Copa Apertura Tamanaco 2026',
        desc: 'Torneo oficial de apertura en canchas de arcilla',
        start: '2026-03-15 08:00:00',
        end: '2026-03-29 18:00:00',
        catKey: catIds['1ra Categoría Masculino'],
      },
      {
        name: 'Torneo Femenino Primavera 2026',
        desc: 'Competencia singles categoría femenina',
        start: '2026-04-10 08:00:00',
        end: '2026-04-20 18:00:00',
        catKey: catIds['1ra Categoría Femenino'],
      },
    ];
    for (const t of tournamentsData) {
      await getOrInsert(
        'SELECT tourkey FROM tournament WHERE tourname = $1 LIMIT 1',
        [t.name],
        'INSERT INTO tournament (tourname, tourdescription, startdate, enddate, tenniscategory_catkey) VALUES ($1, $2, $3, $4, $5) RETURNING tourkey',
        [t.name, t.desc, t.start, t.end, t.catKey],
      );
    }

    // 6. Jugadores de prueba completos
    const playersData = [
      {
        firstName: 'Carlos',
        secondName: 'Eduardo',
        firstLastname: 'Mendoza',
        secondLastname: 'Rivas',
        birthday: '1994-05-14',
        sex: 'M',
        placeKey: 205,
        docType: 'V',
        docNumber: '28100201',
        email: 'carlos.mendoza@tamanaco.com',
        phone: { areaCode: '+58', operatorCode: '414', phoneNumber: '2345678' },
        clubs: ['Club Tamanaco'],
        categories: [{ name: '1ra Categoría Masculino', pos: 1 }],
        statusKey: 1,
        accountNumber: 100001,
        balance: 0.0,
        stats: { played: 12, won: 9, lost: 3, setsWon: 20, setsLost: 8, gamesWon: 142, gamesLost: 98 },
      },
      {
        firstName: 'Valentina',
        secondName: 'Sofia',
        firstLastname: 'Herrera',
        secondLastname: 'Salazar',
        birthday: '1996-11-03',
        sex: 'F',
        placeKey: 209,
        docType: 'V',
        docNumber: '27450312',
        email: 'valentina.herrera@tamanaco.com',
        phone: { areaCode: '+58', operatorCode: '412', phoneNumber: '8765432' },
        clubs: ['Club Tamanaco', 'Caracas Country Club'],
        categories: [
          { name: '1ra Categoría Femenino', pos: 2 },
          { name: 'Dobles Mixto', pos: 1 },
        ],
        statusKey: 1,
        accountNumber: 100002,
        balance: 0.0,
        stats: { played: 10, won: 8, lost: 2, setsWon: 17, setsLost: 6, gamesWon: 124, gamesLost: 81 },
      },
      {
        firstName: 'Alejandro',
        secondName: null,
        firstLastname: 'Torres',
        secondLastname: 'Diaz',
        birthday: '1991-02-22',
        sex: 'M',
        placeKey: 211,
        docType: 'V',
        docNumber: '26880109',
        email: 'alejandro.torres@tamanaco.com',
        phone: { areaCode: '+58', operatorCode: '424', phoneNumber: '5551122' },
        clubs: ['Lagunita Country Club'],
        categories: [{ name: '2da Categoría Masculino', pos: 3 }],
        statusKey: 2,
        accountNumber: 100003,
        balance: -45.0,
        stats: { played: 8, won: 4, lost: 4, setsWon: 10, setsLost: 10, gamesWon: 95, gamesLost: 96 },
      },
      {
        firstName: 'Camila',
        secondName: 'Andrea',
        firstLastname: 'Rojas',
        secondLastname: 'Peña',
        birthday: '2001-08-19',
        sex: 'F',
        placeKey: 27,
        docType: 'V',
        docNumber: '29330415',
        email: 'camila.rojas@tamanaco.com',
        phone: { areaCode: '+58', operatorCode: '414', phoneNumber: '9988776' },
        clubs: ['Club Tamanaco'],
        categories: [{ name: '1ra Categoría Femenino', pos: 1 }],
        statusKey: 1,
        accountNumber: 100004,
        balance: 0.0,
        stats: { played: 14, won: 11, lost: 3, setsWon: 23, setsLost: 9, gamesWon: 168, gamesLost: 110 },
      },
      {
        firstName: 'Mateo',
        secondName: 'Daniel',
        firstLastname: 'Briceño',
        secondLastname: null,
        birthday: '2009-07-07',
        sex: 'M',
        placeKey: 205,
        docType: 'V',
        docNumber: '30112233',
        email: 'mateo.briceno@tamanaco.com',
        phone: { areaCode: '+58', operatorCode: '412', phoneNumber: '3344556' },
        clubs: ['Caracas Country Club'],
        categories: [{ name: 'Sub-18', pos: 1 }],
        statusKey: 1,
        accountNumber: 100005,
        balance: 0.0,
        stats: { played: 6, won: 5, lost: 1, setsWon: 11, setsLost: 3, gamesWon: 78, gamesLost: 45 },
      },
    ];

    const playerIdsByEmail = {};
    const emailIdsByAddress = {};

    for (const p of playersData) {
      const existingEmail = await client.query(
        'SELECT emailkey, player_profilekey FROM email WHERE LOWER(address) = LOWER($1) LIMIT 1',
        [p.email],
      );

      let playerKey;
      let emailKey;

      if (existingEmail.rows.length > 0 && existingEmail.rows[0].player_profilekey) {
        playerKey = existingEmail.rows[0].player_profilekey;
        emailKey = existingEmail.rows[0].emailkey;
      } else {
        const pRes = await client.query(
          `INSERT INTO player (firstname, secondname, firstlastname, secondlastname, birthday, sex, place_placekey)
           VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING profilekey`,
          [p.firstName, p.secondName, p.firstLastname, p.secondLastname, p.birthday, p.sex, p.placeKey],
        );
        playerKey = pRes.rows[0].profilekey;

        const eRes = await client.query(
          'INSERT INTO email (address, player_profilekey) VALUES ($1, $2) RETURNING emailkey',
          [p.email.toLowerCase(), playerKey],
        );
        emailKey = eRes.rows[0].emailkey;

        await client.query(
          'INSERT INTO identitydocument (type, docnumber, player_profilekey) VALUES ($1, $2, $3)',
          [p.docType, p.docNumber, playerKey],
        );

        await client.query(
          'INSERT INTO phone (areacode, operatorcode, phonenumber, player_profilekey) VALUES ($1, $2, $3, $4)',
          [p.phone.areaCode, p.phone.operatorCode, p.phone.phoneNumber, playerKey],
        );

        for (const clubName of p.clubs) {
          await client.query(
            'INSERT INTO playerclub (player_profilekey, club_clubkey) VALUES ($1, $2) ON CONFLICT DO NOTHING',
            [playerKey, clubIds[clubName]],
          );
        }

        for (const cat of p.categories) {
          await client.query(
            `INSERT INTO playertenniscategory (rankingposition, lastupdate, player_profilekey, tenniscategory_catkey)
             VALUES ($1, NOW(), $2, $3) ON CONFLICT DO NOTHING`,
            [cat.pos, playerKey, catIds[cat.name]],
          );
        }

        await client.query(
          'INSERT INTO playerstatus (playerstatusdate, player_profilekey, status_statuskey) VALUES (NOW(), $1, $2)',
          [playerKey, p.statusKey],
        );

        await client.query(
          `INSERT INTO account (accountnumber, statusaccount, balance, creditlimit, currency, lastpaymentdate, createdat, updatedat, player_profilekey)
           VALUES ($1, 'ACTIVE', $2, 100.00, 'USD', NOW(), NOW(), NOW(), $3)`,
          [p.accountNumber, p.balance, playerKey],
        );

        const s = p.stats;
        const avgM = s.played > 0 ? ((s.won / s.played) * 100).toFixed(2) : '0.00';
        const totalSets = s.setsWon + s.setsLost;
        const avgS = totalSets > 0 ? ((s.setsWon / totalSets) * 100).toFixed(2) : '0.00';
        const totalGames = s.gamesWon + s.gamesLost;
        const avgG = totalGames > 0 ? ((s.gamesWon / totalGames) * 100).toFixed(2) : '0.00';

        await client.query(
          `INSERT INTO stats (matchesplayed, matcheswon, matcheslost, averagematcheswon, setswon, setslost, averagesetswon, gameswon, gameslost, averagegameswon, player_profilekey)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
          [s.played, s.won, s.lost, avgM, s.setsWon, s.setsLost, avgS, s.gamesWon, s.gamesLost, avgG, playerKey],
        );
      }

      playerIdsByEmail[p.email] = playerKey;
      emailIdsByAddress[p.email] = emailKey;
    }

    // 7. Cuenta STAFF de prueba (sin Player): staff@tamanaco.com / StaffPass123!
    const staffRole = await client.query("SELECT rolekey FROM role WHERE rolename = 'STAFF' LIMIT 1");
    const playerRole = await client.query("SELECT rolekey FROM role WHERE rolename = 'PLAYER' LIMIT 1");

    if (staffRole.rows.length > 0) {
      const staffEmailRow = await getOrInsert(
        'SELECT emailkey FROM email WHERE LOWER(address) = $1 LIMIT 1',
        ['staff@tamanaco.com'],
        'INSERT INTO email (address, player_profilekey) VALUES ($1, NULL) RETURNING emailkey',
        ['staff@tamanaco.com'],
      );
      const staffProfileRow = await getOrInsert(
        'SELECT profilekey FROM profile WHERE email_emailkey = $1 LIMIT 1',
        [staffEmailRow.emailkey],
        'INSERT INTO profile (hashpassword, profilecreationdate, email_emailkey, player_profilekey) VALUES ($1, NOW(), $2, NULL) RETURNING profilekey',
        [staffHash, staffEmailRow.emailkey],
      );
      await client.query(
        'INSERT INTO profilerole (profile_profilekey, role_rolekey) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [staffProfileRow.profilekey, staffRole.rows[0].rolekey],
      );
    }

    // 8. Cuenta PLAYER de prueba vinculada a Carlos Mendoza (correo carlos.mendoza@tamanaco.com o cédula 28100201 / PlayerPass123!)
    if (playerRole.rows.length > 0 && playerIdsByEmail['carlos.mendoza@tamanaco.com']) {
      const carlosPlayerKey = playerIdsByEmail['carlos.mendoza@tamanaco.com'];
      const carlosEmailKey = emailIdsByAddress['carlos.mendoza@tamanaco.com'];
      const carlosProfileRow = await getOrInsert(
        'SELECT profilekey FROM profile WHERE player_profilekey = $1 LIMIT 1',
        [carlosPlayerKey],
        'INSERT INTO profile (hashpassword, profilecreationdate, email_emailkey, player_profilekey) VALUES ($1, NOW(), $2, $3) RETURNING profilekey',
        [playerHash, carlosEmailKey, carlosPlayerKey],
      );
      await client.query(
        'INSERT INTO profilerole (profile_profilekey, role_rolekey) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [carlosProfileRow.profilekey, playerRole.rows[0].rolekey],
      );
    }

    await client.query('COMMIT');

    const summary = await client.query(`
      SELECT
        (SELECT COUNT(*)::int FROM club) AS clubs,
        (SELECT COUNT(*)::int FROM ranking) AS rankings,
        (SELECT COUNT(*)::int FROM tenniscategory) AS tennis_categories,
        (SELECT COUNT(*)::int FROM paymentmethod) AS payment_methods,
        (SELECT COUNT(*)::int FROM tournament) AS tournaments,
        (SELECT COUNT(*)::int FROM player) AS players,
        (SELECT COUNT(*)::int FROM profile) AS profiles
    `);
    const profiles = await client.query(`
      SELECT p.profilekey, e.address, p.player_profilekey, id.docnumber,
             COALESCE(array_agg(r.rolename) FILTER (WHERE r.rolename IS NOT NULL), '{}') AS roles
      FROM profile p
      JOIN email e ON e.emailkey = p.email_emailkey
      LEFT JOIN identitydocument id ON id.player_profilekey = p.player_profilekey
      LEFT JOIN profilerole pr ON pr.profile_profilekey = p.profilekey
      LEFT JOIN role r ON r.rolekey = pr.role_rolekey
      GROUP BY p.profilekey, e.address, p.player_profilekey, id.docnumber
      ORDER BY p.profilekey
    `);

    console.log('SEED_DEV_DATA_OK:', summary.rows[0]);
    console.log('ACCOUNTS_READY:');
    for (const row of profiles.rows) {
      console.log(`  - [${row.roles.join(',')}] email=${row.address} doc=${row.docnumber || 'N/A'} playerKey=${row.player_profilekey ?? 'NULL'}`);
    }
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('SEED_DEV_DATA_FAILED:', err.message);
    process.exit(1);
  } finally {
    await client.end().catch(() => {});
  }
})();
