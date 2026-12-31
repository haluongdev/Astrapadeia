<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Support\ScholyxJsonResponse;
use App\Http\Support\ScholyxRequestInput;
use App\Services\Storage\StorageService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Scholyx\Shared\Exceptions\BadRequestException;

final class StorageApiController
{
    public function __construct(private readonly StorageService $storage)
    {
    }

    public function upload(Request $request): JsonResponse
    {
        $body = ScholyxRequestInput::body($request);
        $filename = (string)($body['filename'] ?? 'upload.txt');
        $content = (string)($body['content'] ?? '');
        $visibility = (string)($body['visibility'] ?? 'private');

        if ($content === '') {
            throw new BadRequestException('Nội dung tệp tải lên không được để trống');
        }

        $stored = $this->storage->putContent(ScholyxRequestInput::actorId($request), $filename, $content, $visibility);
        return ScholyxJsonResponse::make(['ok' => true, 'file' => $stored], 201);
    }

    public function signedUrl(Request $request): JsonResponse
    {
        $path = (string)$request->query('path', '');
        if ($path === '') {
            throw new BadRequestException('Thiếu tham số path');
        }
        $url = $this->storage->createSignedUrl($path, ScholyxRequestInput::actorId($request), 3600);
        return ScholyxJsonResponse::make(['ok' => true, 'signedUrl' => $url]);
    }

    public function download(Request $request): Response
    {
        $path = (string)$request->query('path', '');
        $uid = (string)$request->query('uid', '');
        $expires = (int)$request->query('expires', 0);
        $signature = (string)$request->query('signature', '');

        $actorId = ScholyxRequestInput::actorId($request);
        $file = $this->storage->readWithSignedParams($path, $uid, $expires, $signature, $actorId !== '' ? $actorId : null);

        $downloadName = preg_replace('/[^A-Za-z0-9._-]/', '_', basename($file['path'])) ?: 'download.bin';

        return new Response($file['content'], 200, [
            'Content-Type' => 'application/octet-stream',
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
            'Content-Disposition' => 'attachment; filename="' . $downloadName . '"',
        ]);
    }
}
