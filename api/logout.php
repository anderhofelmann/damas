<?php
require __DIR__ . '/lib.php'; dm_post_only(); dm_session(); dm_check_csrf();
$_SESSION = []; session_regenerate_id(true); $_SESSION['csrf'] = bin2hex(random_bytes(16));
dm_json(['ok' => true, 'csrf' => $_SESSION['csrf']]);
