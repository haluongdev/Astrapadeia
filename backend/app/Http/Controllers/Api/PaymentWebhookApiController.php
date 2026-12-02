<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Support\ScholyxHttpBridge;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Scholyx\Modules\Billing\Gateways\PaymentWebhookService;
use Scholyx\Shared\Http\Response as ScholyxResponse;

final class PaymentWebhookApiController
{
    public function __construct(private readonly PaymentWebhookService $service = new PaymentWebhookService())
    {
    }

    public function handle(Request $request, string $provider): Response
    {
        $domainReq = ScholyxHttpBridge::toDomainRequest($request);
        $rawPayload = (string)$request->getContent();
        $sigHeader = $domainReq->header('x-webhook-signature')
            ?? $domainReq->header('x-payos-signature')
            ?? $domainReq->header('x-vnpay-signature')
            ?? $domainReq->header('x-momo-signature');

        $result = $this->service->handleWebhook($provider, $rawPayload, $sigHeader, $domainReq->body);
        return ScholyxHttpBridge::toIlluminateResponse(ScholyxResponse::json($result, 200));
    }
}
