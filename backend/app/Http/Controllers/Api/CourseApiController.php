<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Support\ScholyxHttpBridge;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Scholyx\Modules\Course\Controllers\CourseController;

final class CourseApiController
{
    public function __construct(private readonly CourseController $controller = new CourseController())
    {
    }

    public function catalog(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->catalog(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function listCourses(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->listCourses(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function listSubjects(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->listSubjects(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function listTopics(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->listTopics(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function myEnrollments(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->myEnrollments(ScholyxHttpBridge::toDomainRequest($request))
        );
    }

    public function enroll(Request $request): Response
    {
        return ScholyxHttpBridge::toIlluminateResponse(
            $this->controller->enroll(ScholyxHttpBridge::toDomainRequest($request))
        );
    }
}
