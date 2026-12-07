<?php
declare(strict_types=1);

require dirname(__DIR__) . '/lib/bootstrap.php';
require dirname(__DIR__) . '/lib/PatternPdf.php';

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
    knitforge_json(['error' => 'POST the pattern payload.'], 405);
}

$payload = knitforge_body();
if (!isset($payload['document']) || !is_array($payload['document'])) {
    knitforge_json(['error' => 'Missing pattern document.'], 422);
}

try {
    $binary = knitforge_pdf($payload);
} catch (Throwable $exception) {
    knitforge_json(['error' => 'Could not build the PDF.'], 500);
}

$title = preg_replace('/[^A-Za-z0-9._-]+/', '-', (string) ($payload['document']['title'] ?? 'knitforge')) ?: 'knitforge';
header('Content-Type: application/pdf');
header('Content-Disposition: attachment; filename="' . $title . '.pdf"');
header('Content-Length: ' . strlen($binary));
echo $binary;
