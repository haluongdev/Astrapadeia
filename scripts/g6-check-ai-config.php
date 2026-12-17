<?php
// Bootstrap-only regression, called with synthetic environment and no DB access.
require __DIR__ . '/../backend/vendor/autoload.php';
$app = require __DIR__ . '/../backend/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
use Scholyx\Shared\Config\Env;
use Scholyx\Modules\AI\Services\AIService;
$matches = AIService::isPythonAiConfigured()
    && Env::get('AI_SERVICE_URL') === getenv('AI_SERVICE_URL')
    && Env::get('AI_INTERNAL_KEY') === getenv('AI_INTERNAL_KEY');
echo 'Laravel resolves configured Python URL/key: ' . ($matches ? 'true' : 'false') . PHP_EOL;
exit($matches ? 0 : 1);
