<?php
declare(strict_types=1);

$root = dirname(__DIR__);
$node = shell_exec('node ' . escapeshellarg($root . '/bin/selfcheck.mjs') . ' 2>&1');
if (!str_contains((string) $node, 'SELF-CHECK OK')) {
    fwrite(STDERR, "JS solver check failed\n" . $node);
    exit(1);
}
echo $node;

$fixture = shell_exec('node ' . escapeshellarg($root . '/bin/dump-fixture.mjs'));
$payload = json_decode((string) $fixture, true);
if (!is_array($payload)) {
    fwrite(STDERR, "Fixture JSON failed\n");
    exit(1);
}
require $root . '/lib/PatternPdf.php';
$pdf = knitforge_pdf($payload);
if (!str_starts_with($pdf, '%PDF')) {
    fwrite(STDERR, "PDF header missing\n");
    exit(1);
}
$pages = preg_match_all('/\/Type \/Page\b/', $pdf);
if ($pages < 3) {
    fwrite(STDERR, "Expected a multi-page pattern, found {$pages}\n");
    exit(1);
}
if (!str_contains($pdf, 'Fixture Raglan') && !str_contains($pdf, 'Fixture')) {
    fwrite(STDERR, "PDF is missing the pattern title\n");
    exit(1);
}

$tmp = sys_get_temp_dir() . '/knitforge-selfcheck.sqlite';
@unlink($tmp);
$pdo = new PDO('sqlite:' . $tmp);
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$pdo->exec(file_get_contents($root . '/schema.sql'));
$now = gmdate('c');
$stmt = $pdo->prepare('INSERT INTO projects (title, construction, direction, method, document_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
$stmt->execute(['Fixture Raglan', 'raglan', 'bottom_up', 'seamed', json_encode($payload['document']), $now, $now]);
$count = (int) $pdo->query('SELECT COUNT(*) FROM projects')->fetchColumn();
if ($count !== 1) {
    fwrite(STDERR, "SQLite insert failed\n");
    exit(1);
}
echo "PHP SELF-CHECK OK · {$pages} PDF pages · sqlite row stored\n";
