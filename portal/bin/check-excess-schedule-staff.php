<?php
declare(strict_types=1);

/**
 * Excess stock locations, work-order columns, schedule staff perms,
 * full-width tables, and staff dashboard date picker.
 *
 *   php bin/check-excess-schedule-staff.php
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

$tmp = sys_get_temp_dir() . '/hd-ess-check-' . getmypid() . '.sqlite';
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
use App\UserPrefs;
use App\View;
use App\WorkOrders;

$pdo = Database::pdo();

$cols = [];
foreach ($pdo->query('PRAGMA table_info(work_orders)') as $c) {
    $cols[] = $c['name'];
}
if (!in_array('excess_location', $cols, true)) {
    fail('work_orders.excess_location column missing after migrate');
}

$locs = Settings::excessStockLocations();
if (($locs[0]['name'] ?? '') !== 'Skein Machine Yarn Store') {
    fail('default excess location should be Skein Machine Yarn Store');
}
$saved = Settings::setExcessStockLocations([
    ['id' => 'loc_store', 'name' => 'Skein Machine Yarn Store'],
    ['id' => 'loc_shop', 'name' => 'Front Shop'],
]);
if (count($saved) !== 2 || $saved[1]['name'] !== 'Front Shop') {
    fail('excess locations should persist an ordered list');
}
if (Settings::defaultExcessLocation()['id'] !== 'loc_store') {
    fail('first location should be the default');
}
pass('excess stock locations default and persist in order');

$hash = password_hash('x', PASSWORD_BCRYPT);
$pdo->prepare("INSERT INTO users (email, password_hash, role, status, first_name, last_name) VALUES (?,?,?,?,?,?)")
    ->execute(['staff@example.com', $hash, 'staff', 'active', 'Sam', 'Staff']);
$staffId = (int)$pdo->lastInsertId();
$pdo->prepare("INSERT INTO users (email, password_hash, role, status, first_name, last_name) VALUES (?,?,?,?,?,?)")
    ->execute(['admin@example.com', $hash, 'admin', 'active', 'Ada', 'Admin']);
$pdo->prepare("INSERT INTO users (email, password_hash, role, status, first_name, last_name, business_name) VALUES (?,?,?,?,?,?,?)")
    ->execute(['shop@example.com', $hash, 'wholesale', 'active', 'Wendy', 'Wholesale', 'Coral Craft Co']);
$clientId = (int)$pdo->lastInsertId();
$pdo->prepare("INSERT INTO products (sku, title, price_cents, stock, is_public, status, spt) VALUES (?,?,?,?,1,'active',10)")
    ->execute(['Y1', 'Coral Reef', 2400, 10]);
$p1 = (int)$pdo->lastInsertId();
$pdo->prepare("INSERT INTO products (sku, title, price_cents, stock, is_public, status, spt) VALUES (?,?,?,?,1,'active',10)")
    ->execute(['Y2', 'Deep Ocean', 2400, 10]);
$p2 = (int)$pdo->lastInsertId();
$pdo->prepare("INSERT INTO orders (user_id, status, payment_status, total_cents) VALUES (?, 'provisioning', 'pending', 4800)")
    ->execute([$clientId]);
$oid = (int)$pdo->lastInsertId();
$li = $pdo->prepare('INSERT INTO order_items (order_id, product_id, title, qty, unit_price_cents, line_total_cents) VALUES (?,?,?,?,?,?)');
$li->execute([$oid, $p1, 'Coral Reef', 2, 1560, 3120]);
$li->execute([$oid, $p2, 'Deep Ocean', 1, 1560, 1560]);
WorkOrders::onStatusChange($oid, 'pending', 'provisioning');

$parents = WorkOrders::list();
if (count($parents) < 2) {
    fail('expected two parent work orders');
}
$woA = $parents[0];
$woB = $parents[1];
if (WorkOrders::setExcessLocation((int)$woA['id'], 'loc_missing')) {
    fail('unknown location ids must be rejected');
}

$today = date('Y-m-d');
$pdo->prepare("UPDATE work_orders SET staff_user_id=?, starts_at=?, ends_at=?")->execute([$staffId, $today, $today]);
$day = WorkOrders::scheduledFor($today, $staffId);
if (!$day) {
    fail('scheduledFor should return assigned work on the date');
}
$same = WorkOrders::excessDispatchFooter($day);
if (!str_contains($same, 'All excess stock to be dispatched to "Skein Machine Yarn Store"')) {
    fail('shared locations should collapse to one dispatch sentence, got: ' . $same);
}

if (!WorkOrders::setExcessLocation((int)$woB['id'], 'loc_shop')) {
    fail('admin should be able to set a saved excess location');
}
$day = WorkOrders::scheduledFor($today, $staffId);
$mixed = WorkOrders::excessDispatchFooter($day);
if (!str_contains($mixed, 'Pack and post locations for excess stock')) {
    fail('mixed locations should be itemized');
}
if (!str_contains($mixed, 'Front Shop') || !str_contains($mixed, 'Skein Machine Yarn Store')) {
    fail('itemized footer should name both locations');
}

$pdf = Pdf::tableDocument('Work Order Sheet', $today, ['Order'], [['#1']], 'none', $mixed);
if (!str_contains($pdf, 'All excess stock') && !str_contains($pdf, 'Pack and post locations')) {
    fail('work order sheet PDF should include the excess footer');
}
pass('excess location resolve and Work Order Sheet footer');

UserPrefs::set(1, UserPrefs::GRID_WORK_ORDERS, ['note', 'client']);
if (UserPrefs::hiddenColumns(1, UserPrefs::GRID_WORK_ORDERS, []) !== ['note', 'client']) {
    fail('work-order heading prefs should persist per user');
}
$view = UserPrefs::normalizeGanttView(['label_width' => 360, 'match_lines' => true]);
if ((int)$view['label_width'] !== 360 || empty($view['match_lines'])) {
    fail('gantt view should remember label width');
}
pass('work-order columns and schedule label width persist per user');

$setUi = file_get_contents(APP_ROOT . '/app/Views/admin/settings.php');
if (!str_contains($setUi, 'Excess Stock Allocation') || !str_contains($setUi, 'excessLocList')) {
    fail('settings should include Excess Stock Allocation editor');
}
$woUi = file_get_contents(APP_ROOT . '/app/Views/admin/work_orders.php');
if (!str_contains($woUi, 'woColMenu') || !str_contains($woUi, 'data-col="excess"') || !str_contains($woUi, 'wo-excess')) {
    fail('work orders should have column show/hide and excess location controls');
}
if (!str_contains($woUi, 'GRID_WORK_ORDERS') || !str_contains($woUi, 'persistKey')) {
    fail('work orders should persist hidden columns');
}
$staffUi = file_get_contents(APP_ROOT . '/app/Views/admin/staff_dashboard.php');
foreach (['Work Order for,', 'woDatePicker', 'btn btn-sm btn-primary', 'Download Prep List', 'Assigned to you (from active orders)', 'Still Pending (from active orders)'] as $need) {
    if (!str_contains($staffUi, $need)) {
        fail('staff dashboard missing ' . $need);
    }
}
$sched = file_get_contents(APP_ROOT . '/app/Views/admin/work_orders_schedule.php');
if (!str_contains($sched, 'btn btn-sm btn-primary" id="ganttPrintA4"')) {
    fail('Print A4 should use the same primary button style as Print A3');
}
$_SESSION['user'] = [
    'id' => $staffId, 'role' => 'staff', 'email' => 'staff@example.com',
    'display_name' => 'Sam Staff',
];
$staffHtml = View::capture('admin/work_orders_schedule', [
    'title' => 'Schedule',
    'active' => 'work-orders-schedule',
    'from' => $today,
    'to' => $today,
    'orders' => WorkOrders::provisioningOrders(),
    'rows' => WorkOrders::listGrouped(),
    'view' => UserPrefs::normalizeGanttView([]),
    'isAdmin' => false,
    'staffRates' => [],
    'conflicts' => [],
]);
if (str_contains($staffHtml, 'ganttOverrideRate') || str_contains($staffHtml, 'ganttAutoSchedule')) {
    fail('staff schedule must hide override tray-rate and auto-schedule');
}
if (!str_contains($staffHtml, 'ganttFrom') || !str_contains($staffHtml, 'ganttTo')) {
    fail('staff schedule should keep date filters');
}
$_SESSION['user'] = [
    'id' => 2, 'role' => 'admin', 'email' => 'admin@example.com',
    'display_name' => 'Ada Admin',
];
$adminHtml = View::capture('admin/work_orders_schedule', [
    'title' => 'Schedule',
    'active' => 'work-orders-schedule',
    'from' => $today,
    'to' => $today,
    'orders' => [],
    'rows' => [],
    'view' => UserPrefs::normalizeGanttView([]),
    'isAdmin' => true,
    'staffRates' => [],
    'conflicts' => [],
]);
if (!str_contains($adminHtml, 'ganttOverrideRate') || !str_contains($adminHtml, 'ganttAutoSchedule')) {
    fail('admin schedule should keep override and auto-schedule');
}
$js = file_get_contents(APP_ROOT . '/public/assets/gantt.js');
if (!str_contains($js, 'data.isAdmin') || !str_contains($js, 'gantt-wo-count') || !str_contains($js, 'gantt-col-resize')) {
    fail('gantt should count collapsed orders, resize the label column, and gate admin settings');
}
$css = file_get_contents(APP_ROOT . '/public/assets/app.css');
if (!str_contains($css, '.content { flex: 1; padding: 26px 30px; max-width: none;')) {
    fail('admin content should use the full available width');
}
if (!str_contains($css, 'table.grid { width: 100%; min-width: 100%;')) {
    fail('tables should stretch to the available screen width');
}
pass('UI wiring for settings, work orders, schedule, and staff dashboard');

@unlink($tmp);
@unlink($tmp . '-wal');
@unlink($tmp . '-shm');
echo "ALL CHECKS PASSED\n";
