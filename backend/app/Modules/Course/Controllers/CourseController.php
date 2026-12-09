<?php

declare(strict_types=1);

namespace Scholyx\Modules\Course\Controllers;

use App\Http\Support\ScholyxJsonResponse;
use App\Http\Support\ScholyxRequestInput;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Scholyx\Modules\Course\Services\CourseService;

final class CourseController
{
    public function __construct(private readonly CourseService $service = new CourseService())
    {
    }

    public function catalog(Request $req): JsonResponse
    {
        $account = ScholyxRequestInput::account($req);
        $data = $this->service->listCatalog([
            'grade' => $req->query('grade'),
            'courseId' => $req->query('courseId'),
            'subjectId' => $req->query('subjectId'),
        ], $account['id'] ?? null);
        return ScholyxJsonResponse::make($data);
    }

    public function listCourses(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->service->listCourses($req->query('grade')));
    }

    public function listSubjects(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->service->listSubjects($req->query('courseId')));
    }

    public function listTopics(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->service->listTopics($req->query('subjectId'), $req->query('grade')));
    }

    public function myEnrollments(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->service->listMyEnrollments(ScholyxRequestInput::actorId($req)));
    }

    public function enroll(Request $req): JsonResponse
    {
        $courseId = ScholyxRequestInput::route($req, 'courseId') ?? (ScholyxRequestInput::body($req)['courseId'] ?? null);
        return ScholyxJsonResponse::make($this->service->enroll(ScholyxRequestInput::actorId($req), $courseId), 201);
    }
}
