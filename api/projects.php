<?php
declare(strict_types=1);

require dirname(__DIR__) . '/lib/bootstrap.php';

$pdo = knitforge_db();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'GET') {
    $rows = $pdo->query('SELECT id, title, construction, direction, method, document_json, created_at, updated_at FROM projects ORDER BY updated_at DESC')->fetchAll();
    $projects = array_map(static function (array $row): array {
        $doc = json_decode($row['document_json'], true) ?: [];
        return [
            'id' => (int) $row['id'],
            'title' => $row['title'],
            'construction' => $row['construction'],
            'direction' => $row['direction'],
            'method' => $row['method'],
            'closure' => $doc['closure'] ?? 'pullover',
            'sizes' => array_map(static fn ($size) => $size['code'] ?? '', $doc['sizes'] ?? []),
            'activeSize' => $doc['activeSize'] ?? null,
            'created_at' => $row['created_at'],
            'updated_at' => $row['updated_at'],
        ];
    }, $rows);
    knitforge_json(['projects' => $projects]);
}

if ($method === 'POST') {
    $doc = knitforge_document(knitforge_body());
    $now = knitforge_now();
    $stmt = $pdo->prepare('INSERT INTO projects (title, construction, direction, method, document_json, created_at, updated_at) VALUES (:title, :construction, :direction, :method, :document, :created, :updated)');
    $stmt->execute([
        ':title' => $doc['title'],
        ':construction' => $doc['construction'],
        ':direction' => $doc['direction'],
        ':method' => $doc['method'],
        ':document' => json_encode($doc, JSON_UNESCAPED_UNICODE),
        ':created' => $now,
        ':updated' => $now,
    ]);
    knitforge_json(['id' => (int) $pdo->lastInsertId(), 'document' => $doc], 201);
}

knitforge_json(['error' => 'Method not allowed.'], 405);
