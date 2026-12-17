<?php
/* Partida em andamento, resultado final (estatísticas e pontos) e preferências. */
require __DIR__ . '/lib.php'; dm_post_only(); dm_session(); dm_check_csrf();
if (empty($_SESSION['email'])) dm_json(['error' => 'Entre na sua conta.'], 401);
$in = dm_input(); $act = (string)($in['action'] ?? '');
$res = dm_with_user($_SESSION['email'], function (array &$u) use ($in, $act) {
    if (!isset($u['stats'])) $u['stats'] = dm_empty_stats();
    switch ($act) {
        case 'save': {
            $g = $in['game'] ?? null; if (!is_array($g)) return ['error' => 'Partida inválida.'];
            $lvl = (int)($g['level'] ?? 0); $color = ($g['color'] ?? '') === 'b' ? 'b' : 'w'; $moves = $g['moves'] ?? [];
            if ($lvl < 1 || $lvl > 5 || !is_array($moves) || count($moves) > 400) return ['error' => 'Partida inválida.'];
            $clean = []; foreach ($moves as $m) { if (!is_array($m) || count($m) < 2 || count($m) > 14) return ['error' => 'Partida inválida.']; $row = []; foreach ($m as $s) { $s = (int)$s; if ($s < 0 || $s > 63) return ['error' => 'Partida inválida.']; $row[] = $s; } $clean[] = $row; }
            $u['game'] = ['mode' => ($g['mode'] ?? '') === '2p' ? '2p' : 'ai', 'level' => $lvl, 'color' => $color, 'hints' => !empty($g['hints']), 'hints_used' => !empty($g['hints_used']), 'undo_used' => !empty($g['undo_used']), 'moves' => $clean, 'at' => time()];
            return ['ok' => true];
        }
        case 'clear': $u['game'] = null; return ['ok' => true];
        case 'prefs': {
            $p = $in['prefs'] ?? []; if (!is_array($p)) return ['error' => 'Preferências inválidas.'];
            $theme = (string)($p['theme'] ?? 'madeira'); if (!in_array($theme, ['madeira', 'verde', 'azul', 'grafite'], true)) $theme = 'madeira';
            $u['prefs'] = ['theme' => $theme, 'sound' => !empty($p['sound']), 'hints' => !empty($p['hints'])]; return ['ok' => true];
        }
        case 'result': {
            $lvl = (int)($in['level'] ?? 0); $r = (string)($in['result'] ?? ''); $plies = (int)($in['plies'] ?? 0);
            if ($lvl < 1 || $lvl > 5 || !in_array($r, ['win', 'loss', 'draw'], true)) return ['error' => 'Resultado inválido.'];
            $st = &$u['stats']; $now = time();
            if ($now - (int)($st['last_result_at'] ?? 0) < 8) return ['error' => 'Resultado repetido.'];
            $assisted = !empty($in['hints']) || !empty($in['undo']); $pts = 0;
            if ($plies >= 8) { if ($r === 'win') $pts = $lvl * 10; elseif ($r === 'draw') $pts = $lvl * 3; if ($assisted) $pts = (int)floor($pts / 2); }
            $st['games']++; $st['last_result_at'] = $now;
            $k = $r === 'win' ? 'w' : ($r === 'loss' ? 'l' : 'd'); $st['by_level'][(string)$lvl][$k]++;
            if ($r === 'win') { $st['wins']++; $st['streak']++; $st['best_streak'] = max((int)$st['best_streak'], (int)$st['streak']); } elseif ($r === 'loss') { $st['losses']++; $st['streak'] = 0; } else $st['draws']++;
            $st['points'] += $pts; $u['game'] = null;
            return ['ok' => true, 'points' => $pts, 'stats' => $st];
        }
    }
    return ['error' => 'Ação inválida.'];
});
if ($res === null) dm_json(['error' => 'Falha ao acessar a sua conta.'], 500);
dm_json($res, isset($res['error']) ? 422 : 200);
