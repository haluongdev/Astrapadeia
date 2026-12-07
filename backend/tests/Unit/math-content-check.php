<?php

declare(strict_types=1);

use Scholyx\Shared\Validation\MathContent as Math;

require __DIR__ . '/../../app/Shared/Validation/MathContent.php';

function same(mixed $expected, mixed $actual, string $label): void
{
    if ($expected !== $actual) {
        throw new RuntimeException($label . ': expected ' . var_export($expected, true) . ', got ' . var_export($actual, true));
    }
}

$cases = [
    ['Văn bản tiếng Việt', Math::CANONICAL],
    ['Mã ma_de_2026 và A1-B2', Math::CANONICAL],
    ['Giá \\$5, giảm \\$2', Math::CANONICAL],
    ['`$x^2` và $y=1$', Math::CANONICAL],
    ["```text\n" . '$$$x$$$' . "\n```\n\n" . '$y=1$', Math::CANONICAL],
    ["~~~text\n" . '$x^' . "\n~~~", Math::CANONICAL],
    ['$a_n$ và $x^2$ trong một câu.', Math::CANONICAL],
    ['$S_{ABC} = \\frac{1}{2}AB\\cdot BC$', Math::CANONICAL],
    ['$\\log_a(a^3)$', Math::CANONICAL],
    ['$\\sqrt{x^2 + 1}$', Math::CANONICAL],
    ['$\\int_0^2 (2x + 1)\\,dx$', Math::CANONICAL],
    ["\$y' = 3x^2 - 3\$", Math::CANONICAL],
    ['$\\begin{pmatrix}1&2\\\\3&4\\end{pmatrix}$', Math::CANONICAL],
    ['$$x^2$$', Math::CANONICAL],
    ["Đoạn Markdown\n\n\$\$\nx^2 + 1\n\$\$\n\n- \$y\$", Math::CANONICAL],
    ['\\(x^2\\)', Math::NORMALIZE, '$x^2$'],
    ["\n\\[\nx^2\n\\]\n", Math::NORMALIZE, "\n\$\$\nx^2\n\$\$\n"],
    ['**Giá trị** \\(x + 1\\) và \\(y=2\\).', Math::NORMALIZE, '**Giá trị** $x + 1$ và $y=2$.'],
    [' x^2 + 1 ', Math::NORMALIZE, ' $x^2 + 1$ '],
    ['y = x^3 - 3x + 1', Math::NORMALIZE, '$y = x^3 - 3x + 1$'],
    ['Tính x^2 + 1.', Math::REVIEW],
    ['S_ABC', Math::REVIEW],
    ['√9 và x²', Math::REVIEW],
    ['log_a(a^3)', Math::REVIEW],
    ['2^(x - 1) = 8', Math::REVIEW],
    ['$$$x^2$$$', Math::REVIEW],
    ['$x^2', Math::REVIEW],
    ['$\\frac{1}{2$', Math::REVIEW],
    ['$\\begin{matrix}1\\end{cases}$', Math::REVIEW],
    ['Tex $x^$ còn thiếu toán hạng', Math::REVIEW],
    ['Câu văn $$x^2$$ có thêm chữ', Math::REVIEW],
    ['\\(x\\)\\(y\\)', Math::REVIEW],
];
foreach ($cases as $case) {
    [$before, $status] = $case;
    $after = $case[2] ?? $before;
    $r = Math::inspect($before, true);
    same($status, $r['status'], $before);
    same($before, $r['before'], 'before');
    same($after ?? $before, $r['after'], 'after');
    same($r['after'], Math::inspect($r['after'], true)['after'], 'idempotence');
}

$doc = ['id' => 'x^2', 'noi_dung' => 'Tính \\(x^2\\).', 'du_lieu_cau_hoi' => (object)[
    'phuong_an' => ['x = 2', '$x = 3$', 'B'],
    'menh_de' => [(object)['id' => 'a', 'text' => '\\(y=5\\)']],
    'metadata' => (object)[],
], 'dap_an_dung' => ['index' => 1, 'gia_tri' => 'x^2']];
$r = Math::document('questions', $doc, true);
same(Math::NORMALIZE, $r['status'], 'object classification');
same(3, count($r['changes']), 'changed fields');
same('Tính $x^2$.', $r['after']['noi_dung'], 'stem');
same(['$x = 2$', '$x = 3$', 'B'], $r['after']['du_lieu_cau_hoi']->phuong_an, 'ordered options');
same('a', $r['after']['du_lieu_cau_hoi']->menh_de[0]->id, 'proposition id');
same($doc['du_lieu_cau_hoi']->metadata, $r['after']['du_lieu_cau_hoi']->metadata, 'metadata object');
same($doc['dap_an_dung'], $r['after']['dap_an_dung'], 'answer');
same($doc['id'], $r['after']['id'], 'id');
same(Math::CANONICAL, Math::document('questions', $r['after'], true)['status'], 'second pass');
$invalid = ['content' => '\\(x\\)', 'options' => [42]];
$r = Math::document('questions', $invalid);
same(Math::REVIEW, $r['status'], 'invalid nested type');
same($invalid, $r['after'], 'invalid data is not partially rewritten');
same(['options.0'], array_keys($r['issues']), 'invalid field path');
same(Math::REVIEW, Math::document('lessons', ['content' => '$x'])['status'], 'lesson validation');
same(Math::NORMALIZE, Math::document('rag', ['contentSnippet' => 'Giá trị \\(x\\).'])['status'], 'RAG normalization');
same(Math::CANONICAL, Math::document('exams', ['description' => '$x'])['status'], 'non-display metadata excluded');
echo count($cases) . " text cases plus 5 structured/field-scope scenarios passed.\n";
