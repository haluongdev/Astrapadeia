<?php

declare(strict_types=1);
namespace App\Http\Controllers\Api;

use App\Http\Support\{ScholyxJsonResponse as Reply, ScholyxRequestInput as Input};
use Illuminate\Http\{JsonResponse, Request};
use Scholyx\Modules\Cms\Services\{ExamMatrixService, QuestionBankService};

final class QtndDomainApiController
{
    public function __construct(private readonly QuestionBankService $questions, private readonly ExamMatrixService $matrix) {}
    public function banks(Request $r): JsonResponse { return Reply::noStore($this->questions->bank(Input::route($r,'id'))); }
    public function saveBank(Request $r): JsonResponse { return Reply::noStore($this->questions->saveBank(Input::actorId($r),Input::route($r,'id'),Input::body($r))); }
    public function questions(Request $r): JsonResponse { return Reply::noStore($this->questions->questions(Input::route($r,'id'),is_string($r->query('bank')) ? $r->query('bank') : null,(int)$r->query('page',1))); }
    public function saveQuestion(Request $r): JsonResponse { return Reply::noStore($this->questions->saveQuestion(Input::actorId($r),Input::route($r,'id'),Input::body($r))); }
    public function previewImport(Request $r): JsonResponse { return Reply::noStore($this->questions->import(Input::actorId($r),Input::body($r),false)); }
    public function import(Request $r): JsonResponse { return Reply::noStore($this->questions->import(Input::actorId($r),Input::body($r),true)); }
    public function matrices(Request $r): JsonResponse { return Reply::noStore($this->matrix->read(Input::route($r,'id'))); }
    public function saveMatrix(Request $r): JsonResponse { return Reply::noStore($this->matrix->save(Input::actorId($r),Input::route($r,'id'),Input::body($r))); }
    public function generate(Request $r): JsonResponse { return Reply::noStore($this->matrix->generate(Input::actorId($r),(string)Input::route($r,'id'),Input::body($r))); }
}
