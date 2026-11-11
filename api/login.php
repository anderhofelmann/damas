<?php
require __DIR__ . '/lib.php'; dm_post_only(); dm_session(); dm_check_csrf();
if (!dm_rate('login', 12, 600)) dm_json(['error' => 'Muitas tentativas. Aguarde alguns minutos.'], 429);
$in = dm_input(); $email = dm_norm_email((string)($in['email'] ?? '')); $pass = (string)($in['password'] ?? '');
$u = $email ? dm_read_user($email) : null;
if (!$u || empty($u['pass']) || !password_verify($pass, $u['pass'])) {
    if ($u && empty($u['pass'])) dm_json(['error' => 'Esta conta foi criada com o Google. Use o botão "Entrar com o Google".'], 401);
    dm_json(['error' => 'E-mail ou senha incorretos.'], 401);
}
session_regenerate_id(true); $_SESSION['email'] = $email; $_SESSION['csrf'] = bin2hex(random_bytes(16));
dm_json(['ok' => true, 'csrf' => $_SESSION['csrf']]);
