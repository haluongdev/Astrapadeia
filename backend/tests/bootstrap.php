<?php

declare(strict_types=1);

require_once dirname(__DIR__) . '/vendor/autoload.php';
require_once __DIR__ . '/TestCaseHelper.php';

use Scholyx\Shared\Config\Env;
use Scholyx\Tests\TestCaseHelper;

Env::load(dirname(__DIR__) . '/.env');
TestCaseHelper::ensureBooted();
