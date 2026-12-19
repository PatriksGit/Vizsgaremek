<?php

namespace Tests\Feature\Exceptions;

use App\Models\Account;
use App\Models\PendingRegistration;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Log\Events\MessageLogged;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Tests\TestCase;

/**
 * The Auth database fails while the verified registration's account is
 * inserted (a lock wait timeout here; a full disk or a read-only server gives
 * the same exception class). The log and Sentry get the query without its values.
 */
class QueryValuesStayOutOfTheLogTest extends TestCase
{
    use LazilyRefreshDatabase;

    /** @var list<string> */
    private array $logged = [];

    private function verify(): int
    {
        PendingRegistration::factory()->withCode('123456')->create(['display_name' => 'PatrikT', 'email' => 'patrik@example.com']);
        Log::listen(function (MessageLogged $event): void {
            $this->logged[] = $event->message;
        });

        return $this->postJson('/api/auth/register/verify', ['email' => 'patrik@example.com', 'code' => '123456'])->status();
    }

    public function test_a_failed_query_is_logged_without_its_values(): void
    {
        DB::connection('global')->statement('SET SESSION innodb_lock_wait_timeout = 1');
        config(['database.connections.other' => config('database.connections.global')]);
        $other = DB::connection('other');
        $other->beginTransaction();

        try {
            $other->table('accounts')->insert(['uuid' => Account::offlineUuid('patrikt'), 'username' => 'patrikt', 'display_name' => 'patrikt', 'password_hash' => 'x']);
            $status = $this->verify();
        } finally {
            $other->rollBack();
            DB::purge('other');
            DB::connection('global')->statement('SET SESSION innodb_lock_wait_timeout = DEFAULT');
        }

        $this->assertSame(500, $status);
        $this->assertNotSame([], $this->logged, 'The failure must be reported.');
        $this->assertStringNotContainsString('$argon2id$', implode("\n", $this->logged), 'The password hash is in the log.');
        $this->assertStringNotContainsString('patrik@example.com', implode("\n", $this->logged), 'The address is in the log.');
    }

    public function test_a_registration_that_works_logs_no_password_hash(): void
    {
        $this->assertSame(201, $this->verify());
        $this->assertStringNotContainsString('$argon2id$', implode("\n", $this->logged));
    }
}
