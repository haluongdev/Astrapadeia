<?php

declare(strict_types=1);

namespace Scholyx\Modules\Billing\Controllers;

use App\Http\Support\ScholyxJsonResponse;
use App\Http\Support\ScholyxRequestInput;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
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
        return ScholyxJsonResponse::noStore(
            $this->service->overview(ScholyxRequestInput::actorId($req), $req->query('status'))
        );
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

    public function planHistory(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore($this->service->planHistory((string)ScholyxRequestInput::route($req, 'id', '')));
    }

    public function subscriptions(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore($this->service->subscriptions($req->query()));
    }

    public function manualGrantSubscription(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore(
            $this->service->manualGrantSubscription(ScholyxRequestInput::actorId($req), ScholyxRequestInput::body($req))
        );
    }

    public function revokeSubscription(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore(
            $this->service->revokeSubscription(
                ScholyxRequestInput::actorId($req),
                (string)ScholyxRequestInput::route($req, 'id', ''),
                ScholyxRequestInput::body($req)
            )
        );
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

    public function transactionDetail(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore($this->service->transactionDetail((string)ScholyxRequestInput::route($req, 'id', '')));
    }

    public function reconciliation(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore($this->service->reconciliation(null, false));
    }

    public function reconcileAction(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore($this->service->reconciliation(ScholyxRequestInput::actorId($req), true));
    }

    public function reporting(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore($this->service->reporting($req->query()));
    }

    public function cancelPendingTransaction(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore(
            $this->service->cancelPendingTransaction(
                ScholyxRequestInput::actorId($req),
                (string)ScholyxRequestInput::route($req, 'id', ''),
                ScholyxRequestInput::body($req)
            )
        );
    }

    public function reportCsv(Request $req): Response
    {
        $csv = $this->service->reportCsv($req->query());
        return response("\xEF\xBB\xBF" . $csv, 200, [
            'Content-Type' => 'text/csv; charset=utf-8',
            'Cache-Control' => 'no-store, no-cache, must-revalidate, private',
            'Content-Disposition' => 'attachment; filename="astrapeidia-vip-revenue.csv"',
        ]);
    }

    public function transactionsCsv(Request $req): Response
    {
        $csv = $this->service->transactionsCsv($req->query());
        return response("\xEF\xBB\xBF" . $csv, 200, [
            'Content-Type' => 'text/csv; charset=utf-8',
            'Cache-Control' => 'no-store, no-cache, must-revalidate, private',
            'Content-Disposition' => 'attachment; filename="astrapeidia-vip-transactions.csv"',
        ]);
    }

    public function demoTransactions(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore($this->service->demoTransactions($req->query()));
    }
}
