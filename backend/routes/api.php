<?php

declare(strict_types=1);

use App\Http\Controllers\Api\AdminApiController;
use App\Http\Controllers\Api\AIApiController;
use App\Http\Controllers\Api\AnalyticsApiController;
use App\Http\Controllers\Api\AttemptApiController;
use App\Http\Controllers\Api\AuthApiController;
use App\Http\Controllers\Api\BillingApiController;
use App\Http\Controllers\Api\CmsApiController;
use App\Http\Controllers\Api\CmsAuditApiController;
use App\Http\Controllers\Api\CmsCurriculumTreeApiController;
use App\Http\Controllers\Api\LessonRevisionApiController;
use App\Http\Controllers\Api\CmsAssetApiController;
use App\Http\Controllers\Api\CourseApiController;
use App\Http\Controllers\Api\CurriculumApiController;
use App\Http\Controllers\Api\ExamApiController;
use App\Http\Controllers\Api\GradingApiController;
use App\Http\Controllers\Api\HealthApiController;
use App\Http\Controllers\Api\LessonApiController;
use App\Http\Controllers\Api\PaymentWebhookApiController;
use App\Http\Controllers\Api\PersonalizedLearningApiController;
use App\Http\Controllers\Api\PracticeApiController;
use App\Http\Controllers\Api\ProfileApiController;
use App\Http\Controllers\Api\ProgressApiController;
use App\Http\Controllers\Api\QuestionApiController;
use App\Http\Controllers\Api\StorageApiController;
use App\Http\Controllers\Api\SystemApiController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Scholyx API Routes (`routes/api.php`) — Mounted at `/api/*`
|--------------------------------------------------------------------------
| 100% API Contract Compatible with React 19 Frontend (`frontend/src/services/*.ts`)
| and existing PHPUnit Integration/Feature/APIContract Test Suites.
*/

// 1. Health Check
Route::get('/health', [HealthApiController::class, 'check']);

// 2. Authentication & OTP (`/api/auth/*`)
Route::prefix('auth')->group(static function (): void {
    Route::get('/config', [AuthApiController::class, 'publicConfig']);
    Route::post('/register', [AuthApiController::class, 'register'])->middleware('throttle:auth-otp');
    Route::post('/resend-otp', [AuthApiController::class, 'resendOtp'])->middleware('throttle:auth-otp');
    Route::post('/activate', [AuthApiController::class, 'activate'])->middleware('throttle:auth-sensitive');
    Route::post('/dev-otp', [AuthApiController::class, 'devOtpInbox']);
    Route::post('/forgot-password', [AuthApiController::class, 'forgotPassword'])->middleware('throttle:auth-otp');
    Route::post('/reset-password', [AuthApiController::class, 'resetPassword'])->middleware('throttle:auth-sensitive');
    Route::post('/login', [AuthApiController::class, 'login'])->middleware('throttle:auth-sensitive');
    Route::post('/admin-password-link', [AuthApiController::class, 'adminPasswordLink'])->middleware('throttle:auth-sensitive');

    Route::middleware('auth:scholyx')->group(static function (): void {
        Route::get('/me', [AuthApiController::class, 'me']);
        Route::post('/logout', [AuthApiController::class, 'logout']);
    });
});

// 3. Profile (`/api/profile/*`)
Route::prefix('profile')->middleware(['auth:scholyx', 'scholyx.permission:profile.self'])->group(static function (): void {
    Route::get('/', [ProfileApiController::class, 'get']);
    Route::patch('/', [ProfileApiController::class, 'update']);
    Route::post('/change-password', [ProfileApiController::class, 'changePassword']);
    Route::post('/delete-request', [ProfileApiController::class, 'requestDeletion']);
    Route::get('/export', [ProfileApiController::class, 'exportMyData']);
});

