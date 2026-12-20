<?php

namespace Tests\Feature\Http\Controllers\Auth;

use App\Models\Account;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Tests\TestCase;

/**
 * An account's password may be guessed 30 times an hour at the login, from all IPs together. A copied
 * session must not be a way around that.
 */
class CopiedSessionGuessLimitTest extends TestCase
{
    use LazilyRefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->freezeSecond();
        Account::factory()->withPassword('regi-jelszo')->create(['display_name' => 'PatrikT']);
    }

    private function login(): string
    {
        $this->asBrowserWithSession('')->postJson('/api/auth/login', ['username' => 'PatrikT', 'password' => 'regi-jelszo'], self::FROM_WEBSITE)->assertOk();

        return $this->lastSessionId();
    }

    private function changePassword(string $session, string $current): int
    {
        return $this->asBrowserWithSession($session)->putJson('/api/auth/password', [
            'current_password' => $current,
            'password' => 'a-tolvaj-jelszava',
            'password_confirmation' => 'a-tolvaj-jelszava',
        ], self::FROM_WEBSITE)->getStatusCode();
    }

    public function test_a_stolen_session_cannot_guess_past_the_hourly_limit(): void
    {
        $stolen = $this->login();
        $checked = 0;
        for ($minute = 0; $minute < 58; $minute++) {
            for ($i = 0; $i < 5; $i++) {
                $status = $this->changePassword($stolen, "tipp-{$minute}-{$i}");
                $this->assertContains($status, [422, 429]);
                $checked += (int) ($status === 422);
            }
            $this->travel(61)->seconds();
        }

        $this->assertLessThanOrEqual(30, $checked, 'passwords checked within the hour');
        $this->assertSame(429, $this->changePassword($stolen, 'regi-jelszo'), 'the right password, after the hour\'s tries');
    }

    public function test_one_mistyped_password_then_the_right_one(): void
    {
        $session = $this->login();

        $this->assertSame(422, $this->changePassword($session, 'elgepeltem'));
        $this->assertSame(204, $this->changePassword($session, 'regi-jelszo'));
    }
}
