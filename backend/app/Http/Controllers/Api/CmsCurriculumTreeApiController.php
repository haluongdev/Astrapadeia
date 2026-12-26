<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Support\ScholyxJsonResponse;
use App\Http\Support\ScholyxRequestInput;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Scholyx\Modules\Cms\Services\CurriculumTreeService;

final class CmsCurriculumTreeApiController
{
    public function __construct(private readonly CurriculumTreeService $tree = new CurriculumTreeService())
    {
    }

    public function tree(): JsonResponse
    {
        return ScholyxJsonResponse::noStore($this->tree->tree());
    }

    public function createCourse(Request $request): JsonResponse
    {
        return ScholyxJsonResponse::noStore(
            $this->tree->createCourse(ScholyxRequestInput::actorId($request), ScholyxRequestInput::body($request)),
            201
        );
    }

    public function updateCourse(Request $request, string $id): JsonResponse
    {
        return ScholyxJsonResponse::noStore(
            $this->tree->updateCourse(ScholyxRequestInput::actorId($request), $id, ScholyxRequestInput::body($request))
        );
    }

    public function updateCourseStatus(Request $request, string $id): JsonResponse
    {
        return ScholyxJsonResponse::noStore(
            $this->tree->updateCourseStatus(ScholyxRequestInput::actorId($request), $id, ScholyxRequestInput::body($request))
        );
    }

    public function createSubject(Request $request): JsonResponse
    {
        return ScholyxJsonResponse::noStore(
            $this->tree->createSubject(ScholyxRequestInput::actorId($request), ScholyxRequestInput::body($request)),
            201
        );
    }

    public function updateSubject(Request $request, string $id): JsonResponse
    {
        return ScholyxJsonResponse::noStore(
            $this->tree->updateSubject(ScholyxRequestInput::actorId($request), $id, ScholyxRequestInput::body($request))
        );
    }

    public function updateSubjectStatus(Request $request, string $id): JsonResponse
    {
        return ScholyxJsonResponse::noStore(
            $this->tree->updateSubjectStatus(ScholyxRequestInput::actorId($request), $id, ScholyxRequestInput::body($request))
        );
    }

    public function createTopic(Request $request): JsonResponse
    {
        return ScholyxJsonResponse::noStore(
            $this->tree->createTopic(ScholyxRequestInput::actorId($request), ScholyxRequestInput::body($request)),
            201
        );
    }

    public function updateTopic(Request $request, string $id): JsonResponse
    {
        return ScholyxJsonResponse::noStore(
            $this->tree->updateTopic(ScholyxRequestInput::actorId($request), $id, ScholyxRequestInput::body($request))
        );
    }

    public function updateTopicStatus(Request $request, string $id): JsonResponse
    {
        return ScholyxJsonResponse::noStore(
            $this->tree->updateTopicStatus(ScholyxRequestInput::actorId($request), $id, ScholyxRequestInput::body($request))
        );
    }

    public function reorderTopics(Request $request): JsonResponse
    {
        return ScholyxJsonResponse::noStore(
            $this->tree->reorderTopics(ScholyxRequestInput::actorId($request), ScholyxRequestInput::body($request))
        );
    }
}
