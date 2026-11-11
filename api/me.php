<?php
require __DIR__ . '/lib.php'; dm_session();
$cfg = dm_config(); $out = ['logged' => false, 'csrf' => $_SESSION['csrf'], 'google_client_id' => (string)($cfg['google_client_id'] ?? '')];
if (!empty($_SESSION['email'])) { $u = dm_read_user($_SESSION['email']); if ($u) { $out['logged'] = true; $out['user'] = dm_public_user($u); } else { unset($_SESSION['email']); } }
dm_json($out);
