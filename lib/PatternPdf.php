<?php
declare(strict_types=1);

require_once __DIR__ . '/fpdf/fpdf.php';

final class PatternPdf extends FPDF
{
    public function Header(): void
    {
        $this->SetFillColor(28, 26, 23);
        $this->Rect(0, 0, 210, 11, 'F');
        $this->SetTextColor(224, 164, 106);
        $this->SetFont('Helvetica', 'B', 9);
        $this->SetXY(12, 3);
        $this->Cell(140, 5, 'KnitForge CAD', 0, 0, 'L');
        $this->SetFont('Helvetica', '', 8);
        $this->SetTextColor(196, 186, 170);
        $this->Cell(0, 5, 'Technical jumper pattern', 0, 0, 'R');
        $this->SetTextColor(28, 26, 23);
        $this->Ln(12);
    }

    public function Footer(): void
    {
        $this->SetY(-12);
        $this->SetDrawColor(210, 198, 180);
        $this->Line(12, $this->GetY(), 198, $this->GetY());
        $this->SetFont('Helvetica', '', 8);
        $this->SetTextColor(110, 102, 92);
        $this->Cell(0, 8, 'Page ' . $this->PageNo() . '  ·  KnitForge CAD', 0, 0, 'R');
    }
}

function knitforge_pdf(array $payload): string
{
    $doc = $payload['document'] ?? [];
    $active = $payload['active'] ?? [];
    $pdf = new PatternPdf('P', 'mm', 'A4');
    $pdf->SetMargins(14, 18, 14);
    $pdf->SetAutoPageBreak(true, 16);
    $pdf->SetTitle(pdf_text((string) ($doc['title'] ?? 'KnitForge pattern')));
    $pdf->AddPage();
    cover_page($pdf, $doc, $active);
    sizes_page($pdf, $payload['sizes'] ?? [], $doc);
    schematic_page($pdf, $active, $doc);
    instruction_pages($pdf, $payload['instructions'] ?? [], $doc, $active);
    $floats = $payload['floats'] ?? [];
    if ($floats) {
        float_page($pdf, $floats, $doc);
    }
    return $pdf->Output('S');
}

