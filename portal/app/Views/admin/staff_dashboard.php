<?php
use App\Icons;
/** @var array $assigned @var array $open @var array $today @var string $todayDate @var string $prepDate @var string $active */
$today = $today ?? [];
$todayDate = $todayDate ?? date('Y-m-d');
$prepDate = $prepDate ?? date('Y-m-d', strtotime($todayDate . ' +1 day') ?: time());
$prevDate = date('Y-m-d', strtotime($todayDate . ' -1 day') ?: time());
$nextDate = date('Y-m-d', strtotime($todayDate . ' +1 day') ?: time());
$pretty = date('d-M-Y', strtotime($todayDate) ?: time());
?>
<div class="shell">
  <?php require __DIR__ . '/_sidebar.php'; ?>
  <div class="content">
    <div class="page-head"><div><h1><?= Icons::get('grid', 22) ?> Staff dashboard</h1>
      <p class="muted">Your work orders, plus read-only catalog access.</p></div></div>

    <div class="kpi-row">
      <div class="card stat"><span class="label">Assigned to you (from active orders)</span><span class="value"><?= count($assigned) ?></span></div>
      <div class="card stat accent"><span class="label">Still Pending (from active orders)</span><span class="value"><?= count($open) ?></span></div>
    </div>

    <div class="page-head staff-wo-head" style="margin-top:8px">
      <div class="staff-wo-date">
        <a class="btn btn-sm btn-ghost" href="<?= e(url('admin', ['date' => $prevDate])) ?>" aria-label="Previous day">‹</a>
        <h2 class="staff-wo-title">
          <label>
            <?= Icons::get('clock', 18) ?>
            <span>Work Order for, <?= e($pretty) ?></span>
            <input type="date" id="woDatePicker" value="<?= e($todayDate) ?>" aria-label="Choose work-order date">
          </label>
        </h2>
        <a class="btn btn-sm btn-ghost" href="<?= e(url('admin', ['date' => $nextDate])) ?>" aria-label="Next day">›</a>
      </div>
      <div class="toolbar dash-wo-actions" style="margin:0">
        <a class="btn btn-sm btn-primary" href="<?= e(url('admin/work-orders/sheet', ['date' => $todayDate])) ?>" target="_blank"><?= Icons::get('print', 15) ?> Print Work Order Sheet</a>
        <a class="btn btn-sm btn-primary" href="<?= e(url('admin/work-orders/prep-list', ['date' => $prepDate])) ?>" id="prepListLink"><?= Icons::get('print', 15) ?> Download Prep List</a>
      </div>
    </div>
    <div class="table-wrap">
      <table class="grid">
        <thead><tr><th>Order</th><th>Client</th><th>Product</th><th>Qty</th><th>Status</th></tr></thead>
        <tbody>
        <?php if (!$today): ?><tr><td colspan="5" class="empty">No work orders scheduled for this date.</td></tr><?php endif; ?>
        <?php foreach ($today as $w): ?>
          <tr>
            <td>#<?= (int)$w['order_id'] ?></td>
            <td><?= e(trim((string)$w['client_name']) !== '' ? $w['client_name'] : $w['client_email']) ?></td>
            <td><?= e((string)($w['display_title'] ?? $w['title'])) ?></td>
            <td><?= (int)$w['qty'] ?></td>
            <td><span class="badge <?= e($w['status'] === 'complete' ? 'completed' : ($w['status'] === 'filled_from_stock' ? 'filled_from_stock' : ($w['status'] === 'stalled' ? 'stalled' : 'pending'))) ?>"><?= e($w['status'] === 'filled_from_stock' ? 'Filled from stock' : $w['status']) ?></span></td>
          </tr>
        <?php endforeach; ?>
        </tbody>
      </table>
    </div>

    <div class="page-head" style="margin-top:24px">
      <h2><?= Icons::get('clipboard', 18) ?> All Assigned Work Orders</h2>
      <a class="btn btn-sm btn-primary" href="<?= e(url('admin/work-orders')) ?>">Open work orders</a>
    </div>
    <div class="table-wrap">
      <table class="grid">
        <thead><tr><th>Order</th><th>Client</th><th>Product</th><th>Qty</th><th>Status</th></tr></thead>
        <tbody>
        <?php if (!$assigned): ?><tr><td colspan="5" class="empty">Nothing assigned yet.</td></tr><?php endif; ?>
        <?php foreach ($assigned as $w): ?>
          <tr>
            <td>#<?= (int)$w['order_id'] ?></td>
            <td><?= e(trim((string)$w['client_name']) !== '' ? $w['client_name'] : $w['client_email']) ?></td>
            <td><?= e($w['title']) ?></td>
            <td><?= (int)$w['qty'] ?></td>
            <td><span class="badge <?= e($w['status'] === 'complete' ? 'completed' : ($w['status'] === 'filled_from_stock' ? 'filled_from_stock' : ($w['status'] === 'stalled' ? 'stalled' : 'pending'))) ?>"><?= e($w['status'] === 'filled_from_stock' ? 'Filled from stock' : $w['status']) ?></span></td>
          </tr>
        <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  </div>
</div>
<?php
$dashDate = json_encode($todayDate);
page_script(<<<JS
(function(){
  var picker = document.getElementById('woDatePicker');
  if (picker) picker.addEventListener('change', function(){
    if (!picker.value) return;
    window.location = 'index.php?r=admin&date=' + encodeURIComponent(picker.value);
  });
  var link = document.getElementById('prepListLink');
  if (!link) return;
  link.addEventListener('click', async function(e){
    e.preventDefault();
    var r = await hd.post('admin/api', {entity:'work_orders', op:'prep_list_check', date: {$dashDate}});
    if (r.error) { hd.toast(r.message || 'Could not check the prep list', 'error'); return; }
    if (r.empty) { hd.toast(r.message || 'There are no assigned work orders on that date.', 'error'); return; }
    window.location = r.url || link.getAttribute('href');
  });
})();
JS);
?>
