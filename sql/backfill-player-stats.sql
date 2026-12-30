-- =============================================================================
-- Backfill DML idempotente para Neon (dev / prod) — SPEC-041
-- Sincroniza la tabla Stats con todo el historial real de partidos oficiales
-- (Singles + Dobles, excluye BYE; cuenta COMPLETED, WALKOVER y RETIRED).
-- NO ejecuta DDL ni drop.sql; seguro para bases de datos con datos reales.
-- =============================================================================

WITH latest_status AS (
    SELECT DISTINCT ON (rsm.Match_matchKey)
        rsm.Match_matchKey AS match_key,
        ms.statusName AS status_name
    FROM RecordStatusMatch rsm
    JOIN MatchStatus ms ON ms.matchStatusKey = rsm.MatchStatus_matchStatusKey
    ORDER BY rsm.Match_matchKey, rsm.dateRecordStatusMatch DESC, rsm.recordStatusMatchKey DESC
),
terminal_matches AS (
    SELECT
        m.matchKey AS match_key,
        m.winnerParticipationKey AS winner_par_key
    FROM Match m
    JOIN latest_status ls ON ls.match_key = m.matchKey
    WHERE m.isBye = FALSE
      AND ls.status_name IN ('COMPLETED', 'WALKOVER', 'RETIRED')
),
match_sets_by_slot AS (
    SELECT
        s.Match_matchKey AS match_key,
        COUNT(*) FILTER (
            WHERE (s.gamesPlayerOne > s.gamesPlayerTwo)
               OR (s.gamesPlayerOne = s.gamesPlayerTwo AND (COALESCE(s.tieBreak, FALSE) OR COALESCE(s.superTieBreak, FALSE)) AND COALESCE(s.tiePlayerOne, 0) > COALESCE(s.tiePlayerTwo, 0))
        )::INT AS sets_s1,
        COUNT(*) FILTER (
            WHERE (s.gamesPlayerTwo > s.gamesPlayerOne)
               OR (s.gamesPlayerOne = s.gamesPlayerTwo AND (COALESCE(s.tieBreak, FALSE) OR COALESCE(s.superTieBreak, FALSE)) AND COALESCE(s.tiePlayerTwo, 0) > COALESCE(s.tiePlayerOne, 0))
        )::INT AS sets_s2,
        COALESCE(SUM(s.gamesPlayerOne), 0)::INT AS games_s1,
        COALESCE(SUM(s.gamesPlayerTwo), 0)::INT AS games_s2
    FROM Set s
    GROUP BY s.Match_matchKey
),
player_match_entries AS (
    SELECT
        pm.Player_profileKey AS player_key,
        tm.match_key,
        pm.slotNumber AS slot_number,
        tm.winner_par_key,
        wp.Player_profileKey AS winner_player_key,
        wp.Double_doubleKey AS winner_double_key,
        NULL::INT AS my_double_key,
        COALESCE(ms.sets_s1, 0) AS sets_s1,
        COALESCE(ms.sets_s2, 0) AS sets_s2,
        COALESCE(ms.games_s1, 0) AS games_s1,
        COALESCE(ms.games_s2, 0) AS games_s2
    FROM terminal_matches tm
    JOIN PlayerMatch pm ON pm.Match_matchKey = tm.match_key AND pm.Player_profileKey IS NOT NULL
    LEFT JOIN Participation wp ON wp.parKey = tm.winner_par_key
    LEFT JOIN match_sets_by_slot ms ON ms.match_key = tm.match_key

    UNION ALL

    SELECT
        pd.Player_profileKey AS player_key,
        tm.match_key,
        pm.slotNumber AS slot_number,
        tm.winner_par_key,
        wp.Player_profileKey AS winner_player_key,
        wp.Double_doubleKey AS winner_double_key,
        pm.Double_doubleKey AS my_double_key,
        COALESCE(ms.sets_s1, 0) AS sets_s1,
        COALESCE(ms.sets_s2, 0) AS sets_s2,
        COALESCE(ms.games_s1, 0) AS games_s1,
        COALESCE(ms.games_s2, 0) AS games_s2
    FROM terminal_matches tm
    JOIN PlayerMatch pm ON pm.Match_matchKey = tm.match_key AND pm.Double_doubleKey IS NOT NULL
    JOIN PlayerDouble pd ON pd.Double_doubleKey = pm.Double_doubleKey
    LEFT JOIN Participation wp ON wp.parKey = tm.winner_par_key
    LEFT JOIN match_sets_by_slot ms ON ms.match_key = tm.match_key
),
oriented_entries AS (
    SELECT
        e.player_key,
        e.match_key,
        CASE WHEN e.slot_number = 1 THEN e.sets_s1 ELSE e.sets_s2 END AS sets_for,
        CASE WHEN e.slot_number = 1 THEN e.sets_s2 ELSE e.sets_s1 END AS sets_against,
        CASE WHEN e.slot_number = 1 THEN e.games_s1 ELSE e.games_s2 END AS games_for,
        CASE WHEN e.slot_number = 1 THEN e.games_s2 ELSE e.games_s1 END AS games_against,
        CASE
            WHEN e.winner_par_key IS NOT NULL THEN
                (COALESCE(e.winner_player_key = e.player_key, FALSE)
                 OR COALESCE(e.my_double_key IS NOT NULL AND e.winner_double_key = e.my_double_key, FALSE))
            ELSE
                (CASE WHEN e.slot_number = 1 THEN e.sets_s1 ELSE e.sets_s2 END)
                > (CASE WHEN e.slot_number = 1 THEN e.sets_s2 ELSE e.sets_s1 END)
        END AS did_win
    FROM player_match_entries e
),
dedup_entries AS (
    SELECT DISTINCT ON (player_key, match_key)
        player_key,
        match_key,
        sets_for,
        sets_against,
        games_for,
        games_against,
        did_win
    FROM oriented_entries
    ORDER BY player_key, match_key, did_win DESC
),
aggregated AS (
    SELECT
        p.profileKey AS player_key,
        COUNT(d.match_key)::INT AS matches_played,
        COUNT(d.match_key) FILTER (WHERE d.did_win)::INT AS matches_won,
        COUNT(d.match_key) FILTER (WHERE NOT d.did_win)::INT AS matches_lost,
        COALESCE(SUM(d.sets_for), 0)::INT AS sets_won,
        COALESCE(SUM(d.sets_against), 0)::INT AS sets_lost,
        COALESCE(SUM(d.games_for), 0)::INT AS games_won,
        COALESCE(SUM(d.games_against), 0)::INT AS games_lost
    FROM Player p
    LEFT JOIN dedup_entries d ON d.player_key = p.profileKey
    GROUP BY p.profileKey
)
INSERT INTO Stats (
    matchesPlayed,
    matchesWon,
    matchesLost,
    averageMatchesWon,
    setsWon,
    setsLost,
    averageSetsWon,
    gamesWon,
    gamesLost,
    averageGamesWon,
    Player_profileKey,
    Participation_parKey
)
SELECT
    a.matches_played,
    a.matches_won,
    a.matches_lost,
    CASE WHEN a.matches_played > 0
         THEN ROUND((a.matches_won::NUMERIC / a.matches_played::NUMERIC) * 100.0, 2)
         ELSE 0.00 END,
    a.sets_won,
    a.sets_lost,
    CASE WHEN (a.sets_won + a.sets_lost) > 0
         THEN ROUND((a.sets_won::NUMERIC / (a.sets_won + a.sets_lost)::NUMERIC) * 100.0, 2)
         ELSE 0.00 END,
    a.games_won,
    a.games_lost,
    CASE WHEN (a.games_won + a.games_lost) > 0
         THEN ROUND((a.games_won::NUMERIC / (a.games_won + a.games_lost)::NUMERIC) * 100.0, 2)
         ELSE 0.00 END,
    a.player_key,
    NULL
FROM aggregated a
ON CONFLICT (Player_profileKey) DO UPDATE SET
    matchesPlayed     = EXCLUDED.matchesPlayed,
    matchesWon        = EXCLUDED.matchesWon,
    matchesLost       = EXCLUDED.matchesLost,
    averageMatchesWon = EXCLUDED.averageMatchesWon,
    setsWon           = EXCLUDED.setsWon,
    setsLost          = EXCLUDED.setsLost,
    averageSetsWon    = EXCLUDED.averageSetsWon,
    gamesWon          = EXCLUDED.gamesWon,
    gamesLost         = EXCLUDED.gamesLost,
    averageGamesWon   = EXCLUDED.averageGamesWon;
