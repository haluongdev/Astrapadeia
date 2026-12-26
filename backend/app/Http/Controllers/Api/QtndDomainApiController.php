<?php

declare(strict_types=1);
namespace App\Http\Controllers\Api;

use App\Http\Support\{ScholyxJsonResponse as Reply, ScholyxRequestInput as Input};
use Illuminate\Http\{JsonResponse, Request};
use Scholyx\Modules\Cms\Services\{ExamMatrixService, QtndExamService, QuestionBankService, QuestionImageService};
use Symfony\Component\HttpFoundation\{BinaryFileResponse, ResponseHeaderBag};

final class QtndDomainApiController
{
    public function __construct(
        private readonly QuestionBankService $questions,
        private readonly ExamMatrixService $matrix,
        private readonly QtndExamService $exams,
        private readonly QuestionImageService $images,
    ) {}
    public function banks(Request $r): JsonResponse { return Reply::noStore($this->questions->bank(Input::route($r,'id'), $r->query())); }
    public function saveBank(Request $r): JsonResponse { return Reply::noStore($this->questions->saveBank(Input::actorId($r),Input::route($r,'id'),Input::body($r))); }
    public function updateBankStatus(Request $r): JsonResponse { return Reply::noStore($this->questions->updateBankStatus(Input::actorId($r),(string)Input::route($r,'id'),Input::body($r))); }
    public function questions(Request $r): JsonResponse { return Reply::noStore($this->questions->questions(Input::route($r,'id'), $r->query())); }
    public function saveQuestion(Request $r): JsonResponse { return Reply::noStore($this->questions->saveQuestion(Input::actorId($r),Input::route($r,'id'),Input::body($r))); }
    public function updateQuestionStatus(Request $r): JsonResponse { return Reply::noStore($this->questions->updateQuestionStatus(Input::actorId($r),(string)Input::route($r,'id'),Input::body($r))); }
    public function cloneQuestion(Request $r): JsonResponse { return Reply::noStore($this->questions->cloneQuestion(Input::actorId($r),(string)Input::route($r,'id'),Input::body($r))); }
    public function uploadQuestionImage(Request $r): JsonResponse
    {
        return Reply::noStore($this->images->store(Input::actorId($r), $r->file('image')), 201);
    }
    public function serveQuestionImage(Request $r): BinaryFileResponse
    {
        $rawFilename = (string) ($r->route('filename') ?? '');
        $decodedFilename = Input::route($r, 'filename', '');
        $file = $this->images->resolvePublicFile($rawFilename, $decodedFilename);

        $response = new BinaryFileResponse($file['path'], 200, [
            'Content-Type' => $file['mimeType'],
            'Cache-Control' => 'public, max-age=31536000, immutable',
            'X-Content-Type-Options' => 'nosniff',
            'Cross-Origin-Resource-Policy' => 'cross-origin',
        ], true);
        $response->setContentDisposition(ResponseHeaderBag::DISPOSITION_INLINE, $file['filename']);
        return $response;
    }
    public function previewImport(Request $r): JsonResponse { return Reply::noStore($this->questions->import(Input::actorId($r),Input::body($r),false)); }
    public function import(Request $r): JsonResponse { return Reply::noStore($this->questions->import(Input::actorId($r),Input::body($r),true)); }
    public function matrices(Request $r): JsonResponse { return Reply::noStore($this->matrix->read(Input::route($r,'id'), $r->query())); }
    public function saveMatrix(Request $r): JsonResponse { return Reply::noStore($this->matrix->save(Input::actorId($r),Input::route($r,'id'),Input::body($r))); }
    public function updateMatrixStatus(Request $r): JsonResponse { return Reply::noStore($this->matrix->updateStatus(Input::actorId($r),(string)Input::route($r,'id'),Input::body($r))); }
    public function generate(Request $r): JsonResponse { return Reply::noStore($this->matrix->generate(Input::actorId($r),(string)Input::route($r,'id'),Input::body($r))); }
    public function exams(Request $r): JsonResponse
    {
        $id = Input::route($r, 'id');
        return Reply::noStore($id === null ? $this->exams->list($r->query()) : $this->exams->detail($id));
    }
    public function updateExam(Request $r): JsonResponse { return Reply::noStore($this->exams->update(Input::actorId($r),(string)Input::route($r,'id'),Input::body($r))); }
    public function updateExamStatus(Request $r): JsonResponse { return Reply::noStore($this->exams->updateStatus(Input::actorId($r),(string)Input::route($r,'id'),Input::body($r))); }
    public function examReplacementCandidates(Request $r): JsonResponse
    {
        return Reply::noStore($this->exams->replacementCandidates((string) Input::route($r, 'id'), $r->query()));
    }
    public function swapExamQuestion(Request $r): JsonResponse
    {
        return Reply::noStore($this->exams->swapQuestion(
            Input::actorId($r),
            (string) Input::route($r, 'id'),
            (string) Input::route($r, 'questionId'),
            Input::body($r)
        ));
    }
    public function updateExamQuestions(Request $r): JsonResponse
    {
        return Reply::noStore($this->exams->updateQuestions(
            Input::actorId($r),
            (string) Input::route($r, 'id'),
            Input::body($r)
        ));
    }
}
