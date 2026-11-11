<?php
require __DIR__ . '/lib.php'; dm_post_only(); dm_session(); dm_check_csrf();
if (!dm_rate('reg', 8, 600)) dm_json(['error' => 'Muitas tentativas. Aguarde alguns minutos.'], 429);
$in = dm_input(); $name = dm_clean_name((string)($in['name'] ?? '')); $email = dm_norm_email((string)($in['email'] ?? '')); $pass = (string)($in['password'] ?? '');
if (dm_len($name) < 2) dm_json(['error' => 'Informe o seu nome (mínimo 2 letras).'], 422);
if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 120) dm_json(['error' => 'E-mail inválido.'], 422);
if (strlen($pass) < 6 || strlen($pass) > 100) dm_json(['error' => 'A senha precisa ter de 6 a 100 caracteres.'], 422);
$u = dm_create_user($name, $email, $pass); if (!$u) dm_json(['error' => 'Este e-mail já está cadastrado. Use "Entrar".'], 409);
session_regenerate_id(true); $_SESSION['email'] = $email; $_SESSION['csrf'] = bin2hex(random_bytes(16));
dm_json(['ok' => true, 'csrf' => $_SESSION['csrf']]);
