<?php

declare(strict_types=1);

namespace Scholyx\Modules\Billing\Controllers;

use App\Http\Support\ScholyxJsonResponse;
use App\Http\Support\ScholyxRequestInput;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Scholyx\Modules\Billing\Services\BillingAdminService;

final class BillingAdminController
{
    public function __construct(private readonly BillingAdminService $service = new BillingAdminService())
    {
    }

    public function listPlans(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore($this->service->listPlans());
    }

    public function overview(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore($this->service->overview($req->query('status')));
    }

    public function createPlan(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->service->createPlan(ScholyxRequestInput::actorId($req), ScholyxRequestInput::body($req)), 201);
    }

    public function updatePlan(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->service->updatePlan(ScholyxRequestInput::actorId($req), (string)ScholyxRequestInput::route($req, 'id', ''), ScholyxRequestInput::body($req)));
    }

    public function updatePlanBenefits(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->service->updatePlanBenefits(ScholyxRequestInput::actorId($req), (string)ScholyxRequestInput::route($req, 'id', ''), ScholyxRequestInput::body($req)));
    }

    public function transactions(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore($this->service->transactions($req->query('status')));
    }

    public function report(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore($this->service->report());
    }

    public function transactionsDetailed(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore($this->service->transactionsDetailed($req->query()));
    }

    public function reconciliation(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore($this->service->reconciliation(ScholyxRequestInput::actorId($req)));
    }

    public function reporting(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore($this->service->reporting($req->query()));
    }

    public function demoTransactions(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore($this->service->demoTransactions());
    }

    public function planHistory(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore(
            $this->service->planHistory((string)ScholyxRequestInput::route($req, 'id', ''))
        );
    }

    public function transactionDetail(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore(
            $this->service->transactionDetail((string)ScholyxRequestInput::route($req, 'id', ''))
        );
    }

    public function subscriptions(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore($this->service->subscriptions($req->query()));
    }

    public function grantSubscription(Request $req): JsonResponse
    {
        $requestId = $req->attributes->get(ScholyxRequestInput::REQUEST_ID);
        return ScholyxJsonResponse::make(
            $this->service->grantSubscription(
                ScholyxRequestInput::actorId($req),
                ScholyxRequestInput::body($req),
                is_string($requestId) && $requestId !== '' ? $requestId : null
            ),
            201
        );
    }

    public function revokeSubscription(Request $req): JsonResponse
    {
        $requestId = $req->attributes->get(ScholyxRequestInput::REQUEST_ID);
        return ScholyxJsonResponse::make(
            $this->service->revokeSubscription(
                ScholyxRequestInput::actorId($req),
                (string)ScholyxRequestInput::route($req, 'id', ''),
                ScholyxRequestInput::body($req),
                is_string($requestId) && $requestId !== '' ? $requestId : null
            )
        );
    }
}
