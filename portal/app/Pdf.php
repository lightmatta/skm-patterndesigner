<?php
declare(strict_types=1);

namespace App;

/**
 * Minimal multi-page PDF writer (Helvetica, letter size) with no external deps.
 */
class Pdf
{
    /**
     * @param list<string> $headers
     * @param list<list<string>> $rows
     */
    public static function tableDocument(
        string $title,
        string $subtitle,
        array $headers,
        array $rows,
        string $emptyMessage = 'Nothing to show.',
        string $footer = ''
    ): string {
        $pageW = 612.0;
        $pageH = 792.0;
        $margin = 40.0;
        $usable = $pageW - 2 * $margin;
        $colCount = max(1, count($headers));
        $widths = self::columnWidths($headers, $rows, $usable);
        $bodySize = 9.0;
        $headSize = 9.0;
        $titleSize = 16.0;
        $subSize = 11.0;
        $lineH = 13.0;
        $pages = [];
        $yStart = $pageH - $margin - 28;

        $makeHeader = static function (float $y) use (
            $title, $subtitle, $headers, $widths, $margin, $titleSize, $subSize, $headSize, $lineH
        ): array {
            $ops = [];
            $ops[] = self::textOp($margin, $y, $title, $titleSize, true);
            $y -= 18;
            if ($subtitle !== '') {
                $ops[] = self::textOp($margin, $y, $subtitle, $subSize, false);
                $y -= 16;
            }
            $ops[] = sprintf('0.85 0.85 0.85 rg %.2F %.2F %.2F %.2F re f 0 0 0 rg', $margin, $y - 4, array_sum($widths), $lineH + 4);
            $x = $margin;
            foreach ($headers as $i => $h) {
                $ops[] = self::textOp($x + 3, $y, (string)$h, $headSize, true);
                $x += $widths[$i];
            }
            $y -= $lineH + 6;
            return [$ops, $y];
        };

        $ops = [];
        $y = $yStart;
        [$hdr, $y] = $makeHeader($y);
        $ops = $hdr;

        if (!$rows) {
            $ops[] = self::textOp($margin, $y - 8, $emptyMessage, 11, false);
            $y -= 28;
        } else {
            foreach ($rows as $row) {
                $cellLines = [];
                $rowH = $lineH;
                for ($i = 0; $i < $colCount; $i++) {
                    $text = (string)($row[$i] ?? '');
                    $wrapped = self::wrap($text, $bodySize, max(24, $widths[$i] - 8));
                    $cellLines[$i] = $wrapped;
                    $rowH = max($rowH, count($wrapped) * $lineH);
                }
                if ($y - $rowH < $margin + 20) {
                    $pages[] = implode("\n", $ops);
                    [$hdr, $y] = $makeHeader($yStart);
                    $ops = $hdr;
                }
                $x = $margin;
                for ($i = 0; $i < $colCount; $i++) {
                    $cy = $y;
                    foreach ($cellLines[$i] as $line) {
                        $ops[] = self::textOp($x + 3, $cy, $line, $bodySize, false);
                        $cy -= $lineH;
                    }
                    $x += $widths[$i];
                }
                $y -= $rowH + 2;
                $ops[] = sprintf('0.88 0.88 0.88 RG %.2F %.2F m %.2F %.2F l S 0 0 0 RG', $margin, $y + 6, $margin + $usable, $y + 6);
            }
        }

        if ($footer !== '') {
            $footerLines = self::wrap($footer, 10.0, $usable);
            $footH = count($footerLines) * $lineH + 16;
            if ($y - $footH < $margin + 12) {
                $pages[] = implode("\n", $ops);
                $ops = [];
                $y = $yStart;
            }
            $y -= 14;
            $ops[] = self::textOp($margin, $y, 'Excess stock', 11.0, true);
            $y -= $lineH + 2;
            foreach ($footerLines as $line) {
                $ops[] = self::textOp($margin, $y, $line, 10.0, false);
                $y -= $lineH;
            }
        }
        if ($ops) {
            $pages[] = implode("\n", $ops);
        }

        return self::assemble($pages, $pageW, $pageH);
    }

    /**
     * @param list<string> $headers
     * @param list<list<string>> $rows
     * @return list<float>
     */
    private static function columnWidths(array $headers, array $rows, float $usable): array
    {
        $n = max(1, count($headers));
        $weights = [];
        for ($i = 0; $i < $n; $i++) {
            $weights[$i] = max(4, strlen((string)$headers[$i]));
        }
        foreach (array_slice($rows, 0, 40) as $row) {
            for ($i = 0; $i < $n; $i++) {
                $weights[$i] = max($weights[$i], min(36, strlen((string)($row[$i] ?? ''))));
            }
        }
        $sum = array_sum($weights) ?: $n;
        $widths = [];
        foreach ($weights as $w) {
            $widths[] = max(36, $usable * ($w / $sum));
        }
        $adj = array_sum($widths);
        if ($adj > 0 && abs($adj - $usable) > 0.5) {
            $scale = $usable / $adj;
            foreach ($widths as $i => $w) {
                $widths[$i] = $w * $scale;
            }
        }
        return $widths;
    }