function cover_page(PatternPdf $pdf, array $doc, array $active): void
{
    $pdf->SetFont('Helvetica', 'B', 22);
    $pdf->SetTextColor(28, 26, 23);
    $pdf->MultiCell(0, 10, pdf_text((string) ($doc['title'] ?? 'Untitled jumper')));
    $pdf->SetFont('Helvetica', '', 11);
    $pdf->SetTextColor(80, 72, 62);
    $bits = [
        labelize((string) ($doc['construction'] ?? '')),
        ($doc['direction'] ?? '') === 'top_down' ? 'Top-down' : 'Bottom-up',
        ($doc['method'] ?? '') === 'seamless' ? 'Seamless' : 'Seamed',
        ($doc['closure'] ?? 'pullover') === 'cardigan' ? 'Cardigan' : 'Pullover',
        'Size ' . (string) ($active['sizeCode'] ?? ''),
    ];
    $pdf->Cell(0, 6, pdf_text(implode('   ·   ', $bits)), 0, 1);
    $pdf->Ln(2);
    $gauge = $active['gauge'] ?? ($doc['gauge'] ?? []);
    $pdf->SetFont('Helvetica', 'B', 12);
    $pdf->SetTextColor(28, 26, 23);
    $pdf->Cell(0, 8, 'Gauge and ease', 0, 1);
    $pdf->SetFont('Helvetica', '', 10);
    $pdf->MultiCell(0, 5, pdf_text(sprintf(
        'Blocked gauge %s sts and %s rows per 10 cm. Swatch growth %s%%. Ease %s cm (%s).',
        num($gauge['stitches'] ?? 0),
        num($gauge['rows'] ?? 0),
        num($gauge['growthPct'] ?? ($doc['gauge']['growthPct'] ?? 0)),
        num($active['easeCm'] ?? 0),
        (string) ($doc['easePreset'] ?? 'classic')
    )));
    $finished = $active['finished'] ?? [];
    $pdf->Ln(1);
    $pdf->SetFont('Helvetica', '', 10);
    $pdf->MultiCell(0, 5, pdf_text(sprintf(
        'Finished chest %s cm, body length %s cm, sleeve length %s cm, upper arm %s cm, wrist %s cm, neck %s cm.',
        num($finished['chest'] ?? 0),
        num($finished['bodyLength'] ?? 0),
        num($finished['sleeveLength'] ?? 0),
        num($finished['upperArm'] ?? 0),
        num($finished['wrist'] ?? 0),
        num($finished['neck'] ?? 0)
    )));
    $pdf->Ln(3);
    $pdf->SetFont('Helvetica', 'B', 12);
    $pdf->Cell(0, 8, 'Yarn', 0, 1);
    $pdf->SetFont('Helvetica', 'B', 8);
    $pdf->SetFillColor(236, 230, 220);
    foreach (['Yarn', 'Weight', 'Fibre', 'M / skein', 'Buffered m', 'Skeins'] as $i => $head) {
        $pdf->Cell($i === 0 ? 48 : 26, 6, $head, 0, 0, 'L', true);
    }
    $pdf->Ln();
    $pdf->SetFont('Helvetica', '', 8);
    $per = [];
    foreach (($active['yardage']['perYarn'] ?? []) as $yarn) {
        $per[$yarn['id'] ?? ''] = $yarn;
    }
    foreach (($doc['yarns'] ?? []) as $yarn) {
        $stat = $per[$yarn['id'] ?? ''] ?? [];
        $pdf->Cell(48, 6, pdf_text((string) ($yarn['name'] ?? 'Yarn')), 0, 0);
        $pdf->Cell(26, 6, pdf_text((string) ($yarn['weight'] ?? '')), 0, 0);
        $pdf->Cell(26, 6, pdf_text(mb_substr((string) ($yarn['fiber'] ?? ''), 0, 18)), 0, 0);
        $pdf->Cell(26, 6, num($yarn['metersPerSkein'] ?? 0), 0, 0);
        $pdf->Cell(26, 6, num($stat['buffered'] ?? 0), 0, 0);
        $pdf->Cell(26, 6, (string) ($stat['skeins'] ?? 0), 0, 1);
    }
    $yard = $active['yardage'] ?? [];
    $pdf->Ln(2);
    $pdf->SetFont('Helvetica', '', 10);
    $pdf->MultiCell(0, 5, pdf_text(sprintf(
        'Estimated yarn %s m for %s stitches, plus a 10%% buffer (%s m, %s skeins at the main weight factor).',
        num($yard['meters'] ?? 0),
        (string) ($yard['stitches'] ?? 0),
        num($yard['buffered'] ?? 0),
        (string) ($yard['skeins'] ?? 0)
    )));
    $warnings = $active['warnings'] ?? [];
    if ($warnings) {
        $pdf->Ln(2);
        $pdf->SetFont('Helvetica', 'B', 11);
        $pdf->Cell(0, 7, 'Drafting notes', 0, 1);
        $pdf->SetFont('Helvetica', '', 9);
        foreach ($warnings as $warning) {
            $pdf->MultiCell(0, 4.5, pdf_text('· ' . (string) $warning));
        }
    }
}

function sizes_page(PatternPdf $pdf, array $sizes, array $doc): void
{
    $pdf->AddPage();
    $pdf->SetFont('Helvetica', 'B', 16);
    $pdf->SetTextColor(28, 26, 23);
    $pdf->Cell(0, 8, 'Graded sizes', 0, 1);
    $pdf->SetFont('Helvetica', '', 9);
    $pdf->SetTextColor(80, 72, 62);
    $pdf->MultiCell(0, 4.5, 'Each size is solved from its own body block, the shared gauge, and the ease preset. Seam status is the constraint check for that size.');
    $pdf->Ln(2);
    $pdf->SetFont('Helvetica', 'B', 8);
    $pdf->SetFillColor(236, 230, 220);
    $cols = [22, 28, 28, 28, 32, 28];
    $heads = ['Size', 'Chest cm', 'Body sts', 'Sleeve sts', 'Yarn m', 'Seams'];
    foreach ($heads as $i => $head) {
        $pdf->Cell($cols[$i], 7, $head, 0, 0, 'L', true);
    }
    $pdf->Ln();
    $pdf->SetFont('Helvetica', '', 9);
    foreach ($sizes as $index => $size) {
        if ($index % 2 === 0) {
            $pdf->SetFillColor(248, 244, 237);
        } else {
            $pdf->SetFillColor(255, 252, 247);
        }
        $values = [
            (string) ($size['code'] ?? ''),
            num($size['chest'] ?? 0),
            (string) ($size['bodySts'] ?? ''),
            (string) ($size['sleeveSts'] ?? ''),
            num($size['meters'] ?? 0),
            !empty($size['seamOk']) ? 'Matched' : 'Review',
        ];
        foreach ($values as $i => $value) {
            $pdf->Cell($cols[$i], 6.5, pdf_text($value), 0, 0, 'L', true);
        }
        $pdf->Ln();
    }
    $pdf->Ln(4);
    $pdf->SetFont('Helvetica', '', 9);
    $pdf->MultiCell(0, 4.5, 'Ease for the size on screen is printed with the schematic. Buffered yarn includes the 10% safety margin.');
}

