<?php

declare(strict_types=1);

namespace Scholyx\Modules\Cms\Repositories;

use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Scholyx\Shared\Exceptions\AppError;
use Scholyx\Shared\Exceptions\BadRequestException;
use Scholyx\Shared\Exceptions\NotFoundException;

final class AssetRepository
{
    /** @var list<string> */
    private const PUBLIC_COLUMNS = [
        'id',
        'ten_tai_nguyen',
        'mo_ta',
        'loai_tai_nguyen',
        'nguon_tai_nguyen',
        'dinh_dang',
        'mime_type',
        'dung_luong',
        'video_id',
        'url_nguon',
        'storage_disk',
        'checksum_sha256',
        'trang_thai',
    ];

    public static function listQuery(): Builder
    {
        return DB::connection('pgsql')
            ->table('cms_assets as a')
            ->leftJoin('accounts as uploader', 'uploader.id', '=', 'a.nguoi_tai_len')
            ->select(array_map(static fn (string $c): string => 'a.' . $c, self::PUBLIC_COLUMNS))
            ->selectRaw("case when a.loai_tai_nguyen = 'video' and a.nguon_tai_nguyen = 'upload' then split_part(a.ten_file_luu_tru, '.', 1) end as media_version")
            ->addSelect('a.ten_file_goc', 'a.nguoi_tai_len', 'a.created_at', 'a.updated_at', 'uploader.full_name as uploader_name')
            ->selectSub(DB::connection('pgsql')->table('bai_giang_tai_nguyen')->whereColumn('tai_nguyen_id', 'a.id')->selectRaw('count(*)'), 'lesson_count')
            ->selectSub(DB::connection('pgsql')->table('chu_de_tai_nguyen')->whereColumn('tai_nguyen_id', 'a.id')->selectRaw('count(*)'), 'topic_count')
            ->selectSub(
                DB::connection('pgsql')->table('cau_hoi')
                    ->whereRaw("(du_lieu_cau_hoi->>'imageUrl') = ('/api/media/cms-images/' || a.id::text)")
                    ->selectRaw('count(*)'),
                'question_count'
            )
            ->selectSub(
                DB::connection('pgsql')->table('bai_giang')
                    ->whereNotNull('cms_published_key_points')
                    ->whereRaw("cms_published_key_points::text LIKE ('%/api/media/cms-images/' || a.id::text || '%')")
                    ->selectRaw('count(*)'),
                'key_point_count'
            )
            ->selectRaw(
                "(
                    (SELECT count(*) FROM bai_giang bg_og WHERE bg_og.og_image = ('/api/media/cms-images/' || a.id::text))
                    + (SELECT count(*) FROM de_thi dt_og WHERE dt_og.og_image = ('/api/media/cms-images/' || a.id::text))
                ) AS og_image_count"
            );
    }

    public static function linked(string $parent, string $id, bool $onlyActive = false): Builder
    {
        $query = DB::connection('pgsql')
            ->table($parent . '_tai_nguyen as link')
            ->join('cms_assets as a', 'a.id', '=', 'link.tai_nguyen_id')
            ->where('link.' . $parent . '_id', $id);
        if ($onlyActive) {
            $query->where('a.trang_thai', 'active');
        }
        return $query;
    }

    /**
     * @return array<int, object>
     */
    public static function links(string $parent, string $id, bool $onlyActive = false): array
    {
        return self::linked($parent, $id, $onlyActive)
            ->select(array_map(static fn (string $c): string => 'a.' . $c, self::PUBLIC_COLUMNS))
            ->selectRaw("case when a.loai_tai_nguyen = 'video' and a.nguon_tai_nguyen = 'upload' then split_part(a.ten_file_luu_tru, '.', 1) end as media_version")
            ->addSelect('link.vai_tro', 'link.thu_tu', 'link.ghi_chu')
            ->orderBy('link.thu_tu')
            ->orderBy('a.id')
            ->get()
            ->all();
    }

    /**
     * Returns active CMS assets linked to a lesson and (deduplicated) its published topic.
     *
     * @return array<int, object>
     */
    public static function lessonLinks(string $lessonId, string $topicId): array
    {
        $lesson = self::links('bai_giang', $lessonId, true);
        $seen = array_fill_keys(array_column($lesson, 'id'), true);
        $topic = DB::connection('pgsql')
            ->table('chu_de')
            ->where('ma_chu_de', $topicId)
            ->where('trang_thai', 'published')
            ->exists()
            ? array_values(array_filter(self::links('chu_de', $topicId, true), static fn ($a): bool => !isset($seen[$a->id])))
            : [];
        return [...$lesson, ...$topic];
    }

    /**
     * Derives primary video metadata from an already-authorized ordered list of linked CMS assets.
     *
     * @param array<int, object> $assets
     * @return array{
     *   video_url: ?string,
     *   video_watch_url: ?string,
     *   playlist_url: ?string,
     *   video_channel: ?string,
     *   video_title: ?string,
     *   source_document: ?string
     * }
     */
    public static function primaryVideoMetadata(array $assets): array
    {
        $primary = null;
        foreach ($assets as $asset) {
            if (($asset->loai_tai_nguyen ?? null) !== 'video') {
                continue;
            }
            if (($asset->vai_tro ?? null) === 'video') {
                $primary = $asset;
                break;
            }
            $primary ??= $asset;
        }

        if ($primary === null) {
            return self::emptyVideoMetadata();
        }

        if (($primary->nguon_tai_nguyen ?? null) === 'youtube') {
            return self::extractYoutubeMetadata($primary);
        }

        // Primary video is a private uploaded CMS file; leave embed URL null so players use the authorized asset file endpoint.
        return [
            'video_url' => null,
            'video_watch_url' => null,
            'playlist_url' => null,
            'video_channel' => null,
            'video_title' => is_string($primary->ten_tai_nguyen ?? null) ? $primary->ten_tai_nguyen : null,
            'source_document' => null,
        ];
    }

    /**
     * Batch-loads primary public YouTube video metadata for already-authorized lessons.
     * Private uploaded video assets are never exposed through this helper.
     *
     * @param array<int, array<string, mixed>> $lessons
     * @return array<string, array{
     *   video_url: ?string,
     *   video_watch_url: ?string,
     *   playlist_url: ?string,
     *   video_channel: ?string,
     *   video_title: ?string,
     *   source_document: ?string
     * }>
     */
    public static function primaryPublicYoutubeMetadataByLessons(array $lessons): array
    {
        if ($lessons === []) {
            return [];
        }

        $lessonIds = [];
        $topicByLesson = [];
        foreach ($lessons as $lesson) {
            $lid = (string) ($lesson['ma_bai_giang'] ?? '');
            if ($lid === '') {
                continue;
            }
            $lessonIds[$lid] = $lid;
            $tid = (string) ($lesson['ma_chu_de'] ?? '');
            if ($tid !== '') {
                $topicByLesson[$lid] = $tid;
            }
        }

        if ($lessonIds === []) {
            return [];
        }

        $db = DB::connection('pgsql');
        $lessonVideoRows = $db->table('bai_giang_tai_nguyen as link')
            ->join('cms_assets as a', 'a.id', '=', 'link.tai_nguyen_id')
            ->whereIn('link.bai_giang_id', array_values($lessonIds))
            ->where('a.trang_thai', 'active')
            ->where('a.loai_tai_nguyen', 'video')
            ->select('link.bai_giang_id', 'link.vai_tro', 'link.thu_tu', 'a.id', 'a.ten_tai_nguyen', 'a.mo_ta', 'a.nguon_tai_nguyen', 'a.video_id', 'a.url_nguon')
            ->orderByRaw("CASE WHEN link.vai_tro = 'video' THEN 0 ELSE 1 END")
            ->orderBy('link.thu_tu')
            ->orderBy('a.id')
            ->get();

        /** @var array<string, object> $primaryByLesson */
        $primaryByLesson = [];
        foreach ($lessonVideoRows as $row) {
            $lid = (string) $row->bai_giang_id;
            $primaryByLesson[$lid] ??= $row;
        }

        $missingTopics = [];
        foreach ($lessonIds as $lid) {
            if (!isset($primaryByLesson[$lid]) && isset($topicByLesson[$lid])) {
                $missingTopics[$topicByLesson[$lid]] = $topicByLesson[$lid];
            }
        }

        /** @var array<string, object> $primaryByTopic */
        $primaryByTopic = [];
        if ($missingTopics !== []) {
            $topicVideoRows = $db->table('chu_de_tai_nguyen as link')
                ->join('chu_de as t', 't.ma_chu_de', '=', 'link.chu_de_id')
                ->join('cms_assets as a', 'a.id', '=', 'link.tai_nguyen_id')
                ->whereIn('link.chu_de_id', array_values($missingTopics))
                ->where('t.trang_thai', 'published')
                ->where('a.trang_thai', 'active')
                ->where('a.loai_tai_nguyen', 'video')
                ->select('link.chu_de_id', 'link.vai_tro', 'link.thu_tu', 'a.id', 'a.ten_tai_nguyen', 'a.mo_ta', 'a.nguon_tai_nguyen', 'a.video_id', 'a.url_nguon')
                ->orderByRaw("CASE WHEN link.vai_tro = 'video' THEN 0 ELSE 1 END")
                ->orderBy('link.thu_tu')
                ->orderBy('a.id')
                ->get();

            foreach ($topicVideoRows as $row) {
                $tid = (string) $row->chu_de_id;
                $primaryByTopic[$tid] ??= $row;
            }
        }

        $result = [];
        foreach ($lessonIds as $lid) {
            $primary = $primaryByLesson[$lid] ?? (isset($topicByLesson[$lid]) ? ($primaryByTopic[$topicByLesson[$lid]] ?? null) : null);
            if ($primary !== null && ($primary->nguon_tai_nguyen ?? null) === 'youtube') {
                $result[$lid] = self::extractYoutubeMetadata($primary);
            } else {
                $result[$lid] = self::emptyVideoMetadata();
            }
        }

        return $result;
    }

    /**
     * @return array{
     *   video_url: ?string,
     *   video_watch_url: ?string,
     *   playlist_url: ?string,
     *   video_channel: ?string,
     *   video_title: ?string,
     *   source_document: ?string
     * }
     */
    public static function extractYoutubeMetadata(object $asset): array
    {
        $videoId = is_string($asset->video_id ?? null) ? trim($asset->video_id) : '';
        if (!preg_match('/\A[A-Za-z0-9_-]{11}\z/', $videoId)) {
            return self::emptyVideoMetadata();
        }

        $watchUrl = is_string($asset->url_nguon ?? null) && trim($asset->url_nguon) !== ''
            ? trim($asset->url_nguon)
            : 'https://www.youtube.com/watch?v=' . $videoId;

        $playlistId = null;
        $query = parse_url($watchUrl, PHP_URL_QUERY);
        if (is_string($query)) {
            parse_str($query, $params);
            if (is_string($params['list'] ?? null) && preg_match('/\A[A-Za-z0-9_-]{8,128}\z/', $params['list'])) {
                $playlistId = $params['list'];
            }
        }

        $embedUrl = 'https://www.youtube-nocookie.com/embed/' . $videoId
            . ($playlistId !== null ? '?list=' . $playlistId . '&rel=0' : '');
        $playlistUrl = $playlistId !== null ? 'https://www.youtube.com/playlist?list=' . $playlistId : null;

        $channel = null;
        $sourceDoc = null;
        if (is_string($asset->mo_ta ?? null) && trim($asset->mo_ta) !== '') {
            foreach (explode('|', $asset->mo_ta) as $segment) {
                $trimmed = trim($segment);
                if (str_starts_with($trimmed, 'Kênh:')) {
                    $val = trim(substr($trimmed, strlen('Kênh:')));
                    if ($val !== '') {
                        $channel = $val;
                    }
                } elseif (str_starts_with($trimmed, 'Nguồn:')) {
                    $val = trim(substr($trimmed, strlen('Nguồn:')));
                    if ($val !== '') {
                        $sourceDoc = $val;
                    }
                }
            }
        }

        return [
            'video_url' => $embedUrl,
            'video_watch_url' => $watchUrl,
            'playlist_url' => $playlistUrl,
            'video_channel' => $channel,
            'video_title' => is_string($asset->ten_tai_nguyen ?? null) ? $asset->ten_tai_nguyen : null,
            'source_document' => $sourceDoc,
        ];
    }

    /**
     * @return array{
     *   video_url: null,
     *   video_watch_url: null,
     *   playlist_url: null,
     *   video_channel: null,
     *   video_title: null,
     *   source_document: null
     * }
     */
    private static function emptyVideoMetadata(): array
    {
        return [
            'video_url' => null,
            'video_watch_url' => null,
            'playlist_url' => null,
            'video_channel' => null,
            'video_title' => null,
            'source_document' => null,
        ];
    }

    public static function saveLinks(string $table, string $parentId, array $input, bool $bumpLessonVersion = true): void
    {
        if (!in_array($table, ['bai_giang', 'chu_de'], true)) {
            throw new \InvalidArgumentException('Invalid parent table');
        }

        // Complete replacement permits atomic reorder/removal. IDs point to existing shared assets.
        $links = self::validateLinks($input, [
            'items' => 'present|array|list|max:100',
            'items.*' => 'array:id,vai_tro,ghi_chu',
            'items.*.id' => 'required|uuid|distinct:ignore_case',
            'items.*.vai_tro' => 'required|in:attachment,document,image,video,cover',
            'items.*.ghi_chu' => 'nullable|string|max:1000',
        ])['items'];

        if (count(array_filter($links, static fn (array $item): bool => $item['vai_tro'] === 'cover')) > 1) {
            throw new BadRequestException('Chỉ được chọn một ảnh bìa');
        }

        DB::connection('pgsql')->transaction(function () use ($table, $parentId, $links, $bumpLessonVersion, $input): void {
            $parent = DB::connection('pgsql')->table($table)->where('ma_' . $table, $parentId)->lockForUpdate()->first();
            if (!$parent) {
                throw new NotFoundException('Không tìm thấy bài giảng hoặc chủ đề');
            }
            if ($table === 'bai_giang' && $bumpLessonVersion && ($input['expectedVersion'] ?? null) !== (int) $parent->phien_ban) {
                throw new AppError('Bài giảng đã thay đổi hoặc thiếu phiên bản. Hãy tải lại trước khi lưu.', 409, 'LESSON_VERSION_CONFLICT');
            }

            $ids = array_map('strtolower', array_column($links, 'id'));
            $assets = DB::connection('pgsql')
                ->table('cms_assets')
                ->whereIn('id', $ids)
                ->where('trang_thai', 'active')
                ->orderBy('id')
                ->sharedLock()
                ->pluck('loai_tai_nguyen', 'id');

            foreach ($links as $link) {
                $type = $assets->get(strtolower($link['id']));
                $required = $link['vai_tro'] === 'cover' ? 'image' : $link['vai_tro'];
                if (!$type || ($required !== 'attachment' && $required !== $type)) {
                    throw new BadRequestException('Tài nguyên không tồn tại, đã lưu trữ hoặc vai trò không tương thích');
                }
            }

            $linkTable = DB::connection('pgsql')->table($table . '_tai_nguyen')->where($table . '_id', $parentId);
            if ($ids === []) {
                $linkTable->delete();
            } else {
                $linkTable->whereNotIn('tai_nguyen_id', $ids)->delete();
            }

            foreach ($links as $i => $link) {
                DB::connection('pgsql')->table($table . '_tai_nguyen')->upsert([
                    $table . '_id' => $parentId,
                    'tai_nguyen_id' => strtolower($link['id']),
                    'vai_tro' => $link['vai_tro'],
                    'thu_tu' => $i,
                    'ghi_chu' => $link['ghi_chu'] ?? null,
                ], [$table . '_id', 'tai_nguyen_id'], ['vai_tro', 'thu_tu', 'ghi_chu']);
            }

            if ($table === 'bai_giang' && $bumpLessonVersion) {
                DB::connection('pgsql')->table('bai_giang')
                    ->where('ma_bai_giang', $parentId)
                    ->update(['phien_ban' => DB::raw('phien_ban + 1'), 'updated_at' => now()]);
            }
        });
    }

    /**
     * @param array<string, mixed> $input
     * @param array<string, mixed> $rules
     * @return array<string, mixed>
     */
    private static function validateLinks(array $input, array $rules): array
    {
        $validator = Validator::make($input, $rules);
        if ($validator->fails()) {
            throw new BadRequestException('Liên kết không hợp lệ', 'VALIDATION_ERROR', $validator->errors()->toArray());
        }
        return $validator->validated();
    }
}
