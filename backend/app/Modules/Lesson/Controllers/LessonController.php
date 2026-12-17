<?php

declare(strict_types=1);

namespace Scholyx\Modules\Lesson\Controllers;

use App\Http\Support\ScholyxJsonResponse;
use App\Http\Support\ScholyxRequestInput;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Scholyx\Modules\Auth\Repositories\AccountRepository;
use Scholyx\Modules\Lesson\Services\LessonService;

final class LessonController
{
    public function __construct(private readonly LessonService $service = new LessonService())
    {
    }

    public function list(Request $req): JsonResponse
    {
        $account = ScholyxRequestInput::account($req);
        $result = $this->service->listLessons([
            'subjectId' => $req->query('subjectId'),
            'topicId' => $req->query('topicId'),
            'grade' => $req->query('grade'),
            'search' => $req->query('search'),
        ], $account['id'] ?? null);
        return ScholyxJsonResponse::make($result);
    }

    public function detail(Request $req): JsonResponse
    {
        $account = ScholyxRequestInput::account($req);
        $id = $account['id'] ?? null;
        $includeAssets = $id !== null && $id !== '' && app(AccountRepository::class)->hasPermission($id, 'content.published.view');
        $result = $this->service->getLessonDetail(ScholyxRequestInput::route($req, 'lessonId'), $id, $includeAssets, $req->query('includeKeyPoints') === '1');
        return ScholyxJsonResponse::noStore($result);
    }

    public function myProgress(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->service->listMyProgress(ScholyxRequestInput::actorId($req)));
    }

    public function continueLearning(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->service->getContinueLearning(ScholyxRequestInput::actorId($req)));
    }

    public function saveProgress(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->service->saveProgress(ScholyxRequestInput::actorId($req), ScholyxRequestInput::route($req, 'lessonId'), ScholyxRequestInput::body($req)));
    }
}
