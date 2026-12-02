<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Support\ScholyxHttpBridge;
use App\Services\Storage\StorageService;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Scholyx\Shared\Exceptions\BadRequestException;
use Scholyx\Shared\Http\Response as ScholyxResponse;

final class StorageApiController
{
    public function __construct(private readonly StorageService $storage = new StorageService())
    {
    }

    public function upload(Request $request): Response
    {
        $domainReq = ScholyxHttpBridge::toDomainRequest($request);
        $filename = (string)($domainReq->body['filename'] ?? 'upload.txt');
        $content = (string)($domainReq->body['content'] ?? '');
        $visibility = (string)($domainReq->body['visibility'] ?? 'private');

        if ($content === '') {
            throw new BadRequestException('Nội dung tệp tải lên không được để trống');
        }

        $stored = $this->storage->putContent($domainReq->actorId(), $filename, $content, $visibility);
        return ScholyxHttpBridge::toIlluminateResponse(ScholyxResponse::json(['ok' => true, 'file' => $stored], 201));
    }

    public function signedUrl(Request $request): Response
    {
        $domainReq = ScholyxHttpBridge::toDomainRequest($request);
        $path = (string)$domainReq->queryParam('path', '');
        if ($path === '') {
            throw new BadRequestException('Thiếu tham số path');
        }
        $url = $this->storage->createSignedUrl($path, $domainReq->actorId(), 3600);
        return ScholyxHttpBridge::toIlluminateResponse(ScholyxResponse::json(['ok' => true, 'signedUrl' => $url]));
    }

    public function download(Request $request): Response
    {
        $domainReq = ScholyxHttpBridge::toDomainRequest($request);
        $path = (string)$domainReq->queryParam('path', '');
        $uid = (string)$domainReq->queryParam('uid', '');
        $expires = (int)$domainReq->queryParam('expires', 0);
        $signature = (string)$domainReq->queryParam('signature', '');

        $actorId = $domainReq->actorId();
        $file = $this->storage->readWithSignedParams($path, $uid, $expires, $signature, $actorId !== '' ? $actorId : null);

        return new Response($file['content'], 200, [
            'Content-Type' => 'application/octet-stream',
            'Cache-Control' => 'private, no-store',
        ]);
    }
}
