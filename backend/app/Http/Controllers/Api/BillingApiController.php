<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Support\ScholyxHttpBridge;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Scholyx\Modules\Billing\Controllers\BillingAdminController;
use Scholyx\Modules\Billing\Controllers\StudentBillingController;

final class BillingApiController
{
    public function __construct(
        private readonly BillingAdminController $adminCtrl = new BillingAdminController(),
        private readonly StudentBillingController $studentCtrl = new StudentBillingController()
    ) {
    }

    // ---- QTV Admin VIP Management ----
    public function overview(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->adminCtrl->overview(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function listPlans(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->adminCtrl->listPlans(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function createPlan(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->adminCtrl->createPlan(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function updatePlan(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->adminCtrl->updatePlan(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function updatePlanBenefits(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->adminCtrl->updatePlanBenefits(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function transactions(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->adminCtrl->transactions(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function transactionsDetailed(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->adminCtrl->transactionsDetailed(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function reconciliation(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->adminCtrl->reconciliation(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function report(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->adminCtrl->report(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function reporting(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->adminCtrl->reporting(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function demoTransactions(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->adminCtrl->demoTransactions(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    // ---- Student PRE/VIP Simulation & Demo Bridge ----
    public function studentPlans(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->studentCtrl->plans(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function myTransactions(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->studentCtrl->myTransactions(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function createTransaction(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->studentCtrl->createTransaction(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function simulateTransaction(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->studentCtrl->simulateTransaction(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function createDemo(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->studentCtrl->createDemo(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function completeDemo(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->studentCtrl->completeDemo(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function demoEntitlement(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->studentCtrl->demoEntitlement(ScholyxHttpBridge::toDomainRequest($request))
        );
    }
}
