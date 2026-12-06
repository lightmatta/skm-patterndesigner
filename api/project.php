<?php
declare(strict_types=1);

require dirname(__DIR__) . '/lib/bootstrap.php';

$id = (int) ($_GET['id'] ?? 0);
if ($id <= 0) {
    knitforge_json(['error' => 'Missing project id.'], 400);
}

$pdo = knitforge_db();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$stmt = $pdo->prepare('SELECT * FROM projects WHERE id = :id');
$stmt->execute([':id' => $id]);
$row = $stmt->fetch();
if (!$row && $method !== 'DELETE') {
    knitforge_json(['error' => 'Project not found.'], 404);
}

if ($method === 'GET') {
    knitforge_json([
        'id' => $id,
        'document' => json_decode($row['document_json'], true),
        'updated_at' => $row['updated_at'],
    ]);
}

if ($method === 'PUT') {
    $doc = knitforge_document(knitforge_body());
    $now = knitforge_now();
    $update = $pdo->prepare('UPDATE projects SET title = :title, construction = :construction, direction = :direction, method = :method, document_json = :document, updated_at = :updated WHERE id = :id');
    $update->execute([
        ':title' => $doc['title'],
        ':construction' => $doc['construction'],
        ':direction' => $doc['direction'],
        ':method' => $doc['method'],
        ':document' => json_encode($doc, JSON_UNESCAPED_UNICODE),
        ':updated' => $now,
        ':id' => $id,
    ]);
    knitforge_json(['id' => $id, 'updated_at' => $now]);
}

if ($method === 'DELETE') {
    $delete = $pdo->prepare('DELETE FROM projects WHERE id = :id');
    $delete->execute([':id' => $id]);
    knitforge_json(['ok' => true]);
}

knitforge_json(['error' => 'Method not allowed.'], 405);
