<?php
declare(strict_types=1);

/**
 * Client Orders, business name, pre-order pricing, work-order notes,
 * staff dashboard schedule tables, and PDF sheets.
 *
 *   php bin/check-client-orders-notes.php
 */

error_reporting(E_ALL);

$appRoot = dirname(__DIR__);
define('APP_ROOT', $appRoot);

require APP_ROOT . '/app/helpers.php';

spl_autoload_register(function (string $class): void {
    $prefix = 'App\\';
    if (strncmp($class, $prefix, strlen($prefix)) === 0) {
        $relative = substr($class, strlen($prefix));
        $path = APP_ROOT . '/app/' . str_replace('\\', '/', $relative) . '.php';
        if (is_file($path)) {
            require $path;
        }
    }
});

function fail(string $msg): void
{
    fwrite(STDERR, "FAIL: {$msg}\n");
    exit(1);
}

function pass(string $msg): void
{
    echo "ok  {$msg}\n";
}

$tmp = sys_get_temp_dir() . '/hd-co-check-' . getmypid() . '.sqlite';
@unlink($tmp);
@unlink($tmp . '-wal');
@unlink($tmp . '-shm');

$config = require APP_ROOT . '/config/config.php';
$config['db']['path'] = $tmp;
App\Database::connect($config);
App\Database::migrate(APP_ROOT . '/migrations/schema.sql');
App\Auth::boot($config);

use App\Auth;
use App\Database;
use App\Pdf;
use App\Settings;
use App\View;
use App\WorkOrders;
use App\Controllers\AdminController;

$pdo = Database::pdo();

$cols = [];
foreach ($pdo->query('PRAGMA table_info(users)') as $c) {
    $cols[] = $c['name'];
}
if (!in_array('business_name', $cols, true)) {
    fail('users.business_name column missing after migrate');
}
$cols = [];
foreach ($pdo->query('PRAGMA table_info(orders)') as $c) {
    $cols[] = $c['name'];
}
if (!in_array('order_type', $cols, true)) {
    fail('orders.order_type column missing after migrate');
}
if (Settings::preOrderPercent() !== 50) {
    fail('default pre-order percent should be 50, got ' . Settings::preOrderPercent());
}
if (Settings::preOrderCents(10000) !== 5000) {
    fail('50% of $100.00 should be $50.00, got ' . Settings::preOrderCents(10000));
}
Settings::set('pre_order_percent', '40');
if (Settings::preOrderCents(2500) !== 1000) {
    fail('40% of 2500 cents should be 1000');
}
Settings::set('pre_order_percent', '50');
if (Settings::unitCentsForOrderType(10000, 'wholesale') !== 6500) {
    fail('wholesale type should use wholesale percent');
}
if (Settings::unitCentsForOrderType(10000, 'pre_order') !== 5000) {
    fail('pre-order type should use pre-order percent');
}
if (Settings::normalizeOrderType('Pre-Order') !== 'pre_order') {
    fail('normalizeOrderType should accept Pre-Order');
}
pass('schema columns and pre-order pricing defaults work');

$hash = password_hash('staff12345', PASSWORD_BCRYPT);
$pdo->prepare("INSERT INTO users (email, password_hash, role, status, first_name, last_name, business_name) VALUES (?,?,?,?,?,?,?)")
    ->execute(['staff@example.com', $hash, 'staff', 'active', 'Sam', 'Staff', null]);
$staffId = (int)$pdo->lastInsertId();
$pdo->prepare("INSERT INTO users (email, password_hash, role, status, first_name, last_name, business_name) VALUES (?,?,?,?,?,?,?)")
    ->execute(['shop@example.com', password_hash('shop12345', PASSWORD_BCRYPT), 'wholesale', 'active', 'Wendy', 'Wholesale', 'Coral Craft Co']);
$clientId = (int)$pdo->lastInsertId();

$pdo->prepare("INSERT INTO products (sku, title, price_cents, stock, is_public, status) VALUES (?,?,?,?,1,'active')")
    ->execute(['Y1', 'Coral Reef', 2400, 10]);
$p1 = (int)$pdo->lastInsertId();

$pdo->prepare("INSERT INTO orders (user_id, status, payment_status, total_cents, order_type) VALUES (?, 'pending', 'pending', 1560, 'wholesale')")
    ->execute([$clientId]);
$oid = (int)$pdo->lastInsertId();
$pdo->prepare('INSERT INTO order_items (order_id, product_id, title, qty, unit_price_cents, line_total_cents) VALUES (?,?,?,?,?,?)')
    ->execute([$oid, $p1, 'Coral Reef', 1, 1560, 1560]);

