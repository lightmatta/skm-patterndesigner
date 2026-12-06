<?php
declare(strict_types=1);

namespace App;

/**
 * System-wide settings stored in the `settings` key/value table.
 */
class Settings
{
    private static array $cache = [];

    public static function all(): array
    {
        if (self::$cache) {
            return self::$cache;
        }
        $rows = Database::pdo()->query('SELECT key, value FROM settings')->fetchAll();
        foreach ($rows as $row) {
            self::$cache[$row['key']] = $row['value'];
        }
        return self::$cache;
    }

    public static function get(string $key, ?string $default = null): ?string
    {
        $all = self::all();
        return array_key_exists($key, $all) ? $all[$key] : $default;
    }

    public static function set(string $key, string $value): void
    {
        $stmt = Database::pdo()->prepare(
            'INSERT INTO settings (key, value) VALUES (?, ?)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value'
        );
        $stmt->execute([$key, $value]);
        self::$cache[$key] = $value;
    }

    /** When on, wholesale catalog cards and product pages show stock counts. */
    public static function wholesaleShowStock(): bool
    {
        return self::get('wholesale_show_stock', '0') === '1';
    }

    /** Wholesale sell price as a percent of retail (default 65). */
    public static function wholesalePercent(): int
    {
        $n = (int)self::get('wholesale_percent', '65');
        return max(0, min(100, $n));
    }

    /**
     * Effective wholesale percent of retail for a shopper.
     * users.discount_percent > 0 overrides the global wholesale_percent.
     */
    public static function wholesalePercentFor(?array $user = null): int
    {
        $override = (int)($user['discount_percent'] ?? 0);
        if ($override > 0) {
            return max(1, min(100, $override));
        }
        return self::wholesalePercent();
    }

    public static function wholesaleCents(int $retailCents, ?array $user = null): int
    {
        return (int)round($retailCents * self::wholesalePercentFor($user) / 100);
    }

    /** Pre-order sell price as a percent of retail (default 50). */
    public static function preOrderPercent(): int
    {
        $n = (int)self::get('pre_order_percent', '50');
        return max(0, min(100, $n));
    }

    public static function preOrderCents(int $retailCents): int
    {
        return (int)round($retailCents * self::preOrderPercent() / 100);
    }

    /** Persist order type as wholesale | pre_order. */
    public static function normalizeOrderType(?string $type): string
    {
        $t = strtolower(trim((string)$type));
        $t = str_replace([' ', '-'], '_', $t);
        return $t === 'pre_order' ? 'pre_order' : 'wholesale';
    }

    public static function orderTypeLabel(string $type): string
    {
        return self::normalizeOrderType($type) === 'pre_order' ? 'Pre-Order' : 'Wholesale';
    }

    /**
     * Unit price for invoices/reports: Pre-Order uses the global pre-order
     * percent; Wholesale uses the client's wholesale (or override) percent.
     */
    public static function unitCentsForOrderType(int $retailCents, ?string $orderType, ?array $user = null): int
    {
        if (self::normalizeOrderType($orderType) === 'pre_order') {
            return self::preOrderCents($retailCents);
        }
        return self::wholesaleCents($retailCents, $user);
    }

    /** Storefront price using the logged-in shopper's override, if any. */
    public static function shopperWholesaleCents(int $retailCents): int
    {
        return self::wholesaleCents($retailCents, Auth::dbUser());
    }

    /** Default wholesale minimum order quantity for a product (used on new catalog rows). */
    public static function productMinQty(): int
    {
        return max(1, (int)self::get('product_min_qty', '10'));
    }

    /** Default skeins per tray for a product (used on new catalog rows and tray splits). */
    public static function productSpt(): int
    {
        return max(1, (int)self::get('product_spt', '10'));
    }

    /** Effective SPT for a product row (falls back to the global default). */
    public static function sptForProduct(?array $product): int
    {
        $n = (int)($product['spt'] ?? 0);
        return $n > 0 ? $n : self::productSpt();
    }

    /** Effective minimum for a product row (falls back to the global default). */
    public static function minQtyForProduct(array $product): int
    {
        $n = (int)($product['min_qty'] ?? $product['product_min_qty'] ?? 0);
        return $n > 0 ? $n : self::productMinQty();
    }

    /** Whether a user row is allowed to order below product Min. */
    public static function userIgnoresMin(?array $user): bool
    {
        return $user !== null && (int)($user['ignore_min_quantities'] ?? 0) === 1;
    }