// 4. QTV Admin, RBAC, System & VIP Management (`/api/admin/*`)
Route::prefix('admin')->middleware('auth:scholyx')->group(static function (): void {
    // Accounts & Invitations (`admin.accounts`, `system.audit`)
    Route::get('/accounts', [AdminApiController::class, 'listAccounts'])
        ->middleware('scholyx.permission:admin.accounts');
    Route::get('/audit', [AdminApiController::class, 'recentAudit'])
        ->middleware('scholyx.permission:system.audit');
    Route::post('/accounts/{id}/reset-link', [AdminApiController::class, 'requestReset'])
        ->middleware('scholyx.permission:admin.accounts');
    Route::post('/accounts/{id}/{action}', [AdminApiController::class, 'manageAccount'])
        ->middleware('scholyx.permission:admin.accounts');
    Route::post('/internal-invite', [AdminApiController::class, 'inviteInternal'])
        ->middleware('scholyx.permission:admin.accounts');

    // RBAC (`rbac.manage`)
    Route::prefix('rbac')->middleware('scholyx.permission:rbac.manage')->group(static function (): void {
        Route::get('/', [AdminApiController::class, 'rbacOverview']);
        Route::get('/accounts/{id}/effective', [AdminApiController::class, 'rbacEffective']);
        Route::post('/roles', [AdminApiController::class, 'createRole']);
        Route::patch('/roles/{id}', [AdminApiController::class, 'updateRole']);
        Route::delete('/roles/{id}', [AdminApiController::class, 'deleteRole']);
        Route::put('/roles/{id}/permissions', [AdminApiController::class, 'setPermissions']);
        Route::post('/accounts/{id}/role', [AdminApiController::class, 'changeAccountRole']);
        Route::post('/assign', [AdminApiController::class, 'changeAccountRole']);
    });

    // System Overview, Audit & Deletions (permission-based RBAC)
    Route::prefix('sys')->group(static function (): void {
        Route::get('/overview', [SystemApiController::class, 'overview'])
            ->middleware('scholyx.permission:system.stats');
        Route::get('/audit', [SystemApiController::class, 'audit'])
            ->middleware('scholyx.permission:system.audit');
        Route::get('/audit.csv', [SystemApiController::class, 'auditCsv'])
            ->middleware('scholyx.permission:system.audit');
        Route::get('/deletion-requests', [SystemApiController::class, 'deletionRequests'])
            ->middleware('scholyx.permission:system.deletions');
    });

    // Management Settings, Deletions & VIP (`system.config`, `system.deletions`, `vip.plans`, `vip.transactions`, `vip.revenue`)
    Route::prefix('management')->group(static function (): void {
        Route::get('/settings', [SystemApiController::class, 'listSettings'])
            ->middleware('scholyx.permission:system.config');
        Route::put('/settings/{key}', [SystemApiController::class, 'updateSetting'])
            ->middleware('scholyx.permission:system.config');
        Route::post('/deletion-requests/{id}/review', [SystemApiController::class, 'reviewDeletion'])
            ->middleware('scholyx.permission:system.deletions');

        Route::prefix('vip')->group(static function (): void {
            Route::get('/overview', [BillingApiController::class, 'overview'])
                ->middleware('scholyx.permission:vip.plans,vip.transactions,vip.revenue');

            Route::middleware('scholyx.permission:vip.plans')->group(static function (): void {
                Route::get('/plans', [BillingApiController::class, 'listPlans']);
                Route::post('/plans', [BillingApiController::class, 'createPlan']);
                Route::patch('/plans/{id}', [BillingApiController::class, 'updatePlan']);
                Route::put('/plans/{id}/benefits', [BillingApiController::class, 'updatePlanBenefits']);
                Route::get('/plans/{id}/history', [BillingApiController::class, 'planHistory']);
            });

            Route::get('/subscriptions', [BillingApiController::class, 'subscriptions'])
                ->middleware('scholyx.permission:vip.plans,vip.transactions');

            Route::middleware('scholyx.permission:vip.transactions')->group(static function (): void {
                Route::post('/subscriptions/manual-grant', [BillingApiController::class, 'manualGrantSubscription']);
                Route::post('/subscriptions/{id}/revoke', [BillingApiController::class, 'revokeSubscription']);
                Route::get('/transactions', [BillingApiController::class, 'transactions']);
                Route::get('/transactions.csv', [BillingApiController::class, 'transactionsCsv']);
                Route::get('/transactions-detailed', [BillingApiController::class, 'transactionsDetailed']);
                Route::post('/transactions/reconcile', [BillingApiController::class, 'reconcileAction']);
                Route::post('/transactions/{id}/cancel-pending', [BillingApiController::class, 'cancelPendingTransaction']);
                Route::get('/transactions/{id}', [BillingApiController::class, 'transactionDetail']);
                Route::get('/reconciliation', [BillingApiController::class, 'reconciliation']);
                Route::get('/demo-transactions', [BillingApiController::class, 'demoTransactions']);
            });

            Route::middleware('scholyx.permission:vip.revenue')->group(static function (): void {
                Route::get('/report', [BillingApiController::class, 'report']);
                Route::get('/report.csv', [BillingApiController::class, 'reportCsv']);
                Route::get('/report-full', [BillingApiController::class, 'reporting']);
                Route::get('/reports', [BillingApiController::class, 'reporting']);
            });
        });
    });
});

