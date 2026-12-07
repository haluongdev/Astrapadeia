<?php

declare(strict_types=1);

namespace Scholyx\Shared\Validation;

/** Markdown+KaTeX storage contract. Deliberately not an algebra or TeX parser. */
final class MathContent
{
    public const CANONICAL = 'CANONICAL';
    public const NORMALIZE = 'NEEDS_NORMALIZATION';
    public const REVIEW = 'AMBIGUOUS_OR_INVALID';
    public const AI_INSTRUCTIONS = 'Dùng Markdown và LaTeX tương thích KaTeX: $...$ cho toán trong câu, $$...$$ đứng riêng cho toán khối. Không bỏ hoặc lồng dấu phân cách; không tự ý đổi biểu thức, kết luận, đáp án hay schema. Viết dấu đô la thường bằng Markdown escape.';

    /** @return array{status:string,before:string,after:string,issues:list<string>,hasMath:bool} */
    public static function inspect(string $text, bool $mathContext = false): array
    {
        if (strlen($text) > 200_000) {
            return ['status' => self::REVIEW, 'before' => $text, 'after' => $text, 'issues' => ['Nội dung vượt giới hạn kiểm tra.'], 'hasMath' => false];
        }
        $issues = [];
        $edits = [];
        $hasMath = false;
        $plain = '';
        $start = 0;
        $open = null;
        // Tokenize code spans/fences, escapes and delimiters; do not rewrite prose or code.
        $tokens = <<<'REGEX'
~^([ ]{0,3})(`{3,}|\x7e{3,})[^\r\n]*(?:\R|$)(?:(?!^[ ]{0,3}\2[ `\x7e]*[\t ]*(?:\R|$))[\s\S])*(?:^[ ]{0,3}\2[ `\x7e]*[\t ]*(?:\R|$)|\z)|(`+)(?!`)[\s\S]*?(?<!`)\3(?!`)|\\\\|\\\$|\\[()\[\]]|\$+~m
REGEX;
        if (preg_match_all($tokens, $text, $matches, PREG_OFFSET_CAPTURE) === false) {
            return ['status' => self::REVIEW, 'before' => $text, 'after' => $text, 'issues' => ['Không phân tích được nội dung.'], 'hasMath' => false];
        }
        foreach ($matches[0] as [$token, $pos]) {
            $end = $pos + strlen($token);
            if ($open === null) {
                $plain .= substr($text, $start, $pos - $start) . ' ';
            }
            $start = $end;
            if (str_starts_with(ltrim($token), '`') || str_starts_with(ltrim($token), '~') || $token === '\\\\') {
                continue;
            }
            if ($token === '\\$') {
                if ($open !== null) {
                    // remark-math may interpret an escaped dollar inside a formula as its closer.
                    $issues[] = 'Dấu đô la trong LaTeX cần được xem lại để tương thích với renderer.';
                }
                continue;
            }
            if (strlen($token) > 2) {
                $issues[] = 'Dấu phân cách toán không được có từ ba ký tự $ liên tiếp.';
                continue;
            }
            $hasMath = true;
            if ($open === null) {
                if ($token === '\\)' || $token === '\\]') {
                    $issues[] = 'Thừa dấu đóng công thức.';
                } else {
                    $open = [$token, $pos, $end];
                }
                continue;
            }
            [$opening, $from, $bodyStart] = $open;
            $closing = match ($opening) { '\\(' => '\\)', '\\[' => '\\]', default => $opening };
            if ($token !== $closing) {
                $issues[] = 'Dấu phân cách công thức lồng nhau hoặc không khớp.';
                continue;
            }
            $open = null;
            $body = substr($text, $bodyStart, $pos - $bodyStart);
            $inline = in_array($opening, ['$', '\\('], true);
            if (trim($body) === '' || !self::balancedGroups($body) || ($inline && strpbrk($body, "\r\n") !== false)) {
                $issues[] = 'Công thức rỗng, sai dấu nhóm hoặc xuống dòng trong công thức inline.';
                continue;
            }
            if (!$inline) {
                $lineStart = $from > 0 ? strrpos($text, "\n", $from - strlen($text)) : false;
                $startOfLine = $lineStart === false ? 0 : $lineStart + 1;
                $prefix = substr($text, $startOfLine, $from - $startOfLine);
                $suffix = substr($text, $end, strcspn($text, "\r\n", $end));
                // Canonical block math may be inside Markdown blockquotes or list containers.
                if (trim($suffix) !== '' || (trim($prefix) !== '' && ($opening === '\\['
                    || !preg_match('/^[\t >]*(?:(?:[-+*]|\d+[.)])[\t ]+)?$/', $prefix)))) {
                    $issues[] = 'Công thức khối phải đứng riêng.';
                    continue;
                }
            }
            if ($opening === '\\(' || $opening === '\\[') {
                $delim = $inline ? '$' : '$$';
                $edits[] = [$from, $end - $from, $delim . $body . $delim];
            }
        }
        if ($open !== null) {
            $issues[] = 'Thiếu dấu đóng công thức; dùng \\$ cho dấu đô la thông thường.';
        } else {
            $plain .= substr($text, $start);
        }

        // This very narrow grammar is only for an entire field known to contain math.
        // Multi-character codes, grouped exponents, Unicode and ambiguous prose are never guessed.
        $atom = "(?:[a-z]'?(?:[\\^_][0-9a-z])?|[0-9]+(?:\\.[0-9]+)?[a-z]?(?:\\^[0-9a-z])?)";
        $expression = "[+-]?{$atom}(?:[ \\t]*[+\\-*/][ \\t]*{$atom})*";
        $safe = !$hasMath && $mathContext && $text === $plain
            && preg_match('~^([ \t]*)(' . $expression . '(?:[ \t]*=[ \t]*' . $expression . ')?)([ \t]*)$~D', $text, $m)
            && strlen($m[1]) < 4 && !str_contains($m[1], "\t") && preg_match('/[=^]/', $m[2]);
        if ($safe) {
            $hasMath = true;
            $edits[] = [strlen($m[1]), strlen($m[2]), '$' . $m[2] . '$'];
        } elseif (preg_match('~[√∫∑∏∞±≠≤≥⇔⇒→²³⁴₀-₉]|(?<![\w])\w+\^(?=[\w({])|\b(?:log_[\w]+|[A-Za-z]_[A-Za-z0-9]+)\b|[a-z0-9)]\s*[=<>]\s*[a-z0-9(+\-]|\\\\(?:frac|sqrt|int|sum|log|begin|lim)\b~u', $plain)) {
            $hasMath = true;
            $issues[] = 'Có ký hiệu toán ngoài dấu phân cách; cần xác nhận phạm vi và cách viết.';
        }
        $after = $text;
        if (!$issues && $edits) {
            $cursor = 0;
            $after = '';
            foreach ($edits as [$offset, $length, $replacement]) {
                $after .= substr($text, $cursor, $offset - $cursor) . $replacement;
                $cursor = $offset + $length;
            }
            $after .= substr($text, $cursor);
            if (self::inspect($after)['status'] !== self::CANONICAL) {
                $after = $text;
                $issues[] = 'Đổi dấu phân cách sẽ tạo Markdown không hợp lệ; cần sửa thủ công.';
            }
        }
        return ['status' => $issues ? self::REVIEW : ($after === $text ? self::CANONICAL : self::NORMALIZE),
            'before' => $text, 'after' => $after, 'issues' => array_values(array_unique($issues)), 'hasMath' => $hasMath];
    }

    private static function balancedGroups(string $body): bool
    {
        $depth = 0;
        for ($i = 0, $length = strlen($body); $i < $length; $i++) {
            if ($body[$i] === '\\') {
                ++$i;
                if ($i >= $length) return false;
            } elseif ($body[$i] === '{') {
                ++$depth;
            } elseif ($body[$i] === '}' && --$depth < 0) {
                return false;
            }
        }
        if ($depth !== 0 || preg_match('/(?:\^|_)\s*$/D', $body)) return false;
        $environments = [];
        preg_match_all('~(?<!\\\\)\\\\(begin|end)\{([a-zA-Z*]+)\}~', $body, $matches, PREG_SET_ORDER);
        foreach ($matches as [, $edge, $name]) {
            if ($edge === 'begin') $environments[] = $name;
            elseif (array_pop($environments) !== $name) return false;
        }
        return !$environments;
    }

    /** Validate/normalize only display paths. Auth, scoring and identifier fields are never traversed. */
    public static function document(string $kind, array $document, bool $mathContext = false): array
    {
        $paths = match ($kind) {
            'questions' => [['content'], ['noi_dung'], ['explanation'], ['loi_giai'], ['options', '*'],
                ['propositions', '*', 'text'], ['du_lieu_cau_hoi', 'phuong_an', '*'],
                ['du_lieu_cau_hoi', 'menh_de', '*', 'text'], ['du_lieu_cau_hoi', 'menh_de', '*', 'noi_dung']],
            'lessons' => [['content'], ['noi_dung'], ['summary'], ['keyFormulas', '*']],
            'rag' => [['contentSnippet'], ['content'], ['noi_dung']],
            default => [],
        };
        $changes = [];
        $issues = [];
        $hasMath = false;
        $visit = function (mixed $node, array $path, array $actual) use (&$visit, &$changes, &$issues, &$hasMath, $mathContext): mixed {
            if ($node === null) return null;
            if (!$path) {
                if (!is_string($node)) {
                    $issues[implode('.', $actual)] = ['Trường nội dung phải là chuỗi.'];
                    return $node;
                }
                $r = self::inspect($node, $mathContext);
                $hasMath = $hasMath || $r['hasMath'];
                if ($r['issues']) $issues[implode('.', $actual)] = $r['issues'];
                if ($r['status'] === self::NORMALIZE) $changes[] = ['path' => $actual, 'before' => $node, 'after' => $r['after']];
                return $r['after'];
            }
            $key = array_shift($path);
            $object = $node instanceof \stdClass;
            $values = $object ? (array)$node : $node;
            if (!is_array($values) || ($key === '*' && ($object || !array_is_list($values)))) {
                $issues[implode('.', $actual)] = ['Cấu trúc nội dung lồng nhau không hợp lệ.'];
                return $node;
            }
            if ($key === '*') {
                foreach ($values as $i => $value) $values[$i] = $visit($value, $path, [...$actual, $i]);
            } elseif (array_key_exists($key, $values)) {
                $values[$key] = $visit($values[$key], $path, [...$actual, $key]);
            }
            return $object ? (object)$values : $values;
        };
        $after = $document;
        foreach ($paths as $path) $after = $visit($after, $path, []);
        return ['status' => $issues ? self::REVIEW : ($changes ? self::NORMALIZE : self::CANONICAL),
            'after' => $issues ? $document : $after, 'issues' => $issues, 'changes' => $issues ? [] : $changes,
            'hasMath' => $hasMath];
    }
}
