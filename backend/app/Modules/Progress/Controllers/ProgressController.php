<?php

declare(strict_types=1);

namespace Scholyx\Modules\Progress\Controllers;

use App\Http\Support\ScholyxJsonResponse;
use App\Http\Support\ScholyxRequestInput;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Scholyx\Modules\Progress\Services\ProgressService;
use Scholyx\Shared\Exceptions\BadRequestException;

final class ProgressController
{
    public function __construct(private readonly ProgressService $service = new ProgressService())
    {
    }

    public function dashboard(Request $req): JsonResponse
    {
        return ScholyxJsonResponse::make($this->service->getDashboard(ScholyxRequestInput::actorId($req), $req->query('subjectId')));
    }

    public function recordActivity(Request $req): JsonResponse
    {
        $allowed = ['xem_bai_giang', 'luyen_tap', 'thi_thu', 'kiem_tra_dau_vao', 'hoi_ai'];
        $type = isset(ScholyxRequestInput::body($req)['type']) && is_string(ScholyxRequestInput::body($req)['type']) ? ScholyxRequestInput::body($req)['type'] : '';
        if (!in_array($type, $allowed, true)) {
            throw new BadRequestException('Loại hoạt động học tập không hợp lệ');
        }
        $rawDuration = ScholyxRequestInput::body($req)['durationSeconds'] ?? 0;
        if (!is_int($rawDuration) && !(is_numeric($rawDuration) && (int)$rawDuration == $rawDuration)) {
            throw new BadRequestException('Thời lượng hoạt động không hợp lệ');
        }
        $duration = (int)$rawDuration;
        if ($duration < 0 || $duration > 86400) {
            throw new BadRequestException('Thời lượng hoạt động không hợp lệ');
        }
        $this->service->recordActivity(ScholyxRequestInput::actorId($req), $type, $duration);
        return ScholyxJsonResponse::make(['ok' => true], 201);
    }
}