    /** @return list<string> */
    private static function wrap(string $text, float $fontSize, float $maxWidth): array
    {
        $text = trim(preg_replace("/[ \t]+/u", ' ', str_replace(["\r\n", "\r"], "\n", $text)) ?? $text);
        if ($text === '') {
            return [''];
        }
        $out = [];
        foreach (explode("\n", $text) as $para) {
            $words = preg_split('/\s+/u', $para, -1, PREG_SPLIT_NO_EMPTY) ?: [];
            if (!$words) {
                $out[] = '';
                continue;
            }
            $line = '';
            foreach ($words as $word) {
                $try = $line === '' ? $word : $line . ' ' . $word;
                if (self::textWidth($try, $fontSize) <= $maxWidth) {
                    $line = $try;
                    continue;
                }
                if ($line !== '') {
                    $out[] = $line;
                }
                if (self::textWidth($word, $fontSize) <= $maxWidth) {
                    $line = $word;
                    continue;
                }
                $chunk = '';
                $chars = preg_split('//u', $word, -1, PREG_SPLIT_NO_EMPTY) ?: [];
                foreach ($chars as $ch) {
                    $try = $chunk . $ch;
                    if ($chunk !== '' && self::textWidth($try, $fontSize) > $maxWidth) {
                        $out[] = $chunk;
                        $chunk = $ch;
                    } else {
                        $chunk = $try;
                    }
                }
                $line = $chunk;
            }
            if ($line !== '') {
                $out[] = $line;
            }
        }
        return $out ?: [''];
    }

    private static function textWidth(string $text, float $fontSize): float
    {
        return strlen(self::pdfEncode($text)) * $fontSize * 0.5;
    }

    private static function textOp(float $x, float $y, string $text, float $size, bool $bold): string
    {
        $font = $bold ? 'F2' : 'F1';
        return sprintf(
            'BT /%s %.2F Tf %.2F %.2F Td (%s) Tj ET',
            $font,
            $size,
            $x,
            $y,
            self::escape(self::pdfEncode($text))
        );
    }

    private static function pdfEncode(string $text): string
    {
        $converted = @iconv('UTF-8', 'Windows-1252//TRANSLIT', $text);
        if ($converted === false) {
            $converted = preg_replace('/[^\x20-\x7E]/', '?', $text) ?? $text;
        }
        return $converted;
    }

    private static function escape(string $text): string
    {
        return str_replace(['\\', '(', ')', "\r"], ['\\\\', '\\(', '\\)', ''], $text);
    }

    /** @param list<string> $pages */
    private static function assemble(array $pages, float $pageW, float $pageH): string
    {
        $objects = [];
        $objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
        $pageIds = [];
        $font1 = 3;
        $font2 = 4;
        $objects[$font1] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
        $objects[$font2] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>';
        $next = 5;
        $kids = [];
        foreach ($pages as $content) {
            $stream = $content . "\n";
            $contentId = $next++;
            $pageId = $next++;
            $objects[$contentId] = '<< /Length ' . strlen($stream) . " >>\nstream\n" . $stream . 'endstream';
            $objects[$pageId] = sprintf(
                '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 %.2F %.2F] /Contents %d 0 R /Resources << /Font << /F1 %d 0 R /F2 %d 0 R >> >> >>',
                $pageW,
                $pageH,
                $contentId,
                $font1,
                $font2
            );
            $kids[] = $pageId . ' 0 R';
            $pageIds[] = $pageId;
        }
        $objects[2] = '<< /Type /Pages /Kids [' . implode(' ', $kids) . '] /Count ' . count($pageIds) . ' >>';

        ksort($objects);
        $pdf = "%PDF-1.4\n";
        $offsets = [];
        foreach ($objects as $id => $body) {
            $offsets[$id] = strlen($pdf);
            $pdf .= $id . " 0 obj\n" . $body . "\nendobj\n";
        }
        $xref = strlen($pdf);
        $maxId = max(array_keys($objects));
        $pdf .= "xref\n0 " . ($maxId + 1) . "\n";
        $pdf .= "0000000000 65535 f \n";
        for ($i = 1; $i <= $maxId; $i++) {
            $pdf .= sprintf("%010d 00000 n \n", $offsets[$i] ?? 0);
        }
        $pdf .= "trailer << /Size " . ($maxId + 1) . " /Root 1 0 R >>\nstartxref\n{$xref}\n%%EOF\n";
        return $pdf;
    }
}
