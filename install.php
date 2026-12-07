<?php
declare(strict_types=1);

$root = __DIR__;
$data = $root . '/data';
$lock = $data . '/installed.lock';
$cli = PHP_SAPI === 'cli';

if (is_file($lock) && is_file($data . '/knitforge.sqlite') && !$cli) {
    header('Location: index.php');
    exit;
}

$error = null;
$done = false;

$run = static function () use ($root, $data, $lock, &$error, &$done): void {
    if (!is_dir($data) && !mkdir($data, 0775, true) && !is_dir($data)) {
        $error = 'Could not create the data directory.';
        return;
    }
    try {
        $pdo = new PDO('sqlite:' . $data . '/knitforge.sqlite');
        $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $sql = file_get_contents($root . '/schema.sql');
        if ($sql === false) {
            $error = 'schema.sql is missing.';
            return;
        }
        $pdo->exec($sql);
        file_put_contents($lock, gmdate('c') . PHP_EOL);
        $done = true;
    } catch (Throwable $exception) {
        $error = $exception->getMessage();
    }
};

if ($cli) {
    $run();
    if ($error) {
        fwrite(STDERR, $error . PHP_EOL);
        exit(1);
    }
    fwrite(STDOUT, "KnitForge CAD installed at data/knitforge.sqlite\n");
    exit(0);
}

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
    $run();
    if ($done) {
        header('Location: index.php');
        exit;
    }
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Install KnitForge CAD</title>
  <link rel="stylesheet" href="assets/css/studio.css">
</head>
<body class="install-body">
  <main class="install-card">
    <p class="eyebrow">Self-hosted studio</p>
    <h1>Install KnitForge CAD</h1>
    <p>This creates a SQLite database in <code>data/</code>. Nothing is sent off this machine.</p>
    <?php if ($error): ?><p class="banner bad"><?= htmlspecialchars($error, ENT_QUOTES) ?></p><?php endif; ?>
    <form method="post">
      <button class="cta" type="submit">Create the studio database</button>
    </form>
  </main>
</body>
</html>