function schematic_page(PatternPdf $pdf, array $active, array $doc): void
{
    $pdf->AddPage();
    $pdf->SetFont('Helvetica', 'B', 16);
    $pdf->SetTextColor(28, 26, 23);
    $pdf->Cell(0, 8, pdf_text('Schematic  ·  ' . ($active['sizeCode'] ?? '')), 0, 1);
    $board = $active['board'] ?? ['width' => 100, 'height' => 80];
    $bw = max(1.0, (float) ($board['width'] ?? 100));
    $bh = max(1.0, (float) ($board['height'] ?? 80));
    $x0 = 16.0;
    $y0 = 32.0;
    $boxW = 178.0;
    $boxH = 145.0;
    $scale = min($boxW / $bw, $boxH / $bh);
    $pdf->SetDrawColor(214, 206, 192);
    $pdf->Rect($x0, $y0, $bw * $scale, $bh * $scale);
    foreach (($active['seams'] ?? []) as $seam) {
        if (!isset($seam['ax'], $seam['ay'], $seam['bx'], $seam['by'])) {
            continue;
        }
        if (!empty($seam['ok'])) {
            $pdf->SetDrawColor(90, 140, 124);
        } else {
            $pdf->SetDrawColor(190, 72, 54);
        }
        $pdf->Line(
            $x0 + (float) $seam['ax'] * $scale,
            $y0 + ($bh - (float) $seam['ay']) * $scale,
            $x0 + (float) $seam['bx'] * $scale,
            $y0 + ($bh - (float) $seam['by']) * $scale
        );
    }
    foreach (($active['panels'] ?? []) as $panel) {
        $place = $panel['place'] ?? null;
        $poly = $panel['polygon'] ?? [];
        if (!$place || count($poly) < 3) {
            continue;
        }
        if (($panel['schematic']['type'] ?? '') === 'in-round') {
            draw_round_schematic($pdf, $panel, $place, $x0, $y0, $bh, $scale);
            continue;
        }
        set_hex_draw($pdf, (string) ($panel['colour'] ?? '#8a8a8a'));
        $pdf->SetLineWidth(0.4);
        $pts = [];
        foreach ($poly as $point) {
            $cx = (float) $place['x'] + (float) $point['x'];
            $cy = (float) $place['y'] + (float) $point['y'];
            $pts[] = [$x0 + $cx * $scale, $y0 + ($bh - $cy) * $scale];
        }
        $count = count($pts);
        for ($i = 0; $i < $count; $i++) {
            $a = $pts[$i];
            $b = $pts[($i + 1) % $count];
            $pdf->Line($a[0], $a[1], $b[0], $b[1]);
        }
        $cx = 0.0;
        $cy = 0.0;
        foreach ($pts as $pt) {
            $cx += $pt[0];
            $cy += $pt[1];
        }
        $cx /= $count;
        $cy /= $count;
        $pdf->SetFont('Helvetica', '', 7);
        $pdf->SetTextColor(40, 36, 30);
        $pdf->SetXY($cx - 16, $cy - 2);
        $pdf->Cell(32, 4, pdf_text((string) ($panel['name'] ?? '')), 0, 0, 'C');
    }
    $pdf->SetLineWidth(0.2);
    $pdf->SetY($y0 + $bh * $scale + 6);
    $pdf->SetFont('Helvetica', 'B', 11);
    $pdf->SetTextColor(28, 26, 23);
    $pdf->Cell(0, 6, 'Ease', 0, 1);
    $pdf->SetFont('Helvetica', '', 8);
    foreach (($active['easeReport'] ?? []) as $point) {
        $pdf->Cell(0, 4.5, pdf_text(sprintf(
            '%s: body %s cm, garment %s cm, ease %s cm (%s)',
            $point['label'] ?? '',
            num($point['bodyCm'] ?? 0),
            num($point['garmentCm'] ?? 0),
            num($point['easeCm'] ?? 0),
            $point['status'] ?? ''
        )), 0, 1);
    }
    $pdf->Ln(2);
    $pdf->SetFont('Helvetica', '', 8);
    $pdf->MultiCell(0, 4, 'Teal links are mating edges the solver accepts. Review links still need a look before sewing.');
}

