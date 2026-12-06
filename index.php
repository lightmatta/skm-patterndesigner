<?php
declare(strict_types=1);
$installed = is_file(__DIR__ . '/data/installed.lock');
?>
<!DOCTYPE html>
<html lang="en" data-theme="light">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>KnitForge CAD</title>
  <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect fill='%23181614' width='32' height='32' rx='6'/%3E%3Cpath d='M6 22 L16 8 L26 22' fill='none' stroke='%23e08a45' stroke-width='2'/%3E%3C/svg%3E">
  <link rel="stylesheet" href="assets/css/studio.css">
</head>
<body>
  <div id="app" data-installed="<?= $installed ? "1" : "0" ?>"></div>
  <script type="module" src="assets/js/main.js"></script>
</body>
</html>