$ref = new ReflectionClass(AdminController::class);
$listRows = $ref->getMethod('listRows');
$listRows->setAccessible(true);
$orderRows = $listRows->invoke(null, 'orders', []);
if (!$orderRows || $orderRows[0]['client'] !== 'Coral Craft Co') {
    fail('orders grid client should default to business name, got ' . json_encode($orderRows[0]['client'] ?? null));
}
if (($orderRows[0]['order_type'] ?? '') !== 'wholesale') {
    fail('new orders should default to wholesale type');
}
$userRows = $listRows->invoke(null, 'users', []);
$shop = null;
foreach ($userRows as $u) {
    if ((int)$u['id'] === $clientId) {
        $shop = $u;
    }
}
if (!$shop || ($shop['business_name'] ?? '') !== 'Coral Craft Co') {
    fail('users grid should include editable business_name');
}
$prodRows = $listRows->invoke(null, 'products', []);
if (($prodRows[0]['pre_order_cents'] ?? 0) !== Settings::preOrderCents(2400)) {
    fail('products grid should include generated pre-order price');
}
pass('business name is the Client Orders default and Pre-Order price is generated');

$reprice = $ref->getMethod('repriceOrder');
$reprice->setAccessible(true);
$pdo->prepare("UPDATE orders SET order_type='pre_order' WHERE id=?")->execute([$oid]);
$reprice->invoke(null, $oid);
$line = $pdo->query('SELECT unit_price_cents, line_total_cents FROM order_items WHERE order_id = ' . $oid)->fetch();
$want = Settings::preOrderCents(2400);
if ((int)$line['unit_price_cents'] !== $want || (int)$line['line_total_cents'] !== $want) {
    fail('switching to Pre-Order should reprice lines to pre-order cents, got ' . json_encode($line));
}
$tot = (int)$pdo->query('SELECT total_cents FROM orders WHERE id = ' . $oid)->fetchColumn();
if ($tot !== $want) {
    fail('order total should follow pre-order unit price, got ' . $tot);
}
pass('Pre-Order type reprices invoices from the global pre-order percent');

$pdo->prepare("UPDATE orders SET status='provisioning' WHERE id=?")->execute([$oid]);
WorkOrders::onStatusChange($oid, 'pending', 'provisioning');
WorkOrders::assignStaffToOrder($oid, $staffId);
$rows = WorkOrders::list();
if (trim((string)$rows[0]['client_name']) !== 'Coral Craft Co') {
    fail('work orders should prefer business name, got ' . $rows[0]['client_name']);
}
$today = date('Y-m-d');
$tomorrow = date('Y-m-d', strtotime('+1 day'));
$wid = (int)$rows[0]['id'];
WorkOrders::setSchedule($wid, $today, $today);
$todayRows = WorkOrders::scheduledFor($today, $staffId);
if (count($todayRows) !== 1) {
    fail('today schedule should include the assigned work order, got ' . count($todayRows));
}
if (WorkOrders::scheduledFor($tomorrow, $staffId)) {
    fail('tomorrow should be empty before the date is moved');
}
WorkOrders::setSchedule($wid, $tomorrow, $tomorrow);
if (!WorkOrders::scheduledFor($tomorrow, $staffId) || WorkOrders::scheduledFor($today, $staffId)) {
    fail('moving the schedule to tomorrow should flip today/tomorrow lists');
}
pass('today/tomorrow schedule filters follow assigned dates');

$note = "Line one\n\nLine two  with  spaces";
if (!WorkOrders::setItemNote($wid, $note)) {
    fail('normal note should save');
}
$stored = (string)$pdo->query('SELECT notes FROM work_orders WHERE id = ' . $wid)->fetchColumn();
if ($stored !== trim($note)) {
    fail('notes should preserve inner formatting, got ' . json_encode($stored));
}
$tooLong = trim(str_repeat('word ', WorkOrders::MAX_NOTE_WORDS + 1));
if (WorkOrders::setItemNote($wid, $tooLong)) {
    fail('notes over 2000 words should be rejected');
}
if (WorkOrders::noteWordCount($tooLong) !== WorkOrders::MAX_NOTE_WORDS + 1) {
    fail('word count should be 2001');
}
pass('work-order notes preserve formatting and cap at 2000 words');