// 5. Student PRE/VIP Plans (public) & Demo Bridge (`/api/pre/*`, authenticated student with `vip.self`)
Route::get('/pre/plans', [BillingApiController::class, 'studentPlans']);
Route::prefix('pre')->middleware(['auth:scholyx', 'scholyx.role:student', 'scholyx.permission:vip.self'])->group(static function (): void {
    Route::get('/transactions', [BillingApiController::class, 'myTransactions']);
    Route::post('/transactions', [BillingApiController::class, 'createTransaction']);
    Route::post('/transactions/{id}/simulate', [BillingApiController::class, 'simulateTransaction']);
    Route::post('/demo-transactions', [BillingApiController::class, 'createDemo']);
    Route::post('/demo-transactions/{reference}/complete', [BillingApiController::class, 'completeDemo']);
    Route::get('/demo-entitlement', [BillingApiController::class, 'demoEntitlement']);
});

// 6. Production Payment Provider Webhooks (`/api/payments/webhooks/{provider}`)
Route::post('/payments/webhooks/{provider}', [PaymentWebhookApiController::class, 'handle']);

// 7. CMS Content Management (`/api/cms/*`)
Route::prefix('cms')->middleware('auth:scholyx')->group(static function (): void {
    Route::prefix('qtnd')->group(static function (): void {
        $api = \App\Http\Controllers\Api\QtndDomainApiController::class;

        Route::middleware('scholyx.permission:cms.questions')->group(static function () use ($api): void {
            Route::get('/banks/{id?}', [$api, 'banks']);
            Route::post('/banks', [$api, 'saveBank']);
            Route::put('/banks/{id}', [$api, 'saveBank']);
            Route::patch('/banks/{id}/status', [$api, 'updateBankStatus']);
            Route::post('/questions/import/preview', [$api, 'previewImport']);
            Route::post('/questions/import', [$api, 'import']);
            Route::post('/questions/upload-image', [$api, 'uploadQuestionImage']);
            Route::get('/questions/{id?}', [$api, 'questions']);
            Route::post('/questions', [$api, 'saveQuestion']);
            Route::put('/questions/{id}', [$api, 'saveQuestion']);
            Route::patch('/questions/{id}/status', [$api, 'updateQuestionStatus']);
            Route::post('/questions/{id}/clone', [$api, 'cloneQuestion']);
            Route::get('/exams/{id}/replacement-candidates', [$api, 'examReplacementCandidates']);
            Route::post('/exams/{id}/questions/{questionId}/swap', [$api, 'swapExamQuestion']);
            Route::put('/exams/{id}/questions', [$api, 'updateExamQuestions']);
            Route::get('/exams/{id?}', [$api, 'exams']);
            Route::patch('/exams/{id}', [$api, 'updateExam']);
            Route::patch('/exams/{id}/status', [$api, 'updateExamStatus']);
        });

        // Exam Matrix & Rules (`cms.rules` / `cms.questions`)
        Route::middleware('scholyx.permission:cms.questions,cms.rules')->group(static function () use ($api): void {
            Route::get('/matrices/{id?}', [$api, 'matrices']);
            Route::post('/matrices', [$api, 'saveMatrix']);
            Route::put('/matrices/{id}', [$api, 'saveMatrix']);
            Route::patch('/matrices/{id}/status', [$api, 'updateMatrixStatus']);
            Route::post('/matrices/{id}/generate', [$api, 'generate']);
        });
    });
    Route::get('/assets', [CmsAssetApiController::class, 'index'])
        ->middleware('scholyx.permission:cms.lessons,cms.questions');
    Route::get('/audit', [CmsAuditApiController::class, 'index'])
        ->middleware('scholyx.permission:cms.lessons,cms.questions,cms.rag,cms.grading,cms.reports');
    Route::middleware('scholyx.permission:cms.lessons')->group(static function (): void {
        Route::prefix('curriculum')->group(static function (): void {
            Route::get('/tree', [CmsCurriculumTreeApiController::class, 'tree']);
            Route::post('/courses', [CmsCurriculumTreeApiController::class, 'createCourse']);
            Route::patch('/courses/{id}', [CmsCurriculumTreeApiController::class, 'updateCourse']);
            Route::patch('/courses/{id}/status', [CmsCurriculumTreeApiController::class, 'updateCourseStatus']);
            Route::post('/subjects', [CmsCurriculumTreeApiController::class, 'createSubject']);
            Route::patch('/subjects/{id}', [CmsCurriculumTreeApiController::class, 'updateSubject']);
            Route::patch('/subjects/{id}/status', [CmsCurriculumTreeApiController::class, 'updateSubjectStatus']);
            Route::post('/topics', [CmsCurriculumTreeApiController::class, 'createTopic']);
            Route::post('/topics/reorder', [CmsCurriculumTreeApiController::class, 'reorderTopics']);
            Route::patch('/topics/{id}', [CmsCurriculumTreeApiController::class, 'updateTopic']);
            Route::patch('/topics/{id}/status', [CmsCurriculumTreeApiController::class, 'updateTopicStatus']);
        });
        Route::get('/lesson-catalog', [CmsApiController::class, 'catalog']);
        Route::get('/lessons/{id}', [CmsApiController::class, 'lesson']);
        Route::prefix('/lessons/{id}/revisions')->group(static function (): void {
            Route::get('/draft', [LessonRevisionApiController::class, 'read']);
            Route::post('/draft', [LessonRevisionApiController::class, 'create']);
            Route::put('/draft', [LessonRevisionApiController::class, 'save']);
            Route::delete('/draft', [LessonRevisionApiController::class, 'cancel']);
            Route::post('/submit-review', [LessonRevisionApiController::class, 'submitReview']);
            Route::post('/return-draft', [LessonRevisionApiController::class, 'returnDraft']);
            Route::post('/schedule', [LessonRevisionApiController::class, 'schedule']);
            Route::get('/compare', [LessonRevisionApiController::class, 'compare']);
            Route::get('/history', [LessonRevisionApiController::class, 'history']);
            Route::get('/history/{revisionId}', [LessonRevisionApiController::class, 'show'])->whereUuid('revisionId');
            Route::post('/restore', [LessonRevisionApiController::class, 'restore']);
            Route::post('/publish', [LessonRevisionApiController::class, 'publish']);
        });
        Route::post('/assets', [CmsAssetApiController::class, 'store']);
        Route::post('/assets/presign-upload', [CmsAssetApiController::class, 'presignUpload']);
        Route::post('/assets/complete-upload', [CmsAssetApiController::class, 'completePresignedUpload']);
        Route::prefix('assets/{assetId}')
            ->where(['assetId' => '[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}'])
            ->group(static function (): void {
                Route::get('/', [CmsAssetApiController::class, 'show']);
                Route::patch('/', [CmsAssetApiController::class, 'update']);
                Route::delete('/', [CmsAssetApiController::class, 'remove']);
                Route::post('/file', [CmsAssetApiController::class, 'replace']);
                Route::get('/file', [CmsAssetApiController::class, 'adminFile']);
            });
        Route::get('/{scope}/{parentId}/assets', [CmsAssetApiController::class, 'listLinks'])
            ->whereIn('scope', ['lessons', 'topics']);
        Route::put('/{scope}/{parentId}/assets', [CmsAssetApiController::class, 'saveLinks'])
            ->whereIn('scope', ['lessons', 'topics']);
    });
    Route::get('/{kind}', [CmsApiController::class, 'list']);
    Route::put('/{kind}/{id}', [CmsApiController::class, 'upsert']);
    Route::delete('/{kind}/{id}', [CmsApiController::class, 'remove']);
});