function instruction_pages(PatternPdf $pdf, array $instructions, array $doc, array $active): void
{
    $pdf->AddPage();
    $pdf->SetFont('Helvetica', 'B', 16);
    $pdf->SetTextColor(28, 26, 23);
    $pdf->Cell(0, 8, 'Written instructions', 0, 1);
    $pdf->SetFont('Helvetica', '', 9);
    $pdf->SetTextColor(70, 64, 56);
    $round = ($doc['method'] ?? '') === 'seamless';
    $pdf->MultiCell(0, 4.5, pdf_text($round
        ? 'Seamless pieces are read as right-side rounds. Flat pieces alternate right side and wrong side, and wrong-side rows are flipped and read left to right as the knitter works them.'
        : 'Flat pieces alternate right side and wrong side. Wrong-side rows in the charted lines are flipped so the written stitch is the action on that row.'));
    $pdf->Ln(1);
    foreach (($instructions['panels'] ?? []) as $panel) {
        $pdf->SetFont('Helvetica', 'B', 12);
        $pdf->SetTextColor(28, 26, 23);
        if ($pdf->GetY() > 250) {
            $pdf->AddPage();
        }
        $pdf->Cell(0, 7, pdf_text((string) ($panel['name'] ?? 'Panel')), 0, 1);
        $pdf->SetFont('Helvetica', '', 9);
        $pdf->SetTextColor(40, 36, 32);
        foreach (($panel['lines'] ?? []) as $line) {
            $pdf->MultiCell(0, 4.4, pdf_text((string) $line));
        }
        if (!empty($panel['issues'])) {
            $pdf->SetTextColor(150, 54, 40);
            foreach ($panel['issues'] as $issue) {
                $pdf->MultiCell(0, 4.2, pdf_text('Check: ' . ($issue['message'] ?? '')));
            }
            $pdf->SetTextColor(40, 36, 32);
        }
        $pdf->Ln(1);
    }
    $pdf->Ln(2);
    $pdf->SetFont('Helvetica', 'B', 12);
    $pdf->Cell(0, 7, 'Stitch legend', 0, 1);
    $pdf->SetFont('Helvetica', '', 9);
    $legend = $instructions['legend'] ?? [];
    if (!$legend) {
        $pdf->MultiCell(0, 4.5, 'This size uses knit, purl, and the shaping described above.');
        return;
    }
    foreach ($legend as $item) {
        $pdf->Cell(0, 4.6, pdf_text(($item['abbr'] ?? '') . '    ' . ($item['name'] ?? '')), 0, 1);
    }
}

function float_page(PatternPdf $pdf, array $floats, array $doc): void
{
    $pdf->AddPage();
    $pdf->SetFont('Helvetica', 'B', 16);
    $pdf->Cell(0, 8, 'Colourwork floats', 0, 1);
    $pdf->SetFont('Helvetica', '', 9);
    $mode = (($doc['settings']['colourMode'] ?? 'stranded') === 'intarsia') ? 'Intarsia' : 'Stranded';
    $pdf->MultiCell(0, 4.5, pdf_text($mode . ' colourwork. Floats longer than 5 stitches should be trapped on the wrong side.'));
    $pdf->Ln(1);
    foreach (array_slice($floats, 0, 60) as $float) {
        $pdf->MultiCell(0, 4.4, pdf_text(sprintf(
            '%s row %s: %s floats %s stitches at column %s. Trap the unused yarn.',
            $float['panelName'] ?? 'Panel',
            $float['row'] ?? '',
            $float['colourName'] ?? 'Colour',
            $float['gap'] ?? '',
            $float['at'] ?? ''
        )));
    }
}

