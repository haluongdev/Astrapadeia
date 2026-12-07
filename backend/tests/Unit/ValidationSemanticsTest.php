<?php

declare(strict_types=1);

namespace Scholyx\Tests\Unit;

use App\Validation\ScholyxFormat as Format;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Scholyx\Shared\Validation\Guards;

final class ValidationSemanticsTest extends TestCase
{
    public static function formats(): iterable
    {
        $uuid = 'ABCDEF01-2345-0000-0000-123456789ABC';
        $hex = str_repeat('aF', 32);
        foreach ([
            'UUID' => [[$uuid, $uuid . "\n"], ['not-uuid', substr($uuid, 1), 123456]],
            'ROLE_ID' => [['ab', str_repeat('a', 40), "ab\n", '01'], ['a', str_repeat('a', 41), 'UP', 'a b', 12]],
            'CMS_ID' => [['A', str_repeat('A', 120), "A\n", '1'], [str_repeat('a', 121), 'tiếng', 'a b', 1]],
            'HEX_TOKEN' => [[$hex, $hex . "\n"], [substr($hex, 1), 'g' . substr($hex, 1)]],
            'OTP' => [['012345', 123456, "012345\n"], ['12345', '1234567', 'abcdef', 123456.0, true]],
            'TEXT' => [['ế', '  a', '001'], ['    ', '  a ', 'ếếếế', 123]],
        ] as $name => [$valid, $invalid]) {
            foreach ([true => $valid, false => [...$invalid, null, '', [], new \stdClass()]] as $expected => $values) {
                foreach ($values as $value) { yield [$name, $value, (bool) $expected]; }
            }
        }
    }

    #[DataProvider('formats')]
    public function testLaravelRulesMatchLegacyFormats(string $name, mixed $value, bool $expected): void
    {
        $actual = match ($name) {
            'OTP' => Format::isOtpCode($value),
            'TEXT' => Format::isNonEmptyString($value, 3),
            default => Format::matches($value, constant(Format::class . '::' . $name)),
        };
        self::assertSame($expected, $actual);
    }

    public function testRetainedPredicatesAndNormalizers(): void
    {
        foreach ([
            'isGrade' => [[10, 11, 12, '12', 12.0], [9, 13, '012', '12.0', 12.5, true, null, '']],
            'isIsoDate' => [['2024-02-29', "2026-12-05\n"], ['2026-02-29', '2026-13-01', '2026-04-31', '0000-01-01', null, '']],
            'isEmail' => [['a@b.vn'], ['x', 'a@b', ' a@b.vn', str_repeat('a', 250) . '@b.vn', null, '', 123]],
            'isPlainObject' => [[['name' => 'Việt'], [1 => 'a']], [[], ['a'], (object) ['a' => 1], null, '']],
            'isReason' => [[' ếếếếế ', str_repeat('ế', 500)], ['abcd', str_repeat('ế', 501), '   ', null, 12345]],
        ] as $method => [$yes, $no]) {
            foreach ($yes as $value) { self::assertTrue(Guards::$method($value), $method); }
            foreach ($no as $value) { self::assertFalse(Guards::$method($value), $method); }
        }
        foreach ([1, 2, 3, '2', 2.0, true, null, '', 4] as $value) {
            self::assertSame($value === 2 || $value === 3, Guards::isIntegerInRange($value, 2, 3));
        }
        self::assertSame('user@example.vn', Guards::normalizeIdentifier(' USER@example.vn '));
        self::assertSame('', Guards::normalizeIdentifier(null));
        self::assertSame('', Guards::normalizeIdentifier(123));
        self::assertSame('tiế', Guards::optionalString(' tiếng Việt ', 3));
        self::assertSame(str_repeat('ế', 200), Guards::optionalString(str_repeat('ế', 201)));
        self::assertSame('', Guards::optionalString(null));
        self::assertSame('', Guards::optionalString(['x']));
        foreach ([[null, '', [], 1, 20, 0], [-2, 0, [], 1, 1, 0], ['3', '999', [], 3, 100, 200],
            [2.8, null, ['defaultLimit' => 7, 'maxLimit' => 9], 2, 7, 7],
            ['x', 20, ['maxLimit' => 9], 1, 9, 0]] as [$page, $limit, $options, $p, $l, $o]) {
            self::assertSame(['page' => $p, 'limit' => $l, 'offset' => $o], Guards::parsePagination($page, $limit, $options));
        }
    }
}