// 8. AI Tutor & RAG Knowledge Base (`/api/ai/*`)
Route::prefix('ai')->group(static function (): void {
    Route::get('/status', [AIApiController::class, 'status']);
    Route::middleware('auth:scholyx')->group(static function (): void {
        Route::middleware('scholyx.permission:ai.self')->group(static function (): void {
            Route::get('/history', [AIApiController::class, 'history']);
            Route::post('/chat', [AIApiController::class, 'chat']);
            Route::post('/chat/stream', [AIApiController::class, 'streamChat']);
            Route::post('/messages/{messageId}/feedback', [AIApiController::class, 'feedback']);
            Route::post('/explain-mistake', [AIApiController::class, 'explainMistake']);
        });

        // QTND RAG Management & Vector Indexing
        Route::middleware('scholyx.permission:cms.rag')->group(static function (): void {
            Route::get('/rag/documents', [AIApiController::class, 'listRagDocuments']);
            Route::get('/rag/documents/{docId}', [AIApiController::class, 'getRagDocument']);
            Route::post('/rag/documents', [AIApiController::class, 'saveRagDocument']);
            Route::post('/rag/documents/{docId}/file', [AIApiController::class, 'uploadRagDocumentFile']);
            Route::patch('/rag/documents/{docId}/status', [AIApiController::class, 'updateRagDocumentStatus']);
            Route::post('/rag/index/{docId}', [AIApiController::class, 'indexRagDocument']);
        });

        // QTND AI Draft Question Generation & Approval
        Route::middleware('scholyx.permission:cms.questions')->group(static function (): void {
            Route::post('/quiz/generate', [AIApiController::class, 'generateDraftQuestions']);
            Route::get('/quiz/drafts', [AIApiController::class, 'listDraftQuestions']);
            Route::put('/quiz/drafts/{questionId}', [AIApiController::class, 'updateDraftQuestion']);
            Route::post('/quiz/drafts/{questionId}/approve', [AIApiController::class, 'approveDraftQuestion']);
            Route::delete('/quiz/drafts/{questionId}', [AIApiController::class, 'rejectDraftQuestion']);
        });

        // QTND Exam Matrix Availability & Quick Generation (`cms.rules` / `cms.questions`)
        Route::middleware('scholyx.permission:cms.questions,cms.rules')->group(static function (): void {
            Route::get('/exam/availability', [AIApiController::class, 'getQuickMatrixAvailability']);
            Route::post('/exam/generate-matrix', [AIApiController::class, 'generateExamFromMatrix']);
        });

        // QTV Live AI Provider & API Key Configuration
        Route::middleware('scholyx.permission:system.config')->group(static function (): void {
            Route::get('/config', [AIApiController::class, 'getAiConfig']);
            Route::put('/config', [AIApiController::class, 'updateAiConfig']);
            Route::post('/config/test', [AIApiController::class, 'testAiConnection']);
        });

        // Observability, Token Accounting, Feedback Loop, Semantic Cache & Auto-Reindex (QTND + QTV)
        Route::prefix('observability')->group(static function (): void {
            Route::middleware('scholyx.permission:cms.rag,cms.reports,system.stats')->group(static function (): void {
                Route::get('/summary', [AIApiController::class, 'observabilitySummary']);
                Route::get('/logs', [AIApiController::class, 'observabilityLogs']);
                Route::get('/rag-health', [AIApiController::class, 'ragHealth']);
                Route::get('/reindex/{runUuid}', [AIApiController::class, 'getRagReindexRun']);
            });
            Route::middleware('scholyx.permission:system.config')->group(static function (): void {
                Route::post('/cache/clear', [AIApiController::class, 'clearSemanticCache']);
                Route::post('/reindex', [AIApiController::class, 'triggerRagReindex']);
            });
            // Read-only AI feedback monitoring & JSONL export (QTND editorial + QTV monitoring)
            Route::middleware('scholyx.permission:cms.rag,feedback.manage,cms.reports,system.stats')->group(static function (): void {
                Route::get('/feedback', [AIApiController::class, 'observabilityFeedback']);
                // Route tĩnh `export.jsonl` BẮT BUỘC khai báo trước route tham số `{messageId}`
                Route::get('/feedback/export.jsonl', [AIApiController::class, 'exportObservabilityFeedbackJsonl']);
            });
            // Editorial triage mutation strictly isolated to QTND permissions (SoD: QTV read-only)
            Route::patch('/feedback/{messageId}', [AIApiController::class, 'resolveObservabilityFeedback'])
                ->middleware('scholyx.permission:cms.rag,feedback.manage');
        });
    });
});

