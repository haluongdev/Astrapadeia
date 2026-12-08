<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Support\ScholyxJsonResponse;
use App\Http\Support\ScholyxRequestInput;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Scholyx\Modules\Billing\Gateways\PaymentWebhookService;

final class PaymentWebhookApiController
{
    public function __construct(private readonly PaymentWebhookService $service)
    {
    }

    public function handle(Request $request, string $provider): JsonResponse
    {
        $rawPayload = (string)$request->getContent();
        $sigHeader = $request->header('x-webhook-signature')
            ?? $request->header('x-payos-signature')
            ?? $request->header('x-vnpay-signature')
            ?? $request->header('x-momo-signature');

        $result = $this->service->handleWebhook($provider, $rawPayload, $sigHeader, ScholyxRequestInput::body($request));
        return ScholyxJsonResponse::make($result, 200);
    }
}
