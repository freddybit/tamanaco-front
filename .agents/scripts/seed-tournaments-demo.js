#!/usr/bin/env node
/**
 * Pobla datos de prueba ricos, realistas e idempotentes en Neon (dev) o Postgres local (--target=test):
 * - 5 jugadores adicionales (incl. Diego Navarro con saldo -80.00 / límite 50.00 -> Moroso real)
 * - Rankings en 1ra Categoría Masculino y Dobles Mixto
 * - 1 Producto base ("Mensualidad Club Tamanaco") + cargo de $80.00 en Diego Navarro (vía ChargesService)
 * - 5 Torneos listos para probar todas las capacidades del motor DAG (vía servicios NestJS reales):
 *   1. Copa Apertura Tamanaco 2026 (tourKey=1): GROUPS_TO_KNOCKOUT, 8 jugadores, 10/12 partidos jugados
 *   2. Masters Tamanaco Eliminación Directa 2026: SINGLE_ELIMINATION, 6 jugadores (2 BYEs), QF + 1 SF jugadas
 *   3. Abierto de Dobles Mixto Tamanaco 2026: DOUBLES OPEN ($45.01 -> split 22.51/22.50), 2 parejas, 0 fases
 *   4. Copa Consolación Doble Eliminación 2026: DOUBLE_ELIMINATION, 4 jugadores, R1 jugada (pase a consolación)
 *   5. Torneo Femenino Primavera 2026 (tourKey=2): SWISS, 4 jugadoras, R1 parcial (1/2 jugado)
 *
 * NO borra ningún dato existente.
 */
const fs = require('fs');
const path = require('path');

const repoRoot = path.resolve(__dirname, '..', '..');
const apiRoot = path.join(repoRoot, 'api-tamanaco');
const { Client } = require(path.join(apiRoot, 'node_modules', 'pg'));

const useTest = process.argv.includes('--target=test');