// 9. Courses, Subjects & Topics (`/api/courses/*`)
Route::prefix('courses')->group(static function (): void {
    Route::get('/catalog', [CourseApiController::class, 'catalog']);
    Route::get('/', [CourseApiController::class, 'listCourses']);
    Route::get('/subjects', [CourseApiController::class, 'listSubjects']);
    Route::get('/topics', [CourseApiController::class, 'listTopics']);

    Route::get('/enrollments/me', [CourseApiController::class, 'myEnrollments'])
        ->middleware(['auth:scholyx', 'scholyx.permission:content.published.view']);
    Route::post('/enroll', [CourseApiController::class, 'enroll'])
        ->middleware(['auth:scholyx', 'scholyx.permission:content.published.view']);
    Route::post('/{courseId}/enroll', [CourseApiController::class, 'enroll'])
        ->middleware(['auth:scholyx', 'scholyx.permission:content.published.view']);
});

// 10. Lessons (`/api/lessons/*`)
Route::prefix('lessons')->group(static function (): void {
    Route::get('/', [LessonApiController::class, 'list']);
    Route::get('/progress/me', [LessonApiController::class, 'myProgress'])
        ->middleware(['auth:scholyx', 'scholyx.permission:content.published.view']);
    Route::get('/continue', [LessonApiController::class, 'continueLearning'])
        ->middleware(['auth:scholyx', 'scholyx.permission:content.published.view']);
    Route::get('/{lessonId}', [LessonApiController::class, 'detail']);
    Route::get('/{lessonId}/assets/{assetId}/file', [CmsAssetApiController::class, 'lessonFile'])
        ->whereUuid('assetId');
    Route::post('/{lessonId}/progress', [LessonApiController::class, 'saveProgress'])
        ->middleware(['auth:scholyx', 'scholyx.permission:content.published.view']);
    Route::patch('/{lessonId}/progress', [LessonApiController::class, 'saveProgress'])
        ->middleware(['auth:scholyx', 'scholyx.permission:content.published.view']);
});