$assigned = array_values(array_filter(WorkOrders::list(), fn($w) => (int)$w['staff_user_id'] === $staffId));
if (count($assigned) !== 1) {
    fail('active assigned work should count');
}
$pdo->prepare("UPDATE orders SET archived=1 WHERE id=?")->execute([$oid]);
if (WorkOrders::list()) {
    fail('archived orders must drop out of assigned/pending totals');
}
$pdo->prepare("UPDATE orders SET archived=0, status='completed' WHERE id=?")->execute([$oid]);
if (WorkOrders::list()) {
    fail('closed orders must drop out of assigned/pending totals');
}
pass('dashboard totals ignore closed and archived orders');

$pdf = Pdf::tableDocument('Work Order Sheet', $today . ' · Sam Staff', ['Order', 'Client', 'Product'], [['#1', 'Coral Craft Co', 'Coral Reef']], 'none');
if (!str_starts_with($pdf, '%PDF-')) {
    fail('generated document is not a PDF');
}
if (!str_contains($pdf, 'Work Order Sheet') || !str_contains($pdf, 'Coral Craft Co')) {
    fail('work order sheet PDF should include title and client');
}
$emptyPdf = Pdf::tableDocument('Prep List', $tomorrow, ['Order'], [], 'There are no assigned work orders tomorrow.');
if (!str_contains($emptyPdf, 'There are no assigned work orders tomorrow')) {
    fail('empty prep list PDF should explain there is no work tomorrow');
}
pass('Work Order Sheet and Prep List PDFs render');

$_SESSION['user'] = ['id' => 1, 'role' => 'admin', 'email' => 'admin@example.com', 'display_name' => 'Ada'];
if (!Auth::isAdmin()) {
    fail('expected admin session, got ' . json_encode($_SESSION['user'] ?? null));
}
$sideAdmin = View::capture('admin/_sidebar', ['active' => 'dashboard']);
$labels = [];
if (preg_match_all('/<span>([^<]+)<\/span>/', $sideAdmin, $m)) {
    $labels = $m[1];
}
$wanted = ['Dashboard', 'Users', 'Messages', 'Client Orders', 'Work orders', 'Schedule', 'Products', 'Bundles', 'Analytics', 'Settings'];
$filtered = array_values(array_filter($labels, fn($l) => in_array($l, $wanted, true)));
if ($filtered !== $wanted) {
    fail('admin sidebar order mismatch: ' . implode(' | ', $filtered));
}
$woUi = file_get_contents(APP_ROOT . '/app/Views/admin/work_orders.php');
if (str_contains($woUi, 'Reason if stalled')) {
    fail('work order note field should not suggest Reason if stalled');
}
if (!str_contains($woUi, 'woNoteModal') || !str_contains($woUi, 'woNoteCancel') || !str_contains($woUi, 'woNoteSave')) {
    fail('work order notes should open a centered dialog with Cancel and Save');
}
$staffUi = file_get_contents(APP_ROOT . '/app/Views/admin/staff_dashboard.php');
if (!str_contains($staffUi, "All Assigned Work Orders") || !str_contains($staffUi, 'Work Order for,')) {
    fail('staff dashboard should retitle assigned work and date the work-order heading');
}
if (!str_contains($staffUi, 'Print Work Order Sheet') || !str_contains($staffUi, 'Download Prep List')) {
    fail('staff dashboard should expose Work Order Sheet print and Prep List download');
}
if (!str_contains($staffUi, 'Assigned to you (from active orders)') || !str_contains($staffUi, 'Still Pending (from active orders)')) {
    fail('staff dashboard KPIs should mention active orders');
}
$prodUi = file_get_contents(APP_ROOT . '/app/Views/admin/products.php');
if (!str_contains($prodUi, "label:'Pre-Order'") || !str_contains($prodUi, "tip:'Pre-Order Price'")) {
    fail('products grid should add a Pre-Order column after Wholesale');
}
$setUi = file_get_contents(APP_ROOT . '/app/Views/admin/settings.php');
if (!str_contains($setUi, 'pre_order_percent')) {
    fail('settings should include Pre-Order percentage');
}
$ordUi = file_get_contents(APP_ROOT . '/app/Views/admin/orders.php');
if (!str_contains($ordUi, 'Client Orders') || !str_contains($ordUi, "key:'order_type'")) {
    fail('orders page should be Client Orders with a Type column');
}
pass('admin UI copy, nav order, note dialog, and staff dashboard actions are wired');

@unlink($tmp);
@unlink($tmp . '-wal');
@unlink($tmp . '-shm');
echo "ALL CHECKS PASSED\n";
