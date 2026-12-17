<?php
// Synthetic accounts only. Never creates or reuses a production session.
require __DIR__ . '/../backend/vendor/autoload.php';
$app = require __DIR__ . '/../backend/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
$db = Scholyx\Shared\Database\DatabaseConnection::getInstance();
[$name,$socket] = $db->query("SELECT current_database(), CASE WHEN inet_server_addr() IS NULL THEN 1 ELSE 0 END")->fetch(PDO::FETCH_NUM);
$host = getenv('DB_HOST');
$pass = getenv('QTND_FIXTURE_PASSWORD');
if ($name !== 'qtnd_g4_test' || (int)$socket !== 1 || !str_starts_with((string)$host, '/tmp/sxg4.') || !$pass) {
    throw new RuntimeException('Disposable G6 fixture required');
}
$repo = new Scholyx\Modules\Auth\Repositories\AccountRepository($db);
foreach (['qtnd', 'student'] as $role) {
    $id = $repo->createStudent(['fullName'=> 'Fixture G6 ' . $role, 'email'=> $role . '@fixture-g6.example',
        'grade'=>12, 'passwordHash'=>Scholyx\Shared\Security\Hash::hashPassword($pass), 'termsVersion'=>'2026-01','privacyVersion'=>'2026-01']);
    $repo->activate($id);
    if ($role === 'qtnd') {
        $db->prepare("INSERT INTO account_roles(account_id, role_id) VALUES (?, 'qtnd') ON CONFLICT DO NOTHING")->execute([$id]);
    }
}
