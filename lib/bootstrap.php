<?php
declare(strict_types=1);

const KNITFORGE_CONSTRUCTIONS = [
    'raglan', 'circular_yoke', 'set_in', 'drop_shoulder', 'modified_drop', 'saddle', 'hybrid',
];

function knitforge_root(): string
{
    return dirname(__DIR__);
}

function knitforge_db_path(): string
{
    return knitforge_root() . '/data/knitforge.sqlite';
}

function knitforge_installed(): bool
{
    return is_file(knitforge_root() . '/data/installed.lock') && is_file(knitforge_db_path());
}

function knitforge_db(): PDO
{
    if (!knitforge_installed()) {
        knitforge_json(['error' => 'KnitForge is not installed yet.', 'install' => true], 503);
    }
    $pdo = new PDO('sqlite:' . knitforge_db_path());
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    $pdo->exec('PRAGMA foreign_keys = ON');
    return $pdo;
}

function knitforge_json(array $data, int $code = 200): void
{
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function knitforge_body(): array
{
    $raw = file_get_contents('php://input') ?: '';
    if (strlen($raw) > 8_000_000) {
        knitforge_json(['error' => 'Request is too large.'], 413);
    }
    $data = json_decode($raw, true);
    if (!is_array($data)) {
        knitforge_json(['error' => 'Expected a JSON object.'], 400);
    }
    return $data;
}

function knitforge_document(array $doc): array
{
    if (!in_array($doc['construction'] ?? '', KNITFORGE_CONSTRUCTIONS, true)) {
        knitforge_json(['error' => 'Unknown construction.'], 422);
    }
    $direction = $doc['direction'] ?? '';
    $method = $doc['method'] ?? '';
    $closure = $doc['closure'] ?? 'pullover';
    if (!in_array($direction, ['top_down', 'bottom_up'], true) || !in_array($method, ['seamless', 'seamed'], true)) {
        knitforge_json(['error' => 'Direction or method is not valid.'], 422);
    }
    if (!in_array($closure, ['pullover', 'cardigan'], true)) {
        knitforge_json(['error' => 'Closure is not valid.'], 422);
    }
    $title = trim((string) ($doc['title'] ?? ''));
    if ($title === '') {
        $title = 'Untitled jumper';
    }
    $doc['title'] = mb_substr($title, 0, 120);
    $doc['version'] = 1;
    if (!isset($doc['charts']) || !is_array($doc['charts']) || array_is_list($doc['charts'])) {
        $doc['charts'] = new stdClass();
    }
    if (isset($doc['fits']) && is_array($doc['fits']) && array_is_list($doc['fits'])) {
        $doc['fits'] = new stdClass();
    }
    if (!isset($doc['sizes']) || !is_array($doc['sizes']) || $doc['sizes'] === []) {
        knitforge_json(['error' => 'Choose at least one size.'], 422);
    }
    $encoded = json_encode($doc, JSON_UNESCAPED_UNICODE);
    if ($encoded === false || strlen($encoded) > 6_000_000) {
        knitforge_json(['error' => 'Project is too large to store.'], 413);
    }
    return $doc;
}

function knitforge_now(): string
{
    return gmdate('c');
}