function draw_round_schematic(PatternPdf $pdf, array $panel, array $place, float $x0, float $y0, float $bh, float $scale): void
{
    $spec = $panel['schematic'];
    $pdf->SetDrawColor(90, 90, 90);
    $pdf->SetLineWidth(0.35);
    $map = static function (float $x, float $y) use ($place, $x0, $y0, $bh, $scale): array {
        return [
            $x0 + ((float) $place['x'] + $x) * $scale,
            $y0 + ($bh - ((float) $place['y'] + $y)) * $scale,
        ];
    };
    $ring = static function (float $radius) use ($spec, $map, $pdf): void {
        $prev = null;
        for ($i = 0; $i <= 48; $i++) {
            $a = ($i / 48) * M_PI * 2;
            $pt = $map((float) $spec['cx'] + cos($a) * $radius, (float) $spec['cy'] + sin($a) * $radius);
            if ($prev) {
                $pdf->Line($prev[0], $prev[1], $pt[0], $pt[1]);
            }
            $prev = $pt;
        }
    };
    $ring((float) $spec['outerR']);
    $ring((float) $spec['innerR']);
    $body = $spec['body'] ?? null;
    if (is_array($body)) {
        $a = $map((float) $body['x'], (float) $body['y']);
        $b = $map((float) $body['x'] + (float) $body['w'], (float) $body['y'] + (float) $body['h']);
        $pdf->Rect(min($a[0], $b[0]), min($a[1], $b[1]), abs($b[0] - $a[0]), abs($b[1] - $a[1]));
    }
    $pdf->SetDrawColor(61, 107, 140);
    $pdf->SetLineWidth(0.6);
    foreach (($spec['arcs'] ?? []) as $arc) {
        $prev = null;
        for ($i = 0; $i <= 24; $i++) {
            $a = (float) $arc['a0'] + ((float) $arc['a1'] - (float) $arc['a0']) * ($i / 24);
            $pt = $map((float) $spec['cx'] + cos($a) * (float) $spec['outerR'], (float) $spec['cy'] + sin($a) * (float) $spec['outerR']);
            if ($prev) {
                $pdf->Line($prev[0], $prev[1], $pt[0], $pt[1]);
            }
            $prev = $pt;
        }
    }
    $label = $map((float) $spec['cx'], (float) $spec['cy']);
    $pdf->SetFont('Helvetica', '', 7);
    $pdf->SetTextColor(40, 36, 30);
    $pdf->SetXY($label[0] - 16, $label[1] - 2);
    $pdf->Cell(32, 4, pdf_text((string) ($panel['name'] ?? 'Yoke')), 0, 0, 'C');
}

function set_hex_draw(PatternPdf $pdf, string $hex): void
{
    $rgb = hex_rgb($hex);
    $pdf->SetDrawColor($rgb[0], $rgb[1], $rgb[2]);
}

function hex_rgb(string $hex): array
{
    $hex = ltrim($hex, '#');
    if (strlen($hex) === 3) {
        $hex = $hex[0] . $hex[0] . $hex[1] . $hex[1] . $hex[2] . $hex[2];
    }
    if (!preg_match('/^[0-9a-fA-F]{6}$/', $hex)) {
        return [80, 80, 80];
    }
    return [hexdec(substr($hex, 0, 2)), hexdec(substr($hex, 2, 2)), hexdec(substr($hex, 4, 2))];
}

function pdf_text(string $text): string
{
    $text = str_replace(["\r", '—', '–', '’', '‘', '“', '”', '·'], ['', '-', '-', "'", "'", '"', '"', '-'], $text);
    $out = iconv('UTF-8', 'Windows-1252//TRANSLIT//IGNORE', $text);
    if ($out === false) {
        return preg_replace('/[^\x09\x0A\x20-\x7E]/', '?', $text) ?? '';
    }
    return $out;
}

function num(mixed $value): string
{
    return (string) (is_numeric($value) ? round((float) $value, 1) : $value);
}

function labelize(string $id): string
{
    return ucwords(str_replace('_', ' ', $id));
}