    /**
     * Lowest qty a wholesale client may order of a product.
     * Always at least the products.min_qty column unless Ignore min is set.
     * $bundleMin can raise the floor further for bundle memberships.
     */
    public static function wholesaleFloorQty(array $product, bool $ignoreMin, int $bundleMin = 1): int
    {
        if ($ignoreMin) {
            return 1;
        }
        return max(self::minQtyForProduct($product), max(1, $bundleMin));
    }

    /** ISO currency the company bills in (default AUD). */
    public static function currency(): string
    {
        return Currency::company();
    }

    /** Desktop Notification API for incoming instant messages. */
    public static function imBrowserNotifications(): bool
    {
        return self::get('im_browser_notifications', '0') === '1';
    }

    /** Admin-only alerts for new orders, applications, cancellations, completions. */
    public static function adminEventAlerts(): bool
    {
        return self::get('admin_event_alerts', '0') === '1';
    }

    /** Analyse feature images during Shopify API and CSV imports. */
    public static function detectColoursOnImport(): bool
    {
        return self::get('detect_colours_on_import', '0') === '1';
    }

    public const EXCESS_LOCATIONS_KEY = 'excess_stock_locations';
    public const DEFAULT_EXCESS_NAME = 'Skein Machine Yarn Store';

    /**
     * Ordered pack-and-post locations for excess work-order stock.
     * The first entry is the default for every work order and tray.
     *
     * @return list<array{id:string,name:string}>
     */
    public static function excessStockLocations(): array
    {
        $raw = self::get(self::EXCESS_LOCATIONS_KEY, '');
        $decoded = json_decode((string)$raw, true);
        $list = self::normalizeExcessLocations($decoded);
        if (!$list) {
            $list = [['id' => 'loc_default', 'name' => self::DEFAULT_EXCESS_NAME]];
        }
        return $list;
    }

    /**
     * @param mixed $value
     * @return list<array{id:string,name:string}>
     */
    public static function normalizeExcessLocations($value): array
    {
        $out = [];
        $seen = [];
        foreach ((array)$value as $i => $item) {
            if (is_string($item)) {
                $name = trim($item);
                $id = 'loc_' . substr(sha1($name . '-' . $i), 0, 10);
            } elseif (is_array($item)) {
                $name = trim((string)($item['name'] ?? ''));
                $id = preg_replace('/[^a-zA-Z0-9_-]/', '', (string)($item['id'] ?? '')) ?? '';
                if ($id === '') {
                    $id = 'loc_' . substr(sha1($name . '-' . $i), 0, 10);
                }
            } else {
                continue;
            }
            if ($name === '') {
                continue;
            }
            if (isset($seen[$id])) {
                $id .= '_' . $i;
            }
            $seen[$id] = true;
            $out[] = ['id' => $id, 'name' => $name];
        }
        return $out;
    }

    /**
     * @param mixed $value
     * @return list<array{id:string,name:string}>
     */
    public static function setExcessStockLocations($value): array
    {
        $list = self::normalizeExcessLocations($value);
        if (!$list) {
            $list = [['id' => 'loc_default', 'name' => self::DEFAULT_EXCESS_NAME]];
        }
        self::set(self::EXCESS_LOCATIONS_KEY, json_encode($list, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
        return $list;
    }

    /** @return array{id:string,name:string} */
    public static function defaultExcessLocation(): array
    {
        $list = self::excessStockLocations();
        return $list[0];
    }

    /** @return array{id:string,name:string}|null */
    public static function excessLocationById(?string $id): ?array
    {
        $id = trim((string)$id);
        if ($id === '') {
            return null;
        }
        foreach (self::excessStockLocations() as $loc) {
            if ($loc['id'] === $id) {
                return $loc;
            }
        }
        return null;
    }

    /**
     * Own location, else parent, else the default location.
     *
     * @param array<string,mixed> $wo
     * @param array<string,mixed>|null $parent
     * @return array{id:string,name:string}
     */
    public static function resolveExcessLocation(array $wo, ?array $parent = null): array
    {
        $own = self::excessLocationById(isset($wo['excess_location']) ? (string)$wo['excess_location'] : null);
        if ($own) {
            return $own;
        }
        if ($parent) {
            $fromParent = self::excessLocationById(isset($parent['excess_location']) ? (string)$parent['excess_location'] : null);
            if ($fromParent) {
                return $fromParent;
            }
        }
        return self::defaultExcessLocation();
    }
}
