<?php

declare(strict_types=1);

namespace Scholyx\Modules\Billing\Controllers;

use App\Http\Support\ScholyxJsonResponse;
use App\Http\Support\ScholyxRequestInput;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Scholyx\Modules\Billing\Services\StudentBillingService;

final class StudentBillingController
{
    public function __construct(private readonly StudentBillingService $service = new StudentBillingService())
    {
    }

    public function plans(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->service->listPlans());
    }

    public function myTransactions(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->service->myTransactions(ScholyxRequestInput::actorId($req)));
    }

    public function createTransaction(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->service->createTransaction(ScholyxRequestInput::actorId($req), ScholyxRequestInput::body($req)['planId'] ?? null), 201);
    }

    public function simulateTransaction(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->service->simulateTransaction(ScholyxRequestInput::actorId($req), (string)ScholyxRequestInput::route($req, 'id', '')));
    }

    public function createDemo(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->service->createDemo(ScholyxRequestInput::actorId($req), ScholyxRequestInput::body($req)), 201);
    }

    public function completeDemo(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->service->completeDemo(ScholyxRequestInput::actorId($req), (string)ScholyxRequestInput::route($req, 'reference', '')));
    }

    public function demoEntitlement(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore($this->service->demoEntitlement(ScholyxRequestInput::actorId($req)));
    }
}
