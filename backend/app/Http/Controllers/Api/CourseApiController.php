<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Scholyx\Modules\Course\Controllers\CourseController;

final class CourseApiController
{
    public function __construct(private readonly CourseController $controller)
    {
    }

    public function catalog(Request $request): JsonResponse
    {
        return $this->controller->catalog($request);
    }

    public function listCourses(Request $request): JsonResponse
    {
        return $this->controller->listCourses($request);
    }

    public function listSubjects(Request $request): JsonResponse
    {
        return $this->controller->listSubjects($request);
    }

    public function listTopics(Request $request): JsonResponse
    {
        return $this->controller->listTopics($request);
    }

    public function myEnrollments(Request $request): JsonResponse
    {
        return $this->controller->myEnrollments($request);
    }

    public function enroll(Request $request): JsonResponse
    {
        return $this->controller->enroll($request);
    }
}