// 11. Question Bank & Public Illustration Media (`/api/questions`, `/api/media/questions/*`, `/api/media/cms-images/*`)
Route::get('/questions', [QuestionApiController::class, 'list']);
Route::get('/questions/public-trial', [QuestionApiController::class, 'publicTrial']);
Route::post('/questions/public-trial/grade', [QuestionApiController::class, 'gradePublicTrial'])
    ->middleware('throttle:20,1');
Route::get('/media/questions/{filename}', [\App\Http\Controllers\Api\QtndDomainApiController::class, 'serveQuestionImage'])
    ->where('filename', '.+');
Route::get('/media/cms-images/{assetId}', [CmsAssetApiController::class, 'publicImage'])
    ->whereUuid('assetId');

// 12. Practice & Mistake Notebook (`/api/practice/*`)
Route::prefix('practice')->group(static function (): void {
    Route::get('/exercises', [PracticeApiController::class, 'listExercises']);

    Route::middleware(['auth:scholyx', 'scholyx.permission:study.practice'])->group(static function (): void {
        Route::get('/quota', [PracticeApiController::class, 'getQuota']);
        Route::get('/sessions/active', [PracticeApiController::class, 'getActiveSession']);
        Route::get('/sessions/{attemptId}', [PracticeApiController::class, 'getSessionById']);
        Route::delete('/sessions/active', [PracticeApiController::class, 'abandonSession']);
        Route::delete('/sessions/{attemptId}', [PracticeApiController::class, 'abandonSession']);
        Route::post('/sessions', [PracticeApiController::class, 'startSession']);
        Route::patch('/sessions/{attemptId}/answers', [PracticeApiController::class, 'saveAnswers']);
        Route::post('/sessions/{attemptId}/submit', [PracticeApiController::class, 'submitSession']);

        Route::get('/mistakes', [PracticeApiController::class, 'listMistakes']);
        Route::post('/mistakes/{questionId}/resolve', [PracticeApiController::class, 'resolveMistake']);

        Route::get('/placement/questions', [PracticeApiController::class, 'getPlacementQuestions']);
        Route::post('/placement/grade', [PracticeApiController::class, 'gradePlacement']);
    });
});

