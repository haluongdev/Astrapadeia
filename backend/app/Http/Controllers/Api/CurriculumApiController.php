<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Support\ScholyxJsonResponse;
use App\Http\Support\ScholyxRequestInput;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Scholyx\Modules\Curriculum\Services\CurriculumService;

/**
 * CurriculumApiController — Điểm vào API cho Kiến thức trọng tâm, Bình luận,
 * Ngân hàng câu hỏi 70/30 và Đề thi thật các năm (đồng bộ QTND -> Học sinh).
 */
final class CurriculumApiController
{
    public function __construct(private readonly CurriculumService $service = new CurriculumService())
    {
    }

    public function getLessonKeyPoints(Request $req): JsonResponse
    {
        $lessonId = (string)ScholyxRequestInput::route($req, 'lessonId', '');
        return ScholyxJsonResponse::noStore($this->service->getLessonKeyPoints($lessonId, ScholyxRequestInput::account($req)['id'] ?? null, $req->query('legacyOnly') === '1'));
    }

    public function saveLessonKeyPoints(Request $req): JsonResponse
    {
        $lessonId = (string)ScholyxRequestInput::route($req, 'lessonId', '');
        $body = ScholyxRequestInput::body($req);
        $items = is_array($body['items'] ?? null) ? $body['items'] : [];
        $expectedVersion = isset($body['expectedVersion']) && is_int($body['expectedVersion'])
            ? $body['expectedVersion']
            : null;
        return ScholyxJsonResponse::make(
            $this->service->saveLessonKeyPoints($lessonId, $items, ScholyxRequestInput::actorId($req), $expectedVersion)
        );
    }

    public function listComments(Request $req): JsonResponse
    {
        $lessonId = (string)ScholyxRequestInput::route($req, 'lessonId', '');
        return ScholyxJsonResponse::noStore($this->service->listComments($lessonId, ScholyxRequestInput::account($req)['id'] ?? null));
    }

    public function addComment(Request $req): JsonResponse
    {
        $lessonId = (string)ScholyxRequestInput::route($req, 'lessonId', '');
        $account = ScholyxRequestInput::account($req) ?? ['id' => ScholyxRequestInput::actorId($req)];
        return ScholyxJsonResponse::make($this->service->addComment($lessonId, $account, ScholyxRequestInput::body($req)), 201);
    }

    public function deleteComment(Request $req): JsonResponse
    {
        $lessonId = (string)ScholyxRequestInput::route($req, 'lessonId', '');
        $commentId = (string)ScholyxRequestInput::route($req, 'commentId', '');
        return ScholyxJsonResponse::make($this->service->deleteComment($lessonId, $commentId, ScholyxRequestInput::actorId($req)));
    }

    public function listModerationComments(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore($this->service->listCommentsForModeration($req->query()));
    }

    public function getLessonQuestions(Request $req): JsonResponse
    {
        $lessonId = (string)ScholyxRequestInput::route($req, 'lessonId', '');
        return ScholyxJsonResponse::noStore($this->service->getLessonQuestions($lessonId, ScholyxRequestInput::account($req)['id'] ?? null));
    }

    public function assemblePracticeSet7030(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore($this->service->assemblePracticeSet7030([
            'subjectId' => $req->query('subjectId'),
            'chapterId' => $req->query('chapterId'),
            'lessonId' => $req->query('lessonId'),
            'count' => $req->query('count', 15),
        ], ScholyxRequestInput::actorId($req)));
    }

    public function upsertQuestion(Request $req): JsonResponse
    {
        $body = ScholyxRequestInput::body($req);
        $expectedVersion = isset($body['expectedVersion']) && is_int($body['expectedVersion'])
            ? $body['expectedVersion']
            : null;
        return ScholyxJsonResponse::make(
            $this->service->upsertQuestion($body, ScholyxRequestInput::actorId($req), $expectedVersion),
            201
        );
    }

    public function listPastNationalExams(Request $req): JsonResponse
    {
        $subjectId = $req->query('subjectId');
        return ScholyxJsonResponse::make($this->service->listPastNationalExams(is_string($subjectId) ? $subjectId : null));
    }
}
