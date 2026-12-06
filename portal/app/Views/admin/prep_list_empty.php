<?php
use App\Icons;
/** @var string $active */
?>
<div class="shell">
  <?php require __DIR__ . '/_sidebar.php'; ?>
  <div class="content">
    <div class="page-head"><div><h1><?= Icons::get('clipboard', 22) ?> Prep List</h1>
      <p class="muted">Tomorrow’s assigned work orders.</p></div></div>
    <div class="flash warn" role="status">There are no assigned work orders tomorrow.</div>
    <p><a class="btn btn-primary" href="<?= e(url('admin')) ?>">Back to dashboard</a></p>
  </div>
</div>