function readEnvValue(envPath, key) {
  if (!fs.existsSync(envPath)) return null;
  const text = fs.readFileSync(envPath, 'utf8');
  const match = text.match(new RegExp(`^${key}=(.+)$`, 'm'));
  return match ? match[1].trim().replace(/^['"]|['"]$/g, '') : null;
}

const envPath = path.join(apiRoot, '.env');
const targetUrl = useTest
  ? (process.env.DATABASE_URL_TEST || 'postgresql://postgres:postgres@localhost:5433/tamanaco_test').trim()
  : (process.env.DATABASE_URL || readEnvValue(envPath, 'DATABASE_URL') || '').trim();

if (!targetUrl) {
  console.error('ERROR: No se encontró DATABASE_URL.');
  process.exit(1);
}

const parsed = new URL(targetUrl);
const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';

async function getOrInsert(client, selectSql, selectParams, insertSql, insertParams) {
  const existing = await client.query(selectSql, selectParams);
  if (existing.rows.length > 0) return { row: existing.rows[0], created: false };
  const inserted = await client.query(insertSql, insertParams);
  return { row: inserted.rows[0], created: true };
}

async function seedPlayersAndRankings() {
  const client = new Client({
    connectionString: targetUrl,
    ssl: isLocal ? false : { rejectUnauthorized: false },
    connectionTimeoutMillis: 15000,
  });

  await client.connect();
  const idsByEmail = {};
  const accountsByEmail = {};
  let monthlyProductKey = null;

  try {
    await client.query('BEGIN');

    // Asegurar producto base para cargo real en Diego Navarro
    const { row: prodRow } = await getOrInsert(
      client,
      'SELECT productkey FROM product WHERE productdescription = $1 LIMIT 1',
      ['Mensualidad Club Tamanaco'],
      `INSERT INTO product (productdescription, productobservation, productdate, productprice)
       VALUES ($1, $2, NOW(), $3) RETURNING productkey`,
      ['Mensualidad Club Tamanaco', 'Cuota mensual ordinaria de afiliado', 80.0],
    );
    monthlyProductKey = prodRow.productkey;

    // Obtener clubes y categorías existentes
    const clubRes = await client.query('SELECT clubkey, clubname FROM club');
    const clubs = Object.fromEntries(clubRes.rows.map((r) => [r.clubname, r.clubkey]));
    const catRes = await client.query('SELECT catkey, categoryname FROM tenniscategory');
    const cats = Object.fromEntries(catRes.rows.map((r) => [r.categoryname, r.catkey]));

    // Mapear jugadores ya existentes (Carlos..Mateo)
    const existingEmails = await client.query(`
      SELECT e.address, e.player_profilekey, a.accountkey
      FROM email e
      LEFT JOIN account a ON a.player_profilekey = e.player_profilekey
      WHERE e.player_profilekey IS NOT NULL
    `);
    for (const r of existingEmails.rows) {
      idsByEmail[r.address.toLowerCase()] = r.player_profilekey;
      if (r.accountkey) accountsByEmail[r.address.toLowerCase()] = r.accountkey;
    }

    const newPlayers = [
      {
        firstName: 'Sebastián',
        secondName: 'Andrés',
        firstLastname: 'Vargas',
        secondLastname: 'Méndez',
        birthday: '1994-05-14',
        sex: 'M',
        placeKey: 205,
        docType: 'V',
        docNumber: '25991101',
        email: 'sebastian.vargas@tamanaco.com',
        phone: { areaCode: '+58', operatorCode: '414', phoneNumber: '4455661' },
        club: 'Club Tamanaco',
        cat: '1ra Categoría Masculino',
        pos: 2,
        accountNumber: 100006,
        creditLimit: 100.0,
        statusKey: 1,
        stats: { played: 15, won: 11, lost: 4, setsWon: 24, setsLost: 11, gamesWon: 175, gamesLost: 120 },
      },
      {
        firstName: 'Diego',
        secondName: 'Rafael',
        firstLastname: 'Navarro',
        secondLastname: 'Paredes',
        birthday: '1993-09-02',
        sex: 'M',
        placeKey: 209,
        docType: 'V',
        docNumber: '24778802',
        email: 'diego.navarro@tamanaco.com',
        phone: { areaCode: '+58', operatorCode: '412', phoneNumber: '7788992' },
        club: 'Caracas Country Club',
        cat: '1ra Categoría Masculino',
        pos: 4,
        accountNumber: 100007,
        creditLimit: 50.0,
        statusKey: 2,
        stats: { played: 9, won: 5, lost: 4, setsWon: 12, setsLost: 10, gamesWon: 108, gamesLost: 99 },
      },
      {
        firstName: 'Sofía',
        secondName: 'Elena',
        firstLastname: 'Castillo',
        secondLastname: 'Rivas',
        birthday: '1999-03-21',
        sex: 'F',
        placeKey: 205,
        docType: 'V',
        docNumber: '28665503',
        email: 'sofia.castillo@tamanaco.com',
        phone: { areaCode: '+58', operatorCode: '424', phoneNumber: '1122333' },
        club: 'Club Tamanaco',
        cat: '1ra Categoría Femenino',
        pos: 3,
        accountNumber: 100008,
        creditLimit: 100.0,
        statusKey: 1,
        stats: { played: 11, won: 7, lost: 4, setsWon: 16, setsLost: 10, gamesWon: 122, gamesLost: 101 },
      },
      {
        firstName: 'Gabriel',
        secondName: 'José',
        firstLastname: 'Morales',
        secondLastname: 'Quintero',
        birthday: '1997-12-08',
        sex: 'M',
        placeKey: 211,
        docType: 'V',
        docNumber: '27334404',
        email: 'gabriel.morales@tamanaco.com',
        phone: { areaCode: '+58', operatorCode: '414', phoneNumber: '6677884' },
        club: 'Lagunita Country Club',
        cat: '2da Categoría Masculino',
        pos: 1,
        accountNumber: 100009,
        creditLimit: 100.0,
        statusKey: 1,
        stats: { played: 13, won: 9, lost: 4, setsWon: 20, setsLost: 11, gamesWon: 151, gamesLost: 118 },
      },
      {
        firstName: 'Lucía',
        secondName: 'Isabel',
        firstLastname: 'Fernández',
        secondLastname: 'Gómez',
        birthday: '2002-06-11',
        sex: 'F',
        placeKey: 209,
        docType: 'V',
        docNumber: '29556605',
        email: 'lucia.fernandez@tamanaco.com',
        phone: { areaCode: '+58', operatorCode: '412', phoneNumber: '9900115' },
        club: 'Club Tamanaco',
        cat: '1ra Categoría Femenino',
        pos: 4,
        accountNumber: 100010,
        creditLimit: 100.0,
        statusKey: 1,
        stats: { played: 7, won: 4, lost: 3, setsWon: 9, setsLost: 7, gamesWon: 84, gamesLost: 73 },
      },
    ];

    for (const p of newPlayers) {
      let playerKey = idsByEmail[p.email];
      if (!playerKey) {
        const res = await client.query(
          `INSERT INTO player (firstname, secondname, firstlastname, secondlastname, birthday, sex, place_placekey)
           VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING profilekey`,
          [p.firstName, p.secondName, p.firstLastname, p.secondLastname, p.birthday, p.sex, p.placeKey],
        );
        playerKey = res.rows[0].profilekey;
        idsByEmail[p.email] = playerKey;

        await client.query(
          `INSERT INTO identitydocument (type, docnumber, player_profilekey) VALUES ($1, $2, $3)`,
          [p.docType, p.docNumber, playerKey],
        );
        await client.query(
          `INSERT INTO email (address, player_profilekey) VALUES ($1, $2)`,
          [p.email, playerKey],
        );
        await client.query(
          `INSERT INTO phone (areacode, operatorcode, phonenumber, player_profilekey) VALUES ($1, $2, $3, $4)`,
          [p.phone.areaCode, p.phone.operatorCode, p.phone.phoneNumber, playerKey],
        );
        if (clubs[p.club]) {
          await client.query(
            `INSERT INTO playerclub (player_profilekey, club_clubkey) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
            [playerKey, clubs[p.club]],
          );
        }
        await client.query(
          `INSERT INTO playerstatus (playerstatusdate, status_statuskey, player_profilekey) VALUES (NOW(), $1, $2)`,
          [p.statusKey, playerKey],
        );
        const accRes = await client.query(
          `INSERT INTO account (accountnumber, statusaccount, balance, creditlimit, currency, lastpaymentdate, createdat, updatedat, player_profilekey)
           VALUES ($1, 'ACTIVE', 0.00, $2, 'USD', NOW(), NOW(), NOW(), $3) RETURNING accountkey`,
          [p.accountNumber, p.creditLimit, playerKey],
        );
        accountsByEmail[p.email] = accRes.rows[0].accountkey;

        await client.query(
          `INSERT INTO stats (matchesplayed, matcheswon, matcheslost, setswon, setslost, gameswon, gameslost, player_profilekey)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [p.stats.played, p.stats.won, p.stats.lost, p.stats.setsWon, p.stats.setsLost, p.stats.gamesWon, p.stats.gamesLost, playerKey],
        );
        console.log(`  + Jugador creado: ${p.firstName} ${p.firstLastname} (#${playerKey})`);
      }
    }

    // Asegurar rankings completos en 1ra Categoría Masculino (catKey=1) y Dobles Mixto (catKey=4)
    const cat1Key = cats['1ra Categoría Masculino'] || 1;
    const cat2Key = cats['2da Categoría Masculino'] || 2;
    const cat3Key = cats['1ra Categoría Femenino'] || 3;
    const cat4Key = cats['Dobles Mixto'] || 4;

    const rankingsCat1 = [
      ['carlos.mendoza@tamanaco.com', 1],
      ['sebastian.vargas@tamanaco.com', 2],
      ['alejandro.torres@tamanaco.com', 3],
      ['diego.navarro@tamanaco.com', 4],
      ['gabriel.morales@tamanaco.com', 5],
      ['mateo.briceno@tamanaco.com', 6],
      ['valentina.herrera@tamanaco.com', 7],
      ['camila.rojas@tamanaco.com', 8],
    ];
    for (const [email, pos] of rankingsCat1) {
      const pk = idsByEmail[email];
      if (!pk) continue;
      await client.query(
        `INSERT INTO playertenniscategory (rankingposition, lastupdate, player_profilekey, tenniscategory_catkey)
         VALUES ($1, NOW(), $2, $3)
         ON CONFLICT (player_profilekey, tenniscategory_catkey) DO NOTHING`,
        [pos, pk, cat1Key],
      );
    }

    // Rankings extra en 2da Masc, 1ra Fem y Dobles Mixto
    const extraRankings = [
      ['gabriel.morales@tamanaco.com', cat2Key, 1],
      ['mateo.briceno@tamanaco.com', cat2Key, 2],
      ['sofia.castillo@tamanaco.com', cat2Key, 3],
      ['lucia.fernandez@tamanaco.com', cat2Key, 4],
      ['sofia.castillo@tamanaco.com', cat3Key, 3],
      ['lucia.fernandez@tamanaco.com', cat3Key, 4],
      ['carlos.mendoza@tamanaco.com', cat4Key, 2],
      ['sebastian.vargas@tamanaco.com', cat4Key, 3],
      ['sofia.castillo@tamanaco.com', cat4Key, 4],
    ];
    for (const [email, ck, pos] of extraRankings) {
      const pk = idsByEmail[email];
      if (!pk) continue;
      await client.query(
        `INSERT INTO playertenniscategory (rankingposition, lastupdate, player_profilekey, tenniscategory_catkey)
         VALUES ($1, NOW(), $2, $3)
         ON CONFLICT (player_profilekey, tenniscategory_catkey) DO NOTHING`,
        [pos, pk, ck],
      );
    }

    await client.query('COMMIT');
    return { idsByEmail, accountsByEmail, monthlyProductKey, cats };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    await client.end().catch(() => {});
  }
}

function makeSets(pairs) {
  return pairs.map(([g1, g2, tb], idx) => {
    const base = { setNumber: idx + 1, gamesPlayerOne: g1, gamesPlayerTwo: g2 };
    if (tb) {
      if (tb.super) {
        return { ...base, superTieBreak: true, tiePlayerOne: tb.t1, tiePlayerTwo: tb.t2 };
      }
      return { ...base, tieBreak: true, tiePlayerOne: tb.t1, tiePlayerTwo: tb.t2 };
    }
    return base;
  });
}

(async () => {
  console.log(`Conectando a ${useTest ? 'TEST' : 'DEV/NEON'} (${parsed.hostname}${parsed.pathname})...`);
  const { idsByEmail, accountsByEmail, monthlyProductKey, cats } = await seedPlayersAndRankings();

  // Cambiar cwd a api-tamanaco para que ConfigModule lea .env correctamente
  process.chdir(apiRoot);
  require(path.join(apiRoot, 'node_modules', 'reflect-metadata'));
  const { NestFactory } = require(path.join(apiRoot, 'node_modules', '@nestjs/core'));
  const { AppModule } = require(path.join(apiRoot, 'dist', 'app.module'));
  const { TournamentsService } = require(path.join(apiRoot, 'dist', 'tournaments', 'services', 'tournaments.service'));
  const { ParticipationsService } = require(path.join(apiRoot, 'dist', 'tournaments', 'services', 'participations.service'));
  const { TemplateGeneratorService } = require(path.join(apiRoot, 'dist', 'tournaments', 'services', 'template-generator.service'));
  const { StagesService } = require(path.join(apiRoot, 'dist', 'tournaments', 'services', 'stages.service'));
  const { StageEngineService } = require(path.join(apiRoot, 'dist', 'tournaments', 'services', 'stage-engine.service'));
  const { MatchesService } = require(path.join(apiRoot, 'dist', 'tournaments', 'services', 'matches.service'));
  const { TournamentsSelfService } = require(path.join(apiRoot, 'dist', 'tournaments', 'services', 'tournaments-self.service'));
  const { ChargesService } = require(path.join(apiRoot, 'dist', 'payments', 'services', 'charges.service'));
  const { DataSource } = require(path.join(apiRoot, 'node_modules', 'typeorm'));

  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });

  const tournamentsService = app.get(TournamentsService);
  const participationsService = app.get(ParticipationsService);
  const templateService = app.get(TemplateGeneratorService);
  const stagesService = app.get(StagesService);
  const stageEngine = app.get(StageEngineService);
  const matchesService = app.get(MatchesService);
  const selfService = app.get(TournamentsSelfService);
  const standingsService = app.get(
    require(path.join(apiRoot, 'dist', 'tournaments', 'services', 'standings.service')).StandingsService,
  );
  const chargesService = app.get(ChargesService);
  const dataSource = app.get(DataSource);

  const pid = (email) => idsByEmail[email];
  const recordedWarnings = [];

  try {
    // Asegurar cargo real de $80.00 en Diego Navarro (límite 50 -> Moroso real en BD)
    const diegoAccountKey = accountsByEmail['diego.navarro@tamanaco.com'];
    if (diegoAccountKey && monthlyProductKey) {
      const existingDiegoCharge = await dataSource.query(
        'SELECT chargekey FROM charge WHERE account_accountkey = $1 AND product_productkey = $2 LIMIT 1',
        [diegoAccountKey, monthlyProductKey],
      );
      if (existingDiegoCharge.length === 0) {
        await chargesService.create({
          account_accountKey: diegoAccountKey,
          product_productKey: monthlyProductKey,
          chargeAmount: 80,
        });
        console.log(`  + Cargo $80.00 creado en cuenta #${diegoAccountKey} (Diego Navarro -> Moroso)`);
      }
    }

    const ensureTournament = async (name, spec) => {
      const all = await tournamentsService.findAll({});
      const found = all.find((t) => t.tourName === name);
      if (found) {
        await tournamentsService.update(found.tourKey, {
          status: spec.status,
          defaultFee: spec.defaultFee,
          tourDescription: spec.tourDescription,
          startDate: spec.startDate ? new Date(spec.startDate) : undefined,
          endDate: spec.endDate ? new Date(spec.endDate) : undefined,
        });
        return found.tourKey;
      }
      const created = await tournamentsService.create({
        tourName: name,
        tourDescription: spec.tourDescription,
        startDate: spec.startDate ? new Date(spec.startDate) : null,
        endDate: spec.endDate ? new Date(spec.endDate) : null,
        status: spec.status,
        modality: spec.modality,
        defaultFee: spec.defaultFee,
        categoryKey: spec.categoryKey,
      });
      return created.tourKey;
    };

    const ensureSinglesParticipants = async (tourKey, emails) => {
      const existing = await participationsService.findByTournament(tourKey);
      const existingPlayers = new Set(existing.map((p) => p.player_profileKey).filter(Boolean));
      for (const email of emails) {
        const pk = pid(email);
        if (!pk || existingPlayers.has(pk)) continue;
        const res = await participationsService.register(tourKey, { playerKey: pk });
        if (res.warnings?.length) {
          recordedWarnings.push({ tourKey, email, warnings: res.warnings });
        }
      }
    };

    const ensureDoublesPairs = async (tourKey, pairs) => {
      const existing = await participationsService.findByTournament(tourKey);
      const existingKeys = new Set(
        existing.map((p) =>
          (p.players || []).map((pl) => pl.profileKey).sort((a, b) => a - b).join('-'),
        ),
      );
      for (const [e1, e2] of pairs) {
        const p1 = pid(e1);
        const p2 = pid(e2);
        const sig = [p1, p2].sort((a, b) => a - b).join('-');
        if (!p1 || !p2 || existingKeys.has(sig)) continue;
        const res = await participationsService.register(tourKey, { playerOneKey: p1, playerTwoKey: p2 });
        if (res.warnings?.length) {
          recordedWarnings.push({ tourKey, pair: [e1, e2], warnings: res.warnings });
        }
      }
    };

    // ------------------------------------------------------------------
    // 1. Copa Apertura Tamanaco 2026 — GROUPS_TO_KNOCKOUT (8 jugadores, 10/12 partidos)
    // ------------------------------------------------------------------
    const t1Key = await ensureTournament('Copa Apertura Tamanaco 2026', {
      status: 'IN_PROGRESS',
      modality: 'SINGLES',
      defaultFee: 35,
      categoryKey: cats['1ra Categoría Masculino'] || 1,
      tourDescription: 'Torneo oficial con Fase de Grupos (A y B) clasificando al Cuadro Principal + 3er puesto.',
      startDate: '2026-03-15',
      endDate: '2026-03-29',
    });
    await ensureSinglesParticipants(t1Key, [
      'carlos.mendoza@tamanaco.com',
      'sebastian.vargas@tamanaco.com',
      'alejandro.torres@tamanaco.com',
      'diego.navarro@tamanaco.com',
      'gabriel.morales@tamanaco.com',
      'mateo.briceno@tamanaco.com',
      'valentina.herrera@tamanaco.com',
      'camila.rojas@tamanaco.com',
    ]);
    let g1 = await stagesService.getTournamentGraph(t1Key);
    if (g1.stages.length === 0) {
      await templateService.applyTemplate(t1Key, {
        template: 'GROUPS_TO_KNOCKOUT',
        controlMode: 'SEMI_MANUAL',
        assignAllParticipants: true,
        stageConfig: {
          groupCount: 2,
          advanceCount: 2,
          hasThirdPlaceMatch: true,
          pointsPerWin: 3,
          pointsPerWalkoverLoss: 0,
        },
      });
      g1 = await stagesService.getTournamentGraph(t1Key);
    }

    // Reparar sub-fases huérfanas del bug previo de cascade y regenerar con StageEngineService corregido
    const orphanGroups = g1.stages.filter(
      (s) => s.parentStageKey == null && s.tournamentStageType === 'GROUP',
    );
    if (orphanGroups.length > 0) {
      const orphanIds = orphanGroups.map((s) => s.tournamentStageKey);
      await dataSource.query(
        'DELETE FROM tournamentstage WHERE tournamentstagekey = ANY($1::int[])',
        [orphanIds],
      );
      g1 = await stagesService.getTournamentGraph(t1Key);
      console.log(`  ~ Limpiadas ${orphanIds.length} sub-fases huérfanas de Torneo #${t1Key}`);
    }

    const groupStage1 = g1.stages.find((s) => s.parentStageKey == null && s.format === 'ROUND_ROBIN');
    let subGroups1 = g1.stages
      .filter((s) => s.parentStageKey === groupStage1?.tournamentStageKey)
      .sort((a, b) => a.stageOrder - b.stageOrder);

    if (groupStage1 && subGroups1.length === 0) {
      await stageEngine.generate(t1Key, groupStage1.tournamentStageKey, true);
      g1 = await stagesService.getTournamentGraph(t1Key);
      subGroups1 = g1.stages
        .filter((s) => s.parentStageKey === groupStage1.tournamentStageKey)
        .sort((a, b) => a.stageOrder - b.stageOrder);
    }

    const t1PlayedCount = subGroups1
      .flatMap((sg) => sg.matches || [])
      .filter((m) => ['COMPLETED', 'WALKOVER', 'RETIRED'].includes(m.status)).length;

    if (subGroups1.length > 0 && t1PlayedCount === 0) {
      const scorePresets = [
        { status: 'COMPLETED', sets: makeSets([[6, 3], [6, 4]]) },
        { status: 'COMPLETED', sets: makeSets([[7, 6, { t1: 7, t2: 4 }], [4, 6], [10, 8, { super: true, t1: 10, t2: 8 }]]) },
        { status: 'COMPLETED', sets: makeSets([[6, 2], [6, 1]]) },
        { status: 'WALKOVER', winnerSlot: 1 },
        { status: 'COMPLETED', sets: makeSets([[3, 6], [6, 4], [7, 5]]) },
      ];

      for (const sg of subGroups1) {
        const pending = sg.matches.filter((m) => m.status === 'PENDING' && !m.isBye);
        // Dejar el último partido de cada grupo PENDING para que el usuario lo cargue y promueva
        const toPlay = pending.slice(0, Math.max(0, pending.length - 1));
        for (let i = 0; i < toPlay.length; i++) {
          const preset = scorePresets[i % scorePresets.length];
          await matchesService.recordResult(t1Key, toPlay[i].matchKey, preset);
        }
      }
      console.log(`  + Torneo 1 listo (#${t1Key}): GROUPS_TO_KNOCKOUT (${subGroups1.length} grupos con parentStageKey=${groupStage1.tournamentStageKey}, 10/12 partidos jugados)`);
    }

    if (groupStage1) {
      const st1 = await standingsService.getStageStandings(t1Key, groupStage1.tournamentStageKey);
      console.log(
        `  ~ Standings Torneo #${t1Key}:`,
        st1.groups.map((g) => `${g.groupName} (${g.rows.length} filas, líder=${g.rows[0]?.label} ${g.rows[0]?.points}pts)`).join(' | '),
      );
    }

    // ------------------------------------------------------------------
    // 2. Masters Tamanaco Eliminación Directa 2026 — SINGLE_ELIMINATION (6 jugadores, 2 BYEs)
    // ------------------------------------------------------------------
    const t2Key = await ensureTournament('Masters Tamanaco Eliminación Directa 2026', {
      status: 'IN_PROGRESS',
      modality: 'SINGLES',
      defaultFee: 40,
      categoryKey: cats['1ra Categoría Masculino'] || 1,
      tourDescription: 'Cuadro de eliminación directa de 8 slots con 2 byes por ranking (Seeds #1 y #2) y 3er puesto.',
      startDate: '2026-04-05',
      endDate: '2026-04-12',
    });
    await ensureSinglesParticipants(t2Key, [
      'carlos.mendoza@tamanaco.com',
      'sebastian.vargas@tamanaco.com',
      'alejandro.torres@tamanaco.com',
      'diego.navarro@tamanaco.com',
      'gabriel.morales@tamanaco.com',
      'mateo.briceno@tamanaco.com',
    ]);
    let g2 = await stagesService.getTournamentGraph(t2Key);
    if (g2.stages.length === 0) {
      await templateService.applyTemplate(t2Key, {
        template: 'SINGLE_ELIMINATION',
        controlMode: 'AUTO',
        assignAllParticipants: true,
        stageConfig: { hasThirdPlaceMatch: true },
      });
      g2 = await stagesService.getTournamentGraph(t2Key);
      const koStage = g2.stages[0];
      await stageEngine.generate(t2Key, koStage.tournamentStageKey, false);
      g2 = await stagesService.getTournamentGraph(t2Key);

      const stage = g2.stages[0];
      const r1Pending = stage.matches.filter((m) => m.roundNumber === 1 && !m.isBye && m.status === 'PENDING');
      for (const m of r1Pending) {
        await matchesService.recordResult(t2Key, m.matchKey, {
          status: 'COMPLETED',
          sets: makeSets([[6, 4], [7, 5]]),
        });
      }
      // Recargar y jugar la semifinal que NO incluya a Carlos Mendoza para dejarlo listo en su SF
      g2 = await stagesService.getTournamentGraph(t2Key);
      const carlosPk = pid('carlos.mendoza@tamanaco.com');
      const sfs = g2.stages[0].matches.filter((m) => m.roundNumber === 2 && !m.isBye && m.status === 'PENDING');
      const nonCarlosSf = sfs.find((m) => {
        const hasCarlos = (m.playerMatches || []).some((pm) => pm.player?.profileKey === carlosPk) ||
          (m.slots || []).some((sl) => sl.label?.includes('Carlos Mendoza'));
        return !hasCarlos;
      }) || sfs[sfs.length - 1];
      if (nonCarlosSf) {
        await matchesService.recordResult(t2Key, nonCarlosSf.matchKey, {
          status: 'COMPLETED',
          sets: makeSets([[6, 3], [4, 6], [6, 2]]),
        });
      }
      console.log(`  + Torneo 2 listo (#${t2Key}): SINGLE_ELIMINATION (QF + 1 SF jugadas)`);
    }

    // ------------------------------------------------------------------
    // 3. Abierto de Dobles Mixto Tamanaco 2026 — DOUBLES OPEN ($45.01 -> split 22.51/22.50, 0 fases)
    // ------------------------------------------------------------------
    const t3Key = await ensureTournament('Abierto de Dobles Mixto Tamanaco 2026', {
      status: 'OPEN',
      modality: 'DOUBLES',
      defaultFee: 45.01,
      categoryKey: cats['Dobles Mixto'] || 4,
      tourDescription: 'Inscripciones abiertas para parejas mixtas. Cuota impar $45.01 para verificar división exacta 50/50 ($22.51 / $22.50).',
      startDate: '2026-05-01',
      endDate: '2026-05-15',
    });
    await ensureDoublesPairs(t3Key, [
      ['carlos.mendoza@tamanaco.com', 'valentina.herrera@tamanaco.com'],
      ['sebastian.vargas@tamanaco.com', 'sofia.castillo@tamanaco.com'],
    ]);
    console.log(`  + Torneo 3 listo (#${t3Key}): DOUBLES OPEN ($45.01 split 50/50, sin fases)`);

    // ------------------------------------------------------------------
    // 4. Copa Consolación Doble Eliminación 2026 — DOUBLE_ELIMINATION (4 jugadores, R1 jugada)
    // ------------------------------------------------------------------
    const t4Key = await ensureTournament('Copa Consolación Doble Eliminación 2026', {
      status: 'IN_PROGRESS',
      modality: 'SINGLES',
      defaultFee: 25,
      categoryKey: cats['2da Categoría Masculino'] || 2,
      tourDescription: 'Torneo de doble eliminación donde los perdedores de la Ronda 1 pasan automáticamente a Consolación.',
      startDate: '2026-04-18',
      endDate: '2026-04-26',
    });
    await ensureSinglesParticipants(t4Key, [
      'gabriel.morales@tamanaco.com',
      'mateo.briceno@tamanaco.com',
      'sofia.castillo@tamanaco.com',
      'lucia.fernandez@tamanaco.com',
    ]);
    let g4 = await stagesService.getTournamentGraph(t4Key);
    if (g4.stages.length === 0) {
      await templateService.applyTemplate(t4Key, {
        template: 'DOUBLE_ELIMINATION',
        controlMode: 'SEMI_MANUAL',
        assignAllParticipants: true,
        stageConfig: { includeConsolation: true },
      });
      g4 = await stagesService.getTournamentGraph(t4Key);
      const deStage = g4.stages[0];
      await stageEngine.generate(t4Key, deStage.tournamentStageKey, false);
      g4 = await stagesService.getTournamentGraph(t4Key);

      const mainR1 = g4.stages[0].matches.filter((m) => m.roundNumber === 1 && m.status === 'PENDING' && !m.isBye);
      for (const m of mainR1) {
        await matchesService.recordResult(t4Key, m.matchKey, {
          status: 'COMPLETED',
          sets: makeSets([[6, 2], [6, 3]]),
        });
      }
      console.log(`  + Torneo 4 listo (#${t4Key}): DOUBLE_ELIMINATION (R1 jugada -> consolación)`);
    }

    // ------------------------------------------------------------------
    // 5. Torneo Femenino Primavera 2026 (tourKey=2) — SWISS (4 jugadoras, R1 1/2 jugado)
    // ------------------------------------------------------------------
    const t5Key = await ensureTournament('Torneo Femenino Primavera 2026', {
      status: 'OPEN',
      modality: 'SINGLES',
      defaultFee: 30,
      categoryKey: cats['1ra Categoría Femenino'] || 3,
      tourDescription: 'Competencia singles femenina bajo Sistema Suizo a 3 rondas.',
      startDate: '2026-04-10',
      endDate: '2026-04-20',
    });
    await ensureSinglesParticipants(t5Key, [
      'valentina.herrera@tamanaco.com',
      'camila.rojas@tamanaco.com',
      'sofia.castillo@tamanaco.com',
      'lucia.fernandez@tamanaco.com',
    ]);
    let g5 = await stagesService.getTournamentGraph(t5Key);
    if (g5.stages.length === 0) {
      await templateService.applyTemplate(t5Key, {
        template: 'SWISS',
        controlMode: 'AUTO',
        assignAllParticipants: true,
        stageConfig: { swissRounds: 3 },
      });
      g5 = await stagesService.getTournamentGraph(t5Key);
      const swStage = g5.stages[0];
      await stageEngine.generate(t5Key, swStage.tournamentStageKey, false);
      g5 = await stagesService.getTournamentGraph(t5Key);

      const swPending = g5.stages[0].matches.filter((m) => m.status === 'PENDING' && !m.isBye);
      if (swPending.length > 0) {
        await matchesService.recordResult(t5Key, swPending[0].matchKey, {
          status: 'COMPLETED',
          sets: makeSets([[6, 4], [3, 6], [6, 3]]),
        });
      }
      console.log(`  + Torneo 5 listo (#${t5Key}): SWISS (R1 1/2 jugado)`);
    }

    // ------------------------------------------------------------------
    // Verificación final
    // ------------------------------------------------------------------
    const allTours = await tournamentsService.findAll({});
    console.log('\n=== RESUMEN FINAL DE TORNEOS EN NEON DEV ===');
    for (const t of allTours) {
      const g = await stagesService.getTournamentGraph(t.tourKey);
      const allMatches = g.stages.flatMap((s) => s.matches || []);
      const played = allMatches.filter((m) => ['COMPLETED', 'WALKOVER', 'RETIRED'].includes(m.status)).length;
      const byes = allMatches.filter((m) => m.isBye || m.status === 'BYE').length;
      const pending = allMatches.filter((m) => m.status === 'PENDING' && !m.isBye).length;
      console.log(
        `  #${t.tourKey} | ${t.tourName} | ${t.modality} | ${t.status} | $${t.defaultFee.toFixed(2)} | inscritos=${t.participantsCount} | fases=${g.stages.length} | partidos(jug=${played}, bye=${byes}, pend=${pending})`,
      );
    }

    const carlosSelf = await selfService.getMyTournaments({
      profileKey: 3,
      email: 'carlos.mendoza@tamanaco.com',
      playerKey: pid('carlos.mendoza@tamanaco.com'),
      displayName: 'Carlos Mendoza',
      roles: ['PLAYER'],
      permissions: ['players:read_self', 'payments:read_self', 'tournaments:read_self'],
      player: null,
    });
    console.log(`\nCarlos Mendoza ("Mis Torneos"): ${carlosSelf.length} torneos visibles`);
    for (const cs of carlosSelf) {
      console.log(`  - ${cs.tourName} (${cs.modality}, ${cs.myLabel})`);
    }
    if (recordedWarnings.length > 0) {
      console.log('\nAlertas financieras devueltas en inscripción:', JSON.stringify(recordedWarnings, null, 2));
    }
  } finally {
    await app.close();
  }
})().catch((err) => {
  console.error('SEED_TOURNAMENTS_DEMO_FAILED:', err);
  process.exit(1);
});
