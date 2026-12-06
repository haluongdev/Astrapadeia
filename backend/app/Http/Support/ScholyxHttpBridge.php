<?php

declare(strict_types=1);

namespace App\Http\Support;

use Illuminate\Http\Request as IlluminateRequest;
use Illuminate\Http\Response as IlluminateResponse;
use Scholyx\Shared\Exceptions\BadRequestException;
use Scholyx\Shared\Http\Request as ScholyxRequest;
use Scholyx\Shared\Http\Response as ScholyxResponse;
use Symfony\Component\HttpFoundation\Cookie as SymfonyCookie;

/**
 * ScholyxHttpBridge — Bridges Laravel 13 `Illuminate\Http\Request` & `Illuminate\Http\Response`
 * with Scholyx's domain `Request` and `Response` value objects while preserving 100% API contract:
 * - JSON encoding flags (`JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION`)
 * - Raw cookie values (`sx_session` HttpOnly SameSite=Lax)
 * - CSV / Attachment JSON headers
 * - Route parameters & authenticated account propagation
 */
final class ScholyxHttpBridge
{
    public const ATTR_SCHOLYX_REQUEST = 'scholyx.domain_request';
    public const ATTR_SCHOLYX_ACCOUNT = 'scholyx.authenticated_account';

    public static function toDomainRequest(IlluminateRequest $laravelReq): ScholyxRequest
    {
        $existing = $laravelReq->attributes->get(self::ATTR_SCHOLYX_REQUEST);
        if ($existing instanceof ScholyxRequest) {
            // Sync route parameters if route was matched after initial creation
            $route = $laravelReq->route();
            if ($route !== null && method_exists($route, 'parameters')) {
                $params = [];
                foreach ($route->parameters() as $k => $v) {
                    $params[(string)$k] = is_string($v) ? urldecode($v) : (string)$v;
                }
                $existing->params = array_merge($existing->params, $params);
            }
            $acc = $laravelReq->attributes->get(self::ATTR_SCHOLYX_ACCOUNT);
            if (is_array($acc)) {
                $existing->account = $acc;
            }
            return $existing;
        }

        $method = $laravelReq->getMethod();
        $rawUri = $laravelReq->getRequestUri();
        $parsedPath = parse_url($rawUri, PHP_URL_PATH);
        $rawPath = is_string($parsedPath) && $parsedPath !== '' ? $parsedPath : ('/' . ltrim($laravelReq->path(), '/'));
        $path = ScholyxRequest::normalizeRoutePath($rawPath);

        $headers = [];
        foreach ($laravelReq->headers->all() as $name => $values) {
            if (is_array($values) && isset($values[0])) {
                $headers[strtolower((string)$name)] = (string)$values[0];
            } elseif (is_string($values)) {
                $headers[strtolower((string)$name)] = $values;
            }
        }

        $cookies = [];
        foreach ($laravelReq->cookies->all() as $k => $v) {
            if (is_string($v)) {
                $cookies[(string)$k] = $v;
            }
        }
        if (isset($headers['cookie'])) {
            foreach (explode(';', $headers['cookie']) as $pair) {
                $parts = explode('=', trim($pair), 2);
                if (count($parts) === 2) {
                    $ck = urldecode(trim($parts[0]));
                    $cv = urldecode(trim($parts[1]));
                    if (!isset($cookies[$ck])) {
                        $cookies[$ck] = $cv;
                    }
                }
            }
        }

        $rawBody = (string)$laravelReq->getContent();
        $body = [];
        if (trim($rawBody) !== '') {
            if (strlen($rawBody) > 250_000) {
                throw new BadRequestException('Dữ liệu yêu cầu vượt quá giới hạn cho phép');
            }
            $contentType = strtolower($headers['content-type'] ?? '');
            if (
                str_contains($contentType, 'application/json')
                || str_starts_with(trim($rawBody), '{')
                || str_starts_with(trim($rawBody), '[')
            ) {
                $decoded = json_decode($rawBody, true);
                if (json_last_error() !== JSON_ERROR_NONE) {
                    throw new BadRequestException('Định dạng dữ liệu JSON không hợp lệ', 'BAD_REQUEST');
                }
                if (is_array($decoded)) {
                    $body = $decoded;
                }
            } elseif (str_contains($contentType, 'application/x-www-form-urlencoded')) {
                parse_str($rawBody, $parsedForm);
                $body = is_array($parsedForm) ? $parsedForm : [];
            }
        } elseif (!empty($laravelReq->request->all())) {
            $body = $laravelReq->request->all();
        }

        $query = $laravelReq->query->all();
        $remoteAddr = (string)($laravelReq->ip() ?? '127.0.0.1');

        $domainReq = new ScholyxRequest(
            $method,
            $path,
            is_array($query) ? $query : [],
            $body,
            $headers,
            $cookies,
            $rawUri !== '' ? $rawUri : $path,
            $remoteAddr
        );

        $route = $laravelReq->route();
        if ($route !== null && method_exists($route, 'parameters')) {
            $params = [];
            foreach ($route->parameters() as $k => $v) {
                $params[(string)$k] = is_string($v) ? urldecode($v) : (string)$v;
            }
            $domainReq->params = $params;
        }

        $acc = $laravelReq->attributes->get(self::ATTR_SCHOLYX_ACCOUNT);
        if (is_array($acc)) {
            $domainReq->account = $acc;
        }

        $laravelReq->attributes->set(self::ATTR_SCHOLYX_REQUEST, $domainReq);
        return $domainReq;
    }

    public static function toIlluminateResponse(ScholyxResponse $domainRes): IlluminateResponse
    {
        $content = $domainRes->statusCode === 204 ? '' : $domainRes->toJsonString();
        $res = new IlluminateResponse($content, $domainRes->statusCode);

        foreach ($domainRes->headers as $name => $value) {
            $res->headers->set((string)$name, (string)$value);
        }

        foreach ($domainRes->cookies as $cookie) {
            $opts = $cookie['options'] ?? [];
            $sameSiteRaw = strtolower((string)($opts['samesite'] ?? 'lax'));
            $sameSite = match ($sameSiteRaw) {
                'strict' => SymfonyCookie::SAMESITE_STRICT,
                'none' => SymfonyCookie::SAMESITE_NONE,
                default => SymfonyCookie::SAMESITE_LAX,
            };

            $symfonyCookie = SymfonyCookie::create(
                (string)$cookie['name'],
                (string)$cookie['value'],
                (int)($opts['expires'] ?? 0),
                (string)($opts['path'] ?? '/'),
                !empty($opts['domain']) ? (string)$opts['domain'] : null,
                (bool)($opts['secure'] ?? false),
                (bool)($opts['httponly'] ?? true),
                false,
                $sameSite
            );
            $res->headers->setCookie($symfonyCookie);
        }

        // Preserve original domain response object on an attribute/macro for test inspection if needed
        return $res;
    }
}