// 13. Mock Exams (`/api/exams/*`)
Route::prefix('exams')->group(static function (): void {
    Route::get('/', [ExamApiController::class, 'list']);
    Route::get('/sessions/active', [ExamApiController::class, 'activeSession'])
        ->middleware(['auth:scholyx', 'scholyx.permission:study.practice']);
    Route::get('/attempts/{attemptId}/result', [ExamApiController::class, 'attemptResult'])
        ->middleware(['auth:scholyx', 'scholyx.permission:study.practice']);
    Route::post('/attempts/{attemptId}/submit', [ExamApiController::class, 'submitAttempt'])
        ->middleware(['auth:scholyx', 'scholyx.permission:study.practice']);

    Route::get('/{examId}', [ExamApiController::class, 'detail']);
    Route::get('/{examId}/statistics', [ExamApiController::class, 'statistics']);
    Route::get('/{examId}/leaderboard', [ExamApiController::class, 'leaderboard']);
    Route::post('/{examId}/start', [ExamApiController::class, 'startOrRecover'])
        ->middleware(['auth:scholyx', 'scholyx.permission:study.practice']);
});

// 14. Exam & Practice Attempts (`/api/attempts/*`)
Route::prefix('attempts')->middleware('auth:scholyx')->group(static function (): void {
    Route::get('/', [AttemptApiController::class, 'myAttempts'])
        ->middleware('scholyx.permission:study.practice');
    Route::get('/{attemptId}', [AttemptApiController::class, 'detail'])
        ->middleware('scholyx.permission:study.practice,cms.grading');
    Route::patch('/{attemptId}/answers', [AttemptApiController::class, 'saveAnswers'])
        ->middleware('scholyx.permission:study.practice');
    Route::post('/{attemptId}/submit', [AttemptApiController::class, 'submit'])
        ->middleware('scholyx.permission:study.practice');
});

// 15. Grading & Regrade Queue (`/api/grading/*`)
Route::prefix('grading')->middleware(['auth:scholyx', 'scholyx.permission:cms.grading'])->group(static function (): void {
    Route::get('/queue', [GradingApiController::class, 'listQueue']);
    Route::get('/{attemptId}/answers', [GradingApiController::class, 'attemptAnswers']);
    Route::get('/{attemptId}/history', [GradingApiController::class, 'history']);
    Route::post('/{attemptId}/regrade', [GradingApiController::class, 'regrade']);
});

// 16. Progress & Activity (`/api/progress/*`)
Route::prefix('progress')->middleware(['auth:scholyx', 'scholyx.permission:study.progress'])->group(static function (): void {
    Route::get('/', [ProgressApiController::class, 'dashboard']);
    Route::get('/dashboard', [ProgressApiController::class, 'dashboard']);
    Route::post('/activity', [ProgressApiController::class, 'recordActivity']);
});

// 17. Analytics (`/api/analytics`)
Route::get('/analytics', [AnalyticsApiController::class, 'studentAnalytics'])
    ->middleware(['auth:scholyx', 'scholyx.permission:study.progress']);

