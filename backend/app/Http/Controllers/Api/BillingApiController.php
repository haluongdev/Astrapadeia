<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Scholyx\Modules\Billing\Controllers\BillingAdminController;
use Scholyx\Modules\Billing\Controllers\StudentBillingController;

final class BillingApiController
{
    public function __construct(
        private readonly BillingAdminController $adminCtrl,
        private readonly StudentBillingController $studentCtrl
    ) {
    }

    // ---- QTV Admin VIP Management ----
    public function overview(Request $request): JsonResponse
    {
        return $this->adminCtrl->overview($request);
    }

    public function listPlans(Request $request): JsonResponse
    {
        return $this->adminCtrl->listPlans($request);
    }

    public function createPlan(Request $request): JsonResponse
    {
        return $this->adminCtrl->createPlan($request);
    }

    public function updatePlan(Request $request): JsonResponse
    {
        return $this->adminCtrl->updatePlan($request);
    }

    public function updatePlanBenefits(Request $request): JsonResponse
    {
        return $this->adminCtrl->updatePlanBenefits($request);
    }

    public function planHistory(Request $request): JsonResponse
    {
        return $this->adminCtrl->planHistory($request);
    }

    public function subscriptions(Request $request): JsonResponse
    {
        return $this->adminCtrl->subscriptions($request);
    }

    public function manualGrantSubscription(Request $request): JsonResponse
    {
        return $this->adminCtrl->manualGrantSubscription($request);
    }

    public function revokeSubscription(Request $request): JsonResponse
    {
        return $this->adminCtrl->revokeSubscription($request);
    }

    public function transactions(Request $request): JsonResponse
    {
        return $this->adminCtrl->transactions($request);
    }

    public function transactionsDetailed(Request $request): JsonResponse
    {
        return $this->adminCtrl->transactionsDetailed($request);
    }

    public function transactionDetail(Request $request): JsonResponse
    {
        return $this->adminCtrl->transactionDetail($request);
    }

    public function reconciliation(Request $request): JsonResponse
    {
        return $this->adminCtrl->reconciliation($request);
    }

    public function reconcileAction(Request $request): JsonResponse
    {
        return $this->adminCtrl->reconcileAction($request);
    }

    public function report(Request $request): JsonResponse
    {
        return $this->adminCtrl->report($request);
    }

    public function reporting(Request $request): JsonResponse
    {
        return $this->adminCtrl->reporting($request);
    }

    public function cancelPendingTransaction(Request $request): JsonResponse
    {
        return $this->adminCtrl->cancelPendingTransaction($request);
    }

    public function reportCsv(Request $request): Response
    {
        return $this->adminCtrl->reportCsv($request);
    }

    public function transactionsCsv(Request $request): Response
    {
        return $this->adminCtrl->transactionsCsv($request);
    }

    public function demoTransactions(Request $request): JsonResponse
    {
        return $this->adminCtrl->demoTransactions($request);
    }

    // ---- Student PRE/VIP Simulation & Demo Bridge ----
    public function studentPlans(Request $request): JsonResponse
    {
        return $this->studentCtrl->plans($request);
    }

    public function myTransactions(Request $request): JsonResponse
    {
        return $this->studentCtrl->myTransactions($request);
    }

    public function createTransaction(Request $request): JsonResponse
    {
        return $this->studentCtrl->createTransaction($request);
    }

    public function simulateTransaction(Request $request): JsonResponse
    {
        return $this->studentCtrl->simulateTransaction($request);
    }

    public function createDemo(Request $request): JsonResponse
    {
        return $this->studentCtrl->createDemo($request);
    }

    public function completeDemo(Request $request): JsonResponse
    {
        return $this->studentCtrl->completeDemo($request);
    }

    public function demoEntitlement(Request $request): JsonResponse
    {
        return $this->studentCtrl->demoEntitlement($request);
    }
}
