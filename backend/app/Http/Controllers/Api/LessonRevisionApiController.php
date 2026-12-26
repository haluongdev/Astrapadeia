<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Support\ScholyxJsonResponse;
use App\Http\Support\ScholyxRequestInput;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Scholyx\Modules\Cms\Services\LessonRevisionService;

final class LessonRevisionApiController
{
    public function __construct(private readonly LessonRevisionService $service) {}

    private function handle(Request $req, string $action): JsonResponse
    {
        return ScholyxJsonResponse::noStore($this->service->run($action,
            ScholyxRequestInput::route($req, 'id', ''), ScholyxRequestInput::actorId($req), ScholyxRequestInput::body($req)));
    }

    public function read(Request $req): JsonResponse { return $this->handle($req, 'read'); }
    public function show(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore($this->service->run('show', ScholyxRequestInput::route($req, 'id', ''),
            ScholyxRequestInput::actorId($req), ['revisionId' => ScholyxRequestInput::route($req, 'revisionId', '')]));
    }

    public function history(Request $req): JsonResponse { return $this->handle($req, 'history'); }
    public function compare(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::noStore($this->service->run(
            'compare',
            ScholyxRequestInput::route($req, 'id', ''),
            ScholyxRequestInput::actorId($req),
            [
                'left' => (string) $req->query('left', 'published'),
                'right' => (string) $req->query('right', 'draft'),
            ]
        ));
    }
    public function create(Request $req): JsonResponse { return $this->handle($req, 'create'); }
    public function restore(Request $req): JsonResponse { return $this->handle($req, 'restore'); }
    public function save(Request $req): JsonResponse { return $this->handle($req, 'save'); }
    public function submitReview(Request $req): JsonResponse { return $this->handle($req, 'submit_review'); }
    public function returnDraft(Request $req): JsonResponse { return $this->handle($req, 'return_draft'); }
    public function schedule(Request $req): JsonResponse { return $this->handle($req, 'schedule'); }
    public function publish(Request $req): JsonResponse { return $this->handle($req, 'publish'); }
    public function cancel(Request $req): JsonResponse { return $this->handle($req, 'cancel'); }
}
