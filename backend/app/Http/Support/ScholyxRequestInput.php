<?php

declare(strict_types=1);

namespace App\Http\Support;

use App\Auth\ScholyxAuthenticatedUser;
use Illuminate\Http\Request;
use Scholyx\Shared\Config\Env;
use Scholyx\Shared\Exceptions\BadRequestException;

/** Compatibility for the input semantics that differ from Laravel's merged input(). */
final class ScholyxRequestInput
{
    private const MAX_BODY_BYTES = 250_000;
    private const BODY = 'scholyx.body';
    private const UNTRIMMED_JSON = 'scholyx.untrimmed_json';
    public const REQUEST_ID = 'scholyx.request_id';

    /** Capture Laravel's cached JSON before TrimStrings/ConvertEmptyStringsToNull mutate it. */
    public static function preserveJson(Request $request): void
    {
        if ($request->isJson()) {
            $raw = $request->getContent();
            if (strlen($raw) <= self::MAX_BODY_BYTES && in_array(ltrim($raw)[0] ?? '', ['{', '['], true)) {
                $request->attributes->set(self::UNTRIMMED_JSON, $request->json()->all());
            }
        }
    }

    public static function captureBody(Request $request): void
    {
        $raw = $request->getContent();
        if (strlen($raw) > self::MAX_BODY_BYTES) {
            throw new BadRequestException('Dữ liệu yêu cầu vượt quá giới hạn cho phép');
        }

        $trimmed = trim($raw);
        $type = strtolower($request->headers->get('Content-Type', ''));
        $mediaType = trim(explode(';', $type, 2)[0]);
        $body = [];

        if ($mediaType === 'multipart/form-data' || $trimmed === '') {
            // Use only parsed text fields, not the UploadedFile bag or multipart framing.
            $body = $request->request->all();
        } elseif (str_contains($type, 'application/json') || $trimmed[0] === '{' || $trimmed[0] === '[') {
            if (!json_validate($raw)) {
                throw new BadRequestException('Định dạng dữ liệu JSON không hợp lệ', 'BAD_REQUEST');
            }
            // Laravel casts scalar JSON to arrays; the historical API ignores top-level scalars.
            if ($trimmed[0] === '{' || $trimmed[0] === '[') {
                $body = $request->attributes->get(self::UNTRIMMED_JSON) ?? $request->json()->all();
            }
        } elseif (str_contains($type, 'application/x-www-form-urlencoded')) {
            // Preserve raw-form semantics (including whitespace) for POST/PATCH/DELETE and direct dispatch.
            parse_str($raw, $body);
        }

        $request->attributes->set(self::BODY, $body);
    }

    public static function body(Request $request): array
    {
        return $request->attributes->get(self::BODY, []);
    }

    public static function route(Request $request, string $name, ?string $default = null): ?string
    {
        $value = $request->route($name);

        // Keep the pre-G3 decoding after Laravel's Router has matched the parameter.
        return $value === null ? $default : urldecode(urldecode((string) $value));
    }

    public static function account(Request $request): ?array
    {
        $user = $request->user('scholyx');
        return $user instanceof ScholyxAuthenticatedUser ? $user->toScholyxAccount() : null;
    }

    public static function actorId(Request $request): string
    {
        return (string) (self::account($request)['id'] ?? '');
    }

    public static function isLocalDemoRequest(Request $request): bool
    {
        return (Env::isDemoMode() || Env::isDevelopment())
            && in_array($request->ip() ?? '127.0.0.1', ['127.0.0.1', '::1', 'localhost'], true);
    }

}