// 18. Personalized Learning & Countdown (`/api/personalized-learning/*`)
Route::prefix('personalized-learning')->group(static function (): void {
    Route::get('/countdown', [PersonalizedLearningApiController::class, 'getCountdown']);

    Route::middleware(['auth:scholyx', 'scholyx.permission:study.progress'])->group(static function (): void {
        Route::get('/', [PersonalizedLearningApiController::class, 'getRoadmap']);
        Route::get('/roadmap', [PersonalizedLearningApiController::class, 'getRoadmap']);
        Route::post('/roadmap', [PersonalizedLearningApiController::class, 'generateRoadmap']);
        Route::patch('/tasks/{taskId}', [PersonalizedLearningApiController::class, 'updateTaskStatus']);
        Route::get('/comprehensive-review', [PersonalizedLearningApiController::class, 'getComprehensiveReview']);
    });
});

// 19. Object Storage Abstraction (`/api/storage/*`)
Route::prefix('storage')->group(static function (): void {
    Route::get('/download', [StorageApiController::class, 'download']);
    Route::middleware('auth:scholyx')->group(static function (): void {
        Route::post('/upload', [StorageApiController::class, 'upload'])->middleware('throttle:storage-upload');
        Route::get('/signed-url', [StorageApiController::class, 'signedUrl']);
    });
});

// 20. Notifications & Feedback (`/api/notifications/*`, `/api/feedback/*`)
Route::middleware('auth:scholyx')->group(static function (): void {
    Route::get('/notifications', [SystemApiController::class, 'listNotifications']);
    Route::patch('/notifications/{id}/read', [SystemApiController::class, 'markNotificationRead']);
    Route::get('/feedback', [SystemApiController::class, 'listFeedback'])
        ->middleware('scholyx.permission:feedback.send,feedback.manage');
    Route::post('/feedback', [SystemApiController::class, 'createFeedback'])
        ->middleware('scholyx.permission:feedback.send');
    Route::patch('/feedback/{id}/reply', [SystemApiController::class, 'replyFeedback'])
        ->middleware('scholyx.permission:feedback.manage');
});

// 21. Curriculum Knowledge Points, Lesson Comments, Practice 70/30 & Past National Exams (`/api/curriculum/*`)
Route::prefix('curriculum')->group(static function (): void {
    // Học sinh & khách đọc kiến thức trọng tâm, câu hỏi bài giảng, bình luận, đề thi thật (kiểm soát quyền theo bài trong Service)
    Route::get('/lessons/{lessonId}/key-points', [CurriculumApiController::class, 'getLessonKeyPoints']);
    Route::get('/lessons/{lessonId}/comments', [CurriculumApiController::class, 'listComments']);
    Route::get('/lessons/{lessonId}/questions', [CurriculumApiController::class, 'getLessonQuestions']);
    Route::get('/exams/past-national', [CurriculumApiController::class, 'listPastNationalExams']);

    // Học sinh đăng nhập: gửi bình luận bài giảng & sinh bộ câu hỏi luyện tập theo quota
    Route::middleware('auth:scholyx')->group(static function (): void {
        Route::post('/lessons/{lessonId}/comments', [CurriculumApiController::class, 'addComment'])
            ->middleware('scholyx.permission:content.published.view,cms.lessons');
        Route::get('/practice/assembled-set', [CurriculumApiController::class, 'assemblePracticeSet7030'])
            ->middleware('scholyx.permission:study.practice');
    });

    // QTND: quản lý kiến thức trọng tâm + ảnh minh họa, kiểm duyệt bình luận, upload câu hỏi
    Route::middleware(['auth:scholyx', 'scholyx.permission:cms.lessons'])->group(static function (): void {
        Route::put('/admin/lessons/{lessonId}/key-points', [CurriculumApiController::class, 'saveLessonKeyPoints']);
        Route::get('/admin/comments', [CurriculumApiController::class, 'listModerationComments']);
        Route::delete('/admin/lessons/{lessonId}/comments/{commentId}', [CurriculumApiController::class, 'deleteComment']);
    });

    Route::middleware(['auth:scholyx', 'scholyx.permission:cms.questions'])->group(static function (): void {
        Route::post('/admin/questions', [CurriculumApiController::class, 'upsertQuestion']);
    });
});
